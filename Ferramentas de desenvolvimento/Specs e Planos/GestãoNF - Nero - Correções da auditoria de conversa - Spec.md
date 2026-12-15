# GestãoNF - Nero - Correções da auditoria de conversa - Spec

**Status:** aprovada pelo Pedro em 12/12/2026, incluindo as decisões padrão D7, D9 e D14.
**Projeto:** [[GestãoNF]] · [[GestãoNF - Nero]]
**Escopo:** backend (assistente Nero pelo WhatsApp, provedor WAHA, confirmação de gravações por texto). Repositório `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`.
**Regras do dono:** nada de commit; "nilo" no código é identificador legado do Nero; o Nero nunca usa enquete na confirmação; textos para o usuário em PT-BR, sem travessão.

## 1. Contexto e evidência

Auditoria de uma conversa real em produção em 10/12/2026: empresa única, WAHA, confirmação por texto. Linha do tempo resumida:

1. **Loop do "sim".**
   - A proposta (cadastro de cliente + venda) foi apresentada às 03:37:35.
   - Logo depois chegou uma resposta atrasada do usuário a uma pergunta anterior ("Física"). O modelo respondeu "Certo, pessoa física. Responda sim para gravar a proposta.". Essa fala ficou depois do resumo.
   - O "sim" isolado seguinte foi recusado por NOT_LAST, e o sistema reapresentou o resumo.
   - A rajada de 4 "Sim" foi ao modelo, porque a decisão digitada só vale com uma mensagem na rajada. O modelo respondeu "responda sim diretamente ao resumo", o que derrubou a proposta de novo.
   - Mais duas rajadas e uma reapresentação depois, um "sim" isolado gravou às 03:38:03. Foram cerca de 10 "sim" no total.
   - Depois de gravado, mais 4 "Sim" foram ao modelo, a cerca de 12 mil tokens cada.
2. **Pergunta PF/PJ.** O Nero perguntou duas vezes seguidas "pessoa física ou jurídica?". O cadastro não tem campo de tipo: o tipo sai do CPF/CNPJ, que é opcional (`customer-operations.ts:9`).
3. **Confirmação excessiva antes de propor.** O Nero perguntou "total ou por parcela?" e a grafia de um nome vindo de áudio, duas vezes cada. A primeira proposta saiu só na 7ª mensagem do usuário.
4. **Buscas repetidas.** Foram 5 turnos seguidos com `buscar_clientes` e `buscar_servicos` para os mesmos termos, sempre com 0 resultado, a cerca de 35 mil tokens e 5 a 7 s por turno.
5. **Referência ao que acabou de ser gravado.** O usuário cancelou a venda pelo site e disse "atualiza aí, eu tirei". O Nero consultou só o cliente e ofereceu inativá-lo. Além disso, `consultar_vendas` com `situacao: "TODAS"` exclui as canceladas (`sales.service.ts:247`).
6. **Oportunidades perdidas.** Juros e multa não foram registrados nas observações. Uma foto enviada no início não foi oferecida para anexar à venda criada.

**Causas raiz no código:**

| Achado | Causa | Local |
|---|---|---|
| Rajada não decide | Decisão digitada WAHA só com `current.length === 1` | `nilo.service.ts:463` |
| Resposta do modelo derruba a proposta | NOT_LAST: qualquer saída depois da apresentação invalida a resposta sem citação | `action.service.ts:264-266` |
| Modelo pede "sim" por um caminho que o sistema recusa | Instrução "peça que responda sim" | `prompt.ts:86` |
| Citação da apresentação original recusada depois de uma reapresentação | A citação só vale para a apresentação vigente | `action.service.ts:259-263` |
| "sim, mas o valor é 200" perde o "200" | CORRIGIR troca o texto do usuário pela frase fixa "Quero corrigir a proposta." | `nilo.service.ts:755` |
| "sim" depois de gravado vai ao modelo no WAHA | A resposta fixa de gravado/expirado só existe na Meta | `nilo.service.ts:453-458` |
| PF/PJ | O prompt manda propor PF e perguntar o tipo | `prompt.ts:89-90` |
| Confirmação excessiva | "uma ou duas coisas por vez"; áudio, "confirme antes de usar" | `prompt.ts:62-63` |
| Buscas repetidas | "antes de criar, procure", sem regra de reaproveitamento | `prompt.ts:88,93` |
| "TODAS" engana o modelo | Nome do enum não diz que exclui canceladas | `sales-tools.ts:15-16,20,31` |

**Hipótese descartada:** o limite `MAX_STEPS = 6` não foi atingido (no máximo 5 ferramentas por turno).

## 2. Objetivos

- **O1.** Uma resposta afirmativa do usuário à proposta vigente grava na primeira tentativa, seja uma mensagem ou uma rajada, sem loop.
- **O2.** O sistema nunca pede "sim" por um caminho que ele mesmo vai recusar.
- **O3.** Preservar as garantias de segurança da confirmação:
  - não gravar o que o usuário não viu;
  - não gravar por um "sim" dado a outra pergunta;
  - não gravar em rajada mista;
  - idempotência;
  - várias propostas pendentes (D8 da Spec multiempresa).
- **O4.** Menos perguntas antes de propor: o resumo é o ponto de conferência.
- **O5.** Menos chamadas repetidas de ferramentas e menos turnos do modelo sem utilidade.
- **O6.** O Nero entende referências ao que acabou de ser gravado e aproveita oportunidades simples (observações, anexo).

