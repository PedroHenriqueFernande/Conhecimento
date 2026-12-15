# Conta Passos - Publicação v2 e Migração dos Dados - Spec

**Status:** aprovada por Pedro em 10/12/2026. **Branch:** `contapassosv2`. **Relacionadas:** [[Conta Passos - Fluxo de Inscrição por Tipo - Spec]] (seções 3.4, 4 e Roteiro), [[Conta Passos - Controle de Vagas por Tipo - Spec]], [[Conta Passos - Inscrição para Terceiros sem Conta - Spec]].

## 1. Objetivo

Publicar a v2 em produção com todas as inscrições existentes encaixadas nas tabelas novas, sem perda nem reclassificação errada.

Esta Spec cobre sete correções que faltam antes da publicação:
- (1) reclassificar a meia vendida como kit separado na RUN SUS;
- (2) tornar o hash das legadas um teste confiável;
- (3) criar um verificador de conversão que rode em produção, só de leitura;
- (4) criar uma pré-checagem que impeça a Fase 1 de abortar no meio;
- (5) impedir a reativação de legada, pelo admin e por pagamento tardio;
- (D-P9) reconhecer os kits antigos de idoso pelo id, não pelo nome;
- (G3) impedir que o admin dê itens às meias antigas convertidas;
- (6) atualizar o roteiro de publicação.

O critério final de aceite é (7): um ensaio novo com dump de produção.

Claude e os agentes nunca rodam migration nem escrita em produção. Tudo o que toca produção nesta Spec é só leitura, ou é executado pelo Pedro. Também não há commits: quem commita é o Pedro.

## 2. Contexto e evidências

**Ensaio de 10/12, cópia completa de produção:**
- Ambiente: Neon com Postgres 17.12, restaurado num container postgres:17 descartável.
- As Fases 1 e 2 rodaram sem abortar; a Fase 1 levou 8 s.
- As consultas Q2 a Q6 deram 0.
- Antes e depois: contagens e somas de inscrições, pagamentos, pedidos, itens de kit, trocas e estoque idênticas.
- Os contadores de `kit_tipos_inscricao` batem com as inscrições reais.
- `limite_vendas` e `capacidade_venda_evento − ocupação` ficaram iguais em todos os eventos.
- Relatos da conversão: AVISO_PEDIDOS_ABERTOS 1, LEGADA_MANTIDA 1, MEIA_DESLIGADA 3, VIRADA_MATERIALIZADA 1, AGENDAMENTO_DESCARTADO 1.

**Combinações existentes em produção:**

| Combinação | Quantidade |
|---|---|
| VENDA/INTEIRA/NULL | 44.220 |
| MEIA/idoso | 349 |
| MEIA/pcd | 204 |
| MEIA/prof_saude (só Fórmula Run: 102 CONFIRMADA, 45 CANCELADA, 23 REEMBOLSADA, 57 RESERVA_EXPIRADA) | 227 |
| ECONOMICA | 171 |
| CORTESIA/INTEIRA | 1.306 |

MEIA com categoria fora do domínio, resíduos de coluna antiga e cortesia meia **não ocorrem**.

Distribuição por evento depois da Fase 1 (ensaio de 10/12):

| Evento | Total | Inteira | Meia idoso | Meia PCD | Econômica | Legado |
|---|---|---|---|---|---|---|
| Cooperforte | 7.505 | 7.505 | – | – | – | – |
| RUN SUS | 7.262 | 7.262 | – | – | – | – |
| Pão Dourado | 7.342 | 7.342 | – | – | – | – |
| Fórmula Run | 9.917 | 9.327 | 117 | 75 | 171 | 227 |
| Jingle Bells 2026 | 13.858 | 13.560 | 186 | 112 | – | – |
| Number #1 2027 | 333 | 308 | 19 | 6 | – | – |
| Correndo Atrás do Trio | 221 | 188 | 23 | 10 | – | – |
| Jingle Bells 2027 | 39 | 34 | 4 | 1 | – | – |

Com esta Spec, as 691 inscrições do "Kit Atleta 50%" da RUN SUS saem de Inteira e passam a Legado.

**Achados que esta Spec corrige:**

