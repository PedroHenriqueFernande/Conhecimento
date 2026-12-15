---
tipo: spec
projeto: PrimeShow
status: implementada; pendente E2E com login e CA1 manual
data: 2026-11-12
---

# PrimeShow - Filtro de Cidades na Prospecção - Spec

Projeto: [[PrimeShow]] · Contexto: [[PrimeShow - Prospecção e IA]]
Repositório: `C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW` (backend Node/TS + PostgreSQL, schema `primeshow`; frontend Next.js)

## 1. Objetivo

Permitir que o admin, na tela de prospecção (`/admin`):

1. **encontre o estado digitando**, num campo com sugestões nativas (por exemplo, "São" sugere "São Paulo (SP)"). A seleção continua sendo de um estado só;
2. **marque, se quiser, de 1 a 20 cidades** do estado escolhido. Sem estado, o campo de cidades fica desativado.

Regras de negócio confirmadas pelo usuário:

- **As cidades são opcionais.** Com estado e sem cidades, a busca cobre o estado inteiro, como hoje.
- **Com cidades marcadas, a regra é estrita.** Um lead só é aceito se a UF for a escolhida e a cidade for uma das marcadas. A comparação ignora acentos, caixa e pontuação. Lead sem cidade, de outra cidade, de cidade vizinha ou de um distrito com nome próprio é descartado.
- **Limite de 20 cidades** por pesquisa.
- **Com cidades marcadas, a categoria "órgãos estaduais que contratam apresentações musicais" é removida** (ficam 7). Sem cidades, as 8 categorias continuam.
- **Pesquisas antigas** (sem cidades) continuam sendo exibidas, exportadas e retomadas sem mudança de comportamento.

## 2. Contexto do sistema existente

| Peça | Situação atual (arquivo:linha) | O que muda |
|---|---|---|
| Contrato de entrada | `backend/src/prospeccao/contratos.ts:3-12`: `strictObject` com `quantidade`, `regiao?`, `uf?`, `chaveSolicitacao` e `superRefine` de região/UF | Ganha `cidades?` (códigos IBGE), validação contra a UF e um `transform` que resolve os nomes |
| Regra de território | `geografia.ts:10-15`: `estadosDoFiltro`, `pertenceAoFiltro(uf, filtro)`; única chamada em `qualificacao.ts:9` | `pertenceAoFiltro` passa a receber `{ uf, cidade }` e aplica a regra estrita quando há cidades |
| Planejador | `planejador.ts:4-18`: 8 categorias, chave `web:{UF}:{cat}:{rodada}`, rodadas `ceil(q/(nUF×8×5))`, teto `maxChamadas` (padrão 200), rotação `(faixa+indice)%8` | Com cidades, o território passa a ser a cidade, com 7 categorias. Sem cidades, o plano fica **idêntico** |
| Prompt | `openai.ts:6-13` (`criterioWeb`): "exclusivamente no estado X", "diversifique os municípios". Pior caso atual medido em cerca de 1.155 caracteres; limite de `busca` de 1.500 (`backend/src/contracts.ts:4`) | Ganha uma variante por município |
| Qualificação | `qualificacao.ts:9`: território → papel → evidência → e-mail | Só a chamada de `pertenceAoFiltro` muda |
| Persistência | `schema.ts:3-53`: migração v1 com `return` cedo (`:11-12`). `ps_pesquisas` sem cidades | Coluna `cidades jsonb` na migração v2 |
| Idempotência | `store.ts:62-81`: lock por dono; a chave repetida compara `quantidade/regiao/uf` (`:69`); INSERT em `:76` | Compara também o **conjunto** de cidades e grava a coluna |
| Mapeamento | `store.ts:11-15` (`Linha`), `:34` (`mapear`); `tipos.ts:5-9` (`Pesquisa`), `:22-25` (`Tarefa`) | Ganha `cidades` e o payload `cidade/cidadeId` |
| Excel | `excel.ts:15-24`: aba "Pesquisa" com Região e UF | Ganha a linha "Cidades" |
| Rotas | `rotas.ts:10-48`: `proteger` exige admin; mensagem 400 em `:23` | Rota nova `GET /leads/municipios/:uf`; mensagem 400 revista |
| Rede das Artes | `fontes/rede-das-artes.ts:25-41`: consulta nacional, sem filtro de UF; fonte desabilitada e não homologada | **Sem mudança**. A qualificação filtra |
| Municípios IBGE | `backend/data/municipios.json.gz` (5.570 itens `{id, cidade, uf, limites, poligonos}`), carregado por `portfolio/municipios.ts:25`. Medido: gunzip 35 ms + parse 108 ms, pico de heap de cerca de 57 MB. SP = 645, MG = 853. Nenhum nome se repete dentro da mesma UF, mesmo normalizado. Maior nome com 32 caracteres | Um módulo leve novo lê o mesmo arquivo e guarda só id, nome e UF |
| Proxy do frontend | `frontend/rotas-api.mjs`: lista de permissões `ROTAS_API`; `PARAMETROS` (`:14`) só conhece `:id` e `:slug`; rotas `prospeccao: true` recusam query string (`destinoComConsulta`, `:78-80`) | Rota nova e parâmetro `:uf` |
| Tela | `frontend/components/prospeccao/painel.tsx:146-181`: `<select>` de região e de UF (só siglas); `criterios` em `:122` gera a chave de idempotência | Campo de texto com datalist para a UF; componente de cidades; `criterios` com as cidades |
| Contrato do frontend | `frontend/lib/prospeccao.ts`: espelha regiões, UFs, schemas e `territorio()` (`:241`) | `NOMES_UF`, `MAX_CIDADES`, `ufDoTexto`, `cidades` nos schemas e no rótulo |
| Utilitário HTTP | `frontend/lib/api.ts` (`chamarApi`) | Reutilizado para buscar os municípios |

