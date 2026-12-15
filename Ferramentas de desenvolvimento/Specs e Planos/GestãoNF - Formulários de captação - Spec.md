# GestãoNF - Formulários de captação - Spec

- **Projeto:** [[GestãoNF]] (monorepo em `C:\Users\pedro\Documents\GitHub\GestaoNF`)
- **Funcionalidade:** formulários próprios de captação de leads do CRM
- **Data:** 29/11/2026
- **Status:** aprovada pelo Pedro em 29/11/2026
- **Revisão de 30/11/2026.** Pedro confirmou acesso próprio a Formulários, com a área no tópico CRM.
- **Segunda revisão de 30/11/2026.** Pedro pediu três ajustes: a pré-visualização passa para a **direita**; o texto de ajuda dos campos foi removido por completo (interface, contratos e definição gravada); apagar a URL só volta a gerá-la a partir do nome quando o campo perde o foco.
- **Referências:** `ArquivosMD/adr-008-crm-leads-captacao-oportunidades.md`, `ArquivosMD/crm-002-planejamento-funcional.md` (seções 9 e 10), `backend/src/crm/lead-capture.service.ts`, `packages/permissions/src/catalog.ts` e `packages/permissions/src/screens.ts`

---

## 1. Contexto e objetivo

Hoje o CRM só recebe leads cadastrados manualmente (`POST /crm/leads`). O núcleo já preserva cada captação em `crm_lead_entries`, com origem e UTMs. Contato, entrada, card e histórico são criados na mesma transação, e a idempotência é garantida no banco. O tipo de captação `FORM` já existe no schema, mas nenhuma interface o usa.

**Objetivo.** A empresa cria formulários de captação dentro do GestãoNF. Cada formulário publica um link público (`/f/<slug>`) para ser colado em anúncios. Cada envio vira um lead no CRM da empresa dona do formulário, com as respostas preservadas e filtráveis por formulário.

**Por quê.** Os formulários próprios fazem parte do escopo essencial do CRM (`crm-002`, seção 1, "Formulários nativos"). Também são o primeiro canal de captação sem usuário autenticado, por isso definem o padrão de segurança e de identidade dos envios públicos.

## 2. Escopo

### 2.1 Dentro do escopo
- Cadastro de formulários em `/formularios`: listagem, criação, edição, ativação e desativação, e exclusão lógica.
- Construtor com pré-visualização ao vivo.
- Página pública `/f/<slug>`, sem login.
- Recebimento do envio, que cria entrada e card no CRM e, quando o contato é inequívoco, reaproveita um contato existente.
- Aba "Respostas do formulário" no modal da negociação.
- Filtro "Formulário" na lista de leads em `/crm`.
- Nova área de permissões "Formulários".
- Consentimento (LGPD) gravado na entrada.
- Antiabuso: honeypot, rate limit e limite de corpo.
- Registro dos pré-requisitos de produção para o go-live.

### 2.2 Fora do escopo
- Meta Lead Ads, Google Ads, LeadBooster e integrações externas de formulário.
- Embed ou envio a partir de sites de terceiros (iframe, CORS aberto).
- Captcha (entra só se houver abuso).
- Gerador de link com UTMs.
- Notificação de lead novo.
- Cor ou tema por formulário.
- Redirecionamento ou botão de WhatsApp depois do envio.
- Tipos radio, checkbox único e upload, e lógica condicional.
- Escolha de funil, responsável ou serviço por formulário.
- Restauração de formulário excluído.
- Política de retenção ou eliminação de respostas.
- Alterações na captação manual.

## 3. Decisões de negócio

| # | Decisão |
|---|---|
| D1 | Só o formulário do GestãoNF. Meta, Google, embed em site de terceiros e LeadBooster ficam fora. |
| D2 | Rota `/formularios` e item "Formulários" no menu, dentro do grupo CRM. A listagem segue o padrão de tabela dos cadastros; clicar na linha abre a edição. |
| D3 | Construtor em tela dividida: construtor à **esquerda**, pré-visualização à **direita**. No celular, abas "Editar" e "Visualizar". A pré-visualização usa o mesmo componente da página pública. |
| D4 | O Nome do formulário (nome da campanha, uso interno) é o **único** campo obrigatório para o dono. A URL é gerada automaticamente a partir do nome, e o dono pode apagá-la e editá-la antes de salvar. Título público e descrição são opcionais e editáveis. |
| D5 | A URL é `/f/<slug>`, com slug **único global** (não existe slug de empresa). O slug **nunca muda** depois de salvo, e o primeiro salvamento mostra uma confirmação avisando isso. Se o slug já existir, a sugestão ganha o sufixo "-2" (e depois "-3" e assim por diante). Há uma lista de slugs reservados. O slug de um formulário excluído fica reservado para sempre. |
| D6 | Nome, Telefone/WhatsApp e E-mail já vêm no formulário. São sempre obrigatórios e não podem ser removidos. O dono edita o título deles. Esses três campos alimentam o contato. |
| D7 | "Adicionar campo +" oferece 8 tipos: texto curto, texto longo, e-mail, telefone/WhatsApp, número, data, lista suspensa e múltipla escolha (checkboxes). Cada campo tem título, obrigatório sim/não e, nos tipos de escolha, as opções. |
| D8 | Finalizar significa colocar no ar. Os estados são ATIVO e INATIVO; o formulário inativo mostra "Este formulário não está mais recebendo respostas." Um formulário ativo pode ser editado, e as respostas guardam o snapshot das perguntas. |
| D9 | Excluir é uma exclusão lógica. O formulário some da lista e o link para de funcionar. Leads e respostas ficam intactos. O filtro em `/crm` mostra "<nome> (excluído)", e o slug continua reservado. |
| D10 | Área Formulários no tópico CRM da tela de Usuários. Acessar Formulários tem permissão própria. Criar, editar e excluir exigem acesso a Formulários. |
| D11 | O lead que chega entra na coluna "Novo lead" do funil padrão, **sem responsável** e **sem serviço de interesse**. |
| D12 | Duplicados: se o telefone normalizado **ou** o e-mail baterem com **um único** contato do CRM da empresa, esse contato é reaproveitado com **nova** entrada e **novo** card, **sem sobrescrever** nenhum dado do contato. O que foi digitado fica só na entrada. Se o telefone apontar para um contato e o e-mail para outro, ou se houver mais de um candidato, cria-se um contato novo. A sugestão de duplicados continua valendo. É uma exceção ao ADR-008 que vale só para o formulário. |
| D13 | O modal da negociação ganha a aba "Respostas do formulário" ao lado de "Histórico", visível só quando a negociação veio de um formulário. A aba mostra as respostas da entrada que originou aquele card. |
| D14 | Em `/crm`, um novo filtro "Formulário" na lista de leads, incluindo os excluídos, marcados como tal. |
| D15 | Caixa de consentimento fixa e obrigatória, com o texto "Concordo que a <empresa> use meus dados para entrar em contato sobre este pedido." Link opcional para a política de privacidade, configurado pelo dono. O texto aceito e a data ficam gravados na entrada. |
| D16 | Visual padrão do GestãoNF, com o logo da empresa (sem logo, aparece só o nome) e o rodapé "Criado com GestãoNF". Sem cor personalizada. |
| D17 | Depois do envio, a própria página mostra o agradecimento. O texto padrão é "Recebemos seus dados! Em breve a <empresa> entrará em contato." e pode ser editado pelo dono. Sem redirecionamento e sem botão de WhatsApp. |
| D18 | Nenhuma notificação de lead novo, por enquanto. |
| D19 | Os parâmetros `utm_*` da URL são gravados quando vierem. Não há gerador de link. |
| D20 | Antiabuso: honeypot, rate limit por IP e por formulário e `bodyLimit` pequeno. Captcha só se surgir abuso. Os pré-requisitos de produção são frontend com build estático e `trustProxy`. |
| D21 | Se o Título público estiver vazio, a página mostra o nome fantasia da empresa. O nome interno **nunca** aparece publicamente. |
| D22 | O título do card (negociação) é o nome do formulário no momento do envio. |
| D23 | Os membros atuais com rótulo MANAGER recebem `forms.*`, inclusive sem acesso ao CRM. Esse rótulo inclui ADMIN legado mapeado pela 0041. O titular real já recebe tudo. O rótulo OWNER em outro membro segue as permissões configuradas. |
| D24 | Rate limit: 10 envios por IP e formulário a cada 15 min, 30 envios por IP no total a cada 15 min e 500 envios por formulário por hora. |
| D25 | Nome, Telefone e E-mail ficam sempre no topo, nessa ordem. Só os campos extras sobem e descem. |
| D26 | Telefone sem DDD válido é recusado com "Informe o telefone com DDD". |
| D27 | Limites: até 30 campos adicionais por formulário e até 50 opções por campo de escolha. |
| D28 | O match de contato consulta **somente** `crm_contacts`. Clientes (`customers`) nunca são consultados nem alterados pelo envio. |

