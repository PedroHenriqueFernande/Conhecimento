---
projeto: "[[PrimeShow]]"
funcionalidade: Chat contratante ↔ artista
etapa: Plan
estado: implementado e validado
spec: "[[PrimeShow - Chat - Spec]]"
criado: 2026-12-02
---

# Chat contratante ↔ artista — Plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use `superpowers:subagent-driven-development` (recomendado) ou `superpowers:executing-plans`, tarefa por tarefa. Os passos usam checkbox (`- [ ]`). **Nenhum passo de commit:** o Pedro faz os commits manualmente.

**Objetivo:** Backend e infraestrutura do chat 1:1 em tempo real entre contratante e artista (Socket.IO, só `websocket`), com histórico persistido, leitura, presença, digitando e anexos. O túnel no porteiro faz parte. Sem telas.

**Arquitetura:** Novo módulo `backend/src/chat/` no padrão `tipos → store → servico → rotas`, mais `socket.ts` e `presenca.ts`. O Socket.IO se acopla ao servidor `node:https` existente pelo `path` `/chat/socket.io`. O PostgreSQL é a fonte de verdade: `seq` por conversa e resync via HTTP. O frontend ganha um túnel de `upgrade` em `/api/chat/socket.io` e as rotas HTTP do chat no `rotas-api.mjs`.

**Stack:** Node ≥ 22.9, TypeScript (ESM, NodeNext), `socket.io` 4.8.x (engine.io 6.6.x, `ws` ≥ 8.23), Zod 4, `pg`, `sharp` (já existe), `node:test`.

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\PrimeShow - Chat - Spec.md` (aprovada em 02/12/2026). As referências "Spec §x" apontam para ela.

---

## Regras para quem implementa

1. **Trabalho alheio sem commit:** contratação, Mercado Pago, repasse, endereço e agenda estão em andamento na mesma árvore (`git status`).
   - **Não altere** `backend/src/contratacao/`, `mercadopago/`, `repasse/`, `endereco/`, `agenda/`, `perfil/`, `portfolio/servico.ts`, `portfolio/tipos.ts`, `backend/src/config.ts` nem os testes desses módulos.
   - `backend/src/server.ts` também tem mudanças sem commit. **Releia o arquivo imediatamente antes de editar** e acrescente só as linhas do chat indicadas na Tarefa 24, sem reformatar nem mover as linhas existentes.
2. **Sem commits, sem `git add`, sem `git stash`, sem formatadores em massa.**
3. **Testes PostgreSQL:** só com `CHAT_TEST_DATABASE` apontando para um banco dedicado de teste (por exemplo `primeshow_prospeccao_test`). O nome precisa casar com `^primeshow_[a-z0-9_]*test[a-z0-9_]*$`. Nunca rodar contra o banco de uso.
4. **Mensagens ao usuário em português.** Logs sem texto de mensagem, nome de arquivo nem token.
5. **Comandos:**
   - Backend: `cd backend; npm run typecheck; npm test; npm run build`.
   - Frontend: `cd frontend; npm run typecheck; npm test`.
   - A suíte inteira do backend inclui os testes da contratação em andamento. Se algum deles falhar sem relação com o chat, registre na entrega e não corrija.

## Decisões tomadas neste Plan (complementam a Spec)

- **PD1 — `PUBLIC_ORIGIN` lido em `backend/src/chat/config.ts`**, e não em `backend/src/config.ts` (Spec §4.4). `config.ts` tem mudanças sem commit da contratação; separar mantém o chat com commit isolado. A responsabilidade é a mesma.
- **PD2 — A montagem do chat fica em `backend/src/chat/montar.ts`.** O `server.ts`, editado em paralelo por outra frente, recebe só cerca de 8 linhas.
- **PD3 — A ordem da lista de conversas usa `COALESCE(ultima_mensagem_em, criada_em) DESC, id DESC`**, em vez de `NULLS LAST`. Conversa recém-criada aparece no topo e o cursor fica de 2 campos sem nulos. Não muda o contrato (§6.3).
- **PD4 — Backpressure (P1):** decidida na Tarefa 1 por critério objetivo. O padrão do plano é a varredura periódica de `socket.conn.writeBuffer.length` (Tarefa 22). Se a Tarefa 1 reprovar, a Tarefa 22 aplica a alternativa B.
- **PD5 — Limite de pacotes por socket e de inválidos por socket:** janela fixa em memória dentro do próprio socket (`socket.data`), porque morre junto com ele. Os limites por usuário e por IP usam `criarLimitador`.
- **PD6 — Testes com Socket.IO usam `node:http`** (como `auth-http.test.ts`), com sessões reais criadas por `auth.registrar` em store falso, e o `socket.io-client` como cliente.

## Mapa de arquivos

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/chat/config.ts` | Ler e normalizar `PUBLIC_ORIGIN`. |
| `backend/src/chat/texto.ts` | Normalizar e limitar o texto da mensagem. |
| `backend/src/chat/anexos.ts` | Formatos do chat, checagem dos bytes e higienização do nome. |
| `backend/src/chat/protocolo.ts` | Schemas Zod dos eventos, tipos dos eventos e códigos de erro. |
| `backend/src/chat/tipos.ts` | Tipos do domínio e contratos `ChatStore`/`ChatServico`. |
| `backend/src/chat/store.ts` | Schema e SQL. |
| `backend/src/chat/servico.ts` | Regras do chat. |
| `backend/src/chat/presenca.ts` | Registro de sockets por usuário, limite de abas e transições de presença. |
| `backend/src/chat/socket.ts` | Configuração do Socket.IO, handshake, handlers, limites e revalidação de sessão. |
| `backend/src/chat/rotas.ts` | Rotas HTTP do chat. |
| `backend/src/chat/montar.ts` | Montar store, serviço, armazenamento, rotas e socket a partir do pool e do servidor. |
| `backend/test/fakes-chat.ts` | Store falso do chat com o mesmo contrato do SQL. |
| `backend/test/chat-texto.test.ts`, `chat-anexos.test.ts`, `chat-protocolo.test.ts`, `chat-servico.test.ts`, `chat-presenca.test.ts`, `chat-socket.test.ts`, `chat-http.test.ts`, `chat-pg.test.ts`, `fakes-chat.test.ts` | Testes. |
| `frontend/tunel-chat.mjs` | Túnel de `upgrade` do chat até o backend. |
| `frontend/test/tunel-chat.test.mjs` | Testes do túnel. |

**Modificar**

| Arquivo | Mudança |
|---|---|
| `backend/src/auth/tipos.ts`, `auth/servico.ts` | `validarSessao(token, opcoes?)` com `tocar`. |
| `backend/src/auth/rotas.ts` | `export` em `ipDoCliente`. |
| `backend/src/portfolio/rotas.ts` | `servirArquivo` com parâmetro de disposição. |
| `backend/src/server.ts` | Linhas do chat (Tarefa 24). |
| `backend/src/admin-cli.ts` | Comando `abrir-conversa`. |
| `backend/package.json` (+ lockfile) | `socket.io`, `socket.io-client` (dev). |
| `backend/.env.example` | `PUBLIC_ORIGIN`. |
| `frontend/rotas-api.mjs`, `frontend/test/rotas-api.test.mjs` | Rotas e query do chat. |
| `frontend/server.mjs` | Roteamento do `upgrade` e `stop()`. |
| `compose.yaml` | `PUBLIC_ORIGIN` no `backend`. |

## Etapas

| Etapa | Tarefas | O Revisor verifica |
|---|---|---|
| **E0 — Confirmações no Node 22** | 1 | Evidência dos protótipos na imagem `node:22-alpine`; decisão de P1 registrada com o critério. |
| **E1 — Base: auth, config, arquivo** | 2–5 | `validarSessao` mantém o comportamento padrão (toca); predicado único; `servirArquivo` sem regressão no portfólio. |
| **E2 — Regras puras** | 6–8 | Limites exatos (4000 pontos de código, 10 MB, nome); schemas estritos; sem `any`/`as` sem justificativa. |
| **E3 — Schema e store** | 9–11 | SQL igual à Spec §6.1; transação de envio com lock e deduplicação; testes de concorrência em banco real. |
| **E4 — Serviço** | 12–16 | Uma regra, um lugar; fake com a mesma semântica do SQL (teste de paridade); autorização por recurso. |
| **E5 — Tempo real** | 17–22 | Handshake (Origin, versão, papel, IP, teto); limites; revalidação sem tocar; abas; presença só para contrapartes; P1; recursos liberados no `disconnect`. |
| **E6 — HTTP, montagem, CLI** | 23–25 | 404 para não participante; PDF como `attachment`; `server.ts` só com as linhas do chat; shutdown fecha os sockets; CLI idempotente. |
| **E7 — Porteiro** | 26–28 | Túnel filtra cabeçalhos; Origin e cookie; `destruirTuneis`; prospecção inalterada. |
| **E8 — Infra e aceitação integrada** | 29–30 | `ws` ≥ 8.23; compose; critérios 1–12 da Spec §9 com evidência. |

---

## E0 — Confirmações no Node 22

### Tarefa 1: Confirmar upgrade, shutdown, Socket.IO e backpressure em `node:22-alpine`

**Arquivos** (só no scratchpad, fora do repositório):
- Usar: `C:\Users\pedro\AppData\Local\Temp\claude\a1671afecf566188\7ea2a836-0a1b-4590-a102-7aa573f203da\scratchpad\upgrade-proto\proto.mjs`
- Usar: `...\scratchpad\sio-proto\proto.mjs` e `...\scratchpad\sio-deps\` (socket.io 4.8.4 já instalado)
- Criar: `...\scratchpad\sio-proto\backpressure.mjs`

- [ ] **Passo 1: Rodar os dois protótipos existentes no Node 22**

```bash
S="C:/Users/pedro/AppData/Local/Temp/claude/a1671afecf566188/7ea2a836-0a1b-4590-a102-7aa573f203da/scratchpad"
docker run --rm -v "$S:/w" node:22-alpine node /w/upgrade-proto/proto.mjs
docker run --rm -v "$S:/w" node:22-alpine node /w/sio-proto/proto.mjs /w/sio-deps
```
Esperado (as duas saídas, com `node v22.x`):
```
tunel ocioso 3s com requestTimeout=1s fechou? false
server.close() concluiu com socket upgraded aberto? false
apos destruir o socket, close concluiu? true
rota comum: 200 handler-proprio:/catalogo
polling desabilitado: 400 {"code":0,"message":"Transport unknown"}
origin errada: erro: websocket error
sem cookie: erro: nao_autorizado
ok: conectou
ack: {"ok":true,"eco":{"id":"x"}}
cliente desconectado por: transport close
no io.close, cliente recebeu: transport close
io.close concluiu com cliente conectado? true
```
Se alguma linha divergir, **pare** e devolva a divergência ao Arquiteto (lacuna de planejamento).

- [ ] **Passo 2: Escrever o protótipo de backpressure**

```js
// scratchpad/sio-proto/backpressure.mjs — uso: node backpressure.mjs <pasta sio-deps>
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(process.argv[2] + '/');
const { Server } = require('socket.io');
const { io: cliente } = require('socket.io-client');
const server = http.createServer();
const io = new Server(server, { path: '/chat/socket.io', transports: ['websocket'], serveClient: false });
let alvo;
io.on('connection', s => { alvo = s; });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const c = cliente('http://127.0.0.1:' + server.address().port, { path: '/chat/socket.io', transports: ['websocket'], reconnection: false });
await new Promise(r => c.on('connect', r));
await new Promise(r => setTimeout(r, 100));
c.io.engine.transport.ws._socket.pause(); // cliente para de ler (só no protótipo)
const memAntes = process.memoryUsage().rss;
const bloco = 'x'.repeat(16 * 1024);
for (let i = 0; i < 20000; i++) { alvo.emit('mensagem', { i, bloco }); if (i % 1000 === 0) await new Promise(r => setImmediate(r)); }
await new Promise(r => setTimeout(r, 500));
console.log('typeof writeBuffer:', Array.isArray(alvo.conn.writeBuffer) ? 'array' : typeof alvo.conn.writeBuffer);
console.log('writeBuffer.length:', alvo.conn.writeBuffer?.length);
console.log('rss MB (delta):', Math.round((process.memoryUsage().rss - memAntes) / 1048576));
alvo.disconnect(true); io.close(); process.exit(0);
```

- [ ] **Passo 3: Rodar no Node 22 e nos tipos**

```bash
docker run --rm -v "$S:/w" node:22-alpine node /w/sio-proto/backpressure.mjs /w/sio-deps
grep -n "writeBuffer" "$S/sio-deps/node_modules/engine.io/build/socket.d.ts"
```
Esperado: `typeof writeBuffer: array`, `writeBuffer.length` maior que 1000, e uma linha `writeBuffer: Packet[];` **pública** no `.d.ts` (sem `private`/`protected`).

- [ ] **Passo 4: Decidir P1 pelo critério e registrar**

Critério: **A (padrão)** vale se as três condições do Passo 3 forem verdadeiras. Nesse caso, a Tarefa 22 implementa a varredura com limite de 1000 pacotes. Senão, vale a **alternativa B**: a Tarefa 22 não implementa varredura, e os eventos efêmeros ficam `volatile` (já previsto). Na entrega da etapa, registre a decisão e as saídas dos Passos 1 e 3. O registro na Spec (P1 resolvida) é feito pela sessão principal.

---

## E1 — Base: auth, config, arquivo

### Tarefa 2: `validarSessao` com opção `tocar`

**Arquivos:**
- Modificar: `backend/src/auth/tipos.ts` (interface `AuthHttp`)
- Modificar: `backend/src/auth/servico.ts` (`validarSessao`)
- Teste: `backend/test/auth-sessao-tocar.test.ts` (novo)

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/auth-sessao-tocar.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarAuthServico } from '../src/auth/servico.js';
import { criarSenhas } from '../src/auth/senhas.js';
import { criarStoreFalso } from './fakes.js';

const MIN = 60_000;
async function preparar() {
  let agora = new Date('2026-12-02T12:00:00Z').getTime();
  const store = criarStoreFalso();
  let toques = 0;
  const tocar = store.tocarSessao.bind(store);
  store.tocarSessao = async (hash, quando) => { toques++; await tocar(hash, quando); };
  const auth = criarAuthServico({ store, senhas: criarSenhas(Buffer.alloc(32, 7), { memoryCost: 1024, timeCost: 1, parallelism: 1 }), relogio: () => new Date(agora) });
  const r = await auth.registrar({ nome: 'Ana Artista', email: 'ana@teste.example', senha: 'senha-forte-123', tipo: 'artista' }, { ip: '127.0.0.1', userAgent: 't' });
  assert.ok(r.ok);
  return { auth, token: r.token, avancar: (ms: number) => { agora += ms; }, toques: () => toques };
}

test('validarSessao com tocar:false não grava uso e deixa a sessão ociosa expirar', async () => {
  const t = await preparar();
  t.avancar(30 * MIN);
  assert.ok(await t.auth.validarSessao(t.token, { tocar: false }));
  assert.equal(t.toques(), 0);
  t.avancar(31 * MIN); // 61 min sem uso gravado
  assert.equal(await t.auth.validarSessao(t.token, { tocar: false }), null);
});

test('validarSessao sem opção continua tocando (comportamento atual)', async () => {
  const t = await preparar();
  t.avancar(6 * MIN);
  assert.ok(await t.auth.validarSessao(t.token));
  assert.equal(t.toques(), 1);
  t.avancar(58 * MIN); // 64 min do login, 58 do último toque
  assert.ok(await t.auth.validarSessao(t.token));
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/auth-sessao-tocar.test.ts`
Esperado: FAIL no 1º teste (`toques` = 1, porque hoje sempre toca) e erro de tipo no argumento extra só no `typecheck`.

- [ ] **Passo 3: Implementar**

Em `backend/src/auth/tipos.ts`, na interface `AuthHttp`, substituir a linha de `validarSessao`:
```ts
  /** `tocar: false` confere sem registrar uso (revalidação de conexões longas). Padrão: tocar. */
  validarSessao(token: string, opcoes?: { tocar?: boolean }): Promise<UsuarioPublico | null>;
```
Em `backend/src/auth/servico.ts`, no método `validarSessao`, trocar a assinatura e a linha do toque:
```ts
    async validarSessao(token, opcoes = {}) {
      // ... corpo atual inalterado até a checagem de expiração ...
      if ((opcoes.tocar ?? true) && parado > TOQUE_MS) await store.tocarSessao(tokenHash, new Date(agora));
      return sessao.usuario;
    },
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/auth-sessao-tocar.test.ts; npm run typecheck`
Esperado: 2 testes PASS; typecheck sem erros. Os decoradores de `AuthHttp` nos testes existentes continuam compilando, porque o parâmetro é opcional.

### Tarefa 3: Exportar `ipDoCliente`

**Arquivos:**
- Modificar: `backend/src/auth/rotas.ts:60`
- Teste: `backend/test/auth-ip-cliente.test.ts` (novo)

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/auth-ip-cliente.test.ts
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import test from 'node:test';
import { ipDoCliente } from '../src/auth/rotas.js';

const SEGREDO = 'segredo-compartilhado-de-teste-0123456789';
const req = (headers: Record<string, string>, remoto = '10.0.0.9') => ({ headers, socket: { remoteAddress: remoto } }) as unknown as IncomingMessage;

test('ipDoCliente só confia no X-Forwarded-For com o segredo do proxy', () => {
  assert.equal(ipDoCliente(req({ 'x-forwarded-for': '200.1.2.3', 'x-proxy-secret': SEGREDO }), SEGREDO), '200.1.2.3');
  assert.equal(ipDoCliente(req({ 'x-forwarded-for': '200.1.2.3', 'x-proxy-secret': 'errado' }), SEGREDO), '10.0.0.9');
  assert.equal(ipDoCliente(req({ 'x-forwarded-for': '200.1.2.3' }), undefined), '10.0.0.9');
});
```
(O `as unknown as IncomingMessage` é só no teste, para montar um request mínimo.)

- [ ] **Passo 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/auth-ip-cliente.test.ts`
Esperado: FAIL (`ipDoCliente` não é exportado).

- [ ] **Passo 3: Implementar**

Em `backend/src/auth/rotas.ts:60`, acrescentar só `export`:
```ts
export function ipDoCliente(request: IncomingMessage, segredoProxy: string | undefined) {
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/auth-ip-cliente.test.ts`
Esperado: PASS.

### Tarefa 4: `chat/config.ts` — `PUBLIC_ORIGIN`

**Arquivos:**
- Criar: `backend/src/chat/config.ts`
- Teste: `backend/test/chat-config.test.ts`

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/chat-config.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { lerOrigemPublica } from '../src/chat/config.js';

