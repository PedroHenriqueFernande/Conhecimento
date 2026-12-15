---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
---

# Portal de Serviços, cadastros e financeiro

Núcleo operacional: cliente → serviço → pedido → parcelas → contas a receber → recebimentos. Regras gerais em [[GestãoNF - Negócio e Regras Operacionais]].

## Telas (frontend)

| Rota | Tela |
|---|---|
| `/Clientes` (rota padrão após login) | Clientes |
| `/serviço` (também `/servicos`) | Serviços |
| `/portal-de-servicos` | Portal de Serviços: pedidos/vendas (`?novo=1`, `?editar=<id>`) |
| `/financeiro` | Contas a receber |
| `/relatorios`, `/relatorios/:tipo` | Relatórios |
| `/empresa` | Cadastro da empresa e certificado |
| `/usuarios`, `/aceitar-convite` | Usuários e convites |
| `/meu-perfil` | Perfil do usuário |

Não existe painel inicial (dashboard): a rota padrão leva a Clientes.

## Clientes (`/customers`)

- Pessoa física ou jurídica, nome, nome fantasia (só PJ), CPF/CNPJ, e-mail, telefone, observações, endereço com código IBGE.
- Campos fiscais opcionais para a NFS-e: inscrição municipal, CAEPF, dados de tomador estrangeiro (NIF ou motivo da ausência, CEP e província estrangeiros).
- CPF/CNPJ único por empresa, com dígito verificador (CNPJ alfanumérico aceito).
- `DELETE` inativa (`status = INACTIVE`).

## Serviços (`/services`)

- Nome, código interno (único por empresa), descrição (até 2.000 caracteres), unidade (padrão `UN`), preço sugerido.
- Códigos fiscais: tributação nacional (6 dígitos), NBS (9 dígitos), atividade do Simples, e códigos municipais por IBGE (`/services/:id/municipal-tax-codes`).
- `DELETE` inativa.

## Pedidos e vendas: Portal de Serviços (`/sales`)

Não há uma entidade "pedido" separada da venda: a tabela `sales` é o pedido. Na interface ele é identificado pelo **número de 5 dígitos** (`order_code`, sorteado e único por empresa). Pode ter número de OS (`work_order_number`) editável com histórico.

**Estrutura**
- `sales`: cliente (com cópia dos dados), data, subtotal, desconto, total, observações, série fiscal associada, proposta de origem, versão.
- `sale_items`: serviço, quantidade, valor unitário, desconto, total, data de execução, cópia do serviço e da regra tributária escolhida.
- `sale_installments`: número, forma de pagamento (`PIX`, `CASH`, `CREDIT_CARD`, `DEBIT_CARD`, `BOLETO`, `TRANSFER`, `OTHER`), valor, vencimento **ou** data de recebimento, código de pagamento de 4 dígitos.
- Anexos: até 10 por venda (PNG/JPEG até 10 MiB, PDF até 25 MiB) no R2 privado.

**Ciclo**
1. Criar rascunho (`POST /sales`, chave de idempotência). Pode vir de uma proposta convertida no CRM.
2. Editar rascunho com `expectedVersion`.
3. Confirmar (`POST /sales/:id/confirm`): valida totais, itens ativos e parcelas; registra os recebimentos iniciais das parcelas já pagas; cria uma conta a receber por parcela.
4. Pedido confirmado pode ser editado (`PATCH /sales/:id/confirmed`) se não houver NFS-e em processamento ou autorizada.
5. Recebimento (`POST /sales/:id/installments/:installmentId/receipts`) e estorno (`POST /sales/:id/receipts/:movementId/reverse`), ambos idempotentes.
6. Cancelar (`POST /sales/:id/cancel`) com motivo; bloqueado se houver valor recebido ou nota ativa.
7. Histórico de status em `/sales/:id/history`.

Estados: `DRAFT`, `CONFIRMED`, `CANCELED`. A situação de pagamento (pendente, parcial, pago, vencido) é calculada a partir dos movimentos, não é um estado gravado.

**Permissão:** qualquer membro ativo da empresa cria, confirma, recebe, estorna e cancela.

**Fiscal no pedido:** prévia e emissão da NFS-e ficam no pedido confirmado. Ver [[GestãoNF - Emissão Fiscal]].

## Financeiro (`/finance/receivables`)

- Lista de contas a receber de pedidos confirmados, com filtros por cliente, busca, número do pedido, código de pagamento, OS, período (por data da venda, vencimento ou recebimento), situação (pendente/parcial/paga), vencidas e forma de pagamento. Paginação por cursor.
- Resumo: original, recebido, a receber, vencido.
- Detalhe por pedido e ajuste de datas da venda e de vencimento (`PATCH /finance/receivables/:saleId/payments/:installmentId/dates`).
- `receivable_movements` é um razão: `RECEIPT` e `REVERSAL`; nada é apagado.

**Não implementado:** contas a pagar, categorias, centros de custo, fluxo de caixa, saldo, conciliação bancária, integração com bancos, cobrança (boleto/Pix gerado pelo sistema).

## Relatórios (`/reports`)

Oito relatórios, com período de até 366 dias, cursor, escopo por papel e exportação:

1. Serviços fechados (vendas confirmadas)
2. Recebimentos (estornos como negativos)
3. Entrada de leads
4. Clientes (CSV)
5. Catálogo de serviços (CSV)
6. Reuniões
7. Taxa de desqualificação
8. Taxa de perda

CSV em UTF-8 com BOM e `;`, com proteção contra fórmulas de planilha. PDF por relatório (`/reports/:tipo/pdf`, limite `REPORTS_PDF_MAX_ROWS`). O Nero lê os mesmos relatórios em texto.

## E-mails e notificações

- E-mail via Resend com outbox e worker: convites de usuário e mensagens enviadas por gestores; limite diário por empresa (`EMAIL_COMPANY_DAILY_LIMIT`, padrão 100). Modo de teste envia só ao destinatário de teste.
- Notificações dentro do sistema: hoje só lembretes de reunião (`user_notifications`).