## 4. Telas e fluxos

### 4.1 Menu e rota
- `SCREENS.forms` fica em `packages/permissions/src/screens.ts`: `{ path: '/formularios', label: 'Formulários', group: 'crm', menu: true, requires: 'forms.access' }`, posicionado depois de "Propostas".
- `/formularios` usa o `SessionGate`, com página carregada sob demanda e o título "GestãoNF · Formulários".
- A seleção de empresa segue o padrão das telas de cadastro: as requisições levam `X-Company-Id`.

### 4.2 Listagem (`/formularios`)
- Tabela no padrão `customers-table`/`table-scroll`, com paginação e versão mobile em cartões, como em `ServicesPage`.
- Colunas: **Formulário** (nome interno), **Link** (`/f/<slug>` com botão "Copiar link"), **Situação** (Ativo/Inativo), **Leads** (quantidade de entradas), **Última entrada** e **Atualizado em**.
- Clicar na linha abre a edição. "Ver leads" abre `/crm?formulario=<id>&empresa=<id>` e aparece somente com `crm.access` na empresa do formulário. Ativar/Desativar e Excluir seguem as permissões de Formulários.
- Busca por nome e filtro por situação (Ativos/Inativos/Todos). Excluídos não aparecem.
- "Criar formulário" exige `forms.create`.
- Estados vazio, carregando e erro seguem o padrão existente.

### 4.3 Construtor (criação e edição)

**Layout**
- Desktop: duas colunas. A **esquerda** é o construtor; a **direita** é a pré-visualização.
- Celular: abas "Editar" e "Visualizar", com botões de alternância acessíveis (`aria-pressed`) no padrão segmentado já usado nos cadastros.

**Construtor, de cima para baixo**
1. **Configurações:**
   - Nome do formulário (obrigatório, até 200 caracteres);
   - URL: prefixo `/f/` e o slug editável;
   - Título público (opcional, até 200);
   - Descrição (opcional, até 1000);
   - Mensagem de agradecimento (opcional, até 500; vazia usa o texto padrão da D17);
   - Link da política de privacidade (opcional, só `https://`, até 500).
2. **Campos fixos:** Nome, Telefone/WhatsApp e E-mail, sempre no topo e sem botão de remover. O dono edita o título (até 200).
3. **Campos adicionais:** lista ordenável por botões "Subir"/"Descer" (sem arrastar e soltar). Cada campo tem tipo, título (obrigatório), obrigatório sim/não e, nos tipos de escolha, opções com adicionar, remover e reordenar. O botão "Adicionar campo +" abre a escolha entre os 8 tipos da D7.
4. **Consentimento:** só leitura, mostrando o texto fixo da D15.

**Slug**
- Enquanto o dono não editar o campo URL, o slug acompanha o nome automaticamente.
- Quando o dono edita a URL, o slug para de acompanhar o nome. Apagar o slug por completo deixa o campo vazio enquanto ele estiver em foco. Ao sair do campo (blur) vazio, o slug volta a ser gerado a partir do nome e retoma o acompanhamento automático.
- Antes de salvar, a interface consulta a disponibilidade. Se o slug estiver em uso ou reservado, exibe a sugestão (por exemplo, `orcamento-2`) e permite aplicá-la.
- Depois do primeiro salvamento, o slug fica só leitura, com o aviso "O link não pode ser alterado".

**Primeiro salvamento**
- Abre o diálogo "Publicar formulário?", que mostra a URL completa e o aviso "Depois de salvo, este link não poderá ser alterado."
- Ao confirmar, o formulário é criado já como **ATIVO** (D8) e o link é exibido com o botão "Copiar".

**Edições posteriores**: o salvamento usa a versão esperada. O aviso de saída com alterações não salvas protege também a navegação do histórico e a troca de empresa que redireciona. Cancelar preserva o rascunho.