test('PUBLIC_ORIGIN: ausente é null; válida é normalizada; o resto é recusado', () => {
  assert.equal(lerOrigemPublica(undefined), null);
  assert.equal(lerOrigemPublica('  '), null);
  assert.equal(lerOrigemPublica('https://localhost:3000'), 'https://localhost:3000');
  assert.equal(lerOrigemPublica('https://LOCALHOST:443/'), 'https://localhost');
  for (const ruim of ['http://localhost:3000', 'https://u:s@localhost', 'https://localhost/app', 'https://localhost?x=1', 'nao-e-url']) {
    assert.throws(() => lerOrigemPublica(ruim), /PUBLIC_ORIGIN/);
  }
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/chat-config.test.ts`
Esperado: FAIL (módulo inexistente).

- [ ] **Passo 3: Implementar**

```ts
// backend/src/chat/config.ts
/**
 * Origem pública do site (a mesma do frontend). O chat em tempo real só aceita handshakes com
 * `Origin` igual a ela (proteção contra CSWSH). Ausente => null: o tempo real não sobe.
 */
export function lerOrigemPublica(valor: string | undefined = process.env.PUBLIC_ORIGIN): string | null {
  const bruto = valor?.trim();
  if (!bruto) return null;
  let url: URL;
  try { url = new URL(bruto); } catch { throw new Error('PUBLIC_ORIGIN inválida: use https://host[:porta].'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUBLIC_ORIGIN deve ser só a origem HTTPS (https://host[:porta]).');
  }
  return url.origin;
}
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `cd backend; node --import tsx --test test/chat-config.test.ts`
Esperado: PASS.

### Tarefa 5: `servirArquivo` com disposição `attachment`

**Arquivos:**
- Modificar: `backend/src/portfolio/rotas.ts:178-186`
- Teste: `backend/test/servir-arquivo.test.ts` (novo)

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/servir-arquivo.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { criarArmazenamentoLocal } from '../src/portfolio/armazenamento.js';
import { cabecalhoDisposicao, servirArquivo } from '../src/portfolio/rotas.js';

test('cabecalhoDisposicao codifica o nome (RFC 5987) e tem fallback ASCII seguro', () => {
  assert.equal(cabecalhoDisposicao({ tipo: 'inline' }), 'inline');
  assert.equal(
    cabecalhoDisposicao({ tipo: 'attachment', nome: 'Contrato "final" ção.pdf' }),
    `attachment; filename="Contrato _final_ __o.pdf"; filename*=UTF-8''Contrato%20%22final%22%20%C3%A7%C3%A3o.pdf`,
  );
});

test('servirArquivo: inline por padrão (portfólio) e attachment quando pedido', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'servir-'));
  try {
    const arm = criarArmazenamentoLocal(pasta);
    const chave = '11111111-1111-4111-8111-111111111111';
    await arm.gravar(chave, Readable.from([Buffer.from('%PDF-1.7 x')]), 100);
    const midia = { mime: 'application/pdf', chave, tamanho: 10 };
    let modo: 'padrao' | 'anexo' = 'padrao';
    const server = createServer((req, res) => {
      void (modo === 'padrao' ? servirArquivo(req, res, midia, arm) : servirArquivo(req, res, midia, arm, { tipo: 'attachment', nome: 'a.pdf' }));
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    assert.equal((await fetch(url)).headers.get('content-disposition'), 'inline');
    modo = 'anexo';
    const r = await fetch(url);
    assert.equal(r.headers.get('content-disposition'), `attachment; filename="a.pdf"; filename*=UTF-8''a.pdf`);
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    assert.equal(await r.text(), '%PDF-1.7 x');
    server.close();
  } finally { await rm(pasta, { recursive: true, force: true }); }
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `cd backend; node --import tsx --test test/servir-arquivo.test.ts`
Esperado: FAIL (`cabecalhoDisposicao` não exportado).

- [ ] **Passo 3: Implementar** em `backend/src/portfolio/rotas.ts`. Substituir a assinatura de `servirArquivo` e a linha `'Content-Disposition': 'inline'`:

```ts
export type Disposicao = { tipo: 'inline' } | { tipo: 'attachment'; nome: string };

/** `attachment` com nome em RFC 5987 e fallback ASCII sem aspas, barras ou controles. */
export function cabecalhoDisposicao(disposicao: Disposicao): string {
  if (disposicao.tipo === 'inline') return 'inline';
  const ascii = disposicao.nome.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const codificado = encodeURIComponent(disposicao.nome).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${codificado}`;
}

/** Entrega o arquivo com cabeçalhos que impedem o navegador de tratá-lo como página ou script. */
export async function servirArquivo(request: IncomingMessage, response: ServerResponse, midia: Pick<Midia, 'mime' | 'chave' | 'tamanho'>, armazenamento: Armazenamento, disposicao: Disposicao = { tipo: 'inline' }) {
  const base = {
    'Content-Type': midia.mime,
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': cabecalhoDisposicao(disposicao),
    // ... demais cabeçalhos inalterados
```
Troque também o tipo do parâmetro `midia` de `Pick<Midia, 'mime' | 'chave' | 'tamanho'>` para `{ mime: string; chave: string; tamanho: number }`. `Midia['mime']` só aceita os formatos do portfólio, e o chat serve `application/pdf`. A mudança é compatível com as chamadas atuais. Se `Midia` deixar de ser usado no arquivo, remova o import.

- [ ] **Passo 4: Rodar e ver passar (com a regressão do portfólio)**

Run: `cd backend; node --import tsx --test test/servir-arquivo.test.ts test/portfolio-http.test.ts; npm run typecheck`
Esperado: tudo PASS. O portfólio continua `inline`.

**Fim da E1 — verificação da etapa:** `cd backend; npm run typecheck; npm test`.

---

## E2 — Regras puras

### Tarefa 6: `chat/texto.ts`

**Arquivos:** Criar `backend/src/chat/texto.ts`. Teste `backend/test/chat-texto.test.ts`.

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/chat-texto.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { LIMITE_TEXTO, normalizarTexto } from '../src/chat/texto.js';

test('normaliza quebras e controles, e mantém o texto', () => {
  assert.deepEqual(normalizarTexto('  Oi\r\nTudo\rbem?\u0007\n\n\n\nFim  '), { ok: true, texto: 'Oi\nTudo\nbem?\n\nFim' });
  assert.deepEqual(normalizarTexto('a\u0000b\tc'), { ok: true, texto: 'abc' });
});

test('vazio e limite de 4000 pontos de código (emoji conta 1)', () => {
  assert.deepEqual(normalizarTexto(' \n\u0001 '), { ok: false, erro: 'texto_vazio' });
  assert.equal(LIMITE_TEXTO, 4000);
  assert.equal(normalizarTexto('😀'.repeat(4000)).ok, true);
  assert.deepEqual(normalizarTexto('😀'.repeat(4001)), { ok: false, erro: 'texto_longo' });
  assert.deepEqual(normalizarTexto('a'.repeat(4001)), { ok: false, erro: 'texto_longo' });
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-texto.test.ts`. Esperado: FAIL (módulo inexistente).

- [ ] **Passo 3: Implementar**

```ts
// backend/src/chat/texto.ts
export const LIMITE_TEXTO = 4000;

// Mesma limpeza da bio (perfil/bio.ts): controles fora, menos a quebra de linha. Não importamos de lá porque
// a bio embute o próprio limite (500) e perfil/ está com mudanças de outra frente sem commit (ver PD7).
const CONTROLE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;

export type ResultadoTexto = { ok: true; texto: string } | { ok: false; erro: 'texto_vazio' | 'texto_longo' };

/** Texto pronto para gravar. O limite é em pontos de código, a mesma métrica do char_length do PostgreSQL. */
export function normalizarTexto(bruto: string): ResultadoTexto {
  const limpo = bruto.replace(/\r\n?/g, '\n').replace(CONTROLE, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!limpo) return { ok: false, erro: 'texto_vazio' };
  if ([...limpo].length > LIMITE_TEXTO) return { ok: false, erro: 'texto_longo' };
  return { ok: true, texto: limpo };
}
```

- [ ] **Passo 4:** Run o mesmo comando. Esperado: PASS.

### Tarefa 7: `chat/anexos.ts`

**Arquivos:** Criar `backend/src/chat/anexos.ts`. Teste `backend/test/chat-anexos.test.ts`.

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/chat-anexos.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { bytesConferem, higienizarNome, LIMITE_ANEXO_BYTES, MIMES_ANEXO } from '../src/chat/anexos.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

test('formatos e limite', () => {
  assert.deepEqual([...MIMES_ANEXO], ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
  assert.equal(LIMITE_ANEXO_BYTES, 10 * 1024 * 1024);
});

test('bytes: PDF por %PDF-, imagens pela regra do portfólio, mime trocado recusado', () => {
  assert.equal(bytesConferem('application/pdf', Buffer.from('%PDF-1.7\n')), true);
  assert.equal(bytesConferem('application/pdf', Buffer.from('<html>')), false);
  assert.equal(bytesConferem('image/png', PNG), true);
  assert.equal(bytesConferem('image/jpeg', PNG), false);
  assert.equal(bytesConferem('application/pdf', PNG), false);
});

test('nome: sem controles, separadores ou pontos iniciais; extensão do mime real; até 100', () => {
  assert.equal(higienizarNome('Rider técnico.PDF', 'application/pdf'), 'Rider técnico.pdf');
  assert.equal(higienizarNome('../../etc/passwd', 'application/pdf'), 'etcpasswd.pdf');
  assert.equal(higienizarNome('foto\u0000:*?.exe', 'image/png'), 'foto.png');
  assert.equal(higienizarNome('   ', 'image/jpeg'), 'anexo.jpg');
  const longo = higienizarNome('a'.repeat(300) + '.pdf', 'application/pdf');
  assert.equal([...longo].length, 100);
  assert.ok(longo.endsWith('.pdf'));
  assert.equal(higienizarNome('Cafe\u0301.webp', 'image/webp'), 'Café.webp'); // NFC
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-anexos.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: Implementar**

```ts
// backend/src/chat/anexos.ts
import { conteudoConfere } from '../portfolio/formatos.js';

export const LIMITE_ANEXO_BYTES = 10 * 1024 * 1024;
export const MIMES_ANEXO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export type MimeAnexo = (typeof MIMES_ANEXO)[number];
export type MimeImagemAnexo = Exclude<MimeAnexo, 'application/pdf'>;
const EXTENSAO: Record<MimeAnexo, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const MAX_NOME = 100;

export const ehImagem = (mime: MimeAnexo): mime is MimeImagemAnexo => mime !== 'application/pdf';

/** O tipo vem dos bytes: imagens pela mesma regra do portfólio; PDF pelo cabeçalho "%PDF-". */
export function bytesConferem(mime: MimeAnexo, inicio: Buffer): boolean {
  if (mime === 'application/pdf') return inicio.subarray(0, 5).toString('latin1') === '%PDF-';
  return conteudoConfere(mime, inicio);
}

/** Nome só para exibição: NFC, sem controles nem separadores, sem a extensão enviada; a extensão é a do mime real. */
export function higienizarNome(nome: string, mime: MimeAnexo): string {
  const extensao = EXTENSAO[mime];
  let base = nome.normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[/\\:*?"<>|]/g, '')
    .trim()
    .replace(/^\.+/, '')
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .trim();
  if (!base) base = 'anexo';
  const pontos = [...base];
  const maximo = MAX_NOME - extensao.length - 1;
  if (pontos.length > maximo) base = pontos.slice(0, maximo).join('').trimEnd();
  return `${base}.${extensao}`;
}
```

- [ ] **Passo 4:** Run o mesmo comando. Esperado: PASS.

### Tarefa 8: `chat/tipos.ts` (tipos do domínio) e `chat/protocolo.ts`

**Arquivos:**
- Criar: `backend/src/chat/tipos.ts` (parte 1: tipos do domínio; os contratos de store e serviço entram na Tarefa 9)
- Criar: `backend/src/chat/protocolo.ts`
- Teste: `backend/test/chat-protocolo.test.ts`

- [ ] **Passo 1: Criar os tipos do domínio**

```ts
// backend/src/chat/tipos.ts
import type { MimeAnexo } from './anexos.js';

export type PapelChat = 'artista' | 'contratante';
export type OrigemConversa = 'admin' | 'contratacao';

export interface AnexoResumo { id: string; mime: MimeAnexo; tamanho: number; nome: string }

/** Mensagem como sai no push, no ack e no histórico (Spec §6.2). */
export interface Mensagem {
  id: string; conversaId: string; seq: number; autorId: string;
  tipo: 'texto' | 'anexo'; texto: string | null; anexo: AnexoResumo | null;
  criadaEm: string;
}

/** Visão de uma conversa a partir de um participante. */
export interface Participacao { conversaId: string; papel: PapelChat; contraparteId: string; contraparteAtiva: boolean }

export interface ConversaResumo {
  id: string;
  contraparte: { id: string; nome: string; ativo: boolean; papel: PapelChat };
  ultimaSeq: number; ultimaMensagemEm: string | null;
  minhaEntregueAte: number; minhaLidaAte: number;
  contraparteEntregueAte: number; contraparteLidaAte: number;
  naoLidas: number;
}
```

- [ ] **Passo 2: Teste do protocolo que falha**

```ts
// backend/test/chat-protocolo.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { EVENTOS_COM_ACK, HandshakeSchema, validarEvento } from '../src/chat/protocolo.js';

const c = randomUUID(), conv = randomUUID(), a = randomUUID();

test('handshake exige versao 1 e nada mais', () => {
  assert.equal(HandshakeSchema.safeParse({ versao: 1 }).success, true);
  for (const ruim of [{}, { versao: 2 }, { versao: '1' }, { versao: 1, extra: true }, null]) assert.equal(HandshakeSchema.safeParse(ruim).success, false);
});

test('enviar: texto OU anexo, estrito', () => {
  assert.equal(validarEvento('enviar', { clienteId: c, conversaId: conv, texto: 'oi' }).ok, true);
  assert.equal(validarEvento('enviar', { clienteId: c, conversaId: conv, anexoId: a }).ok, true);
  for (const ruim of [
    { clienteId: c, conversaId: conv, texto: 'oi', anexoId: a },
    { clienteId: c, conversaId: conv },
    { clienteId: 'x', conversaId: conv, texto: 'oi' },
    { clienteId: c, conversaId: conv, texto: 'oi', extra: 1 },
    { clienteId: c, conversaId: conv, texto: Buffer.from('oi') },
  ]) assert.equal(validarEvento('enviar', ruim).ok, false);
});

test('ponteiros, digitando e eventos desconhecidos', () => {
  assert.equal(validarEvento('lida', { conversaId: conv, ateSeq: 0 }).ok, true);
  assert.equal(validarEvento('recebida', { conversaId: conv, ateSeq: -1 }).ok, false);
  assert.equal(validarEvento('lida', { conversaId: conv, ateSeq: 1.5 }).ok, false);
  assert.equal(validarEvento('digitando', { conversaId: conv }).ok, true);
  assert.equal(validarEvento('apagar', { conversaId: conv }).ok, false);
  assert.deepEqual([...EVENTOS_COM_ACK].sort(), ['enviar', 'lida', 'recebida']);
});
```

- [ ] **Passo 3:** Run `cd backend; node --import tsx --test test/chat-protocolo.test.ts`. Esperado: FAIL.

- [ ] **Passo 4: Implementar o protocolo**

```ts
// backend/src/chat/protocolo.ts
import { z } from 'zod';
import type { Mensagem } from './tipos.js';

/** Versão do contrato de eventos (Spec §6.2). Mudança incompatível => 2, com convivência. */
export const VERSAO_PROTOCOLO = 1;
const Uuid = z.uuid();

export const HandshakeSchema = z.strictObject({ versao: z.literal(VERSAO_PROTOCOLO) });
// Teto bruto antes da normalização; o limite real (4000 pontos de código) é do texto.ts.
export const EnviarSchema = z.union([
  z.strictObject({ clienteId: Uuid, conversaId: Uuid, texto: z.string().max(20_000) }),
  z.strictObject({ clienteId: Uuid, conversaId: Uuid, anexoId: Uuid }),
]);
export const PonteiroSchema = z.strictObject({ conversaId: Uuid, ateSeq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) });
export const DigitandoSchema = z.strictObject({ conversaId: Uuid });

const ESQUEMAS = { enviar: EnviarSchema, recebida: PonteiroSchema, lida: PonteiroSchema, digitando: DigitandoSchema } as const;
export type NomeEvento = keyof typeof ESQUEMAS;
export const EVENTOS_COM_ACK: ReadonlySet<NomeEvento> = new Set<NomeEvento>(['enviar', 'recebida', 'lida']);

export type DadosEnviar = z.infer<typeof EnviarSchema>;
export type DadosPonteiro = z.infer<typeof PonteiroSchema>;
export type DadosDigitando = z.infer<typeof DigitandoSchema>;

export const CODIGOS_ERRO = ['invalido', 'conversa_inexistente', 'contraparte_inativa', 'texto_vazio', 'texto_longo', 'anexo_invalido', 'limite', 'interno'] as const;
export type CodigoErro = (typeof CODIGOS_ERRO)[number];
export type MotivoEncerramento = 'sessao_expirada' | 'outra_aba' | 'abuso' | 'lento';

export type AckEnviar = { ok: true; mensagem: Mensagem; duplicada: boolean } | { ok: false; erro: CodigoErro; tenteEmSeg?: number };
export type AckSimples = { ok: true } | { ok: false; erro: CodigoErro };

export interface EventosDoCliente {
  enviar: (dados: DadosEnviar, ack: (r: AckEnviar) => void) => void;
  recebida: (dados: DadosPonteiro, ack: (r: AckSimples) => void) => void;
  lida: (dados: DadosPonteiro, ack: (r: AckSimples) => void) => void;
  digitando: (dados: DadosDigitando) => void;
}
export interface EventosDoServidor {
  mensagem: (m: Mensagem) => void;
  leitura: (d: { conversaId: string; usuarioId: string; entregueAteSeq: number; lidaAteSeq: number }) => void;
  digitando: (d: { conversaId: string; usuarioId: string }) => void;
  presenca: (d: { usuarioId: string; online: boolean }) => void;
  presenca_inicial: (d: { online: string[] }) => void;
  encerrado: (d: { motivo: MotivoEncerramento }) => void;
}

export type EventoValido =
  | { ok: true; nome: 'enviar'; dados: DadosEnviar }
  | { ok: true; nome: 'recebida' | 'lida'; dados: DadosPonteiro }
  | { ok: true; nome: 'digitando'; dados: DadosDigitando }
  | { ok: false };

/** Valida nome + payload de um pacote recebido. Evento desconhecido ou payload fora do schema => ok:false. */
export function validarEvento(nome: string, dados: unknown): EventoValido {
  switch (nome) {
    case 'enviar': { const r = EnviarSchema.safeParse(dados); return r.success ? { ok: true, nome, dados: r.data } : { ok: false }; }
    case 'recebida':
    case 'lida': { const r = PonteiroSchema.safeParse(dados); return r.success ? { ok: true, nome, dados: r.data } : { ok: false }; }
    case 'digitando': { const r = DigitandoSchema.safeParse(dados); return r.success ? { ok: true, nome, dados: r.data } : { ok: false }; }
    default: return { ok: false };
  }
}
export const ehEventoConhecido = (nome: string): nome is NomeEvento => Object.hasOwn(ESQUEMAS, nome);
```

- [ ] **Passo 5:** Run `cd backend; node --import tsx --test test/chat-protocolo.test.ts; npm run typecheck`. Esperado: PASS e typecheck limpo.

**Fim da E2:** `cd backend; npm run typecheck; npm test`.

---

## E3 — Schema e store

### Tarefa 9: Contratos `ChatStore` e `ChatServico` em `chat/tipos.ts`

**Arquivos:** Modificar `backend/src/chat/tipos.ts` (acrescentar no fim).

- [ ] **Passo 1: Acrescentar os contratos**

```ts
// backend/src/chat/tipos.ts (continuação)
import type { CodigoErro, DadosEnviar, DadosPonteiro } from './protocolo.js';

export interface UsuarioChat { id: string; papel: 'artista' | 'contratante' | 'admin'; ativo: boolean }
export type StatusAnexo = 'pendente' | 'pronto' | 'anexado';
export interface AnexoArmazenado {
  id: string; conversaId: string; autorId: string; chave: string;
  mime: MimeAnexo; tamanho: number; nome: string; status: StatusAnexo; criadoEm: Date;
}
/** Cursor da lista: o texto exato do timestamptz (sem perder microssegundos) e o id. */
export interface CursorConversas { em: string; id: string }
export interface ConsultaMensagens { antes?: number; depois?: number; limite: number }

export type ResultadoEnvioStore =
  | { ok: true; mensagem: Mensagem; duplicada: boolean; contraparteId: string }
  | { ok: false; motivo: 'conversa_inexistente' | 'contraparte_inativa' | 'anexo_invalido' };
export interface PonteirosAvancados { mudou: boolean; entregueAte: number; lidaAte: number; contraparteId: string }

export interface ChatStore {
  initialize(): Promise<void>;
  usuarioPorEmail(email: string): Promise<UsuarioChat | null>;
  usuarioPorId(id: string): Promise<UsuarioChat | null>;
  /** Idempotente por par (UNIQUE). `criada` = false quando já existia (nada é alterado). */
  criarConversa(d: { contratanteId: string; artistaId: string; origem: OrigemConversa; contratacaoId: string | null }): Promise<{ id: string; criada: boolean }>;
  participacao(conversaId: string, usuarioId: string): Promise<Participacao | null>;
  participacoes(usuarioId: string): Promise<Participacao[]>;
  /** Transação única: lock da conversa, deduplicação, anexo pronto→anexado, seq+1, INSERT (Spec §5.2). */
  enviar(d: { conversaId: string; autorId: string; clienteId: string; texto: string | null; anexoId: string | null }): Promise<ResultadoEnvioStore>;
  /** Ponteiros monotônicos, limitados a ultima_seq; null se não for participante. */
  avancarPonteiros(d: { conversaId: string; usuarioId: string; ateSeq: number; lida: boolean }): Promise<PonteirosAvancados | null>;
  listarConversas(usuarioId: string, antes: CursorConversas | null, limite: number): Promise<Array<{ conversa: ConversaResumo; cursor: CursorConversas }>>;
  /** null se não for participante. Ordem crescente de seq. */
  listarMensagens(conversaId: string, usuarioId: string, consulta: ConsultaMensagens): Promise<Mensagem[] | null>;
  criarAnexo(d: { conversaId: string; autorId: string; mime: MimeAnexo; tamanho: number; nome: string; chave: string }): Promise<{ id: string }>;
  anexoDoAutor(id: string, autorId: string): Promise<AnexoArmazenado | null>;
  /** pendente → pronto, gravando o tamanho final. false se não estava pendente ou é de outro. */
  marcarAnexoPronto(id: string, autorId: string, tamanho: number): Promise<boolean>;
  /** Participante com anexo 'anexado', ou o autor com 'pronto'. */
  anexoParaLeitura(id: string, usuarioId: string): Promise<AnexoArmazenado | null>;
  /** Apaga anexos não anexados criados antes de `antesDe`; devolve as chaves para apagar os arquivos. */
  limparAnexosVencidos(antesDe: Date): Promise<string[]>;
}

export type ResultadoGarantir =
  | { ok: true; conversaId: string; criada: boolean }
  | { ok: false; motivo: 'nao_encontrado' | 'papel_invalido' | 'inativo' | 'mesmo_usuario' };
export type ResultadoEnvio =
  | { ok: true; mensagem: Mensagem; duplicada: boolean; contraparteId: string }
  | { ok: false; erro: CodigoErro };
export type ResultadoPonteiro = ({ ok: true } & PonteirosAvancados) | { ok: false; erro: 'conversa_inexistente' };
export type ResultadoPedidoAnexo =
  | { ok: true; id: string }
  | { ok: false; motivo: 'conversa_inexistente' | 'contraparte_inativa' };
export type ResultadoArquivo = 'ok' | 'nao_encontrado' | 'estado' | 'grande_demais' | 'tipo_diferente' | 'conteudo_invalido';

export interface ChatServico {
  garantirConversa(d: { contratanteId: string; artistaId: string; origem: OrigemConversa; contratacaoId?: string }): Promise<ResultadoGarantir>;
  garantirConversaPorEmail(emailContratante: string, emailArtista: string): Promise<ResultadoGarantir>;
  enviar(autorId: string, dados: DadosEnviar): Promise<ResultadoEnvio>;
  avancarPonteiros(usuarioId: string, dados: DadosPonteiro, lida: boolean): Promise<ResultadoPonteiro>;
  participacao(conversaId: string, usuarioId: string): Promise<Participacao | null>;
  participacoes(usuarioId: string): Promise<Participacao[]>;
  /** null = cursor inválido. */
  listarConversas(usuarioId: string, cursor: string | undefined): Promise<{ conversas: ConversaResumo[]; proximo: string | null } | null>;
  listarMensagens(usuarioId: string, conversaId: string, consulta: ConsultaMensagens): Promise<Mensagem[] | null>;
  pedirAnexo(usuarioId: string, conversaId: string, d: { mime: MimeAnexo; tamanho: number; nome: string }): Promise<ResultadoPedidoAnexo>;
  receberArquivo(usuarioId: string, id: string, origem: AsyncIterable<Buffer>): Promise<ResultadoArquivo>;
  abrirAnexo(usuarioId: string, id: string): Promise<AnexoArmazenado | null>;
}
```
Mova o `import type` para o topo do arquivo, junto do existente.

- [ ] **Passo 2:** Run `cd backend; npm run typecheck`. Esperado: sem erros (o import circular entre `tipos` e `protocolo` é só de tipos).

### Tarefa 10: `chat/store.ts` (schema + SQL)

**Arquivos:** Criar `backend/src/chat/store.ts`. Os testes desta tarefa estão na Tarefa 11 (banco real).

- [ ] **Passo 1: Implementar o store**

```ts
// backend/src/chat/store.ts
import type pg from 'pg';
import { emTransacao } from '../transacao.js';
import type { MimeAnexo } from './anexos.js';
import type { AnexoArmazenado, ChatStore, ConversaResumo, Mensagem, Participacao, PapelChat, StatusAnexo, UsuarioChat } from './tipos.js';

/** Advisory lock do schema do chat. Diferente da prospecção (77834111) e da agenda (77834201/77834202). */
export const CHAT_SCHEMA_LOCK = 77834301;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS primeshow.chat_conversas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contratante_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
    artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
    origem text NOT NULL CHECK (origem IN ('admin', 'contratacao')),
    contratacao_id uuid,
    criada_em timestamptz NOT NULL DEFAULT now(),
    ultima_seq bigint NOT NULL DEFAULT 0 CHECK (ultima_seq >= 0),
    ultima_mensagem_em timestamptz,
    contratante_entregue_ate bigint NOT NULL DEFAULT 0,
    contratante_lida_ate bigint NOT NULL DEFAULT 0,
    artista_entregue_ate bigint NOT NULL DEFAULT 0,
    artista_lida_ate bigint NOT NULL DEFAULT 0,
    UNIQUE (contratante_id, artista_id),
    CHECK (contratante_id <> artista_id),
    CHECK (contratante_lida_ate <= contratante_entregue_ate AND contratante_entregue_ate <= ultima_seq),
    CHECK (artista_lida_ate <= artista_entregue_ate AND artista_entregue_ate <= ultima_seq)
  )`,
  'CREATE INDEX IF NOT EXISTS chat_conversas_artista_idx ON primeshow.chat_conversas (artista_id)',
  `CREATE TABLE IF NOT EXISTS primeshow.chat_anexos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversa_id uuid NOT NULL REFERENCES primeshow.chat_conversas (id),
    autor_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
    chave uuid NOT NULL UNIQUE,
    mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
    tamanho integer NOT NULL CHECK (tamanho > 0 AND tamanho <= 10485760),
    nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 100),
    status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pronto', 'anexado')),
    criado_em timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS chat_anexos_limpeza_idx ON primeshow.chat_anexos (criado_em) WHERE status <> 'anexado'`,
  `CREATE TABLE IF NOT EXISTS primeshow.chat_mensagens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversa_id uuid NOT NULL REFERENCES primeshow.chat_conversas (id),
    seq bigint NOT NULL CHECK (seq > 0),
    autor_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
    cliente_id uuid NOT NULL,
    tipo text NOT NULL CHECK (tipo IN ('texto', 'anexo')),
    texto text CHECK (texto IS NULL OR char_length(texto) BETWEEN 1 AND 4000),
    anexo_id uuid UNIQUE REFERENCES primeshow.chat_anexos (id),
    criada_em timestamptz NOT NULL DEFAULT now(),
    UNIQUE (conversa_id, seq),
    UNIQUE (conversa_id, autor_id, cliente_id),
    CHECK ((tipo = 'texto' AND texto IS NOT NULL AND anexo_id IS NULL)
        OR (tipo = 'anexo' AND anexo_id IS NOT NULL AND texto IS NULL))
  )`,
];

/** Colunas de ponteiro por papel: lista fechada (nunca interpolar texto vindo de fora). */
const COLUNAS = {
  contratante: { entregue: 'contratante_entregue_ate', lida: 'contratante_lida_ate' },
  artista: { entregue: 'artista_entregue_ate', lida: 'artista_lida_ate' },
} as const satisfies Record<PapelChat, { entregue: string; lida: string }>;

const SELECT_MENSAGEM = `SELECT m.id, m.conversa_id, m.seq::text AS seq, m.autor_id, m.tipo, m.texto, m.criada_em,
    a.id AS a_id, a.mime AS a_mime, a.tamanho AS a_tamanho, a.nome AS a_nome
  FROM primeshow.chat_mensagens m LEFT JOIN primeshow.chat_anexos a ON a.id = m.anexo_id`;

interface LinhaMensagem {
  id: string; conversa_id: string; seq: string; autor_id: string; tipo: 'texto' | 'anexo'; texto: string | null; criada_em: Date;
  a_id: string | null; a_mime: MimeAnexo | null; a_tamanho: number | null; a_nome: string | null;
}
const paraMensagem = (l: LinhaMensagem): Mensagem => ({
  id: l.id, conversaId: l.conversa_id, seq: Number(l.seq), autorId: l.autor_id, tipo: l.tipo, texto: l.texto,
  anexo: l.a_id && l.a_mime && l.a_tamanho !== null && l.a_nome !== null ? { id: l.a_id, mime: l.a_mime, tamanho: l.a_tamanho, nome: l.a_nome } : null,
  criadaEm: l.criada_em.toISOString(),
});

const SELECT_PARTICIPACAO = `SELECT cv.id AS conversa_id,
    CASE WHEN cv.contratante_id = $1 THEN 'contratante' ELSE 'artista' END AS papel,
    u.id AS contraparte_id, u.ativo AS contraparte_ativa
  FROM primeshow.chat_conversas cv
  JOIN primeshow.usuarios u ON u.id = CASE WHEN cv.contratante_id = $1 THEN cv.artista_id ELSE cv.contratante_id END
  WHERE $1 IN (cv.contratante_id, cv.artista_id)`;
interface LinhaParticipacao { conversa_id: string; papel: PapelChat; contraparte_id: string; contraparte_ativa: boolean }
const paraParticipacao = (l: LinhaParticipacao): Participacao =>
  ({ conversaId: l.conversa_id, papel: l.papel, contraparteId: l.contraparte_id, contraparteAtiva: l.contraparte_ativa });

interface LinhaAnexo { id: string; conversa_id: string; autor_id: string; chave: string; mime: MimeAnexo; tamanho: number; nome: string; status: StatusAnexo; criado_em: Date }
const paraAnexo = (l: LinhaAnexo): AnexoArmazenado => ({ id: l.id, conversaId: l.conversa_id, autorId: l.autor_id, chave: l.chave,
  mime: l.mime, tamanho: l.tamanho, nome: l.nome, status: l.status, criadoEm: l.criado_em });

export function createChatStore(pool: pg.Pool): ChatStore {
  const usuario = async (where: string, valor: string): Promise<UsuarioChat | null> =>
    (await pool.query<UsuarioChat>(`SELECT id, papel, ativo FROM primeshow.usuarios WHERE ${where} = $1`, [valor])).rows[0] ?? null;

  return {
    async initialize() {
      await emTransacao(pool, async c => {
        await c.query('SELECT pg_advisory_xact_lock($1::bigint)', [CHAT_SCHEMA_LOCK]);
        for (const sql of SCHEMA) await c.query(sql);
      });
    },

    usuarioPorEmail: email => usuario('email', email),
    usuarioPorId: id => usuario('id', id),

    async criarConversa(d) {
      const inserida = await pool.query<{ id: string }>(
        `INSERT INTO primeshow.chat_conversas (contratante_id, artista_id, origem, contratacao_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (contratante_id, artista_id) DO NOTHING RETURNING id`,
        [d.contratanteId, d.artistaId, d.origem, d.contratacaoId]);
      const id = inserida.rows[0]?.id;
      if (id) return { id, criada: true };
      const { rows } = await pool.query<{ id: string }>(
        'SELECT id FROM primeshow.chat_conversas WHERE contratante_id = $1 AND artista_id = $2', [d.contratanteId, d.artistaId]);
      const existente = rows[0]?.id;
      if (!existente) throw new Error('Conversa não encontrada após conflito de unicidade.');
      return { id: existente, criada: false };
    },

    async participacao(conversaId, usuarioId) {
      const { rows } = await pool.query<LinhaParticipacao>(`${SELECT_PARTICIPACAO} AND cv.id = $2`, [usuarioId, conversaId]);
      return rows[0] ? paraParticipacao(rows[0]) : null;
    },

    async participacoes(usuarioId) {
      return (await pool.query<LinhaParticipacao>(SELECT_PARTICIPACAO, [usuarioId])).rows.map(paraParticipacao);
    },

    enviar: d => emTransacao(pool, async c => {
      const { rows: [conv] } = await c.query<{ contratante_id: string; artista_id: string; contraparte_ativa: boolean }>(
        `SELECT cv.contratante_id, cv.artista_id, u.ativo AS contraparte_ativa
         FROM primeshow.chat_conversas cv
         JOIN primeshow.usuarios u ON u.id = CASE WHEN cv.contratante_id = $2 THEN cv.artista_id ELSE cv.contratante_id END
         WHERE cv.id = $1 AND $2 IN (cv.contratante_id, cv.artista_id)
         FOR UPDATE OF cv`, [d.conversaId, d.autorId]);
      if (!conv) return { ok: false, motivo: 'conversa_inexistente' } as const;
      const papel: PapelChat = conv.contratante_id === d.autorId ? 'contratante' : 'artista';
      const contraparteId = papel === 'contratante' ? conv.artista_id : conv.contratante_id;
      // Com o lock da conversa, esta leitura enxerga qualquer envio concorrente já confirmado (Read Committed).
      const { rows: [repetida] } = await c.query<LinhaMensagem>(
        `${SELECT_MENSAGEM} WHERE m.conversa_id = $1 AND m.autor_id = $2 AND m.cliente_id = $3`, [d.conversaId, d.autorId, d.clienteId]);
      if (repetida) return { ok: true, mensagem: paraMensagem(repetida), duplicada: true, contraparteId } as const;
      if (!conv.contraparte_ativa) return { ok: false, motivo: 'contraparte_inativa' } as const;
      if (d.anexoId) {
        const anexado = await c.query(
          `UPDATE primeshow.chat_anexos SET status = 'anexado'
           WHERE id = $1 AND conversa_id = $2 AND autor_id = $3 AND status = 'pronto'`, [d.anexoId, d.conversaId, d.autorId]);
        if (anexado.rowCount !== 1) return { ok: false, motivo: 'anexo_invalido' } as const;
      }
      const col = COLUNAS[papel];
      const { rows: [seq] } = await c.query<{ seq: string }>(
        `UPDATE primeshow.chat_conversas SET ultima_seq = ultima_seq + 1, ultima_mensagem_em = now(),
           ${col.entregue} = ultima_seq + 1, ${col.lida} = ultima_seq + 1
         WHERE id = $1 RETURNING ultima_seq::text AS seq`, [d.conversaId]);
      if (!seq) throw new Error('Conversa sumiu durante o envio.');
      const { rows: [nova] } = await c.query<{ id: string }>(
        `INSERT INTO primeshow.chat_mensagens (conversa_id, seq, autor_id, cliente_id, tipo, texto, anexo_id)
         VALUES ($1, $2::bigint, $3, $4, $5, $6, $7) RETURNING id`,
        [d.conversaId, seq.seq, d.autorId, d.clienteId, d.anexoId ? 'anexo' : 'texto', d.texto, d.anexoId]);
      const { rows: [linha] } = await c.query<LinhaMensagem>(`${SELECT_MENSAGEM} WHERE m.id = $1`, [nova?.id]);
      if (!linha) throw new Error('Mensagem recém-inserida não encontrada.');
      return { ok: true, mensagem: paraMensagem(linha), duplicada: false, contraparteId } as const;
    }),

    avancarPonteiros: d => emTransacao(pool, async c => {
      const { rows: [l] } = await c.query<{ contratante_id: string; artista_id: string; ultima: string; ce: string; cl: string; ae: string; al: string }>(
        `SELECT contratante_id, artista_id, ultima_seq::text AS ultima,
           contratante_entregue_ate::text AS ce, contratante_lida_ate::text AS cl, artista_entregue_ate::text AS ae, artista_lida_ate::text AS al
         FROM primeshow.chat_conversas WHERE id = $1 AND $2 IN (contratante_id, artista_id) FOR UPDATE`, [d.conversaId, d.usuarioId]);
      if (!l) return null;
      const papel: PapelChat = l.contratante_id === d.usuarioId ? 'contratante' : 'artista';
      const entregue = Number(papel === 'contratante' ? l.ce : l.ae);
      const lida = Number(papel === 'contratante' ? l.cl : l.al);
      const alvo = Math.min(d.ateSeq, Number(l.ultima));
      const novaEntregue = Math.max(entregue, alvo);
      const novaLida = d.lida ? Math.max(lida, alvo) : lida;
      const contraparteId = papel === 'contratante' ? l.artista_id : l.contratante_id;
      const mudou = novaEntregue !== entregue || novaLida !== lida;
      if (mudou) {
        const col = COLUNAS[papel];
        await c.query(`UPDATE primeshow.chat_conversas SET ${col.entregue} = $2, ${col.lida} = $3 WHERE id = $1`, [d.conversaId, novaEntregue, novaLida]);
      }
      return { mudou, entregueAte: novaEntregue, lidaAte: novaLida, contraparteId };
    }),

    async listarConversas(usuarioId, antes, limite) {
      const { rows } = await pool.query<{
        id: string; ultima_seq: string; ultima_mensagem_em: Date | null; ordem: string; sou_contratante: boolean;
        contraparte_id: string; contraparte_nome: string; contraparte_ativo: boolean;
        ce: string; cl: string; ae: string; al: string; nao_lidas: number;
      }>(
        `SELECT cv.id, cv.ultima_seq::text AS ultima_seq, cv.ultima_mensagem_em,
           COALESCE(cv.ultima_mensagem_em, cv.criada_em)::text AS ordem,
           cv.contratante_id = $1 AS sou_contratante,
           u.id AS contraparte_id, COALESCE(p.vulgo, u.nome) AS contraparte_nome, u.ativo AS contraparte_ativo,
           cv.contratante_entregue_ate::text AS ce, cv.contratante_lida_ate::text AS cl,
           cv.artista_entregue_ate::text AS ae, cv.artista_lida_ate::text AS al,
           (SELECT count(*) FROM (SELECT 1 FROM primeshow.chat_mensagens m
              WHERE m.conversa_id = cv.id AND m.autor_id <> $1
                AND m.seq > CASE WHEN cv.contratante_id = $1 THEN cv.contratante_lida_ate ELSE cv.artista_lida_ate END
              LIMIT 100) x)::int AS nao_lidas
         FROM primeshow.chat_conversas cv
         JOIN primeshow.usuarios u ON u.id = CASE WHEN cv.contratante_id = $1 THEN cv.artista_id ELSE cv.contratante_id END
         LEFT JOIN primeshow.perfis p ON p.usuario_id = u.id
         WHERE $1 IN (cv.contratante_id, cv.artista_id)
           AND ($2::timestamptz IS NULL OR (COALESCE(cv.ultima_mensagem_em, cv.criada_em), cv.id) < ($2::timestamptz, $3::uuid))
         ORDER BY COALESCE(cv.ultima_mensagem_em, cv.criada_em) DESC, cv.id DESC
         LIMIT $4`,
        [usuarioId, antes?.em ?? null, antes?.id ?? null, limite]);
      return rows.map(l => {
        const [minhaE, minhaL, outraE, outraL] = l.sou_contratante ? [l.ce, l.cl, l.ae, l.al] : [l.ae, l.al, l.ce, l.cl];
        const conversa: ConversaResumo = {
          id: l.id,
          contraparte: { id: l.contraparte_id, nome: l.contraparte_nome, ativo: l.contraparte_ativo, papel: l.sou_contratante ? 'artista' : 'contratante' },
          ultimaSeq: Number(l.ultima_seq), ultimaMensagemEm: l.ultima_mensagem_em?.toISOString() ?? null,
          minhaEntregueAte: Number(minhaE), minhaLidaAte: Number(minhaL),
          contraparteEntregueAte: Number(outraE), contraparteLidaAte: Number(outraL),
          naoLidas: l.nao_lidas,
        };
        return { conversa, cursor: { em: l.ordem, id: l.id } };
      });
    },

    async listarMensagens(conversaId, usuarioId, consulta) {
      const participa = await pool.query('SELECT 1 FROM primeshow.chat_conversas WHERE id = $1 AND $2 IN (contratante_id, artista_id)', [conversaId, usuarioId]);
      if (!participa.rowCount) return null;
      if (consulta.depois !== undefined) {
        const { rows } = await pool.query<LinhaMensagem>(`${SELECT_MENSAGEM} WHERE m.conversa_id = $1 AND m.seq > $2 ORDER BY m.seq ASC LIMIT $3`,
          [conversaId, consulta.depois, consulta.limite]);
        return rows.map(paraMensagem);
      }
      const { rows } = await pool.query<LinhaMensagem>(
        `${SELECT_MENSAGEM} WHERE m.conversa_id = $1 AND ($2::bigint IS NULL OR m.seq < $2) ORDER BY m.seq DESC LIMIT $3`,
        [conversaId, consulta.antes ?? null, consulta.limite]);
      return rows.map(paraMensagem).reverse();
    },

    async criarAnexo(d) {
      const { rows } = await pool.query<{ id: string }>(
        `INSERT INTO primeshow.chat_anexos (conversa_id, autor_id, chave, mime, tamanho, nome) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [d.conversaId, d.autorId, d.chave, d.mime, d.tamanho, d.nome]);
      const id = rows[0]?.id;
      if (!id) throw new Error('INSERT do anexo não devolveu linha.');
      return { id };
    },

    async anexoDoAutor(id, autorId) {
      const { rows } = await pool.query<LinhaAnexo>('SELECT * FROM primeshow.chat_anexos WHERE id = $1 AND autor_id = $2', [id, autorId]);
      return rows[0] ? paraAnexo(rows[0]) : null;
    },

    async marcarAnexoPronto(id, autorId, tamanho) {
      const r = await pool.query(`UPDATE primeshow.chat_anexos SET status = 'pronto', tamanho = $3 WHERE id = $1 AND autor_id = $2 AND status = 'pendente'`,
        [id, autorId, tamanho]);
      return r.rowCount === 1;
    },

    async anexoParaLeitura(id, usuarioId) {
      const { rows } = await pool.query<LinhaAnexo>(
        `SELECT a.* FROM primeshow.chat_anexos a JOIN primeshow.chat_conversas cv ON cv.id = a.conversa_id
         WHERE a.id = $1 AND $2 IN (cv.contratante_id, cv.artista_id)
           AND (a.status = 'anexado' OR (a.status = 'pronto' AND a.autor_id = $2))`, [id, usuarioId]);
      return rows[0] ? paraAnexo(rows[0]) : null;
    },

    async limparAnexosVencidos(antesDe) {
      // Concorrência com enviar: o DELETE reavalia o status depois do lock da linha; um anexo que acabou de virar
      // 'anexado' não é apagado, e um anexo apagado faz o enviar devolver anexo_invalido.
      const { rows } = await pool.query<{ chave: string }>(
        `DELETE FROM primeshow.chat_anexos WHERE status <> 'anexado' AND criado_em < $1 RETURNING chave`, [antesDe]);
      return rows.map(r => r.chave);
    },
  };
}
```

- [ ] **Passo 2:** Run `cd backend; npm run typecheck`. Esperado: sem erros.

### Tarefa 11: Testes do store em PostgreSQL real (concorrência e constraints)

**Arquivos:** Criar `backend/test/chat-pg.test.ts`.

- [ ] **Passo 1: Escrever os testes**

```ts
// backend/test/chat-pg.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createAuthStore } from '../src/auth/store.js';
import { createPool } from '../src/database.js';
import { createPerfilStore } from '../src/perfil/store.js';
import { createChatStore } from '../src/chat/store.js';

const banco = process.env.CHAT_TEST_DATABASE;
test('PostgreSQL: chat (seq, idempotência, ponteiros, paginação, constraints)', { skip: !banco }, async t => {
  assert.ok(banco);
  assert.match(banco, /^primeshow_[a-z0-9_]*test[a-z0-9_]*$/, 'Usar somente banco explicitamente dedicado a testes.');
  process.env.PGDATABASE = banco;
  const pool = createPool();
  const store = createChatStore(pool);
  const usuario = async (papel: 'artista' | 'contratante' | 'admin') => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO primeshow.usuarios (nome, email, senha_hash, papel) VALUES ('Chat Teste', $1, 'x', $2) RETURNING id`,
      [`chat-${randomUUID()}@teste.example`, papel]);
    return rows[0]!.id;
  };
  const conversa = async () => {
    const contratante = await usuario('contratante'); const artista = await usuario('artista');
    const { id } = await store.criarConversa({ contratanteId: contratante, artistaId: artista, origem: 'admin', contratacaoId: null });
    return { id, contratante, artista };
  };
  const texto = (conversaId: string, autorId: string, t = 'oi', clienteId = randomUUID()) =>
    store.enviar({ conversaId, autorId, clienteId, texto: t, anexoId: null });
  try {
    await createAuthStore(pool).initialize();
    await createPerfilStore(pool).initialize(); // LEFT JOIN de perfis na lista
    await Promise.all([store.initialize(), store.initialize()]); // advisory lock: inicializações simultâneas não falham

    await t.test('50 envios simultâneos dos dois lados geram seq 1..50 sem lacuna', async () => {
      const c = await conversa();
      const r = await Promise.all(Array.from({ length: 50 }, (_, i) => texto(c.id, i % 2 ? c.artista : c.contratante, 'm' + i)));
      const seqs = r.map(x => { assert.ok(x.ok); return x.mensagem.seq; }).sort((a, b) => a - b);
      assert.deepEqual(seqs, Array.from({ length: 50 }, (_, i) => i + 1));
    });

    await t.test('mesmo clienteId em paralelo gera 1 linha e a mesma mensagem nos acks', async () => {
      const c = await conversa(); const clienteId = randomUUID();
      const r = await Promise.all(Array.from({ length: 10 }, () => texto(c.id, c.contratante, 'x', clienteId)));
      const ids = new Set(r.map(x => { assert.ok(x.ok); return x.mensagem.id; }));
      assert.equal(ids.size, 1);
      assert.equal(r.filter(x => x.ok && !x.duplicada).length, 1);
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM primeshow.chat_mensagens WHERE conversa_id = $1', [c.id]);
      assert.equal(rows[0].n, 1);
    });

    await t.test('criarConversa em paralelo gera 1 conversa por par', async () => {
      const contratante = await usuario('contratante'); const artista = await usuario('artista');
      const r = await Promise.all(Array.from({ length: 10 }, () => store.criarConversa({ contratanteId: contratante, artistaId: artista, origem: 'admin', contratacaoId: null })));
      assert.equal(new Set(r.map(x => x.id)).size, 1);
      assert.equal(r.filter(x => x.criada).length, 1);
    });

    await t.test('anexo pronto vira no máximo uma mensagem; de outro autor é recusado', async () => {
      const c = await conversa();
      const { id } = await store.criarAnexo({ conversaId: c.id, autorId: c.artista, mime: 'application/pdf', tamanho: 10, nome: 'a.pdf', chave: randomUUID() });
      assert.equal(await store.marcarAnexoPronto(id, c.artista, 10), true);
      assert.deepEqual(await store.enviar({ conversaId: c.id, autorId: c.contratante, clienteId: randomUUID(), texto: null, anexoId: id }), { ok: false, motivo: 'anexo_invalido' });
      const r = await Promise.all([1, 2].map(() => store.enviar({ conversaId: c.id, autorId: c.artista, clienteId: randomUUID(), texto: null, anexoId: id })));
      assert.equal(r.filter(x => x.ok).length, 1);
      assert.equal(r.filter(x => !x.ok && x.motivo === 'anexo_invalido').length, 1);
      assert.ok(await store.anexoParaLeitura(id, c.contratante));
    });

    await t.test('não participante, contraparte inativa e duplicata depois da desativação', async () => {
      const c = await conversa(); const intruso = await usuario('contratante');
      assert.deepEqual(await texto(c.id, intruso), { ok: false, motivo: 'conversa_inexistente' });
      const clienteId = randomUUID();
      assert.ok((await texto(c.id, c.contratante, 'antes', clienteId)).ok);
      await pool.query('UPDATE primeshow.usuarios SET ativo = false WHERE id = $1', [c.artista]);
      assert.deepEqual(await texto(c.id, c.contratante, 'depois'), { ok: false, motivo: 'contraparte_inativa' });
      const repetida = await texto(c.id, c.contratante, 'antes', clienteId);
      assert.ok(repetida.ok && repetida.duplicada);
    });

    await t.test('ponteiros monotônicos e limitados a ultima_seq; lida avança entregue; autor avança os próprios', async () => {
      const c = await conversa();
      for (let i = 0; i < 3; i++) await texto(c.id, c.artista);
      assert.deepEqual(await store.avancarPonteiros({ conversaId: c.id, usuarioId: c.contratante, ateSeq: 99, lida: false }),
        { mudou: true, entregueAte: 3, lidaAte: 0, contraparteId: c.artista });
      assert.deepEqual(await store.avancarPonteiros({ conversaId: c.id, usuarioId: c.contratante, ateSeq: 2, lida: true }),
        { mudou: true, entregueAte: 3, lidaAte: 2, contraparteId: c.artista });
      assert.equal((await store.avancarPonteiros({ conversaId: c.id, usuarioId: c.contratante, ateSeq: 1, lida: true }))?.mudou, false);
      assert.equal(await store.avancarPonteiros({ conversaId: c.id, usuarioId: await usuario('artista'), ateSeq: 1, lida: true }), null);
      const [item] = await store.listarConversas(c.contratante, null, 30);
      assert.equal(item?.conversa.naoLidas, 1); // seq 3 do artista; as próprias não contam
      assert.equal(item?.conversa.contraparteLidaAte, 3); // o artista "leu" até a própria última
    });

    await t.test('histórico: antes/depois/último, ordem crescente e bordas', async () => {
      const c = await conversa();
      for (let i = 1; i <= 7; i++) await texto(c.id, c.contratante, 'n' + i);
      const seqs = (m: { seq: number }[] | null) => m?.map(x => x.seq);
      assert.deepEqual(seqs(await store.listarMensagens(c.id, c.artista, { limite: 3 })), [5, 6, 7]);
      assert.deepEqual(seqs(await store.listarMensagens(c.id, c.artista, { antes: 5, limite: 3 })), [2, 3, 4]);
      assert.deepEqual(seqs(await store.listarMensagens(c.id, c.artista, { depois: 0, limite: 2 })), [1, 2]);
      assert.deepEqual(seqs(await store.listarMensagens(c.id, c.artista, { depois: 7, limite: 10 })), []);
      assert.deepEqual(seqs(await store.listarMensagens(c.id, c.artista, { antes: 1, limite: 10 })), []);
      assert.equal(await store.listarMensagens(c.id, await usuario('artista'), { limite: 3 }), null);
    });

    await t.test('lista de conversas: cursor sem repetir nem pular, com empate de horário', async () => {
      const contratante = await usuario('contratante');
      const ids: string[] = [];
      for (let i = 0; i < 5; i++) ids.push((await store.criarConversa({ contratanteId: contratante, artistaId: await usuario('artista'), origem: 'admin', contratacaoId: null })).id);
      await pool.query('UPDATE primeshow.chat_conversas SET criada_em = $2 WHERE id = ANY($1)', [ids, new Date('2026-01-01T00:00:00Z')]);
      const vistos: string[] = []; let cursor = null;
      for (;;) {
        const pagina = await store.listarConversas(contratante, cursor, 2);
        if (!pagina.length) break;
        vistos.push(...pagina.map(p => p.conversa.id)); cursor = pagina.at(-1)!.cursor;
      }
      assert.deepEqual([...vistos].sort(), [...ids].sort());
    });

    await t.test('CHECKs do banco: texto e anexo juntos, seq repetido e conversa consigo mesmo falham', async () => {
      const c = await conversa();
      await texto(c.id, c.contratante);
      await assert.rejects(pool.query(`INSERT INTO primeshow.chat_mensagens (conversa_id, seq, autor_id, cliente_id, tipo, texto) VALUES ($1, 1, $2, $3, 'texto', 'x')`, [c.id, c.contratante, randomUUID()]), { code: '23505' });
      await assert.rejects(pool.query(`INSERT INTO primeshow.chat_mensagens (conversa_id, seq, autor_id, cliente_id, tipo, texto, anexo_id) VALUES ($1, 9, $2, $3, 'texto', 'x', $4)`, [c.id, c.contratante, randomUUID(), randomUUID()]), { code: /23514|23503/ });
      await assert.rejects(store.criarConversa({ contratanteId: c.contratante, artistaId: c.contratante, origem: 'admin', contratacaoId: null }), { code: '23514' });
    });

    await t.test('limparAnexosVencidos apaga só os não anexados antigos', async () => {
      const c = await conversa();
      const velho = await store.criarAnexo({ conversaId: c.id, autorId: c.artista, mime: 'image/png', tamanho: 5, nome: 'a.png', chave: randomUUID() });
      await pool.query(`UPDATE primeshow.chat_anexos SET criado_em = now() - interval '2 hours' WHERE id = $1`, [velho.id]);
      const novo = await store.criarAnexo({ conversaId: c.id, autorId: c.artista, mime: 'image/png', tamanho: 5, nome: 'b.png', chave: randomUUID() });
      await store.limparAnexosVencidos(new Date(Date.now() - 3_600_000));
      assert.equal(await store.anexoDoAutor(velho.id, c.artista), null);
      assert.ok(await store.anexoDoAutor(novo.id, c.artista));
    });
  } finally {
    await pool.end();
  }
});
```
Observação: o `{ code: /23514|23503/ }` aceita `RegExp` no `assert.rejects` do `node:assert` (validação por propriedade).

- [ ] **Passo 2: Rodar contra o banco de teste**

Run (PowerShell, com o Postgres do compose de pé e o banco de teste existente):
```powershell
cd backend; $env:CHAT_TEST_DATABASE='primeshow_prospeccao_test'; node --env-file-if-exists=.env --import tsx --test test/chat-pg.test.ts
```
Esperado: todos os subtestes PASS. Sem a variável, o teste aparece como `skipped`.

- [ ] **Passo 3:** Run `cd backend; npm test`. Esperado: PASS, com o teste de PostgreSQL pulado.

**Fim da E3:** typecheck, suíte, e a evidência do Passo 2 colada na entrega.

---

## E4 — Serviço

### Tarefa 12: Store falso do chat (mesmo contrato do SQL)

**Arquivos:** Criar `backend/test/fakes-chat.ts` e `backend/test/fakes-chat.test.ts`.

- [ ] **Passo 1: Implementar o store falso**

```ts
// backend/test/fakes-chat.ts
import { randomUUID } from 'node:crypto';
import type { criarStoreFalso } from './fakes.js';
import type { AnexoArmazenado, ChatStore, ConversaResumo, Mensagem, Participacao, PapelChat } from '../src/chat/tipos.js';

type AuthFalso = ReturnType<typeof criarStoreFalso>;
interface ConversaF {
  id: string; contratanteId: string; artistaId: string; criadaEm: number; ultimaSeq: number; ultimaEm: number | null;
  ponteiros: Record<PapelChat, { entregue: number; lida: number }>;
}
interface MensagemF { m: Mensagem; clienteId: string; anexoId: string | null }

/**
 * Mesmo comportamento do chat/store.ts, em memória (sem concorrência real: as corridas são testadas no chat-pg).
 * `vulgos` simula a tabela perfis para o nome exibido.
 */
export function criarChatStoreFalso(auth: AuthFalso, vulgos = new Map<string, string>()): ChatStore {
  const conversas = new Map<string, ConversaF>();
  const mensagens: MensagemF[] = [];
  const anexos = new Map<string, AnexoArmazenado>();
  let relogio = Date.parse('2026-12-01T00:00:00Z');
  const agora = () => (relogio += 1000);
  const papelDe = (c: ConversaF, u: string): PapelChat | null => c.contratanteId === u ? 'contratante' : c.artistaId === u ? 'artista' : null;
  const contraparte = (c: ConversaF, papel: PapelChat) => papel === 'contratante' ? c.artistaId : c.contratanteId;
  const participacao = (c: ConversaF, u: string): Participacao | null => {
    const papel = papelDe(c, u); if (!papel) return null;
    const outro = contraparte(c, papel);
    return { conversaId: c.id, papel, contraparteId: outro, contraparteAtiva: auth.usuarioPorId(outro)?.ativo ?? false };
  };
  const ordem = (c: ConversaF) => new Date(c.ultimaEm ?? c.criadaEm).toISOString();
  const comAnexo = (f: MensagemF): Mensagem => {
    const a = f.anexoId ? anexos.get(f.anexoId) : undefined;
    return { ...f.m, anexo: a ? { id: a.id, mime: a.mime, tamanho: a.tamanho, nome: a.nome } : null };
  };
  const usuarioChat = (u: { id: string; papel: 'artista' | 'contratante' | 'admin'; ativo: boolean } | undefined | null) =>
    u ? { id: u.id, papel: u.papel, ativo: u.ativo } : null;

  return {
    async initialize() {},
    async usuarioPorEmail(email) { return usuarioChat(await auth.buscarUsuarioPorEmail(email)); },
    async usuarioPorId(id) { return usuarioChat(auth.usuarioPorId(id)); },
    async criarConversa(d) {
      if (d.contratanteId === d.artistaId) throw Object.assign(new Error('CHECK'), { code: '23514' });
      const existente = [...conversas.values()].find(c => c.contratanteId === d.contratanteId && c.artistaId === d.artistaId);
      if (existente) return { id: existente.id, criada: false };
      const id = randomUUID();
      conversas.set(id, { id, contratanteId: d.contratanteId, artistaId: d.artistaId, criadaEm: agora(), ultimaSeq: 0, ultimaEm: null,
        ponteiros: { contratante: { entregue: 0, lida: 0 }, artista: { entregue: 0, lida: 0 } } });
      return { id, criada: true };
    },
    async participacao(conversaId, usuarioId) { const c = conversas.get(conversaId); return c ? participacao(c, usuarioId) : null; },
    async participacoes(usuarioId) { return [...conversas.values()].map(c => participacao(c, usuarioId)).filter((p): p is Participacao => !!p); },
    async enviar(d) {
      const c = conversas.get(d.conversaId); const papel = c && papelDe(c, d.autorId);
      if (!c || !papel) return { ok: false, motivo: 'conversa_inexistente' };
      const contraparteId = contraparte(c, papel);
      const repetida = mensagens.find(f => f.m.conversaId === c.id && f.m.autorId === d.autorId && f.clienteId === d.clienteId);
      if (repetida) return { ok: true, mensagem: comAnexo(repetida), duplicada: true, contraparteId };
      if (!auth.usuarioPorId(contraparteId)?.ativo) return { ok: false, motivo: 'contraparte_inativa' };
      if (d.anexoId) {
        const a = anexos.get(d.anexoId);
        if (!a || a.conversaId !== c.id || a.autorId !== d.autorId || a.status !== 'pronto') return { ok: false, motivo: 'anexo_invalido' };
        a.status = 'anexado';
      }
      c.ultimaSeq++; c.ultimaEm = agora(); c.ponteiros[papel] = { entregue: c.ultimaSeq, lida: c.ultimaSeq };
      const f: MensagemF = { clienteId: d.clienteId, anexoId: d.anexoId, m: { id: randomUUID(), conversaId: c.id, seq: c.ultimaSeq, autorId: d.autorId,
        tipo: d.anexoId ? 'anexo' : 'texto', texto: d.texto, anexo: null, criadaEm: new Date(c.ultimaEm).toISOString() } };
      mensagens.push(f);
      return { ok: true, mensagem: comAnexo(f), duplicada: false, contraparteId };
    },
    async avancarPonteiros(d) {
      const c = conversas.get(d.conversaId); const papel = c && papelDe(c, d.usuarioId);
      if (!c || !papel) return null;
      const atual = c.ponteiros[papel]; const alvo = Math.min(d.ateSeq, c.ultimaSeq);
      const novo = { entregue: Math.max(atual.entregue, alvo), lida: d.lida ? Math.max(atual.lida, alvo) : atual.lida };
      const mudou = novo.entregue !== atual.entregue || novo.lida !== atual.lida;
      c.ponteiros[papel] = novo;
      return { mudou, entregueAte: novo.entregue, lidaAte: novo.lida, contraparteId: contraparte(c, papel) };
    },
    async listarConversas(usuarioId, antes, limite) {
      return [...conversas.values()]
        .filter(c => papelDe(c, usuarioId))
        .sort((a, b) => ordem(b).localeCompare(ordem(a)) || b.id.localeCompare(a.id))
        .filter(c => !antes || ordem(c) < antes.em || (ordem(c) === antes.em && c.id < antes.id))
        .slice(0, limite)
        .map(c => {
          const papel = papelDe(c, usuarioId)!; const outroPapel: PapelChat = papel === 'contratante' ? 'artista' : 'contratante';
          const outro = contraparte(c, papel); const u = auth.usuarioPorId(outro);
          const conversa: ConversaResumo = {
            id: c.id, contraparte: { id: outro, nome: vulgos.get(outro) ?? u?.nome ?? '', ativo: u?.ativo ?? false, papel: outroPapel },
            ultimaSeq: c.ultimaSeq, ultimaMensagemEm: c.ultimaEm === null ? null : new Date(c.ultimaEm).toISOString(),
            minhaEntregueAte: c.ponteiros[papel].entregue, minhaLidaAte: c.ponteiros[papel].lida,
            contraparteEntregueAte: c.ponteiros[outroPapel].entregue, contraparteLidaAte: c.ponteiros[outroPapel].lida,
            naoLidas: Math.min(100, mensagens.filter(f => f.m.conversaId === c.id && f.m.autorId !== usuarioId && f.m.seq > c.ponteiros[papel].lida).length),
          };
          return { conversa, cursor: { em: ordem(c), id: c.id } };
        });
    },
    async listarMensagens(conversaId, usuarioId, q) {
      const c = conversas.get(conversaId); if (!c || !papelDe(c, usuarioId)) return null;
      const daConversa = mensagens.filter(f => f.m.conversaId === conversaId).map(comAnexo).sort((a, b) => a.seq - b.seq);
      if (q.depois !== undefined) return daConversa.filter(m => m.seq > q.depois!).slice(0, q.limite);
      const anteriores = daConversa.filter(m => q.antes === undefined || m.seq < q.antes);
      return anteriores.slice(Math.max(0, anteriores.length - q.limite));
    },
    async criarAnexo(d) {
      const id = randomUUID();
      anexos.set(id, { id, conversaId: d.conversaId, autorId: d.autorId, chave: d.chave, mime: d.mime, tamanho: d.tamanho, nome: d.nome, status: 'pendente', criadoEm: new Date(agora()) });
      return { id };
    },
    async anexoDoAutor(id, autorId) { const a = anexos.get(id); return a && a.autorId === autorId ? { ...a } : null; },
    async marcarAnexoPronto(id, autorId, tamanho) {
      const a = anexos.get(id); if (!a || a.autorId !== autorId || a.status !== 'pendente') return false;
      a.status = 'pronto'; a.tamanho = tamanho; return true;
    },
    async anexoParaLeitura(id, usuarioId) {
      const a = anexos.get(id); const c = a && conversas.get(a.conversaId);
      if (!a || !c || !papelDe(c, usuarioId)) return null;
      return a.status === 'anexado' || (a.status === 'pronto' && a.autorId === usuarioId) ? { ...a } : null;
    },
    async limparAnexosVencidos(antesDe) {
      const chaves: string[] = [];
      for (const [id, a] of anexos) if (a.status !== 'anexado' && a.criadoEm < antesDe) { anexos.delete(id); chaves.push(a.chave); }
      return chaves;
    },
  };
}
```

- [ ] **Passo 2: Teste de paridade do falso (mesmos cenários centrais do chat-pg)**

```ts
// backend/test/fakes-chat.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { criarStoreFalso } from './fakes.js';
import { criarChatStoreFalso } from './fakes-chat.js';

async function cenario() {
  const auth = criarStoreFalso();
  const novo = async (papel: 'artista' | 'contratante') =>
    (await auth.criarUsuario({ nome: 'X ' + papel, email: `${randomUUID()}@t.example`, senhaHash: 'h', papel }))!.id;
  const store = criarChatStoreFalso(auth);
  const contratante = await novo('contratante'); const artista = await novo('artista');
  const { id } = await store.criarConversa({ contratanteId: contratante, artistaId: artista, origem: 'admin', contratacaoId: null });
  return { auth, store, id, contratante, artista };
}

test('falso: seq, duplicata, ponteiros, não lidas e histórico iguais ao SQL', async () => {
  const { store, id, contratante, artista } = await cenario();
  const clienteId = randomUUID();
  const a = await store.enviar({ conversaId: id, autorId: artista, clienteId, texto: 'a', anexoId: null });
  const b = await store.enviar({ conversaId: id, autorId: artista, clienteId, texto: 'a', anexoId: null });
  assert.ok(a.ok && b.ok && b.duplicada && a.mensagem.id === b.mensagem.id && a.mensagem.seq === 1);
  await store.enviar({ conversaId: id, autorId: artista, clienteId: randomUUID(), texto: 'b', anexoId: null });
  assert.deepEqual(await store.avancarPonteiros({ conversaId: id, usuarioId: contratante, ateSeq: 99, lida: true }),
    { mudou: true, entregueAte: 2, lidaAte: 2, contraparteId: artista });
  assert.equal((await store.listarConversas(contratante, null, 30))[0]?.conversa.naoLidas, 0);
  assert.deepEqual((await store.listarMensagens(id, contratante, { antes: 2, limite: 5 }))?.map(m => m.seq), [1]);
  assert.equal(await store.listarMensagens(id, randomUUID(), { limite: 5 }), null);
  assert.equal((await store.criarConversa({ contratanteId: contratante, artistaId: artista, origem: 'admin', contratacaoId: null })).criada, false);
});

test('falso: contraparte inativa e anexo de outro autor', async () => {
  const { auth, store, id, contratante, artista } = await cenario();
  const { id: anexo } = await store.criarAnexo({ conversaId: id, autorId: artista, mime: 'application/pdf', tamanho: 1, nome: 'a.pdf', chave: randomUUID() });
  await store.marcarAnexoPronto(anexo, artista, 1);
  assert.deepEqual(await store.enviar({ conversaId: id, autorId: contratante, clienteId: randomUUID(), texto: null, anexoId: anexo }), { ok: false, motivo: 'anexo_invalido' });
  auth.usuarioPorId(artista)!.ativo = false;
  assert.deepEqual(await store.enviar({ conversaId: id, autorId: contratante, clienteId: randomUUID(), texto: 'x', anexoId: null }), { ok: false, motivo: 'contraparte_inativa' });
});
```

- [ ] **Passo 3:** Run `cd backend; node --import tsx --test test/fakes-chat.test.ts`. Esperado: PASS. (`usuarioPorId` do falso de auth devolve o objeto interno, por isso `ativo = false` tem efeito. Se a implementação atual devolver cópia, use `auth.desativar(email)` no lugar.)

### Tarefa 13: `chat/servico.ts` — estrutura e `garantirConversa`

**Arquivos:** Criar `backend/src/chat/servico.ts`. Teste `backend/test/chat-servico.test.ts`.

- [ ] **Passo 1: Teste que falha** (cria o arquivo de teste, que as Tarefas 14–16 ampliam)

```ts
// backend/test/chat-servico.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { criarArmazenamentoLocal } from '../src/portfolio/armazenamento.js';
import { criarChatServico } from '../src/chat/servico.js';
import { criarStoreFalso } from './fakes.js';
import { criarChatStoreFalso } from './fakes-chat.js';

async function montar() {
  const auth = criarStoreFalso();
  const novo = async (papel: 'artista' | 'contratante' | 'admin', email = `${randomUUID()}@t.example`) =>
    (await auth.criarUsuario({ nome: 'Pessoa ' + papel, email, senhaHash: 'h', papel }))!.id;
  const store = criarChatStoreFalso(auth);
  const armazenamento = criarArmazenamentoLocal(await mkdtemp(join(tmpdir(), 'chat-')));
  let limpezas = 0;
  const servico = criarChatServico({ store, armazenamento, limparMetadados: async dados => { limpezas++; return Buffer.concat([dados, Buffer.from('-limpo')]); } });
  const contratante = await novo('contratante', 'carla@t.example'); const artista = await novo('artista', 'ana@t.example');
  const garantida = await servico.garantirConversa({ contratanteId: contratante, artistaId: artista, origem: 'admin' });
  assert.ok(garantida.ok);
  return { auth, store, servico, armazenamento, novo, contratante, artista, conversaId: garantida.conversaId, limpezas: () => limpezas };
}

test('garantirConversa: idempotente; papéis, atividade e mesmo usuário conferidos', async () => {
  const t = await montar();
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: t.contratante, artistaId: t.artista, origem: 'contratacao', contratacaoId: randomUUID() }),
    { ok: true, conversaId: t.conversaId, criada: false });
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: t.artista, artistaId: t.contratante, origem: 'admin' }), { ok: false, motivo: 'papel_invalido' });
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: await t.novo('admin'), artistaId: t.artista, origem: 'admin' }), { ok: false, motivo: 'papel_invalido' });
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: t.contratante, artistaId: t.contratante, origem: 'admin' }), { ok: false, motivo: 'mesmo_usuario' });
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: randomUUID(), artistaId: t.artista, origem: 'admin' }), { ok: false, motivo: 'nao_encontrado' });
  const inativo = await t.novo('artista'); t.auth.usuarioPorId(inativo)!.ativo = false;
  assert.deepEqual(await t.servico.garantirConversa({ contratanteId: t.contratante, artistaId: inativo, origem: 'admin' }), { ok: false, motivo: 'inativo' });
  assert.deepEqual(await t.servico.garantirConversaPorEmail('CARLA@t.example', 'ana@t.example'), { ok: true, conversaId: t.conversaId, criada: false });
  assert.deepEqual(await t.servico.garantirConversaPorEmail('ninguem@t.example', 'ana@t.example'), { ok: false, motivo: 'nao_encontrado' });
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts`. Esperado: FAIL (módulo inexistente).

- [ ] **Passo 3: Implementar a estrutura do serviço e `garantirConversa`**

```ts
// backend/src/chat/servico.ts
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ArquivoGrandeDemais, type Armazenamento } from '../portfolio/armazenamento.js';
import { BYTES_DE_ASSINATURA } from '../portfolio/formatos.js';
import { bytesConferem, ehImagem, higienizarNome, LIMITE_ANEXO_BYTES, type MimeImagemAnexo } from './anexos.js';
import { normalizarTexto } from './texto.js';
import type { ChatServico, ChatStore, CursorConversas } from './tipos.js';

