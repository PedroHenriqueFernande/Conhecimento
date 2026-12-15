# Agenda do artista — design

Data: 2026-12-01 · Status: aguardando aprovação · Projeto: [[PrimeShow]] · Depende de: autenticação (`2026-11-09-autenticacao-design.md`), portfólio e página do artista (`2026-11-09-portfolio-design.md`, `2026-11-09-pagina-do-artista-design.md`)

## Objetivo

O artista ganha uma área **Agenda** no menu lateral do painel (`/agenda`). Nela, ele vê o calendário do mês e informa os horários em que **não** pode se apresentar. Todo dia começa disponível. O artista bloqueia horários de um dia, ou bloqueia e libera vários dias inteiros de uma vez.

A página pública `/artistas/<slug>` ganha uma seção **Agenda** com o mesmo calendário em modo leitura. Ao clicar num dia, o visitante vê quais horários estão livres e quais estão bloqueados, sem o motivo.

Escopo: backend, banco (no `initialize()` do store) e frontend em **HTML puro, sem CSS e sem classes de estilo**. O visual é do Biel.

## Decisões

| #   | Tema                      | Decisão                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Padrão                    | Dia sem nenhuma marcação = **disponível**.                                                                                                                                                                                                                                                                                          |
| D2  | Janela do dia             | Igual para todos os artistas: das **06:00 às 05:00 do dia seguinte**, em **23 blocos de 1 hora**: 06, 07, …, 23, 00, 01, 02, 03, 04. Os blocos 00–04 pertencem à **data da agenda**, que é o dia em que a janela começou. **A hora 05 não existe.**                                                                                 |
| D3  | "Hoje" da agenda          | Calculado no backend, com o fuso **America/Sao_Paulo** explícito (`Intl`) e relógio injetável. Pega-se a data e a hora locais de São Paulo; se a hora for **menor que 5**, o hoje da agenda é a **véspera**. A agenda vira o dia às 05:00, coerente com D2: de 00:00 a 04:59, a janela que está em curso ainda é a do dia anterior. |
| D4  | Edição de hoje            | O **dia inteiro de hoje** (da agenda) é editável, inclusive os blocos cujo horário já passou. Datas anteriores a hoje não são editáveis.                                                                                                                                                                                            |
| D5  | Horizonte                 | Editável de **hoje até hoje + 24 meses**, inclusive. Se o dia não existir no mês de destino, usa-se o último dia desse mês (ex.: 29/02 + 24 meses = 28/02).                                                                                                                                                                         |
| D6  | O que se grava            | **Só bloqueios** (blocos indisponíveis). Não existe faixa com início e fim livres, nem cadastro de "disponível".                                                                                                                                                                                                                    |
| D7  | Status do dia             | **Derivado**, nunca gravado: 0 bloqueios = `disponivel`; de 1 a 22 = `parcial`; 23 = `indisponivel`.                                                                                                                                                                                                                                |
| D8  | Sobreposição e meia-noite | Não existem como caso especial: os blocos são fixos de 1 h, e a madrugada faz parte da janela do dia.                                                                                                                                                                                                                               |
| D9  | Lote                      | O artista marca vários dias com checkbox e escolhe "Marcar como indisponível" (bloqueia os 23 blocos de cada dia) ou "Marcar como disponível" (apaga todos os bloqueios de cada dia). O lote é **tudo ou nada** e aceita de 1 a **62 datas**.                                                                                       |
| D10 | Concorrência              | **Last-write-wins** por artista. As gravações do mesmo artista são serializadas por advisory lock dentro da transação (ver "Concorrência").                                                                                                                                                                                         |
| D11 | Público                   | Vê, de **hoje até o horizonte**, o status de cada dia e os blocos livres e bloqueados, sem motivo e sem ids. **Os dias passados são omitidos** da resposta. Fica sujeito à mesma regra de `artistaPorSlug`: portfólio exposto, conta ativa e papel `artista`. Fora disso, 404.                                                      |
| D12 | Meses consultáveis        | Para o artista e para o público, do **mês de hoje** até o **mês do horizonte**. Fora disso, 400.                                                                                                                                                                                                                                    |
| D13 | Banco                     | Uma tabela, `primeshow.agenda_bloqueios`, criada no `initialize()` do store novo, no mesmo padrão dos outros módulos. Sem extensão e sem mudança no Docker, no Compose ou no `infra/`.                                                                                                                                              |
| D14 | Fora da v1                | Regras recorrentes ("toda sexta"), reserva pelo contratante, janela configurável por artista, motivo ou nota no bloqueio, ETag e controle de versão, e limpeza de bloqueios antigos.                                                                                                                                                |

## Regras de negócio

1. Um bloco é identificado por `(data da agenda, hora)`, com `hora` em {0, 1, 2, 3, 4, 6, 7, …, 23}. O bloco `hora = h` cobre de `h:00` a `h+1:00`. Nos blocos 00–04, o horário civil cai no **dia seguinte** à data da agenda.
2. **Ordem canônica** (em todas as respostas e telas): 06, 07, …, 23, 00, 01, 02, 03, 04.
3. **Rótulo na API:** `"HH:00"` com dois dígitos (`"06:00"`, `"00:00"`). Qualquer outro formato é inválido, inclusive `"6:00"`, `"06:30"` e `"05:00"`.
4. O status do dia é derivado do número de bloqueios (D7). Uma regra só, em `agenda/janela.ts`.
5. **Editável** = `hoje <= data <= horizonte` (D3 a D5).
6. Gravar um dia **substitui** todos os bloqueios dele. A lista vazia libera o dia inteiro.
7. No lote, `indisponivel` deixa cada data com os 23 bloqueios e `disponivel` deixa cada data sem bloqueio. Se **qualquer** data for inválida, repetida ou não editável, **nada** é gravado.
8. Os bloqueios passados continuam no banco, mas não aparecem para o público e não podem ser alterados.
9. Os horários são o relógio local como o artista os informou, **sem conversão de fuso**. Só o "hoje" usa America/Sao_Paulo.

