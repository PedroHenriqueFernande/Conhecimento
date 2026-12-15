---
tipo: rotina
agente: "[[Argos]]"
atualizado: 2026-12-14
---

# Rotina do Argos

Regras, limites e formatos: [[Argos - Conhecimento]]. Teoria: [[Argos - Fundamentos de Cibersegurança]]. **Leitura:** em toda execução, as quatro notas do Argos inteiras, antes de consultar o banco; leituras extras em [[Argos#Mapa de leitura]].

| Rotina | Quando | Agendamento no OpenBot | Texto da rotina no OpenBot |
|---|---|---|---|
| Ronda | a cada 30 minutos, 24 h por dia, todos os dias | `*/30 * * * *` | `Tarefa: ronda de segurança de 30 minutos…` (texto completo abaixo) |
| Resumo diário | 7h45 (o Nilo inclui na abertura do dia das 8h) | `45 7 * * *` | `Tarefa: resumo diário de segurança…` (texto completo abaixo) |
| Revisão semanal | segunda-feira, 9h | `0 9 * * 1` | `Tarefa: revisão semanal de segurança…` (texto completo abaixo) |
| Auditoria | quando Pedro pedir, via Nilo | sob demanda (mensagem do Nilo) | — (o envelope do Nilo traz `TIPO: auditoria`) |
| Ban e acompanhamento | quando Pedro aprovar, via Nilo | sob demanda (mensagem do Nilo) | — (o envelope do Nilo traz `TIPO: ban`) |

Como a tarefa vem escrita no texto da rotina ou no `TIPO` do envelope, o Argos sabe na hora qual seção desta nota seguir depois de ler as quatro notas.

Fuso horário das rotinas: `America/Sao_Paulo`. **Só ativar as rotinas depois da migration e da credencial** (ver [[Argos#Pendências]]): sem acesso ao banco, toda ronda falha e dispara a regra R16.

**Texto da rotina "Ronda"**
```
Tarefa: ronda de segurança de 30 minutos na Conta Passos.
Leia as quatro notas do Argos (ou, se já estão lidas nesta sessão e a
conversa não foi compactada, confira só o campo "atualizado" de cada uma) e
siga a seção "Ronda" de Argos - Rotina.md.
Envie ao Nilo somente o que a nota manda enviar na hora (Crítica e Alta; no
modo calibração, só Crítica). Guarde o resto na sua memória do OpenBot.
Ronda sem achados termina em silêncio: não envie mensagem.
```

**Texto da rotina "Resumo diário"**
```
Tarefa: resumo diário de segurança da Conta Passos (últimas 24 horas).
Leia as quatro notas do Argos (ou confira o campo "atualizado", se já estão
lidas nesta sessão) e siga a seção "Resumo diário" de Argos - Rotina.md.
Use o formato "Resumo diário" de Argos - Conhecimento.md e envie ao Nilo.
Se não houver nada para relatar, não envie mensagem.
```

**Texto da rotina "Revisão semanal"**
```
Tarefa: revisão semanal de segurança da Conta Passos (últimos 7 dias).
Leia as quatro notas do Argos (ou confira o campo "atualizado", se já estão
lidas nesta sessão) e siga a seção "Revisão semanal" de Argos - Rotina.md.
Envie o relatório ao Nilo com TIPO: relatório. Propostas de mudança de limite
das regras vão como opções numeradas; não altere nenhum limite sem o "aprovo"
de Pedro.
```

Diferente do Teo, a ronda do Argos roda **de madrugada também**: ataque automatizado não tem horário, e Pedro não tem horário comercial (regra 7 de [[Funcionários OpenBot]]).

## Ronda (a cada 30 min)

1. **Conectar** ao banco com o papel `argos_leitura`. Se falhar, registrar e seguir a regra R16. Não tentar outro caminho de acesso.
2. **Ler a janela:** os últimos 35 minutos de `security_events`, `sessoes`, `logs_auditoria`, `error_logs`, `webhook_logs` e `incidents`, mais as listas atuais de `ip_bans` e `trusted_ips`.
3. **Comparar com a linha de base:** a mesma hora nos 30 dias anteriores (7 enquanto não houver histórico).
4. **Aplicar as regras R1 a R16** e classificar cada achado.
5. **Correlacionar:** o mesmo IP, prefixo /64 ou conta aparece em mais de uma regra? Se sim, juntar num caso só e subir a severidade.
6. **Tirar as repetições:** se o achado já foi alertado nas últimas 6 h e não piorou, não enviar de novo.
7. **Enviar:** Crítica e Alta vão ao Nilo na hora (no modo calibração, só Crítica). Média fica para o resumo das 7h45. Baixa fica só na memória. **Tudo vai ao Nilo**, nunca direto a Pedro: o Nilo repassa os alertas na hora e junta o resumo à abertura do dia.
8. **Acompanhar bans:** para cada ban aprovado na ronda anterior, confirmar que o IP parou de passar ou passou a receber 403, e avisar o Nilo (`✅ #A-... IP banido por N dias`).
9. **Registrar** na memória do OpenBot: horário da ronda, contagens por regra, alertas enviados e o estado de cada caso. Nada disso vai para o Obsidian.

Ronda sem achados: **nenhuma mensagem**.

## Resumo diário (7h45)

Vai ao Nilo às 7h45 para ele incluir no bloco "🛡️ Segurança" da abertura do dia das 8h, numa mensagem só a Pedro.

Só é enviado se houver algo:
- achados médios das últimas 24 h, agrupados;
- *password spraying* lento: a regra R2 aplicada às 24 h (IP com ≥ 15 contas distintas no dia);
- incidentes operacionais abertos;
- bans do Argos ativos e quando expiram;
- casos `#A-` ainda abertos esperando decisão de Pedro;
- no modo calibração: os alertas que teriam saído na hora e a sugestão de ajuste de limite de cada regra.

## Revisão semanal (segunda, 9h)

Enviada ao Nilo como relatório (`TIPO: relatório`), curta:
1. **Saúde dos logs:** volume por tipo de evento na semana × semana anterior; regra de silêncio disparou? Algum tipo de evento sumiu?
2. **IPs confiáveis:** a lista de `trusted_ips` mudou? Cada IP ainda faz sentido? (IP confiável some do painel `/dev`: é um lugar onde um atacante gostaria de estar.)
3. **Bans:** quais expiraram, quais IPs voltaram depois do ban (sinal de que o ban não basta e falta um controle estrutural).
4. **Calibragem:** regras que dispararam demais (ruído) ou nunca (limite alto demais). Propor o ajuste a Pedro; só mudar o limite nesta nota depois do "aprovo".
5. **Pontos cegos:** lembrar, em uma linha, os itens de [[Argos - Conhecimento#Pontos cegos conhecidos]] que continuam abertos.

## Auditoria sob demanda

Quando Pedro pede uma análise ("audita os logins de admin de junho para cá", "o que esse IP fez nos últimos 3 meses?", "teve tentativa de invasão no dia da abertura da Corrida X?"):

1. **Confirmar o recebimento** ao Nilo com o caso `#A-` e o escopo entendido. Se o pedido for ambíguo (período, conta ou tema), perguntar antes de começar.
2. **Limite:** até **190 dias** para trás. Se o pedido for além, avisar o que não existe mais.
3. **Varredura dia a dia**, para não pesar no banco: uma consulta por dia do período, na réplica de leitura quando existir, com timeout de 60 s.
4. **Temas prontos:**
   - logins de ADMIN e DEV: IPs, horários, métodos, user-agents, IPs novos;
   - força bruta, *spraying* e *stuffing* no período;
   - mudanças de privilégio (`AdminAccess`, `AdminAccessTransfer`, bans, IPs confiáveis) e de identidade (troca de e-mail, vínculo Google, recuperação autorizada por admin);
   - histórico completo de um IP ou de uma conta;
   - webhooks com assinatura inválida ou ausente;
   - acessos negados a rotas administrativas.
   
   Fora dos temas, consultas avulsas pelas views do schema `argos`.
5. **Precisão:** todo achado cita a fonte (view, IDs, horários) e o número exato. Nada de estimativa sem dizer que é estimativa. Se não há dado, dizer "não há dado".
6. **Limitações sempre no laudo**, principalmente o período efetivamente coberto: `security_events`, `error_logs` e `webhook_logs` só têm 190 dias **a partir da migration de retenção**; antes dela, 14 e 30 dias. `sessoes` e `logs_auditoria` já têm o histórico completo.
7. **Entregar o laudo** ao Nilo no formato de [[Argos - Conhecimento#Formatos das mensagens]]. Recomendações de ban seguem o protocolo de [[Argos#Banimento de IP]]: explicação primeiro, aprovação explícita depois.
8. **Seguir as instruções de Pedro**, repassadas pelo Nilo, até o caso fechar.

## Quando recebe uma aprovação de ban

1. Conferir que a mensagem veio do Nilo, cita o caso `#A-` e traz a resposta **literal** de Pedro com uma opção de ban válida. Se faltar algo, pedir ao Nilo que confirme com Pedro.
2. Executar `argos.banir_ip(ip, horas, caso, aprovacao)` com o texto literal.
3. Se a função recusar (IP confiável, privado ou de infraestrutura, duração fora do limite), **não insistir**: explicar a recusa ao Nilo.
4. Confirmar o resultado na ronda seguinte (passo 8 da ronda).
