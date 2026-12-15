# Conta Passos - Login Google - Spec

Data: 12/11/2026. Status: aguardando aprovação. Projeto: ContaPassos (`C:\Users\pedro\Documents\GitHub\ContaPassos`).
Base: [[Conta Passos]], ADR-014 (`docs/architecture/adr-014-google-identidade-pendente.md`) e desenho de identidade de 28/10 (`docs/architecture/2026-10-28-identidade-oauth-recuperacao-design.md`).

## 1. Objetivo e problema

Fazer o "Continuar com Google" funcionar de ponta a ponta para quem já tem conta e para quem ainda não tem, com diagnóstico preciso das falhas e, no desktop, sem sair da página (popup).

### Evidências de produção (05/11 a 12/11/2026)

- Funil: GOOGLE_STARTED 2732, GOOGLE_PENDING 864, GOOGLE_LOGIN_OK 504, GOOGLE_ACCOUNT_CREATED 352, GOOGLE_LINKED 57, GOOGLE_PROFILE_COMPLETED 15. Das 864 identidades pendentes, 424 terminaram e **cerca de 51% foram abandonadas ou falharam**.
- Callback rejeitado: 372 `google_falhou` (balde genérico), 100 `state_invalido`, 5 `google_cancelado`. São cerca de 26% dos callbacks.
- Transações em modo login: 45% chegam ao callback (195 de 436). Em modo cadastro, 95% (117 de 123). A hipótese é que navegadores in-app (o Google bloqueia WebView) e robôs explicam a diferença.
- Erros: `/identity/link` 401 = 200 e 409 = 158; `/account-proof/verify` 401 = 278; `/account-proof/status` 401 = 837 (ruído); `/identity/complete` 400 = 35, 409 = 31, 401 = 26; `/identity/pending` 401 = 53; `/api/auth/google` 400 PROOF_REQUIRED = 33.
- Caso Lucélia (Workspace, Google autoritativo): sem conta, ela escolheu "Já tenho cadastro ou inscrição" (botão primário), apertou "Vincular e entrar" sem prova e recebeu 401 sem saída. Caso Cassandra: 409 PROOF_REQUIRED (conta com e-mail não verificado e sem caminho de prova), depois FLOW_EXPIRED.
- Contas legadas sem senha e sem Google: 1.651, criadas em jun (208), jul (943) e ago (491), nenhuma desde setembro, quase todas com e-mail não verificado. A criação de conta no meio da inscrição foi desativada.

### Causas confirmadas no código

1. A política exige "e-mail confiável" para vincular por e-mail (identity-policy.service.ts:45-48), e o código de prova só vai para e-mail confiável (account-proof.service.ts:23). Para contas legadas sem senha, nenhum caminho de prova é possível. Isso é incoerente com o reset de senha, que já dá acesso total pela mesma caixa não verificada (password-reset.service.ts:59-110), e com o magic link, que marca o e-mail como verificado (magic-link.service.ts:94).
2. Tela CHOICE com hierarquia invertida e "Vincular e entrar" visível antes da prova (frontEnd/src/app/auth/continuar-google/page.tsx:62-73; identity-policy.service.ts:145).
3. Cookie de vínculo ausente vira `FLOW_EXPIRED` e depois `google_falhou` (auth-flow.utils.ts:15, :21; oauth-flow.service.ts:36; google.routes.ts:95).
4. Cookie de vínculo não renovado: o `maxAge` de 3600 s conta desde a criação (auth-flow.utils.ts:13-17). O pending dura 15 min para um formulário longo (oauth-flow.service.ts:61).
5. O mesmo estado `consent` serve para vincular e para aceitar os Termos (page.tsx:21, :71, :90).
6. O início de reauth com erro devolve JSON a uma navegação de página inteira (google.routes.ts:29-31; AccountProofForm.tsx:45).
7. `FLOW_EXPIRED` responde 400 com mensagem genérica em parte dos caminhos (account-security.service.ts:6; identity-policy.service.ts:36, :42, :63, :71).
8. O erro do callback sempre vai para `/login` e perde o `redirect` (google.routes.ts:97).
9. `www.contapassos.com.br` responde 200 sem redirecionar para o apex. Os cookies de fluxo são host-only (`__Host-`, auth-flow.utils.ts:7-8), então um início em www falha no callback do apex.

## 2. Escopo

**Entrega 1: correções do fluxo atual e telemetria.**
- Política de vínculo emendada.
- Botão Google unificado (sem CHOICE).
- Prova viável para contas legadas.
- TTLs.
- Motivos de erro específicos.
- Orientação para navegadores in-app.
- Dica no erro de senha.
- Aviso de segurança no vínculo.
- Telemetria.
- Pré-requisitos operacionais.

**Entrega 2: popup no desktop.** Login, cadastro e checkout (AuthGate), via BroadcastChannel e o nosso callback. Mobile e in-app continuam com redirect.

**Fora do escopo:**
- Tela "Métodos de acesso", vínculo de Google estando logado (`mode=link`), desvincular Google e troca de senha logado (Entrega 3 descartada).
- Google Identity Services (One Tap, FedCM).
- Tabela de identidades por provedor.
- Unificação de contas duplicadas já existentes.
- `/auth/verificar-cpf` (enumeração; ver auditoria LGPD).
- `/auth/magic-link/consume` 401.
- Checagem do `PROXY_CLIENT_IP_SECRET` no Railway (item operacional separado).
- robots.txt.

## 3. Decisões

| # | Decisão | Motivo |
|---|---|---|
| D1 | Manter `Usuario.googleId @unique` e os metadados atuais, sem tabela de identidades | Só existe um provedor (ADR-014, "Quando rever") |
| D2 | Popup pelo nosso fluxo servidor (state, PKCE, nonce e cookie de vínculo inalterados), com aviso à aba-mãe por BroadcastChannel | Não muda o modelo de ameaças nem a CSP. Não depende de `window.opener`, que COOP pode cortar |
| D3 | Um único comportamento para o botão Google em login e cadastro. O parâmetro `mode` (`login`/`cadastro`) continua aceito e só serve para telemetria e para a página de erro | Padrão de mercado. Elimina a tela CHOICE |
| D4 | A conta só nasce em `POST /identity/complete`, com perfil completo e aceite dos Termos. O envio desse formulário é a intenção explícita de cadastro | Mantém "login desconhecido não cria conta sozinho" |
| D5 | Emenda ao ADR-014 (texto abaixo) | Decisão do Pedro em 12/11 |
| D6 | Pending com 45 min. Cookie de vínculo deslizante de 2 h, regravado a cada uso | Formulário longo e retentativas |
| D7 | Navegador in-app: o botão continua visível e o toque abre uma orientação para abrir no navegador | Decisão do Pedro |

### Emenda 1 ao ADR-014 (12/11/2026). Texto para anexar ao ADR

