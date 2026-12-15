---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: plataforma Vercel (deploy, rollback, Fluid compute, limites, observabilidade, custos, firewall)
plataforma: Vercel
atualizado: 2026-12-15
---

# Plataforma Vercel

> **Nota específica de plataforma.** Vale enquanto o frontend da [[Conta Passos]] estiver na Vercel. Se a stack mudar (por exemplo, para uma VPS), esta nota é substituída; as notas agnósticas ([[Kairós - Fundamentos de DevOps e SRE]], [[Kairós - Observabilidade e Incidentes]], [[Kairós - CI-CD e Releases]], [[Kairós - Capacidade, Carga e Custos]] e a parte geral de [[Kairós - Autonomia e Salvaguardas]]) continuam valendo.

**Escopo do Kairós na Vercel: somente observação, sempre, nos dois modos.** Qualquer mudança (rollback, promote, Attack Mode, env vars, orçamento) vira recomendação a Pedro, que executa ele mesmo. Páginas consultadas em 14/12/2026; a data de atualização de cada página aparece entre parênteses. "Inferência" marca conclusão derivada das fontes. Fontes no fim.

Observar tudo, mudar nada, e lembrar que rollback congela a produção.

---

## 1. Modelo de deploy e os dois pegas que causam incidentes

Cada push gera um deploy **imutável**. O branch de produção (ou `vercel --prod`) gera Production; os demais branches geram Preview. "Ir ao ar" significa apontar domínios, por isso rollback e promote são trocas de alias quase instantâneas.

