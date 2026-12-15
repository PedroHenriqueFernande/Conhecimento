# GestãoNF - NFS-e Produção - Spec

**Data:** 07/12/2026 · **Estado:** aguardando aprovação · **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch `main`) · **Projeto:** [[GestãoNF]] · [[GestãoNF - Emissão Fiscal]]
**Legenda:** [F] fato com fonte oficial · [R] evidência do repositório ou do banco local · [I] inferência

## 1. Contexto e objetivo

A emissão da NFS-e nacional (SEFIN Nacional, integração direta) foi validada em homologação (Produção Restrita, `tpAmb` = 2) no commit `a44d601`.
- A DPS sai no leiaute **1.02** (NT 009, releases 1 a 3), com `versao="1.02"` (`backend/src/fiscal/nfse-contract.ts:12`) [R].
- A emissão, o cancelamento e a substituição de **nota real** (`tpAmb` = 1) estão bloqueados no código [R].

**Objetivo:** emitir, consultar, cancelar e substituir nota real para competências até 12/2026, sem mudar o gerador 1.02 validado. Também:
- impedir o uso de numeração alheia;
- bloquear novas emissões da empresa enquanto houver nota pendente;
- gerar o DANFSe conforme a NT 008;
- dar ao operador visibilidade de notas travadas.

Neste documento, "produção" significa nota real (`tpAmb` = 1, SEFIN de produção). Não se refere a ambiente de deploy: o sistema roda localmente.

## 2. Escopo

**Dentro:**
- Ambiente de emissão vindo de `companies.nfse_environment`.
- Registro de contrato por ambiente.
- Host de produção permitido.
- Remoção dos `HOMOLOGATION` fixos.
- XSD na prévia nos dois ambientes.
- Teste de conexão no ambiente da empresa.
- Proteção contra numeração já usada.
- Bloqueio de competência 2027.
- Bloqueio de emissão por pendência na empresa.
- Mensagens fixas.
- Cancelamento e substituição de nota real.
- DANFSe NT 008.
- Alerta em log.
- Procedimento da chave dos certificados.
- Fim do vínculo `sales.fiscal_series_id`.
- Testes permanentes.
- Procedimento de ativação da nota real.
- Remoção do bloco fiscal com histórico do editor e do painel lateral, com "Emitir substituta" na lista.
- Aviso de recusa de emissão e de cancelamento: modal global para quem pediu e texto na linha da venda para todos (D15).
- Descarte automático de DPS nunca enviada.

**Fora:**
- IBS/CBS do Simples para 2027 (release 4, `cIndOp`, `cClassTrib`, NBS obrigatório): Spec própria, depois de 24/12/2026.
- Evento 101103 (análise fiscal): apenas orientação ao usuário.
- Gerador v1.01.
- Deploy e CI/CD.
- Remoção da coluna `sales.fiscal_series_id`.
- KMS.
- Envio da nota ao cliente.
- Aviso ou selo de "produção" na prévia e no botão.

## 3. Decisões do usuário

| # | Decisão |
|---|---|
| D1 | Competências a partir de 01/01/2027 ficam bloqueadas, com mensagem própria. Uma competência de 12/2026 emitida em janeiro continua funcionando. |
| D2 | O ambiente é escolhido pelo campo "Tipo de emissão" (`companies.nfse_environment`), sob `company.edit`, com troca livre e sem pré-condição. É lido na hora da emissão. Cada DPS, documento e evento guarda o próprio ambiente. Cancelamento, substituição, consulta, reenvio e reconciliação usam o ambiente do documento. |
| D3 | `NFSE_PRODUCTION_ENABLED` é apenas uma variável no `.env`, como `NFSE_HOMOLOGATION_ENABLED`. |
| D4 | A nota de homologação trava a venda em qualquer ambiente. A cobertura de itens não é separada por ambiente. Fluxo do usuário: cancelar a nota de homologação, trocar o Tipo de emissão e emitir de novo. |
| D5 | Os textos das mensagens são exatos (seção 7). Não há aviso de produção. |
| D6 | O DANFSe segue a NT 008, com fonte Liberation Sans e sem o número do pedido. A prévia mantém o layout livre e deixa de se chamar "DANFSe v2.0". |
| D7 | O alerta ao operador é só log (`nfse_operator_alert`), contendo apenas IDs. |
| D8 | Bloqueio por empresa: enquanto existir uma pendência, ficam bloqueadas a **nova emissão** e a **substituição**, em qualquer ambiente. O **cancelamento não** entra nessa trava. Pendência é DPS em RESERVED, READY, SENDING ou UNKNOWN, ou evento de documento em PENDING, READY, SENDING ou UNKNOWN. **Um cancelamento pendente bloqueia nova emissão e substituição.** Notas com destino decidido nunca bloqueiam: DPS AUTHORIZED ou REJECTED (incluindo a descartada automaticamente, D14), documento AUTHORIZED, CANCELLED ou SUBSTITUTED, evento REGISTERED ou REJECTED. As DPS de uma mesma solicitação de emissão contam como uma só emissão. |
| D9 | A suíte de testes fiscais é permanente, em `backend/tests/nfse-production.test.ts`, como exceção à regra de testes temporários. |
| D10 | Sem XSD provisório. A nota real só é ativada quando o pacote oficial 1.02 de produção for publicado, previsto para esta semana. Até lá, a produção fica desligada no `.env`. |
| D11 | `sales.fiscal_series_id`: o vínculo deixa de existir e a migração limpa os valores. A API aceita o campo e o ignora. A coluna sai numa migração posterior. |
| D12 | **O usuário só vê a situação atual da nota.** Uma venda nunca mostra nota cancelada e nota emitida ao mesmo tempo. Notas canceladas, substituídas e tentativas antigas ficam só no banco e no R2, para auditoria. O bloco fiscal com histórico (`NfseSaleActions` e `NfseEmissionHistory`) é **removido** do editor de venda e do painel lateral. As ações fiscais ficam só no botão da linha e no menu ⋯ do Portal de Serviços (`/portal-de-servicos`). Só frontend; as rotas do backend não mudam. |
| D14 | **Descarte automático de DPS nunca enviada.** Quando uma DPS falha depois da reserva e há certeza de que nada chegou à SEFIN, uma função do worker a descarta automaticamente (seção 9.1). Ela vira `REJECTED` com o motivo, sai das pendências, libera a trava da empresa e os itens da venda, e o número fica pulado na série. A próxima tentativa gera uma DPS nova. Não há script nem ação manual. Erros de dados continuam sendo barrados antes, na prévia, que lista todas as pendências de uma vez e não cria DPS. |
| D13 | **O cancelamento na mesma venda continua bloqueado** enquanto essa venda tiver uma emissão em andamento (por exemplo, a substituta), pela regra que já existe (`nfse-document-actions.service.ts:48`). A sequência é sempre esta: cancelar, aguardar o registro e emitir de novo. Ou, no caso da substituição, a original vale até a substituta ser autorizada. |
| D15 | **Aviso de recusa** (acrescentada em 08/12/2026, decisão do usuário durante a E9). A recusa de emissão e a de cancelamento aparecem num **modal global** (em qualquer rota) **só para quem pediu**, assim que chegam ou na próxima sessão, **somente enquanto a recusa for o desfecho final mais recente da venda**. Depois de fechado, o modal não reaparece: o encerramento fica gravado no servidor. **Todos os usuários** veem um texto curto e não clicável na linha da venda (e no cartão mobile) até a próxima recusa, a aprovação ou o cancelamento registrado. Isso substitui o toast de rejeição e o item "Ver motivo da rejeição". Recusas de antes da implantação não abrem modal. |

