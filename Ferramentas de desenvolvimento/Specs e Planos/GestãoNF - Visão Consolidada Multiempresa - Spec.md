# GestãoNF - Visão Consolidada Multiempresa - Spec

**Status:** aguardando aprovação · **Data:** 15/11/2026 · **Projeto:** [[GestãoNF]] (`C:\Users\pedro\Documents\GitHub\GestaoNF`)
**Depende de:** [[GestãoNF - Foto da Empresa - Spec]] e [[GestãoNF - Foto da Empresa - Plan]], que entregam `CompanyLogo`/`useCompanyLogoUrl` e `GET /companies/logos/access`. **Ordem:** implementar depois da Spec 1. Sem foto, as iniciais já distinguem as empresas.

## 1. Objetivo e escopo

No Portal de Serviços, permitir ver os pedidos de várias empresas na mesma lista: todas ou um subconjunto escolhido no seletor do header. Cada linha identifica a empresa de origem, e um total somado aparece no topo dos Lançamentos.

**Dentro do escopo (MVP)**
- Seletor do header no Portal com "Ver todas as empresas", checkbox por empresa e "Ver selecionadas (n)".
- Lista consolidada de Lançamentos (tabela e card móvel) com foto ou iniciais da empresa após o nº do pedido.
- Total somado dos pedidos filtrados, calculado no servidor.
- Abrir, editar e criar pedidos usando sempre uma única empresa (a da linha, ou a escolhida no editor).
- Demais telas seguem em empresa única (a empresa ativa), sem aviso e sem checkboxes no seletor.
- Endpoint de leitura consolidada com resolução e autorização das empresas no servidor.

**Fora do escopo**
- Financeiro consolidado (fase 2, Spec separada).
- CRM, Agenda, Propostas e Relatórios consolidados (recomendações separadas).
- Qualquer escrita em várias empresas de uma vez.
- Migrar as cerca de 14 páginas para o novo hook (refatoração separada).
- Índice novo, salvo se a medição pedir (seção 6.4).
- Persistir a seleção entre sessões.

## 2. Estado atual do código

| Ponto | Evidência |
|---|---|
| Uma empresa por requisição | `CompanyGuard` (`backend/src/auth/access.guard.ts:31-43`) lê `X-Company-Id`, exige vínculo ativo, empresa ativa e `companyAvailable`; não olha o papel |
| Lista de vendas | `SalesService.list(companyId, input)` (`backend/src/sales/sales.service.ts:160-182`): filtros por status, cliente, datas e busca (número do pedido, OS, cliente); ordem `createdAt desc, id desc`; offset e limite; contagem separada |
| Visibilidade | Qualquer membro ativo vê todos os pedidos da empresa; não há filtro por papel na listagem |
| Valor | `sales.total_amount numeric(15,2)` (`schema.ts:522`), trafegado como string decimal (`"5000.00"`) |
| Unicidade do pedido | `sales_company_order_code_uq (company_id, order_code)`: o mesmo nº pode existir em empresas diferentes |
| Índices | Todos começam por `company_id` (`schema.ts:536-546`); nenhum atende a `created_at`, nem hoje |
| Empresa ativa no frontend | Cada página repete `useState(sessionStorage 'gestaonf.companyId')` e regrava a chave (`SalesPage.tsx:21,59` e outras cerca de 13); logout apaga |
| Portal | `SalesPage.tsx`: consulta `['sales', companyId, status, search, page]`; `changed()` invalida `['sales', companyId]` e as chaves do financeiro da mesma empresa; abre pedido com `api.sale(companyId, id)`; link direto `?editar=&empresa=` troca a empresa ativa |
| Editor | `SaleEditor` tem o campo "Empresa" (`SaleDropdown`), consultas com `enabled: !!companyId` e validação "Selecione a empresa…" ao enviar (linha 209) |
| Seletor | `CompanyPicker` (com as mudanças da Spec 1: `CompanyLogo` no badge e nas opções); `useDropdown` navega por setas entre `.dropdown-item:not(:disabled)` e fecha com Escape |

## 3. Decisões