## Banco (schema `primeshow`, no `initialize()` de `agenda/store.ts`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.agenda_bloqueios (
  usuario_id uuid NOT NULL REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  data date NOT NULL,
  hora smallint NOT NULL CHECK (hora BETWEEN 0 AND 23 AND hora <> 5),
  PRIMARY KEY (usuario_id, data, hora)
);
```

- **Índice:** não há índice extra. A consulta do mês (`WHERE usuario_id = $1 AND data BETWEEN $2 AND $3`) usa o prefixo `(usuario_id, data)` da PK.
- **Volume máximo:** 23 linhas × cerca de 731 dias editáveis por artista, ou cerca de 17 mil linhas. Os dias passados acumulam até que haja uma limpeza, que está fora da v1.
- **Leitura de datas:** o driver `pg` converte `date` em `Date` no fuso do processo. O store **sempre** lê `to_char(data, 'YYYY-MM-DD') AS data` e grava com `$n::date` a partir de texto. Nenhum `Date` do JS representa uma data da agenda.
- **Ordem de inicialização** em `server.ts`: depois de `authStore.initialize()`, por causa da FK para `usuarios`.
- **Inicialização concorrente:** o `initialize()` roda em transação com `pg_advisory_xact_lock` de chave fixa (`AGENDA_SCHEMA_LOCK`, diferente da chave da prospecção), porque `CREATE TABLE IF NOT EXISTS` concorrente pode falhar no catálogo do PostgreSQL (`23505` em `pg_type`). Duas instâncias subindo ao mesmo tempo não falham.

## Backend

### Módulo `backend/src/agenda/` (novo)

| Arquivo | Responsabilidade |
|---|---|
| `janela.ts` | Regras puras da janela: `HORAS_DA_JANELA` na ordem canônica (23 itens), `rotuloDaHora(h)` → `"HH:00"`, `horaDoRotulo(rotulo)` → `number \| null` (recusa 05 e formatos fora do padrão), `ordenarHoras`, `statusDoDia(qtdBloqueios)` → `'disponivel' \| 'parcial' \| 'indisponivel'`. |
| `datas.ts` | Regras puras de calendário: `dataValida(texto)` (regex `^\d{4}-\d{2}-\d{2}$` + conferência de ida e volta com `Date.UTC`, que recusa 2026-02-30), `mesValido(texto)` (`^\d{4}-(0[1-9]\|1[0-2])$`), `hojeDaAgenda(agora: Date)` (D3, via `Intl.DateTimeFormat` com `timeZone: 'America/Sao_Paulo'`, `hourCycle: 'h23'`), `horizonte(hoje)` (D5), `diasDoMes(mes)`, `limitesDeMes(hoje)` → `{ primeiroMes, ultimoMes }`, `editavel(data, hoje)`. A aritmética de datas usa só `Date.UTC`, nunca o fuso do processo. |
| `tipos.ts` | Interfaces `AgendaStore`, `AgendaServico` e os tipos de resposta. |
| `store.ts` | SQL: `initialize`, `listarBloqueios`, `substituirDia`, `aplicarLote`. |
| `servico.ts` | Validação de domínio (datas, horizonte, horas, repetições), montagem do mês e da visão pública, e a ligação com a regra de exposição. Dependências: `store`, `artistaPorSlug` e `relogio = () => new Date()`. |
| `rotas.ts` | HTTP: `exigirSessao(..., 'artista')`, `lerCorpoJson`, Zod `strictObject` e o mapeamento de motivos para status e mensagens. |

### Tipos (`agenda/tipos.ts`)

```ts
export type StatusDia = 'disponivel' | 'parcial' | 'indisponivel';
export type AcaoLote = 'indisponivel' | 'disponivel';
export interface Bloqueio { data: string; hora: number }            // data AAAA-MM-DD
export interface DiaPublico { data: string; status: StatusDia; bloqueados: string[] } // "HH:00", ordem canônica
export interface DiaDoArtista extends DiaPublico { editavel: boolean }
export interface Limites { primeiroMes: string; ultimoMes: string } // AAAA-MM
export interface AgendaDoArtista { mes: string; hoje: string; limites: Limites; dias: DiaDoArtista[] }
export interface AgendaPublica { mes: string; hoje: string; limites: Limites; dias: DiaPublico[] }

export interface AgendaStore {
  initialize(): Promise<void>;
  /** Bloqueios entre as datas (inclusive). */
  listarBloqueios(usuarioId: string, de: string, ate: string): Promise<Bloqueio[]>;
  /** Uma transação serializada por artista: apaga os bloqueios do dia e grava `horas`. */
  substituirDia(usuarioId: string, data: string, horas: number[]): Promise<void>;
  /** Uma transação serializada por artista: 'indisponivel' grava as 23 horas de cada data; 'disponivel' apaga tudo de cada data. */
  aplicarLote(usuarioId: string, datas: string[], acao: AcaoLote): Promise<void>;
}

