# Conta Passos — Inscrição Econômica — Spec

**Projeto** [[Conta Passos]]  
**Data** 3 de dezembro de 2026  
**Status** Desenho aprovado. Spec em revisão.

## Objetivo

Oferecer a **Inscrição Econômica** como opção de venda dentro do kit existente, no ponto em que hoje aparece **Profissional da saúde**. A nova opção tem preço e cota próprios. Ela dá direito à participação no evento e inclui o número de peito e o chip de cronometragem que a organização já entrega. As inscrições de Saúde já criadas conservam sua categoria, seus dados e suas condições.

## Configuração no painel

Em **Eventos → Editar → Kits → Dados base**, o administrador configura a Econômica na mesma tela em que define as demais opções de inscrição.

| Seção | Campo ou controle | Comportamento |
| --- | --- | --- |
| Cotas do kit | **Vagas de inscrição econômica** | Adiciona a cota econômica ao grupo com vagas de venda, meia-entrada e cortesia. A cota vale para o kit e suas modalidades esportivas vinculadas. |
| Categorias especiais (opcional) | **Inscrição Econômica** | Ocupa o lugar de **Profissional da saúde** na configuração de novas vendas. O administrador marca a opção para oferecê-la no checkout do kit. |
| Valor da inscrição | **Valor-base da inscrição econômica** | Define o preço padrão da Econômica para o kit. |
| Valor da inscrição, em cada lote | **Valor da inscrição econômica** | Campo opcional ao lado dos valores existentes. Quando preenchido, prevalece sobre o valor-base enquanto aquele lote estiver vigente. |

A Econômica começa desabilitada nos kits existentes. O administrador habilita a opção e informa a cota e o preço-base. A oferta fica disponível quando o evento e o kit aceitam vendas online e a cota econômica tem saldo. Desabilitar a opção encerra novas reservas e preserva as já registradas dentro da validade delas. Ao editar a cota, o mínimo é a soma das inscrições econômicas confirmadas e das reservas econômicas ativas.

## Preço, reserva e capacidade

O backend aplica o valor econômico específico do lote vigente, quando configurado. Nos demais casos, aplica o valor-base econômico do kit. O preço inteiro e o preço da meia seguem seus próprios campos. A Econômica acompanha o preço publicado do lote vigente, inclusive quando a inteira está temporariamente indisponível por falta de vagas nesse lote. Encerrado o lote, vale a configuração do próximo lote vigente ou o preço-base quando nenhum lote estiver vigente.

O servidor valida o valor em centavos, o aceite e a disponibilidade da cota no momento da reserva. Se o preço exibido tiver mudado, o checkout apresenta o novo valor e pede confirmação antes de reservar. A reserva grava o valor efetivo em `Inscricao.valorInscricao` e, quando aplicável, guarda uma referência ao lote que forneceu o preço. O pagamento usa o valor gravado durante a vigência da reserva.

A inscrição é registrada como venda (`tipoVaga = VENDA`) com tipo de preço `ECONOMICA`. O tipo de preço distingue a Econômica tanto para reservar quanto para confirmar ou liberar a vaga. O campo `categoriaEspecialKit` continua representando as categorias de meia-entrada. Preço, aceite, inscrição e reserva de vaga são gravados na mesma transação. A reserva e as alterações administrativas de cota usam a mesma proteção contra concorrência.

A referência ao lote serve à precificação e à auditoria. O vínculo operacional `loteKitId` fica vazio para a Econômica, e a reserva dispensa o vínculo do pedido com o lote. Suas vendas movimentam somente a cota econômica e ficam fora da contagem que determina a virada de lote das demais opções. Em pedidos mistos, as travas de lote se aplicam às inscrições inteira e meia que usam aquele lote.

A cota econômica entra uma única vez na capacidade comercial do evento. Confirmar uma inscrição transforma sua reserva em vaga confirmada. Expirar, remover do pedido, cancelar ou reembolsar libera a vaga econômica quando a transição aplicável prevê devolução. Confirmações e reembolsos repetidos produzem um único efeito. A disponibilidade também considera o tipo de inscrição. Se faltar camiseta ou o lote regular encerrar, a Econômica continua disponível enquanto sua cota tiver saldo e o evento e o kit continuarem abertos à venda.

