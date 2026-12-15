---
tipo: spec
projeto: "[[Conta Passos]]"
status: aprovada
criado: 2026-12-14
---

# Conta Passos - Revisão do Painel DEV - Spec

Repositório: `C:\Users\pedro\Documents\GitHub\ContaPassos` (commit de referência `cbe63f0`). Backend em `BackEnd/` (Fastify 5, Prisma 5, PostgreSQL 16 no Neon com réplica de leitura, Redis, BullMQ). Frontend em `frontEnd/` (Next.js 16, React 19, Tailwind 4). Deploy: backend e workers no Railway (2 instâncias web e 1 de workers); frontend na Vercel. Deploys independentes.

## 1. Objetivo

Revisar o console técnico `/dev`:
- remover as funções legadas (Bugs, Relatório, Testes k6, Workers, rota de correção);
- fundir Segurança e Incidentes numa **Central de logs** com Auditoria e gestão de IPs;
- fechar os pontos cegos da trilha de segurança;
- corrigir o motor de alertas para múltiplas instâncias;
- atualizar Erros, Webhooks e Filas;
- tornar a navegação responsiva no desktop e no celular.

A trilha de segurança passa a ser confiável por 190 dias. É a base da Spec seguinte, do agente Argos.

## 2. Escopo

**Dentro:** etapas E1 a E5 (seção 5).

**Fora:**
- papel `argos_leitura`, schema `argos`, views e funções `argos.banir_ip`/`argos.revogar_ip`: ficam para a Spec do Argos (seção 13);
- tela Performance: nenhuma mudança de dados ou de lógica, só o ajuste de contêiner da seção 9.4;
- histograma de percentis e `summary60m`/histórico multi-instância (`instance.service.ts:91-122`, rota `/performance`);
- Pagamentos, Cache/Redis, Acessos Admin e Acessos Presskit: sem mudança de função;
- scripts de carga (`BackEnd/k6/`, `BackEnd/test-support/k6/`, `BackEnd/test-results/k6/`, serviço `k6` do `docker-compose.yml`): **ficam**;
- rotas legadas não registradas (`esqueci-senha-cpf.legacy.routes.ts`, `magic-link-pedido.legacy.routes.ts`);
- `docs/operations/reports/2026-12-inventario-erros-internos.md`: registro histórico, não se altera;
- notas do vault (Argos, Sebastian, Funcionários OpenBot): atualização proposta a Pedro após a implementação;
- Política de Privacidade: não muda (ver D2).

## 3. Decisões

| # | Decisão | Origem |
|---|---|---|
| D1 | Bug reports são removidos por completo. O código sai na E1. Na E4, um script com dry-run apaga **só** as chaves do R2 listadas em `bug_report_attachments`, e depois uma migração separada dropa as tabelas e o enum. Sem exportação. A pasta `bug-reports/` do bucket também guarda imagens de campanha de e-mail (hoje `bug-reports/kit.jpeg`) e não é renomeada (Pedro, 15/12): o script só alcança chaves da tabela no formato `bug-reports/<bug_report_id>/<arquivo>`, e as imagens de campanha ficam na raiz da pasta. | Pedro |
| D2 | Só `security_events` passa para 190 dias (`RETENCAO_REGISTRO_ACESSO_DIAS`, `src/services/retencao-acesso.service.ts`). `error_logs` e `webhook_logs` ficam em 30 dias. Sinais de segurança desses logs viram eventos de segurança. A Política não muda. | Pedro |
| D3 | A Central de logs tem as abas Segurança, Auditoria, Incidentes e IPs. Erros e Webhooks continuam como telas próprias, atualizadas. | Pedro |
| D4 | Performance fica intacta. O motor de alertas usa p95 = máximo entre as instâncias. | Pedro |
| D5 | O Argos tem Spec separada. Esta Spec entrega as dependências da seção 13. | Pedro |
| D6 | `POST /api/dev/fix/reprocessar-pedidos-aprovados` é removida na E1. | Pedro |
| D7 | Testes k6: removem-se a tela `/dev/testes` e a API (`dev.routes.ts:973-1040`), mais `DEL cp:test_runs` no deploy. Os scripts ficam. | Pedro |
| D8 | O ban pelo painel é **permanente por padrão**, com duração opcional. Travas: IP válido, motivo obrigatório, recusa de IP confiável e do IP do solicitante, auditoria na mesma transação, 404 quando o registro não existe. | Pedro |
| D9 | Um único avaliador de alertas, com estado no banco. Em produção roda **só no serviço de Workers** (Railway, `DISABLE_WORKERS=false`); o serviço web (`DISABLE_WORKERS=true`) não o liga e não precisa mudar. O painel lê o que o Workers grava, pelo banco e pelo Redis compartilhados, sem chamada HTTP ao serviço de Workers. O web só liga o avaliador quando `DISABLE_WORKERS≠true`, o que acontece apenas no desenvolvimento local. O índice único parcial impede duplicatas mesmo com dois avaliadores. | Arquiteto, aprovado por Pedro |
| D10 | Contrato expand → contract entre Railway e Vercel: o backend publica as rotas novas, o front migra, e só então o backend retira as antigas. | Aprovado |
| D11 | O `.vercelignore` é corrigido com padrões ancorados na raiz. Rota da Central: `/dev/logs` (front) e `/api/dev/logs/*` (API). | Aprovado |
| D12 | A Central usa paginação keyset. Erros e Webhooks mantêm offset, agora com tetos. Motivo: as listas da Central são ao vivo e longas (190 dias); offset pula ou repete linhas. | Arquiteto |
| D13 | Telas removidas não ganham redirect. O console tem um único usuário DEV. | Arquiteto |
| D14 | Não há evento `MAGIC_LINK_SENT`. Nenhuma rota registrada atende pedido de magic link pelo usuário; os links nascem de fluxos do sistema. `DEV_ACCESS` e `RESET_USED` saem do catálogo. | Arquiteto |
| D15 | O Asaas é removido por completo (decisão de Pedro, 15/12/2026: legado e nunca usado em produção), numa etapa E5 própria, depois da E4. Sai: o código do gateway, `asaas_subcontas`, `pagamentos.gateway_id` e `webhook_jobs.gateway_payment_id`, que só o Asaas preenchia. Ficam `pagamentos.gateway_source` e `webhook_jobs.source`, gravados pelo Mercado Pago e lidos por `gatewayParaPagamento`, pela tela Pagamentos e pelo worker. A migração aborta se existir qualquer dado fora do Mercado Pago. Ordem: código sem as colunas → migração. | Pedro (escopo); Arquiteto (forma) |

**Coerência com a Política de Privacidade (D2).** A seção 11 de `frontEnd/src/app/privacidade/page.tsx:212-213` diz:
- "Registros de acesso (data, hora e IP): 6 meses". Cobre `security_events` com 190 dias, que também aparecem como "registros de segurança" na linha 63.
- "Logs técnicos de erro e desempenho: de 7 a 30 dias". Cobre `error_logs` 30, `webhook_logs` 30, `slow_request_logs` 14 e `worker_logs` 7.

Os novos eventos não guardam e-mail em claro (`emailHash`). O texto continua coerente.

## 4. Diagnóstico de referência (estado atual)

- **Workers dá 404:** o `.vercelignore` da raiz tem `workers/` sem âncora. Na semântica gitignore, isso exclui `frontEnd/src/app/dev/workers/`. Pela mesma regra, `logs/` excluiria `frontEnd/src/app/dev/logs/`.
- **Trilha de segurança:**
  - `security.service.ts:23-29` descarta eventos de ADMIN/DEV e das rotas `/api/admin`/`/api/dev`, exceto `FORBIDDEN_ACCESS`;
  - `:40` grava em fire-and-forget silencioso;
  - `auth.routes.ts:505,521` grava o e-mail em claro;
  - `account-security.service.ts:75-82` (`auditIdentity`) grava sem IP;
  - `dev.routes.ts:33-38` esconde eventos com IP nulo;
  - `:902-958`: IPs sem validação nem auditoria, e o `DELETE` engole os erros;
  - `webhooks.routes.ts:65-95` (MP) e `:161-163` (Asaas, token inválido) não registram evento de segurança.
- **Motor de alertas** (`services/alert.service.ts`):
  - estado em memória por processo;
  - `:53-71` contam FAILED de todo o histórico;
  - só inicia em `server.ts:128` quando `DISABLE_WORKERS≠true`;
  - `worker.ts` não o inicia;
  - em produção o web roda com `DISABLE_WORKERS=true` (V1), então **o motor hoje não roda**.
- **Bug reports:** anexos no bucket público `R2_BUCKET` (`bug-reports.service.ts:63-65`). `bug-reports/kit.jpeg` é usado por `.email-campaigns/send-cooperforte.ts:11`.

## 5. Etapas

Cada etapa é implantável sozinha e segue a ordem E1 → E2 → E3 → E4 → E5.

### E1 — Remoções, `.vercelignore`, sidebar e rota de correção

**Requisitos funcionais**

E1.1 `.vercelignore`: ancorar na raiz os diretórios de topo. Fica assim: `/BackEnd/`, `/database/`, `/workers/`, `/docs/`, `/logs/`, `/backups/`, `/exports/`, `/artifacts/`. Manter como estão as entradas `.git/`, `.codex/`, `.claude/`, `.planning/`, `.wrangler/`, `.vscode/`, `.idea/`, `.env`, `.env.*` e as que começam com `**/`.

E1.1b `.gitignore` (raiz), mesma causa da E1.1: `logs/` (linha 27) casa `frontEnd/src/app/dev/logs/**`, e `BackEnd/src/scripts/*` (linha 74) casa `BackEnd/src/scripts/bug-reports/**`. Os dois diretórios são criados na E3 e na E4 e ficariam fora do commit e do deploy. Correção por negações estreitas: `!frontEnd/src/app/dev/logs/` logo após `logs/`, e `!BackEnd/src/scripts/bug-reports/` no bloco de exceções de `BackEnd/src/scripts/*`. Não ancorar `logs/`, porque isso passaria a versionar `BackEnd/logs/`. A exceção de `bug-reports` sai junto com o script na E4.

E1.2 Remover Bugs:
- frontend: `frontEnd/src/app/relatar-bug/` (pasta inteira) e `frontEnd/src/app/dev/bug-reports/`;
- backend:
  - `BackEnd/src/modules/bug-reports/` (pasta inteira);
  - import e registro em `app.ts:70` e `:223`;
  - em `dev.routes.ts`, `BUG_REPORT_STATUSES`/`isBugReportStatus` (:19-24), o import `bugReportsService` (:16) e as rotas `/bug-reports*` (:270-444);
  - em `services/rate-limit-policies.ts`, a política `bugReport` (:38) e a entrada `'POST /api/bug-reports'` (:107);
  - testes: o caso `bugReport` em `rate-limit-policies.test.ts:22` e `rate-limit-paridade.integration.test.ts:25`, e o caso "bug report" em `lib/__tests__/sharp-pipelines.test.ts:56`.
