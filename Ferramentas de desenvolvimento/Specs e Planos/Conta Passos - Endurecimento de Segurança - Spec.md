# Conta Passos - Endurecimento de Segurança - Spec

**Projeto:** Conta Passos · **Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (main, base e359269)
**Origem:** auditoria do Codex de 10/12/2026 mais achados verificados no código em 12/12/2026
**Escopo técnico:** backend (Fastify, Prisma, Redis), frontend (Next.js 16, React 19, Tailwind 4); o worker Python (`workers/notifications`), sem uso, é removido (D22)
**Estado:** desenho aprovado pelo Pedro em 12/12/2026; esta Spec aguarda aprovação. Emendas E1 a E7 de 14/12/2026 (Plan 2); a E3 (R2.16) foi confirmada pelo Pedro em 14/12/2026. Emenda E8 de 14/12/2026 (Plan 3, D12 e R5.2: regras de presença só no servidor HTTP), confirmada pelo Pedro em 14/12/2026. Emenda E9 de 14/12/2026 (sem MFA para nenhum perfil; o Plan 4 fica só com a política de senha), confirmada pelo Pedro em 14/12/2026 (ver D14). Emenda E10 de 14/12/2026 (confirmação da senha no cadastro, só no frontend), confirmada pelo Pedro em 14/12/2026 (ver R7.2a).

## 1. Contexto e objetivo

A auditoria e a verificação no código acharam falhas que se reforçam umas às outras:

- **Rate limit contornável.** A chave do login muda se o campo `cpf` variar (`BackEnd/src/services/http-rate-limit.service.ts:156`). A política é escolhida por substring da URL (`:64-105`). Nenhuma chave usa o IP. Um visitante anônimo ganha identidade nova só descartando o cookie `cp_rl_sid`. O hook em `BackEnd/src/app.ts:123-125` apaga os `config.rateLimit` declarados nas rotas, que aparentam proteção mas não protegem. Hoje existem password spraying sem limite, enumeração ilimitada de CPF e DoS de bloqueio contra a vítima.
- **Upload admin aceita qualquer conteúdo.** O mimetype vem do multipart e não é validado (`BackEnd/src/modules/uploads/uploads.routes.ts:86,133`). O proxy `/api/uploads/file/*` devolve o Content-Type gravado, com cache público de 1 ano. Ele é servido também pela origem do site (`frontEnd/next.config.mjs`, rewrite de `/api`), o que permite XSS armazenado e escalada de organizador (AdminAccess) para DEV. A URL assinada não tem limite de tamanho, e a confirmação não verifica o objeto.
- **Dependências vulneráveis.** O Next 16.1.6 tem RCE sem autenticação no Image Optimization com AVIF, e o projeto ativa `image/avif`. Há também jsPDF, a família fastify (busboy, find-my-way, proxy-addr, fast-uri), sharp 0.34, bull-board 7 (via @fastify/static), Zod 3 no backend e, no worker, msgpack, pydantic-settings e semver.
- **Contas privilegiadas protegidas só por senha fraca.** Senha mínima de 6 no cadastro e seed com senha fixa de admin. O MFA foi considerado e recusado (E9, D14); a proteção vem da senha forte, do `authThrottle` e dos controles existentes.
- **Oráculos de enumeração.** `/auth/verificar-cpf`, `/auth/verificar-senha` (confirma email e senha), `/auth/login-cpf` e `/enriquecimento/cpf-conta` não têm consumidor no frontend atual. O `/auth/login` responde mais rápido para email inexistente.
- **Configuração insegura possível em produção.** `COOKIE_SECURE` tem default false, `RATE_LIMIT_MODE=disabled` e o gateway mock são aceitos em produção, e o handler global devolve `error.message` em erros 500.
- **Endurecimento:** security events apagados após 14 dias, CSP com `'unsafe-inline'` sem decisão registrada, RLS sem separação por atleta (ADR-017) e ausência de verificação automatizada de dependências, segredos e autorização.

**Objetivo:** fechar esses vetores com mudanças proporcionais, verificáveis e compatíveis com usuários e sessões existentes. Tudo se organiza em frentes independentes, entregues em 4 Plans.

## 2. Escopo

### 2.1 Dentro do escopo
- F0, checklist operacional (sem código).
- F1, dependências, incluindo a migração do backend para Zod 4.
- F2, rate limit em camadas e controle de falhas de autenticação.
- F3, uploads e entrega de arquivos.
- F4, superfície de autenticação: endpoints sem consumidor, timing do login, seed.
- F5, configuração segura em produção e respostas de erro.
- F6, verificação local contínua (dependências, segredos, autorização), retenção de security events e decisões registradas (ADRs).
- F7, política de senha.

### 2.2 Fora do escopo
- Limitadores de saída de Resend e Mercado Pago (`BackEnd/src/lib/rate-limiters.ts`): decisão já tomada pelo Pedro.
- MFA ou 2FA para qualquer perfil (ADMIN, DEV, AdminAccess, colaborador de PDV, atleta): recusado pelo Pedro (E9, D14).
- Passkeys/WebAuthn.
- RLS por atleta no PostgreSQL (rejeitada no ADR-017; ver D16).
- Spraying distribuído por botnet (exigiria CAPTCHA ou checagem de senhas vazadas): risco residual registrado.
- Servir arquivos públicos por domínio separado sem cookies: recomendação futura (D9).
- CSP com nonce no frontend: risco aceito e documentado (D15).
- CI no GitHub e Dependabot: recusados pelo Pedro; substituídos por scripts locais (D17).
- Troca forçada de senhas existentes.
- Reescrita do histórico git para remover as credenciais R2 antigas: a troca das credenciais resolve.

## 3. Decisões

