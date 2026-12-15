# Conta Passos - Cookie de visitante do pedido - Spec

Status: aprovada pelo usuário em 15/11/2026.
Data: 15/11/2026 (versão anterior: 14/11/2026)
Origem: auditoria de RLS e privilégios do Neon de 13/11/2026 (achado 2; o documento foi removido do repositório e o conteúdo relevante está incorporado nesta Spec), com a falha adicional em `POST /:pedidoId/adicionar-inscricao` encontrada na investigação desta Spec.
Escopo: backend (Fastify, Prisma, PostgreSQL) e a página de inscrição do frontend (Next.js). Repositório `C:\Users\pedro\Documents\GitHub\ContaPassos`; caminhos abaixo relativos a ele. Linhas conferidas no commit `de5b690` (as linhas de `pedidos.routes.ts` e `page.tsx` não mudaram desde `bb12ec3`).
Implementação: por outra IA. Esta Spec é autossuficiente; o Plan será escrito depois.
Nome sugerido: `Conta Passos - Login obrigatório na inscrição e autorização de pedidos - Spec` (o arquivo continua no caminho atual até o usuário decidir).

## Decisões

### Decisão de negócio do usuário (15/11/2026)

- **DN1. Inscrever-se exige login.** Toda criação, alteração ou leitura de pedido e de inscrição pelo atleta, e todo acesso a pagamento do atleta, exigem usuário autenticado, inclusive para inscrever a si mesmo. Não existe mais checkout anônimo, nem pela UI nem pela API.
- **DN2. Compra para terceiros continua permitida**, sempre por usuário logado, que é o comprador do pedido.
- **DN3. A navegação pública continua sem login** (lista na seção 4.1): catálogo, página do evento, lotes, preços, modalidades, kits e demais páginas informativas.
- **DN4. O momento e o fluxo de login da UX não mudam.** O `AuthGate` continua no mesmo lugar (`page.tsx:1499-1505`, antes do primeiro passo), com o mesmo login, cadastro e Google e com o mesmo retorno ao passo. A mudança é o backend exigir autenticação e o pedido só nascer depois do login, o que a UI já faz (seção 1.1).
- **DN5. Só o comprador altera o pedido.** Checkout, cupom, opções de parcelamento, cortesia no pedido, remoção e inclusão de inscrições são exclusivos do comprador. O titular que não é o comprador só lê a própria inscrição no pedido. O que ele já pode fazer sobre a própria inscrição fora do pedido (área do atleta, transferência e demais rotas de `inscricoes`) não muda, exceto pagar: inscrição de pedido só é paga pelo checkout do pedido, pelo comprador (DN7). Até aqui, o titular podia alterar o pedido inteiro de outro comprador (`autorizarAcessoPedidoInterno`, 446-487).
- **DN6. Alteração por admin só com auditoria.** O admin mantém a leitura de qualquer pedido e as alterações administrativas (remover inscrição, aplicar e remover cupom). Cada alteração feita por admin em pedido de outro comprador grava um registro em `LogAuditoria` (`logs_auditoria`) **na mesma transação** da alteração, com quem (`usuarioId` do admin), quando (`criadoEm`), pedido (`entidade: "Pedido"`, `entidadeId`), ação (`tipo`, `descricao`), antes e depois (`dadosAntes`, `dadosDepois`), IP e user agent. Se o registro falhar, a alteração é desfeita. Checkout, opções de parcelamento, cortesia e inclusão de inscrição continuam exclusivos do comprador: o checkout grava aceites legais (regulamento, aptidão física) e o pagamento em nome do comprador, e os serviços de cortesia já exigem o comprador (`BackEnd/src/services/checkout-cortesia.service.ts:78,150`). Nenhum fluxo admin existente inclui inscrição em pedido: `POST /api/inscricoes/admin-create` (`BackEnd/src/modules/inscricoes/inscricoes.routes.ts:2171`) cria inscrição fora de pedido e não muda.
- **DN7. Inscrição de pedido só se paga pelo pedido, e só o comprador vê o pagamento** (decisão do usuário sobre a revisão da Etapa 4, 15/11/2026). Na área do atleta ("Minhas inscrições", banner do Dashboard e detalhe), o link de pagar de inscrição de pedido aparece só para o comprador e leva ao checkout do pedido. Quem não é o comprador (titular, admin, pedido sem comprador) não vê nada de pagamento do pedido: nem link, nem aviso, nem instrução de pagar, nem modal. A inscrição continua listada com o seu status. O titular também não recebe da API o pagamento do pedido. `POST /api/pagamentos/pix` e `/cartao` recusam inscrição que pertence a um pedido, para o comprador e para o titular.
- **Risco aceito pelo usuário:** o "core value" (inscrição em menos de 1 minuto) perde a possibilidade de um checkout sem conta. Pela UI atual o impacto é nulo, porque o login já é pedido antes do primeiro passo. Perdem-se o checkout anônimo pela API e a rota legada `POST /api/inscricoes/guest`, que o frontend não chama (seção 1.1). Um "checkout sem conta" futuro exigiria um desenho novo.

### Decisões anteriores, revistas à luz de DN1

- **DD1, DD2, DD6, DD7 (emissão de cookie), DD8 e DD10: removidas.** Elas descreviam a capacidade de visitante (token `cp_visitante_{slug}`, hash no pedido, janela de validade, vinculação do comprador). Com DN1, não existe visitante legítimo: a posse do pedido passa a ser provada pela sessão autenticada, que já tem rotação, detecção de reuso e expiração (`Sessao`). Manter o token seria uma segunda credencial sem caso de uso (YAGNI). Também deixam de existir a coluna `visitante_token_hash`, a migration e a rota `/pedidos/retomar-visitante`.
- **DD3 (aprovada, mantida):** o cookie antigo `cp_pedido_{slug}` deixa de valer no deploy, sem janela de transição. O servidor o apaga quando o recebe (4.7). Carrinhos anônimos abertos no deploy ficam inacessíveis e expiram pelo worker atual (5.2).
- **DD4 (alterada pelo usuário, agora consequência):** nenhuma resposta anônima contém dados pessoais, porque nenhuma rota de pedido ou de pagamento do atleta responde a anônimo. CPF e e-mail não são mascarados: a resposta anônima deixa de existir (o corpo é o 401 padrão do `authMiddleware`, sem dados do pedido). Para usuários autenticados, a visibilidade é a de hoje (4.3).
- **DD5 (substituída):** anônimo recebe **401** do `authMiddleware` (`MISSING_ACCESS_TOKEN` ou `INVALID_ACCESS_TOKEN`). O motivo de DD5 (evitar o auto-refresh do `apiFetch`) era não tratar um visitante legítimo como sessão expirada. Com DN1, o 401 é o comportamento desejado: com o access token de 15 min vencido, o `apiFetch` renova a sessão em silêncio e repete a chamada; sem sessão, leva a `/login?redirect=<caminho e query>` (`frontEnd/src/lib/api.ts:75-79,123-132`). A página de inscrição não chama essas rotas sem usuário (4.9), então esse redirecionamento só ocorre quando a sessão expira no meio do fluxo, como já acontece hoje em `adicionar-inscricao-terceiro` e `/pedidos/retomar`. Usuário autenticado sem relação com o pedido recebe 403 `PEDIDO_ACESSO_NEGADO`.
- **DD7 (simplificada):** `POST /pedidos/retomar` não emite cookie e só devolve pedidos que o usuário pode acessar pela regra única (4.5).
- **DD9 (aprovada, mantida):** frontend antes do backend (5.3).

## 1. Contexto e problema

### 1.1 Como funciona hoje

**Backend** (`BackEnd/src/modules/pedidos/pedidos.routes.ts`, salvo indicação):
- `POST /api/pedidos/iniciar` (805-856), com `optionalAuthMiddleware`: cria o pedido `RASCUNHO` com `compradorId = usuário ou null` (832) e responde `Set-Cookie: cp_pedido_{slug}=<pedido.id>` com `httpOnly: false`, `sameSite: lax`, `path: /` e `expires: expiraEm` (838-850).
- `POST /api/pedidos/retomar` (860-947), com `authMiddleware`: procura o pedido ativo do evento por comprador, titular (`usuarioId`), usuário pré-vinculado (`usuarioPreVinculadoId`) ou CPF igual ao do usuário (893-903), exigindo inscrição retomável, e grava o mesmo cookie (928-934).
- `validarCookiePedido` (358-379) só compara o cookie com o `pedidoId` da URL. Quem souber o ID de um pedido e o slug público do evento monta o cookie à mão.
- `prepararPedidoParaResposta` (381-415) devolve o pedido completo quando não há usuário (387-389), com `nomeAtleta`, `email` e `cpf` das inscrições (seleção em 963-972).
- `GET /api/pedidos/:pedidoId` (951-1081): sem login, basta o cookie (995-998), **mesmo para pedido com comprador**. Com login de usuário sem relação, um pedido sem comprador também cai no cookie (992-994).
- `autorizarAcessoPedido` e `autorizarAcessoPedidoInterno` (424-487), usadas pelas mutações: sem login, só o cookie; com login sem relação, pedido sem comprador cai no cookie (480-483). Também bloqueiam mutação com `PaymentAttempt` em andamento (431-440), exceto em `checkout` e `opcoes-parcelamento`. Comprador ou titular (`usuarioId`) logado passa sem cookie.
- Rotas com `optionalAuthMiddleware` em `pedidos.routes.ts`: `opcoes-parcelamento` (771), `iniciar` (805), `GET /:pedidoId` (951), `adicionar-inscricao` (1083), `DELETE /:pedidoId/inscricoes/:inscricaoId` (1962), `POST` e `DELETE /:pedidoId/cupom` (2054, 2125) e `checkout` (2290).
- `adicionar-inscricao` (1083-1443) só exige o cookie (1106), inclusive do comprador logado, e grava `compradorId = usuário` quando o pedido não tem comprador (1441-1444).
- `adicionar-inscricao-terceiro` (1536) exige login e o cookie (1546), bloqueia comprador diferente (1569-1571), mas grava `compradorId = usuário` sem condição (1907).
- `BackEnd/src/modules/pagamentos/pagamentos.routes.ts`: `podeAcessarPagamento` (135-147) aceita, sem login, o cookie montado (146). É usada em `GET /:id/status` (1170), `POST /:id/refresh-status` (1196) e `POST /:id/3ds-complete` (1253). `GET /api/pagamentos/:id` (1327) repete a regra só para usuário logado (1366-1377) e, **sem login, devolve o pagamento sem nenhuma checagem**, com `pixQrCode`, `pixTicketUrl`, `cartaoNome` e `cartaoUltimosDigitos`, e ainda pode disparar `confirmarPagamentoAprovado` (1380-1386).
- `BackEnd/src/modules/inscricoes/inscricoes-guest.routes.ts` (registrado em `BackEnd/src/app.ts:208`): `POST /api/inscricoes/guest` (126) cria inscrição e PIX sem conta; `POST /api/inscricoes/guest/retry-pix` (631) autoriza por `inscricaoId + email`. O frontend não chama nenhuma das duas (busca por `inscricoes/guest` e `retry-pix` em `frontEnd/src` sem resultado; só há um comentário em `BeneficiarioStep.tsx:189`).

