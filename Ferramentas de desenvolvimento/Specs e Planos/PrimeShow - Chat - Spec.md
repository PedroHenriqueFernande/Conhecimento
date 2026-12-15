---
projeto: "[[PrimeShow]]"
funcionalidade: Chat contratante ↔ artista
etapa: Spec
estado: aprovada (Pedro, 02/12/2026)
criado: 2026-12-02
---

# PrimeShow — Chat contratante ↔ artista — Spec

## 1. Objetivo e escopo

Construir o **backend e a infraestrutura** de um bate-papo 1:1 em tempo real entre **contratante** e **artista**, no lugar definitivo do repositório (`PrimeSHOW/backend` e `PrimeSHOW/frontend/server.mjs`). O chat ainda **não** fica ligado ao fluxo de contratação. Nesta versão, as conversas são abertas pelo terminal. O único ponto de extensão para o fluxo futuro é `garantirConversa`.

### Dentro da v1
- Conversas 1:1, **uma por par (contratante, artista)**, criadas só por `admin-cli abrir-conversa`.
- Mensagens de texto com até 4000 caracteres.
- Histórico persistido no PostgreSQL, com paginação por cursor.
- Confirmação de **entregue** e **lida**, e contagem de não lidas.
- **Digitando** e **presença** (online/offline), efêmeros e só em memória.
- **Anexos:** JPEG, PNG e WebP (regravados sem metadados) e PDF (sempre baixado como `attachment`), até 10 MB cada, 20 por hora por usuário.
- Tempo real com **Socket.IO**, só pelo transporte `websocket`, com adapter em memória e instância única.
- Túnel de `upgrade` no porteiro (`frontend/server.mjs`), rotas HTTP do chat em `rotas-api.mjs` e variável `PUBLIC_ORIGIN` no backend.
- Limites por usuário e por conexão, revalidação de sessão, shutdown gracioso e logs de contagem.
- Requisito para o frontend: **aviso fixo** na tela da conversa (§5.9).

### Fora da v1
- Interface do chat. O frontend é feito depois: Pedro em HTML sem CSS, Biel no visual.
- Ligação com o fluxo de contratação (gatilho, encerramento da conversa, regra pós-show), que fica para a Spec da contratação.
- Editar ou apagar mensagens, responder ou citar, reações, busca.
- Notificações por e-mail ou push.
- "Visto por último" e opção de desligar a confirmação de leitura.
- Denúncia, bloqueio, moderação, acesso do admin às conversas, admin como participante.
- Detecção ou filtro de contato (telefone, e-mail, Pix).
- Antivírus nos anexos, miniaturas, vídeo, áudio, Office e zip.
- Exclusão automática (retenção), exportação de dados do titular.
- Long-polling, `connectionStateRecovery`, várias instâncias, Redis.
- Deploy na AWS (só a restrição está registrada, em §3, ADR-2).

## 2. Contexto do sistema existente

Verificado no código em 02/12/2026.

| Ponto | Evidência | Uso no chat |
|---|---|---|
| Servidor `node:https` próprio, handler único, sem `upgrade` | `backend/src/server.ts:54-90`, `:159-177` | O Socket.IO se acopla ao mesmo servidor (§4.2). O `stop()` passa a chamar `io.close()`. |
| `requestTimeout` 10 min, `headersTimeout` 10 s | `server.ts:161-162` | Não derrubam sockets já em upgrade (protótipo, §2.1). |
| Sessão: `lerToken`, `validarSessao` (toca a cada 5 min), 8 h absolutas e 1 h ociosa | `auth/tokens.ts`, `auth/servico.ts:73-86` | Handshake e revalidação. É preciso uma validação **sem tocar** (§5.6). |
| `exigirSessao`, `ipDoCliente` (privada), `chaveDeLimite`, `segredoConfere` | `auth/rotas.ts:13,42,53,60` | `ipDoCliente` passa a ser exportada. |
| `criarLimitador`: janela fixa em memória | `auth/limites.ts` | Limites do chat por usuário e por IP. |
| Pool `pg` com `max: 4` e timeouts de 5 s | `database.ts:10-19` | O chat usa o mesmo pool (risco R8). |
| `emTransacao` | `transacao.ts` | Transação do envio. |
| Schema por `initialize()` com advisory lock + `IF NOT EXISTS` | `agenda/store.ts:14,39-52` | Mesmo padrão no `chat/store.ts`. |
| Upload em 3 etapas, checagem dos bytes, `Armazenamento`, `limparMetadados`, pendentes limpos de forma preguiçosa | `portfolio/rotas.ts`, `portfolio/formatos.ts:35`, `portfolio/armazenamento.ts`, `portfolio/servico.ts:129` | Anexos seguem o mesmo formato. |
| `servirArquivo` com `Content-Disposition: inline` fixo | `portfolio/rotas.ts:178-216` | Ganha um parâmetro de disposição (PDF vai como `attachment`). |
| Normalização de texto da bio | `perfil/bio.ts` | Mesma regra de limpeza para o texto das mensagens. |
| Porteiro: `upgrade` destruído em produção e repassado ao HMR do Next no dev; CSRF por `Origin` | `frontend/server.mjs:130,315-319` | Novo túnel só para o caminho do chat. |
| Query string só na paginação da prospecção | `frontend/rotas-api.mjs:94-106` | Generalizar para uma lista permitida por rota. |
| `PUBLIC_ORIGIN` só no frontend; imagem `node:22-alpine`; `read_only` | `compose.yaml:20`, `backend/Dockerfile` | Adicionar `PUBLIC_ORIGIN` ao backend. As dependências são JS puro. |
| Admin criado só pelo terminal | `backend/src/admin-cli.ts` | Novo comando `abrir-conversa`. |

### 2.1 Evidências de protótipo (scratchpad, Node 26 do host)
- Um socket já em upgrade **não** é derrubado pelo `requestTimeout`, e `server.close()` **não termina** enquanto ele estiver aberto. Destruir o socket libera o `close`.
- Socket.IO 4.8.4 / engine.io 6.6.13 / ws 8.23.1:
  - `new Server(httpServer, {path})` preserva o handler próprio nas outras rotas.
  - Com `transports: ['websocket']`, o polling responde 400.
  - `allowRequest` recusa a `Origin` errada.
  - `io.use` recusa sem cookie, com `connect_error`.
  - `emitWithAck` funciona.
  - Um pacote acima de `maxHttpBufferSize` derruba o transporte.
  - `io.close()` desconecta os clientes e conclui.
- Esses comportamentos precisam ser confirmados no Node 22 (imagem Docker) pelos testes de §8.

### 2.2 Divergências registradas
- **Contratação em andamento sem commit:** `backend/src/contratacao/`, `mercadopago/`, `repasse/`, `agenda/ocupacoes.ts` e `.docker/contratacao-verificacao/` existem na árvore de trabalho e não estão no Git. O chat não depende deles.
- **Vault desatualizado:** `PrimeShow - Arquitetura.md` (11/11) não lista o módulo `agenda`, que já está commitado (`bbabb25`). As notas também dizem que conversa e mensagem não existem; continua verdade até esta Spec ser implementada.