Restrições do projeto:
- **O frontend é só HTML básico, sem CSS novo:** um sócio faz a camada visual. Usar elementos nativos.
- **Nunca commitar:** o usuário faz os commits.
- **Preservar a alteração não commitada em `schema.ts`:** a criação condicional do schema, que troca o `CREATE SCHEMA IF NOT EXISTS`.

## 3. Solução recomendada e justificativa

1. **A lista de municípios vem do backend** (`GET /leads/municipios/:uf`, só admin). Ela sai de um módulo leve, `backend/src/prospeccao/municipios.ts`, que lê o `.gz` existente uma vez por processo e guarda só `{id, nome, uf}`. O backend é a fonte única, porque ele já precisa da lista para validar as cidades.
   - *Descartado:* arquivo leve gerado pelo script, que seria um segundo artefato a manter sincronizado.
   - *Descartado:* JSON estático no frontend, que duplicaria os dados entre frontend e backend.
2. **O contrato usa códigos IBGE de 7 dígitos** e o servidor resolve os nomes. O código não é ambíguo ("Bom Jesus" existe em várias UFs). Como só nomes do IBGE chegam ao prompt, o usuário não consegue injetar texto livre nele.
   - *Descartado:* receber nomes livres, que permitiria erros de digitação, ambiguidade e texto do usuário no prompt.
3. **Persistência com foto dos nomes** (`cidades jsonb` = `[{id, nome}]`). O rótulo, o prompt, a qualificação e o Excel não dependem da lista em tempo de execução, e o worker não precisa carregá-la.
   - *Descartado:* guardar só os ids e resolver na leitura, o que exigiria a lista no worker e em todas as leituras.
4. **Uma tarefa por cidade e categoria.** É a mesma estrutura de hoje, com a cidade no lugar da UF como unidade de território, e cada chamada fica focada em um município.
   - *Descartado:* uma tarefa por categoria listando todas as cidades, porque o modelo se concentra na maior.
5. **Estado com `<input list>` e `<datalist>` nativo** (decisão do usuário). A UF é derivada do texto. Texto sem UF reconhecida bloqueia o envio, para que um erro de digitação não vire uma busca nacional.
6. **Cidades com filtro de texto e checkboxes nativas**, num componente próprio (`cidades.tsx`) que cuida do filtro e da busca da lista. O filtro ignora acentos, o que o datalist nativo não faz.
   - *Descartado:* datalist com botão "Adicionar", que aceita um valor por vez e depende do navegador para acentos.
7. **Rede das Artes sem mudança.** A fonte está desabilitada e o schema real não foi conferido. A regra estrita da qualificação descarta o que estiver fora do recorte.

## 4. Arquivos

### Criar
| Arquivo | Responsabilidade |
|---|---|
| `backend/src/prospeccao/municipios.ts` | Lista leve de municípios do IBGE (id, nome, UF) lida de `data/municipios.json.gz`, com cache por processo. Expõe `municipiosDaUf(uf)` e `municipioPorId(id)` |
| `frontend/components/prospeccao/cidades.tsx` | Seletor de cidades da UF: busca a lista, filtra e mostra as checkboxes. Quem guarda as cidades marcadas é o painel |

