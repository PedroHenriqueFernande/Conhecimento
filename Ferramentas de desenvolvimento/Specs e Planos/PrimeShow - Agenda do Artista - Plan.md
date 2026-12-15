# Agenda do artista — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (recomendado) ou
> superpowers:executing-plans. Cada etapa é feita pelo **Implementador** e revisada pelo **Revisor**
> (conformidade e qualidade numa só passagem). Passos com `- [ ]`.
>
> **Regras fixas do usuário:**
> - **Sem commits:** nenhum `git add/commit/mv/stash/reset/checkout/push`. Tudo fica no working tree. Ao fim de cada tarefa, só liste os arquivos criados ou alterados.
> - Respostas e relatórios em português.
> - Docker Compose sempre com `-f compose.yaml -f .docker/compose.nosecrets.yaml`, a partir da pasta `PrimeSHOW`.
> - O backend no host (Docker) é `https://localhost:4041`; o frontend é `https://localhost:3000`; o Postgres no host é `127.0.0.1:5175`.
> - Nunca imprimir `.docker/secrets` nem o `backend/.env`.
> - Frontend: **só HTML básico, sem CSS, sem `className` e sem `style`**. Única exceção: a linha do link "Agenda" no array `links` de `components/painel-shell.tsx`.

**Objetivo:** o artista ganha a área `/agenda`, no menu lateral, para bloquear horários (blocos de 1 h, das 06:00 às 05:00 do dia seguinte) e dias inteiros. A página pública `/artistas/<slug>` mostra, de hoje em diante, os horários livres e os bloqueados.

**Arquitetura:**
- **Backend:** um módulo novo, `backend/src/agenda/` (`janela` → `datas` → `tipos` → `store` → `servico` → `rotas`), no padrão dos módulos existentes, com dependências injetadas e relógio injetável.
- **Banco:** uma tabela, `primeshow.agenda_bloqueios`, criada no `initialize()`. As gravações são serializadas por artista com `pg_advisory_xact_lock` (last-write-wins). O status do dia é derivado da quantidade de bloqueios.
- **Frontend:**
  - o porteiro (`rotas-api.mjs`) ganha `:mes`, `:data`, as quatro rotas e a área `/agenda`;
  - `lib/agenda.ts` concentra schemas e formatação;
  - a página `/agenda` e o componente `AgendaPublica` são HTML puro.

**Stack:** Node 22+ e TypeScript (`node:test` com `tsx`), `pg`, Zod 4, Next.js 16 com servidor próprio (`server.mjs`), Playwright (Edge headless).

**Spec (aprovada):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\PrimeShow - Agenda do Artista - Spec.md`

**Repositório:** `C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW` (pasta aninhada). Todos os caminhos abaixo são relativos a ela.

**Estado de partida:** antes da Task 1, rode `cd backend && npm test` e `cd frontend && npm test` e anote quantos testes passam. Esse é o número de referência. Não mexa em trabalho alheio que estiver no working tree.

## Esclarecimentos do Plan sobre a Spec

Estes pontos não mudam regra de negócio. Eles fecham detalhes que a Spec deixou implícitos:

1. **`detalhe` em todas as falhas 400 do serviço.** Para montar as mensagens exatas da Spec sem dar o relógio às rotas, o serviço devolve `detalhe` também em `mes_invalido` (o texto recebido) e em `mes_fora` (`"MM/AAAA a MM/AAAA"`). Em `data_fora`, `detalhe` é o **período** (`"DD/MM/AAAA até DD/MM/AAAA"`), não a data. Os tipos usam `Falha<M> = { ok: false; motivo: M; detalhe: string }`.
2. **`rotuloDoBloco(bloco, dataDaAgenda)`** recebe a data, porque o rótulo dos blocos 00–04 cita a madrugada do dia seguinte.
3. **Formato do slug na rota pública:** é conferido no serviço (`slugValido`, de `portfolio/slug.ts`) **depois** do mês. Fora do formato, a resposta é `nao_encontrado` sem consultar o banco.
4. **Ordem de leitura do store:** `listarBloqueios` devolve as linhas ordenadas por `data, hora`. O serviço reordena na ordem da janela.
5. **`GET /agenda/lote`** responde 405 (`Utilize POST`), consequência da ordem de registro exigida pela Spec. O porteiro já não deixa passar esse método.
6. **Tela `/agenda`:** depois de um lote bem-sucedido, o painel do dia é fechado, para não mostrar checkboxes desatualizados. Durante qualquer envio, a navegação de meses e os botões "Horários" ficam desabilitados.
7. **Teste unitário extra no frontend:** `frontend/test/agenda.test.mjs` importa `../lib/agenda.ts` direto. O Node remove os tipos nativamente a partir do 22.18; a máquina tem Node 26. O Docker do frontend não roda esses testes.
8. **Testes existentes da página do artista:** `tests/artist-profile.spec.ts` simula só `/api/artistas/artista-de-teste`. A nova seção vai consultar o backend real, receber 404 e mostrar "Agenda indisponível.", o que não afeta as asserções atuais. Se algum desses testes quebrar, reporte; não altere o teste sem análise.

---

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/agenda/tipos.ts` | criar | Tipos de dados e contratos `AgendaStore` e `AgendaServico`. |
| `backend/src/agenda/janela.ts` | criar | Regras puras da janela: 23 blocos, rótulos, ordem e status do dia. |
| `backend/src/agenda/datas.ts` | criar | Regras puras de calendário: data e mês válidos, hoje da agenda (virada às 05:00 em SP), horizonte e limites. |
| `backend/src/agenda/store.ts` | criar | SQL: tabela, leitura do intervalo e gravações serializadas por artista. |
| `backend/src/agenda/servico.ts` | criar | Validação de domínio, montagem do mês do artista e da visão pública, ligação com a exposição. |
| `backend/src/agenda/rotas.ts` | criar | HTTP: sessão e papel, Zod estrito e motivos → status e mensagens. |
| `backend/src/server.ts` | modificar | Liga store, serviço e rotas; inicializa a tabela depois do auth. |
| `backend/test/agenda-janela.test.ts` | criar | Testes de `janela.ts`. |
| `backend/test/agenda-datas.test.ts` | criar | Testes de `datas.ts`. |
| `backend/test/fakes-agenda.ts` | criar | Store em memória com o mesmo contrato e a mesma unicidade. |
| `backend/test/agenda-servico.test.ts` | criar | Regras do serviço com store falso e relógio fixo. |
| `backend/test/agenda-http.test.ts` | criar | HTTP de ponta a ponta com auth falso. |
| `backend/test/agenda-pg.test.ts` | criar | PostgreSQL real (só com `AGENDA_TEST_DATABASE`). |
| `backend/test/roteador.test.ts` | modificar | `/artistas/:slug/agenda/:mes` × `/artistas/:slug`. |
| `frontend/rotas-api.mjs` | modificar | Parâmetros `:mes` e `:data`, quatro rotas e área `/agenda`. |
| `frontend/test/rotas-api.test.mjs` | modificar | Testes do porteiro da agenda. |
| `frontend/lib/agenda.ts` | criar | Schemas das respostas, `BLOCOS`, formatação e navegação de meses. |
| `frontend/test/agenda.test.mjs` | criar | Testes de `lib/agenda.ts`. |
| `frontend/components/painel-shell.tsx` | modificar | Link "Agenda" só para artista. |
| `frontend/app/agenda/layout.tsx` | criar | `PainelShell` + `force-dynamic`. |
| `frontend/app/agenda/page.tsx` | criar | Página privada da agenda (HTML puro). |
| `frontend/components/agenda-publica.tsx` | criar | Seção pública da agenda (HTML puro). |
| `frontend/app/artistas/[slug]/page.tsx` | modificar | Renderiza `<AgendaPublica>` depois de `<ArtistProfile>`. |
| `frontend/tests/agenda.spec.ts` | criar | E2E da agenda. |
| `README.md` | modificar | Documenta a agenda. |
| `backend/README.md` | modificar | Comando do teste PG da agenda. |

## Etapas para o fluxo Implementador → Revisor

| Etapa | Tarefas | Foco da revisão |
|---|---|---|
| **1. Regras puras** | 1, 2 | Janela, virada às 05:00, horizonte, datas sem fuso do processo |
| **2. Store e PostgreSQL** | 3, 4 | SQL, advisory lock, `to_char`, tudo ou nada, teste PG |
| **3. Serviço, rotas e integração** | 5, 6 | Regras, mensagens, 401/403/404, ordem de rotas, `server.ts` |
| **4. Porteiro e lib do frontend** | 7, 8 | Validadores, rotas, área restrita, formatação |
| **5. Página /agenda e menu** | 9, 9A, 9B | HTML puro, estados, cliques repetidos, acessibilidade; mês inicial fora do período |
| **6. Seção pública, E2E e documentação** | 10, 11 | Exposição pública, E2E completo, README |

---

# Etapa 1 — Regras puras de janela e datas

### Task 1: Tipos e janela do dia

**Arquivos:**
- Criar: `backend/src/agenda/tipos.ts`
- Criar: `backend/src/agenda/janela.ts`
- Teste: `backend/test/agenda-janela.test.ts`

- [ ] **Passo 1: escrever o teste que falha**

Crie `backend/test/agenda-janela.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { HORAS_DA_JANELA, horaDoRotulo, ordenarHoras, rotuloDaHora, statusDoDia, TOTAL_DE_BLOCOS } from '../src/agenda/janela.js';

const ORDEM = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
  '18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00'];

test('janela: 23 blocos na ordem 06…23, 00…04, sem a 05', () => {
  assert.equal(TOTAL_DE_BLOCOS, 23);
  assert.equal(HORAS_DA_JANELA.length, 23);
  assert.deepEqual(HORAS_DA_JANELA.map(rotuloDaHora), ORDEM);
  assert.equal(HORAS_DA_JANELA.includes(5), false);
});

test('horaDoRotulo aceita só HH:00 da janela', () => {
  assert.equal(horaDoRotulo('00:00'), 0);
  assert.equal(horaDoRotulo('04:00'), 4);
  assert.equal(horaDoRotulo('06:00'), 6);
  assert.equal(horaDoRotulo('23:00'), 23);
  for (const invalido of ['05:00', '6:00', '06:30', '24:00', '', '06:00 ', '6', 'aa:00', '06:00:00']) {
    assert.equal(horaDoRotulo(invalido), null, invalido);
  }
});

test('ordenarHoras segue a ordem da janela, não a numérica', () => {
  assert.deepEqual(ordenarHoras([0, 23, 6, 4, 22]), [6, 22, 23, 0, 4]);
  assert.deepEqual(ordenarHoras([]), []);
});

test('statusDoDia é derivado da quantidade de bloqueios', () => {
  assert.equal(statusDoDia(0), 'disponivel');
  assert.equal(statusDoDia(1), 'parcial');
  assert.equal(statusDoDia(22), 'parcial');
  assert.equal(statusDoDia(23), 'indisponivel');
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd backend && node --import tsx --test test/agenda-janela.test.ts`
Esperado: FAIL, com erro de módulo não encontrado (`janela.js`).

- [ ] **Passo 3: criar os tipos**

Crie `backend/src/agenda/tipos.ts`:

```ts
export type StatusDia = 'disponivel' | 'parcial' | 'indisponivel';
export type AcaoLote = 'indisponivel' | 'disponivel';

/** Um bloqueio gravado: data da agenda (AAAA-MM-DD) e hora do bloco (0–4 ou 6–23). */
export interface Bloqueio { data: string; hora: number }
/** `bloqueados`: rótulos "HH:00" na ordem canônica da janela. */
export interface DiaPublico { data: string; status: StatusDia; bloqueados: string[] }
export interface DiaDoArtista extends DiaPublico { editavel: boolean }
/** Meses no formato AAAA-MM. */
export interface Limites { primeiroMes: string; ultimoMes: string }
export interface AgendaDoArtista { mes: string; hoje: string; limites: Limites; dias: DiaDoArtista[] }
export interface AgendaPublica { mes: string; hoje: string; limites: Limites; dias: DiaPublico[] }

export interface AgendaStore {
  initialize(): Promise<void>;
  /** Bloqueios entre as datas (inclusive), ordenados por data e hora. */
  listarBloqueios(usuarioId: string, de: string, ate: string): Promise<Bloqueio[]>;
  /** Uma transação serializada por artista: apaga os bloqueios do dia e grava `horas`. */
  substituirDia(usuarioId: string, data: string, horas: number[]): Promise<void>;
  /** Uma transação serializada por artista: 'indisponivel' grava as 23 horas de cada data; 'disponivel' apaga tudo de cada data. */
  aplicarLote(usuarioId: string, datas: string[], acao: AcaoLote): Promise<void>;
}

export type ErroMes = 'mes_invalido' | 'mes_fora';
export type ErroData = 'data_invalida' | 'data_fora';
/**
 * `detalhe` completa a mensagem: o texto recebido (mês ou data inválidos), o período permitido
 * ("MM/AAAA a MM/AAAA" ou "DD/MM/AAAA até DD/MM/AAAA"), a data repetida (DD/MM/AAAA) ou o rótulo da hora.
 */
export interface Falha<M extends string> { ok: false; motivo: M; detalhe: string }

export interface AgendaServico {
  doArtista(usuarioId: string, mes: string): Promise<{ ok: true; agenda: AgendaDoArtista } | Falha<ErroMes>>;
  /** Mês checado antes do artista; slug fora do formato ou artista não exposto → nao_encontrado. */
  publica(slug: string, mes: string): Promise<{ ok: true; agenda: AgendaPublica } | Falha<ErroMes> | { ok: false; motivo: 'nao_encontrado' }>;
  salvarDia(usuarioId: string, data: string, bloqueados: string[]):
    Promise<{ ok: true; dia: DiaDoArtista } | Falha<ErroData | 'hora_invalida' | 'hora_repetida'>>;
  aplicarLote(usuarioId: string, datas: string[], acao: AcaoLote):
    Promise<{ ok: true; dias: DiaDoArtista[] } | Falha<ErroData | 'data_repetida'>>;
}
```

- [ ] **Passo 4: implementar a janela**

Crie `backend/src/agenda/janela.ts`:

```ts
import type { StatusDia } from './tipos.js';

/**
 * Horas da janela do dia na ordem canônica: 06…23 e depois 00…04. Os blocos 00–04 são a madrugada seguinte,
 * mas pertencem à mesma data da agenda. A hora 05 não existe. O bloco `h` cobre de h:00 a h+1:00.
 */
export const HORAS_DA_JANELA: readonly number[] = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4];
export const TOTAL_DE_BLOCOS = HORAS_DA_JANELA.length;

const ROTULO = /^([01]\d|2[0-3]):00$/;

export const rotuloDaHora = (hora: number) => `${String(hora).padStart(2, '0')}:00`;

/** "22:00" → 22. null para qualquer coisa fora de "HH:00" da janela (inclusive "05:00"). */
export function horaDoRotulo(rotulo: string): number | null {
  if (!ROTULO.test(rotulo)) return null;
  const hora = Number(rotulo.slice(0, 2));
  return HORAS_DA_JANELA.includes(hora) ? hora : null;
}

const posicao = (hora: number) => HORAS_DA_JANELA.indexOf(hora);
export const ordenarHoras = (horas: readonly number[]) => [...horas].sort((a, b) => posicao(a) - posicao(b));

/** Única regra do status (D7): 0 bloqueios = disponível; todos = indisponível; o resto, parcial. */
export function statusDoDia(bloqueios: number): StatusDia {
  if (bloqueios === 0) return 'disponivel';
  return bloqueios >= TOTAL_DE_BLOCOS ? 'indisponivel' : 'parcial';
}
```

- [ ] **Passo 5: rodar e ver passar**

Run: `cd backend && node --import tsx --test test/agenda-janela.test.ts && npm run typecheck`
Esperado: `ℹ pass 4`, `ℹ fail 0` e typecheck sem erros.

**Arquivos criados:** `backend/src/agenda/tipos.ts`, `backend/src/agenda/janela.ts`, `backend/test/agenda-janela.test.ts`.

---

### Task 2: Calendário da agenda (hoje, horizonte, limites)

**Arquivos:**
- Criar: `backend/src/agenda/datas.ts`
- Teste: `backend/test/agenda-datas.test.ts`

- [ ] **Passo 1: escrever o teste que falha**

