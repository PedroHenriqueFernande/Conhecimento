# Conta Passos - Fluxo de Inscrição por Tipo - Spec

**Projeto:** [[Conta Passos]] · **Status:** aguardando aprovação · **Data:** 2026-12-08 · **Branch:** `contapassosv2` · **Escopo:** backend (Fastify/Prisma/PostgreSQL) e frontend (Next.js 16/React 19/Tailwind 4) · **Ambiente:** só banco local, no container `contapassosv2`

## 1. Contexto e objetivo

Como é hoje:
- **Ordem das telas:** `beneficiário → kit (tipo + tamanhos) → modalidade → resumo`. O login fica embutido no `AuthGate` dentro da página.
- **Tipo de inscrição:** está espalhado por `tipoPrecoKit` (INTEIRA/MEIA/ECONOMICA), `categoriaEspecialKit` (idoso/pcd/prof_saude) e flags no kit (`somente60Mais`, `aceitaPcd`, `aceitaEconomica`). Idoso e PcD dividem uma única cota de meia, e a meia não leva itens.
- **Prazo de 15 minutos:** começa ao selecionar o kit (`inscricao/page.tsx:886-892` → `POST /pedidos/iniciar`, `pedidos.routes.ts:713`).
- **Lotes:** são gravados implicitamente pelo autosave do kit, sem aviso perto do lote. A virada mistura data, quantidade e manual, e só é gravada quando alguém mexe no kit.

**Objetivos:**
1. Cinco tipos fixos, cada um com cota e preço próprios por lote: Inteira, Solidária, Meia Idoso, Meia PcD e Econômica.
2. Kit completo (com camiseta) em todos os tipos, exceto a Econômica.
3. Novo fluxo: login por redirecionamento → Seleção (sem reserva) → Vínculo (com reserva atômica) → carrinho e pagamento.
4. SOLD OUT por tipo, item e medida. Quando alguém perde a disputa por uma vaga, recebe o motivo e só o item barrado é desmarcado.
5. Lotes com ação explícita, estados visíveis, 5 preços e virada exclusivamente manual.
6. Converter os dados existentes (só no banco local da branch).

## 2. Decisões

| # | Decisão | Justificativa |
|---|---|---|
| D1 | Enum `TipoInscricao` = `INTEIRA, SOLIDARIA, MEIA_IDOSO, MEIA_PCD, ECONOMICA` | Tipos fixos do negócio; o banco recusa valores inválidos |
| D2 | `tipoIncluiItens(tipo) = tipo !== 'ECONOMICA'` vive num lugar só (`BackEnd/src/modules/tipos-inscricao/tipo-inscricao.ts`), espelhado em `frontEnd/src/lib/tipo-inscricao.ts` e garantido por gatilho (3.4) | Uma fonte de verdade, com reforço no banco |
| D3 | Cota por tipo em `kit_tipos_inscricao`. Os 5 tipos existem sempre, sem flag de habilitar. Cota 0 ou esgotada = SOLD OUT | Um único `UPDATE` condicional, protegido por `CHECK` |
| D4 | Preço por tipo e por lote em `lote_kit_precos`, com os 5 preços obrigatórios | O preço já é por lote hoje |
| D5 | `inscricoes.tipo_inscricao` é a fonte da verdade. `tipo_preco_kit` e `categoria_especial_kit` ficam nesta branch: nas inscrições novas são preenchidas por gatilho a partir do tipo; nas legadas, ficam como estão. Remover essas colunas fica para depois | As legadas `prof_saude` e MEIA sem categoria ficam exatamente como estão (D11) |
| D6 | A cortesia mantém a cota própria no `Kit`, grava `tipo_inscricao = INTEIRA` e não consome `kit_tipos_inscricao` | A cortesia já recebe o kit completo hoje |
| D7 | O estoque não muda: por item ou por medida, uma unidade por pessoa e por item, compartilhado no evento entre os tipos com itens, registrado em `InscricaoItemKit`. Solidária e meias novas passam a reservar estoque | Reaproveita `decrementarEstoqueItemEvento`/`incrementarEstoqueItemEvento` (`estoque-item.service.ts:35-146`) |
| D8 | Extras pagos saem do fluxo novo; os registros antigos ficam intactos | Decisão da cliente |
| D9 | Prazo único de 15 min por pedido, que começa no primeiro vínculo; os atletas seguintes entram no mesmo prazo | `Pedido.expiraEm`, o Pix e o worker continuam iguais |
| D10 | Troca meia→inteira desativada para todas as meias (UI e backend) | As meias novas já têm o kit |
| D11 | Inscrições `prof_saude` e MEIA sem categoria ficam exatamente como estão: `tipo_inscricao` NULL, campos e rótulo antigos | Serão removidas no ano que vem, fora desta Spec |
| D12 | Lotes são criados, editados, excluídos e finalizados por comandos explícitos. O autosave do kit não toca em lotes; nada é gravado no blur nem no `onChange` | Causa do problema de UX (7.2) |
| D13 | Virada só manual. Finalizar um lote abre o próximo configurado, e os 5 preços mudam juntos. Saem a virada por data, por quantidade e "o que vier primeiro", a reposição de reserva e a reabertura de lote. Lote finalizado nunca reabre | Decisão do usuário; elimina os defeitos de 7.2 |
| D14 | A ocupação do lote (reservas + confirmadas) vira só informação e não dispara virada. A Econômica e a cortesia não entram nela (`lote_kit_id` NULL), como hoje | — |
| D15 | Pedido aberto durante uma virada: as inscrições já vinculadas mantêm o preço antigo, e o próximo atleta do mesmo pedido entra no preço novo, no mesmo carrinho | O pedido deixa de ficar preso a um lote |
| D16 | `POST /pedidos/iniciar`, `POST /pedidos/:id/adicionar-inscricao` e `adicionar-inscricao-terceiro` são removidas nesta branch, sem adaptador | Não há convivência com bundles antigos (ver o roteiro de publicação) |

## 3. Modelo de dados

### 3.1 Tabelas novas

```sql
CREATE TYPE "TipoInscricao" AS ENUM ('INTEIRA','SOLIDARIA','MEIA_IDOSO','MEIA_PCD','ECONOMICA');

CREATE TABLE kit_tipos_inscricao (
  kit_id      TEXT NOT NULL REFERENCES kits(id) ON DELETE CASCADE,
  tipo        "TipoInscricao" NOT NULL,
  quantidade  INTEGER NULL,   -- NULL = sem limite; permitido só para INTEIRA (preserva kits.quantidade NULL)
  reservadas  INTEGER NOT NULL DEFAULT 0,
  confirmadas INTEGER NOT NULL DEFAULT 0,
  atualizado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (kit_id, tipo),
  CHECK (quantidade IS NULL OR quantidade >= 0),
  CHECK (quantidade IS NOT NULL OR tipo = 'INTEIRA'),
  CHECK (reservadas >= 0 AND confirmadas >= 0),
  CHECK (quantidade IS NULL OR reservadas::bigint + confirmadas <= quantidade)
);

CREATE TABLE lote_kit_precos (
  lote_id TEXT NOT NULL REFERENCES lotes_kit(id) ON DELETE CASCADE,
  tipo    "TipoInscricao" NOT NULL,
  valor   INTEGER NOT NULL CHECK (valor >= 0),
  PRIMARY KEY (lote_id, tipo),
  CHECK (tipo <> 'ECONOMICA' OR valor > 0)   -- preserva migrations/20261203102000
);
```

- Gatilho `AFTER INSERT ON kits` cria os 5 tipos com cota 0.
- Gatilho de restrição `DEFERRABLE INITIALLY DEFERRED` exige exatamente 5 preços por lote no commit. O serviço valida o mesmo com Zod, para dar mensagem amigável.

### 3.2 Inscrições

- Nova coluna `tipo_inscricao "TipoInscricao" NULL`, com:
  ```sql
  CHECK (tipo_inscricao IS NOT NULL OR (tipo_preco_kit = 'MEIA'
         AND (categoria_especial_kit IS NULL OR categoria_especial_kit = 'prof_saude')))
  ```
  Só as legadas de D11 podem ter o tipo NULL. O serviço de vínculo sempre grava o tipo; o CHECK é a rede de segurança.
- **Gatilho `BEFORE INSERT OR UPDATE OF tipo_inscricao`**, quando `tipo_inscricao` não é NULL, preenche as colunas antigas (único lugar dessa regra):
  - INTEIRA e SOLIDARIA → `INTEIRA`/NULL;
  - MEIA_IDOSO → `MEIA`/`idoso`;
  - MEIA_PCD → `MEIA`/`pcd`;
  - ECONOMICA → `ECONOMICA`/NULL.
  - **Ler as colunas antigas é proibido** fora de `tipo-inscricao.ts` (`tipoExibicao`), com uma checagem automática no lint ou num teste de grep (seção 11).
- `vinculo_idempotency_key TEXT NULL` + índice único parcial `(pedido_id, vinculo_idempotency_key) WHERE vinculo_idempotency_key IS NOT NULL`.

### 3.3 Lotes (virada manual)

- **O status do lote vem só dos fatos gravados:**
  - `FINALIZADO` se `finalizado_em IS NOT NULL`;
  - `ATIVO` se `inicio_em IS NOT NULL` e não finalizado;
  - `AGUARDANDO` nos demais casos.
- Índice único parcial `lotes_kit (kit_id) WHERE inicio_em IS NOT NULL AND finalizado_em IS NULL`: **no máximo um "Em andamento" por kit**, garantido pelo banco.
- `CHECK (finalizado_em IS NULL OR inicio_em IS NOT NULL)`.
- `criacao_idempotency_key TEXT NULL` + índice único parcial `(kit_id, criacao_idempotency_key)`.
- **Apagados nesta branch, depois da conversão (4.5):**
  - colunas `inicio_programado_em`, `inicio_quantidade`, `escopo_quantidade`, `vagas_reposicao_reserva`, `valor_meia`, `valor_economica`;
  - enum `EscopoQuantidadeLote`;
  - valores `DATA` e `QUANTIDADE` deixam de ser gravados em `iniciado_por` (o enum fica, para o histórico);
  - tabela `pedidos_kits_lotes` (`PedidoKitLote`), porque D15 elimina o vínculo pedido↔lote.
