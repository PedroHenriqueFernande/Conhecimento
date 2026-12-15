# GestãoNF - Endurecimento de Segurança - Spec

Status: **aprovada por Pedro em 08/12/2026** (09/12/2026: X1 aprovada, X2 descartada) · Data do desenho aprovado: 08/12/2026 · Repositório: `C:\Users\pedro\Documents\GitHub\GestaoNF` · Escopo: backend + frontend + Docker do frontend.

Projeto: [[GestãoNF]]

**Regras do projeto, que valem para todas as etapas:**
- Agentes não fazem commit; tudo fica no working tree.
- Nada de `git stash`, `git restore` ou `git reset`.
- Texto de permissão negada: "Você não tem permissão para realizar essa ação."
- Numeração das migrações: a Spec cita 0075 a 0078, mas a 0075 já está ocupada no working tree por outra funcionalidade; o Plan usa 0076 (E2), 0077 (E3), 0078 (E4), 0079 e 0080 (E5; a 0080 veio da C-E5.1). Se outra funcionalidade gerar migração antes, a numeração muda. Gerar sempre com o drizzle-kit do projeto e validar com `npm run db:check`.

## 1. Contexto, objetivo e escopo

### 1.1 Contexto

Uma revisão de segurança de 08/12/2026 encontrou oito lacunas:
1. Login e cadastro sem rate limit, com scrypt (N=32768, 32 MB) rodando sem autenticação.
2. Os limites por IP dependem de `TRUST_PROXY`, que pode ficar vazio em produção sem aviso.
3. O frontend de produção é o Vite em modo dev.
4. Não há cabeçalhos de segurança.
5. Não há troca nem recuperação de senha, nem encerramento de sessões.
6. O cadastro não verifica o e-mail e permite enumeração: o 409 revela conta existente e o login responde mais rápido para e-mail inexistente.
7. O Swagger é público.
8. Não há limite por usuário nas rotas caras.

### 1.2 Objetivo

Fechar as oito lacunas em seis etapas independentes (E1 a E6), preservando:
- CORS com lista fechada (`common/origins.ts`);
- verificação de Origin nas escritas por cookie (`auth/access.guard.ts:24-27`);
- HMAC dos webhooks;
- limites e logs das rotas `/public/*` (`common/public-routes.ts`).

### 1.3 Escopo

| Etapa | Conteúdo |
|---|---|
| E1 | Borda da API: regra de `TRUST_PROXY` em produção, Swagger por ambiente, cabeçalhos de segurança da API, limite de tamanho da senha no login |
| E2 | Limitador unificado; limites de login, cadastro e convite; login sem diferença de tempo; limite por usuário nas rotas caras |
| E3 | Versão de autenticação (`auth_version`), troca de senha, encerrar sessões nos outros dispositivos, seção "Segurança" em Meu Perfil |
| E4 | E-mails de conta (sem empresa) na outbox existente; recuperação de senha por link |
| E5 | Cadastro com código de 6 dígitos (conta só existe depois da confirmação); e-mail verificado obrigatório no banco |
| E6 | Build de produção do frontend servido por Caddy, com CSP, HSTS e demais cabeçalhos |

### 1.4 Fora do escopo

- **Por decisão de Pedro:** Cloudflare e RLS.
- **Por YAGNI, a reavaliar quando houver motivo:**
  - detecção de reuso de refresh token (reavaliar quando existir app mobile);
  - lista de dispositivos e sessões;
  - device cookies;
  - semáforo global de scrypt (proteção de borda);
  - limite global por usuário em todas as rotas;
  - endpoint de relatório de violações de CSP;
  - 2FA;
  - login social;
  - suporte a TRUST_PROXY por contagem de saltos (só se a hospedagem escolhida exigir);
  - mesma origem para web e API via `/api`.
- **Recomendações separadas, fora desta Spec:**
  - recriar o fitness test de permissões que o comentário de `backend/src/app.module.ts:30` promete (nenhum teste referencia `featureModules`);
  - restaurar a cobertura apagada no commit `d9431df` (`emails.test.ts`, `users.test.ts`, `frontend/e2e/`, para onde `frontend/playwright.config.ts` ainda aponta).

## 2. Decisões

### 2.1 Aprovadas em 08/12/2026

| # | Decisão | Justificativa curta |
|---|---|---|
| D1 | Uma Spec única com etapas independentes | Pedido de Pedro |
| D2 | Build de produção do frontend e cabeçalhos entram agora (E6) | Pedido de Pedro |
| D3 | Caddy (não nginx) serve o frontend | Variáveis de ambiente direto no Caddyfile para montar a CSP; sem a armadilha de herança do `add_header`; TLS automático opcional se a hospedagem for VPS |
| D4 | Verificação de e-mail obrigatória no cadastro normal, por código de **6 dígitos** | Pedido de Pedro; 6 dígitos (10⁶ combinações) com os controles de E5 |
| D5 | Convite **sem código**: o link basta, e o e-mail é verificado ao **concluir** o aceite (POST), nunca ao abrir o link | Um código no mesmo e-mail não acrescenta segurança; scanners e pré-visualizações de e-mail não podem verificar a conta |
| D6 | Recuperação de senha por **link** com token de alta entropia, não por código | É alvo de tomada de conta; código numérico sob ataque distribuído contra muitas contas acumula acertos |
| D7 | A conta (`users`) só passa a existir depois da confirmação do código; os tokens de sessão só são emitidos nesse momento | Elimina a enumeração no cadastro e o cadastro em nome de terceiros |
| D8 | Um só limitador: `RequestThrottleService` sobre `public_request_limits`; a tabela `invitation_request_limits` é removida | Era a mesma regra em dois lugares; o terceiro uso (auth) confirma a extração |
| D9 | Sem limite próprio no refresh | Token de 384 bits, sem scrypt; um contador no banco custaria o mesmo que protege |
| D10 | Detecção de reuso de refresh fica fora | Cookie httpOnly + hash no banco + rotação + remédio manual (E3); a corrida entre abas geraria logout em massa |
| D11 | Limite por usuário só nas rotas caras, com chamadas explícitas no controller | Um limite global acrescentaria uma escrita no banco a cada requisição |
| D12 | Swagger desligado em `NODE_ENV=production`, sem flag | Mais simples possível |
| D13 | `TRUST_PROXY` vazio em produção derruba o boot; `false` explícito é aceito | Erro de configuração vira decisão obrigatória |
| D14 | Fluxos de conta que enviam e-mail ficam num módulo novo, `backend/src/account-access/` | `EmailsModule` importa `AuthModule` (`emails.module.ts:9`); evita dependência circular |
| D15 | Resend: domínio verificado é pré-requisito de go-live, não de implementação; Pedro testa com o próprio e-mail | Resposta de Pedro |
| D16 | Hospedagem não definida: o valor de `TRUST_PROXY` e quem termina o TLS são configuração de deploy | Resposta de Pedro; a regra de boot já obriga a decisão |

### 2.2 Decisões em aberto (não aprovadas; cada uma entra ou sai sem reescrever a Spec)

**X1. Corrigir a corrida de refresh entre abas.** · **APROVADA por Pedro em 09/12/2026.** Entraria na E3, só no frontend.

- **Problema atual.**
  - Duas abas recebem 401 juntas e enviam o mesmo cookie de refresh.
  - A primeira faz a rotação. A segunda recebe 401, porque o `FOR UPDATE` reavalia `revoked_at IS NULL` (`auth.service.ts:74`), e a tela pode cair no login.