### Modificar
| Arquivo | Mudança |
|---|---|
| `backend/src/prospeccao/contratos.ts` | `MAX_CIDADES = 20`; `cidades?` com validação contra a UF e `transform` para `{id, nome}` |
| `backend/src/prospeccao/tipos.ts` | Tipo `CidadePesquisa { id: string; nome: string }`; `Pesquisa.cidades: CidadePesquisa[] \| null`; payload de `Tarefa` com `cidade?` e `cidadeId?` |
| `backend/src/prospeccao/geografia.ts` | O filtro aceita `cidades`; `pertenceAoFiltro({ uf, cidade }, filtro)` com a regra estrita |
| `backend/src/prospeccao/planejador.ts` | Territórios por cidade e 7 categorias quando há cidades; ramo sem cidades inalterado |
| `backend/src/prospeccao/openai.ts` | `criterioWeb` com a variante por município |
| `backend/src/prospeccao/qualificacao.ts` | Chamada `pertenceAoFiltro({ uf: c.uf, cidade: c.cidade }, p)` |
| `backend/src/prospeccao/schema.ts` | Migração v2: o bloco v1 passa a ser condicional e entra o bloco v2 com a coluna e o CHECK |
| `backend/src/prospeccao/store.ts` | `Linha` e `mapear` com `cidades`; `criar` compara o conjunto de cidades e grava a coluna |
| `backend/src/prospeccao/excel.ts` | Linha "Cidades" na aba "Pesquisa" |
| `backend/src/prospeccao/rotas.ts` | Rota `GET /leads/municipios/:uf`; mensagem 400 que cita as cidades |
| `frontend/rotas-api.mjs` | Rota `/api/leads/municipios/:uf` e `PARAMETROS[":uf"]` |
| `frontend/lib/prospeccao.ts` | `NOMES_UF`, `MAX_CIDADES`, `normalizar`, `ufDoTexto`, `municipiosSchema`, `cidades` em `entradaPesquisaSchema` e `pesquisaSchema`, `territorio()` com cidades |
| `frontend/components/prospeccao/painel.tsx` | Campo de UF com datalist; estado `cidadesMarcadas`; limpeza ao trocar de UF; `criterios` e corpo do envio com as cidades |
| Testes | `backend/test/prospeccao.test.ts`, `backend/test/prospeccao-pg.test.ts`, `frontend/test/rotas-api.test.mjs`, `frontend/tests/prospeccao.spec.ts`, `frontend/tests/prospeccao-fixtures.ts` |

`resultados.tsx` não muda: ele já usa `territorio()` (`:43`). `worker.ts` e `fontes/rede-das-artes.ts` também não mudam.

## 5. Fluxo lógico

### 5.1 Lista de municípios
1. O admin escolhe uma UF reconhecida e o `SeletorCidades` busca `GET /api/leads/municipios/{UF}` com `AbortController`. Se a UF já foi carregada nesta montagem, usa o cache.
2. O proxy aceita só `:uf` com `/^[A-Z]{2}$/` e sem query string, e repassa para `/leads/municipios/{UF}`.
3. O backend exige sessão de admin (`proteger`). Se a UF não está em `UFS`, devolve 404 `{ erro: "Estado não encontrado." }`. Caso contrário, devolve 200 `{ uf, municipios: [{ id, nome }] }` em ordem `localeCompare(…, 'pt-BR')`.
4. O frontend valida a resposta com `municipiosSchema`. Se a validação falhar ou houver erro de rede, mostra a mensagem com o botão "Tentar novamente". Uma resposta que chega depois de trocar a UF ou de desmontar o componente é descartada pelo abort.

### 5.2 Criação da pesquisa
1. **Validação no frontend:**
   - texto de UF sem correspondência → erro no campo e envio bloqueado;
   - `quantidade` entre 1 e 1.000, como hoje;
   - `cidades` com no máximo 20 itens; ids enviados em ordem crescente e omitidos quando não há nenhum.
2. **Chave de idempotência:** `criterios` = JSON de `{ quantidade, regiao?, uf?, cidades? }` com os ids ordenados. Qualquer mudança de cidades gera uma chave nova (`chaveDoEnvio`).
3. **Validação no backend:** `NovaPesquisaSchema.safeParse`. Rejeita (400) quando:
   - há `cidades` sem `uf`;
   - há id fora de `/^\d{7}$/`;
   - há id repetido;
   - a lista está vazia ou tem mais de 20;
   - algum id não existe no IBGE ou pertence a outra UF.

   Passando, o `transform` produz `cidades: [{ id, nome }]` em ordem alfabética pt-BR.
