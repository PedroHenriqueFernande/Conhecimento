---
tipo: processo
atualizado: 2026-11-11
---

# Fluxo de Desenvolvimento

**Arquiteto → Implementador → Revisor**, proporcional ao risco. Os três agentes são exclusivos de desenvolvimento de software.

## Os agentes

| Agente | Papel | Claude Code | Codex | Conhecimento carregado |
|---|---|---|---|---|
| [[Arquiteto]] | Decide **como** construir: Brainstorm → Spec → Plan, e encerra | `~/.claude/agents/arquiteto.md` · Opus 5.5 · high · só leitura | `~/.codex/agents/arquiteto.toml` · gpt-6.1-sol | Princípios + Backend + Frontend (pré-carga) |
| [[Implementador]] | Executa as etapas da Spec e do Plan aprovados, com testes. Não faz commit | `~/.claude/agents/implementador.md` · Sonnet 5.5 · high | `~/.codex/agents/implementador.toml` · modelo da sessão | Só Spec, Plan, repositório e código da etapa |
| [[Revisor]] | Valida de forma independente: testes reais, bugs, regras de negócio, lacunas de planejamento. Só leitura | `~/.claude/agents/revisor.md` · Opus 5.5 · high | `~/.codex/agents/revisor.toml` · modelo da sessão | Princípios (pré-carga) + Backend/Frontend sob demanda |

As versões Codex são geradas a partir das do Claude por `~/.claude/scripts/sync-agente-codex.py`.

## Fluxo de arquitetura: Brainstorm → Spec → Plan

Vale para pedidos de **arquitetar** funcionalidade, módulo, sistema ou mudança de **software**. Pedidos de outras áreas não acionam o Arquiteto.

| Etapa | Sessão principal | Arquiteto |
|---|---|---|
| 1. Brainstorm | Conduz `superpowers:brainstorming` com o Pedro e repassa as perguntas | Investiga o sistema e propõe 2 a 3 abordagens com recomendação |
| 2. Spec | Salva o arquivo e pede a aprovação do Pedro | Escreve a Spec (o quê e o porquê) depois do desenho aprovado |
| 3. Plan | Informa a aprovação e o caminho da Spec, e salva o Plan | Escreve o Plan no formato de `superpowers:writing-plans` |
| 4. Fim | Encerra. Implementar exige pedido próprio | Entrega o Plan e para |

**Por que a sessão principal conduz:** o Brainstorm é uma conversa com o Pedro (perguntas e aprovações), e o Arquiteto roda como subagente, sem diálogo direto. Ele continua somente leitura, e quem grava os documentos é a sessão principal.

**Onde salvar:**
- **Specs e Plans:** no Obsidian, em `Specs e Planos/`, com nome `<Projeto> - <Funcionalidade> - Spec.md` / `- Plan.md`. Fora eles, só entra no vault o que o Pedro pedir explicitamente. A pasta não é consultada fora da funcionalidade ativa ou sem pedido do Pedro.
- **Todo o resto** (código, testes, scripts, protótipos): sempre na pasta do projeto, nunca no vault.

## Fluxo de implementação

Quando o Pedro pede para implementar um plano, a sessão principal usa `superpowers:subagent-driven-development` (ou `executing-plans`) com os nossos agentes. O **Implementador** faz o papel de implementer. O **Revisor** faz as duas revisões da skill (conformidade e qualidade) numa só passagem por etapa, o que economiza uma chamada.

1. **Etapas:** as tarefas do Plan são agrupadas em etapas coerentes, conforme a complexidade e o risco.
2. **Delegação:** cada acionamento informa os caminhos da Spec e do Plan, a etapa, o repositório, os comandos de teste e, para o Revisor, a pasta scratchpad. Os subagentes não veem a conversa.
3. **Ciclo por etapa:**
   ```
   Implementador ──etapa──▶ Revisor (automático)
         ▲                      │
         └──achados de Implementação──┘   (o mesmo Revisor revisa de novo)
   Arquiteto ◀──achados de Planejamento── Revisor
   ```
   A etapa só avança com **✅ Aprovado**.
4. **Lacuna de planejamento:** o Arquiteto complementa a decisão e atualiza a Spec ou o Plan, que a sessão principal salva. Se a decisão mudar requisitos de negócio, o Pedro confirma antes.
5. **Revisão final integrada** da funcionalidade inteira e **resultado consolidado** ao Pedro: etapas, achados e correções, testes executados e riscos remanescentes.

### Economia de contexto

- **Claude Code:** dentro da mesma funcionalidade, o Revisor, o Implementador (nas correções da etapa) e o Arquiteto (nas lacunas) são **retomados** com `SendMessage`, em vez de recriados. A retomada mantém o histórico completo e reaproveita o cache de prompt da primeira execução (documentação oficial dos subagentes).
- **Cache do Revisor:** o Revisor usa `experimental.cacheTtl: 1h`, para o cache sobreviver entre ciclos de revisão espaçados. O Claude Code ignora essa opção quando a assinatura está consumindo créditos de uso.
- **Contexto do Arquiteto:** não é compartilhado com os outros agentes, porque cada subagente tem contexto isolado. O que passa de um para o outro são a **Spec e o Plan**. Por isso o Implementador não carrega as bases de engenharia.
- **Codex:** as correções e re-revisões vão para a **mesma thread** do agente. A documentação do Codex não garante reaproveitamento de cache.
- Agentes novos só quando muda a funcionalidade ou quando o contexto do agente fica grande demais.

## Quando usar cada nível

| Nível | Exemplos | Fluxo |
|---|---|---|
| **Trivial** | Texto, estilo, renomear, ajuste de 1 arquivo sem regra | Implementação direta e verificação (testes/lint) |
| **Pequeno** | Endpoint simples, campo novo sem regra crítica | Plano curto do Arquiteto (ou do agente principal) → implementação → revisão leve |
| **Moderado** | Módulo com regras, persistência e validações | **Arquiteto → Implementador → Revisor** |
| **Crítico** | Dinheiro, dados pessoais, concorrência, migrações irreversíveis, autenticação | Arquiteto (com ADR, se a decisão for difícil de reverter) → Implementador → Revisor → **revisão humana do plano e do resultado** |

## Classificação dos achados do Revisor

- **Implementação** (o código não segue a Spec ou o Plan, bug, teste faltando): volta ao **Implementador** e é revisado de novo.
- **Planejamento** (a Spec ou o Plan ignoraram um risco ou um requisito, ou levam a um resultado errado): volta ao **Arquiteto**, que reavalia a decisão de origem, e não só o sintoma.

## Sugestões de evolução (ainda não aplicadas)

1. **Registro de decisões:** quando o Arquiteto sugerir um ADR, salvar a decisão no repositório (`docs/adr/`) e resumir em `Projetos/<Projeto> - Decisões Técnicas`.
2. **Fitness functions por projeto:** transformar critérios repetidos em verificações automáticas (regras de dependência entre módulos, teste de concorrência, varredura de segredos) em vez de mais texto no prompt.