**Frontend** (`frontEnd/src/app/eventos/[slug]/inscricao/page.tsx`):
- O login já acontece antes de qualquer passo: na fase `carrinho`, sem `auth.user`, aparece só o `AuthGate` (1499-1505); `beneficiario`, `kit`, `modalidade` e `resumo` exigem `auth.user` (1507, 1543, 1589, 1614).
- O pedido nasce em `iniciarPedido` (752), chamado somente em `selecionarKitSemBloqueio` (855, passo `kit`) e em `adicionarInscricaoNoPedido` (909, passo `beneficiario`). Os dois passos só renderizam com usuário, então **pela UI o pedido já é criado depois do login**. Nada precisa ser movido.
- O cookie é lido em `getCookiePedido` (152-161) e apagado em `clearCookiePedido` (163-167; usos em 312, 317, 597, 670, 680, 700, 729, 744, 1115, 1215, 1287, 1724 e 1730). Na carga, `savedId = pedidoIdUrl ?? getCookiePedido(slug)` (350) e `carregarPedido(savedId)` roda em paralelo com o evento, **antes de se saber se há usuário** (360-361). `pedidoIdUrl` vem de `?pedidoId=` ou `?pedido=` (231).
- `retomarPedidoAtivo` (398-424) chama `/pedidos/retomar` quando há usuário e nenhum pedido carregado.
- O `AuthGate` (`_components/AuthGate.tsx`) faz login, cadastro (`StepCadastro`, 498) e Google. O link do Google e os fluxos de recuperação passam `redirect=pathname` **sem a query** (151, 318, 349). O backend aceita a query no redirect (`safeAuthRedirect`, `BackEnd/src/modules/auth/auth-flow.utils.ts:57-63`).
- Links que levam a um pedido: o lembrete de pagamento do WhatsApp, enviado ao comprador (`BackEnd/src/modules/whatsapp/whatsapp.service.ts:205`), e "Minhas inscrições"/Dashboard (`frontEnd/src/app/atleta/inscricoes/page.tsx:413`, `frontEnd/src/components/atleta/Dashboard.tsx:153`), todos com `?pedidoId=`. Os e-mails apontam para `/atleta/inscricoes/...` ou para o evento.
- Páginas `/pagamento/sucesso|erro|pendente`: os `back_urls` existem em `BackEnd/src/services/payment.service.ts:485-487` (fluxo legado de preferência por inscrição), mas não há essas páginas em `frontEnd/src/app`. O fluxo de pedidos não as usa.

**Área do atleta e pagamento avulso (revisão da Etapa 4, 15/11/2026)**

Backend:
- `GET /api/inscricoes/usuario/minhas` (`BackEnd/src/modules/inscricoes/inscricoes.routes.ts:882`) e `GET /api/inscricoes/:id` (680) devolvem `pedidoId`, `compradoPorTerceiro` e `compradorPedidoNome`, mas não dizem se quem consulta é o comprador. `compradoPorTerceiro` compara o comprador com `usuarioId` (974-976, 854-856), que é nulo em toda inscrição de pedido antes da confirmação: o atleta fica em `usuarioPreVinculadoId` (`pedidos.routes.ts:1172,1618`), e `usuarioId` só é gravado ao confirmar (`payment-confirmation.service.ts:747-760`). Em inscrição pendente, o campo é `true` até para o comprador. Os dois endpoints também põem em `pagamento` o pagamento do pedido para qualquer um com acesso à inscrição, inclusive o titular. Em `GET /:id` (848-851), com `PAGAMENTO_PUBLIC_SELECT`, isso inclui `pixCopiaECola` e o valor do pedido inteiro; em `/minhas` (~966), uma seleção resumida.
- `POST /api/pagamentos/pix` (`pagamentos.routes.ts:259`) e `/cartao` (455) autorizam só por `inscricao.usuarioId === sessão` (280, 511) e ignoram `pedidoId`. Hoje a inscrição pendente de pedido recebe 403 apenas porque `usuarioId` é nulo. Se não fosse, o PIX avulso confirmaria a inscrição pelo ramo de inscrição (`payment-confirmation.service.ts:898-967`) e o pedido cobraria de novo. No sentido inverso, a inscrição confirmada pelo pedido não tem `pagamentoConfirmadoId` (752-759), e o avulso aprovado depois cai em `INSCRICAO_JA_CONFIRMADA` sem reembolso (899-908).

Frontend:
- "Pague sua inscrição" aparece para toda inscrição `RESERVADA` ou `PENDENTE_PAGAMENTO` com pedido (`frontEnd/src/app/atleta/inscricoes/page.tsx:411-413,491-499`; banner em `frontEnd/src/components/atleta/Dashboard.tsx:81-84,151-168`), inclusive para o titular, que cai num carrinho vazio (4.9 item 9). O detalhe (`frontEnd/src/app/atleta/inscricoes/[id]/page.tsx:940-947`) mostra "Realizar Pagamento" em `PENDENTE_PAGAMENTO` sem olhar o pedido: reaproveita o PIX do pedido ou chama o PIX e o cartão avulsos (288, 343). O modal também abre sozinho com cartão do pedido em andamento (258-265).

### 1.2 Cenários de ataque (bastam o ID do pedido e o slug)

- **A1. Leitura de dados pessoais:** anônimo monta `cp_pedido_{slug}=<id>` e lê, via `GET /pedidos/:id`, nome, e-mail e CPF de todas as inscrições, inclusive de pedido com comprador.
- **A2. Tomada de carrinho:** usuário logado com o cookie montado chama `adicionar-inscricao` num pedido sem comprador e vira o comprador (1441-1444).
- **A3. Inclusão em pedido de outro comprador:** `adicionar-inscricao` não checa comprador diferente.
- **A4. Tomada via inscrição para terceiro:** `adicionar-inscricao-terceiro` grava `compradorId` sem condição em pedido sem comprador (1907).
- **A5. Pagamento alheio:** `status`, `refresh-status` e `3ds-complete` aceitam o cookie montado (146).
- **A6. Mutações anônimas:** cupom, remoção de inscrição, opções de parcelamento e checkout aceitam o cookie montado.
- **A7. Leitura de pagamento sem credencial:** `GET /api/pagamentos/:id` sem login devolve o pagamento a quem souber o ID.

## 2. Objetivos e não objetivos

**Objetivos**
1. Toda rota de pedido, de inscrição no carrinho e de pagamento do atleta exige usuário autenticado (DN1).
2. Uma única regra de autorização de pedido, num só módulo, usada pelas rotas de pedidos e pelas de pagamento ligadas a pedido.
3. `compradorId` só é gravado na criação do pedido, a partir da sessão. Nenhuma rota o grava em pedido existente: ninguém vira comprador de pedido alheio (corrige A2 a A4).
4. Só o comprador altera o próprio pedido ou inclui inscrições nele (DN5; corrige A3). O admin faz alterações administrativas sempre com registro de auditoria na mesma transação (DN6).
5. O cookie `cp_pedido_{slug}` some do backend e do frontend; nenhuma decisão de acesso depende de cookie além da sessão.
6. A UX de login não muda (DN4) e o checkout logado continua igual.

**Não objetivos**
- Mudar a regra de visibilidade entre comprador, titular e transferências (`prepararPedidoParaResposta`, 391-414). Ela é preservada.
- Ações do titular sobre a própria inscrição fora do pedido (área do atleta, transferência e demais rotas de `inscricoes`): sem mudança (DN5), exceto o pagamento avulso de inscrição de pedido (DN7).
- Rotas admin, PDV (`/api/colaboradores-pdv`), cortesias fora do pedido e webhooks: sem mudança de regra.
- RLS e privilégios de banco, que têm Spec própria. Esta mudança não cria tabela nem coluna (5.1).

## 3. Decisões técnicas