- `lotes_kit.valor` vira espelho da INTEIRA, mantido pelo serviço, e `kits.valor` continua com o preço "a partir de" do lote ativo.
- O gatilho `contabilizar_vaga_lote_inscricao` (`migrations/20260727120000`) é reescrito:
  - mantém `vagas_reservadas_ativas`, `vagas_consumidas` e a imutabilidade de `lote_vaga_consumida_em`;
  - **sai** a reposição de reserva e qualquer abertura de lote.
- O gatilho `finalizar_lote_quantidade_sem_reservas_trigger` (`migrations/20260727133000`) é removido na conversão dos lotes: ele reescrevia `finalizado_em` de lotes já finalizados e lê `vagas_reposicao_reserva`.

### 3.4 Invariantes e gatilho de capacidade

1. `inscricoes_tipo_economica_check` é adaptado para `tipo_inscricao`: Econômica ⇒ `lote_kit_id IS NULL`, `kit_id` não nulo e `tipo_vaga = 'VENDA'`.
2. Gatilho em `inscricao_item_kit` rejeita `INSERT` quando a inscrição é `ECONOMICA`.
3. **`enforce_event_registration_capacity`** é reescrito na mesma migração:
   - cota do kit pela tabela `kit_tipos_inscricao` do `NEW.tipo_inscricao`;
   - limite do evento = soma das cotas dos kits ativos com `participa_capacidade_venda`, mais as legadas ativas, ou NULL se alguma INTEIRA não tiver limite;
   - **tipo desconhecido gera `RAISE`**. Hoje o `CASE` devolve NULL e libera a venda sem limite (`migrations/20261203103000:75-82`);
   - legadas só passam por ele em mudanças de status, sem consumo novo;
   - a regra é definida uma única vez, em duas funções SQL usadas pelo gatilho e pela aplicação (`event-capacity-sync.service.ts`):
     - `capacidade_venda_evento(evento_id)`: soma de `kit_tipos_inscricao.quantidade` dos 5 tipos dos kits ativos com `participa_capacidade_venda`, mais as legadas ativas (VENDA, `tipo_inscricao` NULL, status que ocupa vaga) do evento; NULL se alguma linha desses kits tiver `quantidade` NULL (INTEIRA sem limite);
     - `ocupacao_venda_evento(evento_id)`: inscrições VENDA do evento em status que ocupa vaga, de todos os tipos e das legadas;
     - a cortesia fica fora das duas (D6). A capacidade de cortesia continua sendo a soma de `kits.quantidade_cortesia` dos kits ativos, e a ocupação é a contagem de CORTESIA ativas;
     - capacidade total = venda + cortesia (NULL se a de venda for NULL).
4. As flags e cotas antigas do `Kit` (`quantidade_meia`, `vagas_meia_*`, `quantidade_economica`, `vagas_economicas_*`, `vagas_reservadas_ativas`, `vagas_confirmadas`, `vagas_troca_reservadas_ativas`, `somente_60_mais`, `aceita_pcd`, `aceita_prof_saude`, `aceita_economica`, `valor_economica`) saem nesta branch, depois que os consumidores migrarem (seção 9). `kits.quantidade` sai junto, substituída pela INTEIRA.
5. Status do evento (`sincronizarCapacidadeEStatusEvento`): esgota quando `ocupacao_venda_evento >= capacidade_venda_evento`; reabre pelas regras atuais. O 409 `LIMITE_ABAIXO_DA_OCUPACAO`/`LIMITE_TOTAL_ABAIXO_DA_OCUPACAO` só vale para `ALTERACAO_KITS`. Em liberações e reservas, a divergência vira aviso no log com `eventoId`, capacidade e ocupação, e a operação segue.

## 4. Migração e ambiente

### 4.1 Container `contapassosv2`

Segue o padrão do serviço `postgres` do `docker-compose.yml` (`postgres:16-alpine`, `database/init.sql`). Criar `docker-compose.contapassosv2.yml` sem alterar os serviços da main:

```yaml
services:
  postgres-v2:
    image: postgres:16-alpine
    container_name: contapassosv2
    environment: { POSTGRES_DB: contapassos, POSTGRES_USER: postgres, POSTGRES_PASSWORD: postgres123 }
    volumes:
      - contapassosv2_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql
    ports: ["127.0.0.1:${POSTGRES_V2_PORT:-55433}:5432"]
    healthcheck: { test: ["CMD-SHELL","pg_isready -U postgres -d contapassos"], interval: 5s, timeout: 5s, retries: 20 }
volumes:
  contapassosv2_data:
```

Procedimento, documentado em `docs/contapassosv2-banco-local.md`:
1. `docker compose -f docker-compose.yml -f docker-compose.contapassosv2.yml up -d --wait postgres-v2`
2. `docker exec conta-passos-db pg_dump -U postgres -d contapassos -Fc -f /tmp/main.dump` (banco local da main)
3. `docker cp conta-passos-db:/tmp/main.dump ./backups/main-local.dump` → `docker cp ./backups/main-local.dump contapassosv2:/tmp/`
4. `docker exec contapassosv2 pg_restore -U postgres -d contapassos --clean --if-exists --no-owner /tmp/main.dump`
5. `.env` da branch: `DATABASE_URL`/`DIRECT_URL` em `127.0.0.1:55433` (`assertLocalDatabase`, `scripts/local-environment.mjs:39`, já aceita).
6. `npm run db:roles:ensure:local` → `npm run db:deploy` → `npm run db:verify-privileges`. Tabelas novas recebem grant/RLS como as demais; nunca usar `db push`.
7. `npx tsx src/scripts/tipos-inscricao/verificar-conversao.ts`

O dump não é versionado: confirmar `backups/` no `.gitignore`.

### 4.2 Pré-condições (o script aborta e relata)

- Nenhuma `InscricaoTrocaKit` com `reserva_ativa = true`.
- Nenhuma `InscricaoTrocaKit` fora de CONCLUIDA com pagamento PENDENTE, PROCESSANDO ou APROVADO (troca expirada com pagamento aprovado no prazo e avisado depois seria concluída sobre o modelo novo).
- Nenhuma inscrição legada de D11 em RESERVADA, PENDENTE_PAGAMENTO ou AGUARDANDO_CONFIRMACAO.
- Pedidos RASCUNHO/AGUARDANDO_PAGAMENTO ativos (expira_em nulo ou futuro) aparecem só como aviso: relato `AVISO_PEDIDOS_ABERTOS` com a quantidade, mais `RAISE NOTICE`. São convertidos normalmente.

### 4.3 Conversão das inscrições

| Origem | Destino |
|---|---|
| `tipo_vaga = CORTESIA` | `INTEIRA` |
| `ECONOMICA` | `ECONOMICA` |
| `MEIA` + `idoso` | `MEIA_IDOSO` |
| `MEIA` + `pcd` | `MEIA_PCD` |
| `MEIA` + `prof_saude` ou `MEIA` + NULL | **inalterada** (`tipo_inscricao` NULL), com contagem relatada |
| `INTEIRA` (inclui kits legados com nome "idoso"/"pcd") | `INTEIRA` (ocupa a cota INTEIRA). Na exibição, `tipoExibicao` devolve `LEGADO_KIT_IDOSO`/`LEGADO_KIT_PCD` quando a inscrição é VENDA e o nome do kit, em minúsculas, contém "idos" (Idoso) ou, não contendo, "pcd" (PcD); a mesma regra vale no rótulo, na prestação e no filtro do banco: rótulo "Meia Idoso"/"Meia PcD", contagem em Idoso/PcD na prestação, incluídos nos filtros MEIA_IDOSO/MEIA_PCD e excluídos do filtro INTEIRA (regra de `cce9836`) |

Meias antigas continuam sem `InscricaoItemKit`. O estoque não muda.

### 4.4 Conversão das cotas, por kit

- **INTEIRA:** `quantidade = kits.quantidade` (NULL continua NULL).
- **ECONOMICA:** `aceita_economica ? quantidade_economica : max(0, ocupação ativa ECONOMICA)`.
- **MEIA** (total `T = quantidade_meia`). `I` = meias idoso ativas, `P` = meias PcD ativas, `L` = legadas ativas desse kit (D11), contando só RESERVADA, PENDENTE_PAGAMENTO, AGUARDANDO_CONFIRMACAO e CONFIRMADA. As legadas ocupam a parte delas: `T' = max(0, T − L)`.
  - Se só uma das flags estava ligada (`somente_60_mais` ou `aceita_pcd`): a categoria desligada recebe `max(0, ocupação dela)` e a ligada recebe o resto de `T'`.
  - Se nenhuma das duas estava ligada, o kit não oferecia meia (mesma regra de `pedidos.routes.ts:1100` e `event-capacity-sync.service.ts:116-122`): `qI = max(0, I)` e `qP = max(0, P)`. A `quantidade_meia` é descartada e relatada (`MEIA_DESLIGADA`), aplicando Q1.
  - Se as duas estavam ligadas: base `floor(T'/2)` para cada. Se `T'` for ímpar, `+1` para quem vendeu mais (empate: Idoso). Se `I > base`, `qI = I` e `qP = T' − I`; se `P > base`, `qP = P` e `qI = T' − P`.
  - Excesso histórico (`I + P > T'`): `qI = I`, `qP = P`, relatado.
  - Invariantes: `qI ≥ I`, `qP ≥ P`. Com meia oferecida, `qI + qP + L = T`, fora o excesso relatado. Em todos os casos, soma das cotas novas + legadas ativas = capacidade de venda antiga do kit (ver 4.6), fora o excesso relatado.
  - Uma legada cancelada ou reembolsada depois disso não devolve vaga a nenhum tipo novo; a capacidade do evento cai sozinha, porque a contagem de legadas ativas diminui.
