---
projeto: "[[PrimeShow]]"
atualizado: 2026-12-03
---

# Arquitetura

A referência de 11/11/2026 é o commit `abfd47c` com o trabalho de prospecção daquela data. Agenda e chat foram atualizados em 03/12/2026 com base no código do projeto.

## Stack

| Camada | Tecnologia |
|---|---|
| Backend (API) | Node.js ≥ 22.9, TypeScript 7 (ESM), servidor `node:https` próprio, **sem framework web** (roteador mínimo em `src/roteador.ts`). |
| Tempo real | Socket.IO 4.8 no servidor HTTPS do backend, somente WebSocket. Adapter em memória e uma instância de backend. |
| Worker | O mesmo pacote do backend, processo separado (`src/worker.ts`), sem porta HTTP. |
| Validação | Zod 4 (`strictObject` em todas as entradas). |
| Banco | PostgreSQL 17 (imagem própria em `infra/postgres`) com TLS `verify-full`, driver `pg`. **Sem ORM**: SQL escrito à mão. |
| Senhas | `@node-rs/argon2` (Argon2id + pepper). |
| Mídia | `sharp` (reprocessa fotos, remove EXIF), `exifr` (GPS antes da limpeza), `ffmpeg/ffprobe` (corte de vídeo). |
| IA | SDK `openai` (Responses API) com o modelo `gpt-6-luna` e a ferramenta `web_search`. |
| Prospecção | `cheerio` (leitura de HTML das fontes), `ipaddr.js` (bloqueio de SSRF), `exceljs` (planilha). |
| Frontend | Next.js 16, React 19, TypeScript, servidor HTTPS próprio (`server.mjs`) que funciona como **porteiro e proxy** da API. |
| UI | CSS próprio (`landing.css`, `globals.css`, `artist-profile.css`, `prospeccao.css`) + Tailwind 4 sem Preflight + componentes compatíveis com shadcn (`components/ui`), `motion`, `lucide-react`. |
| Testes | Backend: `node:test` (fakes de store, Argon2 real com parâmetros baixos, ffmpeg real quando presente, PostgreSQL de teste opcional). Frontend: `node:test` para as rotas e Playwright (Microsoft Edge headless) para E2E. |
| Infra | Docker Compose (`frontend`, `backend`, `worker`, `postgres`) com secrets, `read_only`, `cap_drop: ALL` e rede privada. CA de desenvolvimento própria (`infra/setup.mjs`). |

Não há Redis, fila externa, serviço de e-mail nem armazenamento em nuvem. O chat armazena anexos localmente em `MIDIA_DIR/chat`.

## Estrutura do repositório

```
PrimeShow\                  (pasta externa; também contém PesquisePlaca\, outro projeto sem relação)
└── PrimeSHOW\              (repositório git)
    ├── backend\
    │   ├── src\
    │   │   ├── server.ts         monta stores, serviços, rotas e o servidor HTTPS
    │   │   ├── worker.ts         processo do worker de prospecção
    │   │   ├── admin-cli.ts      criar-admin / trocar-senha / desativar / abrir-conversa
    │   │   ├── roteador.ts, http.ts, config.ts, database.ts, transacao.ts
    │   │   ├── research.ts, contracts.ts, rota-pesquisa.ts   pesquisa síncrona original (/leads/relatorio)
    │   │   ├── auth\             senhas, tokens, limites, store, serviço, rotas
    │   │   ├── perfil\           nome/vulgo/bio/links, CPF/CNPJ cifrado, foto
    │   │   ├── portfolio\        mídias, corte de vídeo, slug, catálogo, cidade por GPS
    │   │   ├── agenda\           disponibilidade de artistas e ocupação de horários
    │   │   ├── chat\             conversas, mensagens, anexos e Socket.IO
    │   │   └── prospeccao\       fila, worker, planejador, qualificação, evidências, Excel, Rede das Artes
    │   ├── data\municipios.json.gz   malha simplificada dos municípios do IBGE
    │   └── test\
    ├── frontend\
    │   ├── server.mjs            porteiro HTTPS + proxy para o backend
    │   ├── tunel-chat.mjs        encaminha o upgrade WebSocket autorizado para o backend
    │   ├── rotas-api.mjs         tabela de rotas permitidas, páginas públicas e áreas restritas
    │   ├── app\                  /, /entrar, /registrar, /painel, /perfil, /portfolio, /artistas/[slug], /admin
    │   ├── components\, lib\, tests\ (Playwright), test\ (node:test)
    ├── infra\                setup.mjs (certificados e segredos), start.ps1, postgres\
    ├── docs\superpowers\     specs, plans, research
    ├── midia\                arquivos enviados (fora do Git)
    ├── .docker\              certificados, segredos e notas de agentes (fora do Git)
    └── compose.yaml
```

