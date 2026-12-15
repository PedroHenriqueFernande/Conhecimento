---
tipo: spec
projeto: "[[Arcana]]"
funcionalidade: Finanças pessoais com Pluggy e RLS do banco
status: aprovada
aprovada_em: 2026-11-13
data: 2026-11-13
repositorio: C:\Users\pedro\Documents\GitHub\Arcana
---

# Arcana — Finanças pessoais com Pluggy e RLS — Spec

Base aplicada: [[Princípios de Engenharia]], [[Engenharia Backend]] e [[Engenharia Frontend]].

## 1. Objetivo

Disponibilizar uma tela pessoal de saldo e extrato das contas bancárias em BRL vinculadas pelo acesso gratuito do Meu Pluggy (conector MeuPluggy), tendo o Banco Inter como instituição-alvo. Aplicar Row-Level Security ao módulo financeiro e a todas as tabelas existentes, com credenciais de execução sujeitas às políticas. A aplicação continua organizada como um monólito local de uso pessoal.

Pedro aprovou a visão geral e escolheu a tela de saldo e extrato como primeira interface. Solicitou também RLS para o banco existente. Em 13/11/2026 aprovou esta Spec e solicitou o Plan, conforme [[Fluxo de Desenvolvimento]].

### Requisitos confirmados

- Consultar saldo disponível, entradas, saídas e extrato de qualquer conta bancária pessoal em BRL do item vinculado pelo conector MeuPluggy. O Inter PF é a instituição-alvo; a validação real de 14/11/2026 usou o Nubank (ver Suposições).
- Utilizar o acesso pessoal gratuito da Pluggy.
- Exibir a data de atualização dos dados.
- Importar atualizações disponíveis automaticamente e oferecer uma consulta manual.
- Proteger com RLS os dados financeiros, o AgenteNF e os registros de chamadas de IA.
- Preservar os dados e as regras de negócio existentes durante a migração.

### Limites desta entrega

O escopo de produto é leitura de contas bancárias em BRL. Cartões, investimentos, pagamentos, categorização paga e consultas financeiras pelo chat ficam para funcionalidades próprias. A implementação exige um pedido posterior de Pedro. A orientação anterior de trabalhar sem agentes continua aplicável à elaboração desta documentação.

## 2. Contexto existente e evidências

Arquivos consultados no repositório:

| Arquivo | Situação relevante |
|---|---|
| `compose.yaml` | PostgreSQL 17, banco local na porta 5435, papel inicial `arcana`. |
| `backend/src/db/conexao.ts` | Cliente Postgres.js com pool de cinco conexões e URL padrão usando `arcana`. |
| `backend/src/db/migrar.ts` | Migrações SQL ordenadas, transação e trava consultiva. Histórico em `schema_migracoes`. |
| `backend/src/db/migrar-cli.ts` | Comando de migração usa a mesma configuração de conexão da aplicação. |
| `backend/src/main.ts` | Inicialização executa migrações, reconcilia pesquisas e cria servidor e executor. Mantém uma conexão reservada para impedir duas instâncias. |
| `backend/migracoes/0001_inicial.sql` | Cinco tabelas de negócio, constraints, chaves estrangeiras e índices de unicidade. |
| `backend/migracoes/0002_contatos_ordem.sql` | Ordenação determinística dos contatos. |
| `backend/src/agentenf/consolidacao.ts` | Gravação de lotes usa transação, bloqueio de pesquisa, savepoints e tratamento de unicidade. |
| `backend/src/openai/registro.ts` | Chamadas de IA podem existir antes de receber `pesquisa_id`. |
| `backend/src/agentenf/rotas.ts` | Contratos HTTP existentes e exportação CSV. |
| `backend/src/http/guarda-local.ts` | Restrição de host local e cabeçalhos nas mutações. |
| `backend/src/servidor.ts` | Fastify com HTTPS e registro atual das rotas do AgenteNF. |
| `frontend/src/App.tsx` | A aplicação renderiza diretamente o chat do AgenteNF. |
| `frontend/src/chat/api.ts` | Chamadas relativas ao backend e contratos TypeScript compartilhados. |

Consulta somente de leitura ao PostgreSQL em 13/11/2026 confirmou `arcana` com `rolsuper=true` e `rolbypassrls=true`. As seis tabelas públicas pertencem a esse papel e apresentam `rowsecurity=false`.

