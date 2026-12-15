# GestãoNF - Nero NFS-e - Spec

Data: 08/12/2026. Situação: APROVADA pelo Pedro em 08/12/2026, com todas as decisões [A] validadas (D10 e plural da enquete; linha "Ambiente:" no resumo; justificativa sempre obrigatória, D24; XMLs múltiplos em ZIP). Ajustada em 08/12/2026 depois da implementação da Spec [[GestãoNF - Alíquota efetiva do Simples - Spec]] (D11, 8.6, 13, 15, 16, 17.3).
Relacionadas: [[GestãoNF - NFS-e Produção - Spec]], [[GestãoNF - Nero XMLs - Spec]], [[GestãoNF - Nero]], [[GestãoNF - Emissão Fiscal]].

## 1. Objetivo

O Nero, no WhatsApp, passa a:
- emitir, corrigir (por substituição) e cancelar NFS-e, em homologação e em produção;
- avisar sozinho o resultado da SEFIN, mandando o PDF quando a nota é autorizada;
- enviar sob pedido o PDF e o XML da nota de um pedido.

Tudo isso reaproveita as regras fiscais do site, sem um caminho paralelo.

## 2. Escopo

**Dentro**
- Operações de escrita `emitir_nfse`, `corrigir_nfse` e `cancelar_nfse`.
- Ferramenta de leitura `enviar_nota` (PDF, XML ou os dois).
- Bloco fiscal em `consultar_venda`.
- Núcleos `*InTx` extraídos dos serviços fiscais, sem mudar o comportamento do site.
- Regras de composição do lote fiscal e pergunta da enquete por ambiente.
- Tabela `nero_nfse_followups` e varredor no worker para o aviso automático.
- `replyTo` no `ExecutionContext`.
- `application/xml` na lista fechada de documentos.
- Custo de documentos por ferramenta no orquestrador.
- Prompt novo, nova versão do prompt e ajuda `support/help/nero-whatsapp.md`.

**Fora**
- Emissão em massa.
- Nota por parcela ou por parte do valor.
- Desistir da substituição pelo Nero.
- Reconsultar DPS ou evento sem resultado (UNKNOWN).
- Séries e numeração.
- Envio da nota ao cliente final (e-mail ou WhatsApp do tomador).
- Evento 101103 (análise fiscal).
- XML do evento de cancelamento.
- Campo da alíquota do Simples para ME/EPP (`pTotTribSN`): já existe, criado pela Spec Alíquota efetiva do Simples. Esta Spec não o altera e o Nero não o edita (seção 17.3).
- Mudanças no site, exceto o efeito indireto das extrações `*InTx`.
- Canal Meta: segue o legado, sem teste próprio.

## 3. Contexto do sistema existente

- **Emissão do site:** gera a prévia (`NfsePreviewService.create`) e depois emite (`NfseIssuanceService.emit`, nfse-issuance.service.ts:28).
  - A emissão exige uma prévia de no máximo 5 minutos (l.43).
  - A transação trava empresa, venda e série nessa ordem (l.53, 60, 67), refaz o snapshot, compara o hash (l.70) e reserva as DPS com a outbox `nfse.process` (l.74-82).
  - Idempotência pela `request_key` (l.31 e 54).
  - Permissão: `sales.nfse_issue` para emissão normal e `sales.nfse_edit` para a substituta (l.39).
  - O site emite com o input vazio (NfseRowAction.tsx:37).
- **Snapshot:** montado em nfse-preview.service.ts:27-151.
  - Ambiente: `companies.nfse_environment`; na substituição, o da nota original (l.63).
  - Competência: `performedOn`, senão `soldOn`, senão hoje (l.79).
  - Cobre só os itens sem nota vigente (l.75).
  - Travas MEI e ME/EPP na substituição (l.120-127).
  - ME/EPP exige a alíquota do Simples (l.140): a prévia resolve input da API, depois nota original, depois cadastro da empresa, e congela em `snapshot.simplesTotalTaxPercent` (Spec Alíquota D16).
- **Cancelamento:** `requestCancellation` (nfse-document-actions.service.ts:33). Fica fora da trava D8. Já existe pedido de cancelamento: 409 (l.49-50).
- **Substituição:** `openSubstitution` (l.61). Exige uma única nota cobrindo todos os itens (l.71-73).
- **Desfecho:** regra única em `emissionOutcome` e `cancellationOutcome` (nfse-rejections.ts:18-27). O worker fiscal roda a cada 1 s (nfse-worker.service.ts:34) e revalida o solicitante (nfse-processor.service.ts:90).
- **DANFSe:** `nfseDocumentPdf(documents)` aceita o status de cada nota e marca CANCELADA ou SUBSTITUÍDA (nfse-pdf.ts:166 e 308). O site entrega só as vigentes (nfse.controller.ts:62-68).
- **Nero:**
  - lote atômico em uma transação, com ensaio revertido (action.service.ts:110 e 308-328);
  - `operationKey` determinística (l.40) e `confirmationKey` (l.91);
  - enquete de nome fixo "Posso gravar?" (waha-action-command.ts:10); o voto é reconhecido pelo rótulo da opção e pelo ID da enquete, nunca pelo nome;
  - o staging de documentos exige a conversa não fechada e a empresa no escopo dela (document-delivery.ts:51-58);
  - a outbox respeita `predecessorLogicalKey` (outbox-dispatcher.service.ts:78-97);
  - a entrega WAHA revalida o vínculo e vence uma hora depois do enfileiramento quando não há `originAt` (waha-delivery.service.ts:92-96).
- **Precedente InTx:** `AccountantXmlDeliveryService.sendManualInTx`, usado pelo Nero (xml-tools.ts:105).

## 4. Decisões

Decisões do Pedro (08/12/2026): D1 a D11. Decisões técnicas do Arquiteto: D12 em diante, marcadas com [A].

- **D1. Correção é substituição completa numa só confirmação.** O lote contém `corrigir_nfse`, as alterações (`alterar_cliente`, `alterar_servico`, `alterar_venda`) e `emitir_nfse`, nessa ordem. As travas de MEI e ME/EPP aparecem já no ensaio.
- **D2. Aviso automático do desfecho no WhatsApp,** gerado pelo worker com texto fixo, sem OpenAI.
- **D3. Nota autorizada: o aviso leva o PDF anexado.** O XML só vai sob pedido. Regra confirmada no código: o PDF só sai se a conversa da confirmação não estiver `CLOSED` e a empresa estiver no escopo dela (a mesma regra do staging). Fora disso, vai só o texto.
- **D4. Produção liberada junto com o site,** com as mesmas travas de ambiente e sem flag própria. O uso real começa depois da nota piloto do site e do pacote 1.02.
- **D5. Uma confirmação só. A pergunta da enquete muda por ambiente e operação** (RN20).
- **D6. Lançar a venda e emitir no mesmo pedido,** num lote com `$ref`.
- **D7. Justificativa redigida pelo Nero** a partir do que o usuário disse. O texto exato aparece no resumo.
- **D8. Recusa:** o modal D15 do site continua valendo, além do aviso no WhatsApp.
- **D9. Sem resposta:**
  - em 1 minuto sem desfecho, um aviso único de espera;
  - acompanhamento por até 24 h, com aviso automático do desfecho;
  - depois de 24 h, um aviso final e o fim do acompanhamento;
  - situação sob pedido a qualquer momento (RN29).