- **SOLIDARIA:** `quantidade = 0`.
- **Contadores:** recalculados das inscrições de venda com `tipo_inscricao` não nulo:
  - `reservadas` = RESERVADA, PENDENTE_PAGAMENTO ou AGUARDANDO_CONFIRMACAO;
  - `confirmadas` = CONFIRMADA.

### 4.5 Conversão dos lotes

0. Remover o gatilho `finalizar_lote_quantidade_sem_reservas_trigger` e a sua função.
1. **Gravar primeiro as viradas devidas no estado atual**, com o relógio do banco e a lógica de `planejarViradas` (`kit-lotes.service.ts:232-261`):
   - o próximo lote é o de número imediatamente maior que existe (lacunas de numeração são toleradas);
   - na data atingida, o próximo começa na data programada (nunca antes do início do atual) e o atual é finalizado nesse mesmo instante;
   - na quantidade alcançada, os dois acontecem agora, e o atual é finalizado mesmo com reservas abertas, que mantêm o lote e o preço (relatado com `reservasAbertasNoAnterior`);
   - cada virada gera `VIRADA_MATERIALIZADA` com o lote anterior, o motivo e o início.
2. **Garantir um único ativo por kit:** se houver mais de um iniciado e não finalizado, finalizar os anteriores ao mais recente, com relato.
3. **Converter tudo para manual:** limpar `inicio_programado_em`, `inicio_quantidade` e `escopo_quantidade`. Lotes futuros viram AGUARDANDO.
4. **Preços:**
   - INTEIRA = `valor`;
   - MEIA_IDOSO = MEIA_PCD = `valor_meia`;
   - SOLIDARIA = `valor_meia`. A cota começa em 0, então esse preço só passa a valer quando a organizadora abrir a cota. `valor_meia` é o desconto que ela já pratica e evita um preço zero por acidente;
   - ECONOMICA = `valor_economica ?? valor_meia`. No segundo caso, a cota da Econômica é 0 ou igual à ocupação atual; o lote aparece no relatório.
5. Apagar `PedidoKitLote` e as colunas de 3.3.

**Relatório da conversão:** kits cujo lote vigente mudou no passo 1; lotes com agendamento não cumprido descartado no passo 3 (data futura, quantidade não alcançada ou fim programado futuro; lotes já materializados não entram); lotes ativos excedentes finalizados no passo 2; kits sem lote ativo depois da conversão (ficam SOLD OUT por `SEM_LOTE`).

### 4.6 Script de verificação (somente leitura)

A linha de base é gravada pela própria migration em `conversao_tipos_relatorio`, antes de qualquer alteração: `BASE_LEGADA` (hash por legada, via `hash_inscricao_legada`), `BASE_CONTAGEM` (contagem por tipo de destino e somas de estoque) e `BASE_KIT` (capacidade de venda antiga e legadas ativas por kit, gravada por `converter_cotas_kit`). `src/scripts/tipos-inscricao/verificar-conversao.ts` confere:
1. Por kit: soma das cotas novas + legadas da linha de base = capacidade de venda antiga. A capacidade antiga é `quantidade` + (`quantidade_meia` se o kit oferecia meia, senão a ocupação de meia) + (`quantidade_economica` se aceitava Econômica, senão a ocupação dela). Saem da conferência os kits com `EXCESSO_MEIA` e os de INTEIRA sem limite.
2. Contadores × contagem real, por kit e tipo.
3. Nenhuma inscrição com tipo NULL fora das legadas; contagem por tipo igual a `BASE_CONTAGEM`; hash de cada legada igual ao de `BASE_LEGADA`.
4. Todo lote com 5 preços; todo kit com 5 tipos; no máximo um lote ativo por kit.
5. Somas de `quantidade_usada` em `itens_evento` e `tamanhos_item_evento` iguais às de `BASE_CONTAGEM`.
6. Relatórios de 4.2, 4.4 e 4.5.

As conferências 3 (contagem) e 5 valem só logo após a conversão. Se houver inscrição criada depois da linha de base, o script as marca como PULADAS, sem falhar. O hash das legadas é sempre conferido. Termina com código ≠ 0 em qualquer divergência não relatada.

## 5. Backend: rotas e contratos

### 5.1 Módulo `BackEnd/src/modules/tipos-inscricao/`

- **`tipo-inscricao.ts`:**
  - enum público, `tipoIncluiItens`, rótulos;
  - `tipoExibicao(inscricao)`, único leitor das colunas antigas: devolve o tipo ou `LEGADO_PROF_SAUDE`/`LEGADO_MEIA`;
  - elegibilidade de Idoso: 60 anos ou mais pela data de nascimento, com o "hoje" em America/Sao_Paulo.
- **`cota-tipo.service.ts`:** `reservar`, `liberarReserva`, `confirmar` e `liberarConfirmada`, cada um um único `UPDATE` condicional. Para tipo NULL (legada) não fazem nada. Substituem os ramos de venda de `reservation.service.ts:16-160`; a cortesia continua em `reservation.service`.

```sql
UPDATE kit_tipos_inscricao SET reservadas = reservadas + 1
 WHERE kit_id = $1 AND tipo = $2 AND (quantidade IS NULL OR reservadas + confirmadas < quantidade)
   AND EXISTS (SELECT 1 FROM kits k WHERE k.id = $1 AND k.ativo AND k.participa_capacidade_venda
               AND k.disponivel_para_inscricao AND NOT k.habilitado_para_pdv);
```

- **`conflito-selecao.ts`:** tipos `ConflitoSelecao` compartilhados por 5.3 e 5.4.

### 5.2 Disponibilidade (sem cache)

`GET /api/kits/evento/:eventoId` (o payload completo já sai com `no-store`, `kits.routes.ts:326-329`) devolve, por kit:

```ts
type DisponibilidadeKit = {
  kitId: string; loteAtivoId: string | null;
  tipos: Array<{ tipo: TipoInscricao; preco: number | null; esgotado: boolean;
                 motivoEsgotado?: 'COTA' | 'ITEM_OBRIGATORIO_ESGOTADO' | 'SEM_LOTE' }>;
  itens: Array<{ itemKitId: string; nome: string; temTamanhos: boolean; esgotado: boolean;
                 tamanhos?: Array<{ nome: string; esgotado: boolean }> }>; // só obrigatórios
};
```

- Sem lote ativo, os 5 tipos ficam `SEM_LOTE`.
- Um tipo com itens fica esgotado quando algum item obrigatório esgota em todas as medidas; a Econômica ignora os itens.
- Lido do banco primário, sem Redis.

### 5.3 `POST /api/pedidos/conferir-selecao` (checagem do "Avançar", sem reserva, `authMiddleware`)

```ts
// entrada
{ eventoId; kitId; tipo: TipoInscricao; categoriaId; tamanhos: Record<string, string>; precoEsperado: number }
// 200
{ ok: true; preco: number; loteId: string | null }
// 409
{ ok: false; code: 'SELECAO_INDISPONIVEL';
  conflitos: Array<
    | { alvo: 'TIPO'; tipo: TipoInscricao; mensagem: string }          // "Esse tipo de inscrição esgotou."
    | { alvo: 'ITEM'; itemKitId: string; mensagem: string }            // "Esse item não está mais disponível."
    | { alvo: 'TAMANHO'; itemKitId: string; tamanho: string; mensagem: string } // "Esse tamanho não está mais disponível."
    | { alvo: 'PRECO'; precoAtual: number; mensagem: string }          // "O lote virou. Confira o novo valor."
    | { alvo: 'MODALIDADE'; categoriaId: string; mensagem: string }>;
  disponibilidade: DisponibilidadeKit }
```

Exige medida válida para cada item obrigatório com tamanho. Para a Econômica, recusa `tamanhos` com 400 `ITENS_NAO_PERMITIDOS_ECONOMICA`.

### 5.4 `POST /api/pedidos/vincular` (`authMiddleware`)

```ts
{ eventoId; pedidoId?: string; idempotencyKey: string /* uuid por tentativa */;
  kitId; tipo; categoriaId; tamanhos; precoEsperado;
  beneficiario:
    | { destino: 'EU'; nome; email; cpf; dataNascimento; telefone; sexo; cidade?; estado?; endereco? }  // dados do próprio comprador
    | { destino: 'OUTRO'; cpf };                                                                         // atleta com conta ATIVA
  vincularCpfAoCadastro?: boolean;   // só no 'EU', quando o perfil do comprador ainda não tem CPF
  termo?: { versao: string; aceito: true };   // MEIA_IDOSO, MEIA_PCD, SOLIDARIA, ECONOMICA
  comprovacaoMeiaId?: string }                // MEIA_PCD
// 201/200 → { pedido: PedidoResposta /* com expiraEm */, inscricaoId }
// 409 → SELECAO_INDISPONIVEL (5.3) | códigos de elegibilidade e de pedido (5.5)
```

**Antes da transação:** identidade do beneficiário (5.4.1), CPF, banimento, idade mínima do evento, modalidade e duplicidade (validações reaproveitadas de `pedidos.routes.ts:975-1045`); depois, elegibilidade por tipo (5.5) com a data de nascimento resolvida em 5.4.1.

**Uma transação, tudo ou nada, com ordem fixa de locks:**
1. Lock consultivo do pedido (`pedido:<id>`) ou, no primeiro vínculo, da tentativa (`vinculo:<idempotencyKey>`). Se já existe inscrição com `(pedidoId, idempotencyKey)`, devolve 200 com o mesmo resultado.
2. `bloquearKit` (kit `FOR UPDATE`) → evento `FOR UPDATE`.
3. Pedido:
   - se existe, exige `RASCUNHO`, `expiraEm > agora`, mesmo evento e mesmo comprador. **O prazo não é renovado**;
   - se não existe, cria com `compradorId` da sessão e `expiraEm = agora_banco + TEMPO_RESERVA_MINUTOS`.
4. `cota-tipo.reservar`. Se falhar: conflito `TIPO`.
5. Preço:
   - tipos com lote: o lote **ativo** + `lote_kit_precos`, sem vínculo ao pedido (D15);
   - Econômica: grava `lote_preco_economica_id`;
   - sem lote ativo: conflito `TIPO`/`SEM_LOTE`;
   - `precoEsperado ≠ preço`: conflito `PRECO`.
