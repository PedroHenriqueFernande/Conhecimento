---
tipo: conhecimento
atualizado: 2026-11-11
---

# Pesquisas e Referências

Fontes que fundamentam [[Princípios de Engenharia]], [[Engenharia Backend]] e o agente [[Arquiteto]]. Pesquisa feita em 11/11/2026. As fontes de frontend estão em [[Pesquisas Frontend]].

**Regra:** cada fonte indica o tipo (estudo empírico, revisão, documentação oficial, opinião de praticante) e o que foi **verificado** nesta pesquisa. Vídeos e opiniões não valem o mesmo que estudos. Nenhuma referência foi inventada. Onde não consegui ler o texto completo, isso está dito.

---

## A. IA aplicada ao desenvolvimento

### Echoes of AI: Investigating the Downstream Effects of AI Assistants on Software Maintainability
- **Autores:** Markus Borg, Dave Hewett, Nadim Hagatulah, Noric Couderc, Emma Söderberg, Donald Graham, Uttam Kini, Dave Farley
- **Onde:** preprint arXiv 2507.00788 (jul. 2025, registrado no ICSME 2025); versão revisada por pares em *Empirical Software Engineering* 31(6), 2026
- **Links:** https://arxiv.org/abs/2507.00788 · https://doi.org/10.1007/s10664-026-10889-1
- **Tipo:** experimento controlado em duas fases, com 151 participantes (95% profissionais)
- **Conclusões:** na fase 1, a IA reduziu o tempo de conclusão em 30,7% na mediana (cerca de 55,9% para usuários habituais). Na fase 2, outras pessoas evoluíram o código **sem IA** e não houve diferença significativa de tempo nem de qualidade (CodeHealth). Os autores não viram sinais de piora da manutenibilidade *no escopo das tarefas e medidas*.
- **Limitações:** tarefa delimitada numa aplicação Java, efeitos "pequenos e muito incertos" (análise bayesiana). Os próprios autores indicam *code bloat* e **dívida cognitiva** como riscos a investigar.
- **Aplicação:** mostra que a IA, sozinha, não condena a manutenibilidade. O risco está no processo. Isso justifica investir em plano, revisão e critérios, e não em proibir a IA.

### Human-Written vs. AI-Generated Code: A Large-Scale Study of Defects, Vulnerabilities, and Complexity
- **Autores:** Domenico Cotroneo, Cristina Improta, Pietro Liguori
- **Onde:** IEEE ISSRE 2025 · arXiv 2508.21634 (ago. 2025)
- **Links:** https://doi.org/10.1109/ISSRE66568.2025.00035 · https://arxiv.org/abs/2508.21634
- **Tipo:** estudo empírico, mais de 500 mil amostras em Python e Java (humano × ChatGPT, DeepSeek-Coder, Qwen-Coder), com defeitos classificados por ODC e vulnerabilidades por CWE
- **Conclusões:** o código de IA é estruturalmente **mais simples e mais repetitivo**, com mais construções não usadas e artefatos de debug hardcoded, além de **mais vulnerabilidades de alto risco**. O código humano tem mais problemas de manutenibilidade estrutural.
- **Limitações:** só li o resumo (o PDF não pôde ser extraído), então não confirmei as CWEs específicas nem se as amostras são funções isoladas.
- **Aplicação:** a revisão precisa procurar código morto, debug esquecido, segredos e injeção. Código simples não é sinônimo de código seguro.

