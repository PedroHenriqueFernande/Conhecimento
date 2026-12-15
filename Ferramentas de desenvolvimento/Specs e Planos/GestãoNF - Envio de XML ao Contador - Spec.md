# GestãoNF - Envio de XML ao Contador - Spec

Status: aguardando aprovação do Pedro
Data: 08/12/2026
Repositório: `C:\Users\pedro\Documents\GitHub\GestaoNF` (branch main, depois do commit 7935854 "Feat: Emissão de produção")
Escopo: backend (NestJS/Fastify, API e worker), banco (Drizzle), pacote `@gestaonf/permissions` e frontend (React + Vite)

## 1. Objetivo

Hoje o XML de uma NFS-e só pode ser baixado uma nota de cada vez. Esta funcionalidade entrega à contabilidade da empresa os XMLs oficiais das NFS-e de produção autorizadas, mês a mês, de três formas:

1. **Baixar:** o usuário escolhe Ano e Mês e baixa uma pasta compactada (zip) com os XMLs.
2. **Enviar:** o usuário envia essa mesma pasta por e-mail para o e-mail da contabilidade cadastrado na empresa.
3. **Envio automático:** todo dia 1º, o sistema envia ao contador, sozinho, a pasta do mês anterior, desde que o e-mail da contabilidade esteja preenchido.

## 2. Escopo

**Dentro do escopo**
- Novo campo "E-mail contabilidade" no cadastro da empresa.
- Nova tela "Envio de XML" (`/envioxml`) no grupo Fiscal do menu lateral, com permissão própria.
- Rotas de API para resumo do mês, download do zip, envio ao contador e histórico.
- Suporte a anexo na base de e-mails transacionais (Resend). Esta é a primeira função a usar anexo.
- Envio automático mensal executado pelo worker.
- Histórico com os 12 envios mais recentes, aberto num modal.

**Fora do escopo**
- Regra de emissão ou competência retroativa (fica para uma Spec separada).
- Notas canceladas ou substituídas e XMLs de eventos de cancelamento no pacote.
- Agrupamento por competência (`dCompet`) e criação de coluna de competência.
- Exportação de "ano inteiro" ou de "todo o período".
- Retenção ou limpeza dos zips guardados.
- Mais de um e-mail de contabilidade por empresa.
- Ações do Nero ligadas a esta função.
- Reply-To diferente do padrão da plataforma.
- Atualização da nota "GestãoNF - Emissão Fiscal" do Obsidian. Ela ainda diz que o cancelamento em produção não está disponível, mas o código de main já o libera.

## 3. Contexto do sistema existente

**XML oficial**
- O XML oficial fica em `nfse_documents.official_xml` (`backend/database/src/schema.ts:933`). Ele é gravado na mesma transação que muda a DPS para `AUTHORIZED` (`backend/src/fiscal/nfse-processor.service.ts:235`).
- `authorized_at` recebe o `dhProc` da SEFIN.
- `environment` vale `HOMOLOGATION` ou `PRODUCTION`. `status` vale `AUTHORIZED`, `CANCELLED` ou `SUBSTITUTED`.
- Depois da autorização, uma cópia vai para o R2 (`nfse.archive`, `nfse-processor.service.ts:248-255`). Para esta funcionalidade, o banco é a fonte de verdade.

**Fuso da empresa:** `companies.timezone` (padrão `America/Sao_Paulo`, `schema.ts:273`).

**Base de e-mails**
- A tabela `email_messages` funciona como outbox. O despachante faz polling de 1 em 1 segundo (`backend/src/emails/email-dispatch.service.ts`).
- O envio ao Resend é feito por REST, com Idempotency-Key e timeout de 15 s (`backend/src/emails/resend-provider.service.ts`).
- `EmailsService.enqueueInTx` (`backend/src/emails/emails.service.ts:57`) tem chave lógica e hash por empresa, limite diário por empresa, bloqueio de destinatário suprimido e restrição de destinatário em modo de teste.
- Hoje não há suporte a anexo. Decisões da base em `backend/src/emails/ARCHITECTURE.md`.
- O autor do e-mail (`created_by_user_id`) precisa ser membro ativo da empresa (FK em `schema.ts:78` e checagem no despachante).

**Tarefas periódicas:** são `setInterval` no worker com estado no banco (`backend/src/jobs/nero-retention-worker.service.ts`), registradas em `backend/src/jobs/worker.module.ts`.

**Pendência fiscal:** `pendingDpsQuery` e `pendingEventQuery` em `backend/src/fiscal/company-fiscal-lock.ts`, com os status em `sale-fiscal-state.ts`.

**Permissões e telas**
- O catálogo fica em `packages/permissions/src/catalog.ts` e as telas em `packages/permissions/src/screens.ts` (grupo `fiscal` já existe).
- Uma chave nova muda os CHECKs `account_members_permissions_chk` e `user_invitations_permissions_chk`, como fez a migration `0060_finance_manual_entries.sql`.

**Frontend**
- Modelo de tela de uma empresa só: `frontend/src/features/fiscal/FiscalPage.tsx` (`useCompanyFilter(..., 'single')`).
- Modal nativo reutilizável: `frontend/src/components/RegistrationDialog.tsx`, que usa `<dialog>`.
- Visual do modal da empresa: classes `company-modal*` em `frontend/src/styles.css:140`.
- Download em blob: `requestBlob` em `frontend/src/api/client.ts`.
- Formulário da empresa: `frontend/src/features/companies/CompanyPage.tsx:227-245`, grade de 3 colunas.