6. Se `tipoIncluiItens(tipo)`: itens obrigatórios **ordenados por `item_evento_id`, `id`** → `decrementarEstoqueItemEvento` + `InscricaoItemKit`. Um `EstoqueItemError` vira conflito `TAMANHO` ou `ITEM`. Os contadores legados `kits.quantidade_usada` e `itens_kit.quantidade_usada` não são alterados.
7. `inscricao.create` com status `RESERVADA`, `tipo_inscricao`, `lote_kit_id` (exceto na Econômica), valor, `vinculo_idempotency_key`, termos (versão, hash, IP, UA) e comprovação vinculada. No 'EU', o perfil do comprador é completado na mesma transação (5.4.1).
8. `recalcularTotaisPedido`.
9. `sincronizarCapacidadeEStatusEvento(eventoId, 'NOVA_RESERVA', tx)`: o evento esgota na última vaga (o lock do evento já está com a transação).

Em conflito, a transação desfaz tudo e o 409 traz a `disponibilidade` lida depois do rollback.

`EstoqueItemError` (`estoque-item.service.ts:9-23`) passa a carregar `itemKitId` e `tamanho` e ganha `toConflito()`. O comportamento atômico não muda.

#### 5.4.1 Beneficiário: quem pode ser e de onde vem cada dado

O vínculo exige sessão; terceiro sem cadastro não é inscrito: ele cria a própria conta antes (regra que já existia, `BeneficiarioStep.tsx:557` em `cce9836`).

**'EU' (o próprio comprador).**
- `email` precisa ser o e-mail do comprador. Se o perfil tem CPF, `cpf` precisa ser esse CPF. Senão: 400 `BENEFICIARIO_EU_OUTRA_PESSOA` ("Para inscrever outra pessoa, escolha Outra pessoa.").
- Perfil sem CPF: o CPF informado só é aceito com `vincularCpfAoCadastro: true`. Sem a flag, 409 `CPF_NAO_VINCULADO`; CPF de outra conta, 409 `CPF_DUPLICADO`. São os payloads atuais de `resolverIdentidadePendente`, e o CPF segue o mesmo mecanismo de hoje.
- Depois da resolução, a identidade precisa ser a do comprador (`usuarioPreVinculadoId === sessão`). Caso contrário, 400 `BENEFICIARIO_EU_OUTRA_PESSOA`, como defesa.

**'OUTRO' (atleta com conta).** Só o CPF.
- CPF inválido: 400 `CPF_INVALIDO`; banido: 403 `CPF_BLOQUEADO`; CPF do próprio comprador: 400 `USE_PARA_MIM`.
- Sem conta ATIVA: 404 `CPF_LOOKUP_FAILED`.
- Perfil sem data, sexo, telefone ou endereço: 422 `PERFIL_TITULAR_INCOMPLETO`; e-mail inválido no perfil: 422 `CPF_LOOKUP_FAILED`.
- Nada do perfil do titular é alterado, e nenhum dado dele volta ao navegador.

| Dado do atleta | 'EU' | 'OUTRO' |
|---|---|---|
| nome, e-mail | perfil do comprador (nome vazio no perfil → informado) | perfil do titular |
| CPF | perfil; se vazio, o informado (com `vincularCpfAoCadastro`), gravado só na inscrição. O perfil recebe o CPF na confirmação do pagamento (`confirmarIdentidadeDaInscricao`), como hoje; nunca no vínculo | o informado = perfil do titular |
| data de nascimento, sexo | perfil; se vazio, o informado, gravado no perfil do comprador na transação | perfil do titular |
| telefone | o informado, gravado no perfil do comprador (como hoje) | perfil do titular (não é sobrescrito) |
| cidade, estado | os informados | endereço do perfil do titular |

Idade mínima do evento, faixa etária e elegibilidade (5.5) usam a data de nascimento desta tabela. Valores informados para campos que o perfil já tem são ignorados.

### 5.5 Elegibilidade e termos

| Tipo | Regra | Erros |
|---|---|---|
| MEIA_IDOSO | 60 anos ou mais pela data de nascimento do atleta resolvida em 5.4.1 + termo `meia-idoso-v3`. Sem documento e sem conferência | 422 `IDADE_MINIMA_MEIA_IDOSO`, `TERMO_OBRIGATORIO` |
| MEIA_PCD | Termo `meia-pcd-v3` + `comprovacaoMeiaId` válido do usuário da sessão (regra atual, `pedidos.routes.ts:584-617`). A análise do admin acontece depois da confirmação; rejeição gera estorno automático (`meia-entrada.routes.ts:192-224`) | `COMPROVANTE_MEIA_OBRIGATORIO`, `COMPROVANTE_MEIA_INVALIDO`, `COMPROVANTE_MEIA_JA_UTILIZADO` |
| SOLIDARIA | Aviso `solidaria-v1` aceito. Sem conferência no PDV | `TERMO_OBRIGATORIO` |
| ECONOMICA | Termo atual `economica-v3`, sem itens | atuais |

Os termos ficam versionados em `meia-entrada.constants.ts`. Os ajustes por evento de `obterTermosMeia` (`:81-108`) valem só para a v2.

### 5.6 Rotas

| Rota | Tratamento |
|---|---|
| `POST /pedidos/iniciar`, `POST /:pedidoId/adicionar-inscricao`, `POST /:pedidoId/adicionar-inscricao-terceiro` | **Removidas** (D16), junto com testes, scripts k6 e a ação `INCLUSAO_INSCRICAO` de `pedido-acesso.ts` se ficar sem uso |
| `POST /pedidos/conferir-selecao`, `POST /pedidos/vincular` | Novas (5.3, 5.4) |
| `DELETE /:pedidoId/inscricoes/:inscricaoId` | Mantida. Libera com `cota-tipo.liberarReserva` + `devolverItensDaInscricao` (estoque via `InscricaoItemKit`; `itens_kit.quantidade_usada` só dos opcionais). Não altera `kits.quantidade_usada` em inscrição com `tipo_inscricao` |
| `POST /pedidos/retomar`, `GET /pedidos/:id`, checkout, cupom | Mantidas. Toda inscrição da resposta vem de um select único (`SELECT_INSCRICAO_PEDIDO`) e traz o tipo e `itensKit: [{ itemKitId, nome, tamanho }]`, ordenado por `itemKit.ordem` e `itemKitId` (vazio na Econômica). `tamanhoKit` fica como fallback das inscrições antigas. A visibilidade segue `filtrarPedidoParaResposta` (`pedido-acesso.ts`); sem dado pessoal novo (09/12) |
| Criação de troca de kit (`trocas-kit.routes.ts`) | 409 `TROCA_MEIA_DESATIVADA`. Leitura e expiração das trocas existentes continuam. A conclusão de troca antiga (pagamento aprovado avisado depois) é recusada com `TROCA_MEIA_DESATIVADA`, sem escrita, e registrada para estorno manual. No webhook, `TROCA_MEIA_DESATIVADA` é erro definitivo: job FAILED na primeira tentativa, com registro em `errorLog` (`trocaId`, `pagamentoId`) para a conciliação |
| `PUT /kits/:id` | Sem `lotes` (400 `LOTES_POR_COMANDO_PROPRIO`) e sem flags e cotas antigas |
| `PUT /kits/:id/tipos` | Nova: `{ tipos: [{ tipo, quantidade }] }`. Cota abaixo da ocupação → 409 `COTA_ABAIXO_DA_OCUPACAO`. Na mesma transação, `sincronizarCapacidadeEStatusEvento(eventoId, 'ALTERACAO_KITS')` (atualiza limites; reabre o evento se a capacidade subiu) |
| `PATCH /kits/:id/quantidade` | Só `quantidadeCortesia`. `quantidade` no corpo → 400 `QUANTIDADE_POR_TIPO` (a cota da INTEIRA muda só por `PUT /tipos`) |
| Comandos de lote | Ver 7.3 |

### 5.7 Expiração e liberação

O caminho é o mesmo de hoje: `expiration.worker.ts:174` → `finalizarPedidoNaoPago` → transição de status condicional por inscrição (`unpaid-finalization.service.ts:600-611`) → `cota-tipo.liberarReserva` → estoque via `InscricaoItemKit` (`:633-645`). A liberação é única porque a transição de status é condicional.

- Confirmação: `cota-tipo.confirmar`.
- Reembolso e cancelamento de confirmada: `cota-tipo.liberarConfirmada`.
- Legadas: nenhuma das duas mexe nas cotas novas.

Expiração, DELETE e reembolso devolvem os itens por `devolverItensDaInscricao` (`estoque-item.service.ts`), regra única: estoque real sempre; `itens_kit.quantidade_usada` só de item opcional; `kits.quantidade_usada` nunca para inscrição com `tipo_inscricao` (legadas e cortesias mantêm o comportamento atual).

## 6. Frontend: fluxo de inscrição

### 6.1 Login

Sem usuário: `router.replace('/login?redirect=' + encodeURIComponent('/eventos/{slug}/inscricao'))`. O redirect já é aceito e propagado pelo login (`login/page.tsx:58-67`), cadastro, Google (`google.routes.ts:15-28`), link mágico e completar-cpf. O `AuthGate.tsx` e o seu uso (`page.tsx:1552-1557`) saem.

### 6.2 Componentes

`inscricao/page.tsx` (hoje 2.243 linhas) vira o orquestrador; os demais ficam em `_components/`:

