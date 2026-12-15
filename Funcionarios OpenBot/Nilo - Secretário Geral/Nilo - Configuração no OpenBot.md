---
tipo: configuração
agente: "[[Nilo]]"
status: a configurar
plataforma: OpenBot (github.com/nightly-labs/openbot)
atualizado: 2026-12-07
---

# Configuração no OpenBot

O OpenBot ([nightly-labs/openbot](https://github.com/nightly-labs/openbot)) é um aplicativo de desktop que roda cada agente por meio de um CLI local (aqui, o **Claude Code**). Vale para os três agentes.

## Como o OpenBot funciona (relevante para nós)

- **Agentes:** são criados **pela interface** do aplicativo. Não há API pública nem MCP para criá-los de fora.
- **Workspace de cada agente:** `C:\Users\pedro\OpenBot\Agents\<agent-id>\`. O `.claude\settings.json` dessa pasta (hooks e regras `deny`) é carregado, exceto no modo `workspaceOnly`. **As instruções entram pelo prompt do agente**, que o OpenBot acrescenta ao system prompt do Claude Code: os workspaces atuais **não têm `CLAUDE.md`**, e o OpenBot pode excluir arquivos de instrução do workspace (`excludedInstructionFiles`). Por isso o prompt de cada agente manda ler as notas deste vault. (Corrigido em 09/12/2026, pela leitura do código do OpenBot.)
- **WhatsApp:** é um **canal nativo** (Marketplace → Apps → WhatsApp), não um MCP. Mensagens recebidas **acordam o agente escolhido como "agente que responde"**, sem precisar de verificação periódica.
- **Agentes conversam entre si** de forma nativa (mensagens, delegação e transferência de arquivos por `~\OpenBot\Shared\Transfers`).
- **Rotinas:** são agendadas no editor de rotinas (por horário ou por webhook). No banco do app, ficam nas tabelas de workflows.
- **Local scripts (por agente, nas configurações do agente):** quando ligado, scripts do PC podem mandar mensagens ao agente, abrir chat novo, mudar o modelo e rodar rotinas pela CLI oficial (`resources\cli\openbot-cli.mjs`), com o token em `AppData\Roaming\OpenBot\automation\`. É o que permite ao Claude Code ajustar memórias e limpar o contexto dos agentes. Quem lê esse token fala com os agentes como se fosse Pedro; por isso, desde 15/12/2026, todos os agentes têm regras `deny` que bloqueiam ler essa pasta e rodar `openbot-cli`.
- **Atenção:** os agentes rodam com **acesso total e sem pedir aprovação**: o Claude Code roda pelo Agent SDK com `permissionMode: "default"` e o OpenBot aprova as ferramentas automaticamente (`canUseTool`). Se o `deny` do workspace prevalece sobre essa aprovação ainda será confirmado no spike da [[Lua]]. O "somente leitura" do Teo e do Sebastian depende das instruções e das regras de bloqueio do Claude Code no workspace (passo 4).

## Passo a passo

1. **Criar os agentes na interface**, com o runtime Claude e o prompt da nota de cada um: [[Nilo]], [[Teo]] e [[Sebastian]].
2. **WhatsApp → Nilo:** em Marketplace → Apps → WhatsApp, conectar e escolher o **Nilo** como agente que responde. Preferir a **plataforma oficial** do WhatsApp. O modo "legado" (vincular como dispositivo) usa um cliente não oficial, e o WhatsApp pode restringir o número.
3. **Instruções:** pelo prompt de cada agente (campo do app), que aponta para as notas. Skills e subagentes, quando houver, ficam em `.claude\` do workspace.
4. **Bloqueios de escrita:** colocar em `.claude\settings.json` do Teo e do Sebastian regras `deny` para editar o repositório da Conta Passos. Testar se o OpenBot respeita essas regras.
5. **Rotinas:** Teo de hora em hora; Nilo às 8h e no fim do dia; Sebastian de manhã; Argos a cada 30 min (`*/30 * * * *`), resumo às 8h e revisão às segundas, 9h (ver [[Argos - Rotina]]).
6. **Teste:** um caso fictício `#T-teste1` de ponta a ponta, sem nenhuma escrita na Conta Passos. Depois, uma ordem vinda de outro número, que o Nilo deve ignorar.

## A confirmar

- [ ] **Licença:** o OpenBot usa a PolyForm Noncommercial 1.0.0. Uso comercial (suporte da Conta Passos, um cliente) pode exigir licença separada.
- [ ] Se o OpenBot respeita as regras `deny` do `.claude\settings.json` do workspace.
- [ ] Como o Teo vai se autenticar no admin da Conta Passos (conta dedicada; credencial fora do vault).