## Checkout, termo e entrega

Depois de selecionar o kit, o comprador pode escolher **Inscrição Econômica** e conferir seu preço e o que ela inclui. O formulário pede os dados normais da inscrição e o aceite explícito do termo abaixo, além dos termos gerais já exigidos no checkout.

> Estou ciente de que a Inscrição Econômica dá direito à participação no evento e inclui apenas o número de peito e o chip de cronometragem.

O controle de aceite fica associado ao texto e acessível por teclado. O backend exige o aceite da versão vigente nas inscrições para o titular e para terceiros. O registro conserva a versão, o hash e a data e hora do aceite. Uma mudança de versão exige um novo aceite antes de criar a reserva.

O formulário dispensa CRM, conselho profissional, número de registro, upload e validação de comprovante. A API rejeita comprovante, item, tamanho ou adicional enviados para uma Econômica. A compra registra a venda e a vaga. Ela deixa vazias as seleções de composição do kit e dispensa qualquer baixa ou reposição de estoque físico. O número de peito e o chip seguem o processo padrão de entrega da organização.

O resumo do pedido, **Minha inscrição**, o painel de inscritos e as consultas operacionais de retirada identificam a inscrição pelo tipo gravado. A área do atleta exibe os direitos da Econômica a partir desse tipo, inclusive quando o mesmo kit tem camiseta e outros itens para quem compra a inteira.

## Transição e histórico

A partir da virada, o checkout retira a opção de Profissional da Saúde das novas vendas. A API encerra novas reservas e novos uploads dessa categoria. A configuração econômica começa vazia e desabilitada, inclusive nos kits que ofereciam Saúde.

As inscrições antigas mantêm a classificação `MEIA + prof_saude`, os valores, a cota de origem, os termos, os comprovantes e os itens registrados. Reservas válidas e pagamentos em andamento seguem o fluxo original. Um rascunho sem inscrição gravada passa a usar a oferta vigente ao tentar reservar. O painel mantém o acesso a comprovantes históricos e o fluxo aplicável de análise, transferência e troca. A mudança de banco adiciona a configuração e o tipo econômico, preservando os registros existentes.

PCD e idosos continuam usando suas regras de aceite e comprovação e a cota de meia-entrada quando habilitados. Se Saúde era a única opção de meia no kit, a disponibilidade publicada deixa de incluir suas vagas ociosas e continua contabilizando as reservas e confirmações já registradas. A criação da cota econômica depende da configuração explícita do administrador.

## Relatórios e operação

O painel de inscritos, seus filtros e exportações distinguem Econômica, inteira, meia e Saúde histórica. A prestação de contas inclui a quantidade de vendas econômicas e a receita efetiva como vendas do kit, uma vez no total. As vendas econômicas têm identificação própria na prestação de contas e no PDF. Seu vínculo de preço pode indicar o lote de origem sem contar como ocupação de lote. A ausência do vínculo operacional é prevista para esse tipo de venda e fica fora das pendências de reconciliação.

A entrega continua a cargo da organização. O escopo se limita à oferta de venda online, às configurações do kit, ao aceite, ao controle de vagas e aos registros correspondentes. Cortesia e PDV mantêm seus fluxos. Composição de kit, numeração automática, integração com cronometragem e troca da Econômica para o kit completo ficam fora do escopo.

## Critérios de aceitação