Os módulos de backend seguem o mesmo padrão: `tipos.ts` (interfaces), `store.ts` (SQL), `servico.ts` (regras, com dependências injetadas), `rotas.ts` (HTTP + Zod). Os testes usam stores falsos com o mesmo contrato do SQL.

## Processos e fluxo de requisição

```
Navegador ──HTTPS:3000──▶ frontend/server.mjs (porteiro: nega por padrão)
    ├─ páginas públicas: /, /entrar, /registrar, /artistas/<slug>, assets fixos
    ├─ páginas restritas: consulta GET backend /auth/sessao com o cookie
    │     sem sessão → 302 /entrar?voltar=… ; papel errado → 404 (não revela a área)
    ├─ /api/* (somente as rotas listadas em rotas-api.mjs) → proxy ──HTTPS:4040──▶ backend
    └─ WSS /api/chat/socket.io → túnel no porteiro ──TLS──▶ /chat/socket.io no backend
backend ──TLS verify-full──▶ PostgreSQL (5432 no Docker; 5175 no host)
worker  ──▶ PostgreSQL (fila) ; ──▶ OpenAI ; ──▶ fontes públicas (HTTP limitado)
```

- Portas publicadas só em `127.0.0.1`: frontend **3000**, backend **4040**, Postgres **5175**.
- O backend também valida a sessão e o papel em cada rota (defesa em profundidade). O frontend nunca recebe as credenciais da OpenAI nem as do banco.
- O worker não tem porta. A API detecta se ele está ativo pelo heartbeat na tabela `ps_workers` (janela de 45 s).

## Banco de dados (schema `primeshow`)

O schema é criado e evoluído no `initialize()` de cada store, a cada inicialização, com `CREATE ... IF NOT EXISTS` e `ALTER ... ADD COLUMN IF NOT EXISTS`. Isso é idempotente, mas **não há migrations versionadas** nesses módulos. A exceção é a prospecção, que usa a tabela `ps_migracoes` com advisory lock.

| Tabela | Conteúdo |
|---|---|
| `usuarios` | id, nome, e-mail (único, minúsculo), `senha_hash`, `papel` (`artista`, `contratante` ou `admin`), ativo, `falhas_login`, `bloqueado_ate`. |
| `sessoes` | `token_hash` (SHA-256 do token), usuário, criada/expira/último uso, IP, user agent. |
| `perfis` | 1:1 com o usuário: `vulgo`, `bio`, `instagram`, `spotify`, `youtube`, `documento_tipo`/`documento_cifrado` (CPF/CNPJ em AES-256-GCM), foto (`foto_id` público, `foto_chave` no disco, mime, tamanho). |
| `portfolios` | 1:1 com o artista: `exposto`, `slug` atual (único), `slug_base`. |
| `slugs` | Todos os slugs que cada artista já teve. Ficam reservados para sempre e redirecionam para o atual. |
| `midias` | Posts do portfólio: tipo (imagem/vídeo), mime, tamanho, `chave` (UUID no disco), `status` (pendente/publicada), trecho do corte e cidade (código IBGE, nome e UF; sem coordenadas). |
| `relatorios` | JSON das pesquisas síncronas antigas (`/leads/relatorio`). |
| `ps_pesquisas` | Pesquisas de prospecção: dono (admin), `chave_solicitacao` (idempotência), quantidade 1–1000, região/UF, estado, motivo, contadores, `fonte_rede`, `sem_ganho`. Índice único: **uma pesquisa aberta por dono**. |
| `ps_tarefas` | Fila: tipo (`web` ou `rede`), payload (UF, categoria, rodada / entidade, página), prioridade, estado, `token` + `posse_ate` (lease), tentativas, `disponivel_em`. |
| `ps_candidatos` | Todo candidato avaliado, com o motivo do descarte. |
| `ps_leads` | Leads aceitos (JSON do lead), únicos por `(pesquisa, chave)`. |
| `ps_aliases` | Identidades alternativas de um lead (deduplicação entre fontes). |
| `ps_chamadas` | Registro das chamadas pagas à OpenAI: `iniciada`, `recebida`, `rejeitada` ou `incerta`, com a resposta, os tokens e as buscas. |
| `ps_workers` | Heartbeat dos workers. |
| `ps_migracoes` | Versão do schema da prospecção. |
| `agenda_bloqueios`, `agenda_ocupacoes` | Bloqueios do artista e ocupações dos horários por reservas e shows. |
| `chat_conversas` | Conversa única por par contratante e artista, última sequência e ponteiros de entrega e leitura dos dois lados. |
| `chat_mensagens` | Histórico com sequência por conversa e idempotência pela chave do cliente por autor e conversa. |
| `chat_anexos` | Metadados, UUID do arquivo em `MIDIA_DIR/chat` e estado do envio. |