> **Emenda 1 (12/11/2026): vínculo por e-mail e botão Google unificado**
>
> **Contexto.** Em produção, 51% das identidades Google pendentes não foram concluídas (05 a 12/11). A causa principal são contas sem senha e com e-mail não verificado. Hoje são 1.651, criadas entre junho e agosto de 2026 pelo checkout legado, que não tem mais esse comportamento. Para elas não existia caminho de vínculo nem de prova. A plataforma, porém, já concede controle total dessas contas a quem lê a caixa de e-mail: o reset de senha e o link de definição de senha são enviados ao endereço não verificado. Exigir "e-mail previamente verificado" para o vínculo Google não acrescentava segurança e bloqueava o titular.
>
> **Item 5 (alterado).** O vínculo por prova de controle continua exigindo ação explícita ("Vincular Google e entrar"). O vínculo permitido pelo item 6 sem desafio adicional é feito automaticamente no callback, e a conta recebe um aviso de segurança por e-mail. Vincular por CPF conhecido continua proibido.
>
> **Item 6 (substituído).** O vínculo por mesmo e-mail dispensa desafio adicional somente quando todas as condições abaixo valem:
> (a) o Google tem autoridade atual sobre o endereço (Gmail, ou `hd` de Workspace no token validado, com `email_verified`);
> (b) o e-mail normalizado é igual ao contato local;
> (c) a conta está ativa, é ATLETA e não tem AdminAccess ativo;
> (d) a conta não tem outro `googleId`;
> (e) o e-mail local é confiável **ou** a conta não tem senha.
>
> Ao vincular: marcar o e-mail como verificado (origem `GOOGLE_AUTORITATIVO`), incrementar `authVersion`, revogar sessões e capacidades (`invalidateAccountAccess`) e enviar `ACCOUNT_SECURITY_NOTICE`.
>
> Conta **com senha e e-mail não confiável** continua exigindo prova. Essa é a mitigação de *pre-account hijacking*: quem plantou uma senha num e-mail alheio não ganha um vínculo silencioso.
>
> Para a finalidade `GOOGLE_LINK`, o código de prova pode ser enviado ao e-mail da conta mesmo sem verificação, a mesma garantia do reset de senha. A finalidade `EMAIL_CHANGE` não muda.
>
> O consumo de um token de reset de senha marca o e-mail como verificado (origem `PASSWORD_RESET`). O consumo de uma prova por código enviado a e-mail não verificado marca o e-mail como verificado (origem `PROVA_CODIGO_EMAIL`).
>
> **Item 1 (complemento).** O botão Google tem comportamento único em login e cadastro. Sem conta correspondente (nem por `sub`, nem por e-mail), a pessoa vai direto ao passo de perfil. A conta só é criada quando ela envia perfil completo e aceite dos Termos, e esse envio é a ação explícita de cadastro.
>
> **Consequências.** Quem controla a caixa de e-mail de uma conta sem senha passa a entrar pelo Google do mesmo endereço, o que a plataforma já permitia pelo reset. Vincular revoga as sessões de outros aparelhos dessa conta uma única vez. As novas origens de verificação passam a contar como e-mail confiável também para EMAIL_CHANGE. As regras de EMAIL_CHANGE não mudam, mas o número de contas elegíveis cresce, porque essas origens são evidência real de controle da caixa.
>
> **Validação adicional.** Conta sem senha e com e-mail não verificado vincula e mantém o `Usuario.id`. Conta com senha e e-mail não verificado exige prova. Google não autoritativo exige prova. Conta com outro Google não é alterada.

## 4. Requisitos funcionais

### Entrega 1

**RF-1.1 Pré-requisitos operacionais (gate de deploy).**
- (a) Na Vercel, redirect permanente (308) de `www.contapassos.com.br` para `contapassos.com.br`, preservando caminho e query.
- (b) Conferir que `NEXT_PUBLIC_AUTH_API_URL=https://contapassos.com.br/api` em produção. Precisa ter a mesma origem de `GOOGLE_CALLBACK_URL` (frontEnd/src/lib/api.ts:10-12).
- (c) `GOOGLE_CALLBACK_URL` e `FRONTEND_URL` inalterados, no apex.
- Verificação: `curl -I https://www.contapassos.com.br/login` devolve 308 para o apex, e o bundle de produção usa o apex nos links do Google.

**RF-1.2 Cookie de vínculo deslizante.**
- `browserSecret(request, reply)` regrava o cookie `cp_identity_browser` com `maxAge` de 7200 s sempre que receber `reply`, inclusive quando o cookie já existe (auth-flow.utils.ts:11-19).
- Chamadas com `reply`: `startOAuth`, `makeGooglePending` (passar a receber `request`) e `/account-proof/request` (identity.routes.ts:92, que já chama).

**RF-1.3 TTL do pending.**
- `pendingExpiresAt` passa a ser agora + 45 min (oauth-flow.service.ts:61).
- O cookie `cp_google_pending` passa a ter `maxAge` de 2700 s (hoje usa o padrão de 900 s em `setFlowCookie`, auth-flow.utils.ts:8, :22). Ajustar `setFlowCookie` para aceitar `maxAge`.
- A transação OAuth (state) continua com 10 min.

**RF-1.4 Decisão no callback (botão unificado).** Depois de validar o Google, sem mudar o caminho `reauth`:

| Situação | Ação |
|---|---|
| `sub` conhecido, conta inativa | erro `conta_bloqueada` (como hoje) |
| `sub` conhecido, perfil completo (não ATLETA ou com CPF) | login (como hoje, google.routes.ts:70-87) |
| `sub` conhecido, ATLETA sem CPF | pending `PROFILE` (completar), como hoje |
| `sub` desconhecido, conta pelo e-mail aprovada pela política (item 6) **e** com CPF | **vínculo automático e login**, em transação única (RF-1.5) |
| `sub` desconhecido, conta pelo e-mail aprovada pela política, ATLETA **sem** CPF | pending `PROFILE` (completar), pré-preenchido com os dados da conta. O vínculo acontece no `complete` |
| `sub` desconhecido, conta pelo e-mail com outro `googleId` ou inativa | pending `BLOCKED` |
| `sub` desconhecido, conta pelo e-mail sem aprovação da política | pending `LINK` (prova obrigatória) |
| Nenhuma conta por `sub` nem por e-mail (qualquer `mode`) | pending `PROFILE` (novo cadastro) |

A flag `AUTH_GOOGLE_PENDING_V2=false` mantém o comportamento atual (google.routes.ts:88).

**RF-1.5 Vínculo automático.**
- Extrair o núcleo de `linkPendingGoogle` (identity-policy.service.ts:140-158) para uma função usada por três caminhos: callback, `/identity/link` e `completeGoogleProfile`.
- O núcleo, numa transação `identityTransaction`, faz:
  - lock da conta;
  - releitura da conta e nova aplicação de `mayLinkByEmail`;
  - grava `googleId`, `googleVinculadoEm`, metadados e e-mail verificado (`GOOGLE_AUTORITATIVO`) quando o e-mail é igual;
  - `invalidateAccountAccess(tx, id, 'GOOGLE_LINKED')`;
  - `oAuthTransacao.usedAt`;
  - `auditIdentity('GOOGLE_LINKED', { flowId, method })`, com `method` em `EMAIL_AUTORITATIVO` | `PROVA`;
  - aviso de segurança (RF-1.9).