**Pré-visualização**: renderiza o mesmo componente da página pública em modo pré-visualização, a partir do rascunho atual. Atualiza a cada alteração, mantém os campos interativos e deixa o botão de envio desabilitado, com a indicação "Pré-visualização".

### 4.4 Página pública (`/f/<slug>`)
- Fica fora do `SessionGate`: visitante sem login nunca é mandado para a tela de autenticação.
- A página é carregada sob demanda e faz suas requisições sem credenciais.
- **Conteúdo:**
  - logo da empresa (ou só o nome fantasia);
  - título público (ou o nome fantasia, D21);
  - descrição;
  - campos na ordem definida, com os três fixos no topo;
  - caixa de consentimento obrigatória, com link "Política de privacidade" quando configurado;
  - botão "Enviar";
  - rodapé "Criado com GestãoNF".
- **Captura de UTMs:** na abertura, lê `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` e `utm_term` da URL e os envia junto com as respostas.
- **Depois do envio:** a mensagem de agradecimento substitui o formulário na mesma página.
- **Resposta inconclusiva:** "Tentar novamente" reenvia o corpo e a chave originais. Os campos ficam bloqueados até o resultado. Limitação de taxa durante a repetição mantém a tentativa pendente.
- **Consentimento:** texto ou URL diferentes exigem nova marcação, inclusive após falha na primeira recarga.
- **Estados:**

  | Estado | O que a página mostra |
  |---|---|
  | Carregando | Indicador de carregamento |
  | Formulário ativo | O formulário |
  | Inativo | "Este formulário não está mais recebendo respostas." |
  | Não encontrado ou excluído | "Formulário não encontrado." |
  | Erro de rede | Mensagem com "Tentar novamente" |
  | Envio em andamento | Botão desabilitado, com "Enviando..." |
  | Sucesso | A mensagem de agradecimento |

- **Acessibilidade:**
  - todo campo tem `label`;
  - as escolhas múltiplas ficam em `fieldset`/`legend`;
  - são usados `required`, `type` e `autocomplete` nativos (`name`, `tel`, `email`);
  - os erros ficam ligados ao campo por `aria-describedby` e `aria-invalid`;
  - ao enviar com erro, o foco vai para o primeiro campo inválido;
  - o status de envio é anunciado com `aria-live="polite"`;
  - tudo funciona por teclado.
- **Honeypot:** um campo invisível, fora da ordem de foco e da árvore de acessibilidade, com `autocomplete="off"`.

### 4.5 CRM
- **Filtro "Formulário"** em `/crm`:
  - lista os formulários das empresas no escopo, ordenados por nome;
  - os excluídos aparecem como "<nome> (excluído)";
  - com mais de uma empresa no escopo, mostra o nome fantasia ao lado;
  - aceita `?formulario=<id>` na URL como filtro inicial. Com `empresa=<id>` e autorização para o CRM daquela empresa, consulta a empresa do formulário temporariamente. Limpar o filtro recupera a visão persistida.
- **Coluna "Origem":** quando a negociação veio de formulário e não há campanha, origem ou UTM source, mostra "Formulário: <nome>". Isso é só exibição; não grava origem suposta (`crm-002`, seção 10).
- **Modal da negociação** (`CrmOpportunityModal`): nova aba "Respostas do formulário", ao lado de "Histórico", visível só quando a entrada de origem tem formulário.
  - Mostra o nome do formulário (com "(excluído)" quando for o caso), a data do envio, cada pergunta com a resposta (ou "Não respondido"), as UTMs recebidas e o consentimento aceito (texto e data/hora).
  - Os dados vêm do snapshot; editar o formulário depois não muda o que aparece.
- **Histórico:** as atividades criadas pelo envio aparecem com o autor "Formulário".

## 5. Modelo de dados e migration

As alterações são somente aditivas. Os números das migrations são os próximos disponíveis (hoje a última é `0051_sale_drafts`). O schema vai em uma migration gerada pelo drizzle-kit, com snapshot. O trigger e o backfill inicial ficam na migration SQL manual `0053`. A `0054` corrige a elegibilidade da concessão inicial antes de disponibilizar a funcionalidade.

### 5.1 `crm_forms` (nova)

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | uuid | FK `companies`, `UNIQUE (company_id, id)` |
| `name` | varchar(200) | `length(btrim(name)) > 0` |
| `slug` | varchar(60) | `UNIQUE (slug)` global; CHECK `^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$` (3 a 60 caracteres) |
| `public_title` | varchar(200) null | |
| `description` | varchar(1000) null | |
| `fields` | jsonb | CHECK `jsonb_typeof(fields) = 'array'` |
| `thank_you_message` | varchar(500) null | null = texto padrão |
| `privacy_policy_url` | varchar(500) null | CHECK começa com `https://` |
| `status` | varchar(10) | CHECK `IN ('ACTIVE','INACTIVE')`, padrão `ACTIVE` |
| `created_by_user_id`, `updated_by_user_id` | uuid null | FKs compostas para `company_users (company_id, user_id)` |
| `deleted_at`, `deleted_by_user_id` | timestamptz / uuid null | CHECK `(deleted_at IS NULL) = (deleted_by_user_id IS NULL)`; FK composta |
| `command_namespace`, `idempotency_key`, `request_hash` | varchar / varchar(128) / char(64) | `UNIQUE (company_id, command_namespace, idempotency_key)`, no padrão de `crm_meetings` |
| `version`, `created_at`, `updated_at` | | CHECK `version >= 1` |

- Índice: `(company_id, updated_at desc, id desc)` com `deleted_at IS NULL`.
- **Trigger** `BEFORE UPDATE`:
  - recusa a mudança de `slug` (`ERRCODE 23514`);
  - recusa qualquer alteração em uma linha com `deleted_at` preenchido.
- Como não há exclusão física, o `UNIQUE (slug)` mantém o slug excluído reservado para sempre (D5, D9).

### 5.2 Estrutura de `fields`
O schema Zod em `backend/src/crm/form.schemas.ts` é a fonte única da definição.

- **Campos fixos**, sempre os três primeiros e nesta ordem: `{ id: 'name' | 'phone' | 'email', system: true, label }`.
- **Campos adicionais:** `{ id: uuid, kind, label, required, options? }`.
  - `kind` ∈ `SHORT_TEXT`, `LONG_TEXT`, `EMAIL`, `PHONE`, `NUMBER`, `DATE`, `SELECT`, `MULTI_SELECT`.
  - `options` aparece só em `SELECT` e `MULTI_SELECT`: `[{ id: uuid, label }]`, de 1 a 50 opções, rótulo de 1 a 120 caracteres, sem rótulos repetidos (sem diferenciar maiúsculas) dentro do campo.
