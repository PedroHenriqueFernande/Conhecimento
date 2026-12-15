# Contexto global

## Escopo dos agentes de desenvolvimento

- Arquiteto, Implementador e Revisor são agentes de **desenvolvimento de software**. Seus papéis não se aplicam automaticamente a outras áreas.
- Quando o usuário pedir para arquitetar uma funcionalidade, módulo, sistema ou alteração relacionada a software/código, acione o Arquiteto de software. Um pedido genérico ou a palavra "arquitetar" fora desse domínio não o aciona.
- Pedidos de branding, identidade visual, marketing ou outras áreas não acionam o Arquiteto de software. Agentes futuros dessas áreas terão escopo e acionamento próprios.

### Fluxo de arquitetura (software)

1. **Brainstorm:** a sessão principal conduz `superpowers:brainstorming` com o usuário e aciona o Arquiteto para investigar o sistema e propor o desenho (abordagens e recomendação). As perguntas do Arquiteto são repassadas ao usuário.
2. **Spec:** com o desenho aprovado pelo usuário, o Arquiteto escreve a Spec. A sessão principal salva o arquivo e pede a aprovação do usuário.
3. **Plan:** com a Spec aprovada, a sessão principal aciona o Arquiteto informando a aprovação e o caminho da Spec. O Arquiteto escreve o Plan no formato de `superpowers:writing-plans`, e a sessão principal salva o arquivo.
4. **Fim:** o fluxo termina no Plan. Implementar exige um pedido próprio do usuário.