- Depois do commit: `emitirSessao` com o usuário atualizado e redirect igual ao do login (com `/completar-cpf` se faltar telefone).
- Se a releitura falhar na política (corrida), devolver pending `LINK` em vez de erro.
- `mayLinkByEmail` passa a receber `{ emailAuthoritative, googleEmail }` em vez de `OAuthTransacao` e a aplicar o item 6 emendado:
  `... && (trustedEmail(user) || !user.senha) && !user.googleId`
  (hoje: identity-policy.service.ts:45-48). Controlado pela flag `AUTH_GOOGLE_EMAIL_LINK_V2` (default `true`). Com `false`, volta a exigir `trustedEmail`.

**RF-1.6 `/identity/complete` sem intenção prévia.**
- Remover a exigência `mode === 'cadastro'` (identity-policy.service.ts:101). Ao criar o usuário, gravar `mode='cadastro'` na transação junto com `usedAt`.
- As demais validações continuam: e-mail confirmado quando não autoritativo (:102), CPF ocupado leva a `409 PROOF_REQUIRED` (:112), CPF banido, Termos.
- `/identity/intent` continua aceito por compatibilidade, sem uso no front. Remover numa versão posterior.

**RF-1.7 Tela `/auth/continuar-google`, nova máquina de estados** (frontEnd/src/app/auth/continuar-google/page.tsx).
- `step` vem do servidor: `PROFILE` | `LINK` | `BLOCKED`. CHOICE deixa de existir.
- Estado local, como união discriminada: `view: 'carregando' | 'perfil' | 'prova' | 'prova_ok' | 'bloqueado' | 'expirado'`, mais `termsAccepted: boolean`. O estado `consent` compartilhado é removido.
- `PROFILE`: formulário de perfil. Texto conforme `profileKind` (`NOVO`/`COMPLETAR`). Link secundário "Já me inscrevi com outro e-mail", que abre a prova (`prova`) com o identificador vazio.
- `409 PROOF_REQUIRED` no `complete`: vai para `prova`, com o CPF digitado como identificador e o texto da seção 7.
- `LINK`: abre direto em `prova`, com o e-mail do Google como identificador.
- `prova_ok` (prova verificada ou `proofVerified=true` vindo do servidor): mostra só o botão "Vincular Google e entrar", que faz `POST /identity/link { consent: true }`. **Não existe botão de vínculo antes da prova.**
- `BLOCKED`: texto da seção 7 e o link "Escolher outra conta Google".
- `401 FLOW_EXPIRED` em qualquer chamada: `expirado`, com o botão "Continuar com Google".
- Deixa de chamar `/account-proof/status`. O estado da prova vem de `/identity/pending` (RF-1.10).

**RF-1.8 Prova de conta para GOOGLE_LINK** (account-proof.service.ts:15-44, :54-84).
- `requestAccountProof`: para `purpose='GOOGLE_LINK'`, `maySend = user ativo && limite de 5 por hora`, sem exigir `trustedEmail`. Para `EMAIL_CHANGE`, mantém `trustedEmail`.
- A resposta 202 de `/account-proof/request` para GOOGLE_LINK inclui `destinoMascarado` (usar o `mascararEmail` existente em auth.routes.ts) quando o código foi enviado, e `null` nos outros casos.
- `verifyAccountProof`: o método passa a ser `ESTABLISHED_EMAIL` quando o e-mail é confiável e `ACCOUNT_EMAIL` quando não é.
- Ao consumir uma prova `ACCOUNT_EMAIL` num vínculo, marcar o e-mail como verificado com origem `PROVA_CODIGO_EMAIL`.
- `trustedEmail` (account-proof.service.ts:11-13) passa a aceitar também `PASSWORD_RESET` e `PROVA_CODIGO_EMAIL`.
- No `AccountProofForm`, o link de reauth (AccountProofForm.tsx:45) continua, mas o erro de início passa a ser tratado pelo RF-1.11.

**RF-1.9 Aviso de segurança no vínculo** (obrigatório no vínculo automático, barato nos demais).
- Em todo `GOOGLE_LINKED` (callback, `/identity/link`, `complete` com conta existente sem Google), gravar `identityEmail` do tipo `ACCOUNT_SECURITY_NOTICE` para o e-mail da conta, na mesma transação.
- Usar `dedupeKey: GOOGLE_LINKED:{usuarioId}:{flowId}` e `expiresAt` de agora + 24 h, no mesmo padrão de email-change.service.ts:62-66.
- O worker já entrega esse tipo (email.worker.ts:201).

**RF-1.10 `GET /identity/pending`.**
- Novo contrato (seção 5).
- Calcula `step` conforme o RF-1.4, `profileKind`, `blockedReason` e `proofVerified`. Este último lê o cookie `account_proof` de forma opcional, sem 401 quando ele não existe, e só é verdadeiro para prova GOOGLE_LINK verificada, não usada e com `destination` igual ao `googleSub`.
- `profile` é pré-preenchido quando a conta-alvo é a do `sub` (como hoje, identity-policy.service.ts:86) ou a conta pelo e-mail aprovada pela política.

**RF-1.11 Rota de início nunca responde JSON.** Todo erro em `GET /auth/google` (modo inválido, reauth indisponível, configuração ou banco) vira 302:
- reauth: `/auth/continuar-google?erro=reauth_indisponivel`;
- popup (Entrega 2): página de retorno com `result=error`;
- demais: `/login?erro=google_indisponivel`.

Hoje esses erros saem como JSON (google.routes.ts:16, :29-31).

**RF-1.12 Motivos específicos no callback.** `claimOAuthCallback` (oauth-flow.service.ts:32-43) passa a lançar, nesta ordem:

| Condição | Motivo exibido (`erro`) | Código de telemetria |
|---|---|---|
| state ausente | `state_invalido` | `state_ausente` |
| state com formato inválido | `state_invalido` | `state_malformado` |
| state não encontrado | `state_invalido` | `state_desconhecido` |
| callback já usado | `tentativa_expirada` | `callback_repetido` |
| transação expirada | `tentativa_expirada` | `flow_expirado` |
| callback ou origem divergente da configuração | `state_invalido` | `config_divergente` |
| cookie de vínculo ausente | `navegador_trocado` | `cookie_ausente` |
| cookie de vínculo presente com outro hash | `navegador_trocado` | `binding_divergente` |