/** Anexo pedido e não publicado em 1 h é apagado (mesma regra do portfólio). */
export const ANEXO_PENDENTE_EXPIRA_MS = 60 * 60 * 1000;
export const CONVERSAS_POR_PAGINA = 30;

interface Dependencias {
  store: ChatStore;
  armazenamento: Armazenamento;
  limparMetadados: (dados: Buffer, mime: MimeImagemAnexo) => Promise<Buffer>;
  relogio?: () => Date;
}

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;
const CursorSchema = z.tuple([z.string().regex(TIMESTAMP), z.uuid()]);
const codificarCursor = (c: CursorConversas) => Buffer.from(JSON.stringify([c.em, c.id]), 'utf8').toString('base64url');
function decodificarCursor(texto: string): CursorConversas | null {
  try {
    const r = CursorSchema.safeParse(JSON.parse(Buffer.from(texto, 'base64url').toString('utf8')));
    return r.success ? { em: r.data[0], id: r.data[1] } : null;
  } catch { return null; }
}

/** Único lugar das regras do chat (Spec §5). As garantias de concorrência ficam no store (transação + UNIQUE). */
export function criarChatServico({ store, armazenamento, limparMetadados, relogio = () => new Date() }: Dependencias): ChatServico {
  /** Um envio de arquivo por anexo neste processo: dois PUT simultâneos gravariam a mesma chave. */
  const recebendo = new Set<string>();

  const servico: ChatServico = {
    async garantirConversa(d) {
      if (d.contratanteId === d.artistaId) return { ok: false, motivo: 'mesmo_usuario' };
      const [contratante, artista] = await Promise.all([store.usuarioPorId(d.contratanteId), store.usuarioPorId(d.artistaId)]);
      if (!contratante || !artista) return { ok: false, motivo: 'nao_encontrado' };
      if (contratante.papel !== 'contratante' || artista.papel !== 'artista') return { ok: false, motivo: 'papel_invalido' };
      if (!contratante.ativo || !artista.ativo) return { ok: false, motivo: 'inativo' };
      const r = await store.criarConversa({ contratanteId: d.contratanteId, artistaId: d.artistaId, origem: d.origem, contratacaoId: d.contratacaoId ?? null });
      return { ok: true, conversaId: r.id, criada: r.criada };
    },

    async garantirConversaPorEmail(emailContratante, emailArtista) {
      const normalizar = (e: string) => e.trim().toLowerCase();
      const [c, a] = await Promise.all([store.usuarioPorEmail(normalizar(emailContratante)), store.usuarioPorEmail(normalizar(emailArtista))]);
      if (!c || !a) return { ok: false, motivo: 'nao_encontrado' };
      return servico.garantirConversa({ contratanteId: c.id, artistaId: a.id, origem: 'admin' });
    },

    // Os métodos das Tarefas 14 a 16 entram aqui.
  } as ChatServico;
  return servico;
}
```
O `as ChatServico` é temporário enquanto o objeto está incompleto. **Remova-o na Tarefa 16** (o Revisor confere). Até lá, o `typecheck` passa por causa dele.

- [ ] **Passo 4:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts`. Esperado: PASS.