As tabelas são `agentenf_pesquisas`, `agentenf_leads`, `agentenf_contatos`, `agentenf_entregas`, `ia_chamadas` e `schema_migracoes`.

A nota principal [[Arcana]] ainda descreve a fase de concepção. O repositório e a consulta ao banco são a referência do estado implementado. Esta entrega registra a divergência sem alterar a nota geral.

## 3. Solução recomendada e decisões

### 3.1 Integração pessoal

O vínculo inicial acontece no Meu Pluggy. Pedro conecta a instituição e conclui a autorização bancária. O Inter é a instituição-alvo; enquanto a Pluggy mantiver seu conector desabilitado, a validação usa o Nubank. No Dashboard, autoriza sua aplicação pelo conector MeuPluggy e recupera o `itemId` correspondente. As credenciais da aplicação e esse identificador configuram o backend.

O cliente usa o SDK oficial `pluggy-sdk`, encapsulado na fronteira de integração. Validação Zod protege os campos efetivamente consumidos. A versão escolhida na implementação precisa disponibilizar a paginação de transações por cursor e ser fixada no lockfile.

A integração consulta `GET /items/{id}`, `GET /accounts?itemId=...` e `GET /v2/transactions?accountId=...`. O saldo vem de `balance` nas contas do tipo `BANK`. A interface consulta os dados importados no PostgreSQL.

### 3.2 Frequência e atualidade

O Meu Pluggy faz a coleta bancária diária. A Arcana verifica o estado da conexão ao iniciar e a cada hora enquanto o backend estiver em execução. Importa quando existir uma atualização ainda não publicada, quando faltar uma primeira importação ou quando Pedro solicitar a busca manual.

A indicação de versão externa combina `lastUpdatedAt`, estado e informações de completude dos produtos. O marcador de importação só avança após a publicação completa. Uma tentativa malsucedida continua elegível para retomada. Metadados ausentes ou inconsistentes geram estado diagnosticável e nova leitura de dados, sem assumir que houve atualização bem-sucedida.

O botão “Buscar dados disponíveis” consulta os dados já disponíveis na Pluggy. Requisições simultâneas compartilham a importação ativa. A tela informa quando a última coleta bancária permanece igual.

Decisão proposta de horário: verificação a cada hora para reduzir o atraso adicional entre a coleta bancária e a importação. Uma consulta apenas diária poderia acrescentar quase outro dia de espera. Webhooks dependem de endereço público e ficam para uma implantação que tenha esse requisito.

### 3.3 Publicação consistente

Cada importação produz uma versão completa das contas e transações disponibilizadas pela conexão. As páginas são gravadas sob o identificador dessa importação. A conexão aponta para a última versão publicada.

Uma transação curta publica a versão apenas após completar as contas e todas as páginas de transações, validar a coleta e confirmar que a conexão externa continua numa versão compatível. A interface lê exclusivamente a versão publicada. As chamadas à Pluggy acontecem fora das transações de publicação.

Essa estrutura permite representar correções e exclusões pela próxima versão completa, inclusive quando o fornecedor muda o identificador de uma transação. A tela apresenta uma única versão por conexão e evita somar versões sobrepostas.

O histórico consultável acompanha a cobertura disponibilizada pela Pluggy. A primeira coleta pode disponibilizar até doze meses, conforme instituição e consentimento. A preservação histórica perpétua de lançamentos retirados da fonte exigiria uma política própria de reconciliação e retenção. A Arcana publica tudo o que a Pluggy expõe para a conta, sem corte próprio de período ou quantidade. Lançamentos que estão no aplicativo do banco e não estão na Pluggy são uma limitação da fonte (sincronização Meu Pluggy/Open Finance); a Arcana não os infere nem complementa.

Decisão de retenção técnica: conservar a versão ativa e a versão publicada anterior, além das versões ainda usadas por uma consulta em andamento. Metadados de tentativas ficam por trinta dias. A limpeza elimina somente versões que já perderam todas essas referências. O histórico financeiro da versão ativa inclui todas as transações retornadas na coleta completa, independentemente da idade.

### 3.4 RLS adequado ao aplicativo pessoal

A identidade de propriedade será o papel autenticado do PostgreSQL. As tabelas de negócio recebem `proprietario_banco name NOT NULL`, com valor padrão derivado de `CURRENT_USER`.

