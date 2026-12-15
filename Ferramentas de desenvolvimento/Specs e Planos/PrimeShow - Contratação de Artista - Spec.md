# PrimeShow - Contratação de Artista - Spec

Data: 2026-12-02 · Status: **Spec aprovada pelo Pedro em 02/12/2026** (com o ajuste da comissão no 50%/50%) · Depende de: autenticação, perfil, portfólio/página do artista e agenda do artista (`PrimeShow - Agenda do Artista - Spec`).
Escopo técnico: backend (Node `node:https`, roteador próprio, módulos `tipos → store → servico → rotas` com DI, SQL à mão em PostgreSQL) e frontend (Next/React, telas novas em **HTML puro, sem CSS**). Gateway: **Mercado Pago** (Payments API + Payouts).

Legenda de evidência da integração externa: **[F]** fato documentado (URL na seção 10), **[I]** inferência, **[NV]** não verificado (ver seção 19).

## 1. Contexto e objetivo

Hoje não existe contratação, pagamento, preço, cachê, duração nem repasse no sistema (`backend/src` não tem nenhuma dessas entidades). A página pública do artista (`/artistas/<slug>`) e a agenda pública (`components/agenda-publica.tsx`, só leitura) já existem.

Objetivo: permitir que um **contratante** contrate um **artista** pela página pública dele, escolhendo endereço do evento, data e hora de início na agenda do artista e pagando por **Pix ou cartão de crédito (à vista)**, no valor **total** ou em **50%/50%** (nesta Spec só a 1ª metade é cobrada). Com o pagamento aprovado a contratação fica **confirmada**, o horário fica ocupado na agenda do artista e a PrimeShow **repassa automaticamente ao artista** por **Pix (Mercado Pago Payouts)** o valor pago menos a **comissão de 15% sobre o cachê**. No 50%/50%, a comissão inteira sai da 1ª parcela, e a 2ª parcela (futura) será repassada integralmente.

## 2. Decisões do Pedro

| Data | Tema | Decisão |
|---|---|---|
| 01/12/2026 | Fluxo | Botão **"Contratar"** na página pública do artista → agenda → data e hora de início → pagamento → valor total ou 50%/50% → pagamento aprovado → contratação confirmada. |
| 02/12/2026 | Endereço primeiro | O primeiro passo depois de "Contratar" é o **endereço do evento**: o contratante digita o **CEP** e o endereço é preenchido automaticamente. Só depois aparece a agenda. |
| 02/12/2026 | Região atendida | O artista escolhe no perfil **um ou mais estados (UF) que NÃO atende**. Se a UF do evento estiver excluída: aviso **"No momento o show desse artista está indisponível na sua região."** e o fluxo não avança. Validado também no backend. |
| 02/12/2026 | Valor | **Cachê fixo por apresentação** + **duração do show** (horas inteiras, **1 a 12 h**), definidos pelo artista no perfil. **Cachê mínimo R$ 50,00.** A contratação ocupa os N blocos de 1 h correspondentes. |
| 02/12/2026 | Antecedência | **Antecedência mínima definida pelo artista** no perfil, em **horas inteiras, de 2 h a 2160 h (90 dias)**, obrigatória, com **48 h sugerido** na tela. Validada na agenda e revalidada no backend. |
| 02/12/2026 | Reserva | **Atômica e idempotente** no backend, **invisível** ao contratante (sem contador nem aviso), de **30 minutos** contados da escolha do horário. Se o contratante sair do fluxo, a reserva é perdida. Ao gerar o pagamento, o horário fica preso enquanto o pagamento puder ser concluído (seção 8). |
| 02/12/2026 | Meios de pagamento | **Pix e cartão de crédito**, sem boleto. **Cartão só à vista.** Cartão tokenizado no navegador (Card Payment Brick); o número do cartão nunca passa pelo nosso backend. |
| 02/12/2026 | API de cobrança | **Payments API** (`POST /v1/payments`), não Orders. |
| 02/12/2026 | 3DS | **Ativado** com `three_d_secure_mode: "optional"`. |
| 02/12/2026 | Cartão em análise | Pagamento em `in_process` (análise) segura o horário **até 72 h**; passado esse prazo, o pagamento é **cancelado** e o horário **liberado**. |
| 01/12/2026 | 50%/50% | Só a **1ª metade** é cobrada nesta Spec. A contratação fica confirmada e a 2ª metade fica **registrada como pendente, sem cobrança**. |
| 02/12/2026 | Comissão | **15% do cachê** fica com a PrimeShow; o artista recebe **85% do cachê**. A PrimeShow **absorve a taxa** do Mercado Pago. No **50%/50%**, a comissão **inteira** é retida da **1ª parcela**; a 2ª parcela (fora desta Spec) será repassada integralmente ao artista. |
| 02/12/2026 | Repasse | O dinheiro entra na conta Mercado Pago da PrimeShow e o backend transfere a parte do artista por **Payouts (Pix)**. Não é split. |
| 02/12/2026 | Momento do repasse | **Assim que o pagamento é aprovado, inclusive no cartão**, sem esperar a liberação do saldo. A PrimeShow mantém **saldo de reserva** na conta para cobrir repasses de cartão ainda não liberados. Se faltar saldo, o repasse fica pendente com reprocessamento automático e sinal operacional. |
| 02/12/2026 | Chargeback | Contestação/estorno de cartão **depois** do repasse é **perda da PrimeShow** (risco aceito). |
| 02/12/2026 | Chave Pix | Dashboard do artista/empresário com **seletor de tipo + campo da chave Pix**; só checagem de formato, **sem validação de titularidade**. Pode trocar com repasse em andamento, **exigindo a senha atual**; envios já feitos usam a chave fotografada. Aviso junto ao campo: **"Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta."** |
| 02/12/2026 | Pendência sem chave | Com valor a receber e sem chave cadastrada, o dashboard mostra no topo: **"Valor pendente para recebimento, por favor insira a chave Pix"**. Ao inserir a chave e clicar em **Confirmar**, o sistema executa as transferências pendentes. |
| 02/12/2026 | Dados do contratante | **CPF/CNPJ e telefone obrigatórios** no perfil do contratante antes de contratar (o fluxo leva ao perfil com `voltar`). |
| 02/12/2026 | Dados do evento | Endereço completo + **observações**. Após a confirmação, o artista vê esses dados e **nome, e-mail e telefone** do contratante. |
| 02/12/2026 | Payouts vs. split | Seguir com Payouts. Pré-requisitos antes da produção na seção 4. |

## 3. Escopo

**Dentro:**
- Condições de contratação do artista no perfil: cachê, duração, antecedência mínima e UFs não atendidas.
- Telefone obrigatório no perfil do contratante (e uso do CPF/CNPJ já existente).
- Consulta de CEP no backend (ViaCEP com reserva BrasilAPI).
- Fluxo `/contratar/<slug>`: endereço → região → agenda → reserva → forma e método → pagamento (Pix ou cartão com 3DS) → confirmação.
- Ocupação da agenda do artista pela contratação (separada dos bloqueios manuais), visível como "Bloqueado" ao público e "Contratado" ao artista.
- Cobrança pela Payments API, webhook `payment` com assinatura, cancelamento, estorno automático de pagamento aprovado sem horário (tardio ou duplicado).
- Repasse automático da parte do artista (parcela paga − comissão de 15% do cachê) por Payouts (Pix), com chave Pix cifrada, alerta de pendência e reprocessamento idempotente.
- Reconciliador periódico que conclui todo estado pendente.
- Página de detalhe `/contratacoes/<id>` e lista simples de contratações para contratante e artista.
- Correção do `voltar` no cadastro (`/registrar`) e suporte a `voltar` no `/perfil`.

**Fora (seção 21):** chat e "quero negociar com o artista"; cobrança da 2ª metade; cancelamento/reembolso pela interface; webhook de Payouts; painel web de administração; alertas por e-mail.

## 4. Pré-requisitos antes da produção

O Pedro pediu o Plan em 02/12/2026, antes destes itens. Eles **não bloqueiam o Plan nem a implementação**, que usa o ambiente de teste do Mercado Pago (credenciais de teste, `X-test-token: true`, sem assinatura Ed25519 exigida). Eles **bloqueiam a ida para produção** e precisam estar cumpridos (ou explicitamente dispensados pelo Pedro) antes dela. O item 5 é necessário já para os testes manuais de integração:

1. **Contador:** validação do modelo "PrimeShow recebe 100% e repassa 85% do cachê" (tratamento fiscal da receita e do repasse, custódia de valores de terceiros).
2. **Mercado Pago:** confirmação de que a conta da PrimeShow pode usar **Payouts** (habilitação, exigência de conta **PJ**, limites e taxas), envio da **chave pública Ed25519** à equipe de Integrações do MP, e **um payout real executado no ambiente de teste** (`X-test-token: true`) com consulta do status.
3. **Saldo de reserva** definido e depositado na conta MP (cobre repasses de cartão antes da liberação e estornos).
4. **Webhook** configurado no painel do MP (Suas integrações → Webhooks) com o evento **`payment`** apontando para `https://<domínio>/api/webhooks/mercadopago`, e o **segredo da assinatura** guardado como segredo do backend.
5. Credenciais de teste (access token e public key) e usuários de teste (comprador) criados no painel.

## 5. Arquitetura e módulos

Monólito modular existente, sem dependência nova no backend (HTTP com `fetch` nativo do Node 22, HMAC e Ed25519 com `node:crypto`).

| Módulo | Situação | Responsabilidade |
|---|---|---|
| `backend/src/agenda/` | alterado | Única autoridade sobre "horário livre". Nova tabela `agenda_ocupacoes` e funções transacionais `ocupar`, `renovar`, `tornarPermanente` e `liberar`, executadas sob o mesmo advisory lock por artista já usado na agenda (`agenda/store.ts:11,24-25`). A listagem passa a unir bloqueios manuais e ocupações ativas. `janela.ts` ganha `blocosDoShow(inicio, n)`; `datas.ts` ganha `instanteDoBloco(data, hora)`. |
| `backend/src/contratacao/` | novo | Condições do artista (cachê, duração, antecedência, UFs não atendidas), reserva, cobrança, webhook e reconciliação de cobranças. `dinheiro.ts` com a única regra de divisão de valores. `aplicarStatusDaCobranca()` é o **único ponto** de transição a partir do status do MP. |
| `backend/src/repasse/` | novo | Chave Pix do artista (tipo, formato, máscara, cifra), repasses e envios, processador de Payouts. |
| `backend/src/mercadopago/` | novo | Fronteira de I/O com o MP: `criarPagamento`, `consultarPagamento`, `cancelarPagamento`, `estornarPagamento`, `criarPayout`, `consultarTransacaoPayout`; `assinatura.ts` com a verificação HMAC do webhook e a assinatura Ed25519 do Payouts. Implementação real + falsa (mesmo contrato) para testes. Justificativa da interface: fronteira externa de dinheiro, substituída nos testes. |
| `backend/src/endereco/` | novo | Consulta de CEP no servidor (ViaCEP, reserva BrasilAPI), com cache em memória. |
| `backend/src/perfil/` | alterado | Campo `telefone` (obrigatório para o contratante contratar). |
| `backend/src/server.ts` | alterado | Liga os módulos novos como opcionais (padrão de `server.ts:47-70`), inicializa as tabelas na ordem das FKs e inicia o reconciliador. |
| `frontend/rotas-api.mjs`, `frontend/server.mjs` | alterados | Rotas novas, áreas restritas, rota do webhook com allowlist de query e repasse dos cabeçalhos de assinatura. |
| `frontend/app/contratar/[slug]/`, `frontend/app/contratacoes/` | novos | Fluxo de contratação e detalhe/lista. |
| `frontend/app/perfil/`, `frontend/app/painel/`, `frontend/app/registrar/`, `frontend/components/artist-profile.tsx` | alterados | Condições, recebimento, telefone, alerta de pendência, `voltar`, botão "Contratar". |

