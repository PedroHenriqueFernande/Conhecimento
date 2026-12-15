# GestãoNF — Filtros de Empresa por Tela — Spec

**Data:** 04/12/2026  
**Base do repositório:** `1435471` — Nova UX do filtro  
**Estado:** Spec aprovada pelo usuário em 04/12/2026; implementação do Plan autorizada  
**Projeto:** [[GestãoNF]]  
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`

## 1. Objetivo

Remover o seletor de empresa do cabeçalho. Cada tela de consulta passa a definir quais empresas são exibidas nos seus próprios filtros. A pessoa pode consultar dados de todas as empresas que tem permissão para ver ou escolher uma delas. Cadastros, edições e operações fiscais continuam vinculados a uma empresa específica.

## 2. Estado atual

`WorkspaceLayout.tsx` renderiza `CompanyPicker` e usa a empresa ativa para decidir quais itens aparecem no menu e em qual empresa o suporte opera. `SessionGate`, em `main.tsx`, também usa a empresa ativa na autorização de rotas e no redirecionamento inicial. Remover apenas o componente deixaria recursos presos à última empresa guardada na sessão.

Portal de Serviços, CRM, Agenda e Propostas já têm consultas consolidadas e operações por registro. A vista do CRM é compartilhada entre CRM, Agenda e Propostas em `components/company-scope.ts`. Os filtros passam a ter escolhas independentes.

Financeiro, Relatórios, Clientes, Serviços e a gestão de Formulários consultam uma empresa por vez. A rota atual `crm/overview/forms` fornece opções para filtrar o CRM, inclusive formulários excluídos. A gestão de Formulários precisa de uma consulta consolidada com as regras de acesso e visibilidade da sua própria lista.

A alteração incorpora o campo Empresa na área de filtros vigente de cada tela, preservando `FilterPanel` onde já é utilizado. O desenho foi investigado na base `1435471`. Durante a elaboração do Plan, o commit `6219b07` manteve busca sempre visível em Formulários, Clientes, Serviços e Usuários; nessas telas, preservar essa interface e acrescentar o filtro Empresa apenas onde esta Spec prevê. O Plan registra a base e os ajustes técnicos atuais.

## 3. Comportamento por tela

| Tela | Comportamento |
| --- | --- |
| Portal de Serviços | Filtro Empresa com **Todas as empresas** ou uma empresa. A lista e os totais derivados da consulta seguem o filtro. O pedido determina a empresa de suas ações, inclusive emissão fiscal. |
| Financeiro | Filtro com Todas ou uma empresa. A lista e o resumo seguem o mesmo escopo. Detalhe, baixa, estorno e ajuste de datas usam a empresa do lançamento. |
| CRM | Filtro com Todas ou uma empresa. Listas e quadro exibem o mesmo escopo, junto aos demais filtros. Ações sobre leads e negociações usam a empresa do registro. |
| Agenda | Filtro com Todas ou uma empresa no calendário semanal. Ao navegar entre semanas, a Agenda mantém seu próprio filtro de empresa. Reuniões e ações relacionadas usam a empresa do registro. |
| Propostas | Filtro com Todas ou uma empresa. A proposta conserva a empresa ao editar, duplicar ou converter em pedido. |
| Formulários | Filtro com Todas ou uma empresa na lista de gestão. Busca, situação, paginação e contagem de captações funcionam nesse escopo. Edição, ativação, inativação e exclusão usam a empresa do formulário. Os links públicos continuam funcionando. |
| Relatórios | Filtro com Todas ou uma empresa na consulta de cada assunto. Selecionar Todas gera um único relatório do assunto, com resultados e métricas consolidados. A exportação reflete a mesma consulta. |
| Clientes | Filtro com Todas ou uma empresa. O modal de novo cliente exibe Empresa à direita de **País do endereço** quando o usuário tem acesso a duas ou mais empresas. Em telas estreitas, os campos empilham nessa ordem. |
| Serviços | Filtro com Todas ou uma empresa. O cadastro de novo serviço segue a mesma regra de exibição do campo Empresa e o coloca entre os dados principais do formulário. |
| Empresas | Lista de empresas acessíveis, sem filtro Empresa e sem marcação de empresa ativa. Cada item abre o cadastro e as configurações da própria empresa. |
| Usuários | Mostra juntos usuários e convites das empresas da contratação, sem filtro Empresa. A escolha de empresas no convite e na edição de vínculos permanece disponível. |
| Fiscal → Séries e numeração | Campo Empresa com seleção de exatamente uma empresa elegível, sem opção Todas. |
| Fiscal → Controle de tributação | Campo Empresa com seleção de exatamente uma empresa elegível, sem opção Todas. |

Todas as telas de consulta com opção consolidada começam em **Todas as empresas**. Depois de aplicar uma escolha, a tela a recupera ao ser reaberta ou recarregada na mesma sessão. A preferência pertence ao usuário e à tela. Alterar CRM não altera Agenda nem Propostas. Relatórios usa uma preferência do módulo, aplicada às consultas por assunto; a validade da empresa selecionada é conferida para cada assunto.

Quando apenas uma empresa é elegível para uma consulta consolidada, ela é o único escopo efetivo e a tela pode dispensar o seletor. Uma preferência inválida por perda de acesso retorna a Todas, com indicação se houver mudança de escopo durante o uso. Se nenhuma empresa for elegível, mostrar o estado de acesso indisponível sem executar a consulta. No Fiscal, manter o campo Empresa: com empresa única elegível, ela é selecionada automaticamente; com várias, usar a última escolha válida daquela tela ou a primeira elegível na ordem da lista, com a empresa visível antes de qualquer operação.

O campo nos filtros segue o modo de aplicação da tela: quando há **Aplicar filtros**, a seleção só passa a valer ao aplicar. Mudar o escopo efetivo reinicia a paginação, revalida filtros dependentes e conserva os critérios compatíveis. **Limpar filtros** retorna ao escopo inicial da tela. Durante a consulta não apresentar registros ou totais do escopo anterior como se fossem do novo. O componente tem rótulo associado, funciona por teclado e mantém o foco previsível.

## 4. Criação, ações e navegação

Uma criação tem exatamente uma empresa de destino. Em Todas, se houver apenas uma empresa elegível para criar, usar essa empresa. Se houver várias, exigir escolha explícita antes de validar ou consultar campos dependentes e antes de salvar. Em lista filtrada por empresa, preencher essa empresa quando a pessoa puder criar nela. Quando o escopo atual não permite criar, a ação da tela não deve escolher outra empresa por conta própria. Atalhos globais podem abrir o mesmo fluxo com as opções elegíveis à ação.

Nos novos cadastros de Clientes e Serviços, a visibilidade do campo segue a quantidade de empresas acessíveis. As opções de destino incluem somente empresas com as permissões exigidas para a operação. Se o campo aparecer e houver apenas uma opção elegível, ela já vem selecionada. Com uma única empresa acessível, ocultar o campo e usar essa empresa se a criação for autorizada. Em Serviços, dados cadastrais da empresa e códigos municipais carregam para a empresa escolhida; ao trocar antes de salvar, descartar valores dependentes incompatíveis. A edição de Cliente ou Serviço mantém a empresa do registro, inclusive para reativação, inativação e regras fiscais.

Os modais de detalhe e edição recebem a empresa junto do identificador do registro. Mudanças na lista, na aba ou em respostas de rede não redirecionam uma operação aberta para outra empresa. Uma criação iniciada a partir de um registro existente segue as regras do fluxo de origem, como reunião de uma negociação ou pedido de uma proposta. Preservar as proteções do produto para rascunhos e alterações pendentes.

Menu, rota inicial e atalhos são avaliados pela existência de pelo menos uma empresa apta para a tela ou ação. Toda a combinação de permissões de uma ação é avaliada **na mesma empresa**. A lista de empresas disponíveis para o filtro também respeita as permissões da tela. Abrir uma tela sem nenhuma empresa elegível mantém a orientação de acesso e redirecionamento.

Links diretos de detalhe ou operação, como proposta → pedido, mantêm a identidade do registro e sua empresa de origem. A empresa explícita é validada e não altera a preferência da tela. Um alvo inválido ou ambíguo não abre outro registro. O link Portal → Financeiro abre uma pesquisa pelo código do pedido dentro do filtro próprio do Financeiro. Na primeira visita, busca em **Todas as empresas** autorizadas; se a tela já tiver escolha lembrada, mantém essa escolha. Mudar a empresa ou abrir um pedido no Portal não modifica o filtro do Financeiro, nem temporariamente. Códigos iguais podem retornar mais de um pedido, sem abertura automática de detalhe.

## 5. Financeiro e relatórios consolidados

**Financeiro.** A API ordena e pagina o conjunto autorizado. A lista e o resumo usam o mesmo critério de escopo, busca, datas, formas de pagamento e situação. Os valores somam lançamentos conforme as regras atuais, com recebimentos e estornos na precisão monetária existente. O cálculo de vencimento usa a data local da empresa de cada lançamento. O resumo cobre todos os lançamentos filtrados e independe da página atual. Cada item traz o vínculo necessário para resolver sua empresa e as ações em vista consolidada.

**Relatórios.** Cada assunto reúne registros de todas as empresas elegíveis para aquele relatório e calcula um único resumo. Valores e contagens são agregados segundo a regra de cada assunto. Taxas usam o total do numerador dividido pelo total da base elegível; não se calcula a média das taxas das empresas. Quando a base estiver vazia, preservar a regra atual de exibição. Relatórios de clientes e serviços reúnem os cadastros, inclusive registros que compartilham documento ou código interno entre empresas. Não somar campos sem significado agregado nem deduplicar cadastros de empresas distintas. A apresentação consolida por assunto; esta mudança não acrescenta agrupamento nem coluna por empresa.

Filtros de período respeitam o fuso de cada empresa quando a regra do relatório usa data local. Filtros por entidades, como Cliente e Serviço, só oferecem opções autorizadas e identificam o recurso selecionado no escopo correto. A autorização das opções e valores fornecidos diretamente à API segue as regras atuais de cada campo.

PDF e CSV usam, conforme o formato já disponível para cada assunto, o mesmo conjunto de empresas, filtros e regras de cálculo da consulta. Os limites atuais de exportação se aplicam ao resultado consolidado. Consultar requer as permissões do assunto; exportar exige também a permissão de exportação correspondente em todas as empresas que compõem aquele resultado. Quando alguma empresa consultada não pode ser exportada, informar a indisponibilidade e permitir que a pessoa escolha um escopo exportável. Não reduzir o resultado silenciosamente no arquivo.

## 6. Empresas, Usuários, Nero e suporte

**Empresas e Usuários.** A lista de Empresas define o contexto a partir do item aberto. Usuários resolve a contratação pela titularidade autorizada e lista seus membros e convites com os vínculos de todas as empresas. A seleção de uma empresa em outra tela deixa de interferir nisso. Se o usuário administrar mais de uma contratação, manter seus conjuntos acessíveis e suas operações separadas pela contratação de origem. Cada comando informa a contratação correta e usa as verificações atuais de titularidade. As empresas nas quais a pessoa é apenas convidada não conferem acesso à administração da contratação.

**Nero.** Preservar o formato próprio de seleção de empresa na conversa do WhatsApp, inclusive a troca pedida na conversa e o vencimento após uma hora sem atividade. Preservar o acesso ao pareamento e ao gerenciamento dos vínculos das empresas elegíveis. Cada vínculo ou fluxo de QR Code identifica a empresa antes de uma operação e conserva essa identidade até concluir. Os ajustes técnicos de contexto e navegação necessários à remoção do cabeçalho devem manter essa empresa explícita e autorizada, sem criar outro formato de filtro para o Nero. Parear ou desconectar numa empresa não altera os vínculos das outras. A implementação não pode depender de uma escolha global invisível nem presumir a primeira empresa silenciosamente.

**Suporte.** A ajuda continua acessível. Conversas, dados e ações do suporte que exigem empresa usam a empresa inequívoca do contexto ou um alvo identificado explicitamente antes de consultar, enviar ou executar. Em vista consolidada, o sistema não escolhe a primeira empresa silenciosamente. As conversas e as ações permanecem isoladas pela empresa a que pertencem.

## 7. Contratos e responsabilidades técnicas

- **Estado e interface.** As páginas controlam seu escopo e entregam um valor controlado ao campo Empresa na área de filtros vigente: `FilterPanel` onde presente e busca visível nas telas que adotam esse formato. Um mecanismo compartilhado pode resolver elegibilidade e guardar a preferência por usuário e tela. O layout comum usa o conjunto de acessos para navegação e deixa de escolher o alvo das consultas dos módulos. Perfil, onboarding e tela sem acesso continuam acessíveis no contexto apropriado.
- **Leituras consolidadas.** Reaproveitar as consultas consolidadas de Portal e CRM onde já atendem ao contrato. Usar o padrão de escopo autorizado no servidor, como `companies=all` com `CompanyScopeGuard`, para as novas consultas. O mesmo módulo deve compartilhar as regras de busca, restrições, ordenação e cálculos entre leitura única e consolidada. Autorização específica por relatório continua no domínio de Relatórios. Em Formulários, a gestão usa `forms.access`, exclui os removidos e vincula as contagens por empresa e formulário. A rota de opções do CRM mantém seu contrato.
- **Limites de acesso.** Todas significa todas as empresas autorizadas naquele módulo e consulta, incluindo as distinções de permissão por assunto. Pedir uma empresa sem acesso falha com o erro apropriado. A API não aceita permissões inferidas do cliente e mantém o isolamento por empresa e contratação. A consolidação não trunca o conjunto silenciosamente. Validar a compatibilidade entre limites do guard existente e o número de empresas permitido pelo produto.
- **Operações individuais.** Manter os contratos existentes de leitura individual e escrita com `X-Company-Id`, inclusive os usados por integrações. As consultas consolidadas entregam `companyId` por registro quando necessário para ações ou formatação. As mutações continuam no `CompanyGuard` e nas políticas do módulo, incluindo verificação do próprio recurso, versão e idempotência onde já se aplicam.
- **Paginação e cache.** Escopo efetivo, filtros e ordenação identificam a consulta. O cursor fica vinculado ao conjunto autorizado e às condições da consulta. Uma mudança de escopo, inclusive por perda de permissão, invalida o cursor anterior. Usar cache isolado por sessão e escopo e atualizar as vistas individuais e consolidadas afetadas após gravações. Respostas privadas consolidadas seguem a política de cache das rotas equivalentes. Uma gravação que termina depois da troca do filtro só atualiza os dados do contexto em que foi iniciada.
- **Dados e compatibilidade.** Os vínculos existentes com `companyId` continuam como fonte de verdade. A mudança não pressupõe migração. Qualquer necessidade de ajuste de índice deve partir de medição das consultas e dos índices atuais. Preservar a nova interface do `FilterPanel`, as alterações do projeto e a regra de não fazer commits.

## 8. Riscos e verificação

| Risco | Evidência esperada |
| --- | --- |
| Menu ou rota dependente da primeira empresa | Com a empresa A sem acesso ao módulo e a B autorizada, o menu aparece, a rota abre e sua consulta retorna apenas B. Sem empresa autorizada, a rota aplica a regra de acesso. |
| Vazamento ou operação direcionada à empresa errada | Validar no backend a leitura consolidada, a seleção individual, a revogação de acesso e as mutações usando empresa e registro de origens distintas. Cobrir contas diferentes e usuário que alterna a sessão no mesmo navegador. |
| Totais ou paginação inconsistentes | Usar empresas com lançamentos confirmados, baixas, estornos, pagamentos parciais, vencimentos e códigos de pedido repetidos. Conferir o resumo contra os registros filtrados, paginação sem repetição e cálculo no fuso de cada empresa. |
| Relatório ou arquivo com números divergentes | Comparar tela e exportação dos formatos aplicáveis, com taxas de bases diferentes, cadastros de mesmo documento, data no limite do período e permissão de exportação desigual. |
| Respostas atrasadas ou filtros antigos contaminando a lista | Testar trocar A, B e Todas rapidamente, voltar à tela e recarregar. Verificar independência entre CRM, Agenda e Propostas, reinício da paginação e recálculo das opções dependentes. |
| Criação ou edição com destino implícito | Exercitar uma e várias empresas, permissões diferentes para criar, criação em Todas, filtro singular, preservação do vínculo na edição e posição do campo no modal de cliente. |
| Regressão em fluxos dependentes do cabeçalho | Exercitar fiscal nas duas telas, administração da contratação, links Portal–Financeiro e proposta–pedido, formulário público, pareamento e desconexão do Nero em empresas distintas e suporte com contexto singular e consolidado. No Portal→Financeiro a partir de A, conferir primeira visita em Todas com parcela de A visível e visita com B lembrada mantendo B. Códigos repetidos não abrem detalhe automaticamente. |

Executar os testes apropriados de integração da API e de interface, incluindo navegação por teclado e layout estreito. Medir tempo, volume de requisições e estabilidade das consultas consolidadas com dados representativos e verificar o comportamento do painel em build de produção. As listas devem usar paginação do servidor e evitar fazer uma requisição por empresa no navegador para compor o resultado.

## 9. Critérios de aceite

1. O seletor de empresa do cabeçalho desaparece em todas as telas. Navegação, atalhos, onboarding, perfil e sessões com permissões diferentes entre empresas continuam funcionando.
2. Cada tela da tabela contém o comportamento especificado. Todas abre inicialmente nas consultas consolidadas e a escolha aplicada é lembrada apenas para sua tela. Fiscal sempre opera sobre uma empresa.
3. Financeiro lista os lançamentos do escopo selecionado, exibe a contagem de parcelas filtradas e retorna pela API totais consolidados corretos por Receita e Despesa. Preservar a interface vigente, na qual os cartões de totais foram removidos por trabalho paralelo anterior à Etapa 5. Seu filtro de empresa é independente do Portal, inclusive ao seguir o link de um pedido. Começa em Todas ou mantém sua própria escolha lembrada. O detalhe aberto e as operações mantêm a empresa do lançamento escolhido, inclusive quando o número do pedido também existe em outra empresa.
4. Cada assunto de Relatórios apresenta uma consulta consolidada e seus arquivos disponíveis reproduzem o mesmo escopo autorizado. Taxas, datas e totais são verificáveis com dados de empresas diferentes. A consolidação soma ou reúne os dados conforme o assunto, sem acrescentar divisão por empresa.
5. Clientes e Serviços podem ser consultados em Todas e criados na empresa definida no modal. O cadastro de cliente coloca o campo no lugar solicitado. Cadastros, serviços dependentes e ações de edição seguem a empresa correta.
6. CRM, Agenda, Propostas e Formulários filtram e paginam o conjunto selecionado. Links internos, conversão de proposta e formulários públicos continuam funcionando.
7. Empresas abre cada cadastro pelo item correspondente. Usuários mostra as empresas juntas no contexto da contratação. Nero e suporte mantêm seus recursos com alvo de empresa identificável e autorizado.
8. Resultados individuais e consolidados respeitam as permissões, sem exibir dados de escopos antigos ou conceder ações por uma combinação de permissões de empresas diferentes.

## 10. Suposições e fora do escopo

A seleção lembrada tem duração de sessão da aba no navegador, em linha com o mecanismo atual. As empresas consolidadas são as elegíveis na sessão autenticada para a consulta. O escopo de Usuários segue a contratação, conforme o contrato existente. Estes detalhes tornam o desenho implementável sem alterar as regras de negócio atuais. Nenhuma pergunta de negócio bloqueia esta Spec.

Ficam fora do escopo transferir registros entre empresas, mudar a seleção de empresa nas conversas do Nero, alterar regras de permissões, mudar o cálculo de lançamentos ou emissão fiscal e redesenhar telas para além dos controles e contextos necessários à remoção do seletor do cabeçalho.

Plan correspondente: [[GestãoNF - Filtros de Empresa por Tela - Plan]]. A implementação exige pedido próprio do usuário, conforme [[Fluxo de Desenvolvimento]].
