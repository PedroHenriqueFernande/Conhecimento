# GestãoNF - Alíquota efetiva do Simples - Spec

Data: 08/12/2026. Situação: APROVADA pelo Pedro em 08/12/2026 (com a revisão D10/D18/D20 e as decisões [A] D25 a D29). Confirmado na revisão: correção (substituição) e cancelamento continuam com as regras atuais da trava fiscal da venda. Única mudança técnica nessa parte: "Desistir da substituição" compara o conteúdo fiscal dos grupos sem a chave técnica do grupo (D30), para continuar funcionando com notas emitidas antes da 0074.
Relacionadas: [[GestãoNF - NFS-e Produção - Spec]], [[GestãoNF - Nero NFS-e - Spec]] (pausada; a seção 17.3 depende desta), [[GestãoNF - Configurações - Spec]] (migration 0073), [[GestãoNF - Emissão Fiscal]].
Pesquisa: `reports/Tributos aproximados NFS-e Simples.md` (no repositório).

## 1. Objetivo

1. Permitir que a ME/EPP do Simples emita NFS-e pelo GestãoNF. Hoje ela é sempre barrada, porque a prévia exige o percentual de tributos aproximados (`pTotTribSN`) e nenhuma tela o envia.
2. Guardar esse percentual no cadastro da empresa, como faz o Emissor Nacional.
3. Corrigir as falhas apontadas na pesquisa: percentual zero aceito e contrato permissivo.
4. Tirar PIS, COFINS, CSLL e IR do sistema (Controle de tributação, vendas e banco). Eles não têm uso na NFS-e do Simples.

## 2. Escopo

**Dentro**
- Coluna `companies.simples_total_tax_percent` e campo no modal da empresa, só para ME/EPP.
- A prévia resolve o percentual (input da API, depois a nota original na substituição, depois o cadastro) e grava o valor resolvido no snapshot.
- Faixa única: maior que 0 e até 33,00, no schema da empresa, no schema da prévia e no CHECK do banco.
- Contrato do XML com regime explícito.
- Item novo na prontidão. Mensagem `TOTAL_TAX_REQUIRED` apontando para o cadastro.
- `consultar_empresa` (Nero) mostra o percentual.
- Remover PIS, COFINS, CSLL e IR de vez: tela, API e Nero do Controle de tributação; colunas e CHECK no banco; tipo e dados já gravados do snapshot tributário dos itens de venda. INSS e sugestão de retenção do ISS ficam como estão.
- Atualizar a ajuda do site.

**Fora (anotado para quando for necessário; sem prioridade definida)**
- Retenções: ISS retido e INSS de 11% na cessão de mão de obra do Anexo IV.
- Serviço prestado em outro município (caso comum: ISS na sede, sem retenção; as exceções do art. 3º da LC 116 vão junto com retenções).
- Serviços especiais (grupos específicos do código nacional).
- Regime normal (não optante).
- Cálculo automático (RBT12, Anexo, Fator R) e calculadora assistida.
- Percentual por serviço.
- Campo para MEI (continua `indTotTrib=0`).
- Edição do percentual por nota na tela.
- "Atualizado em" e lembrete de revisão do percentual.
- Alteração do percentual pelo Nero.
- Os campos federais do DANFSe (PIS, COFINS, IRRF, CSLL e CP). Eles seguem o layout oficial e leem o XML da nota, que não traz esses valores.

## 3. Contexto do sistema existente

- **Cadastro da empresa:** `PATCH /companies/current` com `company.edit` (companies.controller.ts:33-39). `updateInTx` trava e grava (companies.service.ts:71-90). O schema está em companies.schemas.ts:7-37 (`simplesNationalOption` na l.30). O modal com grade de 3 colunas é `CompanyPage.tsx`, com os helpers `field` e `select` (l.163-175) e o select do Simples na l.231.
- **Prévia:** exige o percentual da ME/EPP (`TOTAL_TAX_REQUIRED`, nfse-preview.service.ts:135) e grava só o input cru em `snapshot.input` (l.141). O input entra no `snapshotHash` (l.18-21). A emissão reconstrói o snapshot com o `preview.input` (nfse-issuance.service.ts:48 e 70).
- **Contrato:** nfse-contract.ts:85 gera `indTotTrib=0` para a opção 2 e `pTotTribSN` para qualquer outra.
- **Processador:** monta o XML a partir do snapshot da DPS na hora de assinar (nfse-processor.service.ts:98).
- **PDF da prévia:** mostra o percentual (nfse-pdf.ts:159). O DANFSe lê `pTotTribSN` do XML (l.295).
- **Bug do zero:** o schema da prévia aceita "0" (nfse.schemas.ts:8), e `!input.simplesTotalTaxPercent` trata "0" como preenchido.
- **Não optante e optante pendente** já são barrados (`SIMPLES_REQUIRED`, nfse-preview.service.ts:48; prontidão l.45).
- **Substituição:** as travas cobrem competência, tomador e valor (nfse-preview.service.ts:120-127), não o percentual.
- **Controle de tributação:**
  - revisões com ISS, PIS, COFINS, CSLL, IR e INSS mais a sugestão de retenção do ISS (fiscal.schemas.ts:7-19);
  - copiadas para o `taxSnapshot` do item da venda (fiscal.service.ts:273-295);
  - `FEDERAL_TAX_UNSUPPORTED` barra a emissão se PIS, COFINS, CSLL, IR ou INSS forem maiores que zero (nfse-preview.service.ts:95);
  - o XML não carrega nenhum desses quatro tributos.
- **Nero:** `consultar_empresa` repassa a prontidão (company-tools.ts:45 e 59-62). `consultar_tributacao` mostra as 6 alíquotas (fiscal-tools.ts:67).
- **Atenção:** a funcionalidade Configurações foi commitada em 2d34534 (com a migration 0073) e alterou arquivos que esta Spec também toca (companies.schemas.ts, nfse.schemas.ts, nfse-document-actions.service.ts, schema.ts). O Plan conferiu as linhas atuais.