**Dependências entre módulos:** `contratacao` usa `agenda` (ocupação) e `mercadopago`; `repasse` usa `mercadopago`, a cifra do perfil e a conferência de senha do `auth` (injetadas); `contratacao` cria o repasse na mesma transação da confirmação chamando a função de store do `repasse` com o mesmo cliente de transação. `agenda` não conhece `contratacao` (a ocupação guarda só o `contratacao_id`).

**Reconciliador:** laço no processo da API a cada 30 s, sem execução sobreposta (flag de execução em andamento), selecionando trabalho com `FOR UPDATE SKIP LOCKED` (funciona com mais de uma instância). **Nenhuma chamada HTTP externa é feita com conexão do pool presa** (pool `max: 4`, `database.ts:13`): cada passo é "transação curta → chamada externa → transação curta".

## 6. Modelo de dados (schema `primeshow`)

Dinheiro em **centavos inteiros**; instantes em `timestamptz`; datas da agenda em `date` + `hora smallint`, como na agenda. Tabelas criadas no `initialize()` de cada store com `IF NOT EXISTS`, serializadas por advisory lock de schema próprio (padrão de `agenda/store.ts:16-17,31-38`).

### 6.1 Condições do artista (módulo `contratacao`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.contratacao_condicoes (
  artista_id uuid PRIMARY KEY REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  cache_centavos integer NOT NULL CHECK (cache_centavos >= 5000),
  duracao_horas smallint NOT NULL CHECK (duracao_horas BETWEEN 1 AND 12),
  antecedencia_horas smallint NOT NULL CHECK (antecedencia_horas BETWEEN 2 AND 2160),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS primeshow.contratacao_ufs_excluidas (
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  uf char(2) NOT NULL,
  PRIMARY KEY (artista_id, uf)
);
```

- Artista **contratável** = papel artista, ativo, portfólio exposto (mesma regra da agenda pública, `agenda/servico.ts:58`, `portfolio/store.ts:198-207`) **e** linha em `contratacao_condicoes`.
- As UFs são validadas contra a lista `UFS` (`prospeccao/geografia.ts:11`; mover para um módulo compartilhado se o Plan julgar necessário). Máximo de 26 UFs excluídas (excluir todas é recusado com 400).
- O valor mínimo R$ 50 garante que o menor repasse (50%/50% com cachê de R$ 50: R$ 25,00 − R$ 7,50 = R$ 17,50) fique acima do mínimo de R$ 1 do Payouts [F]. No 50%/50%, o repasse da 1ª parcela é sempre ≥ 35% do cachê.

### 6.2 Telefone (módulo `perfil`)

`ALTER TABLE primeshow.perfis ADD COLUMN IF NOT EXISTS telefone text CHECK (telefone IS NULL OR telefone ~ '^[1-9][0-9]9?[0-9]{8}$')` (DDD + número, só dígitos, 10 ou 11 dígitos). Em texto claro; visível ao dono e ao artista de uma contratação **confirmada**. Exposto por `PUT /perfil/telefone` e `DELETE /perfil/telefone` (mesmo padrão de `/perfil/documento`, `perfil/rotas.ts:145`).

### 6.3 Ocupações (módulo `agenda`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.agenda_ocupacoes (
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  data date NOT NULL,
  hora smallint NOT NULL CHECK (hora BETWEEN 0 AND 23 AND hora <> 5),
  contratacao_id uuid NOT NULL,
  expira_em timestamptz,              -- NULL = permanente (contratação confirmada)
  PRIMARY KEY (artista_id, data, hora)
);
CREATE INDEX IF NOT EXISTS agenda_ocupacoes_contratacao ON primeshow.agenda_ocupacoes (contratacao_id);
```

- A **PK é a invariante contra reserva dupla**: dois shows nunca ocupam o mesmo bloco, por qualquer caminho de código.
- Ocupação **ativa** = `expira_em IS NULL OR expira_em > now()`. O relógio usado é sempre o do banco (`now()`), nunca o do processo.
- `agenda_bloqueios` (bloqueios manuais do artista) **não muda**; `substituirDia`/`aplicarLote` não tocam em ocupações.