| ID | Decisão | Alternativas descartadas |
|---|---|---|
| D01 | Endpoint **somente leitura** `GET /sales/overview` com `CompanyScopeGuard`. Escritas continuam nos endpoints atuais, com `X-Company-Id` de uma empresa | Frontend chamar `GET /sales` por empresa e juntar (paginação e ordenação incorretas, N requisições); seleção guardada no servidor e lida por todas as rotas (estado oculto, alcance enorme no `CompanyGuard`) |
| D02 | O escopo vai na query: `companies=all` **ou** `companyIds=a,b,…`. O servidor resolve as empresas a cada requisição | Cabeçalho `X-Company-Ids` (foge do padrão de filtros em query e complica o CORS); lista de "todas" enviada pelo cliente (pode estar desatualizada) |
| D03 | **Falha fechada:** se as autorizadas forem menos que as pedidas, responde 403 sem dizer qual empresa falhou | Descartar em silêncio as não autorizadas (mascara lista adulterada ou desatualizada) |
| D04 | Limite de 50 empresas por consulta, com 400 acima disso, inclusive quando `all` resolve mais de 50 | Sem limite (o `IN` cresce sem teto) |
| D05 | Total somado **no mesmo endpoint** (`summary.amount`), com o mesmo `WHERE` da lista e agregado na mesma consulta da contagem | Endpoint de resumo separado: requisição extra, risco de filtros divergentes e uma chave de cache a mais, sem ganho na escala atual (até cerca de 10 empresas) |
| D06 | Valor somado = `sales.total_amount` (total do pedido após descontos). Soma em `numeric` no PostgreSQL, devolvida como string decimal com 2 casas, igual ao contrato atual (`"5000.00"`). Moeda única BRL (não há coluna de moeda). Sem arredondamento: todas as parcelas têm escala 2 e a soma é exata | Centavos inteiros no contrato (divergiria dos demais campos de valor da API); soma no cliente (só a página visível) |
| D07 | Na aba "Todos", a soma exclui `CANCELED`. Nas abas "Confirmados", "Rascunhos" e "Cancelados", soma o que a aba mostra. A busca vale sempre | Somar cancelados em "Todos" (contraria o pedido do usuário) |
| D08 | Uma regra de filtro única no serviço: `list` e `overview` compartilham o mesmo construtor de condições; `list` passa `[companyId]` | Copiar os filtros num método novo (duplicaria a regra de busca) |
| D09 | Estado da visão num store pequeno no frontend (`sessionStorage` + `useSyncExternalStore`), exposto por `useCompanyScope`. Ele continua gravando `gestaonf.companyId`, então as páginas atuais funcionam sem mudança | Context global (exigiria envolver todas as páginas e migrar o estado delas); biblioteca de estado (sem necessidade) |
| D10 | **A visão múltipla vale só no Portal.** Fora dele, as telas abrem direto com a empresa ativa (`gestaonf.companyId`, a última escolhida individualmente), o seletor é de seleção única e mostra essa empresa, e trocar a empresa ali muda só a empresa ativa, preservando a visão múltipla do Portal. *Mais simples e previsível: o header sempre mostra o que a tela atual exibe, e cada controle só altera o que está naquela tela.* | Aviso pedindo para escolher uma empresa (decisão anterior, removida pelo usuário: interrompe a navegação); escolher fora do Portal encerrar a visão múltipla (o usuário perderia a seleção do Portal ao trocar de empresa no Financeiro, sem relação aparente) |
| D11 | Com uma só empresa no Portal, a lista usa o endpoint e a chave de cache atuais, sem total e sem foto por linha | Usar sempre o endpoint consolidado (mudaria a tela de quem tem uma empresa) |
| D12 | A empresa da linha fica dentro da célula "Pedido", após o nº, sem coluna nova | Coluna "Empresa" (alarga a tabela e repete informação já indicada pela foto) |

## 4. Contratos de API

### 4.1 `GET /sales/overview`

**Guards:** `AccessGuard` e `CompanyScopeGuard`. Fica num controller próprio (`SalesOverviewController`, `@Controller('sales/overview')`), porque o `SalesController` aplica `CompanyGuard` na classe inteira. Não usa `X-Company-Id`; se o cabeçalho vier, é ignorado.

**Query (schema estrito):**

| Parâmetro | Regra |
|---|---|
| `companies` | Literal `all`. Exclusivo com `companyIds` |
| `companyIds` | Lista separada por vírgula de 1 a 50 UUIDs, sem duplicatas. Exclusivo com `companies` |
| `status` | `ALL` (padrão), `CONFIRMED`, `DRAFT` ou `CANCELED` |
| `search` | Texto aparado, de 1 a 100 caracteres, com a mesma semântica de `GET /sales` |
| `limit` | De 1 a 100, padrão 20 |
| `offset` | ≥ 0, padrão 0 |