## 4. Requisitos funcionais

- **RF-01:** a prévia, a prontidão e o teste de conexão usam o ambiente de `companies.nfse_environment`. Exceção: a prévia de uma substituição usa o ambiente do documento substituído.
- **RF-02:** a emissão grava em solicitação, DPS, documento e eventos o ambiente do snapshot confirmado. Se a empresa trocar de ambiente entre a prévia e a emissão, o resultado é 409 com "Gere outra prévia".
- **RF-03:** o worker, a consulta, a reconciliação, o cancelamento, a substituição, o PDF e o arquivo no R2 usam o ambiente gravado na DPS ou no documento, nunca o atual da empresa.
- **RF-04:** a DPS e o pedido de evento levam `tpAmb` igual ao ambiente (1 = PRODUCTION, 2 = HOMOLOGATION). Um retorno com `tpAmb` diferente é recusado.
- **RF-05:** cada ambiente aceita somente o host oficial registrado para ele. O host de Produção Restrita é recusado em produção e vice-versa.
- **RF-06:** sem série ativa e compatível no ambiente da empresa, prévia, prontidão e teste de conexão mostram "Série não encontrada" e não reservam número.
- **RF-07:** se a SEFIN informar que a numeração já existe (E0014), ou se a consulta após um timeout encontrar uma NFS-e que não é nossa, a DPS vai para REJECTED com a mensagem de numeração preenchida, e nada é gravado em `nfse_documents`. O usuário avança a série em /fiscal/series e emite de novo pela correção de rejeição.
- **RF-08:** uma competência posterior a 2026-12-31 bloqueia a prévia e a emissão nos dois ambientes.
- **RF-09:** com pendência na empresa (D8), a nova emissão e a abertura ou emissão de substituição são recusadas com "Nota travada, aguarde.". A prévia mostra o mesmo texto como erro, e o estado fiscal da venda o expõe para a tela.
- **RF-10:** o cancelamento e a substituição de nota real funcionam. As recusas por prazo municipal (E0822 e E0050) mostram os textos fixos.
- **RF-11:** falha de conexão e recusa de certificado têm mensagens próprias. Quando há certeza de que nada chegou à SEFIN, a DPS é descartada automaticamente (RF-17), depois das novas tentativas no caso de conexão. Um evento nessa situação volta para READY e é tentado de novo.
- **RF-12:** com a nota real indisponível, a emissão em produção é bloqueada com o texto fixo. Isso cobre flag desligada, pacote não registrado e URL ausente ou fora do host.
- **RF-13:** o DANFSe da nota autorizada segue a NT 008 (seção 8).
- **RF-14:** o worker registra `nfse_operator_alert` para DPS ou evento travado e para outbox fiscal em FAILED, sem repetir o log a cada varredura.
- **RF-15:** a venda deixa de ser vinculada a uma série. O campo `fiscalSeriesId` é aceito e ignorado.
- **RF-17:** uma DPS que falha depois da reserva e comprovadamente nunca foi enviada é descartada automaticamente como `REJECTED`, com o motivo (seção 9.1). DPS com qualquer indício de envio nunca é descartada: segue o caminho UNKNOWN com consulta.
- **RF-16:** o bloco fiscal com histórico sai do editor de venda e do painel lateral (D12). A emissão da substituta passa para o botão da linha ("Emitir substituta"), O motivo da recusa segue a D15.
- **RF-18:** quem pediu a emissão ou o cancelamento vê, em qualquer rota, um modal com a recusa (empresa, pedido, nº da nota no cancelamento e motivo completo), **somente enquanto ela for o desfecho final mais recente da venda**. Aprovação, cancelamento registrado ou recusa mais nova na venda fazem o aviso não abrir mais. Pedido em andamento não muda isso. Fechar com o botão ou com Esc encerra o aviso de forma persistente e idempotente. Outros usuários não veem o modal. Recusas de antes da implantação não abrem modal.
- **RF-19:** a linha da venda mostra "Não autorizada: <motivo>" ou "Cancelamento recusado: <motivo>" enquanto a recusa for o desfecho mais recente da venda. O texto some na aprovação ou no cancelamento registrado e é trocado por uma recusa mais nova. Pedido em andamento não apaga o texto.

## 5. Arquitetura e componentes

### Novos
- **`backend/src/fiscal/nfse-environments.ts`**: registro por ambiente, com função de consulta da configuração resolvida. Contém, para cada ambiente:
  - `contractId`;
  - `schemaDir`;
  - `allowedHost`;
  - variável da URL;
  - variável de habilitação;
  - `tpAmb`;
  - rótulo.

  Valores:
  - **HOMOLOGATION:** `national-homologation-20261124`, `homologation-20261124`, `sefin.producaorestrita.nfse.gov.br`, `NFSE_SEFIN_HOMOLOGATION_URL`, `NFSE_HOMOLOGATION_ENABLED`, `2`.
  - **PRODUCTION:** `contractId`, `schemaDir` e `allowedHost` ficam **nulos até a ativação** (seção 12); `NFSE_SEFIN_PRODUCTION_URL`; `NFSE_PRODUCTION_ENABLED`; `1`.

  O resultado de `environmentConfig(env)` é `{ available, reason, baseUrl, … }`. `NFSE_CONTRACT_CONFIRMED` e `NFSE_SIGNATURE_PROFILE` continuam globais.
- **`backend/src/fiscal/nfse-messages.ts`**: os textos fixos da seção 7. É a fonte única para os serviços e os testes.
- **`backend/src/fiscal/danfse-layout.ts`**: tabela de blocos e campos do DANFSe transcrita da NT 008 (item 2.4.5 e Anexo I): caminho no XML, coordenadas, tamanho e limite de caracteres.
- **`backend/src/fiscal/assets/fonts/`**: Liberation Sans Regular e Bold, com o arquivo de licença OFL.
- **`backend/tests/nfse-fixtures.ts`**: recuperado de `d9431df^:backend/tests/nfse-fixtures.ts` e adaptado. Usa banco isolado e stub do cliente da SEFIN.
- **`backend/tests/nfse-production.test.ts`**: a suíte permanente (seção 11).
- **`docs/operations/nfse-producao.md`**: ativação da nota real (seção 12) e backup e restauração da chave dos certificados (seção 9).

### Alterados
- **`nfse-contract.ts`**:
  - `validateFiscalXml(xml, kind, environment)` lê os XSD de `schemaDir`, com cache por pasta.
  - Entra `SUPPORTED_COMPETENCE_UNTIL = '2026-12-31'`.
  - `NFSE_CONTRACT` é substituído pelo `contractId` do ambiente.
  - As tabelas de domínio (`services.json`, `nbs-codes.json`) continuam únicas, lidas da pasta atual, e não entram no pacote por ambiente.