### 6.4 Contratações (módulo `contratacao`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.contratacoes (
  id uuid PRIMARY KEY,
  contratante_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  chave_idempotencia uuid NOT NULL,
  data date NOT NULL,
  hora_inicio smallint NOT NULL,
  inicio_em timestamptz NOT NULL,
  duracao_horas smallint NOT NULL CHECK (duracao_horas BETWEEN 1 AND 12),
  cache_centavos integer NOT NULL CHECK (cache_centavos >= 5000),
  forma text CHECK (forma IN ('total', 'metade')),          -- definida ao gerar a 1ª cobrança
  valor_parcela1_centavos integer,
  valor_restante_centavos integer,
  comissao_centavos integer,
  repasse_centavos integer,
  -- evento
  cep char(8) NOT NULL,
  logradouro text NOT NULL, numero text NOT NULL, complemento text,
  bairro text NOT NULL, cidade text NOT NULL, uf char(2) NOT NULL, codigo_ibge text,
  cep_confirmado boolean NOT NULL,
  observacoes text CHECK (observacoes IS NULL OR char_length(observacoes) <= 1000),
  -- estado
  estado text NOT NULL CHECK (estado IN ('reservada', 'aguardando_pagamento', 'confirmada', 'encerrada')),
  motivo_encerramento text CHECK (motivo_encerramento IN ('abandonada', 'expirada', 'substituida', 'pagamento_cancelado', 'reembolso_parcial')),
  reservada_ate timestamptz NOT NULL,
  criada_em timestamptz NOT NULL DEFAULT now(),
  confirmada_em timestamptz,
  UNIQUE (contratante_id, chave_idempotencia),
  CHECK ((estado = 'encerrada') = (motivo_encerramento IS NOT NULL)),
  CHECK (forma IS NULL OR (valor_parcela1_centavos + valor_restante_centavos = cache_centavos
         AND comissao_centavos + repasse_centavos = valor_parcela1_centavos)),
  CHECK (estado <> 'confirmada' OR (forma IS NOT NULL AND confirmada_em IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS contratacoes_contratante ON primeshow.contratacoes (contratante_id, criada_em DESC);
CREATE INDEX IF NOT EXISTS contratacoes_artista ON primeshow.contratacoes (artista_id, estado, inicio_em);
```

- Os valores são uma **fotografia**: mudar o cachê depois não altera contratações existentes.
- Limites de tamanho dos campos de endereço ficam no esquema Zod (seção 14).

### 6.5 Cobranças (módulo `contratacao`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.cobrancas (
  id uuid PRIMARY KEY,                      -- também X-Idempotency-Key e external_reference no MP
  contratacao_id uuid NOT NULL REFERENCES primeshow.contratacoes (id),
  parcela smallint NOT NULL DEFAULT 1 CHECK (parcela = 1),
  metodo text NOT NULL CHECK (metodo IN ('pix', 'cartao')),
  valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
  estado text NOT NULL CHECK (estado IN ('criando', 'pendente', 'aprovada', 'recusada', 'cancelada',
                                         'a_devolver', 'devolvida', 'contestada', 'reembolsada_parcialmente')),
  mp_payment_id bigint UNIQUE,
  mp_status text, mp_status_detail text,
  pix_qr_code text, pix_qr_code_base64 text, pix_expira_em timestamptz,
  prazo_em timestamptz,                     -- até quando o horário fica preso por esta cobrança
  limite_em timestamptz,                    -- teto absoluto (72 h no cartão em análise)
  tentativas_envio smallint NOT NULL DEFAULT 0,
  proxima_acao_em timestamptz,
  criada_em timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS cobrancas_uma_viva ON primeshow.cobrancas (contratacao_id)
  WHERE estado IN ('criando', 'pendente');
CREATE UNIQUE INDEX IF NOT EXISTS cobrancas_uma_aprovada ON primeshow.cobrancas (contratacao_id, parcela)
  WHERE estado IN ('aprovada', 'contestada');
```

- O token do cartão, o documento e o device id **não são gravados**.
- `mp_payment_id` é `bigint` porque o id da Payments API é numérico [I]; o Plan confirma no ambiente de teste.

### 6.6 Repasses (módulo `repasse`)

```sql
CREATE TABLE IF NOT EXISTS primeshow.repasse_recebedores (
  usuario_id uuid PRIMARY KEY REFERENCES primeshow.usuarios (id) ON DELETE CASCADE,
  chave_tipo text NOT NULL CHECK (chave_tipo IN ('CPF', 'CNPJ', 'EMAIL', 'PHONE', 'PIX_CODE')),
  chave_cifrada bytea NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS primeshow.repasses (
  id uuid PRIMARY KEY,
  cobranca_id uuid NOT NULL UNIQUE REFERENCES primeshow.cobrancas (id),
  artista_id uuid NOT NULL REFERENCES primeshow.usuarios (id),
  valor_centavos integer NOT NULL CHECK (valor_centavos >= 100),
  estado text NOT NULL CHECK (estado IN ('aguardando_chave', 'pronto', 'em_envio', 'concluido', 'bloqueado', 'retido')),
  motivo text,                               -- ex.: 'chave_invalida', 'saldo_insuficiente', código do MP
  tentativas integer NOT NULL DEFAULT 0,
  proxima_tentativa_em timestamptz NOT NULL DEFAULT now(),
  criado_em timestamptz NOT NULL DEFAULT now(),
  concluido_em timestamptz
);
CREATE INDEX IF NOT EXISTS repasses_fila ON primeshow.repasses (estado, proxima_tentativa_em);
CREATE INDEX IF NOT EXISTS repasses_artista ON primeshow.repasses (artista_id, estado);
CREATE TABLE IF NOT EXISTS primeshow.repasse_envios (
  repasse_id uuid NOT NULL REFERENCES primeshow.repasses (id),
  tentativa integer NOT NULL,
  referencia text NOT NULL UNIQUE,           -- '<repasseId>-<tentativa>': X-Idempotency-Key e external_reference
  chave_tipo text NOT NULL,
  chave_cifrada bytea NOT NULL,              -- fotografia da chave usada neste envio
  estado text NOT NULL CHECK (estado IN ('enviando', 'enviado', 'sucesso', 'rejeitado')),
  mp_payout_id text, mp_transacao_id text,
  mp_status text, mp_status_detail text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (repasse_id, tentativa)
);
CREATE UNIQUE INDEX IF NOT EXISTS repasse_um_envio_vivo ON primeshow.repasse_envios (repasse_id)
  WHERE estado IN ('enviando', 'enviado', 'sucesso');
```

- `chave_cifrada` usa a cifra existente (`perfil/cifra.ts:15`, AES-256-GCM, a mesma chave `DOCUMENTO_CHAVE`) com AAD **`chave_pix:<usuario_id>`** (separação de domínio: o valor não abre como documento nem em outra linha).
- O índice `repasse_um_envio_vivo` é a **invariante contra transferência dupla**: um repasse nunca tem dois envios que possam resultar em transferência.

## 7. Máquinas de estado

Toda transição é um `UPDATE ... WHERE estado IN (<origens válidas>)`; transição inválida não altera nada e é registrada em log de aviso (webhooks chegam repetidos e fora de ordem).

### 7.1 Contratação

| De | Para | Gatilho |
|---|---|---|
| — | `reservada` | `POST /contratacoes` com ocupação obtida (expira em 30 min). |
| `reservada` | `aguardando_pagamento` | Cobrança criada (`POST /contratacoes/:id/pagamento`). |
| `aguardando_pagamento` | `reservada` | Cobrança de cartão **recusada**: `reservada_ate = now() + 30 min` e ocupação renovada até lá, para o contratante tentar de novo. |
| `aguardando_pagamento` | `confirmada` | Cobrança aprovada e ocupação tornada permanente (seção 9.4). |
| `reservada` | `encerrada/abandonada` | `POST /contratacoes/:id/abandonar` (saída do fluxo). |
| `reservada` | `encerrada/substituida` | O mesmo contratante fez outra reserva. |
| `reservada` | `encerrada/expirada` | 24 h depois de `reservada_ate` (reconciliador). A ocupação já não vale desde `reservada_ate`: o horário fica livre para outros aos 30 min. A carência de 24 h só existe para que "Pagar" ainda consiga readquirir o horário, se estiver livre (critério 8). Na visão do contratante, a reserva vencida aparece como encerrada, nunca como "reservada" (ajuste do Plan, 02/12/2026). |
| `aguardando_pagamento` | `encerrada/pagamento_cancelado` | Cobrança terminou sem aprovação (Pix vencido/cancelado, 3DS expirado, teto de 72 h) e o reconciliador liberou o horário. |

`confirmada` e `encerrada` são finais nesta Spec. Contestação ou estorno de uma contratação confirmada só muda a cobrança (seção 7.2) e gera alerta operacional; o horário continua ocupado até ação manual.

### 7.2 Cobrança

| De | Para | Gatilho (status MP consultado) |
|---|---|---|
| — | `criando` | Gravada antes da chamada ao MP. |
| `criando` | `pendente` | MP devolveu `pending` ou `in_process`. |
| `criando`/`pendente` | `aprovada` | `approved` **e** ocupação tornada permanente. |
| `criando`/`pendente` | `a_devolver` | `approved`, mas o horário foi perdido ou já existe outra cobrança aprovada. |
| `criando`/`pendente` | `recusada` | `rejected`. |
| `criando`/`pendente` | `cancelada` | `cancelled` (vencimento do Pix, 3DS expirado, cancelamento pelo reconciliador). |
| `aprovada` | `devolvida` / `contestada` | `refunded` / `charged_back` (feitos manualmente fora do sistema). |
| `a_devolver` | `devolvida` | Estorno aceito pelo MP. |
| `criando`/`pendente`/`recusada`/`cancelada`/`a_devolver`/`aprovada` | `reembolsada_parcialmente` | `approved/partially_refunded`. Estado terminal para automação, com revisão manual. |

### 7.3 Repasse

| De | Para | Gatilho |
|---|---|---|
| — | `pronto` / `aguardando_chave` | Criado na mesma transação da confirmação; `pronto` se o artista tem chave Pix. |
| `aguardando_chave` | `pronto` | Artista confirmou a chave (`PUT /repasses/chave`). |
| `pronto` | `em_envio` | Processador criou um envio. |
| `em_envio` | `concluido` | Envio com `success`. |
| `em_envio` | `pronto` | Envio rejeitado por saldo insuficiente ou erro transitório (com backoff). |
| `em_envio` | `aguardando_chave` | Envio rejeitado por chave (`invalid_chave_pix`, `missing_pix_alias` ou equivalente), `motivo = 'chave_invalida'`. |
| `em_envio` | `bloqueado` | Rejeição por risco/banco/revisão manual (`high_risk`, `by_bank`, `review_manual`); resolvida pelo `admin-cli`. |
| `pronto`/`aguardando_chave` | `retido` | A cobrança de origem foi devolvida ou contestada antes do envio: **não envia**. |

### 7.4 Envio de repasse

`enviando` (gravado antes do POST) → `enviado` (202 recebido, ids gravados) → `sucesso` | `rejeitado`. Um envio `enviando` cujo resultado é desconhecido (timeout, 5xx, queda do processo) é **reenviado com a mesma referência e a mesma `X-Idempotency-Key`**; nunca se cria nova tentativa sem que a consulta (GET) confirme a rejeição da anterior.

## 8. Reserva, ocupação e concorrência

### 8.1 Blocos do show

- `blocosDoShow(inicio, n)` = `HORAS_DA_JANELA.slice(p, p + n)` com `p = posição de inicio`; válido só se o resultado tiver exatamente `n` blocos. O show fica inteiro dentro da mesma data da agenda (06h → 04h; a hora 05 não existe, `agenda/janela.ts:7`): um show de 3 h não pode começar às 03h.
- `instanteDoBloco(data, hora)`: horário de São Paulo do início do bloco; horas 00–04 pertencem ao dia civil seguinte (`agenda/datas.ts:6-8`). Fica em `agenda/datas.ts`, que já concentra o fuso.
- **Antecedência:** `instanteDoBloco(data, inicio) >= now() + antecedencia_horas` (relógio do servidor na listagem; relógio do banco na reserva). O horizonte é o mesmo da agenda (24 meses, `datas.ts:69-74`).
- **Horários de início oferecidos** (uma só função, usada pela listagem e revalidada na reserva): todo `inicio` da janela cujos `n` blocos estejam livres (sem bloqueio manual e sem ocupação ativa) e que respeite antecedência e horizonte.

### 8.2 Ocupar (agenda)

`ocupar(cliente, artistaId, data, horas, contratacaoId, expiraEm)` roda **dentro da transação do chamador**:
1. `pg_advisory_xact_lock(AGENDA_LOCK, hashtext(artistaId))` (o mesmo lock de `substituirDia`; serializa com as edições do artista).
2. `DELETE FROM agenda_ocupacoes WHERE artista_id = $1 AND data = $2 AND hora = ANY($3) AND expira_em IS NOT NULL AND expira_em <= now()` (a correção **não depende** do reconciliador).
3. Se algum bloco estiver em `agenda_bloqueios` ou ainda ocupado por **outra** contratação → `indisponivel`.
4. `INSERT ... ON CONFLICT (artista_id, data, hora) DO UPDATE SET expira_em = EXCLUDED.expira_em WHERE agenda_ocupacoes.contratacao_id = EXCLUDED.contratacao_id` (readquirir os próprios blocos é idempotente); se o número de linhas afetadas for menor que `n`, a transação é revertida e o resultado é `indisponivel`.

`renovar(cliente, contratacaoId, expiraEm)` e `tornarPermanente(cliente, artistaId, contratacaoId, data, horas)` usam o mesmo lock; `tornarPermanente` reocupa (passos 2–4) se os blocos tiverem sido liberados. `liberar(contratacaoId)` é um `DELETE ... WHERE contratacao_id = $1 AND expira_em IS NOT NULL`, sem adquirir outro lock de agenda por conta própria.

**Ordem fixa de locks.** Nas operações de contratação, lock do contratante → locks de agenda dos artistas envolvidos, em ordem das chaves inteiras efetivas → `contratacoes ... FOR UPDATE` → `cobrancas ... FOR UPDATE` → `repasses`. A edição da agenda usa apenas o lock do artista. A preparação do pagamento revalida o limite de duas contratações aguardando pagamento. Quando uma recusa permitir reabrir e houver outra reserva em curso, a reserva em curso é preservada e a contratação recusada é encerrada como `substituida`. A chamada ao provedor acontece fora da transação.

### 8.3 Por quanto tempo o horário fica preso

| Situação | `expira_em` da ocupação | Renovação |
|---|---|---|
| Reserva (antes de pagar) | `now() + 30 min` | Nenhuma. Ao clicar em "Pagar" depois do prazo, o sistema **readquire em silêncio** se os blocos seguirem livres; se não, `409 horario_indisponivel`. |
| Pix gerado | `pix_expira_em + 5 min`, usando o vencimento retornado pelo MP. O pedido usa 30 minutos mais 60 segundos de folga técnica para o mínimo contado a partir da emissão | Ao fim do prazo, o reconciliador **cancela o pagamento no MP** antes de liberar (seção 11). |
| Cartão `pending_challenge` (3DS) | `max(reservada_ate, now() + 15 min)` | Renovada (+15 min) enquanto o MP disser `pending`. |
| Cartão `in_process` (análise) | idem | Renovada (+15 min) enquanto o MP disser `in_process`, até o **teto de 72 h** (`limite_em = criada_em + 72 h`); no teto, cancelamento no MP e liberação. |
| Confirmada | `NULL` (permanente) | — |

Se o reconciliador parar, as ocupações vencem sozinhas (lado seguro: o horário volta a ficar livre) e uma aprovação posterior cai no caminho de devolução (seção 9.4).

### 8.4 Reserva do contratante

`POST /contratacoes` em uma transação:
1. Idempotência: se já existe `(contratante_id, chave_idempotencia)`, devolve a mesma contratação (201 → 200 com o mesmo corpo).
2. Revalida: papel contratante; perfil com CPF/CNPJ e telefone; artista contratável; UF do evento não excluída (seção 13); `inicio` em `horariosDeInicio` (blocos, antecedência, horizonte).
3. Limites antiabuso: no máximo **1 contratação `reservada`** (a anterior do mesmo contratante é encerrada como `substituida` e sua ocupação liberada) e no máximo **2 `aguardando_pagamento`** simultâneas por contratante (`429 limite_de_reservas`). Mais o `Limitador` em memória por usuário (`auth/limites.ts`) para reservas, pagamentos e consulta de CEP.
4. Insere a contratação `reservada` com `reservada_ate = now() + 30 min` e chama `ocupar(...)`; `indisponivel` → reverte e responde `409 horario_indisponivel`.

A repetição de chave do mesmo contratante devolve a contratação existente antes das consultas de perfil, artista, CEP ou agenda. Uma nova reserva consulta o CEP fora da transação e revalida dentro dela o perfil, a exposição do artista e as condições vigentes. O cachê e a duração gravados são os válidos nessa revalidação.

Uma nova cobrança, uma reabertura por recusa ou uma primeira confirmação exigem que o horário ainda não tenha começado. O backend confere o início no relógio do banco depois dos locks. Uma aprovação observada após o início segue o estorno de horário perdido. Se a contratação já estava confirmada, sua ocupação permanece.

### 8.5 Saída do fluxo

A página envia `navigator.sendBeacon('/api/contratacoes/<id>/abandonar')` no `pagehide` **somente** enquanto o estado local é "reservado" (antes de gerar pagamento). O backend só aceita no estado `reservada`. Se o beacon não chegar, a reserva vence em 30 min. Ao voltar pelo bfcache (`pageshow` com `persisted`), a página reconsulta a contratação.

## 9. Fluxo ponta a ponta e regras de dinheiro

### 9.1 Regras de dinheiro (`contratacao/dinheiro.ts`, único lugar)

- **Parcela 1:** forma `total` → `cache`; forma `metade` → `ceil(cache / 2)`. **Restante** = `cache − parcela1` (pendente, sem cobrança nesta Spec).
- **Comissão** = `floor(cache × 15 / 100)`, calculada sobre o **cachê inteiro** em qualquer forma e retida **toda da parcela 1** (decisão do Pedro, 02/12/2026). **Repasse da parcela 1** = `parcela1 − comissão` (o centavo do arredondamento fica com o artista). A **2ª parcela** (fora desta Spec) será repassada **integralmente**, sem nova comissão.
  - Exemplo `total`: cachê R$ 1.000,00 → parcela 1 = R$ 1.000,00; comissão = R$ 150,00; repasse = R$ 850,00.
  - Exemplo `metade`: cachê R$ 1.000,00 → parcela 1 = R$ 500,00; comissão = R$ 150,00; repasse = R$ 350,00; restante = R$ 500,00 (futuro repasse integral).
  - Exemplo `metade` com cachê ímpar: cachê R$ 50,01 → parcela 1 = R$ 25,01; comissão = R$ 7,50; repasse = R$ 17,51; restante = R$ 25,00.
  - Invariante: comissão < parcela 1 sempre (15% do cachê < 50% do cachê), logo o repasse é sempre positivo.
- O repasse é calculado sobre o **valor pago bruto**; a taxa do MP sai da parte da PrimeShow.
- O servidor **nunca** aceita valor do cliente: cachê, parcela, comissão e repasse são calculados no backend e fotografados na contratação no momento em que a 1ª cobrança é criada. Os `CHECK`s da seção 6.4 garantem as somas.
- Conversão para o MP (`transaction_amount`, `amount.value`): `centavos / 100` com 2 casas, numa função só.

### 9.2 Entrada no fluxo

1. Botão **"Contratar"** (`<a href="/contratar/<slug>">`) na página do artista, exibido só se o artista for contratável (o endpoint público do perfil passa a informar `contratavel`).
2. Sem sessão: o porteiro redireciona para `/entrar?voltar=/contratar/<slug>` (`server.mjs:290-295`). O link "Registrar" em `/entrar` passa a repassar o `voltar` e o `/registrar` passa a respeitá-lo (`app/entrar/page.tsx:32`, `app/registrar/page.tsx:27`), sempre via `destinoSeguro` (`lib/destino.ts:2`).
3. Papel diferente de contratante: 404 (porteiro).
4. Perfil sem CPF/CNPJ ou sem telefone: a página mostra o motivo e o link `/perfil?voltar=/contratar/<slug>`; o `/perfil` volta ao destino depois de salvar. O backend também recusa a reserva com `409 perfil_incompleto`.
5. **Endereço:** o contratante digita o CEP → `GET /api/enderecos/cep/<cep>` → o formulário é preenchido (logradouro, bairro, cidade, UF) e o contratante completa número, complemento e observações. Se o serviço de CEP estiver indisponível, o formulário libera o preenchimento manual (UF por `<select>`).
6. **Região:** se a UF estiver em `ufsNaoAtendidas` do artista, a página mostra **"No momento o show desse artista está indisponível na sua região."** e não avança. O backend repete a checagem na reserva.
7. **Agenda:** `GET /api/artistas/<slug>/contratacao/<mes>` devolve, por dia, os horários de início permitidos (seção 8.1). O contratante escolhe data e hora de início.
8. **Reserva:** `POST /api/contratacoes` (seção 8.4). A partir daqui o horário fica preso por 30 min, sem nenhum contador ou aviso na tela.

### 9.3 Pagamento

9. A página mostra o resumo (artista, data, horário de início e fim, endereço, cachê) e pede a **forma** (valor total ou 50% agora + 50% depois, com os valores calculados pelo backend sobre o cachê fotografado na reserva e lidos do detalhe da contratação; as condições carregadas no início do fluxo não definem valores de pagamento) e o **método** (Pix ou cartão de crédito à vista).
10. "Pagar" → `POST /api/contratacoes/<id>/pagamento`:
    - **Transação 1:** trava (advisory lock do artista → contratação `FOR UPDATE`); confere dono e estado (`reservada`; se já há cobrança viva, devolve a mesma, sem criar outra); se a reserva venceu, readquire os blocos (seção 8.3) ou responde `409 horario_indisponivel`; fotografa forma e valores; grava a cobrança `criando` com `prazo_em`; renova a ocupação; contratação → `aguardando_pagamento`. COMMIT.
    - **Chamada ao MP fora da transação** (`POST /v1/payments`, `X-Idempotency-Key = cobranca.id`, timeout 10 s), com o corpo da seção 10.1 e 12.
    - **Transação 2:** `aplicarStatusDaCobranca(pagamento devolvido)`.
    - Timeout ou erro 5xx: a cobrança fica `criando`; a resposta é `{estado: 'processando'}` e a página consulta a contratação a cada 5 s; o reconciliador reenvia com a mesma chave (seção 11).
11. **Pix:** a resposta traz o QR (`qr_code_base64`), o copia-e-cola (`qr_code`) e o vencimento. A página consulta `GET /api/contratacoes/<id>` a cada 5 s até um estado final.
12. **Cartão:** o Card Payment Brick tokeniza no navegador; o `onSubmit` envia `{token, paymentMethodId, issuerId, deviceId}`. O backend força `installments: 1`.
    - `approved` → confirmação imediata.
    - `pending/pending_challenge` → a resposta traz `desafio3ds: {url, creq}`; a página abre o desafio num `<iframe>` com um `<form method="post" target>` contendo `creq`. Ao fim (evento do iframe ou polling), a página **consulta o status no backend**; o resultado do iframe nunca é tomado como final [F].
    - `in_process` → a página informa que o pagamento está em análise e que o resultado aparecerá em "Minhas contratações"; o horário fica preso até 72 h.
    - `rejected` → a contratação volta a `reservada` (+30 min) e a página mostra a mensagem do `status_detail` (seção 12) e permite tentar outro cartão ou Pix.

### 9.4 Aprovação e confirmação

`aplicarStatusDaCobranca(pagamento)` (único ponto; chamado pela resposta síncrona, pelo webhook e pelo reconciliador), numa transação:
1. Advisory lock do artista → contratação `FOR UPDATE` → cobrança `FOR UPDATE`.
2. Se o status for `approved` e a cobrança estiver `criando`/`pendente`:
   - Se a contratação ainda não tem cobrança aprovada **e** `tornarPermanente` obteve os blocos: cobrança → `aprovada`; contratação → `confirmada` (`confirmada_em = now()`); cria o **repasse** (`valor = repasse_centavos`; `pronto` se o artista tem chave, senão `aguardando_chave`).
   - Senão (horário perdido para outro contratante, ou segunda cobrança aprovada para a mesma contratação): cobrança → `a_devolver` (estorno automático pelo reconciliador; seção 11). A contratação não é confirmada por esta cobrança.
3. Outros status: transição da seção 7.2; nas finais sem aprovação, contratação `aguardando_pagamento` → `reservada` (cartão recusado, mantendo a ocupação por mais 30 min) ou → `encerrada/pagamento_cancelado` com `liberar()` (Pix vencido/cancelado, 3DS expirado, teto de 72 h).
4. `refunded`/`charged_back` em cobrança `aprovada`: cobrança → `devolvida`/`contestada`; repasse `pronto`/`aguardando_chave` → `retido`; repasse já enviado → log de erro `REPASSE_APOS_ESTORNO` (perda aceita, seção 18).
5. Depois do COMMIT, se um repasse ficou `pronto`, o processador de repasses é acionado na hora (além do ciclo do reconciliador).

**Reembolso parcial (decisão do Pedro de 02/12/2026).** Registrar `approved/partially_refunded` em `reembolsada_parcialmente` para revisão manual. A cobrança parcial não confirma o show nem aciona novo débito, repasse ou estorno automático. Um evento de aprovação atrasado do mesmo pagamento não desfaz esse estado.

- Antes da confirmação, encerrar a contratação com motivo `reembolso_parcial` quando não houver outra cobrança em curso. A ocupação temporária conserva seu vencimento original e o horário fica disponível quando ela expirar. Se outra cobrança já estiver em curso, preservar seu processamento e sua ocupação. Se ela terminar sem aprovação, encerrar com motivo de reembolso parcial e manter o vencimento da ocupação. O histórico parcial impede criar nova cobrança na mesma contratação.
- Depois da confirmação, preservar contratação e ocupação permanente. Reter o repasse associado se o envio ainda não começou. Se já estiver em envio ou concluído, gerar alerta operacional.
- O reconciliador só solicita estorno automático após nova consulta indicar `approved/accredited` e enquanto a cobrança correspondente estiver em `a_devolver`.

[Consulta de status do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/response-handling/query-results)

Ao confirmar, a cobrança vencedora recebe a marca persistida `confirmou_contratacao`. A visão de uma contratação confirmada usa essa cobrança mesmo se depois houver devolução, contestação ou reembolso parcial. Outra cobrança iniciada anteriormente segue em reconciliação. A visão da contratação confirmada omite seus dados de pagamento, e uma segunda aprovação segue o estorno já previsto. Depois de confirmar ou encerrar, a API recusa outro POST de pagamento.

### 9.5 Repasse

Processador (no reconciliador e acionado após confirmação e após cadastro de chave):
1. **Transação curta:** seleciona repasses `pronto` com `proxima_tentativa_em <= now()` (`FOR UPDATE SKIP LOCKED`); cria o envio `tentativa = tentativas + 1`, `referencia = '<repasseId>-<tentativa>'`, com a **fotografia** da chave atual do artista; repasse → `em_envio`. COMMIT.
2. **Chamada:** `POST /v1/payouts` com `X-Idempotency-Key = referencia`, `external_reference = referencia`, `transactions[0] = {type: 'pix', pix: {type, chave}, amount: {currency: 'BRL', value}}`, corpo assinado com Ed25519 em produção (seção 10.6). Timeout 10 s.
3. **Transação curta:** 202 → envio `enviado` com `mp_payout_id` e id da transação. Resultado desconhecido → o envio fica `enviando` e o próximo ciclo **reenvia com a mesma referência** (mesmo corpo, mesma chave de idempotência).
4. **Consulta:** envios `enviado` são consultados (`GET /v1/payouts/{id}/transactions/{tid}`) a cada ciclo, com intervalo crescente:
   - `success`/`accredited` → envio `sucesso`, repasse `concluido`.
   - Saldo insuficiente → envio `rejeitado`, repasse `pronto` com backoff **5 min, 15 min, 1 h e depois a cada 6 h**, sem limite de tentativas; cada falha gera log de erro **`PAYOUT_SALDO_INSUFICIENTE`** (sinal para a PrimeShow repor o saldo de reserva) e aparece no `admin-cli`.
   - Erro de chave → envio `rejeitado`, repasse `aguardando_chave` com `motivo = 'chave_invalida'`.
   - Risco, banco ou revisão manual → envio `rejeitado`, repasse `bloqueado` (log de erro; ação pelo `admin-cli`).
   - Erro transitório/desconhecido → envio `rejeitado` somente se o MP confirmar o estado final; caso contrário continua consultando.
5. Uma nova tentativa (nova referência) **só existe depois de a consulta confirmar a rejeição da anterior** (invariante garantida também pelo índice `repasse_um_envio_vivo`).

Uma resposta HTTP de erro na criação ou no reenvio não confirma o resultado da tentativa. O envio continua pendente com a mesma referência. A criação de outra tentativa, inclusive pelo comando administrativo, exige que a consulta da transação identificada confirme a rejeição terminal. [Transferências e consulta do Mercado Pago Payouts](https://www.mercadopago.com.br/developers/es/docs/payouts/integration-configuration/money-transfers)

**Após estorno (decisão do Pedro de 03/12/2026).** Se não houver ID do Payout e o envio ainda estiver incerto, suspender os POSTs automáticos e manter o caso para revisão manual no CLI. Conferir o estado da cobrança imediatamente antes de autorizar o envio. Se o POST já estiver em trânsito, registrar um aceite 202 que chegar posteriormente. Uma vez identificado o Payout, continuar pela consulta do resultado.

### 9.6 Chave Pix e alerta de pendência

Uma rejeição terminal por chave inválida se aplica à chave usada naquela tentativa. Se o artista já confirmou outra desde então, a próxima tentativa usa o cadastro atual. Uma cobrança estornada mantém a retenção.

A chave telefônica aceita celular brasileiro com DDD e é normalizada para +55. O e-mail segue o formato do DICT em minúsculas, com até 77 caracteres. CPF e CNPJ reutilizam a validação do perfil, incluindo CNPJ alfanumérico. A aceitação do CNPJ alfanumérico pelo Payouts fica para o teste de integração. [API DICT do Banco Central](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/API-DICT.html#tag/Vinculo)

- **Formulário** (perfil do artista, seção "Recebimento"): `<select>` do tipo (CPF, CNPJ, E-mail, Celular, Chave aleatória), campo da chave, **senha atual** e botão **Confirmar**. Junto ao campo da chave, o aviso **"Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta."**, associado com `aria-describedby`.
- **Validação de formato por tipo** (`repasse/chave-pix.ts`): CPF e CNPJ com dígitos verificadores (reusa `validarDocumento`, `perfil/documento.ts`); e-mail (até 77 caracteres); telefone `+55` + DDD + número; chave aleatória no formato UUID. Sem validação de titularidade (decisão do Pedro).
- **Confirmar** → `PUT /api/repasses/chave` → confere a senha atual (`senhas.conferir`, `auth/senhas.ts:40`, com o limitador de tentativas) → numa transação grava/atualiza `repasse_recebedores` e passa os repasses `aguardando_chave` do artista para `pronto` (`proxima_tentativa_em = now()`) → após o COMMIT aciona o processador. Resposta: chave mascarada e quantidade/total de repasses disparados.
- Trocar a chave com envio em andamento é permitido: envios já criados usam a chave fotografada; a nova vale para os próximos envios.
- **Alerta no `/painel`** do artista, no topo: **"Valor pendente para recebimento, por favor insira a chave Pix"** quando houver repasse `aguardando_chave` e nenhuma chave cadastrada; quando houver chave mas o repasse voltou por chave inválida, o texto diz que a chave foi recusada e pede a correção. Ambos com link para a seção "Recebimento".

## 10. Integração com o Mercado Pago

Base `https://api.mercadopago.com`, `Authorization: Bearer <MP_ACCESS_TOKEN>`, `X-Idempotency-Key` em toda escrita [F]. Toda chamada tem timeout (10 s na criação, 5 s nas consultas) e nunca é feita com conexão do pool presa.

### 10.1 Criar pagamento — `POST /v1/payments`

Campos comuns: `transaction_amount`, `description` ("Contratação de show — <artista> — dd/mm/aaaa"), `external_reference = cobranca.id` (até 64 caracteres [F]), `statement_descriptor`, `binary_mode: false`, `payer` e `additional_info` (seção 12). Cabeçalho `X-meli-session-id` com o device id (seção 12).

- **Pix:** `payment_method_id: "pix"`, `date_of_expiration` calculado ao preparar o POST com 30 minutos mais 60 segundos de folga técnica. O Mercado Pago conta o mínimo a partir da emissão. Se a resposta trouxer vencimento válido, o servidor guarda e exibe esse timestamp e mantém a margem de cinco minutos da ocupação. Se o campo faltar ou estiver inválido, conserva o prazo provisório até a próxima consulta. A resposta `pending/pending_waiting_transfer` inclui `point_of_interaction.transaction_data.qr_code`, `qr_code_base64` e `ticket_url`. [Integração Pix do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/integration-configuration/integrate-pix)
- **Cartão:** `token`, `payment_method_id`, `issuer_id`, `installments: 1`, `three_d_secure_mode: "optional"` (exige captura automática e `binary_mode: false` [F]). Token de uso único, válido por 7 dias [F].

URLs: [Pix](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/integration-configuration/integrate-pix) · [Referência POST /v1/payments](https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-api-payments/create-payment/post.md) · [Cartão/Brick](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/cards).

### 10.2 3DS

Com desafio, o pagamento fica `pending/pending_challenge` e traz `three_ds_info.external_resource_url` e `creq`; o desafio é exibido num iframe via form POST; o comprador tem cerca de 5 min; sucesso → `approved`; falha → `rejected/cc_rejected_3ds_challenge`; sem conclusão → `cancelled/expired` após 24 h; o evento do iframe só indica que o desafio terminou, o status deve ser consultado [F]. 3DS só é testável no ambiente de teste [F]. URL: [3DS — Payments](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/how-tos/integrate-3ds).

### 10.3 Mapeamento de status ([status](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/response-handling/collection-results))

| MP (`status/status_detail`) | Cobrança |
|---|---|
| `approved/accredited` | aprovação (seção 9.4) |
| `approved/partially_refunded` | revisão manual do reembolso parcial (seção 9.4) |
| `pending/pending_waiting_transfer`, `pending/pending_challenge`, `in_process/*` | `pendente` |
| `rejected/*` | `recusada` |
| `cancelled/*` | `cancelada` |
| `refunded/*` | `devolvida` |
| `charged_back/*` | `contestada` |
| qualquer outro | sem transição; log de aviso com o status |

### 10.4 Webhook — tópico `payment`

- Configurado no painel (não por `notification_url` no pagamento, porque não está documentado se essas notificações são assinadas [NV]).
- Rota pública `POST /webhooks/mercadopago` (via porteiro, seção 14.2).
- **Assinatura:** separar `x-signature` em `ts` e `v1`; montar o manifesto `id:<data.id da query, em minúsculas>;request-id:<x-request-id>;ts:<ts>;`, omitindo o par ausente; calcular HMAC-SHA256 hex com `MP_WEBHOOK_SECRET`; comparar com `v1` em tempo constante (`crypto.timingSafeEqual`) [F]. Inválida → 401. Tolerância de `ts`: aceitar até 10 min de diferença [I] (não documentada).
- **Processamento:** o corpo é tratado só como pista: o `data.id` é usado para **reconsultar** `GET /v1/payments/{id}`; o pagamento só é aplicado se o `external_reference` corresponder a uma cobrança nossa. Desconhecido → 200 (encerra reenvios). Processado → 200 **após o COMMIT**. Falha interna → 500 (o MP reenvia a cada 15 min [F]; o reconciliador também cobre).
- Resposta dentro de 22 s [F]: consulta com timeout de 5 s + transação curta.
- Deduplicação: pelo efeito, não por tabela de eventos. As transições condicionais (seção 7) e os `UNIQUE` (`cobrancas_uma_aprovada`, `repasses.cobranca_id`) tornam o reprocessamento inofensivo.

URLs: [Webhooks (Payments)](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/additional-content/your-integrations/notifications/webhooks) · [Assinatura](https://www.mercadopago.com/developers/en/docs/your-integrations/notifications/webhooks).

### 10.5 Cancelar e estornar

- **Cancelar** pagamento pendente: `PUT /v1/payments/{id}` com `{"status": "cancelled"}`; vale para `pending`, `in_process` e `authorized`; fora disso devolve `400` código `2018` [F]. Usado pelo reconciliador no vencimento do Pix e no teto de 72 h. Em `2018`, o pagamento é reconsultado e aplicado (pode ter sido aprovado).
- **Estornar** (`a_devolver`): `POST /v1/payments/{id}/refunds` com corpo vazio (estorno total), `X-Idempotency-Key = 'estorno-' + cobranca.id`; prazo de 180 dias; **exige saldo** na conta [F]. Falha por saldo → nova tentativa com backoff e log de erro `ESTORNO_SEM_SALDO`.

URLs: [Cancelamento](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro/create-cancellation/put) · [Reembolsos](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro/get-refunds/get).

**Falhas técnicas da Payments API.** Na criação, respostas HTTP 400 associadas a falhas de comunicação (2004/2007) ou sem causa legível são resultados incertos. O reconciliador consulta a referência em vez de abrir nova cobrança. No cancelamento, 2018 pede reconsulta. No estorno, 2063 pede reconsulta e códigos documentados de prazo vencido seguem para revisão operacional. O código de saldo insuficiente da Payments API precisa de confirmação no ambiente de teste. Até lá, 4xx sem diagnóstico são registrados como falha de estorno. O gateway lê apenas códigos de causa de um corpo limitado e descarta as demais informações. [Criação de pagamento](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-api-payments/create-payment/post) · [Cancelamento](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-api-payments/create-cancellation/put) · [Estorno](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-api-payments/create-refund/post)

### 10.6 Payouts (Pix)

- `POST /v1/payouts` — cabeçalhos `X-Idempotency-Key` (obrigatório), em produção `X-signature` (assinatura **Ed25519** do corpo, em Base64, com a chave privada cuja pública foi entregue ao MP) e `X-enforce-signature: true`; em teste, `X-test-token: true` e `X-enforce-signature: false` [F].
- Corpo: `external_reference` (até 50 caracteres, letras/números/hífen/underscore, **sem duplicidade** [F]); `description` sem pontuação; `transactions[]` com `type: "pix"`, `pix.type` em `EMAIL | PHONE | CPF | CNPJ | PIX_CODE`, `pix.chave`, `amount.currency: "BRL"`, `amount.value` (mínimo 1) [F].
- Resposta **202** (assíncrono): o aceite não garante a transferência [F]. Consulta por `GET /v1/payouts/{id}` e `GET /v1/payouts/{id}/transactions/{tid}` [F].
- Exige **saldo disponível** na conta de origem [F]. **Não valida o titular da chave** [F].
- O corpo assinado é serializado **uma vez** e os mesmos bytes são enviados (a assinatura cobre os bytes exatos).
- Sem webhook de Payouts nesta Spec (não há assinatura documentada); o status vem por consulta.

URLs: [Money Out](https://www.mercadopago.com.br/developers/pt/docs/money-out) · [Transferências](https://www.mercadopago.com.br/developers/pt/docs/payouts/integration-configuration/money-transfers) · [Testes](https://www.mercadopago.com.br/developers/pt/docs/payouts/integration-test) · [Produção](https://www.mercadopago.com.br/developers/pt/docs/payouts/go-to-production) · [Status e erros](https://www.mercadopago.com.br/developers/pt/docs/payouts/resources/transaction-status-and-errors).

## 11. Falhas e reconciliação

Reconciliador a cada 30 s (um ciclo por vez; seleção com `SKIP LOCKED`; lotes pequenos; cada item = transação curta → chamada → transação curta):

| Tarefa | Seleção | Ação |
|---|---|---|
| Criação incerta | cobranças `criando` com mais de 1 min | **Não reenvia** o `POST /v1/payments` (o corpo não é guardado: token de cartão de uso único, documento decifrado; e corpo diferente sob a mesma chave tem comportamento não documentado). Consulta por `external_reference` em 1, 2 e 4 min. Achou → aplica o status encontrado. Após três consultas concluídas sem encontrar pagamento → cobrança `recusada` (recusa genérica ao contratante) e a contratação volta a `reservada` se o horário seguir livre, ou é encerrada. Se o MP aprovar depois, a confirmação ainda acontece (ou `a_devolver`, se o horário foi tomado). Ajuste do Plan, 02/12/2026. |
| Pendentes | cobranças `pendente` | `GET /v1/payments/{id}` → `aplicarStatus`. Ainda pendente: se `prazo_em` não passou, nada; se passou e ainda dentro de `limite_em`, renova a ocupação (+15 min) no cartão; Pix vencido ou teto de 72 h → **cancela no MP**, depois aplica o status final e libera. |
| Estornos | cobranças `a_devolver` | `POST /refunds`; backoff em falha. |
| Repasses | `pronto` vencidos; envios `enviando`/`enviado` | Seção 9.5. |
| Reservas vencidas | contratações `reservada` com `reservada_ate` passado | → `encerrada/expirada` (a ocupação já não vale; correção não depende deste passo). |

**O que o usuário vê:** "processando" enquanto a cobrança estiver `criando`; "aguardando pagamento" no Pix; "em análise" no cartão `in_process`; mensagem clara em recusa e em horário perdido ("Este horário acabou de ser reservado por outra pessoa. Escolha outro horário."). Pagamento aprovado sem horário: a página informa que o valor será devolvido automaticamente.

**Observabilidade:** logs estruturados com `contratacaoId`, `cobrancaId`, `mpPaymentId`, `repasseId`, `referencia` e `x-request-id`; eventos de erro com nome estável: `PAYOUT_SALDO_INSUFICIENTE`, `ESTORNO_SEM_SALDO`, `REPASSE_APOS_ESTORNO`, `REPASSE_BLOQUEADO`, `WEBHOOK_ASSINATURA_INVALIDA`, `COBRANCA_CRIACAO_INCERTA`. `admin-cli` ganha comandos de leitura/ação: listar repasses `pronto` atrasados, `bloqueado` e `aguardando_chave` com totais; reprocessar um repasse `bloqueado` (volta a `pronto`); listar cobranças `a_devolver`, `contestada` e `devolvida`.

**Partida da API:** nada é perdido; o primeiro ciclo do reconciliador retoma todos os estados pendentes.

## 12. Antifraude (boas práticas do Mercado Pago aplicadas)

| Prática | Aplicação | Fonte |
|---|---|---|
| Device ID | O MercadoPago.js/Brick coleta por padrão; na tela de Pix carrega `https://www.mercadopago.com/v2/security.js` com `view="checkout"`. O front envia `MP_DEVICE_SESSION_ID` como `deviceId`; o backend repassa no cabeçalho **`X-meli-session-id`**. | [F] [Aprovação](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/how-tos/improve-payment-approval) |
| `payer` completo | `email` (conta), `first_name`/`last_name` (do nome cadastrado: primeira palavra / restante), `identification {type: CPF|CNPJ, number}` (decifrado só no servidor). | [F] referência |
| `additional_info.payer` | `first_name`, `last_name`, `phone {area_code, number}` (do perfil), `registration_date` (`usuarios.criado_em`), `authentication_type: "Native web"`, `is_first_purchase_online` (`"1"` se for a primeira contratação confirmada do contratante, senão `"0"`), `last_purchase` (última confirmação, se houver). | [F] referência |
| `additional_info.items[0]` | `id` = id da contratação; `title` = "Show <artista> dd/mm/aaaa"; `description` = "Apresentação de N h — parcela 1 de 1 (ou 1 de 2)"; `category_id` (valor de entretenimento a confirmar [NV]); `quantity: 1`; `unit_price` = parcela; `event_date` = `inicio_em` em ISO 8601. | [F] campos; [NV] categoria |
| `additional_info.ip_address` | IP do contratante (o backend já resolve o IP real quando recebe o `PROXY_SECRET`); só no Pix (o campo vale para transferência bancária). | [F] |
| `shipments` | **Não enviado**: não há envio físico; usar o endereço do evento como entrega distorceria o dado. | [I] |
| `statement_descriptor` | `"PRIMESHOW"` (reconhecimento na fatura, menos contestação "não reconheço"). | [I]; limite de tamanho [NV] |
| `external_reference` | `cobranca.id`. | [F] |
| `binary_mode` | `false` (obrigatório com 3DS). | [F] |
| 3DS | `three_d_secure_mode: "optional"` (decisão do Pedro). | [F] |
| Qualidade dos dados | Valores, payer e itens montados só no servidor; CPF/CNPJ com dígitos verificadores; telefone validado. | prática |
| UX de recusa | `status_detail` → mensagem (ex.: `cc_rejected_bad_filled_security_code` → "Confira o código de segurança"; `cc_rejected_call_for_authorize` → "Autorize o pagamento com o banco emissor"; `cc_rejected_insufficient_amount` → "Saldo/limite insuficiente"; `cc_rejected_high_risk`/`cc_rejected_blacklist` → "Pagamento recusado. Tente Pix ou outro cartão"; `cc_rejected_duplicated_payment` → "Já existe um pagamento igual; use outro cartão ou Pix"; `cc_rejected_max_attempts` → "Limite de tentativas; use outro cartão ou Pix"; demais → mensagem genérica). Nunca repetir automaticamente um cartão recusado. | [F] [status](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-payments/response-handling/collection-results) |
| Medidor de qualidade | Rodar a medição de qualidade da integração no painel do MP antes de produção e tratar os apontamentos. | [F] |
| Dados de indústria | Conferir na página de dados de indústria se há campos específicos para entretenimento/eventos e aplicá-los. | [F] existe; conteúdo [NV] [Dados de indústria](https://www.mercadopago.com/developers/en/docs/checkout-api/additional-content/industry-data) |

## 13. CEP e região atendida

- **Rota** `GET /enderecos/cep/:cep` (sessão de contratante), CEP `^\d{8}$` (o front remove pontuação).
- **Provedores, no servidor, hosts fixos:** `https://viacep.com.br/ws/<cep>/json/` (principal; devolve `uf` e código `ibge`) e, se falhar ou demorar, `https://brasilapi.com.br/api/cep/v2/<cep>` (reserva). Timeout de 3 s cada. A URL não é montada com entrada livre (só 8 dígitos), então não há superfície de SSRF; ainda assim, só esses dois hosts são permitidos.
- **Sem dependência nova** (`cep-promise` dispensado: são duas chamadas `fetch`).
- **Validação da resposta:** UF na lista `UFS`; cidade não vazia; `ibge` com 7 dígitos quando presente. Resposta inválida conta como falha do provedor.
- **Cache em memória** por CEP canônico, por 30 minutos, compartilhado entre formulário e reserva. Consultas simultâneas ao mesmo CEP compartilham uma única busca. Falhas de disponibilidade ficam fora do cache.
- A BrasilAPI v2 usa HTTP 404 também para erros agregados. Quando a BrasilAPI devolver 404, a ausência só é considerada confirmada se o ViaCEP responder `erro:true`. Se ambos falharem, devolver 503 para permitir preenchimento manual. No sucesso da BrasilAPI, ler `ibge.city` quando fornecido e validar sete dígitos. [Implementação da BrasilAPI v2](https://raw.githubusercontent.com/BrasilAPI/BrasilAPI/main/pages/api/cep/v2/%5Bcep%5D.js) · [Contrato de CEP](https://raw.githubusercontent.com/BrasilAPI/BrasilAPI/main/pages/docs/doc/cep.json)
- **Respostas:** `200 {cep, logradouro, bairro, cidade, uf, codigoIbge}`; `404 cep_nao_encontrado`; `503 cep_indisponivel` (os dois provedores falharam) → o front libera o preenchimento manual.
- **Na reserva:** o backend consulta o CEP de novo (normalmente pelo cache). Se obtiver a UF, **a UF da consulta prevalece** sobre a enviada (diferença → `422 endereco_inconsistente`) e `cep_confirmado = true`. Se os provedores estiverem fora, aceita o endereço declarado com `cep_confirmado = false`. Em ambos os casos, UF em `contratacao_ufs_excluidas` → `422 regiao_nao_atendida`.

## 14. Contratos de API e porteiro

Validação com Zod na fronteira; erros com código estável (`{erro: '<mensagem>', codigo: '<codigo>'}`, seguindo o padrão das rotas existentes). Sessão e papel conferidos no backend em toda rota (`exigirSessao`, `auth/rotas.ts:13-19`), mesmo atrás do porteiro. Recurso de outro usuário → **404**.

### 14.1 Backend

| Método e rota | Papel | Entrada | Saída e erros |
|---|---|---|---|
| `GET /contratacao/condicoes` | artista | — | `{cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas: string[]}` ou `{configurado: false}` |
| `PUT /contratacao/condicoes` | artista | `{cacheCentavos: int ≥ 5000, duracaoHoras: int 1–12, antecedenciaHoras: int 2–2160, ufsNaoAtendidas: UF[] (0–26, sem repetição)}` | 200 com o salvo; 400 por campo |
| `PUT /perfil/telefone` | artista, contratante | `{telefone}` (com ou sem máscara) | 200 `{telefone}`. 400 `telefone_invalido` |
| `DELETE /perfil/telefone` | artista, contratante | — | 204 |
| `GET /artistas/:slug/contratacao` | contratante | — | `{artista: {nome, slug}, cacheCentavos, duracaoHoras, antecedenciaHoras, ufsNaoAtendidas, valores: {total, metade: {agora, depois}}}`; 404 se não contratável |
| `GET /artistas/:slug/contratacao/:mes` | contratante | `mes` AAAA-MM | `{mes, limites, dias: [{data, inicios: ['20:00', ...]}]}`; 400 mês inválido; 404 |
| `GET /enderecos/cep/:cep` | contratante | 8 dígitos | seção 13 |
| `POST /contratacoes` | contratante | `{slug, data, inicio: 'HH:00', chaveIdempotencia: uuid, evento: {cep, logradouro ≤120, numero ≤20, complemento? ≤80, bairro ≤80, cidade ≤80, uf, observacoes? ≤1000}}` | 201/200 `{id, estado}`; 409 `horario_indisponivel`, `perfil_incompleto`; 422 `regiao_nao_atendida`, `antecedencia`, `endereco_inconsistente`; 404 artista; 429 `limite_de_reservas` |
| `POST /contratacoes/:id/pagamento` | contratante dono | `{forma: 'total'|'metade', metodo: 'pix', deviceId?}` ou `{forma, metodo: 'cartao', token, paymentMethodId, issuerId?, deviceId?}` | 200 `{estado, pix?: {qrCode, qrCodeBase64, expiraEm}, desafio3ds?: {url, creq}, recusa?: {codigo, mensagem}, analise?: true}` ou `{estado: 'processando'}`; 409 `horario_indisponivel`, `estado_invalido`; 404; 429 `limite_de_reservas` |
| `GET /contratacoes/:id` | contratante dono ou artista da contratação | — | Contratante: tudo da própria contratação + estado do pagamento + `valoresPorForma: {total, metade: {agora, depois}} | null` (centavos, sobre o cachê fotografado; só em `reservada`). Artista: **só se `confirmada`**: data, horário, duração, endereço, observações, valores (cachê, parcela paga, restante, seu repasse e estado do repasse) e contratante `{nome, email, telefone}`. Demais → 404 |
| `GET /contratacoes` | contratante, artista | — | Lista das próprias (contratante: todas exceto `encerrada` antigas; artista: só `confirmada`), ordenada por `inicio_em`; o item do contratante traz os booleanos `analise`, `devolucao` e `reembolsoParcial` |
| `POST /contratacoes/:id/abandonar` | contratante dono | — | 204 (só em `reservada`; em outro estado, 204 sem efeito) |
| `GET /repasses/resumo` | artista | — | `{chave: {tipo, mascarada} | null, pendenteSemChaveCentavos, chaveRecusada: boolean, emProcessamentoCentavos, recebidoCentavos}` |
| `PUT /repasses/chave` | artista | `{tipo, chave, senhaAtual}` | 200 `{chave: {tipo, mascarada}, repassesDisparados, totalCentavos}`; 400 `chave_invalida`; 403 `senha_incorreta`; 429 |
| `POST /webhooks/mercadopago` | público (assinatura) | query `data.id`, `type`; cabeçalhos `x-signature`, `x-request-id` | 200; 401 assinatura inválida; 500 falha interna |

Agenda (alterada): `GET /agenda/:mes` (artista) passa a marcar os blocos ocupados por contratação **confirmada** como `contratado` (não editáveis na tela); ocupações temporárias aparecem como bloqueadas. A agenda pública (`/artistas/:slug/agenda/:mes`) mostra qualquer ocupação ativa como bloqueada, sem distinção. `PUT /agenda/dias/:data` continua aceitando apenas bloqueios manuais (ocupações não são alteradas por ele).

### 14.2 Porteiro do frontend

- Novas rotas em `rotas-api.mjs` (nega por padrão, `:id` só UUID, `:slug` só formato válido): todas as da tabela acima com prefixo `/api`.
- **Webhook:** `/api/webhooks/mercadopago` (POST) é a única rota pública sem sessão desta Spec. Exige allowlist de query específica — hoje só a prospecção recebe query (`rotas-api.mjs:93-105`): aceitar apenas `data.id` (`^[0-9]{1,20}$`) e `type` (`^[a-z_.]{1,32}$`), repassados intactos. O proxy hoje repassa só o cookie de sessão (`server.mjs:81-88`): esta rota repassa também `x-signature`, `x-request-id` e `content-type`. Limite de corpo: o `LIMITE_JSON` atual (8 KB) [I suficiente; confirmar no teste].
- `sendBeacon` de abandono: mesma origem; o cookie `__Host-` SameSite=Strict é enviado.
- **Áreas restritas** (`AREAS_RESTRITAS`): `/contratar` → contratante; `/contratacoes` → contratante e artista. Papel errado → 404.
- `voltar` no `/registrar` e no `/perfil`, sempre por `destinoSeguro`.

## 15. Telas (HTML puro, sem CSS; aviso "vermelho" é só marcação semântica)

### 15.1 `/contratar/[slug]` (contratante)

- **Um componente cliente** dono de um estado em união discriminada: `carregando | perfil_incompleto | endereco | regiao_indisponivel | agenda | reservado | processando | pix | cartao | desafio3ds | analise | confirmado | erro`. Os valores exibidos vêm do backend; nada é calculado no cliente além de formatação.
- **Endereço:** `<form>` com `<label>`s; CEP com `inputmode="numeric"` e `autocomplete="postal-code"`; ao completar 8 dígitos (ou no botão "Buscar"), consulta o backend com `AbortController` (uma consulta por vez); erros ligados ao campo com `aria-describedby`/`aria-invalid`; foco no primeiro erro.
- **Região indisponível:** `<p role="alert"><strong>No momento o show desse artista está indisponível na sua região.</strong></p>` e opção de alterar o endereço.
- **Agenda:** navegação por mês (`<button>`s) e, por dia, lista de horários de início como `<button>`s (ou `<fieldset>` de rádios); dias sem horário aparecem como indisponíveis.
- **Pagamento:** `<fieldset>` "Forma" (rádios com os valores) e `<fieldset>` "Método"; botão **Pagar** desabilitado enquanto envia (cliques repetidos não geram duas cobranças; o backend também é idempotente).
- **Pix:** `<img alt="QR code do Pix">` a partir do base64, `<input readonly>` com o copia-e-cola e `<button>` "Copiar"; status "Aguardando pagamento" em região `aria-live="polite"`; polling a cada 5 s com `AbortController`, interrompido no estado final e na desmontagem.
- **Cartão:** container do Card Payment Brick (SDK `https://sdk.mercadopago.com/js/v2` carregado **só nesta página**, com `MP_PUBLIC_KEY`, `amount` = parcela da forma escolhida em `valoresPorForma` do detalhe, no máximo 1 parcela); `unmount()` ao sair do passo ou desmontar.
- **3DS:** `<iframe title="Autenticação do cartão">` + `<form method="post" target="<iframe>">` com `creq`, enviado ao abrir; ao fim, consulta o status.
- **Confirmado:** resumo e link para `/contratacoes/<id>`.
- **Saída do fluxo:** `pagehide` → `sendBeacon` de abandono só no estado `reservado`; `pageshow` persistido → reconsulta.
- Sem contador ou aviso de tempo da reserva.

### 15.2 `/contratacoes` e `/contratacoes/<id>` (contratante e artista)

Lista simples e detalhe conforme o papel (seção 14.1). Para o contratante, estados legíveis ("Aguardando pagamento", "Pagamento em análise", "Confirmada", "Encerrada", "Valor será devolvido", "Pagamento em revisão"). Para o artista, contratante (nome, e-mail, telefone), endereço, observações e valores, incluindo a 2ª metade pendente quando houver.

### 15.3 `/perfil`

- **Contratante:** campo **Telefone** (`type="tel"`, `autocomplete="tel"`), além do CPF/CNPJ existente; respeita `voltar`.
- **Artista — "Condições de contratação":** cachê (R$, mínimo 50,00), duração (1–12 h, `<select>` ou `type="number"` com `min`/`max`), antecedência mínima (horas inteiras, 2–2160, valor sugerido **48** no primeiro preenchimento), e `<fieldset>` "Estados que você **não** atende" com 27 checkboxes de UF. Enquanto não salvar, o artista não é contratável (aviso no formulário).
- **Artista — "Recebimento":** seção 9.6, com o aviso **"Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta."** ligado ao campo da chave por `aria-describedby`; chave atual exibida só mascarada; resumo de valores pendentes, em processamento e recebidos.

### 15.4 `/painel` e agenda do artista

- `/painel` (artista): alerta no topo, `<section role="alert">` com `<strong>Valor pendente para recebimento, por favor insira a chave Pix</strong>` e link para "Recebimento" (ou o texto de chave recusada).
- `/agenda` (artista): blocos de contratação confirmada mostrados como "Contratado", sem controle de edição.
- `/artistas/<slug>`: botão/link **"Contratar"** quando `contratavel`.

### 15.5 Desempenho e acessibilidade

Sem animação nem estilo (custo de renderização desprezível). Verificar no build de produção com CPU 4×: INP do "Pagar" e do clique em horário; peso e tempo do SDK do MP (carregado só em `/contratar`). Todo o fluxo operável por teclado (Tab, Shift+Tab, Enter, Space); o iframe do 3DS e o Brick são de terceiros e entram no roteiro manual de teclado.

## 16. Segredos, dados pessoais e logs

**Segredos** (lidos por `readSecret`, variável ou `_FILE`, `config.ts:3`; nunca no código, nunca em log):

| Nome | Uso |
|---|---|
| `MP_ACCESS_TOKEN` | Payments e Payouts (teste ou produção, conforme o ambiente). |
| `MP_WEBHOOK_SECRET` | HMAC do webhook. |
| `MP_PAYOUTS_CHAVE_PRIVADA` | PEM Ed25519 para o `X-signature` do Payouts (obrigatória quando `MP_AMBIENTE=producao`). |
| `MP_AMBIENTE` | `teste` ou `producao`: define `X-test-token` e `X-enforce-signature`. |
| `MP_PUBLIC_KEY` | Não é segredo; usada pelo Brick no front. |
| `DOCUMENTO_CHAVE` | Já existente; passa a cifrar também a chave Pix (AAD separada). Continua imutável e no backup. |

O módulo de contratação é opcional (padrão de `server.ts:47-70`); ligado sem a configuração completa, a API **falha na partida** com mensagem que não revela valores.

**Dados pessoais:**
- CPF/CNPJ do contratante: continua cifrado; decifrado só para montar o `payer` do MP; nunca devolvido completo pela web.
- Chave Pix: cifrada (AES-256-GCM, AAD `chave_pix:<id>`); exibida só mascarada ao dono; fotografada cifrada em cada envio.
- Telefone e endereço do evento: em texto claro; visíveis ao contratante dono e ao artista **somente** de contratação confirmada.
- Dados repassados ao MP (nome, e-mail, documento, telefone, IP, device id) se limitam ao necessário para a cobrança e o antifraude.

**Logs:** nunca token de cartão, access token, segredos, chave Pix, documento, telefone, e-mail, endereço nem corpo bruto do webhook. Registram ids internos e do MP, estados e `status_detail`. O webhook só registra o `x-request-id` recebido após validar a assinatura.

## 17. Estratégia de testes (ligada aos riscos)

| Risco | Teste |
|---|---|
| Valores errados ou arredondamento | Unitário de `dividir`: total, metade com cachê ímpar, comissão = `floor(15% do cachê)` nas duas formas (inteira na parcela 1 do 50%/50%), mínimo R$ 50, soma = cachê e comissão + repasse = parcela. |
| Show atravessando 05h, blocos errados, antecedência | Unitário de `blocosDoShow`, `instanteDoBloco` (horas 00–04 no dia seguinte), `horariosDeInicio` com bloqueios, ocupações, antecedência 2 h e 2160 h e horizonte. |
| Reserva dupla | **PG real:** N contratantes reservando o mesmo horário em `Promise.all` → exatamente 1 sucesso; shows sobrepostos parcialmente; reserva concorrendo com `substituirDia` do artista; ocupação vencida reaproveitada sem reconciliador; readquisição ao pagar após 30 min. |
| Confirmação e repasse duplicados | **PG real:** resposta síncrona + 2 webhooks em paralelo para o mesmo pagamento → 1 contratação confirmada e 1 repasse; aprovação de 2ª cobrança → `a_devolver`; aprovação tardia com horário tomado → `a_devolver`. |
| Transferência duplicada | **PG real:** dois processadores em paralelo → 1 envio; "Confirmar chave" duas vezes em paralelo → 1 envio por repasse; timeout no POST → reenvio com a mesma referência; saldo insuficiente → nova referência só após a consulta confirmar a rejeição; índice `repasse_um_envio_vivo` recusa o segundo envio vivo. |
| Estados presos | Unitário/PG do reconciliador com gateway falso: `criando` reenviado; Pix vencido → cancelamento antes da liberação; cancelamento com `2018` → reconsulta; cartão `in_process` renovado até 72 h e cancelado no teto; `a_devolver` estornado; estorno sem saldo com backoff. |
| Webhook forjado ou fora de ordem | Unitário da assinatura (vetor conhecido, `data.id` maiúsculo convertido, par ausente omitido, `v1` adulterado, comparação em tempo constante); HTTP: sem assinatura → 401; pagamento desconhecido → 200 sem efeito; `rejected` depois de `approved` → ignorado. |
| Autorização por recurso | HTTP: contratante B não lê, paga nem abandona a contratação de A (404); artista não vê contratação não confirmada nem de outro artista; artista não contrata (403/404); contratante não acessa condições nem chave Pix. |
| Regras contornadas no front | HTTP: reserva com UF excluída → 422; com antecedência menor → 422; horário fora da lista → 409; perfil sem telefone ou documento → 409; valor enviado pelo cliente é ignorado. |
| CEP | Unitário com `fetch` falso: ViaCEP falha → BrasilAPI; ambos falham → 503; resposta com UF inválida → falha; cache; reserva com UF divergente → 422; provedores fora → `cep_confirmado = false`. |
| Chave Pix | Unitário por tipo (CPF/CNPJ com dígito, e-mail, telefone +55, UUID); máscara; cifra com AAD (valor copiado para outro usuário ou para o documento não abre); HTTP: senha errada → 403 e limitador. |
| Porteiro | Teste do `rotas-api.mjs`: webhook aceita só `data.id`/`type` válidos e repassa os cabeçalhos; novas áreas restritas; `voltar` seguro no `/registrar` e no `/perfil`. |
| Interface | **Playwright** contra MP falso: fluxo Pix completo; cartão recusado e depois aprovado; 3DS simulado; região indisponível; perfil incompleto com `voltar`; duplo clique em "Pagar" gera uma cobrança; navegação por teclado; alerta do painel e cadastro da chave com o aviso associado (`aria-describedby`). |
| Integração real | **Roteiro manual no ambiente de teste do MP:** Pix (pagar e deixar vencer), cartões de teste aprovado/recusado, 3DS, `in_process`, estorno, webhook assinado chegando pelo porteiro, payout com `X-test-token` e consulta de status. Registrar as evidências no Plan. |

Testes de PG real seguem o padrão existente (`test/agenda-pg.test.ts`, ligados por variável de ambiente); stores falsos com o mesmo contrato (`test/fakes-agenda.ts`). Nenhum teste automatizado chama o Mercado Pago real.

## 18. Riscos residuais aceitos

1. **Chave Pix errada** (digitada pelo artista): o dinheiro vai para terceiro, sem volta. Contido por tipo explícito, formato, confirmação mostrando a chave, senha atual e aviso de responsabilidade. Aceito pelo Pedro.
2. **Conta do artista invadida** e chave trocada: mitigado pela senha atual na troca e pelo log de auditoria (sem e-mail de aviso nesta versão).
3. **Contestação ou estorno de cartão depois do repasse:** perda da PrimeShow. Mitigado por 3DS, dados completos de antifraude e `statement_descriptor`.
4. **Saldo de reserva esgotado:** repasses atrasam (sem duplicar) até a PrimeShow repor o saldo; estornos automáticos também dependem de saldo.
5. **Cartão em análise:** o horário do artista pode ficar preso até 72 h.
6. **Endereço declarado** (preenchimento manual com CEP fora do ar) pode ser falso ou inconsistente.
7. **Fiscal e regulatório** (receita bruta e custódia): dependem do pré-requisito 1 da seção 4.
8. **Payouts não liberado** ou com restrição de conta: dependem do pré-requisito 2 da seção 4.
9. **Reconciliador no processo da API:** se a API cair, pendências esperam a volta dela (ocupações vencem sozinhas, que é o lado seguro).

## 19. Itens a confirmar na implementação [NV]

1. Valor de `category_id` adequado a show/entretenimento e campos de indústria para eventos.
2. Limite de caracteres do `statement_descriptor`.
3. Formato exato de `date_of_expiration` aceito (a referência mostra formatos diferentes na requisição e na resposta).
4. Comportamento de `X-Idempotency-Key` repetida na Payments API após falha incerta com token de cartão já consumido; busca por `external_reference` (`GET /v1/payments/search`).
5. Se `X-Idempotency-Key` é aceita no `POST /refunds`.
6. Tipo do id do pagamento (numérico) e do payout/transação.
7. Formato de `pix.chave` para `PHONE` no Payouts (com ou sem `+55`) e unidade de `amount.value` (reais com decimais).
8. Códigos exatos de rejeição do Payouts para saldo insuficiente e chave inválida (`transaction-status-and-errors`).
9. Limites, taxas e exigência de PJ no Payouts (pré-requisito 2).
10. Tamanho máximo do corpo do webhook (`LIMITE_JSON` de 8 KB).
11. Tolerância de tempo de `ts` na assinatura (proposta: 10 min).
12. Configuração do Brick para limitar a 1 parcela (nome da opção).

## 20. Critérios de aceite

1. Artista sem condições salvas não exibe "Contratar"; com cachê ≥ R$ 50, duração 1–12 h, antecedência 2–2160 h salvas e portfólio exposto, exibe.
2. Visitante sem sessão que clica em "Contratar", cria conta e entra volta para `/contratar/<slug>`; artista que acessa `/contratar/<slug>` recebe 404.
3. Contratante sem CPF/CNPJ ou telefone é levado ao `/perfil` e volta ao fluxo depois de salvar; o backend recusa a reserva sem esses dados.
4. Digitar um CEP válido preenche logradouro, bairro, cidade e UF; com os provedores fora, o preenchimento manual fica disponível.
5. UF excluída pelo artista mostra exatamente "No momento o show desse artista está indisponível na sua região." e não exibe a agenda; uma reserva forçada pela API com essa UF recebe 422.
6. A agenda do fluxo só oferece inícios com N blocos livres, dentro da janela da mesma data, respeitando a antecedência do artista; reserva forçada fora disso é recusada.
7. Dois contratantes disputando o mesmo horário: só um obtém a reserva (teste de PG real).
8. A reserva não mostra contador nem aviso; após 30 min sem pagar, o horário volta a ficar disponível para outros; clicar em "Pagar" depois disso readquire o horário se ainda estiver livre.
9. Pix: o QR e o copia-e-cola aparecem; pago, a contratação fica confirmada em até 1 ciclo de webhook/consulta; não pago, o pagamento é cancelado no MP e o horário liberado após o vencimento + 5 min.
10. Cartão à vista aprovado confirma na hora; recusado mostra a mensagem do motivo e permite nova tentativa no mesmo horário; desafio 3DS aparece no iframe; `in_process` segura o horário até 72 h e depois cancela e libera.
11. Duplo clique em "Pagar" e webhooks repetidos não criam duas cobranças, duas confirmações nem dois repasses.
12. 50%/50%: cobra `ceil(cachê/2)`, registra o restante como pendente e não cobra a 2ª metade.
13. Para cada pagamento aprovado, a comissão é exatamente `floor(15% × cachê)` (no 50%/50%, inteira na 1ª parcela) e o repasse é `parcela − comissão`; a soma comissão + repasse = valor pago.
14. Com chave Pix cadastrada, o repasse é enviado logo após a aprovação (inclusive cartão); sem chave, o painel mostra "Valor pendente para recebimento, por favor insira a chave Pix" e, ao confirmar a chave com a senha atual, os repasses pendentes são enviados.
15. O formulário da chave Pix exibe "Não somos responsáveis por transferências erradas por chave incorreta, verifique se está correta." associado ao campo por `aria-describedby`.
16. Saldo insuficiente no Payouts: o repasse é reprocessado automaticamente sem transferência duplicada e gera o log `PAYOUT_SALDO_INSUFICIENTE`; aparece no `admin-cli`.
17. Pagamento aprovado sem horário disponível (tardio ou duplicado) é estornado automaticamente e não gera repasse.
18. O artista vê, só em contratação confirmada, endereço, observações, nome, e-mail e telefone do contratante; a agenda dele mostra "Contratado" nesses blocos; o público vê "Bloqueado".
19. Webhook sem assinatura válida recebe 401 e não altera nada.
20. Nenhum log contém token, chave Pix, documento, telefone, e-mail ou endereço (verificado nos testes de log das rotas novas).
21. Typecheck, lint e testes (unitários, PG real, HTTP e Playwright) passam; o roteiro manual no ambiente de teste do MP foi executado com evidências.

## 21. Fora do escopo

- Chat entre contratante e artista e a opção "quero negociar com o artista".
- Cobrança da 2ª metade do 50%/50% e o que acontece se ela não for paga.
- Cancelamento e reembolso pela interface (pós-confirmação é manual pelo painel do MP; o sistema só registra `refunded`/`charged_back` e retém repasse não enviado).
- Parcelamento no cartão, boleto e outros meios.
- Webhook de Payouts (status por consulta).
- Painel web de administração e alertas por e-mail (sinal operacional = log + `admin-cli`).
- Validação de titularidade da chave Pix.
- Nota fiscal e relatórios financeiros.

## 22. Próximos passos (registrados, não implementados)

- Cobrança da 2ª metade e política para inadimplência.
- Política de cancelamento/reembolso com efeito na agenda e no repasse.
- Alertas operacionais por e-mail ou outro canal para saldo de reserva e repasses bloqueados.
- Chat liberado após o pagamento aprovado e o caminho de negociação.