### Tarefa 14: Serviço — `enviar`, `avancarPonteiros`, participação

**Arquivos:** Modificar `backend/src/chat/servico.ts`. Teste: acrescentar em `backend/test/chat-servico.test.ts`.

- [ ] **Passo 1: Testes que falham**

```ts
test('enviar: normaliza texto, recusa vazio/longo, duplicata e não participante', async () => {
  const t = await montar();
  const clienteId = randomUUID();
  const r = await t.servico.enviar(t.contratante, { clienteId, conversaId: t.conversaId, texto: '  Olá\r\n' });
  assert.ok(r.ok);
  assert.equal(r.mensagem.texto, 'Olá');
  assert.equal(r.contraparteId, t.artista);
  const d = await t.servico.enviar(t.contratante, { clienteId, conversaId: t.conversaId, texto: '  Olá\r\n' });
  assert.ok(d.ok && d.duplicada && d.mensagem.id === r.mensagem.id);
  assert.deepEqual(await t.servico.enviar(t.contratante, { clienteId: randomUUID(), conversaId: t.conversaId, texto: ' \n ' }), { ok: false, erro: 'texto_vazio' });
  assert.deepEqual(await t.servico.enviar(t.contratante, { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'a'.repeat(4001) }), { ok: false, erro: 'texto_longo' });
  assert.deepEqual(await t.servico.enviar(await t.novo('contratante'), { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'x' }), { ok: false, erro: 'conversa_inexistente' });
  t.auth.usuarioPorId(t.artista)!.ativo = false;
  assert.deepEqual(await t.servico.enviar(t.contratante, { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'x' }), { ok: false, erro: 'contraparte_inativa' });
});

test('avancarPonteiros e participacao(ões)', async () => {
  const t = await montar();
  await t.servico.enviar(t.artista, { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'oi' });
  assert.deepEqual(await t.servico.avancarPonteiros(t.contratante, { conversaId: t.conversaId, ateSeq: 5 }, false),
    { ok: true, mudou: true, entregueAte: 1, lidaAte: 0, contraparteId: t.artista });
  assert.deepEqual(await t.servico.avancarPonteiros(await t.novo('artista'), { conversaId: t.conversaId, ateSeq: 1 }, true), { ok: false, erro: 'conversa_inexistente' });
  assert.equal((await t.servico.participacao(t.conversaId, t.artista))?.contraparteId, t.contratante);
  assert.deepEqual((await t.servico.participacoes(t.contratante)).map(p => p.conversaId), [t.conversaId]);
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts`. Esperado: FAIL (`servico.enviar is not a function`).

- [ ] **Passo 3: Implementar** (dentro do objeto `servico`, no lugar do comentário)

```ts
    async enviar(autorId, dados) {
      let texto: string | null = null;
      if ('texto' in dados) {
        const t = normalizarTexto(dados.texto);
        if (!t.ok) return { ok: false, erro: t.erro };
        texto = t.texto;
      }
      const r = await store.enviar({ conversaId: dados.conversaId, autorId, clienteId: dados.clienteId, texto, anexoId: 'anexoId' in dados ? dados.anexoId : null });
      return r.ok ? r : { ok: false, erro: r.motivo };
    },

    async avancarPonteiros(usuarioId, dados, lida) {
      const r = await store.avancarPonteiros({ conversaId: dados.conversaId, usuarioId, ateSeq: dados.ateSeq, lida });
      return r ? { ok: true, ...r } : { ok: false, erro: 'conversa_inexistente' };
    },

    participacao: (conversaId, usuarioId) => store.participacao(conversaId, usuarioId),
    participacoes: usuarioId => store.participacoes(usuarioId),

    // Os métodos das Tarefas 15 e 16 entram aqui.
```

- [ ] **Passo 4:** Run o mesmo comando. Esperado: PASS.

### Tarefa 15: Serviço — listagens com cursor

**Arquivos:** Modificar `backend/src/chat/servico.ts`. Teste: acrescentar em `backend/test/chat-servico.test.ts`.

- [ ] **Passo 1: Testes que falham**

```ts
test('listarConversas: página de 30, cursor opaco, cursor inválido => null', async () => {
  const t = await montar();
  for (let i = 0; i < 31; i++) {
    const r = await t.servico.garantirConversa({ contratanteId: t.contratante, artistaId: await t.novo('artista'), origem: 'admin' });
    assert.ok(r.ok);
  }
  const p1 = await t.servico.listarConversas(t.contratante, undefined);
  assert.equal(p1?.conversas.length, 30);
  assert.ok(p1?.proximo);
  const p2 = await t.servico.listarConversas(t.contratante, p1.proximo);
  assert.equal(p2?.conversas.length, 2);
  assert.equal(p2?.proximo, null);
  assert.equal(new Set([...p1.conversas, ...p2!.conversas].map(c => c.id)).size, 32);
  for (const ruim of ['', 'xx', Buffer.from('["2026-01-01","nao-uuid"]').toString('base64url')]) assert.equal(await t.servico.listarConversas(t.contratante, ruim), null);
});

test('listarMensagens: participante vê; outro recebe null', async () => {
  const t = await montar();
  for (let i = 0; i < 3; i++) await t.servico.enviar(t.artista, { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'm' + i });
  assert.deepEqual((await t.servico.listarMensagens(t.contratante, t.conversaId, { depois: 1, limite: 50 }))?.map(m => m.seq), [2, 3]);
  assert.equal(await t.servico.listarMensagens(await t.novo('contratante'), t.conversaId, { limite: 50 }), null);
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: Implementar**

```ts
    async listarConversas(usuarioId, cursor) {
      const antes = cursor === undefined ? null : decodificarCursor(cursor);
      if (cursor !== undefined && !antes) return null;
      const itens = await store.listarConversas(usuarioId, antes, CONVERSAS_POR_PAGINA + 1);
      const pagina = itens.slice(0, CONVERSAS_POR_PAGINA);
      const ultimo = pagina.at(-1);
      return { conversas: pagina.map(i => i.conversa), proximo: itens.length > CONVERSAS_POR_PAGINA && ultimo ? codificarCursor(ultimo.cursor) : null };
    },

    listarMensagens: (usuarioId, conversaId, consulta) => store.listarMensagens(conversaId, usuarioId, consulta),

    // Os métodos da Tarefa 16 entram aqui.
```

- [ ] **Passo 4:** Run o mesmo comando. Esperado: PASS.

### Tarefa 16: Serviço — anexos (pedir, receber, abrir)

**Arquivos:** Modificar `backend/src/chat/servico.ts`. Teste: acrescentar em `backend/test/chat-servico.test.ts`.

- [ ] **Passo 1: Testes que falham**

```ts
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const fluxo = (b: Buffer) => Readable.from([b]);

test('anexos: pedido, envio validado, imagem limpa, PDF intacto, publicação e leitura', async () => {
  const t = await montar();
  const pedido = await t.servico.pedirAnexo(t.artista, t.conversaId, { mime: 'image/png', tamanho: PNG.length, nome: '../foto.exe' });
  assert.ok(pedido.ok);
  assert.equal((await t.store.anexoDoAutor(pedido.id, t.artista))?.nome, 'foto.png');
  assert.equal(await t.servico.receberArquivo(t.contratante, pedido.id, fluxo(PNG)), 'nao_encontrado');
  assert.equal(await t.servico.receberArquivo(t.artista, pedido.id, fluxo(PNG)), 'ok');
  assert.equal(t.limpezas(), 1);
  assert.equal(await t.servico.receberArquivo(t.artista, pedido.id, fluxo(PNG)), 'estado');
  assert.equal(await t.servico.abrirAnexo(t.contratante, pedido.id), null); // pronto: só o autor
  assert.ok(await t.servico.abrirAnexo(t.artista, pedido.id));
  const env = await t.servico.enviar(t.artista, { clienteId: randomUUID(), conversaId: t.conversaId, anexoId: pedido.id });
  assert.ok(env.ok && env.mensagem.anexo?.nome === 'foto.png' && env.mensagem.anexo.tamanho === PNG.length + 6);
  assert.ok(await t.servico.abrirAnexo(t.contratante, pedido.id));
  assert.equal(await t.servico.abrirAnexo(await t.novo('contratante'), pedido.id), null);

  const pdf = await t.servico.pedirAnexo(t.contratante, t.conversaId, { mime: 'application/pdf', tamanho: 9, nome: 'rider.pdf' });
  assert.ok(pdf.ok);
  assert.equal(await t.servico.receberArquivo(t.contratante, pdf.id, fluxo(Buffer.from('%PDF-1.7\n'))), 'ok');
  assert.equal(t.limpezas(), 1); // PDF não passa pelo sharp
});

test('anexos: tipo trocado, maior que o declarado, imagem inválida, conversa alheia e contraparte inativa', async () => {
  const t = await montar();
  const pedir = async (mime: 'image/png' | 'application/pdf', tamanho = 100) => {
    const p = await t.servico.pedirAnexo(t.artista, t.conversaId, { mime, tamanho, nome: 'x' }); assert.ok(p.ok); return p.id;
  };
  assert.equal(await t.servico.receberArquivo(t.artista, await pedir('application/pdf'), fluxo(PNG)), 'tipo_diferente');
  assert.equal(await t.servico.receberArquivo(t.artista, await pedir('image/png', 5), fluxo(PNG)), 'grande_demais');
  const ruim = criarChatServico({ store: t.store, armazenamento: t.armazenamento, limparMetadados: async () => { throw new Error('imagem inválida'); } });
  assert.equal(await ruim.receberArquivo(t.artista, await pedir('image/png'), fluxo(PNG)), 'conteudo_invalido');
  assert.deepEqual(await t.servico.pedirAnexo(await t.novo('artista'), t.conversaId, { mime: 'image/png', tamanho: 1, nome: 'x' }), { ok: false, motivo: 'conversa_inexistente' });
  t.auth.usuarioPorId(t.contratante)!.ativo = false;
  assert.deepEqual(await t.servico.pedirAnexo(t.artista, t.conversaId, { mime: 'image/png', tamanho: 1, nome: 'x' }), { ok: false, motivo: 'contraparte_inativa' });
});