Parâmetros desconhecidos (inclusive `customerId`, `from` e `to`, que não são usados pelo Portal) dão 400.

**200:**

```json
{
  "items": [ { "id": "uuid", "companyId": "uuid", "orderCode": "14872", "customerNameSnapshot": "…", "status": "CONFIRMED", "totalAmount": "5000.00", "createdByUserName": "…", "…": "mesmos campos de GET /sales" } ],
  "total": 37,
  "limit": 20,
  "offset": 0,
  "summary": { "amount": "123456.70", "excludesCanceled": true },
  "companyIds": ["uuid-a", "uuid-b"]
}
```

- `items` usa exatamente a projeção pública de `GET /sales`, sem `idempotencyKey` e `requestHash`. Cada item traz `companyId`.
- `total` é a quantidade de pedidos filtrados. Na aba "Todos", inclui cancelados, como hoje.
- `summary.amount` é a soma de `total_amount` dos pedidos filtrados, excluindo cancelados quando `status=ALL` (`excludesCanceled: true` nesse caso). Sem pedidos, `"0.00"`.
- `companyIds` são as empresas efetivamente consultadas, em ordem crescente. Permite ao cliente conferir o escopo resolvido de `all`.
- Cabeçalho `Cache-Control: private, no-store`.

**Erros:**

| Código | Situação |
|---|---|
| 400 | Query inválida: nenhum ou ambos os parâmetros de escopo, UUID inválido, duplicata, mais de 50 IDs, `all` resolvendo mais de 50 empresas ("Selecione até 50 empresas"), ou parâmetro desconhecido |
| 401 | Sem sessão (`AccessGuard`) |
| 403 | Alguma empresa pedida não está autorizada, ou `all` sem nenhuma empresa disponível. Mensagem única: "Sem acesso a uma ou mais empresas selecionadas" |

### 4.2 Endpoints existentes (sem mudança de contrato)

- `GET /sales`, `GET /sales/:id`, `POST /sales` e demais escritas: inalterados e sempre com `X-Company-Id` de uma empresa.
- `GET /companies` e `GET /companies/logos/access` (Spec 1): usados para nome, foto e quantidade.

## 5. Autorização e isolamento entre empresas

**`CompanyScopeGuard`** (`backend/src/auth/company-scope.guard.ts`), aplicado só a rotas GET consolidadas:

1. Valida a parte de escopo da query com Zod (seção 4.1).
2. Resolve numa única consulta:
   ```sql
   select cu.company_id
   from company_users cu
   join companies c on c.id = cu.company_id
   where cu.user_id = $userId and cu.status = 'ACTIVE' and c.status = 'ACTIVE'
     and companyAvailable(c.id)
     [and cu.company_id = any($ids)]   -- só com companyIds
   ```
   As condições são as mesmas do `CompanyGuard` e de `CompaniesService.list`.
3. Com `companyIds`: se a quantidade resolvida for diferente da pedida, responde 403.
4. Com `all`: com zero empresas, 403; com mais de 50, 400.
5. Grava `request.companyIds` (ordenados) no `RequestContext`.

**Garantias:**
- O serviço recebe **apenas** `request.companyIds` e nunca lê os IDs da query.
- Toda condição SQL da consulta consolidada inclui `sales.company_id = any(ids)`.
- O papel não restringe a leitura de vendas (mesma regra de `GET /sales`). Se um dia houver visibilidade por papel em vendas, ela entra no construtor único de condições (D08) e vale para as duas rotas.
- "Ver todas" junta empresas de qualquer conta ou contratação em que o usuário é membro ativo e cuja contratação está disponível (`companyAvailable`). Empresas com contratação vencida ficam de fora, como já acontece em `GET /companies`.
- A revalidação acontece a cada requisição: vínculo desativado ou contratação vencida durante a sessão tiram a empresa da próxima resposta (`all`) ou geram 403 (`companyIds`).
- Abrir o detalhe ou editar usa `GET /sales/:id` com `X-Company-Id` da linha, passando pelo `CompanyGuard`. A rota consolidada não expõe nenhum dado além do que `GET /sales` já expõe por empresa.

**Modelo de ameaça resumido:**

| Ator | Ataque | Mitigação |
|---|---|---|
| Membro de A | Inclui o UUID de B em `companyIds` | 403, sem vazar se B existe |
| Ex-membro | Reutiliza a seleção guardada na aba | Revalidação a cada requisição: 403 ou B fora do `all` |
| Qualquer usuário | Tenta escrever pela rota consolidada | Rota só GET; escrita exige `CompanyGuard` |
| Qualquer usuário | Força uma consulta pesada (`all` com muitas empresas, `limit` alto) | Teto de 50 empresas e `limit` ≤ 100 |