## 3. Decisões e ADRs

### ADR-1 — Socket.IO como camada de tempo real
- **Contexto.** Backend sem framework, `node:https` próprio, autenticação por cookie `__Host-` no handshake, escala inicial modesta, frontend em Next.
- **Decisão.** `socket.io` 4.8.x no servidor e `socket.io-client` 4.8.x no cliente. Decisão do Pedro.
- **Por que serve.** Já entrega:
  - reconexão com backoff no cliente;
  - heartbeat nos dois lados (o cliente detecta servidor morto sem ping de aplicação);
  - acks com timeout e `retries`;
  - rooms;
  - eventos tipados em TypeScript;
  - adapters para escala horizontal.

  Ele se acopla ao servidor HTTPS existente sem tomar o roteamento das outras rotas.
- **Alternativas consideradas.**
  - `ws` puro: menos dependências, mas exigiria escrever reconexão, acks e heartbeat.
  - uWebSockets.js: não está no npm, é addon nativo para glibc e tem servidor próprio.
  - SSE + POST: o limite de 6 conexões HTTP/1.1 por origem trava com várias abas.
- **Consequências.**
  - Protocolo próprio: o cliente precisa de `socket.io-client`.
  - Dependências transitivas a mais (engine.io, ws, cors, cookie, debug, accepts, socket.io-parser, socket.io-adapter).
  - O lockfile precisa ter **`ws` ≥ 8.23.0**, que corrige o DoS por inundação de Ping. O engine.io 6.6.13 já exige `^8.23.0`.

### ADR-2 — Somente transporte `websocket`
- **Decisão.** `transports: ['websocket']` no servidor e no cliente.
- **Por quê.** O long-polling exigiria rotas GET/POST com `sid` no porteiro (timeouts e corpos próprios) e **sticky sessions** a partir da 2ª instância. Com só WebSocket, o porteiro precisa apenas de um túnel de `upgrade`.
- **Consequência.** Redes que bloqueiam WebSocket ficam sem chat (risco aceito). Reverter significa ligar o polling, criar as rotas no porteiro e configurar sticky sessions no balanceador.
- **Restrição de hospedagem.** O frontend (`server.mjs` + túnel) precisa rodar na AWS num host que suporte WebSocket: EC2 ou Lightsail com Compose, ou ECS atrás de um ALB. Vercel e Amplify foram descartados. O **idle timeout do ALB é de 60 s por padrão**, acima do `pingInterval` de 25 s, então o heartbeat mantém a conexão viva. Não reduza o idle timeout abaixo de cerca de 30 s. O deploy está fora desta Spec.

### ADR-3 — Adapter em memória e instância única; migração futura para `@socket.io/postgres-adapter`
- **Decisão.** Adapter padrão (em memória), uma instância do backend.
- **Por quê.** O banco é a fonte de verdade. O push é *best-effort* e o cliente sempre ressincroniza por `seq` (§5.3). Perder um push não perde dado.
- **Gatilho para migrar.** Quando houver uma 2ª instância do backend.
- **Para onde.** `@socket.io/postgres-adapter` (0.5.0, nov/2025): LISTEN/NOTIFY sem infra nova. Exige:
  - pool `pg` próprio (não o de 4 conexões);
  - a tabela auxiliar (`socket_io_attachments`) no schema `primeshow`;
  - a limpeza periódica do adapter.

  Sem sticky sessions, por causa do ADR-2. Presença passa a usar `fetchSockets()` via adapter.
- **Descartado.** Redis adapter: serviço novo, e a decisão registrada é "Redis só se houver necessidade".
- **Consequência.** Reiniciar o backend derruba todas as conexões; os clientes reconectam e ressincronizam.

### ADR-4 — `connectionStateRecovery` desligado; resync por `seq` via HTTP
- **Por quê.**
  - A recuperação "nem sempre é bem-sucedida" (documentação do Socket.IO).
  - Com o adapter em memória, ela se perde quando o servidor reinicia.
  - Não tem suporte no Redis pub/sub e está "WIP" no adapter Postgres.
  - `skipMiddlewares` deixaria entrar uma sessão revogada durante a queda.
- **Consequência.** Há um só caminho de recuperação (HTTP `depois=<seq>`), testável e independente do adapter.

### Decisões de produto (Pedro, 02/12/2026)
- **D1.** Conversas nascem só pelo `admin-cli abrir-conversa`, via `garantirConversa` idempotente. O gatilho futuro (pós-show ou pós-pagamento) é decidido na Spec da contratação.
- **D2.** Uma conversa por par. `contratacao_id` e `origem` servem só para rastreio.
- **D3.** Anexos: JPEG, PNG e WebP + PDF, 10 MB, 20 por hora, sem antivírus (risco aceito).
- **D4.** Limites: 4000 caracteres, 30 mensagens por minuto por usuário, 5 abas (a 6ª derruba a mais antiga).
- **D5.** Sessão: enviar e ler tocam a sessão no máximo 1 vez por minuto; aba parada não conta; revalidação no máximo a cada 60 s, sem tocar; logout e desativação derrubam a conexão em até 60 s.
- **D6.** Sem detecção de contato. Aviso fixo "moderado ao vivo" na conversa (§5.9).
- **D7.** Admin sem acesso e sem participação; denúncia e bloqueio fora da v1.
- **D8.** Retenção sem exclusão automática; prazo a definir com o jurídico.
- **D9.** Presença visível só para contrapartes; sem "visto por último"; confirmação de leitura não desligável.
- **D10.** Conversa com a contraparte desativada fica só para leitura (decisão técnica derivada).

## 4. Arquitetura e arquivos

### 4.1 Visão
```
Navegador (socket.io-client, transports:['websocket'], path:'/api/chat/socket.io', addTrailingSlash:false)
  ──WSS:3000──▶ frontend/server.mjs ── 'upgrade' em /api/chat/socket.io ──▶ tunel-chat.mjs (Origin, cookie, cabeçalhos filtrados)
                 └─ HTTP /api/chat/* (rotas-api.mjs) ──▶ proxy existente
  ──TLS──▶ backend:4040  ├─ Socket.IO (path /chat/socket.io) → chat/socket.ts → chat/servico.ts → chat/store.ts → PostgreSQL
                         └─ roteador próprio → chat/rotas.ts → chat/servico.ts
admin-cli abrir-conversa → chat/servico.garantirConversa → PostgreSQL (sem push; aparece na próxima listagem)
```

### 4.2 Acoplamento ao servidor
- No `server.ts`: `const io = new Server(server, opcoes)`, depois do `createServer` e antes do `listen`. O Socket.IO intercepta só o `path`; o handler próprio continua atendendo todas as outras rotas, como o protótipo mostrou.
- Opções obrigatórias:
  - `path: '/chat/socket.io'`
  - `addTrailingSlash: false`
  - `serveClient: false`
  - `transports: ['websocket']`
  - `maxHttpBufferSize: 32 * 1024`
  - `perMessageDeflate: false`
  - `pingInterval: 25_000`
  - `pingTimeout: 20_000`
  - `connectTimeout: 45_000`
  - `allowRequest` (§5.1)
  - **sem** `cors`, **sem** `cookie`, **sem** `connectionStateRecovery`