**Banco:** `bytea` já é um `customType` em `schema.ts:29`. Não existe dependência de zip no projeto.

## 4. Regras de negócio

- **RN1. O que entra no pacote:** somente documentos de `nfse_documents` da empresa com `environment = 'PRODUCTION'` e `status = 'AUTHORIZED'` no momento da geração. Homologação, canceladas e substituídas não entram.
- **RN2. Mês da nota:** é o mês de `authorized_at` no fuso `companies.timezone`. O período vai de 00:00 do dia 1 até antes de 00:00 do dia 1 do mês seguinte, no horário local. O cálculo é feito no SQL com `AT TIME ZONE`, num único ponto, `nfse-xml-export.service.ts`.
- **RN3. Período:** é sempre um único mês (Ano + Mês). Não existe exportação de vários meses.
- **RN4. Mês futuro:** mês posterior ao mês corrente no fuso da empresa é recusado. O mês corrente é permitido e traz as notas autorizadas até o momento.
- **RN5. Mês sem notas:**
  - Download e envio manual são recusados.
  - Na tela, os dois botões ficam desabilitados, com aviso.
  - O envio automático não manda e-mail e registra o envio como "sem notas" (`EMPTY`).
- **RN6. Estrutura do zip:**
  - Nome do arquivo: `XMLs-<CNPJ>-AAAA-MM.zip`.
  - Uma única pasta `AAAA-MM/`, com um arquivo `NFSe-<número>-<chave>.xml` por nota.
  - O conteúdo de cada arquivo é exatamente `official_xml`, em UTF-8.
  - Ordem: `authorized_at` e depois número.
  - O CNPJ vem de `companies.tax_id`. Se estiver vazio, usar `empresa`.
  - Do número, remover caracteres fora de `[0-9A-Za-z-]`, como o download individual já faz (`nfse.controller.ts:113`).
- **RN7. Limite do anexo:** o zip enviado por e-mail tem no máximo 10 MB (10.485.760 bytes). Acima disso:
  - o envio manual é recusado com orientação para baixar;
  - o envio automático é registrado como falha `TOO_LARGE`;
  - o download continua sem limite.
- **RN8. E-mail da contabilidade:** um único endereço por empresa, opcional, com a mesma validação do e-mail da empresa (`z.email().max(254)`). Só quem tem `company.edit` pode alterá-lo.
- **RN9. Envio manual:**
  - Exige o e-mail da contabilidade cadastrado.
  - O destinatário gravado é uma cópia do valor no momento do envio.
  - Repetir a mesma Idempotency-Key devolve o mesmo resultado.
  - Chaves diferentes geram envios diferentes: um reenvio intencional é permitido.
- **RN10. Envio automático:**
  - Vale para empresas ativas, disponíveis (`companyAvailable`) e com e-mail da contabilidade.
  - Roda entre o dia 1 e o dia 5 do mês, a partir das 06:00, no horário local da empresa.
  - Envia o mês anterior.
  - No máximo um registro automático por empresa e mês, garantido por índice único parcial. Isso vale também para `EMPTY` e `FAILED`: o sistema não tenta de novo sozinho, e o usuário pode enviar manualmente.
- **RN11. Adiamento:**
  - Nos dias 1 a 4, o envio automático é adiado enquanto a empresa tiver, em produção:
    - DPS em andamento reservada antes do fim do período; ou
    - cancelamento em andamento.
  - No dia 5, o envio sai mesmo assim, e um log registra o adiamento vencido.
- **RN12. Autor do envio automático:** o titular da conta (`accounts.owner_user_id`). Se ele não for mais membro ativo da empresa, o envio é registrado como falha `SENDER_UNAVAILABLE`.
- **RN13. Permissão:** a chave nova `fiscal.xml_export` ("Envio de XML ao contador", sem dependências) cobre a tela e as quatro rotas. O titular da conta libera a chave para os membros.
- **RN14. Histórico:** mostra os 12 envios mais recentes da empresa, manuais e automáticos. Status exibido:

  | Exibido | Condição |
  |---|---|
  | Na fila | Envio `QUEUED` e e-mail em `QUEUED`, `SENDING` ou `RETRYING` |
  | Enviado | E-mail `ACCEPTED` e entrega que não é `FAILED`, `BOUNCED`, `COMPLAINED` ou `SUPPRESSED` |
  | Falhou | Envio `FAILED`, ou e-mail `FAILED`, `UNKNOWN` ou `CANCELED`, ou entrega `FAILED`, `BOUNCED`, `COMPLAINED` ou `SUPPRESSED` |
  | Sem notas | Envio `EMPTY` |

  A derivação fica numa única função do serviço de envio.
- **RN15. Máscara do destinatário:** fora do cadastro da empresa, o endereço aparece mascarado: primeiro caractere da parte local, depois `***@`, depois o domínio completo. Exemplo: `c***@escritorio.com.br`. A máscara é feita numa única função do backend.

## 5. Solução e decisões principais