- **D1. Autenticação nas rotas.** Toda rota listada em 4.4 troca `optionalAuthMiddleware` por `authMiddleware`. Anônimo recebe o 401 padrão, sem tocar no banco do pedido.
- **D2. Regra única.** Novo módulo `BackEnd/src/modules/pedidos/pedido-acesso.ts`, com uma função pura (`avaliarAcessoPedido`) que decide a partir de dados já carregados e helpers de I/O finos. Deixam de existir `validarCookiePedido`, `nomeCookiePedido`, `autorizarAcessoPedidoInterno`, o ramo de cookie de `podeAcessarPagamento` e o retorno sem usuário de `prepararPedidoParaResposta`. A regra de visibilidade por transferência migra sem mudança para o módulo.
- **D3. `compradorId` imutável pelas rotas.** Só `POST /iniciar` (832) e a criação de pedido de cortesia (`BackEnd/src/modules/inscricoes/cortesia.routes.ts:685`, pedido novo do próprio usuário) gravam `compradorId`, sempre o da sessão. As gravações de 1443 e 1907 são removidas. Como nenhuma rota altera `compradorId` depois da criação, a checagem de autorização lida antes da transação não sofre corrida (não há check-then-act sobre um valor mutável).
- **D4. Sem constraint de banco para `compradorId`.** `comprador_id` continua anulável: há pedidos legados sem comprador, e a relação `Pedido.comprador` é opcional, sem `onDelete` explícito (no Prisma, `SetNull`; `BackEnd/prisma/schema.prisma`, `model Pedido`). Um `CHECK (comprador_id IS NOT NULL)`, mesmo `NOT VALID`, quebraria o `UPDATE` de status dos pedidos legados (worker de expiração e webhook) e a exclusão de usuário. A invariante "pedido novo nasce com comprador" fica garantida por D1 + D3, por teste de rota e por varredura (6.3). Recomendação separada na seção 9.
- **D5. Pedido sem comprador (legado).** É tratado como qualquer pedido: só admin ou titular o acessam (4.3), e ninguém pode incluir inscrição nele. Não há migração de dados (5.2).
- **D6. Frontend sem cookie.** A página não lê nem escreve cookie de pedido. Restaura o pedido pela URL (`?pedidoId=`, links existentes) ou por `/pedidos/retomar`, e só chama rotas de pedido com usuário autenticado (4.9).
- **D8. Auditoria de admin pelo mecanismo existente.** O repositório já registra ações administrativas em `LogAuditoria` (`BackEnd/prisma/schema.prisma`, `model LogAuditoria`; enum `TipoAcao`), gravado com `tx.logAuditoria.create` dentro da transação da ação (por exemplo, a transferência administrativa em `BackEnd/src/modules/inscricoes/inscricoes.routes.ts:1290` e `registrar` em `checkout-cortesia.service.ts:141-145`). Esta Spec usa o mesmo modelo, sem tabela, coluna ou serviço novo. O único acréscimo é o helper `registrarAlteracaoAdminPedido` em `pedido-acesso.ts`, porque três rotas aplicam a mesma regra (DN6) e o formato do registro precisa ser um só.
- **D7. Rotas guest removidas.** `inscricoesGuestRoutes` deixa de ser registrado e o módulo é apagado (4.8), porque cria inscrição sem conta, contrariando DN1, e não tem chamador no frontend.
- **D9. Níveis de acesso ao pagamento.** `PAGADOR` (dono da inscrição avulsa ou da troca de kit; comprador do pedido com a condição de comprador), `ADMIN` e `TITULAR` (leitura). Só o `PAGADOR` conclui o 3DS e recebe o desafio 3DS no `/status`; `GET /api/pagamentos/:id` (pagamento inteiro) é só do `PAGADOR` e do `ADMIN`. `refresh-status` é leitura: só sincroniza com o provedor. A regra fica em `acessoAoPedidoDoPagamento` (`pedido-acesso.ts`) e em `nivelDeAcessoAoPagamento` (`pagamentos.routes.ts`).
- **D10. Pagamento avulso só de inscrição sem pedido.** `/pix` e `/cartao` respondem 409 `INSCRICAO_PAGA_PELO_PEDIDO` quando `inscricao.pedidoId` não é nulo, logo depois da checagem de dono e antes de qualquer efeito (cancelamento de PIX legado, atribuição Meta, endereço do perfil, gateway). Quem não é dono continua recebendo o 403 de hoje, sem saber se a inscrição é de pedido. A recusa gera `console.warn` com `inscricaoId` e `pedidoId`, porque indica dado fora da invariante. Concorrência: `pedidoId` só é gravado na criação da inscrição (`pedidos.routes.ts:1170,1616`; `cortesia.routes.ts:705`) e nenhuma rota o altera, então a checagem lê um valor imutável. Sem constraint de banco (exigiria trigger entre tabelas). A confirmação não muda; os dados existentes são verificados em 9.
- **D11. Quem paga na área do atleta.** `/inscricoes/usuario/minhas` e `GET /inscricoes/:id` devolvem `pedidoDeOutroComprador: boolean`: a inscrição tem pedido e `compradorId` difere do usuário da sessão, o que inclui titular, admin e pedido legado sem comprador. O valor vem de um helper único em `inscricoes.routes.ts`. É projeção para a tela; quem autoriza é `EXCLUSIVA_COMPRADOR` no checkout. `compradorId` não é exposto ao titular (lista de permissão de DN5), e `compradoPorTerceiro` não é usado (1.1). A chave de cache sobe de `inscricoes:usuario:v4` para `v5`. No frontend, a regra fica em `frontEnd/src/lib/pagamento-inscricao.ts`. Sem o campo (5.3), a tela mantém o link de pagar.
- **D12. O pagamento do pedido só sai para o comprador na área do atleta.** Em `GET /inscricoes/:id` e `/minhas`, o `pagamento` só considera os pagamentos do pedido quando `pedidoDeOutroComprador` é `false`. Em `GET /:id`, o admin também os recebe, por coerência com D9. `/minhas` não tem exceção, porque lista as inscrições do próprio usuário. Os pagamentos avulsos da própria inscrição continuam. Sem eles, `pagamento` é `null`; a tela já trata isso (modal, polling e botão de atualizar usam `?.`; o comprovante e a lista não leem o campo).

## 4. Desenho

### 4.1 O que é público e o que exige login (DN3)

| Público, sem login (inalterado) | Exige login (DN1) |
|---|---|
| Catálogo e busca de eventos; página do evento (`GET /api/eventos/:slug`, `GET /api/kits/evento/:eventoId` sem `admin=true` e as demais leituras de evento) | Criar pedido (`POST /api/pedidos/iniciar`) e retomar (`/retomar`, que já exige) |
| Lotes, preços, modalidades, kits e disponibilidade exibidos na página do evento e na abertura de `/eventos/[slug]/inscricao` | Ler o pedido (`GET /api/pedidos/:id`) |
| Regulamento, páginas informativas, institucionais e de SEO | Incluir inscrição (para si ou para terceiro), remover inscrição, cupom, cortesia no pedido, opções de parcelamento e checkout |
| Fluxos de autenticação (login, cadastro, Google, magic link, recuperação e definição de senha) | Status, atualização, 3DS e leitura de pagamento (`/api/pagamentos/:id`, `/:id/status`, `/:id/refresh-status`, `/:id/3ds-complete`) |
| Webhooks do gateway (autenticados pela assinatura, não por usuário) | Área do atleta (já exige) |

A página `/eventos/[slug]/inscricao` continua abrindo sem login: ela carrega o evento e os kits públicos e mostra o `AuthGate`, como hoje. `POST /api/cupons/validar` (`BackEnd/src/modules/cupons/cupons.routes.ts:630`, `optionalAuthMiddleware`) não cria nem altera pedido e fica como está (ver "Ambiguidades").

### 4.2 Contrato do módulo `pedido-acesso.ts`

```ts
export type AcaoPedido =
  | "LEITURA"
  | "ALTERACAO"            // remover inscrição, cupom: comprador; admin com auditoria (DN6)
  | "EXCLUSIVA_COMPRADOR"  // checkout, opções de parcelamento, cortesia: só o comprador
  | "INCLUSAO_INSCRICAO";  // incluir inscrição: só o comprador
export type ViaAcesso = "ADMIN" | "COMPRADOR" | "TITULAR";

export interface ContextoAcessoPedido {
  pedido: {
    id: string;
    compradorId: string | null;
    inscricoes: Array<{ id: string; usuarioId: string | null }>; // ativas: status fora de CANCELADA, EXPIRADA, RESERVA_EXPIRADA
  };
  inscricoesTransferidas: ReadonlySet<string>;
  usuario: { id: string; tipo: string }; // sempre presente: as rotas usam authMiddleware
  acao: AcaoPedido;
}

export type DecisaoAcessoPedido =
  | { permitido: true; via: ViaAcesso; inscricoesVisiveis: string[]; exigeAuditoriaAdmin: boolean } // true só com via ADMIN e acao ALTERACAO
  | { permitido: false };

export function avaliarAcessoPedido(contexto: ContextoAcessoPedido): DecisaoAcessoPedido; // pura, sem I/O
export async function carregarContextoAcessoPedido(db, pedidoId: string, usuario, acao: AcaoPedido): Promise<ContextoAcessoPedido | null>; // null = 404
export async function autorizarPedido(request, reply, pedidoId: string, opcoes: { acao: AcaoPedido; bloquearSePagamentoEmAndamento: boolean }): Promise<Extract<DecisaoAcessoPedido, { permitido: true }> | null>;
export function filtrarPedidoParaResposta<T extends { inscricoes: Array<{ id: string }> }>(pedido: T, decisao: Extract<DecisaoAcessoPedido, { permitido: true }>): T;
export async function acessoAoPedidoDoPagamento(db, usuario, pedidoId: string): Promise<AcessoAoPedidoDoPagamento>; // D9: comprador, admin, titular ou nenhum
export function limparCookiesPedidoLegado(request, reply): void; // 4.7
export async function registrarAlteracaoAdminPedido(tx, request, params: {
  pedidoId: string;
  tipo: "EDITAR" | "DELETAR";
  descricao: string;   // ex.: "Admin removeu a inscrição <id> do pedido <id>"
  dadosAntes: object;  // só IDs, status e valores; nunca CPF, e-mail ou nome
  dadosDepois: object;
}): Promise<void>; // tx.logAuditoria.create: usuarioId = admin, entidade "Pedido", entidadeId, ipAddress = request.ip, userAgent
```