- Tipagem: `Server<EventosDoCliente, EventosDoServidor, Record<string, never>, DadosDoSocket>`, com os tipos derivados (`z.infer`) dos schemas de `protocolo.ts`.

### 4.3 Arquivos — criar (`backend/src/chat/`)

| Arquivo | Responsabilidade (uma frase) |
|---|---|
| `tipos.ts` | Interfaces do domínio (`Conversa`, `Mensagem`, `Anexo`, `ChatStore`, `ChatServico`) e resultados tipados. |
| `store.ts` | SQL do chat e criação do schema no `initialize()` com advisory lock `CHAT_SCHEMA_LOCK = 77834301`. |
| `servico.ts` | Regras: `garantirConversa`, envio idempotente, ponteiros entregue/lida, listagens, ciclo dos anexos, contraparte inativa. **Único lugar de verdade das regras do chat.** |
| `texto.ts` | Normalização e limite do texto (4000 pontos de código). Reaproveita a regra de limpeza da bio (§5.2). |
| `anexos.ts` | Formatos aceitos do chat (JPEG/PNG/WebP/PDF, 10 MB), checagem do PDF pelos bytes e higienização do nome do arquivo. |
| `protocolo.ts` | Schemas Zod de cada evento do cliente, tipos dos eventos do servidor e códigos de erro. É o contrato versionado. |
| `socket.ts` | Configura o `io`: `allowRequest`, middleware de sessão, limites por socket, handlers que chamam o serviço, revalidação de sessão e limite de abas. |
| `presenca.ts` | Contagem de sockets por usuário, tolerância de 10 s para offline e cálculo de quem recebe o evento de presença (só contrapartes). |
| `rotas.ts` | Rotas HTTP do chat (listas, histórico, anexos), no padrão `rotasDoPortfolio`. |

### 4.4 Arquivos — modificar

| Arquivo | Mudança |
|---|---|
| `backend/src/server.ts` | Monta store, serviço e `Armazenamento` do chat (`MIDIA_DIR/chat`). `chatStore.initialize()` depois do `authStore`. Rotas em `Dependencias.chat?`. Cria o `io`. O `stop()` chama `io.close()` (que fecha os sockets e o servidor) e depois `pool.end()`. |
| `backend/src/auth/servico.ts` + `auth/tipos.ts` | `validarSessao(token, opcoes?: { tocar?: boolean })`, com padrão `tocar: true`. O predicado de expiração continua sendo um só. |
| `backend/src/auth/rotas.ts` | Exporta `ipDoCliente`. |
| `backend/src/config.ts` | `lerOrigemPublica()`: lê `PUBLIC_ORIGIN` e normaliza com `new URL(...).origin`. Sem a variável, o chat **não sobe**: o `io` não é criado e um aviso vai para o log. As rotas HTTP do chat continuam disponíveis. |
| `backend/src/portfolio/rotas.ts` | `servirArquivo(..., disposicao: 'inline' \| 'attachment', nomeArquivo?)`. O padrão `inline` mantém o comportamento atual. |
| `backend/src/admin-cli.ts` | Comando `abrir-conversa <email-contratante> <email-artista>`. |
| `backend/package.json` | Dependências `socket.io@^4.8.4` e devDependency `socket.io-client@^4.8.4`. Conferir no lockfile `ws` ≥ 8.23.0. |
| `backend/.env.example` | `PUBLIC_ORIGIN=https://localhost:3000`. |
| `frontend/server.mjs` | Roteamento do `upgrade`: `/api/chat/socket.io` vai para `tunelChat`; o resto segue para o HMR no dev ou é destruído em produção. O `stop()` destrói os túneis abertos. |
| `frontend/tunel-chat.mjs` (novo) | Túnel de `upgrade` até o backend (§6.5). |
| `frontend/rotas-api.mjs` | Rotas HTTP do chat. Generaliza a query permitida por rota (`consulta: {nome: validador}`), mantendo o comportamento atual da prospecção. |
| `compose.yaml` | `PUBLIC_ORIGIN: https://localhost:3000` no serviço `backend`. |

## 5. Fluxos e regras

### 5.1 Conexão (handshake)
1. Túnel (`frontend/tunel-chat.mjs`):
   - o caminho precisa ser exatamente `/api/chat/socket.io` e a query exatamente `EIO=4` e `transport=websocket`;
   - `Origin` precisa ser igual a `publicOrigin`;
   - o cookie de sessão precisa estar presente.

   Se algo falhar, a resposta HTTP é escrita no socket (400, 403 ou 401) e o socket é destruído.
2. Backend, `allowRequest(req, cb)`:
   - `Origin` precisa ser igual a `PUBLIC_ORIGIN` (proteção contra CSWSH, em defesa em profundidade);
   - limite de handshakes por IP (`chaveDeLimite(ipDoCliente(req, segredoProxy))`, 30 por minuto);
   - teto global de 2000 sockets (`io.engine.clientsCount`).

   Se algo falhar, `cb(codigo, false)`.
3. Backend, `io.use` (middleware do namespace `/`):
   - `socket.handshake.auth` precisa passar no strictObject `{ versao: 1 }`; senão, `next(Error('versao'))`.
   - `lerToken(socket.request.headers.cookie)` + `validarSessao(token)` (toca). Sem usuário: `next(Error('nao_autorizado'))`.
   - Papel diferente de `artista` e `contratante`: `next(Error('acesso_restrito'))`.
   - Grava `socket.data = { usuario, token, ultimoToqueEm }`.
4. Na conexão:
   - `socket.join('usuario:' + id)`.
   - Limite de abas: se o usuário passar a ter 6 sockets nesta instância, o mais antigo recebe `encerrado {motivo: 'outra_aba'}` e `disconnect(true)`.
   - Registra a presença (§5.5), agenda a revalidação de sessão (§5.6) e emite `presenca_inicial` com as contrapartes online.

### 5.2 Envio de mensagem (`enviar`)
1. `socket.use` valida o evento (Zod) e os limites (§5.7). Se falhar, ack `{ok:false, erro}`.
2. `servico.enviar(usuarioId, {clienteId, conversaId, texto | anexoId})`.
   - **Texto:** `texto.ts` normaliza `\r\n` para `\n`, remove caracteres de controle exceto `\n`, reduz 3 ou mais quebras para 2 e faz `trim`. Vazio vira `texto_vazio`; mais de 4000 pontos de código vira `texto_longo`.
   - **Transação** (`emTransacao`):
     1. `SELECT ... FROM chat_conversas WHERE id=$1 AND $2 IN (contratante_id, artista_id) FOR UPDATE`. Sem linha: `conversa_inexistente`. Não revela se a conversa existe.
     2. `SELECT` da mensagem com `(conversa_id, autor_id, cliente_id)`. Se existir, **devolve a existente** (`duplicada: true`) sem incrementar nada.
     3. Para um novo envio, contraparte com `usuarios.ativo = false`: `contraparte_inativa`.
     4. Anexo: `UPDATE chat_anexos SET status='anexado' WHERE id=$a AND conversa_id=$c AND autor_id=$u AND status='pronto' RETURNING ...`. Sem linha: `anexo_invalido`.
     5. `UPDATE chat_conversas SET ultima_seq = ultima_seq + 1, ultima_mensagem_em = now(), <ponteiros do autor> = ultima_seq + 1 ... RETURNING ultima_seq`. O autor leu e recebeu a própria mensagem.
     6. `INSERT` em `chat_mensagens`.