- **Mudança.**
  - Em `frontend/src/api/client.ts`, `refreshSession` serializa o refresh entre abas com `navigator.locks.request('gestaonf-auth-refresh', …)`.
  - Quem espera o lock faz o refresh com o cookie já atualizado pela outra aba.
  - Sem `navigator.locks`, mantém o comportamento atual.
  - Sem mudança no backend.
- **Teste.** Playwright com duas páginas no mesmo contexto: o cookie de acesso vence e as duas disparam requisições ao mesmo tempo. As duas precisam concluir sem cair no login.
- **Critério.** Nenhuma aba cai no login nesse cenário.

**X2. Bloquear senhas muito comuns** · **DESCARTADA por Pedro em 09/12/2026.** (ASVS 5.0, nível 1). Entraria na E3, como validador compartilhado reaproveitado em E4 e E5.

- **Mudança.**
  - `backend/src/auth/password-policy.ts` concentra a regra de senha: 12 a 128 caracteres e não estar na lista.
  - A lista fica num arquivo versionado no backend (senhas populares com 12 ou mais caracteres; a fonte é citada no arquivo) e é comparada em minúsculas.
  - Aplica-se a troca (E3), redefinição (E4), cadastro (E5) e `accept-new` do convite.
- **Erro.** 400 `PASSWORD_TOO_COMMON`, "Essa senha é muito comum. Escolha outra.", ligado ao campo de senha no frontend.
- **Teste.** Uma senha da lista é recusada nos quatro fluxos; uma senha fora da lista é aceita.

### 2.2.1 Decisões de 09/12/2026 (Pedro)

- `https://viacep.com.br` entra em `connect-src` da CSP do frontend (consulta de CEP em `frontend/src/utils/cep.ts`).
- Reenvio de código sem pendência não roda scrypt fictício: risco de diferença de tempo aceito (E5.4 prevalece sobre a invariante 5.2.3 nesse ramo).
- X2 descartada.
- X1 aprovada: entra na E3 (refresh serializado entre abas, só frontend).

### 2.3 Pontos fixados pelo Arquiteto, aceitos na aprovação da Spec (08/12/2026)

- Validade do link de redefinição de senha: **30 min**.
- **Sem login automático** depois de redefinir a senha: a pessoa entra de novo com a senha nova.
- Duas variáveis novas: `AUTH_DEV_LOG_SECRETS` (testar com outros endereços sem domínio verificado) e `EMAIL_ACCOUNT_DAILY_LIMIT` (padrão 500 por dia).
- `users.email_verified_at` vira NOT NULL depois do backfill; exige ajustar cerca de 9 seeds de teste.

## 3. Requisitos por etapa

### Convenções comuns

- **Rate limit.**
  - Erro: HTTP 429 `{ statusCode: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' }`.
  - A chave persistida é o sha256 do escopo. O log registra só um rótulo fixo, nunca IP, e-mail ou ID cru (padrão de `request-throttle.service.ts:12`).
- **IP:** `request.ip`, que é correto somente com E1 configurada.
- **E-mail nas chaves:** já normalizado pelo schema (trim e minúsculas).
- **Logs:** nunca gravam e-mail, senha, código, token ou payload. Exceção controlada: `AUTH_DEV_LOG_SECRETS` (E4).
- **Web e mobile:** respostas de autenticação seguem `authResponse` (`auth/auth-response.ts`). `client: 'web'` recebe cookies; `client: 'mobile'` recebe os tokens no corpo.

---

### E1. Borda da API (sem migração)

**E1.1 `TRUST_PROXY` em produção** (`backend/src/common/trust-proxy.ts`)
- Com `NODE_ENV=production` e `TRUST_PROXY` ausente ou vazio, o boot falha com: "Em produção, defina TRUST_PROXY com os IPs/CIDRs do proxy reverso, ou false se a API recebe conexões diretas."
- `false` explícito é aceito. As listas de IP/CIDR continuam validadas como hoje.
- Fora de produção, o comportamento não muda.
- Com o proxy desligado, a primeira requisição que trouxer `X-Forwarded-For` gera **um** log `warn` por processo: `{ event: 'trust_proxy_mismatch' }`, sem o valor do cabeçalho.

**E1.2 Swagger** (`backend/src/main.ts:39-42`)
- Com `NODE_ENV=production`, `SwaggerModule.setup` não é chamado, e `/docs` e `/docs-json` respondem 404.
- Fora de produção, nada muda.

**E1.3 Cabeçalhos da API** (novo `backend/src/common/security-headers.ts`, registrado em `main.ts` como hook `onSend`)

Valem para todas as respostas, inclusive erros e 404:

| Cabeçalho | Valor | Condição |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | sempre |
| `Referrer-Policy` | `no-referrer` | sempre |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` | exceto `/docs*` fora de produção |
| `Strict-Transport-Security` | `max-age=31536000` | só com `NODE_ENV=production` e `API_ORIGIN` em `https://` |
| `Cache-Control` | `no-store` | rotas `/auth/*`; não sobrescreve o `private, no-store` de `/auth/me` |

Nenhuma dependência nova: Helmet foi descartado.

**E1.4 Login:** `loginSchema.password` passa a ser `z.string().min(1).max(128)` (`auth.schemas.ts:14`).

**Logs:** `trust_proxy_mismatch`.

---

### E2. Limitador unificado e limites

**E2.1 Limitador** (`backend/src/common/request-throttle.service.ts`)
- Mantém `check(scope, maximum, windowSeconds, label)`, atômico como hoje.
- Ganha `reset(scope)`, que apaga a chave.
- O evento de log passa a ser `rate_limited` (era `public_rate_limited`), com `scope: label`.
- Passa a ser fornecido por um `ThrottleModule` (em `common/`), importado por Crm, Users, Auth, AccountAccess, Reports, Fiscal e Crm/Proposals. Hoje está declarado só em `crm.module.ts:28`.
- `users/invitation-throttle.service.ts` é removido. As rotas de convite (`users.controller.ts:42-47`) passam a chamar o limitador único com os números de hoje:
  - `invitation:preview:ip:<ip>`: 100 / 15 min, rótulo `invitation:preview:ip`;
  - `invitation:accept:ip:<ip>`: 20 / 15 min, para `accept-new` e `accept-existing`, rótulo `invitation:accept:ip`.
  - A resposta 429 passa a ter o corpo padrão. Antes era uma string solta.
- A limpeza de `invitation_request_limits` sai de `jobs/invitation-expiry-worker.service.ts:15`.

**E2.2 Migração 0075:** `DROP TABLE invitation_request_limits` e remoção do schema (`schema.ts:132`).
- A tabela só guarda contadores passageiros, então perder o conteúdo é aceitável.
- Reversão: recriar a tabela vazia.

**E2.3 Login** (`POST /auth/login`, contrato inalterado). Ordem obrigatória:
1. Limite `login:ip:<ip>`: 30 / 15 min.
2. Validar a entrada.
3. Limite `login:ip-email:<ip>:<email>`: 10 / 15 min.
4. Limite `login:email:<email>`: 50 / 1 h. Barreira contra ataque distribuído; conta também os logins bem-sucedidos.
5. Buscar usuário e credencial.
6. **Sempre** rodar o scrypt: contra o hash real, ou contra um hash fictício fixo (calculado uma vez no início) quando o usuário não existe, está inativo ou não tem credencial.
7. Em falha: 401 "Credenciais inválidas", igual para todos os casos.
8. Em sucesso: `reset('login:ip-email:<ip>:<email>')` e emissão dos tokens.

O limite por e-mail vale também para e-mail inexistente, porque a chave é a string informada.