Os demais motivos:
- **troca e validação do token:** `invalid_grant` vira `tentativa_expirada`; `nonce_divergente`, `email_nao_verificado`, `token_sem_id` e `verificacao_falhou` viram `google_falhou`; falha de rede ou 5xx do Google vira `google_indisponivel`;
- **corrida de `authVersion`** (google.routes.ts:74): `conta_alterada`;
- **falha de banco ou de emissão de sessão:** `google_falhou`, com código `db_erro`/`sessao_falhou`.

A regra de segurança não muda: nenhuma troca de code acontece antes do consumo condicional.

**RF-1.13 Destino de erro preserva o contexto.** Com flow conhecido:
- `mode=cadastro`: `/cadastro?erro=X&redirect=<flow.redirect>`;
- caso contrário: `/login?erro=X&redirect=<flow.redirect>`.

Sem flow conhecido: `/login?erro=X` (google.routes.ts:97). O `redirect` já vem saneado por `safeAuthRedirect`.

**RF-1.14 `FLOW_EXPIRED` padronizado.** Status 401 e a mensagem "Sua tentativa expirou. Entre com o Google novamente." em `currentFlow`, `finishFlow` e `resolveTarget` (identity-policy.service.ts:36, :42, :63, :71).

**RF-1.15 Reset de senha marca o e-mail como verificado.** Em `resetPassword` (password-reset.service.ts:205), gravar junto com a senha: `emailVerificado: true`, `emailVerificadoEm: now`, `emailVerificacaoOrigem: 'PASSWORD_RESET'`. Isso cobre também `/definir-senha`, que usa o mesmo token e o mesmo serviço. Confirmar no Plan que a página `/definir-senha` chama `/auth/reset-password`.

**RF-1.16 Botão Google compartilhado e navegadores in-app.**
- Novo componente `GoogleSignInButton`, usado nos três pontos de entrada atuais (login/page.tsx:267-278, cadastro/page.tsx:409-420 e AuthGate.tsx:150-160). Ele substitui os três `<a>` duplicados com o SVG.
- Renderiza um `<a href>` real para a URL de início (o redirect continua sendo o comportamento padrão).
- No clique sem tecla modificadora:
  - se `isInAppBrowser(navigator.userAgent)`: `preventDefault` e abre `<dialog>` com a orientação (seção 7);
  - senão, se o popup estiver ativo (Entrega 2): fluxo de popup;
  - senão: navegação normal.
- No diálogo in-app:
  - Android: "Abrir no Chrome" com `intent://contapassos.com.br/login?redirect=<r>#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=<https://contapassos.com.br/login?redirect=r codificado>;end`. Abre a **nossa** página de login, nunca a URL do Google.
  - iOS: instrução e o botão "Copiar link" (`navigator.clipboard.writeText`).
  - Sempre: "Entrar com e-mail e senha" (fecha o diálogo e foca o formulário, ou leva a `/login`), "Receber link de acesso por e-mail" (`/entrar-com-link?redirect=`) e, como opção secundária, "Tentar com Google aqui mesmo" (segue para a URL de início).
- `isInAppBrowser` fica em `frontEnd/src/lib/in-app-browser.ts` e detecta: `Instagram`, `FBAN`, `FBAV`, `FB_IAB`, `FBIOS`, `Line/`, `musical_ly`, `BytedanceWebview`, `TikTok`, `WhatsApp`, e Android WebView (`; wv)`). A detecção de WhatsApp no iOS **não foi verificada**: ele pode usar uma visão do Safari que o Google aceita.

**RF-1.17 Dica no erro de senha.** Em toda falha 401 de login por senha (login/page.tsx:128-130 e AuthGate.tsx:298), exibir abaixo da mensagem neutra atual o texto da seção 7, igual para qualquer conta. O backend não muda (auth.routes.ts:517-535 continua neutro).

**RF-1.18 Telemetria.** Seção 9.

### Entrega 2

**RF-2.1 Ativação.**
- Flag de build `NEXT_PUBLIC_GOOGLE_POPUP` (`'true'` ativa). Default desligada.
- `shouldUsePopup()` exige a flag, `!isInAppBrowser`, `matchMedia('(hover: hover) and (pointer: fine)').matches` e `'BroadcastChannel' in window`.

**RF-2.2 Abertura do popup**, no handler de clique, de forma síncrona e sem `await` antes do `window.open`.
- Gerar `attempt` com `crypto.randomUUID()`.
- Chamar `window.open(urlInicio + '&ui=popup&attempt=' + attempt, 'cp_google_auth', 'popup=yes,width=500,height=640,left=<centro>,top=<centro>')`, sem `noopener`.
- Retorno `null`: `window.location.assign(urlInicio)` (redirect sem `ui`).
- Com teclas modificadoras (Ctrl, Cmd, Shift, botão do meio): navegação nativa.

**RF-2.3 Servidor no início.**
- `GET /auth/google` aceita `ui` (`redirect`|`popup`; qualquer outro valor vale `redirect`) e `attempt` (`^[A-Za-z0-9-]{16,64}$`). Com `ui=popup` e `attempt` inválido, usar `ui=redirect`.
- Gravar `uiMode` e `attemptId` na OAuthTransacao.
- Com `ui=popup`, gravar também o cookie-dica `cp_oauth_ui=popup` (mesmas opções de `flowCookieOptions`, `maxAge` de 600 s), sem poder de autorização. Ele é usado só quando o callback não identifica o flow.
- `mode=reauth` ignora `ui` (sempre redirect).

**RF-2.4 Destino final centralizado.**
- Uma função única no módulo de rotas Google calcula o destino a partir de `(frontendOrigin, flow | null, resultado)`, com `resultado` em `{ok, next}` | `{pending}` | `{error, reason}`, e limpa o cookie-dica.
- `uiMode=popup`, ou flow desconhecido com cookie-dica `popup`: `/auth/google/retorno?attempt=<id|vazio>&result=<ok|pending|error>&reason=<motivo>&next=<path>`.
- Caso contrário: os destinos atuais e os do RF-1.13.
- `next` é sempre `safeAuthRedirect` (ou `/dev/overview` ou `/completar-cpf?...`, como hoje em google.routes.ts:85-86).

**RF-2.5 Página `/auth/google/retorno`** (frontEnd, cliente, sem analytics, `Referrer-Policy: no-referrer`).
- Valida os parâmetros (`result` no enum, `next` começando com `/` e não com `//`).
- Publica a mensagem v1 no canal `cp-google-auth` e chama `window.close()`.
- Se `window.closed` continuar `false` logo depois:
  - quando abriu como popup, mostra o texto de fallback (seção 7) com o botão "Fechar janela";
  - sem `attempt` e sem sinal de popup, faz `location.replace` para o destino do redirect normal (`next`, `/auth/continuar-google` ou `/login?erro=`).
- Incluir `/auth/google/retorno` na lista `blocked` de `safeAuthRedirect` (auth-flow.utils.ts:56) e nas listas equivalentes do front (login/page.tsx:42, cadastro/page.tsx:60).