| # | Achado | Evidência |
|---|---|---|
| RUN SUS | A meia da RUN SUS (FINALIZADO em 13/09/2026) foi vendida como kit separado, "Kit Atleta 50%": valor 3495, `somente_60_mais`, `aceita_pcd` e `aceita_prof_saude` = true, `quantidade_meia` = 0, `quantidade` = 500, `vagas_confirmadas` = 500. São 691 inscrições VENDA (500 CONFIRMADA, 81 CANCELADA, 1 REEMBOLSADA, 109 RESERVA_EXPIRADA), todas gravadas como INTEIRA/NULL, `valor_inscricao` 3495, sem `comprovacoes_meia`, sem trocas, com `pcd` = false; 62 têm 60+. A conversão as transformaria em INTEIRA, que é errado. | ensaio |
| G1 | O hash das legadas cobre a linha inteira menos 2 colunas. A `20261214101000` acrescenta `autorizacao_terceiro_em`, e as 227 legadas passam a acusar alteração. Retirada de kit, resultado e `atualizado_em` também mudariam o hash. | `20261210101000/migration.sql:29-31`; `verificacoes.ts:66-69`; ensaio (0 diferenças sem a coluna) |
| G3 | As meias antigas convertidas para MEIA_IDOSO/MEIA_PCD, sem itens, ficam indistinguíveis das novas. O serviço supõe "meia antiga = tipo NULL" e deixa o admin adicionar itens a elas. | `inscricao-kit-modalidade.service.ts:209-222`, `:321` |
| G6 | Cada migration roda numa transação própria. Um aborto depois da conversão deixa produção pela metade, e o código novo não roda sem `autorizacao_terceiro_em`. | ordem das migrations |
| G7 | O roteiro manda conferir 5 e depois 6 migrations pendentes; são 10. | Spec Fluxo, linhas 678 e 770 |
| G8 | `db:verificar-tipos` exige banco local, e o script importa `src/config/database`, que rejeita o perfil de produção. | `package.json:37`; `verificar-conversao.ts:2` |
| Reconfirmação | `PUT /:id/confirmar` reativa uma legada expirada sem cota. Ela ocupa uma vaga do pool e ressuscita uma meia descontinuada. | `inscricoes.routes.ts:1867-1909` |

**Leitura das legadas no código novo:** está correta, conforme a análise de 10/12. Rótulo, filtros, transferência, PDV, prestação, reembolso e expiração tratam `tipo_inscricao` NULL (`tipo-inscricao.ts:44-52`, `:84-99`; `frontEnd/src/lib/tipo-exibicao.ts:22-45`). Pedro decidiu: as legadas ficam NULL, sem 6º tipo, sem tabela separada e sem filtro novo no admin.

**Padrões reutilizados:**
- Scripts de produção só de leitura (`verificar-cpf-por-evento.ts:4-26`, `verify-privileges.ts:29-34`): PrismaClient próprio, `SET TRANSACTION READ ONLY`, `statement_timeout`, sem importar `src/config`.
- Função temporária de migration com marcadores BEGIN/END, recriada pelos testes (`20261210102000/migration.sql:7-9`).
- Guardas `assert-local-database.mjs` e `assert-production-database.mjs`.

## 3. Solução e decisões

