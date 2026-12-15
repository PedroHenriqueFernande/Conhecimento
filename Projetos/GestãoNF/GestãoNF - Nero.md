---
projeto: "[[GestãoNF]]"
atualizado: 2026-12-08
---

# Nero, o assistente do GestãoNF

O Nero é o secretário do GestãoNF pelo WhatsApp: entende texto e áudio, consulta dados e grava operações em nome do usuário, sempre com as permissões dele. Não confundir com a Arcana, assistente pessoal de Pedro.

Fontes: `docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md`, planos `docs/superpowers/plans/2026-11-1*-nero-fase-*.md`, `ArquivosMD/arquitetura-006-whatsapp-meta-nilo.md`, `ArquivosMD/adr-007-vinculos-whatsapp-por-empresa.md`. No código: `backend/src/assistant/` e `backend/src/whatsapp/`. O nome antigo "Nilo" sobrevive em identificadores (`NiloService`, `NILO_ENABLED`, `features/nilo`).

## Canais

| Canal | Situação |
|---|---|
| WhatsApp (texto) | Implementado |
| WhatsApp (áudio → transcrição) | Implementado; respostas sempre em texto |
| WhatsApp (documentos) | Implementado: envia PDF de relatório e de proposta; recebe arquivos e anexa a cadastros |
| Chat do Nero dentro do site | Não existe. A tela `/nero` gerencia o vínculo do número e mostra respostas não entregues |
| Voz falada (resposta em áudio) | Não implementado |
| App mobile | Não existe |

## Vínculo do WhatsApp

- Um **número único** da plataforma atende todos os clientes, hoje pelo **WAHA** (commit `af83160`). A Meta Cloud API não é mais usada; o código dela ficou como legado.
- Em `/nero`, o usuário gera um QR Code/código e manda a mensagem de vínculo ao número oficial. O código vincula aquele remetente ao usuário **e à empresa selecionada**.
- Um mesmo número pode estar vinculado a várias empresas; cada vínculo fica naquela empresa até ser revogado. Desconectar numa empresa preserva as outras.
- Cada telefone corresponde a um usuário; uma empresa pode ter vários funcionários vinculados.
- Remetente não vinculado não é atendido e sua mídia nunca é baixada.
- Desativar o usuário ou o vínculo na empresa revoga o acesso pelo WhatsApp.

## Como uma mensagem é processada

```text
WAHA → webhook (HMAC) → whatsapp_inbox_events → outbox → fila inbound (atraso de ~2 s)
  → agrupa a rajada do mesmo remetente em um turno
  → conversa ativa (empresa, histórico, proposta pendente)
  → AgentOrchestrator: OpenAI Responses API + ferramentas filtradas pelo papel
       leitura  → executa e devolve à IA
       gravação → propor_operacoes → ensaio em transação revertida → resumo + enquete
  → resposta → outbox → fila outbound → WAHA
```

- **Conversa:** contínua por vínculo, expira após 60 min sem mensagem (`NERO_CONVERSATION_IDLE_MIN`); até 30 mensagens no histórico (`NERO_HISTORY_LIMIT`); retenção do conteúdo de 30 dias.
- **Empresa (multiempresa, commit `b948a18`):** cada ferramenta recebe a empresa pelo rótulo (nome fantasia). Leituras aceitam `TODAS`, até 5 empresas por turno; ferramentas que enviam documento exigem uma empresa só. `trocar_empresa` não existe mais.
- **Modelo:** `OPENAI_MODEL` (padrão `gpt-6-luna`), `store: false`, no máximo 6 passos de ferramenta por turno. Prompt versionado (`NERO_PROMPT_VERSION`, hoje `2026-12-08.3`). Respostas sem travessão.
- **Auditoria:** cada execução fica em `assistant_runs` (modelo, tokens, ferramentas, erro) e cada proposta em `assistant_actions`.
- **Entrega:** erros não retentáveis do provedor marcam a mensagem como `FAILED`; o site avisa sobre respostas não entregues.

## Gravações: proposta e confirmação

1. A IA reúne os dados conversando e chama `propor_operacoes` com uma ou mais operações.
2. O backend valida cada operação **em ensaio** (transação revertida). Falha → a IA explica e sugere correção; nenhum botão é mostrado.
3. Sucesso → resumo determinístico (gerado pelo sistema, não pela IA) com **enquete Confirmar / Corrigir / Cancelar** no WAHA (texto livre também vale, inclusive "ok" e "pode"). Os botões interativos da Meta ficaram como legado. A conversa tem no máximo uma proposta pendente; uma nova substitui a anterior.
4. **Confirmar** revalida vínculo, papel e versões e executa todas as operações numa transação, com o ID da ação como chave de idempotência. Clique repetido não grava de novo.
5. A proposta expira em 10 minutos (`NERO_ACTION_TTL_MIN`).
6. Operações do mesmo lote podem se referenciar (`{"$ref": n}`), por exemplo, uma venda para o cliente criado na operação 0.

## Ferramentas registradas (`assistant/tools/index.ts`)