- Regras gerais:
  - `label` de 1 a 200 caracteres;
  - no máximo 30 campos adicionais;
  - `id` único no formulário e estável entre edições;
  - na criação, o `id` é gerado pela interface e validado no servidor.

### 5.3 `crm_lead_entries` (colunas novas)

| Coluna | Tipo | Regras |
|---|---|---|
| `form_id` | uuid null | FK `(company_id, form_id) → crm_forms (company_id, id)` ON DELETE RESTRICT |
| `form_response` | jsonb null | CHECK `jsonb_typeof = 'object'` quando preenchida |

- CHECKs:
  - `form_id IS NULL OR capture_kind = 'FORM'`;
  - `(form_id IS NULL) = (form_response IS NULL)`.
- Índice `(company_id, form_id, received_at desc, id desc)` com `form_id IS NOT NULL`.
- Conteúdo de `form_response`:
  - `formVersion`;
  - `answers: [{ fieldId, label, kind, value }]`, com os campos na ordem do formulário. `value` é um texto, uma data `YYYY-MM-DD`, um número normalizado em texto, `{ optionId, label }` (lista suspensa), `[{ optionId, label }]` (múltipla escolha) ou `null` quando não respondido;
  - `consent: { text, acceptedAt, privacyPolicyUrl }`.
- Outras colunas da entrada: `submitted_contact` recebe nome, telefone e e-mail digitados, `capture_kind = 'FORM'` e as colunas `utm_*` recebem os parâmetros da URL. `source_label` e `source_namespace`/`source_event_id` ficam nulos.

### 5.4 `public_request_limits` (nova)
- Colunas: `key char(64) PK` (sha256 do escopo), `started_at timestamptz` e `count integer`. Índice em `started_at`.
- Mesmo mecanismo de janela fixa de `invitation_request_limits`.
- O worker apaga as linhas com mais de 1 dia, como já faz com os convites.

### 5.5 Permissões
- Os CHECKs `account_members_permissions_chk` e `user_invitations_permissions_chk` são recriados para incluir as quatro chaves novas (§8).
- A concessão inicial (D23) cobre membros com `role_label = 'MANAGER'`, incluindo ADMIN legado mapeado pela 0041. O titular real é identificado por `accounts.owner_user_id` e já recebe tudo pelo resolvedor. A migration 0054 corrige as concessões iniciais vinculadas ao rótulo OWNER e ao titular real.

## 6. Contratos de API

Os erros seguem o formato existente: `{ statusCode, code, message }` e, na validação, `{ message: 'Dados inválidos', errors: [{ path, message }] }`.

### 6.1 Autenticados (`AccessGuard` + `CompanyGuard`, `X-Company-Id`)

| Método e rota | Permissão | Contrato |
|---|---|---|
| `GET /crm/forms?search&status&limit&offset` | `forms.access` | `{ items: [{ id, name, slug, status, entryCount, lastEntryAt, updatedAt, version }], total, limit, offset }`. Excluídos não aparecem. |
| `GET /crm/forms/:id` | `forms.access` | Definição completa. Excluído ou de outra empresa devolve 404. |
| `GET /crm/forms/slug-suggestion?source=<nome ou slug>` | `forms.create` | `{ slug, available, suggestion }` |
| `POST /crm/forms` | `forms.create` | Header `Idempotency-Key`. Corpo `{ name, slug?, publicTitle?, description?, fields, thankYouMessage?, privacyPolicyUrl? }`. Resposta 201 com a definição. Slug explícito em uso ou reservado devolve 409 `SLUG_TAKEN { suggestion }`. Sem slug, o servidor gera um a partir do nome e escolhe o primeiro livre. |
| `PATCH /crm/forms/:id` | `forms.edit` | `{ expectedVersion, name?, publicTitle?, description?, fields?, thankYouMessage?, privacyPolicyUrl?, status? }`. `slug` é recusado pelo schema estrito. Versão divergente devolve 409. |
| `DELETE /crm/forms/:id` | `forms.delete` | `{ expectedVersion }`, exclusão lógica (`deleted_at`, `deleted_by_user_id`). |
| `GET /crm/overview/forms` | `crm.access` | Escopo multiempresa (`scopeQueryFields`). `{ items: [{ id, companyId, name, slug, deleted }] }`, incluindo os excluídos. |

**Alterações em rotas existentes**
- `GET /crm/opportunities`, `/crm/overview/opportunities` e as listagens de leads aceitam o filtro `formId`, que entra em `listSchema`, `listOverviewSchema`, `negotiationFilters` e `needsNegotiation`.
- `origin` passa a incluir `formId`, `formName` e `formDeleted`.
- `form_response` vem **somente** no detalhe da negociação (`GET /crm/opportunities/:id`), nunca nas listagens.

**Geração do slug**
1. Remove os acentos (NFD), passa para minúsculas e troca o que não for `[a-z0-9]` por `-`.
2. Junta hífens repetidos, remove hífens nas pontas e corta em 60 caracteres.
3. Se o resultado ficar com menos de 3 caracteres, usa `formulario`.
4. Sugestão: `<base>-2`, `<base>-3` e assim por diante, cortando a base para caber em 60 caracteres.
5. Lista de reservados como constante em `form.schemas.ts`: `f`, `api`, `app`, `admin`, `www`, `static`, `assets`, `public`, `gestaonf`, `formulario`, `formularios`, `novo`, `nova`, `editar`, `login`, `entrar`, `cadastro`, `suporte`, `ajuda`, `termos`, `privacidade`.
6. A unicidade final é garantida pelo `UNIQUE (slug)`. Uma violação em corrida vira 409 `SLUG_TAKEN` com sugestão.

### 6.2 Públicos (sem guard, `Cache-Control: no-store`)