test('anexos: pedido limpa vencidos (linhas e arquivos)', async () => {
  let agora = new Date('2026-12-02T10:00:00Z');
  const t = await montar();
  const servico = criarChatServico({ store: t.store, armazenamento: t.armazenamento, limparMetadados: async d => d, relogio: () => agora });
  const p = await servico.pedirAnexo(t.artista, t.conversaId, { mime: 'application/pdf', tamanho: 9, nome: 'a' });
  assert.ok(p.ok);
  await servico.receberArquivo(t.artista, p.id, fluxo(Buffer.from('%PDF-1.7\n')));
  const chave = (await t.store.anexoDoAutor(p.id, t.artista))!.chave;
  agora = new Date('2030-01-01T00:00:00Z'); // o falso usa relógio próprio em 2026; tudo vira vencido
  await servico.pedirAnexo(t.artista, t.conversaId, { mime: 'application/pdf', tamanho: 9, nome: 'b' });
  assert.equal(await t.store.anexoDoAutor(p.id, t.artista), null);
  assert.equal(await t.armazenamento.inspecionar(chave, 1), null);
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: Implementar** (no lugar do comentário). **Remova o `as ChatServico`** do fim do objeto.

```ts
    async pedirAnexo(usuarioId, conversaId, d) {
      const vencidas = await store.limparAnexosVencidos(new Date(relogio().getTime() - ANEXO_PENDENTE_EXPIRA_MS));
      await Promise.all(vencidas.map(chave => armazenamento.apagar(chave)));
      const participacao = await store.participacao(conversaId, usuarioId);
      if (!participacao) return { ok: false, motivo: 'conversa_inexistente' };
      if (!participacao.contraparteAtiva) return { ok: false, motivo: 'contraparte_inativa' };
      const { id } = await store.criarAnexo({ conversaId, autorId: usuarioId, mime: d.mime, tamanho: d.tamanho, nome: higienizarNome(d.nome, d.mime), chave: randomUUID() });
      return { ok: true, id };
    },

    async receberArquivo(usuarioId, id, origem) {
      const anexo = await store.anexoDoAutor(id, usuarioId);
      if (!anexo) return 'nao_encontrado';
      if (anexo.status !== 'pendente' || recebendo.has(id)) return 'estado';
      recebendo.add(id);
      try {
        try { await armazenamento.gravar(anexo.chave, origem, anexo.tamanho); }
        catch (erro) { if (erro instanceof ArquivoGrandeDemais) return 'grande_demais'; throw erro; }
        const descartar = async (resultado: 'tipo_diferente' | 'conteudo_invalido' | 'grande_demais' | 'estado') => { await armazenamento.apagar(anexo.chave); return resultado; };
        const visto = await armazenamento.inspecionar(anexo.chave, BYTES_DE_ASSINATURA);
        if (!visto || !bytesConferem(anexo.mime, visto.inicio)) return descartar('tipo_diferente');
        let tamanho = visto.tamanho;
        if (ehImagem(anexo.mime)) {
          let limpo: Buffer;
          try { limpo = await limparMetadados(await armazenamento.lerTudo(anexo.chave), anexo.mime); }
          catch { return descartar('conteudo_invalido'); }
          if (limpo.length > LIMITE_ANEXO_BYTES) return descartar('grande_demais');
          await armazenamento.substituir(anexo.chave, limpo);
          tamanho = limpo.length;
        }
        if (!await store.marcarAnexoPronto(id, usuarioId, tamanho)) return descartar('estado');
        return 'ok';
      } finally {
        recebendo.delete(id);
      }
    },

    abrirAnexo: (usuarioId, id) => store.anexoParaLeitura(id, usuarioId),
```

- [ ] **Passo 4:** Run `cd backend; node --import tsx --test test/chat-servico.test.ts; npm run typecheck`. Esperado: todos PASS. O typecheck limpo **sem** o `as ChatServico`.

**Fim da E4:** `cd backend; npm run typecheck; npm test`. O Revisor confere a paridade entre `fakes-chat.ts` e `store.ts`, e que nenhuma regra do chat foi parar em `rotas.ts` ou `socket.ts`.

---

## E5 — Tempo real (Socket.IO)

### Tarefa 17: Dependências e `chat/presenca.ts`

**Arquivos:**
- Modificar: `backend/package.json`, `backend/package-lock.json` (via npm)
- Criar: `backend/src/chat/presenca.ts`
- Teste: `backend/test/chat-presenca.test.ts`

- [ ] **Passo 1: Instalar e conferir o `ws`**

```bash
cd backend
npm install socket.io@^4.8.4
npm install --save-dev socket.io-client@^4.8.4
npm ls ws
```
Esperado: `npm ls ws` lista `ws@8.23.x` (ou maior) sob `engine.io` e `engine.io-client`. **Nenhuma versão menor que 8.23.0.** Se aparecer, pare e reporte.

- [ ] **Passo 2: Teste que falha**

```ts
// backend/test/chat-presenca.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { criarPresenca } from '../src/chat/presenca.js';

function relogioManual() {
  const pendentes: Array<{ fn: () => void; cancelado: boolean }> = [];
  return {
    agendar: (fn: () => void) => { const p = { fn, cancelado: false }; pendentes.push(p); return () => { p.cancelado = true; }; },
    disparar: () => { for (const p of pendentes.splice(0)) if (!p.cancelado) p.fn(); },
  };
}

test('online na 1ª conexão; offline só depois da tolerância; reconexão dentro dela não gera evento', () => {
  const r = relogioManual(); const eventos: string[] = [];
  const p = criarPresenca({ maxAbas: 5, atrasoOfflineMs: 10_000, agendar: r.agendar, aoMudar: (u, on) => eventos.push(`${u}:${on}`) });
  p.entrar('a', 's1'); p.entrar('a', 's2');
  assert.deepEqual(eventos, ['a:true']);
  p.sair('a', 's1'); p.sair('a', 's2');
  assert.equal(p.online('a'), true); // na tolerância
  p.entrar('a', 's3'); r.disparar();
  assert.deepEqual(eventos, ['a:true']);
  p.sair('a', 's3'); r.disparar();
  assert.deepEqual(eventos, ['a:true', 'a:false']);
  assert.equal(p.online('a'), false);
});

test('a 6ª aba devolve a mais antiga como excedente; contagem', () => {
  const p = criarPresenca({ maxAbas: 5, aoMudar: () => {} });
  for (let i = 1; i <= 5; i++) assert.deepEqual(p.entrar('a', 's' + i).excedentes, []);
  assert.deepEqual(p.entrar('a', 's6').excedentes, ['s1']);
  p.entrar('b', 'x1');
  assert.deepEqual(p.quantos(), { sockets: 7, usuarios: 2 });
  p.fechar();
});
```

- [ ] **Passo 3:** Run `cd backend; node --import tsx --test test/chat-presenca.test.ts`. Esperado: FAIL.

- [ ] **Passo 4: Implementar**

```ts
// backend/src/chat/presenca.ts
/** Sockets por usuário (ordem de chegada), limite de abas e transições online/offline com tolerância. Só memória. */
export interface Presenca {
  /** Registra o socket. Devolve os sockets mais antigos que passaram do limite de abas (para encerrar). */
  entrar(usuarioId: string, socketId: string): { excedentes: string[] };
  sair(usuarioId: string, socketId: string): void;
  /** Online = tem socket, ou está na tolerância antes de virar offline. */
  online(usuarioId: string): boolean;
  quantos(): { sockets: number; usuarios: number };
  fechar(): void;
}

interface Opcoes {
  aoMudar: (usuarioId: string, online: boolean) => void;
  maxAbas?: number;
  atrasoOfflineMs?: number;
  agendar?: (fn: () => void, ms: number) => () => void;
}

const agendarPadrao = (fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref(); return () => clearTimeout(t); };

export function criarPresenca({ aoMudar, maxAbas = 5, atrasoOfflineMs = 10_000, agendar = agendarPadrao }: Opcoes): Presenca {
  const sockets = new Map<string, string[]>();
  const saindo = new Map<string, () => void>();
  return {
    entrar(usuarioId, socketId) {
      const cancelar = saindo.get(usuarioId);
      if (cancelar) { cancelar(); saindo.delete(usuarioId); }
      const lista = sockets.get(usuarioId) ?? [];
      const estavaOnline = lista.length > 0 || !!cancelar;
      lista.push(socketId);
      sockets.set(usuarioId, lista);
      if (!estavaOnline) aoMudar(usuarioId, true);
      return { excedentes: lista.length > maxAbas ? lista.slice(0, lista.length - maxAbas) : [] };
    },
    sair(usuarioId, socketId) {
      const lista = (sockets.get(usuarioId) ?? []).filter(id => id !== socketId);
      if (lista.length) { sockets.set(usuarioId, lista); return; }
      sockets.delete(usuarioId);
      if (saindo.has(usuarioId)) return;
      saindo.set(usuarioId, agendar(() => { saindo.delete(usuarioId); aoMudar(usuarioId, false); }, atrasoOfflineMs));
    },
    online: usuarioId => sockets.has(usuarioId) || saindo.has(usuarioId),
    quantos: () => ({ sockets: [...sockets.values()].reduce((n, l) => n + l.length, 0), usuarios: sockets.size }),
    fechar() { for (const cancelar of saindo.values()) cancelar(); saindo.clear(); sockets.clear(); },
  };
}
```

- [ ] **Passo 5:** Run o mesmo comando. Esperado: PASS.

### Tarefa 18: `chat/socket.ts` — configuração e handshake

**Arquivos:**
- Criar: `backend/src/chat/socket.ts`
- Criar: `backend/test/chat-socket.test.ts` (as Tarefas 19 a 22 ampliam)

- [ ] **Passo 1: Escrever o teste com o ambiente (servidor `node:http`, auth real com store falso, `socket.io-client`)**

```ts
// backend/test/chat-socket.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { io as ioCliente, type Socket as ClienteSocket } from 'socket.io-client';
import { criarLimitador } from '../src/auth/limites.js';
import { criarAuthServico } from '../src/auth/servico.js';
import { criarSenhas } from '../src/auth/senhas.js';
import type { AuthHttp } from '../src/auth/tipos.js';
import { criarChatServico } from '../src/chat/servico.js';
import { criarSocketChat, type OpcoesSocketChat } from '../src/chat/socket.js';
import { criarArmazenamentoLocal } from '../src/portfolio/armazenamento.js';
import { criarStoreFalso } from './fakes.js';
import { criarChatStoreFalso } from './fakes-chat.js';

const ORIGEM = 'https://localhost:3000';
type Extras = Partial<Omit<OpcoesSocketChat, 'auth' | 'servico' | 'origemPublica'>> & { decorarAuth?: (a: AuthHttp) => AuthHttp; checagemMs?: number };

async function iniciar(extras: Extras = {}) {
  const authStore = criarStoreFalso();
  const authReal = criarAuthServico({ store: authStore, senhas: criarSenhas(Buffer.alloc(32, 7), { memoryCost: 1024, timeCost: 1, parallelism: 1 }) });
  const auth = extras.decorarAuth ? extras.decorarAuth(authReal) : authReal;
  const servico = criarChatServico({ store: criarChatStoreFalso(authStore), armazenamento: criarArmazenamentoLocal(await mkdtemp(join(tmpdir(), 'chat-sock-'))), limparMetadados: async d => d });
  const server = createServer({ connectionsCheckingInterval: extras.checagemMs ?? 30_000 });
  const chat = criarSocketChat(server, { auth, servico, origemPublica: ORIGEM, revalidacao: { baseMs: 60_000, jitterMs: 0 }, ...extras });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const clientes: ClienteSocket[] = [];
  const registrar = async (tipo: 'artista' | 'contratante') => {
    const r = await authReal.registrar({ nome: 'Pessoa ' + tipo, email: `${randomUUID()}@t.example`, senha: 'senha-forte-123', tipo }, { ip: '127.0.0.1', userAgent: 't' });
    assert.ok(r.ok);
    return { id: r.usuario.id, token: r.token, cookie: `__Host-primeshow_sessao=${r.token}` };
  };
  const conectar = (cookie?: string, op: { origin?: string; auth?: object; antes?: (c: ClienteSocket) => void } = {}) => new Promise<{ c: ClienteSocket; erro?: string }>(resolve => {
    const c = ioCliente(url, { path: '/chat/socket.io', transports: ['websocket'], reconnection: false, forceNew: true,
      auth: op.auth ?? { versao: 1 }, extraHeaders: { origin: op.origin ?? ORIGEM, ...(cookie ? { cookie } : {}) } });
    clientes.push(c);
    op.antes?.(c); // listeners registrados antes de qualquer pacote chegar
    c.once('connect', () => resolve({ c }));
    c.once('connect_error', e => resolve({ c, erro: e.message }));
  });
  /** Par contratante/artista com conversa, os dois conectados. */
  const par = async () => {
    const contratante = await registrar('contratante'); const artista = await registrar('artista');
    const g = await servico.garantirConversa({ contratanteId: contratante.id, artistaId: artista.id, origem: 'admin' });
    assert.ok(g.ok);
    const cc = await conectar(contratante.cookie); const ca = await conectar(artista.cookie);
    assert.equal(cc.erro, undefined); assert.equal(ca.erro, undefined);
    return { contratante, artista, conversaId: g.conversaId, cc: cc.c, ca: ca.c };
  };
  const fechar = async () => { for (const c of clientes) c.close(); await chat.fechar(); };
  return { authReal, authStore, servico, chat, server, url, registrar, conectar, par, fechar };
}

/** Próximo `evento` em até `ms`, ou rejeita. */
const esperar = <T = unknown>(c: ClienteSocket, evento: string, ms = 2000) => new Promise<T>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`sem ${evento} em ${ms} ms`)), ms);
  c.once(evento, (dado: T) => { clearTimeout(t); resolve(dado); });
});
/** true se `evento` NÃO chegar em `ms`. */
const nenhum = (c: ClienteSocket, evento: string, ms = 300) => new Promise<boolean>(resolve => {
  const ouvir = () => { clearTimeout(t); resolve(false); };
  const t = setTimeout(() => { c.off(evento, ouvir); resolve(true); }, ms);
  c.once(evento, ouvir);
});
const pausa = (ms: number) => new Promise(r => setTimeout(r, ms));

test('handshake: Origin, cookie, versão, papel e polling', async () => {
  const t = await iniciar();
  try {
    const u = await t.registrar('contratante');
    assert.equal((await t.conectar(u.cookie)).erro, undefined);
    assert.ok((await t.conectar(u.cookie, { origin: 'https://evil.example' })).erro);
    assert.equal((await t.conectar(undefined)).erro, 'nao_autorizado');
    assert.equal((await t.conectar('__Host-primeshow_sessao=' + 'x'.repeat(43))).erro, 'nao_autorizado');
    assert.equal((await t.conectar(u.cookie, { auth: { versao: 2 } })).erro, 'versao');
    assert.equal((await t.conectar(u.cookie, { auth: {} })).erro, 'versao');
    await t.authReal.criarAdmin({ nome: 'Admin', email: 'adm@t.example', senha: 'senha-admin-123' });
    const adm = await t.authReal.entrar({ email: 'adm@t.example', senha: 'senha-admin-123' }, { ip: '127.0.0.1', userAgent: 't' });
    assert.ok(adm.ok);
    assert.equal((await t.conectar('__Host-primeshow_sessao=' + adm.token)).erro, 'acesso_restrito');
    const polling = await fetch(t.url + '/chat/socket.io?EIO=4&transport=polling', { headers: { origin: ORIGEM } });
    assert.equal(polling.status, 400);
  } finally { await t.fechar(); }
});

test('handshake: limite por IP e teto global de sockets', async () => {
  const t = await iniciar({ limiteHandshakes: criarLimitador(2, 60_000) });
  try {
    const u = await t.registrar('artista');
    assert.equal((await t.conectar(u.cookie)).erro, undefined);
    assert.equal((await t.conectar(u.cookie)).erro, undefined);
    assert.ok((await t.conectar(u.cookie)).erro);
  } finally { await t.fechar(); }
  const t2 = await iniciar({ maxSockets: 1 });
  try {
    const u = await t2.registrar('artista');
    assert.equal((await t2.conectar(u.cookie)).erro, undefined);
    assert.ok((await t2.conectar(u.cookie)).erro);
  } finally { await t2.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts`. Esperado: FAIL (módulo `chat/socket.js` inexistente).

- [ ] **Passo 3: Implementar `socket.ts` completo**

O módulo é uma unidade de integração (handshake, despachante, sessão, presença, backpressure e log compartilham o estado do socket). Por isso ele entra inteiro aqui, e as Tarefas 19 a 22 o verificam por grupos de comportamento (PD8). **Se a Tarefa 1 decidiu a alternativa B**, a opção `backpressure` passa a ter o padrão `null` e a varredura nunca é criada.

```ts
// backend/src/chat/socket.ts
import type { Server as HttpServer } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import { Server, type Socket } from 'socket.io';
import { criarLimitador, type Limitador } from '../auth/limites.js';
import { chaveDeLimite, ipDoCliente } from '../auth/rotas.js';
import { lerToken } from '../auth/tokens.js';
import type { AuthHttp, UsuarioPublico } from '../auth/tipos.js';
import { criarPresenca } from './presenca.js';
import {
  EVENTOS_COM_ACK, HandshakeSchema, ehEventoConhecido, validarEvento,
  type AckEnviar, type AckSimples, type EventoValido, type EventosDoCliente, type EventosDoServidor, type MotivoEncerramento,
} from './protocolo.js';
import type { ChatServico } from './tipos.js';

export const CAMINHO_SOCKET = '/chat/socket.io';
const TOQUE_MS = 60_000;
const DIGITANDO_MS = 2_000;
const MAX_DIGITANDO_MAPA = 100;

interface Janela { inicio: number; total: number }
export interface DadosDoSocket {
  usuario: UsuarioPublico; token: string; ultimoToque: number;
  pacotes: Janela; invalidos: Janela;
  digitando: Map<string, number>;
  /** conversaId -> contraparteId (cache de participação para digitando). */
  contrapartes: Map<string, string>;
}
type ServidorChat = Server<EventosDoCliente, EventosDoServidor, Record<string, never>, DadosDoSocket>;
type SocketChat = Socket<EventosDoCliente, EventosDoServidor, Record<string, never>, DadosDoSocket>;

export interface Contadores {
  mensagens: number;
  recusas: { handshake: number; limite: number; validacao: number };
  encerradas: Record<MotivoEncerramento, number>;
}

export interface OpcoesSocketChat {
  auth: AuthHttp;
  servico: ChatServico;
  origemPublica: string;
  segredoProxy?: string;
  relogio?: () => number;
  revalidacao?: { baseMs: number; jitterMs: number };
  limiteHandshakes?: Limitador;
  limiteEnvios?: Limitador;
  limitePacotes?: { max: number; janelaMs: number };
  limiteInvalidos?: { max: number; janelaMs: number };
  maxSockets?: number;
  maxAbas?: number;
  atrasoOfflineMs?: number;
  /** null = alternativa B da P1 (sem varredura). */
  backpressure?: { intervaloMs: number; maxPacotes: number } | null;
  log?: (linha: string) => void;
  intervaloLogMs?: number;
}

export interface SocketChatMontado { io: ServidorChat; fechar(): Promise<void>; contadores(): Contadores }

const novosContadores = (): Contadores => ({
  mensagens: 0, recusas: { handshake: 0, limite: 0, validacao: 0 },
  encerradas: { sessao_expirada: 0, outra_aba: 0, abuso: 0, lento: 0 },
});
/** Conta na janela fixa; false quando passou do máximo. */
function contar(j: Janela, agora: number, janelaMs: number, max: number) {
  if (agora - j.inicio >= janelaMs) { j.inicio = agora; j.total = 0; }
  j.total++;
  return j.total <= max;
}

export function criarSocketChat(servidor: HttpServer | HttpsServer, o: OpcoesSocketChat): SocketChatMontado {
  const relogio = o.relogio ?? Date.now;
  const revalidacao = o.revalidacao ?? { baseMs: 50_000, jitterMs: 10_000 };
  const limiteHandshakes = o.limiteHandshakes ?? criarLimitador(30, 60_000);
  const limiteEnvios = o.limiteEnvios ?? criarLimitador(30, 60_000);
  const limitePacotes = o.limitePacotes ?? { max: 30, janelaMs: 10_000 };
  const limiteInvalidos = o.limiteInvalidos ?? { max: 5, janelaMs: 60_000 };
  const maxSockets = o.maxSockets ?? 2000;
  const backpressure = o.backpressure === undefined ? { intervaloMs: 5_000, maxPacotes: 1000 } : o.backpressure;
  const log = o.log ?? (linha => console.log(linha));
  let contadores = novosContadores();

  const io: ServidorChat = new Server(servidor, {
    path: CAMINHO_SOCKET, addTrailingSlash: false, serveClient: false, transports: ['websocket'],
    maxHttpBufferSize: 32 * 1024, perMessageDeflate: false, pingInterval: 25_000, pingTimeout: 20_000, connectTimeout: 45_000,
    allowRequest: (req, cb) => {
      // CSWSH: só o próprio site. CORS não protege WebSocket; por isso não há opção `cors`.
      if (req.headers.origin !== o.origemPublica || io.engine.clientsCount >= maxSockets) { contadores.recusas.handshake++; return cb('recusado', false); }
      const chave = chaveDeLimite(ipDoCliente(req, o.segredoProxy));
      if (limiteHandshakes.espera(chave) > 0) { contadores.recusas.handshake++; return cb('limite', false); }
      limiteHandshakes.registrar(chave); // síncrono entre checar e contar
      cb(null, true);
    },
  });

  const encerrar = (socket: SocketChat | undefined, motivo: MotivoEncerramento) => {
    if (!socket || socket.disconnected) return;
    contadores.encerradas[motivo]++;
    if (motivo === 'lento') { socket.conn.close(true); return; } // fila cheia: descarta sem tentar enviar
    socket.emit('encerrado', { motivo });
    socket.disconnect(true);
  };

  const presenca = criarPresenca({
    maxAbas: o.maxAbas, atrasoOfflineMs: o.atrasoOfflineMs,
    aoMudar: (usuarioId, online) => {
      o.servico.participacoes(usuarioId).then(ps => {
        const salas = [...new Set(ps.map(p => 'usuario:' + p.contraparteId))];
        if (salas.length) io.volatile.to(salas).emit('presenca', { usuarioId, online });
      }).catch(() => log('Chat: falha ao difundir presença.'));
    },
  });

  // Middleware do namespace: sessão (toca), versão e papel. Grava o estado do socket.
  io.use(async (socket, next) => {
    try {
      if (!HandshakeSchema.safeParse(socket.handshake.auth).success) return next(new Error('versao'));
      const token = lerToken(socket.request.headers.cookie);
      const usuario = token ? await o.auth.validarSessao(token) : null;
      if (!token || !usuario) return next(new Error('nao_autorizado'));
      if (usuario.papel !== 'artista' && usuario.papel !== 'contratante') return next(new Error('acesso_restrito'));
      const contrapartes = new Map((await o.servico.participacoes(usuario.id)).map(p => [p.conversaId, p.contraparteId] as const));
      const agora = relogio();
      socket.data = { usuario, token, ultimoToque: agora, pacotes: { inicio: agora, total: 0 }, invalidos: { inicio: agora, total: 0 }, digitando: new Map(), contrapartes };
      next();
    } catch {
      next(new Error('interno'));
    }
  });

  /** enviar/lida/recebida tocam a sessão no máximo 1x/min; sessão inválida encerra. */
  async function tocar(socket: SocketChat) {
    const agora = relogio();
    if (agora - socket.data.ultimoToque < TOQUE_MS) return;
    socket.data.ultimoToque = agora;
    if (!await o.auth.validarSessao(socket.data.token)) encerrar(socket, 'sessao_expirada');
  }

  /** Revalida sem tocar a cada base + jitter (máx. 60 s). Devolve a função que para o timer. */
  function agendarRevalidacao(socket: SocketChat) {
    let ativo = true;
    let timer: NodeJS.Timeout | undefined;
    const proximo = () => {
      timer = setTimeout(verificar, revalidacao.baseMs + Math.floor(Math.random() * revalidacao.jitterMs));
      timer.unref();
    };
    const verificar = async () => {
      try {
        const usuario = await o.auth.validarSessao(socket.data.token, { tocar: false });
        if (!ativo) return;
        if (!usuario || usuario.papel !== socket.data.usuario.papel) { encerrar(socket, 'sessao_expirada'); return; }
      } catch {
        log(`Chat: falha ao revalidar sessão (usuario=${socket.data.usuario.id}); nova tentativa no próximo ciclo.`);
      }
      if (ativo) proximo();
    };
    proximo();
    return () => { ativo = false; clearTimeout(timer); };
  }

  type Responder = (r: AckEnviar | AckSimples) => void;

  async function tratar(socket: SocketChat, ev: Exclude<EventoValido, { ok: false }>, responder: Responder | undefined) {
    const { usuario } = socket.data;
    try {
      switch (ev.nome) {
        case 'enviar': {
          const espera = limiteEnvios.espera(usuario.id);
          if (espera > 0) { contadores.recusas.limite++; responder?.({ ok: false, erro: 'limite', tenteEmSeg: espera }); return; }
          limiteEnvios.registrar(usuario.id);
          const r = await o.servico.enviar(usuario.id, ev.dados);
          if (!r.ok) { contadores.recusas.validacao++; responder?.(r); return; }
          responder?.({ ok: true, mensagem: r.mensagem, duplicada: r.duplicada });
          if (!r.duplicada) {
            contadores.mensagens++;
            socket.data.contrapartes.set(ev.dados.conversaId, r.contraparteId);
            socket.to(['usuario:' + usuario.id, 'usuario:' + r.contraparteId]).emit('mensagem', r.mensagem);
          }
          await tocar(socket);
          return;
        }
        case 'recebida':
        case 'lida': {
          const r = await o.servico.avancarPonteiros(usuario.id, ev.dados, ev.nome === 'lida');
          if (!r.ok) { responder?.(r); return; }
          responder?.({ ok: true });
          if (r.mudou) {
            socket.to(['usuario:' + usuario.id, 'usuario:' + r.contraparteId])
              .emit('leitura', { conversaId: ev.dados.conversaId, usuarioId: usuario.id, entregueAteSeq: r.entregueAte, lidaAteSeq: r.lidaAte });
          }
          await tocar(socket);
          return;
        }
        case 'digitando': {
          const { conversaId } = ev.dados;
          const agora = relogio();
          if (agora - (socket.data.digitando.get(conversaId) ?? -Infinity) < DIGITANDO_MS) return;
          if (socket.data.digitando.size >= MAX_DIGITANDO_MAPA) socket.data.digitando.clear();
          socket.data.digitando.set(conversaId, agora);
          let contraparte = socket.data.contrapartes.get(conversaId);
          if (!contraparte) {
            const p = await o.servico.participacao(conversaId, usuario.id);
            if (!p) return;
            contraparte = p.contraparteId;
            socket.data.contrapartes.set(conversaId, contraparte);
          }
          io.volatile.to('usuario:' + contraparte).emit('digitando', { conversaId, usuarioId: usuario.id });
          return;
        }
      }
    } catch {
      log(`Chat: erro no evento ${ev.nome} (usuario=${usuario.id}).`);
      responder?.({ ok: false, erro: 'interno' });
    }
  }

  /** Um único ponto de entrada para pacotes: limite por socket, schema, ack obrigatório e despacho. */
  function registrarDespachante(socket: SocketChat) {
    socket.use(([evento, ...args], _next) => {
      const agora = relogio();
      if (!contar(socket.data.pacotes, agora, limitePacotes.janelaMs, limitePacotes.max)) { encerrar(socket, 'abuso'); return; }
      const nome = String(evento);
      const exigeAck = ehEventoConhecido(nome) && EVENTOS_COM_ACK.has(nome);
      const ultimo = args.at(-1);
      // O ack é uma função criada pelo próprio Socket.IO; a assinatura é a do protocolo.
      const responder = typeof ultimo === 'function' ? (ultimo as Responder) : undefined;
      const formaOk = exigeAck ? args.length === 2 && !!responder : args.length === 1;
      const ev = formaOk ? validarEvento(nome, args[0]) : { ok: false as const };
      if (!ev.ok) {
        contadores.recusas.validacao++;
        responder?.({ ok: false, erro: 'invalido' });
        if (!contar(socket.data.invalidos, agora, limiteInvalidos.janelaMs, limiteInvalidos.max)) encerrar(socket, 'abuso');
        return;
      }
      void tratar(socket, ev, responder);
      // `_next` nunca é chamado: não há listeners por evento; o despacho é este.
    });
  }

  io.on('connection', socket => {
    const { usuario } = socket.data;
    void socket.join('usuario:' + usuario.id);
    const { excedentes } = presenca.entrar(usuario.id, socket.id);
    for (const id of excedentes) encerrar(io.sockets.sockets.get(id), 'outra_aba');
    socket.emit('presenca_inicial', { online: [...new Set(socket.data.contrapartes.values())].filter(id => presenca.online(id)) });
    registrarDespachante(socket);
    const pararRevalidacao = agendarRevalidacao(socket);
    socket.on('disconnect', () => { pararRevalidacao(); presenca.sair(usuario.id, socket.id); });
  });

  // P1 (alternativa A): derruba quem não consome a fila (writeBuffer é público no engine.io 6.6; ver Tarefa 1).
  const varredura = backpressure ? setInterval(() => {
    for (const s of io.sockets.sockets.values()) if (s.conn.writeBuffer.length > backpressure.maxPacotes) encerrar(s, 'lento');
  }, backpressure.intervaloMs) : undefined;
  varredura?.unref();

  const relatorio = setInterval(() => {
    const c = contadores; const q = presenca.quantos();
    const movimento = c.mensagens + c.recusas.handshake + c.recusas.limite + c.recusas.validacao + Object.values(c.encerradas).reduce((a, b) => a + b, 0);
    if (!movimento && !q.sockets) return;
    log(`Chat: sockets=${io.engine.clientsCount} usuarios=${q.usuarios} mensagens=${c.mensagens} recusas=${JSON.stringify(c.recusas)} encerradas=${JSON.stringify(c.encerradas)}`);
    contadores = novosContadores();
  }, o.intervaloLogMs ?? 5 * 60_000);
  relatorio.unref();

  return {
    io,
    contadores: () => structuredClone(contadores),
    fechar: () => new Promise<void>(resolve => {
      clearInterval(varredura); clearInterval(relatorio); presenca.fechar();
      // Desconecta todos os sockets e fecha o servidor HTTP(S) a que o io está acoplado.
      void io.close(() => resolve());
    }),
  };
}
```

Notas para quem implementa:
- `socket.conn.writeBuffer` e `socket.conn.close(true)`: confira os tipos em `node_modules/engine.io/build/socket.d.ts`. Se não forem públicos, a Tarefa 1 já terá levado à alternativa B. Nesse caso, remova a varredura e o ramo `'lento'` (o motivo continua no protocolo, sem uso).
- `io.close(cb)`: na 4.8, o callback recebe um erro opcional quando o servidor já estava fechado. Ignore-o.

- [ ] **Passo 4:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts; npm run typecheck`. Esperado: os 2 testes de handshake PASS; typecheck limpo.

### Tarefa 19: Socket — envio, leitura, digitando, validação e limites

**Arquivos:** Teste: acrescentar em `backend/test/chat-socket.test.ts`. Corrigir `socket.ts` só se algum teste falhar.

- [ ] **Passo 1: Escrever os testes**

```ts
test('enviar: ack com a mensagem; contraparte e outra aba recebem; quem enviou não recebe duplicada', async () => {
  const t = await iniciar();
  try {
    const p = await t.par();
    const outraAba = (await t.conectar(p.contratante.cookie)).c;
    const naContraparte = esperar<{ seq: number; texto: string }>(p.ca, 'mensagem');
    const naOutraAba = esperar(outraAba, 'mensagem');
    const semEco = nenhum(p.cc, 'mensagem', 500);
    const clienteId = randomUUID();
    const ack = await p.cc.timeout(2000).emitWithAck('enviar', { clienteId, conversaId: p.conversaId, texto: 'Olá' });
    assert.equal(ack.ok, true); assert.equal(ack.mensagem.seq, 1); assert.equal(ack.duplicada, false);
    assert.equal((await naContraparte).texto, 'Olá');
    await naOutraAba;
    assert.equal(await semEco, true);
    const sem2 = nenhum(p.ca, 'mensagem', 400);
    const dup = await p.cc.timeout(2000).emitWithAck('enviar', { clienteId, conversaId: p.conversaId, texto: 'Olá' });
    assert.equal(dup.duplicada, true); assert.equal(dup.mensagem.id, ack.mensagem.id);
    assert.equal(await sem2, true, 'duplicata não gera novo push');
  } finally { await t.fechar(); }
});

test('lida/recebida: leitura vai à contraparte; não participante recebe erro', async () => {
  const t = await iniciar();
  try {
    const p = await t.par();
    await p.ca.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.conversaId, texto: 'oi' });
    const leitura = esperar<{ lidaAteSeq: number; entregueAteSeq: number; usuarioId: string }>(p.ca, 'leitura');
    assert.deepEqual(await p.cc.timeout(2000).emitWithAck('lida', { conversaId: p.conversaId, ateSeq: 1 }), { ok: true });
    assert.deepEqual(await leitura, { conversaId: p.conversaId, usuarioId: p.contratante.id, entregueAteSeq: 1, lidaAteSeq: 1 });
    const intruso = (await t.conectar((await t.registrar('artista')).cookie)).c;
    assert.deepEqual(await intruso.timeout(2000).emitWithAck('recebida', { conversaId: p.conversaId, ateSeq: 1 }), { ok: false, erro: 'conversa_inexistente' });
  } finally { await t.fechar(); }
});

