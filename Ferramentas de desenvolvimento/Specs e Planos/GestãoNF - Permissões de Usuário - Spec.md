# GestãoNF — Permissões de Usuário — Spec

Projeto: [[GestãoNF]] · Notas relacionadas: [[GestãoNF - Arquitetura e Tecnologias]], [[GestãoNF - Nero]], [[GestãoNF - CRM]], [[GestãoNF - Portal de Serviços e Financeiro]]
Repositório: `C:\Users\pedro\Documents\GitHub\GestaoNF` · Escopo: backend (NestJS/Fastify, Drizzle/PostgreSQL), frontend (React 19, Vite, React Query, React Router) e Nero/assistente de suporte.
Estado: **aprovada por Pedro em 16/11/2026**.

## 1. Objetivo

Substituir as regras de acesso baseadas nos papéis genéricos (`OWNER`/`ADMIN`/`MANAGER`/`COLLABORATOR`), hoje espalhadas pelos serviços, por **permissões finas por ação**. O titular da contratação passa a definir, usuário a usuário, o que cada um pode ver e fazer em cada módulo. O servidor é a única fonte de verdade. O site, o Nero (WhatsApp) e o assistente de suporte obedecem às mesmas regras.

### 1.1 Dentro do escopo

A entrega tem duas etapas: **Etapa A**, permissões (seções 3 a 9), e **Etapa B**, a visão multiempresa do CRM (seção 9A), que depende da A.

- Catálogo de permissões por módulo, com dependências entre elas.
- Um conjunto de permissões por usuário em cada contratação, valendo igualmente em todas as empresas dessa contratação às quais o usuário está vinculado.
- O papel passa a ser só um rótulo informativo, com três valores: Proprietário, Gerente e Colaborador.
- Acesso total e irrevogável do titular da contratação (`accounts.owner_user_id`).
- Modal do usuário e convite com seletor de empresas e rótulo.
- Tela "Permissões de usuário" (editor em três níveis: Todos, tópico, ação), aberta por um botão ao lado de "Salvar" no modal do usuário (D12).
- Venda confirmada trancada: só muda pelo "Editar venda" e pelas exceções listadas (D14 e D17).
- Menu de ações "⋯" em cada venda, com Editar e Excluir (D15).
- Tópico de ajuda "Permissões e acesso" e regra de orientação no assistente de suporte e no Nero (D16).
- Novas permissões: Exportar clientes, Alterar responsável, Usar o assistente com IA e Ver anexos das vendas (D18).
- Reorganização dos tópicos Fiscal e Empresa (D19).
- Etapa B: visão multiempresa do CRM, com filtro de empresa em Leads e oportunidades, Agenda e Propostas (D13 e seção 9A).
- Fiscalização no backend em todos os pontos de entrada: HTTP, visão multiempresa, Nero, assistente de suporte e workers.
- Ocultação no frontend (menu, rotas, atalhos e botões), redirecionamento para a primeira tela permitida e tela de quem não tem acesso a nada.
- Migração que preserva o acesso atual de cada usuário existente.
- Auditoria das alterações de acesso.
- Mudança de comportamento do CRM: o escopo "só os meus registros" deixa de existir.

### 1.2 Fora do escopo

- Permissões diferentes por empresa para o mesmo usuário.
- Escopo "só os meus registros" em qualquer módulo.
- Delegar a gestão de usuários ou permissões a quem não é titular.
- Modelos ou perfis de permissão (prontos ou editáveis).
- Mascarar valores (ex.: esconder montantes) dentro de telas permitidas.
- Desativar empresa (funcionalidade inexistente hoje).
- Voltar uma venda confirmada para rascunho (ver D6).
- Exclusão física de vendas.
- Envio de e-mail pelo usuário e permissões de e-mail. Hoje o envio é só sistêmico; as rotas `/emails` ficam restritas ao titular (seção 4.11).

## 2. Glossário

| Termo | Significado |
|---|---|
| **Titular** | Usuário que contratou e paga o plano (`accounts.owner_user_id`). Tem acesso máximo a todas as empresas da contratação e não pode ser editado. |
| **Membro** | Usuário não titular com vínculo (`company_users`) a empresas de uma contratação. |
| **Vínculo** | Linha `company_users (company_id, user_id, status)`. Define **quais empresas** o membro acessa. |
| **Rótulo** (Classificação) | `OWNER` (Proprietário), `MANAGER` (Gerente) ou `COLLABORATOR` (Colaborador). Puramente informativo, **nunca** concede nem restringe acesso. |
| **Permissão** | Chave `modulo.acao` do catálogo (ex.: `sales.delete`). |
| **Tópico** | Grupo do editor de permissões, com a caixa "todos" própria: Vendas, Financeiro, CRM, Relatórios, Clientes, Serviços, Empresa, Fiscal, Nero, Assistente de suporte. |
| **Área** | Tela ou funcionalidade dentro de um tópico, com uma permissão de acesso `*.access`. Sem ela, a área some. O CRM tem três áreas (Leads e oportunidades, Agenda, Propostas); os demais tópicos têm uma. |
| **Permissões efetivas** | Para o titular, todas as chaves do catálogo. Para o membro, o conjunto gravado em `account_members` da contratação dona da empresa, desde que exista um vínculo ativo. |
| **Ponto de entrada** | Rota HTTP, ferramenta ou operação do Nero, ferramenta ou ação do suporte, ou job de worker. |
| **Actor** | Objeto montado pelo sistema por requisição ou execução: `{ userId, companyId, accountOwner, permissions }`. |

## 3. Decisões

### D1. O titular é a única fonte de acesso total

- `accountOwner = (accounts.owner_user_id = userId)`, onde `accounts` é a contratação dona da empresa.
- Se `accountOwner` for verdadeiro, as permissões efetivas são o catálogo inteiro, calculado e nunca gravado.
- O titular não pode ser alvo de edição de acesso. A proteção `OWNER_PROTECTED` já existe em `users.service.ts:207`, então ele não consegue se trancar fora.
- Só o titular gerencia usuários, convites e permissões (v1). As rotas `/accounts/:accountId/...` mantêm a checagem de titularidade atual.
- Criar empresa continua restrito ao titular (consome a contratação).

### D2. O rótulo não tem efeito de autorização

- `role_label` vale `OWNER`, `MANAGER` ou `COLLABORATOR`. `ADMIN` deixa de existir e é migrado para `MANAGER`.
- Rotular um membro como "Proprietário" **só muda o texto exibido**. Ele não ganha acesso, não vira titular, não gerencia usuários e não fica protegido contra edição.
- Garantias contra escalada por rótulo:
  1. O resolvedor de permissões não lê o rótulo.
  2. Um fitness test proíbe ler `role_label`/`company_users.role` fora dos arquivos de apresentação permitidos.
  3. No frontend, a visibilidade de "Usuários" passa a depender de `accountOwner`, não de `role === 'OWNER'`. Hoje há duas dependências do rótulo: `WorkspaceLayout.tsx:93` e `UsersPage.tsx:45`.
- Na interface, o titular aparece como "Titular da conta", distinto do rótulo "Proprietário".

### D3. Um conjunto de permissões por usuário em cada contratação

- Armazenamento escolhido: uma linha `account_members (account_id, user_id)`, com `permissions text[]`.
- Alternativa descartada: replicar o conjunto em cada `company_users`. Isso exigiria garantir por código que N linhas ficassem iguais, criando um estado inválido possível e várias escritas por alteração. A linha única torna a igualdade entre empresas **estrutural**.
- Escopo por contratação, não por usuário global, porque o mesmo usuário pode ser membro de contratações de titulares diferentes, cada um com sua política.
- `company_users` continua definindo **quais empresas**. `account_members` define **o que pode** fazer nelas.
- Confirmado pelo Pedro.

### D4. O escopo de dados é a empresa

- Não existe `view_all`. Quem tem acesso a um módulo vê todos os registros desse módulo nas empresas vinculadas.
- O CRM deixa de restringir o colaborador aos próprios registros (ver seção 10).
- Confirmado pelo Pedro, que pediu também o filtro de empresa no CRM (D13).

### D5. Acessos novos nascem sem nenhuma permissão

- Convite novo, convite que estava **pendente na data da migração** e usuário vinculado pela primeira vez a uma contratação após a entrega começam com o rótulo escolhido (padrão `COLLABORATOR`) e `permissions = {}`.
- O titular marca o que quiser.
- Se a pessoa já tem vínculo ativo em qualquer empresa da contratação, o titular acrescenta a nova empresa e ajusta permissões pelo acesso do usuário na lista. Um convite já pendente acrescenta os vínculos no aceite e preserva o rótulo e as permissões vigentes do membro ativo.
- Convite não aceito em 24 horas apenas expira (comportamento atual).
- Não há modelos prontos nem pré-seleção.
- Um membro pode ficar sem nenhuma permissão. Ele continua ocupando a vaga do vínculo ativo e vê a tela "sem acesso" (seção 8.6).
- Usuários **existentes** antes da entrega mantêm o que conseguem fazer hoje (seção 6.3).

### D6. Vendas

- **Criar** (`sales.create`) cobre: criar rascunho, editar rascunho, confirmar, alterar o número da OS e gerenciar anexos.
- **Editar venda** (`sales.edit`, rótulo "Editar venda") é o fluxo **já existente** de alterar uma venda confirmada (`PATCH /sales/:id/confirmed`, tela "Editar venda #").
  - É a forma de mudar uma venda confirmada, ressalvadas as exceções de D14 e D17.
  - O rascunho é editado por quem tem `sales.create`.
  - Voltar de confirmada para rascunho não existe e fica fora do escopo, porque conflitaria com o código do pedido, as contas a receber e o estado fiscal (`saleFiscalState`).
- **Excluir** (`sales.delete`) é o **cancelamento auditado atual** (`POST /sales/:id/cancel`, `cancelInTx`), exibido como "Excluir venda".
  - Vale para rascunho e para confirmada.
  - Preserva o registro, o histórico (`sale_status_history`, com motivo e autor) e as travas atuais: bloqueia se houver recebimento líquido maior que zero ou se o estado fiscal impedir.
  - A venda continua consultável pelo filtro de status.
  - Exclusão física: rejeitada, porque quebraria o código do pedido, as contas a receber, a NFS-e e a auditoria.
  - Na interface, o selo da venda passa a ser **"Excluída"**. O dado continua `CANCELED`.
- **Alterar preço e desconto na venda**: uma única chave, `sales.change_price`.
  - Basta uma chave porque preço menor e desconto produzem o mesmo efeito econômico. Duas chaves dariam uma falsa sensação de controle.
  - Preço de referência de cada item:
    - (a) se o item já existe na venda, o preço unitário e o desconto gravados nele;
    - (b) se o item é novo, o `suggested_unit_price` atual do serviço.
  - É preciso a permissão quando o preço unitário difere da referência ou quando o desconto passa a ser maior que o de referência (que é zero em item novo).
  - Se o serviço não tem preço no catálogo (`NULL`), o preço é livre.
- **Alterar o preço do catálogo**: `services.edit_price`.
- **Propostas**: chave própria, `proposals.change_price`, com a mesma regra de referência. Converter proposta em venda usa os preços da proposta como referência (já autorizados na proposta).
- **Baixa na criação**: criar, confirmar ou **editar** uma venda incluindo uma parcela nova já recebida (`receivedOn`) exige também `finance.receive`.

### D7. NFS-e dentro de Vendas: emitir, cancelar e editar

- `sales.nfse_issue` cobre a prévia, a emissão normal, a retomada e a conciliação de DPS.
- `sales.nfse_cancel` cobre o cancelamento e a conciliação do evento de cancelamento.
- `sales.nfse_edit` (correção por substituição) cobre:
  - abrir e desistir de uma substituição;
  - a emissão que substitui;
  - a conciliação dos eventos da substituição.
- Abrir uma substituição torna a venda editável (`nfse-document-actions.service.ts:59`). Por isso `sales.nfse_edit` depende de `sales.edit`.
- Configurações fiscais e certificado ficam no módulo Fiscal (seção 4).

### D8. Fiscalização em duas camadas, com um único resolvedor

1. **Permissão base declarada em todo ponto de entrada**: decorator na rota, campo obrigatório na ferramenta do Nero e na ferramenta ou ação do suporte. Fitness tests garantem a cobertura.
2. **Regras que dependem do dado ficam no serviço de domínio**, que recebe o `Actor`: preço, desconto, baixa na criação, mudança de status, NFS-e normal ou substituição, tipo de relatório, trava da venda confirmada. Assim, HTTP, Nero e suporte passam pelo mesmo ponto de checagem.
3. Os **workers revalidam** a permissão do solicitante no momento de executar.

As permissões **não vão no JWT**. Hoje o token carrega só o `sub`, e o papel já é lido do banco a cada requisição. Por isso a revogação vale na requisição seguinte, sem cache.

### D9. Catálogo compartilhado num pacote do workspace

- Pacote novo `packages/permissions` (`@gestaonf/permissions`): TypeScript puro, sem dependências, com chaves, módulos, rótulos PT-BR, dependências e as funções `closure`, `validate` e `dependents`.
- É consumido pelo backend e pelo frontend. Isso dá um único contrato tipado e impede que um erro de digitação numa chave esconda um botão em silêncio.
- O banco recebe a lista de chaves por `CHECK`, e um teste compara o `CHECK` com o pacote.

### D10. Erro de autorização padronizado

Formato da resposta 403:

```json
{ "statusCode": 403, "code": "PERMISSION_DENIED", "permission": "<chave>", "message": "Você não tem permissão para realizar essa ação." }
```

O texto é único: `PERMISSION_DENIED_MESSAGE` (`@gestaonf/permissions`), igual em toda negação de ação, na API e na interface (decisão do Pedro, 23/11/2026). `ACCOUNT_OWNER_REQUIRED` usa o mesmo texto. `permission` fica no corpo para diagnóstico e não é exibida.

### D11. Auditoria

- Toda alteração de acesso grava um evento em `user_management_events` (tabela existente), com a diferença: empresas adicionadas e removidas, rótulo anterior e novo, permissões adicionadas e removidas.
- A migração grava um evento por membro migrado, com `actor_user_id` nulo.

### D12. A tela de permissões é um diálogo empilhado que alimenta o "Salvar" do modal

**Onde fica.** No modal do usuário (convite, membro e convite pendente), o rodapé passa a ser: `Cancelar` · `Permissões de usuário` · `Salvar acesso`/`Enviar convite`. A matriz sai do corpo do modal.

**Forma escolhida:** um diálogo modal empilhado sobre o modal do usuário, com `<dialog>` nativo aberto por `showModal()`. Ele ocupa altura quase total e aparece como painel lateral ou largo.