**`GET /public/forms/:slug`**
- 200 ativo:

  ```
  {
    status: 'ACTIVE', version, title, description, fields,
    consentText, consentVersion, privacyPolicyUrl, thankYouMessage,
    company: { tradeName, logoUrl | null }
  }
  ```

  - `title` = `public_title` ou o nome fantasia (D21). `name` nunca é exposto.
  - `fields` traz `id`, `kind`/`system`, `label`, `required` e `options`.
  - `consentText` e `thankYouMessage` já vêm resolvidos com o nome fantasia. `consentVersion` identifica o par de texto e URL da política exibidos.
  - `logoUrl` é o caminho `/public/forms/<slug>/logo` na API, ou `null` quando a empresa não tem miniatura disponível. A API serve a miniatura WebP pelo slug público, sem redirecionamento nem caminho interno de armazenamento. Se a imagem falhar, a página exibe o nome da empresa.
- 200 inativo: `{ status: 'INACTIVE', title, company }`. Isso vale para formulário inativo e para empresa inativa ou indisponível (`companyAvailable`).
- 404 `FORM_NOT_FOUND`: formulário inexistente ou excluído.
- Nunca expõe IDs da empresa, de usuários ou de serviços.

**`GET /public/forms/:slug/logo`** serve a miniatura atual da empresa de um formulário existente e não excluído. A resposta usa `image/webp` e `Cache-Control: no-store`. Formulário inexistente ou excluído e miniatura indisponível retornam 404. A página busca a imagem sem credenciais.

**`POST /public/forms/:slug/submissions`**
- Header `Idempotency-Key` (uuid gerado pela página).
- Corpo:

  ```
  {
    formVersion,
    answers: { [fieldId]: string | string[] | null },
    consent: true,
    consentVersion,
    utm?: { source?, medium?, campaign?, content?, term? },
    website?: string
  }
  ```

  `website` é o honeypot. Cada UTM tem até 200 caracteres.
- Respostas:

  | Código | Quando |
  |---|---|
  | 201 `{ status: 'RECEIVED' }` | Envio aceito |
  | 200 `{ status: 'RECEIVED' }` | Repetição idempotente, ou honeypot preenchido (nada é gravado) |
  | 400 `VALIDATION` | `errors: [{ path: 'answers.<fieldId>' \| 'consent', message }]` |
  | 404 `FORM_NOT_FOUND` | Formulário inexistente ou excluído |
  | 409 `FORM_INACTIVE` | Formulário inativo ou empresa indisponível |
  | 409 `FORM_CHANGED` | `formVersion` diferente da versão atual |
  | 409 `IDEMPOTENCY_CONFLICT` | Mesma chave com corpo diferente |
  | 413 | Corpo acima do limite |
  | 429 `RATE_LIMITED` | Limite de envios atingido |

- A resposta nunca informa IDs nem se o contato já existia.

**Validação das respostas** (servidor, contra a definição vigente)

| Campo | Regra |
|---|---|
| `name` | De 1 a 200 caracteres depois de `trim` |
| `phone` (fixo) e `PHONE` | Até 64 caracteres. Valide com `phoneKey()`. Para números brasileiros, exija dois dígitos de DDD, começando em 1–9, e um número local de oito ou nove dígitos, com ou sem `+55`. Números internacionais com outro código explícito continuam seguindo a normalização vigente. Telefone inválido recebe "Informe o telefone com DDD" (D26) |
| `email` (fixo) e `EMAIL` | `trim`, minúsculas, formato de e-mail, até 254 caracteres |
| `SHORT_TEXT` | Até 300 caracteres |
| `LONG_TEXT` | Até 3000 caracteres |
| `NUMBER` | `^-?\d{1,15}([.,]\d{1,6})?$`, normalizado com ponto |
| `DATE` | Data válida `YYYY-MM-DD` |
| `SELECT` | Um `optionId` existente no campo |
| `MULTI_SELECT` | Lista de `optionId` existentes, sem repetição; ao menos um se obrigatório |

- Campo obrigatório vazio dá erro "Preencha este campo."
- Um `fieldId` desconhecido dá 400.
- `consent` diferente de `true` dá erro em `consent`: "Marque a caixa para enviar."

## 7. Fluxo do envio público

### 7.1 Antes da transação
1. Valida o envelope: `Idempotency-Key` em uuid, corpo estrito e tamanho dentro do `bodyLimit`.
2. Aplica o rate limit por IP: `form-submit:ip:<ip>` com 30 envios em 15 min.
3. Resolve o formulário pelo slug, numa leitura simples que inclui os excluídos. Slug inexistente dá 404.
4. Aplica o rate limit por formulário: `form-submit:ip:<ip>:form:<formId>` com 10 em 15 min e `form-submit:form:<formId>` com 500 em 60 min. Envios inválidos e honeypot também contam.
5. Honeypot preenchido: responde 200 `RECEIVED`, não grava nada e registra o log `form_submission_honeypot`.

### 7.2 Na transação, em ordem fixa
1. **Idempotência:** `lockKeys(['crm:command:<companyId>:form:<formId>:<key>'])` e busca de uma entrada com `(company_id, command_namespace = 'form:<formId>', idempotency_key = key)`.
   - Se existir e o `request_hash` for igual, devolve 200 `RECEIVED`, independentemente do estado atual do formulário.
   - Se o hash for diferente, devolve 409 `IDEMPOTENCY_CONFLICT`.
   - O hash usa `commandHash` sobre `{ formId, formVersion, answers normalizadas, consent, consentVersion, utm }`, sem honeypot. Omita `consentVersion` na serialização quando ausente para preservar a repetição de entradas legadas.
2. **Formulário:** `SELECT … FROM crm_forms … FOR SHARE`.
   - Excluído: 404.
   - Inativo, ou empresa inativa ou indisponível: 409 `FORM_INACTIVE`.
   - `version <> formVersion`, ou versão de consentimento ausente ou diferente do par de texto e política já montado na transação: 409 `FORM_CHANGED` para um novo envio. O replay de uma entrada gravada é avaliado antes.
   - Valida as respostas contra essa definição (§6.2) e monta o snapshot de `form_response`. O `FOR SHARE` serializa o envio com edição, desativação e exclusão.
3. **Normalização:** e-mail com `trim` e em minúsculas; telefone pela `phoneKey()` de `crm-normalization.ts`.
4. **Locks de match:** `lockKeys(['crm:contact-match:<companyId>:phone:<phoneKey>', 'crm:contact-match:<companyId>:email:<email>'])`.
5. **Candidatos**, somente em `crm_contacts` (D28): contatos da empresa com `archived_at IS NULL` e (`phone_key = <phoneKey>` ou `email = <email>`). Esses critérios de normalização e arquivamento são os mesmos da sugestão de duplicados (`leads.service.ts`).

   | Resultado | Ação |
   |---|---|
   | Exatamente 1 contato distinto (pelo telefone, pelo e-mail ou pelos dois) | Reaproveitar somente após obter o funil e travar o contato com `SELECT … FOR UPDATE`. Confira `archived_at` e se o telefone normalizado ou o e-mail ainda corresponde. Se o contato for arquivado ou perder ambas as correspondências, crie um novo contato. |
   | 0 contatos | Cria um contato novo. |
   | Telefone em um contato e e-mail em outro | Cria um contato novo. |
   | 2 ou mais contatos pelo mesmo critério | Cria um contato novo. |

   Um contato reaproveitado **não é alterado** (D12).
