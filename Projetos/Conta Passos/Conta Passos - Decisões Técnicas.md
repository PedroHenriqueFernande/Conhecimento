---
projeto: "[[Conta Passos]]"
atualizado: 2026-11-11
---

# Decisões técnicas

Resumo dos ADRs em `docs/architecture/`. O texto completo fica no repositório. A numeração tem duplicatas (dois ADR-001 e dois ADR-002, um de pagamentos e um de WhatsApp).

## Arquitetura geral

- **Monólito modular** com workers separados, sem microsserviços (ADR-015).
- **PostgreSQL como fonte de verdade**; BullMQ é só transporte recuperável. Operações financeiras ficam registradas no banco antes de irem para a fila (ADR-015).
- **Sem fallback em incerteza financeira:** se o resultado de uma cobrança é incerto, não tenta outro caminho automaticamente (ADR-015).

## Pagamentos

- **ADR-001 (pagamentos):** adaptadores de payload separados para Payments API e Orders API, sem corpo compartilhado.
- **ADR-002 (pagamentos):** Pix sempre na Payments API; Orders fica só para cartão.
- **ADR-015:** configuração pública de pagamento servida pelo backend (evita chave pública duplicada no frontend); desenvolvimento local isolado.
- **ADR-016:** parcelamento cotado no backend; principal = base + acréscimo Conta Passos (0%, 5,28%, 9,50%); juros do Mercado Pago apresentados à parte.

## Estoque, capacidade e cortesia

- **ADR-004:** estoque atômico por item e tamanho com `UPDATE` condicional e barreira no PostgreSQL.
- **ADR-005:** cotas separadas de venda e cortesia por kit; `tipoVaga` em cada inscrição.
- **ADR-006:** flag `participaCapacidadeVenda` para kits exclusivos de cortesia.
- **ADR-007:** `ocultarRelatorios` controla só visibilidade administrativa.
- **ADR-008:** troca de meia para inteira com reserva atômica e cobrança complementar.
- **ADR-009:** cortesia no checkout com prazo único (aplicado em produção em 02/10/2026).
- **ADR-012:** código de cortesia devolvido quando a inscrição é encerrada.

## Identidade e segurança

- **ADR-013:** troca de e-mail exige prova recente da conta e confirmação no novo endereço.
- **ADR-014:** Google com identidade pendente; login desconhecido não cria conta sozinho; busca sempre pelo `sub` do Google.
- Cookies HttpOnly com rotação de refresh e detecção de reuso; CSRF por allowlist de origem.

## Presskit

- **ADR-010:** presskit em bucket R2 privado, acesso por concessão própria, arquivos servidos por proxy autenticado.
- **ADR-011:** processamento recuperável (pausa e retoma quando o storage volta) e suporte a vídeo MOV.

## WhatsApp

- **ADR-001 (WhatsApp):** WAHA com engine WEBJS, sessão única, um único worker de envio, provider selecionável para rollback. Status: fases 0 a 3 implementadas, piloto real pendente.
- **ADR-002 (WhatsApp):** governança de campanhas (consentimento, opt-out prioritário, rascunho idempotente). Status: proposto.
- **ADR-003:** confirmação de entrega/leitura (ACK) em modo shadow, desligada por padrão.

## Regras de negócio fixadas pelo dono do produto

- Não criar categoria de 21 km.
- Exportação de inscritos só com CONFIRMADA.
- Reembolso até 7 dias após a compra (nos termos e regulamentos).
