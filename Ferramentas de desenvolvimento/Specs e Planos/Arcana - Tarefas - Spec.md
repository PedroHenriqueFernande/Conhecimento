# Arcana - Tarefas - Spec

- **Data:** 15/11/2026
- **Estado:** desenho e Spec aprovados por Pedro em 15/11/2026.
- **Projeto:** [[Arcana]]
- **Repositório:** `C:\Users\pedro\Documents\GitHub\Arcana`
- **Escopo:** arquitetura da funcionalidade Tarefas. Este documento não autoriza implementação.
- **Base aplicada:** Princípios de Engenharia, Engenharia Backend e frontend/00, 01, 02, 04, 05, 07–12, carregados pelo Arquiteto durante o desenho e reutilizados nesta redação.
- **Autoria:** Arquiteto; revisão de coerência e salvamento pelo agente principal.

## 1. Objetivo

Disponibilizar uma nova rota da Arcana para registrar tarefas e decompor atividades em subtarefas, com programação própria em qualquer nível.

Pedro poderá criar, consultar, editar, concluir, reabrir e excluir tarefas; expandir sua hierarquia; filtrar atividades e identificar pendências vencidas.

A funcionalidade utiliza a infraestrutura local existente. Data e horário servem à organização e à identificação de vencidas; não representam uma promessa de notificação.

### Requisitos aprovados

| ID | Requisito |
|---|---|
| R01 | Nova navegação Tarefas, em `#/tarefas`, com API `/api/tarefas`. |
| R02 | Título obrigatório, anotação opcional em texto simples, data opcional e horário opcional. |
| R03 | Subtarefas recursivas, com programação e estado próprios, até 32 níveis contando a raiz como nível 1. |
| R04 | Estados `pendente` e `concluida` independentes entre os nós. |
| R05 | Expandir/recolher a hierarquia e filtrar preservando o contexto ancestral. |
| R06 | Programação em São Paulo; pendências vencidas identificadas sem notificações. |
| R07 | Exclusão confirmada do nó e de toda a subárvore existente na efetivação. |
| R08 | Persistência PostgreSQL, isolamento existente e proteção de integridade e concorrência. |
| R09 | Erros compreensíveis, rascunho preservado e operações sem sucesso fictício. |
| R10 | Integração que preserve o funcionamento do AgenteNF e de Finanças. |

## 2. Contexto do sistema existente

A Arcana possui frontend React/TypeScript, API Fastify, contratos Zod e PostgreSQL. A organização é por funcionalidade.

### Fontes inspecionadas pelo Arquiteto

- `CLAUDE.md`: regras do projeto, infraestrutura e comandos.
- `frontend/src/App.tsx`: navegação por hash e preservação do chat montado.
- `frontend/src/estilos.css`: estilização existente.
- `frontend/src/financas/api.ts` e `Financas.tsx`: contratos compartilhados, cancelamento e estados assíncronos.
- `backend/src/servidor.ts`: registro de módulos, limite de corpo e tratamento de erros.
- `backend/src/http/guarda-local.ts`: proteção das requisições locais.
- `backend/src/db/conexao.ts`, `migrar.ts` e `seguranca.ts`: persistência, migrações e verificações de segurança.
- Migrações `0003_rls_existente.sql` e `0004_financas_pluggy.sql`: políticas, privilégios e FKs por proprietário.
- `backend/src/main.ts`: verificação do banco antes da inicialização dos trabalhos.
- Manifests e configurações TypeScript dos dois workspaces.

As notas conceituais do projeto no Obsidian ainda descrevem um estado anterior à implementação. O código é a referência atual para integração.

### Reutilização

- Navegação por hash, sem acrescentar roteador.
- Instância Fastify, conexão PostgreSQL e migrações existentes.
- Zod como fonte compartilhada dos contratos.
- HTTPS local, guarda de requisições e runtime restrito.
- CSS e elementos nativos, sem biblioteca nova.

O projeto proíbe commits pelos agentes. A suíte e sua infraestrutura foram removidas deliberadamente. O script residual `test` do backend aponta para arquivo removido e não é uma validação disponível.

## 3. Solução e decisões principais

### 3.1 Hierarquia

Uma única tabela representa todos os nós. `pai_id` nulo identifica uma raiz; preenchido identifica uma subtarefa.

A estrutura permite subtarefas de subtarefas até o nível 32. Cada nó possui seus próprios campos, programação e estado.

Não é permitido trocar o pai, transformar raiz em subtarefa ou promover subtarefa a raiz nesta versão.