test('digitando: no máximo 1 a cada 2 s, só para a contraparte', async () => {
  const t = await iniciar();
  try {
    const p = await t.par();
    const terceiro = (await t.conectar((await t.registrar('contratante')).cookie)).c;
    let recebidos = 0; p.ca.on('digitando', () => { recebidos++; });
    const nadaNoTerceiro = nenhum(terceiro, 'digitando', 600);
    for (let i = 0; i < 5; i++) p.cc.emit('digitando', { conversaId: p.conversaId });
    await pausa(500);
    assert.equal(recebidos, 1);
    assert.equal(await nadaNoTerceiro, true);
  } finally { await t.fechar(); }
});

test('limites: 31ª mensagem no minuto (duas abas) recebe limite; texto longo; payload inválido', async () => {
  const t = await iniciar();
  try {
    const p = await t.par();
    const aba2 = (await t.conectar(p.contratante.cookie)).c;
    const enviar = (c: typeof aba2, texto = 'x') => c.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.conversaId, texto });
    for (let i = 0; i < 15; i++) assert.equal((await enviar(p.cc)).ok, true);
    for (let i = 0; i < 15; i++) assert.equal((await enviar(aba2)).ok, true);
    const limite = await enviar(aba2);
    assert.equal(limite.ok, false); assert.equal(limite.erro, 'limite'); assert.ok(limite.tenteEmSeg > 0);
    const outro = await t.par();
    assert.deepEqual(await outro.cc.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: outro.conversaId, texto: 'a'.repeat(4001) }), { ok: false, erro: 'texto_longo' });
    assert.deepEqual(await outro.cc.timeout(2000).emitWithAck('enviar', { clienteId: 'nao-uuid', conversaId: outro.conversaId, texto: 'a' }), { ok: false, erro: 'invalido' });
  } finally { await t.fechar(); }
});

test('abuso: 31 pacotes em 10 s, 5 inválidos (desconhecido ou sem ack) e pacote acima de 32 KiB', async () => {
  const t = await iniciar();
  try {
    const p = await t.par();
    const encerrado = esperar<{ motivo: string }>(p.cc, 'encerrado');
    for (let i = 0; i < 31; i++) p.cc.emit('digitando', { conversaId: p.conversaId });
    assert.deepEqual(await encerrado, { motivo: 'abuso' });

    const u = await t.registrar('artista'); const c2 = (await t.conectar(u.cookie)).c;
    const enc2 = esperar<{ motivo: string }>(c2, 'encerrado');
    for (let i = 0; i < 3; i++) c2.emit('apagar', { x: 1 });
    for (let i = 0; i < 3; i++) c2.emit('enviar', { clienteId: randomUUID(), conversaId: randomUUID(), texto: 'sem ack' });
    assert.deepEqual(await enc2, { motivo: 'abuso' });

    const c3 = (await t.conectar((await t.registrar('artista')).cookie)).c;
    const caiu = esperar<string>(c3, 'disconnect');
    c3.emit('enviar', { clienteId: randomUUID(), conversaId: randomUUID(), texto: 'a'.repeat(33 * 1024) }, () => {});
    assert.equal(await caiu, 'transport close');
  } finally { await t.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts`. Esperado: PASS. Se algum falhar, corrija `socket.ts` (não o teste) e registre a causa na entrega.

### Tarefa 20: Socket — revalidação e toque de sessão

**Arquivos:** Teste: acrescentar em `backend/test/chat-socket.test.ts`.

- [ ] **Passo 1: Escrever os testes**

```ts
test('logout derruba a conexão no próximo ciclo de revalidação (sessao_expirada)', async () => {
  const t = await iniciar({ revalidacao: { baseMs: 150, jitterMs: 0 } });
  try {
    const u = await t.registrar('contratante');
    const { c } = await t.conectar(u.cookie);
    const fim = esperar<{ motivo: string }>(c, 'encerrado', 2000);
    await t.authReal.sair(u.token);
    assert.deepEqual(await fim, { motivo: 'sessao_expirada' });
  } finally { await t.fechar(); }
});

test('revalidação não toca; enviar toca no máximo 1x/min; aba parada não toca', async () => {
  const chamadas: Array<boolean> = []; let agora = Date.parse('2026-12-02T12:00:00Z');
  const decorarAuth = (a: AuthHttp): AuthHttp => ({ ...a, validarSessao: (token, op) => { chamadas.push(op?.tocar !== false); return a.validarSessao(token, op); } });
  const t = await iniciar({ decorarAuth, relogio: () => agora, revalidacao: { baseMs: 100, jitterMs: 0 } });
  try {
    const p = await t.par();
    chamadas.length = 0;
    await pausa(350); // ~3 revalidações de cada socket, sem atividade
    assert.ok(chamadas.length >= 2);
    assert.ok(chamadas.every(tocou => !tocou), 'aba parada não toca');
    chamadas.length = 0;
    agora += 61_000;
    await p.cc.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.conversaId, texto: 'a' });
    await p.cc.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.conversaId, texto: 'b' });
    assert.equal(chamadas.filter(Boolean).length, 1, 'dois envios no mesmo minuto => 1 toque');
  } finally { await t.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts`. Esperado: PASS.

### Tarefa 21: Socket — abas e presença

**Arquivos:** Teste: acrescentar em `backend/test/chat-socket.test.ts`.

- [ ] **Passo 1: Escrever os testes**

```ts
test('a 6ª aba encerra a mais antiga com outra_aba', async () => {
  const t = await iniciar();
  try {
    const u = await t.registrar('artista');
    const primeira = (await t.conectar(u.cookie)).c;
    const fim = esperar<{ motivo: string }>(primeira, 'encerrado');
    for (let i = 0; i < 5; i++) assert.equal((await t.conectar(u.cookie)).erro, undefined);
    assert.deepEqual(await fim, { motivo: 'outra_aba' });
  } finally { await t.fechar(); }
});

test('presença: só contrapartes recebem; presenca_inicial; offline após a tolerância', async () => {
  const t = await iniciar({ atrasoOfflineMs: 100 });
  try {
    const contratante = await t.registrar('contratante'); const artista = await t.registrar('artista'); const estranho = await t.registrar('contratante');
    const g = await t.servico.garantirConversa({ contratanteId: contratante.id, artistaId: artista.id, origem: 'admin' });
    assert.ok(g.ok);
    let inicialArtista: unknown; let inicialContratante: unknown;
    const ca = (await t.conectar(artista.cookie, { antes: c => c.once('presenca_inicial', d => { inicialArtista = d; }) })).c;
    const ce = (await t.conectar(estranho.cookie)).c;
    const online = esperar<{ usuarioId: string; online: boolean }>(ca, 'presenca');
    const nadaNoEstranho = nenhum(ce, 'presenca', 500);
    const cc = (await t.conectar(contratante.cookie, { antes: c => c.once('presenca_inicial', d => { inicialContratante = d; }) })).c;
    assert.deepEqual(await online, { usuarioId: contratante.id, online: true });
    assert.equal(await nadaNoEstranho, true);
    await pausa(100);
    assert.deepEqual(inicialArtista, { online: [] });
    assert.deepEqual(inicialContratante, { online: [artista.id] });
    const offline = esperar<{ usuarioId: string; online: boolean }>(ca, 'presenca', 2000);
    cc.close();
    assert.deepEqual(await offline, { usuarioId: contratante.id, online: false });
  } finally { await t.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts`. Esperado: PASS.

### Tarefa 22: Socket — backpressure (P1), shutdown, ociosidade e log

**Arquivos:** Teste: acrescentar em `backend/test/chat-socket.test.ts`. Em `socket.ts`, aplicar a decisão da Tarefa 1.

- [ ] **Passo 1: Escrever os testes**

```ts
test('P1: cliente que para de ler é derrubado como lento (somente na alternativa A)', { skip: process.env.CHAT_P1 === 'B' }, async () => {
  const t = await iniciar({ backpressure: { intervaloMs: 50, maxPacotes: 100 } });
  try {
    const u = await t.registrar('artista');
    const { c } = await t.conectar(u.cookie);
    // Só no teste: pausa o socket TCP do cliente (API interna do engine.io-client/ws) para simular quem não lê.
    (c.io.engine.transport as unknown as { ws: { _socket: { pause(): void } } }).ws._socket.pause();
    const bloco = 'x'.repeat(16 * 1024);
    for (let i = 0; i < 3000; i++) t.chat.io.to('usuario:' + u.id).emit('presenca', { usuarioId: bloco, online: true });
    await pausa(1500);
    assert.ok(t.chat.contadores().encerradas.lento >= 1);
    assert.equal(t.chat.io.sockets.sockets.size, 0);
  } finally { await t.fechar(); }
});

test('fechar(): desconecta os clientes e conclui', async () => {
  const t = await iniciar();
  const p = await t.par();
  const caiu = esperar<string>(p.ca, 'disconnect');
  await Promise.race([t.chat.fechar(), pausa(3000).then(() => { throw new Error('fechar não concluiu'); })]);
  assert.ok(await caiu);
});

test('socket ocioso sobrevive ao requestTimeout do servidor HTTP', async () => {
  const t = await iniciar({ checagemMs: 100 });
  try {
    t.server.requestTimeout = 300; t.server.headersTimeout = 200;
    const { c } = await t.conectar((await t.registrar('artista')).cookie);
    await pausa(1200);
    assert.equal(c.connected, true);
  } finally { await t.fechar(); }
});

test('log periódico: contagens, sem texto, nome de arquivo nem token', async () => {
  const linhas: string[] = [];
  const t = await iniciar({ log: l => linhas.push(l), intervaloLogMs: 100 });
  try {
    const p = await t.par();
    await p.cc.timeout(2000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.conversaId, texto: 'segredo-xyz' });
    await pausa(250);
    assert.ok(linhas.some(l => l.includes('mensagens=1')));
    assert.ok(linhas.every(l => !l.includes('segredo-xyz') && !l.includes(p.contratante.token)));
  } finally { await t.fechar(); }
});
```
Observação: no 1º teste, o cast é só no teste, para alcançar o socket TCP do cliente. Se a Tarefa 1 decidiu B, rode a suíte com `CHAT_P1=B` (o teste fica pulado) e passe `backpressure: null` como padrão em `socket.ts`.

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-socket.test.ts`. Esperado: PASS (ou o 1º teste `skipped` na alternativa B).

- [ ] **Passo 3: Verificação da etapa E5**

Run: `cd backend; npm run typecheck; npm test`. Esperado: tudo PASS. O Revisor confere:
- os timers são limpos no `disconnect` e no `fechar`;
- não há listener por evento além do despachante;
- `presenca` só vai para as rooms das contrapartes;
- `socket.data.digitando` é limitado.

---

## E6 — HTTP, montagem e CLI

### Tarefa 23: `chat/rotas.ts`

**Arquivos:** Criar `backend/src/chat/rotas.ts`. Teste `backend/test/chat-http.test.ts`.

- [ ] **Passo 1: Testes que falham**

```ts
// backend/test/chat-http.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import sharp from 'sharp';
import { criarAuthServico } from '../src/auth/servico.js';
import { criarSenhas } from '../src/auth/senhas.js';
import { criarArmazenamentoLocal } from '../src/portfolio/armazenamento.js';
import { limparMetadados } from '../src/portfolio/limpar-metadados.js';
import { createHandler } from '../src/server.js';
import { criarChatServico } from '../src/chat/servico.js';
import { criarStoreFalso } from './fakes.js';
import { criarChatStoreFalso } from './fakes-chat.js';

async function iniciar() {
  const authStore = criarStoreFalso();
  const auth = criarAuthServico({ store: authStore, senhas: criarSenhas(Buffer.alloc(32, 7), { memoryCost: 1024, timeCost: 1, parallelism: 1 }) });
  const armazenamento = criarArmazenamentoLocal(await mkdtemp(join(tmpdir(), 'chat-http-')));
  const servico = criarChatServico({ store: criarChatStoreFalso(authStore), armazenamento, limparMetadados });
  const server = createServer(createHandler({ auth, chat: { servico, armazenamento } }));
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const registrar = async (tipo: 'artista' | 'contratante') => {
    const r = await auth.registrar({ nome: 'Pessoa ' + tipo, email: `${randomUUID()}@t.example`, senha: 'senha-forte-123', tipo }, { ip: '127.0.0.1', userAgent: 't' });
    assert.ok(r.ok); return { id: r.usuario.id, cookie: `__Host-primeshow_sessao=${r.token}` };
  };
  const contratante = await registrar('contratante'); const artista = await registrar('artista');
  const g = await servico.garantirConversa({ contratanteId: contratante.id, artistaId: artista.id, origem: 'admin' });
  assert.ok(g.ok);
  const req = (caminho: string, cookie?: string, init: RequestInit = {}) =>
    fetch(base + caminho, { ...init, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(init.headers as Record<string, string> ?? {}) } });
  const json = (corpo: unknown) => ({ method: 'POST', body: JSON.stringify(corpo), headers: { 'Content-Type': 'application/json' } });
  return { auth, servico, base, req, json, registrar, contratante, artista, conversaId: g.conversaId, fechar: () => { server.closeAllConnections(); server.close(); } };
}

test('listas e histórico: sessão, papel, participação e validação de query', async () => {
  const t = await iniciar();
  try {
    await t.servico.enviar(t.artista.id, { clienteId: randomUUID(), conversaId: t.conversaId, texto: 'oi' });
    assert.equal((await t.req('/chat/conversas')).status, 401);
    const lista = await (await t.req('/chat/conversas', t.contratante.cookie)).json();
    assert.equal(lista.conversas[0].contraparte.id, t.artista.id); assert.equal(lista.conversas[0].naoLidas, 1); assert.equal(lista.proximo, null);
    assert.equal((await t.req('/chat/conversas?antes=lixo', t.contratante.cookie)).status, 400);
    const hist = await (await t.req(`/chat/conversas/${t.conversaId}/mensagens?depois=0&limite=10`, t.contratante.cookie)).json();
    assert.deepEqual(hist.mensagens.map((m: { seq: number }) => m.seq), [1]);
    for (const q of ['antes=1&depois=0', 'limite=0', 'limite=101', 'antes=-1', 'antes=x', 'outra=1', 'limite=1&limite=2'])
      assert.equal((await t.req(`/chat/conversas/${t.conversaId}/mensagens?${q}`, t.contratante.cookie)).status, 400, q);
    const intruso = await t.registrar('artista');
    assert.equal((await t.req(`/chat/conversas/${t.conversaId}/mensagens`, intruso.cookie)).status, 404);
    assert.equal((await t.req('/chat/conversas/nao-uuid/mensagens', t.contratante.cookie)).status, 404);
    await t.auth.criarAdmin({ nome: 'Admin', email: 'adm@t.example', senha: 'senha-admin-123' });
    const adm = await t.auth.entrar({ email: 'adm@t.example', senha: 'senha-admin-123' }, { ip: '127.0.0.1', userAgent: 't' });
    assert.ok(adm.ok);
    assert.equal((await t.req('/chat/conversas', '__Host-primeshow_sessao=' + adm.token)).status, 403);
  } finally { t.fechar(); }
});

test('anexos por HTTP: pedido, envio, imagem sem EXIF, PDF attachment, 404/413/415/429', async () => {
  const t = await iniciar();
  try {
    const foto = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#f00' } }).jpeg().withMetadata({ exif: { IFD0: { Make: 'Celular' } } }).toBuffer();
    const pedido = await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.artista.cookie, t.json({ mime: 'image/jpeg', tamanho: foto.length, nome: 'show.jpg' }));
    assert.equal(pedido.status, 201);
    const { id, envio } = await pedido.json();
    assert.deepEqual(envio, { url: `/api/chat/anexos/${id}/arquivo`, metodo: 'PUT' });
    assert.equal((await t.req(`/chat/anexos/${id}/arquivo`, t.artista.cookie, { method: 'PUT', body: foto })).status, 204);
    await t.servico.enviar(t.artista.id, { clienteId: randomUUID(), conversaId: t.conversaId, anexoId: id });
    const baixada = await t.req(`/chat/anexos/${id}`, t.contratante.cookie);
    assert.equal(baixada.status, 200); assert.equal(baixada.headers.get('content-disposition'), 'inline');
    assert.equal((await sharp(Buffer.from(await baixada.arrayBuffer())).metadata()).exif, undefined);
    assert.equal((await t.req(`/chat/anexos/${id}`, (await t.registrar('artista')).cookie)).status, 404);

    const pdf = Buffer.from('%PDF-1.7\n%%EOF\n');
    const p2 = await (await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.contratante.cookie, t.json({ mime: 'application/pdf', tamanho: pdf.length, nome: 'Contrato ção.pdf' }))).json();
    assert.equal((await t.req(`/chat/anexos/${p2.id}/arquivo`, t.contratante.cookie, { method: 'PUT', body: pdf })).status, 204);
    const b2 = await t.req(`/chat/anexos/${p2.id}`, t.contratante.cookie); // autor vê o próprio "pronto"
    assert.match(b2.headers.get('content-disposition') ?? '', /^attachment; filename="Contrato __o\.pdf"; filename\*=UTF-8''Contrato%20%C3%A7%C3%A3o\.pdf$/);

    assert.equal((await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.artista.cookie, t.json({ mime: 'image/svg+xml', tamanho: 10, nome: 'x' }))).status, 400);
    assert.equal((await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.artista.cookie, t.json({ mime: 'application/pdf', tamanho: 10 * 1024 * 1024 + 1, nome: 'x' }))).status, 413);
    const p3 = await (await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.artista.cookie, t.json({ mime: 'application/pdf', tamanho: 100, nome: 'x' }))).json();
    assert.equal((await t.req(`/chat/anexos/${p3.id}/arquivo`, t.artista.cookie, { method: 'PUT', body: foto })).status, 415);
    assert.equal((await t.req(`/chat/anexos/${p3.id}/arquivo`, t.contratante.cookie, { method: 'PUT', body: pdf })).status, 404);
    let status = 0;
    for (let i = 0; i < 20 && status !== 429; i++) status = (await t.req(`/chat/conversas/${t.conversaId}/anexos`, t.artista.cookie, t.json({ mime: 'application/pdf', tamanho: 10, nome: 'x' }))).status;
    assert.equal(status, 429); // o 21º pedido do artista na mesma hora é recusado
  } finally { t.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-http.test.ts`. Esperado: FAIL (`chat` não existe em `Dependencias` / rota 404).

- [ ] **Passo 3: Implementar `rotas.ts`**

```ts
// backend/src/chat/rotas.ts
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { criarLimitador, type Limitador } from '../auth/limites.js';
import { exigirSessao } from '../auth/rotas.js';
import type { AuthHttp } from '../auth/tipos.js';
import { descartarCorpo, json, lerCorpoJson } from '../http.js';
import type { Armazenamento } from '../portfolio/armazenamento.js';
import { servirArquivo } from '../portfolio/rotas.js';
import type { Manipulador, Metodos, Parametros } from '../roteador.js';
import { LIMITE_ANEXO_BYTES, MIMES_ANEXO } from './anexos.js';
import type { ChatServico } from './tipos.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_ENVIOS_SIMULTANEOS_CHAT = 2;
const PedidoAnexoSchema = z.strictObject({ mime: z.enum(MIMES_ANEXO), tamanho: z.number().int().positive(), nome: z.string().min(1).max(255) });
const Inteiro = z.string().regex(/^\d{1,15}$/).transform(Number);
const ConsultaMensagensSchema = z.strictObject({
  antes: Inteiro.pipe(z.number().int().min(1)).optional(),
  depois: Inteiro.optional(),
  limite: Inteiro.pipe(z.number().int().min(1).max(100)).optional(),
}).refine(q => q.antes === undefined || q.depois === undefined);
const ConsultaConversasSchema = z.strictObject({ antes: z.string().min(1).max(200).optional() });

/** Query sem nomes repetidos, como objeto; null se algum nome se repete. */
function consulta(request: IncomingMessage): Record<string, string> | null {
  const params = new URL(request.url ?? '/', 'http://local').searchParams;
  const saida: Record<string, string> = {};
  for (const [nome, valor] of params) { if (Object.hasOwn(saida, nome)) return null; saida[nome] = valor; }
  return saida;
}

export interface OpcoesRotasChat { limitePedidos?: Limitador }

export function rotasDoChat(auth: AuthHttp, chat: ChatServico, armazenamento: Armazenamento, opcoes: OpcoesRotasChat = {}): Array<[string, Metodos]> {
  const limitePedidos = opcoes.limitePedidos ?? criarLimitador(20, 60 * 60_000);
  const enviando = new Map<string, number>();
  const participante = (request: IncomingMessage, response: ServerResponse) => exigirSessao(auth, request, response, ['artista', 'contratante']);
  const idDe = (parametros: Parametros, response: ServerResponse, erro: string) => {
    const id = parametros.id ?? '';
    if (UUID.test(id)) return id.toLowerCase();
    json(response, 404, { erro });
    return null;
  };

  const listarConversas: Manipulador = async (request, response) => {
    const usuario = await participante(request, response); if (!usuario) return;
    const q = ConsultaConversasSchema.safeParse(consulta(request));
    if (!q.success) return json(response, 400, { erro: 'Parâmetros de paginação inválidos.' });
    const r = await chat.listarConversas(usuario.id, q.data.antes);
    if (!r) return json(response, 400, { erro: 'Parâmetros de paginação inválidos.' });
    json(response, 200, r);
  };

  const listarMensagens: Manipulador = async (request, response, parametros) => {
    const usuario = await participante(request, response); if (!usuario) return;
    const id = idDe(parametros, response, 'Conversa não encontrada.'); if (!id) return;
    const q = ConsultaMensagensSchema.safeParse(consulta(request));
    if (!q.success) return json(response, 400, { erro: 'Use antes OU depois (números) e limite de 1 a 100.' });
    const mensagens = await chat.listarMensagens(usuario.id, id, { antes: q.data.antes, depois: q.data.depois, limite: q.data.limite ?? 50 });
    if (!mensagens) return json(response, 404, { erro: 'Conversa não encontrada.' });
    json(response, 200, { mensagens });
  };

  const pedirAnexo: Manipulador = async (request, response, parametros) => {
    const usuario = await participante(request, response); if (!usuario) return;
    const id = idDe(parametros, response, 'Conversa não encontrada.'); if (!id) return;
    const corpo = await lerCorpoJson(request, response); if (!corpo.ok) return;
    const dados = PedidoAnexoSchema.safeParse(corpo.body);
    if (!dados.success) return json(response, 400, { erro: 'Envie uma imagem (JPEG, PNG ou WebP) ou um PDF, com tamanho e nome.' });
    if (dados.data.tamanho > LIMITE_ANEXO_BYTES) return json(response, 413, { erro: 'Arquivo acima de 10 MB.' });
    const espera = limitePedidos.espera(usuario.id);
    if (espera > 0) return json(response, 429, { erro: 'Muitos anexos. Tente novamente mais tarde.' }, { 'Retry-After': String(espera) });
    limitePedidos.registrar(usuario.id); // síncrono entre checar e contar
    const r = await chat.pedirAnexo(usuario.id, id, dados.data);
    if (!r.ok) return r.motivo === 'contraparte_inativa'
      ? json(response, 409, { erro: 'Esta conversa está disponível só para leitura.' })
      : json(response, 404, { erro: 'Conversa não encontrada.' });
    json(response, 201, { id: r.id, envio: { url: `/api/chat/anexos/${r.id}/arquivo`, metodo: 'PUT' } });
  };

  const receberArquivo: Manipulador = async (request, response, parametros) => {
    const recusar = (status: number, erro: string, cabecalhos: Record<string, string> = {}) => { json(response, status, { erro }, cabecalhos); descartarCorpo(request); };
    const usuario = await participante(request, response); if (!usuario) return descartarCorpo(request);
    const id = idDe(parametros, response, 'Anexo não encontrado.'); if (!id) return descartarCorpo(request);
    const atuais = enviando.get(usuario.id) ?? 0;
    if (atuais >= MAX_ENVIOS_SIMULTANEOS_CHAT) return recusar(429, 'Aguarde os envios em andamento terminarem.', { 'Retry-After': '5' });
    enviando.set(usuario.id, atuais + 1);
    try {
      let r: Awaited<ReturnType<ChatServico['receberArquivo']>>;
      try { r = await chat.receberArquivo(usuario.id, id, request.iterator({ destroyOnReturn: false })); }
      catch { return recusar(500, 'Não foi possível salvar o arquivo.'); }
      if (r === 'ok') { response.writeHead(204, { 'Cache-Control': 'no-store' }); response.end(); return; }
      if (r === 'nao_encontrado') return recusar(404, 'Anexo não encontrado.');
      if (r === 'estado') return recusar(409, 'Este anexo já foi enviado ou está sendo enviado.');
      if (r === 'grande_demais') return recusar(413, 'O arquivo é maior que o informado ou passa de 10 MB.');
      if (r === 'tipo_diferente') return recusar(415, 'O conteúdo do arquivo não é do tipo informado.');
      r satisfies 'conteudo_invalido';
      recusar(422, 'A imagem não pôde ser lida.');
    } finally {
      const restantes = (enviando.get(usuario.id) ?? 1) - 1;
      if (restantes <= 0) enviando.delete(usuario.id); else enviando.set(usuario.id, restantes);
    }
  };

  const lerAnexo: Manipulador = async (request, response, parametros) => {
    const usuario = await participante(request, response); if (!usuario) return;
    const id = idDe(parametros, response, 'Anexo não encontrado.'); if (!id) return;
    const anexo = await chat.abrirAnexo(usuario.id, id);
    if (!anexo) return json(response, 404, { erro: 'Anexo não encontrado.' });
    await servirArquivo(request, response, anexo, armazenamento,
      anexo.mime === 'application/pdf' ? { tipo: 'attachment', nome: anexo.nome } : { tipo: 'inline' });
  };

  return [
    ['/chat/conversas', { GET: listarConversas }],
    ['/chat/conversas/:id/mensagens', { GET: listarMensagens }],
    ['/chat/conversas/:id/anexos', { POST: pedirAnexo }],
    ['/chat/anexos/:id/arquivo', { PUT: receberArquivo }],
    ['/chat/anexos/:id', { GET: lerAnexo }],
  ];
}
```

- [ ] **Passo 4: Ligar as rotas no `createHandler`** (primeira edição do `server.ts`; **releia o arquivo antes**)

Acrescente, sem alterar as linhas existentes:
```ts
// imports (junto dos demais)
import { rotasDoChat } from './chat/rotas.js';
import type { ChatServico } from './chat/tipos.js';

// em `interface Dependencias`, depois do último campo
  /** Sem isto, as rotas HTTP do chat não existem (404). */
  chat?: { servico: ChatServico; armazenamento: Armazenamento };

// em createHandler, depois do último `if (deps.… ) rotas.push(…)`
  if (deps.chat) rotas.push(...rotasDoChat(deps.auth, deps.chat.servico, deps.chat.armazenamento));
```

- [ ] **Passo 5:** Run `cd backend; node --import tsx --test test/chat-http.test.ts; npm run typecheck`. Esperado: PASS.

### Tarefa 24: `chat/montar.ts` e ligação no `startServer` (com shutdown)

**Arquivos:**
- Criar: `backend/src/chat/montar.ts`
- Modificar: `backend/src/server.ts` (`startServer`; **releia antes de editar**)
- Modificar: `backend/.env.example`
- Teste: `backend/test/chat-montar.test.ts`

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/chat-montar.test.ts
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { ligarTempoReal } from '../src/chat/montar.js';
import type { AuthHttp } from '../src/auth/tipos.js';
import type { ChatServico } from '../src/chat/tipos.js';

test('sem PUBLIC_ORIGIN o tempo real não sobe e avisa; com ela, sobe', async () => {
  const avisos: string[] = [];
  const server = createServer();
  const deps = { auth: {} as AuthHttp, servico: {} as ChatServico, segredoProxy: undefined, avisar: (l: string) => avisos.push(l) };
  assert.equal(ligarTempoReal(server, { ...deps, origemPublica: null }), null);
  assert.match(avisos[0] ?? '', /PUBLIC_ORIGIN/);
  const ligado = ligarTempoReal(server, { ...deps, origemPublica: 'https://localhost:3000' });
  assert.ok(ligado);
  await ligado.fechar();
});
```
(Os `{} as …` são só no teste: nenhuma função dessas dependências é chamada sem conexões.)

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-montar.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: Implementar `montar.ts`**

```ts
// backend/src/chat/montar.ts
import type { Server as HttpServer } from 'node:http';
import type { Server as HttpsServer } from 'node:https';
import { join } from 'node:path';
import type pg from 'pg';
import type { AuthHttp } from '../auth/tipos.js';
import { criarArmazenamentoLocal, type Armazenamento } from '../portfolio/armazenamento.js';
import { limparMetadados } from '../portfolio/limpar-metadados.js';
import { criarChatServico } from './servico.js';
import { criarSocketChat, type SocketChatMontado } from './socket.js';
import { createChatStore } from './store.js';
import type { ChatServico } from './tipos.js';

/** Schema, armazenamento (MIDIA_DIR/chat) e serviço. Chamar depois do auth.initialize (FKs em usuarios). */
export async function prepararChat(d: { pool: pg.Pool; midiaDir: string }): Promise<{ servico: ChatServico; armazenamento: Armazenamento }> {
  const store = createChatStore(d.pool);
  await store.initialize();
  const armazenamento = criarArmazenamentoLocal(join(d.midiaDir, 'chat'));
  const orfaos = await armazenamento.limparTemporarios(60 * 60_000);
  if (orfaos > 0) console.log('Chat: ' + orfaos + ' arquivo(s) temporário(s) antigo(s) removido(s).');
  return { servico: criarChatServico({ store, armazenamento, limparMetadados }), armazenamento };
}

/** Acopla o Socket.IO ao servidor. Sem PUBLIC_ORIGIN, não sobe (as rotas HTTP continuam). */
export function ligarTempoReal(servidor: HttpServer | HttpsServer, d: {
  auth: AuthHttp; servico: ChatServico; segredoProxy: string | undefined; origemPublica: string | null; avisar?: (linha: string) => void;
}): SocketChatMontado | null {
  if (!d.origemPublica) {
    (d.avisar ?? console.warn)('Aviso: PUBLIC_ORIGIN não configurado; o chat em tempo real está desligado (as rotas HTTP do chat continuam).');
    return null;
  }
  return criarSocketChat(servidor, { auth: d.auth, servico: d.servico, origemPublica: d.origemPublica, segredoProxy: d.segredoProxy });
}
```

- [ ] **Passo 4: Ligar no `startServer`** (só acrescentar; não mova nem reformate o resto)

```ts
// imports
import { lerOrigemPublica } from './chat/config.js';
import { ligarTempoReal, prepararChat } from './chat/montar.js';

// 1) Logo no início de startServer, junto das outras leituras de configuração (falha cedo se inválida):
  const origemPublica = lerOrigemPublica();

// 2) DEPOIS do bloco try/catch que roda os initialize() (o chat precisa de usuarios):
  const chat = await prepararChat({ pool, midiaDir: process.env.MIDIA_DIR ?? join(process.cwd(), 'midia') })
    .catch(async erro => { await pool.end(); throw erro; });

// 3) Na chamada createHandler({ ... }) do createServer, acrescentar a propriedade:
  chat,

// 4) Logo depois de `const server = createServer(...)` e das linhas de timeout:
  const tempoReal = ligarTempoReal(server, { auth, servico: chat.servico, segredoProxy, origemPublica });

// 5) Dentro de stop(), trocar SOMENTE a linha `server.close(() => { void pool.end(); });` por:
    // io.close() desconecta os sockets e fecha o servidor HTTPS; sem isso, server.close() esperaria os WebSockets.
    if (tempoReal) void tempoReal.fechar().then(() => pool.end());
    else server.close(() => { void pool.end(); });
```
Em `backend/.env.example`, acrescentar:
```
# Origem pública do site (igual à do frontend). Sem ela, o chat em tempo real não sobe.
PUBLIC_ORIGIN=https://localhost:3000
```

- [ ] **Passo 5:** Run `cd backend; node --import tsx --test test/chat-montar.test.ts; npm run typecheck; npm run build`. Esperado: PASS e build sem erros. Mostre ao Revisor o `git diff backend/src/server.ts`: só as linhas do chat foram acrescentadas às mudanças preexistentes.

### Tarefa 25: CLI `abrir-conversa`

**Arquivos:**
- Criar: `backend/src/chat/cli.ts`
- Modificar: `backend/src/admin-cli.ts`
- Teste: `backend/test/chat-cli.test.ts`

- [ ] **Passo 1: Teste que falha**

```ts
// backend/test/chat-cli.test.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { abrirConversa } from '../src/chat/cli.js';
import type { ChatServico, ResultadoGarantir } from '../src/chat/tipos.js';

const com = (r: ResultadoGarantir) => ({ garantirConversaPorEmail: async () => r }) as unknown as ChatServico;

test('abrir-conversa: textos e sucesso/erro', async () => {
  const id = randomUUID();
  assert.deepEqual(await abrirConversa(com({ ok: true, conversaId: id, criada: true }), 'c@t.example', 'a@t.example'), { ok: true, texto: `Conversa criada: ${id}` });
  assert.deepEqual(await abrirConversa(com({ ok: true, conversaId: id, criada: false }), 'c@t.example', 'a@t.example'), { ok: true, texto: `Conversa já existia: ${id}` });
  assert.deepEqual(await abrirConversa(com({ ok: false, motivo: 'nao_encontrado' }), 'c', 'a'), { ok: false, texto: 'Conta não encontrada: confira os dois e-mails.' });
  assert.deepEqual(await abrirConversa(com({ ok: false, motivo: 'papel_invalido' }), 'c', 'a'), { ok: false, texto: 'O primeiro e-mail deve ser de um contratante e o segundo, de um artista.' });
  assert.deepEqual(await abrirConversa(com({ ok: false, motivo: 'inativo' }), 'c', 'a'), { ok: false, texto: 'Uma das contas está desativada.' });
  assert.deepEqual(await abrirConversa(com({ ok: false, motivo: 'mesmo_usuario' }), 'c', 'a'), { ok: false, texto: 'Os dois e-mails são da mesma conta.' });
});
```
(O cast é só no teste: o dublê implementa apenas o método usado.)

- [ ] **Passo 2:** Run `cd backend; node --import tsx --test test/chat-cli.test.ts`. Esperado: FAIL.

- [ ] **Passo 3: Implementar**

```ts
// backend/src/chat/cli.ts
import type { ChatServico } from './tipos.js';

const ERROS = {
  nao_encontrado: 'Conta não encontrada: confira os dois e-mails.',
  papel_invalido: 'O primeiro e-mail deve ser de um contratante e o segundo, de um artista.',
  inativo: 'Uma das contas está desativada.',
  mesmo_usuario: 'Os dois e-mails são da mesma conta.',
} as const;

/** Comando `abrir-conversa` do admin-cli: resultado e texto para o terminal. */
export async function abrirConversa(servico: ChatServico, emailContratante: string, emailArtista: string): Promise<{ ok: boolean; texto: string }> {
  const r = await servico.garantirConversaPorEmail(emailContratante, emailArtista);
  if (!r.ok) return { ok: false, texto: ERROS[r.motivo] };
  return { ok: true, texto: `${r.criada ? 'Conversa criada' : 'Conversa já existia'}: ${r.conversaId}` };
}
```
Em `backend/src/admin-cli.ts`:
- No `USO`, acrescentar a linha `  node dist/admin-cli.js abrir-conversa <email-contratante> <email-artista>`.
- Acrescentar os imports:
```ts
import { join } from 'node:path';
import { abrirConversa } from './chat/cli.js';
import { prepararChat } from './chat/montar.js';
```
- Na cadeia de `if/else if` de `main()`, antes do `else` final:
```ts
    } else if (comando === 'abrir-conversa') {
      const emailArtista = EmailSchema.safeParse(resto[0] ?? '');
      if (!emailArtista.success || resto.length !== 1) throw new Error(USO);
      const { servico: chat } = await prepararChat({ pool, midiaDir: process.env.MIDIA_DIR ?? join(process.cwd(), 'midia') });
      const r = await abrirConversa(chat, email.data, emailArtista.data);
      if (!r.ok) throw new Error(r.texto);
      console.log(r.texto);
```
O `throw` existente já resulta em `process.exitCode = 1` com a mensagem no stderr.

- [ ] **Passo 4:** Run `cd backend; node --import tsx --test test/chat-cli.test.ts; npm run typecheck`. Esperado: PASS.

**Fim da E6:** `cd backend; npm run typecheck; npm test; npm run build`.

---

## E7 — Porteiro (frontend)

### Tarefa 26: `rotas-api.mjs` — rotas do chat e query permitida por rota

**Arquivos:** Modificar `frontend/rotas-api.mjs`. Teste: acrescentar em `frontend/test/rotas-api.test.mjs`.

- [ ] **Passo 1: Testes que falham** (acrescente `LIMITE_ANEXO_CHAT` ao import existente do arquivo de teste)

```js
test("chat: rotas, UUID e limites", () => {
  const ID2 = "4a2b8c1e-9a4d-4b6e-8f10-1a2b3c4d5e6f";
  assert.deepEqual(encontrarRotaApi("/api/chat/conversas")?.rota.metodos, ["GET"]);
  assert.equal(encontrarRotaApi(`/api/chat/conversas/${ID}/mensagens`)?.destino, `/chat/conversas/${ID}/mensagens`);
  assert.deepEqual(encontrarRotaApi(`/api/chat/conversas/${ID}/anexos`)?.rota.metodos, ["POST"]);
  const envio = encontrarRotaApi(`/api/chat/anexos/${ID2}/arquivo`);
  assert.equal(envio?.rota.envioDeArquivo, true); assert.equal(envio?.rota.limiteArquivo, LIMITE_ANEXO_CHAT);
  assert.equal(LIMITE_ANEXO_CHAT, 10 * 1024 * 1024);
  assert.equal(encontrarRotaApi(`/api/chat/anexos/${ID2}`)?.rota.leituraDeArquivo, true);
  assert.equal(encontrarRotaApi("/api/chat/conversas/nao-uuid/mensagens"), null);
  assert.equal(encontrarRotaApi("/api/chat/socket.io"), null, "o socket não é rota HTTP do proxy");
});

test("chat: só a query permitida, validada e sem repetição chega ao backend", () => {
  const msgs = encontrarRotaApi(`/api/chat/conversas/${ID}/mensagens`);
  const q = (texto) => destinoComConsulta(msgs, new URLSearchParams(texto));
  assert.equal(q(""), `/chat/conversas/${ID}/mensagens`);
  assert.equal(q("depois=0&limite=100"), `/chat/conversas/${ID}/mensagens?depois=0&limite=100`);
  assert.equal(q("antes=12"), `/chat/conversas/${ID}/mensagens?antes=12`);
  for (const ruim of ["limite=101", "limite=0", "antes=-1", "antes=x", "outra=1", "antes=1&antes=2"]) assert.equal(q(ruim), null, ruim);
  const lista = encontrarRotaApi("/api/chat/conversas");
  assert.equal(destinoComConsulta(lista, new URLSearchParams("antes=eyJh-_")), "/chat/conversas?antes=eyJh-_");
  assert.equal(destinoComConsulta(lista, new URLSearchParams("antes=a%2Fb")), null);
});
```
O teste existente da paginação da prospecção continua igual (regressão).

- [ ] **Passo 2:** Run `cd frontend; npm test`. Esperado: FAIL nos dois testes novos.

- [ ] **Passo 3: Implementar**

Em `frontend/rotas-api.mjs`:
```js
/** Maior anexo do chat (10 MB, Spec §5.8). */
export const LIMITE_ANEXO_CHAT = 10 * 1024 * 1024;
const SEQ = (valor) => /^\d{1,15}$/.test(valor);
```
No fim do array `ROTAS_API`, acrescentar:
```js
  // Chat. O tempo real (/api/chat/socket.io) não passa por aqui: vai pelo túnel de upgrade (tunel-chat.mjs).
  { padrao: "/api/chat/conversas", metodos: ["GET"], destino: "/chat/conversas", consulta: { antes: (v) => /^[A-Za-z0-9_-]{1,200}$/.test(v) } },
  { padrao: "/api/chat/conversas/:id/mensagens", metodos: ["GET"], destino: "/chat/conversas/:id/mensagens",
    consulta: { antes: SEQ, depois: SEQ, limite: (v) => /^[1-9]\d{0,2}$/.test(v) && Number(v) <= 100 } },
  { padrao: "/api/chat/conversas/:id/anexos", metodos: ["POST"], destino: "/chat/conversas/:id/anexos" },
  { padrao: "/api/chat/anexos/:id/arquivo", metodos: ["PUT"], destino: "/chat/anexos/:id/arquivo", envioDeArquivo: true, limiteArquivo: LIMITE_ANEXO_CHAT },
  { padrao: "/api/chat/anexos/:id", metodos: ["GET"], destino: "/chat/anexos/:id", leituraDeArquivo: true },
```
Em `destinoComConsulta`, acrescentar no **início** do corpo (antes do `if (!rota.prospeccao)`):
```js
  if (rota.consulta) {
    // Lista permitida por rota: nome conhecido, sem repetição, valor validado. O backend valida de novo.
    const consulta = new URLSearchParams();
    for (const [nome, valor] of parametros) {
      if (!Object.hasOwn(rota.consulta, nome) || consulta.has(nome) || !rota.consulta[nome](valor)) return null;
      consulta.set(nome, valor);
    }
    return destino + (consulta.size ? `?${consulta}` : "");
  }
```
Atualize o comentário de `destinoComConsulta`: "Prospecção paginada e rotas com `consulta` recebem query string; null indica entrada inválida."

- [ ] **Passo 4:** Run `cd frontend; npm test; npm run typecheck`. Esperado: PASS.

### Tarefa 27: `frontend/tunel-chat.mjs`

**Arquivos:** Criar `frontend/tunel-chat.mjs` e `frontend/test/tunel-chat.test.mjs`.

- [ ] **Passo 1: Testes que falham**

```js
// frontend/test/tunel-chat.test.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { CAMINHO_CHAT, criarTunelChat, destruirTuneis, quantosTuneis } from "../tunel-chat.mjs";

const ORIGEM = "https://localhost:3000";
const COOKIE = "__Host-primeshow_sessao=" + "a".repeat(43);
const aceitar = (key) => createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");

async function ambiente({ statusBackend = 101 } = {}) {
  const recebidos = [];
  const backend = http.createServer((req, res) => { res.writeHead(statusBackend); res.end(); });
  backend.on("upgrade", (req, socket) => {
    recebidos.push({ url: req.url, headers: req.headers });
    if (statusBackend !== 101) { socket.end(`HTTP/1.1 ${statusBackend} Recusado\r\nContent-Length: 0\r\n\r\n`); return; }
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${aceitar(req.headers["sec-websocket-key"])}\r\nX-Extra: nao-repassar\r\n\r\n`);
    socket.on("data", (d) => socket.write(Buffer.concat([Buffer.from("eco:"), d])));
  });
  backend.listen(0, "127.0.0.1"); await once(backend, "listening");
  const tunel = criarTunelChat({
    backend: new URL(`http://127.0.0.1:${backend.address().port}`), ca: undefined, requisitar: http.request,
    publicOrigin: ORIGEM, segredoProxy: "segredo-do-servidor-0123456789-abcdef", saltosDeProxy: 0,
  });
  const frente = http.createServer();
  frente.on("upgrade", tunel);
  frente.listen(0, "127.0.0.1"); await once(frente, "listening");
  const abrir = ({ caminho = `${CAMINHO_CHAT}?EIO=4&transport=websocket`, origin = ORIGEM, cookie = COOKIE, extras = {} } = {}) => new Promise((resolve) => {
    const pedido = http.request({ host: "127.0.0.1", port: frente.address().port, path: caminho, headers: {
      Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13",
      ...(origin ? { Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}), ...extras } });
    pedido.on("upgrade", (res, socket) => resolve({ status: 101, headers: res.headers, socket }));
    pedido.on("response", (res) => { res.resume(); resolve({ status: res.statusCode }); });
    pedido.on("error", () => resolve({ status: 0 }));
    pedido.end();
  });
  const fechar = () => { destruirTuneis(); frente.close(); backend.close(); };
  return { recebidos, abrir, fechar };
}

test("101 repassado com cabeçalhos filtrados e bytes nos dois sentidos", async () => {
  const t = await ambiente();
  try {
    const r = await t.abrir({ cookie: `outro=1; ${COOKIE}; mais=2`, extras: { "Sec-WebSocket-Extensions": "permessage-deflate", "X-Proxy-Secret": "do-navegador", "X-Forwarded-For": "6.6.6.6" } });
    assert.equal(r.status, 101);
    assert.equal(r.headers["sec-websocket-accept"], aceitar("dGhlIHNhbXBsZSBub25jZQ=="));
    assert.equal(r.headers["x-extra"], undefined);
    const h = t.recebidos[0].headers;
    assert.equal(t.recebidos[0].url, "/chat/socket.io?EIO=4&transport=websocket");
    assert.equal(h.cookie, COOKIE);
    assert.equal(h["sec-websocket-extensions"], undefined);
    assert.equal(h["x-proxy-secret"], "segredo-do-servidor-0123456789-abcdef");
    assert.equal(h.origin, ORIGEM);
    assert.equal(h["x-forwarded-for"], "127.0.0.1");
    r.socket.write("oi");
    const [dado] = await once(r.socket, "data");
    assert.equal(dado.toString(), "eco:oi");
    assert.equal(quantosTuneis(), 1);
    r.socket.destroy();
    await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(quantosTuneis(), 0, "fechar um lado fecha o outro");
  } finally { t.fechar(); }
});

test("recusas: Origin 403, sem cookie 401, query/caminho 400, backend 403 repassado", async () => {
  const t = await ambiente();
  try {
    assert.equal((await t.abrir({ origin: "https://evil.example" })).status, 403);
    assert.equal((await t.abrir({ origin: null })).status, 403);
    assert.equal((await t.abrir({ cookie: null })).status, 401);
    assert.equal((await t.abrir({ cookie: "outro=1" })).status, 401);
    for (const caminho of [`${CAMINHO_CHAT}?EIO=4&transport=polling`, `${CAMINHO_CHAT}?EIO=4&transport=websocket&x=1`, `${CAMINHO_CHAT}?EIO=3&transport=websocket`, `${CAMINHO_CHAT}/?EIO=4&transport=websocket`])
      assert.equal((await t.abrir({ caminho })).status, 400, caminho);
    assert.equal(t.recebidos.length, 0, "nada chegou ao backend");
  } finally { t.fechar(); }
  const t2 = await ambiente({ statusBackend: 403 });
  try { assert.equal((await t2.abrir()).status, 403); } finally { t2.fechar(); }
});

test("destruirTuneis encerra os túneis abertos", async () => {
  const t = await ambiente();
  try {
    const r = await t.abrir();
    const fechou = once(r.socket, "close");
    destruirTuneis();
    await fechou;
    assert.equal(quantosTuneis(), 0);
  } finally { t.fechar(); }
});
```

- [ ] **Passo 2:** Run `cd frontend; node --test test/tunel-chat.test.mjs`. Esperado: FAIL (módulo inexistente).

- [ ] **Passo 3: Extrair o cookie de sessão para um módulo compartilhado**

O túnel e o `server.mjs` precisam da mesma regra ("só o cookie de sessão vai ao backend"). Ela passa a ter um lugar só (PD9).
```js
// frontend/sessao-cookie.mjs
export const NOME_COOKIE = "__Host-primeshow_sessao";
export const COOKIE_EXPIRADO = `${NOME_COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`;

/** Repassa ao backend só o cookie de sessão, nunca os outros cookies do navegador. */
export function cookieDeSessao(cabecalho) {
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(";")) {
    const separador = parte.indexOf("=");
    if (separador < 0 || parte.slice(0, separador).trim() !== NOME_COOKIE) continue;
    return `${NOME_COOKIE}=${parte.slice(separador + 1).trim()}`;
  }
  return null;
}
```
(O conteúdo é idêntico ao de `frontend/server.mjs:19-20,82-91`. A Tarefa 28 remove as cópias de lá.)

- [ ] **Passo 4: Implementar o túnel**

```js
// frontend/tunel-chat.mjs
import https from "node:https";
import { ipDoNavegador } from "./ip-cliente.mjs";
import { cookieDeSessao } from "./sessao-cookie.mjs";

/** Caminho público do Socket.IO do chat. Só o transporte websocket existe (Spec ADR-2). */
export const CAMINHO_CHAT = "/api/chat/socket.io";
const DESTINO = "/chat/socket.io?EIO=4&transport=websocket";
const tuneis = new Set();

function recusar(socket, status, texto) {
  if (socket.destroyed) return;
  socket.end(`HTTP/1.1 ${status} ${texto}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  setTimeout(() => socket.destroy(), 1000).unref();
}

/**
 * Túnel de upgrade até o backend. Nega por padrão: caminho e query exatos, Origin do próprio site e cookie
 * de sessão presentes. Cabeçalhos montados do zero (sem Extensions: nada de permessage-deflate).
 * `requisitar` existe para o teste usar http; em produção é https.request com a CA local.
 */
export function criarTunelChat({ backend, ca, publicOrigin, segredoProxy, saltosDeProxy, requisitar = https.request }) {
  return function tunelChat(request, socket, head) {
    socket.on("error", () => socket.destroy());
    if (!request.url?.startsWith("/") || request.url.startsWith("//") || request.url.includes("\\")) return recusar(socket, 400, "Bad Request");
    const url = new URL(request.url, publicOrigin);
    const p = url.searchParams;
    if (url.pathname !== CAMINHO_CHAT || [...p.keys()].length !== 2 || p.get("EIO") !== "4" || p.get("transport") !== "websocket")
      return recusar(socket, 400, "Bad Request");
    if (request.headers.origin !== publicOrigin) return recusar(socket, 403, "Forbidden");
    const cookie = cookieDeSessao(request.headers.cookie);
    if (!cookie) return recusar(socket, 401, "Unauthorized");
    const chave = request.headers["sec-websocket-key"];
    const versao = request.headers["sec-websocket-version"];
    if (typeof chave !== "string" || typeof versao !== "string" || request.headers.upgrade?.toLowerCase() !== "websocket")
      return recusar(socket, 400, "Bad Request");

    const headers = {
      Connection: "Upgrade", Upgrade: "websocket",
      "Sec-WebSocket-Key": chave, "Sec-WebSocket-Version": versao,
      Origin: publicOrigin, Cookie: cookie,
      // Sempre sobrescreve o que veio do navegador (mesma regra do proxy HTTP).
      "X-Forwarded-For": ipDoNavegador(request.socket.remoteAddress, request.headers["x-forwarded-for"], saltosDeProxy),
    };
    if (request.headers["user-agent"]) headers["User-Agent"] = request.headers["user-agent"];
    if (segredoProxy) headers["X-Proxy-Secret"] = segredoProxy;

    const pedido = requisitar(new URL(DESTINO, backend), { method: "GET", headers, agent: false, ca, timeout: 10_000 });
    pedido.on("timeout", () => pedido.destroy(new Error("Tempo limite")));
    pedido.on("error", () => recusar(socket, 502, "Bad Gateway"));
    pedido.on("response", (resposta) => {
      resposta.resume();
      recusar(socket, resposta.statusCode ?? 502, (resposta.statusMessage ?? "Recusado").replace(/[\r\n]/g, ""));
    });
    pedido.on("upgrade", (resposta, upstream, upstreamHead) => {
      upstream.setTimeout(0); // o timeout era só do handshake; a vivacidade é do heartbeat do engine.io
      const aceite = resposta.headers["sec-websocket-accept"];
      if (typeof aceite !== "string" || socket.destroyed) { upstream.destroy(); return recusar(socket, 502, "Bad Gateway"); }
      const tunel = { socket, upstream };
      tuneis.add(tunel);
      const fechar = () => { tuneis.delete(tunel); socket.destroy(); upstream.destroy(); };
      socket.on("close", fechar); upstream.on("close", fechar); upstream.on("error", fechar);
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${aceite}\r\n\r\n`);
      if (upstreamHead?.length) socket.write(upstreamHead);
      if (head?.length) upstream.write(head);
      socket.pipe(upstream);
      upstream.pipe(socket);
    });
    pedido.end();
  };
}