- **Os modelos `BugReport`, `BugReportAttachment`, o enum `BugReportStatus` e as relações em `Usuario` (schema.prisma:65-66) ficam no schema até a E4.** Acrescente o comentário `/// Removido do código na E1; DROP na E4 (Spec Revisão do Painel DEV)`. Não gere migração na E1.

E1.3 Remover Relatório: `frontEnd/src/app/dev/financeiro/` e a rota `GET /financeiro` (`dev.routes.ts:825-893`).

E1.4 Remover Testes k6: `frontEnd/src/app/dev/testes/` e as rotas `POST|GET /testes`, `DELETE /testes/:id` (`dev.routes.ts:973-1040`).

E1.5 Remover Workers: `frontEnd/src/app/dev/workers/` e `GET /workers` (`dev.routes.ts:707-727`). O conteúdo volta dentro de Filas, na E3.

E1.6 Remover `POST /fix/reprocessar-pedidos-aprovados` (`dev.routes.ts:1042-1165`).

E1.7 Remover os imports que ficarem sem uso (`mpGateway`, `confirmarOuReparar` e outros que o `tsc` apontar).

E1.8 Em `alert.service.ts:127-134`, trocar o texto de diagnóstico que cita `/dev/workers` por `/dev/queues`.

E1.9 Sidebar responsiva e menu novo (seção 9.1). Entre E1 e E3 o menu ainda mostra Segurança e Incidentes apontando para as telas atuais. A Central entra no menu na E3.

E1.10 Ajuste de contêiner em todas as telas `/dev` restantes (seção 9.4).

**Critérios de aceite E1**
- A1.1 `git grep -n -i "bug-report\|bugReport\|relatar-bug" -- BackEnd/src frontEnd/src` não devolve nada. As exceções são `schema.prisma` e as migrações.
- A1.2 `git grep -n "dev/financeiro\|dev/testes\|dev/workers\|cp:test_runs\|reprocessar-pedidos" -- BackEnd/src frontEnd/src` não devolve nada.
- A1.3 Em produção, `POST /api/bug-reports`, `GET /api/dev/financeiro`, `GET /api/dev/testes`, `GET /api/dev/workers` e `POST /api/dev/fix/reprocessar-pedidos-aprovados` respondem 404.
- A1.4 A aba Source do deploy na Vercel contém `frontEnd/src/app/dev/` com todas as subpastas restantes.
- A1.5 Itens 9.1 verificados: 375 px, 768 px, 1280 px, teclado, Escape, foco devolvido, clique repetido e movimento reduzido.
- A1.6 `BackEnd: npm run build && npm test` e `frontEnd: npm test && npm run build` passam. Lint do frontEnd com linha de base: o `npm run lint` já falha no HEAD `cbe63f0` (20 erros e 115 avisos, todos preexistentes: 14 `no-explicit-any`, 4 `no-require-imports` em `scripts/verify-presskit-ui.cjs` e 2 `react/no-unescaped-entities`). Critério: (a) os totais de erros e avisos não sobem; (b) arquivos criados têm 0 erros e 0 avisos; (c) nenhuma mensagem do eslint cai em linha alterada dos arquivos modificados. Zerar a dívida preexistente fica fora do escopo. A E3b remove 8 desses erros (security, incidents e webhooks), e a linha de base passa a no máximo 12 erros.
- A1.7 `git check-ignore --no-index -v` em `frontEnd/src/app/dev/logs/page.tsx` e em `BackEnd/src/scripts/bug-reports/apagar-anexos.ts` não devolve nada. `BackEnd/logs/` continua ignorado.

### E2 — Trilha de segurança, auditoria de IPs, motor de alertas, índices e retenção

**E2.1 Catálogo único de eventos** (`BackEnd/src/services/security.service.ts`)
- Exportar `SECURITY_EVENTS` (array `as const`) e o tipo `SecurityEventType` derivado. É a fonte única do nome dos eventos, usada pelo Zod da API (E3) e pelo tipo de `auditIdentity`.
- Valores:
  - acesso: `LOGIN_OK`, `LOGIN_FAILED`, `REFRESH_FAILED`, `RATE_LIMIT_HIT`, `ORIGIN_BLOCKED`, `FORBIDDEN_ACCESS`, `RESET_REQUESTED`;
  - Google: `GOOGLE_STARTED`, `GOOGLE_PENDING`, `GOOGLE_CALLBACK_REJECTED`;
  - outros: `CUPOM_RESTRITO_NEGADO`, `WEBHOOK_SIGNATURE_INVALID`;
  - identidade: `ACCOUNT_PROOF_VERIFIED`, `EMAIL_CHANGE_REQUESTED`, `EMAIL_CHANGED`, `GOOGLE_LOGIN_OK`, `GOOGLE_LINKED`, `GOOGLE_PROFILE_COMPLETED`, `GOOGLE_ACCOUNT_CREATED`, `MAGIC_LINK_USED`, `PASSWORD_RESET_USED`, `ADMIN_RECOVERY_AUTHORIZED`.
- Exportar também `IDENTITY_EVENTS`, o subconjunto de identidade. `auditIdentity` passa a aceitar `event: IdentityEventType` em vez de `string`.
- Removidos: `DEV_ACCESS`, `RESET_USED`, `MAGIC_LINK_SENT`. Remover o comentário de `auth.middleware.ts:216`.

**E2.2 `logSecurityEvent`**
- Remover os descartes por `userTipo` e por rota (`:22-29`). Todos os eventos são gravados.
- Se `userTipo` vier, gravar `details.userTipo` (`'ATLETA' | 'ADMIN' | 'DEV'`), mesclado aos `details` existentes.
- Se `details.email` for string, substituir por `details.emailHash = fingerprintEmailForSecurityLog(email)`. A função é um HMAC-SHA256 com a mesma chave de `fingerprintCpfForSecurityLog` sobre `security:email:${normalizeEmail(email)}`, usando o `normalizeEmail` já usado em `auth.routes.ts`. Mesmo padrão do CPF (`:33-39`), em lugar único: nenhum emissor muda para isso.
- Falha de gravação: trocar `.catch(() => {})` por `.catch((err) => registrarFalhaGravacaoSeguranca(data.event, err))`. A função nova, exportada do mesmo arquivo, faz duas coisas:
  - `console.error('[security-log-falha]', { event, erro: err.message })`, sem `details`;
  - em Redis, best-effort: `INCR cp:seguranca:falhas_gravacao:<YYYY-MM-DD em America/Sao_Paulo>` e `EXPIRE` de 8 dias. Erros do Redis são ignorados, com log.
- A gravação continua sem bloquear a resposta HTTP.
- `cupom-validacao.service.ts:85-95`: trocar o `.catch(() => {})` por `registrarFalhaGravacaoSeguranca('CUPOM_RESTRITO_NEGADO', err)`.

**E2.3 Emissores**
- `auth.routes.ts:515` (`METHOD_UNAVAILABLE`): incluir `userAgent`, `userId: usuario.id` e `details: { reason: 'METHOD_UNAVAILABLE', email: body.email }`. O e-mail vira hash em E2.2.
- `auth.routes.ts:942` (`POST /api/auth/esqueci-senha`): depois de validar o schema, emitir `RESET_REQUESTED` sempre, exista a conta ou não. Campos: `ip`, `userAgent`, `route: '/api/auth/esqueci-senha'`, `details: { email }`. A resposta genérica continua igual.
- `webhooks.routes.ts`:
  - nos dois ramos de falha de assinatura do Mercado Pago (`:66-76` ausente, `:87-95` inválida), emitir `WEBHOOK_SIGNATURE_INVALID` com `ip: request.ip`, `userAgent`, `route: '/api/webhooks/mercadopago'` e `details: { gateway: 'mercadopago', motivo: 'ausente' | 'invalida', notificationType }`;
  - Asaas: legado e desativado (`integracaoAsaasAtiva()` sempre falso, rota respondia 410). Decisão de Pedro (15/12): as rotas `POST` e `GET /api/webhooks/asaas` e a função `integracaoAsaasAtiva` são removidas, sem evento de segurança. O restante do código Asaas (gateway, `asaas_subcontas`, colunas e jobs) sai na E5 (D15);
  - `webhook_logs` não muda.
- `auditIdentity(tx, event, userId, details, actorId, origem?)`: novo parâmetro opcional `origem?: { ip?: string; userAgent?: string }`. Com ele:
  - grava `ip` e `userAgent` no `securityEvent`;
  - grava `ipAddress` e `userAgent` no `logAuditoria`.
- Os 10 chamadores passam a origem. Rotas usam `request.ip` e `request.headers['user-agent']`. Serviços chamados por rota recebem a origem como parâmetro novo, repassado pela rota:
  - `account-proof.service.ts:82`;
  - `email-change.service.ts:30,62`;
  - `google.routes.ts:62,76`;
  - `identity-policy.service.ts:142,160`;
  - `identity.routes.ts:140`;
  - `magic-link.service.ts:97`;
  - `password-reset.service.ts:207`.
- Chamador sem request disponível (job de worker) não passa origem. Isso não é erro.

**E2.4 Serviço de IPs** (`BackEnd/src/services/ip-ban.service.ts`, novo, no modelo de `cpf-ban.service.ts`). Lugar único das regras de ban e de IP confiável do painel.
- `banirIp({ ip, motivo, duracaoHoras?, solicitante: { id, ip, userAgent } })`:
  - IP inválido gera `IP_INVALIDO`;
  - IP canônico igual ao canônico de `solicitante.ip` gera `IP_DO_SOLICITANTE`;
  - IP em `trusted_ips` gera `IP_CONFIAVEL`;
  - grava com upsert em `ip_bans`: `ativo=true`, `motivo`, `banidoPorId`, `banidoEm=now()` e `expiresAt = duracaoHoras ? now()+duracaoHoras : null`. O padrão é permanente (D8);
  - grava `logs_auditoria` (`tipo` CRIAR quando não havia ban ativo, EDITAR caso contrário; `entidade 'IpBan'`; `entidadeId = ban.id`; `descricao 'IP banido pelo painel DEV'`; `dadosAntes`/`dadosDepois` com `{ip, motivo, expiresAt, ativo}`; `ipAddress`, `userAgent` e `usuarioId` do solicitante);
  - tudo numa transação no primary, iniciada por `SELECT pg_advisory_xact_lock(hashtext('ip:' || $ip))`. O lock serializa ban e IP confiável por IP;
  - depois do commit, `recarregarBans({ forcar: true })`.