type ErroMes = 'mes_invalido' | 'mes_fora';
type ErroData = 'data_invalida' | 'data_fora';
export interface AgendaServico {
  doArtista(usuarioId: string, mes: string): Promise<{ ok: true; agenda: AgendaDoArtista } | { ok: false; motivo: ErroMes }>;
  publica(slug: string, mes: string): Promise<{ ok: true; agenda: AgendaPublica } | { ok: false; motivo: ErroMes | 'nao_encontrado' }>;
  salvarDia(usuarioId: string, data: string, bloqueados: string[]):
    Promise<{ ok: true; dia: DiaDoArtista } | { ok: false; motivo: ErroData | 'hora_invalida' | 'hora_repetida'; detalhe?: string }>;
  aplicarLote(usuarioId: string, datas: string[], acao: AcaoLote):
    Promise<{ ok: true; dias: DiaDoArtista[] } | { ok: false; motivo: ErroData | 'data_repetida'; detalhe: string }>;
}
```

`detalhe` leva a data (DD/MM/AAAA) ou o rótulo da hora que causou o erro, e entra na mensagem. Em `mes_fora`, a falha leva também `limites` (`FalhaDeMes`), e a rota os repassa no corpo do 400.

### Regras do serviço

- **`doArtista`:** valida o formato do mês e se ele está dentro de `limitesDeMes(hojeDaAgenda(relogio()))`. Lê os bloqueios do primeiro ao último dia do mês e devolve **todos os dias** do mês em ordem crescente. Cada dia traz `status`, `bloqueados` (ordem canônica) e `editavel`. Dias passados aparecem com os bloqueios gravados e `editavel: false`.
- **`publica`:** valida o mês primeiro, porque o erro de mês independe do artista e não revela se ele existe. Depois chama `artistaPorSlug(slug)`; se vier `null`, devolve `nao_encontrado`. Devolve **só os dias entre hoje e o horizonte** dentro do mês, no formato `DiaPublico`, sem `editavel`.
- **`salvarDia`:** confere se a data é válida e editável. Converte cada rótulo com `horaDoRotulo` (inválido → `hora_invalida` com o rótulo) e recusa repetição (`hora_repetida`). Grava com `substituirDia` e devolve o dia relido do store.
- **`aplicarLote`:** valida **todas** as datas (formato, repetição e editável) antes de gravar qualquer coisa. Chama `aplicarLote` uma vez e devolve os dias afetados, em ordem crescente de data.
- **Regra de exposição:** fica num lugar só. `server.ts` injeta `artistaPorSlug: slug => portfolioStore.artistaPorSlug(slug)`, a mesma função de `GET /artistas/:slug`, que também resolve slugs antigos.

### Rotas (`agenda/rotas.ts`) e integração (`server.ts`)

- `Dependencias` ganha `agenda?: { servico: AgendaServico }`. Sem ela, as rotas não existem (404), como no portfólio.
- `startServer` cria `createAgendaStore(pool)`, chama `initialize()` depois do auth e monta `criarAgendaServico({ store, artistaPorSlug })`.
- **Ordem de registro:** `['/agenda/lote', …]` **antes** de `['/agenda/:mes', …]`. O roteador casa pelo caminho sem olhar o método, então, invertida, `POST /agenda/lote` cairia em `/agenda/:mes` e receberia 405.

## API

Todas as respostas usam JSON, `Cache-Control: no-store` (`json()` de `http.ts`) e erros no formato `{ "erro": "<mensagem em português>" }`. Os corpos passam por `lerCorpoJson`: Content-Type diferente → 415; acima de 8 KB → 413; JSON quebrado → 400. Os exemplos consideram o relógio em **2026-12-01 10:00, horário de São Paulo**: hoje `2026-12-01`, horizonte `2028-12-01`, limites `2026-12` a `2028-12`.

| Rota | Quem | Sucesso | Erros |
|---|---|---|---|
| `GET /agenda/:mes` | artista | 200 `AgendaDoArtista` | 401, 403, 400 |
| `PUT /agenda/dias/:data` | artista | 200 `DiaDoArtista` | 401, 403, 400, 413, 415 |
| `POST /agenda/lote` | artista | 200 `{ dias: DiaDoArtista[] }` | 401, 403, 400, 413, 415 |
| `GET /artistas/:slug/agenda/:mes` | público | 200 `AgendaPublica` | 400, 404 |

### `GET /agenda/:mes`

`GET /agenda/2026-12` → 200, com os 31 dias:

```json
{
  "mes": "2026-12",
  "hoje": "2026-12-01",
  "limites": { "primeiroMes": "2026-12", "ultimoMes": "2028-12" },
  "dias": [
    { "data": "2026-12-01", "status": "disponivel", "bloqueados": [], "editavel": true },
    { "data": "2026-12-02", "status": "parcial", "bloqueados": ["22:00", "23:00", "00:00", "01:00"], "editavel": true },
    { "data": "2026-12-03", "status": "indisponivel", "bloqueados": ["06:00", "07:00", "…", "04:00"], "editavel": true }
  ]
}
```

O `"…"` só abrevia o exemplo; a resposta real traz os 23 rótulos.

### `PUT /agenda/dias/:data`

Corpo: `{ "bloqueados": ["22:00", "23:00", "00:00"] }`. Zod: `z.strictObject({ bloqueados: z.array(z.string()).max(23) })`. Para liberar o dia, envie `{ "bloqueados": [] }`.

Resposta 200: `{ "data": "2026-12-02", "status": "parcial", "bloqueados": ["22:00", "23:00", "00:00"], "editavel": true }`.

### `POST /agenda/lote`

Corpo: `{ "datas": ["2026-12-24", "2026-12-25", "2026-12-31"], "acao": "indisponivel" }`. Zod: `z.strictObject({ datas: z.array(z.string()).min(1).max(62), acao: z.enum(['indisponivel', 'disponivel']) })`. 62 datas ocupam cerca de 1 KB, bem abaixo dos 8 KB.

Resposta 200: `{ "dias": [ { "data": "2026-12-24", "status": "indisponivel", "bloqueados": [ …23… ], "editavel": true }, … ] }`, em ordem crescente de data.

### `GET /artistas/:slug/agenda/:mes`

`GET /artistas/joao-silva/agenda/2026-12` → 200 no mesmo formato, **sem `editavel`** e **sem os dias anteriores a hoje**. No mês do horizonte, também sem os dias posteriores ao horizonte:

```json
{
  "mes": "2026-12", "hoje": "2026-12-01",
  "limites": { "primeiroMes": "2026-12", "ultimoMes": "2028-12" },
  "dias": [ { "data": "2026-12-01", "status": "disponivel", "bloqueados": [] }, … ]
}
```

Não expõe id de usuário, e-mail, slug nem datas de alteração.

### Erros (status e mensagem exata)

| Situação | Status | `erro` |
|---|---|---|
| Sem sessão | 401 | `Faça login para continuar.` (de `exigirSessao`) |
| Papel diferente de artista | 403 | `Acesso restrito.` (de `exigirSessao`) |
| `:mes` fora de `AAAA-MM` | 400 | `Mês inválido. Use o formato AAAA-MM.` |
| Mês fora dos limites | 400 | `Mês fora do período da agenda (de MM/AAAA a MM/AAAA).` O corpo traz também `limites: { primeiroMes, ultimoMes }`. É o único erro com campo extra. |
| `:data` com formato errado ou data inexistente (2026-02-30) | 400 | `Data inválida: <texto>. Use o formato AAAA-MM-DD.` |
| Data antes de hoje ou depois do horizonte | 400 | `Só é possível alterar datas de DD/MM/AAAA até DD/MM/AAAA.` |
| Corpo do PUT fora do schema (campo extra, não-lista, mais de 23 itens) | 400 | `Envie { "bloqueados": [...] } com até 23 horários.` |
| Hora inválida, inclusive `"05:00"` | 400 | `Horário inválido: <rótulo>. Use HH:00 entre 06:00 e 04:00; 05:00 não existe.` |
| Hora repetida | 400 | `Horário repetido: <rótulo>.` |
| Corpo do lote fora do schema (0 ou mais de 62 datas, ação desconhecida, campo extra) | 400 | `Envie de 1 a 62 datas e a ação "indisponivel" ou "disponivel".` |
| Data repetida no lote | 400 | `Data repetida: DD/MM/AAAA.` |
| Data inválida ou fora do período no lote | 400 | Mesmas mensagens da data, referindo-se à **primeira** data com problema, na ordem enviada. Nada é gravado. |
| Público: slug fora do formato, inexistente, portfólio não exposto, conta inativa ou papel diferente de artista | 404 | `Artista não encontrado.` |

**Ordem das checagens nas rotas privadas:** primeiro a sessão e o papel (401/403), depois o corpo (415/413/400) e por fim o domínio. Na rota pública, o mês é checado antes do artista.

## Autorização e exposição pública

- As rotas privadas usam `exigirSessao(auth, req, res, 'artista')`. O `usuarioId` vem **sempre da sessão**: nenhuma rota recebe o id do artista, então ninguém lê nem grava a agenda de outra pessoa.
- A rota pública não exige sessão. A exposição depende só de `artistaPorSlug` (portfólio exposto, conta ativa, papel `artista`, slug atual ou antigo). Fora disso, 404, sem revelar se o artista existe.
- O público vê o status e os blocos de hoje em diante. Não existe motivo ou nota para vazar.
- O porteiro do frontend nega por padrão. As quatro rotas entram em `ROTAS_API`, e o backend continua validando tudo (defesa em profundidade). Métodos diferentes de GET passam pela checagem de `Origin` já existente no `server.mjs` e precisam de `Content-Type: application/json`.

## Concorrência e integridade

- **Invariantes no banco:** a PK `(usuario_id, data, hora)` impede bloqueio duplicado. O `CHECK` impede hora fora da janela, inclusive a 05. A FK com `ON DELETE CASCADE` impede bloqueio órfão.
- **Serialização por artista:** `substituirDia` e `aplicarLote` rodam em `emTransacao` (`transacao.ts`). O primeiro comando é `SELECT pg_advisory_xact_lock(<AGENDA_LOCK>, hashtext($1::text))`, com `AGENDA_LOCK` constante no store e `$1` sendo o `usuario_id`. Depois vêm `DELETE` (dos dias afetados) e `INSERT` (`unnest` das horas e, no lote, `unnest` das datas × horas). O lock é liberado no COMMIT ou ROLLBACK.
- **Por que lock, e não só `ON CONFLICT DO NOTHING`:** em Read Committed, duas substituições simultâneas do mesmo dia não enxergam as linhas uma da outra, que ainda não foram confirmadas. O `ON CONFLICT` evitaria o erro de PK, mas o resultado seria a **união** das duas listas, e não a última gravação. Com o lock, a segunda transação espera; o `DELETE` dela, num comando seguinte, já vê o commit da primeira, e o resultado é exatamente o da última (D10). Por isso o `INSERT` não usa `ON CONFLICT`: uma violação de PK indicaria um defeito e deve aparecer como 500.
- **Espaço de chaves:** o lock de duas chaves `int4` não colide com o lock de chave única `bigint` da prospecção (`77834111`). O PostgreSQL mantém espaços separados. Uma colisão de `hashtext` entre artistas só serializa os dois, sem efeito incorreto.
- **Tudo ou nada no lote:** a validação completa acontece antes da transação, e a própria transação garante a atomicidade.
- **Criação da tabela:** serializada por advisory lock de chave fixa (ver "Banco"), para que inicializações simultâneas não falhem.
- **Last-write-wins entre abas** do mesmo artista é aceito (D10). A tela relê o dia ou o mês depois de gravar.

## Frontend (HTML puro, sem CSS e sem classes de estilo)

### Porteiro e proxy (`frontend/rotas-api.mjs`)

- Novos validadores em `PARAMETROS`:
  - `":mes"`: `/^\d{4}-(0[1-9]|1[0-2])$/`;
  - `":data"`: `/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/`. Só o formato; o backend confere se a data existe.
- Novas rotas em `ROTAS_API`:
  - `{ padrao: "/api/agenda/lote", metodos: ["POST"], destino: "/agenda/lote" }`
  - `{ padrao: "/api/agenda/dias/:data", metodos: ["PUT"], destino: "/agenda/dias/:data" }`
  - `{ padrao: "/api/agenda/:mes", metodos: ["GET"], destino: "/agenda/:mes" }`
  - `{ padrao: "/api/artistas/:slug/agenda/:mes", metodos: ["GET"], destino: "/artistas/:slug/agenda/:mes" }`
- `AREAS_RESTRITAS` ganha `{ prefixo: "/agenda", papeis: ["artista"] }`. Outro papel recebe 404 e quem não tem sessão é mandado para `/entrar`, como nas outras áreas.
- Nenhuma query string é repassada. As rotas novas não são de prospecção, então `destinoComConsulta` ignora a consulta.

### Menu lateral (`frontend/components/painel-shell.tsx`)

- No array `links`, só para artista, logo depois de "Portfólio": `{ href: "/agenda", nome: "Agenda", icone: CalendarDays }`. O ícone vem do `lucide-react`, que já é dependência.
- É a única mudança no shell, que é estilizado pelo Biel. Não se adiciona nenhuma classe.

### Código compartilhado (`frontend/lib/agenda.ts`)

Serve à página privada e à seção pública:
- schemas Zod das respostas;
- `rotuloDoBloco("22:00")` → `"22:00 às 23:00"` e, para 00–04, `"00:00 às 01:00 (madrugada de <dia seguinte>)"`;
- `textoDoStatus(dia)` → `"Disponível"`, `"Parcial — N de 23 horários bloqueados"` ou `"Indisponível"`;
- `formatarData("2026-12-12")` → `"sáb., 12/12/2026"`, sempre com `timeZone: "UTC"` sobre `AAAA-MM-DDT00:00:00Z` (sem isso, o fuso do navegador mostra o dia anterior);
- `mesAnterior` e `proximoMes`;
- `mesAtual()`: o mês da data da agenda em America/Sao_Paulo via `Intl`, com a **mesma virada às 05:00** de D3 (assim, à 01:00 do dia 1º, a tela abre no mês anterior, que ainda contém o hoje da agenda). Usado só para escolher o mês inicial.

A lista e a ordem dos 23 blocos **não** são duplicadas no frontend: a página usa os rótulos da resposta. Para montar o painel do dia, `lib/agenda.ts` exporta `BLOCOS` (os 23 rótulos na ordem canônica). Essa é a única cópia no frontend, e um teste a compara com a resposta da API (ver Testes).

### Página `/agenda` (`app/agenda/layout.tsx` + `app/agenda/page.tsx`)

- `layout.tsx` é igual ao de `/portfolio`: `export const dynamic = "force-dynamic"` e `<PainelShell>`.
- `page.tsx` é um componente cliente com a estrutura abaixo, sem `className`:

```
<main id="painel-conteudo">
  <h1>Agenda</h1>
  <p>Todos os dias começam disponíveis. Marque os horários em que você não pode se apresentar.
     Cada dia vai das 06:00 às 05:00 do dia seguinte.</p>
  <nav aria-label="Meses">
    <button type="button">Mês anterior</button>   (aria-disabled no limites.primeiroMes, enquanto carrega ou durante envio; continua focável, e o clique é ignorado)
    <h2 aria-live="polite">dezembro de 2026</h2>
    <button type="button">Próximo mês</button>     (aria-disabled no limites.ultimoMes, enquanto carrega ou durante envio; continua focável, e o clique é ignorado)
  </nav>
  <p role="status">Carregando agenda…</p> | <div role="alert">{erro} <button>Tentar novamente</button></div>
  <form aria-label="Dias do mês">                  (submit não usado; os botões são type="button")
    <table>
      <caption>Dias de dezembro de 2026</caption>
      <thead><tr><th scope="col">Selecionar</th><th scope="col">Data</th><th scope="col">Situação</th><th scope="col">Horários</th></tr></thead>
      <tbody> uma linha por dia:
        <td><input type="checkbox" aria-label="Selecionar sáb., 12/12/2026"> (disabled se !editavel)</td>
        <th scope="row">sáb., 12/12/2026</th>
        <td>Parcial — 3 de 23 horários bloqueados</td>   (dias passados: texto + " (passado)")
        <td><button type="button" aria-expanded aria-controls="painel-dia">Horários</button> (disabled se !editavel)</td>
      </tbody>
    </table>
    <p>{n} dia(s) selecionado(s)</p>
    <button type="button">Marcar como indisponível</button>
    <button type="button">Marcar como disponível</button>   (ambos aria-disabled com 0 selecionados ou durante envio; continuam focáveis e o clique é ignorado)
  </form>
  <p role="status">{mensagem de sucesso}</p>
  <section id="painel-dia" aria-labelledby="titulo-dia">   (só quando um dia está aberto)
    <h2 id="titulo-dia">Horários de sáb., 12/12/2026</h2>
    <form>
      <fieldset><legend>Marque os horários bloqueados</legend>
        23 × <label><input type="checkbox" name="bloqueado" value="22:00"> 22:00 às 23:00</label>
      </fieldset>
      <button type="submit">Salvar</button>  <button type="button">Fechar</button>   (ambos aria-disabled enquanto salva)
      <p role="alert">{erro do dia}</p>
    </form>
  </section>