**E2.4 Cadastro.** Até a E5 entrar, `/auth/register` ganha o limite `register:ip:<ip>` de 10 / 1 h, **antes** do scrypt. A E5 substitui o fluxo e mantém esse limite.

**E2.5 Limite por usuário nas rotas caras.** Chamada explícita no controller, depois da autorização, com a chave `user:<userId>:<operação>`:

| Operação | Rotas | Limite |
|---|---|---|
| `report-pdf` | `GET reports/overview/:type/pdf`, `GET reports/:type/pdf` | 20 / 10 min |
| `report-csv` | `GET reports/overview/:type/csv`, `GET reports/customers.csv`, `GET reports/service-catalog.csv` | 60 / 10 min |
| `nfse-preview` | `POST sales/:saleId/nfse/preview` | 30 / 10 min |
| `nfse-pdf` | `GET fiscal/nfse/previews/:id/pdf`, `GET sales/:saleId/nfse/pdf` | 60 / 10 min |
| `xml-export` | `GET fiscal/nfse/xml-export` | 10 / 10 min |
| `proposal-pdf` | `GET crm/proposals/:id/pdf` | 30 / 10 min |

- Motivo: o pdfkit roda no event loop.
- O frontend não muda: essas telas já mostram a mensagem do `ApiError`.

**Logs:** `rate_limited` com os rótulos acima.

---

### E3. Sessões, troca de senha e encerrar sessões

**E3.1 Migração 0076**
- `users.auth_version integer NOT NULL DEFAULT 1 CHECK (auth_version > 0)`.
- `auth_sessions.auth_version integer NOT NULL DEFAULT 1`.
- `user_credentials.password_changed_at timestamptz NULL`.

**E3.2 Regra de versão**
- Os dois pontos de controle são `AuthService.issueTokens` e `AuthService.verifyAccess`.
- O access token carrega o claim `ver`, que é a versão validada pelo fluxo (a da sessão no refresh, a lida junto com a credencial no login, a devolvida por `revokeAllAndBump` na troca e no encerramento), nunca relida no momento da emissão. A sessão criada grava o mesmo valor. `revokeAllAndBump` só incrementa se a versão atual for a do token que autenticou a requisição (09/12/2026, C-E3.1 do Plan).
- `verifyAccess` recusa (401) quando `ver` está ausente ou é diferente do atual. A consulta ao usuário já existe (`auth.service.ts:66`).
  - Tokens anteriores ao deploy não têm `ver` e são renovados pelo refresh automático.
- `refresh` recusa a sessão cujo `auth_version` for diferente do atual do usuário.
  - Isso fecha a corrida "refresh simultâneo a um incremento de versão" sem depender da ordem dos locks.
- **Primitiva única:** `AuthService.revokeAllAndBump(tx, userId, expectedVersion: number | null)`, que devolve a nova versão.
  1. `UPDATE users SET auth_version = auth_version + 1 … RETURNING`, condicionado a `auth_version = expectedVersion` quando `expectedVersion` não é `null` (a versão do token que autenticou a requisição). O UPDATE trava a linha; sem linha afetada, 401.
  2. `revoked_at = now()` em todas as sessões ativas do usuário.
  3. A redefinição por link (E4) passa `null`, porque não há sessão: o link prova o e-mail.
- Usada em E3.3, E3.4 e E4.

**E3.3 Trocar senha:** `POST /auth/password`, com `AccessGuard` (a verificação de Origin já vale).
- **Entrada:** `{ currentPassword: string(1..128), newPassword: string(12..128), client: 'web'|'mobile' }`.
- **Ordem:**
  1. Limite `user:<id>:password-change`: 5 / 15 min.
  2. Scrypt da senha atual.
  3. Scrypt da nova.
  4. Transação: travar o usuário; conferir que o hash armazenado é o mesmo verificado no passo 2 (senão 409); gravar a credencial e `password_changed_at`; `revokeAllAndBump`; `issueTokens` para o dispositivo atual; enfileirar `PASSWORD_CHANGED` (E4; antes da E4, sem e-mail).
  5. Na mesma transação, os links de redefinição de senha ainda não usados passam a substituídos (`superseded_at`); o despachante cancela os e-mails `PASSWORD_RESET` correspondentes, como já faz com os substituídos (E4.1). Regra aprovada por Pedro em 09/12/2026 (C-E4.3 do Plan).
- **200:** `{ status: 'PASSWORD_CHANGED' }`, com cookies ou tokens novos.
- **Erros:**

| HTTP | Código | Mensagem |
|---|---|---|
| 400 | `CURRENT_PASSWORD_INVALID` | "Senha atual incorreta." |
| 400 | `PASSWORD_UNCHANGED` | "A nova senha deve ser diferente da atual." |
| 409 | `PASSWORD_CHANGED_CONCURRENTLY` | "Sua senha foi alterada em outra sessão. Entre novamente." |
| 429 | `RATE_LIMITED` | padrão |

**E3.4 Encerrar sessões nos outros dispositivos:** `POST /auth/sessions/revoke-others`, com `AccessGuard`.
- **Entrada:** `{ client }`.
- **Efeito:** transação com `revokeAllAndBump` + `issueTokens` para o dispositivo atual.
- **200:** `{ status: 'SESSIONS_REVOKED' }`.
- Outras abas do mesmo navegador continuam funcionando, porque compartilham os cookies novos.

**E3.5 Frontend.** Novo `frontend/src/features/profile/SecuritySection.tsx`, renderizado em `ProfilePage.tsx` (`/meu-perfil`).

- **Formulário "Alterar senha"**
  - Campos: "Senha atual" (`autocomplete=current-password`), "Nova senha" e "Confirmar nova senha" (`autocomplete=new-password`).
  - A confirmação é validada no cliente. Erros ficam ligados ao campo (`aria-invalid`, `aria-describedby`), com o foco no primeiro erro.
  - O botão fica desabilitado enquanto a requisição está pendente.
  - Sucesso, com `aria-live="polite"`: "Senha alterada. As sessões nos outros dispositivos foram encerradas." Os campos são limpos.
- **Botão "Encerrar sessões em outros dispositivos"**
  - Pede confirmação no padrão de diálogo já existente no projeto: "Os outros dispositivos precisarão entrar de novo."
  - Sucesso: "Sessões encerradas nos outros dispositivos."
- **Estado:** cada formulário tem a própria mutação (TanStack Query, padrão do projeto). Não há estado compartilhado nem Effects além do foco.
- **API em `client.ts`:** `changePassword(current, next)` e `revokeOtherSessions()`, ambas com `client: 'web'`.

**Logs:** `{ event: 'password_changed', userId }` e `{ event: 'sessions_revoked', userId, reason: 'password_change'|'revoke_others'|'password_reset' }`.

---

### E4. E-mails de conta e recuperação de senha

**E4.1 E-mails de conta na outbox existente.** `email_messages` e o despachante passam a aceitar mensagens sem empresa.