## 6. Consulta, paginação e total

### 6.1 Regra única de filtro (`sales.service.ts`)
- Extrair `private listConditions(companyIds: string[], input)`, que monta: empresa (`eq` quando há uma, `inArray` quando há várias), status, cliente, datas e busca, exatamente como hoje.
- `list(companyId, input, options)` passa a usar `listConditions([companyId], input)`, sem mudança de comportamento (coberto por testes de caracterização antes da extração).
- O novo `overview(companyIds, input)` usa o mesmo construtor, com os campos de `listSalesOverviewSchema` (sem cliente e datas).

### 6.2 Itens e paginação
- A mesma consulta de `list`: `JOIN users` para `createdByUserName`, ordem `created_at desc, id desc`, `limit` e `offset`.
- O desempate pelo `id` mantém a ordem estável entre empresas.
- Inserções concorrentes podem deslocar itens entre páginas, como já ocorre hoje com offset (limite aceito).

### 6.3 Contagem e total na mesma consulta agregada
```sql
select count(*)::int as total,
       coalesce(sum(total_amount) filter (where $includeCanceled or status <> 'CANCELED'), 0)::numeric(17,2)::text as amount
from sales where <listConditions>
```
- `$includeCanceled` é falso só quando `status = ALL`.
- `numeric(17,2)` comporta a soma de até 100 vezes o máximo de `numeric(15,2)`.
- Itens e agregado rodam em paralelo (`Promise.all`), como hoje com a contagem. Não há snapshot comum: um pedido criado entre as duas consultas pode aparecer em uma e não na outra até a próxima atualização (limite aceito, igual ao atual).

### 6.4 Desempenho
- Escala informada: até cerca de 10 empresas por usuário, com limite técnico de 50.
- Sem índice novo nesta entrega. O Plan inclui `EXPLAIN (ANALYZE, BUFFERS)` de `overview` (todas as empresas, aba "Todos", com e sem busca) num banco com volume realista do ambiente local.
- Índice `(company_id, created_at desc, id desc)` só se o plano mostrar ordenação ou varredura cara. Registrar o resultado no Plan.

## 7. Frontend

### 7.1 Estado da visão: `frontend/src/components/company-scope.ts`
- **Chaves de `sessionStorage`:**
  - `gestaonf.companyId`: empresa ativa (existente e inalterada);
  - `gestaonf.companyView`: `{"userId":"…","mode":"all"}` ou `{"userId":"…","mode":"selected","ids":[…]}`. Ausente significa empresa única.
- **Store:** `getSnapshot` lê e valida o JSON (inválido conta como ausente); `subscribe` notifica as instâncias da mesma aba.
- **Hook `useCompanyScope(user: User, companies?: Company[])`**, via `useSyncExternalStore`, devolve:
  - `view`: derivada, `{ mode: 'single', companyId } | { mode: 'all', ids } | { mode: 'selected', ids }`;
  - `ids` filtrados pelas empresas de `companies`: as que o usuário perdeu somem; com menos de 2, a visão vira `single`;
  - `isMultiple`;
  - `selectSingle(id)`: grava `gestaonf.companyId` e remove `gestaonf.companyView`;
  - `selectAll()`;
  - `selectMany(ids)`: com 1 ID equivale a `selectSingle`; com 0 não faz nada.
- **Empresa ativa:** aplicar a visão múltipla (`selectAll` ou `selectMany`) **não altera** `gestaonf.companyId`. Ela continua sendo a última empresa escolhida individualmente e é a que as demais telas usam.
- **Uso do hook:** só o Portal o consome nesta entrega. As demais páginas continuam lendo e gravando `gestaonf.companyId` pelo próprio estado, como hoje, e nunca tocam em `gestaonf.companyView`.
- **Parâmetro de escopo** para a API, derivado da visão: `all` vira `companies=all`; `selected` vira `companyIds=` com os IDs ordenados.
- **Chave de cache:** `scopeKey` = `'all'` ou os IDs ordenados unidos por vírgula.
- **Logout e troca de usuário na mesma aba:** a visão guarda o `userId` e é ignorada (tratada como ausente) quando não corresponde ao usuário da sessão. Assim não é preciso alterar os cerca de 14 handlers de logout, que já removem só `gestaonf.companyId`.
- **Resposta 403 do overview:** `selectSingle(primeira empresa da lista)` e toast "Algumas empresas não estão mais disponíveis".