Alternativas descartadas:
- **Rota própria** (`/usuarios/:id/permissoes`): ao navegar, o rascunho do convite ou do usuário ainda não salvo se perde, ou exige persistir o estado fora do modal. Também quebra o retorno do foco e o "Cancelar" do modal pai.
- **Trocar o conteúdo do mesmo modal:** o Esc fica ambíguo (volta ou fecha tudo?) e o modal pai perde o contexto visível.

**Foco e teclado.**
- Ao abrir, o foco vai para o título do diálogo de permissões ou para a caixa "Todos".
- O `<dialog>` com `showModal()` põe o diálogo na camada superior e deixa o resto da página inerte.
- **Esc fecha só o diálogo de permissões**, com efeito de "Cancelar", e o foco volta ao botão `Permissões de usuário`.
- Hoje o modal pai trata Esc e a trava de foco com um listener em `window` (`UsersPage.tsx:71-81`). Esse listener precisa **ignorar eventos enquanto o diálogo filho estiver aberto**. O pai é dono do estado `permissionsOpen` e sai cedo do handler quando ele é verdadeiro. Sem isso, um único Esc fecha os dois modais.
- Clicar fora do diálogo filho não fecha nenhum dos dois, para evitar perda acidental.

**Salvar.** Não há salvar próprio: há uma única gravação, feita pelo "Salvar" do modal pai.
- O rascunho `{ companyIds, roleLabel, permissions }` pertence ao modal do usuário.
- O diálogo de permissões abre com uma **cópia** do rascunho e tem `Cancelar` (descarta a cópia) e `Aplicar` (devolve a cópia ao rascunho do pai e fecha).
- O "Salvar" do pai envia tudo num único comando: `PUT users/:id/access`, `POST user-invitations` ou `PATCH user-invitations/:id/access`.
- Motivo: uma versão, uma chave de idempotência, um evento de auditoria e nenhum estado parcial. Exemplo de estado parcial evitado: empresas gravadas e permissões não.

**Usuário ou convite ainda não salvo.** O botão fica **habilitado desde o início**.
- O rascunho de permissões começa vazio (D5) e segue junto no "Salvar"/"Enviar convite".
- Exigir salvar antes obrigaria a criar o convite (e enviar o e-mail) sem permissões e depois editar, gerando dois comandos, dois eventos e um intervalo sem nada.

**Resumo no modal pai.** Ao lado do botão aparece um texto, atualizado ao aplicar: "Nenhuma permissão", "N permissões em M tópicos" ou "Todas as permissões".

**Alterações não salvas.** Fechar o modal pai (Cancelar, X ou Esc) com o rascunho alterado pede a confirmação "Descartar alterações?".

**Quem vê o botão.**
- A tela Usuários e as rotas `/accounts/:accountId/...` já são exclusivas do titular, então quem não é titular nunca vê o botão. O servidor recusa de qualquer forma.
- A linha do titular não tem modal de edição (comportamento atual) e a API devolve `OWNER_PROTECTED`.
- O botão também não é renderizado se o alvo for o titular. Isso é defesa em profundidade, porque o modal não abre para ele.

### D13. Visão multiempresa do CRM (Etapa B desta funcionalidade)

Segue o padrão do Portal de Serviços (`CompanyScopeGuard` + `sales/overview`): **leitura consolidada por rotas próprias somente GET**. As escritas continuam por empresa, com `X-Company-Id`. Detalhes na seção 9A.

### D14. Venda confirmada trancada

Depois de confirmada, a venda **não muda por nenhum caminho além do "Editar venda" e das exceções listadas** (baixa e estorno, NFS-e, excluir e datas com `finance.edit_dates`). O "Editar venda" é `PATCH /sales/:id/confirmed`, com a permissão `sales.edit`. A trava vale para itens, valores, desconto, cliente, data da venda, datas dos itens, parcelas, número da OS, observações e anexos, e fica no domínio, não só na interface.

| Operação em venda CONFIRMED | Hoje | Depois | Onde fica a regra |
|---|---|---|---|
| `PATCH /sales/:id` (salvar rascunho) | Já recusa, com 409 genérico | 409 `SALE_LOCKED` | `SalesService.update` |
| `PATCH /sales/:id/work-order-number` | **Permite** | 409 `SALE_LOCKED`. Na confirmada, o número da OS só muda pelo "Editar venda". A rota passa a servir só ao rascunho (`sales.create`) | `SalesService.updateWorkOrder` |
| Anexar ou remover anexo | Só por `syncSaleInTx` nos salvamentos; `DELETE /files/:id` recusa anexo de venda | Sem mudança no domínio. O upload temporário aceita `sales.create` **ou** `sales.edit` | `FilesService` (já existente) |
| `PATCH /finance/.../dates` (data da venda e vencimento) | Qualquer membro | **Exceção explícita** (D17): permitido com `finance.edit_dates`. Sem a chave, as datas só mudam pelo "Editar venda" | `FinanceDatesService.update` (escreve só as datas) |
| `PATCH /sales/:id/confirmed` | Qualquer membro | `sales.edit`, mais `sales.change_price` e `finance.receive` conforme D6, mais as travas fiscais atuais (`canEditSale`) | `SalesService.updateConfirmed` |
| Baixar e estornar recebimento | Qualquer membro | Liberados, com `finance.receive` e `finance.reverse` | Já existente |
| Emitir, cancelar e corrigir NFS-e | OWNER/ADMIN | Liberados, com `sales.nfse_issue`, `sales.nfse_cancel` e `sales.nfse_edit` | D7 |
| Excluir (cancelamento auditado) | Qualquer membro | `sales.delete` | `cancelInTx` |
| Venda CANCELED ("Excluída") | Tudo trancado | Igual | Já existente |

**Fonte única.** Um helper privado `assertDraft(sale)` em `SalesService` é usado por `update` e `updateWorkOrder`. O "Editar venda" continua sendo `updateConfirmed`.

**Erros:**
- 409 `{ code: 'SALE_LOCKED', message: 'Esta venda está confirmada. Para alterar, use "Editar venda".' }`.
- Versão divergente passa a devolver 409 `VERSION_CONFLICT`, separado de `SALE_LOCKED`.

**Interface.** Na venda confirmada, o painel de detalhe deixa de oferecer a edição rápida do número da OS (`SaleDetailPanel.tsx:65`) e qualquer edição direta. Fica só o "Editar" do menu ⋯ (D15).

### D15. Menu de ações "⋯" da venda

**Onde aparece.**
- Em cada linha da tabela do Portal, em cada cartão da lista em telas pequenas e no cabeçalho do painel de detalhe.
- No detalhe, ele substitui a seção atual de cancelamento.
- Na visão multiempresa do Portal, as ações usam `item.companyId` (mesma regra da 9A.3) e o editor abre na empresa da venda.

**Itens (por enquanto):**
- **Editar.** Em rascunho, exige `sales.create` e abre a edição do rascunho. Em venda confirmada, exige `sales.edit` e abre o "Editar venda".
  - Se houver trava fiscal, o editor mostra o motivo atual (`lockReason`). O servidor decide do mesmo jeito.
- **Excluir.** Exige `sales.delete` e só aparece em venda que não está CANCELED. Abre a confirmação atual, com motivo obrigatório e o texto: "A venda ficará no histórico como Excluída. Recebimentos ou NFS-e ativos impedem a exclusão."
- Opção sem permissão não aparece. Se não sobrar nenhuma opção, o botão ⋯ também não aparece (ex.: venda Excluída ou usuário só com `sales.access`).

**Acessibilidade (padrão APG Menu Button)**
- Botão: `<button type="button" aria-haspopup="menu" aria-expanded aria-controls={menuId} aria-label="Ações da venda #12345">`. O ícone ⋯ fica com `aria-hidden`.
- Menu: `role="menu"` com `aria-label` igual ao do botão. Cada item é um `<button role="menuitem" class="dropdown-item">`.
- É uma lista de ações (widget), então o `role="menu"` é adequado, ao contrário do menu de navegação.
- Teclado:
  - Enter, Space ou ↓ abrem o menu e focam o primeiro item; ↑ abre e foca o último;
  - ↑ e ↓ circulam pelos itens; Home e End vão às pontas;
  - Esc fecha e devolve o foco ao botão; Tab fecha e segue a ordem natural; clicar fora fecha;
  - escolher um item fecha o menu e executa a ação.
- Implementação: reaproveitar `components/useDropdown.ts`, que já trata Esc, devolução do foco, setas, Home/End e clique fora. Acrescentar a abertura pelas setas e os papéis ARIA.
- Retorno do foco depois da ação:
  - Editar leva o foco ao editor;
  - Excluir abre o diálogo de confirmação; ao cancelar, o foco volta ao ⋯; ao concluir, uma mensagem é anunciada em `role="status"`.
- Área de toque do botão com pelo menos 24×24 px (WCAG 2.2, critério 2.5.8). O alvo recomendado é 40 px.
- O cartão mobile hoje é um `<button>` (`SalesPage.tsx:132`). O ⋯ precisa ser **irmão** desse botão, nunca filho, porque não pode haver elemento interativo dentro de outro. Na tabela, o clique no ⋯ não pode disparar a abertura da linha.

**Repetição.** "Excluir" fica desabilitado enquanto envia. O segundo envio recebe 409 pela `expectedVersion` (já existente).

**Custo.** O menu fica sempre montado e é aberto pela classe `is-open` (padrão do `dropdown.css`). A animação existente é de opacity/transform (composite). Não é preciso medir nada além do padrão atual.

### D16. Orientação quando falta permissão (assistente, Nero e ajuda)

**Assistente de suporte.** `support-instructions.ts` ganha uma regra fixa: se o usuário perguntar por que não tem acesso, não consegue fazer algo ou não vê uma funcionalidade, o assistente:
- apenas orienta a falar com o responsável pela conta (quem enviou o convite);
- não lista permissões, chaves, papéis ou o que falta;
- não sugere contornos, como pedir a outra pessoa para executar ou usar o login de outra pessoa;
- pode indicar o tópico "Permissões e acesso";
- quando uma ação é negada, mostra `NOT_ALLOWED_GUIDANCE`, o mesmo texto do Nero.

O modelo **não recebe** a lista de permissões do usuário. O servidor só filtra as ferramentas, então o modelo não tem o que revelar.

**Nero.** `prompt.ts` ganha a mesma regra: se o pedido não tiver ferramenta disponível, responde "Você não tem permissão para realizar essa ação. Fale com o responsável pela conta." (`NOT_ALLOWED_GUIDANCE`, o texto padrão de D10 mais a orientação).

**Novo artigo `backend/src/support/help/permissoes-e-acesso.md`**

Frontmatter:
```
id: permissoes-e-acesso
titulo: Permissões e acesso: por que não vejo uma área ou um botão
rota:
palavras-chave: [permissão, permissões, acesso, sem acesso, não aparece, não consigo, bloqueado, liberar, responsável, titular, editar venda]
```
O campo `rota` fica vazio porque nem todo usuário tem uma tela de destino.

Conteúdo mínimo:
1. **O que é.** O responsável pela conta (titular) define o que cada pessoa pode ver e fazer. Áreas sem permissão não aparecem no menu, e botões sem permissão não aparecem na tela.
2. **Acesso novo.** Todo acesso novo começa sem permissões. Até o responsável liberar, aparecem só Meu perfil e Sair.
3. **Várias empresas.** As permissões valem igualmente para todas as empresas da mesma conta. Empresas de outra conta podem ter permissões diferentes. Troque a empresa no seletor.
4. **Venda confirmada.** Fica trancada e só pode ser alterada por quem tem "Editar venda". Baixas, estornos, NFS-e e a alteração de datas e vencimentos têm permissões próprias.
5. **Como pedir acesso.** Fale com o responsável pela conta. O assistente e o Nero não alteram permissões.
6. **Para o titular.** O caminho é **Cadastros › Usuários › Editar acesso › Permissões de usuário**. O artigo explica "Todos", os tópicos, as ações e que as dependências são marcadas automaticamente.

**Na tela `/sem-acesso`:** o artigo aparece. A tela ganha o botão "Entenda como funciona o acesso", que abre o artigo no visualizador de ajuda já existente (`SupportHelp`). As rotas de ajuda são liberadas a qualquer membro.

**Artigos existentes.** Os onze artigos que citam papéis (`agenda`, `cancelar-substituir-nfse`, `certificado-digital`, `crm`, `emitir-nfse`, `empresa`, `nero-whatsapp`, `relatorios`, `series-nfse`, `tributacao`, `usuarios`) trocam frases como "visível para proprietário e administrador" por "disponível para quem tem a permissão X". O artigo `usuarios` passa a descrever o modal, as permissões e o diálogo.

**Lista de ajuda.** Todos os artigos continuam visíveis a todos. É documentação, e a navegação e as ações continuam filtradas.

### D17. "Alterar data e vencimento" no Financeiro: exceção à trava

**Chave e rótulo.** `finance.edit_dates`, com rótulo "Alterar data e vencimento". Fica **dentro do tópico Financeiro**, ao lado de "Dar baixa" (`finance.receive`) e "Cancelar baixa" (`finance.reverse`), como pedido pelo Pedro. A caixa "todos" do Financeiro e o "Todos" global a incluem, como qualquer outra ação.

**Vale só no Financeiro.** A permissão libera a alteração **apenas pela tela do Financeiro**. No Portal de Serviços, alterar datas de uma venda confirmada exige "Editar venda" (`sales.edit`), pelo "Editar" do menu ⋯.

**Dependência: `finance.access`.**
- A ação existe hoje só no Financeiro (`FinancePaymentModal.tsx:72`), e a rota lê o recebível.
- Ela não depende de `sales.access` nem de `sales.edit`. O objetivo é justamente permitir a alteração sem o "Editar venda".

**O que libera.** Numa venda **confirmada**, alterar a **data da venda** (`soldOn`) e o **vencimento de uma parcela** (`dueOn`, mais o `dueOn` do recebível), sem passar pelo "Editar venda".
- Contrato inalterado: `PATCH /finance/receivables/:saleId/payments/:iid/dates` com `{ expectedVersion, soldOn, dueOn }`.
- Regras atuais mantidas: parcela recebida na criação não tem vencimento; parcela em aberto exige vencimento.

**Sem a permissão.** A data da venda e os vencimentos só mudam pelo "Editar venda" (`sales.edit`).

**Regra no domínio (o que diferencia esta alteração das demais)**
- A trava da venda confirmada (D14) tem uma **lista fechada de exceções**, cada uma num único serviço:
  - `SalesPaymentsService`: baixa e estorno;
  - serviços de NFS-e;
  - `cancelInTx`: excluir;
  - `FinanceDatesService.update`: datas.