| Tipo | Ferramenta | Fase |
|---|---|---|
| Sessão | `encerrar_assunto` | 0 |
| Leitura | `buscar_clientes`, `buscar_servicos`, `consultar_vendas`, `consultar_venda`, `contas_a_receber`, `relatorio` (8 relatórios em texto) | 2 |
| Gravação | `criar_cliente`, `alterar_cliente`, `criar_servico`, `alterar_servico` | 3 |
| Gravação | `criar_venda`, `criar_rascunho`, `confirmar_venda`, `descartar_rascunho`, `alterar_venda`, `alterar_datas`, `baixar_recebimento`, `estornar_recebimento`, `cancelar_venda` | 4 |
| Documentos | `enviar_relatorio_pdf`, `enviar_proposta_pdf` (leitura que envia PDF ao próprio usuário), `anexar_arquivo` (gravação) | 5 |
| CRM (Spec A) | Leitura: `buscar_leads`, `consultar_agenda`, `listar_responsaveis`. Gravação: `criar_lead`, `criar_reuniao`, `remarcar_reuniao`, `desmarcar_reuniao`, `registrar_resultado_reuniao` | `bef3bd0` |
| Propostas e formulários (Spec B) | Leitura: `buscar_propostas`, `consultar_proposta`, `listar_formularios`, `entradas_formulario`. Gravação: `criar_proposta`, `converter_proposta`, aceitar/recusar proposta | `995c0de` |
| Empresa e fiscal (Spec C2, só leitura) | `consultar_empresa` (dados, certificado, prontidão para NFS-e), `consultar_series`, `consultar_tributacao` | `e328452` |
| Usuários (Spec C1, só o titular) | Leitura: `consultar_usuarios`. Gravação: `cancelar_convite`, `reenviar_convite`, `desativar_usuario` | `e328452` |

Permissões: as mesmas do site, por tela/permissão; o catálogo é filtrado por permissão (`nero-policy.ts`), e a autoridade final continua nos serviços de domínio. Sem permissão: "Você não tem permissão para realizar essa ação." Alteração fora do escopo do Nero: "Por segurança, isso só pode ser feito no GestãoNF".

## Áudio (fase 1)

- Baixa a mídia só do provedor (hoje o WAHA), confere tamanho e `sha256`, transcreve com a OpenAI em memória (sem ffmpeg nem arquivo temporário).
- Formatos aceitos pela OpenAI (inclui a nota de voz OGG/Opus do WhatsApp); outros recebem mensagem pedindo voz ou texto.
- Limites: 5 min por áudio (`NERO_AUDIO_MAX_SECONDS`), 16 MB (`NERO_AUDIO_MAX_BYTES`) e 30 min por usuário em 24 h (`NERO_AUDIO_DAILY_MINUTES`).
- A transcrição entra como fala do usuário; o prompt avisa que nomes e números podem ter saído errados.

## Fases

| Fase | Conteúdo | Situação |
|---|---|---|
| 0 Fundação | Memória, rajada, empresa por conversa, catálogo, propostas em lote, entrega confiável | Commitada (`cf57032`, 10/11) |
| 1 Áudio | Transcrição | Commitada (`e13cf61`, 11/11) |
| 2 Leituras | 6 ferramentas de consulta | Commitada (`e13cf61`) |
| 3 Cadastros | Clientes e serviços | Commitada (`e13cf61`); plano registra revisão concluída |
| 4 Vendas | Venda, rascunho, baixa, estorno, cancelamento | Commitada |
| 5 Documentos | Enviar PDF de relatório e de proposta, anexar arquivos recebidos | Implementada (staging AES-GCM no WAHA, até 3 documentos por turno). PDF da nota ainda não |
| 6 NFS-e | `status_nota`, `emitir_nfse` (OWNER/ADMIN) | Planejada |
| Integração WAHA | Troca da Meta pelo WAHA, enquete de confirmação | Commitada (`af83160`) |
| CRM, propostas, empresa/fiscal, usuários | Specs A, B, C2 e C1 | Commitadas (`bef3bd0`, `995c0de`, `e328452`) |
| Multiempresa | Empresa por ferramenta, `TODAS` nas leituras | Commitada (`b948a18`) |
| XMLs | Enviar o ZIP do mês ao usuário e ao contador | Em desenho (08/12) |

Também planejado no contexto mestre: saldo e extrato bancário.

## Segurança

- A IA nunca recebe SQL, URL ou função genérica, e não acessa o banco.
- Empresa, usuário e papel vêm do sistema; pedidos para trocar isso por texto são ignorados.
- Textos de clientes, documentos e áudios são tratados como dados, não como instruções (defesa contra prompt injection).
- Sem identificadores internos nas mensagens.

## Configuração

`NILO_ENABLED`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `NILO_WORKER_CONCURRENCY`, `NERO_BURST_MS`, `NERO_CONVERSATION_IDLE_MIN`, `NERO_HISTORY_LIMIT`, `NERO_ACTION_TTL_MIN`, `OPENAI_TRANSCRIBE_MODEL`, `NERO_AUDIO_*`, `NERO_DOCUMENTS_PER_TURN`, `NERO_MEDIA_PER_TURN`, `NERO_WAHA_DEFER_MS`, `NERO_WAHA_PDF_KEY`, `NERO_WAHA_PDF_KEY_ID`, `NERO_WAHA_PDF_MAX_BYTES`, além das variáveis `WAHA_*` do WhatsApp (as `META_*` são legado).

## Assistente de suporte do site (não é o Nero)

Widget dentro do GestãoNF (`backend/src/support/`, `frontend/src/features/support/`), commit `e0070d8` de 10/11/2026.

- Responde dúvidas com base na ajuda do produto (`support/help/*.md`, 17 tópicos), abre telas, gera relatórios em PDF e localiza o pedido para emissão.
- Prepara **rascunhos** de cliente ou serviço num cartão; o usuário confirma no próprio cartão (`support_actions`, um pendente por vez).
- Não emite notas e não grava vendas.
- Configuração própria: `SUPPORT_AI_ENABLED`, `SUPPORT_AI_MODEL` (padrão `gpt-6-luna`), `SUPPORT_OPENAI_API_KEY`, `SUPPORT_AI_BASE_URL`, limite diário de mensagens (`SUPPORT_DAILY_MESSAGE_LIMIT`, padrão 100).