**Primeiro pega:** mudanças de variáveis de ambiente só valem em deploys novos ("sem efeito → Redeploy"), e `NEXT_PUBLIC_*` é embutido no bundle durante o build ([Environment variables, 17/09/2026](https://vercel.com/docs/environment-variables)).

**Segundo pega: depois de um Instant Rollback, a atribuição automática de domínios de produção fica desligada.** Novos pushes não entram no ar até alguém rodar `vercel promote <deployment>`. Detalhes do rollback ([Instant Rollback, 07/07/2026](https://vercel.com/docs/instant-rollback)):

- Reaproveita o build e as variáveis antigas, sem rebuild, e restaura as definições de cron do deploy alvo.
- No Hobby, só permite voltar ao deploy imediatamente anterior.
- Roda um job de rollback/promote por vez; um pedido concorrente recebe `409`, e um job com mais de 3 min é considerado travado.
- O estado do job fica em `GET /v9/projects/{idOrName}?rollbackInfo=true`, campo `lastAliasRequest.jobStatus`.

Consequências:

- Um rollback **não** conserta incidente causado por variável errada se o deploy alvo foi construído com o mesmo valor; nesse caso é preciso redeploy.
- **Toda recomendação de rollback lembra Pedro de promover de novo depois.**

**Rolling Releases** (canary) estão disponíveis no Pro para **um projeto**. Os estágios podem ser, por exemplo, 5% → 100%. Em automação, use `vercel rolling-release start/complete` e não `promote`, que completa o rollout para 100%. Os parâmetros `?vcrrForceCanary=true` e `?vcrrForceStable=true` forçam um dos lados e qualquer pessoa pode usá-los. Skew Protection é fortemente recomendada ([Rolling Releases, 15/09/2026](https://vercel.com/docs/rolling-releases)).

Limites de build: 45 min por build, cache de 5 GB, 6.000 deploys/dia no Pro ([Limits, 16/09/2026](https://vercel.com/docs/limits)). Para achar o deploy que introduziu um problema: `vercel bisect --good <url> --bad <url>` ([CLI, 14/11/2026](https://vercel.com/docs/cli)).

## 2. Fluid compute, limites e região

O Fluid compute é padrão desde 23/04/2025: uma instância atende várias requisições, e a cobrança soma Active CPU, Provisioned Memory e Invocations ([Fluid compute, 24/08/2026](https://vercel.com/docs/fluid-compute)).

| Limite | Valor | Erro ao estourar |
|---|---|---|
| Duração (Hobby) | 300 s padrão e máximo | 504 `FUNCTION_INVOCATION_TIMEOUT` |
| Duração (Pro) | 300 s padrão, 800 s máx. (1800 s em beta) | 504 |
| Memória/CPU | 2 GB / 1 vCPU padrão; Pro até 4 GB / 2 vCPU | — |
| Corpo da requisição | 4,5 MB | 413 `FUNCTION_PAYLOAD_TOO_LARGE` |
| Resposta não-stream | 4,5 MB | 500 `FUNCTION_RESPONSE_PAYLOAD_TOO_LARGE` |
| Bundle | 250 MB descompactado | Falha de build |
| File descriptors | 1.024 por instância, compartilhados | "Too many open files" |
| Rewrite externo | 120 s | `ROUTER_EXTERNAL_TARGET_ERROR` |

([Functions limits, 24/08/2026](https://vercel.com/docs/functions/limitations); [Limits](https://vercel.com/docs/limits))

**A região padrão das functions é `iad1` (Washington)**, e a Vercel recomenda colocá-las perto do banco ([Regions, 11/08/2026](https://vercel.com/docs/functions/configuring-functions/region)). Com Postgres em outra região, cada consulta paga uma ida e volta intercontinental. Na Conta Passos o frontend está em `iad1`, a mesma região do banco (ver [[Kairós - Conhecimento#Inventário de produção]]).

- `gru1` (São Paulo) custa $0,221/CPU-h contra $0,128 em `iad1` ([Fluid pricing, 16/06/2026](https://vercel.com/docs/functions/usage-and-pricing)).
- I/O em espera não é cobrado como CPU, mas é cobrado como memória: consultas lentas aumentam GB-h.
- O middleware roda em todas as regiões e sua CPU é cobrada.
- **Não existe botão de instâncias:** a Vercel escala sozinha. O que o time controla é memória/CPU por função, `maxDuration`, regiões, cache e firewall. Por isso as recomendações do Kairós aqui são de **latência e custo**, não de capacidade.

## 3. Observabilidade: retenção curta por padrão

- Logs de runtime ficam **1 h no Hobby, 1 dia no Pro e 3 dias no Enterprise** ([Limits](https://vercel.com/docs/limits)).
- O **Observability Plus** custa **$1,20 por 1M de eventos** (uma requisição pode gerar ~6). Traz 30 dias de retenção, Query, p75 por rota e alertas de anomalia, e vem ligado por padrão em times Pro criados a partir de 03/04/2026 ([Observability Plus, 06/07/2026](https://vercel.com/docs/observability/observability-plus)).
- Drains custam $0,50/GB no Pro ([Pricing](https://vercel.com/pricing)).

Há dois tipos de alerta, só no Pro ou acima ([Alerts, 09/09/2026](https://vercel.com/docs/alerts)):

- **Error Anomaly:** 5xx de 5 min numa rota acima da base de 24 h.
- **Usage Anomaly:** uso de 15 min mais de 4 desvios-padrão acima das médias de 24 h e de 7 dias.

Eles ficam mudos por 24 h e 3 dias, respectivamente, depois de (re)ativar o Plus.

### Comandos de leitura permitidos ao Kairós

([CLI](https://vercel.com/docs/cli); [Observability, 10/09/2026](https://vercel.com/docs/observability))

```bash
vercel health --json                                   # status da plataforma (descartar incidente da Vercel)
vercel list [project] ; vercel inspect <id|url> --logs ; vercel activity --type deployment --since 7d
vercel logs requests --environment production --query 'httpStatus:500' --json
vercel traces inspect <request-id> ; vercel metrics <metric> --since 7d --granularity 1d --project X --environment production
vercel rollback status [project] ; vercel promote status [project]
vercel alerts ; vercel monitors ls ; vercel billing overview|usage|budgets ; vercel firewall overview ; vercel env list
```

`vercel env list` lista nomes de variáveis; o Kairós **nunca** copia valores para mensagens, memória ou vault.

Rotas REST de leitura, sob `https://api.vercel.com` com `?teamId=` ([REST API](https://vercel.com/docs/rest-api)):

- `GET /v7/deployments`
- `GET /v13/deployments/{idOrUrl}`
- `GET /v1/projects/{projectId}/deployments/{deploymentId}/runtime-logs`
- `GET /v1/billing/charges`
- `GET /v1/security/firewall/attack-status`

Limites relevantes para polling: logs de runtime a 100/min por usuário, attack-status a 20/min, com `Retry-After` no 429 ([Limits](https://vercel.com/docs/limits)).

## 4. Custos, Spend Management e firewall

O Pro custa $20/mês com $20 de crédito ([Pricing](https://vercel.com/pricing)). Preços por uso (página consultada em 14/12/2026; [Fluid pricing](https://vercel.com/docs/functions/usage-and-pricing)):

| Item | Preço |
|---|---|
| Active CPU | a partir de $0,128/h |
| Provisioned Memory | a partir de $0,0106/GB-h |
| Invocations | $0,60/1M |

Se o Hobby estourar as franquias, o time inteiro é pausado com 503 `DEPLOYMENT_PAUSED`, normalmente por até 30 dias, sem retomada automática.

**Spend Management** ([Spend Management, 18/09/2026](https://vercel.com/docs/spend-management)):

- Orçamentos por time, projeto ou produto, com avisos em 50/75/100% e webhook `budget.reached`.
- Pausa de produção é opt-in, verificada "a cada poucos minutos", e devolve 503.
- Aumentar o orçamento **não** despausa: cada projeto precisa de `POST /v1/projects/{projectId}/unpause`.
- O orçamento de projeto conta o uso antes do crédito.

Num site de receita, a recomendação é **alerta e webhook sem pausa** (inferência; decisão pendente nº 6).

**Attack Mode** existe em todos os planos e é o botão de pânico. Desafia navegadores por 1, 6 ou 24 h; o tráfego bloqueado é gratuito, mas pode bloquear clientes de API não-navegador ([Attack Mode, 11/08/2026](https://vercel.com/docs/vercel-firewall/attack-mode)). Regras customizadas: 3 no Hobby e 40 no Pro ([Pricing](https://vercel.com/pricing)). **Ativar o Attack Mode é sempre uma recomendação a Pedro.** Se o motivo for ataque, o caso também interessa ao [[Argos]] (via Nilo).

**Tokens:** escopo de conta, time ou projeto. O token de projeto lê **e escreve** naquele projeto, e não se encontrou token só-leitura ([Access tokens](https://vercel.com/docs/accounts/access-tokens)). **A garantia de "só observar" tem que vir da allowlist do Kairós** ([[Kairós#Allowlist de comandos]]).

## 5. Runbook de triagem Vercel

(inferência)

1. `vercel health --json`: é incidente da Vercel?
2. O que mudou: `vercel activity`, webhooks de env var.
3. Erros por rota e código.
4. Inspecionar um trace.
5. Classificar nas famílias da tabela de limites, mais deploy pausado, env não aplicada e rollback congelado.
6. Recomendar a Pedro o rollback (lembrando de promover depois) ou o ajuste com redeploy.

## 6. A reverificar

| Item | Situação | Fonte |
|---|---|---|
| Regiões de functions no Pro (5 vs. 3) | Conflito entre páginas | [Regions](https://vercel.com/docs/functions/configuring-functions/region); [Fluid compute](https://vercel.com/docs/fluid-compute) |
| Flat Rate CDN e preço por assento do Pro | Só via resumos de busca | [Pricing](https://vercel.com/pricing) |
| Ausência de token só-leitura | Via resumo de busca | [Access tokens](https://vercel.com/docs/accounts/access-tokens) |
| Retenção padrão de deploys por plano | Não obtida (afeta a elegibilidade de rollback) | [Instant Rollback](https://vercel.com/docs/instant-rollback) |
| Preços | Válidos na data da página (set/2026); reconferir antes de estimar custo em recomendação | páginas citadas |
| Plano da Vercel da Conta Passos (Hobby ou Pro) | Não levantado; define retenção de logs e alertas | — |

---

## Fontes

- Vercel, Environment variables: https://vercel.com/docs/environment-variables
- Vercel, Instant Rollback: https://vercel.com/docs/instant-rollback
- Vercel, Rolling Releases: https://vercel.com/docs/rolling-releases
- Vercel, Limits: https://vercel.com/docs/limits
- Vercel, CLI: https://vercel.com/docs/cli
- Vercel, Fluid compute: https://vercel.com/docs/fluid-compute
- Vercel, Functions limitations: https://vercel.com/docs/functions/limitations
- Vercel, Function regions: https://vercel.com/docs/functions/configuring-functions/region
- Vercel, Fluid pricing: https://vercel.com/docs/functions/usage-and-pricing
- Vercel, Observability Plus: https://vercel.com/docs/observability/observability-plus
- Vercel, Observability: https://vercel.com/docs/observability
- Vercel, Alerts: https://vercel.com/docs/alerts
- Vercel, Pricing: https://vercel.com/pricing
- Vercel, REST API: https://vercel.com/docs/rest-api
- Vercel, Spend Management: https://vercel.com/docs/spend-management
- Vercel, Attack Mode: https://vercel.com/docs/vercel-firewall/attack-mode
- Vercel, Access tokens: https://vercel.com/docs/accounts/access-tokens
