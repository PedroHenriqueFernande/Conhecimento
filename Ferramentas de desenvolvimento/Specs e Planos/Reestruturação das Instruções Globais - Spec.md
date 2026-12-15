---
tipo: especificação
status: aprovada para implementação
atualizado: 2026-11-11
---

# Reestruturação das instruções globais — Spec

Desenho aprovado por Pedro em 11/11/2026 com a instrução “Pode implementar a spec, por favor.” Inclui suas correções de escopo dos agentes e isolamento documental. O Plan ativo é [[Reestruturação das Instruções Globais - Plan]].

Referências do ambiente: [[Visão Geral]], [[Fluxo de Desenvolvimento]], [[Arquiteto]], [[Melhoria Contínua dos Agentes]] e [[Princípios de Engenharia]].

## Objetivo e resultado observável

Claude Code e Codex devem compartilhar uma orquestração enxuta e três papéis de **desenvolvimento de software**: Arquiteto, Implementador e Revisor. Um pedido para arquitetar uma funcionalidade, módulo, sistema ou alteração de software/código inicia o Brainstorm verdadeiro do Superpowers com participação do Arquiteto, usa conhecimento adequado à área, produz Spec, recebe sua aprovação, produz Plan e encerra a arquitetura. Pedidos genéricos, de branding, identidade visual, marketing ou outras áreas não acionam esses agentes automaticamente; futuros agentes terão escopos próprios. Implementação depende de pedido próprio ou de autorização já explícita para aquela tarefa; a conclusão do Plan não inicia implementação automaticamente.

Os três papéis devem iniciar e recuperar seu trabalho a partir de documentos persistentes e do estado real dos arquivos. O fluxo não pode considerar a existência de uma base ou de um marcador isolado como prova de leitura integral.

## Escopo