3. Depois do commit:
   - ack `{ok:true, mensagem}` para quem enviou;
   - `socket.to(['usuario:'+autor, 'usuario:'+contraparte]).emit('mensagem', mensagem)`, que chega às outras abas do autor e à contraparte. Se for duplicata, só o ack é repetido.
4. A sessão é tocada no máximo 1 vez por minuto (§5.6).
5. Garantias:
   - `seq` é contíguo, único e na ordem de commit em cada conversa, pelo lock da linha + `UNIQUE(conversa_id, seq)`;
   - idempotência pelo `UNIQUE(conversa_id, autor_id, cliente_id)`;
   - um anexo vira no máximo uma mensagem (`UNIQUE(anexo_id)` + transição `pronto` → `anexado`).

### 5.3 Ordem, entrega e resync (contrato do cliente)
- O push é *best-effort*. A fonte de verdade é `GET /chat/conversas/:id/mensagens`.
- Ao conectar ou reconectar, o cliente:
  1. espera o `connect`;
  2. chama `GET /chat/conversas`;
  3. para cada conversa com `ultimaSeq` maior que a última `seq` local, chama `GET .../mensagens?depois=<seq>` (páginas de até 100);
  4. mescla por `seq`, ignorando duplicatas.
- Ao receber `mensagem` com `seq` maior que a última local + 1 (lacuna), o cliente refaz o passo 3 para essa conversa.
- Envio pendente sem ack (timeout de 10 s ou queda): reenviar com o **mesmo** `clienteId`. O servidor devolve a mensagem existente.

### 5.4 Entregue e lida
- `recebida {conversaId, ateSeq}`: o cliente envia ao receber mensagens, por push ou por HTTP.
- `lida {conversaId, ateSeq}`: o cliente envia quando a conversa está visível.
- No servidor:
  - `UPDATE` só da coluna do papel do usuário;
  - `entregue_ate = GREATEST(entregue_ate, LEAST($n, ultima_seq))`;
  - em `lida`, também `lida_ate = GREATEST(lida_ate, LEAST($n, ultima_seq))` e `entregue_ate = GREATEST(entregue_ate, lida_ate)`;
  - não participante recebe `conversa_inexistente`.
- Se algum ponteiro mudou, emite `leitura {conversaId, usuarioId, entregueAteSeq, lidaAteSeq}` para a room da contraparte e para as outras abas do usuário.
- Não lidas = mensagens com `seq > minha lida_ate` e `autor_id <> eu`.
- A confirmação de leitura não pode ser desligada (D9).

### 5.5 Presença e digitando (memória)
- **Presença.**
  - `presenca.ts` mantém `Map<usuarioId, quantidade de sockets>`.
  - Na transição de 0 para 1 socket: emite `presenca {usuarioId, online:true}` (volatile) para as rooms das contrapartes.
  - Na transição de 1 para 0: espera **10 s**; se continuar em 0, emite `online:false`.
  - As contrapartes vêm de `store.contrapartes(usuarioId)`, consultado ao conectar e guardado em `socket.data`.
  - Presença nunca vai para quem não tem conversa com o usuário (D9).
  - Não há "visto por último" nem persistência.
- **Digitando.**
  - Evento `digitando {conversaId}`, sem ack.
  - Participação conferida pelo cache de `socket.data` (conversaId → contraparte). Em falta no cache, consulta o store uma vez e guarda.
  - Repassa `digitando {conversaId, usuarioId}` (volatile) só para a room da contraparte.
  - Limite: 1 a cada 2 s por conversa e socket; o excesso é descartado em silêncio.
  - O cliente esconde o indicador depois de 6 s sem novo evento.

### 5.6 Sessão em conexões longas
- O handshake usa `validarSessao(token)` (toca).
- **Revalidação:** a próxima consulta `validarSessao(token, {tocar:false})` começa de 50 a 54 s após o início da última consulta válida. O prazo independente de 60 s inclui o tempo de resposta. Em erro temporário, cabe uma tentativa curta dentro do prazo. Se a sessão for inválida, o papel mudar ou o prazo terminar sem confirmação, o servidor emite `encerrado` com motivo `sessao_expirada` e desconecta. O cliente não reconecta sozinho quando o servidor inicia a desconexão.
- **Toque:** `enviar`, `lida` e `recebida` chamam `validarSessao(token)` (toca) no máximo 1 vez por minuto por socket. `digitando` não toca. Aba parada não conta como uso (D5).
- O timer é limpo no `disconnect`.
- **Efeito:** logout, desativação (CLI) e troca de senha (CLI) derrubam a conexão em até 60 s.

### 5.7 Limites

| Limite | Valor | Ao exceder |
|---|---|---|
| Tamanho de pacote (`maxHttpBufferSize`) | 32 KiB | o transporte cai (comportamento do engine.io) |
| Texto | 4000 pontos de código | ack `texto_longo` |
| `enviar` por usuário (todas as abas) | 30 por minuto (`criarLimitador` com chave `usuarioId`) | ack `limite` com `tenteEmSeg` |
| Pacotes por socket | 30 a cada 10 s | `encerrado {motivo:'abuso'}` + `disconnect(true)` |
| `digitando` | 1 a cada 2 s por conversa e socket | descartado |
| Abas por usuário | 5 | a mais antiga é encerrada (`outra_aba`) |
| Handshakes por IP | 30 por minuto | `allowRequest` recusa |
| Sockets totais | 2000 | `allowRequest` recusa |
| Pedidos de anexo | 20 por hora por usuário | HTTP 429 + `Retry-After` |
| Envios de arquivo simultâneos | 2 por usuário | HTTP 429 |
| Fila de escrita por socket (backpressure) | ver P1 em §10 | `disconnect(true)` |

Os limites ficam em memória e zeram ao reiniciar, o mesmo comportamento aceito para a autenticação.

### 5.8 Anexos
1. **Pedido:** `POST /chat/conversas/:id/anexos {mime, tamanho, nome}`.
   - Participante e contraparte ativa.
   - `mime` aceito e `tamanho` ≤ 10 MB.
   - 20 pedidos por hora por usuário.
   - Antes de criar, procura anexos `pendente` ou `pronto` com mais de 1 h, além dos já expirados. A limpeza compartilha com o PUT a reserva do ID na instância. Marca `expirado`, apaga o arquivo e, após sucesso, exclui a linha. Em falha de armazenamento, a linha expirada persiste para nova tentativa. Anexos expirados ficam indisponíveis para envio, publicação e leitura.
   - Cria o anexo `pendente` com `chave` UUID.
   - Responde 201 `{id, envio:{url:'/api/chat/anexos/<id>/arquivo', metodo:'PUT'}}`.