- `FinanceDatesService.update` é a **única** exceção que grava colunas da própria venda. Ela só pode escrever `sales.soldOn`, `sales.version`, `sales.updated_at`, `sale_installments.due_on` e `receivables.due_on`.
- Isso é garantido pela estrutura: o schema estrito aceita só `{ expectedVersion, soldOn, dueOn }`, e a única instrução de escrita é a atual. Um teste verifica que itens, valores, cliente, OS, observações e anexos não mudam.
- Continua exigindo venda CONFIRMED (rascunho é editado com `sales.create`) e a versão (`expectedVersion`), com lock na venda e na parcela, como hoje.
- Hoje a alteração de datas não grava histórico. Por ser uma exceção à trava, passa a emitir o log estruturado `sale_dates_changed`, com `saleId`, `installmentId`, `userId` e os valores anteriores e novos de `soldOn` e `dueOn`. Persistir isso no histórico da venda fica nas recomendações.

**Interface**
- O botão "Alterar datas" do modal de pagamento do Financeiro aparece só com `can('finance.edit_dates')`. Os campos continuam os de hoje: data da venda e vencimento.
- O Portal não ganha a ação nesta entrega. No Portal, datas de venda confirmada mudam pelo "Editar" do menu ⋯ (`sales.edit`).

### D18. Permissões novas aceitas

**`customers.export` — Exportar clientes** (tópico Clientes)
- Bloqueia: `GET /reports/customers.csv`, `GET /reports/customers/pdf` e o suporte `report-pdf` do tipo `customers`.
- Para o tipo `customers`, **substitui** `reports.export`. Os demais tipos continuam com `reports.export`.
- Depende de `customers.access` e de `reports.access`, porque a exportação fica na tela Relatórios.
- A consulta pelo Nero (`relatorio`) continua regida por `customers.access`, porque é leitura em conversa e não exportação de arquivo.

**`crm.assign` — Alterar responsável** (tópico CRM, área Leads e oportunidades)
- Vale para o responsável de **lead, negociação e reunião**. Depende de `crm.access`.
- É um modificador, como `change_price`. Não dá edição sozinho:
  - mudar o responsável de um lead ou de uma negociação exige `crm.edit` + `crm.assign`;
  - de uma reunião, exige `agenda.manage` + `crm.assign`.
- Sem `crm.assign`:
  - **criar** (lead com `crm.create`, reunião com `agenda.manage`) registra o próprio usuário como responsável; enviar outro responsável devolve 403;
  - **editar** não muda o responsável; enviar responsável diferente do atual devolve 403.
  - É exatamente o que o colaborador consegue fazer hoje.
- A regra fica num único lugar: `CrmPolicyService.assignee(actor, id, reassign)`.

**`support.assistant` — Usar o assistente com IA** (tópico Assistente de suporte)
- Bloqueia: `GET /support/conversation`, `POST /support/conversation/messages`, `POST /support/conversation/reset`, `POST /support/actions/:id/confirm` e `/cancel`.
- `GET /support/help` e `/help/:id` continuam liberados a qualquer membro.
- Interface sem a permissão: o painel de suporte abre **só com os tópicos de ajuda** (`SupportHelp`), sem campo de conversa e sem mencionar permissões.
- Com a permissão, valem as regras de D16, e as ações continuam exigindo a permissão de cada área.
- Na tela `/sem-acesso`, o botão do artigo funciona sempre. O chat aparece só com `support.assistant`. Acessos novos nascem sem ela, então veem só os tópicos.

**`sales.attachments_view` — Ver anexos das vendas** (tópico Vendas)
- Depende de `sales.access`.
- Cobre `GET /files`, `/files/:id` e `/files/:id/access`; `DELETE /files/:id` (upload próprio não anexado); e o campo `attachments` de `GET /sales/:id`. Sem a permissão, ele vem `null` ("não visível"), e o tipo do cliente fica `attachments: StoredFile[] | null`.
- Upload (`POST /files/uploads` e `/complete`): a rota exige `sales.attachments_view`, e o `FilesService` exige também `sales.create` ou `sales.edit`.
- **Solução do risco de `syncSaleInTx`** (que substitui a lista inteira):
  - no domínio, criar, salvar rascunho e editar a venda confirmada com `input.attachmentIds !== undefined` exige `sales.attachments_view`;
  - sem ela, o editor **omite** `attachmentIds`, e o `syncSaleInTx` preserva os anexos existentes (já retorna cedo com `undefined`, `files.service.ts:139`);
  - assim, quem não vê os anexos não consegue apagá-los, nem por engano nem de propósito.
- Não há dependência de `sales.create` ou `sales.edit` com ela: dá para criar e editar sem ver anexos (a seção some). Gerenciar anexos exige as duas permissões.

### D19. Tópicos Fiscal e Empresa

**Fiscal** = duas áreas ("Numeração" e "Controle", como no menu). Quem tem a permissão usa a tela inteira, sem uma chave separada de "só ver".

| Chave | Rótulo | Cobre |
|---|---|---|
| `fiscal.series` | Séries e numeração | Tela `/fiscal/series`: `GET /fiscal/series`, `/series/:id/adjustments`, `POST`/`PATCH /fiscal/series`, `POST /series/:id/advance`, `GET /fiscal/nfse/readiness`, `POST /fiscal/nfse/readiness/connection` |
| `fiscal.tax` | Controle de tributação | Tela `/fiscal/tributacao`: `GET`/`POST /fiscal/tax-profiles`, `PATCH /tax-profiles/:id`, `POST /tax-profiles/:id/revisions`, `POST /tax-profiles/preview` |

**Empresa** = cadastro da empresa e certificado, com permissões próprias, fora do tópico Fiscal:
- `company.access` e `company.edit`, como já estão;
- **`company.certificate`**, "Certificado digital A1", que substitui `fiscal.certificate` porque o certificado fica na tela Empresa (`CompanyPage.tsx:72,121-132`). Cobre `POST`/`DELETE /fiscal/certificate`. Depende de `company.access`.
- `GET /fiscal/certificate` passa a exigir `company.access`, porque o status do certificado aparece na tela Empresa.

**Menu lateral:** "Empresa" sai do grupo Fiscal e vai para o grupo Cadastros, para o menu ficar coerente com os tópicos (confirmado pelo Pedro). O grupo Fiscal fica com "Séries e numeração" e "Controle de tributação".

## 4. Catálogo de permissões

Regras gerais:
- O catálogo é organizado em **tópicos** e **áreas** (Glossário), na ordem do editor: Vendas, Financeiro, CRM, Relatórios, Clientes, Serviços, Empresa, Fiscal, Nero, Assistente de suporte.
- Toda ação de uma área depende do `*.access` da própria área.
- Ao marcar uma permissão, as dependências são marcadas automaticamente. Ao desmarcar, as dependentes são desmarcadas (seção 8.5).
- "Qualquer membro" significa vínculo ativo, sem permissão específica.

### 4.1 Clientes (`customers`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `customers.access` | Acessar Clientes | Tela Clientes, listar e ver | — | `GET /customers`, `GET /customers/:id`; Nero `buscar_clientes`; relatório `customers` |
| `customers.create` | Cadastrar clientes | Criar | access | `POST /customers`; Nero `criar_cliente`; suporte, rascunho de cliente; proposta com `newCustomer` (domínio) |
| `customers.edit` | Alterar clientes | Editar dados | access | `PATCH /customers/:id` (sem mudar a situação); Nero `alterar_cliente` |
| `customers.deactivate` | Desativar clientes | Desativar e reativar | access | `DELETE /customers/:id`; `PATCH` que muda a situação (domínio) |
| `customers.export` | Exportar clientes | Exportar a lista de clientes em CSV e PDF | access, `reports.access` | `GET /reports/customers.csv`, `GET /reports/customers/pdf`; suporte `report-pdf` (tipo `customers`) (D18) |

### 4.2 Serviços (`services`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `services.access` | Acessar Serviços | Tela, listar e ver | — | `GET /services`, `/:id`, `/:id/municipal-tax-codes`; Nero `buscar_servicos`; relatório `service-catalog` |
| `services.create` | Cadastrar serviços | Criar, inclusive o preço inicial | access | `POST /services`; Nero `criar_servico`; suporte, rascunho de serviço |
| `services.edit` | Alterar serviços | Editar dados e códigos municipais | access | `PATCH /services/:id` (sem preço e sem situação); `PUT`/`DELETE /services/:id/municipal-tax-codes/:ibge`; Nero `alterar_servico` |
| `services.edit_price` | Alterar preço do catálogo | Mudar `suggestedUnitPrice` | edit | `PATCH` com o preço alterado (domínio); idem no Nero |
| `services.deactivate` | Desativar serviços | Desativar e reativar | access | `DELETE /services/:id`; mudança de situação (domínio) |

### 4.3 Vendas (`sales`), Portal de Serviços

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `sales.access` | Acessar Vendas | Portal, detalhe, histórico, NFS-e (ver, XML, estado) | — | `GET /sales`, `/:id`, `/:id/history`; `GET /sales/overview` (por empresa); `GET /sales/:id/nfse/emissions`, `/state`; `GET /fiscal/nfse/emissions/:id`, `/documents/:id/xml`, `/document-events/:id`; Nero `consultar_vendas`, `consultar_venda`; suporte `find-sale`; relatório `closed-services` |
| `sales.create` | Criar vendas | Rascunho, edição de rascunho, confirmar, número da OS **no rascunho**, anexos **no rascunho** | access, `customers.access`, `services.access` | `POST /sales`, `PATCH /sales/:id`, `POST /sales/:id/confirm`, `PATCH /sales/:id/work-order-number`; Nero `criar_venda`; "Editar" do menu ⋯ em rascunho |
| `sales.edit` | Editar venda | Alterar venda confirmada (D14) | create | `PATCH /sales/:id/confirmed`; "Editar" do menu ⋯ em venda confirmada |
| `sales.delete` | Excluir venda | Cancelamento auditado (rascunho ou confirmada) | access | `POST /sales/:id/cancel`; Nero `cancelar_venda`; "Excluir" do menu ⋯ |
| `sales.change_price` | Alterar preço e desconto na venda | Preço diferente da referência ou desconto | create | Domínio, ao criar, editar o rascunho ou editar a venda confirmada (D6), em todos os canais |
| `sales.nfse_issue` | Emitir NFS-e | Prévia, emissão, retomada, conciliação de DPS | access | `POST /sales/:id/nfse/preview`, `POST /sales/:id/nfse/emissions` (sem substituição aberta), `POST /fiscal/nfse/dps/:id/reconcile`; `GET /fiscal/nfse/previews/:id` e `/pdf` |
| `sales.nfse_cancel` | Cancelar NFS-e | Pedir cancelamento e conciliar o evento | access | `POST /fiscal/nfse/documents/:id/cancel`; `POST /fiscal/nfse/document-events/:id/reconcile` (evento de cancelamento) |
| `sales.nfse_edit` | Corrigir NFS-e (substituição) | Abrir e desistir de substituição, emitir a substituta, conciliar | edit | `POST`/`DELETE /fiscal/nfse/documents/:id/substitution`; emissão com substituição aberta (domínio); reconcile de evento de substituição; prévia e leitura de prévia |
| `sales.attachments_view` | Ver anexos das vendas | Ver, baixar e gerenciar anexos (com criar/editar) | access | `GET /files`, `/files/:id`, `/files/:id/access`, `DELETE /files/:id`, `POST /files/uploads`, `/complete`; campo `attachments` de `GET /sales/:id`; `attachmentIds` nos salvamentos (D18) |

As rotas de prévia aceitam `sales.nfse_issue` **ou** `sales.nfse_edit`. `GET /fiscal/nfse/readiness` aceita `sales.nfse_issue`, `sales.nfse_edit` ou `fiscal.series`.

### 4.4 Financeiro (`finance`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `finance.access` | Acessar Financeiro | Contas a receber, resumo, detalhe | — | `GET /finance/receivables`, `/summary`, `/:saleId`; Nero `contas_a_receber`; relatório `service-receipts` |
| `finance.receive` | Dar baixa | Registrar recebimento | access | `POST /sales/:id/installments/:iid/receipts`; Nero `baixar_recebimento`; venda criada com `receivedOn` (domínio) |
| `finance.reverse` | Cancelar baixa | Estorno | access | `POST /sales/:id/receipts/:mid/reverse`; Nero `estornar_recebimento` |
| `finance.edit_dates` | Alterar data e vencimento | Pela tela do Financeiro: data da venda e vencimento em venda confirmada, sem "Editar venda" (D17). No Portal, vale `sales.edit` | access | `PATCH /finance/receivables/:saleId/payments/:iid/dates` (contrato atual) |

### Tópico CRM

O tópico CRM agrupa três áreas, cada uma com sua permissão de acesso: Leads e oportunidades (`crm.*`), Agenda (`agenda.*`) e Propostas (`proposals.*`), incluindo "Alterar preço e desconto em propostas" (`proposals.change_price`). Sem `agenda.access`, a Agenda some; sem `proposals.access`, as Propostas somem. As chaves mantêm os prefixos por área, e o agrupamento é só do catálogo e do editor. A caixa "todos" do tópico CRM marca as 13 chaves e o fechamento das dependências delas, que inclui `customers.access`, `services.access` e, por `proposals.convert`, `sales.create` e `sales.access`. Essas inclusões são anunciadas (8.5).

#### 4.5 Área Leads e oportunidades (`crm`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `crm.access` | Acessar Leads e oportunidades | Telas, listar, ver, histórico | — | `GET /crm/leads`, `/leads/:id`, `/entries`, `/history`, `/opportunities`, `/opportunities/:id`, `/pipelines`, `/capture-options`; `POST /crm/leads/duplicate-candidates`; relatórios `lead-entries`, `loss-rate`, `disqualification-rate` |
| `crm.create` | Cadastrar leads | Criar lead e entrada | access | `POST /crm/leads`, `POST /crm/leads/:id/entries`; proposta com `createOpportunity` (domínio) |
| `crm.edit` | Alterar leads e negociações | Editar, anotar, mudar etapa e status, vincular cliente (o responsável só muda com `crm.assign`) | access | `PATCH /crm/leads/:id`, `POST /crm/leads/:id/notes`, `PUT /crm/leads/:id/customer-link` (exige também `customers.access`), `PATCH /crm/opportunities/:id`, `/status`, `/stage` |
| `crm.archive` | Arquivar e restaurar | Arquivar e restaurar leads e negociações | access | `POST /crm/leads/:id/archive`, `/restore`, `POST /crm/opportunities/:id/archive`, `/restore` |
| `crm.assign` | Alterar responsável | Definir ou alterar o responsável de lead, negociação e reunião para outro membro | access | Domínio em `CrmPolicyService.assignee`, nas rotas de criar e editar leads, negociações e reuniões (D18) |

