---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: CI/CD, trunk-based, GitHub Actions, estratégias de deploy, migrations sem downtime e cadeia de suprimentos
atualizado: 2026-12-15
---

# CI/CD e releases

Checks obrigatórios são o plano de controle quando só há um humano. Base teórica do [[Kairós]], agnóstica de plataforma (a tabela de estratégias cita Vercel e Railway como exemplo). O Kairós **não** altera pipeline, código nem deploy: usa esta nota para a vigia pós-deploy, para recomendar e para entender o que quebrou. Mudanças de código seguem o [[Fluxo de Desenvolvimento]]. Pesquisa de 14/12/2026; "inferência" marca conclusão derivada das fontes. Fontes no fim.

---

## 1. CI rápida, confiável e obrigatória

O DORA define CI como integrar no trunk pelo menos uma vez por dia, com build e testes automáticos a cada commit, dando feedback "em poucos minutos", com **teto de cerca de 10 minutos**. Build quebrado tem prioridade sobre qualquer outro trabalho, e os testes precisam ser confiáveis a ponto de uma falha significar problema real ([DORA: CI](https://dora.dev/capabilities/continuous-integration/)).

Pipeline sugerido para esta stack, em ordem de falha rápida (inferência):

1. `npm ci` ou `pnpm install --frozen-lockfile`.
2. Lint e `tsc --noEmit` em paralelo.
3. Testes unitários.
4. Testes de integração da API e do worker contra um branch Neon por PR, com as migrations aplicadas antes.
5. `next build` e o build do backend.
6. Dependency review e secret scanning.

Regras:

- Teste flaky vai para um job não obrigatório em até 24 h, com dono.
- **Um agente que reexecuta a CI até ficar verde é um antipadrão** e deve ser bloqueado explicitamente.
- Os checks obrigatórios vêm de branch protection ou rulesets ([GitHub: rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)).
- Cuidado com filtros de caminho: um workflow pulado por path filter deixa o check obrigatório "Pending" e bloqueia o merge. A saída é um job agregador que sempre roda ([GitHub: troubleshooting required checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)).

## 2. Trunk-based com um dono e seus agentes

Branches curtos devem durar "um par de dias", contando o tempo de espera por revisão. A página foi atualizada para o trabalho com agentes: "a unidade é um desenvolvedor e seus agentes de código", com um branch em andamento por desenvolvedor. Com agentes, o gargalo passa a ser a revisão humana, e a página recomenda checks automáticos e um aprovador humano nomeado ([trunkbaseddevelopment.com](https://trunkbaseddevelopment.com/short-lived-feature-branches/)).

**Feature flags** (taxonomia de Fowler/Hodgson; [Feature Toggles](https://martinfowler.com/articles/feature-toggles.html)):

- Release toggles devem durar uma ou duas semanas.
- Ops toggles podem virar kill switches permanentes.
- Toda flag é inventário com custo: já nasce com data de expiração e tarefa de remoção.

Para o produto de eventos, alguns kill switches permanentes valem a pena (inferência): pausar o consumo de um tipo de job e desligar uma integração de terceiro. Eles são o "rollback sem deploy" da equipe pequena.

## 3. GitHub Actions endurecido e agentes tratados como contribuidores externos

A referência de uso seguro do GitHub (dezembro de 2026) recomenda ([GitHub: secure use](https://docs.github.com/en/actions/reference/security/secure-use)):

- `GITHUB_TOKEN` somente leitura por padrão, com permissões elevadas por job.
- Travar dependências de workflow; sem lockfile, fixar actions por SHA completo.
- Evitar `pull_request_target`.
- Passar entradas não confiáveis por variável de ambiente, nunca `${{ }}` inline em `run:`.
- Exigir revisores em environments que guardam segredos e usar CODEOWNERS em `.github/workflows`.
- Saber que o Dependabot **não** alerta sobre actions fixadas por SHA.

Os **workflow lockfiles** (`.github/workflows/actions.lock`) foram anunciados como GA em 28/10/2026 ([GitHub Changelog](https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available)), mas os detalhes vieram de resumos e blogs de terceiros (ver "A reverificar").

- **OIDC é melhor que chave longa, mas não basta.** Nas ondas de worm do npm em 2025–2026, malware dentro de um workflow autorizado pediu o próprio token ([The New Stack](https://thenewstack.io/npm-supply-chain-worm-attack/)).
- **Concorrência:** `cancel-in-progress: true` serve para PRs, **nunca para jobs de deploy ou migration**.
- A Railway recomenda o pre-deploy command para passos que precisam rodar antes do deploy ([Railway: GitHub autodeploys](https://docs.railway.com/deployments/github-autodeploys)).

O Copilot coding agent é tratado como contribuidor externo: os workflows só rodam depois de aprovação humana, e a aprovação de quem pediu o PR não conta para as aprovações exigidas ([GitHub Docs: review Copilot PRs](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/review-copilot-prs)). Política para esta equipe (inferência):

- Agentes usam identidade própria (bot ou GitHub App), nunca o PAT de Pedro.
- Nunca têm direito de merge nem acesso ao environment `production`.
- Não editam `.github/**`, migrations, autenticação ou pagamentos sem aprovação CODEOWNERS de Pedro.
- Não desligam testes.
- Não adicionam dependência sem cooldown.

## 4. Estratégias de deploy e o que rollback não desfaz

| Estratégia | Vercel | Railway |
|---|---|---|
| Blue/green | Deploy imutável + troca de alias; Instant Rollback em segundos | Sobreposição, depois SIGTERM no deploy antigo (quase blue/green) |
| Canary | Rolling Releases (Pro: 1 projeto) | Não nativo; usar flags percentuais |
| Rolling com gate de saúde | — | Healthcheck no deploy |
| Preview por PR | Nativo | Ambientes de PR + branch Neon |

([Vercel Rolling Releases](https://vercel.com/docs/rolling-releases); [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback); [Railway deployments](https://docs.railway.com/reference/deployments))

Nenhuma das duas plataformas oferece rollback automático por métrica para o backend. A receita é: um job pós-deploy roda smoke tests e, se falharem, chama `POST /v1/projects/{id}/rollback/{deploymentId}` na Vercel ou reimplanta o deploy anterior na Railway. Na equipe de Pedro, o rollback é **sempre recomendação** do Kairós; quem executa é Pedro.

**Rollback restaura código antigo, não o schema antigo.** O rollback da Vercel usa o build e as variáveis de ambiente antigas, e a própria Vercel avisa sobre mudanças em APIs externas e bancos ([Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)).

## 5. Migrations sem downtime: o perigo é a fila de locks

`ALTER TABLE` toma `ACCESS EXCLUSIVE`, a menos que a documentação diga outra coisa. Um DDL esperando atrás de uma transação longa bloqueia todas as consultas seguintes na tabela, **inclusive leituras** ([PostgreSQL: ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html); [Postgres.ai: lock_timeout](https://postgres.ai/blog/20210923-zero-downtime-postgres-schema-migrations-lock-timeout-and-retries)).

| Operação | Padrão seguro |
|---|---|
| Qualquer DDL | `SET lock_timeout = '50ms'` (até poucos segundos) + retry com backoff e jitter; verificar transações longas antes |
| `ADD COLUMN ... DEFAULT` | Default não volátil não reescreve a tabela; default volátil (`clock_timestamp()`), coluna gerada armazenada ou identity reescreve |
| `SET NOT NULL` | `ADD CONSTRAINT ... CHECK (col IS NOT NULL) NOT VALID` → `VALIDATE CONSTRAINT` (`SHARE UPDATE EXCLUSIVE`) → `SET NOT NULL` sem varredura |
| FK | `NOT VALID`, depois `VALIDATE` |
| Índice | `CREATE INDEX CONCURRENTLY`: não roda dentro de transação; se falhar, deixa índice **INVALID** (dropar e refazer) |
| Mudança de tipo | Reescreve tabela e índices (até 2× o disco), exceto conversões binárias como `varchar` ↔ `text` |
| Mudança grande | Expand/contract: expandir, migrar/backfill, contrair só depois que nenhuma versão viva usa o antigo |

([PostgreSQL: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html); [Fowler: ParallelChange](https://martinfowler.com/bliki/ParallelChange.html))

Ordem de deploy recomendada (inferência):

1. Migration de expansão, compatível com a versão anterior, via pre-deploy command da Railway **ou** via job de CI. Um dos dois, nunca ambos, e o worker nunca roda migrations.
2. API e worker.
3. Frontend.
4. Backfill em lotes.
5. Contração num PR posterior, pelo menos uma janela de rollback depois.

O pre-deploy da Railway roda num container separado, sem volumes, não repete em caso de falha e tem timeout opcional de 1 a 3600 s ([Railway: pre-deploy](https://docs.railway.com/deployments/pre-deploy-command)). Migrations usam a conexão **direta** do Neon, nunca a `-pooler` (ver [[Kairós - Plataforma Neon e Postgres]]). Na Conta Passos a configuração atual parece invertida: ver [[Kairós - Conhecimento#Inventário de produção]].

## 6. Segurança da release e política de mudança

Os healthchecks da Railway só valem no momento do deploy ([Railway: healthchecks](https://docs.railway.com/deployments/healthchecks)), então a observação pós-deploy precisa vir de outro lugar. **Checklist pós-deploy** (inferência; a duração da janela não tem fonte primária), base da vigia pós-deploy em [[Kairós - Rotina]]:

1. Smoke tests: health, página principal, uma leitura autenticada e uma ida e volta enfileirar → worker → resultado.
2. Confirmar o SHA servido.
3. Janela de observação de **15–30 min**, comparando 5xx, p95, fila e falhas de job com a linha de base.
4. Recomendar reversão se algum limite for violado.

**Rollback ou roll-forward:**

- **Rollback** quando a mudança é só de código e compatível com o schema.
- **Roll-forward** quando houve migração de dados, contração ou efeitos externos como e-mails, pagamentos e webhooks.

Aprovação pesada tipo CAB piora o desempenho segundo o DORA ([DORA: change approval](https://dora.dev/capabilities/streamlining-change-approval/)), então as mudanças se dividem em três classes:

| Classe | Exemplos | Rito |
|---|---|---|
| **Baixo risco** | Texto, UI, testes | Deploy automático depois dos checks verdes |
| **Médio risco** | Contrato de API, payload de fila | Aprovação de Pedro no PR |
| **Alto risco** | Migrations, autenticação, pagamentos, infra/workflows | Aprovação, promoção explícita e janela de observação |

**Freeze em aberturas de inscrição conhecidas:** agentes podem abrir PRs, mas não fazer merge nem deploy. A janela de freeze é a decisão pendente nº 20.

## 7. Cadeia de suprimentos depois do Shai-Hulud

Os worms Shai-Hulud do npm, notificados ao GitHub em 14/09/2025, roubaram tokens por scripts de pós-instalação ([GitHub Blog: npm supply chain](https://github.blog/security/supply-chain-security/our-plan-for-a-more-secure-npm-supply-chain/)). Linha de base para equipe pequena:

- Lockfile commitado e `npm ci`.
- `--ignore-scripts` onde for viável.
- **Cooldown de dependências:** `.npmrc` `min-release-age` de 3–7 dias, alinhado ao `cooldown` do Dependabot ou ao `minimumReleaseAge` do Renovate ([Renovate: minimum release age](https://docs.renovatebot.com/key-concepts/minimum-release-age/); [GitHub Changelog: Dependabot cooldown](https://github.blog/changelog/2025-07-01-dependabot-supports-configuration-of-a-minimum-package-age/)).
- Secret scanning com push protection.
- Scorecard mensal ([OpenSSF Scorecard](https://github.com/ossf/scorecard)).
- Rotação dos tokens de plataforma depois de qualquer suspeita de comprometimento.

## 8. A reverificar

| Item | Situação | Fonte |
|---|---|---|
| Workflow lockfiles do GitHub (nome do arquivo, CLI) e bloqueio padrão de `pull_request_target` em dezembro de 2026 | Terceiros e trecho de busca; o bloqueio padrão não foi confirmado | [GitHub Changelog](https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available) |
| Versões do npm para `min-release-age` e chaves do cooldown do Dependabot | Fontes secundárias | [Nesbitt](https://nesbitt.io/2026/03/04/package-managers-need-to-cool-down) |
| Retenção padrão de deploys da Vercel por plano | Não obtida (afeta a elegibilidade de rollback) | [Instant Rollback](https://vercel.com/docs/instant-rollback) |

---

## Fontes

- DORA, Continuous integration: https://dora.dev/capabilities/continuous-integration/
- DORA, Streamlining change approval: https://dora.dev/capabilities/streamlining-change-approval/
- GitHub, about rulesets: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
- GitHub, troubleshooting required status checks: https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks
- GitHub, secure use reference: https://docs.github.com/en/actions/reference/security/secure-use
- GitHub Changelog, workflow lockfiles GA (28/10/2026): https://github.blog/changelog/2026-10-28-github-actions-workflow-lockfiles-are-generally-available
- GitHub Docs, review Copilot PRs: https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/review-copilot-prs
- GitHub Blog, npm supply chain: https://github.blog/security/supply-chain-security/our-plan-for-a-more-secure-npm-supply-chain/
- GitHub Changelog, Dependabot cooldown: https://github.blog/changelog/2025-07-01-dependabot-supports-configuration-of-a-minimum-package-age/
- trunkbaseddevelopment.com, short-lived feature branches: https://trunkbaseddevelopment.com/short-lived-feature-branches/
- Martin Fowler, Feature Toggles: https://martinfowler.com/articles/feature-toggles.html
- Martin Fowler, ParallelChange: https://martinfowler.com/bliki/ParallelChange.html
- The New Stack, npm supply chain worm: https://thenewstack.io/npm-supply-chain-worm-attack/
- Railway, GitHub autodeploys: https://docs.railway.com/deployments/github-autodeploys
- Railway, deployments reference: https://docs.railway.com/reference/deployments
- Railway, pre-deploy command: https://docs.railway.com/deployments/pre-deploy-command
- Railway, healthchecks: https://docs.railway.com/deployments/healthchecks
- Vercel, Rolling Releases: https://vercel.com/docs/rolling-releases
- Vercel, Instant Rollback: https://vercel.com/docs/instant-rollback
- PostgreSQL, ALTER TABLE: https://www.postgresql.org/docs/current/sql-altertable.html
- PostgreSQL, CREATE INDEX: https://www.postgresql.org/docs/current/sql-createindex.html
- Postgres.ai, lock_timeout and retries: https://postgres.ai/blog/20210923-zero-downtime-postgres-schema-migrations-lock-timeout-and-retries
- Renovate, minimum release age: https://docs.renovatebot.com/key-concepts/minimum-release-age/
- OpenSSF Scorecard: https://github.com/ossf/scorecard
- Nesbitt, package managers need to cool down: https://nesbitt.io/2026/03/04/package-managers-need-to-cool-down
