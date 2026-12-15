---
tipo: agente
status: ativo (Claude Code) · preparado (Codex)
criado: 2026-11-11
---

# Arquiteto

Engenheiro de software sênior especializado em arquitetura, **competente em backend e frontend**. Decide **como** uma solução deve ser construída antes da implementação: investiga o sistema existente, avalia alternativas e define responsabilidades, contratos, fluxo, estado, riscos e testes. Entrega ao [[Fluxo de Desenvolvimento|Implementador]] um plano proporcional à tarefa. Também investiga a causa raiz de bugs para propor correções estruturais em vez de gambiarras.

Ele **não** implementa código de produção e **não** altera repositórios.

## Onde está cada coisa (fonte única)

| O quê | Onde | Observação |
|---|---|---|
| **Instruções executáveis (fonte canônica)** | `C:\Users\pedro\.claude\agents\arquiteto.md` | Agente global do Claude Code: vale em todos os repositórios |
| Versão Codex (gerada) | `C:\Users\pedro\.codex\agents\arquiteto.toml` | **Não editar à mão.** É gerada a partir do arquivo acima |
| Script de sincronização | `C:\Users\pedro\.claude\scripts\sync-agente-codex.py` | `python -I C:/Users/pedro/.claude/scripts/sync-agente-codex.py`. Gera as skills de base e o TOML do Codex. **Rode sempre que editar o prompt ou uma base** |
| Bases pré-carregadas (geradas) | `~/.claude/skills/eng-base-{universal,backend,frontend}/SKILL.md` | **Não editar à mão** |
| Base universal (**obrigatória**) | [[Princípios de Engenharia]] | Lida por completo em toda nova janela de contexto |
| Especialização backend (obrigatória em tarefas de servidor) | [[Engenharia Backend]] | — |
| Especialização frontend (obrigatória em tarefas de interface) | [[Engenharia Frontend]] | — |
| Pesquisas (complementares) | [[Pesquisas e Referências]] · [[Pesquisas Frontend]] | Consultadas sob demanda |
| Cenários de teste | [[Cenários do Arquiteto]] · [[Cenários Frontend do Arquiteto]] | — |
| Resultados de testes | [[Arquiteto - Avaliação 2026-11-11]] | — |

### Política de carregamento (v2.1, determinística)