**Alternativa descartada:** closure table manteria relações adicionais de ancestralidade e aumentaria o custo das mutações sem volume ou necessidade de consulta que justificassem isso.

### 3.2 Estado

Concluir ou reabrir altera exclusivamente o nó selecionado.

- Concluir o pai preserva todos os descendentes.
- Reabrir o pai preserva todos os descendentes.
- Concluir todos os filhos não conclui o pai.
- É permitido criar uma subtarefa pendente sob um pai concluído.
- O estado concluído de um ancestral nunca impede consultar descendentes pendentes.

### 3.3 Interface

A tela apresenta uma lista hierárquica com ações de:

- Criar tarefa raiz.
- Adicionar subtarefa a um nó.
- Editar.
- Concluir ou reabrir.
- Expandir ou recolher.
- Excluir, após confirmação.

Raízes começam expandidas; subtarefas com filhos podem ser expandidas individualmente. Nós sem filhos não apresentam controle de expansão.

A listagem inicial é simples e completa, sem paginação ou carregamento por nível. Não há promessa de escala ilimitada; desempenho será verificado com um conjunto representativo do uso pessoal.

### 3.4 Programação

O fuso de referência é fixo: `America/Sao_Paulo`, identificado na tela.

- Sem data e sem horário: tarefa não programada.
- Com data e sem horário: programação para aquele dia.
- Com data e horário: programação para aquele dia e minuto.
- Horário sem data: inválido.
- A programação de um nó não é herdada, copiada ou limitada pela dos ancestrais.
- Datas passadas são permitidas.

Uma tarefa está vencida somente quando permanece pendente e:

- Sua data, sem horário, é anterior ao dia atual em São Paulo; ou
- O momento atual em São Paulo é igual ou posterior ao início do minuto definido por sua data e horário.

Assim, uma tarefa programada para 09:00 passa a vencida a partir de 09:00:00; uma tarefa sem horário permanece válida durante todo o dia marcado e vence ao começar o dia seguinte.

A interface atualiza essa classificação no máximo em um minuto enquanto estiver visível e imediatamente ao recuperar foco ou visibilidade.

Concluídas não são classificadas como vencidas. O estado persistido continua sendo `pendente` ou `concluida`; “vencida” é uma classificação derivada.

### 3.5 Filtros e ordenação

Filtro de situação: **Todas**, **Pendentes**, **Concluídas** ou **Vencidas**.

Filtro de programação: **Todas**, **Sem data**, **Hoje** ou **Período**. Período exige início e fim válidos, inclusivos, com início menor ou igual ao fim.

Filtros de situação e programação são combinados por **E**. “Hoje” segue o dia de São Paulo e também se atualiza com a passagem do tempo.

Quando um nó corresponde aos filtros, são apresentados também seus ancestrais. Ancestrais que não correspondem são identificados como contexto e não entram na contagem de resultados.

Descendentes que não correspondem não são incluídos apenas porque um ancestral corresponde. Cada nó exibido é uma correspondência ou um ancestral necessário.

Durante filtros ativos, os caminhos até as correspondências ficam expandidos para que o resultado seja visível. Ao limpar os filtros, restaura-se o estado de expansão anterior.

A ordenação entre irmãos é estável: `criadaEm` crescente e, em empate, UUID crescente. A mesma regra vale para raízes. Concluir, editar ou alterar a programação não reordena os nós. Não há ordenação manual.

## 4. Responsabilidades e arquivos

Os caminhos novos abaixo são propostos; ainda não existem.

| Arquivo | Responsabilidade |
|---|---|
| `backend/src/tarefas/contratos.ts` | Esquemas e tipos de entrada, saída e erros compartilhados. |
| `backend/src/tarefas/dados.ts` | Persistência, mutações e regras transacionais do domínio. |
| `backend/src/tarefas/rotas.ts` | Validação HTTP e tradução dos resultados e erros. |
| `backend/migracoes/0005_tarefas.sql` | Tabela, índices, constraints, proteção da hierarquia, políticas e privilégios. |
| `frontend/src/tarefas/api.ts` | Comunicação HTTP e validação das respostas. |
| `frontend/src/tarefas/Tarefas.tsx` | Consultas, seleção, filtros, expansão e coordenação das mutações. |
| `frontend/src/tarefas/FormularioTarefa.tsx` | Rascunho, campos e apresentação dos erros do formulário. |
| `frontend/src/tarefas/ItemTarefa.tsx` | Apresentação recursiva e ações de cada nó. |