- **Migração 0077 (parte 1)**
  - `company_id` e `created_by_user_id` passam a aceitar nulo. A FK composta `email_messages_company_user_fk` continua: com nulos, MATCH SIMPLE não a aplica.
  - CHECK `email_messages_account_purpose_chk`: `(company_id IS NULL) = (purpose IN ('SIGNUP_CODE','SIGNUP_EXISTING_ACCOUNT','PASSWORD_RESET','PASSWORD_CHANGED'))`.
  - CHECK: `(company_id IS NULL) = (created_by_user_id IS NULL)`.
  - Índice único parcial: `(request_key) WHERE company_id IS NULL`.
  - Índice: `(created_at) WHERE company_id IS NULL`, para o teto diário.
  - Coluna nova `sensitive_ref varchar(120) NULL`: contexto AAD do payload cifrado das mensagens de conta (`signup:<id>:<codeVersion>`, `password-reset:<tokenId>`).
  - `email_messages_content_chk` é generalizado: payload cifrado se e somente se `invitation_id IS NOT NULL OR sensitive_ref IS NOT NULL`, com as mesmas exceções de status finais de hoje.
  - `sensitive_ref` não tem FK, para que a limpeza das tabelas de token não fique bloqueada. Se a linha não existir mais, o despachante cancela a mensagem.
- **Serviço.** Novo método `EmailsService.enqueueAccountEmailInTx(tx, { purpose, to, subject, message, key, sensitive?: { ref, html, text } })`.
  - Marca usada: "GestãoNF".
  - Não exige empresa nem vínculo. Não aplica o limite diário por empresa nem a supressão por empresa: a supressão de conta fica a cargo do Resend.
  - Aplica o teto global `EMAIL_ACCOUNT_DAILY_LIMIT` (padrão 500 por dia UTC). Acima dele: 503 `EMAIL_TEMPORARILY_UNAVAILABLE`, "Não foi possível enviar o e-mail agora. Tente novamente mais tarde.". Vale igual para todos os ramos.
- **Despachante** (`emails/email-dispatch.service.ts`)
  - Com `company_id IS NULL`, pula a checagem de vínculo (`:42-44`) e de supressão por empresa (`:49-52`).
  - Por finalidade:
    - `PASSWORD_RESET`: cancela se o token estiver consumido, substituído ou vencido.
    - `SIGNUP_CODE`: cancela se a pendência estiver consumida, ou se a `code_version` ou a validade mudaram.
  - Decifra com AAD = `sensitive_ref` e limpa o payload ao chegar em `ACCEPTED`, como no convite (`:75`).
  - O comportamento das mensagens de empresa e de convite não muda (testes de caracterização, seção 6).
- **Desenvolvimento e teste sem domínio**
  - Com `RESEND_TEST_MODE=true`, mensagens de conta para destinatários não permitidos (fora de `RESEND_TEST_RECIPIENT` e dos simuladores `@resend.dev`) **não** são enfileiradas. Gera o log `{ event: 'account_email_skipped_test_mode', purpose }` e a resposta HTTP é a mesma.
  - Com `RESEND_ENABLED=false`, o mesmo, fora de produção. Em produção, devolve 503 `EMAIL_DISABLED`, igual para todos os ramos.
  - Nova variável `AUTH_DEV_LOG_SECRETS=true`: só fora de produção; o boot falha se estiver `true` em produção. Registra no console da API o código ou o link de cada e-mail de conta, para testar qualquer endereço.
  - Assim Pedro valida os fluxos com o próprio e-mail, que é o `RESEND_TEST_RECIPIENT`, sem domínio verificado.
- **Templates** (texto escapado, via `renderEmail`):
  - `PASSWORD_RESET`
    - Assunto: "Redefinição de senha do GestãoNF".
    - Corpo: "Recebemos um pedido para redefinir a sua senha. Use o link abaixo em até 30 minutos. Se não foi você, ignore este e-mail; sua senha continua a mesma." e botão "Criar nova senha".
  - `PASSWORD_CHANGED`
    - Assunto: "Sua senha do GestãoNF foi alterada".
    - Corpo: "A senha da sua conta foi alterada em {data e hora de Brasília}. Se não foi você, redefina sua senha agora em {WEB_ORIGIN}." e link para a tela de login.
  - `SIGNUP_CODE` e `SIGNUP_EXISTING_ACCOUNT`: ver E5.

**E4.2 Migração 0077 (parte 2):** tabela `password_reset_tokens`.

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid PK | |
| `user_id` | uuid FK users | ON DELETE CASCADE |
| `token_hash` | char(64) | UNIQUE (sha256) |
| `expires_at` | timestamptz | |
| `consumed_at` | timestamptz NULL | |
| `superseded_at` | timestamptz NULL | |
| `created_at` | timestamptz | |

- Índice único parcial `(user_id) WHERE consumed_at IS NULL AND superseded_at IS NULL`: no máximo um token ativo por usuário.
- O helper `backend/src/common/opaque-token.ts` (gerar 32 bytes em base64url e calcular o sha256) substitui as cópias em `auth.service.ts:96` e `users.service.ts` (`hash`), sem mudar o comportamento.

**E4.3 Pedir redefinição:** `POST /auth/password-reset/request` (módulo `account-access`).
- **Entrada:** `{ email }`.
- **Limites, antes de qualquer consulta:** `reset-request:ip:<ip>` 10 / 1 h e `reset-request:email:<email>` 3 / 1 h.
- **Se existe usuário ACTIVE:** numa transação, marca o token ativo anterior com `superseded_at`, cria o novo (expira em **30 min**) e enfileira `PASSWORD_RESET` cifrado, com o link `{WEB_ORIGIN}/redefinir-senha#token=<token>` (token no fragmento, padrão de `emails.service.ts:98`). A idempotência usa a chave `password-reset/<tokenId>`.
- **Se o usuário não existe ou está inativo:** não faz nada.
- **Resposta: sempre 202** `{ status: 'REQUESTED' }`.
- **Corrida:** em pedidos concorrentes, a violação do índice parcial é tratada como sucesso.
- **Risco residual documentado:** diferença de tempo de poucos milissegundos entre os ramos. Não envolve scrypt e é limitada pelos throttles.

**E4.4 Redefinir:** `POST /auth/password-reset/confirm`.
- **Entrada:** `{ token: string(1..200), password: string(12..128) }`.
- **Ordem:**
  1. Limite `reset-confirm:ip:<ip>`: 20 / 15 min.
  2. Scrypt da nova senha.
  3. Transação:
     - `UPDATE password_reset_tokens SET consumed_at = now() WHERE token_hash = $1 AND consumed_at IS NULL AND superseded_at IS NULL AND expires_at > now() RETURNING user_id`. Sem linha → 410.
     - Usuário precisa estar ACTIVE, senão 410.
     - Upsert da credencial e `password_changed_at`.
     - `revokeAllAndBump`.
     - `email_verified_at = coalesce(email_verified_at, now())`.
     - Enfileirar `PASSWORD_CHANGED`.
  4. Depois do commit: `reset('login:email:<email>')`.
- **200:** `{ status: 'PASSWORD_RESET' }`. **Sem login automático.**
- **Erro:** 410 `PASSWORD_RESET_INVALID`, "Este link é inválido ou expirou. Peça um novo link."

**E4.5 Limpeza.** Novo job `backend/src/jobs/account-tokens-cleanup-worker.service.ts`, com intervalo de 1 h, no padrão de `public-limits-cleanup-worker.service.ts`. Apaga os tokens consumidos, substituídos ou vencidos há mais de 1 dia. Na E5, também as pendências de cadastro.

**E4.6 Módulo e frontend**
- **Backend.** Novo módulo `backend/src/account-access/`, com controller `@Controller('auth')` para as rotas de E4 e E5, importando `AuthModule`, `EmailsModule` e `ThrottleModule`. Entra em `featureModules` (`app.module.ts:31`). Essas rotas não usam `CompanyGuard`.
- **AuthScreen**
  - No modo login, um link "Esqueci minha senha" abre o modo `forgot`.
  - Texto do modo: "Informe seu e-mail. Se houver uma conta, enviaremos um link para criar uma nova senha."
  - Depois de enviar: "Se houver uma conta para este e-mail, enviamos um link válido por 30 minutos. Confira também a caixa de spam."