## 4. Decisões

Decisões do Pedro (08/12/2026): D1 a D14. Decisões técnicas do Arquiteto: D15 em diante, marcadas com [A].

- **D1. Campo no cadastro da empresa, só para ME/EPP** (opção 3).
  - Rótulo: "Alíquota do Simples Nacional (tributos aproximados)".
  - Hint exata: "Aparece na nota por exigência da Lei 12.741/2012. Não é a alíquota do ISS. Confirme com seu contador se ele usa a alíquota nominal ou a efetiva do último PGDAS-D."
  - Aceita vírgula ou ponto.
- **D2. Sem edição por nota na tela.** O override por nota continua só na API (`simplesTotalTaxPercent` no input da prévia).
- **D3. Faixa: maior que 0 e até 33,00.** Uma constante única para o schema da empresa e o da prévia (corrige o zero). O CHECK do banco usa o mesmo número.
- **D4. A substituta usa o percentual da nota original** (mesma competência). Se a original não tiver, usa o do cadastro.
- **D5. Sem lembrete e sem "Atualizado em".** Não há coluna de data própria.
- **D6. Permissão `company.edit`.**
- **D7. Prévias e DPS em andamento:** nada especial. O `buildDps` tem fallback para snapshots antigos, sem o campo novo.
- **D8. Trocar de regime não apaga nada.** O valor fica guardado e é ignorado fora da ME/EPP; o campo some da tela.
- **D9. `simplesIbsCbsRegime` continua como está.**
- **D10. PIS, COFINS, CSLL e IR deixam de existir no GestãoNF** (Pedro, 08/12/2026, revisão da Spec):
  - saem da tela, da API e do Nero;
  - as colunas `pis_rate_percent`, `cofins_rate_percent`, `csll_rate_percent` e `ir_rate_percent` de `nfse_tax_profile_revisions` são removidas do banco, com o CHECK que as cobre;
  - "Não precisa mostrar em lugar nenhum";
  - ficam ISS, INSS e a sugestão de retenção do ISS.
- **D11. Correções junto:** schema maior que zero; contrato com `=== '3'` explícito e erro para qualquer regime fora de 2 e 3.
- **D12. Prontidão:** ME/EPP sem percentual é ERROR, com mensagem que leva ao cadastro. `TOTAL_TAX_REQUIRED` também passa a apontar o cadastro.
- **D13. Nero `consultar_empresa`** mostra o percentual, só leitura, e herda a pendência da prontidão. Alterar pelo Nero continua `ONLY_ON_WEB_GUIDANCE`.
- **D14. Ajuda do site atualizada.**
- **D15 [A]. Fonte única da regra do percentual em `backend/src/fiscal/simples-regime.ts`**, arquivo já compartilhado entre empresa e fiscal:
  - `SIMPLES_TOTAL_TAX_MAX = 33`;
  - `simplesTotalTaxPercentSchema`: aceita string ou número, troca vírgula por ponto, exige até 2 casas, maior que 0 e no máximo 33, e normaliza para `"N.NN"`;
  - `formatSimplesTotalTax(value)`: `"6.00"` vira `"6,00%"`, para textos.

  O CHECK do banco repete 33 com um comentário apontando a constante (o SQL não importa código).
- **D16 [A]. Resolução na prévia** (`resolveSimplesTotalTax`, dentro de `NfsePreviewService.build`):
  - só para a opção 3, nesta ordem: `input.simplesTotalTaxPercent`; na substituição, o percentual resolvido da nota substituída (`snapshot.simplesTotalTaxPercent ?? snapshot.input.simplesTotalTaxPercent` da DPS dela); `companies.simples_total_tax_percent`;
  - opções 2 e demais: `null`.

  O resultado vai para o campo novo `snapshot.simplesTotalTaxPercent`, e `snapshot.input` continua cru. Assim, mudar o cadastro entre a prévia e a emissão muda o hash e dá "Gere outra prévia", como os demais dados cadastrais.
- **D17 [A]. Fallback de leitura** em `buildDps` e no PDF da prévia: `snapshot.simplesTotalTaxPercent ?? snapshot.input.simplesTotalTaxPercent`.
- **D18. INSS continua na tela e continua barrando a emissão** (Pedro). `FEDERAL_TAX_UNSUPPORTED` passa a olhar só `inssRatePercent > 0`, com a **mensagem atual do sistema, sem mudança**: `Confira a regra de ${serviço}: os tributos federais destacados precisam de um cenário específico.` A sugestão de retenção do ISS (`WITHHOLDING_UNSUPPORTED`) também fica como está.
- **D19 [A]. A API recusa os campos removidos.** Os schemas de revisão são `strictObject`: enviar `pisRatePercent`, `cofinsRatePercent`, `csllRatePercent` ou `irRatePercent` dá 400, como qualquer campo desconhecido. Isso segue o padrão do projeto e evita gravação silenciosa. Uma aba antiga do navegador recebe erro e resolve ao recarregar.
- **D20. A venda deixa de registrar PIS, COFINS, CSLL e IR** (Pedro):
  - `resolveTax` (fiscal.service.ts:273-295) copia para o `taxSnapshot` só `profileId`, `profileName`, `effectiveFrom`, `issRatePercent`, `inssRatePercent` e `issWithholdingSuggestion`;
  - o tipo do jsonb (schema.ts:725) e o `TaxSnapshot` do frontend perdem os 4 campos;
  - o tratamento das chaves já gravadas está na D25.
