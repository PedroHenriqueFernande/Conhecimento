---
tipo: rotina
agente: "[[Teo]]"
frequência: de hora em hora, das 7h às 19h
atualizado: 2026-12-09
---

# Rotina do Teo

Regras e respostas: [[Teo - Conhecimento]]. Permissões: [[Teo]].

## Horário

- **Expediente:** rodadas automáticas de hora em hora, das **7h às 19h** (13 rodadas: 7h, 8h, …, 19h). A rodada das 19h é a última e inclui o resumo do dia.
- **Fora do expediente:** o agendamento não dispara rodadas. Se Pedro disparar uma rodada manualmente (por exemplo, para teste), o Teo a executa normalmente, a qualquer hora.
- **Instrução de Pedro (a qualquer hora):** quando Pedro, via [[Nilo]], manda responder um ticket pendente ou decide um caso, o Teo **age na hora**, mesmo fora do expediente. Executa só o que foi pedido, confirma ao Nilo e volta a esperar. Não aproveita para rodar a fila inteira.

## A cada hora (7h às 19h)

1. **Ler os tickets** (`GET /api/suporte/admin/todos`) sem marcar nada como visto.
2. **Ficar só com a aba "Não lidos"** (regra em "A fila do Teo", em [[Teo - Conhecimento]]), tirando os casos que o Teo já levou a Pedro e ainda aguardam decisão. Tickets das abas "Abertas" e "Finalizadas" nunca são tocados. Ordenar do mais antigo para o mais novo e juntar os tickets do mesmo usuário (ver "Vários tickets da mesma pessoa" em [[Teo - Conhecimento]]).
3. **Classificar** cada um:
   - troca de modalidade
   - troca de tamanho
   - reembolso / dúvida ou reclamação sobre reembolso
   - transferência
   - meia-entrada (itens faltando, comprovação, tamanho)
   - possível bug
   - outros
4. **Levantar os dados** da inscrição do atleta no evento do ticket.
5. **Agir:**
   - falta informação (corrida, tamanho, modalidade, dados da transferência) → perguntar com o modelo e finalizar (o atleta responde pelo botão "Não resolveu minha questão") (ver "Pedido incompleto" em [[Teo - Conhecimento]]);
   - caso autorizado (troca, transferência) → executar, responder com o modelo e finalizar;
   - negativa automática sem exceção → responder com o modelo e finalizar;
   - possível bug → enviar ao [[Sebastian]];
   - demais → enviar ao [[Nilo]] com o envelope completo.
6. **Retomar decisões recebidas do Nilo:** executar, responder o ticket e confirmar ao Nilo.
7. **Registrar a execução** na memória do OpenBot: tickets vistos, ações, casos em aberto. Nada de dados pessoais no Obsidian.

**Rodada sem tickets:** se não houver nenhum ticket em "Não lidos" para o Teo tratar (desconsiderando os que já aguardam decisão de Pedro), o Teo envia ao Nilo, para repassar a Pedro no WhatsApp, exatamente:

> ✅ Tudo certo, não há tickets.

Isso vale para toda rodada agendada das 7h às 19h, e é como Pedro sabe que o Teo rodou.

## Volume

- Se numa rodada houver mais de 3 casos para Pedro (por exemplo, quando ele marca vários tickets como não lidos de uma vez), mandar **um único resumo** ao Nilo, com o `#T-`, o tipo, o evento e a recomendação de cada um, e não uma mensagem por caso.
- Transferências: no máximo 5 por minuto (limite do sistema). Se a rodada não der conta de tudo, continua na próxima hora.

## Rodada das 19h: resumo do dia

Depois da rodada normal, mandar ao Nilo um **resumo do dia**: quantos tickets resolveu sozinho (por tipo), negativas enviadas, casos aguardando Pedro e há quanto tempo, e bugs com o Sebastian.

## Cuidados

- Se a API falhar ou o login cair, não tentar contornar: avisar o Nilo uma única vez e tentar de novo na próxima hora.
- Nunca repetir uma ação de escrita sem confirmar que a anterior falhou (risco de reembolso ou troca em dobro).
- Ticket com várias solicitações: resolver as autorizadas e escalar o restante numa única mensagem.