- **D10. Arquivos:** sempre as notas atuais ou, sem nota vigente, a última nota da venda, qualquer que seja a situação dela. A nota cancelada sai com a marca CANCELADA (já suportada pelo gerador). Recusa não tem arquivo: o Nero responde com o motivo. Validado pelo Pedro em 08/12/2026: na prática a venda gera uma nota só, e então vale a vigente ou a última; "as vigentes" (no plural) só aparece quando os serviços da venda se dividem em mais de uma nota. O usuário não escolhe quais serviços emitir.
- **D11. ME/EPP:** a emissão pelo Nero usa a Alíquota do Simples do cadastro da empresa, igual ao site (o Nero chama a prévia com input vazio; na substituição vale o percentual da nota original). Sem alíquota no cadastro, o ensaio devolve `TOTAL_TAX_REQUIRED` com a mesma mensagem do site ("Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. Ela é diferente da alíquota do ISS."), e o Nero orienta preencher no site. O Nero não pede o percentual nem o grava: a alíquota é só leitura no Nero (`consultar_empresa` mostra `aliquotaSimples`; Spec Alíquota D13).
- **D12 [A]. Emissão dentro da transação da confirmação.**
  - `NfseIssuanceService.emitInTx` monta o snapshot e grava a prévia (`NfsePreviewService.createInTx`), aplica as mesmas checagens da emissão do site (`assertPreviewEmittable`, extraída de nfse-issuance.service.ts:40-47) e reserva (`reserveInTx`, o corpo atual das linhas 51-83).
  - `emit` (site) passa a ser: checagens atuais, depois `transaction(reserveInTx)`.
  - Motivo: a prévia vence em 5 minutos e a proposta em 10, e o lote precisa ser atômico.
- **D13 [A]. Cancelamento e substituição InTx.** `requestCancellationInTx` (corpo das linhas 42-56, incluindo a consulta pela chave) e `openSubstitutionInTx` (corpo das linhas 63-79). Os métodos públicos atuais passam a chamá-los.
- **D14 [A]. `confirmationKey`.**
  - Emissão: `sha256(canonicalJson({ kind, environment, substitutesDocumentId, content: fiscalContent(snapshot) }))`.
  - `fiscalContent` sai de `discardSubstitution` (nfse-document-actions.service.ts:97) para `fiscal/nfse-fiscal-content.ts`, junto com `canonicalJson`. Os dois usos (desistência e Nero) apontam para a mesma regra.
  - A série e o número ficam fora da chave: outra emissão no meio do caminho não invalida a proposta, só o conteúdo fiscal invalida.
  - Correção: `sha256(documentId + ':' + status + ':' + (substitutionReasonCode ?? ''))`.
  - Cancelamento: `sha256(documentId + ':' + status)`.
- **D15 [A]. Regras de composição do lote fiscal,** verificadas antes do ensaio e de novo na confirmação (RN15 a RN19).
- **D16 [A]. Pergunta da enquete** guardada em `assistant_actions.arguments.pollQuestion` (jsonb, sem migration) e enviada como nome da enquete. A lista é fechada e fica em `waha-action-command.ts`.
- **D17 [A]. Acompanhamento.** A tabela `nero_nfse_followups` é gravada pela própria operação, no commit da confirmação. Um varredor no worker lê o desfecho pelas funções de nfse-rejections.ts. O módulo fiscal não conhece o Nero e o processador fiscal não muda.
- **D18 [A]. `replyTo = { inboxEventId }`** no `ExecutionContext`, preenchido pelo sistema só na confirmação. O endereço de resposta (conexão, remetente e chat) é lido da entrada de origem na hora de enviar, sem duplicar dados pessoais.
- **D19 [A]. Situação sob pedido pela `enviar_nota`.** Ela devolve a situação e, quando há nota, o arquivo. `consultar_venda` ganha o bloco fiscal só em texto, sem arquivo.
- **D20 [A]. XML de várias notas** vai num ZIP (`fflate.zipSync`, já instalado). Com uma nota, vai o `.xml` direto. `enviar_nota` gera no máximo 2 arquivos.
- **D21 [A]. Custo de documentos:** `ReadTool.documentCost?(args): number` (padrão 1). O orquestrador recusa quando `documentos já no turno + custo > limite`. `enviar_nota` custa 2 com AMBOS e 1 nos outros casos.
- **D22 [A]. Ordem das mensagens.** O aviso de desfecho usa como predecessor a resposta da confirmação (`nero-action:<actionId>:<inboxEventId>`) quando ela já existe. Se ainda não existir, o varredor espera até 60 s desde a criação do acompanhamento e depois envia sem predecessor, para nunca travar.
- **D23 [A]. Ordem de locks única.** Todo caminho fiscal trava a empresa primeiro (`FOR NO KEY UPDATE`, `lockCompanyForFiscalWork` em company-fiscal-lock.ts), depois a venda, a série e os cadastros, como a emissão do site. `emitInTx` trava a empresa antes de gravar a prévia. Um lote com operação fiscal (`WriteOperation.lockCompanyFirst`) trava a empresa antes da primeira operação, no ensaio e na confirmação; assim `[alterar_*, emitir_nfse]`, `[corrigir_nfse, alterar_*, emitir_nfse]` e `[alterar_*, cancelar_nfse]` seguem a mesma ordem do site. As transações continuam em READ COMMITTED: a checagem D8 depois da trava depende disso. O 40P01 continua tratado como RETRYABLE apenas como defesa (T11).
- **D24 [A]. Justificativa obrigatória no Nero** para cancelar e corrigir, inclusive nos motivos de substituição em que o site a deixa opcional. Isso dá rastreabilidade sem custo para o usuário.

## 5. Regras de negócio

**Emitir**
- **RN1. Origem:** sempre uma venda confirmada da empresa, identificada pelo número do pedido (5 dígitos) ou por `{"$ref": n}` de uma operação anterior do lote (`criar_venda`).
- **RN2. Cobertura:** a nota cobre os serviços da venda que ainda não têm nota vigente. Não há nota por parcela nem por parte do valor. Uma venda pode gerar mais de uma NFS-e quando há classificações fiscais diferentes (regra atual).
- **RN3. Modo:** decidido pelo estado da venda, nunca pelo modelo. Com substituição aberta, a emissão é a substituta e exige `sales.nfse_edit`. Sem ela, é emissão normal e exige `sales.nfse_issue`.
- **RN4. Dados:** os mesmos do site. Input vazio, competência pela data da prestação, senão pela data da venda, senão hoje. Ambiente pelo Tipo de emissão da empresa ou, na substituição, o da nota original.
- **RN5. Validação no ensaio:** todas as pendências da prévia, a trava D8 ("Nota travada, aguarde."), a nota real indisponível, a competência a partir de 2027, o certificado, a série e o `TOTAL_TAX_REQUIRED` voltam na proposta, com a mensagem do domínio, e nenhum botão aparece.
- **RN6. Uma emissão por empresa por confirmação** (D8 da Spec de Produção). A segunda emissão do mesmo lote seria barrada pela pendência da primeira; a regra RN15 barra antes.

