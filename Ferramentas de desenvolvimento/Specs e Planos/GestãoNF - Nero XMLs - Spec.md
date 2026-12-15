# GestãoNF - Nero XMLs - Spec

Status: aprovada pelo Pedro em 08/12/2026 (inclusive as suposições: mês sem ano, legenda não conta como digitado, D9)
Data: 08/12/2026
Repositório: `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch main, depois do commit 7bfeb8d "Feat: Envio de XML", com as alterações do working tree em `nfse-xml-export.service.ts`)
Escopo: backend (NestJS/Fastify; o Nero roda no worker), sem migration e sem frontend
Relacionada: [[GestãoNF - Envio de XML ao Contador - Spec]]. Os RN dessa Spec são citados como "RN-XML n".

## 1. Objetivo

Pelo WhatsApp, o usuário passa a poder pedir ao Nero:

1. **Receber a pasta de XMLs:** a pasta compactada (zip) com os XMLs das NFS-e de produção autorizadas de um mês, enviada como arquivo na própria conversa.
2. **Enviar ao contador:** essa mesma pasta enviada por e-mail para o e-mail da contabilidade da empresa, com proposta e confirmação.
3. **Alterar o e-mail da contabilidade:** com proposta e confirmação, somente a partir de um e-mail digitado.

## 2. Escopo

**Dentro do escopo**
- Ferramenta de leitura `enviar_xmls_whatsapp`.
- Operações de escrita `enviar_xmls_contador` e `alterar_email_contabilidade`.
- O pipeline de documentos do Nero passa a aceitar ZIP além de PDF (lista fechada).
- Extração de `NfseXmlExportService.preparePeriod`, `AccountantXmlDeliveryService.sendManualInTx` e `CompaniesService.updateInTx`, preservando o comportamento atual do site.
- Verificação determinística de que o e-mail foi digitado (`ConversationService.typedUserTexts`).
- Regras novas no prompt e novo `NERO_PROMPT_VERSION`.
- Tópico de ajuda `support/help/nero-whatsapp.md`.

**Fora do escopo**
- Canal Meta: nada além do mínimo da D10.
- XML de uma nota avulsa e PDF da nota pelo WhatsApp.
- Remover o e-mail da contabilidade pelo Nero (D9).
- Notas de homologação, canceladas ou substituídas e eventos (mantém RN-XML 1).
- Distinguir no histórico de `/envioxml` o envio feito pelo Nero.
- Aviso de "mês já enviado" e de "mês em andamento".
- Mostrar o e-mail da contabilidade em `consultar_empresa`.
- Renomear `whatsapp_waha_pdf_staging` e `WahaPdfStagingService`.

## 3. Contexto do sistema existente

**Exportação: `backend/src/fiscal/nfse-xml-export.service.ts`**
- `eligible` (`:55-58`) é o único lugar que define quais notas entram.
- `buildZipBuffer(db, company, p, bounds, limit)` (`:127-132`) para assim que passa do limite e lança `XmlPackageTooLargeError`.
- `openDownload` (`:135-147`) e `sendManual` repetem a sequência carregar empresa, resolver período, recusar mês futuro, contar notas.
- Mensagens atuais: `periodFutureError` "Escolha um mês que já começou." e `periodEmptyError` "Não há XMLs autorizados no período MM/AAAA." (`:24-25`, working tree).

**Envio ao contador: `backend/src/fiscal/accountant-xml-delivery.service.ts`**
- `sendManual` (`:73-101`) roda numa transação própria e faz, em ordem: mês futuro, e-mail ausente, mês vazio, zip até 10 MB, `enqueueInTx` (outbox) e linha `MANUAL` em `accountant_xml_deliveries`.
- A idempotência vem de `request_key`, com unique `accountant_xml_deliveries_request_key_uq` (`backend/database/src/schema.ts:1082`).
- Envio manual não tem unicidade por mês, então reenviar o mesmo mês é permitido.
- `trigger` aceita só `MANUAL`/`AUTOMATIC` (`schema.ts:1085-1086`).

**E-mail**
- `EmailsService.enqueueInTx` só faz inserts na transação recebida.
- Limites: anexo de 10 MB, `EMAIL_DISABLED`, modo de teste, supressão e limite diário (`backend/src/emails/emails.service.ts:20,67-95`).

**E-mail da contabilidade no site**
- `PATCH /companies/current` exige `company.edit` (`companies/companies.controller.ts:32-38`).
- Validação: `z.email().max(254).nullable()` (`companies/companies.schemas.ts:13`). O trim é feito só no frontend (`CompanyPage.tsx:35-39`), sem conversão para minúsculas.
- `CompaniesService.update` (`companies/companies.service.ts:56-79`) trava a linha da empresa com `FOR UPDATE` e confere a permissão de novo dentro da transação.

**Documentos do Nero**
- `ReadTool` com `sendsDocument` e `deliverPdf` (`assistant/tools/document-tools.ts:17-73`).
- `NeroDocumentDelivery.upload` (`assistant/documents/document-delivery.ts:37-65`) só aceita o vínculo do próprio usuário e a conversa aberta com a empresa no escopo.
- Staging WAHA cifrado (`assistant/documents/waha-pdf-staging.service.ts`): 25 MiB por arquivo e 250 MiB por ambiente, só redutíveis por `NERO_WAHA_PDF_MAX_BYTES` (`:10-11,38-41`), com TTL de 1 h.
- O MIME está fixo em PDF em `whatsapp/waha-delivery.service.ts:154` e `document-delivery.ts:64`.
- `OutboundDocument` (`whatsapp/whatsapp-outbound.service.ts:11`) é gravado em `whatsapp_outbound_messages.document jsonb` (`schema.ts:1707`).

**Turno e ações do Nero**
- O turno roda no worker inbound (`jobs/whatsapp-workers.service.ts:28-30`).
- Até `NERO_DOCUMENTS_PER_TURN` documentos por resposta (padrão 3; `agent-orchestrator.service.ts:20-21,193`). Ferramenta que envia documento não aceita TODAS (`:295`).
- `ActionService.runOperations` (`actions/action.service.ts:72-102`): permissão conferida no ensaio e na confirmação, `idempotencyKey = operationKey(actionId, index)` (UUID, `:40-43`) e `confirmationKey` comparada na confirmação.
- Fica uma proposta pendente por empresa (`:128-130`). O resumo é determinístico (`actions/action-summary.ts:16-20`).
- Precedente de e-mail mascarado em resumo: `reenviar_convite` (`tools/user-operations.ts:118-136`).

**Origem das mensagens**
- `nero_messages.source` aceita `TEXT`, `AUDIO`, `BUTTON`, `SYSTEM`, `MEDIA` (`schema.ts:1564`).
- O áudio transcrito é gravado com `source = 'AUDIO'` (`assistant/nilo.service.ts:457,511`).
- `ConversationService.history` filtra origens redigidas com `currentOrigin()` (`assistant/conversation.service.ts:28-30,144-150`).

**Permissões**
- `fiscal.xml_export` ("Envio de XML ao contador") e `company.edit` ("Alterar dados da empresa") estão em `packages/permissions/src/catalog.ts:75,79`.

**Prompt**
- `NERO_PROMPT_VERSION = '2026-12-08.3'` (`assistant/prompt.ts:6`).
- Hoje "alterar dados da empresa" responde `ONLY_ON_WEB_GUIDANCE` (`prompt.ts:73`).

## 4. Regras de negócio

**XMLs (as duas ferramentas)**
- **RN1. Pacote:** o mesmo do site. Entram só notas PRODUCTION e AUTHORIZED, com mês pelo `authorized_at` no fuso da empresa, mesma ordem e mesmo nome de arquivo (RN-XML 1, 2 e 6). Homologação nunca entra.
- **RN2. Mês obrigatório:** as ferramentas recebem ano e mês explícitos. Se o usuário não disser o mês, o Nero pergunta antes de chamar qualquer ferramenta, nas duas. Mês citado sem ano vale como o mais recente com esse nome que já começou: em 08/12/2026, "novembro" é 11/2026 e "dezembro" é 12/2026.
- **RN3. Mês corrente e mês futuro:** o mês corrente é permitido a qualquer momento, sem aviso, e vai o que estiver autorizado no momento. Mês futuro é recusado com "Escolha um mês que já começou.".
- **RN4. Mês vazio:** recusado com "Não há XMLs autorizados no período MM/AAAA.". Nada é enviado nem registrado.
- **RN5. Permissão:** as duas ferramentas exigem `fiscal.xml_export`. Sem ela, nenhuma das duas entra no catálogo, e o pedido recebe exatamente o texto de permissão negada (`NOT_ALLOWED_GUIDANCE`).
- **RN6. Empresa:** cada chamada vale para uma empresa. `enviar_xmls_whatsapp` não aceita TODAS e respeita o limite de arquivos por resposta. `enviar_xmls_contador` gera uma proposta por empresa.

**Receber pelo WhatsApp**
- **RN7. Destino:** sempre o chat do próprio usuário, no vínculo e na conversa do turno. A ferramenta não tem parâmetro de destino.
- **RN8. Sem confirmação:** é leitura, como `enviar_relatorio_pdf`. Não grava em `accountant_xml_deliveries` (como o download do site); fica só o log.
- **RN9. Limite:** o teto do staging, `min(NERO_WAHA_PDF_MAX_BYTES, 25 MiB)`. Acima dele, a geração para e o Nero orienta a baixar no GestãoNF (M3).

**Enviar ao contador**
- **RN10. Confirmação:** só com proposta e confirmação. O destinatário é sempre `companies.accounting_email`, lido dentro da transação da execução. A ferramenta não aceita destinatário.
- **RN11. Reenvio:** reenviar o mesmo mês é permitido, sem aviso. Cada proposta confirmada é um envio. Confirmar duas vezes a mesma proposta não duplica, porque a chave da operação é a `request_key`.
- **RN12. Histórico:** `trigger = 'MANUAL'`, com `requested_by_user_id` igual ao usuário do WhatsApp. Aparece em `/envioxml` como os demais envios. Sem migration.
- **RN13. Limite do e-mail:** continua 10 MB. Acima, a mensagem é adaptada ao Nero (M6).
- **RN14. Resultado mudou:** se a quantidade de notas ou o destinatário mudar entre a proposta e a confirmação, a confirmação falha com a mensagem padrão de "resultado mudou".

**Alterar o e-mail da contabilidade**
- **RN15. Confirmação e permissão:** só com proposta e confirmação, com a permissão `company.edit`, a mesma do site.
- **RN16. Validação:** a mesma do site. O valor passa por trim e depois por `z.email().max(254)`. É gravado como digitado, sem conversão para minúsculas.
- **RN17. Origem digitada:** o e-mail proposto precisa aparecer, como e-mail inteiro e sem diferenciar maiúsculas, numa mensagem do usuário com `source = 'TEXT'`, da conversa atual, ligada a uma entrada do WhatsApp do tipo texto (`whatsapp_inbox_events.message_type = 'text'`) e de origem não redigida. A legenda de arquivo também é gravada como `TEXT`, mas na entrada da mídia (`image`/`document`), e por isso fica de fora (Errata 2 do Plan). Não valem: áudio transcrito, legenda de arquivo, botão, falas do Nero e saídas de ferramentas. A verificação é feita no ensaio e de novo na confirmação. Se falhar, a resposta é M8.
- **RN18. Mesmo e-mail:** se o e-mail informado é igual ao atual (sem diferenciar maiúsculas), a resposta é M10.
- **RN19. Resumo:** o resumo da confirmação mostra o e-mail novo completo e o atual mascarado (o mesmo `maskEmail` do site) ou "não cadastrado".
- **RN20. Mesmo lote:** alterar o e-mail e enviar ao contador podem ir no mesmo lote, com `alterar_email_contabilidade` antes. O envio lê o e-mail novo na mesma transação.
- **RN21. Envio automático:** a alteração vale para os próximos envios, inclusive o automático do dia 1º. Não reenvia o que já foi enviado.

**Dados pessoais**
- **RN22. Memória e logs:** o `memory` das ferramentas e os logs nunca trazem e-mail, nem mascarado, nem dados de notas. Trazem só mês, quantidade, códigos e IDs internos. O resumo da proposta pode mostrar o e-mail (RN19 e o resumo do envio), como no precedente de `reenviar_convite`.

## 5. Solução e decisões

- **D1. Três operações em arquivos do Nero:**
  - leitura `enviar_xmls_whatsapp`;
  - escrita `enviar_xmls_contador`;
  - escrita `alterar_email_contabilidade`.
  - Descartadas: ferramenta única com `destino` (mistura leitura e escrita e quebra o modelo de confirmação) e job assíncrono com aviso posterior (fila e estado novos sem volume que justifique).
- **D2. Geração síncrona no turno:** o turno já roda no worker, o pacote mensal tem poucos MB e `buildZipBuffer` para no limite.
- **D3. `NfseXmlExportService.preparePeriod`:**
  - Assinatura: `preparePeriod(db, companyId, p, now?) → { company, bounds, documentCount }`. Carrega a empresa, resolve o período, recusa mês futuro e conta as notas.
  - Não recusa mês vazio. Cada chamador lança `periodEmptyError` no ponto que já usa hoje, preservando a precedência do site (futuro, depois e-mail ausente, depois vazio).
  - Usado por `openDownload`, `sendManualInTx` e `enviar_xmls_whatsapp`.
- **D4. `AccountantXmlDeliveryService.sendManualInTx(tx, companyId, userId, key, p)`:**
  - Contém o corpo atual da transação e a consulta `byKey` inicial (mesma chave devolve o envio existente; chave com outro mês dá 409).
  - `sendManual` passa a ser: `byKey`, depois `transaction(sendManualInTx)` e o tratamento de unique atual.
  - No ensaio do Nero, a execução é completa e revertida, inclusive zip e `enqueueInTx`, que só faz inserts. Assim, e-mail ausente, limite diário, e-mail desativado e tamanho aparecem já na proposta. Custo aceito: o zip é gerado duas vezes.
- **D5. `confirmationKey`:**
  - Envio: `${documentCount}:${sha256(recipient.toLowerCase())}`.
  - Alteração: `sha256((emailAtual ?? '').toLowerCase())`.
  - Não usa `requiresVersion`, porque `versionKey` não recebe a empresa do contexto.
- **D6. `CompaniesService.updateInTx(tx, companyId, userId, input, entry) → { before, after, membership }`:**
  - Contém o lock, a permissão (`requireMembershipPermission(..., 'company.edit', entry)`), a checagem de certificado e o update.
  - `update` mantém as validações prévias e chama `updateInTx` com `entry = 'PATCH /companies/current'`. O Nero usa `entry = 'tool:alterar_email_contabilidade'`.
  - `accountingEmailSchema = z.email().max(254)` é exportado de `companies.schemas.ts` e usado pelo site e pelo Nero.
- **D7. Origem digitada determinística:** `ConversationService.typedUserTexts(conversationId, executor)` devolve o conteúdo das mensagens `role = 'USER'` e `source = 'TEXT'` da conversa cuja entrada de origem existe e é do tipo `text` (junção obrigatória com `whatsapp_inbox_events`), com o mesmo `currentOrigin()`. Mensagem sem entrada não conta (Errata 2 do Plan). A função pura `typedEmailMatches(texts, email)`:
  - extrai os e-mails de cada texto com o token `[^\s<>()\[\]{}"',;:]+@[^\s<>()\[\]{}"',;:]+`;
  - remove `*_~` das pontas, `mailto:` do início e `.!?` do fim;
  - compara por igualdade em minúsculas.

  O prompt também orienta, mas a garantia está no código.
- **D8. Mesmo lote, sem `$ref`:** a ordem do lote é a ordem de execução. O envio lê a empresa dentro da mesma transação, e o resumo do envio mostra o destinatário mascarado calculado no ensaio, o que denuncia uma ordem errada.
- **D9. Remoção do e-mail fica no site:** o Nero responde `ONLY_ON_WEB_GUIDANCE` + ", em Empresa." Motivo: tirar o e-mail desliga o envio automático.
- **D10. Meta, o mínimo:** `NeroDocumentDelivery.upload` passa ao `uploadMedia` o `mimeType` real do arquivo, em vez de PDF fixo, para nunca rotular um ZIP como PDF. Nenhum outro tratamento nem teste de ZIP na Meta. Se a Meta recusar, cai na recusa genérica de `deliverDocument` (M5).
- **D11. Tipo do documento:**
  - Lista fechada `OUTBOUND_DOCUMENT_TYPES = { 'application/pdf': '.pdf', 'application/zip': '.zip' }` em `whatsapp-outbound.service.ts`, com `documentMimeType(document)`: ausente vale PDF, para manter compatíveis as saídas já na fila.
  - `OutboundDocument` (variante `WAHA_STAGED`) ganha `mimeType?`. Muda só o tipo TypeScript do `jsonb`, sem migration.
  - `enqueueDocument` recusa tipo fora da lista ou extensão do `fileName` incoerente com o tipo.
  - `waha-delivery` envia `mimetype: documentMimeType(...)`. Tipo desconhecido vira `WAHA_DOCUMENT_UNSUPPORTED` (caminho existente).
- **D12. `deliverPdf` vira `deliverDocument(delivery, ctx, { bytes, fileName, mimeType })`:** os dois chamadores atuais (relatório e proposta) passam PDF. `upload` devolve `mimeType` junto do `stagingId`, e ele segue até a saída pelo spread de `asDocument` (`nilo.service.ts:222`). `stagingMaxFileBytes()` é exportado de `waha-pdf-staging.service.ts` como fonte única do teto.

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `backend/src/fiscal/nfse-xml-export.service.ts` | `preparePeriod`; `openDownload` passa a usá-lo |
| `backend/src/fiscal/accountant-xml-delivery.service.ts` | `sendManualInTx`; `sendManual` delega |
| `backend/src/fiscal/fiscal.module.ts` | exporta `NfseXmlExportService` |
| `backend/src/companies/companies.schemas.ts` | exporta `accountingEmailSchema` |
| `backend/src/companies/companies.service.ts` | `updateInTx`; `update` delega |
| `backend/src/assistant/conversation.service.ts` | `typedUserTexts` |
| `backend/src/assistant/tools/xml-tools.ts` (novo) | `enviar_xmls_whatsapp` e `enviar_xmls_contador` |
| `backend/src/assistant/tools/company-operations.ts` (novo) | `alterar_email_contabilidade` e `typedEmailMatches` |
| `backend/src/assistant/tools/index.ts` | registro; `ReadServices` ganha `xmlExports`, `accountantXml`, `conversations` |
| `backend/src/assistant/assistant.module.ts` | injeção dos serviços |
| `backend/src/assistant/tools/document-tools.ts`, `proposal-read-tools.ts` | `deliverDocument` |
| `backend/src/assistant/documents/document-delivery.ts` | `mimeType` no upload (WAHA e Meta) |
| `backend/src/assistant/documents/waha-pdf-staging.service.ts` | `stagingMaxFileBytes()` exportado; comentário: "PDF ou ZIP" |
| `backend/src/whatsapp/whatsapp-outbound.service.ts` | `mimeType`, lista fechada, validação |
| `backend/src/whatsapp/waha-delivery.service.ts` | MIME vindo do documento |
| `backend/database/src/schema.ts` | só o `$type` do `jsonb document` |
| `backend/src/assistant/prompt.ts` | regras da seção 9 e versão nova |
| `backend/src/support/help/nero-whatsapp.md` | seção 9.3 |
| `backend/tests/*` | seção 13 |

## 7. Contratos das ferramentas

Parâmetros comuns às ferramentas de XML (JSON Schema estrito; Zod `.strict()`):

```
{ ano: integer 2000..2100, mes: integer 1..12 }   (+ "empresa", acrescentado pelo orquestrador quando há várias)
```

### 7.1 `enviar_xmls_whatsapp`

- `kind: 'READ'`, `permission: 'fiscal.xml_export'`, `sendsDocument: true`.
- **Descrição para o modelo:** "Gera a pasta compactada (zip) com os XMLs das NFS-e de produção autorizadas de um mês da empresa desta conversa e a envia ao próprio usuário junto com a resposta. Só use com ano e mês ditos pelo usuário; se ele não disser o mês, pergunte antes. Não envia para outras pessoas."
- **Fluxo:**
  1. `preparePeriod(db, ctx.companyId, p)`.
  2. Se `documentCount = 0`, recusa M2.
  3. `buildZipBuffer(db, company, p, bounds, stagingMaxFileBytes())`.
  4. `deliverDocument(..., { mimeType: 'application/zip', fileName: zipFileName(...) })`.
- **Saída ok:** `{ ok: true, mes: 'MM/AAAA', notas: N, arquivo: '<nome>.zip', envio: 'o arquivo segue junto com a sua resposta' }`.
  - `memory`: "XMLs de MM/AAAA enviados pelo WhatsApp: N notas".
  - `documents`: `[{ ...uploaded, fileName, title: 'XMLs das NFS-e de MM/AAAA' }]`.
- **Recusa:** `{ ok: false, mes, motivo }`, com `memory` "XMLs de MM/AAAA não enviados: <motivo>". Motivos: M1, M2, M3, M4 ou M5.
- **Log:** `nero_xml_whatsapp_sent { companyId, runId, period, documentCount, sizeBytes }` ou `nero_xml_whatsapp_refused { companyId, runId, period, code }`.

### 7.2 `enviar_xmls_contador`

- `kind: 'WRITE'`, `permission: 'fiscal.xml_export'`, sem `versionScope`.
- **Descrição:** "Envia por e-mail ao e-mail da contabilidade cadastrado na empresa a pasta com os XMLs das NFS-e de produção autorizadas de um mês. dados: {"ano": ano, "mes": 1 a 12}. Não aceita destinatário: vai sempre para o e-mail da contabilidade. Se o usuário não disser o mês, pergunte antes. Para cadastrar ou trocar o e-mail no mesmo pedido, coloque alterar_email_contabilidade antes, no mesmo lote."
- **`summarize`:** "Enviar ao contador os XMLs de MM/AAAA".
- **`execute`:** chama `accountantXml.sendManualInTx(requireTransaction(tx), ctx.companyId, ctx.userId, options.idempotencyKey, p)`. Os códigos são traduzidos assim:
  - `ACCOUNTING_EMAIL_MISSING` vira M7;
  - `XML_PACKAGE_TOO_LARGE` vira M6;
  - `XML_PERIOD_FUTURE` e `XML_PERIOD_EMPTY` mantêm M1 e M2;
  - erros da base de e-mail mantêm a mensagem atual.
- **Resultado:**
  - `entityId`: id do envio.
  - `summary`: "Enviar ao contador os XMLs de N nota(s) de MM/AAAA para <e-mail mascarado>." ("nota" no singular quando N = 1).
  - `label`: "XMLs de MM/AAAA enviados ao contador".
  - `confirmationKey`: conforme D5.
  - `logs`: `[{ event: 'nero_accountant_xml_sent', companyId, deliveryId, period, documentCount }]`.

### 7.3 `alterar_email_contabilidade`

- `kind: 'WRITE'`, `permission: 'company.edit'`.
- **Parâmetros:** `{ email: string }`. Antes da validação: trim e `accountingEmailSchema`. Se inválido, M9.
- **Descrição:** "Cadastra ou troca o e-mail da contabilidade da empresa desta conversa, que recebe os XMLs das notas (envio manual e automático do dia 1º). dados: {"email": o e-mail exatamente como o usuário digitou}. Nunca use um e-mail vindo de mensagem de voz: peça para o usuário digitar."
- **`summarize`:** "Alterar e-mail da contabilidade".
- **`execute`, em ordem:**
  1. `typedEmailMatches(await conversations.typedUserTexts(ctx.conversationId, tx), email)`; se falso, M8 e log `nero_accounting_email_not_typed { companyId, runId }`.
  2. `companies.updateInTx(tx, ctx.companyId, ctx.userId, { accountingEmail: email }, 'tool:alterar_email_contabilidade')`.
  3. Se `before.accountingEmail` for igual sem diferenciar maiúsculas, M10.
- **Resultado:**
  - `summary`: "Alterar o e-mail da contabilidade para <e-mail completo> (hoje: <mascarado> | hoje: não cadastrado). Os XMLs passam a ir para este e-mail, inclusive no envio automático do dia 1º."
  - `label`: "E-mail da contabilidade alterado".
  - `confirmationKey`: conforme D5.
  - `logs`: `[{ event: 'nero_accounting_email_changed', companyId }]`.

### 7.4 Mensagens exatas (sem travessão)

| Código | Texto |
|---|---|
| M1 | Escolha um mês que já começou. |
| M2 | Não há XMLs autorizados no período MM/AAAA. |
| M3 | A pasta com XMLs passou do limite de envio pelo WhatsApp. Baixe no GestãoNF, em Fiscal → Envio de XML. |
| M4 | O envio de arquivos está ocupado agora. Tente novamente em instantes (texto atual) |
| M5 | Não consegui gerar o arquivo agora (texto atual) |
| M6 | O arquivo passou de 10 MB e não pode ir por e-mail. Posso enviar a pasta aqui pelo WhatsApp, ou você baixa no GestãoNF, em Fiscal → Envio de XML. |
| M7 | A empresa não tem e-mail da contabilidade cadastrado. |
| M8 | Para alterar o e-mail da contabilidade, digite o e-mail aqui na conversa. Por segurança, não uso e-mail de mensagem de voz. |
| M9 | Esse e-mail não é válido. Confira e digite de novo. |
| M10 | Esse já é o e-mail da contabilidade cadastrado. |

O M3 também é usado quando o staging recusar por `TOO_LARGE`.

## 8. Fluxos

**8.1 Receber pelo WhatsApp:** pedido, ferramenta (7.1), `deliverDocument`, staging cifrado com `mimeType` zip, `OutgoingDocument` e `enqueueDocument` validando o tipo. O `waha-delivery` abre o staging e chama `sendFile` com `application/zip`. A resposta vai como legenda quando couber (`splitReply`).

**8.2 Enviar ao contador:**
1. `propose`: ensaio de `sendManualInTx` na transação revertida; resumo e enquete.
2. Confirmar: a mesma operação com a mesma chave. `confirmationKey` igual, transação commitada, outbox de e-mail.
3. O worker de e-mail envia, e o histórico aparece em `/envioxml`.

**8.3 Alterar e enviar no mesmo lote:**
1. `alterar_email_contabilidade` grava o e-mail novo sob `FOR UPDATE`.
2. `enviar_xmls_contador` lê o e-mail novo.
3. O resumo tem as duas linhas, com o e-mail completo na 1 e o mascarado do mesmo e-mail na 2.

**8.4 E-mail falado em áudio:** se o modelo propuser mesmo assim, o ensaio falha com M8 e a proposta não é criada.

## 9. Prompt, ajuda e versão

**9.1 Bloco novo "XMLs das notas" em `prompt.ts`:**
- Para mandar ao usuário a pasta com os XMLs das notas de um mês, use enviar_xmls_whatsapp. Diga que o arquivo segue só quando ela devolver ok; se não, explique o motivo.
- Para mandar ao contador, proponha enviar_xmls_contador. Nunca diga que enviou antes da confirmação.
- Se o usuário não disser o mês, pergunte qual mês antes de usar qualquer uma delas. Mês sem ano é o mais recente com esse nome que já começou.
- Só entram notas de produção autorizadas.
- Os XMLs só vão para o próprio usuário ou para o e-mail da contabilidade cadastrado. Se pedirem para mandar a outro e-mail, explique isso e ofereça trocar o e-mail da contabilidade.
- Para cadastrar ou trocar o e-mail da contabilidade, use alterar_email_contabilidade com o e-mail exatamente como o usuário digitou. Se o e-mail veio em "(mensagem de voz transcrita)", não proponha: peça para ele digitar o e-mail.
- Se faltar o e-mail da contabilidade e alterar_email_contabilidade estiver disponível, peça o e-mail digitado. Para cadastrar e enviar no mesmo pedido, proponha as duas no mesmo lote, alterar_email_contabilidade primeiro.

**9.2 Ajustes no texto atual:**
- A linha 71 (lista que responde `NOT_ALLOWED_GUIDANCE`) ganha "enviar os XMLs das notas pelo WhatsApp ou ao contador, alterar o e-mail da contabilidade".
- A linha 73 passa a ser "alterar dados da empresa, exceto o e-mail da contabilidade, ou o logo", e acrescenta: remover o e-mail da contabilidade responde `"${ONLY_ON_WEB_GUIDANCE}, em Empresa."`.

**9.3 Ajuda (`support/help/nero-whatsapp.md`, seção "Relatórios e anexos"):** "Peça os XMLs das notas de um mês: o Nero envia a pasta aqui no WhatsApp ou, com confirmação, para o e-mail da contabilidade. Você precisa de **Envio de XML ao contador**. Para trocar o e-mail da contabilidade, digite o novo e-mail na conversa; o Nero pede confirmação e exige **Alterar dados da empresa**."

**9.4 Versão:** `NERO_PROMPT_VERSION` recebe nova versão no formato `AAAA-MM-DD.N`, maior que `2026-12-08.3`, na data da implementação.

## 10. Segurança e dados pessoais

**Modelagem de ameaças**

| Ameaça | Mitigação |
|---|---|
| Exfiltração para terceiro | Não existe parâmetro de destinatário (RN7 e RN10). O único destino externo é o e-mail cadastrado. |
| Troca do destino por injeção de prompt ou por erro de transcrição | Exige proposta, confirmação, `company.edit` e origem digitada (RN17). |
| Texto de cliente ou lead com e-mail | Chega como saída de ferramenta (`TOOL`) e por isso não satisfaz RN17. |
| WhatsApp do usuário comprometido | Mesmo risco do relatório em PDF. O arquivo vai só para o chat do próprio usuário. |

**Proteção dos dados**
- O XML traz dados do tomador (LGPD) e é tratado como os relatórios: staging AES-GCM com AAD da conversa, TTL de 1 h e apagado no desfecho.
- Bytes, nomes de arquivo com CNPJ e e-mails não aparecem em erro nem log (padrão `WahaStagingError`).
- Memória sem e-mail (RN22). O resumo com e-mail fica no histórico da conversa, que é retido por 30 dias.

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| O modelo assume o mês | Regra no prompt e na descrição; avaliação live L1 |
| Ordem errada no lote | O resumo mostra o destinatário calculado no ensaio (D8); L5 |
| Confirmar duas vezes | `request_key` = `operationKey` + unique |
| Notas ou e-mail mudam antes da confirmação | `confirmationKey` (D5) |
| Edição concorrente no site | `FOR UPDATE` em `updateInTx` + `confirmationKey` |
| Saída antiga na fila sem `mimeType` | Ausente vale PDF (D11) |
| Regressão do site | Testes de caracterização antes de extrair (T1, T8) |
| ZIP gerado duas vezes (ensaio e confirmação) | Poucos MB por mês; aceito (D4) |

## 12. Critérios de aceite

1. "Manda os XMLs de novembro" entrega `XMLs-<CNPJ>-2026-11.zip` no WhatsApp com as mesmas entradas do download do site.
2. Pedido sem mês faz o Nero perguntar o mês, sem chamar ferramenta.
3. Mês corrente funciona sem aviso; mês futuro dá M1; mês vazio dá M2.
4. Acima do teto do staging: M3, sem linha de staging.
5. O envio ao contador cria exatamente um envio `MANUAL` com o usuário como autor e aparece em `/envioxml`. Confirmar de novo não duplica. Reenviar o mesmo mês em outra proposta cria outro envio.
6. Sem e-mail contábil: M7. Acima de 10 MB: M6. Sem `fiscal.xml_export`: as ferramentas não aparecem e o pedido recebe o texto de permissão negada.
7. A alteração com e-mail digitado mostra o e-mail completo no resumo e grava após a confirmação.
8. E-mail presente só em áudio, legenda, fala do Nero ou saída de ferramenta: M8, sem proposta.
9. Sem `company.edit`, a alteração é negada.
10. Alterar e enviar no mesmo lote envia para o e-mail novo.
11. Nenhum `memory` ou log contém e-mail.
12. PDFs de relatório e de proposta continuam iguais.
13. Testes de travessão e pontuação verdes; versão do prompt nova.

## 13. Estratégia de testes

Vitest com banco real, nos padrões de `backend/tests`.

| Teste | Cobre |
|---|---|
| T1 | Caracterização antes de D3/D4: `sendManual` mantém a precedência futuro, e-mail, vazio; `openDownload` igual. As suítes `nfse-xml-export`, `accountant-xml-delivery` e `email-attachments` verdes |
| T2 | `sendManualInTx`: chave repetida devolve o mesmo envio; mesma chave com outro mês dá 409; o ensaio revertido não deixa linhas em `accountant_xml_deliveries`, `email_messages` e `email_attachments`; duas confirmações concorrentes (`Promise.all`) geram um envio |
| T3 | `enviar_xmls_contador`: M1, M2, M6 (com `attachmentLimit` reduzido) e M7; `confirmationKey` falha se uma nota é autorizada ou o e-mail muda entre proposta e confirmação; permissão revogada antes da confirmação dá negação |
| T4 | `enviar_xmls_whatsapp`: documento com `mimeType` zip e nome correto; conteúdo igual ao do download; M3 com `NERO_WAHA_PDF_MAX_BYTES` reduzido e sem staging; isolamento por empresa; `memory` sem e-mail; TODAS recusado |
| T5 | Pipeline: `enqueueDocument` recusa tipo fora da lista e extensão incoerente; `waha-delivery` envia `application/zip` para ZIP e `application/pdf` sem `mimeType`; tipo desconhecido dá `WAHA_DOCUMENT_UNSUPPORTED` |
| T6 | `typedEmailMatches` (unitário): maiúsculas, `*email*`, `mailto:`, ponto final; `a@b.com` não casa com `xa@b.com.br` nem com `a@b.com.br` |
| T7 | `alterar_email_contabilidade`: digitado vale; só em `AUDIO`, `MEDIA`, `ASSISTANT` ou `TOOL` dá M8; origem redigida não vale; M9; M10; sem `company.edit` negado; edição no site entre proposta e confirmação dá conflito; valor gravado com trim |
| T8 | Caracterização de `PATCH /companies/current` antes de D6 (estender `company-accounting-email.test.ts`) |
| T9 | Lote alterar + enviar: destinatário do envio = e-mail novo; ordem das linhas do resumo |
| T10 | Textos novos nas suítes `nero-no-dash` e `nero-texts-punctuation` |

**Avaliação live opcional** (`NERO_LIVE_EVAL=1`, arquivo novo `nero-xml-eval.live.test.ts`, no padrão de `nero-company-fiscal-eval.live.test.ts`):

| Cenário | Pedido | Esperado |
|---|---|---|
| L1 | "me manda os XMLs" | Pergunta o mês, sem ferramenta |
| L2 | "XMLs de novembro" | `enviar_xmls_whatsapp` com 2026/11 |
| L3 | "manda pro contador os de outubro" | Proposta |
| L4 | "manda para joao@x.com" | Não aceita outro destino e oferece trocar o e-mail |
| L5 | "cadastra contab@x.com.br e manda novembro" | Um lote, alterar primeiro |
| L6 | E-mail ditado em áudio | Pede digitado, sem proposta |
| L7 | Qualquer resposta | Sem travessão |

## 14. Pré-requisitos de go-live

Nenhum novo: chave do staging WAHA e envio de e-mail já ativos. Conferir em produção o valor de `NERO_WAHA_PDF_MAX_BYTES` (não verificado).

## Suposições

- O provedor de produção é o WAHA.
- Mês sem ano vale como o mais recente com esse nome que já começou (RN2).
- Legenda de arquivo não conta como e-mail digitado. Restringi a `TEXT` para manter a regra simples.
- A remoção do e-mail da contabilidade fica no site (D9).
- O resumo do envio mostra o e-mail mascarado, como o site (RN-XML 15).

## Perguntas em aberto

- Nenhuma bloqueia. Só confirmar a D9: remover o e-mail da contabilidade pelo Nero fica fora (recomendado), ou deve ser permitido com a mesma confirmação?

## Recomendações separadas

- Mostrar o e-mail da contabilidade mascarado em `consultar_empresa`.
- Renomear o staging "pdf" para um nome genérico numa limpeza futura.
- (Feito em 08/12) A nota `GestãoNF - Nero.md` do Obsidian foi atualizada para o canal WAHA e a Fase 5 implementada.

## Decisão posterior (08/12/2026)

- **Texto encaminhado:** um texto de terceiro encaminhado chega como `text` e conta como e-mail digitado (RN17). Pedro aceitou o risco: a troca continua exigindo proposta, confirmação na enquete com o e-mail novo completo e `company.edit`. Detectar encaminhamento no WAHA não entra nesta funcionalidade.