- **Nova rota** `/redefinir-senha`: `frontend/src/features/auth/ResetPasswordPage.tsx`, com lazy loading e fora do `SessionGate` (padrão de `/aceitar-convite`, `main.tsx:105`).
  - Lê o token do fragmento e limpa a URL com `history.replaceState` (`AcceptInvitationPage.tsx:11,38`).
  - Campos: "Nova senha" e "Confirmar nova senha".
  - Sucesso: "Senha alterada. Entre com a nova senha." e botão "Ir para o login". Invalida a query `['me']`.
  - 410: mostra a mensagem do servidor e um link para pedir um novo.
- **API em `client.ts`:** `requestPasswordReset(email)` e `confirmPasswordReset(token, password)`, com `retryAuth: false`.

**Variáveis:** `EMAIL_ACCOUNT_DAILY_LIMIT` (padrão 500) e `AUTH_DEV_LOG_SECRETS` (padrão `false`).

**Logs:**
- `password_reset_requested { found: boolean }` (só interno);
- `password_reset_completed { userId }`;
- `account_email_skipped_test_mode { purpose }`;
- `account_email_dev_secret_logged { purpose, to, secret }`, somente com `AUTH_DEV_LOG_SECRETS=true` fora de produção (o boot recusa a flag em produção). É o único log que carrega destinatário e segredo, aceito por ser ferramenta local (C-E4 do Plan).

---

### E5. Cadastro com código de 6 dígitos

**E5.1 Migração 0078**
- **Tabela `signup_requests`:**

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | uuid PK | |
| `email_normalized` | varchar(254) | CHECK `= lower(btrim(...))` |
| `name` | varchar(200) | não vazio, sem espaços nas pontas |
| `password_hash` | text NULL | zerado ao consumir |
| `code_hash` | char(64) | |
| `ticket_hash` | char(64) | sha256 do comprovante do cadastro (C-E5.1); muda só no upsert do cadastro, nunca no reenvio |
| `code_version` | int | > 0 |
| `attempts` | int | DEFAULT 0, CHECK entre 0 e 5 |
| `expires_at` | timestamptz | |
| `consumed_at` | timestamptz NULL | |
| `created_at`, `updated_at` | timestamptz | |

A coluna `ticket_hash` entra numa migração própria, a seguinte à de `signup_requests` (0080 no Plan), que apaga as pendências anteriores a ela.

- Índice único parcial `(email_normalized) WHERE consumed_at IS NULL`: uma pendência ativa por e-mail.
- **Backfill:** `UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL`; depois, `users.email_verified_at SET NOT NULL`. Os seeds de teste que inserem em `users` (cerca de 9) passam a informar `emailVerifiedAt`.
- **Invariante resultante:** todo usuário tem e-mail verificado. Há três caminhos de criação: cadastro por código, aceite de convite (`users.service.ts:292,333`) e o backfill.

**E5.2 Código** (novo `backend/src/common/one-time-code.ts`, ponto único da regra)
- Geração: `crypto.randomInt(0, 1_000_000)`, com zeros à esquerda até 6 dígitos.
- Armazenamento: `HMAC-SHA256(chave, "<signupId>:<codeVersion>:<código>")`. A chave é derivada por HKDF de `JWT_SECRET` com `info = 'gestaonf/signup-code/v1'`. Nada é guardado em claro.
- Comparação com `timingSafeEqual`.
- Validade: **15 min**. Máximo de **5 tentativas por código**.
- Reenvio: intervalo mínimo de **60 s** e no máximo **5 envios por hora** por e-mail.
- Todo envio cria um código novo (`code_version + 1`, `attempts = 0`, nova validade) e invalida o anterior.
- Verificações por IP: **30 / 15 min**.

**E5.3 Cadastro:** `POST /auth/register` (substitui o contrato atual).
- **Entrada:** `{ name: string(1..200, trim), email, password: string(12..128) }`. O campo `client` sai: o cadastro deixa de emitir tokens.
- **Ordem:**
  1. Limite `register:ip:<ip>`: 10 / 1 h.
  2. Validar a entrada.
  3. Limites `signup-send:email:<email>`: 1 / 60 s e 5 / 1 h.
  4. **Sempre** rodar o scrypt da senha e gerar o comprovante do cadastro (`signupTicket`, 32 bytes aleatórios em base64url), inclusive quando o e-mail já existe. Nesse caso, o hash e o comprovante são descartados.
  5. Buscar `users` pelo e-mail.
     - **Existe:** enfileirar `SIGNUP_EXISTING_ACCOUNT` (texto simples, chave `signup-existing/<uuid aleatório>`).
     - **Não existe:** upsert da pendência ativa do e-mail (nome, `password_hash`, `ticket_hash`, código novo) e enfileirar `SIGNUP_CODE` cifrado (`sensitive_ref signup:<id>:<codeVersion>`, chave `signup-code/<id>/<codeVersion>`). Senha, comprovante e versão do código mudam no mesmo comando: só quem fez o último cadastro consegue confirmar.
- **Resposta: sempre 202** `{ status: 'CODE_SENT', resendAfterSeconds: 60, signupTicket }`, com o mesmo formato nos dois ramos. O cliente guarda o comprovante só em memória e o envia na confirmação. Erros possíveis, iguais nos dois ramos: 400 de validação, 429 e 503 (E4).
- **Por que o comprovante existe:** sem ele, quem cadastrasse o mesmo e-mail depois da vítima trocaria a senha da pendência, e a vítima, ao confirmar o código recebido, criaria a conta com a senha do atacante (pré-sequestro; C-E5.1 do Plan, 09/12/2026).

**E5.4 Reenviar:** `POST /auth/register/resend`.
- **Entrada:** `{ email }`.
- **Limites:** `register:ip:<ip>` e `signup-send:email:<email>`.
- **Com pendência ativa:** novo código e `SIGNUP_CODE`.
- **Sem pendência** (inclusive e-mail já cadastrado): nada.
- **Não troca o comprovante.** O reenvio só gera um código novo para a pendência existente. Confirmar continua exigindo o comprovante do último cadastro.
- **Resposta: sempre 202** `{ status: 'CODE_SENT', resendAfterSeconds: 60 }`.

**E5.5 Confirmar:** `POST /auth/register/verify`.
- **Entrada:** `{ email, code: string /^\d{6}$/, signupTicket: string /^[A-Za-z0-9_-]{43}$/, client: 'web'|'mobile' }`.
- **Ordem:**
  1. Limite `signup-verify:ip:<ip>`: 30 / 15 min.
  2. Contar a tentativa num comando atômico **persistido antes da comparação**: `UPDATE signup_requests SET attempts = attempts + 1 WHERE email_normalized = $1 AND ticket_hash = sha256($ticket) AND consumed_at IS NULL AND expires_at > now() AND attempts < 5 RETURNING id, code_hash, code_version`. Sem linha → erro. Um comprovante errado não consome tentativas do dono.
  3. Comparar o HMAC em tempo constante. Diferente → erro.
  4. Transação:
     - Consumir a pendência (`UPDATE … SET consumed_at = now(), password_hash = NULL WHERE id = $1 AND consumed_at IS NULL RETURNING`). Sem linha → erro.
     - `INSERT users` com `email_verified_at = now()` e `ON CONFLICT DO NOTHING`. Em conflito, 409.
     - Inserir a credencial com o hash da pendência.
     - `issueTokens`.