| ID | Decisão | Motivo |
|---|---|---|
| D1 | São 4 Plans, na ordem: checklist operacional, Plan 1 (Dependências), Plan 2 (Rate limit), Plan 3 (Uploads, autenticação e configuração), Plan 4 (Senha). | Decisão do Pedro. O Plan 1 fecha o RCE e o DoS mais urgentes. |
| D2 | O Plan 1 tem uma etapa urgente publicável sozinha (tudo menos Zod) e uma etapa final com o Zod 4 no backend. | A migração do Zod toca 48 arquivos e não pode atrasar a correção do RCE. |
| D3 | O rate limit passa a ser um avaliador próprio, em `preValidation`, que consome vários baldes por requisição num único script Lua. O `@fastify/rate-limit` sai. | Uma chave única não exige "ator E IP E conta"; dois mecanismos paralelos teriam cabeçalhos e métricas divergentes. O store resiliente atual é reaproveitado. |
| D4 | A política é escolhida por `METHOD + request.routeOptions.url` numa tabela central, com famílias por prefixo do padrão da rota. A validação no `onReady` impede subir com entrada órfã, rota de `/api/auth` sem política explícita ou `config.rateLimit` declarado. | Elimina o casamento por substring e o código enganoso, e transforma a regra numa fitness function. |
| D5 | Cada **entrada da tabela de rotas** declara explicitamente os campos do corpo usados como sujeito (`subjectFields`), normalizados com as mesmas funções do handler. Rota sem declaração não tem balde de sujeito. Campo declarado ausente, vazio depois da normalização ou que não seja texto não gera balde (E4). | Fecha o bypass do campo `cpf` no login. Declarar por política faria rotas da mesma política sem o campo (por exemplo `/account-proof/verify`, cujo token vem de cookie) compartilharem um balde global `missing`, que viraria DoS. |
| D6 | A camada de IP vale para as origens `proxy` e `direct`. Em `proxy` (segredo válido mais `x-cp-client-ip` válido) o IP é o do cliente repassado pela Vercel. Em `direct`, o IP é o `X-Real-Ip` escrito pela borda da Railway, que sobrescreve o valor enviado pelo cliente. Sem `X-Real-Ip` (dev local, testes, healthcheck, rede privada), usa-se `request.ip` por hops (D23). Chamadas `internal` do servidor Next (segredo válido mais `x-cp-internal-call: 1`) pulam a camada. O IP escolhido é regravado no XFF no primeiro `onRequest`, para que todo consumidor de `request.ip` veja o mesmo valor. | Correção de 14/12: os 46.151.194.x e 152.233.x são nós da CDN da borda da Railway em São Paulo, não da Vercel. A Railway envia `X-Forwarded-For: <cliente>, <nó CDN>` e `X-Real-Ip: <cliente>`, e o número de hops não é fixo. Com hops=1, 737 de 762 sessões em 24 h gravaram IP de CDN. |
| D7 | Falhas de autenticação são controladas por um `authThrottle` chamado no handler antes do bcrypt, com chaves no par (conta, IP), na conta e no IP. O bloqueio da conta trava só o método senha. Google e "Esqueci minha senha" continuam funcionando, e o reset bem-sucedido zera o contador. `verificar` **reserva** atomicamente uma tentativa nos baldes (Lua de checar e incrementar). Assim, N tentativas em paralelo não passam todas antes do primeiro registro (E5). | Contém força bruta e spraying sem permitir que um atacante bloqueie a vítima. A resposta não denuncia se a conta existe. |
| D8 | Com o Redis fora, o comportamento continua fail-open para a memória local por instância, com log de transição, métrica e resumo na subida. | Fail-closed derrubaria o login. Com duas instâncias, o limite efetivo pode dobrar, o que é aceitável. |
| D9 | Os arquivos continuam saindo pelo proxy da API, endurecido: allowlist de Content-Type, `attachment` para o resto, `nosniff`, CSP `default-src 'none'; sandbox`. Domínio separado fica como recomendação futura. | É a menor mudança que fecha o XSS armazenado. |
| D10 | Imagens são validadas por `file-type` (jpeg, png, webp), decodificadas com `sharp` e `limitInputPixels`, e sempre gravadas em webp. Vídeo mp4, webm ou mov até 200 MB vai por URL assinada com `ContentLength` assinado e verificação no confirm. Não há PDF. | Decisão do Pedro. Segue o padrão do avatar e do bug-report (`avatar.service.ts:92`, `bug-reports.service.ts:51`) e do presskit (`presskit.validation.ts:64`). |
| D11 | Os endpoints sem consumidor respondem 410 neste ciclo e são removidos no ciclo seguinte. | Ninguém os usa (confirmado pelo Pedro). O 410 dá um ciclo de convivência para abas antigas. |
| D12 | Uma nova env `APP_ENV` (`production` ou `homolog`, default `production`). Com `NODE_ENV=production` e `APP_ENV=production`, ficam proibidos `RATE_LIMIT_MODE=disabled` e `PAYMENT_GATEWAY=mock` em todo processo, e o servidor HTTP passa a exigir `PROXY_CLIENT_IP_SECRET` e `RATE_LIMIT_REDIS_URL` (E8). Em `homolog` esses afrouxamentos são permitidos, com aviso na subida. O cookie fica `Secure` sempre que `NODE_ENV=production`. | A homologação (contapassosv2) roda com `NODE_ENV=production` e mock. A trava não pode derrubá-la. As duas envs de presença só são usadas pelo Backend; exigi-las dos Workers e do WhatsApp Worker espalharia o segredo do proxy sem necessidade. |
| D13 | Toda senha nova ou trocada tem no mínimo 10 caracteres, com pelo menos uma letra e um número, e no máximo 72 bytes em UTF-8. Nenhuma senha atual é invalidada. O login aceita qualquer senha não vazia. | Decisão do Pedro. Alinha o cadastro ao reset, que já é assim (`auth.routes.ts:1075-1079`). O bcrypt ignora o que passa de 72 bytes. |
| D14 | (Emenda E9, confirmada pelo Pedro em 14/12/2026.) **Não haverá MFA/2FA** para ADMIN, DEV, AdminAccess nem qualquer outro perfil. A decisão anterior (TOTP com códigos de recuperação e rollout por `ADMIN_MFA_MODE`) foi retirada, com as regras R7.4 a R7.25, O7, `ADMIN_MFA_MODE`, as respostas e mensagens de MFA e o escopo `mfa` do `authThrottle`. **Risco aceito:** contas privilegiadas ficam protegidas só por senha forte (F7.1), pelo `authThrottle` (F2.6), pelo seed sem senha fixa (R4.5), pela revisão das contas privilegiadas (O4) e pelos eventos de segurança e alertas existentes. Uma senha vazada ou reutilizada dá acesso ao painel. | Decisão do Pedro: "isso vai me dar dor de cabeça, minha cliente é muito leiga". O custo de suporte (celular perdido, códigos de recuperação, cadastro) supera o ganho para o porte atual. |
| D15 | O CSP do frontend mantém `'unsafe-inline'` em `script-src`, como risco aceito e registrado em ADR curto. | Não há script inline próprio (os inline vêm do Next). Usar nonce forçaria renderização dinâmica em todas as páginas. A principal fonte de injeção (upload) é fechada em F3. |
| D16 | Não haverá RLS por atleta. O ADR-017 ganha uma seção de controle compensatório: a suíte local de autorização/IDOR. | O ADR-017 já rejeitou RLS por usuário (triggers de capacidade, réplica). O backend é a fronteira de autorização. |
| D17 | Sem CI no GitHub e sem Dependabot. Entram scripts locais: `npm run security:check` (audit com allowlist que expira, gitleaks opcional) e a suíte de autorização no Docker de teste existente. | Decisão do Pedro. |
| D18 | Security events passam a ser retidos por 90 dias, com uma linha própria na seção 11 da Política de Privacidade. A Política não exige novo aceite. | A Política não tem versão de aceite (só os Termos, `legal-version.js`), e a cláusula atual de "logs técnicos de 7 a 30 dias" não cobriria 90 dias. |
| D19 | O handler global responde mensagem genérica com `requestId` em erros 5xx e mantém a mensagem em 4xx. | Para de vazar detalhes internos sem quebrar as mensagens de domínio, que são 4xx. |
| D20 | O seed exige `SEED_ADMIN_PASSWORD` (sem default) e só roda contra banco local. | Elimina a senha fixa versionada em `BackEnd/prisma/seed.ts:9`. |
| D21 | O 410 das quatro rotas sem consumidor (R4.1) e a limpeza do `useCpfLookup` (R4.3) entram no Plan 2. A remoção definitiva (R4.2) fica para o ciclo seguinte. | O Plan 2 sai antes do Plan 3. Desligar as rotas é mais simples e seguro do que dar throttle provisório a endpoints que vão morrer. |
| D22 | O worker Python `workers/notifications/` é removido em vez de atualizado. | Confirmado sem uso pelo Pedro e pelo código: um único commit (18/05/2026), fila `notificacoes` consumida pelo worker Node, nada o inicia, e o ADR-017 registra que não roda em produção. |
| D23 | `TRUST_PROXY_HOPS` mantém a semântica de hops (hop 0 = socket; o IP é a entrada de índice `hops` a partir da direita do XFF), implementada pela função `confiancaDeProxy`, porque o Fastify ≥ 5.12.1 trata número como fail-closed. Não se adota allowlist de CIDR do edge. A telemetria `[proxy-peer]` fica em observação; reavaliar a allowlist depois de semanas sem `classe=publica`, se a topologia continuar a mesma. A partir da Etapa 1 do Plan 2, `TRUST_PROXY_HOPS` só decide o IP quando falta `X-Real-Ip` (D6). Hops=2 foi rejeitado porque a Railway não fixa o número de saltos. | O Railway não publica faixa estável do edge; pinar o Fastify ≤ 5.12.0 manteria advisories altas. Mantém em produção o comportamento atual. |
| D24 | O Redis do rate limit fica na mesma região do Backend (Redis dedicado na Railway, us-east4, rede privada) e é usado só pelo rate limit e pelas métricas dele. O cliente separa o prazo de handshake (2000 ms, fixo) do orçamento por requisição (`RATE_LIMIT_REDIS_TIMEOUT_MS`, aplicado no store) e usa `family: 0`. O BullMQ e o cache continuam no Upstash. | Com o Upstash em SP e o Backend na Virgínia, o AUTH passava de 200 ms e o ioredis reconectava em loop. O rate limit operava quase sempre em fallback local desde 12/12 (protótipo de 14/12). Não há região da Railway na América do Sul. Aprovado pelo Pedro em 14/12/2026, só para o rate limit; levar filas e cache para a mesma região fica como avaliação futura, com migração própria. |
| D25 | Não existe allowlist de IP no rate limit. `RATE_LIMIT_BYPASS_IPS` foi removida do Railway (14/12/2026). O teste de carga usa só `x-test-actor` com `NODE_ENV=test`. | A variável estava morta desde 27/07/2026, e o IP do Pedro é dinâmico. |
| D26 | O ban de IP passa a ser um snapshot em memória dos bans ativos, recarregado a cada 30 s e logo após banir ou revogar no `/dev`, sem I/O por requisição. | Com IPs reais, o cache por IP erraria quase sempre e pagaria Redis entre regiões mais uma query por IP novo. |

## 4. Requisitos por frente

### F0. Checklist operacional (Pedro, sem código)

