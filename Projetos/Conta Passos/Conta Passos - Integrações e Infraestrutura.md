---
projeto: "[[Conta Passos]]"
atualizado: 2026-11-11
---

# Integrações e infraestrutura

Nenhum segredo está registrado aqui. Os nomes de variáveis vêm de `BackEnd/src/config/env.ts`.

## Integrações externas

| Serviço | Uso | Onde no código |
|---|---|---|
| **Mercado Pago** | Gateway principal: Pix (Payments API), cartão (Payments ou Orders API), tokenização, parcelamento, reembolsos, webhooks com HMAC | `services/gateway/mercadopago.gateway.ts`, `services/mercadopago-*`, `modules/webhooks` |
| **Asaas** | Gateway alternativo (`PAYMENT_GATEWAY=asaas`), com subconta e webhook. Uso em produção não verificado | `services/gateway/asaas.gateway.ts` |
| **Gateway mock** | Simulação para testes e carga | `services/gateway/mock.gateway.ts`, `test-support/mercadopago-mock` |
| **Cloudflare R2** | Bucket público para imagens de eventos; bucket privado para presskit | `config/r2.ts`, `modules/uploads`, `modules/presskit` |
| **Resend** | E-mails transacionais (fila + worker), remetente `no-reply@contapassos.com.br` | `services/email.service.ts`, `workers/email.worker.ts` |
| **Google OAuth** | Login e vínculo de conta Google | `modules/auth/google.routes.ts`, `oauth-flow.service.ts` |
| **Meta (Pixel + Conversions API)** | Rastreamento de conversões por evento, credenciais criptografadas por integração | `services/meta-*`, `workers/meta-events.worker.ts` |
| **WhatsApp** | Evolution API (padrão) ou WAHA com engine WEBJS; worker dedicado e supervisor de sessão | `modules/whatsapp`, `services/gateway/evolution.client.ts`, `docker-compose.whatsapp.yml` |
| **ViaCEP** | Preenchimento de endereço no frontend | liberado na CSP |
| **API Brasil** | Variável `APIBRASIL_BEARER_TOKEN` declarada, mas sem uso no código (busca externa por CPF desativada) | `config/env.ts` |

## Infraestrutura de produção

Informações vindas de `docs/operations/` (out/2026), não do código:

- **Frontend:** Vercel, projeto `conta-passos`, domínio `contapassos.com.br`. O `.vercelignore` publica só o frontend.
- **Backend:** Railway, serviço "Conta Passos Backend" (duas instâncias na última verificação documentada).
- **Workers:** Railway, serviço "Conta Passos Workers" (uma instância).
- **Banco:** PostgreSQL no Neon (citado nos ADRs 009 e na doc de pagamentos v2). Há suporte a réplica de leitura.
- **Redis:** três URLs separadas (cache, BullMQ e rate limit). Provedor em produção não identificado.
- **Armazenamento:** Cloudflare R2.

## Ambientes

- **Produção:** dados e cobranças reais.
- **Desenvolvimento local** (`docs/operations/local-development.md`): frontend em `localhost:3002`, API em `localhost:4000`. PostgreSQL e Redis em Docker (`npm run local:up`). Banco e filas são locais, mas as APIs externas (Mercado Pago, Resend, R2, Google) usam credenciais reais: **pagamentos e reembolsos locais são reais**. Webhooks chegam por túnel ngrok com relay que só aceita a rota do Mercado Pago.
- **Testes:** perfis Docker `test` e `load` com Postgres e Redis efêmeros, mock do Mercado Pago e k6.

## Comandos úteis (BackEnd)

- `npm run local:up` / `npm run local:down`: sobe ou para Postgres e Redis locais
- `npm run dev`: API local com workers
- `npm run build` / `npm start` / `npm run start:worker` / `npm run start:worker:whatsapp`
- `npm test` e `npm run test:integration`
- `npm run db:deploy:production`: aplica migrations em produção (tem guarda própria; usar com cuidado)

## Observabilidade e operação

- Logs no banco: erros, requisições lentas, webhooks, workers, eventos de segurança, incidentes.
- Painel `/dev` no frontend e Bull Board para filas.
- Motor de alertas (`alert.service.ts`).
- Scripts de reconciliação e reparo em `BackEnd/scripts` e `BackEnd/src/scripts` (alguns afetam dados de produção; ler antes de rodar).