## 3. Não objetivos

- Mudar a confirmação por botões da Meta (canal legado). Ela muda só pelas regras de prompt compartilhadas.
- Permitir que o modelo confirme, cancele ou decida propostas.
- Mudar o domínio de vendas (filtro `ALL` do web) ou o esquema do banco. **Não há migração.**
- Exclusão de conta pelo Nero (item 6, ver Fora do escopo).
- Atualizar a nota do Nero no Obsidian (a sessão principal trata em separado).

## 4. Decisões

- **D1. Rajada homogênea do vocabulário decide.** Se toda mensagem da rajada estiver no vocabulário fechado (`typedDecision`) e todas tiverem o mesmo verbo, a rajada vale como uma única decisão com esse verbo, sujeita às condições da D3. Uma mensagem só é o caso particular de rajada com um item: o comportamento atual fica preservado.

- **D2. Rajada mista nunca grava.** Rajada mista é a que traz algo além da autorização: pedido, mudança, assunto novo ou verbos contraditórios. Regras:
  - (a) Todas as mensagens no vocabulário, mas com verbos diferentes (ex.: "sim" + "não"): o sistema reapresenta a proposta com o texto da D2-T1, sem classificador e sem modelo.
  - (b) Alguma mensagem fora do vocabulário e o texto juntado (mensagens separadas por quebra de linha) com até 120 caracteres (`MAX_CLASSIFIED_REPLY`): o classificador é chamado uma vez sobre o conjunto, só se a proposta estiver valendo (D3).
    - CONFIRMAR ou CANCELAR decidem.
    - CORRIGIR segue a D8.
    - OUTRO vai ao modelo.
  - (c) Acima de 120 caracteres: vai ao modelo.
  - Complemento da proposta ("sim" + "inclui também o serviço X") vira uma proposta nova e completa: pela D8, quando o classificador diz CORRIGIR, ou pelo modelo, quando diz OUTRO. Uma proposta nova da mesma empresa substitui a pendente (`action.service.ts:148`).
  - Assunto novo ("sim" + "quanto vendi hoje?"): o modelo responde e reapresenta a proposta (D6).
  - "1 milhão de sim" + "Sim" não é mista: é autorização fora do vocabulário, e o classificador decide.

  Texto D2-T1 (prefixo do resumo): `Não entendi se posso gravar. Confira a proposta que está valendo:`

- **D3. Condições de segurança da decisão por rajada.** Valem para as rajadas da D1 e da D2(b):
  - (a) A mensagem mais antiga da rajada (horário do provedor, ou de recebimento na falta dele) precisa ser posterior ao envio da apresentação considerada. Caso contrário, NOT_SEEN e reapresentação.
  - (b) Citação: sem nenhuma citação na rajada, vale a regra sem citação. Se todas as citações apontarem a mesma mensagem, vale essa citação. Citações diferentes ou sem ID utilizável contam como divergência (QUOTE_MISMATCH) e geram reapresentação.
  - (c) Com mais de uma proposta pendente, a decisão só vale citando uma delas (D8 da Spec multiempresa). Sem citação, `refuseManyPending`.
  - (d) Rajada com mídia continua indo a `handleMediaTurn` e nunca decide.

- **D4. NOT_LAST preservado.** Sem citação, a resposta só vale se nenhuma fala do Nero existir depois da apresentação vigente, exceto as saídas da própria decisão (`nero-action:<id>:%`). Fora disso, o sistema reapresenta (`TEXT.representProposal`), como hoje.

- **D5. Citação de qualquer apresentação da mesma ação pendente vale.** O resumo de uma ação é imutável, então citar a apresentação original depois de uma reapresentação decide a mesma ação. A apresentação citada precisa ter sido enviada antes da mensagem (D3a aplicada à apresentação citada).

- **D6. Ferramenta de controle `reapresentar_proposta`.**
  - O modelo pode pedir ao sistema que mostre de novo o resumo da proposta pendente logo depois da resposta dele.
  - O modelo não confirma nada. O resumo vem do banco (`summaryText`); o texto do modelo é só o prefixo.
  - A saída vira a nova apresentação vigente (âncora) da ação.
  - Só é oferecida quando a confirmação é por texto (WAHA) e há proposta pendente no escopo do turno.
  - Se o mesmo turno criar proposta nova, o pedido de reapresentação é ignorado (a proposta nova já é a âncora).

- **D7. Quando reapresentar** *(decisão padrão, confirmar na revisão)*.
  - O modelo reapresenta só quando o usuário demonstra que quer gravar: "quero gravar", "sim" junto de outro assunto, ou mensagem sobre um dado que já está na proposta.
  - Num lembrete por desvio de assunto, o Nero só lembra em uma frase e não reapresenta.

- **D8. CORRIGIR grava os textos reais do usuário.**
  - Quando a decisão é CORRIGIR (vocabulário ou classificador), a proposta é substituída e os textos da rajada entram no histórico como falas do usuário (com `inboxEventId`), no lugar da frase fixa.
  - A nota ao modelo manda aplicar a mudança, se ela foi dita, ou perguntar o que mudar.
  - Ficam com a frase fixa: o comando com código legado (`handleWahaCommand`) e o botão Corrigir da Meta.