6. **Destino:** `destination()` existente, com o lock do funil da empresa e a primeira coluna (`isEntry`) do funil padrão, criado se faltar.
7. **Gravações:**
   - contato novo, quando for o caso: `name`, `email`, `phone`, `phone_key`; `assigned_user_id` e `created_by_user_id` nulos;
   - entrada: `capture_kind = 'FORM'`, `form_id`, `form_response`, `submitted_contact`, `utm_*`, `actor_user_id` nulo, `command_namespace`, `idempotency_key` e `request_hash`;
   - card: título = nome do formulário (até 200, D22), `NEW`, sem responsável e sem serviço (D11), `created_by_user_id` nulo;
   - histórico com `actor_type = 'INTEGRATION'` e `actor_user_id` nulo: `CONTACT_CREATED` (só para contato novo), `ENTRY_RECEIVED` com `{ captureKind: 'FORM', formId }` e `OPPORTUNITY_CREATED`.
8. Commit e resposta 201. Uma violação de unicidade em corrida repete a transação uma vez, como em `capture()`.

### 7.3 Concorrência (garantias)

| Situação | Mecanismo | Resultado |
|---|---|---|
| Clique duplo ou retry com a mesma chave | Advisory lock do comando + `crm_entries_command_uq` | Uma única entrada; o segundo recebe 200 |
| Dois envios simultâneos da mesma pessoa nova (chaves diferentes) | Locks de match por telefone e por e-mail | O segundo espera, encontra o contato criado pelo primeiro e o reaproveita: um contato e dois cards |
| Envio concorrendo com arquivamento do contato | `FOR UPDATE` no contato + nova checagem de `archived_at`; o arquivamento exige tratar os cards abertos | Ou o arquivamento vê o card novo e recusa, ou o envio vê o arquivamento e cria um contato novo |
| Envio concorrendo com edição, desativação ou exclusão do formulário | `FOR SHARE` no formulário + `version` | O envio usa a definição consistente ou recebe `FORM_CHANGED`, `FORM_INACTIVE` ou 404 |
| Dois donos criando o mesmo slug | `UNIQUE (slug)` | Um vence; o outro recebe `SLUG_TAKEN` com sugestão |

- A ordem dos locks é comando → formulário → match → funil → contato. Ela mantém a mesma ordem de funil e contato da captação manual.
- A captação manual não usa locks de match e continua sem deduplicar; isso foi aceito (§15).

### 7.4 Organização no backend
- **Refatorar `LeadCaptureService`:** separar a resolução do ator (usuário com `policy.access`/`policy.assignee`, ou formulário sem usuário) da persistência compartilhada de contato, entrada, card e histórico. A regra de criação continua com um único lugar de verdade.
  - `captureInTx` mantém a assinatura atual, que `proposals.service.ts` usa.
  - `CrmHistoryService.record` passa a aceitar o tipo de ator.
- A regra de match (D12/D28) fica somente no serviço de envio de formulário.
- O rate limit usa um serviço genérico em `backend/src/common/`, com a tabela `public_request_limits`.
- O Redis e as filas não são usados: o card é criado na mesma transação (ADR-008).

## 8. Permissões

| Chave | Rótulo | Requer |
|---|---|---|
| `forms.access` | Acessar Formulários | Nenhuma permissão prévia |
| `forms.create` | Criar formulários | `forms.access` |
| `forms.edit` | Alterar formulários (inclui ativar e desativar) | `forms.access` |
| `forms.delete` | Excluir formulários | `forms.access` |

- As chaves entram em `PERMISSION_KEYS` e `PERMISSIONS`. Uma nova área `{ id: 'forms', label: 'Formulários' }` entra no tópico CRM de `PERMISSION_TOPICS`, depois de "Propostas", e `PermissionAreaId` passa a incluir `'forms'`.
- A tela de usuários exibe a área automaticamente pelo catálogo.
- A permissão `forms.access` abre a gestão. Um usuário com `forms.create` também pode criar. Os totais de entradas e o horário da última entrada são dados agregados da gestão.
- A tela do CRM, as listagens de leads e negociações, os detalhes com respostas e as opções de filtro exigem `crm.access`.
- Backfill conforme a D23 (§5.5).
- Texto de negação: o padrão existente, "Você não tem permissão para realizar essa ação."

## 9. Segurança e LGPD

- **Isolamento:** no envio público, a empresa vem exclusivamente do registro do formulário, nunca da URL, de UTMs ou do corpo. As rotas autenticadas filtram por `company_id` e usam FKs compostas.
- **Superfície pública mínima:** o GET não expõe nome interno nem IDs internos. O POST responde sempre de forma genérica e não revela se o contato existia.
- **Validação estrita no servidor:** schemas Zod estritos e validação contra a definição vigente. As respostas são exibidas como texto, sem HTML.
- **Antiabuso (D20, D24):**
  - honeypot com resposta de sucesso falsa;
  - rate limit em três níveis;
  - `bodyLimit` de 64 KB nas rotas `POST /public/*`;
  - limites de tamanho por campo.
  - Captcha só se houver abuso.
- **Consentimento (D15):**
  - a caixa é obrigatória e validada no servidor;
  - o servidor monta o texto com o nome fantasia da leitura transacional e confere a versão do consentimento exibido. Grava o mesmo par de texto e política que conferiu, com `acceptedAt` (hora do servidor) em `form_response.consent`. Se o nome fantasia mudou entre a abertura e o envio, solicite recarga e nova marcação antes de aceitar.
  - A empresa é a controladora dos dados do lead.
- **Minimização:**
  - o IP não é gravado na entrada;
  - o rate limit guarda só o hash do escopo, e as linhas são apagadas depois de 1 dia;
  - os logs não levam nome, e-mail, telefone, respostas nem IP.