| Componente | Responsabilidade e estado |
|---|---|
| `page.tsx` | Fase (`'selecao' \| 'vinculo' \| 'carrinho' \| 'pagamento' \| 'confirmado'`) e `pedido`, que vem do servidor |
| `useSelecaoReducer.ts` | `{kitId, tipo, tamanhos, categoriaId}` + status (`'editando' \| 'conferindo' \| 'conflito'`). `aplicarConflitos` desmarca só o alvo: TIPO limpa tipo e medidas; TAMANHO limpa aquela medida; ITEM limpa as medidas do item; PRECO atualiza o preço e exige novo clique |
| `SelecaoStep.tsx` | Kit → os 5 tipos, sempre visíveis → medidas dos itens obrigatórios (se `tipoIncluiItens`) → modalidade → "Avançar" |
| `VinculoStep.tsx` | "Vincular meus dados" ou outro atleta (campos de `BeneficiarioStep.tsx`), termo do tipo e upload do comprovante PcD (fluxo atual, `page.tsx:864`) |
| `CarrinhoStep.tsx` | Atletas com tipo, medidas e preço; remover; "Adicionar outro atleta" (volta à Seleção no mesmo pedido, com o reducer zerado); "Ir para pagamento" |

O carrinho mostra as medidas a partir de `itensKit` da resposta do servidor ("Camiseta: M, Viseira: G"; Econômica: "Sem itens de kit"; inscrição antiga sem itens: "Tamanho {tamanhoKit}"). Não guarda medidas em estado local: recarregar ou retomar mostra o mesmo conteúdo (09/12).

Saem `AuthGate.tsx`, `KitSelector.tsx`, `steps/KitStep.tsx`, `steps/ModalidadeStep.tsx`, `kitAvailability.ts` e os extras. `Timer.tsx` fica. O estado SOLD OUT é derivado no render a partir do campo `esgotado`.

### 6.3 Dados, cliques e virada

- A disponibilidade é buscada com `no-store` + `AbortController` ao entrar na Seleção e ao voltar do Carrinho. Depois de um 409, usa o retrato que veio na resposta.
- Um evento `LOTE_VIRADO` (stream de `lotes-events.service.ts`) durante a Seleção recarrega a disponibilidade e avisa "O lote virou. Confira o novo valor.".
- "Avançar" e "Vincular" ficam desabilitados durante o envio. A `idempotencyKey` é gerada por tentativa e reaproveitada nas retentativas.

### 6.4 Acessibilidade

- Tipos e medidas: `fieldset` + `legend` + `input type="radio"`. Esgotado = `disabled` + "SOLD OUT" visível no `label`.
- Conflito: mensagem no grupo (`aria-describedby`, `aria-invalid`), resumo em `role="alert"` e foco no primeiro grupo em conflito.
- Sem animação nova; o DOM é pequeno.

### 6.5 Expiração e elegibilidade

- **Expiração:** `Timer` `onExpire` → `GET /pedidos/:id` → "Sua reserva expirou" (`aria-live`) → reducer zerado, pedido descartado, volta à Seleção, com as seleções perdidas. O 409 `PEDIDO_EXPIRADO` no vínculo faz o mesmo.
- **`IDADE_MINIMA_MEIA_IDOSO`:** aparece no Vínculo com "Trocar atleta" e "Voltar e escolher outro tipo" (mantém kit e modalidade).

## 7. Admin: kit, lotes e virada

### 7.1 Kit

- Bloco "Vagas por tipo" com os 5 campos sempre visíveis (`label` + `input type=number min=0`), a ocupação e o mínimo permitido. A INTEIRA aceita "sem limite" só quando já é assim hoje.
- Salvo por `PUT /kits/:id/tipos`, fora do autosave genérico, com estados salvando, salvo e erro no próprio bloco.
- Saem os checkboxes `somente60Mais`, `aceitaPcd`, `aceitaProfSaude` e `aceitaEconomica`, e as cotas de meia e de Econômica.
- A UI de item opcional pago (`isOpcional`/`preco`) sai.

### 7.2 Comportamento atual (o que gera a impressão de "cria dois ou nenhum")

1. "Novo lote" põe o lote na lista local e o contador "Lote N de M" sobe na hora (`GerenciadorKits.tsx:273-295`, `:451`).
2. "Criar lote" só tira as marcas locais (`:300-304`). Quem grava é o autosave do kit inteiro, 800 ms depois (`editar/page.tsx:1322-1342`).
3. Edições gravadas sem ação explícita:
   - preço, a cada tecla (`GerenciadorKits.tsx:482-488`);
   - quantidade da virada, no blur (`:604-605`);
   - data, a cada mudança (`:569-580`);
   - trocar o modo apaga e grava (`definirModo`, `:397-428`).
4. O aviso fica longe do lote:
   - "Salvo" só no cabeçalho (`editar/page.tsx:1508-1521`);
   - erros no banner do topo (`:1335`, `:1681-1686`);
   - o autosave desiste em silêncio quando há rascunho ou valor pendente em qualquer kit (`:1184-1212`).
5. Depois de "Finalizar lote", `onFinalizar` reaplica um `kits` capturado antes do `await` (`GerenciadorKits.tsx:1604-1607`), e o `kitsRef` não é atualizado (`editar/page.tsx:1303-1310`).
6. Os ids dos lotes são casados por posição (`mergeSavedKitIds`, `editar/page.tsx:579-584`).

**Defeitos da virada automática, eliminados por D13:**
- reabertura do lote antigo por reposição de reserva (`kit-lotes.service.ts:121-133`, `:214-222`; gatilho de `migrations/20260727120000`);
- virada gravada só quando alguém mexe no kit, sem worker;
- projeção com o relógio da aplicação divergindo do banco (`:61-65`, `:413`, `:456`);
- dois lotes "Em andamento" (`calcularStatusLote`, `:74-75`);
- a virada manual escolhe o lote atual sem gravar antes as viradas pendentes (`:802-806`);
- rótulo de quantidade enganoso, que na verdade é o total acumulado do kit (`GerenciadorKits.tsx:590`, `kit-lotes.service.ts:619-621`).

### 7.3 Comandos de lote (backend: `kits.routes.ts` + `kit-lotes.service.ts`)

Todos travam o kit (`bloquearKit`), usam o relógio do banco, gravam auditoria, publicam o evento depois do commit e respondem `{ lotes: LoteKitApi[], loteAtivoId, mensagem? }` com a lista completa lida do banco.

- **`POST /api/kits/:kitId/lotes`** com `{ idempotencyKey, precos: Record<TipoInscricao, number> }`:
  - chave já usada: 200 com o estado atual. Mesma `idempotencyKey` com os mesmos 5 preços → 200 com a lista atual; com preços diferentes dos gravados no lote dessa chave → 409 `IDEMPOTENCY_KEY_REUTILIZADA`;
  - o lote nasce `AGUARDANDO` com o próximo número;
  - **se o kit não tem lote ativo** (último finalizado ou kit sem lotes), nasce ATIVO (`inicio_em = agora`, `iniciado_por = 'MANUAL'`), com a mensagem "Este lote já está vendendo".
- **`PATCH /api/kits/:kitId/lotes/:loteId`** com `{ precos }`:
  - AGUARDANDO: editável;
  - ATIVO: 409 `LOTE_VALOR_IMUTAVEL` (regra atual);
  - FINALIZADO: 409 `LOTE_HISTORICO_IMUTAVEL`.
- **`DELETE /api/kits/:kitId/lotes/:loteId`**: só AGUARDANDO sem inscrições; renumera os AGUARDANDO seguintes.
- **`POST /api/kits/:kitId/lotes/:loteId/finalizar`** (sem corpo; o `loteId` é o lote esperado):
  1. Lê os fatos gravados sob lock. Não existe gatilho automático a aplicar, e a migração (4.5) já gravou o legado.
  2. Lote já FINALIZADO: **200** com o estado atual e a mensagem "Este lote já tinha sido finalizado. Lote ativo: N".
  3. Lote AGUARDANDO: 409 `LOTE_NAO_ATIVO`.
  4. Senão, `finalizado_em = agora`. O próximo AGUARDANDO por número recebe `inicio_em = agora` e `iniciado_por = 'MANUAL'`. Se não houver próximo, as vendas param (`SEM_LOTE`) com a mensagem "As vendas deste kit pararam até um novo lote ser criado".
  5. `kits.valor` passa a refletir o novo lote ativo. Publica `LOTE_VIRADO`.
  - O índice único de 3.3 garante um único ativo mesmo em corrida.
- `sincronizarLotesDoKit` e `planejarViradas`/`materializarGatilhos` saem (os dois últimos só existem no script de migração 4.5). `calcularStatusLote` usa só `inicio_em`/`finalizado_em`. `resolverLoteVigente` passa a "lote ativo ou `SEM_LOTE`", sem `PedidoKitLote` e sem `PEDIDO_LOTE_ENCERRADO`. A criação de kit (`POST /kits`, batch) cria o lote 1 ATIVO com os 5 preços.
- **Ocupação por lote** (`vagas_reservadas_ativas` + `vagas_consumidas`): só informativa (D14).

### 7.4 UX de lotes

- **Tabela** com todos os lotes (em mobile, um cartão por lote). Colunas: Lote · Status (Em andamento, Aguardando, Finalizado) · Inteira · Solidária · Meia Idoso · Meia PcD · Econômica · Ocupação · Ações.
- **Criar:** "Novo lote" abre um formulário único abaixo da tabela e fica desabilitado enquanto ele está aberto.
  - Os 5 preços vêm pré-preenchidos com os do último lote.
  - "Criar lote" + "Cancelar". Enquanto envia, o botão fica desabilitado com "Criando lote…".
  - Sucesso: fecha o formulário, destaca e anuncia a linha ("Lote 3 criado", `aria-live`).
  - Erro: aparece no formulário (`role="alert"`, foco no campo).
  - **O contador e a tabela só mudam com a resposta do servidor.** Nada é gravado no `onChange` nem no blur.
  - Preço R$ 0,00 em tipo diferente da Econômica pede confirmação.
- **Editar (AGUARDANDO):** "Editar" na linha → campos editáveis → "Salvar"/"Cancelar", com os estados salvando, "Salvo" (selo na linha por 2 s) e erro na linha.
  - ATIVO: preços só leitura, com "Preço de lote em andamento não pode ser alterado".
  - FINALIZADO: só leitura.