1. Salvar e reabrir um kit existente com a Econômica habilitada, cota própria, preço-base e preço econômico opcional em cada lote. Conferir a posição dos controles e os valores das demais opções.
2. Verificar o preço específico do lote, o preço-base na ausência de configuração específica ou de lote vigente e a vigência do preço gravado depois da reserva. Se o valor mudar entre a seleção e a reserva, o checkout pede nova confirmação.
3. Verificar que a Econômica acompanha a mudança de preço de lote, usa somente sua cota e fica fora da contagem que aciona a virada dos lotes da inteira e da meia. Concluir o pagamento de pedidos econômicos e mistos com os valores gravados.
4. Disputar a última vaga econômica com duas solicitações concorrentes e obter uma única reserva. Conferir expiração, cancelamento, reembolso e repetição de notificações de pagamento. Confirmar que a devolução, quando aplicável, retorna à cota econômica e que a edição respeita o mínimo de vagas ocupadas.
5. Criar uma inscrição própria e uma para terceiro com o termo vigente. Confirmar o registro de evidência e a rejeição de aceite ausente, versão antiga, comprovante, item, tamanho ou adicional. Comparar o estoque físico antes da compra e após o cancelamento ou reembolso.
6. Confirmar uma reserva Saúde criada antes da virada com as condições originais. Conferir o histórico de uma inscrição já paga e verificar que o backend rejeita novas compras e novos uploads de Saúde. Exercitar os fluxos de meia para PCD e idoso.
7. Conferir que o resumo, a área do atleta, a consulta de retirada, as exportações e a prestação de contas identificam a Econômica. Comparar a quantidade e a receita do relatório com as vendas registradas e conferir as pendências legadas.
8. Reservar uma Econômica em kit com camiseta esgotada ou lote regular indisponível. Esgotar apenas a cota econômica e conferir que inteira, meia e cortesia continuam com seus próprios saldos e condições de disponibilidade.

## Adendo aprovado em 03/12/2026 — preço econômico somente por lote

Este adendo substitui todas as disposições anteriores sobre preço-base econômico do kit, fallback e campo opcional com herança. Pedido explícito do usuário após validação da interface.

- O único campo de preço econômico configurável fica dentro de cada lote. Remover o campo de valor-base do kit, seu payload de escrita e a orientação de herança. As rotas existentes de kits permanecem para suas demais responsabilidades; o contrato deixa de consumir e expor o valor-base econômico.
- O preço é exclusivamente o valor positivo do lote oficialmente vigente. Não procurar outro lote por possuir preço. Manter a regra de vigência para o lote ativo lotado por reservas regulares, pois econômica usa sua própria cota.
- Sem lote vigente ou preço econômico positivo nesse lote, retornar preço nulo e econômica indisponível para novas reservas. Não usar preço antigo do kit nem de lote encerrado; o próximo lote sem preço não herda o anterior.
- A cota estrutural econômica depende da habilitação e quantidade, sem depender do preço momentâneo, preservando a capacidade do evento e as ocupações existentes. Preço e oferta corrente são verificados separadamente no checkout.
- Preservar inscrições, valores contratados, pagamentos, termos e referências históricas, inclusive econômicas antigas sem referência de lote de preço. Novas reservas continuam guardando o lote de preço, sem ocupar o lote regular.
- Manter a coluna física legada por compatibilidade, sem leitura, escrita ou fallback nos novos fluxos. Aplicar migração posterior não destrutiva para retirar a exigência do valor-base no check de oferta e nos dois predicados de capacidade do trigger.

Aceite adicional: editor salva e reabre preço apenas por lote; preço-base antigo enviado não afeta a gravação; virada com/sem preço funciona; sem preço não vende; cota, estoque e confirmações históricas mantêm suas regras.

## Adendo aprovado em 03/12/2026 — apresentação e novo texto do aceite econômico

O usuário pediu o mesmo visual do aceite das meias-entradas: card, título, corpo separado e checkbox, sem campos ou upload de comprovação. Este adendo substitui o texto anterior para novos aceites; inscrições existentes conservam o termo/versionamento registrado.

Texto exato do corpo, preservando os destaques abaixo:

Declaro que aceitando esse termo, concordo que **O desconto não se aplica aos produtos opcionais que compõem o kit completo, como caixa presente, camiseta, fone de ouvido, gorro, panetone ou outros produtos custeados pela organização.**

**Essa inscrição contempla o acesso e a participação no evento, incluindo número de peito, chip de cronometragem, medalha de participação e brindes pós-prova disponibilizados aos participantes.**

Rótulo exato do checkbox em negrito: **Li e concordo com o termo de inscrição para adquirir essa inscrição**

O novo conteúdo passa a ter versão econômica v2 e hash correspondente. Novas reservas exigem o aceite da versão vigente; o fluxo existente de reconfirmação permanece. Nenhuma atualização retroativa dos aceites antigos ou composição/estoque de kit faz parte da alteração.
