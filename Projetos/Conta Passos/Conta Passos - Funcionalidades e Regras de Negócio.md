---
projeto: "[[Conta Passos]]"
atualizado: 2026-11-11
---

# Funcionalidades e regras de negócio

Legenda: **Implementado** = presente no código atual. **Desativado** = código existe, mas a funcionalidade está desligada. **Planejado** = só em documentação.

## Atleta

- **Implementado:** listagem pública e página do evento (informações, kits, modalidades), cor personalizável por evento.
- **Implementado:** cadastro com verificação de e-mail, login por senha, CPF, magic link ou Google, completar CPF.
- **Implementado:** inscrição própria e de terceiros (beneficiários no mesmo pedido), inscrição de convidado.
- **Implementado:** pagamento por Pix e cartão de crédito; parcelamento em até 3x (depende de flag em produção).
- **Implementado:** área do atleta com inscrições, comprovante/ingresso em PDF com QR, perfil, eventos salvos, suporte.
- **Implementado:** troca de kit de meia para inteira com cobrança complementar.
- **Implementado:** envio de comprovante de meia-entrada para análise.
- **Implementado:** notificações in-app e por e-mail; WhatsApp com consentimento e opt-out.
- **Desativado:** fila de espera.
- **Desativado:** busca automática de dados por CPF em serviço externo.

## Organizador / admin

- Cadastro e edição de eventos em assistente por etapas (dados, datas, local, modalidades, itens, kits, cupons, mídia, visibilidade).
- Kits com lotes (virada por data, quantidade ou manual), itens com tamanhos e estoque.
- Cupons: percentual, valor fixo, cortesia; modos público, usuários selecionados e códigos aleatórios de uso único (geração em lote e CSV).
- Cortesias: manual, PDV e por cupom; cortesia no próprio checkout.
- Lista de inscritos, controle de vagas, exportação.
- Financeiro: faturamento, taxas, taxa de inscrição, relatórios por evento, PDV, despesas e fornecedores, prestação de contas.
- Reembolsos, banimento de CPF, recuperação de conta, suporte, campanhas de WhatsApp, integração Meta (Pixel/CAPI).
- Colaboradores PDV: inscrição e entrega de kit no local do evento.

## DEV (painel técnico)

Visão geral, filas, workers, webhooks, pagamentos, erros, incidentes, performance, segurança, cache, financeiro, bug reports, concessão de acesso admin e presskit.

## Regras implementadas

- **Taxa de serviço:** 10% sobre o subtotal (inscrição + extras − desconto), arredondada para cima em centavos (`preco.service.ts`).
- **Parcelamento:** 1x sem acréscimo, 2x com 5,28%, 3x com 9,50% de acréscimo Conta Passos, calculado no backend. Juros adicionais do Mercado Pago aparecem separados. Cortesias de valor zero não recebem acréscimo.
- **Reserva:** a vaga fica reservada por 15 minutos (`TEMPO_RESERVA_MINUTOS`); um worker expira reservas não pagas.
- **Estoque:** reserva atômica por item e tamanho com `UPDATE` condicional, impedindo venda acima da capacidade.
- **Capacidade por kit:** cotas separadas de venda e cortesia; kit só de cortesia não entra na capacidade comercial.
- **Pix** sempre pela Payments API do Mercado Pago, com vencimento igual ao fim da reserva. **Cartão** pode usar Orders API (rollout por flag) e 3DS na retentativa.
- **Confirmação** de pagamento via webhook com verificação de assinatura, processada por fila.
- **Código de cortesia** volta a ficar disponível quando a inscrição é reembolsada ou cancelada.
- **Inscrições ocultas** (`ocultarRelatorios`) ficam fora de KPIs, prestação de contas e exportações.
- **Exportação de inscritos** considera só inscrições CONFIRMADA.
- **Reembolso** previsto nos termos até 7 dias após a compra.
- **Categorias:** não criar categoria de 21 km; ordenar por distância numérica, nunca por texto.

## Planejado ou parcial

- Migração do WhatsApp para WAHA: fases 0 a 3 implementadas, piloto real pendente (ADR-001 WhatsApp).
- Governança de campanhas WhatsApp: ADR-002 com status "proposto", embora boa parte do código exista.
- Orders API para cartão: implementada atrás de flag com rollout percentual.
- Itens UI-02 e UI-03 do `.planning/REQUIREMENTS.md` (refinos visuais da home) aparecem como pendentes.
