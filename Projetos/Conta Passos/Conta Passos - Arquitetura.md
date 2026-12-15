---
projeto: "[[Conta Passos]]"
atualizado: 2026-11-11
---

# Arquitetura do Conta Passos

Monólito modular em TypeScript no backend, frontend Next.js separado, filas BullMQ em Redis e PostgreSQL como fonte de verdade.

## Stack

**Backend (`BackEnd/`)**
- Node.js + TypeScript (ESM), **Fastify 5**
- **Prisma 5** com PostgreSQL 16, extensão de réplica de leitura (`@prisma/extension-read-replicas`, `DATABASE_REPLICA_URL`)
- **BullMQ 5** + ioredis (Redis separados para filas, cache e rate limit)
- Zod para validação, inclusive das variáveis de ambiente (`src/config/env.ts`)
- jsonwebtoken, bcryptjs, google-auth-library
- SDK `mercadopago`, `resend`, `@aws-sdk/client-s3` (Cloudflare R2), `sharp` para imagens
- Plugins: cookie, cors, helmet, rate-limit, compress, multipart; Bull Board para painel de filas
- Testes: Vitest (84 arquivos de teste em `src`), testes de integração com Docker, carga com k6

**Frontend (`frontEnd/`)**
- **Next.js 16.1.6** (App Router), **React 19.2**, **Tailwind CSS 4**
- react-hook-form + Zod, framer-motion, lucide-react, jsPDF (comprovantes), react-easy-crop
- SDK JS do Mercado Pago no checkout, Meta Pixel

**Worker Python (`workers/notifications/`)**
- Consome a fila BullMQ `notificacoes` e cria registros de notificação (uv, pytest, ruff, pyright). Uso em produção não confirmado; existe também um worker Node equivalente.

## Organização do backend

- `src/app.ts`: registro de plugins e rotas, todas sob `/api/...`
- `src/server.ts`: processo web; também inicia os workers, a menos que `DISABLE_WORKERS=true`
- `src/worker.ts`: processo dedicado de workers (inclui o worker de eventos Meta)
- `src/whatsapp-worker.ts`: processo separado para envio WhatsApp (uma réplica, por decisão de ADR)
- `src/modules/`: rotas por domínio
- `src/services/`: regras de negócio (pagamentos, reservas, estoque, cortesia, troca de kit, e-mail, Meta, cache, segurança)
- `src/services/gateway/`: porta `gateway.port.ts` com adaptadores Mercado Pago, Asaas e mock
- `src/queues/` e `src/workers/`: filas e consumidores
- `src/middlewares/`: auth, origem (CSRF), banimento de IP, presskit
- `scripts/`: scripts operacionais (reconciliação de estoque/lotes, migração WhatsApp, importação de cortesias legadas, ambiente local)

### Módulos (`src/modules`)

| Módulo | Responsabilidade |
|---|---|
| auth | cadastro, login (senha, CPF, magic link, Google), sessões, refresh, recuperação de senha e e-mail, identidade |
| usuarios | perfil do usuário |
| eventos | eventos, cache de listagem, rastreamento Meta, prestação de contas, stream de lotes |
| categorias, kits, itens-evento | modalidades/distâncias, kits, lotes e itens com tamanho (camiseta etc.) |
| inscricoes | inscrição, inscrição de convidado, troca de kit (meia → inteira), cortesia |
| pedidos | carrinho/pedido, cortesia no checkout, opções de parcelamento |
| pagamentos | Pix, cartão, tokenização, configuração pública, relatórios de faturamento e taxas |
| webhooks | Mercado Pago e Asaas (assinatura HMAC), WhatsApp |
| cupons | cupons percentuais, fixos, cortesia e códigos aleatórios de uso único |
| meia-entrada | envio e análise de comprovantes de meia |
| colaboradores-pdv | colaboradores que inscrevem e entregam kits no local |
| admin | banimento de CPF, reembolsos, fornecedores, despesas, integração Meta |
| dev | painel técnico (filas, workers, erros, performance, segurança, acessos) |
| notificacoes, favoritos, suporte, bug-reports, legal | notificações in-app, eventos salvos, chamados, bugs, termos e aceites |
| presskit | área privada de arquivos de imprensa no R2 |
| whatsapp | mensagens, campanhas, consentimento, opt-out, piloto, supervisor de sessão |
| enriquecimento | busca de dados por CPF apenas no próprio banco (busca externa desativada, responde 410) |
| filas | fila de espera **desativada** (rotas respondem vazio ou 410) |
| health | healthcheck |

## Filas e workers

Filas BullMQ: `email`, `notificacoes`, `webhook`, `pix-geracao`, `card-processing`, `meta-events`, `whatsapp`, além de schedulers.

Workers: expiração de reservas, e-mail, webhook, notificações, geração de Pix, processamento assíncrono de cartão, eventos Meta, presskit, WhatsApp, motor de alertas.