### 7.2 Seletor do header (`CompanyPicker`)
- **Novas props:** `allowMultiple?: boolean` (só o Portal passa `true`) e `scope` (o retorno de `useCompanyScope`). O `WorkspaceLayout` repassa as duas.
- **Gatilho:**
  - empresa única: como hoje, com a foto da Spec 1;
  - `all`: texto "Todas as empresas";
  - `selected`: texto "N empresas";
  - nos dois casos de várias empresas, até 3 `CompanyLogo` sobrepostos (margem negativa, borda branca) e "+k" quando houver mais;
  - `aria-label`: "Visão: todas as empresas (N). Trocar empresas" ou "Visão: N empresas selecionadas. Trocar empresas".
- **Painel com `allowMultiple`:**
  1. Primeiro item: botão `.dropdown-item` "Ver todas as empresas", com `aria-pressed` quando o modo é `all`. Clique chama `selectAll()` e fecha o painel.
  2. Cada empresa ganha um `<input type="checkbox">` nativo com `aria-label="Incluir {nome} na visão"`, antes do botão atual da opção. Clicar no nome continua chamando a seleção única, que vira `selectSingle`.
  3. Rodapé: botão "Ver selecionadas (n)", desabilitado com n = 0. Chama `selectMany(rascunho)` e fecha o painel.
- **Rascunho:**
  - estado local `draftIds`, inicializado com os IDs da visão ao abrir;
  - Escape e clique fora fecham e descartam (o rascunho é recriado na próxima abertura);
  - a busca filtra só a exibição; marcações de empresas ocultas pela busca continuam no rascunho.
- **Teclado:**
  - os checkboxes recebem a classe usada pela navegação por setas (`.dropdown-item`) ou entram por Tab; o Plan escolhe a forma que mantém o `useDropdown` intacto;
  - Space marca e desmarca; Enter no botão aplica.
  - Não usar `role="menu"`: o painel é um disclosure com controles de formulário.
- **Sem `allowMultiple`** (demais telas): o seletor é exatamente o atual (Spec 1): sem "Ver todas" nem checkboxes, gatilho com a empresa ativa (nome e foto ou iniciais), mesmo que a visão múltipla esteja aplicada no Portal. Clicar numa empresa chama o `onCompanyChange` da página, que muda só `gestaonf.companyId`; a visão do Portal é preservada.
- **O que o gatilho mostra:** no Portal com visão múltipla, "Todas as empresas" ou "N empresas" com fotos sobrepostas; no Portal com uma empresa e em todas as demais telas, a empresa ativa.

### 7.3 Portal de Serviços (`SalesPage`)
- **Modo:** `const scope = useCompanyScope(user, companies.data)`.
  - `single`: consulta e chave atuais (`['sales', companyId, status, search, page]`), tela igual à de hoje.
  - Várias empresas: `api.salesOverview(scopeParam, { status, search, page, limit })`, chave `['sales', 'overview', scopeKey, status, search, page]`.
- **Total:** no cabeçalho dos Lançamentos, ao lado de "N pedidos", só quando há várias empresas, formatado com o `currency` existente:
  - aba "Todos": "Total sem cancelados: R$ …";
  - aba "Confirmados": "Total confirmado: R$ …";
  - aba "Rascunhos": "Total em rascunho: R$ …";
  - aba "Cancelados": "Total cancelado: R$ …".
  
  Enquanto carrega, "—".
- **Linhas da tabela:**
  - `key={sale.id}` (já é assim; manter);
  - na célula "Pedido", após o botão `#orderCode`, `<span className="sales-company" title={nome}>` com `CompanyLogo` (24 px) e `<span className="sales-company__name">{nome}</span>` visualmente oculto (clip), para leitura por leitor de tela;
  - `aria-label` do botão da linha: "Abrir pedido 14872 de {nome}";
  - o nome vem de `companies.data` pelo `sale.companyId`; se faltar, "Empresa" e ícone de prédio;
  - com uma só empresa, nada muda.
- **Card móvel:** a mesma foto (20 px) após `#orderCode`, com o nome visível em texto pequeno abaixo do cliente.
- **Abrir e editar:**
  - `openSale(sale)` usa `api.sale(sale.companyId, sale.id)`;
  - o estado selecionado passa a ser `{ id, companyId }`;
  - `SaleDetailPanel` e `SaleEditor` (edição) recebem o `companyId` da linha;
  - a visão não muda.
