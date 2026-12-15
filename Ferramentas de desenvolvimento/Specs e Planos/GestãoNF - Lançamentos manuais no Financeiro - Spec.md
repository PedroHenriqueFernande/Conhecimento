---
tipo: spec
projeto: "[[GestãoNF]]"
status: aguardando aprovação da Spec
---

# GestãoNF — Lançamentos manuais no Financeiro

## Objetivo

Registrar receitas e despesas diretamente no Financeiro, em uma ou várias parcelas, vinculadas a uma pessoa da empresa selecionada. Uma parcela única pode nascer baixada. Após o lançamento, cada parcela pode ser baixada e estornada individualmente, com histórico. A lista do Financeiro reúne parcelas manuais e de vendas.

O menu lateral passa a exibir **Clientes/Fornecedores**. A chave **Fornecedor** do cadastro permite que uma pessoa seja cliente e fornecedor ao mesmo tempo.

## Contexto e decisão

Os recebíveis atuais exigem uma venda confirmada e uma parcela de venda. A consulta do Nero e o relatório **Recebimento de serviços** usam esse recorte. O novo domínio de lançamentos manuais terá seus próprios registros, parcelas e movimentos. A lista e o resumo usarão uma leitura conjunta, com filtros coerentes entre as duas origens. Assim, o histórico de vendas continua ligado aos recebíveis atuais, e os consumidores da API de recebíveis conservam seu contrato.

A nota [[GestãoNF - Portal de Serviços e Financeiro]] atribui as operações a membros ativos de forma geral. O código atual exige permissões específicas por ação e por empresa. Esta Spec segue o código. Referências do repositório:

- Banco e vínculos de venda em **backend/database/src/schema.ts:1063**.
- Leitura de recebíveis em **backend/src/finance/finance-read.service.ts:176** e movimentos de venda em **backend/src/sales/sales-payments.service.ts:17**.
- Relatório em **backend/src/reports/reports-read.service.ts:88** e consulta do Nero em **backend/src/assistant/tools/finance-tools.ts:18**.
- Catálogo de permissões em **packages/permissions/src/catalog.ts:37** e autorização do módulo em **backend/src/finance/finance.controller.ts:22**.

## Cadastro de clientes e fornecedores

A entrada **Clientes/Fornecedores** aponta para a rota atual **/Clientes**. O modal de criação e edição ganha uma chave **Fornecedor**, desligada por padrão. Ligar e salvar adiciona o papel de fornecedor. Desligar e salvar remove esse papel. O cadastro continua disponível como cliente conforme sua situação Ativo/Inativo, que é independente. A lista identifica fornecedores junto ao nome.

Uma flag em **customers** representa o papel adicional. O mesmo ID mantém a unicidade de CPF/CNPJ por empresa e os vínculos com vendas, CRM, propostas e lançamentos. Uma tabela complementar teria utilidade se houvesse dados próprios de fornecedor. Referências em **backend/database/src/schema.ts:470**, **:660**, **:1669**, **:2035** e **backend/src/fiscal/nfse-preview.service.ts:30**.

A criação usa **customers.create** e a edição usa **customers.edit**. A API aceita a flag de forma aditiva. Omitir na criação equivale a desligado, e omitir na edição preserva o valor salvo. Os clientes existentes começam sem a flag.

## Criação do lançamento

O botão **Lançar valor** abre o componente compartilhado **RegistrationDialog**, com o padrão de cabeçalho, rodapé, foco e fechamento. O seletor **Cliente/Recebedor** reaproveita a interação de busca da Venda, com seleção por ID, navegação por teclado e estados de carregamento, erro ou ausência de resultados. O formulário mantém o rascunho local. Referências em **frontend/src/components/RegistrationDialog.tsx:17** e **frontend/src/features/sales/SaleEditor.tsx:374**.

| Campo | Comportamento |
| --- | --- |
| **Empresa** | Exibe empresas nas quais o usuário pode lançar. Inicia na empresa ativa quando elegível. Trocar a empresa limpa o resultado selecionado e a busca. Consultas em andamento da empresa anterior não podem preencher o seletor atual. |
| **Tipo** | Obrigatório. **Receita** é entrada e **Despesa** é saída. |
| **Cliente/Recebedor** | Obrigatório. Seleciona um cadastro ativo da empresa informada. Receita e Despesa consultam a mesma base. A flag **Fornecedor** identifica o papel no cadastro. |
| **Valor total** | Obrigatório e positivo, em reais e com até duas casas decimais. A direção do valor vem do tipo. A API usa decimal canônico e o banco usa **numeric(15,2)**. |
| **Parcelas** | Inteiro de 1 a 100, inicialmente 1, acompanhando o limite de Vendas. Cada parcela deve valer pelo menos R$ 0,01. |
| **Data de lançamento** | Data civil obrigatória. O valor inicial é hoje no fuso da empresa. |
| **Vencimento** | Data civil obrigatória. Define o vencimento único ou o da primeira parcela. A parcela conserva seu vencimento quando já nasce baixada. |
| **Observação** | Opcional, até 2.000 caracteres. O servidor remove espaços nas extremidades e trata texto vazio como ausência. |
| **Baixar agora** | Desligado por padrão. Com uma parcela e permissão para baixar, ligar exibe **Data da baixa**, preenchida com hoje no fuso da empresa e editável. |