- **D21 [A]. Sem backfill da alíquota.** A coluna `simples_total_tax_percent` nasce nula. A ME/EPP vê a pendência na prontidão e na prévia até preencher. A única migration de dados desta Spec é a limpeza do snapshot das vendas (D25).
- **D22 [A]. O campo fica logo depois de "Opção pelo Simples Nacional"** e ocupa 2 colunas da grade (`wide`), por causa do rótulo longo. O helper `field` passa a ligar a hint ao input com `aria-describedby`, o que melhora todos os campos do modal sem mudar o visual.
- **D23 [A]. Exibição com vírgula.** O formulário mostra o valor salvo com vírgula ("6,00") e envia o texto digitado. O servidor normaliza (D15).
- **D24 [A]. Nova versão do prompt do Nero**, porque mudam a descrição de `consultar_empresa` e a saída de `consultar_tributacao`.
- **D25 [A]. As chaves antigas do `taxSnapshot` das vendas são apagadas na migration**, não só ignoradas. Motivos:
  1. **Correção, não estética.** A chave do grupo da NFS-e é o hash do objeto `tax` inteiro (nfse-preview.service.ts:96). Ao editar uma venda, os itens que não mudam herdam o snapshot antigo (sales.service.ts:131), com as 4 chaves; um item novo da mesma regra viria sem elas. Ficariam dois grupos para a mesma regra:
     - na emissão, duas NFS-e onde deveria haver uma;
     - na substituição, `SUBSTITUTION_SINGLE_GROUP` bloquearia a substituta.

     Isso acontece mesmo com as chaves valendo `null`, porque presença e ausência de chave mudam o JSON.
  2. **D10.** O Pedro decidiu que os dados não aparecem em lugar nenhum. Guardá-los no jsonb deixaria o tipo mentindo sobre os dados reais.
  3. **Segurança.** A limpeza não altera nenhuma nota emitida nem DPS reservada. A DPS e o processador usam o snapshot e o `groupKey` gravados na própria DPS (nfse-processor.service.ts:92 e 219; sale-fiscal-state.ts:49), e o snapshot da DPS não contém esses campos. A chave de grupo **recalculada** de uma venda antiga muda com a limpeza; por isso o único consumidor que a recalcula e compara com a DPS, "Desistir da substituição", passa a ignorar a chave (D30).

  Alternativa descartada: normalizar o `tax` no código ao montar a chave. Deixaria dado morto no banco e uma regra a mais para manter, contra a D10.
- **D26 [A]. Uma migration só (0074)**, com a parte aditiva e a destrutiva:
  - deploy com API e worker do código antigo parados antes da migration (seção 8.1);
  - o migrator do Drizzle aplica as pendentes numa transação (conferir no Plan);
  - alternativa descartada: duas versões (expandir e depois contrair). O monorepo sobe API, worker e web juntos pelo `compose.yaml`, sem deploy gradual, e duas versões custariam um ciclo a mais sem ganho real.
- **D27 [A]. CHECK das revisões.**
  - `nfse_tax_revisions_rates_chk` é removido;
  - entra `nfse_tax_revisions_inss_chk` (`inss_rate_percent IS NULL OR BETWEEN 0 AND 100`), em paralelo ao `nfse_tax_revisions_iss_chk`;
  - a faixa do INSS não muda.
- **D28 [A]. Revisões que ficam sem nenhuma sugestão continuam existindo.**
  - É o caso das que só tinham PIS, COFINS, CSLL ou IR. Elas são imutáveis e referenciadas pelos itens de venda (`taxProfileRevisionId`).
  - A tela mostra "Não sugerir" nos campos.
  - A venda que usar a regra recebe um snapshot sem percentuais, o que não muda a nota.
  - Para corrigir, o usuário cria uma "Nova revisão", que exige ISS, INSS ou retenção.
  - Não apagamos nada além das colunas.
- **D29 [A]. Backup antes do go-live.** Um dump do banco antes de aplicar a 0074, como procedimento operacional, não como código. É a única volta possível para os valores removidos.
- **D30 [A]. "Desistir da substituição" compara o conteúdo fiscal sem a chave do grupo.**
  - Em `discardSubstitution` (nfse-document-actions.service.ts:111), a comparação entre a venda reconstruída e a DPS original deixa de incluir `group.key`.
  - Motivo: `key` é o hash técnico de `[competence, city, code, nbs, munCode, tax]`. Depois da limpeza D25, o hash recalculado de uma venda antiga nunca mais bate com o gravado na DPS. Sem esta decisão, a desistência de uma substituição aberta antes da 0074, numa venda cuja versão subiu, responderia sempre SALE_CHANGED, de forma irreversível.
  - O conteúdo que vai para a nota continua comparado campo a campo: competência, município, códigos, descrição, valores, regra, retenção e alíquota do ISS, além de tomador, prestador e regime. Saem da comparação só `profileId`, `effectiveFrom` e `inssRatePercent` da regra, que não entram no XML.
  - Alternativa descartada: comparar um `tax` normalizado. O snapshot da DPS não guarda o tax dos itens.

## 5. Regras de negócio