/** Encerra todos os túneis (shutdown): sem isso, server.close() esperaria as conexões longas. */
export function destruirTuneis() {
  for (const { socket, upstream } of tuneis) { socket.destroy(); upstream.destroy(); }
  tuneis.clear();
}
export const quantosTuneis = () => tuneis.size;
```

- [ ] **Passo 5:** Run `cd frontend; node --test test/tunel-chat.test.mjs; npm run typecheck`. Esperado: 3 testes PASS. Se o `X-Forwarded-For` esperado divergir (`127.0.0.1` vs `::ffff:127.0.0.1`), ajuste a asserção para o valor devolvido por `ipDoNavegador` com o socket local, e registre.

### Tarefa 28: `server.mjs` — roteamento do `upgrade` e shutdown

**Arquivos:** Modificar `frontend/server.mjs` (linhas 19-20, 82-91 e 305-333 na versão lida em 02/12/2026; releia antes).

- [ ] **Passo 1: Trocar as cópias locais pelo módulo compartilhado**

Remova as linhas `const NOME_COOKIE = …`, `const COOKIE_EXPIRADO = …` e a função `cookieDeSessao` inteira. Acrescente aos imports:
```js
import { COOKIE_EXPIRADO, cookieDeSessao } from "./sessao-cookie.mjs";
import { CAMINHO_CHAT, criarTunelChat, destruirTuneis } from "./tunel-chat.mjs";
```

- [ ] **Passo 2: Substituir o bloco `server.on("upgrade", …)`** (linhas 315-319) por:

```js
// Upgrade: o túnel do chat (único WebSocket em produção) e, só no dev, o HMR do Next. O resto é destruído.
const tunelChat = criarTunelChat({ backend, ca, publicOrigin, segredoProxy, saltosDeProxy });
const upgradeDoNext = dev ? app.getUpgradeHandler() : null;
server.on("upgrade", (request, socket, head) => {
  if (request.url?.split("?")[0] === CAMINHO_CHAT) return tunelChat(request, socket, head);
  if (upgradeDoNext) return upgradeDoNext(request, socket, head);
  socket.destroy();
});
```

- [ ] **Passo 3: `stop()` destrói os túneis antes de fechar**

```js
function stop() {
  if (stopping) return;
  stopping = true;
  destruirTuneis(); // senão server.close() espera os WebSockets (Spec §2.1)
  server.close(() => {
    agent.destroy();
    void app.close();
  });
}
```

- [ ] **Passo 4: Verificação**

Run: `cd frontend; npm run typecheck; npm test`. Esperado: tudo PASS, inclusive `rotas-api` e `ip-cliente`.

Run: `cd frontend; node --check server.mjs`. Esperado: sem saída (sintaxe válida).

**Fim da E7.** O Revisor confere:
- a ordem `túnel → HMR (dev) → destroy`;
- só os cabeçalhos da lista chegam ao backend;
- `cookieDeSessao` tem uma definição só;
- `stop()` chama `destruirTuneis()`;
- nenhuma tela ou CSS foi tocada.

---

## E8 — Infra e aceitação integrada

### Tarefa 29: Compose, dependências e build das imagens

**Arquivos:** Modificar `compose.yaml` (serviço `backend`, bloco `environment`).

- [ ] **Passo 1: Acrescentar a variável**

```yaml
  backend:
    environment:
      # ... variáveis existentes ...
      PUBLIC_ORIGIN: https://localhost:3000   # Origin aceita no handshake do chat (igual à do frontend)