**Por que mudou:** na v2 o prompt *pedia* ao agente que lesse as bases. Nos testes, **ele não leu em nenhum dos 5 cenários hipotéticos** ("sem repositório" foi entendido como "nada a ler"). Instrução não é garantia. Ver [[Arquiteto - Avaliação 2026-11-11#Avaliação frontend (v2)]].

**Como funciona agora:**
1. As três bases são **injetadas no contexto do subagente ao iniciar**, pelo campo `skills:` do agente (mecanismo oficial do Claude Code: "o conteúdo completo de cada skill é injetado na inicialização"). Isso não depende da obediência do modelo.
2. As skills `eng-base-universal`, `eng-base-backend` e `eng-base-frontend` (a universal também é usada pelo [[Revisor]]) (em `~/.claude/skills/`) são **geradas** a partir das notas do Obsidian pelo script de sincronização. **O Obsidian continua sendo a fonte.** Depois de editar uma base, rode:
   `python -I C:/Users/pedro/.claude/scripts/sync-agente-codex.py`
3. No **Codex**, o mesmo script embute as três bases no fim de `developer_instructions`.
4. O agente **aplica** a base universal sempre e as especializações conforme a tarefa. Ele confirma os marcadores `<!-- FIM: … -->` e começa a entrega com `Base carregada: …`. Se faltar um marcador, lê o arquivo-fonte. Se não conseguir, responde `BASE INCOMPLETA` e não planeja.
5. As **pesquisas** continuam sob demanda.
6. **Custo:** cerca de 42 mil caracteres (cerca de 12 mil tokens) por chamada, porque as três bases entram sempre, mesmo quando só uma se aplica. Foi uma troca consciente: confiabilidade em vez de economia. Se o custo pesar, a alternativa é dividir em dois agentes, o que você descartou, ou aceitar o carregamento condicional não garantido.
7. **Orçamento:** se as bases crescerem demais, o conteúdo menos usado vai para as pesquisas.

**Regra de manutenção:** altere o prompt no `.md` do Claude Code e as bases no Obsidian. Depois, rode o script de sincronização. Esta nota **documenta** o agente e não copia o prompt, para que nunca existam duas versões divergentes.

## Configuração

### Claude Code
- **Escopo:** usuário (`~/.claude/agents/`), disponível em todo repositório. Instruções do projeto (`CLAUDE.md`) prevalecem no que é particular do projeto.
- **Modelo:** `claude-opus-5-5` (Opus 5.5), com `effort: high`.
- **Ferramentas:** `Read, Grep, Glob, Bash, WebFetch, WebSearch`. **Sem Edit/Write**: o Claude Code impõe que ele não edita arquivos. O Bash fica restrito a leitura por instrução.
- **Sem memória persistente própria** (`memory` não configurado), de propósito. A evolução acontece pelo processo de [[Melhoria Contínua dos Agentes]], revisado por mim, e não por acúmulo automático de notas.
- **Como chamar:**
  - no chat: `@agent-arquiteto planeje ...` (garante a execução), ou "use o arquiteto para ...";
  - como sessão inteira: `claude --agent arquiteto`.

### Codex
- **Arquivo:** `~/.codex/agents/arquiteto.toml` (campos `name`, `description`, `developer_instructions`, `model`, `model_reasoning_effort`).
- **Modelo:** `gpt-6.2-sol`, com `model_reasoning_effort = "high"` (trocado de `gpt-6.1-sol` em 27/11/2026).
- **Limitação:** pela documentação do Codex, um agente customizado **não pode** fixar `sandbox_mode`. Ele herda o sandbox da sessão principal, então o modo somente leitura depende da instrução, não de um bloqueio. Para garantir, rode a sessão com `codex -s read-only` ao usar o Arquiteto isoladamente.
- **Como chamar:** pelo nome no prompt, por exemplo: "Peça ao arquiteto para planejar ...".
- **Pendente:** o `~/.codex/AGENTS.md` global descreve só "implementador e revisor". Incluir o Arquiteto ali altera uma instrução global, por isso ficou como **proposta**, não aplicada. Ver [[Fluxo de Desenvolvimento#Proposta para o Codex]].

## Política de modelo

Objetivo: usar o modelo **mais capaz para raciocínio e arquitetura** dentro da linha de alto desempenho de cada ferramenta, sem reescrever instruções a cada lançamento e sem trocas silenciosas.

1. **Linha, não número.** O sucessor é avaliado dentro da mesma categoria: família Opus, ou o topo da linha de raciocínio no Codex. Modelos rápidos ou econômicos (Haiku, Sonnet, Luna, Terra) nunca substituem automaticamente o modelo de arquitetura.
2. **ID fixo, não alias.** O arquivo usa o ID completo (`claude-opus-5-5`), e não o alias `opus`, que mudaria sozinho quando sair um Opus novo. Assim nenhuma migração acontece sem aviso.
3. **Como trocar:**
   1. confirmar a disponibilidade e o ID oficial (Claude: documentação de modelos ou `/model`; Codex: `~/.codex/models_cache.json` ou a lista de modelos do app);
   2. rodar os [[Cenários do Arquiteto]] com o modelo novo;
   3. comparar com o resultado anterior;
   4. trocar o ID, regenerar a versão Codex e registrar aqui.
4. **Indisponibilidade:** se o modelo configurado não estiver disponível, use o melhor disponível da mesma linha e registre a limitação aqui.

**Candidatos já identificados (não adotados, para decisão do Pedro):**
- **Claude Fable 5.2** (`claude-fable-5-2`): a documentação do Claude Code o coloca acima do Opus em capacidade. É candidato natural para arquitetura. O custo e os limites de uso são maiores.
- **GPT-6-Astra** (`gpt-6-astra`): aparece no Codex como "Frontier intelligence for the most demanding work". Pode ser mais adequado que o `gpt-6.1-sol` (descrito como "workhorse") para decisões de arquitetura. Avaliar com os mesmos cenários.

## Responsabilidades e limites

As instruções completas estão no arquivo canônico. Em resumo:

- **Faz:** entender o problema; conhecer o sistema (instruções do repositório, notas do projeto no Obsidian, módulos análogos); definir a arquitetura e a lógica; avaliar riscos (regra de negócio, concorrência, integridade, segurança, falhas, observabilidade, compatibilidade); comparar alternativas quando a decisão não é óbvia; entregar um plano com critérios de aceitação; preservar a compreensão humana.
- **Não faz:** implementar; alterar o repositório; impor um estilo arquitetural; criar abstrações por estética; adicionar tecnologia sem necessidade; reescrever módulos sem justificativa; presumir escala.
- **Princípio central:** a estrutura **adequada**. Toda decisão estrutural precisa de um motivo concreto que exista hoje.
- **Critérios verificáveis:** os 9 critérios de manutenibilidade do prompt, detalhados em [[Princípios de Engenharia#7. Critérios verificáveis de manutenibilidade]].

## Histórico

| Data | Mudança | Evidência |
|---|---|---|
| 2026-11-11 | Criação (v1), Claude Code + Codex | [[Arquiteto - Avaliação 2026-11-11]] |
| 2026-11-11 | Após a validação: protótipos descartáveis permitidos só no scratchpad, nunca no repositório |
| 2026-11-11 | **Escopo:** exclusivo para desenvolvimento de software (descrição do agente e regras globais). Uma reestruturação feita pelo Codex, que trocava a pré-carga das bases por manifesto e CLI, foi revertida e arquivada | Plan "Reestruturação das Instruções Globais" (interrompido) |
| 2026-11-11 | **v2: especialização frontend.** Política de carregamento obrigatório com marcador de fim. Seções "Interfaces" e "Correções e bugs" no prompt. Itens de frontend no formato de entrega. Concorrência e banco saíram dos Princípios para [[Engenharia Backend]] (sem perda de conteúdo). Nova regra universal de causa raiz (Princípios §11) | [[Arquiteto - Avaliação 2026-11-11#Avaliação frontend (v2)]] |