4. **Gravação:** `store.criar`, sob o advisory lock por dono que já existe.
   - Se a chave já existe com o mesmo conjunto de ids, devolve a mesma pesquisa, independente da ordem. Com outro conjunto, 409 "A chave de solicitação já foi usada com outros filtros."
   - As checagens de worker ativo e de pesquisa aberta seguem iguais.
   - O INSERT grava `cidades` como JSON (ou `NULL`) e planeja as tarefas na mesma transação.

### 5.3 Planejamento
- Sem cidades, o plano é exatamente o de hoje.
- Com cidades:
  - territórios = as cidades `{ uf, cidade }`;
  - categorias = os índices de `CATEGORIAS` sem o de "órgãos estaduais…" (índice 1), ou seja `[0,2,3,4,5,6,7]`;
  - rodadas = `max(1, ceil(quantidade / (nCidades × 7 × 5)))`;
  - a ordem segue a rotação atual: rodada → faixa → território, com `categoria = indices[(faixa + indiceTerritorio) % indices.length]`;
  - chave `web:{UF}:{idIBGE}:{indiceCategoria}:{rodada}`, com o índice da categoria na lista original;
  - payload `{ uf, cidade: nome, cidadeId: id, categoria, rodada }`.
- As tarefas da Rede das Artes (se habilitada) seguem como hoje.
- Garantia: com 20 cidades × 7 = 140 ≤ 200, a primeira rodada cabe inteira no teto padrão.

### 5.4 Execução
1. `criterioWeb`: se `t.payload.cidade` existe, o território do prompt passa a ser este (sem "diversifique os municípios"): "exclusivamente no município de {cidade} ({UF}), Brasil. Não traga organizações sediadas em outros municípios, inclusive vizinhos, distritos com nome próprio ou da mesma região metropolitana. Preencha o campo cidade apenas com o nome do município, sem UF." Sem cidade, o texto é o de hoje.
2. `qualificar` chama `pertenceAoFiltro({ uf: c.uf, cidade: c.cidade }, pesquisa)`:
   - **sem cidades na pesquisa:** regra atual (UF presente e dentro de `estadosDoFiltro`);
   - **com cidades:** `uf` igual à da pesquisa (sem diferenciar caixa) **e** `normalizarTexto(c.cidade)` (`evidencias.ts:54`) dentro do conjunto `normalizarTexto(nome)` das cidades;
   - em caso de falha, o motivo continua "Localização ausente ou fora do recorte." e fica registrado em `ps_candidatos`.
3. Deduplicação, aceite, meta e "sem ganho" seguem sem mudança.

### 5.5 Exibição e exportação
- `territorio()`:
  - com cidades: os 3 primeiros nomes separados por ", ", mais " e mais N" quando houver mais de 3, e " (UF)" no fim. Exemplo: "Campinas, Santos, Sorocaba e mais 2 (SP)";
  - sem cidades: `uf ?? regiao ?? "Brasil inteiro"`, como hoje.
- Excel, aba "Pesquisa", logo depois de "UF": `['Cidades', nomes.join('; ')]`, ou `'Todas do recorte'` quando `cidades` é nulo.

## 6. Contratos

### 6.1 HTTP
`GET /leads/municipios/:uf` (backend) e `GET /api/leads/municipios/:uf` (proxy)
- Acesso: só admin. Sem sessão, 401; com outro papel, a mesma resposta que as rotas de prospecção já dão.
- 200 `{ "uf": "SP", "municipios": [{ "id": "3550308", "nome": "São Paulo" }, …] }`
- 404 `{ "erro": "Estado não encontrado." }`

`POST /leads/pesquisas`: o corpo ganha um campo opcional.
```ts
{
  quantidade: number;          // 1..1000
  regiao?: Regiao;
  uf?: string;                 // obrigatória se cidades
  cidades?: string[];          // 1..20 códigos IBGE (/^\d{7}$/), únicos, todos da uf
  chaveSolicitacao: string;    // uuid
}
```
A resposta `Pesquisa` (em `POST`, `GET /leads/pesquisas`, `GET /:id` e nas ações) ganha `cidades: Array<{ id: string; nome: string }> | null`.

### 6.2 Backend
```ts
// contratos.ts
export const MAX_CIDADES = 20;
// NovaPesquisa = z.output<typeof NovaPesquisaSchema>; cidades?: CidadePesquisa[] (já resolvidas)

// municipios.ts
export interface Municipio { id: string; nome: string; uf: string }
export function municipiosDaUf(uf: string): Municipio[];          // [] se UF inexistente
export function municipioPorId(id: string): Municipio | undefined;

// geografia.ts
export interface FiltroTerritorio { regiao?: Regiao | null; uf?: string | null; cidades?: CidadePesquisa[] | null }
export function estadosDoFiltro(filtro: FiltroTerritorio): string[];                       // inalterada
export function pertenceAoFiltro(local: { uf: string | null; cidade: string | null }, filtro: FiltroTerritorio): boolean;

// tipos.ts
export interface CidadePesquisa { id: string; nome: string }
// Tarefa.payload: + cidade?: string; cidadeId?: string
```