</main>
```

**Comportamento:**
- **Mês inicial:** `mesAtual()`. Ao trocar de mês, a requisição anterior é cancelada com `AbortController` e respostas antigas são ignoradas. A seleção é limpa e o painel do dia é fechado. Se o backend recusar o mês com `mes_fora` (relógio do aparelho errado), a tela vai sozinha para o mês indicado por `mesDentroDosLimites`. Se não houver correção possível, mostra o erro.
- **Teclado:** os botões de mês, os do lote, "Salvar" e "Fechar" usam `aria-disabled`, e não `disabled`, para o foco não cair no `<body>` durante a carga ou o envio, ao chegar no limite ou depois de um lote, quando a seleção é limpa (regra de correção de foco do HTML). Os handlers ignoram o clique nesses estados. A correção automática de mês passa por `trocarMes`, como qualquer troca.
- **Lote:**
  - Envia `POST /api/agenda/lote` com as datas selecionadas (todas do mês exibido) e a ação.
  - Durante o envio, os botões ficam com `aria-disabled` (o handler ignora o clique) e o formulário com `aria-busy="true"`, o que evita clique duplo sem tirar o foco do teclado.
  - No sucesso, o mês é relido, a seleção é limpa e aparece "N dia(s) atualizado(s).".
  - No erro, aparece a mensagem do backend em `role="alert"` e a seleção é mantida.
- **Dia:**
  - "Horários" abre o painel com os checkboxes marcados conforme `bloqueados`, e o foco vai para o `<h2>` do painel.
  - "Salvar" envia `PUT /api/agenda/dias/<data>` com os marcados, na ordem canônica. Com todos desmarcados, o dia é liberado.
  - No sucesso, a linha do dia é substituída pela resposta, aparece "Horários de DD/MM/AAAA salvos." e o painel continua aberto.
  - Abrir outro dia ou trocar de mês **descarta** as alterações não salvas, sem confirmação (v1).
- **401 numa ação:** mostra "Sua sessão expirou." e um link para `/entrar?voltar=/agenda`.
- **Erros de rede:** a mensagem de `chamarApi` ("Não foi possível falar com o servidor…").

### Seção pública (`components/agenda-publica.tsx` + `app/artistas/[slug]/page.tsx`)

- É um componente cliente separado, sem estilo: `<AgendaPublica slug={artist.slug} />`. Em `page.tsx`, fica logo **depois** de `<ArtistProfile …/>`, num fragmento. `ArtistProfile` não muda.

```
<section aria-labelledby="agenda-titulo">
  <h2 id="agenda-titulo">Agenda</h2>
  <p>Horários informados pelo artista. Cada dia vai das 06:00 às 05:00 do dia seguinte.</p>
  <nav aria-label="Meses da agenda"> Mês anterior | <h3 aria-live="polite">dezembro de 2026</h3> | Próximo mês </nav>
  <p role="status">Carregando agenda…</p> | <p role="alert">{erro}</p>
  <table><caption>Agenda de dezembro de 2026</caption>
    <thead><tr><th scope="col">Data</th><th scope="col">Situação</th><th scope="col">Horários</th></tr></thead>
    <tbody> uma linha por dia devolvido (de hoje em diante):
      <th scope="row">sáb., 12/12/2026</th><td>Parcial — 3 de 23 horários bloqueados</td>
      <td><button type="button" aria-expanded aria-controls="agenda-dia">Ver horários</button></td>
  </table>
  <div id="agenda-dia">   (dia aberto)
    <h4>Horários de sáb., 12/12/2026</h4>
    <ul> 23 × <li>22:00 às 23:00 — Bloqueado</li> / <li>06:00 às 07:00 — Livre</li> </ul>
  </div>