2. **Envio:** `PUT /chat/anexos/:id/arquivo`.
   - Só o autor, só com o anexo `pendente`, no máximo 2 simultâneos.
   - Grava em fluxo com o limite do tamanho declarado.
   - Confere os bytes: JPEG, PNG e WebP pelo `conteudoConfere` do portfólio; PDF pelo prefixo `%PDF-`.
   - Imagens passam pelo `limparMetadados` (regravação sem EXIF/GPS) e o tamanho final é atualizado.
   - Marca `pronto`. Responde 204.
   - Erros: 404 (não existe ou é de outro), 409 (estado), 413, 415, 422 (conteúdo inválido).
3. **Publicação:** evento `enviar {clienteId, conversaId, anexoId}` (§5.2), que faz a transição `pronto` → `anexado`.
4. **Leitura:** `GET /chat/anexos/:id`.
   - Só participante da conversa e só com o anexo `anexado`. O autor também vê o próprio anexo `pronto`. Fora isso, **404**.
   - Usa `servirArquivo` com `nosniff`, `CSP: default-src 'none'; sandbox` e `Cache-Control: private, no-store`.
   - Imagens: `inline`.
   - **PDF: sempre `attachment`**, com `filename*=UTF-8''<nome codificado>`.
5. **Nome do arquivo:** só para exibição. NFC, sem caracteres de controle nem `/ \ : * ? " < > |`, até 100 caracteres. Vazio vira `anexo.<ext>`. A extensão exibida é a do mime real.
6. **Armazenamento:** `criarArmazenamentoLocal(join(MIDIA_DIR, 'chat'))`. As chaves são UUID; o volume `./midia` já existe.
7. Sem antivírus na v1 (D3, risco R5).

### 5.9 Aviso fixo de moderação (requisito para o frontend)
- A tela da conversa exibe permanentemente, no topo ou no rodapé da conversa e sempre visível, o texto: **"Este bate-papo está sendo moderado ao vivo."** Texto escolhido pelo Pedro.
- **Onde fica:** constante do frontend. O backend **não** expõe o texto. É a opção mais simples: o aviso é apresentação, não tem regra no servidor, e mudar o texto não exige deploy do backend nem mudança de contrato.
- Ver o risco R1: o aviso afirma uma moderação que a v1 não tem.

### 5.10 `garantirConversa` e CLI
- `servico.garantirConversa({contratanteId, artistaId, origem: 'admin' | 'contratacao', contratacaoId?})`. Devolve `{conversa, criada: boolean}`.
  - Confere os papéis (`contratante` e `artista`) e que os dois estejam ativos. Senão, `{ok:false, motivo}`.
  - SQL: `INSERT ... ON CONFLICT (contratante_id, artista_id) DO NOTHING RETURNING *`. Sem retorno, `SELECT` da existente.
  - Idempotente e segura em concorrência (`UNIQUE`).
- **Ponto de extensão:** a Spec da contratação chama esta função **depois do commit** do seu evento (pós-pagamento ou pós-show, a decidir), com `origem:'contratacao'` e `contratacaoId`. Uma conversa existente não é alterada: o `contratacao_id` registra só a primeira origem.
- **CLI:** `docker compose exec backend node dist/admin-cli.js abrir-conversa <email-contratante> <email-artista>`.
  - Saídas: `Conversa criada: <id>`, `Conversa já existia: <id>`, ou erro legível (e-mail não encontrado, papel errado, conta inativa). Código de saída ≠ 0 em erro.
  - Sem push em tempo real: a conversa aparece na próxima listagem.

### 5.11 Shutdown
- No SIGTERM/SIGINT, o `stop()` do backend:
  1. `io.close()`, que desconecta todos os sockets (o cliente recebe `transport close` e reconecta com backoff) e fecha o servidor HTTPS;
  2. no callback, `pool.end()`;
  3. limpa os timers de revalidação e de presença.
- No frontend, o `stop()` destrói todos os túneis registrados antes de `server.close()`, senão o `close` não termina (§2.1).

### 5.12 Observabilidade
- Uma linha de log a cada 5 min, só quando houver movimento: `Chat: sockets=<n> usuarios=<n> mensagens=<n> recusas={limite, abuso, validacao, handshake} encerradas={sessao, outra_aba, abuso, lento}`.
- Erros inesperados nos handlers: log com `usuarioId`, `conversaId` e o nome do evento, **nunca o conteúdo**. O ack é `{ok:false, erro:'interno'}`.
- Nenhum texto de mensagem, nome de arquivo ou token aparece em log.

## 6. Contratos

### 6.1 Banco (schema `primeshow`, criado em `chat/store.ts` → `initialize()`)
```sql
-- dentro de emTransacao + SELECT pg_advisory_xact_lock(77834301)
CREATE TABLE IF NOT EXISTS primeshow.chat_conversas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contratante_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  origem text NOT NULL CHECK (origem IN ('admin', 'contratacao')),
  contratacao_id uuid,                       -- rastreio; FK quando a contratação existir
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
);
CREATE INDEX IF NOT EXISTS chat_conversas_artista_idx ON primeshow.chat_conversas (artista_id);
-- (contratante_id) já é coberto pelo índice do UNIQUE.

CREATE TABLE IF NOT EXISTS primeshow.chat_anexos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversa_id uuid NOT NULL REFERENCES primeshow.chat_conversas (id),
  autor_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  chave uuid NOT NULL UNIQUE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  tamanho integer NOT NULL CHECK (tamanho > 0 AND tamanho <= 10485760),
  nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 100),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pronto', 'anexado', 'expirado')),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_anexos_limpeza_idx ON primeshow.chat_anexos (criado_em) WHERE status <> 'anexado';

CREATE TABLE IF NOT EXISTS primeshow.chat_mensagens (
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
);
```
- `char_length` conta pontos de código, a mesma métrica de `texto.ts`.
- Sem `ON DELETE CASCADE`: não existe exclusão de usuário (só desativação) e a retenção não tem exclusão automática (D8).
- O papel dos participantes não pode ser checado por `CHECK` entre tabelas. A garantia fica no único ponto de criação, `garantirConversa`, com teste.

**Consultas principais**
- **Lista:** conversas do usuário (`contratante_id = $u OR artista_id = $u`), com a contraparte (nome exibido = `vulgo` do perfil ou `nome`; e `ativo`), `ultimaSeq`, `ultimaMensagemEm`, os ponteiros dos dois lados e `naoLidas`.
  - `naoLidas`: `count(*)` das mensagens com `seq > minha lida_ate AND autor_id <> $u`, limitado a 100.
  - Ordem: `ultima_mensagem_em DESC NULLS LAST, id DESC`.
  - Cursor `(ultima_mensagem_em, id)`, 30 por página.