- `revogarBan({ ip, solicitante })`: sem ban ativo gera `BAN_NAO_ENCONTRADO`. Caso contrário, `ativo=false` mais auditoria (`EDITAR`, `descricao 'Ban de IP revogado pelo painel DEV'`), na mesma transação e com o mesmo lock. Depois, `recarregarBans`.
- `confiarIp({ ip, label, solicitante })`: upsert com `adicionadoPorId` mais auditoria (`CRIAR`/`EDITAR`, `entidade 'TrustedIp'`), na transação e com o lock.
- `removerConfianca({ ip, solicitante })`: inexistente gera `CONFIAVEL_NAO_ENCONTRADO`. Caso contrário, delete mais auditoria (`DELETAR`).
- Forma canônica (`canonicalizarIp`, em `client-ip.service.ts`, lugar único): IPv4 como veio, sem espaços; IPv4 mapeado em IPv6 (`::ffff:a.b.c.d`, também em hexadecimal) vira o IPv4; IPv6 vira a forma comprimida e minúscula (serializador WHATWG, RFC 5952); zona (`%eth0`) ou texto que não é IP é inválido (`IP_INVALIDO`). Vale para o IP informado, para o IP do solicitante, para as chaves do snapshot de bans e para o `request.ip` consultado no middleware. `resolverOrigemDoCliente` regrava o `x-forwarded-for` já na forma canônica, então `request.ip`, `security_events.ip` e o filtro de IPs confiáveis usam o mesmo texto. Linhas antigas fora da forma canônica: V9.

**E2.5 Rotas de IP** (`dev.routes.ts`, mesmos caminhos, handlers finos chamando E2.4, Zod e `detalhesValidacao`)
- `POST /api/dev/ip-bans`, body `{ ip: string, motivo: string 3..500 (trim), duracaoHoras?: int 1..8760 }`:
  - sucesso: 201 `{ ban }`;
  - erros: 400 `VALIDATION_ERROR` ou `IP_INVALIDO`; 409 `IP_CONFIAVEL` ou `IP_DO_SOLICITANTE`.
- `DELETE /api/dev/ip-bans/:ip`: 200 `{ ok: true }`; 404 `BAN_NAO_ENCONTRADO`; 400 `IP_INVALIDO`.
- `GET /api/dev/ip-bans`: `{ bans }` com os bans ativos e não expirados (o mesmo filtro de `ip-ban.middleware.ts:15`). Campos: `id, ip, motivo, banidoEm, expiresAt, banidoPorId`.
- `POST /api/dev/trusted-ips`, body `{ ip, label: string 1..100 }`: 201 `{ trusted }`; erros 400.
- `DELETE /api/dev/trusted-ips/:ip`: 200 `{ ok: true }`; 404 `CONFIAVEL_NAO_ENCONTRADO`.
- `GET /api/dev/trusted-ips`: `{ trusted }`, com `adicionadoPorId`.
- Formato de erro: `{ error: string, code: string, statusCode: number, details? }`.

**E2.6 Motor de alertas** (`services/alert.service.ts`, refatorado)
- O estado vem só do banco. Removem-se `alertStates` em memória, `getAlertStates` e `getDiagnosis`.
- Exporta:
  - `avaliarAlertas(fontes = fontesPadrao, agora = new Date())`, onde `fontes = { obterMetricasInstancias(): Promise<InstanceMetrics[] | null> }` é a costura de teste da fronteira Redis;
  - `iniciarAlertEngine()`, intervalo de 60 s com guarda contra execução sobreposta;
  - `pararAlertEngine()`;
  - `DIAGNOSES`.
- `fontesPadrao.obterMetricasInstancias`: nova função `getPublishedInstancesMetrics()` em `instance.service.ts`. Lê o hash `cp:instances:metrics` com o corte de 90 s, **sem** incluir a instância local, e devolve `null` se o Redis estiver indisponível.
- Checagens:
  - `error_rate_high` (P1): soma de `totalErrors` dividida pela soma de `totalRequests`, com total > 10 e taxa > 0,1;
  - `p95_high` (P2): o maior `p95` entre as instâncias com `totalRequests ≥ 10`, maior que 1000 ms;
  - `email_queue_failed` (P1): `email_jobs` FAILED com `created_at` nos últimos 60 min > 10, **ou** PENDING com `scheduled_at` há mais de 10 min > 50;
  - `notification_queue_stalled` (P1): `notificacao_jobs` FAILED com `created_at` nos últimos 60 min > 0, **ou** PENDING > 50, **ou** PROCESSING com `scheduled_at` há mais de 10 min > 0.
- Fonte indisponível (métricas `null` ou erro de consulta): a checagem fica **sem decisão**, sem abrir nem fechar incidente, e registra `console.error`. Lista vazia de instâncias também fica sem decisão nas checagens HTTP.
- Condição verdadeira: `createMany({ data: [...], skipDuplicates: true })` (`ON CONFLICT DO NOTHING`, garantido pelo índice parcial da migração M2.1), depois `updateMany` da mensagem do incidente aberto.
- Condição falsa: `updateMany({ where: { alert, resolvedAt: null }, data: { resolvedAt: agora } })`.
- Início: `worker.ts` chama `iniciarAlertEngine()` no start e `pararAlertEngine()` no shutdown (`:129-148`). `server.ts:128` continua chamando dentro do bloco `!disableWorkers`, para o desenvolvimento local.
- `GET /api/dev/incidents` (temporária até a E3c) mantém o formato `{ active, recent, alertStates, diagnosis }`:
  - `alertStates` derivado dos incidentes abertos: `{ name: alert, active: true, message, service, detectedAt: startedAt }`;
  - `diagnosis` com `DIAGNOSES[alert]`.

**E2.7 Retenção** (`expiration.worker.ts:291-297`): `security_events` passa a usar `dias(RETENCAO_REGISTRO_ACESSO_DIAS)`. Os demais prazos ficam como estão.

**Migração M2.1** `BackEnd/prisma/migrations/20261220100000_painel_dev_trilha/migration.sql`. Aditiva, com `BEGIN/COMMIT` explícitos como em `20261114120000_runtime_role_grants`:
1. `ALTER TABLE "trusted_ips" ADD COLUMN "adicionado_por_id" TEXT NULL;` sem FK, coerente com `ip_bans.banido_por_id`. No schema: `adicionadoPorId String? @map("adicionado_por_id")`.
2. `CREATE INDEX "security_events_ip_timestamp_idx" ON "security_events"("ip","timestamp");` e `CREATE INDEX "security_events_user_id_timestamp_idx" ON "security_events"("user_id","timestamp");`. No schema: `@@index([ip, timestamp])` e `@@index([userId, timestamp])`.
3. Fechar incidentes abertos duplicados, mantendo aberto só o mais recente de cada `alert`: `UPDATE incidents SET resolved_at = now() WHERE resolved_at IS NULL AND id NOT IN (SELECT DISTINCT ON (alert) id FROM incidents WHERE resolved_at IS NULL ORDER BY alert, started_at DESC, id DESC);`.
4. `CREATE UNIQUE INDEX "incidents_alert_aberto_key" ON "incidents"("alert") WHERE "resolved_at" IS NULL;`. Índice parcial existe só na migração, como no precedente de `20261014120000_presskit` (`:115`). No schema, comentário `///` no modelo `Incident` explicando o índice.
5. `UPDATE "security_events" SET "details" = "details" - 'email' WHERE "details" ? 'email';`.

Não cria tabela, então não há impacto em RLS/`verify-privileges`.

**Script pós-rollout** `BackEnd/prisma/scripts/seguranca-remover-emails.sql`, com o mesmo `UPDATE` do item 5. Npm: `db:seguranca:remover-emails:production` = `node scripts/assert-production-database.mjs && prisma db execute --schema prisma/schema.prisma --file prisma/scripts/seguranca-remover-emails.sql`. Remove o e-mail gravado por instâncias antigas durante o rollout.

**Critérios de aceite E2**
- A2.1 O login por senha de um usuário DEV grava `LOGIN_OK` com `details.userTipo='DEV'`.
- A2.2 `RATE_LIMIT_HIT` e `ORIGIN_BLOCKED` em `/api/admin/*` são gravados.
- A2.3 Nenhum `security_events` criado após a E2 tem `details.email`. `LOGIN_FAILED` tem `details.emailHash` (64 caracteres hex), igual para o mesmo e-mail com caixa diferente.
- A2.4 `POST /api/auth/esqueci-senha` grava `RESET_REQUESTED` com IP, tanto para e-mail existente quanto inexistente.
- A2.5 Os eventos de identidade gravados por rotas HTTP têm `ip` preenchido em `security_events` e em `logs_auditoria.ip_address`.
- A2.6 Webhook MP sem assinatura, ou com assinatura inválida, grava `WEBHOOK_SIGNATURE_INVALID` com IP. `POST` e `GET /api/webhooks/asaas` respondem 404.
- A2.7 Ban e IP confiável: cada operação bem-sucedida gera exatamente 1 linha em `logs_auditoria`. Um erro forçado na gravação da auditoria desfaz o ban.
- A2.8 Os 409/404/400 de E2.5 funcionam. Sem `duracaoHoras`, o ban tem `expiresAt` nulo.
- A2.9 Dois `avaliarAlertas` simultâneos com condição verdadeira resultam em exatamente 1 incidente aberto por `alert`. Com condição falsa, ele é fechado. Com fonte `null`, nada muda.
- A2.10 Depois do deploy, não existe mais de um incidente aberto por `alert` em produção.
- A2.11 A limpeza diária apaga `security_events` com mais de 190 dias e preserva os de 189.
- A2.12 Uma falha simulada na gravação de `security_events` produz o log `[security-log-falha]` e incrementa a chave Redis do dia.
- A2.13 Ban, confiança e bloqueio comparam o IP na forma canônica: confiar `2001:db8::77` e banir `2001:DB8:0:0::77` dá 409 `IP_CONFIAVEL`; banir `::ffff:<IP do solicitante>` dá 409 `IP_DO_SOLICITANTE`; banir `2001:db8:0::78` faz `ipEstaBanido('2001:db8::78')` devolver true.
- A2.14 No shutdown, `pararAlertEngine()` para o agendamento e só resolve depois da avaliação em curso; o banco só é desconectado depois disso.

### E3 — Central de logs, Erros, Webhooks e Filas

Ordem de deploy: E3a (backend com rotas novas, antigas mantidas) → E3b (front) → E3c (backend retira `GET /api/dev/security` e `GET /api/dev/incidents`, e com eles `getTrustedIps`/`excludeTrustedIps` se ficarem sem uso. **Não remover**: `/dashboard` e `/performance` usam essas funções).

**E3.1 Rotas da Central** (`BackEnd/src/modules/dev/logs.routes.ts`, novo, registrado em `app.ts` como `app.register(devLogsRoutes, { prefix: '/api/dev/logs' })`; todas com `preHandler: devMiddleware`; consultas de leitura pelo `prisma` padrão, que usa a réplica)

Cursor: string base64url de `{"t":"<ISO>","id":"<id>"}`. Cursor inválido gera 400 `CURSOR_INVALIDO`. Ordenação `timestamp desc, id desc`, filtro `timestamp <= t AND OR [{timestamp < t}, {timestamp = t, id < id}]`: o `<=` é redundante no resultado, mas limita a varredura do índice, que não usa o `OR`. `take: limit + 1`. O mesmo vale para `criadoEm` (auditoria) e `startedAt` (incidentes). `proximoCursor` só vem quando há mais itens.