- **D9. Resposta fixa depois de EXECUTED ou EXPIRED, também no WAHA** *(decisão padrão, confirmar na revisão)*. Sem proposta pendente e com a rajada inteira de CONFIRMAR do vocabulário:
  - Se a última proposta da conversa foi gravada e a última saída do Nero para o usuário é a resposta da decisão dela, a resposta é `TEXT.already` ("Isso já foi gravado. ✅"), sem modelo, com a chave `nero-action:<id>:<evento>`. Os "sim" seguintes recebem a mesma resposta.
  - Se a última proposta venceu e a última saída é uma apresentação dela, a resposta é `TEXT.expired` ("Essa proposta expirou. Quer que eu prepare de novo?"), sem modelo. O "sim" seguinte vai ao modelo, que prepara de novo.

- **D10. O Nero jamais pergunta se o cliente é pessoa física ou jurídica**, em nenhum fluxo. O tipo vem do CPF/CNPJ, que é opcional. (Decisão explícita do Pedro.)

- **D11. Propor com os dados mínimos.**
  - Pergunte de uma vez só o que falta para a operação.
  - Diante de uma ambiguidade que o resumo deixa visível (ex.: "600 em 3 parcelas"), proponha pela leitura mais provável e deixe a conferência para o resumo.
  - Nomes, valores e datas vindos de áudio vão direto para o resumo.
  - Exceções mantidas:
    - e-mail vindo de áudio (`prompt.ts:129`);
    - forma de pagamento (`prompt.ts:92`);
    - duração de reunião (`prompt.ts:114`);
    - data que pode ser hoje ou a próxima semana (`prompt.ts:115`);
    - escolha entre homônimos (leads, clientes, propostas).

- **D12. Reaproveitar buscas da conversa.**
  - Os registros de busca do histórico valem enquanto nada foi gravado depois deles.
  - O Nero não repete a mesma busca. Repete só com termo diferente ou depois de uma gravação.
  - É só prompt: um cache em código não economiza, porque cada chamada de ferramenta custa uma rodada do modelo.

- **D13. Referência ao que acabou de ser gravado.**
  - Prompt: antes de responder, consultar o que foi gravado na conversa.
  - Código: `consultar_vendas` troca `TODAS` por `NAO_CANCELADAS`.

- **D14. Juros e multa** *(decisão padrão, confirmar na revisão)*.
  - Não são configuráveis na venda.
  - Quando o usuário os cita num lançamento, o Nero inclui a condição, como o usuário disse, em `observacoes` de `criar_venda`. O resumo mostra "Obs.:" (`sale-summary.ts:37`) e o usuário confere ali.
  - Alternativa, se o Pedro preferir: perguntar antes se registra nas observações (uma pergunta a mais, contra a D11).

- **D15. Arquivo recebido e não anexado, seguido de venda nova.** O Nero inclui `anexar_arquivo` com `{"$ref": n}` da venda (ou do rascunho) e o número do arquivo na mesma proposta. O resumo mostra o anexo para conferência.

- **D16. Versão do prompt.** `NERO_PROMPT_VERSION` sobe para a data da implementação (ex.: `2026-12-12.1`).

## 5. Requisitos por item

### R1. Loop do "sim" (D1 a D9)

**R1.1 Roteamento WAHA em `handleTurn`.** Vale para turno de texto ou áudio com evento WAHA, sem mídia, com pelo menos uma proposta pendente. Substitui a condição de `nilo.service.ts:463`.

1. `decision = burstDecision(texts)`.
2. `decision.kind === 'VERB'`: `handleTypedDecision`, com a rajada inteira e o `inbound` combinado (D3).
3. `decision.kind === 'CONFLICT'`:
   - com uma pendente, `representProposal(pending, TEXT.conflictingReply)`;
   - com várias, `refuseManyPending`.
4. `decision === null` e `texts.join('\n').length <= MAX_CLASSIFIED_REPLY`: `classifyReply` sobre o texto juntado, com o `inbound` combinado.
   - Verbo devolvido: `handleTypedDecision`.
   - `null`: modelo.
5. Senão: modelo, pelo caminho atual (`appendTurn` + `respond`).

**R1.2 Sem pendente (D9).** Turno WAHA sem mídia, sem pendentes e com `burstDecision` = VERB CONFIRMAR:

1. `decisionEcho = actions.lastDecisionEcho(scope)`.
2. `EXECUTED`: `say(TEXT.already)` com a chave `nero-action:<actionId>:<last.id>`.
3. `EXPIRED`: `say(TEXT.expired)` com a chave `nero:<last.id>`.
4. `null`: modelo.

**R1.3 `handleTypedDecision`.**
- Passa a receber a rajada (`burst: Event[]`), o último evento (âncora das chaves) e o `inbound` combinado.
- A checagem usa `inbound.occurredAt` = o menor horário da rajada e `inbound.quote` = `burstQuote(...)`.
- O resto continua como hoje: CONFIRMAR chama `confirmAction(last, ..., batchIds)`; CANCELAR chama `reject` com `unexpired`.
- CORRIGIR segue a R1.4.

**R1.4 CORRIGIR (D8).**
1. `supersede(..., { unexpired: true })`. Se não substituir: `TEXT.expired`, como hoje.
2. `saved = appendTurn(conversation.id, burst)`. Ele revalida as origens (redação, retenção) e grava os textos reais.
3. Se `saved` for nulo (origens removidas): encerra sem resposta.
4. `respond(saved, ..., batchIds, correctionNote)`, com a nova nota:

   `O usuário pediu mudança na proposta da <empresa>. Se ele disse o que mudar, prepare uma nova proposta completa com a mudança. Se não disse, pergunte o que ele quer mudar.`