</section>
```

- Mês inicial e navegação: iguais aos de `/agenda`, inclusive a correção por `limites` quando o relógio do aparelho estiver errado e o uso de `aria-disabled` nos botões de mês.
- O clique no dia usa os dados do mês já carregados, **sem nova requisição**.
- Mês sem nenhum dia devolvido: "Nenhuma data disponível para consulta neste mês."
- 404: "Agenda indisponível." O artista pode ter sido ocultado depois que a página carregou.

## Testes

**Backend (`node:test`, `npm test`):**
- `test/agenda-janela.test.ts`:
  - a ordem canônica tem 23 itens, de 06 a 04, sem a 05;
  - `horaDoRotulo` aceita `"00:00"` e `"23:00"` e recusa `"05:00"`, `"6:00"`, `"06:30"`, `"24:00"` e `""`;
  - `statusDoDia(0 / 1 / 22 / 23)`.
- `test/agenda-datas.test.ts`:
  - `dataValida` recusa `2026-02-30`, `2026-13-01` e `2026-1-01`, e aceita `2028-02-29`;
  - `hojeDaAgenda`: 2026-12-01 23:59 SP → `2026-12-01`; 2026-12-02 00:00 SP → `2026-12-01`; 04:59 → `2026-12-01`; 05:00 → `2026-12-02`;
  - a 1º/01 às 03:00 vira o ano para trás, a 31/12;
  - o resultado é o mesmo com `TZ=UTC` e com `TZ=America/Sao_Paulo` (instantes construídos em UTC);
  - `horizonte`: 2026-12-01 → 2028-12-01 e 2024-02-29 → 2026-02-28;
  - `limitesDeMes`, `diasDoMes` (fevereiro bissexto) e `editavel` nas bordas (ontem, hoje, horizonte e horizonte + 1).
- `test/fakes-agenda.ts`: um store em memória com o mesmo contrato e a mesma unicidade.
- `test/agenda-servico.test.ts` (store falso e relógio fixo):
  - o mês devolve todos os dias com o status derivado e `editavel` correto;
  - o mês fora dos limites dá `mes_fora` com `limites`;
  - `salvarDia` substitui, a lista vazia libera, a hora repetida e a hora inválida são recusadas, e as datas passadas e além do horizonte são recusadas;
  - o lote `indisponivel` e o `disponivel` funcionam;
  - um lote com uma data inválida no meio não grava nada (o store falso não é chamado);
  - a data repetida é recusada;
  - `publica` devolve `nao_encontrado` quando `artistaPorSlug` dá `null`, omite os dias passados e os posteriores ao horizonte, e não tem `editavel`.
- `test/agenda-http.test.ts` (no estilo de `portfolio-http.test.ts`):
  - 401 sem cookie e 403 para contratante e admin, nas três rotas privadas;
  - 400 com as mensagens da tabela; o 400 de `mes_fora` traz `limites` (rota privada e pública), e o de `mes_invalido`, não;
  - 415 e 413;
  - campo extra dá 400;
  - `POST /agenda/lote` não cai em `/agenda/:mes` (protege a ordem de registro);
  - a rota pública dá 404 para slug inexistente ou não exposto e 400 para mês inválido, antes de consultar o artista;
  - a resposta pública não contém `@`, o id do usuário nem `editavel`.
- `test/agenda-pg.test.ts`, que roda **só com `AGENDA_TEST_DATABASE`** (`{ skip: !banco }`, como `prospeccao-pg.test.ts`):
  - `initialize()` seguro em paralelo: com a tabela apagada, várias inicializações simultâneas em dois pools não falham (rodadas repetidas), e repetir é idempotente;
  - o `CHECK` recusa a hora 5 e a 24;
  - a FK em cascata apaga os bloqueios quando o usuário é apagado;
  - `to_char` devolve a data certa com `TZ=UTC` no processo;
  - **20 `substituirDia` simultâneos do mesmo dia** com listas diferentes (`Promise.all`): nenhum erro de PK, e o resultado final é exatamente uma das listas enviadas, nunca a união;
  - um lote e um `substituirDia` simultâneos sobre a mesma data terminam num dos dois estados completos;
  - um lote que falha no meio (forçado) não deixa nada gravado.
- `test/roteador.test.ts`: `/artistas/:slug/agenda/:mes` casa e não colide com `/artistas/:slug`.

**Frontend:**
- `test/rotas-api.test.mjs`:
  - as quatro rotas casam com os métodos e destinos corretos;
  - `/api/agenda/2026-13`, `/api/agenda/26-12`, `/api/agenda/dias/2026-12-1` e `/api/agenda/dias/2026-12-01/x` não casam;
  - `/api/agenda/lote` casa só com POST;
  - a query string não é repassada;
  - `areaRestrita("/agenda")` devolve só `artista`.
- `test/agenda.test.mjs`: `BLOCOS`, `mesAtual` (virada às 05:00), formatação e `mesDentroDosLimites` (atrasado, adiantado, já dentro dos limites e erro sem limites).
- `tests/agenda.spec.ts` (Playwright):
  - o artista abre `/agenda` pelo menu, abre um dia, bloqueia 22:00 e 00:00, salva e vê "Parcial — 2 de 23";
  - seleciona dois dias, marca como indisponível e vê "Indisponível" nos dois;
  - o visitante abre `/artistas/<slug>`, vê a seção Agenda, abre o dia e vê "22:00 às 23:00 — Bloqueado";
  - o admin do `global-setup` não vê o menu Agenda e recebe 404 em `/agenda` (o contratante fica coberto pelo 403 do backend e pelo teste do porteiro);
  - "Salvar" e "Marcar como indisponível", acionados pelo teclado, mantêm o foco durante e depois do envio; "Fechar" devolve o foco ao botão "Horários" do dia;
  - **orçamento de cadastros:** o backend aceita 10 por hora por IP, e a suíte completa já faz 9 fora da agenda. Por isso `agenda.spec.ts` cria um único artista, compartilhado em série, e não pode acrescentar cadastros;
  - com o relógio do navegador 40 dias atrasado, `/agenda` termina num mês válido (o primeiro dos limites), sem erro na tela; navegar pelo teclado com Enter mantém o foco no botão de mês, inclusive ao voltar ao limite;
  - a ordem e o conteúdo de `BLOCOS` coincidem com os rótulos de um dia indisponível devolvido pela API.

## Critérios de aceitação

1. Artistas veem "Agenda" no menu lateral; contratantes e admins não. `/agenda` dá 404 para outros papéis e redireciona para `/entrar` sem sessão.
2. Um mês sem nenhuma gravação mostra todos os dias como "Disponível".
3. Salvar 3 blocos num dia deixa esse dia "Parcial" e, depois de recarregar a página, os mesmos 3 blocos continuam marcados. Salvar o dia com nada marcado deixa o dia "Disponível".
4. Bloquear os 23 blocos ou usar "Marcar como indisponível" deixa o dia "Indisponível". "Marcar como disponível" libera dias inteiros.
5. Um lote com qualquer data inválida, repetida, passada ou além do horizonte responde 400 e não altera nenhuma data.
6. `05:00` é recusado e só existem os 23 blocos, na ordem 06…23, 00…04.
7. Às 02:00 de 02/12 (SP), o dia 01/12 ainda é editável e aparece na página pública. Às 05:00, deixa de ser.
8. Ontem e o dia seguinte ao horizonte não são editáveis (400 na API e controles desabilitados na tela). Meses fora de `limites` dão 400 e os botões de navegação param nos limites.
9. A página pública mostra, de hoje em diante, os dias, os status e os blocos livres e bloqueados, sem motivo nem ids. Com o portfólio não exposto, a conta inativa ou um papel diferente de artista, a API responde 404 e a seção mostra "Agenda indisponível.".
10. Gravações simultâneas do mesmo dia nunca dão erro 500 por PK e terminam com uma das listas enviadas (teste PG).
11. Nenhum arquivo novo do frontend tem CSS, `className` ou `style`.
12. `npm run typecheck` e `npm test` passam no backend, e os testes de `frontend/test` passam no frontend.
13. Com o relógio do aparelho fora do período, `/agenda` e a seção pública abrem num mês válido em vez de ficarem presas num erro.

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| O driver `pg` converte `date` em `Date` e desloca o dia | `to_char` na leitura e `::date` a partir de texto na escrita; teste PG com `TZ=UTC` |
| "Hoje" dependente do TZ do processo ou do navegador | `Intl` com fuso explícito e relógio injetado; os testes rodam com dois TZ |
| Relógio do aparelho errado deixa a tela num mês recusado, sem navegação | O 400 `mes_fora` traz `limites`, e a tela vai ao mês válido mais próximo; teste unitário e E2E com relógio atrasado |
| `new Date("AAAA-MM-DD")` mostra o dia anterior no navegador | `formatarData` com `timeZone: "UTC"`, num lugar só |
| Ordem das rotas no roteador (`/agenda/lote` × `/agenda/:mes`) | Ordem de registro especificada + teste HTTP |
| União em vez de last-write-wins em concorrência | Advisory lock por artista + teste PG com 20 gravações paralelas |
| Agenda de artista oculto vazando | Reuso de `artistaPorSlug` + testes de 404 |
| Hoje mostra ao público blocos que já passaram como "Livre" | Aceito na v1 (D4); a reserva pelo contratante, quando existir, terá regra própria |
| Artista fora do fuso de Brasília: a virada do dia acontece 1 a 2 h antes ou depois no relógio dele | Aceito na v1; os horários não são convertidos (regra 9) |
| Alterações não salvas descartadas ao trocar de dia ou mês | Comportamento documentado na v1 |
| Bloqueios passados acumulando | Volume limitado (cerca de 17 mil linhas por artista por janela de 2 anos); limpeza fica fora da v1 |
| Cópia de `BLOCOS` no frontend divergir da do backend | Teste E2E de comparação |
| A suíte E2E estourar o limite de 10 cadastros por hora | A agenda usa 1 artista em série e o admin do `global-setup`; o orçamento fica documentado no topo do `agenda.spec.ts`; o backend é reiniciado antes da suíte |

## Pendências e fora de escopo

- **Pendência (Biel):** a posição e o visual da seção Agenda dentro de `ArtistProfile` e o visual da página `/agenda` (por exemplo, grade semanal no lugar da tabela por dia). A v1 coloca `<AgendaPublica>` depois de `<ArtistProfile>` em `app/artistas/[slug]/page.tsx`.
- **Pendência (vault):** a nota "PrimeShow - Funcionalidades e Regras de Negócio" diz que o painel é HTML básico com links. O código atual (`components/painel-shell.tsx`) tem um shell estilizado com menu lateral. É preciso atualizar a nota e registrar a agenda depois da implementação.
- **Fora da v1:** regras recorrentes, reserva ou contratação ocupando blocos, janela configurável por artista, motivo ou nota no bloqueio, ETag e controle de versão, limpeza de bloqueios passados, aviso de alterações não salvas e conversão de fuso.

## Infraestrutura

Nenhuma mudança em `compose.yaml`, `infra/` ou Dockerfiles. A tabela nasce no `initialize()` do store da agenda, no próximo início do backend, com o usuário `primeshow_app`, dono do schema.