Crie `backend/test/agenda-datas.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { dataBr, dataValida, diasDoMes, editavel, hojeDaAgenda, horizonte, limitesDeMes, mesBr, mesValido, somarDias } from '../src/agenda/datas.js';

// São Paulo é UTC-3 (sem horário de verão desde 2019). Os instantes são escritos em UTC.
const VIRADAS: Array<[string, string]> = [
  ['2026-12-02T02:59:00Z', '2026-12-01'], // 01/12 23:59 em SP
  ['2026-12-02T03:00:00Z', '2026-12-01'], // 02/12 00:00 em SP: a janela de 01/12 continua
  ['2026-12-02T05:00:00Z', '2026-12-01'], // 02/12 02:00 em SP
  ['2026-12-02T07:59:59Z', '2026-12-01'], // 02/12 04:59:59 em SP
  ['2026-12-02T08:00:00Z', '2026-12-02'], // 02/12 05:00 em SP: virou
  ['2027-01-01T06:00:00Z', '2026-12-31'], // 01/01 03:00 em SP: volta o ano
];

test('dataValida confere formato e se a data existe', () => {
  for (const ok of ['2026-12-01', '2028-02-29', '2026-02-28', '2027-12-31']) assert.equal(dataValida(ok), true, ok);
  for (const ruim of ['2026-02-30', '2026-13-01', '2026-1-01', '2026-12-1', '2027-02-29', '2026-12-00', '', '2026-12-01x', '0026-01-01', 'xx']) {
    assert.equal(dataValida(ruim), false, ruim);
  }
});

test('mesValido aceita só AAAA-MM', () => {
  for (const ok of ['2026-12', '2027-01']) assert.equal(mesValido(ok), true, ok);
  for (const ruim of ['2026-13', '2026-00', '26-12', '2026-1', '2026-12-01', '']) assert.equal(mesValido(ruim), false, ruim);
});

test('hojeDaAgenda vira o dia às 05:00 de São Paulo', () => {
  for (const [instante, esperado] of VIRADAS) assert.equal(hojeDaAgenda(new Date(instante)), esperado, instante);
});

test('hojeDaAgenda não depende do TZ do processo', () => {
  const anterior = process.env.TZ;
  try {
    for (const fuso of ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo']) {
      process.env.TZ = fuso;
      for (const [instante, esperado] of VIRADAS) assert.equal(hojeDaAgenda(new Date(instante)), esperado, `${fuso} ${instante}`);
    }
  } finally {
    if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior;
  }
});

test('horizonte soma 24 meses e usa o último dia quando o dia não existe', () => {
  assert.equal(horizonte('2026-12-01'), '2028-12-01');
  assert.equal(horizonte('2024-02-29'), '2026-02-28');
  assert.equal(horizonte('2026-01-31'), '2028-01-31');
  assert.equal(horizonte('2026-12-31'), '2028-12-31');
});

test('limitesDeMes vai do mês de hoje ao mês do horizonte', () => {
  assert.deepEqual(limitesDeMes('2026-12-01'), { primeiroMes: '2026-12', ultimoMes: '2028-12' });
  assert.deepEqual(limitesDeMes('2026-11-30'), { primeiroMes: '2026-11', ultimoMes: '2028-11' });
});

test('diasDoMes lista todos os dias, inclusive fevereiro bissexto', () => {
  assert.equal(diasDoMes('2028-02').length, 29);
  assert.equal(diasDoMes('2027-02').length, 28);
  const dezembro = diasDoMes('2026-12');
  assert.equal(dezembro.length, 31);
  assert.equal(dezembro[0], '2026-12-01');
  assert.equal(dezembro[30], '2026-12-31');
});

test('editavel: de hoje até o horizonte, inclusive', () => {
  assert.equal(editavel('2026-11-30', '2026-12-01'), false);
  assert.equal(editavel('2026-12-01', '2026-12-01'), true);
  assert.equal(editavel('2028-12-01', '2026-12-01'), true);
  assert.equal(editavel('2028-12-02', '2026-12-01'), false);
});

test('somarDias atravessa meses e anos', () => {
  assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(somarDias('2027-03-01', -1), '2027-02-28');
});

test('formatos brasileiros para as mensagens', () => {
  assert.equal(dataBr('2026-12-01'), '01/12/2026');
  assert.equal(mesBr('2026-12'), '12/2026');
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd backend && node --import tsx --test test/agenda-datas.test.ts`
Esperado: FAIL, com erro de módulo não encontrado (`datas.js`).

- [ ] **Passo 3: implementar**

Crie `backend/src/agenda/datas.ts`:

```ts
import type { Limites } from './tipos.js';

/**
 * Regras puras de calendário da agenda. Uma data é sempre texto AAAA-MM-DD; a aritmética usa só Date.UTC,
 * nunca o fuso do processo. Apenas o "hoje" olha o relógio, sempre em America/Sao_Paulo explícito.
 */
const FUSO = 'America/Sao_Paulo';
/** A agenda vira o dia às 05:00 (D3): de 00:00 a 04:59 ainda vale a janela do dia anterior. */
const HORA_DA_VIRADA = 5;
const MESES_DE_HORIZONTE = 24;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const relogioDeSaoPaulo = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const textoDe = (utc: Date) => `${String(utc.getUTCFullYear()).padStart(4, '0')}-${doisDigitos(utc.getUTCMonth() + 1)}-${doisDigitos(utc.getUTCDate())}`;
/** Meia-noite UTC do dia (mês de 1 a 12). Dias e meses fora do intervalo transbordam, como em Date.UTC. */
const utc = (ano: number, mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia));
function partes(data: string) {
  const [ano = Number.NaN, mes = Number.NaN, dia = Number.NaN] = data.split('-').map(Number);
  return { ano, mes, dia };
}

/** Formato AAAA-MM-DD e data existente: a ida e volta recusa 2026-02-30. */
export function dataValida(texto: string): boolean {
  if (!FORMATO_DATA.test(texto)) return false;
  const { ano, mes, dia } = partes(texto);
  return textoDe(utc(ano, mes, dia)) === texto;
}

export const mesValido = (texto: string) => FORMATO_MES.test(texto);

export function somarDias(data: string, dias: number): string {
  const { ano, mes, dia } = partes(data);
  return textoDe(utc(ano, mes, dia + dias));
}

/** Data da agenda em curso (D3): a data de São Paulo, menos um dia se a hora local for menor que 5. */
export function hojeDaAgenda(agora: Date): string {
  const p: Record<string, string> = {};
  for (const { type, value } of relogioDeSaoPaulo.formatToParts(agora)) p[type] = value;
  const data = `${p.year}-${p.month}-${p.day}`;
  return Number(p.hour) < HORA_DA_VIRADA ? somarDias(data, -1) : data;
}

/** Hoje + 24 meses; se o dia não existir no mês de destino, o último dia desse mês (D5). */
export function horizonte(hoje: string): string {
  const { ano, mes, dia } = partes(hoje);
  const ultimoDia = utc(ano, mes + MESES_DE_HORIZONTE + 1, 0).getUTCDate();
  return textoDe(utc(ano, mes + MESES_DE_HORIZONTE, Math.min(dia, ultimoDia)));
}

export function diasDoMes(mes: string): string[] {
  const { ano, mes: numero } = partes(`${mes}-01`);
  const total = utc(ano, numero + 1, 0).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${doisDigitos(i + 1)}`);
}

/** Meses consultáveis (D12): do mês de hoje ao mês do horizonte. */
export const limitesDeMes = (hoje: string): Limites => ({ primeiroMes: hoje.slice(0, 7), ultimoMes: horizonte(hoje).slice(0, 7) });

/** De hoje até o horizonte, inclusive. É também o período que o público vê (D11). */
export const editavel = (data: string, hoje: string) => data >= hoje && data <= horizonte(hoje);

export const dataBr = (data: string) => data.split('-').reverse().join('/');
export const mesBr = (mes: string) => mes.split('-').reverse().join('/');
```

- [ ] **Passo 4: rodar e ver passar**

Run: `cd backend && node --import tsx --test test/agenda-datas.test.ts && npm run typecheck`
Esperado: `ℹ pass 10`, `ℹ fail 0` e typecheck sem erros.

**Arquivos criados:** `backend/src/agenda/datas.ts`, `backend/test/agenda-datas.test.ts`.

**Fim da Etapa 1.** Rode `cd backend && npm test`. Esperado: número de referência + 14, `ℹ fail 0`.

---

# Etapa 2 — Store e PostgreSQL

### Task 3: Store SQL e store falso

**Arquivos:**
- Criar: `backend/src/agenda/store.ts`
- Criar: `backend/test/fakes-agenda.ts`

Esta tarefa não tem teste próprio: o store SQL é coberto pelo teste PG (Task 4), e o falso pelos testes do serviço (Task 5).

- [ ] **Passo 1: criar o store SQL**

Crie `backend/src/agenda/store.ts`:

```ts
import type pg from 'pg';
import { emTransacao } from '../transacao.js';
import { HORAS_DA_JANELA } from './janela.js';
import type { AgendaStore, Bloqueio } from './tipos.js';

/**
 * Primeira chave do advisory lock de duas chaves int4 (a segunda é o hash do artista). Esse espaço de chaves
 * não colide com o lock de chave única bigint da prospecção (77834111). Uma colisão de hashtext entre
 * artistas só serializa os dois, sem efeito incorreto.
 */
export const AGENDA_LOCK = 77834201;

/**
 * Chave do advisory lock (bigint único) que serializa a criação da tabela. CREATE TABLE IF NOT EXISTS
 * concorrente pode falhar no catálogo (23505 em pg_type_typname_nsp_index). Valor diferente do da prospecção (77834111).
 */
export const AGENDA_SCHEMA_LOCK = 77834202;

export function createAgendaStore(pool: pg.Pool): AgendaStore {
  /**
   * Serializa as gravações do mesmo artista (last-write-wins). Sem o lock, duas substituições simultâneas
   * do mesmo dia não se enxergam em Read Committed: daria erro de PK ou, com ON CONFLICT, a união das listas.
   */
  const travarArtista = (cliente: pg.PoolClient, usuarioId: string) =>
    cliente.query('SELECT pg_advisory_xact_lock($1::int, hashtext($2::text))', [AGENDA_LOCK, usuarioId]);

  return {
    async initialize() {
      // Serializado: a inicialização seguinte espera o COMMIT desta e já enxerga a tabela (no-op).
      await emTransacao(pool, async cliente => {
        await cliente.query('SELECT pg_advisory_xact_lock($1::bigint)', [AGENDA_SCHEMA_LOCK]);
        await cliente.query(`CREATE TABLE IF NOT EXISTS primeshow.agenda_bloqueios (
          usuario_id uuid NOT NULL REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
          data date NOT NULL,
          hora smallint NOT NULL CHECK (hora BETWEEN 0 AND 23 AND hora <> 5),
          PRIMARY KEY (usuario_id, data, hora)
        )`);
      });
      // Sem índice extra: a consulta do mês usa o prefixo (usuario_id, data) da PK.
    },

    async listarBloqueios(usuarioId, de, ate) {
      // to_char: o pg converteria `date` em Date no fuso do processo e poderia deslocar o dia.
      const { rows } = await pool.query<Bloqueio>(
        `SELECT to_char(data, 'YYYY-MM-DD') AS data, hora
         FROM primeshow.agenda_bloqueios
         WHERE usuario_id = $1 AND data BETWEEN $2::date AND $3::date
         ORDER BY data, hora`,
        [usuarioId, de, ate],
      );
      return rows;
    },

    async substituirDia(usuarioId, data, horas) {
      await emTransacao(pool, async cliente => {
        await travarArtista(cliente, usuarioId);
        await cliente.query('DELETE FROM primeshow.agenda_bloqueios WHERE usuario_id = $1 AND data = $2::date', [usuarioId, data]);
        // Sem ON CONFLICT: com o lock, uma violação de PK é defeito e deve aparecer (500).
        if (horas.length > 0) {
          await cliente.query(
            `INSERT INTO primeshow.agenda_bloqueios (usuario_id, data, hora)
             SELECT $1::uuid, $2::date, h FROM unnest($3::smallint[]) AS h`,
            [usuarioId, data, horas],
          );
        }
      });
    },

    async aplicarLote(usuarioId, datas, acao) {
      await emTransacao(pool, async cliente => {
        await travarArtista(cliente, usuarioId);
        await cliente.query('DELETE FROM primeshow.agenda_bloqueios WHERE usuario_id = $1 AND data = ANY($2::date[])', [usuarioId, datas]);
        if (acao === 'indisponivel') {
          await cliente.query(
            `INSERT INTO primeshow.agenda_bloqueios (usuario_id, data, hora)
             SELECT $1::uuid, d, h FROM unnest($2::date[]) AS d CROSS JOIN unnest($3::smallint[]) AS h`,
            [usuarioId, datas, [...HORAS_DA_JANELA]],
          );
        }
      });
    },
  };
}
```

- [ ] **Passo 2: criar o store falso**

Crie `backend/test/fakes-agenda.ts`:

```ts
import { HORAS_DA_JANELA } from '../src/agenda/janela.js';
import type { AgendaStore, Bloqueio } from '../src/agenda/tipos.js';

/**
 * Mesmo comportamento do store SQL, em memória: PK (usuario, data, hora), CHECK da hora e substituição do dia.
 * Não é um arquivo *.test.ts, então não roda sozinho. `gravacoes` conta as chamadas de escrita, para os testes de tudo ou nada.
 */
export function criarAgendaStoreFalso(): AgendaStore & { readonly gravacoes: number } {
  const linhas = new Set<string>(); // `${usuarioId}|${data}|${hora}`
  let gravacoes = 0;
  const apagarDia = (usuarioId: string, data: string) => {
    for (const linha of linhas) if (linha.startsWith(`${usuarioId}|${data}|`)) linhas.delete(linha);
  };
  const inserir = (usuarioId: string, data: string, hora: number) => {
    if (!HORAS_DA_JANELA.includes(hora)) throw new Error('violação do CHECK da hora');
    const chave = `${usuarioId}|${data}|${hora}`;
    if (linhas.has(chave)) throw new Error('violação da PK');
    linhas.add(chave);
  };
  return {
    get gravacoes() { return gravacoes; },
    async initialize() {},
    async listarBloqueios(usuarioId, de, ate) {
      const resultado: Bloqueio[] = [];
      for (const linha of linhas) {
        const [dono, data = '', hora = ''] = linha.split('|');
        if (dono === usuarioId && data >= de && data <= ate) resultado.push({ data, hora: Number(hora) });
      }
      return resultado.sort((a, b) => a.data.localeCompare(b.data) || a.hora - b.hora);
    },
    async substituirDia(usuarioId, data, horas) {
      gravacoes++;
      apagarDia(usuarioId, data);
      for (const hora of horas) inserir(usuarioId, data, hora);
    },
    async aplicarLote(usuarioId, datas, acao) {
      gravacoes++;
      for (const data of datas) apagarDia(usuarioId, data);
      if (acao === 'indisponivel') for (const data of datas) for (const hora of HORAS_DA_JANELA) inserir(usuarioId, data, hora);
    },
  };
}
```

- [ ] **Passo 3: typecheck e suíte**

Run: `cd backend && npm run typecheck && npm test`
Esperado: typecheck sem erros e a suíte com o mesmo total do fim da Etapa 1, `ℹ fail 0`.

**Arquivos criados:** `backend/src/agenda/store.ts`, `backend/test/fakes-agenda.ts`.

---

### Task 4: Teste com PostgreSQL real

**Arquivos:**
- Teste: `backend/test/agenda-pg.test.ts`
- Modificar: `backend/README.md`

- [ ] **Passo 1: preparar o banco de teste (uma vez só)**

Este passo cria um banco separado, só para testes, sem tocar no banco `primeshow`. Se o Implementador não tiver permissão para rodar Docker, a sessão principal ou o Pedro executa. A partir da pasta `PrimeSHOW`:

```bash
docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml up -d postgres --wait
MSYS_NO_PATHCONV=1 docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml exec -T postgres psql -U postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE primeshow_agenda_test'
MSYS_NO_PATHCONV=1 docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml exec -T postgres psql -U postgres -d primeshow_agenda_test -v ON_ERROR_STOP=1 -c 'GRANT CONNECT ON DATABASE primeshow_agenda_test TO primeshow_app' -c 'CREATE SCHEMA primeshow AUTHORIZATION primeshow_app'
```

Esperado: `CREATE DATABASE`, `GRANT` e `CREATE SCHEMA`. Se aparecer `database "primeshow_agenda_test" already exists`, o banco já foi preparado; siga para o próximo passo.

- [ ] **Passo 2: escrever o teste**

Crie `backend/test/agenda-pg.test.ts`:

```ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type pg from 'pg';
import { createAuthStore } from '../src/auth/store.js';
import { createPool } from '../src/database.js';
import { HORAS_DA_JANELA } from '../src/agenda/janela.js';
import { createAgendaStore } from '../src/agenda/store.js';