- **Nova venda:**
  - com várias empresas, o editor abre com `companyId = ''` e o campo "Empresa" obrigatório; o editor já desabilita as consultas sem empresa e bloqueia o envio com a mensagem atual;
  - trocar a empresa no editor altera só o estado `editorCompanyId` do Portal, nunca a visão;
  - com uma empresa, vem preenchida como hoje;
  - `?novo=1` segue a mesma regra.
- **Link direto `?editar=&empresa=`:**
  - se a empresa está na visão atual, abre sem mudar a visão;
  - se não está, aplica o comportamento atual (`selectSingle(empresa)`).
- **Invalidação após criar, editar, cancelar ou receber:** `changed(message, saleCompanyId)` invalida o prefixo `['sales']` (lista por empresa e overview), `['sale-detail', saleCompanyId]` e as chaves `finance-*` da empresa do pedido.

### 7.4 Demais telas (empresa única)
- **Sem aviso.** Financeiro, CRM, Agenda, Propostas, Fiscal, Cadastros, Relatórios, Nero e as demais telas abrem direto com a empresa ativa (`gestaonf.companyId`), mesmo com a visão múltipla aplicada no Portal. Nenhuma dessas páginas muda nesta entrega.
- **Seletor:** seleção única, sem checkboxes, mostrando a empresa ativa (7.2).
- **Trocar a empresa ali** muda só a empresa ativa daquela tela e das demais telas de empresa única. A visão múltipla do Portal continua guardada.
- **Ao voltar ao Portal:** se a visão múltipla está aplicada, ele a mostra (com as empresas ainda válidas, conforme 7.1). Senão, mostra a empresa ativa, como hoje.
- **O `WorkspaceLayout`** só repassa `allowMultiple` e `scope` ao `CompanyPicker`; não ganha aviso nem `requiresCompany`.

### 7.5 Acessibilidade
- Somente controles nativos (`button`, `input type="checkbox"`, `a`), com foco visível e operáveis por Tab, Space, Enter e Escape.
- `aria-pressed` em "Ver todas as empresas"; `aria-label` nos checkboxes; contagem no rótulo do botão de aplicar.
- O nome da empresa de cada linha fica disponível como texto oculto e `title`; a foto é decorativa (`aria-hidden`, Spec 1).
- Ao aplicar uma visão, o foco volta ao gatilho (`dropdown.close(true)`). A troca de lista não anuncia resultado, como o filtro de abas atual.

### 7.6 Cache e consistência
- Chaves: `['sales', companyId, …]` (empresa única, existente) e `['sales', 'overview', scopeKey, status, search, page]`.
- Mudanças de visão trocam a chave, sem limpar o cache das outras visões; `staleTime` padrão de 15 s.
- A resposta traz `companyIds` resolvidos. Se diferirem do esperado, o frontend mostra os dados recebidos (o servidor é a fonte da verdade) e não tenta corrigir.

## 8. Observabilidade
- **Log `sales_overview_scope_denied` (warn):** `userId`, quantidade pedida, quantidade autorizada e modo (`all` ou `ids`), sem a lista de IDs. Sinaliza tentativa de acesso ou seleção desatualizada.
- **Log `sales_overview_scope_too_large` (warn):** quando `all` resolve mais de 50 empresas.
- **Sem log por requisição bem-sucedida.** O tempo das consultas é medido no `EXPLAIN` do Plan; se a medição justificar, acrescentar um log de duração acima de um limiar.

## 9. Arquivos previstos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/auth/company-scope.guard.ts` | Criar | Schema de escopo, resolução e autorização das empresas, `request.companyIds` |
| `backend/src/auth/access.guard.ts` | Modificar | `RequestContext.companyIds?: string[]` |
| `backend/src/sales/sales.schemas.ts` | Modificar | `listSalesOverviewSchema` (escopo + status, busca e paginação) |
| `backend/src/sales/sales.service.ts` | Modificar | `listConditions`, `overview` |
| `backend/src/sales/sales-overview.controller.ts` | Criar | `GET /sales/overview` |
| `backend/src/sales/sales.module.ts` | Modificar | Registrar o controller e o guard |
| `backend/tests/sales-overview.test.ts` | Criar | Integração com PostgreSQL isolado |
| `frontend/src/components/company-scope.ts` | Criar | Store e `useCompanyScope` |
| `frontend/src/api/client.ts` | Modificar | `salesOverview`, tipo `SalesOverview` |
| `frontend/src/components/CompanyPicker.tsx`, `workspace-header.css` | Modificar | Modo múltiplo e gatilho com várias empresas (sobre o estado deixado pela Spec 1) |
| `frontend/src/components/WorkspaceLayout.tsx` | Modificar | Repassar `allowMultiple` e `scope` ao `CompanyPicker` |
| `frontend/src/features/sales/SalesPage.tsx`, `sales.css` | Modificar | Consulta por escopo, total, empresa por linha, abrir e editar por `companyId` da linha, Nova venda |
| `frontend/e2e/sales-overview.spec.ts` | Criar | E2E com rotas simuladas (padrão de `frontend/e2e`) |