A divisão usa centavos inteiros. Cada parcela recebe o quociente e os centavos restantes são distribuídos, um por parcela, a partir da primeira. R$ 100,00 em três parcelas gera R$ 33,34, R$ 33,33 e R$ 33,33. Os vencimentos usam o dia da primeira parcela como referência. Quando o dia inexiste, aplica-se o último dia daquele mês e retoma-se o dia de referência nos meses seguintes. Uma série iniciada em 31/01/2027 vence em 28/02/2027 e 31/03/2027. O formulário apresenta valor e vencimento de cada parcela antes de salvar. O servidor recalcula a divisão e as datas na gravação.

Com duas ou mais parcelas, **Baixar agora** fica indisponível. Se o controle estava ligado, o formulário limpa a chave e a data efetiva. Ao passar o mouse ou focar o elemento acessível associado ao controle, aparece a mensagem **“Baixe as parcelas desejadas pela lista do Financeiro.”** A dica também pode ser consultada por toque. A API rejeita baixa inicial em lote. Todas as parcelas nascem em aberto e recebem a situação correspondente ao vencimento.

Datas de negócio usam **YYYY-MM-DD** e são armazenadas como datas civis. Lançamento e vencimento podem ser informados independentemente e admitem passado ou futuro. A data efetiva da baixa pode ser anterior ao vencimento ou ao lançamento informado. O limite superior é hoje no fuso da empresa. O instante em que o sistema gravou a operação fica separado para auditoria.

Durante o envio, o formulário impede solicitações simultâneas. Em caso de falha, mantém o rascunho e apresenta o erro. Em caso de sucesso, fecha o modal, confirma o lançamento e atualiza lista e resumo. Se o destino for outra empresa, a tela muda para ela e reinicia filtros e paginação. Na mesma empresa, volta à primeira página com os filtros ativos. Se os filtros ocultarem o item, o retorno de sucesso indica onde encontrá-lo. O foco retorna a um controle utilizável da tela.

## Lista, filtros e ações

A lista apresenta uma linha por parcela e agrupa parcelas da mesma venda ou do mesmo lançamento, inclusive no celular. A coluna **Tipo** exibe **Receita** em verde e **Despesa** em vermelho, com texto. Parcelas de vendas são sempre receitas. Parcelas manuais usam o tipo salvo, independente da classificação atual da contraparte e de estornos.

Vendas mostram número do pedido, código de pagamento, forma e ações atuais. Lançamentos levam identificação de origem manual, contraparte e posição no lote, como **Parcela 2/3**. O detalhe manual mostra empresa, tipo, contraparte, valor, datas, observação e histórico. Campos exclusivos de venda aparecem como indisponíveis para a origem manual.

A consulta pagina grupos. Um grupo aparece quando ao menos uma parcela atende aos filtros. Parcelas irmãs fora do filtro aparecem identificadas como contexto e ficam fora dos totais. A ordem dos grupos é da confirmação da venda ou do registro do lançamento mais recente para o mais antigo, com origem e ID para desempate. As parcelas seguem a numeração dentro do grupo. O cursor é único para as duas origens e vinculado à empresa e aos filtros. Alterar empresa ou filtros reinicia a paginação.

Filtros compartilhados incluem contraparte, tipo, situação, vencimento e período. No período, **Data de lançamento** usa a data da venda ou a data informada para o lançamento manual, **Vencimento** usa a data da parcela e **Data da baixa** considera baixas vigentes. Pedido, código de pagamento, OS, forma de pagamento e o atalho **?pedido=...** restringem a consulta à origem venda. A situação parcial continua aplicável às vendas. A receita manual integralmente baixada aparece como **Recebida**, e a despesa manual integralmente baixada como **Paga**.

O resumo calcula quantidades e valores original, baixado, em aberto e vencido antes da paginação, para o mesmo conjunto filtrado. Receita e Despesa são exibidas separadamente. Parcelas apresentadas somente como contexto ficam fora do resumo.

A lista oferece **Baixar** para cada parcela manual em aberto. A ação pede data efetiva, preenchida com hoje no fuso da empresa, e registra a baixa integral. O detalhe permite estornar a baixa vigente com motivo obrigatório de 3 a 100 caracteres. O estorno é um movimento de mesmo valor ligado à baixa original, com data efetiva da correção no fuso da empresa. A parcela reabre como **Pendente** ou **Vencida**. A interface atualiza detalhe, consulta e resumo após cada ação. **Baixar** registra o pagamento ou recebimento informado.

## Responsabilidades e contratos