const banco = process.env.AGENDA_TEST_DATABASE;
test('PostgreSQL: agenda_bloqueios, last-write-wins, lote atômico e datas sem fuso', { skip: !banco }, async t => {
  assert.match(banco!, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const store = createAgendaStore(pool);
  const criados: string[] = [];
  const novoArtista = async () => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ('Agenda Teste', $1, 'x', 'artista') RETURNING id`,
      [`agenda-${randomUUID()}@teste.example`],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error('O INSERT do usuário não devolveu linha.');
    criados.push(id);
    return id;
  };
  const horasDe = async (id: string, data: string) => (await store.listarBloqueios(id, data, data)).map(b => b.hora);
  try {
    await createAuthStore(pool).initialize(); // a FK aponta para usuarios

    await t.test('initialize é seguro em paralelo, inclusive criando a tabela do zero', async () => {
      // Corrida real: sem a tabela, várias criações simultâneas em dois pools (como duas instâncias da API).
      const outroPool = createPool();
      try {
        const outro = createAgendaStore(outroPool);
        for (let rodada = 0; rodada < 10; rodada++) {
          await pool.query('DROP TABLE IF EXISTS primeshow.agenda_bloqueios');
          await Promise.all([store, outro, store, outro, store, outro].map(s => s.initialize()));
        }
      } finally {
        await outroPool.end();
      }
      await store.initialize(); // e continua idempotente com a tabela já existente
    });

    await t.test('CHECK recusa a hora 5 e a 24', async () => {
      const id = await novoArtista();
      for (const hora of [5, 24]) {
        await assert.rejects(
          pool.query('INSERT INTO primeshow.agenda_bloqueios (usuario_id, data, hora) VALUES ($1, $2::date, $3)', [id, '2027-01-10', hora]),
          (erro: { code?: string }) => erro.code === '23514',
          `hora ${hora}`,
        );
      }
    });

    await t.test('datas voltam como texto AAAA-MM-DD em qualquer TZ do processo', async () => {
      const id = await novoArtista();
      await store.substituirDia(id, '2027-01-10', [22, 0]);
      const anterior = process.env.TZ;
      try {
        for (const fuso of ['UTC', 'Asia/Tokyo', 'America/Sao_Paulo']) {
          process.env.TZ = fuso;
          assert.deepEqual(await store.listarBloqueios(id, '2027-01-10', '2027-01-10'),
            [{ data: '2027-01-10', hora: 0 }, { data: '2027-01-10', hora: 22 }], fuso);
        }
      } finally {
        if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior;
      }
    });

    await t.test('20 substituições simultâneas do mesmo dia: sem erro de PK e resultado igual a uma das listas', async () => {
      const id = await novoArtista();
      // Três padrões disjuntos que se alternam: a união deles teria os 23 blocos e não seria nenhuma das listas.
      const listas = Array.from({ length: 20 }, (_, i) => HORAS_DA_JANELA.filter((_, j) => j % 3 === i % 3));
      await Promise.all(listas.map(horas => store.substituirDia(id, '2027-01-11', horas)));
      const final = JSON.stringify(await horasDe(id, '2027-01-11'));
      assert.ok(listas.some(lista => JSON.stringify([...lista].sort((a, b) => a - b)) === final), `resultado ${final} não é uma das listas`);
    });

    await t.test('lote e substituição simultâneos terminam num dos dois estados completos', async () => {
      const id = await novoArtista();
      await Promise.all([store.aplicarLote(id, ['2027-01-12'], 'indisponivel'), store.substituirDia(id, '2027-01-12', [22])]);
      const final = await horasDe(id, '2027-01-12');
      assert.ok(final.length === 23 || JSON.stringify(final) === '[22]', `estado misto: ${final.join(',')}`);
    });

    await t.test('lote que falha no meio não deixa nada gravado', async () => {
      const id = await novoArtista();
      await store.substituirDia(id, '2027-01-13', [22]);
      // Pool separado cujo cliente falha no INSERT, depois do DELETE já executado na mesma transação.
      const poolFalho = createPool();
      try {
        const conectar = poolFalho.connect.bind(poolFalho) as unknown as () => Promise<pg.PoolClient>;
        Object.assign(poolFalho, {
          connect: async () => {
            const cliente = await conectar();
            const consultar = cliente.query.bind(cliente) as unknown as (...args: unknown[]) => Promise<unknown>;
            Object.assign(cliente, {
              query: (...args: unknown[]) => String(args[0]).trimStart().startsWith('INSERT')
                ? Promise.reject(new Error('falha forçada no INSERT'))
                : consultar(...args),
            });
            return cliente;
          },
        });
        await assert.rejects(createAgendaStore(poolFalho).aplicarLote(id, ['2027-01-13', '2027-01-14'], 'indisponivel'), /falha forçada/);
      } finally {
        await poolFalho.end();
      }
      assert.deepEqual(await store.listarBloqueios(id, '2027-01-13', '2027-01-14'), [{ data: '2027-01-13', hora: 22 }]);
    });

    await t.test('apagar o usuário apaga os bloqueios (FK em cascata)', async () => {
      const id = await novoArtista();
      await store.aplicarLote(id, ['2027-01-15'], 'indisponivel');
      assert.equal((await horasDe(id, '2027-01-15')).length, 23);
      await pool.query('DELETE FROM primeshow.usuarios WHERE id = $1', [id]);
      const { rows } = await pool.query<{ total: number }>('SELECT count(*)::int AS total FROM primeshow.agenda_bloqueios WHERE usuario_id = $1', [id]);
      assert.equal(rows[0]?.total, 0);
    });
  } finally {
    await pool.query('DELETE FROM primeshow.usuarios WHERE id = ANY($1::uuid[])', [criados]);
    await pool.end();
  }
});
```

- [ ] **Passo 3: confirmar que, sem a variável, o teste é pulado**

Run: `cd backend && node --import tsx --test test/agenda-pg.test.ts`
Esperado: `ℹ skipped 1`, `ℹ fail 0`.

- [ ] **Passo 4: rodar contra o banco de teste**

Run (Git Bash): `cd backend && AGENDA_TEST_DATABASE=primeshow_agenda_test node --env-file=.env --import tsx --test test/agenda-pg.test.ts`
Esperado: os 7 subtestes passam, `ℹ fail 0`.

O `backend/.env` já aponta para `localhost:5175`, com TLS e a senha do app (não imprima o arquivo). Se algum subteste de concorrência falhar, **não ajuste o teste**: é evidência de defeito no lock ou na transação. Reporte com a saída.

- [ ] **Passo 5: documentar o comando**

No fim de `backend/README.md`, acrescente:

```markdown
## Teste da agenda com PostgreSQL

O teste `test/agenda-pg.test.ts` só roda com um banco **dedicado a testes** (o nome precisa começar com `primeshow_` e conter `test`, por exemplo `primeshow_agenda_test`):

    # uma vez, a partir de PrimeSHOW/ (cria o banco e o schema do app)
    MSYS_NO_PATHCONV=1 docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml exec -T postgres psql -U postgres -c 'CREATE DATABASE primeshow_agenda_test'
    MSYS_NO_PATHCONV=1 docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml exec -T postgres psql -U postgres -d primeshow_agenda_test -c 'GRANT CONNECT ON DATABASE primeshow_agenda_test TO primeshow_app' -c 'CREATE SCHEMA primeshow AUTHORIZATION primeshow_app'

    # em backend/
    AGENDA_TEST_DATABASE=primeshow_agenda_test node --env-file=.env --import tsx --test test/agenda-pg.test.ts

Sem `AGENDA_TEST_DATABASE`, o `npm test` pula esse arquivo.
```

**Arquivos criados ou alterados:** `backend/test/agenda-pg.test.ts`, `backend/README.md`.

**Fim da Etapa 2.** Rode `cd backend && npm run typecheck && npm test`. Esperado: typecheck sem erros, o total da Etapa 1 mais 1 teste pulado, `ℹ fail 0`. O Revisor confere também a saída do Passo 4.

---

# Etapa 3 — Serviço, rotas e integração

### Task 5: Serviço da agenda

**Arquivos:**
- Criar: `backend/src/agenda/servico.ts`
- Teste: `backend/test/agenda-servico.test.ts`

- [ ] **Passo 1: escrever o teste que falha**

Crie `backend/test/agenda-servico.test.ts`:

```ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { HORAS_DA_JANELA, rotuloDaHora } from '../src/agenda/janela.js';
import { criarAgendaServico } from '../src/agenda/servico.js';
import { criarAgendaStoreFalso } from './fakes-agenda.js';

const ARTISTA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const TODOS = HORAS_DA_JANELA.map(rotuloDaHora);
const PERIODO = '01/12/2026 até 01/12/2028';

/** Relógio fixo em 01/12/2026 10:00 de São Paulo (13:00 UTC), ajustável por teste. */
function montar(agoraInicial = '2026-12-01T13:00:00Z') {
  let agora = new Date(agoraInicial);
  const store = criarAgendaStoreFalso();
  const consultas: string[] = [];
  const servico = criarAgendaServico({
    store,
    artistaPorSlug: async slug => { consultas.push(slug); return slug === 'ana-artista' ? { usuarioId: ARTISTA } : null; },
    relogio: () => agora,
  });
  return { servico, store, consultas, mudarRelogio: (iso: string) => { agora = new Date(iso); } };
}

function sucesso<T extends { ok: boolean }>(resultado: T): Extract<T, { ok: true }> {
  assert.equal(resultado.ok, true, JSON.stringify(resultado));
  return resultado as Extract<T, { ok: true }>;
}

test('doArtista: todos os dias do mês, status derivado, ordem da janela e editavel', async () => {
  const { servico } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-02', ['00:00', '22:00']));
  sucesso(await servico.aplicarLote(ARTISTA, ['2026-12-03'], 'indisponivel'));
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.equal(agenda.mes, '2026-12');
  assert.equal(agenda.hoje, '2026-12-01');
  assert.deepEqual(agenda.limites, { primeiroMes: '2026-12', ultimoMes: '2028-12' });
  assert.equal(agenda.dias.length, 31);
  assert.deepEqual(agenda.dias[0], { data: '2026-12-01', status: 'disponivel', bloqueados: [], editavel: true });
  assert.deepEqual(agenda.dias[1], { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00', '00:00'], editavel: true });
  assert.deepEqual(agenda.dias[2], { data: '2026-12-03', status: 'indisponivel', bloqueados: TODOS, editavel: true });
});

test('doArtista: dias passados aparecem com os bloqueios e editavel false', async () => {
  const { servico, mudarRelogio } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-02', ['22:00']));
  mudarRelogio('2026-12-15T13:00:00Z');
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.deepEqual(agenda.dias[1], { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00'], editavel: false });
  assert.equal(agenda.dias[13]?.editavel, false); // 14/12
  assert.equal(agenda.dias[14]?.editavel, true); // 15/12, hoje
});

test('doArtista: mês inválido ou fora dos limites', async () => {
  const { servico } = montar();
  assert.deepEqual(await servico.doArtista(ARTISTA, '2026-13'), { ok: false, motivo: 'mes_invalido', detalhe: '2026-13' });
  assert.deepEqual(await servico.doArtista(ARTISTA, '2026-11'), { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028' });
  assert.deepEqual(await servico.doArtista(ARTISTA, '2029-01'), { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028' });
  sucesso(await servico.doArtista(ARTISTA, '2028-12'));
});

test('salvarDia: substitui, lista vazia libera e recusa horas e datas inválidas sem gravar', async () => {
  const { servico, store } = montar();
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-10', ['22:00', '23:00']));
  const trocado = sucesso(await servico.salvarDia(ARTISTA, '2026-12-10', ['06:00']));
  assert.deepEqual(trocado.dia, { data: '2026-12-10', status: 'parcial', bloqueados: ['06:00'], editavel: true });
  const liberado = sucesso(await servico.salvarDia(ARTISTA, '2026-12-10', []));
  assert.deepEqual(liberado.dia, { data: '2026-12-10', status: 'disponivel', bloqueados: [], editavel: true });
  const tudo = sucesso(await servico.salvarDia(ARTISTA, '2026-12-11', [...TODOS].reverse()));
  assert.deepEqual(tudo.dia.bloqueados, TODOS);
  assert.equal(tudo.dia.status, 'indisponivel');

  const gravacoes = store.gravacoes;
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-12-10', ['22:00', '22:00']), { ok: false, motivo: 'hora_repetida', detalhe: '22:00' });
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-12-10', ['05:00']), { ok: false, motivo: 'hora_invalida', detalhe: '05:00' });
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-12-10', ['6:00']), { ok: false, motivo: 'hora_invalida', detalhe: '6:00' });
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-02-30', []), { ok: false, motivo: 'data_invalida', detalhe: '2026-02-30' });
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-11-30', []), { ok: false, motivo: 'data_fora', detalhe: PERIODO });
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2028-12-02', []), { ok: false, motivo: 'data_fora', detalhe: PERIODO });
  assert.equal(store.gravacoes, gravacoes, 'nenhuma recusa pode gravar');
  sucesso(await servico.salvarDia(ARTISTA, '2028-12-01', ['04:00']));
});

test('virada às 05:00: às 02:00 de 02/12 o dia 01/12 ainda é editável e público; às 05:00, não', async () => {
  const { servico, mudarRelogio } = montar('2026-12-02T05:00:00Z'); // 02:00 em SP
  sucesso(await servico.salvarDia(ARTISTA, '2026-12-01', ['00:00']));
  assert.equal(sucesso(await servico.publica('ana-artista', '2026-12')).agenda.dias[0]?.data, '2026-12-01'); // ainda público
  mudarRelogio('2026-12-02T08:00:00Z'); // 05:00 em SP
  assert.equal(sucesso(await servico.publica('ana-artista', '2026-12')).agenda.dias[0]?.data, '2026-12-02');
  assert.deepEqual(await servico.salvarDia(ARTISTA, '2026-12-01', []), { ok: false, motivo: 'data_fora', detalhe: '02/12/2026 até 02/12/2028' });
});

test('aplicarLote: indisponível bloqueia os 23 blocos e disponível libera; resposta em ordem de data', async () => {
  const { servico } = montar();
  const bloqueio = sucesso(await servico.aplicarLote(ARTISTA, ['2026-12-25', '2026-12-24'], 'indisponivel'));
  assert.deepEqual(bloqueio.dias, [
    { data: '2026-12-24', status: 'indisponivel', bloqueados: TODOS, editavel: true },
    { data: '2026-12-25', status: 'indisponivel', bloqueados: TODOS, editavel: true },
  ]);
  const liberacao = sucesso(await servico.aplicarLote(ARTISTA, ['2026-12-24'], 'disponivel'));
  assert.deepEqual(liberacao.dias, [{ data: '2026-12-24', status: 'disponivel', bloqueados: [], editavel: true }]);
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.equal(agenda.dias[24]?.status, 'indisponivel'); // 25/12 continua bloqueado
});

test('aplicarLote é tudo ou nada: a primeira data com problema, na ordem enviada, e nada gravado', async () => {
  const { servico, store } = montar();
  assert.deepEqual(await servico.aplicarLote(ARTISTA, ['2026-12-10', '2026-11-30', '2026-12-11'], 'indisponivel'),
    { ok: false, motivo: 'data_fora', detalhe: PERIODO });
  assert.deepEqual(await servico.aplicarLote(ARTISTA, ['2026-12-10', 'xx', '2026-11-30'], 'indisponivel'),
    { ok: false, motivo: 'data_invalida', detalhe: 'xx' });
  assert.deepEqual(await servico.aplicarLote(ARTISTA, ['2026-12-10', '2026-12-10'], 'indisponivel'),
    { ok: false, motivo: 'data_repetida', detalhe: '10/12/2026' });
  assert.equal(store.gravacoes, 0);
  const { agenda } = sucesso(await servico.doArtista(ARTISTA, '2026-12'));
  assert.ok(agenda.dias.every(dia => dia.status === 'disponivel'));
});

test('publica: mês antes do artista, slug inválido sem consulta, nao_encontrado e só de hoje ao horizonte', async () => {
  const { servico, consultas, mudarRelogio } = montar();
  assert.deepEqual(await servico.publica('outro', '2026-13'), { ok: false, motivo: 'mes_invalido', detalhe: '2026-13' });
  assert.deepEqual(await servico.publica('outro', '2026-11'), { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028' });
  assert.deepEqual(consultas, [], 'mês ruim não consulta o artista');
  assert.deepEqual(await servico.publica('Ana', '2026-12'), { ok: false, motivo: 'nao_encontrado' });
  assert.deepEqual(consultas, [], 'slug fora do formato não consulta o artista');
  assert.deepEqual(await servico.publica('outro', '2026-12'), { ok: false, motivo: 'nao_encontrado' });

  sucesso(await servico.salvarDia(ARTISTA, '2026-12-20', ['22:00']));
  mudarRelogio('2026-12-15T13:00:00Z');
  const { agenda } = sucesso(await servico.publica('ana-artista', '2026-12'));
  assert.equal(agenda.hoje, '2026-12-15');
  assert.equal(agenda.dias.length, 17); // 15 a 31/12
  assert.equal(agenda.dias[0]?.data, '2026-12-15');
  assert.deepEqual(agenda.dias[5], { data: '2026-12-20', status: 'parcial', bloqueados: ['22:00'] });
  assert.ok(agenda.dias.every(dia => !('editavel' in dia)));
  const ultimo = sucesso(await servico.publica('ana-artista', '2028-12'));
  assert.equal(ultimo.agenda.dias.length, 15); // 01 a 15/12/2028 (horizonte)
  assert.equal(ultimo.agenda.dias.at(-1)?.data, '2028-12-15');
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd backend && node --import tsx --test test/agenda-servico.test.ts`
Esperado: FAIL, com erro de módulo não encontrado (`servico.js`).

- [ ] **Passo 3: implementar**

Crie `backend/src/agenda/servico.ts`:

```ts
import { slugValido } from '../portfolio/slug.js';
import { dataBr, dataValida, diasDoMes, editavel, hojeDaAgenda, horizonte, limitesDeMes, mesBr, mesValido } from './datas.js';
import { horaDoRotulo, ordenarHoras, rotuloDaHora, statusDoDia } from './janela.js';
import type { AgendaServico, AgendaStore, Bloqueio, DiaDoArtista, ErroData, ErroMes, Falha } from './tipos.js';

interface Dependencias {
  store: AgendaStore;
  /** Regra de exposição do portfólio (exposto, ativo, papel artista; aceita slug antigo). null em qualquer outro caso. */
  artistaPorSlug(slug: string): Promise<{ usuarioId: string } | null>;
  relogio?: () => Date;
}

export function criarAgendaServico({ store, artistaPorSlug, relogio = () => new Date() }: Dependencias): AgendaServico {
  /** Dias sem bloqueio ficam disponíveis (D1); os rótulos seguem a ordem da janela. */
  function montarDias(datas: string[], bloqueios: Bloqueio[], hoje: string): DiaDoArtista[] {
    const porData = new Map<string, number[]>();
    for (const { data, hora } of bloqueios) porData.set(data, [...(porData.get(data) ?? []), hora]);
    return datas.map(data => {
      const horas = ordenarHoras(porData.get(data) ?? []);
      return { data, status: statusDoDia(horas.length), bloqueados: horas.map(rotuloDaHora), editavel: editavel(data, hoje) };
    });
  }

  function erroDeMes(mes: string, hoje: string): Falha<ErroMes> | null {
    if (!mesValido(mes)) return { ok: false, motivo: 'mes_invalido', detalhe: mes };
    const { primeiroMes, ultimoMes } = limitesDeMes(hoje);
    if (mes < primeiroMes || mes > ultimoMes) return { ok: false, motivo: 'mes_fora', detalhe: `${mesBr(primeiroMes)} a ${mesBr(ultimoMes)}` };
    return null;
  }

  function erroDeData(data: string, hoje: string): Falha<ErroData> | null {
    if (!dataValida(data)) return { ok: false, motivo: 'data_invalida', detalhe: data };
    if (!editavel(data, hoje)) return { ok: false, motivo: 'data_fora', detalhe: `${dataBr(hoje)} até ${dataBr(horizonte(hoje))}` };
    return null;
  }

  async function diasDoArtista(usuarioId: string, mes: string, hoje: string) {
    const datas = diasDoMes(mes);
    const primeira = `${mes}-01`;
    return montarDias(datas, await store.listarBloqueios(usuarioId, primeira, datas.at(-1) ?? primeira), hoje);
  }

  return {
    async doArtista(usuarioId, mes) {
      const hoje = hojeDaAgenda(relogio());
      const erro = erroDeMes(mes, hoje);
      if (erro) return erro;
      return { ok: true, agenda: { mes, hoje, limites: limitesDeMes(hoje), dias: await diasDoArtista(usuarioId, mes, hoje) } };
    },

    async publica(slug, mes) {
      const hoje = hojeDaAgenda(relogio());
      // O mês vem antes do artista: esse erro independe dele e não revela se ele existe.
      const erro = erroDeMes(mes, hoje);
      if (erro) return erro;
      const artista = slugValido(slug) ? await artistaPorSlug(slug) : null;
      if (!artista) return { ok: false, motivo: 'nao_encontrado' };
      // O público vê o mesmo período editável: de hoje até o horizonte (D11). Dias passados são omitidos.
      const dias = (await diasDoArtista(artista.usuarioId, mes, hoje))
        .filter(dia => dia.editavel)
        .map(({ data, status, bloqueados }) => ({ data, status, bloqueados }));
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
      const [dia] = montarDias([data], await store.listarBloqueios(usuarioId, data, data), hoje);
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
      const primeira = ordenadas[0];
      const ultima = ordenadas.at(-1);
      if (!primeira || !ultima) return { ok: true, dias: [] };
      await store.aplicarLote(usuarioId, ordenadas, acao);
      return { ok: true, dias: montarDias(ordenadas, await store.listarBloqueios(usuarioId, primeira, ultima), hoje) };
    },
  };
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `cd backend && node --import tsx --test test/agenda-servico.test.ts && npm run typecheck`
Esperado: `ℹ pass 8`, `ℹ fail 0` e typecheck sem erros.

**Arquivos criados:** `backend/src/agenda/servico.ts`, `backend/test/agenda-servico.test.ts`.

---

### Task 6: Rotas HTTP, integração no `server.ts` e roteador

**Arquivos:**
- Criar: `backend/src/agenda/rotas.ts`
- Modificar: `backend/src/server.ts`
- Modificar: `backend/test/roteador.test.ts`
- Teste: `backend/test/agenda-http.test.ts`

- [ ] **Passo 1: caracterizar o roteador**

Em `backend/test/roteador.test.ts`, logo depois do teste `'roteador: /artistas/:slug'`, acrescente:

```ts
test('roteador: /artistas/:slug/agenda/:mes não colide com /artistas/:slug', () => {
  const pagina = async () => {};
  const agenda = async () => {};
  const encontrar = criarRoteador([['/artistas/:slug', { GET: pagina }], ['/artistas/:slug/agenda/:mes', { GET: agenda }]]);
  assert.equal(encontrar('/artistas/joao-silva')?.metodos.GET, pagina);
  const rota = encontrar('/artistas/joao-silva/agenda/2026-12');
  assert.equal(rota?.metodos.GET, agenda);
  assert.deepEqual(rota?.parametros, { slug: 'joao-silva', mes: '2026-12' });
  for (const caminho of ['/artistas/joao-silva/agenda', '/artistas/joao-silva/agenda/', '/artistas/joao-silva/agenda/2026-12/x']) {
    assert.equal(encontrar(caminho), null, caminho);
  }
});
```

- [ ] **Passo 2: escrever o teste HTTP que falha**

Crie `backend/test/agenda-http.test.ts`:

```ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { criarAgendaServico } from '../src/agenda/servico.js';
import type { AuthHttp, UsuarioPublico } from '../src/auth/tipos.js';
import { createHandler } from '../src/server.js';
import { criarAgendaStoreFalso } from './fakes-agenda.js';

// Sessões fixas: estes testes cobrem a agenda, não o login.
const ARTISTA = '0f8fad5b-d9cb-469f-a165-70867728950e';
const SESSOES: Record<string, UsuarioPublico> = {
  ['a'.repeat(43)]: { id: ARTISTA, nome: 'Ana Artista', email: 'ana@teste.example', papel: 'artista' },
  ['b'.repeat(43)]: { id: '6c2e7a10-1b2c-4d3e-8f40-000000000002', nome: 'Caio', email: 'caio@teste.example', papel: 'contratante' },
  ['c'.repeat(43)]: { id: '6c2e7a10-1b2c-4d3e-8f40-000000000003', nome: 'Admin', email: 'admin@teste.example', papel: 'admin' },
};
const cookie = (letra: 'a' | 'b' | 'c') => `__Host-primeshow_sessao=${letra.repeat(43)}`;
const auth: AuthHttp = {
  registrar: async () => { throw new Error('não usado'); },
  entrar: async () => { throw new Error('não usado'); },
  sair: async () => {},
  validarSessao: async token => SESSOES[token] ?? null,
};
const MSG_LOTE = 'Envie de 1 a 62 datas e a ação "indisponivel" ou "disponivel".';
const MSG_DIA = 'Envie { "bloqueados": [...] } com até 23 horários.';
const MSG_PERIODO = 'Só é possível alterar datas de 01/12/2026 até 01/12/2028.';

async function iniciar() {
  const consultas: string[] = [];
  const servico = criarAgendaServico({
    store: criarAgendaStoreFalso(),
    artistaPorSlug: async slug => { consultas.push(slug); return slug === 'ana-artista' ? { usuarioId: ARTISTA } : null; },
    relogio: () => new Date('2026-12-01T13:00:00Z'), // 10:00 em São Paulo
  });
  const server = createServer(createHandler({ auth, agenda: { servico } }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const pedir = (metodo: string, caminho: string, opcoes: { cookie?: string; json?: unknown; corpo?: string; tipo?: string } = {}) => {
    const headers: Record<string, string> = opcoes.cookie ? { Cookie: opcoes.cookie } : {};
    let body: string | undefined;
    if (opcoes.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opcoes.json); }
    if (opcoes.corpo !== undefined) { headers['Content-Type'] = opcoes.tipo ?? 'application/json'; body = opcoes.corpo; }
    return fetch(base + caminho, { method: metodo, headers, body });
  };
  const fechar = async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  };
  return { pedir, fechar, consultas };
}
const erroDe = async (resposta: Response) => ((await resposta.json()) as { erro: string }).erro;
type DiaJson = { data: string; status: string; bloqueados: string[]; editavel?: boolean };

test('agenda HTTP: 401 sem sessão e 403 para contratante e admin', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const rotas: Array<[string, string, unknown]> = [
    ['GET', '/agenda/2026-12', undefined],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: [] }],
    ['POST', '/agenda/lote', { datas: ['2026-12-10'], acao: 'indisponivel' }],
  ];
  for (const [metodo, caminho, json] of rotas) {
    const semSessao = await pedir(metodo, caminho, { json });
    assert.equal(semSessao.status, 401, caminho);
    assert.equal(await erroDe(semSessao), 'Faça login para continuar.');
    for (const letra of ['b', 'c'] as const) {
      const outroPapel = await pedir(metodo, caminho, { json, cookie: cookie(letra) });
      assert.equal(outroPapel.status, 403, `${caminho} (${letra})`);
      assert.equal(await erroDe(outroPapel), 'Acesso restrito.');
    }
  }
});