## 10. Estratégia de testes (ligada aos riscos)

**Backend: `backend/tests/sales-overview.test.ts`** (PostgreSQL isolado, padrão de `files.test.ts`). Cenário: o usuário U é membro de A e B (contas diferentes) e de C com vínculo inativo; a empresa D é de outro usuário; E pertence a uma conta suspensa; F tem contratação BILLING com período vencido; G é uma empresa inativa numa conta disponível.

| Risco | Teste |
|---|---|
| Vazamento entre tenants | `companyIds=A,D` dá 403 e nenhum item; `companyIds=A,C` dá 403; `all` devolve só pedidos de A e B, com `companyIds=[A,B]`; E, F e G ficam fora de `all` e dão 403 em `companyIds` |
| Revalidação | Desativar o vínculo de B entre duas chamadas: `all` passa a devolver só A; `companyIds=A,B` dá 403 |
| Entrada | Nenhum ou ambos os parâmetros de escopo, UUID inválido, duplicata, 51 IDs, parâmetro desconhecido: 400. Usuário com 51 empresas e `all`: 400 |
| Escrita | `/sales/overview` não tem POST, PUT, PATCH nem DELETE próprios. POST e DELETE dão 404 ou 405. PATCH cai em `PATCH /sales/:id` (rota por empresa) e é recusado sem efeito: 403 sem `X-Company-Id`, 400 com `X-Company-Id` válido (id não é UUID). Nenhuma venda é alterada. |
| Regra única de filtro | Caracterização de `GET /sales` (status, busca por nº, OS e cliente, paginação e ordem) **antes** da extração de `listConditions`, repetida depois; mesma busca e mesmos filtros em `overview` com uma empresa trazem os mesmos itens de `GET /sales` |
| Ordenação entre empresas | Pedidos intercalados de A e B com o mesmo `created_at`: ordem `created_at desc, id desc` estável entre páginas, sem repetição nem lacuna |
| Nº repetido | A e B com o pedido "14872": busca "14872" devolve os dois |
| Total | Valores com centavos (`"0.10"`, `"0.20"`, `"1234.56"`): soma exata `"1234.86"`; aba "Todos" exclui cancelados; "Cancelados" soma só cancelados; busca restringe a soma; lista vazia dá `"0.00"` |
| Paginação e total | `total` e `summary` iguais em todas as páginas da mesma consulta |

**Desempenho:** `EXPLAIN (ANALYZE, BUFFERS)` registrado no Plan (seção 6.4).

**Frontend: `frontend/e2e/sales-overview.spec.ts`** (rotas simuladas):
- "Ver todas" mostra o rótulo e as fotos sobrepostas no gatilho, a foto após cada nº e o total "sem cancelados";
- checkboxes com "Ver selecionadas (2)"; Escape descarta o rascunho; clicar no nome volta para uma empresa e a lista volta ao endpoint por empresa, sem total;
- duas linhas "#14872" de empresas diferentes abrem cada uma o seu pedido, com `X-Company-Id` correto, e a visão não muda;
- Nova venda com várias empresas: o campo "Empresa" vem vazio e o envio é bloqueado até escolher; com uma empresa, vem preenchido;
- com "Ver todas" aplicada, ir a `/financeiro`: sem aviso, a tela abre com a empresa ativa (a última escolhida individualmente), as requisições usam o `X-Company-Id` dela e o gatilho mostra essa empresa, sem checkboxes; trocar a empresa ali e voltar ao Portal mostra a visão "Todas as empresas" preservada;
- clicar no nome de uma empresa dentro do Portal encerra a visão múltipla, e as demais telas passam a usar essa empresa;
- 403 do overview volta para uma empresa e mostra o toast;
- teclado: Tab e Space nos checkboxes, Enter em "Ver selecionadas", Escape fecha e devolve o foco;
- regressão: os specs atuais (`sale-attachments`, `proposals`, `proposal-sale-review`) continuam passando no modo de empresa única.