#### 4.6 Área Agenda (`agenda`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `agenda.access` | Acessar Agenda | Ver reuniões, responsáveis, histórico, notificações | `crm.access` | `GET /crm/meetings`, `/meetings/:id`, `/meetings/:id/history`, `/meetings/responsibles`, `/meeting-settings`, `/notifications`; `PATCH /crm/notifications/:id/read`; relatório `meetings` |
| `agenda.manage` | Gerenciar reuniões | Criar, editar, reagendar, mudar status, reabrir (responsável diferente de si exige `crm.assign`) | access | `POST /crm/meetings`, `/meetings/conflicts`, `PATCH /crm/meetings/:id`, `POST /meetings/:id/reschedule`, `PATCH /meetings/:id/status`, `POST /meetings/:id/reopen` |
| `agenda.settings` | Configurar Agenda | Configurações de reunião | access | `PATCH /crm/meeting-settings` |

Reunião exige um contato do CRM (`createMeetingSchema.contactId`), por isso a Agenda depende de `crm.access`.

#### 4.7 Área Propostas (`proposals`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `proposals.access` | Acessar Propostas | Listar, ver, prévia, PDF, histórico | `crm.access`, `customers.access`, `services.access` | `GET /crm/proposals`, `/proposals/:id`, `/history`, `/preview`, `/pdf`, `/proposals/prefill`, `/opportunities/:id/proposals`, `/proposal-settings` |
| `proposals.manage` | Gerenciar propostas | Criar, editar, duplicar, enviar, registrar aceite ou recusa | access | `POST /crm/proposals`, `PATCH /proposals/:id`, `POST /:id/send`, `/accept`, `/decline`, `/duplicate` |
| `proposals.change_price` | Alterar preço e desconto em propostas | Preço diferente do catálogo ou desconto | manage | Domínio (D6) |
| `proposals.convert` | Converter proposta em venda | Gerar venda a partir da proposta | access, `sales.create` | `POST /crm/proposals/:id/convert` |
| `proposals.settings` | Configurar Propostas | Configurações | access | `PATCH /crm/proposal-settings` |

### 4.8 Relatórios (`reports`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `reports.access` | Acessar Relatórios | Tela e consulta | — | `GET /reports/options`, `GET /reports/:type`; Nero `relatorio` |
| `reports.export` | Exportar relatórios | CSV e PDF | access | `GET /reports/service-catalog.csv`, `/reports/:type/pdf` (exceto o tipo `customers`, que exige `customers.export`); suporte `report-pdf` |

Cada tipo de relatório exige também a permissão de acesso do módulo de origem. A checagem fica no domínio, e `options` lista só os tipos permitidos:

| Tipo de relatório | Exige |
|---|---|
| `closed-services` | `sales.access` |
| `service-receipts` | `finance.access` |
| `lead-entries`, `loss-rate`, `disqualification-rate` | `crm.access` |
| `meetings` | `agenda.access` |
| `customers` | `customers.access` |
| `service-catalog` | `services.access` |

### 4.9 Fiscal (`fiscal`): Numeração e Controle

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `fiscal.series` | Séries e numeração | Tela inteira: ver, criar e alterar séries, avançar numeração, prontidão e teste de conexão | — | Ver D19 |
| `fiscal.tax` | Controle de tributação | Tela inteira: ver e gerenciar regras e revisões, prévia de impostos | — | Ver D19 |

Leituras de apoio a outros módulos:
- `GET /fiscal/series` aceita `fiscal.series` **ou** `sales.create`.
- `GET /fiscal/tax-profiles` e `POST /fiscal/tax-profiles/preview` aceitam `fiscal.tax` **ou** `sales.create`.
- Motivo: o editor de vendas usa esses dados (`SaleEditor.tsx:87`).

### 4.10 Empresa (`company`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `company.access` | Acessar cadastro da empresa | Tela Empresa | — | Visibilidade da tela |
| `company.edit` | Alterar dados da empresa | Editar dados e logo | access | `PATCH /companies/current`, `POST /companies/current/logo/uploads`, `/complete`, `PUT /companies/current/logo` |
| `company.certificate` | Certificado digital A1 | Enviar e desativar o A1 na tela Empresa | access | `POST`/`DELETE /fiscal/certificate` |

Rotas para qualquer membro (dados operacionais usados por Vendas, Agenda e Relatórios): `GET /companies`, `GET /companies/current`, `GET /companies/logos/access`. `POST /companies` continua restrito ao titular. `GET /fiscal/certificate` exige `company.access`.

### 4.11 E-mails: sem permissões no catálogo

O envio de e-mail é só sistêmico (convites, pelo `EmailsService.enqueueInTx`). Nenhuma tela, nenhum fluxo de propostas e nenhum componente do frontend usa as rotas `/emails`.
- `GET /emails`, `GET /emails/:id`, `GET /emails/capabilities`, `POST /emails` e `POST /emails/test` ficam **restritas ao titular** da contratação dona da empresa, pelo decorator `@AccountOwnerOnly()`. Não existe chave de catálogo para elas.
  - O `canSend` de `capabilities` passa a ser `accountOwner`.
  - A listagem mostra todo o histórico da empresa.
- `email-dispatch.service.ts`: mensagens `MESSAGE` e `TEST` só são enviadas se quem as criou **ainda for o titular**; senão terminam como `send_permission_revoked`. As demais finalidades (convites) seguem como hoje.
- O webhook do Resend não muda.
- Remover essas rotas de vez fica em "Recomendações separadas".

### 4.12 Nero (`nero`) e Assistente de suporte (`support`)

| Chave | Rótulo | Libera | Depende de | Cobre |
|---|---|---|---|---|
| `nero.use` | Usar o Nero (WhatsApp) | Página Nero, vincular WhatsApp, usar o Nero nas empresas da contratação | — | `GET /integrations/whatsapp/link/status`, `/undelivered`, `POST /challenges`, `GET /challenges/:id`, `POST /challenges/:id/confirm`; elegibilidade em `WhatsAppLinkService.eligibleCompanies` |
| `support.assistant` | Usar o assistente com IA | Conversa com o assistente no sistema e confirmação das ações dele | — | `GET /support/conversation`, `POST /support/conversation/messages`, `/conversation/reset`, `POST /support/actions/:id/confirm`, `/cancel` (D18) |

São dois tópicos separados, cada um com uma ação (decisão do Pedro). `DELETE /integrations/whatsapp/link` (desvincular) é liberado a qualquer membro. Cada ferramenta do Nero e do assistente exige ainda a chave da área correspondente.

### 4.13 Rotas sem permissão de módulo

| Rotas | Quem acessa |
|---|---|
| `auth/*`, `profile/*`, `GET /accounts`, `POST /accounts`, `/accounts/:accountId/*` (usuários e convites), aceite de convite; rotas `/emails` (4.11) | Regras atuais; usuários, convites e `/emails` só para o titular |
| `GET /files/capabilities`; `GET /support/help`, `/support/help/:id` | Qualquer membro |
| `support/actions/:id/confirm` | `support.assistant` mais a permissão da ação (seção 7.2) |
| Webhooks (Meta, Resend) e captura pública de leads | Inalteradas |

Total: **45 chaves**. Por tópico: Vendas 9, Financeiro 4, CRM 13 (Leads 5, Agenda 3, Propostas 5), Relatórios 2, Clientes 5, Serviços 5, Empresa 3, Fiscal 2, Nero 1, Assistente de suporte 1 (10 tópicos).

## 5. Modelo de dados

### 5.1 `account_members` (nova)

| Coluna | Tipo | Regra |
|---|---|---|
| `account_id` | uuid | FK `accounts`, parte da PK |
| `user_id` | uuid | FK `users`, parte da PK |
| `role_label` | varchar(20) | `CHECK IN ('OWNER','MANAGER','COLLABORATOR')` |
| `permissions` | text[] | `NOT NULL DEFAULT '{}'`; `CHECK (permissions <@ ARRAY[...catálogo...]::text[])` |
| `version` | integer | `DEFAULT 1`; incrementa a cada alteração |
| `created_at`, `updated_at` | timestamptz | — |

- PK `(account_id, user_id)`.
- O titular não tem linha. Se houver uma por engano, ela é ignorada, porque o resolvedor avalia a titularidade primeiro.
- O fechamento das dependências é validado no serviço pela função única `validate` do pacote, e não no banco. Um `CHECK` com o grafo de dependências seria frágil de manter.
- Vínculo ativo sem linha em `account_members` resulta em **nenhuma permissão** (falha fechada) e gera o log `permission_row_missing`.

### 5.2 `user_invitations` (alteração)

- Adiciona `role_label varchar(20) NOT NULL DEFAULT 'COLLABORATOR'` com o mesmo `CHECK`.
- Adiciona `permissions text[] NOT NULL DEFAULT '{}'` com o mesmo `CHECK` de catálogo.

### 5.3 `company_users.role` (legado)

- Deixa de ser lida por qualquer regra. As inserções atuais (`OWNER` ao criar empresa, `COLLABORATOR` no convite) continuam até a fase de contração, só porque a coluna é `NOT NULL`.
- Na fase de contração, a coluna e seu `CHECK` são removidos.

### 5.4 Manutenção do catálogo

- Adicionar, renomear ou remover uma chave exige uma migração que:
  1. substitui o `CHECK` em `account_members` e `user_invitations`;
  2. ajusta as linhas existentes, com a regra de preenchimento explícita (chave nova entra **negada**, salvo decisão registrada);
  3. atualiza o pacote.
- Um teste de integração compara o `CHECK` gravado em `pg_constraint` com o pacote.

## 6. Migração

### 6.1 Fase de expansão (mesma entrega, migração aplicada antes da nova versão subir)

1. Cria `account_members` e as colunas novas de `user_invitations`.
2. Preenche `account_members` para cada par contratação×usuário não titular que tenha qualquer `company_users` (ativo ou inativo) em empresas da contratação:
   - **Rótulo**: `OWNER` se tiver alguma linha `OWNER`; senão `MANAGER` se tiver alguma `ADMIN` ou `MANAGER`; senão `COLLABORATOR`.
   - **Permissões**: o conjunto equivalente ao papel **mais amplo** do usuário nas empresas da contratação (os conjuntos abaixo são aninhados, então pegar o maior não reduz ninguém):
     - `OWNER` não titular ou `ADMIN`: **todas** as chaves.
     - `MANAGER`: conjunto Gerente.
     - `COLLABORATOR`: conjunto Colaborador.
3. Convites **pendentes** na data da migração ficam com os padrões das colunas novas: rótulo `COLLABORATOR` e `permissions = '{}'`. Dentro das 24 horas, o aceite concede o acesso vazio a quem não tem vínculos ativos na contratação. Para quem já é membro ativo, apenas acrescenta os vínculos e preserva o acesso vigente (D5). Se não forem aceitos, apenas expiram. Não há evento de migração para convites.
4. Grava um evento `PERMISSIONS_MIGRATED` (actor nulo) por linha, com `changes = { source: 'legacy_role', roleLabel, permissions }`.
5. Os conjuntos ficam congelados como literais no SQL da migração. **Não** viram modelos na interface.

Conjunto **Colaborador** (34 chaves), que reproduz o que um colaborador consegue fazer hoje:
- `customers.*` (5, inclui `customers.export`; hoje qualquer membro exporta) e `services.*` (5);
- `sales.access`, `sales.create`, `sales.edit`, `sales.delete`, `sales.change_price`, `sales.attachments_view`;
- `finance.access`, `finance.receive`, `finance.reverse`, `finance.edit_dates`;
- `crm.access`, `crm.create`, `crm.edit`;
- `agenda.access`, `agenda.manage`;
- `proposals.access`, `proposals.manage`, `proposals.change_price`, `proposals.convert`;
- `reports.access`, `reports.export`;
- `company.access`, `nero.use`, `support.assistant`.

Conjunto **Gerente** (38 chaves): o conjunto Colaborador mais `crm.archive`, `crm.assign`, `agenda.settings` e `proposals.settings`. Hoje o gerente já atribui a qualquer membro.

Todas as chaves somam 45. Quem hoje alterava datas pelo Financeiro continua alterando, com `finance.edit_dates`.

Não entram em nenhum dos dois: `sales.nfse_*`, `fiscal.series`, `fiscal.tax`, `company.edit` e `company.certificate`. Hoje são exclusivos de `OWNER`/`ADMIN`. Como as duas chaves fiscais dão uso completo das telas, colaboradores e gerentes perdem a **visualização** de Séries e Tributação (confirmado pelo Pedro: quem tem a permissão tem acesso total à tela; o titular concede depois a quem precisar). O editor de vendas continua lendo esses dados com `sales.create`.

### 6.2 Compatibilidade durante o deploy

- O código antigo ignora a tabela e as colunas novas, mas não sincroniza `account_members` no aceite de convites. A compatibilidade de schema não torna o aceite antigo seguro após a migração.
- Antes da 0041, interromper a API e o worker antigos e confirmar que não há instâncias antigas nem transações de aplicação em andamento. A migração termina antes de iniciar qualquer worker novo.
- A API volta a atender com o aceite da seção 8.2. Na transação dos vínculos, aplica o acesso do convite ao primeiro vínculo ou ao ex-membro sem vínculos ativos. No aceite por membro ativo, preserva o acesso vigente.
- Convites pendentes permanecem com `permissions = '{}'`. A pausa preserva `expires_at` e os tokens. O prazo de 24 horas e a expiração normal continuam valendo.
- O rollback preserva as tabelas, colunas e dados novos. Depois da 0041, manter a API e o worker parados até que uma API compatível esteja saudável. Restaurar a disponibilidade da API legada nessa situação exigiria planejar e implantar previamente um aceite compatível.

### 6.3 Garantia para os usuários existentes

- Nenhum usuário existente perde uma capacidade que tinha **na interface**.
- A única perda é uma rota que só estava exposta pela API e a interface já escondia: `POST /fiscal/nfse/readiness/connection` passa a exigir `fiscal.series`.
- Os ganhos de visibilidade do CRM estão na seção 10.
- Convites pendentes não contam como usuários existentes. Nascem vazios (6.1, passo 3).
- O envio direto de e-mail (`POST /emails`, `/emails/test`), que era só pela API, deixa de estar disponível para gerentes e fica só com o titular (4.11).
- Colaboradores e gerentes deixam de ver as telas Séries e numeração e Controle de tributação (só visualização; nunca gerenciaram).

### 6.4 Fase de contração (entrega posterior)

- Remover `company_users.role` e seu `CHECK`.
- Remover as rotas antigas `PATCH /accounts/:id/users/:id/companies` e `PATCH /accounts/:id/user-invitations/:id/companies`.
- Remover o campo `role` legado das respostas de `/companies`.
- Requisito: telemetria ou busca no código confirmando que nada mais usa esses itens.

## 7. Fiscalização no backend

### 7.1 Componentes (cada um com uma responsabilidade)

