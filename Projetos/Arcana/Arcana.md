---
tipo: projeto
proprietario: Pedro Henrique
autoria: própria (uso pessoal)
status: concepção (documentação conceitual, sem implementação)
repositorio: C:\Users\pedro\Documents\GitHub\Arcana
atualizado: 2026-11-12
---

# Arcana

> "Ok, Arcana."

Assistente pessoal inteligente de [[Pedro]], inspirada no conceito do Jarvis. A Arcana deve compreender pedidos em linguagem natural, por texto ou voz, consultar o contexto necessário e **executar ações reais**: organizar a rotina, acompanhar compromissos, consultar o conhecimento do Obsidian e interagir com o computador e com as ferramentas de trabalho.

Ela vai além de responder perguntas: **realiza tarefas, acompanha compromissos, consulta informações e interage com o ambiente digital**.

## Propósito

- Reunir numa única interface de conversa as pequenas operações que hoje exigem navegar por vários aplicativos.
- Usar o conhecimento que está sendo construído continuamente neste vault (projetos, decisões, estudos) no dia a dia.
- Acompanhar a rotina de forma ativa (lembrar, avisar, informar), e não apenas responder quando chamada.
- Ser a central de interação com o ambiente de desenvolvimento assistido por IA (Claude Code, Codex e os agentes).

É um projeto de **uso pessoal**, desenvolvido inicialmente para as necessidades do próprio Pedro. Não é um produto comercial.

## Conceito central

A Arcana se apoia em quatro capacidades fundamentais:

| Capacidade | O que significa |
|---|---|
| **Compreensão** | Entender o que é pedido em linguagem cotidiana, inclusive datas e horários expressos naturalmente ("sexta às 15h", "amanhã às 9"). |
| **Conhecimento** | Consultar informações relevantes sobre Pedro, seus projetos e suas atividades, principalmente no Obsidian. |
| **Execução** | Usar ferramentas e integrações para realizar ações concretas, dentro de regras e permissões definidas. |
| **Acompanhamento** | Manter o controle de tarefas, compromissos, lembretes e operações pendentes, e avisar quando algo exigir atenção. |

**Como funciona, em conceito:** Pedro faz um pedido → a Arcana interpreta a intenção e identifica o contexto → seleciona a capacidade adequada → a ferramenta executa a operação → a Arcana confirma o que foi **de fato executado** (ou informa a falha).

A IA é responsável pela compreensão, pela interpretação do contexto e pela escolha da capacidade. **As operações concretas acontecem em ferramentas com regras e permissões próprias**, e não por decisão livre do modelo. Ver [[Arcana - Memória, Proatividade e Controle]].

## Nomes que não se confundem

- **Arcana:** assistente pessoal de Pedro. Uso próprio.
- **Nero:** assistente do [[GestãoNF]], usado pelos clientes da plataforma pelo WhatsApp. Não faz parte da Arcana. A experiência do Nero (assistente que opera um sistema por linguagem natural) pode servir de referência, mas são produtos separados.
- **Arquiteto, Implementador e Revisor:** agentes de desenvolvimento ([[Fluxo de Desenvolvimento]]). A Arcana poderá encaminhar pedidos a eles, mas não assume suas funções.

## Estado atual (12/11/2026)

- **Fase:** concepção. Esta documentação registra apenas o conceito teórico do produto.
- **Repositório:** `C:\Users\pedro\Documents\GitHub\Arcana`, criado e ainda sem código.
- **Fora do escopo desta etapa:** arquitetura técnica detalhada, escolha de tecnologias, identidade visual, design de interface e planejamento de implementação. Serão tratados em etapas posteriores, com o [[Arquiteto]].
- A documentação será atualizada conforme as funcionalidades forem implementadas. Quando a nota e o código divergirem, o código é a verdade atual.

## Documentação

1. [[Arcana - Capacidades e Exemplos de Uso]]: voz e texto, computador, agenda, lembretes, tarefas, Obsidian, projetos, agentes de desenvolvimento, WhatsApp e celular, integrações externas.
2. [[Arcana - Memória, Proatividade e Controle]]: tipos de memória e contexto, proatividade, confiabilidade, permissões e responsabilidades gerais.
3. [[Arcana - Evolução do Produto]]: visão de longo prazo, classificação entre decisões confirmadas, funcionalidades planejadas e possibilidades futuras, e as questões em aberto.

## Decisões confirmadas (resumo)

- Uso pessoal, para as necessidades de Pedro.
- Interação por **texto e voz**, com palavra de ativação ("Ok, Arcana").
- Uso no **computador e no celular**, com continuidade entre os dois.
- O **Obsidian** é uma das principais fontes de conhecimento.
- A IA interpreta; **ferramentas com regras e permissões executam**.
- Ações sensíveis exigem confirmação, permissão e, quando aplicável, autenticação.
- A Arcana distingue sempre uma operação **solicitada** de uma operação **executada e confirmada**.
- Os agentes de desenvolvimento mantêm suas funções; a Arcana atua como central de interação e coordenação.
- Evolução **gradual**, com funcionalidades reais e integrações disponíveis.

A classificação completa está em [[Arcana - Evolução do Produto#Classificação das funcionalidades]].