**R1.5 Reapresentação pedida pelo modelo (D6).** Em `respond`, quando `result.outcome.kind === 'REPLY'` e `result.representPending`:

1. Relê as pendentes (`pendingAll`) e filtra pelas empresas elegíveis do escopo.
2. Sem pendente: segue como REPLY normal. Texto vazio vira a frase de erro `Não consegui montar a resposta. Pode repetir?`, nunca uma mensagem vazia.
3. Monta `ProposalPresentation[]` com uma por pendente, na ordem de `pendingAll`:
   - chaves `nero:<evento>`, `nero:<evento>:p2`...;
   - o primeiro corpo é `<texto do modelo>\n\n<resumo>`; com texto vazio, o prefixo é `TEXT.representProposal`;
   - os demais corpos são o resumo.
4. `say(event, link, conversation, ..., { proposals, documents, finishEvents: batchIds })`, num único commit (D7 da Spec multiempresa). `closeTopic` é sempre falso nesse caso.
5. Tratamento de falha:
   - `ProposalUnavailableError` (alguma venceu ou foi substituída): faz o REPLY só com o texto do modelo, ou `TEXT.expired` com o texto vazio, e registra o log `nero_proposal_represent_unavailable`.
   - Outro erro: se `hasProposalReply` confirmar a saída, termina; senão relança.
   - **Nunca** chama `supersede` nas pendentes, porque elas já existiam antes do turno (diferente do caminho PROPOSALS).

**R1.6 Textos para o usuário.**
- Novo `TEXT.conflictingReply`: `Não entendi se posso gravar. Confira a proposta que está valendo:`
- Continuam como estão: `representProposal`, `already`, `expired`, `manyPendingWaha`, `retryWaha`.
- O resumo continua terminando com `Responda *sim* para gravar ou me diga o que mudar. Vale por N minutos.` (`action-summary.ts:30`).

**R1.7 Classificador** (`decision-classifier.ts`, INSTRUCTIONS). Acrescentar, sem travessão:
- `A resposta pode ter várias mensagens seguidas, uma por linha. Classifique o conjunto.`
- `CONFIRMAR só quando todas as linhas apenas autorizam gravar (ex.: "1 milhão de sim" e "Sim").`
- `"sim" junto com acréscimo ou mudança na proposta (ex.: "sim" e "inclui também o serviço X") é CORRIGIR. "sim" junto com outro assunto (ex.: "sim" e "quanto vendi hoje?") é OUTRO. "sim" junto com "não" é OUTRO.`

### R2. Pergunta PF/PJ (D10), só prompt

- `prompt.ts:89` passa a ser:

  `- Para cadastrar cliente basta o nome; CPF/CNPJ, telefone e e-mail são opcionais: peça só se o usuário quiser informar. Para alterar, use o cliente/serviço encontrado na busca e mande só os campos que mudam.`

- `prompt.ts:90` passa a ser:

  `- Nunca pergunte se o cliente é pessoa física ou jurídica, em nenhuma situação: o tipo vem do CPF/CNPJ, que é opcional. Se o usuário disser o tipo sem informar CPF/CNPJ, siga sem ele.`

- `prompt.ts:124`: remover a frase "Não pergunte se é pessoa física ou jurídica: o tipo vem do CPF/CNPJ, que é opcional." A regra geral passa a cobrir esse caso.

### R3. Confirmação excessiva (D11), só prompt

- `prompt.ts:62` passa a ser:

  `- Quando faltar informação para uma operação, pergunte de uma vez só o que falta, em poucas palavras. Com os dados mínimos de cada operação, proponha logo: o resumo da proposta é onde o usuário confere e corrige.`

- Nova linha logo depois:

  `- Se o pedido admitir mais de uma leitura e o resumo mostrar a escolhida (por exemplo, "600 em 3 parcelas"), proponha pela leitura mais provável, sem perguntar antes. Pergunte antes só o que falta para a operação ou o que o resumo não mostra.`

- `prompt.ts:63` passa a ser:

  `- Mensagens marcadas como "(mensagem de voz transcrita)" vieram de áudio: nomes, números e valores podem ter sido transcritos errado. Não peça para confirmar grafia, número ou valor antes de propor: use o que entendeu, e o usuário confere no resumo. O e-mail segue a regra própria.`

### R4. Buscas repetidas (D12), só prompt

Nova linha depois de `prompt.ts:88`:

`- Os registros de busca desta conversa ("Busca de clientes ...", "Busca de serviços ...") valem enquanto nada foi gravado depois deles. Não repita uma busca com o mesmo termo; busque de novo só com um termo diferente (por exemplo, grafia corrigida) ou depois de uma gravação.`

### R5. Referência ao que acabou de ser gravado (D13)

**Prompt:** nova linha na seção Conversa:

`- Quando o usuário falar de algo que acabou de ser gravado nesta conversa sem dizer o quê ("atualiza aí", "eu tirei", "cancelei"), consulte primeiro o que foi gravado (por exemplo, consultar_venda do pedido gravado) e diga a situação atual. Não ofereça inativar, alterar ou excluir outra coisa que ele não pediu.`

**Código (`sales-tools.ts`):**
- O enum `situacao` passa a ser `['CONFIRMADAS', 'RASCUNHOS', 'CANCELADAS', 'NAO_CANCELADAS']`, no esquema Zod (:20) e no JSON Schema (:31).
- `SALE_STATUS.NAO_CANCELADAS = 'ALL'` e `SITUATION_TEXT.NAO_CANCELADAS = 'não canceladas'`.
- Acrescentar à descrição:

  `NAO_CANCELADAS traz confirmadas e rascunhos; para ver canceladas use CANCELADAS.`