- **Observabilidade (logs estruturados):**
  - `form_submission_received { companyId, formId, contactReused }`;
  - `form_submission_rejected { formId, reason }`;
  - `form_submission_honeypot { formId }`;
  - `public_rate_limited { scope }`, com o escopo sem o IP.
- **Sem cookies:** a página pública faz suas requisições sem credenciais. O CORS existente basta porque a página é servida pela origem do frontend (`WEB_ORIGIN`).

## 10. Erros e mensagens

| Situação | Onde | Mensagem |
|---|---|---|
| Formulário inativo ou empresa indisponível | Página pública | "Este formulário não está mais recebendo respostas." |
| Inexistente ou excluído | Página pública | "Formulário não encontrado." |
| Campo obrigatório vazio | Campo | "Preencha este campo." |
| Telefone inválido | Campo | "Informe o telefone com DDD." |
| E-mail inválido | Campo | "Informe um e-mail válido." |
| Número ou data inválidos | Campo | "Informe um número válido." / "Informe uma data válida." |
| Consentimento não marcado | Caixa | "Marque a caixa para enviar." |
| `FORM_CHANGED` | Página pública | "Este formulário foi atualizado. Revise suas respostas e envie novamente." (a página recarrega a definição e mantém os valores pelo `fieldId`) |
| 413 | Página pública | "Respostas muito longas. Reduza o texto e tente novamente." |
| 429 | Página pública | "Muitas tentativas. Aguarde alguns minutos e tente novamente." |
| Falha de rede ou 5xx | Página pública | "Não foi possível enviar. Tente novamente." (o retry usa a mesma chave) |
| `SLUG_TAKEN` | Construtor | "Este link já está em uso. Sugestão: /f/<sugestão>" + "Usar sugestão" |
| Slug reservado ou inválido | Construtor | "Este link não está disponível." / "Use de 3 a 60 caracteres: letras minúsculas, números e hífen." |
| Conflito de versão | Construtor | A mensagem existente: "Registro alterado. Atualize os dados antes de salvar." |
| Sem permissão | Interface/API | "Você não tem permissão para realizar essa ação." |

## 11. Pré-requisitos de produção (bloqueiam a publicação de links em anúncios)

1. **Frontend com build estático:** o frontend precisa ser servido a partir do `vite build`, com fallback de SPA para `/f/*` (e para as demais rotas) até o `index.html`. Hoje o Dockerfile do frontend roda o Vite em modo dev, uma pendência conhecida.
2. **`trustProxy`:** configurar no `FastifyAdapter` (`backend/src/main.ts`) por `TRUST_PROXY`, com IPs ou faixas CIDR explícitas dos proxies reais. Vazio ou `false` desabilita a confiança. O Fastify instalado exige verificar o IP do proxy imediato.
   - Sem isso, `request.ip` é o IP do proxy e o limite de 30 envios por IP passa a valer para todos os visitantes juntos.
   - Um `trustProxy` amplo demais permite falsificar o `X-Forwarded-For` e contornar o limite.
3. **`bodyLimit` por rota:** o adaptador Nest/Fastify não tem decorator para isso. O caminho previsto é um hook `onRoute` registrado em `main.ts` antes da inicialização das rotas, aplicando 64 KB às rotas `POST /public/*`. **A comprovar com um protótipo** no início da implementação. Se não funcionar, o Plan define a alternativa antes de seguir.

## 12. Estratégia de testes

Os testes de backend rodam com PostgreSQL real e isolado, seguindo o padrão do repositório (`backend/tests`).

**Caracterização (antes da refatoração da captação)**
- Captação manual (`POST /crm/leads`), nova entrada em contato existente e caminho de propostas (`captureInTx`).
- Idempotência e conflito de hash.
- Os resultados devem continuar idênticos depois da refatoração.

**Cadastro de formulários**
- Criação com slug gerado do nome: acentos, símbolos, nome curto (vira `formulario`) e sugestões `-2`/`-3`.
- Reservados; unicidade global entre duas empresas; corrida de criação com o mesmo slug.
- Imutabilidade do slug pelo trigger, inclusive com update direto no banco.
- O slug de um formulário excluído não pode ser reutilizado.
- Validação de `fields`: três fixos no topo, até 30 campos, até 50 opções, ids únicos, rótulos repetidos.
- Idempotência da criação; `expectedVersion`; exclusão lógica e linha excluída imutável.
- Cada uma das quatro permissões, isolamento entre empresas, backfill e CHECKs aceitando as chaves novas.

**Envio público**
- Envio válido cria contato, entrada, card e histórico; não cria Cliente; o card fica em "Novo lead" do funil padrão, sem responsável e sem serviço, com o título igual ao nome do formulário.
- Histórico com `INTEGRATION`.
- O snapshot permanece igual depois de editar o formulário.
- Consentimento gravado com texto e data; UTMs gravadas.
- Validação de cada um dos 8 tipos e dos três fixos, inclusive o telefone sem DDD.
- `fieldId` desconhecido; consentimento ausente.
- Honeypot: 200 sem nenhuma gravação.
- `FORM_CHANGED`, `FORM_INACTIVE` (formulário e empresa) e 404 (inexistente e excluído).
- 429 em cada um dos três limites; 413.
- Mesma chave com mesmo corpo (uma entrada); mesma chave com corpo diferente (409).
- GET público sem `name` nem IDs internos, e com o título caindo no nome fantasia.

**Match de contato**
- Reaproveitamento por telefone (formatos `+55…`, sem 55, com máscara) e por e-mail (maiúsculas e espaços).
- Os dados do contato reaproveitado ficam inalterados.
- Telefone e e-mail no mesmo contato: reaproveita.
- Telefone e e-mail em contatos diferentes: contato novo.
- Dois contatos com o mesmo telefone: contato novo.
- Contato arquivado é ignorado.
- Um cliente com o mesmo e-mail não é consultado nem alterado.

**Concorrência** (`Promise.all`, banco real)
- N envios da mesma pessoa nova com chaves diferentes: exatamente um contato e N entradas e cards.
- N envios com a mesma chave: uma entrada.
- Envio concorrendo com arquivamento do contato: nenhum contato arquivado com card aberto criado pelo envio.
- Envio concorrendo com edição de telefone e e-mail: após travar o contato, reaproveite só se ele continuar ativo e ao menos um identificador continuar correspondente.
- Envio concorrendo com desativação, exclusão e edição do formulário.