- **201:** `{ user }`, com cookies (web) ou tokens (mobile).
- **Erros:**

| HTTP | Código | Mensagem |
|---|---|---|
| 400 | `SIGNUP_CODE_INVALID` | "Código inválido ou expirado. Confira o código, peça um novo ou faça o cadastro de novo." (único para código errado, vencido, esgotado ou inexistente, e para comprovante que não é o do último cadastro) |
| 409 | `ACCOUNT_ALREADY_EXISTS` | "Este e-mail já tem uma conta. Entre ou recupere sua senha." (só depois de provar a posse do e-mail) |
| 429 | `RATE_LIMITED` | padrão |

**E5.6 Login:** não precisa checar a verificação, porque o banco garante `email_verified_at NOT NULL`.

**E5.7 Convite: sem mudança de comportamento.**
- Só o link. A verificação acontece no aceite (POST), em `acceptNew` (`users.service.ts:292`) e em `grant` (`:333`).
- O preview (`:276-283`) não grava nada.
- `acceptExisting` exige que o e-mail da conta logada seja o do convite (`:306-307`, 403 `INVITATION_EMAIL_MISMATCH`). Confirmado no código.
- Essas três garantias ganham testes de caracterização (seção 6).

**E5.8 E-mails**
- `SIGNUP_CODE`
  - Assunto: "Código de verificação do GestãoNF". O código não vai no assunto, para não aparecer em notificações.
  - Corpo: "Use o código {123456} para confirmar seu e-mail e criar sua conta no GestãoNF. Ele vale por 15 minutos. Se você não pediu este cadastro, ignore este e-mail."
- `SIGNUP_EXISTING_ACCOUNT`
  - Assunto: "Você já tem uma conta no GestãoNF".
  - Corpo: "Recebemos um pedido de cadastro com este e-mail, mas ele já tem uma conta. Para acessar, entre com sua senha ou use "Esqueci minha senha" na tela de login: {WEB_ORIGIN}. Se não foi você, ignore este e-mail."

**E5.9 Frontend** (`frontend/src/features/auth/`)
- **`AuthScreen`** é dona de `mode: 'login' | 'register' | 'verify' | 'forgot' | 'forgot-sent'` e de `pendingSignup` (`email`, `resendAfterSeconds`, `signupTicket`), definido quando o cadastro responde 202. Fica só em memória, nunca em storage nem na URL. A senha não fica guardada depois que o passo muda.
- Formulários extraídos: `LoginForm`, `RegisterForm`, `SignupCodeForm` e `ForgotPasswordForm`. O layout continua no `AuthScreen`.
- **`RegisterForm`:** os campos de hoje. Ao receber 202, vai para `verify`.
- **`SignupCodeForm`**
  - Título "Confirme seu e-mail".
  - Texto: "Se este e-mail puder ser usado para criar uma conta, você receberá um código de 6 dígitos em instantes. Ele vale por 15 minutos."
  - Campo "Código de verificação": `<input>` com `inputMode="numeric"`, `autocomplete="one-time-code"`, `pattern="\d{6}"` e `maxLength=6`, com `label`. O foco vai para ele ao montar, via `ref`, sem `setTimeout`.
  - Botão "Confirmar e entrar", desabilitado enquanto a requisição está pendente.
  - "Reenviar código" fica desabilitado durante o intervalo e mostra "Reenviar em 0:45". O instante de liberação vem de `resendAfterSeconds`; a contagem é um intervalo com limpeza no cleanup.
  - Confirmação do reenvio, com `aria-live="polite"`: "Enviamos um novo código."
  - "Usar outro e-mail" volta para `register`.
  - Erros: a mensagem do servidor, ligada ao campo. Em sucesso, invalida `['me']`, igual ao login atual (`AuthScreen.tsx:28-31`).
- **API em `client.ts`:** `register(name, email, password)` (retorna `SignupStarted`, com `signupTicket`), `resendSignupCode(email)` e `verifySignup(email, code, signupTicket)`, todas com `retryAuth: false`.
- **Desempenho:** tela leve, sem listas nem animações. Verificação com o build de produção (E6), sem long tasks na interação.

**Logs:**
- `signup_code_sent { signupId }`;
- `signup_existing_notified` (sem dados);
- `signup_code_rejected { reason: 'mismatch'|'no_active' }`;
- `signup_completed { userId }`.

---

### E6. Frontend de produção (Caddy) e cabeçalhos

**E6.1 Dockerfile** (`frontend/Dockerfile`), multi-stage:
- **`dev`:** o comportamento atual, com `npm run dev`.
- **`build`:** `vite build`, com o build arg `VITE_API_URL` **obrigatório** (o build falha sem ele).
- **`production`** (final): `caddy:2-alpine`, com `dist/` e `frontend/Caddyfile`.
- **`compose.yaml`, serviço `web`:**
  - `build.target: ${WEB_BUILD_TARGET:-production}`;
  - `args: VITE_API_URL: ${API_ORIGIN}`;
  - ambiente: `API_ORIGIN`, `STORAGE_ORIGIN`, `WEB_SITE_ADDRESS`, `WEB_HSTS`.
  - O desenvolvimento local continua com `npm run dev -w frontend`, ou com `WEB_BUILD_TARGET=dev`.

**E6.2 Caddyfile**
- **Endereço:** `{$WEB_SITE_ADDRESS::3001}`. O padrão é HTTP na porta 3001 atrás de um TLS externo. Com um domínio, o Caddy emite o certificado: decisão de deploy (D16).
- **Arquivos:** fallback de SPA para `index.html`. `/assets/*` com `Cache-Control: public, max-age=31536000, immutable`; `index.html` com `no-cache`. Compressão zstd/gzip.
- **Variáveis de ambiente:**
  - Falta de `API_ORIGIN` impede a subida do container (checagem no entrypoint).
  - `STORAGE_ORIGIN` vazio retira a origem de storage da CSP: uploads ficam indisponíveis, coerente com o R2 desligado.
  - O valor de `STORAGE_ORIGIN` é a origem exata das URLs assinadas. Com o estilo virtual-hosted do SDK, `https://<R2_BUCKET>.<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`. Confirmar com uma URL real na E6.