| # | Item | Quando |
|---|---|---|
| O1 | **Credenciais R2.** Criar um token novo restrito aos buckets usados (público e privado), atualizar no Railway as variáveis de credencial R2 dos serviços Backend e Workers, revogar o token antigo no Cloudflare e consultar o log de auditoria do Cloudflare para ver uso do token antigo. Apagar ou atualizar o arquivo local `BackEnd/.env.main`. O repositório é privado e nunca foi compartilhado: a troca é recomendada, sem urgência extrema. | Antes do Plan 1, ou junto dele |
| O2 | **Envs do Railway (produção), conferir e anotar:** `NODE_ENV=production`; `COOKIE_SECURE=true`; `RATE_LIMIT_MODE=enforce`; `RATE_LIMIT_REDIS_URL` definido e alcançável; `RATE_LIMIT_KEY_SECRET` definido e diferente dos segredos JWT; o conteúdo de `RATE_LIMIT_POLICY_OVERRIDES_JSON` (para conversão ao formato novo, ver C3); `PROXY_CLIENT_IP_SECRET` definido e igual ao da Vercel (ambiente Production); `TRUST_PROXY_HOPS=1`; `PAYMENT_GATEWAY=mercadopago`; o valor de `R2_PUBLIC_BASE_URL`; `AUTH_FLOW_ENCRYPTION_KEYS` definido; o número de instâncias do Backend. Depois do deploy da Etapa 2 do Plan 1, conferir os logs `[proxy-peer]` (D23). Remover `RATE_LIMIT_BYPASS_IPS` do Backend (D25). Informar o host de `BACKEND_URL` no serviço Backend (só o host). **Conferido em 14/12/2026:** variável removida; `BACKEND_URL` aponta para `api.contapassos.com.br`; sem override; 2 réplicas. | Antes do Plan 2 |
| O3 | **Homologação (contapassosv2):** conferir as envs no Railway e na Vercel e definir `APP_ENV=homolog` no backend da homologação. | **Antes do deploy do Plan 3** |
| O4 | **Admin do seed:** verificar em produção se `admin@contapassos.com.br` existe e se ainda usa a senha do seed, por comparação de hash num script, sem imprimir segredo. Se usar, trocar a senha ou desativar a conta. Revisar a lista de contas ADMIN, DEV e AdminAccess ATIVO e remover as desnecessárias. | Antes do Plan 3 |
| O5 | **Bucket:** rodar o script de auditoria de F3 (somente leitura) contra produção. Remover manualmente os objetos suspeitos e, se algum tiver sido servido, limpar o cache da Vercel. | Depois do deploy do Plan 3 |
| O6 | (Retirado pela E9: sem MFA, o Plan 4 não tem migration.) | |
| O7 | (Retirado pela E9: não haverá MFA.) | |
| O8 | **Pós-deploy da Etapa 3 do Plan 2:** no `/dev/performance`, conferir `redisAvailable=true`, a proporção de origens (`direct:x-real-ip`, `proxy`, `internal`) e as métricas "bloquearia" por política e dimensão. Para a visão das duas réplicas, usar o relatório de `scripts/rate-limit-metricas.mjs`. Depois de **7 dias**, decidir por override a passagem da dimensão `ip` da auth e do escopo `ip` do `authThrottle` para `enforce`. Depois de **cerca de 2 semanas**, decidir as dimensões de IP fora da auth. | Plan 2 |
| O9 | **Política de Privacidade:** revisar o texto novo da seção 11 (F6) antes da publicação. | Plan 3 |
| O10 | **gitleaks:** instalar localmente (opcional) e rodar uma varredura do histórico inteiro, uma vez. | Plan 3 |
| O11 | **Redis do rate limit na região do Backend (D24):** criar um Redis na Railway, ambiente production, região us-east4. Apontar `RATE_LIMIT_REDIS_URL` do Backend e dos Workers para a URL privada dele, sem mexer em `REDIS_URL` nem em `BULLMQ_REDIS_URL`. Aceite em 1 h: `redis.latencia.p95` abaixo de 20 ms; zero reconexões; fallback por `timeout` e `nao-conectado` abaixo de 0,1% das verificações; nenhum log `[RateLimitRedis]`. | Depois da Etapa 1 do Plan 2 e antes da Etapa 3 |

**Aceite F0:** cada item marcado pelo Pedro, com data. Os itens O2 e O3 são pré-requisito dos deploys indicados.

### F1. Dependências (Plan 1)

**Etapa urgente (publicável sozinha):**

- R1.1. **Frontend:** `next` na versão 16.5.x que corrige todos os avisos críticos e altos listados pelo `npm audit --omit=dev` (pelo menos 16.5.1). `jspdf` na versão corrigida. Transitivas (`dompurify`, `postcss`, `sharp` via next) resolvidas. Os avisos de `zod` no frontend também.
- R1.2. **Backend:** `fastify` na versão 5.x que corrige os avisos (pelo menos 5.12.5); `@fastify/multipart` numa versão que traga `@fastify/busboy` ≥ 3.2.2; `sharp` ≥ 0.35.6; `@bull-board/api`, `@bull-board/fastify` e `@bull-board/express` na 9.x corrigida; transitivas (`proxy-addr`, `find-my-way`, `fast-uri`, `fast-xml-parser`, `@aws-sdk/xml-builder`, `body-parser`, `brace-expansion`) resolvidas com atualização dos pais ou `overrides` do npm, com justificativa para cada override.
- R1.3. **Worker Python:** a pasta `workers/notifications/` é removida (D22). A documentação viva passa a indicar que a fila `notificacoes` é consumida pelo worker Node.
- R1.4. **Uso das APIs:** conferir as quebras de API nos pontos de uso. Para o sharp: avatar, bug-reports e uploads. Para o bull-board: `BackEnd/src/app.ts:21-23` (rota do painel e proteção existente). Para o Next: `frontEnd/src/proxy.ts`, `next.config.mjs` (images, rewrites, redirects). Para o jsPDF: os geradores de PDF do admin financeiro e da prestação de contas.

**Etapa final (Zod 4 no backend):**

- R1.5. `zod` no backend passa à 4.x corrigida (pelo menos 4.6.7). Ajustes: `error.errors` vira `error.issues`; usos de `ZodIssueCode`, `.flatten()` e `.format()`; refinamentos e `superRefine` de `BackEnd/src/config/env.ts`.
- R1.6. **Contrato de erro de validação preservado:** toda resposta com `details` de validação continua sendo um array de `{ message, path, code }`. O frontend lê `details[0].message` (`frontEnd/src/app/cadastro/page.tsx:291`, `atleta/perfil/page.tsx:294`, `admin/eventos/[id]/editar/page.tsx:210`). O handler global (`app.ts:443-448`) passa a enviar `details` nesse mesmo formato de array, por um helper único.

**Aceite F1:**
- (a) `npm audit --omit=dev` sem aviso alto ou crítico no BackEnd e no frontEnd, salvo entradas na allowlist de F6, com motivo e expiração.
- (b) A pasta `workers/notifications/` não existe mais e nenhum código, script ou compose a referencia.
- (c) `npm run build` e typecheck verdes nos dois apps; `npm test` verde no backend e no frontend.
- (d) Smoke manual: home e página de evento com imagens (next/image), upload de imagem de evento, painel de filas, geração de um PDF financeiro e login.
- (e) Na etapa Zod: os testes que cobrem respostas 400 continuam encontrando `details[0].message`.

### F2. Rate limit (Plan 2)

#### F2.1 Avaliador multi-balde
- R2.1. Novo avaliador em `preValidation`, depois da identificação do ator (`ensureRateLimitIdentity`, que é mantida). Para a política da requisição, ele monta a lista de baldes ativos (dimensões `actor`, `ip`, `subject` e, nas políticas atuais por recurso, `order`, `payment`, `event` e `provider`) e os incrementa num único script Lua: INCR em cada chave, PEXPIRE quando o valor é 1, PTTL de volta. É uma única ida ao Redis.
- R2.2. Chave: `cp:rl:v3:{policyId}:{dimensão}:{HMAC(valor)}`, com o HMAC atual (`RATE_LIMIT_KEY_SECRET` com fallback). O namespace `v3` descarta os contadores antigos.
- R2.3. A janela é fixa, como hoje. Se algum balde em `enforce` passar do `max`, a resposta é 429 (contrato C2), com `retryAfterSeconds` igual ao maior TTL entre os baldes estourados. A resposta não informa qual dimensão estourou. Baldes em `observe` contam e registram "bloquearia", mas não bloqueiam.
- R2.4. A memória local e o circuito de `BackEnd/src/lib/resilient-rate-limit-store.ts` passam a operar sobre a lista de chaves, com a mesma semântica de fail-open (D8), o mesmo timeout e a mesma abertura do circuito. O store oferece quatro operações sobre listas de chaves: incrementar (avaliador), reservar se abaixo do limite (`authThrottle`), decrementar e apagar. Cada uma é um único Lua e tem equivalente local.
- R2.5. Sai o registro do `@fastify/rate-limit` em `app.ts:127-147` e a dependência do `package.json`. O teste da rota `/api/test-support/rate-limit` é mantido, adaptado ao avaliador.