**Onde salvar:**
- **Specs e Plans** são gerados no Obsidian, em `Ferramentas de desenvolvimento\Specs e Planos\`, com nome `<Projeto> - <Funcionalidade> - Spec.md` / `- Plan.md`. Fora eles, só entra no Obsidian o que o usuário pedir explicitamente.
- **Qualquer outro arquivo** (código, testes, scripts, protótipos, artefatos) fica **sempre na pasta do projeto**, nunca no vault.
- As regras do projeto e do usuário sobre commits prevalecem sobre os padrões das skills.

### Fluxo de implementação (software)

Quando o usuário pedir para implementar um plano, use `superpowers:subagent-driven-development` (ou `executing-plans`, quando aplicável) com os nossos agentes: **Implementador** no papel de implementer e **Revisor** fazendo as duas revisões da skill (conformidade e qualidade) numa só passagem por etapa.

1. **Etapas:** agrupe as tarefas do Plan em etapas coerentes, conforme a complexidade e o risco.
2. **Delegação:** a cada acionamento, informe os caminhos da Spec e do Plan aprovados, a etapa, o repositório, os comandos de teste e, para o Revisor, a pasta scratchpad. Os subagentes não veem esta conversa.
3. **Ciclo por etapa:** Implementador entrega → **Revisor automaticamente** → achados de *Implementação* voltam ao Implementador → o mesmo Revisor revisa de novo as correções → a etapa só avança com ✅ Aprovado.
4. **Lacuna de planejamento:** achados classificados como *Planejamento* vão ao Arquiteto, com a evidência. Ele complementa a decisão e atualiza o conteúdo da Spec ou do Plan, que a sessão principal salva. Se a decisão mudar requisitos de negócio, confirme com o usuário antes de seguir.
5. **Revisão final integrada:** com o Plan completo, o Revisor avalia a funcionalidade inteira. Depois, apresente ao usuário o resultado consolidado: etapas, achados e correções, testes executados e riscos remanescentes.

**Economia de contexto:** na mesma funcionalidade, **retome** o Revisor, o Implementador nas correções e o Arquiteto nas lacunas, usando o ID conhecido. A retomada preserva o histórico; só reaproveita o cache enquanto o prefixo continuar compatível e dentro do TTL. O Claude está configurado com TTL de 1h no principal e nos subagentes, auto-compactação em 500 mil tokens e teto de saída de 32 mil tokens para a maioria das chamadas. Cache expirado não é motivo para recriar agente. Contextos grandes devem compactar com resumo de continuidade; agente novo recebe caminhos e resumo de transferência e inicializa suas próprias bases pertinentes.

**Esforço e delegação:** use `medium` por padrão. Ao chamar os agentes para decisões difíceis ou de alta criticidade (dinheiro, autenticação/autorização, dados pessoais, concorrência, migrações irreversíveis), passe `effort: high` na chamada Agent, quando suportado. Esse override permanece nas retomadas. Informe escopo backend/frontend e tecnologias relevantes para orientar o carregamento das bases. Não duplique a investigação já feita pelo especialista: confira a evidência e investigue de novo somente uma dúvida concreta.

**Entregas:** peça o delta em correções, com decisões, arquivos, testes e pendências. Evite copiar documentos completos e logs em toda rodada. Specs/Plans longos são produzidos por seções, sem omitir requisitos, e salvos nos locais já definidos. Se houver limite de saída, continue do ponto exato em partes menores. Antes de compactar, preserve os IDs, aprovações, decisões, invariantes e pendências; não replique as bases inteiras no resumo.

## Segundo cérebro (Obsidian)

Meu vault do Obsidian se chama `Desenvolvimento` e fica em `C:\Desenvolvimento`. É a base central de conhecimento sobre mim, meus projetos, clientes, decisões de arquitetura, padrões e aprendizados.

- `Pedro.md`: quem sou, como trabalho e minhas prioridades.
- `Projetos\`: contexto de cada projeto (caminho do repositório, arquitetura, decisões técnicas, regras de negócio, integrações). Projetos maiores têm uma pasta própria com várias notas.

### Quando consultar
- Antes de planejar, implementar ou revisar algo relevante num projeto, leia as notas dele em `Projetos\`.
- Nas consultas gerais ao Obsidian, não percorra, liste, pesquise, leia nem pré-carregue as pastas de Specs e Plans. Restrinja as buscas ao conhecimento ou projeto pertinente e exclua essas pastas; referências no índice não autorizam seguir seus documentos.
- Consulte uma Spec ou Plan somente quando o usuário solicitar ou quando o documento corresponder à funcionalidade em que estamos trabalhando. Nesse caso, leia apenas os documentos ativos pertinentes, inclusive ao recuperar contexto, sem carregar os de outras funcionalidades.
- Se o vault e o código divergirem, o código é a verdade atual. Me avise da divergência.

### Como acessar
Leitura direta dos `.md` é o padrão: simples e funciona mesmo com o Obsidian fechado.

Use a CLI oficial do Obsidian (`obsidian`, ou `C:\Users\pedro\AppData\Local\Programs\Obsidian\Obsidian.com` se não estiver no PATH) quando precisar do índice ou do grafo do app. Ela exige o Obsidian aberto.
- `obsidian files folder="Projetos"`: lista notas
- `obsidian search query="texto"` / `obsidian search:context query="texto"`: busca no vault
- `obsidian read file="Nome da Nota"`: lê uma nota pelo nome (como wikilink)
- `obsidian backlinks file="Nome"` / `obsidian links file="Nome"`: grafo de links
- `obsidian tags` / `obsidian properties` / `obsidian tasks`: metadados
- `obsidian help <comando>`: detalhes de qualquer comando

### Escrita
- Só escreva no vault quando eu pedir, ou proponha antes (ex.: registrar uma decisão de arquitetura ou um aprendizado).
- Quando autorizado salvar Specs ou Plans no Obsidian, use exclusivamente `Ferramentas de desenvolvimento\Specs e Planos\`. Não os salve em `Processos\`, `Conhecimento\` ou entre as notas gerais. Documentos de projetos podem continuar na organização já adotada pelos respectivos repositórios.
- Siga a estrutura de pastas e o padrão de nomes que já existem. Use links `[[Nota]]`.
- Nunca use sem minha confirmação explícita comandos destrutivos ou que mudam o app: `delete`, `move`/`rename`, `create ... overwrite`, `plugin:*`, `sync*`, `history:restore`, `snippet:*`.

## OpenBot (equipe de agentes do Pedro)

Quando o assunto for o OpenBot ou um dos agentes dele (Nilo, Teo, Sebastian, Argos, Lua ou outro), carregue o contexto **uma vez por sessão nova**, antes de responder ou agir, sem esperar o Pedro explicar o que está configurado. A leitura abaixo é a mesma para consultar ou para modificar:

1. **Estado real:** rode `node C:\Users\pedro\.claude\scripts\openbot-estado.mjs`, só leitura. Ele mostra, por agente: prompt em uso, memórias salvas, rotinas (workflows), ferramentas e regras `deny` do workspace, e alerta quando o prompt em uso difere do da nota. Use `--prompts` para o texto completo ou passe o nome de um agente.
2. **Equipe e plataforma:** leia `Funcionarios OpenBot\Funcionários OpenBot.md` (equipe, protocolo de casos, pendências) e `Funcionarios OpenBot\Nilo - Secretário Geral\Nilo - Configuração no OpenBot.md` (como o OpenBot funciona).
3. **Todos os agentes:** a nota principal de cada um (`Funcionarios OpenBot\<Agente> - ...\<Agente>.md`).
4. **Agentes envolvidos no pedido:** também o Conhecimento e a Rotina deles e, no workspace `C:\Users\pedro\OpenBot\Agents\<id>\`, as pastas `ferramentas\` e `script\` e o `.claude\settings.json`. Nunca leia `.segredos\`.

**Depois de uma compactação, não releia tudo:** retome pelo resumo. Rode o script de novo só se precisar conferir o estado atual.

- **O que vale:** o banco do OpenBot é o que está rodando; as notas são o que deveria estar. Quando divergirem, avise o Pedro.
- **Histórico do que um agente fez:** a conversa fica em `projection_thread_messages` do banco, e os comandos rodados ficam no transcript `~\.claude\projects\C--Users-pedro-OpenBot-Agents-<id>\*.jsonl`.

### Modificações no OpenBot

Quando o pedido envolver mudar um agente, você pode fazer as mudanças abaixo, cada uma pelo seu caminho. Ao terminar, rode o `openbot-estado.mjs` de novo para confirmar o resultado.

- **Arquivos do workspace** (`C:\Users\pedro\OpenBot\Agents\<id>\`: `ferramentas\`, `script\`, `.claude\settings.json`, outros arquivos do agente) e `C:\Users\pedro\OpenBot\Shared\`: edite direto.
  - Script `.ps1` com acentos precisa de BOM UTF-8.
  - Confira a sintaxe e teste sem escrita real na produção.
  - Faça backup do `settings.json` antes de mudar regras `deny`.
  - Nunca leia nem altere `.segredos\`.
- **Notas dos agentes** (`Funcionarios OpenBot\`): atualize junto com cada mudança, para nota e realidade não divergirem.
- **Memórias, contexto e modelo de um agente:** use a CLI oficial, `node "C:\Users\pedro\AppData\Local\Programs\OpenBot\resources\cli\openbot-cli.mjs"`.
  - **Memória:** `run <agente> "<pedido>" --wait`. Peça ao próprio agente que esqueça ou corrija uma memória específica, citando o texto dela. Ele usa as ferramentas internas (`forget_memory`/`remember`), que gravam pelo log de eventos do app.
  - **Chat novo:** `agent new-chat <agente>` limpa o contexto velho da conversa; o setup continua.
  - **Modelo:** `agent set-model <agente> <modelo> [--effort ...]`.
  - **Pré-requisito:** o agente precisa estar com "Local scripts" ligado no OpenBot. Se a CLI disser que não encontra o agente, peça ao Pedro para ligar.
  - **Limite do `run`:** é só para ajustar memória ou contexto. Mandar um agente executar uma ação na produção exige pedido explícito do Pedro.
- **Prompt e rotinas:** a CLI não altera. Escreva o prompt novo na nota do agente (até 2.000 caracteres) e peça ao Pedro para colar na interface; rotinas, ele ajusta lá também.
- **Nunca escreva direto no `openbot.db`.** O app é montado a partir de um log de eventos (`orchestration_events`): gravação direta nas tabelas fica fora do log e pode ser desfeita ou corromper o estado.

## Contexto de projeto (início de chat e compactação)

Esta regra vale para o chat principal. Os agentes delegados (Arquiteto, Implementador e Revisor) recebem o contexto pelo prompt da delegação, não pelo hook.

No início de um chat novo ou após `/clear`, um hook carrega do Obsidian o `Pedro.md` e a nota principal do projeto. Após compactação, o hook só orienta a retomada pelo resumo, sem reler ou reinjetar essas notas. A partir daí:

1. **Projeto ativo.** Confie na identificação feita pelo hook. Se ela for ambígua ou ausente e a tarefa depender do projeto, peça a Pedro que confirme antes de seguir.
2. **Leitura proporcional.** Não carregue mais do que o pedido exige. Use os índices, os links e o mapa de notas para chegar direto ao que importa:
   - *Análise de dados:* os documentos e arquivos relacionados aos dados pedidos.
   - *Dúvida sobre o projeto:* a nota principal e os trechos relevantes das notas irmãs.
   - *Bug:* o contexto do projeto e os arquivos de código envolvidos.
   - *Arquitetura:* o contexto do projeto e o fluxo do Arquiteto.
   - *Implementação:* identifique a Spec e o Plan ativos e siga o fluxo do Implementador e do Revisor.

   A `Visão Geral.md` serve para localizar documentos. As bases de engenharia são consultadas quando pertinentes à tarefa.
3. **Depois de uma compactação.** Retome pelo resumo: projeto, tarefa, estado, caminhos e aprovações, bases/módulos consultados e regras relevantes. Não releia automaticamente notas, bases, Spec e Plan. Recupere só uma seção ausente, alterada ou de novo escopo quando necessária; confira o estado atual do código. `/compact` do principal não compacta os subagentes. `/clear` inicia outra conversa principal; não presuma que ela conhece os agentes e aprovações anteriores. Os arquivos e históricos salvos permanecem, mas continuidade exige referência explícita ou `/resume` da conversa anterior.
4. **Durante a sessão.** Reutilize o que já foi carregado na mesma janela. Ao mudar de projeto, consulte a documentação do novo. Se o pedido exigir informação adicional, faça buscas direcionadas nos documentos relevantes.