| Peça | Responsabilidade |
|---|---|
| `packages/permissions` | Catálogo, tipos `PermissionKey`, `PermissionTopic` e `PermissionArea` (agrupamento do editor), rótulos, dependências, `closure()`, `validate()`, `dependents()` |
| `backend/src/permissions/permission-resolver.ts` | Uma consulta que, para (usuário, empresa), devolve vínculo ativo, disponibilidade da empresa, `accountOwner`, `roleLabel` e permissões efetivas. É usada por guards, Nero, suporte e workers |
| `backend/src/permissions/actor.ts` | Tipo `Actor`, `can(actor, key)`, `requirePermission(actor, key)` e a exceção `PermissionDeniedException` (403, D10) |
| `backend/src/permissions/permission.decorators.ts` | `@RequirePermission(key)`, `@RequireAnyPermission(keys)`, `@RequireAllPermissions(keys)`, `@AnyMember()`, `@AccountOwnerOnly()` |
| `CompanyGuard` (alterado) | Troca a consulta de vínculo pelo resolvedor, monta `request.actor` e aplica os metadados do decorator. Não cria um guard novo nem faz consulta extra |
| `CompanyScopeGuard` (alterado) | Resolve o `Actor` de cada empresa. No modo `companies=all`, mantém só as empresas onde a permissão declarada é satisfeita (403 se não sobrar nenhuma). No modo `companyIds`, devolve 403 se qualquer empresa pedida não tiver a permissão (falha fechada, como hoje) |

### 7.2 Regras dependentes do dado (o domínio recebe o `Actor`)

| Serviço | Regra |
|---|---|
| `SalesService.prepare` e os fluxos `create`, `createDraftInTx`, `createConfirmedInTx`, `update`, `updateConfirmed`, `confirmInTx` | `sales.change_price` (D6); `finance.receive` se houver uma parcela nova com `receivedOn`; `assertDraft` em `update` e `updateWorkOrder`, que devolve 409 `SALE_LOCKED` em venda confirmada (D14); `updateConfirmed` exige `sales.edit`; `sales.attachments_view` se `attachmentIds !== undefined` (D18) |
| `FinanceDatesService.update` | Exceção à trava (D17): exige `finance.edit_dates`; escreve só datas e vencimento; mantém versão, locks e regras atuais; emite o log `sale_dates_changed` |
| `ServicesService.update` | `services.edit_price` se mudar o preço; `services.deactivate` se mudar a situação |
| `CustomersService.update` | `customers.deactivate` se mudar a situação |
| `ProposalsService` (create, update, duplicate) | `proposals.change_price`; `customers.create` com `newCustomer`; `crm.create` com `createOpportunity` |
| `NfseIssuanceService.emit` / `resume` | `sales.nfse_edit` com substituição aberta, senão `sales.nfse_issue` |
| `NfseDocumentActionsService` | Cancelamento exige `sales.nfse_cancel`; abrir ou desistir de substituição exige `sales.nfse_edit`; reconcile de evento exige a chave do tipo do evento |
| `ReportsReadService` | Mapa tipo→módulo (seção 4.8), também em `options` |
| `CrmPolicyService` | Remove o `manager` e os escopos por responsável. `assignee(actor, id, reassign)`: sem `crm.assign`, criar só com o próprio usuário como responsável e editar sem mudar o responsável; com `crm.assign`, qualquer membro ativo. `requireManager` vira `crm.archive`, `agenda.settings` ou `proposals.settings`, conforme a rota |
| `FilesService` | Remove a flag `manager`. Anexos de venda exigem `sales.attachments_view`. Upload exige também `sales.create` ou `sales.edit`. Uploads ainda não anexados continuam visíveis só para quem enviou (P6) |
| `EmailsService` | Remove `managerRoles`. Rotas só para o titular (4.11) |
| `SalesService.get` / apresentação | `attachments: null` sem `sales.attachments_view` |
| `ReportsReadService` / exportação | Tipo `customers` exige `customers.export` em vez de `reports.export` |

Também são substituídos pelo resolvedor e pelo `Actor`, sem restar nenhuma lista de papéis:
- `companies/company-access.ts` (`COMPANY_MANAGER_ROLES`);
- `fiscal.service.ts` (`requireManager` → `fiscal.series`/`fiscal.tax`);
- `certificate.service.ts` (→ `company.certificate`);
- `nfse-preview.service.ts` (`manager`);
- `nero-policy.ts`.

### 7.3 Workers

- `nfse-processor.service.ts`: o solicitante ainda precisa ter `sales.nfse_issue`, ou `sales.nfse_edit` se for substituição.
- `nfse-event-processor.service.ts`: a chave do tipo do evento.
- `email-dispatch.service.ts`: `MESSAGE`/`TEST` exigem que o criador ainda seja o titular (4.11).
- Se a permissão foi revogada, o job falha da forma já existente ("O solicitante não possui mais permissão…").

### 7.4 Observabilidade

- Log `warn` estruturado `permission_denied`, com `userId`, `companyId`, `permission` e o ponto de entrada (rota, ferramenta ou job), sem dados pessoais.
- Log `permission_row_missing` quando falta a linha em `account_members`.
- Alterações de acesso ficam em `user_management_events`.

### 7.5 Fitness tests (impedem regressão)

1. **Rotas**: percorre os metadados do Nest. Todo handler sob `CompanyGuard` ou `CompanyScopeGuard` precisa ter exatamente um entre decorator de permissão, `@AnyMember` ou `@AccountOwnerOnly`, com chaves válidas.
2. **Zero permissão**: para cada rota com permissão declarada, um membro sem nenhuma permissão recebe 403 `PERMISSION_DENIED`. O guard roda antes da validação de entrada, então dispensa payload válido.
3. **Ferramentas**: toda `ReadTool`/`WriteOperation` do Nero e toda ferramenta ou ação do suporte declara `permission`.
4. **Catálogo × banco**: o `CHECK` em `pg_constraint` é igual ao pacote.
5. **Rótulo**: nenhum arquivo fora da lista de apresentação (lista de usuários, resposta de `/companies`, migração) referencia `role_label`/`roleLabel`/`companyUsers.role`.

## 8. API e Frontend

### 8.1 Leitura das permissões efetivas

`GET /companies`, para cada empresa:

```ts
{ id, name, accountId, logoId,
  roleLabel: 'OWNER' | 'MANAGER' | 'COLLABORATOR',
  accountOwner: boolean,
  permissions: PermissionKey[],
  role: string /* legado = roleLabel, removido na contração */ }
```

- Para o titular: `accountOwner: true`, rótulo `OWNER` e todas as chaves.
- `GET /companies/current` ganha os mesmos três campos.

### 8.2 Gestão (só o titular, rotas existentes em `/accounts/:accountId`)

**`GET users`**
- Membros e convites passam a incluir `roleLabel` e `permissions`.
- A `version` (hash) dos membros passa a incluir `account_members.version`, o rótulo e as permissões.

**`PUT users/:userId/access`** (nova; `Idempotency-Key` obrigatória; operação `MEMBER_ACCESS` em `user_management_commands`)
- Corpo: `{ version: string(64), companyIds: uuid[] (0..100, sem repetição), roleLabel, permissions: PermissionKey[] }`.
- Tudo numa única transação:
  1. trava `account_members` (cria se não existir);
  2. trava os `company_users` em ordem de `company_id`, a mesma ordem do editor atual;
  3. confere a versão;
  4. aplica vínculos e cotas (regras atuais);
  5. grava rótulo e permissões e incrementa a `version`;
  6. registra o evento `MEMBER_ACCESS_CHANGED` com a diferença.
- Resposta 200: `{ userId, version }`.
- Erros:
  - 409 `VERSION_CONFLICT`;
  - 409 `OWNER_PROTECTED` (alvo é o titular);
  - 422 `UNKNOWN_PERMISSION`;
  - 422 `PERMISSION_DEPENDENCY_MISSING`, com `{ missing: [{ permission, requires }] }`. O servidor **não** completa dependências em silêncio: ele valida;
  - 409 cota (atual);
  - 404 usuário fora da contratação;
  - 409 chave de idempotência reutilizada com outro corpo.

**`POST user-invitations`**
- Corpo: `{ name, email, companyIds, roleLabel, permissions }`. `permissions` é opcional e o padrão é `[]` (D5).
- O rótulo é obrigatório na interface, com "Colaborador" sugerido; na API, o padrão é `COLLABORATOR`.
- Para membro com vínculo `ACTIVE` em qualquer empresa da mesma contratação, retorna 409 `USER_ALREADY_LINKED` com `userId` e orienta a editar o acesso pela lista. Nenhum convite, reserva ou e-mail é criado.

**`PATCH user-invitations/:id/access`** (nova)
- Corpo: `{ version: int, companyIds, roleLabel, permissions }`, com a mesma validação e o evento `INVITATION_ACCESS_CHANGED`.
- Substitui `/companies` (ver 6.4).

**Aceite** (`accept-new` / `accept-existing`)
- Na mesma transação dos vínculos, o primeiro acesso ou a reativação de um ex-membro sem vínculos ativos aplica o rótulo e as permissões do convite em `account_members`. Um convite sem permissões concede acesso vazio nesse caso.
- Se já houver vínculo ativo na contratação, acrescenta as empresas do convite pendente e preserva rótulo, permissões e versão em `account_members`.
- Registra `INVITATION_ACCEPTED` com a diferença efetiva. Repetir o aceite com o mesmo usuário e token retorna sucesso e registra a alteração uma única vez.

**`POST users/:id/deactivate`**
- Comportamento atual mantido. A linha de `account_members` é preservada para referência e o modal a mostra se o usuário for vinculado de novo.

### 8.3 Erros no cliente

- `api/client.ts` reconhece `PERMISSION_DENIED`.
- Quando ele chega, o `QueryClient` invalida `['companies']` e mostra a mensagem do servidor (o texto padrão de D10).
- `['companies']` mantém o `refetchOnWindowFocus` padrão.

### 8.4 Uso das permissões na interface

| Peça | Responsabilidade |
|---|---|
| `frontend/src/features/permissions/usePermissions.ts` | Lê `['companies']`; expõe `can(key, companyId = ativa)`, `canInAll(key, ids)`, `accountOwner(companyId)`. Tudo derivado na renderização, sem estado próprio |
| `frontend/src/features/permissions/screens.ts` | Tabela única de telas: id, caminho, rótulo, permissão exigida. Alimenta sidebar, `SessionGate`, rota coringa, ações rápidas e a ferramenta `navigate` do suporte (que também filtra no servidor) |
| `WorkspaceLayout` | Mostra só as entradas permitidas e esconde grupos vazios. "Usuários" aparece só se `accountOwner` |
| `SessionGate` | Se a tela pedida não é permitida na empresa ativa, redireciona para a primeira permitida. Sem nenhuma, vai para `/sem-acesso`. Trocar de empresa reavalia na hora |
| Visão multiempresa | O seletor de "Ver todas" e as caixas listam só empresas com `sales.access` |

Ações rápidas:
- "Nova venda" exige `sales.create`.
- "Nova proposta" exige `proposals.manage`.
- "Novo cliente" exige `customers.create`.

Botões e campos:
- Toda checagem de papel em `FiscalPage`, `NfseSaleActions`, `NfseEmissionHistory`, `NfseDocumentActions`, `CompanyPage` e `ProposalsPage` (inclui remover o valor morto `'PROPRIETARIO'`) passa a usar `can`; o `canManage` de `FiscalPage` vira `can('fiscal.series')` ou `can('fiscal.tax')` conforme a tela.
- Botões novos condicionados:
  - Clientes e Serviços: criar, editar, desativar.
  - Vendas: menu ⋯ com "Editar" (rascunho: `sales.create`; confirmada: `sales.edit`) e "Excluir" (`sales.delete`), conforme D15.
  - Emitir, cancelar e corrigir NFS-e, cada uma com sua chave.
  - Selo "Excluída" para vendas `CANCELED`.
  - Na venda confirmada, sem edição rápida do número da OS (D14).
  - Financeiro: "Dar baixa" (`finance.receive`), "Cancelar baixa" (`finance.reverse`) e "Alterar datas" (data da venda e vencimento, só no Financeiro, com `finance.edit_dates`; D17).
  - Vendas: a seção de anexos (editor e detalhe) só aparece com `sales.attachments_view`. Sem ela, o editor não envia `attachmentIds`.
  - CRM e Agenda: o campo "Responsável" só é editável com `crm.assign`. Sem ela, mostra o próprio usuário na criação e fica somente leitura na edição.
  - Relatórios: "Exportar" no relatório de clientes exige `customers.export`.
  - Fiscal: as telas Séries e Tributação exigem `fiscal.series` e `fiscal.tax`, e não têm modo só leitura. O certificado na tela Empresa exige `company.certificate` para enviar e desativar.
  - Suporte: sem `support.assistant`, o painel mostra só os tópicos de ajuda.
  - CRM: criar, editar, arquivar e atribuir.
  - Agenda e Propostas: gerenciar e configurar.
  - Relatórios: exportar.
- Sem `sales.change_price`/`proposals.change_price`, os campos de preço unitário e desconto ficam **somente leitura** (preenchidos pela referência), com o texto padrão de D10 ligado por `aria-describedby`. O servidor continua decidindo.
- O rótulo exibido vem de `roleLabel`. Os textos de `utils/format.ts` perdem "Administrador".
- **Ação negada:** campo travado, opção desabilitada ou erro de salvamento por falta de permissão mostra `PERMISSION_DENIED_MESSAGE`, sem complemento. Botão ou área que some não ganha texto. O único complemento é a orientação do Nero e do suporte (D16). Ficam fora da regra: `/sem-acesso`, os artigos de ajuda, os 403 de vínculo ou escopo ("Sem acesso à empresa…") e o aviso da visão combinada.

### 8.5 Modal do usuário e diálogo "Permissões de usuário"

**Modal do usuário** (convite, membro, convite pendente):
- nome e e-mail (só no convite);
- Classificação (`<select>` com Proprietário, Gerente, Colaborador e o aviso de que é só identificação e não concede acesso);
- Empresas (caixas atuais);
- resumo das permissões;
- rodapé `Cancelar` · `Permissões de usuário` · `Salvar acesso`/`Enviar convite` (D12).

**Estado.** O rascunho `{ companyIds, roleLabel, permissions: Set }` pertence ao modal e é reiniciado por `key` com o id do alvo (ou "novo"). O diálogo de permissões trabalha numa cópia, conforme D12. Os estados dos níveis "Todos" e de cada módulo são **derivados** do conjunto e não ficam guardados.