#### F2.2 Seleção de política
- R2.6. Tabela central em `http-rate-limit.service.ts` (ou num módulo vizinho de políticas), com chave `"METHOD /api/padrão/da/rota"` igual a `request.routeOptions.url`, e valor igual ao id da política. As famílias por prefixo do padrão (`/api/admin`, `/api/dev`, `/api/presskit`, `/api/webhooks`) vêm depois das entradas exatas. Sem casamento sobre `request.url`.
- R2.7. **Rota sem entrada:** mutação vai para `defaultMutation`; GET vai para `defaultRead` (só `observe`, ver tabela). Requisição sem rota (404) vai para `defaultRead` ou `defaultMutation` conforme o método.
- R2.8. **Validação no `onReady`**, com a aplicação falhando ao subir quando houver: (a) entrada da tabela sem rota registrada; (b) rota registrada com `config.rateLimit`; (c) rota sob `/api/auth` sem entrada explícita. A lista de rotas vem de um hook `onRoute` que só coleta (o hook atual de `app.ts:123-125` é removido). `HEAD` usa a entrada de `GET`, e `OPTIONS` não é avaliado. Uma entrada explícita pode apontar para `defaultRead` ou `defaultMutation`, como em `GET /api/auth/me` e `POST /api/auth/logout`, e isso satisfaz (c). Uma política sem nenhuma rota no inventário é removida e listada no fechamento do Plan.
- R2.9. Todos os `config.rateLimit` existentes são removidos. Hoje estão em `auth.routes.ts`, `enriquecimento.routes.ts`, `bug-reports.routes.ts`, `meta-tracking.routes.ts`, `filas.routes.ts`, `cortesia.routes.ts`, `inscricoes.routes.ts:1123`, `meia-entrada.routes.ts:61`, `pedidos.routes.ts`, `selecao.routes.ts`, `webhooks.routes.ts`, `whatsapp-webhook.routes.ts:65` (`rateLimit: false`), `lotes-events.service.ts:61`, `meta-integrations.routes.ts:43-44` e o arquivo legado não registrado `esqueci-senha-cpf.legacy.routes.ts`. Para cada um, o Plan registra se o limite migra para uma entrada da tabela (política existente ou nova) ou se cai, com motivo. Isenções viram entrada explícita na tabela. O webhook do WhatsApp, isento até o Plan 2, passa por decisão ao teto por provedor da política `webhook`.
- R2.10. Saem as envs `FORGOT_RATE_LIMIT_MAX`, `FORGOT_RATE_LIMIT_WINDOW_MIN`, `RESET_RATE_LIMIT_MAX` e `RESET_RATE_LIMIT_WINDOW_MIN` de `env.ts:151-154` e todas as referências a elas.

#### F2.3 Sujeito
- R2.11. Cada entrada da tabela com dimensão `subject` declara `subjectFields`, por exemplo `['email']`, `['email', 'cpf']`, `['token']` ou `['flowToken']`. Cada campo vira um balde próprio. A normalização usa as mesmas funções dos handlers (`normalizeEmail`, `normalizeCpf`); token e flowToken passam por `trim`. Campo declarado ausente, vazio depois da normalização ou que não seja texto não gera balde. Quando o campo é obrigatório, o schema do handler já devolve 400, e os baldes de ator e de IP continuam valendo. Campos não declarados são ignorados. Rota sem `subjectFields` não tem balde de sujeito. A função `normalizedSubject` atual é removida.

#### F2.4 Origem do IP
- R2.12. `BackEnd/src/services/client-ip.service.ts` classifica a origem e a fonte do IP no primeiro `onRequest`: `proxy` (segredo válido e `x-cp-client-ip` válido; fonte `proxy-vercel`), `internal` (segredo válido e `x-cp-internal-call: 1`, sem IP do cliente) ou `direct` (os demais casos). Fora de `proxy`, a fonte é `x-real-ip` quando o cabeçalho traz um IP válido; senão é `hops` (`confiancaDeProxy(TRUST_PROXY_HOPS)`, D23). O IP escolhido é regravado no XFF, e a origem vai para `request.origemCliente`. Os três cabeçalhos `x-cp-*` são sempre removidos. Quando `X-Real-Ip` diverge da primeira entrada do XFF, é emitido um aviso limitado a um por 10 minutos (sinal de mudança na borda).
- R2.12a. Ban de IP por snapshot (D26). O `/dev` recarrega o snapshot da instância ao banir ou revogar; a outra réplica recarrega em até 30 s.
- R2.13. A dimensão `ip` é avaliada só nas origens `proxy` e `direct`. Em `internal` ela é pulada; `actor` e `subject` continuam valendo.
- R2.14. **Frontend:** os fetches do servidor Next que não agem em nome de um usuário (SSR de `server-api.ts`: home, evento, sitemap, termos) enviam `x-cp-proxy-secret` com `x-cp-internal-call: 1`, pelo helper `cabecalhosInternos()` de `frontEnd/src/lib/server-api.ts`. `fetchMe` e `refresh` de `frontEnd/src/proxy.ts`, que agem pelo usuário, enviam o IP do cliente com o segredo (origem `proxy`), pelo mesmo helper que o `/api` já usa. O segredo nunca vai para o cliente.
- R2.15. **Sem `PROXY_CLIENT_IP_SECRET`** (situação possível antes do Plan 3): a dimensão `ip` de todas as políticas é forçada a `observe`, com aviso na subida. O Plan 3 torna o segredo obrigatório no servidor HTTP com `APP_ENV=production` (D12, E8).

#### F2.5 Políticas e tetos iniciais

Janela em minutos (m) ou horas (h). "obs" é `observe`; o resto é `enforce`.

| Política | Rotas (padrão; lista final no Plan) | actor | ip | subject (campos) |
|---|---|---|---|---|
| authLogin | POST `/api/auth/login`; GET `/api/auth/google`, `/api/auth/google/callback` | 20/15m | 100/15m | 20/15m (`email`; Google sem sujeito) |
| authLookup | POST `/api/auth/email/validate`; GET `/api/auth/identity/*`; rotas 410 de F4 | 120/15m | 60/15m | 30/15m (`email` quando houver) |
| authSignup | POST `/api/auth/cadastro`, `/cadastro/verificar-email`, `/cadastro/reenviar-codigo`, PATCH `/cadastro/email`, `/completar-cpf`, POSTs de `/identity/*` | 20/15m | 20/1h | 5/15m (`email`, `cpf`, `flowToken`, conforme a rota) |
| authRecovery | POST `/api/auth/esqueci-senha`, `/magic-link/request` e inícios de `/account-proof/*` | 10/15m | 20/15m | 5/15m (`email`) |
| authReset | POST `/api/auth/reset-password`, `/reset-email`, `/magic-link/consume`, `/account-proof/verify`, `/email-change/confirm` | 20/15m | 30/15m | 10/15m (`token`) |
| authRefresh | POST `/api/auth/refresh` | 60/15m | 300/15m | não tem |
| defaultMutation | mutações sem entrada | 60/1m | 300/1m (obs) | não tem |
| defaultRead | GETs sem entrada | não tem | 1200/1m (obs) | não tem |
| orderStart, orderMutation, checkout, orderStatus, paymentStatus, cupomTentativa | como hoje (`http-rate-limit.service.ts:23-41`) | atuais | 120/1m (obs) | não tem |
| bugReport | POST `/api/bug-reports` | 5/10m | 20/10m | não tem |
| adminRead, adminMutation, presskit*, tracking, sseReconnect, contaExclusao, webhook | como hoje | atuais | não tem | não tem |

- R2.16. (Emenda E3, confirmada pelo Pedro em 14/12/2026.) No primeiro deploy do avaliador, **toda dimensão `ip` começa em `observe`**, inclusive na auth, e o escopo `ip` do `authThrottle` também. `actor`, `subject` e, no `authThrottle`, `par` e `conta` começam em `enforce`. A auth passa a `enforce` por override depois de pelo menos 7 dias de "bloquearia" sem falso positivo (O8). Fora da auth, a passagem vem depois de cerca de 2 semanas. `defaultRead` fica só em `observe`. Motivo: a fonte do IP muda na Etapa 1 do Plan 2; se a borda regredir, um balde de IP em `enforce` na auth travaria o login de muitos usuários de uma vez. Conta, par e sujeito já fecham força bruta e o bypass do `cpf` desde o primeiro dia.
- R2.16a. (Emenda de 14/12/2026, revisão da Etapa 3, confirmada pelo Pedro.) O balde `actor` de uma política soma todas as rotas dela. Nas políticas de auth, o teto de `actor` cobre o fluxo legítimo completo da política com os erros comuns, como 409 e correção, códigos errados, reenvio e desistência para o Google, e, no `authLookup`, o operador de PDV ou admin que valida e-mails de vários atletas. A contenção de força bruta fica no sujeito, no `authThrottle` e no IP. Um teste percorre os fluxos legítimos completos e não aceita 429.

