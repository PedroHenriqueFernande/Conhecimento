---
tipo: projeto
cliente: Thaís
status: em produção
repositorio: C:\Users\pedro\Documents\GitHub\ContaPassos
atualizado: 2026-11-11
---

# Conta Passos

Plataforma de inscrições para corridas de rua no Brasil. Conecta atletas e organizadores: descoberta de eventos, inscrição, pagamento (Pix e cartão), cortesias, retirada de kit no local (PDV), comunicação (e-mail, notificações, WhatsApp) e gestão financeira do evento.

Site: https://contapassos.com.br (frontend) e `api.contapassos.com.br` (API, citado na CSP do frontend).

## Contexto profissional

- **Cliente:** Thaís, responsável pelo Conta Passos.
- **E-mail de contato da Thaís:** contapassos@gmail.com
- **Meu papel:** desenvolvi todo o site e sou o responsável pelo desenvolvimento e pela manutenção técnica da plataforma.

## Repositório

- Caminho local: `C:\Users\pedro\Documents\GitHub\ContaPassos`
- Branch principal: `main`
- Monorepo com `BackEnd/` (API e workers), `frontEnd/` (site), `workers/notifications/` (worker Python), `database/`, `docs/` e `.planning/` (fluxo GSD).
- Estado analisado: commit `5817b29` de 09/11/2026 (cerca de 840 commits desde 30/01/2026).

## Documentação

- [[Conta Passos - Arquitetura]]: stack, organização do código, processos, banco de dados, autenticação e autorização.
- [[Conta Passos - Funcionalidades e Regras de Negócio]]: o que a plataforma faz e as regras implementadas.
- [[Conta Passos - Integrações e Infraestrutura]]: serviços externos, deploy, ambientes e operação.
- [[Conta Passos - Decisões Técnicas]]: resumo dos ADRs e decisões relevantes.

## Operação por agentes (OpenBot)

- [[Teo]]: atende os tickets de suporte (`/admin/suporte`) de hora em hora, das 7h às 19h.
- [[Sebastian]]: QA. Audita os relatos de bug (mal uso × bug) e propõe a correção pela raiz.
- [[Nilo]]: secretário geral. Leva a Pedro, pelo WhatsApp, os casos que exigem decisão.
- Equipe, regras e protocolo: [[Funcionários OpenBot]].

## Fontes dentro do repositório

- `docs/architecture/`: ADRs 001 a 016 e documentos de design (pagamentos v2, parcelamento, presskit, WhatsApp).
- `docs/operations/`: runbooks (desenvolvimento local, rotação de credenciais, presskit, WhatsApp/WAHA).
- `docs/security-audit-2026-07-31.md` e `docs/auditorias/`.
- `.planning/STATE.md`: diário detalhado de atividades, suportes e incidentes.
- `.planning/codebase/*.md`: mapeamento de maio/2026, **desatualizado** em vários pontos.

## Divergências encontradas

- `.planning/PROJECT.md` cita Next.js 14 e Pagar.me. O código atual usa **Next.js 16.1.6 / React 19 / Tailwind 4** e **Mercado Pago** (com Asaas e mock como alternativas de gateway).
- A memória do projeto cita `frontEnd/src/middleware.ts`. Esse arquivo não existe mais: o guard está em `frontEnd/src/proxy.ts`.
- Havia uma nota antiga `Projetos/Conta Passos.md` só com o caminho do repositório. Com esta pasta, existem duas notas com o mesmo nome; a antiga pode ser removida.

## A confirmar (não verificável pelo repositório)

- Valores atuais das flags em produção (Railway): `CARD_INSTALLMENTS_ENABLED`, `ASYNC_CARD_ENABLED`, `MERCADOPAGO_ORDERS_ENABLED` e rollout, `WHATSAPP_PROVIDER`, `WHATSAPP_WORKER_ENABLED`, `META_INTEGRATION_ENABLED`, `DISABLE_WORKERS`.
- Se o WhatsApp em produção já usa WAHA ou ainda Evolution (o ADR diz "piloto real pendente").
- Se o worker Python `workers/notifications` roda em produção ou se só o worker Node atende a fila `notificacoes`.
- Provedor do PostgreSQL e do Redis de produção (docs citam Neon para o banco; Redis não identificado).
- Contrato, modelo comercial e repasse financeiro entre Thaís, organizadores e a plataforma.
- Dono das contas de serviços (Mercado Pago, Vercel, Railway, Cloudflare, Resend, Google Cloud, Meta).
