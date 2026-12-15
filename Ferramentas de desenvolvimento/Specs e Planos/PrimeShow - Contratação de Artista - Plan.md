# PrimeShow - Contratação de Artista - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que um contratante contrate um artista pela página pública (endereço por CEP → região → agenda → reserva invisível de 30 min → Pix ou cartão à vista com 3DS → confirmação), com repasse automático ao artista por Mercado Pago Payouts (Pix), comissão de 15% sobre o cachê e reconciliação de todos os estados pendentes.

**Architecture:** Monólito modular existente (backend Node `node:https`, roteador próprio, módulos `tipos → store → servico → rotas` com DI, SQL à mão no PostgreSQL). A agenda continua a única autoridade de "horário livre" (nova tabela `agenda_ocupacoes` com PK por bloco e o mesmo advisory lock por artista). Módulos novos `contratacao/`, `repasse/`, `mercadopago/` (fronteira de I/O real + simulador) e `endereco/`; um reconciliador no processo da API conclui cobranças, estornos e repasses com `FOR UPDATE SKIP LOCKED`. Frontend Next/React com telas em HTML puro, porteiro `rotas-api.mjs` que nega por padrão.

**Tech Stack:** Node ≥ 22.9 (`fetch`, `node:crypto` HMAC-SHA256 e Ed25519), TypeScript estrito, `pg`, Zod 4, `node:test` + `tsx`; Next 16 / React 19; Playwright (Edge). Mercado Pago Payments API (`/v1/payments`), Card Payment Brick (MercadoPago.js v2), Payouts (`/v1/payouts`). ViaCEP e BrasilAPI (CEP). **Nenhuma dependência nova.**

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\PrimeShow - Contratação de Artista - Spec.md` (aprovada em 02/12/2026). Seções citadas como "Spec §N".

---

## Regras para quem implementa

1. **Sem commits.** O Pedro commita manualmente. Nenhuma tarefa tem passo de commit; não rode `git add`/`git commit`.
2. **Frontend: HTML puro, sem CSS.** Telas e componentes novos não usam `className`, `style`, Tailwind nem arquivos `.css`. Avisos "vermelhos" são só marcação semântica (`<strong>`, `role="alert"`).
3. **Sem segredos em código, testes ou logs.** Testes usam segredos fictícios gerados no próprio teste. Nunca imprimir `.env`.
4. **Nenhum teste automatizado chama o Mercado Pago, ViaCEP ou BrasilAPI reais.** Usam o gateway falso (`test/fakes-mp.ts`), o simulador (`MP_AMBIENTE=simulado`) ou `fetch` falso.
5. **Ambiente de pagamento:** a implementação usa o **ambiente de teste do MP** (`MP_AMBIENTE=teste`: credenciais de teste, `X-test-token: true`, `X-enforce-signature: false`). A assinatura Ed25519 do Payouts é implementada e testada, mas só é exigida com `MP_AMBIENTE=producao`. Os pré-requisitos de produção (Spec §4) **não bloqueiam** este Plan; estão na seção final "Antes de produção".
6. TypeScript estrito; sem `any`, sem `as` sem validação, sem `@ts-ignore`. Mensagens ao usuário em português.

## Comandos

| O quê | Comando (Git Bash) |
|---|---|
| Um teste do backend | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/<arquivo>.test.ts` |
| Todos os testes do backend | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test` |
| Typecheck do backend | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm run typecheck` |
| Testes do frontend (unitários `.mjs`) | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test` |
| Typecheck do frontend | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm run typecheck` |
| E2E (stack Docker no ar) | `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm run test:e2e` |

**Testes com PostgreSQL real** seguem o padrão de `backend/test/agenda-pg.test.ts:10-13`: são pulados se a variável não existir e exigem um banco cujo nome case `^primeshow_[a-z0-9_]*test[a-z0-9_]*$`, além de `PGHOST`, `PGSSLROOTCERT` e `PGPASSWORD`/`PGPASSWORD_FILE` como no backend.
- `AGENDA_TEST_DATABASE` (já existente): `test/agenda-pg.test.ts` e o novo `test/agenda-ocupacoes-pg.test.ts`.
- `CONTRATACAO_TEST_DATABASE` (nova, mesmo formato; pode apontar para o mesmo banco de teste): `test/contratacao-pg.test.ts` e `test/repasse-pg.test.ts`.

Exemplo: `cd .../backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test --test-concurrency=1 test/*.test.ts`. **A etapa que cria um teste PG só é aprovada com ele executado contra o banco real** (sem a variável ele é pulado e não prova nada).

---

## Mapa de arquivos

### Backend (`C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend`)

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/contratacao/dinheiro.ts` | criar | Única regra de valores: parcela 1, restante, comissão (15% do cachê), repasse, conversão centavos → reais do MP. |
| `src/contratacao/status-mp.ts` | criar | Classifica `status` do pagamento do MP e traduz `status_detail` de recusa em mensagem. |
| `src/contratacao/tipos.ts` | criar | Tipos, interfaces de store e serviço da contratação. |
| `src/contratacao/store-condicoes.ts` | criar | SQL das condições do artista e UFs excluídas. |
| `src/contratacao/servico-condicoes.ts` | criar | Regras das condições, "contratável" e horários de início oferecidos. |
| `src/contratacao/store.ts` | criar | SQL de contratações e cobranças, transações de reserva, pagamento e aplicação de status (usa `agenda/ocupacoes.ts` no mesmo cliente). |
| `src/contratacao/servico.ts` | criar | Reserva, pagamento, aplicação de status, abandono, consultas por papel. |
| `src/contratacao/reconciliacao.ts` | criar | Tarefas periódicas de cobranças: criação incerta, pendentes, cancelamento no prazo, estornos, reservas vencidas. |
| `src/contratacao/rotas.ts` | criar | HTTP + Zod das condições, horários, reservas, pagamento, consultas. |
| `src/contratacao/rotas-webhook.ts` | criar | `POST /webhooks/mercadopago` (assinatura, reconsulta, aplicação). |
| `src/agenda/janela.ts` | modificar | `blocosDoShow(inicio, n)`. |
| `src/agenda/datas.ts` | modificar | `instanteDoBloco(data, hora)`. |
| `src/agenda/inicios.ts` | criar | Regra pura dos horários de início (blocos livres, antecedência, horizonte). |
| `src/agenda/ocupacoes.ts` | criar | SQL transacional das ocupações: `ocupar`, `renovar`, `tornarPermanente`, `liberar`, criação da tabela. |
| `src/agenda/tipos.ts`, `store.ts`, `servico.ts` | modificar | Listagem com ocupações; marca `contratado` para o artista; público vê ocupação como bloqueio. |
| `src/perfil/telefone.ts` | criar | Normalização/validação do telefone (DDD + número) e separação para o MP. |
| `src/perfil/tipos.ts`, `store.ts`, `servico.ts`, `rotas.ts` | modificar | Campo `telefone`, `PUT/DELETE /perfil/telefone`, dados do contratante para a contratação. |
| `src/portfolio/tipos.ts`, `servico.ts` | modificar | `contratavel` na página pública do artista (dependência injetada). |
| `src/endereco/cep.ts` | criar | Consulta de CEP (ViaCEP → BrasilAPI), validação e cache de 30 min. |
| `src/endereco/rotas.ts` | criar | `GET /enderecos/cep/:cep`. |
| `src/mercadopago/tipos.ts` | criar | Contrato do gateway (`GatewayMercadoPago`) e tipos de pagamento/payout. |
| `src/mercadopago/assinatura.ts` | criar | Verificação HMAC do webhook; assinatura Ed25519 do Payouts. |
| `src/mercadopago/gateway.ts` | criar | Implementação real com `fetch` (timeouts, cabeçalhos por ambiente). |
| `src/mercadopago/simulador.ts` | criar | Gateway simulado para E2E (`MP_AMBIENTE=simulado`), com rota de simulação de Pix pago. Proibido em produção. |
| `src/repasse/tipos.ts` | criar | Tipos, interfaces de store e serviço do repasse. |
| `src/repasse/chave-pix.ts` | criar | Validação e máscara da chave Pix por tipo. |
| `src/repasse/status-payout.ts` | criar | Classifica o status de uma transação de Payout. |
| `src/repasse/store.ts` | criar | SQL de recebedores, repasses e envios. |
| `src/repasse/servico.ts` | criar | Chave Pix (com senha), resumo, criação de repasse na confirmação. |
| `src/repasse/processador.ts` | criar | Envio e consulta de Payouts com idempotência e backoff. |
| `src/repasse/rotas.ts` | criar | `GET /repasses/resumo`, `PUT /repasses/chave`. |
| `src/reconciliador.ts` | criar | Laço de 30 s (um ciclo por vez) que chama a reconciliação de cobranças e o processador de repasses. |
| `src/config.ts` | modificar | Leitura da configuração do MP (`MP_*`) com falha na partida. |
| `src/server.ts` | modificar | Ligação dos módulos novos, ordem de `initialize()`, início/parada do reconciliador. |
| `src/admin-cli.ts` | modificar | Comandos `repasses`, `repasse-reprocessar <id>`, `cobrancas`. |
| `test/fakes-mp.ts` | criar | Gateway falso programável (mesmo contrato). |
| `test/fakes-contratacao.ts` | criar | Stores falsos de condições e contratação (com ocupações em memória). |
| `test/fakes-repasse.ts` | criar | Store falso de repasse. |
| `test/*.test.ts` | criar | Ver cada tarefa. |

### Frontend (`C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend`)

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `rotas-api.mjs` | modificar | Rotas novas, áreas `/contratar` e `/contratacoes`, allowlist de query do webhook. |
| `server.mjs` | modificar | Repasse de `x-signature`/`x-request-id` só na rota do webhook. |
| `lib/contratacao.ts` | criar | Esquemas Zod e funções de formatação do fluxo (fonte única dos tipos da API no front). |
| `lib/repasse.ts` | criar | Esquemas Zod do resumo e da chave Pix. |
| `app/contratar/[slug]/page.tsx`, `layout.tsx` | criar | Página do fluxo (servidor) que monta o componente cliente. |
| `components/contratacao/fluxo-contratacao.tsx` | criar | Dono do estado do fluxo (união discriminada) e das transições. |
| `components/contratacao/endereco-evento.tsx` | criar | Formulário de CEP/endereço/observações. |
| `components/contratacao/escolha-horario.tsx` | criar | Mês, dias e horários de início. |
| `components/contratacao/pagamento.tsx` | criar | Forma, método, Pix (QR/copia-e-cola), polling, 3DS. |
| `components/contratacao/cartao-brick.tsx` | criar | Carrega/desmonta o Card Payment Brick (ou o formulário do simulador). |
| `app/contratacoes/page.tsx`, `app/contratacoes/[id]/page.tsx`, `app/contratacoes/layout.tsx` | criar | Lista e detalhe por papel. |
| `components/perfil/condicoes-contratacao.tsx`, `components/perfil/recebimento.tsx`, `components/perfil/telefone.tsx` | criar | Seções novas do `/perfil`. |
| `app/perfil/page.tsx` | modificar | Monta as seções novas por papel; respeita `voltar`. |
| `components/alerta-repasse.tsx`, `app/painel/page.tsx` | criar / modificar | Alerta de pendência no topo do painel do artista. |
| `app/agenda/page.tsx`, `lib/agenda.ts` | modificar | Blocos "Contratado" não editáveis. |
| `components/artist-profile.tsx`, `lib/artist-profile.ts` | modificar | Link "Contratar" quando `contratavel`. |
| `app/entrar/page.tsx`, `app/registrar/page.tsx` | modificar | `voltar` repassado e respeitado. |
| `test/rotas-api.test.mjs`, `test/contratacao.test.mjs` | modificar / criar | Porteiro e helpers. |
| `tests/contratacao.spec.ts` | criar | E2E com o simulador. |

---

## Etapas (para o ciclo Implementador → Revisor)

| Etapa | Tarefas | Conteúdo | Testes da etapa | PG real |
|---|---|---|---|---|
| **E1 — Regras puras** | 1–8 | Dinheiro, blocos do show, instante do bloco, horários de início, telefone, chave Pix, assinaturas do MP, classificação de status | unitários | não |
| **E2 — Ocupação na agenda** | 9–12 | Tabela e SQL de ocupações, listagem com ocupações, "contratado" para o artista, bloqueio para o público | unitários, HTTP, **PG** | `AGENDA_TEST_DATABASE` |
| **E3 — Perfil e condições** | 13–18 | Telefone no perfil, condições do artista (store, serviço, rotas), `contratavel` na página do artista, horários de início pela API | unitários, HTTP, **PG** | `CONTRATACAO_TEST_DATABASE` |
| **E4 — CEP** | 19–20 | Consulta de CEP com reserva e cache; rota | unitários, HTTP | não |
| **E5 — Gateway MP** | 21–23 | Contrato, gateway real com `fetch` falso, simulador, configuração `MP_*` | unitários | não |
| **E6 — Contratação** | 24–31 | Store de contratações/cobranças, reserva, pagamento, aplicação de status, consultas, rotas, webhook | unitários, HTTP, **PG (concorrência)** | `CONTRATACAO_TEST_DATABASE` |
| **E7 — Repasse** | 32–37 | Store de repasses, chave Pix com senha, criação na confirmação, processador de Payouts, rotas | unitários, HTTP, **PG (concorrência)** | `CONTRATACAO_TEST_DATABASE` |
| **E8 — Reconciliação e montagem** | 38–42 | Reconciliação de cobranças, reconciliador, `server.ts`, `admin-cli`, logs sem dados pessoais | unitários, **PG** | `CONTRATACAO_TEST_DATABASE` |
| **E9 — Porteiro e retorno** | 43–45 | `rotas-api.mjs`, `server.mjs` (webhook), `voltar` em `/entrar`, `/registrar` e `/perfil` | `npm test` (frontend) | não |
| **E10 — Telas do artista e do perfil** | 46–50 | Telefone, condições, recebimento (com aviso), alerta do painel, agenda "Contratado", botão "Contratar" | typecheck, unitários `.mjs` | não |
| **E11 — Fluxo de contratação** | 51–56 | `/contratar/[slug]` (endereço, região, agenda, pagamento Pix/cartão/3DS, saída do fluxo), `/contratacoes` | typecheck, unitários `.mjs` | não |
| **E12 — E2E, roteiro manual e fechamento** | 57–60 | Playwright com simulador, roteiro manual no ambiente de teste do MP, verificação final, "Antes de produção" | E2E, manual | stack Docker |

Cada etapa termina com: todos os testes do backend (`npm test`) e o typecheck verdes; nas etapas de frontend, `npm test` e `npm run typecheck` do frontend verdes.

---

## E1 — Regras puras

### Task 1: Regra de dinheiro (`dividir`)

**Files:**
- Create: `backend/src/contratacao/dinheiro.ts`
- Test: `backend/test/contratacao-dinheiro.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contratacao-dinheiro.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { CACHE_MINIMO_CENTAVOS, COMISSAO_PERCENTUAL, centavosParaReais, dividir } from '../src/contratacao/dinheiro.js';

test('total: comissão de 15% do cachê e repasse do resto', () => {
  assert.deepEqual(dividir(100_000, 'total'), {
    parcela1Centavos: 100_000, restanteCentavos: 0, comissaoPercentual: 15, comissaoCentavos: 15_000, repasseCentavos: 85_000,
  });
});

test('metade: comissão inteira (15% do cachê) sai da 1ª parcela', () => {
  assert.deepEqual(dividir(100_000, 'metade'), {
    parcela1Centavos: 50_000, restanteCentavos: 50_000, comissaoPercentual: 15, comissaoCentavos: 15_000, repasseCentavos: 35_000,
  });
});

test('metade com cachê ímpar: parcela 1 arredonda para cima e o centavo da comissão fica com o artista', () => {
  assert.deepEqual(dividir(5001, 'metade'), {
    parcela1Centavos: 2501, restanteCentavos: 2500, comissaoPercentual: 15, comissaoCentavos: 750, repasseCentavos: 1751,
  });
});

test('mínimo de R$ 50: menor repasse é R$ 17,50 (acima de R$ 1 do Payouts)', () => {
  const { repasseCentavos } = dividir(CACHE_MINIMO_CENTAVOS, 'metade');
  assert.equal(repasseCentavos, 1750);
});

test('invariantes em uma faixa ampla de cachês', () => {
  for (let cache = CACHE_MINIMO_CENTAVOS; cache <= 2_000_000; cache += 997) {
    for (const forma of ['total', 'metade'] as const) {
      const d = dividir(cache, forma);
      assert.equal(d.parcela1Centavos + d.restanteCentavos, cache);
      assert.equal(d.comissaoCentavos + d.repasseCentavos, d.parcela1Centavos);
      assert.equal(d.comissaoCentavos, Math.floor((cache * COMISSAO_PERCENTUAL) / 100));
      assert.ok(d.repasseCentavos > 0);
    }
  }
});

test('recusa cachê abaixo do mínimo, não inteiro ou inseguro', () => {
  for (const cache of [4999, 0, -1, 50.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => dividir(cache, 'total'), RangeError, String(cache));
  }
});

test('centavos para reais do MP', () => {
  assert.equal(centavosParaReais(2501), 25.01);
  assert.equal(centavosParaReais(5000), 50);
  assert.equal(JSON.stringify({ v: centavosParaReais(1999) }), '{"v":19.99}');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-dinheiro.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`src/contratacao/dinheiro.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/dinheiro.ts
/**
 * Única regra de valores da contratação (Spec §9.1). Tudo em centavos inteiros.
 * A comissão é sobre o CACHÊ INTEIRO em qualquer forma; no 50%/50% ela sai toda da 1ª parcela
 * (decisão do Pedro, 02/12/2026). A 2ª parcela (fora desta Spec) será repassada integralmente.
 */
export const COMISSAO_PERCENTUAL = 15;
export const CACHE_MINIMO_CENTAVOS = 5000;

export type Forma = 'total' | 'metade';
export interface Divisao {
  parcela1Centavos: number;
  restanteCentavos: number;
  comissaoPercentual: number;
  comissaoCentavos: number;
  repasseCentavos: number;
}

export function dividir(cacheCentavos: number, forma: Forma): Divisao {
  if (!Number.isSafeInteger(cacheCentavos) || cacheCentavos < CACHE_MINIMO_CENTAVOS) {
    throw new RangeError(`Cachê inválido: ${cacheCentavos}.`);
  }
  const parcela1Centavos = forma === 'total' ? cacheCentavos : Math.ceil(cacheCentavos / 2);
  // Divisão inteira exata (sem ponto flutuante): floor(cache × 15 / 100). O centavo do arredondamento fica com o artista.
  const bruto = cacheCentavos * COMISSAO_PERCENTUAL;
  const comissaoCentavos = (bruto - (bruto % 100)) / 100;
  return {
    parcela1Centavos,
    restanteCentavos: cacheCentavos - parcela1Centavos,
    comissaoPercentual: COMISSAO_PERCENTUAL,
    comissaoCentavos,
    repasseCentavos: parcela1Centavos - comissaoCentavos,
  };
}

/** Valor que o MP espera em `transaction_amount` e `amount.value`: reais com 2 casas. */
export const centavosParaReais = (centavos: number) => Math.round(centavos) / 100;
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-dinheiro.test.ts`
Expected: PASS (7 testes).

**Decisão sobre o CHECK da comissão no banco:** a contratação grava também `comissao_percentual` (fotografia da taxa vigente) e o banco garante `comissao_centavos = (cache_centavos * comissao_percentual) / 100` (divisão inteira do PostgreSQL = `floor` para positivos). Assim a regra é verificada pelo banco sem cravar "15" no schema: se a taxa mudar no futuro, linhas antigas continuam válidas. A constraint entra na Task 24.

### Task 2: Blocos do show e instante do bloco

**Files:**
- Modify: `backend/src/agenda/janela.ts` (adicionar ao fim)
- Modify: `backend/src/agenda/datas.ts` (adicionar ao fim)
- Test: `backend/test/agenda-blocos.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/agenda-blocos.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { instanteDoBloco } from '../src/agenda/datas.js';
import { blocosDoShow } from '../src/agenda/janela.js';

test('blocosDoShow: N blocos consecutivos na ordem da janela', () => {
  assert.deepEqual(blocosDoShow(20, 3), [20, 21, 22]);
  assert.deepEqual(blocosDoShow(22, 4), [22, 23, 0, 1]);
  assert.deepEqual(blocosDoShow(2, 3), [2, 3, 4]);
  assert.deepEqual(blocosDoShow(6, 12), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
});

test('blocosDoShow: não atravessa as 05h nem aceita entradas inválidas', () => {
  assert.equal(blocosDoShow(3, 3), null);  // precisaria de 05
  assert.equal(blocosDoShow(4, 2), null);
  assert.equal(blocosDoShow(5, 1), null);  // 05 não existe
  assert.equal(blocosDoShow(24, 1), null);
  assert.equal(blocosDoShow(20, 0), null);
  assert.equal(blocosDoShow(20, 1.5), null);
});

test('instanteDoBloco: hora local de São Paulo; 00–04 é o dia civil seguinte', () => {
  assert.equal(instanteDoBloco('2026-12-10', 22).toISOString(), '2026-12-11T01:00:00.000Z');
  assert.equal(instanteDoBloco('2026-12-10', 6).toISOString(), '2026-12-10T09:00:00.000Z');
  assert.equal(instanteDoBloco('2026-12-10', 2).toISOString(), '2026-12-11T05:00:00.000Z');
  assert.equal(instanteDoBloco('2026-12-31', 0).toISOString(), '2027-01-01T03:00:00.000Z');
});

test('instanteDoBloco não depende do TZ do processo', () => {
  const anterior = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Tokyo';
    assert.equal(instanteDoBloco('2026-12-10', 22).toISOString(), '2026-12-11T01:00:00.000Z');
  } finally {
    if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior;
  }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-blocos.test.ts`
Expected: FAIL com `SyntaxError: The requested module ... does not provide an export named 'instanteDoBloco'`.

- [x] **Step 3: Write minimal implementation**

Ao fim de `backend/src/agenda/janela.ts`:

```ts
/**
 * Blocos ocupados por um show de `duracao` horas que começa em `inicio`, na ordem da janela.
 * null se o início não existir na janela, a duração não for inteira ≥ 1 ou o show passar das 04h
 * (a hora 05 não existe: o show fica inteiro dentro da mesma data da agenda).
 */
export function blocosDoShow(inicio: number, duracao: number): number[] | null {
  const posicaoInicial = HORAS_DA_JANELA.indexOf(inicio);
  if (posicaoInicial < 0 || !Number.isInteger(duracao) || duracao < 1) return null;
  const blocos = HORAS_DA_JANELA.slice(posicaoInicial, posicaoInicial + duracao);
  return blocos.length === duracao ? [...blocos] : null;
}
```

Ao fim de `backend/src/agenda/datas.ts`:

```ts
/**
 * Instante (UTC) em que começa o bloco `hora` da data da agenda `data`, no relógio de São Paulo.
 * Horas 00–04 pertencem à madrugada do dia civil seguinte (D3). Não supõe UTC−3 fixo: mede o
 * deslocamento real do fuso naquele instante (cobre um eventual horário de verão).
 */
export function instanteDoBloco(data: string, hora: number): Date {
  const diaCivil = hora < HORA_DA_VIRADA ? somarDias(data, 1) : data;
  const { ano, mes, dia } = partes(diaCivil);
  const comoSeFosseUtc = Date.UTC(ano, mes - 1, dia, hora);
  const palpite = new Date(comoSeFosseUtc + 3 * 3_600_000);
  const p: Record<string, string> = {};
  for (const { type, value } of relogioDeSaoPaulo.formatToParts(palpite)) p[type] = value;
  const localDoPalpite = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour));
  const deslocamento = localDoPalpite - palpite.getTime();
  return new Date(comoSeFosseUtc - deslocamento);
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-blocos.test.ts test/agenda-janela.test.ts test/agenda-datas.test.ts`
Expected: PASS (os testes antigos da agenda continuam verdes).

### Task 3: Horários de início (regra pura da agenda)

**Files:**
- Create: `backend/src/agenda/inicios.ts`
- Test: `backend/test/agenda-inicios.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/agenda-inicios.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { inicioPermitido, iniciosDoDia, type RegraDeInicio } from '../src/agenda/inicios.js';

const AGORA = new Date('2026-12-01T13:00:00Z'); // 10:00 em São Paulo
const regra = (duracaoHoras: number, antecedenciaHoras: number): RegraDeInicio =>
  ({ duracaoHoras, antecedenciaHoras, agora: AGORA, hoje: '2026-12-01' });
const nenhum = new Set<number>();

test('antecedência de 2 h no próprio dia: só a partir de 12:00', () => {
  const inicios = iniciosDoDia('2026-12-01', nenhum, regra(1, 2));
  assert.equal(inicios[0], '12:00');
  assert.ok(!inicios.includes('11:00'));
  assert.equal(inicios.length, 17); // 12..23 + 00..04
});

test('show de 3 h: exclui inícios que cruzam bloqueio ou passam das 04h', () => {
  const inicios = iniciosDoDia('2026-12-05', new Set([21]), regra(3, 2));
  for (const fora of ['19:00', '20:00', '21:00', '03:00', '04:00']) assert.ok(!inicios.includes(fora), fora);
  for (const dentro of ['18:00', '22:00', '02:00']) assert.ok(inicios.includes(dentro), dentro);
  assert.equal(inicios.length, 18);
});

test('datas antes de hoje e depois do horizonte de 24 meses ficam vazias', () => {
  assert.deepEqual(iniciosDoDia('2026-11-30', nenhum, regra(1, 2)), []);
  assert.deepEqual(iniciosDoDia('2028-12-02', nenhum, regra(1, 2)), []);
  assert.equal(iniciosDoDia('2028-12-01', nenhum, regra(1, 2)).length, 23);
});

test('antecedência máxima (2160 h = 90 dias)', () => {
  assert.deepEqual(iniciosDoDia('2027-02-28', nenhum, regra(1, 2160)), []);
  const inicios = iniciosDoDia('2027-03-01', nenhum, regra(1, 2160));
  assert.equal(inicios[0], '10:00');
  assert.equal(inicios.length, 19);
});

test('inicioPermitido é a mesma regra, hora a hora', () => {
  assert.equal(inicioPermitido('2026-12-05', 22, new Set([21]), regra(3, 2)), true);
  assert.equal(inicioPermitido('2026-12-05', 20, new Set([21]), regra(3, 2)), false);
  assert.equal(inicioPermitido('2026-12-05', 5, nenhum, regra(1, 2)), false);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-inicios.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/agenda/inicios.ts
import { editavel, instanteDoBloco } from './datas.js';
import { blocosDoShow, HORAS_DA_JANELA, rotuloDaHora } from './janela.js';

/** `hoje` = hojeDaAgenda(agora). Duração em horas inteiras (1–12) e antecedência em horas (2–2160). */
export interface RegraDeInicio { duracaoHoras: number; antecedenciaHoras: number; agora: Date; hoje: string }

/**
 * Única regra de "este início pode ser oferecido/reservado" (Spec §8.1): data entre hoje e o horizonte,
 * N blocos consecutivos na janela da mesma data, nenhum deles indisponível (bloqueio manual ou ocupação ativa)
 * e início a pelo menos `antecedenciaHoras` de `agora`.
 */
export function inicioPermitido(data: string, inicio: number, indisponiveis: ReadonlySet<number>, regra: RegraDeInicio): boolean {
  if (!editavel(data, regra.hoje)) return false;
  const blocos = blocosDoShow(inicio, regra.duracaoHoras);
  if (!blocos || blocos.some(hora => indisponiveis.has(hora))) return false;
  return instanteDoBloco(data, inicio).getTime() >= regra.agora.getTime() + regra.antecedenciaHoras * 3_600_000;
}

/** Rótulos "HH:00" dos inícios permitidos na data, na ordem da janela. */
export function iniciosDoDia(data: string, indisponiveis: ReadonlySet<number>, regra: RegraDeInicio): string[] {
  return HORAS_DA_JANELA.filter(hora => inicioPermitido(data, hora, indisponiveis, regra)).map(rotuloDaHora);
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-inicios.test.ts`
Expected: PASS (5 testes).

### Task 4: Telefone (normalização e formato do MP)

**Files:**
- Create: `backend/src/perfil/telefone.ts`
- Test: `backend/test/telefone.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/telefone.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatarTelefone, normalizarTelefone, TELEFONE_REGEX_SQL, telefoneParaMp } from '../src/perfil/telefone.js';

test('aceita com ou sem máscara e com +55', () => {
  for (const texto of ['(11) 98765-4321', '11987654321', '+55 11 98765-4321', '55 11 98765 4321']) {
    assert.equal(normalizarTelefone(texto), '11987654321', texto);
  }
  assert.equal(normalizarTelefone('(21) 3456-7890'), '2134567890');
});

test('recusa formatos inválidos', () => {
  for (const texto of ['', '123', 'abc', '01987654321', '11 38765-43210', '(11) 98765-43', '11a987654321']) {
    assert.equal(normalizarTelefone(texto), null, texto);
  }
});

test('separa DDD e número para o Mercado Pago e formata para exibição', () => {
  assert.deepEqual(telefoneParaMp('11987654321'), { area_code: '11', number: '987654321' });
  assert.equal(formatarTelefone('11987654321'), '(11) 98765-4321');
  assert.equal(formatarTelefone('2134567890'), '(21) 3456-7890');
});

test('a regex do CHECK do banco aceita exatamente o que a normalização produz', () => {
  const regex = new RegExp(TELEFONE_REGEX_SQL);
  assert.ok(regex.test('11987654321'));
  assert.ok(regex.test('2134567890'));
  assert.ok(!regex.test('+5511987654321'));
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/telefone.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/perfil/telefone.ts
/** DDD (2 dígitos, sem zero inicial) + número de 8 dígitos, ou 9 + 8 dígitos no celular. Mesma regex do CHECK de `perfis.telefone`. */
export const TELEFONE_REGEX_SQL = '^[1-9][0-9]9?[0-9]{8}$';
const FORMATO = new RegExp(TELEFONE_REGEX_SQL);

/** Aceita espaços, parênteses, hífen, ponto e "+55". Devolve só os dígitos (DDD + número) ou null. */
export function normalizarTelefone(texto: string): string | null {
  let digitos = texto.replace(/[\s().+-]/g, '');
  if (!/^\d+$/.test(digitos)) return null;
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) digitos = digitos.slice(2);
  return FORMATO.test(digitos) ? digitos : null;
}

/** Formato de `additional_info.payer.phone` do Mercado Pago. */
export const telefoneParaMp = (telefone: string) => ({ area_code: telefone.slice(0, 2), number: telefone.slice(2) });

export function formatarTelefone(telefone: string): string {
  const numero = telefone.slice(2);
  const corte = numero.length - 4;
  return `(${telefone.slice(0, 2)}) ${numero.slice(0, corte)}-${numero.slice(corte)}`;
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/telefone.test.ts`
Expected: PASS (4 testes).

### Task 5: Chave Pix (formato por tipo e máscara)

**Files:**
- Create: `backend/src/repasse/chave-pix.ts`
- Test: `backend/test/chave-pix.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/chave-pix.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { mascararChavePix, normalizarChavePix, TIPOS_CHAVE_PIX } from '../src/repasse/chave-pix.js';

test('tipos aceitos são os do Payouts', () => {
  assert.deepEqual([...TIPOS_CHAVE_PIX], ['CPF', 'CNPJ', 'EMAIL', 'PHONE', 'PIX_CODE']);
});

test('CPF e CNPJ: dígitos verificadores e tipo coerente', () => {
  assert.equal(normalizarChavePix('CPF', '529.982.247-25'), '52998224725');
  assert.equal(normalizarChavePix('CPF', '529.982.247-24'), null);
  assert.equal(normalizarChavePix('CNPJ', '11.222.333/0001-81'), '11222333000181');
  assert.equal(normalizarChavePix('CPF', '11.222.333/0001-81'), null); // CNPJ no tipo CPF
  assert.equal(normalizarChavePix('CNPJ', '52998224725'), null);
});

test('CNPJ alfanumérico usa maiúsculas e valida os dígitos verificadores', () => {
  assert.equal(normalizarChavePix('CNPJ', '12.abc.345/01de-35'), '12ABC34501DE35');
  assert.equal(normalizarChavePix('CNPJ', '12.abc.345/01de-36'), null);
});

test('e-mail: minúsculas, até 77 caracteres', () => {
  assert.equal(normalizarChavePix('EMAIL', '  Ana.Artista@Exemplo.com.br '), 'ana.artista@exemplo.com.br');
  assert.equal(normalizarChavePix('EMAIL', 'sem-arroba.com'), null);
  const com77 = `${'a'.repeat(70)}@ex.com`;
  assert.equal(normalizarChavePix('EMAIL', com77), com77);
  assert.equal(normalizarChavePix('EMAIL', `a${com77}`), null);
});

test('e-mail aceita um único rótulo no domínio e rótulos de até 63 caracteres', () => {
  const rotuloLongo = `a@${'b'.repeat(63)}.com`;
  assert.equal(normalizarChavePix('EMAIL', 'ana@exemplo'), 'ana@exemplo');
  assert.equal(normalizarChavePix('EMAIL', rotuloLongo), rotuloLongo);
});

test('e-mail recusa domínios e caracteres fora do formato DICT', () => {
  for (const chave of [
    'ana@-exemplo.com', 'ana@exemplo-.com', 'ana@exemplo..com',
    `a@${'b'.repeat(64)}.com`, 'ana:teste@exemplo.com', 'ana@ex_em_plo.com',
  ]) {
    assert.equal(normalizarChavePix('EMAIL', chave), null, chave);
  }
});

test('telefone vira +55 + DDD + número', () => {
  assert.equal(normalizarChavePix('PHONE', '(11) 98765-4321'), '+5511987654321');
  assert.equal(normalizarChavePix('PHONE', '+55 11 98765-4321'), '+5511987654321');
  assert.equal(normalizarChavePix('PHONE', '987654321'), null);
});

test('chave Pix de telefone exige celular, com ou sem +55 na entrada', () => {
  for (const chave of ['(21) 3456-7890', '+55 21 3456-7890']) {
    assert.equal(normalizarChavePix('PHONE', chave), null, chave);
  }
});

test('chave aleatória: UUID em minúsculas', () => {
  assert.equal(normalizarChavePix('PIX_CODE', '123E4567-E89B-12D3-A456-426614174000'), '123e4567-e89b-12d3-a456-426614174000');
  assert.equal(normalizarChavePix('PIX_CODE', 'não-é-uuid'), null);
});

test('máscaras nunca mostram a chave inteira', () => {
  assert.equal(mascararChavePix('CPF', '52998224725'), '***.982.247-**');
  assert.equal(mascararChavePix('CNPJ', '11222333000181'), '**.222.333/0001-**');
  assert.equal(mascararChavePix('EMAIL', 'ana.artista@exemplo.com.br'), 'a***@exemplo.com.br');
  assert.equal(mascararChavePix('PHONE', '+5511987654321'), '+55 (11) *****-4321');
  assert.equal(mascararChavePix('PIX_CODE', '123e4567-e89b-12d3-a456-426614174000'), '123e…4000');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/chave-pix.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/chave-pix.ts
import { mascarar, validarDocumento } from '../perfil/documento.js';
import { normalizarTelefone } from '../perfil/telefone.js';

/** Valores aceitos por `transactions[].pix.type` do Payouts [F]. PIX_CODE = chave aleatória (EVP). */
export const TIPOS_CHAVE_PIX = ['CPF', 'CNPJ', 'EMAIL', 'PHONE', 'PIX_CODE'] as const;
export type TipoChavePix = typeof TIPOS_CHAVE_PIX[number];

// Formato de e-mail do DICT (Banco Central).
const EMAIL = /^[a-z0-9.!#$'*+\/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const EVP = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Só formato (decisão do Pedro: sem validação de titularidade). Devolve a chave no formato enviado ao Payouts, ou null. */
export function normalizarChavePix(tipo: TipoChavePix, texto: string): string | null {
  const bruto = texto.trim();
  switch (tipo) {
    case 'CPF':
    case 'CNPJ': {
      const documento = validarDocumento(bruto);
      return documento && documento.tipo === (tipo === 'CPF' ? 'cpf' : 'cnpj') ? documento.valor : null;
    }
    case 'EMAIL': {
      const email = bruto.toLowerCase();
      return email.length <= 77 && EMAIL.test(email) ? email : null;
    }
    case 'PHONE': {
      const telefone = normalizarTelefone(bruto);
      return telefone?.length === 11 ? `+55${telefone}` : null;
    }
    case 'PIX_CODE': {
      const chave = bruto.toLowerCase();
      return EVP.test(chave) ? chave : null;
    }
  }
}

/** O que o dono vê. Recebe a chave já normalizada. */
export function mascararChavePix(tipo: TipoChavePix, chave: string): string {
  switch (tipo) {
    case 'CPF': return mascarar({ tipo: 'cpf', valor: chave });
    case 'CNPJ': return mascarar({ tipo: 'cnpj', valor: chave });
    case 'EMAIL': {
      const arroba = chave.indexOf('@');
      return `${chave.slice(0, 1)}***${chave.slice(arroba)}`;
    }
    case 'PHONE': return `+55 (${chave.slice(3, 5)}) *****-${chave.slice(-4)}`;
    case 'PIX_CODE': return `${chave.slice(0, 4)}…${chave.slice(-4)}`;
  }
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/chave-pix.test.ts`
Expected: PASS (10 testes). Se o CPF/CNPJ de exemplo falhar no dígito, confira com `test/documento.test.ts`, que já usa documentos válidos, e troque pelos de lá.

### Task 6: Assinaturas do Mercado Pago (HMAC do webhook e Ed25519 do Payouts)

**Files:**
- Create: `backend/src/mercadopago/assinatura.ts`
- Test: `backend/test/mp-assinatura.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/mp-assinatura.test.ts
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import test from 'node:test';
import { assinarCorpoPayout, montarManifesto, verificarAssinaturaWebhook } from '../src/mercadopago/assinatura.js';

const SEGREDO = randomBytes(32).toString('hex'); // fictício, gerado no teste
const AGORA = new Date('2026-12-02T15:00:00Z');
const TS = String(Math.floor(AGORA.getTime() / 1000));
const hmac = (manifesto: string) => createHmac('sha256', SEGREDO).update(manifesto).digest('hex');

test('manifesto: id em minúsculas, pares ausentes omitidos', () => {
  assert.equal(montarManifesto('123456', 'req-1', TS), `id:123456;request-id:req-1;ts:${TS};`);
  assert.equal(montarManifesto('ABC9', 'req-1', TS), `id:abc9;request-id:req-1;ts:${TS};`);
  assert.equal(montarManifesto(undefined, 'req-1', TS), `request-id:req-1;ts:${TS};`);
  assert.equal(montarManifesto('123456', undefined, TS), `id:123456;ts:${TS};`);
});

test('aceita assinatura correta', () => {
  const v1 = hmac(`id:123456;request-id:req-1;ts:${TS};`);
  assert.equal(verificarAssinaturaWebhook({ xSignature: `ts=${TS},v1=${v1}`, xRequestId: 'req-1', dataId: '123456', segredo: SEGREDO, agora: AGORA }), true);
  // espaços e ordem invertida no cabeçalho
  assert.equal(verificarAssinaturaWebhook({ xSignature: ` v1=${v1} , ts=${TS}`, xRequestId: 'req-1', dataId: '123456', segredo: SEGREDO, agora: AGORA }), true);
});

test('recusa assinatura adulterada, ausente, malformada ou fora da tolerância', () => {
  const v1 = hmac(`id:123456;request-id:req-1;ts:${TS};`);
  const base = { xRequestId: 'req-1', dataId: '123456', segredo: SEGREDO, agora: AGORA };
  assert.equal(verificarAssinaturaWebhook({ ...base, xSignature: `ts=${TS},v1=${v1.replace(/^./, c => (c === '0' ? '1' : '0'))}` }), false);
  assert.equal(verificarAssinaturaWebhook({ ...base, xSignature: undefined }), false);
  assert.equal(verificarAssinaturaWebhook({ ...base, xSignature: `ts=${TS}` }), false);
  assert.equal(verificarAssinaturaWebhook({ ...base, xSignature: `ts=abc,v1=${v1}` }), false);
  assert.equal(verificarAssinaturaWebhook({ ...base, dataId: '999', xSignature: `ts=${TS},v1=${v1}` }), false);
  const velho = String(Number(TS) - 11 * 60);
  assert.equal(verificarAssinaturaWebhook({ ...base, xSignature: `ts=${velho},v1=${hmac(`id:123456;request-id:req-1;ts:${velho};`)}` }), false);
});

test('ts em milissegundos também é aceito', () => {
  const tsMs = String(AGORA.getTime());
  const v1 = hmac(`id:123456;request-id:req-1;ts:${tsMs};`);
  assert.equal(verificarAssinaturaWebhook({ xSignature: `ts=${tsMs},v1=${v1}`, xRequestId: 'req-1', dataId: '123456', segredo: SEGREDO, agora: AGORA }), true);
});

test('Ed25519: a assinatura do corpo confere com a chave pública', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const corpo = JSON.stringify({ external_reference: 'abc-1', transactions: [] });
  const assinatura = assinarCorpoPayout(corpo, pem);
  assert.equal(verify(null, Buffer.from(corpo), publicKey, Buffer.from(assinatura, 'base64')), true);
  assert.equal(verify(null, Buffer.from(corpo + ' '), publicKey, Buffer.from(assinatura, 'base64')), false);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-assinatura.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/mercadopago/assinatura.ts
import { createHmac, createPrivateKey, sign, timingSafeEqual } from 'node:crypto';

/** Tolerância do carimbo de tempo do webhook: não documentada pelo MP [NV]; 10 min (Spec §10.4). */
export const TOLERANCIA_WEBHOOK_SEGUNDOS = 600;

/** Manifesto do MP [F]: `id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;`; par ausente é omitido. */
export function montarManifesto(dataId: string | undefined, requestId: string | undefined, ts: string): string {
  return `${dataId ? `id:${dataId.toLowerCase()};` : ''}${requestId ? `request-id:${requestId};` : ''}ts:${ts};`;
}

export interface EntradaWebhook {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  /** `data.id` da query string. */
  dataId: string | undefined;
  segredo: string;
  agora: Date;
}

/** HMAC-SHA256 hex do manifesto, comparado em tempo constante com `v1` [F]. */
export function verificarAssinaturaWebhook({ xSignature, xRequestId, dataId, segredo, agora }: EntradaWebhook): boolean {
  if (!xSignature) return false;
  let ts: string | undefined;
  let v1: string | undefined;
  for (const parte of xSignature.split(',')) {
    const separador = parte.indexOf('=');
    if (separador < 0) continue;
    const chave = parte.slice(0, separador).trim();
    const valor = parte.slice(separador + 1).trim();
    if (chave === 'ts') ts = valor;
    else if (chave === 'v1') v1 = valor;
  }
  if (!ts || !v1 || !/^\d{1,16}$/.test(ts) || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  // O exemplo do MP usa segundos; aceita milissegundos por segurança.
  const segundos = ts.length > 11 ? Math.floor(Number(ts) / 1000) : Number(ts);
  if (Math.abs(agora.getTime() / 1000 - segundos) > TOLERANCIA_WEBHOOK_SEGUNDOS) return false;
  const esperado = createHmac('sha256', segredo).update(montarManifesto(dataId, xRequestId, ts)).digest();
  const recebido = Buffer.from(v1, 'hex');
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

/** `X-signature` do Payouts em produção [F]: Ed25519 dos bytes exatos do corpo, em Base64. */
export function assinarCorpoPayout(corpo: string, chavePrivadaPem: string): string {
  return sign(null, Buffer.from(corpo, 'utf8'), createPrivateKey(chavePrivadaPem)).toString('base64');
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-assinatura.test.ts`
Expected: PASS (5 testes).

### Task 7: Classificação do pagamento e mensagens de recusa

**Files:**
- Create: `backend/src/contratacao/status-mp.ts`
- Test: `backend/test/mp-status.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/mp-status.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { classificarPagamento, emAnalise, emDesafio3ds, mensagemDeRecusa } from '../src/contratacao/status-mp.js';

test('mapeamento de status (Spec §10.3)', () => {
  for (const s of ['pending', 'in_process', 'authorized']) assert.equal(classificarPagamento(s, null), 'pendente', s);
  assert.equal(classificarPagamento('rejected', 'cc_rejected_insufficient_amount'), 'recusado');
  assert.equal(classificarPagamento('cancelled', 'expired'), 'cancelado');
  assert.equal(classificarPagamento('refunded', 'refunded'), 'devolvido');
  for (const s of ['charged_back', 'in_mediation']) assert.equal(classificarPagamento(s, null), 'contestado', s);
  assert.equal(classificarPagamento('qualquer_outro', 'accredited'), 'desconhecido');
});

test('approved/accredited confirma o crédito', () => {
  assert.equal(classificarPagamento('approved', 'accredited'), 'aprovado');
});

test('approved/partially_refunded classifica o reembolso parcial', () => {
  assert.equal(classificarPagamento('approved', 'partially_refunded'), 'reembolsado_parcialmente');
});

test('approved com detalhe ausente ou desconhecido fica sem classificação conclusiva', () => {
  assert.equal(classificarPagamento('approved', null), 'desconhecido');
  assert.equal(classificarPagamento('approved', 'novo_status_detail'), 'desconhecido');
});

test('3DS e análise', () => {
  assert.equal(emDesafio3ds('pending', 'pending_challenge'), true);
  assert.equal(emDesafio3ds('pending', 'pending_waiting_transfer'), false);
  assert.equal(emAnalise('in_process'), true);
  assert.equal(emAnalise('pending'), false);
});

test('mensagens de recusa por status_detail, com genérica para o resto', () => {
  assert.equal(mensagemDeRecusa('cc_rejected_bad_filled_security_code'), 'Confira o código de segurança do cartão.');
  assert.equal(mensagemDeRecusa('cc_rejected_call_for_authorize'), 'Autorize o pagamento com o banco emissor do cartão e tente de novo.');
  assert.equal(mensagemDeRecusa('cc_rejected_insufficient_amount'), 'Saldo ou limite insuficiente no cartão.');
  assert.equal(mensagemDeRecusa('cc_rejected_high_risk'), 'Pagamento recusado. Tente pagar com Pix ou com outro cartão.');
  assert.equal(mensagemDeRecusa('cc_rejected_blacklist'), 'Pagamento recusado. Tente pagar com Pix ou com outro cartão.');
  assert.equal(mensagemDeRecusa('cc_rejected_duplicated_payment'), 'Já existe um pagamento igual. Use outro cartão ou pague com Pix.');
  assert.equal(mensagemDeRecusa('cc_rejected_max_attempts'), 'Limite de tentativas atingido. Use outro cartão ou pague com Pix.');
  assert.equal(mensagemDeRecusa('cc_rejected_3ds_challenge'), 'A autenticação do cartão não foi concluída. Tente de novo ou use outro meio.');
  assert.equal(mensagemDeRecusa('cc_rejected_other_reason'), 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.');
  assert.equal(mensagemDeRecusa(null), 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.');
});

test('detalhes desconhecidos sempre retornam a mensagem genérica', () => {
  for (const detalhe of ['toString', 'constructor', '__proto__']) {
    assert.equal(mensagemDeRecusa(detalhe), 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.');
  }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-status.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/status-mp.ts
/** Classe do pagamento da Payments API [F] (Spec §10.3). `desconhecido` não gera transição (só log de aviso). */
export type ClassePagamento =
  | 'aprovado'
  | 'reembolsado_parcialmente'
  | 'pendente'
  | 'recusado'
  | 'cancelado'
  | 'devolvido'
  | 'contestado'
  | 'desconhecido';

export function classificarPagamento(status: string, statusDetail: string | null): ClassePagamento {
  switch (status) {
    case 'approved':
      if (statusDetail === 'accredited') return 'aprovado';
      if (statusDetail === 'partially_refunded') return 'reembolsado_parcialmente';
      return 'desconhecido';
    case 'pending':
    case 'in_process':
    case 'authorized': return 'pendente'; // authorized não ocorre com captura automática; tratado como pendente por segurança
    case 'rejected': return 'recusado';
    case 'cancelled': return 'cancelado';
    case 'refunded': return 'devolvido';
    case 'charged_back':
    case 'in_mediation': return 'contestado';
    default: return 'desconhecido';
  }
}

export const emDesafio3ds = (status: string, statusDetail: string | null) => status === 'pending' && statusDetail === 'pending_challenge';
export const emAnalise = (status: string) => status === 'in_process';

const GENERICA = 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.';
const OUTRO_MEIO = 'Pagamento recusado. Tente pagar com Pix ou com outro cartão.';
const MENSAGENS: Record<string, string> = {
  cc_rejected_bad_filled_security_code: 'Confira o código de segurança do cartão.',
  cc_rejected_bad_filled_card_number: 'Confira o número do cartão.',
  cc_rejected_bad_filled_date: 'Confira a data de validade do cartão.',
  cc_rejected_bad_filled_other: 'Confira os dados do cartão.',
  cc_rejected_call_for_authorize: 'Autorize o pagamento com o banco emissor do cartão e tente de novo.',
  cc_rejected_card_disabled: 'Cartão desativado. Fale com o banco emissor ou use outro cartão.',
  cc_rejected_insufficient_amount: 'Saldo ou limite insuficiente no cartão.',
  cc_rejected_high_risk: OUTRO_MEIO,
  cc_rejected_blacklist: OUTRO_MEIO,
  cc_rejected_duplicated_payment: 'Já existe um pagamento igual. Use outro cartão ou pague com Pix.',
  cc_rejected_max_attempts: 'Limite de tentativas atingido. Use outro cartão ou pague com Pix.',
  cc_rejected_3ds_challenge: 'A autenticação do cartão não foi concluída. Tente de novo ou use outro meio.',
  cc_rejected_3ds_mandatory: 'Este cartão exige autenticação. Tente de novo ou use outro meio.',
  cc_rejected_invalid_installments: 'O cartão não aceita pagamento à vista neste valor. Use outro cartão ou Pix.',
  cc_amount_rate_limit_exceeded: 'Valor acima do limite do cartão. Use outro cartão ou pague com Pix.',
};

export function mensagemDeRecusa(statusDetail: string | null): string {
  if (statusDetail === null || !Object.hasOwn(MENSAGENS, statusDetail)) return GENERICA;
  return MENSAGENS[statusDetail] ?? GENERICA;
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-status.test.ts`
Expected: PASS (7 testes).

### Task 8: Classificação da transação do Payout

**Files:**
- Create: `backend/src/repasse/status-payout.ts`
- Test: `backend/test/payout-status.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/payout-status.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { classificarTransacaoPayout } from '../src/repasse/status-payout.js';

test('sucesso exige crédito confirmado', () => {
  assert.equal(classificarTransacaoPayout('success', 'accredited'), 'sucesso');
  for (const detalhe of ['in_progress', 'desconhecido', null]) {
    assert.equal(classificarTransacaoPayout('success', detalhe), 'pendente');
  }
});

test('erros sem estado final confirmado continuam pendentes', () => {
  for (const detalhe of ['downstream_service_unavailable', 'account_finder_internal_error',
    'processing_cancelled', 'failed', 'incomplete_recipient_data', 'desconhecido', null]) {
    assert.equal(classificarTransacaoPayout('error', detalhe), 'pendente');
  }
});

test('estados intermediários continuam pendentes (seguir consultando)', () => {
  for (const s of ['created', 'approved', 'processed', 'pending', 'in_process', 'transaction_in_process', 'desconhecido']) {
    assert.equal(classificarTransacaoPayout(s, null), 'pendente', s);
  }
});

test('rejeições classificadas pelo detalhe', () => {
  assert.equal(classificarTransacaoPayout('rejected', 'insufficient_funds'), 'saldo_insuficiente');
  assert.equal(classificarTransacaoPayout('error', 'invalid_chave_pix'), 'chave_invalida');
  assert.equal(classificarTransacaoPayout('error', 'missing_pix_alias'), 'chave_invalida');
  for (const d of ['high_risk', 'review_manual', 'by_bank', 'outro_motivo']) {
    assert.equal(classificarTransacaoPayout('rejected', d), 'bloqueado', d);
  }
  assert.equal(classificarTransacaoPayout('refunded', null), 'bloqueado');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/payout-status.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/status-payout.ts
/**
 * Classe de uma transação de Payout (Spec §9.5). Códigos conferidos na doc de status e erros [F]; a lista exata de
 * detalhes de chave inválida é item [NV] da Spec §19 (8): confirmar no roteiro manual (Task 58) e ampliar CHAVE_INVALIDA se preciso.
 * - pendente: seguir consultando (nunca cria nova tentativa).
 * - saldo_insuficiente: nova tentativa com backoff (mesmo repasse, nova referência).
 * - chave_invalida: repasse volta para aguardando_chave.
 * - bloqueado: rejeição final que exige ação humana (admin-cli).
 */
export type ClasseTransacaoPayout = 'sucesso' | 'pendente' | 'saldo_insuficiente' | 'chave_invalida' | 'bloqueado';

const CHAVE_INVALIDA = new Set(['invalid_chave_pix', 'missing_pix_alias']);

export function classificarTransacaoPayout(status: string, statusDetail: string | null): ClasseTransacaoPayout {
  const detalhe = statusDetail ?? '';
  if (status === 'success' && detalhe === 'accredited') return 'sucesso';
  if (status === 'error' && CHAVE_INVALIDA.has(detalhe)) return 'chave_invalida';
  if (status === 'rejected' && detalhe === 'insufficient_funds') return 'saldo_insuficiente';
  if (status === 'rejected' || status === 'refunded') return 'bloqueado';
  return 'pendente';
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/payout-status.test.ts`
Expected: PASS (4 testes).

### Fechamento da E1

- [x] **Step 1: Rodar a suíte e o typecheck do backend**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: todos os testes PASS (os PG pulados sem variável); typecheck sem erros.

---


## E2 — Ocupação na agenda

**Snapshot de disponibilidade (Tasks 10–12).** `AgendaStore.listarDisponibilidade` obtém bloqueios manuais e ocupações ativas no mesmo SELECT. Use `UNION ALL` com `NULL::boolean` no ramo manual e `expira_em IS NULL` no ramo de ocupações para distinguir os tipos. Preserve a ordenação por data e hora e a data ISO. O fake obtém as duas coleções na mesma execução. `listarDias` e `indisponiveis` usam esse método como fonte; o contrato HTTP e as consultas auxiliares se mantêm. A leitura não disputa o lock de escrita.

A regressão no PG real intercala as operações sem temporizadores. Comece com uma reserva ativa. Depois do primeiro SELECT, use um segundo cliente para criar um bloqueio manual e liberar a reserva, nessa ordem, antes de devolver o resultado ao leitor. O snapshot inicial vê a reserva e o seguinte vê o bloqueio. Em ambos, o bloco deve permanecer indisponível na consulta do mês e na oferta de início. Dois SELECTs sucessivos em Read Committed podem ver snapshots diferentes. [Isolamento de transações no PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html#XACT-READ-COMMITTED)


Decisão de desenho desta etapa: as quatro operações da Spec §5 (`ocupar`, `renovar`, `tornarPermanente`, `readquirir`) são **uma só função `ocupar`**: ela trava a agenda do artista, apaga as ocupações vencidas daqueles blocos, confere os bloqueios manuais e grava os blocos com `ON CONFLICT ... WHERE contratacao_id = EXCLUDED.contratacao_id`. Chamar de novo para a mesma contratação renova (`expiraEm` futuro), torna permanente (`expiraEm = null`) ou readquire (se a linha tiver vencido e ninguém tiver tomado). `liberar` é separado e não trava. Um `SAVEPOINT` desfaz gravação parcial quando algum bloco pertence a outra contratação.

### Task 9: Tabela e SQL das ocupações (`agenda/lock.ts`, `agenda/ocupacoes.ts`)

**Files:**
- Create: `backend/src/agenda/lock.ts`
- Create: `backend/src/agenda/ocupacoes.ts`
- Modify: `backend/src/agenda/store.ts` (lock importado; `initialize` cria também `agenda_ocupacoes`)
- Test: `backend/test/agenda-ocupacoes-pg.test.ts` (PG real, `AGENDA_TEST_DATABASE`)

- [x] **Step 1: Write the failing test**

```ts
// backend/test/agenda-ocupacoes-pg.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAuthStore } from '../src/auth/store.js';
import { createPool } from '../src/database.js';
import { liberar, ocupar, type PedidoDeOcupacao } from '../src/agenda/ocupacoes.js';
import { createAgendaStore } from '../src/agenda/store.js';
import { emTransacao } from '../src/transacao.js';

const banco = process.env.AGENDA_TEST_DATABASE;
test('PostgreSQL: ocupações da agenda (PK por bloco, vencimento, lock com bloqueios)', { skip: !banco }, async t => {
  assert.match(banco!, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const store = createAgendaStore(pool);
  const criados: string[] = [];
  const novoArtista = async () => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ('Ocupação Teste', $1, 'x', 'artista') RETURNING id`,
      [`ocupacao-${randomUUID()}@teste.example`],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT do usuário não devolveu linha.');
    criados.push(id);
    return id;
  };
  const ocuparEm = (pedido: PedidoDeOcupacao) => emTransacao(pool, cliente => ocupar(cliente, pedido));
  const linhas = async (artistaId: string, data: string) => (await pool.query<{ hora: number; contratacao_id: string; permanente: boolean }>(
    `SELECT hora, contratacao_id, expira_em IS NULL AS permanente FROM primeshow.agenda_ocupacoes
     WHERE artista_id = $1 AND data = $2::date ORDER BY hora`, [artistaId, data])).rows;
  const emMinutos = (minutos: number) => new Date(Date.now() + minutos * 60_000);
  try {
    await createAuthStore(pool).initialize(); // a FK aponta para usuarios
    await store.initialize();

    await t.test('ocupa N blocos e recusa outra contratação sem gravar nada parcial', async () => {
      const id = await novoArtista();
      const c1 = randomUUID();
      const c2 = randomUUID();
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-01', horas: [21, 22], contratacaoId: c1, expiraEm: emMinutos(30) }), 'ocupado');
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-01', horas: [22, 23, 0], contratacaoId: c2, expiraEm: emMinutos(30) }), 'indisponivel');
      assert.deepEqual((await linhas(id, '2027-02-01')).map(l => [l.hora, l.contratacao_id]), [[21, c1], [22, c1]]);
    });

    await t.test('bloqueio manual impede a ocupação', async () => {
      const id = await novoArtista();
      await store.substituirDia(id, '2027-02-02', [22]);
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-02', horas: [21, 22], contratacaoId: randomUUID(), expiraEm: emMinutos(30) }), 'indisponivel');
      assert.deepEqual(await linhas(id, '2027-02-02'), []);
    });

    await t.test('ocupação vencida é reaproveitada na própria escrita (sem varredor)', async () => {
      const id = await novoArtista();
      const c1 = randomUUID();
      const c2 = randomUUID();
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-03', horas: [20], contratacaoId: c1, expiraEm: emMinutos(-1) }), 'ocupado');
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-03', horas: [20], contratacaoId: c2, expiraEm: emMinutos(30) }), 'ocupado');
      assert.deepEqual((await linhas(id, '2027-02-03')).map(l => l.contratacao_id), [c2]);
    });

    await t.test('a mesma contratação renova, readquire e torna permanente; liberar não apaga permanente', async () => {
      const id = await novoArtista();
      const c1 = randomUUID();
      const pedido = { artistaId: id, data: '2027-02-04', horas: [18, 19], contratacaoId: c1 };
      assert.equal(await ocuparEm({ ...pedido, expiraEm: emMinutos(30) }), 'ocupado');
      assert.equal(await ocuparEm({ ...pedido, expiraEm: emMinutos(45) }), 'ocupado'); // renovar
      assert.equal(await ocuparEm({ ...pedido, expiraEm: emMinutos(-1) }), 'ocupado'); // vence
      assert.equal(await ocuparEm({ ...pedido, expiraEm: emMinutos(30) }), 'ocupado'); // readquire (ninguém tomou)
      assert.equal(await ocuparEm({ ...pedido, expiraEm: null }), 'ocupado'); // permanente
      assert.ok((await linhas(id, '2027-02-04')).every(l => l.permanente));
      assert.equal(await emTransacao(pool, cliente => liberar(cliente, c1)), 0);
      assert.equal((await linhas(id, '2027-02-04')).length, 2);
      assert.equal(await ocuparEm({ artistaId: id, data: '2027-02-04', horas: [19], contratacaoId: randomUUID(), expiraEm: emMinutos(30) }), 'indisponivel');
    });

    await t.test('liberar apaga só as temporárias da contratação', async () => {
      const id = await novoArtista();
      const c1 = randomUUID();
      const c2 = randomUUID();
      await ocuparEm({ artistaId: id, data: '2027-02-05', horas: [10, 11], contratacaoId: c1, expiraEm: emMinutos(30) });
      await ocuparEm({ artistaId: id, data: '2027-02-05', horas: [14], contratacaoId: c2, expiraEm: emMinutos(30) });
      assert.equal(await emTransacao(pool, cliente => liberar(cliente, c1)), 2);
      assert.deepEqual((await linhas(id, '2027-02-05')).map(l => l.contratacao_id), [c2]);
    });

    await t.test('20 contratações simultâneas no mesmo horário: exatamente uma vence', async () => {
      const id = await novoArtista();
      const resultados = await Promise.all(Array.from({ length: 20 }, () =>
        ocuparEm({ artistaId: id, data: '2027-02-06', horas: [20, 21, 22], contratacaoId: randomUUID(), expiraEm: emMinutos(30) })));
      assert.equal(resultados.filter(r => r === 'ocupado').length, 1);
      const final = await linhas(id, '2027-02-06');
      assert.equal(final.length, 3);
      assert.equal(new Set(final.map(l => l.contratacao_id)).size, 1);
    });

    await t.test('sobreposições parciais simultâneas: cada vencedora fica com todos os seus blocos', async () => {
      const id = await novoArtista();
      const pedidos = Array.from({ length: 12 }, (_, i) => ({
        artistaId: id, data: '2027-02-07', horas: i % 2 === 0 ? [20, 21] : [21, 22], contratacaoId: randomUUID(), expiraEm: emMinutos(30),
      }));
      await Promise.all(pedidos.map(ocuparEm));
      const final = await linhas(id, '2027-02-07');
      for (const pedido of pedidos) {
        const dela = final.filter(l => l.contratacao_id === pedido.contratacaoId).length;
        assert.ok(dela === 0 || dela === pedido.horas.length, `contratação com ${dela} de ${pedido.horas.length} blocos`);
      }
    });

    await t.test('ocupação e edição do artista em paralelo não falham e respeitam o bloqueio gravado antes', async () => {
      const id = await novoArtista();
      for (let dia = 10; dia < 20; dia++) {
        const data = `2027-02-${dia}`;
        const [resultado] = await Promise.all([
          ocuparEm({ artistaId: id, data, horas: [22], contratacaoId: randomUUID(), expiraEm: emMinutos(30) }),
          store.substituirDia(id, data, [22]),
        ]);
        if (resultado === 'indisponivel') assert.deepEqual((await store.listarBloqueios(id, data, data)).map(b => b.hora), [22]);
      }
    });

    await t.test('CHECK recusa a hora 5 e horas repetidas são erro de programação', async () => {
      const id = await novoArtista();
      await assert.rejects(ocuparEm({ artistaId: id, data: '2027-02-21', horas: [5], contratacaoId: randomUUID(), expiraEm: null }),
        (erro: { code?: string }) => erro.code === '23514');
      await assert.rejects(ocuparEm({ artistaId: id, data: '2027-02-21', horas: [20, 20], contratacaoId: randomUUID(), expiraEm: null }), /repetidas/);
    });

    await t.test('apagar o artista apaga as ocupações (FK em cascata)', async () => {
      const id = await novoArtista();
      await ocuparEm({ artistaId: id, data: '2027-02-22', horas: [20], contratacaoId: randomUUID(), expiraEm: null });
      await pool.query('DELETE FROM primeshow.usuarios WHERE id = $1', [id]);
      assert.deepEqual(await linhas(id, '2027-02-22'), []);
    });
  } finally {
    await pool.query('DELETE FROM primeshow.usuarios WHERE id = ANY($1::uuid[])', [criados]);
    await pool.end();
  }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=<banco_de_teste> node --import tsx --test test/agenda-ocupacoes-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`src/agenda/ocupacoes.js`). Sem a variável o teste aparece como `skipped`, o que **não** vale como verificação.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/agenda/lock.ts
import type pg from 'pg';

/**
 * Primeira chave do advisory lock de duas chaves int4 (a segunda é o hash do artista). Esse espaço de chaves
 * não colide com o lock de chave única bigint da prospecção (77834111). Uma colisão de hashtext entre
 * artistas só serializa os dois, sem efeito incorreto.
 */
export const AGENDA_LOCK = 77834201;

/**
 * Serializa, dentro da transação do chamador, toda escrita na agenda do artista: bloqueios manuais e ocupações
 * por contratação. Sem ele, "conferir bloqueio" e "gravar ocupação" seriam check-then-act entre duas tabelas.
 */
export const travarAgendaDoArtista = (cliente: pg.ClientBase, artistaId: string) =>
  cliente.query('SELECT pg_advisory_xact_lock($1::int, hashtext($2::text))', [AGENDA_LOCK, artistaId]);
```

```ts
// backend/src/agenda/ocupacoes.ts
import type pg from 'pg';
import { travarAgendaDoArtista } from './lock.js';

/** Criadas no `initialize()` do store da agenda, sob o mesmo lock de schema (Spec §6.3). */
export const SQL_TABELA_OCUPACOES = `CREATE TABLE IF NOT EXISTS primeshow.agenda_ocupacoes (
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  data date NOT NULL,
  hora smallint NOT NULL CHECK (hora BETWEEN 0 AND 23 AND hora <> 5),
  contratacao_id uuid NOT NULL,
  expira_em timestamptz,
  PRIMARY KEY (artista_id, data, hora)
)`;
export const SQL_INDICE_OCUPACOES = 'CREATE INDEX IF NOT EXISTS agenda_ocupacoes_contratacao ON primeshow.agenda_ocupacoes (contratacao_id)';

/** `expiraEm` null = permanente (contratação confirmada). */
export interface PedidoDeOcupacao { artistaId: string; data: string; horas: number[]; contratacaoId: string; expiraEm: Date | null }
export type ResultadoOcupacao = 'ocupado' | 'indisponivel';

/**
 * Ocupa os blocos para a contratação, DENTRO da transação do chamador (usa SAVEPOINT; exige BEGIN aberto).
 * Mesma contratação de novo = renovar / tornar permanente / readquirir. 'indisponivel' não deixa gravação parcial.
 * A PK (artista_id, data, hora) é a invariante contra reserva dupla; o lock serializa com os bloqueios manuais.
 * O relógio é sempre o do banco (now()).
 */
export async function ocupar(cliente: pg.ClientBase, { artistaId, data, horas, contratacaoId, expiraEm }: PedidoDeOcupacao): Promise<ResultadoOcupacao> {
  if (horas.length === 0) throw new Error('Ocupação sem horas.');
  if (new Set(horas).size !== horas.length) throw new Error('Ocupação com horas repetidas.');
  await travarAgendaDoArtista(cliente, artistaId);
  await cliente.query(
    `DELETE FROM primeshow.agenda_ocupacoes
     WHERE artista_id = $1 AND data = $2::date AND hora = ANY($3::smallint[]) AND expira_em IS NOT NULL AND expira_em <= now()`,
    [artistaId, data, horas]);
  const bloqueio = await cliente.query(
    'SELECT 1 FROM primeshow.agenda_bloqueios WHERE usuario_id = $1 AND data = $2::date AND hora = ANY($3::smallint[]) LIMIT 1',
    [artistaId, data, horas]);
  if (bloqueio.rowCount) return 'indisponivel';
  await cliente.query('SAVEPOINT ocupar_agenda');
  const { rowCount } = await cliente.query(
    `INSERT INTO primeshow.agenda_ocupacoes (artista_id, data, hora, contratacao_id, expira_em)
     SELECT $1::uuid, $2::date, h, $4::uuid, $5::timestamptz FROM unnest($3::smallint[]) AS h
     ON CONFLICT (artista_id, data, hora) DO UPDATE SET expira_em = EXCLUDED.expira_em
     WHERE agenda_ocupacoes.contratacao_id = EXCLUDED.contratacao_id`,
    [artistaId, data, horas, contratacaoId, expiraEm]);
  if (rowCount !== horas.length) {
    await cliente.query('ROLLBACK TO SAVEPOINT ocupar_agenda');
    return 'indisponivel';
  }
  await cliente.query('RELEASE SAVEPOINT ocupar_agenda');
  return 'ocupado';
}

/**
 * Apaga as ocupações TEMPORÁRIAS da contratação. Sem lock: liberar nunca cria conflito, e assim nenhuma
 * transação precisa segurar o lock de dois artistas (evita deadlock). Devolve quantos blocos liberou.
 */
export async function liberar(cliente: pg.ClientBase, contratacaoId: string): Promise<number> {
  const { rowCount } = await cliente.query(
    'DELETE FROM primeshow.agenda_ocupacoes WHERE contratacao_id = $1 AND expira_em IS NOT NULL', [contratacaoId]);
  return rowCount ?? 0;
}
```

Em `backend/src/agenda/store.ts`, substitua o topo do arquivo (das importações até o fim de `travarArtista`, linhas 1–25) por:

```ts
import type pg from 'pg';
import { emTransacao } from '../transacao.js';
import { HORAS_DA_JANELA } from './janela.js';
import { travarAgendaDoArtista } from './lock.js';
import { SQL_INDICE_OCUPACOES, SQL_TABELA_OCUPACOES } from './ocupacoes.js';
import type { AgendaStore, Bloqueio } from './tipos.js';

export { AGENDA_LOCK } from './lock.js';

/**
 * Chave do advisory lock (bigint único) que serializa a criação das tabelas. CREATE TABLE IF NOT EXISTS
 * concorrente pode falhar no catálogo (23505 em pg_type_typname_nsp_index). Valor diferente do da prospecção (77834111).
 */
export const AGENDA_SCHEMA_LOCK = 77834202;

export function createAgendaStore(pool: pg.Pool): AgendaStore {
  /**
   * Serializa as gravações do mesmo artista (last-write-wins). Sem o lock, duas substituições simultâneas
   * do mesmo dia não se enxergam em Read Committed: daria erro de PK ou, com ON CONFLICT, a união das listas.
   * É o mesmo lock das ocupações por contratação (agenda/ocupacoes.ts).
   */
  const travarArtista = travarAgendaDoArtista;
```

E no `initialize()`, dentro do `emTransacao`, depois do `CREATE TABLE ... agenda_bloqueios`:

```ts
        await cliente.query(SQL_TABELA_OCUPACOES);
        await cliente.query(SQL_INDICE_OCUPACOES);
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=<banco_de_teste> node --import tsx --test --test-concurrency=1 test/agenda-ocupacoes-pg.test.ts test/agenda-pg.test.ts`
Expected: PASS nos dois arquivos (o teste antigo de `initialize` em paralelo continua verde com a tabela nova).

### Task 10: Listar ocupações ativas (store real e falso)

**Files:**
- Modify: `backend/src/agenda/tipos.ts`
- Modify: `backend/src/agenda/store.ts` (método `listarOcupacoes`)
- Modify: `backend/test/fakes-agenda.ts`
- Modify: `backend/test/agenda-ocupacoes-pg.test.ts` (novo subteste)
- Test: `backend/test/fakes-agenda.test.ts` (novo teste)

- [x] **Step 1: Write the failing tests**

Em `backend/test/agenda-ocupacoes-pg.test.ts`, antes do subteste "apagar o artista apaga as ocupações", acrescente:

```ts
    await t.test('listarOcupacoes: só as ativas, com a marca de confirmada, datas como texto', async () => {
      const id = await novoArtista();
      await ocuparEm({ artistaId: id, data: '2027-02-23', horas: [22, 23], contratacaoId: randomUUID(), expiraEm: null });
      await ocuparEm({ artistaId: id, data: '2027-02-23', horas: [10], contratacaoId: randomUUID(), expiraEm: emMinutos(30) });
      await ocuparEm({ artistaId: id, data: '2027-02-24', horas: [10], contratacaoId: randomUUID(), expiraEm: emMinutos(-1) });
      assert.deepEqual(await store.listarOcupacoes(id, '2027-02-23', '2027-02-24'), [
        { data: '2027-02-23', hora: 10, confirmada: false },
        { data: '2027-02-23', hora: 22, confirmada: true },
        { data: '2027-02-23', hora: 23, confirmada: true },
      ]);
    });
```

Ao fim de `backend/test/fakes-agenda.test.ts`:

```ts
test('store falso: ocupações definidas pelo teste aparecem por período, ordenadas', async () => {
  const store = criarAgendaStoreFalso();
  store.definirOcupacoes(U, [
    { data: '2027-01-12', hora: 22, confirmada: true },
    { data: '2027-01-11', hora: 10, confirmada: false },
  ]);
  assert.deepEqual(await store.listarOcupacoes(U, '2027-01-11', '2027-01-11'), [{ data: '2027-01-11', hora: 10, confirmada: false }]);
  assert.equal((await store.listarOcupacoes(U, '2027-01-01', '2027-01-31')).length, 2);
  assert.deepEqual(await store.listarOcupacoes('outro', '2027-01-01', '2027-01-31'), []);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/fakes-agenda.test.ts`
Expected: FAIL (`store.definirOcupacoes is not a function`).

- [x] **Step 3: Write minimal implementation**

Em `backend/src/agenda/tipos.ts`, depois de `interface Bloqueio`:

```ts
/** Um bloco ocupado por contratação e ainda ativo. `confirmada` = ocupação permanente (contratação confirmada). */
export interface OcupacaoAgenda { data: string; hora: number; confirmada: boolean }
```

E na interface `AgendaStore`, depois de `listarBloqueios`:

```ts
  /** Ocupações ativas (permanentes ou ainda não vencidas pelo relógio do banco) entre as datas, ordenadas por data e hora. */
  listarOcupacoes(usuarioId: string, de: string, ate: string): Promise<OcupacaoAgenda[]>;
```

Em `backend/src/agenda/store.ts`, troque o import de tipos por `import type { AgendaStore, Bloqueio, OcupacaoAgenda } from './tipos.js';` e, depois do método `listarBloqueios`, acrescente:

```ts
    async listarOcupacoes(usuarioId, de, ate) {
      const { rows } = await pool.query<OcupacaoAgenda>(
        `SELECT to_char(data, 'YYYY-MM-DD') AS data, hora, expira_em IS NULL AS confirmada
         FROM primeshow.agenda_ocupacoes
         WHERE artista_id = $1 AND data BETWEEN $2::date AND $3::date AND (expira_em IS NULL OR expira_em > now())
         ORDER BY data, hora`,
        [usuarioId, de, ate],
      );
      return rows;
    },
```

Em `backend/test/fakes-agenda.ts`:
1. Troque o import de tipos por `import type { AgendaStore, Bloqueio, OcupacaoAgenda } from '../src/agenda/tipos.js';`
2. Troque a assinatura por `export function criarAgendaStoreFalso(): AgendaStore & { readonly gravacoes: number; definirOcupacoes(usuarioId: string, lista: OcupacaoAgenda[]): void } {`
3. Logo depois de `let gravacoes = 0;` acrescente `const ocupacoes = new Map<string, OcupacaoAgenda[]>(); // ativas, como o SQL devolve`
4. No objeto devolvido, depois de `listarBloqueios`, acrescente:

```ts
    definirOcupacoes(usuarioId, lista) { ocupacoes.set(usuarioId, [...lista]); },
    async listarOcupacoes(usuarioId, de, ate) {
      return (ocupacoes.get(usuarioId) ?? [])
        .filter(o => o.data >= de && o.data <= ate)
        .sort((a, b) => a.data.localeCompare(b.data) || a.hora - b.hora)
        .map(o => ({ ...o }));
    },
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/fakes-agenda.test.ts && AGENDA_TEST_DATABASE=<banco_de_teste> node --import tsx --test test/agenda-ocupacoes-pg.test.ts`
Expected: PASS.

### Task 11: Agenda com ocupações (artista vê "contratado"/"reservado"; público vê bloqueio)

**Files:**
- Modify: `backend/src/agenda/tipos.ts` (`DiaDoArtista`, `AgendaServico.indisponiveis`)
- Modify: `backend/src/agenda/servico.ts` (arquivo inteiro abaixo)
- Modify: `backend/test/agenda-servico.test.ts` (expectativas antigas + testes novos)
- Modify: `backend/test/agenda-http.test.ts:92`

Regra (Spec §14.1): para o artista, `bloqueados` continua sendo **só os bloqueios manuais** (os únicos editáveis por `PUT /agenda/dias/:data`); as ocupações vêm em `contratados` (confirmadas) e `reservados` (temporárias, exibidas como "Bloqueado" e não editáveis). O `status` do dia conta tudo. O público recebe em `bloqueados` a união (manuais + ocupações), sem distinção e sem os campos novos.

- [x] **Step 1: Write the failing tests**

Em `backend/test/agenda-servico.test.ts`, atualize as expectativas existentes (o formato do dia do artista ganhou dois campos):

```ts
// linha 38
  assert.deepEqual(agenda.dias[0], { data: '2026-12-01', status: 'disponivel', bloqueados: [], contratados: [], reservados: [], editavel: true });
// linha 39
  assert.deepEqual(agenda.dias[1], { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00', '00:00'], contratados: [], reservados: [], editavel: true });
// linha 40
  assert.deepEqual(agenda.dias[2], { data: '2026-12-03', status: 'indisponivel', bloqueados: TODOS, contratados: [], reservados: [], editavel: true });
// linha 48
  assert.deepEqual(agenda.dias[1], { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00'], contratados: [], reservados: [], editavel: false });
// linha 66
  assert.deepEqual(trocado.dia, { data: '2026-12-10', status: 'parcial', bloqueados: ['06:00'], contratados: [], reservados: [], editavel: true });
// linha 68
  assert.deepEqual(liberado.dia, { data: '2026-12-10', status: 'disponivel', bloqueados: [], contratados: [], reservados: [], editavel: true });
// linhas 97 e 98
    { data: '2026-12-24', status: 'indisponivel', bloqueados: TODOS, contratados: [], reservados: [], editavel: true },
    { data: '2026-12-25', status: 'indisponivel', bloqueados: TODOS, contratados: [], reservados: [], editavel: true },
// linha 101
  assert.deepEqual(liberacao.dias, [{ data: '2026-12-24', status: 'disponivel', bloqueados: [], contratados: [], reservados: [], editavel: true }]);
```

Em `backend/test/agenda-http.test.ts`, linha 92:

```ts
  assert.deepEqual(await dia.json(), { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00', '00:00'], contratados: [], reservados: [], editavel: true });
```

Ao fim de `backend/test/agenda-servico.test.ts`:

```ts
test('ocupações: artista vê contratados e reservados à parte; o status conta tudo', async () => {
  const { servico, store } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-20', ['10:00']));
  store.definirOcupacoes(ARTISTA, [
    { data: '2026-12-20', hora: 22, confirmada: true },
    { data: '2026-12-20', hora: 23, confirmada: true },
    { data: '2026-12-20', hora: 0, confirmada: false },
  ]);
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.deepEqual(agenda.dias[19], {
    data: '2026-12-20', status: 'parcial', bloqueados: ['10:00'], contratados: ['22:00', '23:00'], reservados: ['00:00'], editavel: true,
  });
});

test('ocupações: o dia todo ocupado fica indisponível mesmo sem bloqueio manual', async () => {
  const { servico, store } = montar();
  store.definirOcupacoes(ARTISTA, HORAS_DA_JANELA.map(hora => ({ data: '2026-12-21', hora, confirmada: true })));
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.equal(agenda.dias[20]?.status, 'indisponivel');
  assert.deepEqual(agenda.dias[20]?.bloqueados, []);
  assert.deepEqual(agenda.dias[20]?.contratados, TODOS);
});

test('ocupações: público vê a união em bloqueados, sem distinguir, e sem campos internos', async () => {
  const { servico, store } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-20', ['22:00']));
  store.definirOcupacoes(ARTISTA, [
    { data: '2026-12-20', hora: 22, confirmada: true }, // coincide com o bloqueio manual: aparece uma vez
    { data: '2026-12-20', hora: 0, confirmada: false },
    { data: '2026-12-20', hora: 6, confirmada: true },
  ]);
  const { agenda } = sucesso(await servico.publica('ana-artista', '2026-12'));
  const dia = agenda.dias.find(d => d.data === '2026-12-20');
  assert.deepEqual(dia, { data: '2026-12-20', status: 'parcial', bloqueados: ['06:00', '22:00', '00:00'] });
});

test('ocupações: salvarDia mexe só nos manuais e devolve o dia com as ocupações', async () => {
  const { servico, store } = montar();
  store.definirOcupacoes(ARTISTA, [{ data: '2026-12-22', hora: 21, confirmada: true }]);
  const salvo = sucesso(await servico.salvarDia(ARTISTA, '2026-12-22', ['06:00']));
  assert.deepEqual(salvo.dia, { data: '2026-12-22', status: 'parcial', bloqueados: ['06:00'], contratados: ['21:00'], reservados: [], editavel: true });
  const lote = sucesso(await servico.aplicarLote(ARTISTA, ['2026-12-22'], 'disponivel'));
  assert.deepEqual(lote.dias[0]?.contratados, ['21:00']);
  assert.equal(lote.dias[0]?.status, 'parcial');
});

test('indisponiveis: união de bloqueios e ocupações por data', async () => {
  const { servico, store } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-20', ['10:00']));
  store.definirOcupacoes(ARTISTA, [{ data: '2026-12-20', hora: 22, confirmada: false }, { data: '2026-12-21', hora: 6, confirmada: true }]);
  const mapa = await servico.indisponiveis(ARTISTA, '2026-12-20', '2026-12-21');
  assert.deepEqual([...(mapa.get('2026-12-20') ?? [])].sort((a, b) => a - b), [10, 22]);
  assert.deepEqual([...(mapa.get('2026-12-21') ?? [])], [6]);
  assert.equal(mapa.has('2026-12-19'), false);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-servico.test.ts test/agenda-http.test.ts`
Expected: FAIL (dias sem `contratados`/`reservados`; `servico.indisponiveis is not a function`).

- [x] **Step 3: Write minimal implementation**

Em `backend/src/agenda/tipos.ts`, troque a linha de `DiaDoArtista` por:

```ts
/**
 * Para o artista: `bloqueados` = só os bloqueios manuais (os únicos editáveis). Ocupações por contratação vêm à parte:
 * `contratados` (confirmadas) e `reservados` (temporárias: reserva ou pagamento em curso). Todos em rótulos "HH:00".
 */
export interface DiaDoArtista extends DiaPublico { editavel: boolean; contratados: string[]; reservados: string[] }
```

E na interface `AgendaServico`, ao fim:

```ts
  /** Horas indisponíveis por data (bloqueio manual ou ocupação ativa). Base dos horários de início da contratação. */
  indisponiveis(usuarioId: string, de: string, ate: string): Promise<Map<string, Set<number>>>;
```

Substitua `backend/src/agenda/servico.ts` inteiro por:

```ts
// backend/src/agenda/servico.ts
import { slugValido } from '../portfolio/slug.js';
import { dataBr, dataValida, diasDoMes, editavel, hojeDaAgenda, horizonte, limitesDeMes, mesBr, mesValido } from './datas.js';
import { horaDoRotulo, ordenarHoras, rotuloDaHora, statusDoDia } from './janela.js';
import type { AgendaServico, AgendaStore, DiaDoArtista, DiaPublico, ErroData, Falha, FalhaDeMes } from './tipos.js';

interface Dependencias {
  store: AgendaStore;
  /** Regra de exposição do portfólio (exposto, ativo, papel artista; aceita slug antigo). null em qualquer outro caso. */
  artistaPorSlug(slug: string): Promise<{ usuarioId: string } | null>;
  relogio?: () => Date;
}

/** Mês no formato e dentro dos limites (de hoje ao horizonte). Exportada: a contratação usa a mesma regra. */
export function erroDeMes(mes: string, hoje: string): FalhaDeMes | null {
  if (!mesValido(mes)) return { ok: false, motivo: 'mes_invalido', detalhe: mes };
  const limites = limitesDeMes(hoje);
  if (mes < limites.primeiroMes || mes > limites.ultimoMes) {
    return { ok: false, motivo: 'mes_fora', detalhe: `${mesBr(limites.primeiroMes)} a ${mesBr(limites.ultimoMes)}`, limites };
  }
  return null;
}

const agruparPorData = (linhas: ReadonlyArray<{ data: string; hora: number }>) => {
  const porData = new Map<string, number[]>();
  for (const { data, hora } of linhas) porData.set(data, [...(porData.get(data) ?? []), hora]);
  return porData;
};
const rotulos = (horas: readonly number[] | undefined) => ordenarHoras([...new Set(horas ?? [])]).map(rotuloDaHora);

/** O público vê ocupações como bloqueio, sem distinção (Spec §14.1). */
function paraPublico({ data, status, bloqueados, contratados, reservados }: DiaDoArtista): DiaPublico {
  const horas = [...bloqueados, ...contratados, ...reservados].map(horaDoRotulo).filter((hora): hora is number => hora !== null);
  return { data, status, bloqueados: rotulos(horas) };
}

export function criarAgendaServico({ store, artistaPorSlug, relogio = () => new Date() }: Dependencias): AgendaServico {
  function erroDeData(data: string, hoje: string): Falha<ErroData> | null {
    if (!dataValida(data)) return { ok: false, motivo: 'data_invalida', detalhe: data };
    if (!editavel(data, hoje)) return { ok: false, motivo: 'data_fora', detalhe: `${dataBr(hoje)} até ${dataBr(horizonte(hoje))}` };
    return null;
  }

  /**
   * Dias das `datas` (ordenadas). Dia sem bloqueio nem ocupação fica disponível (D1); os rótulos seguem a ordem da janela;
   * o status conta bloqueios manuais e ocupações.
   */
  async function listarDias(usuarioId: string, datas: string[], hoje: string): Promise<DiaDoArtista[]> {
    const de = datas[0];
    const ate = datas.at(-1);
    if (!de || !ate) return [];
    const manuais = agruparPorData(await store.listarBloqueios(usuarioId, de, ate));
    const ocupacoes = await store.listarOcupacoes(usuarioId, de, ate);
    const contratados = agruparPorData(ocupacoes.filter(o => o.confirmada));
    const reservados = agruparPorData(ocupacoes.filter(o => !o.confirmada));
    return datas.map(data => {
      const todas = new Set([...(manuais.get(data) ?? []), ...(contratados.get(data) ?? []), ...(reservados.get(data) ?? [])]);
      return {
        data,
        status: statusDoDia(todas.size),
        bloqueados: rotulos(manuais.get(data)),
        contratados: rotulos(contratados.get(data)),
        reservados: rotulos(reservados.get(data)),
        editavel: editavel(data, hoje),
      };
    });
  }

  return {
    async doArtista(usuarioId, mes) {
      const hoje = hojeDaAgenda(relogio());
      const erro = erroDeMes(mes, hoje);
      if (erro) return erro;
      return { ok: true, agenda: { mes, hoje, limites: limitesDeMes(hoje), dias: await listarDias(usuarioId, diasDoMes(mes), hoje) } };
    },

    async publica(slug, mes) {
      const hoje = hojeDaAgenda(relogio());
      // O mês vem antes do artista: esse erro independe dele e não revela se ele existe.
      const erro = erroDeMes(mes, hoje);
      if (erro) return erro;
      const artista = slugValido(slug) ? await artistaPorSlug(slug) : null;
      if (!artista) return { ok: false, motivo: 'nao_encontrado' };
      // O público vê o mesmo período editável: de hoje até o horizonte (D11). Dias passados são omitidos.
      const dias = (await listarDias(artista.usuarioId, diasDoMes(mes), hoje)).filter(dia => dia.editavel).map(paraPublico);
      return { ok: true, agenda: { mes, hoje, limites: limitesDeMes(hoje), dias } };
    },

    async salvarDia(usuarioId, data, bloqueados) {
      const hoje = hojeDaAgenda(relogio());
      const erro = erroDeData(data, hoje);
      if (erro) return erro;
      const horas: number[] = [];
      for (const rotulo of bloqueados) {
        const hora = horaDoRotulo(rotulo);
        if (hora === null) return { ok: false, motivo: 'hora_invalida', detalhe: rotulo };
        if (horas.includes(hora)) return { ok: false, motivo: 'hora_repetida', detalhe: rotulo };
        horas.push(hora);
      }
      await store.substituirDia(usuarioId, data, ordenarHoras(horas));
      const [dia] = await listarDias(usuarioId, [data], hoje);
      if (!dia) throw new Error('O dia gravado não foi montado.');
      return { ok: true, dia };
    },

    async aplicarLote(usuarioId, datas, acao) {
      const hoje = hojeDaAgenda(relogio());
      // Tudo ou nada: valida todas as datas, na ordem enviada, antes de gravar qualquer uma.
      const vistas = new Set<string>();
      for (const data of datas) {
        const erro = erroDeData(data, hoje);
        if (erro) return erro;
        if (vistas.has(data)) return { ok: false, motivo: 'data_repetida', detalhe: dataBr(data) };
        vistas.add(data);
      }
      const ordenadas = [...vistas].sort();
      if (ordenadas.length === 0) return { ok: true, dias: [] };
      await store.aplicarLote(usuarioId, ordenadas, acao);
      return { ok: true, dias: await listarDias(usuarioId, ordenadas, hoje) };
    },

    async indisponiveis(usuarioId, de, ate) {
      const mapa = new Map<string, Set<number>>();
      const linhas = [...await store.listarBloqueios(usuarioId, de, ate), ...await store.listarOcupacoes(usuarioId, de, ate)];
      for (const { data, hora } of linhas) mapa.set(data, (mapa.get(data) ?? new Set<number>()).add(hora));
      return mapa;
    },
  };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-servico.test.ts test/agenda-http.test.ts test/fakes-agenda.test.ts && npm run typecheck`
Expected: PASS; typecheck sem erros.

### Task 12: Agenda pública pela API não revela ocupações + fechamento da E2

**Files:**
- Test: `backend/test/agenda-http.test.ts` (teste novo)

- [x] **Step 1: Write the test**

Em `backend/test/agenda-http.test.ts`, a função `iniciar()` passa a devolver também o store. Troque, dentro de `iniciar`, `store: criarAgendaStoreFalso(),` por `store,` e acrescente antes de `const servico = ...` a linha `const store = criarAgendaStoreFalso();`; no `return`, troque `return { pedir, fechar, consultas };` por `return { pedir, fechar, consultas, store };`. Depois acrescente ao fim do arquivo:

```ts
test('agenda HTTP: ocupações aparecem ao artista à parte e ao público só como bloqueio', async t => {
  const { pedir, fechar, store } = await iniciar();
  t.after(fechar);
  store.definirOcupacoes(ARTISTA, [
    { data: '2026-12-05', hora: 22, confirmada: true },
    { data: '2026-12-05', hora: 20, confirmada: false },
  ]);
  const doArtista = await (await pedir('GET', '/agenda/2026-12', { cookie: cookie('a') })).json() as { dias: Array<DiaJson & { contratados: string[]; reservados: string[] }> };
  const dia = doArtista.dias.find(d => d.data === '2026-12-05');
  assert.deepEqual(dia, { data: '2026-12-05', status: 'parcial', bloqueados: [], contratados: ['22:00'], reservados: ['20:00'], editavel: true });

  const resposta = await pedir('GET', '/artistas/ana-artista/agenda/2026-12');
  const texto = await resposta.text();
  for (const proibido of ['contratados', 'reservados', 'confirmada']) assert.equal(texto.includes(proibido), false, proibido);
  const publica = JSON.parse(texto) as { dias: DiaJson[] };
  assert.deepEqual(publica.dias.find(d => d.data === '2026-12-05'), { data: '2026-12-05', status: 'parcial', bloqueados: ['20:00', '22:00'] });
});
```

- [x] **Step 2: Run the test**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/agenda-http.test.ts`
Expected: PASS (a implementação da Task 11 já cobre; este teste fixa o contrato HTTP).

- [x] **Step 3: Fechamento da E2 — suíte, typecheck e PG real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck && AGENDA_TEST_DATABASE=<banco_de_teste> node --import tsx --test --test-concurrency=1 test/agenda-pg.test.ts test/agenda-ocupacoes-pg.test.ts`
Expected: tudo PASS, com os dois arquivos PG **executados** (não `skipped`).

---

## E3 — Perfil e condições de contratação

### Task 13: Telefone no perfil (`PUT/DELETE /perfil/telefone`)

**Files:**
- Modify: `backend/src/perfil/tipos.ts`, `backend/src/perfil/store.ts`, `backend/src/perfil/servico.ts`, `backend/src/perfil/rotas.ts`
- Create: `backend/test/fakes-perfil.ts`
- Test: `backend/test/perfil-telefone.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/fakes-perfil.ts
import type { Papel } from '../src/auth/tipos.js';
import { SEM_LINKS, type PerfilArmazenado, type PerfilStore } from '../src/perfil/tipos.js';

/** Store do perfil em memória, com o mesmo contrato do SQL. `criarUsuario` faz o papel do cadastro. Não é *.test.ts. */
export function criarPerfilStoreFalso(): PerfilStore & { criarUsuario(id: string, nome: string, papel: Papel): void } {
  const perfis = new Map<string, PerfilArmazenado>();
  const alterar = (id: string, mudanca: Partial<PerfilArmazenado>) => {
    const atual = perfis.get(id);
    if (atual) perfis.set(id, { ...atual, ...mudanca });
  };
  return {
    criarUsuario(id, nome, papel) {
      perfis.set(id, { nome, papel, vulgo: null, bio: null, links: { ...SEM_LINKS }, documento: null, foto: null, telefone: null });
    },
    async initialize() {},
    async buscar(id) {
      const perfil = perfis.get(id);
      return perfil ? { ...perfil, links: { ...perfil.links } } : null;
    },
    async salvarDados(id, dados) { alterar(id, { nome: dados.nome, vulgo: dados.vulgo, bio: dados.bio, links: { ...dados.links } }); },
    async salvarDocumento(id, documento) { alterar(id, { documento }); },
    async salvarTelefone(id, telefone) { alterar(id, { telefone }); },
    async trocarFoto(id, foto) {
      const anterior = perfis.get(id)?.foto ?? null;
      alterar(id, { foto });
      return anterior;
    },
    async buscarFoto() { return null; },
  };
}
```

```ts
// backend/test/perfil-telefone.test.ts
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { criarPerfilServico } from '../src/perfil/servico.js';
import { criarArmazenamentoLocal } from '../src/portfolio/armazenamento.js';
import { limparMetadados } from '../src/portfolio/limpar-metadados.js';
import { createHandler } from '../src/server.js';
import { criarPerfilStoreFalso } from './fakes-perfil.js';

const CONTRATANTE = '6c2e7a10-1b2c-4d3e-8f40-000000000002';
const SESSOES: Record<string, UsuarioPublico> = {
  ['b'.repeat(43)]: { id: CONTRATANTE, nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
  ['c'.repeat(43)]: { id: '6c2e7a10-1b2c-4d3e-8f40-000000000003', nome: 'Admin', email: 'admin@teste.example', papel: 'admin' },
};
const cookie = (letra: 'b' | 'c') => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};

async function montar() {
  const pasta = await mkdtemp(join(tmpdir(), 'primeshow-perfil-'));
  const store = criarPerfilStoreFalso();
  store.criarUsuario(CONTRATANTE, 'Caio', 'contratante');
  const armazenamento = criarArmazenamentoLocal(pasta);
  const servico = criarPerfilServico({
    store, armazenamento, cifra: criarCifra(randomBytes(32)), limparMetadados,
    slugs: { sincronizar: async () => {}, atual: async () => null },
  });
  const server = createServer(createHandler({ auth, perfil: { servico, armazenamento } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const pedir = (metodo: string, caminho: string, opcoes: { cookie?: string; json?: unknown } = {}) => fetch(base + caminho, {
    method: metodo,
    headers: { ...(opcoes.cookie ? { Cookie: opcoes.cookie } : {}), ...(opcoes.json !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: opcoes.json !== undefined ? JSON.stringify(opcoes.json) : undefined,
  });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(pasta, { recursive: true, force: true });
  };
  return { servico, pedir, fechar };
}

test('serviço: grava normalizado, recusa inválido sem alterar e remove', async t => {
  const { servico, fechar } = await montar();
  t.after(fechar);
  assert.equal((await servico.ver(CONTRATANTE))?.telefone, null);
  assert.equal(await servico.salvarTelefone(CONTRATANTE, '(11) 98765-4321'), '11987654321');
  assert.equal(await servico.salvarTelefone(CONTRATANTE, '123'), null);
  assert.equal((await servico.ver(CONTRATANTE))?.telefone, '11987654321');
  await servico.removerTelefone(CONTRATANTE);
  assert.equal((await servico.ver(CONTRATANTE))?.telefone, null);
});

test('HTTP: PUT e DELETE /perfil/telefone com sessão e papel', async t => {
  const { pedir, fechar } = await montar();
  t.after(fechar);
  assert.equal((await pedir('PUT', '/perfil/telefone', { json: { telefone: '11987654321' } })).status, 401);
  assert.equal((await pedir('PUT', '/perfil/telefone', { cookie: cookie('c'), json: { telefone: '11987654321' } })).status, 403);

  const salvo = await pedir('PUT', '/perfil/telefone', { cookie: cookie('b'), json: { telefone: '+55 (11) 98765-4321' } });
  assert.equal(salvo.status, 200);
  assert.deepEqual(await salvo.json(), { telefone: '11987654321' });
  assert.equal(((await (await pedir('GET', '/perfil', { cookie: cookie('b') })).json()) as { telefone: string | null }).telefone, '11987654321');

  const invalido = await pedir('PUT', '/perfil/telefone', { cookie: cookie('b'), json: { telefone: '1234' } });
  assert.equal(invalido.status, 400);
  assert.deepEqual(await invalido.json(), { erro: 'Telefone inválido. Informe DDD e número, como (11) 98765-4321.' });
  assert.equal((await pedir('PUT', '/perfil/telefone', { cookie: cookie('b'), json: { fone: '11987654321' } })).status, 400);

  const removido = await pedir('DELETE', '/perfil/telefone', { cookie: cookie('b') });
  assert.equal(removido.status, 204);
  assert.equal(((await (await pedir('GET', '/perfil', { cookie: cookie('b') })).json()) as { telefone: string | null }).telefone, null);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/perfil-telefone.test.ts`
Expected: FAIL (`servico.salvarTelefone is not a function` e 404 em `/perfil/telefone`).

- [x] **Step 3: Write minimal implementation**

`backend/src/perfil/tipos.ts`:
- Em `PerfilArmazenado`, troque a última linha por `  documento: DocumentoCifrado | null; foto: FotoArmazenada | null; telefone: string | null;`
- Em `PerfilStore`, depois de `salvarDocumento`, acrescente `  salvarTelefone(usuarioId: string, telefone: string | null): Promise<void>;`
- Em `PerfilPublico`, depois de `documento: ...`, acrescente:

```ts
  /** DDD + número, só dígitos. Visível ao dono e ao artista de uma contratação confirmada (Spec §16). */
  telefone: string | null;
```

- Em `PerfilServico`, depois de `removerDocumento`, acrescente:

```ts
  /** null = telefone inválido (nada é gravado). Devolve o telefone normalizado. */
  salvarTelefone(id: string, texto: string): Promise<string | null>;
  removerTelefone(id: string): Promise<void>;
```

`backend/src/perfil/store.ts`:
- No topo: `import { TELEFONE_REGEX_SQL } from './telefone.js';`
- Em `LinhaPerfil`, acrescente `telefone: string | null;` depois de `documento_cifrado`.
- No `initialize()`, depois do `ALTER TABLE` existente, acrescente (a regex é constante do código, não entrada do usuário):

```ts
      await pool.query(`ALTER TABLE primeshow.perfis
        ADD COLUMN IF NOT EXISTS telefone text CHECK (telefone IS NULL OR telefone ~ '${TELEFONE_REGEX_SQL}')`);
```

- Em `buscar`, acrescente `p.telefone` ao `SELECT` (depois de `p.documento_cifrado,`) e `telefone: l.telefone` ao objeto devolvido (depois de `documento: documentoDe(l), foto: fotoDe(l)`).
- Depois de `salvarDocumento`, acrescente:

```ts
    async salvarTelefone(usuarioId, telefone) {
      await pool.query(
        `INSERT INTO primeshow.perfis (usuario_id, telefone) VALUES ($1, $2)
         ON CONFLICT (usuario_id) DO UPDATE SET telefone = EXCLUDED.telefone, atualizado_em = now()`,
        [usuarioId, telefone]);
    },
```

`backend/src/perfil/servico.ts`:
- No topo: `import { normalizarTelefone } from './telefone.js';`
- Em `ver`, no objeto devolvido, depois de `documento: documento ?? null,`, acrescente `telefone: perfil.telefone,`
- Depois de `removerDocumento`, acrescente:

```ts
    async salvarTelefone(id, texto) {
      const telefone = normalizarTelefone(texto);
      if (!telefone) return null;
      await store.salvarTelefone(id, telefone);
      return telefone;
    },
    async removerTelefone(id) { await store.salvarTelefone(id, null); },
```

`backend/src/perfil/rotas.ts`:
- Depois de `const DocumentoSchema = ...`, acrescente `const TelefoneSchema = z.strictObject({ telefone: z.string().max(40) });` e `const ERRO_TELEFONE = 'Telefone inválido. Informe DDD e número, como (11) 98765-4321.';`
- Depois do manipulador `removerDocumento`, acrescente:

```ts
  const salvarTelefone: Manipulador = async (request, response) => {
    const usuario = await usuarioDe(request, response);
    if (!usuario) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = TelefoneSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: ERRO_TELEFONE });
    const telefone = await perfil.salvarTelefone(usuario.id, dados.data.telefone);
    if (!telefone) return json(response, 400, { erro: ERRO_TELEFONE });
    json(response, 200, { telefone });
  };
  const removerTelefone: Manipulador = async (request, response) => {
    const usuario = await usuarioDe(request, response);
    if (!usuario) return;
    await perfil.removerTelefone(usuario.id);
    semConteudo(response);
  };
```

- Na lista devolvida, depois de `['/perfil/documento', ...]`, acrescente `['/perfil/telefone', { PUT: salvarTelefone, DELETE: removerTelefone }],`

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/perfil-telefone.test.ts && npm run typecheck`
Expected: PASS (2 testes); typecheck sem erros.

### Task 14: Condições do artista — tipos, SQL e store falso

**Files:**
- Create: `backend/src/contratacao/tipos.ts` (parte das condições; a E6 acrescenta os tipos da contratação)
- Create: `backend/src/contratacao/store-condicoes.ts`
- Create: `backend/test/fakes-contratacao.ts` (store falso de condições; a E6 acrescenta o da contratação)
- Test: `backend/test/contratacao-pg.test.ts` (PG real, `CONTRATACAO_TEST_DATABASE`; as etapas seguintes acrescentam subtestes)
- Test: `backend/test/fakes-contratacao.test.ts`

Decisões desta tarefa: (1) `contratacao_ufs_excluidas.artista_id` referencia `contratacao_condicoes` (não `usuarios`, como na Spec §6.1): UF excluída sem condições não tem sentido, e a cascata continua chegando de `usuarios`; (2) cachê máximo de **R$ 10.000.000,00** (`1_000_000_000` centavos), limite técnico para caber com folga em `integer` nas somas; (3) UFs em `text` com `CHECK (uf ~ '^[A-Z]{2}$')`, porque o `pg` devolve `text[]` como `string[]` sem conversão.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/contratacao-pg.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAuthStore } from '../src/auth/store.js';
import { createAgendaStore } from '../src/agenda/store.js';
import { createCondicoesStore } from '../src/contratacao/store-condicoes.js';
import { createPool } from '../src/database.js';
import { createPerfilStore } from '../src/perfil/store.js';

const banco = process.env.CONTRATACAO_TEST_DATABASE;
test('PostgreSQL: contratação (condições, telefone, reservas, cobranças e repasses)', { skip: !banco }, async t => {
  assert.match(banco!, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const condicoes = createCondicoesStore(pool);
  const criados: string[] = [];
  const novoUsuario = async (papel: 'artista' | 'contratante') => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ('Contratação Teste', $1, 'x', $2) RETURNING id`,
      [`contratacao-${randomUUID()}@teste.example`, papel],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT do usuário não devolveu linha.');
    criados.push(id);
    return id;
  };
  const codigoDoErro = (codigo: string) => (erro: { code?: string }) => erro.code === codigo;
  try {
    await createAuthStore(pool).initialize();
    await createAgendaStore(pool).initialize();
    await createPerfilStore(pool).initialize();
    await Promise.all([condicoes.initialize(), condicoes.initialize(), condicoes.initialize()]); // seguro em paralelo

    await t.test('condições: buscar sem linha, salvar, substituir UFs e ler ordenado', async () => {
      const artista = await novoUsuario('artista');
      assert.equal(await condicoes.buscar(artista), null);
      await condicoes.salvar(artista, { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ['SP', 'AC'] });
      assert.deepEqual(await condicoes.buscar(artista), { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ['AC', 'SP'] });
      await condicoes.salvar(artista, { cacheCentavos: 5000, duracaoHoras: 12, antecedenciaHoras: 2160, ufsNaoAtendidas: [] });
      assert.deepEqual(await condicoes.buscar(artista), { cacheCentavos: 5000, duracaoHoras: 12, antecedenciaHoras: 2160, ufsNaoAtendidas: [] });
    });

    await t.test('condições: CHECKs do banco recusam valores fora da Spec', async () => {
      const artista = await novoUsuario('artista');
      const base = { cacheCentavos: 5000, duracaoHoras: 1, antecedenciaHoras: 2, ufsNaoAtendidas: [] as string[] };
      for (const ruim of [{ cacheCentavos: 4999 }, { cacheCentavos: 1_000_000_001 }, { duracaoHoras: 0 }, { duracaoHoras: 13 }, { antecedenciaHoras: 1 }, { antecedenciaHoras: 2161 }]) {
        await assert.rejects(condicoes.salvar(artista, { ...base, ...ruim }), codigoDoErro('23514'), JSON.stringify(ruim));
      }
      await assert.rejects(condicoes.salvar(artista, { ...base, ufsNaoAtendidas: ['sp'] }), codigoDoErro('23514'));
      assert.equal(await condicoes.buscar(artista), null, 'a falha não deixa nada gravado');
    });

    await t.test('telefone: CHECK do perfil aceita só DDD + número', async () => {
      const contratante = await novoUsuario('contratante');
      await pool.query('INSERT INTO primeshow.perfis (usuario_id, telefone) VALUES ($1, $2)', [contratante, '11987654321']);
      await assert.rejects(pool.query('UPDATE primeshow.perfis SET telefone = $2 WHERE usuario_id = $1', [contratante, '+5511987654321']), codigoDoErro('23514'));
    });

    await t.test('apagar o artista apaga condições e UFs (cascata)', async () => {
      const artista = await novoUsuario('artista');
      await condicoes.salvar(artista, { cacheCentavos: 5000, duracaoHoras: 1, antecedenciaHoras: 2, ufsNaoAtendidas: ['RJ'] });
      await pool.query('DELETE FROM primeshow.usuarios WHERE id = $1', [artista]);
      const { rows } = await pool.query<{ total: number }>('SELECT count(*)::int AS total FROM primeshow.contratacao_ufs_excluidas WHERE artista_id = $1', [artista]);
      assert.equal(rows[0]?.total, 0);
    });

    // E6/E7 acrescentam subtestes aqui, antes do finally.
  } finally {
    await pool.query('DELETE FROM primeshow.usuarios WHERE id = ANY($1::uuid[])', [criados]);
    await pool.end();
  }
});
```

```ts
// backend/test/fakes-contratacao.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarCondicoesStoreFalso } from './fakes-contratacao.js';

test('condições falsas: devolvem cópia ordenada e substituem a lista de UFs', async () => {
  const store = criarCondicoesStoreFalso();
  assert.equal(await store.buscar('a'), null);
  await store.salvar('a', { cacheCentavos: 5000, duracaoHoras: 1, antecedenciaHoras: 2, ufsNaoAtendidas: ['SP', 'AC'] });
  const lida = await store.buscar('a');
  assert.deepEqual(lida?.ufsNaoAtendidas, ['AC', 'SP']);
  lida?.ufsNaoAtendidas.push('RJ');
  assert.deepEqual((await store.buscar('a'))?.ufsNaoAtendidas, ['AC', 'SP'], 'cópia, não referência');
  await assert.rejects(store.salvar('a', { cacheCentavos: 4999, duracaoHoras: 1, antecedenciaHoras: 2, ufsNaoAtendidas: [] }), /CHECK/);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/fakes-contratacao.test.ts && CONTRATACAO_TEST_DATABASE=<banco_de_teste> node --import tsx --test test/contratacao-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/tipos.ts
import type { FalhaDeMes, Limites } from '../agenda/tipos.js';

/** Condições de contratação definidas pelo artista no perfil (Spec §6.1). `ufsNaoAtendidas` em ordem alfabética. */
export interface CondicoesDoArtista { cacheCentavos: number; duracaoHoras: number; antecedenciaHoras: number; ufsNaoAtendidas: string[] }

export interface CondicoesStore {
  initialize(): Promise<void>;
  buscar(artistaId: string): Promise<CondicoesDoArtista | null>;
  /** Uma transação: grava as condições e substitui a lista de UFs não atendidas. */
  salvar(artistaId: string, condicoes: CondicoesDoArtista): Promise<void>;
}

export type FalhaCondicoes = 'cache_invalido' | 'duracao_invalida' | 'antecedencia_invalida' | 'uf_invalida' | 'uf_repetida' | 'ufs_demais';

/** O que o portfólio expõe de um artista público (exposto, ativo, papel artista). */
export interface ArtistaDaContratacao { usuarioId: string; nome: string; slug: string }
export interface ArtistaContratavel extends ArtistaDaContratacao { condicoes: CondicoesDoArtista }

export interface CondicoesPublicas {
  artista: { nome: string; slug: string };
  cacheCentavos: number;
  duracaoHoras: number;
  antecedenciaHoras: number;
  ufsNaoAtendidas: string[];
  valores: { total: number; metade: { agora: number; depois: number } };
}
export interface HorariosDoMes { mes: string; hoje: string; limites: Limites; dias: Array<{ data: string; inicios: string[] }> }

export interface CondicoesServico {
  obter(artistaId: string): Promise<CondicoesDoArtista | null>;
  salvar(artistaId: string, entrada: CondicoesDoArtista):
    Promise<{ ok: true; condicoes: CondicoesDoArtista } | { ok: false; motivo: FalhaCondicoes }>;
  /** Tem condições salvas. A exposição do portfólio é conferida por quem chama (página do artista). */
  contratavel(artistaId: string): Promise<boolean>;
  /** Artista público (regra do portfólio) e com condições; null em qualquer outro caso (slug inválido nem consulta). */
  porSlug(slug: string): Promise<ArtistaContratavel | null>;
  publicas(slug: string): Promise<CondicoesPublicas | null>;
  /** Mês checado antes do artista (não revela se ele existe). */
  horarios(slug: string, mes: string): Promise<{ ok: true; horarios: HorariosDoMes } | FalhaDeMes | { ok: false; motivo: 'nao_encontrado' }>;
}
```

```ts
// backend/src/contratacao/store-condicoes.ts
import type pg from 'pg';
import { emTransacao } from '../transacao.js';
import type { CondicoesStore } from './tipos.js';

/** Lock (bigint) que serializa a criação das tabelas da contratação. Diferente dos da agenda (77834201/2) e da prospecção (77834111). */
export const CONTRATACAO_SCHEMA_LOCK = 77834301;

interface LinhaCondicoes { cache_centavos: number; duracao_horas: number; antecedencia_horas: number; ufs: string[] }

export function createCondicoesStore(pool: pg.Pool): CondicoesStore {
  return {
    async initialize() {
      await emTransacao(pool, async cliente => {
        await cliente.query('SELECT pg_advisory_xact_lock($1::bigint)', [CONTRATACAO_SCHEMA_LOCK]);
        await cliente.query(`CREATE TABLE IF NOT EXISTS primeshow.contratacao_condicoes (
          artista_id uuid PRIMARY KEY REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
          cache_centavos integer NOT NULL CHECK (cache_centavos BETWEEN 5000 AND 1000000000),
          duracao_horas smallint NOT NULL CHECK (duracao_horas BETWEEN 1 AND 12),
          antecedencia_horas smallint NOT NULL CHECK (antecedencia_horas BETWEEN 2 AND 2160),
          atualizado_em timestamptz NOT NULL DEFAULT now()
        )`);
        await cliente.query(`CREATE TABLE IF NOT EXISTS primeshow.contratacao_ufs_excluidas (
          artista_id uuid NOT NULL REFERENCES primeshow.contratacao_condicoes (artista_id) ON DELETE CASCADE,
          uf text NOT NULL CHECK (uf ~ '^[A-Z]{2}$'),
          PRIMARY KEY (artista_id, uf)
        )`);
      });
    },

    async buscar(artistaId) {
      const { rows } = await pool.query<LinhaCondicoes>(
        `SELECT c.cache_centavos, c.duracao_horas, c.antecedencia_horas,
                COALESCE(array_agg(u.uf ORDER BY u.uf) FILTER (WHERE u.uf IS NOT NULL), '{}')::text[] AS ufs
         FROM primeshow.contratacao_condicoes c
         LEFT JOIN primeshow.contratacao_ufs_excluidas u ON u.artista_id = c.artista_id
         WHERE c.artista_id = $1
         GROUP BY c.artista_id`, [artistaId]);
      const l = rows[0];
      return l ? { cacheCentavos: l.cache_centavos, duracaoHoras: l.duracao_horas, antecedenciaHoras: l.antecedencia_horas, ufsNaoAtendidas: l.ufs } : null;
    },

    async salvar(artistaId, c) {
      await emTransacao(pool, async cliente => {
        await cliente.query(
          `INSERT INTO primeshow.contratacao_condicoes (artista_id, cache_centavos, duracao_horas, antecedencia_horas)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (artista_id) DO UPDATE SET cache_centavos = EXCLUDED.cache_centavos, duracao_horas = EXCLUDED.duracao_horas,
             antecedencia_horas = EXCLUDED.antecedencia_horas, atualizado_em = now()`,
          [artistaId, c.cacheCentavos, c.duracaoHoras, c.antecedenciaHoras]);
        await cliente.query('DELETE FROM primeshow.contratacao_ufs_excluidas WHERE artista_id = $1', [artistaId]);
        if (c.ufsNaoAtendidas.length > 0) {
          await cliente.query(
            'INSERT INTO primeshow.contratacao_ufs_excluidas (artista_id, uf) SELECT $1::uuid, unnest($2::text[])',
            [artistaId, c.ufsNaoAtendidas]);
        }
      });
    },
  };
}
```

```ts
// backend/test/fakes-contratacao.ts
import type { CondicoesDoArtista, CondicoesStore } from '../src/contratacao/tipos.js';

/** Condições em memória com os mesmos CHECKs do SQL (Task 14). Não é *.test.ts. */
export function criarCondicoesStoreFalso(): CondicoesStore {
  const linhas = new Map<string, CondicoesDoArtista>();
  const confere = (c: CondicoesDoArtista) => {
    const ok = Number.isInteger(c.cacheCentavos) && c.cacheCentavos >= 5000 && c.cacheCentavos <= 1_000_000_000
      && Number.isInteger(c.duracaoHoras) && c.duracaoHoras >= 1 && c.duracaoHoras <= 12
      && Number.isInteger(c.antecedenciaHoras) && c.antecedenciaHoras >= 2 && c.antecedenciaHoras <= 2160
      && c.ufsNaoAtendidas.every(uf => /^[A-Z]{2}$/.test(uf)) && new Set(c.ufsNaoAtendidas).size === c.ufsNaoAtendidas.length;
    if (!ok) throw new Error('violação de CHECK');
  };
  return {
    async initialize() {},
    async buscar(artistaId) {
      const c = linhas.get(artistaId);
      return c ? { ...c, ufsNaoAtendidas: [...c.ufsNaoAtendidas].sort() } : null;
    },
    async salvar(artistaId, c) {
      confere(c);
      linhas.set(artistaId, { ...c, ufsNaoAtendidas: [...c.ufsNaoAtendidas] });
    },
  };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/fakes-contratacao.test.ts && CONTRATACAO_TEST_DATABASE=<banco_de_teste> node --import tsx --test test/contratacao-pg.test.ts && npm run typecheck`
Expected: PASS, com o arquivo PG **executado**.

### Task 15: Serviço das condições (validação, contratável, valores e horários)

**Files:**
- Create: `backend/src/contratacao/servico-condicoes.ts`
- Test: `backend/test/condicoes-servico.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/condicoes-servico.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarAgendaServico } from '../src/agenda/servico.js';
import { criarCondicoesServico } from '../src/contratacao/servico-condicoes.js';
import type { CondicoesDoArtista } from '../src/contratacao/tipos.js';
import { criarAgendaStoreFalso } from './fakes-agenda.js';
import { criarCondicoesStoreFalso } from './fakes-contratacao.js';

const ARTISTA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const VALIDAS: CondicoesDoArtista = { cacheCentavos: 100_000, duracaoHoras: 3, antecedenciaHoras: 48, ufsNaoAtendidas: [] };

function montar(agora = '2026-12-01T13:00:00Z') { // 10:00 em São Paulo
  const agendaStore = criarAgendaStoreFalso();
  const consultas: string[] = [];
  const artistaPorSlug = async (slug: string) => {
    consultas.push(slug);
    return slug === 'ana-artista' ? { usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista' } : null;
  };
  const agenda = criarAgendaServico({ store: agendaStore, artistaPorSlug, relogio: () => new Date(agora) });
  const servico = criarCondicoesServico({
    store: criarCondicoesStoreFalso(),
    artistaPorSlug,
    indisponiveis: (id, de, ate) => agenda.indisponiveis(id, de, ate),
    relogio: () => new Date(agora),
  });
  return { servico, agendaStore, agenda, consultas };
}

test('salvar: valida cada campo com o motivo certo e normaliza UFs', async () => {
  const { servico } = montar();
  const casos: Array<[Partial<CondicoesDoArtista>, string]> = [
    [{ cacheCentavos: 4999 }, 'cache_invalido'], [{ cacheCentavos: 50.5 }, 'cache_invalido'], [{ cacheCentavos: 1_000_000_001 }, 'cache_invalido'],
    [{ duracaoHoras: 0 }, 'duracao_invalida'], [{ duracaoHoras: 13 }, 'duracao_invalida'], [{ duracaoHoras: 1.5 }, 'duracao_invalida'],
    [{ antecedenciaHoras: 1 }, 'antecedencia_invalida'], [{ antecedenciaHoras: 2161 }, 'antecedencia_invalida'], [{ antecedenciaHoras: 2.5 }, 'antecedencia_invalida'],
    [{ ufsNaoAtendidas: ['XX'] }, 'uf_invalida'], [{ ufsNaoAtendidas: ['sp', 'SP'] }, 'uf_repetida'],
    [{ ufsNaoAtendidas: ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] }, 'ufs_demais'],
  ];
  for (const [mudanca, motivo] of casos) {
    assert.deepEqual(await servico.salvar(ARTISTA, { ...VALIDAS, ...mudanca }), { ok: false, motivo }, JSON.stringify(mudanca));
  }
  assert.equal(await servico.obter(ARTISTA), null, 'nenhuma tentativa inválida gravou');
  const salvo = await servico.salvar(ARTISTA, { cacheCentavos: 5000, duracaoHoras: 12, antecedenciaHoras: 2160, ufsNaoAtendidas: ['sp', 'ac'] });
  assert.deepEqual(salvo, { ok: true, condicoes: { cacheCentavos: 5000, duracaoHoras: 12, antecedenciaHoras: 2160, ufsNaoAtendidas: ['AC', 'SP'] } });
  assert.deepEqual(await servico.obter(ARTISTA), { cacheCentavos: 5000, duracaoHoras: 12, antecedenciaHoras: 2160, ufsNaoAtendidas: ['AC', 'SP'] });
});

test('contratável e porSlug: exige condições e artista público; slug inválido nem consulta', async () => {
  const { servico, consultas } = montar();
  assert.equal(await servico.contratavel(ARTISTA), false);
  assert.equal(await servico.porSlug('ana-artista'), null);
  await servico.salvar(ARTISTA, VALIDAS);
  assert.equal(await servico.contratavel(ARTISTA), true);
  assert.deepEqual(await servico.porSlug('ana-artista'), { usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista', condicoes: VALIDAS });
  assert.equal(await servico.porSlug('outro'), null);
  consultas.length = 0;
  assert.equal(await servico.porSlug('Ana Artista!'), null);
  assert.deepEqual(consultas, []);
});

test('publicas: valores do total e do 50%/50% calculados no servidor', async () => {
  const { servico } = montar();
  await servico.salvar(ARTISTA, { ...VALIDAS, cacheCentavos: 5001, ufsNaoAtendidas: ['RJ'] });
  assert.deepEqual(await servico.publicas('ana-artista'), {
    artista: { nome: 'Ana Artista', slug: 'ana-artista' },
    cacheCentavos: 5001, duracaoHoras: 3, antecedenciaHoras: 48, ufsNaoAtendidas: ['RJ'],
    valores: { total: 5001, metade: { agora: 2501, depois: 2500 } },
  });
  assert.equal(await servico.publicas('outro'), null);
});

test('horarios: só dias de hoje em diante, blocos livres, antecedência; mês checado antes do artista', async () => {
  const { servico, agendaStore, agenda, consultas } = montar();
  await servico.salvar(ARTISTA, { ...VALIDAS, duracaoHoras: 3, antecedenciaHoras: 48 });
  await agenda.salvarDia(ARTISTA, '2026-12-05', ['21:00']);
  agendaStore.definirOcupacoes(ARTISTA, [{ data: '2026-12-06', hora: 12, confirmada: false }]);
  const resultado = await servico.horarios('ana-artista', '2026-12');
  assert.equal(resultado.ok, true);
  if (!resultado.ok) return;
  const { horarios } = resultado;
  assert.equal(horarios.hoje, '2026-12-01');
  assert.equal(horarios.dias[0]?.data, '2026-12-01');
  assert.equal(horarios.dias.length, 31);
  assert.deepEqual(horarios.dias[0]?.inicios, []); // 48 h de antecedência
  assert.equal(horarios.dias[2]?.inicios[0], '10:00'); // 03/12 10:00 = agora + 48 h
  const dia5 = horarios.dias[4]?.inicios ?? [];
  for (const fora of ['19:00', '20:00', '21:00', '03:00', '04:00']) assert.ok(!dia5.includes(fora), fora);
  const dia6 = horarios.dias[5]?.inicios ?? [];
  for (const fora of ['10:00', '11:00', '12:00']) assert.ok(!dia6.includes(fora), fora);

  consultas.length = 0;
  assert.deepEqual(await servico.horarios('outro', '2026-13'), { ok: false, motivo: 'mes_invalido', detalhe: '2026-13' });
  assert.deepEqual(consultas, []);
  assert.deepEqual(await servico.horarios('outro', '2026-12'), { ok: false, motivo: 'nao_encontrado' });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/condicoes-servico.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/servico-condicoes.ts
import { diasDoMes, editavel, hojeDaAgenda, limitesDeMes } from '../agenda/datas.js';
import { iniciosDoDia } from '../agenda/inicios.js';
import { erroDeMes } from '../agenda/servico.js';
import { slugValido } from '../portfolio/slug.js';
import { UFS } from '../prospeccao/geografia.js';
import { CACHE_MINIMO_CENTAVOS, dividir } from './dinheiro.js';
import type { ArtistaDaContratacao, CondicoesDoArtista, CondicoesServico, CondicoesStore, FalhaCondicoes } from './tipos.js';

/** Limites das condições (Spec §2 e §6.1). O máximo do cachê é limite técnico (cabe em integer com folga). */
export const CACHE_MAXIMO_CENTAVOS = 1_000_000_000;
export const DURACAO = { minima: 1, maxima: 12 } as const;
export const ANTECEDENCIA = { minima: 2, maxima: 2160, sugerida: 48 } as const;
const MAXIMO_DE_UFS_EXCLUIDAS = UFS.length - 1;

interface Dependencias {
  store: CondicoesStore;
  /** Regra de artista público do portfólio (exposto, ativo, papel artista; aceita slug antigo). */
  artistaPorSlug(slug: string): Promise<ArtistaDaContratacao | null>;
  /** Horas indisponíveis por data (agenda: bloqueios manuais + ocupações ativas). */
  indisponiveis(artistaId: string, de: string, ate: string): Promise<Map<string, Set<number>>>;
  relogio?: () => Date;
}

const inteiroEntre = (valor: number, minimo: number, maximo: number) => Number.isInteger(valor) && valor >= minimo && valor <= maximo;

/** Valida e normaliza (UFs em maiúsculas e ordem alfabética). */
export function validarCondicoes(entrada: CondicoesDoArtista): { ok: true; condicoes: CondicoesDoArtista } | { ok: false; motivo: FalhaCondicoes } {
  if (!inteiroEntre(entrada.cacheCentavos, CACHE_MINIMO_CENTAVOS, CACHE_MAXIMO_CENTAVOS)) return { ok: false, motivo: 'cache_invalido' };
  if (!inteiroEntre(entrada.duracaoHoras, DURACAO.minima, DURACAO.maxima)) return { ok: false, motivo: 'duracao_invalida' };
  if (!inteiroEntre(entrada.antecedenciaHoras, ANTECEDENCIA.minima, ANTECEDENCIA.maxima)) return { ok: false, motivo: 'antecedencia_invalida' };
  const ufs = entrada.ufsNaoAtendidas.map(uf => uf.trim().toUpperCase());
  if (ufs.some(uf => !UFS.includes(uf))) return { ok: false, motivo: 'uf_invalida' };
  if (new Set(ufs).size !== ufs.length) return { ok: false, motivo: 'uf_repetida' };
  if (ufs.length > MAXIMO_DE_UFS_EXCLUIDAS) return { ok: false, motivo: 'ufs_demais' };
  return { ok: true, condicoes: { ...entrada, ufsNaoAtendidas: ufs.sort() } };
}

export function criarCondicoesServico({ store, artistaPorSlug, indisponiveis, relogio = () => new Date() }: Dependencias): CondicoesServico {
  const porSlug: CondicoesServico['porSlug'] = async slug => {
    if (!slugValido(slug)) return null;
    const artista = await artistaPorSlug(slug);
    if (!artista) return null;
    const condicoes = await store.buscar(artista.usuarioId);
    return condicoes ? { usuarioId: artista.usuarioId, nome: artista.nome, slug: artista.slug, condicoes } : null;
  };

  return {
    obter: artistaId => store.buscar(artistaId),

    async salvar(artistaId, entrada) {
      const validado = validarCondicoes(entrada);
      if (!validado.ok) return validado;
      await store.salvar(artistaId, validado.condicoes);
      return validado;
    },

    contratavel: async artistaId => (await store.buscar(artistaId)) !== null,

    porSlug,

    async publicas(slug) {
      const artista = await porSlug(slug);
      if (!artista) return null;
      const { cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas } = artista.condicoes;
      const metade = dividir(cacheCentavos, 'metade');
      return {
        artista: { nome: artista.nome, slug: artista.slug },
        cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas: [...ufsNaoAtendidas],
        valores: { total: dividir(cacheCentavos, 'total').parcela1Centavos, metade: { agora: metade.parcela1Centavos, depois: metade.restanteCentavos } },
      };
    },

    async horarios(slug, mes) {
      const agora = relogio();
      const hoje = hojeDaAgenda(agora);
      const erro = erroDeMes(mes, hoje);
      if (erro) return erro;
      const artista = await porSlug(slug);
      if (!artista) return { ok: false, motivo: 'nao_encontrado' };
      const datas = diasDoMes(mes).filter(data => editavel(data, hoje));
      const de = datas[0];
      const ate = datas.at(-1);
      const mapa = de && ate ? await indisponiveis(artista.usuarioId, de, ate) : new Map<string, Set<number>>();
      const regra = { duracaoHoras: artista.condicoes.duracaoHoras, antecedenciaHoras: artista.condicoes.antecedenciaHoras, agora, hoje };
      const dias = datas.map(data => ({ data, inicios: iniciosDoDia(data, mapa.get(data) ?? new Set<number>(), regra) }));
      return { ok: true, horarios: { mes, hoje, limites: limitesDeMes(hoje), dias } };
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/condicoes-servico.test.ts && npm run typecheck`
Expected: PASS (4 testes); typecheck sem erros.

### Task 16: Rotas das condições e dos horários

**Files:**
- Create: `backend/src/contratacao/rotas.ts` (função `rotasDasCondicoes`; a E6 acrescenta `rotasDasContratacoes` no mesmo arquivo)
- Modify: `backend/src/server.ts` (`Dependencias.condicoes` e registro das rotas)
- Test: `backend/test/condicoes-http.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/condicoes-http.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { criarAgendaServico } from '../src/agenda/servico.js';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import { criarCondicoesServico } from '../src/contratacao/servico-condicoes.js';
import { UFS } from '../src/prospeccao/geografia.js';
import { createHandler } from '../src/server.js';
import { criarAgendaStoreFalso } from './fakes-agenda.js';
import { criarCondicoesStoreFalso } from './fakes-contratacao.js';

const ARTISTA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const SESSOES: Record<string, UsuarioPublico> = {
  ['a'.repeat(43)]: { id: ARTISTA, nome: 'Ana Artista', email: 'ana@teste.example', papel: 'artista' },
  ['b'.repeat(43)]: { id: '6c2e7a10-1b2c-4d3e-8f40-000000000002', nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
};
const cookie = (letra: 'a' | 'b') => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};
const VALIDAS = { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ['sp'] };

async function iniciar() {
  const relogio = () => new Date('2026-12-01T13:00:00Z');
  const artistaPorSlug = async (slug: string) => (slug === 'ana-artista' ? { usuarioId: ARTISTA, nome: 'Ana Artista', slug } : null);
  const agenda = criarAgendaServico({ store: criarAgendaStoreFalso(), artistaPorSlug, relogio });
  const servico = criarCondicoesServico({ store: criarCondicoesStoreFalso(), artistaPorSlug, indisponiveis: agenda.indisponiveis, relogio });
  const server = createServer(createHandler({ auth, agenda: { servico: agenda }, condicoes: { servico } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const endereco = server.address();
  assert.ok(endereco && typeof endereco !== 'string');
  const base = `http://127.0.0.1:${endereco.port}`;
  const pedir = (metodo: string, caminho: string, opcoes: { cookie?: string; json?: unknown } = {}) => fetch(base + caminho, {
    method: metodo,
    headers: { ...(opcoes.cookie ? { Cookie: opcoes.cookie } : {}), ...(opcoes.json !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: opcoes.json !== undefined ? JSON.stringify(opcoes.json) : undefined,
  });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { pedir, fechar };
}
test('condições HTTP: sessão e papel', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  assert.equal((await pedir('GET', '/contratacao/condicoes')).status, 401);
  assert.equal((await pedir('GET', '/contratacao/condicoes', { cookie: cookie('b') })).status, 403);
  assert.equal((await pedir('PUT', '/contratacao/condicoes', { cookie: cookie('b'), json: VALIDAS })).status, 403);
  assert.equal((await pedir('GET', '/artistas/ana-artista/contratacao')).status, 401);
  assert.equal((await pedir('GET', '/artistas/ana-artista/contratacao', { cookie: cookie('a') })).status, 403);
  assert.equal((await pedir('GET', '/artistas/ana-artista/contratacao/2026-12', { cookie: cookie('a') })).status, 403);
});

test('condições HTTP: ler vazio, salvar normalizado e ler de novo', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  assert.deepEqual(await (await pedir('GET', '/contratacao/condicoes', { cookie: cookie('a') })).json(), { configurado: false });
  const salvo = await pedir('PUT', '/contratacao/condicoes', { cookie: cookie('a'), json: VALIDAS });
  assert.equal(salvo.status, 200);
  const esperado = { configurado: true, cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ['SP'] };
  assert.deepEqual(await salvo.json(), esperado);
  assert.deepEqual(await (await pedir('GET', '/contratacao/condicoes', { cookie: cookie('a') })).json(), esperado);
});

test('condições HTTP: códigos e mensagens de erro da validação', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const casos: Array<[Record<string, unknown>, string, string]> = [
    [{ cacheCentavos: 4999 }, 'cache_invalido', 'O cachê deve ser um valor de R$ 50,00 a R$ 10.000.000,00.'],
    [{ duracaoHoras: 13 }, 'duracao_invalida', 'A duração do show deve ser de 1 a 12 horas inteiras.'],
    [{ antecedenciaHoras: 1 }, 'antecedencia_invalida', 'A antecedência mínima deve ser de 2 a 2160 horas inteiras (90 dias).'],
    [{ ufsNaoAtendidas: ['XX'] }, 'uf_invalida', 'Estado inválido na lista de estados não atendidos.'],
    [{ ufsNaoAtendidas: ['SP', 'sp'] }, 'uf_repetida', 'Estado repetido na lista de estados não atendidos.'],
    [{ ufsNaoAtendidas: UFS }, 'ufs_demais', 'Não é possível marcar todos os estados como não atendidos.'],
  ];
  for (const [mudanca, codigo, erro] of casos) {
    const resposta = await pedir('PUT', '/contratacao/condicoes', { cookie: cookie('a'), json: { ...VALIDAS, ...mudanca } });
    assert.equal(resposta.status, 400, JSON.stringify(mudanca));
    assert.deepEqual(await resposta.json(), { erro, codigo });
  }
  const forma = await pedir('PUT', '/contratacao/condicoes', { cookie: cookie('a'), json: { cacheCentavos: '100' } });
  assert.equal(forma.status, 400);
  assert.deepEqual(await forma.json(), {
    erro: 'Envie cacheCentavos, duracaoHoras, antecedenciaHoras e ufsNaoAtendidas.', codigo: 'condicoes_invalidas',
  });
});

test('condições HTTP: públicas e horários para o contratante', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const semCondicoes = await pedir('GET', '/artistas/ana-artista/contratacao', { cookie: cookie('b') });
  assert.equal(semCondicoes.status, 404, 'sem condições não é contratável');
  assert.deepEqual(await semCondicoes.json(), { erro: 'Artista não encontrado.', codigo: 'artista_nao_encontrado' });
  assert.equal((await pedir('GET', '/artistas/ana-artista/agenda/2026-12')).status, 200);
  await pedir('PUT', '/contratacao/condicoes', { cookie: cookie('a'), json: VALIDAS });
  const publicas = await pedir('GET', '/artistas/ana-artista/contratacao', { cookie: cookie('b') });
  assert.equal(publicas.status, 200);
  assert.deepEqual(await publicas.json(), {
    artista: { nome: 'Ana Artista', slug: 'ana-artista' }, cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48,
    ufsNaoAtendidas: ['SP'], valores: { total: 100_000, metade: { agora: 50_000, depois: 50_000 } },
  });
  const texto = await (await pedir('GET', '/artistas/ana-artista/contratacao', { cookie: cookie('b') })).text();
  for (const proibido of [ARTISTA, '@', 'usuarioId']) assert.equal(texto.includes(proibido), false, proibido);

  const horarios = await pedir('GET', '/artistas/ana-artista/contratacao/2026-12', { cookie: cookie('b') });
  assert.equal(horarios.status, 200);
  const corpo: { mes: string; dias: Array<{ data: string; inicios: string[] }> } = await horarios.json();
  assert.equal(corpo.mes, '2026-12');
  assert.equal(corpo.dias[2]?.inicios[0], '10:00');
});

test('condições HTTP: códigos de erro de mês e artista na consulta de horários', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const mesRuim = await pedir('GET', '/artistas/ana-artista/contratacao/2026-13', { cookie: cookie('b') });
  assert.equal(mesRuim.status, 400);
  assert.deepEqual(await mesRuim.json(), { erro: 'Mês inválido. Use o formato AAAA-MM.', codigo: 'mes_invalido' });
  const fora = await pedir('GET', '/artistas/ana-artista/contratacao/2026-11', { cookie: cookie('b') });
  assert.equal(fora.status, 400);
  assert.deepEqual(await fora.json(), {
    erro: 'Mês fora do período da agenda (de 12/2026 a 12/2028).', codigo: 'mes_fora',
    limites: { primeiroMes: '2026-12', ultimoMes: '2028-12' },
  });
  const desconhecido = await pedir('GET', '/artistas/outro/contratacao/2026-12', { cookie: cookie('b') });
  assert.equal(desconhecido.status, 404);
  assert.deepEqual(await desconhecido.json(), { erro: 'Artista não encontrado.', codigo: 'artista_nao_encontrado' });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/condicoes-http.test.ts`
Expected: FAIL (erro de tipo/execução: `condicoes` não existe em `Dependencias`, rotas 404).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/rotas.ts
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import type { FalhaDeMes } from '../agenda/tipos.js';
import { exigirSessao } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { json, lerCorpoJson } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import type { CondicoesServico, FalhaCondicoes } from './tipos.js';

const CondicoesSchema = z.strictObject({
  cacheCentavos: z.number(),
  duracaoHoras: z.number(),
  antecedenciaHoras: z.number(),
  ufsNaoAtendidas: z.array(z.string().max(2)).max(27),
});
const MENSAGENS_CONDICOES: Record<FalhaCondicoes, string> = {
  cache_invalido: 'O cachê deve ser um valor de R$ 50,00 a R$ 10.000.000,00.',
  duracao_invalida: 'A duração do show deve ser de 1 a 12 horas inteiras.',
  antecedencia_invalida: 'A antecedência mínima deve ser de 2 a 2160 horas inteiras (90 dias).',
  uf_invalida: 'Estado inválido na lista de estados não atendidos.',
  uf_repetida: 'Estado repetido na lista de estados não atendidos.',
  ufs_demais: 'Não é possível marcar todos os estados como não atendidos.',
};
const ARTISTA_NAO_ENCONTRADO = { erro: 'Artista não encontrado.', codigo: 'artista_nao_encontrado' };

/** Mesmas mensagens da agenda para mês inválido/fora (o corpo leva os limites em mes_fora). */
export function recusarMes(response: ServerResponse, falha: FalhaDeMes) {
  if (falha.motivo === 'mes_invalido') {
    return json(response, 400, { erro: 'Mês inválido. Use o formato AAAA-MM.', codigo: falha.motivo });
  }
  json(response, 400, {
    erro: `Mês fora do período da agenda (de ${falha.detalhe}).`, codigo: falha.motivo, limites: falha.limites,
  });
}

export function rotasDasCondicoes(auth: AuthHttp, condicoes: CondicoesServico): Array<[string, Metodos]> {
  // O id do artista vem sempre da sessão nas rotas dele; nas do contratante, do slug público.
  const artista = (request: IncomingMessage, response: ServerResponse) => exigirSessao(auth, request, response, 'artista');
  const contratante = (request: IncomingMessage, response: ServerResponse) => exigirSessao(auth, request, response, 'contratante');

  const verCondicoes: Manipulador = async (request, response) => {
    const usuario = await artista(request, response);
    if (!usuario) return;
    const atuais = await condicoes.obter(usuario.id);
    json(response, 200, atuais ? { configurado: true, ...atuais } : { configurado: false });
  };

  const salvarCondicoes: Manipulador = async (request, response) => {
    const usuario = await artista(request, response);
    if (!usuario) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = CondicoesSchema.safeParse(corpo.body);
    if (!dados.success) {
      return json(response, 400, {
        erro: 'Envie cacheCentavos, duracaoHoras, antecedenciaHoras e ufsNaoAtendidas.', codigo: 'condicoes_invalidas',
      });
    }
    const resultado = await condicoes.salvar(usuario.id, dados.data);
    if (!resultado.ok) return json(response, 400, { erro: MENSAGENS_CONDICOES[resultado.motivo], codigo: resultado.motivo });
    json(response, 200, { configurado: true, ...resultado.condicoes });
  };

  const condicoesPublicas: Manipulador = async (request, response, parametros) => {
    if (!await contratante(request, response)) return;
    const publicas = await condicoes.publicas(parametros.slug ?? '');
    if (!publicas) return json(response, 404, ARTISTA_NAO_ENCONTRADO);
    json(response, 200, publicas);
  };

  const horarios: Manipulador = async (request, response, parametros) => {
    if (!await contratante(request, response)) return;
    const resultado = await condicoes.horarios(parametros.slug ?? '', parametros.mes ?? '');
    if (!resultado.ok) {
      if (resultado.motivo === 'nao_encontrado') return json(response, 404, ARTISTA_NAO_ENCONTRADO);
      return recusarMes(response, resultado);
    }
    json(response, 200, resultado.horarios);
  };

  return [
    ['/contratacao/condicoes', { GET: verCondicoes, PUT: salvarCondicoes }],
    ['/artistas/:slug/contratacao', { GET: condicoesPublicas }],
    ['/artistas/:slug/contratacao/:mes', { GET: horarios }],
  ];
}
```

Em `backend/src/server.ts`:
- Imports: `import { rotasDasCondicoes } from './contratacao/rotas.js';` e `import type { CondicoesServico } from './contratacao/tipos.js';`
- Em `Dependencias`, depois de `agenda?: ...`:

```ts
  /** Sem isto, as rotas das condições de contratação não existem (404). */
  condicoes?: { servico: CondicoesServico };
```

- Em `createHandler`, depois da linha da agenda: `if (deps.condicoes) rotas.push(...rotasDasCondicoes(deps.auth, deps.condicoes.servico));`

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/condicoes-http.test.ts test/agenda-http.test.ts && npm run typecheck`
Expected: PASS (4 testes novos; a agenda continua verde: `/artistas/:slug/agenda/:mes` e `/artistas/:slug/contratacao/:mes` não se confundem porque o 3º segmento é fixo).

### Task 17: `contratavel` na página pública do artista

**Files:**
- Modify: `backend/src/portfolio/tipos.ts` (`PaginaDoArtista`)
- Modify: `backend/src/portfolio/servico.ts` (dependência opcional `contratavel`)
- Modify: `backend/test/portfolio-servico.test.ts` (`montar` aceita a dependência; expectativas das linhas 598, 610 e 734; teste novo)
- Modify: `backend/test/portfolio-http.test.ts:173`

- [x] **Step 1: Write the failing test**

Em `backend/test/portfolio-servico.test.ts`:
1. Troque a assinatura de `montar` por `async function montar(opcoesVideo: Parameters<typeof criarProcessadorFalso>[0] = {}, contratavel?: (usuarioId: string) => Promise<boolean>) {`
2. Na chamada `criarPortfolioServico({ ... relogio: () => agora, })`, acrescente depois de `relogio: () => agora,` a linha `...(contratavel ? { contratavel } : {}),`
3. Acrescente `contratavel: false` às páginas esperadas (sem dependência injetada o valor é sempre `false`):
   - linha 598: `      nome: 'João da Silva', slug: 'joao-da-silva', foto: null, bio: null, links: SEM_LINKS, shows: [], midias: [{ id, tipo: 'imagem', mime: 'image/png', url: `/api/midias/${id}` }], contratavel: false,`
   - linha 610: `    assert.deepEqual(await t.servico.paginaDoArtista('nome-ana-teste-example'), { nome: 'Nome ana@teste.example', slug: 'nome-ana-teste-example', foto: null, bio: null, links: SEM_LINKS, shows: [], midias: [], contratavel: false });`
   - linha 734: `      midias: [{ id, tipo: 'imagem', mime: 'image/png', url: `/api/midias/${id}` }], contratavel: false,`
   - em `backend/test/portfolio-http.test.ts`, linha 173: `    assert.deepEqual(corpo, { nome: 'Ana Artista', slug: 'ana-artista', foto: null, bio: null, links: { instagram: null, spotify: null, youtube: null }, shows: [], midias: [{ id, tipo: 'imagem', mime: 'image/png', url: `/api/midias/${id}` }], contratavel: false });`
4. Ao fim do arquivo:

```ts
test('página do artista: contratavel vem da dependência injetada (condições de contratação)', async () => {
  const consultados: string[] = [];
  const t = await montar({}, async usuarioId => { consultados.push(usuarioId); return true; });
  try {
    const artista = await t.registrar('lia@teste.example');
    await t.servico.definirExposicao(artista, true);
    assert.equal((await t.servico.paginaDoArtista('nome-lia-teste-example'))?.contratavel, true);
    assert.deepEqual(consultados, [artista]);
  } finally { await t.limpar(); }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/portfolio-servico.test.ts`
Expected: FAIL (objetos sem `contratavel`).

- [x] **Step 3: Write minimal implementation**

Em `backend/src/portfolio/tipos.ts`, troque a linha de `PaginaDoArtista` por:

```ts
/** `contratavel`: o artista tem condições de contratação salvas (exibe o botão "Contratar"). */
export interface PaginaDoArtista extends ArtistaNoCatalogo { foto: string | null; bio: string | null; links: Links; shows: AlbumCidade[]; contratavel: boolean }
```

Em `backend/src/portfolio/servico.ts`:
- Em `interface Dependencias`, depois de `relogio?: () => Date;`:

```ts
  /** Condições de contratação salvas (módulo contratacao). Ausente = nenhum artista contratável. */
  contratavel?: (usuarioId: string) => Promise<boolean>;
```

- Troque a assinatura (linha 37) por `export function criarPortfolioServico({ store, armazenamento, limparMetadados, video, relogio = () => new Date(), contratavel }: Dependencias): PortfolioServico {`
- Em `paginaDoArtista`, troque o `return` por:

```ts
      return {
        nome: artista.nome, slug: artista.slug, foto: artista.fotoId ? urlDaFoto(artista.fotoId) : null, bio: artista.bio, links: artista.links,
        midias: midias.map(publica), shows: [...cidades.values()],
        contratavel: contratavel ? await contratavel(artista.usuarioId) : false,
      };
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/portfolio-servico.test.ts test/portfolio-http.test.ts && npm run typecheck`
Expected: PASS.

### Task 18: Fechamento da E3

- [x] **Step 1: Suíte, typecheck e PG real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck && CONTRATACAO_TEST_DATABASE=<banco_de_teste> node --import tsx --test test/contratacao-pg.test.ts`
Expected: tudo PASS, com o arquivo PG **executado**.

Observação para o Revisor: a montagem real (ligar `criarCondicoesServico` ao `portfolioStore.artistaPorSlug`, ao `agenda.indisponiveis` e ao `contratavel` do portfólio no `startServer`) acontece na Task 40 (E8), junto com os demais módulos. Até lá as rotas só existem nos testes.

---


## E4 — CEP

### Task 19: Consulta de CEP (ViaCEP → BrasilAPI, validação e cache)

A consulta compartilha a cadeia ViaCEP/BrasilAPI por CEP canônico enquanto ela está em andamento. Use um `Map` por instância e remova a promessa em `finally`. Preserve concorrência entre CEPs distintos e os limites de cache e tempo. A regressão usa promessas controladas sem temporizadores.

A BrasilAPI v2 devolve HTTP 404 para `service_error` dos provedores agregados. Seu 404 conta como falha de disponibilidade. Com falha também do ViaCEP, o resultado é 503 sem cache. Com `erro:true` explícito no ViaCEP e nenhum acerto do fallback, o resultado é 404 cacheável. O sucesso da BrasilAPI aproveita `ibge.city` válido, preserva `null` quando omitido e rejeita código fornecido fora de sete dígitos. [Implementação da BrasilAPI v2](https://raw.githubusercontent.com/BrasilAPI/BrasilAPI/main/pages/api/cep/v2/%5Bcep%5D.js) · [Contrato de CEP](https://raw.githubusercontent.com/BrasilAPI/BrasilAPI/main/pages/docs/doc/cep.json)

**Files:**
- Create: `backend/src/endereco/cep.ts`
- Test: `backend/test/cep.test.ts`

Regras (Spec §13): CEP só com 8 dígitos; hosts fixos (sem URL montada com entrada livre); timeout de 3 s por provedor; ViaCEP primeiro e BrasilAPI v2 como reserva; resposta validada (UF na lista `UFS`, cidade não vazia, IBGE com 7 dígitos ou `null`); cache em memória de 30 min só para "achou" e "não existe" (falha de rede nunca fica em cache).

- [x] **Step 1: Write the failing test**

```ts
// backend/test/cep.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarConsultaCep, type Buscar } from '../src/endereco/cep.js';

const VIACEP_OK = { cep: '01001-000', logradouro: 'Praça da Sé', complemento: 'lado ímpar', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP', ibge: '3550308' };
const BRASILAPI_OK = { cep: '01001000', state: 'SP', city: 'São Paulo', neighborhood: 'Sé', street: 'Praça da Sé', service: 'correios' };
const ESPERADO = { cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', codigoIbge: '3550308' };

type Roteiro = Record<'viacep' | 'brasilapi', () => Promise<Response>>;
function falso(roteiro: Roteiro) {
  const urls: string[] = [];
  const buscar: Buscar = async (url, init) => {
    urls.push(url);
    if (init.signal.aborted) throw new Error('abortado');
    return url.startsWith('https://viacep.com.br/') ? roteiro.viacep() : roteiro.brasilapi();
  };
  return { buscar, urls };
}
const json = (corpo: unknown, status = 200) => async () => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
const rede = async (): Promise<Response> => { throw new TypeError('fetch failed'); };

test('ViaCEP responde: usa só ele, com host fixo e CEP só de dígitos', async () => {
  const { buscar, urls } = falso({ viacep: json(VIACEP_OK), brasilapi: json(BRASILAPI_OK) });
  const consulta = criarConsultaCep({ buscar });
  assert.deepEqual(await consulta.consultar('01001-000'), { ok: true, endereco: ESPERADO });
  assert.deepEqual(urls, ['https://viacep.com.br/ws/01001000/json/']);
});

test('a consulta de CEP nunca segue redirecionamento de provedor', async () => {
  const opcoes: string[] = [];
  const buscar: Buscar = async (url, init) => {
    opcoes.push(init.redirect);
    return url.startsWith('https://viacep.com.br/')
      ? new Response(null, { status: 302, headers: { Location: 'https://redirecionamento.example/' } })
      : json(BRASILAPI_OK)();
  };
  assert.equal((await criarConsultaCep({ buscar }).consultar('01001000')).ok, true);
  assert.deepEqual(opcoes, ['error', 'error']);
});

test('ViaCEP fora do ar: BrasilAPI responde (sem código IBGE)', async () => {
  const { buscar, urls } = falso({ viacep: rede, brasilapi: json(BRASILAPI_OK) });
  const resultado = await criarConsultaCep({ buscar }).consultar('01001000');
  assert.deepEqual(resultado, { ok: true, endereco: { ...ESPERADO, codigoIbge: null } });
  assert.deepEqual(urls, ['https://viacep.com.br/ws/01001000/json/', 'https://brasilapi.com.br/api/cep/v2/01001000']);
});

test('BrasilAPI aproveita o código IBGE municipal quando fornecido', async () => {
  const { buscar } = falso({ viacep: rede, brasilapi: json({ ...BRASILAPI_OK, ibge: { city: '3550308', state: '35' } }) });
  assert.deepEqual(await criarConsultaCep({ buscar }).consultar('01001000'), { ok: true, endereco: ESPERADO });
});

test('BrasilAPI aceita o código IBGE ausente ou nulo e recusa códigos inválidos', async () => {
  for (const ibge of [undefined, null, {}, { city: null }]) {
    const { buscar } = falso({ viacep: rede, brasilapi: json({ ...BRASILAPI_OK, ibge }) });
    assert.deepEqual(await criarConsultaCep({ buscar }).consultar('01001000'), {
      ok: true, endereco: { ...ESPERADO, codigoIbge: null },
    });
  }
  for (const ibge of [{ city: '35503080' }, { city: '35503ZZ' }, { city: 3550308 }, { city: '' }]) {
    const { buscar } = falso({ viacep: rede, brasilapi: json({ ...BRASILAPI_OK, ibge }) });
    assert.deepEqual(await criarConsultaCep({ buscar }).consultar('01001000'), { ok: false, motivo: 'indisponivel' });
  }
});

test('CEP inexistente: ViaCEP diz erro e BrasilAPI 404 → nao_encontrado', async () => {
  const { buscar } = falso({ viacep: json({ erro: 'true' }), brasilapi: json({ message: 'não encontrado' }, 404) });
  assert.deepEqual(await criarConsultaCep({ buscar }).consultar('99999999'), { ok: false, motivo: 'nao_encontrado' });
});

test('404 agregado ou sem corpo da BrasilAPI permite recuperação depois de indisponibilidade', async () => {
  for (const brasilapi of [json({ name: 'CepPromiseError', type: 'service_error' }, 404), async () => new Response(null, { status: 404 })]) {
    let viacep = rede;
    const { buscar, urls } = falso({ viacep: () => viacep(), brasilapi });
    const consulta = criarConsultaCep({ buscar });
    assert.deepEqual(await consulta.consultar('01001000'), { ok: false, motivo: 'indisponivel' });
    viacep = json(VIACEP_OK);
    assert.deepEqual(await consulta.consultar('01001000'), { ok: true, endereco: ESPERADO });
    assert.equal(urls.length, 3);
  }
});

test('os dois provedores falham → indisponivel (e não fica em cache)', async () => {
  let viacep = rede;
  const { buscar, urls } = falso({ viacep: () => viacep(), brasilapi: json({}, 500) });
  const consulta = criarConsultaCep({ buscar });
  const indisponivel = { ok: false, motivo: 'indisponivel' };
  assert.deepEqual(await Promise.all([consulta.consultar('01001000'), consulta.consultar('01001-000')]), [indisponivel, indisponivel]);
  viacep = json(VIACEP_OK);
  assert.deepEqual(await consulta.consultar('01001000'), { ok: true, endereco: ESPERADO });
  assert.equal(urls.length, 3);
});

test('resposta inválida conta como falha do provedor', async () => {
  const { buscar } = falso({ viacep: json({ ...VIACEP_OK, uf: 'XX' }), brasilapi: json({ ...BRASILAPI_OK, city: '' }) });
  assert.deepEqual(await criarConsultaCep({ buscar }).consultar('01001000'), { ok: false, motivo: 'indisponivel' });
  const { buscar: outro } = falso({ viacep: async () => new Response('<html>', { status: 200 }), brasilapi: json(BRASILAPI_OK) });
  assert.equal((await criarConsultaCep({ buscar: outro }).consultar('01001000')).ok, true);
});

test('UF e IBGE inválidos invalidam a resposta, mesmo quando começam com formato válido', async () => {
  for (const alteracoes of [{ uf: 'SPX' }, { ibge: '35503080' }, { ibge: '123ABC7' }, { erro: 'timeout' }]) {
    const { buscar, urls } = falso({ viacep: json({ ...VIACEP_OK, ...alteracoes }), brasilapi: json({}, 500) });
    assert.deepEqual(await criarConsultaCep({ buscar }).consultar('01001000'), { ok: false, motivo: 'indisponivel' });
    assert.equal(urls.length, 2);
  }
});

test('cada provedor recebe prazo de 3 segundos e um sinal de aborto próprio', async t => {
  const prazos: number[] = [];
  t.mock.method(AbortSignal, 'timeout', (prazo: number) => {
    prazos.push(prazo);
    const controlador = new AbortController();
    queueMicrotask(() => controlador.abort());
    return controlador.signal;
  });
  const sinais = new Set<AbortSignal>();
  const lento: Buscar = (_url, { signal }) => {
    sinais.add(signal);
    return new Promise((_, rejeitar) => {
      signal.addEventListener('abort', () => rejeitar(signal.reason), { once: true });
    });
  };
  assert.deepEqual(await criarConsultaCep({ buscar: lento }).consultar('01001000'), { ok: false, motivo: 'indisponivel' });
  assert.deepEqual(prazos, [3000, 3000]);
  assert.equal(sinais.size, 2);
});

test('CEP mal formado nem consulta', async () => {
  const { buscar, urls } = falso({ viacep: json(VIACEP_OK), brasilapi: json(BRASILAPI_OK) });
  const consulta = criarConsultaCep({ buscar });
  for (const cep of ['', '0100100', '010010000', 'abcdefgh', '../../x']) {
    assert.deepEqual(await consulta.consultar(cep), { ok: false, motivo: 'cep_invalido' }, cep);
  }
  assert.deepEqual(urls, []);
});

test('cache de 30 min para CEP encontrado, com a mesma entrada canônica', async () => {
  let agora = 0;
  const { buscar, urls } = falso({ viacep: json(VIACEP_OK), brasilapi: json(BRASILAPI_OK) });
  const consulta = criarConsultaCep({ buscar, relogio: () => agora });
  await consulta.consultar('01001000');
  await consulta.consultar('01001-000');
  assert.equal(urls.length, 1);
  agora = 30 * 60_000 + 1;
  await consulta.consultar('01001000');
  assert.equal(urls.length, 2);
});

test('cache negativo mantém um CEP inexistente por 30 minutos', async () => {
  let agora = 0;
  const { buscar, urls } = falso({ viacep: json({ erro: true }), brasilapi: json({}, 404) });
  const consulta = criarConsultaCep({ buscar, relogio: () => agora });
  const esperado = { ok: false, motivo: 'nao_encontrado' };
  assert.deepEqual(await consulta.consultar('99999999'), esperado);
  agora = 30 * 60_000 - 1;
  assert.deepEqual(await consulta.consultar('99999-999'), esperado);
  assert.equal(urls.length, 2);
  agora++;
  assert.deepEqual(await consulta.consultar('99999999'), esperado);
  assert.equal(urls.length, 4);
});

test('consultas simultâneas do mesmo CEP compartilham a cadeia sem atrasar outro CEP', async () => {
  const enderecoB = { ...VIACEP_OK, localidade: 'Rio de Janeiro', uf: 'RJ', ibge: '3304557' };
  const urlA = 'https://viacep.com.br/ws/01001000/json/';
  const urlB = 'https://viacep.com.br/ws/20040002/json/';
  const fallbackA = 'https://brasilapi.com.br/api/cep/v2/01001000';
  const chamadas: string[] = [];
  let liberar!: () => void;
  const pendente = new Promise<void>(resolve => { liberar = resolve; });
  const buscar: Buscar = async url => {
    chamadas.push(url);
    if (url === urlA) {
      await pendente;
      return new Response(null, { status: 503 });
    }
    if (url === urlB) return Response.json(enderecoB);
    assert.equal(url, fallbackA);
    return Response.json(BRASILAPI_OK);
  };
  const consulta = criarConsultaCep({ buscar });
  const primeira = consulta.consultar('01001000');
  const duplicada = consulta.consultar('01001-000');

  try {
    const outroCep = await consulta.consultar('20040002');
    assert.ok(outroCep.ok);
    assert.equal(outroCep.endereco.cep, '20040002');
    assert.equal(outroCep.endereco.uf, 'RJ');
    assert.deepEqual(chamadas, [urlA, urlB]);
  } finally {
    liberar();
  }

  const esperado = { ok: true, endereco: { ...ESPERADO, codigoIbge: null } };
  assert.deepEqual(await Promise.all([primeira, duplicada]), [esperado, esperado]);
  assert.deepEqual(await consulta.consultar('01001000'), esperado);
  assert.deepEqual(chamadas, [urlA, urlB, fallbackA]);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/cep.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/endereco/cep.ts
import { z } from 'zod';
import { UFS } from '../prospeccao/geografia.js';

export interface EnderecoDoCep {
  cep: string;
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
  codigoIbge: string | null;
}
export type ResultadoCep = { ok: true; endereco: EnderecoDoCep } | { ok: false; motivo: 'cep_invalido' | 'nao_encontrado' | 'indisponivel' };
export interface ConsultaCep { consultar(cep: string): Promise<ResultadoCep> }
/** Subconjunto do `fetch` usado aqui (injetável nos testes). */
export type Buscar = (url: string, init: { signal: AbortSignal; headers: Record<string, string>; redirect: 'error' }) => Promise<Response>;

interface Opcoes { buscar?: Buscar; timeoutMs?: number; ttlMs?: number; relogio?: () => number; maximoNoCache?: number }

// Hosts fixos (Spec §13): a única parte variável da URL é o CEP já validado com 8 dígitos.
export const CEP_DIGITOS = /^\d{8}$/;
const urlViaCep = (cep: string) => `https://viacep.com.br/ws/${cep}/json/`;
const urlBrasilApi = (cep: string) => `https://brasilapi.com.br/api/cep/v2/${cep}`;
const MAXIMO_DE_CARACTERES = 16_384;

const ViaCepSchema = z.object({
  erro: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  logradouro: z.string().optional(), bairro: z.string().optional(), localidade: z.string().optional(),
  uf: z.string().optional(), ibge: z.string().nullish(),
});
const BrasilApiSchema = z.object({
  street: z.string().nullish(), neighborhood: z.string().nullish(), city: z.string().nullish(), state: z.string().nullish(),
  ibge: z.object({ city: z.string().nullish() }).nullish(),
});

type Resposta = { tipo: 'achou'; endereco: EnderecoDoCep } | { tipo: 'nao_achou' } | { tipo: 'falhou' };

async function lerJson(resposta: Response): Promise<unknown> {
  const texto = await resposta.text();
  if (texto.length > MAXIMO_DE_CARACTERES) throw new Error('Resposta de CEP grande demais.');
  return JSON.parse(texto);
}

function validar(cep: string, campos: { logradouro?: string | null; bairro?: string | null; cidade?: string | null; uf?: string | null; ibge?: string | null }): Resposta {
  const limpo = (valor: string | null | undefined, maximo: number) => (valor ?? '').trim().slice(0, maximo);
  const uf = (campos.uf ?? '').trim().toUpperCase();
  const cidade = limpo(campos.cidade, 80);
  if (!UFS.includes(uf) || !cidade) return { tipo: 'falhou' };
  const codigoIbge = campos.ibge ?? null;
  if (codigoIbge !== null && !/^\d{7}$/.test(codigoIbge)) return { tipo: 'falhou' };
  return {
    tipo: 'achou',
    endereco: { cep, logradouro: limpo(campos.logradouro, 120), bairro: limpo(campos.bairro, 80), cidade, uf, codigoIbge },
  };
}

export function criarConsultaCep({ buscar = fetch, timeoutMs = 3000, ttlMs = 30 * 60_000, relogio = Date.now, maximoNoCache = 5000 }: Opcoes = {}): ConsultaCep {
  const cache = new Map<string, { resultado: ResultadoCep; expira: number }>();
  const consultasEmAndamento = new Map<string, Promise<ResultadoCep>>();
  const pedir = (url: string) => buscar(url, {
    signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' }, redirect: 'error',
  });

  async function viaCep(cep: string): Promise<Resposta> {
    try {
      const resposta = await pedir(urlViaCep(cep));
      if (!resposta.ok) return { tipo: 'falhou' };
      const corpo = ViaCepSchema.safeParse(await lerJson(resposta));
      if (!corpo.success) return { tipo: 'falhou' };
      if (corpo.data.erro === true || corpo.data.erro === 'true') return { tipo: 'nao_achou' };
      const { logradouro, bairro, localidade, uf, ibge } = corpo.data;
      return validar(cep, { logradouro, bairro, cidade: localidade, uf, ibge: ibge?.trim() || null });
    } catch {
      return { tipo: 'falhou' };
    }
  }

  async function brasilApi(cep: string): Promise<Resposta> {
    try {
      const resposta = await pedir(urlBrasilApi(cep));
      // A BrasilAPI também usa 404 para falha agregada dos seus provedores.
      if (!resposta.ok) return { tipo: 'falhou' };
      const corpo = BrasilApiSchema.safeParse(await lerJson(resposta));
      if (!corpo.success) return { tipo: 'falhou' };
      const { street, neighborhood, city, state, ibge } = corpo.data;
      return validar(cep, { logradouro: street, bairro: neighborhood, cidade: city, uf: state, ibge: ibge?.city });
    } catch {
      return { tipo: 'falhou' };
    }
  }

  function guardar(cep: string, resultado: ResultadoCep) {
    if (cache.size >= maximoNoCache) {
      const maisAntigo = cache.keys().next().value;
      if (maisAntigo !== undefined) cache.delete(maisAntigo);
    }
    cache.set(cep, { resultado, expira: relogio() + ttlMs });
    return resultado;
  }

  async function buscarNosProvedores(cep: string): Promise<ResultadoCep> {
    const primeiro = await viaCep(cep);
    if (primeiro.tipo === 'achou') return guardar(cep, { ok: true, endereco: primeiro.endereco });
    const segundo = await brasilApi(cep);
    if (segundo.tipo === 'achou') return guardar(cep, { ok: true, endereco: segundo.endereco });
    if (primeiro.tipo === 'nao_achou') return guardar(cep, { ok: false, motivo: 'nao_encontrado' });
    return { ok: false, motivo: 'indisponivel' };
  }

  return {
    async consultar(entrada) {
      const cep = entrada.replace(/[.\s-]/g, '');
      if (!CEP_DIGITOS.test(cep)) return { ok: false, motivo: 'cep_invalido' };
      const guardado = cache.get(cep);
      if (guardado && guardado.expira > relogio()) return guardado.resultado;
      cache.delete(cep);
      const existente = consultasEmAndamento.get(cep);
      if (existente) return existente;

      const consulta = buscarNosProvedores(cep).finally(() => { consultasEmAndamento.delete(cep); });
      consultasEmAndamento.set(cep, consulta);
      return consulta;
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/cep.test.ts && npm run typecheck`
Expected: PASS (8 testes); typecheck sem erros.

### Task 20: Rota `GET /enderecos/cep/:cep`

**Files:**
- Create: `backend/src/endereco/rotas.ts`
- Modify: `backend/src/server.ts` (`Dependencias.endereco` e registro)
- Test: `backend/test/cep-http.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/cep-http.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { criarLimitador } from '../src/auth/limites.js';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import type { ConsultaCep, ResultadoCep } from '../src/endereco/cep.js';
import { createHandler } from '../src/server.js';

const SESSOES: Record<string, UsuarioPublico> = {
  ['a'.repeat(43)]: { id: '0f8fad5b-d9cb-469f-a165-70867728950e', nome: 'Ana', email: 'ana@teste.example', papel: 'artista' },
  ['b'.repeat(43)]: { id: '6c2e7a10-1b2c-4d3e-8f40-000000000002', nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
};
const cookie = (letra: 'a' | 'b') => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};
const RESPOSTAS: Record<string, ResultadoCep> = {
  '01001000': { ok: true, endereco: { cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', codigoIbge: '3550308' } },
  '99999999': { ok: false, motivo: 'nao_encontrado' },
  '11111111': { ok: false, motivo: 'indisponivel' },
};
const consulta: ConsultaCep = { consultar: async cep => RESPOSTAS[cep] ?? { ok: false, motivo: 'cep_invalido' } };

async function iniciar(limite = criarLimitador(30, 10 * 60_000)) {
  const server = createServer(createHandler({ auth, endereco: { consulta, limite } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const pedir = (caminho: string, letra?: 'a' | 'b') => fetch(base + caminho, { headers: letra ? { Cookie: cookie(letra) } : {} });
  const fechar = async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); };
  return { pedir, fechar };
}

test('CEP HTTP: sessão de contratante e respostas da Spec §13', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  assert.equal((await pedir('/enderecos/cep/01001000')).status, 401);
  assert.equal((await pedir('/enderecos/cep/01001000', 'a')).status, 403);
  const ok = await pedir('/enderecos/cep/01001000', 'b');
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', codigoIbge: '3550308' });
  const nao = await pedir('/enderecos/cep/99999999', 'b');
  assert.equal(nao.status, 404);
  assert.deepEqual(await nao.json(), { erro: 'CEP não encontrado.', codigo: 'cep_nao_encontrado' });
  const fora = await pedir('/enderecos/cep/11111111', 'b');
  assert.equal(fora.status, 503);
  assert.deepEqual(await fora.json(), { erro: 'Consulta de CEP indisponível. Preencha o endereço manualmente.', codigo: 'cep_indisponivel' });
  const ruim = await pedir('/enderecos/cep/123', 'b');
  assert.equal(ruim.status, 400);
  assert.deepEqual(await ruim.json(), { erro: 'CEP inválido. Informe os 8 dígitos.', codigo: 'cep_invalido' });
});

test('CEP HTTP: limite por usuário com Retry-After', async t => {
  const { pedir, fechar } = await iniciar(criarLimitador(2, 60_000));
  t.after(fechar);
  assert.equal((await pedir('/enderecos/cep/01001000', 'b')).status, 200);
  assert.equal((await pedir('/enderecos/cep/01001000', 'b')).status, 200);
  const bloqueado = await pedir('/enderecos/cep/01001000', 'b');
  assert.equal(bloqueado.status, 429);
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/cep-http.test.ts`
Expected: FAIL (`endereco` não existe em `Dependencias`; 404).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/endereco/rotas.ts
import { criarLimitador, type Limitador } from '../auth/limites.js';
import { exigirSessao } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { json } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import type { ConsultaCep } from './cep.js';

/** Só o contratante consulta (fluxo de contratação). Limite por usuário: a rota não pode virar proxy aberto de CEP. */
export function rotasDoEndereco(auth: AuthHttp, consulta: ConsultaCep, opcoes: { limite?: Limitador } = {}): Array<[string, Metodos]> {
  const limite = opcoes.limite ?? criarLimitador(30, 10 * 60_000);

  const consultarCep: Manipulador = async (request, response, parametros) => {
    const usuario = await exigirSessao(auth, request, response, 'contratante');
    if (!usuario) return;
    const espera = limite.espera(usuario.id);
    if (espera > 0) {
      return json(response, 429, { erro: 'Muitas consultas de CEP. Tente novamente em instantes.', codigo: 'limite' }, { 'Retry-After': String(espera) });
    }
    limite.registrar(usuario.id);
    const resultado = await consulta.consultar(parametros.cep ?? '');
    if (resultado.ok) return json(response, 200, resultado.endereco);
    if (resultado.motivo === 'cep_invalido') return json(response, 400, { erro: 'CEP inválido. Informe os 8 dígitos.', codigo: 'cep_invalido' });
    if (resultado.motivo === 'nao_encontrado') return json(response, 404, { erro: 'CEP não encontrado.', codigo: 'cep_nao_encontrado' });
    json(response, 503, { erro: 'Consulta de CEP indisponível. Preencha o endereço manualmente.', codigo: 'cep_indisponivel' });
  };

  return [['/enderecos/cep/:cep', { GET: consultarCep }]];
}
```

Em `backend/src/server.ts`:
- Imports: `import type { ConsultaCep } from './endereco/cep.js';` e `import { rotasDoEndereco } from './endereco/rotas.js';`
- Em `Dependencias`, depois de `condicoes?: ...`:

```ts
  /** Sem isto, a consulta de CEP não existe (404). */
  endereco?: { consulta: ConsultaCep; limite?: Limitador };
```

- Em `createHandler`, depois da linha das condições: `if (deps.endereco) rotas.push(...rotasDoEndereco(deps.auth, deps.endereco.consulta, { limite: deps.endereco.limite }));`

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/cep-http.test.ts test/cep.test.ts && npm run typecheck`
Expected: PASS; typecheck sem erros.

### Fechamento da E4

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS (nenhum teste PG novo nesta etapa).

---

## E5 — Gateway do Mercado Pago

Decisão de desenho desta etapa: o corpo do pagamento (com todos os campos de antifraude da Spec §12) é montado por uma **função pura** em `src/mercadopago/corpo.ts` (arquivo novo, não listado no mapa da Parte 1), testável sem rede. O gateway só envia, classifica erros e converte respostas. Erros do gateway são `ErroMercadoPago` com `tipo: 'transitorio'` (rede, timeout, 429, 5xx, resposta ilegível: pode repetir com a mesma chave de idempotência) ou `'definitivo'` (4xx: não repetir igual).

### Task 21: Contrato do gateway e corpo do pagamento (antifraude)

**Files:**
- Create: `backend/src/mercadopago/tipos.ts`
- Create: `backend/src/mercadopago/corpo.ts`
- Test: `backend/test/mp-corpo.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/mp-corpo.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORIA_ITEM, isoSaoPaulo, montarCorpoPagamento, separarNome, STATEMENT_DESCRIPTOR, type DadosDaCobrancaMp } from '../src/mercadopago/corpo.js';

const BASE: DadosDaCobrancaMp = {
  cobrancaId: '7d1f3a52-8b6e-4c1d-9f20-111111111111',
  contratacaoId: '3b9e2c41-0a5d-4e6f-8a71-222222222222',
  valorCentavos: 50_000,
  parcela: 'metade',
  artistaNome: 'Ana Artista',
  data: '2026-12-20',
  inicioEm: new Date('2026-12-20T23:00:00Z'),
  duracaoHoras: 3,
  pagador: {
    email: 'caio@teste.example', nome: 'Caio Prado de Souza', documento: { tipo: 'cpf', numero: '52998224725' }, telefone: '11987654321',
    cadastradoEm: new Date('2026-11-10T12:00:00Z'), primeiraCompra: true, ultimaCompra: null, ip: '203.0.113.9',
  },
  metodo: { tipo: 'pix', expiraEm: new Date('2026-12-02T15:30:00Z') },
};

test('separarNome: primeira palavra e o resto', () => {
  assert.deepEqual(separarNome('Caio Prado de Souza'), { first_name: 'Caio', last_name: 'Prado de Souza' });
  assert.deepEqual(separarNome('  Caio  '), { first_name: 'Caio', last_name: 'Caio' });
});

test('isoSaoPaulo: horário local com deslocamento explícito', () => {
  assert.equal(isoSaoPaulo(new Date('2026-12-02T15:30:00.250Z')), '2026-12-02T12:30:00.250-03:00');
  assert.equal(isoSaoPaulo(new Date('2027-01-01T02:00:00Z')), '2026-12-31T23:00:00.000-03:00');
});

test('Pix: corpo completo para o antifraude (Spec §10.1 e §12)', () => {
  assert.deepEqual(montarCorpoPagamento(BASE), {
    transaction_amount: 500,
    description: 'Contratação de show — Ana Artista — 20/12/2026',
    external_reference: BASE.cobrancaId,
    statement_descriptor: STATEMENT_DESCRIPTOR,
    binary_mode: false,
    payment_method_id: 'pix',
    date_of_expiration: '2026-12-02T12:30:00.000-03:00',
    payer: { email: 'caio@teste.example', first_name: 'Caio', last_name: 'Prado de Souza', identification: { type: 'CPF', number: '52998224725' } },
    additional_info: {
      ip_address: '203.0.113.9',
      items: [{
        id: BASE.contratacaoId, title: 'Show Ana Artista 20/12/2026', description: 'Apresentação de 3 h — parcela 1 de 2',
        category_id: CATEGORIA_ITEM, quantity: 1, unit_price: 500, event_date: '2026-12-20T20:00:00.000-03:00',
      }],
      payer: {
        first_name: 'Caio', last_name: 'Prado de Souza', phone: { area_code: '11', number: '987654321' },
        registration_date: '2026-11-10T09:00:00.000-03:00', authentication_type: 'Native web', is_first_purchase_online: '1',
      },
    },
  });
});

test('Cartão: token, à vista, 3DS opcional, sem IP e com última compra', () => {
  const corpo = montarCorpoPagamento({
    ...BASE,
    parcela: 'total',
    valorCentavos: 100_001,
    pagador: { ...BASE.pagador, documento: { tipo: 'cnpj', numero: '11222333000181' }, primeiraCompra: false, ultimaCompra: new Date('2026-11-20T15:00:00Z') },
    metodo: { tipo: 'cartao', token: 'tok_teste', paymentMethodId: 'master', issuerId: '24' },
  });
  assert.equal(corpo.transaction_amount, 1000.01);
  assert.equal(corpo.payment_method_id, 'master');
  assert.equal(corpo.token, 'tok_teste');
  assert.equal(corpo.issuer_id, '24');
  assert.equal(corpo.installments, 1);
  assert.equal(corpo.three_d_secure_mode, 'optional');
  assert.equal(corpo.date_of_expiration, undefined);
  assert.equal(corpo.additional_info.ip_address, undefined);
  assert.deepEqual(corpo.payer.identification, { type: 'CNPJ', number: '11222333000181' });
  assert.equal(corpo.additional_info.items[0]?.description, 'Apresentação de 3 h — parcela 1 de 1');
  assert.equal(corpo.additional_info.payer.is_first_purchase_online, '0');
  assert.equal(corpo.additional_info.payer.last_purchase, '2026-11-20T12:00:00.000-03:00');
  assert.equal(JSON.stringify(corpo).includes('undefined'), false);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-corpo.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/mercadopago/tipos.ts
import type { TipoChavePix } from '../repasse/chave-pix.js';

/** teste: credenciais de teste + X-test-token. producao: assinatura Ed25519 no Payouts. simulado: gateway em memória (E2E; proibido em produção). */
export type AmbienteMp = 'teste' | 'producao' | 'simulado';

/** Erro do MP. transitorio = pode repetir com a mesma chave de idempotência; definitivo = 4xx, não repetir igual. */
export class ErroMercadoPago extends Error {
  constructor(readonly tipo: 'transitorio' | 'definitivo', readonly status: number | null, mensagem: string) {
    super(mensagem);
    this.name = 'ErroMercadoPago';
  }
}

export interface ItemMp {
  id: string; title: string; description: string; category_id: string; quantity: 1; unit_price: number; event_date: string;
}
export interface PayerAdicionalMp {
  first_name: string; last_name: string; phone: { area_code: string; number: string };
  registration_date: string; authentication_type: 'Native web'; is_first_purchase_online: '0' | '1'; last_purchase?: string;
}
/** Corpo do POST /v1/payments (Payments API). Campos opcionais ausentes não são enviados. */
export interface CorpoPagamentoMp {
  transaction_amount: number;
  description: string;
  external_reference: string;
  statement_descriptor: string;
  binary_mode: false;
  payment_method_id: string;
  payer: { email: string; first_name: string; last_name: string; identification: { type: 'CPF' | 'CNPJ'; number: string } };
  additional_info: { items: ItemMp[]; payer: PayerAdicionalMp; ip_address?: string };
  date_of_expiration?: string;
  token?: string;
  issuer_id?: string;
  installments?: 1;
  three_d_secure_mode?: 'optional';
}

export interface PagamentoMp {
  id: number;
  status: string;
  statusDetail: string | null;
  externalReference: string | null;
  pix: { qrCode: string; qrCodeBase64: string; ticketUrl: string | null } | null;
  desafio3ds: { url: string; creq: string } | null;
}

export interface PedidoPayout { referencia: string; valorCentavos: number; chaveTipo: TipoChavePix; chave: string }
export interface PayoutCriado { payoutId: string; transacaoId: string | null }
export interface TransacaoPayout { transacaoId: string | null; status: string; statusDetail: string | null }

/** Fronteira de I/O com o Mercado Pago (real em gateway.ts, em memória em simulador.ts e test/fakes-mp.ts). */
export interface GatewayMercadoPago {
  criarPagamento(corpo: CorpoPagamentoMp, opcoes: { idempotencia: string; deviceId: string | null }): Promise<PagamentoMp>;
  /** null = 404. */
  consultarPagamento(id: number): Promise<PagamentoMp | null>;
  /** Pagamento mais recente com o external_reference; null se não houver. */
  buscarPagamentoPorReferencia(referencia: string): Promise<PagamentoMp | null>;
  /** 'nao_cancelavel' = o MP recusou (ex.: 400/2018, já aprovado ou recusado): o chamador reconsulta. */
  cancelarPagamento(id: number): Promise<'cancelado' | 'nao_cancelavel'>;
  /** Estorno total. 'recusado' = 4xx (ex.: sem saldo): tentar de novo depois. */
  estornarPagamento(id: number, idempotencia: string): Promise<'estornado' | 'recusado'>;
  criarPayout(pedido: PedidoPayout): Promise<PayoutCriado>;
  /** null = 404. Sem transacaoId, devolve a primeira transação do lote. */
  consultarTransacaoPayout(payoutId: string, transacaoId: string | null): Promise<TransacaoPayout | null>;
}
```

```ts
// backend/src/mercadopago/corpo.ts
import { dataBr } from '../agenda/datas.js';
import { centavosParaReais, type Forma } from '../contratacao/dinheiro.js';
import { telefoneParaMp } from '../perfil/telefone.js';
import type { CorpoPagamentoMp } from './tipos.js';

/** Texto na fatura do cartão (Spec §12). Limite de caracteres [NV] (Spec §19.2): confirmar no roteiro manual. */
export const STATEMENT_DESCRIPTOR = 'PRIMESHOW';
/** Categoria do item para o antifraude. Valor exato para shows [NV] (Spec §19.1): confirmar no roteiro manual. */
export const CATEGORIA_ITEM = 'entertainment';

export interface DadosDaCobrancaMp {
  cobrancaId: string;
  contratacaoId: string;
  valorCentavos: number;
  /** total = parcela 1 de 1; metade = parcela 1 de 2. */
  parcela: Forma;
  artistaNome: string;
  /** Data da agenda (AAAA-MM-DD). */
  data: string;
  inicioEm: Date;
  duracaoHoras: number;
  pagador: {
    email: string; nome: string; documento: { tipo: 'cpf' | 'cnpj'; numero: string }; telefone: string;
    cadastradoEm: Date; primeiraCompra: boolean; ultimaCompra: Date | null; ip: string | null;
  };
  metodo: { tipo: 'pix'; expiraEm: Date } | { tipo: 'cartao'; token: string; paymentMethodId: string; issuerId: string | null };
}

const relogioSp = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const dois = (n: number) => String(n).padStart(2, '0');

/** ISO 8601 no horário de São Paulo com o deslocamento real (ex.: 2026-12-02T12:30:00.000-03:00). */
export function isoSaoPaulo(instante: Date): string {
  const p: Record<string, string> = {};
  for (const { type, value } of relogioSp.formatToParts(instante)) p[type] = value;
  const ms = instante.getUTCMilliseconds();
  const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second), ms);
  const minutos = Math.round((local - instante.getTime()) / 60_000);
  const sinal = minutos < 0 ? '-' : '+';
  const abs = Math.abs(minutos);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${String(ms).padStart(3, '0')}${sinal}${dois(Math.floor(abs / 60))}:${dois(abs % 60)}`;
}

/** first_name = primeira palavra; last_name = o resto (ou a mesma palavra, se o nome tiver uma só). */
export function separarNome(nome: string): { first_name: string; last_name: string } {
  const [primeiro = '', ...resto] = nome.trim().split(/\s+/);
  return { first_name: primeiro, last_name: resto.length > 0 ? resto.join(' ') : primeiro };
}

/** Monta o POST /v1/payments com os campos de antifraude (Spec §10.1 e §12). Valores vêm sempre do servidor. */
export function montarCorpoPagamento(d: DadosDaCobrancaMp): CorpoPagamentoMp {
  const nome = separarNome(d.pagador.nome);
  const valor = centavosParaReais(d.valorCentavos);
  const data = dataBr(d.data);
  const corpo: CorpoPagamentoMp = {
    transaction_amount: valor,
    description: `Contratação de show — ${d.artistaNome} — ${data}`,
    external_reference: d.cobrancaId,
    statement_descriptor: STATEMENT_DESCRIPTOR,
    binary_mode: false,
    payment_method_id: d.metodo.tipo === 'pix' ? 'pix' : d.metodo.paymentMethodId,
    payer: { email: d.pagador.email, ...nome, identification: { type: d.pagador.documento.tipo === 'cpf' ? 'CPF' : 'CNPJ', number: d.pagador.documento.numero } },
    additional_info: {
      items: [{
        id: d.contratacaoId,
        title: `Show ${d.artistaNome} ${data}`,
        description: `Apresentação de ${d.duracaoHoras} h — parcela 1 de ${d.parcela === 'total' ? 1 : 2}`,
        category_id: CATEGORIA_ITEM,
        quantity: 1,
        unit_price: valor,
        event_date: isoSaoPaulo(d.inicioEm),
      }],
      payer: {
        ...nome,
        phone: telefoneParaMp(d.pagador.telefone),
        registration_date: isoSaoPaulo(d.pagador.cadastradoEm),
        authentication_type: 'Native web',
        is_first_purchase_online: d.pagador.primeiraCompra ? '1' : '0',
        ...(d.pagador.ultimaCompra ? { last_purchase: isoSaoPaulo(d.pagador.ultimaCompra) } : {}),
      },
    },
  };
  if (d.metodo.tipo === 'pix') {
    corpo.date_of_expiration = isoSaoPaulo(d.metodo.expiraEm);
    // ip_address vale só para transferência bancária [F]: enviado apenas no Pix.
    if (d.pagador.ip) corpo.additional_info.ip_address = d.pagador.ip;
  } else {
    corpo.token = d.metodo.token;
    if (d.metodo.issuerId) corpo.issuer_id = d.metodo.issuerId;
    corpo.installments = 1;
    corpo.three_d_secure_mode = 'optional';
  }
  return corpo;
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-corpo.test.ts && npm run typecheck`
Expected: PASS (4 testes); typecheck sem erros.

### Task 22: Gateway real (`fetch`, timeouts, cabeçalhos por ambiente, classificação de erros)

**Causas da Payments API.** Nas três operações de escrita, leia somente códigos decimais de `cause[].code` em respostas 400, com limite de 16 KiB em streaming e o timeout existente. Descarte texto e detalhes do provedor. A criação trata 2004/2007 e causas ausentes, ilegíveis ou desconhecidas como resultado incerto; causas inequívocas 23/2062/2072 e autenticação conservam erro definitivo. O cancelamento devolve `nao_cancelavel` para 2018 e usa chave idempotente `cancelamento-<id>`. O estorno devolve `nao_estornavel` para 2063 e erro definitivo para prazo vencido (2024/15016) ou autenticação. Teste esses casos, limites do corpo e ausência de detalhes sensíveis.

Na Task 39, `nao_estornavel` aciona reconsulta. Falha de estorno de causa desconhecida conserva a chave idempotente e segue o backoff com log genérico. Um erro definitivo exige registro operacional e sai da repetição automática. Emita `ESTORNO_SEM_SALDO` apenas quando houver indicação explícita de saldo insuficiente. O contrato público da Payments API não esclarece o código de saldo insuficiente; confirme no roteiro da Task 58. O fake da E8 injeta a recusa de saldo de forma explícita. O simulador devolve `nao_estornavel` para estado incompatível.

No Payouts, o gateway exige chave Ed25519 em produção, assina os mesmos bytes enviados e aceita o envelope oficial `transactions[]` na listagem. A leitura do corpo mantém o timeout. Redirecionamentos ficam desabilitados.

**Files:**
- Create: `backend/src/mercadopago/gateway.ts`
- Test: `backend/test/mp-gateway.test.ts`

- [x] **Step 1: Write the failing test**

```ts
// backend/test/mp-gateway.test.ts
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import test from 'node:test';
import { montarCorpoPagamento } from '../src/mercadopago/corpo.js';
import { criarGatewayMercadoPago, type BuscarMp } from '../src/mercadopago/gateway.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';

const TOKEN = `TEST-${randomBytes(8).toString('hex')}`; // fictício, gerado no teste
interface Pedido { url: string; metodo: string; cabecalhos: Record<string, string>; corpo: string | undefined }

function falso(responder: (pedido: Pedido) => Response | Promise<Response>) {
  const pedidos: Pedido[] = [];
  const buscar: BuscarMp = async (url, init) => {
    const pedido = { url, metodo: init.method, cabecalhos: init.headers, corpo: init.body };
    pedidos.push(pedido);
    return responder(pedido);
  };
  return { buscar, pedidos };
}
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
// Conteúdo irrelevante aqui (o gateway só serializa); montado pela função real para manter o tipo honesto.
const CORPO = montarCorpoPagamento({
  cobrancaId: 'ref-1', contratacaoId: 'c-1', valorCentavos: 50_000, parcela: 'total', artistaNome: 'Ana', data: '2026-12-20',
  inicioEm: new Date('2026-12-20T23:00:00Z'), duracaoHoras: 2,
  pagador: { email: 'caio@teste.example', nome: 'Caio Prado', documento: { tipo: 'cpf', numero: '52998224725' }, telefone: '11987654321',
    cadastradoEm: new Date('2026-11-10T12:00:00Z'), primeiraCompra: true, ultimaCompra: null, ip: null },
  metodo: { tipo: 'pix', expiraEm: new Date('2026-12-02T15:30:00Z') },
});
const PAGAMENTO_PIX = {
  id: 123456, status: 'pending', status_detail: 'pending_waiting_transfer', external_reference: 'ref-1',
  point_of_interaction: { transaction_data: { qr_code: '000201...', qr_code_base64: 'iVBOR...', ticket_url: 'https://mp/ticket' } },
};

test('criarPagamento: Bearer, idempotência, device id e conversão da resposta', async () => {
  const { buscar, pedidos } = falso(() => resposta(PAGAMENTO_PIX, 201));
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
  const pagamento = await gateway.criarPagamento(CORPO, { idempotencia: 'cob-1', deviceId: 'dev-9' });
  assert.deepEqual(pagamento, {
    id: 123456, status: 'pending', statusDetail: 'pending_waiting_transfer', externalReference: 'ref-1',
    pix: { qrCode: '000201...', qrCodeBase64: 'iVBOR...', ticketUrl: 'https://mp/ticket' }, desafio3ds: null,
  });
  const [pedido] = pedidos;
  assert.equal(pedido?.url, 'https://api.mercadopago.com/v1/payments');
  assert.equal(pedido?.metodo, 'POST');
  assert.equal(pedido?.cabecalhos.Authorization, `Bearer ${TOKEN}`);
  assert.equal(pedido?.cabecalhos['X-Idempotency-Key'], 'cob-1');
  assert.equal(pedido?.cabecalhos['X-meli-session-id'], 'dev-9');
  assert.equal(pedido?.corpo, JSON.stringify(CORPO));
});

test('criarPagamento: 3DS vem em desafio3ds; sem device id não manda o cabeçalho', async () => {
  const { buscar, pedidos } = falso(() => resposta({ id: 9, status: 'pending', status_detail: 'pending_challenge', external_reference: 'r', three_ds_info: { external_resource_url: 'https://3ds', creq: 'abc' } }, 201));
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
  const pagamento = await gateway.criarPagamento(CORPO, { idempotencia: 'cob-2', deviceId: null });
  assert.deepEqual(pagamento.desafio3ds, { url: 'https://3ds', creq: 'abc' });
  assert.equal(pagamento.pix, null);
  assert.equal('X-meli-session-id' in (pedidos[0]?.cabecalhos ?? {}), false);
});

test('classificação de erros: rede, 429, 5xx e corpo ilegível são transitórios; 4xx é definitivo', async () => {
  const casos: Array<[() => Response | Promise<Response>, 'transitorio' | 'definitivo']> = [
    [() => { throw new TypeError('fetch failed'); }, 'transitorio'],
    [() => resposta({}, 429), 'transitorio'],
    [() => resposta({}, 502), 'transitorio'],
    [() => new Response('<html>', { status: 201 }), 'transitorio'],
    [() => resposta({ message: 'invalid' }, 400), 'definitivo'],
  ];
  for (const [responder, tipo] of casos) {
    const { buscar } = falso(responder);
    const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
    await assert.rejects(gateway.criarPagamento(CORPO, { idempotencia: 'x', deviceId: null }), (erro: unknown) => erro instanceof ErroMercadoPago && erro.tipo === tipo);
  }
});

test('timeout vira erro transitório', async () => {
  const buscar: BuscarMp = (_url, init) => new Promise((_, rejeitar) => init.signal.addEventListener('abort', () => rejeitar(new Error('abortado'))));
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar, timeoutCriacaoMs: 20, timeoutConsultaMs: 20 });
  await assert.rejects(gateway.consultarPagamento(1), (erro: unknown) => erro instanceof ErroMercadoPago && erro.tipo === 'transitorio');
});

test('consultar, buscar por referência, cancelar e estornar', async () => {
  const { buscar, pedidos } = falso(pedido => {
    if (pedido.url.endsWith('/v1/payments/404')) return resposta({}, 404);
    if (pedido.url.includes('/v1/payments/search')) return resposta({ results: [{ ...PAGAMENTO_PIX, id: 77 }] });
    if (pedido.metodo === 'PUT' && pedido.url.endsWith('/v1/payments/1')) return resposta({ id: 1, status: 'cancelled' });
    if (pedido.metodo === 'PUT') return resposta({ message: 'invalid status', cause: [{ code: 2018 }] }, 400);
    if (pedido.url.endsWith('/v1/payments/5/refunds')) return resposta({ id: 1 }, 201);
    if (pedido.url.endsWith('/refunds')) return resposta({ message: 'insufficient balance' }, 400);
    return resposta({ ...PAGAMENTO_PIX, id: 55 });
  });
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
  assert.equal((await gateway.consultarPagamento(55))?.id, 55);
  assert.equal(await gateway.consultarPagamento(404), null);
  assert.equal((await gateway.buscarPagamentoPorReferencia('ref 1'))?.id, 77);
  assert.ok(pedidos.some(p => p.url === 'https://api.mercadopago.com/v1/payments/search?external_reference=ref+1&sort=date_created&criteria=desc'));
  assert.equal(await gateway.cancelarPagamento(1), 'cancelado');
  assert.equal(pedidos.find(p => p.metodo === 'PUT')?.corpo, '{"status":"cancelled"}');
  assert.equal(await gateway.cancelarPagamento(2), 'nao_cancelavel');
  assert.equal(await gateway.estornarPagamento(5, 'estorno-x'), 'estornado');
  assert.equal(pedidos.find(p => p.url.endsWith('/v1/payments/5/refunds'))?.cabecalhos['X-Idempotency-Key'], 'estorno-x');
  assert.equal(await gateway.estornarPagamento(6, 'estorno-y'), 'recusado');
});

test('Payouts em teste: X-test-token, sem assinatura, corpo da Spec §10.6', async () => {
  const { buscar, pedidos } = falso(() => resposta({ id: 'po-1', status: 'created', transactions: [{ id: 'tx-1' }] }, 202));
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
  const criado = await gateway.criarPayout({ referencia: 'rep-1', valorCentavos: 1751, chaveTipo: 'EMAIL', chave: 'ana@exemplo.com' });
  assert.deepEqual(criado, { payoutId: 'po-1', transacaoId: 'tx-1' });
  const [pedido] = pedidos;
  assert.equal(pedido?.url, 'https://api.mercadopago.com/v1/payouts');
  assert.equal(pedido?.cabecalhos['X-Idempotency-Key'], 'rep-1');
  assert.equal(pedido?.cabecalhos['X-test-token'], 'true');
  assert.equal(pedido?.cabecalhos['X-enforce-signature'], 'false');
  assert.equal('X-signature' in (pedido?.cabecalhos ?? {}), false);
  assert.deepEqual(JSON.parse(pedido?.corpo ?? '{}'), {
    external_reference: 'rep-1', description: 'Repasse PrimeShow',
    transactions: [{ type: 'pix', description: 'Repasse PrimeShow', external_reference: 'rep-1', pix: { type: 'EMAIL', chave: 'ana@exemplo.com' }, amount: { currency: 'BRL', value: 17.51 } }],
  });
});

test('Payouts em produção: assina os bytes exatos do corpo com Ed25519', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const { buscar, pedidos } = falso(() => resposta({ id: 'po-2', transactions: [{ id: 'tx-2' }] }, 202));
  const gateway = criarGatewayMercadoPago({ ambiente: 'producao', accessToken: TOKEN, chavePrivadaPayouts: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), buscar });
  await gateway.criarPayout({ referencia: 'rep-2', valorCentavos: 10_000, chaveTipo: 'CPF', chave: '52998224725' });
  const [pedido] = pedidos;
  assert.equal(pedido?.cabecalhos['X-enforce-signature'], 'true');
  assert.equal('X-test-token' in (pedido?.cabecalhos ?? {}), false);
  assert.ok(verify(null, Buffer.from(pedido?.corpo ?? ''), publicKey, Buffer.from(pedido?.cabecalhos['X-signature'] ?? '', 'base64')));
});

test('produção sem chave privada não cria gateway', () => {
  assert.throws(() => criarGatewayMercadoPago({ ambiente: 'producao', accessToken: TOKEN, chavePrivadaPayouts: null }), /chave privada/);
});

test('consultar transação do payout: direta, pela lista e 404', async () => {
  const { buscar, pedidos } = falso(pedido => {
    if (pedido.url.endsWith('/transactions/tx-1')) return resposta({ id: 'tx-1', status: 'success', status_detail: 'accredited' });
    if (pedido.url.includes('/v1/payouts/po-sem/transactions')) return resposta({ results: [{ id: 'tx-9', status: 'pending', status_detail: null }] });
    return resposta({}, 404);
  });
  const gateway = criarGatewayMercadoPago({ ambiente: 'teste', accessToken: TOKEN, chavePrivadaPayouts: null, buscar });
  assert.deepEqual(await gateway.consultarTransacaoPayout('po-1', 'tx-1'), { transacaoId: 'tx-1', status: 'success', statusDetail: 'accredited' });
  assert.deepEqual(await gateway.consultarTransacaoPayout('po-sem', null), { transacaoId: 'tx-9', status: 'pending', statusDetail: null });
  assert.ok(pedidos.some(p => p.url === 'https://api.mercadopago.com/v1/payouts/po-sem/transactions?limit=1&offset=0'));
  assert.equal(await gateway.consultarTransacaoPayout('po-x', 'tx-x'), null);
  assert.ok(pedidos.every(p => p.cabecalhos['X-test-token'] === 'true'));
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-gateway.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/mercadopago/gateway.ts
import { z } from 'zod';
import { centavosParaReais } from '../contratacao/dinheiro.js';
import { assinarCorpoPayout } from './assinatura.js';
import { ErroMercadoPago, type CorpoPagamentoMp, type GatewayMercadoPago, type PagamentoMp } from './tipos.js';

/** Subconjunto do `fetch` (injetável nos testes). Corpo sempre string, para a assinatura cobrir os bytes enviados. */
export type BuscarMp = (url: string, init: { method: string; headers: Record<string, string>; body: string | undefined; signal: AbortSignal }) => Promise<Response>;

export interface ConfigGateway {
  ambiente: 'teste' | 'producao';
  accessToken: string;
  /** PEM Ed25519. Obrigatória em produção (X-signature do Payouts). */
  chavePrivadaPayouts: string | null;
  baseUrl?: string;
  buscar?: BuscarMp;
  timeoutCriacaoMs?: number;
  timeoutConsultaMs?: number;
}

const PagamentoSchema = z.object({
  id: z.number(),
  status: z.string(),
  status_detail: z.string().nullish(),
  external_reference: z.string().nullish(),
  point_of_interaction: z.object({
    transaction_data: z.object({ qr_code: z.string().nullish(), qr_code_base64: z.string().nullish(), ticket_url: z.string().nullish() }).nullish(),
  }).nullish(),
  three_ds_info: z.object({ external_resource_url: z.string().nullish(), creq: z.string().nullish() }).nullish(),
});
const BuscaSchema = z.object({ results: z.array(z.unknown()) });
const PayoutSchema = z.object({ id: z.union([z.string(), z.number()]), transactions: z.array(z.object({ id: z.union([z.string(), z.number()]) })).nullish() });
const TransacaoSchema = z.object({ id: z.union([z.string(), z.number()]).nullish(), status: z.string(), status_detail: z.string().nullish() });
const ListaTransacoesSchema = z.union([z.object({ results: z.array(TransacaoSchema) }), z.array(TransacaoSchema)]);

function converterPagamento(bruto: unknown): PagamentoMp {
  const p = PagamentoSchema.safeParse(bruto);
  if (!p.success) throw new ErroMercadoPago('transitorio', null, 'Resposta de pagamento do MP em formato inesperado.');
  const dados = p.data.point_of_interaction?.transaction_data;
  const tresDs = p.data.three_ds_info;
  return {
    id: p.data.id,
    status: p.data.status,
    statusDetail: p.data.status_detail ?? null,
    externalReference: p.data.external_reference ?? null,
    pix: dados?.qr_code && dados.qr_code_base64 ? { qrCode: dados.qr_code, qrCodeBase64: dados.qr_code_base64, ticketUrl: dados.ticket_url ?? null } : null,
    desafio3ds: tresDs?.external_resource_url && tresDs.creq ? { url: tresDs.external_resource_url, creq: tresDs.creq } : null,
  };
}

export function criarGatewayMercadoPago(config: ConfigGateway): GatewayMercadoPago {
  const { ambiente, accessToken, chavePrivadaPayouts, baseUrl = 'https://api.mercadopago.com', buscar = fetch, timeoutCriacaoMs = 10_000, timeoutConsultaMs = 5_000 } = config;
  if (ambiente === 'producao' && !chavePrivadaPayouts) throw new Error('Produção exige a chave privada Ed25519 do Payouts.');

  /** Faz a chamada; rede/timeout/429/5xx/corpo ilegível → transitório. Devolve status e JSON (null se vazio). */
  async function chamar(metodo: string, caminho: string, opcoes: { corpo?: string; cabecalhos?: Record<string, string>; timeoutMs: number }) {
    let resposta: Response;
    try {
      resposta = await buscar(baseUrl + caminho, {
        method: metodo,
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', ...(opcoes.corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...opcoes.cabecalhos },
        body: opcoes.corpo,
        signal: AbortSignal.timeout(opcoes.timeoutMs),
      });
    } catch {
      throw new ErroMercadoPago('transitorio', null, `Falha de rede ou timeout em ${metodo} ${caminho.split('?')[0]}.`);
    }
    if (resposta.status === 429 || resposta.status >= 500) throw new ErroMercadoPago('transitorio', resposta.status, `MP respondeu ${resposta.status}.`);
    const texto = await resposta.text();
    let json: unknown = null;
    if (texto) {
      try { json = JSON.parse(texto); } catch { throw new ErroMercadoPago('transitorio', resposta.status, 'Resposta do MP não é JSON.'); }
    }
    return { status: resposta.status, json };
  }
  const sucesso = (status: number) => status >= 200 && status < 300;
  const definitivo = (status: number, operacao: string) => new ErroMercadoPago('definitivo', status, `MP recusou ${operacao} (${status}).`);
  /** Em teste, toda chamada de Payouts leva X-test-token [F]. */
  const cabecalhosPayoutsLeitura = (): Record<string, string> => (ambiente === 'teste' ? { 'X-test-token': 'true' } : {});

  return {
    async criarPagamento(corpo: CorpoPagamentoMp, { idempotencia, deviceId }) {
      const r = await chamar('POST', '/v1/payments', {
        corpo: JSON.stringify(corpo), timeoutMs: timeoutCriacaoMs,
        cabecalhos: { 'X-Idempotency-Key': idempotencia, ...(deviceId ? { 'X-meli-session-id': deviceId } : {}) },
      });
      if (!sucesso(r.status)) throw definitivo(r.status, 'a criação do pagamento');
      return converterPagamento(r.json);
    },

    async consultarPagamento(id) {
      const r = await chamar('GET', `/v1/payments/${id}`, { timeoutMs: timeoutConsultaMs });
      if (r.status === 404) return null;
      if (!sucesso(r.status)) throw definitivo(r.status, 'a consulta do pagamento');
      return converterPagamento(r.json);
    },

    async buscarPagamentoPorReferencia(referencia) {
      const consulta = new URLSearchParams({ external_reference: referencia, sort: 'date_created', criteria: 'desc' });
      const r = await chamar('GET', `/v1/payments/search?${consulta}`, { timeoutMs: timeoutConsultaMs });
      if (!sucesso(r.status)) throw definitivo(r.status, 'a busca do pagamento');
      const busca = BuscaSchema.safeParse(r.json);
      if (!busca.success) throw new ErroMercadoPago('transitorio', r.status, 'Busca do MP em formato inesperado.');
      const [primeiro] = busca.data.results;
      return primeiro === undefined ? null : converterPagamento(primeiro);
    },

    async cancelarPagamento(id) {
      const r = await chamar('PUT', `/v1/payments/${id}`, { corpo: JSON.stringify({ status: 'cancelled' }), timeoutMs: timeoutConsultaMs });
      if (sucesso(r.status)) return 'cancelado';
      if (r.status >= 400 && r.status < 500) return 'nao_cancelavel';
      throw definitivo(r.status, 'o cancelamento');
    },

    async estornarPagamento(id, idempotencia) {
      const r = await chamar('POST', `/v1/payments/${id}/refunds`, { corpo: '{}', timeoutMs: timeoutCriacaoMs, cabecalhos: { 'X-Idempotency-Key': idempotencia } });
      if (sucesso(r.status)) return 'estornado';
      return 'recusado';
    },

    async criarPayout({ referencia, valorCentavos, chaveTipo, chave }) {
      // Serializado uma vez: a assinatura cobre exatamente os bytes enviados (Spec §10.6).
      const corpo = JSON.stringify({
        external_reference: referencia,
        description: 'Repasse PrimeShow',
        transactions: [{
          type: 'pix', description: 'Repasse PrimeShow', external_reference: referencia,
          pix: { type: chaveTipo, chave }, amount: { currency: 'BRL', value: centavosParaReais(valorCentavos) },
        }],
      });
      const seguranca: Record<string, string> = ambiente === 'producao'
        ? { 'X-signature': assinarCorpoPayout(corpo, chavePrivadaPayouts ?? ''), 'X-enforce-signature': 'true' }
        : { 'X-test-token': 'true', 'X-enforce-signature': 'false' };
      const r = await chamar('POST', '/v1/payouts', { corpo, timeoutMs: timeoutCriacaoMs, cabecalhos: { 'X-Idempotency-Key': referencia, ...seguranca } });
      if (!sucesso(r.status)) throw definitivo(r.status, 'a criação do payout');
      const payout = PayoutSchema.safeParse(r.json);
      if (!payout.success) throw new ErroMercadoPago('transitorio', r.status, 'Resposta de payout do MP em formato inesperado.');
      const transacao = payout.data.transactions?.[0]?.id;
      return { payoutId: String(payout.data.id), transacaoId: transacao === undefined ? null : String(transacao) };
    },

    async consultarTransacaoPayout(payoutId, transacaoId) {
      const caminho = transacaoId
        ? `/v1/payouts/${encodeURIComponent(payoutId)}/transactions/${encodeURIComponent(transacaoId)}`
        : `/v1/payouts/${encodeURIComponent(payoutId)}/transactions?limit=1&offset=0`;
      const r = await chamar('GET', caminho, { timeoutMs: timeoutConsultaMs, cabecalhos: cabecalhosPayoutsLeitura() });
      if (r.status === 404) return null;
      if (!sucesso(r.status)) throw definitivo(r.status, 'a consulta do payout');
      const unica = transacaoId ? TransacaoSchema.safeParse(r.json) : null;
      const lista = transacaoId ? null : ListaTransacoesSchema.safeParse(r.json);
      const t = unica?.success ? unica.data : lista?.success ? (Array.isArray(lista.data) ? lista.data[0] : lista.data.results[0]) : undefined;
      if (!t) throw new ErroMercadoPago('transitorio', r.status, 'Transação de payout em formato inesperado.');
      return { transacaoId: t.id === undefined || t.id === null ? transacaoId : String(t.id), status: t.status, statusDetail: t.status_detail ?? null };
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-gateway.test.ts && npm run typecheck`
Expected: PASS (9 testes); typecheck sem erros.

### Task 23: Simulador (E2E) e configuração `MP_*`

**Files:**
- Create: `backend/src/mercadopago/simulador.ts`
- Modify: `backend/src/config.ts` (função `lerConfigMercadoPago`)
- Test: `backend/test/mp-simulador.test.ts`
- Test: `backend/test/config-mp.test.ts`

O simulador implementa o mesmo `GatewayMercadoPago` em memória e é usado só com `MP_AMBIENTE=simulado` (E2E da E12). O resultado do cartão é escolhido pelo "token" (`sim-aprovar`, `sim-recusar`, `sim-3ds`, `sim-analise`), que o formulário de teste do front envia no lugar do Brick; o Pix fica pendente até o teste chamar `definirStatus` (pela rota do simulador, registrada na E8 só neste ambiente). A configuração **recusa** `simulado` com `NODE_ENV=production`.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/mp-simulador.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { montarCorpoPagamento, type DadosDaCobrancaMp } from '../src/mercadopago/corpo.js';
import { CHAVES_SIMULADAS, criarSimuladorMercadoPago, TOKENS_SIMULADOS } from '../src/mercadopago/simulador.js';

const dados = (metodo: DadosDaCobrancaMp['metodo'], cobrancaId = 'cob-1'): DadosDaCobrancaMp => ({
  cobrancaId, contratacaoId: 'c-1', valorCentavos: 10_000, parcela: 'total', artistaNome: 'Ana', data: '2026-12-20',
  inicioEm: new Date('2026-12-20T23:00:00Z'), duracaoHoras: 2,
  pagador: { email: 'caio@teste.example', nome: 'Caio Prado', documento: { tipo: 'cpf', numero: '52998224725' }, telefone: '11987654321',
    cadastradoEm: new Date('2026-11-10T12:00:00Z'), primeiraCompra: true, ultimaCompra: null, ip: null },
  metodo,
});
const cartao = (token: string, cobrancaId: string) => montarCorpoPagamento(dados({ tipo: 'cartao', token, paymentMethodId: 'master', issuerId: null }, cobrancaId));

test('Pix: pendente com QR até definirStatus; idempotente pela chave', async () => {
  const mp = criarSimuladorMercadoPago();
  const corpo = montarCorpoPagamento(dados({ tipo: 'pix', expiraEm: new Date('2026-12-02T15:30:00Z') }));
  const pix = await mp.criarPagamento(corpo, { idempotencia: 'k1', deviceId: null });
  assert.equal(pix.status, 'pending');
  assert.equal(pix.statusDetail, 'pending_waiting_transfer');
  assert.ok(pix.pix?.qrCode && pix.pix.qrCodeBase64);
  assert.equal((await mp.criarPagamento(corpo, { idempotencia: 'k1', deviceId: null })).id, pix.id);
  assert.equal(mp.definirStatus(pix.id, 'approved', 'accredited'), true);
  assert.equal((await mp.consultarPagamento(pix.id))?.status, 'approved');
  assert.equal((await mp.buscarPagamentoPorReferencia('cob-1'))?.id, pix.id);
  assert.equal(mp.definirStatus(999_999, 'approved', 'accredited'), false);
});

test('cartão: resultado pelo token simulado', async () => {
  const mp = criarSimuladorMercadoPago();
  const esperado: Array<[string, string, string | null]> = [
    [TOKENS_SIMULADOS.aprovar, 'approved', 'accredited'],
    [TOKENS_SIMULADOS.recusar, 'rejected', 'cc_rejected_insufficient_amount'],
    [TOKENS_SIMULADOS.desafio3ds, 'pending', 'pending_challenge'],
    [TOKENS_SIMULADOS.analise, 'in_process', 'pending_review_manual'],
    ['outro', 'rejected', 'cc_rejected_other_reason'],
  ];
  for (const [token, status, detalhe] of esperado) {
    const pagamento = await mp.criarPagamento(cartao(token, `cob-${token}`), { idempotencia: `k-${token}`, deviceId: null });
    assert.equal(pagamento.status, status, token);
    assert.equal(pagamento.statusDetail, detalhe, token);
    assert.equal(pagamento.desafio3ds !== null, token === TOKENS_SIMULADOS.desafio3ds, token);
  }
});

test('cancelar só pendente/em análise; estornar só aprovado', async () => {
  const mp = criarSimuladorMercadoPago();
  const analise = await mp.criarPagamento(cartao(TOKENS_SIMULADOS.analise, 'a'), { idempotencia: 'a', deviceId: null });
  assert.equal(await mp.cancelarPagamento(analise.id), 'cancelado');
  assert.equal((await mp.consultarPagamento(analise.id))?.status, 'cancelled');
  const aprovado = await mp.criarPagamento(cartao(TOKENS_SIMULADOS.aprovar, 'b'), { idempotencia: 'b', deviceId: null });
  assert.equal(await mp.cancelarPagamento(aprovado.id), 'nao_cancelavel');
  assert.equal(await mp.estornarPagamento(aprovado.id, 'e1'), 'estornado');
  assert.equal((await mp.consultarPagamento(aprovado.id))?.status, 'refunded');
  assert.equal(await mp.estornarPagamento(analise.id, 'e2'), 'recusado');
});

test('payouts: sucesso, sem saldo e chave inválida; idempotente pela referência', async () => {
  const mp = criarSimuladorMercadoPago();
  const ok = await mp.criarPayout({ referencia: 'r1', valorCentavos: 1000, chaveTipo: 'EMAIL', chave: 'ana@exemplo.com' });
  assert.deepEqual(await mp.criarPayout({ referencia: 'r1', valorCentavos: 1000, chaveTipo: 'EMAIL', chave: 'ana@exemplo.com' }), ok);
  assert.equal((await mp.consultarTransacaoPayout(ok.payoutId, ok.transacaoId))?.status, 'success');
  const semSaldo = await mp.criarPayout({ referencia: 'r2', valorCentavos: 1000, chaveTipo: 'EMAIL', chave: CHAVES_SIMULADAS.semSaldo });
  assert.deepEqual(await mp.consultarTransacaoPayout(semSaldo.payoutId, null), { transacaoId: semSaldo.transacaoId, status: 'rejected', statusDetail: 'insufficient_funds' });
  const invalida = await mp.criarPayout({ referencia: 'r3', valorCentavos: 1000, chaveTipo: 'EMAIL', chave: CHAVES_SIMULADAS.invalida });
  assert.equal((await mp.consultarTransacaoPayout(invalida.payoutId, invalida.transacaoId))?.statusDetail, 'invalid_chave_pix');
  assert.equal(await mp.consultarTransacaoPayout('nao-existe', null), null);
});
```

```ts
// backend/test/config-mp.test.ts
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import test from 'node:test';
import { lerConfigMercadoPago } from '../src/config.js';

const NOMES = ['MP_AMBIENTE', 'MP_ACCESS_TOKEN', 'MP_ACCESS_TOKEN_FILE', 'MP_WEBHOOK_SECRET', 'MP_WEBHOOK_SECRET_FILE', 'MP_PUBLIC_KEY',
  'MP_PAYOUTS_CHAVE_PRIVADA', 'MP_PAYOUTS_CHAVE_PRIVADA_FILE', 'NODE_ENV'] as const;
function comAmbiente(valores: Partial<Record<(typeof NOMES)[number], string>>, executar: () => void) {
  const antes = new Map(NOMES.map(nome => [nome, process.env[nome]]));
  try {
    for (const nome of NOMES) delete process.env[nome];
    Object.assign(process.env, valores);
    executar();
  } finally {
    for (const [nome, valor] of antes) { if (valor === undefined) delete process.env[nome]; else process.env[nome] = valor; }
  }
}
const SEGREDO = randomBytes(24).toString('hex');
const TOKEN = `TEST-${randomBytes(8).toString('hex')}`;
const ed25519 = () => generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const rsa = () => generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

test('sem MP_AMBIENTE o módulo fica desligado', () => {
  comAmbiente({}, () => assert.equal(lerConfigMercadoPago(), null));
});

test('teste: exige token, segredo do webhook e public key; mensagens sem valores', () => {
  comAmbiente({ MP_AMBIENTE: 'teste', MP_ACCESS_TOKEN: TOKEN, MP_WEBHOOK_SECRET: SEGREDO, MP_PUBLIC_KEY: 'TEST-pub' }, () => {
    assert.deepEqual(lerConfigMercadoPago(), { ambiente: 'teste', accessToken: TOKEN, webhookSecret: SEGREDO, chavePrivadaPayouts: null, publicKey: 'TEST-pub' });
  });
  for (const falta of ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'MP_PUBLIC_KEY'] as const) {
    const valores: Partial<Record<(typeof NOMES)[number], string>> = { MP_AMBIENTE: 'teste', MP_ACCESS_TOKEN: TOKEN, MP_WEBHOOK_SECRET: SEGREDO, MP_PUBLIC_KEY: 'TEST-pub' };
    delete valores[falta];
    comAmbiente(valores, () => assert.throws(() => lerConfigMercadoPago(), (erro: Error) => erro.message.includes(falta) && !erro.message.includes(TOKEN) && !erro.message.includes(SEGREDO)));
  }
  comAmbiente({ MP_AMBIENTE: 'outro' }, () => assert.throws(() => lerConfigMercadoPago(), /teste, producao ou simulado/));
});

test('produção: exige chave privada Ed25519 válida', () => {
  const base = { MP_AMBIENTE: 'producao', MP_ACCESS_TOKEN: TOKEN, MP_WEBHOOK_SECRET: SEGREDO, MP_PUBLIC_KEY: 'APP_USR-pub' };
  comAmbiente(base, () => assert.throws(() => lerConfigMercadoPago(), /MP_PAYOUTS_CHAVE_PRIVADA/));
  comAmbiente({ ...base, MP_PAYOUTS_CHAVE_PRIVADA: rsa() }, () => assert.throws(() => lerConfigMercadoPago(), /Ed25519/));
  const pem = ed25519();
  comAmbiente({ ...base, MP_PAYOUTS_CHAVE_PRIVADA: pem }, () => assert.equal(lerConfigMercadoPago()?.chavePrivadaPayouts, pem.trim()));
});

test('simulado: liberado fora de produção e proibido com NODE_ENV=production', () => {
  comAmbiente({ MP_AMBIENTE: 'simulado' }, () => {
    const config = lerConfigMercadoPago();
    assert.equal(config?.ambiente, 'simulado');
    assert.ok((config?.webhookSecret.length ?? 0) >= 32);
  });
  comAmbiente({ MP_AMBIENTE: 'simulado', NODE_ENV: 'production' }, () => assert.throws(() => lerConfigMercadoPago(), /proibido/));
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-simulador.test.ts test/config-mp.test.ts`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` e `lerConfigMercadoPago` não exportada).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/mercadopago/simulador.ts
import type { GatewayMercadoPago, PagamentoMp, TransacaoPayout } from './tipos.js';

/**
 * Gateway em memória para E2E e testes manuais locais (MP_AMBIENTE=simulado; a configuração o proíbe em produção).
 * Mesmo contrato do gateway real. Nada aqui fala com a rede.
 */
export const TOKENS_SIMULADOS = { aprovar: 'sim-aprovar', recusar: 'sim-recusar', desafio3ds: 'sim-3ds', analise: 'sim-analise' } as const;
export const CHAVES_SIMULADAS = { semSaldo: 'sem-saldo@simulador.test', invalida: 'chave-invalida@simulador.test' } as const;
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export interface SimuladorMercadoPago extends GatewayMercadoPago {
  /** Muda o status de um pagamento (Pix pago, fim do 3DS, fim da análise). false se não existe. */
  definirStatus(id: number, status: string, statusDetail: string): boolean;
}

const RESULTADO_DO_TOKEN: Record<string, { status: string; statusDetail: string }> = {
  [TOKENS_SIMULADOS.aprovar]: { status: 'approved', statusDetail: 'accredited' },
  [TOKENS_SIMULADOS.recusar]: { status: 'rejected', statusDetail: 'cc_rejected_insufficient_amount' },
  [TOKENS_SIMULADOS.desafio3ds]: { status: 'pending', statusDetail: 'pending_challenge' },
  [TOKENS_SIMULADOS.analise]: { status: 'in_process', statusDetail: 'pending_review_manual' },
};

export function criarSimuladorMercadoPago(): SimuladorMercadoPago {
  const pagamentos = new Map<number, PagamentoMp>();
  const porIdempotencia = new Map<string, number>();
  const payouts = new Map<string, TransacaoPayout & { payoutId: string }>(); // chave: referência
  let proximoId = 1000;
  const copia = (p: PagamentoMp): PagamentoMp => ({ ...p, pix: p.pix && { ...p.pix }, desafio3ds: p.desafio3ds && { ...p.desafio3ds } });

  return {
    async criarPagamento(corpo, { idempotencia }) {
      const existente = porIdempotencia.get(idempotencia);
      const ja = existente === undefined ? undefined : pagamentos.get(existente);
      if (ja) return copia(ja);
      const id = proximoId++;
      const pix = corpo.payment_method_id === 'pix';
      const resultado = pix
        ? { status: 'pending', statusDetail: 'pending_waiting_transfer' }
        : RESULTADO_DO_TOKEN[corpo.token ?? ''] ?? { status: 'rejected', statusDetail: 'cc_rejected_other_reason' };
      const pagamento: PagamentoMp = {
        id, ...resultado, externalReference: corpo.external_reference,
        pix: pix ? { qrCode: `00020126SIMULADO${id}`, qrCodeBase64: PNG_1X1, ticketUrl: null } : null,
        desafio3ds: resultado.statusDetail === 'pending_challenge' ? { url: 'about:blank', creq: `simulado-${id}` } : null,
      };
      pagamentos.set(id, pagamento);
      porIdempotencia.set(idempotencia, id);
      return copia(pagamento);
    },

    async consultarPagamento(id) {
      const p = pagamentos.get(id);
      return p ? copia(p) : null;
    },

    async buscarPagamentoPorReferencia(referencia) {
      const achados = [...pagamentos.values()].filter(p => p.externalReference === referencia);
      const ultimo = achados.at(-1);
      return ultimo ? copia(ultimo) : null;
    },

    async cancelarPagamento(id) {
      const p = pagamentos.get(id);
      if (!p || (p.status !== 'pending' && p.status !== 'in_process')) return 'nao_cancelavel';
      pagamentos.set(id, { ...p, status: 'cancelled', statusDetail: 'by_collector' });
      return 'cancelado';
    },

    async estornarPagamento(id) {
      const p = pagamentos.get(id);
      if (!p || p.status !== 'approved') return 'recusado';
      pagamentos.set(id, { ...p, status: 'refunded', statusDetail: 'refunded' });
      return 'estornado';
    },

    async criarPayout({ referencia, chave }) {
      const existente = payouts.get(referencia);
      if (existente) return { payoutId: existente.payoutId, transacaoId: existente.transacaoId };
      const numero = proximoId++;
      const resultado = chave === CHAVES_SIMULADAS.semSaldo ? { status: 'rejected', statusDetail: 'insufficient_funds' }
        : chave === CHAVES_SIMULADAS.invalida ? { status: 'error', statusDetail: 'invalid_chave_pix' }
        : { status: 'success', statusDetail: 'accredited' };
      const transacao = { payoutId: `po-sim-${numero}`, transacaoId: `tx-sim-${numero}`, ...resultado };
      payouts.set(referencia, transacao);
      return { payoutId: transacao.payoutId, transacaoId: transacao.transacaoId };
    },

    async consultarTransacaoPayout(payoutId) {
      const achada = [...payouts.values()].find(t => t.payoutId === payoutId);
      return achada ? { transacaoId: achada.transacaoId, status: achada.status, statusDetail: achada.statusDetail } : null;
    },

    definirStatus(id, status, statusDetail) {
      const p = pagamentos.get(id);
      if (!p) return false;
      pagamentos.set(id, { ...p, status, statusDetail, desafio3ds: status === 'pending' ? p.desafio3ds : null });
      return true;
    },
  };
}
```

Em `backend/src/config.ts`, troque o import do topo por `import { createPrivateKey, randomBytes } from 'node:crypto';` + `import { readFileSync } from 'node:fs';` e acrescente ao fim do arquivo:

```ts
export interface ConfigMercadoPago {
  ambiente: 'teste' | 'producao' | 'simulado';
  accessToken: string;
  webhookSecret: string;
  /** PEM Ed25519; só em produção (X-signature do Payouts). */
  chavePrivadaPayouts: string | null;
  /** Chave pública usada pelo Brick no navegador (não é segredo). */
  publicKey: string;
}

/**
 * Configuração do Mercado Pago (Spec §16). null = MP_AMBIENTE ausente: módulo de contratação desligado.
 * Falha na partida com a configuração incompleta; as mensagens citam o NOME da variável, nunca o valor.
 */
export function lerConfigMercadoPago(): ConfigMercadoPago | null {
  const ambiente = process.env.MP_AMBIENTE?.trim();
  if (!ambiente) return null;
  if (ambiente === 'simulado') {
    if (process.env.NODE_ENV === 'production') throw new Error('MP_AMBIENTE=simulado é proibido com NODE_ENV=production.');
    return { ambiente, accessToken: '', webhookSecret: readSecret('MP_WEBHOOK_SECRET') ?? randomBytes(32).toString('hex'), chavePrivadaPayouts: null, publicKey: 'simulado' };
  }
  if (ambiente !== 'teste' && ambiente !== 'producao') throw new Error('MP_AMBIENTE deve ser teste, producao ou simulado.');
  const accessToken = readSecret('MP_ACCESS_TOKEN');
  if (!accessToken) throw new Error('Configure MP_ACCESS_TOKEN_FILE com o access token do Mercado Pago.');
  const webhookSecret = readSecret('MP_WEBHOOK_SECRET');
  if (!webhookSecret || webhookSecret.length < 16) throw new Error('Configure MP_WEBHOOK_SECRET_FILE com a assinatura secreta do webhook (painel do Mercado Pago).');
  const publicKey = process.env.MP_PUBLIC_KEY?.trim();
  if (!publicKey) throw new Error('Configure MP_PUBLIC_KEY com a chave pública do Mercado Pago (usada pelo Brick).');
  if (ambiente === 'teste') return { ambiente, accessToken, webhookSecret, chavePrivadaPayouts: null, publicKey };
  const pem = readSecret('MP_PAYOUTS_CHAVE_PRIVADA');
  if (!pem) throw new Error('Configure MP_PAYOUTS_CHAVE_PRIVADA_FILE com a chave privada Ed25519 do Payouts.');
  let tipo: string | undefined;
  try { tipo = createPrivateKey(pem).asymmetricKeyType; } catch { tipo = undefined; }
  if (tipo !== 'ed25519') throw new Error('MP_PAYOUTS_CHAVE_PRIVADA_FILE deve conter uma chave privada Ed25519 em PEM.');
  return { ambiente, accessToken, webhookSecret, chavePrivadaPayouts: pem, publicKey };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/mp-simulador.test.ts test/config-mp.test.ts && npm run typecheck`
Expected: PASS (8 testes); typecheck sem erros.

### Fechamento da E5

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS. Nenhum teste chamou rede (todos usam `fetch` falso ou o simulador).

---


## Adendo ao Mapa de arquivos (Parte 1), decidido na E6

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/contratacao/prazos.ts` | criar | Números dos prazos (reserva, Pix, margem, cartão, teto de 72 h, carência, limites). Os instantes são calculados com `now()` no SQL. |
| `src/contratacao/schema.ts` | criar | DDL de `contratacoes` e `cobrancas`, com os CHECKs de dinheiro e os índices de invariante. |
| `src/contratacao/transicoes.ts` | criar | Máquina de estados da cobrança, pura (`planejar`). O store SQL e o fake só executam o plano. |
| `src/contratacao/visao.ts` | criar | O que cada papel vê: visão do pagamento, detalhe e itens de lista. Funções puras. |
| `src/contratacao/pagamento.ts` | criar | Pagar, aplicar o status do MP (único caminho até o store) e processar a notificação. Separado de `servico.ts` porque muda com a integração do MP. |
| `src/registro.ts` | criar | Log estruturado em JSON (só ids, estados e códigos). |
| `src/auth/rotas.ts` | modificar | Exporta `ipDoCliente` (IP do Pix para o antifraude, com a mesma regra do proxy). |
| `test/contrato-store-contratacao.ts` | criar | Contrato único do `ContratacaoStore`, executado contra o fake (sempre) e contra o SQL (PG real). |
| `test/fakes-mp.ts` | criar | Gateway falso: simulador + registro de chamadas + falhas injetadas antes ou depois da chamada. |

`src/contratacao/servico.ts` fica com reserva, abandono e consultas por papel. O pagamento passa a ficar em `pagamento.ts`.

---

## Adendo — Reembolso parcial (E6 a E8, E11)

Aplicar este adendo às amostras de código das etapas indicadas. O pagamento parcial vai para revisão manual. Pedro aprovou liberar o horário no vencimento da ocupação original (Spec §9.4).

- **Tasks 24–28.** Usar a classe da E1, `reembolsado_parcialmente`. Acrescentar `reembolsada_parcialmente` a `EstadoCobranca` e ao efeito de pagamento, e `reembolso_parcial` a `MotivoEncerramento`. Incluir os novos valores nos CHECKs do DDL de criação da E6. Gravar os dados consultados do MP e o estado terminal na ordem de locks da contratação. Aplicar inclusive em `a_devolver`. Eventos duplicados e aprovação atrasada do mesmo pagamento devem preservar o estado e os dados registrados. Uma aprovação tardia de outra cobrança histórica em contratação já encerrada por reembolso parcial vai para revisão operacional. Não reabre a contratação, não cria repasse e não aciona estorno automático.
- Se a contratação ainda estiver aberta, encerrar sem chamar `liberar` nem renovar `expira_em`, desde que não exista outra cobrança `criando` ou `pendente`. Com outra cobrança viva, preservar a contratação e a ocupação. Se ela terminar sem aprovação e houver uma parcial no histórico, encerrar com o motivo parcial e preservar o vencimento. Em `prepararCobranca`, devolver a cobrança em curso de forma idempotente e, na ausência dela, conferir todo o histórico parcial dentro da transação antes de criar outra cobrança ou reocupar. A nova tentativa recebe `estado_invalido` (409).
- **Task 34.** Para contratação já confirmada, preservar a ocupação permanente e reter só o repasse da cobrança de origem. O gancho `reter` trava a linha do repasse antes de decidir entre retenção e alerta. Incluir `reembolsada_parcialmente` no predicado `ESTADO_OU_RETIDO` na rejeição tardia e no reprocessamento.
- **Tasks 39 e 41.** O estorno automático exige GET recente com `approved/accredited` e a cobrança correspondente ainda em `a_devolver`. Consulta vazia ou falha adia a ação. Reembolso parcial sai da fila automática. Incluir as cobranças parciais em `admin-cli cobrancas`.
- **Tasks 51, 55 e 56.** A tela mostra que o pagamento está em revisão e acompanha a contratação sem botão de repetir quando `encerrada/reembolso_parcial`. Contratação confirmada continua confirmada. Manter HTML sem estilos novos.
- **Testes.** Cobrir primeira observação parcial, `expira_em` futuro e vencido, liberação no vencimento, preservação de segunda cobrança em curso e sua recusa sem reabrir a contratação, nenhuma nova cobrança (409), parcial em `a_devolver`, consulta vazia sem POST de estorno, eventos duplicados ou fora de ordem, preservação do horário confirmado, retenção sem envio e concorrência com rejeição do envio.

## Adendo — Vencimento do Pix (E5, E6 e E8)

O Mercado Pago conta o prazo mínimo de 30 minutos a partir da emissão. Na Task 26, após adquirir os locks e concluir as verificações, calcule o vencimento provisório pelo relógio do banco com `clock_timestamp()`, somando 30 minutos e 60 segundos de folga técnica. Use esse timestamp no POST após o COMMIT. A reserva pré-pagamento continua com 30 minutos e a margem da ocupação do Pix continua com cinco minutos.

O gateway devolve o vencimento ISO do MP na criação, nas consultas e na busca por referência. A Task 28 persiste o vencimento efetivo quando o Pix estiver pendente, calcula `prazo_em` com a margem e atualiza somente a ocupação temporária que ainda pertence à contratação e está vigente. Uma resposta inválida ou sem vencimento conserva o provisório e deixa a cobrança em consulta. A tela recebe o prazo efetivo.

Teste emissão atrasada, vencimento efetivo diferente do provisório, GET e busca por referência, valor inválido/ausente, ocupação perdida e ausência de renovação de ocupação permanente. No sandbox (Task 58), compare `date_of_expiration` com `date_created` da resposta, confirme o mínimo e verifique o timestamp mostrado. [Integração Pix do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/integration-configuration/integrate-pix) · [Campos da resposta no SDK](https://github.com/mercadopago/sdk-nodejs/blob/master/src/clients/payment/commonTypes.ts#L523-L538)

## Adendo — Limites de reserva e confirmação concorrente (E6 e E8)

- **Reserva e pagamento.** `reservar`, `prepararCobranca` e `aplicarPagamento` adquirem primeiro o lock do contratante. Na substituição, `reservar` adquire os locks do artista de destino e dos artistas das reservas substituídas em ordem crescente das chaves inteiras reais de `hashtext`, deduplicadas, antes de atualizar linhas ou gravar ocupações. Após os locks de artista vêm as linhas de contratação, cobrança e repasse. As chamadas ao provedor acontecem após o commit.
- Se uma recusa permite reabrir e já há outra contratação `reservada`, preservar a reserva atual e encerrar a que recebeu a recusa como `substituida`, liberando apenas essa ocupação. O índice UNIQUE parcial por contratante protege o limite de uma reserva. A preparação de uma nova cobrança revalida o limite de duas contratações `aguardando_pagamento` sob o lock e usa 429 `limite_de_reservas`. Repetir uma cobrança viva válida é idempotente.
- **Confirmação.** A primeira aprovação que confirma o show marca a cobrança com `confirmou_contratacao` na mesma transação. Um índice UNIQUE parcial limita a marca a uma cobrança por contratação. A marca permanece após devolução, contestação ou reembolso parcial. Para uma contratação confirmada, a visão consulta a cobrança que a confirmou e omite QR, desafio e estado de processamento. Para os outros estados, usa a cobrança mais recente. O POST de pagamento devolve 409 `estado_invalido` após confirmação ou encerramento, inclusive se outra cobrança estiver viva.
- Uma segunda cobrança já em andamento continua sob reconciliação, sem alterar a confirmação original nem sua ocupação permanente. Se também for creditada, segue para devolução e não gera outro repasse.
- **Regressões em PG real.** Cobrir recusa com outra reserva, concorrência de reservas e pagamentos no limite de duas cobranças, substituições cruzadas de artistas e aprovação histórica com outra cobrança viva. Conferir POST 409 sem chamada nova, visão ancorada na cobrança certa após devolução, efeito da segunda aprovação, apenas um repasse e ocupação permanente.

## Adendo — Repetição de reserva, revalidação e início do show (E6)

- **Tasks 25–27.** Buscar pelo par contratante e chave idempotente logo após validar sessão, papel e contrato HTTP. Se já existe, devolver o ID e o estado atuais com HTTP 200, antes de depender de perfil, artista, CEP ou agenda. Preservar a checagem transacional e a constraint composta.
- A consulta de CEP fica fora da transação. Após os locks do contratante e dos artistas, conferir no mesmo cliente PG o artista público/ativo, o perfil com documento e telefone e as condições vigentes, incluindo a região. Usar locks de leitura nas linhas que governam a decisão antes de reler. Recalcular cachê, duração, blocos e antecedência com os dados atuais. Erros já previstos mantêm seu contrato. Se uma condição inviabiliza o novo horário, preservar a reserva existente.
- **Tasks 26 e 28.** Para criar cobrança, renovar por recusa ou confirmar pela primeira vez, exigir que o início seja estritamente posterior ao relógio do banco após adquirir os locks. Após o início, um novo pagamento retorna 409 `horario_indisponivel` sem POST. Uma aprovação observada depois do início segue `a_devolver`, sem confirmar ou gerar repasse. Uma contratação já confirmada mantém sua ocupação. O preparo ainda reaproveita cobrança viva em curso.
- **Task 30.** Se a assinatura do webhook for inválida, registrar apenas o evento operacional, sem valor de `x-request-id` fornecido pelo chamador.
- **Task 31.** Testar replay após mudanças de perfil, condições e visibilidade; consulta de CEP que atravessa uma exclusão de UF e aumento de duração; igualdade com o início, espera de lock que atravessa o horário, aprovação após início e webhook inválido com marcador no cabeçalho.

## E6 — Contratação

Regras desta etapa (Spec §6.4, §6.5, §7, §8.4, §9, §10.4, §14.1):
- **Dinheiro:** comissão = `floor(cachê × 15 / 100)`, calculada sobre o **cachê inteiro** e retida **toda da parcela 1**; repasse = parcela 1 − comissão. A fonte única é `dinheiro.ts`. O banco confere tudo com CHECKs, inclusive `comissao_centavos = (cache_centavos::bigint * comissao_percentual) / 100`.
- **Ordem fixa de locks** conforme o adendo acima. A substituição pode adquirir locks de vários artistas, sempre na ordem das chaves efetivas.
- **Invariante:** `aguardando_pagamento` ⇔ existe cobrança viva (`criando`/`pendente`). Quando a última cobrança viva termina sem aprovação, a contratação volta a `reservada` (só cartão recusado e com o horário ainda livre, +30 min) ou é encerrada com `pagamento_cancelado`, e o horário é liberado.
- **Reserva vencida** continua `reservada`, sem ocupação válida. Ao clicar em "Pagar", `ocupar()` readquire os blocos se ainda estiverem livres (critério 8). O reconciliador (E8) só a encerra como `expirada` depois de `CARENCIA_RESERVA_VENCIDA_HORAS` (24 h).
- **MP fora da transação:** transação curta → chamada → transação curta. O webhook é só uma pista: o pagamento é reconsultado.

### Task 24: Schema, tipos e máquina de estados da cobrança

**Files:**
- Create: `backend/src/contratacao/prazos.ts`, `backend/src/contratacao/transicoes.ts`, `backend/src/contratacao/schema.ts`
- Modify: `backend/src/contratacao/tipos.ts`, `backend/test/contratacao-pg.test.ts`
- Test: `backend/test/contratacao-transicoes.test.ts`

A máquina de estados da cobrança (Spec §7.2 e §9.4) fica numa função pura. Decisões desta tarefa:
- `aprovado` numa cobrança `recusada` ou `cancelada` **tenta confirmar**, porque o MP é a verdade sobre o dinheiro (exemplo: criação incerta cancelada aqui e aprovada lá).
- Se o valor da cobrança difere da parcela 1 fotografada (forma trocada depois dela) ou se a contratação já está confirmada, o resultado é `a_devolver`.
- `devolvido`/`contestado` numa cobrança viva viram `devolvida` (nunca houve aprovação nem repasse). Numa `a_devolver`, viram `devolvida`, e o estorno automático não acontece mais.
- Um outro `mp_payment_id` para a mesma cobrança não muda nada (alerta operacional).

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contratacao-transicoes.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { cobrancaViva, planejar, type Plano, type SituacaoAtual } from '../src/contratacao/transicoes.js';
import type { EstadoCobranca, EstadoContratacao } from '../src/contratacao/tipos.js';

const situacao = (contratacao: EstadoContratacao, cobranca: EstadoCobranca, valorCentavos = 50_000): SituacaoAtual => ({
  contratacao: { estado: contratacao, parcela1Centavos: 50_000 },
  cobranca: { estado: cobranca, valorCentavos, mpPaymentId: 10 },
});
const nada: Plano = { acao: 'nada' };

test('aprovado: aprova a cobrança viva da contratação aguardando', () => {
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'criando'), 'aprovado', 10), { acao: 'aprovar' });
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente'), 'aprovado', null), { acao: 'aprovar' });
});

test('aprovado: já confirmada ou valor que não confere → a_devolver (nunca duas confirmações)', () => {
  assert.deepEqual(planejar(situacao('confirmada', 'pendente'), 'aprovado', 10), { acao: 'finalizar', estado: 'a_devolver' });
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente', 100_000), 'aprovado', 10), { acao: 'finalizar', estado: 'a_devolver' });
});

test('aprovado depois de recusada/cancelada aqui: o MP manda (tenta confirmar)', () => {
  assert.deepEqual(planejar(situacao('reservada', 'recusada'), 'aprovado', 10), { acao: 'aprovar' });
  assert.deepEqual(planejar(situacao('encerrada', 'cancelada'), 'aprovado', 10), { acao: 'aprovar' });
});

test('repetido ou fora de ordem não muda nada', () => {
  assert.deepEqual(planejar(situacao('confirmada', 'aprovada'), 'aprovado', 10), nada);
  assert.deepEqual(planejar(situacao('confirmada', 'aprovada'), 'recusado', 10), nada);
  assert.deepEqual(planejar(situacao('confirmada', 'aprovada'), 'pendente', 10), nada);
  assert.deepEqual(planejar(situacao('reservada', 'recusada'), 'cancelado', 10), nada);
  assert.deepEqual(planejar(situacao('encerrada', 'devolvida'), 'devolvido', 10), nada);
  assert.deepEqual(planejar(situacao('confirmada', 'contestada'), 'devolvido', 10), nada);
});

test('pendente, recusado e cancelado só valem para cobrança viva', () => {
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'criando'), 'pendente', 10), { acao: 'pendente' });
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente'), 'recusado', 10), { acao: 'finalizar', estado: 'recusada' });
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente'), 'cancelado', 10), { acao: 'finalizar', estado: 'cancelada' });
});

test('devolvido/contestado: aprovada retém o repasse; a_devolver vira devolvida sem reter; viva vira devolvida', () => {
  assert.deepEqual(planejar(situacao('confirmada', 'aprovada'), 'devolvido', 10), { acao: 'estornar', estado: 'devolvida', reter: true });
  assert.deepEqual(planejar(situacao('confirmada', 'aprovada'), 'contestado', 10), { acao: 'estornar', estado: 'contestada', reter: true });
  assert.deepEqual(planejar(situacao('confirmada', 'a_devolver'), 'devolvido', 10), { acao: 'estornar', estado: 'devolvida', reter: false });
  assert.deepEqual(planejar(situacao('confirmada', 'a_devolver'), 'contestado', 10), { acao: 'estornar', estado: 'devolvida', reter: false });
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente'), 'devolvido', 10), { acao: 'finalizar', estado: 'devolvida' });
});

test('outro id do MP para a mesma cobrança não é aplicado', () => {
  assert.deepEqual(planejar(situacao('aguardando_pagamento', 'pendente'), 'aprovado', 11), { acao: 'outro_pagamento' });
});

test('cobrancaViva', () => {
  assert.deepEqual((['criando', 'pendente', 'aprovada', 'recusada'] as const).map(cobrancaViva), [true, true, false, false]);
});
```

Em `backend/test/contratacao-pg.test.ts`:

1. Acrescente aos imports:

```ts
import { criarTabelasDaContratacao } from '../src/contratacao/schema.js';
import { emTransacao } from '../src/transacao.js';
```

2. `novoUsuario` passa a aceitar o nome. Substitua a função inteira por:

```ts
  const novoUsuario = async (papel: 'artista' | 'contratante', nome = 'Contratação Teste') => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ($3, $1, 'x', $2) RETURNING id`,
      [`contratacao-${randomUUID()}@teste.example`, papel, nome],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT do usuário não devolveu linha.');
    criados.push(id);
    return id;
  };
```

3. Substitua a linha `const codigoDoErro = ...` por:

```ts
  const codigoDoErro = (codigo: string) => (erro: { code?: string }) => erro.code === codigo;
  /** Registro financeiro não tem cascata: cobranças e contratações dos usuários de teste saem antes deles. */
  const limparContratacoes = async () => {
    const existe = (await pool.query<{ t: string | null }>(`SELECT to_regclass('primeshow.cobrancas')::text AS t`)).rows[0]?.t;
    if (!existe) return;
    await pool.query(`DELETE FROM primeshow.cobrancas WHERE contratacao_id IN (
      SELECT id FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[]))`, [criados]);
    await pool.query('DELETE FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[])', [criados]);
  };
  /** INSERT cru (colunas fixas deste teste) para provar os CHECKs: o store nunca grava valores fora de dinheiro.ts. */
  const inserirLinha = (tabela: 'contratacoes' | 'cobrancas', linha: Record<string, unknown>) => {
    const colunas = Object.keys(linha);
    const marcadores = colunas.map((_, i) => '$' + (i + 1));
    return pool.query<{ id: string }>(
      'INSERT INTO primeshow.' + tabela + ' (' + colunas.join(', ') + ') VALUES (' + marcadores.join(', ') + ') RETURNING id', Object.values(linha));
  };
  const inserirContratacao = async (contratanteId: string, artistaId: string, campos: Record<string, unknown> = {}) => {
    const { rows } = await inserirLinha('contratacoes', {
      id: randomUUID(), contratante_id: contratanteId, artista_id: artistaId, chave_idempotencia: randomUUID(),
      data: '2027-03-10', hora_inicio: 20, inicio_em: '2027-03-10T23:00:00Z', duracao_horas: 2, cache_centavos: 100_000,
      cep: '01001000', logradouro: 'Praça da Sé', numero: '1', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', cep_confirmado: true,
      estado: 'reservada', reservada_ate: new Date(), ...campos,
    });
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT da contratação não devolveu linha.');
    return id;
  };
  const inserirCobranca = (contratacaoId: string, campos: Record<string, unknown> = {}) => inserirLinha('cobrancas', {
    id: randomUUID(), contratacao_id: contratacaoId, metodo: 'pix', valor_centavos: 100_000, estado: 'criando',
    pix_expira_em: new Date(), prazo_em: new Date(), ...campos,
  });
  const valores = (forma: 'total' | 'metade', parcela1: number, restante: number, percentual: number, comissao: number, repasse: number) => ({
    forma, valor_parcela1_centavos: parcela1, valor_restante_centavos: restante, comissao_percentual: percentual,
    comissao_centavos: comissao, repasse_centavos: repasse, estado: 'aguardando_pagamento',
  });
```

4. Substitua o comentário `// E6/E7 acrescentam subtestes aqui, antes do finally.` por:

```ts
    await t.test('E6 schema: criação idempotente e segura em paralelo', async () => {
      await Promise.all([1, 2, 3].map(() => emTransacao(pool, criarTabelasDaContratacao)));
    });

    await t.test('E6 schema: CHECKs de dinheiro — comissão = floor(cachê × percentual / 100), retida toda da parcela 1', async () => {
      const contratante = await novoUsuario('contratante');
      const artista = await novoUsuario('artista');
      // Exemplos da Spec §9.1 e o cachê máximo (o produto em bigint não estoura).
      await inserirContratacao(contratante, artista, valores('total', 100_000, 0, 15, 15_000, 85_000));
      await inserirContratacao(contratante, artista, valores('metade', 50_000, 50_000, 15, 15_000, 35_000));
      await inserirContratacao(contratante, artista, { cache_centavos: 5001, ...valores('metade', 2501, 2500, 15, 750, 1751) });
      await inserirContratacao(contratante, artista, { cache_centavos: 1_000_000_000, ...valores('metade', 500_000_000, 500_000_000, 15, 150_000_000, 350_000_000) });
      const recusados: Array<[string, Record<string, unknown>]> = [
        ['comissão diferente de floor(15% do cachê)', valores('total', 100_000, 0, 15, 14_999, 85_001)],
        ['comissão calculada sobre a parcela, não sobre o cachê', valores('metade', 50_000, 50_000, 15, 7_500, 42_500)],
        ['parcela 1 diferente de ceil(cachê/2)', { cache_centavos: 5001, ...valores('metade', 2500, 2501, 15, 750, 1750) }],
        ['forma total com parcela menor que o cachê', valores('total', 90_000, 10_000, 15, 15_000, 75_000)],
        ['repasse zero', valores('total', 100_000, 0, 100, 100_000, 0)],
        ['valores incompletos', { ...valores('total', 100_000, 0, 15, 15_000, 85_000), repasse_centavos: null }],
        ['aguardando sem fotografia dos valores', { estado: 'aguardando_pagamento' }],
        ['confirmada sem confirmada_em', { ...valores('total', 100_000, 0, 15, 15_000, 85_000), estado: 'confirmada' }],
        ['encerrada sem motivo', { estado: 'encerrada' }],
        ['motivo sem estar encerrada', { motivo_encerramento: 'abandonada' }],
        ['hora 05 (fora da janela)', { hora_inicio: 5 }],
        ['CEP sem 8 dígitos', { cep: '0100100' }],
        ['UF minúscula', { uf: 'sp' }],
        ['cachê abaixo do mínimo', { cache_centavos: 4999 }],
      ];
      for (const [caso, campos] of recusados) {
        await assert.rejects(inserirContratacao(contratante, artista, campos), codigoDoErro('23514'), caso);
      }
      await assert.rejects(inserirContratacao(contratante, contratante), codigoDoErro('23514'), 'contratar a si mesmo');
    });

    await t.test('E6 schema: uma cobrança viva e uma aprovada por contratação; id do MP único', async () => {
      const contratante = await novoUsuario('contratante');
      const artista = await novoUsuario('artista');
      const id = await inserirContratacao(contratante, artista, valores('total', 100_000, 0, 15, 15_000, 85_000));
      const primeira = randomUUID();
      await inserirCobranca(id, { id: primeira, mp_payment_id: 1 + Math.floor(Math.random() * 1e12) });
      await assert.rejects(inserirCobranca(id, { estado: 'pendente', metodo: 'cartao', pix_expira_em: null, limite_em: new Date() }),
        codigoDoErro('23505'), 'segunda cobrança viva');
      await pool.query(`UPDATE primeshow.cobrancas SET estado = 'aprovada' WHERE id = $1`, [primeira]);
      await assert.rejects(inserirCobranca(id, { estado: 'aprovada' }), codigoDoErro('23505'), 'segunda aprovada');
      await assert.rejects(inserirCobranca(id, { estado: 'contestada' }), codigoDoErro('23505'), 'aprovada + contestada');
      await inserirCobranca(id, { estado: 'a_devolver' });
      const mpDaPrimeira = (await pool.query<{ mp: string }>('SELECT mp_payment_id::text AS mp FROM primeshow.cobrancas WHERE id = $1', [primeira])).rows[0]?.mp;
      await assert.rejects(inserirCobranca(id, { estado: 'recusada', mp_payment_id: mpDaPrimeira }), codigoDoErro('23505'), 'mp_payment_id repetido');
      await assert.rejects(inserirCobranca(id, { estado: 'recusada', pix_expira_em: null }), codigoDoErro('23514'), 'Pix sem vencimento');
      await assert.rejects(inserirCobranca(id, { estado: 'recusada', metodo: 'cartao', pix_expira_em: null }), codigoDoErro('23514'), 'cartão sem teto');
      await assert.rejects(inserirCobranca(id, { estado: 'recusada', valor_centavos: 0 }), codigoDoErro('23514'), 'valor zero');
    });
    // E6 (Tasks 26 e 31) e E7 acrescentam subtestes aqui, antes do finally.
```

5. No `finally`, antes do `DELETE FROM primeshow.usuarios`, acrescente `await limparContratacoes();`.

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-transicoes.test.ts test/contratacao-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`transicoes.js`, `schema.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/prazos.ts
/**
 * Prazos da contratação (Spec §8.3). Os instantes são sempre calculados no SQL com now() (relógio do banco);
 * o store e o fake usam estes números, e o fake os aplica ao relógio injetado.
 */
export const RESERVA_MINUTOS = 30;
/** date_of_expiration do Pix: o mínimo aceito pelo MP [F]. */
export const PIX_MINUTOS = 30;
/** O horário fica preso até o vencimento do Pix + esta margem (pagamento no último segundo). */
export const MARGEM_PIX_MINUTOS = 5;
/** Cartão pendente (3DS ou análise): ocupação de max(reservada_ate, agora + 15 min), renovada pelo reconciliador. */
export const CARTAO_MINUTOS = 15;
/** Teto absoluto do cartão em análise (in_process). */
export const TETO_ANALISE_HORAS = 72;
/** Reserva vencida continua `reservada` (sem ocupação) por este tempo, para "Pagar" readquirir o horário (critério 8). */
export const CARENCIA_RESERVA_VENCIDA_HORAS = 24;
/** No máximo estas contratações aguardando pagamento por contratante (Spec §8.4). */
export const MAXIMO_AGUARDANDO_PAGAMENTO = 2;
/** Encerradas há mais que isto saem da lista do contratante. */
export const DIAS_ENCERRADAS_NA_LISTA = 30;
```

Em `backend/src/contratacao/tipos.ts`, acrescente aos imports:

```ts
import type { Papel } from '../auth/tipos.js';
import type { PagamentoMp } from '../mercadopago/tipos.js';
import type { DocumentoCifrado } from '../perfil/tipos.js';
import type { Divisao, Forma } from './dinheiro.js';
import type { ClassePagamento } from './status-mp.js';
```

e, ao fim do arquivo, os tipos de toda a E6 (as Tasks 25–30 só os implementam):

```ts
// ---------------------------------------------------------------------------
// Contratações e cobranças (E6; Spec §6.4, §6.5, §7.1, §7.2)
// ---------------------------------------------------------------------------

export type EstadoContratacao = 'reservada' | 'aguardando_pagamento' | 'confirmada' | 'encerrada';
export type MotivoEncerramento = 'abandonada' | 'expirada' | 'substituida' | 'pagamento_cancelado';
export type EstadoCobranca = 'criando' | 'pendente' | 'aprovada' | 'recusada' | 'cancelada' | 'a_devolver' | 'devolvida' | 'contestada';
export type MetodoPagamento = 'pix' | 'cartao';

/** Endereço do evento como gravado. `uf` é a da consulta de CEP quando a consulta respondeu (Spec §13). */
export interface EventoDaContratacao {
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; uf: string;
  codigoIbge: string | null; cepConfirmado: boolean; observacoes: string | null;
}
/** Fotografia dos valores (dinheiro.ts), gravada com a 1ª cobrança; os CHECKs do banco conferem as somas e a comissão. */
export interface ValoresDaContratacao extends Divisao { forma: Forma }

export interface Contratacao {
  id: string; contratanteId: string; artistaId: string; artistaNome: string;
  data: string; horaInicio: number; inicioEm: Date; duracaoHoras: number; cacheCentavos: number;
  valores: ValoresDaContratacao | null;
  evento: EventoDaContratacao;
  estado: EstadoContratacao; motivoEncerramento: MotivoEncerramento | null;
  reservadaAte: Date; criadaEm: Date; confirmadaEm: Date | null;
  contratante: { nome: string; email: string; telefone: string | null };
}

export interface Cobranca {
  id: string; contratacaoId: string; metodo: MetodoPagamento; valorCentavos: number; estado: EstadoCobranca;
  mpPaymentId: number | null; mpStatus: string | null; mpStatusDetail: string | null;
  pixExpiraEm: Date | null; pix: { qrCode: string; qrCodeBase64: string } | null; desafio: { url: string; creq: string } | null;
  /** Até quando o horário fica preso por esta cobrança. */
  prazoEm: Date | null;
  /** Teto absoluto (72 h) do cartão. */
  limiteEm: Date | null;
  criadaEm: Date;
}

/** Dados do contratante para o `payer` do MP e o antifraude (Spec §12). O documento só é decifrado no serviço. */
export interface DadosDoContratante {
  nome: string; email: string; criadoEm: Date; telefone: string | null; documento: DocumentoCifrado | null;
  confirmadas: number; ultimaConfirmacao: Date | null;
}

export interface PedidoDeReserva {
  contratanteId: string; artistaId: string; chaveIdempotencia: string;
  data: string; horaInicio: number; horas: number[]; inicioEm: Date; duracaoHoras: number;
  cacheCentavos: number; antecedenciaHoras: number; evento: EventoDaContratacao;
}
export type ResultadoReserva =
  | { ok: true; id: string; estado: EstadoContratacao; nova: boolean }
  | { ok: false; motivo: 'horario_indisponivel' | 'antecedencia' | 'limite_de_reservas' };

export interface PedidoDeCobranca { contratacaoId: string; contratanteId: string; metodo: MetodoPagamento; valores: ValoresDaContratacao }
export type ResultadoPreparo =
  | { ok: true; nova: boolean; cobranca: Cobranca }
  | { ok: false; motivo: 'nao_encontrada' | 'estado_invalido' | 'horario_indisponivel' };

/** Status do MP já consultado, a aplicar numa cobrança (Spec §9.4). */
export interface AtualizacaoDaCobranca {
  cobrancaId: string;
  classe: Exclude<ClassePagamento, 'desconhecido'>;
  mpPaymentId: number | null; mpStatus: string | null; mpStatusDetail: string | null;
  pix: { qrCode: string; qrCodeBase64: string } | null;
  desafio: { url: string; creq: string } | null;
}
/**
 * Novo estado da cobrança, ou: confirmada = aprovada E contratação confirmada; outro_pagamento = a cobrança já tem
 * OUTRO id do MP (nada muda; alerta operacional); sem_efeito = transição inválida (repetida ou fora de ordem).
 */
export type EfeitoDoPagamento = 'confirmada' | 'a_devolver' | 'pendente' | 'recusada' | 'cancelada' | 'devolvida' | 'contestada' | 'outro_pagamento' | 'sem_efeito';
export type Retencao = 'retido' | 'ja_enviado' | 'inexistente';
export interface ResultadoAplicacao {
  efeito: EfeitoDoPagamento; contratacaoId: string;
  /** Repasse criado na confirmação (E7). */
  repasse: { id: string; pronto: boolean } | null;
  /** Resultado da retenção do repasse quando a cobrança aprovada foi devolvida ou contestada. */
  retencao: Retencao | null;
}

/**
 * Ligação com o módulo de repasse, chamada DENTRO da transação da confirmação ou do estorno (o repasse nasce
 * junto com a confirmação ou não nasce). Implementada na E7; até lá, criar devolve null e reter 'inexistente'.
 */
export interface GanchosDoRepasse<Cliente> {
  criar(cliente: Cliente, dados: { cobrancaId: string; artistaId: string; valorCentavos: number }): Promise<{ id: string; pronto: boolean } | null>;
  reter(cliente: Cliente, cobrancaId: string): Promise<Retencao>;
}

export interface ContratacaoStore {
  initialize(): Promise<void>;
  dadosDoContratante(contratanteId: string): Promise<DadosDoContratante | null>;
  /** Uma transação (Spec §8.4): idempotência, antecedência pelo relógio do banco, limite, substituição e ocupação. */
  reservar(pedido: PedidoDeReserva): Promise<ResultadoReserva>;
  /** Só a própria e só em `reservada`; libera a ocupação. false = nada mudou. */
  abandonar(contratanteId: string, contratacaoId: string): Promise<boolean>;
  /** Transação 1 do pagamento (Spec §9.3): devolve a cobrança viva se houver; senão cria `criando` e reocupa. */
  prepararCobranca(pedido: PedidoDeCobranca): Promise<ResultadoPreparo>;
  /** Único ponto que aplica um status do MP (Spec §9.4). null = cobrança desconhecida. */
  aplicarPagamento(atualizacao: AtualizacaoDaCobranca): Promise<ResultadoAplicacao | null>;
  buscar(contratacaoId: string): Promise<Contratacao | null>;
  ultimaCobranca(contratacaoId: string): Promise<Cobranca | null>;
  /** Todas, menos as encerradas há mais de 30 dias; com a última cobrança; por início. */
  listarDoContratante(contratanteId: string): Promise<Array<{ contratacao: Contratacao; cobranca: Cobranca | null }>>;
  /** Só confirmadas, por início. */
  listarDoArtista(artistaId: string): Promise<Contratacao[]>;
}

// --- Serviço (reserva e consultas) ---

export interface EntradaReserva {
  slug: string; data: string; inicio: string; chaveIdempotencia: string;
  evento: { cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; uf: string; observacoes: string | null };
}
export type FalhaReserva = 'perfil_incompleto' | 'artista_nao_encontrado' | 'horario_indisponivel' | 'antecedencia'
  | 'regiao_nao_atendida' | 'endereco_inconsistente' | 'limite_de_reservas';

/** O que a tela de pagamento e o detalhe mostram (Spec §9.3 e §11, "o que o usuário vê"). */
export interface VisaoDoPagamento {
  estado: EstadoContratacao | 'processando';
  pix?: { qrCode: string; qrCodeBase64: string; expiraEm: string };
  desafio3ds?: { url: string; creq: string };
  analise?: true;
  recusa?: { codigo: string; mensagem: string };
  devolucao?: true;
}
export type EventoVisivel = Omit<EventoDaContratacao, 'codigoIbge' | 'cepConfirmado'>;
export interface ContratacaoDoContratante {
  id: string; estado: EstadoContratacao; artista: { nome: string };
  data: string; inicio: string; fim: string; duracaoHoras: number; evento: EventoVisivel;
  cacheCentavos: number; valores: { forma: Forma; parcela1Centavos: number; restanteCentavos: number } | null;
  pagamento: VisaoDoPagamento;
}
/** Só de contratação confirmada (Spec §14.1). */
export interface ContratacaoDoArtista {
  id: string; estado: 'confirmada';
  data: string; inicio: string; fim: string; duracaoHoras: number; evento: EventoVisivel;
  contratante: { nome: string; email: string; telefone: string | null };
  valores: { forma: Forma; cacheCentavos: number; parcelaPagaCentavos: number; restanteCentavos: number; repasseCentavos: number };
}
export interface ItemDoContratante {
  id: string; estado: EstadoContratacao | 'processando'; artista: { nome: string };
  data: string; inicio: string; fim: string; analise: boolean; devolucao: boolean;
}
export interface ItemDoArtista { id: string; estado: 'confirmada'; contratante: { nome: string }; data: string; inicio: string; fim: string; cidade: string; uf: string }

export interface UsuarioDaContratacao { id: string; papel: Papel }
export interface ContratacaoServico {
  reservar(contratanteId: string, entrada: EntradaReserva):
    Promise<{ ok: true; id: string; estado: EstadoContratacao; nova: boolean } | { ok: false; motivo: FalhaReserva }>;
  abandonar(contratanteId: string, contratacaoId: string): Promise<void>;
  /** null = não existe, não é dele ou (artista) não está confirmada. */
  ver(usuario: UsuarioDaContratacao, contratacaoId: string): Promise<ContratacaoDoContratante | ContratacaoDoArtista | null>;
  listar(usuario: UsuarioDaContratacao): Promise<ItemDoContratante[] | ItemDoArtista[]>;
}

// --- Serviço de pagamento (Spec §9.3, §9.4, §10.4) ---

export type EntradaPagamento =
  | { forma: Forma; metodo: 'pix'; deviceId: string | null }
  | { forma: Forma; metodo: 'cartao'; token: string; paymentMethodId: string; issuerId: string | null; deviceId: string | null };
export type FalhaPagamento = 'nao_encontrada' | 'estado_invalido' | 'horario_indisponivel' | 'perfil_incompleto';

export interface PagamentoServico {
  pagar(contratanteId: string, contratacaoId: string, entrada: EntradaPagamento, contexto: { ip: string | null }):
    Promise<{ ok: true; pagamento: VisaoDoPagamento } | { ok: false; motivo: FalhaPagamento }>;
  /** Webhook e reconciliador: reconsulta o pagamento no MP e aplica. 'desconhecido' = não é de uma cobrança nossa. */
  processarNotificacao(mpPaymentId: number): Promise<'aplicado' | 'desconhecido'>;
  /** Único caminho de um PagamentoMp até o store (resposta síncrona, webhook, reconciliador). */
  aplicarDoMp(pagamento: PagamentoMp): Promise<ResultadoAplicacao | null>;
}
```

```ts
// backend/src/contratacao/transicoes.ts
import type { ClassePagamento } from './status-mp.js';
import type { EstadoCobranca, EstadoContratacao } from './tipos.js';

/**
 * Máquina de estados da cobrança (Spec §7.2 e §9.4) num só lugar, pura. O store SQL e o store falso só executam o plano.
 * - aprovar: tentar tornar a ocupação permanente; conseguiu → cobrança aprovada e contratação confirmada; senão → a_devolver.
 * - finalizar: a cobrança vai para `estado` (sem aprovação). Se a contratação estava aguardando e não sobrou cobrança viva,
 *   ela volta a `reservada` (só recusa, +30 min) ou é encerrada com o horário liberado.
 * - estornar: cobrança aprovada/a_devolver devolvida ou contestada; `reter` = segurar o repasse ainda não enviado.
 */
export type Plano =
  | { acao: 'aprovar' }
  | { acao: 'finalizar'; estado: 'a_devolver' | 'recusada' | 'cancelada' | 'devolvida' }
  | { acao: 'pendente' }
  | { acao: 'estornar'; estado: 'devolvida' | 'contestada'; reter: boolean }
  | { acao: 'outro_pagamento' }
  | { acao: 'nada' };

export interface SituacaoAtual {
  contratacao: { estado: EstadoContratacao; parcela1Centavos: number | null };
  cobranca: { estado: EstadoCobranca; valorCentavos: number; mpPaymentId: number | null };
}

const VIVAS: readonly EstadoCobranca[] = ['criando', 'pendente'];
export const cobrancaViva = (estado: EstadoCobranca) => VIVAS.includes(estado);

export function planejar({ contratacao, cobranca }: SituacaoAtual, classe: Exclude<ClassePagamento, 'desconhecido'>, mpPaymentId: number | null): Plano {
  if (cobranca.mpPaymentId !== null && mpPaymentId !== null && cobranca.mpPaymentId !== mpPaymentId) return { acao: 'outro_pagamento' };
  const viva = cobrancaViva(cobranca.estado);
  switch (classe) {
    case 'aprovado': {
      // Recusada/cancelada também: o MP é a verdade sobre o dinheiro (ex.: criação incerta cancelada aqui e aprovada lá).
      if (!viva && cobranca.estado !== 'recusada' && cobranca.estado !== 'cancelada') return { acao: 'nada' };
      const jaConfirmada = contratacao.estado === 'confirmada';
      const valorConfere = contratacao.parcela1Centavos === cobranca.valorCentavos; // forma trocada depois desta cobrança
      return jaConfirmada || !valorConfere ? { acao: 'finalizar', estado: 'a_devolver' } : { acao: 'aprovar' };
    }
    case 'pendente': return viva ? { acao: 'pendente' } : { acao: 'nada' };
    case 'recusado': return viva ? { acao: 'finalizar', estado: 'recusada' } : { acao: 'nada' };
    case 'cancelado': return viva ? { acao: 'finalizar', estado: 'cancelada' } : { acao: 'nada' };
    case 'devolvido':
    case 'contestado':
      // Nunca aprovada aqui: o dinheiro voltou ao pagador; sem repasse, nada a reter.
      if (viva) return { acao: 'finalizar', estado: 'devolvida' };
      if (cobranca.estado === 'aprovada') return { acao: 'estornar', estado: classe === 'devolvido' ? 'devolvida' : 'contestada', reter: true };
      // a_devolver contestada: o pagador já recebeu de volta; o estorno automático não deve mais acontecer.
      if (cobranca.estado === 'a_devolver') return { acao: 'estornar', estado: 'devolvida', reter: false };
      return { acao: 'nada' };
  }
}
```

```ts
// backend/src/contratacao/schema.ts
import type pg from 'pg';
import { CONTRATACAO_SCHEMA_LOCK } from './store-condicoes.js';

/**
 * Tabelas de contratações e cobranças (Spec §6.4 e §6.5). Registro financeiro: as FKs para usuarios NÃO têm cascata.
 * Os CHECKs são a última linha de defesa da regra de dinheiro (dinheiro.ts): comissão = floor(cachê × percentual / 100),
 * calculada sobre o cachê inteiro e retida toda da parcela 1; parcela 1 = cachê (total) ou ceil(cachê / 2) (metade).
 * O produto usa bigint: cachê máximo (1e9) × 100 não cabe em integer.
 */
const SQL_CONTRATACOES = `CREATE TABLE IF NOT EXISTS primeshow.contratacoes (
  id uuid PRIMARY KEY,
  contratante_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  chave_idempotencia uuid NOT NULL,
  data date NOT NULL,
  hora_inicio smallint NOT NULL CHECK (hora_inicio BETWEEN 0 AND 23 AND hora_inicio <> 5),
  inicio_em timestamptz NOT NULL,
  duracao_horas smallint NOT NULL CHECK (duracao_horas BETWEEN 1 AND 12),
  cache_centavos integer NOT NULL CHECK (cache_centavos BETWEEN 5000 AND 1000000000),
  forma text CHECK (forma IN ('total', 'metade')),
  valor_parcela1_centavos integer,
  valor_restante_centavos integer,
  comissao_percentual smallint CHECK (comissao_percentual BETWEEN 0 AND 100),
  comissao_centavos integer,
  repasse_centavos integer,
  cep text NOT NULL CHECK (cep ~ '^[0-9]{8}$'),
  logradouro text NOT NULL CHECK (char_length(logradouro) BETWEEN 1 AND 120),
  numero text NOT NULL CHECK (char_length(numero) BETWEEN 1 AND 20),
  complemento text CHECK (complemento IS NULL OR char_length(complemento) BETWEEN 1 AND 80),
  bairro text NOT NULL CHECK (char_length(bairro) BETWEEN 1 AND 80),
  cidade text NOT NULL CHECK (char_length(cidade) BETWEEN 1 AND 80),
  uf text NOT NULL CHECK (uf ~ '^[A-Z]{2}$'),
  codigo_ibge text CHECK (codigo_ibge IS NULL OR codigo_ibge ~ '^[0-9]{7}$'),
  cep_confirmado boolean NOT NULL,
  observacoes text CHECK (observacoes IS NULL OR char_length(observacoes) BETWEEN 1 AND 1000),
  estado text NOT NULL CHECK (estado IN ('reservada', 'aguardando_pagamento', 'confirmada', 'encerrada')),
  motivo_encerramento text CHECK (motivo_encerramento IN ('abandonada', 'expirada', 'substituida', 'pagamento_cancelado')),
  reservada_ate timestamptz NOT NULL,
  criada_em timestamptz NOT NULL DEFAULT now(),
  confirmada_em timestamptz,
  CONSTRAINT contratacoes_idempotencia UNIQUE (contratante_id, chave_idempotencia),
  CONSTRAINT contratacoes_partes CHECK (contratante_id <> artista_id),
  CONSTRAINT contratacoes_motivo CHECK ((estado = 'encerrada') = (motivo_encerramento IS NOT NULL)),
  CONSTRAINT contratacoes_valores_completos CHECK (
    num_nonnulls(forma, valor_parcela1_centavos, valor_restante_centavos, comissao_percentual, comissao_centavos, repasse_centavos) IN (0, 6)),
  CONSTRAINT contratacoes_parcela1 CHECK (forma IS NULL OR valor_parcela1_centavos =
    CASE forma WHEN 'total' THEN cache_centavos ELSE (cache_centavos + 1) / 2 END),
  CONSTRAINT contratacoes_soma CHECK (forma IS NULL OR valor_parcela1_centavos + valor_restante_centavos = cache_centavos),
  CONSTRAINT contratacoes_comissao CHECK (forma IS NULL OR comissao_centavos = (cache_centavos::bigint * comissao_percentual) / 100),
  CONSTRAINT contratacoes_repasse CHECK (forma IS NULL OR (comissao_centavos + repasse_centavos = valor_parcela1_centavos AND repasse_centavos > 0)),
  CONSTRAINT contratacoes_aguardando CHECK (estado <> 'aguardando_pagamento' OR forma IS NOT NULL),
  CONSTRAINT contratacoes_confirmada CHECK (estado <> 'confirmada' OR (forma IS NOT NULL AND confirmada_em IS NOT NULL))
)`;

const SQL_COBRANCAS = `CREATE TABLE IF NOT EXISTS primeshow.cobrancas (
  id uuid PRIMARY KEY,
  contratacao_id uuid NOT NULL REFERENCES primeshow.contratacoes (id),
  parcela smallint NOT NULL DEFAULT 1 CHECK (parcela = 1),
  metodo text NOT NULL CHECK (metodo IN ('pix', 'cartao')),
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  estado text NOT NULL CHECK (estado IN ('criando', 'pendente', 'aprovada', 'recusada', 'cancelada', 'a_devolver', 'devolvida', 'contestada')),
  mp_payment_id bigint UNIQUE,
  mp_status text,
  mp_status_detail text,
  pix_qr_code text,
  pix_qr_code_base64 text,
  pix_expira_em timestamptz,
  desafio_url text,
  desafio_creq text,
  prazo_em timestamptz,
  limite_em timestamptz,
  tentativas_envio smallint NOT NULL DEFAULT 0,
  proxima_acao_em timestamptz,
  criada_em timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cobrancas_pix CHECK ((metodo = 'pix') = (pix_expira_em IS NOT NULL)),
  CONSTRAINT cobrancas_cartao CHECK ((metodo = 'cartao') = (limite_em IS NOT NULL)),
  CONSTRAINT cobrancas_viva_tem_prazo CHECK (estado NOT IN ('criando', 'pendente') OR prazo_em IS NOT NULL)
)`;

const INDICES = [
  'CREATE INDEX IF NOT EXISTS contratacoes_contratante ON primeshow.contratacoes (contratante_id, criada_em DESC)',
  'CREATE INDEX IF NOT EXISTS contratacoes_artista ON primeshow.contratacoes (artista_id, estado, inicio_em)',
  `CREATE INDEX IF NOT EXISTS contratacoes_reservadas ON primeshow.contratacoes (reservada_ate) WHERE estado = 'reservada'`,
  'CREATE INDEX IF NOT EXISTS cobrancas_contratacao ON primeshow.cobrancas (contratacao_id, criada_em DESC)',
  'CREATE INDEX IF NOT EXISTS cobrancas_fila ON primeshow.cobrancas (estado, proxima_acao_em)',
  // Invariantes: uma cobrança viva por contratação (duplo clique) e uma aprovada por parcela (webhooks repetidos).
  `CREATE UNIQUE INDEX IF NOT EXISTS cobrancas_uma_viva ON primeshow.cobrancas (contratacao_id) WHERE estado IN ('criando', 'pendente')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS cobrancas_uma_aprovada ON primeshow.cobrancas (contratacao_id, parcela) WHERE estado IN ('aprovada', 'contestada')`,
];

/** Cria as tabelas dentro da transação do chamador, serializado com as condições pelo mesmo lock de schema. */
export async function criarTabelasDaContratacao(cliente: pg.ClientBase) {
  await cliente.query('SELECT pg_advisory_xact_lock($1::bigint)', [CONTRATACAO_SCHEMA_LOCK]);
  await cliente.query(SQL_CONTRATACOES);
  await cliente.query(SQL_COBRANCAS);
  for (const indice of INDICES) await cliente.query(indice);
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-transicoes.test.ts && npm run typecheck`
Expected: PASS (8 testes); typecheck sem erros.

Run (PG real): `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/contratacao-pg.test.ts`
Expected: PASS, incluindo os 3 subtestes "E6 schema". Os 14 casos recusados devolvem `23514`, e as cobranças duplicadas devolvem `23505`.

### Task 25: Contrato do store e store falso

**Files:**
- Create: `backend/test/contrato-store-contratacao.ts`, `backend/test/contratacao-store-falso.test.ts`
- Modify: `backend/test/fakes-contratacao.ts`

O contrato é a especificação executável do `ContratacaoStore`. O fake o cumpre aqui; o SQL, na Task 26. Os serviços (Tasks 27–28) são testados com o fake, e o contrato garante que ele não diverge do banco.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contrato-store-contratacao.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { blocosDoShow } from '../src/agenda/janela.js';
import { dividir, type Forma } from '../src/contratacao/dinheiro.js';
import type { ClassePagamento } from '../src/contratacao/status-mp.js';
import type {
  AtualizacaoDaCobranca, Cobranca, ContratacaoStore, EventoDaContratacao, GanchosDoRepasse, MetodoPagamento, PedidoDeReserva,
} from '../src/contratacao/tipos.js';

/**
 * Contrato do ContratacaoStore (Spec §7, §8.4, §9.3, §9.4). Roda contra o store falso (sempre) e contra o SQL
 * (com CONTRATACAO_TEST_DATABASE). Não é *.test.ts. Cada subteste cria artista e contratantes próprios.
 */
export interface AmbienteDoStore {
  store: ContratacaoStore;
  novoArtista(): Promise<string>;
  /** Contratante com nome 'Caio Contratante', telefone '11987654321' e documento CPF cifrado (bytes quaisquer). */
  novoContratante(): Promise<string>;
  bloquear(artistaId: string, data: string, horas: number[]): Promise<void>;
  /** reservada_ate e as ocupações temporárias da contratação passam a estar no passado. */
  vencerReserva(contratacaoId: string): Promise<void>;
  ocupacoes(artistaId: string, data: string): Promise<Array<{ hora: number; contratacaoId: string; permanente: boolean }>>;
  /** Relógio do store: now() do banco ou o relógio do fake. */
  agora(): Promise<Date>;
}

export function criarGanchosDeTeste() {
  const criados: Array<{ cobrancaId: string; artistaId: string; valorCentavos: number }> = [];
  const retidos: string[] = [];
  const ganchos: GanchosDoRepasse<unknown> = {
    async criar(_cliente, dados) { criados.push(dados); return { id: randomUUID(), pronto: false }; },
    async reter(_cliente, cobrancaId) { retidos.push(cobrancaId); return 'retido'; },
  };
  return { ganchos, criados, retidos };
}

export const EVENTO: EventoDaContratacao = {
  cep: '01001000', logradouro: 'Praça da Sé', numero: '100', complemento: null, bairro: 'Sé', cidade: 'São Paulo', uf: 'SP',
  codigoIbge: '3550308', cepConfirmado: true, observacoes: 'Portão lateral',
};
export const CACHE = 100_000;
const MINUTO = 60_000;
const STATUS: Record<Exclude<ClassePagamento, 'desconhecido'>, string> = {
  aprovado: 'approved', pendente: 'pending', recusado: 'rejected', cancelado: 'cancelled', devolvido: 'refunded', contestado: 'charged_back',
};

export function blocos(inicio: number, duracao: number): number[] {
  const horas = blocosDoShow(inicio, duracao);
  if (!horas) throw new Error(`Show inválido: ${inicio} + ${duracao} h`);
  return horas;
}

/** Ajudantes usados pelo contrato e pelos testes de concorrência (Task 31). */
export function ajudantes(store: ContratacaoStore) {
  const data = somarDias(hojeDaAgenda(new Date()), 40);
  let proximoMp = 1 + Math.floor(Math.random() * 1e12);
  const idsMp = new Map<string, number>();
  const idMp = (cobrancaId: string) => {
    let id = idsMp.get(cobrancaId);
    if (id === undefined) { id = proximoMp++; idsMp.set(cobrancaId, id); }
    return id;
  };
  const pedido = (contratanteId: string, artistaId: string, extra: Partial<PedidoDeReserva> = {}): PedidoDeReserva => {
    const horaInicio = extra.horaInicio ?? 20;
    const duracaoHoras = extra.duracaoHoras ?? 2;
    const dia = extra.data ?? data;
    return {
      contratanteId, artistaId, chaveIdempotencia: randomUUID(), data: dia, horaInicio, horas: blocos(horaInicio, duracaoHoras),
      inicioEm: instanteDoBloco(dia, horaInicio), duracaoHoras, cacheCentavos: CACHE, antecedenciaHoras: 48, evento: EVENTO, ...extra,
    };
  };
  const reservar = async (p: PedidoDeReserva) => {
    const r = await store.reservar(p);
    if (!r.ok) return assert.fail(`reserva recusada: ${r.motivo}`);
    return r.id;
  };
  const preparar = async (contratacaoId: string, contratanteId: string, metodo: MetodoPagamento = 'pix', forma: Forma = 'total'): Promise<Cobranca> => {
    const r = await store.prepararCobranca({ contratacaoId, contratanteId, metodo, valores: { forma, ...dividir(CACHE, forma) } });
    if (!r.ok) return assert.fail(`cobrança recusada: ${r.motivo}`);
    return r.cobranca;
  };
  const aplicar = (cobrancaId: string, classe: Exclude<ClassePagamento, 'desconhecido'>, extra: Partial<AtualizacaoDaCobranca> = {}) =>
    store.aplicarPagamento({ cobrancaId, classe, mpPaymentId: idMp(cobrancaId), mpStatus: STATUS[classe], mpStatusDetail: null, pix: null, desafio: null, ...extra });
  return { data, pedido, reservar, preparar, aplicar, idMp };
}

const perto = (real: Date | null, esperado: number, toleranciaMs = 2 * MINUTO) => {
  assert.ok(real, 'instante ausente');
  assert.ok(Math.abs(real.getTime() - esperado) <= toleranciaMs, `${real.toISOString()} longe de ${new Date(esperado).toISOString()}`);
};

export async function verificarStoreDaContratacao(t: TestContext, amb: AmbienteDoStore, registro: ReturnType<typeof criarGanchosDeTeste>) {
  const { store } = amb;
  const { data, pedido, reservar, preparar, aplicar, idMp } = ajudantes(store);
  const estadoDe = async (id: string) => {
    const c = await store.buscar(id);
    return c && { estado: c.estado, motivo: c.motivoEncerramento };
  };

  await t.test('reserva: cria reservada por 30 min, ocupa os blocos e é idempotente', async () => {
    const [artista, contratante] = [await amb.novoArtista(), await amb.novoContratante()];
    const p = pedido(contratante, artista);
    const primeira = await store.reservar(p);
    assert.ok(primeira.ok && primeira.nova && primeira.estado === 'reservada');
    assert.deepEqual(await store.reservar(p), { ok: true, id: primeira.id, estado: 'reservada', nova: false });
    const c = await store.buscar(primeira.id);
    assert.ok(c);
    assert.equal(c.contratanteId, contratante);
    assert.equal(c.artistaId, artista);
    assert.deepEqual([c.data, c.horaInicio, c.duracaoHoras, c.cacheCentavos, c.valores], [data, 20, 2, CACHE, null]);
    assert.deepEqual(c.evento, EVENTO);
    assert.equal(c.inicioEm.getTime(), instanteDoBloco(data, 20).getTime());
    assert.deepEqual(c.contratante, { nome: 'Caio Contratante', email: c.contratante.email, telefone: '11987654321' });
    assert.ok(c.artistaNome.length > 0);
    perto(c.reservadaAte, (await amb.agora()).getTime() + 30 * MINUTO);
    assert.deepEqual(await amb.ocupacoes(artista, data), [
      { hora: 20, contratacaoId: primeira.id, permanente: false }, { hora: 21, contratacaoId: primeira.id, permanente: false },
    ]);
  });

  await t.test('reserva: mesmo horário, sobreposição parcial ou bloqueio manual → horario_indisponivel', async () => {
    const artista = await amb.novoArtista();
    const [a, b, c] = [await amb.novoContratante(), await amb.novoContratante(), await amb.novoContratante()];
    await reservar(pedido(a, artista)); // 20h e 21h
    const indisponivel = { ok: false, motivo: 'horario_indisponivel' };
    assert.deepEqual(await store.reservar(pedido(b, artista)), indisponivel);
    assert.deepEqual(await store.reservar(pedido(b, artista, { horaInicio: 21 })), indisponivel);
    await reservar(pedido(b, artista, { horaInicio: 22 })); // encostado: 22h e 23h
    await amb.bloquear(artista, data, [14]);
    assert.deepEqual(await store.reservar(pedido(c, artista, { horaInicio: 13 })), indisponivel);
    assert.deepEqual(await store.listarDoContratante(c), [], 'a recusa não deixa nada gravado');
  });

  await t.test('reserva: a nova reserva do mesmo contratante substitui a anterior (inclusive sobreposta)', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const primeira = await reservar(pedido(a, artista));
    const segunda = await reservar(pedido(a, artista, { horaInicio: 21 }));
    assert.deepEqual(await estadoDe(primeira), { estado: 'encerrada', motivo: 'substituida' });
    assert.deepEqual((await amb.ocupacoes(artista, data)).map(o => [o.hora, o.contratacaoId]), [[21, segunda], [22, segunda]]);
  });

  await t.test('reserva: antecedência conferida pelo relógio do store', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    assert.deepEqual(await store.reservar(pedido(a, artista, { antecedenciaHoras: 2160 })), { ok: false, motivo: 'antecedencia' });
    assert.deepEqual(await amb.ocupacoes(artista, data), []);
  });

  await t.test('reserva: no máximo 2 contratações aguardando pagamento por contratante', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    await preparar(await reservar(pedido(a, artista, { horaInicio: 8 })), a);
    await preparar(await reservar(pedido(a, artista, { horaInicio: 11 })), a);
    assert.deepEqual(await store.reservar(pedido(a, artista, { horaInicio: 14 })), { ok: false, motivo: 'limite_de_reservas' });
  });

  await t.test('cobrança: fotografa os valores, nasce criando com os prazos e é única enquanto viva', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const agora = (await amb.agora()).getTime();
    const pix = await preparar(id, a, 'pix', 'metade');
    assert.deepEqual([pix.estado, pix.metodo, pix.valorCentavos, pix.mpPaymentId, pix.limiteEm], ['criando', 'pix', 50_000, null, null]);
    perto(pix.pixExpiraEm, agora + 30 * MINUTO);
    assert.equal(pix.prazoEm!.getTime() - pix.pixExpiraEm!.getTime(), 5 * MINUTO);
    const c = await store.buscar(id);
    assert.equal(c?.estado, 'aguardando_pagamento');
    assert.deepEqual(c?.valores, { forma: 'metade', ...dividir(CACHE, 'metade') });
    assert.deepEqual(c?.valores && [c.valores.parcela1Centavos, c.valores.comissaoCentavos, c.valores.repasseCentavos], [50_000, 15_000, 35_000]);
    const repetida = await store.prepararCobranca({ contratacaoId: id, contratanteId: a, metodo: 'cartao', valores: { forma: 'total', ...dividir(CACHE, 'total') } });
    assert.ok(repetida.ok && !repetida.nova && repetida.cobranca.id === pix.id, 'duplo clique devolve a mesma cobrança');
    assert.deepEqual(await store.prepararCobranca({ contratacaoId: id, contratanteId: b, metodo: 'pix', valores: { forma: 'total', ...dividir(CACHE, 'total') } }),
      { ok: false, motivo: 'nao_encontrada' });
    assert.ok((await amb.ocupacoes(artista, data)).every(o => o.contratacaoId === id && !o.permanente));

    const id2 = await reservar(pedido(b, artista, { horaInicio: 14 }));
    const reservadaAte = (await store.buscar(id2))!.reservadaAte.getTime();
    const cartao = await preparar(id2, b, 'cartao');
    assert.equal(cartao.pixExpiraEm, null);
    perto(cartao.limiteEm, agora + 72 * 60 * MINUTO);
    assert.ok(cartao.prazoEm!.getTime() >= reservadaAte && cartao.prazoEm!.getTime() >= agora + 14 * MINUTO);
  });

  await t.test('cobrança: reserva vencida é readquirida ao pagar; se outro pegou, horario_indisponivel sem gravar nada', async () => {
    const artista = await amb.novoArtista();
    const [a, b, c] = [await amb.novoContratante(), await amb.novoContratante(), await amb.novoContratante()];
    const idA = await reservar(pedido(a, artista));
    await amb.vencerReserva(idA);
    assert.deepEqual(await amb.ocupacoes(artista, data), []);
    await preparar(idA, a);
    assert.deepEqual((await amb.ocupacoes(artista, data)).map(o => o.contratacaoId), [idA, idA]);

    const idB = await reservar(pedido(b, artista, { horaInicio: 14 }));
    await amb.vencerReserva(idB);
    await reservar(pedido(c, artista, { horaInicio: 14 }));
    assert.deepEqual(await store.prepararCobranca({ contratacaoId: idB, contratanteId: b, metodo: 'pix', valores: { forma: 'total', ...dividir(CACHE, 'total') } }),
      { ok: false, motivo: 'horario_indisponivel' });
    assert.deepEqual(await estadoDe(idB), { estado: 'reservada', motivo: null });
    assert.equal(await store.ultimaCobranca(idB), null);
  });

  await t.test('cobrança: contratação fora de reservada → estado_invalido', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    assert.equal(await store.abandonar(a, id), true);
    assert.deepEqual(await store.prepararCobranca({ contratacaoId: id, contratanteId: a, metodo: 'pix', valores: { forma: 'total', ...dividir(CACHE, 'total') } }),
      { ok: false, motivo: 'estado_invalido' });
  });

  await t.test('aprovação: confirma, torna a ocupação permanente e cria UM repasse de parcela − comissão', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'pix', 'metade');
    const resultado = await aplicar(cobranca.id, 'aprovado', { mpStatusDetail: 'accredited' });
    assert.equal(resultado?.efeito, 'confirmada');
    assert.equal(resultado?.contratacaoId, id);
    assert.equal(resultado?.repasse?.pronto, false);
    const c = await store.buscar(id);
    assert.deepEqual([c?.estado, c?.motivoEncerramento], ['confirmada', null]);
    assert.ok(c?.confirmadaEm instanceof Date);
    assert.ok((await amb.ocupacoes(artista, data)).every(o => o.permanente));
    assert.deepEqual(registro.criados.filter(r => r.cobrancaId === cobranca.id), [{ cobrancaId: cobranca.id, artistaId: artista, valorCentavos: 35_000 }]);
    const ultima = await store.ultimaCobranca(id);
    assert.deepEqual([ultima?.estado, ultima?.mpPaymentId, ultima?.mpStatus, ultima?.mpStatusDetail], ['aprovada', idMp(cobranca.id), 'approved', 'accredited']);

    assert.equal((await aplicar(cobranca.id, 'aprovado'))?.efeito, 'sem_efeito', 'webhook repetido');
    assert.equal((await aplicar(cobranca.id, 'recusado'))?.efeito, 'sem_efeito', 'fora de ordem');
    assert.equal(registro.criados.filter(r => r.cobrancaId === cobranca.id).length, 1);
    assert.equal((await store.ultimaCobranca(id))?.mpStatus, 'approved', 'transição ignorada não sobrescreve o status');
  });

  await t.test('pendente (3DS) → recusado: volta a reservada por +30 min, mantém o horário e aceita nova cobrança', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'cartao');
    const desafio = { url: 'https://3ds.exemplo.test/desafio', creq: 'creq-123' };
    assert.equal((await aplicar(cobranca.id, 'pendente', { mpStatusDetail: 'pending_challenge', desafio }))?.efeito, 'pendente');
    const pendente = await store.ultimaCobranca(id);
    assert.deepEqual([pendente?.estado, pendente?.desafio], ['pendente', desafio]);
    assert.equal((await aplicar(cobranca.id, 'recusado', { mpStatusDetail: 'cc_rejected_insufficient_amount' }))?.efeito, 'recusada');
    const c = await store.buscar(id);
    assert.equal(c?.estado, 'reservada');
    perto(c?.reservadaAte ?? null, (await amb.agora()).getTime() + 30 * MINUTO);
    const recusada = await store.ultimaCobranca(id);
    assert.deepEqual([recusada?.estado, recusada?.mpStatusDetail, recusada?.desafio], ['recusada', 'cc_rejected_insufficient_amount', null]);
    assert.deepEqual((await amb.ocupacoes(artista, data)).map(o => o.contratacaoId), [id, id]);
    assert.equal((await preparar(id, a, 'pix')).estado, 'criando');
  });

  await t.test('Pix: pendente com QR e depois cancelado → contratação encerrada e horário liberado', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'pix');
    const pix = { qrCode: '00020126...', qrCodeBase64: 'iVBORw0KGgo=' };
    await aplicar(cobranca.id, 'pendente', { mpStatusDetail: 'pending_waiting_transfer', pix });
    assert.deepEqual((await store.ultimaCobranca(id))?.pix, pix);
    assert.equal((await aplicar(cobranca.id, 'cancelado', { mpStatusDetail: 'expired' }))?.efeito, 'cancelada');
    assert.deepEqual(await estadoDe(id), { estado: 'encerrada', motivo: 'pagamento_cancelado' });
    assert.deepEqual(await amb.ocupacoes(artista, data), []);
    assert.deepEqual((await store.ultimaCobranca(id))?.pix, pix, 'o QR não é apagado por status sem QR');
  });

  await t.test('aprovação tardia com o horário tomado → a_devolver, sem repasse, contratação encerrada', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'pix');
    await amb.vencerReserva(id); // a ocupação da cobrança venceu (reconciliador parado)
    await reservar(pedido(b, artista));
    const resultado = await aplicar(cobranca.id, 'aprovado');
    assert.deepEqual([resultado?.efeito, resultado?.repasse], ['a_devolver', null]);
    assert.deepEqual(await estadoDe(id), { estado: 'encerrada', motivo: 'pagamento_cancelado' });
    assert.equal(registro.criados.some(r => r.cobrancaId === cobranca.id), false);
  });

  await t.test('segunda aprovação: forma trocada ou contratação já confirmada → a_devolver', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const total = await preparar(id, a, 'cartao', 'total');
    await aplicar(total.id, 'recusado');
    const metade = await preparar(id, a, 'pix', 'metade');
    assert.equal((await aplicar(total.id, 'aprovado'))?.efeito, 'a_devolver', 'valor da cobrança antiga não confere');
    assert.equal((await store.buscar(id))?.estado, 'aguardando_pagamento', 'a cobrança viva continua valendo');
    assert.equal((await aplicar(metade.id, 'aprovado'))?.efeito, 'confirmada');

    const id2 = await reservar(pedido(a, artista, { horaInicio: 8 }));
    const primeira = await preparar(id2, a, 'cartao');
    await aplicar(primeira.id, 'recusado');
    const segunda = await preparar(id2, a, 'cartao');
    assert.equal((await aplicar(segunda.id, 'aprovado'))?.efeito, 'confirmada');
    assert.equal((await aplicar(primeira.id, 'aprovado'))?.efeito, 'a_devolver', 'já confirmada');
    assert.equal(registro.criados.filter(r => [total.id, metade.id, primeira.id, segunda.id].includes(r.cobrancaId)).length, 2);
  });

  await t.test('devolução e contestação de cobrança aprovada: retém o repasse; contratação segue confirmada', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a);
    await aplicar(cobranca.id, 'aprovado');
    const devolvida = await aplicar(cobranca.id, 'devolvido');
    assert.deepEqual([devolvida?.efeito, devolvida?.retencao], ['devolvida', 'retido']);
    assert.ok(registro.retidos.includes(cobranca.id));
    assert.equal((await store.buscar(id))?.estado, 'confirmada');
    assert.ok((await amb.ocupacoes(artista, data)).every(o => o.permanente), 'horário segue ocupado até ação manual');

    const id2 = await reservar(pedido(a, artista, { horaInicio: 8 }));
    const outra = await preparar(id2, a);
    await aplicar(outra.id, 'aprovado');
    assert.deepEqual((await aplicar(outra.id, 'contestado'))?.efeito, 'contestada');
  });

  await t.test('outro id do MP na mesma cobrança e cobrança desconhecida não mudam nada', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a);
    await aplicar(cobranca.id, 'pendente');
    assert.equal((await aplicar(cobranca.id, 'aprovado', { mpPaymentId: idMp(cobranca.id) + 1 }))?.efeito, 'outro_pagamento');
    assert.equal((await store.buscar(id))?.estado, 'aguardando_pagamento');
    assert.equal(await aplicar(randomUUID(), 'aprovado'), null);
  });

  await t.test('abandonar: só o dono, só reservada; libera o horário', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    assert.equal(await store.abandonar(b, id), false);
    assert.equal(await store.abandonar(a, id), true);
    assert.deepEqual(await estadoDe(id), { estado: 'encerrada', motivo: 'abandonada' });
    assert.deepEqual(await amb.ocupacoes(artista, data), []);
    assert.equal(await store.abandonar(a, id), false);
    const id2 = await reservar(pedido(a, artista));
    await preparar(id2, a);
    assert.equal(await store.abandonar(a, id2), false, 'com cobrança viva não abandona');
  });

  await t.test('dados do contratante e listas por papel', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const antes = await store.dadosDoContratante(a);
    assert.deepEqual([antes?.nome, antes?.telefone, antes?.documento?.tipo, antes?.confirmadas, antes?.ultimaConfirmacao],
      ['Caio Contratante', '11987654321', 'cpf', 0, null]);
    assert.ok(antes?.documento?.cifrado instanceof Buffer && antes.criadoEm instanceof Date);
    assert.equal(await store.dadosDoContratante(randomUUID()), null);

    const confirmada = await reservar(pedido(a, artista, { horaInicio: 8 }));
    const cobranca = await preparar(confirmada, a);
    await aplicar(cobranca.id, 'aprovado');
    const reservada = await reservar(pedido(a, artista, { horaInicio: 14 }));
    const depois = await store.dadosDoContratante(a);
    assert.equal(depois?.confirmadas, 1);
    assert.ok(depois?.ultimaConfirmacao instanceof Date);

    assert.deepEqual((await store.listarDoArtista(artista)).map(c => c.id), [confirmada]);
    const lista = await store.listarDoContratante(a);
    assert.deepEqual(lista.map(i => [i.contratacao.id, i.cobranca?.estado ?? null]), [[confirmada, 'aprovada'], [reservada, null]]);
  });
}
```

```ts
// backend/test/contratacao-store-falso.test.ts
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { criarGanchosDeTeste, verificarStoreDaContratacao } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';

test('store falso da contratação cumpre o contrato do SQL', async t => {
  const registro = criarGanchosDeTeste();
  const store = criarContratacaoStoreFalso({ ganchos: registro.ganchos });
  await verificarStoreDaContratacao(t, {
    store,
    async novoArtista() { const id = randomUUID(); store.definirArtista(id, 'Ana Artista'); return id; },
    async novoContratante() {
      const id = randomUUID();
      store.definirContratante(id, { nome: 'Caio Contratante', email: `${id}@teste.example`, telefone: '11987654321', documento: { tipo: 'cpf', cifrado: Buffer.from('x') } });
      return id;
    },
    async bloquear(artistaId, data, horas) { store.bloquear(artistaId, data, horas); },
    async vencerReserva(id) { store.vencerReserva(id); },
    async ocupacoes(artistaId, data) { return store.ocupacoes(artistaId, data); },
    async agora() { return new Date(); },
  }, registro);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-store-falso.test.ts`
Expected: FAIL (`criarContratacaoStoreFalso` não é exportado por `fakes-contratacao.ts`).

- [x] **Step 3: Write minimal implementation**

Em `backend/test/fakes-contratacao.ts`, troque o import de tipos existente por:

```ts
import { randomUUID } from 'node:crypto';
import {
  CARTAO_MINUTOS, DIAS_ENCERRADAS_NA_LISTA, MARGEM_PIX_MINUTOS, MAXIMO_AGUARDANDO_PAGAMENTO, PIX_MINUTOS, RESERVA_MINUTOS, TETO_ANALISE_HORAS,
} from '../src/contratacao/prazos.js';
import { cobrancaViva, planejar } from '../src/contratacao/transicoes.js';
import type {
  Cobranca, CondicoesDoArtista, CondicoesStore, Contratacao, ContratacaoStore, EstadoContratacao, EventoDaContratacao, GanchosDoRepasse,
  MotivoEncerramento, ResultadoAplicacao, ResultadoPreparo, ResultadoReserva, ValoresDaContratacao,
} from '../src/contratacao/tipos.js';
import type { DocumentoCifrado } from '../src/perfil/tipos.js';
```

e acrescente ao fim do arquivo:

```ts
// ---------------------------------------------------------------------------
// Contratações e cobranças em memória (E6). Mesma semântica do store SQL; o contrato comum está em
// test/contrato-store-contratacao.ts e roda contra os dois.
// ---------------------------------------------------------------------------

interface LinhaContratacao {
  id: string; contratanteId: string; artistaId: string; chave: string; data: string; horaInicio: number; horas: number[];
  inicioEm: Date; duracaoHoras: number; cacheCentavos: number; valores: ValoresDaContratacao | null; evento: EventoDaContratacao;
  estado: EstadoContratacao; motivo: MotivoEncerramento | null; reservadaAte: Date; criadaEm: Date; confirmadaEm: Date | null;
}
interface LinhaCobranca extends Cobranca { ordem: number }
interface UsuarioFalso { nome: string; email: string; criadoEm: Date; telefone: string | null; documento: DocumentoCifrado | null }
interface Ocupacao { contratacaoId: string; expiraEm: number | null }

export interface ContratacaoStoreFalso extends ContratacaoStore {
  definirContratante(id: string, dados: Omit<UsuarioFalso, 'criadoEm'> & { criadoEm?: Date }): void;
  definirArtista(id: string, nome: string): void;
  bloquear(artistaId: string, data: string, horas: number[]): void;
  vencerReserva(contratacaoId: string): void;
  ocupacoes(artistaId: string, data: string): Array<{ hora: number; contratacaoId: string; permanente: boolean }>;
}

const SEM_REPASSE_FALSO: GanchosDoRepasse<unknown> = { criar: async () => null, reter: async () => 'inexistente' };
const MINUTO = 60_000;

/** Os mesmos CHECKs de dinheiro do schema (Task 24). */
function conferirValores(cache: number, v: ValoresDaContratacao) {
  const parcela1 = v.forma === 'total' ? cache : Math.floor((cache + 1) / 2);
  const ok = v.parcela1Centavos === parcela1 && v.parcela1Centavos + v.restanteCentavos === cache
    && v.comissaoCentavos === Math.floor((cache * v.comissaoPercentual) / 100)
    && v.comissaoCentavos + v.repasseCentavos === v.parcela1Centavos && v.repasseCentavos > 0;
  if (!ok) throw new Error('violação de CHECK (valores da contratação)');
}

class RecusaFalsa extends Error {
  constructor(readonly motivo: 'horario_indisponivel') { super(motivo); }
}

export function criarContratacaoStoreFalso(
  { relogio = () => new Date(), ganchos = SEM_REPASSE_FALSO }: { relogio?: () => Date; ganchos?: GanchosDoRepasse<unknown> } = {},
): ContratacaoStoreFalso {
  let contratacoes = new Map<string, LinhaContratacao>();
  let cobrancas = new Map<string, LinhaCobranca>();
  let ocupadas = new Map<string, Ocupacao>(); // `${artista}|${data}|${hora}`
  const bloqueios = new Set<string>();
  const usuarios = new Map<string, UsuarioFalso>();
  const artistas = new Map<string, string>();
  let ordem = 0;
  let fila: Promise<unknown> = Promise.resolve();
  const agora = () => relogio().getTime();
  const chaveDoBloco = (artistaId: string, data: string, hora: number) => `${artistaId}|${data}|${hora}`;

  /** Uma "transação" por vez; erro = estado anterior restaurado (como o ROLLBACK). */
  function transacao<T>(tarefa: () => Promise<T>): Promise<T> {
    const executar = async () => {
      const copia = structuredClone({ contratacoes, cobrancas, ocupadas });
      try { return await tarefa(); } catch (erro) {
        ({ contratacoes, cobrancas, ocupadas } = copia);
        throw erro;
      }
    };
    const resultado = fila.then(executar);
    fila = resultado.catch(() => undefined);
    return resultado;
  }

  /** Mesma regra de agenda/ocupacoes.ts: vencidas não contam; bloqueio ou outra contratação = indisponível. */
  function ocupar(artistaId: string, data: string, horas: number[], contratacaoId: string, expiraEm: Date | null) {
    const chaves = horas.map(hora => chaveDoBloco(artistaId, data, hora));
    for (const chave of chaves) {
      const atual = ocupadas.get(chave);
      if (atual && atual.expiraEm !== null && atual.expiraEm <= agora()) ocupadas.delete(chave);
    }
    if (chaves.some(chave => bloqueios.has(chave))) return 'indisponivel' as const;
    if (chaves.some(chave => { const atual = ocupadas.get(chave); return atual !== undefined && atual.contratacaoId !== contratacaoId; })) return 'indisponivel' as const;
    for (const chave of chaves) ocupadas.set(chave, { contratacaoId, expiraEm: expiraEm?.getTime() ?? null });
    return 'ocupado' as const;
  }
  function liberar(contratacaoId: string) {
    for (const [chave, ocupacao] of ocupadas) if (ocupacao.contratacaoId === contratacaoId && ocupacao.expiraEm !== null) ocupadas.delete(chave);
  }

  const copiaCobranca = ({ ordem: _ordem, ...c }: LinhaCobranca): Cobranca => structuredClone(c);
  function paraContratacao(l: LinhaContratacao): Contratacao {
    const contratante = usuarios.get(l.contratanteId);
    return structuredClone({
      id: l.id, contratanteId: l.contratanteId, artistaId: l.artistaId, artistaNome: artistas.get(l.artistaId) ?? 'Artista',
      data: l.data, horaInicio: l.horaInicio, inicioEm: l.inicioEm, duracaoHoras: l.duracaoHoras, cacheCentavos: l.cacheCentavos,
      valores: l.valores, evento: l.evento, estado: l.estado, motivoEncerramento: l.motivo,
      reservadaAte: l.reservadaAte, criadaEm: l.criadaEm, confirmadaEm: l.confirmadaEm,
      contratante: { nome: contratante?.nome ?? '', email: contratante?.email ?? '', telefone: contratante?.telefone ?? null },
    });
  }
  const cobrancasDa = (contratacaoId: string) => [...cobrancas.values()].filter(c => c.contratacaoId === contratacaoId).sort((a, b) => b.ordem - a.ordem);
  const vivaDa = (contratacaoId: string) => cobrancasDa(contratacaoId).find(c => cobrancaViva(c.estado));
  const porInicio = (a: LinhaContratacao, b: LinhaContratacao) => a.inicioEm.getTime() - b.inicioEm.getTime() || a.id.localeCompare(b.id);

  return {
    async initialize() {},

    definirContratante(id, dados) { usuarios.set(id, { criadoEm: relogio(), ...dados }); },
    definirArtista(id, nome) { artistas.set(id, nome); },
    bloquear(artistaId, data, horas) { for (const hora of horas) bloqueios.add(chaveDoBloco(artistaId, data, hora)); },
    vencerReserva(contratacaoId) {
      const linha = contratacoes.get(contratacaoId);
      if (linha) linha.reservadaAte = new Date(agora() - MINUTO);
      for (const ocupacao of ocupadas.values()) if (ocupacao.contratacaoId === contratacaoId && ocupacao.expiraEm !== null) ocupacao.expiraEm = agora() - MINUTO;
    },
    ocupacoes(artistaId, data) {
      const lista: Array<{ hora: number; contratacaoId: string; permanente: boolean }> = [];
      for (const [chave, o] of ocupadas) {
        const [artista, dia, hora] = chave.split('|');
        if (artista === artistaId && dia === data && (o.expiraEm === null || o.expiraEm > agora())) {
          lista.push({ hora: Number(hora), contratacaoId: o.contratacaoId, permanente: o.expiraEm === null });
        }
      }
      return lista.sort((a, b) => a.hora - b.hora);
    },

    async dadosDoContratante(contratanteId) {
      const u = usuarios.get(contratanteId);
      if (!u) return null;
      const confirmadas = [...contratacoes.values()].filter(c => c.contratanteId === contratanteId && c.estado === 'confirmada');
      const ultima = confirmadas.map(c => c.confirmadaEm?.getTime() ?? 0).sort((a, b) => b - a)[0];
      return {
        nome: u.nome, email: u.email, criadoEm: new Date(u.criadoEm), telefone: u.telefone,
        documento: u.documento && { tipo: u.documento.tipo, cifrado: Buffer.from(u.documento.cifrado) }, // structuredClone viraria Uint8Array
        confirmadas: confirmadas.length, ultimaConfirmacao: ultima === undefined ? null : new Date(ultima),
      };
    },

    reservar: p => transacao(async (): Promise<ResultadoReserva> => {
      const existente = [...contratacoes.values()].find(c => c.contratanteId === p.contratanteId && c.chave === p.chaveIdempotencia);
      if (existente) return { ok: true, id: existente.id, estado: existente.estado, nova: false } as const;
      if (p.inicioEm.getTime() < agora() + p.antecedenciaHoras * 60 * MINUTO) return { ok: false, motivo: 'antecedencia' } as const;
      const aguardando = [...contratacoes.values()].filter(c => c.contratanteId === p.contratanteId && c.estado === 'aguardando_pagamento').length;
      if (aguardando >= MAXIMO_AGUARDANDO_PAGAMENTO) return { ok: false, motivo: 'limite_de_reservas' } as const;
      for (const anterior of contratacoes.values()) {
        if (anterior.contratanteId === p.contratanteId && anterior.estado === 'reservada') {
          anterior.estado = 'encerrada';
          anterior.motivo = 'substituida';
          liberar(anterior.id);
        }
      }
      const id = randomUUID();
      const reservadaAte = new Date(agora() + RESERVA_MINUTOS * MINUTO);
      contratacoes.set(id, {
        id, contratanteId: p.contratanteId, artistaId: p.artistaId, chave: p.chaveIdempotencia, data: p.data, horaInicio: p.horaInicio,
        horas: [...p.horas], inicioEm: p.inicioEm, duracaoHoras: p.duracaoHoras, cacheCentavos: p.cacheCentavos, valores: null,
        evento: { ...p.evento }, estado: 'reservada', motivo: null, reservadaAte, criadaEm: relogio(), confirmadaEm: null,
      });
      if (ocupar(p.artistaId, p.data, p.horas, id, reservadaAte) === 'indisponivel') throw new RecusaFalsa('horario_indisponivel');
      return { ok: true, id, estado: 'reservada', nova: true } as const;
    }).catch(erro => {
      if (erro instanceof RecusaFalsa) return { ok: false, motivo: erro.motivo } as const;
      throw erro;
    }),

    abandonar: (contratanteId, contratacaoId) => transacao(async () => {
      const linha = contratacoes.get(contratacaoId);
      if (!linha || linha.contratanteId !== contratanteId || linha.estado !== 'reservada') return false;
      linha.estado = 'encerrada';
      linha.motivo = 'abandonada';
      liberar(contratacaoId);
      return true;
    }),

    prepararCobranca: pedido => transacao(async (): Promise<ResultadoPreparo> => {
      const linha = contratacoes.get(pedido.contratacaoId);
      if (!linha || linha.contratanteId !== pedido.contratanteId) return { ok: false, motivo: 'nao_encontrada' } as const;
      const viva = vivaDa(linha.id);
      if (viva) return { ok: true, nova: false, cobranca: copiaCobranca(viva) } as const;
      if (linha.estado !== 'reservada') return { ok: false, motivo: 'estado_invalido' } as const;
      conferirValores(linha.cacheCentavos, pedido.valores);
      const pix = pedido.metodo === 'pix';
      const pixExpiraEm = pix ? new Date(agora() + PIX_MINUTOS * MINUTO) : null;
      const prazoEm = pixExpiraEm ? new Date(pixExpiraEm.getTime() + MARGEM_PIX_MINUTOS * MINUTO)
        : new Date(Math.max(linha.reservadaAte.getTime(), agora() + CARTAO_MINUTOS * MINUTO));
      const cobranca: LinhaCobranca = {
        id: randomUUID(), contratacaoId: linha.id, metodo: pedido.metodo, valorCentavos: pedido.valores.parcela1Centavos, estado: 'criando',
        mpPaymentId: null, mpStatus: null, mpStatusDetail: null, pixExpiraEm, pix: null, desafio: null, prazoEm,
        limiteEm: pix ? null : new Date(agora() + TETO_ANALISE_HORAS * 60 * MINUTO), criadaEm: relogio(), ordem: ++ordem,
      };
      cobrancas.set(cobranca.id, cobranca);
      if (ocupar(linha.artistaId, linha.data, linha.horas, linha.id, prazoEm) === 'indisponivel') throw new RecusaFalsa('horario_indisponivel');
      linha.estado = 'aguardando_pagamento';
      linha.valores = { ...pedido.valores };
      return { ok: true, nova: true, cobranca: copiaCobranca(cobranca) } as const;
    }).catch(erro => {
      if (erro instanceof RecusaFalsa) return { ok: false, motivo: erro.motivo } as const;
      throw erro;
    }),

    aplicarPagamento: a => transacao(async (): Promise<ResultadoAplicacao | null> => {
      const cobranca = cobrancas.get(a.cobrancaId);
      const linha = cobranca && contratacoes.get(cobranca.contratacaoId);
      if (!cobranca || !linha) return null;
      const plano = planejar({
        contratacao: { estado: linha.estado, parcela1Centavos: linha.valores?.parcela1Centavos ?? null },
        cobranca: { estado: cobranca.estado, valorCentavos: cobranca.valorCentavos, mpPaymentId: cobranca.mpPaymentId },
      }, a.classe, a.mpPaymentId);
      const resultado: ResultadoAplicacao = { efeito: 'sem_efeito', contratacaoId: linha.id, repasse: null, retencao: null };
      if (plano.acao === 'nada') return resultado;
      if (plano.acao === 'outro_pagamento') return { ...resultado, efeito: 'outro_pagamento' };
      cobranca.mpPaymentId ??= a.mpPaymentId;
      if (a.mpStatus !== null) { cobranca.mpStatus = a.mpStatus; cobranca.mpStatusDetail = a.mpStatusDetail; }
      if (a.pix) cobranca.pix = { ...a.pix };
      cobranca.desafio = a.desafio && { ...a.desafio };
      const finalizar = (estado: 'a_devolver' | 'recusada' | 'cancelada' | 'devolvida'): ResultadoAplicacao => {
        cobranca.estado = estado;
        if (linha.estado === 'aguardando_pagamento' && !vivaDa(linha.id)) {
          const reservadaAte = new Date(agora() + RESERVA_MINUTOS * MINUTO);
          if (estado === 'recusada' && ocupar(linha.artistaId, linha.data, linha.horas, linha.id, reservadaAte) === 'ocupado') {
            linha.estado = 'reservada';
            linha.reservadaAte = reservadaAte;
          } else {
            linha.estado = 'encerrada';
            linha.motivo = 'pagamento_cancelado';
            liberar(linha.id);
          }
        }
        return { ...resultado, efeito: estado };
      };
      switch (plano.acao) {
        case 'pendente':
          cobranca.estado = 'pendente';
          return { ...resultado, efeito: 'pendente' };
        case 'estornar':
          cobranca.estado = plano.estado;
          return { ...resultado, efeito: plano.estado, retencao: plano.reter ? await ganchos.reter(null, cobranca.id) : null };
        case 'finalizar':
          return finalizar(plano.estado);
        case 'aprovar': {
          if (ocupar(linha.artistaId, linha.data, linha.horas, linha.id, null) === 'indisponivel') return finalizar('a_devolver');
          if (!linha.valores) throw new Error('Contratação sem valores.');
          cobranca.estado = 'aprovada';
          linha.estado = 'confirmada';
          linha.motivo = null;
          linha.confirmadaEm = relogio();
          const repasse = await ganchos.criar(null, { cobrancaId: cobranca.id, artistaId: linha.artistaId, valorCentavos: linha.valores.repasseCentavos });
          return { ...resultado, efeito: 'confirmada', repasse };
        }
      }
    }),

    async buscar(contratacaoId) {
      const linha = contratacoes.get(contratacaoId);
      return linha ? paraContratacao(linha) : null;
    },
    async ultimaCobranca(contratacaoId) {
      const ultima = cobrancasDa(contratacaoId)[0];
      return ultima ? copiaCobranca(ultima) : null;
    },
    async listarDoContratante(contratanteId) {
      const limite = agora() - DIAS_ENCERRADAS_NA_LISTA * 24 * 60 * MINUTO;
      return [...contratacoes.values()]
        .filter(c => c.contratanteId === contratanteId && (c.estado !== 'encerrada' || c.criadaEm.getTime() > limite))
        .sort(porInicio)
        .map(c => {
          const ultima = cobrancasDa(c.id)[0];
          return { contratacao: paraContratacao(c), cobranca: ultima ? copiaCobranca(ultima) : null };
        });
    },
    async listarDoArtista(artistaId) {
      return [...contratacoes.values()].filter(c => c.artistaId === artistaId && c.estado === 'confirmada').sort(porInicio).map(paraContratacao);
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-store-falso.test.ts test/fakes-contratacao.test.ts`
Expected: PASS (1 teste com 17 subtestes, mais o teste existente das condições).

### Task 26: Store SQL de contratações e cobranças

**Files:**
- Create: `backend/src/contratacao/store.ts`
- Modify: `backend/test/contratacao-pg.test.ts`

Cada método é uma transação curta com a ordem fixa de locks. `Recusa` (erro interno) desfaz a transação inteira (inclusive a substituição da reserva anterior e a cobrança recém-inserida) e vira `horario_indisponivel`. Os prazos usam `now()` do banco. As transições são `UPDATE` sob `FOR UPDATE`, decididas por `planejar` a partir da linha travada, o que equivale ao `WHERE estado IN (origens)` da Spec §7. `mp_payment_id` é `bigint` lido como texto e convertido em `Number`.

- [x] **Step 1: Write the failing test**

Em `backend/test/contratacao-pg.test.ts`, acrescente aos imports:

```ts
import { createContratacaoStore } from '../src/contratacao/store.js';
import { criarGanchosDeTeste, verificarStoreDaContratacao, type AmbienteDoStore } from './contrato-store-contratacao.js';
```

e, depois do último subteste "E6 schema", antes do comentário `// E6 (Tasks 26 e 31) e E7 ...`:

```ts
    // E6 (Task 26): o mesmo contrato que o store falso cumpre, agora no SQL.
    const registro = criarGanchosDeTeste();
    const store = createContratacaoStore(pool, registro.ganchos);
    const agenda = createAgendaStore(pool);
    const ambiente: AmbienteDoStore = {
      store,
      novoArtista: () => novoUsuario('artista'),
      async novoContratante() {
        const id = await novoUsuario('contratante', 'Caio Contratante');
        await pool.query(
          `INSERT INTO primeshow.perfis (usuario_id, telefone, documento_tipo, documento_cifrado) VALUES ($1, '11987654321', 'cpf', '\\x01')`, [id]);
        return id;
      },
      bloquear: (artistaId, data, horas) => agenda.substituirDia(artistaId, data, horas),
      async vencerReserva(contratacaoId) {
        await pool.query(`UPDATE primeshow.contratacoes SET reservada_ate = now() - interval '1 minute' WHERE id = $1`, [contratacaoId]);
        await pool.query(`UPDATE primeshow.agenda_ocupacoes SET expira_em = now() - interval '1 minute'
          WHERE contratacao_id = $1 AND expira_em IS NOT NULL`, [contratacaoId]);
      },
      async ocupacoes(artistaId, data) {
        const { rows } = await pool.query<{ hora: number; contratacao_id: string; permanente: boolean }>(
          `SELECT hora, contratacao_id, expira_em IS NULL AS permanente FROM primeshow.agenda_ocupacoes
           WHERE artista_id = $1 AND data = $2::date AND (expira_em IS NULL OR expira_em > now()) ORDER BY hora`, [artistaId, data]);
        return rows.map(l => ({ hora: l.hora, contratacaoId: l.contratacao_id, permanente: l.permanente }));
      },
      async agora() {
        const agora = (await pool.query<{ agora: Date }>('SELECT now() AS agora')).rows[0]?.agora;
        if (!agora) throw new Error('now() sem resultado.');
        return agora;
      },
    };

    await t.test('E6 store: contrato do ContratacaoStore no PostgreSQL', async t2 => {
      await Promise.all([store.initialize(), store.initialize()]);
      await verificarStoreDaContratacao(t2, ambiente, registro);
    });
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`contratacao/store.js`), mesmo sem banco (o import falha antes do skip).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/store.ts
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { blocosDoShow } from '../agenda/janela.js';
import { travarAgendaDoArtista } from '../agenda/lock.js';
import { liberar, ocupar } from '../agenda/ocupacoes.js';
import type { TipoDocumento } from '../perfil/documento.js';
import { emTransacao } from '../transacao.js';
import type { Forma } from './dinheiro.js';
import {
  CARTAO_MINUTOS, DIAS_ENCERRADAS_NA_LISTA, MARGEM_PIX_MINUTOS, MAXIMO_AGUARDANDO_PAGAMENTO, PIX_MINUTOS, RESERVA_MINUTOS, TETO_ANALISE_HORAS,
} from './prazos.js';
import { criarTabelasDaContratacao } from './schema.js';
import { planejar } from './transicoes.js';
import type {
  AtualizacaoDaCobranca, Cobranca, Contratacao, ContratacaoStore, EstadoCobranca, EstadoContratacao, GanchosDoRepasse, MetodoPagamento,
  MotivoEncerramento, ResultadoAplicacao,
} from './tipos.js';

/**
 * Primeira chave do advisory lock por contratante (a segunda é o hash do id). Serializa as reservas do mesmo
 * contratante (idempotência, substituição, limite). Ordem fixa de locks em toda transação deste store:
 * contratante → artista (agenda) → contratacoes FOR UPDATE → cobrancas FOR UPDATE → repasses (ganchos).
 */
export const CONTRATANTE_LOCK = 77834302;
const LISTA_MAXIMA = 200;

/** Até a E7 ligar o repasse. */
export const SEM_REPASSE: GanchosDoRepasse<pg.ClientBase> = { criar: async () => null, reter: async () => 'inexistente' };

/** Desfaz a transação inteira (inclusive a substituição da reserva anterior) e vira resposta. */
class Recusa extends Error {
  constructor(readonly motivo: 'horario_indisponivel') { super(motivo); }
}

interface LinhaContratacao {
  id: string; contratante_id: string; artista_id: string; artista_nome: string; data: string; hora_inicio: number; inicio_em: Date;
  duracao_horas: number; cache_centavos: number; forma: Forma | null; valor_parcela1_centavos: number | null; valor_restante_centavos: number | null;
  comissao_percentual: number | null; comissao_centavos: number | null; repasse_centavos: number | null;
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; uf: string;
  codigo_ibge: string | null; cep_confirmado: boolean; observacoes: string | null;
  estado: EstadoContratacao; motivo_encerramento: MotivoEncerramento | null; reservada_ate: Date; criada_em: Date; confirmada_em: Date | null;
  contratante_nome: string; contratante_email: string; contratante_telefone: string | null;
}
interface LinhaCobranca {
  id: string; contratacao_id: string; metodo: MetodoPagamento; valor_centavos: number; estado: EstadoCobranca;
  mp_payment_id: string | null; mp_status: string | null; mp_status_detail: string | null;
  pix_expira_em: Date | null; pix_qr_code: string | null; pix_qr_code_base64: string | null; desafio_url: string | null; desafio_creq: string | null;
  prazo_em: Date | null; limite_em: Date | null; criada_em: Date;
}

// to_char: o pg converteria `date` em Date no fuso do processo e poderia deslocar o dia (mesmo cuidado da agenda).
const SELECT_CONTRATACAO = `SELECT c.id, c.contratante_id, c.artista_id, COALESCE(pa.vulgo, ua.nome) AS artista_nome,
    to_char(c.data, 'YYYY-MM-DD') AS data, c.hora_inicio, c.inicio_em, c.duracao_horas, c.cache_centavos,
    c.forma, c.valor_parcela1_centavos, c.valor_restante_centavos, c.comissao_percentual, c.comissao_centavos, c.repasse_centavos,
    c.cep, c.logradouro, c.numero, c.complemento, c.bairro, c.cidade, c.uf, c.codigo_ibge, c.cep_confirmado, c.observacoes,
    c.estado, c.motivo_encerramento, c.reservada_ate, c.criada_em, c.confirmada_em,
    uc.nome AS contratante_nome, uc.email AS contratante_email, pc.telefone AS contratante_telefone
  FROM primeshow.contratacoes c
  JOIN primeshow.usuarios ua ON ua.id = c.artista_id
  LEFT JOIN primeshow.perfis pa ON pa.usuario_id = c.artista_id
  JOIN primeshow.usuarios uc ON uc.id = c.contratante_id
  LEFT JOIN primeshow.perfis pc ON pc.usuario_id = c.contratante_id`;
const COLUNAS_COBRANCA = `id, contratacao_id, metodo, valor_centavos, estado, mp_payment_id::text AS mp_payment_id, mp_status, mp_status_detail,
  pix_expira_em, pix_qr_code, pix_qr_code_base64, desafio_url, desafio_creq, prazo_em, limite_em, criada_em`;

function paraContratacao(l: LinhaContratacao): Contratacao {
  const valores = l.forma === null || l.valor_parcela1_centavos === null || l.valor_restante_centavos === null || l.comissao_percentual === null
    || l.comissao_centavos === null || l.repasse_centavos === null ? null : {
    forma: l.forma, parcela1Centavos: l.valor_parcela1_centavos, restanteCentavos: l.valor_restante_centavos,
    comissaoPercentual: l.comissao_percentual, comissaoCentavos: l.comissao_centavos, repasseCentavos: l.repasse_centavos,
  };
  return {
    id: l.id, contratanteId: l.contratante_id, artistaId: l.artista_id, artistaNome: l.artista_nome,
    data: l.data, horaInicio: l.hora_inicio, inicioEm: l.inicio_em, duracaoHoras: l.duracao_horas, cacheCentavos: l.cache_centavos, valores,
    evento: {
      cep: l.cep, logradouro: l.logradouro, numero: l.numero, complemento: l.complemento, bairro: l.bairro, cidade: l.cidade, uf: l.uf,
      codigoIbge: l.codigo_ibge, cepConfirmado: l.cep_confirmado, observacoes: l.observacoes,
    },
    estado: l.estado, motivoEncerramento: l.motivo_encerramento, reservadaAte: l.reservada_ate, criadaEm: l.criada_em, confirmadaEm: l.confirmada_em,
    contratante: { nome: l.contratante_nome, email: l.contratante_email, telefone: l.contratante_telefone },
  };
}

function paraCobranca(l: LinhaCobranca): Cobranca {
  return {
    id: l.id, contratacaoId: l.contratacao_id, metodo: l.metodo, valorCentavos: l.valor_centavos, estado: l.estado,
    // bigint chega como texto; ids da Payments API cabem com folga em Number [NV 19.6, confirmado no roteiro manual].
    mpPaymentId: l.mp_payment_id === null ? null : Number(l.mp_payment_id), mpStatus: l.mp_status, mpStatusDetail: l.mp_status_detail,
    pixExpiraEm: l.pix_expira_em,
    pix: l.pix_qr_code !== null && l.pix_qr_code_base64 !== null ? { qrCode: l.pix_qr_code, qrCodeBase64: l.pix_qr_code_base64 } : null,
    desafio: l.desafio_url !== null && l.desafio_creq !== null ? { url: l.desafio_url, creq: l.desafio_creq } : null,
    prazoEm: l.prazo_em, limiteEm: l.limite_em, criadaEm: l.criada_em,
  };
}

const temCobrancaViva = async (cliente: pg.ClientBase, contratacaoId: string) => ((await cliente.query(
  `SELECT 1 FROM primeshow.cobrancas WHERE contratacao_id = $1 AND estado IN ('criando', 'pendente') LIMIT 1`, [contratacaoId])).rowCount ?? 0) > 0;

export function createContratacaoStore(pool: pg.Pool, ganchos: GanchosDoRepasse<pg.ClientBase> = SEM_REPASSE): ContratacaoStore {
  return {
    async initialize() {
      await emTransacao(pool, criarTabelasDaContratacao);
    },

    async dadosDoContratante(contratanteId) {
      const { rows } = await pool.query<{
        nome: string; email: string; criado_em: Date; telefone: string | null; documento_tipo: TipoDocumento | null; documento_cifrado: Buffer | null;
        confirmadas: number; ultima: Date | null;
      }>(
        `SELECT u.nome, u.email, u.criado_em, p.telefone, p.documento_tipo, p.documento_cifrado, s.confirmadas, s.ultima
         FROM primeshow.usuarios u
         LEFT JOIN primeshow.perfis p ON p.usuario_id = u.id
         CROSS JOIN LATERAL (
           SELECT count(*)::int AS confirmadas, max(c.confirmada_em) AS ultima
           FROM primeshow.contratacoes c WHERE c.contratante_id = u.id AND c.estado = 'confirmada'
         ) s
         WHERE u.id = $1`, [contratanteId]);
      const l = rows[0];
      if (!l) return null;
      return {
        nome: l.nome, email: l.email, criadoEm: l.criado_em, telefone: l.telefone,
        documento: l.documento_tipo !== null && l.documento_cifrado !== null ? { tipo: l.documento_tipo, cifrado: l.documento_cifrado } : null,
        confirmadas: l.confirmadas, ultimaConfirmacao: l.ultima,
      };
    },

    async reservar(p) {
      try {
        return await emTransacao(pool, async cliente => {
          await cliente.query('SELECT pg_advisory_xact_lock($1::int, hashtext($2::text))', [CONTRATANTE_LOCK, p.contratanteId]);
          const existente = (await cliente.query<{ id: string; estado: EstadoContratacao }>(
            'SELECT id, estado FROM primeshow.contratacoes WHERE contratante_id = $1 AND chave_idempotencia = $2',
            [p.contratanteId, p.chaveIdempotencia])).rows[0];
          if (existente) return { ok: true, id: existente.id, estado: existente.estado, nova: false } as const;
          const prazo = (await cliente.query<{ ok: boolean }>(
            'SELECT $1::timestamptz >= now() + make_interval(hours => $2::int) AS ok', [p.inicioEm, p.antecedenciaHoras])).rows[0];
          if (!prazo?.ok) return { ok: false, motivo: 'antecedencia' } as const;
          const aguardando = (await cliente.query<{ total: number }>(
            `SELECT count(*)::int AS total FROM primeshow.contratacoes WHERE contratante_id = $1 AND estado = 'aguardando_pagamento'`,
            [p.contratanteId])).rows[0]?.total ?? 0;
          if (aguardando >= MAXIMO_AGUARDANDO_PAGAMENTO) return { ok: false, motivo: 'limite_de_reservas' } as const;
          // Artista antes das linhas: quem já segura este lock (pagamento/aplicação) nunca espera por nós.
          await travarAgendaDoArtista(cliente, p.artistaId);
          const anteriores = await cliente.query<{ id: string }>(
            `UPDATE primeshow.contratacoes SET estado = 'encerrada', motivo_encerramento = 'substituida'
             WHERE contratante_id = $1 AND estado = 'reservada' RETURNING id`, [p.contratanteId]);
          for (const { id } of anteriores.rows) await liberar(cliente, id);
          const id = randomUUID();
          const e = p.evento;
          const inserida = (await cliente.query<{ reservada_ate: Date }>(
            `INSERT INTO primeshow.contratacoes (id, contratante_id, artista_id, chave_idempotencia, data, hora_inicio, inicio_em, duracao_horas,
               cache_centavos, cep, logradouro, numero, complemento, bairro, cidade, uf, codigo_ibge, cep_confirmado, observacoes, estado, reservada_ate)
             VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'reservada',
               now() + make_interval(mins => $20::int))
             RETURNING reservada_ate`,
            [id, p.contratanteId, p.artistaId, p.chaveIdempotencia, p.data, p.horaInicio, p.inicioEm, p.duracaoHoras, p.cacheCentavos,
              e.cep, e.logradouro, e.numero, e.complemento, e.bairro, e.cidade, e.uf, e.codigoIbge, e.cepConfirmado, e.observacoes, RESERVA_MINUTOS])).rows[0];
          if (!inserida) throw new Error('O INSERT da contratação não devolveu linha.');
          const ocupacao = await ocupar(cliente, { artistaId: p.artistaId, data: p.data, horas: p.horas, contratacaoId: id, expiraEm: inserida.reservada_ate });
          if (ocupacao === 'indisponivel') throw new Recusa('horario_indisponivel');
          return { ok: true, id, estado: 'reservada', nova: true } as const;
        });
      } catch (erro) {
        if (erro instanceof Recusa) return { ok: false, motivo: erro.motivo };
        throw erro;
      }
    },

    abandonar: (contratanteId, contratacaoId) => emTransacao(pool, async cliente => {
      const { rowCount } = await cliente.query(
        `UPDATE primeshow.contratacoes SET estado = 'encerrada', motivo_encerramento = 'abandonada'
         WHERE id = $1 AND contratante_id = $2 AND estado = 'reservada'`, [contratacaoId, contratanteId]);
      if (!rowCount) return false;
      await liberar(cliente, contratacaoId);
      return true;
    }),

    async prepararCobranca(pedido) {
      const dono = (await pool.query<{ artista_id: string }>(
        'SELECT artista_id FROM primeshow.contratacoes WHERE id = $1 AND contratante_id = $2', [pedido.contratacaoId, pedido.contratanteId])).rows[0];
      if (!dono) return { ok: false, motivo: 'nao_encontrada' };
      try {
        return await emTransacao(pool, async cliente => {
          await travarAgendaDoArtista(cliente, dono.artista_id);
          const c = (await cliente.query<{ estado: EstadoContratacao; data: string; hora_inicio: number; duracao_horas: number; reservada_ate: Date }>(
            `SELECT estado, to_char(data, 'YYYY-MM-DD') AS data, hora_inicio, duracao_horas, reservada_ate
             FROM primeshow.contratacoes WHERE id = $1 FOR UPDATE`, [pedido.contratacaoId])).rows[0];
          if (!c) return { ok: false, motivo: 'nao_encontrada' } as const;
          const viva = (await cliente.query<LinhaCobranca>(
            `SELECT ${COLUNAS_COBRANCA} FROM primeshow.cobrancas WHERE contratacao_id = $1 AND estado IN ('criando', 'pendente')`,
            [pedido.contratacaoId])).rows[0];
          if (viva) return { ok: true, nova: false, cobranca: paraCobranca(viva) } as const;
          if (c.estado !== 'reservada') return { ok: false, motivo: 'estado_invalido' } as const;
          const horas = blocosDoShow(c.hora_inicio, c.duracao_horas);
          if (!horas) throw new Error('Contratação com blocos inválidos.');
          // Prazos pelo relógio do banco (Spec §8.3): Pix = vencimento + margem; cartão = max(reserva, agora + 15 min), teto de 72 h.
          // Casts explícitos: no INSERT ... SELECT os parâmetros não herdam o tipo da coluna.
          const inserida = (await cliente.query<LinhaCobranca>(
            `INSERT INTO primeshow.cobrancas (id, contratacao_id, metodo, valor_centavos, estado, pix_expira_em, prazo_em, limite_em)
             SELECT $1::uuid, $2::uuid, $3::text, $4::int, 'criando', t.pix,
               CASE WHEN $3::text = 'pix' THEN t.pix + make_interval(mins => $5::int)
                    ELSE greatest($6::timestamptz, now() + make_interval(mins => $7::int)) END,
               CASE WHEN $3::text = 'cartao' THEN now() + make_interval(hours => $8::int) END
             FROM (SELECT CASE WHEN $3::text = 'pix' THEN now() + make_interval(mins => $9::int) END AS pix) t
             RETURNING ${COLUNAS_COBRANCA}`,
            [randomUUID(), pedido.contratacaoId, pedido.metodo, pedido.valores.parcela1Centavos, MARGEM_PIX_MINUTOS, c.reservada_ate,
              CARTAO_MINUTOS, TETO_ANALISE_HORAS, PIX_MINUTOS])).rows[0];
          if (!inserida?.prazo_em) throw new Error('O INSERT da cobrança não devolveu o prazo.');
          // Reserva vencida: ocupar() apaga as ocupações vencidas e readquire os blocos se seguirem livres (critério 8).
          const ocupacao = await ocupar(cliente, { artistaId: dono.artista_id, data: c.data, horas, contratacaoId: pedido.contratacaoId, expiraEm: inserida.prazo_em });
          if (ocupacao === 'indisponivel') throw new Recusa('horario_indisponivel');
          const v = pedido.valores;
          await cliente.query(
            `UPDATE primeshow.contratacoes SET estado = 'aguardando_pagamento', forma = $2, valor_parcela1_centavos = $3, valor_restante_centavos = $4,
               comissao_percentual = $5, comissao_centavos = $6, repasse_centavos = $7
             WHERE id = $1`,
            [pedido.contratacaoId, v.forma, v.parcela1Centavos, v.restanteCentavos, v.comissaoPercentual, v.comissaoCentavos, v.repasseCentavos]);
          return { ok: true, nova: true, cobranca: paraCobranca(inserida) } as const;
        });
      } catch (erro) {
        if (erro instanceof Recusa) return { ok: false, motivo: erro.motivo };
        throw erro;
      }
    },

    async aplicarPagamento(a) {
      const dono = (await pool.query<{ artista_id: string }>(
        `SELECT c.artista_id FROM primeshow.cobrancas b JOIN primeshow.contratacoes c ON c.id = b.contratacao_id WHERE b.id = $1`,
        [a.cobrancaId])).rows[0];
      if (!dono) return null;
      return emTransacao(pool, async cliente => {
        await travarAgendaDoArtista(cliente, dono.artista_id);
        const c = (await cliente.query<{
          id: string; artista_id: string; data: string; hora_inicio: number; duracao_horas: number; estado: EstadoContratacao;
          valor_parcela1_centavos: number | null; repasse_centavos: number | null;
        }>(
          `SELECT id, artista_id, to_char(data, 'YYYY-MM-DD') AS data, hora_inicio, duracao_horas, estado, valor_parcela1_centavos, repasse_centavos
           FROM primeshow.contratacoes WHERE id = (SELECT contratacao_id FROM primeshow.cobrancas WHERE id = $1) FOR UPDATE`, [a.cobrancaId])).rows[0];
        const b = (await cliente.query<{ estado: EstadoCobranca; valor_centavos: number; mp_payment_id: string | null }>(
          'SELECT estado, valor_centavos, mp_payment_id::text AS mp_payment_id FROM primeshow.cobrancas WHERE id = $1 FOR UPDATE', [a.cobrancaId])).rows[0];
        if (!c || !b) throw new Error('Cobrança sem contratação.');
        const plano = planejar({
          contratacao: { estado: c.estado, parcela1Centavos: c.valor_parcela1_centavos },
          cobranca: { estado: b.estado, valorCentavos: b.valor_centavos, mpPaymentId: b.mp_payment_id === null ? null : Number(b.mp_payment_id) },
        }, a.classe, a.mpPaymentId);
        const resultado: ResultadoAplicacao = { efeito: 'sem_efeito', contratacaoId: c.id, repasse: null, retencao: null };
        if (plano.acao === 'nada') return resultado;
        if (plano.acao === 'outro_pagamento') return { ...resultado, efeito: 'outro_pagamento' };
        await gravarDadosDoMp(cliente, a);
        const horas = blocosDoShow(c.hora_inicio, c.duracao_horas);
        if (!horas) throw new Error('Contratação com blocos inválidos.');
        const mudarCobranca = (estado: EstadoCobranca) => cliente.query(
          'UPDATE primeshow.cobrancas SET estado = $2, atualizada_em = now() WHERE id = $1', [a.cobrancaId, estado]);

        /** Sem aprovação: se a contratação aguardava e não sobrou cobrança viva, volta a reservada (recusa) ou é encerrada. */
        const finalizar = async (estado: 'a_devolver' | 'recusada' | 'cancelada' | 'devolvida'): Promise<ResultadoAplicacao> => {
          await mudarCobranca(estado);
          if (c.estado === 'aguardando_pagamento' && !(await temCobrancaViva(cliente, c.id))) {
            const reaberta = estado === 'recusada' && await reabrir();
            if (!reaberta) {
              await cliente.query(
                `UPDATE primeshow.contratacoes SET estado = 'encerrada', motivo_encerramento = 'pagamento_cancelado' WHERE id = $1`, [c.id]);
              await liberar(cliente, c.id);
            }
          }
          return { ...resultado, efeito: estado };
        };
        const reabrir = async () => {
          const ate = (await cliente.query<{ ate: Date }>('SELECT now() + make_interval(mins => $1::int) AS ate', [RESERVA_MINUTOS])).rows[0]?.ate;
          if (!ate) throw new Error('now() sem resultado.');
          if (await ocupar(cliente, { artistaId: c.artista_id, data: c.data, horas, contratacaoId: c.id, expiraEm: ate }) === 'indisponivel') return false;
          await cliente.query(`UPDATE primeshow.contratacoes SET estado = 'reservada', reservada_ate = $2 WHERE id = $1`, [c.id, ate]);
          return true;
        };

        switch (plano.acao) {
          case 'pendente':
            await mudarCobranca('pendente');
            return { ...resultado, efeito: 'pendente' };
          case 'estornar':
            await mudarCobranca(plano.estado);
            return { ...resultado, efeito: plano.estado, retencao: plano.reter ? await ganchos.reter(cliente, a.cobrancaId) : null };
          case 'finalizar':
            return finalizar(plano.estado);
          case 'aprovar': {
            if (await ocupar(cliente, { artistaId: c.artista_id, data: c.data, horas, contratacaoId: c.id, expiraEm: null }) === 'indisponivel') {
              return finalizar('a_devolver');
            }
            if (c.repasse_centavos === null) throw new Error('Contratação sem valores.');
            await mudarCobranca('aprovada');
            await cliente.query(
              `UPDATE primeshow.contratacoes SET estado = 'confirmada', motivo_encerramento = NULL, confirmada_em = now() WHERE id = $1`, [c.id]);
            const repasse = await ganchos.criar(cliente, { cobrancaId: a.cobrancaId, artistaId: c.artista_id, valorCentavos: c.repasse_centavos });
            return { ...resultado, efeito: 'confirmada', repasse };
          }
        }
      });
    },

    async buscar(contratacaoId) {
      const { rows } = await pool.query<LinhaContratacao>(`${SELECT_CONTRATACAO} WHERE c.id = $1`, [contratacaoId]);
      return rows[0] ? paraContratacao(rows[0]) : null;
    },

    async ultimaCobranca(contratacaoId) {
      const { rows } = await pool.query<LinhaCobranca>(
        `SELECT ${COLUNAS_COBRANCA} FROM primeshow.cobrancas WHERE contratacao_id = $1 ORDER BY criada_em DESC, id DESC LIMIT 1`, [contratacaoId]);
      return rows[0] ? paraCobranca(rows[0]) : null;
    },

    async listarDoContratante(contratanteId) {
      const { rows } = await pool.query<LinhaContratacao>(
        `${SELECT_CONTRATACAO}
         WHERE c.contratante_id = $1 AND (c.estado <> 'encerrada' OR c.criada_em > now() - make_interval(days => $2::int))
         ORDER BY c.inicio_em, c.id LIMIT ${LISTA_MAXIMA}`, [contratanteId, DIAS_ENCERRADAS_NA_LISTA]);
      if (rows.length === 0) return [];
      const ultimas = await pool.query<LinhaCobranca>(
        `SELECT DISTINCT ON (contratacao_id) ${COLUNAS_COBRANCA} FROM primeshow.cobrancas
         WHERE contratacao_id = ANY($1::uuid[]) ORDER BY contratacao_id, criada_em DESC, id DESC`, [rows.map(l => l.id)]);
      const porContratacao = new Map(ultimas.rows.map(l => [l.contratacao_id, paraCobranca(l)]));
      return rows.map(l => ({ contratacao: paraContratacao(l), cobranca: porContratacao.get(l.id) ?? null }));
    },

    async listarDoArtista(artistaId) {
      const { rows } = await pool.query<LinhaContratacao>(
        `${SELECT_CONTRATACAO} WHERE c.artista_id = $1 AND c.estado = 'confirmada' ORDER BY c.inicio_em, c.id LIMIT ${LISTA_MAXIMA}`, [artistaId]);
      return rows.map(paraContratacao);
    },
  };
}

/** Campos do MP: o id só é gravado uma vez; status e detalhe andam juntos; o QR não é apagado; o desafio vale só enquanto vier. */
async function gravarDadosDoMp(cliente: pg.ClientBase, a: AtualizacaoDaCobranca) {
  await cliente.query(
    `UPDATE primeshow.cobrancas SET mp_payment_id = COALESCE(mp_payment_id, $2::bigint),
       mp_status = COALESCE($3::text, mp_status),
       mp_status_detail = CASE WHEN $3::text IS NULL THEN mp_status_detail ELSE $4::text END,
       pix_qr_code = COALESCE($5::text, pix_qr_code), pix_qr_code_base64 = COALESCE($6::text, pix_qr_code_base64),
       desafio_url = $7::text, desafio_creq = $8::text, atualizada_em = now()
     WHERE id = $1`,
    [a.cobrancaId, a.mpPaymentId, a.mpStatus, a.mpStatusDetail, a.pix?.qrCode ?? null, a.pix?.qrCodeBase64 ?? null, a.desafio?.url ?? null, a.desafio?.creq ?? null]);
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm run typecheck && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/contratacao-pg.test.ts`
Expected: typecheck sem erros; PASS com o subteste "E6 store: contrato do ContratacaoStore no PostgreSQL" e seus 17 subtestes (os mesmos do fake).

### Task 27: Serviço de reserva e consultas por papel

**Files:**
- Create: `backend/src/registro.ts`, `backend/src/contratacao/visao.ts`, `backend/src/contratacao/servico.ts`
- Test: `backend/test/registro.test.ts`, `backend/test/contratacao-visao.test.ts`, `backend/test/contratacao-servico.test.ts`

Ordem das checagens da reserva (Spec §8.4 e §13), da mais barata para a que fala com a rede:
1. Perfil completo.
2. Artista contratável.
3. Horário pela **mesma** `inicioPermitido` da listagem. Sem a antecedência, ela distingue `antecedencia` de `horario_indisponivel`.
4. CEP: a UF da consulta prevalece. Divergente ou inexistente → `endereco_inconsistente`. Provedores fora → endereço declarado, com `cepConfirmado = false`.
5. UF excluída.
6. Store (idempotência, limite, ocupação).

Cachê e duração vêm sempre das condições do artista.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/registro.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { registrarNoConsole } from '../src/registro.js';

test('registrarNoConsole: uma linha JSON por evento, no canal do nível', t => {
  const erro = t.mock.method(console, 'error', () => {});
  const aviso = t.mock.method(console, 'warn', () => {});
  const info = t.mock.method(console, 'log', () => {});
  registrarNoConsole('erro', 'PAYOUT_SALDO_INSUFICIENTE', { repasseId: 'r1', tentativa: 2 });
  registrarNoConsole('aviso', 'TRANSICAO_IGNORADA');
  registrarNoConsole('info', 'CONTRATACAO_CONFIRMADA', { contratacaoId: 'c1' });
  assert.equal(erro.mock.callCount(), 1);
  assert.equal(aviso.mock.callCount(), 1);
  assert.equal(info.mock.callCount(), 1);
  const linha = JSON.parse(String(erro.mock.calls[0]?.arguments[0]));
  assert.deepEqual({ ...linha, momento: typeof linha.momento }, { momento: 'string', nivel: 'erro', evento: 'PAYOUT_SALDO_INSUFICIENTE', repasseId: 'r1', tentativa: 2 });
});
```

```ts
// backend/test/contratacao-visao.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { fimDoShow, visaoDoPagamento } from '../src/contratacao/visao.js';
import type { Cobranca, Contratacao, EstadoContratacao } from '../src/contratacao/tipos.js';

const contratacao = (estado: EstadoContratacao): Contratacao => ({
  id: 'c', contratanteId: 'a', artistaId: 'b', artistaNome: 'Ana', data: '2027-03-10', horaInicio: 20, inicioEm: new Date(), duracaoHoras: 2,
  cacheCentavos: 100_000, valores: null, estado, motivoEncerramento: null, reservadaAte: new Date(), criadaEm: new Date(), confirmadaEm: null,
  evento: { cep: '01001000', logradouro: 'R', numero: '1', complemento: null, bairro: 'B', cidade: 'C', uf: 'SP', codigoIbge: null, cepConfirmado: true, observacoes: null },
  contratante: { nome: 'Caio', email: 'c@x.example', telefone: null },
});
const cobranca = (campos: Partial<Cobranca>): Cobranca => ({
  id: 'k', contratacaoId: 'c', metodo: 'cartao', valorCentavos: 100_000, estado: 'pendente', mpPaymentId: 1, mpStatus: 'pending', mpStatusDetail: null,
  pixExpiraEm: null, pix: null, desafio: null, prazoEm: new Date(), limiteEm: new Date(), criadaEm: new Date(), ...campos,
});

test('fimDoShow atravessa a meia-noite', () => {
  assert.equal(fimDoShow(20, 2), '22:00');
  assert.equal(fimDoShow(23, 2), '01:00');
  assert.equal(fimDoShow(2, 3), '05:00');
});

test('visão do pagamento: o que o usuário vê em cada situação (Spec §11)', () => {
  const expira = new Date('2027-03-01T12:30:00Z');
  assert.deepEqual(visaoDoPagamento(contratacao('reservada'), null), { estado: 'reservada' });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ estado: 'criando' })), { estado: 'processando' });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ metodo: 'pix', pixExpiraEm: expira, pix: { qrCode: 'q', qrCodeBase64: 'b' } })),
    { estado: 'aguardando_pagamento', pix: { qrCode: 'q', qrCodeBase64: 'b', expiraEm: '2027-03-01T12:30:00.000Z' } });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ mpStatusDetail: 'pending_challenge', desafio: { url: 'u', creq: 'r' } })),
    { estado: 'aguardando_pagamento', desafio3ds: { url: 'u', creq: 'r' } });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ mpStatus: 'in_process' })), { estado: 'aguardando_pagamento', analise: true });
  assert.deepEqual(visaoDoPagamento(contratacao('reservada'), cobranca({ estado: 'recusada', mpStatus: 'rejected', mpStatusDetail: 'cc_rejected_bad_filled_security_code' })),
    { estado: 'reservada', recusa: { codigo: 'cc_rejected_bad_filled_security_code', mensagem: 'Confira o código de segurança do cartão.' } });
  assert.deepEqual(visaoDoPagamento(contratacao('encerrada'), cobranca({ estado: 'a_devolver' })), { estado: 'encerrada', devolucao: true });
  assert.deepEqual(visaoDoPagamento(contratacao('confirmada'), cobranca({ estado: 'aprovada' })), { estado: 'confirmada' });
});
```

```ts
// backend/test/contratacao-servico.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { hojeDaAgenda, horizonte, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { dividir } from '../src/contratacao/dinheiro.js';
import { criarContratacaoServico } from '../src/contratacao/servico.js';
import type { ArtistaContratavel, EntradaReserva } from '../src/contratacao/tipos.js';
import type { ResultadoCep } from '../src/endereco/cep.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';

const ARTISTA = randomUUID();
const OUTRO_ARTISTA = randomUUID();
const DATA = somarDias(hojeDaAgenda(new Date()), 40);
const CEP_SP: ResultadoCep = { ok: true, endereco: { cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', codigoIbge: '3550308' } };

function montar(opcoes: { cep?: ResultadoCep; ufsNaoAtendidas?: string[]; antecedenciaHoras?: number } = {}) {
  const store = criarContratacaoStoreFalso();
  store.definirArtista(ARTISTA, 'Ana Artista');
  store.definirArtista(OUTRO_ARTISTA, 'Outra');
  let cep = opcoes.cep ?? CEP_SP;
  const artista: ArtistaContratavel = {
    usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista',
    condicoes: { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: opcoes.antecedenciaHoras ?? 48, ufsNaoAtendidas: opcoes.ufsNaoAtendidas ?? [] },
  };
  const servico = criarContratacaoServico({
    store,
    condicoes: { porSlug: async slug => (slug === 'ana-artista' ? artista : null) },
    consultaCep: { consultar: async () => cep },
  });
  const contratante = (telefone: string | null = '11987654321', documento = true) => {
    const id = randomUUID();
    store.definirContratante(id, {
      nome: 'Caio Contratante', email: `${id}@teste.example`, telefone, documento: documento ? { tipo: 'cpf', cifrado: Buffer.from('x') } : null,
    });
    return id;
  };
  return { store, servico, contratante, mudarCep: (novo: ResultadoCep) => { cep = novo; } };
}

const entrada = (extra: Partial<EntradaReserva> = {}, evento: Partial<EntradaReserva['evento']> = {}): EntradaReserva => ({
  slug: 'ana-artista', data: DATA, inicio: '20:00', chaveIdempotencia: randomUUID(),
  evento: { cep: '01001000', logradouro: 'Praça da Sé', numero: '100', complemento: null, bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', observacoes: null, ...evento },
  ...extra,
});

test('reserva: perfil sem telefone ou sem documento → perfil_incompleto (nada reservado)', async () => {
  const { servico, store, contratante } = montar();
  for (const id of [contratante(null), contratante('11987654321', false)]) {
    assert.deepEqual(await servico.reservar(id, entrada()), { ok: false, motivo: 'perfil_incompleto' });
    assert.deepEqual(await store.listarDoContratante(id), []);
  }
});

test('reserva: artista não contratável → artista_nao_encontrado', async () => {
  const { servico, contratante } = montar();
  assert.deepEqual(await servico.reservar(contratante(), entrada({ slug: 'nao-existe' })), { ok: false, motivo: 'artista_nao_encontrado' });
});

test('reserva: horário fora da regra → horario_indisponivel; cedo demais → antecedencia', async () => {
  const { servico, contratante } = montar();
  const c = contratante();
  const indisponivel = { ok: false, motivo: 'horario_indisponivel' };
  assert.deepEqual(await servico.reservar(c, entrada({ inicio: '05:00' })), indisponivel, 'hora 05 não existe');
  assert.deepEqual(await servico.reservar(c, entrada({ inicio: '04:00' })), indisponivel, 'show de 2 h passaria das 04h');
  assert.deepEqual(await servico.reservar(c, entrada({ inicio: '20:30' })), indisponivel);
  assert.deepEqual(await servico.reservar(c, entrada({ data: '2027-02-30' })), indisponivel);
  assert.deepEqual(await servico.reservar(c, entrada({ data: somarDias(horizonte(hojeDaAgenda(new Date())), 1) })), indisponivel, 'além do horizonte');
  assert.deepEqual(await servico.reservar(c, entrada({ data: somarDias(hojeDaAgenda(new Date()), -1) })), indisponivel, 'no passado');
  const { servico: exigente, contratante: outro } = montar({ antecedenciaHoras: 2160 });
  assert.deepEqual(await exigente.reservar(outro(), entrada()), { ok: false, motivo: 'antecedencia' });
});

test('reserva: CEP confirma a UF; divergente ou inexistente → endereco_inconsistente; provedores fora → declarado', async () => {
  const { servico, store, contratante, mudarCep } = montar();
  const c = contratante();
  assert.deepEqual(await servico.reservar(c, entrada({}, { uf: 'RJ' })), { ok: false, motivo: 'endereco_inconsistente' });
  assert.deepEqual(await servico.reservar(c, entrada({}, { uf: 'XX' })), { ok: false, motivo: 'endereco_inconsistente' });
  mudarCep({ ok: false, motivo: 'nao_encontrado' });
  assert.deepEqual(await servico.reservar(c, entrada()), { ok: false, motivo: 'endereco_inconsistente' });
  mudarCep({ ok: false, motivo: 'indisponivel' });
  const declarado = await servico.reservar(c, entrada({}, { uf: 'rj' }));
  assert.ok(declarado.ok);
  const salvo = await store.buscar(declarado.id);
  assert.deepEqual([salvo?.evento.uf, salvo?.evento.cepConfirmado, salvo?.evento.codigoIbge], ['RJ', false, null]);
  mudarCep(CEP_SP);
  const confirmado = await servico.reservar(c, entrada({ inicio: '14:00' }));
  assert.ok(confirmado.ok);
  const evento = (await store.buscar(confirmado.id))?.evento;
  assert.deepEqual([evento?.uf, evento?.cepConfirmado, evento?.codigoIbge], ['SP', true, '3550308']);
});

test('reserva: UF excluída pelo artista → regiao_nao_atendida (mesmo com CEP fora do ar)', async () => {
  const { servico, contratante, mudarCep } = montar({ ufsNaoAtendidas: ['SP'] });
  assert.deepEqual(await servico.reservar(contratante(), entrada()), { ok: false, motivo: 'regiao_nao_atendida' });
  mudarCep({ ok: false, motivo: 'indisponivel' });
  assert.deepEqual(await servico.reservar(contratante(), entrada()), { ok: false, motivo: 'regiao_nao_atendida' });
});

test('reserva: valores e blocos vêm das condições do artista; idempotente pela chave', async () => {
  const { servico, store, contratante } = montar();
  const c = contratante();
  const pedido = entrada({ inicio: '23:00' });
  const primeira = await servico.reservar(c, pedido);
  assert.ok(primeira.ok && primeira.nova);
  assert.deepEqual(await servico.reservar(c, pedido), { ok: true, id: primeira.id, estado: 'reservada', nova: false });
  const salvo = await store.buscar(primeira.id);
  assert.deepEqual([salvo?.cacheCentavos, salvo?.duracaoHoras, salvo?.horaInicio], [100_000, 2, 23]);
  assert.equal(salvo?.inicioEm.getTime(), instanteDoBloco(DATA, 23).getTime());
  assert.deepEqual(store.ocupacoes(ARTISTA, DATA).map(o => o.hora), [0, 23], 'show de 23h às 01h');
});

test('reserva: horário já ocupado ou bloqueado → horario_indisponivel', async () => {
  const { servico, store, contratante } = montar();
  assert.ok((await servico.reservar(contratante(), entrada())).ok);
  assert.deepEqual(await servico.reservar(contratante(), entrada()), { ok: false, motivo: 'horario_indisponivel' });
  store.bloquear(ARTISTA, DATA, [15]);
  assert.deepEqual(await servico.reservar(contratante(), entrada({ inicio: '14:00' })), { ok: false, motivo: 'horario_indisponivel' });
});

test('ver e listar por papel: dono vê tudo; artista só confirmada e só a dele; outros → null', async () => {
  const { servico, store, contratante } = montar();
  const a = contratante();
  const b = contratante();
  const r = await servico.reservar(a, entrada({}, { observacoes: 'Portão lateral' }));
  assert.ok(r.ok);
  const doDono = await servico.ver({ id: a, papel: 'contratante' }, r.id);
  assert.deepEqual(doDono && 'pagamento' in doDono && [doDono.estado, doDono.inicio, doDono.fim, doDono.pagamento, doDono.valores], ['reservada', '20:00', '22:00', { estado: 'reservada' }, null]);
  assert.equal(await servico.ver({ id: b, papel: 'contratante' }, r.id), null);
  assert.equal(await servico.ver({ id: ARTISTA, papel: 'artista' }, r.id), null, 'artista não vê reserva');
  const preparo = await store.prepararCobranca({ contratacaoId: r.id, contratanteId: a, metodo: 'pix', valores: { forma: 'metade', ...dividir(100_000, 'metade') } });
  assert.ok(preparo.ok);
  await store.aplicarPagamento({ cobrancaId: preparo.cobranca.id, classe: 'aprovado', mpPaymentId: 1, mpStatus: 'approved', mpStatusDetail: 'accredited', pix: null, desafio: null });
  assert.deepEqual(await servico.ver({ id: ARTISTA, papel: 'artista' }, r.id), {
    id: r.id, estado: 'confirmada', data: DATA, inicio: '20:00', fim: '22:00', duracaoHoras: 2,
    evento: { cep: '01001000', logradouro: 'Praça da Sé', numero: '100', complemento: null, bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', observacoes: 'Portão lateral' },
    contratante: { nome: 'Caio Contratante', email: `${a}@teste.example`, telefone: '11987654321' },
    valores: { forma: 'metade', cacheCentavos: 100_000, parcelaPagaCentavos: 50_000, restanteCentavos: 50_000, repasseCentavos: 35_000 },
  });
  assert.equal(await servico.ver({ id: OUTRO_ARTISTA, papel: 'artista' }, r.id), null);
  assert.deepEqual(await servico.listar({ id: ARTISTA, papel: 'artista' }), [
    { id: r.id, estado: 'confirmada', contratante: { nome: 'Caio Contratante' }, data: DATA, inicio: '20:00', fim: '22:00', cidade: 'São Paulo', uf: 'SP' },
  ]);
  assert.deepEqual(await servico.listar({ id: a, papel: 'contratante' }), [
    { id: r.id, estado: 'confirmada', artista: { nome: 'Ana Artista' }, data: DATA, inicio: '20:00', fim: '22:00', analise: false, devolucao: false },
  ]);
  assert.deepEqual(await servico.listar({ id: b, papel: 'contratante' }), []);
});

test('abandonar: só a própria reserva; libera o horário', async () => {
  const { servico, store, contratante } = montar();
  const a = contratante();
  const r = await servico.reservar(a, entrada());
  assert.ok(r.ok);
  await servico.abandonar(contratante(), r.id);
  assert.equal((await store.buscar(r.id))?.estado, 'reservada');
  await servico.abandonar(a, r.id);
  assert.equal((await store.buscar(r.id))?.motivoEncerramento, 'abandonada');
  assert.deepEqual(store.ocupacoes(ARTISTA, DATA), []);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/registro.test.ts test/contratacao-visao.test.ts test/contratacao-servico.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND`.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/registro.ts
/**
 * Logs estruturados, uma linha JSON por evento (Spec §11, observabilidade). Os valores só podem ser primitivos e
 * levam apenas ids, estados e códigos: nunca token, segredo, chave Pix, documento, telefone, e-mail ou endereço (Spec §16).
 */
export type NivelDeRegistro = 'info' | 'aviso' | 'erro';
export type DadosDeRegistro = Record<string, string | number | boolean | null>;
export type Registrar = (nivel: NivelDeRegistro, evento: string, dados?: DadosDeRegistro) => void;

export const registrarNoConsole: Registrar = (nivel, evento, dados = {}) => {
  const linha = JSON.stringify({ momento: new Date().toISOString(), nivel, evento, ...dados });
  if (nivel === 'erro') console.error(linha);
  else if (nivel === 'aviso') console.warn(linha);
  else console.log(linha);
};
```

```ts
// backend/src/contratacao/visao.ts
import { rotuloDaHora } from '../agenda/janela.js';
import { emAnalise, mensagemDeRecusa } from './status-mp.js';
import type {
  Cobranca, Contratacao, ContratacaoDoArtista, ContratacaoDoContratante, EventoVisivel, ItemDoArtista, ItemDoContratante, VisaoDoPagamento,
} from './tipos.js';

/**
 * O que cada papel vê de uma contratação (Spec §11 "o que o usuário vê", §14.1 e §16). Funções puras: nenhuma
 * regra de dinheiro (os valores já vêm fotografados) e nenhum dado além do que a Spec libera para o papel.
 */
export const fimDoShow = (horaInicio: number, duracaoHoras: number) => rotuloDaHora((horaInicio + duracaoHoras) % 24);

const eventoVisivel = ({ codigoIbge: _ibge, cepConfirmado: _confirmado, ...evento }: Contratacao['evento']): EventoVisivel => ({ ...evento });

/** Estado do pagamento a partir da ÚLTIMA cobrança: processando, QR do Pix, desafio 3DS, análise, recusa ou devolução. */
export function visaoDoPagamento(c: Contratacao, cobranca: Cobranca | null): VisaoDoPagamento {
  if (!cobranca) return { estado: c.estado };
  if (cobranca.estado === 'criando') return { estado: 'processando' };
  const visao: VisaoDoPagamento = { estado: c.estado };
  if (cobranca.estado === 'pendente') {
    if (cobranca.pix && cobranca.pixExpiraEm) visao.pix = { ...cobranca.pix, expiraEm: cobranca.pixExpiraEm.toISOString() };
    if (cobranca.desafio) visao.desafio3ds = { ...cobranca.desafio };
    if (cobranca.mpStatus !== null && emAnalise(cobranca.mpStatus)) visao.analise = true;
  }
  if (cobranca.estado === 'recusada' && c.estado === 'reservada') {
    visao.recusa = { codigo: cobranca.mpStatusDetail ?? 'recusado', mensagem: mensagemDeRecusa(cobranca.mpStatusDetail) };
  }
  if (cobranca.estado === 'a_devolver' || cobranca.estado === 'devolvida') visao.devolucao = true;
  return visao;
}

export function paraContratante(c: Contratacao, cobranca: Cobranca | null): ContratacaoDoContratante {
  return {
    id: c.id, estado: c.estado, artista: { nome: c.artistaNome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), duracaoHoras: c.duracaoHoras,
    evento: eventoVisivel(c.evento), cacheCentavos: c.cacheCentavos,
    valores: c.valores && { forma: c.valores.forma, parcela1Centavos: c.valores.parcela1Centavos, restanteCentavos: c.valores.restanteCentavos },
    pagamento: visaoDoPagamento(c, cobranca),
  };
}

/** Só confirmada; null em qualquer outro estado (o artista não vê reservas nem pagamentos em andamento). */
export function paraArtista(c: Contratacao): ContratacaoDoArtista | null {
  if (c.estado !== 'confirmada' || !c.valores) return null;
  return {
    id: c.id, estado: 'confirmada',
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), duracaoHoras: c.duracaoHoras,
    evento: eventoVisivel(c.evento), contratante: { ...c.contratante },
    valores: {
      forma: c.valores.forma, cacheCentavos: c.cacheCentavos, parcelaPagaCentavos: c.valores.parcela1Centavos,
      restanteCentavos: c.valores.restanteCentavos, repasseCentavos: c.valores.repasseCentavos,
    },
  };
}

export function itemDoContratante(c: Contratacao, cobranca: Cobranca | null): ItemDoContratante {
  const pagamento = visaoDoPagamento(c, cobranca);
  return {
    id: c.id, estado: pagamento.estado, artista: { nome: c.artistaNome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras),
    analise: pagamento.analise === true, devolucao: pagamento.devolucao === true,
  };
}

export function itemDoArtista(c: Contratacao): ItemDoArtista {
  return {
    id: c.id, estado: 'confirmada', contratante: { nome: c.contratante.nome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), cidade: c.evento.cidade, uf: c.evento.uf,
  };
}
```

```ts
// backend/src/contratacao/servico.ts
import { dataValida, hojeDaAgenda, instanteDoBloco } from '../agenda/datas.js';
import { inicioPermitido } from '../agenda/inicios.js';
import { blocosDoShow, horaDoRotulo } from '../agenda/janela.js';
import type { ConsultaCep } from '../endereco/cep.js';
import { UFS } from '../prospeccao/geografia.js';
import type { ContratacaoServico, ContratacaoStore, CondicoesServico, EntradaReserva, EventoDaContratacao, FalhaReserva } from './tipos.js';
import { itemDoArtista, itemDoContratante, paraArtista, paraContratante } from './visao.js';

interface Dependencias {
  store: ContratacaoStore;
  /** Artista público e com condições (Task 16). */
  condicoes: Pick<CondicoesServico, 'porSlug'>;
  consultaCep: ConsultaCep;
  relogio?: () => Date;
}

/** A disponibilidade real (bloqueios e ocupações) é decidida por ocupar(), dentro da transação do store. */
const SEM_INDISPONIVEIS: ReadonlySet<number> = new Set();
const falha = (motivo: FalhaReserva) => ({ ok: false, motivo }) as const;

/** UF da consulta prevalece; CEP inexistente ou UF divergente = inconsistente; provedores fora = endereço declarado (Spec §13). */
async function confirmarEndereco(consulta: ConsultaCep, e: EntradaReserva['evento']): Promise<EventoDaContratacao | null> {
  const uf = e.uf.trim().toUpperCase();
  if (!UFS.includes(uf)) return null;
  const declarado = {
    cep: e.cep, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cidade: e.cidade, uf,
    observacoes: e.observacoes,
  };
  const resultado = await consulta.consultar(e.cep);
  if (resultado.ok) {
    if (resultado.endereco.uf !== uf) return null;
    return { ...declarado, cep: resultado.endereco.cep, codigoIbge: resultado.endereco.codigoIbge, cepConfirmado: true };
  }
  return resultado.motivo === 'indisponivel' ? { ...declarado, codigoIbge: null, cepConfirmado: false } : null;
}

export function criarContratacaoServico({ store, condicoes, consultaCep, relogio = () => new Date() }: Dependencias): ContratacaoServico {
  return {
    async reservar(contratanteId, entrada) {
      const contratante = await store.dadosDoContratante(contratanteId);
      if (!contratante?.documento || !contratante.telefone) return falha('perfil_incompleto');
      const artista = await condicoes.porSlug(entrada.slug);
      if (!artista) return falha('artista_nao_encontrado');
      const { cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas } = artista.condicoes;
      const hora = horaDoRotulo(entrada.inicio);
      const horas = hora === null ? null : blocosDoShow(hora, duracaoHoras);
      if (hora === null || !horas || !dataValida(entrada.data)) return falha('horario_indisponivel');
      const agora = relogio();
      const regra = { duracaoHoras, antecedenciaHoras, agora, hoje: hojeDaAgenda(agora) };
      // A mesma regra da listagem (agenda/inicios.ts); sem antecedência ela separa "cedo demais" de "fora da janela/horizonte".
      if (!inicioPermitido(entrada.data, hora, SEM_INDISPONIVEIS, regra)) {
        return falha(inicioPermitido(entrada.data, hora, SEM_INDISPONIVEIS, { ...regra, antecedenciaHoras: 0 }) ? 'antecedencia' : 'horario_indisponivel');
      }
      const evento = await confirmarEndereco(consultaCep, entrada.evento);
      if (!evento) return falha('endereco_inconsistente');
      if (ufsNaoAtendidas.includes(evento.uf)) return falha('regiao_nao_atendida');
      // Cachê e duração vêm das condições do artista; nada de valor vem do cliente.
      return store.reservar({
        contratanteId, artistaId: artista.usuarioId, chaveIdempotencia: entrada.chaveIdempotencia, data: entrada.data, horaInicio: hora, horas,
        inicioEm: instanteDoBloco(entrada.data, hora), duracaoHoras, cacheCentavos, antecedenciaHoras, evento,
      });
    },

    async abandonar(contratanteId, contratacaoId) {
      await store.abandonar(contratanteId, contratacaoId);
    },

    async ver(usuario, contratacaoId) {
      const c = await store.buscar(contratacaoId);
      if (!c) return null;
      if (usuario.papel === 'contratante' && c.contratanteId === usuario.id) return paraContratante(c, await store.ultimaCobranca(c.id));
      if (usuario.papel === 'artista' && c.artistaId === usuario.id) return paraArtista(c);
      return null;
    },

    async listar(usuario) {
      if (usuario.papel === 'contratante') return (await store.listarDoContratante(usuario.id)).map(i => itemDoContratante(i.contratacao, i.cobranca));
      if (usuario.papel === 'artista') return (await store.listarDoArtista(usuario.id)).map(itemDoArtista);
      return [];
    },
  };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/registro.test.ts test/contratacao-visao.test.ts test/contratacao-servico.test.ts && npm run typecheck`
Expected: PASS (1 + 2 + 9 testes); typecheck sem erros.

### Task 28: Serviço de pagamento (Mercado Pago)

**Files:**
- Create: `backend/test/fakes-mp.ts`, `backend/src/contratacao/pagamento.ts`
- Test: `backend/test/contratacao-pagamento.test.ts`

Fluxo (Spec §9.3):
1. `prepararCobranca` (transação 1).
2. Só se a cobrança for **nova**, chamada ao MP fora de transação, com `X-Idempotency-Key = cobranca.id`. O documento é decifrado só nesse ponto. O IP vai só no Pix.
3. `aplicarPagamento` (transação 2).
4. Resposta montada pela visão a partir do estado gravado.

Tratamento das falhas:
- **Erro transitório:** a cobrança fica `criando` (`processando`), com log `COBRANCA_CRIACAO_INCERTA`; o reconciliador (E8) reenvia com a mesma chave.
- **Erro definitivo (4xx):** tratado como recusa.
- **Status desconhecido do MP:** sem transição, com log de aviso.

`aplicarDoMp` é o único caminho de um `PagamentoMp` até o store (resposta síncrona, webhook e, na E8, reconciliador).

- [x] **Step 1: Write the failing test**

```ts
// backend/test/fakes-mp.ts
import { criarSimuladorMercadoPago, type SimuladorMercadoPago } from '../src/mercadopago/simulador.js';
import type { CorpoPagamentoMp, GatewayMercadoPago } from '../src/mercadopago/tipos.js';

type Metodo = keyof GatewayMercadoPago;

/**
 * Gateway falso programável: o simulador (mesmo contrato e mesmos tokens/chaves) mais registro das chamadas e falhas
 * injetadas. `falhar` lança ANTES de chegar ao MP; `falharDepois` executa e perde a resposta (timeout depois do aceite).
 * Não é *.test.ts.
 */
export interface GatewayFalso extends SimuladorMercadoPago {
  readonly chamadas: Array<{ metodo: Metodo; argumentos: unknown[] }>;
  readonly corpos: CorpoPagamentoMp[];
  falhar(metodo: Metodo, erro: Error): void;
  falharDepois(metodo: Metodo, erro: Error): void;
  quantas(metodo: Metodo): number;
}

export function criarGatewayFalso(): GatewayFalso {
  const simulador = criarSimuladorMercadoPago();
  const chamadas: Array<{ metodo: Metodo; argumentos: unknown[] }> = [];
  const corpos: CorpoPagamentoMp[] = [];
  const antes = new Map<Metodo, Error[]>();
  const depois = new Map<Metodo, Error[]>();
  const enfileirar = (fila: Map<Metodo, Error[]>, metodo: Metodo, erro: Error) => fila.set(metodo, [...(fila.get(metodo) ?? []), erro]);
  async function executar<T>(metodo: Metodo, argumentos: unknown[], real: () => Promise<T>): Promise<T> {
    chamadas.push({ metodo, argumentos });
    const erroAntes = antes.get(metodo)?.shift();
    if (erroAntes) throw erroAntes;
    const resultado = await real();
    const erroDepois = depois.get(metodo)?.shift();
    if (erroDepois) throw erroDepois;
    return resultado;
  }
  return {
    chamadas,
    corpos,
    falhar: (metodo, erro) => { enfileirar(antes, metodo, erro); },
    falharDepois: (metodo, erro) => { enfileirar(depois, metodo, erro); },
    quantas: metodo => chamadas.filter(c => c.metodo === metodo).length,
    criarPagamento(corpo, opcoes) {
      corpos.push(structuredClone(corpo));
      return executar('criarPagamento', [opcoes], () => simulador.criarPagamento(corpo, opcoes));
    },
    consultarPagamento: id => executar('consultarPagamento', [id], () => simulador.consultarPagamento(id)),
    buscarPagamentoPorReferencia: referencia => executar('buscarPagamentoPorReferencia', [referencia], () => simulador.buscarPagamentoPorReferencia(referencia)),
    cancelarPagamento: id => executar('cancelarPagamento', [id], () => simulador.cancelarPagamento(id)),
    estornarPagamento: (id, idempotencia) => executar('estornarPagamento', [id, idempotencia], () => simulador.estornarPagamento(id, idempotencia)),
    criarPayout: pedido => executar('criarPayout', [{ ...pedido }], () => simulador.criarPayout(pedido)),
    consultarTransacaoPayout: (payoutId, transacaoId) =>
      executar('consultarTransacaoPayout', [payoutId, transacaoId], () => simulador.consultarTransacaoPayout(payoutId, transacaoId)),
    definirStatus: (id, status, statusDetail) => simulador.definirStatus(id, status, statusDetail),
  };
}
```

```ts
// backend/test/contratacao-pagamento.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { blocosDoShow } from '../src/agenda/janela.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import type { EntradaPagamento, EventoDaContratacao } from '../src/contratacao/tipos.js';
import { TOKENS_SIMULADOS } from '../src/mercadopago/simulador.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import type { DadosDeRegistro, NivelDeRegistro } from '../src/registro.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';

const ARTISTA = randomUUID();
const DATA = somarDias(hojeDaAgenda(new Date()), 40);
const CPF = '52998224725';
const EMAIL = 'caio.contratante@teste.example';
const EVENTO: EventoDaContratacao = {
  cep: '01001000', logradouro: 'Praça da Sé', numero: '100', complemento: null, bairro: 'Sé', cidade: 'São Paulo', uf: 'SP',
  codigoIbge: '3550308', cepConfirmado: true, observacoes: 'Portão lateral',
};

async function montar() {
  const cifra = criarCifra(randomBytes(32));
  const prontos: string[] = [];
  const store = criarContratacaoStoreFalso({
    ganchos: { criar: async () => ({ id: `repasse-${prontos.length + 1}`, pronto: true }), reter: async () => 'retido' },
  });
  const gateway = criarGatewayFalso();
  const logs: Array<{ nivel: NivelDeRegistro; evento: string; dados: DadosDeRegistro }> = [];
  const servico = criarPagamentoServico({
    store, gateway, cifra,
    registrar: (nivel, evento, dados = {}) => { logs.push({ nivel, evento, dados }); },
    aposConfirmar: id => { prontos.push(id); },
  });
  store.definirArtista(ARTISTA, 'Ana Artista');
  const contratante = randomUUID();
  store.definirContratante(contratante, {
    nome: 'Caio de Souza Contratante', email: EMAIL, telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar(CPF, contratante) },
  });
  const reservar = async (inicio = 20) => {
    const r = await store.reservar({
      contratanteId: contratante, artistaId: ARTISTA, chaveIdempotencia: randomUUID(), data: DATA, horaInicio: inicio, horas: blocosDoShow(inicio, 2) ?? [],
      inicioEm: instanteDoBloco(DATA, inicio), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
    });
    if (!r.ok) return assert.fail(r.motivo);
    return r.id;
  };
  return { store, gateway, servico, logs, prontos, contratante, reservar, cifra };
}
const pix: EntradaPagamento = { forma: 'total', metodo: 'pix', deviceId: 'device-123' };
const cartao = (token: string, forma: 'total' | 'metade' = 'total'): EntradaPagamento =>
  ({ forma, metodo: 'cartao', token, paymentMethodId: 'master', issuerId: '24', deviceId: null });
const IP = { ip: '203.0.113.7' };

test('Pix: cria no MP com a chave = id da cobrança, devolve o QR e repete sem nova chamada', async () => {
  const { servico, gateway, store, contratante, reservar } = await montar();
  const id = await reservar();
  const r = await servico.pagar(contratante, id, pix, IP);
  assert.ok(r.ok);
  assert.equal(r.pagamento.estado, 'aguardando_pagamento');
  assert.ok(r.pagamento.pix?.qrCode && r.pagamento.pix.qrCodeBase64 && !Number.isNaN(Date.parse(r.pagamento.pix.expiraEm)));
  const cobranca = await store.ultimaCobranca(id);
  assert.deepEqual(gateway.chamadas[0], { metodo: 'criarPagamento', argumentos: [{ idempotencia: cobranca?.id, deviceId: 'device-123' }] });
  const corpo = gateway.corpos[0];
  assert.equal(corpo?.transaction_amount, 1000);
  assert.equal(corpo?.external_reference, cobranca?.id);
  assert.deepEqual(corpo?.payer.identification, { type: 'CPF', number: CPF }, 'documento decifrado só para o MP');
  assert.equal(corpo?.additional_info.ip_address, '203.0.113.7');
  assert.equal(corpo?.payment_method_id, 'pix');
  assert.ok(corpo?.date_of_expiration);
  const repetido = await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.aprovar), IP);
  assert.deepEqual(repetido, r, 'duplo clique: mesma cobrança, nenhuma chamada nova');
  assert.equal(gateway.quantas('criarPagamento'), 1);
});

test('Pix pago: o webhook reconsulta, confirma e aciona o repasse pronto uma vez', async () => {
  const { servico, gateway, store, contratante, reservar, prontos } = await montar();
  const id = await reservar();
  await servico.pagar(contratante, id, pix, IP);
  const mpId = (await store.ultimaCobranca(id))?.mpPaymentId;
  assert.ok(mpId);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  assert.equal(await servico.processarNotificacao(mpId), 'aplicado');
  assert.equal(await servico.processarNotificacao(mpId), 'aplicado', 'repetido: aplicado sem efeito');
  assert.equal((await store.buscar(id))?.estado, 'confirmada');
  assert.deepEqual(prontos, ['repasse-1']);
});

test('cartão aprovado à vista confirma na hora; metade cobra ceil(cachê/2) e fotografa os valores', async () => {
  const { servico, gateway, store, contratante, reservar } = await montar();
  const id = await reservar();
  const r = await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.aprovar, 'metade'), IP);
  assert.deepEqual(r, { ok: true, pagamento: { estado: 'confirmada' } });
  const corpo = gateway.corpos[0];
  assert.equal(corpo?.transaction_amount, 500);
  assert.deepEqual([corpo?.installments, corpo?.three_d_secure_mode, corpo?.binary_mode, corpo?.additional_info.ip_address], [1, 'optional', false, undefined]);
  const valores = (await store.buscar(id))?.valores;
  assert.deepEqual(valores, { forma: 'metade', parcela1Centavos: 50_000, restanteCentavos: 50_000, comissaoPercentual: 15, comissaoCentavos: 15_000, repasseCentavos: 35_000 });
});

test('cartão recusado: volta a reservada com a mensagem do motivo e aceita outra tentativa', async () => {
  const { servico, contratante, reservar } = await montar();
  const id = await reservar();
  const recusa = await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.recusar), IP);
  assert.deepEqual(recusa, { ok: true, pagamento: { estado: 'reservada', recusa: { codigo: 'cc_rejected_insufficient_amount', mensagem: 'Saldo ou limite insuficiente no cartão.' } } });
  assert.deepEqual(await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.aprovar), IP), { ok: true, pagamento: { estado: 'confirmada' } });
});

test('3DS e análise: desafio no retorno; resultado só pela consulta ao MP', async () => {
  const { servico, gateway, store, contratante, reservar } = await montar();
  const id = await reservar();
  const desafio = await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.desafio3ds), IP);
  assert.ok(desafio.ok && desafio.pagamento.desafio3ds?.creq && desafio.pagamento.estado === 'aguardando_pagamento');
  const mpId = (await store.ultimaCobranca(id))?.mpPaymentId;
  assert.ok(mpId);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  await servico.processarNotificacao(mpId);
  assert.equal((await store.buscar(id))?.estado, 'confirmada');

  const id2 = await reservar(8);
  const analise = await servico.pagar(contratante, id2, cartao(TOKENS_SIMULADOS.analise), IP);
  assert.deepEqual(analise, { ok: true, pagamento: { estado: 'aguardando_pagamento', analise: true } });
});

test('falha incerta na criação: fica processando, sem nova chamada no clique seguinte, com log COBRANCA_CRIACAO_INCERTA', async () => {
  const { servico, gateway, store, contratante, reservar, logs } = await montar();
  const id = await reservar();
  gateway.falhar('criarPagamento', new ErroMercadoPago('transitorio', null, 'timeout'));
  assert.deepEqual(await servico.pagar(contratante, id, pix, IP), { ok: true, pagamento: { estado: 'processando' } });
  assert.deepEqual(await servico.pagar(contratante, id, pix, IP), { ok: true, pagamento: { estado: 'processando' } });
  assert.equal(gateway.quantas('criarPagamento'), 1);
  assert.equal((await store.ultimaCobranca(id))?.estado, 'criando');
  assert.ok(logs.some(l => l.nivel === 'erro' && l.evento === 'COBRANCA_CRIACAO_INCERTA'));
});

test('erro definitivo na criação: recusa genérica e contratação reaberta', async () => {
  const { servico, gateway, contratante, reservar } = await montar();
  const id = await reservar();
  gateway.falhar('criarPagamento', new ErroMercadoPago('definitivo', 400, 'bad request'));
  assert.deepEqual(await servico.pagar(contratante, id, pix, IP), {
    ok: true, pagamento: { estado: 'reservada', recusa: { codigo: 'recusado', mensagem: 'O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.' } },
  });
});

test('pagar: contratação de outro → nao_encontrada; perfil sem telefone → perfil_incompleto; abandonada → estado_invalido', async () => {
  const { servico, store, contratante, reservar } = await montar();
  const id = await reservar();
  assert.deepEqual(await servico.pagar(randomUUID(), id, pix, IP), { ok: false, motivo: 'nao_encontrada' });
  assert.deepEqual(await servico.pagar(contratante, randomUUID(), pix, IP), { ok: false, motivo: 'nao_encontrada' });
  await store.abandonar(contratante, id);
  assert.deepEqual(await servico.pagar(contratante, id, pix, IP), { ok: false, motivo: 'estado_invalido' });
  store.definirContratante(contratante, { nome: 'Caio', email: EMAIL, telefone: null, documento: null });
  assert.deepEqual(await servico.pagar(contratante, await reservar(8), pix, IP), { ok: false, motivo: 'perfil_incompleto' });
});

test('notificação de pagamento desconhecido ou de outra referência → desconhecido, sem efeito', async () => {
  const { servico, gateway, contratante, reservar } = await montar();
  assert.equal(await servico.processarNotificacao(999_999), 'desconhecido');
  await servico.pagar(contratante, await reservar(), pix, IP);
  const corpo = gateway.corpos[0];
  assert.ok(corpo);
  const alheio = await gateway.criarPagamento({ ...corpo, external_reference: 'pedido-de-outro-sistema' }, { idempotencia: randomUUID(), deviceId: null });
  assert.equal(await servico.processarNotificacao(alheio.id), 'desconhecido');
  const desconhecida = await gateway.criarPagamento({ ...corpo, external_reference: randomUUID() }, { idempotencia: randomUUID(), deviceId: null });
  assert.equal(await servico.processarNotificacao(desconhecida.id), 'desconhecido');
});

test('logs não contêm dados pessoais nem token (critério 20)', async () => {
  const { servico, gateway, store, contratante, reservar, logs } = await montar();
  const id = await reservar();
  await servico.pagar(contratante, id, cartao(TOKENS_SIMULADOS.recusar), IP);
  gateway.falhar('criarPagamento', new ErroMercadoPago('transitorio', 503, 'indisponível'));
  await servico.pagar(contratante, id, pix, IP);
  const outra = await reservar(8);
  await servico.pagar(contratante, outra, cartao(TOKENS_SIMULADOS.aprovar), IP);
  const mpId = (await store.ultimaCobranca(outra))?.mpPaymentId;
  if (mpId) { gateway.definirStatus(mpId, 'refunded', 'refunded'); await servico.processarNotificacao(mpId); }
  assert.ok(logs.length >= 4);
  const texto = JSON.stringify(logs);
  for (const proibido of [CPF, EMAIL, '11987654321', '987654321', TOKENS_SIMULADOS.recusar, TOKENS_SIMULADOS.aprovar, 'Praça da Sé', '01001000', '203.0.113.7', 'Caio']) {
    assert.ok(!texto.includes(proibido), `log com ${proibido}`);
  }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-pagamento.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`contratacao/pagamento.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/pagamento.ts
import { montarCorpoPagamento, type DadosDaCobrancaMp } from '../mercadopago/corpo.js';
import { ErroMercadoPago, type GatewayMercadoPago, type PagamentoMp } from '../mercadopago/tipos.js';
import type { Cifra } from '../perfil/cifra.js';
import { registrarNoConsole, type Registrar } from '../registro.js';
import { dividir } from './dinheiro.js';
import { classificarPagamento } from './status-mp.js';
import type {
  Cobranca, Contratacao, ContratacaoStore, DadosDoContratante, EntradaPagamento, FalhaPagamento, PagamentoServico, ResultadoAplicacao,
} from './tipos.js';
import { visaoDoPagamento } from './visao.js';

interface Dependencias {
  store: ContratacaoStore;
  gateway: GatewayMercadoPago;
  /** Mesma cifra do perfil: o documento só é aberto aqui, para o `payer` do MP. */
  cifra: Cifra;
  registrar?: Registrar;
  /** Depois do COMMIT, quando a confirmação deixou um repasse pronto (a E7 liga o processador de repasses). Não pode lançar. */
  aposConfirmar?: (repasseId: string) => void;
}

/** external_reference das nossas cobranças (= cobranca.id). Outro formato não é nosso e nem chega ao SQL. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const falha = (motivo: FalhaPagamento) => ({ ok: false, motivo }) as const;

export function criarPagamentoServico({ store, gateway, cifra, registrar = registrarNoConsole, aposConfirmar = () => {} }: Dependencias): PagamentoServico {
  /** Logs e efeitos depois do COMMIT (Spec §9.4 passo 5 e §11). Só ids, estados e códigos. */
  function depoisDeAplicar(cobrancaId: string, mpPaymentId: number | null, r: ResultadoAplicacao) {
    const dados = { cobrancaId, contratacaoId: r.contratacaoId, mpPaymentId, efeito: r.efeito };
    switch (r.efeito) {
      case 'confirmada':
        registrar('info', 'CONTRATACAO_CONFIRMADA', { ...dados, repasseId: r.repasse?.id ?? null });
        if (r.repasse?.pronto) {
          try { aposConfirmar(r.repasse.id); } catch { registrar('erro', 'REPASSE_ACIONAMENTO_FALHOU', { ...dados, repasseId: r.repasse.id }); }
        }
        return;
      case 'a_devolver': return registrar('aviso', 'COBRANCA_A_DEVOLVER', dados);
      case 'outro_pagamento': return registrar('erro', 'PAGAMENTO_EXTRA_NA_COBRANCA', dados);
      case 'sem_efeito': return registrar('aviso', 'TRANSICAO_IGNORADA', dados);
      case 'devolvida':
      case 'contestada':
        if (r.retencao === 'ja_enviado') return registrar('erro', 'REPASSE_APOS_ESTORNO', dados);
        return registrar('aviso', 'COBRANCA_ESTORNADA', { ...dados, retencao: r.retencao });
      default: return registrar('info', 'COBRANCA_ATUALIZADA', dados);
    }
  }

  /** Único caminho de um status do MP até o store. */
  async function aplicar(cobrancaId: string, pagamento: PagamentoMp): Promise<ResultadoAplicacao | null> {
    const classe = classificarPagamento(pagamento.status, pagamento.statusDetail);
    if (classe === 'desconhecido') {
      registrar('aviso', 'PAGAMENTO_STATUS_DESCONHECIDO', { cobrancaId, mpPaymentId: pagamento.id, status: pagamento.status });
      return null;
    }
    const resultado = await store.aplicarPagamento({
      cobrancaId, classe, mpPaymentId: pagamento.id, mpStatus: pagamento.status, mpStatusDetail: pagamento.statusDetail,
      pix: pagamento.pix && { qrCode: pagamento.pix.qrCode, qrCodeBase64: pagamento.pix.qrCodeBase64 }, desafio: pagamento.desafio3ds,
    });
    if (resultado) depoisDeAplicar(cobrancaId, pagamento.id, resultado);
    return resultado;
  }

  /** Chamada ao MP FORA de transação (Spec §9.3). Incerteza = a cobrança fica `criando` para o reconciliador (E8). */
  async function criarNoMp(cobranca: Cobranca, c: Contratacao, contratante: DadosDoContratante, entrada: EntradaPagamento, ip: string | null) {
    const { documento, telefone } = contratante;
    if (!documento || !telefone) throw new Error('Contratante sem documento ou telefone.');
    let metodo: DadosDaCobrancaMp['metodo'];
    if (entrada.metodo === 'cartao') metodo = { tipo: 'cartao', token: entrada.token, paymentMethodId: entrada.paymentMethodId, issuerId: entrada.issuerId };
    else if (cobranca.pixExpiraEm) metodo = { tipo: 'pix', expiraEm: cobranca.pixExpiraEm }; // vencimento gravado pelo relógio do banco
    else throw new Error('Cobrança Pix sem vencimento.');
    const corpo = montarCorpoPagamento({
      cobrancaId: cobranca.id, contratacaoId: c.id, valorCentavos: cobranca.valorCentavos, parcela: entrada.forma,
      artistaNome: c.artistaNome, data: c.data, inicioEm: c.inicioEm, duracaoHoras: c.duracaoHoras,
      pagador: {
        email: contratante.email, nome: contratante.nome, documento: { tipo: documento.tipo, numero: cifra.decifrar(documento.cifrado, c.contratanteId) },
        telefone, cadastradoEm: contratante.criadoEm, primeiraCompra: contratante.confirmadas === 0, ultimaCompra: contratante.ultimaConfirmacao,
        ip: entrada.metodo === 'pix' ? ip : null, // ip_address vale para transferência (Spec §12)
      },
      metodo,
    });
    let pagamento: PagamentoMp;
    try {
      pagamento = await gateway.criarPagamento(corpo, { idempotencia: cobranca.id, deviceId: entrada.deviceId });
    } catch (erro) {
      const dados = { cobrancaId: cobranca.id, contratacaoId: c.id };
      if (erro instanceof ErroMercadoPago && erro.tipo === 'definitivo') {
        // 4xx: o MP não criou o pagamento; repetir igual não adianta. Volta a `reservada` como uma recusa.
        registrar('aviso', 'COBRANCA_RECUSADA_NA_CRIACAO', { ...dados, status: erro.status });
        const r = await store.aplicarPagamento({ cobrancaId: cobranca.id, classe: 'recusado', mpPaymentId: null, mpStatus: null, mpStatusDetail: null, pix: null, desafio: null });
        if (r) depoisDeAplicar(cobranca.id, null, r);
        return;
      }
      registrar('erro', 'COBRANCA_CRIACAO_INCERTA', dados);
      return;
    }
    await aplicar(cobranca.id, pagamento);
  }

  async function aplicarDoMp(pagamento: PagamentoMp) {
    const referencia = pagamento.externalReference;
    if (!referencia || !UUID.test(referencia)) return null;
    return aplicar(referencia.toLowerCase(), pagamento);
  }

  return {
    async pagar(contratanteId, contratacaoId, entrada, { ip }) {
      const c = await store.buscar(contratacaoId);
      if (!c || c.contratanteId !== contratanteId) return falha('nao_encontrada');
      const contratante = await store.dadosDoContratante(contratanteId);
      if (!contratante?.documento || !contratante.telefone) return falha('perfil_incompleto');
      // Valores sempre do servidor (dinheiro.ts), fotografados com a cobrança.
      const valores = { forma: entrada.forma, ...dividir(c.cacheCentavos, entrada.forma) };
      const preparo = await store.prepararCobranca({ contratacaoId, contratanteId, metodo: entrada.metodo, valores });
      if (!preparo.ok) return falha(preparo.motivo);
      if (preparo.nova) await criarNoMp(preparo.cobranca, c, contratante, entrada, ip);
      const atual = await store.buscar(contratacaoId);
      if (!atual) return falha('nao_encontrada');
      return { ok: true, pagamento: visaoDoPagamento(atual, await store.ultimaCobranca(contratacaoId)) };
    },

    async processarNotificacao(mpPaymentId) {
      const pagamento = await gateway.consultarPagamento(mpPaymentId); // falha de rede → 500 e o MP reenvia
      if (!pagamento) return 'desconhecido';
      return (await aplicarDoMp(pagamento)) ? 'aplicado' : 'desconhecido';
    },

    aplicarDoMp,
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-pagamento.test.ts && npm run typecheck`
Expected: PASS (10 testes); typecheck sem erros.

### Task 29: Rotas de reserva, pagamento, consulta e abandono

**Files:**
- Modify: `backend/src/auth/rotas.ts`, `backend/src/contratacao/rotas.ts`, `backend/src/server.ts`
- Test: `backend/test/contratacao-http.test.ts`

Contratos da Spec §14.1, com erros `{erro, codigo}`.
- **Validação:** `:id` só UUID; caso contrário, 404. Recurso de outro usuário → 404.
- **Corpo:** reserva e pagamento usam `z.object` (e não `strictObject`), então um valor enviado pelo cliente é **descartado** (Spec §17).
- **Limites por usuário:** reservas e pagamentos têm limite próprio.
- **Abandonar:** responde 204 sempre (beacon).
- **IP do Pix:** usa `ipDoCliente`, agora exportado: o `X-Forwarded-For` só vale com `X-Proxy-Secret`.
- **Listas:** `GET /contratacoes` devolve `{contratacoes: [...]}`.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contratacao-http.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { hojeDaAgenda, somarDias } from '../src/agenda/datas.js';
import { criarLimitador, type Limitador } from '../src/auth/limites.js';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { criarContratacaoServico } from '../src/contratacao/servico.js';
import type { ArtistaContratavel } from '../src/contratacao/tipos.js';
import { TOKENS_SIMULADOS } from '../src/mercadopago/simulador.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { createHandler } from '../src/server.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';

const ARTISTA = randomUUID();
const OUTRO_ARTISTA = randomUUID();
const A = randomUUID();
const B = randomUUID();
const SESSOES: Record<string, UsuarioPublico> = {
  ['a'.repeat(43)]: { id: A, nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
  ['b'.repeat(43)]: { id: B, nome: 'Bia', email: 'bia@teste.example', papel: 'contratante' },
  ['c'.repeat(43)]: { id: ARTISTA, nome: 'Ana Artista', email: 'ana@teste.example', papel: 'artista' },
  ['d'.repeat(43)]: { id: OUTRO_ARTISTA, nome: 'Outra', email: 'outra@teste.example', papel: 'artista' },
};
type Letra = 'a' | 'b' | 'c' | 'd';
const cookie = (letra: Letra) => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};
const DATA = somarDias(hojeDaAgenda(new Date()), 40);
const SEGREDO_PROXY = 'segredo-do-proxy-de-teste-123';

async function iniciar(opcoes: { ufsNaoAtendidas?: string[]; limiteReservas?: Limitador; limitePagamentos?: Limitador } = {}) {
  const cifra = criarCifra(randomBytes(32));
  const store = criarContratacaoStoreFalso();
  store.definirArtista(ARTISTA, 'Ana Artista');
  for (const [id, nome] of [[A, 'Caio Contratante'], [B, 'Bia Contratante']] as const) {
    store.definirContratante(id, { nome, email: `${nome.split(' ')[0]?.toLowerCase()}@teste.example`, telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar('52998224725', id) } });
  }
  const artista: ArtistaContratavel = {
    usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista',
    condicoes: { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: opcoes.ufsNaoAtendidas ?? [] },
  };
  const gateway = criarGatewayFalso();
  const servico = criarContratacaoServico({
    store, condicoes: { porSlug: async slug => (slug === 'ana-artista' ? artista : null) },
    consultaCep: { consultar: async () => ({ ok: false, motivo: 'indisponivel' }) },
  });
  const pagamento = criarPagamentoServico({ store, gateway, cifra, registrar: () => {} });
  const server = createServer(createHandler({
    auth, segredoProxy: SEGREDO_PROXY,
    contratacao: { servico, pagamento, limiteReservas: opcoes.limiteReservas, limitePagamentos: opcoes.limitePagamentos },
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const pedir = (metodo: string, caminho: string, opcoesPedido: { cookie?: Letra; json?: unknown; cabecalhos?: Record<string, string> } = {}) => fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(opcoesPedido.cookie ? { Cookie: cookie(opcoesPedido.cookie) } : {}),
      ...(opcoesPedido.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...opcoesPedido.cabecalhos,
    },
    body: opcoesPedido.json !== undefined ? JSON.stringify(opcoesPedido.json) : undefined,
  });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { pedir, fechar, store, gateway };
}

const reserva = (extra: Record<string, unknown> = {}, evento: Record<string, unknown> = {}) => ({
  slug: 'ana-artista', data: DATA, inicio: '20:00', chaveIdempotencia: randomUUID(),
  evento: { cep: '01001000', logradouro: 'Praça da Sé', numero: '100', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', ...evento },
  ...extra,
});
const corpoDe = async <T>(resposta: Response) => (await resposta.json()) as T;
const PIX = { forma: 'total', metodo: 'pix', deviceId: 'dispositivo-1' };

test('contratações HTTP: sessão e papel', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  assert.equal((await pedir('POST', '/contratacoes', { json: reserva() })).status, 401);
  assert.equal((await pedir('POST', '/contratacoes', { cookie: 'c', json: reserva() })).status, 403, 'artista não contrata');
  assert.equal((await pedir('GET', '/contratacoes')).status, 401);
  assert.equal((await pedir('POST', `/contratacoes/${randomUUID()}/pagamento`, { cookie: 'c', json: PIX })).status, 403);
  assert.equal((await pedir('POST', `/contratacoes/${randomUUID()}/abandonar`, { cookie: 'c' })).status, 403);
});

test('reserva: 201 nova, 200 repetida, valor do cliente ignorado, corpo inválido 400', async t => {
  const { pedir, fechar, store } = await iniciar();
  t.after(fechar);
  const corpo = reserva({ cacheCentavos: 1, valorCentavos: 1 });
  const primeira = await pedir('POST', '/contratacoes', { cookie: 'a', json: corpo });
  assert.equal(primeira.status, 201);
  const { id, estado } = await corpoDe<{ id: string; estado: string }>(primeira);
  assert.equal(estado, 'reservada');
  const repetida = await pedir('POST', '/contratacoes', { cookie: 'a', json: corpo });
  assert.equal(repetida.status, 200);
  assert.deepEqual(await repetida.json(), { id, estado: 'reservada' });
  assert.equal((await store.buscar(id))?.cacheCentavos, 100_000, 'cachê das condições do artista');
  const invalidos = [reserva({ chaveIdempotencia: 'x' }), reserva({}, { cep: '01001-000' }), reserva({}, { numero: '' }), reserva({}, { observacoes: 'x'.repeat(1001) }), { slug: 'ana-artista' }];
  for (const invalido of invalidos) {
    const resposta = await pedir('POST', '/contratacoes', { cookie: 'b', json: invalido });
    assert.equal(resposta.status, 400, JSON.stringify(invalido));
    assert.equal((await corpoDe<{ codigo: string }>(resposta)).codigo, 'dados_invalidos');
  }
  assert.equal((await pedir('POST', '/contratacoes', { cookie: 'b', cabecalhos: { 'Content-Type': 'text/plain' } })).status, 415);
});

test('reserva: códigos de recusa (Spec §14.1) com a mensagem exata de região', async t => {
  const { pedir, fechar, store } = await iniciar({ ufsNaoAtendidas: ['RJ'] });
  t.after(fechar);
  const regiao = await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva({}, { uf: 'RJ' }) });
  assert.equal(regiao.status, 422);
  assert.deepEqual(await regiao.json(), { erro: 'No momento o show desse artista está indisponível na sua região.', codigo: 'regiao_nao_atendida' });
  const casos: Array<[Record<string, unknown>, number, string]> = [
    [reserva({ data: somarDias(hojeDaAgenda(new Date()), 1), inicio: '06:00' }), 422, 'antecedencia'],
    [reserva({ inicio: '05:00' }), 409, 'horario_indisponivel'],
    [reserva({ slug: 'nao-existe' }), 404, 'artista_nao_encontrado'],
  ];
  for (const [corpo, status, codigo] of casos) {
    const resposta = await pedir('POST', '/contratacoes', { cookie: 'a', json: corpo });
    assert.deepEqual([resposta.status, (await corpoDe<{ codigo: string }>(resposta)).codigo], [status, codigo]);
  }
  assert.equal((await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva() })).status, 201);
  const ocupado = await pedir('POST', '/contratacoes', { cookie: 'b', json: reserva() });
  assert.deepEqual([ocupado.status, (await corpoDe<{ codigo: string }>(ocupado)).codigo], [409, 'horario_indisponivel']);
  store.definirContratante(B, { nome: 'Bia', email: 'bia@teste.example', telefone: null, documento: null });
  const perfil = await pedir('POST', '/contratacoes', { cookie: 'b', json: reserva({ inicio: '08:00' }) });
  assert.deepEqual([perfil.status, (await corpoDe<{ codigo: string }>(perfil)).codigo], [409, 'perfil_incompleto']);
});

test('pagamento, consulta e lista: só o dono paga e vê; o artista só vê confirmada', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const { id } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva() }));
  assert.equal((await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'b', json: PIX })).status, 404, 'de outro contratante');
  assert.equal((await pedir('POST', '/contratacoes/nao-e-uuid/pagamento', { cookie: 'a', json: PIX })).status, 404);
  assert.equal((await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: { forma: 'tudo', metodo: 'pix' } })).status, 400);
  assert.equal((await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: { forma: 'total', metodo: 'cartao' } })).status, 400, 'cartão sem token');
  const pix = await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: PIX });
  assert.equal(pix.status, 200);
  const visao = await corpoDe<{ estado: string; pix?: { qrCode: string } }>(pix);
  assert.equal(visao.estado, 'aguardando_pagamento');
  assert.ok(visao.pix?.qrCode);
  const detalhe = await corpoDe<{ pagamento: { pix?: unknown } }>(await pedir('GET', `/contratacoes/${id}`, { cookie: 'a' }));
  assert.ok(detalhe.pagamento.pix);
  assert.equal((await pedir('GET', `/contratacoes/${id}`, { cookie: 'b' })).status, 404);
  assert.equal((await pedir('GET', `/contratacoes/${id}`, { cookie: 'c' })).status, 404, 'artista não vê pagamento em andamento');
  assert.equal((await pedir('GET', '/contratacoes/nao-e-uuid', { cookie: 'a' })).status, 404);

  const { id: id2 } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva({ inicio: '08:00' }) }));
  const cartao = { forma: 'metade', metodo: 'cartao', token: TOKENS_SIMULADOS.aprovar, paymentMethodId: 'master', issuerId: '24' };
  assert.deepEqual(await (await pedir('POST', `/contratacoes/${id2}/pagamento`, { cookie: 'a', json: cartao })).json(), { estado: 'confirmada' });
  const doArtista = await pedir('GET', `/contratacoes/${id2}`, { cookie: 'c' });
  assert.equal(doArtista.status, 200);
  const confirmada = await corpoDe<{ contratante: { telefone: string }; valores: { repasseCentavos: number } }>(doArtista);
  assert.deepEqual([confirmada.contratante.telefone, confirmada.valores.repasseCentavos], ['11987654321', 35_000]);
  assert.equal((await pedir('GET', `/contratacoes/${id2}`, { cookie: 'd' })).status, 404, 'outro artista');
  const listaArtista = await corpoDe<{ contratacoes: Array<{ id: string }> }>(await pedir('GET', '/contratacoes', { cookie: 'c' }));
  assert.deepEqual(listaArtista.contratacoes.map(c => c.id), [id2]);
  const listaDono = await corpoDe<{ contratacoes: Array<{ id: string }> }>(await pedir('GET', '/contratacoes', { cookie: 'a' }));
  assert.deepEqual(new Set(listaDono.contratacoes.map(c => c.id)), new Set([id, id2]));
  assert.deepEqual(await (await pedir('GET', '/contratacoes', { cookie: 'b' })).json(), { contratacoes: [] });
});

test('abandonar: 204 sempre; só tem efeito na reserva do próprio contratante', async t => {
  const { pedir, fechar, store } = await iniciar();
  t.after(fechar);
  const { id } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva() }));
  assert.equal((await pedir('POST', `/contratacoes/${id}/abandonar`, { cookie: 'b' })).status, 204);
  assert.equal((await store.buscar(id))?.estado, 'reservada');
  assert.equal((await pedir('POST', '/contratacoes/qualquer/abandonar', { cookie: 'a' })).status, 204);
  const resposta = await pedir('POST', `/contratacoes/${id}/abandonar`, { cookie: 'a', cabecalhos: { 'Content-Type': 'text/plain' } });
  assert.equal(resposta.status, 204);
  assert.equal((await store.buscar(id))?.motivoEncerramento, 'abandonada');
});

test('limites por usuário: reservas e pagamentos → 429 com Retry-After', async t => {
  const { pedir, fechar } = await iniciar({ limiteReservas: criarLimitador(2, 60_000), limitePagamentos: criarLimitador(1, 60_000) });
  t.after(fechar);
  const { id } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva() }));
  await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva({ inicio: '08:00' }) });
  const bloqueada = await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva({ inicio: '11:00' }) });
  assert.equal(bloqueada.status, 429);
  assert.ok(Number(bloqueada.headers.get('retry-after')) > 0);
  assert.equal((await pedir('POST', '/contratacoes', { cookie: 'b', json: reserva({ inicio: '14:00' }) })).status, 201, 'limite é por usuário');
  await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: PIX });
  assert.equal((await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: PIX })).status, 429);
});

test('IP do Pix: X-Forwarded-For só vale com o segredo do proxy', async t => {
  const { pedir, fechar, gateway } = await iniciar();
  t.after(fechar);
  const { id } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'a', json: reserva() }));
  await pedir('POST', `/contratacoes/${id}/pagamento`, { cookie: 'a', json: PIX, cabecalhos: { 'X-Forwarded-For': '198.51.100.9' } });
  assert.notEqual(gateway.corpos[0]?.additional_info.ip_address, '198.51.100.9', 'sem segredo: IP do socket');
  const { id: id2 } = await corpoDe<{ id: string }>(await pedir('POST', '/contratacoes', { cookie: 'b', json: reserva({ inicio: '08:00' }) }));
  await pedir('POST', `/contratacoes/${id2}/pagamento`, {
    cookie: 'b', json: PIX, cabecalhos: { 'X-Forwarded-For': '198.51.100.9', 'X-Proxy-Secret': SEGREDO_PROXY },
  });
  assert.equal(gateway.corpos[1]?.additional_info.ip_address, '198.51.100.9');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-http.test.ts`
Expected: FAIL (`contratacao` não existe em `Dependencias`; as rotas respondem 404).

- [x] **Step 3: Write minimal implementation**

Em `backend/src/auth/rotas.ts`, exporte a função existente (sem mudar o corpo):

```ts
export function ipDoCliente(request: IncomingMessage, segredoProxy: string | undefined) {
```

Em `backend/src/contratacao/rotas.ts`, troque os imports por:

```ts
import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { z } from 'zod';
import type { FalhaDeMes } from '../agenda/tipos.js';
import { criarLimitador, type Limitador } from '../auth/limites.js';
import { exigirSessao, ipDoCliente } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { descartarCorpo, json, lerCorpoJson } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import type { CondicoesServico, ContratacaoServico, FalhaCondicoes, FalhaPagamento, FalhaReserva, PagamentoServico } from './tipos.js';
```

e acrescente ao fim do arquivo:

```ts
// ---------------------------------------------------------------------------
// Reservas, pagamento e consultas (E6; Spec §14.1)
// ---------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const obrigatorio = (maximo: number) => z.string().trim().min(1).max(maximo);
const opcional = (maximo: number) => z.string().trim().max(maximo).nullish().transform(v => v || null);

// z.object (e não strictObject): campos extras, como um valor enviado pelo cliente, são descartados (Spec §17).
const ReservaSchema = z.object({
  slug: z.string().max(80),
  data: z.string().max(10),
  inicio: z.string().max(5),
  chaveIdempotencia: z.string().regex(UUID).transform(v => v.toLowerCase()),
  evento: z.object({
    cep: z.string().regex(/^\d{8}$/),
    logradouro: obrigatorio(120), numero: obrigatorio(20), complemento: opcional(80),
    bairro: obrigatorio(80), cidade: obrigatorio(80), uf: z.string().trim().length(2), observacoes: opcional(1000),
  }),
});
const forma = z.enum(['total', 'metade']);
const deviceId = z.string().trim().max(200).nullish().transform(v => v || null);
const PagamentoSchema = z.discriminatedUnion('metodo', [
  z.object({ metodo: z.literal('pix'), forma, deviceId }),
  z.object({
    metodo: z.literal('cartao'), forma, deviceId,
    token: z.string().trim().min(1).max(200), paymentMethodId: z.string().trim().min(1).max(50), issuerId: opcional(20),
  }),
]);

const HORARIO_PERDIDO = 'Este horário acabou de ser reservado por outra pessoa. Escolha outro horário.';
const PERFIL_INCOMPLETO = 'Complete seu perfil com CPF/CNPJ e telefone para contratar.';
const ERROS_RESERVA: Record<FalhaReserva, [number, string]> = {
  perfil_incompleto: [409, PERFIL_INCOMPLETO],
  artista_nao_encontrado: [404, 'Artista não encontrado.'],
  horario_indisponivel: [409, HORARIO_PERDIDO],
  antecedencia: [422, 'Este horário não respeita a antecedência mínima do artista. Escolha outro horário.'],
  regiao_nao_atendida: [422, 'No momento o show desse artista está indisponível na sua região.'],
  endereco_inconsistente: [422, 'O CEP não corresponde ao endereço informado. Confira o CEP e o estado.'],
  limite_de_reservas: [429, 'Você já tem pagamentos em andamento. Conclua-os ou aguarde antes de reservar outro horário.'],
};
const ERROS_PAGAMENTO: Record<FalhaPagamento, [number, string]> = {
  nao_encontrada: [404, 'Contratação não encontrada.'],
  estado_invalido: [409, 'Esta contratação não aceita pagamento agora. Recarregue a página.'],
  horario_indisponivel: [409, HORARIO_PERDIDO],
  perfil_incompleto: [409, PERFIL_INCOMPLETO],
};

export interface OpcoesDaContratacao {
  /** Mesmo segredo das rotas de autenticação: só com ele o X-Forwarded-For vale como IP (antifraude do Pix). */
  segredoProxy?: string;
  limiteReservas?: Limitador;
  limitePagamentos?: Limitador;
}

export function rotasDaContratacao(
  auth: AuthHttp, contratacao: ContratacaoServico, pagamento: PagamentoServico, opcoes: OpcoesDaContratacao = {},
): Array<[string, Metodos]> {
  const limiteReservas = opcoes.limiteReservas ?? criarLimitador(20, 10 * 60_000);
  const limitePagamentos = opcoes.limitePagamentos ?? criarLimitador(20, 10 * 60_000);
  const contratante = (request: IncomingMessage, response: ServerResponse) => exigirSessao(auth, request, response, 'contratante');
  /** Limite por usuário (Spec §8.4). false = já respondeu 429. */
  const dentroDoLimite = (limite: Limitador, usuarioId: string, response: ServerResponse) => {
    const espera = limite.espera(usuarioId);
    if (espera > 0) {
      json(response, 429, { erro: 'Muitas tentativas. Aguarde um pouco e tente de novo.', codigo: 'limite' }, { 'Retry-After': String(espera) });
      return false;
    }
    limite.registrar(usuarioId);
    return true;
  };
  const recusar = (response: ServerResponse, [status, erro]: [number, string], codigo: string) => json(response, status, { erro, codigo });
  const naoEncontrada = (response: ServerResponse) => recusar(response, ERROS_PAGAMENTO.nao_encontrada, 'nao_encontrada');

  const reservar: Manipulador = async (request, response) => {
    const usuario = await contratante(request, response);
    if (!usuario || !dentroDoLimite(limiteReservas, usuario.id, response)) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = ReservaSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Confira a data, o horário e o endereço do evento.', codigo: 'dados_invalidos' });
    const resultado = await contratacao.reservar(usuario.id, dados.data);
    if (!resultado.ok) return recusar(response, ERROS_RESERVA[resultado.motivo], resultado.motivo);
    json(response, resultado.nova ? 201 : 200, { id: resultado.id, estado: resultado.estado });
  };

  const pagar: Manipulador = async (request, response, parametros) => {
    const usuario = await contratante(request, response);
    if (!usuario) return;
    const id = parametros.id ?? '';
    if (!UUID.test(id)) { descartarCorpo(request); return naoEncontrada(response); }
    if (!dentroDoLimite(limitePagamentos, usuario.id, response)) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = PagamentoSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Escolha a forma e o meio de pagamento.', codigo: 'dados_invalidos' });
    const ip = ipDoCliente(request, opcoes.segredoProxy);
    const resultado = await pagamento.pagar(usuario.id, id.toLowerCase(), dados.data, { ip: isIP(ip) ? ip : null });
    if (!resultado.ok) return recusar(response, ERROS_PAGAMENTO[resultado.motivo], resultado.motivo);
    json(response, 200, resultado.pagamento);
  };

  const ver: Manipulador = async (request, response, parametros) => {
    const usuario = await exigirSessao(auth, request, response, ['contratante', 'artista']);
    if (!usuario) return;
    const id = parametros.id ?? '';
    const visao = UUID.test(id) ? await contratacao.ver(usuario, id.toLowerCase()) : null;
    if (!visao) return naoEncontrada(response);
    json(response, 200, visao);
  };

  const listar: Manipulador = async (request, response) => {
    const usuario = await exigirSessao(auth, request, response, ['contratante', 'artista']);
    if (!usuario) return;
    json(response, 200, { contratacoes: await contratacao.listar(usuario) });
  };

  /** sendBeacon no pagehide (Spec §8.5): sem corpo útil; 204 sempre, com ou sem efeito. */
  const abandonar: Manipulador = async (request, response, parametros) => {
    descartarCorpo(request);
    const usuario = await contratante(request, response);
    if (!usuario) return;
    const id = parametros.id ?? '';
    if (UUID.test(id)) await contratacao.abandonar(usuario.id, id.toLowerCase());
    if (!response.writableEnded) response.writeHead(204, { 'Cache-Control': 'no-store' }).end();
  };

  return [
    ['/contratacoes', { GET: listar, POST: reservar }],
    ['/contratacoes/:id', { GET: ver }],
    ['/contratacoes/:id/pagamento', { POST: pagar }],
    ['/contratacoes/:id/abandonar', { POST: abandonar }],
  ];
}
```

Em `backend/src/server.ts`:
- troque `import { rotasDasCondicoes } from './contratacao/rotas.js';` por `import { rotasDaContratacao, rotasDasCondicoes } from './contratacao/rotas.js';`;
- troque `import type { CondicoesServico } from './contratacao/tipos.js';` por `import type { CondicoesServico, ContratacaoServico, PagamentoServico } from './contratacao/tipos.js';`;
- acrescente em `Dependencias`, depois de `endereco?: ...`:

```ts
  /** Sem isto, reservas, pagamento e consultas de contratações não existem (404). */
  contratacao?: { servico: ContratacaoServico; pagamento: PagamentoServico; limiteReservas?: Limitador; limitePagamentos?: Limitador };
```

- e em `createHandler`, depois da linha `if (deps.endereco) ...`:

```ts
  if (deps.contratacao) {
    const { servico, pagamento, limiteReservas, limitePagamentos } = deps.contratacao;
    rotas.push(...rotasDaContratacao(deps.auth, servico, pagamento, { segredoProxy: deps.segredoProxy, limiteReservas, limitePagamentos }));
  }
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-http.test.ts test/auth-http.test.ts test/condicoes-http.test.ts && npm run typecheck`
Expected: PASS (os 7 testes novos e os existentes de auth e condições inalterados); typecheck sem erros.

### Task 30: Webhook do Mercado Pago

**Files:**
- Create: `backend/src/contratacao/rotas-webhook.ts`
- Modify: `backend/src/server.ts`
- Test: `backend/test/webhook-mp-http.test.ts`

Spec §10.4:
1. O corpo é descartado.
2. A assinatura é verificada (`verificarAssinaturaWebhook`, Task 6) com `data.id` da query, `x-request-id` e tolerância de 10 min. Se for inválida: 401 e log `WEBHOOK_ASSINATURA_INVALIDA`, sem consultar nada.
3. Se `type` não for `payment` ou o id não for numérico seguro: 200, sem efeito.
4. Caso contrário, `processarNotificacao` reconsulta o MP e aplica. A resposta é 200 depois do COMMIT.
5. Qualquer falha gera log `WEBHOOK_FALHOU` e 500 (o MP reenvia).

A deduplicação é pelo efeito: transições condicionais e índices únicos.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/webhook-mp-http.test.ts
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import type { AuthHttp } from '../src/auth/tipos.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { montarManifesto } from '../src/mercadopago/assinatura.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import type { DadosDeRegistro } from '../src/registro.js';
import { createHandler } from '../src/server.js';
import { EVENTO } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';

const SEGREDO = randomBytes(32).toString('hex'); // fictício, gerado no teste
const AGORA = new Date();
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async () => null,
};

function assinar(dataId: string, requestId: string, ts = Math.floor(AGORA.getTime() / 1000), segredo = SEGREDO) {
  const v1 = createHmac('sha256', segredo).update(montarManifesto(dataId, requestId, String(ts))).digest('hex');
  return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId };
}

async function iniciar() {
  const cifra = criarCifra(randomBytes(32));
  const store = criarContratacaoStoreFalso();
  const gateway = criarGatewayFalso();
  const logs: Array<{ evento: string; dados: DadosDeRegistro }> = [];
  const registrar = (_nivel: string, evento: string, dados: DadosDeRegistro = {}) => { logs.push({ evento, dados }); };
  const pagamento = criarPagamentoServico({ store, gateway, cifra, registrar });
  const artista = randomUUID();
  const contratante = randomUUID();
  store.definirArtista(artista, 'Ana');
  store.definirContratante(contratante, { nome: 'Caio', email: 'caio@teste.example', telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar('52998224725', contratante) } });
  const data = somarDias(hojeDaAgenda(new Date()), 40);
  const r = await store.reservar({
    contratanteId: contratante, artistaId: artista, chaveIdempotencia: randomUUID(), data, horaInicio: 20, horas: [20, 21],
    inicioEm: instanteDoBloco(data, 20), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
  });
  assert.ok(r.ok);
  await pagamento.pagar(contratante, r.id, { forma: 'total', metodo: 'pix', deviceId: null }, { ip: null });
  const mpId = (await store.ultimaCobranca(r.id))?.mpPaymentId;
  assert.ok(mpId);
  const server = createServer(createHandler({ auth, webhookMp: { pagamento, segredo: SEGREDO, relogio: () => AGORA, registrar } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const notificar = (dataId: string, cabecalhos: Record<string, string>, tipo = 'payment') =>
    fetch(`${base}/webhooks/mercadopago?data.id=${dataId}&type=${tipo}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...cabecalhos },
      body: JSON.stringify({ action: 'payment.updated', data: { id: dataId }, type: tipo }),
    });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { notificar, fechar, store, gateway, logs, contratacaoId: r.id, mpId };
}

test('webhook assinado: reconsulta o MP e confirma; repetido não duplica', async t => {
  const { notificar, fechar, store, gateway, contratacaoId, mpId } = await iniciar();
  t.after(fechar);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  const resposta = await notificar(String(mpId), assinar(String(mpId), 'req-1'));
  assert.equal(resposta.status, 200);
  assert.equal((await store.buscar(contratacaoId))?.estado, 'confirmada');
  assert.equal((await notificar(String(mpId), assinar(String(mpId), 'req-2'))).status, 200);
  assert.equal(gateway.quantas('consultarPagamento'), 2, 'sempre reconsulta: o corpo é só pista');
});

test('webhook sem assinatura, adulterado, com outro id ou velho → 401 sem efeito e com log', async t => {
  const { notificar, fechar, store, gateway, logs, contratacaoId, mpId } = await iniciar();
  t.after(fechar);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  const id = String(mpId);
  const velho = Math.floor(AGORA.getTime() / 1000) - 11 * 60;
  const invalidas: Array<Record<string, string>> = [
    {},
    { ...assinar(id, 'req-1'), 'x-request-id': 'req-outro' },
    assinar(String(mpId + 1), 'req-1'),
    assinar(id, 'req-1', velho),
    assinar(id, 'req-1', undefined, randomBytes(32).toString('hex')),
  ];
  for (const cabecalhos of invalidas) assert.equal((await notificar(id, cabecalhos)).status, 401);
  assert.equal(gateway.quantas('consultarPagamento'), 0);
  assert.equal((await store.buscar(contratacaoId))?.estado, 'aguardando_pagamento');
  assert.equal(logs.filter(l => l.evento === 'WEBHOOK_ASSINATURA_INVALIDA').length, invalidas.length);
});

test('webhook de outro tópico ou pagamento desconhecido → 200 sem efeito', async t => {
  const { notificar, fechar, gateway } = await iniciar();
  t.after(fechar);
  assert.equal((await notificar('123', assinar('123', 'req-1'), 'merchant_order')).status, 200);
  assert.equal(gateway.quantas('consultarPagamento'), 0);
  assert.equal((await notificar('999999999', assinar('999999999', 'req-2'))).status, 200);
});

test('webhook com falha na consulta ao MP → 500 (o MP reenvia) e o reenvio aplica', async t => {
  const { notificar, fechar, store, gateway, contratacaoId, mpId } = await iniciar();
  t.after(fechar);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  gateway.falhar('consultarPagamento', new ErroMercadoPago('transitorio', 503, 'indisponível'));
  assert.equal((await notificar(String(mpId), assinar(String(mpId), 'req-1'))).status, 500);
  assert.equal((await store.buscar(contratacaoId))?.estado, 'aguardando_pagamento');
  assert.equal((await notificar(String(mpId), assinar(String(mpId), 'req-2'))).status, 200);
  assert.equal((await store.buscar(contratacaoId))?.estado, 'confirmada');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/webhook-mp-http.test.ts`
Expected: FAIL (`webhookMp` não existe em `Dependencias`; 404).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/contratacao/rotas-webhook.ts
import type { IncomingMessage } from 'node:http';
import { descartarCorpo, json } from '../http.js';
import { verificarAssinaturaWebhook } from '../mercadopago/assinatura.js';
import { registrarNoConsole, type Registrar } from '../registro.js';
import type { Manipulador, Metodos } from '../roteador.js';
import type { PagamentoServico } from './tipos.js';

export interface OpcoesDoWebhook {
  /** MP_WEBHOOK_SECRET (assinatura secreta do painel). */
  segredo: string;
  relogio?: () => Date;
  registrar?: Registrar;
}

const cabecalho = (request: IncomingMessage, nome: string) => {
  const valor = request.headers[nome];
  return typeof valor === 'string' ? valor : undefined;
};
/** Só ids do MP vão para o log; um x-request-id fora do formato vira null. */
const idDeRequisicao = (valor: string | undefined) => (valor && /^[\w-]{1,100}$/.test(valor) ? valor : null);

/**
 * POST /webhooks/mercadopago (Spec §10.4). O corpo é só pista e é descartado: a assinatura cobre data.id da query,
 * x-request-id e ts; o pagamento é RECONSULTADO no MP e aplicado pelo serviço. 200 só depois do COMMIT;
 * falha na consulta ou no banco sobe como 500 (o MP reenvia; o reconciliador também cobre).
 */
export function rotasDoWebhook(pagamento: Pick<PagamentoServico, 'processarNotificacao'>, opcoes: OpcoesDoWebhook): Array<[string, Metodos]> {
  const { segredo, relogio = () => new Date(), registrar = registrarNoConsole } = opcoes;

  const receber: Manipulador = async (request, response) => {
    descartarCorpo(request);
    const consulta = new URL(request.url ?? '/', 'http://local').searchParams;
    const dataId = consulta.get('data.id') ?? undefined;
    const xRequestId = cabecalho(request, 'x-request-id');
    const requestId = idDeRequisicao(xRequestId);
    const valida = verificarAssinaturaWebhook({ xSignature: cabecalho(request, 'x-signature'), xRequestId, dataId, segredo, agora: relogio() });
    if (!valida) {
      registrar('aviso', 'WEBHOOK_ASSINATURA_INVALIDA');
      return json(response, 401, { erro: 'Assinatura inválida.' });
    }
    const id = dataId !== undefined && /^\d{1,20}$/.test(dataId) ? Number(dataId) : Number.NaN;
    if (consulta.get('type') !== 'payment' || !Number.isSafeInteger(id)) {
      registrar('info', 'WEBHOOK_IGNORADO', { requestId, tipo: consulta.get('type')?.slice(0, 32) ?? null });
      return json(response, 200, { recebido: true });
    }
    let resultado: 'aplicado' | 'desconhecido';
    try {
      resultado = await pagamento.processarNotificacao(id);
    } catch (erro) {
      registrar('erro', 'WEBHOOK_FALHOU', { requestId, mpPaymentId: id });
      throw erro; // createHandler responde 500
    }
    registrar('info', 'WEBHOOK_PROCESSADO', { requestId, mpPaymentId: id, resultado });
    json(response, 200, { recebido: true });
  };

  return [['/webhooks/mercadopago', { POST: receber }]];
}
```

Em `backend/src/server.ts`:
- acrescente `import { rotasDoWebhook, type OpcoesDoWebhook } from './contratacao/rotas-webhook.js';`;
- em `Dependencias`, depois de `contratacao?: ...`:

```ts
  /** Sem isto, o webhook do Mercado Pago não existe (404). */
  webhookMp?: { pagamento: Pick<PagamentoServico, 'processarNotificacao'> } & OpcoesDoWebhook;
```

- em `createHandler`, depois do bloco `if (deps.contratacao) { ... }`:

```ts
  if (deps.webhookMp) rotas.push(...rotasDoWebhook(deps.webhookMp.pagamento, deps.webhookMp));
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/webhook-mp-http.test.ts && npm run typecheck`
Expected: PASS (4 testes); typecheck sem erros.

### Task 31: Concorrência real no PostgreSQL

**Files:**
- Modify: `backend/test/contratacao-pg.test.ts`

Os testes da Spec §17 ("Reserva dupla", "Confirmação e repasse duplicados") executados contra o banco, com `Promise.all` real. A disputa reserva × bloqueio manual (`substituirDia`) já é provada em `agenda-ocupacoes-pg.test.ts` (Task 9), com o mesmo `ocupar()`. A readquisição ao pagar depois de 30 min e a ocupação vencida reaproveitada sem reconciliador estão no contrato (Task 26).

- [x] **Step 1: Write the tests**

Em `backend/test/contratacao-pg.test.ts`, acrescente aos imports `import { dividir } from '../src/contratacao/dinheiro.js';` e troque o import do contrato por:

```ts
import { ajudantes, CACHE, criarGanchosDeTeste, verificarStoreDaContratacao, type AmbienteDoStore } from './contrato-store-contratacao.js';
```

Depois do subteste "E6 store: contrato...", troque o comentário `// E6 (Tasks 26 e 31) e E7 acrescentam subtestes aqui, antes do finally.` por:

```ts
    // E6 (Task 31): concorrência real (Spec §17, "Reserva dupla" e "Confirmação e repasse duplicados").
    const aj = ajudantes(store);
    await t.test('concorrência: 8 contratantes disputam o mesmo horário → exatamente 1 reserva', async () => {
      const artista = await ambiente.novoArtista();
      const contratantes = await Promise.all(Array.from({ length: 8 }, () => ambiente.novoContratante()));
      const resultados = await Promise.all(contratantes.map(c => store.reservar(aj.pedido(c, artista))));
      const vencedoras = resultados.flatMap(r => (r.ok ? [r.id] : []));
      assert.equal(vencedoras.length, 1);
      assert.ok(resultados.every(r => r.ok || r.motivo === 'horario_indisponivel'));
      assert.deepEqual((await ambiente.ocupacoes(artista, aj.data)).map(o => o.contratacaoId), [vencedoras[0], vencedoras[0]]);
    });

    await t.test('concorrência: shows sobrepostos parcialmente em paralelo → 1 vence', async () => {
      const artista = await ambiente.novoArtista();
      const [a, b, c] = await Promise.all([ambiente.novoContratante(), ambiente.novoContratante(), ambiente.novoContratante()]);
      const resultados = await Promise.all([
        store.reservar(aj.pedido(a, artista, { horaInicio: 20, duracaoHoras: 3 })), // 20, 21, 22
        store.reservar(aj.pedido(b, artista, { horaInicio: 21, duracaoHoras: 3 })), // 21, 22, 23
        store.reservar(aj.pedido(c, artista, { horaInicio: 22, duracaoHoras: 2 })), // 22, 23
      ]);
      assert.equal(resultados.filter(r => r.ok).length, 1);
    });

    await t.test('concorrência: mesma chave de idempotência em paralelo → 1 contratação', async () => {
      const [artista, a] = await Promise.all([ambiente.novoArtista(), ambiente.novoContratante()]);
      const pedido = aj.pedido(a, artista);
      const resultados = await Promise.all([1, 2, 3].map(() => store.reservar(pedido)));
      assert.equal(new Set(resultados.map(r => (r.ok ? r.id : r.motivo))).size, 1);
      assert.equal(resultados.filter(r => r.ok && r.nova).length, 1);
    });

    await t.test('concorrência: duplo clique em Pagar → 1 cobrança', async () => {
      const [artista, a] = await Promise.all([ambiente.novoArtista(), ambiente.novoContratante()]);
      const id = await aj.reservar(aj.pedido(a, artista));
      const resultados = await Promise.all([1, 2, 3].map(() => aj.preparar(id, a)));
      assert.equal(new Set(resultados.map(r => r.id)).size, 1);
      const { rows } = await pool.query<{ total: number }>('SELECT count(*)::int AS total FROM primeshow.cobrancas WHERE contratacao_id = $1', [id]);
      assert.equal(rows[0]?.total, 1);
    });

    await t.test('concorrência: Pagar × abandonar → um dos dois, nunca os dois', async () => {
      const [artista, a] = await Promise.all([ambiente.novoArtista(), ambiente.novoContratante()]);
      const id = await aj.reservar(aj.pedido(a, artista));
      const [preparo, abandonou] = await Promise.all([
        store.prepararCobranca({ contratacaoId: id, contratanteId: a, metodo: 'pix', valores: { forma: 'total', ...dividir(CACHE, 'total') } }),
        store.abandonar(a, id),
      ]);
      assert.notEqual(preparo.ok, abandonou);
      const estado = (await store.buscar(id))?.estado;
      assert.equal(estado, abandonou ? 'encerrada' : 'aguardando_pagamento');
      assert.equal((await ambiente.ocupacoes(artista, aj.data)).length, abandonou ? 0 : 2);
    });

    await t.test('concorrência: resposta síncrona + 2 webhooks do mesmo pagamento aprovado → 1 confirmação e 1 repasse', async () => {
      const [artista, a] = await Promise.all([ambiente.novoArtista(), ambiente.novoContratante()]);
      const id = await aj.reservar(aj.pedido(a, artista));
      const cobranca = await aj.preparar(id, a, 'cartao');
      const efeitos = (await Promise.all([1, 2, 3].map(() => aj.aplicar(cobranca.id, 'aprovado')))).map(r => r?.efeito).sort();
      assert.deepEqual(efeitos, ['confirmada', 'sem_efeito', 'sem_efeito']);
      assert.equal(registro.criados.filter(r => r.cobrancaId === cobranca.id).length, 1);
    });

    await t.test('concorrência: duas cobranças da mesma contratação aprovadas em paralelo → 1 confirmada e 1 a_devolver', async () => {
      const [artista, a] = await Promise.all([ambiente.novoArtista(), ambiente.novoContratante()]);
      const id = await aj.reservar(aj.pedido(a, artista));
      const primeira = await aj.preparar(id, a, 'cartao');
      await aj.aplicar(primeira.id, 'recusado');
      const segunda = await aj.preparar(id, a, 'cartao');
      const efeitos = (await Promise.all([aj.aplicar(primeira.id, 'aprovado'), aj.aplicar(segunda.id, 'aprovado')])).map(r => r?.efeito).sort();
      assert.deepEqual(efeitos, ['a_devolver', 'confirmada']);
      const { rows } = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM primeshow.cobrancas WHERE contratacao_id = $1 AND estado = 'aprovada'`, [id]);
      assert.equal(rows[0]?.total, 1);
    });

    await t.test('concorrência: aprovação tardia × nova reserva do mesmo horário → exatamente um fica com o horário', async () => {
      const artista = await ambiente.novoArtista();
      const [a, b] = await Promise.all([ambiente.novoContratante(), ambiente.novoContratante()]);
      const id = await aj.reservar(aj.pedido(a, artista));
      const cobranca = await aj.preparar(id, a);
      await ambiente.vencerReserva(id);
      const [aplicacao, reserva] = await Promise.all([aj.aplicar(cobranca.id, 'aprovado'), store.reservar(aj.pedido(b, artista))]);
      assert.ok(aplicacao?.efeito === 'confirmada' || aplicacao?.efeito === 'a_devolver');
      assert.notEqual(aplicacao.efeito === 'confirmada', reserva.ok, 'nunca os dois, nunca nenhum');
    });
    // E7 acrescenta subtestes aqui, antes do finally.
```

- [x] **Step 2: Run against the real database**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/contratacao-pg.test.ts`
Expected: PASS, com os 8 subtestes "concorrência". Se algum falhar, **não** ajuste o teste: o defeito está na ordem de locks ou numa transição (Revisor: classificar como *Implementação*, ou como *Planejamento* se a regra da Spec não fechar).

Se aparecer `deadlock detected` (40P01), compare a ordem de locks da transação com a regra do topo da E6. Toda transação de `store.ts` trava contratante → artista → linhas. Nenhuma trava dois artistas.

### Fechamento da E6

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS (sem banco, os testes PG aparecem como skipped).

- [x] **Step 2 (obrigatório para aprovar a etapa):** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test --test-concurrency=1 test/*.test.ts`
Expected: tudo PASS, **inclusive** `contratacao-pg.test.ts` e `agenda-ocupacoes-pg.test.ts` executados (não skipped).

Critérios da Spec §20 com evidência automatizada nesta etapa:
- **5, parte backend:** 422 com a mensagem exata.
- **6:** horário fora da regra é recusado.
- **7:** concorrência.
- **8, parte backend:** readquirir ao pagar.
- **10, parte backend:** aprovado, recusado com mensagem, 3DS, análise.
- **11:** duplo clique e webhooks repetidos.
- **12:** 50%/50%.
- **13:** comissão no CHECK e no `dividir` fotografado.
- **17, parte backend:** aprovação tardia ou duplicada → `a_devolver`, sem repasse. O estorno automático fica na E8.
- **18, parte backend:** o artista só vê confirmada, com os dados do contratante.
- **19:** webhook 401.
- **20:** logs das rotas e do pagamento.

O repasse real (gancho `criar`) entra na E7.

---


## Ajuste à Tarefa 27 (E6): reserva vencida aparece como encerrada/expirada

Decisão registrada na Spec §7.1:
- O reconciliador (E8) encerra a contratação como `encerrada/expirada` só 24 h depois de `reservada_ate`.
- O horário volta a ficar livre aos 30 min, por `ocupar()`.
- Na visão do contratante (`GET /contratacoes` e `GET /contratacoes/:id`, e também a resposta do pagamento), uma reserva com `reservada_ate` vencida **não** aparece como `reservada`: é mostrada como `encerrada` com `motivo: 'expirada'`, derivado em `visao.ts`.
- Em uma reserva vencida, `podePagar` continua verdadeiro enquanto o show for futuro. O botão "Pagar" readquire o horário se ele continuar livre (critério 8).

O registro não muda; só a visão. Execute este ajuste **antes** da Task 32, como parte do fechamento da E6.

**Files:**
- Modify: `backend/src/contratacao/tipos.ts`, `backend/src/contratacao/visao.ts`, `backend/src/contratacao/servico.ts`, `backend/src/contratacao/pagamento.ts`
- Test: `backend/test/contratacao-visao.test.ts` (substituído), `backend/test/contratacao-servico.test.ts` (um teste novo)

- [x] **Step 1: Write the failing tests**

Substitua `backend/test/contratacao-visao.test.ts` por:

```ts
// backend/test/contratacao-visao.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { estadoVisivel, fimDoShow, paraContratante, visaoDoPagamento } from '../src/contratacao/visao.js';
import type { Cobranca, Contratacao, EstadoContratacao } from '../src/contratacao/tipos.js';

const AGORA = new Date('2027-03-01T12:00:00Z');
const DEPOIS = new Date(AGORA.getTime() + 20 * 60_000); // reserva ainda válida
const ANTES = new Date(AGORA.getTime() - 60_000); // reserva vencida
const contratacao = (estado: EstadoContratacao, reservadaAte = DEPOIS): Contratacao => ({
  id: 'c', contratanteId: 'a', artistaId: 'b', artistaNome: 'Ana', data: '2027-03-10', horaInicio: 20, inicioEm: new Date(), duracaoHoras: 2,
  cacheCentavos: 100_000, valores: null, estado, motivoEncerramento: estado === 'encerrada' ? 'abandonada' : null, reservadaAte, criadaEm: new Date(), confirmadaEm: null,
  evento: { cep: '01001000', logradouro: 'R', numero: '1', complemento: null, bairro: 'B', cidade: 'C', uf: 'SP', codigoIbge: null, cepConfirmado: true, observacoes: null },
  contratante: { nome: 'Caio', email: 'c@x.example', telefone: null },
});
const cobranca = (campos: Partial<Cobranca>): Cobranca => ({
  id: 'k', contratacaoId: 'c', metodo: 'cartao', valorCentavos: 100_000, estado: 'pendente', mpPaymentId: 1, mpStatus: 'pending', mpStatusDetail: null,
  pixExpiraEm: null, pix: null, desafio: null, prazoEm: new Date(), limiteEm: new Date(), criadaEm: new Date(), ...campos,
});

test('fimDoShow atravessa a meia-noite', () => {
  assert.equal(fimDoShow(20, 2), '22:00');
  assert.equal(fimDoShow(23, 2), '01:00');
  assert.equal(fimDoShow(2, 3), '05:00');
});

test('visão do pagamento: o que o usuário vê em cada situação (Spec §11)', () => {
  const expira = new Date('2027-03-01T12:30:00Z');
  assert.deepEqual(visaoDoPagamento(contratacao('reservada'), null, AGORA), { estado: 'reservada' });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ estado: 'criando' }), AGORA), { estado: 'processando' });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ metodo: 'pix', pixExpiraEm: expira, pix: { qrCode: 'q', qrCodeBase64: 'b' } }), AGORA),
    { estado: 'aguardando_pagamento', pix: { qrCode: 'q', qrCodeBase64: 'b', expiraEm: '2027-03-01T12:30:00.000Z' } });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ mpStatusDetail: 'pending_challenge', desafio: { url: 'u', creq: 'r' } }), AGORA),
    { estado: 'aguardando_pagamento', desafio3ds: { url: 'u', creq: 'r' } });
  assert.deepEqual(visaoDoPagamento(contratacao('aguardando_pagamento'), cobranca({ mpStatus: 'in_process' }), AGORA), { estado: 'aguardando_pagamento', analise: true });
  assert.deepEqual(visaoDoPagamento(contratacao('reservada'), cobranca({ estado: 'recusada', mpStatus: 'rejected', mpStatusDetail: 'cc_rejected_bad_filled_security_code' }), AGORA),
    { estado: 'reservada', recusa: { codigo: 'cc_rejected_bad_filled_security_code', mensagem: 'Confira o código de segurança do cartão.' } });
  assert.deepEqual(visaoDoPagamento(contratacao('encerrada'), cobranca({ estado: 'a_devolver' }), AGORA), { estado: 'encerrada', devolucao: true });
  assert.deepEqual(visaoDoPagamento(contratacao('confirmada'), cobranca({ estado: 'aprovada' }), AGORA), { estado: 'confirmada' });
});

test('reserva vencida aparece como encerrada/expirada para o contratante, mas ainda pode pagar (Spec §7.1)', () => {
  const vencida = contratacao('reservada', ANTES);
  assert.deepEqual(estadoVisivel(vencida, AGORA), { estado: 'encerrada', motivo: 'expirada' });
  assert.deepEqual(estadoVisivel(contratacao('reservada', AGORA), AGORA), { estado: 'encerrada', motivo: 'expirada' }, 'no limite já venceu');
  assert.deepEqual(estadoVisivel(contratacao('reservada'), AGORA), { estado: 'reservada', motivo: null });
  assert.deepEqual(estadoVisivel(contratacao('encerrada'), AGORA), { estado: 'encerrada', motivo: 'abandonada' });
  assert.deepEqual(visaoDoPagamento(vencida, cobranca({ estado: 'recusada', mpStatusDetail: 'cc_rejected_other_reason' }), AGORA), { estado: 'encerrada' },
    'a recusa antiga não aparece numa reserva vencida');
  const detalhe = paraContratante(vencida, null, AGORA);
  assert.deepEqual([detalhe.estado, detalhe.motivo, detalhe.podePagar, detalhe.pagamento.estado], ['encerrada', 'expirada', true, 'encerrada']);
  const abandonada = paraContratante(contratacao('encerrada'), null, AGORA);
  assert.deepEqual([abandonada.estado, abandonada.motivo, abandonada.podePagar], ['encerrada', 'abandonada', false]);
});
```

Acrescente ao fim de `backend/test/contratacao-servico.test.ts`:

```ts
test('reserva vencida: ver e listar mostram encerrada/expirada; pagar ainda pode readquirir', async () => {
  const store = criarContratacaoStoreFalso();
  store.definirArtista(ARTISTA, 'Ana Artista');
  let agora = new Date();
  const artista: ArtistaContratavel = {
    usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista', condicoes: { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: [] },
  };
  const servico = criarContratacaoServico({
    store, condicoes: { porSlug: async () => artista }, consultaCep: { consultar: async () => CEP_SP }, relogio: () => agora,
  });
  const a = randomUUID();
  store.definirContratante(a, { nome: 'Caio', email: 'caio@teste.example', telefone: '11987654321', documento: { tipo: 'cpf', cifrado: Buffer.from('x') } });
  const r = await servico.reservar(a, entrada());
  assert.ok(r.ok);
  const fresca = await servico.ver({ id: a, papel: 'contratante' }, r.id);
  assert.ok(fresca && 'podePagar' in fresca);
  assert.deepEqual([fresca.estado, fresca.motivo, fresca.podePagar], ['reservada', null, true]);
  agora = new Date(Date.now() + 31 * 60_000);
  const vencida = await servico.ver({ id: a, papel: 'contratante' }, r.id);
  assert.ok(vencida && 'podePagar' in vencida);
  assert.deepEqual([vencida.estado, vencida.motivo, vencida.podePagar, vencida.pagamento.estado], ['encerrada', 'expirada', true, 'encerrada']);
  assert.deepEqual((await servico.listar({ id: a, papel: 'contratante' })).map(i => i.estado), ['encerrada']);
  assert.equal((await store.buscar(r.id))?.estado, 'reservada', 'o registro não muda: só a visão');
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-visao.test.ts test/contratacao-servico.test.ts`
Expected: FAIL (`estadoVisivel` não existe; `motivo`/`podePagar` ausentes; a reserva vencida aparece como `reservada`).

- [x] **Step 3: Write minimal implementation**

Em `backend/src/contratacao/tipos.ts`, na interface `ContratacaoDoContratante`, troque a primeira linha de campos por:

```ts
  /** Reserva com reservada_ate vencida aparece como encerrada/expirada (Spec §7.1); `podePagar` segue true para readquirir. */
  id: string; estado: EstadoContratacao; motivo: MotivoEncerramento | null; podePagar: boolean; artista: { nome: string };
```

Substitua `backend/src/contratacao/visao.ts` por:

```ts
// backend/src/contratacao/visao.ts
import { rotuloDaHora } from '../agenda/janela.js';
import { emAnalise, mensagemDeRecusa } from './status-mp.js';
import type {
  Cobranca, Contratacao, ContratacaoDoArtista, ContratacaoDoContratante, EstadoContratacao, EventoVisivel, ItemDoArtista, ItemDoContratante,
  MotivoEncerramento, VisaoDoPagamento,
} from './tipos.js';

/**
 * O que cada papel vê de uma contratação (Spec §11 "o que o usuário vê", §14.1 e §16). Funções puras: nenhuma
 * regra de dinheiro (os valores já vêm fotografados) e nenhum dado além do que a Spec libera para o papel.
 * `agora` vem do relógio do serviço.
 */
export const fimDoShow = (horaInicio: number, duracaoHoras: number) => rotuloDaHora((horaInicio + duracaoHoras) % 24);

const eventoVisivel = ({ codigoIbge: _ibge, cepConfirmado: _confirmado, ...evento }: Contratacao['evento']): EventoVisivel => ({ ...evento });

/**
 * Estado que o contratante vê (Spec §7.1): reserva com reservada_ate vencida já é encerrada/expirada para ele,
 * embora o registro só seja encerrado pelo reconciliador 24 h depois (e "Pagar" ainda possa readquirir o horário).
 */
export function estadoVisivel(c: Contratacao, agora: Date): { estado: EstadoContratacao; motivo: MotivoEncerramento | null } {
  if (c.estado === 'reservada' && c.reservadaAte.getTime() <= agora.getTime()) return { estado: 'encerrada', motivo: 'expirada' };
  return { estado: c.estado, motivo: c.motivoEncerramento };
}

/** Estado do pagamento a partir da ÚLTIMA cobrança: processando, QR do Pix, desafio 3DS, análise, recusa ou devolução. */
export function visaoDoPagamento(c: Contratacao, cobranca: Cobranca | null, agora: Date): VisaoDoPagamento {
  const { estado } = estadoVisivel(c, agora);
  if (!cobranca) return { estado };
  if (cobranca.estado === 'criando') return { estado: 'processando' };
  const visao: VisaoDoPagamento = { estado };
  if (cobranca.estado === 'pendente') {
    if (cobranca.pix && cobranca.pixExpiraEm) visao.pix = { ...cobranca.pix, expiraEm: cobranca.pixExpiraEm.toISOString() };
    if (cobranca.desafio) visao.desafio3ds = { ...cobranca.desafio };
    if (cobranca.mpStatus !== null && emAnalise(cobranca.mpStatus)) visao.analise = true;
  }
  if (cobranca.estado === 'recusada' && estado === 'reservada') {
    visao.recusa = { codigo: cobranca.mpStatusDetail ?? 'recusado', mensagem: mensagemDeRecusa(cobranca.mpStatusDetail) };
  }
  if (cobranca.estado === 'a_devolver' || cobranca.estado === 'devolvida') visao.devolucao = true;
  return visao;
}

export function paraContratante(c: Contratacao, cobranca: Cobranca | null, agora: Date): ContratacaoDoContratante {
  const { estado, motivo } = estadoVisivel(c, agora);
  return {
    id: c.id, estado, motivo, podePagar: c.estado === 'reservada' && c.inicioEm.getTime() > agora.getTime(), artista: { nome: c.artistaNome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), duracaoHoras: c.duracaoHoras,
    evento: eventoVisivel(c.evento), cacheCentavos: c.cacheCentavos,
    valores: c.valores && { forma: c.valores.forma, parcela1Centavos: c.valores.parcela1Centavos, restanteCentavos: c.valores.restanteCentavos },
    pagamento: visaoDoPagamento(c, cobranca, agora),
  };
}

/** Só confirmada; null em qualquer outro estado (o artista não vê reservas nem pagamentos em andamento). */
export function paraArtista(c: Contratacao): ContratacaoDoArtista | null {
  if (c.estado !== 'confirmada' || !c.valores) return null;
  return {
    id: c.id, estado: 'confirmada',
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), duracaoHoras: c.duracaoHoras,
    evento: eventoVisivel(c.evento), contratante: { ...c.contratante },
    valores: {
      forma: c.valores.forma, cacheCentavos: c.cacheCentavos, parcelaPagaCentavos: c.valores.parcela1Centavos,
      restanteCentavos: c.valores.restanteCentavos, repasseCentavos: c.valores.repasseCentavos,
    },
  };
}

export function itemDoContratante(c: Contratacao, cobranca: Cobranca | null, agora: Date): ItemDoContratante {
  const pagamento = visaoDoPagamento(c, cobranca, agora);
  return {
    id: c.id, estado: pagamento.estado, artista: { nome: c.artistaNome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras),
    analise: pagamento.analise === true, devolucao: pagamento.devolucao === true,
  };
}

export function itemDoArtista(c: Contratacao): ItemDoArtista {
  return {
    id: c.id, estado: 'confirmada', contratante: { nome: c.contratante.nome },
    data: c.data, inicio: rotuloDaHora(c.horaInicio), fim: fimDoShow(c.horaInicio, c.duracaoHoras), cidade: c.evento.cidade, uf: c.evento.uf,
  };
}
```

Em `backend/src/contratacao/servico.ts`, passe o relógio às funções de visão:
- em `ver`: `return paraContratante(c, await store.ultimaCobranca(c.id), relogio());`
- em `listar`, no ramo do contratante:

```ts
      if (usuario.papel === 'contratante') {
        const agora = relogio();
        return (await store.listarDoContratante(usuario.id)).map(i => itemDoContratante(i.contratacao, i.cobranca, agora));
      }
```

Em `backend/src/contratacao/pagamento.ts`:
- acrescente `relogio?: () => Date;` em `Dependencias`;
- acrescente `relogio = () => new Date()` à desestruturação de `criarPagamentoServico`;
- em `pagar`, troque o retorno final por `return { ok: true, pagamento: visaoDoPagamento(atual, await store.ultimaCobranca(contratacaoId), relogio()) };`.

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS (visão: 3 testes; serviço: 10 testes); typecheck sem erros.

---

## Adendo — Repasse com envio incerto (E7 e E8)

Um erro HTTP no POST de Payouts pode ocorrer após um aceite que o aplicativo ainda não registrou. Enquanto o resultado estiver incerto, preservar o envio em `enviando` e o repasse em `em_envio`. A retentativa usa o mesmo corpo da tentativa, a mesma referência e a mesma chave idempotente, com o backoff já previsto.

- **Tasks 32, 34 e 36.** Registrar `REPASSE_ENVIO_INCERTO` com IDs e status HTTP permitidos em falhas de POST, inclusive 4xx. A conclusão ou rejeição só parte de uma transação identificada em um envio `enviado` com `mp_payout_id` e estado terminal confirmado pelo classificador via consulta. O CHECK de envios aceitos também cobre `rejeitado`, e os estados terminais exigem estado do MP registrado. Uma consulta 404 ou vazia mantém a pendência.
- Sob o lock do repasse, uma nova tentativa exige que a última tenha rejeição terminal confirmada. `reprocessar` só aceita repasse bloqueado que atenda essa condição. Preservar o índice que limita envios vivos.
- **Task 41.** Listar envios incertos como pendências e explicar no CLI que o reprocessamento aguarda o resultado do envio anterior.
- **Testes.** Após aceite remoto com timeout e reenvio que recebe 4xx, o fake e o PostgreSQL devem conservar a referência original, inclusive após reiniciar o processador e solicitar reprocessamento. Um GET que comprova crédito encerra o mesmo envio. Um GET que comprova rejeição pode permitir uma nova tentativa. Cobrir também 4xx na primeira chamada e GET vazio ou 404.

[Transferências e consulta do Mercado Pago Payouts](https://www.mercadopago.com.br/developers/es/docs/payouts/integration-configuration/money-transfers)

### Estorno com repasse incerto (decisão do Pedro de 03/12/2026)

- Se a origem for devolvida, contestada ou parcialmente reembolsada e o envio seguir `enviando` sem ID do Payout, suspender os POSTs automáticos. Preservar o envio e a referência, com a pendência visível no `admin-cli` para revisão manual. A seleção exclui o envio suspenso, e uma autorização curta sob o lock do repasse relê a origem imediatamente antes de cada POST, inclusive para itens já selecionados.
- A aprovação da autorização define a ordem com a retenção. Um POST já em trânsito pode receber 202 depois do estorno. Nessa situação, persistir o ID obtido, consultar a transação e registrar o desfecho, incluindo o alerta se creditar. Manter a regra de rejeição terminal para qualquer nova referência.
- Uma rejeição terminal por chave inválida é relativa à fotografia daquela tentativa. Sob os locks de recebedor e repasse usados no cadastro, comparar tipo e cifra atuais com a fotografia. Quando o cadastro já mudou, deixar o repasse `pronto` para usar a chave confirmada na próxima tentativa. Sem mudança, `aguardando_chave`. Origem estornada prevalece e mantém o repasse retido.
- Cobrir em PG e no fake a perda de resposta antes do aceite, suspensão após restart, retenção entre seleção e autorização, aceite 202 durante estorno e consulta sem POST adicional. Cobrir troca da chave antes e depois da rejeição, sem alterar a fotografia do envio antigo.

## E7 — Repasse

Regras desta etapa (Spec §6.6, §7.3, §7.4, §9.5, §9.6, §10.6, §14.1, §18):
- **Valor:** o repasse vale `repasse_centavos`, a parcela 1 menos a comissão fotografada na E6. Nasce **na mesma transação** da confirmação, pelo gancho `criar` (Task 26): `pronto` se o artista tem chave Pix, senão `aguardando_chave`. Devolução ou contestação antes do envio → `retido` (gancho `reter`).
- **Transferência dupla é impossível por construção:**
  - índice `repasse_um_envio_vivo`;
  - seleção com `FOR UPDATE SKIP LOCKED`;
  - referência `<repasseId>-<tentativa>` como `X-Idempotency-Key` e `external_reference`;
  - resultado desconhecido = reenviar **a mesma** referência;
  - nova referência só depois que a **consulta** confirma a rejeição.
- **Chave Pix:** cifrada com a cifra existente e AAD `chave_pix:<usuarioId>`. Trocar exige a senha atual, com limitador. Cada envio grava a fotografia cifrada da chave usada.
- **Ordem de locks:** agenda → contratação → cobrança → `REPASSE_LOCK` (por artista) → linhas de `repasses` → linhas de `repasse_envios`. O lock por artista serializa "criar repasse na confirmação" com "salvar chave", para um repasse nunca ficar `aguardando_chave` com chave salva.
- **Ambiente:** os testes usam o gateway falso. O MP real entra só no roteiro manual (Task 58), em `MP_AMBIENTE=teste` com `X-test-token`. A assinatura Ed25519 já está no gateway (Task 22) e só é exigida com `MP_AMBIENTE=producao`.

### Task 32: Tipos e schema do repasse

**Files:**
- Create: `backend/src/repasse/tipos.ts`, `backend/src/repasse/schema.ts`
- Test: `backend/test/repasse-pg.test.ts`

Schema da Spec §6.6. Acréscimos:
- **Envios:** `consultas` e `proxima_consulta_em`, para o intervalo crescente de consultas e reenvios (1, 2, 4… até 60 min).
- **CHECKs extras:**
  - `concluido` ⇔ `concluido_em`;
  - formato da referência;
  - `enviado`/`sucesso` exigem `mp_payout_id`;
  - `tentativa ≥ 1`.
- **Índices:** fila por `proxima_consulta_em` dos envios em aberto.

As tabelas são criadas depois das da contratação (FK para `cobrancas`), sob o mesmo lock de schema.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/repasse-pg.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAuthStore } from '../src/auth/store.js';
import { createAgendaStore } from '../src/agenda/store.js';
import { criarTabelasDaContratacao } from '../src/contratacao/schema.js';
import { createPool } from '../src/database.js';
import { createPerfilStore } from '../src/perfil/store.js';
import { criarTabelasDoRepasse } from '../src/repasse/schema.js';
import { emTransacao } from '../src/transacao.js';

const banco = process.env.CONTRATACAO_TEST_DATABASE;
test('PostgreSQL: repasses (schema, store, ganchos e concorrência)', { skip: !banco }, async t => {
  assert.match(banco!, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const criados: string[] = [];
  const novoUsuario = async (papel: 'artista' | 'contratante') => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ('Repasse Teste', $1, 'x', $2) RETURNING id`,
      [`repasse-${randomUUID()}@teste.example`, papel]);
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT do usuário não devolveu linha.');
    criados.push(id);
    return id;
  };
  const codigoDoErro = (codigo: string) => (erro: { code?: string }) => erro.code === codigo;
  /** Contratação confirmada (total de R$ 1.000) com cobrança aprovada: linhas reais por causa das FKs. */
  const novaCobranca = async (artistaId: string) => {
    const contratante = await novoUsuario('contratante');
    const contratacaoId = randomUUID();
    const cobrancaId = randomUUID();
    await pool.query(
      `INSERT INTO primeshow.contratacoes (id, contratante_id, artista_id, chave_idempotencia, data, hora_inicio, inicio_em, duracao_horas,
         cache_centavos, forma, valor_parcela1_centavos, valor_restante_centavos, comissao_percentual, comissao_centavos, repasse_centavos,
         cep, logradouro, numero, bairro, cidade, uf, cep_confirmado, estado, reservada_ate, confirmada_em)
       VALUES ($1, $2, $3, $4, '2027-03-10', 20, '2027-03-10T23:00:00Z', 2, 100000, 'total', 100000, 0, 15, 15000, 85000,
         '01001000', 'Praça da Sé', '1', 'Sé', 'São Paulo', 'SP', true, 'confirmada', now(), now())`,
      [contratacaoId, contratante, artistaId, randomUUID()]);
    await pool.query(
      `INSERT INTO primeshow.cobrancas (id, contratacao_id, metodo, valor_centavos, estado, pix_expira_em) VALUES ($1, $2, 'pix', 100000, 'aprovada', now())`,
      [cobrancaId, contratacaoId]);
    return { cobrancaId, contratacaoId };
  };
  /** Sem cascata no registro financeiro: envios → repasses → cobranças → contratações → usuários. */
  const limpar = async () => {
    const existe = async (tabela: string) => (await pool.query<{ t: string | null }>('SELECT to_regclass($1)::text AS t', [tabela])).rows[0]?.t;
    if (await existe('primeshow.repasse_envios')) {
      await pool.query(`DELETE FROM primeshow.repasse_envios WHERE repasse_id IN (SELECT id FROM primeshow.repasses WHERE artista_id = ANY($1::uuid[]))`, [criados]);
      await pool.query('DELETE FROM primeshow.repasses WHERE artista_id = ANY($1::uuid[])', [criados]);
    }
    if (await existe('primeshow.cobrancas')) {
      const dosCriados = 'SELECT id FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[])';
      await pool.query(`DELETE FROM primeshow.cobrancas WHERE contratacao_id IN (${dosCriados})`, [criados]);
      await pool.query('DELETE FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[])', [criados]);
    }
    await pool.query('DELETE FROM primeshow.usuarios WHERE id = ANY($1::uuid[])', [criados]);
  };
  try {
    await createAuthStore(pool).initialize();
    await createAgendaStore(pool).initialize();
    await createPerfilStore(pool).initialize();
    await emTransacao(pool, criarTabelasDaContratacao);
    await Promise.all([1, 2, 3].map(() => emTransacao(pool, criarTabelasDoRepasse))); // seguro em paralelo

    await t.test('schema: CHECKs do repasse e um repasse por cobrança', async () => {
      const artista = await novoUsuario('artista');
      const { cobrancaId } = await novaCobranca(artista);
      const inserir = (campos: { valor?: number; estado?: string; concluido?: Date | null; cobranca?: string }) => pool.query(
        `INSERT INTO primeshow.repasses (id, cobranca_id, artista_id, valor_centavos, estado, concluido_em) VALUES ($1, $2, $3, $4, $5, $6)`,
        [randomUUID(), campos.cobranca ?? cobrancaId, artista, campos.valor ?? 85_000, campos.estado ?? 'pronto', campos.concluido ?? null]);
      await assert.rejects(inserir({ valor: 99 }), codigoDoErro('23514'), 'valor abaixo de R$ 1,00');
      await assert.rejects(inserir({ estado: 'pago' }), codigoDoErro('23514'));
      await assert.rejects(inserir({ estado: 'concluido' }), codigoDoErro('23514'), 'concluído sem data');
      await assert.rejects(inserir({ estado: 'pronto', concluido: new Date() }), codigoDoErro('23514'), 'data sem concluir');
      await inserir({});
      await assert.rejects(inserir({}), codigoDoErro('23505'), 'um repasse por cobrança');
      await assert.rejects(pool.query(`INSERT INTO primeshow.repasse_recebedores (usuario_id, chave_tipo, chave_cifrada) VALUES ($1, 'BOLETO', '\\x01')`, [artista]),
        codigoDoErro('23514'));
    });

    await t.test('schema: repasse_um_envio_vivo recusa o segundo envio que pode transferir', async () => {
      const artista = await novoUsuario('artista');
      const { cobrancaId } = await novaCobranca(artista);
      const repasseId = randomUUID();
      await pool.query(`INSERT INTO primeshow.repasses (id, cobranca_id, artista_id, valor_centavos, estado) VALUES ($1, $2, $3, 85000, 'em_envio')`,
        [repasseId, cobrancaId, artista]);
      const envio = (tentativa: number, estado: string, payout: string | null = null, referencia = `${repasseId}-${tentativa}`) => pool.query(
        `INSERT INTO primeshow.repasse_envios (repasse_id, tentativa, referencia, chave_tipo, chave_cifrada, estado, mp_payout_id)
         VALUES ($1, $2, $3, 'EMAIL', '\\x01', $4, $5)`, [repasseId, tentativa, referencia, estado, payout]);
      await envio(1, 'enviando');
      await assert.rejects(envio(2, 'enviando'), codigoDoErro('23505'), 'dois envios vivos');
      await pool.query(`UPDATE primeshow.repasse_envios SET estado = 'rejeitado' WHERE repasse_id = $1`, [repasseId]);
      await envio(2, 'enviado', 'po-1');
      await assert.rejects(envio(3, 'sucesso', 'po-2'), codigoDoErro('23505'), 'sucesso também é vivo');
      await assert.rejects(envio(3, 'rejeitado', null, `${repasseId}-2`), codigoDoErro('23505'), 'referência única');
      await assert.rejects(envio(4, 'rejeitado', null, 'referencia livre'), codigoDoErro('23514'), 'formato da referência');
      await pool.query(`UPDATE primeshow.repasse_envios SET estado = 'rejeitado' WHERE repasse_id = $1`, [repasseId]);
      await assert.rejects(envio(5, 'enviado'), codigoDoErro('23514'), 'enviado sem id do payout');
    });

    // Tasks 34 e 37 acrescentam subtestes aqui, antes do finally.
  } finally {
    await limpar();
    await pool.end();
  }
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`repasse/schema.js`), mesmo sem banco.

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/tipos.ts
import type { TipoChavePix } from './chave-pix.js';

/** Spec §7.3 e §7.4. */
export type EstadoRepasse = 'aguardando_chave' | 'pronto' | 'em_envio' | 'concluido' | 'bloqueado' | 'retido';
export type EstadoEnvio = 'enviando' | 'enviado' | 'sucesso' | 'rejeitado';

/** Chave Pix cifrada com AAD `chave_pix:<usuarioId>` (Spec §6.6): não abre como documento nem em outra linha. */
export interface ChaveCifrada { tipo: TipoChavePix; cifrada: Buffer }
export const aadDaChavePix = (usuarioId: string) => `chave_pix:${usuarioId}`;

/** Envio vivo a executar (enviando) ou consultar (enviado). A chave é a fotografia do momento da criação. */
export interface EnvioVivo {
  repasseId: string; artistaId: string; tentativa: number; referencia: string; valorCentavos: number; chave: ChaveCifrada;
  estado: 'enviando' | 'enviado'; mpPayoutId: string | null; mpTransacaoId: string | null;
}

export interface ResumoArmazenado {
  chave: ChaveCifrada | null;
  pendenteSemChaveCentavos: number;
  /** Há repasse devolvido a aguardando_chave porque o MP recusou a chave. */
  chaveRecusada: boolean;
  /** pronto, em_envio e bloqueado (o artista ainda vai receber). */
  emProcessamentoCentavos: number;
  recebidoCentavos: number;
}

/** Para onde vai o repasse quando a consulta confirma a rejeição do envio (Spec §9.5 passo 4). */
export type DestinoDaRejeicao =
  | { estado: 'pronto'; motivo: 'saldo_insuficiente'; esperaMinutos: number }
  | { estado: 'aguardando_chave'; motivo: 'chave_invalida' }
  | { estado: 'bloqueado'; motivo: string };

export interface RespostaDoMp { status: string | null; statusDetail: string | null }

export interface RepasseStore {
  initialize(): Promise<void>;
  buscarChave(artistaId: string): Promise<ChaveCifrada | null>;
  /** Uma transação: grava a chave e libera (pronto, agora) os repasses aguardando chave do artista. */
  salvarChave(artistaId: string, chave: ChaveCifrada): Promise<{ disparados: number; totalCentavos: number }>;
  resumo(artistaId: string): Promise<ResumoArmazenado>;
  estadoPorContratacao(contratacaoId: string): Promise<EstadoRepasse | null>;
  /**
   * Spec §9.5 passo 1, numa transação curta: até `limite` repasses `pronto` vencidos (SKIP LOCKED) ganham um envio
   * `enviando` (tentativa = tentativas + 1, referência `<repasseId>-<tentativa>`, fotografia da chave) e vão a `em_envio`.
   */
  iniciarEnvios(limite: number): Promise<EnvioVivo[]>;
  /**
   * Envios vivos cuja próxima consulta venceu (SKIP LOCKED): `enviando` = resultado desconhecido (reenviar com a mesma
   * referência); `enviado` = consultar. Reserva cada um adiando a próxima consulta (intervalo crescente).
   */
  enviosEmAberto(limite: number): Promise<EnvioVivo[]>;
  /** 202 recebido: enviando → enviado com os ids do MP. */
  registrarAceite(referencia: string, ids: { payoutId: string; transacaoId: string | null }): Promise<void>;
  /** Envio vivo → sucesso; repasse em_envio → concluido. false = nada mudou. */
  concluir(referencia: string, resposta: RespostaDoMp): Promise<boolean>;
  /** Envio vivo → rejeitado; repasse em_envio → destino (ou retido, se a cobrança foi devolvida/contestada). */
  rejeitar(referencia: string, resposta: RespostaDoMp, destino: DestinoDaRejeicao): Promise<boolean>;
  /** Ação do admin (E8): bloqueado → pronto (ou retido, se a cobrança foi devolvida/contestada). */
  reprocessar(repasseId: string): Promise<boolean>;
}

// --- Serviço da chave Pix e resumo (Spec §9.6, §14.1) ---

export interface ResumoDoRepasse {
  chave: { tipo: TipoChavePix; mascarada: string } | null;
  pendenteSemChaveCentavos: number; chaveRecusada: boolean; emProcessamentoCentavos: number; recebidoCentavos: number;
}
export type FalhaChave = { motivo: 'chave_invalida' } | { motivo: 'senha_incorreta' } | { motivo: 'limite'; esperaSegundos: number };
export interface RepasseServico {
  resumo(artistaId: string): Promise<ResumoDoRepasse>;
  salvarChave(artista: { id: string; email: string }, entrada: { tipo: TipoChavePix; chave: string; senhaAtual: string }):
    Promise<({ ok: true; chave: { tipo: TipoChavePix; mascarada: string }; repassesDisparados: number; totalCentavos: number }) | ({ ok: false } & FalhaChave)>;
}
```

```ts
// backend/src/repasse/schema.ts
import type pg from 'pg';
import { CONTRATACAO_SCHEMA_LOCK } from '../contratacao/store-condicoes.js';

/**
 * Tabelas do repasse (Spec §6.6). Criadas DEPOIS das da contratação (FK para cobrancas), sob o mesmo lock de schema.
 * `repasse_um_envio_vivo` é a invariante contra transferência dupla. `proxima_consulta_em`/`consultas` dão o
 * intervalo crescente das consultas e reenvios (Spec §9.5 passo 4).
 */
const SQL = [
  `CREATE TABLE IF NOT EXISTS primeshow.repasse_recebedores (
    usuario_id uuid PRIMARY KEY REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
    chave_tipo text NOT NULL CHECK (chave_tipo IN ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'PIX_CODE')),
    chave_cifrada bytea NOT NULL,
    atualizado_em timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS primeshow.repasses (
    id uuid PRIMARY KEY,
    cobranca_id uuid NOT NULL UNIQUE REFERENCES primeshow.cobrancas (id),
    artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
    valor_centavos integer NOT NULL CHECK (valor_centavos >= 100),
    estado text NOT NULL CHECK (estado IN ('aguardando_chave', 'pronto', 'em_envio', 'concluido', 'bloqueado', 'retido')),
    motivo text CHECK (motivo IS NULL OR char_length(motivo) BETWEEN 1 AND 80),
    tentativas integer NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
    proxima_tentativa_em timestamptz NOT NULL DEFAULT now(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    concluido_em timestamptz,
    CONSTRAINT repasses_concluido CHECK ((estado = 'concluido') = (concluido_em IS NOT NULL))
  )`,
  'CREATE INDEX IF NOT EXISTS repasses_fila ON primeshow.repasses (estado, proxima_tentativa_em)',
  'CREATE INDEX IF NOT EXISTS repasses_artista ON primeshow.repasses (artista_id, estado)',
  `CREATE TABLE IF NOT EXISTS primeshow.repasse_envios (
    repasse_id uuid NOT NULL REFERENCES primeshow.repasses (id),
    tentativa integer NOT NULL CHECK (tentativa >= 1),
    referencia text NOT NULL UNIQUE CHECK (referencia ~ '^[0-9a-f-]{36}-[0-9]{1,9}$'),
    chave_tipo text NOT NULL CHECK (chave_tipo IN ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'PIX_CODE')),
    chave_cifrada bytea NOT NULL,
    estado text NOT NULL CHECK (estado IN ('enviando', 'enviado', 'sucesso', 'rejeitado')),
    mp_payout_id text,
    mp_transacao_id text,
    mp_status text,
    mp_status_detail text,
    consultas integer NOT NULL DEFAULT 0,
    proxima_consulta_em timestamptz NOT NULL DEFAULT now(),
    criado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (repasse_id, tentativa),
    CONSTRAINT repasse_envios_aceito CHECK (estado NOT IN ('enviado', 'sucesso') OR mp_payout_id IS NOT NULL)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS repasse_um_envio_vivo ON primeshow.repasse_envios (repasse_id)
    WHERE estado IN ('enviando', 'enviado', 'sucesso')`,
  `CREATE INDEX IF NOT EXISTS repasse_envios_abertos ON primeshow.repasse_envios (proxima_consulta_em)
    WHERE estado IN ('enviando', 'enviado')`,
];

export async function criarTabelasDoRepasse(cliente: pg.ClientBase) {
  await cliente.query('SELECT pg_advisory_xact_lock($1::bigint)', [CONTRATACAO_SCHEMA_LOCK]);
  for (const comando of SQL) await cliente.query(comando);
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm run typecheck && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/repasse-pg.test.ts`
Expected: typecheck sem erros; PASS com os 2 subtestes "schema" (`23514` nos CHECKs, `23505` no segundo envio vivo e na referência repetida).

### Task 33: Contrato do store de repasse e store falso

**Files:**
- Create: `backend/test/fakes-repasse.ts`, `backend/test/contrato-store-repasse.ts`, `backend/test/repasse-store-falso.test.ts`

Mesmo padrão da Task 25: um contrato executável, que o fake cumpre aqui e o SQL na Task 34. O fake expõe `ganchos` (para ligar ao store falso da contratação) e auxiliares de teste: vincular cobrança, estornar, vencer tentativas e consultas, listar envios.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contrato-store-repasse.ts
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import type { ChaveCifrada, RepasseStore } from '../src/repasse/tipos.js';

/**
 * Contrato do RepasseStore e dos ganchos (Spec §6.6, §7.3, §7.4, §9.5, §9.6). Roda contra o fake (sempre) e contra o
 * SQL (CONTRATACAO_TEST_DATABASE). Não é *.test.ts.
 */
export interface AmbienteDoRepasse {
  store: RepasseStore;
  novoArtista(): Promise<string>;
  /** Contratação confirmada com cobrança aprovada do artista (no SQL, linhas reais por causa das FKs). */
  novaCobranca(artistaId: string): Promise<{ cobrancaId: string; contratacaoId: string }>;
  /** Ganchos chamados como a contratação chama: dentro de uma transação. */
  criarRepasse(dados: { cobrancaId: string; artistaId: string; valorCentavos: number }): Promise<{ id: string; pronto: boolean } | null>;
  reter(cobrancaId: string): Promise<'retido' | 'ja_enviado' | 'inexistente'>;
  estornarCobranca(cobrancaId: string): Promise<void>;
  vencerTentativas(repasseId: string): Promise<void>;
  vencerConsultas(): Promise<void>;
  envios(repasseId: string): Promise<Array<{ tentativa: number; referencia: string; estado: string; chave: ChaveCifrada }>>;
}

const chave = (texto: string): ChaveCifrada => ({ tipo: 'EMAIL', cifrada: Buffer.from(texto) });

export async function verificarStoreDoRepasse(t: TestContext, amb: AmbienteDoRepasse) {
  const { store } = amb;
  /** Artista com uma cobrança e o repasse criado; com `comChave`, a chave existe antes. */
  const preparar = async (comChave: boolean, valorCentavos = 85_000) => {
    const artista = await amb.novoArtista();
    if (comChave) await store.salvarChave(artista, chave('cifra-a'));
    const { cobrancaId, contratacaoId } = await amb.novaCobranca(artista);
    const repasse = await amb.criarRepasse({ cobrancaId, artistaId: artista, valorCentavos });
    assert.ok(repasse);
    return { artista, cobrancaId, contratacaoId, repasseId: repasse.id, pronto: repasse.pronto };
  };
  /** Pega o envio recém-criado deste repasse (outros testes podem ter repasses prontos no mesmo banco). */
  const iniciarDe = async (repasseId: string) => {
    const envios = await store.iniciarEnvios(500);
    const envio = envios.find(e => e.repasseId === repasseId);
    assert.ok(envio, 'envio não iniciado');
    return envio;
  };

  await t.test('criação na confirmação: sem chave → aguardando_chave; com chave → pronto; uma por cobrança', async () => {
    const sem = await preparar(false);
    assert.equal(sem.pronto, false);
    assert.equal(await store.estadoPorContratacao(sem.contratacaoId), 'aguardando_chave');
    const com = await preparar(true);
    assert.equal(com.pronto, true);
    assert.equal(await store.estadoPorContratacao(com.contratacaoId), 'pronto');
    const repetido = await amb.criarRepasse({ cobrancaId: com.cobrancaId, artistaId: com.artista, valorCentavos: 85_000 });
    assert.equal(repetido?.id, com.repasseId, 'webhook repetido não cria outro repasse');
  });

  await t.test('salvar chave libera os repasses aguardando e não dispara de novo', async () => {
    const { artista, contratacaoId } = await preparar(false, 35_000);
    const outra = await amb.novaCobranca(artista);
    await amb.criarRepasse({ cobrancaId: outra.cobrancaId, artistaId: artista, valorCentavos: 17_510 });
    assert.equal(await store.buscarChave(artista), null);
    assert.deepEqual(await store.salvarChave(artista, chave('cifra-1')), { disparados: 2, totalCentavos: 52_510 });
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'pronto');
    assert.deepEqual(await store.salvarChave(artista, chave('cifra-2')), { disparados: 0, totalCentavos: 0 });
    const salva = await store.buscarChave(artista);
    assert.deepEqual([salva?.tipo, salva?.cifrada.toString()], ['EMAIL', 'cifra-2']);
  });

  await t.test('iniciar envio: referência <id>-1, fotografia da chave, em_envio e nunca duas vezes', async () => {
    const { artista, repasseId, contratacaoId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    assert.deepEqual([envio.tentativa, envio.referencia, envio.estado, envio.valorCentavos, envio.artistaId, envio.mpPayoutId],
      [1, `${repasseId}-1`, 'enviando', 85_000, artista, null]);
    assert.equal(envio.chave.cifrada.toString(), 'cifra-a');
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'em_envio');
    assert.equal((await store.iniciarEnvios(500)).some(e => e.repasseId === repasseId), false);
    await store.salvarChave(artista, chave('cifra-nova'));
    assert.equal((await amb.envios(repasseId))[0]?.chave.cifrada.toString(), 'cifra-a', 'envio criado mantém a chave fotografada');
  });

  await t.test('aceite e sucesso: enviado → sucesso; repasse concluído e somado em recebido', async () => {
    const { artista, repasseId, contratacaoId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    await store.registrarAceite(envio.referencia, { payoutId: 'po-1', transacaoId: 'tx-1' });
    await amb.vencerConsultas();
    const aberto = (await store.enviosEmAberto(500)).find(e => e.referencia === envio.referencia);
    assert.deepEqual([aberto?.estado, aberto?.mpPayoutId, aberto?.mpTransacaoId], ['enviado', 'po-1', 'tx-1']);
    assert.equal(await store.concluir(envio.referencia, { status: 'success', statusDetail: 'accredited' }), true);
    assert.equal(await store.concluir(envio.referencia, { status: 'success', statusDetail: null }), false, 'repetido');
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'concluido');
    const resumo = await store.resumo(artista);
    assert.deepEqual([resumo.recebidoCentavos, resumo.emProcessamentoCentavos, resumo.pendenteSemChaveCentavos], [85_000, 0, 0]);
  });

  await t.test('saldo insuficiente: volta a pronto com espera; nova referência só depois da espera', async () => {
    const { repasseId } = await preparar(true);
    const primeiro = await iniciarDe(repasseId);
    await store.registrarAceite(primeiro.referencia, { payoutId: 'po-2', transacaoId: null });
    assert.equal(await store.rejeitar(primeiro.referencia, { status: 'rejected', statusDetail: 'insufficient_funds' },
      { estado: 'pronto', motivo: 'saldo_insuficiente', esperaMinutos: 5 }), true);
    assert.equal((await store.iniciarEnvios(500)).some(e => e.repasseId === repasseId), false, 'dentro do backoff');
    await amb.vencerTentativas(repasseId);
    const segundo = await iniciarDe(repasseId);
    assert.deepEqual([segundo.tentativa, segundo.referencia], [2, `${repasseId}-2`]);
    assert.deepEqual((await amb.envios(repasseId)).map(e => [e.tentativa, e.estado]), [[1, 'rejeitado'], [2, 'enviando']]);
  });

  await t.test('chave recusada: aguardando_chave com chaveRecusada; nova chave libera', async () => {
    const { artista, repasseId, contratacaoId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    await store.rejeitar(envio.referencia, { status: 'rejected', statusDetail: 'invalid_chave_pix' }, { estado: 'aguardando_chave', motivo: 'chave_invalida' });
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'aguardando_chave');
    assert.equal((await store.resumo(artista)).chaveRecusada, true);
    assert.equal((await store.salvarChave(artista, chave('corrigida'))).disparados, 1);
    const resumo = await store.resumo(artista);
    assert.deepEqual([resumo.chaveRecusada, resumo.emProcessamentoCentavos], [false, 85_000]);
  });

  await t.test('bloqueado e reprocessar (admin); envio desconhecido não muda nada', async () => {
    const { repasseId, contratacaoId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    await store.rejeitar(envio.referencia, { status: 'rejected', statusDetail: 'high_risk' }, { estado: 'bloqueado', motivo: 'high_risk' });
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'bloqueado');
    assert.equal(await store.reprocessar(repasseId), true);
    assert.equal(await store.reprocessar(repasseId), false);
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'pronto');
    assert.equal(await store.concluir(`${repasseId}-99`, { status: 'success', statusDetail: null }), false);
  });

  await t.test('retenção: pronto/aguardando → retido; em envio → ja_enviado; sem repasse → inexistente', async () => {
    const pronto = await preparar(true);
    assert.equal(await amb.reter(pronto.cobrancaId), 'retido');
    assert.equal(await amb.reter(pronto.cobrancaId), 'retido');
    assert.equal((await store.iniciarEnvios(500)).some(e => e.repasseId === pronto.repasseId), false, 'retido não envia');
    const aguardando = await preparar(false);
    assert.equal(await amb.reter(aguardando.cobrancaId), 'retido');
    const emEnvio = await preparar(true);
    await iniciarDe(emEnvio.repasseId);
    assert.equal(await amb.reter(emEnvio.cobrancaId), 'ja_enviado');
    const artista = await amb.novoArtista();
    assert.equal(await amb.reter((await amb.novaCobranca(artista)).cobrancaId), 'inexistente');
  });

  await t.test('rejeição depois de estorno da cobrança: o repasse fica retido, não volta a pronto', async () => {
    const { repasseId, cobrancaId, contratacaoId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    await amb.estornarCobranca(cobrancaId);
    await store.rejeitar(envio.referencia, { status: 'rejected', statusDetail: 'insufficient_funds' }, { estado: 'pronto', motivo: 'saldo_insuficiente', esperaMinutos: 0 });
    assert.equal(await store.estadoPorContratacao(contratacaoId), 'retido');
  });

  await t.test('envios em aberto: enviando parado é devolvido para reenvio, com intervalo crescente', async () => {
    const { repasseId } = await preparar(true);
    const envio = await iniciarDe(repasseId);
    assert.equal((await store.enviosEmAberto(500)).some(e => e.referencia === envio.referencia), false, 'recém-criado espera 1 min');
    await amb.vencerConsultas();
    const aberto = (await store.enviosEmAberto(500)).find(e => e.referencia === envio.referencia);
    assert.deepEqual([aberto?.estado, aberto?.tentativa, aberto?.chave.cifrada.toString()], ['enviando', 1, 'cifra-a']);
    assert.equal((await store.enviosEmAberto(500)).some(e => e.referencia === envio.referencia), false, 'reservado até a próxima consulta');
  });

  await t.test('resumo: pendente sem chave, em processamento e recebido por artista', async () => {
    const { artista } = await preparar(false, 35_000);
    const outra = await amb.novaCobranca(artista);
    await amb.criarRepasse({ cobrancaId: outra.cobrancaId, artistaId: artista, valorCentavos: 10_000 });
    assert.deepEqual(await store.resumo(artista), { chave: null, pendenteSemChaveCentavos: 45_000, chaveRecusada: false, emProcessamentoCentavos: 0, recebidoCentavos: 0 });
    assert.deepEqual(await store.resumo(await amb.novoArtista()), { chave: null, pendenteSemChaveCentavos: 0, chaveRecusada: false, emProcessamentoCentavos: 0, recebidoCentavos: 0 });
  });
}
```

```ts
// backend/test/repasse-store-falso.test.ts
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { verificarStoreDoRepasse } from './contrato-store-repasse.js';
import { criarRepasseStoreFalso } from './fakes-repasse.js';

test('store falso do repasse cumpre o contrato do SQL', async t => {
  const store = criarRepasseStoreFalso();
  await verificarStoreDoRepasse(t, {
    store,
    novoArtista: async () => randomUUID(),
    async novaCobranca() {
      const ids = { cobrancaId: randomUUID(), contratacaoId: randomUUID() };
      store.vincularCobranca(ids.cobrancaId, ids.contratacaoId);
      return ids;
    },
    criarRepasse: dados => store.ganchos.criar(null, dados),
    reter: cobrancaId => store.ganchos.reter(null, cobrancaId),
    async estornarCobranca(cobrancaId) { store.estornarCobranca(cobrancaId); },
    async vencerTentativas(repasseId) { store.vencerTentativas(repasseId); },
    async vencerConsultas() { store.vencerConsultas(); },
    async envios(repasseId) { return store.envios(repasseId); },
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-store-falso.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`fakes-repasse.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/test/fakes-repasse.ts
import { randomUUID } from 'node:crypto';
import type { GanchosDoRepasse } from '../src/contratacao/tipos.js';
import type { ChaveCifrada, EnvioVivo, EstadoEnvio, EstadoRepasse, RepasseStore } from '../src/repasse/tipos.js';

/**
 * Repasses em memória com a mesma semântica do SQL (contrato em test/contrato-store-repasse.ts). Métodos síncronos
 * por dentro = atômicos. `ganchos` liga ao store falso da contratação. Não é *.test.ts.
 */
interface LinhaRepasse {
  id: string; cobrancaId: string; artistaId: string; valorCentavos: number; estado: EstadoRepasse; motivo: string | null;
  tentativas: number; proximaTentativa: number; criado: number; concluido: number | null;
}
interface LinhaEnvio {
  repasseId: string; tentativa: number; referencia: string; chave: ChaveCifrada; estado: EstadoEnvio;
  payoutId: string | null; transacaoId: string | null; status: string | null; detalhe: string | null; consultas: number; proximaConsulta: number;
}
export interface RepasseStoreFalso extends RepasseStore {
  readonly ganchos: GanchosDoRepasse<unknown>;
  vincularCobranca(cobrancaId: string, contratacaoId: string): void;
  estornarCobranca(cobrancaId: string): void;
  vencerTentativas(repasseId: string): void;
  vencerConsultas(): void;
  envios(repasseId: string): Array<{ tentativa: number; referencia: string; estado: EstadoEnvio; chave: ChaveCifrada }>;
}

const MINUTO = 60_000;

export function criarRepasseStoreFalso({ relogio = () => new Date() }: { relogio?: () => Date } = {}): RepasseStoreFalso {
  const recebedores = new Map<string, ChaveCifrada>();
  const repasses = new Map<string, LinhaRepasse>();
  const envios = new Map<string, LinhaEnvio>();
  const contratacaoDa = new Map<string, string>();
  const estornadas = new Set<string>();
  let ordem = 0;
  const agora = () => relogio().getTime();
  const copiaChave = (c: ChaveCifrada): ChaveCifrada => ({ tipo: c.tipo, cifrada: Buffer.from(c.cifrada) });
  const vivo = (e: LinhaEnvio) => e.estado === 'enviando' || e.estado === 'enviado' || e.estado === 'sucesso';
  const paraEnvio = (e: LinhaEnvio, r: LinhaRepasse): EnvioVivo => ({
    repasseId: r.id, artistaId: r.artistaId, tentativa: e.tentativa, referencia: e.referencia, valorCentavos: r.valorCentavos,
    chave: copiaChave(e.chave), estado: e.estado === 'enviado' ? 'enviado' : 'enviando', mpPayoutId: e.payoutId, mpTransacaoId: e.transacaoId,
  });
  const estadoOuRetido = (r: LinhaRepasse, estado: EstadoRepasse): EstadoRepasse => (estornadas.has(r.cobrancaId) ? 'retido' : estado);
  const envioAberto = (referencia: string) => {
    const e = envios.get(referencia);
    const r = e && repasses.get(e.repasseId);
    return e && r && (e.estado === 'enviando' || e.estado === 'enviado') ? { e, r } : null;
  };

  return {
    ganchos: {
      async criar(_cliente, { cobrancaId, artistaId, valorCentavos }) {
        if (valorCentavos < 100) throw new Error('violação de CHECK (valor do repasse)');
        const existente = [...repasses.values()].find(r => r.cobrancaId === cobrancaId);
        if (existente) return { id: existente.id, pronto: existente.estado === 'pronto' };
        const id = randomUUID();
        const estado: EstadoRepasse = recebedores.has(artistaId) ? 'pronto' : 'aguardando_chave';
        repasses.set(id, { id, cobrancaId, artistaId, valorCentavos, estado, motivo: null, tentativas: 0, proximaTentativa: agora(), criado: ++ordem, concluido: null });
        return { id, pronto: estado === 'pronto' };
      },
      async reter(_cliente, cobrancaId) {
        const r = [...repasses.values()].find(l => l.cobrancaId === cobrancaId);
        if (!r) return 'inexistente';
        if (r.estado === 'pronto' || r.estado === 'aguardando_chave' || r.estado === 'bloqueado') { r.estado = 'retido'; return 'retido'; }
        return r.estado === 'retido' ? 'retido' : 'ja_enviado';
      },
    },
    vincularCobranca(cobrancaId, contratacaoId) { contratacaoDa.set(cobrancaId, contratacaoId); },
    estornarCobranca(cobrancaId) { estornadas.add(cobrancaId); },
    vencerTentativas(repasseId) { const r = repasses.get(repasseId); if (r) r.proximaTentativa = agora() - MINUTO; },
    vencerConsultas() { for (const e of envios.values()) e.proximaConsulta = agora() - MINUTO; },
    envios(repasseId) {
      return [...envios.values()].filter(e => e.repasseId === repasseId).sort((a, b) => a.tentativa - b.tentativa)
        .map(e => ({ tentativa: e.tentativa, referencia: e.referencia, estado: e.estado, chave: copiaChave(e.chave) }));
    },

    async initialize() {},
    async buscarChave(artistaId) {
      const chave = recebedores.get(artistaId);
      return chave ? copiaChave(chave) : null;
    },
    async salvarChave(artistaId, chave) {
      recebedores.set(artistaId, copiaChave(chave));
      let disparados = 0;
      let totalCentavos = 0;
      for (const r of repasses.values()) {
        if (r.artistaId === artistaId && r.estado === 'aguardando_chave') {
          r.estado = 'pronto'; r.motivo = null; r.proximaTentativa = agora();
          disparados++; totalCentavos += r.valorCentavos;
        }
      }
      return { disparados, totalCentavos };
    },
    async resumo(artistaId) {
      const doArtista = [...repasses.values()].filter(r => r.artistaId === artistaId);
      const soma = (estados: EstadoRepasse[]) => doArtista.filter(r => estados.includes(r.estado)).reduce((t, r) => t + r.valorCentavos, 0);
      const chave = recebedores.get(artistaId);
      return {
        chave: chave ? copiaChave(chave) : null,
        pendenteSemChaveCentavos: soma(['aguardando_chave']),
        chaveRecusada: doArtista.some(r => r.estado === 'aguardando_chave' && r.motivo === 'chave_invalida'),
        emProcessamentoCentavos: soma(['pronto', 'em_envio', 'bloqueado']),
        recebidoCentavos: soma(['concluido']),
      };
    },
    async estadoPorContratacao(contratacaoId) {
      const r = [...repasses.values()].filter(l => contratacaoDa.get(l.cobrancaId) === contratacaoId).sort((a, b) => a.criado - b.criado)[0];
      return r?.estado ?? null;
    },
    async iniciarEnvios(limite) {
      const prontos = [...repasses.values()]
        .filter(r => r.estado === 'pronto' && r.proximaTentativa <= agora() && recebedores.has(r.artistaId))
        .sort((a, b) => a.proximaTentativa - b.proximaTentativa || a.id.localeCompare(b.id)).slice(0, limite);
      return prontos.map(r => {
        const tentativa = r.tentativas + 1;
        if ([...envios.values()].some(e => e.repasseId === r.id && vivo(e))) throw new Error('violação de repasse_um_envio_vivo');
        const chave = recebedores.get(r.artistaId);
        if (!chave) throw new Error('pronto sem chave');
        const envio: LinhaEnvio = {
          repasseId: r.id, tentativa, referencia: `${r.id}-${tentativa}`, chave: copiaChave(chave), estado: 'enviando',
          payoutId: null, transacaoId: null, status: null, detalhe: null, consultas: 0, proximaConsulta: agora() + MINUTO,
        };
        envios.set(envio.referencia, envio);
        r.estado = 'em_envio';
        r.tentativas = tentativa;
        return paraEnvio(envio, r);
      });
    },
    async enviosEmAberto(limite) {
      const abertos = [...envios.values()]
        .filter(e => (e.estado === 'enviando' || e.estado === 'enviado') && e.proximaConsulta <= agora())
        .sort((a, b) => a.proximaConsulta - b.proximaConsulta).slice(0, limite);
      return abertos.map(e => {
        e.consultas++;
        e.proximaConsulta = agora() + Math.min(60, 2 ** Math.min(e.consultas - 1, 6)) * MINUTO;
        const r = repasses.get(e.repasseId);
        if (!r) throw new Error('envio sem repasse');
        return paraEnvio(e, r);
      });
    },
    async registrarAceite(referencia, { payoutId, transacaoId }) {
      const aberto = envioAberto(referencia);
      if (!aberto) return;
      aberto.e.estado = 'enviado';
      aberto.e.payoutId = payoutId;
      aberto.e.transacaoId = transacaoId ?? aberto.e.transacaoId;
      aberto.e.proximaConsulta = agora();
    },
    async concluir(referencia, resposta) {
      const aberto = envioAberto(referencia);
      if (!aberto) return false;
      aberto.e.estado = 'sucesso';
      aberto.e.status = resposta.status ?? aberto.e.status;
      aberto.e.detalhe = resposta.statusDetail ?? aberto.e.detalhe;
      if (aberto.r.estado === 'em_envio') { aberto.r.estado = 'concluido'; aberto.r.motivo = null; aberto.r.concluido = agora(); }
      return true;
    },
    async rejeitar(referencia, resposta, destino) {
      const aberto = envioAberto(referencia);
      if (!aberto) return false;
      aberto.e.estado = 'rejeitado';
      aberto.e.status = resposta.status ?? aberto.e.status;
      aberto.e.detalhe = resposta.statusDetail ?? aberto.e.detalhe;
      if (aberto.r.estado === 'em_envio') {
        aberto.r.estado = estadoOuRetido(aberto.r, destino.estado);
        aberto.r.motivo = destino.motivo;
        aberto.r.proximaTentativa = agora() + (destino.estado === 'pronto' ? destino.esperaMinutos : 0) * MINUTO;
      }
      return true;
    },
    async reprocessar(repasseId) {
      const r = repasses.get(repasseId);
      if (!r || r.estado !== 'bloqueado') return false;
      r.estado = estadoOuRetido(r, 'pronto');
      r.motivo = null;
      r.proximaTentativa = agora();
      return true;
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-store-falso.test.ts`
Expected: PASS (1 teste com 11 subtestes).

### Task 34: Store SQL do repasse e ganchos da confirmação

**Files:**
- Create: `backend/src/repasse/store.ts`
- Modify: `backend/test/repasse-pg.test.ts`

Principais decisões do store:
- **`GANCHOS_DO_REPASSE`** é o que a montagem (Task 40) passa a `createContratacaoStore(pool, GANCHOS_DO_REPASSE)`.
  - `criar` usa `ON CONFLICT (cobranca_id) DO NOTHING`, para não haver repasse duplicado em reprocessamento.
  - `reter` também retém repasse `bloqueado` (não enviado).
- **Rejeição e reprocessamento:** levam o repasse a `retido`, e não a `pronto`, se a cobrança de origem já foi devolvida ou contestada. Isso cobre a devolução que chega durante um envio que depois é rejeitado.
- **`iniciarEnvios`:** agenda a primeira consulta do envio para daqui a 1 min, e assim um ciclo concorrente não reenvia o que outro ainda está postando.

- [x] **Step 1: Write the failing test**

Em `backend/test/repasse-pg.test.ts`, acrescente aos imports:

```ts
import { createContratacaoStore } from '../src/contratacao/store.js';
import { createRepasseStore, GANCHOS_DO_REPASSE } from '../src/repasse/store.js';
import { ajudantes } from './contrato-store-contratacao.js';
import { verificarStoreDoRepasse, type AmbienteDoRepasse } from './contrato-store-repasse.js';
```

e troque o comentário `// Tasks 34 e 37 acrescentam subtestes aqui, antes do finally.` por:

```ts
    // Task 34: o mesmo contrato do fake, no SQL, e os ganchos ligados ao store da contratação.
    const repasses = createRepasseStore(pool);
    const contratacoes = createContratacaoStore(pool, GANCHOS_DO_REPASSE);
    await Promise.all([repasses.initialize(), contratacoes.initialize()]);
    const novoContratante = async () => {
      const id = await novoUsuario('contratante');
      await pool.query(`INSERT INTO primeshow.perfis (usuario_id, telefone, documento_tipo, documento_cifrado) VALUES ($1, '11987654321', 'cpf', '\\x01')`, [id]);
      return id;
    };
    const ambiente: AmbienteDoRepasse = {
      store: repasses,
      novoArtista: () => novoUsuario('artista'),
      novaCobranca,
      criarRepasse: dados => emTransacao(pool, cliente => GANCHOS_DO_REPASSE.criar(cliente, dados)),
      reter: cobrancaId => emTransacao(pool, cliente => GANCHOS_DO_REPASSE.reter(cliente, cobrancaId)),
      async estornarCobranca(cobrancaId) { await pool.query(`UPDATE primeshow.cobrancas SET estado = 'devolvida' WHERE id = $1`, [cobrancaId]); },
      async vencerTentativas(repasseId) {
        await pool.query(`UPDATE primeshow.repasses SET proxima_tentativa_em = now() - interval '1 minute' WHERE id = $1`, [repasseId]);
      },
      async vencerConsultas() {
        await pool.query(`UPDATE primeshow.repasse_envios SET proxima_consulta_em = now() - interval '1 minute'
          WHERE estado IN ('enviando', 'enviado') AND repasse_id IN (SELECT id FROM primeshow.repasses WHERE artista_id = ANY($1::uuid[]))`, [criados]);
      },
      async envios(repasseId) {
        const { rows } = await pool.query<{ tentativa: number; referencia: string; estado: string; chave_tipo: 'EMAIL'; chave_cifrada: Buffer }>(
          'SELECT tentativa, referencia, estado, chave_tipo, chave_cifrada FROM primeshow.repasse_envios WHERE repasse_id = $1 ORDER BY tentativa', [repasseId]);
        return rows.map(l => ({ tentativa: l.tentativa, referencia: l.referencia, estado: l.estado, chave: { tipo: l.chave_tipo, cifrada: l.chave_cifrada } }));
      },
    };

    await t.test('store: contrato do RepasseStore no PostgreSQL', async t2 => {
      await verificarStoreDoRepasse(t2, ambiente);
    });

    await t.test('ganchos ligados: a confirmação cria o repasse na mesma transação; a devolução o retém', async () => {
      const aj = ajudantes(contratacoes);
      const artista = await novoUsuario('artista');
      const contratante = await novoContratante();
      const id = await aj.reservar(aj.pedido(contratante, artista));
      const cobranca = await aj.preparar(id, contratante, 'pix', 'metade');
      const confirmacao = await aj.aplicar(cobranca.id, 'aprovado');
      assert.deepEqual([confirmacao?.efeito, confirmacao?.repasse?.pronto], ['confirmada', false]);
      const { rows } = await pool.query<{ valor_centavos: number; estado: string }>(
        'SELECT valor_centavos, estado FROM primeshow.repasses WHERE cobranca_id = $1', [cobranca.id]);
      assert.deepEqual(rows, [{ valor_centavos: 35_000, estado: 'aguardando_chave' }], 'metade de R$ 1.000: 500 − 150');
      assert.equal((await aj.aplicar(cobranca.id, 'devolvido'))?.retencao, 'retido');
      assert.equal(await repasses.estadoPorContratacao(id), 'retido');

      await repasses.salvarChave(artista, { tipo: 'EMAIL', cifrada: Buffer.from('x') });
      const id2 = await aj.reservar(aj.pedido(contratante, artista, { horaInicio: 8 }));
      const segunda = await aj.preparar(id2, contratante);
      assert.equal((await aj.aplicar(segunda.id, 'aprovado'))?.repasse?.pronto, true, 'com chave nasce pronto');
    });
    // Task 37 e E8 acrescentam subtestes aqui, antes do finally.
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-pg.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`repasse/store.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/store.ts
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { GanchosDoRepasse } from '../contratacao/tipos.js';
import { emTransacao } from '../transacao.js';
import type { TipoChavePix } from './chave-pix.js';
import { criarTabelasDoRepasse } from './schema.js';
import type { DestinoDaRejeicao, EnvioVivo, EstadoRepasse, RepasseStore } from './tipos.js';

/**
 * Primeira chave do advisory lock por artista no repasse: serializa "criar repasse na confirmação" com
 * "salvar chave" (sem ele, um repasse criado sem chave enquanto a chave é salva ficaria aguardando para sempre).
 * Ordem: agenda → contratação → cobrança → este lock → linhas de repasses → linhas de envios.
 */
export const REPASSE_LOCK = 77834303;
/** Intervalo da próxima consulta/reenvio: 1, 2, 4, ... até 60 min. */
const INTERVALO_DE_CONSULTA = `make_interval(mins => least(60, power(2, LEAST(consultas, 6))::int))`;

const travarRepassesDoArtista = (cliente: pg.ClientBase, artistaId: string) =>
  cliente.query('SELECT pg_advisory_xact_lock($1::int, hashtext($2::text))', [REPASSE_LOCK, artistaId]);

/** Estado final de um repasse que não foi enviado: retido se a cobrança de origem já foi devolvida/contestada. */
const ESTADO_OU_RETIDO = `CASE WHEN EXISTS (SELECT 1 FROM primeshow.cobrancas b WHERE b.id = r.cobranca_id AND b.estado IN ('devolvida', 'contestada'))
  THEN 'retido' ELSE $2::text END`;

interface LinhaEnvio {
  repasse_id: string; artista_id: string; tentativa: number; referencia: string; valor_centavos: number; chave_tipo: TipoChavePix;
  chave_cifrada: Buffer; estado: 'enviando' | 'enviado'; mp_payout_id: string | null; mp_transacao_id: string | null;
}
const paraEnvio = (l: LinhaEnvio): EnvioVivo => ({
  repasseId: l.repasse_id, artistaId: l.artista_id, tentativa: l.tentativa, referencia: l.referencia, valorCentavos: l.valor_centavos,
  chave: { tipo: l.chave_tipo, cifrada: l.chave_cifrada }, estado: l.estado, mpPayoutId: l.mp_payout_id, mpTransacaoId: l.mp_transacao_id,
});

/** Ganchos chamados DENTRO da transação da contratação (confirmação e estorno; Task 26). */
export const GANCHOS_DO_REPASSE: GanchosDoRepasse<pg.ClientBase> = {
  async criar(cliente, { cobrancaId, artistaId, valorCentavos }) {
    await travarRepassesDoArtista(cliente, artistaId);
    const { rows } = await cliente.query<{ id: string; estado: EstadoRepasse }>(
      `INSERT INTO primeshow.repasses (id, cobranca_id, artista_id, valor_centavos, estado)
       SELECT $1::uuid, $2::uuid, $3::uuid, $4::int,
         CASE WHEN EXISTS (SELECT 1 FROM primeshow.repasse_recebedores WHERE usuario_id = $3::uuid) THEN 'pronto' ELSE 'aguardando_chave' END
       ON CONFLICT (cobranca_id) DO NOTHING
       RETURNING id, estado`, [randomUUID(), cobrancaId, artistaId, valorCentavos]);
    const criado = rows[0] ?? (await cliente.query<{ id: string; estado: EstadoRepasse }>(
      'SELECT id, estado FROM primeshow.repasses WHERE cobranca_id = $1', [cobrancaId])).rows[0];
    return criado ? { id: criado.id, pronto: criado.estado === 'pronto' } : null;
  },

  async reter(cliente, cobrancaId) {
    const retido = await cliente.query(
      `UPDATE primeshow.repasses SET estado = 'retido' WHERE cobranca_id = $1 AND estado IN ('pronto', 'aguardando_chave', 'bloqueado')`, [cobrancaId]);
    if (retido.rowCount) return 'retido';
    const atual = (await cliente.query<{ estado: EstadoRepasse }>('SELECT estado FROM primeshow.repasses WHERE cobranca_id = $1', [cobrancaId])).rows[0];
    if (!atual) return 'inexistente';
    return atual.estado === 'retido' ? 'retido' : 'ja_enviado';
  },
};

export function createRepasseStore(pool: pg.Pool): RepasseStore {
  /** Trava o repasse do envio (ordem repasse → envio) e devolve o id; null se a referência não existe. */
  const travarPeloEnvio = async (cliente: pg.ClientBase, referencia: string) => (await cliente.query<{ id: string }>(
    `SELECT r.id FROM primeshow.repasses r WHERE r.id = (SELECT repasse_id FROM primeshow.repasse_envios WHERE referencia = $1) FOR UPDATE`,
    [referencia])).rows[0]?.id ?? null;

  const fecharEnvio = (cliente: pg.ClientBase, referencia: string, estado: 'sucesso' | 'rejeitado', status: string | null, detalhe: string | null) =>
    cliente.query(
      `UPDATE primeshow.repasse_envios SET estado = $2, mp_status = COALESCE($3, mp_status), mp_status_detail = COALESCE($4, mp_status_detail),
         atualizado_em = now()
       WHERE referencia = $1 AND estado IN ('enviando', 'enviado')`, [referencia, estado, status, detalhe]);

  return {
    async initialize() {
      await emTransacao(pool, criarTabelasDoRepasse);
    },

    async buscarChave(artistaId) {
      const l = (await pool.query<{ chave_tipo: TipoChavePix; chave_cifrada: Buffer }>(
        'SELECT chave_tipo, chave_cifrada FROM primeshow.repasse_recebedores WHERE usuario_id = $1', [artistaId])).rows[0];
      return l ? { tipo: l.chave_tipo, cifrada: l.chave_cifrada } : null;
    },

    salvarChave: (artistaId, chave) => emTransacao(pool, async cliente => {
      await travarRepassesDoArtista(cliente, artistaId);
      await cliente.query(
        `INSERT INTO primeshow.repasse_recebedores (usuario_id, chave_tipo, chave_cifrada) VALUES ($1, $2, $3)
         ON CONFLICT (usuario_id) DO UPDATE SET chave_tipo = EXCLUDED.chave_tipo, chave_cifrada = EXCLUDED.chave_cifrada, atualizado_em = now()`,
        [artistaId, chave.tipo, chave.cifrada]);
      const { rows } = await cliente.query<{ valor_centavos: number }>(
        `UPDATE primeshow.repasses SET estado = 'pronto', motivo = NULL, proxima_tentativa_em = now()
         WHERE artista_id = $1 AND estado = 'aguardando_chave' RETURNING valor_centavos`, [artistaId]);
      return { disparados: rows.length, totalCentavos: rows.reduce((total, l) => total + l.valor_centavos, 0) };
    }),

    async resumo(artistaId) {
      const l = (await pool.query<{
        chave_tipo: TipoChavePix | null; chave_cifrada: Buffer | null; pendente: string; recusada: boolean; processando: string; recebido: string;
      }>(
        `SELECT k.chave_tipo, k.chave_cifrada,
           COALESCE(sum(r.valor_centavos) FILTER (WHERE r.estado = 'aguardando_chave'), 0)::bigint AS pendente,
           COALESCE(bool_or(r.estado = 'aguardando_chave' AND r.motivo = 'chave_invalida'), false) AS recusada,
           COALESCE(sum(r.valor_centavos) FILTER (WHERE r.estado IN ('pronto', 'em_envio', 'bloqueado')), 0)::bigint AS processando,
           COALESCE(sum(r.valor_centavos) FILTER (WHERE r.estado = 'concluido'), 0)::bigint AS recebido
         FROM (SELECT $1::uuid AS id) a
         LEFT JOIN primeshow.repasse_recebedores k ON k.usuario_id = a.id
         LEFT JOIN primeshow.repasses r ON r.artista_id = a.id
         GROUP BY k.chave_tipo, k.chave_cifrada`, [artistaId])).rows[0];
      if (!l) throw new Error('Resumo sem linha.');
      return {
        chave: l.chave_tipo !== null && l.chave_cifrada !== null ? { tipo: l.chave_tipo, cifrada: l.chave_cifrada } : null,
        pendenteSemChaveCentavos: Number(l.pendente), chaveRecusada: l.recusada,
        emProcessamentoCentavos: Number(l.processando), recebidoCentavos: Number(l.recebido),
      };
    },

    async estadoPorContratacao(contratacaoId) {
      const l = (await pool.query<{ estado: EstadoRepasse }>(
        `SELECT r.estado FROM primeshow.repasses r JOIN primeshow.cobrancas b ON b.id = r.cobranca_id
         WHERE b.contratacao_id = $1 ORDER BY r.criado_em LIMIT 1`, [contratacaoId])).rows[0];
      return l?.estado ?? null;
    },

    iniciarEnvios: limite => emTransacao(pool, async cliente => {
      const { rows } = await cliente.query<{ id: string; artista_id: string; valor_centavos: number; tentativa: number; chave_tipo: TipoChavePix; chave_cifrada: Buffer }>(
        `SELECT r.id, r.artista_id, r.valor_centavos, r.tentativas + 1 AS tentativa, k.chave_tipo, k.chave_cifrada
         FROM primeshow.repasses r JOIN primeshow.repasse_recebedores k ON k.usuario_id = r.artista_id
         WHERE r.estado = 'pronto' AND r.proxima_tentativa_em <= now()
         ORDER BY r.proxima_tentativa_em, r.id LIMIT $1
         FOR UPDATE OF r SKIP LOCKED`, [limite]);
      const envios: EnvioVivo[] = [];
      for (const r of rows) {
        const referencia = `${r.id}-${r.tentativa}`;
        // Próxima consulta em 1 min: um ciclo concorrente não reenvia o envio que este ainda está postando.
        await cliente.query(
          `INSERT INTO primeshow.repasse_envios (repasse_id, tentativa, referencia, chave_tipo, chave_cifrada, estado, proxima_consulta_em)
           VALUES ($1, $2, $3, $4, $5, 'enviando', now() + interval '1 minute')`,
          [r.id, r.tentativa, referencia, r.chave_tipo, r.chave_cifrada]);
        await cliente.query(`UPDATE primeshow.repasses SET estado = 'em_envio', tentativas = $2 WHERE id = $1`, [r.id, r.tentativa]);
        envios.push({
          repasseId: r.id, artistaId: r.artista_id, tentativa: r.tentativa, referencia, valorCentavos: r.valor_centavos,
          chave: { tipo: r.chave_tipo, cifrada: r.chave_cifrada }, estado: 'enviando', mpPayoutId: null, mpTransacaoId: null,
        });
      }
      return envios;
    }),

    async enviosEmAberto(limite) {
      const { rows } = await pool.query<LinhaEnvio>(
        `WITH alvo AS (
           SELECT repasse_id, tentativa FROM primeshow.repasse_envios
           WHERE estado IN ('enviando', 'enviado') AND proxima_consulta_em <= now()
           ORDER BY proxima_consulta_em LIMIT $1
           FOR UPDATE SKIP LOCKED
         )
         UPDATE primeshow.repasse_envios e SET consultas = e.consultas + 1, proxima_consulta_em = now() + ${INTERVALO_DE_CONSULTA}
         FROM alvo, primeshow.repasses r
         WHERE e.repasse_id = alvo.repasse_id AND e.tentativa = alvo.tentativa AND r.id = e.repasse_id
         RETURNING e.repasse_id, r.artista_id, e.tentativa, e.referencia, r.valor_centavos, e.chave_tipo, e.chave_cifrada, e.estado,
           e.mp_payout_id, e.mp_transacao_id`, [limite]);
      return rows.map(paraEnvio);
    },

    async registrarAceite(referencia, { payoutId, transacaoId }) {
      await pool.query(
        `UPDATE primeshow.repasse_envios SET estado = 'enviado', mp_payout_id = $2, mp_transacao_id = COALESCE($3, mp_transacao_id),
           proxima_consulta_em = now(), atualizado_em = now()
         WHERE referencia = $1 AND estado IN ('enviando', 'enviado')`, [referencia, payoutId, transacaoId]);
    },

    concluir: (referencia, resposta) => emTransacao(pool, async cliente => {
      const repasseId = await travarPeloEnvio(cliente, referencia);
      if (!repasseId) return false;
      const envio = await fecharEnvio(cliente, referencia, 'sucesso', resposta.status, resposta.statusDetail);
      if (!envio.rowCount) return false;
      await cliente.query(
        `UPDATE primeshow.repasses SET estado = 'concluido', motivo = NULL, concluido_em = now() WHERE id = $1 AND estado = 'em_envio'`, [repasseId]);
      return true;
    }),

    rejeitar: (referencia, resposta, destino: DestinoDaRejeicao) => emTransacao(pool, async cliente => {
      const repasseId = await travarPeloEnvio(cliente, referencia);
      if (!repasseId) return false;
      const envio = await fecharEnvio(cliente, referencia, 'rejeitado', resposta.status, resposta.statusDetail);
      if (!envio.rowCount) return false;
      const espera = destino.estado === 'pronto' ? destino.esperaMinutos : 0;
      await cliente.query(
        `UPDATE primeshow.repasses r SET estado = ${ESTADO_OU_RETIDO}, motivo = $3, proxima_tentativa_em = now() + make_interval(mins => $4::int)
         WHERE r.id = $1 AND r.estado = 'em_envio'`, [repasseId, destino.estado, destino.motivo, espera]);
      return true;
    }),

    async reprocessar(repasseId) {
      const { rowCount } = await pool.query(
        `UPDATE primeshow.repasses r SET estado = ${ESTADO_OU_RETIDO}, motivo = NULL, proxima_tentativa_em = now()
         WHERE r.id = $1 AND r.estado = 'bloqueado'`, [repasseId, 'pronto']);
      return (rowCount ?? 0) > 0;
    },
  };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm run typecheck && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/repasse-pg.test.ts`
Expected: typecheck sem erros; PASS com o contrato (11 subtestes) e "ganchos ligados". A confirmação de metade de R$ 1.000 cria repasse de R$ 350,00 `aguardando_chave`; a devolução o retém; com chave, nasce `pronto`.

### Task 35: Serviço da chave Pix e do resumo

**Files:**
- Create: `backend/src/repasse/servico.ts`
- Test: `backend/test/repasse-servico.test.ts`

Spec §9.6 e §18.2. Ordem das checagens:
1. Limitador de senha (5 tentativas erradas a cada 15 min por artista).
2. Formato da chave (`normalizarChavePix`, Task 5). Uma chave inválida não gasta tentativa.
3. Senha atual (`conferirSenha(email, senha)`, injetada; na Task 40 usa `authStore.buscarUsuarioPorEmail` e `senhas.conferir`). Serialize a conferência por artista e reavalie o limitador dentro da fila. Artistas distintos seguem em paralelo.
4. Cifra com AAD `chave_pix:<id>` → `store.salvarChave` → log de auditoria `CHAVE_PIX_ALTERADA` (id e tipo, nunca a chave) → `aposLiberar()` se algum repasse foi liberado.

O limitador fica no serviço, e não na rota, porque é a regra de tentativas de senha.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/repasse-servico.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { criarLimitador } from '../src/auth/limites.js';
import { criarCifra } from '../src/perfil/cifra.js';
import type { DadosDeRegistro } from '../src/registro.js';
import { criarRepasseServico } from '../src/repasse/servico.js';
import { aadDaChavePix } from '../src/repasse/tipos.js';
import { criarRepasseStoreFalso } from './fakes-repasse.js';

const SENHA = 'senha-correta-de-teste';
const EMAIL_CHAVE = 'ana.recebe@teste.example';

function montar() {
  const cifra = criarCifra(randomBytes(32));
  const store = criarRepasseStoreFalso();
  const logs: Array<{ evento: string; dados: DadosDeRegistro }> = [];
  let acionado = 0;
  const servico = criarRepasseServico({
    store, cifra,
    conferirSenha: async (_email, senha) => senha === SENHA,
    limiteSenha: criarLimitador(3, 60_000),
    aposLiberar: () => { acionado++; },
    registrar: (_nivel, evento, dados = {}) => { logs.push({ evento, dados }); },
  });
  const artista = { id: randomUUID(), email: 'ana@teste.example' };
  return { cifra, store, servico, logs, artista, acionados: () => acionado };
}

test('salvar chave: normaliza, cifra com AAD própria, mascara e libera os repasses pendentes', async () => {
  const { cifra, store, servico, artista, acionados, logs } = montar();
  for (const valor of [35_000, 17_510]) await store.ganchos.criar(null, { cobrancaId: randomUUID(), artistaId: artista.id, valorCentavos: valor });
  const resultado = await servico.salvarChave(artista, { tipo: 'EMAIL', chave: ' Ana.Recebe@Teste.Example ', senhaAtual: SENHA });
  assert.deepEqual(resultado, { ok: true, chave: { tipo: 'EMAIL', mascarada: 'a***@teste.example' }, repassesDisparados: 2, totalCentavos: 52_510 });
  assert.equal(acionados(), 1);
  const salva = await store.buscarChave(artista.id);
  assert.ok(salva);
  assert.equal(cifra.decifrar(salva.cifrada, aadDaChavePix(artista.id)), EMAIL_CHAVE);
  assert.throws(() => cifra.decifrar(salva.cifrada, artista.id), 'não abre como documento (AAD sem prefixo)');
  assert.throws(() => cifra.decifrar(salva.cifrada, aadDaChavePix(randomUUID())), 'não abre na linha de outro usuário');
  assert.ok(!JSON.stringify(logs).includes('recebe'), 'a chave não vai para o log');
  assert.ok(logs.some(l => l.evento === 'CHAVE_PIX_ALTERADA' && l.dados.tipo === 'EMAIL'));
  const segunda = await servico.salvarChave(artista, { tipo: 'PHONE', chave: '(11) 98765-4321', senhaAtual: SENHA });
  assert.deepEqual(segunda, { ok: true, chave: { tipo: 'PHONE', mascarada: '+55 (11) *****-4321' }, repassesDisparados: 0, totalCentavos: 0 });
  assert.equal(acionados(), 1, 'sem repasse liberado, não aciona');
});

test('salvar chave: formato inválido não gasta tentativa; senha errada → 403 lógico e limitador', async () => {
  const { store, servico, artista } = montar();
  assert.deepEqual(await servico.salvarChave(artista, { tipo: 'CPF', chave: '111.111.111-11', senhaAtual: 'qualquer' }), { ok: false, motivo: 'chave_invalida' });
  assert.deepEqual(await servico.salvarChave(artista, { tipo: 'PIX_CODE', chave: 'nao-e-uuid', senhaAtual: SENHA }), { ok: false, motivo: 'chave_invalida' });
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await servico.salvarChave(artista, { tipo: 'EMAIL', chave: EMAIL_CHAVE, senhaAtual: 'errada' }), { ok: false, motivo: 'senha_incorreta' });
  }
  const bloqueado = await servico.salvarChave(artista, { tipo: 'EMAIL', chave: EMAIL_CHAVE, senhaAtual: SENHA });
  assert.ok(!bloqueado.ok && bloqueado.motivo === 'limite' && bloqueado.esperaSegundos > 0, 'nem a senha certa passa durante o bloqueio');
  assert.equal(await store.buscarChave(artista.id), null);
});

test('resumo: chave só mascarada e valores por estado', async () => {
  const { store, servico, artista } = montar();
  assert.deepEqual(await servico.resumo(artista.id), { chave: null, pendenteSemChaveCentavos: 0, chaveRecusada: false, emProcessamentoCentavos: 0, recebidoCentavos: 0 });
  await store.ganchos.criar(null, { cobrancaId: randomUUID(), artistaId: artista.id, valorCentavos: 85_000 });
  assert.equal((await servico.resumo(artista.id)).pendenteSemChaveCentavos, 85_000);
  await servico.salvarChave(artista, { tipo: 'CPF', chave: '529.982.247-25', senhaAtual: SENHA });
  assert.deepEqual(await servico.resumo(artista.id), {
    chave: { tipo: 'CPF', mascarada: '***.982.247-**' }, pendenteSemChaveCentavos: 0, chaveRecusada: false, emProcessamentoCentavos: 85_000, recebidoCentavos: 0,
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-servico.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`repasse/servico.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/servico.ts
import { criarLimitador, type Limitador } from '../auth/limites.js';
import type { Cifra } from '../perfil/cifra.js';
import { registrarNoConsole, type Registrar } from '../registro.js';
import { mascararChavePix, normalizarChavePix } from './chave-pix.js';
import { aadDaChavePix, type RepasseServico, type RepasseStore } from './tipos.js';

interface Dependencias {
  store: RepasseStore;
  /** Mesma cifra do documento (DOCUMENTO_CHAVE), com AAD própria da chave Pix. */
  cifra: Cifra;
  /** Confere a senha atual da conta (montagem: authStore.buscarUsuarioPorEmail + senhas.conferir; E8). */
  conferirSenha(email: string, senha: string): Promise<boolean>;
  /** Tentativas de senha erradas por artista (padrão: 5 a cada 15 min). */
  limiteSenha?: Limitador;
  /** Depois do COMMIT, quando a chave liberou repasses (aciona o processador). Não pode lançar. */
  aposLiberar?: () => void;
  registrar?: Registrar;
}

/** Chave Pix e resumo do artista (Spec §9.6). A chave em claro só existe aqui e no processador; para fora, só mascarada. */
export function criarRepasseServico({
  store, cifra, conferirSenha, limiteSenha = criarLimitador(5, 15 * 60_000), aposLiberar = () => {}, registrar = registrarNoConsole,
}: Dependencias): RepasseServico {
  return {
    async resumo(artistaId) {
      const { chave, ...valores } = await store.resumo(artistaId);
      return {
        chave: chave && { tipo: chave.tipo, mascarada: mascararChavePix(chave.tipo, cifra.decifrar(chave.cifrada, aadDaChavePix(artistaId))) },
        ...valores,
      };
    },

    async salvarChave(artista, { tipo, chave, senhaAtual }) {
      const espera = limiteSenha.espera(artista.id);
      if (espera > 0) return { ok: false, motivo: 'limite', esperaSegundos: espera };
      const normalizada = normalizarChavePix(tipo, chave);
      if (!normalizada) return { ok: false, motivo: 'chave_invalida' };
      if (!(await conferirSenha(artista.email, senhaAtual))) {
        limiteSenha.registrar(artista.id);
        registrar('aviso', 'CHAVE_PIX_SENHA_INCORRETA', { usuarioId: artista.id });
        return { ok: false, motivo: 'senha_incorreta' };
      }
      const { disparados, totalCentavos } = await store.salvarChave(artista.id, { tipo, cifrada: cifra.cifrar(normalizada, aadDaChavePix(artista.id)) });
      // Auditoria da troca (Spec §18.2): quem, quando e o tipo; nunca a chave.
      registrar('info', 'CHAVE_PIX_ALTERADA', { usuarioId: artista.id, tipo, repassesDisparados: disparados });
      if (disparados > 0) {
        try { aposLiberar(); } catch { registrar('erro', 'REPASSE_ACIONAMENTO_FALHOU', { usuarioId: artista.id }); }
      }
      return { ok: true, chave: { tipo, mascarada: mascararChavePix(tipo, normalizada) }, repassesDisparados: disparados, totalCentavos };
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-servico.test.ts && npm run typecheck`
Expected: PASS (3 testes); typecheck sem erros.

### Task 36: Processador de Payouts

**Files:**
- Create: `backend/src/repasse/processador.ts`
- Modify: `backend/test/fakes-mp.ts` (substituído: passa a registrar `payouts`)
- Test: `backend/test/repasse-processador.test.ts`

Spec §9.5 e §7.4, com estes resultados:

| Situação | Envio | Repasse | Log |
|---|---|---|---|
| Consulta com `success/accredited` | `sucesso` | `concluido` | `REPASSE_CONCLUIDO` |
| Consulta com `success/in_progress` ou erro sem estado final confirmado | fica `enviado` | fica `em_envio` | — |
| Saldo insuficiente | `rejeitado` | `pronto`, com espera de 5 min, 15 min, 1 h e depois 6 h, sem limite | erro `PAYOUT_SALDO_INSUFICIENTE` |
| Chave recusada | `rejeitado` | `aguardando_chave` (`chave_invalida`) | `REPASSE_CHAVE_RECUSADA` |
| Risco, banco ou outro | `rejeitado` | `bloqueado` | erro `REPASSE_BLOQUEADO` |
| Erro transitório na criação | fica `enviando` | — | `REPASSE_ENVIO_INCERTO` |
| 4xx na criação | fica `enviando` | fica `em_envio` | `REPASSE_ENVIO_INCERTO` |

Se o erro transitório ocorrer na criação, o próximo ciclo reenvia a mesma referência. Se a consulta indicar um estado intermediário, o próximo ciclo consulta o mesmo envio.

Inclua um teste que começa com `success/in_progress`, retorna `success/accredited` numa consulta posterior e verifica que o repasse só conclui nessa segunda resposta, com um único POST de criação. A documentação de status do Mercado Pago distingue os dois estados: https://www.mercadopago.com.br/developers/pt/docs/payouts/resources/transaction-status-and-errors

O ciclo é único por processo: chamadas concorrentes reaproveitam o ciclo em andamento e agendam mais um. `acionar()` nunca lança. A chave em claro só existe na memória durante a chamada.

- [x] **Step 1: Write the failing test**

Substitua `backend/test/fakes-mp.ts` por:

```ts
// backend/test/fakes-mp.ts
import { criarSimuladorMercadoPago, type SimuladorMercadoPago } from '../src/mercadopago/simulador.js';
import type { CorpoPagamentoMp, GatewayMercadoPago, PedidoPayout } from '../src/mercadopago/tipos.js';

type Metodo = keyof GatewayMercadoPago;

/**
 * Gateway falso programável: o simulador (mesmo contrato e mesmos tokens/chaves) mais registro das chamadas e falhas
 * injetadas. `falhar` lança ANTES de chegar ao MP; `falharDepois` executa e perde a resposta (timeout depois do aceite).
 * Não é *.test.ts.
 */
export interface GatewayFalso extends SimuladorMercadoPago {
  readonly chamadas: Array<{ metodo: Metodo; argumentos: unknown[] }>;
  readonly corpos: CorpoPagamentoMp[];
  /** Pedidos de payout na ordem (inclusive reenvios da mesma referência). */
  readonly payouts: PedidoPayout[];
  falhar(metodo: Metodo, erro: Error): void;
  falharDepois(metodo: Metodo, erro: Error): void;
  quantas(metodo: Metodo): number;
}

export function criarGatewayFalso(): GatewayFalso {
  const simulador = criarSimuladorMercadoPago();
  const chamadas: Array<{ metodo: Metodo; argumentos: unknown[] }> = [];
  const corpos: CorpoPagamentoMp[] = [];
  const payouts: PedidoPayout[] = [];
  const antes = new Map<Metodo, Error[]>();
  const depois = new Map<Metodo, Error[]>();
  const enfileirar = (fila: Map<Metodo, Error[]>, metodo: Metodo, erro: Error) => fila.set(metodo, [...(fila.get(metodo) ?? []), erro]);
  async function executar<T>(metodo: Metodo, argumentos: unknown[], real: () => Promise<T>): Promise<T> {
    chamadas.push({ metodo, argumentos });
    const erroAntes = antes.get(metodo)?.shift();
    if (erroAntes) throw erroAntes;
    const resultado = await real();
    const erroDepois = depois.get(metodo)?.shift();
    if (erroDepois) throw erroDepois;
    return resultado;
  }
  return {
    chamadas,
    corpos,
    payouts,
    falhar: (metodo, erro) => { enfileirar(antes, metodo, erro); },
    falharDepois: (metodo, erro) => { enfileirar(depois, metodo, erro); },
    quantas: metodo => chamadas.filter(c => c.metodo === metodo).length,
    criarPagamento(corpo, opcoes) {
      corpos.push(structuredClone(corpo));
      return executar('criarPagamento', [opcoes], () => simulador.criarPagamento(corpo, opcoes));
    },
    consultarPagamento: id => executar('consultarPagamento', [id], () => simulador.consultarPagamento(id)),
    buscarPagamentoPorReferencia: referencia => executar('buscarPagamentoPorReferencia', [referencia], () => simulador.buscarPagamentoPorReferencia(referencia)),
    cancelarPagamento: id => executar('cancelarPagamento', [id], () => simulador.cancelarPagamento(id)),
    estornarPagamento: (id, idempotencia) => executar('estornarPagamento', [id, idempotencia], () => simulador.estornarPagamento(id, idempotencia)),
    criarPayout(pedido) {
      payouts.push({ ...pedido });
      return executar('criarPayout', [{ ...pedido }], () => simulador.criarPayout(pedido));
    },
    consultarTransacaoPayout: (payoutId, transacaoId) =>
      executar('consultarTransacaoPayout', [payoutId, transacaoId], () => simulador.consultarTransacaoPayout(payoutId, transacaoId)),
    definirStatus: (id, status, statusDetail) => simulador.definirStatus(id, status, statusDetail),
  };
}
```

```ts
// backend/test/repasse-processador.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { CHAVES_SIMULADAS } from '../src/mercadopago/simulador.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import type { DadosDeRegistro, NivelDeRegistro } from '../src/registro.js';
import { criarProcessadorDeRepasses, esperaAposSaldoInsuficiente } from '../src/repasse/processador.js';
import { aadDaChavePix } from '../src/repasse/tipos.js';
import { EVENTO } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';
import { criarRepasseStoreFalso } from './fakes-repasse.js';

function montar() {
  const cifra = criarCifra(randomBytes(32));
  const store = criarRepasseStoreFalso();
  const gateway = criarGatewayFalso();
  const logs: Array<{ nivel: NivelDeRegistro; evento: string; dados: DadosDeRegistro }> = [];
  const processador = criarProcessadorDeRepasses({ store, gateway, cifra, registrar: (nivel, evento, dados = {}) => { logs.push({ nivel, evento, dados }); } });
  /** Artista com chave (e-mail) e um repasse pronto. */
  const repasseCom = async (chave: string, valorCentavos = 85_000) => {
    const artistaId = randomUUID();
    await store.salvarChave(artistaId, { tipo: 'EMAIL', cifrada: cifra.cifrar(chave, aadDaChavePix(artistaId)) });
    const contratacaoId = randomUUID();
    const cobrancaId = randomUUID();
    store.vincularCobranca(cobrancaId, contratacaoId);
    const repasse = await store.ganchos.criar(null, { cobrancaId, artistaId, valorCentavos });
    assert.ok(repasse?.pronto);
    return { artistaId, repasseId: repasse.id, contratacaoId, cobrancaId };
  };
  const payouts = () => gateway.payouts;
  return { cifra, store, gateway, logs, processador, repasseCom, payouts };
}

test('backoff do saldo insuficiente: 5 min, 15 min, 1 h e depois 6 h', () => {
  assert.deepEqual([1, 2, 3, 4, 10].map(esperaAposSaldoInsuficiente), [5, 15, 60, 360, 360]);
});

test('sucesso: um payout com referência <id>-1, a chave decifrada e o valor; repasse concluído', async () => {
  const { store, processador, repasseCom, payouts, logs } = montar();
  const { repasseId, contratacaoId } = await repasseCom('ana.recebe@teste.example');
  await processador.executar();
  assert.deepEqual(payouts(), [{ referencia: `${repasseId}-1`, valorCentavos: 85_000, chaveTipo: 'EMAIL', chave: 'ana.recebe@teste.example' }]);
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'concluido');
  await processador.executar();
  assert.equal(payouts().length, 1, 'concluído não envia de novo');
  assert.ok(logs.some(l => l.evento === 'REPASSE_CONCLUIDO'));
  assert.ok(!JSON.stringify(logs).includes('ana.recebe'), 'chave Pix fora do log');
});

test('saldo insuficiente: log PAYOUT_SALDO_INSUFICIENTE, backoff e nova referência só depois da rejeição', async () => {
  const { store, processador, repasseCom, payouts, logs } = montar();
  const { repasseId, contratacaoId } = await repasseCom(CHAVES_SIMULADAS.semSaldo);
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'pronto');
  const alerta = logs.find(l => l.evento === 'PAYOUT_SALDO_INSUFICIENTE');
  assert.deepEqual([alerta?.nivel, alerta?.dados.repasseId, alerta?.dados.esperaMinutos], ['erro', repasseId, 5]);
  await processador.executar();
  assert.equal(payouts().length, 1, 'dentro do backoff');
  store.vencerTentativas(repasseId);
  await processador.executar();
  assert.deepEqual(payouts().map(p => p.referencia), [`${repasseId}-1`, `${repasseId}-2`]);
  assert.equal(logs.filter(l => l.evento === 'PAYOUT_SALDO_INSUFICIENTE').at(-1)?.dados.esperaMinutos, 15);
  assert.deepEqual(store.envios(repasseId).map(e => e.estado), ['rejeitado', 'rejeitado']);
});

test('chave recusada pelo MP: repasse volta a aguardando_chave e o resumo acusa', async () => {
  const { store, processador, repasseCom } = montar();
  const { artistaId, contratacaoId } = await repasseCom(CHAVES_SIMULADAS.invalida);
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'aguardando_chave');
  assert.equal((await store.resumo(artistaId)).chaveRecusada, true);
});

test('resposta perdida depois do aceite: reenvia a MESMA referência e não duplica a transferência', async () => {
  const { store, gateway, processador, repasseCom, payouts } = montar();
  const { repasseId, contratacaoId } = await repasseCom('ana@teste.example');
  gateway.falharDepois('criarPayout', new ErroMercadoPago('transitorio', null, 'timeout'));
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'em_envio');
  await processador.executar();
  assert.equal(payouts().length, 1, 'espera a próxima consulta');
  store.vencerConsultas();
  await processador.executar();
  assert.deepEqual(payouts().map(p => p.referencia), [`${repasseId}-1`, `${repasseId}-1`]);
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'concluido');
  assert.deepEqual(store.envios(repasseId).map(e => [e.tentativa, e.estado]), [[1, 'sucesso']]);
});

test('consulta falhou: o item é adiado e o próximo ciclo conclui', async () => {
  const { store, gateway, processador, repasseCom } = montar();
  const { contratacaoId } = await repasseCom('ana@teste.example');
  gateway.falhar('consultarTransacaoPayout', new ErroMercadoPago('transitorio', 503, 'indisponível'));
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'em_envio');
  store.vencerConsultas();
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'concluido');
});

test('erro definitivo na criação: bloqueado com log REPASSE_BLOQUEADO (ação pelo admin-cli)', async () => {
  const { store, gateway, processador, repasseCom, logs } = montar();
  const { contratacaoId } = await repasseCom('ana@teste.example');
  gateway.falhar('criarPayout', new ErroMercadoPago('definitivo', 400, 'bad request'));
  await processador.executar();
  assert.equal(await store.estadoPorContratacao(contratacaoId), 'bloqueado');
  assert.ok(logs.some(l => l.nivel === 'erro' && l.evento === 'REPASSE_BLOQUEADO'));
});

test('ciclos simultâneos no mesmo processo: um ciclo por vez, uma transferência por repasse', async () => {
  const { processador, repasseCom, payouts } = montar();
  const ids = await Promise.all([repasseCom('a@teste.example'), repasseCom('b@teste.example')]);
  await Promise.all([processador.executar(), processador.executar(), processador.executar()]);
  assert.deepEqual(payouts().map(p => p.referencia).sort(), ids.map(i => `${i.repasseId}-1`).sort());
});

test('ponta a ponta (fakes): Pix aprovado confirma, cria o repasse e o processador transfere parcela − comissão', async () => {
  const cifra = criarCifra(randomBytes(32));
  const repasses = criarRepasseStoreFalso();
  const contratacoes = criarContratacaoStoreFalso({ ganchos: repasses.ganchos });
  const gateway = criarGatewayFalso();
  const processador = criarProcessadorDeRepasses({ store: repasses, gateway, cifra, registrar: () => {} });
  const pagamento = criarPagamentoServico({ store: contratacoes, gateway, cifra, registrar: () => {}, aposConfirmar: () => processador.acionar() });
  const artista = randomUUID();
  const contratante = randomUUID();
  contratacoes.definirArtista(artista, 'Ana');
  contratacoes.definirContratante(contratante, { nome: 'Caio', email: 'caio@teste.example', telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar('52998224725', contratante) } });
  await repasses.salvarChave(artista, { tipo: 'EMAIL', cifrada: cifra.cifrar('ana@teste.example', aadDaChavePix(artista)) });
  const data = somarDias(hojeDaAgenda(new Date()), 40);
  const reserva = await contratacoes.reservar({
    contratanteId: contratante, artistaId: artista, chaveIdempotencia: randomUUID(), data, horaInicio: 20, horas: [20, 21],
    inicioEm: instanteDoBloco(data, 20), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
  });
  assert.ok(reserva.ok);
  await pagamento.pagar(contratante, reserva.id, { forma: 'metade', metodo: 'pix', deviceId: null }, { ip: null });
  const mpId = (await contratacoes.ultimaCobranca(reserva.id))?.mpPaymentId;
  assert.ok(mpId);
  gateway.definirStatus(mpId, 'approved', 'accredited');
  await pagamento.processarNotificacao(mpId);
  await processador.executar(); // espera o ciclo acionado pela confirmação
  assert.deepEqual(gateway.payouts.map(p => [p.valorCentavos, p.chave]), [[35_000, 'ana@teste.example']], 'metade de R$ 1.000: 500 − 150');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-processador.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` (`repasse/processador.js`).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/processador.ts
import { ErroMercadoPago, type GatewayMercadoPago } from '../mercadopago/tipos.js';
import type { Cifra } from '../perfil/cifra.js';
import { registrarNoConsole, type Registrar } from '../registro.js';
import { classificarTransacaoPayout } from './status-payout.js';
import { aadDaChavePix, type EnvioVivo, type RepasseStore } from './tipos.js';

/** Backoff do saldo insuficiente (Spec §9.5): 5 min, 15 min, 1 h e depois a cada 6 h, sem limite de tentativas. */
const ESPERAS_SALDO_MINUTOS = [5, 15, 60] as const;
export const esperaAposSaldoInsuficiente = (tentativa: number) => ESPERAS_SALDO_MINUTOS[tentativa - 1] ?? 360;

export interface ProcessadorDeRepasses {
  /** Um ciclo: retoma envios em aberto e inicia os prontos. Se já houver um ciclo rodando, devolve o mesmo e agenda mais um. */
  executar(): Promise<void>;
  /** Dispara um ciclo sem esperar (após confirmação e após cadastro de chave). Nunca lança. */
  acionar(): void;
}

interface Dependencias {
  store: RepasseStore;
  gateway: GatewayMercadoPago;
  cifra: Cifra;
  registrar?: Registrar;
  lote?: number;
}

/**
 * Processador de Payouts (Spec §9.5 e §7.4). Cada item: transação curta → chamada ao MP → transação curta.
 * Nova referência só existe depois que a CONSULTA confirma a rejeição da anterior; resultado desconhecido = reenviar a
 * mesma referência (mesma X-Idempotency-Key). Falha de um item não interrompe os outros.
 */
export function criarProcessadorDeRepasses({ store, gateway, cifra, registrar = registrarNoConsole, lote = 20 }: Dependencias): ProcessadorDeRepasses {
  const dadosDe = (e: EnvioVivo) => ({ repasseId: e.repasseId, referencia: e.referencia, tentativa: e.tentativa });

  async function enviar(envio: EnvioVivo) {
    const chave = cifra.decifrar(envio.chave.cifrada, aadDaChavePix(envio.artistaId));
    let aceite: { payoutId: string; transacaoId: string | null };
    try {
      aceite = await gateway.criarPayout({ referencia: envio.referencia, valorCentavos: envio.valorCentavos, chaveTipo: envio.chave.tipo, chave });
    } catch (erro) {
      if (erro instanceof ErroMercadoPago && erro.tipo === 'definitivo') {
        // 4xx: nada foi transferido por esta chamada, mas um reenvio pode ter colidido com um aceite anterior. Ação humana.
        await store.rejeitar(envio.referencia, { status: null, statusDetail: `http_${erro.status ?? 0}` }, { estado: 'bloqueado', motivo: `erro_mp_${erro.status ?? 0}` });
        registrar('erro', 'REPASSE_BLOQUEADO', { ...dadosDe(envio), status: erro.status });
        return;
      }
      registrar('aviso', 'REPASSE_ENVIO_INCERTO', dadosDe(envio)); // fica `enviando`: o próximo ciclo reenvia a MESMA referência
      return;
    }
    await store.registrarAceite(envio.referencia, aceite);
    await consultar({ ...envio, estado: 'enviado', mpPayoutId: aceite.payoutId, mpTransacaoId: aceite.transacaoId });
  }

  async function consultar(envio: EnvioVivo) {
    if (!envio.mpPayoutId) return;
    const transacao = await gateway.consultarTransacaoPayout(envio.mpPayoutId, envio.mpTransacaoId);
    if (!transacao) {
      registrar('aviso', 'REPASSE_CONSULTA_SEM_RESULTADO', dadosDe(envio));
      return;
    }
    const resposta = { status: transacao.status, statusDetail: transacao.statusDetail };
    const dados = { ...dadosDe(envio), status: transacao.status, detalhe: transacao.statusDetail };
    switch (classificarTransacaoPayout(transacao.status, transacao.statusDetail)) {
      case 'sucesso':
        if (await store.concluir(envio.referencia, resposta)) registrar('info', 'REPASSE_CONCLUIDO', dados);
        return;
      case 'pendente':
        return;
      case 'saldo_insuficiente': {
        const esperaMinutos = esperaAposSaldoInsuficiente(envio.tentativa);
        await store.rejeitar(envio.referencia, resposta, { estado: 'pronto', motivo: 'saldo_insuficiente', esperaMinutos });
        registrar('erro', 'PAYOUT_SALDO_INSUFICIENTE', { ...dados, esperaMinutos }); // sinal para repor o saldo de reserva
        return;
      }
      case 'chave_invalida':
        await store.rejeitar(envio.referencia, resposta, { estado: 'aguardando_chave', motivo: 'chave_invalida' });
        registrar('aviso', 'REPASSE_CHAVE_RECUSADA', dados);
        return;
      case 'bloqueado':
        await store.rejeitar(envio.referencia, resposta, { estado: 'bloqueado', motivo: (transacao.statusDetail ?? transacao.status).slice(0, 80) });
        registrar('erro', 'REPASSE_BLOQUEADO', dados);
        return;
    }
  }

  async function cuidar(envio: EnvioVivo) {
    try {
      if (envio.estado === 'enviando') await enviar(envio);
      else await consultar(envio);
    } catch {
      registrar('aviso', 'REPASSE_ITEM_ADIADO', dadosDe(envio)); // erro transitório: o próximo ciclo tenta de novo
    }
  }

  async function ciclo() {
    for (const envio of await store.enviosEmAberto(lote)) await cuidar(envio);
    for (const envio of await store.iniciarEnvios(lote)) await cuidar(envio);
  }

  let emAndamento: Promise<void> | null = null;
  let deNovo = false;
  const executar = (): Promise<void> => {
    if (emAndamento) { deNovo = true; return emAndamento; }
    emAndamento = (async () => {
      try {
        do { deNovo = false; await ciclo(); } while (deNovo);
      } finally {
        emAndamento = null;
      }
    })();
    return emAndamento;
  };

  return {
    executar,
    acionar() {
      executar().catch(() => registrar('erro', 'PROCESSADOR_DE_REPASSES_FALHOU'));
    },
  };
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-processador.test.ts test/contratacao-pagamento.test.ts test/webhook-mp-http.test.ts && npm run typecheck`
Expected: PASS (9 testes novos; os da E6 que usam `fakes-mp.ts` inalterados); typecheck sem erros.

### Task 37: Rotas do repasse, estado do repasse para o artista e concorrência real

**Files:**
- Create: `backend/src/repasse/rotas.ts`
- Modify: `backend/src/server.ts`, `backend/src/contratacao/tipos.ts`, `backend/src/contratacao/visao.ts`, `backend/src/contratacao/servico.ts`, `backend/test/contratacao-servico.test.ts`, `backend/test/repasse-pg.test.ts`
- Test: `backend/test/repasse-http.test.ts`

Rotas da Spec §14.1:
- `GET /repasses/resumo`;
- `PUT /repasses/chave` com `strictObject`. Erros: 400 `dados_invalidos`/`chave_invalida`; 403 `senha_incorreta`; 429 com `Retry-After`.

O detalhe da contratação para o artista ganha `repasse: {estado} | null` (Spec §14.1, "seu repasse e estado do repasse"), consultado só se a contratação está confirmada.

Os testes PG provam:
- a ausência de transferência dupla com dois processadores e com "Confirmar chave" duplo;
- a serialização confirmação × cadastro de chave.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/repasse-http.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { criarLimitador } from '../src/auth/limites.js';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { criarRepasseServico } from '../src/repasse/servico.js';
import { createHandler } from '../src/server.js';
import { criarRepasseStoreFalso } from './fakes-repasse.js';

const ARTISTA = randomUUID();
const SESSOES: Record<string, UsuarioPublico> = {
  ['a'.repeat(43)]: { id: ARTISTA, nome: 'Ana Artista', email: 'ana@teste.example', papel: 'artista' },
  ['b'.repeat(43)]: { id: randomUUID(), nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
};
const cookie = (letra: 'a' | 'b') => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};
const SENHA = 'senha-correta-de-teste';

async function iniciar() {
  const store = criarRepasseStoreFalso();
  const senhasConferidas: string[] = [];
  const servico = criarRepasseServico({
    store, cifra: criarCifra(randomBytes(32)), limiteSenha: criarLimitador(2, 60_000), registrar: () => {},
    conferirSenha: async (email, senha) => { senhasConferidas.push(email); return senha === SENHA; },
  });
  const server = createServer(createHandler({ auth, repasse: { servico } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const pedir = (metodo: string, caminho: string, opcoes: { cookie?: 'a' | 'b'; json?: unknown } = {}) => fetch(base + caminho, {
    method: metodo,
    headers: { ...(opcoes.cookie ? { Cookie: cookie(opcoes.cookie) } : {}), ...(opcoes.json !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: opcoes.json !== undefined ? JSON.stringify(opcoes.json) : undefined,
  });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { pedir, fechar, store, senhasConferidas };
}
const codigo = async (resposta: Response) => ((await resposta.json()) as { codigo: string }).codigo;

test('repasse HTTP: só o artista', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  assert.equal((await pedir('GET', '/repasses/resumo')).status, 401);
  assert.equal((await pedir('GET', '/repasses/resumo', { cookie: 'b' })).status, 403);
  assert.equal((await pedir('PUT', '/repasses/chave', { cookie: 'b', json: { tipo: 'EMAIL', chave: 'x@y.example', senhaAtual: SENHA } })).status, 403);
});

test('repasse HTTP: chave com senha, mascarada; erros 400/403/429; resumo', async t => {
  const { pedir, fechar, store, senhasConferidas } = await iniciar();
  t.after(fechar);
  await store.ganchos.criar(null, { cobrancaId: randomUUID(), artistaId: ARTISTA, valorCentavos: 85_000 });
  assert.deepEqual(await (await pedir('GET', '/repasses/resumo', { cookie: 'a' })).json(),
    { chave: null, pendenteSemChaveCentavos: 85_000, chaveRecusada: false, emProcessamentoCentavos: 0, recebidoCentavos: 0 });
  for (const invalido of [{ tipo: 'EMAIL', chave: 'x@y.example' }, { tipo: 'BOLETO', chave: 'x', senhaAtual: SENHA }, { tipo: 'EMAIL', chave: 'x@y.example', senhaAtual: SENHA, extra: 1 }]) {
    const resposta = await pedir('PUT', '/repasses/chave', { cookie: 'a', json: invalido });
    assert.deepEqual([resposta.status, await codigo(resposta)], [400, 'dados_invalidos'], JSON.stringify(invalido));
  }
  const invalida = await pedir('PUT', '/repasses/chave', { cookie: 'a', json: { tipo: 'CPF', chave: '111.111.111-11', senhaAtual: SENHA } });
  assert.deepEqual([invalida.status, await codigo(invalida)], [400, 'chave_invalida']);
  const salva = await pedir('PUT', '/repasses/chave', { cookie: 'a', json: { tipo: 'EMAIL', chave: 'ana.recebe@teste.example', senhaAtual: SENHA } });
  assert.equal(salva.status, 200);
  assert.deepEqual(await salva.json(), { chave: { tipo: 'EMAIL', mascarada: 'a***@teste.example' }, repassesDisparados: 1, totalCentavos: 85_000 });
  assert.deepEqual(senhasConferidas, ['ana@teste.example'], 'a senha é a do e-mail da sessão');
  const resumo = (await (await pedir('GET', '/repasses/resumo', { cookie: 'a' })).json()) as { chave: unknown; emProcessamentoCentavos: number };
  assert.deepEqual([resumo.chave, resumo.emProcessamentoCentavos], [{ tipo: 'EMAIL', mascarada: 'a***@teste.example' }, 85_000]);
  assert.ok(!JSON.stringify(resumo).includes('ana.recebe'), 'a chave nunca sai completa');
  for (let i = 0; i < 2; i++) {
    const errada = await pedir('PUT', '/repasses/chave', { cookie: 'a', json: { tipo: 'EMAIL', chave: 'outra@teste.example', senhaAtual: 'errada' } });
    assert.deepEqual([errada.status, await codigo(errada)], [403, 'senha_incorreta']);
  }
  const bloqueada = await pedir('PUT', '/repasses/chave', { cookie: 'a', json: { tipo: 'EMAIL', chave: 'outra@teste.example', senhaAtual: SENHA } });
  assert.equal(bloqueada.status, 429);
  assert.ok(Number(bloqueada.headers.get('retry-after')) > 0);
});
```

Em `backend/test/contratacao-servico.test.ts`:
- no teste "ver e listar por papel", acrescente `repasse: null,` ao objeto esperado da visão do artista, depois de `valores: {...}`;
- acrescente ao fim do arquivo:

```ts
test('artista vê o estado do repasse da contratação confirmada (E7)', async () => {
  const store = criarContratacaoStoreFalso();
  store.definirArtista(ARTISTA, 'Ana Artista');
  const artista: ArtistaContratavel = {
    usuarioId: ARTISTA, nome: 'Ana Artista', slug: 'ana-artista', condicoes: { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: [] },
  };
  const consultados: string[] = [];
  const servico = criarContratacaoServico({
    store, condicoes: { porSlug: async () => artista }, consultaCep: { consultar: async () => CEP_SP },
    estadoDoRepasse: async id => { consultados.push(id); return 'aguardando_chave'; },
  });
  const a = randomUUID();
  store.definirContratante(a, { nome: 'Caio', email: 'caio@teste.example', telefone: '11987654321', documento: { tipo: 'cpf', cifrado: Buffer.from('x') } });
  const r = await servico.reservar(a, entrada());
  assert.ok(r.ok);
  assert.equal(await servico.ver({ id: ARTISTA, papel: 'artista' }, r.id), null);
  assert.deepEqual(consultados, [], 'não consulta repasse de contratação não confirmada');
  const preparo = await store.prepararCobranca({ contratacaoId: r.id, contratanteId: a, metodo: 'pix', valores: { forma: 'total', ...dividir(100_000, 'total') } });
  assert.ok(preparo.ok);
  await store.aplicarPagamento({ cobrancaId: preparo.cobranca.id, classe: 'aprovado', mpPaymentId: 7, mpStatus: 'approved', mpStatusDetail: null, pix: null, desafio: null });
  const visao = await servico.ver({ id: ARTISTA, papel: 'artista' }, r.id);
  assert.ok(visao && 'repasse' in visao);
  assert.deepEqual([visao.repasse, visao.valores.repasseCentavos], [{ estado: 'aguardando_chave' }, 85_000]);
});
```

Em `backend/test/repasse-pg.test.ts`, acrescente aos imports:

```ts
import { randomBytes } from 'node:crypto';
import { criarCifra } from '../src/perfil/cifra.js';
import { criarProcessadorDeRepasses } from '../src/repasse/processador.js';
import { aadDaChavePix } from '../src/repasse/tipos.js';
import { criarGatewayFalso } from './fakes-mp.js';
```

e troque o comentário `// Task 37 e E8 acrescentam subtestes aqui, antes do finally.` por:

```ts
    // Task 37: concorrência real contra transferência dupla e repasse preso (Spec §17, "Transferência duplicada").
    const cifra = criarCifra(randomBytes(32));
    const chaveDe = (artistaId: string) => ({ tipo: 'EMAIL' as const, cifrada: cifra.cifrar(`${artistaId.slice(0, 8)}@teste.example`, aadDaChavePix(artistaId)) });
    const enviosVivos = async (repasseId: string) => (await pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM primeshow.repasse_envios WHERE repasse_id = $1 AND estado IN ('enviando', 'enviado', 'sucesso')`, [repasseId])).rows[0]?.total;
    /** Dois processadores (como dois ciclos do reconciliador) no mesmo banco e no mesmo MP falso. */
    const processadores = () => {
      const gateway = criarGatewayFalso();
      const criar = () => criarProcessadorDeRepasses({ store: repasses, gateway, cifra, registrar: () => {}, lote: 500 });
      return { gateway, a: criar(), b: criar() };
    };

    await t.test('concorrência: dois processadores em paralelo → um envio e uma transferência por repasse', async () => {
      const artista = await novoUsuario('artista');
      await repasses.salvarChave(artista, chaveDe(artista));
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const { cobrancaId } = await novaCobranca(artista);
        const criado = await ambiente.criarRepasse({ cobrancaId, artistaId: artista, valorCentavos: 85_000 });
        assert.ok(criado?.pronto);
        ids.push(criado.id);
      }
      const { gateway, a, b } = processadores();
      await Promise.all([a.executar(), b.executar()]);
      const nossas = gateway.payouts.map(p => p.referencia).filter(r => ids.some(id => r.startsWith(id)));
      assert.deepEqual(nossas.sort(), ids.map(id => `${id}-1`).sort(), 'cada repasse transferido uma vez');
      for (const id of ids) assert.equal(await enviosVivos(id), 1);
      const { rows } = await pool.query<{ estado: string }>('SELECT DISTINCT estado FROM primeshow.repasses WHERE id = ANY($1::uuid[])', [ids]);
      assert.deepEqual(rows, [{ estado: 'concluido' }]);
    });

    await t.test('concorrência: "Confirmar chave" duas vezes em paralelo → um envio por repasse', async () => {
      const artista = await novoUsuario('artista');
      const ids: string[] = [];
      for (let i = 0; i < 2; i++) {
        const { cobrancaId } = await novaCobranca(artista);
        const criado = await ambiente.criarRepasse({ cobrancaId, artistaId: artista, valorCentavos: 35_000 });
        assert.ok(criado && !criado.pronto);
        ids.push(criado.id);
      }
      const liberacoes = await Promise.all([repasses.salvarChave(artista, chaveDe(artista)), repasses.salvarChave(artista, chaveDe(artista))]);
      assert.deepEqual(liberacoes.map(l => l.disparados).sort(), [0, 2], 'só a primeira libera');
      const { gateway, a, b } = processadores();
      await Promise.all([a.executar(), b.executar()]);
      for (const id of ids) {
        assert.equal(await enviosVivos(id), 1);
        assert.equal(gateway.payouts.filter(p => p.referencia.startsWith(id)).length, 1);
      }
    });

    await t.test('concorrência: confirmação × cadastro da chave → o repasse nunca fica aguardando com chave salva', async () => {
      for (let rodada = 0; rodada < 5; rodada++) {
        const artista = await novoUsuario('artista');
        const { cobrancaId } = await novaCobranca(artista);
        const [criado] = await Promise.all([
          ambiente.criarRepasse({ cobrancaId, artistaId: artista, valorCentavos: 85_000 }),
          repasses.salvarChave(artista, chaveDe(artista)),
        ]);
        assert.ok(criado);
        const { rows } = await pool.query<{ estado: string }>('SELECT estado FROM primeshow.repasses WHERE id = $1', [criado.id]);
        assert.equal(rows[0]?.estado, 'pronto', `rodada ${rodada}`);
      }
    });
    // E8 acrescenta subtestes aqui, antes do finally.
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-http.test.ts test/contratacao-servico.test.ts test/repasse-pg.test.ts`
Expected: FAIL (`repasse` não existe em `Dependencias`: 404; `estadoDoRepasse` e `repasse` ausentes na visão do artista; `repasse/processador.js` só é importado no teste PG).

- [x] **Step 3: Write minimal implementation**

```ts
// backend/src/repasse/rotas.ts
import { z } from 'zod';
import { exigirSessao } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { json, lerCorpoJson } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import { TIPOS_CHAVE_PIX } from './chave-pix.js';
import type { RepasseServico } from './tipos.js';

const ChaveSchema = z.strictObject({
  tipo: z.enum(TIPOS_CHAVE_PIX),
  chave: z.string().max(100),
  senhaAtual: z.string().min(1).max(200),
});

/** Só o artista, sempre sobre os próprios repasses (o id vem da sessão). */
export function rotasDoRepasse(auth: AuthHttp, repasse: RepasseServico): Array<[string, Metodos]> {
  const resumo: Manipulador = async (request, response) => {
    const usuario = await exigirSessao(auth, request, response, 'artista');
    if (!usuario) return;
    json(response, 200, await repasse.resumo(usuario.id));
  };

  const salvarChave: Manipulador = async (request, response) => {
    const usuario = await exigirSessao(auth, request, response, 'artista');
    if (!usuario) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = ChaveSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Escolha o tipo, informe a chave e a senha atual.', codigo: 'dados_invalidos' });
    const resultado = await repasse.salvarChave({ id: usuario.id, email: usuario.email }, dados.data);
    if (resultado.ok) {
      const { ok: _ok, ...corpoResposta } = resultado;
      return json(response, 200, corpoResposta);
    }
    switch (resultado.motivo) {
      case 'chave_invalida': return json(response, 400, { erro: 'Chave Pix inválida para o tipo escolhido.', codigo: 'chave_invalida' });
      case 'senha_incorreta': return json(response, 403, { erro: 'Senha atual incorreta.', codigo: 'senha_incorreta' });
      case 'limite':
        return json(response, 429, { erro: 'Muitas tentativas. Aguarde e tente de novo.', codigo: 'limite' }, { 'Retry-After': String(resultado.esperaSegundos) });
    }
  };

  return [
    ['/repasses/resumo', { GET: resumo }],
    ['/repasses/chave', { PUT: salvarChave }],
  ];
}
```

Em `backend/src/server.ts`:
- acrescente `import { rotasDoRepasse } from './repasse/rotas.js';` e `import type { RepasseServico } from './repasse/tipos.js';`;
- em `Dependencias`, depois de `webhookMp?: ...`:

```ts
  /** Sem isto, resumo e chave Pix do repasse não existem (404). */
  repasse?: { servico: RepasseServico };
```

- em `createHandler`, depois da linha `if (deps.webhookMp) ...`:

```ts
  if (deps.repasse) rotas.push(...rotasDoRepasse(deps.auth, deps.repasse.servico));
```

Em `backend/src/contratacao/tipos.ts`:
- acrescente `import type { EstadoRepasse } from '../repasse/tipos.js';` (só tipo, sem ciclo em tempo de execução);
- em `ContratacaoDoArtista`, depois de `valores: {...};`:

```ts
  /** Estado do repasse desta contratação (E7); null se ainda não existe. */
  repasse: { estado: EstadoRepasse } | null;
```

Em `backend/src/contratacao/visao.ts`:
- acrescente `import type { EstadoRepasse } from '../repasse/tipos.js';`;
- troque a assinatura por `export function paraArtista(c: Contratacao, estadoDoRepasse: EstadoRepasse | null): ContratacaoDoArtista | null {`;
- acrescente ao objeto devolvido, depois de `valores: {...},`, a linha `repasse: estadoDoRepasse && { estado: estadoDoRepasse },`.

Em `backend/src/contratacao/servico.ts`:
- acrescente `import type { EstadoRepasse } from '../repasse/tipos.js';`;
- em `Dependencias`:

```ts
  /** Estado do repasse para o detalhe do artista (E7: repasseStore.estadoPorContratacao). */
  estadoDoRepasse?: (contratacaoId: string) => Promise<EstadoRepasse | null>;
```

- na desestruturação de `criarContratacaoServico`, acrescente `estadoDoRepasse = async () => null`;
- em `ver`, troque a linha do artista por:

```ts
      if (usuario.papel === 'artista' && c.artistaId === usuario.id) return c.estado === 'confirmada' ? paraArtista(c, await estadoDoRepasse(c.id)) : null;
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/repasse-http.test.ts test/contratacao-servico.test.ts && npm run typecheck`
Expected: PASS (2 testes HTTP; serviço com 11 testes); typecheck sem erros.

Run (PG real): `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/repasse-pg.test.ts`
Expected: PASS, com os 3 subtestes "concorrência". Se falharem, **não** ajuste o teste: a falha indica a ordem de locks ou `SKIP LOCKED` errados (Revisor: *Implementação*). Uma falha que a Spec não resolve é *Planejamento*.

### Fechamento da E7

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS (sem banco, os testes PG aparecem como skipped).

- [x] **Step 2 (obrigatório para aprovar a etapa):** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test --test-concurrency=1 test/*.test.ts`
Expected: tudo PASS, com `repasse-pg.test.ts`, `contratacao-pg.test.ts` e `agenda-ocupacoes-pg.test.ts` executados (não skipped).

Critérios da Spec §20 com evidência automatizada nesta etapa:
- **13:** repasse = parcela − comissão, no PG e no teste ponta a ponta.
- **14, parte backend:** com chave, o repasse é transferido logo após a aprovação; sem chave, fica pendente e é liberado ao confirmar a chave com a senha.
- **16, parte backend:** reprocessamento sem duplicar, com o log `PAYOUT_SALDO_INSUFICIENTE`. O `admin-cli` fica na E8.
- **17:** o repasse não é criado na aprovação tardia ou duplicada (E6) e é retido na devolução.
- **20:** a chave Pix fica fora dos logs e das respostas.

Ficam para a E8 a montagem real no `server.ts` (ganchos, processador acionado por `aposConfirmar` e `aposLiberar`, `conferirSenha`, `estadoDoRepasse`) e o laço do reconciliador. A Task 40 deve ligar:
- `createContratacaoStore(pool, GANCHOS_DO_REPASSE)`;
- `criarPagamentoServico({ ..., aposConfirmar: () => processador.acionar() })`;
- `criarRepasseServico({ ..., aposLiberar: () => processador.acionar() })`.

---


## Adendo ao Mapa de arquivos (Parte 1), decidido na E8

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `src/montagem-contratacao.ts` | criar | Liga stores, gateway (real ou simulado), serviços, ganchos do repasse, processador e reconciliador. Um lugar só para a montagem, testável no PostgreSQL sem TLS. `server.ts` só chama. |
| `src/mercadopago/rotas-simulador.ts` | criar | `POST /simulador/mercadopago/pagamentos/:id`, registrada só com `MP_AMBIENTE=simulado` (E2E). Fica fora de `simulador.ts`, que é só o gateway em memória. |
| `src/financeiro-admin.ts` | criar | Consultas e relatórios (texto) do `admin-cli` para repasses e cobranças. Só leitura. |
| `package.json` | modificar | Script `test:serial` (`--test-concurrency=1`) para os testes com PostgreSQL. |
| `test/contratacao-reconciliacao.test.ts`, `test/reconciliador.test.ts`, `test/simulador-http.test.ts`, `test/montagem-pg.test.ts`, `test/financeiro-admin.test.ts`, `test/logs-contratacao.test.ts` | criar | Ver cada tarefa. |

**Testes com PostgreSQL a partir da E8:** rode com `npm run test:serial`, não com `npm test`. O reconciliador e o processador do `montagem-pg.test.ts` varrem o banco inteiro (`SKIP LOCKED`), e em paralelo com outro arquivo PG pegariam as linhas dele. Sem as variáveis de banco, `npm test` continua o comando do dia a dia.

Comando PG (substitui o da seção "Comandos" a partir daqui):
`cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test npm run test:serial`

---

## E8 — Reconciliação e montagem

**Tasks 38 e 39.** Na criação incerta, conte apenas buscas por referência que completaram com resultado vazio para o limite de três. Timeout e falha de conexão ajustam o agendamento e mantêm a cobrança em consulta. Preserve a precisão do timestamp do agendamento como parte da condição que identifica a tentativa reservada. Revalide essa condição sob lock nas mutações e antes de pedir cancelamento ou estorno, com as chamadas externas fora da transação. Um erro definitivo de estorno permanece visível em `a_devolver` para revisão e fica fora da seleção automática.

Regras desta etapa (Spec §8.3, §10.5, §11, §16, §18.9):

- **Reserva por adiamento.** Cada item é reservado numa transação curta: `SKIP LOCKED`, `tentativas_envio + 1` e `proxima_acao_em` adiada. A chamada ao MP vem depois, fora de transação, e a aplicação usa outra transação curta. Duas instâncias da API nunca pegam a mesma cobrança.
- **Esperas:**
  - criação incerta: consulta depois de 1 min; nova consulta em 1 min e depois em 2 min;
  - pendente: reconsulta a cada 2 min;
  - estorno recusado: 5 min, 15 min, 1 h e depois 6 h, sem limite.

  Mudar de estado zera a contagem e torna a cobrança devida já. As colunas `tentativas_envio`/`proxima_acao_em` e o índice `cobrancas_fila` já existem (Task 24).
- **Criação incerta.** A reconciliação **consulta por `external_reference`** (`buscarPagamentoPorReferencia`) e não reenvia o `POST`. O corpo não é guardado (token de cartão de uso único, documento decifrado, device id), e reenviar outro corpo com a mesma chave tem comportamento não documentado [NV 19.4]. Achou: aplica. Depois da 3ª consulta sem achar: aplica `recusado` sem detalhe (o mesmo do 4xx na criação, Task 28). A contratação volta a `reservada` se o horário seguir livre. Se o MP aprovar depois, a aplicação aceita (recusada → aprovada).
- **Pendente:**
  1. Reconsulta; se o status mudou, aplica.
  2. Ainda pendente, Pix com `prazo_em` vencido (vencimento + 5 min) ou cartão no teto de 72 h: **cancela no MP**, reconsulta e só então aplica, o que libera o horário. Em `2018`, a reconsulta mostra o que houve.
  3. Cartão: renova a ocupação para `min(teto, agora + 15 min)` quando faltam **5 min ou menos**, antes de vencer, para o horário nunca ficar livre durante a análise. Se a renovação acha o horário tomado (API fora do ar), cancela.
- **`a_devolver`:**
  1. Consulta; se já está devolvido ou contestado, aplica.
  2. Senão, estorna com `X-Idempotency-Key = estorno-<cobrancaId>` e aplica a reconsulta.
  3. Estorno recusado → log de erro `ESTORNO_SEM_SALDO` e espera.
- **Reservas vencidas:** `reservada` com `reservada_ate` vencida há 24 h vai a `encerrada/expirada`, com `liberar()`. Só a linha da contratação é travada.
- **Laço:** a cada 30 s, contados do fim do ciclo anterior. Um ciclo por vez no processo, e o primeiro roda na partida. A falha de uma tarefa gera log e não para as outras.

---

### Task 38: Store da reconciliação (reserva de cobranças, renovação do cartão, reservas vencidas)

**Files:**
- Modify: `backend/src/contratacao/prazos.ts`, `backend/src/contratacao/tipos.ts`, `backend/src/contratacao/store.ts`
- Modify: `backend/test/fakes-contratacao.ts`, `backend/test/contrato-store-contratacao.ts`, `backend/test/contratacao-store-falso.test.ts`, `backend/test/contratacao-pg.test.ts`

Três operações novas no `ContratacaoStore`, com o mesmo contrato no fake e no SQL:
- `reservarCobrancasEmAberto(limite)` → `CobrancaEmAberto[]`;
- `renovarPrazoDoCartao(id)` → `'renovada' | 'indisponivel' | 'sem_efeito'`;
- `encerrarReservasVencidas(limite)` → ids.

Além delas, `mudarCobranca` passa a zerar a contagem quando o estado muda.

Locks:
- `reservarCobrancasEmAberto` trava só linhas de `cobrancas`, com `SKIP LOCKED`, e não espera ninguém.
- `renovarPrazoDoCartao` segue a ordem de sempre: artista → contratação → cobrança.
- `encerrarReservasVencidas` trava só a linha da contratação (`SKIP LOCKED`) e chama `liberar()`, que não usa lock.

- [x] **Step 1: Write the failing test**

Em `backend/test/contrato-store-contratacao.ts`, acrescente à interface `AmbienteDoStore`, depois de `agora(): Promise<Date>;`:

```ts
  /** Leva para o passado (em minutos) criada_em, prazo_em, limite_em, pix_expira_em e proxima_acao_em da cobrança. */
  envelhecerCobranca(cobrancaId: string, minutos: number): Promise<void>;
  /** Leva para o passado só o reservada_ate da contratação (as ocupações ficam como estão). */
  envelhecerReserva(contratacaoId: string, minutos: number): Promise<void>;
```

e acrescente ao fim de `verificarStoreDaContratacao`, antes da `}` final da função:

```ts

  // --- E8 (Task 38): reconciliação ---
  const emAberto = async (cobrancaId: string) => (await store.reservarCobrancasEmAberto(500)).find(i => i.cobranca.id === cobrancaId);

  await t.test('reconciliação: criando só entra depois de 1 min; cada reserva adia a próxima (1, 2, 4 min) e conta a tentativa', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'cartao');
    assert.equal(await emAberto(cobranca.id), undefined, 'criando há menos de 1 min');
    await amb.envelhecerCobranca(cobranca.id, 2);
    const primeira = await emAberto(cobranca.id);
    assert.equal(primeira?.tentativas, 1);
    assert.equal(primeira.cobranca.estado, 'criando');
    perto(primeira.agora, (await amb.agora()).getTime());
    assert.equal(await emAberto(cobranca.id), undefined, 'reservada por 1 min');
    await amb.envelhecerCobranca(cobranca.id, 1);
    assert.equal((await emAberto(cobranca.id))?.tentativas, 2);
    await amb.envelhecerCobranca(cobranca.id, 1);
    assert.equal(await emAberto(cobranca.id), undefined, 'a segunda espera é de 2 min');
    await amb.envelhecerCobranca(cobranca.id, 1);
    assert.equal((await emAberto(cobranca.id))?.tentativas, 3);
  });

  await t.test('reconciliação: pendente a cada 2 min; o mesmo estado não antecipa; a_devolver recomeça a contagem (5 min, 15 min...)', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cobranca = await preparar(id, a, 'pix');
    await aplicar(cobranca.id, 'pendente', { mpStatusDetail: 'pending_waiting_transfer' });
    assert.equal((await emAberto(cobranca.id))?.tentativas, 1, 'mudou de estado: devida já');
    assert.equal(await emAberto(cobranca.id), undefined);
    await amb.envelhecerCobranca(cobranca.id, 2);
    const segunda = await emAberto(cobranca.id);
    assert.equal(segunda?.tentativas, 2);
    assert.equal(segunda.cobranca.estado, 'pendente');
    await aplicar(cobranca.id, 'pendente');
    assert.equal(await emAberto(cobranca.id), undefined, 'reaplicar o mesmo estado não antecipa');
    await amb.vencerReserva(id);
    await reservar(pedido(b, artista));
    assert.equal((await aplicar(cobranca.id, 'aprovado'))?.efeito, 'a_devolver');
    assert.equal((await emAberto(cobranca.id))?.tentativas, 1, 'a_devolver recomeça do zero');
    await amb.envelhecerCobranca(cobranca.id, 4);
    assert.equal(await emAberto(cobranca.id), undefined, 'primeira espera do estorno: 5 min');
    await amb.envelhecerCobranca(cobranca.id, 2);
    assert.equal((await emAberto(cobranca.id))?.tentativas, 2);
    await amb.envelhecerCobranca(cobranca.id, 6);
    assert.equal(await emAberto(cobranca.id), undefined, 'segunda espera: 15 min');
  });

  await t.test('reconciliação: cobranças aprovadas e recusadas nunca entram', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const aprovada = await preparar(await reservar(pedido(a, artista)), a, 'cartao');
    await aplicar(aprovada.id, 'aprovado');
    const recusada = await preparar(await reservar(pedido(b, artista, { horaInicio: 14 })), b, 'cartao');
    await aplicar(recusada.id, 'recusado');
    await amb.envelhecerCobranca(aprovada.id, 60);
    await amb.envelhecerCobranca(recusada.id, 60);
    const ids = (await store.reservarCobrancasEmAberto(500)).map(i => i.cobranca.id);
    assert.ok(!ids.includes(aprovada.id) && !ids.includes(recusada.id));
  });

  await t.test('renovar prazo do cartão: só pendente de cartão; até agora + 15 min, nunca além do teto de 72 h', async () => {
    const [artista, a] = [await amb.novoArtista(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const cartao = await preparar(id, a, 'cartao');
    assert.equal(await store.renovarPrazoDoCartao(cartao.id), 'sem_efeito', 'ainda criando');
    await aplicar(cartao.id, 'pendente', { mpStatus: 'in_process', mpStatusDetail: 'pending_review_manual' });
    await amb.envelhecerCobranca(cartao.id, 12);
    assert.equal(await store.renovarPrazoDoCartao(cartao.id), 'renovada');
    perto((await store.ultimaCobranca(id))?.prazoEm ?? null, (await amb.agora()).getTime() + 15 * MINUTO);
    assert.deepEqual((await amb.ocupacoes(artista, data)).map(o => [o.contratacaoId, o.permanente]), [[id, false], [id, false]]);
    await amb.envelhecerCobranca(cartao.id, 72 * 60 - 20);
    assert.equal(await store.renovarPrazoDoCartao(cartao.id), 'renovada');
    const noTeto = await store.ultimaCobranca(id);
    assert.equal(noTeto?.prazoEm?.getTime(), noTeto?.limiteEm?.getTime(), 'faltando menos de 15 min, o prazo é o teto');
    await amb.envelhecerCobranca(cartao.id, 20);
    assert.equal(await store.renovarPrazoDoCartao(cartao.id), 'sem_efeito', 'passou do teto');
  });

  await t.test('renovar prazo: Pix não renova; com o horário tomado → indisponivel, sem mudar o prazo', async () => {
    const artista = await amb.novoArtista();
    const [a, b, c] = [await amb.novoContratante(), await amb.novoContratante(), await amb.novoContratante()];
    const pix = await preparar(await reservar(pedido(a, artista, { horaInicio: 14 })), a, 'pix');
    await aplicar(pix.id, 'pendente');
    assert.equal(await store.renovarPrazoDoCartao(pix.id), 'sem_efeito');
    const id = await reservar(pedido(b, artista));
    const cartao = await preparar(id, b, 'cartao');
    await aplicar(cartao.id, 'pendente', { mpStatus: 'in_process' });
    await amb.vencerReserva(id);
    await reservar(pedido(c, artista));
    const antes = (await store.ultimaCobranca(id))?.prazoEm?.getTime();
    assert.equal(await store.renovarPrazoDoCartao(cartao.id), 'indisponivel');
    assert.equal((await store.ultimaCobranca(id))?.prazoEm?.getTime(), antes);
  });

  await t.test('reservas vencidas: encerradas como expiradas só 24 h depois de reservada_ate, uma vez, com o horário liberado', async () => {
    const artista = await amb.novoArtista();
    const [a, b] = [await amb.novoContratante(), await amb.novoContratante()];
    const id = await reservar(pedido(a, artista));
    const aguardando = await reservar(pedido(b, artista, { horaInicio: 14 }));
    await preparar(aguardando, b);
    await amb.envelhecerReserva(id, 23 * 60 + 30);
    await amb.envelhecerReserva(aguardando, 48 * 60);
    assert.ok(!(await store.encerrarReservasVencidas(500)).includes(id), 'carência de 24 h');
    assert.equal((await amb.ocupacoes(artista, data)).filter(o => o.contratacaoId === id).length, 2);
    await amb.envelhecerReserva(id, 60);
    const encerradas = await store.encerrarReservasVencidas(500);
    assert.ok(encerradas.includes(id));
    assert.ok(!encerradas.includes(aguardando), 'só reservada');
    assert.deepEqual(await estadoDe(id), { estado: 'encerrada', motivo: 'expirada' });
    assert.equal((await amb.ocupacoes(artista, data)).filter(o => o.contratacaoId === id).length, 0);
    assert.deepEqual(await estadoDe(aguardando), { estado: 'aguardando_pagamento', motivo: null });
    assert.ok(!(await store.encerrarReservasVencidas(500)).includes(id), 'uma vez só');
  });
```

Em `backend/test/contratacao-store-falso.test.ts`, no ambiente, depois de `async agora() { return new Date(); },`:

```ts
    async envelhecerCobranca(id, minutos) { store.envelhecerCobranca(id, minutos); },
    async envelhecerReserva(id, minutos) { store.envelhecerReserva(id, minutos); },
```

Em `backend/test/contratacao-pg.test.ts`, no `ambiente`, depois do método `agora()`:

```ts
      async envelhecerCobranca(cobrancaId, minutos) {
        await pool.query(
          `UPDATE primeshow.cobrancas SET criada_em = criada_em - make_interval(mins => $2::int), prazo_em = prazo_em - make_interval(mins => $2::int),
             limite_em = limite_em - make_interval(mins => $2::int), pix_expira_em = pix_expira_em - make_interval(mins => $2::int),
             proxima_acao_em = proxima_acao_em - make_interval(mins => $2::int)
           WHERE id = $1`, [cobrancaId, minutos]);
      },
      async envelhecerReserva(contratacaoId, minutos) {
        await pool.query('UPDATE primeshow.contratacoes SET reservada_ate = reservada_ate - make_interval(mins => $2::int) WHERE id = $1', [contratacaoId, minutos]);
      },
```

e troque o comentário `// E7 acrescenta subtestes aqui, antes do finally.` por:

```ts
    // E8 (Task 38): dois reconciliadores (duas instâncias da API) nunca pegam a mesma cobrança.
    await t.test('concorrência: dois reconciliadores reservam em paralelo → conjuntos disjuntos, todas reservadas uma vez', async () => {
      const artista = await ambiente.novoArtista();
      const ids: string[] = [];
      for (const hora of [14, 15, 16, 17, 18, 19]) {
        const contratante = await ambiente.novoContratante();
        const id = await aj.reservar(aj.pedido(contratante, artista, { horaInicio: hora, duracaoHoras: 1 }));
        const cobranca = await aj.preparar(id, contratante);
        await ambiente.envelhecerCobranca(cobranca.id, 2);
        ids.push(cobranca.id);
      }
      const nossas = (lista: Array<{ cobranca: { id: string } }>) => lista.map(i => i.cobranca.id).filter(id => ids.includes(id));
      const [x, y] = await Promise.all([store.reservarCobrancasEmAberto(500), store.reservarCobrancasEmAberto(500)]);
      const [deX, deY] = [nossas(x), nossas(y)];
      assert.equal(deX.filter(id => deY.includes(id)).length, 0, 'nenhuma cobrança nas duas listas');
      assert.deepEqual([...deX, ...deY].sort(), [...ids].sort());
    });
    // E8 acrescenta subtestes aqui, antes do finally.
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-store-falso.test.ts`
Expected: FAIL nos 6 subtestes novos (`amb.envelhecerCobranca is not a function` / `store.reservarCobrancasEmAberto is not a function`); os anteriores seguem PASS.

- [x] **Step 3: Implement**

`backend/src/contratacao/prazos.ts`: logo abaixo do comentário da primeira linha, acrescente

```ts
import type { EstadoCobranca } from './tipos.js';
```

e, ao fim do arquivo:

```ts

/** Reconciliação (Spec §11): uma cobrança `criando` só é consultada depois deste tempo (a resposta síncrona pode estar a caminho). */
export const CRIACAO_INCERTA_MINUTOS = 1;
/** Esperas entre as consultas da criação incerta; esgotadas, a cobrança é encerrada como recusa (volta a reservada se o horário seguir livre). */
export const ESPERAS_CRIACAO_MINUTOS = [1, 2, 4] as const;
/** Pendentes são reconsultados a cada 2 min (o webhook é o caminho rápido; isto é a rede de segurança). */
export const RECONSULTA_PENDENTE_MINUTOS = 2;
/** O cartão pendente renova a ocupação quando faltam 5 min ou menos, ANTES de vencer (sem janela com o horário livre). */
export const ANTECIPACAO_RENOVACAO_MINUTOS = 5;
/** Estorno recusado (sem saldo): nova tentativa em 5 min, 15 min, 1 h e depois a cada 6 h, sem limite. */
export const ESPERAS_ESTORNO_MINUTOS = [5, 15, 60, 360] as const;

/**
 * Espera até a próxima ação do reconciliador depois da `tentativa` (1, 2, ...): criando → ESPERAS_CRIACAO, a_devolver →
 * ESPERAS_ESTORNO (a última se repete), demais → RECONSULTA_PENDENTE. O SQL usa os mesmos números.
 */
export function esperaDaReconciliacao(estado: EstadoCobranca, tentativa: number): number {
  const lista: readonly number[] = estado === 'criando' ? ESPERAS_CRIACAO_MINUTOS : estado === 'a_devolver' ? ESPERAS_ESTORNO_MINUTOS : [RECONSULTA_PENDENTE_MINUTOS];
  return lista[Math.min(tentativa, lista.length) - 1] ?? RECONSULTA_PENDENTE_MINUTOS;
}
```

`backend/src/contratacao/tipos.ts`: imediatamente antes de `export interface ContratacaoStore {`, acrescente

```ts
/** Cobrança reservada para o reconciliador. `agora` é o relógio do store (now() do banco) no momento da reserva. */
export interface CobrancaEmAberto { cobranca: Cobranca; tentativas: number; agora: Date }
```

e, na interface `ContratacaoStore`, depois de `listarDoArtista(artistaId: string): Promise<Contratacao[]>;`:

```ts
  /**
   * Reconciliação (Spec §11), numa transação curta: até `limite` cobranças `criando` (há mais de 1 min), `pendente` ou
   * `a_devolver` cuja próxima ação venceu (SKIP LOCKED). Cada uma conta a tentativa e tem a próxima ação adiada
   * (esperaDaReconciliacao), o que a reserva para este chamador. Mudar de estado zera a contagem.
   */
  reservarCobrancasEmAberto(limite: number): Promise<CobrancaEmAberto[]>;
  /** Cartão pendente dentro do teto: prazo e ocupação passam a min(teto, agora + 15 min). */
  renovarPrazoDoCartao(cobrancaId: string): Promise<'renovada' | 'indisponivel' | 'sem_efeito'>;
  /** `reservada` com reservada_ate vencida há 24 h → encerrada/expirada, com as ocupações temporárias apagadas. Devolve os ids. */
  encerrarReservasVencidas(limite: number): Promise<string[]>;
```

`backend/src/contratacao/store.ts`:

1. Troque o import de `./prazos.js` por:

```ts
import {
  CARENCIA_RESERVA_VENCIDA_HORAS, CARTAO_MINUTOS, CRIACAO_INCERTA_MINUTOS, DIAS_ENCERRADAS_NA_LISTA, ESPERAS_CRIACAO_MINUTOS, ESPERAS_ESTORNO_MINUTOS,
  MARGEM_PIX_MINUTOS, MAXIMO_AGUARDANDO_PAGAMENTO, PIX_MINUTOS, RECONSULTA_PENDENTE_MINUTOS, RESERVA_MINUTOS, TETO_ANALISE_HORAS,
} from './prazos.js';
```

2. Em `aplicarPagamento`, troque

```ts
        const mudarCobranca = (estado: EstadoCobranca) => cliente.query(
          'UPDATE primeshow.cobrancas SET estado = $2, atualizada_em = now() WHERE id = $1', [a.cobrancaId, estado]);
```

por

```ts
        // Mudar de estado zera a contagem do reconciliador e torna a cobrança devida já (o mesmo estado não antecipa nada).
        const mudarCobranca = (estado: EstadoCobranca) => cliente.query(
          `UPDATE primeshow.cobrancas SET estado = $2, atualizada_em = now(),
             tentativas_envio = CASE WHEN estado = $2 THEN tentativas_envio ELSE 0 END,
             proxima_acao_em = CASE WHEN estado = $2 THEN proxima_acao_em END
           WHERE id = $1`, [a.cobrancaId, estado]);
```

3. Acrescente os três métodos imediatamente antes de `async buscar(contratacaoId) {`:

```ts
    async reservarCobrancasEmAberto(limite) {
      // Transação curta (só o UPDATE): a chamada ao MP acontece depois, fora dela. A coluna do CTE é alvo_id para não
      // ficar ambígua com b.id no RETURNING.
      const { rows } = await pool.query<LinhaCobranca & { tentativas_envio: number; agora: Date }>(
        `WITH alvo AS (
           SELECT id AS alvo_id FROM primeshow.cobrancas
           WHERE estado IN ('criando', 'pendente', 'a_devolver')
             AND (proxima_acao_em IS NULL OR proxima_acao_em <= now())
             AND (estado <> 'criando' OR criada_em <= now() - make_interval(mins => $2::int))
           ORDER BY proxima_acao_em NULLS FIRST, criada_em
           LIMIT $1 FOR UPDATE SKIP LOCKED)
         UPDATE primeshow.cobrancas b SET tentativas_envio = b.tentativas_envio + 1,
           proxima_acao_em = now() + make_interval(mins => CASE b.estado
             WHEN 'criando' THEN ($3::int[])[least(b.tentativas_envio + 1, cardinality($3::int[]))]
             WHEN 'a_devolver' THEN ($4::int[])[least(b.tentativas_envio + 1, cardinality($4::int[]))]
             ELSE $5::int END)
         FROM alvo WHERE b.id = alvo.alvo_id
         RETURNING ${COLUNAS_COBRANCA}, tentativas_envio, now() AS agora`,
        [limite, CRIACAO_INCERTA_MINUTOS, ESPERAS_CRIACAO_MINUTOS, ESPERAS_ESTORNO_MINUTOS, RECONSULTA_PENDENTE_MINUTOS]);
      return rows.map(l => ({ cobranca: paraCobranca(l), tentativas: l.tentativas_envio, agora: l.agora }));
    },

    async renovarPrazoDoCartao(cobrancaId) {
      const dono = (await pool.query<{ artista_id: string }>(
        `SELECT c.artista_id FROM primeshow.cobrancas b JOIN primeshow.contratacoes c ON c.id = b.contratacao_id WHERE b.id = $1`,
        [cobrancaId])).rows[0];
      if (!dono) return 'sem_efeito';
      return emTransacao(pool, async cliente => {
        await travarAgendaDoArtista(cliente, dono.artista_id); // mesma ordem de locks da aplicação de status
        const c = (await cliente.query<{ id: string; estado: EstadoContratacao; data: string; hora_inicio: number; duracao_horas: number }>(
          `SELECT id, estado, to_char(data, 'YYYY-MM-DD') AS data, hora_inicio, duracao_horas FROM primeshow.contratacoes
           WHERE id = (SELECT contratacao_id FROM primeshow.cobrancas WHERE id = $1) FOR UPDATE`, [cobrancaId])).rows[0];
        const b = (await cliente.query<{ estado: EstadoCobranca; metodo: MetodoPagamento; dentro: boolean | null; prazo: Date | null }>(
          `SELECT estado, metodo, limite_em > now() AS dentro, least(limite_em, now() + make_interval(mins => $2::int)) AS prazo
           FROM primeshow.cobrancas WHERE id = $1 FOR UPDATE`, [cobrancaId, CARTAO_MINUTOS])).rows[0];
        if (!c || !b || c.estado !== 'aguardando_pagamento' || b.estado !== 'pendente' || b.metodo !== 'cartao' || !b.dentro || !b.prazo) return 'sem_efeito';
        const horas = blocosDoShow(c.hora_inicio, c.duracao_horas);
        if (!horas) throw new Error('Contratação com blocos inválidos.');
        if (await ocupar(cliente, { artistaId: dono.artista_id, data: c.data, horas, contratacaoId: c.id, expiraEm: b.prazo }) === 'indisponivel') return 'indisponivel';
        await cliente.query('UPDATE primeshow.cobrancas SET prazo_em = $2, atualizada_em = now() WHERE id = $1', [cobrancaId, b.prazo]);
        return 'renovada';
      });
    },

    encerrarReservasVencidas: limite => emTransacao(pool, async cliente => {
      // Só a linha da contratação é travada (SKIP LOCKED); liberar() não usa o lock da agenda (sem risco de deadlock).
      const { rows } = await cliente.query<{ id: string }>(
        `UPDATE primeshow.contratacoes SET estado = 'encerrada', motivo_encerramento = 'expirada'
         WHERE estado = 'reservada' AND id IN (
           SELECT id FROM primeshow.contratacoes WHERE estado = 'reservada' AND reservada_ate <= now() - make_interval(hours => $2::int)
           ORDER BY reservada_ate LIMIT $1 FOR UPDATE SKIP LOCKED)
         RETURNING id`, [limite, CARENCIA_RESERVA_VENCIDA_HORAS]);
      for (const { id } of rows) await liberar(cliente, id);
      return rows.map(l => l.id);
    }),
```

`backend/test/fakes-contratacao.ts`:

1. Import de prazos:

```ts
import {
  CARENCIA_RESERVA_VENCIDA_HORAS, CARTAO_MINUTOS, CRIACAO_INCERTA_MINUTOS, DIAS_ENCERRADAS_NA_LISTA, esperaDaReconciliacao, MARGEM_PIX_MINUTOS,
  MAXIMO_AGUARDANDO_PAGAMENTO, PIX_MINUTOS, RESERVA_MINUTOS, TETO_ANALISE_HORAS,
} from '../src/contratacao/prazos.js';
```

2. No import de `../src/contratacao/tipos.js`, acrescente `EstadoCobranca`.
3. Troque `interface LinhaCobranca extends Cobranca { ordem: number }` por:

```ts
/** `tentativas` e `proximaAcaoEm` (ms) são as colunas tentativas_envio e proxima_acao_em do SQL. */
interface LinhaCobranca extends Cobranca { ordem: number; tentativas: number; proximaAcaoEm: number | null }
```

4. Em `ContratacaoStoreFalso`, depois de `ocupacoes(...)`:

```ts
  envelhecerCobranca(cobrancaId: string, minutos: number): void;
  envelhecerReserva(contratacaoId: string, minutos: number): void;
```

5. Troque a linha de `copiaCobranca` por:

```ts
  const copiaCobranca = ({ ordem: _ordem, tentativas: _tentativas, proximaAcaoEm: _proxima, ...c }: LinhaCobranca): Cobranca => structuredClone(c);
  /** Mesma regra do SQL: mudar de estado zera a contagem do reconciliador (o mesmo estado não mexe nela). */
  function mudar(c: LinhaCobranca, estado: EstadoCobranca) {
    if (c.estado !== estado) { c.tentativas = 0; c.proximaAcaoEm = null; }
    c.estado = estado;
  }
```

6. Em `prepararCobranca`, troque `criadaEm: relogio(), ordem: ++ordem,` por `criadaEm: relogio(), ordem: ++ordem, tentativas: 0, proximaAcaoEm: null,`.
7. Em `aplicarPagamento`, troque as quatro atribuições de estado da cobrança pelo `mudar`:
   - `cobranca.estado = estado;` (em `finalizar`) → `mudar(cobranca, estado);`
   - `cobranca.estado = 'pendente';` → `mudar(cobranca, 'pendente');`
   - `cobranca.estado = plano.estado;` → `mudar(cobranca, plano.estado);`
   - `cobranca.estado = 'aprovada';` → `mudar(cobranca, 'aprovada');`
8. Acrescente imediatamente antes de `async buscar(contratacaoId) {`:

```ts
    envelhecerCobranca(cobrancaId, minutos) {
      const c = cobrancas.get(cobrancaId);
      if (!c) return;
      const antes = (d: Date | null) => d && new Date(d.getTime() - minutos * MINUTO);
      c.criadaEm = new Date(c.criadaEm.getTime() - minutos * MINUTO);
      c.prazoEm = antes(c.prazoEm);
      c.limiteEm = antes(c.limiteEm);
      c.pixExpiraEm = antes(c.pixExpiraEm);
      if (c.proximaAcaoEm !== null) c.proximaAcaoEm -= minutos * MINUTO;
    },
    envelhecerReserva(contratacaoId, minutos) {
      const linha = contratacoes.get(contratacaoId);
      if (linha) linha.reservadaAte = new Date(linha.reservadaAte.getTime() - minutos * MINUTO);
    },

    reservarCobrancasEmAberto: limite => transacao(async () => {
      const t = agora();
      const devidas = [...cobrancas.values()]
        .filter(c => (c.estado === 'criando' || c.estado === 'pendente' || c.estado === 'a_devolver')
          && (c.proximaAcaoEm === null || c.proximaAcaoEm <= t)
          && (c.estado !== 'criando' || c.criadaEm.getTime() <= t - CRIACAO_INCERTA_MINUTOS * MINUTO))
        .sort((a, b) => (a.proximaAcaoEm ?? 0) - (b.proximaAcaoEm ?? 0) || a.criadaEm.getTime() - b.criadaEm.getTime())
        .slice(0, limite);
      return devidas.map(c => {
        c.tentativas += 1;
        c.proximaAcaoEm = t + esperaDaReconciliacao(c.estado, c.tentativas) * MINUTO;
        return { cobranca: copiaCobranca(c), tentativas: c.tentativas, agora: new Date(t) };
      });
    }),

    renovarPrazoDoCartao: cobrancaId => transacao(async (): Promise<'renovada' | 'indisponivel' | 'sem_efeito'> => {
      const c = cobrancas.get(cobrancaId);
      const linha = c && contratacoes.get(c.contratacaoId);
      if (!c || !linha || linha.estado !== 'aguardando_pagamento' || c.estado !== 'pendente' || c.metodo !== 'cartao'
        || !c.limiteEm || c.limiteEm.getTime() <= agora()) return 'sem_efeito';
      const prazo = new Date(Math.min(c.limiteEm.getTime(), agora() + CARTAO_MINUTOS * MINUTO));
      if (ocupar(linha.artistaId, linha.data, linha.horas, linha.id, prazo) === 'indisponivel') return 'indisponivel';
      c.prazoEm = prazo;
      return 'renovada';
    }),

    encerrarReservasVencidas: limite => transacao(async () => {
      const ate = agora() - CARENCIA_RESERVA_VENCIDA_HORAS * 60 * MINUTO;
      const vencidas = [...contratacoes.values()]
        .filter(c => c.estado === 'reservada' && c.reservadaAte.getTime() <= ate)
        .sort((a, b) => a.reservadaAte.getTime() - b.reservadaAte.getTime())
        .slice(0, limite);
      for (const c of vencidas) {
        c.estado = 'encerrada';
        c.motivo = 'expirada';
        liberar(c.id);
      }
      return vencidas.map(c => c.id);
    }),
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-store-falso.test.ts test/contratacao-pagamento.test.ts test/contratacao-servico.test.ts && npm run typecheck`
Expected: PASS (o contrato tem 22 subtestes; os testes do pagamento e do serviço seguem verdes com o `mudar`).

- [x] **Step 5: PostgreSQL real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/contratacao-pg.test.ts`
Expected: PASS, com o contrato no SQL (inclusive os 6 subtestes da reconciliação) e "dois reconciliadores reservam em paralelo → conjuntos disjuntos" executados.

Armadilhas para o Revisor:
- No CTE, a coluna se chama `alvo_id`. Com `id`, o `RETURNING` ficaria ambíguo.
- `now()` é o instante da transação: o `agora` devolvido e o `proxima_acao_em` usam o mesmo relógio.
- `mudarCobranca` compara com o estado antigo: no `SET`, `estado` ainda é o valor de antes do UPDATE.
- `envelhecerReserva` mexe só em `reservada_ate`, de propósito. O subteste prova que `encerrarReservasVencidas` libera as ocupações ainda ativas.

---

### Task 39: Reconciliação de cobranças

**Files:**
- Create: `backend/src/contratacao/reconciliacao.ts`
- Test: `backend/test/contratacao-reconciliacao.test.ts`

Spec §11, com estas ações:

| Cobrança | Seleção | Ação | Log |
|---|---|---|---|
| `criando` | há mais de 1 min | Busca por `external_reference`. Achou: `aplicarDoMp`. Na 3ª consulta sem achar: `recusado` sem detalhe | `COBRANCA_CRIACAO_RECUPERADA` / aviso `COBRANCA_CRIACAO_NAO_CONFIRMADA` |
| `pendente` | a cada 2 min | Reconsulta. Se mudou, aplica. Pix vencido ou teto do cartão: cancela no MP → reconsulta → aplica. Cartão perto do prazo: renova; se o horário foi tomado, cancela | `COBRANCA_CANCELADA_NO_PRAZO`, aviso `COBRANCA_HORARIO_PERDIDO_NA_ANALISE` |
| `a_devolver` | espera 5 min, 15 min, 1 h, 6 h | Consulta → estorno (`estorno-<id>`) → reconsulta → aplica | `COBRANCA_ESTORNADA_AUTOMATICAMENTE` / erro `ESTORNO_SEM_SALDO` |
| reserva vencida | 24 h depois de `reservada_ate` | `encerrada/expirada` | `RESERVA_EXPIRADA` |

Erro de rede num item → aviso `RECONCILIACAO_ITEM_ADIADO` (a espera da reserva traz o item de volta). O status do MP só chega ao store por `pagamento.aplicarDoMp`, que é o mesmo caminho do webhook. A exceção é a desistência da criação incerta, que não tem `PagamentoMp`: ela usa `store.aplicarPagamento`, como o 4xx da Task 28.

- [x] **Step 1: Write the failing test**

```ts
// backend/test/contratacao-reconciliacao.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { blocosDoShow } from '../src/agenda/janela.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { esperaDaReconciliacao } from '../src/contratacao/prazos.js';
import { criarReconciliacaoDeCobrancas, decidirPendente } from '../src/contratacao/reconciliacao.js';
import type { EntradaPagamento } from '../src/contratacao/tipos.js';
import { TOKENS_SIMULADOS } from '../src/mercadopago/simulador.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import type { DadosDeRegistro, NivelDeRegistro } from '../src/registro.js';
import { EVENTO } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';

const MINUTO = 60_000;
const DATA = somarDias(hojeDaAgenda(new Date()), 40);
const pix: EntradaPagamento = { forma: 'total', metodo: 'pix', deviceId: null };
const cartao = (token: string): EntradaPagamento => ({ forma: 'total', metodo: 'cartao', token, paymentMethodId: 'master', issuerId: null, deviceId: null });
const transitorio = () => new ErroMercadoPago('transitorio', null, 'timeout');

async function montar() {
  let instante = Date.now();
  const relogio = () => new Date(instante);
  const cifra = criarCifra(randomBytes(32));
  const repasses: string[] = [];
  const acionados: string[] = [];
  const store = criarContratacaoStoreFalso({
    relogio, ganchos: { criar: async (_c, d) => { repasses.push(d.cobrancaId); return { id: `repasse-${repasses.length}`, pronto: true }; }, reter: async () => 'retido' },
  });
  const gateway = criarGatewayFalso();
  const logs: Array<{ nivel: NivelDeRegistro; evento: string; dados: DadosDeRegistro }> = [];
  const registrar = (nivel: NivelDeRegistro, evento: string, dados: DadosDeRegistro = {}) => { logs.push({ nivel, evento, dados }); };
  const pagamento = criarPagamentoServico({ store, gateway, cifra, registrar, relogio, aposConfirmar: id => { acionados.push(id); } });
  const reconciliacao = criarReconciliacaoDeCobrancas({ store, gateway, pagamento, registrar });
  const artista = randomUUID();
  store.definirArtista(artista, 'Ana Artista');
  const novoContratante = () => {
    const id = randomUUID();
    store.definirContratante(id, { nome: 'Caio Contratante', email: `${id}@teste.example`, telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar('52998224725', id) } });
    return id;
  };
  const reservar = async (contratante: string, inicio = 20) => {
    const r = await store.reservar({
      contratanteId: contratante, artistaId: artista, chaveIdempotencia: randomUUID(), data: DATA, horaInicio: inicio, horas: blocosDoShow(inicio, 2) ?? [],
      inicioEm: instanteDoBloco(DATA, inicio), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
    });
    if (!r.ok) return assert.fail(r.motivo);
    return r.id;
  };
  /** Reserva e paga; devolve a contratação, o contratante e a cobrança. */
  const pagar = async (entrada: EntradaPagamento, inicio = 20) => {
    const contratante = novoContratante();
    const id = await reservar(contratante, inicio);
    const r = await pagamento.pagar(contratante, id, entrada, { ip: null });
    assert.ok(r.ok);
    const cobranca = await store.ultimaCobranca(id);
    assert.ok(cobranca);
    return { id, contratante, cobranca };
  };
  const estado = async (id: string) => {
    const c = await store.buscar(id);
    return c && [c.estado, c.motivoEncerramento];
  };
  return {
    store, gateway, reconciliacao, logs, repasses, acionados, pagar, reservar, novoContratante, estado, artista,
    avancar: (minutos: number) => { instante += minutos * MINUTO; },
    eventos: () => logs.map(l => l.evento),
  };
}

test('decidirPendente e esperas: regras puras dos prazos', () => {
  const agora = new Date('2027-01-01T12:00:00Z');
  const em = (min: number) => new Date(agora.getTime() + min * MINUTO);
  assert.equal(decidirPendente({ metodo: 'pix', prazoEm: em(1), limiteEm: null }, agora), 'aguardar');
  assert.equal(decidirPendente({ metodo: 'pix', prazoEm: em(0), limiteEm: null }, agora), 'cancelar');
  assert.equal(decidirPendente({ metodo: 'cartao', prazoEm: em(6), limiteEm: em(600) }, agora), 'aguardar');
  assert.equal(decidirPendente({ metodo: 'cartao', prazoEm: em(5), limiteEm: em(600) }, agora), 'renovar');
  assert.equal(decidirPendente({ metodo: 'cartao', prazoEm: em(-1), limiteEm: em(600) }, agora), 'renovar', 'vencido e dentro do teto ainda tenta readquirir');
  assert.equal(decidirPendente({ metodo: 'cartao', prazoEm: em(5), limiteEm: em(0) }, agora), 'cancelar');
  assert.deepEqual([1, 2, 3, 4].map(n => esperaDaReconciliacao('criando', n)), [1, 2, 4, 4]);
  assert.deepEqual([1, 2, 3, 4, 9].map(n => esperaDaReconciliacao('a_devolver', n)), [5, 15, 60, 360, 360]);
  assert.equal(esperaDaReconciliacao('pendente', 50), 2);
});

test('criação incerta com o pagamento criado no MP: consulta por referência e aplica, sem reenviar o POST', async () => {
  const m = await montar();
  m.gateway.falharDepois('criarPagamento', transitorio());
  const { id, cobranca } = await m.pagar(pix);
  assert.equal(cobranca.estado, 'criando');
  await m.reconciliacao.executar();
  assert.equal(m.gateway.quantas('buscarPagamentoPorReferencia'), 0, 'antes de 1 min, nada');
  m.avancar(2);
  await m.reconciliacao.executar();
  const atual = await m.store.ultimaCobranca(id);
  assert.equal(atual?.estado, 'pendente');
  assert.ok(atual.pix, 'o QR aparece para o contratante');
  assert.equal(m.gateway.quantas('criarPagamento'), 1);
  assert.ok(m.eventos().includes('COBRANCA_CRIACAO_RECUPERADA'));
});

test('criação incerta sem pagamento no MP: 3 consultas (após 1 min, +1 min, +2 min) e então recusa genérica; contratação reaberta', async () => {
  const m = await montar();
  m.gateway.falhar('criarPagamento', transitorio());
  const { id, cobranca } = await m.pagar(cartao(TOKENS_SIMULADOS.aprovar));
  for (const minutos of [2, 1]) {
    m.avancar(minutos);
    await m.reconciliacao.executar();
    assert.equal((await m.store.ultimaCobranca(id))?.estado, 'criando');
  }
  m.avancar(1);
  await m.reconciliacao.executar();
  assert.equal(m.gateway.quantas('buscarPagamentoPorReferencia'), 2, 'a segunda espera é de 2 min');
  m.avancar(1);
  await m.reconciliacao.executar();
  assert.equal(m.gateway.quantas('buscarPagamentoPorReferencia'), 3);
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'recusada');
  assert.deepEqual(await m.estado(id), ['reservada', null], 'horário livre: volta a reservada para tentar de novo');
  assert.ok(m.logs.some(l => l.evento === 'COBRANCA_CRIACAO_NAO_CONFIRMADA' && l.dados.cobrancaId === cobranca.id));
});

test('falha de rede num item: log RECONCILIACAO_ITEM_ADIADO e os outros itens seguem', async () => {
  const m = await montar();
  m.gateway.falharDepois('criarPagamento', transitorio());
  m.gateway.falharDepois('criarPagamento', transitorio());
  const primeira = await m.pagar(pix, 14);
  const segunda = await m.pagar(pix, 20);
  m.avancar(2);
  m.gateway.falhar('buscarPagamentoPorReferencia', transitorio());
  await m.reconciliacao.executar();
  const estados = [(await m.store.ultimaCobranca(primeira.id))?.estado, (await m.store.ultimaCobranca(segunda.id))?.estado].sort();
  assert.deepEqual(estados, ['criando', 'pendente']);
  assert.ok(m.eventos().includes('RECONCILIACAO_ITEM_ADIADO'));
});

test('Pix pago com o webhook perdido: a reconsulta confirma e aciona o repasse uma vez', async () => {
  const m = await montar();
  const { id, cobranca } = await m.pagar(pix);
  assert.ok(cobranca.mpPaymentId);
  m.gateway.definirStatus(cobranca.mpPaymentId, 'approved', 'accredited');
  await m.reconciliacao.executar();
  assert.deepEqual(await m.estado(id), ['confirmada', null]);
  await m.reconciliacao.executar();
  assert.deepEqual(m.acionados, ['repasse-1']);
});

test('Pix vencido: cancela no MP ANTES de liberar o horário (vencimento + 5 min)', async () => {
  const m = await montar();
  const { id } = await m.pagar(pix);
  m.avancar(34);
  await m.reconciliacao.executar();
  assert.equal(m.gateway.quantas('cancelarPagamento'), 0, 'margem de 5 min depois dos 30 min');
  m.avancar(2);
  await m.reconciliacao.executar();
  const ordem = m.gateway.chamadas.map(c => c.metodo).filter(nome => nome === 'cancelarPagamento' || nome === 'consultarPagamento');
  assert.deepEqual(ordem.slice(-2), ['cancelarPagamento', 'consultarPagamento']);
  assert.deepEqual(await m.estado(id), ['encerrada', 'pagamento_cancelado']);
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'cancelada');
  assert.deepEqual(m.store.ocupacoes(m.artista, DATA), []);
});

test('cancelamento recusado (2018) porque o Pix foi pago no último segundo: reconsulta e confirma', async () => {
  const m = await montar();
  const { id, cobranca } = await m.pagar(pix);
  const mpId = cobranca.mpPaymentId;
  assert.ok(mpId);
  m.gateway.cancelarPagamento = async pagamentoId => { m.gateway.definirStatus(pagamentoId, 'approved', 'accredited'); return 'nao_cancelavel'; };
  m.avancar(36);
  await m.reconciliacao.executar();
  assert.deepEqual(await m.estado(id), ['confirmada', null]);
  assert.equal(m.repasses.length, 1);
});

test('cartão em análise: renova antes de vencer e, no teto de 72 h, cancela e libera', async () => {
  const m = await montar();
  const { id } = await m.pagar(cartao(TOKENS_SIMULADOS.analise));
  const prazo = () => m.store.ultimaCobranca(id).then(c => c?.prazoEm?.getTime());
  const inicial = await prazo();
  m.avancar(24);
  await m.reconciliacao.executar();
  assert.equal(await prazo(), inicial, 'faltando 6 min, aguarda');
  m.avancar(2);
  await m.reconciliacao.executar();
  const renovado = await prazo();
  assert.ok(renovado && inicial && renovado > inicial, 'faltando 4 min, renova');
  assert.deepEqual(m.store.ocupacoes(m.artista, DATA).map(o => o.contratacaoId), [id, id], 'o horário segue preso');
  m.avancar(72 * 60);
  await m.reconciliacao.executar();
  assert.deepEqual(await m.estado(id), ['encerrada', 'pagamento_cancelado']);
  assert.equal(m.gateway.quantas('cancelarPagamento'), 1);
  assert.deepEqual(m.store.ocupacoes(m.artista, DATA), []);
});

test('cartão em análise com o horário perdido (API fora do ar): não renova, cancela no MP e encerra', async () => {
  const m = await montar();
  const { id } = await m.pagar(cartao(TOKENS_SIMULADOS.analise));
  m.avancar(31); // a ocupação venceu sem o reconciliador rodar
  const outra = await m.reservar(m.novoContratante());
  await m.reconciliacao.executar();
  assert.ok(m.eventos().includes('COBRANCA_HORARIO_PERDIDO_NA_ANALISE'));
  assert.deepEqual(await m.estado(id), ['encerrada', 'pagamento_cancelado']);
  assert.deepEqual(m.store.ocupacoes(m.artista, DATA).map(o => o.contratacaoId), [outra, outra], 'a nova reserva segue intacta');
});

test('aprovação tardia sem horário: estorno automático com chave fixa, cobrança devolvida e sem repasse', async () => {
  const m = await montar();
  const { id, cobranca } = await m.pagar(pix);
  assert.ok(cobranca.mpPaymentId);
  m.store.vencerReserva(id);
  await m.reservar(m.novoContratante());
  m.gateway.definirStatus(cobranca.mpPaymentId, 'approved', 'accredited');
  await m.reconciliacao.executar();
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'a_devolver', 'primeiro ciclo: aplica a aprovação');
  await m.reconciliacao.executar();
  assert.deepEqual(m.gateway.chamadas.filter(c => c.metodo === 'estornarPagamento').map(c => c.argumentos), [[cobranca.mpPaymentId, `estorno-${cobranca.id}`]]);
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'devolvida');
  assert.deepEqual(m.repasses, []);
  assert.ok(m.eventos().includes('COBRANCA_ESTORNADA_AUTOMATICAMENTE'));
});

test('estorno recusado (sem saldo): ESTORNO_SEM_SALDO e nova tentativa só depois de 5 min', async () => {
  const m = await montar();
  const { id, cobranca } = await m.pagar(pix);
  assert.ok(cobranca.mpPaymentId);
  m.store.vencerReserva(id);
  await m.reservar(m.novoContratante());
  m.gateway.definirStatus(cobranca.mpPaymentId, 'approved', 'accredited');
  await m.reconciliacao.executar();
  const estornar = m.gateway.estornarPagamento;
  m.gateway.estornarPagamento = async () => 'recusado';
  await m.reconciliacao.executar();
  assert.ok(m.logs.some(l => l.evento === 'ESTORNO_SEM_SALDO' && l.nivel === 'erro'));
  m.gateway.estornarPagamento = estornar;
  await m.reconciliacao.executar();
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'a_devolver', 'dentro da espera, nada');
  m.avancar(5);
  await m.reconciliacao.executar();
  assert.equal((await m.store.ultimaCobranca(id))?.estado, 'devolvida');
});

test('reserva vencida: encerrada como expirada 24 h depois de reservada_ate, com log RESERVA_EXPIRADA', async () => {
  const m = await montar();
  const id = await m.reservar(m.novoContratante());
  m.avancar(24 * 60);
  await m.reconciliacao.executar();
  assert.deepEqual(await m.estado(id), ['reservada', null], '30 min + 24 h ainda não passaram');
  m.avancar(31);
  await m.reconciliacao.executar();
  assert.deepEqual(await m.estado(id), ['encerrada', 'expirada']);
  assert.ok(m.logs.some(l => l.evento === 'RESERVA_EXPIRADA' && l.dados.contratacaoId === id));
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-reconciliacao.test.ts`
Expected: FAIL (`Cannot find module '../src/contratacao/reconciliacao.js'`).

- [x] **Step 3: Implement**

```ts
// backend/src/contratacao/reconciliacao.ts
import type { GatewayMercadoPago } from '../mercadopago/tipos.js';
import { registrarNoConsole, type Registrar } from '../registro.js';
import { ANTECIPACAO_RENOVACAO_MINUTOS, ESPERAS_CRIACAO_MINUTOS } from './prazos.js';
import { classificarPagamento } from './status-mp.js';
import type { Cobranca, CobrancaEmAberto, ContratacaoStore, PagamentoServico } from './tipos.js';

const MINUTO = 60_000;
/** Consultas da criação incerta antes de desistir (uma por espera). */
export const TENTATIVAS_CRIACAO_INCERTA = ESPERAS_CRIACAO_MINUTOS.length;

export type AcaoDaPendente = 'aguardar' | 'renovar' | 'cancelar';

/**
 * O que fazer com uma cobrança que o MP ainda diz pendente (Spec §8.3 e §11), pelo relógio do store:
 * Pix → cancelar depois do vencimento + margem (prazo_em); cartão → cancelar no teto de 72 h; renovar a ocupação
 * quando faltam 5 min ou menos para o prazo (antes de vencer, para o horário nunca ficar livre no meio da análise).
 */
export function decidirPendente(c: Pick<Cobranca, 'metodo' | 'prazoEm' | 'limiteEm'>, agora: Date): AcaoDaPendente {
  const t = agora.getTime();
  if (c.metodo === 'pix') return c.prazoEm && c.prazoEm.getTime() <= t ? 'cancelar' : 'aguardar';
  if (c.limiteEm && c.limiteEm.getTime() <= t) return 'cancelar';
  return c.prazoEm && c.prazoEm.getTime() - t <= ANTECIPACAO_RENOVACAO_MINUTOS * MINUTO ? 'renovar' : 'aguardar';
}

export interface ReconciliacaoDeCobrancas {
  /** Um ciclo: cobranças em aberto (criando, pendente, a_devolver) e reservas vencidas há 24 h. Falha de um item não para os outros. */
  executar(): Promise<void>;
}

interface Dependencias {
  store: Pick<ContratacaoStore, 'reservarCobrancasEmAberto' | 'renovarPrazoDoCartao' | 'encerrarReservasVencidas' | 'aplicarPagamento'>;
  gateway: GatewayMercadoPago;
  /** O status do MP chega ao store só por aqui (mesmo caminho da resposta síncrona e do webhook). */
  pagamento: Pick<PagamentoServico, 'aplicarDoMp'>;
  registrar?: Registrar;
  lote?: number;
}

/**
 * Reconciliação de cobranças (Spec §11). Cada item: reserva numa transação curta (store) → chamadas ao MP fora de
 * transação → aplicação numa transação curta. O MP é sempre reconsultado antes de qualquer efeito local.
 */
export function criarReconciliacaoDeCobrancas({ store, gateway, pagamento, registrar = registrarNoConsole, lote = 20 }: Dependencias): ReconciliacaoDeCobrancas {
  const dadosDe = ({ cobranca, tentativas }: CobrancaEmAberto) =>
    ({ cobrancaId: cobranca.id, contratacaoId: cobranca.contratacaoId, mpPaymentId: cobranca.mpPaymentId, estado: cobranca.estado, tentativa: tentativas });
  const idDoMp = (c: Cobranca) => {
    if (c.mpPaymentId === null) throw new Error(`Cobrança ${c.estado} sem id do MP.`);
    return c.mpPaymentId;
  };

  /** Criação incerta: o POST não teve resposta. Não reenviamos (o corpo não é guardado: token de uso único, documento); consultamos. */
  async function criando(item: CobrancaEmAberto) {
    const achado = await gateway.buscarPagamentoPorReferencia(item.cobranca.id);
    if (achado) {
      await pagamento.aplicarDoMp(achado);
      registrar('info', 'COBRANCA_CRIACAO_RECUPERADA', dadosDe(item));
      return;
    }
    if (item.tentativas < TENTATIVAS_CRIACAO_INCERTA) return;
    // Igual ao 4xx na criação: recusa sem detalhe; a contratação volta a reservada se o horário seguir livre. Se o MP
    // aprovar depois, a aplicação ainda aceita (recusada → aprovada).
    await store.aplicarPagamento({ cobrancaId: item.cobranca.id, classe: 'recusado', mpPaymentId: null, mpStatus: null, mpStatusDetail: null, pix: null, desafio: null });
    registrar('aviso', 'COBRANCA_CRIACAO_NAO_CONFIRMADA', dadosDe(item));
  }

  /** Cancela no MP e só então aplica o status final (que libera o horário). Em 2018, a reconsulta mostra o que houve. */
  async function cancelar(item: CobrancaEmAberto, id: number) {
    const resultado = await gateway.cancelarPagamento(id);
    const final = await gateway.consultarPagamento(id);
    if (final) await pagamento.aplicarDoMp(final);
    registrar('info', 'COBRANCA_CANCELADA_NO_PRAZO', { ...dadosDe(item), resultado, status: final?.status ?? null });
  }

  async function pendente(item: CobrancaEmAberto) {
    const id = idDoMp(item.cobranca);
    const atual = await gateway.consultarPagamento(id);
    if (atual && classificarPagamento(atual.status, atual.statusDetail) !== 'pendente') {
      await pagamento.aplicarDoMp(atual); // aprovado, recusado, cancelado... (o webhook pode ter se perdido)
      return;
    }
    switch (decidirPendente(item.cobranca, item.agora)) {
      case 'aguardar': return;
      case 'cancelar': return cancelar(item, id);
      case 'renovar':
        if (await store.renovarPrazoDoCartao(item.cobranca.id) !== 'indisponivel') return;
        registrar('aviso', 'COBRANCA_HORARIO_PERDIDO_NA_ANALISE', dadosDe(item));
        return cancelar(item, id);
    }
  }

  /** Pagamento aprovado sem horário (Spec §9.4): estorno total com chave fixa; o status final vem da reconsulta. */
  async function aDevolver(item: CobrancaEmAberto) {
    const id = idDoMp(item.cobranca);
    const antes = await gateway.consultarPagamento(id);
    if (!antes) return;
    if (classificarPagamento(antes.status, antes.statusDetail) !== 'aprovado') {
      await pagamento.aplicarDoMp(antes); // já devolvido ou contestado
      return;
    }
    if (await gateway.estornarPagamento(id, `estorno-${item.cobranca.id}`) === 'recusado') {
      registrar('erro', 'ESTORNO_SEM_SALDO', dadosDe(item)); // nova tentativa pela espera da reserva (5 min, 15 min, 1 h, 6 h)
      return;
    }
    const depois = await gateway.consultarPagamento(id);
    if (depois) await pagamento.aplicarDoMp(depois);
    registrar('info', 'COBRANCA_ESTORNADA_AUTOMATICAMENTE', { ...dadosDe(item), status: depois?.status ?? null });
  }

  async function cuidar(item: CobrancaEmAberto) {
    try {
      if (item.cobranca.estado === 'criando') await criando(item);
      else if (item.cobranca.estado === 'pendente') await pendente(item);
      else if (item.cobranca.estado === 'a_devolver') await aDevolver(item);
    } catch {
      registrar('aviso', 'RECONCILIACAO_ITEM_ADIADO', dadosDe(item)); // transitório: a espera da reserva traz de volta
    }
  }

  return {
    async executar() {
      for (const item of await store.reservarCobrancasEmAberto(lote)) await cuidar(item);
      for (const contratacaoId of await store.encerrarReservasVencidas(lote)) registrar('info', 'RESERVA_EXPIRADA', { contratacaoId });
    },
  };
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/contratacao-reconciliacao.test.ts && npm run typecheck`
Expected: PASS (12 testes).

Armadilhas para o Revisor:
- `decidirPendente` usa o `agora` devolvido pela reserva, que é o relógio do banco, nunca o do processo. O teste puro fixa as fronteiras: 5 min renova, 6 min aguarda, prazo igual ao instante cancela.
- No Pix, o cancelamento vem antes da liberação. O teste confere a ordem das chamadas `cancelarPagamento` → `consultarPagamento` e que as ocupações só somem depois da aplicação.
- `a_devolver` consulta antes de estornar. Assim, um estorno feito à mão no painel do MP não gera chamada de estorno nem `ESTORNO_SEM_SALDO` falso.

---

### Task 40: Reconciliador, rota do simulador e montagem no `server.ts`

**Files:**
- Create: `backend/src/reconciliador.ts`, `backend/src/mercadopago/rotas-simulador.ts`, `backend/src/montagem-contratacao.ts`
- Modify: `backend/src/server.ts`, `backend/package.json`
- Test: `backend/test/reconciliador.test.ts`, `backend/test/simulador-http.test.ts`, `backend/test/montagem-pg.test.ts`

A montagem liga tudo o que as etapas anteriores deixaram injetável:
- `createContratacaoStore(pool, GANCHOS_DO_REPASSE)`;
- `aposConfirmar` e `aposLiberar` → `processador.acionar()`;
- `conferirSenha` (authStore + Argon2; conta inexistente ou inativa gasta o mesmo tempo e recusa);
- `estadoDoRepasse` → `repasseStore.estadoPorContratacao`;
- condições ligadas a `portfolioStore.artistaPorSlug` e `agenda.servico.indisponiveis` (pendência da Task 18);
- `contratavel` do portfólio;
- webhook com `MP_WEBHOOK_SECRET`;
- gateway real (`teste`/`producao`) ou simulador.

Sem `MP_AMBIENTE`, nada disso existe, e as rotas respondem 404 como hoje.

Ordem no `startServer`:
1. `lerConfigMercadoPago()` antes do pool, para que a configuração incompleta falhe sem nada aberto.
2. Stores.
3. Agenda (antes do portfólio).
4. `montarContratacao`.
5. Portfólio com `contratavel`.
6. `initialize()` da contratação, junto com `preencherSlugs`.
7. `listen`.
8. `reconciliador.iniciar()`, cujo primeiro ciclo retoma as pendências.

Na parada: `reconciliador.parar()` (nenhum ciclo novo, espera o atual) → `server.close` → `pool.end`.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/reconciliador.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarReconciliador } from '../src/reconciliador.js';

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

test('ciclo: tarefas em sequência; a falha de uma é registrada e não para as outras', async () => {
  const ordem: string[] = [];
  const logs: string[] = [];
  const r = criarReconciliador({
    registrar: (_nivel, evento, dados) => { logs.push(`${evento}:${String(dados?.tarefa)}`); },
    tarefas: [
      { nome: 'cobrancas', executar: async () => { ordem.push('cobrancas'); throw new Error('rede'); } },
      { nome: 'repasses', executar: async () => { ordem.push('repasses'); } },
    ],
  });
  await r.ciclo();
  assert.deepEqual(ordem, ['cobrancas', 'repasses']);
  assert.deepEqual(logs, ['RECONCILIACAO_FALHOU:cobrancas']);
});

test('ciclo: chamadas concorrentes compartilham o mesmo ciclo', async () => {
  let execucoes = 0;
  const r = criarReconciliador({ tarefas: [{ nome: 'lenta', executar: async () => { execucoes++; await esperar(20); } }] });
  await Promise.all([r.ciclo(), r.ciclo(), r.ciclo()]);
  assert.equal(execucoes, 1);
  await r.ciclo();
  assert.equal(execucoes, 2);
});

test('iniciar: primeiro ciclo imediato, depois um por intervalo sem sobrepor; parar espera o ciclo atual e encerra', async () => {
  let execucoes = 0;
  let emAndamento = 0;
  let sobreposicao = false;
  const r = criarReconciliador({
    intervaloMs: 5,
    tarefas: [{ nome: 't', executar: async () => {
      emAndamento++;
      if (emAndamento > 1) sobreposicao = true;
      execucoes++;
      await esperar(10);
      emAndamento--;
    } }],
  });
  r.iniciar();
  r.iniciar();
  assert.equal(execucoes, 1, 'primeiro ciclo já na partida, uma vez só');
  await esperar(80);
  await r.parar();
  const aoParar = execucoes;
  assert.ok(aoParar >= 3, `ciclos: ${aoParar}`);
  assert.equal(sobreposicao, false);
  await esperar(40);
  assert.equal(execucoes, aoParar, 'nenhum ciclo depois de parar');
});
```

```ts
// backend/test/simulador-http.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import type { AuthHttp } from '../src/auth/tipos.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { criarSimuladorMercadoPago } from '../src/mercadopago/simulador.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { createHandler, type Dependencias } from '../src/server.js';
import { EVENTO } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';

const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async () => null,
};

async function iniciar(comSimulador: boolean) {
  const cifra = criarCifra(randomBytes(32));
  const store = criarContratacaoStoreFalso();
  const simulador = criarSimuladorMercadoPago();
  const pagamento = criarPagamentoServico({ store, gateway: simulador, cifra, registrar: () => {} });
  const deps: Dependencias = { auth, ...(comSimulador ? { simuladorMp: { simulador, pagamento } } : {}) };
  const server = createServer(createHandler(deps));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const mudar = (id: string, corpo: unknown) => fetch(`${base}/simulador/mercadopago/pagamentos/${id}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  });
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { store, pagamento, cifra, mudar, fechar };
}

test('simulador: Pix pago pela rota confirma a contratação como um webhook', async t => {
  const { store, pagamento, cifra, mudar, fechar } = await iniciar(true);
  t.after(fechar);
  const [artista, contratante] = [randomUUID(), randomUUID()];
  store.definirArtista(artista, 'Ana Artista');
  store.definirContratante(contratante, { nome: 'Caio', email: 'caio@teste.example', telefone: '11987654321', documento: { tipo: 'cpf', cifrado: cifra.cifrar('52998224725', contratante) } });
  const data = somarDias(hojeDaAgenda(new Date()), 40);
  const reserva = await store.reservar({
    contratanteId: contratante, artistaId: artista, chaveIdempotencia: randomUUID(), data, horaInicio: 20, horas: [20, 21],
    inicioEm: instanteDoBloco(data, 20), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
  });
  assert.ok(reserva.ok);
  assert.ok((await pagamento.pagar(contratante, reserva.id, { forma: 'total', metodo: 'pix', deviceId: null }, { ip: null })).ok);
  const mpId = (await store.ultimaCobranca(reserva.id))?.mpPaymentId;
  assert.ok(mpId);
  const resposta = await mudar(String(mpId), { status: 'approved', statusDetail: 'accredited' });
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), { resultado: 'aplicado' });
  assert.equal((await store.buscar(reserva.id))?.estado, 'confirmada');
  assert.equal((await mudar('999999', { status: 'approved', statusDetail: 'accredited' })).status, 404);
  assert.equal((await mudar('abc', { status: 'approved', statusDetail: 'accredited' })).status, 404);
  assert.equal((await mudar(String(mpId), { status: 'pago', statusDetail: 'x' })).status, 400);
  assert.equal((await mudar(String(mpId), { status: 'approved', statusDetail: 'accredited', valor: 1 })).status, 400);
});

test('simulador: a rota não existe fora de MP_AMBIENTE=simulado', async t => {
  const { mudar, fechar } = await iniciar(false);
  t.after(fechar);
  assert.equal((await mudar('1000', { status: 'approved', statusDetail: 'accredited' })).status, 404);
});
```

```ts
// backend/test/montagem-pg.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { criarAgendaServico } from '../src/agenda/servico.js';
import { createAgendaStore } from '../src/agenda/store.js';
import { criarSenhas } from '../src/auth/senhas.js';
import { createAuthStore } from '../src/auth/store.js';
import { createContratacaoStore } from '../src/contratacao/store.js';
import { createPool } from '../src/database.js';
import { montarContratacao } from '../src/montagem-contratacao.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { createPerfilStore } from '../src/perfil/store.js';
import { createPortfolioStore } from '../src/portfolio/store.js';
import { createRepasseStore, GANCHOS_DO_REPASSE } from '../src/repasse/store.js';
import { ajudantes } from './contrato-store-contratacao.js';

const banco = process.env.CONTRATACAO_TEST_DATABASE;
/**
 * Ponta a ponta da montagem no PostgreSQL, com o simulador do MP: ganchos do repasse, conferência de senha, processador
 * acionado pela confirmação e reconciliador. O reconciliador varre o banco inteiro: rode os testes PG com `npm run test:serial`.
 */
test('PostgreSQL: montagem da contratação (Pix pago com o webhook perdido → confirmação → repasse concluído)', { skip: !banco }, async t => {
  assert.match(banco!, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const cifra = criarCifra(randomBytes(32));
  const senhas = criarSenhas(Buffer.alloc(32, 7), { memoryCost: 1024, timeCost: 1, parallelism: 1 });
  const authStore = createAuthStore(pool);
  const agendaStore = createAgendaStore(pool);
  const portfolioStore = createPortfolioStore(pool);
  const criados: string[] = [];
  const SENHA = 'senha-do-artista-de-teste';
  try {
    await authStore.initialize();
    await agendaStore.initialize();
    await createPerfilStore(pool).initialize();
    await portfolioStore.initialize();
    const modulo = montarContratacao({
      pool, cifra, senhas, authStore, portfolioStore, registrar: () => {},
      agenda: criarAgendaServico({ store: agendaStore, artistaPorSlug: slug => portfolioStore.artistaPorSlug(slug) }),
      config: { ambiente: 'simulado', accessToken: '', webhookSecret: randomBytes(32).toString('hex'), chavePrivadaPayouts: null, publicKey: 'simulado' },
    });
    await Promise.all([modulo.initialize(), modulo.initialize()]);
    const { condicoes, contratacao, repasse, simuladorMp, webhookMp } = modulo.dependencias;
    assert.ok(condicoes && contratacao && repasse && simuladorMp && webhookMp, 'todas as rotas da contratação montadas no simulado');

    const artista = await authStore.criarUsuario({ nome: 'Ana Artista', email: `montagem-${randomUUID()}@teste.example`, senhaHash: await senhas.hash(SENHA), papel: 'artista' });
    assert.ok(artista);
    criados.push(artista.id);
    const contratante = await authStore.criarUsuario({ nome: 'Caio Contratante', email: `montagem-${randomUUID()}@teste.example`, senhaHash: 'x', papel: 'contratante' });
    assert.ok(contratante);
    criados.push(contratante.id);
    await pool.query(`INSERT INTO primeshow.perfis (usuario_id, telefone, documento_tipo, documento_cifrado) VALUES ($1, '11987654321', 'cpf', $2)`,
      [contratante.id, cifra.cifrar('52998224725', contratante.id)]);

    await t.test('condições salvas tornam o artista contratável', async () => {
      assert.equal(await modulo.contratavel(artista.id), false);
      assert.ok((await condicoes.servico.salvar(artista.id, { cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: [] })).ok);
      assert.equal(await modulo.contratavel(artista.id), true);
    });

    await t.test('chave Pix: a senha é conferida no authStore real', async () => {
      const entrada = { tipo: 'EMAIL' as const, chave: 'ana.pix@teste.example' };
      const errada = await repasse.servico.salvarChave(artista, { ...entrada, senhaAtual: 'outra-senha' });
      assert.ok(!errada.ok && errada.motivo === 'senha_incorreta');
      assert.ok((await repasse.servico.salvarChave(artista, { ...entrada, senhaAtual: SENHA })).ok);
    });

    await t.test('Pix pago sem webhook: um ciclo do reconciliador confirma e conclui o repasse', async () => {
      const store = createContratacaoStore(pool, GANCHOS_DO_REPASSE);
      const aj = ajudantes(store);
      const id = await aj.reservar(aj.pedido(contratante.id, artista.id));
      const r = await contratacao.pagamento.pagar(contratante.id, id, { forma: 'total', metodo: 'pix', deviceId: null }, { ip: null });
      assert.ok(r.ok && r.pagamento.pix);
      const mpId = (await store.ultimaCobranca(id))?.mpPaymentId;
      assert.ok(mpId);
      assert.ok(simuladorMp.simulador.definirStatus(mpId, 'approved', 'accredited'));
      await modulo.reconciliador.ciclo();
      assert.equal((await store.buscar(id))?.estado, 'confirmada');
      assert.equal(await createRepasseStore(pool).estadoPorContratacao(id), 'concluido');
      const { rows } = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM primeshow.repasse_envios e JOIN primeshow.repasses r ON r.id = e.repasse_id
         JOIN primeshow.cobrancas b ON b.id = r.cobranca_id WHERE b.contratacao_id = $1`, [id]);
      assert.equal(rows[0]?.total, 1, 'um envio só');
    });
  } finally {
    const existe = (await pool.query<{ t: string | null }>(`SELECT to_regclass('primeshow.repasse_envios')::text AS t`)).rows[0]?.t;
    if (existe) {
      await pool.query('DELETE FROM primeshow.repasse_envios WHERE repasse_id IN (SELECT id FROM primeshow.repasses WHERE artista_id = ANY($1::uuid[]))', [criados]);
      await pool.query('DELETE FROM primeshow.repasses WHERE artista_id = ANY($1::uuid[])', [criados]);
      await pool.query(`DELETE FROM primeshow.cobrancas WHERE contratacao_id IN (
        SELECT id FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[]))`, [criados]);
      await pool.query('DELETE FROM primeshow.contratacoes WHERE contratante_id = ANY($1::uuid[]) OR artista_id = ANY($1::uuid[])', [criados]);
    }
    await pool.query('DELETE FROM primeshow.usuarios WHERE id = ANY($1::uuid[])', [criados]);
    await pool.end();
  }
});
```

Em `backend/package.json`, troque a linha do script `test` por:

```json
    "test": "node --import tsx --test test/*.test.ts",
    "test:serial": "node --import tsx --test --test-concurrency=1 test/*.test.ts"
```

(`--test-concurrency` precisa vir antes dos arquivos; depois deles, o Node o ignora. Isso foi conferido com dois arquivos de teste de 800 ms.)

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/reconciliador.test.ts test/simulador-http.test.ts`
Expected: FAIL (`Cannot find module '../src/reconciliador.js'`; no simulador, o primeiro teste recebe 404, porque a rota ainda não existe).

- [x] **Step 3: Implement**

```ts
// backend/src/reconciliador.ts
import { registrarNoConsole, type Registrar } from './registro.js';

export interface TarefaPeriodica { nome: string; executar(): Promise<void> }

export interface Reconciliador {
  /** Roda o primeiro ciclo já (a partida retoma tudo o que ficou pendente) e depois um a cada intervalo. Idempotente. */
  iniciar(): void;
  /** Um ciclo: as tarefas em sequência. Se já houver um rodando, devolve o mesmo (um ciclo por vez no processo). */
  ciclo(): Promise<void>;
  /** Não agenda mais ciclos e espera o atual terminar. */
  parar(): Promise<void>;
}

/**
 * Laço do reconciliador no processo da API (Spec §11): a cada 30 s, depois do fim do ciclo anterior (nunca sobrepõe).
 * A falha de uma tarefa é registrada e não impede as outras nem os próximos ciclos.
 */
export function criarReconciliador({ tarefas, intervaloMs = 30_000, registrar = registrarNoConsole }: {
  tarefas: TarefaPeriodica[]; intervaloMs?: number; registrar?: Registrar;
}): Reconciliador {
  let atual: Promise<void> | null = null;
  let temporizador: NodeJS.Timeout | null = null;
  let ligado = false;

  const ciclo = (): Promise<void> => {
    atual ??= (async () => {
      try {
        for (const tarefa of tarefas) {
          try { await tarefa.executar(); } catch { registrar('erro', 'RECONCILIACAO_FALHOU', { tarefa: tarefa.nome }); }
        }
      } finally {
        atual = null;
      }
    })();
    return atual;
  };

  const agendar = () => {
    if (!ligado) return;
    temporizador = setTimeout(() => { void ciclo().then(agendar); }, intervaloMs);
    temporizador.unref(); // não segura o processo: quem o mantém vivo é o servidor HTTP
  };

  return {
    iniciar() {
      if (ligado) return;
      ligado = true;
      void ciclo().then(agendar);
    },
    ciclo,
    async parar() {
      ligado = false;
      if (temporizador) clearTimeout(temporizador);
      temporizador = null;
      await atual;
    },
  };
}
```

```ts
// backend/src/mercadopago/rotas-simulador.ts
import { z } from 'zod';
import type { PagamentoServico } from '../contratacao/tipos.js';
import { json, lerCorpoJson } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import type { SimuladorMercadoPago } from './simulador.js';

const MudancaSchema = z.strictObject({
  status: z.enum(['approved', 'pending', 'in_process', 'rejected', 'cancelled', 'refunded', 'charged_back']),
  statusDetail: z.string().regex(/^[a-z_]{1,60}$/),
});

/**
 * Só com MP_AMBIENTE=simulado (E2E e testes manuais locais; a configuração proíbe em produção): muda o status de um
 * pagamento simulado (Pix pago, fim do 3DS, fim da análise) e o processa como um webhook faria.
 */
export function rotasDoSimulador(simulador: Pick<SimuladorMercadoPago, 'definirStatus'>, pagamento: Pick<PagamentoServico, 'processarNotificacao'>): Array<[string, Metodos]> {
  const mudar: Manipulador = async (request, response, { id }) => {
    if (!id || !/^\d{1,20}$/.test(id)) return json(response, 404, { erro: 'Pagamento não encontrado.' });
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = MudancaSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Informe status e statusDetail.', codigo: 'dados_invalidos' });
    const mpPaymentId = Number(id);
    if (!simulador.definirStatus(mpPaymentId, dados.data.status, dados.data.statusDetail)) return json(response, 404, { erro: 'Pagamento não encontrado.' });
    json(response, 200, { resultado: await pagamento.processarNotificacao(mpPaymentId) });
  };
  return [['/simulador/mercadopago/pagamentos/:id', { POST: mudar }]];
}
```

```ts
// backend/src/montagem-contratacao.ts
import type pg from 'pg';
import type { AgendaServico } from './agenda/tipos.js';
import type { AuthStore, Senhas } from './auth/tipos.js';
import type { ConfigMercadoPago } from './config.js';
import { criarPagamentoServico } from './contratacao/pagamento.js';
import { criarReconciliacaoDeCobrancas } from './contratacao/reconciliacao.js';
import { criarContratacaoServico } from './contratacao/servico.js';
import { criarCondicoesServico } from './contratacao/servico-condicoes.js';
import { createContratacaoStore } from './contratacao/store.js';
import { createCondicoesStore } from './contratacao/store-condicoes.js';
import { criarConsultaCep } from './endereco/cep.js';
import { criarGatewayMercadoPago } from './mercadopago/gateway.js';
import { criarSimuladorMercadoPago } from './mercadopago/simulador.js';
import type { GatewayMercadoPago } from './mercadopago/tipos.js';
import type { Cifra } from './perfil/cifra.js';
import type { PortfolioStore } from './portfolio/tipos.js';
import { criarReconciliador, type Reconciliador } from './reconciliador.js';
import { registrarNoConsole, type Registrar } from './registro.js';
import { criarProcessadorDeRepasses } from './repasse/processador.js';
import { criarRepasseServico } from './repasse/servico.js';
import { createRepasseStore, GANCHOS_DO_REPASSE } from './repasse/store.js';
import type { Dependencias } from './server.js';

export interface ModuloDeContratacao {
  /** Cria as tabelas na ordem das FKs: condições → contratações/cobranças → repasses. */
  initialize(): Promise<void>;
  /** Rotas para o createHandler (a do simulador só com MP_AMBIENTE=simulado). */
  dependencias: Pick<Dependencias, 'condicoes' | 'endereco' | 'contratacao' | 'webhookMp' | 'repasse' | 'simuladorMp'>;
  /** Para o portfólio decidir o botão "Contratar". */
  contratavel(usuarioId: string): Promise<boolean>;
  reconciliador: Reconciliador;
}

interface Entrada {
  pool: pg.Pool;
  config: ConfigMercadoPago;
  /** A mesma cifra do documento (DOCUMENTO_CHAVE): abre o CPF/CNPJ para o MP e a chave Pix para o Payouts. */
  cifra: Cifra;
  senhas: Senhas;
  authStore: Pick<AuthStore, 'buscarUsuarioPorEmail'>;
  portfolioStore: Pick<PortfolioStore, 'artistaPorSlug'>;
  /** Bloqueios manuais + ocupações ativas: base dos horários de início oferecidos. */
  agenda: Pick<AgendaServico, 'indisponiveis'>;
  registrar?: Registrar;
}

/**
 * Liga os módulos da contratação (Spec §5): stores, gateway do MP (real ou simulado), serviços, ganchos do repasse,
 * processador de Payouts e reconciliador. Um lugar só para a montagem, testável com o PostgreSQL sem TLS.
 */
export function montarContratacao({ pool, config, cifra, senhas, authStore, portfolioStore, agenda, registrar = registrarNoConsole }: Entrada): ModuloDeContratacao {
  const simulador = config.ambiente === 'simulado' ? criarSimuladorMercadoPago() : null;
  const gateway: GatewayMercadoPago = simulador
    ?? criarGatewayMercadoPago({ ambiente: config.ambiente === 'producao' ? 'producao' : 'teste', accessToken: config.accessToken, chavePrivadaPayouts: config.chavePrivadaPayouts });

  const condicoesStore = createCondicoesStore(pool);
  const contratacaoStore = createContratacaoStore(pool, GANCHOS_DO_REPASSE); // o repasse nasce na transação da confirmação
  const repasseStore = createRepasseStore(pool);

  const processador = criarProcessadorDeRepasses({ store: repasseStore, gateway, cifra, registrar });
  const condicoes = criarCondicoesServico({
    store: condicoesStore,
    artistaPorSlug: slug => portfolioStore.artistaPorSlug(slug),
    indisponiveis: (artistaId, de, ate) => agenda.indisponiveis(artistaId, de, ate),
  });
  const consulta = criarConsultaCep();
  const contratacao = criarContratacaoServico({
    store: contratacaoStore, condicoes, consultaCep: consulta,
    estadoDoRepasse: contratacaoId => repasseStore.estadoPorContratacao(contratacaoId),
  });
  const pagamento = criarPagamentoServico({ store: contratacaoStore, gateway, cifra, registrar, aposConfirmar: () => processador.acionar() });
  const repasse = criarRepasseServico({
    store: repasseStore, cifra, registrar, aposLiberar: () => processador.acionar(),
    // Conta inexistente ou inativa gasta o mesmo tempo de uma conferência real e recusa.
    async conferirSenha(email, senha) {
      const usuario = await authStore.buscarUsuarioPorEmail(email);
      if (!usuario?.ativo) { await senhas.conferirFicticio(senha); return false; }
      return senhas.conferir(usuario.senhaHash, senha);
    },
  });
  const reconciliacao = criarReconciliacaoDeCobrancas({ store: contratacaoStore, gateway, pagamento, registrar });
  const reconciliador = criarReconciliador({
    registrar,
    tarefas: [{ nome: 'cobrancas', executar: () => reconciliacao.executar() }, { nome: 'repasses', executar: () => processador.executar() }],
  });

  return {
    async initialize() {
      await condicoesStore.initialize();
      await contratacaoStore.initialize();
      await repasseStore.initialize();
    },
    dependencias: {
      condicoes: { servico: condicoes },
      endereco: { consulta },
      contratacao: { servico: contratacao, pagamento },
      webhookMp: { pagamento, segredo: config.webhookSecret },
      repasse: { servico: repasse },
      ...(simulador ? { simuladorMp: { simulador, pagamento } } : {}),
    },
    contratavel: usuarioId => condicoes.contratavel(usuarioId),
    reconciliador,
  };
}
```

`backend/src/server.ts`:

1. Troque `import { lerChaveDocumento, lerPepper, lerSegredoProxy } from './config.js';` por `import { lerChaveDocumento, lerConfigMercadoPago, lerPepper, lerSegredoProxy } from './config.js';`.
2. Antes de `import { rotasDoRepasse } from './repasse/rotas.js';`:

```ts
import { rotasDoSimulador } from './mercadopago/rotas-simulador.js';
import type { SimuladorMercadoPago } from './mercadopago/simulador.js';
import { montarContratacao } from './montagem-contratacao.js';
```

3. Em `Dependencias`, troque `  repasse?: { servico: RepasseServico };` por:

```ts
  repasse?: { servico: RepasseServico };
  /** Só com MP_AMBIENTE=simulado: rota que muda o status de um pagamento simulado (E2E). */
  simuladorMp?: { simulador: Pick<SimuladorMercadoPago, 'definirStatus'>; pagamento: Pick<PagamentoServico, 'processarNotificacao'> };
```

4. Em `createHandler`, depois da linha `if (deps.repasse) ...`:

```ts
  if (deps.simuladorMp) rotas.push(...rotasDoSimulador(deps.simuladorMp.simulador, deps.simuladorMp.pagamento));
```

5. Em `startServer`, depois de `const segredoProxy = lerSegredoProxy();`:

```ts
  // Antes do pool: configuração incompleta do MP falha na partida (Spec §16), sem nada aberto.
  const configMp = lerConfigMercadoPago();
```

6. Apague as duas linhas da agenda (o comentário "A exposição pública da agenda..." e `const agenda = { servico: criarAgendaServico(...) };`) de onde estão hoje, depois de `perfil`. Em seguida, troque a linha `const portfolio = { servico: criarPortfolioServico({ ... }), armazenamento };` por:

```ts
  // A exposição pública da agenda segue a mesma regra da página do artista (um lugar só).
  const agenda = { servico: criarAgendaServico({ store: agendaStore, artistaPorSlug: slug => portfolioStore.artistaPorSlug(slug) }) };
  // Sem MP_AMBIENTE, o módulo de contratação fica desligado (rotas 404), como os demais módulos opcionais.
  const contratacao = configMp
    ? montarContratacao({ pool, config: configMp, cifra, senhas, authStore, portfolioStore, agenda: agenda.servico })
    : null;
  const portfolio = { servico: criarPortfolioServico({
    store: portfolioStore, armazenamento, limparMetadados, video: criarProcessadorVideo(),
    ...(contratacao ? { contratavel: (id: string) => contratacao.contratavel(id) } : {}),
  }), armazenamento };
```

7. No segundo `try` (o de `preencherSlugs`), antes de `await portfolio.servico.preencherSlugs();`:

```ts
    await contratacao?.initialize(); // tabelas depois de auth, agenda (ocupações) e perfil (telefone)
```

8. Na criação do servidor, acrescente `...contratacao?.dependencias` ao objeto de `createHandler`:

```ts
  const server = createServer(tls, createHandler({ auth, research, saveReport: reports.save, segredoProxy, portfolio, perfil, prospeccao, agenda, ...contratacao?.dependencias }));
```

9. Depois da linha `server.listen(...)`:

```ts
  if (contratacao && configMp) {
    contratacao.reconciliador.iniciar(); // o primeiro ciclo retoma o que ficou pendente (Spec §11, partida da API)
    console.log('Contratação: Mercado Pago em ambiente ' + configMp.ambiente + '; reconciliador a cada 30 s.');
  }
```

10. Troque a função `stop` por:

```ts
  const stop = () => {
    if (stopping) return;
    stopping = true;
    // Nenhum ciclo novo; o ciclo em andamento termina antes de fechar o pool.
    const reconciliadorParado = contratacao?.reconciliador.parar() ?? Promise.resolve();
    server.close(() => { void reconciliadorParado.finally(() => pool.end()); });
  };
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/reconciliador.test.ts test/simulador-http.test.ts && npm run typecheck`
Expected: PASS (5 testes).

- [x] **Step 5: PostgreSQL real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/montagem-pg.test.ts`
Expected: PASS nos 3 subtestes: condições → contratável; senha conferida no authStore real; Pix pago sem webhook → um ciclo confirma e conclui o repasse com um envio só.

- [x] **Step 6: Partida manual com o simulador (sem MP real)**

Com a stack Docker de desenvolvimento, defina `MP_AMBIENTE=simulado` no `.env` do backend, sem imprimir o arquivo, e suba. Expected no log:
- `Contratação: Mercado Pago em ambiente simulado; reconciliador a cada 30 s.`;
- nenhuma linha `RECONCILIACAO_FALHOU`.

Sem `MP_AMBIENTE`, a mensagem não aparece e `GET /api/contratacoes` responde 404, como antes. Com `MP_AMBIENTE=teste` e sem `MP_ACCESS_TOKEN_FILE`, a API não sobe, e a mensagem cita só o nome da variável.

Armadilhas para o Revisor:
- A rota do simulador existe só quando `config.ambiente === 'simulado'`, e a configuração recusa esse ambiente com `NODE_ENV=production` (Task 23).
- O `unref()` do temporizador é intencional: quem mantém o processo vivo é o servidor HTTP, e os testes não ficam pendurados.
- `montarContratacao` importa só o tipo `Dependencias` de `server.ts` (`import type`), sem ciclo em tempo de execução.

---

### Task 41: `admin-cli` — repasses e cobranças

**Files:**
- Create: `backend/src/financeiro-admin.ts`
- Modify: `backend/src/admin-cli.ts`, `backend/test/repasse-pg.test.ts`
- Test: `backend/test/financeiro-admin.test.ts`

Comandos (Spec §11, observabilidade):
- `repasses`: `pronto`, com `ATRASADO` quando a vez passou há mais de 10 min, `bloqueado` e `aguardando_chave`, com totais por estado;
- `repasse-reprocessar <id>`: `bloqueado` → `pronto`, ou `retido` se a cobrança foi devolvida (usa `RepasseStore.reprocessar`, da Task 34); a API envia no próximo ciclo;
- `cobrancas`: `a_devolver`, `contestada` e `devolvida`.

A saída tem só ids, estados, valores e datas. Os comandos financeiros não pedem e-mail nem senha. O id é validado antes de abrir o pool.

- [x] **Step 1: Write the failing tests**

```ts
// backend/test/financeiro-admin.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { reais, relatorioDeCobrancas, relatorioDeRepasses, type RepasseParaAdmin } from '../src/financeiro-admin.js';

const ID = '11111111-1111-4111-8111-111111111111';
const ARTISTA = '22222222-2222-4222-8222-222222222222';
const QUANDO = new Date('2027-03-01T12:00:00Z');
const repasse = (extra: Partial<RepasseParaAdmin>): RepasseParaAdmin => ({
  id: ID, artistaId: ARTISTA, estado: 'pronto', motivo: null, valorCentavos: 85_000, tentativas: 0, proximaTentativaEm: QUANDO, atrasado: false, ...extra,
});

test('reais: centavos com milhar e vírgula', () => {
  assert.deepEqual([reais(0), reais(5), reais(85_000), reais(123_456_789)], ['R$ 0,00', 'R$ 0,05', 'R$ 850,00', 'R$ 1.234.567,89']);
});

test('relatório de repasses: uma linha por repasse, motivo, atraso e totais por estado', () => {
  const texto = relatorioDeRepasses([
    repasse({ atrasado: true, tentativas: 2, motivo: 'saldo_insuficiente' }),
    repasse({ estado: 'bloqueado', motivo: 'high_risk', valorCentavos: 35_000 }),
  ]);
  const linhas = texto.split('\n');
  assert.equal(linhas.length, 3);
  assert.equal(linhas[0], `pronto  ${ID}  artista ${ARTISTA}  R$ 850,00  tentativas 2  próxima 2027-03-01T12:00:00.000Z  motivo saldo_insuficiente  ATRASADO`);
  assert.match(linhas[1] ?? '', /^bloqueado .* motivo high_risk$/);
  assert.equal(linhas[2], 'Totais: pronto 1 (R$ 850,00) · bloqueado 1 (R$ 350,00) · aguardando_chave 0 (R$ 0,00) · atrasados 1');
  assert.equal(relatorioDeRepasses([]), 'Nenhum repasse pronto, bloqueado ou aguardando chave.');
});

test('relatório de cobranças: estado, ids, método, valor, id do MP e totais', () => {
  const texto = relatorioDeCobrancas([
    { id: ID, contratacaoId: ARTISTA, estado: 'a_devolver', metodo: 'pix', valorCentavos: 100_000, mpPaymentId: '123', atualizadaEm: QUANDO },
  ]);
  assert.equal(texto.split('\n')[0], `a_devolver  ${ID}  contratação ${ARTISTA}  pix  R$ 1.000,00  MP 123  2027-03-01T12:00:00.000Z`);
  assert.match(texto, /Totais: a_devolver 1 \(R\$ 1\.000,00\) · contestada 0 \(R\$ 0,00\) · devolvida 0 \(R\$ 0,00\)$/);
});
```

Em `backend/test/repasse-pg.test.ts`, acrescente aos imports:

```ts
import { cobrancasParaAdmin, repassesParaAdmin } from '../src/financeiro-admin.js';
```

e troque o comentário `// E8 acrescenta subtestes aqui, antes do finally.` por:

```ts
    // E8 (Task 41): consultas do admin-cli.
    await t.test('admin: repasses pronto (com atraso), bloqueado e aguardando chave; cobranças a devolver, contestadas e devolvidas', async () => {
      const artista = await novoUsuario('artista');
      const inserir = async (estado: string, campos: { motivo?: string; atrasoMin?: number } = {}) => {
        const { cobrancaId } = await novaCobranca(artista);
        const id = randomUUID();
        await pool.query(
          `INSERT INTO primeshow.repasses (id, cobranca_id, artista_id, valor_centavos, estado, motivo, proxima_tentativa_em, concluido_em)
           VALUES ($1, $2, $3, 85000, $4, $5, now() - make_interval(mins => $6::int), CASE WHEN $4 = 'concluido' THEN now() END)`,
          [id, cobrancaId, artista, estado, campos.motivo ?? null, campos.atrasoMin ?? 0]);
        return { id, cobrancaId };
      };
      const atrasado = await inserir('pronto', { atrasoMin: 60, motivo: 'saldo_insuficiente' });
      const recente = await inserir('pronto');
      const bloqueado = await inserir('bloqueado', { motivo: 'high_risk' });
      const semChave = await inserir('aguardando_chave');
      const concluido = await inserir('concluido');
      const lista = (await repassesParaAdmin(pool)).filter(r => r.artistaId === artista);
      const porId = new Map(lista.map(r => [r.id, r]));
      assert.equal(porId.get(atrasado.id)?.atrasado, true);
      assert.equal(porId.get(atrasado.id)?.motivo, 'saldo_insuficiente');
      assert.equal(porId.get(recente.id)?.atrasado, false);
      assert.equal(porId.get(bloqueado.id)?.estado, 'bloqueado');
      assert.equal(porId.get(semChave.id)?.estado, 'aguardando_chave');
      assert.equal(porId.has(concluido.id), false);
      assert.equal(lista.length, 4);
      await pool.query(`UPDATE primeshow.cobrancas SET estado = 'devolvida' WHERE id = $1`, [concluido.cobrancaId]);
      const cobrancas = (await cobrancasParaAdmin(pool)).filter(c => c.id === concluido.cobrancaId);
      assert.deepEqual(cobrancas.map(c => [c.estado, c.metodo, c.valorCentavos]), [['devolvida', 'pix', 100_000]]);
    });
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/financeiro-admin.test.ts`
Expected: FAIL (`Cannot find module '../src/financeiro-admin.js'`).

- [x] **Step 3: Implement**

```ts
// backend/src/financeiro-admin.ts
import type pg from 'pg';

/**
 * Consultas da operação para o admin-cli (Spec §11, observabilidade): repasses e cobranças que pedem atenção.
 * Só leitura; só ids, estados, valores e datas (nenhum dado pessoal sai daqui).
 */
export interface RepasseParaAdmin {
  id: string; artistaId: string; estado: 'pronto' | 'bloqueado' | 'aguardando_chave'; motivo: string | null;
  valorCentavos: number; tentativas: number; proximaTentativaEm: Date;
  /** pronto cuja vez passou há mais de ATRASO_MINUTOS (o reconciliador roda a cada 30 s: algo o impede). */
  atrasado: boolean;
}
export interface CobrancaParaAdmin {
  id: string; contratacaoId: string; estado: 'a_devolver' | 'contestada' | 'devolvida'; metodo: 'pix' | 'cartao';
  valorCentavos: number; mpPaymentId: string | null; atualizadaEm: Date;
}

export const ATRASO_MINUTOS = 10;
const LISTA_MAXIMA = 500;

export async function repassesParaAdmin(pool: pg.Pool): Promise<RepasseParaAdmin[]> {
  const { rows } = await pool.query<{
    id: string; artista_id: string; estado: RepasseParaAdmin['estado']; motivo: string | null; valor_centavos: number; tentativas: number;
    proxima_tentativa_em: Date; atrasado: boolean;
  }>(
    `SELECT id, artista_id, estado, motivo, valor_centavos, tentativas, proxima_tentativa_em,
       estado = 'pronto' AND proxima_tentativa_em < now() - make_interval(mins => $1::int) AS atrasado
     FROM primeshow.repasses WHERE estado IN ('pronto', 'bloqueado', 'aguardando_chave')
     ORDER BY estado, proxima_tentativa_em, id LIMIT ${LISTA_MAXIMA}`, [ATRASO_MINUTOS]);
  return rows.map(l => ({
    id: l.id, artistaId: l.artista_id, estado: l.estado, motivo: l.motivo, valorCentavos: l.valor_centavos, tentativas: l.tentativas,
    proximaTentativaEm: l.proxima_tentativa_em, atrasado: l.atrasado,
  }));
}

export async function cobrancasParaAdmin(pool: pg.Pool): Promise<CobrancaParaAdmin[]> {
  const { rows } = await pool.query<{
    id: string; contratacao_id: string; estado: CobrancaParaAdmin['estado']; metodo: CobrancaParaAdmin['metodo']; valor_centavos: number;
    mp_payment_id: string | null; atualizada_em: Date;
  }>(
    `SELECT id, contratacao_id, estado, metodo, valor_centavos, mp_payment_id::text AS mp_payment_id, atualizada_em
     FROM primeshow.cobrancas WHERE estado IN ('a_devolver', 'contestada', 'devolvida')
     ORDER BY atualizada_em DESC, id LIMIT ${LISTA_MAXIMA}`);
  return rows.map(l => ({
    id: l.id, contratacaoId: l.contratacao_id, estado: l.estado, metodo: l.metodo, valorCentavos: l.valor_centavos,
    mpPaymentId: l.mp_payment_id, atualizadaEm: l.atualizada_em,
  }));
}

export const reais = (centavos: number) => {
  const inteiro = Math.floor(centavos / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${inteiro},${String(centavos % 100).padStart(2, '0')}`;
};

function totais<T extends { estado: string; valorCentavos: number }>(lista: T[], estados: readonly T['estado'][]) {
  return estados.map(estado => {
    const doEstado = lista.filter(i => i.estado === estado);
    return `${estado} ${doEstado.length} (${reais(doEstado.reduce((soma, i) => soma + i.valorCentavos, 0))})`;
  }).join(' · ');
}

export function relatorioDeRepasses(lista: RepasseParaAdmin[]): string {
  if (lista.length === 0) return 'Nenhum repasse pronto, bloqueado ou aguardando chave.';
  const linhas = lista.map(r => [
    r.estado, r.id, `artista ${r.artistaId}`, reais(r.valorCentavos), `tentativas ${r.tentativas}`,
    `próxima ${r.proximaTentativaEm.toISOString()}`, ...(r.motivo ? [`motivo ${r.motivo}`] : []), ...(r.atrasado ? ['ATRASADO'] : []),
  ].join('  '));
  const atrasados = lista.filter(r => r.atrasado).length;
  return [...linhas, `Totais: ${totais(lista, ['pronto', 'bloqueado', 'aguardando_chave'] as const)} · atrasados ${atrasados}`].join('\n');
}

export function relatorioDeCobrancas(lista: CobrancaParaAdmin[]): string {
  if (lista.length === 0) return 'Nenhuma cobrança a devolver, contestada ou devolvida.';
  const linhas = lista.map(c => [
    c.estado, c.id, `contratação ${c.contratacaoId}`, c.metodo, reais(c.valorCentavos), `MP ${c.mpPaymentId ?? '-'}`, c.atualizadaEm.toISOString(),
  ].join('  '));
  return [...linhas, `Totais: ${totais(lista, ['a_devolver', 'contestada', 'devolvida'] as const)}`].join('\n');
}
```

`backend/src/admin-cli.ts`:

1. Depois de `import { createAuthStore } from './auth/store.js';`:

```ts
import { cobrancasParaAdmin, relatorioDeCobrancas, relatorioDeRepasses, repassesParaAdmin } from './financeiro-admin.js';
import { createRepasseStore } from './repasse/store.js';
```

2. Em `USO`, depois da linha de `desativar`:

```
  node dist/admin-cli.js repasses                       (pronto/atrasados, bloqueados, aguardando chave)
  node dist/admin-cli.js repasse-reprocessar <id>       (bloqueado → pronto)
  node dist/admin-cli.js cobrancas                      (a devolver, contestadas, devolvidas)
```

3. Imediatamente antes de `async function main() {`:

```ts
const COMANDOS_FINANCEIROS = new Set(['repasses', 'repasse-reprocessar', 'cobrancas']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Leitura e ação da operação financeira (Spec §11). Usa as tabelas criadas pela API; não cria nada. */
async function financeiro(comando: string, argumento: string | undefined) {
  if (comando === 'repasse-reprocessar' && (!argumento || !UUID.test(argumento))) throw new Error('Informe o id do repasse (UUID).');
  const pool = createPool();
  try {
    if (comando === 'repasses') console.log(relatorioDeRepasses(await repassesParaAdmin(pool)));
    else if (comando === 'cobrancas') console.log(relatorioDeCobrancas(await cobrancasParaAdmin(pool)));
    else {
      if (!await createRepasseStore(pool).reprocessar((argumento ?? '').toLowerCase())) throw new Error('Repasse não encontrado ou não está bloqueado.');
      console.log('Repasse liberado (pronto, ou retido se a cobrança foi devolvida/contestada). A API envia no próximo ciclo, em até 30 s.');
    }
  } finally {
    await pool.end();
  }
}
```

4. Em `main`, troque

```ts
  const [comando, emailBruto, ...resto] = process.argv.slice(2).filter(argumento => argumento !== '--senha-stdin');
  const email = EmailSchema.safeParse(emailBruto ?? '');
```

por

```ts
  const [comando, primeiro, ...resto] = process.argv.slice(2).filter(argumento => argumento !== '--senha-stdin');
  if (comando && COMANDOS_FINANCEIROS.has(comando)) return financeiro(comando, primeiro);
  const email = EmailSchema.safeParse(primeiro ?? '');
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/financeiro-admin.test.ts && npm run typecheck && node --import tsx src/admin-cli.ts repasse-reprocessar xyz`
Expected: PASS (3 testes), typecheck verde, e o último comando termina com `Informe o id do repasse (UUID).` e código 1, sem tentar conectar ao banco.

- [x] **Step 5: PostgreSQL real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && CONTRATACAO_TEST_DATABASE=primeshow_test node --import tsx --test test/repasse-pg.test.ts`
Expected: PASS, inclusive "admin: repasses pronto (com atraso), bloqueado e aguardando chave; cobranças...".

---

### Task 42: Logs sem dados pessoais na reconciliação e no repasse (critério 20)

**Files:**
- Test: `backend/test/logs-contratacao.test.ts`

O teste da E6 (`contratacao-pagamento.test.ts`) cobre o pagamento. Este teste cobre o resto, num mesmo registrador:
- criação incerta recuperada;
- confirmação → payout sem saldo;
- aprovação tardia → estorno;
- reserva expirada;
- chave Pix com senha errada e certa.

A partir deles, confere duas coisas:
1. Os eventos estáveis da Spec §11 aparecem.
2. O JSON de todos os logs não contém CPF, telefone, e-mails, senha, chave Pix, token do cartão, endereço nem nomes.

É um teste de caracterização: o código da E8 já deve passar. Se falhar, a correção vai no ponto que registra o dado, nunca no teste.

- [x] **Step 1: Write the test**

```ts
// backend/test/logs-contratacao.test.ts
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { hojeDaAgenda, instanteDoBloco, somarDias } from '../src/agenda/datas.js';
import { blocosDoShow } from '../src/agenda/janela.js';
import { criarPagamentoServico } from '../src/contratacao/pagamento.js';
import { criarReconciliacaoDeCobrancas } from '../src/contratacao/reconciliacao.js';
import { CHAVES_SIMULADAS, TOKENS_SIMULADOS } from '../src/mercadopago/simulador.js';
import { ErroMercadoPago } from '../src/mercadopago/tipos.js';
import { criarCifra } from '../src/perfil/cifra.js';
import { criarReconciliador } from '../src/reconciliador.js';
import type { DadosDeRegistro, NivelDeRegistro } from '../src/registro.js';
import { criarProcessadorDeRepasses } from '../src/repasse/processador.js';
import { criarRepasseServico } from '../src/repasse/servico.js';
import { EVENTO } from './contrato-store-contratacao.js';
import { criarContratacaoStoreFalso } from './fakes-contratacao.js';
import { criarGatewayFalso } from './fakes-mp.js';
import { criarRepasseStoreFalso } from './fakes-repasse.js';

const CPF = '52998224725';
const TELEFONE = '11987654321';
const EMAIL_CONTRATANTE = 'caio.sensivel@teste.example';
const EMAIL_ARTISTA = 'ana.sensivel@teste.example';
const SENHA = 'senha-sensivel-de-teste';
/** Nada disto pode aparecer em log (Spec §16; critério 20). */
const SENSIVEIS = [CPF, TELEFONE, EMAIL_CONTRATANTE, EMAIL_ARTISTA, SENHA, CHAVES_SIMULADAS.semSaldo, TOKENS_SIMULADOS.aprovar, EVENTO.logradouro, EVENTO.cep, 'Caio', 'Ana'];

test('logs da E8 (reconciliação, processador, chave Pix): só ids, estados e códigos; nenhum dado pessoal', async () => {
  let instante = Date.now();
  const relogio = () => new Date(instante);
  const logs: Array<{ nivel: NivelDeRegistro; evento: string; dados: DadosDeRegistro }> = [];
  const registrar = (nivel: NivelDeRegistro, evento: string, dados: DadosDeRegistro = {}) => { logs.push({ nivel, evento, dados }); };
  const cifra = criarCifra(randomBytes(32));
  const repasses = criarRepasseStoreFalso({ relogio });
  const store = criarContratacaoStoreFalso({ relogio, ganchos: repasses.ganchos });
  const gateway = criarGatewayFalso();
  const processador = criarProcessadorDeRepasses({ store: repasses, gateway, cifra, registrar });
  const pagamento = criarPagamentoServico({ store, gateway, cifra, registrar, relogio, aposConfirmar: () => processador.acionar() });
  const repasse = criarRepasseServico({ store: repasses, cifra, registrar, aposLiberar: () => processador.acionar(), conferirSenha: async (_e, s) => s === SENHA });
  const reconciliacao = criarReconciliacaoDeCobrancas({ store, gateway, pagamento, registrar });
  const reconciliador = criarReconciliador({ registrar, tarefas: [{ nome: 'cobrancas', executar: () => reconciliacao.executar() }, { nome: 'repasses', executar: () => processador.executar() }] });

  const artista = randomUUID();
  store.definirArtista(artista, 'Ana Artista');
  assert.ok(!(await repasse.salvarChave({ id: artista, email: EMAIL_ARTISTA }, { tipo: 'EMAIL', chave: CHAVES_SIMULADAS.semSaldo, senhaAtual: 'errada' })).ok);
  assert.ok((await repasse.salvarChave({ id: artista, email: EMAIL_ARTISTA }, { tipo: 'EMAIL', chave: CHAVES_SIMULADAS.semSaldo, senhaAtual: SENHA })).ok);
  const data = somarDias(hojeDaAgenda(relogio()), 40);
  const reservar = async (inicio: number) => {
    const contratante = randomUUID();
    store.definirContratante(contratante, { nome: 'Caio Contratante', email: EMAIL_CONTRATANTE, telefone: TELEFONE, documento: { tipo: 'cpf', cifrado: cifra.cifrar(CPF, contratante) } });
    const r = await store.reservar({
      contratanteId: contratante, artistaId: artista, chaveIdempotencia: randomUUID(), data, horaInicio: inicio, horas: blocosDoShow(inicio, 2) ?? [],
      inicioEm: instanteDoBloco(data, inicio), duracaoHoras: 2, cacheCentavos: 100_000, antecedenciaHoras: 48, evento: EVENTO,
    });
    assert.ok(r.ok);
    return { contratante, id: r.id };
  };

  // Cartão com criação incerta → recuperada pela reconciliação → confirmada → payout sem saldo.
  const cartao = await reservar(20);
  gateway.falharDepois('criarPagamento', new ErroMercadoPago('transitorio', null, 'timeout'));
  await pagamento.pagar(cartao.contratante, cartao.id, { forma: 'total', metodo: 'cartao', token: TOKENS_SIMULADOS.aprovar, paymentMethodId: 'master', issuerId: null, deviceId: null }, { ip: '203.0.113.7' });
  // Pix aprovado tarde, com o horário tomado → estorno automático.
  const pix = await reservar(14);
  await pagamento.pagar(pix.contratante, pix.id, { forma: 'total', metodo: 'pix', deviceId: 'device-1' }, { ip: '203.0.113.7' });
  store.vencerReserva(pix.id);
  await reservar(14);
  const mpPix = (await store.ultimaCobranca(pix.id))?.mpPaymentId;
  assert.ok(mpPix);
  gateway.definirStatus(mpPix, 'approved', 'accredited');
  instante += 2 * 60_000;
  await reconciliador.ciclo();
  await reconciliador.ciclo();
  // Reserva abandonada há mais de 24 h → expirada.
  await reservar(10);
  instante += 25 * 60 * 60_000;
  await reconciliador.ciclo();

  const eventos = new Set(logs.map(l => l.evento));
  for (const esperado of ['CHAVE_PIX_SENHA_INCORRETA', 'CHAVE_PIX_ALTERADA', 'COBRANCA_CRIACAO_INCERTA', 'COBRANCA_CRIACAO_RECUPERADA',
    'CONTRATACAO_CONFIRMADA', 'PAYOUT_SALDO_INSUFICIENTE', 'COBRANCA_A_DEVOLVER', 'COBRANCA_ESTORNADA_AUTOMATICAMENTE', 'RESERVA_EXPIRADA']) {
    assert.ok(eventos.has(esperado), `evento ${esperado} não registrado`);
  }
  const texto = JSON.stringify(logs);
  for (const sensivel of SENSIVEIS) assert.ok(!texto.includes(sensivel), `log contém dado sensível: ${sensivel.slice(0, 4)}…`);
  for (const { dados } of logs) {
    for (const valor of Object.values(dados)) assert.ok(valor === null || ['string', 'number', 'boolean'].includes(typeof valor), 'só valores primitivos');
  }
});
```

- [x] **Step 2: Run**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/logs-contratacao.test.ts`
Expected: PASS. Prova de que o teste pega vazamento: em `src/repasse/servico.ts`, acrescente temporariamente `email: artista.email` aos dados de `CHAVE_PIX_ALTERADA`. O teste deve falhar com `log contém dado sensível`. Desfaça.

---

### Fechamento da E8

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: tudo PASS (sem banco, os testes PG aparecem como skipped).

- [x] **Step 2 (obrigatório para aprovar a etapa):** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test npm run test:serial`
Expected: tudo PASS, com `contratacao-pg.test.ts`, `repasse-pg.test.ts`, `montagem-pg.test.ts`, `agenda-ocupacoes-pg.test.ts` e `agenda-pg.test.ts` executados (não skipped).

Critérios da Spec §20 com evidência automatizada nesta etapa:
- **9, parte backend:** Pix pago confirmado sem webhook, em um ciclo (`montagem-pg`). Pix não pago cancelado no MP antes de liberar, depois do vencimento + 5 min.
- **10, parte backend:** `in_process` segura o horário renovando antes de vencer; no teto de 72 h, cancela e libera.
- **16:** o `admin-cli repasses` mostra os repasses com saldo insuficiente (motivo e atraso).
- **17:** aprovação tardia ou duplicada é estornada automaticamente (`estorno-<id>`), sem repasse; sem saldo, `ESTORNO_SEM_SALDO` com espera.
- **20:** logs da reconciliação, do processador e da chave Pix sem dados pessoais.

Ficam para a E12, no roteiro manual com o MP de teste:
- se a busca por `external_reference` acha o pagamento logo após um timeout [NV 19.4];
- se `X-Idempotency-Key` é aceita no estorno [NV 19.5].

Para a E9: a rota do simulador (`/simulador/mercadopago/pagamentos/:id`) precisa passar pelo porteiro só quando o frontend roda contra o backend simulado, porque o E2E da E12 a usa para "pagar" o Pix. Essa decisão é da Task 43.

---


## Adendo ao Mapa de arquivos (Parte 1), decidido na E9

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `frontend/lib/use-voltar.ts` | criar | Hook `useVoltar()`: o `voltar` seguro da URL via `useSyncExternalStore`, sem Effect e sem erro de hidratação. Separado de `lib/destino.ts`, que fica puro e testável com `node --test`. |
| `frontend/lib/destino.ts` | modificar | `voltarDaUrl` e `comVoltar`, ao lado de `destinoSeguro`: as regras de destino ficam num lugar só. |
| `frontend/test/destino.test.mjs` | criar | Testes das regras de destino. |

---

## E9 — Porteiro e retorno

Regras desta etapa (Spec §9.2, §14.2, §15.3):
- **Nega por padrão.** Entram só as rotas da Spec §14.1, com o prefixo `/api`. Parâmetros:
  - `:id`: UUID;
  - `:slug`: formato de slug;
  - `:mes`: AAAA-MM;
  - `:cep`: 8 dígitos;
  - `:pagamentoMp`: até 20 dígitos.

  Quem decide 401, 403 e 404 continua sendo o backend.
- **Webhook do MP (`POST /api/webhooks/mercadopago`):** a única rota pública sem sessão desta funcionalidade.
  - Query: só `data.id` (`^[0-9]{1,20}$`) e `type` (`^[a-z_.]{1,32}$`), uma vez cada, repassados intactos; qualquer outra coisa → 400.
  - Fica **fora da checagem de `Origin`**, porque vem do MP e não do navegador; quem o protege é a assinatura, conferida no backend.
  - Repassa `x-signature` e `x-request-id` só nesta rota. `content-type` já é repassado em todas.
  - O corpo é limitado pelo `LIMITE_JSON` (8 KB) atual.
- **Rota do simulador:** `POST /api/simulador/mercadopago/pagamentos/:pagamentoMp` só existe com `MP_AMBIENTE=simulado` no frontend. O backend só a registra no mesmo ambiente e recusa `simulado` com `NODE_ENV=production`. Por isso o frontend não repete a checagem de `NODE_ENV`: em produção, a variável não existe e a rota do backend também não.
- **Áreas:** `/contratar` → contratante; `/contratacoes` → contratante e artista. Papel errado → 404 (critério 2). Sem sessão, o porteiro já manda para `/entrar?voltar=<caminho>` (`server.mjs:291-296`).
- **`voltar`:**
  - `/entrar` repassa o `voltar` ao link "Registrar", e `/registrar` o respeita (e repassa ao link "Entrar");
  - `/perfil` volta sozinho ao destino quando fica completo para contratar: CPF/CNPJ e telefone. O telefone entra no `/perfil` na Task 46 (E10), que chama a mesma função `seguirParaVoltar`;
  - sempre por `destinoSeguro`.
- **HTML puro:** os elementos novos não têm `className` nem `style`. As páginas existentes mantêm as classes que já têm e não ganham classes novas.

Bases de engenharia: frontend/00, 01, 02, 04, 07, 08, 09, 11 e 12. Nesta etapa não há animação nem CSS. A leitura da URL usa `useSyncExternalStore` (frontend/07, 7.3: fonte externa), em vez de `useEffect` copiando para estado.

**Typecheck do frontend:** `tests/*.spec.ts` importa `../../backend/...`. Rode `npm run typecheck` dentro do repositório, com `backend/` irmão de `frontend/`, como de costume.

---

### Task 43: Porteiro — rotas da contratação, simulador e áreas restritas

**Files:**
- Modify: `frontend/rotas-api.mjs`
- Test: `frontend/test/rotas-api.test.mjs`

- [x] **Step 1: Write the failing test**

Acrescente ao fim de `frontend/test/rotas-api.test.mjs`:

```js

test("contratação: rotas, métodos e destinos (Spec §14.1)", () => {
  for (const [caminho, destino, metodos] of [
    ["/api/perfil/telefone", "/perfil/telefone", ["PUT", "DELETE"]],
    ["/api/contratacao/condicoes", "/contratacao/condicoes", ["GET", "PUT"]],
    ["/api/artistas/joao-silva/contratacao", "/artistas/joao-silva/contratacao", ["GET"]],
    ["/api/artistas/joao-silva/contratacao/2027-03", "/artistas/joao-silva/contratacao/2027-03", ["GET"]],
    ["/api/enderecos/cep/01001000", "/enderecos/cep/01001000", ["GET"]],
    ["/api/contratacoes", "/contratacoes", ["GET", "POST"]],
    [`/api/contratacoes/${ID}`, `/contratacoes/${ID}`, ["GET"]],
    [`/api/contratacoes/${ID}/pagamento`, `/contratacoes/${ID}/pagamento`, ["POST"]],
    [`/api/contratacoes/${ID}/abandonar`, `/contratacoes/${ID}/abandonar`, ["POST"]],
    ["/api/repasses/resumo", "/repasses/resumo", ["GET"]],
    ["/api/repasses/chave", "/repasses/chave", ["PUT"]],
    ["/api/webhooks/mercadopago", "/webhooks/mercadopago", ["POST"]],
  ]) {
    const encontrada = encontrarRotaApi(caminho);
    assert.equal(encontrada?.destino, destino, caminho);
    assert.deepEqual(encontrada?.rota.metodos, metodos, caminho);
  }
  // Sem query string, exceto o webhook (teste próprio).
  assert.equal(destinoComConsulta(encontrarRotaApi("/api/contratacoes"), new URLSearchParams("contratanteId=x")), "/contratacoes");
});

test("contratação: parâmetros fora do formato e segmentos extras não casam", () => {
  for (const caminho of [
    "/api/enderecos/cep/0100100", "/api/enderecos/cep/010010000", "/api/enderecos/cep/01001-000", "/api/enderecos/cep/abcdefgh", "/api/enderecos/cep",
    "/api/contratacoes/nao-uuid", `/api/contratacoes/${ID}/pagamento/x`, `/api/contratacoes/${ID}/cancelar`, "/api/contratacoes/x/abandonar",
    "/api/artistas/Joao/contratacao", "/api/artistas/joao/contratacao/2027-13", "/api/artistas/joao/contratacao/2027-03/x",
    "/api/repasses", "/api/repasses/chave/x", "/api/webhooks", "/api/webhooks/mercadopago/x", "/api/contratacao", "/api/perfil/telefone/x",
  ]) assert.equal(encontrarRotaApi(caminho), null, caminho);
});

test("simulador do MP: a rota só existe com a opção ligada e só aceita id numérico", () => {
  const caminho = "/api/simulador/mercadopago/pagamentos/1000";
  assert.equal(encontrarRotaApi(caminho), null, "desligado por padrão");
  const ligada = encontrarRotaApi(caminho, { simulador: true });
  assert.equal(ligada?.destino, "/simulador/mercadopago/pagamentos/1000");
  assert.deepEqual(ligada?.rota.metodos, ["POST"]);
  for (const ruim of ["/api/simulador/mercadopago/pagamentos/abc", `/api/simulador/mercadopago/pagamentos/${"1".repeat(21)}`, "/api/simulador/mercadopago/pagamentos/1/x"]) {
    assert.equal(encontrarRotaApi(ruim, { simulador: true }), null, ruim);
  }
  assert.equal(encontrarRotaApi("/api/contratacoes", { simulador: true })?.destino, "/contratacoes", "as demais rotas não mudam");
});

test("áreas da contratação: /contratar só contratante; /contratacoes contratante e artista", () => {
  assert.deepEqual(areaRestrita("/contratar/joao-silva")?.papeis, ["contratante"]);
  assert.deepEqual(areaRestrita("/contratar")?.papeis, ["contratante"]);
  assert.deepEqual(areaRestrita("/contratacoes")?.papeis, ["contratante", "artista"]);
  assert.deepEqual(areaRestrita(`/contratacoes/${ID}`)?.papeis, ["contratante", "artista"]);
  for (const caminho of ["/contratarx", "/contratacoesx", "/contratacao"]) assert.equal(areaRestrita(caminho), null, caminho);
  for (const caminho of ["/contratar/joao-silva", "/contratacoes"]) assert.equal(paginaPublica(caminho), false, caminho);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test`
Expected: FAIL nos 4 testes novos (rotas desconhecidas devolvem `null`; `/contratar` sem área); os demais seguem PASS.

- [x] **Step 3: Implement**

Em `frontend/rotas-api.mjs`:

1. Em `PARAMETROS`, depois de `":data"`:

```js
  ":cep": (valor) => /^\d{8}$/.test(valor),
  ":pagamentoMp": (valor) => /^\d{1,20}$/.test(valor),
```

2. No comentário de `ROTAS_API`, troque a primeira linha por estas três:

```js
 * Rotas da API repassadas ao backend. `:id` só aceita UUID; `:slug`, só o formato de slug; `:uf`, só duas letras maiúsculas; `:mes`, AAAA-MM; `:data`, AAAA-MM-DD;
 * `:cep`, 8 dígitos; `:pagamentoMp`, até 20 dígitos.
 * webhook: rota pública do MP (query e cabeçalhos próprios, sem exigência de origem). simulador: só com a opção ligada.
```

3. Ao fim de `ROTAS_API`, depois da rota `"/api/artistas/:slug/agenda/:mes"`:

```js
  // Contratação (Spec §14.1). Sessão, papel e dono do recurso são conferidos no backend.
  { padrao: "/api/perfil/telefone", metodos: ["PUT", "DELETE"], destino: "/perfil/telefone" },
  { padrao: "/api/contratacao/condicoes", metodos: ["GET", "PUT"], destino: "/contratacao/condicoes" },
  { padrao: "/api/artistas/:slug/contratacao", metodos: ["GET"], destino: "/artistas/:slug/contratacao" },
  { padrao: "/api/artistas/:slug/contratacao/:mes", metodos: ["GET"], destino: "/artistas/:slug/contratacao/:mes" },
  { padrao: "/api/enderecos/cep/:cep", metodos: ["GET"], destino: "/enderecos/cep/:cep" },
  { padrao: "/api/contratacoes", metodos: ["GET", "POST"], destino: "/contratacoes" },
  { padrao: "/api/contratacoes/:id", metodos: ["GET"], destino: "/contratacoes/:id" },
  { padrao: "/api/contratacoes/:id/pagamento", metodos: ["POST"], destino: "/contratacoes/:id/pagamento" },
  { padrao: "/api/contratacoes/:id/abandonar", metodos: ["POST"], destino: "/contratacoes/:id/abandonar" },
  { padrao: "/api/repasses/resumo", metodos: ["GET"], destino: "/repasses/resumo" },
  { padrao: "/api/repasses/chave", metodos: ["PUT"], destino: "/repasses/chave" },
  // Única rota pública sem sessão desta funcionalidade: quem a protege é a assinatura do MP, conferida no backend.
  { padrao: "/api/webhooks/mercadopago", metodos: ["POST"], destino: "/webhooks/mercadopago", webhook: true },
  // Só existe com MP_AMBIENTE=simulado no frontend (E2E); o backend também só a registra nesse ambiente.
  { padrao: "/api/simulador/mercadopago/pagamentos/:pagamentoMp", metodos: ["POST"], destino: "/simulador/mercadopago/pagamentos/:pagamentoMp", simulador: true },
```

4. Troque o início de `encontrarRotaApi` por:

```js
/** A rota e o caminho no backend (com os parâmetros já substituídos), ou null. `simulador` liga a rota do simulador do MP. */
export function encontrarRotaApi(caminho, { simulador = false } = {}) {
  const partes = caminho.split("/");
  for (const rota of ROTAS_API) {
    if (rota.simulador && !simulador) continue;
```

5. Em `AREAS_RESTRITAS`, depois de `/perfil`:

```js
  { prefixo: "/contratar", papeis: ["contratante"] },
  { prefixo: "/contratacoes", papeis: ["contratante", "artista"] },
```

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test`
Expected: PASS (o teste do webhook com query chega na Task 44).

---

### Task 44: Webhook do MP pelo porteiro (query, cabeçalhos e origem) e simulador no `server.mjs`

**Files:**
- Modify: `frontend/rotas-api.mjs`, `frontend/server.mjs`
- Test: `frontend/test/rotas-api.test.mjs`

As decisões ficam em funções puras de `rotas-api.mjs`, que são testadas. O `server.mjs` só as chama: ele não tem teste unitário (sobe TLS e Next) e é coberto pela checagem manual do Step 5 e pelo E2E da E12.

- [x] **Step 1: Write the failing test**

Troque o import do topo de `frontend/test/rotas-api.test.mjs` por:

```js
import {
  areaRestrita, CABECALHOS_DE_EXCEL, cabecalhosExtras, destinoComConsulta, encontrarRotaApi, exigeMesmaOrigem, LIMITE_ARQUIVO, LIMITE_FOTO, MIME_EXCEL, paginaPublica, ROTAS_API,
} from "../rotas-api.mjs";
```

e acrescente ao fim do arquivo:

```js

test("webhook do MP: aceita só data.id e type válidos, uma vez cada, e os repassa intactos", () => {
  const webhook = encontrarRotaApi("/api/webhooks/mercadopago");
  assert.equal(destinoComConsulta(webhook, new URLSearchParams("data.id=123456789&type=payment")), "/webhooks/mercadopago?data.id=123456789&type=payment");
  assert.equal(destinoComConsulta(webhook, new URLSearchParams("type=payment")), "/webhooks/mercadopago?type=payment");
  assert.equal(destinoComConsulta(webhook, new URLSearchParams()), "/webhooks/mercadopago");
  for (const query of [
    "data.id=abc", "data.id=1&data.id=2", `data.id=${"1".repeat(21)}`, "type=Payment", "type=pay ment", `type=${"a".repeat(33)}`,
    "data.id=1&topic=payment", "id=1", "data.id=1&url=https://evil.example",
  ]) assert.equal(destinoComConsulta(webhook, new URLSearchParams(query)), null, query);
});

test("webhook do MP: sem exigência de origem e com os cabeçalhos da assinatura; demais rotas sem eles", () => {
  const webhook = encontrarRotaApi("/api/webhooks/mercadopago").rota;
  const contratacoes = encontrarRotaApi("/api/contratacoes").rota;
  assert.equal(exigeMesmaOrigem(webhook, "POST"), false);
  assert.equal(exigeMesmaOrigem(contratacoes, "POST"), true);
  assert.equal(exigeMesmaOrigem(contratacoes, "GET"), false);
  const recebidos = { "x-signature": "ts=1,v1=abc", "x-request-id": "req-1", cookie: "a=b", "x-proxy-secret": "x" };
  assert.deepEqual(cabecalhosExtras(webhook, recebidos), { "x-signature": "ts=1,v1=abc", "x-request-id": "req-1" });
  assert.deepEqual(cabecalhosExtras(webhook, { "x-signature": ["a", "b"] }), {}, "valor que não é texto não passa");
  assert.deepEqual(cabecalhosExtras(contratacoes, recebidos), {});
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test`
Expected: FAIL (`exigeMesmaOrigem`/`cabecalhosExtras` não exportadas; o webhook perde a query).

- [x] **Step 3: Implement**

Em `frontend/rotas-api.mjs`, troque o comentário e as três primeiras linhas de `destinoComConsulta` (até `const { rota, destino } = encontrada;`) por:

```js
/** Webhook do MP (Spec §14.2): só `data.id` e `type`, uma vez cada, no formato esperado; repassados intactos. */
const CONSULTA_DO_WEBHOOK = { "data.id": /^[0-9]{1,20}$/, type: /^[a-z_.]{1,32}$/ };

/** Só a paginação das pesquisas e o webhook recebem query string; null indica entrada inválida. */
export function destinoComConsulta(encontrada, parametros) {
  const { rota, destino } = encontrada;
  if (rota.webhook) {
    const consulta = new URLSearchParams();
    for (const [nome, valor] of parametros) {
      const formato = Object.hasOwn(CONSULTA_DO_WEBHOOK, nome) ? CONSULTA_DO_WEBHOOK[nome] : null;
      if (!formato || consulta.has(nome) || !formato.test(valor)) return null;
      consulta.set(nome, valor);
    }
    return destino + (consulta.size ? `?${consulta}` : "");
  }
```

(O resto da função, com a paginação das pesquisas, continua igual.) Ao fim do arquivo:

```js

/** CSRF: método que altera algo só vale vindo do próprio site. O webhook vem do MP e é protegido pela assinatura (backend). */
export function exigeMesmaOrigem(rota, metodo) {
  return metodo !== "GET" && !rota.webhook;
}

/** Os cabeçalhos da assinatura do MP vão ao backend só na rota do webhook (o proxy monta os cabeçalhos do zero). */
const CABECALHOS_DO_WEBHOOK = ["x-signature", "x-request-id"];
export function cabecalhosExtras(rota, cabecalhos) {
  const extras = {};
  if (!rota.webhook) return extras;
  for (const nome of CABECALHOS_DO_WEBHOOK) if (typeof cabecalhos[nome] === "string") extras[nome] = cabecalhos[nome];
  return extras;
}
```

Em `frontend/server.mjs`:

1. No import de `./rotas-api.mjs`, acrescente `cabecalhosExtras` e `exigeMesmaOrigem`.
2. Antes de `const agent = new https.Agent(...)`:

```js
// Rota do simulador do MP só quando o backend também roda simulado (E2E local). Em produção a variável não existe,
// e o backend recusa MP_AMBIENTE=simulado com NODE_ENV=production: lá a rota não existiria de qualquer forma.
const simuladorMp = process.env.MP_AMBIENTE === "simulado";
if (simuladorMp) console.warn("Aviso: MP_AMBIENTE=simulado; a rota do simulador do Mercado Pago está aberta.");
```

3. Em `proxy`, troque a condição da checagem de CSRF:

```js
  if (exigeMesmaOrigem(rota, request.method) && request.headers.origin !== publicOrigin) {
```

4. Em `proxy`, depois do bloco do `User-Agent`:

```js
  Object.assign(headers, cabecalhosExtras(rota, request.headers)); // só o webhook do MP recebe algo aqui
```

5. Em `porteiro`, troque `encontrarRotaApi(caminho)` por `encontrarRotaApi(caminho, { simulador: simuladorMp })` e a mensagem do 400 por `"Parâmetros inválidos."` (agora vale também para o webhook).

- [x] **Step 4: Run test to verify it passes**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && node --check server.mjs`
Expected: PASS.

- [x] **Step 5: Checagem manual pelo porteiro (stack de desenvolvimento, backend com `MP_AMBIENTE` configurado)**

Run (Git Bash; ajuste a porta do frontend): `curl -sk -o /dev/null -w "%{http_code}\n" -X POST "https://localhost:3000/api/webhooks/mercadopago?data.id=123&type=payment" -H "Content-Type: application/json" -H "x-signature: ts=1,v1=00" -H "x-request-id: manual-1" -d "{}"`
Expected: `401` do backend. O log registra `WEBHOOK_ASSINATURA_INVALIDA` sem incluir o cabeçalho recebido `x-request-id`.

Run: o mesmo comando com `?data.id=123&type=payment&extra=1`
Expected: `400`, e o backend não registra nada.

---

### Task 45: `voltar` em `/entrar`, `/registrar` e `/perfil`

**Files:**
- Modify: `frontend/lib/destino.ts`, `frontend/app/entrar/page.tsx`, `frontend/app/registrar/page.tsx`, `frontend/app/perfil/page.tsx`
- Create: `frontend/lib/use-voltar.ts`
- Test: `frontend/test/destino.test.mjs`

Componentes e estado:
- `useVoltar()` lê a URL, que é uma fonte externa, com `useSyncExternalStore`. No servidor e na hidratação o valor é `null`; logo depois vale o da URL, sem erro de hidratação. Nenhum Effect copia valor para estado.
- Cada página deriva os links do `voltar` no render.
- No `/perfil`, o retorno acontece no handler de salvar (não num Effect), e só quando o perfil fica completo (documento e telefone). O botão segue desabilitado enquanto a página sai, então um clique repetido não envia de novo.

Acessibilidade: o aviso do `/perfil` é `<p role="status">` com um `<a href>` nativo. Os links "Registrar" e "Entrar" continuam `<a href>`.

- [x] **Step 1: Write the failing test**

```js
import assert from "node:assert/strict";
import test from "node:test";
import { comVoltar, destinoSeguro, voltarDaUrl } from "../lib/destino.ts";

test("destinoSeguro: só caminho interno; o resto vira /painel", () => {
  assert.equal(destinoSeguro("/contratar/joao-silva"), "/contratar/joao-silva");
  for (const ruim of [null, undefined, "", "https://evil.example", "//evil.example", "/\u005Cevil.example", "/\tx", "contratar"]) {
    assert.equal(destinoSeguro(ruim), "/painel", String(ruim));
  }
});

test("voltarDaUrl: devolve o voltar seguro ou null", () => {
  assert.equal(voltarDaUrl("?voltar=%2Fcontratar%2Fjoao-silva"), "/contratar/joao-silva");
  assert.equal(voltarDaUrl("?voltar=%2Fperfil%3Fvoltar%3D%252Fcontratar%252Fa"), "/perfil?voltar=%2Fcontratar%2Fa");
  for (const search of ["", "?x=1", "?voltar=", "?voltar=https%3A%2F%2Fevil.example", "?voltar=%2F%2Fevil.example", "?voltar=%2F%5Cevil"]) {
    assert.equal(voltarDaUrl(search), null, search);
  }
});

test("comVoltar: repassa o destino codificado; sem destino, o caminho puro", () => {
  assert.equal(comVoltar("/registrar", "/contratar/joao-silva"), "/registrar?voltar=%2Fcontratar%2Fjoao-silva");
  assert.equal(comVoltar("/registrar", null), "/registrar");
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/destino.test.mjs`
Expected: FAIL (`voltarDaUrl`/`comVoltar` não exportadas).

- [x] **Step 3: Implement**

Acrescente ao fim de `frontend/lib/destino.ts`:

```ts

/** O `voltar` da query, só se for um caminho interno seguro; senão null (sem destino). */
export function voltarDaUrl(search: string): string | null {
  const voltar = new URLSearchParams(search).get("voltar");
  return voltar && destinoSeguro(voltar) === voltar ? voltar : null;
}

/** Link para outra página que preserva o destino (ex.: "Registrar" a partir de /entrar). */
export function comVoltar(caminho: string, voltar: string | null): string {
  return voltar ? `${caminho}?voltar=${encodeURIComponent(voltar)}` : caminho;
}
```

Crie `frontend/lib/use-voltar.ts`:

```ts
"use client";

import { useSyncExternalStore } from "react";
import { voltarDaUrl } from "./destino";

const semAssinatura = () => () => {};

/**
 * O `voltar` seguro da URL atual. A URL é uma fonte externa ao React: no servidor e na hidratação vale null; logo
 * depois o React relê no navegador, sem erro de hidratação e sem Effect copiando para estado.
 */
export function useVoltar(): string | null {
  return useSyncExternalStore(semAssinatura, () => voltarDaUrl(window.location.search), () => null);
}
```

`frontend/app/entrar/page.tsx`:
1. Troque `import { destinoSeguro } from "../../lib/destino";` por:

```tsx
import { comVoltar, destinoSeguro } from "../../lib/destino";
import { useVoltar } from "../../lib/use-voltar";
```

2. Depois de `const [enviando, setEnviando] = useState(false);`, acrescente `const voltar = useVoltar();`.
3. No sucesso, troque `window.location.assign(destinoSeguro(new URLSearchParams(window.location.search).get("voltar")));` por `window.location.assign(destinoSeguro(voltar));`.
4. No `footer`, troque `<a href="/registrar">Registrar</a>` por `<a href={comVoltar("/registrar", voltar)}>Registrar</a>`.

`frontend/app/registrar/page.tsx`:
1. Troque `import { enviarJson } from "../../lib/enviar-json";` por:

```tsx
import { comVoltar, destinoSeguro } from "../../lib/destino";
import { enviarJson } from "../../lib/enviar-json";
import { useVoltar } from "../../lib/use-voltar";
```

2. Depois de `const [senha, setSenha] = useState("");`, acrescente `const voltar = useVoltar();`.
3. No sucesso, troque `window.location.assign("/painel");` por `window.location.assign(destinoSeguro(voltar)); // sem voltar: /painel`.
4. No `footer`, troque `<a href="/entrar">Entrar</a>` por `<a href={comVoltar("/entrar", voltar)}>Entrar</a>`.

`frontend/app/perfil/page.tsx`:
1. Depois do import de `../../lib/api`:

```tsx
import { comVoltar } from "../../lib/destino";
import { useVoltar } from "../../lib/use-voltar";
```

2. No tipo `Perfil`, depois de `documento: Documento | null;`:

```tsx
  /** DDD + número, só dígitos (GET /perfil, Task 13). */
  telefone: string | null;
```

3. Depois de `const [ocupado, setOcupado] = useState(false);`, acrescente `const voltar = useVoltar();`.
4. No 401 inicial, troque `window.location.assign("/entrar?voltar=%2Fperfil");` por `window.location.assign(comVoltar("/entrar", window.location.pathname + window.location.search));`, para que o `voltar` do perfil não se perca se a sessão expirar.
5. Imediatamente antes de `async function salvarDocumento`:

```tsx
  /** Com `voltar` (ex.: vindo da contratação), volta sozinho quando o perfil fica completo: CPF/CNPJ e telefone. */
  function seguirParaVoltar(atualizado: Perfil): boolean {
    if (!voltar || !atualizado.documento || !atualizado.telefone) return false;
    window.location.assign(voltar);
    return true;
  }
```

6. Em `salvarDocumento`, troque o bloco `if (resposta.ok) { ... }` por:

```tsx
    if (resposta.ok) {
      const atualizado = { ...perfil, documento: resposta.dados.documento };
      setPerfil(atualizado);
      setDocumento("");
      setMensagemDocumento("Documento salvo.");
      if (seguirParaVoltar(atualizado)) return; // segue ocupado: a página está saindo
    } else setMensagemDocumento(resposta.erro);
```

7. Depois da linha `{!perfil && !erroInicial && <p role="status">Carregando seu perfil…</p>}`:

```tsx
      {voltar && perfil && (
        <p role="status">
          {perfil.documento && perfil.telefone
            ? "Seu CPF ou CNPJ e seu telefone estão salvos."
            : "Salve seu CPF ou CNPJ e seu telefone para continuar. Depois disso, você volta automaticamente."}{" "}
          <a href={voltar}>Voltar</a>
        </p>
      )}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck && npm run build`
Expected: PASS, typecheck sem erros, e o build conclui (as três páginas seguem compilando com o hook).

- [x] **Step 5: Checagem manual (navegador, stack de desenvolvimento)**

1. Sem sessão, abra `/contratar/<slug-de-um-artista>`. Expected: vai para `/entrar?voltar=%2Fcontratar%2F<slug>`, e o link "Registrar" aponta para `/registrar?voltar=%2Fcontratar%2F<slug>`.
2. Registre um contratante por esse link. Expected: depois do cadastro, abre `/contratar/<slug>` (a página da E11 ainda não existe: um 404 do Next aqui é esperado nesta etapa).
3. Entre como artista com `voltar=/contratar/<slug>`. Expected: 404 do porteiro (critério 2).
4. `/registrar?voltar=https%3A%2F%2Fevil.example` → após cadastrar, vai para `/painel`.
5. Como contratante sem documento, abra `/perfil?voltar=%2Fcontratacoes`. Expected: aviso em `role="status"` com o link "Voltar". Salvar o documento não sai da página enquanto não houver telefone; o telefone entra na Task 46.

---

### Fechamento da E9

- [x] **Step 1:** Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: tudo PASS (39 testes `.mjs`).

- [x] **Step 2:** As checagens manuais das Tasks 44 e 45 foram feitas, e os resultados estão registrados na entrega ao Revisor.

Critérios da Spec §20 com evidência nesta etapa:
- **2, parte porteiro:** `voltar` preservado de `/entrar` para `/registrar` e respeitado; artista em `/contratar` → 404.
- **3, parte do retorno:** `/perfil` volta ao destino quando o perfil fica completo; a parte do telefone fica na Task 46.
- **19, parte porteiro:** o webhook chega ao backend com a assinatura e a query intactas; query fora da lista → 400.

**Para a E12:** os `Dockerfile`s e o `compose.yaml` fixam `NODE_ENV=production`, e o backend recusa `MP_AMBIENTE=simulado` nesse caso (Task 23). O E2E com simulador precisa, portanto, de um override de compose só para o E2E que tire o `NODE_ENV=production` do backend e defina `MP_AMBIENTE=simulado` no backend e no frontend. Além disso, as chamadas do Playwright à rota do simulador precisam enviar `Origin` igual ao `PUBLIC_ORIGIN`, porque a rota exige a mesma origem. Essas decisões ficam na Task 57.

---


## Adendo ao Mapa de arquivos (Parte 1), decidido na E10

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `frontend/lib/contratacao.ts` | criar (E10) / estender (E11) | Nesta etapa: `formatarTelefone`, reais ↔ centavos e `condicoesSchema`. O telefone fica aqui porque o detalhe da contratação (E11) também o formata. |
| `frontend/lib/repasse.ts` | criar | Esquemas do resumo e da chave salva, tipos de chave com rótulo, `alertaDoRepasse` e `campoDoErroDaChave`. |
| `frontend/test/contratacao.test.mjs`, `test/repasse.test.mjs`, `test/artist-profile.test.mjs` | criar | Regras puras de cada lib. |
| `frontend/app/artistas/[slug]/page.tsx` | modificar | Link "Contratar", **no lugar de** `components/artist-profile.tsx`: o componente visual do parceiro não é tocado, e ele decide onde o link aparece. |

`UFS` vem de `frontend/lib/prospeccao.ts`, que já tem a lista das 27 UFs: não se cria outra.

---

## E10 — Telas do artista e do perfil

Regras desta etapa (Spec §6.1, §6.2, §9.6, §15.3, §15.4; critérios 1, 3, 14, 15 e 18):
- **HTML puro:** componentes novos sem `className` nem `style`. As páginas existentes mantêm as classes que já têm, e os pontos novos entram nelas sem classe. Avisos "vermelhos" usam só `<strong>` e `role="alert"`.
- **Árvore e donos do estado:**

| Componente | Dono de | Derivado no render |
|---|---|---|
| `app/perfil/page.tsx` (existente) | `perfil` (inclusive `telefone`) e o retorno ao `voltar` (`seguirParaVoltar`, E9) | quais seções aparecem, por papel |
| `components/perfil/telefone.tsx` | texto digitado e envio | telefone formatado (vem do pai por prop) |
| `components/perfil/condicoes-contratacao.tsx` | carga, campos do formulário e envio | aviso "não contratável" (`configurado`) |
| `components/perfil/recebimento.tsx` | carga do resumo, tipo, chave, senha e envio | chave a cadastrar (prévia), valores formatados |
| `components/alerta-repasse.tsx` | o alerta lido do resumo | — |
| `app/agenda/page.tsx` (existente) | o que já tinha | situação de cada bloco (`situacaoDoBloco`) |

- **Estados em união discriminada**, sem combinações de booleanos (frontend/07, 7.2). Os pedidos usam `AbortController` no cleanup do Effect, contra respostas fora de ordem. Os botões de envio ficam desabilitados durante o pedido e os handlers ignoram cliques repetidos.
- **Acessibilidade:**
  - todo campo tem `<label>`;
  - erro de campo com `aria-invalid` e `aria-describedby` para a mensagem (`role="alert"`); o cachê inválido leva o foco ao campo;
  - aviso da chave Pix ligado ao campo por `aria-describedby` (critério 15);
  - sucesso em `role="status"`;
  - UFs num `<fieldset>`/`<legend>`;
  - o alerta do painel é `<section role="alert">` com `<a href>` nativo.
- **Desempenho:** sem animação nem CSS, então o custo de renderização é desprezível. A seção de condições tem 27 checkboxes, e cada uma re-renderiza só essa seção. O painel faz 1 pedido a mais, só para artista. Não precisa de medição além da verificação de INP da E12.
- **Sem regra de dinheiro no front:** os valores vêm do backend em centavos. O front só converte o texto digitado em centavos e formata.

---

### Task 46: Telefone do contratante no `/perfil` (e retorno ao `voltar`)

**Files:**
- Create: `frontend/lib/contratacao.ts`, `frontend/components/perfil/telefone.tsx`
- Modify: `frontend/app/perfil/page.tsx`
- Test: `frontend/test/contratacao.test.mjs`

O telefone aparece só para o contratante (Spec §15.3), embora o backend aceite os dois papéis. Salvar ou remover avisa o pai, que atualiza o perfil e chama `seguirParaVoltar` (E9). Assim, documento e telefone salvos fazem a página voltar ao fluxo da contratação (critério 3).

- [x] **Step 1: Write the failing test**

```js
import assert from "node:assert/strict";
import test from "node:test";
import { formatarTelefone } from "../lib/contratacao.ts";

test("formatarTelefone: celular, fixo e formato desconhecido", () => {
  assert.equal(formatarTelefone("11987654321"), "(11) 98765-4321");
  assert.equal(formatarTelefone("1133334444"), "(11) 3333-4444");
  assert.equal(formatarTelefone("+5511987654321"), "+5511987654321");
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao.test.mjs`
Expected: FAIL (`Cannot find module '../lib/contratacao.ts'`).

- [x] **Step 3: Implement**

Crie `frontend/lib/contratacao.ts`:

```ts
import { z } from "zod";

/**
 * Contratação no frontend (Spec §9, §14.1, §15): esquemas Zod das respostas da API e formatação. Fonte única dos
 * tipos da API no front; nenhuma regra de dinheiro (os valores vêm do backend), só conversão de texto.
 */

/** "11987654321" → "(11) 98765-4321"; "1133334444" → "(11) 3333-4444". Outro formato volta como veio. */
export function formatarTelefone(digitos: string): string {
  const partes = /^(\d{2})(\d{4,5})(\d{4})$/.exec(digitos);
  return partes ? `(${partes[1]}) ${partes[2]}-${partes[3]}` : digitos;
}
```

Crie `frontend/components/perfil/telefone.tsx`:

```tsx
"use client";

import { useId, useState, type FormEvent } from "react";
import { chamarApi, jsonInit } from "../../lib/api";
import { formatarTelefone } from "../../lib/contratacao";

type Envio = { tipo: "parado" } | { tipo: "enviando" } | { tipo: "erro"; mensagem: string } | { tipo: "salvo"; mensagem: string };

/**
 * Telefone do contratante (Spec §6.2 e §15.3): DDD + número, normalizado e validado pelo backend. O pai é dono do
 * perfil e recebe o telefone salvo (ou null, ao remover) para decidir o retorno ao `voltar`.
 */
export function TelefoneDoPerfil({ telefone, onAlterado }: { telefone: string | null; onAlterado: (telefone: string | null) => void }) {
  const [texto, setTexto] = useState("");
  const [envio, setEnvio] = useState<Envio>({ tipo: "parado" });
  const id = useId();
  const enviando = envio.tipo === "enviando";
  const idDoErro = `${id}-erro`;

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    setEnvio({ tipo: "enviando" });
    const resposta = await chamarApi<{ telefone: string }>("/api/perfil/telefone", jsonInit("PUT", { telefone: texto }));
    if (!resposta.ok) {
      setEnvio({ tipo: "erro", mensagem: resposta.erro });
      return;
    }
    setTexto("");
    setEnvio({ tipo: "salvo", mensagem: "Telefone salvo." });
    onAlterado(resposta.dados.telefone);
  }

  async function remover() {
    if (enviando) return;
    setEnvio({ tipo: "enviando" });
    const resposta = await chamarApi<null>("/api/perfil/telefone", { method: "DELETE" });
    if (!resposta.ok) {
      setEnvio({ tipo: "erro", mensagem: resposta.erro });
      return;
    }
    setEnvio({ tipo: "salvo", mensagem: "Telefone removido." });
    onAlterado(null);
  }

  return (
    <section aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>Telefone</h2>
      <p>Necessário para contratar. O artista só vê seu telefone depois que a contratação é confirmada.</p>
      <p>{telefone ? formatarTelefone(telefone) : "Nenhum telefone."}</p>
      <form onSubmit={salvar} aria-busy={enviando}>
        <p>
          <label>
            Telefone com DDD{" "}
            <input name="telefone" type="tel" autoComplete="tel" placeholder="(11) 98765-4321" value={texto} required maxLength={20}
              onChange={(event) => setTexto(event.currentTarget.value)}
              aria-invalid={envio.tipo === "erro"} aria-describedby={envio.tipo === "erro" ? idDoErro : undefined} />
          </label>
        </p>
        <button type="submit" disabled={enviando}>{enviando ? "Salvando…" : "Salvar telefone"}</button>
      </form>
      {telefone && <p><button type="button" onClick={() => void remover()} disabled={enviando}>Remover telefone</button></p>}
      {envio.tipo === "erro" && <p id={idDoErro} role="alert">{envio.mensagem}</p>}
      {envio.tipo === "salvo" && <p role="status">{envio.mensagem}</p>}
    </section>
  );
}
```

Em `frontend/app/perfil/page.tsx`:

1. Depois de `import { useVoltar } from "../../lib/use-voltar";`:

```tsx
import { TelefoneDoPerfil } from "../../components/perfil/telefone";
```

2. Imediatamente antes de `async function salvarDocumento`, depois de `seguirParaVoltar`:

```tsx
  /** Telefone salvo ou removido na seção própria: atualiza o perfil e volta ao `voltar` se ficou completo. */
  function telefoneAlterado(telefone: string | null) {
    if (!perfil) return;
    const atualizado = { ...perfil, telefone };
    setPerfil(atualizado);
    seguirParaVoltar(atualizado);
  }
```

3. Imediatamente antes de `<section className="dashboard-form-card" aria-labelledby="perfil-foto">`:

```tsx
        {perfil.papel === "contratante" && <TelefoneDoPerfil telefone={perfil.telefone} onAlterado={telefoneAlterado} />}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Checagem manual**

Como contratante sem documento nem telefone, abra `/perfil?voltar=%2Fcontratacoes`:
1. Telefone `11 98765-4321` → "Telefone salvo.", e a página continua (falta documento).
2. Telefone `123` → mensagem do backend em `role="alert"`, com o campo marcado `aria-invalid`.
3. Salve um CPF válido → a página vai para `/contratacoes`.

---

### Task 47: "Condições de contratação" do artista no `/perfil`

**Files:**
- Modify: `frontend/lib/contratacao.ts`, `frontend/app/perfil/page.tsx`, `frontend/test/contratacao.test.mjs`
- Create: `frontend/components/perfil/condicoes-contratacao.tsx`

Campos (Spec §6.1, §15.3):
- cachê em R$, texto convertido por `reaisParaCentavos`, a partir de 50,00;
- duração, num `<select>` de 1 a 12 h;
- antecedência, `type="number"` de 2 a 2160 h, com **48** sugerido no primeiro preenchimento;
- 27 checkboxes de "Estados que você **não** atende".

Enquanto o artista não salvar, aparece o aviso de que ninguém consegue contratá-lo (critério 1). Os limites nos atributos dos campos só ajudam o usuário: quem decide é o backend, e as mensagens dele são exibidas.

- [x] **Step 1: Write the failing test**

No `frontend/test/contratacao.test.mjs`, troque o import por:

```js
import { centavosParaTexto, condicoesSchema, formatarReais, formatarTelefone, reaisParaCentavos } from "../lib/contratacao.ts";
```

e acrescente ao fim:

```js

test("reais ↔ centavos: formatos aceitos, recusados e ida e volta", () => {
  for (const [texto, centavos] of [
    ["1500", 150_000], ["1.500", 150_000], ["1.500,5", 150_050], ["1.500,50", 150_050], ["R$ 1.500,00", 150_000], ["50", 5000], ["0,99", 99],
    ["1.234.567,89", 123_456_789],
  ]) assert.equal(reaisParaCentavos(texto), centavos, texto);
  for (const texto of ["", "abc", "1500.50", "1.5", "1,234", "-10", "10,", "1.50,00", "1 500"]) assert.equal(reaisParaCentavos(texto), null, texto);
  assert.equal(centavosParaTexto(150_050), "1.500,50");
  assert.equal(formatarReais(5), "R$ 0,05");
  assert.equal(reaisParaCentavos(centavosParaTexto(123_456_789)), 123_456_789);
});

test("condicoesSchema: não configurado ou configurado completo", () => {
  assert.deepEqual(condicoesSchema.parse({ configurado: false }), { configurado: false });
  const salvas = { configurado: true, cacheCentavos: 100_000, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ["AC"] };
  assert.deepEqual(condicoesSchema.parse(salvas), salvas);
  assert.equal(condicoesSchema.safeParse({ configurado: true, cacheCentavos: 100_000 }).success, false);
  assert.equal(condicoesSchema.safeParse({ ...salvas, ufsNaoAtendidas: ["sp"] }).success, false);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao.test.mjs`
Expected: FAIL (exportações ausentes).

- [x] **Step 3: Implement**

Acrescente ao fim de `frontend/lib/contratacao.ts`:

```ts

/** Centavos → "1.234,56", para campos de formulário. */
export function centavosParaTexto(centavos: number): string {
  const inteiro = Math.floor(centavos / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${inteiro},${String(centavos % 100).padStart(2, "0")}`;
}
/** Centavos → "R$ 1.234,56". */
export const formatarReais = (centavos: number) => `R$ ${centavosParaTexto(centavos)}`;

/**
 * Texto digitado em reais → centavos; null se não for um valor. Aceita "1500", "1.500", "1500,5", "1.500,50" e o
 * prefixo "R$". Ponto só como separador de milhar (com grupos de 3); "1500.50" é recusado em vez de virar outro valor.
 */
export function reaisParaCentavos(texto: string): number | null {
  const limpo = texto.trim().replace(/^R\$\s*/i, "");
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpo)) return null;
  const [inteiro = "0", fracao = ""] = limpo.replace(/\./g, "").split(",");
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, "0"));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** Limites das condições (Spec §6.1), para os atributos dos campos. Quem decide é o backend. */
export const LIMITES_CONDICOES = {
  cacheMinimoCentavos: 5000,
  duracao: { minima: 1, maxima: 12 },
  antecedencia: { minima: 2, maxima: 2160, sugerida: 48 },
} as const;

const uf = z.string().regex(/^[A-Z]{2}$/);
/** GET/PUT /api/contratacao/condicoes. */
export const condicoesSchema = z.discriminatedUnion("configurado", [
  z.object({ configurado: z.literal(false) }),
  z.object({
    configurado: z.literal(true),
    cacheCentavos: z.number().int(),
    duracaoHoras: z.number().int(),
    antecedenciaHoras: z.number().int(),
    ufsNaoAtendidas: z.array(uf),
  }),
]);
export type Condicoes = z.infer<typeof condicoesSchema>;
```

Crie `frontend/components/perfil/condicoes-contratacao.tsx`:

```tsx
"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { chamarApi, jsonInit } from "../../lib/api";
import { centavosParaTexto, condicoesSchema, LIMITES_CONDICOES, reaisParaCentavos } from "../../lib/contratacao";
import { UFS } from "../../lib/prospeccao";

type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; configurado: boolean };
type Envio = { tipo: "parado" } | { tipo: "enviando" } | { tipo: "erro"; mensagem: string; campo: "cache" | null } | { tipo: "salvo" };
const { duracao, antecedencia } = LIMITES_CONDICOES;
const DURACOES = Array.from({ length: duracao.maxima - duracao.minima + 1 }, (_, i) => duracao.minima + i);

/**
 * "Condições de contratação" do artista (Spec §6.1 e §15.3). Dona do próprio formulário: carrega, valida o cachê
 * digitado e salva. Enquanto não salvar, o artista não é contratável (aviso no topo da seção).
 */
export function CondicoesContratacao() {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [envio, setEnvio] = useState<Envio>({ tipo: "parado" });
  const [cache, setCache] = useState("");
  const [duracaoHoras, setDuracaoHoras] = useState(2);
  const [antecedenciaHoras, setAntecedenciaHoras] = useState<number>(antecedencia.sugerida);
  const [ufs, setUfs] = useState<ReadonlySet<string>>(() => new Set());
  const campoCache = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>("/api/contratacao/condicoes", { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      const lida = resposta.ok ? condicoesSchema.safeParse(resposta.dados) : null;
      if (!lida?.success) {
        setCarga({ tipo: "erro", mensagem: resposta.ok ? "Não foi possível ler suas condições. Recarregue a página." : resposta.erro });
        return;
      }
      if (lida.data.configurado) {
        setCache(centavosParaTexto(lida.data.cacheCentavos));
        setDuracaoHoras(lida.data.duracaoHoras);
        setAntecedenciaHoras(lida.data.antecedenciaHoras);
        setUfs(new Set(lida.data.ufsNaoAtendidas));
      }
      setCarga({ tipo: "pronto", configurado: lida.data.configurado });
    });
    return () => controller.abort();
  }, []);

  function alternarUf(uf: string, marcada: boolean) {
    setUfs((atual) => {
      const nova = new Set(atual);
      if (marcada) nova.add(uf); else nova.delete(uf);
      return nova;
    });
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (envio.tipo === "enviando") return;
    const cacheCentavos = reaisParaCentavos(cache);
    if (cacheCentavos === null || cacheCentavos < LIMITES_CONDICOES.cacheMinimoCentavos) {
      setEnvio({ tipo: "erro", campo: "cache", mensagem: "Informe o cachê em reais, a partir de 50,00 (por exemplo, 1.500,00)." });
      campoCache.current?.focus();
      return;
    }
    setEnvio({ tipo: "enviando" });
    const resposta = await chamarApi<unknown>("/api/contratacao/condicoes", jsonInit("PUT", {
      cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas: [...ufs].sort(),
    }));
    const lida = resposta.ok ? condicoesSchema.safeParse(resposta.dados) : null;
    if (!lida?.success || !lida.data.configurado) {
      setEnvio({ tipo: "erro", campo: null, mensagem: resposta.ok ? "Resposta inesperada do servidor. Recarregue a página." : resposta.erro });
      return;
    }
    setCache(centavosParaTexto(lida.data.cacheCentavos));
    setCarga({ tipo: "pronto", configurado: true });
    setEnvio({ tipo: "salvo" });
  }

  const enviando = envio.tipo === "enviando";
  const erroNoCache = envio.tipo === "erro" && envio.campo === "cache";
  return (
    <section aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>Condições de contratação</h2>
      {carga.tipo === "carregando" && <p role="status">Carregando suas condições…</p>}
      {carga.tipo === "erro" && <p role="alert">{carga.mensagem}</p>}
      {carga.tipo === "pronto" && (
        <>
          {!carga.configurado && <p><strong>Enquanto você não salvar estas condições, ninguém consegue contratar você pelo site.</strong></p>}
          <form onSubmit={salvar} aria-busy={enviando}>
            <p>
              <label>
                Cachê (R$){" "}
                <input ref={campoCache} name="cache" inputMode="decimal" autoComplete="off" placeholder="1.500,00" required maxLength={20}
                  value={cache} onChange={(event) => setCache(event.currentTarget.value)}
                  aria-invalid={erroNoCache} aria-describedby={erroNoCache ? `${id}-erro` : `${id}-cache-ajuda`} />
              </label>
            </p>
            <p id={`${id}-cache-ajuda`}>Valor total do show, a partir de R$ 50,00. A PrimeShow retém 15% como comissão.</p>
            <p>
              <label>
                Duração do show{" "}
                <select name="duracao" value={duracaoHoras} onChange={(event) => setDuracaoHoras(Number(event.currentTarget.value))}>
                  {DURACOES.map((horas) => <option key={horas} value={horas}>{horas} {horas === 1 ? "hora" : "horas"}</option>)}
                </select>
              </label>
            </p>
            <p>
              <label>
                Antecedência mínima (horas){" "}
                <input name="antecedencia" type="number" inputMode="numeric" required min={antecedencia.minima} max={antecedencia.maxima} step={1}
                  value={antecedenciaHoras} onChange={(event) => setAntecedenciaHoras(event.currentTarget.valueAsNumber)}
                  aria-describedby={`${id}-antecedencia-ajuda`} />
              </label>
            </p>
            <p id={`${id}-antecedencia-ajuda`}>De {antecedencia.minima} a {antecedencia.maxima} horas entre a contratação e o início do show.</p>
            <fieldset>
              <legend>Estados que você <strong>não</strong> atende</legend>
              {UFS.map((uf) => (
                <label key={uf}>
                  <input type="checkbox" name="ufsNaoAtendidas" value={uf} checked={ufs.has(uf)} onChange={(event) => alternarUf(uf, event.currentTarget.checked)} />
                  {" "}{uf}{" "}
                </label>
              ))}
            </fieldset>
            <button type="submit" disabled={enviando}>{enviando ? "Salvando…" : "Salvar condições"}</button>
          </form>
          {envio.tipo === "erro" && <p id={`${id}-erro`} role="alert">{envio.mensagem}</p>}
          {envio.tipo === "salvo" && <p role="status">Condições salvas. Com o portfólio visível no catálogo, sua página mostra o botão Contratar.</p>}
        </>
      )}
    </section>
  );
}
```

Em `frontend/app/perfil/page.tsx`:
- import `import { CondicoesContratacao } from "../../components/perfil/condicoes-contratacao";`, antes do de `TelefoneDoPerfil`;
- depois da linha `{perfil.papel === "contratante" && <TelefoneDoPerfil ... />}`:

```tsx
        {perfil.papel === "artista" && <CondicoesContratacao />}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Checagem manual (artista com portfólio exposto)**

1. Sem condições: o aviso em `<strong>` aparece, e a página pública não mostra "Contratar" (Task 50).
2. Cachê `1500.50` → erro ligado ao campo e foco nele.
3. Cachê `1.500,00`, 2 h, 48 h e AC marcado → "Condições salvas". Ao recarregar, os mesmos valores voltam.
4. Marque as 27 UFs → mensagem do backend (`ufs_demais`) em `role="alert"`.

---

### Task 48: "Recebimento" do artista no `/perfil` (chave Pix, aviso e resumo)

**Files:**
- Create: `frontend/lib/repasse.ts`, `frontend/components/perfil/recebimento.tsx`
- Modify: `frontend/app/perfil/page.tsx`
- Test: `frontend/test/repasse.test.mjs`

O que a seção faz (Spec §6.2, §15.3; critério 15; risco 18.1):
- **Resumo** em `<dl>`: pendente sem chave, em processamento e recebido, em reais formatados a partir dos centavos.
- **Chave:**
  - `<select>` com os 5 tipos;
  - campo da chave com `aria-describedby` apontando para o aviso, mais o id do erro quando houver;
  - o aviso aparece **sempre**, em `<strong>`: "Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta.";
  - `<output>` com "Chave que será cadastrada: …", para o artista conferir antes de enviar.
- **Senha atual:** obrigatória, `autoComplete="current-password"`, limpa depois de cada tentativa, com sucesso ou erro.
- **Erros:** o backend devolve `codigo`, e `campoDoErroDaChave` decide se a mensagem vai para a chave ou para a senha.
- **Depois de salvar:** o resumo é recarregado, porque o backend pode ter liberado repasses pendentes.
- **Âncora:** a seção tem `id="recebimento"`. O link do alerta do painel (Task 49) chega com `#recebimento`, e a rolagem acontece depois que o resumo carrega, já que antes disso a seção ainda não existe.

- [x] **Step 1: Write the failing test**

Crie `frontend/test/repasse.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import { alertaDoRepasse, campoDoErroDaChave, chaveSalvaSchema, resumoDoRepasseSchema, rotuloDoTipo, TIPOS_CHAVE_PIX } from "../lib/repasse.ts";

const RESUMO = { chave: null, pendenteSemChaveCentavos: 0, chaveRecusada: false, emProcessamentoCentavos: 0, recebidoCentavos: 0 };

test("tipos de chave: os 5 do Payouts, com rótulo", () => {
  assert.deepEqual(TIPOS_CHAVE_PIX.map((t) => t.valor), ["CPF", "CNPJ", "EMAIL", "PHONE", "PIX_CODE"]);
  assert.equal(rotuloDoTipo("PIX_CODE"), "Chave aleatória");
});

test("resumo e chave salva: formatos da API", () => {
  const resumo = { ...RESUMO, chave: { tipo: "EMAIL", mascarada: "a***@b.com" }, recebidoCentavos: 85_000 };
  assert.deepEqual(resumoDoRepasseSchema.parse(resumo), resumo);
  assert.equal(resumoDoRepasseSchema.safeParse({ ...RESUMO, chave: { tipo: "BOLETO", mascarada: "x" } }).success, false);
  assert.equal(resumoDoRepasseSchema.safeParse({ ...RESUMO, recebidoCentavos: -1 }).success, false);
  assert.equal(chaveSalvaSchema.safeParse({ chave: { tipo: "CPF", mascarada: "***.456.789-**" }, repassesDisparados: 2, totalCentavos: 170_000 }).success, true);
});

test("alertaDoRepasse: sem chave com valor pendente; chave recusada; nada", () => {
  assert.equal(alertaDoRepasse({ ...RESUMO, pendenteSemChaveCentavos: 85_000 }), "sem_chave");
  assert.equal(alertaDoRepasse({ ...RESUMO, chave: { tipo: "CPF", mascarada: "x" }, pendenteSemChaveCentavos: 85_000, chaveRecusada: true }), "chave_recusada");
  assert.equal(alertaDoRepasse(RESUMO), null, "sem valor pendente, sem alerta");
  assert.equal(alertaDoRepasse({ ...RESUMO, chave: { tipo: "CPF", mascarada: "x" }, emProcessamentoCentavos: 85_000 }), null);
});

test("campoDoErroDaChave: pelo código estável", () => {
  assert.equal(campoDoErroDaChave({ erro: "x", codigo: "chave_invalida" }), "chave");
  assert.equal(campoDoErroDaChave({ erro: "x", codigo: "senha_incorreta" }), "senha");
  assert.equal(campoDoErroDaChave({ erro: "x", codigo: "limite" }), null);
  assert.equal(campoDoErroDaChave(null), null);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/repasse.test.mjs`
Expected: FAIL (`Cannot find module '../lib/repasse.ts'`).

- [x] **Step 3: Implement**

Crie `frontend/lib/repasse.ts`:

```ts
import { z } from "zod";

/** Repasse no frontend (Spec §9.6 e §14.1): esquemas das respostas e regras de exibição. Fonte única no front. */

const VALORES_CHAVE_PIX = ["CPF", "CNPJ", "EMAIL", "PHONE", "PIX_CODE"] as const;
export type TipoChavePix = (typeof VALORES_CHAVE_PIX)[number];
type ModoDeEntrada = "numeric" | "email" | "tel" | "text";
/** Os tipos aceitos pelo Payouts, na ordem do `<select>`. */
export const TIPOS_CHAVE_PIX = [
  { valor: "CPF", rotulo: "CPF", modoDeEntrada: "numeric", exemplo: "123.456.789-09" },
  { valor: "CNPJ", rotulo: "CNPJ", modoDeEntrada: "numeric", exemplo: "12.345.678/0001-95" },
  { valor: "EMAIL", rotulo: "E-mail", modoDeEntrada: "email", exemplo: "voce@exemplo.com" },
  { valor: "PHONE", rotulo: "Celular", modoDeEntrada: "tel", exemplo: "(11) 98765-4321" },
  { valor: "PIX_CODE", rotulo: "Chave aleatória", modoDeEntrada: "text", exemplo: "123e4567-e89b-12d3-a456-426614174000" },
] as const satisfies ReadonlyArray<{ valor: TipoChavePix; rotulo: string; modoDeEntrada: ModoDeEntrada; exemplo: string }>;
const tipoChavePix = z.enum(VALORES_CHAVE_PIX);
export const rotuloDoTipo = (tipo: TipoChavePix) => TIPOS_CHAVE_PIX.find((t) => t.valor === tipo)?.rotulo ?? tipo;

const centavos = z.number().int().nonnegative();
const chaveMascarada = z.object({ tipo: tipoChavePix, mascarada: z.string() });
/** GET /api/repasses/resumo. */
export const resumoDoRepasseSchema = z.object({
  chave: chaveMascarada.nullable(),
  pendenteSemChaveCentavos: centavos,
  chaveRecusada: z.boolean(),
  emProcessamentoCentavos: centavos,
  recebidoCentavos: centavos,
});
export type ResumoDoRepasse = z.infer<typeof resumoDoRepasseSchema>;
/** 200 de PUT /api/repasses/chave. */
export const chaveSalvaSchema = z.object({ chave: chaveMascarada, repassesDisparados: z.number().int().nonnegative(), totalCentavos: centavos });

/**
 * Alerta do painel (Spec §9.6 e §15.4): valor parado sem chave cadastrada, ou chave recusada pelo banco
 * (repasse voltou a aguardar chave). null = nada a avisar.
 */
export function alertaDoRepasse(resumo: ResumoDoRepasse): "sem_chave" | "chave_recusada" | null {
  if (resumo.chave === null && resumo.pendenteSemChaveCentavos > 0) return "sem_chave";
  if (resumo.chaveRecusada) return "chave_recusada";
  return null;
}

/** Campo a marcar com o erro de PUT /api/repasses/chave, pelo `codigo` estável da resposta. */
export function campoDoErroDaChave(dados: unknown): "chave" | "senha" | null {
  const lido = z.object({ codigo: z.string() }).safeParse(dados);
  if (!lido.success) return null;
  if (lido.data.codigo === "chave_invalida") return "chave";
  if (lido.data.codigo === "senha_incorreta") return "senha";
  return null;
}
```

Crie `frontend/components/perfil/recebimento.tsx`:

```tsx
"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { chamarApi, jsonInit } from "../../lib/api";
import { formatarReais } from "../../lib/contratacao";
import { campoDoErroDaChave, chaveSalvaSchema, resumoDoRepasseSchema, rotuloDoTipo, TIPOS_CHAVE_PIX, type ResumoDoRepasse, type TipoChavePix } from "../../lib/repasse";

/** Texto exigido pela Spec §9.6, associado ao campo da chave por aria-describedby (critério 15). */
export const AVISO_CHAVE_PIX = "Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta.";

type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronto"; resumo: ResumoDoRepasse };
type Envio = { tipo: "parado" } | { tipo: "enviando" } | { tipo: "erro"; mensagem: string; campo: "chave" | "senha" | null } | { tipo: "salvo"; mensagem: string };

/**
 * "Recebimento" do artista (Spec §9.6 e §15.3): resumo dos valores e cadastro da chave Pix com a senha atual.
 * A chave só aparece mascarada; a digitada é mostrada por extenso antes de confirmar (risco residual 18.1).
 * `id="recebimento"` é o alvo do link do alerta do painel.
 */
export function Recebimento() {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [recarga, setRecarga] = useState(0);
  const [envio, setEnvio] = useState<Envio>({ tipo: "parado" });
  const [tipo, setTipo] = useState<TipoChavePix>("CPF");
  const [chave, setChave] = useState("");
  const [senha, setSenha] = useState("");
  const secao = useRef<HTMLElement>(null);
  const id = useId();

  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>("/api/repasses/resumo", { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      const lido = resposta.ok ? resumoDoRepasseSchema.safeParse(resposta.dados) : null;
      setCarga(lido?.success ? { tipo: "pronto", resumo: lido.data }
        : { tipo: "erro", mensagem: resposta.ok ? "Não foi possível ler seus repasses. Recarregue a página." : resposta.erro });
    });
    return () => controller.abort();
  }, [recarga]);

  // Vindo do alerta do painel (/perfil#recebimento): a seção só existe depois que o perfil carrega, então o navegador não rola sozinho.
  useEffect(() => {
    if (window.location.hash === "#recebimento") secao.current?.scrollIntoView();
  }, []);

  async function confirmar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (envio.tipo === "enviando") return;
    setEnvio({ tipo: "enviando" });
    const resposta = await chamarApi<unknown>("/api/repasses/chave", jsonInit("PUT", { tipo, chave, senhaAtual: senha }));
    setSenha(""); // a senha nunca fica no formulário depois da tentativa
    if (!resposta.ok) {
      setEnvio({ tipo: "erro", mensagem: resposta.erro, campo: campoDoErroDaChave(resposta.dados) });
      return;
    }
    const lida = chaveSalvaSchema.safeParse(resposta.dados);
    setChave("");
    const liberados = lida.success && lida.data.repassesDisparados > 0
      ? ` ${lida.data.repassesDisparados} repasse(s) liberado(s), total ${formatarReais(lida.data.totalCentavos)}.` : "";
    setEnvio({ tipo: "salvo", mensagem: `Chave Pix confirmada${lida.success ? `: ${lida.data.chave.mascarada}` : ""}.${liberados}` });
    setRecarga((n) => n + 1);
  }

  const enviando = envio.tipo === "enviando";
  const tipoAtual = TIPOS_CHAVE_PIX.find((t) => t.valor === tipo) ?? TIPOS_CHAVE_PIX[0];
  const erroEm = (campo: "chave" | "senha") => envio.tipo === "erro" && envio.campo === campo;
  const descricao = (...ids: Array<string | false>) => ids.filter(Boolean).join(" ") || undefined;
  return (
    <section id="recebimento" ref={secao} aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>Recebimento</h2>
      {carga.tipo === "carregando" && <p role="status">Carregando seus repasses…</p>}
      {carga.tipo === "erro" && <p role="alert">{carga.mensagem}</p>}
      {carga.tipo === "pronto" && (
        <>
          <p>Chave Pix atual: {carga.resumo.chave ? `${rotuloDoTipo(carga.resumo.chave.tipo)} ${carga.resumo.chave.mascarada}` : "nenhuma chave cadastrada."}</p>
          {carga.resumo.chaveRecusada && <p role="alert"><strong>O banco recusou sua chave Pix. Cadastre uma chave correta para receber os valores pendentes.</strong></p>}
          <dl>
            <dt>Pendente, aguardando a chave Pix</dt><dd>{formatarReais(carga.resumo.pendenteSemChaveCentavos)}</dd>
            <dt>Em processamento</dt><dd>{formatarReais(carga.resumo.emProcessamentoCentavos)}</dd>
            <dt>Recebido</dt><dd>{formatarReais(carga.resumo.recebidoCentavos)}</dd>
          </dl>
        </>
      )}
      <form onSubmit={confirmar} aria-busy={enviando}>
        <p>
          <label>
            Tipo da chave{" "}
            <select name="tipo" value={tipo} onChange={(event) => {
              const escolhido = TIPOS_CHAVE_PIX.find((t) => t.valor === event.currentTarget.value);
              if (escolhido) setTipo(escolhido.valor);
            }}>
              {TIPOS_CHAVE_PIX.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </label>
        </p>
        <p>
          <label>
            Chave Pix{" "}
            <input id={`${id}-chave`} name="chave" autoComplete="off" inputMode={tipoAtual.modoDeEntrada} placeholder={tipoAtual.exemplo} required maxLength={100}
              value={chave} onChange={(event) => setChave(event.currentTarget.value)}
              aria-invalid={erroEm("chave")} aria-describedby={descricao(`${id}-aviso`, erroEm("chave") && `${id}-erro`)} />
          </label>
        </p>
        <p id={`${id}-aviso`}><strong>{AVISO_CHAVE_PIX}</strong></p>
        {chave.trim() && <p><output htmlFor={`${id}-chave`}>Chave que será cadastrada: <strong>{tipoAtual.rotulo} {chave.trim()}</strong></output></p>}
        <p>
          <label>
            Senha atual{" "}
            <input name="senhaAtual" type="password" autoComplete="current-password" required maxLength={128}
              value={senha} onChange={(event) => setSenha(event.currentTarget.value)}
              aria-invalid={erroEm("senha")} aria-describedby={descricao(erroEm("senha") && `${id}-erro`)} />
          </label>
        </p>
        <button type="submit" disabled={enviando}>{enviando ? "Confirmando…" : "Confirmar"}</button>
      </form>
      {envio.tipo === "erro" && <p id={`${id}-erro`} role="alert">{envio.mensagem}</p>}
      {envio.tipo === "salvo" && <p role="status">{envio.mensagem}</p>}
    </section>
  );
}
```

Em `frontend/app/perfil/page.tsx`:
- depois do import de `CondicoesContratacao`:

```tsx
import { Recebimento } from "../../components/perfil/recebimento";
```

- depois de `{perfil.papel === "artista" && <CondicoesContratacao />}`:

```tsx
        {perfil.papel === "artista" && <Recebimento />}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Checagem manual (critério 15)**

1. Inspecione o campo da chave: o `aria-describedby` contém o id do parágrafo do aviso. No leitor de tela, o aviso é lido ao focar o campo.
2. Senha errada → erro no campo da senha, e a senha é limpa.
3. Tipo CPF com `123` → erro no campo da chave (`chave_invalida`), com `aria-invalid="true"`.
4. Chave válida e senha certa → "Chave Pix salva", a prévia confere com o que foi digitado, e o resumo é recarregado.

---

### Task 49: Alerta "Valor pendente para recebimento" no topo do painel

**Files:**
- Create: `frontend/components/alerta-repasse.tsx`
- Modify: `frontend/app/painel/page.tsx`

O `alertaDoRepasse` da Task 48, já testado, decide o alerta. O componente só lê o resumo (`GET /api/repasses/resumo`) e o exibe:
- `"sem_chave"` → `<section role="alert">` com `<strong>Valor pendente para recebimento, por favor insira a chave Pix</strong>` e o link nativo `<a href="/perfil#recebimento">`;
- `"chave_recusada"` → texto de chave recusada, com o mesmo link;
- sem alerta, com o módulo desligado (404) ou em caso de falha → nada. O alerta é auxiliar e não pode quebrar o painel.

Ele aparece **no topo** do `<main>` e só para artista (critério 14). Não há teste unitário do componente: a regra está em `alertaDoRepasse`, e a E12 cobre a tela de ponta a ponta.

- [x] **Step 1: Confirme a regra já coberta**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/repasse.test.mjs`
Expected: PASS (casos `sem_chave`, `chave_recusada` e `null` de `alertaDoRepasse`).

- [x] **Step 2: Implement**

Crie `frontend/components/alerta-repasse.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { chamarApi } from "../lib/api";
import { alertaDoRepasse, resumoDoRepasseSchema } from "../lib/repasse";

/**
 * Alerta no topo do painel do artista (Spec §9.6 e §15.4, critério 14). Sem alerta, sem rota de repasse (módulo
 * desligado) ou com falha na consulta, não mostra nada: o painel não depende deste pedido.
 */
export function AlertaRepasse() {
  const [alerta, setAlerta] = useState<"sem_chave" | "chave_recusada" | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>("/api/repasses/resumo", { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted || !resposta.ok) return;
      const lido = resumoDoRepasseSchema.safeParse(resposta.dados);
      if (lido.success) setAlerta(alertaDoRepasse(lido.data));
    });
    return () => controller.abort();
  }, []);

  if (alerta === "sem_chave") return (
    <section role="alert" aria-label="Recebimento pendente">
      <p><strong>Valor pendente para recebimento, por favor insira a chave Pix</strong></p>
      <p><a href="/perfil#recebimento">Cadastrar chave Pix</a></p>
    </section>
  );
  if (alerta === "chave_recusada") return (
    <section role="alert" aria-label="Recebimento pendente">
      <p><strong>Sua chave Pix foi recusada pelo banco. Corrija a chave para receber o valor pendente.</strong></p>
      <p><a href="/perfil#recebimento">Corrigir chave Pix</a></p>
    </section>
  );
  return null;
}
```

Em `frontend/app/painel/page.tsx`:
1. Antes de `import { useUsuarioPainel } from "../../components/painel-shell";`:

```tsx
import { AlertaRepasse } from "../../components/alerta-repasse";
```

2. Logo depois de `<main id="painel-conteudo" className="dashboard-main">`, como **primeiro filho**:

```tsx
      {artista && <AlertaRepasse />}
```

(`artista` já existe na página: é o booleano que esconde os blocos do contratante.)

- [x] **Step 3: Run tests and typecheck**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 4: Checagem manual (critério 14)**

Use o simulador da E9 para gerar um repasse pendente para um artista sem chave:
1. `/painel` → o alerta é o primeiro conteúdo do `<main>`, e o link leva a `/perfil#recebimento`, que rola até a seção.
2. Depois de salvar a chave → o alerta some no `/painel`.
3. Como contratante → nenhum pedido a `/api/repasses/resumo` na aba Rede.

---

### Task 50: Agenda do artista com "Contratado" e botão "Contratar" no perfil público

**Files:**
- Modify: `frontend/lib/agenda.ts`, `frontend/app/agenda/page.tsx`, `frontend/test/agenda.test.mjs`, `frontend/lib/artist-profile.ts`, `frontend/app/artistas/[slug]/page.tsx`
- Create: `frontend/test/artist-profile.test.mjs`

O que muda (Spec §9.2, §9.6, §14.1; critérios 1 e 18):
- **Agenda do artista.** O backend (E5) devolve `contratados` (contratações confirmadas) e `reservados` (reservas temporárias), separados dos `bloqueados` manuais. `situacaoDoBloco` dá a situação de cada horário:
  - contratado → `"contratado"`, mostrado como texto "Contratado";
  - reservado → `"ocupado"`, mostrado como "Bloqueado". A Spec não deixa mostrar ao artista contratação ainda não confirmada;
  - os demais → `"editavel"`, com checkbox.

  O PUT da agenda continua mandando só os manuais.
- **Respostas antigas.** Os dois campos novos têm `.default([])`, para que um backend sem eles não quebre a tela.
- **Página pública.** O público continua vendo só bloqueado e livre: os contratos entram em `bloqueados` no endpoint público, sem mudança no front.
- **"Contratar"** aparece quando `contratavel` é verdadeiro, num link nativo para `/contratar/<slug>`.
  - Fica em `app/artistas/[slug]/page.tsx`, fora de `components/artist-profile.tsx`: o componente visual é do parceiro.
  - Para outros papéis, o porteiro do `/contratar` (E9) devolve 404. O link não esconde nada por papel, porque o perfil público é igual para todos.

- [x] **Step 1: Write the failing tests**

No `frontend/test/agenda.test.mjs`, troque a linha do import:

```js
  agendaDoArtistaSchema, BLOCOS, dataBr, formatarData, mesAnterior, mesAtual, mesDentroDosLimites, nomeDoMes, proximoMes, rotuloDoBloco, somarDias, textoDoStatus,
```

por:

```js
  agendaDoArtistaSchema, BLOCOS, dataBr, diaDoArtistaSchema, formatarData, mesAnterior, mesAtual, mesDentroDosLimites, nomeDoMes, proximoMes, rotuloDoBloco,
  situacaoDoBloco, somarDias, textoDoDiaDoArtista, textoDoStatus,
```

e acrescente ao fim:

```js

test("dia do artista: contratados e reservados (padrão vazio), situação do bloco e texto do dia", () => {
  const base = { data: "2027-03-10", status: "parcial", bloqueados: ["10:00"], editavel: true };
  assert.deepEqual(diaDoArtistaSchema.parse(base).contratados, [], "resposta antiga sem os campos continua válida");
  const dia = diaDoArtistaSchema.parse({ ...base, contratados: ["20:00", "21:00"], reservados: ["14:00"] });
  assert.equal(situacaoDoBloco(dia, "20:00"), "contratado");
  assert.equal(situacaoDoBloco(dia, "14:00"), "ocupado");
  assert.equal(situacaoDoBloco(dia, "10:00"), "editavel");
  assert.equal(textoDoDiaDoArtista(dia), "Parcial — 4 de 23 horários bloqueados · Contratado: 20:00, 21:00");
  assert.equal(textoDoDiaDoArtista(diaDoArtistaSchema.parse(base)), "Parcial — 1 de 23 horários bloqueados", "sem ocupação, o texto de antes");
  assert.equal(diaDoArtistaSchema.safeParse({ ...base, contratados: ["05:00"] }).success, false);
});
```

Crie `frontend/test/artist-profile.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import { artistProfileSchema } from "../lib/artist-profile.ts";

const ARTISTA = { nome: "Ana", slug: "ana", midias: [] };

test("página do artista: contratavel vem da API e é false quando ausente", () => {
  assert.equal(artistProfileSchema.parse({ ...ARTISTA, contratavel: true }).contratavel, true);
  assert.equal(artistProfileSchema.parse(ARTISTA).contratavel, false);
  assert.equal(artistProfileSchema.safeParse({ ...ARTISTA, contratavel: "sim" }).success, false);
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/agenda.test.mjs test/artist-profile.test.mjs`
Expected: FAIL (`situacaoDoBloco` e `textoDoDiaDoArtista` não exportados; `contratavel` ausente do esquema).

- [x] **Step 3: Implement**

Em `frontend/lib/agenda.ts`, troque:

```ts
export const diaDoArtistaSchema = diaPublicoSchema.extend({ editavel: z.boolean() });
```

por:

```ts
/** `bloqueados` = só os manuais (editáveis); `contratados` (confirmadas) e `reservados` (temporárias) vêm à parte. */
export const diaDoArtistaSchema = diaPublicoSchema.extend({
  editavel: z.boolean(),
  contratados: z.array(z.enum(BLOCOS)).default([]),
  reservados: z.array(z.enum(BLOCOS)).default([]),
});
```

e acrescente ao fim do arquivo:

```ts

/** Situação de um bloco na agenda do artista (Spec §15.4): contratação confirmada, ocupação temporária ou editável. */
export type SituacaoDoBloco = "contratado" | "ocupado" | "editavel";
export function situacaoDoBloco(dia: DiaDoArtista, bloco: string): SituacaoDoBloco {
  if (dia.contratados.some((b) => b === bloco)) return "contratado";
  // Reserva ou pagamento em curso: o artista não vê contratações não confirmadas (Spec §14.1), só o bloqueio.
  if (dia.reservados.some((b) => b === bloco)) return "ocupado";
  return "editavel";
}

/** Situação do dia na lista do artista: a mesma de textoDoStatus, contando também as ocupações, mais os horários contratados. */
export function textoDoDiaDoArtista(dia: DiaDoArtista): string {
  const indisponiveis = new Set([...dia.bloqueados, ...dia.contratados, ...dia.reservados]).size;
  const base = dia.status === "parcial" ? `Parcial — ${indisponiveis} de ${BLOCOS.length} horários bloqueados` : textoDoStatus(dia);
  return dia.contratados.length ? `${base} · Contratado: ${dia.contratados.join(", ")}` : base;
}
```

Em `frontend/app/agenda/page.tsx`:
1. No import de `../../lib/agenda`, troque `proximoMes, rotuloDoBloco, textoDoStatus, type AgendaDoArtista, type DiaDoArtista,` por `proximoMes, rotuloDoBloco, situacaoDoBloco, textoDoDiaDoArtista, type AgendaDoArtista, type DiaDoArtista,`.
2. Na tabela do mês, troque `<td>{textoDoStatus(d)}{d.data < pronta.hoje ? " (passado)" : ""}</td>` por `<td>{textoDoDiaDoArtista(d)}{d.data < pronta.hoje ? " (passado)" : ""}</td>`.
3. No painel do dia, troque o bloco inteiro:

```tsx
              {BLOCOS.map((bloco) => (
                <div key={bloco}>
                  <label>
                    <input type="checkbox" name="bloqueado" value={bloco} checked={marcados.has(bloco)} disabled={salvando}
                      onChange={(evento) => alternarBloco(bloco, evento.currentTarget.checked)} />
                    {" "}{rotuloDoBloco(bloco, dia.data)}
                  </label>
                </div>
              ))}
```

por:

```tsx
              {BLOCOS.map((bloco) => {
                const situacao = situacaoDoBloco(dia, bloco);
                // Contratado e ocupado não são editáveis: texto em vez de checkbox (o PUT só aceita bloqueios manuais).
                if (situacao !== "editavel") return (
                  <div key={bloco}>
                    <p>{rotuloDoBloco(bloco, dia.data)}: <strong>{situacao === "contratado" ? "Contratado" : "Bloqueado"}</strong></p>
                  </div>
                );
                return (
                  <div key={bloco}>
                    <label>
                      <input type="checkbox" name="bloqueado" value={bloco} checked={marcados.has(bloco)} disabled={salvando}
                        onChange={(evento) => alternarBloco(bloco, evento.currentTarget.checked)} />
                      {" "}{rotuloDoBloco(bloco, dia.data)}
                    </label>
                  </div>
                );
              })}
```

Em `frontend/lib/artist-profile.ts`, entre `redesSociais: socialLinksSchema.nullish(),` e `shows:`:

```ts
  /** O artista tem condições de contratação salvas (Spec §9.2): mostra "Contratar". */
  contratavel: z.boolean().default(false),
```

Em `frontend/app/artistas/[slug]/page.tsx`, logo depois de `<ArtistProfile key={slug} artist={current.artist} previewCity={current.previewCity} />`:

```tsx
      {/* Link simples fora do componente visual: o parceiro decide onde e como ele aparece. Outro papel recebe 404 do porteiro. */}
      {current.artist.contratavel && <p><a href={`/contratar/${current.artist.slug}`}>Contratar</a></p>}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Checagem manual (critérios 1 e 18)**

1. Artista sem condições → sem "Contratar". Depois de salvar as condições (Task 47) → "Contratar" aparece.
2. Com uma contratação confirmada (simulador da E9), em `/agenda`:
   - a lista mostra "Contratado: 20:00, …";
   - no painel do dia, esses horários são texto, sem checkbox;
   - salvar outros bloqueios não altera os contratados.
3. Na página pública do mesmo artista, os horários contratados aparecem como bloqueados, sem distinção.

---

### Fechamento da E10

- [x] **Step 1: Suíte, tipos e build**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck && npm run build`
Expected: PASS. O build não foi verificado na cópia de validação do Plan (testes e `tsc` foram), então este é o primeiro build com a E10.

- [x] **Step 2: Conferência sem CSS**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && grep -nE "className|style=" components/perfil/telefone.tsx components/perfil/condicoes-contratacao.tsx components/perfil/recebimento.tsx components/alerta-repasse.tsx`
Expected: nenhuma linha.

- [x] **Step 3: Critérios cobertos nesta etapa**

| Critério | Onde |
|---|---|
| 1. "Contratar" só para artista contratável | Task 50 (`contratavel`) + Task 47 (aviso de não contratável) |
| 3. Telefone no `/perfil` e retorno ao `voltar` | Task 46 + `seguirParaVoltar` (E9) |
| 14. Alerta de valor pendente no topo do painel | Tasks 48 (`alertaDoRepasse`) e 49 |
| 15. Aviso da chave ligado por `aria-describedby` | Task 48 |
| 18. Agenda: "Contratado" para o artista, público vê bloqueado | Task 50 |

A verificação de ponta a ponta desses critérios (Playwright) fica na E12.

---


## Adendo ao Mapa de arquivos (Parte 1), decidido na E11 e na E12

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `frontend/lib/contratacao.ts` | estender | Esquemas das respostas do fluxo e das consultas, `passoDoPagamento` (passo da tela a partir do backend), destino de cada recusa da reserva, textos legíveis e formatação. É a fonte única dos tipos da API no front. |
| `frontend/lib/mercadopago.ts` | criar | Carregador de scripts externos (SDK v2 e `security.js`, uma vez por página), device id e tipos mínimos do SDK. É a fronteira com o navegador, usada pelo Brick e pelo pagamento. |
| `frontend/components/contratacao/pix.tsx` | criar | QR e copia-e-cola. Fica separado porque o fluxo e o detalhe da contratação o reutilizam. |
| `frontend/components/contratacao/desafio-3ds.tsx` | criar | `iframe` + formulário POST do `creq` e o aviso de fim do desafio. Isola um protocolo de terceiro que o Mapa tinha posto em `pagamento.tsx`. |
| `frontend/components/painel-shell.tsx` | modificar | Link "Contratações" no menu do artista e do contratante (só um item a mais na lista existente). |
| `frontend/test/contratacao-fluxo.test.mjs`, `test/mercadopago.test.mjs` | criar | Regras puras do fluxo e do carregador de scripts. |
| `backend/src/endereco/cep-simulado.ts` (+ teste) | criar | CEP sem rede quando `MP_AMBIENTE=simulado`. Sem isso o E2E chamaria o ViaCEP real, o que a regra 4 proíbe. |
| `backend/src/montagem-contratacao.ts` | modificar | No ambiente simulado, usa a consulta de CEP simulada. |
| `compose.mp-simulado.yaml`, `compose.mp-teste.yaml` (raiz) | criar | Sobreposições do Compose para o E2E (MP e CEP simulados) e para o roteiro manual (MP de teste). Ficam versionadas, porque a pasta `.docker/` é ignorada pelo Git. |

`app/contratar/[slug]/page.tsx` é um componente de servidor. Ele lê `MP_AMBIENTE` e `MP_PUBLIC_KEY` a cada pedido e entrega os valores ao componente cliente. A chave pública não é segredo (Spec §16), e com o simulador nenhum script do MP é carregado.

---

## E11 — Fluxo de contratação

Regras desta etapa (Spec §8.5, §9.2, §9.3, §11, §14.1, §15.1, §15.2 e §15.5; critérios 2 a 12 do lado da tela):
- **HTML puro**, como na E10. Os únicos atributos de apresentação são `width`/`height` do QR (evita deslocamento de layout) e do `iframe` do 3DS (tamanho do exemplo do MP). O visual é do parceiro.
- **Árvore e donos do estado:**

| Componente | Dono de | Derivado no render |
|---|---|---|
| `app/contratar/[slug]/page.tsx` (servidor) | — | `simulado` e `chavePublica`, lidos do ambiente |
| `fluxo-contratacao.tsx` | carga inicial (perfil + condições) e o passo antes do pagamento: `perfil_incompleto \| endereco \| regiao_indisponivel \| agenda \| pagamento`, cada um levando os dados de que precisa | se a região é atendida (`regiaoAtendida`) |
| `endereco-evento.tsx` | campos do endereço e a consulta de CEP (`aguardando \| consultando \| encontrado \| manual \| erro`) | cidade/UF só leitura quando o CEP foi encontrado |
| `escolha-horario.tsx` | mês, resultado da carga (por mês e versão), envio da reserva e as chaves de idempotência | horário escolhido (rádios não controlados, lidos no envio) |
| `pagamento.tsx` | passo do pagamento (`carregando \| erro \| escolha \| cartao` + os passos derivados do backend: `processando \| pix \| desafio3ds \| analise \| confirmado \| devolucao \| encerrado`), resumo, aviso e trava de envio | parcela da forma escolhida, textos de andamento |
| `cartao-brick.tsx` | situação do Brick (`carregando \| pronto \| falhou`) | — |
| `desafio-3ds.tsx`, `pix.tsx` | envio único do `creq`; estado da cópia | vencimento formatado |
| `app/contratacoes/page.tsx`, `[id]/page.tsx` | carga da lista/detalhe | visão por papel (o detalhe do contratante tem `pagamento`) |

  A Spec §15.1 lista os estados de **um** componente. Aqui eles ficam em dois donos, `fluxo` e `pagamento`, cada um com sua união discriminada. Os estados são os da Spec, mais `devolucao` e `encerrado`, que a §11 exige mostrar ("o valor será devolvido"; pagamento cancelado).
- **O passo vem do backend.** `passoDoPagamento` (`lib/contratacao.ts`) traduz a visão do backend no passo da tela. A tela não decide aprovação. O resultado do `iframe` do 3DS só dispara uma consulta.
- **Reserva vencida.** Dentro do fluxo, quando `podePagar` é verdadeiro, a escolha do pagamento continua disponível, mesmo que a visão mostre a reserva como encerrada (Spec §7.1). O "Pagar" readquire o horário se ele seguir livre (critério 8). Não há contador nem aviso de tempo.
- **Interações repetidas e concorrência:**
  - **Reserva:** uma chave de idempotência por escolha (endereço + data + início). Repetir depois de uma falha de rede devolve a mesma reserva.
  - **Pagar:** trava síncrona (`useRef`) e botão desabilitado. O Brick segura o próprio botão até a promessa do `onSubmit` terminar. O backend também é idempotente.
  - **Respostas incertas** (rede, 5xx, `estado_invalido`) relêem a contratação em vez de supor um resultado.
  - **Consultas:** todos os GET usam `AbortController` e são abortados na desmontagem. A consulta periódica é sequencial, nunca duas ao mesmo tempo.
- **Consulta periódica:** a cada 5 s só em `processando`, `pix` e `desafio3ds`. A análise não é consultada, porque pode levar até 72 h e o resultado vai para a lista. Com a aba oculta não há consulta; ao voltar para ela (por exemplo, depois de pagar o Pix no celular), a consulta é imediata (frontend/10).
- **Saída do fluxo:** `pagehide` envia o `sendBeacon` de abandono só em `escolha`/`cartao` (antes de existir cobrança). `pageshow` com `persisted` reconsulta. A navegação interna pelo menu não dispara `pagehide`: nesse caso a reserva vence em 30 min, como a Spec §8.5 aceita.
- **Brick:** o SDK é carregado uma vez, só nesta página. Os Bricks ficam numa fila (a criação espera a desmontagem anterior; o StrictMode monta duas vezes em desenvolvimento). `unmount()` acontece ao sair do passo do cartão. As opções são `maxInstallments: 1` e `types.included: ["credit_card"]`, o que resolve o item 12 da Spec §19 pela referência do SDK (`docs/bricks/card-payment.md`); falta conferir na tela no roteiro manual.
- **Acessibilidade:**
  - cada troca de passo leva o foco ao título dele (`tabIndex={-1}`);
  - os andamentos ficam numa região `role="status"` sempre montada;
  - recusas e erros vão em `role="alert"`, ligados ao campo por `aria-describedby`/`aria-invalid` (o CEP recebe o foco no erro);
  - os rádios ficam em `<fieldset>`/`<legend>`;
  - o `<iframe>` tem `title`;
  - o QR tem `alt`.
- **Desempenho:**
  - sem animação, o custo de renderização é desprezível;
  - a lista de horários usa rádios **não controlados**, então escolher não re-renderiza até 31 × 23 inputs;
  - o QR é um `<img>` com tamanho fixo;
  - o custo real é o SDK do MP (só no passo do cartão) e o `security.js` (só no pagamento).

  A medição (INP do "Pagar" e do horário, peso e tempo do SDK com CPU 4×) fica na Task 59.

---

### Task 51: Esquemas e regras puras do fluxo (`lib/contratacao.ts`)

**Files:**
- Modify: `frontend/lib/contratacao.ts`
- Test: `frontend/test/contratacao-fluxo.test.mjs`

Tudo o que a tela decide fica aqui, testado sem navegador:
- os esquemas Zod de cada resposta (o backend é a referência: `backend/src/contratacao/tipos.ts` e `visao.ts`);
- `passoDoPagamento`;
- o destino de cada recusa da reserva;
- os textos legíveis (Spec §15.2);
- a conversão dos dados do Brick;
- a validação do destino do 3DS (só `https`, e `about:blank` só no simulador).

Os componentes das Tasks 52 a 56 só chamam essas funções. O arquivo não importa outras libs do front, porque os testes `.mjs` o carregam direto pelo Node.

- [x] **Step 1: Write the failing test**

Crie `frontend/test/contratacao-fluxo.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  cepSoDigitos, codigoDoErro, condicoesPublicasSchema, consultaPeriodica, contratacaoDoContratanteSchema, dadosDoCartao,
  destinoDaFalhaDeReserva, detalheDaContratacaoSchema, fimDoDesafio, formatarCep, formatarVencimento, linhaDoEndereco,
  listaDeContratacoesSchema, MENSAGEM_REGIAO, passoDoPagamento, perfilCompleto, perfilParaContratarSchema, regiaoAtendida,
  textoDoEstado, textoDoMotivo, textoDoRepasse, urlDoDesafioPermitida, valorDaParcela, visaoDoPagamentoSchema,
} from "../lib/contratacao.ts";

const ID = "5b0f3c1e-8a7d-4f2b-9c6e-1d2a3b4c5d6e";
const EVENTO = { cep: "01001000", logradouro: "Praça da Sé", numero: "100", complemento: null, bairro: "Sé", cidade: "São Paulo", uf: "SP", observacoes: null };
const PIX = { qrCode: "00020126...", qrCodeBase64: "iVBORw0KGgo=", expiraEm: "2026-12-02T21:30:00.000Z" };

test("mensagem de região: texto exato da Spec", () => {
  assert.equal(MENSAGEM_REGIAO, "No momento o show desse artista está indisponível na sua região.");
});

test("perfil completo só com documento e telefone", () => {
  const perfil = perfilParaContratarSchema.parse({ papel: "contratante", nome: "Ana", documento: { tipo: "cpf", mascarado: "***.456.789-**" }, telefone: "11987654321" });
  assert.equal(perfilCompleto(perfil), true);
  assert.equal(perfilCompleto({ ...perfil, telefone: null }), false);
  assert.equal(perfilCompleto({ ...perfil, documento: null }), false);
});

test("condições públicas, parcela escolhida e região", () => {
  const c = condicoesPublicasSchema.parse({
    artista: { nome: "Ana", slug: "ana" }, cacheCentavos: 5001, duracaoHoras: 2, antecedenciaHoras: 48, ufsNaoAtendidas: ["AC"],
    valores: { total: 5001, metade: { agora: 2501, depois: 2500 } },
  });
  assert.equal(valorDaParcela(c.valores, "total"), 5001);
  assert.equal(valorDaParcela(c.valores, "metade"), 2501);
  assert.equal(regiaoAtendida("SP", c.ufsNaoAtendidas), true);
  assert.equal(regiaoAtendida("AC", c.ufsNaoAtendidas), false);
});

test("CEP e endereço em uma linha", () => {
  assert.equal(cepSoDigitos(" 01001-000 "), "01001000");
  assert.equal(formatarCep("01001000"), "01001-000");
  assert.equal(formatarCep("0100"), "0100");
  assert.equal(linhaDoEndereco(EVENTO), "Praça da Sé, 100 — Sé, São Paulo/SP — CEP 01001-000");
  assert.equal(linhaDoEndereco({ ...EVENTO, complemento: "apto 2" }), "Praça da Sé, 100, apto 2 — Sé, São Paulo/SP — CEP 01001-000");
});

test("falha da reserva: código estável → destino da tela", () => {
  assert.equal(codigoDoErro({ erro: "x", codigo: "horario_indisponivel" }), "horario_indisponivel");
  assert.equal(codigoDoErro({ erro: "x" }), null);
  assert.equal(codigoDoErro(null), null);
  assert.equal(destinoDaFalhaDeReserva("perfil_incompleto"), "perfil");
  assert.equal(destinoDaFalhaDeReserva("regiao_nao_atendida"), "regiao");
  assert.equal(destinoDaFalhaDeReserva("endereco_inconsistente"), "endereco");
  assert.equal(destinoDaFalhaDeReserva("horario_indisponivel"), "agenda");
  assert.equal(destinoDaFalhaDeReserva("antecedencia"), "agenda");
  assert.equal(destinoDaFalhaDeReserva("limite_de_reservas"), "mensagem");
  assert.equal(destinoDaFalhaDeReserva(null), "mensagem");
});

test("passo do pagamento a partir da visão do backend", () => {
  const passo = (visao, podePagar) => passoDoPagamento(visaoDoPagamentoSchema.parse(visao), podePagar);
  assert.deepEqual(passo({ estado: "confirmada" }), { tipo: "confirmado" });
  assert.deepEqual(passo({ estado: "encerrada", devolucao: true }), { tipo: "devolucao" }, "aprovado sem horário: valor será devolvido");
  assert.deepEqual(passo({ estado: "encerrada" }), { tipo: "encerrado" });
  assert.deepEqual(passo({ estado: "encerrada" }, true), { tipo: "escolha", recusa: null }, "reserva vencida ainda pode pagar (critério 8)");
  assert.deepEqual(passo({ estado: "reservada", recusa: { codigo: "cc_rejected_bad_filled_security_code", mensagem: "Confira o código de segurança" } }),
    { tipo: "escolha", recusa: "Confira o código de segurança" });
  assert.deepEqual(passo({ estado: "reservada" }), { tipo: "escolha", recusa: null });
  assert.deepEqual(passo({ estado: "processando" }), { tipo: "processando" });
  assert.deepEqual(passo({ estado: "aguardando_pagamento", pix: PIX }), { tipo: "pix", pix: PIX });
  assert.deepEqual(passo({ estado: "aguardando_pagamento", desafio3ds: { url: "https://acs.example/3ds", creq: "abc" } }),
    { tipo: "desafio3ds", desafio: { url: "https://acs.example/3ds", creq: "abc" } });
  assert.deepEqual(passo({ estado: "aguardando_pagamento", analise: true }), { tipo: "analise" });
  assert.deepEqual(passo({ estado: "aguardando_pagamento" }), { tipo: "processando" });
  assert.equal(visaoDoPagamentoSchema.safeParse({ estado: "aguardando_pagamento", pix: { ...PIX, qrCodeBase64: "<svg>" } }).success, false);
});

test("consulta periódica só enquanto o resultado pode mudar logo", () => {
  for (const tipo of ["processando", "pix", "desafio3ds"]) assert.equal(consultaPeriodica(tipo), true, tipo);
  for (const tipo of ["escolha", "cartao", "analise", "confirmado", "devolucao", "encerrado", "carregando", "erro"]) assert.equal(consultaPeriodica(tipo), false, tipo);
});

test("detalhe e lista: a forma depende do papel", () => {
  const doContratante = {
    id: ID, estado: "aguardando_pagamento", motivo: null, podePagar: false, artista: { nome: "Ana" },
    data: "2027-03-10", inicio: "20:00", fim: "22:00", duracaoHoras: 2, evento: EVENTO, cacheCentavos: 100000,
    valores: { forma: "metade", parcela1Centavos: 50000, restanteCentavos: 50000 }, pagamento: { estado: "aguardando_pagamento", pix: PIX },
  };
  const doArtista = {
    id: ID, estado: "confirmada", data: "2027-03-10", inicio: "20:00", fim: "22:00", duracaoHoras: 2, evento: EVENTO,
    contratante: { nome: "Bia", email: "bia@exemplo.com", telefone: "11987654321" },
    valores: { forma: "total", cacheCentavos: 100000, parcelaPagaCentavos: 100000, restanteCentavos: 0, repasseCentavos: 85000 },
    repasse: { estado: "aguardando_chave" },
  };
  assert.ok("pagamento" in detalheDaContratacaoSchema.parse(doContratante));
  assert.ok("contratante" in detalheDaContratacaoSchema.parse(doArtista));
  assert.equal(contratacaoDoContratanteSchema.safeParse({ ...doContratante, id: "1" }).success, false);
  const listaDoArtista = listaDeContratacoesSchema.parse({ contratacoes: [{ id: ID, estado: "confirmada", contratante: { nome: "Bia" }, data: "2027-03-10", inicio: "20:00", fim: "22:00", cidade: "São Paulo", uf: "SP" }] });
  assert.equal(listaDoArtista.contratacoes.length, 1);
  assert.deepEqual(listaDeContratacoesSchema.parse({ contratacoes: [] }).contratacoes, []);
});

test("textos legíveis de estado, motivo e repasse", () => {
  assert.equal(textoDoEstado({ estado: "aguardando_pagamento", analise: true, devolucao: false }), "Pagamento em análise");
  assert.equal(textoDoEstado({ estado: "aguardando_pagamento", analise: false, devolucao: false }), "Aguardando pagamento");
  assert.equal(textoDoEstado({ estado: "encerrada", analise: false, devolucao: true }), "Valor será devolvido");
  assert.equal(textoDoEstado({ estado: "confirmada", analise: false, devolucao: false }), "Confirmada");
  assert.equal(textoDoEstado({ estado: "encerrada", analise: false, devolucao: false }), "Encerrada");
  assert.equal(textoDoMotivo("expirada"), "O prazo da reserva terminou antes do pagamento.");
  assert.equal(textoDoRepasse("aguardando_chave"), "Aguardando sua chave Pix");
  assert.equal(textoDoRepasse(null), "Em preparação");
});

test("vencimento do Pix no horário de São Paulo", () => {
  assert.equal(formatarVencimento("2026-12-02T21:30:00.000Z"), "02/12/2026, 18:30");
  assert.equal(formatarVencimento("ontem"), "");
});

test("cartão: dados do Brick → corpo do pagamento", () => {
  assert.deepEqual(dadosDoCartao({ token: "tok", payment_method_id: "visa", issuer_id: 25, installments: 1 }), { token: "tok", paymentMethodId: "visa", issuerId: "25" });
  assert.deepEqual(dadosDoCartao({ token: "tok", payment_method_id: "master", issuer_id: "" }), { token: "tok", paymentMethodId: "master", issuerId: null });
  assert.equal(dadosDoCartao({ payment_method_id: "visa" }), null);
  assert.equal(dadosDoCartao(undefined), null);
});

test("3DS: destino do formulário e fim do desafio", () => {
  assert.equal(urlDoDesafioPermitida("https://acs.mercadopago.com/challenge", false), true);
  assert.equal(urlDoDesafioPermitida("http://acs.example/challenge", false), false);
  assert.equal(urlDoDesafioPermitida("javascript:alert(1)", false), false);
  assert.equal(urlDoDesafioPermitida("about:blank", false), false);
  assert.equal(urlDoDesafioPermitida("about:blank", true), true);
  assert.equal(fimDoDesafio({ status: "COMPLETE" }), true);
  assert.equal(fimDoDesafio({ status: "ERROR" }), false);
  assert.equal(fimDoDesafio("COMPLETE"), false);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao-fluxo.test.mjs`
Expected: FAIL (`MENSAGEM_REGIAO` e as demais exportações não existem).

- [x] **Step 3: Implement**

Acrescente ao fim de `frontend/lib/contratacao.ts` (usa o `uf` já declarado no arquivo pela Task 47):

```ts

// --- Fluxo de contratação e consultas (E11; Spec §9.2, §9.3, §11, §14.1, §15.1, §15.2) ---

/** Texto exato da Spec §9.2 (6); o backend devolve o mesmo no 422 regiao_nao_atendida. */
export const MENSAGEM_REGIAO = "No momento o show desse artista está indisponível na sua região.";

const centavos = z.number().int().nonnegative();
const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const mesIso = z.string().regex(/^\d{4}-\d{2}$/);
const horaCheia = z.string().regex(/^\d{2}:00$/);
const idDaContratacao = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const forma = z.enum(["total", "metade"]);
export type Forma = z.infer<typeof forma>;

/** GET /api/perfil: só o que diz se o contratante pode reservar (Spec §9.2, 4). */
export const perfilParaContratarSchema = z.object({
  documento: z.object({ tipo: z.string(), mascarado: z.string() }).nullable(),
  telefone: z.string().nullable(),
});
export const perfilCompleto = (perfil: z.infer<typeof perfilParaContratarSchema>) => perfil.documento !== null && perfil.telefone !== null;

/** GET /api/artistas/<slug>/contratacao. Os valores das duas formas vêm calculados pelo backend (dinheiro.ts). */
export const condicoesPublicasSchema = z.object({
  artista: z.object({ nome: z.string(), slug: z.string() }),
  cacheCentavos: centavos,
  duracaoHoras: z.number().int(),
  antecedenciaHoras: z.number().int(),
  ufsNaoAtendidas: z.array(uf),
  valores: z.object({ total: centavos, metade: z.object({ agora: centavos, depois: centavos }) }),
});
export type CondicoesPublicas = z.infer<typeof condicoesPublicasSchema>;

/** Valor da 1ª cobrança na forma escolhida: só escolhe entre os valores do backend, não calcula. */
export const valorDaParcela = (valores: CondicoesPublicas["valores"], escolhida: Forma) =>
  escolhida === "total" ? valores.total : valores.metade.agora;

/** A UF do evento é atendida? Só para a tela; o backend repete a checagem na reserva (422 regiao_nao_atendida). */
export const regiaoAtendida = (ufDoEvento: string, ufsNaoAtendidas: readonly string[]) => !ufsNaoAtendidas.includes(ufDoEvento);

/** "01001-000" → "01001000". O backend só aceita 8 dígitos; quem chama confere o tamanho. */
export const cepSoDigitos = (texto: string) => texto.replace(/\D/g, "");
/** "01001000" → "01001-000"; outro formato volta como veio. */
export const formatarCep = (digitos: string) => (/^\d{8}$/.test(digitos) ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos);

/** GET /api/enderecos/cep/<cep> (Spec §13). */
export const enderecoDoCepSchema = z.object({
  cep: z.string(), logradouro: z.string(), bairro: z.string(), cidade: z.string().min(1), uf, codigoIbge: z.string().nullable(),
});

/** Endereço do evento como o formulário guarda e o POST /api/contratacoes recebe (vazios opcionais viram null no backend). */
export interface EventoDoFormulario {
  cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; observacoes: string;
}

/** "Rua A, 10, apto 2 — Centro, São Paulo/SP — CEP 01001-000". */
export function linhaDoEndereco(evento: { cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; uf: string }): string {
  const rua = [evento.logradouro, evento.numero, evento.complemento].filter(Boolean).join(", ");
  return `${rua} — ${evento.bairro}, ${evento.cidade}/${evento.uf} — CEP ${formatarCep(evento.cep)}`;
}

/** GET /api/artistas/<slug>/contratacao/<mes>: por dia, os horários de início permitidos (Spec §8.1). */
export const horariosDoMesSchema = z.object({
  mes: mesIso,
  hoje: dataIso,
  limites: z.object({ primeiroMes: mesIso, ultimoMes: mesIso }),
  dias: z.array(z.object({ data: dataIso, inicios: z.array(horaCheia) })),
});
export type HorariosDoMes = z.infer<typeof horariosDoMesSchema>;

/** 201/200 do POST /api/contratacoes. */
export const reservaCriadaSchema = z.object({ id: idDaContratacao, estado: z.string() });

/** Código estável de um erro da API (`{erro, codigo}`); null se não houver. */
export function codigoDoErro(dados: unknown): string | null {
  const lido = z.object({ codigo: z.string() }).safeParse(dados);
  return lido.success ? lido.data.codigo : null;
}

/**
 * Para onde a tela vai quando a reserva é recusada (Spec §14.1). "agenda": o horário não serve mais e a lista é
 * recarregada; "mensagem": fica na agenda só com o texto do backend (429, 400, falha de rede).
 */
export type DestinoDaFalha = "perfil" | "regiao" | "endereco" | "agenda" | "mensagem";
export function destinoDaFalhaDeReserva(codigo: string | null): DestinoDaFalha {
  switch (codigo) {
    case "perfil_incompleto": return "perfil";
    case "regiao_nao_atendida": return "regiao";
    case "endereco_inconsistente": return "endereco";
    case "horario_indisponivel":
    case "antecedencia": return "agenda";
    default: return "mensagem";
  }
}

const estadoDaContratacao = z.enum(["reservada", "aguardando_pagamento", "confirmada", "encerrada"]);
const pix = z.object({ qrCode: z.string().min(1), qrCodeBase64: z.string().regex(/^[A-Za-z0-9+/]+=*$/), expiraEm: z.string() });
export type PixDoPagamento = z.infer<typeof pix>;
const desafio3ds = z.object({ url: z.string().min(1), creq: z.string().min(1) });
export type Desafio3ds = z.infer<typeof desafio3ds>;

/** Resposta do POST de pagamento e campo `pagamento` do detalhe (Spec §14.1; backend contratacao/visao.ts). */
export const visaoDoPagamentoSchema = z.object({
  estado: z.union([estadoDaContratacao, z.literal("processando")]),
  pix: pix.optional(),
  desafio3ds: desafio3ds.optional(),
  analise: z.literal(true).optional(),
  recusa: z.object({ codigo: z.string(), mensagem: z.string() }).optional(),
  devolucao: z.literal(true).optional(),
});
export type VisaoDoPagamento = z.infer<typeof visaoDoPagamentoSchema>;

const eventoVisivel = z.object({
  cep: z.string(), logradouro: z.string(), numero: z.string(), complemento: z.string().nullable(),
  bairro: z.string(), cidade: z.string(), uf: z.string(), observacoes: z.string().nullable(),
});
const motivo = z.enum(["abandonada", "expirada", "substituida", "pagamento_cancelado"]);
export type MotivoEncerramento = z.infer<typeof motivo>;
const estadoDoRepasse = z.enum(["aguardando_chave", "pronto", "em_envio", "concluido", "bloqueado", "retido"]);
export type EstadoDoRepasse = z.infer<typeof estadoDoRepasse>;

/** GET /api/contratacoes/<id> do contratante dono. */
export const contratacaoDoContratanteSchema = z.object({
  id: idDaContratacao,
  estado: estadoDaContratacao,
  motivo: motivo.nullable(),
  podePagar: z.boolean(),
  artista: z.object({ nome: z.string() }),
  data: dataIso, inicio: horaCheia, fim: horaCheia, duracaoHoras: z.number().int(),
  evento: eventoVisivel,
  cacheCentavos: centavos,
  valores: z.object({ forma, parcela1Centavos: centavos, restanteCentavos: centavos }).nullable(),
  pagamento: visaoDoPagamentoSchema,
});
export type ContratacaoDoContratante = z.infer<typeof contratacaoDoContratanteSchema>;

/** GET /api/contratacoes/<id> do artista: só existe para contratação confirmada. */
export const contratacaoDoArtistaSchema = z.object({
  id: idDaContratacao,
  estado: z.literal("confirmada"),
  data: dataIso, inicio: horaCheia, fim: horaCheia, duracaoHoras: z.number().int(),
  evento: eventoVisivel,
  contratante: z.object({ nome: z.string(), email: z.string(), telefone: z.string().nullable() }),
  valores: z.object({
    forma, cacheCentavos: centavos, parcelaPagaCentavos: centavos, restanteCentavos: centavos, repasseCentavos: centavos,
  }),
  repasse: z.object({ estado: estadoDoRepasse }).nullable(),
});
export type ContratacaoDoArtista = z.infer<typeof contratacaoDoArtistaSchema>;

/** A forma depende do papel: só a do contratante tem `pagamento`. */
export const detalheDaContratacaoSchema = z.union([contratacaoDoContratanteSchema, contratacaoDoArtistaSchema]);

const itemDoContratante = z.object({
  id: idDaContratacao, estado: z.union([estadoDaContratacao, z.literal("processando")]), artista: z.object({ nome: z.string() }),
  data: dataIso, inicio: horaCheia, fim: horaCheia, analise: z.boolean(), devolucao: z.boolean(),
});
const itemDoArtista = z.object({
  id: idDaContratacao, estado: z.literal("confirmada"), contratante: z.object({ nome: z.string() }),
  data: dataIso, inicio: horaCheia, fim: horaCheia, cidade: z.string(), uf: z.string(),
});
export type ItemDoContratante = z.infer<typeof itemDoContratante>;
export type ItemDoArtista = z.infer<typeof itemDoArtista>;
/** GET /api/contratacoes: lista do contratante ou do artista (nunca mistura). */
export const listaDeContratacoesSchema = z.object({ contratacoes: z.union([z.array(itemDoContratante), z.array(itemDoArtista)]) });

/** Passo da tela de pagamento derivado do backend (Spec §9.3 e §11, "o que o usuário vê"). */
export type PassoDoPagamento =
  | { tipo: "escolha"; recusa: string | null }
  | { tipo: "processando" }
  | { tipo: "pix"; pix: PixDoPagamento }
  | { tipo: "desafio3ds"; desafio: Desafio3ds }
  | { tipo: "analise" }
  | { tipo: "confirmado" }
  | { tipo: "devolucao" }
  | { tipo: "encerrado" };

/**
 * `podePagar` vem só do detalhe: reserva vencida aparece como encerrada (Spec §7.1), mas "Pagar" ainda readquire
 * o horário se ele seguir livre (critério 8). Por isso, dentro do fluxo, ela continua na escolha do pagamento.
 */
export function passoDoPagamento(visao: VisaoDoPagamento, podePagar = false): PassoDoPagamento {
  if (visao.estado === "confirmada") return { tipo: "confirmado" };
  if (visao.devolucao) return { tipo: "devolucao" };
  if (visao.estado === "encerrada") return podePagar ? { tipo: "escolha", recusa: null } : { tipo: "encerrado" };
  if (visao.estado === "reservada") return { tipo: "escolha", recusa: visao.recusa?.mensagem ?? null };
  if (visao.estado === "processando") return { tipo: "processando" };
  if (visao.desafio3ds) return { tipo: "desafio3ds", desafio: visao.desafio3ds };
  if (visao.pix) return { tipo: "pix", pix: visao.pix };
  if (visao.analise) return { tipo: "analise" };
  return { tipo: "processando" };
}

/** Passos que consultam a contratação a cada 5 s. A análise não: pode levar até 72 h e o resultado vai para a lista. */
export const consultaPeriodica = (tipo: PassoDoPagamento["tipo"] | "carregando" | "erro" | "cartao") =>
  tipo === "processando" || tipo === "pix" || tipo === "desafio3ds";

/** Estado legível para o contratante (Spec §15.2). */
export function textoDoEstado(item: { estado: ItemDoContratante["estado"]; analise: boolean; devolucao: boolean }): string {
  if (item.devolucao) return "Valor será devolvido";
  switch (item.estado) {
    case "processando": return "Processando pagamento";
    case "aguardando_pagamento": return item.analise ? "Pagamento em análise" : "Aguardando pagamento";
    case "reservada": return "Reservada, pagamento não concluído";
    case "confirmada": return "Confirmada";
    case "encerrada": return "Encerrada";
  }
}

const MOTIVOS: Record<MotivoEncerramento, string> = {
  abandonada: "Você saiu antes de pagar.",
  expirada: "O prazo da reserva terminou antes do pagamento.",
  substituida: "Você reservou outro horário.",
  pagamento_cancelado: "O pagamento não foi concluído (Pix vencido, autenticação não concluída ou análise encerrada).",
};
export const textoDoMotivo = (m: MotivoEncerramento) => MOTIVOS[m];

const REPASSES: Record<EstadoDoRepasse, string> = {
  aguardando_chave: "Aguardando sua chave Pix",
  pronto: "Em processamento",
  em_envio: "Em processamento",
  concluido: "Recebido",
  bloqueado: "Em revisão pela PrimeShow",
  retido: "Retido: o pagamento foi devolvido",
};
export const textoDoRepasse = (estado: EstadoDoRepasse | null) => (estado ? REPASSES[estado] : "Em preparação");

export const textoDaForma = (f: Forma) => (f === "total" ? "Valor total" : "50% agora e 50% depois");

const formatoVencimento = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
/** ISO do vencimento do Pix → "02/12/2026, 21:30" no horário de São Paulo; texto inválido volta vazio. */
export function formatarVencimento(iso: string): string {
  const instante = new Date(iso);
  return Number.isNaN(instante.getTime()) ? "" : formatoVencimento.format(instante);
}

/** Dados do onSubmit do Card Payment Brick (snake_case do SDK) → corpo do POST de pagamento; null se faltar algo. */
const dadosDoBrickSchema = z.object({
  token: z.string().min(1).max(200),
  payment_method_id: z.string().min(1).max(50),
  issuer_id: z.union([z.string().max(20), z.number().int()]).nullish(),
});
export function dadosDoCartao(dados: unknown): { token: string; paymentMethodId: string; issuerId: string | null } | null {
  const lido = dadosDoBrickSchema.safeParse(dados);
  if (!lido.success) return null;
  const emissor = lido.data.issuer_id;
  return {
    token: lido.data.token,
    paymentMethodId: lido.data.payment_method_id,
    issuerId: emissor === null || emissor === undefined || emissor === "" ? null : String(emissor),
  };
}

/** Valor que o Brick exibe, em reais. Só exibição: o backend ignora qualquer valor vindo do cliente. */
export const reaisDoBrick = (valorCentavos: number) => valorCentavos / 100;

/** Destino do formulário do 3DS: só https (vem do MP pelo backend); `about:blank` só no simulador. */
export function urlDoDesafioPermitida(url: string, simulado: boolean): boolean {
  if (simulado && url === "about:blank") return true;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** Mensagem do iframe do 3DS que indica o fim do desafio. Não é o resultado: o status é sempre consultado no backend. */
export const fimDoDesafio = (dado: unknown) => z.object({ status: z.literal("COMPLETE") }).safeParse(dado).success;
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

---

### Task 52: Página `/contratar/[slug]`, dono do fluxo, perfil incompleto, endereço e região

**Files:**
- Create: `frontend/app/contratar/[slug]/layout.tsx`, `frontend/app/contratar/[slug]/page.tsx`, `frontend/components/contratacao/fluxo-contratacao.tsx`, `frontend/components/contratacao/endereco-evento.tsx`

O caminho, da entrada até a decisão da região:
1. O porteiro (E9) só deixa passar o contratante.
2. `page.tsx` (servidor) lê o ambiente do MP.
3. `FluxoContratacao` busca `GET /api/perfil` e `GET /api/artistas/<slug>/contratacao` em paralelo:
   - 404 → "Este artista não está disponível para contratação no momento.";
   - perfil sem documento ou telefone → link `/perfil?voltar=/contratar/<slug>` (o `/perfil` volta sozinho, E9/E10).
4. O endereço é preenchido por CEP:
   - a consulta só sai por ação do usuário (8 dígitos digitados ou "Buscar CEP"), uma por vez;
   - 503 libera o preenchimento manual, com a UF num `<select>`;
   - 404/400 marcam o campo do CEP e levam o foco a ele.
5. A UF é checada contra `ufsNaoAtendidas`. UF excluída mostra **exatamente** `MENSAGEM_REGIAO` em `<p role="alert"><strong>` e não avança (critério 5).

A Task 53 acrescenta a agenda e a Task 55 o pagamento, ambos no mesmo `fluxo-contratacao.tsx`.

- [x] **Step 1: Confirme as regras já cobertas**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao-fluxo.test.mjs`
Expected: PASS (`perfilCompleto`, `regiaoAtendida`, `MENSAGEM_REGIAO`, `cepSoDigitos`). Os componentes não têm teste unitário (o repositório não tem infraestrutura de teste de componente); o E2E da Task 57 cobre a tela.

- [x] **Step 2: Implement**

Crie `frontend/app/contratar/[slug]/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { PainelShell } from "../../../components/painel-shell";

// Página privada (sessão de contratante, conferida pelo porteiro e pelo backend): nunca em cache compartilhado.
export const dynamic = "force-dynamic";

export default function ContratarLayout({ children }: { children: ReactNode }) {
  return <PainelShell>{children}</PainelShell>;
}
```

Crie `frontend/app/contratar/[slug]/page.tsx`:

```tsx
import { FluxoContratacao } from "../../../components/contratacao/fluxo-contratacao";

/**
 * Lê a configuração do Mercado Pago no servidor, a cada pedido (layout com force-dynamic), e a entrega ao fluxo.
 * A chave pública não é segredo (Spec §16). Com MP_AMBIENTE=simulado, o cartão usa o formulário de teste e nenhum
 * script do MP é carregado.
 */
export default async function PaginaContratar({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const simulado = process.env.MP_AMBIENTE === "simulado";
  const chavePublica = simulado ? null : process.env.MP_PUBLIC_KEY?.trim() || null;
  return <FluxoContratacao slug={slug} chavePublica={chavePublica} simulado={simulado} />;
}
```

Crie `frontend/components/contratacao/fluxo-contratacao.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { chamarApi } from "../../lib/api";
import {
  condicoesPublicasSchema, formatarReais, MENSAGEM_REGIAO, perfilCompleto, perfilParaContratarSchema, regiaoAtendida,
  type CondicoesPublicas, type EventoDoFormulario,
} from "../../lib/contratacao";
import { comVoltar } from "../../lib/destino";
import { EnderecoEvento } from "./endereco-evento";

type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronta"; condicoes: CondicoesPublicas };

/** Passos antes do pagamento. Cada um carrega o que precisa: não existe "agenda" sem endereço. */
export type PassoDoFluxo =
  | { tipo: "perfil_incompleto" }
  | { tipo: "endereco"; inicial: EventoDoFormulario | null; erro: string | null }
  | { tipo: "regiao_indisponivel"; evento: EventoDoFormulario }
  | { tipo: "agenda"; evento: EventoDoFormulario; aviso: string | null }
  | { tipo: "pagamento"; evento: EventoDoFormulario; contratacaoId: string };

const TITULOS: Record<PassoDoFluxo["tipo"], string> = {
  perfil_incompleto: "Complete seu perfil",
  endereco: "Endereço do evento",
  regiao_indisponivel: "Endereço do evento",
  agenda: "Data e horário",
  pagamento: "Pagamento",
};

/**
 * Dono do fluxo de contratação (Spec §15.1): carga inicial, perfil, endereço, região, agenda e a passagem para o
 * pagamento, que tem estado próprio (pagamento.tsx). Nenhuma regra de negócio aqui: o backend repete todas as
 * checagens na reserva e no pagamento.
 */
export function FluxoContratacao({ slug, chavePublica, simulado }: { slug: string; chavePublica: string | null; simulado: boolean }) {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });
  const [passo, setPasso] = useState<PassoDoFluxo>({ tipo: "endereco", inicial: null, erro: null });
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      chamarApi<unknown>("/api/perfil", { signal: controller.signal, cache: "no-store" }),
      chamarApi<unknown>(`/api/artistas/${encodeURIComponent(slug)}/contratacao`, { signal: controller.signal, cache: "no-store" }),
    ]).then(([perfil, condicoes]) => {
      if (controller.signal.aborted) return;
      if (!condicoes.ok) {
        setCarga({ tipo: "erro", mensagem: condicoes.status === 404 ? "Este artista não está disponível para contratação no momento." : condicoes.erro });
        return;
      }
      if (!perfil.ok) return setCarga({ tipo: "erro", mensagem: perfil.erro });
      const lidas = condicoesPublicasSchema.safeParse(condicoes.dados);
      const lido = perfilParaContratarSchema.safeParse(perfil.dados);
      if (!lidas.success || !lido.success) return setCarga({ tipo: "erro", mensagem: "Não foi possível carregar a contratação. Tente novamente." });
      setCarga({ tipo: "pronta", condicoes: lidas.data });
      setPasso(perfilCompleto(lido.data) ? { tipo: "endereco", inicial: null, erro: null } : { tipo: "perfil_incompleto" });
    });
    return () => controller.abort();
  }, [slug]);

  // Cada troca de passo leva o foco ao título dele: leitor de tela e teclado seguem o fluxo.
  useEffect(() => {
    if (carga.tipo === "pronta") titulo.current?.focus();
  }, [carga.tipo, passo.tipo]);

  if (carga.tipo !== "pronta") return (
    <main id="painel-conteudo">
      <h1>Contratar</h1>
      {carga.tipo === "erro" ? <p role="alert">{carga.mensagem}</p> : <p role="status">Carregando…</p>}
    </main>
  );

  const { condicoes } = carga;
  function confirmarEndereco(evento: EventoDoFormulario) {
    setPasso(regiaoAtendida(evento.uf, condicoes.ufsNaoAtendidas)
      ? { tipo: "agenda", evento, aviso: null }
      : { tipo: "regiao_indisponivel", evento });
  }

  return (
    <main id="painel-conteudo">
      <h1>Contratar {condicoes.artista.nome}</h1>
      <p>Cachê: {formatarReais(condicoes.cacheCentavos)}. Duração do show: {condicoes.duracaoHoras} h.</p>
      <h2 ref={titulo} tabIndex={-1}>{TITULOS[passo.tipo]}</h2>

      {passo.tipo === "perfil_incompleto" && (
        <p>
          Para contratar, informe seu CPF ou CNPJ e seu telefone no perfil.{" "}
          <a href={comVoltar("/perfil", `/contratar/${slug}`)}>Completar perfil</a>
        </p>
      )}

      {passo.tipo === "endereco" && <EnderecoEvento inicial={passo.inicial} erro={passo.erro} onConfirmar={confirmarEndereco} />}

      {passo.tipo === "regiao_indisponivel" && (
        <>
          <p role="alert"><strong>{MENSAGEM_REGIAO}</strong></p>
          <p>
            <button type="button" onClick={() => setPasso({ tipo: "endereco", inicial: passo.evento, erro: null })}>Alterar endereço</button>
          </p>
        </>
      )}
    </main>
  );
}
```

Crie `frontend/components/contratacao/endereco-evento.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { chamarApi } from "../../lib/api";
import { cepSoDigitos, enderecoDoCepSchema, type EventoDoFormulario } from "../../lib/contratacao";
import { rotuloUf, UFS } from "../../lib/prospeccao";

/**
 * Estado da consulta de CEP. "encontrado": cidade e UF vêm do CEP e ficam só leitura (o backend confere de novo
 * na reserva); "manual": consulta indisponível, tudo editável e a UF num <select> (Spec §9.2, 5).
 */
type Consulta =
  | { tipo: "aguardando" }
  | { tipo: "consultando" }
  | { tipo: "encontrado" }
  | { tipo: "manual" }
  | { tipo: "erro"; mensagem: string };

const VAZIO: EventoDoFormulario = { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", observacoes: "" };

export function EnderecoEvento({ inicial, erro, onConfirmar }: {
  inicial: EventoDoFormulario | null;
  /** Recusa do backend que trouxe o contratante de volta (ex.: endereço inconsistente). */
  erro: string | null;
  onConfirmar: (evento: EventoDoFormulario) => void;
}) {
  const [campos, setCampos] = useState<EventoDoFormulario>(inicial ?? VAZIO);
  const [consulta, setConsulta] = useState<Consulta>(inicial ? { tipo: "encontrado" } : { tipo: "aguardando" });
  const consultaAtual = useRef<AbortController | null>(null);
  const campoCep = useRef<HTMLInputElement>(null);

  useEffect(() => () => consultaAtual.current?.abort(), []);

  const alterar = (campo: keyof EventoDoFormulario, valor: string) => setCampos((atuais) => ({ ...atuais, [campo]: valor }));

  async function buscarCep(digitos: string) {
    consultaAtual.current?.abort(); // uma consulta por vez: vale a do último CEP digitado
    const controller = new AbortController();
    consultaAtual.current = controller;
    setConsulta({ tipo: "consultando" });
    const resposta = await chamarApi<unknown>(`/api/enderecos/cep/${digitos}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    const lido = resposta.ok ? enderecoDoCepSchema.safeParse(resposta.dados) : null;
    if (lido?.success) {
      const { logradouro, bairro, cidade, uf } = lido.data;
      setCampos((atuais) => ({ ...atuais, logradouro, bairro, cidade, uf }));
      setConsulta({ tipo: "encontrado" });
      return;
    }
    // 503 (os dois provedores falharam) ou resposta inesperada: libera o preenchimento manual.
    if (resposta.ok || resposta.status === 503) return setConsulta({ tipo: "manual" });
    setConsulta({ tipo: "erro", mensagem: resposta.erro });
    campoCep.current?.focus();
  }

  function alterarCep(texto: string) {
    const anterior = cepSoDigitos(campos.cep);
    alterar("cep", texto);
    const digitos = cepSoDigitos(texto);
    if (digitos.length === 8 && digitos !== anterior) void buscarCep(digitos);
    if (digitos.length !== 8) {
      consultaAtual.current?.abort();
      setConsulta({ tipo: "aguardando" });
    }
  }

  function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const digitos = cepSoDigitos(campos.cep);
    const pronto = consulta.tipo === "encontrado" || consulta.tipo === "manual";
    if (digitos.length !== 8 || !pronto) {
      setConsulta({ tipo: "erro", mensagem: digitos.length !== 8 ? "Informe os 8 dígitos do CEP." : "Busque o CEP antes de continuar." });
      campoCep.current?.focus();
      return;
    }
    onConfirmar({ ...campos, cep: digitos });
  }

  const manual = consulta.tipo === "manual";
  const descricaoDoCep = [erro ? "endereco-erro" : "", consulta.tipo === "erro" ? "cep-erro" : ""].filter(Boolean).join(" ") || undefined;

  return (
    <form onSubmit={confirmar}>
      {erro && <p id="endereco-erro" role="alert">{erro}</p>}
      <p>
        <label>
          CEP{" "}
          <input
            ref={campoCep} name="cep" inputMode="numeric" autoComplete="postal-code" maxLength={9} required
            value={campos.cep} onChange={(e) => alterarCep(e.currentTarget.value)}
            aria-invalid={consulta.tipo === "erro" || erro !== null} aria-describedby={descricaoDoCep}
          />
        </label>{" "}
        <button type="button" disabled={consulta.tipo === "consultando"} onClick={() => {
          const digitos = cepSoDigitos(campos.cep);
          if (digitos.length === 8) void buscarCep(digitos);
          else setConsulta({ tipo: "erro", mensagem: "Informe os 8 dígitos do CEP." });
        }}>Buscar CEP</button>
      </p>
      {consulta.tipo === "erro" && <p id="cep-erro" role="alert">{consulta.mensagem}</p>}
      <p role="status">
        {consulta.tipo === "consultando" ? "Buscando o CEP…" : manual ? "Não foi possível consultar o CEP agora. Preencha o endereço." : ""}
      </p>

      <p><label>Logradouro <input name="logradouro" autoComplete="address-line1" maxLength={120} required value={campos.logradouro} onChange={(e) => alterar("logradouro", e.currentTarget.value)} /></label></p>
      <p><label>Número <input name="numero" maxLength={20} required value={campos.numero} onChange={(e) => alterar("numero", e.currentTarget.value)} /></label></p>
      <p><label>Complemento (opcional) <input name="complemento" autoComplete="address-line2" maxLength={80} value={campos.complemento} onChange={(e) => alterar("complemento", e.currentTarget.value)} /></label></p>
      <p><label>Bairro <input name="bairro" maxLength={80} required value={campos.bairro} onChange={(e) => alterar("bairro", e.currentTarget.value)} /></label></p>
      <p><label>Cidade <input name="cidade" autoComplete="address-level2" maxLength={80} required readOnly={!manual} value={campos.cidade} onChange={(e) => alterar("cidade", e.currentTarget.value)} /></label></p>
      <p>
        <label>
          Estado (UF){" "}
          {manual ? (
            <select name="uf" required value={campos.uf} onChange={(e) => alterar("uf", e.currentTarget.value)}>
              <option value="">Selecione</option>
              {UFS.map((uf) => <option key={uf} value={uf}>{rotuloUf(uf)}</option>)}
            </select>
          ) : (
            <input name="uf" readOnly required value={campos.uf} />
          )}
        </label>
      </p>
      <p><label>Observações para o artista (opcional) <textarea name="observacoes" maxLength={1000} value={campos.observacoes} onChange={(e) => alterar("observacoes", e.currentTarget.value)} /></label></p>
      <button type="submit" disabled={consulta.tipo === "consultando"}>Continuar</button>
    </form>
  );
}
```

- [x] **Step 3: Run tests and typecheck**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 4: Checagem manual (stack simulada da Task 57, ou backend com `MP_AMBIENTE` configurado)**

1. Contratante sem telefone → "Complete seu perfil" → "Completar perfil" → salvar telefone e CPF → volta a `/contratar/<slug>` (critério 3).
2. CEP `01001-000` → logradouro, bairro, cidade e UF preenchidos; cidade e UF só leitura (critério 4).
3. CEP sem resposta dos provedores (no simulado: qualquer CEP fora da tabela, ex. `12345678`) → "Preencha o endereço", cidade editável e UF em `<select>` (critério 4).
4. CEP `00000000` → "CEP não encontrado." ligado ao campo, que recebe o foco.
5. UF excluída pelo artista → a mensagem exata, sem agenda; "Alterar endereço" volta com os campos preenchidos (critério 5).

---

### Task 53: Agenda do fluxo e reserva (`escolha-horario.tsx`)

**Files:**
- Modify: `frontend/lib/agenda.ts`, `frontend/test/agenda.test.mjs`, `frontend/components/contratacao/fluxo-contratacao.tsx`
- Create: `frontend/components/contratacao/escolha-horario.tsx`

A agenda vem de `GET /api/artistas/<slug>/contratacao/<mes>`: por dia, só os inícios que o backend permite (critério 6).
- **Mês:** a navegação usa os limites da resposta. Mês fora do período (relógio do aparelho errado) é corrigido por `mesDentroDosLimites`, a mesma regra da agenda do artista.
- **Dias:** sem início aparecem como "indisponível". Inícios de 00h a 04h citam a madrugada do dia seguinte, com `rotuloDoInicio` em `lib/agenda.ts` junto da regra igual de `rotuloDoBloco`.
- **"Reservar horário"** → `POST /api/contratacoes`, com a chave de idempotência da escolha.
- **Recusas**, por `destinoDaFalhaDeReserva`:
  - `perfil_incompleto` → perfil;
  - `regiao_nao_atendida` → mensagem da região;
  - `endereco_inconsistente` → endereço, com o erro ligado ao CEP;
  - `horario_indisponivel` e `antecedencia` → mensagem e lista recarregada;
  - `limite_de_reservas` e demais → mensagem.

- [x] **Step 1: Write the failing test**

No `frontend/test/agenda.test.mjs`, troque as duas linhas de nomes do import de `../lib/agenda.ts` (como ficaram na Task 50) por:

```js
  agendaDoArtistaSchema, BLOCOS, dataBr, diaDoArtistaSchema, formatarData, mesAnterior, mesAtual, mesDentroDosLimites, nomeDoMes, proximoMes, rotuloDoBloco,
  rotuloDoInicio, situacaoDoBloco, somarDias, textoDoDiaDoArtista, textoDoStatus,
```

e acrescente ao fim:

```js

test("rotuloDoInicio: horas 00–04 citam a madrugada do dia seguinte", () => {
  assert.equal(rotuloDoInicio("20:00", "2027-03-10"), "20:00");
  assert.equal(rotuloDoInicio("01:00", "2027-03-10"), `01:00 (madrugada de ${formatarData("2027-03-11")})`);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/agenda.test.mjs`
Expected: FAIL (`rotuloDoInicio` não exportado).

- [x] **Step 3: Implement**

Acrescente ao fim de `frontend/lib/agenda.ts`:

```ts

/** "20:00" → "20:00"; "01:00" → "01:00 (madrugada de qui., 11/03/2027)": início de show na data da agenda (Spec §8.1). */
export function rotuloDoInicio(inicio: string, dataDaAgenda: string): string {
  return Number(inicio.slice(0, 2)) < 5 ? `${inicio} (madrugada de ${formatarData(somarDias(dataDaAgenda, 1))})` : inicio;
}
```

Crie `frontend/components/contratacao/escolha-horario.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatarData, mesAnterior, mesAtual, mesDentroDosLimites, nomeDoMes, proximoMes, rotuloDoInicio } from "../../lib/agenda";
import { chamarApi, jsonInit } from "../../lib/api";
import {
  codigoDoErro, destinoDaFalhaDeReserva, horariosDoMesSchema, reservaCriadaSchema,
  type EventoDoFormulario, type HorariosDoMes,
} from "../../lib/contratacao";

type Resultado = { chave: string; horarios: HorariosDoMes } | { chave: string; erro: string };
type Envio = { tipo: "parado" } | { tipo: "enviando" } | { tipo: "erro"; mensagem: string };
export type FalhaQueSaiDaAgenda = "perfil" | "regiao" | "endereco";

/**
 * Mês, dias e horários de início vindos do backend (Spec §8.1, §15.1) e a reserva (POST /api/contratacoes).
 * Os rádios não são controlados: escolher um horário não re-renderiza a lista (até 23 inícios por dia).
 */
export function EscolhaHorario({ slug, evento, duracaoHoras, aviso, onReservado, onFalha, onAlterarEndereco }: {
  slug: string;
  evento: EventoDoFormulario;
  duracaoHoras: number;
  /** Mensagem de quem trouxe o contratante de volta (ex.: horário perdido na hora de pagar). */
  aviso: string | null;
  onReservado: (contratacaoId: string) => void;
  onFalha: (destino: FalhaQueSaiDaAgenda, mensagem: string) => void;
  onAlterarEndereco: () => void;
}) {
  const [mes, setMes] = useState(mesAtual);
  const [versao, setVersao] = useState(0); // recarrega o mesmo mês depois de um horário perdido
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [envio, setEnvio] = useState<Envio>({ tipo: "parado" });
  // Mesma escolha (endereço, data e início) = mesma chave: repetir depois de falha de rede devolve a mesma reserva.
  const chaves = useRef(new Map<string, string>());
  const chave = `${mes}#${versao}`;

  useEffect(() => {
    const controller = new AbortController();
    const desta = `${mes}#${versao}`;
    void chamarApi<unknown>(`/api/artistas/${encodeURIComponent(slug)}/contratacao/${mes}`, { signal: controller.signal, cache: "no-store" })
      .then((resposta) => {
        if (controller.signal.aborted) return;
        if (!resposta.ok) {
          const valido = mesDentroDosLimites(mes, resposta.dados); // relógio do aparelho fora do período da agenda
          if (valido) return setMes(valido);
          return setResultado({ chave: desta, erro: resposta.erro });
        }
        const lido = horariosDoMesSchema.safeParse(resposta.dados);
        setResultado(lido.success ? { chave: desta, horarios: lido.data } : { chave: desta, erro: "Não foi possível carregar os horários. Tente novamente." });
      });
    return () => controller.abort();
  }, [slug, mes, versao]);

  const atual = resultado?.chave === chave ? resultado : null;
  const horarios = atual && "horarios" in atual ? atual.horarios : null;

  async function reservar(evento_: FormEvent<HTMLFormElement>) {
    evento_.preventDefault();
    if (envio.tipo === "enviando") return;
    const escolhido = new FormData(evento_.currentTarget).get("horario");
    if (typeof escolhido !== "string") return setEnvio({ tipo: "erro", mensagem: "Escolha um horário." });
    const [data = "", inicio = ""] = escolhido.split("T");
    const pedido = { slug, data, inicio, evento };
    const assinatura = JSON.stringify(pedido);
    const chaveIdempotencia = chaves.current.get(assinatura) ?? crypto.randomUUID();
    chaves.current.set(assinatura, chaveIdempotencia);

    setEnvio({ tipo: "enviando" });
    const resposta = await chamarApi<unknown>("/api/contratacoes", jsonInit("POST", { ...pedido, chaveIdempotencia }));
    if (resposta.ok) {
      const lida = reservaCriadaSchema.safeParse(resposta.dados);
      if (lida.success) return onReservado(lida.data.id);
      return setEnvio({ tipo: "erro", mensagem: "Não foi possível confirmar a reserva. Tente novamente." });
    }
    const destino = destinoDaFalhaDeReserva(codigoDoErro(resposta.dados));
    if (destino === "perfil" || destino === "regiao" || destino === "endereco") return onFalha(destino, resposta.erro);
    if (destino === "agenda") setVersao((v) => v + 1); // o horário escolhido não serve mais: lista atualizada
    setEnvio({ tipo: "erro", mensagem: resposta.erro });
  }

  return (
    <>
      {aviso && <p role="alert">{aviso}</p>}
      <p>
        <button type="button" onClick={onAlterarEndereco}>Alterar endereço</button>
      </p>
      <h3>{nomeDoMes(mes)}</h3>
      <p>
        <button type="button" disabled={!horarios || mes <= horarios.limites.primeiroMes} onClick={() => setMes(mesAnterior(mes))}>Mês anterior</button>{" "}
        <button type="button" disabled={!horarios || mes >= horarios.limites.ultimoMes} onClick={() => setMes(proximoMes(mes))}>Próximo mês</button>
      </p>
      {!atual && <p role="status">Carregando horários…</p>}
      {atual && "erro" in atual && <p role="alert">{atual.erro}</p>}
      {horarios && (
        <form onSubmit={reservar}>
          <p>Escolha o horário de início. O show dura {duracaoHoras} h.</p>
          {horarios.dias.map((dia) => dia.inicios.length === 0 ? (
            <p key={dia.data}>{formatarData(dia.data)}: indisponível</p>
          ) : (
            <fieldset key={dia.data}>
              <legend>{formatarData(dia.data)}</legend>
              {dia.inicios.map((inicio) => (
                <label key={inicio}>
                  <input type="radio" name="horario" value={`${dia.data}T${inicio}`} required /> {rotuloDoInicio(inicio, dia.data)}{" "}
                </label>
              ))}
            </fieldset>
          ))}
          {envio.tipo === "erro" && <p role="alert">{envio.mensagem}</p>}
          <button type="submit" disabled={envio.tipo === "enviando"}>Reservar horário</button>
        </form>
      )}
    </>
  );
}
```

Em `frontend/components/contratacao/fluxo-contratacao.tsx`:
1. Depois de `import { EnderecoEvento } from "./endereco-evento";`:

```tsx
import { EscolhaHorario } from "./escolha-horario";
```

2. Logo depois do bloco `{passo.tipo === "regiao_indisponivel" && (...)}` (antes de `</main>`):

```tsx

      {passo.tipo === "agenda" && (
        <EscolhaHorario
          slug={slug} evento={passo.evento} duracaoHoras={condicoes.duracaoHoras} aviso={passo.aviso}
          onAlterarEndereco={() => setPasso({ tipo: "endereco", inicial: passo.evento, erro: null })}
          onReservado={(contratacaoId) => setPasso({ tipo: "pagamento", evento: passo.evento, contratacaoId })}
          onFalha={(destino, mensagem) => setPasso(
            destino === "perfil" ? { tipo: "perfil_incompleto" }
              : destino === "regiao" ? { tipo: "regiao_indisponivel", evento: passo.evento }
                : { tipo: "endereco", inicial: passo.evento, erro: mensagem },
          )}
        />
      )}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Checagem manual**

1. Artista com show de 3 h e antecedência de 48 h: nenhum início nas próximas 48 h e nenhum depois das 02:00 (o show precisa caber até as 05:00).
2. Dois navegadores escolhem o mesmo horário e clicam em "Reservar horário": um segue para o pagamento; o outro vê "Este horário acabou de ser reservado por outra pessoa." e a lista sem esse horário.
3. Desconecte a rede, clique em "Reservar horário", reconecte e clique de novo: a aba Rede mostra a mesma `chaveIdempotencia` nos dois POSTs, e só existe uma reserva.

---

### Task 54: Peças do pagamento: scripts do MP, Pix, Card Payment Brick e desafio 3DS

**Files:**
- Create: `frontend/lib/mercadopago.ts`, `frontend/components/contratacao/pix.tsx`, `frontend/components/contratacao/cartao-brick.tsx`, `frontend/components/contratacao/desafio-3ds.tsx`
- Test: `frontend/test/mercadopago.test.mjs`

Primeiro entram as peças sem estado de fluxo. A Task 55 as monta.
- **`lib/mercadopago.ts`:**
  - `carregarScript`: um `<script>` por endereço; depois de uma falha, tenta de novo;
  - `idDoDispositivo`: lê `MP_DEVICE_SESSION_ID`, criado pelo `security.js` (Spec §12);
  - `erroCriticoDoBrick`: os erros `non_critical` o próprio Brick mostra;
  - os tipos mínimos do SDK, sem dependência nova (Spec "Tech Stack").
- **`cartao-brick.tsx`:**
  - Brick de crédito à vista, com valor só de exibição;
  - `onSubmit` → `dadosDoCartao` → `onDados`, cuja promessa segura o botão do Brick;
  - `unmount()` ao desmontar;
  - no simulador, um formulário com os tokens `sim-*` do backend (`mercadopago/simulador.ts`).
- **`desafio-3ds.tsx`:**
  - envia o `creq` uma vez para o `iframe`;
  - o aviso `COMPLETE` só pede consulta, por isso a origem da mensagem não importa;
  - destino fora de `https` não é aberto.
- **`pix.tsx`:**
  - QR em `<img alt>`, copia-e-cola em `<input readonly>` e "Copiar";
  - se a área de transferência for negada, o código fica selecionado para Ctrl+C;
  - vencimento no horário de São Paulo.

- [x] **Step 1: Write the failing test**

Crie `frontend/test/mercadopago.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import { carregarScript, erroCriticoDoBrick, idDoDispositivo } from "../lib/mercadopago.ts";

/** document falso: registra os <script> criados e deixa o teste disparar load/error. */
function documentoFalso() {
  const criados = [];
  globalThis.document = {
    createElement() {
      const ouvintes = {};
      const script = {
        atributos: {}, removido: false,
        setAttribute(nome, valor) { this.atributos[nome] = valor; },
        addEventListener(evento, ouvinte) { ouvintes[evento] = ouvinte; },
        remove() { this.removido = true; },
        disparar(evento) { ouvintes[evento](); },
      };
      criados.push(script);
      return script;
    },
    head: { append() {} },
  };
  return criados;
}

test("carregarScript: um <script> por endereço, com atributos, e nova tentativa depois de falha", async (t) => {
  t.after(() => { delete globalThis.document; });
  const criados = documentoFalso();
  const a = carregarScript("https://exemplo.test/a.js", { view: "checkout" });
  assert.equal(carregarScript("https://exemplo.test/a.js"), a, "mesma promessa");
  assert.equal(criados.length, 1);
  assert.equal(criados[0].src, "https://exemplo.test/a.js");
  assert.equal(criados[0].async, true);
  assert.equal(criados[0].atributos.view, "checkout");
  criados[0].disparar("load");
  await a;

  const b = carregarScript("https://exemplo.test/b.js");
  criados[1].disparar("error");
  await assert.rejects(b);
  assert.equal(criados[1].removido, true);
  const c = carregarScript("https://exemplo.test/b.js");
  assert.equal(criados.length, 3, "depois da falha, cria outro <script>");
  criados[2].disparar("load");
  await c;
});

test("idDoDispositivo: só texto não vazio, limitado a 200 caracteres", () => {
  assert.equal(idDoDispositivo({ MP_DEVICE_SESSION_ID: " abc " }), "abc");
  assert.equal(idDoDispositivo({ MP_DEVICE_SESSION_ID: "x".repeat(300) })?.length, 200);
  assert.equal(idDoDispositivo({ MP_DEVICE_SESSION_ID: "" }), null);
  assert.equal(idDoDispositivo({ MP_DEVICE_SESSION_ID: 42 }), null);
  assert.equal(idDoDispositivo({}), null);
});

test("erroCriticoDoBrick: só non_critical é ignorado", () => {
  assert.equal(erroCriticoDoBrick({ type: "non_critical", cause: "missing_payment_information" }), false);
  assert.equal(erroCriticoDoBrick({ type: "critical", cause: "fields_setup_failed" }), true);
  assert.equal(erroCriticoDoBrick(new Error("x")), true);
  assert.equal(erroCriticoDoBrick(undefined), true);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/mercadopago.test.mjs`
Expected: FAIL (`Cannot find module '../lib/mercadopago.ts'`).

- [x] **Step 3: Implement**

Crie `frontend/lib/mercadopago.ts`:

```ts
/**
 * Mercado Pago no navegador (Spec §12 e §15.1): scripts externos carregados uma vez, só na página /contratar, e o
 * device id do antifraude. Nenhuma regra de pagamento: o que vale é decidido no backend.
 */
export const SDK_MERCADO_PAGO = "https://sdk.mercadopago.com/js/v2";
export const SCRIPT_DE_SEGURANCA = "https://www.mercadopago.com/v2/security.js";

/** O que o fluxo usa do SDK v2 (Card Payment Brick). */
export interface ControleDoBrick { unmount(): void }
export interface ConfiguracaoDoBrick {
  initialization: { amount: number };
  customization: { paymentMethods: { maxInstallments: number; minInstallments: number; types: { included: string[] } } };
  callbacks: { onReady(): void; onError(erro: unknown): void; onSubmit(dados: unknown): Promise<void> };
}
export interface MercadoPagoNoNavegador {
  bricks(): { create(tipo: "cardPayment", container: string, configuracao: ConfiguracaoDoBrick): Promise<ControleDoBrick> };
}

declare global {
  interface Window {
    MercadoPago?: new (chavePublica: string, opcoes: { locale: string }) => MercadoPagoNoNavegador;
    /** Criado pelo security.js (Spec §12). */
    MP_DEVICE_SESSION_ID?: unknown;
  }
}

const carregados = new Map<string, Promise<void>>();

/** Carrega um script externo uma vez por página. Depois de uma falha, a próxima chamada tenta de novo. */
export function carregarScript(src: string, atributos: Record<string, string> = {}): Promise<void> {
  const existente = carregados.get(src);
  if (existente) return existente;
  const promessa = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    for (const [nome, valor] of Object.entries(atributos)) script.setAttribute(nome, valor);
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => {
      carregados.delete(src);
      script.remove();
      reject(new Error(`Não foi possível carregar ${src}`));
    }, { once: true });
    document.head.append(script);
  });
  carregados.set(src, promessa);
  return promessa;
}

/** Device id do antifraude, se o security.js já o criou. Sem ele o pagamento segue (Spec §12). */
export function idDoDispositivo(janela: { MP_DEVICE_SESSION_ID?: unknown } = window): string | null {
  const id = janela.MP_DEVICE_SESSION_ID;
  return typeof id === "string" && id.trim() ? id.trim().slice(0, 200) : null;
}

/** Erro do Brick que impede o pagamento. Os "non_critical" (ex.: campo incompleto) o próprio Brick mostra. */
export function erroCriticoDoBrick(erro: unknown): boolean {
  return !(typeof erro === "object" && erro !== null && "type" in erro && erro.type === "non_critical");
}
```

Crie `frontend/components/contratacao/pix.tsx`:

```tsx
"use client";

import { useRef, useState } from "react";
import { formatarVencimento, type PixDoPagamento } from "../../lib/contratacao";

/** QR e copia-e-cola do Pix (Spec §15.1). Usado no fluxo e no detalhe da contratação. */
export function PixParaPagar({ pix }: { pix: PixDoPagamento }) {
  const [copia, setCopia] = useState<"parado" | "copiado" | "falhou">("parado");
  const campo = useRef<HTMLInputElement>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(pix.qrCode);
      setCopia("copiado");
    } catch {
      // Sem permissão de área de transferência: deixa o código selecionado para Ctrl+C.
      campo.current?.select();
      setCopia("falhou");
    }
  }

  const vencimento = formatarVencimento(pix.expiraEm);
  return (
    <>
      <p><img alt="QR code do Pix" src={`data:image/png;base64,${pix.qrCodeBase64}`} width={240} height={240} /></p>
      <p>
        <label>Pix copia e cola <input ref={campo} readOnly value={pix.qrCode} /></label>{" "}
        <button type="button" onClick={copiar}>Copiar</button>
      </p>
      <p role="status">{copia === "copiado" ? "Código copiado." : copia === "falhou" ? "Não foi possível copiar. O código está selecionado: copie com Ctrl+C." : ""}</p>
      {vencimento && <p>Pague até {vencimento}.</p>}
    </>
  );
}
```

Crie `frontend/components/contratacao/cartao-brick.tsx`:

```tsx
"use client";

import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { dadosDoCartao, reaisDoBrick } from "../../lib/contratacao";
import { carregarScript, erroCriticoDoBrick, SDK_MERCADO_PAGO, type ControleDoBrick } from "../../lib/mercadopago";

export type DadosDoCartao = NonNullable<ReturnType<typeof dadosDoCartao>>;

const CONTAINER = "cartao-brick";
const FALHA = "Não foi possível carregar o pagamento com cartão. Tente de novo ou pague com Pix.";
/** Resultados do simulador do backend (mercadopago/simulador.ts, TOKENS_SIMULADOS). */
const TOKENS_DE_TESTE = [
  ["sim-aprovar", "Aprovado"], ["sim-recusar", "Recusado"], ["sim-3ds", "Com desafio 3DS"], ["sim-analise", "Em análise"],
] as const;

// Um Brick por vez: a criação espera a desmontagem anterior (o StrictMode monta duas vezes em desenvolvimento).
let fila: Promise<void> = Promise.resolve();

type Situacao = { tipo: "carregando" } | { tipo: "pronto" } | { tipo: "falhou"; mensagem: string };

/**
 * Card Payment Brick (Spec §9.3, 12, e §15.1): o SDK só é carregado aqui, o Brick é desmontado (unmount) ao sair
 * do passo, e o token vai ao backend por `onDados`. Com o simulador, um formulário de teste escolhe o resultado.
 */
export function CartaoBrick({ chavePublica, simulado, valorCentavos, desabilitado, onDados }: {
  chavePublica: string | null;
  simulado: boolean;
  valorCentavos: number;
  desabilitado: boolean;
  onDados: (dados: DadosDoCartao) => Promise<void>;
}) {
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "carregando" });
  const enviar = useEffectEvent(async (dados: unknown) => {
    const cartao = dadosDoCartao(dados);
    if (!cartao) return setSituacao({ tipo: "falhou", mensagem: "Não foi possível ler os dados do cartão. Tente de novo." });
    await onDados(cartao);
  });

  useEffect(() => {
    if (simulado || !chavePublica) return;
    let ativo = true;
    let controle: ControleDoBrick | null = null;
    fila = fila.then(async () => {
      if (!ativo) return;
      try {
        await carregarScript(SDK_MERCADO_PAGO);
        if (!ativo || !window.MercadoPago) return;
        const mp = new window.MercadoPago(chavePublica, { locale: "pt-BR" });
        controle = await mp.bricks().create("cardPayment", CONTAINER, {
          initialization: { amount: reaisDoBrick(valorCentavos) },
          // Crédito à vista (Spec §9.3; §19, item 12): uma parcela só. O backend também força installments: 1.
          customization: { paymentMethods: { maxInstallments: 1, minInstallments: 1, types: { included: ["credit_card"] } } },
          callbacks: {
            onReady: () => { if (ativo) setSituacao({ tipo: "pronto" }); },
            onError: (erro) => { if (ativo && erroCriticoDoBrick(erro)) setSituacao({ tipo: "falhou", mensagem: FALHA }); },
            onSubmit: (dados) => enviar(dados),
          },
        });
        if (!ativo) {
          controle.unmount();
          controle = null;
        }
      } catch {
        if (ativo) setSituacao({ tipo: "falhou", mensagem: FALHA });
      }
    });
    return () => {
      ativo = false;
      fila = fila.then(() => {
        controle?.unmount();
        controle = null;
      });
    };
  }, [simulado, chavePublica, valorCentavos]);

  async function pagarComCartaoDeTeste(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const token = new FormData(evento.currentTarget).get("token");
    if (typeof token === "string") await onDados({ token, paymentMethodId: "visa", issuerId: null });
  }

  if (simulado) return (
    <form onSubmit={pagarComCartaoDeTeste}>
      <p>Ambiente simulado: nenhum cartão real é usado.</p>
      <p>
        <label>
          Resultado do cartão de teste{" "}
          <select name="token" defaultValue="sim-aprovar">
            {TOKENS_DE_TESTE.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
          </select>
        </label>
      </p>
      <button type="submit" disabled={desabilitado}>Pagar com o cartão de teste</button>
    </form>
  );
  if (!chavePublica) return <p role="alert">O pagamento com cartão está indisponível no momento. Pague com Pix.</p>;
  return (
    <>
      {situacao.tipo === "carregando" && <p role="status">Carregando o formulário do cartão…</p>}
      {situacao.tipo === "falhou" && <p role="alert">{situacao.mensagem}</p>}
      <div id={CONTAINER} />
    </>
  );
}
```

Crie `frontend/components/contratacao/desafio-3ds.tsx`:

```tsx
"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { fimDoDesafio, urlDoDesafioPermitida, type Desafio3ds } from "../../lib/contratacao";

const ALVO = "desafio-3ds";

/**
 * Desafio 3DS (Spec §10.2 e §15.1): formulário POST com o `creq`, aberto num iframe. A mensagem de fim só pede
 * uma consulta ao backend (por isso não importa de onde ela vem); o resultado do iframe nunca é tomado como final.
 * Quem usa deve passar `key={desafio.creq}`: um desafio novo monta e envia o formulário de novo.
 */
export function DesafioDoCartao({ desafio, simulado, onConcluido }: { desafio: Desafio3ds; simulado: boolean; onConcluido: () => void }) {
  const formulario = useRef<HTMLFormElement>(null);
  const enviado = useRef(false); // o StrictMode roda o Effect duas vezes em desenvolvimento: o creq vai uma vez só
  const permitido = urlDoDesafioPermitida(desafio.url, simulado);
  const concluir = useEffectEvent(() => onConcluido());

  useEffect(() => {
    if (!permitido || enviado.current) return;
    enviado.current = true;
    formulario.current?.submit();
  }, [permitido]);

  useEffect(() => {
    const aoReceber = (evento: MessageEvent) => {
      if (fimDoDesafio(evento.data)) concluir();
    };
    window.addEventListener("message", aoReceber);
    return () => window.removeEventListener("message", aoReceber);
  }, []);

  if (!permitido) return <p role="alert">Não foi possível abrir a autenticação do cartão. Aguarde: o resultado aparecerá aqui ou em Contratações.</p>;
  return (
    <>
      <p>Conclua a autenticação do seu banco abaixo. O resultado aparece nesta página.</p>
      {/* Tamanho do exemplo do MP; o visual fica com o parceiro. */}
      <iframe name={ALVO} title="Autenticação do cartão" width={500} height={600} />
      <form ref={formulario} method="post" action={desafio.url} target={ALVO} hidden>
        <input type="hidden" name="creq" value={desafio.creq} />
      </form>
    </>
  );
}
```

- [x] **Step 4: Run tests to verify they pass**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS. Se o `@types/react` instalado não exportar `useEffectEvent` (React 19.2 ou mais novo), **pare e informe**: não troque por `useRef` com atribuição no render.

Armadilhas para o Revisor:
- `fila` (módulo) serializa criação e desmontagem do Brick. Sem ela, o StrictMode cria dois Bricks no mesmo container em desenvolvimento.
- `enviado` (ref) impede o segundo POST do `creq` no StrictMode. O React 19 preserva refs na montagem dupla.
- Nada de `as` nos dados do SDK: `dadosDoCartao` valida com Zod.

---

### Task 55: Pagamento: resumo, forma e método, Pix, cartão, 3DS, consulta periódica e saída do fluxo

**Files:**
- Create: `frontend/components/contratacao/pagamento.tsx`
- Modify: `frontend/components/contratacao/fluxo-contratacao.tsx`

O caminho do "Pagar":
1. `continuar` lê a forma e o método. Pix vai direto; cartão abre o passo `cartao` com o Brick.
2. `pagar` → `POST /api/contratacoes/<id>/pagamento` com `deviceId`.
3. A resposta passa por `passoDoPagamento`.

Os erros:
- `horario_indisponivel` → volta à agenda com a mensagem do backend;
- `perfil_incompleto` → perfil;
- rede, 5xx ou `estado_invalido` → relê a contratação (resultado incerto);
- 400 e 429 → aviso na escolha.

A consulta periódica, o `pagehide`/`pageshow` e a carga do `security.js` seguem as regras da etapa. Na recusa do cartão, a escolha volta com a mensagem do `status_detail` em `<strong>`, e a nova tentativa pode ser outro cartão ou Pix no mesmo horário (critério 10).

- [x] **Step 1: Confirme as regras já cobertas**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao-fluxo.test.mjs test/mercadopago.test.mjs`
Expected: PASS (`passoDoPagamento`, `consultaPeriodica`, `valorDaParcela`, `codigoDoErro`, `idDoDispositivo`).

- [x] **Step 2: Implement**

Crie `frontend/components/contratacao/pagamento.tsx`:

```tsx
"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { formatarData, rotuloDoInicio } from "../../lib/agenda";
import { chamarApi, jsonInit } from "../../lib/api";
import {
  codigoDoErro, consultaPeriodica, contratacaoDoContratanteSchema, formatarReais, linhaDoEndereco, passoDoPagamento,
  valorDaParcela, visaoDoPagamentoSchema,
  type CondicoesPublicas, type ContratacaoDoContratante, type Forma, type PassoDoPagamento,
} from "../../lib/contratacao";
import { carregarScript, idDoDispositivo, SCRIPT_DE_SEGURANCA } from "../../lib/mercadopago";
import { CartaoBrick, type DadosDoCartao } from "./cartao-brick";
import { DesafioDoCartao } from "./desafio-3ds";
import { PixParaPagar } from "./pix";

const INTERVALO_MS = 5_000;

/** Os passos derivados do backend mais os locais: carga, erro e o formulário do cartão (ainda sem cobrança). */
type Passo = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "cartao"; forma: Forma } | PassoDoPagamento;
type CorpoDoPagamento = { forma: Forma; metodo: "pix" } | ({ forma: Forma; metodo: "cartao" } & DadosDoCartao);

const TITULOS: Record<Passo["tipo"], string> = {
  carregando: "Pagamento",
  erro: "Pagamento",
  escolha: "Resumo e forma de pagamento",
  cartao: "Cartão de crédito à vista",
  processando: "Processando o pagamento",
  pix: "Pague com Pix",
  desafio3ds: "Autenticação do cartão",
  analise: "Pagamento em análise",
  confirmado: "Contratação confirmada",
  devolucao: "Pagamento será devolvido",
  encerrado: "Pagamento não concluído",
};
const ANDAMENTO: Partial<Record<Passo["tipo"], string>> = {
  carregando: "Carregando…",
  processando: "Processando o pagamento…",
  pix: "Aguardando o pagamento do Pix…",
  desafio3ds: "Aguardando a autenticação do cartão…",
};

async function lerContratacao(id: string, signal?: AbortSignal): Promise<ContratacaoDoContratante | string> {
  const resposta = await chamarApi<unknown>(`/api/contratacoes/${id}`, { signal, cache: "no-store" });
  if (!resposta.ok) return resposta.erro;
  const lida = contratacaoDoContratanteSchema.safeParse(resposta.dados);
  return lida.success ? lida.data : "Não foi possível ler a contratação. Recarregue a página.";
}

/**
 * Pagamento de uma contratação reservada (Spec §9.3, §8.5 e §15.1): resumo, forma e método, Pix, cartão com 3DS,
 * consulta periódica e saída do fluxo. O passo vem sempre do backend (passoDoPagamento); a tela não decide
 * aprovação. Sem contador nem aviso de tempo da reserva.
 */
export function Pagamento({ contratacaoId, condicoes, chavePublica, simulado, onVoltarParaAgenda, onPerfilIncompleto }: {
  contratacaoId: string;
  condicoes: CondicoesPublicas;
  chavePublica: string | null;
  simulado: boolean;
  onVoltarParaAgenda: (aviso: string | null) => void;
  onPerfilIncompleto: () => void;
}) {
  const [passo, setPasso] = useState<Passo>({ tipo: "carregando" });
  const [aviso, setAviso] = useState<string | null>(null); // recusa que não muda o passo (400, 429)
  const [resumo, setResumo] = useState<ContratacaoDoContratante | null>(null);
  const [enviando, setEnviando] = useState(false);
  const emEnvio = useRef(false); // trava síncrona: dois cliques no mesmo quadro não geram dois POSTs
  const consultarAgora = useRef<(() => void) | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const tipo = passo.tipo;

  function irPara(proximo: Passo, mensagem: string | null = null) {
    setPasso(proximo);
    setAviso(mensagem);
  }

  async function sincronizar() {
    const lida = await lerContratacao(contratacaoId);
    if (typeof lida === "string") return irPara({ tipo: "erro", mensagem: lida });
    setResumo(lida);
    irPara(passoDoPagamento(lida.pagamento, lida.podePagar));
  }
  const sincronizarAoVoltar = useEffectEvent(() => void sincronizar());

  useEffect(() => {
    const controller = new AbortController();
    void lerContratacao(contratacaoId, controller.signal).then((lida) => {
      if (controller.signal.aborted) return;
      if (typeof lida === "string") return setPasso({ tipo: "erro", mensagem: lida });
      setResumo(lida);
      setPasso(passoDoPagamento(lida.pagamento, lida.podePagar));
    });
    return () => controller.abort();
  }, [contratacaoId]);

  // Device id do antifraude (Spec §12): só nesta página e fora do simulador. Uma falha não impede o pagamento.
  useEffect(() => {
    if (!simulado) carregarScript(SCRIPT_DE_SEGURANCA, { view: "checkout" }).catch(() => {});
  }, [simulado]);

  useEffect(() => {
    if (tipo !== "carregando") titulo.current?.focus();
  }, [tipo]);

  // Consulta a cada 5 s enquanto o resultado pode mudar logo (Pix, processando, 3DS). Aba oculta não consulta; ao
  // voltar a ela (ex.: depois de pagar o Pix no celular), consulta na hora.
  useEffect(() => {
    if (!consultaPeriodica(tipo)) return;
    const controller = new AbortController();
    let espera: ReturnType<typeof setTimeout> | undefined;
    let emCurso = false;
    const consultar = async () => {
      clearTimeout(espera);
      if (emCurso) return;
      if (!document.hidden) {
        emCurso = true;
        const lida = await lerContratacao(contratacaoId, controller.signal);
        emCurso = false;
        if (controller.signal.aborted) return;
        if (typeof lida !== "string") {
          const proximo = passoDoPagamento(lida.pagamento, lida.podePagar);
          if (proximo.tipo !== tipo) { // o Effect para, ou recomeça com o passo novo
            setResumo(lida);
            setPasso(proximo);
            setAviso(null);
            return;
          }
        }
      }
      espera = setTimeout(consultar, INTERVALO_MS);
    };
    const aoMudarVisibilidade = () => { if (!document.hidden) void consultar(); };
    espera = setTimeout(consultar, INTERVALO_MS);
    consultarAgora.current = () => void consultar();
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => {
      controller.abort();
      clearTimeout(espera);
      consultarAgora.current = null;
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, [tipo, contratacaoId]);

  // Saída do fluxo (Spec §8.5): o beacon só antes de gerar o pagamento (o backend só aceita em "reservada"). Na
  // volta pelo bfcache, a tela reconsulta a contratação.
  const reservado = tipo === "escolha" || tipo === "cartao";
  useEffect(() => {
    const aoSair = () => { if (reservado) navigator.sendBeacon(`/api/contratacoes/${contratacaoId}/abandonar`); };
    const aoVoltar = (evento: PageTransitionEvent) => { if (evento.persisted) sincronizarAoVoltar(); };
    window.addEventListener("pagehide", aoSair);
    window.addEventListener("pageshow", aoVoltar);
    return () => {
      window.removeEventListener("pagehide", aoSair);
      window.removeEventListener("pageshow", aoVoltar);
    };
  }, [reservado, contratacaoId]);

  async function pagar(corpo: CorpoDoPagamento) {
    if (emEnvio.current) return;
    emEnvio.current = true;
    setEnviando(true);
    const resposta = await chamarApi<unknown>(`/api/contratacoes/${contratacaoId}/pagamento`, jsonInit("POST", { ...corpo, deviceId: idDoDispositivo() }));
    emEnvio.current = false;
    setEnviando(false);
    if (resposta.ok) {
      const visao = visaoDoPagamentoSchema.safeParse(resposta.dados);
      return visao.success ? irPara(passoDoPagamento(visao.data)) : sincronizar();
    }
    const codigo = codigoDoErro(resposta.dados);
    if (codigo === "horario_indisponivel") return onVoltarParaAgenda(resposta.erro);
    if (codigo === "perfil_incompleto") return onPerfilIncompleto();
    // Sem resposta, erro do servidor ou estado mudado: o resultado é incerto e a verdade é a contratação no backend.
    if (resposta.status === 0 || resposta.status >= 500 || codigo === "estado_invalido") return sincronizar();
    irPara({ tipo: "escolha", recusa: null }, resposta.erro);
  }

  function continuar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    const forma: Forma = dados.get("forma") === "metade" ? "metade" : "total";
    if (dados.get("metodo") === "cartao") return irPara({ tipo: "cartao", forma });
    void pagar({ forma, metodo: "pix" });
  }

  const { valores } = condicoes;
  return (
    <section aria-labelledby="pagamento-titulo">
      <h3 id="pagamento-titulo" ref={titulo} tabIndex={-1}>{TITULOS[passo.tipo]}</h3>
      {resumo && (
        <dl>
          <dt>Artista</dt><dd>{resumo.artista.nome}</dd>
          <dt>Data</dt><dd>{formatarData(resumo.data)}</dd>
          <dt>Horário</dt><dd>{rotuloDoInicio(resumo.inicio, resumo.data)} às {resumo.fim} ({resumo.duracaoHoras} h)</dd>
          <dt>Endereço</dt><dd>{linhaDoEndereco(resumo.evento)}</dd>
          <dt>Cachê</dt><dd>{formatarReais(resumo.cacheCentavos)}</dd>
        </dl>
      )}
      {aviso && <p role="alert">{aviso}</p>}
      <p role="status">{ANDAMENTO[passo.tipo] ?? ""}</p>

      {passo.tipo === "erro" && <p role="alert">{passo.mensagem}</p>}

      {passo.tipo === "escolha" && (
        <>
          {passo.recusa && <p role="alert"><strong>{passo.recusa}</strong> Tente outro cartão ou pague com Pix.</p>}
          <form onSubmit={continuar}>
            <fieldset>
              <legend>Forma</legend>
              <label><input type="radio" name="forma" value="total" defaultChecked /> Valor total agora: {formatarReais(valores.total)}</label>{" "}
              <label>
                <input type="radio" name="forma" value="metade" /> 50% agora ({formatarReais(valores.metade.agora)}) e 50% depois ({formatarReais(valores.metade.depois)})
              </label>
            </fieldset>
            <fieldset>
              <legend>Método</legend>
              <label><input type="radio" name="metodo" value="pix" defaultChecked /> Pix</label>{" "}
              <label><input type="radio" name="metodo" value="cartao" /> Cartão de crédito à vista</label>
            </fieldset>
            <button type="submit" disabled={enviando}>Pagar</button>
          </form>
        </>
      )}

      {passo.tipo === "cartao" && (
        <>
          <p>Valor desta cobrança: {formatarReais(valorDaParcela(valores, passo.forma))}, à vista.</p>
          <CartaoBrick
            chavePublica={chavePublica} simulado={simulado} valorCentavos={valorDaParcela(valores, passo.forma)} desabilitado={enviando}
            onDados={(dados) => pagar({ forma: passo.forma, metodo: "cartao", ...dados })}
          />
          <p><button type="button" disabled={enviando} onClick={() => irPara({ tipo: "escolha", recusa: null })}>Escolher outra forma de pagamento</button></p>
        </>
      )}

      {passo.tipo === "pix" && <PixParaPagar pix={passo.pix} />}

      {passo.tipo === "desafio3ds" && (
        <DesafioDoCartao key={passo.desafio.creq} desafio={passo.desafio} simulado={simulado} onConcluido={() => consultarAgora.current?.()} />
      )}

      {passo.tipo === "analise" && (
        <p>O Mercado Pago está analisando o pagamento. O horário continua reservado, e o resultado aparecerá em <a href="/contratacoes">Contratações</a>.</p>
      )}
      {passo.tipo === "confirmado" && (
        <p>Pagamento aprovado e show contratado. <a href={`/contratacoes/${contratacaoId}`}>Ver a contratação</a></p>
      )}
      {passo.tipo === "devolucao" && (
        <p>O pagamento foi aprovado, mas o horário não estava mais disponível. O valor será devolvido automaticamente. <a href="/contratacoes">Ver contratações</a></p>
      )}
      {passo.tipo === "encerrado" && (
        <p>
          O pagamento não foi concluído e o horário foi liberado.{" "}
          <button type="button" onClick={() => onVoltarParaAgenda(null)}>Escolher outro horário</button>
        </p>
      )}
    </section>
  );
}
```

Em `frontend/components/contratacao/fluxo-contratacao.tsx`:
1. Depois de `import { EscolhaHorario } from "./escolha-horario";`:

```tsx
import { Pagamento } from "./pagamento";
```

2. Logo depois do bloco `{passo.tipo === "agenda" && (...)}` (antes de `</main>`):

```tsx

      {passo.tipo === "pagamento" && (
        <Pagamento
          key={passo.contratacaoId} contratacaoId={passo.contratacaoId} condicoes={condicoes} chavePublica={chavePublica} simulado={simulado}
          onVoltarParaAgenda={(aviso) => setPasso({ tipo: "agenda", evento: passo.evento, aviso })}
          onPerfilIncompleto={() => setPasso({ tipo: "perfil_incompleto" })}
        />
      )}
```

- [x] **Step 3: Run tests and typecheck**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 4: Checagem manual (stack simulada da Task 57)**

1. Pix: QR, copia-e-cola e "Aguardando o pagamento do Pix…". A aba Rede mostra um GET a cada 5 s; com a aba em segundo plano, nenhum. Na volta à aba, um GET na hora.
2. Duplo clique em "Pagar": um só POST `/pagamento` na aba Rede (critério 11).
3. Cartão de teste "Recusado" → a mensagem do motivo em `role="alert"` e a escolha de novo. "Aprovado" → "Contratação confirmada" e o link para o detalhe.
4. "Com desafio 3DS" → `iframe` "Autenticação do cartão". Aprovar pela rota do simulador → confirmado em até 5 s.
5. Na escolha do pagamento, feche a aba: a aba Rede (com "Preserve log") mostra `POST /api/contratacoes/<id>/abandonar` 204, e `GET /api/contratacoes/<id>` responde `motivo: "abandonada"`.
6. Espere 31 min na escolha e clique em "Pagar": se o horário segue livre, o pagamento é criado (readquire). Se outro contratante o reservou nesse meio-tempo, volta à agenda com a mensagem (critério 8). Em nenhum momento aparece contador ou aviso de tempo.

---

### Task 56: `/contratacoes` e `/contratacoes/<id>`, e o link no menu

**Files:**
- Create: `frontend/app/contratacoes/layout.tsx`, `frontend/app/contratacoes/page.tsx`, `frontend/app/contratacoes/[id]/page.tsx`
- Modify: `frontend/components/painel-shell.tsx`

O backend já filtra por papel (Spec §14.1):
- **Lista:** o contratante vê data, horário, artista e estado legível (`textoDoEstado`). O artista vê só as confirmadas, com contratante e cidade.
- **Detalhe do contratante:** situação e motivo do encerramento, recusa, endereço, valores e, com Pix pendente, o QR de novo (`PixParaPagar`). Assim, quem recarregou a página durante o Pix ainda consegue pagar.
- **Detalhe do artista** (só de contratação confirmada, critério 18): contratante (nome, e-mail e telefone), endereço, observações e valores (2ª metade pendente, quando houver). Também o repasse desta parcela e o estado dele; se aguarda a chave, um link para `/perfil#recebimento`.

O papel da resposta é identificado pela forma, por `"pagamento" in detalhe` (o esquema é uma união validada), sem depender do contexto da sessão.

- [x] **Step 1: Confirme as regras já cobertas**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && node --test test/contratacao-fluxo.test.mjs`
Expected: PASS ("detalhe e lista: a forma depende do papel", "textos legíveis de estado, motivo e repasse").

- [x] **Step 2: Implement**

Crie `frontend/app/contratacoes/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { PainelShell } from "../../components/painel-shell";

// Páginas privadas (contratante e artista): nunca em cache compartilhado.
export const dynamic = "force-dynamic";

export default function ContratacoesLayout({ children }: { children: ReactNode }) {
  return <PainelShell>{children}</PainelShell>;
}
```

Crie `frontend/app/contratacoes/page.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { formatarData } from "../../lib/agenda";
import { chamarApi } from "../../lib/api";
import { listaDeContratacoesSchema, textoDoEstado, type ItemDoArtista, type ItemDoContratante } from "../../lib/contratacao";

type Carga = { tipo: "carregando" } | { tipo: "erro"; mensagem: string } | { tipo: "pronta"; itens: Array<ItemDoContratante | ItemDoArtista> };

/** Lista das próprias contratações (Spec §15.2): o backend já filtra por papel (artista só vê as confirmadas). */
export default function PaginaContratacoes() {
  const [carga, setCarga] = useState<Carga>({ tipo: "carregando" });

  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>("/api/contratacoes", { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      if (!resposta.ok) return setCarga({ tipo: "erro", mensagem: resposta.erro });
      const lida = listaDeContratacoesSchema.safeParse(resposta.dados);
      setCarga(lida.success ? { tipo: "pronta", itens: lida.data.contratacoes } : { tipo: "erro", mensagem: "Não foi possível carregar as contratações." });
    });
    return () => controller.abort();
  }, []);

  return (
    <main id="painel-conteudo">
      <h1>Contratações</h1>
      {carga.tipo === "carregando" && <p role="status">Carregando…</p>}
      {carga.tipo === "erro" && <p role="alert">{carga.mensagem}</p>}
      {carga.tipo === "pronta" && carga.itens.length === 0 && <p>Nenhuma contratação.</p>}
      {carga.tipo === "pronta" && carga.itens.length > 0 && (
        <ul>
          {carga.itens.map((item) => (
            <li key={item.id}>
              <a href={`/contratacoes/${item.id}`}>{formatarData(item.data)}, {item.inicio} às {item.fim}</a>
              {"artista" in item
                ? ` — ${item.artista.nome} — ${textoDoEstado(item)}`
                : ` — ${item.contratante.nome} — ${item.cidade}/${item.uf}`}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
```

Crie `frontend/app/contratacoes/[id]/page.tsx`:

```tsx
"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PixParaPagar } from "../../../components/contratacao/pix";
import { formatarData, rotuloDoInicio } from "../../../lib/agenda";
import { chamarApi } from "../../../lib/api";
import {
  detalheDaContratacaoSchema, formatarReais, formatarTelefone, linhaDoEndereco, textoDaForma, textoDoEstado, textoDoMotivo,
  textoDoRepasse, type ContratacaoDoArtista, type ContratacaoDoContratante,
} from "../../../lib/contratacao";

type Resultado = { id: string; detalhe: ContratacaoDoContratante | ContratacaoDoArtista } | { id: string; erro: string };

/**
 * Detalhe por papel (Spec §14.1, §15.2 e §16): o contratante vê a própria contratação e o pagamento; o artista só
 * recebe contratações confirmadas, com os dados do contratante. Outro usuário recebe 404 do backend.
 */
export default function PaginaDaContratacao() {
  const { id } = useParams<{ id: string }>();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>(`/api/contratacoes/${encodeURIComponent(id)}`, { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      if (!resposta.ok) return setResultado({ id, erro: resposta.status === 404 ? "Contratação não encontrada." : resposta.erro });
      const lido = detalheDaContratacaoSchema.safeParse(resposta.dados);
      setResultado(lido.success ? { id, detalhe: lido.data } : { id, erro: "Não foi possível carregar a contratação." });
    });
    return () => controller.abort();
  }, [id]);

  const atual = resultado?.id === id ? resultado : null;
  return (
    <main id="painel-conteudo">
      <p><a href="/contratacoes">Voltar às contratações</a></p>
      {!atual && <p role="status">Carregando…</p>}
      {atual && "erro" in atual && <><h1>Contratação</h1><p role="alert">{atual.erro}</p></>}
      {atual && "detalhe" in atual && ("pagamento" in atual.detalhe ? <DoContratante c={atual.detalhe} /> : <DoArtista c={atual.detalhe} />)}
    </main>
  );
}

function Evento({ c }: { c: ContratacaoDoContratante | ContratacaoDoArtista }) {
  return (
    <>
      <dt>Data</dt><dd>{formatarData(c.data)}</dd>
      <dt>Horário</dt><dd>{rotuloDoInicio(c.inicio, c.data)} às {c.fim} ({c.duracaoHoras} h)</dd>
      <dt>Endereço</dt><dd>{linhaDoEndereco(c.evento)}</dd>
      <dt>Observações</dt><dd>{c.evento.observacoes ?? "Nenhuma."}</dd>
    </>
  );
}

function DoContratante({ c }: { c: ContratacaoDoContratante }) {
  const { pagamento } = c;
  const estado = textoDoEstado({ estado: pagamento.estado, analise: pagamento.analise === true, devolucao: pagamento.devolucao === true });
  return (
    <>
      <h1>Show de {c.artista.nome}</h1>
      <p>Situação: <strong>{estado}</strong>{c.estado === "encerrada" && c.motivo ? `. ${textoDoMotivo(c.motivo)}` : ""}</p>
      {pagamento.recusa && <p role="alert">{pagamento.recusa.mensagem}</p>}
      <dl>
        <Evento c={c} />
        <dt>Cachê</dt><dd>{formatarReais(c.cacheCentavos)}</dd>
        {c.valores && (
          <>
            <dt>Forma</dt><dd>{textoDaForma(c.valores.forma)}</dd>
            <dt>1ª parcela</dt><dd>{formatarReais(c.valores.parcela1Centavos)}</dd>
            {c.valores.restanteCentavos > 0 && <><dt>Restante</dt><dd>{formatarReais(c.valores.restanteCentavos)}</dd></>}
          </>
        )}
      </dl>
      {pagamento.estado === "aguardando_pagamento" && pagamento.pix && (
        <section aria-labelledby="detalhe-pix">
          <h2 id="detalhe-pix">Pague com Pix</h2>
          <PixParaPagar pix={pagamento.pix} />
        </section>
      )}
    </>
  );
}

function DoArtista({ c }: { c: ContratacaoDoArtista }) {
  const { contratante, valores } = c;
  return (
    <>
      <h1>Show em {formatarData(c.data)}</h1>
      <p>Situação: <strong>Confirmada</strong></p>
      <dl>
        <Evento c={c} />
        <dt>Contratante</dt><dd>{contratante.nome}</dd>
        <dt>E-mail</dt><dd><a href={`mailto:${contratante.email}`}>{contratante.email}</a></dd>
        <dt>Telefone</dt><dd>{contratante.telefone ? formatarTelefone(contratante.telefone) : "Não informado."}</dd>
        <dt>Cachê</dt><dd>{formatarReais(valores.cacheCentavos)}</dd>
        <dt>Forma</dt><dd>{textoDaForma(valores.forma)}</dd>
        <dt>Pago agora</dt><dd>{formatarReais(valores.parcelaPagaCentavos)}</dd>
        {valores.restanteCentavos > 0 && <><dt>2ª metade (pendente)</dt><dd>{formatarReais(valores.restanteCentavos)}</dd></>}
        <dt>Seu repasse desta parcela</dt>
        <dd>
          {formatarReais(valores.repasseCentavos)} — {textoDoRepasse(c.repasse?.estado ?? null)}
          {c.repasse?.estado === "aguardando_chave" && <> (<a href="/perfil#recebimento">cadastrar chave Pix</a>)</>}
        </dd>
      </dl>
    </>
  );
}
```

Em `frontend/components/painel-shell.tsx`:
1. No import do `lucide-react`, acrescente `Handshake` (em ordem: `CalendarDays, Compass, Handshake, House, ...`).
2. Antes da linha do link `/perfil` na lista `links`:

```tsx
    ...(usuario && usuario.papel !== "admin" ? [{ href: "/contratacoes", nome: "Contratações", icone: Handshake }] : []),
```

- [x] **Step 3: Run tests and typecheck**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 4: Checagem manual**

1. O contratante vê suas contratações com "Aguardando pagamento", "Pagamento em análise", "Confirmada" ou "Encerrada". Encerrada pelo abandono mostra "Você saiu antes de pagar.".
2. O artista vê só as confirmadas. No detalhe aparecem e-mail, telefone formatado, endereço e "Seu repasse desta parcela".
3. O id de uma contratação de outro usuário em `/contratacoes/<id>` → "Contratação não encontrada.".

---

### Fechamento da E11

- [x] **Step 1: Suíte, tipos e build**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck && npm run build`
Expected: PASS. Na cópia de validação do Plan (E9 + E10 + E11 aplicadas sobre o repositório atual), 64 testes passaram e o `tsc --noEmit` não deu erro. O `next build` não foi verificado ali.

- [x] **Step 2: Conferência sem CSS**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && grep -rnE "className|style=" components/contratacao app/contratar app/contratacoes`
Expected: nenhuma linha.

- [x] **Step 3: Critérios com parte de tela cobertos nesta etapa** (a verificação de ponta a ponta é a Task 57)

| Critério | Onde |
|---|---|
| 2, 3. Retorno ao fluxo e perfil incompleto | Task 52 (+ E9) |
| 4, 5. CEP, manual e região | Task 52 |
| 6. Só inícios permitidos | Task 53 (a lista vem do backend) |
| 8. Sem contador; "Pagar" readquire | Tasks 51 (`podePagar`) e 55 |
| 9, 10. Pix, cartão, recusa, 3DS e análise | Tasks 54 e 55 |
| 11. Duplo clique | Tasks 53 (chave por escolha) e 55 (trava) |
| 12. 50%/50% | Task 55 (forma) e Task 56 (valores) |
| 18. Dados do contratante só para o artista na confirmada | Task 56 |

---

## Adendo — Valores da forma pelo cachê fotografado e reembolso parcial na lista (E11 e E12)

Achado da revisão da E11 (03/12/2026), decidido pelo Arquiteto; não muda regra de negócio. As formas e o valor do Brick vinham de `GET /artistas/:slug/contratacao`, carregado uma vez no início do fluxo. O backend cobra pelo cachê gravado na reserva (Spec §8.4, §9.1). Se o artista mudar o cachê entre a abertura do fluxo e a reserva, a tela mostra um valor e o MP cobra outro. A tela passa a ler os valores do detalhe da contratação, calculados por `dinheiro.ts` sobre o cachê fotografado. Bloquear o pagamento quando as condições atuais diferem da fotografia foi descartado: tornaria impagável uma reserva válida depois de qualquer mudança de cachê (Spec §6.4).

### Parte A — Valores por forma no detalhe (Tasks 15, 27, 51, 55)

**Backend**
- `src/contratacao/dinheiro.ts`: única montagem dos valores por forma.
  ```ts
  /** Valor da 1ª cobrança em cada forma (condições públicas e contratação reservada). */
  export interface ValoresPorForma { total: number; metade: { agora: number; depois: number } }
  export function valoresPorForma(cacheCentavos: number): ValoresPorForma {
    const metade = dividir(cacheCentavos, 'metade');
    return { total: dividir(cacheCentavos, 'total').parcela1Centavos, metade: { agora: metade.parcela1Centavos, depois: metade.restanteCentavos } };
  }
  ```
- `src/contratacao/servico-condicoes.ts` (`publicas`): `valores: valoresPorForma(cacheCentavos)`. O contrato público continua o mesmo, e os testes existentes (`condicoes-servico.test.ts:66`, `condicoes-http.test.ts:106`) devem passar sem mudança.
- `src/contratacao/tipos.ts`: `CondicoesPublicas.valores: ValoresPorForma`. Em `ContratacaoDoContratante`, acrescentar:
  ```ts
  /** Valores da próxima cobrança por forma, sobre o cachê fotografado. Só em `reservada` (estado em que o POST de pagamento cria cobrança); null nos demais. `valores` continua sendo a fotografia da forma já cobrada. */
  valoresPorForma: ValoresPorForma | null;
  ```
- `src/contratacao/visao.ts` (`paraContratante`): `valoresPorForma: c.estado === 'reservada' ? valoresPorForma(c.cacheCentavos) : null`. Usar o estado do registro, não o visível: a reserva vencida aparece como encerrada/expirada, mas ainda pode ser paga. Ajustar o comentário do arquivo: "nenhuma regra de dinheiro própria; os valores vêm fotografados ou de `dinheiro.ts`".

**Frontend**
- `lib/contratacao.ts`:
  - `const valoresPorFormaSchema = z.object({ total: centavos, metade: z.object({ agora: centavos, depois: centavos }) })` e `export type ValoresPorForma`.
  - Em `contratacaoDoContratanteSchema`: `valoresPorForma: valoresPorFormaSchema.nullable()`.
  - **Remover `valores` de `condicoesPublicasSchema`**, para que nenhuma tela volte a usar valores das condições no pagamento. O Zod descarta o campo, que o backend continua enviando.
  - `valorDaParcela(valores: ValoresPorForma, escolhida: Forma)`.
- `components/contratacao/pagamento.tsx`:
  - Remover a prop `condicoes`.
  - `const formas = resumo?.valoresPorForma ?? null`. Os passos `escolha` e `cartao` usam `formas` nos rótulos, no texto "Valor desta cobrança" e em `valorCentavos` do Brick.
  - Com `formas === null`, mostrar `<p role="alert">Não foi possível obter os valores desta reserva. Recarregue a página.</p>` sem formulário nem Brick. É uma guarda de tipo, não um caminho esperado: a escolha só é alcançada com a contratação `reservada`.
  - O cachê de uma contratação é imutável, então o `resumo` já carregado basta, sem nova consulta.
- `components/contratacao/fluxo-contratacao.tsx`:
  - Não passar mais `condicoes` ao `Pagamento`.
  - Mostrar a linha "Cachê: … Duração do show: …" só quando `passo.tipo !== "pagamento"`. No pagamento, o resumo fotografado é a única fonte, e a tela não mostra dois cachês.

**Testes**
- `test/dinheiro.test.ts` (ou o teste da Task 1): `valoresPorForma(5001)` → `{ total: 5001, metade: { agora: 2501, depois: 2500 } }`, igual às partes de `dividir`.
- `test/contratacao-visao.test.ts`:
  - `paraContratante` em `reservada` com cachê 120_001 → `{ total: 120_001, metade: { agora: 60_001, depois: 60_000 } }`.
  - Reserva vencida (visível como encerrada/expirada) → valores presentes.
  - `aguardando_pagamento`, `confirmada` e `encerrada` → `null`.
- `test/contratacao-http.test.ts` (regressão do achado):
  1. Reservar com cachê 100_000.
  2. `store.definirArtista(ARTISTA, 'Ana Artista', { slug: 'ana-artista', condicoes: { ...cache 120_000 } })`.
  3. `GET /contratacoes/:id` → `cacheCentavos` 100_000 e `valoresPorForma` `{ total: 100_000, metade: { agora: 50_000, depois: 50_000 } }`.
  4. Pagar Pix na forma `metade` → `gateway.corpos[0].transaction_amount === 500`. O valor exibido e o cobrado saem do mesmo cachê, independentemente das condições atuais.
- `frontend/test/contratacao-fluxo.test.mjs`:
  - Trocar o teste "condições públicas, parcela escolhida" para ler `valoresPorForma` de um detalhe parseado.
  - O schema aceita objeto e `null` e recusa valor negativo.
  - `condicoesPublicasSchema` aceita o corpo com `valores` e não o expõe.

### Parte B — Reembolso parcial na lista (Tasks 27 e 56)

**Backend**
- `src/contratacao/tipos.ts`: `ItemDoContratante` ganha `reembolsoParcial: boolean`.
- `src/contratacao/visao.ts` (`itemDoContratante`): `reembolsoParcial: pagamento.reembolsoParcial === true`, da mesma visão que já dá `analise` e `devolucao`.

**Frontend**
- `lib/contratacao.ts`:
  - Em `itemDoContratante`: `reembolsoParcial: z.boolean()`.
  - `textoDoEstado` passa a receber `{ estado; analise: boolean; devolucao: boolean; reembolsoParcial: boolean }`, e a primeira regra é:
    ```ts
    if (item.reembolsoParcial && item.estado !== "confirmada") return "Pagamento em revisão";
    ```
    Contratação confirmada continua "Confirmada" (Adendo — Reembolso parcial). Depois vêm `devolucao` e o `switch` atual.
- `app/contratacoes/[id]/page.tsx`: passar `reembolsoParcial: pagamento.reembolsoParcial === true` a `textoDoEstado`.
- A lista (`app/contratacoes/page.tsx`) não muda: já chama `textoDoEstado(item)`.

**Testes**
- `test/contratacao-visao.test.ts`: item `encerrada/reembolso_parcial` → `reembolsoParcial: true`; confirmada com cobrança aprovada → `false`.
- `test/contratacao-http.test.ts`: no teste "reembolso parcial aparece em detalhes…", conferir também `GET /contratacoes` → item com `estado: 'encerrada'` e `reembolsoParcial: true`.
- `frontend/test/contratacao-fluxo.test.mjs`:
  - `textoDoEstado` com `{ encerrada, reembolsoParcial: true }` → "Pagamento em revisão".
  - `{ confirmada, reembolsoParcial: true }` → "Confirmada".
  - `listaDeContratacoesSchema` recusa item sem `reembolsoParcial`.

### Parte C — E2E (Task 57)

Novo teste em `frontend/tests/contratacao.spec.ts`: "cachê alterado com o fluxo aberto: forma, cartão e confirmação usam o cachê da reserva".
1. Contratante: `goto /contratar/${slug}`, CEP SP, número e "Continuar" até "Data e horário". As condições de R$ 1.000 já estão carregadas.
2. Artista (`como(browser, sessaoArtista)`): `page.request.put("/api/contratacao/condicoes", { headers: { Origin: ORIGEM }, data: { cacheCentavos: 120_000, duracaoHoras: 2, antecedenciaHoras: 2, ufsNaoAtendidas: ["AC"] } })` → 200.
3. Contratante: "Próximo mês", primeiro horário e "Reservar horário". Conferir:
   - "Valor total agora: R$ 1.200,00" visível;
   - "Cachê: R$ 1.000,00" com contagem 0.
4. "50% agora", "Cartão de crédito à vista" e "Pagar". Conferir "Valor desta cobrança: R$ 600,00, à vista.". Simular `sim-aprovar` e conferir "Contratação confirmada". Em "Ver a contratação", `R$ 600,00` aparece 2 vezes.
5. `finally`: o artista restaura `cacheCentavos: 100_000` com os mesmos demais campos, porque os testes seguintes contam R$ 500,00. Fechar os dois contextos.

Acrescentar à lista "Cobre" da Task 57: "valores do pagamento pelo cachê fotografado na reserva".

### A quem e em que etapa

| Parte | Etapa | Quem |
|---|---|---|
| A, backend e frontend | E11, rodada de correção | Implementador (backend: dinheiro → tipos → visão → condições → testes; depois `lib` → pagamento → fluxo) |
| B, backend e frontend | E11, mesma rodada | Implementador |
| C | E12, Task 57 | Implementador, depois de A aprovada pelo Revisor |

Sem mudança de banco. Na E11, rodar também `npm test` e `npm run typecheck` do backend.

**Fora do escopo (decidir à parte):** depois desta mudança nenhum cliente usa `valores` de `GET /artistas/:slug/contratacao`; a lista de UFs e o texto de duração antes da reserva vêm da carga inicial e podem ficar desatualizados (o backend revalida na reserva; o efeito é um falso "indisponível na região" até recarregar).

---

## E12 — E2E, roteiro manual e fechamento

### Task 57: E2E da contratação com Mercado Pago e CEP simulados

**Files:**
- Create: `backend/src/endereco/cep-simulado.ts`, `backend/test/cep-simulado.test.ts`, `compose.mp-simulado.yaml` (raiz), `frontend/tests/contratacao.spec.ts`
- Modify: `backend/src/montagem-contratacao.ts`, `frontend/README.md`

Decisões pendentes da E9, resolvidas aqui:
- **`NODE_ENV`:** `compose.mp-simulado.yaml` troca o `NODE_ENV` **só do backend** para `test`, porque o backend recusa `simulado` em produção. O código do backend não usa `NODE_ENV` para mais nada. O frontend segue em produção (build real). Isto substitui a instrução do Step 6 da Task 40, que pedia `MP_AMBIENTE` no `.env`: o container não lê o `.env`, e o `NODE_ENV=production` o recusaria.
- **`Origin`:** as chamadas do Playwright à rota do simulador e a reserva forçada enviam `Origin` igual ao `PUBLIC_ORIGIN`, porque a rota exige a mesma origem.
- **CEP:** no ambiente simulado, a consulta de CEP também fica sem rede (regra 4: nenhum teste automatizado chama ViaCEP ou BrasilAPI).

O arquivo E2E roda em série e cadastra só 2 contas (1 artista + 1 contratante). Ele é pulado sem `E2E_CONTRATACAO=1`, então a suíte normal continua igual. Cobre:
- critérios 1, 2, 3, 5, 9 (QR e confirmação), 10 (recusa, nova tentativa, 3DS e análise), 11 (duplo clique), 12, 14, 15 e 18;
- os valores da forma e do cartão quando o cachê muda com o fluxo aberto;
- a saída do fluxo pelo beacon;
- a navegação por teclado do endereço até o QR (Spec §17, "Interface").

- [x] **Step 1: Write the failing test (backend)**

Crie `backend/test/cep-simulado.test.ts`:

```ts
// backend/test/cep-simulado.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { CEPS_SIMULADOS, criarConsultaCepSimulada } from '../src/endereco/cep-simulado.js';

test('CEP simulado: SP e AC encontrados, inexistente, indisponível e inválido, sem rede', async () => {
  const consulta = criarConsultaCepSimulada();
  const sp = await consulta.consultar('01001-000');
  assert.ok(sp.ok && sp.endereco.uf === 'SP' && sp.endereco.cidade === 'São Paulo');
  const ac = await consulta.consultar(CEPS_SIMULADOS.rioBranco);
  assert.ok(ac.ok && ac.endereco.uf === 'AC');
  assert.deepEqual(await consulta.consultar(CEPS_SIMULADOS.inexistente), { ok: false, motivo: 'nao_encontrado' });
  assert.deepEqual(await consulta.consultar('12345678'), { ok: false, motivo: 'indisponivel' });
  assert.deepEqual(await consulta.consultar('123'), { ok: false, motivo: 'cep_invalido' });
});

test('CEP simulado: devolve cópia (quem altera o resultado não muda a tabela)', async () => {
  const consulta = criarConsultaCepSimulada();
  const primeira = await consulta.consultar(CEPS_SIMULADOS.saoPaulo);
  if (primeira.ok) primeira.endereco.cidade = 'Outra';
  const segunda = await consulta.consultar(CEPS_SIMULADOS.saoPaulo);
  assert.ok(segunda.ok && segunda.endereco.cidade === 'São Paulo');
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && node --import tsx --test test/cep-simulado.test.ts`
Expected: FAIL (`Cannot find module '../src/endereco/cep-simulado.js'`).

- [x] **Step 3: Implement (backend)**

Crie `backend/src/endereco/cep-simulado.ts`:

```ts
// backend/src/endereco/cep-simulado.ts
import type { ConsultaCep, EnderecoDoCep } from './cep.js';

/**
 * Consulta de CEP do ambiente simulado (MP_AMBIENTE=simulado; E2E da Task 57): nenhum teste automatizado chama
 * ViaCEP ou BrasilAPI (regra 4 do Plan). CEPs fixos cobrem os caminhos da tela: encontrado (SP e AC), não
 * encontrado e provedores fora do ar (qualquer outro CEP), que libera o preenchimento manual.
 */
export const CEPS_SIMULADOS = { saoPaulo: '01001000', rioBranco: '69900000', inexistente: '00000000' } as const;

const ENDERECOS: Record<string, EnderecoDoCep> = {
  [CEPS_SIMULADOS.saoPaulo]: { cep: '01001000', logradouro: 'Praça da Sé', bairro: 'Sé', cidade: 'São Paulo', uf: 'SP', codigoIbge: '3550308' },
  [CEPS_SIMULADOS.rioBranco]: { cep: '69900000', logradouro: '', bairro: '', cidade: 'Rio Branco', uf: 'AC', codigoIbge: '1200401' },
};

export function criarConsultaCepSimulada(): ConsultaCep {
  return {
    async consultar(entrada) {
      const cep = entrada.replace(/[.\s-]/g, '');
      if (!/^\d{8}$/.test(cep)) return { ok: false, motivo: 'cep_invalido' };
      const endereco = ENDERECOS[cep];
      if (endereco) return { ok: true, endereco: { ...endereco } };
      return { ok: false, motivo: cep === CEPS_SIMULADOS.inexistente ? 'nao_encontrado' : 'indisponivel' };
    },
  };
}
```

Em `backend/src/montagem-contratacao.ts`:
1. Depois de `import { criarConsultaCep } from './endereco/cep.js';`:

```ts
import { criarConsultaCepSimulada } from './endereco/cep-simulado.js';
```

2. Troque `  const consulta = criarConsultaCep();` por:

```ts
  // Simulado (E2E): CEP também sem rede, como o MP (regra 4 do Plan).
  const consulta = simulador ? criarConsultaCepSimulada() : criarConsultaCep();
```

- [x] **Step 4: Run backend tests**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && npm test && npm run typecheck`
Expected: PASS.

- [x] **Step 5: Compose do E2E, teste de navegador e README**

Crie `compose.mp-simulado.yaml` na raiz (`C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW`):

```yaml
# Stack de E2E da contratação (Plan, Task 57): Mercado Pago e CEP simulados no backend; nenhum serviço externo.
# Uso (na raiz): docker compose -f compose.yaml [-f .docker/compose.nosecrets.yaml] -f compose.mp-simulado.yaml up -d --build --wait
# NUNCA em produção. O backend recusa MP_AMBIENTE=simulado com NODE_ENV=production (config.ts); por isso este arquivo
# troca o NODE_ENV só do backend (o código do backend não usa NODE_ENV para mais nada). O frontend continua em produção.
services:
  backend:
    environment:
      NODE_ENV: test
      MP_AMBIENTE: simulado
  frontend:
    environment:
      MP_AMBIENTE: simulado
```

Crie `frontend/tests/contratacao.spec.ts`:

```ts
import { randomUUID } from "node:crypto";
import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

/*
 * Fluxo de contratação ponta a ponta contra a stack SIMULADA (Plan, Task 57): MP e CEP simulados no backend.
 * Só roda com E2E_CONTRATACAO=1, logo depois de subir a stack com compose.mp-simulado.yaml.
 * ORÇAMENTO DE CADASTROS: 2 (1 artista + 1 contratante), dentro dos 10 por hora por IP com o backend recém-iniciado.
 * Todos os testes são em série e compartilham as duas contas; um teste novo não deve cadastrar ninguém.
 */
test.skip(process.env.E2E_CONTRATACAO !== "1", "Rode com a stack simulada e E2E_CONTRATACAO=1 (Task 57).");
test.describe.configure({ mode: "serial" });

const unico = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const SENHA = "senha-forte-de-teste";
const ORIGEM = new URL(process.env.FRONTEND_TEST_URL ?? "https://localhost:3000").origin;
const CEP_SP = "01001000"; // CEPS_SIMULADOS (backend/src/endereco/cep-simulado.ts)
const CEP_AC = "69900000";
const CPF_VALIDO = "52998224725";
const MENSAGEM_REGIAO = "No momento o show desse artista está indisponível na sua região.";
const AVISO_CHAVE = "Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta.";
const ALERTA_REPASSE = "Valor pendente para recebimento, por favor insira a chave Pix";
const CONSULTA = { timeout: 20_000 }; // a tela consulta a cada 5 s

/** Mesma regra de backend/src/portfolio/slug.ts para nomes ASCII sem acento. */
const slugDe = (nome: string) => nome.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let nomeArtista = "";
let slug = "";
let nomeContratante = "";
let sessaoArtista: Awaited<ReturnType<BrowserContext["storageState"]>>;
let sessaoContratante: Awaited<ReturnType<BrowserContext["storageState"]>>;

async function registrar(page: Page, nome: string, papel: "Artista" | "Contratante") {
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("E-mail").fill(`${papel.toLowerCase()}-${unico()}@primeshow.test`);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByLabel(papel).check();
  await page.getByRole("button", { name: "Registrar" }).click();
}

async function como(browser: Browser, sessao: typeof sessaoArtista) {
  const contexto = await browser.newContext({ storageState: sessao });
  return { contexto, page: await contexto.newPage() };
}

/** Do endereço até a reserva do primeiro horário livre do mês seguinte; termina na escolha do pagamento. */
async function reservarPrimeiroHorario(page: Page) {
  await page.goto(`/contratar/${slug}`);
  await expect(page.getByRole("heading", { name: "Endereço do evento" })).toBeFocused();
  await page.getByLabel("CEP").fill(CEP_SP);
  await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
  await page.getByLabel("Número").fill("100");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Data e horário" })).toBeVisible();
  // Mês seguinte: todos os dias respeitam a antecedência, em qualquer dia em que o teste rodar.
  await expect(page.getByRole("button", { name: "Próximo mês" })).toBeEnabled();
  await page.getByRole("button", { name: "Próximo mês" }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Reservar horário" }).click();
  await expect(page.getByRole("heading", { name: "Resumo e forma de pagamento" })).toBeVisible();
}

/** Muda o status de um pagamento simulado como faria o MP + webhook (rota só existe na stack simulada). */
async function simularStatus(page: Page, pagamentoMp: string, status: "approved" | "rejected", statusDetail: string) {
  const resposta = await page.request.post(`/api/simulador/mercadopago/pagamentos/${pagamentoMp}`, {
    headers: { Origin: ORIGEM }, data: { status, statusDetail },
  });
  expect(resposta.status()).toBe(200);
}

test.beforeAll(async ({ browser }) => {
  nomeArtista = `Contratacao E2E ${unico()}`;
  slug = slugDe(nomeArtista);
  const contexto = await browser.newContext();
  try {
    const page = await contexto.newPage();
    await page.goto("/registrar");
    await registrar(page, nomeArtista, "Artista");
    await expect(page).toHaveURL(/\/painel$/);
    await page.goto("/portfolio");
    await page.getByRole("button", { name: "Expor no catálogo: desligado" }).click();
    await expect(page.getByRole("button", { name: "Expor no catálogo: ligado" })).toBeVisible();
    await page.goto("/perfil");
    await page.getByLabel("Cachê (R$)").fill("1.000,00");
    await page.getByLabel("Duração do show").selectOption("2");
    await page.getByLabel("Antecedência mínima (horas)").fill("2");
    await page.getByLabel("AC", { exact: true }).check();
    await page.getByRole("button", { name: "Salvar condições" }).click();
    await expect(page.getByText("Condições salvas.")).toBeVisible();
    sessaoArtista = await contexto.storageState();
  } finally {
    await contexto.close();
  }
});

test("visitante clica em Contratar, cria conta, completa o perfil e volta ao fluxo; artista recebe 404", async ({ browser }) => {
  const contexto = await browser.newContext();
  try {
    const page = await contexto.newPage();
    await page.goto(`/artistas/${slug}`);
    await page.getByRole("link", { name: "Contratar" }).click();
    await expect(page).toHaveURL(new RegExp(`/entrar\\?voltar=%2Fcontratar%2F${slug}$`));
    await page.getByRole("link", { name: "Registrar" }).click();
    nomeContratante = `Contratante E2E ${unico()}`;
    await registrar(page, nomeContratante, "Contratante");
    await expect(page).toHaveURL(new RegExp(`/contratar/${slug}$`));
    await expect(page.getByRole("heading", { name: "Complete seu perfil" })).toBeVisible();
    await page.getByRole("link", { name: "Completar perfil" }).click();
    await page.getByLabel("Telefone com DDD").fill("11987654321");
    await page.getByRole("button", { name: "Salvar telefone" }).click();
    await expect(page.getByText("(11) 98765-4321")).toBeVisible();
    await page.getByLabel("CPF ou CNPJ").fill(CPF_VALIDO);
    await page.getByRole("button", { name: "Salvar documento" }).click();
    await expect(page).toHaveURL(new RegExp(`/contratar/${slug}$`));
    await expect(page.getByRole("heading", { name: "Endereço do evento" })).toBeVisible();
    sessaoContratante = await contexto.storageState();
  } finally {
    await contexto.close();
  }

  const { contexto: doArtista, page } = await como(browser, sessaoArtista);
  try {
    const resposta = await page.goto(`/contratar/${slug}`);
    expect(resposta?.status()).toBe(404);
  } finally {
    await doArtista.close();
  }
});

test("UF excluída mostra a mensagem exata, não mostra a agenda, e a API recusa a reserva forçada", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await page.goto(`/contratar/${slug}`);
    await page.getByLabel("CEP").fill(CEP_AC);
    await expect(page.getByLabel("Cidade")).toHaveValue("Rio Branco");
    await page.getByLabel("Logradouro").fill("Rua A");
    await page.getByLabel("Número").fill("1");
    await page.getByLabel("Bairro").fill("Centro");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("alert")).toHaveText(MENSAGEM_REGIAO);
    await expect(page.getByRole("heading", { name: "Data e horário" })).toHaveCount(0);

    const mes = await page.request.get(`/api/artistas/${slug}/contratacao/${proximoMes()}`);
    const { dias } = (await mes.json()) as { dias: Array<{ data: string; inicios: string[] }> };
    const dia = dias.find((d) => d.inicios.length > 0);
    expect(dia).toBeTruthy();
    const forcada = await page.request.post("/api/contratacoes", {
      headers: { Origin: ORIGEM },
      data: {
        slug, data: dia?.data, inicio: dia?.inicios[0], chaveIdempotencia: randomUUID(),
        evento: { cep: CEP_AC, logradouro: "Rua A", numero: "1", bairro: "Centro", cidade: "Rio Branco", uf: "AC" },
      },
    });
    expect(forcada.status()).toBe(422);
    expect(await forcada.json()).toMatchObject({ codigo: "regiao_nao_atendida" });
  } finally {
    await contexto.close();
  }
});

test("Pix: duplo clique em Pagar gera uma cobrança; QR e copia-e-cola; pago, confirma", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await reservarPrimeiroHorario(page);
    let cobrancas = 0;
    page.on("request", (pedido) => { if (pedido.method() === "POST" && pedido.url().endsWith("/pagamento")) cobrancas += 1; });
    await page.getByRole("button", { name: "Pagar", exact: true }).dblclick();
    await expect(page.getByRole("img", { name: "QR code do Pix" })).toBeVisible();
    const copiaECola = await page.getByLabel("Pix copia e cola").inputValue();
    const pagamentoMp = /SIMULADO(\d+)$/.exec(copiaECola)?.[1] ?? "";
    expect(pagamentoMp).not.toBe("");
    expect(cobrancas).toBe(1);
    await expect(page.getByRole("status").filter({ hasText: "Aguardando o pagamento do Pix" })).toBeVisible();

    await simularStatus(page, pagamentoMp, "approved", "accredited");
    await expect(page.getByRole("heading", { name: "Contratação confirmada" })).toBeVisible(CONSULTA);
    await page.getByRole("link", { name: "Ver a contratação" }).click();
    await expect(page.getByText("Situação: Confirmada")).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("cartão 50%: recusado mostra o motivo e permite tentar de novo no mesmo horário; aprovado confirma", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await reservarPrimeiroHorario(page);
    await page.getByLabel(/^50% agora/).check();
    await page.getByLabel("Cartão de crédito à vista").check();
    await page.getByRole("button", { name: "Pagar", exact: true }).click();
    await page.getByLabel("Resultado do cartão de teste").selectOption("sim-recusar");
    await page.getByRole("button", { name: "Pagar com o cartão de teste" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Tente outro cartão ou pague com Pix." })).toBeVisible();

    await page.getByLabel(/^50% agora/).check();
    await page.getByLabel("Cartão de crédito à vista").check();
    await page.getByRole("button", { name: "Pagar", exact: true }).click();
    await page.getByLabel("Resultado do cartão de teste").selectOption("sim-aprovar");
    await page.getByRole("button", { name: "Pagar com o cartão de teste" }).click();
    await expect(page.getByRole("heading", { name: "Contratação confirmada" })).toBeVisible();
    await page.getByRole("link", { name: "Ver a contratação" }).click();
    await expect(page.getByText("R$ 500,00")).toHaveCount(2); // 1ª parcela e restante (critério 12)
  } finally {
    await contexto.close();
  }
});

test("cartão com 3DS: o desafio abre no iframe e a consulta ao backend conclui", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await reservarPrimeiroHorario(page);
    await page.getByLabel("Cartão de crédito à vista").check();
    await page.getByRole("button", { name: "Pagar", exact: true }).click();
    await page.getByLabel("Resultado do cartão de teste").selectOption("sim-3ds");
    await page.getByRole("button", { name: "Pagar com o cartão de teste" }).click();
    await expect(page.locator('iframe[title="Autenticação do cartão"]')).toBeVisible();
    const creq = await page.locator('input[name="creq"]').inputValue();
    const pagamentoMp = /^simulado-(\d+)$/.exec(creq)?.[1] ?? "";
    expect(pagamentoMp).not.toBe("");
    await simularStatus(page, pagamentoMp, "approved", "accredited");
    await expect(page.getByRole("heading", { name: "Contratação confirmada" })).toBeVisible(CONSULTA);
  } finally {
    await contexto.close();
  }
});

test("cartão em análise: a tela informa e a lista mostra 'Pagamento em análise'", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await reservarPrimeiroHorario(page);
    await page.getByLabel("Cartão de crédito à vista").check();
    await page.getByRole("button", { name: "Pagar", exact: true }).click();
    await page.getByLabel("Resultado do cartão de teste").selectOption("sim-analise");
    await page.getByRole("button", { name: "Pagar com o cartão de teste" }).click();
    await expect(page.getByRole("heading", { name: "Pagamento em análise" })).toBeVisible();
    await page.getByRole("link", { name: "Contratações" }).first().click();
    await expect(page.getByText("Pagamento em análise")).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("sair do fluxo antes de pagar encerra a reserva (beacon no pagehide)", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await reservarPrimeiroHorario(page);
    const id = await idDaUltimaReserva(page);
    await page.goto("/painel");
    await expect.poll(async () => {
      const resposta = await page.request.get(`/api/contratacoes/${id}`);
      return ((await resposta.json()) as { motivo?: string }).motivo;
    }, { timeout: 10_000 }).toBe("abandonada");
  } finally {
    await contexto.close();
  }
});

test("teclado: do endereço ao QR do Pix sem mouse", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoContratante);
  try {
    await page.goto(`/contratar/${slug}`);
    await expect(page.getByRole("heading", { name: "Endereço do evento" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("CEP")).toBeFocused();
    await page.keyboard.type(CEP_SP);
    await expect(page.getByLabel("Logradouro")).toHaveValue("Praça da Sé");
    await page.getByLabel("Número").focus();
    await page.keyboard.type("100");
    await page.keyboard.press("Enter"); // envia o formulário do endereço
    await expect(page.getByRole("heading", { name: "Data e horário" })).toBeFocused();
    await page.getByRole("button", { name: "Próximo mês" }).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("radio").first().focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter"); // Enter num rádio envia o formulário (reserva)
    await expect(page.getByRole("heading", { name: "Resumo e forma de pagamento" })).toBeFocused();
    await page.getByRole("button", { name: "Pagar", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("img", { name: "QR code do Pix" })).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("artista: alerta do painel, chave Pix com aviso associado, dados do contratante e agenda 'Contratado'", async ({ browser }) => {
  const { contexto, page } = await como(browser, sessaoArtista);
  try {
    await page.goto("/painel");
    const alerta = page.locator("main > section[role=alert]").first();
    await expect(alerta).toContainText(ALERTA_REPASSE);
    await alerta.getByRole("link").click();
    await expect(page).toHaveURL(/\/perfil#recebimento$/);

    const chave = page.getByLabel("Chave Pix", { exact: true });
    const descritoPor = (await chave.getAttribute("aria-describedby")) ?? "";
    const textos = await Promise.all(descritoPor.split(" ").filter(Boolean).map((id) => page.locator(`[id="${id}"]`).textContent()));
    expect(textos).toContain(AVISO_CHAVE); // critério 15
    await page.getByLabel("Tipo da chave").selectOption("EMAIL");
    await chave.fill(`pix-${unico()}@primeshow.test`);
    await page.getByLabel("Senha atual").fill(SENHA);
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByText(/^Chave Pix confirmada.*repasse\(s\) liberado\(s\)/)).toBeVisible();
    await page.goto("/painel");
    await expect(page.getByText(ALERTA_REPASSE)).toHaveCount(0);

    await page.goto("/contratacoes");
    await page.getByRole("link", { name: /às/ }).first().click();
    await expect(page.getByText(nomeContratante)).toBeVisible();
    await expect(page.getByText("(11) 98765-4321")).toBeVisible();
    await expect(page.getByText(/Praça da Sé, 100/)).toBeVisible();

    await page.goto("/agenda");
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await expect(page.locator("tbody").getByText(/Contratado: /).first()).toBeVisible();
  } finally {
    await contexto.close();
  }

  const visitante = await browser.newContext();
  try {
    const page = await visitante.newPage();
    await page.goto(`/artistas/${slug}`);
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await expect(page.getByText(/^Parcial — /).first()).toBeVisible();
    await expect(page.getByText("Contratado")).toHaveCount(0);
  } finally {
    await visitante.close();
  }
});

/** AAAA-MM do mês seguinte no horário de São Paulo (mesma base da tela). */
function proximoMes(): string {
  const [ano = "0", mes = "0"] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" })
    .format(new Date()).split("-");
  const data = new Date(Date.UTC(Number(ano), Number(mes), 1));
  return data.toISOString().slice(0, 7);
}

/** Id da reserva mais recente do contratante (a lista vem ordenada por início; a reserva aberta é a única "reservada"). */
async function idDaUltimaReserva(page: Page): Promise<string> {
  const resposta = await page.request.get("/api/contratacoes");
  const { contratacoes } = (await resposta.json()) as { contratacoes: Array<{ id: string; estado: string }> };
  const reservada = contratacoes.find((c) => c.estado === "reservada");
  expect(reservada).toBeTruthy();
  return reservada?.id ?? "";
}
```

No `frontend/README.md`, ao fim da seção "Verificação", acrescente:

~~~md
### Contratação (E2E com Mercado Pago e CEP simulados)

O arquivo `tests/contratacao.spec.ts` só roda com `E2E_CONTRATACAO=1` contra a stack simulada; nas outras
execuções ele é pulado. Suba a stack pela raiz (nunca em produção) e rode o arquivo logo depois da subida, porque o
limite de 10 cadastros por hora por IP fica na memória do backend:

```powershell
docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml -f compose.mp-simulado.yaml up -d --build --wait
cd frontend
$env:E2E_CONTRATACAO = "1"; npm.cmd run test:e2e -- tests/contratacao.spec.ts
```

Para voltar à stack normal, suba de novo sem `compose.mp-simulado.yaml`.
~~~

- [x] **Step 6: Typecheck do frontend e validação do Compose**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm run typecheck && cd .. && docker compose -f compose.yaml -f compose.mp-simulado.yaml config --quiet`
Expected: sem erros. Na validação do Plan, o merge deu backend `NODE_ENV=test` e `MP_AMBIENTE=simulado`, e frontend `NODE_ENV=production` e `MP_AMBIENTE=simulado`.

- [x] **Step 7: Run E2E (stack simulada)**

Run (PowerShell, na raiz):

```powershell
docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml -f compose.mp-simulado.yaml up -d --build --wait
cd frontend
$env:E2E_CONTRATACAO = "1"; npm.cmd run test:e2e -- tests/contratacao.spec.ts
```

Use `E2E_ADMIN_SENHA` com a conta de teste já preparada, como no README; o `global-setup` exige isso. Expected: 10 testes passando. Depois, suba de novo sem `compose.mp-simulado.yaml`.

Se falhar, investigue a causa antes de mexer no teste:
- **Seletor sem correspondência:** compare com o texto da tela nas Tasks 46 a 56. Não troque por `nth()` arbitrário.
- **Tempo esgotado na confirmação:** confira no log do backend se a rota do simulador respondeu 200 e se a consulta de 5 s está rodando (aba Rede no trace). Não aumente o `timeout` sem achar a causa.
- **Beacon não chegou:** confira no trace se houve `POST .../abandonar` e a resposta do porteiro. 403 indica que faltou `Origin`. Se o Playwright não enviar beacons no `pagehide` dessa versão do Edge, registre a evidência e passe esse caso para o roteiro manual (Task 58, item 8), sem remover a checagem da tela.

---

### Task 58: Roteiro manual no ambiente de teste do Mercado Pago

**Files:**
- Create: `compose.mp-teste.yaml` (raiz)

Pré-requisito 5 da Spec §4: credenciais de **teste** e usuário comprador de teste criados no painel do MP. Este roteiro **não roda contra produção**. As evidências (data, ids do MP, resultado) são devolvidas à sessão principal, que as registra no Plan, numa seção "Evidências da Task 58" (Spec §17, "Integração real"). Nunca registre tokens, chaves, documento, e-mail ou chave Pix nas evidências.

- [ ] **Step 1: Configuração**

1. Grave, sem imprimir, o access token de teste em `.docker/secrets/mp_access_token` e a assinatura secreta do webhook em `.docker/secrets/mp_webhook_secret`.
2. Crie `compose.mp-teste.yaml` na raiz:

```yaml
# Roteiro manual no ambiente de TESTE do Mercado Pago (Plan, Task 58). Só credenciais de TESTE.
# Fora do Git, em .docker/secrets/: mp_access_token (access token de teste) e mp_webhook_secret (assinatura secreta
# do webhook, painel do MP). MP_PUBLIC_KEY (chave pública de teste, não é segredo) vem do ambiente do shell.
# Uso (na raiz): MP_PUBLIC_KEY=<TEST-...> docker compose -f compose.yaml [-f .docker/compose.nosecrets.yaml] -f compose.mp-teste.yaml up -d --build --wait
# Montagens de arquivo em /run/secrets, como o .docker/compose.nosecrets.yaml (evita o travamento do Compose com secrets:).
services:
  backend:
    environment:
      MP_AMBIENTE: teste
      MP_ACCESS_TOKEN_FILE: /run/secrets/mp_access_token
      MP_WEBHOOK_SECRET_FILE: /run/secrets/mp_webhook_secret
      MP_PUBLIC_KEY: ${MP_PUBLIC_KEY:?defina MP_PUBLIC_KEY com a chave pública de teste}
    volumes:
      - ./.docker/secrets/mp_access_token:/run/secrets/mp_access_token:ro
      - ./.docker/secrets/mp_webhook_secret:/run/secrets/mp_webhook_secret:ro
  frontend:
    environment:
      MP_AMBIENTE: teste
      MP_PUBLIC_KEY: ${MP_PUBLIC_KEY:?defina MP_PUBLIC_KEY com a chave pública de teste}
```

3. Exponha o frontend por um túnel HTTPS público (ex.: `ngrok http https://localhost:3000`). No painel do MP (Suas integrações → Webhooks, modo de teste), configure `https://<túnel>/api/webhooks/mercadopago` com o evento **Pagamentos**.
4. Suba: `MP_PUBLIC_KEY=<TEST-...> docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml -f compose.mp-teste.yaml up -d --build --wait`.
   - Expected no log: `Contratação: Mercado Pago em ambiente teste; reconciliador a cada 30 s.`
   - Sem um dos segredos, a API não sobe e a mensagem cita só o nome da variável.

- [ ] **Step 2: Roteiro (marque cada item e anote a evidência)**

| # | Caso | Como | Esperado |
|---|---|---|---|
| 1 | Pix gerado | Contratar e pagar com Pix | QR e copia-e-cola na tela; `date_of_expiration` aceito (Spec §19, 3) |
| 2 | Pix pago | Pagar com o comprador de teste, se o ambiente permitir | Webhook assinado chega pelo porteiro (sem `WEBHOOK_ASSINATURA_INVALIDA`), contratação confirmada. Se o ambiente de teste não permitir pagar Pix, registre isso: a aprovação está coberta pelo simulador (Task 57) e pelos testes PG (E8) |
| 3 | Pix vencido | Gerar e não pagar | Depois do vencimento + 5 min, cobrança cancelada no MP, contratação encerrada e horário livre de novo (critério 9) |
| 4 | Cartão aprovado | Cartão de teste do MP com titular `APRO` | Confirmação na hora; Brick mostra só "1x" à vista (Spec §19, 12); comissão e repasse corretos no `admin-cli` (critério 13) |
| 5 | Cartão recusado | Titular `OTHE` (e `SECU`, `FUND`) | Mensagem do motivo; nova tentativa no mesmo horário (critério 10) |
| 6 | Em análise | Titular `CONT` | "Pagamento em análise"; horário preso; renovação a cada ciclo no log |
| 7 | 3DS | Cartões de teste de desafio da página de 3DS do MP (Spec §10.2) | Desafio no `iframe`; ao concluir, confirmado pela consulta; desafio falho → recusa `cc_rejected_3ds_challenge` |
| 8 | Saída do fluxo | Na escolha do pagamento, fechar a aba (DevTools com "Preserve log") | `POST .../abandonar` 204; horário livre de novo |
| 9 | Estorno | Estornar pelo painel do MP um pagamento aprovado sem repasse enviado | Webhook `refunded` → cobrança `devolvida`, repasse `retido` (`admin-cli cobrancas`) |
| 10 | Payout | Artista cadastra a chave Pix (senha atual) com repasse pendente | Payout com `X-test-token: true`, consulta de status até `success`; repasse `concluido` (pré-requisito 2 da Spec §4) |
| 11 | Itens [NV] | Durante os casos acima | Registrar: `category_id` aceito (1), limite do `statement_descriptor` (2), idempotência repetida após falha (4), `X-Idempotency-Key` no refund (5), tipos dos ids (6), formatos `PHONE` e `CNPJ` alfanumérico e unidade de `amount.value` no Payouts (7), códigos de recusa do Payouts (8), corpo do webhook < 8 KB (10), tolerância de `ts` (11), `onError` do Brick com `type` (Task 54) |
| 12 | Teclado | Percorrer o Brick e o `iframe` do 3DS com Tab, Shift+Tab, Enter e Space (Spec §15.5) | Operável; registrar o que for limitação do terceiro |

- [ ] **Step 3: Divergências**

Cada item [NV] que contrariar o que foi implementado (ex.: formato de `pix.chave` do `PHONE`, código de chave inválida) volta ao Arquiteto como lacuna de planejamento, com a evidência. Nada é ajustado "no escuro".

- [ ] **Step 4: Volta à stack normal**

Suba de novo sem `compose.mp-teste.yaml` e desative o webhook de teste no painel, se o túnel for desligado.

---

### Task 59: Verificação final

**Files:** nenhum (verificação).

- [x] **Step 1: Backend completo, com PostgreSQL real**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/backend && AGENDA_TEST_DATABASE=primeshow_test CONTRATACAO_TEST_DATABASE=primeshow_test npm run test:serial && npm run typecheck`
Expected: PASS, **sem testes PG pulados**. Rode com `PGHOST`, `PGSSLROOTCERT` e `PGPASSWORD_FILE` de um banco **de teste**, nunca o do Docker de dados do usuário. Na cópia de validação do Plan (E8), 455 de 461 passaram, e os 6 PG foram pulados por falta do banco: esta é a execução que falta.

- [x] **Step 2: Frontend**

Run: `cd C:/Users/pedro/Documents/GitHub/PrimeShow/PrimeSHOW/frontend && npm test && npm run typecheck && npm run build`
Expected: PASS.

- [x] **Step 3: E2E**

1. Suíte existente na stack normal: `npm.cmd run test:e2e`. Expected: tudo verde e `contratacao.spec.ts` pulado.
2. Contratação na stack simulada (Task 57, Step 7). Expected: 10 passando.

- [x] **Step 4: Logs sem dados pessoais (critério 20)**

Depois do E2E da Task 57 e antes de derrubar a stack:

Run (raiz): `docker compose logs backend frontend 2>&1 | grep -E "52998224725|529\.982\.247-25|98765-?4321|11987654321|@primeshow\.test|Praça da Sé|sim-(aprovar|recusar|3ds|analise)|00020126SIMULADO"`
Expected: nenhuma linha (CPF, telefone, e-mails, endereço, tokens de cartão e copia-e-cola usados pelo E2E). Os testes de log das Tasks 29, 37 e 42 cobrem as rotas; esta é a checagem do sistema montado.

- [x] **Step 5: Desempenho local (Spec §15.5)**

Build de produção (stack simulada), Edge com DevTools → Performance, **CPU 4×**:
1. INP do clique num horário e do "Pagar" (Pix). Expected: abaixo de 200 ms.
2. Na homologação externa, fora deste fechamento a pedido do Pedro: peso e tempo de carga do SDK (`sdk.mercadopago.com/js/v2`) e do `security.js`. Confira que **só** aparecem em `/contratar` (aba Rede em `/painel` e `/artistas/<slug>`: nenhum).

Registre os números como evidência. Se o INP passar do limite, a causa precisa ser medida (painel Performance) antes de qualquer otimização.

- [x] **Step 6: Lint**

O repositório não tem script de lint (`backend/package.json` e `frontend/package.json` só têm `typecheck`), e o critério 21 cita lint. O typecheck estrito e os greps desta etapa cobrem parte disso. Adicionar ESLint é dependência nova, fora deste Plan: o item está em "Antes de produção" para o Pedro decidir.

---

### Task 60: "Antes de produção" e autoavaliação de cobertura

**Files:** nenhum. A lista abaixo é o entregável, revisado com o Pedro antes da ida para produção.

#### Antes de produção

Bloqueiam a produção. Não bloqueiam este Plan (Spec §4). Cada item precisa estar cumprido ou dispensado explicitamente pelo Pedro.

1. **Contador:** validação do modelo "PrimeShow recebe 100% e repassa 85% do cachê" (fiscal e custódia) (Spec §4, 1).
2. **Mercado Pago Payouts:**
   - habilitação da conta, exigência de PJ, limites e taxas;
   - envio da chave pública Ed25519 à equipe de Integrações;
   - um payout de teste executado com consulta do status, que é o item 10 da Task 58 (Spec §4, 2).
3. **Saldo de reserva** definido e depositado (Spec §4, 3). Sem ele, os repasses e os estornos atrasam (`PAYOUT_SALDO_INSUFICIENTE`, `ESTORNO_SEM_SALDO`).
4. **Webhook de produção** no painel, evento `payment`, em `https://<domínio>/api/webhooks/mercadopago`. A assinatura secreta fica como segredo do backend (Spec §4, 4).
5. **Configuração de produção** no deploy, **sem** `compose.mp-simulado.yaml` nem `compose.mp-teste.yaml`:
   - backend: `MP_AMBIENTE=producao`, `MP_ACCESS_TOKEN_FILE`, `MP_WEBHOOK_SECRET_FILE`, `MP_PAYOUTS_CHAVE_PRIVADA_FILE` (PEM Ed25519) e `MP_PUBLIC_KEY`;
   - frontend: `MP_AMBIENTE=producao` e `MP_PUBLIC_KEY`;
   - `NODE_ENV=production` nos dois.

   A API falha na partida se faltar algo.
6. **Itens [NV] resolvidos** pelo roteiro da Task 58 (Spec §19): `category_id` e dados de indústria, `statement_descriptor`, formatos do Payouts e códigos de recusa.
7. **Medidor de qualidade da integração** no painel do MP, com os apontamentos tratados (Spec §12).
8. **Backup** com `DOCUMENTO_CHAVE`, que agora também cifra as chaves Pix e continua imutável (Spec §16).
9. **CSP:** hoje o site não envia `Content-Security-Policy`. Se uma for criada, precisa permitir:
   - scripts de `sdk.mercadopago.com` e `www.mercadopago.com`;
   - os `iframe`s do Brick e do 3DS;
   - imagens `data:` (QR).

   Do contrário, o pagamento quebra.
10. **Lint** (critério 21): decidir entre adotar ESLint (dependência nova, em tarefa própria) e aceitar typecheck estrito + revisão.
11. **Riscos residuais aceitos** (Spec §18) relidos com o Pedro, em especial a chave Pix errada, o cartão em análise prendendo o horário por até 72 h e o reconciliador no processo da API.

#### Autoavaliação de cobertura (Spec §20 → tarefas)

| # | Critério (resumo) | Regra / implementação | Teste automatizado | Verificação final |
|---|---|---|---|---|
| 1 | "Contratar" só para contratável | 14–17, 47, 50 | 15–17 (HTTP), 50 (`.mjs`) | 57 |
| 2 | Voltar ao fluxo após cadastro; artista 404 | 43, 45 | 43, 45 (`rotas-api`) | 57 |
| 3 | Perfil incompleto → `/perfil` e volta; backend recusa | 13, 27, 45, 46, 52 | 27, 29 (HTTP), 45 | 57 |
| 4 | CEP preenche; manual com provedores fora | 19, 20, 52, 57 (simulado) | 19, 20 | 52 (Step 4), 57 |
| 5 | UF excluída: mensagem exata; API 422 | 15, 27, 51, 52 | 27, 29, 51 | 57 |
| 6 | Só inícios válidos; reserva forçada recusada | 2, 3, 15, 27, 53 | 2, 3, 15, 29 | 53 (Step 5) |
| 7 | Disputa: um só reserva | 9, 26 | 31 (PG) | 59 (Step 1) |
| 8 | Sem contador; libera em 30 min; "Pagar" readquire | 9, 26–28, 51, 55 | 9, 31 (PG) | 55 (Step 4) |
| 9 | Pix: QR; confirma; vencido cancela e libera | 28, 39, 54, 55 | 28, 39 | 57, 58 (1–3) |
| 10 | Cartão: aprovado, recusado, 3DS, análise até 72 h | 7, 28, 38, 39, 54, 55 | 7, 28, 39 | 57, 58 (4–7) |
| 11 | Duplo clique e webhooks repetidos sem duplicar | 28–30, 53, 55 | 30, 31 (PG) | 57 |
| 12 | 50%/50% cobra `ceil(cachê/2)` | 1, 28 | 1, 28 | 57 |
| 13 | Comissão `floor(15%)`; soma = valor pago | 1, 24 (CHECKs), 34 | 1, 26/34 | 58 (4) |
| 14 | Repasse logo após aprovação; alerta; chave libera | 34–37, 40, 48, 49 | 35–37, 40 (PG) | 57, 58 (10) |
| 15 | Aviso da chave por `aria-describedby` | 48 | — (tela) | 57 |
| 16 | Saldo insuficiente sem duplicar; log; `admin-cli` | 8, 36, 41 | 36, 37 (PG), 41 | 58 (11) |
| 17 | Aprovado sem horário → estorno; sem repasse | 28, 39 | 31 (PG), 39 | 58 (9) |
| 18 | Artista vê dados só na confirmada; "Contratado"; público "Bloqueado" | 11, 12, 27, 50, 56 | 11, 12, 27, 50 | 57 |
| 19 | Webhook sem assinatura: 401 | 6, 30, 44 | 6, 30, 44 | 58 (2) |
| 20 | Logs sem dados pessoais | 42 (+ 29, 37) | 29, 37, 42 | 59 (Step 4) |
| 21 | Typecheck, lint, testes e roteiro | todas | todas | 59, 58 (lint: "Antes de produção", 10) |

**Lacunas conhecidas, aceitas e explícitas:**
- critério 21 sem lint;
- aprovação de Pix real dependente do ambiente de teste do MP (Task 58, item 2);
- beacon no E2E dependente do Edge do Playwright (Task 57, Step 7);
- `next build` não verificado na cópia de validação do Plan (o Fechamento da E11 e a Task 59 o executam).

---

### Evidências de fechamento local — 03/12/2026

- **E11.** Implementador e Revisor concluíram o adendo de valores por forma e reembolso parcial. O caso E2E abre o fluxo com cachê de R$ 1.000,00, altera as condições para R$ 1.200,00 antes da reserva e confere R$ 600,00 na cobrança de metade.
- **Task 57.** Os 10 cenários passaram em Docker isolado com Mercado Pago e CEP simulados. O teste rejeita a stack normal antes de criar contas. O simulador inicia cada processo em uma faixa aleatória de IDs compatível com a rota. A regressão repetiu a suíte após reiniciar o backend com o banco preservado.
- **Task 59.** Backend serial com PostgreSQL dedicado, 668 aprovados, sem falhas ou pulos. Frontend, 67 unitários aprovados. Typecheck dos dois projetos, builds Docker e `git diff --check` passaram.
- **Playwright normal.** 72 aprovados, 10 casos de contratação ignorados por configuração e um caso de integração de prospecção optativo. Os testes de perfil, portfólio e prospecção foram alinhados à interface atual e à origem da stack isolada.
- **Logs e desempenho.** Nenhuma linha continha os marcadores sintéticos verificados. Em Edge com desaceleração de CPU em 4×, o Event Timing mediu 112 ms para selecionar um horário e 24 ms para clicar em "Pagar" no Pix, abaixo dos 200 ms previstos.
- **Repasse.** A revisão independente confirmou o alerta único ao creditar após estorno e executou 70 testes focados com PostgreSQL sem falhas ou pulos.
- **Escopo.** A Task 58 e as medições que dependem do SDK no Mercado Pago ficam na homologação externa, fora do fechamento solicitado. O repositório não define lint. Os requisitos de produção continuam documentados na Task 60.

---

O Plan termina aqui. Implementar exige um pedido próprio do Pedro.
