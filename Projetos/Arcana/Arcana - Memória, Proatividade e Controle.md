---
tipo: nota de projeto
projeto: Arcana
atualizado: 2026-11-12
---

# Arcana - Memória, Proatividade e Controle

Como a [[Arcana]] guarda contexto, quando age por iniciativa própria e quais limites governam suas ações. Conteúdo conceitual: as decisões técnicas de como fazer isso ficam para o [[Arquiteto]].

## Memória e contexto

A Arcana mantém informações úteis sobre projetos, preferências e atividades de Pedro, para dar continuidade ao atendimento sem que ele precise repetir o contexto a cada pedido. Ela distingue três tipos de informação:

| Tipo | O que é | Exemplos |
|---|---|---|
| **Conhecimento permanente** | Informações documentadas, decisões e preferências duradouras. | Notas do Obsidian, decisões de arquitetura, preferências de trabalho de Pedro. |
| **Contexto temporário** | Informações da conversa ou da atividade atual. | "Aquele cliente" mencionado há pouco; o projeto que está sendo discutido agora. |
| **Estado operacional** | O que está em andamento e precisa ser acompanhado. | Tarefas, compromissos, lembretes e operações pendentes. |

**Princípios:**

- Contexto temporário não vira conhecimento permanente sem critério. Preferências e decisões duradouras são registradas de forma explícita.
- O Obsidian continua sendo a base de conhecimento permanente de Pedro. A Arcana **consulta** o vault; escrever nele segue as mesmas regras de autorização que valem hoje para os agentes.
- O estado operacional precisa ser confiável: um lembrete criado não pode se perder, e o estado de uma tarefa precisa refletir a realidade.

## Proatividade

A Arcana acompanha as atividades de Pedro e pode agir por iniciativa própria **dentro das permissões definidas**. Ela não é apenas um chat que responde mensagens.

Exemplos:

- Avisar sobre compromissos próximos.
- Lembrar tarefas pendentes.
- Informar sobre atividades agendadas.
- Comunicar a conclusão ou a falha de operações.
- Apresentar informações relevantes sobre a rotina, quando solicitado ou previamente configurado (por exemplo, um resumo do dia).

A proatividade é **configurável**: Pedro define o que a Arcana pode avisar, por qual canal e com que frequência.

## Confiabilidade e controle

A Arcana executa ações de forma **previsível e controlada**.

- **Divisão de responsabilidades:** a IA compreende o pedido, interpreta o contexto e seleciona a capacidade. A operação concreta é feita por **ferramentas e integrações com regras e permissões definidas**.
- **Solicitado ≠ executado:** a Arcana distingue claramente uma operação pedida de uma operação realmente executada e confirmada. Ela só afirma que algo foi feito quando a ferramenta confirmar o resultado; em caso de falha, informa a falha.
- **Operações simples × ações sensíveis:** operações de baixo risco (consultar a agenda, abrir um aplicativo) podem ser executadas diretamente. Ações sensíveis exigem **confirmação** e, quando aplicável, **autenticação**.
- **Comandos autorizados:** no computador, a Arcana executa somente comandos e automações previamente permitidos.
- **Proteção das informações pessoais:** dados pessoais, credenciais e informações financeiras recebem proteção adequada. Credenciais, tokens e chaves nunca são guardados no Obsidian.

Exemplos de ações que tendem a ser **sensíveis** (a confirmar no desenho técnico): executar comandos no sistema, apagar ou mover arquivos, enviar mensagens em nome de Pedro, consultar dados financeiros e acionar o computador remotamente.

## Responsabilidades gerais

**A Arcana é responsável por:**

- Compreender pedidos em linguagem natural, por texto ou voz.
- Recuperar o contexto necessário (conhecimento, conversa e estado operacional).
- Executar operações por meio das ferramentas permitidas e confirmar o resultado.
- Manter a agenda, os lembretes e as tarefas de Pedro em dia.
- Avisar proativamente dentro das permissões configuradas.
- Encaminhar pedidos de desenvolvimento às ferramentas e aos agentes adequados.

**A Arcana não é responsável por:**

- Substituir os agentes de desenvolvimento ([[Arquiteto]], [[Implementador]], [[Revisor]]) nas funções deles.
- Executar ações sensíveis sem confirmação.
- Tomar decisões em nome de Pedro além do que ele autorizou.
- Atender outras pessoas: o uso é pessoal.
