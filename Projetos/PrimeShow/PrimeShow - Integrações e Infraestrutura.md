---
projeto: "[[PrimeShow]]"
atualizado: 2026-11-11
---

# Integrações e infraestrutura

## Serviços externos

| Serviço | Uso | Situação |
|---|---|---|
| **OpenAI** (Responses API, `gpt-6-luna`, `web_search`) | Pesquisa de contratantes (backend e worker) | Ativo, pago por uso. A chave fica só no backend e no worker. |
| **Rede das Artes** (Funarte / Mapas Culturais) | Fonte cultural de espaços e agentes | Implementada e **desabilitada**: HTTP 403 em 11/11/2026, homologação pendente. Ver [[PrimeShow - Prospecção e IA#Fontes de leads]]. |
| **Sites públicos** (prefeituras, casas etc.) | Verificação do e-mail na página de origem | Leitura HTTP limitada, com proteção contra SSRF e User-Agent `PrimeShow/1.0 (public contact research)`. |
| **IBGE (malhas municipais)** | Cidade das fotos a partir do GPS | **Cópia local** em `backend/data/municipios.json.gz`. Não faz consulta por foto. Atualização: `node backend/scripts/atualizar-municipios.mjs`. |
| **YouTube** | Vídeo de fundo da landing (`K20xSGDrJkM`) | Fonte temporária, sem som, em loop. |
| **ffmpeg / ffprobe** | Corte e recodificação dos vídeos do portfólio | Vem na imagem Docker do backend. Fora do Docker, instalar com `winget install ffmpeg`. |

**Não existem integrações** de pagamento (split), e-mail transacional ou marketing, WhatsApp, armazenamento em nuvem (S3/R2 é o destino previsto para a mídia), analytics, CRM nem login social.

## Ambiente

Hoje **só existe o ambiente local** (Windows + Docker Desktop, motor Docker VMM ou WSL 2). Não há deploy de produção, domínio ou CI no repositório.

O README cita a **Vercel** como possibilidade (configurar `PROXY_SECRET` dos dois lados) e S3/R2 como destino futuro da mídia. Os dois ainda são hipóteses.

### Subir tudo (Docker)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File infra/start.ps1
```

O script encontra Node e Docker, gera certificados e segredos (`infra/setup.mjs`), confia na CA local **só para o usuário atual**, valida o Compose e sobe os serviços aguardando os health checks. Pode ser executado de novo: preserva certificados, segredos e dados.

### Desenvolvimento por npm

```powershell
node infra/setup.mjs --trust
docker compose up -d --wait postgres     # ou com -f .docker/compose.nosecrets.yaml (override local)
# Terminal 1: cd backend;  npm install; npm run dev          (https://localhost:4040)
# Terminal 2: cd frontend; npm install; npm run dev          (https://localhost:3000)
# Terminal 3: cd backend;  npm run dev:worker                 (prospecção; sem porta)
```

- Não rode o worker do Docker e o do npm ao mesmo tempo. Para trabalhar só com npm, use `docker compose stop frontend backend worker`.
- A API local do ngrok também usa a porta 4040 e entra em conflito.

### Serviços do Compose

| Serviço | Porta (host) | Observações |
|---|---|---|
| `frontend` | 127.0.0.1:3000 | Next.js + `server.mjs`. Recebe só `proxy_secret` e a chave TLS. |
| `backend` | 127.0.0.1:4040 | `read_only`, `tmpfs /tmp`, volume `./midia:/app/midia`. Executa testes e typecheck no build. |
| `worker` | — | Mesma imagem do backend, `node dist/worker.js`. Health check pelo heartbeat. |
| `postgres` | 127.0.0.1:5175 | PostgreSQL 17 com TLS e volume `primeshow_postgres_data`. |

Todos os containers usam `cap_drop: ALL`, `no-new-privileges` e uma rede privada. Só o backend e o worker têm saída para a internet (OpenAI e fontes).

## Segredos e arquivos críticos

Ficam em `.docker/` (fora do Git), são gerados por `infra/setup.mjs` e montados como Docker secrets. **Nenhum valor é registrado aqui.**

| Arquivo | Uso | Cuidado |
|---|---|---|
| `.docker/secrets/password_pepper` | Pepper do Argon2 | **Nunca trocar nem apagar** depois de criar contas: todas as senhas deixariam de conferir. |
| `.docker/secrets/documento_chave` | AES-256 dos CPF/CNPJ | **Nunca trocar nem perder.** Fazer backup junto com o banco. |
| `.docker/secrets/proxy_secret` | Confiança do backend no `X-Forwarded-For` vindo do frontend | Para rotacionar, trocar nos dois lados e reiniciar. |
| `.docker/secrets/openai_api_key` | Chave da OpenAI | Só a chave, sem aspas. Se o editor substituir o arquivo, recriar o backend. |
| `.docker/secrets/app_password`, `postgres_password` | Usuários do banco | Alterar depois da primeira inicialização **não** rotaciona a senha no banco. |
| `.docker/certs/*` | CA local e certificados dos serviços | A chave da CA fica só no host. Os certificados valem 1 ano. |

Outros cuidados:

- `docker compose down -v` **apaga o volume do banco**. Para uma parada normal, use `docker compose down`.
- `midia/` guarda as fotos e os vídeos. Apagar a pasta não apaga os posts do banco, que passam a responder 404.
- Em host Linux, crie `midia/` antes de subir os containers (o processo usa UID 1000).

## Operação

```sh
docker compose ps
docker compose logs --tail 50 frontend backend worker postgres
docker compose exec backend node dist/admin-cli.js criar-admin <email> "<Nome>"   # pede a senha sem eco
```

Testes:

- **Backend:** `npm run typecheck`, `npm test` e `npm run build`. Os testes em PostgreSQL exigem um banco **de teste** configurado (`primeshow_prospeccao_test`) e não devem ser rodados contra o banco de uso.
- **Frontend:** `npm run typecheck`, `npm test` e `npm run test:e2e`. O E2E usa Edge e intercepta todas as chamadas de pesquisa. O preparo automático de admin só roda com `E2E_PREPARAR_ADMIN=1` em ambiente de teste.
- Nenhum teste nem build faz chamada paga à OpenAI.