- **Compatibilidade:** os argumentos antigos gravados em `assistant_actions` são só trilha de leitura e não são reprocessados. Um modelo que ainda mande `TODAS` recebe erro de validação e refaz a chamada.

### R6. Juros e multa (D14) e anexo (D15), só prompt

- Nova linha na seção de vendas:

  `- Juros e multa por atraso não são configurados na venda. Se o usuário citar essas condições num lançamento, diga isso numa frase curta quando for responder e registre a condição, como ele disse, em observacoes de criar_venda: o resumo mostra as observações para ele conferir.`

- Nova linha depois de `prompt.ts:100`:

  `- Se nesta conversa houver arquivo recebido e ainda não anexado e o usuário pedir uma venda ou um rascunho novo, inclua na mesma proposta anexar_arquivo com {"$ref": n} da venda e o número do arquivo: o resumo mostra o anexo para ele conferir.`

### R7. Prompt da confirmação por texto (D6, D7)

- `prompt.ts:86` (ramo `byText`) passa a ser:

  `- Você não confirma propostas. Só o usuário decide, respondendo ao resumo ("sim", "pode", "não", "corrige"...). O sistema trata essas respostas, nunca você. Se a mensagem que chegou até você mostra que o usuário quer gravar a proposta que está aguardando, ou trata de algo que já está nela, responda numa frase curta, sem pedir "sim", e chame reapresentar_proposta: o sistema mostra o resumo de novo logo depois da sua frase. Se a mensagem junta uma resposta afirmativa com outro assunto, responda o assunto e chame reapresentar_proposta. Se junta a afirmativa com uma mudança ou um acréscimo na proposta, prepare uma nova proposta completa com tudo. Nunca escreva comandos nem códigos de confirmação e nunca mencione enquete.`

- `pendingBlock` (`prompt.ts:49-50`): acrescentar às duas variantes:

  `Não chame reapresentar_proposta só para lembrar.`

- O ramo de botões (Meta) fica como está.

## 6. Contratos

### 6.1 `waha-action-command.ts` (funções puras novas)

```ts
export type BurstDecision = { kind: 'VERB'; verb: WahaVerb } | { kind: 'CONFLICT' };
/** Todas as mensagens no vocabulário: mesmo verbo -> VERB; verbos diferentes -> CONFLICT. Alguma fora dele (ou lista vazia): null. */
export function burstDecision(texts: string[]): BurstDecision | null;
/** Citação combinada da rajada: nenhuma -> undefined; todas iguais e utilizáveis -> o ID; divergentes ou alguma null -> null. */
export function burstQuote(quotes: Array<string | null | undefined>): string | null | undefined;
```

`typedDecision` não muda.

### 6.2 `ActionService`

- `typedDecisionCheck(actionId, scope, inbound)`: mesma assinatura e mesmo retorno, com uma mudança só no ramo de citação (D5).
  - Com `inbound.quote !== undefined`, procura entre **todas** as saídas TEXT da ação, filtrando por destinatário, conversa, vínculo, ativação e `assistantActionId = actionId`, a que tem `messageKeyId(providerMessageId)` igual ao ID citado.
  - Nenhuma encontrada: `QUOTE_MISMATCH`.
  - Encontrada mas sem status SENT, DELIVERED ou READ, ou com `occurredAt` anterior ao `sentAt` dela (truncado ao segundo): `NOT_SEEN`.
  - Encontrada e enviada a tempo: `OK`.
  - Sem citação: lógica atual (apresentação vigente + NOT_LAST), inalterada.
- Novo:

  ```ts
  /** D9: a última proposta (toolName propor_operacoes) da conversa e se o último commit de saídas ao destinatário nesta conversa é o eco da decisão dela. */
  lastDecisionEcho(scope: DecisionScope): Promise<{ status: 'EXECUTED' | 'EXPIRED'; actionId: string; companyId: string } | null>;
  ```

  - **Último commit:** as saídas (`whatsapp_outbound_messages`) do destinatário nesta conversa com o maior `created_at`. Linhas da mesma transação têm o mesmo `now()`, e a ordem de entrega fica nos predecessores do outbox, não na tabela. O máximo é comparado no banco, em microssegundos, como o `anchorTime` de `typedDecisionCheck`. Nunca se desempata por `id`.
  - **EXECUTED:** a última proposta tem status EXECUTED e alguma linha do último commit tem `logicalKey` começando por `nero-action:<id>:`.
  - **EXPIRED:** a última proposta venceu (status EXPIRED, ou AWAITING_CONFIRMATION com o prazo esgotado) e alguma linha do último commit tem `assistantActionId = <id>`. Isso vale também quando o commit leva várias apresentações (D7 multiempresa) ou documentos.
  - Filtra por conversa, empresas elegíveis e usuário. Ignora as linhas READ de `assistant_actions`, por isso `latest()` não deve ser reaproveitado aqui.
  - `companyId` acompanha o retorno para a saída levar a empresa da proposta (D11 multiempresa).
  - *Revisado em 12/12/2026 após a revisão da Etapa 2: a versão anterior usava uma única "última saída", que ficava aleatória com várias linhas no mesmo commit.*

### 6.3 `AgentOrchestrator`