- **RN1. Quem tem o campo:** só empresas com `simplesNationalOption = '3'` (ME/EPP). MEI continua com `indTotTrib=0` (E0710). Não optante e optante pendente continuam barrados antes do XML (E0713 nunca é alcançável).
- **RN2. Valor:** decimal maior que 0 e no máximo 33,00, com até 2 casas. Vírgula ou ponto. Vazio grava nulo.
- **RN3. Precedência na emissão normal:** input da API, depois o cadastro.
- **RN4. Precedência na substituta:** input da API, depois a nota original, depois o cadastro.
- **RN5. Sem valor resolvido para ME/EPP:** a prévia dá `TOTAL_TAX_REQUIRED` (ERROR) e a prontidão mostra o item TOTAL_TAX em ERROR.
- **RN6. Valor congelado na nota:** o valor resolvido vai no snapshot da prévia e da DPS. Mudar o cadastro depois não afeta nota reservada ou emitida.
- **RN7. Cadastro mudou entre a prévia e a emissão:** "Os dados fiscais ou a série mudaram. Gere outra prévia." (mensagem atual, nfse-issuance.service.ts:49). O site emite logo depois da prévia, então na prática é raro.
- **RN8. Troca de regime:** o valor fica guardado. Sai da tela quando a opção não é 3 e reaparece se voltar a ser.
- **RN9. Permissão:** editar exige `company.edit`. Quem tem só `company.access` vê o campo desabilitado (padrão atual do modal).
- **RN10. Contrato:** opção 2 gera `indTotTrib=0`; opção 3 gera `pTotTribSN` com o valor resolvido. Qualquer outra opção, ou a opção 3 sem valor válido, lança erro na montagem e a DPS nunca é transmitida (defesa em profundidade).
- **RN11. Controle de tributação:**
  - cada revisão aceita `effectiveFrom`, ISS (0 a 5), INSS (0 a 100), sugestão de retenção do ISS e observações;
  - é preciso ao menos uma sugestão entre ISS, INSS e retenção;
  - INSS maior que zero na regra de um item barra a emissão com a mensagem atual de `FEDERAL_TAX_UNSUPPORTED` (D18).
- **RN12. Dados antigos de PIS, COFINS, CSLL e IR:**
  - a migration apaga as colunas das revisões e as chaves do snapshot dos itens de venda (D10, D25), sem cópia;
  - a revisão que ficar sem sugestão continua válida (D28);
  - itens de venda antigos com PIS maior que zero deixam de ser barrados na emissão, porque o valor não existe mais;
  - itens com INSS continuam barrados.

## 6. Solução (caminho principal)

```text
Cadastros › Empresa (company.edit) → PATCH /companies/current { simplesTotalTaxPercent: "6,00" }
  → updateCompanySchema (simplesTotalTaxPercentSchema → "6.00") → updateInTx → companies.simples_total_tax_percent
Portal de Serviços › Emitir NFS-e → POST /sales/:id/nfse/preview { expectedSaleVersion }
  → build: resolveSimplesTotalTax (input > original > cadastro) → snapshot.simplesTotalTaxPercent → buildDps (XSD)
  → POST emissions → reconstrução com input cru → mesmo hash → reserva → worker → buildDps → pTotTribSN=6.00
```

## 7. Arquivos

| Arquivo | Mudança |
|---|---|
| `backend/database/src/schema.ts` e migration 0074 | Coluna e CHECK da empresa; remoção das 4 colunas e troca do CHECK das revisões (D27); tipo do `taxSnapshot` sem os 4 campos; limpeza do jsonb (8.1) |
| `backend/src/fiscal/simples-regime.ts` | `SIMPLES_TOTAL_TAX_MAX`, `simplesTotalTaxPercentSchema`, `formatSimplesTotalTax` |
| `backend/src/companies/companies.schemas.ts` | Campo `simplesTotalTaxPercent: simplesTotalTaxPercentSchema.nullable()` |
| `backend/src/fiscal/nfse.schemas.ts` | `simplesTotalTaxPercent: simplesTotalTaxPercentSchema.optional()` (sai a regex atual) |
| `backend/src/fiscal/nfse.types.ts` | `NfseSnapshot.simplesTotalTaxPercent?: string \| null` |
| `backend/src/fiscal/nfse-preview.service.ts` | `resolveSimplesTotalTax`; nova mensagem de `TOTAL_TAX_REQUIRED` (alvo `company`); `FEDERAL_TAX_UNSUPPORTED` só com INSS e mensagem atual (D18) |
| `backend/src/fiscal/nfse-contract.ts` | Regime explícito, erro fora de 2 e 3, fallback D17 |
| `backend/src/fiscal/nfse-pdf.ts` | l.159 lê o valor resolvido com fallback |
| `backend/src/fiscal/nfse-readiness.service.ts` | Item TOTAL_TAX para a opção 3 |
| `backend/src/fiscal/nfse-document-actions.service.ts` | `discardSubstitution` compara os grupos sem `key` (D30) |
| `backend/src/fiscal/fiscal.schemas.ts` | Saem os quatro campos de `taxFields` |
| `backend/src/fiscal/fiscal.service.ts` | `rateValues` e `resolveTax` sem os 4 campos (D20) |
| `backend/src/assistant/tools/company-tools.ts` | `aliquotaSimples` na saída e descrição atualizada |
| `backend/src/assistant/tools/fiscal-tools.ts` | `revisionView` sem pis, cofins, csll e ir |
| `backend/src/assistant/prompt.ts` | Só a nova `NERO_PROMPT_VERSION` |
| `frontend/src/api/client.ts` | `CompanyProfile`/`CompanyInput` com `simplesTotalTaxPercent: string \| null`; `TaxRates` (e, por derivação, `TaxSnapshot`) sem os 4 campos |
| `frontend/src/features/companies/CompanyPage.tsx` | Campo condicional; `emptyForm`, `toForm` (vírgula) e `toInput`; `aria-describedby` no helper `field` |
| `frontend/src/features/fiscal/FiscalPage.tsx` | `blankRevision`, `rateFields` e a cópia da revisão (l.136-139) sem os quatro campos |
| `backend/src/support/help/empresa.md`, `tributacao.md`, `emitir-nfse.md` | Seção 16 |
| `docs/architecture/nfse-series-tax-control.md` | l.61: a tabela de revisões perde os 4 campos |
| `backend/tests/nero-company-fiscal.test.ts` | l.82: o seed troca `pisRatePercent` por outra alíquota que mantenha o propósito do caso; l.211 sem `pis` |

## 8. Contratos

### 8.1 Banco

Migration `0074_simples_total_tax.sql`. O nome final segue o padrão do repositório; o arquivo é gerado pelo drizzle-kit a partir do `schema.ts`, e o `UPDATE` é acrescentado à mão.

