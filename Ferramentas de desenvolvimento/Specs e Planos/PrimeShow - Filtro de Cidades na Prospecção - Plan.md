---
tipo: plan
projeto: PrimeShow
status: implementado (Tarefas 1 a 14); pendente E2E com login e conferência manual do CA1
data: 2026-11-12
spec: "[[PrimeShow - Filtro de Cidades na Prospecção - Spec]]"
---

# Filtro de Cidades na Prospecção - Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans` para executar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Goal:** Permitir que o admin escolha o estado digitando (datalist nativo) e marque de 1 a 20 cidades opcionais desse estado, com a regra estrita de território, persistência, prompt, Excel e rótulos ajustados.

**Architecture:** O backend é a única fonte da lista do IBGE. O módulo `prospeccao/municipios.ts` lê o `data/municipios.json.gz` existente e guarda só id, nome e UF. Ele valida e resolve os códigos IBGE no contrato Zod e atende `GET /leads/municipios/:uf`. A pesquisa grava uma foto `[{id, nome}]` em `ps_pesquisas.cidades` (migração v2). Com cidades, o planejador usa a cidade como território e 7 categorias, e `pertenceAoFiltro` aplica a regra estrita. O frontend usa só elementos nativos: `<input list>` para o estado e um `<fieldset>` com busca e checkboxes para as cidades.

**Tech Stack:** Node 22 + TypeScript (tsx, `node:test`), Zod 4, PostgreSQL (`pg`), ExcelJS, Next.js 16 / React 19, Playwright (Edge), proxy `frontend/rotas-api.mjs`.

---

## Regras de execução (valem para todas as tarefas)

- **NUNCA commitar.** Não há passos de commit: o usuário faz os commits. Não rode `git add`, `git commit` nem `git stash`.
- **Frontend sem CSS novo.** Não crie nem edite `.css`. Os elementos novos usam HTML nativo e, no máximo, as classes que já existem (`prospeccao-ajuda`, `prospeccao-botao`, `form-error`).
- **Preservar a alteração não commitada de `backend/src/prospeccao/schema.ts`**, que é a criação condicional do schema com o comentário sobre `CREATE SCHEMA IF NOT EXISTS`. A Tarefa 7 traz o arquivo completo já com ela.
- Repositório: `C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW`. Os comandos estão em PowerShell; use `npm.cmd` no Windows.
- Os testes do backend rodam com `node --import tsx --test`. O `tsconfig` do backend inclui só `src/`, então os testes não passam pelo typecheck: o `npm.cmd run typecheck` confere apenas o código de produção.
- **Testes de PostgreSQL** (`backend/test/prospeccao-pg.test.ts`):
  - só rodam com `PROSPECCAO_TEST_DATABASE` apontando para um banco **de teste** (nome `primeshow_*test*`), além das variáveis `PG*` do `backend/.env`;
  - a Tarefa 7 apaga e recria a coluna `cidades`, então **nunca** rode esses testes fora do banco de teste;
  - sem banco de teste disponível, avise a sessão principal em vez de pular.