### 6.3 Banco (migração v2, em `inicializarProspeccao`, sob `pg_advisory_xact_lock(77834111)`)
```sql
ALTER TABLE primeshow.ps_pesquisas
  ADD COLUMN cidades jsonb,
  ADD CONSTRAINT ps_pesquisas_cidades_check CHECK (
    cidades IS NULL OR (uf IS NOT NULL AND jsonb_typeof(cidades) = 'array'
      AND jsonb_array_length(cidades) BETWEEN 1 AND 20));
INSERT INTO primeshow.ps_migracoes(versao) VALUES (2);
```
- Cada versão roda só se não estiver registrada em `ps_migracoes`.
- O bloco v1 continua igual e passa a ser condicional, sem o `return` cedo.
- A criação condicional do schema que está no working copy é mantida.
- As linhas existentes ficam com `cidades = NULL`. O dono das tabelas é `primeshow_app` (`infra/postgres/init-app.sh:7`), que pode fazer o `ALTER`.

### 6.4 Frontend (`lib/prospeccao.ts`)
```ts
export const MAX_CIDADES = 20;
export const NOMES_UF: Record<string, string>;          // 27 entradas, ex.: SP → "São Paulo", DF → "Distrito Federal"
export function normalizar(texto: string): string;      // sem acentos, minúsculas, pontuação vira espaço
export function rotuloUf(uf: string): string;           // "São Paulo (SP)", valor das <option>
export function ufDoTexto(texto: string, permitidas: readonly string[]): string | null; // compara normalizado com sigla, nome ou rótulo
export const municipiosSchema: z.ZodType<{ uf: string; municipios: { id: string; nome: string }[] }>;
// entradaPesquisaSchema: + cidades?: string[] (regex 7 dígitos, 1..MAX_CIDADES, únicas; exige uf)
// pesquisaSchema: + cidades: array({ id: /^\d{7}$/, nome: string.min(1) }).max(MAX_CIDADES).nullable()
// territorio(p: Pick<Pesquisa, "uf" | "regiao" | "cidades">): string
```

### 6.5 Interface (só HTML, sem CSS novo)
**Árvore e donos de estado**
- `PainelProspeccao`, o dono do formulário:
  - estado: `textoUf: string` e `cidadesMarcadas: string[]` (ids);
  - derivado no render: `uf = ufDoTexto(textoUf, ufsDisponiveis)` e `ufInvalida = textoUf.trim() !== "" && uf === null`;
  - o estado `uf` atual some.
- `SeletorCidades({ uf: string | null, marcadas: string[], aoMudar(ids: string[]) })`:
  - estado: `filtro: string` e `lista: { estado: "vazia" } | { estado: "carregando" } | { estado: "erro"; mensagem } | { estado: "pronta"; uf; municipios }`;
  - cache `Map<uf, municipios>` em `useRef`;
  - derivados: correspondências do filtro (no máximo 50) e os nomes das cidades marcadas;
  - o componente recebe `key={uf ?? ""}` para começar com o filtro limpo a cada troca de UF.

**Campo de estado**
- `<label htmlFor="uf">Estado ou Distrito Federal</label>` (o rótulo atual é mantido).
- `<input id="uf" list="ufs-opcoes" autoComplete="off">` com `<datalist id="ufs-opcoes">`. As `<option value={rotuloUf(sigla)}>` vêm de `ufsDisponiveis`, ou seja, ficam filtradas pela região.
- Quando `ufInvalida`: `aria-invalid="true"`, `aria-describedby` apontando para a mensagem "Escolha um estado da lista ou deixe o campo vazio para pesquisar todos." O envio é bloqueado e o foco vai para o campo.

**Limpeza das cidades** (nos próprios handlers, sem Effect)
- Quando a `uf` derivada de um texto novo é diferente da atual, `cidadesMarcadas` é zerada.
- Ao mudar a região para uma que não contém a UF atual, `textoUf` e `cidadesMarcadas` são zerados.
- "Brasil inteiro" zera região, `textoUf` e `cidadesMarcadas`.