Entidades de negócio que **não existem** no banco: proposta, gênero musical, produtora, disparo/campanha e base global de contratantes (os leads pertencem a cada pesquisa).

## Autenticação

- Implementação **própria**, sem biblioteca nem serviço de identidade.
- Senha com **Argon2id** (m = 64 MiB, t = 3, p = 1) + **pepper** de 32 bytes (`password_pepper`), com no máximo 4 hashes simultâneos. Cadastro público: senha de 12 a 128 caracteres. Admin (via CLI): de 10 a 128.
- Sessão: token aleatório de 32 bytes, guardado só como SHA-256 no banco. Cookie `__Host-primeshow_sessao` (HttpOnly, Secure, SameSite=Strict). Expira em **8 h absolutas** ou **1 h ociosa** (o último uso é gravado a cada 5 min). Várias sessões por usuário. O login sempre gera um token novo e apaga a sessão anterior apresentada (anti-fixation).
- Login com erro genérico. Para e-mail inexistente, roda um Argon2 sobre um hash fictício, para igualar o tempo de resposta.
- Bloqueios: 5 falhas seguidas bloqueiam a conta por **15 min**. Por IP (IPv6 agrupado por /64): 10 logins errados a cada 15 min e 10 cadastros por hora. Há também um teto de 3 logins simultâneos por chave. Os limitadores ficam em memória (zeram ao reiniciar).
- O cadastro revela se o e-mail já existe (409). Isso foi aceito conscientemente porque não há envio de e-mail; o limite por IP atenua o risco.
- O IP real do cliente vem do frontend: `X-Forwarded-For` só é confiado com `X-Proxy-Secret` correto, e `TRUSTED_PROXY_HOPS` define quantos proxies confiáveis existem.
- Fora de escopo até agora: 2FA, recuperação de senha, confirmação de e-mail, troca de e-mail ou senha pela web e tela de gestão de usuários.

## Autorização e papéis

| Papel | Como nasce | Acessa |
|---|---|---|
| `artista` | `/registrar` | `/painel`, `/perfil`, `/portfolio` |
| `contratante` | `/registrar` | `/painel`, `/perfil` |
| `admin` | **somente pelo terminal** (`admin-cli`). O cadastro público rejeita esse papel. | `/painel`, `/admin` (prospecção). Não tem perfil (403). |

- Frontend: `AREAS_RESTRITAS` em `rotas-api.mjs`. Papel errado recebe **404**, para não revelar que a área existe.
- Backend: `exigirSessao(auth, req, res, papel | papeis[])`. Sem sessão a resposta é 401 e, com papel errado, 403.
- Prospecção: além de ser admin, só o **admin dono** da pesquisa vê a pesquisa, os resultados e o Excel.
- Visibilidade pública: a mídia, a foto e a página do artista só aparecem se o portfólio estiver **exposto**, o dono estiver **ativo** e o papel for **artista**. Caso contrário, 404.

## Segurança (resumo)

- TLS em todos os trechos: navegador → frontend, frontend → backend e backend/worker → Postgres (`verify-full`).
- CSRF: SameSite=Strict + `Origin` igual a `PUBLIC_ORIGIN` em todo método que não seja GET + `Content-Type: application/json` obrigatório.
- Redirecionamento `?voltar=`: só aceita caminhos relativos seguros.
- Uploads: o tipo é conferido pelos **bytes** (magic numbers) e não pelo nome. SVG é proibido. O nome no disco é um UUID. Fotos são regravadas sem metadados e vídeos são recodificados sem metadados. A leitura de mídia usa `nosniff`, `CSP: default-src 'none'; sandbox` e `Cache-Control: private, no-store`.
- CPF/CNPJ: validado pelos dígitos verificadores (inclui o CNPJ alfanumérico), cifrado com AES-256-GCM tendo o id do usuário como AAD, e exibido só mascarado ao próprio dono.
- ffmpeg: demuxer forçado, `-protocol_whitelist file`, 2 min por chamada, um vídeo por vez por processo e até 4 na fila global.
- Prospecção: as fontes externas são lidas com proteção contra **SSRF** (somente HTTP/HTTPS público, DNS resolvido e fixado, cada redirect validado, IPs privados bloqueados, 2 MB, 15 s, sem cookies). O conteúdo das páginas é tratado como dado não confiável no prompt. O Excel nunca gera fórmulas a partir de conteúdo externo.
- Containers `read_only`, `cap_drop: ALL`, `no-new-privileges`. O usuário do banco da aplicação (`primeshow_app`) não tem privilégios de administrador.

Detalhes de segredos e operação estão em [[PrimeShow - Integrações e Infraestrutura]].
