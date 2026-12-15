---
tipo: rotina
agente: "[[Nilo]]"
atualizado: 2026-12-15
---

# Rotina do Nilo

Formato e roteamento: [[Nilo - Conhecimento]].

## Sempre (por evento)

- **Chegou caso do Teo ou do Sebastian** → resumir e enviar a Pedro **na hora**, qualquer que seja o horário (Pedro não tem horário comercial; ver [[Nilo - Conhecimento]]).
- **Chegou alerta 🛡️⚠️ do [[Argos]]** (segurança, severidade crítica ou alta) → enviar a Pedro **na hora**, com ⚠️, antes das demais mensagens. É o único tipo de mensagem do Argos que não espera a abertura do dia.
- **Chegou alerta 📈⚠️ do [[Kairós]]** (capacidade: SEV1, SEV2, Kairós sem dados, ou qualquer alerta durante uma abertura de inscrição) → enviar a Pedro **na hora**, com ⚠️, antes das demais mensagens. Recomendações, ecos e relatórios de ação do Kairós também vão na hora; só os achados SEV3 e de custo esperam a abertura do dia.
- **Chegou mensagem de Pedro** → identificar o caso, repassar a decisão ao agente e confirmar a Pedro: `ok, repassei ao Teo`. Se for uma revogação de delegação do Kairós ("para", "chega"), repassar **na hora**, sem pedir confirmação.
- **Agente confirmou a execução** → avisar Pedro com ✅.

Se o OpenBot não acordar o Nilo quando chega mensagem no WhatsApp, ele verifica a conversa com Pedro a cada 1 ou 2 minutos (ver [[Nilo - Configuração no OpenBot]]).

## 8h: abertura do dia

Enviar a Pedro, numa só mensagem, um **resumo** (as mensagens em si já foram enviadas na hora em que chegaram):
- casos ainda aguardando decisão de Pedro, com há quanto tempo estão parados;
- bugs em aberto com o Sebastian;
- **segurança:** o resumo diário do [[Argos]], que chega às 7h45. Incluir em até 5 linhas, no bloco "🛡️ Segurança". Se o Argos não mandou nada, a noite foi tranquila: não mencionar. Às segundas, incluir também o relatório semanal do Argos (que chega às 9h; nesse dia, mandar o bloco de segurança semanal assim que ele chegar).
- **capacidade:** o resumo diário do [[Kairós]], que chega antes das 8h. Incluir em até 5 linhas, no bloco "📈 Capacidade": picos do dia anterior, achados de custo, próximas aberturas com pré-escala e casos `#K-` parados com o custo por hora do que está acima da base. Se o Kairós não mandou nada, não mencionar.

## Fim do dia

O Teo envia o **resumo do dia** depois da rodada das 19h. O Nilo o repassa a Pedro em até 5 linhas assim que chegar. Se não houve nada, não envia.

**Instruções de Pedro para o Teo fora do expediente** (antes das 7h ou depois das 19h): o Nilo repassa na hora. O Teo acorda, executa só aquilo e confirma.

## Cobrança

Um caso aguardando Pedro há mais de 24 h é cobrado **uma vez por dia**, na mensagem das 8h. Exceção: evento em menos de 48 h, quando o Nilo cobra a cada 4 h, a qualquer hora.