**Seletor de cidades**
- Fica num `<fieldset disabled={!uf}>` com `<legend>Cidades (opcional)</legend>` e o texto de ajuda "Sem cidades marcadas, a pesquisa cobre todo o estado. Até 20 cidades." Sem UF, mostra "Escolha um estado para marcar cidades."
- `<label>Buscar cidade</label>` com `<input type="search">`.
- Lista `<ul>`, onde cada `<li>` tem `<label><input type="checkbox">Nome</label>`:
  - as marcadas aparecem sempre primeiro, em ordem alfabética;
  - depois vêm até 50 correspondências ainda não marcadas, só quando o filtro não está vazio;
  - a correspondência é `normalizar(nome).includes(normalizar(filtro))`.
- Ao chegar a 20, as caixas desmarcadas ficam `disabled`.
- `<p aria-live="polite">` anuncia "N de 20 cidades marcadas", e também "Mostrando 50 de M; refine a busca" quando houver mais correspondências.
- O estado `carregando` mostra `role="status"` "Carregando cidades…". O estado `erro` mostra a mensagem com o botão "Tentar novamente".

**Teclado:** tudo é nativo. Tab e Shift+Tab percorrem os campos, Espaço marca e desmarca, Enter envia o formulário.
**Movimento:** não há animação.
**Interação repetida:** trocar de UF várias vezes aborta a busca anterior, e a lista exibida é sempre a da UF atual. O envio repetido segue protegido por `emEnvio` e pela chave de idempotência.

## 7. Riscos e mitigação

| # | Risco | Mitigação |
|---|---|---|
| R1 | O `pg` serializa array JS como array do PostgreSQL, e não como JSON. O INSERT de `cidades` falharia ou gravaria errado | Passar `JSON.stringify(cidades)` com `::jsonb` (ou `null`). Teste PG de criação com cidades |
| R2 | Texto de UF com erro de digitação vira uma busca nacional ou regional | Envio bloqueado quando `ufInvalida`, além da validação do backend |
| R3 | A chave de idempotência é reaproveitada com outras cidades e dá 409 indevido | `criterios` com os ids ordenados. O backend compara conjuntos |
| R4 | Cidade de outra UF, código inexistente ou cidades sem UF | `superRefine` com a lista do IBGE e o CHECK no banco |
| R5 | O plano sem cidades muda sem querer e afeta as pesquisas em andamento | Teste de caracterização: chaves e ordem iguais às atuais para `{q:1000}` e `{uf:'DF', q:50}` |
| R6 | O prompt passa do limite de `busca` (1.500) | Teste com o pior caso: maior categoria de `CATEGORIAS`, nome de 32 caracteres, `quantidade` 1000 e exclusões de 550 caracteres |
| R7 | O modelo devolve "São Paulo - SP", "São Paulo/SP" ou o nome de um distrito | O prompt pede só o nome. A regra estrita descarta. É uma limitação aceita pelo usuário |
| R8 | Cidades pequenas acumulam 16 tarefas seguidas sem ganho e a pesquisa encerra como parcial | É a semântica atual. O motivo fica visível na tela e no Excel |
| R9 | A lista de outra UF aparece depois de troca rápida | `AbortController`, `key={uf}` e descarte de respostas atrasadas |
| R10 | Migração v2 em banco já na v1, rodando duas vezes ou com dois processos ao mesmo tempo | Advisory lock e checagem por versão em `ps_migracoes`. Teste PG |
| R11 | O primeiro carregamento dos municípios custa cerca de 150 ms e cerca de 57 MB de heap transitório por processo | Aceito. Cache por processo e só no backend web. A evolução seria um arquivo leve gerado (fora do escopo) |
| R12 | Frontend novo com backend antigo: o `strictObject` antigo recusa `cidades` | Backend e frontend vão para produção juntos. Sem cidades, o corpo é o mesmo de hoje |
| R13 | O datalist não ignora acentos nas sugestões ("Sao" não sugere "São Paulo") | Aceito pelo usuário. `ufDoTexto` ignora acentos ao interpretar o texto digitado por inteiro |

Segurança:
- A rota nova é só para admin e não recebe texto livre (`:uf` é validado no proxy e no backend).
- Nenhum texto do usuário entra no prompt: os nomes vêm do IBGE pelo código.

## 8. Estratégia de testes

Comandos: `cd backend && npm run typecheck && npm test`. A parte com PostgreSQL roda com `PROSPECCAO_TEST_DATABASE=primeshow_…test…`. No frontend: `cd frontend && npm run typecheck && npm test && npm run test:e2e`.