```sql
-- Alíquota do Simples (aditiva). Limite = SIMPLES_TOTAL_TAX_MAX (backend/src/fiscal/simples-regime.ts).
ALTER TABLE "companies" ADD COLUMN "simples_total_tax_percent" numeric(4,2);--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_simples_total_tax_chk"
  CHECK ("simples_total_tax_percent" IS NULL OR ("simples_total_tax_percent" > 0 AND "simples_total_tax_percent" <= 33));--> statement-breakpoint
-- Vendas: PIS, COFINS, CSLL e IR saem do snapshot tributário dos itens (D25).
UPDATE "sale_items"
  SET "tax_snapshot" = "tax_snapshot" - 'pisRatePercent' - 'cofinsRatePercent' - 'csllRatePercent' - 'irRatePercent'
  WHERE "tax_snapshot" IS NOT NULL
    AND ("tax_snapshot" - 'pisRatePercent' - 'cofinsRatePercent' - 'csllRatePercent' - 'irRatePercent') <> "tax_snapshot";--> statement-breakpoint
-- Controle de tributação: as 4 colunas deixam de existir; o CHECK passa a cobrir só o INSS (D27).
ALTER TABLE "nfse_tax_profile_revisions" DROP CONSTRAINT "nfse_tax_revisions_rates_chk";--> statement-breakpoint
ALTER TABLE "nfse_tax_profile_revisions" ADD CONSTRAINT "nfse_tax_revisions_inss_chk"
  CHECK ("inss_rate_percent" IS NULL OR "inss_rate_percent" BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE "nfse_tax_profile_revisions"
  DROP COLUMN "pis_rate_percent", DROP COLUMN "cofins_rate_percent",
  DROP COLUMN "csll_rate_percent", DROP COLUMN "ir_rate_percent";
```

**Caráter:**
- Parte aditiva (empresa) e parte **destrutiva e irreversível** (revisões e snapshots).
- O `UPDATE` usa só o operador `-` do jsonb: preserva as demais chaves e só reescreve as linhas que tinham alguma das 4.
- `sale_items` não tem trigger (conferido nas migrations).

**Ordem de deploy** (D26):
1. Fazer o backup (D29).
2. Parar a API e o worker do código antigo (`compose.yaml`: serviços `api` e `worker`).
3. Subir a API nova. Ela aplica a migration ao iniciar (`backend/Dockerfile:13`) e só então atende.
4. Subir o worker novo e o web.

**Compatibilidade com o código antigo:**
- O código antigo **não** convive com a 0074. Tudo o que ele lê ou grava nas revisões (`select()` do Drizzle lista as colunas removidas) falha com "column does not exist": Controle de tributação, salvar venda com regra e o `consultar_tributacao` do Nero.
- A falha é segura: a transação é desfeita, sem dado parcial. Mas é visível. Por isso o passo 2 é obrigatório.
- O código novo funciona com o banco antigo só até a migration, que roda antes do `start` da própria API.

**Reversão (emergência):** não há como recuperar os valores sem o backup. Para voltar o código anterior, recriar as colunas vazias e o CHECK antigo:

```sql
ALTER TABLE "nfse_tax_profile_revisions" ADD COLUMN "pis_rate_percent" numeric(7,4), ADD COLUMN "cofins_rate_percent" numeric(7,4),
  ADD COLUMN "csll_rate_percent" numeric(7,4), ADD COLUMN "ir_rate_percent" numeric(7,4);
ALTER TABLE "nfse_tax_profile_revisions" DROP CONSTRAINT "nfse_tax_revisions_inss_chk";
ALTER TABLE "nfse_tax_profile_revisions" ADD CONSTRAINT "nfse_tax_revisions_rates_chk" CHECK (<expressão original de schema.ts:849>);
```

A coluna da empresa pode ficar, porque o código antigo a ignora.

### 8.2 API da empresa
- `PATCH /companies/current` e `POST /companies` aceitam `simplesTotalTaxPercent: string | number | null`. Vírgula e ponto valem.
- Fora da faixa: 400 com a mensagem M3.
- `GET /companies/current` devolve `simplesTotalTaxPercent: "6.00" | null`, sempre, inclusive fora da ME/EPP (RN8).

### 8.3 Prévia
- `nfsePreviewSchema.simplesTotalTaxPercent` usa `simplesTotalTaxPercentSchema`. "0" e "0.00" passam a dar 400.
- `NfsePreview` ganha `simplesTotalTaxPercent: string | null` (resolvido).

### 8.4 Controle de tributação
- Criar regra e nova revisão aceitam `effectiveFrom`, `issRatePercent`, `inssRatePercent`, `issWithholdingSuggestion` e `notes` (mais `expectedVersion` na nova revisão). Enviar `pisRatePercent`, `cofinsRatePercent`, `csllRatePercent` ou `irRatePercent` dá 400 (schema estrito, D19).
- As leituras (`listTaxProfiles`, `taxProfilesOverview`) deixam de devolver os 4 campos, porque as colunas não existem mais.
- `sale.items[].taxSnapshot` (respostas de venda) passa a ter só `profileId`, `profileName`, `effectiveFrom`, `issRatePercent`, `inssRatePercent` e `issWithholdingSuggestion`.
- Consumidores dos 4 campos, conferidos por busca: `fiscal.schemas.ts`, `fiscal.service.ts`, `nfse-preview.service.ts`, `fiscal-tools.ts`, `FiscalPage.tsx`, `client.ts`, `schema.ts`, `nero-company-fiscal.test.ts`, `tributacao.md` e `docs/architecture/nfse-series-tax-control.md`. Não há outro.

### 8.5 Prontidão
Item novo, só para a opção 3: `{ code: 'TOTAL_TAX', label: 'Alíquota do Simples Nacional', status: 'OK' | 'ERROR', message }` (seção 9).