### Faster Code, Deeper Debt? A Multivocal Literature Review on Technical Debt and Its Early Signs in LLM-Assisted Software Development
- **Autores:** Ramtin Ehsani, Shriya Rawal, Yuanfang Cai, Preetha Chatterjee (Drexel University)
- **Onde:** arXiv 2606.14796 (jun. 2026). O DOI 10.1145/3820165 indicado no pedido aponta para a versão ACM (TOSEM).
- **Link:** https://arxiv.org/abs/2606.14796
- **Tipo:** revisão multivocal com 104 fontes (31 formais e 73 de literatura cinzenta)
- **Conclusões:** os LLMs **amplificam dívidas tradicionais** (de código, de design e de documentação) e introduzem novas: dívida de governança, de *fast-integration* (integrar sem validar), de prompt, de dados, ética e de proveniência. Também não há benchmarks nem métricas específicas para dívida em código de LLM.
- **Limitações:** a maior parte das fontes é literatura cinzenta. Preprints foram excluídos. Li só parte do texto (a seção de mitigação não foi extraída).
- **Aplicação:** registrar decisões e prompts (contra a dívida de prompt e de intenção) e não integrar código sem validação.

### Speed at the Cost of Quality: How Cursor AI Increases Short-Term Velocity and Long-Term Complexity in Open-Source Projects
- **Autores:** Hao He et al. (Carnegie Mellon)
- **Onde:** MSR 2026 · arXiv 2511.04427
- **Link:** https://arxiv.org/abs/2511.04427
- **Tipo:** diferenças-em-diferenças com 807 repositórios que adotaram o Cursor e 1.380 de controle
- **Conclusões:** aumento de velocidade grande, mas **transitório** (some depois de cerca de 2 meses). **Aumento persistente** de warnings de análise estática (cerca de 30%) e de complexidade (cerca de 41%), que segundo os autores contribui para a desaceleração posterior.
- **Limitações:** a adoção foi inferida por arquivos de configuração do Cursor e os projetos são open source.
- **Aplicação:** é a evidência mais direta de "rápido agora, caro depois". Justifica um gate de qualidade (lint, complexidade e revisão) a cada entrega.

### Measuring the Impact of Early-2025 AI on Experienced Open-Source Developer Productivity
- **Autor:** METR · arXiv 2507.09089 (jul. 2025)
- **Link:** https://arxiv.org/abs/2507.09089
- **Tipo:** RCT com 16 desenvolvedores experientes e 246 tarefas em projetos maduros que eles conheciam bem
- **Conclusões:** com IA permitida, levaram **19% mais tempo**, embora acreditassem ter ficado cerca de 20% mais rápidos.
- **Limitações:** amostra pequena, ferramentas do início de 2025, poucas horas de experiência com a ferramenta. Os próprios autores não generalizam o resultado para modelos futuros.
- **Aplicação:** a percepção de produtividade não é evidência. É preciso medir.

### From Technical Debt to Cognitive and Intent Debt: Rethinking Software Health in the Age of AI
- **Autora:** Margaret-Anne Storey (University of Victoria) · arXiv 2603.22106 (mar. 2026), mais o post "Cognitive debt" de 09/02/2026
- **Links:** https://arxiv.org/abs/2603.22106 · https://margaretstorey.com/blog/2026/02/09/cognitive-debt/
- **Tipo:** artigo conceitual (modelo de três dívidas), sem validação empírica
- **Conclusões:** há três dívidas. A **técnica** está no código. A **cognitiva** é a erosão do entendimento compartilhado da equipe. A **de intenção** é a falta de objetivos, restrições e justificativas explícitos. A IA tende a deslocar o risco para as duas últimas.
- **Limitações:** proposta conceitual. A própria autora trata a medição como questão em aberto.
- **Aplicação:** é a base do requisito "preservar a compreensão humana". ADRs, notas no Obsidian e planos explicáveis atacam a dívida de intenção. A revisão humana e a leitura dos planos atacam a dívida cognitiva.

### State of AI-assisted Software Development 2025
- **Instituição:** DORA (Google Cloud) · https://dora.dev/research/2025/dora-report/
- **Tipo:** pesquisa por questionário com profissionais (relatório anual)
- **Conclusões verificadas:** a IA atua como **amplificador** das forças e fraquezas da organização. O maior retorno vem do sistema organizacional, não da ferramenta. Há um companion, o *DORA AI Capabilities Model*, com sete capacidades.
- **Limitações:** a página não trazia tamanho de amostra nem números, e não li o relatório completo (PDF). Não cito números dele.
- **Aplicação:** a qualidade dos agentes depende da qualidade do processo em volta deles (plano, testes, revisão, documentação).