| # | Decisão | Por quê |
|---|---|---|
| D-P1 | As 691 da RUN SUS passam a MEIA/NULL e viram legadas D11. O kit é corrigido nas colunas antigas para o que de fato era: um kit só de meia (`quantidade` 500→0, `quantidade_meia` 0→500, contadores antigos movidos de inteira para meia). | Com o kit coerente, a conversão genérica dá o resultado certo sem caso especial depois: cota INTEIRA 0, MEIA 0/0, L = 500, capacidade 500 igual à de antes, sem EXCESSO_MEIA. Só reclassificar as inscrições daria INTEIRA 500 + 500 legadas: capacidade 1.000 e 500 vagas "livres" falsas. |
| D-P2 | O ajuste vai **dentro de `20261210101000`**: depois das pré-condições e da criação de `conversao_tipos_relatorio`, antes de BASE_LEGADA. Fica numa função temporária `ajustar_kit_meia_antes_dos_tipos(kit, evento, valor, total)` entre marcadores, chamada com constantes e removida em seguida. | É atômico com a conversão, e as linhas de base já nascem com o ajuste. A migration ainda não rodou em produção. Descartada: migration própria antes da conversão, que confirmaria o ajuste mesmo se a conversão abortasse. |
| D-P3 | O kit é identificado por **id fixo** (kit e evento), com guarda em todos os atributos e na contagem. Se algo não conferir, a migration aborta. Se kit e evento não existem (banco local ou de teste), ela pula com relato. Se só um dos dois existe, aborta. Em produção, a ausência é barrada pela pré-checagem (D-P6). | O nome é frágil: o "Kit Atleta Idoso" da Jingle Bells (11990) não é meia. O id sozinho não detecta dado mudado. |
| D-P4 | O hash das legadas passa a cobrir uma lista explícita de colunas de identidade e de negócio, alterando a própria `20261210101000`. | Fica imune a colunas novas e a operações legítimas (retirada, resultado, status, transferência, modalidade, `atualizado_em`), mas detecta mudança de tipo, preço, kit ou lote. Descartada: excluir só `autorizacao_terceiro_em`, porque quebra de novo na próxima coluna e na retirada de kit. |
| D-P5 | Nova coluna `inscricoes.meia_regime_antigo BOOLEAN NOT NULL DEFAULT FALSE`, criada na expand (`20261210100000`). Vira TRUE na conversão para MEIA_IDOSO/MEIA_PCD **sem itens**, e no ramo de INSERT do escritor antigo (gatilho `a0_`, ramo 3) quando o tipo derivado é MEIA_*. O gatilho `impedir_itens_economica` passa a recusar itens também quando ela é TRUE. O serviço dá erro amigável. A inscrição da decisão judicial (com itens) fica FALSE e continua editável. | Distinção explícita e garantida no banco, que nenhum caminho de código contorna. Descartadas: versão do termo (o código novo grava os mesmos `meia-idoso-v2` e `meia-pcd-v2`, `meia-entrada.constants.ts:39`, `:48`); `criado_em` antes de um marco (a janela do código antigo cria meias do regime antigo depois do marco, e o runtime teria de ler um artefato de migration); "sem itens" (bloquearia uma meia nova cujo kit ganhe itens depois); ids no relatório (o runtime dependeria de uma tabela de migration). |
| D-P6 | `db:pre-publicacao:production`, só de leitura, roda os bloqueios da Fase 1 com códigos de saída distintos. | Evita o estado pela metade (G6). |
| D-P7 | `verificar-conversao.ts` é reescrito no padrão de produção e ganha `db:verificar-tipos:production`. A "soma de cotas" vira conferência de linha de base por kit. | G8. Sem isso, a pré-condição da Fase 2 fica impossível de cumprir depois de qualquer edição legítima de cota. |
| D-P8 | `PUT /:id/confirmar` recusa legada (`tipo_inscricao` NULL, VENDA) que não esteja em reserva ativa: 409 `LEGADA_NAO_REATIVAVEL`. | Legada não tem cota (D11), e prof_saude está descontinuada (`meia-entrada.routes.ts:67`). |
| D-P10 | Aviso de pagamento aprovado que chega depois da expiração de uma legada (`tipo_inscricao` NULL, VENDA, status reativável) **não a reativa** e usa o mesmo estorno automático do webhook: `prepararVagaGeralParaConfirmacaoTardia` (`payment-confirmation.service.ts:104-114`) lança `LEGADA_NAO_REATIVAVEL`, o código entra em `isCapacidadeComercialError` (:93-103), e o pagamento vai para `reembolsarPagamentoTardioSemVaga` (:116), que estorna para a pessoa, com trava contra estorno duplicado e ErrorLog CRITICAL quando não há identificador para estornar. Hoje o código reativa a legada sem consumir cota (comentário da :110). | Decisão de Pedro (10/12): "tem que bloquear; é melhor precaver". O Pix vence junto com a reserva (`mercadopago.gateway.ts:104-118`) e as reservas são atômicas, então o caso é praticamente impossível; resta só a corrida entre um pagamento nos últimos segundos e o worker de expiração. Em 10/12 nenhuma das 57 legadas expiradas tinha pagamento. A regra fica igual à da reconfirmação pelo admin (D-P8): legada não volta a ocupar vaga por nenhum caminho. |
| D-P9 | A regra que exibe INTEIRA de venda como "Meia Idoso"/"Meia PcD" pelo **nome do kit** (`/idos/`, `/pcd/`) passa a usar uma **lista fixa de ids de kit**. Lista de idoso: `cmp4df16f0082hm46suzdk9cl` ("Kit Atleta Idoso", Jingle Bells 2026, 11990, 81 vendas e nenhuma cortesia) e `cmpe7sycr00dfpxpzuxr0evww` ("Kit Atleta Idoso", Number #1 2027, 9990, 10 vendas e 9 cortesias, 19 inscrições no total). Lista de PcD: vazia (nenhum kit com "pcd" no nome em produção em 10/12). O rótulo, o filtro do banco (`filtroKitAntigoPorNome`, que passa a se chamar `filtroKitAntigoPorId`) e a prestação de contas usam a mesma lista. Kits novos nunca entram na lista: na v2 a meia é escolhida pelo tipo. | Decisão de Pedro (10/12): o nome do kit pode mudar, e renomear um kit não pode mudar o tipo exibido nem a prestação. O comportamento atual desses dois kits é mantido. O kit inativo homônimo da Jingle Bells 2026 (`cmp4dexkc007zhm46g53v7zwk`, 0 inscrições) fica fora. |

## 4. Arquivos

| Arquivo | Mudança |
|---|---|
| `BackEnd/prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql` | Coluna `meia_regime_antigo`. Ramo 3 do gatilho `a0_` grava a coluna. `impedir_itens_economica` também recusa meia do regime antigo. |
| `BackEnd/prisma/migrations/20261210101000_tipos_inscricao_converter/migration.sql` | Bloco `ajustar_kit_meia_antes_dos_tipos` (D-P1 a D-P3); `hash_inscricao_legada` novo (D-P4); no passo 1, `meia_regime_antigo` = TRUE nas MEIA_* sem itens. |
| `BackEnd/prisma/schema.prisma` | `meiaRegimeAntigo Boolean @default(false) @map("meia_regime_antigo")` em `Inscricao`. |
| `BackEnd/src/services/inscricao-kit-modalidade.service.ts` | Recusa itens quando `meiaRegimeAntigo && itensKit.length === 0`. |
| `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (`PUT /:id/confirmar`) | Guarda D-P8, dentro da transação, sobre `estadoAtual`. |
| `BackEnd/src/scripts/tipos-inscricao/verificar-conversao.ts` | PrismaClient próprio, READ ONLY, RepeatableRead, `statement_timeout`, sem `src/config`. |
| `BackEnd/src/scripts/tipos-inscricao/verificacoes.ts` | Soma de cotas por kit vira PULADA quando o kit foi editado depois da base. |
| `BackEnd/src/scripts/publicacao/pre-publicacao.ts` (novo) | CLI: conexão, transação de leitura, impressão, código de saída. |
| `BackEnd/src/scripts/publicacao/pre-publicacao.verificacoes.ts` (novo) | Consultas puras (recebem `tx`), testáveis. |
| `BackEnd/package.json` | `db:verificar-tipos` (guarda local, chama o script), `db:verificar-tipos:production`, `db:pre-publicacao`, `db:pre-publicacao:production`. |
| `frontEnd/src/app/admin/eventos/[id]/inscritos/_components/ModalEditarKit.tsx` | `editaSomenteModalidade` (:127) inclui `meiaRegimeAntigo && itensKit vazio`. |
| `BackEnd/src/services/payment-confirmation.service.ts` | D-P10: `prepararVagaGeralParaConfirmacaoTardia` recusa legada reativável com `LEGADA_NAO_REATIVAVEL`; `isCapacidadeComercialError` reconhece o código. |
| `BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts` | D-P9: `KIT_LEGADO_IDOSO`/`KIT_LEGADO_PCD` viram conjuntos de ids; `tipoExibicao` testa `kitId`; o filtro do banco usa `kitId: { in: [...] }`. `SELECT_TIPO_EXIBICAO` passa a trazer `kitId` (o `kit.nome` deixa de ser necessário para o tipo). |
| Consumidores do filtro por nome (`inscricoes.routes.ts:1486` e a classificação da prestação, `admin-metrics.service.ts`) | D-P9: trocar para o filtro por id. Conferir com `grep` que não sobra nenhum uso de `nome` do kit para decidir tipo. |
| `BackEnd/src/modules/inscricoes/__tests__/listagem-tipo.integration.test.ts` | D-P9: os casos com kit "Kit Idoso 60+" passam a usar a lista de ids; caso novo: renomear o kit não muda o rótulo; kit novo com "Idoso" no nome fora da lista é INTEIRA. |
| Spec "Fluxo de Inscrição por Tipo" | Roteiro de publicação atualizado em 10/12 (aplicado junto com esta Spec). |

## 5. Fluxo

**Ordem dentro de `20261210101000`:**
1. Pré-condições (:3-16).
2. Criação de `conversao_tipos_relatorio`.
3. **Ajuste da RUN SUS.**
4. `hash_inscricao_legada` (novo).
5. BASE_LEGADA, BASE_CONTAGEM e aviso de pedidos abertos.
6. Passo 1 da conversão (+ `meia_regime_antigo`).
7. CHECKs.
8. Passos 2 a 6, sem mudança.

**O ajuste, dentro da função:**
1. Se kit e evento não existem: relato `AJUSTE_KIT_MEIA_AUSENTE` e retorno.
2. Se só um existe: aborta.
3. Trava o kit (`FOR UPDATE`) e confere as guardas (6.1). Qualquer falha: `RAISE EXCEPTION 'CONVERSAO_ABORTADA: ajuste do kit meia nao confere (<motivo>)'`.
4. `DISABLE TRIGGER trg_enforce_event_registration_capacity`. É obrigatório: a versão da main, ativa nesse ponto, recusaria a mudança de `tipo_preco_kit` com `KIT_CAPACIDADE_EXCEDIDA`, porque `quantidade_meia` é 0 (`20261203103000:41-46`, `:75-108`). Em seguida, `UPDATE inscricoes SET tipo_preco_kit='MEIA' WHERE kit_id = p_kit`, e `ENABLE` de novo. O gatilho `a0_` (ramo 1) mantém `tipo_inscricao` NULL. `trg_prevent_finalized_event_registration` deixa passar, porque a linha já ocupava vaga e o evento não muda (`20260830170000:35-36`).
5. `UPDATE kits SET quantidade_meia = quantidade, quantidade = 0, vagas_meia_confirmadas = <CONFIRMADA reais>, vagas_meia_reservadas_ativas = 0, vagas_confirmadas = 0, vagas_reservadas_ativas = 0`. Satisfaz `kits_capacidade_inteira_com_trocas_check` (`20260912160000:100-104`) e os CHECKs de meia.
6. Relato `AJUSTE_KIT_MEIA` com total, contagem por status e quantidades antes e depois.

**Efeitos esperados do ajuste, já na conversão genérica:**
- BASE_KIT do kit: capacidade 0 + 500 = 500, com 500 legadas.
- `dividir_cota_meia(T=500, I=0, P=0, L=500, true, true)` → 0/0, sem EXCESSO_MEIA.
- Cotas: INTEIRA 0, todas as demais 0; contadores 0.
- Soma das cotas + legadas = 500, igual à base. O kit continua dentro da conferência.
- `capacidade_venda_evento(RUN SUS)` igual ao `limite_vendas` atual.
- CHECK `inscricoes_tipo_obrigatorio_fora_legado` satisfeito (MEIA/NULL).
- Estoque e `inscricao_item_kit` intocados.
- Prestação: as 500 passam de INTEIRA para "Meia-entrada" (OUTRA_MEIA), com os mesmos totais em R$. Pedro aceitou.
- Edição de kit: só a modalidade, porque são legadas.

**Reconfirmação (D-P8).** Na transação de `PUT /:id/confirmar`, depois de ler `estadoAtual` (:1896-1900): se `tipoVaga === 'VENDA' && tipoInscricao === null && !jaOcupavaReservaGeral`, lança `KitLoteError('Inscrição de meia antiga sem tipo não pode ser reativada.', 'LEGADA_NAO_REATIVAVEL', 409)`. Uma legada ainda em reserva ativa pode ser confirmada como antes.

**Pré-checagem e verificador.** Os dois scripts abrem o próprio PrismaClient com `DIRECT_URL || DATABASE_URL` e uma transação RepeatableRead com `SET TRANSACTION READ ONLY` e `SET LOCAL statement_timeout = '60000ms'`. Imprimem só ids e contagens. Pedro os roda em produção com `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production`.

## 6. Contratos

### 6.1 Identificação do kit da RUN SUS

Ids conferidos no dump de produção de 10/12 (consulta abaixo, 1 linha):
- kit: `cmolz7bcs0001a5x6rlmp79ji` ("Kit Atleta 50%");
- evento: `cmokb4muq000cq2ksl2e9f3ee` (RUN SUS).

```sql
SELECT k.id AS kit_id, k.evento_id FROM kits k JOIN eventos e ON e.id = k.evento_id
WHERE e.status = 'FINALIZADO' AND k.valor = 3495 AND k.somente_60_mais AND k.aceita_pcd AND k.aceita_prof_saude AND k.quantidade_meia = 0;
-- esperado: exatamente 1 linha
```

Guardas. A migration e a pré-checagem usam as mesmas regras; um teste garante que concordam:
- kit e evento: `kit.evento_id = p_evento`; `evento.status = 'FINALIZADO'`; `kit.valor = 3495`;
- flags do kit: as três flags de meia TRUE; `quantidade_meia = 0`; `quantidade IS NOT NULL AND quantidade >= CONFIRMADA`; `vagas_troca_reservadas_ativas = 0`;
- inscrições do kit: total = 691; todas VENDA, `tipo_preco_kit = 'INTEIRA'`, `categoria_especial_kit IS NULL`, `valor_inscricao = 3495`; nenhuma em RESERVADA, PENDENTE_PAGAMENTO ou AGUARDANDO_CONFIRMACAO; nenhuma com `comprovacoes_meia`; nenhuma com `inscricao_trocas_kit`.

### 6.2 Hash das legadas

Mesma assinatura, então `verificacoes.ts` não muda:
```sql
CREATE OR REPLACE FUNCTION hash_inscricao_legada(i "inscricoes") RETURNS TEXT AS $$
  SELECT md5(jsonb_build_object(
    'id', i."id", 'eventoId', i."evento_id", 'kitId', i."kit_id", 'loteKitId', i."lote_kit_id", 'pedidoId', i."pedido_id",
    'tipoVaga', i."tipo_vaga", 'tipoPrecoKit', i."tipo_preco_kit", 'categoriaEspecialKit', i."categoria_especial_kit",
    'tipoInscricao', i."tipo_inscricao", 'valorInscricao', i."valor_inscricao", 'valorDesconto', i."valor_desconto",
    'valorExtras', i."valor_extras", 'valorFinal', i."valor_final", 'valorTaxaServico', i."valor_taxa_servico",
    'termoMeiaVersao', i."termo_meia_versao", 'termoMeiaHash', i."termo_meia_hash", 'criadoEm', i."criado_em")::text)
$$ LANGUAGE sql STABLE;
```
Ficam de fora de propósito: status e datas de status, retirada de kit, resultados, `atualizado_em`, `categoria_id` (modalidade), dados pessoais e usuários (transferência), observações, `ocultar_relatorios`, `meia_regime_antigo` e qualquer coluna futura. O comentário da migration explica isso.

### 6.3 Meia do regime antigo

- **Expand:**
  ```sql
  ALTER TABLE "inscricoes" ADD COLUMN "meia_regime_antigo" BOOLEAN NOT NULL DEFAULT FALSE;
  ```
  No ramo 3 do gatilho `a0_`, depois de derivar o tipo: `NEW."meia_regime_antigo" := NEW."tipo_inscricao" IN ('MEIA_IDOSO','MEIA_PCD');`. O ramo 3 só roda quando o escritor antigo faz INSERT sem tipo.
- **`impedir_itens_economica`:** recusa com `ITENS_NAO_PERMITIDOS_ECONOMICA` (como hoje) ou `ITENS_NAO_PERMITIDOS_MEIA_REGIME_ANTIGO`.
- **Converter, passo 1:**
  ```sql
  UPDATE "inscricoes" SET "meia_regime_antigo" = TRUE
  WHERE "tipo_inscricao" IN ('MEIA_IDOSO','MEIA_PCD')
    AND NOT EXISTS (SELECT 1 FROM "inscricao_item_kit" x WHERE x."inscricao_id" = "inscricoes"."id");
  ```
  Roda com o `a0_` desligado, no mesmo bloco do passo 1.
- **Serviço:** 409 `MEIA_REGIME_ANTIGO_SEM_ITENS`, com a mensagem "Esta meia-entrada foi vendida sem itens do kit; somente a modalidade pode ser alterada."
- **Fase 2:** a `20261218100000` não mexe na coluna nem em `impedir_itens_economica`.

### 6.4 Scripts

| Comando | Guarda | Saída |
|---|---|---|
| `db:pre-publicacao` / `db:pre-publicacao:production` | local / produção | 0 ok; 1 bloqueio; 2 sem URL; 3 só avisos |
| `db:verificar-tipos` / `db:verificar-tipos:production` | local / produção | 0 ok; 1 divergência; 2 sem URL |

**Conferências da pré-checagem.** Bloqueio, salvo onde está marcado como aviso:

| # | Conferência |
|---|---|
| P0 | Estado das migrations. Em `_prisma_migrations`, nenhuma pasta da v2 aplicada nem com falha, e a última aplicada é `20261203103000`. |
| P1 | Trocas com `reserva_ativa` = 0. |
| P2 | Legadas em reserva = 0, incluindo o kit da RUN SUS como legada. |
| P3 | Troca não concluída com pagamento PENDENTE, PROCESSANDO ou APROVADO = 0. |
| P4 | CPF duplicado exato entre ativas, por evento, = 0. Duplicados só pelo CPF normalizado e CPF fora de 11 dígitos são aviso. |
| P5 | Ocupação INTEIRA (mapeamento da conversão, já com a RUN SUS como legada) ≤ `kits.quantidade`. |
| P6 | Econômica que seria ligada com `quantidade_economica` abaixo da ocupação = 0. |
| P7 | Lote finalizado sem início ou com início futuro = 0. |
| P8 | Kit da RUN SUS confere (6.1). Ausente em produção é bloqueio. |
| P9 | Pedidos RASCUNHO ou AGUARDANDO_PAGAMENTO com prazo vigente: aviso, código 3. |

As consultas são as Q2 a Q6 e a Q12 já validadas em 10/12.

**Verificador: "soma de cotas".** Um kit sai da conferência como PULADA (listado) quando tem `auditoria_vagas_kit` com operação SALVAMENTO, ou `kits.atualizado_em`, posterior ao `criado_em` do seu BASE_KIT. Hoje ele sai só por EXCESSO_MEIA ou ECONOMICA_DESLIGADA_SEM_PRECO. As demais conferências não mudam.

## 7. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Os ids fixos não batem com produção no dia | Pré-checagem P8 antes, e aborto da migration. |
| Uma das 691 muda de status até a publicação (estorno raro) | Status não entra nas guardas. Só total, tipo, valor e "nenhuma em reserva". |
| Desligar o gatilho de capacidade durante o ajuste | Só nas linhas do kit, dentro da transação, religado na sequência. O teste confere que ele volta habilitado. |
| Bancos locais com checksums antigos de `20261210100000/101000` | Recriar os bancos (seção 8). Não verificado como o `migrate deploy` trata uma migration aplicada e depois alterada. |
| Migration falha no meio da Fase 1 (G6) | P0 a P9 na mesma madrugada. Procedimento de falha no Roteiro. Supõe-se que cada arquivo é atômico (transação implícita); o ensaio força uma falha para confirmar. |
| Pagamento tardio de legada expirada reativaria sem cota pelo webhook | Eliminado pela D-P10 (não reativa e estorna automaticamente). |
| G9: Econômica desliga em kit com lote aberto sem preço | Conhecido; relato ECONOMICA_DESLIGADA_SEM_PRECO. |
| G10: mudança de capacidade por evento | Não ocorreu no ensaio. |
| G11: kits antigos contavam a meia em `quantidade` | Não ocorreu no ensaio. |
| G12: o rollback para o código antigo quebra a leitura de EmailJob `PEDIDO_CONFIRMADO_RESUMO` | Só em emergência. Está no Roteiro. |
| G13: ruído de KIT_SEM_LOTE_ATIVO e VIRADA_MATERIALIZADA em eventos passados | Conhecido. |
| G14: scripts de suporte da main gravam colunas antigas | Conhecido. |
| Um kit novo com "Idoso" no nome seria exibido como meia pela regra antiga | Eliminado por D-P9 (lista fixa de ids). |

## 8. Estratégia de testes

**Integração com banco real.** As funções da migration são recriadas pelos marcadores, no padrão de `20261210102000`.

1. **Ajuste da RUN SUS:**
   - (a) Fixture conferente, com total e valor parametrizados: as inscrições viram MEIA/NULL e `tipo_inscricao` NULL; o kit fica com `quantidade` 0, `quantidade_meia` = antes, contadores movidos; as cotas por tipo saem todas 0; BASE_KIT = soma das cotas + L; sem EXCESSO_MEIA; relato AJUSTE_KIT_MEIA; o gatilho de capacidade termina habilitado.
   - (b) Aborto em cada guarda: evento não FINALIZADO, valor diferente, flag desligada, `quantidade_meia` > 0, total diferente, uma inscrição MEIA, uma em reserva, com comprovação, com troca, kit de outro evento.
   - (c) Kit e evento ausentes: relato AJUSTE_KIT_MEIA_AUSENTE, sem aborto.
   - (d) Só um dos dois presente: aborto.
   - (e) Kit "Kit Atleta Idoso" com outro id: intocado.
   - (f) Pré-checagem P8 e guarda da migration concordam nas fixtures de (a) e (b).
2. **Hash:**
   - estável depois de `ALTER TABLE inscricoes ADD COLUMN` numa coluna de teste, `kit_retirado`, resultado, mudança de status, transferência (nome, CPF, usuário) e modalidade;
   - muda com `tipo_preco_kit`, `categoria_especial_kit`, `tipo_inscricao`, `valor_final`, `kit_id` e `lote_kit_id`;
   - o verificador acusa "legadas alteradas" só no segundo caso.
3. **G3:**
   - MEIA_* convertida sem itens: `PATCH /:id/kit` com itens dá 409 `MEIA_REGIME_ANTIGO_SEM_ITENS`; só a modalidade passa;
   - um INSERT direto em `inscricao_item_kit` é recusado pelo gatilho;
   - MEIA_* convertida com itens (como a da decisão judicial) fica com flag FALSE e aceita edição de medida;
   - MEIA_* nova (vínculo) fica com flag FALSE e aceita itens;
   - INSERT de escritor antigo (sem tipo, MEIA+idoso) sai com flag TRUE.
4. **Reconfirmação:** legada RESERVA_EXPIRADA dá 409 `LEGADA_NAO_REATIVAVEL` e nada muda (status, contadores, capacidade). Legada em PENDENTE_PAGAMENTO é confirmada. Venda com tipo expirada mantém o comportamento atual.
5. **Pagamento tardio (D-P10):** aviso de pagamento aprovado para legada RESERVA_EXPIRADA: a inscrição continua RESERVA_EXPIRADA, contadores e capacidade não mudam e o estorno automático é disparado uma única vez (gateway simulado), mesmo com o aviso repetido. Legada ainda em reserva ativa é confirmada normalmente. Venda com tipo expirada mantém o comportamento atual.
6. **Scripts:**
   - cada conferência P0 a P9 tem uma fixture que dispara e outra que passa, com os códigos de saída 0, 1 e 3;
   - uma tentativa de escrita dentro da transação falha (READ ONLY);
   - a saída não tem nome, CPF nem e-mail;
   - o verificador marca como PULADA a soma de um kit editado depois da base.
7. **Regressão:** `conversao.integration.test.ts`, `economica-liga-desliga.integration.test.ts`, teste de estrutura das colunas antigas, typecheck do backend e do frontend.

**Bancos locais a recriar**, porque `20261210100000` e `20261210101000` mudam: o banco do container `contapassosv2` (porta 55433) e o banco de testes de integração. Restaurar o dump da main (procedimento em `docs/contapassosv2-banco-local.md`), depois `npm run db:roles:ensure:local`, `npm run db:deploy`, `npm run db:verify-privileges` e `npx prisma generate`. Nunca usar `db push`.

## 9. Critérios de aceite

O critério é o ensaio (7), repetido com um **dump novo** de produção e com todas as correções, no procedimento de 10/12:
- `pg_dump -Fc --no-owner` com a imagem postgres:17-alpine.
- `pg_restore -f` para SQL, apagando as linhas `SET (pg_attver=` (parâmetro do Neon).
- Restaurar com psql num postgres:17 descartável, depois de criar as roles `contapassos_app`, `cp_api_v1`, `cp_workers_v1`, `cp_whatsapp_v1`, `neondb_owner`, `neon_superuser`, `cloud_admin` e `token_roles`.
- `createdb -T` para `ensaio_antes`.
- `prisma migrate deploy --schema` numa cópia de `git archive HEAD BackEnd/prisma`, com DATABASE_URL e DIRECT_URL explícitos. A Fase 2 numa segunda cópia, com a pasta da contração.
- Comparações via dblink.
- No fim, apagar o container e o dump (dados pessoais).

Cada item abaixo é verificável:

1. **Pré-checagem:** `db:pre-publicacao` no dump antes das migrations sai com 0, ou com 3 se houver só pedidos abertos.
2. **Contagens e somas:**
   - por (evento, kit, status, tipo_vaga), a contagem de inscrições é igual antes e depois (EXCEPT nos dois sentidos dá 0 linhas);
   - por evento, as somas de `valor_inscricao`, `valor_desconto`, `valor_extras`, `valor_final` e `valor_taxa_servico` são iguais;
   - por status de pagamento: `valor`, `valor_liquido` e `valor_acrescimo_parcelamento` iguais;
   - por status de pedido: `valor_final` igual;
   - `quantidade_usada` por `itens_evento` e `tamanhos_item_evento`, e a contagem de `inscricao_item_kit`, iguais.
3. **Mapeamento:**
   - para cada inscrição, o destino esperado (regra da conversão, com o kit da RUN SUS → LEGADO) é igual a `COALESCE(tipo_inscricao::text,'LEGADO')` em 0 divergências;
   - as 691 ficam MEIA/NULL/NULL, e as demais colunas delas não mudam;
   - BASE_CONTAGEM fica LEGADO = 227 + 691 e INTEIRA reduzida em 691, na base de 10/12 (43.529 de venda + 1.306 cortesias = 44.835); diferenças só por vendas novas, explicadas.
4. **Contadores:** a conferência "contadores × inscrições" dá 0. O kit da RUN SUS fica com as 5 cotas e os contadores em 0.
5. **Capacidade:**
   - por kit, soma das cotas + legadas ativas = BASE_KIT, incluindo a RUN SUS (500);
   - por evento, `capacidade_venda_evento(id) − ocupacao_venda_evento(id)` igual a `limite_vendas − ocupação` de antes.
6. **Hash:**
   - "legadas alteradas" = 0 depois da Fase 1 e da Fase 2;
   - depois de `UPDATE ... SET kit_retirado = true` numa legada do ensaio, continua 0;
   - depois de `UPDATE ... SET tipo_preco_kit = 'INTEIRA'` numa legada, dá 1.
7. **Verificador:** `verificar-conversao.ts`, rodado direto contra o ensaio (as guardas de produção recusam host local), sai com 0 depois da Fase 1 e depois da Fase 2.
8. **G3:** `meia_regime_antigo` = TRUE é igual à contagem de MEIA_IDOSO/MEIA_PCD sem itens. Em 10/12, a inscrição `cmtuadqpi07jc1iq5y32tps6v` (decisão judicial) é a única meia com itens: 349 + 204 − 1 = 552. Ela fica FALSE.
9. **Relatos:** os mesmos de 10/12 mais AJUSTE_KIT_MEIA 1; LEGADA_MANTIDA passa a 2 (Fórmula Run prof_saude 227 e RUN SUS sem categoria 691); nenhum EXCESSO_MEIA. Qualquer outra diferença é explicada.
10. **Prestação da RUN SUS:** os mesmos totais em R$; as 500 confirmadas aparecem como "Meia-entrada".
11. **Atleta:** para uma amostra de usuários (incluindo um da RUN SUS, um da Fórmula Run prof_saude, terceiros e a inscrição da decisão judicial), "minhas inscrições" devolve os mesmos ids antes (backend da main) e depois (backend da branch).
12. **Testes:** os testes da seção 8 passam.
13. **Atomicidade:** forçar uma guarda falsa no ensaio faz a `20261210101000` abortar sem deixar alteração.
14. **Rótulo por id (D-P9):** no ensaio, as inscrições de venda dos dois kits da lista aparecem como "Meia Idoso" no admin e na prestação, como hoje; renomear um deles no ensaio não muda o rótulo. Comparar antes/depois por kit e tipo de vaga: referência de 10/12 = 81 vendas/0 cortesias e 10 vendas/9 cortesias. As cortesias mantêm o rótulo "Cortesia". Composição esclarecida na revisão de 11/12, sem mudar a regra.

## 10. ADR sugerido

- **Contexto:** dados históricos mal classificados (a meia vendida como kit INTEIRA na RUN SUS) seriam congelados como INTEIRA pela conversão por tipo.
- **Decisão:** corrigir o kit e as inscrições na própria migration de conversão, por id fixo com guardas que abortam, e deixá-las como legadas D11. A meia vendida sem itens ganha uma marca explícita (`meia_regime_antigo`) garantida por gatilho.
- **Alternativas:** script manual depois da conversão (sem atomicidade, linhas de base erradas); 6º tipo no enum (custo alto e valor de enum não removível); tabela separada (vínculos de pagamento quebram); identificar pelo nome do kit (frágil).
- **Consequências:** a migration carrega ids de produção; os bancos locais precisam ser recriados; a prestação da RUN SUS passa a mostrar meias.

## Suposições

- Cada arquivo de migration é atômico no Prisma com PostgreSQL. O critério 13 confirma.
- Estorno não altera os campos `valor_*` da inscrição. O teste 2 confirma.

## Perguntas em aberto

1. ~~Regra por nome de kit~~: decidida em 10/12, ver D-P9.
2. ~~Pagamento tardio de legada expirada~~: decidido em 10/12, ver D-P10.

Não há perguntas em aberto.

## Fora do escopo / Recomendações separadas

- G9 a G14: só como riscos conhecidos (seção 7).
- Filtro "Meia profissional da saúde" no admin, 6º tipo e tabela de legadas (decisão de Pedro).
- Termos v3 das meias (dependem do advogado).