**CRM**
- Filtro `formId` na listagem por empresa e na visão consolidada, inclusive para formulário excluído.
- `form_response` ausente nas listagens e presente no detalhe.
- `origin.formName` e `formDeleted`.

**Frontend** (o repositório não tem infraestrutura de testes de frontend; roteiro manual registrado no Plan)
- Construtor: slug acompanha o nome até ser editado; confirmação no primeiro salvamento; slug só leitura depois de salvo; campos fixos sem remoção e fora da reordenação; adicionar, remover e reordenar campos e opções; pré-visualização refletindo o rascunho; abas no celular; clique duplo em salvar cria um só formulário; sugestão em `SLUG_TAKEN`; aviso de saída sem salvar.
- Página pública: os 8 tipos; teclado (Tab, Shift+Tab, Space, Enter); foco no primeiro erro; erros anunciados; clique duplo em enviar; sucesso; inativo; não encontrado; `FORM_CHANGED` mantendo os valores; honeypot invisível ao leitor de tela; UTMs enviadas.
- `/crm`: filtro com os excluídos marcados, `?formulario=` e aba "Respostas do formulário" só para negociações de formulário.
- Performance: página pública em build de produção, Lighthouse mobile com throttling, LCP ≤ 2,5 s e INP ≤ 200 ms. Construtor com 30 campos: digitar num título sem long tasks (Profiler e painel Performance com CPU 4×).

## 13. Critérios de aceitação

1. Quem tem `forms.access` vê "Formulários" no grupo CRM e acessa `/formularios`; quem não tem não vê o item nem abre a rota.
2. Criar um formulário só com o nome gera o slug, pede a confirmação e o publica ativo. O link `/f/<slug>` abre sem login.
3. O slug não pode ser alterado por interface, API nem update direto no banco.
4. Um envio válido cria exatamente uma entrada e um card "Novo lead", sem responsável e sem serviço, e nenhum Cliente.
5. Um contato existente com um único match por telefone ou e-mail recebe a nova entrada e o novo card, sem nenhuma alteração nos seus dados. Matches ambíguos criam um contato novo.
6. Envios simultâneos da mesma pessoa nova resultam em um único contato.
7. A aba "Respostas do formulário" mostra as perguntas e respostas como foram enviadas, mesmo depois de editar ou excluir o formulário.
8. O filtro "Formulário" em `/crm` lista os formulários, inclusive os excluídos marcados, e restringe a lista corretamente.
9. Formulário inativo ou excluído não recebe envios. A página mostra a mensagem correspondente.
10. Os rate limits, o honeypot e o limite de corpo funcionam como especificado, e o IP não fica gravado na entrada.
11. O consentimento aceito (texto e data) fica gravado em toda entrada de formulário.
12. MANAGER existentes, incluindo ADMIN legado já mapeado, recebem `forms.*` mesmo sem CRM. O titular tem acesso total. O rótulo OWNER em outro membro mantém as permissões configuradas.
13. Com `forms.access` e `forms.create`, um usuário sem `crm.access` consegue abrir `/formularios` e criar. A tela omite "Ver leads". As rotas autenticadas de leads, opções de filtro e respostas exigem acesso ao CRM.

## 14. Ajustes de documentação

- **Adendo ao ADR-008** (`ArquivosMD/adr-008-crm-leads-captacao-oportunidades.md`), limitado ao formulário:
  - exceção à regra "vínculo a contato existente é explícito ou vem de associação confiável do canal": match inequívoco por telefone normalizado ou e-mail, só em `crm_contacts`, sem sobrescrever dados;
  - identidade do envio público (`form:<formId>` + chave da página) e ator `INTEGRATION`;
  - controles de abuso;
  - registro de que a captação manual não muda.
- **`crm-002-planejamento-funcional.md`, seção 9:** registrar que funil, responsável e serviço por formulário e a "aparência básica" ficaram fora desta entrega (D11, D16), e atualizar os passos de criação e recebimento.
- **`crm-002-planejamento-funcional.md`, seção 10:** registrar que o gerador de link ficou fora (D19), que as UTMs da URL são gravadas e que o filtro "Formulário" existe.
- **`backend/src/crm/README.md`:** formulários, rotas públicas e regra de match.
- **Ajuda do suporte** (`backend/src/support/help/`): atualizar `crm.md` e criar a ajuda da tela de Formulários.
- **Nota "GestãoNF - CRM" no Obsidian:** atualizar telas, captação e "Não implementado", com autorização do Pedro.

## 15. Riscos aceitos

1. **Card anexado a um contato alheio:** quem digitar o telefone ou o e-mail de outra pessoa anexa um card ao contato dela. Não há vazamento, porque a resposta é genérica, nem sobrescrita, porque os dados ficam só na entrada. Mitigação: as respostas mostram o que foi digitado, e a negociação pode ser desqualificada ou arquivada.
2. **Captação manual sem dedupe:** a captação manual concorrente com um envio de formulário da mesma pessoa pode gerar contatos duplicados, porque a manual não usa os locks de match. A sugestão de duplicados continua disponível.
3. **`FORM_CHANGED` por mudança cosmética:** qualquer edição do formulário, até de rótulo, faz quem está com a página aberta receber `FORM_CHANGED` e revisar o envio. É raro, e os valores digitados são mantidos.
4. **Limite por formulário:** um flood de muitos IPs pode esgotar o limite de 500 envios por hora de um formulário e bloquear envios legítimos durante a janela. O log `public_rate_limited` dá visibilidade. Captcha entra se isso ocorrer.
5. **Hash de IPv4 reversível:** o hash do IP no rate limit é reversível por força bruta. A exposição é mitigada pela retenção de 1 dia e pela ausência de outros dados na linha.
6. **Limite de corpo:** um envio legítimo excepcionalmente longo pode passar de 64 KB e receber 413, com mensagem clara.
7. **Nomes internos repetidos:** os nomes de formulário não são únicos. O filtro pode mostrar nomes repetidos, e o slug aparece como informação secundária para diferenciar.

## 16. Próximos passos

1. Pedro aprova esta Spec.
2. O Arquiteto escreve o Plan (`GestãoNF - Formulários de captação - Plan.md`), começando pelo protótipo do `bodyLimit` por rota e pelos testes de caracterização da captação.
3. A implementação só começa com um pedido próprio do Pedro. Agentes não fazem commit: as alterações ficam no working tree.
4. Antes de publicar links em anúncios reais: cumprir os pré-requisitos de produção (§11).