## 11. Riscos remanescentes

- **Consultas sem snapshot comum:** itens e agregado são consultas separadas; uma venda criada entre elas pode deixar `total`/`summary` momentaneamente desalinhados com os itens (como a contagem atual).
- **Offset com inserções concorrentes** pode repetir ou pular um item entre páginas (comportamento atual).
- **Sem índice dedicado:** o desempenho depende da medição do Plan. Na escala informada (até cerca de 10 empresas), o risco é baixo.
- **Dois estados no header (D10):** o Portal pode mostrar "N empresas" enquanto as demais telas mostram a empresa ativa. É intencional (o header reflete a tela atual), mas o usuário pode estranhar no início. O rótulo do Portal deixa claro quando a visão é múltipla.
- **Soma sem moeda:** a soma assume BRL em todas as empresas (não há coluna de moeda). Multimoeda exigiria agrupar por moeda.

## 12. Critérios de aceite

1. No Portal, "Ver todas as empresas" lista os pedidos de todas as empresas em que o usuário é membro ativo (qualquer conta), ordenados do mais recente, com foto ou iniciais e nome acessível da empresa após o nº.
2. Os checkboxes e "Ver selecionadas (n)" mostram só as empresas marcadas; Escape descarta; clicar no nome volta para uma empresa e a tela fica como hoje (sem total, sem foto por linha).
3. Com várias empresas, o topo dos Lançamentos mostra a soma de `total_amount` dos pedidos filtrados pela aba e pela busca, sem cancelados em "Todos", exata em centavos.
4. Pedidos com o mesmo nº em empresas diferentes aparecem e abrem corretamente, cada um com a sua empresa, sem alterar a visão.
5. Nova venda com várias empresas exige escolher a empresa; com uma empresa, vem preenchida.
6. Nenhuma requisição devolve dados de empresa em que o usuário não seja membro ativo com contratação disponível; pedido com empresa não autorizada recebe 403 sem dados.
7. Escritas continuam só nos endpoints atuais, com `X-Company-Id` de uma empresa; a rota consolidada não aceita escrita.
8. Mais de 50 empresas, parâmetros inválidos ou desconhecidos recebem 400.
9. Com a visão múltipla aplicada, as demais telas abrem sem aviso, com a empresa ativa (a última escolhida individualmente) e seletor de seleção única. Trocar a empresa nelas preserva a visão do Portal, e ao voltar ao Portal a visão múltipla continua aplicada.
10. A seleção persiste na aba (`sessionStorage`) e não vaza para outro usuário que entre na mesma aba.
11. A lista de empresa única, as páginas atuais e os specs E2E existentes continuam funcionando sem mudança.
12. Teclado (Tab, Space, Enter, Escape) e leitor de tela funcionam no seletor e nas linhas consolidadas.

## 13. ADR sugerido: leitura consolidada por rota dedicada com escopo resolvido no servidor

- **Contexto:** todo o backend assume uma empresa por requisição (`CompanyGuard` com `X-Company-Id`). O Portal precisa listar e somar pedidos de várias empresas.
- **Decisão:** rotas GET dedicadas com `CompanyScopeGuard`, resolvendo o escopo no servidor a cada requisição, com falha fechada (403) e teto de 50 empresas. As escritas permanecem por empresa.
- **Alternativas:** junção no frontend; escopo guardado no servidor; `CompanyGuard` aceitar várias empresas.
- **Consequências:** cada domínio consolidado (Financeiro na fase 2) precisa da sua consulta e dos seus testes de isolamento, mas reaproveita o guard e a regra única de filtro. O modelo de autorização das escritas não muda.

## Suposições
- Todos os membros ativos veem todos os pedidos de cada empresa, como hoje.
- Todas as empresas operam em BRL.
- O Nero e o widget de suporte continuam com a empresa ativa (`gestaonf.companyId`).

## Perguntas em aberto
Nenhuma bloqueante.

## Fora do escopo / recomendações separadas
- Financeiro consolidado (fase 2): precisa do fuso de cada empresa para "vencido" e "hoje".
- CRM, Agenda e Propostas: visibilidade por papel em cada empresa.
- Relatórios consolidados.
- Migrar as cerca de 14 páginas para um hook comum de empresa ativa, eliminando a repetição de estado em cada página.
- Índice `(company_id, created_at desc, id desc)`, se a medição indicar.