- **`nfse-national.client.ts`**:
  - `configuration(env)` e `call(env, …)` passam a receber o ambiente.
  - Novo `nationalErrorCodes(body)`.
  - `NationalTransportError` ganha `kind: 'CONNECTION' | 'CERTIFICATE' | 'UNCERTAIN'` e `notSent: boolean` (seção 7.2).
  - O texto de `transportRefusal` é substituído pelas mensagens fixas.
- **`nfse-preview.service.ts`**:
  - o ambiente vem da empresa, ou do documento original na substituição;
  - `snapshot.environment` é sempre preenchido;
  - `contractVersion` vem do registro;
  - o XSD é validado em qualquer ambiente disponível;
  - entram as novas verificações (2027, "Série não encontrada", nota travada, nota real indisponível);
  - `emissionIssues` usa `environmentConfig(snapshot.environment)`.
- **`nfse-issuance.service.ts`**:
  - troca os `HOMOLOGATION` fixos (`:38`, `:41`, `:56`, `:60`, `:66`, `:69`, `:72`) pelo ambiente do snapshot;
  - aplica a trava da empresa (seção 6.3);
  - `state()` passa a devolver `companyLocked`.
- **`nfse-processor.service.ts`**:
  - usa o ambiente da DPS (`:40`, `:61`, `:71`, `:136`, `:154`, `:156`);
  - trata o E0014 e verifica a titularidade da nota (seção 7.1);
  - usa a nova classificação de falha de transporte;
  - os textos de eventos passam a citar o ambiente correto.
- **`nfse-event-processor.service.ts`**:
  - usa o ambiente do evento e do documento (`:48`, `:62`, `:70`, `:129`, `:136`);
  - E0822 recebe o texto fixo;
  - aplica a classificação de transporte.
- **`nfse-document-actions.service.ts`**:
  - remove os bloqueios de produção (`:46`, `:66`);
  - `lockDocument` trava a empresa primeiro (seção 6.3);
  - `openSubstitution` aplica a trava da empresa.
- **`nfse-readiness.service.ts`**:
  - o ambiente vem da empresa;
  - o item "Tipo de emissão" vira "Nota real habilitada" (só em produção);
  - "Série não encontrada" em produção;
  - `connection()` usa o ambiente e a série da empresa.
- **`jobs/nfse-worker.service.ts`**:
  - novo resultado `RETRY` (não enviado por falha de conexão), reagendado com o mesmo backoff do UNKNOWN;
  - varredura de alertas (seção 9).
- **`nfse-pdf.ts`**:
  - `nfseDocumentPdf` é reescrito sobre `danfse-layout.ts`, sem `orderCode` no conteúdo;
  - o cabeçalho da prévia muda de "DANFSe v2.0" para "Prévia da NFS-e".
- **`sales/sales.service.ts`**: `prepare` deixa de buscar série (`:109-116`) e grava `fiscal_series_id = null`. O schema da API mantém o campo como opcional e ignorado.
- **`fiscal/fiscal.service.ts`**: `seriesConfigurationLocked` deixa de considerar `sales` (`:121`).
- **`backend/package.json`**: adiciona `qrcode`. Justificativa: QR Code obrigatório pela NT 008; a biblioteca já é usada no workspace do frontend.
- **Frontend (D12):**
  - **Remover o bloco fiscal:**
    - tirar `<NfseSaleActions>` de `features/sales/SaleEditor.tsx:373` e de `features/sales/SaleDetailPanel.tsx:83`;
    - apagar o componente `NfseSaleActions`, `NfseEmissionHistory.tsx` e `NfseDocumentActions.tsx`, se não houver outro uso;
    - os auxiliares exportados de `NfseSaleActions.tsx` (`nfsePermissions`, `openNfseDocumentPdf`, `openNfsePreviewPdf`, `download`) vão para um módulo próprio (ex.: `features/fiscal/nfse-helpers.ts`), mantendo os imports de `NfseRowAction`, `SaleActionsMenu` e `SalesPage`;
    - o painel lateral continua existindo para os casos em que ainda abre, só sem a parte fiscal.
  - **`NfseRowAction.tsx`** (botão da linha):
    - com `emitMode === 'SUBSTITUTION'` e permissão `correct`, o botão vira **"Emitir substituta"**, que gera a prévia em segundo plano e emite, como o "Emitir NFS-e";
    - com `companyLocked`, o botão aparece desabilitado com **"Nota travada, aguarde."**, e o estado é consultado periodicamente também nesse caso;
    - o aviso de falha deixa de dizer "Abra o pedido para ver o motivo".
  - **`SaleActionsMenu.tsx`** (menu ⋯):
    - o motivo da recusa segue a D15 (modal global e texto na linha); o item "Ver motivo da rejeição" não existe;
    - Cancelar e Substituir seguem como estão, respeitando `companyLocked` na substituição.
  - **`NfseRejectionNotices.tsx`** (novo, montado no `WorkspaceLayout`): modal global de recusas (D15, seção 9.2).
  - **"Retomar processamento" e "Consultar resultado"** saem da tela do usuário. O worker retenta sozinho, e o operador resolve pelo alerta no log (seção 9) e pela rota de reconciliação, que continua no backend.
  - Texto de ajuda do Tipo de emissão em `CompanyPage.tsx`.
  - Renomear qualquer "DANFSe v2.0" da prévia.
  - Adicionar o tipo `companyLocked` em `api/client.ts`.

  Nenhuma outra mudança de interface.
- **Base em andamento:** o diff não commitado (`companies.nfse_environment`, migração `0068`, ajustes de prévia e prontidão) faz parte desta entrega.

## 6. Fluxo de dados e resolução de ambiente

### 6.1 Caminho principal (nota real)
1. Cadastro da empresa: Tipo de emissão = PRODUCTION.
2. **Prévia** (`POST /sales/:id/nfse/preview`), em transação `repeatable read`:
   - ambiente = empresa, ou documento original na substituição;
   - série padrão ativa e compatível desse ambiente;
   - grupos, verificações e XSD do ambiente;
   - o hash inclui ambiente, série e `contractVersion`.
3. **Emissão** (`POST /sales/:id/nfse/emissions`). Antes da transação: idempotência e verificação da prévia. Na transação:
   1. trava a empresa;
   2. confere se há pendência;
   3. trava a venda;
   4. confere o estado fiscal da venda;
   5. trava a série;
   6. reconstrói o snapshot e compara o hash;
   7. reserva os números e grava solicitação, DPS e outbox `nfse.process`.
4. **Worker**:
   1. assina;
   2. valida no XSD do ambiente da DPS;
   3. envia para a URL do ambiente da DPS;
   4. autoriza depois de conferir identidade, `tpAmb`, titularidade (assinatura), valores e substituição;
   5. grava `nfse_documents.environment = dps.environment` e coloca `nfse.archive` na outbox.
5. **Cancelamento** (`POST /fiscal/nfse/documents/:id/cancel`): o evento herda o ambiente do documento, e o worker o envia ao endpoint desse ambiente.