**Corrigir (substituição)**
- **RN7. Pré-condições do domínio:** venda confirmada com uma única nota vigente cobrindo todos os itens, sem substituição aberta, sem pendência na empresa.
- **RN8. Travas MEI e ME/EPP:** competência, CPF/CNPJ do tomador e valor do serviço não mudam. Se o pedido exigir isso, o Nero orienta a cancelar e emitir de novo, em confirmações separadas e depois do cancelamento registrado.
- **RN9. Motivos:**

| Nero | Código | Rótulo |
|---|---|---|
| OUTROS | 99 | Correção de dados da nota (outros) |
| DESENQUADRAMENTO_SIMPLES | 01 | Desenquadramento do Simples Nacional |
| ENQUADRAMENTO_SIMPLES | 02 | Enquadramento no Simples Nacional |
| INCLUSAO_IMUNIDADE | 03 | Inclusão retroativa de imunidade ou isenção |
| EXCLUSAO_IMUNIDADE | 04 | Exclusão retroativa de imunidade ou isenção |
| REJEICAO_TOMADOR | 05 | Rejeição pelo tomador ou intermediário |

  Os rótulos de 03 a 05 vêm de `NfseActionForm.tsx`; a implementação usa o texto exato do site.

**Cancelar**
- **RN10. Alvo:** a nota vigente do pedido. Com mais de uma nota vigente, o número da nota é obrigatório. A nota precisa pertencer ao pedido.
- **RN11. Motivos:** ERRO_EMISSAO (1, "Erro na emissão"), SERVICO_NAO_PRESTADO (2, "Serviço não prestado") e OUTROS (9, "Outros").
- **RN12. Sem trava D8:** o cancelamento não espera outra venda, mas é barrado se a própria venda tiver algo em andamento (D13 da Spec de Produção).
- **RN13. Cancelar a nota não cancela a venda.** Se a Spec Configurações for implementada, a chave "Cancelar nota cancela venda" vale igual para o Nero, porque o núcleo é o mesmo (17.2).

**Justificativa (corrigir e cancelar)**
- **RN14.** Redigida pelo Nero a partir do que o usuário disse, sem inventar fatos. Uma frase de 15 a 255 caracteres depois do `trim`, com quebras de linha trocadas por espaço. O resumo mostra o texto exato entre aspas. Se o usuário não deu o motivo, o Nero pergunta antes.

**Composição do lote (D15)**
- **RN15.** No máximo um `emitir_nfse` por lote.
- **RN16.** `corrigir_nfse`: no máximo um por lote, e sempre seguido, no mesmo lote, por `emitir_nfse` do mesmo `numero_pedido`.
- **RN17.** `cancelar_nfse` não se mistura com `emitir_nfse` nem com `corrigir_nfse`. Vários cancelamentos no mesmo lote são permitidos.
- **RN18.** Todas as operações fiscais do lote precisam estar no mesmo ambiente, conferido depois do ensaio.
- **RN19.** Operações não fiscais (cadastros e venda) podem acompanhar o lote fiscal, como já acontece hoje.

**Enquete (D5)**
- **RN20. Pergunta da enquete:**

| Lote | Produção | Homologação |
|---|---|---|
| Emissão de 1 nota | Emitir nota? | Emitir nota de homologação? |
| Emissão de 2 ou mais notas | Emitir notas? | Emitir notas de homologação? |
| Substituição (com ou sem `corrigir_nfse` no lote) | Substituir nota? | Substituir nota de homologação? |
| 1 cancelamento | Cancelar nota? | Cancelar nota de homologação? |
| 2 ou mais cancelamentos | Cancelar notas? | Cancelar notas de homologação? |
| Sem operação fiscal | Posso gravar? | Posso gravar? |

  O plural ("Emitir notas?") só aparece quando a emissão da venda gera 2 ou mais notas pela divisão automática dos serviços; validado pelo Pedro em 08/12/2026.

  Num lote com operações fiscais e não fiscais (por exemplo, `criar_venda` + `emitir_nfse`), vale a pergunta da operação fiscal: é ela que tem efeito irreversível, e o resumo lista todas as linhas. As opções continuam Confirmar, Corrigir e Cancelar.

**Acompanhamento (D9)**
- **RN21.** Cada operação fiscal confirmada cria um acompanhamento: emissão, substituição ou cancelamento.
- **RN22. Desfecho:** emissão final quando todas as DPS estão AUTHORIZED ou REJECTED (`emissionOutcome`). Cancelamento final em REGISTERED ou REJECTED (`cancellationOutcome`).
- **RN23. Espera:** sem desfecho 60 s depois da confirmação, um único aviso de espera (M8).
- **RN24. Prazo:** 24 h depois da confirmação, sem desfecho, sai o aviso final (M9) e o acompanhamento encerra.
- **RN25. PDF no aviso:** só na autorização (inclusive na parcial e na substituta), só das notas dessa solicitação, e só pela regra D3. Cancelamento registrado não leva PDF. Se gerar o PDF ou o staging falhar, o aviso sai em texto com o sufixo.
- **RN26. Revalidação:** na hora de enviar, o vínculo ativo, a empresa vinculada e a permissão `sales.access` do usuário são conferidos de novo. Se falhar, o acompanhamento encerra sem mensagem (`ACCESS_REVOKED`).
- **RN26a. Falha que não se resolve:** sem endereço de resposta na entrada de origem, o acompanhamento encerra sem mensagem (`CANCELED`/`FAILED`). Cada erro inesperado do varredor numa linha conta uma falha; na quinta, encerra do mesmo jeito. Assim nenhuma linha fica pendente para sempre nem segura as mais novas. O modal do site continua sendo a garantia (RN28).
- **RN27. Histórico:** com a conversa não fechada, o aviso entra no histórico como fala do Nero, para a próxima mensagem do usuário ter o contexto.
- **RN28. Modal do site:** continua igual. O aviso no WhatsApp não encerra o aviso do site.