- **Excluir:** só AGUARDANDO sem inscrições, com confirmação.
- **"Finalizar lote"** só na linha do lote ativo. Abre um `<dialog>` (`showModal`, foco preso e devolvido) com:
  - os preços atuais e os do próximo lote (5 tipos);
  - o número de reservas em andamento, com a frase "Quem já vinculou mantém o preço atual; os próximos atletas pagam o novo";
  - sem próximo lote, o aviso "Não há próximo lote: as vendas deste kit vão parar".
  - Estados finalizando, finalizado e erro. A tabela é substituída pela resposta.
- **Estado no frontend:** um novo `LotesKit.tsx` é dono do estado de servidor dos lotes, com status em união discriminada (`ocioso`/`enviando`/`erro`). A atualização do pai usa um updater funcional (`setKits(prev => …)`). Saem `rascunho`, `valorPendente`, os ids `lote-ui-`, o carrossel, os modos de virada, `quantidadesEmEdicao`, `modosVirada` e o `mergeSavedKitIds` dos lotes. Ao sair com o formulário alterado, o sistema pede confirmação.
- **"Finalizar lote" não roda o salvamento completo do evento.**

## 8. Área do atleta, PDV e termos

### 8.1 Área do atleta

- O selo **Tipo** em todas as inscrições vem de `rotuloTipoInscricao(tipoExibicao, tipoVaga)` em `frontEnd/src/lib/tipo-inscricao.ts` (`lib/inscricao-economica.ts` sai).
  - Rótulos: "Inteira", "Solidária", "Meia Idoso", "Meia PcD", "Kit econômico", "Cortesia".
  - Legadas, como hoje: "Meia profissional da saúde", "Meia-entrada" (meia sem categoria) e, pelo nome do kit (4.3), "Meia Idoso"/"Meia PcD".
- O atleta mostrado é o vinculado; "Pago por X" continua como hoje (`inscricoes.routes.ts:883-894, 1028-1038`).
- `IngressoView.tsx` e `lib/comprovante.ts` mostram o tipo e as medidas.
- Saem o menu de troca meia→inteira (`atleta/inscricoes/page.tsx:503`) e o `TrocaKitModal.tsx`.

### 8.2 PDV e retirada

`atleta/pdv/[eventoId]/page.tsx` (tipos hoje em `:103`, `:418`) mostra o tipo, o kit e as medidas quando há `itensKit`. A Econômica, as meias antigas e as legadas aparecem como "Sem itens de kit". Sem conferência de alimento.

### 8.3 Termos (rascunhos para validação de Pedro e Thaís e do advogado, por causa do ofício 743/2026 do MPDFT)

**Meia Idoso (`meia-idoso-v3`)**
> Declaro que o atleta beneficiário desta inscrição possui 60 anos ou mais e que os dados informados são verdadeiros.
>
> Seguindo a Lei nº 10.741/2003 (Estatuto da Pessoa Idosa), a pessoa idosa tem desconto de 50% para acessar o evento. Esta inscrição inclui o kit completo do atleta, com os mesmos itens da inscrição inteira, inclusive a camiseta no tamanho escolhido, além de número de peito, chip de cronometragem, medalha e brindes pós-prova.

**Meia PcD (`meia-pcd-v3`)**
> Declaro que o atleta beneficiário desta inscrição é uma pessoa com deficiência e que as informações apresentadas são verdadeiras.
>
> Conforme a Lei nº 12.933/2013 e o Decreto nº 8.537/2015, a pessoa com deficiência tem direito ao pagamento de meia-entrada para acesso a eventos esportivos, mediante comprovação da sua condição. Esta inscrição inclui o kit completo do atleta, com os mesmos itens da inscrição inteira, inclusive a camiseta no tamanho escolhido, além de número de peito, chip de cronometragem, medalha e brindes pós-prova.
>
> Comprometo-me a enviar um laudo ou documento comprobatório válido, em formato de imagem ou PDF, para análise da organização.
>
> Estou ciente de que, caso o documento não seja aprovado, minha inscrição será cancelada e, quando houver pagamento, o processo de estorno será iniciado.
>
> Estou ciente de que os documentos enviados serão utilizados exclusivamente para análise da elegibilidade à meia-entrada, conforme o aviso de privacidade da plataforma.

**Solidária (`solidaria-v1`)**
> Declaro que vou doar 1 kg de alimento não perecível, a ser entregue na retirada do kit, em apoio à ação solidária do evento.
>
> Esta inscrição inclui o kit completo do atleta, com os mesmos itens da inscrição inteira, inclusive a camiseta no tamanho escolhido, além de número de peito, chip de cronometragem, medalha e brindes pós-prova.

O termo da Econômica (`economica-v3`) não muda.

## 9. Consumidores afetados

Regra geral: ler `tipo_inscricao`; legadas, só via `tipoExibicao`; nenhuma leitura direta de `tipoPrecoKit`/`categoriaEspecialKit` fora de `tipo-inscricao.ts`.

**Backend**

| Arquivo | Tratamento |
|---|---|
| `modules/pedidos/pedidos.routes.ts` | Rotas novas (5.3, 5.4); removidas `/iniciar` e `adicionar-inscricao(-terceiro)` (incluindo `validarRequisitosMeiaEntrada`, que vai para o serviço de vínculo); extras saem; respostas com o tipo |
| `modules/pedidos/inscricao-economica.service.ts` | Absorvido pelo serviço de vínculo |
| `modules/pedidos/pedido-acesso.ts` | Remover a ação de inclusão se ficar sem uso |
| `modules/inscricoes/inscricoes.routes.ts` | Filtros por tipo (`:1455-1482`) com as legadas como opções "Legado"; `formatarEntregaEconomica` (`:577`) por `tipoIncluiItens`; transferência de meia (`:1139`) por MEIA_* ou legada; admin-create e colaborador-create (cortesias) gravam `INTEIRA`; extras (`:2410`, `:3023`) saem; reconfirmação (`:1893-1918`) usa `cota-tipo` |
| `modules/inscricoes/cortesia.routes.ts`, `services/cortesias-legado-import.runner.ts` | Gravam `tipo_inscricao = INTEIRA` |
| `modules/inscricoes/inscricoes.routes.ts` (admin-create, colaborador-create), `modules/inscricoes/cortesia.routes.ts` (resgate) | Gravam INTEIRA; `extras` não vazio → 400 `EXTRAS_REMOVIDOS`; `extrasJson` não é mais gravado; medidas dos itens obrigatórios por `tamanhosObrigatorios: Record<itemKitId, medida>` (admin-create, colaborador-create e resgate), com `tamanhoKit` aceito como medida padrão no admin-create e no colaborador-create; validação por `validarSelecoesKit` |
| `modules/eventos/eventos.routes.ts` (`GET /eventos/admin/:id/vagas`) | Capacidade por kit = soma das cotas + legadas ativas (`resumirCotasDoKit`); restantes = capacidade − VENDA ativas do kit |
| `modules/inscricoes/trocas-kit.routes.ts`, `services/troca-kit.service.ts` | Criação bloqueada; trocas antigas continuam legíveis e expiráveis |
| `modules/kits/kits.routes.ts` | Payload sem flags e cotas antigas; `PUT /:id/tipos`; comandos de lote (7.3); disponibilidade (5.2); relatório de estoque |
| `services/kit-lotes.service.ts` | Virada manual, status por fatos gravados, preços por tipo; saem gatilhos automáticos, `PedidoKitLote` e `sincronizarLotesDoKit` |
| `services/lotes-events.service.ts` | Só `LOTE_VIRADO`/`LOTE_ATUALIZADO`; sai `LOTE_REABERTO` |
| `modules/eventos/prestacao-de-contas.routes.ts`, `services/prestacao-lotes.service.ts` | Agrupamento por tipo + legadas; preços de `lote_kit_precos` |
| `modules/pagamentos/pagamentos.routes.ts`, `services/payment-quote.service.ts` | Leitura do tipo; a regra de cupom que zera pedido com Econômica continua |
| `modules/dev/dev.routes.ts`, `scripts/copy-events-to-local.mjs`, `scripts/reconcile-kit-lotes.ts` | Seeds e cópia com as tabelas novas; o reconcile de lotes é revisto ou removido |
| `services/reservation.service.ts` | Ramos de venda vão para `cota-tipo.service`; a cortesia fica |
| `services/event-capacity-sync.service.ts`, `services/event-capacity.service.ts` | Capacidade e status do evento pela soma de `kit_tipos_inscricao` + legadas ativas |
| `services/kit-inventory.service.ts`, `kit-inventory-presentation.service.ts`, `admin-metrics.service.ts` | Contadores da tabela nova + legadas |
| `services/kit-selection-validation.service.ts` | Saem `validarAusenciaDeItensNaMeia` e os extras; fica a validação por `tipoIncluiItens` |
| `services/checkout-cortesia.service.ts` | Conversão venda↔cortesia com `cota-tipo` e lote ativo |
| `services/inscricao-duplicidade.service.ts` | Sai a sugestão de troca meia→inteira |
| `services/inscricao-kit-modalidade.service.ts` | Troca de medida pelo admin mantida; sem itens na Econômica, nas meias antigas e nas legadas |
| `services/payment-confirmation.service.ts`, `refund.service.ts`, `unpaid-finalization.service.ts`, `workers/webhook.worker.ts` | `cota-tipo.*` (sem efeito nas legadas); estoque inalterado; sai `LOTE_REABERTO` (`unpaid-finalization.service.ts:675`) |
| `modules/meia-entrada/*` | Termos v3 e Solidária; análise inalterada |
| `k6/`, testes de integração das rotas removidas | Atualizados para `vincular` |

**Frontend**

| Arquivo | Tratamento |
|---|---|
| `app/eventos/[slug]/inscricao/**` | Seção 6 |
| `admin/eventos/[id]/editar/page.tsx`, `_components/steps/KitsStep.tsx`, `components/eventos/GerenciadorKits.tsx` (+ `LotesKit.tsx`) | Seção 7 |
| `admin/eventos/[id]/inscritos/page.tsx` | Filtro e coluna por tipo; CSV (`:1893-1915`) com o rótulo novo, só CONFIRMADA |
| `admin/eventos/[id]/inscritos/_components/ModalEditarKit.tsx` | Medidas só com itens |
| `admin/eventos/[id]/prestacao-de-contas/_components/*` | 5 tipos + legadas |
| `atleta/inscricoes/page.tsx`, `[id]/page.tsx`, `IngressoView.tsx`, `components/atleta/TrocaKitModal.tsx` | Seção 8.1 |
| `atleta/pdv/[eventoId]/page.tsx` | Seção 8.2 |
| `lib/tipo-inscricao.ts` (substitui `lib/inscricao-economica.ts`), `lib/comprovante.ts` | Rótulos e tipo |
| `components/admin/suporte/InscricaoModal.tsx`, `components/atleta/CourtesyRedeemModal.tsx` | Exibição do tipo; sem extras |