1. `GET /api/dev/logs/seguranca`

   Query, com Zod:

   | Parâmetro | Regra | Padrão |
   |---|---|---|
   | `desde`, `ate` | ISO 8601; `desde ≤ ate`; intervalo ≤ 190 dias (senão 400 `PERIODO_INVALIDO`) | `ate` = agora; `desde` = `ate` − 24 h |
   | `eventos` | CSV de valores de `SECURITY_EVENTS`, máx. 20 | — |
   | `ip` | `canonicalizarIp` (E2.4); `null` gera 400. Filtra pela forma canônica | — |
   | `usuarioId` | 1..64 | — |
   | `rota` | prefixo 1..200 (`startsWith`) | — |
   | `privilegiados` | `true`/`false`; `true` filtra `details.userTipo` ∈ {ADMIN, DEV} | — |
   | `incluirConfiaveis` | `true`/`false`; com `false`, `OR [{ip: null}, {ip: {notIn: confiáveis}}]`. **Eventos sem IP sempre aparecem** | `false` |
   | `cursor` | ver acima | — |
   | `limit` | 1..100 | 50 |

   Resposta 200: `{ itens: Array<{ id, timestamp, event, ip, userAgent, userId, route, details, ipConfiavel: boolean, ipBanido: boolean }>, proximoCursor: string | null }`.

2. `GET /api/dev/logs/resumo`: janela de 24 h, com IPs confiáveis excluídos e eventos sem IP incluídos. Resposta 200: `{ eventosPorTipo: Array<{ event, count }>, incidentesAbertos: number, bansAtivos: number, falhasGravacaoHoje: number | null }`. É `null` quando o Redis está indisponível.

3. `GET /api/dev/logs/auditoria`

   | Parâmetro | Regra | Padrão |
   |---|---|---|
   | `desde`, `ate` | intervalo ≤ 366 dias | 30 dias |
   | `entidade` | 1..64, igualdade exata | — |
   | `tipo` | enum `TipoAcao` | — |
   | `usuarioId`, `entidadeId` | 1..64 | — |
   | `cursor` | sobre `criadoEm, id` | — |
   | `limit` | 1..100 | 50 |

   Resposta 200: `{ itens: Array<{ id, criadoEm, usuarioId, autor: { id, nome, email } | null, tipo, entidade, entidadeId, descricao, ipAddress, userAgent }>, proximoCursor }`. **Sem `dadosAntes`/`dadosDepois`**. O `autor` vem de uma segunda consulta pelos `usuarioId` distintos da página.

4. `GET /api/dev/logs/auditoria/:id`: 200 com a linha completa, inclusive `dadosAntes`/`dadosDepois`. 404 `NAO_ENCONTRADO`.

5. `GET /api/dev/logs/incidentes?cursor&limit(1..100, 20)`. Resposta 200: `{ abertos: Array<Incident & { diagnostico: { cause, action } | null }>, historico: Incident[], proximoCursor }`. `abertos` sem paginação (no máximo um por `alert`). `historico` com todos, paginado por `startedAt, id`.

Erros comuns: 400 `VALIDATION_ERROR` (com `details`), 401/403 do `devMiddleware`.

**E3.2 Erros** (`GET /api/dev/errors`, mesmo formato de resposta)
- Zod na query: `page` int 1..10000 (padrão 1); `limit` 1..100 (padrão 20); `sinceHours` 1..720 (padrão 24); `severity` ∈ {WARN, ERROR, FATAL}; `statusCode` int 100..599; `route`, `errorType`, `q` 1..200; `userId` 1..64.
- Inválido gera 400 `VALIDATION_ERROR`. Acaba o 500 por NaN.
- O resto da rota não muda.

**E3.3 Webhooks** (`GET /api/dev/webhooks`)
- Zod: `page` 1..10000; `limit` 1..100 (padrão 20); `sinceHours` 1..720 (padrão 24); `result` ∈ {processed, ignored, error, signature_missing, signature_invalid}; `gateway` ∈ {mercadopago}; `duplicado` true/false.
- `logs` e `total` respeitam os filtros.
- `kpis` acrescenta `assinaturaInvalida` (contagem de `signature_missing` + `signature_invalid` em 24 h). Os campos atuais ficam.

**E3.4 Filas** (`GET /api/dev/queues`, resposta atual mais dois campos)
- `workers: { expiration_worker: { ultimoCiclo: WorkerLog | null, recentes: WorkerLog[] }, email_worker: {…} }`, com os 10 mais recentes de `worker_logs` por `jobName`.
- `bullmq: Array<{ fila: string, contagens: { waiting, active, delayed, failed, completed } | null, erro: string | null }>`. `waiting` é tudo que espera processamento e não está agendado: soma `wait`, `prioritized` e `paused` do BullMQ. Job com `priority` fica em `prioritized` (e-mail e WhatsApp sempre usam prioridade, `email.queue.ts:60,75` e `whatsapp.queue.ts:14-17`). A fila pausada (WhatsApp, `whatsapp.queue.ts:104-110`) guarda em `paused`. `waiting-children` fica fora porque o repositório não usa flows.
  - Usa os getters de `src/queues/`: email, webhook, notificacoes, notificacoes-gerador, expiration, card-processing, pix-geracao, meta-events (só se `META_INTEGRATION_ENABLED === 'true'`, como em `app.ts:493`) e whatsapp.
  - `queue.getJobCounts(...)` com timeout de 2 s por fila. Falha ou timeout vira `contagens: null` e `erro`, sem derrubar a resposta.

**E3.5 Overview** (`GET /api/dev/dashboard`, aditivo): `seguranca: { incidentesAbertos, eventos24h, falhasGravacaoHoje }`, com a mesma semântica do resumo.

**E3.6 Frontend:** seção 9.

**Critérios de aceite E3**
- A3.1 Um evento de identidade sem IP aparece na aba Segurança com o filtro padrão.
- A3.2 Com `incluirConfiaveis=false`, eventos de IP confiável não aparecem. Com `true`, aparecem marcados.
- A3.3 `limit=101` gera 400. Intervalo de 191 dias gera 400.
- A3.4 A paginação por cursor não repete nem pula itens quando entram eventos novos entre as páginas (teste de integração).
- A3.5 Um usuário ADMIN recebe 403 em todas as rotas `/api/dev/logs/*` e gera `FORBIDDEN_ACCESS`.
- A3.6 A lista de auditoria não contém `dadosAntes`/`dadosDepois`. O detalhe contém.
- A3.7 Erros e Webhooks com `page=abc` respondem 400, não 500.
- A3.8 A Filas mostra os workers e as filas BullMQ. Uma fila com erro aparece com aviso e o resto da tela continua carregando.
- A3.9 Depois da E3c, `GET /api/dev/security` e `GET /api/dev/incidents` dão 404, e não há mais referência a eles no front.
- A3.10 `/dev/logs` responde 200 em produção para DEV, o que confirma a correção do `.vercelignore`.
- A3.11 O filtro `ip` da Central usa a forma canônica: um evento em `2001:db8:77::5` aparece com `ip=2001:DB8:77:0:0:0:0:5`; `ip` com zona (`fe80::1%eth0`) dá 400.
- A3.12 Em `/api/dev/queues`, `waiting` conta jobs com prioridade e de fila pausada: 2 jobs com prioridade e 1 sem dão 3; depois de pausar a fila e acrescentar 1 job, dão 4.
- A3.13 Em 375 px, nenhuma tela `/dev` alterada na E3b (Central em todas as abas, Erros, Webhooks, Filas e Overview) rola horizontalmente: `document.documentElement.scrollWidth <= innerWidth`. As tabelas rolam no próprio contêiner. O `IpAcaoDialog` abre centralizado em 375 px e em 1280 px.
- A3.14 Depois de uma ação de IP concluída, o foco nunca fica no `body`: na Segurança vai para a seção "Eventos de segurança"; na aba IPs, revogar leva a "Bans ativos", remover leva a "IPs confiáveis", e as ações pelos formulários mantêm o foco no botão do formulário.

### E4 — Limpeza do R2 e DROP

E4.1 Script `BackEnd/src/scripts/bug-reports/apagar-anexos.ts`. Npm: `bug-reports:apagar-anexos` (local, com `assert-local-database.mjs`) e `bug-reports:apagar-anexos:production` (com `assert-production-database.mjs`).
- Lê as chaves por SQL (`$queryRaw`: `SELECT id, bug_report_id, key, size_bytes FROM bug_report_attachments`), sem depender dos modelos Prisma.
- Uma chave só é elegível se for exatamente `bug-reports/<bug_report_id>/<arquivo>`: começa com `bug-reports/${bug_report_id}/`, sem `..` e sem segmentos vazios. As demais são reportadas como "ignorada" e não apagadas.
- **Nunca lista nem apaga por prefixo.**
- Padrão: dry-run. Mostra o total de linhas, de elegíveis, de ignoradas e de bytes. Com `--listar`, imprime as chaves elegíveis.
- `--conferir` (só leitura): imprime o destino (`bucket` e host do endpoint) e faz `HeadObjectCommand` por chave elegível, em lotes de 10, com os totais `existem`, `já inexistentes` e falhas de consulta. Motivo: no R2/S3, `DeleteObject` de chave inexistente responde 204, então a exclusão sozinha não distingue bucket ou endpoint errados de chaves já apagadas.
- `--executar`: faz a conferência; com qualquer falha de consulta, não apaga nada e sai com 1. Senão, `DeleteObjectCommand` (`Bucket: env.R2_BUCKET`) só nas chaves que existem, em lotes de 10 concorrentes. `NoSuchKey`/404 na exclusão contam como sucesso (corrida). No fim, "apagadas X de N existentes" e falhas. Código de saída 1 se houver falha.
- Nunca imprime URL completa, credencial nem conteúdo. Do endpoint, só o host.

E4.2 Migração `20261221100000_remover_bug_reports`, **destrutiva e irreversível**:
- `BEGIN; DROP TABLE "bug_report_attachments"; DROP TABLE "bug_reports"; DROP TYPE "BugReportStatus"; COMMIT;`
- No mesmo commit, remover do `schema.prisma` os modelos, o enum e as relações de `Usuario` (`:65-66`).
- Só pode ser commitada depois de um `--executar` em produção com 0 falhas.
- Logo após o `BEGIN`: `SET LOCAL lock_timeout = '2s'; SET LOCAL statement_timeout = '60s';`. O `DROP TABLE "bug_reports"` remove as FKs para `usuarios` e pede `AccessExclusiveLock` nela; sem limite, a espera travaria login e requisições autenticadas. Se o lock não sair, a transação desfaz tudo: `db:resolve-rolled-back:production` e nova tentativa (runbook de roles, seção de `lock_timeout`). Aplicar em horário de pouco tráfego.