- **Cadastro.** Controlador, serviço, esquemas e cliente HTTP de Clientes tratam a flag aditiva. O formulário de cadastro edita a flag e a tela apresenta a classificação. A configuração de navegação usa **Clientes/Fornecedores**.
- **Domínio manual.** O módulo Financeiro grava lançamento com empresa, contraparte, nome no momento do registro, tipo, total, data de lançamento, observação e autoria. Cada parcela guarda número, valor e vencimento. Movimentos guardam parcela, tipo da operação, valor, data efetiva, autoria e instante do registro. O estorno referencia a baixa original e armazena a justificativa. O saldo baixado é derivado dos movimentos e equivale a zero ou ao valor integral da parcela.
- **Leitura conjunta.** A lista, o resumo e o detalhamento manual têm contratos próprios. Itens de venda e manuais são diferenciados pela origem. A projeção usa as regras atuais de saldo de venda e aplica os mesmos critérios de seleção na lista e no resumo. A página direciona a ação para o detalhe correspondente à origem. A API atual de recebíveis continua atendendo os consumidores que consultam vendas.
- **Escrita.** Criação recebe contraparte, tipo, total, quantidade de parcelas, data de lançamento, primeiro vencimento, observação e data efetiva se houver baixa inicial. A empresa vem do cabeçalho **X-Company-Id** validado no servidor. Baixa recebe parcela e data efetiva. Estorno recebe parcela, baixa original e motivo. Valores dos movimentos e situações vêm do servidor.

## Permissões e integridade

Lista e detalhes exigem **finance.access**. A criação usa **finance.manual_create** com dependência de **finance.access** e **customers.access**, aproveitando a busca autorizada de Clientes. Baixa manual usa **finance.manual_settle** e estorno manual usa **finance.manual_reverse**, ambos dependentes de **finance.access**. Baixa inicial exige criação e baixa. As permissões de venda e manuais são concedidas separadamente. Catálogo, validações e restrições de membros e convites passam a reconhecer as novas chaves. O titular segue o modelo atual.

A API valida vínculo ativo e permissões para a empresa e revalida as autorizações necessárias na escrita. Chaves estrangeiras compostas vinculam lançamento, parcela, movimento e contraparte à mesma empresa. A contraparte precisa estar ativa no momento da criação. A inativação posterior preserva o histórico.

Criação, baixa e estorno recebem uma chave de idempotência persistida. A mesma operação com a mesma chave retorna o resultado registrado. Reuso com dados diferentes retorna conflito. A interface mantém a chave durante a retentativa da mesma operação. O lote e a eventual baixa inicial são gravados juntos. Baixas e estornos travam a parcela na transação, impedem duas baixas vigentes e aceitam um estorno por baixa. O histórico preserva todos os movimentos. Erros de validação identificam a regra ou o campo. Logs usam identificadores técnicos e autoria, sem observações ou documentos.

## Critérios de aceite

1. Criar e editar a chave **Fornecedor** preserva ID, documento, situação e referências. Um cadastro pode ser cliente e fornecedor simultaneamente.
2. O modal padrão funciona por teclado e por toque. A troca de empresa limpa contraparte e busca. A seleção aceita cadastros ativos da empresa nos dois tipos e recusa contrapartes de outras empresas.
3. Qualquer divisão aceita conserva o valor total e produz parcelas positivas. Dia 31 ajusta fevereiro, inclusive em ano bissexto, e retorna ao dia 31 quando possível.
4. Receita e despesa com parcela única admitem criação em aberto ou baixada. Em lote, o controle é limpo e bloqueado, a dica está acessível e a API recusa baixa inicial.
5. A lista apresenta as duas origens, tipo em texto e cor, ordem estável, filtros e totais coerentes. O atalho de pedido, a API de recebíveis, a consulta do Nero e o relatório de serviços conservam os resultados de venda.
6. Baixa e estorno atualizam o saldo e deixam trilha de auditoria. Retentativas e ações concorrentes produzem um único resultado. Usuários sem vínculo ou permissão são bloqueados também na API.
7. Verificar persistência, permissões, concorrência e isolamento em PostgreSQL real. Conferir no navegador desktop e celular o foco, os estados do modal, movimento reduzido e a resposta a cliques repetidos. Validar build de produção e seguir **ArquivosMD/procedimento-padrao-testes.md** para casos e artefatos temporários.

## Decisões de projeto para revisão

O limite de 100 parcelas segue o padrão de Vendas. As primeiras parcelas recebem os centavos remanescentes. A data efetiva da baixa é editável e usa o fuso da empresa. A flag **Fornecedor** é cadastral. Baixar ou estornar lançamentos manuais exige permissões próprias.

A primeira entrega cobre criação, consulta, baixa integral e estorno por parcela. Edição, cancelamento ou exclusão de lançamentos manuais, baixa parcial, forma de pagamento manual, movimentação bancária, conciliação, categorias, recorrência, emissão fiscal e extensão de relatórios ou do Nero ficam fora deste recorte.