**Arquivos e situação (D10, D19)**
- **RN29. Precedência de `enviar_nota`, na ordem:**
  1. Pedido inexistente: "Pedido X não encontrado". Venda não confirmada: "O pedido X não está confirmado".
  2. Emissão ou substituição em andamento na venda: sem arquivo, situação "aguardando a SEFIN".
  3. A recusa de emissão é o desfecho final mais recente da venda (`latestSaleOutcomes`): manda o motivo. Se ainda houver nota vigente (a substituta recusada deixa a original valendo, ou a emissão foi parcial), manda também os arquivos das vigentes e diz que elas continuam valendo.
  4. Há notas vigentes: manda os arquivos delas. Com cancelamento em andamento, avisa que o cancelamento aguarda a SEFIN. Com cancelamento recusado como desfecho mais recente, informa o motivo.
  5. Nenhuma vigente, mas há notas: manda a última por `authorized_at` (ou as últimas, se forem da mesma solicitação), com a marca d'água do gerador (CANCELADA ou SUBSTITUÍDA).
  6. Nenhuma nota: "O pedido X ainda não tem nota emitida."
- **RN30. Formatos:** PDF num arquivo único com uma página por nota (gerador atual). XML com o `officialXml` de autorização; uma nota vira `.xml`, mais de uma vira ZIP. A nota de homologação vai normalmente, com a tarja do DANFSe e a legenda "homologação, sem valor fiscal".
- **RN31. Destino:** só o chat do próprio usuário. A permissão é `sales.access`, a mesma do site. É leitura sem confirmação, como `enviar_relatorio_pdf`.

**Permissões**
- **RN32.** `emitir_nfse` exige `sales.nfse_issue` ou `sales.nfse_edit` no catálogo, e o domínio decide pelo modo (RN3). `corrigir_nfse` exige `sales.nfse_edit`. `cancelar_nfse` exige `sales.nfse_cancel`. `enviar_nota` exige `sales.access`. Sem permissão, a resposta é `NOT_ALLOWED_GUIDANCE`.

**Dados pessoais**
- **RN33.** O `memory` das ferramentas e os logs não levam CPF/CNPJ, nome, e-mail nem justificativa: só o pedido, os números das notas, os códigos e os IDs internos. O resumo da proposta mostra o tomador (nome e CPF/CNPJ formatado), como o site mostra na prévia.

## 6. Solução

**Caminho da emissão:**

```text
Usuário → turno → modelo propõe [criar_venda?] [alterar_*?] [corrigir_nfse?] emitir_nfse
  → ActionService.propose: regras do lote (RN15 a RN17) → ensaio em transação revertida
      emitir_nfse.execute(dryRun) → emitInTx (prévia, checagens, reserva) → snapshot → resumo + confirmationKey + fiscal{kind, environment, notes}
  → RN18 (ambiente único) → pollQuestion (RN20) → resumo + enquete com a pergunta
Confirmar → ActionService.confirm (transação única, com a ação travada)
      emitir_nfse.execute → emitInTx(key = operationKey) → solicitação, DPS e outbox nfse.process
      → INSERT nero_nfse_followups (ON CONFLICT DO NOTHING)
  → commit → resposta "✅ Pronto! Gravei..." + linha "Assim que a SEFIN responder, eu te aviso aqui."
Worker fiscal (sem mudança) → AUTHORIZED ou REJECTED
Varredor Nero (5 s) → desfecho → PDF (staging) → enqueueDocument ou enqueueText (logicalKey única) → status DONE
```

O cancelamento e a correção seguem o mesmo caminho, com `requestCancellationInTx` e `openSubstitutionInTx`.

## 7. Arquivos

**Fiscal (núcleos, sem mudança de comportamento no site)**

| Arquivo | Mudança |
|---|---|
| `backend/src/fiscal/nfse-issuance.service.ts` | Extrai `assertPreviewEmittable` e `reserveInTx`; cria `emitInTx`; `emit` passa a usá-los |
| `backend/src/fiscal/nfse-preview.service.ts` | `createInTx(tx, ...)`; `emissionIssues` recebe o executor |
| `backend/src/fiscal/nfse-document-actions.service.ts` | `requestCancellationInTx` e `openSubstitutionInTx`; `fiscalContent` e `canonicalJson` saem deste arquivo |
| `backend/src/fiscal/nfse-fiscal-content.ts` (novo) | `canonicalJson` e `fiscalContent`: fonte única do "conteúdo fiscal igual" |
| `backend/src/fiscal/nfse-sale-notes.ts` (novo) | `saleNoteFiles` (RN29) e `emissionDocuments(db, companyId, emissionId)`: quais notas e XMLs entregar |
| `backend/src/fiscal/company-fiscal-lock.ts` | `lockCompanyForFiscalWork`: a trava fiscal da empresa em um lugar só (D8, D23) |

**Nero**

| Arquivo | Mudança |
|---|---|
| `backend/src/assistant/tools/nfse-operations.ts` (novo) | `emitir_nfse`, `corrigir_nfse`, `cancelar_nfse` |
| `backend/src/assistant/tools/nfse-tools.ts` (novo) | `enviar_nota` |
| `backend/src/assistant/tools/nfse-batch.ts` (novo) | Regras RN15 a RN18 e `proposalQuestion` (RN20), funções puras |
| `backend/src/assistant/nfse-texts.ts` (novo) | Textos M1 a M13, rótulos de motivo e de ambiente |
| `backend/src/assistant/fiscal/nfse-followup.service.ts` (novo) | Varredura, decisão, montagem da mensagem, PDF, envio e encerramento |
| `backend/src/assistant/tools/types.ts` | `OperationResult.fiscal?`; `ReadTool.documentCost?` |
| `backend/src/assistant/tools/index.ts` | Registro das 4 ferramentas |
| `backend/src/assistant/tools/sales-tools.ts` | Bloco `notaFiscal` em `consultar_venda` |
| `backend/src/assistant/actions/action.service.ts` | Regras do lote antes do ensaio e na confirmação; RN18 depois do ensaio; `pollQuestion` nos argumentos; `ProposeResult.question`; `ConfirmResult.followups` |
| `backend/src/assistant/actions/waha-action-command.ts` | `PROPOSAL_POLL_QUESTIONS` (lista fechada) |
| `backend/src/assistant/execution-context.ts` | `replyTo?: { inboxEventId: string }` |
| `backend/src/assistant/nilo.service.ts` | `replyTo` na confirmação; enquete com a pergunta da ação (inclusive na reapresentação); linha extra na resposta da confirmação |
| `backend/src/assistant/agent-orchestrator.service.ts` | Limite por `documentCost` |
| `backend/src/assistant/nero-retention.service.ts` | Apaga acompanhamentos encerrados há mais de 30 dias |
| `backend/src/assistant/prompt.ts` | Bloco "Notas fiscais" e nova versão |
| `backend/src/support/help/nero-whatsapp.md` | Ajuda |

**WhatsApp, worker e banco**