**RF-2.6 Aba-mãe**, com `GoogleSignInButton` dono do estado `status: 'idle' | 'aguardando' | 'erro'`, do `attempt` atual e da referência da janela.
- Enquanto aguarda:
  - assina `BroadcastChannel('cp-google-auth')`;
  - assina `focus`/`visibilitychange` (no máximo uma consulta a `/auth/me` por evento, sem polling);
  - ignora mensagens fora do esquema ou com `attempt` diferente;
  - faz cleanup ao sair de `aguardando` ou ao desmontar.
- `ok`: `apiFetch('/auth/me', { redirectOnAuthFailure: false })`.
  - Autenticado e `next` igual ao `redirect` pedido: chamar `onAuthenticated(usuario)` se a página forneceu (AuthGate.tsx:36, o mesmo caminho do login por senha, que preserva o carrinho). Senão, `router.replace(next)`.
  - `next` diferente (por exemplo `/completar-cpf`): `window.location.assign(next)`.
  - Não autenticado: estado `erro` com `google_falhou`.
- `pending`: `window.location.assign('/auth/continuar-google')` na aba-mãe. O cookie de pending é do mesmo host.
- `error`: estado `erro` com a mensagem do motivo e o botão para tentar de novo.
- Interface de espera (seção 7): "Reabrir janela" (`popup.focus()`, ou reabrir se fechado) e "Cancelar" (volta a `idle`, sem efeito no servidor).
- Clique repetido: reutiliza a janela de mesmo nome e vale só o `attempt` mais recente.
- Acessibilidade: status em `aria-live="polite"`, botões nativos, foco devolvido ao botão Google ao cancelar. Sem animação.

**RF-2.7 Código morto.** `frontEnd/src/lib/oauth-popup.ts` é substituído pela implementação nova (o arquivo atual não tem importadores e aponta para a rota inexistente `/auth/oauth-start`).

## 5. Contratos

### `GET /api/auth/google`

```
?mode=login|cadastro|reauth   (outros valores: 302 de erro, nunca JSON)
&redirect=<path interno>      (saneado por safeAuthRedirect)
&ui=redirect|popup            (novo; default redirect)
&attempt=<[A-Za-z0-9-]{16,64}> (novo; só com ui=popup)
→ 302 para Google com state, nonce, PKCE S256, prompt=select_account (inalterado)
→ erro: 302 conforme RF-1.11 / RF-2.4
```

### `GET /api/auth/google/callback`

- Sucesso de login ou vínculo automático: grava os cookies de sessão e faz 302 para `next`, ou para o retorno com `result=ok`.
- Pending: grava o cookie `cp_google_pending` (45 min) e faz 302 para `/auth/continuar-google`, ou para o retorno com `result=pending`.
- Erro: 302 conforme RF-1.12, RF-1.13 e RF-2.4.

Motivos de `erro`/`reason` aceitos pelo front:
- já existentes: `state_invalido`, `google_cancelado`, `conta_bloqueada`, `google_signup_unavailable`, `google_falhou`;
- **novos:** `navegador_trocado`, `tentativa_expirada`, `conta_alterada`, `google_indisponivel` e `reauth_indisponivel` (este só em continuar-google).

### Página `/auth/google/retorno`

`?attempt=<id>&result=ok|pending|error&reason=<motivo>&next=<path interno>`

### Mensagem BroadcastChannel v1 (canal `cp-google-auth`)

```ts
type GoogleAuthMessageV1 = {
  v: 1;
  type: 'google-auth-result';
  attempt: string | null;
  result: 'ok' | 'pending' | 'error';
  reason?: string;   // um dos motivos acima
  next?: string;     // path interno; só com result=ok
};
```

A mensagem nunca carrega token, código, e-mail ou ID de conta. É só uma dica: a aba-mãe sempre confirma pelo servidor.

### `GET /api/auth/identity/pending` (resposta nova)

```ts
type PendingView = {
  email: string; nome: string; mode: string;
  step: 'PROFILE' | 'LINK' | 'BLOCKED';            // 'CHOICE' removido
  profileKind: 'NOVO' | 'COMPLETAR' | null;        // só em PROFILE
  blockedReason: 'OTHER_GOOGLE' | 'ACCOUNT_UNAVAILABLE' | null;
  needsEmailConfirmation: boolean;                 // inalterado
  proofVerified: boolean;                          // substitui a chamada a /account-proof/status
  profile: Profile | null;                         // pré-preenchido conforme RF-1.10
  redirect: string;
};
```

### Outras rotas

- `POST /api/auth/identity/complete`: corpo inalterado. Não retorna mais `SIGNUP_INTENT_REQUIRED`. Erros: `409 PROOF_REQUIRED` (CPF ocupado), `409 EMAIL_CONFIRMATION_REQUIRED`, `409 CPF_UNAVAILABLE`, `409 SUPPORT_REVIEW`, `401 FLOW_EXPIRED`, `400 DADOS_INVALIDOS`.
- `POST /api/auth/identity/link`: corpo `{ consent: true }` inalterado. Só é chamado depois de `proofVerified`.
- `POST /api/auth/account-proof/request`: resposta 202 com `{ message, destinoMascarado?: string | null }`. O campo só aparece em GOOGLE_LINK.
- `FLOW_EXPIRED`: sempre 401.

## 6. Modelo de dados (migração aditiva)

```prisma
model OAuthTransacao {
  // ...
  uiMode    String  @default("redirect") @map("ui_mode")
  attemptId String? @map("attempt_id")
}
```

- Migração nova em `BackEnd/prisma/migrations/<timestamp>_oauth_ui_mode/` com `ALTER TABLE oauth_transacoes ADD COLUMN ui_mode TEXT NOT NULL DEFAULT 'redirect', ADD COLUMN attempt_id TEXT;`. Compatível com o código em execução.
- Sem mudança de enum. `emailVerificacaoOrigem` é texto e ganha os valores `PASSWORD_RESET` e `PROVA_CODIGO_EMAIL`. A troca de `ProvaConta.method` (`ACCOUNT_EMAIL`) também é texto.
- Sem backfill. Contas legadas continuam como estão até o próximo vínculo ou reset.

## 7. Textos de interface (pt-BR, sem travessão)

**Continuar com Google, perfil novo (`profileKind=NOVO`)**
- Título: "Complete seu cadastro"
- Texto: "Você entrou com o Google como {email}. Não encontramos um cadastro com esse e-mail, então precisamos de alguns dados para criar sua conta."
- Botão: "Criar minha conta"
- Link secundário: "Já me inscrevi com outro e-mail"

**Perfil a completar (`COMPLETAR`)**
- Título: "Complete seus dados"
- Texto: "Encontramos seu cadastro. Complete os dados que faltam para continuar."
- Botão: "Salvar e continuar"

**CPF já cadastrado (409 no complete):** "Este CPF já tem cadastro no ContaPassos. Confirme que o cadastro é seu para vincular o Google a ele e manter suas inscrições."