### 6.2 Regras de resolução
- A troca do Tipo de emissão vale só para prévias e emissões novas. O que já está em andamento segue no ambiente gravado.
- A substituição usa o ambiente da nota original, porque `chSubstda` precisa existir no mesmo ambiente [I]. A série é a padrão desse ambiente. Se não existir, aparece "Série não encontrada".
- A cobertura de itens e o estado fiscal da venda (`sale-fiscal-state.ts`) continuam sem separar ambientes (D4).
- **Competência:** vale `dCompet`, não a data atual. A substituta mantém a competência da original (regras E0061/E0063 do Simples) [R, `nfse-preview.service.ts:104-118`]. Por isso a substituição de uma nota de 2026 continua possível em 2027.

### 6.3 Trava da empresa (D8)
- **Pendência** = existe `nfse_dps` da empresa com status RESERVED, READY, SENDING ou UNKNOWN, ou existe `nfse_document_events` da empresa com status PENDING, READY, SENDING ou UNKNOWN. Todos os ambientes contam.
- **Bloqueia:** nova emissão, abertura de substituição e emissão da substituta.
- **Não bloqueia:** pedido de cancelamento, reconciliação ("Retomar processamento") e o processamento das DPS de uma solicitação já aceita. O worker não passa por essa trava; as DPS de uma mesma solicitação seguem pela ordem da série, como hoje.
- **Locks.** A ordem é sempre empresa → venda → série/documento.
  - Emissão: `SELECT … FROM companies WHERE id = $1 FOR NO KEY UPDATE`, no lugar do `FOR SHARE` atual em `:45`. Duas emissões da mesma empresa passam a ser serializadas, e quem chega depois enxerga a pendência criada pela primeira.
  - Pedido de cancelamento e abertura de substituição: `FOR SHARE` na empresa, dentro de `lockDocument`. Eles não bloqueiam uns aos outros, mas se serializam com a emissão. Assim um cancelamento recém-criado nunca escapa da checagem da emissão.
  - Um `UPDATE` em `companies` (por exemplo, trocar o Tipo de emissão) espera as transações fiscais em curso.
- **Força do mecanismo:** não há constraint simples para "uma emissão pendente por empresa", porque uma solicitação tem várias DPS. A invariante fica garantida pelo lock exclusivo na linha da empresa somado à checagem na mesma transação, coberta por teste de concorrência.
- **Exibição:** a prévia ganha o erro `NFSE_COMPANY_LOCKED` e `GET` do estado fiscal da venda devolve `companyLocked: true`. Os dois são apenas indicativos; quem decide é a checagem na transação.
- **Regra da mesma venda (já existente, D13):** o cancelamento continua recusado se houver solicitação em andamento na **mesma venda** (`nfse-document-actions.service.ts:48`), com a mensagem atual. Não é a trava da empresa.

## 7. Erros e mensagens

| Código | Gatilho | Onde aparece | Texto exato | Efeito |
|---|---|---|---|---|
| `SERIES_NOT_FOUND` | Empresa em PRODUCTION sem série ativa e compatível | Prévia, prontidão, teste de conexão | Série não encontrada | Sem reserva |
| `DPS_NUMBER_TAKEN` | E0014 com nota alheia, ou consulta após timeout acha nota alheia | Histórico da emissão (`lastError`) | Essa numeração já está preenchida, busque a sequência correta para emitir a nota | DPS REJECTED, nada gravado em `nfse_documents` |
| `SEFIN_CONNECTION` | Falha de rede ou TLS sem alerta de certificado; HTTP 404 | Histórico e teste de conexão | Não foi possível conectar à SEFIN Nacional. Nada foi emitido. Tente novamente em alguns minutos. | Se `notSent`: reenvio automático (`RETRY`) e, ao esgotar, descarte automático da DPS (9.1); senão UNKNOWN |
| `SEFIN_CERTIFICATE` | HTTP 401/403, ou alerta TLS de certificado do cliente | Histórico e teste de conexão | A SEFIN Nacional recusou o certificado da empresa. Nada foi emitido. Confira se o certificado A1 é o e-CNPJ da empresa e está válido. | Se `notSent`: descarte automático da DPS (9.1); senão UNKNOWN |
| `CANCEL_DEADLINE` | Evento rejeitado com E0822 | Cancelamento | O prazo definido pelo município para cancelar esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e. | Evento REJECTED |
| `SUBSTITUTION_DEADLINE` | DPS substituta rejeitada com E0050 | Histórico da emissão | O prazo definido pelo município para substituir esta nota terminou. Solicite a análise fiscal do cancelamento no Portal Nacional da NFS-e. | DPS REJECTED; a substituição continua aberta e pode ser desfeita |
| `COMPETENCE_2027_UNSUPPORTED` | Competência maior que 2026-12-31 | Prévia e emissão | Notas com competência a partir de 01/01/2027 ainda não podem ser emitidas: o GestãoNF está se adequando ao IBS/CBS do Simples Nacional. | Bloqueia |
| `NFSE_COMPANY_LOCKED` | Pendência na empresa (D8) | Venda, prévia, emissão, substituição | Nota travada, aguarde. | 409, sem reserva |
| `PRODUCTION_UNAVAILABLE` | `NFSE_PRODUCTION_ENABLED` diferente de `true`, pacote não registrado, ou URL ausente ou fora do host | Prévia, prontidão, emissão | Emissão de nota real indisponível no momento. Contate o suporte. | Bloqueia |

Em todos os casos, a resposta crua da SEFIN fica em `nfse_transmission_attempts` e é anexada ao `lastError` quando existir. O texto fixo vem na primeira linha.

### 7.1 Titularidade da nota (E0014 e timeout)
- **Ao receber E0014 no envio:** consulta `GET /dps/{id}` e depois `GET /nfse/{chave}`, e executa `verifyOwnership` (abaixo).
  - Se a nota for nossa, autoriza.
  - Se for alheia, vai para `DPS_NUMBER_TAKEN`.
  - Se a consulta falhar, fica UNKNOWN e o caminho de consulta atual continua.
- **No caminho UNKNOWN** (consulta após timeout): uma nota encontrada passa pelo mesmo `verifyOwnership`. Se for alheia, vai para `DPS_NUMBER_TAKEN`.
  - É seguro rejeitar porque a identidade da DPS é única na SEFIN: se a nota encontrada não é nossa, a nossa DPS não foi autorizada [I].
- **`verifyOwnership`:** o `SignatureValue` da `ds:Signature` filha do elemento `DPS` embutido na NFS-e devolvida deve ser igual ao `SignatureValue` de `nfse_dps.signed_xml`, comparando sem espaços em branco. Também confere o Id da `infDPS` e o `tpAmb`.
  - [R] Nas 5 notas autorizadas em homologação no banco local, a assinatura embutida é idêntica à nossa.
  - [I] Outro sistema não reproduz a mesma assinatura, porque `dhEmi` e `verAplic` diferem.
- A verificação de valores que já existe continua valendo, como segunda checagem.