As políticas comparam `proprietario_banco` com `CURRENT_USER`, com `USING` para visibilidade e alterações e `WITH CHECK` para novos valores. A identificação vem da conexão autenticada. Campos recebidos por HTTP e configurações de sessão controladas pela aplicação não determinam o proprietário.

Essa decisão atende à Arcana pessoal, que tem um proprietário operacional. O RLS isola linhas de papéis diferentes com permissões de tabela. O backend autorizado acessa os dados pessoais vinculados ao seu próprio papel. Autenticação de vários usuários no produto exigiria rever esse modelo.

Alternativas avaliadas: um identificador de usuário em variável customizada de sessão acrescentaria contexto mutável e coordenação com o pool sem haver autenticação de usuários no produto. Autenticação multiusuário com JWT mudaria o escopo do aplicativo pessoal.

## 4. Componentes e arquivos

Os caminhos novos abaixo representam a estrutura proposta. O Plan detalhará o conteúdo e os comandos de execução.

| Caminho | Responsabilidade |
|---|---|
| `backend/src/financas/pluggy.ts` | Autenticação, SDK, paginação, validação e tradução dos erros externos. |
| `backend/src/financas/sincronizacao.ts` | Exclusão mútua, coleta completa, estado das tentativas e publicação. |
| `backend/src/financas/dados.ts` | SQL financeiro, consultas de versões e limpeza de versões elegíveis. |
| `backend/src/financas/contratos.ts` | Esquemas de entrada, DTOs e estados do módulo. |
| `backend/src/financas/rotas.ts` | Fronteira HTTP das consultas e da solicitação de sincronização. |
| `backend/src/db/seguranca.ts` | Verificação das propriedades do papel e da cobertura RLS exigida na inicialização. |
| `backend/migracoes/0003_rls_existente.sql` | Propriedade, políticas, constraints e grants do banco existente. |
| `backend/migracoes/0004_financas_pluggy.sql` | Estrutura financeira com RLS e grants explícitos. |
| `backend/scripts/preparar-banco.mjs` | Provisionamento administrativo idempotente de papéis e propriedade de objetos existentes, separado das migrações normais. |
| `frontend/src/financas/Financas.tsx` | Estado da página, seleção de conta, filtros, carregamento e ação de sincronização. |
| `frontend/src/financas/Extrato.tsx` | Tabela acessível de transações e paginação. |
| `frontend/src/financas/api.ts` | Cliente HTTP financeiro com cancelamento das consultas. |

Arquivos existentes envolvidos são `config.ts`, `db/conexao.ts`, `db/migrar-cli.ts`, `main.ts`, `servidor.ts`, `frontend/src/App.tsx`, os manifests, `.gitignore`, os exemplos de ambiente e `CLAUDE.md`. As duas migrações já aplicadas permanecem como histórico. Os módulos do AgenteNF só recebem adaptações exigidas por constraints, inicialização e permissões.

Reutilizam-se Postgres.js, Fastify, Zod, CSS e contratos compartilhados. O SDK da Pluggy é a dependência de integração. Conversão monetária usa aritmética decimal exata na fronteira e no banco, com uma biblioteca decimal caso necessária para consumir os números entregues pelo SDK sem cálculos binários.

## 5. Fluxos, identidade e erros

### 5.1 Inicialização e migrações

O servidor abre apenas a conexão de execução restrita. Antes de reconciliar pesquisas ou iniciar jobs, verifica migrações esperadas, identidade, propriedade, permissões e RLS. Incompatibilidade encerra a inicialização com diagnóstico e comando de recuperação.

Migrações usam um processo próprio e suas credenciais. O comando raiz `npm run dev` coordena esse processo antes dos serviços, preservando uma entrada de desenvolvimento simples. O processo servidor carrega somente o ambiente de execução. A inicialização direta do backend exige banco atualizado e mostra instrução de migração caso necessário.

A trava existente de instância continua protegendo a reconciliação do AgenteNF e é adquirida antes da verificação do esquema. O migrador tenta adquirir a trava consultiva `491874`, em modo transacional, dentro da transação de migração. Se houver um backend ativo com essa trava, a migração termina com instrução de encerrar a instância. Isso impede modificar o esquema enquanto o processo antigo ainda grava dados. A trava transacional de migrações `491873` continua serializando migradores.