E4.3 `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql`: as linhas de `bug_reports`/`bug_report_attachments` passam a usar `ALTER TABLE IF EXISTS`. As de `DROP POLICY` usam `DROP POLICY IF EXISTS ... ON` para essas tabelas. Se o `IF EXISTS` da policy falhar por tabela inexistente, remova as linhas dessas duas tabelas do arquivo e registre no topo um comentário explicando que as tabelas foram removidas na E4.

**Critérios de aceite E4**
- A4.1 O dry-run em produção mostra elegíveis + ignoradas = total.
- A4.2 Antes de apagar, `--conferir` mostra o destino esperado e `existem` > 0. `--executar` termina com 0 falhas e "apagadas" igual a `existem`. Uma conferência posterior mostra `existem 0` e 0 falhas de consulta.
- A4.3 `https://<R2_PUBLIC_BASE_URL>/bug-reports/kit.jpeg` continua respondendo 200.
- A4.4 `npm run db:deploy:production` aplica a migração e `verify-privileges --expect=schema` passa.
- A4.5 `git grep -n -i "bug_report\|BugReport" -- BackEnd/src BackEnd/prisma/schema.prisma` não devolve nada.

### E5 — Remoção do Asaas

Pré-condições: E4 concluída (M4.1 aplicada) e V7 e V8 com o resultado esperado (seção 12).

E5.1 Código (`BackEnd/`, mais uma tela do front):
- apagar `src/services/gateway/asaas.gateway.ts`;
- `src/services/gateway/index.ts`: sem import e export de `asaasGateway`, sem o ramo `PAYMENT_GATEWAY === 'asaas'` e sem `gatewaySource === 'ASAAS'`. `gatewayParaPagamento` devolve o mock (testes e perfil local) ou `mpGateway`, como já faz para toda fonte que não é Asaas;
- `src/services/gateway/gateway-persistence.ts`: `camposGatewayPagamento` deixa de escrever `gatewayId`; `criarPagamentoGatewayIdempotente` perde o ramo por `gatewayId`; `idConsultaGateway` lê `mercadopagoOrderId` (Orders API) ou `mercadopagoId`. O campo `gatewayId` de `GatewayPaymentIdentity` e dos parâmetros de `gateway.port.ts` é o ID genérico devolvido pelo port e fica;
- `src/services/circuit-breaker.service.ts`: sai `asaasCircuitBreaker`;
- `src/workers/webhook.worker.ts`: saem o ramo `source === 'ASAAS'` e o campo `gatewayPaymentId`. Um job com `source` diferente de `MERCADOPAGO` falha com `WEBHOOK_SOURCE_NAO_SUPORTADO`, registrado como as demais falhas. Os ramos "pagamento não encontrado, descartar job", que só valiam para Asaas, passam a ser sempre erro;
- saem os selects de `Pagamento.gatewayId` (`payment-attempt.service.ts`, `unpaid-finalization.service.ts`, `troca-kit.service.ts`, `dev.routes.ts` em `/payments`) e, no front, o tipo e o fallback em `frontEnd/src/app/dev/payments/page.tsx:36,157`;
- `src/config/env.ts`: `PAYMENT_GATEWAY: z.enum(['mercadopago', 'mock'])` e saem as 11 `ASAAS_*`. Com `PAYMENT_GATEWAY=asaas`, o env não carrega, de propósito: uma configuração que pede um gateway inexistente deve impedir a subida (por isso a V8);
- `scripts/setup-local-env.mjs:19`: sai `ASAAS_[A-Z_]+|` da lista de credenciais copiadas. `docs/operations/local-development.md:40`: sai "e Asaas".

E5.2 Schema: remover `model AsaasSubconta` e a relação `asaasSubconta` de `Evento` (`:192`), `Pagamento.gatewayId` (`:470-471`) e `WebhookJob.gatewayPaymentId` (`:1877`). Atualizar os comentários: `gatewaySource` é `MERCADOPAGO` em todo pagamento criado pelo código, mais 4 linhas `MANUAL_IMPORTACAO` inseridas fora do código em 06/05/2026 (V7), que `gatewayParaPagamento` trata como Mercado Pago; `WebhookJob.source` é sempre `MERCADOPAGO`.

E5.3 Migração `20261222100000_remover_asaas` (M5.1), **destrutiva e irreversível**:
- trava: `LOCK TABLE asaas_subcontas, pagamentos, webhook_jobs IN ACCESS EXCLUSIVE MODE` com `lock_timeout` de 5 s. Em seguida, num bloco `DO`, `RAISE EXCEPTION` só com sinal real de Asaas (Pedro, 15/12/2026): linha em `asaas_subcontas`; pagamento com `gateway_source` `ASAAS` (sem diferenciar caixa); pagamento com `gateway_id` preenchido e diferente do `mercadopago_id`; ou `webhook_job` com `source` diferente de `MERCADOPAGO` ou com `gateway_payment_id` preenchido. `MANUAL_IMPORTACAO` e `gateway_id` igual ao `mercadopago_id` passam. Como a contagem acontece com a escrita bloqueada, nada é gravado entre a conferência e o DROP. É assim que a afirmação de Pedro é verificada no próprio deploy;
- depois: `DROP TABLE asaas_subcontas`, `ALTER TABLE pagamentos DROP COLUMN gateway_id` (o índice único sai junto) e `ALTER TABLE webhook_jobs DROP COLUMN gateway_payment_id`;
- só é aplicada com o código da E5 já em produção, porque o código anterior lê `gateway_id`. Fica em commit separado do código;
- deve rodar em horário de pouco tráfego: a trava bloqueia `pagamentos` enquanto conta.

E5.4 `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql`: `ALTER TABLE "asaas_subcontas"` passa a `ALTER TABLE IF EXISTS`, como na E4.3.

E5.5 Railway (Pedro, depois do deploy do código): remover as 11 `ASAAS_*` de todos os serviços. O schema do env descarta chaves desconhecidas, então a ordem não quebra nada. O mesmo vale para o `.env.main` local de Pedro.

**Critérios de aceite E5**
- A5.1 V7 sem sinal de Asaas (critérios da V7, §12) e V8 confirmada, antes do deploy do código.
- A5.2 `git grep -n -i "asaas" -- BackEnd/src BackEnd/scripts BackEnd/prisma/schema.prisma frontEnd/src docs/operations/local-development.md` não devolve nada. Exceções explícitas, que são histórico e não se alteram: `BackEnd/prisma/migrations/**`, `BackEnd/prisma/rollback/20261114121000_rls_deny_by_default.down.sql` (linhas com `IF EXISTS`), `database/init.sql` (script legado do Postgres local), `docs/operations/reports/2026-12-inventario-erros-internos.md` e `docs/superpowers/plans/2026-06-11-whatsapp-automacao-evolution-go.md`. Também ficam (revisão da 5.1, 15/12/2026): os testes que provam a ausência do Asaas (`webhook-assinatura-evento.test.ts`: `/api/webhooks/asaas` responde 404; `dev-painel.integration.test.ts`: `gateway=asaas` dá 400; `env-zod-defaults.test.ts`: `PAYMENT_GATEWAY=asaas` é recusado) e o comentário `///` de `Pagamento.gatewaySource` ("Asaas removido na E5"). O laboratório de Pedro (`BackEnd/src/scripts/lab/`, não versionado) está fora do critério.
- A5.3 Com `PAYMENT_GATEWAY=asaas`, o env não carrega (teste unitário).
- A5.4 O worker recusa um job com `source` diferente de `MERCADOPAGO` sem consultar o gateway. O teste de troca desativada passa com job e pagamento do Mercado Pago (integração).
- A5.5 No banco de testes, a M5.1 aborta e não remove nada quando existe um `webhook_job` com `source='ASAAS'`, um pagamento com `gateway_source='ASAAS'` ou um pagamento com `gateway_id` diferente do `mercadopago_id`. Com só um pagamento `MANUAL_IMPORTACAO` e um com `gateway_id` igual ao `mercadopago_id`, ela aplica e os dois continuam lá. O `.down.sql` roda sem erro depois dela.
- A5.6 Em produção: `db:deploy:production` aplica a M5.1 e `verify-privileges --expect=schema` passa; `to_regclass('public.asaas_subcontas')` é nulo; `pagamentos.gateway_id` e `webhook_jobs.gateway_payment_id` não existem; o primeiro webhook do Mercado Pago depois do deploy chega a `DONE`.

## 6. Segurança e autorização

- Todas as rotas novas ou alteradas sob `/api/dev` usam `preHandler: devMiddleware`. A autorização é do backend; o `proxy.ts` do front é conveniência.
- Dados pessoais:
  - e-mail só como `emailHash` em `security_events`;
  - a lista de auditoria vem sem `dados_*`;
  - o front não grava logs em `localStorage` nem no console;
  - o conteúdo de `details` e `userAgent` é exibido como texto, escapado pelo React, nunca como HTML. São dados controlados por atacante.
- Ban:
  - não é possível banir o próprio IP nem IP confiável;
  - toda alteração de IP fica auditada na mesma transação;
  - `recarregarBans` propaga em até 30 s para as outras instâncias (`ip-ban.middleware.ts:4`).
- O `request.ip` é o IP real repassado pelo proxy da Vercel com segredo. Para webhooks, ver a verificação V3.

## 7. Contratos removidos ou alterados (resumo)

| Rota | E1 | E2 | E3 |
|---|---|---|---|
| `POST /api/bug-reports`, `/api/dev/bug-reports*`, `/api/dev/financeiro`, `/api/dev/testes*`, `/api/dev/workers`, `/api/dev/fix/*` | removidas | | |
| `/api/dev/ip-bans*`, `/api/dev/trusted-ips*` | | validação, códigos de erro, campos novos | |
| `/api/dev/incidents` | | origem no banco, formato mantido | removida (E3c) |
| `/api/dev/security` | | | removida (E3c) |
| `/api/dev/logs/*` | | | novas |
| `/api/dev/errors`, `/webhooks`, `/queues`, `/dashboard` | | | validação e campos aditivos |

## 8. Migrações (ordem)

1. **M2.1** (E2), aditiva mais limpeza de dados: a remoção do e-mail é irreversível, aprovada pela D2. A coluna, os índices e o índice parcial são reversíveis com `DROP`.
2. **M4.1** (E4), destrutiva: só depois do script E4.1 sem falhas.
3. **M5.1** (E5), destrutiva, com trava de dados: só com o código da E5 em produção e a V7 sem sinal de Asaas.

Nenhuma migração cria tabela ou papel.

## 9. Frontend

### 9.1 Shell e sidebar (E1)

**Arquivos**
- `frontEnd/src/app/dev/_components/dev-nav.ts`: fonte única do menu, `Array<{ grupo: string, itens: Array<{ href, label, icon }> }>`. Os ícones atuais (paths SVG) ficam.
  - "Monitoramento": Overview, Performance, Erros, Pagamentos, Webhooks, Filas, Cache/Redis.
  - "Segurança e acessos": Segurança (`/dev/security`) e Incidentes (`/dev/incidents`) até a E3; a partir da E3, **Central de logs** (`/dev/logs`) no lugar das duas. Depois, Acessos Admin e Acessos Presskit.