- **Pacote e envio:**
  - Um serviço único monta o zip (`nfse-xml-export.service.ts`) e serve ao download, ao envio manual e ao automático.
  - Cada envio cria um registro em `accountant_xml_deliveries`. Na mesma transação, gera o zip e chama `enqueueInTx` com o anexo.
  - O despachante de e-mail existente faz o envio, com retentativa, idempotência e controle de entrega.
- **Anexo numa tabela própria (`email_attachments`):** o despachante lê a linha inteira de `email_messages` a cada segundo. Os bytes não podem entrar nessa leitura.
- **Zip com a dependência `fflate`:** não tem dependências próprias e gera o zip em streaming.
- **Agendamento por varredura de hora em hora no worker:** segue o padrão existente e recupera o envio se o worker estiver parado no dia 1.

Alternativas descartadas:
- Enviar o e-mail de dentro da requisição HTTP: fura o outbox e não tem retentativa.
- Zip no R2, anexado na hora do envio: escrita fora da transação e objetos órfãos.
- Link de download no e-mail: a `ARCHITECTURE.md` desaconselha, e o link exporia dados pessoais.
- BullMQ repetível: ainda exigiria deduplicação no banco e não recupera o envio perdido.
- `archiver`: árvore de dependências grande.
- Zip escrito à mão: risco de formato sem ganho.

## 6. Arquivos

**Criar**

| Arquivo | Responsabilidade |
|---|---|
| `backend/database/drizzle/0071_<nome gerado>.sql` + `meta/` | Migration gerada pelo drizzle-kit (seção 7) |
| `backend/src/fiscal/nfse-xml-export.service.ts` | Resolve o período no fuso da empresa, consulta as notas elegíveis, monta o resumo, gera o zip (streaming para download e buffer limitado a 10 MB para envio), nomes de arquivo e máscara do destinatário |
| `backend/src/fiscal/accountant-xml-delivery.service.ts` | Envio manual idempotente, envio automático do mês (janela, adiamento, registro), histórico e derivação do status exibido |
| `backend/src/fiscal/nfse-xml-export.controller.ts` | As quatro rotas (seção 8) |
| `backend/src/jobs/accountant-xml-worker.service.ts` | Tick de hora em hora que chama a automação mensal |
| `frontend/src/features/fiscal/XmlDeliveryPage.tsx` | Tela `/envioxml`: empresa, Ano/Mês, resumo, botões e confirmação de envio |
| `frontend/src/features/fiscal/XmlDeliveryHistoryDialog.tsx` | Modal de histórico (consulta própria, só quando aberto) |

**Modificar**

| Arquivo | Mudança |
|---|---|
| `backend/database/src/schema.ts` | `companies.accountingEmail`, índice novo em `nfseDocuments`, tabelas `emailAttachments` e `accountantXmlDeliveries` |
| `packages/permissions/src/catalog.ts` | Chave `fiscal.xml_export` |
| `packages/permissions/src/screens.ts` | Tela `'fiscal-xml': { path: '/envioxml', label: 'Envio de XML', group: 'fiscal', menu: true, requires: 'fiscal.xml_export' }`, depois de `fiscal-tax` |
| `backend/package.json` | Dependência `fflate` |
| `backend/src/fiscal/nfse.schemas.ts` | Esquemas de período, de envio e de chave |
| `backend/src/fiscal/fiscal.module.ts` | Registrar controller e serviços, importar `EmailsModule` e exportar `AccountantXmlDeliveryService` para o worker |
| `backend/src/emails/emails.service.ts` | `enqueueInTx` com anexo opcional, que também entra no hash |
| `backend/src/emails/email-dispatch.service.ts` | Carregar os anexos da mensagem reservada e enviá-los |
| `backend/src/emails/resend-provider.service.ts` | `attachments` no payload e timeout de 60 s quando houver anexo |
| `backend/src/emails/ARCHITECTURE.md` | Registrar o suporte a anexo (seção "Extensões previstas") |
| `backend/src/jobs/worker.module.ts` | Registrar `AccountantXmlWorkerService` |
| `backend/src/companies/companies.schemas.ts` | `accountingEmail: z.email().max(254).nullable().optional()` |
| `frontend/src/api/client.ts` | Tipos e chamadas novos; `accountingEmail` em `CompanyInput` e `CompanyProfile` |
| `frontend/src/features/companies/CompanyPage.tsx` | Campo "E-mail contabilidade" (seção 10.1) |
| `frontend/src/components/company-filter.ts` | `'fiscal-xml'` em `CompanyFilterScreen` |
| `frontend/src/features/permissions/screens.ts` | Ícone da tela nova (lucide, ex.: `FileArchive`) |
| `frontend/src/main.tsx` | Rota `/envioxml`, título da página e `lazy` da tela |
| `frontend/src/features/fiscal/fiscal.css` | Estilos da tela e do modal |

## 7. Modelo de dados (migration 0071)

**`companies`**
- `accounting_email varchar(254) NULL`.

**`nfse_documents`**
- Índice `nfse_documents_company_env_authorized_idx (company_id, environment, authorized_at)`.

**`email_attachments` (nova)**

| Coluna | Tipo |
|---|---|
| `id` | uuid PK, default random |
| `email_message_id` | uuid NOT NULL, FK `email_messages(id)` ON DELETE RESTRICT |
| `filename` | varchar(180) NOT NULL |
| `content_type` | varchar(80) NOT NULL |
| `content` | bytea NOT NULL (`customType` existente) |
| `size_bytes` | integer NOT NULL |
| `sha256` | char(64) NOT NULL |
| `created_at` | timestamptz NOT NULL default now() |