Arquivos existentes afetados:

- `frontend/src/App.tsx`: navegação e montagem da tela.
- `frontend/src/estilos.css`: estilos coerentes com a aplicação.
- `backend/src/servidor.ts`: registro do módulo.
- `backend/src/db/seguranca.ts`: tabela, migração e garantias específicas esperadas.
- `CLAUDE.md`: mapa e instruções da funcionalidade após implementação.

### Donos do estado da interface

`Tarefas` mantém a coleção recebida, situação da consulta, filtros, seleção por ID, expansão e mutações em andamento. Índices por ID/pai, árvore visível, contagens e classificação de vencimento são derivados.

`FormularioTarefa` mantém o rascunho do registro selecionado. Uma atualização da coleção não sobrescreve um rascunho já modificado.

`ItemTarefa` recebe os dados e callbacks; não mantém uma segunda cópia persistente da tarefa.

Um conflito conserva o rascunho e permite recarregar a versão atual explicitamente. Não há substituição silenciosa da versão esperada nem envio automático sobre a versão nova.

## 5. Fluxos e falhas

### Consulta

Ao entrar na rota, carregar a lista e apresentar carregamento, lista vazia, dados ou falha com tentativa explícita.

Ações de recarregar e retorno à rota renovam a coleção. Recuperar foco/visibilidade também pode renovar os dados, sem descartar rascunhos. Não existe polling constante de rede.

Consultas obsoletas são canceladas ou ignoradas. Uma resposta anterior não pode substituir uma coleção posterior. Uma leitura iniciada antes de uma mutação não pode desfazer, na tela, o resultado confirmado dessa mutação.

### Criação

Gerar um UUID ao iniciar o envio de um novo registro e reutilizá-lo nas tentativas daquela criação.

O servidor valida os campos e o pai, quando informado. A interface somente confirma a criação após resposta válida.

Se a resposta for perdida, uma nova tentativa usa o mesmo UUID e conteúdo. Não há retentativa automática de mutações.

### Edição, conclusão e reabertura

Enviar os campos editáveis completos e a versão esperada.

A atualização é atômica e condicional à versão. Se outra aba alterou o nó, retornar conflito e preservar o rascunho.

Conclusão e reabertura enviam o estado absoluto desejado. Não existe operação “alternar estado”.

### Exclusão

A confirmação informa:

> Excluir esta tarefa e todas as suas subtarefas, em qualquer nível? A exclusão será permanente.

A confirmação abrange os descendentes existentes na efetivação, inclusive os criados depois da abertura da confirmação. Não promete contagem exata nem snapshot da subárvore.

O servidor verifica a versão apenas do nó selecionado e exclui a subárvore atomicamente. Alterar um descendente não incrementa a versão do ancestral.

Se houver conflito na versão do nó, nenhuma exclusão ocorre. Se o nó já não existir, a interface informa isso e permite atualizar a lista.

### Comportamento durante envio

Impedir envio repetido da mesma ação em andamento. Mutações são serializadas na tela para evitar combinações ambíguas; outra aba continua protegida pelas regras do servidor.

Desabilitar ações incompatíveis com a operação atual e indicar o envio. Falhas conservam os campos preenchidos. Não exibir sucesso antes da confirmação.

Abortar a espera do cliente não garante que uma mutação tenha sido cancelada no servidor. Ao retornar à rota, recarregar os dados.

## 6. Contratos e persistência

### 6.1 Nó público

```text
Tarefa {
  id: UUID
  paiId: UUID | null
  titulo: string
  anotacao: string | null
  estado: "pendente" | "concluida"
  data: "YYYY-MM-DD" | null
  horario: "HH:mm" | null
  versao: inteiro positivo
  criadaEm: instante ISO 8601 com offset
  atualizadaEm: instante ISO 8601 com offset
}
```

Regras de entrada:

- Título: remover espaços externos; comprimento de 1 a 200 caracteres.
- Anotação: até 2.000 caracteres; texto vazio ou somente espaços normaliza para `null`. Conteúdo não vazio mantém suas quebras de linha.
- Anotação é renderizada como texto; HTML e Markdown não são interpretados.
- Data: dia real do calendário entre `0001-01-01` e `9999-12-31`.
- Horário: precisão de minuto, de `00:00` a `23:59`.
- Campos adicionais em entradas são rejeitados.
- Proprietário, versão inicial e auditoria não são definidos pelo cliente.

### 6.2 API

Todas as respostas do módulo usam `Cache-Control: no-store`. Mutações seguem a guarda existente, incluindo `Content-Type: application/json` e `X-Arcana: 1`.

