# GestãoNF - Nero sem travessão - Spec

- **Data:** 08/12/2026
- **Status:** Desenho e Spec aprovados pelo Pedro em 08/12/2026 (alinhamento dos rótulos de anexo site/Nero fica para uma correção geral posterior, decisão do Pedro).
- **Base:** `main`, HEAD `e328452`.
- **Escopo técnico:** backend (textos do Nero e prompt). Sem migration, sem frontend.
- **Criticidade:** baixa (só textos). O cuidado é a retrocompatibilidade das propostas pendentes.
- **Spec irmã:** [[GestãoNF - Nero multiempresa - Spec]] (escrita depois desta).

## 1. Contexto

O Pedro não quer que o Nero use travessão (— U+2014) nem meia-risca (– U+2013) nas mensagens. Hoje eles têm três origens:

1. **Textos fixos do código** que chegam ao usuário: resumos de proposta, labels de "Pronto! Gravei", a lista de empresas do WAHA, intervalos de horário e a legenda do PDF.
2. **Saídas de ferramentas** que o modelo repete (o `'—'` como valor vazio em `fiscal-tools.ts`).
3. **O próprio prompt**, que usa — em três regras (`prompt.ts:36,39,42`). O modelo imita o estilo das instruções.

Já estão limpos, conferido por grep exato de U+2014/U+2013 fora de comentários: `TEXT.*` (`nilo.service.ts:58-81`), respostas de mídia e de áudio, comandos WAHA, `action-summary.ts`, `withCompanyHeader` (`nero-format.ts:25`) e todo `backend/src/whatsapp`.

## 2. Escopo

**Dentro:**
1. Corrigir na origem os textos fixos da seção 5.
2. Prompt: regra explícita de pontuação, as três regras reescritas sem travessão e bump de `NERO_PROMPT_VERSION`.
3. Teste de arquitetura (fitness) que impede a volta do caractere em `backend/src/assistant` e `backend/src/whatsapp`.
4. Checagem nas quatro avaliações ao vivo, com proteção dos dados vindos das ferramentas.
5. Atualizar os testes que verificam os textos antigos.

**Fora:** higienização automática no servidor (decisão k); PDFs de relatório (`reports/reports-pdf.ts`, decisão j); as setas `→` e o "−" de item ou parcela removidos (`sale-summary.ts:79,94`, decisão l); dados cadastrados pelos usuários; migração de textos já gravados.

## 3. Relação com outras entregas

- **Entregar antes do multiempresa.** Assim o prompt e os textos novos do multiempresa nascem sob a regra. O teste da seção 7 vale também para eles.
- **Spec B (Nero propostas e formulários)**, aprovada e não implementada: os textos novos dela ficam sujeitos ao teste da seção 7, seja qual for a ordem. Quem implementar depois ajusta os textos próprios. Os arquivos em comum são `prompt.ts`, `tools/index.ts` e as fixtures. Cada entrega faz o seu próprio bump de `NERO_PROMPT_VERSION` (formato `AAAA-MM-DD.N`, data do dia da implementação, sem reutilizar um valor já publicado).

## 4. Decisões

- **D1. Correção na origem, sem higienização.** O texto sai certo de onde nasce. O texto livre do modelo depende só da regra do prompt (k). Não existe `punctuation.ts` nem log `nero_dash_sanitized`. Se a avaliação ao vivo mostrar que a regra não basta, a higienização volta a ser discutida numa Spec própria.
- **D2. Pontuação por papel:**
  - separador entre título e detalhe: `:`;
  - complemento: `( )`;
  - campos de um mesmo registro: `; ` quando os campos já têm vírgula (datas como "ter., 15/01/2041, 10:00"), senão `, `;
  - motivo: `; motivo: X`;
  - intervalo de horário: "às" no mesmo dia, "até" entre dias diferentes.
- **D3. Valor vazio na saída de ferramenta:** `'não informado'` no lugar de `'—'`. O modelo deixa de copiar o caractere.
- **D4. Lista de empresas do WAHA:** `1. Empresa`. `resolveWahaCompany` já aceita "1", "1." e "1)" (`company-selection.ts:47`), então a interpretação da resposta não muda. O trecho some com o multiempresa.
- **D5. Rótulos de anexo do Simples:** `Construção civil (Anexo III)`. O site usa hífen (`frontend/src/features/services/ServiceForm.tsx:187`) e já divergia do Nero. O comentário "Mesmos textos das opções dos formulários" (`write-support.ts:20`) passa a dizer "mesmo conteúdo".
- **D6. Comentários de código ficam fora.** Não chegam ao usuário. O teste da seção 7 ignora linhas de comentário.

## 5. Textos alterados (de → para)