- UNIQUE `(email_message_id, filename)`.
- CHECK `size_bytes BETWEEN 1 AND 10485760`.
- CHECK `length(btrim(filename)) > 0`.

**`accountant_xml_deliveries` (nova)**

| Coluna | Tipo |
|---|---|
| `id` | uuid PK |
| `company_id` | uuid NOT NULL, FK `companies(id)` RESTRICT |
| `period` | date NOT NULL |
| `trigger` | varchar(16) NOT NULL |
| `requested_by_user_id` | uuid NULL, FK `users(id)` RESTRICT |
| `request_key` | uuid NULL |
| `request_hash` | char(64) NULL |
| `recipient` | varchar(254) NOT NULL |
| `document_count` | integer NOT NULL |
| `zip_size_bytes` | integer NULL |
| `status` | varchar(16) NOT NULL |
| `failure_code` | varchar(40) NULL |
| `email_message_id` | uuid NULL, FK `email_messages(id)` RESTRICT |
| `created_at` | timestamptz NOT NULL default now() |

CHECKs:
- `extract(day from period) = 1`
- `trigger IN ('MANUAL','AUTOMATIC')`
- `(trigger = 'MANUAL') = (requested_by_user_id IS NOT NULL AND request_key IS NOT NULL AND request_hash IS NOT NULL)`
- `status IN ('QUEUED','EMPTY','FAILED')`
- `(status = 'QUEUED') = (email_message_id IS NOT NULL)`
- `(status = 'FAILED') = (failure_code IS NOT NULL)`
- `document_count >= 0`
- `status <> 'EMPTY' OR document_count = 0`
- `trigger = 'AUTOMATIC' OR status = 'QUEUED'` (manual nunca grava `EMPTY` nem `FAILED`)

Unicidade e índices:
- UNIQUE INDEX parcial `accountant_xml_deliveries_auto_uq (company_id, period) WHERE trigger = 'AUTOMATIC'`.
- UNIQUE `(company_id, request_key)`.
- Índice `(company_id, created_at DESC, id DESC)`.

`failure_code` aceita: `TOO_LARGE`, `RECIPIENT_NOT_ALLOWED`, `RECIPIENT_SUPPRESSED`, `SENDER_UNAVAILABLE`.

**Permissões:** a geração do drizzle refaz `account_members_permissions_chk` e `user_invitations_permissions_chk` com `fiscal.xml_export`, como na 0060.

**Compatibilidade:** só há colunas e tabelas novas e uma coluna que pode ficar vazia, então nada quebra o código em execução. As tabelas atuais são pequenas e a criação normal do índice é aceitável. A migration precisa estar aplicada antes de subir a API e o worker novos.

## 8. Contratos de API

Todas as rotas usam `AccessGuard`, `CompanyGuard` (header `X-Company-Id`) e `@RequirePermission('fiscal.xml_export')`. Toda consulta filtra por `company_id`. Os erros de negócio seguem o formato existente `{ code, message }`. A falta de permissão devolve o texto único `PERMISSION_DENIED_MESSAGE`.

Esquema de período (query ou body): `year` inteiro de 2000 a 2100, `month` inteiro de 1 a 12, objeto estrito. Inválido gera 400 pelo `parseInput`.

### 8.1 `GET /fiscal/nfse/xml-export/summary?year=&month=`

Retorno 200:

```json
{
  "period": "2026-11",
  "currentPeriod": "2026-12",
  "firstYear": 2026,
  "documentCount": 14,
  "fileName": "XMLs-12345678000190-2026-11.zip",
  "accountingEmail": { "configured": true, "masked": "c***@escritorio.com.br" }
}
```

- `currentPeriod` é o mês corrente no fuso da empresa.
- `firstYear` é o ano local da primeira nota de produção autorizada, ou `null` se não houver nenhuma.
- Com o e-mail da contabilidade vazio, vem `accountingEmail: { "configured": false, "masked": null }`.
- Erros: 422 `XML_PERIOD_FUTURE`.

### 8.2 `GET /fiscal/nfse/xml-export?year=&month=`

- Retorno 200 com `Content-Type: application/zip`, `Content-Disposition: attachment; filename="XMLs-<CNPJ>-AAAA-MM.zip"` e `Cache-Control: private, no-store`. O corpo é enviado em streaming.
- Erros: 422 `XML_PERIOD_FUTURE` e 422 `XML_PERIOD_EMPTY`. Não há limite de tamanho.

### 8.3 `POST /fiscal/nfse/xml-deliveries`

- Header `Idempotency-Key` (uuid, `nfseIdSchema`). Body `{ "year": 2026, "month": 11 }`.
- Retorno 202 com o envio no formato da seção 8.4.
- Repetir a chave com o mesmo body devolve 202 com o mesmo envio.

Erros:

| Status | Código | Mensagem |
|---|---|---|
| 409 | `XML_DELIVERY_KEY_REUSED` | "Esta solicitação já foi usada para outro envio." (mesma chave com outro período) |
| 422 | `XML_PERIOD_FUTURE` | "Escolha um mês que já começou." |
| 422 | `XML_PERIOD_EMPTY` | "Não há notas de produção autorizadas em MM/AAAA." |
| 422 | `ACCOUNTING_EMAIL_MISSING` | "Cadastre o e-mail da contabilidade no cadastro da empresa." |
| 422 | `XML_PACKAGE_TOO_LARGE` | "O arquivo passou de 10 MB e não pode ir por e-mail. Use Baixar pasta com XMLs." |

Também chegam ao cliente, sem alteração, os erros que a base de e-mail já devolve:
- 503: e-mail desativado;
- 400: destinatário não permitido em modo de teste;
- 409: destinatário rejeitado ou marcado como spam;
- 429: limite diário da empresa.

Nesses casos, nada é gravado (rollback).

### 8.4 `GET /fiscal/nfse/xml-deliveries`

Retorno 200 com os 12 envios mais recentes, ordenados por `created_at` decrescente:

```json
{ "items": [ {
  "id": "uuid",
  "createdAt": "2026-12-01T09:00:12Z",
  "period": "2026-11",
  "recipientMasked": "c***@escritorio.com.br",
  "trigger": "AUTOMATIC",
  "documentCount": 14,
  "status": "SENT",
  "failureCode": null
} ] }
```

`status` é um entre `QUEUED`, `SENT`, `FAILED` e `EMPTY` (RN14). `failureCode` só vem quando a falha é do próprio envio (`TOO_LARGE` etc.).

### 8.5 Empresa

`PUT/POST` da empresa aceitam `accountingEmail` (string de e-mail ou `null`). Campo ausente mantém o valor atual. `GET /companies/:id` devolve `accountingEmail`. Se o presenter filtrar colunas, o campo precisa ser incluído.

## 9. Fluxos

### 9.1 Envio manual (`AccountantXmlDeliveryService.sendManual`)

1. Validar body e chave. O `request_hash` é o sha256 de `{year, month}`.
2. Abrir uma transação.
3. Se já existe envio com `(company_id, request_key)`:
   - hash igual: devolver o existente;
   - hash diferente: 409.
4. Resolver o período e recusar mês futuro.
5. Ler `accounting_email`. Se estiver vazio, 422.
6. Contar as notas. Se não houver, 422.
7. Gerar o zip em buffer limitado. Se passar de 10 MB, 422.
8. Gerar o `id` do envio e chamar `enqueueInTx(tx, { companyId, userId }, { to, subject, message }, 'accountant-xml/<deliveryId>', 'ACCOUNTANT_XML', anexo)`.
9. Inserir o envio com status `QUEUED` e `email_message_id`.
10. Commit e 202.

**Clique duplo simultâneo:** a violação de unicidade em `(company_id, request_key)` é capturada (helper de código Postgres de `backend/src/common/validate.ts`), e o envio existente é relido e devolvido.

### 9.2 Envio automático (`runMonthlyAutomation(now)`, chamado pelo worker de hora em hora e no boot)

1. Se `emailConfig().enabled` for falso, não fazer nada.
2. **Candidatas, numa única consulta.** Empresas com:
   - `status = 'ACTIVE'`, `companyAvailable` e `accounting_email` preenchido;
   - dia local (`now() AT TIME ZONE timezone`) entre 1 e 5 e hora local a partir das 6;
   - sem envio `AUTOMATIC` para o mês anterior local.

   A consulta devolve `companyId`, `timezone`, `ownerUserId` e `period`.
3. **Para cada candidata, numa transação própria.** A falha de uma empresa não interrompe as outras.
   1. `pg_advisory_xact_lock` em `accountant-xml:<companyId>:<period>`. Reconferir se já existe envio automático. Se existir, encerrar.
   2. Se o dia local estiver entre 1 e 4 e houver pendência de produção (RN11), encerrar sem gravar. Log `accountant_xml_deferred`. No dia 5, seguir e registrar o log `accountant_xml_deferral_expired`.
   3. Contar as notas. Se não houver, inserir `EMPTY` e encerrar.
   4. Gerar o zip. Se passar de 10 MB, inserir `FAILED/TOO_LARGE` e encerrar.
   5. `enqueueInTx` com o titular da conta como autor, depois inserir `QUEUED`.
4. **Recusas da base de e-mail no passo 3.5.** A transação é desfeita e, numa transação nova (com nova reconferência sob o lock), registra-se:
   - 400 de modo de teste: `FAILED/RECIPIENT_NOT_ALLOWED`;
   - 409 de supressão: `FAILED/RECIPIENT_SUPPRESSED`;
   - 403 de membro ausente: `FAILED/SENDER_UNAVAILABLE`.

   O 429 (limite diário) e erros inesperados não gravam nada. O próximo tick tenta de novo dentro da janela.
5. O índice único parcial é a garantia final contra dois workers ou dois ticks. Um conflito desfaz a transação e é tratado como "já feito".
6. Logs estruturados só com IDs, período, contagem e resultado. Sem endereço de e-mail e sem XML.

**Pendência de produção (RN11):** é a mesma consulta de `pendingDpsQuery`/`pendingEventQuery`, com os filtros `environment = 'PRODUCTION'` e, para a DPS, `reserved_at < fim do período`. Os status vêm de `sale-fiscal-state.ts` e são aplicados com o helper `statusIn`.

### 9.3 Download

