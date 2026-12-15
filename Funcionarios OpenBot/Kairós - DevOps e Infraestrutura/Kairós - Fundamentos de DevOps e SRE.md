---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: fundamentos de DevOps e SRE (DORA, SLO, error budget, toil e padrões de confiabilidade)
atualizado: 2026-12-15
---

# Fundamentos de DevOps e SRE

Base teórica do [[Kairós]], agnóstica de plataforma: vale para Vercel, Railway e Neon hoje e para qualquer outra stack amanhã. A aplicação à [[Conta Passos]] está em [[Kairós - Conhecimento]]. Pesquisa de 14/12/2026; "inferência" marca uma conclusão derivada das fontes, sem afirmação direta delas. As fontes estão no fim.

Notas irmãs: [[Kairós - Observabilidade e Incidentes]], [[Kairós - CI-CD e Releases]], [[Kairós - Capacidade, Carga e Custos]], [[Kairós - Autonomia e Salvaguardas]].

---

## 1. O que sobra de DevOps quando a equipe é uma pessoa

O CALMS (Culture, Automation, Lean, Measurement, Sharing) e as Três Maneiras de Gene Kim (fluxo, amplificação de feedback, aprendizado contínuo) continuam valendo, mas mudam de forma numa equipe de uma pessoa ([Atlassian: CALMS](https://www.atlassian.com/devops/frameworks/calms-framework); [IT Revolution: The Three Ways](https://itrevolution.com/articles/the-three-ways-principles-underpinning-devops/)):

| Pilar | Na equipe de Pedro |
|---|---|
| Cultura e compartilhamento | Postmortems escritos sem culpa e guardados onde os agentes leem; políticas explícitas do que cada agente pode fazer sozinho |
| Lean | PR pequeno, uma mudança por deploy, trunk-based |
| Automação | CI que bloqueia deploy, migrations com plano de reversão, previews |
| Medição | DORA mais SLOs calculados automaticamente (inferência) |

Das três maneiras, **a segunda (feedback) é a razão de existir do Kairós**: o trabalho dele é encurtar o laço entre a produção e o desenvolvedor. Num PaaS, patch de sistema operacional e gestão de cluster ficam com o provedor. O escopo de "ops" da equipe é o comportamento da aplicação, deploys, configuração, dados e dependências de terceiros.

O DORA cataloga capacidades técnicas que se aplicam diretamente aqui: trunk-based development, integração contínua, automação de deploy e de testes, arquitetura fracamente acoplada, monitoramento e observabilidade, notificação proativa de falhas, lotes pequenos e gestão de mudanças no banco ([DORA capabilities](https://dora.dev/capabilities/)). A tese central de *Accelerate*, que o DORA repete hoje: **velocidade e estabilidade não são um trade-off**. Quem vai bem numa métrica tende a ir bem em todas ([dora.dev: DORA metrics](https://dora.dev/guides/dora-metrics/)).

## 2. Cinco métricas DORA, com o par de instabilidade como alarme principal

O DORA hoje define cinco métricas, divididas em vazão e instabilidade ([dora.dev: DORA metrics](https://dora.dev/guides/dora-metrics/)):

| Grupo | Métrica | Definição oficial (resumida) | Cálculo sugerido para o Kairós (inferência) |
|---|---|---|---|
| Vazão | Change lead time | Tempo do commit no controle de versão até o deploy em produção | merge/commit → deploy com sucesso na plataforma |
| Vazão | Deployment frequency | Número de deploys no período, ou tempo entre deploys | logs de deploy de Vercel e Railway |
| Vazão | Failed deployment recovery time | Tempo para se recuperar de um deploy que falha e exige intervenção imediata | deploy com falha → rollback ou deploy saudável concluído |
| Instabilidade | Change fail rate | Fração de deploys que exigem intervenção imediata | deploys seguidos de rollback, hotfix ou incidente em N horas ÷ total |
| Instabilidade | Deployment rework rate | Fração de deploys não planejados, feitos por causa de um incidente | hotfixes ligados a incidentes ÷ total |

O guia manda medir **uma aplicação por vez**. Também alerta contra transformar métrica em meta (Lei de Goodhart), contra olhar uma métrica isolada e contra comparar aplicações diferentes. O guia não publica limiares numéricos. Os clusters de 2024 servem só como referência histórica:

| Cluster 2024 | Lead time | Frequência | Change fail rate | Recuperação |
|---|---|---|---|---|
| Elite | < 1 dia | Sob demanda | 5% | < 1 h |
| High | 1 dia – 1 semana | Diário – semanal | 20% | < 1 dia |
| Medium | 1 semana – 1 mês | Semanal – mensal | 10% | < 1 dia |
| Low | 1 – 6 meses | Mensal – semestral | 40% | 1 semana – 1 mês |

([Octopus: clusters 2024](https://octopus.com/blog/2024-devops-performance-clusters); [relatório DORA 2024](https://services.google.com/fh/files/misc/2024_final_dora_report.pdf))

O relatório DORA de 2025 (23/09/2025, quase 5.000 respondentes) substituiu esses quatro níveis por sete perfis de equipe. Ele concluiu que **IA é um amplificador**: aumenta a vazão, mas a adoção de IA "continua tendo relação negativa com a estabilidade de entrega", porque o volume de mudanças cresce. Os ganhos só aparecem com testes automatizados fortes, controle de versão maduro e feedback rápido ([Google Cloud: DORA 2025](https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report)). O DORA AI Capabilities Model lista sete capacidades: postura clara sobre IA, ecossistema de dados saudável, dados internos acessíveis à IA, controle de versão forte, lotes pequenos, foco no usuário e plataforma interna de qualidade ([Google Cloud: AI Capabilities Model](https://cloud.google.com/blog/products/ai-machine-learning/introducing-doras-inaugural-ai-capabilities-model)). Em 2026, o relatório de ROI previu uma curva em J e um "imposto de instabilidade" ([InfoQ, 11/05/2026](https://www.infoq.com/news/2026/05/dora-roi-ai-assisted-dev-report/)). Fontes secundárias dizem que o DORA não fará a pesquisa anual de 2026 ([LeadDev](https://leaddev.com/reporting/whats-next-for-dora)).

**Regra prática para o Kairós.** Com um único desenvolvedor, a vazão já parece "elite" por construção. **O sinal útil é o par change fail rate + rework rate e a sua tendência**, exatamente o que o DORA diz que a IA piora. Com n pequeno, use mediana e não média, e nunca otimize frequência de deploy como fim (inferência).

## 3. SLI, SLO e error budget: escolher quanto pode falhar

Na definição do Google ([SRE book cap. 4](https://sre.google/sre-book/service-level-objectives/); [SRE workbook: Implementing SLOs](https://sre.google/workbook/implementing-slos/)):

- **SLI** é a razão *eventos bons / eventos válidos*.
- **SLO** é a meta para esse SLI numa janela.
- **SLA** é o contrato com consequências, e deve ser mais frouxo que o SLO.

Buscar 100% é o alvo errado: o usuário não distingue disponibilidade muito alta de 100%, e cada nove a mais custa desproporcionalmente ([SRE book cap. 3](https://sre.google/sre-book/embracing-risk/)). Latência deve usar percentis, nunca média.

**Error budget = 1 − SLO.** Numa janela de 30 dias (30 × 24 × 60 × (1 − SLO)):

| SLO | Orçamento em 30 dias |
|---|---|
| 99% | 7,2 h |
| 99,5% | 3,6 h |
| 99,9% | 43,2 min |
| 99,95% | 21,6 min |
| 99,99% | 4,32 min |

A política de error budget de exemplo do workbook tem três regras ([SRE workbook: Error Budget Policy](https://sre.google/workbook/error-budget-policy/)):

1. Se o orçamento das últimas quatro semanas estourou, congele mudanças, exceto P0 e segurança, até voltar ao SLO.
2. Se um incidente consumir mais de 20% do orçamento, faça um postmortem com pelo menos uma ação P0.
3. Se uma mesma classe de falha consumir mais de 20% num trimestre, ela vira prioridade no planejamento.

Para esta stack, a recomendação (inferência) é de **1 a 3 SLOs por produto**, todos voltados ao usuário: disponibilidade das rotas críticas, p95/p99 de latência e sucesso de jobs críticos como confirmação de pagamento. Use janela de 28 ou 30 dias e metas entre **99,5% e 99,9%**. Um SLO ponta a ponta acima do SLA da dependência mais fraca não é realista. Os SLOs da Conta Passos ainda não foram definidos por Pedro (ver [[Kairós - Conhecimento#Decisões pendentes]]).

## 4. Toil

O toil é o trabalho manual, repetitivo, automatizável, tático, sem valor duradouro e que cresce linearmente com o serviço. O SRE limita o tempo operacional a 50% ([SRE book cap. 5](https://sre.google/sre-book/eliminating-toil/); [SRE book: Introduction](https://sre.google/sre-book/introduction/)).

O Kairós registra cada intervenção manual de Pedro (restart, correção de dado, reexecução de job) e relata as horas de toil por mês como candidatas à automação (inferência).

## 5. Padrões de confiabilidade que o Kairós deve reconhecer no código

| Padrão | Regra | Fonte |
|---|---|---|
| Health checks | Liveness não depende de dependências externas (senão uma oscilação do banco reinicia a frota inteira); readiness pode checar dependências críticas | [AWS Builders' Library: health checks](https://aws.amazon.com/builders-library/implementing-health-checks/) |
| Timeouts e retries | Toda chamada remota tem timeout; tente de novo em uma camada só, com tentativas limitadas, backoff exponencial **com jitter** e retry budget | [AWS: timeouts, retries, jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) |
| Jitter | Full jitter: `sleep = random(0, min(cap, base * 2^attempt))`; decorrelated: `sleep = min(cap, random(base, sleep*3))` | [AWS Architecture Blog](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) |
| Circuit breaker | Abre após N falhas e falha rápido; meio-aberto deixa passar uma chamada de teste | [Fowler: CircuitBreaker](https://martinfowler.com/bliki/CircuitBreaker.html) |
| Idempotência | Chave de idempotência por mutação; repetições recebem o mesmo resultado; webhooks de pagamento precisam disso porque o provedor reenvia | [AWS: idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/); [Stripe](https://docs.stripe.com/api/idempotent_requests) |
| Rate limiting | HTTP 429 com `Retry-After` | [RFC 6585](https://www.rfc-editor.org/rfc/rfc6585); [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#name-retry-after) |
| Load shedding | Rejeitar cedo e barato sob sobrecarga, priorizando tráfego importante | [AWS: load shedding](https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/) |
| Filas | Filas ilimitadas escondem sobrecarga e geram backlog "insuperável"; limite a fila e monitore profundidade e idade do job mais antigo | [AWS: queue backlogs](https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/) |

**Indicadores antecedentes** (aparecem antes da queima do SLO; inferência): contagem de retries e aberturas de breaker por dependência, 429 emitidos e recebidos, profundidade e idade da fila, e tempo de espera no pool do banco.

## 6. A reverificar

- Itens do SRE book citados de memória na pesquisa (toil ~1/3, limiares da política de error budget, playbooks 3×): fonte estável, texto não rebuscado.
- DORA: fim da pesquisa anual de 2026, data do relatório de ROI e números de IA de 2024 (−1,5%/−7,2%) vêm de fonte secundária ou não foram reverificados no PDF.

---

## Fontes

- Atlassian, CALMS framework: https://www.atlassian.com/devops/frameworks/calms-framework
- IT Revolution, The Three Ways: https://itrevolution.com/articles/the-three-ways-principles-underpinning-devops/
- DORA capabilities: https://dora.dev/capabilities/
- DORA metrics guide: https://dora.dev/guides/dora-metrics/
- Octopus, clusters DORA 2024: https://octopus.com/blog/2024-devops-performance-clusters
- Relatório DORA 2024 (PDF): https://services.google.com/fh/files/misc/2024_final_dora_report.pdf
- Google Cloud, relatório DORA 2025: https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report
- Google Cloud, DORA AI Capabilities Model: https://cloud.google.com/blog/products/ai-machine-learning/introducing-doras-inaugural-ai-capabilities-model
- InfoQ, relatório DORA de ROI (11/05/2026): https://www.infoq.com/news/2026/05/dora-roi-ai-assisted-dev-report/
- LeadDev, futuro do DORA: https://leaddev.com/reporting/whats-next-for-dora
- Google SRE book, cap. 3 (Embracing Risk): https://sre.google/sre-book/embracing-risk/
- Google SRE book, cap. 4 (Service Level Objectives): https://sre.google/sre-book/service-level-objectives/
- Google SRE book, cap. 5 (Eliminating Toil): https://sre.google/sre-book/eliminating-toil/
- Google SRE book, Introduction: https://sre.google/sre-book/introduction/
- Google SRE workbook, Implementing SLOs: https://sre.google/workbook/implementing-slos/
- Google SRE workbook, Error Budget Policy: https://sre.google/workbook/error-budget-policy/
- AWS Builders' Library, health checks: https://aws.amazon.com/builders-library/implementing-health-checks/
- AWS Builders' Library, timeouts, retries e jitter: https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
- AWS Architecture Blog, exponential backoff and jitter: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/
- Martin Fowler, CircuitBreaker: https://martinfowler.com/bliki/CircuitBreaker.html
- AWS Builders' Library, idempotent APIs: https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/
- Stripe, idempotent requests: https://docs.stripe.com/api/idempotent_requests
- RFC 6585 (429): https://www.rfc-editor.org/rfc/rfc6585
- RFC 9110 (Retry-After): https://www.rfc-editor.org/rfc/rfc9110#name-retry-after
- AWS Builders' Library, load shedding: https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/
- AWS Builders' Library, queue backlogs: https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/