| Arquivo:linha | Hoje | Novo |
|---|---|---|
| `assistant/company-selection.ts:18,27` | `1 — Empresa` | `1. Empresa` |
| `tools/sale-operations.ts:61` (label) | `Venda 00012 — Cliente — R$ 100,00` | `Venda 00012: Cliente, R$ 100,00` |
| `tools/sale-draft-operations.ts:34` (label) | `Rascunho 00012 — Cliente — R$` | `Rascunho 00012: Cliente, R$` |
| `tools/sale-draft-operations.ts:64` (label) | `Pedido 00012 confirmado — Cliente — R$` | `Pedido 00012 confirmado: Cliente, R$` |
| `tools/sale-draft-operations.ts:66` (resumo) | `Confirmar pedido 00012 — <linha>` | `Confirmar pedido 00012: <linha>` |
| `tools/sale-edit-operation.ts:39` (label) | `Pedido 00012 alterado — Cliente — R$` | `Pedido 00012 alterado: Cliente, R$` |
| `tools/sale-summary.ts:20` (`itemText`) | `… × R$ 100,00 — descrição` | `… × R$ 100,00: descrição` |
| `tools/payment-operations.ts:42` | `… em dd/mm/aaaa — saldo da parcela A → B` | `… em dd/mm/aaaa; saldo da parcela A → B` |
| `tools/payment-operations.ts:73` | `… recebido em dd/mm/aaaa — motivo: X` | `… recebido em dd/mm/aaaa; motivo: X` |
| `tools/payment-operations.ts:96` | `Cancelar pedido X (Cliente, R$) — motivo: X` | `Cancelar pedido X (Cliente, R$); motivo: X` |
| `tools/meeting-operations.ts:151` | campos unidos por `' — '` | unidos por `'; '` |
| `tools/meeting-operations.ts:231` | `… (responsável: Y) — motivo: X` | `… (responsável: Y); motivo: X` |
| `tools/lead-operations.ts:54` | `Novo lead: Nome — <detalhes> (origem: Nero)` | `Novo lead: Nome (<detalhes>; origem: Nero)`. Sem detalhes: `(origem: Nero)` |
| `tools/local-time.ts:43-46` (`formatWindow` e o comentário) | `10:00–11:00` / `23:30 – qua., …, 01:00` | `10:00 às 11:00` / `23:30 até qua., 16/01/2030, 01:00` |
| `tools/write-support.ts:28-33` | `X — Anexo III` | `X (Anexo III)`; `Fator R (Anexo III ou V)` |
| `tools/document-tools.ts:64` (legenda do PDF) | `Relatório X — período` | `Relatório X (período)` |
| `tools/fiscal-tools.ts:62,69` (saída ao modelo) | `'—'` | `'não informado'` |

`formatWindow` também alimenta os resumos de criar e remarcar reunião (`meeting-operations.ts:148,195,198`). Eles mudam junto, e o `→` de "antes → depois" fica.

## 6. Prompt (`backend/src/assistant/prompt.ts`)

- Em "Linguagem", nova regra: `- Nunca use travessão (— ou –). Use vírgula, dois-pontos, parênteses ou ponto. Nomes e dados que vierem das ferramentas são reproduzidos como estão.`
- Reescrever sem travessão:
  - `:36`: "… logo depois do resumo. O sistema trata essas respostas, nunca você. …"
  - `:39`: "… e-mail são opcionais: peça só se o usuário quiser informar. …"
  - `:42`: "… use a data de hoje (o resumo mostra a data para ele conferir). …"
- Bump de `NERO_PROMPT_VERSION` (`:5`) para a data da implementação.

## 7. Teste de arquitetura e avaliação ao vivo

- **Teste novo `backend/tests/nero-no-dash.test.ts`** (não ao vivo):
  - Percorre os `.ts` de `backend/src/assistant` e `backend/src/whatsapp`.
  - Ignora as linhas cujo início, sem espaços, é `//`, `/*` ou `*`.
  - Falha listando `arquivo:linha` se encontrar U+2014 ou U+2013.
  - Também testa o helper da avaliação (abaixo) com três casos: travessão de pontuação é detectado; nome vindo de ferramenta com travessão é aceito; texto sem travessão passa.
- **Helper `backend/tests/nero-eval-dash.ts`:**
  - `dashOutsideToolData(text: string, toolOutputs: string[]): boolean`.
  - Junta os valores de texto (percorrendo o JSON) das saídas das ferramentas que contêm U+2014/U+2013.
  - Remove do texto cada ocorrência literal desses valores, do maior para o menor.
  - Devolve `true` se ainda sobrar algum dos dois caracteres.
  - **Assim a checagem só acusa o caractere que o modelo escreveu**, nunca um dado que ele repetiu.