**LINK:** "Já existe um cadastro com {email}. Para sua segurança, confirme o acesso a ele antes de vincular o Google."

**Prova (GOOGLE_LINK)**
- Título: "Confirme que o cadastro é seu"
- Campo: "CPF ou e-mail do cadastro"
- Depois do pedido, com destino: "Enviamos um código de 6 dígitos para {destinoMascarado}. Ele vale por 15 minutos."
- Depois do pedido, sem destino: "Se houver um cadastro com esses dados, enviamos um código para o e-mail dele."
- Alternativa: "Usar a senha do cadastro"
- Rodapé: "Não tem mais acesso a esse e-mail? Fale com o suporte."
- Prova confirmada: "Pronto, confirmamos que o cadastro é seu." e o botão "Vincular Google e entrar"

**BLOCKED, outro Google:** "Este cadastro já está ligado a outra conta Google. Entre com ela ou use seu e-mail e senha. Se precisar trocar, fale com o suporte." Link: "Escolher outra conta Google".

**BLOCKED, conta indisponível:** "Não foi possível usar este cadastro. Fale com o suporte do ContaPassos."

**Expirado:** "Sua tentativa expirou. Entre com o Google novamente." Botão: "Continuar com Google".

**Erros na página de login e de cadastro (`erro=`)**
- `navegador_trocado`: "Não conseguimos concluir porque o login com Google terminou em outro navegador ou janela. Abra o ContaPassos no seu navegador e tente de novo por lá."
- `tentativa_expirada`: "Essa tentativa de login expirou. Toque em Continuar com Google para começar de novo."
- `conta_alterada`: "Sua conta foi atualizada durante o login. Tente novamente."
- `google_indisponivel`: "O Google não respondeu agora. Tente novamente em instantes ou entre com e-mail e senha."
- `reauth_indisponivel` (continuar-google): "Esse cadastro não usa Google. Confirme com a senha ou com o código enviado por e-mail."
- Os demais textos atuais continuam (login/page.tsx:23-30).

**Dica no erro de senha (RF-1.17):** "Entrou com Google ou ainda não criou senha? Use Continuar com Google ou Esqueci minha senha para criar uma."

**Diálogo in-app**
- Título: "Abra no navegador para entrar com Google"
- Texto: "O Google não permite login dentro do Instagram, WhatsApp e outros apps. Abra esta página no navegador do celular ou entre de outro jeito."
- Android, botão: "Abrir no Chrome"
- iOS, texto: "Toque no menu do app (⋯) e escolha Abrir no navegador." Botão: "Copiar link"
- Alternativas: "Entrar com e-mail e senha" e "Receber link de acesso por e-mail"
- Secundário: "Tentar com Google aqui mesmo"

**Popup, aba-mãe:** "Continue na janela do Google." Botões: "Reabrir janela" e "Cancelar".

**Página de retorno (fallback quando a janela não fecha)**
- ok: "Pronto, você entrou. Pode fechar esta janela e voltar ao ContaPassos."
- pending: "Falta pouco. Volte à janela do ContaPassos para concluir."
- error: "Não foi possível entrar com o Google. Volte à janela do ContaPassos para tentar de novo."
- Botão: "Fechar janela"

**E-mail ACCOUNT_SECURITY_NOTICE (vínculo):** "O Google {googleEmail} foi vinculado à sua conta do ContaPassos e agora pode ser usado para entrar. As sessões abertas em outros aparelhos foram encerradas. Se não foi você, procure o suporte do ContaPassos."

## 8. Segurança

- **Pre-account hijacking.** Conta com senha e e-mail não confiável nunca vincula sem prova. Todo vínculo incrementa `authVersion` e revoga sessões, links e provas antigos (`invalidateAccountAccess`, account-security.service.ts:45-57) e envia o aviso por e-mail.
- **Equivalência com o reset.** O vínculo automático só se aplica a quem prova agora, pelo Google autoritativo, o controle da mesma caixa que o reset já aceita.
- **Prova por código para GOOGLE_LINK.** O código vai somente ao e-mail da conta, nunca a um endereço informado. O limite de 5 por conta por hora continua (account-proof.service.ts:26-27), assim como o de 10 tentativas por prova (:57). `EMAIL_CHANGE` continua exigindo e-mail confiável.
- **Enumeração.** `destinoMascarado` revela que existe cadastro para o CPF ou e-mail, mas só para quem tem uma capacidade pendente do Google. A rota pública `/esqueci-senha-cpf` já revela o mesmo (auth.routes.ts:891, :905).
- **Login CSRF.** State de uso único, cookie de vínculo e PKCE ficam inalterados. A página de retorno e a mensagem não executam ação.
- **Origem da mensagem.** O BroadcastChannel só entrega mensagens da mesma origem. Validar esquema e `attempt`. A autoridade é sempre o servidor (`/auth/me` ou `/identity/pending`). Uma mensagem forjada causa no máximo uma consulta.
- **COOP.** O site não envia COOP (frontEnd/vercel.json), ou seja, `unsafe-none`. Em 12/11, o Google servia `Cross-Origin-Opener-Policy-Report-Only: same-origin` em `accounts.google.com` (conferido via curl, não aplicado). O desenho não depende de `window.opener` nem de `popup.closed`. Se o site vier a usar COOP, o valor deve ser `same-origin-allow-popups`.
- **CSP.** Nenhuma mudança: o popup é navegação de janela, sem script nem frame do Google.
- **Open redirect.** `next` e `redirect` passam por `safeAuthRedirect` no servidor. O front revalida o formato.
- **Cookie-dica `cp_oauth_ui`.** HttpOnly e sem poder de autorização. Só escolhe a página de erro.
- **Telemetria.** Sem e-mail, CPF, nome, UA completo, state, code ou token. Só classes e IDs internos.

## 9. Telemetria (`logSecurityEvent`, details)

| Evento | Campos novos |
|---|---|
| `GOOGLE_STARTED` | `flowId`, `mode`, `ui`, `uaClass`, `host`, `cookieNovo` |
| `GOOGLE_CALLBACK_REJECTED` | `reason` (motivo exibido), `stage` (`claim`/`exchange`/`decide`/`link`/`session`/`pending`), `code` (tabela do RF-1.12 e `invalid_grant`, `nonce_divergente`, `email_nao_verificado`, `token_sem_id`, `verificacao_falhou`, `google_http`, `db_erro`, `sessao_falhou`, `desconhecido`), `flowId?`, `mode?`, `ui?`, `uaClass`, `host`, `cookiePresente` |
| `GOOGLE_PENDING` | `flowId`, `step`, `profileKind`, `uaClass` |
| `GOOGLE_LINKED` (auditIdentity) | `flowId`, `method` (`EMAIL_AUTORITATIVO`/`PROVA`) |

