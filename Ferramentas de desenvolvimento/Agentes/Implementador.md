---
tipo: agente
status: ativo (Claude Code e Codex)
atualizado: 2026-11-11
---

# Implementador

Executa a implementação das etapas de uma **Spec e de um Plan aprovados**: escreve código e testes, roda as verificações e corrige os achados do [[Revisor]]. As decisões de engenharia já vêm consolidadas pelo [[Arquiteto]], e ele **não reabre arquitetura**. Exclusivo para desenvolvimento de software.

## Onde está cada coisa (fonte única)

| O quê | Onde | Observação |
|---|---|---|
| **Instruções executáveis (fonte canônica)** | `C:\Users\pedro\.claude\agents\implementador.md` | Agente global do Claude Code |
| Versão Codex (gerada) | `C:\Users\pedro\.codex\agents\implementador.toml` | **Não editar à mão.** Rode `python -I C:/Users/pedro/.claude/scripts/sync-agente-codex.py` |
| Fluxo com os outros agentes | [[Fluxo de Desenvolvimento]] | — |
| Resultados de testes | [[Arquiteto - Avaliação 2026-11-11#Validação do fluxo de implementação]] | — |

## Configuração

### Claude Code
- **Modelo:** `claude-sonnet-5-5` (Sonnet 5.5), `effort: high`. ID completo, não alias, para que nenhuma troca aconteça sem aviso.
- **Ferramentas:** todas (precisa escrever código e rodar comandos).
- **Conhecimento:** **nenhuma base pré-carregada**, de propósito. Ele usa só o necessário à execução:
  1. as próprias instruções;
  2. a Spec aprovada;
  3. o Plan;
  4. as instruções e convenções do repositório;
  5. o código da etapa.
- **Como chamar:** a sessão principal o aciona no fluxo `subagent-driven-development` quando você pede para implementar um plano. Manualmente: `@agent-implementador`.

### Codex
- `~/.codex/agents/implementador.toml`, gerado. **Sem `model` fixo:** herda o modelo da sessão Codex. Sonnet é um modelo da Anthropic e não tem equivalente direto no Codex, então não inventei um.
- As regras de Git e de escopo valem por instrução, porque o Codex não permite fixar o sandbox no agente.

## Responsabilidades e limites

- **Inicialização e retomada:**
  - lê a Spec e o Plan **por completo**, a partir de caminhos explícitos no pedido; se houver ambiguidade, responde `NEEDS_CONTEXT`;
  - lê as convenções do repositório e o código da etapa;
  - confronta `git status`/`git diff` e o progresso registrado com o código real, e retoma do estado real.
- **Execução:** identifica as tarefas e dependências, investiga o código existente, implementa conforme o Plan e escreve os testes do comportamento (TDD quando a tarefa pedir). Roda testes e verificações com o resultado colado, registra o progresso (no mecanismo do projeto ou nos checkboxes do Plan) e entrega à sessão principal, que aciona o Revisor.
- **Correções:** corrige a causa apontada pelo Revisor, acrescenta o teste de regressão e responde a cada achado (corrigido ou contestado com evidência).
- **Para e reporta** quando uma inconsistência exige nova decisão de arquitetura (`NEEDS_CONTEXT`/`BLOCKED`).
- **Regras fixas preservadas:** português; **nunca** `git add/commit/mv/stash/reset/checkout/push`; não imprime segredos; não toca fora do escopo; sem gambiarras não justificadas.
- **Relatório:** `DONE` | `DONE_WITH_CONCERNS` | `BLOCKED` | `NEEDS_CONTEXT`, o que implementou por tarefa, testes com o resultado, arquivos alterados, progresso, divergências.

## Política de modelo

A mesma do [[Arquiteto#Política de modelo]]: vale a **linha, não o número**. O sucessor é o próximo Sonnet de mesma categoria, avaliado antes nos cenários de teste. A troca é feita pelo ID completo e registrada aqui.

## Histórico

| Data | Mudança |
|---|---|
| (antes) | Versão original: segue o plano, sem commits, TDD, estados de relatório |
| 2026-11-11 | Modelo fixado em `claude-sonnet-5-5`. Inicialização e retomada por Spec e Plan, escopo de software, fluxo de execução e correções, versão Codex gerada |
| 2026-11-11 | Após a validação: marcar `[x]` no Plan passou a ser permitido (única edição na Spec/Plan) |