- Nova ferramenta de controle, definida ao lado de `propor_operacoes`:

  ```ts
  export const REPRESENT_TOOL_NAME = 'reapresentar_proposta';
  // { type: 'function', name, strict: true, parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
  //   description: 'Mostra de novo ao usuário, logo depois da sua resposta, o resumo da proposta que está aguardando confirmação, para ele responder. Use quando o usuário quer gravar a proposta aguardando ou quando a mensagem trata de algo que já está nela. Não grava nada.' }
  ```

- Oferecida só se `input.pendingSummaries.length > 0` e `anyContext.confirmation === 'TEXT'`.
- Ao ser chamada:
  - `state.representPending = true`;
  - `toolCallCount += 1`;
  - responde `{ ok: true }`;
  - registra o log `nero_represent_requested` com `runId`;
  - sem linha em `assistant_actions` e sem memória.
- `TurnResult` ganha `representPending: boolean`. No resultado PROPOSALS ele sai sempre falso.
- Com `representPending` verdadeiro e sem texto final do modelo, o resultado é `REPLY` com `text: ''`. O NiloService aplica o prefixo (R1.5.3) ou o aviso de expiração. Sem `representPending`, o texto vazio continua virando `EMPTY_REPLY` (`Não consegui montar a resposta. Pode repetir?`), agora exportado pelo orquestrador. *(Acrescentado em 12/12/2026 após a revisão da Etapa 3.)*

### 6.4 `NiloService`

- `handleTurn`: roteamento da R1.1 e da R1.2.
- `handleTypedDecision(last, burst, inbound, link, conversation, eligible, pendings, verb, batchIds)`.
- `classifyReply(last, inbound, link, conversation, eligible, pendings, text)`: o texto é o juntado.
- `correctionNote`: novo texto (R1.4).
- `respond`: reapresentação da R1.5.
- `TEXT.conflictingReply`.
- Logs estruturados, sem conteúdo de mensagem:
  - `nero_burst_decision` `{ conversationId, size, kind: 'VERB' | 'CONFLICT' | 'CLASSIFIER' | 'MODEL', verb? }`;
  - `nero_proposal_represented` `{ conversationId, actionIds, reason: 'MODEL' | 'NOT_LAST' | 'CONFLICT' }`;
  - `nero_decision_echo` `{ conversationId, status }`.

### 6.5 `prompt.ts`

Mudanças da R2 à R7 e `NERO_PROMPT_VERSION` (D16).

### 6.6 `sales-tools.ts`

Conforme a R5.

### 6.7 Banco

Sem mudanças.

## 7. Fluxos

**F1. Rajada afirmativa.**
- Situação: resumo enviado e, depois dele, a rajada `["Sim", "Sim", "Sim", "Sim"]`.
- `burstDecision` dá VERB CONFIRMAR; a checagem dá OK (mais antiga depois do `sentAt`, sem fala posterior).
- `confirmAction` grava uma vez e envia "✅ Pronto! ...". A rajada inteira sai da inbox.

**F2. Rajada mista.**
- `["sim", "não"]`: CONFLICT. Reapresenta com `TEXT.conflictingReply` e nada é gravado.
- `["sim", "e cadastra também o serviço X"]`: o classificador dá CORRIGIR. A proposta é substituída, os dois textos entram no histórico e o modelo propõe a venda + o serviço numa proposta nova.
- `["sim", "quanto vendi hoje?"]`: o classificador dá OUTRO e a rajada vai ao modelo. O modelo responde o valor e chama `reapresentar_proposta`; a saída é "Hoje foram R$ X." + resumo. O próximo "sim" grava.

**F3. Reapresentação pedida pelo modelo.**
- Uma mensagem sobre a proposta chega ao modelo.
- O modelo responde com uma frase e chama `reapresentar_proposta`.
- O sistema envia frase + resumo como apresentação vinculada à ação, que vira a âncora.

**F4. Fallback de NOT_LAST.**
- O modelo respondeu algo depois do resumo, sem reapresentar.
- O "sim" seguinte é recusado por NOT_LAST e o sistema reapresenta (`TEXT.representProposal`).
- O "sim" seguinte grava. São no máximo dois "sim", e nunca há loop.

**F5. Depois da gravação.** Cada "Sim" (ou rajada de "Sim") recebe `TEXT.already`, sem modelo.

**F6. CORRIGIR.**
- "sim, mas o valor é 200" dá CORRIGIR.
- A proposta é substituída, o texto real entra no histórico e o modelo propõe com R$ 200.

**F7. Regressão do incidente, passo a passo.**
1. A proposta P (cliente + venda) é apresentada.
2. Chega "Física", digitada antes de ver P ou logo depois.
   - `burstDecision` dá null, e a checagem do classificador dá NOT_SEEN ou NOT_LAST, então vai ao modelo.
   - O modelo vê P pendente e responde, por exemplo, "Certo, já está considerado." + `reapresentar_proposta`.
   - O sistema envia frase + resumo de P, vinculados a P.
3. Chegam 4 "Sim" numa rajada: VERB CONFIRMAR, checagem OK contra a reapresentação, uma gravação.
4. Chegam mais "Sim": `TEXT.already` em cada um, sem modelo.

Com a R2 em vigor, a pergunta que provocou "Física" nem existiria. O teste da regressão injeta a mensagem atrasada para cobrir a corrida de forma genérica.

## 8. Casos de borda