#### F2.6 Controle de falhas (`authThrottle`)
- R2.17. Novo serviço `authThrottle`, no mesmo store e no mesmo Lua do avaliador, com o contrato C4. Ele é chamado no handler **antes** de qualquer consulta ao usuário e do bcrypt, e registra a falha ou o sucesso depois da verificação. Semântica da reserva (E5): `verificar` checa e incrementa atomicamente os baldes `par`, `conta` e `ip`. Se algum em `enforce` já estiver no limite, devolve bloqueado sem incrementar. `registrarFalha` mantém a reserva (só métrica e evento). `registrarSucesso` desfaz a reserva da conta e do IP e apaga o par. Se o handler cair entre as duas chamadas, a reserva conta como falha, o que é conservador.
- R2.18. Limiares do escopo `senha`: par (conta, IP) 5 falhas em 15 min; conta 20 falhas em 15 min; IP 30 falhas em 15 min. Todos ajustáveis por override (C3).
- R2.19. **Identificador da conta:** no login por e-mail, `email:` seguido do e-mail normalizado, contado quer a conta exista ou não. Nas verificações de usuário autenticado ou com prova, `usuario:` seguido do id.
- R2.20. **Respostas:** par ou conta bloqueados devolvem 429 `AUTH_PASSWORD_TEMPORARILY_LOCKED`, com `retryAfterSeconds`. IP bloqueado devolve 429 `RATE_LIMITED`. A resposta é idêntica para conta existente e inexistente.
- R2.21. O bloqueio do escopo `senha` atinge só as verificações de senha. Login com Google, magic link e "Esqueci minha senha" não consultam esse bloqueio. O reset de senha bem-sucedido (`password-reset.service.ts`) zera a conta nas duas formas (`email:` e `usuario:`). Login com sucesso zera o par.
- R2.22. **Pontos de uso no Plan 2:**
  - POST `/api/auth/login` (`auth.routes.ts:491`).
  - POST `/api/auth/account-proof/verify` quando vier `senha` (`identity.routes.ts:107`; conta `usuario:` do dono da prova; o limite de 10 tentativas por prova em `account-proof.service.ts:57` continua).
  - POST `/api/admin/identity/email-change` na reautenticação por `senhaAtual` (`identity.routes.ts:127`; conta `usuario:` do admin).
  - `/auth/verificar-senha` e `/auth/login-cpf` não recebem o throttle: viram 410. **Decisão (D21):** como o Plan 2 sai antes do Plan 3, R4.1 (410 nas quatro rotas) e R4.3 (`useCpfLookup` sem modos mortos e teste adaptado) são executados no Plan 2. R4.2 (remoção definitiva) continua no ciclo seguinte ao deploy do Plan 2.

#### F2.7 Observabilidade
- R2.23. **Resumo na subida (uma linha estruturada):** modo, resultado do PING ao Redis do rate limit, presença do segredo do proxy (sim ou não, nunca o valor), `TRUST_PROXY_HOPS`, overrides aplicados (ids e dimensões), dimensões forçadas a `observe` e contagem de rotas por política.
- R2.24. **Métricas** (`BackEnd/src/services/rate-limit-metrics.service.ts`, exposto no `/dev`) por política e dimensão: verificadas, bloqueadas e "bloquearia" (observe). Também contagem por origem (`proxy`, `direct`, `internal`), bloqueios do `authThrottle` por escopo e motivo, e o estado do Redis (já existe). As métricas são por instância, e o snapshot informa isso. Também: latência do Redis (p50, p95 e máximo das últimas 512 operações), motivos de fallback (`sem-cliente`, `modo-local`, `circuito`, `nao-conectado`, `timeout`, `erro`), eventos de conexão (prontas, reconexões, erros por mensagem) e contagem por origem e fonte (`direct:x-real-ip`, `proxy:proxy-vercel`, `internal:x-real-ip`, `direct:hops`).
- R2.25. Log único quando o store passa para fallback e outro quando volta ao Redis (sem log por requisição).

**Aceite F2:**
- (a) No login, variar `cpf` no corpo não muda nenhuma chave; teste de regressão.
- (b) Descartar o cookie `cp_rl_sid` não escapa da dimensão `ip`.
- (c) 21 tentativas em 15 min no `/auth/login` com o mesmo e-mail e IPs diferentes: a 21ª devolve 429.
- (d) 5 senhas erradas do mesmo IP para a mesma conta: a próxima tentativa devolve 429 `AUTH_PASSWORD_TEMPORARILY_LOCKED`, sem chamar bcrypt.
- (e) Depois de 20 falhas na conta vindas de vários IPs, a senha correta vinda de outro IP ainda é recusada até o fim da janela, mas Google, magic link e reset funcionam, e o reset zera o bloqueio.
- (f) Requisição `internal` não incrementa a dimensão `ip`.
- (g) Com o Redis indisponível, os limites continuam aplicados pela memória local e aparece o log de transição.
- (h) A aplicação não sobe com `config.rateLimit` numa rota, com entrada órfã na tabela ou com rota de `/api/auth` sem entrada.
- (i) Override no formato antigo é aceito, com aviso (C3); override com id ou dimensão desconhecidos impede a subida.
- (j) As métricas de `observe` aparecem no `/dev`.
- (k) `direct` com `X-Real-Ip` usa esse IP mesmo com XFF forjado; sem `X-Real-Ip`, vale hops; `x-cp-internal-call` sem segredo válido é `direct`.
- (l) Aceite de O11 cumprido antes do deploy da Etapa 3.
- (m) O ban de IP não faz I/O por requisição (teste: N requisições, uma query).

### F3. Uploads e entrega de arquivos (Plan 3)

#### F3.1 Upload de imagem (`POST /api/uploads/upload`)
- R3.1. `tipo` aceito: só `card`, `kit` e `banner`. `percurso` é recusado com 400.
- R3.2. O conteúdo é identificado por `file-type` sobre o buffer. Só `image/jpeg`, `image/png` e `image/webp`. O mimetype do multipart é ignorado na decisão.
- R3.3. Decodificação com `sharp(buffer, { limitInputPixels })` (limite definido no Plan, compatível com os 10 MB atuais). Conferência de `metadata().format` contra a mesma allowlist. Redimensionamento atual mantido e saída sempre `image/webp`. Arquivo que falhar na detecção ou na decodificação gera 400 (mensagens em C6) e nada é gravado.
- R3.4. A gravação no R2 usa sempre `ContentType: image/webp` e extensão `.webp`.

#### F3.2 Vídeo de percurso (presign e confirm)
- R3.5. `presignSchema` (`uploads.schemas.ts:30`) passa a exigir `tamanhoBytes` (inteiro, de 1 até 200 MB = 209.715.200 bytes). `tipo=percurso` exige contentType de vídeo (`video/mp4`, `video/webm`, `video/quicktime`); tipos de imagem não usam presign e são recusados com 400.
- R3.6. `getPresignedPutUrl` assina `ContentLength` igual a `tamanhoBytes`. A resposta informa o `expiresIn` real (hoje devolve 60 fixo, `uploads.routes.ts:50`).
- R3.7. **Confirm:** `HeadObject` confere existência, `ContentLength` ≤ 200 MB e igual ao declarado quando disponível, e `ContentType` na allowlist de vídeo. Depois, leitura por range dos primeiros 4.100 bytes e `file-type`, que deve resultar em mp4, webm ou mov. Se falhar, `DeleteObject` da chave e 400; a chave não é salva no evento. A validação de posse da chave (`validateKeyOwnership`) continua.
- R3.8. **Frontend** (`frontEnd/src/app/admin/eventos/[id]/editar/page.tsx:1255`): envia `tamanhoBytes: file.size`, recusa antes do envio vídeo maior que 200 MB (mensagem em C6) e mostra as mensagens de erro do backend.