| Arquivo | Mudança |
|---|---|
| `backend/src/whatsapp/whatsapp-outbound.service.ts` | `'application/xml': '.xml'` em `OUTBOUND_DOCUMENT_TYPES`; `enqueuePoll` aceita a pergunta da lista fechada |
| `backend/src/whatsapp/waha-delivery.service.ts` | `sendPoll` com `name = message.body` se estiver na lista; senão, "Posso gravar?" com log |
| `backend/src/jobs/nero-nfse-followup-worker.service.ts` (novo) e `worker.module.ts` | Tick de 5 s |
| `backend/database/src/schema.ts` e migration nova | `nero_nfse_followups` (8.6) |

Frontend: nenhuma mudança.

## 8. Contratos

### 8.1 `emitir_nfse` (WRITE)
- **Permissão:** `['sales.nfse_issue', 'sales.nfse_edit']`.
- **Dados:** `{"numero_pedido": "12345" ou {"$ref": n}}`.
- **Schema:** `numero_pedido` aceita `orderNumber` ou um UUID, que só aparece quando o servidor resolve o `$ref`.
- **Descrição para o modelo:** "Emite a NFS-e dos serviços de um pedido confirmado que ainda não têm nota. Se o pedido estiver com correção aberta, emite a substituta. Para lançar e emitir junto, use {"$ref": n} da criar_venda do mesmo lote."
- **execute:**
  - `emitInTx(tx, companyId, userId, saleId, key = options.idempotencyKey)`;
  - chave da prévia: `derivedKey(key, 'preview')`, um UUID determinístico pelo mesmo método de `operationKey`;
  - fora do ensaio, insere o acompanhamento (`kind` = ISSUE ou SUBSTITUTION, `emission_request_id`) se `ctx.replyTo` existir.
- **Retorno:**
  - `entityId` = id da solicitação de emissão;
  - `summary` (9.1) e `confirmationKey` (D14);
  - `fiscal: { kind, environment, notes: grupos.length }`;
  - `label` (9.2);
  - `logs`: `nero_nfse_emission_requested` com `{ companyId, emissionId, environment, kind }`.

### 8.2 `corrigir_nfse` (WRITE)
- **Permissão:** `sales.nfse_edit`.
- **Dados:** `{"numero_pedido": "12345", "motivo": "OUTROS" | ..., "justificativa": "texto"}`.
- **execute:** acha a nota vigente única do pedido e chama `openSubstitutionInTx(tx, companyId, userId, documentId, { reasonCode, reasonText })`.
- **Retorno:** `fiscal: { kind: 'SUBSTITUTION', environment: do documento }`, `confirmationKey` (D14), `summary` e `label`.

### 8.3 `cancelar_nfse` (WRITE)
- **Permissão:** `sales.nfse_cancel`.
- **Dados:** `{"numero_pedido": "12345", "numero_nota": "123" ou null, "motivo": "ERRO_EMISSAO" | "SERVICO_NAO_PRESTADO" | "OUTROS", "justificativa": "texto"}`.
- **execute:** `requestCancellationInTx(tx, companyId, userId, documentId, key, input)`. Fora do ensaio, insere o acompanhamento (`CANCELLATION`, `document_event_id`).
- **Retorno:** `fiscal: { kind: 'CANCELLATION', environment }`, `confirmationKey` (D14), `summary`, `label` e o log `nero_nfse_cancel_requested`.

### 8.4 `enviar_nota` (READ)
- **Configuração:** `permission: 'sales.access'`, `sendsDocument: true`, `documentCost: args => args.formato === 'AMBOS' ? 2 : 1`.
- **Parâmetros:** `{ numero_pedido: string, formato: 'PDF' | 'XML' | 'AMBOS' }`.
- **Saída para o modelo:**
  - `{ ok, pedido, situacao: 'AUTORIZADA' | 'CANCELADA' | 'SUBSTITUIDA' | 'AGUARDANDO_SEFIN' | 'RECUSADA' | 'SEM_NOTA', notas: [{ numero, ambiente, situacao }], motivoRecusa, cancelamentoEmAndamento, cancelamentoRecusado, envio }`;
  - `documents`: PDF `nfse-pedido-<pedido>.pdf`; XML `nfse-<numero>.xml` ou `nfse-pedido-<pedido>-xml.zip`;
  - legenda: "NFS-e <números> do pedido <pedido>", com o sufixo " (cancelada)", " (substituída)" ou " (homologação, sem valor fiscal)" quando couber.

### 8.5 `consultar_venda`, bloco `notaFiscal`
`{ situacao, notas: [{ numero, ambiente, situacao, autorizadaEm }], emAndamento, servicosSemNota, substituicaoAberta, recusa: motivo | null, empresaTravada }`. Montado a partir de `NfseIssuanceService.state` e `saleNoteFiles`, sem arquivo.

### 8.6 Tabela `nero_nfse_followups`

| Coluna | Tipo |
|---|---|
| id | uuid pk |
| company_id, user_id | uuid not null |
| assistant_action_id | uuid not null, FK `assistant_actions` (on delete cascade) |
| link_id, company_link_id, conversation_id | uuid not null |
| origin_inbox_event_id | uuid not null, FK `whatsapp_inbox_events` (on delete cascade) |
| kind | varchar(16): ISSUE, SUBSTITUTION ou CANCELLATION |
| emission_request_id | uuid null, FK composta `(company_id, id)` de `nfse_emission_requests` |
| document_event_id | uuid null, FK composta de `nfse_document_events` |
| status | varchar(16): PENDING, DONE, EXPIRED ou CANCELED |
| outcome | varchar(24) null: AUTHORIZED, PARTIAL, REJECTED, CANCELLED, CANCEL_REJECTED, EXPIRED, ACCESS_REVOKED ou FAILED |
| waiting_notice_at, closed_at | timestamptz null |
| failures | smallint not null default 0 (CHECK >= 0): falhas inesperadas do varredor nesta linha (RN26a) |
| created_at | timestamptz not null default now() |

Constraints:
- CHECK: exatamente um alvo, coerente com `kind` (CANCELLATION com `document_event_id`; os outros com `emission_request_id`);
- CHECK: `(status = 'PENDING') = (closed_at IS NULL)`;
- UNIQUE em `emission_request_id` e em `document_event_id`;
- índice parcial em `(created_at)` WHERE `status = 'PENDING'`.

**Numeração da migration:** 0075. A 0073 é da Spec Configurações (commit 2d34534) e a 0074 é da Spec Alíquota efetiva do Simples (já aplicada no dev). Na implementação, conferir que 0075 continua sendo o próximo número livre em `backend/database/drizzle`; se não for, usar o próximo livre.

### 8.7 Tipos
- `ExecutionContext.replyTo?: { inboxEventId: string }`.
- `OperationResult.fiscal?: { kind: 'ISSUE' | 'SUBSTITUTION' | 'CANCELLATION'; environment: NfseEnvironment; notes?: number }`.
- `ReadTool.documentCost?(args: unknown): number`.
- `WriteOperation.lockCompanyFirst?: true` (D23): declarado por emitir_nfse, corrigir_nfse e cancelar_nfse.
- `ProposeResult.ok = true` ganha `question: string`.
- `ConfirmResult` EXECUTED ganha `followups: boolean`.
- `PROPOSAL_POLL_QUESTIONS`: as 11 perguntas da RN20.