**Diálogo "Permissões de usuário"**, em três níveis:
1. Caixa global **Todos**, com o texto "N de 45 marcadas" ligado por `aria-describedby`.
2. Um `<fieldset>` por **tópico**, com `<legend>` contendo a caixa "todos" do tópico. O tópico CRM mostra três subtítulos de área (Leads e oportunidades, Agenda, Propostas), sem caixa própria; cada área começa pela sua caixa "Acessar …".
3. Caixas individuais das ações, com o rótulo do catálogo. No Financeiro: Acessar Financeiro, Dar baixa, Cancelar baixa e Alterar data e vencimento. A última tem a descrição, ligada por `aria-describedby`: "Vale só na tela do Financeiro. No Portal, alterar a venda exige 'Editar venda'."

Regras:
- **Ação** marcada: adiciona o fechamento das dependências (`closure`), inclusive de outros tópicos. Exemplo: "Criar vendas" marca também Acessar Clientes e Acessar Serviços.
- **Ação** desmarcada: remove as dependentes (`dependents`). Exemplo: desmarcar Acessar Clientes desmarca Criar vendas e Acessar Propostas.
- **Tópico** (três estados):
  - marcado: todas as chaves do tópico;
  - desmarcado: nenhuma chave do tópico;
  - **misto**: algumas chaves.
  - Clicar no misto ou no desmarcado marca todas as chaves do tópico e o fechamento das dependências. Clicar no marcado desmarca todas as chaves do tópico e as dependentes em outros tópicos.
- **Todos** (dois estados, conforme o pedido do Pedro):
  - **marcado só quando o catálogo inteiro está marcado**; em qualquer outro caso fica **desmarcado** (nunca misto);
  - clicar no desmarcado marca tudo; clicar no marcado desmarca tudo;
  - assim, depois de desmarcar qualquer item, um único clique volta a marcar tudo;
  - o contador "N de 45" deixa claro o estado parcial, que a caixa não mostra.
- Cascatas são anunciadas em `aria-live="polite"` (ex.: "Também ativado: Acessar Clientes, Acessar Serviços").
- Nenhuma caixa fica desabilitada.
- Zero permissões é um estado válido e mostra a orientação "Este usuário verá apenas Meu perfil".

**Acessibilidade.**
- Checkbox nativo em todos os níveis.
- O estado misto dos **tópicos** vem da propriedade DOM `indeterminate`, aplicada por `ref` a cada renderização e exposta como `aria-checked="mixed"`.
- O **Todos** nunca usa `indeterminate`. O contador fica associado por `aria-describedby`.
- Não usar `role="switch"`.
- Space alterna; Tab e Shift+Tab percorrem; Esc cancela e devolve o foco ao botão de origem.

**Erros.** Erros 409/422 do "Salvar" aparecem no modal pai, ligados por `aria-describedby`, com foco no primeiro erro. Um 422 `PERMISSION_DEPENDENCY_MISSING` (só ocorre se o catálogo mudou entre a abertura e o envio) mostra o resumo e um atalho "Revisar permissões". Um 409 oferece recarregar os dados.

**Repetição e desempenho.**
- "Salvar" fica desabilitado durante o envio e a `Idempotency-Key` é gerada uma vez por intenção (padrão atual).
- 45 caixas de ação, 10 de tópico e 1 global, sem animação. Alternar "Todos" muda só atributos, sem alterar o layout. Verificar no React Profiler que o diálogo não re-renderiza a lista de usuários atrás dele.

### 8.6 Usuário sem nenhuma permissão

- Rota `/sem-acesso`, dentro do `WorkspaceLayout`, com a sidebar vazia (sem grupos).
- Conteúdo: título "Você ainda não tem acesso a nenhuma área" e o texto "Fale com o responsável pela conta para liberar o que você precisa".
- Continuam disponíveis: o menu do usuário (Meu perfil e Sair) e o seletor de empresa. Outra empresa, de outra contratação, pode ter permissões.
- O titular nunca chega a essa tela.
- Botão "Entenda como funciona o acesso", que abre o artigo `permissoes-e-acesso` no visualizador de ajuda (D16).
- O chat do assistente aparece só com `support.assistant`. Sem ela, o painel de suporte mostra os tópicos de ajuda (D18).

## 9. Nero e assistente de suporte

**Contexto e catálogo do Nero**
- `ExecutionContext` troca `role` por `actor`, montado pelo resolvedor em `loadExecutionContext`.
- `ReadTool` e `WriteOperation` trocam `allowed(ctx)` por `permission: PermissionKey | PermissionKey[] | 'ANY_MEMBER'`.
- `ToolRegistry` filtra o catálogo enviado ao modelo. `ActionService` confere a permissão ao propor e **de novo ao confirmar**, porque a confirmação recarrega o contexto (`nilo.service.ts:324`).
- As regras dependentes do dado (preço em `criar_venda`/`alterar_servico`, baixa na criação) são aplicadas pelo domínio, nos métodos `*InTx` chamados pelas ferramentas, recebendo `ctx.actor`.

| Ferramenta do Nero | Permissão |
|---|---|
| `buscar_clientes` | `customers.access` |
| `criar_cliente` | `customers.create` |
| `alterar_cliente` | `customers.edit` (situação: `customers.deactivate`, no domínio) |
| `buscar_servicos` | `services.access` |
| `criar_servico` | `services.create` |
| `alterar_servico` | `services.edit` (preço e situação, no domínio) |
| `consultar_vendas`, `consultar_venda` | `sales.access` |
| `criar_venda` | `sales.create` (+ domínio) |
| `cancelar_venda` | `sales.delete` |
| `contas_a_receber` | `finance.access` |
| `baixar_recebimento` | `finance.receive` |
| `estornar_recebimento` | `finance.reverse` |
| `relatorio` | `reports.access` (+ tipo no domínio) |
| `trocar_empresa`, `encerrar_assunto` | `ANY_MEMBER` |

**Sem `nero.use`**
- `WhatsAppLinkService.eligibleCompanies`, o único ponto de elegibilidade, exclui as empresas onde o usuário não tem `nero.use`.
- Sem nenhuma empresa elegível, o Nero responde: "Seu usuário não tem acesso ao Nero. Fale com o responsável pela conta." Não executa nada.
- Criar o vínculo de WhatsApp (`challenges`) exige `nero.use` na empresa ativa.
- Se a permissão é revogada com uma proposta pendente, a confirmação falha, porque a elegibilidade e o contexto são recalculados em `contextFor`.
- A página `/nero` exige `nero.use`.
- Com `nero.use`, mas pedindo algo sem a permissão correspondente, o Nero segue a mesma regra de orientação (D16).

**Assistente de suporte**
- A conversa exige `support.assistant`. Os tópicos de ajuda são livres (D18).
- `SupportContext` recebe o `Actor` do `CompanyGuard`.
- O registro de ferramentas filtra por permissão:
  - `customer-draft`: `customers.create`;
  - `service-draft`: `services.create`;
  - `find-sale`: `sales.access`;
  - `report-pdf`: `reports.export` mais o tipo;
  - `navigate`: só telas permitidas, usando a mesma tabela de telas, replicada no servidor a partir do pacote;
  - `help`: qualquer membro.
- `support/actions/:id/confirm` revalida a permissão pelo tipo da ação antes de executar.
- Regra de orientação sem revelar permissões nem sugerir contornos, e artigo `permissoes-e-acesso` (D16).

## 9A. Etapa B: visão multiempresa do CRM

**Pré-requisito:** a Etapa A precisa estar pronta (resolvedor, `Actor`, permissão declarada no `CompanyScopeGuard` e escopo do CRM por empresa, sem o filtro por responsável).

### 9A.1 Telas que recebem o filtro

| Tela | Visão combinada | Permissão por empresa |
|---|---|---|
| Leads e oportunidades (`/crm`): lista de negociações e contagens por status | Sim | `crm.access` |
| Lista de leads/contatos | Sim | `crm.access` |
| Agenda (`/agenda`): semana, resumo, lista | Sim | `agenda.access` |
| Propostas (`/propostas`): lista | Sim | `proposals.access` |
| Detalhes (lead, negociação, reunião, proposta), configurações, relatórios | **Não.** O detalhe abre sempre na empresa do registro | — |

### 9A.2 API (somente leitura)

**Rotas**
- `GET /crm/overview/leads`
- `GET /crm/overview/opportunities`
- `GET /crm/overview/meetings`
- `GET /crm/overview/proposals`
- `GET /crm/overview/responsibles` (opções do filtro de responsável)

Todas usam `@UseGuards(AccessGuard, CompanyScopeGuard)` e `Cache-Control: private, no-store`, como em `sales-overview.controller.ts`.

**Parâmetro de empresas:** exatamente um entre `companies=all` e `companyIds=a,b,...` (até 50, sem repetição). Usa o `companyScopeSchema` existente.

**Permissão declarada por rota**

| Rota | Permissão |
|---|---|
| leads, opportunities | `crm.access` |
| meetings | `agenda.access` |
| proposals | `proposals.access` |
| responsibles | `@RequireAnyPermission(['crm.access', 'agenda.access', 'proposals.access'])` |

**Validação no guard (D8 e 7.1)**
- `all`: considera só as empresas com vínculo ativo, empresa disponível e a permissão satisfeita. Se não sobrar nenhuma, 403 `PERMISSION_DENIED`.
- `companyIds`: 403 se **qualquer** empresa pedida não tiver vínculo ou permissão (falha fechada). O log `crm_overview_scope_denied` segue o padrão do log de vendas.

**Filtros aceitos.** O schema é estrito e qualquer outro parâmetro devolve 400. Toda a API valida por `parseInput`, que lança `BadRequestException`, e `/sales/overview`, o padrão citado em D13, já devolve 400. (Revisto na Etapa 14; o texto original dizia 422.)

| Rota | Filtros aceitos | Fora da visão combinada |
|---|---|---|
| leads / opportunities | `search`, `includeArchived`, `assignedUserId`, `status`, `captureKind`, `sourceLabel`, `sourceFormReference`, `utm*`, `missingField`, `from`, `to`, `periodBy`, `limit`, `offset` | `pipelineId`, `stageId`, `primaryServiceId`, `contactId` |
| meetings | `from`, `to` (máx. 366 dias), `assignedUserId`, `status`, `modality`, `search`, `limit`, `offset` | `contactId`, `opportunityId` |
| proposals | `search`, `assignedUserId`, `status`, `from`, `to`, `validFrom`, `validTo`, `limit`, `offset` | `contactId`, `customerId`, `opportunityId`, `serviceId` |

Os filtros excluídos dependem do cadastro de **uma** empresa (pipelines, etapas e serviços são por `company_id`) ou servem para aprofundar a partir de um detalhe. Eles continuam disponíveis com uma empresa só.

**Ordenação e paginação combinadas**
- Uma única consulta com `company_id IN (...)`, portanto ordem e paginação são globais e estáveis.
- As chaves de ordenação são as mesmas da visão por empresa:
  - leads, negociações e propostas: `created_at DESC, id DESC`;
  - reuniões: `starts_at ASC, id ASC`.
- Paginação por `limit`/`offset` (`pageFields`: limite padrão 20, máximo 100), com `total`.
- O desempate pelo `id` (UUID) garante uma ordem total entre empresas.

**Resposta**
- Formato: `{ items, total, limit, offset, companyIds }`.
- Em meetings, também `summary` (agendadas, concluídas, ausências, total) somado entre as empresas.
- Todo item traz `companyId`, e o frontend obtém o nome da empresa pela consulta `['companies']`.

**Regra única de filtro**
- Cada serviço (`LeadsService`, `OpportunitiesService`, `MeetingsService`, `ProposalReadService`) passa a ter `listConditions(companyIds, input)`, usada tanto pela lista por empresa quanto pela consolidada. É o mesmo padrão de `SalesService.listConditions` (`sales.service.ts:159`).
- Os escopos por responsável deixam de existir (Etapa A), então o escopo é só `company_id IN`.

**Desempenho**
- Escala informada: até 50 empresas por consulta e empresas pequenas.
- Não se cria índice novo de antemão. O Plan inclui `EXPLAIN ANALYZE` das quatro consultas com dados de teste, e um índice só entra com evidência.

### 9A.3 Escrita sempre numa empresa específica

**Rotas de escrita:** não mudam. Continuam as rotas atuais com `X-Company-Id`, e o `CompanyGuard` exige a permissão naquela empresa.

**Editar ou agir sobre um item da lista combinada**
- A empresa vem do **registro**: as chamadas usam `item.companyId`, não a empresa ativa.
- Os modais de detalhe (`CrmLeadModal`, `CrmOpportunityModal`, `MeetingDialog`, `ProposalEditor`) recebem o `companyId` do item.
- Os botões de ação dentro do detalhe usam `can(key, item.companyId)`.

**Criar com a visão combinada ativa** (Novo lead, Nova reunião, Nova proposta, ações rápidas)
- O formulário ganha o campo obrigatório **Cadastrar na empresa** (`<select>`, opção vazia "Selecione a empresa"). O rótulo não é só "Empresa" porque, no CRM, "Empresa" já nomeia a organização do lead (cadastro, detalhe e busca). Ele lista só as empresas da visão onde o usuário tem a permissão de criação: `crm.create`, `agenda.manage` ou `proposals.manage`.
- Se houver mais de uma opção, não há pré-seleção. Se houver exatamente uma, ela já vem marcada.
- Os campos que dependem da empresa (contato, negociação, serviço, pipeline, responsável) ficam desabilitados até a escolha. Trocar a empresa reinicia esses campos (`key`).

**Fora do escopo:** mover um registro existente para outra empresa.

### 9A.4 Frontend

**`components/company-scope.ts`**
- Passa a receber a área: `useCompanyScope(user, companies, area: 'sales' | 'crm', eligible: (company) => boolean)`.
- Chaves de armazenamento:
  - `gestaonf.companyView`: vendas, inalterada por compatibilidade;
  - `gestaonf.companyView.crm`: compartilhada por Leads e oportunidades, Agenda e Propostas, para que a seleção acompanhe a navegação dentro do CRM.
- Cada tela cruza a visão guardada com as suas empresas elegíveis. Se sobrarem menos de 2, usa a empresa ativa (a regra atual de `ids.length < 2` continua valendo).

**Padrão do filtro:** a **empresa ativa**, como no Portal de Serviços. A visão combinada é escolhida no seletor ("Ver todas" ou caixas) e persiste por aba (`sessionStorage`).

**Seletor**
- Usa `WorkspaceLayout` com `allowMultiple` nas três telas.
- O seletor só oferece as empresas elegíveis e só aparece com 2 ou mais.
- As linhas e cartões mostram a empresa (nome) quando a visão é combinada.
- Os filtros excluídos (9A.2) somem da interface na visão combinada.

**Agenda combinada**
- A janela da semana e os horários usam o **fuso da empresa ativa**, com o rótulo atual "Horários em X".
- Se algum compromisso exibido for de uma empresa com fuso diferente do fuso ativo, aparece o aviso "Algumas empresas usam outro fuso; horários exibidos em X" (ver P10). O aviso é derivado dos compromissos exibidos (`meeting.timezone`), porque nenhuma rota expõe o fuso de cada empresa na lista. Sem compromisso de outro fuso na semana, o aviso não aparece. (Revisto na Etapa 14.)