- **Testes E2E:**
  - exigem o frontend rodando com o código novo, ou seja, `cd frontend; npm.cmd run dev` ou o container reconstruído, com o backend ativo para o login;
  - exigem `E2E_ADMIN_SENHA` definido no ambiente (ver `frontend/README.md`, seção Verificação) e, se a porta for outra, `FRONTEND_TEST_URL`;
  - todas as rotas de prospecção e de municípios são interceptadas no navegador.

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/prospeccao/municipios.ts` | Criar | Lista leve de municípios do IBGE por UF e por código, com cache por processo |
| `backend/src/prospeccao/tipos.ts` | Modificar | `CidadePesquisa`; `Pesquisa.cidades`; payload `cidade/cidadeId` |
| `backend/src/prospeccao/contratos.ts` | Modificar | `MAX_CIDADES`; validação e resolução de `cidades` |
| `backend/src/prospeccao/geografia.ts` | Modificar | `FiltroTerritorio`; `pertenceAoFiltro({uf, cidade}, filtro)` estrito |
| `backend/src/prospeccao/qualificacao.ts` | Modificar | Chamada nova de `pertenceAoFiltro` |
| `backend/src/prospeccao/planejador.ts` | Modificar | Território por cidade, 7 categorias, chaves antigas inalteradas |
| `backend/src/prospeccao/openai.ts` | Modificar | `criterioWeb` com variante por município |
| `backend/src/prospeccao/excel.ts` | Modificar | Linha "Cidades" |
| `backend/src/prospeccao/schema.ts` | Modificar | Migração v2 (coluna e CHECK) |
| `backend/src/prospeccao/store.ts` | Modificar | `Linha`/`mapear`; `criar` com conjunto de cidades e JSON |
| `backend/src/prospeccao/rotas.ts` | Modificar | `GET /leads/municipios/:uf`; mensagem 400 |
| `frontend/rotas-api.mjs` | Modificar | Rota `/api/leads/municipios/:uf` e parâmetro `:uf` |
| `frontend/lib/prospeccao.ts` | Modificar | `MAX_CIDADES`, `NOMES_UF`, `normalizar`, `rotuloUf`, `ufDoTexto`, `municipiosSchema`, `cidades` nos schemas, `territorio()` |
| `frontend/components/prospeccao/cidades.tsx` | Criar | Seletor de cidades: busca a lista, filtra e mostra as checkboxes |
| `frontend/components/prospeccao/painel.tsx` | Modificar | Campo de estado com datalist; `cidadesMarcadas`; envio e chave |
| `backend/test/prospeccao.test.ts`, `backend/test/prospeccao-pg.test.ts`, `frontend/test/rotas-api.test.mjs`, `frontend/tests/prospeccao.spec.ts`, `frontend/tests/prospeccao-fixtures.ts` | Modificar | Testes |

## Etapas sugeridas para revisão

| Etapa | Tarefas | Conteúdo | Verificação de fechamento |
|---|---|---|---|
| **1 - Domínio backend (sem banco)** | 1-6 | municípios, contrato, território e qualificação, planejador, prompt, Excel | `cd backend; npm.cmd run typecheck; npm.cmd test` |
| **2 - Persistência, rota e proxy** | 7-10 | migração v2, store, endpoint, proxy | backend typecheck + test + teste PG; `cd frontend; npm.cmd test` |
| **3 - Frontend e E2E** | 11-14 | contrato do frontend, estado com datalist, seletor de cidades, rótulo | `cd frontend; npm.cmd run typecheck; npm.cmd run test:e2e -- tests/prospeccao.spec.ts` |
| **Final** | 15 | Verificação integrada | Todos os comandos da Tarefa 15 |

---

# ETAPA 1 - Domínio backend (sem banco)

### Tarefa 1: Lista leve de municípios do IBGE

**Files:**
- Create: `backend/src/prospeccao/municipios.ts`
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever o teste que falha**

Em `backend/test/prospeccao.test.ts`, troque a linha 7:
```ts
import { estadosDoFiltro, REGIOES } from '../src/prospeccao/geografia.js';
```
por:
```ts
import { estadosDoFiltro, pertenceAoFiltro, REGIOES, UFS } from '../src/prospeccao/geografia.js';
import { municipiosDaUf, municipioPorId } from '../src/prospeccao/municipios.js';
```
No fim do arquivo, acrescente:
```ts
test('municípios do IBGE: lista leve por UF, ordenada, e busca por código', () => {
  const sp = municipiosDaUf('SP');
  assert.equal(sp.length, 645);
  assert.equal(municipiosDaUf('MG').length, 853);
  assert.equal(UFS.reduce((total, uf) => total + municipiosDaUf(uf).length, 0), 5570);
  assert.deepEqual(sp.map(m => m.nome), [...sp.map(m => m.nome)].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  assert.deepEqual(municipioPorId('3550308'), { id: '3550308', nome: 'São Paulo', uf: 'SP' });
  assert.ok(sp.some(m => m.nome === 'São José dos Campos'));
  assert.ok(sp.every(m => Object.keys(m).sort().join(',') === 'id,nome,uf'));
  assert.deepEqual(municipiosDaUf('XX'), []);
  assert.equal(municipioPorId('9999999'), undefined);
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` para `../src/prospeccao/municipios.js`.

- [x] **Step 3: Implementar**

Crie `backend/src/prospeccao/municipios.ts`:
```ts
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { UFS } from './geografia.js';

export interface Municipio { id: string; nome: string; uf: string }
interface Indice { porUf: Map<string, Municipio[]>; porId: Map<string, Municipio> }
let indice: Indice | undefined;

/** Lê a malha do IBGE uma vez por processo e guarda só id, nome e UF; os polígonos ficam para o coletor de lixo. */
function carregar(): Indice {
  if (indice) return indice;
  const brutos = JSON.parse(gunzipSync(readFileSync(new URL('../../data/municipios.json.gz', import.meta.url))).toString('utf8')) as Array<{ id: string; cidade: string; uf: string }>;
  const porUf = new Map<string, Municipio[]>();
  const porId = new Map<string, Municipio>();
  for (const { id, cidade, uf } of brutos) {
    const municipio = { id, nome: cidade, uf };
    porId.set(id, municipio);
    const lista = porUf.get(uf) ?? [];
    lista.push(municipio);
    porUf.set(uf, lista);
  }
  for (const lista of porUf.values()) lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  indice = { porUf, porId };
  return indice;
}

export function municipiosDaUf(uf: string): Municipio[] {
  return UFS.includes(uf) ? [...(carregar().porUf.get(uf) ?? [])] : [];
}

export function municipioPorId(id: string): Municipio | undefined {
  return carregar().porId.get(id);
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: PASS em todos os testes do arquivo, incluindo "municípios do IBGE" (`# fail 0`).

---

### Tarefa 2: Tipos e contrato de entrada com cidades

**Files:**
- Modify: `backend/src/prospeccao/tipos.ts:1-25`
- Modify: `backend/src/prospeccao/contratos.ts` (arquivo inteiro)
- Modify: `backend/src/prospeccao/store.ts:8,11-15,34`
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever o teste que falha**

Em `backend/test/prospeccao.test.ts`, na linha 18 (fixture `pesquisa`), troque `regiao: null, uf: null,` por `regiao: null, uf: null, cidades: null,`.

No fim do arquivo, acrescente:
```ts
test('contratos: cidades opcionais, da UF escolhida, únicas, de 1 a 20 e resolvidas pelo IBGE', () => {
  const ok = NovaPesquisaSchema.safeParse(nova({ uf: 'SP', cidades: ['3552205', '3509502'] }));
  if (!ok.success) throw ok.error;
  assert.deepEqual(ok.data.cidades, [{ id: '3509502', nome: 'Campinas' }, { id: '3552205', nome: 'Sorocaba' }]);
  const vinteEUma = municipiosDaUf('SP').slice(0, 21).map(m => m.id);
  assert.ok(NovaPesquisaSchema.safeParse(nova({ uf: 'SP', cidades: vinteEUma.slice(0, 20) })).success);
  const semCidades = NovaPesquisaSchema.safeParse(nova({ uf: 'SP' }));
  if (!semCidades.success) throw semCidades.error;
  assert.equal(semCidades.data.cidades, undefined);
  for (const input of [
    nova({ cidades: ['3509502'] }),
    nova({ uf: 'RJ', cidades: ['3509502'] }),
    nova({ uf: 'SP', cidades: ['9999999'] }),
    nova({ uf: 'SP', cidades: ['350950'] }),
    nova({ uf: 'SP', cidades: ['3509502', '3509502'] }),
    nova({ uf: 'SP', cidades: [] }),
    nova({ uf: 'SP', cidades: vinteEUma }),
  ]) assert.equal(NovaPesquisaSchema.safeParse(input).success, false, JSON.stringify(input));
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: FAIL em "contratos: cidades opcionais…": o `strictObject` recusa a chave `cidades` ("Unrecognized key").

- [x] **Step 3: Implementar**

Em `backend/src/prospeccao/tipos.ts`:

Depois da linha 1 (`import type { Regiao } …`), acrescente:
```ts
export interface CidadePesquisa { id: string; nome: string }
```
Na interface `Pesquisa`, troque a linha
```ts
  id: string; estado: Estado; quantidade: number; regiao: Regiao | null; uf: string | null;
```
por
```ts
  id: string; estado: Estado; quantidade: number; regiao: Regiao | null; uf: string | null; cidades: CidadePesquisa[] | null;
```
Na interface `Tarefa`, troque
```ts
  id: string; pesquisaId: string; tipo: 'web' | 'rede'; payload: { uf?: string; categoria?: string; rodada?: number; entidade?: 'agent' | 'space'; pagina?: number };
```
por
```ts
  id: string; pesquisaId: string; tipo: 'web' | 'rede'; payload: { uf?: string; cidade?: string; cidadeId?: string; categoria?: string; rodada?: number; entidade?: 'agent' | 'space'; pagina?: number };
```

Substitua `backend/src/prospeccao/contratos.ts` inteiro por:
```ts
import { z } from 'zod';
import { REGIOES, UFS, type Regiao } from './geografia.js';
import { municipioPorId } from './municipios.js';
import type { CidadePesquisa } from './tipos.js';
export const MAX_CIDADES = 20;
export interface NovaPesquisa {
  quantidade: number; regiao?: Regiao; uf?: string; chaveSolicitacao: string;
  /** Resolvidas pelo IBGE e em ordem alfabética; ausente quando a busca cobre o estado inteiro. */
  cidades?: CidadePesquisa[];
}
export const NovaPesquisaSchema = z.strictObject({
  quantidade: z.number().int().min(1).max(1000),
  regiao: z.enum(Object.keys(REGIOES) as [keyof typeof REGIOES, ...(keyof typeof REGIOES)[]]).optional(),
  uf: z.string().refine(uf => UFS.includes(uf), 'UF inválida.').optional(),
  cidades: z.array(z.string().regex(/^\d{7}$/, 'Código IBGE inválido.')).min(1).max(MAX_CIDADES).optional(),
  chaveSolicitacao: z.uuid(),
}).superRefine((valor, ctx) => {
  if (valor.regiao && valor.uf && !(REGIOES[valor.regiao] as readonly string[]).includes(valor.uf)) {
    ctx.addIssue({ code: 'custom', path: ['uf'], message: 'A UF não pertence à região escolhida.' });
  }
  if (!valor.cidades) return;
  if (!valor.uf) { ctx.addIssue({ code: 'custom', path: ['cidades'], message: 'Escolha o estado das cidades.' }); return; }
  if (new Set(valor.cidades).size !== valor.cidades.length) ctx.addIssue({ code: 'custom', path: ['cidades'], message: 'Cidade repetida.' });
  for (const [indice, id] of valor.cidades.entries()) {
    if (municipioPorId(id)?.uf !== valor.uf) ctx.addIssue({ code: 'custom', path: ['cidades', indice], message: 'A cidade não pertence ao estado escolhido.' });
  }
}).transform(({ cidades, ...resto }): NovaPesquisa => ({
  ...resto,
  // O transform do Zod 4 só roda sem issues, então todo id já foi conferido no superRefine.
  ...(cidades && { cidades: cidades.map((id): CidadePesquisa => ({ id, nome: municipioPorId(id)!.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) }),
}));
export const ESTADOS_ABERTOS = ['na_fila', 'executando', 'pausada'] as const;
export const ESTADOS_TERMINAIS = ['concluida', 'parcial', 'falhou', 'cancelada'] as const;
```

Em `backend/src/prospeccao/store.ts`:
- linha 8: troque `import { ErroProspeccao, type Candidato, type Estado,` por `import { ErroProspeccao, type Candidato, type CidadePesquisa, type Estado,`;
- linha 12: troque `id: string; estado: Estado; quantidade: number; regiao: Pesquisa['regiao']; uf: string | null;` por `id: string; estado: Estado; quantidade: number; regiao: Pesquisa['regiao']; uf: string | null; cidades: CidadePesquisa[] | null;`;
- linha 34: troque `return { id: l.id, estado: l.estado, quantidade: l.quantidade, regiao: l.regiao, uf: l.uf,` por `return { id: l.id, estado: l.estado, quantidade: l.quantidade, regiao: l.regiao, uf: l.uf, cidades: l.cidades,`.

A coluna só passa a existir na Tarefa 7. Até lá, `l.cidades` vem `undefined` em tempo de execução, o que não afeta nenhum teste sem banco.

- [x] **Step 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts; npm.cmd run typecheck`
Expected: PASS (`# fail 0`) e typecheck sem erros.

---

### Tarefa 3: Regra de território com cidades e qualificação

**Files:**
- Modify: `backend/src/prospeccao/geografia.ts` (arquivo inteiro)
- Modify: `backend/src/prospeccao/qualificacao.ts:9`
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever os testes que falham**

No fim de `backend/test/prospeccao.test.ts`:
```ts
test('território: sem cidades vale a UF; com cidades a regra é estrita e ignora acento, caixa e pontuação', () => {
  assert.equal(pertenceAoFiltro({ uf: 'df', cidade: null }, { uf: 'DF' }), true);
  assert.equal(pertenceAoFiltro({ uf: null, cidade: 'Brasília' }, { uf: 'DF' }), false);
  const filtro = { uf: 'SP', cidades: [{ id: '3550308', nome: 'São Paulo' }, { id: '3545803', nome: "Santa Bárbara d'Oeste" }] };
  for (const cidade of ['São Paulo', 'SAO PAULO', 'sao paulo', 'Santa Barbara D Oeste', "santa bárbara d'oeste"]) assert.equal(pertenceAoFiltro({ uf: 'SP', cidade }, filtro), true, cidade);
  for (const cidade of [null, '', 'Campinas', 'São Paulo - SP', 'Osasco']) assert.equal(pertenceAoFiltro({ uf: 'SP', cidade }, filtro), false, String(cidade));
  assert.equal(pertenceAoFiltro({ uf: 'RJ', cidade: 'São Paulo' }, filtro), false);
  const bomJesus = { uf: 'PI', cidades: [{ id: '2201903', nome: 'Bom Jesus' }] };
  assert.equal(pertenceAoFiltro({ uf: 'PI', cidade: 'Bom Jesus' }, bomJesus), true);
  assert.equal(pertenceAoFiltro({ uf: 'RS', cidade: 'Bom Jesus' }, bomJesus), false);
});
test('qualificação com cidades marcadas descarta outra cidade e aceita a marcada', async () => {
  const signal = new AbortController().signal;
  const fake = async () => [{ valor: 'shows@example.org', fonteUrl: 'https://example.org', evidencia: 'Publicado', coletadoEm: new Date().toISOString() }];
  const comCidades: Pesquisa = { ...pesquisa, uf: 'SP', cidades: [{ id: '3509502', nome: 'Campinas' }] };
  assert.ok((await qualificar({ ...candidato(), uf: 'SP', cidade: 'CAMPINAS' }, comCidades, signal, fake)).lead);
  const fora = await qualificar({ ...candidato(), uf: 'SP', cidade: 'Sorocaba' }, comCidades, signal, fake);
  assert.equal(fora.lead, undefined);
  assert.equal(fora.motivo, 'Localização ausente ou fora do recorte.');
  assert.equal((await qualificar({ ...candidato(), uf: 'SP', cidade: null }, comCidades, signal, fake)).lead, undefined);
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: FAIL nos dois testes novos. A assinatura atual recebe `uf: string`, então o objeto passado não bate com a lista e `pertenceAoFiltro({uf:'df'…})` devolve `false`. A qualificação com "Sorocaba" é aceita.

- [x] **Step 3: Implementar**

Substitua `backend/src/prospeccao/geografia.ts` inteiro por:
```ts
import { normalizarTexto } from './evidencias.js';
import type { CidadePesquisa } from './tipos.js';
export const REGIOES = {
  Norte: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'],
  Nordeste: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
  'Centro-Oeste': ['DF', 'GO', 'MT', 'MS'],
  Sudeste: ['ES', 'MG', 'RJ', 'SP'],
  Sul: ['PR', 'RS', 'SC'],
} as const;
export type Regiao = keyof typeof REGIOES;
export const UFS = Object.values(REGIOES).flat() as readonly string[];
export interface FiltroTerritorio { regiao?: Regiao | null; uf?: string | null; cidades?: CidadePesquisa[] | null }
export function estadosDoFiltro(filtro: FiltroTerritorio): string[] {
  return filtro.uf ? [filtro.uf] : filtro.regiao ? [...REGIOES[filtro.regiao]] : [...UFS];
}
/** Com cidades marcadas a regra é estrita: mesma UF e mesmo município, comparados sem acento, caixa ou pontuação. */
export function pertenceAoFiltro(local: { uf: string | null; cidade: string | null }, filtro: FiltroTerritorio): boolean {
  const uf = local.uf?.toUpperCase();
  if (!uf || !estadosDoFiltro(filtro).includes(uf)) return false;
  if (!filtro.cidades?.length) return true;
  const cidade = normalizarTexto(local.cidade ?? '');
  return !!cidade && filtro.cidades.some(c => normalizarTexto(c.nome) === cidade);
}
```

Em `backend/src/prospeccao/qualificacao.ts`, linha 9, troque
```ts
  if (!pertenceAoFiltro(c.uf, p)) return { candidato: c, motivo: 'Localização ausente ou fora do recorte.' };
```
por
```ts
  if (!pertenceAoFiltro({ uf: c.uf, cidade: c.cidade }, p)) return { candidato: c, motivo: 'Localização ausente ou fora do recorte.' };
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts; npm.cmd run typecheck`
Expected: PASS (`# fail 0`), inclusive o teste antigo "qualificação não conta telefone, artista, UF errada…". Typecheck sem erros.

---

### Tarefa 4: Planejador por cidade (7 categorias) com o plano antigo inalterado

**Files:**
- Modify: `backend/src/prospeccao/planejador.ts` (arquivo inteiro)
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever os testes que falham**

No fim de `backend/test/prospeccao.test.ts`:
```ts
/** Cópia literal do algoritmo anterior: caracteriza o plano sem cidades. */
function planoAnterior(ufs: string[], quantidade: number, maxChamadas: number) {
  const tarefas: Array<{ chave: string; payload: unknown; prioridade: number }> = [];
  const rodadas = Math.max(1, Math.ceil(quantidade / (ufs.length * 8 * 5)));
  for (let rodada = 0; rodada < rodadas; rodada++) for (let faixa = 0; faixa < 8; faixa++) for (const [indiceUf, uf] of ufs.entries()) {
    if (tarefas.length >= maxChamadas) break;
    const categoria = (faixa + indiceUf) % 8;
    tarefas.push({ chave: `web:${uf}:${categoria}:${rodada}`, payload: { uf, categoria: CATEGORIAS[categoria], rodada }, prioridade: tarefas.length * 2 + 1 });
  }
  return tarefas;
}
test('planejamento sem cidades é idêntico ao anterior', () => {
  const resumir = (lista: Array<{ chave: string; payload: unknown; prioridade: number }>) => lista.map(({ chave, payload, prioridade }) => ({ chave, payload, prioridade }));
  for (const [filtro, ufs] of [[nova({ quantidade: 1000 }), estadosDoFiltro({})], [nova({ uf: 'DF', quantidade: 50 }), ['DF']], [nova({ regiao: 'Sul', quantidade: 300 }), estadosDoFiltro({ regiao: 'Sul' })]] as const) {
    assert.deepEqual(resumir(planejar(filtro, config)), planoAnterior([...ufs], filtro.quantidade, config.maxChamadas));
  }
});
test('planejamento por cidade: 7 categorias, cada cidade no início e 140 combinações com 20 cidades', () => {
  const tres = [{ id: '3509502', nome: 'Campinas' }, { id: '3548500', nome: 'Santos' }, { id: '3552205', nome: 'Sorocaba' }];
  const tarefas = planejar({ ...nova({ uf: 'SP' }), cidades: tres }, config);
  assert.equal(tarefas.length, 21);
  assert.ok(tarefas.every(t => t.payload.categoria !== CATEGORIAS[1]));
  assert.deepEqual(new Set(tarefas.slice(0, 3).map(t => t.payload.cidadeId)), new Set(tres.map(c => c.id)));
  assert.equal(new Set(tarefas.map(t => t.chave)).size, tarefas.length);
  assert.ok(tarefas.every(t => t.payload.uf === 'SP' && typeof t.payload.cidade === 'string' && /^web:SP:\d{7}:\d:\d+$/.test(t.chave)));
  const vinte = municipiosDaUf('SP').slice(0, 20).map(({ id, nome }) => ({ id, nome }));
  const grande = planejar({ ...nova({ quantidade: 1000, uf: 'SP' }), cidades: vinte }, config);
  assert.equal(grande.length, config.maxChamadas);
  const primeiraRodada = new Set(grande.filter(t => t.payload.rodada === 0).map(t => `${t.payload.cidadeId}|${t.payload.categoria}`));
  assert.equal(primeiraRodada.size, 140);
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: "planejamento sem cidades é idêntico ao anterior" PASSA, porque é a caracterização. "planejamento por cidade…" FALHA: são 8 tarefas por UF e não 21, e `cidadeId` vem `undefined`.

- [x] **Step 3: Implementar**

Substitua `backend/src/prospeccao/planejador.ts` inteiro por:
```ts
import type { NovaPesquisa } from './contratos.js';
import { estadosDoFiltro } from './geografia.js';
import type { ConfigProspeccao } from './config.js';
import type { CidadePesquisa } from './tipos.js';
export const CATEGORIAS = ['prefeituras e secretarias de cultura ou turismo', 'órgãos estaduais que contratam apresentações musicais', 'casas de shows', 'casas noturnas com música ao vivo', 'festivais de música', 'organizadores de eventos culturais', 'produtoras de eventos e shows', 'outros espaços e organizações que contratam shows'] as const;
/** Órgão estadual raramente fica sediado no município marcado; com cidades, essa categoria só gastaria chamadas. */
const CATEGORIA_ORGAOS_ESTADUAIS = 1;
export interface TarefaPlanejada { chave: string; tipo: 'web' | 'rede'; payload: Record<string, unknown>; prioridade: number }
export function planejar(filtro: NovaPesquisa, config: ConfigProspeccao): TarefaPlanejada[] {
  const uf = filtro.uf;
  const territorios: Array<{ uf: string; cidade?: CidadePesquisa }> = filtro.cidades?.length && uf
    ? filtro.cidades.map(cidade => ({ uf, cidade }))
    : estadosDoFiltro(filtro).map(estado => ({ uf: estado }));
  const porCidade = territorios.some(t => t.cidade);
  const categorias = CATEGORIAS.map((_, indice) => indice).filter(indice => !porCidade || indice !== CATEGORIA_ORGAOS_ESTADUAIS);
  const tarefas: TarefaPlanejada[] = [];
  // Rodadas alternam categorias e territórios. O plano é finito e persistido na criação.
  const rodadas = Math.max(1, Math.ceil(filtro.quantidade / (territorios.length * categorias.length * 5)));
  for (let rodada = 0; rodada < rodadas; rodada++) for (let faixa = 0; faixa < categorias.length; faixa++) for (const [indice, territorio] of territorios.entries()) {
    if (tarefas.length >= config.maxChamadas) break;
    const categoria = categorias[(faixa + indice) % categorias.length]!;
    const prioridade = tarefas.length * 2 + 1;
    const { cidade } = territorio;
    tarefas.push(cidade
      ? { chave: `web:${territorio.uf}:${cidade.id}:${categoria}:${rodada}`, tipo: 'web', payload: { uf: territorio.uf, cidade: cidade.nome, cidadeId: cidade.id, categoria: CATEGORIAS[categoria], rodada }, prioridade }
      : { chave: `web:${territorio.uf}:${categoria}:${rodada}`, tipo: 'web', payload: { uf: territorio.uf, categoria: CATEGORIAS[categoria], rodada }, prioridade });
  }
  if (config.redeHabilitada && config.redeHomologada) for (const entidade of ['space', 'agent']) tarefas.push({ chave: `rede:${entidade}:1`, tipo: 'rede', payload: { entidade, pagina: 1 }, prioridade: entidade === 'space' ? 0 : 2 });
  return tarefas;
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts; npm.cmd run typecheck`
Expected: PASS (`# fail 0`), inclusive o teste antigo "planejamento finito distribui territórios…". Typecheck sem erros.

---

### Tarefa 5: Prompt restrito ao município

**Files:**
- Modify: `backend/src/prospeccao/openai.ts:6-13`
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever o teste que falha**

No topo de `backend/test/prospeccao.test.ts`, depois da linha `import { gerarExcel } …`, acrescente:
```ts
import { criterioWeb } from '../src/prospeccao/openai.js';
import { ResearchRequestSchema } from '../src/contracts.js';
```
Troque `import type { Pesquisa, Candidato, Lead } from '../src/prospeccao/tipos.js';` por `import type { Pesquisa, Candidato, Lead, Tarefa } from '../src/prospeccao/tipos.js';`.

No fim do arquivo:
```ts
test('prompt: município restringe o território; sem cidade o texto é o anterior; pior caso cabe em 1.500', () => {
  const tarefa = (payload: Tarefa['payload']): Tarefa => ({ id: randomUUID(), pesquisaId: pesquisa.id, tipo: 'web', payload, token: randomUUID(), tentativas: 1 });
  const semCidade = criterioWeb(tarefa({ uf: 'DF', categoria: CATEGORIAS[2], rodada: 0 }), pesquisa, []);
  assert.equal(semCidade, `Encontre possíveis CONTRATANTES de shows musicais, categoria: ${CATEGORIAS[2]}, exclusivamente no estado DF, Brasil. ` +
    'Rodada 1: diversifique os municípios e as organizações. É obrigatório encontrar e-mail institucional/comercial publicado com URL e trecho da fonte. ' +
    'Não traga organizações com apenas telefone/WhatsApp. Não confunda artistas e fornecedores com o contratante. ' +
    'Registre em observacoes a evidência de que a organização promove/programa/contrata apresentações, com fonte. ' +
    'Meta total desta pesquisa: 1000 organizações únicas; neste lote até 10. Não repita: nenhuma organização analisada ainda.');
  const comCidade = criterioWeb(tarefa({ uf: 'SP', cidade: 'Campinas', cidadeId: '3509502', categoria: CATEGORIAS[0], rodada: 0 }), pesquisa, []);
  assert.match(comCidade, /exclusivamente no município de Campinas \(SP\), Brasil\./);
  assert.match(comCidade, /outros municípios/);
  assert.doesNotMatch(comCidade, /diversifique os municípios/);
  const longa = CATEGORIAS.reduce<string>((a, b) => (b.length > a.length ? b : a), '');
  const exclusoes = Array.from({ length: 50 }, (_, i) => `Organização analisada número ${i}`);
  const pior = criterioWeb(tarefa({ uf: 'MT', cidade: 'Vila Bela da Santíssima Trindade', cidadeId: '5105507', categoria: longa, rodada: 99 }), pesquisa, exclusoes);
  assert.ok(pior.length <= 1500, String(pior.length));
  assert.ok(ResearchRequestSchema.safeParse({ busca: pior, limite: 10 }).success);
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: FAIL em "prompt: município…" no `assert.match(… /exclusivamente no município de Campinas/)`, porque o prompt atual diz "no estado SP". A asserção do texto sem cidade passa.

- [x] **Step 3: Implementar**

Em `backend/src/prospeccao/openai.ts`, substitua a função `criterioWeb` (linhas 6-13) por:
```ts
export function criterioWeb(t: Tarefa, p: Pesquisa, excluir: string[]) {
  const exclusoes = excluir.join('; ').slice(0, 550);
  const rodada = (t.payload.rodada ?? 0) + 1;
  const territorio = t.payload.cidade
    ? `exclusivamente no município de ${t.payload.cidade} (${t.payload.uf}), Brasil. Não traga organizações sediadas em outros municípios, inclusive vizinhos, distritos com nome próprio ou da mesma região metropolitana; preencha cidade apenas com o nome do município, sem UF. ` +
      `Rodada ${rodada}: diversifique as organizações. `
    : `exclusivamente no estado ${t.payload.uf}, Brasil. Rodada ${rodada}: diversifique os municípios e as organizações. `;
  return `Encontre possíveis CONTRATANTES de shows musicais, categoria: ${t.payload.categoria}, ${territorio}` +
    `É obrigatório encontrar e-mail institucional/comercial publicado com URL e trecho da fonte. ` +
    `Não traga organizações com apenas telefone/WhatsApp. Não confunda artistas e fornecedores com o contratante. ` +
    `Registre em observacoes a evidência de que a organização promove/programa/contrata apresentações, com fonte. ` +
    `Meta total desta pesquisa: ${p.quantidade} organizações únicas; neste lote até 10. Não repita: ${exclusoes || 'nenhuma organização analisada ainda'}.`;
}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts; npm.cmd run typecheck`
Expected: PASS (`# fail 0`). O pior caso fica em cerca de 1.373 caracteres. Typecheck sem erros.

---

### Tarefa 6: Excel com a linha "Cidades"

**Files:**
- Modify: `backend/src/prospeccao/excel.ts:17`
- Test: `backend/test/prospeccao.test.ts`

- [x] **Step 1: Escrever o teste que falha**

No fim de `backend/test/prospeccao.test.ts`:
```ts
test('Excel registra as cidades da pesquisa ou o recorte completo', async () => {
  const linhaCidades = async (p: Pesquisa) => {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await gerarExcel(p, []));
    let valor: unknown;
    wb.getWorksheet('Pesquisa')!.eachRow(row => { if (row.getCell(1).value === 'Cidades') valor = row.getCell(2).value; });
    return valor;
  };
  assert.equal(await linhaCidades({ ...pesquisa, uf: 'SP', cidades: [{ id: '3509502', nome: 'Campinas' }, { id: '3552205', nome: 'Sorocaba' }] }), 'Campinas; Sorocaba');
  assert.equal(await linhaCidades(pesquisa), 'Todas do recorte');
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/prospeccao.test.ts`
Expected: FAIL com `undefined !== 'Campinas; Sorocaba'`.

- [x] **Step 3: Implementar**

Em `backend/src/prospeccao/excel.ts`, troque a linha 17
```ts
    ['Região', pesquisa.regiao ?? 'Brasil inteiro'], ['UF', pesquisa.uf ?? 'Todas do recorte'], ['Motivo', pesquisa.motivo ?? 'Pesquisa em andamento; arquivo parcial.'],
```
por
```ts
    ['Região', pesquisa.regiao ?? 'Brasil inteiro'], ['UF', pesquisa.uf ?? 'Todas do recorte'],
    ['Cidades', pesquisa.cidades?.length ? pesquisa.cidades.map(c => c.nome).join('; ') : 'Todas do recorte'],
    ['Motivo', pesquisa.motivo ?? 'Pesquisa em andamento; arquivo parcial.'],
```

- [x] **Step 4: Rodar e ver passar (fechamento da Etapa 1)**

Run: `cd backend; npm.cmd run typecheck; npm.cmd test`
Expected: typecheck sem erros. `npm test` com `# fail 0`; o teste PostgreSQL aparece como `# SKIP` se `PROSPECCAO_TEST_DATABASE` não estiver definido.

**Revisão da Etapa 1:** acione o Revisor.

---

# ETAPA 2 - Persistência, rota e proxy

### Tarefa 7: Migração v2 (coluna `cidades` com CHECK)

**Files:**
- Modify: `backend/src/prospeccao/schema.ts` (arquivo inteiro, preservando a alteração não commitada)
- Test: `backend/test/prospeccao-pg.test.ts`

> **Diferença em relação à Spec 6.3:** o CHECK usa `CASE`. O PostgreSQL não garante a ordem de avaliação do `AND`, e `jsonb_array_length` dá erro sobre um valor que não é array. A regra é a mesma.

- [x] **Step 1: Escrever o teste que falha**

Em `backend/test/prospeccao-pg.test.ts`, logo depois da linha 30 (`await store.initialize(); await store.initialize(); await store.heartbeat(idWorker);`), insira:
```ts
    await t.test('migração v2: banco na v1 ganha cidades com CHECK, de forma idempotente e sob concorrência', async () => {
      // Banco dedicado a testes (conferido acima): volta a tabela para a v1 e migra de novo.
      await pool.query('ALTER TABLE primeshow.ps_pesquisas DROP CONSTRAINT IF EXISTS ps_pesquisas_cidades_check, DROP COLUMN IF EXISTS cidades');
      await pool.query('DELETE FROM primeshow.ps_migracoes WHERE versao=2');
      await Promise.all([store.initialize(), store.initialize()]);
      await store.initialize();
      const coluna = await pool.query("SELECT data_type FROM information_schema.columns WHERE table_schema='primeshow' AND table_name='ps_pesquisas' AND column_name='cidades'");
      assert.equal(coluna.rows[0]?.data_type, 'jsonb');
      assert.equal((await pool.query('SELECT 1 FROM primeshow.ps_migracoes WHERE versao=2')).rowCount, 1);
      const inserir = (uf: string | null, cidades: string) => pool.query(
        'INSERT INTO primeshow.ps_pesquisas(id,dono,chave_solicitacao,quantidade,uf,cidades,fonte_rede,estado) VALUES($1,$2,$3,1,$4,$5::jsonb,$6,$7)',
        [randomUUID(), randomUUID(), randomUUID(), uf, cidades, { estado: 'nao_homologada', mensagem: null }, 'cancelada']);
      const vinteEUma = JSON.stringify(Array.from({ length: 21 }, (_, i) => ({ id: String(3500000 + i), nome: `C${i}` })));
      for (const [uf, cidades] of [[null, '[{"id":"3509502","nome":"Campinas"}]'], ['SP', '[]'], ['SP', '{"id":"3509502"}'], ['SP', vinteEUma]] as const) {
        await assert.rejects(inserir(uf, cidades), /ps_pesquisas_cidades_check/, cidades);
      }
    });
```

- [x] **Step 2: Rodar e ver falhar**

Run (PowerShell, com as variáveis `PG*` do backend no `.env`):
```powershell
cd backend
$env:PROSPECCAO_TEST_DATABASE = 'primeshow_prospeccao_test'
node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts
```
Expected: FAIL em "migração v2…" com `undefined !== 'jsonb'`.

- [x] **Step 3: Implementar**

Substitua `backend/src/prospeccao/schema.ts` inteiro por (as linhas da criação condicional do schema, com o comentário, são a alteração não commitada e ficam iguais):
```ts
import type pg from 'pg';
import { emTransacao } from '../transacao.js';
export async function inicializarProspeccao(pool: pg.Pool) {
  await emTransacao(pool, async c => {
    await c.query('SELECT pg_advisory_xact_lock(77834111)');
    // Em produção o schema já vem do infra/postgres/init-app.sh, e o usuário da aplicação não tem CREATE no banco.
    // CREATE SCHEMA IF NOT EXISTS exige esse privilégio mesmo quando o schema existe, então só cria quando falta.
    const schema = await c.query("SELECT 1 FROM pg_namespace WHERE nspname = 'primeshow'");
    if (!schema.rowCount) await c.query('CREATE SCHEMA primeshow');
    await c.query('CREATE TABLE IF NOT EXISTS primeshow.ps_migracoes (versao integer PRIMARY KEY, aplicada_em timestamptz NOT NULL DEFAULT now())');
    const aplicadas = new Set((await c.query<{ versao: number }>('SELECT versao FROM primeshow.ps_migracoes')).rows.map(r => r.versao));
    if (!aplicadas.has(1)) await c.query(`CREATE TABLE primeshow.ps_pesquisas (
      id uuid PRIMARY KEY, dono uuid NOT NULL, chave_solicitacao uuid NOT NULL,
      quantidade integer NOT NULL CHECK(quantidade BETWEEN 1 AND 1000), regiao text, uf text,
      estado text NOT NULL DEFAULT 'na_fila' CHECK(estado IN ('na_fila','executando','pausada','concluida','parcial','falhou','cancelada')),
      motivo text, fonte_rede jsonb NOT NULL, sem_ganho integer NOT NULL DEFAULT 0,
      candidatos integer NOT NULL DEFAULT 0, descartados integer NOT NULL DEFAULT 0, duplicados integer NOT NULL DEFAULT 0,
      criada_em timestamptz NOT NULL DEFAULT now(), atualizada_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE(dono,chave_solicitacao)
    );
    CREATE UNIQUE INDEX ps_uma_aberta ON primeshow.ps_pesquisas(dono) WHERE estado IN ('na_fila','executando','pausada');
    CREATE TABLE primeshow.ps_tarefas (
      id uuid PRIMARY KEY, pesquisa_id uuid NOT NULL REFERENCES primeshow.ps_pesquisas(id), chave text NOT NULL,
      tipo text NOT NULL CHECK(tipo IN ('web','rede')), payload jsonb NOT NULL, prioridade integer NOT NULL,
      estado text NOT NULL DEFAULT 'pendente' CHECK(estado IN ('pendente','executando','concluida')),
      token uuid, posse_ate timestamptz, tentativas integer NOT NULL DEFAULT 0,
      disponivel_em timestamptz NOT NULL DEFAULT now(), erro text, UNIQUE(pesquisa_id,chave)
    );
    CREATE INDEX ps_tarefas_fila ON primeshow.ps_tarefas(pesquisa_id,estado,prioridade,disponivel_em);
    CREATE TABLE primeshow.ps_leads (
      id uuid PRIMARY KEY, pesquisa_id uuid NOT NULL REFERENCES primeshow.ps_pesquisas(id), chave text NOT NULL,
      dados jsonb NOT NULL, criada_em timestamptz NOT NULL DEFAULT now(), UNIQUE(pesquisa_id,chave)
    );
    CREATE TABLE primeshow.ps_aliases (
      pesquisa_id uuid NOT NULL REFERENCES primeshow.ps_pesquisas(id), alias text NOT NULL,
      lead_id uuid NOT NULL REFERENCES primeshow.ps_leads(id), PRIMARY KEY(pesquisa_id,alias)
    );
    CREATE TABLE primeshow.ps_candidatos (
      id uuid PRIMARY KEY, tarefa_id uuid NOT NULL REFERENCES primeshow.ps_tarefas(id), origem text NOT NULL,
      dados jsonb NOT NULL, motivo text, UNIQUE(tarefa_id,origem)
    );
    CREATE TABLE primeshow.ps_chamadas (
      tarefa_id uuid PRIMARY KEY REFERENCES primeshow.ps_tarefas(id),
      estado text NOT NULL CHECK(estado IN ('iniciada','recebida','rejeitada','incerta')),
      resposta jsonb, tokens_entrada bigint NOT NULL DEFAULT 0, tokens_saida bigint NOT NULL DEFAULT 0,
      chamadas_web integer NOT NULL DEFAULT 0, iniciada_em timestamptz NOT NULL DEFAULT now(),
      concluida_em timestamptz, erro text
    );
    CREATE TABLE primeshow.ps_workers (id text PRIMARY KEY, heartbeat timestamptz NOT NULL, iniciada_em timestamptz NOT NULL DEFAULT now());
    INSERT INTO primeshow.ps_migracoes(versao) VALUES(1)`);
    // v2: cidades opcionais (foto [{id, nome}] do IBGE). Pesquisas existentes ficam com NULL.
    if (!aplicadas.has(2)) await c.query(`ALTER TABLE primeshow.ps_pesquisas ADD COLUMN cidades jsonb,
      ADD CONSTRAINT ps_pesquisas_cidades_check CHECK (cidades IS NULL OR (uf IS NOT NULL AND
        CASE WHEN jsonb_typeof(cidades) = 'array' THEN jsonb_array_length(cidades) BETWEEN 1 AND 20 ELSE false END));
    INSERT INTO primeshow.ps_migracoes(versao) VALUES(2)`);
  });
}
```

- [x] **Step 2b: Conferir que a alteração não commitada continua no arquivo**

Run: `git -C C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW diff backend/src/prospeccao/schema.ts`
Expected: o diff contra o HEAD mostra a troca de `CREATE SCHEMA IF NOT EXISTS` pela consulta a `pg_namespace` (alteração anterior) e, além dela, só a v1 condicional e o bloco v2.

- [x] **Step 4: Rodar e ver passar**

Run (mesmo ambiente do Step 2): `node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts`
Expected: PASS, com o teste "PostgreSQL: …" e todos os subtestes em `# fail 0`. Depois: `npm.cmd run typecheck` sem erros.

---

### Tarefa 8: Store - gravação das cidades e idempotência por conjunto

**Files:**
- Modify: `backend/src/prospeccao/store.ts:62-81`
- Test: `backend/test/prospeccao-pg.test.ts`

- [x] **Step 1: Escrever o teste que falha**

Em `backend/test/prospeccao-pg.test.ts`, logo depois do fechamento do subteste "criação é idempotente e uma pesquisa aberta é garantida sob corrida" (a linha `    });` que vem após o `for (const r of corrida) …`), insira:
```ts
    await t.test('cidades: grava JSON, idempotência por conjunto e pesquisas sem cidades com null', async () => {
      const usuario = dono();
      const campinas = { id: '3509502', nome: 'Campinas' }, sorocaba = { id: '3552205', nome: 'Sorocaba' }, santos = { id: '3548500', nome: 'Santos' };
      const entrada = { quantidade: 5, uf: 'SP', cidades: [campinas, sorocaba], chaveSolicitacao: randomUUID() };
      const p = await store.criar(usuario, entrada); jobs.push(p.id);
      assert.deepEqual(p.cidades, [campinas, sorocaba]);
      const gravado = await pool.query('SELECT jsonb_typeof(cidades) AS tipo FROM primeshow.ps_pesquisas WHERE id=$1', [p.id]);
      assert.equal(gravado.rows[0]?.tipo, 'array');
      assert.equal((await store.criar(usuario, { ...entrada, cidades: [sorocaba, campinas] })).id, p.id);
      await assert.rejects(store.criar(usuario, { ...entrada, cidades: [campinas, santos] }), /outros filtros/);
      await assert.rejects(store.criar(usuario, { quantidade: 5, uf: 'SP', chaveSolicitacao: entrada.chaveSolicitacao }), /outros filtros/);
      const tarefas = await pool.query<{ chave: string }>('SELECT chave FROM primeshow.ps_tarefas WHERE pesquisa_id=$1', [p.id]);
      assert.ok(tarefas.rows.length > 0 && tarefas.rows.every(r => /^web:SP:(3509502|3552205):\d:\d+$/.test(r.chave)));
      await store.controlar(p.id, usuario, 'cancelar');
      const { p: semCidades, usuario: outro } = await criar();
      assert.equal(semCidades.cidades, null);
      await store.controlar(semCidades.id, outro, 'cancelar');
    });
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd backend; $env:PROSPECCAO_TEST_DATABASE = 'primeshow_prospeccao_test'; node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts`
Expected: FAIL em "cidades: grava JSON…" com `null` no lugar de `[campinas, sorocaba]`.

- [x] **Step 3: Implementar**

Em `backend/src/prospeccao/store.ts`, logo antes de `export interface DecisaoCandidato` (linha 22), acrescente:
```ts
/** A chave repetida vale para o mesmo conjunto de cidades, em qualquer ordem. */
function mesmasCidades(a: CidadePesquisa[] | null | undefined, b: CidadePesquisa[] | null | undefined) {
  const ids = (lista: CidadePesquisa[] | null | undefined) => (lista ?? []).map(c => c.id).sort().join(',');
  return ids(a) === ids(b);
}
```
Dentro de `criar`, troque as linhas 66 e 69
```ts
        const anterior = await c.query('SELECT id,quantidade,regiao,uf FROM primeshow.ps_pesquisas WHERE dono=$1 AND chave_solicitacao=$2', [dono, entrada.chaveSolicitacao]);
```
```ts
          if (p.quantidade !== entrada.quantidade || p.regiao !== (entrada.regiao ?? null) || p.uf !== (entrada.uf ?? null)) throw new ErroProspeccao(409, 'A chave de solicitação já foi usada com outros filtros.');
```
por
```ts
        const anterior = await c.query('SELECT id,quantidade,regiao,uf,cidades FROM primeshow.ps_pesquisas WHERE dono=$1 AND chave_solicitacao=$2', [dono, entrada.chaveSolicitacao]);
```
```ts
          if (p.quantidade !== entrada.quantidade || p.regiao !== (entrada.regiao ?? null) || p.uf !== (entrada.uf ?? null) || !mesmasCidades(p.cidades, entrada.cidades)) throw new ErroProspeccao(409, 'A chave de solicitação já foi usada com outros filtros.');
```
Troque a linha 76
```ts
        await c.query('INSERT INTO primeshow.ps_pesquisas(id,dono,chave_solicitacao,quantidade,regiao,uf,fonte_rede) VALUES($1,$2,$3,$4,$5,$6,$7)', [novo, dono, entrada.chaveSolicitacao, entrada.quantidade, entrada.regiao ?? null, entrada.uf ?? null, diagnosticoRede(config)]);
```
por
```ts
        // O pg converte array JS em array do PostgreSQL; a coluna jsonb exige o texto JSON.
        await c.query('INSERT INTO primeshow.ps_pesquisas(id,dono,chave_solicitacao,quantidade,regiao,uf,cidades,fonte_rede) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)', [novo, dono, entrada.chaveSolicitacao, entrada.quantidade, entrada.regiao ?? null, entrada.uf ?? null, entrada.cidades ? JSON.stringify(entrada.cidades) : null, diagnosticoRede(config)]);
```

- [x] **Step 4: Rodar e ver passar**

Run: `node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts; npm.cmd run typecheck`
Expected: PASS (`# fail 0`) e typecheck sem erros.

---

### Tarefa 9: Endpoint `GET /leads/municipios/:uf` e mensagem 400

**Files:**
- Modify: `backend/src/prospeccao/rotas.ts` (imports, linha 23 e array `rotas`)
- Test: `backend/test/prospeccao-pg.test.ts` (subteste "rotas HTTP…")

- [x] **Step 1: Escrever o teste que falha**

No subteste "rotas HTTP exigem admin dono…", logo depois da linha
```ts
        assert.equal((await fetch(base, { headers: { Cookie: `__Host-primeshow_sessao=${'c'.repeat(43)}` } })).status, 403);
```
insira:
```ts
        const raiz = base.replace(/\/leads\/pesquisas$/, '');
        const sp = await fetch(`${raiz}/leads/municipios/SP`, { headers }); assert.equal(sp.status, 200);
        const corpo = await sp.json() as { uf: string; municipios: Array<{ id: string; nome: string }> };
        assert.equal(corpo.uf, 'SP'); assert.equal(corpo.municipios.length, 645);
        assert.deepEqual(Object.keys(corpo.municipios[0]!), ['id', 'nome']);
        assert.equal((await fetch(`${raiz}/leads/municipios/XX`, { headers })).status, 404);
        assert.equal((await fetch(`${raiz}/leads/municipios/SP`)).status, 401);
        assert.equal((await fetch(`${raiz}/leads/municipios/SP`, { headers: { Cookie: `__Host-primeshow_sessao=${'c'.repeat(43)}` } })).status, 403);
        const invalida = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ quantidade: 5, uf: 'RJ', cidades: ['3509502'], chaveSolicitacao: randomUUID() }) });
        assert.equal(invalida.status, 400);
        assert.match((await invalida.json() as { erro: string }).erro, /até 20 cidades/);
```

- [x] **Step 2: Rodar e ver falhar**

Run: `node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts`
Expected: FAIL com `404 !== 200` em `/leads/municipios/SP` ("Rota não encontrada").

- [x] **Step 3: Implementar**

Em `backend/src/prospeccao/rotas.ts`, troque a linha 6 `import { NovaPesquisaSchema } from './contratos.js';` por:
```ts
import { MAX_CIDADES, NovaPesquisaSchema } from './contratos.js';
import { UFS } from './geografia.js';
import { municipiosDaUf } from './municipios.js';
```
Troque a linha 23
```ts
        if (!parsed.success) { json(res, 400, { erro: 'Escolha quantidade de 1 a 1.000, região/UF compatíveis e uma chave de solicitação válida.' }); return; }
```
por
```ts
        if (!parsed.success) { json(res, 400, { erro: `Escolha quantidade de 1 a 1.000, região/UF compatíveis, até ${MAX_CIDADES} cidades do estado escolhido e uma chave de solicitação válida.` }); return; }
```
No array `rotas`, depois da entrada `['/leads/pesquisas/:id/excel', …],` (que termina na linha 44 com `}) }],`), acrescente:
```ts
    ['/leads/municipios/:uf', { GET: proteger(async (_dono, _req, res, params) => {
      const uf = params.uf!;
      if (!UFS.includes(uf)) throw new ErroProspeccao(404, 'Estado não encontrado.');
      json(res, 200, { uf, municipios: municipiosDaUf(uf).map(({ id, nome }) => ({ id, nome })) });
    }) }],
```

- [x] **Step 4: Rodar e ver passar**

Run: `node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts; npm.cmd run typecheck; npm.cmd test`
Expected: PASS em tudo (`# fail 0`) e typecheck sem erros.

---

### Tarefa 10: Proxy do frontend - rota de municípios e parâmetro `:uf`

**Files:**
- Modify: `frontend/rotas-api.mjs:14` e `ROTAS_API` (depois da linha 35)
- Test: `frontend/test/rotas-api.test.mjs`

- [x] **Step 1: Escrever o teste que falha**

Logo depois do teste "proxy encaminha somente paginação validada das pesquisas" em `frontend/test/rotas-api.test.mjs`, acrescente:
```js
test("municípios por UF: só duas letras maiúsculas e sem query string", () => {
  const encontrada = encontrarRotaApi("/api/leads/municipios/SP");
  assert.equal(encontrada?.destino, "/leads/municipios/SP");
  assert.deepEqual(encontrada?.rota.metodos, ["GET"]);
  assert.equal(destinoComConsulta(encontrada, new URLSearchParams()), "/leads/municipios/SP");
  assert.equal(destinoComConsulta(encontrada, new URLSearchParams("uf=RJ")), null);
  for (const caminho of ["/api/leads/municipios/sp", "/api/leads/municipios/S", "/api/leads/municipios/SPX", "/api/leads/municipios/..", "/api/leads/municipios/SP/extra", "/api/leads/municipios"]) {
    assert.equal(encontrarRotaApi(caminho), null, caminho);
  }
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd frontend; npm.cmd test`
Expected: FAIL em "municípios por UF…" (`undefined !== '/leads/municipios/SP'`).

- [x] **Step 3: Implementar**

Em `frontend/rotas-api.mjs`, troque a linha 14
```js
const PARAMETROS = { ":id": (valor) => UUID.test(valor), ":slug": slugValido };
```
por
```js
const UF = /^[A-Z]{2}$/;
const PARAMETROS = { ":id": (valor) => UUID.test(valor), ":slug": slugValido, ":uf": (valor) => UF.test(valor) };
```
Em `ROTAS_API`, depois da linha `{ padrao: "/api/leads/pesquisas/:id/excel", … },`, acrescente:
```js
  { padrao: "/api/leads/municipios/:uf", metodos: ["GET"], destino: "/leads/municipios/:uf", prospeccao: true },
```

- [x] **Step 4: Rodar e ver passar (fechamento da Etapa 2)**

Run: `cd frontend; npm.cmd test` → Expected: `# fail 0`.
Run: `cd backend; npm.cmd run typecheck; npm.cmd test; node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts` (com `PROSPECCAO_TEST_DATABASE`) → Expected: `# fail 0` nos dois.

**Revisão da Etapa 2:** acione o Revisor.

---

# ETAPA 3 - Frontend e E2E

### Tarefa 11: Contrato do frontend (`lib/prospeccao.ts`)

**Files:**
- Modify: `frontend/lib/prospeccao.ts:195-232`
- Modify: `frontend/tests/prospeccao-fixtures.ts:9`

- [x] **Step 1: Alterar o contrato**

Em `frontend/lib/prospeccao.ts`, troque as linhas 196-206 (de `const regiaoSchema = …` até o fim de `entradaPesquisaSchema`) por:
```ts
const regiaoSchema = z.enum(["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"]);
const ufSchema = z.string().refine((uf) => UFS.some((valor) => valor === uf), "UF inválida.");
export const MAX_CIDADES = 20;
const idIbgeSchema = z.string().regex(/^\d{7}$/);
const cidadeSchema = z.object({ id: idIbgeSchema, nome: z.string().min(1) });
export type Municipio = z.infer<typeof cidadeSchema>;
export const municipiosSchema = z.object({ uf: ufSchema, municipios: z.array(cidadeSchema) });

export const NOMES_UF: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};
/** Mesma normalização do backend (evidencias.ts): sem acento, minúsculas, pontuação vira espaço. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
export function rotuloUf(uf: string): string { return `${NOMES_UF[uf]} (${uf})`; }
/** UF a partir do texto digitado (sigla, nome ou rótulo da sugestão). Texto sem correspondência devolve null. */
export function ufDoTexto(texto: string, permitidas: readonly string[]): string | null {
  const alvo = normalizar(texto);
  if (!alvo) return null;
  return permitidas.find((uf) => [uf, NOMES_UF[uf] ?? "", rotuloUf(uf)].some((opcao) => normalizar(opcao) === alvo)) ?? null;
}

export const entradaPesquisaSchema = z.strictObject({
  quantidade: z.number().int().min(1).max(1000),
  regiao: regiaoSchema.optional(),
  uf: ufSchema.optional(),
  cidades: z.array(idIbgeSchema).min(1).max(MAX_CIDADES).optional(),
  chaveSolicitacao: z.uuid(),
}).refine((entrada) => !entrada.regiao || !entrada.uf ||
  (REGIOES_UFS[entrada.regiao] as readonly string[]).includes(entrada.uf),
{ message: "O estado deve pertencer à região selecionada.", path: ["uf"] })
  .refine((entrada) => !entrada.cidades || (Boolean(entrada.uf) && new Set(entrada.cidades).size === entrada.cidades.length),
    { message: "Marque cidades diferentes do estado escolhido.", path: ["cidades"] });
```
Em `pesquisaSchema`, troque `quantidade: z.number().int().min(1).max(1000), regiao: regiaoSchema.nullable(), uf: ufSchema.nullable(),` por:
```ts
  quantidade: z.number().int().min(1).max(1000), regiao: regiaoSchema.nullable(), uf: ufSchema.nullable(),
  cidades: z.array(cidadeSchema).max(MAX_CIDADES).nullable(),
```

- [x] **Step 2: Rodar o typecheck e ver falhar**

Run: `cd frontend; npm.cmd run typecheck`
Expected: FAIL em `tests/prospeccao-fixtures.ts`: "Property 'cidades' is missing in type…".

- [x] **Step 3: Ajustar o fixture**

Em `frontend/tests/prospeccao-fixtures.ts`, linha 9, troque `id: ID_PESQUISA, estado: "executando", quantidade: 10, regiao: null, uf: null,` por `id: ID_PESQUISA, estado: "executando", quantidade: 10, regiao: null, uf: null, cidades: null,`.

- [x] **Step 4: Rodar e ver passar**

Run: `cd frontend; npm.cmd run typecheck`
Expected: sem erros. As funções novas são exercitadas pelos E2E das Tarefas 12 a 14.

---

### Tarefa 12: Estado pesquisável com datalist nativo

**Files:**
- Modify: `frontend/components/prospeccao/painel.tsx` (imports, estado, `criar`, região, "Brasil inteiro", campo de UF)
- Test: `frontend/tests/prospeccao.spec.ts`

- [x] **Step 1: Escrever os testes que falham**

Em `frontend/tests/prospeccao.spec.ts`, substitua o teste inteiro "região restringe UFs, inclui DF e Brasil inteiro limpa o recorte" (linhas 25-40) por:
```ts
test("região restringe as sugestões de estado, inclui DF e Brasil inteiro limpa o recorte", async ({ page }) => {
  const modelo = await simularProspeccao(page); await page.goto("/admin");
  const estado = page.getByLabel("Estado ou Distrito Federal");
  await page.getByLabel("Região", { exact: true }).selectOption("Centro-Oeste");
  expect(await page.locator("#ufs-opcoes option").evaluateAll((opcoes) => opcoes.map((o) => (o as HTMLOptionElement).value)))
    .toEqual(["Distrito Federal (DF)", "Goiás (GO)", "Mato Grosso (MT)", "Mato Grosso do Sul (MS)"]);
  await estado.fill("Distrito Federal (DF)");
  await page.getByLabel("Região", { exact: true }).selectOption("Sudeste");
  await expect(estado).toHaveValue("");
  await estado.fill("df");
  await page.getByRole("button", { name: "Brasil inteiro", exact: true }).click();
  await expect(page.getByLabel("Região", { exact: true })).toHaveValue("");
  await expect(estado).toHaveValue("");
  await page.getByLabel("Região", { exact: true }).selectOption("Centro-Oeste");
  await estado.fill("df");
  await page.getByLabel("Quantidade de leads").fill("50");
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect(page.getByRole("heading", { name: "Pesquisa: DF" })).toBeVisible();
  expect(modelo.envios[0]).toMatchObject({ quantidade: 50, regiao: "Centro-Oeste", uf: "DF" });
});

test("estado é escolhido digitando nome ou sigla; texto sem estado bloqueia o envio", async ({ page }) => {
  const modelo = await simularProspeccao(page); await page.goto("/admin");
  const estado = page.getByLabel("Estado ou Distrito Federal");
  await expect(estado).toHaveAttribute("list", "ufs-opcoes");
  await expect(page.locator('#ufs-opcoes option[value="São Paulo (SP)"]')).toHaveCount(1);
  await estado.fill("Sao Pualo");
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect(page.getByText("Escolha um estado da lista ou deixe o campo vazio para pesquisar todos.")).toBeVisible();
  await expect(estado).toHaveAttribute("aria-invalid", "true");
  await expect(estado).toBeFocused();
  expect(modelo.envios).toHaveLength(0);
  await estado.fill("são paulo");
  await expect(estado).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect(page.getByRole("heading", { name: "Pesquisa: SP" })).toBeVisible();
  expect(modelo.envios[0]).toMatchObject({ uf: "SP" });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd frontend; npm.cmd run test:e2e -- tests/prospeccao.spec.ts -g "estado"`
Expected: FAIL nos dois testes. O campo ainda é `<select>` (`fill` dá erro "Element is not an <input>…") e não existe `#ufs-opcoes`.

- [x] **Step 3: Implementar no `painel.tsx`**

> **Diferença em relação à Spec 6.5:** o erro do campo aparece ao tentar enviar (`conferirUf`), e não a cada tecla. Assim um texto ainda incompleto, como "São", não é marcado como inválido. CA2 continua atendido.

1. Imports (linhas 5-10): troque
```ts
  respostaPesquisaSchema, resultadosSchema, territorio,
```
por
```ts
  respostaPesquisaSchema, resultadosSchema, rotuloUf, territorio, ufDoTexto,
```
2. Linha 36: troque `  const [uf, setUf] = useState("");` por:
```ts
  const [textoUf, setTextoUf] = useState("");
  const [conferirUf, setConferirUf] = useState(false);
```
3. Depois da linha 55 (`const usuarioEscolheu = useRef(false);`), acrescente:
```ts
  const campoUf = useRef<HTMLInputElement>(null);
```
4. Logo após a linha 112 (`const ufsDisponiveis = regiao ? REGIOES_UFS[regiao] : UFS;`), acrescente:
```ts
  const uf = ufDoTexto(textoUf, ufsDisponiveis);
  const ufInvalida = textoUf.trim() !== "" && uf === null;
  const erroUf = conferirUf && ufInvalida;
  function mudarTextoUf(texto: string) {
    setTextoUf(texto); setConferirUf(false);
  }
```
5. Em `criar`, troque a linha 121 `    if (emEnvio.current || aberta) return;` por:
```ts
    if (emEnvio.current || aberta) return;
    if (ufInvalida) { setConferirUf(true); campoUf.current?.focus(); return; }
```
6. Botão "Brasil inteiro" (linha 152): troque `onClick={() => { setRegiao(""); setUf(""); }}` por `onClick={() => { setRegiao(""); setTextoUf(""); setConferirUf(false); }}`.
7. `onChange` da região (linhas 155-156): troque
```tsx
            const nova = event.target.value as Regiao | ""; setRegiao(nova);
            if (nova && !(REGIOES_UFS[nova] as readonly string[]).includes(uf)) setUf("");
```
por
```tsx
            const nova = event.target.value as Regiao | ""; setRegiao(nova);
            if (nova && uf && !(REGIOES_UFS[nova] as readonly string[]).includes(uf)) setTextoUf("");
```
8. Troque as linhas 158-159 (label e `<select id="uf">`) por:
```tsx
          <label htmlFor="uf">Estado ou Distrito Federal</label>
          <input id="uf" ref={campoUf} list="ufs-opcoes" autoComplete="off" value={textoUf} onChange={(event) => mudarTextoUf(event.target.value)}
            aria-invalid={erroUf} aria-describedby={erroUf ? "uf-ajuda uf-erro" : "uf-ajuda"} />
          <datalist id="ufs-opcoes">{ufsDisponiveis.map((sigla) => <option key={sigla} value={rotuloUf(sigla)} />)}</datalist>
          <p id="uf-ajuda" className="prospeccao-ajuda">Digite o nome ou a sigla. Vazio pesquisa todos os estados do recorte.</p>
          {erroUf && <p id="uf-erro" className="form-error">Escolha um estado da lista ou deixe o campo vazio para pesquisar todos.</p>}
```

- [x] **Step 4: Rodar e ver passar**

Run: `cd frontend; npm.cmd run typecheck; npm.cmd run test:e2e -- tests/prospeccao.spec.ts`
Expected: typecheck sem erros e todos os testes de `prospeccao.spec.ts` passando, inclusive "Brasil inteiro é padrão…", que confere `toHaveValue("")` no campo de estado.

---

### Tarefa 13: Seletor de cidades

**Files:**
- Create: `frontend/components/prospeccao/cidades.tsx`
- Modify: `frontend/components/prospeccao/painel.tsx`
- Modify: `frontend/tests/prospeccao-fixtures.ts`
- Test: `frontend/tests/prospeccao.spec.ts`

- [x] **Step 1: Fixtures - mock de municípios e cidades no POST**

Em `frontend/tests/prospeccao-fixtures.ts`:

Depois de `export const FONTE …` (linha 5), acrescente:
```ts
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR");
/** Subconjunto fictício por UF (códigos com formato IBGE). SP tem mais de 20 cidades para testar o limite. */
export const MUNICIPIOS_TESTE: Record<string, Array<{ id: string; nome: string }>> = {
  SP: [
    { id: "3509502", nome: "Campinas" }, { id: "3548500", nome: "Santos" }, { id: "3549904", nome: "São José dos Campos" },
    { id: "3550308", nome: "São Paulo" }, { id: "3552205", nome: "Sorocaba" },
    ...Array.from({ length: 20 }, (_, i) => ({ id: String(3590000 + i), nome: `Cidade Teste ${String(i + 1).padStart(2, "0")}` })),
  ].sort(porNome),
  RJ: [{ id: "3303302", nome: "Niterói" }, { id: "3304557", nome: "Rio de Janeiro" }],
  MG: [{ id: "3106200", nome: "Belo Horizonte" }],
  DF: [{ id: "5300108", nome: "Brasília" }],
};
```
Em `ModeloTeste` (linhas 26-31), troque `  esperarConsulta?: Promise<void>;` por:
```ts
  esperarConsulta?: Promise<void>;
  consultasMunicipios: string[]; falharMunicipios?: boolean; esperarMunicipios?: Record<string, Promise<void>>;
```
Em `simularProspeccao`, troque o valor inicial (linhas 35-38)
```ts
  const modelo: ModeloTeste = {
    pesquisa: null, leads: [], worker: true, fonte: FONTE, envios: [], consultas: 0,
    paginas: [], controles: [], falharPrimeiroEnvio: false, ...inicial,
  };
```
por
```ts
  const modelo: ModeloTeste = {
    pesquisa: null, leads: [], worker: true, fonte: FONTE, envios: [], consultas: 0,
    paginas: [], controles: [], falharPrimeiroEnvio: false, consultasMunicipios: [], ...inicial,
  };
  await page.route("**/api/leads/municipios/*", async (route) => {
    const uf = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    modelo.consultasMunicipios.push(uf);
    const espera = modelo.esperarMunicipios?.[uf];
    if (espera) await espera;
    const municipios = MUNICIPIOS_TESTE[uf];
    const resposta = modelo.falharMunicipios ? { status: 503, json: { erro: "Não foi possível carregar as cidades." } }
      : municipios ? { json: { uf, municipios } } : { status: 404, json: { erro: "Estado não encontrado." } };
    // A requisição pode ter sido abortada pela troca de estado; nesse caso não há o que responder.
    await route.fulfill(resposta).catch(() => {});
  });
```
No POST (linha 51), troque
```ts
      modelo.pesquisa = pesquisaFixture({ quantidade: Number(body.quantidade), regiao: body.regiao as Pesquisa["regiao"] ?? null, uf: body.uf as string ?? null, aceitos: 0, candidatos: 0, descartados: 0, duplicados: 0 });
```
por
```ts
      const uf = body.uf as string ?? null;
      const ids = Array.isArray(body.cidades) ? body.cidades as string[] : null;
      const cidades = ids && uf ? ids.map((id) => MUNICIPIOS_TESTE[uf]?.find((m) => m.id === id) ?? { id, nome: id }).sort(porNome) : null;
      modelo.pesquisa = pesquisaFixture({ quantidade: Number(body.quantidade), regiao: body.regiao as Pesquisa["regiao"] ?? null, uf, cidades, aceitos: 0, candidatos: 0, descartados: 0, duplicados: 0 });
```

- [x] **Step 2: Escrever os testes que falham**

No fim de `frontend/tests/prospeccao.spec.ts`:
```ts
test("cidades: desativadas sem estado, filtro sem acento e marcação envia ids ordenados", async ({ page }) => {
  const modelo = await simularProspeccao(page); await page.goto("/admin");
  const busca = page.getByLabel("Buscar cidade");
  await expect(busca).toBeDisabled();
  await expect(page.getByText("Escolha um estado para marcar cidades.")).toBeVisible();
  await page.getByLabel("Estado ou Distrito Federal").fill("SP");
  await expect(busca).toBeEnabled();
  await busca.fill("sao jose");
  await page.getByRole("checkbox", { name: "São José dos Campos" }).check();
  await busca.fill("SOROCABA");
  await page.getByRole("checkbox", { name: "Sorocaba" }).check();
  await busca.fill("");
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByText("2 de 20 cidades marcadas.")).toBeVisible();
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect.poll(() => modelo.envios.length).toBe(1);
  expect(modelo.envios[0]).toMatchObject({ uf: "SP", cidades: ["3549904", "3552205"] });
});

test("trocar de estado desmarca as cidades e mostra a lista do novo estado", async ({ page }) => {
  await simularProspeccao(page); await page.goto("/admin");
  const estado = page.getByLabel("Estado ou Distrito Federal");
  await estado.fill("SP");
  await page.getByLabel("Buscar cidade").fill("campinas");
  await page.getByRole("checkbox", { name: "Campinas" }).check();
  await expect(page.getByText("1 de 20 cidades marcadas.")).toBeVisible();
  await estado.fill("RJ");
  await expect(page.getByText("0 de 20 cidades marcadas.")).toBeVisible();
  await expect(page.getByLabel("Buscar cidade")).toHaveValue("");
  await page.getByLabel("Buscar cidade").fill("nit");
  await expect(page.getByRole("checkbox", { name: "Niterói" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Campinas" })).toHaveCount(0);
  await page.getByLabel("Região", { exact: true }).selectOption("Sul");
  await expect(estado).toHaveValue("");
  await expect(page.getByLabel("Buscar cidade")).toBeDisabled();
});

test("limite de 20 cidades desativa as demais caixas", async ({ page }) => {
  await simularProspeccao(page); await page.goto("/admin");
  await page.getByLabel("Estado ou Distrito Federal").fill("SP");
  await page.getByLabel("Buscar cidade").fill("cidade teste");
  for (let i = 1; i <= 20; i++) await page.getByRole("checkbox", { name: `Cidade Teste ${String(i).padStart(2, "0")}` }).check();
  await expect(page.getByText("20 de 20 cidades marcadas.")).toBeVisible();
  await page.getByLabel("Buscar cidade").fill("campinas");
  await expect(page.getByRole("checkbox", { name: "Campinas" })).toBeDisabled();
});

test("falha ao carregar cidades permite tentar de novo; troca rápida de estado mostra a lista final", async ({ page }) => {
  const modelo = await simularProspeccao(page, { falharMunicipios: true }); await page.goto("/admin");
  const estado = page.getByLabel("Estado ou Distrito Federal");
  await estado.fill("MG");
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível carregar as cidades." })).toBeVisible();
  modelo.falharMunicipios = false;
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await page.getByLabel("Buscar cidade").fill("belo");
  await expect(page.getByRole("checkbox", { name: "Belo Horizonte" })).toBeVisible();
  let liberarSp!: () => void;
  modelo.esperarMunicipios = { SP: new Promise<void>((resolve) => { liberarSp = resolve; }) };
  await estado.fill("SP");
  await expect.poll(() => modelo.consultasMunicipios.includes("SP")).toBe(true);
  await estado.fill("DF");
  liberarSp();
  await page.getByLabel("Buscar cidade").fill("bras");
  await expect(page.getByRole("checkbox", { name: "Brasília" })).toBeVisible();
  await page.getByLabel("Buscar cidade").fill("campinas");
  await expect(page.getByRole("checkbox", { name: "Campinas" })).toHaveCount(0);
});

test("teclado: Tab chega às cidades, Espaço marca e Enter envia", async ({ page }) => {
  const modelo = await simularProspeccao(page); await page.goto("/admin");
  await page.getByLabel("Estado ou Distrito Federal").fill("SP");
  await page.getByLabel("Buscar cidade").fill("santos");
  await page.getByLabel("Buscar cidade").press("Tab");
  await expect(page.getByRole("checkbox", { name: "Santos" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Santos" })).toBeChecked();
  await page.getByLabel("Quantidade de leads").press("Enter");
  await expect.poll(() => modelo.envios.length).toBe(1);
  expect(modelo.envios[0]).toMatchObject({ uf: "SP", cidades: ["3548500"] });
});

test("mudar as cidades depois de um envio que falhou gera outra chave", async ({ page }) => {
  const modelo = await simularProspeccao(page, { falharPrimeiroEnvio: true }); await page.goto("/admin");
  await page.getByLabel("Estado ou Distrito Federal").fill("SP");
  await page.getByLabel("Buscar cidade").fill("campinas");
  await page.getByRole("checkbox", { name: "Campinas" }).check();
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect(page.getByRole("alert", { name: "Falha na pesquisa" })).toBeVisible();
  await page.getByLabel("Buscar cidade").fill("santos");
  await page.getByRole("checkbox", { name: "Santos" }).check();
  await page.getByRole("button", { name: "Pesquisar contratantes" }).click();
  await expect.poll(() => modelo.envios.length).toBe(2);
  expect(modelo.envios[1]).toMatchObject({ cidades: ["3509502", "3548500"] });
  expect(modelo.envios[1]?.chaveSolicitacao).not.toBe(modelo.envios[0]?.chaveSolicitacao);
});
```

- [x] **Step 3: Rodar e ver falhar**

Run: `cd frontend; npm.cmd run typecheck; npm.cmd run test:e2e -- tests/prospeccao.spec.ts -g "cidades|teclado|chave"`
Expected: typecheck sem erros (os fixtures compilam). Os testes novos FALHAM com timeout em `getByLabel("Buscar cidade")`, porque o elemento ainda não existe.

- [x] **Step 4: Criar o componente**

> **Diferença em relação à Spec 6.5:** o cache fica no módulo, e não em `useRef`. O componente é recriado a cada UF (`key`), o que apagaria um `useRef`. A lista é pública e igual para todos os admins.

Crie `frontend/components/prospeccao/cidades.tsx`:
```tsx
"use client";

import { useEffect, useState } from "react";
import { chamarApi } from "../../lib/api";
import { MAX_CIDADES, municipiosSchema, normalizar, type Municipio } from "../../lib/prospeccao";

const LIMITE_EXIBIDAS = 50;
/** Lista do IBGE por UF: igual para todos os admins, então pode durar enquanto a aba estiver aberta. */
const cache = new Map<string, Municipio[]>();

type Lista = { estado: "carregando" } | { estado: "erro"; mensagem: string } | { estado: "pronta"; municipios: Municipio[] };

/** Recebe `key={uf}` do painel: trocar de estado recomeça o filtro e a lista. As cidades marcadas ficam no painel. */
export function SeletorCidades({ uf, marcadas, aoMudar }: { uf: string | null; marcadas: string[]; aoMudar: (ids: string[]) => void }) {
  const [filtro, setFiltro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [lista, setLista] = useState<Lista>(() => {
    const emCache = uf ? cache.get(uf) : undefined;
    return emCache ? { estado: "pronta", municipios: emCache } : { estado: "carregando" };
  });

  useEffect(() => {
    if (!uf || cache.has(uf)) return;
    const controller = new AbortController();
    void chamarApi<unknown>(`/api/leads/municipios/${uf}`, { signal: controller.signal, cache: "no-store" }).then((resposta) => {
      if (controller.signal.aborted) return;
      if (!resposta.ok) { setLista({ estado: "erro", mensagem: resposta.erro }); return; }
      const dados = municipiosSchema.safeParse(resposta.dados);
      if (!dados.success || dados.data.uf !== uf) { setLista({ estado: "erro", mensagem: "A lista de cidades não pôde ser lida. Tente novamente." }); return; }
      cache.set(uf, dados.data.municipios);
      setLista({ estado: "pronta", municipios: dados.data.municipios });
    });
    return () => controller.abort();
  }, [uf, tentativa]);

  const municipios = lista.estado === "pronta" ? lista.municipios : [];
  const marcadasSet = new Set(marcadas);
  const escolhidas = municipios.filter((m) => marcadasSet.has(m.id));
  const alvo = normalizar(filtro);
  const correspondencias = alvo ? municipios.filter((m) => !marcadasSet.has(m.id) && normalizar(m.nome).includes(alvo)) : [];
  const noLimite = marcadas.length >= MAX_CIDADES;
  function alternar(id: string, marcar: boolean) {
    aoMudar(marcar ? [...marcadas, id] : marcadas.filter((atual) => atual !== id));
  }

  return <fieldset disabled={!uf} aria-describedby="cidades-ajuda">
    <legend>Cidades (opcional)</legend>
    <p id="cidades-ajuda" className="prospeccao-ajuda">{uf ? `Sem cidades marcadas, a pesquisa cobre todo o estado. Até ${MAX_CIDADES} cidades.` : "Escolha um estado para marcar cidades."}</p>
    <label htmlFor="filtro-cidade">Buscar cidade</label>
    <input id="filtro-cidade" type="search" autoComplete="off" value={filtro} disabled={lista.estado !== "pronta"} onChange={(event) => setFiltro(event.target.value)} />
    {uf && lista.estado === "carregando" && <p role="status">Carregando cidades…</p>}
    {uf && lista.estado === "erro" && <div role="alert"><p>{lista.mensagem}</p>
      <button type="button" className="prospeccao-botao" onClick={() => { setLista({ estado: "carregando" }); setTentativa((valor) => valor + 1); }}>Tentar novamente</button></div>}
    <ul aria-label="Cidades">
      {[...escolhidas, ...correspondencias.slice(0, LIMITE_EXIBIDAS)].map((m) => <li key={m.id}><label>
        <input type="checkbox" checked={marcadasSet.has(m.id)} disabled={!marcadasSet.has(m.id) && noLimite} onChange={(event) => alternar(m.id, event.target.checked)} /> {m.nome}
      </label></li>)}
    </ul>
    <p aria-live="polite">{`${marcadas.length} de ${MAX_CIDADES} cidades marcadas.`}{correspondencias.length > LIMITE_EXIBIDAS ? ` Mostrando ${LIMITE_EXIBIDAS} de ${correspondencias.length}; refine a busca.` : ""}</p>
  </fieldset>;
}
```

- [x] **Step 5: Integrar no `painel.tsx`**

1. Depois da linha 11 (`import { AvisoFonte, ResultadoPesquisa, dataPesquisa } from "./resultados";`), acrescente:
```ts
import { SeletorCidades } from "./cidades";
```
2. Depois de `const [conferirUf, setConferirUf] = useState(false);`, acrescente:
```ts
  const [cidadesMarcadas, setCidadesMarcadas] = useState<string[]>([]);
```
3. Troque a função `mudarTextoUf` (Tarefa 12) por:
```ts
  function mudarTextoUf(texto: string) {
    // As cidades pertencem ao estado: trocar de UF desmarca todas.
    if (ufDoTexto(texto, ufsDisponiveis) !== uf) setCidadesMarcadas([]);
    setTextoUf(texto); setConferirUf(false);
  }
```
4. Em `criar`, troque
```ts
    const criterios = JSON.stringify({ quantidade: Number(quantidade), ...(regiao ? { regiao } : {}), ...(uf ? { uf } : {}) });
```
por
```ts
    // Ids ordenados: mudar as cidades gera outra chave; reordenar não.
    const cidades = uf ? [...cidadesMarcadas].sort() : [];
    const criterios = JSON.stringify({ quantidade: Number(quantidade), ...(regiao ? { regiao } : {}), ...(uf ? { uf } : {}), ...(cidades.length ? { cidades } : {}) });
```
e troque a mensagem `"Escolha de 1 a 1.000 leads e um estado compatível com a região."` por `"Escolha de 1 a 1.000 leads, um estado compatível com a região e até 20 cidades desse estado."`.
5. Botão "Brasil inteiro": troque `onClick={() => { setRegiao(""); setTextoUf(""); setConferirUf(false); }}` por `onClick={() => { setRegiao(""); setTextoUf(""); setConferirUf(false); setCidadesMarcadas([]); }}`.
6. `onChange` da região: troque `if (nova && uf && !(REGIOES_UFS[nova] as readonly string[]).includes(uf)) setTextoUf("");` por `if (nova && uf && !(REGIOES_UFS[nova] as readonly string[]).includes(uf)) { setTextoUf(""); setCidadesMarcadas([]); }`.
7. Logo depois da linha `{erroUf && <p id="uf-erro" …>…</p>}` (Tarefa 12), acrescente:
```tsx
          <SeletorCidades key={uf ?? ""} uf={uf} marcadas={cidadesMarcadas} aoMudar={setCidadesMarcadas} />
```

- [x] **Step 6: Rodar e ver passar**

Run: `cd frontend; npm.cmd run typecheck; npm.cmd run test:e2e -- tests/prospeccao.spec.ts`
Expected: typecheck sem erros e todos os testes de `prospeccao.spec.ts` passando, os antigos e os novos.

---

### Tarefa 14: Rótulo `territorio()` com cidades

**Files:**
- Modify: `frontend/lib/prospeccao.ts` (`territorio`)
- Test: `frontend/tests/prospeccao.spec.ts`

- [x] **Step 1: Escrever os testes que falham**

No fim de `frontend/tests/prospeccao.spec.ts`:
```ts
test("histórico e título mostram as cidades", async ({ page }) => {
  const cidades = [{ id: "3509502", nome: "Campinas" }, { id: "3548500", nome: "Santos" }, { id: "3549904", nome: "São José dos Campos" }, { id: "3552205", nome: "Sorocaba" }];
  await simularProspeccao(page, { pesquisa: pesquisaFixture({ estado: "concluida", uf: "SP", cidades }) }); await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Pesquisa: Campinas, Santos, São José dos Campos e mais 1 (SP)" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Campinas, Santos, São José dos Campos e mais 1 \(SP\) · 1\/10/ })).toBeVisible();
});

test("pesquisa antiga sem cidades mantém o rótulo do estado", async ({ page }) => {
  await simularProspeccao(page, { pesquisa: pesquisaFixture({ estado: "concluida", uf: "DF", cidades: null }) }); await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Pesquisa: DF" })).toBeVisible();
});
```

- [x] **Step 2: Rodar e ver falhar**

Run: `cd frontend; npm.cmd run test:e2e -- tests/prospeccao.spec.ts -g "rótulo|histórico e título"`
Expected: "histórico e título mostram as cidades" FALHA, porque o título exibido é "Pesquisa: SP". O teste da pesquisa antiga PASSA, porque é a caracterização.

- [x] **Step 3: Implementar**

Em `frontend/lib/prospeccao.ts`, substitua
```ts
export function territorio(pesquisa: Pick<Pesquisa, "uf" | "regiao">): string { return pesquisa.uf ?? pesquisa.regiao ?? "Brasil inteiro"; }
```
por
```ts
export function territorio(pesquisa: Pick<Pesquisa, "uf" | "regiao" | "cidades">): string {
  const cidades = pesquisa.cidades ?? [];
  if (cidades.length && pesquisa.uf) {
    const nomes = cidades.slice(0, 3).map((cidade) => cidade.nome).join(", ");
    return `${nomes}${cidades.length > 3 ? ` e mais ${cidades.length - 3}` : ""} (${pesquisa.uf})`;
  }
  return pesquisa.uf ?? pesquisa.regiao ?? "Brasil inteiro";
}
```

- [x] **Step 4: Rodar e ver passar (fechamento da Etapa 3)**

Run: `cd frontend; npm.cmd run typecheck; npm.cmd test; npm.cmd run test:e2e -- tests/prospeccao.spec.ts`
Expected: typecheck sem erros, `# fail 0` e todos os testes E2E de prospecção passando.

**Revisão da Etapa 3:** acione o Revisor.

---

### Tarefa 15: Verificação final integrada

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Backend - typecheck, testes, build**

```powershell
cd C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW\backend
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
Expected: typecheck sem erros. `npm test` com `# fail 0` (PG como SKIP sem a variável). Build sem erros.

- [ ] **Step 2: Backend - PostgreSQL (banco de teste)**

```powershell
$env:PROSPECCAO_TEST_DATABASE = 'primeshow_prospeccao_test'
node --env-file-if-exists=.env --import tsx --test test/prospeccao-pg.test.ts
Remove-Item Env:PROSPECCAO_TEST_DATABASE
```
Expected: o teste "PostgreSQL: …" roda (não é SKIP) e todos os subtestes passam (`# fail 0`), inclusive a migração v2, as cidades e as rotas HTTP.

- [ ] **Step 3: Frontend - typecheck, testes, build**

```powershell
cd C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW\frontend
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
Expected: sem erros, `# fail 0` e build concluído.

- [ ] **Step 4: Frontend - E2E**

Com o frontend novo rodando (`npm.cmd run dev` ou container reconstruído) e `E2E_ADMIN_SENHA` definido no ambiente:
```powershell
npm.cmd run test:e2e -- tests/prospeccao.spec.ts tests/research.spec.ts
```
Expected: todos os testes passando, sem `pageerror`.

- [ ] **Step 5: Conferências manuais e de restrição**

1. **CA1 (manual).** No `/admin`, digitar "São" no campo de estado mostra a sugestão nativa "São Paulo (SP)" (Edge/Chrome). Escolher a sugestão e conferir, no DevTools > Network, que o POST leva `uf: "SP"`.
2. **CA17, sem CSS.** Run: `git -C C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW status --short`. Expected: nenhum `.css` modificado ou novo. Os únicos arquivos novos são `backend/src/prospeccao/municipios.ts` e `frontend/components/prospeccao/cidades.tsx`.
3. **CA15.** Run: `git -C C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW diff backend/src/prospeccao/schema.ts`. Expected: a troca de `CREATE SCHEMA IF NOT EXISTS` pela consulta a `pg_namespace` continua presente.
4. **CA18.** Run: `git -C C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW log -1 --oneline`. Expected: o mesmo HEAD do início (`2b70e74`), sem commits novos.

---

## Cobertura da Spec (autoconferência)

| Requisito ou critério | Tarefa |
|---|---|
| Lista do IBGE no backend (fonte única) | 1 |
| Contrato: códigos IBGE, da UF, únicos, 1-20, `transform` (CA4, CA7) | 2, 9 |
| Regra estrita de território e qualificação (CA11) | 3 |
| 7 categorias com cidades, 140 combinações, plano antigo idêntico (CA9, CA10) | 4 |
| Prompt por município ≤ 1.500 (CA12) | 5 |
| Excel "Cidades" (CA13) | 6 |
| Migração v2 idempotente e concorrente, CHECK, preservação do `schema.ts` (CA15) | 7, 15 |
| Gravação JSON e idempotência por conjunto (CA6, CA8) | 8 |
| Endpoint admin de municípios (CA16) | 9 |
| Proxy `:uf` | 10 |
| Estado com datalist e bloqueio de texto inválido (CA1, CA2) | 12, 15 |
| Seletor de cidades: desativado, filtro sem acento, limite, troca de UF, erro, corrida, teclado, chave (CA3, CA4, CA5) | 13 |
| Rótulo com cidades e pesquisas antigas (CA14) | 14 |
| Sem CSS, sem commits (CA17, CA18) | 15 |


## Registro da execução — 12/11/2026

Executado pelo Implementador em três etapas, cada uma revisada pelo Revisor. As três foram aprovadas na primeira passagem, sem achados. Nada foi commitado (HEAD `2b70e74`).

- **Etapa 1 (Tarefas 1 a 6, domínio backend).** O Revisor testou bordas do contrato e dos dados do IBGE. O pior caso do prompt mediu 1.374 caracteres, abaixo do limite de 1.500.
- **Etapa 2 (Tarefas 7 a 10, migração, store, rota e proxy).** Os testes de PostgreSQL rodaram em `primeshow_prospeccao_test`.
- **Etapa 3 (Tarefas 11 a 14, frontend).** Desvio: `tests/research.spec.ts` trocou `selectOption("SP")` por `fill("SP")`, porque o campo virou `input`.
- **Revisão final integrada:** aprovada. Dos 18 critérios, 17 têm evidência executada.

**Verificação**
- Backend: typecheck sem erros; 228 de 228 testes passando, com o PG incluído.
- Frontend: typecheck sem erros; 19 de 19 testes passando.
- `next build` e build do backend: compilados numa cópia, fora do repositório.
- E2E de prospecção e de pesquisa: 22 de 22 passando num espelho sem login, no scratchpad.

**Pendente (Tarefa 15)**
- E2E oficial com login, que exige `E2E_ADMIN_SENHA`.
- Conferência manual do CA1: as sugestões nativas do datalist ao digitar "São".

**Implantação:** backend, worker e frontend precisam subir juntos, com o worker parado durante a troca. Um worker antigo ignoraria as cidades. Na primeira subida, a migração v2 roda sozinha.