### 8.6 Nero
- `consultar_empresa.empresa` ganha `aliquotaSimples: "6,00%" | "não informada" | null` (nulo fora da ME/EPP).
- `consultar_tributacao.vigente` e `proxima` ficam com `vigenteDesde`, `iss`, `inss`, `retencaoIssSugerida` e `observacoes`.

## 9. Textos exatos (sem travessão)

| Código | Onde | Texto |
|---|---|---|
| M1 | Rótulo do campo | Alíquota do Simples Nacional (tributos aproximados) |
| M2 | Hint do campo | Aparece na nota por exigência da Lei 12.741/2012. Não é a alíquota do ISS. Confirme com seu contador se ele usa a alíquota nominal ou a efetiva do último PGDAS-D. |
| M3 | Validação (API e tela) | Informe a alíquota do Simples Nacional com até duas casas decimais, maior que zero e até 33,00%. |
| M4 | Prévia, `TOTAL_TAX_REQUIRED` | Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. Ela é diferente da alíquota do ISS. |
| M5 | Prontidão, ERROR | Informe a Alíquota do Simples Nacional (tributos aproximados) no cadastro da empresa, em Cadastros › Empresa. |
| M6 | Prontidão, OK | Informada: {6,00%}. |
| M8 | Contrato (erro interno, nunca chega ao usuário em fluxo normal) | Regime do Simples incompatível com o total aproximado de tributos da nota. |

Placeholder do campo: "0,00". M3 substitui a mensagem genérica do Zod para esse campo. A M7 foi removida (D18) e a numeração das demais foi mantida.

`FEDERAL_TAX_UNSUPPORTED` mantém a mensagem atual (nfse-preview.service.ts:95): `Confira a regra de {serviço}: os tributos federais destacados precisam de um cenário específico.`

## 10. Fluxos

- **F1. ME/EPP sem percentual tenta emitir:** a prévia e a emissão devolvem M4. A prontidão (API de prontidão e Nero C2; o site não tem tela de prontidão) mostra M5. O usuário preenche em Cadastros › Empresa, emite de novo e a nota sai com `pTotTribSN`.
- **F2. Emissão normal:** a prévia resolve pelo cadastro. O PDF da prévia mostra "Total aproximado de tributos informado: 6.00%". O DANFSe mostra "Simples Nacional: 6,00%" (gerador atual).
- **F3. Substituição:** a prévia da substituta usa o percentual da original. Se o cadastro mudou depois, a substituta mantém o da original.
- **F4. Troca de regime:** muda de 3 para 2, o campo some, o valor fica no banco e a nota sai com `indTotTrib=0`. Volta para 3 e o campo reaparece preenchido.
- **F5. Controle de tributação:**
  - a tela mostra ISS, INSS e retenção do ISS;
  - "Nova revisão" copia só esses campos;
  - a regra que só tinha PIS, COFINS, CSLL ou IR aparece com "Não sugerir" nos percentuais e continua ativa (D28);
  - para voltar a sugerir algo, o usuário cria uma nova revisão.
- **F6. Venda antiga com PIS no snapshot:**
  - depois da migration, a chave não existe mais e a emissão deixa de ser barrada;
  - com INSS maior que zero, continua barrada com a mensagem atual;
  - na edição dessa venda, itens antigos e novos da mesma regra formam um único grupo (D25).

**Frontend (CompanyPage):**
- O estado continua no `FormState` (string). A visibilidade é derivada de `form.simplesNationalOption === '3'`, sem estado próprio.
- `toForm` mostra o valor com vírgula. `toInput` envia `simplesTotalTaxPercent` só quando a opção é ME/EPP (errata do Plan): o PATCH é parcial, então o valor guardado continua preservado com o campo oculto (RN8), e um valor inválido esquecido num campo oculto não gera um 400 incompreensível.
- Input nativo `type="text"` com `inputMode="decimal"`, dentro do `<label>`, e hint ligada por `aria-describedby`.
- O erro do servidor aparece no `inline-error` atual (`role="alert"`).
- Sem animação; o campo condicional entra e sai sem transição. Custo de render desprezível: um nó no formulário, sem medição necessária.
- Clique repetido em Salvar: já protegido por `save.isPending`.

## 11. Erros e compatibilidade

- **DPS reservadas antes da implantação:**
  - `buildDps` usa o fallback D17;
  - a limpeza do jsonb não as afeta, porque o processador usa o snapshot e o `groupKey` gravados na DPS;
  - não há DPS de ME/EPP pendente pelo site (a emissão era impossível); pela API, o input antigo vale.
- **Substituição aberta antes da implantação:** a desistência continua funcionando, inclusive se a venda foi editada sem mudança fiscal, porque a comparação ignora a chave do grupo (D30).
- **Prévias abertas na implantação:** o snapshot ganha o campo novo e as chaves dos grupos mudam com a limpeza. A próxima emissão dá "Gere outra prévia" (RN7). As prévias vencem em 5 minutos.
- **Aba antiga do Controle de tributação:** 400 por campo desconhecido (D19). Resolve ao recarregar.
- **Deploy fora de ordem:** o código antigo falha, de forma segura, em tudo o que toca as revisões (8.1). A correção é concluir o deploy.
- **Regra sem nenhuma sugestão após a migration:** é válida, aplicável e sem efeito na nota (D28).

## 12. Segurança e dados

- Edição sob `company.edit`, com a trava da empresa em `updateInTx`. Não há rota nova.
- Nenhum dado pessoal envolvido.
- Remoção destrutiva por decisão do Pedro (D10). Os valores de PIS, COFINS, CSLL e IR somem das revisões e das vendas. Única cópia: o backup pré-migration (D29).
- Logs: nenhum log novo.
- Auditoria: não existe trilha de alterações da empresa, e o Pedro decidiu não criar data própria (D5). O valor efetivamente usado fica preservado no snapshot de cada DPS (RN6).

