---
tipo: conhecimento
agente: "[[Kairós]]"
projeto: "[[Conta Passos]]"
atualizado: 2026-12-15
---

# Conhecimento do Kairós

Aplicação prática da base teórica ([[Kairós - Fundamentos de DevOps e SRE]], [[Kairós - Observabilidade e Incidentes]], [[Kairós - CI-CD e Releases]], [[Kairós - Capacidade, Carga e Custos]]), das notas de plataforma ([[Kairós - Plataforma Vercel]], [[Kairós - Plataforma Railway]], [[Kairós - Plataforma Neon e Postgres]]) e da política de [[Kairós - Autonomia e Salvaguardas]] à produção da [[Conta Passos]]. Inventário lido em 15/12/2026. **Se a produção divergir desta nota, vale a produção**, e o Kairós avisa Pedro via Nilo.

Sem credenciais, IDs de projeto ou endpoint, hostnames nem strings de conexão nesta nota: os recursos são citados pelo papel ("primário", "réplica de leitura"). Os valores reais ficam nos `.env` e nas CLIs.

## Inventário de produção

Lido em 15/12/2026.

**Railway**

| Serviço | Réplicas × limite por réplica | Região | Observação |
|---|---|---|---|
| Backend | **2** × 4 vCPU / 4 GB | us-east4 | Workers desligados nele. **Mínimo de 2 réplicas** (decisão de Pedro, 15/12/2026) |
| Workers | 1 × 1 vCPU / 1 GB | us-east4 | Jobs BullMQ |
| WhatsApp Worker | 1 × 1 vCPU / 1 GB | us-west2 | **Desligado por decisão de Pedro (15/12/2026), fora do monitoramento até ele reintegrar** |
| WAHA | — | — | Offline. **Desligado por decisão de Pedro (15/12/2026), fora do monitoramento até ele reintegrar** |
| Redis 8.2 | — | — | Usado **só para rate limit** |

**Upstash Redis** (externo): uso geral e BullMQ.

**Neon** (aws-us-east-1, Postgres 17, branch de produção com ~1 GB)

| Compute | Autoscaling | Suspensão | Observação |
|---|---|---|---|
| Primário (produção) | 0,25–1 CU | **scale to zero após 300 s** | A app conecta **direto**, sem pooler |
| Réplica de leitura (produção) | 0,25–1 CU | suspende após 300 s | A app chega a ela pelo pooler (PgBouncer) do Neon |
| Branch "homologacao" | 0,5–2 CU | **sempre ligado** | Maior que a produção |

- Restore (history) window: **6 h**.

**Vercel:** frontend com região padrão das functions em `iad1`, a mesma região do banco.

**Planos** de Vercel, Railway e Neon: **não levantados**. Definem preços por CU, retenção de logs e métricas, alertas nativos e teto de réplicas. Até lá, toda estimativa de custo diz qual plano supôs.

### Achados do inventário

1. **Desequilíbrio de capacidade.** As réplicas do Backend somam 8 vCPU; o banco chega no máximo a 1 CU (1 vCPU / ~4 GB). **O banco é o provável primeiro gargalo.** A alavanca de capacidade para esse desequilíbrio é o **Neon**, não menos réplicas do Backend. O Kairós **nunca** recomenda descer o Backend abaixo de 2 réplicas (decisão de Pedro, 15/12/2026: disponibilidade em deploys e falhas; a Railway cobra uso real, então uma réplica ociosa custa pouco).
2. **Topologia de conexões parece invertida.** O runtime conecta direto ao primário (sem pooler); a réplica é acessada pelo pooler; e o `DIRECT_URL`, usado pelas migrations do Prisma, aponta para o pooler do primário. A regra da pesquisa é o oposto: **app no `-pooler`, migrations na conexão direta**. Não confirmado se é intencional; sinalizado a Pedro. Consequências enquanto não for resolvido:
   - o teto de conexões da app é o `max_connections` do primário no tamanho em vigor (112 a 0,25 CU; 450 a 1 CU; conferir com `SHOW max_connections;`), não o pool do PgBouncer;
   - cada réplica nova do Backend ou dos Workers soma o pool inteiro dela a esse teto;
   - migrations pelo pooler (modo transação) correm risco com `CREATE INDEX CONCURRENTLY`, advisory locks de sessão e `SET` de sessão.