- `autorizarPedido` é o único ponto de entrada das rotas de pedido: carrega o contexto, chama `avaliarAcessoPedido` e responde 404 ou 403 (4.6).
- Com `bloquearSePagamentoEmAndamento: true`, mantém o bloqueio atual de `PaymentAttempt` em andamento (hoje em 431-440, mesma lista de status e mesmo 409 `PAYMENT_IN_PROGRESS`). O valor de cada rota está na tabela 4.4 e reproduz o comportamento de hoje.
- Quando `exigeAuditoriaAdmin` é `true`, a rota chama `registrarAlteracaoAdminPedido` com o `tx` da própria transação da alteração, depois da mudança e antes do fim do callback. Erro no registro propaga e desfaz a transação inteira; a rota responde 500 e nada muda. O comprador (inclusive um admin no próprio pedido) não gera esse registro.
- `filtrarPedidoParaResposta` substitui o filtro de `prepararPedidoParaResposta` e mantém `normalizarPedidoComPagamentoAtual`.

### 4.3 Regra de decisão (ordem de avaliação)

"Condição de comprador" = `compradorId === usuario.id` e (sem inscrições ou alguma inscrição não transferida), a mesma de hoje (400-409).

1. **Comprador.** Com a condição de comprador: `LEITURA`, `ALTERACAO` e `EXCLUSIVA_COMPRADOR` permitidos, via `COMPRADOR`, visíveis = as do próprio usuário mais as não transferidas, `exigeAuditoriaAdmin: false`. `INCLUSAO_INSCRICAO` exige só `compradorId === usuario.id` (a checagem de `RASCUNHO` da rota torna a condição de transferência irrelevante).
2. **Admin** (`usuario.tipo === "ADMIN"`, quando não é o comprador):
   - `LEITURA`: permitido, via `ADMIN`, todas as inscrições visíveis (como hoje, 387);
   - `ALTERACAO`: permitido, via `ADMIN`, com `exigeAuditoriaAdmin: true` (DN6), inclusive em pedido sem comprador;
   - `EXCLUSIVA_COMPRADOR` e `INCLUSAO_INSCRICAO`: negado (DN6).
3. **Titular** (`inscricao.usuarioId === usuario.id`, não comprador): só `LEITURA`, via `TITULAR`, visíveis = só as dele (DN5). As demais ações são negadas.
4. Senão: negado, inclusive em pedido sem comprador. `INCLUSAO_INSCRICAO` em pedido sem comprador é sempre negada (fecha A2 e A4); em pedido de outro comprador também (fecha A3).
Matriz obrigatória de testes unitários (C = comprador; T = titular não comprador; X = usuário sem relação):

| # | Pedido | Usuário | Ação | Resultado |
|---|---|---|---|---|
| 1 | comprador C, inscrição não transferida | C | LEITURA | `COMPRADOR`, visíveis = as não transferidas e as de C |
| 2 | comprador C, todas transferidas | C | LEITURA | negado (regra atual) |
| 3 | comprador C, sem inscrições | C | LEITURA | `COMPRADOR` |
| 4 | comprador C, inscrição de T | T | LEITURA | `TITULAR`, só a inscrição de T |
| 5 | comprador C, inscrição de T | T | ALTERACAO | negado (DN5) |
| 6 | comprador C, inscrição de T | T | INCLUSAO_INSCRICAO | negado |
| 7 | comprador C | X | LEITURA | negado |
| 8 | comprador C | X | ALTERACAO | negado |
| 9 | comprador C | X | INCLUSAO_INSCRICAO | negado (A3) |
| 10 | sem comprador | X | INCLUSAO_INSCRICAO | negado (A2, A4) |
| 11 | sem comprador | X | LEITURA | negado |
| 12 | sem comprador, inscrição de T | T | LEITURA | `TITULAR` |
| 13 | sem comprador, inscrição de T | T | INCLUSAO_INSCRICAO | negado |
| 14 | comprador C | admin | LEITURA | `ADMIN`, todas visíveis, sem auditoria |
| 15 | comprador C | admin | INCLUSAO_INSCRICAO | negado (DN6) |
| 16 | comprador C | C | INCLUSAO_INSCRICAO | `COMPRADOR` |
| 17 | comprador C, inscrição não transferida | C | ALTERACAO | `COMPRADOR` |
| 18 | comprador C, todas transferidas | C | ALTERACAO | negado (regra atual) |
| 19 | sem comprador, inscrição de T | T | ALTERACAO | negado (DN5) |
| 20 | comprador C | admin | ALTERACAO | `ADMIN`, `exigeAuditoriaAdmin: true` (DN6) |
| 21 | comprador C | admin | EXCLUSIVA_COMPRADOR | negado (DN6) |
| 22 | comprador é o próprio admin | admin | ALTERACAO | `COMPRADOR`, `exigeAuditoriaAdmin: false` |
| 23 | comprador C, inscrição não transferida | C | EXCLUSIVA_COMPRADOR | `COMPRADOR` |
| 24 | comprador C, inscrição de T | T | EXCLUSIVA_COMPRADOR | negado (DN5) |
| 25 | sem comprador | admin | ALTERACAO | `ADMIN`, `exigeAuditoriaAdmin: true` |

**Resposta ao titular (DN5).** Com via `TITULAR`, `filtrarPedidoParaResposta` devolve só `id`, `eventoId`, `status`, `expiraEm`, `criadoEm` e `inscricoes` (a própria). Aceites legais, IP, user agent, dados de Meta, valores e pagamentos do comprador não saem. É lista de permissão: coluna nova em `pedidos` não aparece para o titular sem decisão explícita.

### 4.4 Rotas afetadas (lista completa)

`pedidos.routes.ts`, salvo indicação. "Bloqueio" = `bloquearSePagamentoEmAndamento`.

| Rota | Linha | Hoje | Depois |
|---|---|---|---|
| `POST /:pedidoId/opcoes-parcelamento` | 771 | `optionalAuth`, `autorizarAcessoPedido` | `authMiddleware`; `autorizarPedido` `EXCLUSIVA_COMPRADOR`, bloqueio `false` (exceção atual) |
| `POST /iniciar` | 805 | `optionalAuth`; `compradorId` nulo se anônimo; cookie | `authMiddleware`; `compradorId = usuário` sempre; sem cookie; limpa o legado. Corpo inalterado (`pedidoId`, `expiraEm`, `eventoSlug`) |
| `POST /retomar` | 860 | `authMiddleware`; busca ampla; cookie | sem cookie; busca alinhada à regra (4.5). Corpo inalterado |
| `GET /:pedidoId` | 951 | `optionalAuth`; cookie para anônimo | `authMiddleware`; `autorizarPedido` `LEITURA`; resposta por `filtrarPedidoParaResposta`. Os ramos de expiração e retry (1000-1080) não mudam, mas toda resposta passa pelo mesmo filtro (as três chamadas a `prepararRespostaPedido`) |
| `POST /:pedidoId/adicionar-inscricao` | 1083 | `optionalAuth`; só cookie (1106); grava comprador (1441-1444) | `authMiddleware`; `autorizarPedido` `INCLUSAO_INSCRICAO`, bloqueio `false` (a checagem de `RASCUNHO` já cobre); remover 1441-1444 |
| `POST /:pedidoId/adicionar-inscricao-terceiro` | 1536 | login mais cookie (1546); grava comprador (1907) | `autorizarPedido` `INCLUSAO_INSCRICAO`, bloqueio `false`; remover 1906-1907; a checagem de 1569-1571 fica coberta pela regra e sai |
| `DELETE /:pedidoId/inscricoes/:inscricaoId` | 1962 | `optionalAuth`, `autorizarAcessoPedido` | `authMiddleware`; `ALTERACAO`, bloqueio `true`; via `ADMIN`: `registrarAlteracaoAdminPedido` (`DELETAR`) dentro da transação existente (1973) |
| `POST /:pedidoId/cupom` | 2054 | idem | idem; via `ADMIN`: registro (`EDITAR`) dentro da transação existente (2067) |
| `DELETE /:pedidoId/cupom` | 2125 | idem | idem; via `ADMIN`: registro (`EDITAR`) dentro da transação existente (2136) |
| `POST /:pedidoId/cortesia/reconhecer` | 2175 | `authMiddleware`, `autorizarAcessoPedido` | `EXCLUSIVA_COMPRADOR`, bloqueio `true` |
| `GET /:pedidoId/cortesia/opcoes/:inscricaoId` | 2209 | idem | `LEITURA` |
| `POST /:pedidoId/cortesia` | 2221 | idem | `EXCLUSIVA_COMPRADOR`, bloqueio `true` |
| `GET /:pedidoId/cortesia/:inscricaoId/previa-remocao` | 2241 | idem | `LEITURA` |
| `DELETE /:pedidoId/cortesia/:inscricaoId` | 2253 | idem | `EXCLUSIVA_COMPRADOR`, bloqueio `true` |
| `POST /:pedidoId/finalizar-cortesia` | 2269 | idem | `EXCLUSIVA_COMPRADOR`, bloqueio `true` |
| `POST /:pedidoId/checkout` | 2290 | `optionalAuth`, `autorizarAcessoPedido` (2308) | `authMiddleware`; `EXCLUSIVA_COMPRADOR`, bloqueio `false` (exceção atual) |
| `GET /api/pagamentos/:id/status` (`pagamentos.routes.ts`) | 1170 | `optionalAuth`; `podeAcessarPagamento` com cookie | `authMiddleware`; qualquer nível (D9); `action` (3DS) só para `PAGADOR` |
| `POST /api/pagamentos/:id/refresh-status` | 1196 | idem | `authMiddleware`; qualquer nível (leitura: só sincroniza com o provedor); `action` só para `PAGADOR` |
| `POST /api/pagamentos/:id/3ds-complete` | 1253 | idem | `authMiddleware`; só `PAGADOR` (grava a tentativa); admin e titular 403 `WRONG_USER` |
| `GET /api/pagamentos/:id` | 1327 | `optionalAuth`; anônimo sem checagem; regra repetida para logado (1366-1377) | `authMiddleware`; só `PAGADOR` ou `ADMIN`; titular 403 |
| `POST /api/pagamentos/pix` (`pagamentos.routes.ts`) | 259 | dono por `usuarioId` | inalterado, mais 409 `INSCRICAO_PAGA_PELO_PEDIDO` para inscrição com pedido (D10) |
| `POST /api/pagamentos/cartao` | 455 | idem | idem |
| `GET /api/inscricoes/usuario/minhas` e `GET /api/inscricoes/:id` (`inscricoes.routes.ts`) | 882, 680 | sem indicação do comprador; pagamento do pedido para todos | acrescentam `pedidoDeOutroComprador` (D11); o pagamento do pedido só vai ao comprador, e ao admin no detalhe (D12) |
| `POST /api/inscricoes/guest` e `/guest/retry-pix` | `inscricoes-guest.routes.ts:126,631` | anônimo | removidas (4.8) |

