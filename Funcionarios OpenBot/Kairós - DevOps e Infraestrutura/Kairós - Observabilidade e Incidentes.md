---
tipo: conhecimento
agente: "[[Kairós]]"
assunto: observabilidade, alertas por burn rate, severidade, resposta a incidentes e postmortems
atualizado: 2026-12-15
---

# Observabilidade e incidentes

Alertar sintomas, diagnosticar causas, tratar MTTR com ceticismo. Base teórica do [[Kairós]], agnóstica de plataforma. A aplicação à [[Conta Passos]] (fontes de dados, gatilhos, formatos) está em [[Kairós - Conhecimento]]. Pesquisa de 14/12/2026; "inferência" marca conclusão derivada das fontes. Fontes no fim.

---

## 1. Três métodos para três perguntas

| Método | Componentes | Para quê | Fonte |
|---|---|---|---|
| **Quatro Sinais Dourados** | Latência, tráfego, erros, saturação | Mínimo para um sistema voltado ao usuário. Um erro rápido continua sendo erro: meça a latência de sucessos e a de falhas separadamente | [SRE book cap. 6](https://sre.google/sre-book/monitoring-distributed-systems/) |
| **RED** | Rate, Errors, Duration | Serviços orientados a requisição, do ponto de vista do usuário | [Grafana: RED](https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/) |
| **USE** | Utilization, Saturation, Errors | Varrer recursos atrás do gargalo | [Brendan Gregg: USE](https://www.brendangregg.com/usemethod.html) |

Num PaaS o time não vê a CPU do host. O USE se aplica então aos recursos que o time controla (inferência):

- **pool de conexões:** uso = ativas/máximo; saturação = clientes esperando; erros = timeouts de aquisição;
- **CU do Neon;**
- **fila do BullMQ;**
- **memória por réplica;**
- **folga de rate limit** em APIs de terceiros.

RED e golden signals se aplicam por rota HTTP e por tipo de job.

A instrumentação deve seguir o **OpenTelemetry**: sinais de traces, métricas e logs, protocolo OTLP e convenções semânticas como `http.request.method`, `http.response.status_code` e `db.system`. Logs devem ser estruturados (JSON) e correlacionados por `TraceId`/`SpanId` ([OTel: Signals](https://opentelemetry.io/docs/concepts/signals/); [OTel: Logs data model](https://opentelemetry.io/docs/specs/otel/logs/data-model/)).

## 2. Alertas por burn rate, com proteção para tráfego baixo

Burn rate é a velocidade de consumo do orçamento de erro (error budget, em [[Kairós - Fundamentos de DevOps e SRE]]); burn 1 gasta exatamente o orçamento na janela. Fórmulas do workbook ([SRE workbook cap. 5](https://sre.google/workbook/alerting-on-slos/)):

- **tempo até esgotar = período / burn rate**
- **orçamento consumido = burn rate × janela do alerta / período**
- **dispare quando taxa de erro > burn rate × (1 − SLO)**. Exemplo: 14,4 × 0,001 = 1,44% de erros para um SLO de 99,9%.

Ponto de partida recomendado, multi-janela e multi-burn-rate:

| Orçamento consumido | Janela longa | Janela curta | Burn rate | Ação |
|---|---|---|---|---|
| 2% | 1 h | 5 min | 14,4 | Avisar Pedro na hora |
| 5% | 6 h | 30 min | 6 | Avisar Pedro na hora |
| 10% | 3 dias | 6 h | 1 | Resumo diário |

A janela curta tem 1/12 da longa, e **as duas precisam passar do limiar**. Assim o alerta só dispara enquanto o orçamento ainda está queimando e se desarma rápido.

**Tráfego baixo.** Em serviço de pouco tráfego, uma única falha parece um burn rate enorme. O workbook sugere tráfego sintético, agrupar serviços que compartilham domínio de falha, retries no cliente, metas menores ou janelas maiores. Para SaaS pequeno, isso significa (inferência): sondas sintéticas a cada 1–5 min nas jornadas críticas e um **número mínimo de eventos na janela** antes de alertar.

**Teste de cada alerta** ([SRE book cap. 6](https://sre.google/sre-book/monitoring-distributed-systems/); [SRE book cap. 11](https://sre.google/sre-book/being-on-call/)):

- O alerta detecta algo urgente, acionável e visível ao usuário que nada mais detectaria?
- Exige inteligência humana?
- Pode esperar até de manhã?
- Carga sustentável de plantão: no máximo **dois incidentes por turno de 12 h**.

Cada definição de alerta na base do Kairós traz: **sintoma, impacto, SLO afetado, primeiras consultas de diagnóstico, runbook e dono ou ação automática**. Alerta sem esses campos deve ser apagado (inferência).

## 3. Severidade

Escala recomendada (inferência a partir de [Atlassian](https://www.atlassian.com/incident-management/kpis/severity-levels) e [PagerDuty](https://response.pagerduty.com/before/severity_levels/)):

| Severidade | Critério | Resposta |
|---|---|---|
| **SEV1** | Jornada crítica fora do ar (inscrição, pagamento), perda ou corrupção de dados, incidente de segurança | Alerta a Pedro na hora, a qualquer hora |
| **SEV2** | Degradação, parte dos clientes afetada, SLO em queima rápida (14,4×/6×) | Alerta a Pedro na hora |
| **SEV3** | Pouco ou nenhum impacto no usuário | Resumo diário |

Como Pedro não tem horário comercial (regra 7 de [[Funcionários OpenBot]]), nada é segurado por causa do horário. A pesquisa sugere que, à noite, só SEV1 e burn 14,4×/6× acordem o dono; isso é a decisão pendente nº 13 (ver [[Kairós - Conhecimento#Decisões pendentes]]) e, enquanto Pedro não decidir, vale a regra 7.

A regra do PagerDuty é **"na dúvida, assuma a severidade maior"** e rebaixe depois.

## 4. Incidentes: mitigar primeiro, entender depois

- **Declarar cedo** (Google): declare se precisar de ajuda externa, se a falha estiver visível ao cliente ou se continuar sem solução após uma hora de análise ([SRE book cap. 14](https://sre.google/sre-book/managing-incidents/)).
- O **comandante do incidente** coordena e não põe a mão na massa ([PagerDuty: roles](https://response.pagerduty.com/before/different_roles/)).
- Durante o incidente, a prioridade é **estancar o sangramento**, não achar a causa raiz ([PagerDuty: during an incident](https://response.pagerduty.com/during/during_an_incident/)).

**Papéis na equipe de Pedro** (inferência). Com um humano só, Pedro acumula o papel de comandante para tudo que é irreversível. O Kairós fica com os papéis de:

- **escriba:** linha do tempo do incidente;
- **triagem de primeira linha:** correlacionar com deploys recentes, descartar incidente de plataforma;
- **redator de comunicações:** as mensagens a Pedro, via Nilo.

**Mitigações padrão em PaaS:** rollback, feature flag desligada, escala de instâncias, pausa de worker e restauração de branch do banco. Cada runbook deve listá-las com o comando exato. Segundo o Google, playbooks melhoram o MTTR em cerca de **3×** em relação a improvisar ([SRE book: Introduction](https://sre.google/sre-book/introduction/)). Na equipe de Pedro, das mitigações acima o Kairós só executa escala, e só nas condições de [[Kairós - Autonomia e Salvaguardas]]. O resto é recomendação.

**Runbook para um agente** é uma tabela de decisão determinística, com estes campos:

1. gatilho e limiar;
2. consultas somente leitura de confirmação;
3. como é o "normal";
4. ramos de decisão;
5. ação com parâmetros;
6. efeito esperado e consulta de verificação;
7. rollback;
8. condições de "pare e escale para Pedro".

## 5. Postmortems sem culpa

Obrigatórios em quatro casos ([SRE book cap. 15](https://sre.google/sre-book/postmortem-culture/)):

1. indisponibilidade ou degradação visível acima de um limiar;
2. qualquer perda de dados;
3. intervenção manual de plantão (rollback, desvio de tráfego);
4. **falha do próprio monitoramento** (incidente descoberto à mão).

Modelo do Google ([exemplo de postmortem](https://sre.google/sre-book/example-postmortem/)): resumo, impacto, causas, gatilho, resolução, detecção, ações (mitigar/prevenir/processo, com dono), lições ("onde tivemos sorte") e linha do tempo.

## 6. Não use o MTTR como métrica de tendência

- O relatório VOID mostrou que a duração de incidentes tem distribuição assimétrica positiva: média, mediana e moda representam mal os dados ([InfoQ sobre o VOID](https://www.infoq.com/news/2022/10/mttr-effective-metric/)).
- A simulação de Monte Carlo do Google mostrou que uma redução real de 10% na duração não produz redução confiável no MTTR, seja qual for o tamanho da amostra ([Google: Incident Metrics in SRE](https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/)).

Com poucos incidentes por ano, relatar **contagem por severidade, orçamento consumido por incidente e medianas**, e analisar cada postmortem qualitativamente.

## 7. O monitor também precisa de monitor

O Kairós roda no PC de Pedro, sempre ligado. Uma queda de energia, de internet ou do próprio PC deixa a produção sem observação justamente quando ninguém está olhando (inferência). Como "falha do monitoramento" é gatilho de postmortem, a base prevê:

- uma **sonda sintética externa**, independente do PC;
- um **heartbeat do Kairós** que alarme pela ausência.

A Railway, por exemplo, sugere um template de Uptime Kuma para monitoramento contínuo ([Railway: healthchecks](https://docs.railway.com/reference/healthchecks)). Ainda não existe na Conta Passos: é a decisão pendente nº 19. O formato das mensagens está em [[Kairós - Conhecimento#Formatos das mensagens]].

---

## Fontes

- Google SRE book, cap. 6 (Monitoring Distributed Systems): https://sre.google/sre-book/monitoring-distributed-systems/
- Google SRE book, cap. 11 (Being On-Call): https://sre.google/sre-book/being-on-call/
- Google SRE book, cap. 14 (Managing Incidents): https://sre.google/sre-book/managing-incidents/
- Google SRE book, cap. 15 (Postmortem Culture): https://sre.google/sre-book/postmortem-culture/
- Google SRE book, exemplo de postmortem: https://sre.google/sre-book/example-postmortem/
- Google SRE book, Introduction: https://sre.google/sre-book/introduction/
- Google SRE workbook, cap. 5 (Alerting on SLOs): https://sre.google/workbook/alerting-on-slos/
- Google, Incident Metrics in SRE: https://sre.google/resources/practices-and-processes/incident-metrics-in-sre/
- Grafana, The RED Method: https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/
- Brendan Gregg, The USE Method: https://www.brendangregg.com/usemethod.html
- OpenTelemetry, Signals: https://opentelemetry.io/docs/concepts/signals/
- OpenTelemetry, Logs data model: https://opentelemetry.io/docs/specs/otel/logs/data-model/
- Atlassian, severity levels: https://www.atlassian.com/incident-management/kpis/severity-levels
- PagerDuty, severity levels: https://response.pagerduty.com/before/severity_levels/
- PagerDuty, different roles: https://response.pagerduty.com/before/different_roles/
- PagerDuty, during an incident: https://response.pagerduty.com/during/during_an_incident/
- InfoQ, VOID e MTTR: https://www.infoq.com/news/2022/10/mttr-effective-metric/
- Railway, healthchecks: https://docs.railway.com/reference/healthchecks
