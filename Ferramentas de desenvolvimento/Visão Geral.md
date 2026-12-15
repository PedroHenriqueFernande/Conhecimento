---
tipo: índice
atualizado: 2026-11-11
---

# Ferramentas de desenvolvimento

Base da minha **engenharia de software assistida por IA**: agentes, princípios, pesquisas e processos. O objetivo é construir sistemas sólidos, seguros e, principalmente, **compreensíveis e mantíveis por pessoas que não participaram da criação**, e não apenas produzir código rápido.

Contexto pessoal: [[Pedro]]. Projetos (`Projetos/`): [[Conta Passos]], [[GestãoNF]], [[PrimeShow]] e [[Arcana]] (assistente pessoal, em concepção).

## Mapa

| Pasta             | Conteúdo                                                                                                                                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Agentes/`        | [[Arquiteto]] (Opus 5.5), [[Implementador]] (Sonnet 5.5) e [[Revisor]] (Opus 5.5): o que cada um faz, onde está configurado, o conhecimento que carrega e o histórico. Como trabalham juntos: [[Fluxo de Desenvolvimento]]. |
| `Conhecimento/`   | **Obrigatórios:** [[Princípios de Engenharia]] (universal), `Backend/` [[Engenharia Backend]], `Frontend/` [[Engenharia Frontend]]. **Complementares:** [[Pesquisas e Referências]] e [[Pesquisas Frontend]]                |
| `Processos/`      | [[Fluxo de Desenvolvimento]] (Arquiteto → Implementador → Revisor) e [[Melhoria Contínua dos Agentes]]                                                                                                                      |
| `Avaliações/`     | [[Cenários do Arquiteto]], [[Cenários Frontend do Arquiteto]] e os resultados: [[Arquiteto - Avaliação 2026-11-11]]                                                                                                         |
| `Specs e Planos/` | Specs e Plans separados do conhecimento geral. Consultar somente por solicitação de Pedro ou quando forem os documentos ativos da funcionalidade em trabalho.                                                               |

**Escopo dos agentes atuais:** Arquiteto, Implementador e Revisor são agentes de desenvolvimento de software. Pedidos de branding e de outras áreas não acionam esse fluxo automaticamente. Os agentes operacionais (suporte, QA e secretário geral, no OpenBot) ficam fora desta pasta, em [[Funcionários OpenBot]].

**Consulta do conhecimento:** não percorrer, listar, pesquisar nem pré-carregar `Specs e Planos/` em consultas gerais ao vault. A presença desta pasta no índice não autoriza abrir seus documentos. Na funcionalidade ativa, consultar somente a Spec e o Plan pertinentes, inclusive após compactação.

## Onde vive cada tipo de informação

- **Obsidian (aqui):** intenção, decisões, conhecimento e resultados de avaliação. É legível por humanos e pelos agentes.
- **`~/.claude/agents/` e `~/.codex/agents/`:** as instruções **executáveis** dos agentes, no formato oficial de cada ferramenta. O arquivo do Claude Code é a fonte canônica. O do Codex é gerado a partir dele por `~/.claude/scripts/sync-agente-codex.py`.
- **Repositórios:** `CLAUDE.md`/`AGENTS.md` com as particularidades de cada projeto, e ADRs em `docs/`.
- **Nunca no Obsidian:** credenciais, tokens, chaves ou dados pessoais de clientes.

## Status (11/11/2026)

- [x] Pesquisa de fundamentos e de IA aplicada
- [x] Princípios de engenharia consolidados
- [x] Agente Arquiteto no Claude Code (ativo e testado)
- [x] Arquiteto no Codex: arquivo criado e validado
- [ ] Testar o Arquiteto dentro do Codex (bloqueado pelo limite de uso da conta em 11/11)
- [x] Especialização frontend (v2) e carregamento determinístico das bases (v2.1), testados em 6 cenários frontend
- [ ] Avaliação humana do plano da sidebar do GestãoNF (cenário FA)
- [ ] Rubrica mais discriminante na próxima avaliação
- [ ] Decidir as propostas pendentes: atualizar o `AGENTS.md` global do Codex, integrar o Revisor ao plano do Arquiteto, avaliar Fable 5.2 e GPT-6-Astra