A verificação inicial e os jobs precisam caber no pool sem manter transações abertas durante chamadas de rede. Conexões reservadas e timers são liberados no encerramento.

### 5.2 Importação e recuperação

A solicitação manual ou o agendador verifica se já existe importação ativa para o proprietário e a conexão. Uma restrição de unicidade e uma aquisição atômica no PostgreSQL garantem exclusão mútua.

O coletor valida a autorização, lê contas bancárias em BRL e percorre a paginação de todas as transações de cada conta. A primeira versão representa a cobertura real recebida. Cada página pertence a uma tentativa identificada e permanece invisível ao usuário até a publicação.

A publicação exige coleta terminada, produtos necessários completos e marcadores externos compatíveis antes e depois da coleta. Se houver mudança durante a leitura, a tentativa é descartada e há uma nova coleta limitada. Mudança persistente preserva a versão anterior e agenda nova tentativa.

Contas ou transações inesperadamente vazias após uma versão com dados exigem validação adicional do consentimento e da completude. A ausência de evidência suficiente produz `dados_incompletos` e preserva a versão publicada. Um saldo bancário igual a zero continua sendo um valor válido.

No reinício, tentativas interrompidas são encerradas e ficam disponíveis para nova coleta. A nova tentativa começa uma versão própria. Uma falha depois da publicação não desfaz a versão publicada. A limpeza é idempotente.

### 5.3 Autorização e reconexão

Valida-se `consentExpiresAt` e o estado da conexão em cada verificação. Expiração ou revogação mantém o último dado local identificado como desatualizado e orienta a renovação. O acesso da aplicação ao Meu Pluggy tem sua própria validade de um ano e é separado do consentimento bancário.

O `itemId` precisa ser guardado na configuração, pois a listagem global de itens está indisponível nesse acesso pessoal. Depois de uma reconexão, o novo identificador é validado antes da ativação. A versão anterior fica preservada para recuperação. A interface usa a conexão ativa do proprietário, seja qual for a instituição vinculada no Meu Pluggy, e reinicia a seleção de conta quando a identidade dessa conexão muda.

Uma troca de `itemId` inicia uma nova conexão lógica. A aplicação não combina automaticamente extratos sobrepostos de conexões diferentes. Isso evita duplicatas em reconexões que alteram os identificadores do fornecedor.

### 5.4 Falhas externas

Timeout por chamada de trinta segundos, até três tentativas totais para leituras idempotentes em falhas temporárias e backoff exponencial com jitter. `429` respeita `Retry-After`. Uma falha de autenticação permite renovar a chave uma vez. Credenciais inválidas ou autorização expirada exigem correção e suspendem retentativas repetitivas.

Existe prazo global de dez minutos por tentativa de importação. Ao atingir esse prazo, a tentativa é encerrada com diagnóstico e preserva a última versão válida. Esses limites são decisões operacionais propostas para o uso pessoal e serão configuráveis no backend.

Logs registram identificador da tentativa, etapa, duração, quantidade e código de falha. Credenciais, tokens, CPF, nome do titular, descrição do extrato e saldos ficam fora dos logs.

## 6. Contratos e banco

### 6.1 Papéis e credenciais

| Papel | Responsabilidade e privilégios |
|---|---|
| `arcana` | Administração inicial do cluster e provisionamento. A aplicação deixa de usar essa credencial. |
| `arcana_migrador` | Login de migração, proprietário dos objetos da aplicação, `NOSUPERUSER`, `NOBYPASSRLS`, sem criação de papéis ou bancos. Pode administrar o esquema e aplicar migrações. |
| `arcana_app` | Login de execução, `NOSUPERUSER`, `NOBYPASSRLS`, `NOCREATEDB`, `NOCREATEROLE`, sem propriedade de objetos nem associação ao papel migrador. Recebe os privilégios DML necessários. |

O provisionamento usa autorização administrativa para criar os dois papéis, transferir os objetos existentes e ajustar privilégios do esquema. Sua execução é explícita e idempotente. Senhas são fornecidas por configuração protegida e transmitidas por mecanismo próprio de parâmetros, sem argumentos visíveis em linha de comando ou arquivos versionados.

`DATABASE_URL` é obrigatório no ambiente de execução e aponta para `arcana_app`. A URL padrão com superusuário é removida. As migrações recebem uma URL própria de `backend/.env.migracoes`, carregada apenas pelo comando correspondente. Esse arquivo fica expressamente ignorado pelo Git. O exemplo versionado contém somente nomes e valores ilustrativos.