## 9. Textos exatos (sem travessão)

**9.1 Resumo (uma linha por operação)**
- **Ambiente:** "produção (nota real, com valor fiscal)" ou "homologação (teste, sem valor fiscal)".
- **Emissão:** `Emitir NFS-e do pedido {pedido} para {cliente} ({CPF/CNPJ}), {valor}, competência {dd/mm/aaaa}{" (data da venda)" se veio da data da venda}: {serviços}. Ambiente: {ambiente}.`
  - Com 2 ou mais notas: `Emitir {N} NFS-e do pedido ...`.
  - Com `$ref`: `... da venda acima ...` no lugar de `... do pedido {pedido} ...`.
- **Substituta:** `Emitir a NFS-e substituta da nota {numero} do pedido {pedido} para {cliente} ({CPF/CNPJ}), {valor}, competência {data}: {serviços}. Ambiente: {ambiente}.`
- **Correção:** `Abrir a correção da NFS-e {numero} do pedido {pedido}. Motivo: {rótulo}. Justificativa: "{texto}"`
- **Cancelamento:** `Cancelar a NFS-e {numero} do pedido {pedido} ({cliente}, {valor}). Motivo: {rótulo}. Justificativa: "{texto}". Ambiente: {ambiente}.`
- **Serviços:** nomes separados por vírgula, cortados em 120 caracteres com reticências.
- O cabeçalho "Posso gravar na {empresa}?" continua.

**9.2 Rótulos depois da confirmação**
- `Emissão da NFS-e do pedido {pedido} enviada à SEFIN`
- `Correção da NFS-e {numero} aberta`
- `Cancelamento da NFS-e {numero} enviado à SEFIN`

Quando `followups` é verdadeiro, a resposta ganha uma última linha: `Assim que a SEFIN responder, eu te aviso aqui.`

**9.3 Avisos do varredor**

| Código | Texto |
|---|---|
| M1 | ✅ NFS-e {numero} do pedido {pedido} autorizada na {empresa}. |
| M2 | ✅ NFS-e {n1} e {n2} do pedido {pedido} autorizadas na {empresa}. |
| M3 | ✅ NFS-e substituta {numero} do pedido {pedido} autorizada na {empresa}. A nota {original} foi substituída. |
| M4 | ⚠️ Do pedido {pedido}, a NFS-e {números} foi autorizada, mas parte dos serviços não foi. Motivo: {motivo} |
| M5 | ⚠️ A NFS-e do pedido {pedido} não foi autorizada na {empresa}. Motivo: {motivo} |
| M6 | ⚠️ A NFS-e substituta do pedido {pedido} não foi autorizada. A nota {original} continua valendo. Motivo: {motivo} |
| M7 | ✅ NFS-e {numero} do pedido {pedido} cancelada na {empresa}. |
| M7b | ⚠️ O cancelamento da NFS-e {numero} do pedido {pedido} foi recusado. Motivo: {motivo} |
| M8 | ⏳ A SEFIN ainda não respondeu sobre {a NFS-e do pedido {pedido} \| o cancelamento da NFS-e {numero} do pedido {pedido}}. Assim que sair o resultado, eu te aviso. |
| M9 | A SEFIN ainda não deu o resultado {da NFS-e do pedido {pedido} \| do cancelamento da NFS-e {numero}}. Acompanhe no GestãoNF, em Portal de Serviços. |

Regras dos avisos:
- M1 a M4 de homologação acrescentam: ` Nota de homologação, sem valor fiscal.`
- Sem PDF (D3, falha do staging ou capacidade), M1 a M4 acrescentam: ` Se quiser o PDF ou o XML, é só pedir.`
- `{motivo}`: o `lastError` da regra D15 (o texto fixo e o detalhe da SEFIN), cortado em 700 caracteres com reticências.
- Com PDF, o texto vai como legenda do documento (até 1024 caracteres). Acima disso, sai o texto e depois o documento, ligados por predecessor.

**9.4 Recusas das operações e do lote**

| Código | Texto |
|---|---|
| M10 | O pedido {pedido} tem mais de uma nota. Diga o número da nota que quer cancelar. |
| M11 | A NFS-e {numero} não é do pedido {pedido}. |
| M12 | O pedido {pedido} não tem NFS-e autorizada para {cancelar \| corrigir}. |
| M13a (RN15) | Só consigo emitir uma nota por confirmação. Vamos uma de cada vez. |
| M13b (RN16) | Para corrigir a nota, a emissão da substituta precisa ir junto, na mesma confirmação. |
| M13c (RN17) | Cancelamento de nota não pode ir junto com emissão ou correção. Faça em confirmações separadas. |
| M13d (RN18) | Separe as notas de produção e de homologação em confirmações diferentes. |

As demais mensagens são as do domínio fiscal, sem mudança. Exemplos: "Nota travada, aguarde.", `PRODUCTION_UNAVAILABLE`, `COMPETENCE_2027_UNSUPPORTED`, `TOTAL_TAX_REQUIRED` e as travas da substituição.

## 10. Fluxos

- **F1. Emissão simples:** consultar o pedido, se preciso. Proposta com `emitir_nfse` e enquete "Emitir nota?". Confirmar, receber "Pronto" e depois M1 com o PDF.
- **F2. Lançar e emitir:** `[criar_cliente?, criar_venda, emitir_nfse {$ref}]` numa enquete "Emitir nota?".
- **F3. Recusa e correção de cadastro:** chega M5. O usuário pede ajuda. O lote `[alterar_cliente | alterar_servico, emitir_nfse]` gera uma solicitação nova para os itens não cobertos.
- **F4. Correção de nota autorizada:** `[corrigir_nfse, alterar_venda | alterar_cliente, emitir_nfse]` com enquete "Substituir nota?". Se a mudança fere a trava do MEI ou da ME/EPP, o erro aparece no ensaio e o Nero orienta cancelar e emitir de novo.
- **F5. Cancelamento:** `cancelar_nfse` com enquete "Cancelar nota?". Depois chega M7 ou M7b.
- **F6. Demora:** em 60 s, M8; depois o desfecho; ou M9 às 24 h.
- **F7. Arquivo ou situação sob pedido:** `enviar_nota`, pela precedência da RN29.

**Varredor (a cada 5 s):**
1. Lê até 20 acompanhamentos PENDING, do mais antigo para o mais novo, sem trava.
2. Para cada um, calcula o desfecho e decide: final, espera (60 s sem aviso), vencido (24 h) ou nada.
3. Em caso de aviso final de autorização, monta o contexto (`loadExecutionContext`, RN26), gera o PDF de `emissionDocuments` e tenta o staging (`delivery.upload`). Uma falha ao gerar o PDF ou no staging leva ao texto com o sufixo. Sem endereço de resposta na origem, encerra como FAILED (RN26a).
4. Abre uma transação, trava o acompanhamento com `FOR UPDATE SKIP LOCKED` e confere que está PENDING. Se não estiver, para; o staging órfão é limpo pela varredura de staging que já existe.
5. Enfileira com `logicalKey` `nero-nfse:<id>:final`, `:waiting` ou `:expired` (únicas; o conflito não gera duplicata), com o predecessor da D22.
6. Grava `status`, `outcome` e `closed_at` (ou `waiting_notice_at`) com update condicional e acrescenta ao histórico (RN27). Tudo no mesmo commit.