## 10. Erros e concorrência

| Cenário | Garantia | Resultado |
|---|---|---|
| Última unidade de uma medida | `UPDATE … usada < total` + gatilho de estoque | 409 `TAMANHO`; só a medida é desmarcada |
| Última vaga do tipo | `UPDATE` condicional + `CHECK` | 409 `TIPO` |
| Duplo clique ou retentativa no vínculo | `UNIQUE(pedido_id, vinculo_idempotency_key)` + busca prévia | A mesma resposta, sem reserva extra |
| Lote vira entre a Seleção e o Vínculo | Preço lido do lote ativo na transação | 409 `PRECO` com o valor novo |
| Lote vira com o carrinho aberto | Inscrições guardam lote e valor; sem vínculo pedido↔lote | Já vinculados mantêm o preço; o próximo entra no novo |
| Duas finalizações simultâneas do mesmo lote | Lock do kit + índice "um ativo por kit" + idempotência por estado | Uma vira; a outra recebe 200 com "já tinha sido finalizado" |
| Duplo clique em "Criar lote" | Botão travado + `UNIQUE(kit_id, criacao_idempotency_key)` | Um lote |
| Ordem de locks | pedido → kit → evento (gatilho) → itens por `item_evento_id` | Sem deadlock |
| Pedido expirado durante o vínculo | `expiraEm` checado na transação | 409 `PEDIDO_EXPIRADO` → volta ao início |
| Tipo desconhecido no gatilho | `RAISE` | Falha explícita |

Logs estruturados nos caminhos novos: `pedidoId`, `kitId`, `loteId`, `tipo`, `itemKitId`, `tamanho`, `alvo`, `idempotencyKey`. Sem CPF e sem e-mail.

## 11. Testes

**Integração com banco real**, rodando N requisições simultâneas com `Promise.all`:
1. Última unidade de uma medida: 1 sucesso e N−1 conflitos `TAMANHO`; `quantidade_usada = total`; nenhuma cota presa.
2. Última vaga de cada um dos 5 tipos.
3. Duplo clique no vínculo com a mesma chave: 1 inscrição e 1 unidade de estoque.
4. Rollback completo quando o tipo reserva e o 2º item esgota.
5. Worker de expiração executado duas vezes: libera tipo e medidas uma única vez.
6. Confirmação, reembolso e cancelamento movem os contadores do tipo; legadas não mexem nas cotas novas.
7. A Econômica recusa itens no serviço e no gatilho.
8. Gatilho de capacidade: limite = soma das cotas + legadas ativas; tipo inválido gera erro.
9. **Virada manual concorrente:** duas finalizações do mesmo lote → um único ativo, a segunda recebe 200; o índice único impede dois ativos.
10. **Carrinho atravessando a virada:** atleta 1 vinculado no lote 1, admin finaliza, atleta 2 vincula → preços diferentes no mesmo pedido; checkout com o total correto; sem `PEDIDO_LOTE_ENCERRADO`.
11. **Último lote finalizado:** disponibilidade `SEM_LOTE` em todos os tipos; `vincular` → 409; criar lote → nasce ATIVO e as vendas voltam.
12. Lotes:
    - `POST` com a mesma chave duas vezes → 1 lote;
    - lote ATIVO recusa edição de preço;
    - DELETE só em AGUARDANDO sem inscrições;
    - `PUT /kits/:id` com `lotes` → 400;
    - rotas removidas → 404.

**Migração**, no banco copiado do `contapassosv2`:
- `db:deploy` + `verificar-conversao.ts` sem divergência.
- Divisão da meia:
  - T=100, I=70, P=10 → qI=70, qP=30;
  - T=101 sem vendas → qI=51, qP=50 (empate favorece o Idoso);
  - T=100, I=30, P=30 → 50 e 50;
  - T=100, I=20, P=60 → qI=40, qP=60;
  - com legadas: L=10, T=100 → divisão sobre 90;
  - excesso relatado;
  - kit só com PcD.
- **Legadas intactas:** hash das colunas antes e depois igual; `tipo_inscricao` NULL; rótulo antigo.
- Lotes: viradas devidas gravadas antes da conversão; relatório de kits cujo lote vigente mudou; um ativo por kit.

**Unitários:** `tipoIncluiItens`, `tipoExibicao`, elegibilidade de idade (fuso, aniversário no dia), algoritmo de divisão, mapeamento 4.3, `calcularStatusLote` por fatos gravados, `aplicarConflitos`, rótulos.

**Verificação automática de estrutura:** teste que falha se `tipoPrecoKit` ou `categoriaEspecialKit` forem lidos fora de `tipo-inscricao.ts`.

**Frontend/E2E** (Playwright, se o repo adotar; senão Testing Library):
- login com redirect (e-mail, Google, cadastro) e volta ao fluxo;
- SOLD OUT não selecionável e anunciado;
- conflito desmarca só o alvo e move o foco;
- expiração volta ao início;
- teclado completo na Seleção e no Vínculo;
- lotes: nada é enviado no blur, o contador só muda com a resposta, duplo clique cria um lote, o erro aparece no formulário, o diálogo de finalizar mostra preços e reservas e avisa sobre o último lote.

## 12. Riscos

| Risco | Mitigação |
|---|---|
| Estoque de camiseta menor que as cotas, agora que meias e Solidária consomem | A cliente cadastra o estoque exato; o SOLD OUT por item esgotado protege a venda |
| Ofício do MPDFT (meia PcD sem camiseta) | Kit completo nas meias novas; termos v3 validados pelo advogado; meias antigas inalteradas (registrar na resposta jurídica) |
| Gravar as viradas pendentes na migração muda o lote vigente de algum kit | O relatório lista os kits afetados para Pedro revisar antes de usar o banco |
| Com virada só manual, o lote não vira sozinho | O diálogo e a tabela deixam o estado explícito; o último lote finalizado mostra SEM_LOTE |
| Pedido com preços de lotes diferentes | Cada inscrição guarda o próprio valor; checkout e Pix usam o total recalculado |
| Colunas antigas mantidas por causa das legadas | Gatilho deriva as colunas a partir do tipo + teste que impede ler as colunas antigas |
| Refatoração de cerca de 45 arquivos e de uma página de 2.243 linhas | Etapas no Plan por camada; typecheck sem `as any` nos pontos novos; decomposição da 6.2 |
| Remoção das rotas antigas | Frontend e backend sobem juntos (ver roteiro); aba antiga recebe erro e precisa recarregar |

## 13. Fora do escopo

- Deploy em produção.
- Cortesia como tipo.
- Prof. Saúde.
- Remoção das inscrições legadas e das colunas `tipo_preco_kit`/`categoria_especial_kit` (ano que vem).
- Contadores legados `vagas_ocupadas`, `quantidade_usada` e `tamanho_kit`.
- Conferência de alimento no PDV.
- Documento de idade.
- Validação de estoque contra a soma das cotas.
- Virada automática por data ou quantidade.

## Roteiro de publicação (fora do escopo)

Decisão de 09/12 (opção b, aprovada por Pedro), atualizada em 10/12 pela [[Conta Passos - Publicação v2 e Migração dos Dados - Spec]]. A publicação tem duas fases. O build não aplica migration (`build` = `prisma generate && tsc`): o banco de produção só muda quando Pedro roda `npm run db:deploy:production`, e o `prisma migrate deploy` aplica todas as migrations pendentes presentes na pasta naquele momento. Claude e os agentes não rodam nada em produção além de leitura. Comandos de produção: `NODE_ENV=production node scripts/run-with-env-file.mjs .env.main -- npm run <script>:production`.
- A pasta `20261218100000_tipos_inscricao_contract` entra num commit separado, criado e publicado só depois que a Fase 1 rodou em produção. Antes do deploy da Fase 1, confirmar que ela não existe no checkout: `ls BackEnd/prisma/migrations | grep 20261218` sem saída.
- Antes de cada `db:deploy:production`, rodar `npm run db:status:production` no mesmo checkout e conferir as pendentes.
  - Fase 1: exatamente 10: `20261210100000`, `20261210101000`, `20261210102000`, `20261210103000`, `20261212100000`, `20261212110000`, `20261213100000`, `20261214100000`, `20261214101000`, `20261214102000`.
  - Fase 2: só `20261218100000`.
  - Lista diferente: não rodar.

**Fase 1: expansão, conversão e código novo (madrugada, janela de minutos)**
1. Na véspera: ensaio com dump novo aprovado (critérios da Spec de publicação, seção 9); build do backend e do frontend da Fase 1 pronto; combinar que ninguém edita kits ou lotes no admin durante a janela.
2. Rodar `db:pre-publicacao:production`.
   - Código 3 (só pedidos abertos): esperar até 15 minutos e repetir.
   - Código 1: não publicar; resolver o bloqueio indicado e repetir.
   - Só seguir com código 0.
3. Dump do banco de produção.
4. Nesta ordem:
   a) no checkout da Fase 1: `db:status:production` (as 10 pendentes) e `npm run db:deploy:production`;
   b) só depois que ele terminar sem erro, publicar o código novo: todas as instâncias do backend (API, `start:worker`, `start:worker:whatsapp`) e o frontend.
   O código novo não roda sem as 10 migrations. O antigo tolera o schema novo por minutos. Na janela, as vendas funcionam, mas os contadores de `kit_tipos_inscricao` não acompanham, as edições de kit e lote pelo admin antigo não chegam às cotas, a troca meia→inteira ainda pode ser criada, e o admin antigo não consegue criar lote em kit com a Econômica ligada sem `valor_economica`.
   **Se o deploy falhar:** não publicar o código novo. Rodar `db:status:production` para ver qual migration falhou (a que falhou é revertida inteira; as anteriores ficam). Corrigir a causa e rodar `db:resolve-rolled-back:production <migration>`. Depois, repetir 4a na mesma madrugada; se não der, restaurar o dump do passo 3. Enquanto isso, o código antigo segue no ar, degradado.