1. Resolver o período e recusar mês futuro ou vazio.
2. Ler as notas em lotes, em ordem.
3. Escrever no zip em streaming direto na resposta.

O mesmo montador da seção 9.1 é usado, sem limite de tamanho.

## 10. E-mail e frontend

### 10.0 E-mail

- **Remetente e Reply-To:** os da configuração da plataforma, sem exceção ao ADR.
- **Finalidade:** `ACCOUNTANT_XML`. A chave lógica é `accountant-xml/<deliveryId>`.
- **Assunto:** `XMLs das NFS-e de MM/AAAA - <nome fantasia>`. O texto é cortado para caber em 200 caracteres, sem quebra de linha.
- **Mensagem** (texto simples, renderizada por `renderEmail`):

  ```
  Olá,

  Segue em anexo o arquivo XMLs-<CNPJ>-AAAA-MM.zip com os XMLs das NFS-e de produção autorizadas no mês.

  Empresa: <razão social, ou nome fantasia se não houver>
  CNPJ: <CNPJ formatado>
  Mês: MM/AAAA
  Quantidade de notas: N

  Este é um e-mail automático, não responda.
  ```

- **Anexo:** o zip, com `content_type` `application/zip`.
- **`enqueueInTx`:** recebe um parâmetro opcional `attachment: { filename, contentType, content: Buffer }`.
  - O hash da mensagem inclui `filename` e o sha256 do conteúdo.
  - A linha de `email_attachments` é inserida na mesma transação da mensagem.
  - Mensagens sem anexo continuam iguais.
- **Despachante:** depois de reservar a mensagem, lê os `email_attachments` dela e manda ao Resend `attachments: [{ filename, content: <base64> }]`.
  - A retentativa usa os mesmos bytes e a mesma Idempotency-Key.
  - O timeout passa a 60 s quando há anexo.
  - O limite de 10 MB brutos fica abaixo dos 40 MB do Resend depois do base64.

### 10.1 Cadastro da empresa (`CompanyPage.tsx`)

- A linha fica E-mail | E-mail contabilidade | Telefone / WhatsApp, cada um com 1/3 da largura (o E-mail perde o `wide`).
- Novo campo `field('accountingEmail', 'E-mail contabilidade', { type: 'email', placeholder: 'contabilidade@escritorio.com.br', hint: 'Recebe os XMLs das notas todo dia 1º.' })`.
- Incluir o campo em `emptyForm` e em `toInput` (`optional('accountingEmail')`).
- Edição desabilitada sem `company.edit`, como os demais campos.

### 10.2 Tela "Envio de XML" (`/envioxml`)

**Estrutura e dono de cada estado**
- `XmlDeliveryPage`:
  - Usa `WorkspaceLayout` e o seletor de empresa `CompanyFilter` no modo `single`, com as empresas que abrem `fiscal-xml` (padrão de `FiscalPage.tsx:44-47`).
  - O formulário interno recebe `key={companyId}`: trocar de empresa reinicia Ano, Mês, confirmação e mensagens.
  - Estado local: `year`, `month` (padrão: mês anterior), `confirmKey` (uuid criado ao abrir a confirmação; `null` quando fechada), `historyOpen`.
  - Derivado no render: lista de anos (de `firstYear` até o ano de `currentPeriod`; só o ano corrente se `firstYear` for `null`), meses futuros desabilitados, botões habilitados ou não.
- Dados do servidor (TanStack Query):
  - `['xml-export-summary', companyId, year, month]`;
  - `['xml-deliveries', companyId]`, habilitada só com o modal aberto e invalidada depois de um envio bem-sucedido.
- Download e envio são `useMutation`.

**Interação**
- Ano e Mês são `<select>` nativos com `<label>`.
- Ao trocar o ano, se o mês ficar no futuro, o handler ajusta o mês para o último permitido. Isso é feito no handler, não num Effect.
- O resumo mostra "N notas de produção autorizadas em MM/AAAA" e o destinatário mascarado.
- **Mês sem notas:** os dois botões ficam desabilitados, com o aviso "Não há notas de produção autorizadas em MM/AAAA."
- **Sem e-mail da contabilidade:** "Enviar para o Contador" fica desabilitado, com o aviso "Cadastre o e-mail da contabilidade". O aviso traz um link para `/empresa` se o usuário puder abrir a tela Empresa; caso contrário, o texto pede para falar com quem administra a empresa.
- **"Baixar pasta com XMLs":** `requestBlob`, link temporário com `fileName` do resumo e `revokeObjectURL` depois. Enquanto baixa, o botão fica desabilitado com o texto "Gerando arquivo...".
- **"Enviar para o Contador":** abre a confirmação (`RegistrationDialog`, `<dialog>` nativo) com o destinatário mascarado, o mês e a quantidade de notas.
  - Confirmar chama o POST com `confirmKey`. Repetir o Enter ou o clique usa a mesma chave.
  - Durante o envio, os botões ficam desabilitados e o fechamento é bloqueado.
  - Sucesso: fecha o diálogo e mostra `ActionToast` "Envio para o contador colocado na fila."
  - Erro: mensagem `role="alert"` dentro do diálogo.