### Code quality e duplicação (GitClear, 2025)
- **Fonte:** GitClear, *AI Copilot Code Quality 2025* (relatório da empresa) · https://www.gitclear.com
- **Conclusões:** em 211 milhões de linhas alteradas (2020–2024), o código "movido" (proxy de refatoração) caiu de 24,8% para 9,5%, e o copiado/colado subiu de 8,4% para 12,3%. Blocos duplicados cresceram cerca de 8 vezes em 2024.
- **Limitações:** é um relatório comercial e uma correlação de época. Não prova autoria por IA.
- **Aplicação:** duplicação e falta de refatoração são sinais a vigiar. O Arquiteto deve procurar o que reutilizar antes de criar algo novo.

### Segurança de código gerado
- **Pearce et al.**, "Asleep at the Keyboard? Assessing the Security of GitHub Copilot's Code Contributions", IEEE S&P 2022 · https://arxiv.org/abs/2108.09293. Em 89 cenários de risco (1.689 programas), cerca de 40% eram vulneráveis. *Os cenários foram escolhidos para expor CWEs.*
- **Veracode**, *2025 GenAI Code Security Report* (30/07/2025, relatório comercial). Em 80 tarefas desenhadas para expor CWEs, mais de 100 LLMs, houve escolha insegura em cerca de 45% dos casos, sem melhora com modelos mais novos. Java foi a pior linguagem (cerca de 71%).
- **Aplicação:** segurança tem que ser requisito explícito no plano e na revisão. Não dá para presumir que o modelo resolve sozinho.

---

## B. Engenharia e arquitetura