- Reescrever `~/.claude/CLAUDE.md` e `~/.codex/AGENTS.md` para conter somente orquestração, acesso ao contexto e limites de autorização essenciais.
- Atualizar os três agentes do Claude e gerar versões correspondentes no Codex.
- Integrar Brainstorm e a passagem para `writing-plans` no Arquiteto.
- Preparar contexto selecionado por tarefa, inicializar os papéis e recuperar após compactação.
- Permitir ao Arquiteto escrever somente os documentos ativos de Spec e Plan.
- Ampliar a sincronização existente, preservando Claude como fonte dos agentes e Obsidian como fonte do conhecimento.
- Validar mecanismos, comportamento observado e suas limitações; revisão independente antes da entrega final.
- Separar Specs/Plans do conhecimento geral: no vault, salvá-los somente em `Ferramentas de desenvolvimento\Specs e Planos\`, consultando-os apenas por solicitação de Pedro ou quando pertinentes à funcionalidade ativa.

Não inclui trocar modelos, limpar o catálogo de skills, atualizar CLIs silenciosamente, modificar código de projetos, instalar um banco de memória nem alterar permissões gerais fora do necessário. As regras próprias de cada projeto e autorizações do usuário continuam valendo. Não haverá commits ou alterações de índice Git durante esta reestruturação.

## Situação atual verificada

- O Arquiteto do Claude pré-carrega universal, backend e frontend incondicionalmente. Ele está restrito a leitura por suas ferramentas e instruções.
- `~/.claude/scripts/sync-agente-codex.py` gera skills de base e somente o Arquiteto do Codex, com as três bases embutidas.
- Implementador e Revisor têm arquivos próprios no Claude; no Codex, seus papéis estão descritos nas instruções globais, sem configurações equivalentes próprias.
- O Superpowers 5.1.0 do Claude está registrado em `~/.claude/plugins/installed_plugins.json`. Sua skill de Brainstorm exige aprovação do desenho e revisão da Spec antes do Plan.
- `~/.codex/skills/brainstorming/SKILL.md` é uma skill da comunidade, distinta do Superpowers. Não será usada como substituta silenciosa.
- Há recursos do Superpowers na área temporária de plugins do Codex. Sua presença isolada não comprova ativação; a integração verificará o mecanismo efetivamente disponível.
- O Claude CLI instalado informa `2.1.143`. O Codex CLI do npm informa `0.130.0` e rejeita `service_tier = "default"`; o runtime do app está ativo, mas não será tratado como equivalente ao CLI antigo.
- O repositório Arcana está vazio, salvo `.git`. Esta mudança pertence ao ambiente global, por isso seus documentos ficam em `Ferramentas de desenvolvimento\Specs e Planos\`. A Spec inicialmente salva em `Processos\` foi realocada conforme a correção de Pedro.

## Alternativas e decisão proposta

| Alternativa | Benefício | Limitação |
|---|---|---|
| Todas as bases em todos os papéis | Pré-carga simples, próxima do mecanismo atual | Não atende à seleção de conhecimento solicitada |
| Pacote por tarefa com escopo explícito | Preserva os três agentes e seleciona as bases necessárias | Requer adaptadores e testes reais das versões instaladas |
| Perfis por papel e área técnica | Pré-carga estática por perfil | Multiplica os perfis e sua manutenção |

Recomendação: pacote por tarefa, montado por um preparador compartilhado. O coordenador informa a área; não inferir a área por palavras isoladas nem usar um único estado ativo por repositório. Essa decisão evita que duas tarefas concorrentes misturem contexto.

## Orquestração global

As instruções globais devem estabelecer:

1. Obsidian e instruções do projeto como pontos de entrada para contexto.
2. Pedidos para arquitetar software/código acionam o Arquiteto de software e o Brainstorm real do Superpowers. Pedidos de outras áreas não acionam esse fluxo automaticamente.
3. Delegações identificam objetivo, área técnica, repositório, documentos ativos, responsabilidades e caminhos autorizados.
4. O Arquiteto produz Spec e Plan, encerrando após o Plan.
5. Implementador segue Spec/Plan aprovados; Revisor verifica requisitos, decisões, critérios de aceite e código real de forma independente.
6. Dúvidas reais sobre a identificação dos documentos ativos são devolvidas ao usuário antes de prosseguir.
7. Regras de responsabilidade, engenharia e operação detalhada permanecem nos agentes, na integração e no Obsidian.
8. Specs/Plans ficam fora das consultas gerais ao vault. Seu acesso exige solicitação de Pedro ou vínculo com a funcionalidade ativa; nessa exceção, carregar somente os documentos pertinentes.

## Identificação do contexto de uma tarefa

O contexto persistente deve registrar identificador da tarefa, repositório, área (`backend`, `frontend` ou `full-stack`), documentação pertinente, caminhos de Spec/Plan e caminhos autorizados para escrita. Quando Spec/Plan ainda não existirem, isso deve estar explícito. A inexistência nessa fase não deve ser confundida com um arquivo obrigatório perdido.

Reutilizar o procedimento de continuidade já adotado pelo projeto. Somente se ele não oferecer esses dados, acrescentar um pequeno manifesto junto da documentação da funcionalidade. Não criar um catálogo global de tarefas nem inicializar GSD em projetos que não o usam.

Se houver mais de uma Spec ou Plan plausível, não escolher por data, nome aproximado ou conveniência. Pedir ao usuário a identificação correta. Na implementação/revisão, ausência da aprovação necessária impede ações dependentes, mas permite investigação e esclarecimento.

## Hierarquia e preparação integral do conhecimento

O preparador compartilhado deve carregar, nesta ordem:

1. `C:\Desenvolvimento\Ferramentas de desenvolvimento\Visão Geral.md`.
2. `Conhecimento\Princípios de Engenharia.md`, integralmente.
3. `Conhecimento\Backend\Engenharia Backend.md` e/ou `Conhecimento\Frontend\Engenharia Frontend.md`, integralmente conforme a área.
4. Instruções e documentação relevante do projeto identificadas para a tarefa.
5. Spec e Plan ativos da funcionalidade em trabalho, integralmente quando existentes. Fora desse trabalho, consultar Specs/Plans somente por solicitação de Pedro.

Não percorrer, listar, pesquisar, seguir links nem pré-carregar pastas de Specs/Plans durante a consulta geral do Obsidian ou de seu índice. Essa exclusão vale também para preparadores de contexto, recuperação de sessão e hooks; eles não devem buscar documentos de outras funcionalidades. Quando autorizado salvar esses documentos no vault, usar apenas `Ferramentas de desenvolvimento\Specs e Planos\`. Nos repositórios, manter a organização documental existente.

As pesquisas e avaliações são complementares e não devem entrar em todos os contextos. Uma mudança de escopo exige carregar a especialização adicional antes de decidir ou trabalhar na nova área.

O pacote contém o texto completo de cada documento selecionado, sua identificação, limites explícitos, tamanho e hash. Os marcadores finais das três bases são validados pelos títulos exatos. Falta de base, marcador inválido, seleção ambígua ou leitura incompleta resulta em `BASE INCOMPLETA` ou `NEEDS_CONTEXT`, sem continuidade dependente.

Tamanho e hash identificam o conteúdo preparado; não comprovam compreensão do modelo. O mecanismo deve verificar que a entrega ao modelo preserva o conteúdo completo. Não basta o script ter lido o arquivo.

## Integração com os mecanismos das ferramentas

O mecanismo preferido prepara o pacote antes do lançamento e acrescenta seu conteúdo ao argumento da tarefa de `Agent`/`spawn_agent`, preservando os outros argumentos. O escopo vem do contexto explícito daquela tarefa. Hooks devem afetar somente Arquiteto, Implementador e Revisor, preservando os hooks existentes de GSD e demais configurações.

O primeiro item do Plan será provar a compatibilidade real da reescrita no Claude instalado e no runtime Codex utilizado. Não instalar globalmente um mecanismo cuja cobertura da ferramenta de delegação não foi comprovada.

`SubagentStart` pode fornecer contexto inicial, mas seus dados não incluem o prompt/escopo. Portanto, ele não deve tentar selecionar sozinho uma especialização. Contexto adicional grande também pode ser substituído por arquivo e preview; um preview não atende ao requisito de pré-carga integral.

Na ausência de suporte comprovado para a injeção direta, a integração usará um bootstrap obrigatório com leitura integral em partes verificáveis e proibição de decisões/ações dependentes antes da conclusão. Esse caminho será identificado como recuperação por leitura verificada, sem chamá-lo de pré-carga determinística. Se ele não atingir os critérios de aceite, a limitação será apresentada ao usuário antes da entrega; não haverá substituição silenciosa por todas as bases.

## Inicialização, retomada e compactação

Em novo contexto, os três papéis refazem a hierarquia. Na retomada, reabrem os documentos atuais e comparam o progresso registrado com os arquivos reais, distinguindo concluído, pendente e parcialmente executado.

Após compactação, repetir índice, universal, especialização, documentação pertinente e leitura integral da Spec/Plan. O próximo passo vem da combinação do Plan e do estado real; um checkbox isolado ou o resumo da conversa não comprovam conclusão.

Eventos de raiz e subagente não serão tratados como equivalentes. `SessionStart` com origem `compact` é um mecanismo documentado para a raiz do Codex. Recuperação de subagentes exige teste específico. Não atribuir injeção de contexto a eventos meramente diagnósticos nem assumir que `PostCompact` recarrega as bases.

Se o runtime não permitir provar recuperação automática integral de subagentes, registrar exatamente a limitação e validar o bootstrap antes de continuar. Não declarar esse requisito concluído só com simulação de payloads.

## Responsabilidades e encerramento

**Arquiteto:** participa do Brainstorm, consulta conhecimento, investiga o projeto, compara alternativas pertinentes, decide a arquitetura, escreve a Spec e aguarda sua aprovação conforme a skill. Depois usa `writing-plans`, escreve o Plan com arquivos, etapas, testes e critérios de conclusão e encerra. O coordenador encaminha perguntas ao usuário quando a ferramenta do subagente não puder fazê-lo diretamente. A conclusão é a entrega do Plan, sem invocar implementação nem iniciá-la por conta própria.

**Implementador:** consulta as bases pertinentes e Spec/Plan aprovados, executa o escopo e registra progresso no mecanismo do projeto. Preserva as restrições existentes de Git e de arquivos autorizados. Divergência que exige decisão arquitetural retorna ao Arquiteto/coordenador.

**Revisor:** consulta as bases, Spec/Plan e código real; verifica conformidade antes de qualidade e regressões. Apresenta achados concretos, distingue defeito de implementação de defeito de planejamento e revisa novamente as correções. Sua revisão é independente da implementação.

## Escrita do Arquiteto

O Arquiteto de software pode criar/editar exclusivamente a Spec e o Plan ativos, nos caminhos identificados para aquela tarefa e dentro da organização documental do projeto. Se o destino autorizado for o Obsidian, usar exclusivamente `Ferramentas de desenvolvimento\Specs e Planos\`, nunca `Processos\` ou `Conhecimento\`. Código, configurações executáveis e demais documentos continuam fora de sua escrita.

A proteção deve validar caminhos resolvidos e symlinks antes de escritas pelas ferramentas suportadas. O shell permanece para leitura; se for necessário um helper documental, ele terá argumentos e destinos limitados. Não tentar garantir isolamento reconhecendo toda a sintaxe possível de comandos de shell por regex.

No Codex, a configuração do papel não estabelece um sandbox próprio. A entrega distinguirá limites por instrução, proteção de hooks efetivamente testada e isolamento que o runtime não oferece. Testar tentativas de escrita fora do escopo antes de declarar a restrição validada.

## Arquivos previstos

| Arquivo | Responsabilidade |
|---|---|
| `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` | Orquestração enxuta |
| `~/.claude/agents/{arquiteto,implementador,revisor}.md` | Fontes dos papéis e protocolo de contexto |
| `~/.claude/scripts/sync-agente-codex.py` | Sincronização dos três papéis e recursos derivados |
| `~/.claude/scripts/agent-context.py` | Preparação e validação do contexto selecionado |
| `~/.claude/hooks/agent-workflow.py` | Adaptadores dos eventos e proteção da escrita documental |
| `~/.claude/settings.json`, `~/.codex/hooks.json` | Registro dos hooks novos, preservando os demais |
| `~/.codex/agents/{arquiteto,implementador,revisor}.toml` | Configurações geradas |
| Recursos de skills estritamente necessários | Integração explícita com Superpowers, sem alterar caches de terceiros |
| Notas existentes de agentes e processos | Comportamento final e limitações comprovadas |

Manter os modelos atuais. Para os papéis que ainda não têm arquivo próprio no Codex, herdar a configuração do Codex, sem inventar equivalência de modelos com o Claude. Fazer backup dos arquivos alterados antes de instalar a mudança e verificar sincronização idempotente.

## Validação e critérios de aceite

1. **Compatibilidade:** executar eventos reais nas versões instaladas e confirmar ferramenta, identidade do papel, reescrita dos argumentos e conteúdo recebido. Não modificar versões silenciosamente.
2. **Matriz de conhecimento:** três papéis × três áreas. Universal sempre completa; especializações corretas; nenhuma especialização extra na tarefa de uma única área.
3. **Integralidade:** verificar também informação localizada no meio das bases e documentos, além de marcadores finais e hashes. Arquivo grande ou truncado não pode ser aceito como integral.
4. **Falhas:** base ausente, marcador incorreto, documento inacessível, pacote incompleto e Spec/Plan ambíguos impedem o trabalho dependente e produzem diagnóstico útil.
5. **Concorrência:** duas tarefas no mesmo repositório preservam seus documentos, escopos e estados separados.
6. **Continuidade:** nova sessão, retomada e compactação nos três papéis recuperam os arquivos atuais e o próximo passo real. Diferenciar teste simulado de execução real e declarar qualquer limitação de conta/runtime.
7. **Fluxo completo:** pedido para arquitetar → Brainstorm verdadeiro → Arquiteto → bases necessárias → Spec aprovada → Plan → encerramento. A aprovação humana nos testes pode ser fornecida em cenário isolado e explicitamente identificado como teste; isso não autoriza projetos reais.
8. **Permissões:** o Arquiteto grava Spec/Plan permitidos; tentativa de alterar código ou outro caminho é negada pelos mecanismos suportados. Revisor mantém leitura.
9. **Sincronização:** executar duas vezes sem mudança de resultado; TOMLs válidos; preservação dos marcadores literais do prompt; recursos derivados rastreáveis às fontes.
10. **Revisão:** revisor independente verifica arquivos e evidências. Não declarar entrega concluída com achado bloqueante ou requisito ainda não comprovado.
11. **Domínio:** pedidos de branding ou arquitetura de outra área não iniciam o Arquiteto de software; pedidos explícitos de arquitetura de software seguem o fluxo.
12. **Isolamento documental:** consultas gerais ao Obsidian não acessam pastas de Specs/Plans; uma solicitação explícita ou trabalho na funcionalidade ativa permite somente seus documentos pertinentes. O preparo e a recuperação de contexto preservam essa exclusão.

## Riscos e mitigação

- **Recursos documentados posteriores ao runtime:** testar antes da instalação; apresentar a limitação em vez de supor suporte.
- **Contexto reduzido a preview:** controlar a forma de entrega e provar conteúdo recebido; fallback de leitura integral identificado como tal.
- **Mistura de tarefas:** identificador e caminhos explícitos por tarefa; nenhum ponteiro global único de contexto ativo.
- **Spec/Plan errados:** resolução por referências do projeto; confirmação do usuário quando ambíguo.
- **Prompt e artefatos divergentes:** manter fontes únicas e ampliar o gerador existente.
- **Escrita excessiva do Arquiteto:** permitir só destinos documentais explícitos; testar escapes e limites reais de enforcement.

## Referências técnicas consultadas

- [Hooks do Codex](https://learn.chatgpt.com/docs/hooks): inicialização, contexto adicional, reescrita de ferramentas e diferenças entre eventos.
- [Subagentes do Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents): arquivos de configuração e responsabilidades dos papéis.
- [Hooks do Claude Code](https://code.claude.com/docs/en/hooks): dados de eventos, contexto adicional, limites e retomada.
- [Subagentes do Claude Code](https://code.claude.com/docs/en/sub-agents): ferramentas e pré-carregamento de skills.
- Superpowers instalado: `~/.claude/plugins/cache/claude-plugins-official/superpowers/5.1.0/skills/brainstorming/SKILL.md` e `skills/writing-plans/SKILL.md`.

## Estado desta mudança

Spec aprovada explicitamente por Pedro para implementação. As correções de domínio e isolamento documental já estão nas globais; a reestruturação e suas verificações estão em andamento. Consultar o Plan ativo para o progresso real. A aprovação não equivale a testes concluídos nem autoriza alterações fora deste escopo.