| Método e rota | Entrada | Resultado |
|---|---|---|
| `GET /api/tarefas` | Sem parâmetros | `200 { tarefas: Tarefa[], agoraEm, fuso: "America/Sao_Paulo" }` |
| `POST /api/tarefas` | `{ id, paiId, titulo, anotacao, estado: "pendente", data, horario }` | `201 { tarefa }`; repetição equivalente retorna `200 { tarefa }`. |
| `PUT /api/tarefas/:id` | `{ versaoEsperada, titulo, anotacao, estado, data, horario }` | `200 { tarefa }` com versão incrementada. |
| `DELETE /api/tarefas/:id` | Corpo `{ versaoEsperada }` | `200 { id }` após exclusão integral. |

`agoraEm` é um instante ISO 8601 com offset de referência para alinhar a classificação temporal da tela com o servidor. A classificação continua sendo recalculada com o tempo decorrido, sem depender de novos GETs.

Os corpos de criação e edição são completos: campos opcionais de domínio são enviados explicitamente como `null` quando ausentes. `versaoEsperada` é um inteiro positivo. Respostas públicas não expõem o proprietário do banco.

Não são aceitos `paiId` ou `id` no corpo de edição. Não há mutação de identidade ou hierarquia.

A criação com UUID já existente:

- Se todos os campos normalizados da criação coincidirem com o registro atual, retorna o registro existente sem criar outro.
- Se divergirem, retorna `criacao_conflitante`.
- Nunca edita implicitamente o registro existente.

Essa deduplicação vale enquanto o registro existir. Após exclusão física, não há recibo histórico que impeça reutilizar o UUID. Não há garantia de execução única histórica nem retentativa automática após exclusão. Um reenvio posterior que recrie o registro continua sujeito à existência do pai e às demais validações.

### 6.3 Erros

Formato: `{ erro: codigo }`.

| HTTP | Código | Situação |
|---|---|---|
| 400 | `entrada_invalida` | Corpo, parâmetros, campos ou relação data/horário inválidos. |
| 403 | `origem_nao_permitida` / `requisicao_nao_permitida` | Guarda local existente. |
| 404 | `nao_encontrada` | Nó selecionado inexistente ou inacessível. |
| 404 | `pai_nao_encontrado` | Pai inexistente ou inacessível na criação. |
| 409 | `versao_desatualizada` | Edição ou exclusão com versão divergente. |
| 409 | `criacao_conflitante` | UUID já existente com conteúdo diferente. |
| 409 | `limite_profundidade` | Criação excederia 32 níveis. |
| 413 | `entrada_muito_grande` | Corpo excede o limite HTTP existente. |
| 500 | `erro_interno` | Falha inesperada, sem detalhes de infraestrutura. |

Rotas não reconhecidas sob o módulo retornam 404 com código `nao_encontrada`.

URL malformada sob `/api/tarefas` também retorna 400 `entrada_invalida`, com `Cache-Control: no-store`, inclusive quando rejeitada antes dos handlers.

Erros de esquema, banco ou programação não expõem SQL, conteúdo das anotações ou detalhes internos.

### 6.4 Banco

Tabela `tarefas`:

- `id uuid PRIMARY KEY`;
- `proprietario_banco name NOT NULL DEFAULT CURRENT_USER`;
- `pai_id uuid NULL`;
- `titulo text NOT NULL`;
- `anotacao text NULL`;
- `estado text NOT NULL`;
- `data_programada date NULL`;
- `horario_programado time without time zone NULL`, precisão de minuto;
- `versao integer NOT NULL DEFAULT 1`;
- `criada_em timestamptz NOT NULL`;
- `atualizada_em timestamptz NOT NULL`.

Garantias:

- `UNIQUE (proprietario_banco, id)`.
- FK `(proprietario_banco, pai_id)` referenciando `(proprietario_banco, id)`, com exclusão em cascata.
- Constraints de título, anotação, estado, versão positiva, horário dependente de data e ausência de autorreferência.
- Limites de data e horário coerentes com o contrato público, incluindo rejeição de datas infinitas, horário `24:00` e segundos/fracionários diferentes de zero.
- Proteção no banco para identidade e vínculo imutáveis, pai previamente existente e profundidade máxima.
- As garantias não dependem exclusivamente da interface ou da API.
- Índice de consulta dos filhos por proprietário, pai, criação e ID.
- RLS habilitada e forçada; mesmas políticas administrativa e de proprietário já usadas no projeto.
- Runtime sem DDL, `TRIGGER`, `TRUNCATE`, propriedade das tabelas ou privilégios administrativos.