O endereço de resposta (conexão, remetente e chat) vem de `origin_inbox_event_id`. A ativação é a vigente na hora de enfileirar.

## 11. Erros e falhas

- **Erro do domínio no ensaio:** vira VALIDATION; o Nero explica e não mostra a enquete.
- **Erro inesperado ou deadlock na confirmação:** vira RETRYABLE, a ação continua pendente, e a nova confirmação usa as mesmas chaves.
- **Resultado mudou** (conteúdo fiscal, ambiente ou documento): o texto padrão de "resultado mudou" (action.service.ts:92).
- **Worker fiscal recusa o solicitante** (permissão revogada depois da confirmação): a DPS vira REJECTED pelo caminho atual, e o aviso é M5 com o motivo.
- **Falha do varredor** numa linha: log, uma falha contada e nova tentativa no próximo tick; na quinta, a linha encerra como `CANCELED`/`FAILED` (RN26a). Não há estado intermediário, porque o envio e o status estão no mesmo commit.
- **Entrega WAHA:** caminho atual. Uma saída que vence (1 h) não é reenviada; o modal do site continua sendo a garantia para a recusa (RN28).

## 12. Segurança e dados pessoais

- O modelo nunca escolhe ambiente, modo, documento interno ou destinatário. Tudo é resolvido no servidor a partir do pedido e do estado.
- As permissões são as do site, conferidas na proposta, na confirmação, no worker fiscal (solicitante) e no varredor (RN26).
- A justificativa vem do modelo, mas aparece literal no resumo antes da confirmação (D7). Textos de clientes continuam tratados como dados.
- O PDF e o XML vão só para o chat do próprio usuário, no vínculo e na conversa dele. O staging é cifrado e preso ao contexto (mecanismo atual).
- RN33 vale para logs e `memory`. O acompanhamento não guarda telefone nem chat; usa a referência da entrada de origem (D18).
- Retenção: acompanhamentos encerrados são apagados 30 dias depois do encerramento.

## 13. Riscos

| Risco | Mitigação |
|---|---|
| O modelo escolhe o pedido errado e emite nota real | Resumo determinístico com tomador, valor, serviços, competência e ambiente; enquete com a pergunta de produção; `confirmationKey` |
| Emissão duplicada (clique repetido, voto e texto, retentativa) | Ação travada e EXECUTED uma vez; `request_key` = `operationKey`; acompanhamento com UNIQUE |
| Deadlock entre a emissão do site e um lote fiscal do Nero | D23: ordem única empresa → venda → série → cadastros; T11 |
| A ordem dos avisos inverte (desfecho antes do "Pronto") | Predecessor (D22) |
| Pendência eterna (UNKNOWN) | Aviso único (M8), aviso final às 24 h (M9) e encerramento; o operador segue com o alerta atual |
| Conversa fechada impede o PDF | D3: texto com o convite a pedir o PDF |
| Varredores concorrentes | `SKIP LOCKED`, update condicional e `logicalKey` única; T8 |
| ME/EPP sem alíquota no cadastro | D11: o ensaio devolve `TOTAL_TAX_REQUIRED` e o Nero orienta preencher em Cadastros › Empresa; o prompt não pede o percentual |
| Mudança de "Tipo de emissão" entre a proposta e a confirmação | O ambiente faz parte da `confirmationKey` |

## 14. Critérios de aceite

1. As emissões, correções e cancelamentos do site continuam idênticos (testes atuais verdes e caracterização das extrações).
2. O ensaio de `emitir_nfse` não persiste nada (prévia, solicitação, DPS, outbox, série, acompanhamento) e devolve as pendências do domínio com a mensagem exata.
3. Uma confirmação cria exatamente uma solicitação e um acompanhamento, mesmo com confirmações concorrentes.
4. Os lotes F2 e F4 funcionam numa confirmação. As violações da RN15 a RN18 voltam com M13a a M13d.
5. A enquete mostra a pergunta da RN20, inclusive no plural e em homologação.
6. Os avisos M1 a M9 saem uma única vez, na ordem certa, com o PDF pela regra D3, e entram no histórico.
7. `enviar_nota` segue a RN29 nos 6 casos. A nota cancelada sai com a marca CANCELADA. Mais de um XML sai em ZIP.
8. Sem a permissão, a ferramenta não entra no catálogo, e o pedido recebe `NOT_ALLOWED_GUIDANCE`.
9. Nenhum CPF/CNPJ, nome ou justificativa aparece em logs ou em `memory`.

## 15. Testes

| # | Cobertura |
|---|---|
| T1 | Caracterização: `emit`, `requestCancellation`, `openSubstitution`, `discardSubstitution` e `create` da prévia, com o mesmo resultado, códigos e mensagens. Ficam em `nfse-production.test.ts` (permanentes, exceção D9 da Spec de Produção) |
| T2 | Ensaio de `emitir_nfse`: nada persiste; `NFSE_NOT_READY` com `TOTAL_TAX_REQUIRED` (ME/EPP sem alíquota no cadastro), ME/EPP com alíquota no cadastro passa no ensaio, `PRODUCTION_UNAVAILABLE`, "Nota travada, aguarde.", competência 2027, já autorizada |
| T3 | Confirmação: solicitação com `request_key` = `operationKey`, `created_by` = usuário e acompanhamento no mesmo commit; duas confirmações em `Promise.all` geram uma emissão; RETRYABLE seguido de nova confirmação não duplica |
| T4 | `confirmationKey`: mudar o tomador ou o Tipo de emissão entre a proposta e a confirmação dá conflito |
| T5 | Lotes: F2; F4; trava de valor do MEI no ensaio; M13a a M13d |
| T6 | Enquete: `proposalQuestion` em todos os casos da RN20; a entrega usa o nome da lista e recusa nome fora dela; o voto continua reconhecido |
| T7 | `cancelar_nfse`: M10, M11, M12; mapeamento dos motivos; limites da justificativa; idempotência; permissão |
| T8 | Varredor: autorizada (PDF na legenda), conversa fechada (texto e sufixo), parcial, recusada, substituta, cancelada, cancelamento recusado, M8 único aos 60 s, M9 às 24 h, permissão revogada (sem mensagem), dois varredores concorrentes (uma mensagem), predecessor e espera de até 60 s; PDF que não pode ser gerado (texto com sufixo); origem sem remetente (FAILED); 20 linhas com erro persistente encerram na quinta falha e não seguram as mais novas |
| T9 | `enviar_nota`: os 6 casos da RN29; marca d'água CANCELADA; XML único e ZIP; `documentCost` com 1 vaga e AMBOS dá recusa |
| T10 | Bloco `notaFiscal` de `consultar_venda` |
| T11 | Ordem de locks: com a empresa ocupada, `emitInTx` e o lote `[alterar_venda, emitir_nfse]` (ensaio e confirmação) esperam sem travar a venda; emissão do site e lote do Nero concorrentes terminam com no máximo uma emissão, sem estado parcial e sem 40P01 |
| T12 | Tabela de ferramentas e permissões (fitness); catálogo filtrado |
| L1 a L4 | Live em homologação: F1 com PDF recebido, F4, F5, F2 |