**Chaves das consultas:** `['crm', 'overview', area, scopeKey, ...filtros, page]`.

**Erro 403 na visão combinada:** chama `scope.clear()` e volta para a empresa ativa com uma mensagem, como `SalesPage.tsx:85`. Também invalida `['companies']` (8.3).

**Nero e Relatórios:** sem visão combinada nesta entrega.

## 10. Mudanças de comportamento explícitas

| Área | Antes | Depois |
|---|---|---|
| CRM: leads, negociações, entradas, reuniões | O colaborador via só o que estava sob sua responsabilidade | Quem tem `crm.access`/`agenda.access` vê **todos** os registros da empresa. Os colaboradores migrados passam a ver os registros dos colegas |
| CRM: atribuir responsável | O colaborador só atribuía a si mesmo; o gestor, a qualquer um | Com `crm.assign`, a qualquer membro ativo (leads, negociações e reuniões). Sem ela, criar registra o próprio usuário e editar não muda o responsável |
| CRM: editar contato | Só o responsável (para o colaborador) | Qualquer um com `crm.edit` |
| Responsáveis da agenda e filtros de relatório | O colaborador via só a si mesmo | Todos os membros |
| Relatórios de CRM | Visibilidade "ASSIGNED" para o colaborador | Sempre a empresa. O campo `visibility` passa a retornar `COMPANY` |
| E-mails diretos (só pela API) | Gerentes enviavam; colaborador via o próprio histórico | Rotas só para o titular; sem chaves no catálogo |
| Anexos de vendas | Visíveis a todos | Exigem `sales.attachments_view`. Sem ela, editar a venda preserva os anexos |
| Clientes, serviços, vendas, financeiro | Qualquer membro fazia tudo | Cada ação exige sua permissão. Migrados mantêm o que tinham; novos começam sem nada |
| Rótulo "Administrador" | Existia | Vira "Gerente" e não concede nada |
| Rótulo "Proprietário" | Dava acesso total e gestão de usuários | Só texto. Acesso total é exclusivo do titular |
| Membro `OWNER` legado não titular | Bypass implícito | Recebe todas as chaves na migração. Não gerencia usuários (já não gerenciava) |
| Teste de conexão NFS-e | Qualquer membro pela API (escondido na interface) | `fiscal.series` |
| Rota padrão `*` | `/Clientes` | Primeira tela permitida, ou `/sem-acesso` |
| Convite novo | Entrava como Colaborador com tudo liberado | Entra sem nenhuma permissão, salvo o que o titular marcar |
| CRM, Agenda, Propostas: visão de várias empresas | Só uma empresa por vez | Visão combinada opcional (padrão: empresa ativa), só leitura. A escrita é sempre numa empresa explícita |
| Edição de acesso do usuário | Modal com empresas | Modal com empresas + classificação + botão "Permissões de usuário" (diálogo empilhado); uma única gravação |
| Venda confirmada | Número da OS editável à parte; datas editáveis no Financeiro por qualquer membro | Trancada. Altera-se pelo "Editar venda" (`sales.edit`). Exceções: baixa e estorno, NFS-e, excluir e datas com `finance.edit_dates`. Erro `SALE_LOCKED` |
| Datas no Financeiro | Qualquer membro alterava a data da venda e o vencimento | Só com "Alterar data e vencimento" (`finance.edit_dates`), e só pela tela do Financeiro. No Portal, só pelo "Editar venda" |
| Ações da venda | Seção de cancelamento no detalhe; edição por fluxos separados | Menu ⋯ com Editar e Excluir, por permissão; selo "Excluída" |
| Convites pendentes na migração | Entrariam como Colaborador com tudo | Entram sem nenhuma permissão |
| Falta de permissão no suporte e no Nero | Sem regra | Orienta a falar com o responsável pela conta, sem revelar nem sugerir contorno; tópico de ajuda próprio |
| Telas Séries e Tributação | Todos viam; só OWNER/ADMIN gerenciavam | Quem tem `fiscal.series`/`fiscal.tax` usa a tela inteira. Os migrados não recebem essas chaves e perdem a visualização; o titular concede a quem precisar |
| Certificado A1 | OWNER/ADMIN, na tela Empresa | `company.certificate`, no tópico Empresa |
| Exportar clientes | Qualquer membro, junto com os relatórios | `customers.export` |
| Assistente de suporte | Qualquer membro | Conversa com `support.assistant`; tópicos livres |

## 11. Segurança e riscos

| Risco | Mitigação | Teste |
|---|---|---|
| Escalada pelo rótulo "Proprietário" | O resolvedor ignora o rótulo; fitness test 5; a interface usa `accountOwner` | Membro com rótulo OWNER recebe 403 em `/accounts/:id/users` e nas rotas sem permissão |
| Membro concede a si mesmo | Só o titular edita; o titular não é editável | `PUT access` por não titular recebe 403; com o titular como alvo, 409 `OWNER_PROTECTED` |
| IDOR entre contratações | `accountId` da rota conferido contra a titularidade; empresas validadas na contratação (regra atual) | `PUT access` com empresa de outra contratação recebe 404/422 |
| Chave inválida ou dependência quebrada gravada | `validate` no serviço mais `CHECK` no banco | 422 e violação de `CHECK` |
| Ponto de entrada esquecido | Decorator ou campo obrigatório; fitness tests 1 a 3; checagens de dado no domínio | Teste de zero permissão em todas as rotas |
| Burlar o preço pelo Nero, pela proposta ou por desconto de 100% | `prepare()` e domínio de propostas comparam com a referência | Casos em HTTP e no Nero |
| Vazamento por agregação (relatórios, CSV, PDF, multiempresa, `find-sale`) | Mapa tipo→módulo; filtro por empresa no scope guard; ferramentas filtradas | Testes dedicados |
| Ação revogada já em andamento | Confirmação do Nero revalida; workers revalidam. Requisição HTTP em curso conclui (janela de uma requisição, aceita) | Enfileira, revoga, processa e o job falha |
| Edição concorrente do acesso | Versão e lock em ordem fixa; idempotência | Dois `PUT` simultâneos: um retorna 409 |
| Linha de permissão ausente | Falha fechada e log | Vínculo sem linha recebe 403 |
| Deploy com código antigo | Expansão compatível (6.2) | Teste da migração |
| Novo pacote no build | Dockerfiles e compose precisam copiar `packages/permissions` | Build do frontend e do backend no CI e no compose |
| Visão combinada do CRM incluir empresa sem o módulo (contratações diferentes têm conjuntos diferentes) | Permissão declarada no `CompanyScopeGuard`, avaliada empresa a empresa | `all` exclui a empresa sem `crm.access`; `companyIds` com ela devolve 403 |
| Escrita na empresa errada a partir da lista combinada | Chamadas usam `item.companyId`; criação exige a escolha explícita da empresa | E2E: editar um item da empresa B com a ativa A grava em B |
| Filtro com ID de outra empresa | Filtros dependentes de empresa recusados no schema combinado | 400 com `pipelineId` na rota overview |
| Esc fechar os dois modais / perder o rascunho | O pai ignora o teclado enquanto o filho está aberto; cópia com Aplicar/Cancelar; confirmação de descarte | E2E de teclado |
| Alterar venda confirmada por rota lateral (OS, anexo) | `assertDraft` no domínio; `syncSaleInTx` só nos salvamentos | 409 `SALE_LOCKED` em `work-order-number` |
| A exceção de datas virar um atalho para alterar outros dados | Schema estrito; escrita restrita às colunas de data | Teste verifica que só as datas mudam |
| Data da venda alterada depois de NFS-e autorizada (comportamento atual, sem checagem fiscal) | Mantido nesta entrega; log `sale_dates_changed` | Recomendação separada |
| Botão ⋯ dentro do cartão-botão (interativo aninhado) | ⋯ como irmão; o clique não propaga para a linha | E2E de teclado e axe |
| O assistente revelar permissões ou sugerir contorno | O modelo não recebe a lista de permissões; regra fixa nas instruções | Teste de contrato das instruções e roteiro manual de perguntas |
| "Todos" desmarcado com 44 de 45 confundir o titular | Contador "N de 45" associado | E2E verifica o contador e o clique único |
| Usuário sem ver anexos apagá-los pelo editor | Domínio exige `sales.attachments_view` quando `attachmentIds` é enviado; o editor omite o campo | 403 com `attachmentIds`; anexos preservados sem o campo |
| Troca de responsável sem permissão por outra rota | Regra única em `CrmPolicyService.assignee`, usada em criar e editar de leads, negociações e reuniões | Matriz criar/editar × com/sem `crm.assign` |
| Exportação de clientes por outro caminho | Tipo `customers` exige `customers.export` no CSV, no PDF e no `report-pdf` do suporte | Testes dos três caminhos |

## 12. Critérios de aceite

1. O titular acessa tudo em todas as empresas da contratação; sua linha não tem botão de edição e a API devolve `OWNER_PROTECTED`.
2. Um membro com rótulo "Proprietário" e sem permissões não vê nenhum módulo e recebe 403 `PERMISSION_DENIED` nas rotas de módulo protegidas por permissão e 403 `ACCOUNT_OWNER_REQUIRED` nas rotas de gestão de usuários, com a mesma mensagem padronizada de D10.
3. Um convite enviado depois da entrega, sem marcar nada, gera um membro que vê só `/sem-acesso`, Meu perfil e Sair; o Nero responde que ele não tem acesso.
4. Com Clientes desmarcado, a tela, o item do menu, a ação rápida "Novo cliente", a busca de clientes no Nero e o rascunho de cliente no suporte desaparecem, e `GET /customers` devolve 403.
5. Marcar "Criar vendas" marca também Acessar Vendas, Clientes e Serviços, e a mudança é anunciada. Desmarcar Acessar Clientes desmarca Criar vendas e Acessar Propostas.
6. A caixa de cada **tópico** mostra o estado misto quando parcial (`indeterminate`, exposto como `aria-checked="mixed"`), e clicar no misto marca todas as ações do tópico. O **Todos** fica marcado só com as 45 chaves marcadas; com qualquer item desmarcado, fica desmarcado (nunca misto), e um único clique marca tudo de novo. O contador "N de 45" é anunciado. Tudo funciona só pelo teclado.
7. Sem `sales.change_price`, criar ou editar venda com preço diferente da referência ou com desconto devolve 403, na API e pelo Nero; manter o preço já gravado é permitido; serviço sem preço aceita qualquer preço.
8. Sem `sales.delete`, "Excluir venda" some e `POST /sales/:id/cancel` e `cancelar_venda` são negados; com ela, a venda fica CANCELED com histórico e as travas atuais continuam valendo.
9. Sem `sales.edit`, o "Editar" some do menu ⋯ das vendas confirmadas, e `PATCH /sales/:id/confirmed` devolve 403.
10. As permissões de NFS-e se separam corretamente:
    - emitir exige `sales.nfse_issue`;
    - cancelar exige `sales.nfse_cancel`;
    - abrir substituição e emitir a substituta exigem `sales.nfse_edit`;
    - revogar a permissão depois de enfileirar faz o worker falhar com a mensagem atual.
11. Na visão multiempresa, "Ver todas" lista só empresas com `sales.access`; pedir explicitamente uma empresa sem a permissão devolve 403.
12. Um colaborador migrado consegue fazer tudo o que fazia antes na interface, com duas exceções: a venda confirmada passa a ser alterada pelo "Editar venda", e as telas Séries e Tributação deixam de aparecer. Ele também passa a ver os leads de toda a empresa.
13. A migração produz os conjuntos da seção 6.1 para COLLABORATOR (34), MANAGER (38), ADMIN e OWNER não titular (45) e papéis mistos, cada um com o evento `PERMISSIONS_MIGRATED`. Convites pendentes ficam com `permissions = '{}'`. O aceite concede acesso vazio a quem não tem vínculo ativo e preserva o acesso vigente de quem já é membro ativo (D5).
14. Toda alteração de acesso gera um evento com a diferença; repetir a mesma `Idempotency-Key` não duplica o evento.
15. Os cinco fitness tests passam, e falham se for adicionada uma rota ou ferramenta sem permissão.
16. Revogar uma permissão vale na requisição seguinte do usuário afetado, sem relogar; a interface se atualiza após o 403 ou ao recuperar o foco.
17. No modal do usuário, o botão `Permissões de usuário` fica ao lado de "Salvar" e abre um diálogo empilhado. Nesse diálogo:
    - Esc ou Cancelar fecham só o diálogo e o foco volta ao botão;
    - Aplicar atualiza o resumo no modal;
    - nada é gravado até o "Salvar" do modal.
18. Num convite novo, é possível marcar permissões antes de enviar, e o convite é criado com elas num único comando. Sem marcar nada, nasce sem permissões.
19. O botão não existe para o titular, e quem não é titular não acessa a tela Usuários nem as rotas de gestão (403).
20. Usuário vinculado a A e B com `crm.access` nas duas: em "Ver todas", vê as negociações de A e B juntas, ordenadas por criação mais recente, com paginação e total corretos, e cada linha identifica a empresa.
21. Se B pertence a outra contratação onde o usuário não tem `crm.access`: B não aparece no seletor, `companies=all` traz só A e `companyIds=A,B` devolve 403.
22. Com a visão combinada, "Novo lead" exige escolher a empresa (sem pré-seleção quando há 2 ou mais opções). Editar um registro da lista grava na empresa do registro.
23. Na Agenda combinada, o resumo soma as empresas e os horários usam o fuso indicado.
24. Em venda confirmada:
    - `PATCH /sales/:id/work-order-number` e `PATCH /sales/:id` devolvem 409 `SALE_LOCKED`;
    - baixa, estorno, NFS-e e excluir funcionam com as respectivas permissões;
    - o "Editar venda" altera itens, valores, OS, datas e anexos.