| Fonte | Autor / data | Tipo | O que extraí | Link |
|---|---|---|---|---|
| Google Engineering Practices: Code Review ("What to look for") | Google | Guia oficial | Definição operacional de complexidade ("não entendido rapidamente", "fácil introduzir bugs"). Atenção especial a over-engineering. Revisar design, funcionalidade (incluindo concorrência), testes, nomes e consistência | https://google.github.io/eng-practices/review/ |
| Yagni | Martin Fowler, 26/05/2015 | Opinião (bliki) | Custos de construir, atrasar, carregar e reparar. YAGNI **não** se aplica a refatoração e testes nem a escolhas futuras que não custam nada | https://martinfowler.com/bliki/Yagni.html |
| Monolith First | Martin Fowler, 03/06/2015 | Opinião | Começar monolítico (modular). Microsserviços cobram um "prêmio". Evidência admitidamente anedótica | https://martinfowler.com/bliki/MonolithFirst.html |
| A Philosophy of Software Design | John Ousterhout, livro (2018; 2ª ed. 2021) | Livro de praticante e acadêmico | Módulos profundos × rasos, complexidade como acúmulo de dependências e obscuridade | (livro) |
| Debate APOSD × Clean Code | Ousterhout e Robert Martin, set. 2024 – fev. 2025 | Debate público | Desacordo sobre o tamanho de métodos, comentários e TDD. Decomposição excessiva gera entrelaçamento | https://github.com/johnousterhout/aposd-vs-clean-code |
| Clean Code / Clean Architecture | Robert C. Martin (2008 / 2017) | Livros | Nomes, funções focadas, regra de dependência. Úteis, mas alvo de críticas por excesso de decomposição e camadas | (livros, não relidos nesta pesquisa) |
| Vertical Slice Architecture | Jimmy Bogard, 19/04/2018 | Opinião | Organizar por requisição ou funcionalidade: "minimize o acoplamento entre fatias, maximize dentro da fatia". Exige um time que saiba refatorar | https://www.jimmybogard.com/vertical-slice-architecture/ |
| Building Evolutionary Architectures | Neal Ford, Rebecca Parsons, Patrick Kua (O'Reilly, 2017; 2ª ed. 2022) | Livro (Thoughtworks) | Mudança incremental guiada. **Fitness functions** verificam objetivamente as características arquiteturais | https://nealford.com/books/buildingevolutionaryarchitectures.html |
| Domain-Driven Design | Eric Evans (2003) | Livro | Linguagem ubíqua e contextos delimitados. Os padrões táticos só se justificam em domínio complexo | (livro, não relido nesta pesquisa) |
| Architectural Decision Records | adr.github.io; Michael Nygard (2011) | Prática consolidada | Registrar uma decisão significativa por ADR (contexto, decisão, consequências). ASR = requisito com efeito mensurável na arquitetura | https://adr.github.io/ |
| Cognitive Complexity | G. Ann Campbell, SonarSource | White paper | Métrica de esforço humano de leitura que penaliza o aninhamento | https://www.sonarsource.com/resources/cognitive-complexity/ |
| Design by Contract | Bertrand Meyer (Eiffel, anos 1980–90) | Conceito clássico | Pré-condições, pós-condições e invariantes nas fronteiras | (referência clássica) |

## C. Qualidade, confiabilidade e segurança

| Fonte | Tipo | O que extraí | Link |
|---|---|---|---|
| PostgreSQL: Transaction Isolation | Documentação oficial | Read Committed permite check-then-act com corrida. `UPDATE ... WHERE condição` atômico é seguro. Serializable exige retentar no `40001` | https://www.postgresql.org/docs/current/transaction-iso.html |
| Designing robust and predictable APIs with idempotency | Brandur Leach, Stripe, 22/02/2017 | Chaves de idempotência e backoff exponencial com jitter | https://stripe.com/blog/idempotency |
| OWASP ASVS 5.0.0 | Padrão (publicado em 30/05/2025) | Checklist de requisitos verificáveis de segurança, por nível | https://asvs.owasp.org/ |

## D. Ferramentas (documentação oficial consultada)

| Fonte | O que extraí | Link |
|---|---|---|
| Claude Code: Subagents | Agentes em `~/.claude/agents/` (usuário) ou `.claude/agents/` (projeto). Frontmatter `name`, `description`, `tools`, `model` (alias ou ID completo, ex.: `claude-opus-5-5`), `effort`, `skills`, `memory`. Invocação por `@agent-<nome>` ou `claude --agent <nome>` | https://code.claude.com/docs/en/sub-agents |
| Claude Code: Skills | `SKILL.md` com menos de 500 linhas e arquivos de apoio carregados sob demanda. Avaliar com e sem a skill | https://code.claude.com/docs/en/skills |
| Claude Code: Best practices | Instruções curtas. Ênfase em CAIXA ALTA leva a aplicar a regra demais. Regra sem exceção vai para hook ou permissão. Revisor sem ferramentas de escrita é um limite imposto pela ferramenta | https://code.claude.com/docs/en/best-practices |
| Codex: AGENTS.md | Global em `~/.codex/AGENTS.md` e por diretório, da raiz até o diretório atual. Limite padrão de 32 KiB. Lido uma vez por sessão | https://developers.openai.com/codex/guides/agents-md |
| Codex: Subagents | Agentes em `~/.codex/agents/*.toml` com `name`, `description` e `developer_instructions` obrigatórios, mais `model` e `model_reasoning_effort`. O agente **não pode** sobrescrever `sandbox_mode` nem `approval_policy`. Invocação pelo nome no prompt | https://developers.openai.com/codex/multi-agent |

---

## Síntese: o que é consenso, o que é contextual e o que é controverso

- **Consenso:** complexidade acidental é custo. Invariantes ficam no banco. Concorrência exige atomicidade. Idempotência vale para retries e webhooks. Revisão independente funciona. Segurança precisa ser requisito explícito. Decisões importantes devem ser registradas.
- **Contextual:** organização por funcionalidade ou por camada, Clean/Hexagonal, DDD, microsserviços, tamanho de funções, TDD estrito.
- **Controverso ou em aberto:** o efeito líquido da IA na produtividade (METR × Echoes × DORA); a medição de dívida cognitiva; o tamanho ideal de métodos (Ousterhout × Martin).