- **Proposta vence ou é substituída entre a checagem e a confirmação.** `confirmInTransaction` (FOR UPDATE) devolve EXPIRED ou NOT_PENDING, e a resposta é `TEXT.expired` ou `TEXT.stale`.
- **Rajada com uma mensagem antes do `sentAt` e as demais depois.** NOT_SEEN e reapresentação (conservador).
- **Áudio recusado na transcrição.** Sai da rajada com a resposta própria; as demais mensagens seguem.
- **Rajada com mídia.** Nunca decide (D3d).
- **Várias pendentes e o modelo reapresenta.** Todas são reapresentadas num commit. O "sim" seguinte sem citação recebe `manyPendingWaha`.
- **Reapresentação com documentos no mesmo turno.** Os documentos vão depois dos resumos, como no caminho PROPOSALS.
- **No mesmo turno, `reapresentar_proposta` e `encerrar_assunto`.** A reapresentação prevalece e a conversa não é fechada.
- **No mesmo turno, `reapresentar_proposta` e `propor_operacoes`.** Vale a proposta nova.
- **Empresa da pendente deixou de ser elegível.** Fica fora do filtro e de `holdPending`, e não é reapresentada.
- **Retry do job depois do commit da confirmação.** O comportamento atual fica: ALREADY_EXECUTED e chave de saída idempotente.
- **CORRIGIR com origens redigidas no intervalo.** `appendTurn` devolve nulo e o turno termina sem resposta.
- **"sim" depois de `TEXT.expired`.** Vai ao modelo, que prepara a proposta de novo.
- **Último commit com várias linhas** (duas apresentações D7, ou apresentação + documentos): o eco considera todas as linhas desse commit, sem desempate por `id`.

## 9. Segurança

- O modelo nunca muda o estado de uma proposta. `reapresentar_proposta` só reexibe o `summaryText` gerado pelo servidor; o texto do modelo é prefixo.
- Uma chamada indevida, inclusive induzida por dados de terceiros, só repete o resumo e não grava nada.
- O classificador só vê o texto do usuário, como dado, sem ferramentas. A falha dele dá `null` e nunca grava.
- O escopo da decisão não muda: conexão, ativação, vínculo, destinatário, conversa, empresas elegíveis e usuário (`DecisionScope`).
- A citação ampliada (D5) só aceita saídas da mesma ação, no mesmo escopo, já enviadas antes da mensagem.
- Os logs levam IDs, contagens e verbos, nunca o conteúdo das mensagens.

## 10. Critérios de aceite

1. Uma rajada de 4 "Sim" depois do resumo grava uma única vez, sem chamar o modelo nem o classificador.
2. "sim" + "não" não grava e reapresenta com `Não entendi se posso gravar. Confira a proposta que está valendo:`.
3. "1 milhão de sim" + "Sim" chama o classificador uma vez, com o texto juntado por quebra de linha, e grava com CONFIRMAR.
4. Uma rajada cuja mensagem mais antiga é anterior ao envio do resumo não grava e reapresenta.
5. "sim, mas o valor é 200" classificado como CORRIGIR deixa a ação SUPERSEDED e coloca o texto real no histórico, sem a frase fixa.
6. Com proposta pendente, o modelo chamando `reapresentar_proposta` gera uma saída TEXT com `assistantActionId` da proposta, contendo o texto do modelo e o resumo. O "sim" seguinte grava.
7. A regressão F7 grava no primeiro "sim" (ou na primeira rajada) depois da reapresentação.
8. Com a proposta pendente, uma pergunta do Nero depois do resumo (sem reapresentação) faz o "sim" seguinte ser recusado e reapresentado, como hoje.
9. Depois de uma reapresentação, citar a apresentação original grava.
10. Com duas pendentes, uma rajada "sim" + "sim" sem citação recebe `manyPendingWaha` e nada é gravado.
11. "Sim" depois de gravado recebe `Isso já foi gravado. ✅` sem chamar o modelo, também no segundo e no terceiro "Sim".
12. "Sim" depois de vencida recebe `Essa proposta expirou. Quer que eu prepare de novo?` sem chamar o modelo.
13. Prompt:
    - não contém "pessoa física ou jurídica" fora da regra de nunca perguntar;
    - não contém a instrução de pedir "sim" sem reapresentar;
    - contém as regras da R3 à R7;
    - não contém travessão;
    - tem a versão nova.
14. `reapresentar_proposta` só aparece na lista de ferramentas com pendente e confirmação por texto.
15. `consultar_vendas` aceita `NAO_CANCELADAS` (mapeado para ALL) e recusa `TODAS`.
16. Avaliação live: nos cenários da seção 11.4, o Nero não pergunta PF/PJ, propõe sem confirmar grafia de áudio, não repete busca com o mesmo termo e classifica as rajadas mistas sem CONFIRMAR.

## 11. Estratégia de testes

### 11.1 Unitários (`tests/nero-text-confirmation.test.ts`)

- `burstDecision`:
  - um item: equivale a `typedDecision`;
  - homogênea: VERB;
  - verbos diferentes: CONFLICT;
  - alguma fora do vocabulário: null;
  - lista vazia: null.
- `burstQuote`: nenhuma, iguais, divergentes, alguma null.
- Classificador: as INSTRUCTIONS contêm as regras de várias linhas. O falso recebe o texto juntado.
- Prompt (`buildInstructions`):
  - critérios 13 e 14;
  - a regra PF/PJ aparece nas duas variantes (texto e botões).
- Os testes de travessão (`nero-no-dash.test.ts`) e de versão (`nero-multicompany.test.ts:337`) passam com a versão nova.