O papel de execução recebe acesso ao banco e ao esquema e DML por tabela conforme a necessidade. Não recebe `TRUNCATE`, DDL, concessão de permissões ou privilégios administrativos. Os grants padrão públicos do esquema são revisados. Novas tabelas só entram no runtime após políticas e grants explícitos.

### 6.2 Cobertura RLS

Todas as tabelas atuais e as quatro tabelas financeiras usam `ENABLE ROW LEVEL SECURITY` e `FORCE ROW LEVEL SECURITY`.

Nas tabelas de negócio, a regra lógica do papel de execução é `proprietario_banco = CURRENT_USER`, aplicada explicitamente em `USING` e `WITH CHECK`. Uma política administrativa específica permite ao papel migrador tratar dados nas migrações. Os grants de tabela continuam necessários. As políticas de propriedade também permitem testar um segundo papel restrito com linhas próprias, sem modificar o papel usado em produção.

`schema_migracoes` contém metadados de implantação e recebe políticas próprias. O migrador pode ler e gravar o histórico. O runtime recebe somente leitura para a verificação de compatibilidade. Esta tabela técnica não recebe proprietário por linha.

Superusuários e papéis com `BYPASSRLS` mantêm as capacidades administrativas do PostgreSQL. A proteção prevista é comprovada por conexões reais de `arcana_app` e de um segundo papel restrito, e não por consultas feitas com a conexão administrativa.

### 6.3 Adaptação dos dados existentes

As cinco tabelas de negócio existentes recebem `proprietario_banco`. O preenchimento dos registros atuais usa explicitamente `arcana_app`, inclusive nas chamadas de IA com `pesquisa_id` nulo. A nova coluna torna-se obrigatória depois da validação do preenchimento e dos relacionamentos.

Chaves estrangeiras passam a incluir a propriedade para impedir vínculos entre linhas de proprietários diferentes. Isso cobre pesquisas anteriores, pesquisa de origem do lead, contato do lead, entregas de pesquisa e lead, e vínculo opcional da chamada de IA com pesquisa. Identificadores e conteúdos atuais são preservados.

As unicidades de negócio passam a considerar o proprietário, incluindo chave da solicitação, CNPJ, chave de nome, tipo/valor de contato e uma pesquisa em execução. Os tratamentos de conflito e nomes de constraints referidos no código são compatibilizados com essa mudança. A unicidade das entregas e a ordem determinística dos contatos continuam verificáveis.

O corte exige interromper o backend antigo após suas operações em andamento terminarem. O resultado da migração deve comparar contagens e integridade antes e depois, permitir a leitura de todos os dados de Pedro pelo papel restrito e confirmar a rejeição do proprietário incorreto. Um backup completo e sua recuperação fazem parte da validação do corte. A recuperação usa o caminho administrativo e restaura um conjunto consistente de dados, esquema e configuração.

### 6.4 Modelo financeiro

Todas as tabelas financeiras têm `proprietario_banco`, chaves estrangeiras com propriedade e índices que atendem às consultas da tela.

| Tabela | Dados e invariantes |
|---|---|
| `financas_conexoes` | ID local, `itemId`, estado, metadados de coleta, expiração, última verificação e referência à importação publicada. Uma conexão ativa por proprietário, seja qual for a instituição. |
| `financas_importacoes` | ID da versão, conexão, origem manual ou agendada, estado, marcadores externos, início, término, quantidades e código de erro. Uma tentativa ativa por proprietário e conexão. |
| `financas_contas` | Importação, ID externo da conta, nome de exibição, identificação mascarada, tipo, moeda e saldo. Unicidade por proprietário, importação e conta externa. |
| `financas_transacoes` | Importação, conta externa, ID da transação, `providerId` opcional, data, descrição, direção, estado, moeda e valor. Unicidade por proprietário, importação, conta e transação externa. |

A referência da conexão à versão publicada precisa apontar para uma importação da própria conexão e do mesmo proprietário. A transação deve referenciar uma conta da mesma versão e do mesmo proprietário.