test('agenda HTTP: mês do artista, salvar dia e lote (o lote não cai em /agenda/:mes)', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const a = cookie('a');
  const mes = await pedir('GET', '/agenda/2026-12', { cookie: a });
  assert.equal(mes.status, 200);
  assert.equal(mes.headers.get('cache-control'), 'no-store');
  const agenda = await mes.json() as { mes: string; hoje: string; limites: unknown; dias: DiaJson[] };
  assert.equal(agenda.mes, '2026-12');
  assert.equal(agenda.hoje, '2026-12-01');
  assert.deepEqual(agenda.limites, { primeiroMes: '2026-12', ultimoMes: '2028-12' });
  assert.equal(agenda.dias.length, 31);
  assert.ok(agenda.dias.every(dia => dia.status === 'disponivel' && dia.editavel === true));

  const dia = await pedir('PUT', '/agenda/dias/2026-12-02', { cookie: a, json: { bloqueados: ['00:00', '22:00'] } });
  assert.equal(dia.status, 200);
  assert.deepEqual(await dia.json(), { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00', '00:00'], editavel: true });

  const lote = await pedir('POST', '/agenda/lote', { cookie: a, json: { datas: ['2026-12-11', '2026-12-10'], acao: 'indisponivel' } });
  assert.equal(lote.status, 200);
  const { dias } = await lote.json() as { dias: DiaJson[] };
  assert.deepEqual(dias.map(d => [d.data, d.status, d.bloqueados.length]), [['2026-12-10', 'indisponivel', 23], ['2026-12-11', 'indisponivel', 23]]);

  const liberar = await pedir('POST', '/agenda/lote', { cookie: a, json: { datas: ['2026-12-10'], acao: 'disponivel' } });
  assert.equal(liberar.status, 200);
  const depois = await (await pedir('GET', '/agenda/2026-12', { cookie: a })).json() as { dias: DiaJson[] };
  assert.deepEqual(depois.dias.slice(9, 11).map(d => d.status), ['disponivel', 'indisponivel']);
});
```

Continue o mesmo arquivo com os testes de erro e da rota pública:

```ts
test('agenda HTTP: 400 com as mensagens da Spec e lote tudo ou nada', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const a = cookie('a');
  const casos: Array<[string, string, unknown, string]> = [
    ['GET', '/agenda/2026-13', undefined, 'Mês inválido. Use o formato AAAA-MM.'],
    ['GET', '/agenda/2026-11', undefined, 'Mês fora do período da agenda (de 12/2026 a 12/2028).'],
    ['PUT', '/agenda/dias/2026-02-30', { bloqueados: [] }, 'Data inválida: 2026-02-30. Use o formato AAAA-MM-DD.'],
    ['PUT', '/agenda/dias/2026-11-30', { bloqueados: [] }, MSG_PERIODO],
    ['PUT', '/agenda/dias/2028-12-02', { bloqueados: [] }, MSG_PERIODO],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: ['05:00'] }, 'Horário inválido: 05:00. Use HH:00 entre 06:00 e 04:00; 05:00 não existe.'],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: ['22:00', '22:00'] }, 'Horário repetido: 22:00.'],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: [], extra: true }, MSG_DIA],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: '22:00' }, MSG_DIA],
    ['PUT', '/agenda/dias/2026-12-10', { bloqueados: Array(24).fill('06:00') }, MSG_DIA],
    ['POST', '/agenda/lote', { datas: [], acao: 'indisponivel' }, MSG_LOTE],
    ['POST', '/agenda/lote', { datas: Array(63).fill('2026-12-10'), acao: 'indisponivel' }, MSG_LOTE],
    ['POST', '/agenda/lote', { datas: ['2026-12-10'], acao: 'bloquear' }, MSG_LOTE],
    ['POST', '/agenda/lote', { datas: ['2026-12-10'], acao: 'indisponivel', extra: 1 }, MSG_LOTE],
    ['POST', '/agenda/lote', { datas: ['2026-12-10', '2026-12-10'], acao: 'indisponivel' }, 'Data repetida: 10/12/2026.'],
    ['POST', '/agenda/lote', { datas: ['2026-12-10', '2026-11-30', 'xx'], acao: 'indisponivel' }, MSG_PERIODO],
    ['POST', '/agenda/lote', { datas: ['2026-12-10', 'xx'], acao: 'indisponivel' }, 'Data inválida: xx. Use o formato AAAA-MM-DD.'],
  ];
  for (const [metodo, caminho, json, mensagem] of casos) {
    const resposta = await pedir(metodo, caminho, { cookie: a, json });
    assert.equal(resposta.status, 400, `${metodo} ${caminho} ${JSON.stringify(json)}`);
    assert.equal(await erroDe(resposta), mensagem);
  }
  const mes = await (await pedir('GET', '/agenda/2026-12', { cookie: a })).json() as { dias: DiaJson[] };
  assert.ok(mes.dias.every(dia => dia.status === 'disponivel'), 'nenhuma recusa pode ter gravado');
});

test('agenda HTTP: 415 sem JSON e 413 acima de 8 KB', async t => {
  const { pedir, fechar } = await iniciar();
  t.after(fechar);
  const a = cookie('a');
  const texto = await pedir('PUT', '/agenda/dias/2026-12-10', { cookie: a, corpo: '{"bloqueados":[]}', tipo: 'text/plain' });
  assert.equal(texto.status, 415);
  const grande = await pedir('POST', '/agenda/lote', { cookie: a, corpo: JSON.stringify({ datas: ['x'.repeat(9000)], acao: 'indisponivel' }) });
  assert.equal(grande.status, 413);
});

test('agenda HTTP pública: 404 sem revelar, mês antes do artista e sem dados internos', async t => {
  const { pedir, fechar, consultas } = await iniciar();
  t.after(fechar);
  assert.equal((await pedir('PUT', '/agenda/dias/2026-12-02', { cookie: cookie('a'), json: { bloqueados: ['22:00'] } })).status, 200);

  const publica = await pedir('GET', '/artistas/ana-artista/agenda/2026-12');
  assert.equal(publica.status, 200);
  const texto = await publica.text();
  for (const proibido of ['@', ARTISTA, 'editavel', 'usuario']) assert.equal(texto.includes(proibido), false, proibido);
  const agenda = JSON.parse(texto) as { hoje: string; dias: DiaJson[] };
  assert.equal(agenda.hoje, '2026-12-01');
  assert.equal(agenda.dias.length, 31);
  assert.deepEqual(agenda.dias[1], { data: '2026-12-02', status: 'parcial', bloqueados: ['22:00'] });

  for (const caminho of ['/artistas/outro/agenda/2026-12', '/artistas/Ana/agenda/2026-12']) {
    const naoEncontrado = await pedir('GET', caminho);
    assert.equal(naoEncontrado.status, 404, caminho);
    assert.equal(await erroDe(naoEncontrado), 'Artista não encontrado.');
  }
  assert.equal(consultas.includes('Ana'), false, 'slug fora do formato não consulta o artista');

  const antes = consultas.length;
  const mesRuim = await pedir('GET', '/artistas/outro/agenda/2026-13');
  assert.equal(mesRuim.status, 400);
  assert.equal(await erroDe(mesRuim), 'Mês inválido. Use o formato AAAA-MM.');
  const mesFora = await pedir('GET', '/artistas/outro/agenda/2026-11');
  assert.equal(mesFora.status, 400);
  assert.equal(consultas.length, antes, 'erro de mês não consulta o artista');
});
```

- [ ] **Passo 3: rodar e ver falhar**

Run: `cd backend && node --import tsx --test test/agenda-http.test.ts test/roteador.test.ts`
Esperado: `roteador.test.ts` passa (só caracteriza o roteador). `agenda-http.test.ts` FAIL: sem a dependência `agenda` no `createHandler`, as rotas respondem 404 `Rota não encontrada.`

- [ ] **Passo 4: criar as rotas**

Crie `backend/src/agenda/rotas.ts`:

```ts
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { exigirSessao } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { json, lerCorpoJson } from '../http.js';
import type { Manipulador, Metodos } from '../roteador.js';
import { TOTAL_DE_BLOCOS } from './janela.js';
import type { AgendaServico, ErroData, ErroMes, Falha } from './tipos.js';

const MAX_DATAS_NO_LOTE = 62;
const DiaSchema = z.strictObject({ bloqueados: z.array(z.string()).max(TOTAL_DE_BLOCOS) });
const LoteSchema = z.strictObject({
  datas: z.array(z.string()).min(1).max(MAX_DATAS_NO_LOTE),
  acao: z.enum(['indisponivel', 'disponivel']),
});

type Motivo = ErroMes | ErroData | 'hora_invalida' | 'hora_repetida' | 'data_repetida';
const MENSAGENS: Record<Motivo, (detalhe: string) => string> = {
  mes_invalido: () => 'Mês inválido. Use o formato AAAA-MM.',
  mes_fora: periodo => `Mês fora do período da agenda (de ${periodo}).`,
  data_invalida: texto => `Data inválida: ${texto}. Use o formato AAAA-MM-DD.`,
  data_fora: periodo => `Só é possível alterar datas de ${periodo}.`,
  hora_invalida: rotulo => `Horário inválido: ${rotulo}. Use HH:00 entre 06:00 e 04:00; 05:00 não existe.`,
  hora_repetida: rotulo => `Horário repetido: ${rotulo}.`,
  data_repetida: data => `Data repetida: ${data}.`,
};
const recusar = (response: ServerResponse, falha: Falha<Motivo>) => json(response, 400, { erro: MENSAGENS[falha.motivo](falha.detalhe) });

export function rotasDaAgenda(auth: AuthHttp, agenda: AgendaServico): Array<[string, Metodos]> {
  // O usuarioId vem sempre da sessão: nenhuma rota recebe o id do artista.
  const artista = (request: IncomingMessage, response: ServerResponse) => exigirSessao(auth, request, response, 'artista');

  const verMes: Manipulador = async (request, response, parametros) => {
    const usuario = await artista(request, response);
    if (!usuario) return;
    const resultado = await agenda.doArtista(usuario.id, parametros.mes ?? '');
    if (!resultado.ok) return recusar(response, resultado);
    json(response, 200, resultado.agenda);
  };

  const salvarDia: Manipulador = async (request, response, parametros) => {
    const usuario = await artista(request, response);
    if (!usuario) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = DiaSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Envie { "bloqueados": [...] } com até 23 horários.' });
    const resultado = await agenda.salvarDia(usuario.id, parametros.data ?? '', dados.data.bloqueados);
    if (!resultado.ok) return recusar(response, resultado);
    json(response, 200, resultado.dia);
  };

  const aplicarLote: Manipulador = async (request, response) => {
    const usuario = await artista(request, response);
    if (!usuario) return;
    const corpo = await lerCorpoJson(request, response);
    if (!corpo.ok) return;
    const dados = LoteSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Envie de 1 a 62 datas e a ação "indisponivel" ou "disponivel".' });
    const resultado = await agenda.aplicarLote(usuario.id, dados.data.datas, dados.data.acao);
    if (!resultado.ok) return recusar(response, resultado);
    json(response, 200, { dias: resultado.dias });
  };

  const agendaPublica: Manipulador = async (_request, response, parametros) => {
    const resultado = await agenda.publica(parametros.slug ?? '', parametros.mes ?? '');
    if (!resultado.ok) {
      if (resultado.motivo === 'nao_encontrado') return json(response, 404, { erro: 'Artista não encontrado.' });
      return recusar(response, resultado);
    }
    json(response, 200, resultado.agenda);
  };

  return [
    // '/agenda/lote' ANTES de '/agenda/:mes': o roteador casa pelo caminho sem olhar o método.
    // Invertida, POST /agenda/lote cairia em /agenda/:mes e receberia 405.
    ['/agenda/lote', { POST: aplicarLote }],
    ['/agenda/dias/:data', { PUT: salvarDia }],
    ['/agenda/:mes', { GET: verMes }],
    ['/artistas/:slug/agenda/:mes', { GET: agendaPublica }],
  ];
}
```

- [ ] **Passo 5: integrar no `server.ts`**

Em `backend/src/server.ts`:

1. Depois de `import type { PerfilServico } from './perfil/tipos.js';`, acrescente:

```ts
import { rotasDaAgenda } from './agenda/rotas.js';
import { criarAgendaServico } from './agenda/servico.js';
import { createAgendaStore } from './agenda/store.js';
import type { AgendaServico } from './agenda/tipos.js';
```

2. Na interface `Dependencias`, depois da linha `perfil?: { servico: PerfilServico; armazenamento: Armazenamento; limiteFotos?: Limitador };`, acrescente:

```ts
  /** Sem isto, as rotas da agenda não existem (404). */
  agenda?: { servico: AgendaServico };