#### F3.3 Entrega (`GET /api/uploads/file/*`)
- R3.9. **Chave:** decodificada uma única vez e recusada (403, como hoje) se contiver `\`, segmento vazio, `.` ou `..`, ou prefixo diferente de `eventos/` e `usuarios/`. O `GetObject` usa exatamente a chave validada (hoje usa a chave crua, `uploads.service.ts:142`).
- R3.10. **Cabeçalhos em toda resposta 200:** `X-Content-Type-Options: nosniff` e `Content-Security-Policy: default-src 'none'; sandbox`.
- R3.11. ContentType gravado na allowlist de entrega (`image/webp`, `image/jpeg`, `image/png`, `video/mp4`, `video/webm`, `video/quicktime`): resposta com esse tipo, `Cache-Control: public, max-age=31536000, immutable` e `Access-Control-Allow-Origin: *` (como hoje). Imagens antigas em jpeg ou png continuam servidas.
- R3.12. Qualquer outro tipo: `Content-Type: application/octet-stream`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, sem `Access-Control-Allow-Origin`.
- R3.13. Os logs por requisição de URL e chave (`uploads.routes.ts:246-247`) ficam restritos a desenvolvimento.

#### F3.4 Auditoria do bucket
- R3.14. Script somente leitura, em `BackEnd/src/scripts/uploads/` (nome definido no Plan). Ele lista os objetos dos prefixos `eventos/` e `usuarios/` do bucket público, consulta o ContentType e gera um relatório local (CSV ou JSON fora do repositório) com os objetos de tipo fora da allowlist de entrega ou extensão `.bin`. Não apaga nada. Executa com o procedimento de scripts em produção já usado pelo Pedro (env de produção explícito).

**Aceite F3:**
- (a) Upload de HTML com mimetype `image/png` é recusado com 400 e nada é gravado.
- (b) Upload de `.bin` ou HTML com `tipo=banner` e mimetype `text/html` é recusado.
- (c) PNG válido vira webp.
- (d) Imagem acima de `limitInputPixels` é recusada.
- (e) Presign com 201 MB é recusado; presign de imagem é recusado.
- (f) PUT com tamanho diferente do declarado falha na assinatura (teste com R2 ou MinIO do ambiente de teste, ou comprovação documentada).
- (g) Confirm de objeto com conteúdo HTML e ContentType de vídeo apaga o objeto e devolve 400.
- (h) Objeto gravado como `text/html` é servido como `application/octet-stream` com `attachment` e `no-store`.
- (i) Toda resposta 200 traz `nosniff` e a CSP.
- (j) Chave com `..` codificado devolve 403.
- (k) O script de auditoria roda sem escrita (testado com mock do cliente S3 e sem chamar comandos de escrita).

### F4. Superfície de autenticação (Plan 3; R4.1 e R4.3 no Plan 2, ver D21)

- R4.1. Passam a responder **410** (contrato C5): POST `/api/auth/verificar-cpf`, POST `/api/auth/verificar-senha`, POST `/api/auth/login-cpf` e POST `/api/enriquecimento/cpf-conta`. Nenhuma consulta ao banco nesses caminhos. As rotas `/auth/*` usam o padrão de `auth.routes.ts:801-804`; `/enriquecimento/cpf-conta` usa a mesma resposta legada de `/enriquecimento/cpf` (`CPF_LOOKUP_LEGACY_RESPONSE`).
- R4.2. **Remoção definitiva** das quatro rotas no ciclo seguinte ao deploy do Plan 3. Fica registrada como pendência com data no fechamento do Plan.
- R4.3. `frontEnd/src/hooks/useCpfLookup.ts` perde os modos `auth`, `public` e `account` e os endpoints mortos. Ficam `account-admin` e `account-pdv`, e o parâmetro `modo` passa a ser **obrigatório** no tipo. Sem default implícito, o compilador obriga o consumidor a escolher. O teste de integração `BackEnd/src/modules/auth/__tests__/reivindicacao-login.integration.test.ts`, que usa `/login-cpf`, é adaptado para `/login`.
- R4.4. **Hash falso:** helper único gera na subida um hash bcrypt com o custo de `PASSWORD_HASH_ROUNDS` e oferece `compararComHashFalso(senha)`. Ele é usado em todos os ramos de falha do `/auth/login` antes da resposta: usuário inexistente, status diferente de ATIVO, conta sem senha. O hash fixo de `auth.routes.ts:1173` sai junto com a rota.
- R4.5. **Seed:** `BackEnd/prisma/seed.ts` lê `SEED_ADMIN_PASSWORD`. Sem ela, ou se ela não cumprir a política de senha de F7 (quando o Plan 4 estiver feito; antes disso, pelo menos 10 caracteres), o seed falha com mensagem clara. O comentário com a senha antiga é removido. O script `seed` do `BackEnd/package.json` passa a rodar `node scripts/assert-local-database.mjs` antes, como `prisma:seed`.
- R4.6. **Enumeração aceita:** o cadastro continua informando "e-mail ou CPF já cadastrado", porque é necessário para a experiência. A contenção vem dos limites de IP e de sujeito de `authSignup`. Fica registrado na Spec, sem mudança.

**Aceite F4:**
- (a) As quatro rotas respondem 410 sem tocar no banco (teste com espião no Prisma).
- (b) No login, os ramos de inexistente, inativo e sem senha chamam bcrypt exatamente uma vez (teste por espião), e o custo do hash falso é igual a `PASSWORD_HASH_ROUNDS`.
- (c) `npm run seed` sem `SEED_ADMIN_PASSWORD` falha; contra banco não local, falha.
- (d) Nenhum consumidor no `frontEnd/src` usa os modos removidos (typecheck).

### F5. Configuração de produção e respostas de erro (Plan 3)

- R5.1. Nova env `APP_ENV`: `production` ou `homolog`, default `production` (C1).
- R5.2. (Emenda E8, confirmada pelo Pedro em 14/12/2026.) Com `NODE_ENV=production` e `APP_ENV=production`:
  - **todo processo**, no `superRefine` de `BackEnd/src/config/env.ts`: erro se `RATE_LIMIT_MODE=disabled`; erro se `PAYMENT_GATEWAY=mock`;
  - **só o servidor HTTP**, numa verificação em `env.ts` chamada apenas por `BackEnd/src/server.ts` antes de qualquer conexão: erro se faltar `PROXY_CLIENT_IP_SECRET`; erro se faltar `RATE_LIMIT_REDIS_URL`. Workers, WhatsApp Worker e scripts não exigem essas duas envs.
- R5.3. Com `APP_ENV=homolog`: as quatro regras acima não bloqueiam. A subida registra um aviso listando cada afrouxamento ativo (por exemplo, gateway mock, rate limit desligado); as duas envs de presença aparecem no aviso do servidor HTTP.
- R5.4. **Cookie Secure:** helper único `cookieSecure()`, que vale `true` quando `NODE_ENV=production` ou `COOKIE_SECURE=true`, usado em `BackEnd/src/modules/auth/cookies.ts:14`, `http-rate-limit.service.ts:147` e `auth-flow.utils.ts:8`. Nenhuma outra leitura direta de `env.COOKIE_SECURE` para cookies.
- R5.5. **Handler global** (`app.ts:402-464`): com status ≥ 500, a resposta é `{ error: 'Erro interno do servidor', statusCode, requestId }` e não inclui `error.message`; o log e o `ErrorLog` continuam com a mensagem completa. Com status 4xx, o comportamento atual se mantém (mensagem e códigos permitidos).
- R5.6. **Inventário prévio** (primeira tarefa do Plan 3 nesta frente): localizar os `throw new Error(...)` sem `statusCode` que chegam ao handler global com mensagem mostrada ao usuário hoje. Cada um é convertido para erro de domínio 4xx com código, ou fica registrado como erro interno legítimo.

**Aceite F5:**
- (a) Testes do schema de env: produção bloqueia `disabled` e `mock` em todo processo; sem as duas envs de presença, o env carrega e só a verificação do servidor HTTP recusa; homologação aceita e emite aviso.
- (b) Com `NODE_ENV=production` e `COOKIE_SECURE=false`, os cookies de sessão, rate limit e fluxo saem `Secure`.
- (c) Um erro 500 com mensagem interna responde a mensagem genérica com `requestId`; um erro 4xx de domínio preserva a mensagem.
- (d) O inventário de R5.6 está anexado ao fechamento do Plan.

### F6. Verificação local, retenção e decisões registradas (Plan 3)

- R6.1. **`npm run security:check` no BackEnd**, que executa um script único (local definido no Plan, por exemplo `BackEnd/scripts/security-check.mjs`) e faz:
  - (a) `npm audit --omit=dev --json` no BackEnd e no frontEnd, falhando em aviso alto ou crítico que não esteja na allowlist;
  - (b) removido: o worker Python não existe mais (D22);
  - (c) gitleaks no estado atual do repositório, se estiver instalado; sem gitleaks, um aviso, sem falha.

  A saída é um resumo legível e o código de saída é diferente de zero quando houver falha.
- R6.2. **Allowlist** versionada (JSON) com `id` (GHSA ou equivalente), `pacote`, `motivo`, `adicionadoEm` e `expiraEm`. Entrada expirada faz o check falhar.
- R6.3. **Documentação curta em `docs/operations/`:** instalação do gitleaks no Windows, comando para varrer o histórico inteiro uma vez (O10) e quando rodar o `security:check` (antes de cada publicação e semanalmente).
- R6.4. **Suíte de autorização (IDOR)** em testes de integração (`*.integration.test.ts`), executada pelo Docker de teste existente (`test:docker:*`) e por um script `npm run test:autorizacao` que filtra a suíte. Matriz mínima, com atleta A, atleta B, ADMIN, DEV, AdminAccess ATIVO e colaborador PDV:
  - A não lê nem altera pedido, inscrição, pagamento ou comprovante de meia de B;
  - atleta recebe 403 em rotas `/api/admin/*` e `/api/dev/*`;
  - ADMIN recebe 403 em `/api/dev/*`;
  - PDV recebe 403 em `cpf-conta-pdv` de evento não vinculado;
  - quem não tem concessão não acessa o presskit;
  - `usuarios/me` só devolve o próprio usuário.

  A lista exata de rotas fica no Plan.
- R6.5. **Retenção:** `BackEnd/src/workers/expiration.worker.ts:296` passa a apagar security events com mais de 90 dias. O prazo vira constante nomeada junto das de `BackEnd/src/services/retencao-acesso.service.ts`.
- R6.6. **Política de Privacidade** (`frontEnd/src/app/privacidade/page.tsx`, seção 11): incluir o item "Registros de segurança (tentativas de acesso, bloqueios e alertas, com endereço IP e identificador informado): 90 dias" e atualizar "Última atualização". Os Termos não mudam e não há nova versão de aceite. Motivo: a Política não é versionada nem aceita por hash (só os Termos, `BackEnd/src/modules/legal/legal-version.js`, `legal-document.service.ts:167`); a cláusula atual de logs técnicos (7 a 30 dias) não cobriria 90 dias, então a linha nova é necessária. Texto revisado pelo Pedro (O9).
- R6.7. **ADRs em `docs/architecture/`:**
  - (a) ADR novo do CSP do frontend com `'unsafe-inline'` como risco aceito: contexto, decisão, alternativas (nonce via proxy, Report-Only) e condição de revisão (por exemplo, se surgir script inline próprio ou conteúdo de terceiros renderizado como HTML);
  - (b) ADR novo do rate limit em camadas (D3 a D8);
  - (c) emenda ao `adr-017-roles-de-runtime-e-rls-deny-by-default.md` com a seção "Controle compensatório": a suíte de R6.4 e o seu comando.

  A numeração segue a sequência existente (próximo número livre: 018).

**Aceite F6:**
- (a) `npm run security:check` falha com aviso alto fora da allowlist e passa com a entrada válida; entrada expirada falha.
- (b) A suíte de autorização roda verde no Docker de teste e falha se uma checagem de posse for removida (verificação manual registrada no Plan).
- (c) Teste do cleanup: evento com 89 dias permanece, com 91 dias é removido.
- (d) A página de privacidade mostra a linha nova.
- (e) Os ADRs existem e são referenciados no fechamento.

### F7. Senha (Plan 4)

#### F7.1 Política de senha
- R7.1. Schema único no backend (por exemplo `BackEnd/src/modules/auth/password-policy.ts`): no mínimo 10 caracteres, pelo menos uma letra, pelo menos um número e no máximo 72 bytes em UTF-8. Usado em toda rota que grava senha: hoje `cadastroSchema` (`auth.routes.ts:90`) e o reset (`:1075-1079`, que também atende `definir-senha`). Qualquer rota futura de troca de senha deve usar o mesmo schema (a regra fica documentada no próprio arquivo).
- R7.2. Espelho único no frontend (`frontEnd/src/lib/`), usado em `cadastro/page.tsx:235`, `reset-password/page.tsx` e `definir-senha/page.tsx`, com as mensagens de C6.
- R7.2a. (Emenda E10, confirmada pelo Pedro em 14/12/2026.) O cadastro (`cadastro/page.tsx`) pede a senha duas vezes, com o campo "Confirmar senha" ao lado de "Senha"; o passo 1 fica Nome | E-mail, CPF | Gênero, Senha | Confirmar senha, WhatsApp | Data de nascimento (decisão do Pedro). A conferência é só no frontend, por igualdade exata (sem trim nem normalização), com a mensagem de C6. O valor da confirmação não entra no corpo de `POST /api/auth/cadastro`, e o backend não muda. O erro aparece ao sair da confirmação preenchida ou ao tentar avançar e some quando as senhas coincidem. Ele fica junto ao campo (`aria-invalid`, `aria-describedby`), e, ao tentar avançar, o foco vai para a confirmação. Reset e definir-senha já pedem confirmação e passam a usar a mesma mensagem.
- R7.3. O login aceita qualquer senha não vazia. `frontEnd/src/components/auth/LoginForm.tsx`, que tinha `min(6)` e não era usado, é apagado (decisão do Pedro em 14/12/2026). No backend, o login limita a 1.024 caracteres para conter corpo abusivo. Nenhuma senha atual é invalidada e não há troca forçada.

#### F7.2 MFA (retirado)
- R7.4 a R7.25: retirados pela emenda E9 (D14). Sem tabelas novas, sem migration, sem rotas `/api/auth/mfa/*`, sem claim no token e sem mudança nos middlewares.

#### F7.3 Frontend
- R7.26. Estilos com Tailwind em classes estáticas e os tokens do auth existentes (`AuthShell`). Textos sem travessão.

**Aceite F7:**
- (a) Cadastro e reset recusam `abc12345`, `abcdefghij` e `1234567890` e aceitam `abcdefghi1`; recusam 73 bytes.
- (b) Uma senha antiga de 6 caracteres continua entrando.
- (c) No cadastro, senha e confirmação diferentes impedem o avanço, mostram "As senhas estão diferentes." junto à confirmação e não chamam a API; iguais seguem normalmente. O corpo enviado a `/api/auth/cadastro` não contém a confirmação.

## 5. Contratos

### C1. Envs

| Env | Valores | Default | Frente |
|---|---|---|---|
| `APP_ENV` | `production`, `homolog` | `production` | F5 |
| `SEED_ADMIN_PASSWORD` | texto (só no seed local) | sem default | F4 |
| `RATE_LIMIT_POLICY_OVERRIDES_JSON` | formato novo (C3), com compatibilidade | vazio | F2 |
| Removidas | `FORGOT_RATE_LIMIT_MAX`, `FORGOT_RATE_LIMIT_WINDOW_MIN`, `RESET_RATE_LIMIT_MAX`, `RESET_RATE_LIMIT_WINDOW_MIN` | | F2 |

`COOKIE_SECURE` continua existindo para HTTPS local, mas deixa de ser necessária em produção (R5.4).

### C2. Respostas

| Situação | HTTP | Corpo | Cabeçalhos |
|---|---|---|---|
| Limite estourado | 429 | `{ code: 'RATE_LIMITED', error: 'Muitas tentativas. Aguarde antes de tentar novamente.', policy, retryAfterSeconds, requestId, statusCode: 429 }` | `Retry-After` |
| Senha bloqueada (par ou conta) | 429 | `{ code: 'AUTH_PASSWORD_TEMPORARILY_LOCKED', error: 'Muitas tentativas de senha para esta conta. Entre com o Google, use Esqueci minha senha ou aguarde alguns minutos.', retryAfterSeconds, statusCode: 429 }` | `Retry-After` |
| Erro interno | 500 | `{ error: 'Erro interno do servidor', statusCode: 500, requestId }` | |

Os cabeçalhos `ratelimit-limit`, `ratelimit-remaining` e `ratelimit-reset` deixam de ser enviados; não há consumidor no frontend nem no worker. `retryAfterSeconds` continua no corpo, como já é usado em `EmailVerificationStep.tsx:112`.

### C3. Override de rate limit

```json
{
  "authLogin": {
    "actor":   { "max": 20,  "windowMs": 900000 },
    "ip":      { "max": 100, "windowMs": 900000, "mode": "enforce" },
    "subject": { "max": 20,  "windowMs": 900000 }
  },
  "defaultMutation": { "ip": { "mode": "enforce" } },
  "authFailures": {
    "senha": { "par": { "max": 5, "windowMs": 900000 }, "conta": { "max": 20, "windowMs": 900000 }, "ip": { "max": 30, "windowMs": 900000 } }
  }
}
```

- Validação na subida: id de política, dimensão ou escopo desconhecido impede a subida; `max` é inteiro ≥ 1, `windowMs` é inteiro ≥ 1000, `mode` é `enforce` ou `observe`. Cada chave de `authFailures.<escopo>` (`par`, `conta`, `ip`) aceita `mode` (`enforce` ou `observe`). O default inicial de `ip` é `observe` (R2.16).
- **Compatibilidade:** o formato antigo `{ "policyId": { "max", "windowMs" } }` é aceito e aplicado à dimensão principal da política (`actor` ou `subject`, conforme a identidade antiga), com aviso na subida pedindo a conversão (O2).

### C4. `authThrottle`

```ts
type EscopoFalha = 'senha'; // único escopo desde a E9; mantido como namespace da chave e do override
interface AlvoFalha { escopo: EscopoFalha; conta: string; ip: string | null } // ip null em origem internal
type ResultadoThrottle =
  | { bloqueado: false }
  | { bloqueado: true; motivo: 'PAR' | 'CONTA' | 'IP'; retryAfterSeconds: number };

verificar(alvo: AlvoFalha): Promise<ResultadoThrottle>;   // antes do bcrypt; reserva uma tentativa de forma atômica (R2.17)
registrarFalha(alvo: AlvoFalha): Promise<void>;
registrarSucesso(alvo: AlvoFalha): Promise<void>;          // zera o par
zerarConta(escopo: EscopoFalha, contas: string[]): Promise<void>; // reset de senha
```

### C5. Endpoints 410
- `/api/auth/verificar-cpf`, `/api/auth/verificar-senha`, `/api/auth/login-cpf` respondem 410 `{ code: 'ENDPOINT_REMOVED', error: 'Este recurso foi desativado. Atualize a página e tente novamente.' }`.
- `/api/enriquecimento/cpf-conta` responde 410 com `CPF_LOOKUP_LEGACY_RESPONSE`, a mesma de `/enriquecimento/cpf`.

### C6. Mensagens de interface (sem travessão)

| Situação | Mensagem |
|---|---|
| Política de senha | "A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número." |
| Senha longa | "A senha é longa demais. Use no máximo 72 caracteres, evitando acentos e emojis." |
| Senhas diferentes (cadastro, reset e definir-senha) | "As senhas estão diferentes." |
| Imagem recusada | "Formato de imagem não aceito. Envie JPG, PNG ou WEBP." |
| Imagem ilegível | "Não foi possível ler a imagem. Envie outro arquivo." |
| Vídeo recusado | "Formato de vídeo não aceito. Envie MP4, WEBM ou MOV." |
| Vídeo grande | "O vídeo passa de 200 MB. Envie um arquivo menor." |
| Conteúdo divergente | "O arquivo enviado não corresponde ao formato informado." |

### C7. Cabeçalhos internos e de entrega
- Chamadas internas do Next: `x-cp-proxy-secret` com `x-cp-internal-call: 1`.
- `GET /api/uploads/file/*`: os definidos em R3.10 a R3.12.

## 6. Impactos no frontend

| Arquivo ou área | Mudança | Plan |
|---|---|---|
| `frontEnd/package.json` | Next 16.5.x, jsPDF, Zod, transitivas | 1 |
| `frontEnd/src/lib/server-api.ts`, consumidores, `frontEnd/src/proxy.ts` | cabeçalhos internos (R2.14) | 2 |
| `frontEnd/src/app/login/page.tsx` | tratar 429 e `AUTH_PASSWORD_TEMPORARILY_LOCKED` com link para Google e "Esqueci minha senha" | 2 |
| `frontEnd/src/app/admin/eventos/[id]/editar/page.tsx` | `tamanhoBytes`, limite de 200 MB, mensagens | 3 |
| `frontEnd/src/hooks/useCpfLookup.ts` | modos mortos removidos | 2 |
| `frontEnd/src/app/privacidade/page.tsx` | linha de retenção e data de atualização | 3 |
| `cadastro`, `reset-password`, `definir-senha`, `LoginForm.tsx` | política de senha única; confirmação da senha no cadastro (R7.2a); login sem mínimo | 4 |

## 7. Compatibilidade e rollout por Plan

- **Plan 1.** A etapa urgente é publicada e verificada antes de iniciar o Zod. Sem migration. A etapa Zod preserva o contrato de `details` (R1.6).
- **Plan 2.** Pré-requisitos: O2, e O11 antes da Etapa 3. A ordem é: (1) Etapa 1: IP real, ban em snapshot, cabeçalhos internos e telemetria do Redis; (2) Etapa 2: os 410 e o `useCpfLookup`; (3) O11, o Redis novo; (4) Etapa 3: o avaliador, com todas as dimensões de IP em `observe`; (5) Etapa 4: `authThrottle` e a tela de login; (6) O8, a partir de 7 dias. Os contadores novos (`v3`) partem do zero. Overrides antigos continuam valendo (C3). Sem migration. Sessões não são afetadas. Com a Etapa 1, sessões, `security_events` e antifraude passam a receber o IP real, e bans antigos feitos sobre IPs de CDN deixam de valer.
- **Plan 3.** Pré-requisito: O3 (`APP_ENV=homolog` na homologação **antes** do deploy) e O4. Sem migration. Os arquivos já existentes continuam servidos se o tipo estiver na allowlist; os demais passam a ser baixados como anexo. A auditoria do bucket roda depois do deploy (O5). Os endpoints 410 são removidos no ciclo seguinte.
- **Plan 4.** Só a política de senha (F7.1), com a confirmação da senha no cadastro (R7.2a). Sem migration. Senhas existentes continuam válidas, sem troca forçada. Sessões não são afetadas.

## 8. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| IP de proxy ou de CDN tratado como IP de cliente junta todos num balde | `X-Real-Ip` da borda (D6); aviso de divergência com o XFF; contagem por origem e fonte; toda dimensão de IP em `observe` no início (R2.16); override sem deploy |
| A borda da Railway muda o `X-Real-Ip` | Aviso de divergência; `observe`; rollback por override |
| Redis entre regiões derruba o rate limit para memória | D24, O11 e telemetria de latência e motivos |
| Ban antigo sobre IP de CDN | Conferência dos bans ativos antes da Etapa 1 (checklist) |
| CGNAT ou Wi-Fi de evento bloqueia usuários legítimos | Tetos de IP generosos; contenção fina nas falhas; `observe` fora da auth; ajuste por override sem deploy |
| DoS de bloqueio contra a vítima | Bloqueio só do método senha; Google, magic link e reset livres; reset zera (D7) |
| Redis indisponível | Fail-open para a memória local com log e métrica (D8) |
| Rota nova sem política | Validação no `onReady` (R2.8) |
| Override atual em formato antigo derruba a subida | Compatibilidade com aviso (C3) |
| Homologação quebra com as travas | `APP_ENV=homolog` (D12, O3) |
| Mensagens de erro 500 hoje úteis ao usuário somem | Inventário prévio (R5.6) |
| Quebras de API do sharp, do bull-board ou do Next | R1.4 e smoke de F1 |
| Zod 4 muda o formato de `details` | Helper único e testes (R1.6) |
| Conta privilegiada invadida por senha vazada ou reutilizada (sem MFA, E9) | Risco aceito pelo Pedro (D14). Reduzido por senha forte para senhas novas (F7.1), `authThrottle` (F2.6), seed sem senha fixa (R4.5), revisão das contas privilegiadas (O4) e eventos de segurança e alertas existentes |
| Upload legítimo recusado (vídeo grande, formato raro) | Limites decididos pelo Pedro; mensagens claras; validação no cliente |
| Objeto malicioso já no bucket ou em cache | `attachment` e `no-store` na entrega; auditoria e limpeza de cache (O5) |
| Spraying distribuído por botnet | Risco residual registrado; os limites de IP e de conta reduzem, mas não eliminam |

## 9. Estratégia de testes

| Frente | Testes |
|---|---|
| F1 | build e typecheck nos dois apps; `npm test`; smoke manual (aceite F1d); testes que validam `details` em 400 |
| F2 | unidade: resolução de política por padrão de rota, `subjectFields`, regressão do bypass do `cpf`, override novo e antigo, validação no `onReady` (entrada órfã, `config.rateLimit`, rota de auth sem entrada); integração com Redis (Docker de teste): baldes múltiplos, `observe` sem bloqueio, `internal` pulando IP, falhas em paralelo (`Promise.all`) bloqueando par e conta sem chamar bcrypt, reset zerando, Google e magic link livres durante o bloqueio, Redis derrubado mantendo limites locais |
| F3 | unidade do `file-type` e do sharp com fixtures (PNG válido, HTML com nome de imagem, imagem gigante); presign com limites; confirm com objeto falso (mock do S3) apagando o objeto; cabeçalhos do `/file` por tipo; normalização de chave; script de auditoria sem comandos de escrita |
| F4 | 410 sem acesso ao banco; contagem de chamadas ao bcrypt por ramo; custo do hash falso; seed sem env e com banco não local |
| F5 | schema de env por combinação de `NODE_ENV` e `APP_ENV`; `cookieSecure()`; handler global em 5xx e 4xx |
| F6 | `security:check` com allowlist válida, ausente e expirada (fixture de saída do audit); suíte IDOR no Docker; cleanup de 90 dias |
| F7 | unidade: política de senha (letra, número, 10 caracteres, 72 bytes) no backend e no espelho do frontend; integração: cadastro e reset recusando e aceitando conforme o aceite (a); login com senha antiga de 6 caracteres; unidade: conferência da confirmação; componente: confirmação divergente no cadastro não avança, marca o campo e foca nele (aceite c) |

## 10. Mapeamento frente → Plan e ordem

| Ordem | Entrega | Frentes |
|---|---|---|
| 0 | Checklist operacional | F0 (O1, O2 antes do Plan 2; O3 e O4 antes do Plan 3; os demais conforme a tabela) |
| 1 | Plan 1, Dependências | F1 (etapa urgente; etapa final Zod 4) |
| 2 | Plan 2, Rate limit | F2, mais R4.1 e R4.3 (D21) |
| 3 | Plan 3, Uploads, autenticação e configuração | F3, F4 (R4.2, R4.4 a R4.6), F5, F6 |
| 4 | Plan 4, Senha | F7 |

## 11. Suposições a confirmar

1. O Redis do rate limit (O11) é uma instância única, sem cluster, o que permite um Lua com várias chaves.
2. A borda da Railway sobrescreve `X-Real-Ip` e `X-Forwarded-For` (testado em 13/12/2026). A telemetria da Etapa 1 do Plan 2 confirma isso em produção.
3. `R2_PUBLIC_BASE_URL` pode estar definido em produção. Mesmo assim, o proxy `/api/uploads/file/*` continua acessível e é endurecido.
4. Não existe hoje rota de troca de senha com sessão. A regra de F7.1 cobre cadastro, reset e definir-senha e vale para qualquer rota futura.
5. O CSP do `vercel.json` pode ou não ser aplicado às respostas reescritas de `/api`. O desenho de F3 não depende disso.
6. A plataforma da Vercel pode já mitigar o RCE do Next. A atualização segue urgente de qualquer forma.