25. Cada venda tem o botão "Ações da venda #N", que segue o padrão APG Menu Button (Enter, Space e ↓ abrem e focam o primeiro item; ↑ foca o último; setas circulam; Esc fecha e devolve o foco). Mostra só "Editar" e "Excluir" permitidos e some quando não sobra nenhum. Excluir pede motivo e marca a venda como "Excluída".
26. As rotas `/emails` devolvem 403 para quem não é titular. O dispatch não envia `MESSAGE`/`TEST` de criador que deixou de ser titular. O convite por e-mail continua sendo enviado.
27. O artigo "Permissões e acesso" está na lista de ajuda e abre pela tela `/sem-acesso`. Os onze artigos não citam mais papéis como condição de acesso.
28. Perguntado "por que não consigo ver o Financeiro?", o assistente orienta a falar com o responsável pela conta, sem citar permissões nem sugerir alternativa.
29. Sem `finance.edit_dates`, o botão "Alterar datas" não aparece no Financeiro e a rota `/dates` devolve 403. Com ela, e sem `sales.edit`, o usuário altera a data da venda e o vencimento de uma venda confirmada, e nenhum outro campo da venda muda.
30. No diálogo de permissões, o tópico Financeiro mostra "Acessar Financeiro", "Dar baixa", "Cancelar baixa" e "Alterar data e vencimento". Ligar o tópico marca as quatro; marcar "Alterar data e vencimento" liga Acessar Financeiro. No Portal, sem `sales.edit`, o "Editar" do menu ⋯ não aparece em venda confirmada, mesmo com `finance.edit_dates`.
31. Sem `customers.export`, o botão de exportar do relatório de clientes some, e `customers.csv`/PDF devolvem 403. Os demais relatórios exportam com `reports.export`.
32. Sem `crm.assign`, criar lead ou reunião registra o próprio usuário como responsável, enviar outro responsável devolve 403, e editar não muda o responsável. Com `crm.assign` e `crm.edit`, é possível atribuir a qualquer membro ativo.
33. Sem `support.assistant`, o painel de suporte mostra só os tópicos de ajuda, e as rotas de conversa devolvem 403. Os artigos continuam abrindo, inclusive em `/sem-acesso`.
34. Sem `sales.attachments_view`:
    - o detalhe e o editor não mostram anexos (`attachments: null`);
    - `GET /files` devolve 403;
    - salvar a venda sem `attachmentIds` mantém os anexos;
    - enviar `attachmentIds` devolve 403.
35. Com `fiscal.series` e sem `fiscal.tax`, aparece só "Séries e numeração", com gerência completa, prontidão e teste de conexão. O editor de vendas carrega séries e regras com `sales.create`. Enviar ou desativar o certificado na tela Empresa exige `company.certificate`.

## 13. Estratégia de testes

**Backend, integração com PostgreSQL real (vitest, `backend/tests`)**
- Resolvedor:
  - titular recebe tudo;
  - rótulo OWNER sem chaves não recebe nada;
  - falta de linha não concede nada;
  - vínculo inativo resulta em 403;
  - empresa de outra contratação usa o conjunto daquela contratação.
- Fitness tests 1 a 5 (seção 7.5), incluindo a varredura de zero permissão em todas as rotas.
- Domínio:
  - matriz de preço e desconto (venda nova, edição de rascunho, reabertura, Nero, proposta, conversão);
  - `receivedOn` exige `finance.receive`;
  - preço e situação de serviço; situação de cliente;
  - NFS-e normal × substituição × cancelamento × reconcile;
  - relatórios por tipo;
  - trava da venda confirmada: `update` e `updateWorkOrder` devolvem `SALE_LOCKED`, e `VERSION_CONFLICT` em caso de versão divergente; `updateConfirmed` exige `sales.edit`, `sales.change_price` e `finance.receive` para nova parcela recebida; escrever **antes** os testes de caracterização do comportamento atual de `updateWorkOrder` e de `/dates`;
  - `FinanceDatesService` exige `finance.edit_dates`, altera só `soldOn` e `dueOn` (os demais campos da venda ficam iguais), mantém versão e locks, e emite `sale_dates_changed`;
  - e-mails: rotas só para o titular; dispatch com criador que deixou de ser titular; envio de convite intacto;
  - `crm.assign`: matriz criar/editar de lead, negociação e reunião;
  - `customers.export`: CSV, PDF e suporte `report-pdf`;
  - `sales.attachments_view`: `attachments: null`; `attachmentIds` com e sem a permissão; upload exige também criar ou editar;
  - Fiscal: `fiscal.series` e `fiscal.tax` por rota; leituras de apoio com `sales.create`; `company.certificate`;
  - suporte: rotas de conversa com e sem `support.assistant`.
- Workers: emissão, evento e e-mail com permissão revogada entre enfileirar e processar.
- Gestão:
  - `PUT access` com chaves inválidas, dependência faltante, `OWNER_PROTECTED`, versão desatualizada, idempotência e corrida (`Promise.all` com dois `PUT`);
  - convite com permissões, bloqueio para membro ativo, primeiro vínculo, reativação de ex-membro e aceite de convite pendente com preservação do acesso de membro ativo;
  - diferença registrada nos eventos.
- Migração: semente com papéis legados, migração aplicada e comparação dos conjuntos (34, 38 e 45) e eventos; convites pendentes ficam vazios. Verificar os aceites de ex-membro e de membro ativo conforme D5.
- CRM: as novas visibilidades e regras de atribuição e arquivamento, com caracterização do comportamento atual antes da mudança.

**Nero e suporte**
- Catálogo filtrado por permissão.
- Propor, revogar e confirmar resulta em negação.
- Sem `nero.use`, não há elegibilidade e a mensagem correta é enviada.
- Confirmação de ação do suporte negada sem a permissão; `navigate` filtrado.
- Teste de contrato: `support-instructions.ts` e `prompt.ts` contêm a regra de orientação; o modelo não recebe a lista de permissões.
- O catálogo de ajuda carrega `permissoes-e-acesso` (o parser já valida o frontmatter).
- Roteiro manual com três perguntas ("por que não vejo…", "não consigo…", "como faço sem permissão…").

**Frontend (Playwright, `frontend/e2e`)**
- Menu e atalhos por permissão; URL direta para tela proibida redireciona; tela `/sem-acesso`.
- Editor: três níveis, estado misto, cascatas anunciadas e operação só por teclado (Tab, Space). Verificação automática de acessibilidade com axe, se o projeto já usar.
- Convite com zero permissões; campos de preço somente leitura; 403 provoca o refetch.
- Clique duplo em Salvar não grava duas vezes.
- Atualizar `users.spec.ts` e `sales-overview.spec.ts`.
- Diálogo empilhado: Esc, foco devolvido, Aplicar/Cancelar, descarte com confirmação, clique duplo em Salvar.
- Seletor do CRM: troca entre empresa ativa e combinada persistida por aba e compartilhada entre as três telas; empresas inelegíveis ocultas.
- Criação exige escolher a empresa; edição usa a empresa do item.
- 403 na visão combinada volta para a empresa ativa.
- Menu ⋯: teclado completo, foco devolvido, itens por permissão e por situação, sumiço sem itens, interação no cartão mobile sem disparar o cartão, clique duplo em Excluir.
- Venda confirmada sem edição rápida da OS.
- Editor: Todos em dois estados com contador; tópico com estado misto; tópico CRM anunciando a inclusão de Clientes, Serviços e Vendas.
- Tópico Financeiro com as quatro ações e cascata com Acessar Financeiro; botões "Dar baixa", "Cancelar baixa" e "Alterar datas" por permissão.
- `/sem-acesso` abre o artigo de ajuda.
- Atualizar o e2e de vendas que usa a edição de OS, se existir.
- Seção de anexos por permissão; campo Responsável somente leitura sem `crm.assign`; painel de suporte só com tópicos; telas fiscais por chave; certificado por permissão; contador "N de 45".

**Backend, visão multiempresa do CRM (Etapa B)**
- As quatro rotas overview mais responsibles: modos `all` e `ids`, empresa sem permissão (excluída ou 403), limite de 50 e repetição.
- Filtros recusados devolvem 400.
- Ordenação estável com `created_at` igual (desempate por id) entre empresas.
- `total` e `summary` corretos.
- Paridade: o mesmo filtro com uma única empresa dá o mesmo resultado na rota antiga e na overview (garante a regra única `listConditions`).
- O fitness test 1 passa a cobrir as rotas sob `CompanyScopeGuard`.

## 14. ADR sugerido: permissões por contratação, com titular como fonte do acesso total

- **Contexto.** Os papéis genéricos estão espalhados por mais de 10 serviços, e clientes, serviços, vendas e financeiro não têm nenhum controle. O Pedro quer controle por ação, com o mesmo conjunto valendo em todas as empresas do usuário.
- **Decisão.**
  - Conjunto explícito de chaves em `account_members (account_id, user_id)`.
  - Acesso total só por titularidade (`accounts.owner_user_id`); rótulo sem efeito.
  - Catálogo único num pacote compartilhado, com `CHECK` no banco.
  - Fiscalização na entrada (declarada) e no domínio (dependente do dado).
- **Alternativas descartadas.**
  - Perfis editáveis: mais estados e herança opaca.
  - Papéis com exceções: o mapa no código mudaria permissões de todos em silêncio.
  - Replicar o conjunto por vínculo: permite divergência entre empresas.
- **Consequências.**
  - Revogação imediata, sem cache.
  - Toda chave nova exige migração com regra de preenchimento.
  - Permissões diferentes por empresa no futuro exigirão uma tabela de exceções ou mover o conjunto para o vínculo (migração simples, porque a linha atual vira o valor de cada vínculo).

## Suposições

- No banco de produção, os vínculos `ADMIN`/`MANAGER` são raros ou inexistentes; nenhum fluxo do código os cria. A migração trata todos os casos de qualquer forma.
- O monorepo é publicado em conjunto (frontend e backend na mesma entrega). Mesmo assim, a migração é compatível com o código antigo.
- Os itens das listas do CRM já carregam `company_id` (as consultas usam `select()` em tabelas que têm a coluna). O Plan deve confirmar o formato público de cada resposta e acrescentar `companyId` onde faltar.

## Decisões confirmadas

- **P1. Convites pendentes.** O convite expira em 24 horas. Convites pendentes no dia da migração têm rótulo Colaborador e conjunto vazio. No aceite, esse acesso é aplicado a quem não tem vínculo ativo na contratação. Para membro ativo, o convite só acrescenta os vínculos e preserva o acesso vigente (D5).
- **P2.** O selo na interface é **"Excluída"**. O dado continua `CANCELED`.
- **P3.** A chave passa a ser **`sales.edit`**, com o rótulo **"Editar venda"**. É o fluxo atual de alterar a venda confirmada. Voltar para rascunho fica fora do escopo. Requisito associado: a venda confirmada fica trancada (D14) e ganha o menu ⋯ (D15).
- **P4.** Ligar a caixa de um tópico marca todas as ações dele, e o tópico mostra estado misto. O **Todos** global tem só dois estados: marcado apenas com o catálogo completo, desmarcado em qualquer outro caso; um clique no desmarcado marca tudo.
- **P5.** O assistente apenas orienta a falar com o responsável pela conta, sem revelar nem sugerir contorno. Foi criado o tópico de ajuda "Permissões e acesso", exibido na tela `/sem-acesso` (D16).
- **P6.** Uploads ainda não anexados continuam visíveis só para quem enviou.
- **P7.** E-mails saem do catálogo. As rotas `/emails` ficam restritas ao titular, e o envio sistêmico é preservado (4.11).
- **P8.** Preço e desconto ficam separados entre proposta e venda. O CRM é um tópico próprio com três áreas, e cada cadastro tem o seu tópico (seção 4 e 8.5).
- **P9.** O filtro do CRM abre na empresa ativa.
- **P10.** A Agenda combinada usa o fuso da empresa ativa, com aviso.
- **P11.** Sem filtros de pipeline, etapa e serviço na visão combinada.
- **P12.** A seleção do CRM é independente da seleção do Portal.
- **Financeiro.** O tópico tem "Dar baixa" (`finance.receive`), "Cancelar baixa" (`finance.reverse`) e "Alterar data e vencimento" (`finance.edit_dates`). Esta última vale só na tela do Financeiro e é a exceção explícita à trava da venda confirmada (D17); no Portal, alterar datas exige "Editar venda".
- **Sugestões aceitas:** `customers.export`, `crm.assign`, `support.assistant`, `sales.attachments_view` (D18). Não entram: confirmar venda, resumo financeiro, totais do Portal, áudio no Nero, avançar numeração e baixar XML/PDF.
- **Fiscal.** Duas áreas com uso completo: `fiscal.series` ("Numeração") e `fiscal.tax` ("Controle"). O cadastro da empresa e o certificado A1 (`company.certificate`) ficam no tópico Empresa (D19).
- **Nero editar venda:** fora desta entrega (o Nero ainda não tem a ferramenta); registrado em "Fora do escopo".
- **Telas fiscais:** quem tem `fiscal.series`/`fiscal.tax` tem acesso total à respectiva tela. Os migrados não recebem essas chaves (perdem a visualização) e o titular concede a quem precisar.
- **Menu:** "Empresa" passa para o grupo Cadastros.
- **Nero e assistente com IA:** tópicos separados ("Nero" e "Assistente de suporte"), não agrupados.

## Fora do escopo / recomendações separadas

- Contração da seção 6.4 numa entrega própria.
- Delegar a gestão de usuários a não titulares, com a regra "só concede o que tem e não edita a si mesmo".
- Transição real de CONFIRMED para DRAFT.
- Remover as rotas `/emails` (sem consumidor) ou criar uma tela de e-mails, se um dia houver envio pelo usuário.
- Desativação de empresa.
- Outras ações no menu ⋯ (ex.: duplicar venda, imprimir).
- Registrar a alteração de datas no histórico da venda (`GET /sales/:id/history`).
- Avaliar o bloqueio, ou um aviso, ao alterar a data de venda que já tem NFS-e autorizada.
- Ferramenta do Nero para editar venda (rascunho e confirmada) em um passo, sem pedir para reabrir antes: quem tem `sales.edit` edita direto, com a confirmação padrão de escrita.
- Permissão "Ver configuração fiscal (somente leitura)", se o Pedro quiser recuperar a visualização sem gerência.
- **Rascunho sem parcelas (funcionalidade separada, decidida pelo Pedro em 23/11/2026).** A regra do Pedro é que a forma de pagamento só existe com a venda finalizada, mas hoje o rascunho grava parcelas (inclusive "Já recebida"): `createSaleSchema`/`updateSaleSchema` aceitam `installments`, "Registrar/Confirmar" fazem duas chamadas e "Salvar alterações" do rascunho envia as parcelas. Correção estrutural: registrar e confirmar numa chamada atômica (`createConfirmedInTx` já existe), API recusar parcelas no rascunho, editor esconder o pagamento no rascunho e decidir o destino dos rascunhos que já têm parcelas. Até lá, o bloqueio do "Já recebida" sem `finance.receive` (Plan 12.3) permanece.
- **Empresa ativa num provider único** no frontend, no lugar de um `useState` com `sessionStorage` em cada uma das 14 páginas, e um helper `storeCompanyId` ao lado de `storedCompanyId`. Eliminaria também a corrida do fallback que troca para `companies[0]` quando a empresa guardada some da lista, que ainda pode disparar uma consulta antes do `<Navigate>` (Plan 12.11).
- Atalho em Clientes para "propor numa negociação existente deste cliente", para quem tem `proposals.manage` sem `crm.create`. Depende de um filtro de negociações por cliente na API (Plan 12.6).