```

3. Em `createHandler`, depois do bloco `if (deps.perfil) { ... }`, acrescente:

```ts
  if (deps.agenda) rotas.push(...rotasDaAgenda(deps.auth, deps.agenda.servico));
```

4. Em `startServer`, depois de `const portfolioStore = createPortfolioStore(pool);`, acrescente:

```ts
  const agendaStore = createAgendaStore(pool);
```

5. No mesmo `try`, logo depois de `await authStore.initialize();`, acrescente:

```ts
    await agendaStore.initialize(); // depois do auth: a FK aponta para primeshow.usuarios
```

6. Logo depois da declaração `const perfil = { servico: criarPerfilServico({ ... }), armazenamento };` (antes do `try { await portfolio.servico.preencherSlugs(); }`), acrescente:

```ts
  // A exposição pública da agenda segue a mesma regra da página do artista (um lugar só).
  const agenda = { servico: criarAgendaServico({ store: agendaStore, artistaPorSlug: slug => portfolioStore.artistaPorSlug(slug) }) };
```

7. Troque a linha do `createServer` por:

```ts
  const server = createServer(tls, createHandler({ auth, research, saveReport: reports.save, segredoProxy, portfolio, perfil, prospeccao, agenda }));
```

- [ ] **Passo 6: rodar e ver passar**

Run: `cd backend && node --import tsx --test test/agenda-http.test.ts test/roteador.test.ts && npm run typecheck && npm test`
Esperado: os dois arquivos passam (`agenda-http`: `ℹ pass 5`), typecheck sem erros e a suíte inteira com `ℹ fail 0` (o teste PG continua pulado).

**Arquivos criados ou alterados:** `backend/src/agenda/rotas.ts`, `backend/src/server.ts`, `backend/test/roteador.test.ts`, `backend/test/agenda-http.test.ts`.

**Fim da Etapa 3.** O Revisor confere no `server.ts` a ordem de inicialização (auth antes da agenda), a injeção de `portfolioStore.artistaPorSlug` e a ordem das rotas.

---

# Etapa 4 — Porteiro e lib do frontend

### Task 7: Porteiro e proxy (`rotas-api.mjs`)

**Arquivos:**
- Modificar: `frontend/rotas-api.mjs`
- Teste: `frontend/test/rotas-api.test.mjs`

- [ ] **Passo 1: escrever o teste que falha**

No fim de `frontend/test/rotas-api.test.mjs`, acrescente (os imports do topo já trazem `areaRestrita`, `destinoComConsulta`, `encontrarRotaApi` e `paginaPublica`):

```js
test("agenda: rotas, métodos, destinos e sem query string", () => {
  for (const [caminho, destino, metodos] of [
    ["/api/agenda/2026-12", "/agenda/2026-12", ["GET"]],
    ["/api/agenda/dias/2026-12-01", "/agenda/dias/2026-12-01", ["PUT"]],
    ["/api/agenda/lote", "/agenda/lote", ["POST"]],
    ["/api/artistas/joao-silva/agenda/2026-12", "/artistas/joao-silva/agenda/2026-12", ["GET"]],
  ]) {
    const encontrada = encontrarRotaApi(caminho);
    assert.equal(encontrada?.destino, destino, caminho);
    assert.deepEqual(encontrada?.rota.metodos, metodos, caminho);
    assert.equal(destinoComConsulta(encontrada, new URLSearchParams("mes=2027-01")), destino, caminho);
  }
});

test("agenda: parâmetros fora do formato e segmentos extras não casam", () => {
  for (const caminho of [
    "/api/agenda/2026-13", "/api/agenda/2026-00", "/api/agenda/26-12", "/api/agenda/2026-1", "/api/agenda/2026-12-01",
    "/api/agenda/dias/2026-12-1", "/api/agenda/dias/2026-12-32", "/api/agenda/dias/2026-13-01", "/api/agenda/dias/2026-12-01/x",
    "/api/agenda", "/api/agenda/dias", "/api/agenda/lote/x",
    "/api/artistas/Joao/agenda/2026-12", "/api/artistas/joao-silva/agenda/2026-13", "/api/artistas/joao-silva/agenda",
  ]) assert.equal(encontrarRotaApi(caminho), null, caminho);
});

test("agenda: área restrita só do artista, no prefixo completo", () => {
  assert.deepEqual(areaRestrita("/agenda")?.papeis, ["artista"]);
  assert.deepEqual(areaRestrita("/agenda/x")?.papeis, ["artista"]);
  assert.equal(areaRestrita("/agendas"), null);
  assert.equal(paginaPublica("/agenda"), false);
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd frontend && npm test`
Esperado: FAIL nos três testes novos (as rotas não existem e `areaRestrita("/agenda")` é `null`). Os testes antigos passam.

- [ ] **Passo 3: implementar**

Em `frontend/rotas-api.mjs`:

1. Troque o bloco dos parâmetros:

```js
/** Parâmetros aceitos nos padrões e a validação de cada um. */
const UF = /^[A-Z]{2}$/;
const PARAMETROS = { ":id": (valor) => UUID.test(valor), ":slug": slugValido, ":uf": (valor) => UF.test(valor) };
```

por:

```js
/** Parâmetros aceitos nos padrões e a validação de cada um. */
const UF = /^[A-Z]{2}$/;
/** Agenda: só o formato. Se a data existe (ex.: 2026-02-30) e o período permitido, quem decide é o backend. */
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const PARAMETROS = {
  ":id": (valor) => UUID.test(valor),
  ":slug": slugValido,
  ":uf": (valor) => UF.test(valor),
  ":mes": (valor) => MES.test(valor),
  ":data": (valor) => DATA.test(valor),
};
```

2. Atualize o comentário de `ROTAS_API` para: `` `:id` só aceita UUID; `:slug`, só o formato de slug; `:uf`, só duas letras maiúsculas; `:mes`, AAAA-MM; `:data`, AAAA-MM-DD. ``

3. Em `ROTAS_API`, depois da linha `{ padrao: "/api/midias/:id", ... }`, acrescente:

```js
  // Agenda do artista. "/api/agenda/lote" vem antes de ":mes" por clareza ("lote" também não casa com :mes).
  { padrao: "/api/agenda/lote", metodos: ["POST"], destino: "/agenda/lote" },
  { padrao: "/api/agenda/dias/:data", metodos: ["PUT"], destino: "/agenda/dias/:data" },
  { padrao: "/api/agenda/:mes", metodos: ["GET"], destino: "/agenda/:mes" },
  { padrao: "/api/artistas/:slug/agenda/:mes", metodos: ["GET"], destino: "/artistas/:slug/agenda/:mes" },
```

4. Em `AREAS_RESTRITAS`, depois de `{ prefixo: "/portfolio", papeis: ["artista"] },`, acrescente:

```js
  { prefixo: "/agenda", papeis: ["artista"] },
```

- [ ] **Passo 4: rodar e ver passar**

Run: `cd frontend && node --check rotas-api.mjs && echo "sintaxe ok" && npm test`
Esperado: `sintaxe ok` e todos os testes passando (número de referência + 3), `ℹ fail 0`.

**Arquivos alterados:** `frontend/rotas-api.mjs`, `frontend/test/rotas-api.test.mjs`.

---

### Task 8: Código compartilhado da agenda (`lib/agenda.ts`)

**Arquivos:**
- Criar: `frontend/lib/agenda.ts`
- Teste: `frontend/test/agenda.test.mjs`

O teste importa o `.ts` direto: o Node remove os tipos sozinho a partir do 22.18 (a máquina tem o 26). O arquivo só usa sintaxe apagável (anotações, `as const`, `type`), sem `enum` e sem alias `@/`.

- [ ] **Passo 1: escrever o teste que falha**

Crie `frontend/test/agenda.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  agendaDoArtistaSchema, BLOCOS, dataBr, formatarData, mesAnterior, mesAtual, nomeDoMes, proximoMes, rotuloDoBloco, somarDias, textoDoStatus,
} from "../lib/agenda.ts";

test("BLOCOS: 23 rótulos na ordem da janela, sem 05:00", () => {
  assert.equal(BLOCOS.length, 23);
  assert.equal(BLOCOS[0], "06:00");
  assert.equal(BLOCOS[17], "23:00");
  assert.equal(BLOCOS[18], "00:00");
  assert.equal(BLOCOS[22], "04:00");
  assert.equal(BLOCOS.includes("05:00"), false);
});

test("mesAtual usa São Paulo e a mesma virada das 05:00 do backend", () => {
  assert.equal(mesAtual(new Date("2026-12-01T07:59:00Z")), "2026-11"); // 01/12 04:59 em SP: ainda é 30/11 na agenda
  assert.equal(mesAtual(new Date("2026-12-01T08:00:00Z")), "2026-12"); // 01/12 05:00 em SP
  assert.equal(mesAtual(new Date("2027-01-01T06:00:00Z")), "2026-12"); // 01/01 03:00 em SP
  assert.equal(mesAtual(new Date("2026-12-15T13:00:00Z")), "2026-12");
});

test("formatarData e nomeDoMes não deslocam o dia pelo fuso do navegador", () => {
  const anterior = process.env.TZ;
  try {
    process.env.TZ = "America/Sao_Paulo";
    assert.equal(formatarData("2026-12-12"), "sáb., 12/12/2026");
    assert.equal(nomeDoMes("2026-12"), "dezembro de 2026");
  } finally {
    if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior;
  }
  assert.equal(dataBr("2026-12-12"), "12/12/2026");
});

test("rotuloDoBloco indica o fim do bloco e a madrugada do dia seguinte", () => {
  assert.equal(rotuloDoBloco("22:00", "2026-12-12"), "22:00 às 23:00");
  assert.equal(rotuloDoBloco("23:00", "2026-12-12"), "23:00 às 00:00");
  assert.equal(rotuloDoBloco("00:00", "2026-12-12"), "00:00 às 01:00 (madrugada de dom., 13/12/2026)");
  assert.equal(rotuloDoBloco("04:00", "2026-12-31"), "04:00 às 05:00 (madrugada de sex., 01/01/2027)");
});

test("textoDoStatus mostra o status em texto", () => {
  assert.equal(textoDoStatus({ data: "2026-12-12", status: "disponivel", bloqueados: [] }), "Disponível");
  assert.equal(textoDoStatus({ data: "2026-12-12", status: "parcial", bloqueados: ["22:00", "00:00"] }), "Parcial — 2 de 23 horários bloqueados");
  assert.equal(textoDoStatus({ data: "2026-12-12", status: "indisponivel", bloqueados: [...BLOCOS] }), "Indisponível");
});

test("navegação de meses e soma de dias", () => {
  assert.equal(mesAnterior("2027-01"), "2026-12");
  assert.equal(proximoMes("2026-12"), "2027-01");
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDias("2027-03-01", -1), "2027-02-28");
});

test("schema do artista recusa rótulo fora da janela", () => {
  const base = { mes: "2026-12", hoje: "2026-12-01", limites: { primeiroMes: "2026-12", ultimoMes: "2028-12" } };
  assert.equal(agendaDoArtistaSchema.safeParse({ ...base, dias: [{ data: "2026-12-01", status: "parcial", bloqueados: ["22:00"], editavel: true }] }).success, true);
  assert.equal(agendaDoArtistaSchema.safeParse({ ...base, dias: [{ data: "2026-12-01", status: "parcial", bloqueados: ["05:00"], editavel: true }] }).success, false);
});
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `cd frontend && npm test`
Esperado: FAIL em `agenda.test.mjs` (`ERR_MODULE_NOT_FOUND` para `lib/agenda.ts`). Os outros passam.

- [ ] **Passo 3: implementar**

Crie `frontend/lib/agenda.ts`:

```ts
import { z } from "zod";

/**
 * Os 23 blocos da janela do dia, na ordem canônica (06…23, 00…04; a 05 não existe). Os blocos 00–04 são a
 * madrugada seguinte, mas pertencem à mesma data da agenda. Única cópia no frontend: o E2E compara com a API.
 */
export const BLOCOS = [
  "06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
  "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00",
] as const;

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const mes = z.string().regex(/^\d{4}-\d{2}$/);
const limites = z.object({ primeiroMes: mes, ultimoMes: mes });
export const diaPublicoSchema = z.object({
  data,
  status: z.enum(["disponivel", "parcial", "indisponivel"]),
  bloqueados: z.array(z.enum(BLOCOS)),
});
export const diaDoArtistaSchema = diaPublicoSchema.extend({ editavel: z.boolean() });
export const agendaPublicaSchema = z.object({ mes, hoje: data, limites, dias: z.array(diaPublicoSchema) });
export const agendaDoArtistaSchema = z.object({ mes, hoje: data, limites, dias: z.array(diaDoArtistaSchema) });
export const loteSchema = z.object({ dias: z.array(diaDoArtistaSchema) });
export type DiaPublico = z.infer<typeof diaPublicoSchema>;
export type DiaDoArtista = z.infer<typeof diaDoArtistaSchema>;
export type AgendaPublica = z.infer<typeof agendaPublicaSchema>;
export type AgendaDoArtista = z.infer<typeof agendaDoArtistaSchema>;

const meiaNoiteUtc = (dataIso: string) => new Date(`${dataIso}T00:00:00Z`);
// Sempre em UTC: no fuso do navegador, a meia-noite UTC cairia no dia anterior.
const formatoData = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
const formatoMes = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });
const relogioDeSaoPaulo = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
});

/** "2026-12-12" → "sáb., 12/12/2026". */
export const formatarData = (dataIso: string) => formatoData.format(meiaNoiteUtc(dataIso));
/** "2026-12" → "dezembro de 2026". */
export const nomeDoMes = (mesIso: string) => formatoMes.format(meiaNoiteUtc(`${mesIso}-01`));
/** "2026-12-12" → "12/12/2026". */
export const dataBr = (dataIso: string) => dataIso.split("-").reverse().join("/");

export function somarDias(dataIso: string, dias: number): string {
  const dia = meiaNoiteUtc(dataIso);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

function deslocarMes(mesIso: string, meses: number): string {
  const dia = meiaNoiteUtc(`${mesIso}-01`);
  dia.setUTCMonth(dia.getUTCMonth() + meses);
  return dia.toISOString().slice(0, 7);
}
export const mesAnterior = (mesIso: string) => deslocarMes(mesIso, -1);
export const proximoMes = (mesIso: string) => deslocarMes(mesIso, 1);

/**
 * Mês da data da agenda em São Paulo, com a mesma virada às 05:00 do backend (D3): à 01:00 do dia 1º,
 * a tela abre no mês anterior, que ainda contém o hoje da agenda. Só escolhe o mês inicial da tela;
 * quem decide o que é editável é o backend.
 */
export function mesAtual(agora: Date = new Date()): string {
  const p: Record<string, string> = {};
  for (const { type, value } of relogioDeSaoPaulo.formatToParts(agora)) p[type] = value;
  const hoje = `${p.year}-${p.month}-${p.day}`;
  return (Number(p.hour) < 5 ? somarDias(hoje, -1) : hoje).slice(0, 7);
}

/** "22:00" → "22:00 às 23:00". Os blocos 00–04 citam a madrugada do dia seguinte à data da agenda. */
export function rotuloDoBloco(bloco: string, dataDaAgenda: string): string {
  const hora = Number(bloco.slice(0, 2));
  const texto = `${bloco} às ${String((hora + 1) % 24).padStart(2, "0")}:00`;
  return hora < 5 ? `${texto} (madrugada de ${formatarData(somarDias(dataDaAgenda, 1))})` : texto;
}

export function textoDoStatus(dia: DiaPublico): string {
  if (dia.status === "disponivel") return "Disponível";
  if (dia.status === "indisponivel") return "Indisponível";
  return `Parcial — ${dia.bloqueados.length} de ${BLOCOS.length} horários bloqueados`;
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `cd frontend && npm test && npm run typecheck`
Esperado: todos os testes passando (referência + 3 da Task 7 + 7 de `agenda.test.mjs`), `ℹ fail 0`, e typecheck sem erros.

**Arquivos criados:** `frontend/lib/agenda.ts`, `frontend/test/agenda.test.mjs`.

**Fim da Etapa 4.**

---

# Etapa 5 — Página /agenda e menu

### Task 9: Menu, layout e página privada

**Arquivos:**
- Modificar: `frontend/components/painel-shell.tsx`
- Criar: `frontend/app/agenda/layout.tsx`
- Criar: `frontend/app/agenda/page.tsx`

Os testes automáticos desta tela estão no E2E da Task 11. Aqui a verificação é typecheck, build e conferência manual.

- [ ] **Passo 1: link no menu lateral (só artista)**

Em `frontend/components/painel-shell.tsx`:

1. Troque a importação dos ícones por:

```tsx
import { CalendarDays, Compass, House, Images, LogOut, MicVocal, ShieldCheck, UserRound } from "lucide-react";
```

2. No array `links`, logo depois da linha do Portfólio (`...(usuario?.papel === "artista" ? [{ href: "/portfolio", nome: "Portfólio", icone: Images }] : []),`), acrescente:

```tsx
    ...(usuario?.papel === "artista" ? [{ href: "/agenda", nome: "Agenda", icone: CalendarDays }] : []),