```

- [ ] **Passo 2: Validar o compose e as dependências**

Run:
```bash
docker compose config --quiet && echo compose-ok
cd backend && npm ls ws socket.io engine.io
```
Esperado: `compose-ok`; `socket.io@4.8.x`, `engine.io@6.6.x` e todo `ws` ≥ 8.23.0.

- [ ] **Passo 3: Build das imagens** (o build do backend roda `typecheck` e `npm test`)

Run: `docker compose build backend frontend`
Esperado: as duas imagens constroem. **Se o build do backend falhar por um teste da contratação em andamento** (fora do chat), não corrija: registre o nome do teste na entrega e siga a Tarefa 30 com `npm run dev` (backend e frontend fora do Docker, Postgres do compose), conforme `PrimeShow - Integrações e Infraestrutura`.

### Tarefa 30: Aceitação integrada (Spec §9, critérios 1–11)

**Arquivos** (fora do repositório):
- Criar: `C:\Users\pedro\AppData\Local\Temp\claude\a1671afecf566188\7ea2a836-0a1b-4590-a102-7aa573f203da\scratchpad\aceitacao\aceitacao-chat.mjs`

- [ ] **Passo 1: Subir o ambiente**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File infra/start.ps1
docker compose ps
```
Esperado: `frontend`, `backend`, `worker` e `postgres` `healthy`. Nos logs do backend, nenhuma linha "PUBLIC_ORIGIN não configurado".

- [ ] **Passo 2: CLI (critério 3)**

```powershell
# usuários de teste criados pelo cadastro público (o script do Passo 3 também cria os dele)
$c = "aceite-c-$(Get-Random)@teste.example"; $a = "aceite-a-$(Get-Random)@teste.example"; $i = "aceite-i-$(Get-Random)@teste.example"
foreach ($u in @(@($c,'contratante'), @($a,'artista'), @($i,'artista'))) {
  Invoke-RestMethod -Method Post -Uri https://localhost:3000/api/auth/registrar -Headers @{ Origin = 'https://localhost:3000' } `
    -ContentType 'application/json' -Body (@{ nome = 'Aceite'; email = $u[0]; senha = 'senha-forte-123'; tipo = $u[1] } | ConvertTo-Json)
}
docker compose exec -T backend node dist/admin-cli.js abrir-conversa $c $a; "exit=$LASTEXITCODE"
docker compose exec -T backend node dist/admin-cli.js abrir-conversa $c $a; "exit=$LASTEXITCODE"
docker compose exec -T backend node dist/admin-cli.js abrir-conversa $a $c; "exit=$LASTEXITCODE"
docker compose exec -T backend node dist/admin-cli.js abrir-conversa nao-existe@teste.example $a; "exit=$LASTEXITCODE"
docker compose exec -T backend node dist/admin-cli.js desativar $i
docker compose exec -T backend node dist/admin-cli.js abrir-conversa $c $i; "exit=$LASTEXITCODE"
```
Esperado, em ordem:
1. `Conversa criada: <uuid>` e `exit=0`;
2. `Conversa já existia: <mesmo uuid>` e `exit=0`;
3. `O primeiro e-mail deve ser de um contratante e o segundo, de um artista.` e `exit=1`;
4. `Conta não encontrada: confira os dois e-mails.` e `exit=1`;
5. (depois do `desativar`) `Uma das contas está desativada.` e `exit=1`.

São 3 cadastros pelo porteiro, abaixo do limite de 10/h por IP.

- [ ] **Passo 3: Escrever o script de aceitação**

```js
// scratchpad/aceitacao/aceitacao-chat.mjs
// Uso: NODE_EXTRA_CA_CERTS=<repo>/.docker/certs/ca.pem node aceitacao-chat.mjs <repo>/backend
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(process.argv[2] + '/');
const { io } = require('socket.io-client');
const sharp = require('sharp');
const SITE = 'https://localhost:3000', BACK = 'https://localhost:4040';
// O cadastro limita 10/h por IP (auth/rotas.ts). Os usuários do script são criados direto no backend (4040),
// provando o proxy com o segredo local e um IP de documentação distinto por usuário (198.51.100.0/24).
const SEGREDO = readFileSync(process.argv[2] + '/../.docker/secrets/proxy_secret', 'utf8').trim();
let ipSeq = 0;
const pausa = ms => new Promise(r => setTimeout(r, ms));
const esperar = (c, ev, ms = 3000) => new Promise((ok, falha) => { const t = setTimeout(() => falha(new Error('sem ' + ev)), ms); c.once(ev, d => { clearTimeout(t); ok(d); }); });
const passo = (n, f) => f().then(() => console.log('OK  ' + n), e => { console.log('FALHOU ' + n + ': ' + e.message); process.exitCode = 1; });

async function usuario(tipo) {
  const email = `aceite-${randomUUID()}@teste.example`;
  const r = await fetch(BACK + '/auth/registrar', { method: 'POST', headers: { 'X-Proxy-Secret': SEGREDO, 'X-Forwarded-For': '198.51.100.' + (++ipSeq), 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome: 'Aceite ' + tipo, email, senha: 'senha-forte-123', tipo }) });
  assert.equal(r.status, 201);
  return { email, cookie: r.headers.get('set-cookie').split(';')[0], id: (await r.json()).usuario.id };
}
const abrir = (c, a) => execFileSync('docker', ['compose', 'exec', '-T', 'backend', 'node', 'dist/admin-cli.js', 'abrir-conversa', c.email, a.email], { encoding: 'utf8' }).trim();
const conectar = (u, { base = SITE, path = '/api/chat/socket.io', origin = SITE } = {}) => new Promise(ok => {
  const c = io(base, { path, transports: ['websocket'], reconnection: false, forceNew: true, auth: { versao: 1 }, extraHeaders: { origin, cookie: u.cookie } });
  c.once('connect', () => ok({ c })); c.once('connect_error', e => ok({ c, erro: e.message }));
});
const api = (u, caminho, init = {}) => fetch(SITE + caminho, { ...init, headers: { Cookie: u.cookie, Origin: SITE, ...(init.headers ?? {}) } });

const C = await usuario('contratante'), A = await usuario('artista');
assert.match(abrir(C, A), /^Conversa criada: /);
const conversaId = (await (await api(C, '/api/chat/conversas')).json()).conversas[0].id;
const { c: cc } = await conectar(C); const { c: ca } = await conectar(A);

await passo('4: mensagem, ack, push, leitura, digitando, presença, histórico', async () => {
  const push = esperar(ca, 'mensagem');
  const ack = await cc.timeout(3000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId, texto: 'segredo-aceite-123' });
  assert.equal(ack.ok, true); assert.equal((await push).seq, ack.mensagem.seq);
  const leitura = esperar(cc, 'leitura');
  assert.deepEqual(await ca.timeout(3000).emitWithAck('lida', { conversaId, ateSeq: ack.mensagem.seq }), { ok: true });
  assert.equal((await leitura).lidaAteSeq, ack.mensagem.seq);
  const dig = esperar(ca, 'digitando'); cc.emit('digitando', { conversaId }); await dig;
  const pres = esperar(cc, 'presenca', 15000); ca.close(); assert.deepEqual(await pres, { usuarioId: A.id, online: false });
  const hist = await (await api(C, `/api/chat/conversas/${conversaId}/mensagens?depois=0`)).json();
  assert.deepEqual(hist.mensagens.map(m => m.seq), [1]);
});
await passo('5: Origin errada recusada no porteiro e no backend (4040)', async () => {
  assert.ok((await conectar(C, { origin: 'https://evil.example' })).erro);
  assert.ok((await conectar(C, { base: BACK, path: '/chat/socket.io', origin: 'https://evil.example' })).erro);
});
await passo('7: mesmo clienteId não cria 2ª mensagem', async () => {
  const clienteId = randomUUID();
  const a = await cc.timeout(3000).emitWithAck('enviar', { clienteId, conversaId, texto: 'x' });
  const b = await cc.timeout(3000).emitWithAck('enviar', { clienteId, conversaId, texto: 'x' });
  assert.equal(b.duplicada, true); assert.equal(a.mensagem.id, b.mensagem.id);
});
await passo('8: foto sem EXIF, PDF attachment, 404 para não participante', async () => {
  const foto = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#0f0' } }).jpeg().withMetadata({ exif: { IFD0: { Make: 'Celular' } } }).toBuffer();
  const enviarArquivo = async (u, mime, dados, nome) => {
    const p = await (await api(u, `/api/chat/conversas/${conversaId}/anexos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mime, tamanho: dados.length, nome }) })).json();
    assert.equal((await api(u, p.envio.url, { method: 'PUT', headers: { 'Content-Type': mime }, body: dados })).status, 204);
    assert.equal((await cc.timeout(3000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId, anexoId: p.id })).ok, true);
    return p.id;
  };
  const idFoto = await enviarArquivo(C, 'image/jpeg', foto, 'show.jpg');
  const baixada = Buffer.from(await (await api(A, `/api/chat/anexos/${idFoto}`)).arrayBuffer());
  assert.equal((await sharp(baixada).metadata()).exif, undefined);
  const idPdf = await enviarArquivo(C, 'application/pdf', Buffer.from('%PDF-1.7\n%%EOF\n'), 'rider.pdf');
  assert.match((await api(A, `/api/chat/anexos/${idPdf}`)).headers.get('content-disposition'), /^attachment;/);
  const outro = await usuario('artista');
  assert.equal((await api(outro, `/api/chat/anexos/${idPdf}`)).status, 404);
  assert.equal((await api(outro, `/api/chat/anexos/${idFoto}`)).status, 404);
});
await passo('carga leve: 10 pares x 10 s x 1 msg/s, sem erro interno', async () => {
  const pares = [];
  for (let i = 0; i < 10; i++) { const c = await usuario('contratante'), a = await usuario('artista'); abrir(c, a);
    const id = (await (await api(c, '/api/chat/conversas')).json()).conversas[0].id;
    pares.push({ id, sc: (await conectar(c)).c, sa: (await conectar(a)).c }); }
  const acks = await Promise.all(pares.flatMap(p => [p.sc, p.sa].map(async s => {
    const r = []; for (let k = 0; k < 10; k++) { r.push(await s.timeout(5000).emitWithAck('enviar', { clienteId: randomUUID(), conversaId: p.id, texto: 'carga ' + k })); await pausa(1000); } return r; })));
  const todos = acks.flat();
  assert.equal(todos.length, 200); assert.ok(todos.every(a => a.ok), JSON.stringify(todos.find(a => !a.ok)));
  for (const p of pares) { p.sc.close(); p.sa.close(); }
});
await passo('6: logout derruba a conexão em até 60 s', async () => {
  const fim = esperar(cc, 'encerrado', 65_000);
  assert.equal((await api(C, '/api/auth/sair', { method: 'POST' })).status, 204);
  assert.deepEqual(await fim, { motivo: 'sessao_expirada' });
});
await passo('10: logs do backend sem texto de mensagem, nome de arquivo nem cookie', async () => {
  const logs = execFileSync('docker', ['compose', 'logs', '--no-color', 'backend'], { encoding: 'utf8' });
  for (const proibido of ['segredo-aceite-123', 'rider.pdf', 'show.jpg', C.cookie.split('=')[1]]) assert.ok(!logs.includes(proibido), proibido);
});
process.exit();
```

- [ ] **Passo 4: Rodar o script**

```powershell
$env:NODE_EXTRA_CA_CERTS = (Resolve-Path .docker/certs/ca.pem)
node "C:\Users\pedro\AppData\Local\Temp\claude\a1671afecf566188\7ea2a836-0a1b-4590-a102-7aa573f203da\scratchpad\aceitacao\aceitacao-chat.mjs" (Resolve-Path backend)
```
Rode a partir da raiz do repositório (o script chama `docker compose`). Esperado: 7 linhas `OK` e nenhuma `FALHOU`. A ordem coloca o logout por último, porque ele invalida a sessão do contratante. O cookie emitido pelo backend é o mesmo `__Host-primeshow_sessao` que o porteiro lê, por isso os usuários criados no 4040 operam via `https://localhost:3000`.

- [ ] **Passo 5: Shutdown (critério 9)**

Com um cliente conectado (rode de novo o Passo 4 até a carga leve, ou abra um cliente manual), meça:
```powershell
Measure-Command { docker compose stop backend } | Select-Object TotalSeconds
docker compose start backend
Measure-Command { docker compose stop frontend } | Select-Object TotalSeconds
docker compose start frontend
```
Esperado: cada parada em bem menos que o `stop_grace_period` (130 s / 140 s), na ordem de poucos segundos. Uma parada perto do teto indica WebSocket segurando o `server.close` (falha).

- [ ] **Passo 6: Evidência dos critérios 1, 2 e 11**

- Critério 1: saídas de `npm run typecheck`, `npm test` e `npm run build` (backend) e de `npm run typecheck` e `npm test` (frontend), além do resultado da Tarefa 29, Passo 3.
- Critério 2: saída de `npm ls ws`.
- Critério 11: saída do `chat-pg.test.ts` com `CHAT_TEST_DATABASE` (Tarefa 11, Passo 2), todos os subtestes PASS.

Cole tudo na entrega da etapa.

**Critério 12 (Spec §9):** registrar o requisito do aviso fixo (§5.9) na nota do projeto é escrita no vault. Fica com a sessão principal, com autorização do Pedro (P5), e não com o Implementador.

**Fim da E8.** O Revisor confere: `compose.yaml` só ganhou `PUBLIC_ORIGIN`; `npm ls ws` ≥ 8.23.0; as 7 linhas `OK` do script; os 5 resultados da CLI; o tempo das paradas; nenhum dado proibido nos logs; os subtestes PG. Falha atribuída a teste alheio (contratação) é registrada com o nome do teste, não corrigida.

---

## Revisão final integrada

Com as 30 tarefas aprovadas por etapa, o Revisor avalia a funcionalidade inteira contra a Spec:

1. **Invariantes no mecanismo mais forte:** `UNIQUE (conversa_id, seq)`, `UNIQUE (conversa_id, autor_id, cliente_id)`, `UNIQUE (anexo_id)`, conversa única por par, CHECKs de ponteiros e de status do anexo; `FOR UPDATE` na conversa durante o envio.
2. **Efeitos depois do commit:** nenhum `emit` antes do fim da transação; o ack só sai depois de persistir.
3. **Autorização por recurso:** toda rota e todo evento resolvem a participação antes de agir; não participante recebe 404 (HTTP) ou `nao_encontrado` (socket); admin recebe 403 / `nao_autorizado`.
4. **Fronteiras:** Origin no túnel e no `allowRequest`; só `websocket`; sem `cors`; cabeçalhos do túnel montados do zero; X-Forwarded-For só com o segredo.
5. **Recursos:** timers, entradas de presença, limites por socket e túneis liberados no `disconnect`/`close`; `stop()` do backend e do frontend concluem com conexões abertas.
6. **Logs:** sem texto, nome de arquivo, cookie ou token; contadores a cada 5 min.
7. **Escopo:** nenhum arquivo de `contratacao/`, `mercadopago/`, `repasse/`, `endereco/` alterado; em `server.ts`, só as linhas da Tarefa 24; nenhuma tela, nenhum CSS; nenhum commit feito pelos agentes.
8. **P1:** a decisão da Tarefa 1 está aplicada na Tarefa 22 e registrada na entrega.

Comandos finais (cole as saídas):
```powershell
cd backend; npm run typecheck; npm test; npm run build
$env:CHAT_TEST_DATABASE='primeshow_prospeccao_test'; node --env-file-if-exists=.env --import tsx --test test/chat-pg.test.ts
cd ../frontend; npm run typecheck; npm test
cd ..; git status --short   # conferir que só os arquivos do Mapa (e do Adendo) mudaram, além do trabalho alheio que já existia
```

---

## Adendo ao Mapa de arquivos e às Decisões

O Mapa e a lista de decisões do início ficaram incompletos durante a escrita. Este adendo os completa; em caso de dúvida, ele prevalece.

**Criar (além do Mapa)**

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/chat/cli.ts` | Comando `abrir-conversa`: chama `garantirConversa` e devolve o texto e o código de saída. |
| `backend/test/chat-montar.test.ts`, `chat-cli.test.ts`, `auth-sessao-tocar.test.ts`, `auth-ip-cliente.test.ts`, `servir-arquivo.test.ts` | Testes das Tarefas 24, 25, 2, 3 e 5. |
| `frontend/sessao-cookie.mjs` | Nome do cookie de sessão, cookie expirado e `cookieDeSessao`: fonte única para `server.mjs` e o túnel. |

**Fora do repositório:** `scratchpad/sio-proto/backpressure.mjs` (Tarefa 1) e `scratchpad/aceitacao/aceitacao-chat.mjs` (Tarefa 30).

**Decisões (continuação)**

- **PD7 — `chat/texto.ts` duplica o regex de controles de `perfil/bio.ts`** em vez de importá-lo. `perfil/` tem trabalho sem commit de outra frente; importar acoplaria o commit do chat a ele. Unificar fica como recomendação separada, depois que esse trabalho entrar.
- **PD8 — `chat/socket.ts` entra inteiro na Tarefa 18** e as Tarefas 19 a 22 acrescentam testes por grupo de comportamento. O arquivo tem um despachante único; fatiá-lo entre tarefas obrigaria a reescrever o mesmo trecho várias vezes.
- **PD9 — `frontend/sessao-cookie.mjs` passa a ser a fonte única de `cookieDeSessao`.** O túnel precisa da mesma regra do `server.mjs`; duas cópias divergiriam.
- **PD10 — A aceitação cria usuários direto no backend (4040)** com o segredo do proxy e um IP de documentação por usuário, porque o cadastro limita 10/h por IP. Isso fica só no script de aceitação, fora do repositório; o limite não muda.
- **PD11 — Build Docker bloqueado por teste alheio:** a aceitação segue com `npm run dev`, e a falha é registrada, não corrigida (o build Docker roda a suíte inteira, inclusive o trabalho em andamento da contratação).

---

## Ajustes de implementação

Os ajustes abaixo prevalecem nas tarefas citadas.

- **T1 / P1.** Alternativa B confirmada em `node:22-alpine` (Node 22.22.1). A fila chegou a 18.999 pacotes, e `engine.io@6.6.13` declara `writeBuffer` como `private`. Use `volatile` para eventos efêmeros e ressincronização HTTP por `seq`.
- **T10, T11 e T15.** A consulta do PostgreSQL formata a data do cursor em UTC, com seis casas decimais, para preservar os microssegundos. O serviço valida uma data de calendário real no cursor opaco. Os testes cobrem horários no mesmo milissegundo e empate exato.
- **T10–T16.** A limpeza reserva o mesmo ID que o PUT, marca como `expirado`, apaga o conteúdo e remove o registro após sucesso. O estado expirado impede publicação e leitura. A referência persiste se o disco falhar, para nova tentativa no próximo pedido. O reenvio idempotente de mensagem já persistida devolve a mensagem original mesmo após desativação da contraparte.
- **T17.** `engine.io-client@6.6.8` usa `ws` 8.21.x por padrão. O override fica restrito a essa versão do cliente. O lockfile resolve `ws@8.23.1` para todos os ramos.
- **T18 e T30.** Configure o cliente com `addTrailingSlash: false` para usar o caminho exato `/api/chat/socket.io`. No script de aceitação, importe `readFileSync` e aponte os comandos do Compose para a mesma pilha isolada dos endereços HTTPS.
- **T18–T22.** A sessão tem prazo de confiança de 60 s contado do início da última validação bem-sucedida. A consulta periódica começa com margem para o PostgreSQL e, se falhar, pode ter uma única tentativa curta dentro do prazo. Os limites de `digitando` preservam janelas vigentes. O relatório inclui as recusas por abuso, e erros de eventos registram só nome, usuário e conversa.
- **T24.** Preserve a parada do reconciliador da contratação antes de fechar o pool. A parada encerra o transporte do chat ou o HTTPS e espera o reconciliador antes de encerrar o pool. Reaproveite o caminho de parada se o `listen` falhar.
- **T27.** Registre também o handshake em andamento, para cancelar o pedido ao backend se o cliente sair ou o porteiro parar. Reenvie respostas de recusa com o `Content-Type` e corpo limitado, conforme §6.4.
- **T28 e T29.** Inclua `tunel-chat.mjs` e `sessao-cookie.mjs` no `COPY` do runtime em `frontend/Dockerfile`. A aceitação verifica a imagem do porteiro em execução.

## Cobertura Spec → tarefas

| Spec | Tarefas |
|---|---|
| §1 Escopo v1 (1:1, texto, histórico, entregue/lida, digitando/presença, anexos) | 6–8, 10, 13–16, 18–23 |
| §2.1 Evidências de protótipo (Node 26) → confirmação no Node 22 | 1 |
| ADR-1 Socket.IO / ADR-2 só `websocket` / ADR-3 adapter em memória / ADR-4 sem recovery | 17, 18, 27 (túnel só aceita `transport=websocket`) |
| §4.2 Acoplamento ao servidor | 2, 3, 5, 23 (`createHandler`), 24, 28 |
| §4.3 / §4.4 Arquivos | Mapa + Adendo |
| §5.1 Handshake (Origin, versão, sessão, papel, teto, IP) | 4, 18, 27 |
| §5.2 Envio (`seq`, idempotência, ack, push) | 10, 11, 14, 19 |
| §5.3 Ordem e resync por `seq` | 10 (histórico `antes`/`depois`), 15, 23 |
| §5.4 Entregue e lida (monotônico, limitado a `ultima_seq`) | 10, 11, 14, 19 |
| §5.5 Presença e digitando | 17, 18, 19, 21 |
| §5.6 Sessão em conexões longas (toque, revalidação 50 s + 0–10 s) | 2, 18, 20 |
| §5.7 Limites (pacotes, inválidos, envios, abas, anexos, IP) | 16, 18, 19, 21, 23 |
| §5.8 Anexos (pedido, PUT, publicação, leitura, nome, armazenamento) | 5, 7, 10, 11, 16, 23, 26 |
| §5.9 Aviso fixo de moderação | Sem código nesta entrega (sem telas); registro na nota pela sessão principal (critério 12, P5) |
| §5.10 `garantirConversa` e CLI | 13, 25, 30 |
| §5.11 Shutdown | 1, 22, 24, 27, 28, 30 |
| §5.12 Observabilidade | 18, 22, 30 |
| §6.1 Banco | 10, 11 |
| §6.2 Eventos (protocolo v1) | 8, 18–22 |
| §6.3 HTTP | 23, 26 |
| §6.4 Túnel | 27, 28 |
| §6.5 Configuração e dependências | 4, 17, 24, 29 |
| §7 R3 CSWSH | 4, 18, 27, 30 |
| §7 R4 Sessão revogada | 20, 30 |
| §7 R5 PDF / R10 XSS pelo nome | 5, 7, 23, 30 |
| §7 R6 Duplicação / R7 push perdido | 10, 11, 14, 19, 30 |
| §7 R8 Pool de 4 conexões | 14 (transação curta), 30 (carga leve) |
| §7 R9 Consumidor lento | 1, 22 |
| §7 R11 Dados pessoais nos logs e fotos | 16 (`limparMetadados`), 22, 30 |
| §7 R15 Dependências | 17, 29 |
| §7 R1, R2, R12–R14, R16 | Riscos aceitos ou de produto; sem tarefa de código |
| §8.1–§8.5 Testes | 2–8, 11, 12–16, 17–22, 23, 26, 27 |
| §9 Critérios 1–11 | 29, 30 (critério 11 também na 11) |
| §9 Critério 12 | Sessão principal (P5) |

## Pendências

- **P1 — Backpressure.** Alternativa B confirmada na E0 e aplicada na E5.
- **P2 — Gatilho e encerramento da conversa:** na Spec da contratação. O chat expõe só `garantirConversa`.
- **P3 — Jurídico do aviso "moderado ao vivo":** Termos de Uso e Política de Privacidade antes de abrir a usuários reais (R1).
- **P4 — Retenção:** prazo de guarda de mensagens e anexos com o jurídico.
- **P5 — Notas do vault.** [[PrimeShow - Arquitetura]] e [[PrimeShow - Funcionalidades e Regras de Negócio]] atualizadas com autorização do Pedro. A nota de funcionalidades contém o requisito do aviso (critério 12).
- **P6 — Escala:** `@socket.io/postgres-adapter` quando houver uma 2ª instância (ADR-3).
- **Risco de integração com o trabalho paralelo:** `backend/src/server.ts` e `admin-cli.ts` podem ser alterados pela frente da contratação durante a implementação. A Tarefa 24 e a Tarefa 25 aplicam as edições por âncora (funções e blocos citados), não por número de linha; conflito é resolvido preservando as duas mudanças.
- **Suíte inteira e build Docker:** podem falhar por testes da contratação em andamento. Tratamento na PD11.

## Resultado da implementação — 03/12/2026

- Etapas E0–E8 concluídas. Implementação e revisão independente na branch `feat/chat-websocket`, com os arquivos disponíveis para o commit manual.
- Backend serial com PostgreSQL de chat ativo: 595 aprovações, 16 testes de outras condições de execução pulados e zero falhas. Grupo PostgreSQL do chat: 12 aprovações, incluindo 50 envios concorrentes, idempotência, publicação e expiração de anexos e paginação por microssegundos.
- Frontend: 80 testes aprovados. Typechecks, builds Docker em Node 22 e validação do Compose passaram. O lockfile resolveu `ws@8.23.1`.
- Aceitação em Compose isolado, com o porteiro em `43000` e o backend direto em `44040` porque as portas padrão estavam ocupadas. CLI idempotente e erros esperados, troca de mensagens via WSS, histórico, leitura, presença, recusa de Origin, anexos, deduplicação e 200 acks na carga leve passaram.
- O logout desconectou em 20,57 s. Com WebSocket aberto, backend e porteiro pararam em 681 ms e 729 ms, e voltaram ao estado saudável. A verificação dos logs passou.
- A revisão final aprovou os critérios técnicos 1–11. O aviso da futura interface foi registrado em [[PrimeShow - Funcionalidades e Regras de Negócio#Chat entre contratante e artista]], conforme critério 12.

## Autorrevisão do Plan

- **Cobertura:** toda seção da Spec tem tarefa ou justificativa de ausência (tabela acima).
- **Placeholders:** nenhum "TBD"/"implementar depois"; as duas decisões condicionais (P1 na Tarefa 1 e PD11) têm critério objetivo e caminho para os dois resultados.
- **Consistência de nomes conferida:** `validarSessao(token, { tocar })`, `ipDoCliente`, `lerOrigemPublica`, `servirArquivo(..., disposicao)`, `criarChatServico`, `criarSocketChat`, `CAMINHO_SOCKET = '/chat/socket.io'`, `rotasDoChat`, `prepararChat`/`ligarTempoReal`, `abrirConversa`, `criarTunelChat`/`CAMINHO_CHAT`/`destruirTuneis`, `cookieDeSessao`; eventos `mensagem`, `leitura`, `digitando`, `presenca`, `encerrado`; ack `{ ok, mensagem, duplicada }`; envio do anexo em `/api/chat/anexos/:id/arquivo` com 204.
- **Regras:** nenhum passo de commit; nenhum arquivo de `contratacao/`, `mercadopago/`, `repasse/` ou `endereco/` tocado; nenhuma tela ou CSS; testes PostgreSQL só em `primeshow_prospeccao_test` (ou outro banco dedicado).