Com DN5, o titular não comprador passa a receber 403 `PEDIDO_ACESSO_NEGADO` em todas as rotas `ALTERACAO`, `EXCLUSIVA_COMPRADOR` e `INCLUSAO_INSCRICAO` acima (opções de parcelamento, remoção de inscrição, cupom, cortesia, checkout e inclusão). Nas rotas `LEITURA` (`GET /:pedidoId` e as leituras de cortesia), ele continua vendo só a própria inscrição.

Com DN6, o admin que não é o comprador recebe 403 em `EXCLUSIVA_COMPRADOR` e `INCLUSAO_INSCRICAO`, e só altera pelas três rotas `ALTERACAO`, sempre com registro de auditoria.

**Serviços de cortesia** (`BackEnd/src/services/checkout-cortesia.service.ts`): `carregarPedidoMutavel` (70-80) e `opcoesCortesiaCheckout` (149-150) aceitam hoje pedido **sem** comprador (`pedido.compradorId && ...`), e `finalizarPedidoCortesiaGratuita` grava `compradorId: params.usuarioId` no `updateMany` (362). As duas checagens passam a `pedido.compradorId !== usuarioId` (403 `PEDIDO_SEM_ACESSO`, como hoje), em linha com a regra da rota, e `compradorId` sai desse `updateMany` (o valor já é o do comprador).

`podeAcessarPagamento` dá lugar a `nivelDeAcessoAoPagamento` (D9): `PAGADOR` para o dono da inscrição avulsa ou da troca de kit e para o comprador do pedido (`EXCLUSIVA_COMPRADOR`); `ADMIN`; `TITULAR` para quem só lê o pedido; `NENHUM` nos demais casos. Resposta negativa inalterada: 403 `WRONG_USER`.

Os `include` que só existiam para o cookie (por exemplo, `evento.slug` do pedido em `podeAcessarPagamento`) podem sair, desde que nenhum outro uso dependa deles.

**Gravações de `compradorId` (revisadas):** 832 (criação em `/iniciar`): legítima e passa a ser sempre da sessão. 1443, 1907 e `checkout-cortesia.service.ts:362`: removidas. `cortesia.routes.ts:685` (pedido novo do usuário logado): legítima. Qualquer gravação nova de `compradorId` em pedido existente fica proibida por esta Spec. Scripts administrativos de suporte (por exemplo, fusão de contas duplicadas em `BackEnd/src/scripts/`) continuam fora das rotas e fora desta regra.

### 4.5 `POST /api/pedidos/retomar`

Continua com `authMiddleware` e o mesmo corpo de resposta. Muda:
- não grava cookie (remover 928-934);
- a busca passa a devolver somente pedidos que o usuário pode ler pela regra 4.3: evento indicado, status `RASCUNHO` ou `AGUARDANDO_PAGAMENTO`, `expiraEm > agora`, e
  - `compradorId = usuário` (com ou sem inscrição retomável), **ou**
  - inscrição retomável com `usuarioId = usuário`;
- saem os ramos por `usuarioPreVinculadoId` e por CPF (896-903). Hoje eles só resultavam em acesso por causa do cookie gravado em seguida, já que o `GET` decide por comprador ou `usuarioId`. Sem cookie, devolveriam um pedido que o usuário não consegue abrir;
- `orderBy: { criadoEm: "desc" }` continua (o mais recente vence, como o cookie fazia por slug).

Incluir o pedido do comprador **sem inscrição** é o que preserva o comportamento atual do cookie: hoje, um refresh durante a escolha do kit restaura o pedido vazio (e o `Timer` da reserva). Sem o cookie, só `retomar` pode restaurá-lo.

### 4.6 Contrato de erros

| Situação | HTTP | Corpo |
|---|---|---|
| Sem sessão ou access token inválido | 401 | o do `authMiddleware` (`BackEnd/src/middlewares/auth.middleware.ts:42,58`), sem dados do pedido |
| Pedido inexistente | 404 | `{ error: "Pedido não encontrado", statusCode: 404 }` (inalterado) |
| Usuário autenticado sem direito à ação | 403 | `{ error: "Acesso negado ao pedido", code: "PEDIDO_ACESSO_NEGADO", statusCode: 403 }` |
| Pagamento em andamento (inalterado) | 409 | `code: "PAYMENT_IN_PROGRESS"` (434-439) |
| Pagamento de outro usuário (inalterado) | 403 | `code: "WRONG_USER"` |
| Rotas guest removidas | 404 | o padrão do Fastify para rota inexistente |
| Pagamento avulso de inscrição que pertence a um pedido | 409 | `{ error: "Esta inscrição faz parte de um pedido. O pagamento é feito pelo pedido.", code: "INSCRICAO_PAGA_PELO_PEDIDO", statusCode: 409 }` |

O 403 não diferencia "pedido com outro comprador" de "pedido sem comprador", para não revelar o estado de um pedido alheio.

### 4.7 Cookie legado `cp_pedido_{slug}` (DD3)

- Nenhum código lê o cookie para decidir acesso.
- `limparCookiesPedidoLegado(request, reply)`: para cada cookie recebido cujo nome começa com `cp_pedido_`, responde `clearCookie(nome, { path: "/" })`. É chamado num único hook `onRequest` do plugin `pedidosRoutes`, que cobre todas as rotas de pedido. O nome não precisa do slug do pedido da URL.
- O cookie antigo também expira sozinho em `expiraEm` (838-850, 928-934). A limpeza só antecipa isso.
- Varredura de aceite: `cp_pedido_` aparece em `BackEnd/src` apenas em `pedido-acesso.ts` e nos testes, e não aparece em `frontEnd/src`.

### 4.8 Remoção das rotas guest

- Remover `app.register(inscricoesGuestRoutes, ...)` (`BackEnd/src/app.ts:208`) e o import (44), apagar `BackEnd/src/modules/inscricoes/inscricoes-guest.routes.ts` e o ramo `guestRegistration` de `BackEnd/src/services/http-rate-limit.service.ts` (28 e 102), se não houver outro uso.
- Antes de apagar, conferir se funções exportadas ou helpers locais desse arquivo são usados em outro lugar (hoje só `inscricoesGuestRoutes` é exportado). Código compartilhado que só esse arquivo usava sai junto. O que tiver outro chamador fica.
- Inscrições e pagamentos já criados por esse fluxo não mudam: o atleta os vê pela área logada (a rota guest criava ou vinculava o usuário por e-mail e enviava magic link), e o webhook continua confirmando PIX pendente.
- Verificação antes do deploy, pelo usuário: se os logs do Railway tiverem retenção, contar chamadas a `/api/inscricoes/guest` nos últimos 30 dias. Havendo chamadas, há um consumidor externo desconhecido, e a remoção deve ser confirmada antes de seguir.

### 4.9 Frontend (`frontEnd/src/app/eventos/[slug]/inscricao/page.tsx` e `_components/AuthGate.tsx`)

