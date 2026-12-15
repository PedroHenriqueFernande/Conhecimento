---
tipo: processo
atualizado: 2026-11-11
---

# Melhoria Contínua dos Agentes

Objetivo: **melhoria mensurável de qualidade, não prompts cada vez maiores.**

## Quando um erro se repete

Responda antes de mudar qualquer instrução:

1. **Causa:** o que exatamente deu errado? Cole a evidência (saída do agente, arquivo:linha).
2. **Origem:** foi falha do **modelo**, do **contexto** (faltou informação, nota desatualizada), da **instrução** (ambígua, ausente, conflitante) ou da **implementação**?
3. **Permanência:** o problema justifica uma regra permanente ou foi um caso isolado?
4. **Escopo:** a regra vale para **todos os projetos** (prompt global) ou para **um projeto** (`CLAUDE.md`/`AGENTS.md` do repositório, ou a nota do projeto no Obsidian)?
5. **Verificação automática:** dá para garantir com teste, lint, hook ou permissão em vez de texto? *Regra sem exceção vai para ferramenta, não para prompt* (documentação do Claude Code).
6. **Conflito:** a nova instrução contradiz ou duplica outra já existente?

## Onde cada tipo de correção mora

| Tipo | Lugar |
|---|---|
| Princípio universal de engenharia | Prompt do agente (se for essencial) ou [[Princípios de Engenharia]] (se for referência) |
| Particularidade de um projeto | `CLAUDE.md`/`AGENTS.md` do repositório ou `Projetos/<Projeto>/` no Obsidian |
| Procedimento repetível e especializado | Skill (só quando houver benefício concreto, como um procedimento longo usado com frequência) |
| Regra que não pode ter exceção | Hook, permissão ou teste automatizado |
| Contexto que faltou | Nota do projeto no Obsidian |

## Como validar uma mudança no prompt

1. Rode os [[Cenários do Arquiteto]] **antes** e **depois** da mudança (os resultados de referência estão em [[Arquiteto - Avaliação 2026-11-11]]).
2. Compare pelos critérios objetivos de cada cenário, não pela impressão.
3. Só mantenha a mudança se ela melhorar algum critério sem piorar outro.
4. Registre no histórico da nota do agente: o que mudou, por quê e a evidência.

## Casos registrados

| Data | Problema | Origem | Correção | Evidência |
|---|---|---|---|---|
| 2026-11-11 | O Arquiteto não lia a base obrigatória em tarefas sem repositório | Instrução fazendo o papel de um mecanismo | Pré-carga via `skills:` (determinística) | [[Arquiteto - Avaliação 2026-11-11#Avaliação frontend (v2)]] |
| 2026-11-11 | A regra de easing da base contrariava a preferência do Pedro | Conhecimento (a base estava incompleta) | Frontend §3.3 ajustado | Cenário FA |
| 2026-11-11 | Gabarito de teste errado (meu) | Verificação incompleta do avaliador | Gabarito corrigido. Gabarito também exige verificação completa | Cenário FA |
| 2026-11-11 | Revisor omitia a classificação e a linha de base | Instrução pouco explícita | Cabeçalho obrigatório. **Hook adiado:** só se o texto falhar de novo | [[Arquiteto - Avaliação 2026-11-11#Validação do fluxo de implementação]] |
| 2026-11-11 | Veredito do Revisor inconsistente entre execuções | Faltava regra de calibração | Regra de severidade e bloqueio | idem |
| 2026-11-11 | Implementador não registrava progresso | Conflito entre "não tocar fora do escopo" e "marcar o Plan" | Exceção explícita para marcar `[x]` | idem |

## Higiene

- **Orçamento:** o prompt do Arquiteto deve continuar enxuto. Se uma adição aumentar o tamanho, procure o que pode sair.
- **Revisão trimestral:** reler o prompt e remover regras que não estão mais sendo violadas ou que viraram verificação automática.
- **Ênfase:** não use CAIXA ALTA nem "IMPORTANTE" para forçar regras. Se a regra é ignorada, o arquivo está longo demais ou ela pertence a uma ferramenta.
