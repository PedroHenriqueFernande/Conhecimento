---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: planejamento de capacidade, teoria de filas, sobrecarga, picos conhecidos, teste de carga, métricas de desempenho e FinOps
atualizado: 2026-12-15
---

# Capacidade, carga e custos

A abertura de inscrições se vence com controle de admissão e pré-escala, não com servidores de última hora. Base teórica do [[Kairós]], agnóstica de plataforma. A prática do teste de carga na Conta Passos (laboratório, travas, comandos) está em [[Kairós - Laboratório de Carga Local]]; os gatilhos e o inventário, em [[Kairós - Conhecimento]]. Pesquisa de 14/12/2026; "inferência" marca conclusão derivada das fontes. Fontes no fim.

---

## 1. Medir capacidade em recursos e respeitar a curva de filas

O Google desaconselha QPS como medida de capacidade, porque o custo das requisições varia. A medida certa são **recursos**: CPU funciona bem como sinal de provisionamento, já que pressão de memória em runtimes com GC aparece como CPU extra ([SRE book: Handling Overload](https://sre.google/sre-book/handling-overload/)). Sobrecarga provoca **colapso de vazão, não um platô**: um frontend que atende 1.000 QPS e recebe 1.200 pode cair bem abaixo de 1.000 ([SRE book: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/)).

A teoria de filas explica o porquê. Numa fila M/M/1, **R = S / (1 − ρ)**, com S o tempo de serviço e ρ a utilização ([Wikipedia: M/M/1](https://en.wikipedia.org/wiki/M/M/1_queue)):

| Utilização ρ | Tempo de resposta R |
|---|---|
| 10% | 1,11 × S |
| 50% | 2 × S |
| 80% | 5 × S |
| 90% | 10 × S |
| → 100% | → ∞ |

O "joelho em 70–80%" é heurística de praticantes e é contestado: a CMG perguntou em 2023 se o joelho existe ([CMG MeasureIT](https://www.cmg.org/2023/06/does-the-knee/)). Mesmo assim, a regra operacional do Kairós (inferência) fica assim:

- **Planejar o pico esperado para ≤ 70–80%** de utilização do recurso mais restrito.
- **Recomendar escala** quando a utilização sustentada no pico passar de ~70% por vários dias, ou quando houver queima de SLO de p95/p99 com utilização acima de ~60%.
- **Sinalizar candidato a redução** quando o pico ficar abaixo de ~50%.

### Lei de Little

**L = λW** converte tráfego em concorrência: 16 req/s × 1,2 s ≈ 19,2 requisições simultâneas ([Wikipedia: Little's law](https://en.wikipedia.org/wiki/Little%27s_law); [Microsoft TechCommunity](https://techcommunity.microsoft.com/blog/testingspotblog/little-law-of-queuing-theory-and-how-it-impacts-load-testers/367620)).

Ela também serve de diagnóstico. Se a concorrência medida estiver muito acima de λ × W_alvo, o sistema está preso num recurso disputado e não subprovisionado, e **adicionar réplicas de app contra um banco saturado pode piorar a latência** ([DEV: Little's Law e pools](https://dev.to/speed_engineer/littles-law-explains-why-your-connection-pool-fix-actually-worked-4ndi)). É a armadilha "sintoma como causa" ([[Kairós - Autonomia e Salvaguardas]]) aplicada à capacidade: **antes de recomendar réplicas, o Kairós olha o pool e a CPU do banco**. Na Conta Passos isso pesa em dobro: o banco é o gargalo provável (ver [[Kairós - Conhecimento#Inventário de produção]]).

## 2. Sobrecarga: retries, deadlines e quem é descartado primeiro

| Mecanismo | Número de referência | Fonte |
|---|---|---|
| Retry budget | No máximo 3 tentativas por requisição; por cliente, retries < 10% das requisições (amplificação de ~3× cai para ~1,1×) | [SRE: Handling Overload](https://sre.google/sre-book/handling-overload/) |
| Retries aninhados | 4 tentativas × 3 camadas = 4³ = 64 chamadas no banco | [SRE: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) |
| Throttling adaptativo | Rejeitar localmente quando `requests ≥ K × accepts` em 2 min (K = 2; 1,1 é mais agressivo) | [SRE: Handling Overload](https://sre.google/sre-book/handling-overload/) |
| Criticidade | Descartar primeiro o tráfego menos crítico; aqui, checkout e confirmação de pagamento vêm antes de navegação, analytics e e-mails | [SRE: Handling Overload](https://sre.google/sre-book/handling-overload/) |
| Deadlines | Com 1.000 threads, 5% das requisições travadas e deadline de 100 s, só ~19,6% têm sucesso; propagar deadline e limitar a fração de threads por cliente (ex.: 25%) | [SRE: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) |
| Fila no servidor | Fila 10× maior que o número de threads com requisições de 100 ms → ~1,1 s de espera; para tráfego estável, fila ≤ 50% do pool | [SRE: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) |
| Cache frio | Cache que funciona como capacidade é perigoso; aumentar a carga aos poucos depois de restart | [SRE: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/) |

## 3. Picos conhecidos: a taxa de liberação é o contrato de capacidade

Para vendas com hora marcada, o controle mais forte é a **admissão na frente da origem**:

- O **Cloudflare Waiting Room** trabalha com dois limiares, "total active users" e "new users per minute", fila FIFO por cookie e estimativa de espera atualizada a cada 20 s ([Cloudflare Waiting Room](https://developers.cloudflare.com/waiting-room/about/)).
- O padrão da **Queue-it** põe os adiantados numa pré-fila, embaralha a ordem na abertura (o que tira a vantagem de bots) e libera na taxa definida pelo vendedor ([Queue-it](https://queue-it.com/blog/online-ticket-queue/)); são afirmações do fornecedor.

Recomendação (inferência): fixar a taxa de liberação em **~70% da vazão de checkout medida em teste de carga dentro do SLO**. Durante o evento, ajusta-se a taxa, não os servidores. A escolha de waiting room é uma decisão de produto de Pedro.

**Planilha da abertura (Lei de Little):** λ de pico de checkouts × p95 de tempo no servidor = L. Compare L com:

- a concorrência da app (réplicas × concorrência por réplica);
- o pool do banco (~0,9 × `max_connections` no tamanho em vigor; ver [[Kairós - Plataforma Neon e Postgres]]).

Se L passar de ~70% de qualquer um dos dois, o Kairós recomenda pré-escala ou taxa de liberação menor.

### Checklist de pré-escala

Para uma abertura conhecida. O Kairós monta a recomendação, Pedro decide e o Kairós executa só as partes de escala autorizadas ([[Kairós - Autonomia e Salvaguardas]]). Os demais itens são lembretes para Pedro.

| Prazo | Item |
|---|---|
| T−24 h | Recomendação enviada a Pedro (via Nilo), com números do evento (inscritos esperados, histórico) |
| Antes de T−1 h | Subir o min CU do Neon, que também sobe `max_connections` e exige restart, portanto fora do tráfego |
| Antes de T−1 h | Adicionar réplicas da API, conferindo o orçamento de conexões |
| Antes de T−1 h | Confirmar strings `-pooler` em uso |
| Antes de T−1 h | Aquecer caches |
| Antes de T−1 h | Pausar jobs não críticos (decisão de Pedro) |
| Antes de T−1 h | Ativar a waiting room, se houver |
| Antes de T−1 h | Conferir limites do provedor de pagamento |
| T+N h | Lembrete agendado para recomendar a redução |

(Inferência a partir de [Neon: computes](https://neon.com/docs/manage/computes) e [Railway: scaling](https://docs.railway.com/deployments/scaling))

## 4. Teste de carga: o spike test da abertura é o mais importante

| Tipo k6 | Carga | Duração | Quando |
|---|---|---|---|
| Smoke | Mínima | Segundos a minutos | A cada mudança relevante |
| Average-load | Típica | 5–60 min | Mensal |
| Stress | Acima da média | 5–60 min | Antes de mudanças grandes |
| Spike | Muito alta, subida brusca | Poucos minutos | **Antes de cada evento grande** |
| Soak | Média | Horas | Trimestral (vazamentos de memória e conexões no worker) |
| Breakpoint | Crescente até quebrar | Variável | 1–2×/ano |

([Grafana k6: test types](https://grafana.com/docs/k6/latest/testing-guides/test-types/); cadência é inferência)

**Cenário da abertura** (inferência):

- modelo aberto `ramping-arrival-rate`, de 0 ao pico em menos de 60 s, com platô de 5–10 min;
- mistura de jornadas tirada de uma abertura passada, por exemplo 70% ver o evento, 20% iniciar inscrição e 10% pagar, com think time;
- provedor de pagamento mockado.

**Limiares declarados antes do teste** (ponto de partida, sem fonte): `http_req_failed` < 1%, p95 < 500 ms e p99 < 1.500 ms no checkout, e nenhum 5xx no webhook de pagamento.

**Onde rodar.** A pesquisa recomenda um **branch Neon criado a partir da produção**: criar o branch não adiciona carga ao pai, e o branch nasce com os dados reais ([Neon: k6 com branching](https://neon.com/guides/k6-load-test-neon-branching)). Dê a ele o mesmo min/max CU da produção, ou o resultado subestima a capacidade. Rode contra um preview, **nunca contra a produção nem contra provedores reais de pagamento, e-mail ou SMS**, e apague tudo depois. Na equipe de Pedro, a regra é mais estrita: **teste de carga é local**; o branch Neon temporário só com autorização de Pedro para aquela execução ([[Kairós - Laboratório de Carga Local]]).

O SRE book manda verificar se o sistema rejeita graciosamente ou desaba, e se ele se recupera sozinho ([SRE: Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/)). **A capacidade prática é o RPS em que o p95 sobe forte enquanto a vazão achata; o pico planejado fica em ~70% disso.**

## 5. Métricas de desempenho

- Médias escondem a cauda. Use **p50/p95/p99** no backend.
- Um p99 que sobe com p50 estável indica **contenção** (pool, lock), não lentidão uniforme (inferência).
- Compare com uma linha de base de 7–28 dias, no mesmo dia da semana e hora.
- **Apdex** = (Satisfeitos + Tolerantes/2) / Total, com satisfeito ≤ T, tolerante entre T e 4T, e frustrado > 4T ou erro ([New Relic: Apdex](https://docs.newrelic.com/docs/apm/new-relic-apm/apdex/apdex-measure-user-satisfaction/)).
- **Core Web Vitals "bons" no p75:** LCP ≤ 2,5 s (ruim > 4 s) e INP ≤ 200 ms (ruim > 500 ms) ([web.dev: thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds)). Mantenha alertas de CWV (p75) separados dos SLOs de backend (p95/p99).

## 6. FinOps para um dono: custo unitário, anomalia diária e revisão mensal

O framework FinOps é um ciclo Inform → Optimize → Operate ([FinOps Foundation 2025](https://finops.org/insights/2025-finops-framework)). Ele inclui custo unitário ([Measure Unit Costs](https://www.finops.org/framework/capabilities/measure-unit-costs/)) e gestão de anomalias ([Anomaly Management](https://www.finops.org/framework/capabilities/anomaly-management/)). Para o produto de eventos (inferência):

- **Custo por inscrição paga** = (Vercel + Railway + Neon + infra de terceiros do mês) ÷ inscrições pagas.
- **Custo por evento com inscrição aberta.**
- Custo unitário subindo com volume estável é desperdício.

**Regra diária de anomalia** (heurística): alertar quando o gasto diário de um provedor passar de **max(2× mediana de 14 dias, mediana + 3 MAD)**, ou quando a projeção do mês passar o orçamento em mais de 20%.

**Revisão mensal de 30 min**, preparada pelo Kairós para Pedro decidir (rotina em [[Kairós - Rotina]]):

1. Gasto total vs. orçamento e vs. os últimos 3 meses.
2. Gasto por provedor e por serviço.
3. Custos unitários.
4. Anomalias.
5. Recursos ociosos: branches de preview, réplicas sobrando, min CU alto, serviços abaixo de 30% no pico.
6. Eventos futuros e seu custo esperado.
7. Ações com economia estimada.
8. Conferência de orçamentos e caps.

**Armadilhas de cobrança por uso nesta stack** (inferência):

- A escala vertical automática da Railway absorve vazamentos de memória na fatura.
- No Neon, max CU alto, computes que nunca suspendem e branches esquecidos.
- Pré-escala de evento que ninguém reverte.
- Bots aumentando invocações e transferência na Vercel.
- Tempestades de retry.
- O próprio consumo de LLM do Kairós.

**Caps rígidos protegem dinheiro mas derrubam a produção:** o hard limit da Railway desliga os workloads e o pause da Vercel devolve 503 ([[Kairós - Plataforma Railway]], [[Kairós - Plataforma Vercel]]). Num site de receita, prefira alertas em 50/75/90% e um cap rígido bem acima do pico esperado, por exemplo 2–3× o normal, conferido antes de grandes eventos.

## 7. A reverificar

- "Joelho" de 70–80% de utilização: heurística contestada ([CMG](https://www.cmg.org/2023/06/does-the-knee/)).
- Limites de teste de carga em sandbox de pagamento (Stripe/Mercado Pago): não verificado; mockar por padrão.

---

## Fontes

- Google SRE book, Handling Overload: https://sre.google/sre-book/handling-overload/
- Google SRE book, Addressing Cascading Failures: https://sre.google/sre-book/addressing-cascading-failures/
- Wikipedia, M/M/1 queue: https://en.wikipedia.org/wiki/M/M/1_queue
- CMG MeasureIT, Does the knee exist? (2023): https://www.cmg.org/2023/06/does-the-knee/
- Wikipedia, Little's law: https://en.wikipedia.org/wiki/Little%27s_law
- Microsoft TechCommunity, Little's law e testes de carga: https://techcommunity.microsoft.com/blog/testingspotblog/little-law-of-queuing-theory-and-how-it-impacts-load-testers/367620
- DEV, Little's Law e pools de conexão: https://dev.to/speed_engineer/littles-law-explains-why-your-connection-pool-fix-actually-worked-4ndi
- Cloudflare Waiting Room: https://developers.cloudflare.com/waiting-room/about/
- Queue-it, online ticket queue: https://queue-it.com/blog/online-ticket-queue/
- Neon, Manage computes: https://neon.com/docs/manage/computes
- Neon, k6 load test com branching: https://neon.com/guides/k6-load-test-neon-branching
- Railway, Scaling: https://docs.railway.com/deployments/scaling
- Grafana k6, test types: https://grafana.com/docs/k6/latest/testing-guides/test-types/
- New Relic, Apdex: https://docs.newrelic.com/docs/apm/new-relic-apm/apdex/apdex-measure-user-satisfaction/
- web.dev, Core Web Vitals thresholds: https://web.dev/articles/defining-core-web-vitals-thresholds
- FinOps Foundation, framework 2025: https://finops.org/insights/2025-finops-framework
- FinOps Foundation, Measure Unit Costs: https://www.finops.org/framework/capabilities/measure-unit-costs/
- FinOps Foundation, Anomaly Management: https://www.finops.org/framework/capabilities/anomaly-management/
