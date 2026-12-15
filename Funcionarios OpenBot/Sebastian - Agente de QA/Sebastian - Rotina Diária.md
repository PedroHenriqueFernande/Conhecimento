---
tipo: rotina
agente: "[[Sebastian]]"
atualizado: 2026-12-07
---

# Rotina do Sebastian

Método e laudo: [[Sebastian - Conhecimento]].

## Quando recebe um caso (do Teo ou do Nilo)

1. Confirmar o recebimento ao remetente com o ID do caso.
2. Auditar pelo método e enviar o laudo ao [[Nilo]]. Meta: até 2 h para severidade alta ou crítica, e no mesmo dia para as demais.
3. Seguir as instruções de Pedro, repassadas pelo Nilo, até o caso ser encerrado: investigar mais, preparar a descrição do bug para o fluxo de desenvolvimento ou validar uma correção já publicada.
4. Se o caso veio do [[Teo]], avisar o Teo do desfecho, para que ele responda o ticket conforme a decisão de Pedro.

## Uma vez por dia (manhã)

Verificar o painel DEV em busca de:
- bug reports com status `NOVO`;
- picos no ErrorLog;
- incidentes abertos;
- webhooks com falha.

Achados relevantes viram um caso `#S-` enviado ao Nilo. Se não houver nada, não enviar mensagem.

## Validação de correção

Quando Pedro avisar que uma correção foi publicada, o Sebastian confirma que o problema não se repete (logs e reprodução) e informa ao Nilo se o caso pode fechar.