Valores BRL são persistidos como `numeric(20,2)` e enviados no JSON como strings decimais. Totais são calculados no PostgreSQL com aritmética decimal. A conversão do valor externo valida finitude, precisão e escala, com regra decimal centralizada. Quando o SDK entregar um `number`, sua representação decimal deve produzir centavos inteiros dentro da faixa segura de representação. Um montante fora dessa faixa é rejeitado como dado inválido, preservando a última versão válida. Nenhum total financeiro usa soma de ponto flutuante JavaScript.

O saldo disponível é o valor informado pela conta na coleta. Entradas e saídas são movimentos bancários efetivados segundo `CREDIT` e `DEBIT`, usando magnitude monetária normalizada. Transferências são movimentos, sem inferir receita tributável ou despesa econômica. Pendências são mostradas com seu estado e não compõem os totais efetivados.

Datas temporais usam `timestamptz`. Períodos de consulta e apresentação usam `America/Sao_Paulo`. Datas fornecidas exclusivamente como dia de calendário preservam esse dia. Timestamps são convertidos conforme seu fuso e validados com casos de fronteira de dia e mês.

### 6.5 API interna

| Operação | Contrato |
|---|---|
| `GET /api/financas/estado` | Configuração disponível, estado da conexão, última verificação, coleta externa, importação publicada, tentativa ativa e ação necessária. |
| `GET /api/financas/contas` | Contas bancárias da versão publicada, seus IDs, nomes, identificação mascarada e moeda. |
| `GET /api/financas/extrato` | Recebe conta, datas e cursor. Retorna saldo, totais, pendências, lançamentos, cobertura, próxima página e ID da importação. |
| `POST /api/financas/sincronizacoes` | Corpo vazio validado e cabeçalhos locais existentes. Retorna `202` com a tentativa criada ou já em andamento. |

As consultas retornam `200`, validam UUIDs, datas e cursores e usam `404` para recursos indisponíveis ao proprietário. Uma solicitação manual sem configuração utilizável retorna `409` com `financas_nao_configuradas`, coerente com o estado exibido. A paginação local tem cinquenta registros e ordenação determinística por data e identificador. O cursor inclui versão, conta, período e posição, validados pelo backend.

Saldo, totais e primeira página são lidos num mesmo retrato consistente do PostgreSQL. Se uma nova versão for publicada durante a paginação, a API responde `409` com `extrato_atualizado` e a interface recarrega a primeira página. A limpeza não invalida uma transação de leitura já iniciada.

Estados do módulo distinguem `nao_configurado`, `aguardando_primeira_importacao`, `pronto`, `sincronizando`, `autorizacao_necessaria`, `dados_incompletos` e `falha_temporaria`. A existência de dados anteriores é uma propriedade independente do estado da conexão. Configuração parcial é informada como indisponível, sem impedir o funcionamento do AgenteNF.

As respostas financeiras usam `Cache-Control: no-store`. A interface não persiste extratos ou credenciais no armazenamento do navegador. A identificação de proprietário fica fora dos parâmetros públicos.

### 6.6 Interface

`App` é dono da seleção entre AgenteNF e Finanças. A navegação usa links locais simples, com endereço próprio para cada tela. O componente do chat continua montado durante a alternância para preservar conversa e operações em andamento.

`Financas` é dono de conta selecionada, período, cursor, resultado e estado da ação manual. A seleção inicial de período é o mês atual. Os valores totais vêm do backend. `Extrato` recebe dados e callbacks e cuida da representação da tabela e da paginação.

Consultas usam cancelamento ao trocar conta ou período e ao sair da tela. Respostas antigas não substituem a seleção mais recente. Cliques repetidos na sincronização convergem para a mesma tentativa. O estado de conexão é atualizado somente enquanto a tela estiver aberta, com intervalo de cinco segundos durante uma importação e trinta segundos em repouso. Esse polling é da API local.

São usados `select`, inputs de data, botões, tabela com cabeçalhos, foco visível e mensagens de estado acessíveis. Conta sem movimentos, filtro sem resultados, primeira coleta e falha recebem estados distintos. O saldo aparece com a data da coleta, separado do período do extrato.

A estilização segue o CSS existente. A tela usa paginação para limitar o DOM. Movimento é restrito a feedback simples de estado, respeitando movimento reduzido. Performance será verificada em build, com rede lenta e CPU a 4×, observando interação com filtros, ausência de saltos relevantes e execução de tarefas longas.

## 7. Riscos e mitigação