- **Histórico:** `WHERE conversa_id=$c AND seq < $antes ORDER BY seq DESC LIMIT $n`, ou `seq > $depois ORDER BY seq ASC LIMIT $n`. Usa o índice do `UNIQUE (conversa_id, seq)`.

### 6.2 Eventos Socket.IO (`protocolo.ts`, versão 1)

**Handshake:** `auth: { versao: 1 }` (strictObject). Erros no `connect_error.message`: `versao`, `nao_autorizado`, `acesso_restrito`. A `Origin` recusada no `allowRequest` aparece no cliente como erro de transporte.

**Cliente → servidor.** Todos são strictObject. Payload binário ou campo extra torna o pacote inválido.

| Evento | Payload | Ack |
|---|---|---|
| `enviar` | `{ clienteId: uuid, conversaId: uuid, texto: string }` ou `{ clienteId, conversaId, anexoId: uuid }` (união; exatamente um dos dois) | `{ ok: true, mensagem: Mensagem, duplicada: boolean }` ou `{ ok: false, erro: CodigoErro, tenteEmSeg?: number }` |
| `recebida` | `{ conversaId: uuid, ateSeq: int ≥ 0 }` | `{ ok: true }` ou `{ ok: false, erro }` |
| `lida` | `{ conversaId: uuid, ateSeq: int ≥ 0 }` | `{ ok: true }` ou `{ ok: false, erro }` |
| `digitando` | `{ conversaId: uuid }` | sem ack |

- Eventos com ack que chegam **sem** a função de ack são recusados e contam como inválidos para o limite de abuso.
- Evento desconhecido também conta como inválido. Com 5 inválidos em 1 min: `encerrado {motivo:'abuso'}` + `disconnect(true)`.

**Servidor → cliente**

| Evento | Payload | Entrega |
|---|---|---|
| `mensagem` | `Mensagem` | room da contraparte + outras abas do autor |
| `leitura` | `{ conversaId, usuarioId, entregueAteSeq, lidaAteSeq }` | contraparte + outras abas |
| `digitando` | `{ conversaId, usuarioId }` | volatile, contraparte |
| `presenca` | `{ usuarioId, online: boolean }` | volatile, contrapartes |
| `presenca_inicial` | `{ online: uuid[] }` | só o socket que conectou |
| `encerrado` | `{ motivo: 'sessao_expirada' \| 'outra_aba' \| 'abuso' \| 'lento' }` | antes de `disconnect(true)` |

```ts
type Mensagem = {
  id: string; conversaId: string; seq: number; autorId: string;
  tipo: 'texto' | 'anexo'; texto: string | null;
  anexo: { id: string; mime: string; tamanho: number; nome: string } | null;
  criadaEm: string; // ISO 8601
};
```

**`CodigoErro`:** `invalido`, `conversa_inexistente`, `contraparte_inativa`, `texto_vazio`, `texto_longo`, `anexo_invalido`, `limite`, `interno`.

**Compatibilidade.** Mudanças incompatíveis exigem `versao: 2`, com convivência das duas versões enquanto houver cliente antigo. Campos novos opcionais nos eventos do servidor não mudam a versão.

### 6.3 HTTP (backend; no frontend com o prefixo `/api`)

| Método e rota | Acesso | Resposta |
|---|---|---|
| `GET /chat/conversas?antes=<cursor>` | artista ou contratante | 200 `{ conversas: [{ id, contraparte: { id, nome, ativo, papel }, ultimaSeq, ultimaMensagemEm, minhaEntregueAte, minhaLidaAte, contraparteEntregueAte, contraparteLidaAte, naoLidas }], proximo: string \| null }` |
| `GET /chat/conversas/:id/mensagens?antes=<seq>` ou `?depois=<seq>`, mais `&limite=1..100` (padrão 50) | participante; outros recebem 404 | 200 `{ mensagens: Mensagem[] }` (ordem crescente de `seq`). `antes` e `depois` juntos dão 400. |
| `POST /chat/conversas/:id/anexos` `{ mime, tamanho, nome }` | participante, contraparte ativa | 201 `{ id, envio: { url, metodo: 'PUT' } }`; 400, 404, 409 (contraparte inativa), 413, 429 |
| `PUT /chat/anexos/:id/arquivo` | autor | 204; 404, 409, 413, 415, 422, 429 |
| `GET /chat/anexos/:id` | participante (anexado) ou autor | arquivo (Range aceito); 404 |

- Erros no formato existente: `{ erro: 'mensagem em português' }`.
- Sem sessão: 401. Admin: 403. Recurso de outra pessoa: **404** (não revela que existe).
- O cursor opaco codifica a tupla de data e UUID em JSON e base64url. A data de ordenação é expressa em UTC com seis casas decimais. O serviço valida a data e o UUID com Zod.

**`rotas-api.mjs`**
- Rotas novas:
  - `/api/chat/conversas` (GET, query `antes`);
  - `/api/chat/conversas/:id/mensagens` (GET, query `antes`/`depois`/`limite`);
  - `/api/chat/conversas/:id/anexos` (POST);
  - `/api/chat/anexos/:id/arquivo` (PUT, `envioDeArquivo`, `limiteArquivo` de 10 MB);
  - `/api/chat/anexos/:id` (GET, `leituraDeArquivo`).
- A query string passa a ser permitida **por rota e por nome**, com validador. Valores inválidos dão 400 no porteiro.
- A prospecção mantém exatamente o comportamento atual, com teste de regressão em `frontend/test/rotas-api.test.mjs`.

### 6.4 Túnel do chat (`frontend/tunel-chat.mjs`)
- `server.on('upgrade', (req, socket, head) => …)`: caminho `/api/chat/socket.io` vai para `tunelChat(req, socket, head, config)`; senão, dev vai para `app.getUpgradeHandler()` e produção destrói o socket.
- **Validação:** caminho e query exatos (`EIO=4`, `transport=websocket`), `Origin === publicOrigin` e cookie de sessão presente. Falha: resposta HTTP mínima no socket (`400`, `403` ou `401`, com `Connection: close`) e `destroy`.
- **Pedido ao backend:** `https.request` para `BACKEND_URL` + `/chat/socket.io?EIO=4&transport=websocket`, com `agent: false`, `ca` e timeout de handshake de 10 s.
  - Repassa: `Connection: Upgrade`, `Upgrade: websocket`, `Sec-WebSocket-Key`, `Sec-WebSocket-Version`, `Origin`, o cookie de sessão (só ele, via `cookieDeSessao`), `User-Agent`, `X-Forwarded-For` (`ipDoNavegador`) e `X-Proxy-Secret`.
  - **Não repassa** `Sec-WebSocket-Extensions` nem outros cabeçalhos.