- **Nas quatro avaliações ao vivo** (`nero-crm-eval`, `nero-sales-eval`, `nero-company-fiscal-eval`, `nero-users-eval`):
  - o `ObservedModel` guarda as saídas `function_call_output` do último `request.input`;
  - o `ask()` faz `expect(dashOutsideToolData(text, outputs)).toBe(false)` quando o resultado é `REPLY`;
  - os resumos (`PROPOSAL`) são texto do servidor e ficam cobertos pelos testes unitários e pelo teste de arquitetura.
- **Cenário novo em `nero-sales-eval`:**
  - cliente de fixture chamado `Ateliê Sol — Centro`;
  - pedido "procure o cliente Ateliê Sol";
  - a resposta passa na checagem e contém `Ateliê Sol`. Isso prova que o dado é preservado e aceito.

## 8. Retrocompatibilidade

- Nenhum `confirmationKey` depende de texto (`lead-operations.ts:55`, `meeting-operations.ts:155,199`, `sale-edit-operation.ts:41`). O `summaryHash` é das operações (`action.service.ts:137`). Uma proposta pendente criada antes do deploy confirma normalmente depois dele.
- `lastSpeechIs` (`nilo.service.ts:593`) compara a fala gravada com o `summaryText` da mesma proposta, os dois gravados antes. Continua coerente.
- Limitação aceita: uma proposta pendente antiga reapresentada (`representProposal`) e falas antigas no histórico ainda têm —. Isso vale até a proposta expirar e a conversa fechar por inatividade (60 min, `conversation.service.ts:24`). Não há migração de dados.

## 9. Riscos

| Risco | Mitigação |
|---|---|
| O modelo usa travessão mesmo com a regra | Checagem nas avaliações ao vivo. Uma falha recorrente reabre a decisão k |
| A checagem acusa um dado de cliente com — | O helper remove os valores vindos das ferramentas; o cenário Ateliê Sol prova isso |
| O resumo de reunião fica difícil de ler | `; ` entre os campos (D2); os testes fixam o texto completo |
| Spec B ou multiempresa trazem o caractere de volta | O teste de arquitetura falha no CI |
| `fiscal-tools`: o modelo passa a dizer "não informado" | Esperado. Antes ele copiava o `—` |

## 10. Testes afetados

- `tests/nero-crm-tools.test.ts:148,171,246,266,281,282,308,309,371,388,441,457,631` (lead, reunião, intervalos).
- `tests/nero-local-time.test.ts:40,46` (`formatWindow`).
- `tests/nero-company-fiscal.test.ts:211` (`pis: 'não informado'`).
- Novos asserts:
  - lista `1. Empresa` (`companyQuestion` em modo TEXT e na queda dos botões para lista numerada);
  - labels de venda, rascunho, confirmação e alteração;
  - baixa, estorno e cancelamento;
  - `itemText` com descrição;
  - rótulo de anexo;
  - legenda do PDF.
- `tests/form-schemas.test.ts:19` não é afetado (entrada do `slugify` de formulários).

## 11. Critérios de aceite

1. `LC_ALL=C.UTF-8 grep -rnP "[\x{2013}\x{2014}]" backend/src/assistant backend/src/whatsapp --include=*.ts | grep -vP "^\S+:\d+:\s*(//|\*|/\*)"` não devolve nada.
2. `tests/nero-no-dash.test.ts` passa. Ele falha se um — for colocado de volta num texto de `tools/`. Verificar à mão uma vez.
3. Os textos da seção 5 saem exatamente como na coluna "Novo", verificados pelos testes da seção 10.
4. `prompt.ts` não tem U+2014/U+2013, traz a regra da seção 6 e tem `NERO_PROMPT_VERSION` novo.
5. Uma proposta pendente criada com o texto antigo confirma depois da mudança: teste de integração com `summaryText` antigo + `confirm`.
6. Nas quatro avaliações ao vivo, nenhuma resposta `REPLY` tem travessão fora dos dados de ferramenta, e o cenário Ateliê Sol passa.
7. `reports/reports-pdf.ts`, as setas `→` e o "−" de remoção ficam inalterados.
8. Lint, typecheck e a suíte do backend ficam verdes. Sem migration.

## 12. Suposições

- Nenhum outro teste verifica os textos alterados por string montada em tempo de execução. O grep não achou escapes `—`/`–` em `tests/` nem em `src/`.
- O CI roda as avaliações ao vivo só com `NERO_LIVE_EVAL=1`. A checagem nelas é manual ou programada, não bloqueia o CI.

## 13. Fora do escopo / recomendações separadas

- Higienização automática no servidor: só se as avaliações mostrarem que a regra do prompt não basta.
- Travessão nos PDFs de relatório e nos metadados do PDF.
- Alinhar os rótulos de anexo do Simples entre site (hífen) e Nero (parênteses) numa constante compartilhada.
- Setas `→` e o "−" de remoção.