A proteção estrutural impede ciclos também em inserções diretas compostas. Não basta confiar somente na FK ou proibir `pai_id = id`.

A verificação de startup inclui a nova tabela, a migração esperada e a presença das proteções estruturais, mantendo falha explícita quando o esquema divergir.

Dias programados permanecem datas civis em toda serialização. Não converter `date` em meia-noite UTC e depois formatar no fuso local. Instantes de auditoria continuam representados por `timestamptz`.

A migração é aditiva e não modifica dados dos módulos existentes.

## 7. Riscos e mitigação

| Risco | Garantia |
|---|---|
| Pai concluído ocultar filhos pendentes | Correspondências incluem seus ancestrais como contexto. |
| Ciclo ou profundidade excessiva | Vínculo imutável e proteção estrutural no banco. |
| Nó órfão em disputa entre criação e exclusão | FK, transações e tratamento do conflito de referência. |
| Sobrescrita entre abas | Versão esperada na atualização e exclusão. |
| Duplicação por clique/reenvio | Bloqueio durante envio, UUID estável e deduplicação da criação existente. |
| Exclusão parcial | Exclusão transacional com cascata. |
| Expectativa de snapshot da exclusão | Confirmação abrange expressamente a subárvore na efetivação. |
| Data deslocada por UTC | Data civil separada do horário e referência São Paulo. |
| Vencimento desatualizado com tela aberta | Reavaliação temporal local e em foco/visibilidade. |
| HTML executado pela anotação | Renderização como texto. |
| Resposta antiga sobrescrever dados novos | Cancelamento/invalidação das consultas, inclusive após mutações. |
| Perda de rascunho em erro ou conflito | Rascunho local preservado; recarga explícita. |
| Hierarquia profunda prejudicar leitura | Limite de profundidade, recuo visual contido e caminho ancestral. |
| Lista crescer além do confortável | Medição antes de introduzir paginação ou virtualização. |

### Acessibilidade e renderização

- Links para navegação; botões para ações; formulários e campos rotulados.
- Listas hierárquicas com controles de expansão identificados e `aria-expanded`.
- Sem `role="tree"`, pois não haverá o comportamento completo desse widget.
- Estado e vencimento identificados por texto, além de qualquer cor.
- Erros associados aos campos; status assíncronos anunciados.
- Confirmação modal com foco contido e devolvido ao gatilho quando possível.
- Após excluir, foco retorna ao pai sobrevivente ou à ação de criar tarefa.
- Operações disponíveis por teclado.
- Sem animação obrigatória de expansão; movimento reduzido não prejudica funcionalidade.
- Expandir/recolher implica layout e pintura, sem ciclos contínuos de animação.
- Sem memoização, virtualização ou carregamento fragmentado por antecipação.

## 8. Estratégia de verificação

Não recriar a suíte removida, instalar dependências de testes nem adicionar camadas apenas para facilitar testes.

Validação técnica prevista:

- `npm run typecheck`.
- `npm run build -w frontend`.
- Inspeção da migração e das garantias de segurança.
- Verificação dirigida com API, interface e PostgreSQL em ambiente local apropriado.

Cenários obrigatórios:

1. Criar raiz, filha e neta com agendas diferentes; recarregar e confirmar persistência.
2. Criar nível 32 e rejeitar nível 33 sem alteração parcial.
3. Rejeitar pai inexistente, autorreferência e alteração do pai/identidade; conferir também proteção direta no banco.
4. Concluir e reabrir um ancestral sem alterar descendentes.
5. Filtrar pendências sob ancestral concluído, preservando caminho e contagem correta.
6. Combinar situação e programação; conferir limites inclusivos do período.
7. Conferir vencimento com horário, sem horário, virada do dia e tarefa concluída.
8. Manter página aberta durante vencimento e recuperar foco após período em segundo plano.
9. Repetir criação com UUID estável; conferir uma única linha e conflito para conteúdo divergente.
10. Editar o mesmo nó em duas abas; segunda edição não sobrescreve a primeira.
11. Excluir com versão desatualizada; nenhuma linha é removida.
12. Excluir subárvore com descendentes de estados diversos; nenhuma linha órfã.
13. Disputar criação de filha e exclusão do ancestral; resultado íntegro, sem falha interna exposta.
14. Simular falha de rede e resposta perdida; conservar rascunho e reconciliar com a listagem.
15. Inserir texto semelhante a HTML; conferir exibição literal.
16. Navegar entre módulos, preservando o chat e o funcionamento de Finanças.
17. Usar teclado e viewport estreito, inclusive em hierarquia profunda.
18. Conferir RLS, privilégios e falha de startup diante de esquema incompatível.
19. Fazer uma leitura antiga terminar após uma mutação confirmada; ela não pode restaurar o estado anterior na tela.

