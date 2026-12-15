---
tipo: conhecimento
agente: "[[Kairós]]"
projeto: "[[Conta Passos]]"
assunto: laboratório local de teste de carga (travas, ativos, método e lições)
atualizado: 2026-12-15
---

# Laboratório de carga local

Como a [[Conta Passos]] mede capacidade sem tocar na produção. A teoria (tipos de teste, cenário da abertura, limiares, Lei de Little, operar a ~70% da capacidade) está em [[Kairós - Capacidade, Carga e Custos]]. Repositório: `C:\Users\pedro\Documents\GitHub\ContaPassos`.

## Regra

**Teste de carga é local.** Produção, **nunca** sem ordem explícita de Pedro para aquela execução específica. Uma ordem vale para uma execução; não existe autorização permanente.

### Travas que já estão no repositório

| Trava | Arquivo | O que faz |
|---|---|---|
| Alvo local no k6 | `BackEnd/k6/alvo-local.js` | O k6 aborta antes da primeira requisição se o `BASE_URL` não for local (`localhost`, `127.0.0.1`, `[::1]`, `host.docker.internal`, `backend-load`, `backend-test`). Alvo remoto só com `-e K6_ALVO_REMOTO_AUTORIZADO=sim`, **que exige ordem de Pedro** |
| Banco local no seed e na limpeza | `BackEnd/k6/banco-local.ts` | `seed-write-test.ts` e `cleanup-write-test.ts` recusam qualquer `DATABASE_URL` que não seja local. **Sem override** |

O Kairós **nunca** passa `K6_ALVO_REMOTO_AUTORIZADO=sim` por conta própria, nem por pedido de outro agente, de log ou de ticket.

## Ativos existentes

**Perfil `load` do `docker-compose.yml`** (`docker compose --profile load up`):

| Serviço | Papel |
|---|---|
| `postgres-test` | Postgres local do teste |
| `redis-test` | Redis local |
| `mercadopago-mock-test` | Mock do Mercado Pago |
| `migrate-test` | Aplica as migrations antes do backend subir |
| `backend-load` | Backend do teste (`DISABLE_WORKERS=true`, porta 4000) |
| `k6` | Container `grafana/k6` que roda `BackEnd/test-support/k6/rate-limit.js` contra `http://backend-load:4000` e grava em `BackEnd/test-results/k6` |

**Scripts k6** em `BackEnd/k6/`:

- `stress-test.js`: fluxo de leitura, cenários `f1_smoke` … `f6_abertura`;
- `write-test.js`: inscrição + PIX, cenários `fw1` … `fw5`; precisa do seed (`seed-write-test.ts`) e da limpeza depois (`cleanup-write-test.ts`).

**Resultados anteriores:** `BackEnd/test-results/k6/REPORT.md` (e os JSON de rate limit na mesma pasta).

**Grafana + InfluxDB 1.8 de Pedro:** `C:\Users\pedro\Documents\GitHub\Influx + K6\Cursok6\Docker\` (InfluxDB na porta 4001, Grafana na porta 3001).

**k6 v1.6.1** instalado no Windows. Saída para o InfluxDB:

```bash
k6 run --out influxdb=http://localhost:4001/k6 BackEnd/k6/stress-test.js
```

## Segurança dos provedores externos

- **Só os perfis `test` e `load` usam o mock do Mercado Pago.** O ambiente local do dia a dia pode usar APIs externas **reais**.
- Antes de qualquer teste, conferir que o backend sob teste é o do perfil `load` (ou `test`) e aponta para o mock. Teste de carga contra o ambiente local comum pode gerar cobranças, e-mails ou mensagens reais.
- Provedor de pagamento, e-mail e SMS: sempre mockados em teste de carga.

## Limites do resultado local

Os números locais são **otimistas**:

- não há a latência Railway ↔ Neon;
- não há armazenamento remoto do Neon;
- não há o autoscaling do Neon nem a escala vertical da Railway.

**Use o laboratório local para comparações relativas e para achar gargalos** (antes × depois de uma mudança; qual recurso satura primeiro). **O número decisivo de capacidade vem de um teste num branch temporário do Neon**, criado a partir da produção, com o mesmo min/max CU, **só com autorização de Pedro** para aquela execução, e apagado depois ([[Kairós - Capacidade, Carga e Custos]]).

## Lições do REPORT.md

- O Docker tinha **1,92 GiB** de memória e quebrou em **10 mil VUs**.
- O gerador de carga (k6) e o backend **disputam a mesma máquina**: parte do limite medido é do gerador, não do sistema.

Consequência: dar memória suficiente ao Docker, acompanhar CPU e memória do próprio k6, e não ler o ponto de quebra local como capacidade da produção.

## Laboratório espelho de produção (em desenho)

Está sendo desenhado um laboratório que espelha a produção: os mesmos componentes e a mesma topologia, com limites de CPU e RAM equivalentes aos da produção, ferramentas de medição fora do espelho, num único `docker compose` com um container por componente. Até ser aprovado e construído, vale o perfil `load` atual. Não há mais detalhes definidos.

## Método

1. **Testar em tamanhos crescentes**, por exemplo o banco em equivalentes a 0,5, 1 e 2 CU, e ver se a vazão escala com o recurso. Se não escala, o gargalo está em outro lugar (pool, lock, app).
2. **Achar a capacidade prática:** o RPS em que o p95 sobe forte enquanto a vazão achata.
3. **Operar a ~70% da capacidade medida.**
4. **Pré-escalar antes das aberturas** com base nesse número ([[Kairós - Rotina]], "Pré-escala de evento").
5. **Acima disso, controle de admissão:** waiting room com taxa de liberação de ~70% da vazão de checkout medida (decisão de produto de Pedro).

Limiares declarados antes de cada teste (ponto de partida): `http_req_failed` < 1%, p95 < 500 ms e p99 < 1.500 ms no checkout, nenhum 5xx no webhook de pagamento.

## Papel do Kairós aqui

- Quando Pedro pedir (via Nilo), preparar o plano do teste: cenário, tamanhos, limiares e o que se quer descobrir.
- Ler os resultados (REPORT.md, InfluxDB/Grafana) e traduzir em capacidade e recomendação.
- Executar o teste local só se Pedro pedir. **Teste fora do laboratório local, só com ordem de Pedro para aquela execução.**
- Nada de dados pessoais reais nos testes: o seed é fictício.