O que o usuário vê não muda (DN4). Mudanças:
1. **Remover o cookie:** apagar `getCookiePedido` e `clearCookiePedido` (152-167). Os usos de `clearCookiePedido` (312, 317, 597, 670, 680, 700, 729, 744, 1115, 1215, 1287, 1724, 1730) são removidos sem substituto: o backend não emite mais o cookie, e o fim do pedido já é tratado pelo estado (`setPedido(null)`, fase e passo), como hoje.
2. **Carga inicial:** `savedId = pedidoIdUrl` (sem cookie). O pedido da URL só é carregado **depois que `auth.loading` termina e se houver `auth.user`**. Com usuário, a carga acontece dentro da mesma tela de carregamento de hoje (`if (loading || auth.loading) return <LoadingScreen />`, 1378), sem passo intermediário visível. Sem usuário, nenhuma rota de pedido é chamada e o `AuthGate` aparece, como hoje. Depois do login (`onAuthenticated`), o pedido da URL é carregado. O evento e os kits continuam carregando sem login.
3. **Retomada:** `retomarPedidoAtivo` continua disparando com `authUserId` e sem pedido carregado. Quando há `pedidoIdUrl`, só roda se a carga desse pedido falhar (404, 403 ou expirado), para não trocar o pedido do link pelo mais recente.
4. **Resultado de `carregarPedido`:** 403, 404 e 410 seguem o comportamento atual (retorna `null` e o carrinho recomeça). 401 só ocorre se a sessão expirar no meio do fluxo; aí vale o comportamento padrão do `apiFetch` (refresh e, se falhar, `/login?redirect=` com caminho e query).
5. **Retorno do login com a query:** no `AuthGate`, o `redirect` do Google (151) e dos fluxos de recuperação (318, 349) passa a ser `pathname + search`. Assim o `?pedidoId=` de um link (WhatsApp, "Minhas inscrições") sobrevive ao login Google, como já sobrevive ao `/login` do `apiFetch`. O backend já aceita a query (`safeAuthRedirect`). Botões, textos e ordem do `AuthGate` não mudam.
6. **Sem criação antes do login:** `iniciarPedido` continua chamado só nos passos `kit` e `beneficiario`, que exigem `auth.user`. Acrescentar a guarda `if (!auth.user) return null` em `iniciarPedido`, para que um caminho futuro não crie pedido sem sessão (o backend responderia 401 de qualquer forma).
7. `BeneficiarioStep.tsx:189-226` (ramo "sem usuário logado") já não é alcançável, porque o passo só renderiza com usuário. A remoção é opcional e fica em "Recomendações separadas", para não misturar limpeza com a correção.
8. Texto de UI sem travessão (regra do projeto). Nenhum texto novo é previsto.
9. **A página de inscrição só carrega pedido do próprio comprador.** `carregarPedido` descarta o pedido cujo `compradorId` difere do usuário da sessão (inclusive a visão mínima do titular, que não traz `compradorId`). Hoje esse caso termina em 403 no checkout; com a resposta mínima, a página quebraria ao montar o carrinho sem valores. O que o comprador vê não muda (DN4).

### 4.10 Casos de fluxo e impactos verificados

- **Inscrição para si (logado):** igual a hoje. `adicionar-inscricao` deixa de exigir o cookie do comprador logado (1106), o que corrige o caso em que o comprador chegava por link sem cookie e recebia 403.
- **Compra para terceiros (DN2):** igual a hoje, só para o comprador do pedido. O titular terceiro com conta acessa como `TITULAR`, só a própria inscrição.
- **Links de pagamento** (WhatsApp ao comprador; "Minhas inscrições" e Dashboard, já logados): abrem `/eventos/[slug]/inscricao?pedidoId=`. Sem sessão, aparece o `AuthGate`; depois do login (inclusive Google, 4.9 item 5), o pedido abre na fase correta. Com outra conta logada, o pedido não abre (403) e o carrinho recomeça, como hoje.
- **3DS e status de pagamento:** chamadas do mesmo site com a sessão (`apiFetch`, `credentials: "include"`). Access token vencido durante o desafio é renovado pelo refresh automático.
- **Páginas `/pagamento/*` do Mercado Pago:** não existem no frontend, e o fluxo de pedidos não usa `back_urls` (1.1). Sem impacto.
- **E-mails:** apontam para `/atleta/inscricoes/...`, para o evento ou para fluxos de autenticação. Sem impacto.
- **Webhooks:** não usam cookie nem sessão. Sem impacto.
- **Transferências:** visibilidade preservada (matriz 1, 2 e 4; teste de rota existente).
- **Admin:** acesso de leitura e alteração como hoje. Não inclui inscrição em pedido alheio (matriz 15); as rotas administrativas não mudam.
- **PDV:** usa `/api/colaboradores-pdv` (`BackEnd/src/app.ts:218`), não as rotas de pedido do atleta. A única referência a PDV em `pedidos.routes.ts` é a restrição de kit (527-533 e 1203). Sem impacto.
- **Várias abas no mesmo evento:** o pedido vem da URL ou do mais recente do comprador (`retomar`). Sem cookie compartilhado, uma aba não invalida a outra.
- **Pedidos legados sem comprador:** 5.2.

### 4.11 Observabilidade

- Usar `logSecurityEvent` (`BackEnd/src/services/security.service.ts:13`), acrescentando `PEDIDO_ACESSO_NEGADO` ao tipo `SecurityEventType`.
- Em cada 403 de `autorizarPedido`: `pedidoId`, `acao`, `userId`, rota e IP. Nunca dados das inscrições.
- Alteração por admin: `LogAuditoria` na mesma transação (DN6), além do log de aplicação já existente.
- Não há evento para o cookie legado: a limpeza é silenciosa e o cookie expira em minutos.

### 4.12 Área do atleta (DN7)

Vale para inscrição `RESERVADA` ou `PENDENTE_PAGAMENTO` com pedido. A regra é `pagamentoPeloPedido` (`frontEnd/src/lib/pagamento-inscricao.ts`).

| Tela | Comprador (ou campo ausente) | Quem não é o comprador (titular, admin, pedido sem comprador) |
|---|---|---|
| Minhas inscrições (card) | link "Pague sua inscrição" para `/eventos/<slug>/inscricao?pedidoId=` | card normal, sem nada de pagamento |
| Dashboard (banner) | banner "Pague sua inscrição" | sem banner |
| Detalhe | link "Pague sua inscrição"; "Realizar Pagamento" (modal avulso) não aparece | nenhum link, aviso ou modal; a descrição de status com instrução de pagar é omitida, e o rótulo do status continua |

- Inscrição avulsa: "Realizar Pagamento" e o modal continuam como hoje.
- O modal de cartão não abre sozinho para quem não é o comprador.
- Estado derivado no render, sem estado novo nem Effect. Link nativo (`Link`).
- Sem animação. Custo de render desprezível.
- Mobile: o link reaproveita as classes atuais, sem `whitespace-nowrap` novo.
- Classes Tailwind estáticas. Texto sem travessão.

## 5. Migração e transição

### 5.1 Banco

Nenhuma migration. Não há tabela, coluna nem índice novo. A Spec de RLS não é afetada.

### 5.2 Pedidos sem `compradorId` no deploy (DD3)

Decisão: **não migrar nem expirar à força; o acesso de atleta fica restrito à regra 4.3.**
- `RASCUNHO` e `AGUARDANDO_PAGAMENTO` sem comprador ficam inacessíveis (exceto ao titular por `usuarioId` e ao admin) e expiram pelo worker atual em `expiraEm` (reserva de `TEMPO_RESERVA_MINUTOS`, padrão 15, `BackEnd/src/config/env.ts:84`), liberando vagas e estoque como hoje.
- PIX já gerado e pago depois do deploy é confirmado pelo webhook, como hoje. O atleta vê a inscrição pela área logada.
- `CONFIRMADO`, `EXPIRADO` e `CANCELADO` sem comprador são histórico. Continuam visíveis ao titular e ao admin, sem mudança de dados.
- Expirar à força foi descartado: reescreveria status de pedidos que talvez ainda recebam pagamento e duplicaria a lógica do worker. Exigir login e aplicar a regra 4.3 já fecha A1 a A7.

Verificação antes do deploy (somente leitura, pelo usuário ou pela sessão principal; nunca pela IA implementadora em produção): contar pedidos com `comprador_id IS NULL`, status `RASCUNHO` ou `AGUARDANDO_PAGAMENTO` e `expira_em > now()`. O esperado é 0, porque a UI exige login. Se houver, aguardar a expiração ou escolher outro horário.

### 5.3 Ordem de deploy (DD9) e rollback

1. **Frontend:** não lê cookie, só chama rotas de pedido com usuário e usa `retomar`. Funciona com o backend antigo: o backend antigo continua gravando o cookie, o navegador continua enviando-o, e as rotas antigas o validam (inclusive `adicionar-inscricao`, 1106).
2. **Backend.**

Rollback: voltar o backend reabre as falhas, mas não quebra dados (não há migration). O frontend novo funciona com o backend antigo, então ele pode ficar. Voltar só o frontend com o backend novo também funciona: o frontend antigo já chama `retomar` com usuário. A única perda é a de um anônimo com cookie ou `?pedidoId=`, que, ao abrir a página, é levado ao `/login` pelo 401, em vez de ver o `AuthGate`.

## 6. Testes

Padrões do repositório:
- unitários Vitest em `src/**/__tests__/*.test.ts` (`npm test`);
- testes de rota com Fastify e `inject` (exemplo: `src/modules/favoritos/__tests__/favoritos.routes.test.ts`);
- integração com banco real em `*.integration.test.ts` via `TEST_DATABASE_URL`, no perfil Docker de teste (com o Plan de RLS aplicado: `cd BackEnd && npm run test:docker:integration`).

Hoje não há teste que cubra `iniciar`, `adicionar-inscricao`, `cp_pedido_` ou as rotas guest (busca em `src/**/*.test.ts` sem resultado).

**6.1 Unidade da regra** (`BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts`)
- As 25 linhas da matriz 4.3, uma por caso.
- `inscricoesVisiveis` exatas nos casos 1, 4 e 14.
- Inscrição com `usuarioId` nulo nunca concede `TITULAR`.

