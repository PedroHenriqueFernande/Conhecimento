# Reestruturação das Instruções Globais — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development ou superpowers:executing-plans. Preservar mudanças alheias. Não fazer commits nem modificar o índice Git.

**Goal:** Integrar os três agentes de software de Claude e Codex ao conhecimento selecionado do Obsidian, com Spec/Plan ativos, recuperação verificável e limites de escrita por papel.

**Architecture:** Um manifesto explícito identifica tarefa, área e documentos; um preparador comum valida e monta o contexto integral. Os adaptadores enriquecem o despacho somente quando o suporte é comprovado; o fallback é bootstrap por leitura integral verificada. Claude e Obsidian são as fontes, e os agentes Codex são gerados.

**Tech Stack:** Python 3.11+, biblioteca padrão, Markdown/YAML, TOML e hooks JSON.

**Spec:** [[Reestruturação das Instruções Globais - Spec]]. Autorização de Pedro: “Pode implementar a spec, por favor.” O pedido autoriza executar este Plan, sem nova confirmação entre tarefas.

## 1. Compatibilidade e preservação

- [x] Fazer backup das duas globais, configurações de hooks, três agentes Claude, arquiteto Codex e sincronizador, com hashes. Local: `C:/Users/pedro/.codex/tmp/global-agents-20261111/backup/`.
- [x] Identificar executáveis já instalados: app Codex `0.167.0-alpha.3.2`; extensão Claude `2.1.322`. Não atualizar versões.
- [ ] Provar SessionStart, PreToolUse/reescrita, identidade de subagente e retomada em sessões isoladas.
- [ ] Registrar capacidades como observadas, não suportadas ou não testadas. Não instalar handlers automáticos cuja cobertura não foi comprovada.

Evidências e fixtures ficam em `C:/Users/pedro/.codex/tmp/global-agents-20261111/`. O teste inicial do Claude atingiu o limite de cinco horas da conta; SessionStart foi observado antes da recusa. Isso não prova comportamento de subagente.

## 2. Preparador compartilhado

**Criar:** `~/.claude/scripts/agent-context.py` e `~/.claude/scripts/tests/test_agent_context.py`.

**Contrato do manifesto:**

```json
{
  "version": 1,
  "task_id": "software-example-001",
  "kind": "software",
  "scope": "backend",
  "project_root": "C:/caminho/do/projeto",
  "documents": ["C:/caminho/do/projeto/AGENTS.md"],
  "spec": {"path": "C:/caminho/do/projeto/docs/spec.md", "state": "approved"},
  "plan": {"path": "C:/caminho/do/projeto/docs/plan.md", "state": "approved"},
  "writable_documents": ["C:/caminho/do/projeto/docs/spec.md", "C:/caminho/do/projeto/docs/plan.md"]
}
```

Estados: `not_created`, `draft`, `approved`. Áreas: `backend`, `frontend`, `full-stack`. Papéis: `arquiteto`, `implementador`, `revisor`. Caminhos relativos são resolvidos a partir do manifesto. Não inferir aprovação nem descobrir documentos por varredura.

**CLI e funções:**

```text
agent-context.py validate --manifest PATH --role ROLE
agent-context.py prepare --manifest PATH --role ROLE --format json
agent-context.py read --manifest PATH --role ROLE --part N
agent-context.py verify --manifest PATH --role ROLE
```

`load_manifest`, `validate_manifest`, `selected_sources`, `build_package`, `read_part` formam a interface importável. O pacote JSON contém tarefa, papel, área, metadados dos documentos (caminho, tamanho, SHA-256), hash do pacote, quantidade de partes e conteúdo integral. Partes têm no máximo 6.000 caracteres, com identificação verificável.

- [ ] Carregar índice → universal → especializações pertinentes → documentação explícita → Spec/Plan ativos existentes.
- [ ] Validar marcadores finais exatos; rejeitar leitura inválida/incompleta com `BASE INCOMPLETA`.
- [ ] Bloquear implementação dependente de Spec/Plan não aprovados, fornecendo diagnóstico `NEEDS_CONTEXT`.
- [ ] Impedir uso de `documents` para carregar Specs/Plans não ativos; no vault, aceitar esses documentos somente em `Specs e Planos/`.
- [ ] Recalcular arquivos em cada recuperação. Isolar duas tarefas no mesmo projeto.
- [ ] Testar seleção integral, erros, aprovação, escape de caminhos, isolamento e mudanças de arquivos entre leituras.

**Verificação:** `python -I -m unittest discover -s C:/Users/pedro/.claude/scripts/tests -p test_agent_context.py -v`.

## 3. Adaptadores e política documental

**Criar:** `~/.claude/hooks/agent-workflow.py` e `~/.claude/scripts/tests/test_agent_workflow.py`.

O hook recebe JSON em stdin e emite somente a resposta JSON do evento. Despachos trazem `AGENT_CONTEXT_MANIFEST: C:/caminho/task-context.json`. A integração reconhece somente os três papéis de software.

**Funções:** `enrich_dispatch(engine, tool_name, tool_input)`, `check_document_edit(role, manifest, paths)`, `check_read_command(role, manifest, command)`, `handle_event(engine, event, payload)`.