Medir build de produção com conjunto representativo, incluindo uma árvore profunda e várias raízes, usando CPU reduzida de 4× a 6×. Registrar responsividade de filtros, expansão e edição; investigar tarefas longas e interações acima de 200 ms antes de acrescentar otimizações.

Typecheck, build e cenários manuais não equivalem a uma suíte automatizada de regressão. A entrega deve registrar quais verificações foram efetivamente executadas e suas limitações.

**Estado nesta etapa:** os itens acima são verificações previstas para a futura implementação; não foram executados para uma funcionalidade ainda não implementada.

## 9. Critérios de aceitação

- [ ] `#/tarefas` possui navegação ativa correta e acesso direto funcional.
- [ ] Tarefas persistem no PostgreSQL e reaparecem após recarga.
- [ ] Hierarquia aceita até 32 níveis, com campos e programação próprios.
- [ ] Estado de cada nó é independente dos ancestrais e descendentes.
- [ ] Filtros apresentam correspondências e contexto ancestral sem esconder resultados.
- [ ] Ordenação entre irmãos permanece estável após edição e conclusão.
- [ ] Regras temporais seguem São Paulo e se atualizam com a tela aberta.
- [ ] Horário sem data é rejeitado e anotação é exibida como texto.
- [ ] Atualização concorrente não sobrescreve silenciosamente outra edição.
- [ ] Reenvio equivalente de criação existente não duplica o nó.
- [ ] Exclusão confirmada remove integralmente a subárvore existente na efetivação.
- [ ] Não é possível alterar pai/identidade, formar ciclos ou deixar órfãos.
- [ ] RLS/FORCE, privilégios e verificações de startup são preservados.
- [ ] Falhas preservam rascunho e não produzem confirmação falsa.
- [ ] Respostas antigas não desfazem mutações confirmadas na interface.
- [ ] Fluxos principais funcionam por teclado e em viewport estreito.
- [ ] AgenteNF e Finanças continuam funcionais.
- [ ] Typecheck, build e verificações dirigidas têm resultados registrados.
- [ ] Não foram adicionadas dependências nem recriada infraestrutura de testes.
- [ ] Nenhum commit foi realizado pelos agentes.

## 11. Decisão arquitetural registrada

**Contexto:** tarefas possuem subtarefas recursivas, estados e agendas independentes. O produto é pessoal e não há volume que justifique estruturas auxiliares de ancestralidade.

**Decisão:** representar todos os nós em tabela única com referência ao pai; manter identidade/vínculo imutáveis e profundidade máxima de 32 níveis. Persistir data civil e horário separadamente, usando São Paulo como referência de programação.

**Alternativas:** tabelas separadas impediriam a recursividade aprovada; closure table ou caminhos materializados acrescentariam manutenção e duplicação de relações.

**Consequências:** consultas e filtros precisam reconstruir relações; a estrutura mantém uma única fonte de verdade. Mover nós e suportar outro fuso exigem desenho próprio posterior. Este registro na Spec é suficiente para a decisão; não exige arquivo adicional nesta etapa.

## Suposições

- Uso pessoal e local, na infraestrutura já existente.
- Cada tarefa possui uma única data e um único horário opcionais.
- Não há sincronização em tempo real entre abas; dados são renovados por consulta.
- “Vencida” identifica programação ultrapassada, sem distinguir prazo de início e prazo de entrega.
- A deduplicação de criação não mantém histórico após exclusão física.

## Perguntas em aberto

Nenhuma decisão funcional bloqueia a Spec. Pedro aprovou o documento em 15/11/2026 e solicitou a elaboração do Plan.

## Fora do escopo / Recomendações separadas

Notificações, lembretes automáticos, recorrência, calendário, integração com chat ou IA, sincronização Obsidian, colaboração, projetos/categorias, prioridades, anexos, drag and drop, reparenting, conclusão em cascata, funcionamento offline, lixeira, histórico de alterações, paginação e infraestrutura nova de testes.

O script residual de testes do backend e a atualização das notas conceituais do projeto são questões separadas; sua existência não autoriza ampliar esta implementação.