**6.2 Integração HTTP** (`BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`, com o `app` real, `inject`, banco de teste e gateway `mock`)
1. **Anônimo recebe 401 sem dados:** em cada rota da tabela 4.4 (pedidos e pagamentos), sem sessão e com `Cookie: cp_pedido_{slug}=<id>` forjado, a resposta é 401 e o corpo não contém `cpf`, `email`, `nomeAtleta`, `pixQrCode` nem `cartaoNome`. Nenhuma linha muda no banco (contagem de pedidos, inscrições, cupons e `PaymentAttempt` antes e depois).
2. **`POST /iniciar` logado:** 201, `compradorId` igual ao usuário, nenhum `Set-Cookie` de `cp_pedido_` ou `cp_visitante_` (a não ser o de limpeza, se o cookie legado foi enviado). Corpo com `pedidoId`, `expiraEm` e `eventoSlug`.
3. **Ataque A2 (obrigatório):** pedido legado sem comprador (criado direto no banco de teste) com uma inscrição. Atacante logado com o cookie forjado chama `adicionar-inscricao`. Esperado: 403 `PEDIDO_ACESSO_NEGADO`, `compradorId` continua nulo, nenhuma inscrição nova, estoque e vagas inalterados.
4. **Ataque A3 (obrigatório):** pedido do comprador X. Atacante logado com o cookie forjado chama `adicionar-inscricao`. Esperado: 403, `compradorId = X`, contagem de inscrições inalterada.
5. **Ataque A4:** os cenários 3 e 4 em `adicionar-inscricao-terceiro`, com os mesmos resultados.
6. **Comprador sem cookie:** o comprador logado, sem nenhum cookie de pedido, inclui inscrição para si (201) e para terceiro (201), e `compradorId` não muda.
7. **Leitura:** pedido de X com inscrição do titular T: X recebe 200 com todas as inscrições não transferidas; T recebe 200 só com a dele; usuário sem relação recebe 403; admin recebe 200 com todas.
8. **Titular só lê (DN5):** no pedido de X, T recebe 403 e nenhum efeito no banco em `adicionar-inscricao`, `adicionar-inscricao-terceiro`, `POST` e `DELETE /cupom`, `DELETE /inscricoes/:id` (inclusive da própria inscrição), `opcoes-parcelamento`, `checkout` e `POST /cortesia`; e continua recebendo 200 com só a própria inscrição em `GET /:pedidoId`. A rota de transferência da própria inscrição continua funcionando (teste existente de transferência).
9. **Mutações de usuário sem relação** (cupom POST e DELETE, remover inscrição, opções de parcelamento, checkout, rotas de cortesia): 403, sem efeito no banco.
10. **Pagamentos:** pagamento de pedido de X: X recebe 200 em `GET /pagamentos/:id` e `/status`; o titular recebe 200 em `/status` (sem `action`) e 403 em `GET /pagamentos/:id`; usuário sem relação recebe 403 `WRONG_USER`; anônimo recebe 401 e nenhum `confirmarPagamentoAprovado` é disparado.
11. **`retomar`:** devolve o pedido vazio (`RASCUNHO`, sem inscrição) do comprador; devolve o pedido em que o usuário é titular por `usuarioId`; não devolve pedido achado só por CPF ou por `usuarioPreVinculadoId`; nunca emite `Set-Cookie` de pedido.
12. **Cookie legado:** qualquer rota de pedido chamada com `cp_pedido_abc=<id>` responde com `Set-Cookie` que expira `cp_pedido_abc` em `Path=/`.
13. **Rotas guest:** `POST /api/inscricoes/guest` e `/guest/retry-pix` respondem 404.
14. **Pagamento em andamento:** com `PaymentAttempt` `PROCESSANDO`, `POST /cupom` do comprador recebe 409 `PAYMENT_IN_PROGRESS` e `checkout` não é bloqueado por essa regra (comportamento atual).
15. **Admin altera com auditoria (DN6):** no pedido de X, o admin remove uma inscrição, aplica e remove um cupom. Cada chamada tem efeito e gera exatamente um `LogAuditoria` com `usuarioId` do admin, `entidade: "Pedido"`, `entidadeId` do pedido, `tipo` (`DELETAR` ou `EDITAR`), `dadosAntes` e `dadosDepois` preenchidos e sem CPF, e-mail ou nome, `ipAddress` e `userAgent`.
16. **Falha do registro desfaz a alteração (DN6):** com `registrarAlteracaoAdminPedido` forçado a lançar erro (mock no teste de rota), a remoção de inscrição pelo admin responde 500, a inscrição, a vaga e o estoque continuam como antes e não há `LogAuditoria` novo. O mesmo para `POST /cupom`.
17. **Admin fora das ações exclusivas (DN6):** no pedido de X, o admin recebe 403 sem efeito em `checkout`, `opcoes-parcelamento`, rotas de cortesia, `adicionar-inscricao` e `adicionar-inscricao-terceiro`.
18. **Sem auditoria para o comprador:** as mesmas alterações feitas pelo comprador (inclusive um admin no próprio pedido) não geram `LogAuditoria` de pedido.
19. **Cortesia em pedido sem comprador:** `POST /:pedidoId/cortesia` e `finalizar-cortesia` num pedido legado sem comprador recebem 403, e `compradorId` continua nulo.
20. **3DS só do pagador (D9):** tentativa `AGUARDANDO_3DS` do pedido de X: titular e admin recebem 403 em `3ds-complete` e a tentativa continua `AGUARDANDO_3DS`, sem `threeDsCompletedAt`; X recebe 202. Em pagamento de inscrição avulsa, admin recebe 403 e o dono 202. `/status` traz `action` só para X.
21. **Titular não vê dados do comprador no pedido (DN5):** `GET /pedidos/:id` do titular não traz `aceiteLegalIp`, `metaClientIpAddress`, `metaFbp`, valores nem pagamentos; o do comprador traz.
22. **Pagamento avulso de inscrição de pedido (D10):** inscrição `RESERVADA` do pedido de X com `usuarioId` preenchido, o único caso em que a checagem de dono passa. X e o titular recebem 409 `INSCRICAO_PAGA_PELO_PEDIDO` em `/pix` e `/cartao`, nenhum `Pagamento` é criado para a inscrição e o status não muda. O usuário sem relação continua recebendo 403 sem `code`.
23. **Avulsa inalterada (D10):** o dono de inscrição sem pedido passa pela regra nova nas duas rotas e chega à validação seguinte (no teste, reserva expirada: 400).
24. **Quem paga (D11):** com as inscrições no formato real (`usuarioId` nulo, atleta pré-vinculado), `/minhas` e `GET /inscricoes/:id` devolvem `pedidoDeOutroComprador: false` ao comprador e `true` ao titular, e `pedidoId` nos dois casos. O admin, no detalhe da inscrição do titular, recebe `true`.
25. **Pagamento do pedido só ao comprador (D12):** com PIX pendente no pedido, o comprador recebe o pagamento do pedido em `/minhas` e no detalhe. O titular recebe `pagamento: null` nos dois, e a resposta não contém o código PIX nem o ID do pagamento. O admin recebe o pagamento no detalhe.

**6.3 Regressão e varreduras**
- Checkout logado completo pela API: `iniciar`, `adicionar-inscricao`, `checkout` PIX no gateway `mock` e `GET /pagamentos/:id/status` até aprovado, só com a sessão.
- Suítes existentes: `npm test` e `npm run test:integration` sem regressão, incluindo `src/modules/inscricoes/__tests__/inscricoes-transferir.routes.test.ts`.
- Varreduras (fitness functions, no Plan como comandos):
  - `optionalAuthMiddleware` não aparece em `BackEnd/src/modules/pedidos/pedidos.routes.ts` nem nas quatro rotas de pagamento da tabela 4.4;
  - `cp_pedido_` só em `pedido-acesso.ts` e testes; nenhuma ocorrência em `frontEnd/src`;
  - `validarCookiePedido`, `nomeCookiePedido` e `autorizarAcessoPedidoInterno` sem ocorrência;
  - `compradorId` só aparece como gravação em `pedido.create` (`/iniciar` e cortesia), nunca em `pedido.update` ou `updateMany` dentro de `BackEnd/src/modules` e `BackEnd/src/services`;
  - `inscricoes-guest` sem ocorrência em `BackEnd/src`.
- Frontend: `npm run lint` e `npm run build` em `frontEnd/` (não há suíte de testes no frontend). Teste manual no navegador, com DevTools aberto:
  1. anônimo abre `/eventos/[slug]/inscricao`: vê o `AuthGate` como hoje e a aba Network não mostra chamada a `/api/pedidos`;
  2. login por e-mail, cadastro novo e Google: voltam ao primeiro passo, como hoje;
  3. escolher kit (cria o pedido), dar refresh: o pedido vazio volta com o `Timer`;
  4. com inscrição no carrinho, refresh: volta ao resumo;
  5. anônimo abre um link `?pedidoId=` de pagamento pendente, faz login (e-mail e Google): o pedido abre na fase de pagamento;
  6. logado com outra conta, abre o mesmo link: o carrinho recomeça, sem dados do pedido alheio;
  7. PIX mock até confirmado; cartão com 3DS mock;
  8. em Application > Cookies, nenhum `cp_pedido_` é criado;
  9. o titular (conta B, inscrita como terceiro pela conta A, pedido pendente) vê a inscrição na lista com o status, mas nenhum link, banner, aviso ou modal de pagamento na lista, no Dashboard ou no detalhe. A descrição "Realize o pagamento..." não aparece. A aba Network não mostra `POST /api/pagamentos/pix` nem `/cartao`, e a resposta de `GET /api/inscricoes/<id>` traz `pagamento: null`, sem `pixCopiaECola`;
  10. o comprador A: "Pague sua inscrição" na lista, no banner e no detalhe abre o pedido na fase de pagamento. "Realizar Pagamento" não aparece em inscrição de pedido. Em 375 px, sem rolagem horizontal.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Alguma rota continuar aceitando anônimo ou cookie | Lista completa na 4.4; varreduras de 6.3; teste 6.2.1 em todas as rotas |