**`backend/test/prospeccao.test.ts`**
- `municipios`: `municipiosDaUf('SP').length === 645`, `municipiosDaUf('MG').length === 853`, total de 5.570, ordem pt-BR, `municipioPorId('3550308')` igual a `{ nome: 'São Paulo', uf: 'SP' }`, `municipiosDaUf('XX')` vazio (R4, R11).
- Contrato:
  - aceita 1 e 20 cidades da UF;
  - rejeita cidades sem `uf`, id de outra UF, id inexistente, id mal formado, repetido, lista vazia e 21 itens;
  - o `transform` devolve `{id, nome}` em ordem alfabética (R4).
- `pertenceAoFiltro`:
  - sem cidades, igual a hoje;
  - com cidades: "SAO PAULO", "são paulo" e "São Paulo" passam;
  - "Santa Bárbara d'Oeste" casa com "Santa Barbara D Oeste";
  - cidade nula, outra cidade e mesmo nome em outra UF falham (R7).
- Planejador:
  - caracterização sem cidades (R5);
  - com 3 cidades: nenhuma tarefa da categoria 1, as 3 primeiras tarefas cobrem as 3 cidades, chaves únicas, payload com `cidade/cidadeId`;
  - com 20 cidades e teto 200: as 140 combinações cidade × categoria estão presentes;
  - nunca passa de `maxChamadas`.
- `criterioWeb`:
  - com cidade, contém o nome, a UF e "outros municípios" e não contém "diversifique os municípios";
  - sem cidade, o texto é igual ao atual;
  - pior caso ≤ 1.500 e `ResearchRequestSchema` aceita (R6).
- `qualificar`: com cidades, a cidade certa é aceita e outra cidade é descartada com o motivo de território.
- Excel: a aba "Pesquisa" tem "Cidades" com os nomes, ou "Todas do recorte" quando nulo.

**`backend/test/prospeccao-pg.test.ts`** (banco real)
- Migração (R10):
  - a partir de um schema v1 sem a coluna, `inicializarProspeccao` cria `cidades` e registra a v2;
  - rodar de novo não dá erro;
  - duas chamadas em `Promise.all` não dão erro.
- CHECK: um INSERT direto com `cidades` e `uf NULL` é rejeitado.
- `criar` com cidades grava JSON e `obter` devolve `cidades` (R1).
- Mesma chave com as mesmas cidades em outra ordem devolve o mesmo id. Com outro conjunto, 409 (R3).
- Pesquisa sem cidades devolve `cidades: null`.
- HTTP: `GET /leads/municipios/SP` como admin dá 200 com 645 itens; sem sessão ou com outro papel, é negado; `/leads/municipios/XX` dá 404. `POST` com cidade de outra UF dá 400.

**`frontend/test/rotas-api.test.mjs`**
- `/api/leads/municipios/SP` vira `/leads/municipios/SP`.
- `sp`, `S`, `SPX` e `..` não casam.
- Query string é rejeitada por `destinoComConsulta`.

**`frontend/tests/prospeccao.spec.ts`** (com mock de `**/api/leads/municipios/*` em `prospeccao-fixtures.ts` e `cidades: null` no modelo de pesquisa)
- Reescrever os testes que hoje usam `selectOption` na UF (linhas 12 e 27-35) para usar o campo de texto. O datalist só oferece as UFs da região.
- Digitar "São Paulo (SP)" ou "sp" envia `uf: "SP"`. Texto "Sao Pualo" bloqueia o envio, mostra o erro e deixa `aria-invalid`, sem nenhuma requisição POST (R2).
- Mudar para uma região incompatível limpa a UF e as cidades. "Brasil inteiro" limpa tudo.
- Sem UF, o fieldset de cidades fica desativado.
- Filtro "sao jose" mostra "São José dos Campos".
- Marcar 2 cidades envia `cidades` com os ids ordenados. Trocar de UF zera as cidades.
- Com 20 marcadas, as caixas restantes ficam `disabled`.
- Envio que falha e depois tem as cidades alteradas usa uma `chaveSolicitacao` diferente (R3).
- Falha ao carregar a lista mostra a mensagem, e "Tentar novamente" recupera.
- Troca rápida SP → MG com resposta lenta de SP termina mostrando a lista de MG (R9).
- No histórico, uma pesquisa com cidades mostra "A, B (SP)" e uma pesquisa antiga mostra a UF ou "Brasil inteiro".
- Teclado: Tab chega às caixas, Espaço marca e Enter envia.

## 9. Critérios de aceitação