3. **Scale to zero ligado no primário de produção.** A pesquisa recomenda desligar (`suspend_timeout_seconds: -1`): suspensão joga fora o cache, compute suspensa não exporta métricas, e no incidente de maio de 2025 em us-east-1 bancos inativos ficaram até 5,5 h sem conseguir iniciar. Também faz a primeira onda de um pico encontrar o banco no menor tamanho.
4. **Restore window de 6 h.** A pesquisa recomenda 7 dias (604800 s) em produção. Com 6 h, um erro de dados descoberto na manhã seguinte não tem volta.
5. **Homologação sempre ligada e maior que a produção** (0,5–2 CU contra 0,25–1 CU). Custo contínuo sem tráfego de usuário.

**WhatsApp da Conta Passos (WhatsApp Worker e WAHA):** desligado por decisão de Pedro (15/12/2026), fora do monitoramento até ele reintegrar. O Kairós não cria gatilho, alerta nem recomendação sobre esses serviços. Quando Pedro voltar a usar o WhatsApp, ele mesmo acrescenta isso ao conhecimento dos agentes.

Os achados 2 a 5 estão em [[Kairós#Pendências]] para Pedro decidir.

### Linha de base registrada

Ponto de retorno de qualquer escala e piso de qualquer redução, até Pedro mudar: **Backend 2 réplicas; Workers 1; Neon primário 0,25–1 CU; réplica de leitura 0,25–1 CU.**

## Fontes de dados e comandos de leitura

Credenciais: o Kairós lê os `.env` da Conta Passos que têm as credenciais de Neon, Railway e Vercel e usa as CLIs `neonctl` (alias `neon`), `railway` e `vercel` para leitura. **Nunca** copia valores de `.env` para mensagens, memória, logs ou vault. Todos os comandos passam pela allowlist ([[Kairós#Allowlist de comandos]]).

Antes de usar nomes de serviço, ambiente e região, confirmar os identificadores reais com `railway status --json` (os nomes abaixo são os do inventário).

**Railway** (detalhes em [[Kairós - Plataforma Railway]])

```bash
railway status --json ; railway deployment list --json
railway metrics --service Backend --environment production --since 1h --cpu --memory --http --json
railway metrics --service Workers --environment production --since 1h --cpu --memory --json
railway logs --service Backend --http --status 500..599 --since 15m --json
railway o11y query 'logs{service=Backend level=error}' --since 1h
railway config plan --json
```

GraphQL de leitura (`https://backboard.railway.com/graphql/v2`): `serviceInstance(serviceId, environmentId) { numReplicas region }` e `serviceInstanceLimits(serviceId, environmentId)`.

**Neon** (detalhes em [[Kairós - Plataforma Neon e Postgres]])

```bash
neon operations list -o json
neon inspect db outliers|calls|seq-scans|unused-indexes|lfc-hit-rate|working-set
```

API (`https://console.neon.tech/api/v2`), só `GET`:

- `GET /projects/{project_id}/endpoints/{endpoint_id}`: limites de autoscaling, suspensão e estado de cada compute;
- `GET /consumption_history/v2/projects`: consumo, atualizado a cada ~15 min, ~50 req/min, **não acorda** a compute.

SQL: o kit de [[Kairós - Plataforma Neon e Postgres]], **só depois de existir o papel read-only** (pendente). SQL acorda a compute suspensa: não rodar sem motivo.

**Vercel** (detalhes em [[Kairós - Plataforma Vercel]])

```bash
vercel health --json
vercel list [project] ; vercel inspect <id|url> --logs ; vercel activity --type deployment --since 7d
vercel logs requests --environment production --query 'httpStatus:500' --json
vercel metrics <metric> --since 7d --granularity 1d --project X --environment production
vercel rollback status [project] ; vercel promote status [project]
vercel alerts ; vercel billing overview|usage|budgets ; vercel firewall overview
```

**Fora do alcance hoje:** Upstash Redis (sem credencial nem CLI para o Kairós), profundidade e idade das filas BullMQ (a app não expõe), Redis da Railway por dentro (`CONFIG GET`). WhatsApp Worker e WAHA ficam fora por decisão de Pedro (desligados).

## Gatilhos de recomendação

Valores **de partida**, tirados da pesquisa (seções 2, 4 e 7). **Todos "a definir por Pedro"** (decisão nº 11 e SLOs nº 12). Mudança de valor é registrada nesta nota, com data.

| # | Gatilho | Valor de partida | O que o Kairós faz |
|---|---|---|---|
| G1 | Utilização sustentada no pico do recurso mais restrito (CPU/memória) | > ~70% por vários dias | Recomenda escala (normal) |
| G2 | Queima de SLO de p95/p99 com utilização alta | utilização > ~60% | Recomenda escala; SEV2 se queima rápida |
| G3 | Neon primário colado no máximo | CU alocado ≥ 75% do max CU pela janela de observação | Alerta; recomenda subir o max (fora do pico, se possível) |
| G4 | Conexões no primário | > 80% de `max_connections` | Alerta SEV2; **bloqueia** recomendação de réplica nova |
| G5 | Esgotamento de conexões | `FATAL: remaining connection slots are reserved` ou `query_wait_timeout` nos logs | SEV2 (SEV1 se inscrição ou pagamento falhando) |
| G6 | Cache do banco | `file_cache_hit_ratio` < 99% | Recomenda min CU maior (normal) |
| G7 | Burn rate (depende de SLO definido) | 14,4× (1 h/5 min) e 6× (6 h/30 min) → na hora; 1× (3 d/6 h) → resumo | Alerta conforme severidade |
| G8 | Abertura de inscrição conhecida (Lei de Little) | L > 70% da concorrência da app ou do teto de conexões | Recomenda pré-escala em T−24 h |
| G9 | Candidato a redução | pico < ~50% (Backend nunca < 2) | Entra na revisão mensal |
| G10 | Anomalia de gasto diário por provedor | > max(2× mediana de 14 dias, mediana + 3 MAD) | Alerta de custo (normal) |
| G11 | Projeção do mês | > orçamento + 20% | Alerta de custo (normal) |
| G12 | Folga até o hard limit da Railway | gasto ≥ 75% do hard limit | Alerta; bloqueia escala que aproxime do limite |
| G13 | Dados velhos ou fonte degradada | dados com mais de 10 min | Não recomenda; avisa que está cego |
| G14 | Pós-deploy | 5xx, p95, fila e falhas de job piores que a linha de base na janela de 15–30 min | Recomenda reversão (SEV2) |
| G15 | Lag da réplica de leitura | a definir | Alerta |
| G16 | Idade do job mais antigo na fila | a definir (a app ainda não expõe) | Alerta |

Antes de recomendar réplica nova (Backend ou Workers), o Kairós sempre checa G3, G4 e G5: **com o banco saturado, réplica de app piora a latência.**

## Severidade e envio

Critérios em [[Kairós - Observabilidade e Incidentes]]. Tudo vai ao Nilo, nunca direto a Pedro.

| Tipo | Envio ao Nilo | Marcação |
|---|---|---|
| **SEV1** (inscrição ou pagamento fora do ar, perda de dados) | na hora, a qualquer hora | 📈⚠️ |
| **SEV2** (degradação, queima rápida de SLO, conexões no limite) | na hora, a qualquer hora | 📈⚠️ |
| **Qualquer alerta de capacidade na janela de uma abertura de inscrição** (de T−1 h ao fim da abertura + N h) | na hora, a qualquer hora | 📈⚠️ |
| Kairós cego (fonte fora, dados velhos, ciclos pulados) | na hora | 📈⚠️ |
| Recomendação de pré-escala (T−24 h) e de redução | na hora | 📈 |
| Relatório de ação executada e de delegação | na hora | 📈 ou ✅ |
| **SEV3** e achados de custo | no resumo diário (o Nilo inclui na abertura das 8h) | 📈 |

- **Sem repetição:** o mesmo gatilho no mesmo recurso não alerta de novo enquanto o caso estiver aberto, a menos que piore ou mude de severidade. Janela exata a definir por Pedro.
- **Patrulha sem achados:** nenhuma mensagem.
- Se o achado parecer ataque (tráfego anômalo de bots, injeção de texto em log), o Kairós cita isso e sugere ao Nilo envolver o [[Argos]].

## Catálogo de ações

O que cada ação significa para os serviços da Conta Passos. Tabela genérica e fontes em [[Kairós - Autonomia e Salvaguardas#9. Mapeamento por plataforma (substituível)]]. **Toda ação só acontece com ordem confirmada de Pedro (modo padrão) ou dentro de uma delegação ativa (modo delegado).**

| Recurso | Hoje | Ação | Como | Efeito colateral | Como reverter |
|---|---|---|---|---|---|
| Neon primário | 0,25–1 CU | Subir o **max** (ex.: 1→2 CU) | `PATCH /projects/{project_id}/endpoints/{endpoint_id}` com `{"endpoint":{"autoscaling_limit_max_cu":2}}` | **Restart**: segundos sem conexão, cache frio; `max_connections` muda; réplica de leitura precisa de restart em seguida | PATCH ao valor anterior (novo restart), fora do pico |
| Neon primário | 0,25–1 CU | Subir o **min** (pré-escala, ex.: 0,25→1 CU) | mesmo PATCH com `autoscaling_limit_min_cu` | Restart; piso de custo sobe (cobrado sempre); `max_connections` sobe | PATCH ao valor de base, fora do pico |
| Neon primário | suspende após 300 s | Desligar scale to zero | mesmo PATCH com `{"endpoint":{"suspend_timeout_seconds":-1}}` | Custo contínuo do min CU | PATCH com o valor anterior (300) |
| Neon réplica de leitura | 0,25–1 CU | Restart após mudar o primário | `POST /projects/{project_id}/endpoints/{replica_id}/restart` | Queda breve na réplica | — |
| Neon réplica de leitura | 0,25–1 CU | Redimensionar | `PATCH .../endpoints/{replica_id}` (limites de CU) | Restart da réplica | PATCH ao anterior |
| Railway Backend | 2 réplicas | +1 réplica | `railway scale --service Backend --environment production <região>=N --json` ou `serviceInstanceUpdate(..., input:{numReplicas:N})` | Staged change sem redeploy; **soma o pool de conexões da réplica ao primário** | Mesmo comando com N anterior, um passo por vez; **nunca < 2** |
| Railway Workers | 1 réplica | +1 réplica | mesmo comando, serviço Workers | Mais conexões ao primário e ao Upstash; jobs precisam ser idempotentes | Mesmo comando com N anterior |
| Railway (qualquer) | — | Limites de vCPU/RAM por réplica | **Sem API documentada**: dashboard | — | Só recomendação; Pedro executa |
| Railway WhatsApp Worker e WAHA | desligados | Nenhuma | — | — | Desligados por decisão de Pedro, fora do monitoramento até ele reintegrar |
| Railway Redis (rate limit) | — | Nenhuma | — | — | Fora do catálogo |
| Neon branch "homologacao" | 0,5–2 CU, sempre ligado | Nenhuma | — | — | Só recomendação de custo a Pedro |
| Vercel | — | Nenhuma, nunca | — | — | Rollback, promote e Attack Mode só como recomendação |

**Regras do Neon para estas ações:** max − min ≤ 8 CU; autoscaling ≤ 16 CU; o PATCH não é idempotente (só repetir 503/423); verificar com `GET` do endpoint, `neon operations list -o json` e `SHOW max_connections;`. Mudanças de limite são para **antes** do evento; no meio do pico, só com eco explícito do restart (decisão nº 9).

**Custo (preços de 14/12/2026; plano a confirmar):** Neon Δmax × $0,106/CU-h (Launch) ou $0,222 (Scale), cobrado só se usado; Δmin × preço × horas, sempre cobrado; Railway por réplica = vCPU usada × $0,0278/h + GB usado × $0,0139/h. Em R$, com o câmbio definido por Pedro (decisão nº 5).

## Formatos das mensagens

Envelope do protocolo de [[Funcionários OpenBot]], com `CASO: #K-xxxxxx` e `TIPO: capacidade` (ou `relatório`). O ID é `#K-` + os 6 últimos caracteres do ID do registro de alerta, recomendação ou delegação, no log de auditoria, que originou o caso. O texto que o Nilo repassa a Pedro segue os modelos abaixo: **primeiro os fatos, depois as opções**. Os números são ilustrativos.

**Alerta** (sem ação proposta, ou enquanto o Kairós investiga)
```
📈⚠️ #K-2c8f41 · SEV2 · Banco no limite · inscrições
Fatos (19:05, janela 10 min): Neon primário colado no máx. (1 CU) há 8 min;
conexões 390 de 450 (87%); p95 da API 1,6 s (normal 300 ms).
CPU do Backend 35%: não é falta de réplica.
Kairós investigando; recomendação em até 10 min.
```

**Recomendação** (modo padrão)
```
📈⚠️ #K-4e7a10 · SEV2 · Banco saturado na abertura · Evento X
Fatos (19:05, janela 10 min): Neon primário no máx. de 1 CU há 8 min; conexões 87%;
p95 1,6 s (SLO 500 ms); 2% de erros.
Hipóteses: 1) banco saturado (a favor: CU no teto, conexões altas). 2) falta de réplicas
do Backend (contra: CPU do Backend 35%).
1) Neon máx. 1→2 CU, réplica de leitura reiniciada em seguida. Reinicia o banco:
   segundos sem conexão. Até +US$0,106/h ≈ +R$ __/h (Launch). ← recomendada
2) Não fazer nada. Risco: erros de conexão se o pico continuar.
Reverter: máx. 2→1 CU fora do pico, por ordem sua (novo restart).
Válida até 19:35.
Responda "#K-4e7a10 1" ou "não".
```

**Recomendação de pré-escala** (T−24 h)
```
📈 #K-71d0b3 · Pré-escala · Evento X abre amanhã 10:00
Esperado: ~__ inscrições na 1ª hora (histórico: __). Lei de Little: L ≈ __ conexões
(__% do teto a 1 CU).
1) Neon mín. 0,25→1 CU e máx. 1→2 CU, aplicado amanhã às 08:30 (restart fora do tráfego).
   Piso +US$0,08/h ≈ +R$ __/h enquanto durar. ← recomendada
2) Só máx. 1→2 CU (sem piso maior; banco começa frio).
3) Não fazer nada.
Redução proposta: amanhã 14:00 (volta à base).
Válida até amanhã 08:00.
Responda "#K-71d0b3 1", "#K-71d0b3 2" ou "não".
```

**Eco de uma ordem** (obrigatório quando falta campo, há mais de uma recomendação aberta, o valor difere da opção, expirou ou a resposta foi só "sim")
```
📈 #K-4e7a10 · Confirmação
Pedro: "aumenta o banco"
Vou executar: Neon primário (produção) autoscaling máx. 1→2 CU; mín. continua 0,25.
Em seguida: restart da réplica de leitura.
Efeitos: segundos sem conexão no primário e na réplica; cache frio.
Custo máx.: +US$0,106/h ≈ +R$ __/h.
Responda "CONFIRMO #K-4e7a10" para executar.
```

**Registro de delegação** (eco para ativar; campos vindos do padrão marcados)
```
📈 #K-9b31c2 · Delegação proposta — confirme para ativar
Pedro: "não vou estar disponível, cuida disso, mantém a CPU entre 40 e 70"
Escopo: Railway Backend e Workers (produção); Neon primário (produção). Vercel fora. (padrão D7)
Faixa: CPU por réplica Railway 40–70%; Neon alocado ≤ 75% do máx. (padrão D1)
Tetos: Backend ≤ __ réplicas; Workers ≤ __; Neon máx. ≤ __ CU;
gasto extra ≤ US$__/h e ≤ US$__/dia (padrão D2)
Passo: Railway +1/−1 réplica; Neon +__ CU no máx. (padrão D4)
Redução: permitida fora da janela do evento; piso = linha de base (Backend 2). (padrão D5)
Validade: até 23:59 de hoje. (padrão D3)
Responda "CONFIRMO #K-9b31c2" para ativar ou ajuste os valores.
```

**Relatório de ação** (modo padrão)
```
✅ #K-4e7a10 Neon máx. 1→2 CU aplicado às 19:12.
Verificado: operação concluída; max_connections 901; réplica reiniciada.
Efeito: p95 1,6 s → 420 ms em 8 min.
Custo: até +US$0,106/h enquanto usado. Redução proposta: hoje 23:00.
Auditoria: <ID do registro>.
```

**Relatório de ação** (modo delegado, depois de cada ação)
```
📈 #K-9b31c2 · ação 3 · Backend 2→3 réplicas
CPU 78% → alvo 40–70%
Custo extra agora ≈ US$0,10/h; hoje US$0,60 de US$__
Folga: __ réplicas até o teto
Delegação até 23:59
```

**Fim da delegação** (por revogação ou vencimento)
```
📈 #K-9b31c2 · Delegação encerrada (revogada por Pedro às 21:40)
Ações: 19:10 Backend 2→3; 19:25 Neon máx. 1→2 CU; 20:50 Backend 3→2.
Utilização máxima: CPU 82% (19:08); Neon 1,7 CU (19:40).
Fora da faixa: 9 min. Tetos atingidos: nenhum.
Custo extra estimado: US$__ ≈ R$__.
Estado final × base: Backend 2 (base 2); Neon máx. 2 CU (base 1).
Recomendação de redução do Neon segue em mensagem própria.
```

**Kairós cego**
```
📈⚠️ #K-0a5e77 · Kairós sem dados · Neon
Desde 03:10 a API do Neon não responde (3 tentativas, 503). Sem métrica do banco há 25 min.
Status do Neon: <resultado>. Nada foi alterado. Próxima checagem: 03:40.
```

**Resumo diário** (o Nilo inclui no bloco "📈 Capacidade" da abertura das 8h; só se houver algo)
```
📈 Capacidade · 15/12
• Pico de ontem: Neon 0,9 CU (19h), conexões 61%; Backend CPU 40%.
• Custo de ontem: US$__ (mediana 14 d: US$__). Sem anomalia.
• Próxima abertura: Evento X amanhã 10:00 → pré-escala sai hoje às 10:00.
• Casos #K- abertos: 1 (redução do Neon, aguardando há 9 h, +US$0,08/h).
```

Nas mensagens: nada de credencial, string de conexão, ID de projeto ou endpoint, nem dado pessoal de atleta.

## Pontos cegos conhecidos

| # | Ponto cego | Consequência | Como o Kairós compensa |
|---|---|---|---|
| 1 | Sem sinal de CPU/CU do Neon em tempo quase real por API (Monitoring é console; export OTel só no Scale; consumo atrasa ~15 min) | Laço do Neon no modo delegado sem sinal direto | Sinais indiretos: conexões, espera no pool, latência, hit rate (D9); ou restringir o Neon à folga inicial do max |
| 2 | Scale to zero no primário e na réplica | Compute suspensa não exporta métricas; SQL acorda o banco | Usar API de consumo e de endpoint, que não acordam |
| 3 | Railway não expõe utilização por réplica na API pública; granularidade de `railway metrics` não documentada | Janela de observação do laço incerta | Usar o agregado por serviço; reverificar antes de ligar delegação |
| 4 | Filas BullMQ (Upstash) invisíveis: a app não expõe `getJobCounts` nem a idade do job mais antigo | Sem gatilho de fila (G16) | Inferir por logs de erro dos Workers; pedir a métrica a Pedro (código) |
| 5 | Upstash Redis fora do alcance | Saturação do Redis geral invisível | Só sintomas na app |
| 6 | Tamanho do pool de conexões por réplica não levantado | Invariante de conexões não calculável | Usar `pg_stat_activity` quando houver papel read-only; até lá, contar com cautela |
| 7 | Papel Postgres read-only não existe | Kit SQL indisponível | Só API e CLI |
| 8 | SLOs não definidos | Burn rate (G7) não calculável | Usar p95 e taxa de 5xx contra a linha de base |
| 9 | Kairós roda no PC de Pedro, sem sonda externa nem heartbeat | Queda do PC = produção sem vigia, sem ninguém saber | Pendência (decisão nº 19) |
| 10 | **O Nilo não envia WhatsApp por iniciativa própria** (memória salva do Nilo) | Alertas do Kairós param no Nilo até Pedro escrever | Pendência bloqueante (ver [[Kairós#Pendências]]) |
| 11 | Calendário de aberturas sem fonte definida | Pré-escala T−24 h não dispara sozinha | Pendência (decisão nº 14) |
| 12 | Planos das três plataformas não levantados | Preços, retenção e recursos incertos | Toda estimativa diz qual plano supôs |
| 13 | Retenção curta de logs na Vercel (1 h Hobby, 1 dia Pro) | Investigação tardia sem dado | Registrar o essencial na memória do OpenBot no momento |

## Decisões pendentes

Os números que Pedro precisa definir. Enquanto um valor estiver "a definir", o Kairós usa a sugestão da pesquisa **só para recomendar**, dizendo que é sugestão; **para executar**, o wrapper exige valor definido. Sugestões em [[Kairós - Autonomia e Salvaguardas]] e nas notas de plataforma.

**Decisões já tomadas**

| Data | Decisão |
|---|---|
| 15/12/2026 | Dois modos de operação (padrão com aprovação; delegado temporário). Vercel só observação. |
| 15/12/2026 | Backend mantém **2 réplicas** no mínimo. O Kairós não recomenda menos; a alavanca para o desequilíbrio é o Neon. |
| 15/12/2026 | WhatsApp da Conta Passos desligado: WAHA offline e WhatsApp Worker fora do escopo e do monitoramento, sem gatilhos nem alertas, até Pedro reintegrar. |
| 15/12/2026 | Teste de carga só local; produção nunca sem ordem explícita para aquela execução ([[Kairós - Laboratório de Carga Local]]). |

**Gerais**

| # | Decisão | O que definir | Sugestão da pesquisa | Valor de Pedro |
|---|---|---|---|---|
| 1 | Teto do Neon | Máximo de `autoscaling_limit_max_cu` e faixa de `min_cu` que o Kairós pode executar, mesmo com ordem | ≤ 16 e max − min ≤ 8; teto de Pedro abaixo disso | a definir |
| 2 | Teto da Railway | Máximo de réplicas por serviço (Backend, Workers) e linha de base | Dentro do plano (Hobby 6, Pro 42) e do invariante de conexões | a definir (base: Backend 2, Workers 1) |
| 3 | Pools de conexão | `max` do pool por réplica do Backend e dos Workers | Soma, com sobreposição, abaixo de ~0,9 × `max_connections` | a definir |
| 4 | Ordem acima do teto | Se é possível e como | Só por mudança explícita de configuração | a definir |
| 5 | Orçamento | Gasto extra máximo por evento, dia e mês; câmbio para R$ | US$ e R$ em toda recomendação | a definir |
| 6 | Limites de plataforma | Hard e soft limits da Railway; orçamento da Vercel (com ou sem pausa); notificações do Neon | Hard limit 2–3× o pico; Vercel sem pausa | a definir |
| 7 | Formato da aprovação | Aceitar "sim" com uma única recomendação aberta, ou só `#K- + opção`; palavra de confirmação | `#K- + opção`; eco obrigatório em texto livre; `CONFIRMO #K-...` | a definir |
| 8 | Validade | Expiração das recomendações (normal e em evento); idade máxima dos dados | 30 min em evento; dados com no máximo 10 min | a definir |
| 9 | Restart do Neon durante pico | Se uma ordem de subir limites no pico é aceitável | Preferir pré-escala; no pico, só com eco explícito do restart | a definir |
| 10 | Redução | Gatilho (< X% por Y min, fila drenada), prazo T+N h, aprovar ida e volta juntas, frequência de lembretes | Volta à base, um passo por vez, cooldown de 5 min | a definir |
| 11 | Gatilhos | Limiares de G1–G16 | Valores de partida da tabela de gatilhos | a definir |
| 12 | SLOs | SLIs, metas, janelas e política de error budget | 1–3 SLOs, 99,5–99,9%, janela de 28–30 dias | a definir |
| 13 | Severidade e horário | O que acorda Pedro à noite; silêncio; escalonamento sem resposta | Só SEV1 e burn 14,4×/6× à noite (hoje vale a regra 7: nada é segurado) | a definir |
| 14 | Eventos | Fonte do calendário de aberturas, antecedência (T−24 h / T−1 h), público esperado, waiting room e taxa de liberação | ~70% da vazão de checkout medida | a definir |
| 15 | Configuração do Neon | Scale to zero no primário; history window; plano | Desligar; 604800 s (7 dias); avaliar o Scale | a definir |
| 16 | Regiões | Alinhar Vercel, Railway e Neon | Functions e API perto do banco (já estão) | a definir |
| 17 | Credenciais | Chaves dedicadas de menor escopo e papel Postgres read-only; rotação | Sim; rotação periódica e após incidente | a definir |
| 18 | Auditoria | Onde fica o log append-only fora do alcance do agente; revisão | Fora do PC e da memória do agente; mensal | a definir |
| 19 | Monitoramento do monitor | Sonda externa e heartbeat do Kairós | Uptime externo + alerta de ausência de heartbeat | a definir |
| 20 | Freeze e mudanças | Freeze em aberturas; classes de mudança; janela pós-deploy | Freeze no evento; 15–30 min de observação | a definir |
| 21 | Railway Config-as-Code | Migrar para `.railway/railway.ts` antes de **01/01/2027**, se algum serviço usa `railway.json`/`railway.toml` | Urgente | a verificar |
| 22 | Custo do próprio Kairós | Orçamento mensal de LLM/API e circuit breaker | Definir valor | a definir |
| 23 | Escada de adoção | Duração de cada degrau e critério de precisão | 2–4 semanas só observando; modo sombra antes da delegação real | a definir |

**Padrões do modo delegado** (usados quando a delegação não informar o valor)

| # | Padrão | O que definir | Sugestão da pesquisa | Valor de Pedro |
|---|---|---|---|---|
| D1 | Faixa padrão | CPU por réplica Railway; folga do Neon (alocado ÷ max CU) | 40–70% na Railway; Neon alocado ≤ 75% do max | a definir |
| D2 | Tetos | Max CU do Neon; réplicas máximas (Backend, Workers); gasto extra por hora e por dia | Abaixo dos tetos globais (1, 2 e 5); ≤ 16 CU e max − min ≤ 8 | a definir |
| D3 | Validade padrão | Duração quando Pedro não diz; validade máxima | 8 h, ou fim do evento + N h; sem renovação implícita | a definir |
| D4 | Passo | Tamanho de cada ação | Railway +1 (ou +2) para subir, −1 para descer; Neon +2 CU no max | a definir |
| D5 | Redução | Permitida ou não; bloqueio ao redor de eventos; piso | Fora da janela do evento, nunca abaixo da linha de base (Backend 2) | a definir |
| D6 | Janelas e cooldowns | Amostras para subir e descer; cooldown por plataforma; ações por hora; restarts do Neon por delegação | Subir: 4 de 5 amostras em 5 min; descer: 20–30 min; cooldown Railway 3–5 min, Neon ≥ 30 min | a definir |
| D7 | Escopo padrão | Serviços que entram por padrão | Só serviços de produção listados (Backend, Workers, Neon primário); Vercel nunca | a definir |
| D8 | Revogação | Palavras que revogam; se a revogação devolve a escala à base ou só reporta | Qualquer "para"/"chega" revoga na hora; só reporta; redução volta ao modo padrão | a definir |
| D9 | Sinal do Neon | Métrica que governa o laço do Neon sem CPU em tempo real | Espera no pool, conexões e latência; ou só a folga inicial do max | a definir |