| Risco | Tratamento previsto |
|---|---|
| RLS habilitado com runtime privilegiado | Login separado, inspeção de atributos, propriedade e permissões no startup, testes com credenciais restritas. |
| Linha inacessível após preenchimento incorreto | Proprietário explícito dos dados antigos, contagens e consultas de caracterização após o corte. |
| Relação entre proprietários | FKs compostas com propriedade e teste de inserção e atualização de vínculos. |
| Unicidade global interferindo na propriedade | Unicidades de negócio por proprietário e testes dos conflitos existentes. |
| Migração executada pelo servidor | Processo e credenciais separados, verificação de versão no runtime. |
| Importação incompleta ou conexão instável | Versões de importação e publicação atômica após validação. |
| Transação removida ou recriada | Nova versão completa sem somar cópias da versão anterior. |
| Reconexão com IDs novos | Validação explícita do novo item, uma conexão ativa e versões independentes. |
| Consentimento expirado com listas vazias | Validação da autorização, preservação da versão publicada e indicação de renovação. |
| Falha silenciosa com dado antigo | Data de coleta, data de importação, erro sanitizado e estado visível. |
| Backend desligado | Coleta do Meu Pluggy segue sua agenda, e a Arcana verifica atualizações na próxima inicialização. |
| Credenciais ou extrato em logs | Redação de erros e logs mínimos sem valores ou conteúdo financeiro. |
| Filtros e páginas de versões diferentes | Snapshot de leitura e cursor vinculado à versão. |

RLS é uma camada de autorização de linhas no banco. A implantação continua limitada ao computador de Pedro, com HTTPS e host local. Pessoas ou processos com a credencial de execução têm a identidade de banco da Arcana. Administração do cluster e autenticação remota são fronteiras de confiança próprias.

## 8. Estratégia de testes

Os testes de banco usam uma instância descartável PostgreSQL 17 com credenciais reais. Não usam o banco pessoal como fixture. Dados sintéticos incluem dois proprietários e recursos relacionados de cada um.

1. Demonstrar leitura e escrita das próprias linhas, ocultação das demais e rejeição de inserção ou transferência de propriedade em todas as tabelas de negócio.
2. Demonstrar rejeição de referências cruzadas, inclusive `ia_chamadas` sem pesquisa e seu vínculo posterior.
3. Demonstrar negação de `TRUNCATE`, DDL, alteração de políticas e mudança para papel administrativo pelo runtime.
4. Inspecionar RLS, FORCE, owner, políticas e grants de todas as tabelas, incluindo metadados de migração.
5. Migrar uma fixture no formato atual e comprovar preservação de dados, ordem de contatos, unicidades, lotes, cancelamento, reconciliação, custos e exportação CSV.
6. Verificar falha de inicialização com superusuário, `BYPASSRLS`, propriedade indevida ou esquema incompleto.
7. Simular mais de quinhentas transações, paginação, cursor repetido, falha intermediária, publicação interrompida, importações simultâneas e reinício.
8. Simular dados corrigidos, excluídos, recriados, ausência inesperada de dados, saldo zero e autorização expirada.
9. Validar montantes decimais, direções, pendências, limites de dia/mês e consistência de saldo e extrato por versão.
10. Validar UI com conta/período trocados rapidamente, cancelamento de consultas, clique duplo, nova publicação entre páginas, teclado, rede lenta e estados de configuração.

Typecheck e build existentes continuam como verificações de integração. Os testes financeiros usam cliente Pluggy substituível e respostas sintéticas. Uma verificação real de leitura depende de um item autorizado pelo conector MeuPluggy e da configuração local, sem registrar credenciais ou extratos nos relatórios.

## 9. Critérios de aceitação

- Pedro consegue abrir Finanças, selecionar uma conta bancária em BRL do item vinculado pelo conector MeuPluggy e consultar saldo e extrato de um período, com valores que correspondem à coleta exibida no Meu Pluggy.
- Saldo e registros exibidos correspondem à mesma versão publicada e têm data de coleta visível.
- Entradas e saídas usam somente movimentos efetivados e aritmética decimal exata.
- Todas as páginas externas são coletadas antes da publicação e a repetição não duplica movimentos na tela.
- Uma falha intermediária mantém a última versão utilizável e apresenta seu estado.
- O agendador verifica a conexão a cada hora e ao iniciar. A ação manual converge com a tentativa já ativa.
- Autorização expirada e configuração ausente têm estados claros.
- O runtime usa exclusivamente `arcana_app`, com atributos e grants verificados.
- As seis tabelas existentes e as quatro financeiras possuem RLS e FORCE com políticas adequadas à sua responsabilidade.
- Os dados antigos ficam acessíveis a Pedro e os testes demonstram isolamento entre proprietários com conexões restritas.
- As referências entre entidades respeitam o proprietário e o comportamento existente do AgenteNF passa nas verificações.
- As credenciais de migração são carregadas somente pelo processo próprio e os arquivos privados ficam fora do Git.
- A migração pode ser validada e recuperada a partir de backup sem perda ou mistura de versões.