Testes de integração usam o banco real. A permanência dos testes do Nero segue a convenção do projeto definida no Plan.

## 16. Prompt, ajuda e versão

**16.1 Bloco "Notas fiscais" em `prompt.ts`**
- Para emitir, use emitir_nfse com o número de um pedido confirmado. A nota cobre os serviços do pedido que ainda não têm nota. Não existe nota por parcela nem por parte do valor.
- Para lançar a venda e emitir, proponha criar_venda e emitir_nfse com {"$ref": n} no mesmo lote.
- Nota recusada: ajude a corrigir o cadastro ou o pedido e proponha emitir_nfse de novo, no mesmo lote das correções.
- Nota autorizada com erro: proponha corrigir_nfse, as alterações e emitir_nfse, nessa ordem e no mesmo lote. Para MEI e ME/EPP, data da prestação, CPF/CNPJ do cliente e valor não mudam na correção: nesse caso, explique e ofereça cancelar e emitir de novo depois que o cancelamento for registrado.
- Para cancelar, use cancelar_nfse. Se o motivo não ficou claro, pergunte.
- Justificativa: escreva você mesmo, numa frase de 15 a 255 caracteres, só com o que o usuário disse.
- Nunca diga que a nota foi emitida, corrigida ou cancelada. Depois da confirmação, a SEFIN responde e o usuário recebe o aviso aqui automaticamente.
- Para o PDF, o XML ou a situação da nota de um pedido, use enviar_nota. Quando perguntarem se a nota saiu, use enviar_nota com PDF.
- Se a emissão voltar pedindo a Alíquota do Simples Nacional, repasse a mensagem e oriente preencher em Cadastros › Empresa, no site. Não peça o percentual nem tente gravá-lo.

**16.2 Ajustes**
- Sai a linha 73 ("Ainda não envio o PDF da nota fiscal").
- A lista da linha 74 ganha "emitir, corrigir ou cancelar nota fiscal, enviar o PDF ou o XML da nota".
- A linha 76 ganha: desistir da correção de uma nota e reconsultar uma nota sem resposta respondem `"${ONLY_ON_WEB_GUIDANCE}, em Portal de Serviços."`.

**16.3 Ajuda (`support/help/nero-whatsapp.md`)** A linha 28 ("Para obter o PDF da nota fiscal, acesse o pedido no GestãoNF") vira:

"Peça para emitir, corrigir ou cancelar a nota de um pedido: o Nero mostra o resumo e pergunta na enquete (com 'de homologação' quando for teste). O resultado da SEFIN chega aqui sozinho, com o PDF quando a nota é autorizada. Peça o PDF ou o XML da nota de um pedido quando quiser. Você precisa de **Emitir NFS-e**, **Corrigir NFS-e** ou **Cancelar NFS-e**, conforme a ação."

**16.4 Versão:** `NERO_PROMPT_VERSION` no formato `AAAA-MM-DD.N`, maior que a versão vigente na implementação (hoje `2026-12-08.5`, da Spec Alíquota).

## 17. Pré-condições e dependências

**17.1 Go-live em produção**
- Pacote XSD 1.02 de produção registrado (Spec de Produção, seção 12).
- Nota piloto feita no site (passos 7 a 9).
- Roteiro manual de UI da Spec de Produção executado pelo Pedro.
- Sem flag própria (D4): com a nota real ativa no site, ela vale também no Nero. Por isso a ordem operacional é ativar, fazer o piloto no site e só então usar o Nero.
- A homologação pode ser testada logo depois da implementação.
- A Spec antiga do Nero (docs/superpowers/specs/2026-11-10-nero-agente-secretario-design.md:169 e 212) previa a fase 6 com `emitir_nfse` restrito a OWNER/ADMIN. Esta Spec a substitui: as permissões passam a ser as do catálogo do site.

**17.2 Spec Configurações:** a chave "Cancelar nota cancela venda" deve entrar em `requestCancellationInTx` ou no processamento do evento. A funcionalidade implementada em segundo lugar integra no núcleo único, e o Nero herda a regra. Coordenar também o número da migration (8.6).

**17.3 Alíquota efetiva do Simples (ME/EPP): implementada**
- Spec e Plan "GestãoNF - Alíquota efetiva do Simples", implementados em 08/12/2026 na main (sem commit; migration 0074 aplicada no dev).
- Campo `companies.simples_total_tax_percent` só para ME/EPP, editado no cadastro da empresa no site (`company.edit`), sem "atualizado em".
- `NfsePreviewService.build` resolve input da API, depois nota original, depois cadastro, e congela em `snapshot.simplesTotalTaxPercent`.
- O Nero chama `createInTx` com input vazio e herda o campo sem mudança. `consultar_empresa` já mostra `aliquotaSimples` (só leitura).
- PIS, COFINS, CSLL e IR saíram do Controle de tributação; nas regras resta só ISS, INSS e a sugestão de retenção do ISS.
- Esta Spec não toca no campo; o Plan não deve mexer nisso.

**17.4 Ambiente:** nenhuma variável nova. O staging WAHA e as flags fiscais já existem.

## Suposições
- O provedor é o WAHA. Meta é legado, sem testes próprios.
- O prazo de 1 h da entrega WAHA é suficiente para os avisos, que são enfileirados na hora.
- As entradas de origem não são apagadas antes de 24 h. A retenção atual só redige (nero-retention.service.ts); se mudar para apagar, o FK em cascata encerra o acompanhamento junto.
- A validação XSD em processo cabe na transação da confirmação, como já acontece na emissão do site (nfse-issuance.service.ts:70).

## Perguntas em aberto
Nenhuma bloqueia. As decisões técnicas [A] dependem da validação do Pedro na aprovação desta Spec.

## Recomendações separadas
- Incluir o XML do evento de cancelamento no pacote do contador e no download.
- Atualizar as notas `GestãoNF - Emissão Fiscal.md` e `GestãoNF - Nero.md` (divergências com o código: produção já implementada, pasta de contratos `homologation-20261124`, versão do prompt `2026-12-08.5`, XMLs do Nero já commitados, fase 6 OWNER/ADMIN superada, alíquota do Simples da ME/EPP no cadastro da empresa).