- `uaClass` é calculado por uma função pura no backend, `classifyUserAgent(ua)` em `BackEnd/src/modules/auth/user-agent-class.ts`. Valores: `inapp_instagram`, `inapp_facebook`, `inapp_whatsapp`, `inapp_tiktok`, `inapp_outro`, `android_webview`, `android_chrome`, `android_outro`, `ios_safari`, `ios_outro`, `desktop`, `bot`, `desconhecido`.
- A lista de in-app do front (RF-1.16) tem outro propósito (interface), mas deve ser mantida alinhada, com um comentário cruzado nos dois arquivos.
- `flowId` é registrado sempre que o state foi encontrado, inclusive com vínculo divergente (oauth-flow.service.ts:35 encontra o flow antes da checagem).
- Consulta de acompanhamento (documentar no Plan): funil diário por `mode`/`ui`/`uaClass` (STARTED, callback, PENDING, concluído) e rejeições por `code`.

## 10. Tratamento de erros

| Falha | Comportamento |
|---|---|
| Google fora do ar ou timeout na troca | flow já consumido; `google_indisponivel`; pedir para recomeçar |
| Banco indisponível no callback | `google_falhou` (`db_erro`); nada parcial, porque decisão e vínculo estão numa transação |
| Falha ao gravar cookie de sessão depois do commit de um vínculo | o próximo login entra pelo `sub` já vinculado; o vínculo não se repete |
| Corrida de vínculo (dois callbacks) | a releitura sob lock reaplica a política; o segundo entra pelo `sub` ou cai em pending LINK; nunca dois vínculos (`googleId @unique`) |
| Pending expirado | 401 `FLOW_EXPIRED`, tela `expirado` |
| Popup bloqueado | redirect na própria aba |
| Popup fechado à mão | a mãe continua em `aguardando`; o próximo `focus` consulta `/auth/me`; "Cancelar" volta a `idle` |
| BroadcastChannel ausente | popup desativado (`shouldUsePopup` falso) |
| `window.close` não funciona | texto de fallback na janela |
| Falha no envio do aviso por e-mail | o outbox tenta de novo (worker atual); o vínculo continua válido |

## 11. Critérios de aceite

1. Conta sem senha, com e-mail não verificado e com CPF, entra com o Google do mesmo endereço (Gmail ou Workspace) no **mesmo** `Usuario.id`. Depois disso: `googleId` gravado, `emailVerificacaoOrigem='GOOGLE_AUTORITATIVO'`, `authVersion` incrementado, sessões anteriores revogadas, 1 `EmailJob` `ACCOUNT_SECURITY_NOTICE` e nenhum usuário criado.
2. Conta com senha e e-mail não verificado não vincula sem prova: pending `LINK`, sessões e `authVersion` intocados.
3. Google sem `hd` com e-mail externo igual ao da conta exige prova.
4. Conta com outro `googleId` resulta em `BLOCKED` e não é alterada.
5. Login com Google desconhecido (`mode=login` ou `cadastro`) leva a `PROFILE` com `profileKind=NOVO` e cria zero usuários até `/identity/complete`. O `complete` válido cria exatamente um. Abandono cria zero.
6. CPF ocupado no `complete` retorna `409 PROOF_REQUIRED`, cria zero usuários e a tela vai para a prova com o CPF preenchido.
7. A prova GOOGLE_LINK de conta com e-mail não verificado envia o código ao e-mail da conta, e a resposta traz `destinoMascarado`. A prova EMAIL_CHANGE da mesma conta não envia código.
8. Consumir o reset de senha grava `emailVerificacaoOrigem='PASSWORD_RESET'`.
9. Callback sem cookie de vínculo gera `erro=navegador_trocado` e um evento com `code=cookie_ausente`. Cookie diferente gera `binding_divergente`. Callback repetido ou expirado gera `tentativa_expirada`. Em nenhum desses casos acontece troca de code.
10. Início de fluxo grava `Set-Cookie` de `cp_identity_browser` com `Max-Age=7200` mesmo quando o cookie já existia. O pending grava `Max-Age=2700` e expira em 45 min.
11. Nenhuma resposta de `GET /auth/google` é JSON. O reauth indisponível leva a `/auth/continuar-google?erro=reauth_indisponivel`.
12. `/auth/continuar-google` não chama `/account-proof/status` e não mostra botão de vínculo antes de `proofVerified`. O aceite dos Termos só fica marcado por ação na própria caixa.
13. Toda falha 401 de senha em `/login` e no AuthGate exibe a dica do RF-1.17.
14. Em UA in-app, tocar no botão Google abre o diálogo. No Android, "Abrir no Chrome" abre `https://contapassos.com.br/login?redirect=...` no Chrome.
15. Com `NEXT_PUBLIC_GOOGLE_POPUP=true`, no Chrome, Firefox e Safari desktop, o login pelo AuthGate fecha o popup e chama `onAuthenticated` **sem recarregar a página**, com o formulário de inscrição preservado. No /login, navega para `redirect`.
16. Popup com identidade pendente leva a aba-mãe a `/auth/continuar-google`. Popup com erro mostra a mensagem na aba-mãe.
17. Popup bloqueado cai no redirect na mesma aba. Mobile usa sempre redirect.
18. `www.contapassos.com.br/*` responde 308 para o apex antes do deploy.
19. Eventos `GOOGLE_STARTED` e `GOOGLE_CALLBACK_REJECTED` contêm `uaClass`, `host` e `stage`/`code`, e nenhum campo de dado pessoal.

## 12. Estratégia de testes

**Backend, integração com PostgreSQL real** (`npm run test:integration`, seguindo o padrão de `BackEnd/src/modules/auth/__tests__/identity-flows.integration.test.ts`):

| Risco | Teste |
|---|---|
| Vínculo automático e pre-hijack | Critérios 1 a 4. Adaptar os testes atuais "e-mail local não verificado não permite vinculação" (:188), que se divide em "sem senha vincula" e "com senha exige prova", e "vínculo facilitado exige consentimento" (:193), que passa a vincular no callback e enviar o aviso |
| Intenção de cadastro | Critério 5. Adaptar "login desconhecido não cria usuário..." (:140) |
| CPF ocupado | Critério 6 (manter :182) |
| Prova por finalidade | Critério 7 |
| Reset marca verificação | Critério 8 |
| Motivos do callback | Critério 9, cada condição isolada, confirmando que a troca de code não foi chamada |
| Concorrência | Dois callbacks simultâneos para o mesmo `sub`/e-mail resultam em um vínculo e nenhum estado inválido. Dois `complete` simultâneos geram uma conta (manter :222). Vínculo concorrente com reset de senha: o `authVersion` invalida o perdedor |
| TTLs e cookies | Critério 10 |
| Rota de início | Critério 11; `ui`/`attempt` inválidos tratados como redirect |
| Destinos | Matriz `uiMode` × resultado do RF-2.4, incluindo flow desconhecido com e sem cookie-dica |
| Telemetria | Critério 19 (asserção sobre `details`) |

`classifyUserAgent` e o `isInAppBrowser` do front ganham teste unitário com amostras de UA no backend (vitest). O front não tem test runner: a função pura do front fica coberta pelo roteiro manual. Playwright é recomendação separada.