- [ ] Preservar os argumentos de despacho, acrescentando contexto ao `prompt`/`message` quando o runtime suportar.
- [ ] Sem suporte comprovado, fornecer instrução inequívoca de bootstrap integral, sem chamá-lo de pré-carga garantida.
- [ ] Arquiteto escreve somente os caminhos exatos de Spec/Plan. Revisor mantém leitura. Resolver symlinks antes da decisão.
- [ ] Shell dos papéis de leitura usa allowlist; negar shell arbitrário, redirecionamento, encadeamento e interpretadores genéricos. Permitir somente a CLI específica de contexto e comandos de leitura reconhecidos.
- [ ] Nunca atribuir papel apenas por cwd ou sessão compartilhada. Sem identidade confiável, registrar limite de enforcement.
- [ ] Recuperação exige reabrir o manifesto e todos os documentos necessários, distinguir passos concluídos/pendentes pelo estado real e invalidar leitura anterior quando arquivos mudarem.
- [ ] Testar adaptadores de ambos os formatos, não alteração de outros agentes, escrita documental, escapes, comandos e duas tarefas simultâneas.

**Verificação:** `python -I -m unittest discover -s C:/Users/pedro/.claude/scripts/tests -p test_agent_workflow.py -v`.

## 4. Agentes, globais e sincronização

**Modificar:** globais Claude/Codex, `~/.claude/agents/{arquiteto,implementador,revisor}.md` e `~/.claude/scripts/sync-agente-codex.py`. **Gerar:** os três TOMLs correspondentes em `~/.codex/agents/`.

- [ ] Reduzir globais à orquestração; preservar software, autorização, Obsidian e exclusão de Specs/Plans de consultas gerais.
- [ ] Acrescentar inicialização/recuperação integral por manifesto aos três papéis; remover especializações incondicionais.
- [ ] Integrar o Brainstorm verdadeiro do Superpowers; localizar a instalação real e não usar a skill community homônima.
- [ ] Arquiteto: Brainstorm → desenho aprovado → Spec → revisão/aprovação → writing-plans → Plan → encerrar.
- [ ] Preservar política Git do implementador e independência do revisor; separar achados de implementação e planejamento.
- [ ] Preservar modelo do arquiteto (`gpt-6.1-sol/high`). Novos papéis Codex herdam o pai.
- [ ] Serializar TOML com segurança e preservar marcadores literais. Executar sincronização duas vezes, conferir validade e idempotência.

## 5. Instalação e integração

**Modificar:** `~/.claude/settings.json` e `~/.codex/hooks.json`, somente após testes pertinentes.

- [ ] Acrescentar somente handlers comprovados, preservando hooks GSD e configurações não relacionadas.
- [ ] Corrigir incompatibilidades de formato encontradas e comprovadas, sem descartar handlers existentes.
- [ ] Usar caminhos absolutos e saída JSON estrita; limitar o efeito aos papéis e tarefas desta integração.
- [ ] Abrir novas sessões de teste. Não afirmar que agentes já em execução receberam as novas definições.

## 6. Verificação final e revisão

- [ ] Executar matriz três papéis × três áreas, verificando início/meio/fim e ausência de base extra.
- [ ] Testar nova sessão, retomada e compactação real quando viável, registrando separadamente simulação e limitações de conta/runtime.
- [ ] Provar o bootstrap integral onde a recuperação automática não puder ser demonstrada.
- [ ] Exercitar o fluxo isolado Brainstorm → Spec → Plan → encerramento, com aprovação explicitamente simulada só para teste.
- [ ] Confirmar código inalterado no teste do Arquiteto e negar escrita fora dos documentos ativos.
- [ ] Confirmar que branding não aciona software e que consulta geral não acessa Specs/Plans.
- [ ] Revisão independente de conformidade com a Spec, seguida de qualidade/segurança; corrigir bloqueios e revisar novamente.
- [ ] Atualizar notas gerais pertinentes com comportamento e limitações; nunca inserir conteúdo destes documentos na carga geral.
- [ ] Entregar evidências precisas. Requisitos sem comprovação permanecem pendentes; não declarar conclusão por existência de arquivos ou testes sintéticos.

## Estado de execução

**INTERROMPIDO e revertido em 11/11/2026, por decisão de Pedro. Não retomar.**

O pedido original era apenas uma alteração de regras:
1. Arquiteto, Implementador e Revisor são exclusivos de software.
2. Specs e Planos ficam só em `Specs e Planos/` e não são consultados, salvo pedido de Pedro ou trabalho na funcionalidade.

Este Plan ampliou o escopo para infraestrutura (manifesto por tarefa, CLI de contexto, hook de escrita, matriz de testes) que não foi pedida. Também removeu a pré-carga das bases, que estava comprovada nos testes.

Situação final:
- **Mantido:** as duas regras, presentes em `~/.claude/CLAUDE.md` e `~/.codex/AGENTS.md`. O escopo de software ficou explícito na descrição do Arquiteto.
- **Restaurado a partir do backup:** os três agentes do Claude (com a pré-carga das bases) e o sincronizador.
- **Arquivado, não instalado:** `agent-context.py`, `agent-workflow.py`, testes, skill `software-agent-context` e os TOMLs de Implementador/Revisor. Estão em `C:/Users/pedro/.claude/arquivo/reestruturacao-gpt-2026-11-11/`, junto com o backup original.
- **Apagado:** `C:/Users/pedro/.codex/tmp/global-agents-20261111/`, que continha cópias de credenciais.