- `DevNavList.tsx`: `<nav aria-label="Console DEV">` com grupos (`<h2>` visual pequeno e `<ul>`). Recebe `pathname` e `onNavigate?`. O item ativo usa `pathname === href || pathname.startsWith(href + '/')` e recebe `aria-current="page"`. Links com `next/link`.
- `DevMobileMenu.tsx`: botão e `<dialog>`. Dono único do estado `open`.
- `frontEnd/src/app/dev/layout.tsx`: mantém a checagem de `/auth/me` (`:40-57`). Monta o shell: `<div class="min-h-dvh bg-slate-950 lg:flex">`, `<aside>` desktop, barra superior mobile e `<main tabIndex={-1} class="min-w-0 flex-1 focus:outline-none">` (destino do foco quando o menu fecha por troca para desktop).

**Desktop (≥ 1024 px, `lg`)**
- `<aside class="hidden lg:flex lg:sticky lg:top-0 lg:h-dvh w-56 shrink-0 flex-col overflow-y-auto">`, com cabeçalho "DEV Console", `DevNavList` e rodapé (e-mail, "← Site"), como hoje.

**Mobile (< 1024 px)**
- Barra `lg:hidden sticky top-0` com o título e `<button type="button" aria-controls="dev-menu" aria-expanded={open} aria-label="Abrir menu">`.
- `<dialog id="dev-menu" aria-label="Menu do console DEV" class="dev-menu-dialog">`, com botão "Fechar menu" e o mesmo conteúdo do aside.
- Abrir: handler chama `ref.showModal()` e `setOpen(true)`.
- Fechar: `ref.close()`, disparado por:
  - o botão fechar;
  - clique num link (`onNavigate`);
  - clique no backdrop (`onClick` com `event.target === dialogRef.current`; o conteúdo interno preenche o dialog, sem padding no elemento dialog);
  - Escape (nativo, evento `cancel`);
  - `matchMedia('(min-width: 1024px)')` passando a casar (listener num Effect, com `removeEventListener` no cleanup).
- O evento `close` do dialog faz `setOpen(false)` e devolve o foco ao botão do menu. Exceção: quando o fechamento vem da troca para ≥ 1024 px, o botão está oculto (`lg:hidden`) e não recebe foco. O menu chama `onFecharNoDesktop`, passado pelo layout, que foca o `<main>` (`tabIndex={-1}`). O foco nunca cai no `<body>`.
- O estado React acompanha o dialog. Não há estado de "animando".
- Clique repetido: abrir com o dialog aberto não faz nada (`if (!dialog.open)`); fechar com ele fechado também não.

**Animação (CSS puro em `frontEnd/src/app/globals.css`; só `transform` e `opacity`, custo de composição)**
- `.dev-menu-dialog`:
  - `position: fixed; inset: 0 auto 0 0; margin: 0; height: 100dvh; max-height: none; width: min(18rem, 85vw); padding: 0`;
  - estado base `transform: translateX(-100%); opacity: 0`;
  - `transition: transform 180ms cubic-bezier(.4,0,1,1), opacity 180ms cubic-bezier(.4,0,1,1), overlay 180ms allow-discrete, display 180ms allow-discrete`.
- `[open]`: `transform: none; opacity: 1; transition-duration: 250ms; transition-timing-function: cubic-bezier(.2,0,0,1)`, com `@starting-style { .dev-menu-dialog[open] { transform: translateX(-100%); opacity: 0 } }`.
- `::backdrop`: `background: rgb(0 0 0 / .6)` com transição só de `opacity`. Sem `backdrop-filter`.
- `@media (prefers-reduced-motion: reduce)`: `transform: none` em todos os estados e transição só de `opacity` em 120 ms linear.
- `:root:has(.dev-menu-dialog[open]) { overflow: hidden; }` para travar a rolagem, sem JS.
- Navegador sem `@starting-style` abre sem animação e continua funcional. É degradação aceita.

**Proibido no shell:** `setTimeout` para esperar animação, `z-index` arbitrário, `document.querySelector`, nova dependência de animação.

### 9.2 Central de logs (E3b): `frontEnd/src/app/dev/logs/`

**Estrutura**
- `page.tsx`: lê `?aba=seguranca|auditoria|incidentes|ips` (padrão `seguranca`) com `useSearchParams`. A URL é a fonte da aba. Navegação entre abas por `<nav aria-label="Seções da central">` com `Link` e `aria-current="page"`. No topo, um cartão de resumo (`/logs/resumo`) carregado uma vez e no botão "Atualizar".
- `_components/useLogsPaginados.ts`: hook usado pelas 3 abas paginadas. Recebe `url` e `filtros`; devolve `{ status: 'carregando' | 'pronto' | 'erro' | 'vazio', itens, carregarMais, recarregar, carregandoMais, erro }`.
  - Novo filtro: AbortController cancela a requisição anterior, a lista zera e a primeira página é buscada.
  - `carregarMais` usa o `proximoCursor` e acrescenta itens. Fica desabilitado enquanto carrega e some sem cursor.
  - O unmount aborta.
  - A resposta de uma requisição abortada nunca aplica estado.
- `_components/SegurancaAba.tsx`:
  - formulário de filtros (período 1 h/24 h/7 dias/30 dias/190 dias ou datas, eventos em multiseleção do catálogo, IP, usuário, rota, privilegiados, incluir confiáveis), aplicado só no submit;
  - tabela com expansão de linha mostrando `details` em `<pre>` (texto);
  - ações por linha com IP: "Banir IP" e "Marcar como confiável", que abrem `IpAcaoDialog`. Indicadores "confiável" e "banido".
- `_components/AuditoriaAba.tsx`: filtros (período, entidade, tipo, usuário, entidade ID) e tabela. Clique na linha busca `/auditoria/:id` e mostra `dados_antes`/`dados_depois` em `<pre>`, com estados de carregamento e erro.
- `_components/IncidentesAba.tsx`:
  - "Abertos", com diagnóstico, e "Histórico", paginado;
  - auto-refresh de 30 s só dos abertos, com o `useAutoRefresh` revisado. O histórico não se atualiza sozinho.
- `_components/IpsAba.tsx`:
  - listas de bans ativos (IP, motivo, desde, expira em ou "Permanente", ação Revogar) e de IPs confiáveis (IP, rótulo, desde, ação Remover);
  - formulários "Banir IP" (IP, motivo, duração: **Permanente (padrão)**, 1 h, 24 h, 7 dias, 30 dias) e "Adicionar IP confiável" (IP, rótulo).
- `_components/IpAcaoDialog.tsx`: `<dialog>` modal para banir, confiar, revogar e remover. Mostra o IP e os campos exigidos. O botão de confirmar fica desabilitado durante o envio. Erros da API (`error`) aparecem no dialog com `aria-live="polite"`. Centralizado (`m-auto`: o preflight do Tailwind 4 zera a margem do dialog). No sucesso, fecha (o dialog devolve o foco ao botão de origem) e só depois avisa o pai, que recarrega a aba afetada. Se o botão de origem vai sumir (Segurança recarrega a lista; IPs: revogar e remover), o pai leva o foco à seção afetada (`tabIndex=-1`); o foco nunca cai no `body`. Preservar as páginas já carregadas da Segurança depois da ação fica fora do escopo. É usado por Segurança e IPs.

**Estados:** carregando (skeleton ou spinner), vazio ("Nenhum evento no período"), erro (mensagem e "Tentar de novo"). Nenhum `.catch(() => {})` silencioso.

**Tipos:** um `logs/_components/tipos.ts` com os tipos das respostas da seção 5. A resposta é validada na fronteira com `zod` (dependência existente) antes de virar estado.

### 9.3 Erros, Webhooks e Filas (E3b)

- **Erros** (`app/dev/errors/page.tsx`):
  - filtros aplicados só no submit; `load` deixa de depender de `filters` digitados (hoje `:86-105` refaz a busca a cada tecla);
  - AbortController por requisição;
  - estado de erro visível no lugar de `.catch(() => {})` (`:101`);
  - período 1 h/24 h/7 dias/30 dias (`sinceHours` 1/24/168/720).
- **Webhooks:** filtros de resultado, gateway, período e duplicado; KPI "Assinatura inválida 24 h"; paginação com os tetos; estados de erro e vazio.
- **Filas:** novas seções "Workers (último ciclo)" (expiration e email, com tabela das 10 execuções) e "Filas BullMQ" (tabela de contagens com aviso por fila em erro).
- **Overview:** dois cartões com link para `/dev/logs?aba=incidentes` e `/dev/logs?aba=seguranca`: incidentes abertos e eventos de segurança em 24 h. Mais um aviso quando `falhasGravacaoHoje > 0`.
- **Removidos na E3b:** `app/dev/security/` e `app/dev/incidents/`. O menu troca para "Central de logs".
- **`hooks/useAutoRefresh.ts`** (usado por todas as telas com polling):
  - o callback pode devolver Promise;
  - não dispara outro ciclo enquanto o anterior não terminou;
  - pausa com `document.visibilityState === 'hidden'` (listener `visibilitychange` com cleanup) e roda uma vez imediatamente ao voltar a ficar visível.
  - A assinatura atual continua compatível.

### 9.4 Contêiner das telas (E1)

Em todas as telas `/dev` restantes, o contêiner raiz passa de `p-8` para `p-4 sm:p-6 lg:p-8`, e cada `<table>` fica dentro de `<div class="overflow-x-auto">`. Na Performance, só isso: nenhuma mudança de dados ou lógica. Nas telas da E3b, o wrapper com rolagem também é `relative`: o texto `sr-only` (`position:absolute`) do cabeçalho de ações não pode escapar dele. Item de grid que contém tabela usa trilha `minmax(0,1fr)` (`grid-cols-1`), nunca a trilha implícita `auto`. Nenhuma tela `/dev` alterada na E3b rola horizontalmente em 375 px (A3.13).

### 9.5 Verificação de performance

Na build de produção, com DevTools Performance e CPU 4×:
- abrir e fechar o menu 10 vezes rapidamente, sem long task acima de 50 ms nem layout na transição (só composição);
- na Central, carregar 5 páginas de 50 itens com React Profiler, sem re-render da lista inteira ao expandir uma linha.

## 10. Estratégia de testes