**Roteiro manual de navegadores** (build de produção, ambiente de preview com o callback configurado):

1. Chrome, Firefox e Safari desktop:
   - popup no login, cadastro e AuthGate;
   - popup bloqueado;
   - fechar o popup à mão e voltar à aba;
   - cancelar no Google;
   - duas abas;
   - conta nova (pending) e conta existente;
   - Ctrl+clique abre em aba nova pelo redirect.
2. iOS Safari e Android Chrome: redirect em todos os pontos e os mesmos cenários de conta.
3. Instagram, Facebook e TikTok in-app (iOS e Android) e WhatsApp: diálogo; "Abrir no Chrome" no Android; "Copiar link" no iOS; "Tentar aqui mesmo" registra `uaClass` in-app.
4. www: redireciona para o apex.
5. Contas de teste: (a) sem senha e e-mail não verificado; (b) com senha e e-mail não verificado; (c) outro Google; (d) Workspace; (e) Google com e-mail externo; (f) Google novo com CPF já existente.
6. Teclado: Tab e Esc no diálogo in-app e no estado de espera; o foco volta ao botão.

## 13. Rollout, flags e rollback

**Flags:**
- `AUTH_GOOGLE_EMAIL_LINK_V2` (backend, runtime, default `true`): política emendada.
- `NEXT_PUBLIC_GOOGLE_POPUP` (front, build, default desligado): popup.
- `AUTH_GOOGLE_PENDING_V2` continua como está.

**Ordem:**
1. Pré-requisitos do RF-1.1 (www para apex e `NEXT_PUBLIC_AUTH_API_URL`).
2. Backend nos dois serviços do Railway (API e Workers), com a migração aditiva. O backend novo é compatível com o front atual: o CHOICE some, mas o front atual em `PROFILE` funciona, porque o `complete` não exige mais intenção.
3. Front com a Entrega 1 e o popup desligado.
4. Observar a telemetria por 3 a 7 dias: rejeições por `code`, funil por `uaClass` e erros de `/identity/link`.
5. Ligar `NEXT_PUBLIC_GOOGLE_POPUP` (novo build) depois do roteiro manual do popup em produção.

**Rollback:**
- Política: `AUTH_GOOGLE_EMAIL_LINK_V2=false` e reinício. Vínculos já feitos permanecem, pois são legítimos pela política em vigor quando ocorreram.
- Popup: desligar a flag e fazer novo build, ou usar o rollback instantâneo da Vercel.
- O código anterior ignora as colunas novas, então a migração fica.
- Nunca reativar a troca de e-mail só por CPF.

**Gate do popup:** o backend com `ui=popup` precisa estar publicado **antes** do front com a flag ligada. Um backend antigo ignoraria `ui` e o popup terminaria numa página inteira dentro da janela.

## 14. Riscos remanescentes

- **O Google passar a aplicar COOP:** `window.close` pode não fechar o popup. Mitigação: texto de fallback e mensagem pelo BroadcastChannel, que não depende de opener.
- **Detecção in-app por UA é heurística:** apps novos ou UAs mudados escapam. O `uaClass` revela o que faltar.
- **Revogação de sessões no vínculo:** quem tinha sessão aberta em outro aparelho é deslogado uma vez (comportamento intencional).
- **Contas legadas:** 1.651 passam a ser vinculáveis por quem controla a caixa de e-mail (equivalente ao reset). Um e-mail digitado errado por um comprador em junho a agosto leva a conta a quem controla aquele endereço, o que o reset já permitia.
- **`destinoMascarado` amplia a revelação** de existência de cadastro dentro do fluxo Google.
- **Sessão com `NEXT_PUBLIC_API_URL` no subdomínio `api.`:** o popup usa o mesmo `/auth/me` que o login atual usa depois do redirect. Se a configuração atual de cookie funciona hoje, funciona no popup. O `COOKIE_DOMAIN` de produção **não foi verificado**.
- **Formato de `/auth/me` e compatibilidade com `AuthUsuario`** do AuthGate: confirmar no Plan (auth.routes.ts:916-956).

## 15. Mapa de arquivos

| Arquivo | Mudança |
|---|---|
| `BackEnd/prisma/schema.prisma` e nova migração | `uiMode`, `attemptId` |
| `BackEnd/src/config/env.ts` | flag `AUTH_GOOGLE_EMAIL_LINK_V2` |
| `BackEnd/src/modules/auth/auth-flow.utils.ts` | cookie deslizante, `maxAge` em `setFlowCookie`, `/auth/google/retorno` em `blocked` |
| `BackEnd/src/modules/auth/oauth-flow.service.ts` | `ui`/`attempt` no início, motivos do claim, classificação de erros da troca, TTL do pending |
| `BackEnd/src/modules/auth/google.routes.ts` | decisão do RF-1.4, vínculo automático, destino centralizado, início sem JSON, telemetria |
| `BackEnd/src/modules/auth/identity-policy.service.ts` | `mayLinkByEmail` emendado, núcleo de vínculo único, `complete` sem intenção, view nova, `FLOW_EXPIRED` 401, aviso |
| `BackEnd/src/modules/auth/identity.routes.ts` | `/identity/pending` novo, `destinoMascarado` |
| `BackEnd/src/modules/auth/account-proof.service.ts` | envio por finalidade, método `ACCOUNT_EMAIL`, origens confiáveis |
| `BackEnd/src/modules/auth/password-reset.service.ts` | marca o e-mail como verificado |
| `BackEnd/src/modules/auth/user-agent-class.ts` (novo) | `classifyUserAgent` |
| `BackEnd/src/services/security.service.ts` | sem tipos novos de evento (só `details`) |
| `frontEnd/src/components/auth/GoogleSignInButton.tsx` (novo) | botão único: redirect, popup, in-app, espera |
| `frontEnd/src/lib/oauth-popup.ts` (reescrito) | `shouldUsePopup`, abertura, canal, tipo da mensagem v1 |
| `frontEnd/src/lib/in-app-browser.ts` (novo) | `isInAppBrowser`, URL de intent do Android |
| `frontEnd/src/app/auth/google/retorno/page.tsx` (novo) | publicar e fechar |
| `frontEnd/src/app/auth/continuar-google/page.tsx` | máquina de estados nova e textos |
| `frontEnd/src/components/auth/AccountProofForm.tsx` | `destinoMascarado`, textos, prop de identificador inicial |
| `frontEnd/src/app/login/page.tsx`, `cadastro/page.tsx`, `eventos/[slug]/inscricao/_components/AuthGate.tsx` | usar o botão, motivos novos, dica de senha |

## Suposições

- A página `/definir-senha` consome o token por `/auth/reset-password`. A confirmar no Plan.
- O `/auth/me` devolve o usuário num formato adaptável a `AuthUsuario`.

## Perguntas em aberto

Nenhuma bloqueante.