```

Não mexa em mais nada nesse arquivo: ele é estilizado pelo Biel. É a única exceção à regra de não tocar no visual.

- [ ] **Passo 2: layout**

Crie `frontend/app/agenda/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { PainelShell } from "../../components/painel-shell";

// Páginas privadas nunca podem ser guardadas por cache compartilhado (CDN/proxy).
export const dynamic = "force-dynamic";

export default function AgendaLayout({ children }: { children: ReactNode }) {
  return <PainelShell>{children}</PainelShell>;
}
```

- [ ] **Passo 3: página (HTML puro, sem `className` e sem `style`)**

Crie `frontend/app/agenda/page.tsx`:

```tsx
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { chamarApi, jsonInit } from "../../lib/api";
import {
  agendaDoArtistaSchema, BLOCOS, dataBr, diaDoArtistaSchema, formatarData, loteSchema, mesAnterior, mesAtual, nomeDoMes,
  proximoMes, rotuloDoBloco, textoDoStatus, type AgendaDoArtista, type DiaDoArtista,
} from "../../lib/agenda";

type Acao = "indisponivel" | "disponivel";

export default function PaginaAgenda() {
  const [mes, setMes] = useState(() => mesAtual());
  const [agenda, setAgenda] = useState<AgendaDoArtista | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => new Set());
  const [enviandoLote, setEnviandoLote] = useState(false);
  const [erroLote, setErroLote] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [sessaoExpirada, setSessaoExpirada] = useState(false);
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set());
  const [salvando, setSalvando] = useState(false);
  const [erroDia, setErroDia] = useState<string | null>(null);
  const tituloDoDia = useRef<HTMLHeadingElement>(null);

  // Carrega o mês. Trocar de mês cancela a requisição anterior; respostas antigas são ignoradas.
  useEffect(() => {
    const controller = new AbortController();
    setCarregando(true);
    setErro(null);
    void chamarApi<unknown>(`/api/agenda/${mes}`, { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      setCarregando(false);
      if (!resposta.ok) {
        if (resposta.status === 401) setSessaoExpirada(true);
        setErro(resposta.erro);
        return;
      }
      const lida = agendaDoArtistaSchema.safeParse(resposta.dados);
      if (lida.success) setAgenda(lida.data);
      else setErro("Não foi possível ler a agenda. Tente novamente.");
    });
    return () => controller.abort();
  }, [mes, recarga]);

  // O foco vai para o título do painel quando um dia é aberto.
  useEffect(() => {
    if (diaAberto) tituloDoDia.current?.focus();
  }, [diaAberto]);

  const ocupado = enviandoLote || salvando;
  const pronta = agenda?.mes === mes ? agenda : null;
  const dia = pronta?.dias.find((d) => d.data === diaAberto) ?? null;

  function trocarMes(novo: string) {
    setMes(novo);
    setSelecionadas(new Set());
    setDiaAberto(null);
    setMensagem(null);
    setErroLote(null);
  }

  function alternarSelecao(data: string, marcado: boolean) {
    setSelecionadas((atual) => {
      const nova = new Set(atual);
      if (marcado) nova.add(data); else nova.delete(data);
      return nova;
    });
  }

  function alternarBloco(bloco: string, marcado: boolean) {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (marcado) novo.add(bloco); else novo.delete(bloco);
      return novo;
    });
  }

  function abrirDia(escolhido: DiaDoArtista) {
    // Abrir outro dia descarta as alterações não salvas (v1).
    setDiaAberto(escolhido.data);
    setMarcados(new Set<string>(escolhido.bloqueados));
    setErroDia(null);
    setMensagem(null);
  }

  async function aplicarLote(acao: Acao) {
    if (ocupado || selecionadas.size === 0) return;
    setEnviandoLote(true);
    setErroLote(null);
    setMensagem(null);
    const datas = [...selecionadas].sort();
    const resposta = await chamarApi<unknown>("/api/agenda/lote", jsonInit("POST", { datas, acao }));
    setEnviandoLote(false);
    if (!resposta.ok) {
      if (resposta.status === 401) setSessaoExpirada(true);
      setErroLote(resposta.erro); // a seleção é mantida
      return;
    }
    const lido = loteSchema.safeParse(resposta.dados);
    setSelecionadas(new Set());
    setDiaAberto(null); // o painel aberto ficaria com checkboxes desatualizados
    setMensagem(`${lido.success ? lido.data.dias.length : datas.length} dia(s) atualizado(s).`);
    setRecarga((n) => n + 1);
  }

  async function salvarDia(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!diaAberto || ocupado) return;
    const data = diaAberto;
    setSalvando(true);
    setErroDia(null);
    setMensagem(null);
    const bloqueados = BLOCOS.filter((bloco) => marcados.has(bloco)); // ordem canônica
    const resposta = await chamarApi<unknown>(`/api/agenda/dias/${data}`, jsonInit("PUT", { bloqueados }));
    setSalvando(false);
    if (!resposta.ok) {
      if (resposta.status === 401) setSessaoExpirada(true);
      setErroDia(resposta.erro);
      return;
    }
    const lido = diaDoArtistaSchema.safeParse(resposta.dados);
    if (!lido.success) {
      setErroDia("Resposta inesperada do servidor. Recarregue a página.");
      return;
    }
    setAgenda((atual) => atual && { ...atual, dias: atual.dias.map((d) => (d.data === data ? lido.data : d)) });
    setMarcados(new Set<string>(lido.data.bloqueados));
    setMensagem(`Horários de ${dataBr(data)} salvos.`);
  }

  return (
    <main id="painel-conteudo">
      <h1>Agenda</h1>
      <p>
        Todos os dias começam disponíveis. Marque os horários em que você não pode se apresentar.
        Cada dia vai das 06:00 às 05:00 do dia seguinte.
      </p>

      <nav aria-label="Meses">
        <button type="button" onClick={() => trocarMes(mesAnterior(mes))}
          disabled={carregando || ocupado || !pronta || mes <= pronta.limites.primeiroMes}>Mês anterior</button>
        <h2 aria-live="polite">{nomeDoMes(mes)}</h2>
        <button type="button" onClick={() => trocarMes(proximoMes(mes))}
          disabled={carregando || ocupado || !pronta || mes >= pronta.limites.ultimoMes}>Próximo mês</button>
      </nav>

      {sessaoExpirada && <p role="alert">Sua sessão expirou. <a href="/entrar?voltar=/agenda">Entrar novamente</a></p>}
      {carregando && <p role="status">Carregando agenda…</p>}
      {erro && (
        <div role="alert">
          <p>{erro}</p>
          <button type="button" onClick={() => setRecarga((n) => n + 1)}>Tentar novamente</button>
        </div>
      )}

      {pronta && (
        <form aria-label="Dias do mês" aria-busy={enviandoLote} onSubmit={(evento) => evento.preventDefault()}>
          <table>
            <caption>Dias de {nomeDoMes(pronta.mes)}</caption>
            <thead>
              <tr><th scope="col">Selecionar</th><th scope="col">Data</th><th scope="col">Situação</th><th scope="col">Horários</th></tr>
            </thead>
            <tbody>
              {pronta.dias.map((d) => (
                <tr key={d.data}>
                  <td>
                    <input type="checkbox" aria-label={`Selecionar ${formatarData(d.data)}`} checked={selecionadas.has(d.data)}
                      disabled={!d.editavel || ocupado} onChange={(evento) => alternarSelecao(d.data, evento.currentTarget.checked)} />
                  </td>
                  <th scope="row">{formatarData(d.data)}</th>
                  <td>{textoDoStatus(d)}{d.data < pronta.hoje ? " (passado)" : ""}</td>
                  <td>
                    <button type="button" aria-expanded={diaAberto === d.data} aria-controls="painel-dia"
                      disabled={!d.editavel || ocupado} onClick={() => abrirDia(d)}>Horários</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>{selecionadas.size} dia(s) selecionado(s)</p>
          <button type="button" disabled={selecionadas.size === 0 || ocupado} onClick={() => void aplicarLote("indisponivel")}>
            Marcar como indisponível
          </button>
          <button type="button" disabled={selecionadas.size === 0 || ocupado} onClick={() => void aplicarLote("disponivel")}>
            Marcar como disponível
          </button>
          {erroLote && <p role="alert">{erroLote}</p>}
        </form>
      )}

      <p role="status">{mensagem}</p>

      {dia && (
        <section id="painel-dia" aria-labelledby="titulo-dia">
          <h2 id="titulo-dia" tabIndex={-1} ref={tituloDoDia}>Horários de {formatarData(dia.data)}</h2>
          <form onSubmit={salvarDia} aria-busy={salvando}>
            <fieldset>
              <legend>Marque os horários bloqueados</legend>
              {BLOCOS.map((bloco) => (
                <div key={bloco}>
                  <label>
                    <input type="checkbox" name="bloqueado" value={bloco} checked={marcados.has(bloco)} disabled={salvando}
                      onChange={(evento) => alternarBloco(bloco, evento.currentTarget.checked)} />
                    {" "}{rotuloDoBloco(bloco, dia.data)}
                  </label>
                </div>
              ))}
            </fieldset>
            <button type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button type="button" disabled={salvando} onClick={() => setDiaAberto(null)}>Fechar</button>
            {erroDia && <p role="alert">{erroDia}</p>}
          </form>
        </section>
      )}
    </main>
  );
}
```

- [ ] **Passo 4: typecheck, conferência de estilo e build**

Run: `cd frontend && npm run typecheck && grep -nE "className|style=" app/agenda/page.tsx app/agenda/layout.tsx lib/agenda.ts; echo "grep: $?" && npm run build`

Esperado:
- typecheck sem erros;
- `grep: 1` (nenhuma ocorrência de `className` ou `style=`);
- o build lista a rota `/agenda`.

O `npm run build` reescreve o `frontend/next-env.d.ts`. Restaure com `git show HEAD:frontend/next-env.d.ts > frontend/next-env.d.ts`, que não altera o git, e confira com `git diff --stat frontend/next-env.d.ts`.

- [ ] **Passo 5: conferência manual (opcional, se a stack estiver de pé com o código novo)**

Entre como artista e confira:
- o menu mostra "Agenda";
- `/agenda` abre no mês atual, com todos os dias "Disponível";
- "Horários" abre o painel com 23 checkboxes, de "06:00 às 07:00" a "04:00 às 05:00 (madrugada de …)";
- "Salvar" atualiza a linha;
- selecionar dois dias e usar "Marcar como indisponível" deixa os dois "Indisponível";
- "Mês anterior" fica desabilitado no mês atual.

**Arquivos criados ou alterados:** `frontend/components/painel-shell.tsx`, `frontend/app/agenda/layout.tsx`, `frontend/app/agenda/page.tsx`.

**Fim da Etapa 5.** O Revisor confere: nenhum `className` ou `style`; cliques repetidos bloqueados (`ocupado`); cancelamento ao trocar de mês; 401 tratado; foco no painel; e que nada além da linha do link mudou no `painel-shell.tsx`.

### Task 9A: Mês inicial fora do período (relógio do aparelho errado)

**Por quê:** o mês inicial vem do relógio do aparelho (`mesAtual()`). Com o relógio atrasado na virada, o backend recusa o mês (400 `mes_fora`). Como a navegação depende de um mês já carregado, a tela ficava sem saída. A partir de agora, o 400 `mes_fora` traz `limites`, e a tela vai sozinha para o mês válido mais próximo. (Lacuna levantada pelo Revisor na Etapa C e decidida pelo Arquiteto: opção (a).)

**Arquivos:**
- Modificar: `backend/src/agenda/tipos.ts`, `backend/src/agenda/servico.ts`, `backend/src/agenda/rotas.ts`, `frontend/lib/api.ts`, `frontend/lib/agenda.ts`, `frontend/app/agenda/page.tsx`
- Testes: `backend/test/agenda-servico.test.ts`, `backend/test/agenda-http.test.ts`, `frontend/test/agenda.test.mjs`

**Trechos (antigo → novo):**

**A1. `backend/src/agenda/tipos.ts`.** Depois de `export interface Falha<M extends string> { ok: false; motivo: M; detalhe: string }`, acrescentar:
```ts
/** Em mes_fora vão também os limites: a tela usa para ir ao mês válido mais próximo quando o relógio do aparelho erra. */
export type FalhaDeMes = Falha<'mes_invalido'> | (Falha<'mes_fora'> & { limites: Limites });
```
Nas assinaturas de `doArtista` e `publica`, trocar `Falha<ErroMes>` por `FalhaDeMes`:
```ts
  doArtista(usuarioId: string, mes: string): Promise<{ ok: true; agenda: AgendaDoArtista } | FalhaDeMes>;
  publica(slug: string, mes: string): Promise<{ ok: true; agenda: AgendaPublica } | FalhaDeMes | { ok: false; motivo: 'nao_encontrado' }>;
```

**A2. `backend/src/agenda/servico.ts`.** Import: `import type { AgendaServico, AgendaStore, Bloqueio, DiaDoArtista, ErroData, Falha, FalhaDeMes } from './tipos.js';` (sai `ErroMes`, que ficaria sem uso). Função nova:
```ts
  function erroDeMes(mes: string, hoje: string): FalhaDeMes | null {
    if (!mesValido(mes)) return { ok: false, motivo: 'mes_invalido', detalhe: mes };
    const limites = limitesDeMes(hoje);
    if (mes < limites.primeiroMes || mes > limites.ultimoMes) {
      return { ok: false, motivo: 'mes_fora', detalhe: `${mesBr(limites.primeiroMes)} a ${mesBr(limites.ultimoMes)}`, limites };
    }
    return null;
  }
```

**A3. `backend/src/agenda/rotas.ts`.** Import: `import type { AgendaServico, ErroData, ErroMes, Falha, Limites } from './tipos.js';`. `recusar` novo:
```ts
/** Em mes_fora, o corpo leva também os limites (a tela vai ao mês válido mais próximo se o relógio do aparelho errar). */
const recusar = (response: ServerResponse, falha: Falha<Motivo> & { limites?: Limites }) => {
  const erro = MENSAGENS[falha.motivo](falha.detalhe);
  json(response, 400, falha.limites ? { erro, limites: falha.limites } : { erro });
};
```

**A4. `backend/test/agenda-servico.test.ts`.** As asserções de `mes_fora` passam a esperar `limites`:
```ts
  const limites = { primeiroMes: '2026-12', ultimoMes: '2028-12' };
  assert.deepEqual(await servico.doArtista(ARTISTA, '2026-11'), { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028', limites });
  assert.deepEqual(await servico.doArtista(ARTISTA, '2029-01'), { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028', limites });
```
```ts
  assert.deepEqual(await servico.publica('outro', '2026-11'),
    { ok: false, motivo: 'mes_fora', detalhe: '12/2026 a 12/2028', limites: { primeiroMes: '2026-12', ultimoMes: '2028-12' } });
```

**A5. `backend/test/agenda-http.test.ts`.** No teste "400 com as mensagens da Spec", antes de `const mes = await (await pedir('GET', '/agenda/2026-12', { cookie: a })).json() as { dias: DiaJson[] };`:
```ts
  const fora = await pedir('GET', '/agenda/2026-11', { cookie: a });
  assert.deepEqual(await fora.json(), {
    erro: 'Mês fora do período da agenda (de 12/2026 a 12/2028).',
    limites: { primeiroMes: '2026-12', ultimoMes: '2028-12' },
  });
  const invalido = await pedir('GET', '/agenda/2026-13', { cookie: a });
  assert.deepEqual(await invalido.json(), { erro: 'Mês inválido. Use o formato AAAA-MM.' });
```
No teste público, depois de `assert.equal(mesFora.status, 400);`:
```ts
  assert.deepEqual((await mesFora.json() as { limites: unknown }).limites, { primeiroMes: '2026-12', ultimoMes: '2028-12' });
```

**A6. `frontend/lib/api.ts`** (compatível: só acrescenta um campo opcional). Tipo de falha:
```ts
  /** dados: o corpo JSON do erro (null se não houver), para quem precisa de campos além de `erro`. */
  | { ok: false; status: number; erro: string; retryApos?: number; dados?: unknown };
```
Retornos:
```ts
      ? { ok: false, status: resposta.status, erro, retryApos, dados }
      : { ok: false, status: resposta.status, erro, dados };
```

**A7. `frontend/lib/agenda.ts`.** Antes de `export type DiaPublico = z.infer<typeof diaPublicoSchema>;`:
```ts
/** Corpo do 400 `mes_fora`: além de `erro`, os limites do período consultável. */
const foraDoPeriodoSchema = z.object({ limites });
```
No fim do arquivo:
```ts
/**
 * Quando o backend recusa o mês por estar fora do período (relógio do aparelho errado, por exemplo atrasado
 * na virada), devolve o mês válido mais próximo informado por ele. null se o erro não trouxer limites ou se o
 * mês pedido já estiver dentro deles (assim a tela nunca entra em laço).
 */
export function mesDentroDosLimites(pedido: string, dadosDoErro: unknown): string | null {
  const lido = foraDoPeriodoSchema.safeParse(dadosDoErro);
  if (!lido.success) return null;
  const { primeiroMes, ultimoMes } = lido.data.limites;
  if (pedido < primeiroMes) return primeiroMes;
  if (pedido > ultimoMes) return ultimoMes;
  return null;
}
```

**A8. `frontend/test/agenda.test.mjs`.** Importar também `mesDentroDosLimites`. No fim do arquivo:
```js
test("mesDentroDosLimites leva ao mês válido mais próximo só quando o erro traz limites", () => {
  const dados = { erro: "Mês fora do período da agenda (de 12/2026 a 12/2028).", limites: { primeiroMes: "2026-12", ultimoMes: "2028-12" } };
  assert.equal(mesDentroDosLimites("2026-11", dados), "2026-12"); // aparelho atrasado
  assert.equal(mesDentroDosLimites("2029-01", dados), "2028-12"); // aparelho adiantado
  assert.equal(mesDentroDosLimites("2027-05", dados), null); // já está dentro: não insiste
  assert.equal(mesDentroDosLimites("2026-11", { erro: "Mês inválido. Use o formato AAAA-MM." }), null);
  assert.equal(mesDentroDosLimites("2026-11", null), null);
});
```

**A9. `frontend/app/agenda/page.tsx`.** Importar também `mesDentroDosLimites` de `@/lib/agenda`. No `useEffect` de carga, o tratamento de erro passa a ser:
```tsx
      if (!resposta.ok) {
        // Mês fora do período (relógio do aparelho errado): vai ao mês válido mais próximo informado pelo backend.
        const corrigido = resposta.status === 400 ? mesDentroDosLimites(mes, resposta.dados) : null;
        if (corrigido) {
          setMes(corrigido);
          return;
        }
        if (resposta.status === 401) setSessaoExpirada(true);
        setErro(resposta.erro);
        return;
      }
```

- [ ] **Passo 1: testes que falham.** Aplique A4, A5 e A8.
  Run: `cd backend && node --import tsx --test test/agenda-servico.test.ts test/agenda-http.test.ts` e `cd frontend && npm test`.
  Esperado: FAIL. Faltam `limites` no `mes_fora` e a exportação de `mesDentroDosLimites`.
- [ ] **Passo 2: backend.** Aplique A1, A2 e A3.
- [ ] **Passo 3: frontend.** Aplique A6, A7 e A9.
- [ ] **Passo 4: verificar.**
  Run: `cd backend && npm run typecheck && npm test` e `cd frontend && npm test && npm run typecheck`.
  Esperado: tudo passa, com `ℹ fail 0`. A seção pública (Task 10) recebe a mesma correção no código dela, e o E2E fica na Task 11.

**Arquivos alterados:** os nove listados acima.


---

### Task 9B: Foco na navegação de meses

**Por quê:** com `disabled` nos botões de mês, quem navega pelo teclado perde o foco (cai no `<body>`) durante a carga e ao chegar no limite. Decisão do Arquiteto: `aria-disabled` com guarda no `onClick`; a correção automática de mês passa por `trocarMes`.

**Arquivo:** modificar `frontend/app/agenda/page.tsx`.

**1a.** Na correção automática do mês (Task 9A), trocar `setMes(corrigido);` por `trocarMes(corrigido); // limpa seleção, dia aberto e mensagens, como qualquer troca de mês`.

**1b.** Navegação nova:
```tsx
        {/* aria-disabled em vez de disabled: o botão continua focável, e o foco do teclado não cai no <body>
            durante a carga nem ao chegar no limite. O clique é ignorado no handler. */}
        <button type="button" aria-disabled={semAnterior} onClick={() => { if (!semAnterior) trocarMes(mesAnterior(mes)); }}>
          Mês anterior
        </button>
        <h2 aria-live="polite">{nomeDoMes(mes)}</h2>
        <button type="button" aria-disabled={semProximo} onClick={() => { if (!semProximo) trocarMes(proximoMes(mes)); }}>
          Próximo mês
        </button>
```

**1c.** Logo depois de `const pronta = agenda?.mes === mes ? agenda : null;`:
```tsx
  const semAnterior = carregando || ocupado || !pronta || mes <= pronta.limites.primeiroMes;
  const semProximo = carregando || ocupado || !pronta || mes >= pronta.limites.ultimoMes;
```

- [ ] **Passo 1:** aplique 1a, 1b e 1c.
- [ ] **Passo 2:** Run `cd frontend && npm run typecheck && npm test`. Esperado: sem erros, `ℹ fail 0`. O E2E está na Task 11.

**Arquivo alterado:** `frontend/app/agenda/page.tsx`.

# Etapa 6 — Seção pública, E2E e documentação

### Task 10: Seção pública da agenda

**Arquivos:**
- Criar: `frontend/components/agenda-publica.tsx`
- Modificar: `frontend/app/artistas/[slug]/page.tsx`

- [ ] **Passo 1: componente (HTML puro, sem `className` e sem `style`)**

Crie `frontend/components/agenda-publica.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { chamarApi } from "@/lib/api";
import {
  agendaPublicaSchema, BLOCOS, formatarData, mesAnterior, mesAtual, mesDentroDosLimites, nomeDoMes, proximoMes, rotuloDoBloco,
  textoDoStatus, type AgendaPublica as DadosDaAgenda,
} from "@/lib/agenda";

/**
 * Agenda pública do artista, em modo leitura e sem estilo. A posição dentro do ArtistProfile e o visual
 * serão combinados com o Biel (pendência da Spec).
 */
export function AgendaPublica({ slug }: { slug: string }) {
  const [mes, setMes] = useState(() => mesAtual());
  const [agenda, setAgenda] = useState<DadosDaAgenda | null>(null);
  const [erro, setErro] = useState<{ mes: string; texto: string } | null>(null);
  const [diaAberto, setDiaAberto] = useState<string | null>(null);

  // Trocar de mês cancela a requisição anterior; respostas antigas são ignoradas.
  useEffect(() => {
    const controller = new AbortController();
    void chamarApi<unknown>(`/api/artistas/${encodeURIComponent(slug)}/agenda/${mes}`, { signal: controller.signal }).then((resposta) => {
      if (controller.signal.aborted) return;
      if (!resposta.ok) {
        // Mês fora do período (relógio do aparelho errado): vai ao mês válido mais próximo informado pelo backend.
        const corrigido = resposta.status === 400 ? mesDentroDosLimites(mes, resposta.dados) : null;
        if (corrigido) {
          trocarMes(corrigido);
          return;
        }
        setErro({ mes, texto: resposta.status === 404 ? "Agenda indisponível." : resposta.erro });
        return;
      }
      const lida = agendaPublicaSchema.safeParse(resposta.dados);
      if (lida.success) {
        setErro(null);
        setAgenda(lida.data);
      } else {
        setErro({ mes, texto: "Não foi possível ler a agenda. Tente novamente." });
      }
    });
    return () => controller.abort();
  }, [slug, mes]);

  const pronta = agenda?.mes === mes ? agenda : null;
  const semAnterior = !pronta || mes <= pronta.limites.primeiroMes;
  const semProximo = !pronta || mes >= pronta.limites.ultimoMes;
  const erroDoMes = !pronta && erro?.mes === mes ? erro.texto : null;
  // O clique no dia usa os dados do mês já carregados, sem nova requisição.
  const dia = pronta?.dias.find((d) => d.data === diaAberto) ?? null;

  function trocarMes(novo: string) {
    setMes(novo);
    setDiaAberto(null);
  }

  return (
    <section aria-labelledby="agenda-titulo">
      <h2 id="agenda-titulo">Agenda</h2>
      <p>Horários informados pelo artista. Cada dia vai das 06:00 às 05:00 do dia seguinte.</p>
      <nav aria-label="Meses da agenda">
        {/* aria-disabled em vez de disabled: o foco do teclado não se perde durante a carga nem no limite. */}
        <button type="button" aria-disabled={semAnterior} onClick={() => { if (!semAnterior) trocarMes(mesAnterior(mes)); }}>
          Mês anterior
        </button>
        <h3 aria-live="polite">{nomeDoMes(mes)}</h3>
        <button type="button" aria-disabled={semProximo} onClick={() => { if (!semProximo) trocarMes(proximoMes(mes)); }}>
          Próximo mês
        </button>
      </nav>

      {!pronta && !erroDoMes && <p role="status">Carregando agenda…</p>}
      {erroDoMes && <p role="alert">{erroDoMes}</p>}
      {pronta && pronta.dias.length === 0 && <p>Nenhuma data disponível para consulta neste mês.</p>}
      {pronta && pronta.dias.length > 0 && (
        <table>
          <caption>Agenda de {nomeDoMes(pronta.mes)}</caption>
          <thead>
            <tr><th scope="col">Data</th><th scope="col">Situação</th><th scope="col">Horários</th></tr>
          </thead>
          <tbody>
            {pronta.dias.map((d) => (
              <tr key={d.data}>
                <th scope="row">{formatarData(d.data)}</th>
                <td>{textoDoStatus(d)}</td>
                <td>
                  <button type="button" aria-expanded={diaAberto === d.data} aria-controls="agenda-dia"
                    onClick={() => setDiaAberto(diaAberto === d.data ? null : d.data)}>Ver horários</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {dia && (
        <div id="agenda-dia">
          <h4>Horários de {formatarData(dia.data)}</h4>
          <ul>
            {BLOCOS.map((bloco) => (
              <li key={bloco}>{rotuloDoBloco(bloco, dia.data)} — {dia.bloqueados.includes(bloco) ? "Bloqueado" : "Livre"}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
```

- [ ] **Passo 2: incluir na página do artista**

Em `frontend/app/artistas/[slug]/page.tsx`:

1. Depois de `import { ArtistProfile } from "@/components/artist-profile";`, acrescente:

```tsx
import { AgendaPublica } from "@/components/agenda-publica";
```

2. Troque a linha:

```tsx
  if (current?.artist) return <ArtistProfile key={slug} artist={current.artist} previewCity={current.previewCity} />;
```

por:

```tsx
  // A posição da agenda dentro do ArtistProfile será combinada com o Biel; por enquanto ela vem logo depois.
  if (current?.artist) return (
    <>
      <ArtistProfile key={slug} artist={current.artist} previewCity={current.previewCity} />
      <AgendaPublica key={`agenda-${current.artist.slug}`} slug={current.artist.slug} />
    </>
  );
```

- [ ] **Passo 3: typecheck, conferência de estilo e build**

Run: `cd frontend && npm run typecheck && grep -nE "className|style=" components/agenda-publica.tsx; echo "grep: $?" && npm run build`
Esperado: typecheck sem erros, `grep: 1` e build concluído. Depois, restaure o `next-env.d.ts` como na Task 9.

**Arquivos criados ou alterados:** `frontend/components/agenda-publica.tsx`, `frontend/app/artistas/[slug]/page.tsx`.

---

### Task 11: E2E, verificação de ponta a ponta e documentação

**Arquivos:**
- Teste: `frontend/tests/agenda.spec.ts`
- Modificar: `README.md`

> A versão final de `agenda.spec.ts` é a da Task 11A (um artista em série e o admin). O código abaixo é a versão inicial, mantida como histórico.

- [ ] **Passo 1: escrever o E2E**

Crie `frontend/tests/agenda.spec.ts`:

```ts
import { test, expect, type Page } from "@playwright/test";

const unico = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const DATA_BR = /\d{2}\/\d{2}\/\d{4}/;

async function registrar(page: Page, nome: string, tipo: "Artista" | "Contratante") {
  await page.goto("/registrar");
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("E-mail").fill(`${tipo.toLowerCase()}-${unico()}@primeshow.test`);
  await page.getByLabel("Senha").fill("senha-forte-de-teste");
  await page.getByLabel(tipo).check();
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

/** Mesma regra de backend/src/portfolio/slug.ts para nomes ASCII sem acento. */
const slugDe = (nome: string) => nome.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

test("artista bloqueia horários e dias; o visitante vê na página pública", async ({ page, browser }) => {
  const nome = `Agenda E2E ${unico()}`;
  await registrar(page, nome, "Artista");
  // A página pública só existe com o portfólio exposto.
  await page.goto("/portfolio");
  await page.getByRole("button", { name: "Expor no catálogo: desligado" }).click();
  await expect(page.getByRole("button", { name: "Expor no catálogo: ligado" })).toBeVisible();

  await page.getByRole("link", { name: "Agenda" }).click();
  await expect(page).toHaveURL(/\/agenda$/);
  // No mês seguinte, todos os dias são editáveis, em qualquer dia em que o teste rodar.
  // A tabela só aparece com o mês pedido já carregado: esperar a legenda mudar evita ler o mês anterior.
  const legenda = page.locator("caption");
  await expect(legenda).toHaveText(/^Dias de /);
  const mesInicial = (await legenda.textContent()) ?? "";
  await page.getByRole("button", { name: "Próximo mês" }).click();
  await expect(legenda).not.toHaveText(mesInicial);
  const linhas = page.locator("tbody tr");
  const dia10 = linhas.nth(9);
  const rotulo10 = (await dia10.locator("th").textContent()) ?? "";
  const data10 = rotulo10.match(DATA_BR)?.[0] ?? "";
  expect(data10).not.toBe("");

  await dia10.getByRole("button", { name: "Horários" }).click();
  await expect(page.getByRole("heading", { name: `Horários de ${rotulo10}` })).toBeFocused();
  await page.getByRole("checkbox", { name: /^22:00 às 23:00/ }).check();
  await page.getByRole("checkbox", { name: /^00:00 às 01:00/ }).check();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText(`Horários de ${data10} salvos.`)).toBeVisible();
  await expect(dia10).toContainText("Parcial — 2 de 23 horários bloqueados");

  const dia11 = linhas.nth(10);
  const dia12 = linhas.nth(11);
  await dia11.getByRole("checkbox").check();
  await dia12.getByRole("checkbox").check();
  await expect(page.getByText("2 dia(s) selecionado(s)")).toBeVisible();
  const respostaLote = page.waitForResponse((r) => r.url().endsWith("/api/agenda/lote") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Marcar como indisponível" }).click();
  const lote = (await (await respostaLote).json()) as { dias: Array<{ data: string; bloqueados: string[] }> };
  await expect(page.getByText("2 dia(s) atualizado(s).")).toBeVisible();
  await expect(dia11).toContainText("Indisponível");
  await expect(dia12).toContainText("Indisponível");

  // BLOCOS (frontend) tem a mesma ordem e o mesmo conteúdo dos rótulos da API.
  await dia11.getByRole("button", { name: "Horários" }).click();
  const blocosDaTela = await page.locator('#painel-dia input[name="bloqueado"]')
    .evaluateAll((campos) => campos.map((campo) => (campo as HTMLInputElement).value));
  expect(blocosDaTela).toHaveLength(23);
  expect(blocosDaTela).toEqual(lote.dias[0]?.bloqueados);

  const visitante = await browser.newPage();
  try {
    await visitante.goto(`/artistas/${slugDe(nome)}`);
    const agenda = visitante.getByRole("region", { name: "Agenda" });
    const proximoPublico = agenda.getByRole("button", { name: "Próximo mês" });
    await expect(proximoPublico).toBeEnabled();
    await proximoPublico.click();
    const linha = agenda.locator("tbody tr").filter({ hasText: data10 });
    await expect(linha).toContainText("Parcial — 2 de 23 horários bloqueados");
    await linha.getByRole("button", { name: "Ver horários" }).click();
    await expect(agenda.getByText("22:00 às 23:00 — Bloqueado")).toBeVisible();
    await expect(agenda.getByText("06:00 às 07:00 — Livre")).toBeVisible();
  } finally {
    await visitante.close();
  }
});

test("contratante não vê o menu Agenda e recebe 404 em /agenda", async ({ page }) => {
  await registrar(page, `Contratante ${unico()}`, "Contratante");
  await expect(page.getByRole("link", { name: "Agenda" })).toHaveCount(0);
  const resposta = await page.goto("/agenda");
  expect(resposta?.status()).toBe(404);
});
```

- [ ] **Passo 1A: E2E do relógio atrasado (Task 9A).** Acrescentar no fim do bloco de `frontend/tests/agenda.spec.ts`:

```ts
test("relógio atrasado abre num mês válido, e navegar pelo teclado mantém o foco", async ({ page }) => {
  await registrar(page, `Relogio E2E ${unico()}`, "Artista");
  // Aparelho 40 dias atrasado: o mês calculado no navegador fica antes do período aceito pelo backend.
  await page.clock.setFixedTime(new Date(Date.now() - 40 * 24 * 60 * 60 * 1000));
  const recusa = page.waitForResponse((r) => /\/api\/agenda\/\d{4}-\d{2}$/.test(r.url()) && r.status() === 400);
  await page.goto("/agenda");
  await recusa;
  const legenda = page.locator("caption");
  await expect(legenda).toHaveText(/^Dias de /);
  const anterior = page.getByRole("button", { name: "Mês anterior" });
  const proximo = page.getByRole("button", { name: "Próximo mês" });
  await expect(anterior).toBeDisabled(); // aria-disabled no primeiro mês
  await expect(page.getByText("Mês fora do período")).toHaveCount(0);

  // Teclado: o botão acionado continua focado durante e depois da carga, inclusive ao chegar no limite.
  await proximo.focus();
  for (let i = 0; i < 2; i++) {
    const antes = (await legenda.textContent()) ?? "";
    await page.keyboard.press("Enter");
    await expect(legenda).not.toHaveText(antes);
    await expect(proximo).toBeFocused();
  }
  await anterior.focus();
  for (let i = 0; i < 2; i++) {
    const antes = (await legenda.textContent()) ?? "";
    await page.keyboard.press("Enter");
    await expect(legenda).not.toHaveText(antes);
    await expect(anterior).toBeFocused();
  }
  await expect(anterior).toBeDisabled(); // de volta ao primeiro mês: indisponível, mas ainda focado
});
```

`getByText` em vez de `getByRole("alert")`: o Next injeta um anunciador de rotas com `role="alert"`.

- [ ] **Passo 2: typecheck e listar os E2E**

Run: `cd frontend && npm run typecheck && npx playwright test --list`
Esperado: typecheck sem erros, e os quatro testes de `agenda.spec.ts` aparecem na lista.

- [ ] **Passo 3: subir a stack com o código novo**

A partir de `PrimeSHOW`:

```bash
docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml up -d --build --wait
```

Esperado: os serviços saudáveis. O build do backend roda o typecheck e o `npm test` (o teste PG é pulado). Se o Docker Desktop der `EOF` ao recriar, rode o `up` de novo. **Nunca use `down -v`.**

- [ ] **Passo 4: a tabela existe**

```bash
MSYS_NO_PATHCONV=1 docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml exec -T postgres psql -U postgres -d primeshow -c '\d primeshow.agenda_bloqueios'
```

Esperado:
- as colunas `usuario_id uuid`, `data date` e `hora smallint`;
- a PK `agenda_bloqueios_pkey (usuario_id, data, hora)`;
- o CHECK da hora;
- a FK para `primeshow.usuarios` com `ON DELETE CASCADE`.

- [ ] **Passo 5: porteiro e API sem sessão**

```bash
MES=$(TZ=America/Sao_Paulo date -d '-5 hours' +%Y-%m)
curl -sk -o /dev/null -w "%{http_code} %{redirect_url}\n" https://localhost:3000/agenda
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:3000/api/agenda/$MES
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:3000/api/agenda/2026-13
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:3000/api/artistas/nao-existe/agenda/$MES
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:3000/api/artistas/nao-existe/agenda/2026-13
```

Esperado, na ordem:

| Comando | Resultado |
|---|---|
| `/agenda` | 302 para `/entrar?voltar=...` |
| `/api/agenda/<mês atual>` | 401, do backend |
| `/api/agenda/2026-13` | 404, do próprio frontend (formato inválido) |
| `/api/artistas/nao-existe/agenda/<mês atual>` | 404, do backend |
| `/api/artistas/nao-existe/agenda/2026-13` | 404 do frontend (o porteiro recusa o formato antes do backend) |

- [ ] **Passo 6: E2E**

O limite de cadastros é de 10 por hora por IP. Reinicie o backend antes, para zerar o limitador em memória:

```bash
docker compose -f compose.yaml -f .docker/compose.nosecrets.yaml restart backend
cd frontend && npx playwright test
```

Esperado: todos passando, inclusive os quatro de `agenda.spec.ts`, com 10 cadastros no total (o limite; ver o orçamento no topo do arquivo). Se algum falhar, diagnostique a causa raiz antes de mudar qualquer coisa:
- **Erro do teste** (seletor ou texto): corrija o mínimo.
- **Bug de produto:** **não corrija sozinho**. Reporte com evidência e uma proposta.
- **Falha em `artist-profile.spec.ts`** causada pela nova seção (ver o esclarecimento 8): reporte, sem alterar o teste do Biel.

- [ ] **Passo 7: documentar no README**

Em `README.md`, logo antes da linha `## Perfil`, acrescente:

```markdown
## Agenda do artista

No painel, o artista abre **Agenda** no menu lateral (`https://localhost:3000/agenda`). Todo dia começa
disponível. Cada dia vai das 06:00 às 05:00 do dia seguinte, em 23 blocos de 1 hora; a madrugada
(00:00–04:59) pertence ao dia em que a noite começou, e a agenda vira o dia às 05:00 (horário de Brasília).

- **Horários:** abre o dia e marca os horários bloqueados. Salvar substitui os bloqueios do dia.
- **Vários dias:** marque os dias na tabela e use "Marcar como indisponível" (bloqueia o dia inteiro) ou
  "Marcar como disponível" (libera o dia inteiro). Até 62 dias por vez; se algum for inválido, nada muda.
- **Período:** de hoje até 24 meses à frente. Dias passados não são editáveis.
- **Página pública:** `/artistas/<slug>` mostra a agenda de hoje em diante (horários livres e bloqueados,
  sem motivo), só se o portfólio estiver exposto.

Teste com PostgreSQL real: ver `backend/README.md` ("Teste da agenda com PostgreSQL").
```

**Arquivos criados ou alterados:** `frontend/tests/agenda.spec.ts`, `README.md`.

### Task 11A: Orçamento de cadastros do E2E e foco nos botões de envio

**Por quê:** com 4 cadastros na agenda, a suíte completa chegava a 13 e estourava o limite de 10 por hora (os 3 últimos testes de `portfolio.spec.ts` recebiam 429). Além disso, "Salvar" e os botões do lote perdiam o foco do teclado ao ficarem `disabled`; os do lote continuavam desabilitados depois do sucesso. (Achado Importante do Revisor na revisão final; decisão do Arquiteto.)

**Arquivos:** modificar `frontend/app/agenda/page.tsx` (trechos 3a a 3d) e substituir `frontend/tests/agenda.spec.ts` (versão com um artista em série e o admin).

**3a.** Logo depois de `const semProximo = …`:
```tsx
  const semSelecao = selecionadas.size === 0 || ocupado;
```

**3b.** No início de `fecharDia`:
```tsx
  function fecharDia() {
    if (salvando) return;
    const data = diaAberto;
```

**3c.** Botões do lote:
```tsx
          {/* aria-disabled em vez de disabled: o foco do teclado fica no botão durante o envio e depois do sucesso
              (a seleção é limpa). aplicarLote já ignora o clique sem seleção ou com envio em curso. */}
          <button type="button" aria-disabled={semSelecao} onClick={() => void aplicarLote("indisponivel")}>
            Marcar como indisponível
          </button>
          <button type="button" aria-disabled={semSelecao} onClick={() => void aplicarLote("disponivel")}>
            Marcar como disponível
          </button>
```

**3d.** "Salvar" e "Fechar":
```tsx
            {/* aria-disabled em vez de disabled: o foco fica no botão durante o envio; salvarDia e fecharDia ignoram a ação enquanto salva. */}
            <button type="submit" aria-disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button type="button" aria-disabled={salvando} onClick={fecharDia}>Fechar</button>
```

Depois do lote, o foco fica no próprio botão (agora `aria-disabled`) e o resultado é anunciado pela região `role="status"`. As checkboxes e os botões "Horários" continuam com `disabled` durante o envio (o foco não está neles). Para o Biel: o visual de indisponível passa a depender de `[aria-disabled="true"]`.

**`frontend/tests/agenda.spec.ts` (versão final, substitui o arquivo inteiro):**
```ts
import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { entrarComoAdmin } from "./helpers";

const unico = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const DATA_BR = /\d{2}\/\d{2}\/\d{4}/;

/*
 * ORÇAMENTO DE CADASTROS: o backend aceita 10 cadastros por hora por IP (limitador em memória; o Passo 6 da
 * Task 11 reinicia o backend antes da suíte). Fora deste arquivo, a suíte já faz 9. Por isso a agenda cria
 * UM artista, compartilhado em série, e usa o admin do global-setup para o papel errado.
 * Não acrescente cadastros aqui: um teste novo de artista deve usar `comoArtista`.
 */
async function registrarArtista(page: Page, nome: string) {
  await page.goto("/registrar");
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("E-mail").fill(`artista-${unico()}@primeshow.test`);
  await page.getByLabel("Senha").fill("senha-forte-de-teste");
  await page.getByLabel("Artista").check();
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

/** Mesma regra de backend/src/portfolio/slug.ts para nomes ASCII sem acento. */
const slugDe = (nome: string) => nome.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Vai ao mês seguinte e espera a tabela dele: a legenda só muda com o mês novo já carregado. */
async function irParaProximoMes(page: Page) {
  const legenda = page.locator("caption");
  await expect(legenda).toHaveText(/^Dias de /);
  const antes = (await legenda.textContent()) ?? "";
  await page.getByRole("button", { name: "Próximo mês" }).click();
  await expect(legenda).not.toHaveText(antes);
}

test.describe("agenda do artista: um único artista, em série", () => {
  // Em série: se um teste falhar, os seguintes são pulados em vez de reiniciar o worker e cadastrar de novo no beforeAll.
  test.describe.configure({ mode: "serial" });
  let nome = "";
  let sessao: Awaited<ReturnType<BrowserContext["storageState"]>>;

  test.beforeAll(async ({ browser }) => {
    nome = `Agenda E2E ${unico()}`;
    const contexto = await browser.newContext();
    try {
      const page = await contexto.newPage();
      await registrarArtista(page, nome);
      // A página pública só existe com o portfólio exposto.
      await page.goto("/portfolio");
      await page.getByRole("button", { name: "Expor no catálogo: desligado" }).click();
      await expect(page.getByRole("button", { name: "Expor no catálogo: ligado" })).toBeVisible();
      sessao = await contexto.storageState();
    } finally {
      await contexto.close();
    }
  });

  /** Aba nova já logada como o artista da agenda (sem novo cadastro). */
  async function comoArtista(browser: Browser) {
    const contexto = await browser.newContext({ storageState: sessao });
    return { contexto, page: await contexto.newPage() };
  }

  test("bloqueia horários e dias, mantém o foco do teclado e o visitante vê na página pública", async ({ browser }) => {
    const { contexto, page } = await comoArtista(browser);
    try {
      await page.goto("/painel");
      await page.getByRole("link", { name: "Agenda" }).click();
      await expect(page).toHaveURL(/\/agenda$/);
      // No mês seguinte, todos os dias são editáveis, em qualquer dia em que o teste rodar.
      await irParaProximoMes(page);
      const linhas = page.locator("tbody tr");
      const dia10 = linhas.nth(9);
      const rotulo10 = (await dia10.locator("th").textContent()) ?? "";
      const data10 = rotulo10.match(DATA_BR)?.[0] ?? "";
      expect(data10).not.toBe("");

      await dia10.getByRole("button", { name: "Horários" }).click();
      await expect(page.getByRole("heading", { name: `Horários de ${rotulo10}` })).toBeFocused();
      await page.getByRole("checkbox", { name: /^22:00 às 23:00/ }).check();
      await page.getByRole("checkbox", { name: /^00:00 às 01:00/ }).check();
      // Teclado: "Salvar" continua focado durante e depois do envio.
      const salvar = page.getByRole("button", { name: "Salvar" });
      await salvar.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText(`Horários de ${data10} salvos.`)).toBeVisible();
      await expect(salvar).toBeFocused();
      await expect(dia10).toContainText("Parcial — 2 de 23 horários bloqueados");

      const dia11 = linhas.nth(10);
      const dia12 = linhas.nth(11);
      await dia11.getByRole("checkbox").check();
      await dia12.getByRole("checkbox").check();
      await expect(page.getByText("2 dia(s) selecionado(s)")).toBeVisible();
      const respostaLote = page.waitForResponse((r) => r.url().endsWith("/api/agenda/lote") && r.request().method() === "POST");
      // Teclado: o botão do lote continua focado depois do sucesso, mesmo indisponível (a seleção foi limpa).
      const indisponivel = page.getByRole("button", { name: "Marcar como indisponível" });
      await indisponivel.focus();
      await page.keyboard.press("Enter");
      const lote = (await (await respostaLote).json()) as { dias: Array<{ data: string; bloqueados: string[] }> };
      await expect(page.getByText("2 dia(s) atualizado(s).")).toBeVisible();
      await expect(indisponivel).toBeFocused();
      await expect(indisponivel).toBeDisabled(); // aria-disabled: nenhuma data selecionada
      await expect(dia11).toContainText("Indisponível");
      await expect(dia12).toContainText("Indisponível");

      // BLOCOS (frontend) tem a mesma ordem e o mesmo conteúdo dos rótulos da API.
      await dia11.getByRole("button", { name: "Horários" }).click();
      const blocosDaTela = await page.locator('#painel-dia input[name="bloqueado"]')
        .evaluateAll((campos) => campos.map((campo) => (campo as HTMLInputElement).value));
      expect(blocosDaTela).toHaveLength(23);
      expect(blocosDaTela).toEqual(lote.dias[0]?.bloqueados);

      const visitante = await browser.newPage();
      try {
        await visitante.goto(`/artistas/${slugDe(nome)}`);
        const agenda = visitante.getByRole("region", { name: "Agenda" });
        const proximoPublico = agenda.getByRole("button", { name: "Próximo mês" });
        await expect(proximoPublico).toBeEnabled();
        await proximoPublico.click();
        const linha = agenda.locator("tbody tr").filter({ hasText: data10 });
        await expect(linha).toContainText("Parcial — 2 de 23 horários bloqueados");
        await linha.getByRole("button", { name: "Ver horários" }).click();
        await expect(agenda.getByText("22:00 às 23:00 — Bloqueado")).toBeVisible();
        await expect(agenda.getByText("06:00 às 07:00 — Livre")).toBeVisible();
      } finally {
        await visitante.close();
      }
    } finally {
      await contexto.close();
    }
  });

  test("relógio atrasado abre num mês válido, e navegar pelo teclado mantém o foco", async ({ browser }) => {
    const { contexto, page } = await comoArtista(browser);
    try {
      // Aparelho 40 dias atrasado: o mês calculado no navegador fica antes do período aceito pelo backend.
      await page.clock.setFixedTime(new Date(Date.now() - 40 * 24 * 60 * 60 * 1000));
      const recusa = page.waitForResponse((r) => /\/api\/agenda\/\d{4}-\d{2}$/.test(r.url()) && r.status() === 400);
      await page.goto("/agenda");
      await recusa;
      const legenda = page.locator("caption");
      await expect(legenda).toHaveText(/^Dias de /);
      const anterior = page.getByRole("button", { name: "Mês anterior" });
      const proximo = page.getByRole("button", { name: "Próximo mês" });
      await expect(anterior).toBeDisabled(); // aria-disabled no primeiro mês
      await expect(page.getByText("Mês fora do período")).toHaveCount(0);

      // Teclado: o botão acionado continua focado durante e depois da carga, inclusive ao chegar no limite.
      await proximo.focus();
      for (let i = 0; i < 2; i++) {
        const antes = (await legenda.textContent()) ?? "";
        await page.keyboard.press("Enter");
        await expect(legenda).not.toHaveText(antes);
        await expect(proximo).toBeFocused();
      }
      await anterior.focus();
      for (let i = 0; i < 2; i++) {
        const antes = (await legenda.textContent()) ?? "";
        await page.keyboard.press("Enter");
        await expect(legenda).not.toHaveText(antes);
        await expect(anterior).toBeFocused();
      }
      await expect(anterior).toBeDisabled(); // de volta ao primeiro mês: indisponível, mas ainda focado
    } finally {
      await contexto.close();
    }
  });

  test("fechar o painel do dia devolve o foco ao botão Horários daquele dia", async ({ browser }) => {
    const { contexto, page } = await comoArtista(browser);
    try {
      await page.goto("/agenda");
      await irParaProximoMes(page);
      const botao = page.locator("tbody tr").nth(9).getByRole("button", { name: "Horários" });
      const id = await botao.getAttribute("id");
      expect(id).toMatch(/^horarios-\d{4}-\d{2}-\d{2}$/);
      await botao.click();
      await expect(page.locator("#painel-dia")).toBeVisible();
      await page.getByRole("button", { name: "Fechar" }).click();
      await expect(page.locator("#painel-dia")).toHaveCount(0);
      await expect(page.locator(`#${id}`)).toBeFocused();
    } finally {
      await contexto.close();
    }
  });
});

// Papel errado sem cadastro novo: o admin do global-setup (o contratante fica coberto pelo 403 do backend e pelo porteiro).
test("admin não vê o menu Agenda e recebe 404 em /agenda", async ({ page }) => {
  await entrarComoAdmin(page);
  await expect(page.getByRole("link", { name: "Agenda" })).toHaveCount(0);
  const resposta = await page.goto("/agenda");
  expect(resposta?.status()).toBe(404);
});
```

- [ ] **Passo 1:** aplique os trechos em `page.tsx` e substitua o `agenda.spec.ts`.
- [ ] **Passo 2:** Run `cd frontend && npm run typecheck && npm test && npx playwright test --list tests/agenda.spec.ts`. Depois, `grep -nE "className|style=" app/agenda/page.tsx; echo "grep: $?"`.
  Esperado: sem erros de typecheck; `ℹ fail 0`; 4 testes listados (3 no bloco em série e 1 do admin); `grep: 1`.
- [ ] **Passo 3 (Pedro, com a porta 3000 livre):** reinicie o backend e rode a suíte inteira, como no Passo 6 da Task 11.
  Esperado: todos passando, com 10 cadastros na execução (1 da agenda e 9 dos outros specs) e nenhum 429.

**Arquivos alterados:** `frontend/app/agenda/page.tsx`, `frontend/tests/agenda.spec.ts`.

**Fim da Etapa 6.** Em seguida, a revisão final integrada confere a funcionalidade inteira contra os critérios de aceitação da Spec.

---

## Rastreabilidade: critérios de aceitação da Spec → evidência

| Critério | Onde é verificado |
|---|---|
| 1. Menu e acesso por papel | Task 6 (403 para contratante e admin), Task 7 (`areaRestrita`), Task 11/11A (E2E do admin, curl 302) |
| 2. Mês sem gravação, tudo disponível | Task 6 (HTTP), Task 9 (manual) |
| 3. Salvar blocos, parcial, recarregar, liberar | Tasks 5 e 6, Task 11 (E2E) |
| 4. Indisponível por 23 blocos ou lote; disponível libera | Tasks 5 e 6, Task 11 (E2E) |
| 5. Lote tudo ou nada | Task 5 (`gravacoes` = 0), Task 6 (HTTP), Task 4 (rollback no PG) |
| 6. 05:00 recusado e ordem 06…04 | Tasks 1, 5, 6 e 8; E2E (`BLOCOS` × API) |
| 7. Virada às 05:00 | Task 2 (`hojeDaAgenda`), Task 5 (02:00 × 05:00), Task 8 (`mesAtual`) |
| 8. Ontem e horizonte + 1 não editáveis; limites de mês | Tasks 2, 5 e 6; Task 9 (controles desabilitados); Task 9B e E2E da Task 11 (limite com `aria-disabled` e foco mantido) |
| 9. Página pública e 404 | Tasks 5 e 6 (serviço e HTTP públicos), Task 11 (E2E do visitante) |
| 10. Concorrência sem erro de PK | Task 4 (20 gravações simultâneas; lote × dia) |
| 11. Sem CSS, `className` ou `style` | `grep` das Tasks 9 e 10; revisão |
| 12. Typecheck e testes | Fim de cada etapa; Task 11 |
| 13. Relógio do aparelho fora do período não trava as telas | Task 9A (serviço, HTTP, `mesDentroDosLimites`), Task 10, Task 11 (E2E com relógio atrasado) |