### 11.2 Integração com banco real (`tests/nero-multicompany.test.ts`)

Usar o bloco "resposta livre a uma proposta" e um novo `describe('rajada')`, com `kit.inbox(text, { providerOccurredAt })` e `markSent`. Casos:
- Critérios 1 a 12.
- Atualizar o teste da linha 1229 para conferir o texto real no histórico.
- Isolamento: `tests/nero-company-isolation.test.ts:319` com `NAO_CANCELADAS`.

### 11.3 Concorrência

- Duas rajadas "sim" do mesmo remetente processadas em paralelo (`Promise.all` de `processInboxEvent`): uma execução só (a ação fica EXECUTED uma vez e uma única venda é criada).
- A outra rajada recebe `TEXT.already` ou fica na mesma rajada, conforme a ordem do lock.
- Seguir o padrão de `tests/nero-sales-concurrency.test.ts`.

### 11.4 Live (`NERO_LIVE_EVAL=1`, em `tests/nero-sales-eval.live.test.ts` ou num arquivo novo no mesmo padrão)

- Cliente com nome de pessoa e cliente com nome ambíguo: proposta sem perguntar PF/PJ.
- Áudio com nome e "600 em 3 parcelas, cartão, todo dia 10": proposta direta (no máximo uma pergunta, só sobre o que falta).
- Dois turnos sobre o mesmo cliente inexistente: `buscar_clientes` com o mesmo termo só uma vez.
- "eu cancelei a venda, atualiza aí", logo depois de uma gravação: `consultar_venda` do pedido gravado.
- Venda com juros e multa citados: proposta com `observacoes`.
- Foto recebida e depois pedido de venda: proposta com `anexar_arquivo` `$ref`.
- Pendente + "quero gravar" ou "sim" + outro assunto: o modelo chama `reapresentar_proposta`.
- Classificador real com "sim\ninclui também o serviço X", "sim\nquanto vendi hoje?" e "sim\nnão": nenhum deles dá CONFIRMAR.

### 11.5 Roteiro manual (WAHA de dev)

1. Pedir um cadastro + venda. Conferir que sai uma proposta sem pergunta PF/PJ.
2. Antes de responder, mandar uma mensagem sobre um dado da proposta. Conferir a frase + o resumo reapresentado.
3. Mandar 3 "sim" seguidos rapidamente. Conferir uma gravação e um "✅ Pronto!".
4. Mandar mais 2 "sim". Conferir `Isso já foi gravado. ✅` em cada um.
5. Nova proposta: mandar "sim" e "não" juntos. Conferir a reapresentação com o texto da D2-T1.
6. Nova proposta: mandar "sim" e "inclui também o serviço X". Conferir a proposta nova com o serviço.
7. Nova proposta: perguntar outra coisa, depois citar o resumo original com "sim". Conferir que grava.
8. Nova proposta: esperar vencer e mandar "sim". Conferir o texto de expiração.

**Comando:** `cd backend && npx vitest run tests/nero-text-confirmation.test.ts tests/nero-multicompany.test.ts tests/nero-company-isolation.test.ts tests/nero-no-dash.test.ts`. Depois, a suíte completa com `npm test`.

## 12. Riscos

- **R1. O classificador marca CONFIRMAR numa rajada com complemento.** Grava sem o complemento.
  - Mitigação: as instruções da R1.7 e o critério 16.
  - Se a avaliação falhar, a alternativa é classificar cada mensagem fora do vocabulário em separado e só gravar com todas CONFIRMAR (mais chamadas). Fica registrada aqui, sem implementar.
- **R2. O modelo não chama `reapresentar_proposta` quando deveria.** O comportamento cai na F4 (dois "sim"), sem gravação indevida.
- **R3. O modelo reapresenta demais.** Repete um resumo de até 1024 caracteres. Mitigação: a D7 no prompt e a frase "Não chame só para lembrar".
- **R4. Propor mais cedo (D11) gera mais correções a partir do resumo.** É o efeito esperado pelo Pedro; o resumo é a conferência.
- **R5. Anexo incluído na venda errada (D15).** Mitigação: o anexo aparece no resumo, e o usuário corrige antes de gravar.
- **R6. O rename de `TODAS` muda o contrato da ferramenta.** Mitigação: a validação recusa e o modelo refaz; os testes cobrem.

## 13. Fora do escopo

- **Item 6, exclusão de conta pelo Nero:** pendência. O Pedro vai adicionar ainda. Hoje o Nero diz que "deve ser feito no GestãoNF", mas não existe tela para isso.
- **7c** (proposta recusada por `servico_id` inválido e refeita no mesmo turno): sem ação, porque o modelo se corrigiu.
- Aviso de clientes ou serviços parecidos no ensaio de `criar_cliente`/`criar_servico` (hoje só `criar_proposta` avisa, `proposal-operations.ts:143`).
- Mídia recusada às 03:30:15 do incidente.
- Mudanças na confirmação por botões (Meta).
- Atualização da nota do Nero no Obsidian.

## 14. Suposições

- O "sim" que gerou a reapresentação das 03:37:41 foi digitado e não aparece no histórico, porque o caminho de decisão não grava a fala do usuário. É uma inferência pelo fluxo.
- O horário do provedor (`providerOccurredAt`) das mensagens WAHA tem precisão de segundo, como já é tratado em `typedDecisionCheck`.
- A rajada continua sendo formada por `collectBurst` como hoje: mensagens não processadas do mesmo remetente, sob o advisory lock.