- **`upgrade` do backend:** escreve `HTTP/1.1 101 Switching Protocols` com `Upgrade`, `Connection` e `Sec-WebSocket-Accept` no socket do cliente. Escreve o `head` dos dois lados e liga os sockets nos dois sentidos. Erro ou `close` em qualquer lado destrói os dois.
- **`response` não-101 do backend** (403 ou 429): repassa a linha de status e `Content-Type`/corpo curto, depois destrói.
- Sem timeout depois do 101. O heartbeat do engine.io cuida da vivacidade.
- Cada túnel entra num `Set` do módulo; `stop()` chama `destruirTuneis()`.

### 6.5 Configuração e dependências
- **Backend:**
  - `PUBLIC_ORIGIN` (obrigatória para o chat em tempo real);
  - `MIDIA_DIR` existente (os anexos ficam em `MIDIA_DIR/chat`);
  - `socket.io@^4.8.4`;
  - dev: `socket.io-client@^4.8.4`;
  - **lockfile: `ws` ≥ 8.23.0** (verificar com `npm ls ws`).
- **Frontend:** nenhuma dependência nova nesta Spec. O `socket.io-client` entra quando a interface do chat for feita.
- **Compose:** só `PUBLIC_ORIGIN` no `backend`. Nenhum serviço novo, porta nova ou volume novo.

## 7. Riscos e mitigação

| # | Risco | Mitigação / decisão |
|---|---|---|
| R1 | **O aviso "moderado ao vivo" afirma uma moderação que a v1 não tem.** O admin não tem acesso e não existe processo de moderação (D6, D7). Pode configurar informação enganosa (CDC) e uma expectativa de tratamento de dados não declarada (LGPD: transparência e finalidade). | Decisão consciente do Pedro. **Antes de abrir para usuários reais**, os Termos de Uso e a Política de Privacidade precisam prever o acesso ou monitoramento das conversas (finalidade, base legal, quem acessa, quando), ou o texto precisa ser ajustado. Pendência P3. |
| R2 | Troca de contato fora da plataforma contornando os 15% | Sem detecção na v1 (D6). O aviso fixo serve de dissuasão. Os Termos de Uso devem proibir a prática. |
| R3 | CSWSH: um site malicioso abre o socket com o cookie da vítima | `Origin` checada no túnel e no `allowRequest`; SameSite=Strict; sem `cors`. |
| R4 | Sessão revogada continua conectada | Revalidação no máximo a cada 60 s; derrubada em até 60 s (D5). |
| R5 | PDF malicioso (sem antivírus) | Sempre `attachment`, `nosniff`, `CSP sandbox`, bytes conferidos; só participantes baixam. Risco aceito (D3). |
| R6 | Duplicação por retry, clique duplo ou `retries` do cliente | `UNIQUE (conversa_id, autor_id, cliente_id)`; o ack devolve a existente. |
| R7 | Push perdido ou fora de ordem (instância única, reinício, lacuna) | `seq` por conversa + resync HTTP obrigatório (§5.3). |
| R8 | Pool `pg` de 4 conexões disputado com o resto da API | Transação curta por envio. Medir com o teste de carga leve (§8.3). Aumentar o `max` só com evidência. |
| R9 | Consumidor lento acumula memória | P1: limite da fila de escrita via API interna do engine.io, a confirmar em teste. Eventos efêmeros são `volatile`. |
| R10 | XSS pelo texto ou pelo nome do arquivo | O servidor guarda texto puro normalizado. O frontend **renderiza só como texto** (nunca HTML). `filename*` codificado. |
| R11 | Dados pessoais nas mensagens e anexos (LGPD) | Acesso só dos participantes; logs sem conteúdo; fotos sem metadados; retenção a definir (P4); exportação e exclusão a pedido do titular fora da v1. |
| R12 | Rede que bloqueia WebSocket | Sem fallback (ADR-2, aceito). |
| R13 | Hospedagem do frontend sem WebSocket | Restrição registrada (ADR-2). O idle timeout do ALB fica ≥ 30 s (o padrão é 60 s). |
| R14 | Reinício derruba todas as conexões (thundering herd) | Backoff com jitter do `socket.io-client`; escala inicial pequena. |
| R15 | Superfície de dependências do Socket.IO | Versões fixadas por faixa compatível; `npm audit` no build; `ws` ≥ 8.23.0. |
| R16 | Limites em memória zeram ao reiniciar | Aceito, como na autenticação. |

## 8. Estratégia de testes

Os comandos e o padrão são os do repositório: `npm run typecheck`, `npm test` e `npm run build` no backend; `npm test` no frontend. Os testes de PostgreSQL rodam só com um banco dedicado de teste, na variável `CHAT_TEST_DATABASE`, cujo nome precisa casar com `^primeshow_[a-z0-9_]*test[a-z0-9_]*$`. Sem a variável, esses testes são pulados, no padrão de `agenda-ocupacoes-pg.test.ts`.

### 8.1 Unitários (stores falsos)
- `texto.ts`: normalização, vazio, limite exato de 4000 e 4001 pontos de código (inclusive emoji).
- `anexos.ts`: bytes de PDF e imagem, mime trocado, nome higienizado (controle, `../`, 101 caracteres, vazio).
- `protocolo.ts`: cada evento válido e inválido (campo extra, `texto` + `anexoId` juntos, uuid inválido, `ateSeq` negativo).
- `servico.ts`:
  - não participante recebe `conversa_inexistente`;
  - contraparte inativa bloqueia envio e pedido de anexo;
  - duplicata devolve a existente;
  - anexo de outro autor ou de outra conversa recebe `anexo_invalido`;
  - `garantirConversa` com papel errado, conta inativa ou mesmo usuário recusa.
- `presenca.ts`: transições 0↔1, tolerância de 10 s (relógio injetado), presença só para contrapartes.

### 8.2 PostgreSQL (banco real de teste)
- **Concorrência de envio:** 50 `enviar` simultâneos (`Promise.all`) na mesma conversa, dos dois participantes, geram `seq` = 1..50 sem lacuna nem repetição.
- **Idempotência concorrente:** 10 envios simultâneos com o mesmo `clienteId` geram 1 linha e 10 acks com a mesma mensagem.
- **`garantirConversa` concorrente:** 10 chamadas simultâneas para o mesmo par geram 1 conversa.
- **Anexo concorrente:** 2 envios simultâneos com o mesmo `anexoId` geram 1 mensagem.
- **Ponteiros:** `lida` com `ateSeq` maior que `ultima_seq` fica limitado; um ponteiro menor não regride; `lida` avança `entregue`.
- **Não lidas:** ignoram as próprias mensagens.
- **Paginação:** `antes` e `depois` nas bordas (0, `ultima_seq`, vazio), ordem crescente, limite 100; cursor da lista com empates de `ultima_mensagem_em`.
- **Schema:** dois `initialize()` simultâneos não falham (advisory lock).
- **CHECKs:** inserir texto e anexo juntos, ou `seq` repetido, falha no banco.

