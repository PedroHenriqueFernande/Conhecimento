---
tipo: nota de projeto
projeto: Arcana
atualizado: 2026-11-12
---

# Arcana - Capacidades e Exemplos de Uso

Capacidades previstas para a [[Arcana]], com exemplos de pedidos. Tudo aqui é **conceito**: nada está implementado. A situação de cada item segue a legenda abaixo e está consolidada em [[Arcana - Evolução do Produto#Classificação das funcionalidades]].

**Legenda:** ✅ decisão confirmada · 📋 funcionalidade planejada · 🔭 possibilidade futura

## 1. Comunicação por voz e texto

A comunicação natural é uma característica central. Pedro deve poder interagir pelo computador e pelo celular.

### Voz 📋

- Ativação por palavra-chave: **"Ok, Arcana."** ✅
- Resposta por voz quando esse modo estiver disponível.

Exemplos:

- "Arcana, quais são meus compromissos de hoje?"
- "Arcana, me lembre de revisar o Conta Passos amanhã."
- "Arcana, abra o VS Code."
- "Arcana, quais tarefas estão pendentes na Arcana?"
- "Arcana, procure informações sobre determinado assunto."

### Texto 📋

- Conversa por mensagens, para consultas e comandos sem usar a voz.
- A experiência preserva o contexto das interações e permite continuar uma atividade iniciada antes.

## 2. Integração com o computador (Windows) 📋

A Arcana atua como assistente do próprio computador.

| Ação | Exemplo |
|---|---|
| Abrir aplicativos instalados | "Arcana, abra o Spotify." |
| Iniciar o VS Code e abrir projetos | "Arcana, abra o projeto Conta Passos no VS Code." |
| Localizar arquivos e pastas | "Arcana, onde está a apresentação da PrimeShow?" |
| Executar comandos autorizados | Somente comandos previamente permitidos. |
| Consultar informações do sistema | "Arcana, quanto espaço livre tenho no disco?" |
| Organizar o ambiente de trabalho | Preparar as janelas e ferramentas de um projeto. |
| Acionar automações locais | Disparar rotinas configuradas no computador. |

- **Acionamento remoto do computador** 🔭: ligar ou acionar o computador à distância, conforme as possibilidades técnicas e as condições necessárias.
- Operações simples são executadas diretamente. **Ações sensíveis exigem confirmação e permissão** ✅ (ver [[Arcana - Memória, Proatividade e Controle#Confiabilidade e controle]]).

## 3. Organização pessoal 📋

### Agenda e compromissos

Registrar e consultar reuniões, consultas, eventos, compromissos pessoais e profissionais e datas importantes. A Arcana compreende datas e horários em linguagem natural.

- "Arcana, marque uma reunião com o João para sexta-feira às 15 horas."
- "Arcana, o que tenho na agenda amanhã à tarde?"

### Lembretes e notificações

Lembrar compromissos e tarefas importantes, inclusive com **notificações proativas** quando algo exigir atenção.

- "Arcana, me lembre amanhã às 9 horas de verificar o pagamento daquele cliente."

### Tarefas e atividades

Listas de tarefas por **projeto ou categoria**, com **subtarefas** e estados simples (**pendente** e **concluída**). A organização é prática, direta e focada na execução.

- "Arcana, crie uma tarefa no projeto PrimeShow para revisar o módulo de prospecção."
- "Arcana, marque como concluída a revisão do Conta Passos."

## 4. Integração com o Obsidian 📋

O Obsidian, segundo cérebro de Pedro (vault `Desenvolvimento`), é uma das **principais fontes de conhecimento** da Arcana ✅. Ela localiza os documentos relevantes, compreende o conteúdo e usa essas informações nas respostas e nas operações.

- "Arcana, me explique como funciona o Conta Passos."
- "Arcana, o que já definimos sobre o CRM da GestãoNF?"
- "Arcana, quais são as próximas funcionalidades previstas no PrimeShow?"
- "Arcana, procure minhas anotações sobre RAG."

A recuperação é **contextual** e aproveita a organização existente do vault: [[Pedro]] como contexto pessoal, `Projetos/` com uma nota principal por projeto e notas irmãs, e `Ferramentas de desenvolvimento/` com o conhecimento de engenharia. O objetivo é usar o conhecimento que Pedro constrói continuamente, sem que ele precise repetir o contexto.

## 5. Integração com os projetos de desenvolvimento 📋

A Arcana conhece os projetos documentados no Obsidian e ajuda a acompanhar suas atividades:

- [[Conta Passos]]
- [[GestãoNF]]
- [[PrimeShow]]
- Outros projetos que forem adicionados a `Projetos/`.

Exemplos:

- "Arcana, quais são as tarefas pendentes da GestãoNF?"
- "Arcana, abra o projeto Conta Passos no VS Code."
- "Arcana, encontre a documentação da funcionalidade de pagamentos."

## 6. Integração com os agentes de desenvolvimento 🔭

Futuramente, a Arcana poderá ser a interface de comunicação com o ambiente de desenvolvimento assistido por IA: Claude Code, Codex, Obsidian e os agentes [[Arquiteto]], [[Implementador]] e [[Revisor]].

- "Arcana, abra o projeto GestãoNF e prepare uma solicitação para arquitetar o novo módulo."

Fluxo conceitual: localizar o projeto → consultar sua documentação → abrir as ferramentas → encaminhar a solicitação ao agente adequado.

**Limite** ✅: os agentes continuam responsáveis por suas funções, conforme o [[Fluxo de Desenvolvimento]]. A Arcana coordena e encaminha; ela não arquiteta, implementa nem revisa código no lugar deles.

## 7. WhatsApp e dispositivos móveis

Uso da Arcana longe do computador, com **continuidade entre computador e celular** ✅.

- **WhatsApp** 🔭: solicitar tarefas, consultar compromissos e receber notificações pelo celular, usando uma **integração oficial** apropriada ✅ (requisito da proposta, caso seja adotada).
- **Interface móvel própria** 📋: consultar a agenda, gerenciar tarefas e conversar com a assistente.

## 8. Integrações externas 🔭

A Arcana deve ser preparada conceitualmente para trabalhar com serviços externos que ampliem suas capacidades conforme a necessidade:

- Calendários.
- Serviços de notificações.
- Aplicativos de produtividade.
- Ferramentas de desenvolvimento.
- Pesquisa na internet.
- Integrações financeiras **de consulta**, quando autorizadas e disponíveis.
- Automações locais e remotas.

Cada integração entra com suas próprias regras de permissão e de proteção de dados (ver [[Arcana - Memória, Proatividade e Controle]]).
