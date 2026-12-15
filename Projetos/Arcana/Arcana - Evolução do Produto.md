---
tipo: nota de projeto
projeto: Arcana
atualizado: 2026-11-12
---

# Arcana - Evolução do Produto

Visão de longo prazo da [[Arcana]], situação de cada funcionalidade e questões em aberto para as próximas etapas com o [[Arquiteto]].

## Visão de longo prazo

A intenção é evoluir a Arcana **gradualmente**, de uma assistente para tarefas simples até uma **central pessoal inteligente** que conecte o computador, os dispositivos móveis, o conhecimento e as ferramentas de trabalho de Pedro, cada vez mais integrada à rotina.

A ambição é uma experiência semelhante à do Jarvis, mas construída com **funcionalidades reais, integrações disponíveis e desenvolvimento progressivo**. Cada capacidade entra quando puder funcionar de forma confiável, e não como promessa.

## Classificação das funcionalidades

**Situação em 12/11/2026:** nada implementado. A classificação abaixo registra a intenção; ela deve ser revisada à medida que o produto evoluir.

### ✅ Decisões confirmadas

- Assistente de **uso pessoal**, chamada **Arcana**.
- Comunicação por **texto e voz**, com palavra de ativação "Ok, Arcana".
- Uso no **computador e no celular**, com continuidade entre eles.
- **Obsidian** como uma das principais fontes de conhecimento.
- A IA interpreta e escolhe a capacidade; **ferramentas com regras e permissões executam**.
- **Ações sensíveis** exigem confirmação e, quando aplicável, autenticação.
- Distinção explícita entre operação **solicitada** e operação **executada e confirmada**.
- Memória separada em **conhecimento permanente**, **contexto temporário** e **estado operacional**.
- Proatividade somente **dentro das permissões definidas**.
- Os agentes de desenvolvimento mantêm suas funções; a Arcana **coordena e encaminha**.
- Integração com WhatsApp, se adotada, somente por **integração oficial**.
- Evolução **gradual**.

### 📋 Funcionalidades planejadas

| Funcionalidade | Detalhe |
|---|---|
| Conversa por texto | Com contexto preservado entre interações. |
| Conversa por voz | Palavra de ativação e resposta falada. |
| Agenda e compromissos | Registro e consulta, com datas em linguagem natural. |
| Lembretes e notificações | Inclusive notificações proativas. |
| Tarefas | Por projeto ou categoria, com subtarefas e estados pendente/concluída. |
| Consulta ao Obsidian | Recuperação contextual do conhecimento do vault. |
| Projetos de desenvolvimento | Contexto, documentação e tarefas de [[Conta Passos]], [[GestãoNF]], [[PrimeShow]] e próximos. |
| Integração com o Windows | Abrir aplicativos e projetos, localizar arquivos, comandos autorizados, informações do sistema e automações locais. |
| Interface móvel própria | Agenda, tarefas e conversa pelo celular. |
| Proatividade | Avisos de compromissos, pendências e resultado de operações. |

### 🔭 Possibilidades futuras

| Possibilidade | Condição |
|---|---|
| Interface com os agentes de desenvolvimento | Encaminhar pedidos ao Claude Code, ao Codex e aos agentes, preparando o contexto do projeto. |
| WhatsApp | Por integração oficial apropriada. |
| Acionamento remoto do computador | Conforme as possibilidades técnicas e as condições necessárias. |
| Integrações externas | Calendários, notificações, produtividade, pesquisa na internet, ferramentas de desenvolvimento e automações remotas. |
| Integrações financeiras de consulta | Somente quando autorizadas e disponíveis. |

## Questões em aberto

Pontos a definir nas próximas etapas, sem decisão nesta documentação conceitual:

- **Primeira entrega:** qual conjunto mínimo de capacidades inaugura a Arcana (por exemplo, conversa por texto + tarefas + consulta ao Obsidian).
- **Arquitetura e tecnologias:** modelo de IA, reconhecimento e síntese de voz, onde a Arcana roda (local, nuvem ou ambos), armazenamento do estado operacional.
- **Agenda:** usar um calendário existente como fonte da verdade ou manter uma agenda própria.
- **Tarefas:** onde ficam as tarefas e como se relacionam com as notas de projeto do Obsidian.
- **Permissões:** a lista de ações sensíveis e o modo de confirmação em cada canal (voz, texto, celular).
- **Escrita no Obsidian:** se e quando a Arcana poderá registrar informações no vault.
- **Canais móveis:** prioridade entre interface própria e WhatsApp.
- **Identidade:** voz, personalidade, identidade visual e design de interface.

Essas questões serão levadas ao [[Arquiteto]] quando o desenho técnico começar, seguindo o [[Fluxo de Desenvolvimento]].
