---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
---

# Negócio e regras operacionais

## Problema e proposta

Pequenas empresas de serviço costumam controlar vendas em planilhas, emitir nota em outro sistema, cobrar por conta própria e perder o histórico comercial. O GestãoNF reúne essas rotinas numa plataforma só, com interface simples e profissional, e acrescenta um assistente (Nero) que executa tarefas pedidas em linguagem natural.

Posicionamento definido por Pedro: **"Venda, emita e gerencie sem perder tempo com tarefas repetitivas."**

O contexto mestre (`ArquivosMD/CONTEXTO-MESTRE.md`) define o princípio central: o GestãoNF não deve ser "um ERP com um botão de IA", e sim "um sistema empresarial que pode ser operado por uma IA". Por baixo da IA existe um sistema tradicional com regras determinísticas, e toda operação importante também precisa existir na interface comum.

## Público

- Visão de negócio: micro, pequenas e médias empresas, com foco em prestadores de serviço (agências, consultorias, clínicas, escritórios, B2B pequeno, quem hoje usa planilha).
- Recorte fiscal atual no código: **MEI/SIMEI e ME/EPP optantes pelo Simples Nacional**, pela NFS-e nacional. Empresas de outros regimes não estão cobertas pela emissão.
- Domínio horizontal: não acoplar o sistema a um segmento (ótica, clínica etc.).
- Concorrente de referência citado: Omie. A diretriz é não copiar e competir em simplicidade, integração entre módulos, automação, operação por IA e WhatsApp.

## Fluxo de ponta a ponta

```text
Lead (CRM) → negociação → reunião → proposta → pedido (Portal de Serviços)
  → confirmação → parcelas e contas a receber (Financeiro) → recebimentos
  → NFS-e (Fiscal)
Nero e o assistente de suporte operam sobre os mesmos serviços do backend.
```

Planejado e ainda não construído: conciliação bancária ligando recebimentos a extratos.

## Proposta comercial e planos

- Preços **não estão fechados**. Valores apenas considerados: Essencial ~R$ 149,90, Profissional ~R$ 199,90, Completo ~R$ 249,90. Diretriz: os dois primeiros sem o secretário no WhatsApp, o terceiro com ele.
- Diretriz técnica: não fixar preço nem regra de funcionalidade pelo nome do plano; usar capacidades (`features`, limites como `max_users`).
- No código hoje: tabela `account_subscriptions` com `plan_code` padrão `BASE`, status e validade. **Não existe integração de cobrança** nem catálogo de planos/funcionalidades. Cada contratação inclui 5 usuários adicionais por empresa (titular fora da cota).
- Decisões abertas registradas no contexto mestre: preços finais, usuários por plano, limites de IA, limites bancários, gateway de cobrança da própria GestãoNF e ordem do roadmap.

## Identidade visual

Paleta do contexto mestre: primária `#176B87`, primária escura `#104E64`, primária clara `#E8F4F7`, texto `#202A33`/`#66727C`, fundo `#F5F7F9`, borda `#DCE2E6`. Interface empresarial, clara, relativamente densa, cantos moderados, sem gradientes, glow ou visual "startup de IA". Direção aprovada para a interface: sidebar no estilo Asaas, cantos moderados (sem pílula), animações suaves.

## Regras de negócio que precisam ser preservadas

### Multiempresa e acesso
- Cada empresa é um tenant. Toda consulta e alteração filtra por `company_id`; o frontend informa a empresa pelo cabeçalho `X-Company-Id` e o backend confere o vínculo ativo do usuário.
- Usuário N:N empresa (`company_users`). Um usuário pode estar em várias empresas e cada empresa pertence a uma contratação (`accounts`).
- A empresa só fica utilizável com empresa ativa, contratação ativa e assinatura ativa e dentro da validade (ou `LEGACY_DEV`, modo de desenvolvimento).
- As permissões são as mesmas em todos os canais. O Nero nunca tem permissão maior que a do usuário no site.

### Cadastros
- Cliente e serviço não são apagados: "excluir" inativa.
- CPF/CNPJ é validado com dígito verificador; CNPJ alfanumérico é aceito. CPF/CNPJ é único por empresa.
- Código interno do serviço é único por empresa (sem diferenciar maiúsculas).

### Pedidos e vendas
- Estados: `DRAFT` (rascunho) → `CONFIRMED` → `CANCELED`.
- Confirmar exige data, ao menos um serviço, ao menos uma parcela e soma das parcelas igual ao total. Itens e serviços precisam estar ativos.
- Dinheiro em `NUMERIC(15,2)` e quantidade em `NUMERIC(15,4)`; nunca float. O banco confere os totais por constraint.
- Parcela tem vencimento **ou** data em que já foi recebida, nunca os dois. Parcela já recebida exige o recebimento inicial na confirmação.
- Só a confirmação cria contas a receber.
- Cancelar exige motivo e não é permitido com valor recebido: primeiro estorna-se o recebimento.
- Pedido com NFS-e em processamento ou autorizada não pode ser editado nem cancelado; antes é preciso cancelar ou substituir a nota.
- Recebimento não pode passar do saldo da parcela. Estorno é um movimento novo que referencia o original; cada recebimento só pode ser estornado uma vez.
- Cliente, serviços e dados fiscais ficam congelados no pedido (snapshot).

### CRM
- Receber um lead cria contato no CRM, **não** cria Cliente. Criar ou vincular Cliente é ação explícita (ou automática ao salvar a primeira proposta).
- Cada entrada válida gera um card `NEW` na primeira coluna do funil, na mesma transação. Reenvio técnico com a mesma chave não duplica.
- Cada negociação tem status próprio; um contato pode ter várias.
- Coluna do funil e status são independentes.
- Marcar uma negociação como ganha manualmente não cria cliente, venda nem nota.
- **Converter proposta aceita em pedido** cria um pedido rascunho e, se a configuração `winOpportunityOnProposalConversion` estiver ligada (padrão: ligada), muda a negociação para `WON` automaticamente, com registro no histórico. A mudança manual de status continua disponível a quem tem acesso à negociação.
- Aceitar ou recusar proposta não altera o status da negociação.
- Reunião criada em negociação `NEW` ou `CONTACTING` pode qualificá-la automaticamente (`QUALIFIED`), se a configuração estiver ligada (padrão: ligada).
- Registrar envio de proposta pode mover o card para a coluna configurada.

### Fiscal
- Emitir é assíncrono: o pedido grava a solicitação e a outbox; o worker transmite.
- O número da DPS só é reservado no comando de emissão confirmado, nunca ao salvar ou confirmar o pedido. Número comprometido não volta ao contador.
- Timeout ou erro de rede é resultado **desconhecido**: o sistema consulta a DPS antes de permitir outro envio. Não há retry cego de POST.
- Emissão, cancelamento e substituição: somente OWNER ou ADMIN.
- Certificado A1 da própria empresa, um ativo por empresa, guardado cifrado; nenhum endpoint permite baixá-lo.

### Nero
- A IA nunca acessa o banco diretamente. Ela chama ferramentas que usam os mesmos serviços da web.
- Toda gravação passa por resumo + botões Confirmar / Corrigir / Cancelar. Só o usuário confirma.
- Várias operações numa proposta são executadas numa única transação: ou tudo grava, ou nada grava.
- Falhas nunca são silenciosas; o Nero explica o motivo em linguagem simples.
- O Nero não mostra identificadores internos; só número do pedido, número da nota, valores e datas.
- O WhatsApp é canal de operação do dono e dos funcionários, **não** atendimento aos clientes finais deles.