5. Logo após a troca: `SELECT recalcular_contadores_tipo_inscricao(NULL);` e `db:verificar-tipos:production`. Se "contadores × inscrições" acusar divergência (corrida com vendas em curso), repetir os dois até zerar.
6. Conferir o que o código antigo fez na janela (marco = menor `criado_em` de `conversao_tipos_relatorio`):
   - trocas de kit criadas depois do marco: cancelar e, se pagas, estornar pelo procedimento atual;
   - inscrições com `tipo_inscricao` NULL criadas depois do marco (legadas novas): relatar ao Pedro;
   - edições de Kit e LoteKit no log de auditoria depois do marco: refazer pelo admin novo.
7. Fazer uma inscrição de teste. O único efeito restante é uma aba antiga receber erro e precisar recarregar.
8. Só agora criar e publicar o commit com a pasta `20261218100000_tipos_inscricao_contract`. Publicar esse commit não altera o banco, porque o build não migra.

**Fase 2: contração (dias depois, intervalo definido pelo Pedro; sugestão: 7 dias)**
Pré-condições:
- nenhuma instância com o código antigo (API, workers e frontend);
- `db:verificar-tipos:production` com código 0. "Legadas alteradas" vazio agora significa que nenhum tipo, preço, kit ou lote de legada mudou; retirada de kit e estornos não contam. A soma de cotas pula os kits editados depois da base;
- nenhum rollback para o código antigo previsto: depois da Fase 2 ele não roda mais, e a volta só é possível pelo dump;
- dump do banco feito imediatamente antes.

Passos: de madrugada, num checkout que contém a pasta da contração, `db:status:production` (só `20261218100000` pendente) e `npm run db:deploy:production`. Não há publicação de código nesta fase: o código novo já está no ar e roda nos dois schemas. Depois, `db:verificar-tipos:production` e uma inscrição de teste.

Entre as fases, voltar ao código antigo é só emergência e degradado: as colunas antigas de kit e lote ficam paradas desde a Fase 1, as cotas e preços vivos estão só nas tabelas novas, e o worker antigo falha ao ler e-mails `PEDIDO_CONFIRMADO_RESUMO` criados pelo código novo.


## Econômica liga/desliga (09/12)

Decisão de Pedro em 09/12. Esta seção **prevalece** sobre as partes conflitantes das seções 3 (modelo de dados), 4.4, 4.5, 4.6.1, 5.2 a 5.6, 7.3 e do roteiro de publicação. Princípio, nas palavras dele: "essas regras não tem necessidade de valores adivinharem outros valores, o admin só chega, digita o que quer e pronto".

**D3a. A Econômica tem botão liga/desliga por kit** (`kits.economica_ligada BOOLEAN NOT NULL DEFAULT FALSE`).
- Desligada: não aparece ao atleta, não reserva vaga e não exige preço. O que já foi vendido continua valendo: `confirmar` e `liberar` ignoram o botão, e as reservas em andamento podem ser pagas.
- Os outros 4 tipos não têm botão. A Inteira está sempre ativa; Solidária, Meia Idoso e Meia PcD abrem e fecham pela cota.
- A coluna fica no kit, e não em `kit_tipos_inscricao`, porque o default FALSE é seguro em todo caminho de inserção. `cotaTipo.reservar` já lê `kits` no mesmo UPDATE, e `bloquearKit` já trava essa linha.

**Preços (D-E2), garantidos no banco.**
- Todo lote tem os preços de INTEIRA, SOLIDARIA, MEIA_IDOSO e MEIA_PCD.
- Lote não finalizado de kit com a Econômica ligada também tem o preço ECONOMICA.
- Lote finalizado: o preço ECONOMICA é opcional (histórico).
- Com a Econômica desligada, o preço dela não é exigido, não aparece e não vende. Linhas já existentes ficam intactas.
- `lote_precos_economica_positiva` continua: o preço é > 0 quando existe.
- `exigir_cinco_precos_lote` vira `exigir_precos_lote`, e entra o constraint trigger diferido `kits_economica_ligada_exige_precos`.

**Conversão (D-E3), substitui 4.4 e 4.5 para a Econômica.**
- Nenhum preço da Econômica é derivado. Lote com `valor_economica` mantém o valor; lote sem ele fica sem preço ECONOMICA. `PRECO_ECONOMICA_DERIVADO` sai, junto com a premissa (errada) de que preço derivado só existia com cota 0.
- A cota ECONOMICA convertida é igual à ocupação.
- A nova migration `20261210103000_economica_liga_desliga` liga a Econômica só se:
  - `aceita_economica` for true;
  - existir ao menos um lote não finalizado;
  - **todo** lote não finalizado tiver `valor_economica`.
  
  Nesse caso a cota passa a ser `quantidade_economica`.
- Fora disso, a Econômica começa desligada e gera o relato `ECONOMICA_DESLIGADA_SEM_PRECO` (detalhe: `lotesSemPreco`, `quantidadeEconomica`, `ocupacao`). Um kit que vende a Econômica hoje mas tem algum lote futuro sem preço para de vendê-la na publicação, até ser religado. Para evitar isso, preencher `valor_economica` desses lotes no admin atual antes do deploy. Aprovado por Pedro.

**Comando (D-E4): `PUT /api/kits/:id/economica`**, numa transação com `bloquearKit`, com `adminMiddleware` e `strictOriginMiddleware`.
- **Ligar**, `{ ligada: true, quantidade, precos: [{ loteId, valor }] }`:
  - Já ligada com os mesmos valores: 200 com `repetido`. Com valores diferentes: 409 `ECONOMICA_JA_LIGADA`; a cota muda por `PUT /tipos` e o preço pela edição do lote.
  - Os `loteId` são exatamente os lotes não finalizados lidos sob a trava. Se divergirem: 409 `LOTES_ALTERADOS`, com a lista atual nos detalhes.
  - `valor` inteiro de 1 a 10.000.000. `quantidade` ≥ max(1, ocupação). A cota mínima de 1 é decisão padrão aceita.
  - **Lote ativo:** o preço da Econômica pode ser digitado enquanto não houver inscrição ECONOMICA nesse lote, em qualquer status. Depois da primeira, o valor enviado tem de ser igual ao gravado, senão 409 `LOTE_VALOR_IMUTAVEL`. Aprovado por Pedro.
  - Grava o botão, a cota, os preços, a auditoria e `sincronizarCapacidadeEStatusEvento(..., 'ALTERACAO_KITS', tx)`. Depois do commit: cache e `publicarEstadoAtualDoKit`.
- **Desligar**, `{ ligada: false }`:
  - Já desligada: 200 com `repetido`.
  - Senão grava o botão, a auditoria e a sincronização. Não mexe em preços nem na cota, que serve de pré-preenchimento ao religar.
  - Não cancela reservas abertas. Pagamento tardio de reserva expirada com a Econômica desligada é recusado como esgotado (`KIT_CAPACIDADE_EXCEDIDA`). Decisão padrão aceita.
- `reservar` passa a exigir `(tipo <> 'ECONOMICA' OR k.economica_ligada)`. A troca de kit para um kit com a Econômica desligada também é recusada.

**Concorrência (D-E5).** Ligar, desligar, os comandos de lote, `PUT /tipos` e o vínculo usam `bloquearKit` e ficam serializados. Ligar × virada: quem chega depois recebe `LOTES_ALTERADOS` ou já encontra o próximo lote com preço. Os triggers diferidos são a rede de segurança.

**Capacidade (D-E6).** Com a Econômica desligada, a capacidade conta só a ocupação dela (reservadas + confirmadas). Vale no SQL (`capacidade_venda_evento`) e na exibição (`capacidadeDeVendaDasCotas`).

**Kit novo (D-E7).** Nasce com a Econômica desligada; ligar é um passo separado. `cotasPadrao()` e `precosLoteSchema` não exigem a ECONOMICA. Cota com a Econômica desligada: 409 `ECONOMICA_DESLIGADA`. Preço de lote com a Econômica desligada: 400 `PRECO_ECONOMICA_DESLIGADA`. Decisão padrão aceita.

**Venda.**
- A disponibilidade omite a ECONOMICA quando desligada.
- A conferência trata tipo ausente como conflito `TIPO`, com a mensagem "Esse tipo de inscrição não está disponível neste kit."
- No vínculo, preço ausente gera o mesmo conflito.
- `PUT /tipos` aceita os 4 tipos e a ECONOMICA só se ligada.
- Os lotes exigem o preço ECONOMICA se ligada e o proíbem se desligada; `LotesDoKit` ganha `economicaLigada`.

**Verificação (4.6.1).** "Lotes sem 5 preços" vira "lotes com preços incompletos (D-E2)". A soma das cotas aplica D-E6 e exclui os kits com `ECONOMICA_DESLIGADA_SEM_PRECO`.

**Meias e Solidária (decisão de Pedro: "Não, só a Econômica").**
- As derivações de MEIA_IDOSO, MEIA_PCD e SOLIDARIA (`COALESCE(NULLIF(valor_meia,0), valor)`) e a imutabilidade do preço no lote ativo continuam como estão.
- Em compensação, há um relatório só de leitura dos lotes não finalizados com preço de meia ≥ inteira ou meia = 0, para Pedro revisar antes do deploy.
- Não criar lotes pelo admin antigo durante a janela da Fase 1, porque a constraint recusa lote de kit com a Econômica ligada sem `valor_economica`.

**Publicação.**
- A Fase 1 tem 10 migrations pendentes; a lista e o procedimento estão no "Roteiro de publicação" (atualizado em 10/12).
- A pré-condição da contração passa a ser D-E2.