| Alguém virar comprador de pedido alheio | Remoção das gravações 1443 e 1907; regra `INCLUSAO_INSCRICAO`; testes 3 a 5; varredura de `compradorId` |
| Pedido criado sem comprador por um caminho futuro | `authMiddleware` em `/iniciar`; guarda no frontend (4.9 item 6); teste 6.2.2; varredura. Sem constraint por D4 |
| UX mudar (flash de tela, login em outro momento) | Carga do pedido dentro do `LoadingScreen` existente; `AuthGate` intocado; roteiro manual de 6.3 |
| Perda do pedido vazio no refresh | `retomar` passa a incluir o pedido vazio do comprador (4.5); teste 6.2.11 e manual 3 |
| Consumidor externo das rotas guest | Contagem nos logs antes do deploy (4.8) |
| Alteração administrativa sem rastro | `exigeAuditoriaAdmin` decidido na regra única; registro na mesma transação; testes 15 a 18 |
| Regressão na visibilidade de transferências | Regra movida sem mudança; matriz 1, 2 e 4; teste de rota de transferência |
| Redirecionamento ao `/login` no meio do fluxo | Só com sessão realmente expirada; o `redirect` preserva a query; comportamento atual das rotas autenticadas |
| Core value (checkout sem conta) | Risco aceito pelo usuário (DN1); pela UI o login já é exigido |
| Deploy fora de ordem | Os dois lados são compatíveis com a versão anterior do outro (5.3) |
| Cobrança em dobro por pagamento avulso de inscrição de pedido | D10 nas duas rotas, sobre valor imutável; testes 22 e 23; consulta de dados existentes (9) |
| Comprador perder o link de pagar | Campo calculado pela sessão, não por `compradoPorTerceiro`; ausência do campo mantém o link; testes 24 e 25; manual 10 |
| Titular ver o PIX ou o valor do pedido do comprador | D12; teste 25; manual 9 |
| Formato antigo de `/minhas` no cache | Chave `v5` |

## 8. Critérios de aceite

1. Todas as rotas de pedido e de pagamento da tabela 4.4 usam `authMiddleware`. Anônimo recebe 401 sem dados e sem efeito no banco (teste 6.2.1).
2. As rotas de pedido usam `autorizarPedido`, e `nivelDeAcessoAoPagamento` (em `pagamentos.routes.ts`) delega a `acessoAoPedidoDoPagamento` para pagamentos de pedido. A regra existe só em `pedido-acesso.ts`.
3. `validarCookiePedido`, `nomeCookiePedido`, `autorizarAcessoPedidoInterno`, o ramo de cookie de `podeAcessarPagamento` e a cópia da regra em `GET /pagamentos/:id` foram removidos.
4. `compradorId` só é gravado na criação do pedido, a partir da sessão. Os ataques A2, A3 e A4 falham sem efeito no banco (testes 3 a 5).
5. O comprador inclui inscrições sem depender de cookie (teste 6). Só o comprador altera o pedido; o titular não comprador só lê a própria inscrição (DN5, teste 8).
6. As 25 linhas da matriz 4.3 têm teste unitário passando.
7. Toda alteração de pedido feita por admin que não é o comprador grava `LogAuditoria` na mesma transação; falha no registro desfaz a alteração; o admin não executa checkout, parcelamento, cortesia nem inclusão em pedido alheio (testes 15 a 18). Nenhuma tabela ou serviço de auditoria novo.
8. `POST /retomar` não emite cookie, devolve o pedido vazio do comprador e não devolve pedido achado só por CPF ou pré-vínculo (teste 11).
9. O servidor expira `cp_pedido_*` recebidos (teste 12), e nenhum código decide acesso por esse cookie.
10. As rotas guest respondem 404 e o módulo foi removido (teste 13).
11. O frontend não lê nem escreve cookie de pedido; com usuário, carrega o pedido da URL na tela de carregamento existente; sem usuário, não chama rotas de pedido e mostra o `AuthGate` no mesmo lugar e com as mesmas opções (roteiro manual 6.3).
12. O login pelo Google a partir do `AuthGate` preserva `?pedidoId=` (roteiro manual 5).
13. Nenhuma migration.
14. `npm test`, `npm run test:integration`, `npm run lint` e `npm run build` do frontend passam sem regressão.
15. Só o pagador conclui o 3DS e recebe o desafio 3DS; `GET /api/pagamentos/:id` é só do pagador e do admin; o titular recebe do pedido só os campos da lista de permissão (testes 10, 20 e 21).
16. `/pix` e `/cartao` recusam inscrição com pedido (409 `INSCRICAO_PAGA_PELO_PEDIDO`, sem efeito) e continuam aceitando a avulsa do dono (testes 22 e 23).
17. Só o comprador vê o link de pagar de inscrição de pedido (lista, Dashboard e detalhe). Quem não é o comprador não vê nada de pagamento (nem link, nem aviso, nem instrução de pagar, nem modal), e a inscrição continua listada. O detalhe não oferece PIX nem cartão avulsos para inscrição de pedido (teste 24; manual 9 e 10).
18. `GET /inscricoes/:id` e `/minhas` não entregam o pagamento do pedido a quem não é o comprador; o admin continua lendo no detalhe (teste 25).

## 9. Dependências, verificações, ambiguidades e fora do escopo

**Dependências**
- Nenhuma de ordem com a Spec de RLS (não há tabela nem coluna nova).
- Ordem de deploy: frontend, depois backend (5.3).

**Verificações pendentes** (do usuário ou da sessão principal, somente leitura)
- Contagem de pedidos abertos sem comprador antes do deploy (5.2).
- Chamadas a `/api/inscricoes/guest` nos logs, se houver retenção (4.8).
- Pagamentos avulsos em inscrição de pedido (somente leitura, Task 5.2 item 3b). Esperado: nenhuma linha.

**Ambiguidades encontradas no código** (decididas de forma conservadora; a dos direitos do titular foi decidida pelo usuário em DN5)
- **Titular só por `usuarioId`.** Inscrição de terceiro sem conta tem `usuarioId` nulo e `usuarioPreVinculadoId` preenchido. O `GET` já não dava acesso a esse pré-vinculado; `retomar` dava, via cookie. Decisão: o pré-vinculado não acessa o pedido do comprador (vê a inscrição na própria área depois de ativar a conta).
- **`adicionar-inscricao` assume "para mim" quando há login:** usa `dataNascimento` e `sexo` do perfil do usuário logado (1102-1103), mesmo que o corpo traga outra pessoa. Com DN1, essa rota sempre tem usuário. A UI manda terceiros para `adicionar-inscricao-terceiro` (`page.tsx:913`), mas a API aceita terceiro com dados completos em `adicionar-inscricao`. Não muda nesta Spec (não é falha de autorização); recomendação separada.
- **`POST /api/cupons/validar`** aceita anônimo. Não cria nem altera pedido, e a busca em `frontEnd/src` não achou chamador. Decisão: fora do escopo de DN1; recomendação separada (exigir login ou rate limit).
- **`back_urls` `/pagamento/*`** apontam para páginas que não existem no frontend (fluxo legado de preferência). Sem impacto aqui; recomendação separada.

**Fora do escopo / recomendações separadas**
- `POST /api/inscricoes/admin-create` cria inscrição sem registro em `LogAuditoria`; avaliar a regra de DN6 para os fluxos admin fora de pedido.
- Separar "para mim" e "para terceiro" na API (`adicionar-inscricao` aceitar só os dados do próprio usuário).
- Remover o ramo anônimo inalcançável de `BeneficiarioStep.tsx:189-226`.
- `POST /api/cupons/validar`: login ou rate limit.
- Rate limit em `GET /api/pedidos/:pedidoId` e nas rotas de status de pagamento.
- Constraint de banco para `comprador_id` em pedidos novos, quando os legados sem comprador tiverem sido tratados e a política de exclusão de usuário (`SetNull`) for revista.
- `compradoPorTerceiro` é `true` para o comprador em inscrição pendente. Hoje só é lido em `CONFIRMADA`. Corrigir antes de um novo consumidor.
- O checkout do pedido invalida o cache por `usuarioId`, que é nulo nas inscrições pendentes (`pedidos.routes.ts:2418-2421`). O titular pode ver estado antigo por até 10 min. Incluir `usuarioPreVinculadoId`.
- Se a consulta 3b (Task 5.2) encontrar linhas, avaliar defesa em `confirmarPagamentoAprovado` (ramo de inscrição) e tratar os casos.
- Remover o comentário de "risco aceito" em 838-842 junto com o código do cookie (é parte do diff, não item extra).

## 10. ADR sugerido

**ADR: posse de pedido somente pela sessão autenticada.**
- **Contexto:** a posse de carrinho era provada por um cookie com o ID do pedido, falsificável (A1 a A7). O usuário decidiu em 15/11/2026 que inscrever-se exige login (DN1).
- **Decisão:** todas as rotas de pedido e de pagamento do atleta exigem `authMiddleware`; a autorização é uma regra única em `pedido-acesso.ts`; `compradorId` só nasce da sessão na criação do pedido; o cookie e as rotas guest são removidos.
- **Alternativas:** capacidade de visitante com token opaco e hash no pedido (versão de 14/11), descartada por não ter caso de uso com DN1 e por acrescentar uma segunda credencial; manter o cookie com ID, descartada por ser a causa das falhas.
- **Consequências:** não existe checkout sem conta (risco aceito no core value); menos código e nenhuma migration; um "checkout sem conta" futuro exigirá desenho novo, com credencial própria e vinculação atômica.

## Suposições

- O worker de expiração continua expirando `RASCUNHO` e `AGUARDANDO_PAGAMENTO` vencidos, com ou sem comprador.
- Nenhum cliente fora do frontend (app, parceiro) usa as rotas de pedido sem login ou as rotas guest; a contagem de logs (4.8) confirma.
- `auth.loading` do `AuthContext` só termina depois da tentativa de `/auth/me` com refresh, como a página já pressupõe em 1378.

## Perguntas em aberto

Nenhuma.