## 11. Decisões arquiteturais registradas

### Papéis separados e RLS por identidade PostgreSQL

O contexto é um banco local com runtime superusuário e uma aplicação pessoal. A decisão é usar papel de execução restrito, proprietário por linha derivado da identidade PostgreSQL, FORCE RLS e migrações em processo separado. A consequência é uma proteção verificável contra acesso de outros papéis restritos e a necessidade de provisionar credenciais e adaptar o legado. A ampliação para vários usuários humanos exige uma decisão de autenticação própria.

### Versões completas de importação

A fonte permite mudanças e exclusões, e o ambiente local favorece polling. A decisão é publicar versões completas com troca atômica de referência. A consequência é uma estrutura simples de consulta e recuperação, com armazenamento temporário duplicado e coleta proporcional ao histórico disponibilizado. A alternativa de webhooks com merges incrementais pressupõe infraestrutura pública e tratamento de eventos que a primeira versão não demanda.

Estas decisões ficam nesta Spec. Sua aprovação permite detalhar o Plan, sem criar documentos adicionais no vault ou modificar o banco nesta etapa.

## Suposições e decisões propostas para revisão

- Há um único usuário humano, Pedro, e um único papel de execução para seus dados.
- O escopo inicial cobre qualquer conta bancária (BANK) em BRL do item configurado, vinculado pelo conector MeuPluggy (id 200). A aplicação não tem tratamento específico por instituição.
- Verificação horária, período inicial no mês atual, páginas locais de cinquenta registros e limites de retentativa são decisões técnicas propostas.
- A tela acompanha o histórico que a fonte disponibiliza. A retenção de versões técnicas é definida em 3.3.
- Instituição validada em 14/11/2026: Nubank, por decisão de Pedro, porque a Pluggy desabilitou temporariamente o conector do Inter. Item UPDATED/SUCCESS, com consentimento até 14/11/2027. A leitura real, o corte de RLS e o POST concorrente foram verificados. A comparação visual de valores, a queda de rede durante a coleta e o leitor de tela seguem pendentes com Pedro.
- Cobertura observada: a Pluggy expôs 100 transações da conta, de 25/11/2025 a 08/09/2026, todas coletadas. Lacunas em relação ao aplicativo do banco pertencem à fonte (ver 3.3).
- Pendência: repetir a leitura real e a comparação com o Inter quando a Pluggy reabilitar o conector.
- As decisões sobre identidade RLS, migração e publicação de versões foram aprovadas com esta Spec em 13/11/2026.

## Perguntas em aberto

A conexão bancária real foi validada com o Nubank em 14/11/2026 (ver Suposições). A comparação com o Inter depende de a Pluggy reabilitar o conector. A Spec está aprovada para elaboração do Plan.

## Referências oficiais

- Regras de acesso pessoal e autorização — https://docs.pluggy.ai/pt/docs/guides/meu-pluggy-personal-use
- Guia do Meu Pluggy e cobertura do Inter — https://meu.pluggy.ai/api-guide
- Ciclo de conexão e atualização diária — https://docs.pluggy.ai/en/docs/connections/item
- Autenticação da API — https://docs.pluggy.ai/en/reference/authentication
- Contas e campo de saldo — https://docs.pluggy.ai/en/docs/products/accounts
- Transações e mudanças de identificadores — https://docs.pluggy.ai/en/docs/products/transactions
- Paginação por cursor — https://docs.pluggy.ai/en/reference/transaction/transactions-list-by-cursor
- SDK Node oficial — https://github.com/pluggyai/pluggy-node
- Políticas RLS do PostgreSQL 17 — https://www.postgresql.org/docs/17/ddl-rowsecurity.html
- Atributos de papéis — https://www.postgresql.org/docs/17/role-attributes.html