- **Botão "Histórico":** abre o `XmlDeliveryHistoryDialog`.
  - Usa o `RegistrationDialog` com o visual do modal da empresa (cabeçalho com sobrescrito "HISTÓRICO DE ENVIOS", tokens e bordas de `company-modal`).
  - Tabela com colunas Data, Mês, Destinatário, Origem (Manual/Automático) e Status (Na fila/Enviado/Falhou/Sem notas).
  - Estados de carregamento, erro com "Tentar novamente" e lista vazia.
- **Perda de acesso (403):** segue o tratamento de `FiscalPage` (`revokeSelection`/aviso).

**Acessibilidade, movimento e desempenho**
- Elementos nativos e toda a tela operável por teclado. Foco devolvido ao botão que abriu o diálogo.
- Avisos de status em `aria-live="polite"`.
- Nenhuma animação nova: os diálogos usam o comportamento existente e respeitam `prefers-reduced-motion`.
- Custo de renderização desprezível (no máximo 12 linhas). A rota é carregada com `lazy`, como `FiscalPage`. Não há medição de desempenho a fazer além do typecheck e do build.

## 11. Segurança e dados pessoais

- Os XMLs contêm dados do tomador (nome, CPF/CNPJ, endereço e e-mail). O envio ao contador tem finalidade contábil e legal da própria empresa.
- **Controles:**
  - permissão própria em todas as rotas;
  - `CompanyGuard` e `company_id` em toda consulta;
  - o destinatário vem do banco, nunca do navegador;
  - só `company.edit` altera o e-mail da contabilidade;
  - confirmação antes do envio manual;
  - cópia do destinatário em cada envio;
  - destinatário mascarado na tela e no histórico;
  - download com `Cache-Control: private, no-store`;
  - logs sem endereço e sem conteúdo.
- **Risco aceito:** não há trilha de auditoria de quem alterou o e-mail da contabilidade (não existe auditoria de cadastro de empresa hoje). Fica como recomendação separada.

## 12. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Envio automático duplicado (dois workers ou ticks) | Lock por empresa e mês, reconferência e índice único parcial |
| Clique duplo no envio manual | Idempotency-Key fixa por confirmação, UNIQUE `(company_id, request_key)` e botões desabilitados |
| Erro de mês na virada UTC × horário local | Período calculado no SQL com o fuso da empresa (RN2) |
| Nota pendente no dia 1 que depois é autorizada no mês anterior | Adiamento até o dia 5 (RN11). Depois disso, o usuário pode reenviar manualmente |
| Anexo grande ou timeout | Limite de 10 MB e timeout de 60 s com anexo. O download não tem limite |
| Resend em modo de teste ou sem domínio | Pré-requisito de go-live. No automático, vira `FAILED/RECIPIENT_NOT_ALLOWED` visível no histórico |
| Contador com e-mail rejeitado | A supressão existente bloqueia. O histórico mostra Falhou |
| Bytes do anexo pesando no polling do outbox | Tabela `email_attachments` separada, lida só na reserva |
| Cliente antigo apagando o e-mail da contabilidade | `.nullable().optional()`: campo ausente preserva o valor |
| E-mail da contabilidade digitado errado | Confirmação com destinatário, permissão e cópia do destinatário. Sem auditoria de alteração (risco aceito) |

## 13. Critérios de aceite

1. O zip de um mês contém só as notas `PRODUCTION`/`AUTHORIZED` da empresa autorizadas naquele mês local, na pasta `AAAA-MM/`, com os nomes da RN6 e conteúdo idêntico a `official_xml`.
2. Uma nota autorizada às 23:59 do último dia, horário de Brasília, entra no mês dela. Uma autorizada às 00:00 do dia 1 entra no mês seguinte.
3. Mês futuro e mês vazio são recusados nas rotas. Na tela, meses futuros ficam desabilitados e um mês vazio desabilita os dois botões com aviso.
4. O envio manual cria um envio, um e-mail e um anexo numa única transação. Repetir a chave não duplica nada. A mesma chave com outro mês devolve 409.
5. Sem e-mail da contabilidade, o envio é recusado com a mensagem da seção 8.3 e a tela mostra o aviso com o caminho para o cadastro.
6. Um zip acima de 10 MB é recusado no envio e o download do mesmo mês funciona.
7. No dia 1 a partir das 06:00 locais, cada empresa elegível recebe exatamente um envio automático do mês anterior, mesmo com execuções concorrentes. Mês vazio grava "Sem notas" sem e-mail.
8. Com pendência fiscal de produção, o automático é adiado nos dias 1 a 4 e sai no dia 5.
9. O e-mail chega com o assunto, o corpo (incluindo "Este é um e-mail automático, não responda.") e o anexo da seção 10.0. A retentativa reenvia os mesmos bytes.
10. O histórico mostra os 12 envios mais recentes com os status da RN14.
11. O cadastro da empresa exibe a linha E-mail | E-mail contabilidade | Telefone, salva, limpa e valida o campo. O campo ausente no payload preserva o valor.
12. O item "Envio de XML" aparece no grupo Fiscal só para quem tem `fiscal.xml_export` em alguma empresa. Sem a chave, as rotas devolvem 403.
13. E-mails sem anexo (convites e testes) continuam funcionando sem mudança.

## 14. Estratégia de testes

Backend em vitest com PostgreSQL real, em `backend/tests/`, reaproveitando `nfse-fixtures.ts` e os kits de `helpers/`, com o transporte do Resend substituído:

- **`nfse-xml-export.test.ts`:**
  - filtro de ambiente e status;
  - bordas de mês em `America/Sao_Paulo` e numa empresa com outro fuso;
  - isolamento entre empresas;
  - nomes e conteúdo do zip (descompactar e comparar);
  - ordem;
  - resumo (`firstYear`, `currentPeriod`, máscara, "não cadastrado");
  - 422 de mês futuro e vazio;
  - 403 sem a chave.
- **`accountant-xml-delivery.test.ts`:**
  - envio manual completo (envio, mensagem e anexo);
  - mesma chave repetida;
  - chave reutilizada com outro período (409);
  - `Promise.all` com a mesma chave (um registro);
  - falta de e-mail;
  - limite de tamanho (limite injetável no teste);
  - recusa da base de e-mail desfazendo tudo.
- **Automação, no mesmo arquivo ou em `accountant-xml-automation.test.ts`:**
  - janela de horário (05:59 não roda, 06:00 roda, dia 6 não roda);
  - `Promise.all` de duas execuções (um registro por empresa e mês);
  - `EMPTY`;
  - adiamento com DPS de produção pendente, e não com DPS de homologação;
  - envio no dia 5;
  - `RECIPIENT_SUPPRESSED`, `RECIPIENT_NOT_ALLOWED` e `SENDER_UNAVAILABLE`;
  - 429 sem registro;
  - empresa inativa ou sem e-mail ignorada;
  - e-mail desativado não faz nada.
- **Anexos no despachante:**
  - o payload enviado tem `attachments` com base64 igual aos bytes gravados;
  - o hash muda com o anexo;
  - a retentativa usa os mesmos bytes;
  - regressão de e-mail sem anexo.
- **Empresa:** salvar, limpar e manter o `accountingEmail` quando ausente; e-mail inválido devolve 400.
- **Permissões:** o CHECK aceita `fiscal.xml_export`; ajustar os testes do pacote `@gestaonf/permissions` que contam ou enumeram chaves e telas.
- **Comandos:** `npm run test -w @gestaonf/api`, `npm run typecheck -w @gestaonf/api`, `npm run typecheck -w @gestaonf/web` e `npm run build -w @gestaonf/web`.

**Frontend:** o projeto não tem pasta `frontend/e2e`, então o roteiro manual é verificável:
- linha do cadastro;
- menu por permissão;
- meses futuros desabilitados;
- mês vazio;
- sem e-mail da contabilidade (com e sem acesso à Empresa);
- download e nome do arquivo;
- confirmação e clique duplo;
- histórico (teclado, Escape e foco devolvido);
- troca de empresa reiniciando o formulário;
- uso só com teclado.

## 15. Pré-requisitos de go-live

1. Domínio próprio verificado no Resend. `RESEND_ENABLED=true`, `RESEND_TEST_MODE=false`, `RESEND_FROM` no domínio verificado e webhook configurado. Sem isso, o e-mail não chega ao contador.
2. Migration 0071 aplicada antes de subir a API e o worker novos.
3. Worker (`worker-main.ts`) em execução, pois é ele que despacha os e-mails e faz o envio automático.
4. Titular libera `fiscal.xml_export` para os membros que vão usar a tela.
5. Testes manuais em modo de teste: o Pedro usa o próprio e-mail (o `RESEND_TEST_RECIPIENT`) como e-mail da contabilidade, o que é permitido em modo de teste.

## 16. ADR: anexos de e-mail guardados no PostgreSQL

**Contexto:** é a primeira função com anexo. O outbox `email_messages` é lido de 1 em 1 segundo, e a retentativa precisa reenviar os mesmos bytes com a mesma Idempotency-Key.

**Decisão:** os anexos ficam congelados em `email_attachments` (bytea), inseridos na mesma transação da mensagem e lidos só quando a mensagem é reservada. O limite é de 10 MB por anexo.

**Alternativas:**
- coluna em `email_messages`: pesaria no polling;
- R2: escrita fora da transação e objetos órfãos;
- remontar o zip na hora do envio: exigiria zip determinístico e o conteúdo poderia mudar.

**Consequências:**
- o banco cresce alguns MB por empresa por mês;
- a retenção fica para uma decisão futura;
- funções futuras com anexo (por exemplo, o DANFSe ao cliente) reutilizam a mesma tabela.

## Suposições

- O worker roda continuamente. Se ficar parado do dia 1 ao dia 5 inteiro, o envio automático daquele mês não acontece e o usuário envia manualmente.
- Se o e-mail da contabilidade for cadastrado entre os dias 1 e 5, o mês anterior é enviado no mesmo dia.
- `companies.timezone` contém sempre um fuso IANA válido. A coluna tem padrão, mas não tem CHECK.

## Perguntas em aberto

Nenhuma bloqueante.

## Recomendações separadas

- Auditoria de alterações no cadastro da empresa, a começar pelo e-mail da contabilidade.
- Política de retenção para `email_attachments`.
- Artigo de ajuda do suporte sobre a tela, em `backend/src/support/help/`. Se existir teste que exija artigo para toda tela, ele passa a ser obrigatório.
- Atualizar a nota "GestãoNF - Emissão Fiscal" do Obsidian, que está desatualizada sobre produção e cancelamento.