- **Cabeçalhos:**

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data: {$STORAGE_ORIGIN}; font-src 'self' data:; connect-src 'self' {$API_ORIGIN} {$STORAGE_ORIGIN}; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Strict-Transport-Security: max-age=31536000   (somente se WEB_HSTS=true)
```

- **Justificativas das fontes:**
  - `data:` em `img-src`: QR do Nero (`NiloPage.tsx:39`);
  - `blob:`: prévias e downloads (`URL.createObjectURL` em perfil, logo e formulário público);
  - storage: upload por XHR (`signed-upload.ts`) e imagens por URL assinada (`UserAvatar`, `CompanyLogo`, `PublicFormView`).
- **`style-src` sem `unsafe-inline`:** os `style` do React e o `cssText` (`nfse-helpers.ts:18`) passam pelo CSSOM. Se o smoke detectar violação de estilo, a única exceção permitida é acrescentar `'unsafe-inline'` em `style-src`, com justificativa registrada. Nenhuma exceção é permitida em `script-src`.
- **`frame-ancestors 'none'`** vale também para `/f/:slug`, porque não há recurso de incorporação.
- **`WEB_HSTS`:** padrão `false`, para não fixar HSTS em `localhost`. Ligado só no deploy com HTTPS confirmado.

**E6.3 Variáveis novas:** `WEB_BUILD_TARGET`, `STORAGE_ORIGIN`, `WEB_SITE_ADDRESS` e `WEB_HSTS`, documentadas em `.env.example`. O build arg `VITE_API_URL` vem de `API_ORIGIN`.

## 4. Dependências e ordem

Ordem: **E1 → E2 → E3 → E4 → E5**. **E6 é independente** e pode entrar em qualquer momento, inclusive em paralelo.

- E2 depende de E1, para que os limites por IP façam sentido em produção.
- E4 depende de E3 (`revokeAllAndBump`) e de E2 (limitador).
- E5 depende de E4 (e-mails de conta, `opaque-token`, módulo `account-access`) e de E2.
- X1 e X2, se aprovadas, entram na E3. X2 é reaproveitada por E4 e E5.

## 5. Segurança

### 5.1 Ameaças tratadas

| Etapa | Ameaça | Mitigação |
|---|---|---|
| E1 | Limites por IP viram globais atrás de proxy | Boot falha sem `TRUST_PROXY` explícito; log `trust_proxy_mismatch` |
| E1 | Mapeamento da API em produção | Swagger desligado |
| E1/E6 | MIME sniffing, clickjacking, vazamento de Referer, downgrade de HTTPS | `nosniff`, `frame-ancestors`, `no-referrer`, HSTS |
| E6 | XSS virando execução de script de terceiros | CSP com `script-src 'self'` |
| E2 | Força bruta e credential stuffing | Limites por IP, IP+e-mail e e-mail |
| E2 | Esgotamento de CPU por scrypt | Throttle antes do scrypt |
| E2 | Enumeração por tempo no login | Scrypt sempre, com hash fictício |
| E2 | Abuso de rotas caras por conta autenticada | Limite por usuário nas rotas de PDF, CSV e XML |
| E3 | Sessão roubada que sobrevive à troca de senha | Versão de autenticação + revogação + checagem em `verifyAccess` e `refresh` |
| E4 | Tomada de conta pela recuperação | Token de 256 bits, 30 min, uso único atômico, substituição, revogação, aviso por e-mail |
| E4 | Link vazado por logs ou Referer | Token no fragmento |
| E4 | Segredo legível no banco | Payload cifrado, limpo ao ser aceito |
| E5 | Enumeração no cadastro | 202 uniforme, e-mail nos dois ramos, scrypt nos dois ramos |
| E5 | Cadastro em nome de terceiros | Sem conta antes do código |
| E5 | Adivinhação do código | 6 dígitos, 5 tentativas, 15 min, reenvio limitado, HMAC com chave fora do banco, comparação em tempo constante |
| E4/E5 | Abuso do envio de e-mails | Throttles por IP e e-mail + teto diário de conta |

### 5.2 Invariantes que não podem regredir

1. O throttle roda **antes** do scrypt e da consulta ao usuário em login, cadastro, redefinição e troca de senha.
2. O login roda o scrypt em todos os ramos e responde com mensagem única.
3. Cadastro e reenvio respondem 202 idênticos para e-mail novo e existente. Os dois ramos rodam o scrypt e enfileiram um e-mail.
4. Nenhuma linha em `users` sem `email_verified_at`, garantido pelo NOT NULL.
5. **Verificação de e-mail no convite só no aceite (POST), nunca no preview nem na abertura do link.**
6. `acceptExisting` exige o mesmo e-mail do convite.
7. Tokens e códigos: só hash no banco; uso único por comando atômico condicional; no máximo um ativo por usuário ou e-mail, garantido por índice parcial.
8. A tentativa de código é persistida antes da comparação.
9. Troca de senha, redefinição e "encerrar sessões" passam por `revokeAllAndBump`. Access token e sessão de versão antiga são recusados.
10. Segredos (código, token, link, senha) nunca vão para log nem para texto puro em `email_messages`. Exceção: `AUTH_DEV_LOG_SECRETS` fora de produção.
11. Preservados: CORS fechado, verificação de Origin nas escritas por cookie, HMAC dos webhooks, limites e logs de `/public/*`.

## 6. Estratégia de testes

Testes de integração com banco real (`createTestDatabase` e `createHttpApp` de `backend/tests/helpers/crm-test-env.ts`). As corridas são testadas com `Promise.all`. Verificação de fechamento por etapa: `npm run backend:test`, `npm run backend:typecheck`, `npm run frontend:typecheck` e `npm run db:check`.

### Testes de caracterização, escritos e verdes ANTES de mexer

- **Antes da E2 (convite e limitador):**
  - preview: 100 por 15 min, e o 101º dá 429;
  - aceite: 20 por 15 min;
  - limitador genérico: o que já existe em `request-throttle.test.ts` continua verde.
- **Antes da E4 (outbox), em `backend/tests/email-outbox-characterization.test.ts`:**
  - mensagem de empresa: enfileirar, despachar com transporte substituído, `ACCEPTED`;
  - chave repetida com conteúdo igual devolve a mesma mensagem; com conteúdo diferente, `EMAIL_KEY_REUSED`;
  - limite diário por empresa;
  - modo teste recusa destinatário externo;
  - convite revogado ou com versão trocada é `CANCELED` sem envio;
  - autor sem vínculo dá `company_access_revoked`;
  - payload do convite limpo ao chegar em `ACCEPTED`;
  - falha transitória vai para `RETRYING`.
- **Antes da E5 (convite):**
  - o preview não grava `email_verified_at`;
  - `acceptNew` grava `email_verified_at`;
  - `acceptExisting` com outro e-mail dá 403 `INVITATION_EMAIL_MISMATCH`;
  - `acceptNew` com e-mail já cadastrado dá 409 `LOGIN_REQUIRED`.

### Por etapa

- **E1**
  - Unitário de `trustProxySetting`: em produção, vazio lança erro e `false` e listas passam. Estende `trust-proxy.test.ts`.
  - HTTP: os cabeçalhos aparecem em 200, 401 e 404.
  - HSTS só em produção com HTTPS.
  - `/docs` e `/docs-json` dão 404 em produção e 200 fora dela.
  - Senha de login com 129 caracteres dá 400.
- **E2**
  - Login: 429 sem chamar o scrypt (espião em `derivePassword` ou num método do serviço).
  - E-mail inexistente também é limitado.
  - Usuário inexistente ou inativo também executa o scrypt (espião).
  - Sucesso zera IP+e-mail.
  - N=40 logins simultâneos do mesmo IP: no máximo 30 passam do limite.
  - Rotas caras: a 21ª chamada de `report-pdf` dá 429, e outro usuário não é afetado.
  - Convite com o limitador novo mantém os números.
  - A migração 0075 aplica limpo.
- **E3**
  - Depois de trocar a senha: access token antigo dá 401, refresh antigo dá 401, o dispositivo atual continua funcionando e `ver` foi incrementado.
  - Senha atual errada dá 400 sem trocar nada.
  - Duas trocas simultâneas: uma conclui e a outra recebe 409, sem estado parcial.
  - Corrida entre refresh e `revoke-others`: depois do commit, nenhuma sessão de versão antiga renova.
  - `revoke-others` derruba outro "dispositivo" (outro jar de cookies) e mantém o atual.
  - Token sem `ver` dá 401.
- **E4**
  - Pedido de redefinição: 202 idêntico para e-mail existente, inexistente e inativo; só o existente gera token e e-mail.
  - Novo pedido substitui o token anterior.
  - Dois `confirm` simultâneos com o mesmo token: um 200 e um 410.
  - Token vencido dá 410.
  - Depois da redefinição: sessões revogadas, versão incrementada, contador `login:email` zerado, `PASSWORD_CHANGED` enfileirado.
  - Despachante cancela `PASSWORD_RESET` de token consumido ou substituído.
  - Payload cifrado limpo em `ACCEPTED`.
  - Mensagens de conta não exigem empresa; o teto diário dá 503.
  - Modo teste pula destinatário não permitido sem mudar a resposta.
  - `AUTH_DEV_LOG_SECRETS=true` com `NODE_ENV=production` derruba o boot.
- **E5**
  - Cadastro: 202 com corpo idêntico para e-mail novo e existente; scrypt executado nos dois (espião); e-mail correto em cada ramo.
  - Nenhuma linha em `users` antes do `verify`.
  - Código certo cria usuário verificado + credencial + sessão.
  - Seis tentativas erradas: a 6ª dá `SIGNUP_CODE_INVALID` mesmo com o código certo.
  - Reenvio invalida o código anterior.
  - Intervalo de 60 s e 5 envios por hora.
  - Dois `verify` simultâneos corretos: um 201 e um 400.
  - Pré-sequestro: um cadastro posterior do mesmo e-mail com outra senha não permite confirmar a pendência com o comprovante anterior (C-E5.1).
  - Usuário criado por convite no meio do caminho: 409 `ACCOUNT_ALREADY_EXISTS`.
  - Migração: backfill + NOT NULL sem falha; `users` sem `email_verified_at` é recusado.
  - Limpeza remove pendências vencidas.
- **Frontend (E3 a E6)**
  - Playwright, recriando o diretório configurado em `frontend/playwright.config.ts`:
    - cadastro → código → entra;
    - reenvio com contagem regressiva;
    - "Esqueci minha senha" → `/redefinir-senha#token` → login;
    - troca de senha e "encerrar sessões" em Meu Perfil;
    - teclado (Tab, Enter, Esc no diálogo);
    - clique duplo nos botões de envio não gera duas requisições.
- **E6**
  - Smoke Playwright contra o container Caddy: login, cadastro, telas principais, upload de avatar (com R2 de desenvolvimento). Falha diante de qualquer evento `securitypolicyviolation` ou erro de CSP no console.
  - Conferir os cabeçalhos e o cache de `/assets` e `index.html`.
  - Rota profunda recarregada (por exemplo `/relatorios/x`) devolve o SPA.
  - **Manual:** PDF da NFS-e em nova aba, QR do Nero, download de CSV e PDF.

## 7. Riscos, pré-requisitos de go-live e critérios de aceite

### 7.1 Riscos

| Risco | Mitigação |
|---|---|
| Regressão na outbox de e-mail, cuja suíte foi apagada | Caracterização antes da E4 |
| CSP quebrando blob, PDF em nova aba ou upload | Smoke automatizado + roteiro manual; exceção só em `style-src` |
| Vítima bloqueada pelo limite por e-mail (50 por hora) sob ataque distribuído | Saída pela redefinição, que zera o contador; log `rate_limited` com escopo `login:email` |
| Cadastro impossível em produção sem domínio no Resend | Pré-requisito de go-live; modo teste para validar antes |
| `NODE_ENV` com padrão `development` no compose | Item do checklist de go-live; todas as regras de produção dependem dele |
| Mudança de contrato de `/auth/register` (não emite mais tokens) | Frontend atualizado na mesma etapa; não há app mobile publicado |
| Numeração de migrações colidindo com outras funcionalidades | Gerar no momento da etapa e rodar `db:check` |

### 7.2 Pré-requisitos de go-live (não bloqueiam a implementação)

1. Domínio verificado no Resend, com `RESEND_TEST_MODE=false`, `RESEND_FROM` no domínio próprio e webhook configurado. `EMAIL_PAYLOAD_ENCRYPTION_KEY` (32 bytes em base64) e `EMAIL_PAYLOAD_ENCRYPTION_KEY_ID` definidas na API e no worker; `WEB_ORIGIN` em HTTPS. Com e-mails ativos em produção, a API e o worker não sobem sem elas (C-E4.1). `EMAIL_ACCOUNT_DAILY_LIMIT` revisado para o volume esperado.
2. `NODE_ENV=production` na API e no worker.
3. Hospedagem definida → `TRUST_PROXY` com os IPs/CIDRs reais do proxy, ou `false` com exposição direta.
4. TLS: terminado no Caddy (`WEB_SITE_ADDRESS` com o domínio) ou na plataforma. `WEB_HSTS=true` só com HTTPS confirmado.
5. `API_ORIGIN` e `WEB_ORIGIN` em HTTPS; `STORAGE_ORIGIN` conferido; CORS do R2 de produção (`infra/r2/cors.production.example.json`).
6. `AUTH_DEV_LOG_SECRETS` ausente ou `false`.
7. Migrações 0076 a 0080 aplicadas (backup antes da 0079).
8. Roteiro manual executado: cadastro, redefinição, troca de senha, encerrar sessões, convite novo e existente, PDF, upload.

### 7.3 Critérios de aceite

- **E1**
  - Boot de produção sem `TRUST_PROXY` falha com a mensagem definida.
  - `/docs` dá 404 em produção.
  - Os cabeçalhos da tabela de E1.3 aparecem em todas as respostas.
  - Os testes de E1 passam.
- **E2**
  - Os limites da seção E2 valem com os números definidos.
  - O scrypt nunca roda depois de um 429.
  - O login executa o scrypt para usuário inexistente.
  - `invitation_request_limits` não existe e os convites mantêm os limites.
  - As rotas caras respondem 429 acima do teto, só para aquele usuário.
- **E3**
  - Depois de trocar a senha ou encerrar sessões, nenhum token ou sessão antiga funciona e o dispositivo atual segue logado.
  - A seção "Segurança" funciona por teclado e anuncia os resultados.
- **E4**
  - Redefinição ponta a ponta com o e-mail de teste de Pedro.
  - Resposta uniforme no pedido.
  - Token de uso único sob concorrência.
  - Sessões revogadas.
  - Nenhum segredo em texto puro em `email_messages` nem nos logs.
  - A caracterização da outbox continua verde.
- **E5**
  - A conta só existe depois do código.
  - Resposta de cadastro idêntica para e-mail novo e existente.
  - Os controles de E5.2 são comprovados por teste.
  - Pré-sequestro: um cadastro posterior do mesmo e-mail com outra senha não permite confirmar a pendência com o comprovante anterior (C-E5.1).
  - `users.email_verified_at` é NOT NULL e nenhum usuário existente fica sem acesso.
  - Convite sem código, com a verificação só no aceite.
- **E6**
  - O container `production` serve o build com a CSP e os cabeçalhos definidos.
  - O smoke não registra nenhuma violação de CSP.
  - O roteiro manual de PDF, QR e upload passa.
  - O desenvolvimento local continua com `npm run dev`.

### 7.4 ADRs sugeridos (registrar ao implementar)

1. **E-mails de conta na mesma outbox.**
   - Alternativas: outbox separada (duplicaria lease, retentativas, idempotência e webhook) ou só a outbox atual com empresa obrigatória (não atende).
   - Consequência: CHECKs por finalidade e `sensitive_ref` sem FK.
2. **Cadastro em dois passos com pendência fora de `users`.**
   - Alternativas: criar o usuário não verificado (mantém o pré-sequestro de conta e conflita com o convite) ou definir a senha pelo link (muda a experiência).
   - Consequência: tabela `signup_requests` e e-mail verificado NOT NULL.
3. **Caddy para servir o frontend**, com CSP montada por variáveis de ambiente.