1. **CA1.** No `/admin`, digitar "São" no campo de estado mostra sugestões nativas que incluem "São Paulo (SP)". Ao escolher a sugestão, o envio leva `uf: "SP"`.
2. **CA2.** Com texto de estado sem correspondência, o envio não acontece e o campo mostra a mensagem de erro com `aria-invalid="true"`.
3. **CA3.** Sem estado, o grupo de cidades fica desativado. Com estado, a busca por "sao jose" (sem acento) lista "São José dos Campos" quando a UF é SP.
4. **CA4.** É possível marcar de 1 a 20 cidades. A 21ª não pode ser marcada, e o backend recusa 21 com 400.
5. **CA5.** Trocar de estado (texto, região ou "Brasil inteiro") desmarca todas as cidades.
6. **CA6.** `POST /leads/pesquisas` com cidades válidas grava `cidades` como JSON `[{id, nome}]` em ordem alfabética.
7. **CA7.** O `POST` é rejeitado com 400 quando: há cidades sem UF, cidade de outra UF, código inexistente, código repetido ou lista vazia.
8. **CA8.** Repetir a mesma `chaveSolicitacao` com as mesmas cidades em outra ordem devolve a mesma pesquisa. Com outras cidades, 409.
9. **CA9.** Com cidades, o plano não tem nenhuma tarefa de "órgãos estaduais", cada cidade aparece nas primeiras N tarefas, e com 20 cidades e teto 200 todas as 140 combinações cidade × categoria estão no plano.
10. **CA10.** Sem cidades, o plano gerado é idêntico ao anterior (teste de caracterização).
11. **CA11.** Com cidades, um candidato de outra cidade ou sem cidade é descartado com "Localização ausente ou fora do recorte.", e um da cidade marcada (com acentos ou caixa diferentes) passa para as etapas seguintes.
12. **CA12.** O prompt com cidade cita o município e a UF, proíbe outros municípios e tem no máximo 1.500 caracteres no pior caso.
13. **CA13.** O Excel tem a linha "Cidades" na aba "Pesquisa".
14. **CA14.** O histórico e o título da pesquisa mostram "Campinas, Sorocaba (SP)". Pesquisas antigas mostram o mesmo rótulo de antes.
15. **CA15.** `inicializarProspeccao` migra um banco v1 para v2 e é idempotente. A alteração não commitada de `schema.ts` (criação condicional do schema) permanece.
16. **CA16.** `GET /api/leads/municipios/SP` como admin devolve 645 municípios. Sem admin, é negado. `XX` dá 404.
17. **CA17.** Nenhum arquivo CSS novo e nenhuma classe nova de estilo foram criados. Typecheck e testes do backend e do frontend estão verdes.
18. **CA18.** Nada foi commitado.

## 10. ADR sugerido: filtro de cidades por código IBGE com foto do nome

- **Contexto.** A prospecção precisa restringir a busca a municípios. Nomes se repetem entre UFs, e nomes livres permitem erros e texto do usuário no prompt. A lista do IBGE já existe no backend, junto com os polígonos.
- **Decisão.**
  - O cliente envia códigos IBGE.
  - O backend valida e resolve os nomes com `data/municipios.json.gz` e grava a foto `[{id, nome}]` em `ps_pesquisas.cidades`.
  - O frontend recebe a lista por UF de um endpoint admin.
  - Com cidades, o território do plano é a cidade, com 7 categorias, e a qualificação é estrita.
- **Alternativas.** Nomes livres; guardar só os ids e resolver na leitura; lista estática no frontend; arquivo leve gerado.
- **Consequências.**
  - (+) Validação única e sem ambiguidade; prompt sem texto do usuário; histórico estável mesmo que o IBGE mude um nome; worker sem a lista.
  - (−) O backend web carrega o `.gz` uma vez (cerca de 150 ms e pico de cerca de 57 MB).
  - (−) Uma mudança de nome no IBGE não altera pesquisas antigas, e isso é intencional.
  - (−) A regra estrita pode descartar leads de distritos.

## Suposições
- O backend e o frontend vão para produção juntos.
- O teto `PROSPECCAO_MAX_CHAMADAS` em produção é ≥ 140. Se for menor, a garantia de cobertura de CA9 vale até o teto.
- "Distrito" não é tratado como município. Um lead cujo campo `cidade` traga o distrito é descartado (regra estrita confirmada).
- O datalist depende do navegador para filtrar as sugestões, e isso foi aceito.

## Perguntas em aberto
Nenhuma bloqueante.

## Fora do escopo
- Filtro por UF ou município na consulta da Rede das Artes: entra na homologação da fonte.
- Arquivo leve de municípios gerado pelo script (opção B).
- Atualizar a nota [[PrimeShow - Prospecção e IA]] no Obsidian, incluindo a divergência: a nota diz "não commitado", mas o código já está commitado em `2b70e74`.
- Camada visual do novo formulário (sócio).
- Commits (feitos pelo usuário).