## Frontend (`frontEnd/src`)

- `app/`: páginas públicas (home, `eventos/[slug]`, `eventos/[slug]/inscricao`, FAQ, termos, privacidade, cookies, contato), autenticação (login, cadastro, magic link, Google, recuperação de senha/e-mail, completar CPF), `atleta/` (inscrições, perfil, eventos salvos, suporte, PDV), `admin/` (eventos e subpáginas, inscrições, financeiro, faturamento, despesas, cupons, suporte, WhatsApp, integração Meta, recuperação de conta, colaboradores PDV, banimento de CPF) e `dev/` (painel técnico).
- `lib/api.ts`: `apiFetch` com cookies e refresh automático.
- `proxy.ts`: proxy do Next (substitui o antigo middleware). Protege `/dev` exigindo usuário DEV e repassa o IP do cliente para `/api`.
- `vercel.json`: cabeçalhos de segurança e CSP (libera Mercado Pago, Meta e ViaCEP).

## Banco de dados

PostgreSQL 16 via Prisma, 89 modelos e cerca de 94 migrations (última: `20261107000000_session_rotation_successor`). Agrupamentos principais:

- **Usuários e identidade:** Usuario, Sessao, AdminAccess, tokens (reset de senha, magic link, recuperação de e-mail), OAuthTransacao, ProvaConta, EmailChangeRequest, CadastroPendente
- **Catálogo:** Evento, Categoria, Kit, LoteKit, KitCategoria, ItemKit, ItemEvento, TamanhoItemEvento, TamanhoItem
- **Vendas:** Pedido, Inscricao, InscricaoTransferencia, InscricaoTrocaKit, Cupom, CupomCodigo, ComprovacaoMeia
- **Pagamentos:** Pagamento, PaymentQuote, PaymentAttempt, PaymentOperation, PaymentAllocation, PaymentProviderIdentity, PaymentStatusEvent, AsaasSubconta
- **Financeiro:** Fornecedor, Despesa
- **Operação e observabilidade:** EmailJob, NotificacaoJob, WebhookLog/Job, WorkerLog, ErrorLog, SlowRequestLog, Incident, SecurityEvent, IpBan, CpfBan, TrustedIp, LogAuditoria
- **WhatsApp:** templates, mensagens, campanhas, consentimentos, opt-out, piloto, estado do provedor
- **Outros:** Notificacao, EventoFavorito, SolicitacaoSuporte, BugReport, DocumentoLegal, Presskit*, MetaIntegration

Status importantes:
- Inscrição: RESERVADA, PENDENTE_PAGAMENTO, AGUARDANDO_CONFIRMACAO, CONFIRMADA, EXPIRADA, CANCELADA, RESERVA_EXPIRADA, REEMBOLSADA
- Pedido: RASCUNHO, AGUARDANDO_PAGAMENTO, CONFIRMADO, EXPIRADO, CANCELADO
- Pagamento: PENDENTE, PROCESSANDO, APROVADO, RECUSADO, CANCELADO, REEMBOLSADO, ESTORNADO, EXPIRADO
- Método: PIX, CARTAO_CREDITO, CARTAO_DEBITO, BOLETO

Schema em produção é aplicado com `prisma migrate deploy` (scripts com guarda que impede rodar no banco errado).

## Autenticação

- Cookies HttpOnly: `cp_access` (JWT, 15 min) e `cp_refresh` (1 dia, ou 30 dias com "manter conectado").
- Refresh com rotação e detecção de reuso persistida em `Sessao` (com sucessor de rotação para evitar falso positivo).
- CSRF por allowlist exata de `Origin` (`origin.middleware.ts`).
- Métodos de login: e-mail e senha, CPF e senha, magic link por e-mail, Google OAuth (PKCE, nonce, state de uso único, identidade pendente antes de criar conta).
- Recuperação de senha por token opaco (hash SHA-256, uso único). Recuperação de e-mail exige prova da conta.
- IP real do cliente vindo do proxy da Vercel, validado com segredo compartilhado (`PROXY_CLIENT_IP_SECRET`).
- Rate limit distribuído em Redis, banimento de IP e de CPF.

## Autorização

- `TipoUsuario`: ATLETA, ADMIN, DEV.
- Painel admin: usuário ADMIN ou usuário com `AdminAccess` ATIVO (concedido pelo DEV).
- Middlewares: `authMiddleware`, `adminMiddleware`, `strictAdminCookieMiddleware`, `colaboradorPdvMiddleware`, `devMiddleware`, `optionalAuthMiddleware`.
- Colaborador PDV: vínculo por evento (ColaboradorPdv, ColaboradorPdvEvento).
- Presskit: concessão própria (`PresskitAccess`), independente do tipo de usuário.