### 7.2 Classificação de transporte [I: confirmar em ensaio]
- **Erro antes do `secureConnect` do socket TLS:** nada foi enviado (`notSent = true`).
  - Alerta TLS de recusa do certificado do cliente → `CERTIFICATE`. Exemplos de código: `ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED`, `ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE`, `…CERTIFICATE_UNKNOWN`.
  - Demais (`ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, falha na validação do certificado do servidor) → `CONNECTION`.
- **Alerta TLS de certificado do cliente depois do `secureConnect`, sem nenhum byte de resposta HTTP:** também `CERTIFICATE` com `notSent`. No TLS 1.3 a verificação do certificado do cliente acontece depois do handshake, e o servidor aborta sem processar a requisição.
- **Qualquer outro erro depois do `secureConnect`:** `UNCERTAIN`. Mantém o fluxo atual (UNKNOWN e consulta).

## 8. DANFSe (NT 008 v1.02)

**Requisitos [F, NT 008]:**
- Um DANFSe por nota, em **página única**, A4 retrato, conforme o modelo do Anexo I e as coordenadas do item 2.4.5. Para N notas, o PDF tem N páginas.
- **Somente dados presentes no XML** (item 2.1). Saem do PDF:
  - o número do pedido;
  - o rodapé "gerado pelo GestãoNF";
  - a marca d'água "HOMOLOGAÇÃO".
- O campo que não couber é truncado com reticências. Informações Complementares tem limite de 2.000 caracteres e preserva a linha de totais aproximados.
- **QR Code:**
  - URL `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=<chave de 50 posições>`, com a chave tirada do Id de `infNFSe` sem o prefixo "NFS";
  - tamanho mínimo de 1,52 cm, posicionado conforme o modelo;
  - texto complementar em 3 linhas, 6 pt: "A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e".
- **Tarja "NFS-e SEM VALIDADE JURÍDICA"**: negrito, 9 pt, vermelho, abaixo de "Documento Auxiliar da NFS-e", **somente quando `tpAmb` = 2**.
- Marcas d'água **"CANCELADA"** e **"SUBSTITUÍDA"** conforme o status do documento.
- O cabeçalho traz o ambiente gerador (`ambGer`) e o tipo de ambiente (`tpAmb`), e a chave aparece num bloco único.
- **Totais Aproximados dos Tributos** são obrigatórios em Informações Complementares (nota 10), a partir de `totTrib`.
- Blocos não aplicáveis (destinatário igual ao tomador, sem intermediário, operação sem ISSQN) usam os textos de supressão do item 2.3.
- **Fonte:** Liberation Sans (OFL, com as mesmas métricas da Arial), no lugar de Arial e MS Sans Serif, que não podem ser redistribuídas.
  - [I] É um desvio tipográfico aceito pelo usuário. Tamanhos mínimos e posições seguem a NT.

**Prévia:** mantém o layout livre, título "Prévia da NFS-e", sem QR Code e sem chave.

**Desempenho:** a renderização é sob demanda no download e não há etapa de renderização no navegador. Não há requisito adicional.

## 9. Proteção operacional

**Chave dos certificados** (`docs/operations/nfse-producao.md`, seção "Chave dos certificados"):
- O que a `FISCAL_CERTIFICATE_ENCRYPTION_KEY` protege, e como a rotação funciona com `KEY_ID` e `PREVIOUS_KEYS` [R, `certificate.service.ts:141`, `:161`].
- Onde guardar: cofre de senhas, com cópia offline, nunca no repositório. O `.env` está no `.gitignore` [R].
- Usar uma chave própria para nota real, diferente da atual de desenvolvimento.
- **Restauração:** restaurar o dump do banco e a chave num banco isolado e executar a prontidão até o certificado ser lido.
- **Perda da chave:** os clientes reenviam os certificados. XMLs e documentos não se perdem.

**Alerta em log (D7):**
- Varredura a cada 5 minutos no `NfseWorkerService`. Condições:
  - (a) DPS em UNKNOWN com `next_action_at` nulo (tentativas esgotadas);
  - (b) DPS ou evento pendente com `updated_at` há mais de 30 minutos;
  - (c) `integration_outbox` com tópico `nfse.*` em FAILED.
  - Uma linha `integration_outbox` `nfse.*` em FAILED cujo recurso já chegou ao destino final é encerrada como COMPLETED pela varredura, preservando o `last_error`. Os destinos finais são: DPS AUTHORIZED ou REJECTED, evento REGISTERED ou REJECTED, documento arquivado. A reconciliação cria uma tarefa nova, e sem esse encerramento a antiga voltaria ao log depois de cada reinício. O descarte da D14 por outbox FAILED usa uma consulta própria dos candidatos (`nfse.process` com DPS RESERVED ou READY e `sent_at` nulo), independente do teto do alerta. (Acrescentado após a revisão da E7.)
- Cada ocorrência nova gera `logger.error({ event: 'nfse_operator_alert', condition, resourceType, resourceId, companyId })`, só com IDs.
- **Deduplicação:** um `Set` em memória no worker, com chave `condition:resourceType:resourceId`. A cada varredura, as chaves que deixaram de ocorrer são removidas.
  - Limitação aceita: depois de reiniciar o worker, cada ocorrência ainda ativa é registrada uma vez de novo.
  - Não precisa de tabela, porque o sistema roda com um único worker local.
- Limiares como constantes no próprio worker.

### 9.1 Descarte automático de DPS nunca enviada (D14)

**Para que serve:** uma DPS que não consegue seguir depois da reserva não pode ficar pendente, porque travaria a empresa (D8). Hoje, uma falha de preparação deixa a DPS em `RESERVED`/`READY` e encerra a tarefa da fila sem nova tentativa (`nfse-processor.service.ts:100-104`, `jobs/nfse-worker.service.ts:35`) [R]. Ela só voltava a andar por "Retomar processamento", que sai da tela (D12).

**Camadas:**
1. **Antes da DPS (já existe e passa a valer também na nota real):** a prévia, rodada em segundo plano pelo botão da linha, confere cadastros e XSD e devolve **todas as pendências de uma vez**, sem criar DPS nem gastar número.
2. **Depois da reserva, sem envio:** a função `discardUnsentDps(companyId, dpsId, reason)` (no `NfseProcessorService` ou num serviço próprio do módulo fiscal) é chamada automaticamente pelo worker.

**Quando é chamada:**
- falha de preparação (certificado ilegível, XSD inválido no worker, configuração indisponível, nota real desligada depois do clique);
- certificado recusado pela SEFIN (`SEFIN_CERTIFICATE` com `notSent`);
- falha de conexão comprovadamente sem envio (`SEFIN_CONNECTION` com `notSent`), **depois de esgotadas** as novas tentativas automáticas (`RETRY`);
- tarefa `nfse.process` da outbox que terminou em FAILED, encontrada pela varredura da seção 9.

**Pré-condições** (verificadas numa transação, com `FOR UPDATE` na DPS; se alguma falhar, a função não descarta e a DPS segue o caminho atual):
- o status é `RESERVED` ou `READY`;
- `sent_at` é nulo;
- não existe tentativa de envio em `nfse_transmission_attempts` cujo resultado seja incerto. Tentativas com `notSent = true` não impedem o descarte.

**Efeitos na mesma transação:**
- a DPS vai para `REJECTED`, com `lastError` = mensagem fixa correspondente (seção 7) ou o motivo da falha de preparação; status final, que **não conta como pendência** (D8);
- é gravado um evento de emissão `DISCARDED` com o motivo, para auditoria;
- a tarefa da outbox ligada à DPS é encerrada; o worker confere o status antes de agir, então um processamento concorrente não envia a DPS;
- o status da solicitação de emissão é recalculado;
- os itens da venda deixam de estar cobertos e a venda pode emitir de novo. A nova emissão gera uma **DPS nova, com novo número** (correção de rejeição já existente);
- **o número não volta para a série:** fica pulado.

**Para o usuário:** a nota aparece como não autorizada. O texto da linha ("Não autorizada: …") e o modal de quem pediu mostram a causa (D15), e a trava "Nota travada, aguarde." some na hora.

**Fora do descarte:** DPS com resultado incerto (`SENDING`, `UNKNOWN`, `sent_at` preenchido ou tentativa de envio sem `notSent`). Ela continua sendo consultada automaticamente. Só quando as consultas se esgotam cai no alerta ao operador (seção 9), para reconciliação.

### 9.2 Avisos de recusa (D15)

- **O que é recusa.** Solicitação de emissão: todas as DPS chegaram ao destino final e ao menos uma foi `REJECTED` (inclui a emissão parcial). Cancelamento: evento em `REJECTED`. Motivo: o primeiro `lastError` das DPS rejeitadas, ou "Motivo não informado pela SEFIN Nacional.".
- **Regra única do desfecho atual.** `latestSaleOutcomes` (`nfse-rejections.ts`) calcula, por venda, o desfecho final mais recente entre emissões e cancelamentos, pela ordem de criação (os pedidos da mesma venda são serializados, D8/D13). Pedido em andamento não conta. A mesma regra serve ao texto da venda (`fiscalNotice` no estado da venda) e ao modal.
- **Quem pediu.** Já gravado em `created_by_user_id` (solicitação, DPS e evento); emissões do Nero gravam o usuário vinculado.
- **Endpoint por usuário, em todas as empresas dele.** `GET /fiscal/nfse/my-rejections`, só com o `AccessGuard`, sem `X-Company-Id`. Candidatos: emissões e cancelamentos pedidos pelo usuário, nas empresas ativas em que ele tem `sales.access`, com `notice_closed_at` nulo. Um candidato vira aviso quando é uma recusa e continua sendo o desfecho final mais recente da venda. Desfechos não recusados e recusas superadas são encerrados na própria consulta (encerramento idempotente), e a confirmação do usuário também encerra. No máximo 20 avisos por resposta, do mais antigo para o mais novo. Não há limite de tempo. A resposta traz `watch`, verdadeiro quando o usuário tem pedido em andamento.
- **Confirmação.** `POST /fiscal/nfse/my-rejections/:kind/:id/acknowledge` (204). Só o autor e só recusa com desfecho final: pedido em andamento, recurso de outro usuário ou id inexistente recebem 404. Idempotente (várias abas).
- **Consultas do shell.** A cada 10 s com `watch`, a cada 5 min sem ele, ao ganhar foco e logo depois de emitir ou pedir cancelamento. Só com usuário autenticado; com 401 ou 403, a consulta para, sem laço e sem mensagem. Erro transitório (rede ou 5xx) não interrompe o ritmo das consultas.
- **Modal.** `<dialog>` nativo com `showModal()`, um aviso por vez, foco em "Entendi", Esc fecha e confirma, foco devolvido ao elemento anterior; entrada por opacidade e transform em 180 ms, sem animação com movimento reduzido; cantos de 8 px.
- **Texto na venda.** "Não autorizada: <motivo>" ou "Cancelamento recusado: <motivo>", em uma linha lógica (`oneLine`), recortado em 2 linhas por CSS, com o texto completo em `title`. Não é focável nem clicável e não é região viva.

## 10. Migrações

- **`0068_company_nfse_environment`** (já no working tree): `companies.nfse_environment` com default `HOMOLOGATION` e CHECK.
- **`0069_nfse_production`:**
  1. `UPDATE sales SET fiscal_series_id = NULL WHERE fiscal_series_id IS NOT NULL;`
     - O dado é derivado e nunca foi usado na emissão.
     - Não há reversão. Ele seria recalculável, mas não será recalculado.
  2. `CREATE INDEX nfse_dps_company_pending_idx ON nfse_dps (company_id) WHERE status IN ('RESERVED','READY','SENDING','UNKNOWN');`
  3. `CREATE INDEX nfse_document_events_company_pending_idx ON nfse_document_events (company_id) WHERE status IN ('PENDING','READY','SENDING','UNKNOWN');`
  Os índices atendem a trava (6.3) e a varredura (9). O schema Drizzle é atualizado junto.
- **`0070_nfse_rejection_notices`** (D15): `notice_closed_at` em `nfse_emission_requests` e `nfse_document_events`; índices parciais `(created_by_user_id) WHERE notice_closed_at IS NULL`; pedidos e eventos com desfecho final já existentes são encerrados (recusas de antes da implantação não abrem modal).
- A remoção da coluna `sales.fiscal_series_id` fica para uma migração futura, fora desta Spec.

## 11. Testes (`backend/tests/nfse-production.test.ts`, permanentes)

Banco isolado (fixtures recuperadas) e stub de `NationalNfseClient` que registra ambiente, URL e corpo. Ligação com os riscos entre parênteses.

1. **Ambiente na emissão:** empresa em PRODUCTION → solicitação, DPS e documento em PRODUCTION, URL de produção. Troca de ambiente entre prévia e emissão → 409 sem reserva. (Ambiente errado)
2. **Eventos:** documento HOMOLOGATION com a empresa em PRODUCTION → cancelamento e substituição no endpoint e ambiente de homologação. (Ambiente errado)
3. **`tpAmb`:** DPS e pedido de evento com 1 ou 2 conforme o ambiente; retorno com `tpAmb` divergente é recusado e não grava documento. (Integridade)
4. **"Série não encontrada":** empresa em PRODUCTION sem série → texto exato, `nextNumber` inalterado, nenhuma DPS. (Reserva indevida)
5. **Numeração preenchida:**
   - E0014 seguido de consulta que devolve nota com outra assinatura → REJECTED, texto exato, sem documento;
   - timeout seguido de consulta com nota alheia → idem;
   - E0014 com a nossa assinatura → AUTHORIZED.

   (Nota alheia registrada como nossa)
6. **2027:** competência 2027-01-01 bloqueia com o texto exato; 2026-12-31 passa. (D1)
7. **Host:** produção recusa o host de Produção Restrita e aceita só o registrado; homologação recusa o de produção. (Envio ao ambiente errado)
8. **Trava da empresa:**
   - DPS pendente na venda A bloqueia emissão e substituição na venda B com "Nota travada, aguarde.";
   - cancelamento pendente também bloqueia;
   - pendência só em homologação bloqueia emissão em produção;
   - duas emissões em vendas diferentes via `Promise.all` → exatamente uma reserva;
   - solicitação com 2 grupos processa as 2 DPS;
   - pedido de cancelamento com pendência em outra venda é aceito;
   - pendência resolvida (AUTHORIZED ou REJECTED) libera.

   (Concorrência)
9. **Nota de homologação trava a venda:** com nota de homologação autorizada, emissão em produção da mesma venda → `NFSE_ALREADY_AUTHORIZED`. Depois de registrar o cancelamento, a emissão é liberada. (D4)
10. **DANFSe:** 1 nota resulta em 1 página (contada com `pdf-lib`); o texto do QR é a URL com a chave; a tarja aparece só com `tpAmb` = 2; o PDF não contém o número do pedido. (NT 008)
11. **Descarte automático (D14):**
    - falha de preparação no worker → DPS `REJECTED` com o motivo e evento `DISCARDED`; a trava da empresa some; nova emissão gera DPS nova com o número seguinte;
    - certificado recusado com `notSent` → descartada com o texto fixo de certificado;
    - conexão com `notSent` → novas tentativas e, ao esgotar, descartada com o texto fixo de conexão;
    - DPS com `sent_at`, em `SENDING`/`UNKNOWN` ou com tentativa de envio incerta → **não** é descartada;
    - descarte concorrente com o processamento do worker → a DPS não é enviada depois de descartada;
    - erro de dados na prévia → nenhuma DPS criada, todas as pendências na mesma mensagem.

    (Nota real perdida ou duplicada)
12. **Avisos de recusa (D15):**
    - autor × outro usuário × usuário sem vínculo com a empresa;
    - confirmação idempotente, só do autor e só de recusa com desfecho final (pedido em andamento → 404);
    - vínculo ativo sem `sales.access` não vê nem encerra;
    - recusa superada por aprovação não aparece e é encerrada; recusa com emissão em andamento continua aparecendo;
    - `watch` com pedido em andamento;
    - regra do texto da venda: andamento não apaga, aprovação e cancelamento registrado apagam, recusa nova substitui;
    - a 0070 encerra os avisos de tudo o que já tem desfecho final.

**Comandos:** `npm run test -w backend -- nfse-production` mais typecheck e lint dos workspaces.

## 12. Procedimento de ativação da nota real

Registrado também em `docs/operations/nfse-producao.md`.

1. Confirmar no Portal Nacional a publicação dos endpoints novos da SEFIN e do ADN para 1.02 e do pacote XSD 1.02 de produção. Guardar URL, data e versão.
2. Conferir no Swagger de produção as rotas e os campos usados:
   - `POST /nfse`, `GET /dps/{id}`, `GET /nfse/{chave}`;
   - `POST`/`GET` de eventos;
   - `dpsXmlGZipB64`, `nfseXmlGZipB64`, `pedidoRegistroEventoXmlGZipB64` e o formato da consulta de eventos.

   Divergências viram ajuste no cliente antes de seguir.
3. Copiar o pacote oficial, **sem alterações manuais**, para `backend/src/fiscal/contracts/production-<AAAAMMDD>/`.
4. Preencher a entrada PRODUCTION de `nfse-environments.ts`: `contractId = national-production-<AAAAMMDD>`, `schemaDir` e `allowedHost` (o host publicado).
5. No `.env`: `NFSE_SEFIN_PRODUCTION_URL=<base publicada>` e `NFSE_PRODUCTION_ENABLED=true`.
6. Rodar a suíte da seção 11.
7. Na empresa piloto:
   - Tipo de emissão = Produção;
   - criar a série de produção com o próximo número livre (conferir se o CNPJ já emitiu por outro software);
   - executar o teste de conexão.
8. Emitir a nota piloto de baixo valor e competência de 12/2026. Conferir no Portal Nacional, baixar o XML e o DANFSe e escanear o QR Code.
9. Conferir o cancelamento numa nota piloto.
10. Se algo falhar: `NFSE_PRODUCTION_ENABLED=false`. As DPS pendentes ficam travadas até a reconciliação.

## 13. Riscos

| Risco | Mitigação |
|---|---|
| O pacote ou os endpoints 1.02 de produção atrasam [F: não publicados até a verificação de 07/12] | Produção desligada; seção 12 pronta para executar. |
| A release 4 (Simples), prevista para 24/12 nos dois ambientes sem janela de teste [F, fontes secundárias], altera regras que valem também para 2026 | Acompanhar as publicações; rejeições aparecem com a resposta crua; gerador isolado num só ponto. |
| [I] A SEFIN exigir `IBSCBS` em janeiro para uma competência de 12/2026 | E0850 é por competência; se houver rejeição, ela aparece sem efeito fiscal; tratar na Spec de 2027. |
| Rejeições cadastrais na primeira nota real: convênio (E0037/E0038) e IM no CNC (E0116/E0120) [F, Anexo I] | Nota piloto antes do uso; mensagem crua visível. |
| Classificação TLS da recusa de certificado (7.2): a SEFIN pode recusar o certificado do cliente sem alerta TLS. Em TLS 1.3 aparece como `ECONNRESET` depois do handshake e é tratado como incerto (DPS UNKNOWN, empresa travada até a consulta ou o operador); em TLS 1.2 aparece como falha de conexão e a DPS é descartada com o texto de conexão. | As duas classificações são conservadoras e nunca descartam indevidamente. Mitigação: validação local do certificado na prontidão, ensaio do transporte em `docs/operations/nfse-producao.md` e procedimento do operador. Reclassificar `ECONNRESET` como certificado está fora de questão (violaria o RF-17). |
| DPS pendente sem fim (ex.: preparação falhou e a nota real foi desligada depois) trava a empresa | Descarte automático quando nada foi enviado (9.1); alerta (9) e reconciliação pelo operador só no resultado incerto. |
| Reescrever o DANFSe por coordenadas exige muito trabalho e tem risco de layout | Tabela única em `danfse-layout.ts`; teste de página única e de QR; conferência visual na nota piloto. |
| Colisão de numeração com software anterior | Texto fixo mais avanço manual da série; titularidade conferida pela assinatura. |

## 14. Decisões em aberto

Nenhuma. O cancelamento na mesma venda foi resolvido em D13 e o descarte de DPS em D14.

## 15. Fontes

- Endpoints por ambiente: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/apis-prod-restrita-e-producao/apis-prod-restrita-e-producao
- Releases 1 a 3 da NT 009 em produção em 07/12/2026, com endpoints novos e v1.01 em paralelo: https://www.gov.br/nfse/pt-br/noticias/releases-1-2-e-3-da-nota-tecnica-009-entram-em-producao-em-07-de-dezembro
- NT 009 v1.02 (itens 2.11 e 2.17): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-009-se-cgnfse-v1-02.pdf
- NT 008 v1.02 (DANFSe; API de DANFSe suspensa em 03/08/2026): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-008-se-cgnfse-danfse-20260714-v1-02.pdf
- Anexo I de produção v1.01-20260209 (E0014, E0050, E0006, E0037/E0038, E0116/E0120, faixas de série): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-i-sefin-adn-dps-nfse-snnfse-v1.01-20260209.xlsx
- Anexo I da Produção Restrita 20261124: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/producao-restrita/anexo_i-sefin_adn-dps_nfse-snnfse_prodrest-v1-01-20261124.xlsx
- Anexo II de produção (E0822): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-ii-sefin-adn-pedregevt-evt-snnfse-v1.01-20260122.xlsx
- Documentação atual (pacote XSD v1.01-20260209): https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/documentacao-atual
- Ato Técnico Conjunto 13/2026 (NT 009 v1.02 aprovada): https://cgibs.gov.br/upload/arquivos/202612/01174325-ato-tecnico-conjunto-13-2026-dfes-nfse-dere.pdf
- Receita Federal: Simples no Emissor Nacional desde 01/11/2026 e IBS/CBS em 2027: https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/agosto/simples-nacional-nfs-e-nacional-sera-obrigatoria-para-me-e-epp-a-partir-de-1o-de-novembro-de-2026
- Secundárias (release 4 em 24/12; URLs 1.02 ainda não publicadas): https://github.com/Fm-s/open-nfse/issues/4 · https://www.mixvale.com.br/2026/12/07/nfs-e-ganha-novos-endpoints-e-funcionalidades-em-7-de-dezembro-de-2026/
- Repositório: `backend/src/fiscal/*`, `backend/src/jobs/nfse-worker.service.ts`, `backend/database/src/schema.ts`. Evidência de assinatura embutida: consulta somente leitura em `nfse_documents` e `nfse_dps` do banco local, em 07/12/2026.

---

**Suposições:**
- Um único processo worker local.
- O pacote 1.02 de produção mantém a estrutura da DPS validada na Produção Restrita.
- A empresa piloto é MEI ou ME/EPP com prestação no próprio município.

**Fora do escopo / recomendações separadas:** atualizar a nota do Obsidian [[GestãoNF - Emissão Fiscal]]. Ela ainda cita `homologation-20261020` e "nenhuma nota autorizada", divergindo do código.

---

## Adendo D16 (08/12/2026): produção no leiaute 1.01 até a publicação do 1.02

> Linha da tabela §3: **D16, Produção temporariamente no leiaute 1.01 (NT 004)** (08/12/2026, decisão do Pedro depois da nota piloto recusada com E1235). Cada ambiente tem o seu leiaute: HOMOLOGATION 1.02, PRODUCTION 1.01, com o pacote oficial `esquemas-xsd-v1.01-20260209`. Substitui a ativação provisória com o pacote de homologação (`808410f`). A troca para 1.02 vira mudança de configuração.

**Contexto.** Em 08/12/2026 a SEFIN marcou as Releases 1-3 da NT 009 como implantadas em produção, mas não publicou os endpoints 1.02 nem o pacote XSD 1.02. Os endpoints atuais seguem nos layouts da NT 004 durante a transição, e a adequação recomendada é até 01/01/2027. A piloto em 1.02 voltou E1235 (`versao` inválida em TVerNFSe). A DPS `bc6cef69-…` ficou REJECTED e o número 1 da série ficou pulado (D14).

**Decisão.**
1. **Leiaute no registro.** `EnvironmentDefinition.layoutVersion: '1.01' | '1.02'` em `nfse-environments.ts`. Só os montadores leem esse campo:
   - **DPS (`buildDps`):** concentra num só ponto as diferenças entre as versões. No 1.01 não há `finNFSe` nem `indDest`, e `cNBS` vem depois de `xDescServ`. No 1.02 os dois campos existem e `cNBS` vem antes.
   - **Pedido de evento:** muda só o atributo `versao`.
   - `NFSE_LAYOUT_VERSION` deixa de existir.
2. **Pacote de produção.** `backend/src/fiscal/contracts/production-20260209/` recebe o pacote oficial inteiro (10 XSD). Valores da entrada PRODUCTION: `layoutVersion: '1.01'`, `contractId: 'national-production-20260209'`, `schemaDir: 'production-20260209'`, `allowedHost: 'sefin.nfse.gov.br'`. `services.json` e `nbs-codes.json` continuam únicos, na pasta da homologação. As correções locais ficam comentadas com "GestaoNF 08/12/2026":
   - **TSSerieDPS:** `^0{0,4}\d{1,5}$` vira `0{0,4}\d{1,5}`, porque o libxml2 lê `^` e `$` como literais.
   - **Q1, resolvida pelo Pedro em 08/12/2026:** as mesmas 4 correções de chave alfanumérica da homologação, em TSChaveNFSe, TSIdNFSe, TSIdPedRegEvt e TSIdEvento. A SEFIN gera chaves com o código final alfanumérico. A validação local é só uma checagem prévia e não pode ser mais rígida que a SEFIN a ponto de travar o cancelamento de uma nota real. A validade legal da nota vem da validação e da autorização da SEFIN.
3. **Retorno.** A NFSe 1.01 autorizada passa pelo mesmo parser e é gravada; gera DANFSe e o envio ao contador sem mudança. Divergência de esquema vira `SCHEMA_WARNING` e a nota não se perde.
4. **Limitação aceita do 1.01:** o pacote recusa CNPJ alfanumérico de prestador e tomador. A prévia de produção bloqueia com `XML_SCHEMA` antes de reservar número.
5. **Troca para 1.02** (24/12 ou quando publicarem): copiar o pacote novo para `production-<AAAAMMDD>/` e mudar `layoutVersion`, `contractId`, `schemaDir` e `allowedHost` da entrada PRODUCTION, além da URL no `.env`. O montador não muda. Antes de trocar, não pode haver DPS nem evento de produção pendente e já assinado. O procedimento fica em `docs/operations/nfse-producao.md`.
6. A nota piloto e o cancelamento ficam com o Pedro.

**O que esta decisão substitui na Spec:**
- D10, no ponto "só com o pacote oficial 1.02".
- §1: "a DPS sai em 1.02" passa a ser "a versão depende do ambiente".
- §5: valores da entrada PRODUCTION, mais o campo `layoutVersion`.
- §12, passos 1, 3 e 4: passa a ser permitida a correção local comentada (âncoras no libxml2 e chave alfanumérica).
- §13: o 1º risco.
- A suposição "o pacote 1.02 de produção mantém a estrutura".
- §11 ganha o item 13: leiaute por ambiente.

**Fora do escopo:** o DANFSe lê `finNFSe` em `IBSCBS/finNFSe` (`nfse-pdf.ts:247`), mas o montador 1.02 emite esse campo direto em `infDPS`. A "finalidade" sai vazia nos dois leiautes. O problema é anterior a esta mudança; tratar separado, se a NT 008 exigir.

### Correção da D16 (08/12/2026, revisão da E11): substitui o item 4 e a Q1

**4. Chave e CNPJ alfanuméricos.** A validação local não pode ser mais rígida que a SEFIN. A chave segue `ACCESS_KEY_PATTERN` (`nfse-contract.ts:13`): `[0-9]{8}(1[0-9]{14}|2[0-9A-Z]{14})[0-9]{17}[0-9A-Z]{10}`. A inscrição ocupa as posições 10 a 23, e o código final, nas posições 41 a 50, pode ter letras.
- **Os dois pacotes usam esse padrão nos 4 tipos:** TSChaveNFSe; TSIdNFSe (`NFS` + chave); TSIdPedRegEvt (`PRE` + chave + `[0-9]{6}`); TSIdEvento (`EVT` + chave + `[0-9]{9}`). Cada correção vem comentada "GestaoNF 08/12/2026".
- **Por que a homologação também muda:** ela tinha só 3 correções. O TSIdNFSe dela não era corrigido, e toda nota com cauda alfanumérica gerava `SCHEMA_WARNING`. O TSChaveNFSe dela aceitava letras nas posições 7 a 20, e não nas 10 a 23; o mesmo erro tinha ido para a produção na E11 e iria para o pacote 1.02 na troca.
- **CNPJ alfanumérico continua barrado em produção:** o TSCNPJ do 1.01 só aceita dígitos, e isso não muda. A prévia de produção com prestador ou tomador alfanumérico traz `XML_SCHEMA` e não reserva número. A homologação aceita.