## 13. Riscos

| Risco | Mitigação |
|---|---|
| Usuário digita a alíquota errada (por exemplo, 60 no lugar de 6,0) | Limite de 33 (D3) e hint (M2) |
| Discordância nominal x efetiva | Hint neutra (M2); a decisão fica com o contador |
| Percentual desatualizado | Aceito (D5); o valor usado fica registrado por nota |
| Empresa desenquadrada na competência com cadastro antigo (E0710, E0712, E0713) | Rejeição da SEFIN aparece com o motivo (D15 da Spec de Produção); fora do alcance dos nossos dados |
| Retenção federal deixa de ser sinalizada | No Simples, PIS, COFINS, CSLL e IR vão no DAS e o XML nunca os carregou. O INSS continua barrando (D18). Retenções ficam anotadas |
| Perda irreversível dos valores removidos | Decisão do Pedro (D10); backup antes do go-live (D29) |
| Código antigo rodando depois da migration | Ordem de deploy obrigatória (8.1); falha segura, com transação desfeita |
| Mesma regra partida em dois grupos (duas notas) por chaves antigas no jsonb | Limpeza na migration (D25) e conferência de zero linhas restantes no go-live |
| A limpeza do jsonb muda a chave recalculada e impede desistir de substituições antigas | Comparação sem a chave do grupo (D30) e teste de regressão |
| Regra que só tinha PIS e similares fica vazia | Continua válida, sem efeito na nota; "Nova revisão" corrige (D28) |
| A SEFIN rejeitar percentual diferente na substituta | D4 usa o da original; não verificado se há regra; rejeição aparece com o motivo |

## 14. Critérios de aceite

1. ME/EPP com percentual emite, e o XML traz `pTotTribSN` igual ao do cadastro, com 2 casas.
2. ME/EPP sem percentual recebe M4 na prévia e M5 na prontidão (API de prontidão e Nero).
3. "0", "0,00", "33,01" e "abc" são recusados no cadastro e no input da prévia. "6", "6,5" e "33" são aceitos e gravados como "6.00", "6.50" e "33.00".
4. MEI continua com `indTotTrib=0`. O contrato lança erro para regime fora de 2 e 3 e para a opção 3 sem valor.
5. A substituta usa o percentual da original; sem ele, o do cadastro.
6. Mudar o cadastro entre a prévia e a emissão invalida a emissão (RN7).
7. A DPS antiga, sem o campo novo, é montada pelo fallback.
8. O campo só aparece com a opção 3, com o rótulo e a hint exatos, e o valor sobrevive à troca de regime.
9. PIS, COFINS, CSLL e IR não existem mais:
   - fora da tela, da API e do Nero;
   - as 4 colunas e o CHECK antigo fora do banco; `nfse_tax_revisions_inss_chk` recusa INSS de 100,01;
   - nenhum `sale_items.tax_snapshot` contém as 4 chaves após a migration, e as demais chaves ficam intactas;
   - criar ou revisar uma regra com qualquer um deles dá 400;
   - INSS maior que zero barra a emissão com a mensagem atual de `FEDERAL_TAX_UNSUPPORTED`;
   - itens antigos e novos da mesma regra numa venda editada formam um único grupo.
10. `consultar_empresa` mostra `aliquotaSimples`.
11. Uma substituição aberta para uma nota emitida antes da 0074 pode ser desistida depois da migration, mesmo com a versão da venda alterada sem mudança fiscal. Uma mudança fiscal visível (por exemplo, a alíquota do ISS) continua dando SALE_CHANGED.

## 15. Testes

| # | Cobertura |
|---|---|
| T1 | `simplesTotalTaxPercentSchema`: casos do critério 3 (unitário) |
| T2 | Empresa: PATCH com vírgula e ponto, fora da faixa (M3), nulo, sem `company.edit` (403); CHECK do banco recusa 0 e 33,01 por insert direto |
| T3 | Prévia e emissão (permanentes, `nfse-production.test.ts`, exceção D9 da Spec de Produção): resolução por cadastro, por input e pela original na substituta; M4; hash invalida quando o cadastro muda; `pTotTribSN` no XML; MEI com `indTotTrib`; contrato lança erro para '1', '4' e nulo e para a opção 3 sem valor; DPS com snapshot antigo montada pelo fallback |
| T4 | `FEDERAL_TAX_UNSUPPORTED`: INSS maior que zero barra com a mensagem atual (texto exato); snapshot sem INSS não barra; dois itens da mesma revisão, um gravado antes e outro depois da edição da venda, geram um só grupo; desistir de substituição de nota anterior à limpeza funciona, e mudança fiscal visível continua bloqueando (D30) (permanente, `nfse-production.test.ts`) |
| T5 | Prontidão: TOTAL_TAX OK e ERROR só para a opção 3 |
| T6 | Controle de tributação: criar e revisar só com ISS, INSS e retenção; cada um dos 4 campos removidos dá 400; `hasTax` exige ISS, INSS ou retenção; o banco recusa INSS de 100,01 (`nfse_tax_revisions_inss_chk`); as 4 colunas não existem (`information_schema.columns`); `resolveTax` grava o snapshot sem as 4 chaves |
| T7 | Nero: `consultar_empresa` com `aliquotaSimples` e item da prontidão; `consultar_tributacao` sem os quatro (atualizar `nero-company-fiscal.test.ts:211`; o seed da l.82 deixa de usar `pisRatePercent`); textos sem travessão (`nero-no-dash`) |
| Go-live | Antes do deploy, ensaiar a 0074 numa cópia do banco. Depois, conferir que `SELECT count(*) FROM sale_items WHERE tax_snapshot ?\| array['pisRatePercent','cofinsRatePercent','csllRatePercent','irRatePercent']` dá 0 |
| T8 | Frontend, roteiro manual do Pedro (Playwright opcional): campo só na opção 3; vírgula; erro M3 visível e anunciado; valor preservado ao trocar de regime; teclado (Tab até o campo, hint lida pelo leitor de tela); usuário sem `company.edit` vê o campo desabilitado; FiscalPage sem os quatro campos |

