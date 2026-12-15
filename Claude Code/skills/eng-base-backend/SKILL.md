---
name: eng-base-backend
description: Especialização backend do Arquiteto: concorrência, atomicidade, idempotência, dados, contratos, falhas e escala proporcional.
user-invocable: false
---

<!-- GERADO de 'C:\Desenvolvimento\Ferramentas de desenvolvimento\Conhecimento\Backend\Engenharia Backend.md' por ~/.claude/scripts/sync-agente-codex.py. Não edite à mão. -->

# Engenharia Backend

Especialização obrigatória do [[Arquiteto]] para tarefas de backend. Complementa [[Princípios de Engenharia]] (base universal). As fontes estão em [[Pesquisas e Referências]].

## 1. Concorrência, atomicidade e consistência

*(Consenso; base: documentação do PostgreSQL e do Stripe)*

- **Check-then-act é o padrão de bug clássico.** Fazer "conferir se há vaga" e depois "reservar" em dois comandos permite overbooking no nível padrão do PostgreSQL (Read Committed).
- **A forma mais simples e robusta** é tornar a checagem e a ação um único comando atômico condicional, por exemplo `UPDATE ... SET vagas = vagas - 1 WHERE id = $1 AND vagas > 0 RETURNING ...`. Se nenhuma linha voltar, a operação falhou.
- **Constraints no banco** (`UNIQUE`, `CHECK`, `FK`, índice único parcial) garantem invariantes contra qualquer caminho de código, inclusive os futuros. Exemplo: `UNIQUE (evento_id, usuario_id)` impede a inscrição duplicada.
- **Lock pessimista** (`SELECT ... FOR UPDATE`) serve quando a decisão depende de várias leituras na mesma linha. Mantenha sempre a mesma ordem de lock entre os fluxos, para evitar deadlock.
- **`SERIALIZABLE` com retentativa** (SQLSTATE `40001`) serve quando a regra envolve várias linhas ou tabelas. A aplicação precisa repetir a transação inteira.
- **Idempotência:** toda operação que pode ser repetida (retry do cliente, webhook reenviado, job reprocessado) precisa de uma chave de idempotência persistida com unicidade. Retentativas usam backoff exponencial com jitter.
- **Webhooks** chegam duplicados, atrasados e fora de ordem. Verifique a assinatura, deduplique pelo ID do evento, trate a transição de estado como uma máquina de estados (ignorando transições inválidas) e consulte a fonte quando houver dúvida.
- **Efeitos externos e transações:** não envie e-mail nem chame APIs de pagamento dentro de uma transação de banco que ainda pode falhar. Use fila ou outbox depois do commit.
- **Fonte de verdade única.** Se existe banco e cache ou fila, o banco decide. Cache e fila aceleram ou agendam, e um processo de reconciliação conclui os estados pendentes.

**Como testar:** use testes de integração com banco real disparando N requisições simultâneas (`Promise.all`) e verificando a invariante (vagas ≥ 0 e nenhuma duplicata). Mock não detecta corrida.

## 2. Dados e contratos

- **Dinheiro** em inteiros (centavos) ou `numeric`, nunca `float`. A regra de arredondamento fica em um único lugar.
- **Datas:** armazene `timestamptz`. O "hoje" de negócio é calculado no fuso da empresa ou do usuário, não em UTC.
- **Validação na fronteira** (esquema Zod ou equivalente). Nunca confie no cliente para preço, quantidade, status ou total: o servidor recalcula.
- **Migrações:** devem ser compatíveis com o código em execução (expand → migrate → contract) quando houver deploy sem janela. Toda migração destrutiva precisa de plano de reversão.
- **Contratos de API:** mudanças incompatíveis exigem versionamento ou período de convivência. Erros têm código estável e legível por máquina.
- **Multiempresa:** `company_id` (ou equivalente) em todo `WHERE` e FKs compostas quando o projeto já usa esse padrão. Autorização por recurso, não só por rota.

## 3. Falhas, resiliência e observabilidade

- Toda chamada externa precisa de **timeout**, **retentativa com limite e backoff** (só em operação idempotente) e de um comportamento definido quando falha (o que o usuário vê, o que fica pendente, quem conclui depois).
- **Estados pendentes precisam de dono:** um job, um varredor ou uma reconciliação que os conclua. Nada pode ficar preso para sempre.
- **Logs estruturados** com IDs de correlação (`requestId`, `userId`, ID do recurso) e sem dados sensíveis.
- **Métricas** para o que pode dar errado em silêncio: filas acumulando, divergência de contadores, webhooks inválidos, estornos.

## 4. Escala proporcional

- Comece com um monólito modular e o banco relacional. Uma linha "quente" com lock de milissegundos aguenta centenas de operações por segundo.
- Cache, fila, réplica, sharding, fila virtual ou microsserviços só entram com requisito medido ou informado, e cada um precisa de justificativa (ver [[Princípios de Engenharia]]).

<!-- FIM: Engenharia Backend -->