| Risco | Teste | Tipo / arquivo sugerido |
|---|---|---|
| Descarte de ADMIN/DEV, e-mail em claro | `logSecurityEvent` grava LOGIN_OK de DEV com `userTipo`; `email` vira `emailHash` estável e sem distinção de caixa; `cpf` continua hash | unitário, `services/__tests__/security.service.test.ts` (mock de `prisma`) |
| Falha silenciosa | o create rejeitado chama `registrarFalhaGravacaoSeguranca`, que loga e faz INCR | unitário |
| Identidade sem IP | fluxo de reset de senha via HTTP grava IP em `security_events` e em `logs_auditoria` | integração, estender `identity-flows.integration.test.ts` |
| RESET_REQUESTED | e-mail existente e inexistente geram evento; resposta igual | integração |
| Webhook forjado | MP sem/com assinatura inválida gera evento com IP; rotas Asaas respondem 404 | integração ou unitário de rota |
| Dado Asaas em produção / M5.1 destrutiva | Trava aborta com `webhook_job` `ASAAS` e aplica sem ele; `.down.sql` depois | psql no Docker de testes |
| Worker sem Asaas | Job de origem diferente é recusado; troca desativada com job do Mercado Pago | integração (`troca-kit-desativada.integration.test.ts`) |
| `PAYMENT_GATEWAY=asaas` | O env não carrega | unitário (`env-zod-defaults.test.ts`) |
| Auditoria de IP atômica | ban → 1 linha de auditoria; erro forçado na auditoria desfaz o ban | integração, `services/__tests__/ip-ban.service.integration.test.ts` |
| Travas do ban | 409 confiável, 409 próprio IP, 400 IP inválido, 404 revogar inexistente, padrão permanente | integração |
| Concorrência ban × confiável | `Promise.all(banir, confiar)` no mesmo IP: o resultado final nunca é ban ativo com IP confiável criado antes | integração |
| Forma do IP | as três regressões da A2.13; tabela de `canonicalizarIp`; snapshot com chave canônica, linha legada inválida ignorada, duplicata canônica com a expiração mais restritiva | unitário (`client-ip.service.test.ts`, `ip-ban.middleware.test.ts`) e integração (`ip-ban.service.integration.test.ts`, `dev-ips.integration.test.ts`) |
| Shutdown do avaliador | `pararAlertEngine` espera a avaliação em curso e não agenda outra | unitário, `alert-engine-parada.test.ts` |
| Duplicação de incidentes | `Promise.all` de 2 `avaliarAlertas` com fonte verdadeira → 1 aberto; fonte falsa → fechado; fonte `null` → inalterado; FAILED antigo (> 60 min) não abre | integração, `services/__tests__/alert.service.integration.test.ts` |
| Retenção | limpeza apaga 191 dias e mantém 189 | unitário ou integração de `limparLogsAntigos` |
| Autorização | ADMIN recebe 403 em cada rota `/api/dev/logs/*` e de IP | integração |
| Validação e tetos | `limit=101`, período > 190 dias, cursor inválido, `page=abc` em erros e webhooks → 400 | integração |
| Paginação estável | inserir eventos entre a página 1 e a 2; a união não repete nem pula | integração |
| Visibilidade | evento sem IP aparece; confiável some por padrão e aparece com `incluirConfiaveis` | integração |
| Filas parciais | getter que rejeita vira `contagens: null` com `erro`, e o resto responde | unitário |
| Remoções | build e greps de A1.1/A1.2 | CI local |
| Script R2 | chave fora do padrão é ignorada; dry-run não chama delete; NoSuchKey conta como sucesso | unitário com mock do `r2Client`, `scripts/bug-reports/__tests__/` |
| Menu móvel | abre pelo botão, `aria-expanded` muda, Escape fecha e o foco volta ao botão, clique em link fecha, `aria-current` no item ativo, cliques repetidos terminam no estado do último | componente, `app/dev/_components/__tests__/DevMobileMenu.test.tsx` (`// @vitest-environment happy-dom`). Se o happy-dom não implementar `showModal`/`close`, stub local no arquivo: `open=true/false` e disparo do evento `close` |
| Hook de paginação | troca de filtro aborta a requisição anterior; resposta atrasada não sobrescreve | componente |
| `useAutoRefresh` | não sobrepõe; pausa oculto; roda ao voltar | `hooks/__tests__/useAutoRefresh.test.ts` |

Checklist manual por teclado e de movimento reduzido (DevTools → Rendering → `prefers-reduced-motion`) em 375 px e 1280 px.

**Comandos**
- BackEnd: `npm run build`, `npm test`, `npm run test:docker:up && npm run test:docker:migrate && npm run test:docker:integration`, `npm run test:docker:down`.
- frontEnd: `npm run lint`, `npm test`, `npm run build`.

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| `.vercelignore` corrigido passa a enviar algo indesejado | Só diretórios de topo foram ancorados. Os padrões de segredo (`.env*`, `**/.env*`) ficam iguais. A1.4 confere o Source |
| E-mail em claro retido por 190 dias, gravado por instância antiga durante o rollout | Limpeza na M2.1 e script pós-rollout obrigatório no checklist da E2 |
| Volume de `security_events` com 190 dias | `RATE_LIMIT_HIT` já sai 1 por balde e janela (`http-rate-limit.service.ts:160-161`). V4 mede o volume antes da E2. Índices novos |
| Índice parcial falha por duplicatas | Passo 3 da M2.1 fecha os duplicados antes do índice |
| Avaliador em dois processos | Índice único parcial e `skipDuplicates`. Os dois leem as mesmas fontes globais |
| p95 máximo gera falso positivo por instância com pouco tráfego | Mínimo de 10 requisições por instância |
| Ban derruba o próprio DEV | Trava `IP_DO_SOLICITANTE`. IP confiável não pode ser banido |
| Mesmo IP em formas diferentes (IPv6 não comprimido, IPv4 mapeado) contorna as travas e o bloqueio | `canonicalizarIp` como lugar único (E2.4), aplicado na entrada (`resolverOrigemDoCliente`), no serviço e no middleware. A V9 confere as linhas antigas |
| Índices da M2.1 sem `CONCURRENTLY` bloqueiam escrita em `security_events` durante o build | Condição ligada à V4: até 256 MB, ficam na M2.1; acima, saem para migrações próprias com `CREATE INDEX CONCURRENTLY` (Plan, Tarefa 2.5, Passo 5) |
| Rollback da E2 | O código antigo volta a gravar `details.email` e a apagar `security_events` com mais de 14 dias. Reimplantar a E2 exige rodar de novo a limpeza de e-mail; o rollback tardio é decidido por Pedro (Plan, Tarefa 2.11) |
| Apagar objeto do R2 errado | Só chaves da tabela no padrão exato, dry-run, nunca prefixo, A4.3 confere `kit.jpeg`. Imagens de campanha em `bug-reports/` ficam na raiz e não casam com o padrão; a 4.2 confere a lista de elegíveis |
| Bucket ou endpoint errados, com a exclusão "bem-sucedida" sem apagar nada e a M4.1 apagando o inventário | `--conferir` (HeadObject por chave) mostra destino e `existem` antes de qualquer exclusão; `existem 0` com elegíveis > 0 para a E4 (A4.2) |
| Credenciais reais do R2 no ambiente local | O script local só apaga chaves do banco local que também estejam no padrão. Rodar o modo `--executar` somente com `:production`, conforme o checklist |
| DROP irreversível | Só depois do script sem falhas. Decisão D1 sem exportação |
| M4.1 espera o lock de `usuarios` e trava login e requisições autenticadas | `lock_timeout` de 2 s e `statement_timeout` de 60 s na transação, horário de pouco tráfego. Se o tempo estourar, nada muda e o deploy é repetido depois do `resolve --rolled-back` |
| Existir dado Asaas, ao contrário do informado | V7 antes do deploy do código, e trava `RAISE EXCEPTION` na M5.1, que não altera nada |
| `gateway_id` preenchido em pagamento do Mercado Pago (V7: 1 linha, de 19/08/2026) | O valor é cópia do `mercadopago_id`, que fica; apagar a coluna não perde informação. A trava barra só `gateway_id` diferente do `mercadopago_id` |
| Pagamentos `MANUAL_IMPORTACAO` (4, inseridos fora do código) | Ficam como estão. `gatewayParaPagamento` continua a tratá-los como Mercado Pago, como já faz hoje; a E5 não muda o comportamento deles. A trava não os barra |
| `PAYMENT_GATEWAY=asaas` no Railway derruba o serviço | V8 antes do deploy |
| M5.1 aplicada antes do código | Commits separados e ordem do checklist: o código anterior lê `gateway_id` |
| Trava bloqueia `pagamentos` | `lock_timeout` de 5 s e horário de pouco tráfego. Se o lock não for obtido, a migração falha sem alterar nada: `db:resolve-rolled-back:production` e nova tentativa |
| Front novo antes do backend | Ordem E3a → E3b → E3c; o backend mantém as rotas antigas até a E3c |
| Conteúdo de log malicioso (XSS, prompt) | Renderização só como texto pelo React. Sem `dangerouslySetInnerHTML` |

## 12. Checklist de deploy e verificações