Os testes não fiscais seguem a convenção do projeto, definida no Plan.

## 16. Ajuda, Nero e versão

- **`empresa.md`, passo 5, acrescentar:** "Se a empresa é **ME/EPP**, preencha a **Alíquota do Simples Nacional (tributos aproximados)**. Ela aparece na nota por exigência da Lei 12.741/2012 e não é a alíquota do ISS. Confirme com seu contador se ele usa a alíquota nominal ou a efetiva do último PGDAS-D. O MEI não preenche esse campo."
- **`empresa.md`, Problemas comuns:** "A emissão pede a Alíquota do Simples Nacional: preencha o campo no cadastro da empresa (só aparece para ME/EPP)."
- **`emitir-nfse.md`, Antes de emitir, acrescentar:** "Para ME/EPP, a **Alíquota do Simples Nacional (tributos aproximados)** preenchida em **Cadastros › Empresa**."
- **`emitir-nfse.md`, Problemas comuns:** M4 com a orientação.
- **`tributacao.md`:**
  - **Linha 5 (palavras-chave):** `[tributação, imposto, impostos, iss, inss, regra tributária, alíquota, retenção, simples]`.
  - **Linha 8 ("O que é"):** trocar "(ISS, PIS, COFINS, CSLL, IRRF, INSS e retenção do ISS)" por "(ISS, INSS e retenção do ISS)". O resto do parágrafo fica igual.
  - **Linha 18 (passo 6):** "Preencha os percentuais que quiser sugerir: **ISS (%)** e **INSS (%)**. Os campos em branco ficam como "Não sugerir". Em **Retenção do ISS**, escolha **Sugerir ISS retido** ou **Sugerir sem retenção**."
  - **Problemas comuns, acrescentar:**
    - "Não encontro PIS, COFINS, CSLL e IRRF: no Simples Nacional esses tributos são pagos no DAS e não vão na nota, por isso não fazem parte das regras."
    - "A emissão avisa que os tributos federais destacados precisam de um cenário específico: a regra do serviço sugere INSS, que ainda não é emitido pelo GestãoNF. Ajuste a regra ou fale com seu contador."
- **Nero:**
  - descrição de `consultar_empresa`: "... dados fiscais (inclusive o Tipo de emissão e, para ME/EPP, a alíquota do Simples Nacional usada nos tributos aproximados da nota) ...";
  - nova `NERO_PROMPT_VERSION` no formato `AAAA-MM-DD.N`, maior que a vigente.

## 17. Pré-condições, migration e dependências

- **Numeração da migration:** a 0073 (`0073_company_settings.sql`) já existe, commitada com a Spec Configurações (2d34534). Esta Spec usa o próximo número livre na hora de implementar, hoje **0074**. A Spec pausada do Nero NFS-e usa o número seguinte quando for retomada. Se houver conflito, quem implementar depois renumera antes do merge.
- **Nero NFS-e (pausada):** a seção 17.3 dela passa a estar atendida. Na retomada:
  - a regra do prompt sobre `TOTAL_TAX_REQUIRED` vira "a alíquota é preenchida no cadastro da empresa: `ONLY_ON_WEB_GUIDANCE` + ', em Empresa.'";
  - a RN4 desta Spec vale para a substituta do Nero sem código extra;
  - a migration dela é renumerada pela regra acima.
- **Go-live:**
  - nenhuma variável nova;
  - seguir a ordem de deploy da 8.1: backup, parar API e worker antigos, subir a API nova (aplica a 0074), depois worker e web;
  - ensaiar a 0074 numa cópia do banco antes;
  - para a nota real de ME/EPP, valem as pré-condições da Spec de Produção (pacote 1.02 e nota piloto).
- **Dependência externa:** nenhuma.

## Anotações para quando for necessário (sem prioridade definida)

1. Retenções: ISS retido e INSS de 11% da cessão de mão de obra (Anexo IV).
2. Serviço prestado em outro município, começando pelo caso comum (ISS na sede, sem retenção). As exceções do art. 3º da LC 116 vão com retenções.
3. Serviços especiais.
4. Regime normal (não optante).
5. Cálculo automático da alíquota (RBT12, Anexo, Fator R) ou calculadora assistida.
6. Percentual por serviço.
7. Campo para MEI (`pTotTrib`/`vTotTrib`), se houver demanda.

## Suposições

- Prestadores ME/EPP de serviço puro não têm IPI, ST nem monofásico (art. 9º do Decreto 8.264/2014), então o percentual único basta.
- A maior alíquota nominal dos Anexos III, IV e V da LC 123 é 33%. Se a lei mudar, ajusta-se a constante e o CHECK.
- Os consumidores dos 4 campos são os listados na 8.4 (busca feita no repositório, excluindo os snapshots do drizzle).
- A produção sobe pelo `compose.yaml`, com API e worker como serviços separados e a migration rodando no início da API. Não verificado no ambiente de produção real.

## Perguntas em aberto

Nenhuma bloqueia. As decisões técnicas [A] dependem da validação do Pedro na aprovação desta Spec.

## Recomendações separadas

- O tópico `empresa.md` descreve campos que o cadastro não tem mais (Tipo de prestadora, CNAE, Regime de apuração), divergindo de `CompanyPage.tsx`. Vale uma revisão completa do tópico à parte.
- Atualizar a nota do Obsidian `GestãoNF - Emissão Fiscal.md` (desatualizada desde 11/11).