### 8.3 Socket.IO (servidor real + `socket.io-client`, store real ou falso conforme o caso)
- **Handshake:** Origin errada é recusada; sem cookie gera `nao_autorizado`; `versao` ausente ou 2 gera `versao`; admin gera `acesso_restrito`; transporte polling recebe 400; 31º handshake do mesmo IP no minuto é recusado.
- **Envio:** ack com a mensagem; a contraparte e a outra aba do autor recebem `mensagem`; quem enviou não recebe duplicada.
- **Limites:**
  - pacote de 33 KiB derruba o transporte;
  - 31ª mensagem no minuto recebe `limite`;
  - 31 pacotes em 10 s geram `encerrado abuso`;
  - evento desconhecido ou sem ack conta como inválido;
  - 6ª aba encerra a mais antiga com `outra_aba`;
  - `digitando` em rajada é repassado no máximo 1 vez a cada 2 s.
- **Sessão:** sessão apagada → `encerrado sessao_expirada` no próximo ciclo (intervalo injetado); `enviar` toca a sessão no máximo 1 vez por minuto (store espião); aba sem atividade não toca.
- **Presença e digitando:** só a contraparte recebe; um terceiro usuário não recebe nada.
- **Backpressure (P1):** um cliente que para de ler, com muitos pushes, é derrubado sem a memória crescer sem limite. Se a API interna não permitir, registrar e adotar a alternativa.
- **Shutdown:** `io.close()` com clientes conectados termina, e o processo finaliza `pool.end()`.
- **Timeout:** socket ocioso além do `requestTimeout` configurado (reduzido no teste) continua conectado.
- **Carga leve** (R8): 20 clientes enviando simultaneamente por 10 s sem erro `interno` e sem esgotar o pool.

### 8.4 HTTP do chat
- Listagem e histórico de não participante dão 404; admin dá 403; sem sessão dá 401.
- Anexos:
  - pedido com mime proibido (SVG, zip) dá 400;
  - mais de 10 MB dá 413;
  - PUT com bytes de outro tipo dá 415;
  - imagem regravada sem EXIF/GPS;
  - PDF baixado com `Content-Disposition: attachment` e `filename*`;
  - anexo `pronto` de outro usuário dá 404;
  - pendente vencido é limpo no próximo pedido;
  - 21º pedido na hora dá 429.

### 8.5 Frontend (`node:test`)
- **`tunel-chat.mjs`**, com handshake cru contra um backend HTTPS falso:
  - 101 repassado com os cabeçalhos filtrados;
  - `Sec-WebSocket-Extensions` e cookies extras não chegam ao backend;
  - `X-Proxy-Secret` do navegador é descartado e o do servidor é adicionado;
  - Origin errada dá 403;
  - sem cookie dá 401;
  - query diferente dá 400;
  - 403 do backend é repassado;
  - bytes fluem nos dois sentidos;
  - fechar um lado fecha o outro;
  - `destruirTuneis()` fecha tudo.
- **`rotas-api.mjs`:** rotas do chat (UUID, query permitida, limites); prospecção inalterada.

## 9. Critérios de aceitação

1. `npm run typecheck`, `npm test` e `npm run build` passam no backend e no frontend. O build Docker do backend (que roda os testes) passa em `node:22-alpine`.
2. `npm ls ws` no backend mostra uma versão ≥ 8.23.0.
3. Com o Compose no ar:
   - `admin-cli abrir-conversa` cria a conversa e, repetido, informa "já existia" com o mesmo id;
   - e-mail inexistente, papel errado ou conta inativa geram erro com código de saída ≠ 0.
4. Dois clientes `socket.io-client` com sessões reais (contratante e artista), conectados por `wss://localhost:3000` com `path: '/api/chat/socket.io'`, `addTrailingSlash: false` e `transports: ['websocket']`, trocam mensagens com ack, recebem `mensagem`, `leitura`, `digitando` e `presenca`. O histórico via `/api/chat/...` devolve as mensagens em ordem de `seq`.
5. Uma conexão de `Origin` diferente de `PUBLIC_ORIGIN` é recusada no porteiro e, diretamente na porta 4040, no backend.
6. Depois de `POST /api/auth/sair` (ou do `admin-cli desativar`), a conexão daquele usuário recebe `encerrado sessao_expirada` em até 60 s.
7. Reenviar `enviar` com o mesmo `clienteId` não cria uma 2ª mensagem.
8. Uma foto enviada como anexo é baixada sem metadados EXIF/GPS. Um PDF é baixado como `attachment`. Um não participante recebe 404 nos dois.
9. `docker compose stop backend` termina sem esperar o `stop_grace_period`, e os clientes recebem a desconexão. O mesmo vale para o `frontend` com túneis abertos.
10. Os logs não contêm texto de mensagem, nome de arquivo nem token, conferido pelos testes de log e por revisão.
11. Todos os testes de §8.2 e §8.3 marcados como de concorrência passam com banco real.
12. Requisito do frontend (§5.9) registrado na nota do projeto, para quem fizer a interface.

## 10. Pendências
- **P1 — Backpressure resolvida.** A alternativa B foi confirmada em Node 22.22.1. O `engine.io@6.6.13` declara a fila de escrita como privada. Eventos efêmeros usam `volatile`, e o cliente recupera o histórico pelo cursor de sequência. A evidência está no [[PrimeShow - Chat - Plan]].
- **P2 — Gatilho futuro.** O momento de abrir a conversa (pós-pagamento ou pós-show) e o encerramento ou só-leitura após o show, cancelamento ou estorno ficam para a Spec da contratação. O chat expõe só `garantirConversa`.
- **P3 — Jurídico do aviso.** Termos de Uso e Política de Privacidade precisam cobrir a afirmação "moderado ao vivo" e o acesso às conversas (R1) antes da abertura para usuários reais.
- **P4 — Retenção.** Prazo de guarda de mensagens e anexos a definir com o jurídico (D8).
- **P5 — Notas do vault.** [[PrimeShow - Arquitetura]] e [[PrimeShow - Funcionalidades e Regras de Negócio]] foram atualizadas com autorização do Pedro. O aviso fixo da futura interface está registrado na nota de funcionalidades.
- **P6 — Escala.** Migração para `@socket.io/postgres-adapter` quando houver uma 2ª instância (ADR-3).

## 11. Suposições e fora do escopo

**Suposições**
- Escala inicial de centenas de conexões simultâneas.
- Uma instância do backend e uma do frontend.
- A contraparte é identificada só pelo **nome exibido** (vulgo ou nome) e pelo papel. Sem e-mail. Sem foto do contratante: a regra atual é "só o dono vê".
- O admin não participa do chat e não lê as conversas pela aplicação.
- O frontend futuro usa `socket.io-client` 4.8.x com `transports: ['websocket']`, `path: '/api/chat/socket.io'`, `addTrailingSlash: false` e `auth: { versao: 1 }`; renderiza mensagens só como texto; implementa o contrato de resync (§5.3) e o aviso fixo (§5.9).

**Fora do escopo / recomendações separadas**
- Interface do chat.
- Integração com a contratação.
- Notificações, moderação, denúncia e bloqueio.
- Antivírus.
- Retenção automática.
- Multi-instância.
- Deploy na AWS.
- Migrations versionadas para os módulos antigos (limitação já conhecida, não tratada aqui).