**Verificações pré-implementação** (registrar o resultado no Plan e não bloquear o desenho)
- V1: **feita por Pedro em 14/12/2026.** `DISABLE_WORKERS=true` no serviço web (backend) e `false` no serviço de workers. Consequência: hoje o motor de alertas **não roda em produção** (`server.ts:121-128` só o inicia com `DISABLE_WORKERS≠true`, e `worker.ts` não o inicia), então `incidents` não recebe registros novos. Depois da E2.6, o motor roda só no processo de workers: um único avaliador em produção. Na E2, conferir no serviço Workers o log `⚡ AlertEngine` e, no serviço web, a ausência dele.
- V2: na Vercel, a aba Source do deploy atual não contém `frontEnd/src/app/dev/workers/`. Isso confirma a causa do 404.
- V3: nos logs do Railway, o `ip` das linhas `[Webhook MP] Assinatura ...` (`webhooks.routes.ts:75,94`) é um IP público do remetente, não do proxy. Se for do proxy, o evento E2.3 sai com esse IP e o fato é registrado como limitação.
- V4: **medir o volume antes de mudar a retenção de 14 para 190 dias** (cerca de 13 vezes mais linhas). Em produção, só leitura: `SELECT date_trunc('day', timestamp) d, event, count(*) FROM security_events GROUP BY 1,2 ORDER BY 1;` e `SELECT pg_size_pretty(pg_total_relation_size('security_events'));`. Projetar 190 dias. Se passar de 1 GB, informar Pedro antes da E2. O mesmo resultado decide os índices da M2.1: com `security_events` acima de 256 MB, eles saem da M2.1 para migrações com `CREATE INDEX CONCURRENTLY` (§11). **Resultado (15/12/2026):** 5,7 MB com 15 dias de dados; projeção de 190 dias ≈ 73 MB (≈ 220 MB no pior caso com ADMIN/DEV). Retenção de 190 dias liberada e índices mantidos na M2.1.
- V5: `SELECT alert, count(*) FROM incidents WHERE resolved_at IS NULL GROUP BY alert;`. Serve de referência para a M2.1.
- V6: `R2_BUCKET` de produção é o bucket público e `R2_PUBLIC_BASE_URL` serve `bug-reports/kit.jpeg`.
- V7 (antes do deploy do código da E5; produção, só leitura). Barra só sinais reais de Asaas (Pedro, 15/12/2026): `SELECT count(*) FROM asaas_subcontas;` (esperado 0); `SELECT gateway_source, count(*) FROM pagamentos GROUP BY 1;` (nenhum `ASAAS`); `SELECT count(*) FILTER (WHERE gateway_id IS DISTINCT FROM mercadopago_id), count(*) FROM pagamentos WHERE gateway_id IS NOT NULL;` (primeiro campo 0); `SELECT source, count(*), count(gateway_payment_id) FROM webhook_jobs GROUP BY 1;` (só `MERCADOPAGO`, terceiro campo 0); `SELECT count(*), pg_size_pretty(pg_total_relation_size('pagamentos')) FROM pagamentos;` (estimativa do tempo da trava). **Resultado de 15/12/2026:** `asaas_subcontas` 0; `gateway_source`: `MERCADOPAGO` 17.322 e `MANUAL_IMPORTACAO` 4 (todos `APROVADO`, de 06/05/2026, inseridos fora do código; aceitos e mantidos por Pedro); `gateway_id` preenchido em 1 pagamento do Mercado Pago (`APROVADO`, 19/08/2026), igual ao `mercadopago_id`; `webhook_jobs` 16.147, todos `MERCADOPAGO`, 0 com `gateway_payment_id`; `pagamentos` 17.326 linhas, 107 MB. Sem sinal de Asaas: a E5 segue (decisão de Pedro).
- V8 (antes do deploy do código da E5): no Railway, `PAYMENT_GATEWAY` está ausente ou com o valor `mercadopago` em todos os serviços que rodam o BackEnd (Backend, Workers e qualquer outro).
- V9 (antes do deploy da E2; produção, só leitura): a rota antiga gravava o IP sem validar. `SELECT 'ip_bans' AS tabela, ip FROM ip_bans WHERE ip !~ '^[0-9.]+$' OR ip ~ '(^|\.)0[0-9]' UNION ALL SELECT 'trusted_ips', ip FROM trusted_ips WHERE ip !~ '^[0-9.]+$' OR ip ~ '(^|\.)0[0-9]';`. Compare cada linha com `canonicalizarIp` (em `BackEnd/`, depois de `npm run build`: `node -e "import('./dist/services/client-ip.service.js').then((m) => console.log(m.canonicalizarIp(process.argv[1])))" '<ip>'`). Se o resultado diferir, Pedro decide a correção, com confirmação: atualizar para a forma canônica ou, se ela já existir, desativar o ban antigo ou apagar o confiável antigo. Texto que não é IP pode ficar, porque nunca casou com `request.ip`. **Resultado (15/12/2026):** nenhuma linha.

**E1**
1. Vercel: deploy do front, incluindo o `.vercelignore`, e conferir A1.4 e o shell.
2. Railway: deploy do backend.
3. Redis (`REDIS_URL`): `DEL cp:test_runs`.
4. Conferir A1.3.

**E2**
1. V9 sem linhas fora da forma canônica (ou corrigidas). Depois, `npm run db:deploy:production` (M2.1 + `verify-privileges --expect=schema`).
2. Deploy dos serviços Backend e Workers no Railway.
3. Com todas as instâncias novas no ar: `npm run db:seguranca:remover-emails:production`.
4. Conferir A2.1, A2.6, A2.10 e o log `⚡ AlertEngine` no serviço Workers.

**E3**
1. E3a: Railway backend (rotas novas, antigas mantidas). Até o deploy da E3b, a tela antiga de Webhooks, que não manda `sinceHours`, mostra só as últimas 24 h (padrão da E3.3) em vez de 30 dias. Nenhum campo muda (D10).
2. E3b: Vercel front. Conferir A3.10.
3. E3c: Railway backend sem `/security` e `/incidents`. Conferir A3.9.

**E4**
1. `npm run bug-reports:apagar-anexos:production -- --listar --conferir`: revisar totais, destino, `existem` > 0 e a lista de elegíveis.
2. `... -- --executar` até 0 falhas; depois `... -- --conferir` mostra `existem 0`.
3. Conferir A4.3.
4. Commit da M4.1, das mudanças do schema e do arquivo de rollback.
5. `npm run db:deploy:production`, em horário de pouco tráfego. Se falhar por `lock_timeout`: `db:resolve-rolled-back:production -- 20261221100000_remover_bug_reports` e nova tentativa, com confirmação.
6. Deploy do backend.
7. Conferir A4.4 e A4.5.

**E5**
1. V7 e V8. Qualquer valor fora do esperado: parar.
2. Commit do código e do schema da E5, **sem** a migração. Deploy de Backend e Workers no Railway.
3. Conferir que os webhooks do Mercado Pago seguem chegando a `DONE`.
4. Commit da M5.1 e do `.down.sql`. Em horário de pouco tráfego: `npm run db:deploy:production`.
5. Conferir A5.6. Remover as `ASAAS_*` no Railway (E5.5).

## 13. Dependências para a Spec do Argos

Entregues por esta Spec e pré-requisito para a do Argos:
1. **`emailHash` no lugar de `email`** em `security_events`, com a limpeza feita (E2), **antes** de a retenção de 190 dias acumular dados. A regra R2 do Argos passa a contar `details.emailHash`/`details.cpfHash`.
2. **Catálogo tipado** `SECURITY_EVENTS` (E2.1). O catálogo do Argos muda assim:
   - entram `RESET_REQUESTED`, `WEBHOOK_SIGNATURE_INVALID`, `GOOGLE_PROFILE_COMPLETED` e `GOOGLE_ACCOUNT_CREATED`;
   - `LOGIN_OK` e os demais eventos passam a incluir ADMIN/DEV, com `details.userTipo`;
   - os eventos de identidade passam a ter IP.
3. **`WEBHOOK_SIGNATURE_INVALID` com IP** em `security_events`, com 190 dias. A R11 passa a ler daqui. `webhook_logs` continua com 30 dias.
4. **`trusted_ips.adicionado_por_id`** e auditoria de toda mudança em `ip_bans`/`trusted_ips` (`entidade` `IpBan`/`TrustedIp`). A R8 passa a ler a auditoria.
5. **Índices** `security_events (ip, timestamp)` e `(user_id, timestamp)`.
6. **Retenção:** `security_events` com 190 dias; `error_logs`/`webhook_logs` com 30. As views do Argos sobre erros e webhooks valem para 30 dias (D2).
7. **Lock por IP e forma canônica:** `argos.banir_ip`/`argos.revogar_ip` recebem o IP já na forma canônica de E2.4 (`canonicalizarIp`) e usam o mesmo `pg_advisory_xact_lock(hashtext('ip:' || ip))`, gravando a auditoria no mesmo formato. O `inet` do Postgres não substitui a canonicalização (mantém a notação `::ffff:a.b.c.d`), e a chave do lock e o `UNIQUE` dependem do texto.
8. **Incidentes sem duplicata** (índice parcial): a R13 do Argos deixa de ter ruído.
9. **Pontos para a Spec do Argos resolver:**
   - `default_transaction_read_only=on` impede a função de ban, que precisa de `BEGIN READ WRITE` no primary, nunca na réplica;
   - seguir o padrão do repositório de grupo NOLOGIN na migração e login criado por `ensure-runtime-roles` (`privilege-checks.ts:7-8`);
   - coordenar o papel com a "segunda etapa" do Sebastian (`contapassos_auditoria`), cujo desenho não está no repositório.

## Suposições

- O console tem um único usuário DEV; não há redirect das telas removidas.
- `happy-dom` é o ambiente de teste de componentes (`frontEnd/vitest.config.ts`).
- O Redis de `REDIS_URL` é o mesmo usado por `cp:test_runs` e pelas métricas de instância.

## Perguntas em aberto

Nenhuma bloqueante. As verificações V1 a V6 são feitas antes da implementação; V9, antes do deploy da E2; V7 e V8, antes do deploy do código da E5.

## Fora do escopo / Recomendações separadas

- Histograma de percentis e métricas de 60 minutos multi-instância (Performance).
- Revisão de acessibilidade do menu do painel admin (mesmo padrão de `<dialog>`).
- Remover as rotas legadas não registradas em `modules/auth/*.legacy.routes.ts`.
- Alerta de ausência de métricas (nenhuma instância web publicando por 90 s): fora. Com o web inteiro fora do ar, o incidente só seria visto no próprio painel, servido pelo web, e o motor não notifica. Queda total é detectada por um monitor externo do `/health`, a configurar à parte. Sem snapshot, as checagens HTTP continuam sem decisão (A2.9).
- `webhook_logs.event_type` no caminho `ignored` do webhook MP (`webhooks.routes.ts:58`, preexistente) grava o `type` recebido sem limite de tamanho. Truncar em 64 caracteres numa tarefa à parte. O `WEBHOOK_SIGNATURE_INVALID` da E2 não tem o problema: ali o tipo só pode ser `payment` ou `order` (`:53`).
- `logs_auditoria.descricao` traz e-mail em claro em alguns registros (`admin-access.routes.ts:362`, `inscricoes.routes.ts:1357`, segundo a revisão da E3a). Isso já existia antes, e a Central só o mostra ao DEV. Tratar junto de uma política de dados pessoais da auditoria (conteúdo e retenção), à parte.
- Índice `logs_auditoria (entidade, criado_em)`: o filtro `entidade` da Central faz seq scan (12 ms com 200 mil linhas no teste). Criar quando o volume justificar.
- Indicador de fila pausada em `/dev/queues` (`queue.isPaused()`): hoje os jobs de uma fila pausada aparecem como "Aguardando", sem a causa.
- Preservar as páginas já carregadas ("Carregar mais") da aba Segurança depois de banir ou confiar um IP. Hoje a lista recomeça, como no botão "Atualizar", e o foco vai para a seção (A3.14).
- Cabeçalho de `/dev/payments` (tela da E1): em 375 px, a linha flex do título com o botão mede 393 px e faz a página rolar horizontalmente. Correção provável: `flex-wrap` no cabeçalho. Achado da re-revisão da E3b; fora da A3.13.
- `database/init.sql`: script legado do Postgres local, com menções ao Asaas. Avaliar removê-lo ou alinhá-lo às migrações Prisma.
- `webhook_jobs.source` fica com um valor só (`MERCADOPAGO`), e `pagamentos.gateway_source` tem `MERCADOPAGO` e 4 `MANUAL_IMPORTACAO` (V7). Removê-los exige mexer em 6 serviços e no payload da fila, sem ganho nesta funcionalidade.
- Os 4 pagamentos `MANUAL_IMPORTACAO` (06/05/2026, inseridos fora do código): documentar a origem ou normalizar à parte. Não foi verificado se têm `mercadopago_id`; consulta e reembolso deles seguem o comportamento atual (Mercado Pago).
- Atualizar as notas do vault (Argos: catálogo e pontos cegos; Sebastian: rotina diária e conhecimento; Funcionários OpenBot: ID `#S-` derivado de bug report e pendência da linha 126) depois da implementação, com o aval de Pedro.
