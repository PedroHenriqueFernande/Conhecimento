# GestãoNF - Planos e Cobrança - Spec

- **Projeto:** [[GestãoNF]]
- **Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF` (main)
- **Situação:** Spec aprovada em 10/12/2026
- **Criticidade:** alta (dinheiro, autorização, concorrência e migração de dados de produção)

## 1. Objetivo

Cobrar o uso do GestãoNF com um plano mensal único de R$ 249 por empresa, pago só por Pix pelo Asaas. O débito automático usa o Pix Automático (Jornada 3), com Pix manual como reserva.

O acesso de cada empresa passa a depender do pagamento do seu plano: operacional, só leitura ou travado. Essa regra é aplicada pelo servidor em todas as entradas: HTTP, Nero e workers.

## 2. Escopo

**Dentro:**
- plano, vaga de empresa, checkout, renovação automática e manual, régua de atraso, perdão, bloqueio, cancelamento (pelo cliente e automático), status Liberado;
- integração Asaas (clientes, Pix Automático, cobranças, estorno de duplicidade, webhooks);
- jobs, reconciliação, alerta de fila pausada;
- enforcement de acesso operacional e só leitura;
- telas `/planos` e `/pagamento`, avisos (banner e modais) e empresa esmaecida;
- migração das empresas existentes para Liberado;
- remoção da criação automática de contratação (commit 4395813).

**Fora:**
- cartão de crédito, Mercado Pago, SDK de terceiros, mudanças de CSP e PCI (cartão fica como evolução futura);
- boleto: nunca criado; cobranças sempre `billingType: PIX`;
- painel administrativo (Liberado, estornos e exceções de CNPJ são feitos pelo Pedro no banco ou no painel do Asaas);
- NF da mensalidade;
- e-mails ou WhatsApp de cobrança (avisos só dentro do app; o Asaas fica com `notificationDisabled: true`);
- RLS das tabelas novas (entra no plano de RLS em andamento);
- descontos, cupons, preço por empresa e upgrade de plano.

## 3. Glossário

| Termo | Significado |
|---|---|
| Contratação (account) | Titular e seus usuários, convites e permissões. Não muda. |
| Titular | `accounts.owner_user_id`. Só ele vê e paga planos. |
| Plano | Uma vaga de empresa paga mensalmente (`company_plans`). |
| Vaga | Plano pago ainda sem empresa vinculada. |
| D | Data de vencimento da mensalidade em questão (data local de São Paulo). |
| Dia âncora | Dia do mês da aprovação do 1º pagamento (1 a 31). |
| Mensalidade aberta | A mensalidade de vencimento `current_due_date` ainda não paga nem perdoada. |
| Jornada 3 | QR que paga a cobrança imediata e pede a autorização do Pix Automático na mesma operação. |
| Instrução | Cobrança vinculada a uma autorização ativa, que o banco do pagador debita em D. |
| Débito automático | Plano com autorização Pix Automático `ACTIVE` (`debit_mode = AUTOMATIC`). |
| Pix manual | Plano sem autorização ativa (`debit_mode = MANUAL`). Cada pagamento é um QR Jornada 3. |
| Operacional | A empresa pode tudo o que as permissões do usuário permitem. |
| Só leitura | Consulta sem alterar, emitir, baixar ou exportar. |
| Travado | O usuário não tem nenhuma empresa operacional. O servidor só atende login, perfil e billing. |
| Perdão | No vencimento seguinte, a mensalidade atrasada é apagada no Asaas e deixa de existir. |
| SP | Fuso `America/Sao_Paulo`. Todo "dia" e toda "meia-noite" desta Spec é em SP. |

## 4. Regras de negócio

**Plano e vaga**
- **RN-01.** Plano único: R$ 249 por mês, tudo incluso. O valor é constante do servidor em centavos (`PLAN_PRICE_CENTS = 24900`) e nunca vem do cliente. A tela mostra "R$ 249", sem centavos.
- **RN-02.** Sem uso grátis. Usuário sem empresa operacional nem só leitura acessa só `/planos`, `/pagamento`, perfil e logout.
- **RN-03.** Um plano corresponde a uma vaga de empresa, dentro da contratação padrão do titular (a contratação `ACTIVE` mais antiga dele; se não existir, é criada no checkout). Usuários, convites e permissões continuam por contratação.
- **RN-04.** O plano nasce no checkout com CNPJ (validado com `isValidCnpj`) e nome da empresa, no estado `PENDING`. Na aprovação do 1º pagamento, a empresa é criada automaticamente com esse CNPJ e esse nome (nome fantasia), com o titular como OWNER. O usuário completa o resto em `/empresa`.
- **RN-05.** Cadastrar empresa (`POST /companies`) exige consumir uma vaga de forma atômica. Sem vaga, a resposta é 403 `PLAN_REQUIRED` com o texto: "Você só tem autorização para cadastrar uma empresa. Caso queira cadastrar mais uma, contrate outro plano." Com a cobrança desligada (Spec 16), o cadastro não exige vaga, mas exige CNPJ (400 `TAX_ID_REQUIRED`, "Informe o CNPJ da empresa."): a empresa nasce com um plano `EXEMPT` de pré-cobrança, que passa a ser cobrado na ativação.
- **RN-06.** O CNPJ é único em todo o sistema entre planos `PENDING`, `ACTIVE` e `EXEMPT`, salvo exceção marcada pelo suporte (`tax_id_exception`). Conflito gera 409 `TAX_ID_IN_USE`: "Este CNPJ já está vinculado a um plano. Fale com o suporte."
- **RN-06a.** (Decisão do Pedro em 10/12/2026.) Pelo sistema, contratar exige CNPJ válido, tanto para empresa nova quanto na reativação (RN-19). Plano com CPF é exceção combinada pelo Pedro por fora (quem ainda está abrindo o CNPJ ou quer só a gestão) e criada por SQL; por isso o banco aceita CNPJ ou CPF no plano. A reativação de empresa cujo documento não é CNPJ é recusada com 409 `TAX_ID_SUPPORT_ONLY`, e "Contratar novo plano" não aparece para ela. Empresas PF existentes migram com o CPF no plano. A mensalidade de um plano com CPF (Pix manual, "Pagar agora" e débito automático) segue o fluxo normal.
- **RN-07.** Consequência da RN-06: o CNPJ de uma empresa com plano não pode ser alterado pela tela da empresa nem pelo Nero ("O CNPJ está vinculado ao plano desta empresa. Para alterá-lo, fale com o suporte."). A exceção é a empresa legada sem CNPJ, que pode preenchê-lo uma vez se ele estiver livre; o plano recebe o mesmo valor na mesma transação.
- **RN-08.** Plano `PENDING` nunca pago é descartado (`EXPIRED`) após 7 dias e libera o CNPJ. Cada contratação pode ter no máximo 3 planos `PENDING` ao mesmo tempo (proteção contra reserva abusiva de CNPJ).

**Vencimento e régua** (D é o vencimento da mensalidade aberta)
- **RN-09.** O vencimento é sempre no dia âncora, que é o dia da aprovação do 1º pagamento (data do pagamento informada pelo Asaas, convertida para SP). Em meses sem esse dia (29 a 31), o vencimento é o último dia do mês. A âncora nunca muda, nem depois de atrasos.
- **RN-10.** Situação por data:

| Quando | Situação | Acesso | Aviso |
|---|---|---|---|
| até o fim de D | Pago | operacional | banner a partir de D-3 (RN-24); modal em D só no Pix manual |
| D+1 a D+4 | Atrasado | operacional | banner |
| D+5 | Atrasado | operacional | modal em toda sessão ("será bloqueada amanhã") |
| a partir de D+6, 00:00 | Bloqueado | só leitura | faixa na empresa + modal |

- **RN-11.** Pagar antes do vencimento seguinte quita a mensalidade atrasada, e o vencimento seguinte é mantido.
- **RN-12.** Perdão: se chegar o vencimento seguinte (D2, 00:00) sem pagamento, a mensalidade atrasada é perdoada (apagada no Asaas) e só existe a nova. Um pagamento então quita a mensalidade atual. Vale a data do pagamento informada pelo Asaas: pagamento feito antes de D2 e processado depois quita a mensalidade atrasada. O cliente nunca paga um mês em que ficou bloqueado depois do perdão, e nunca há mais de uma mensalidade aberta para pagar.
- **RN-13.** Se D2+6 (00:00) chegar sem pagamento da 2ª mensalidade seguida, o plano é Cancelado (RN-17). Vale a data do pagamento: pagamento feito antes de D2+6 e processado depois não cancela o plano, ou o restaura (Spec 6, regra 6 da quitação).
- **RN-14.** Pagamento é sempre da mensalidade aberta. Não há pagamento antecipado de meses futuros. No Pix manual, "Pagar agora" aparece a partir de D-3 e em qualquer atraso. No débito automático, aparece só depois de uma recusa do débito, a partir de D+1, porque o Asaas bloqueia outro meio de pagamento das 22h de D-1 até o dia D. Período em reserva (sem instrução agendada, Spec 6) segue o Pix manual, porque esse bloqueio não existe.
- **RN-15.** Débito automático: a instrução é criada 7 dias corridos antes de D. Se o débito falhar em D, o sistema pede reintentos para D+1, D+3 e D+5 (cada pedido até 23:59 do dia anterior), parando no primeiro sucesso.
- **RN-16.** Sem débito automático (autorização recusada, não confirmada, expirada, cancelada pelo pagador ou indisponível), o plano passa a Pix manual. Todo QR novo é Jornada 3: paga a mensalidade e oferece autorizar o débito. "Ativar débito automático" significa pagar o QR normalmente e aceitar a autorização no app do banco.

**Cancelamento e reativação**
- **RN-17.** Cancelamento pelo titular:
  - a autorização é cancelada no Asaas na hora;
  - com a mensalidade aberta paga (Pago), o acesso segue até o fim do dia D, e a tela mostra "Cancelado · acesso até DD/MM" (DD/MM = D);
  - com a mensalidade em atraso ou bloqueada, o cancelamento vale na hora.
- **RN-18.** Desfazer cancelamento: só enquanto o acesso não terminou. O plano volta como Pix manual até o próximo vencimento, e o QR Jornada 3 desse vencimento reativa o automático.
- **RN-19.** Empresa cancelada segue a regra da bloqueada (só leitura), com dados preservados indefinidamente. Ela é reativada contratando um plano novo para a mesma empresa (checkout com `companyId`, sem recadastro). O novo vencimento é a data de aprovação desse pagamento.

**Liberado**
- **RN-20.** Liberado (`EXEMPT`) é definido pelo Pedro no banco, com a função SQL da seção 16. O plano usa tudo sem cobrança e sem avisos, nunca bloqueia e ocupa a vaga. Ao entrar em Liberado, uma autorização ativa é cancelada no Asaas pelo job.
- **RN-21.** Tirar de Liberado (função SQL) aplica a régua normal com D = dia da mudança, Pix manual e âncora = dia da mudança. A partir de D+1, o usuário vê o banner e depois o modal pedindo o 1º pagamento.
- **RN-22.** Migração: todas as empresas existentes em produção começam Liberado.

**Acesso**
- **RN-23.** Acesso por empresa:
  - **Operacional:** Pago, Atrasado ou Liberado.
  - **Só leitura:** Bloqueado ou Cancelado. Inclui plano `PENDING` de reativação de empresa cancelada.
  - Só leitura significa consultar sem alterar, emitir, enviar, baixar ou exportar (PDF, XML, CSV, anexos, relatórios).
  - Se o usuário não tem nenhuma empresa operacional, ele fica travado: o servidor atende só login, perfil e billing, e o frontend leva para `/pagamento`, sem leitura de dados.
- **RN-24.** Avisos (abrem para o titular e para os colaboradores da empresa; só o titular vê "Pagar agora"):
  - D-3 a D-1 com débito automático: banner "Sua mensalidade de DD/MM será debitada automaticamente.";
  - D-3 a D-1 com Pix manual: banner "Seu plano vence em X dias. Pague via Pix." (X = 3, 2 ou 1);
  - D com Pix manual: modal "Sua mensalidade vence hoje", com o QR já gerado para o titular;
  - D+1 a D+4: banner "A mensalidade da empresa X venceu em DD/MM. Regularize para evitar o bloqueio.";
  - D+5 e Bloqueado: modal "Atenção, o pagamento da empresa X não foi reconhecido", com "Pagar agora". Em D+5 há também o complemento "A empresa será bloqueada amanhã.";
  - empresa bloqueada ou cancelada: faixa "Atenção, o pagamento da empresa X não foi reconhecido".
  - Colaborador vê o mesmo texto com "Fale com o responsável pela conta." no lugar do botão.
  - Banners são fecháveis e voltam na próxima sessão. Modais aparecem uma vez por sessão. Liberado não recebe aviso.
- **RN-25.** Nero:
  - em empresa só leitura, consulta mas não executa ações nem envia PDF ou XML, e avisa "O pagamento da empresa X não foi reconhecido. Ela está em modo somente leitura.". Os avisos automáticos sobre NFS-e já pedida (RN-26) continuam, sem PDF ou XML e com essa frase no fim. Arquivo que estava na fila de envio quando a empresa ficou só leitura é descartado;
  - com o usuário travado, só orienta a regularizar ("Fale com o responsável pela conta." para colaborador).
- **RN-26.** Automatismos pausados em só leitura:
  - envio de XML ao contador;
  - lembretes de agenda;
  - formulários públicos de captação ("Formulário indisponível no momento."). O formulário desativado pela própria empresa continua com "Este formulário não está mais recebendo respostas.";
  - e-mails disparados pela empresa ainda na fila.

  A NFS-e já solicitada ou em transmissão termina e reconcilia normalmente.

**Estornos**
- **RN-27.** Estorno automático só por duplicidade (o mesmo período pago duas vezes, ou pagamento sem mensalidade aberta) e por pagamento que chega depois do pedido de cancelamento do titular (débito já agendado que o Asaas não deixou apagar, ou QR antigo pago). Outros estornos são manuais, feitos pelo Pedro no Asaas.
- **RN-28.** Um estorno total (manual ou devolução Pix/MED) de um pagamento que quitou a mensalidade mais recente desfaz essa quitação, e o plano volta à régua pelas datas. Se a mensalidade anterior à estornada tinha sido perdoada, o cancelamento automático volta a valer em D+6 da mensalidade estornada (RN-13), porque são duas mensalidades seguidas sem pagamento. Com cancelamento pedido pelo titular, o fim do acesso é recalculado pela RN-17 sobre as datas desfeitas: em atraso ou bloqueado, o cancelamento vale na hora; em dia, vale até o fim do dia D. Estorno de mensalidade mais antiga só gera alerta para tratamento manual. Chargeback não se aplica (só Pix).

## 5. Calendário (fonte única: `backend/src/billing/billing-calendar.ts`, funções puras)

- `todayInSaoPaulo(now): LocalDate`
- `dueDate(anchorDay, year, month)` = `min(anchorDay, último dia do mês)`
- `nextDueAfter(anchorDay, date)`: primeiro vencimento estritamente posterior a `date`
- `startOfDaySP(localDate): Date` (instante 00:00 em SP)
- `accessUntil(paidThroughDate) = startOfDaySP(paidThroughDate + 6 dias)`
- `overdueFrom(dueDate) = startOfDaySP(dueDate + 1 dia)`
- `cancelEndsAt(dueDate) = startOfDaySP(dueDate + 1 dia)` (acesso até o fim de D)
- `autoCancelAt(secondDueDate) = startOfDaySP(secondDueDate + 6 dias)`
- `retryDates(D) = [D+1, D+3, D+5]`
- `instructionCreationDate(D) = D - 7`

Usar o utilitário de fuso já existente no backend (`Intl`, como em `backend/src/assistant/execution-context.ts`) sem dependência nova. Se ele não cobrir "data local para instante", criar a conversão aqui, num único lugar.

**Status exibido** (`backend/src/billing/billing-standing.ts`, função pura `planStanding(plan, now)`), avaliado nesta ordem:
1. `EXEMPT`: Liberado.
2. `PENDING`: Aguardando pagamento.
3. `CANCELED` ou `EXPIRED`: Cancelado (`EXPIRED` não aparece na lista do titular).
4. `ACTIVE` com `ends_at` preenchido:
   - pedido do titular, `now < ends_at` e `now < access_until`: "Cancelado · acesso até DD/MM";
   - nos demais casos com `now < ends_at` (cancelamento automático agendado), `ends_at` não muda a situação, que segue os itens 5 a 7. Assim a situação nunca diverge do acesso da 11.1;
   - `now ≥ ends_at`: Cancelado.
5. `ACTIVE` com `now ≥ access_until`: Bloqueado.
6. `ACTIVE` com `now ≥ overdueFrom(paid_through_date)`: Atrasado.
7. Caso contrário: Pago.

Ela também devolve `noticeKind` (`UPCOMING_AUTO`, `UPCOMING_MANUAL`, `DUE_TODAY_MANUAL`, `OVERDUE`, `OVERDUE_LAST_DAY`, `BLOCKED`, `CANCELED_READONLY` ou nulo), `dueDate` e `daysUntilDue`. O frontend só renderiza, sem repetir regra.

## 6. Máquinas de estado

**Plano (`company_plans.state`), com datas que definem a situação exibida:**
- `PENDING` → `ACTIVE`: 1º pagamento aplicado.
- `PENDING` → `EXPIRED`: 7 dias sem pagamento.
- `ACTIVE` → `CANCELED`: `now ≥ ends_at` (job), seja por pedido do titular ou por cancelamento automático.
- `ACTIVE` ou `PENDING` → `EXEMPT`, e `EXEMPT` → `ACTIVE`: funções SQL (RN-20 e RN-21).
- `CANCELED`, `EXPIRED`: terminais. Reativar cria outro plano. Exceções da quitação: `EXPIRED` → `ACTIVE` pela regra 5, e `CANCELED` → `ACTIVE` só pela regra 6.
- `debit_mode` (AUTOMATIC | MANUAL) nunca é nulo: todo plano nasce `MANUAL` e muda só por eventos da autorização, pelo cancelamento ou pelo desfazer. Liberar um plano com débito automático cancela a autorização e volta a `MANUAL`. Plano CANCELED fica sempre `MANUAL`; EXPIRED mantém o último valor.

**Mensalidade (`billing_charges.status`):**

| Estado | Próximos estados | Quando |
|---|---|---|
| `CREATING` | `AWAITING_PAYMENT`, `FAILED`, `UNKNOWN` | gravado antes de chamar o Asaas |
| `UNKNOWN` | `AWAITING_PAYMENT`, `FAILED` | resultado incerto; o reconciliador consulta |
| `AWAITING_PAYMENT` | `PAID`, `EXPIRED`, `FORGIVING`, `CANCELED`, `DUPLICATE_REFUNDING` | QR exposto ou instrução agendada |
| `EXPIRED` | `PAID`, `DUPLICATE_REFUNDING` | QR de 1 h venceu (um pagamento tardio ainda é aceito) |
| `FORGIVING` | `FORGIVEN`, `PAID`, `DUPLICATE_REFUNDING` | perdão gravado; aguarda a exclusão no Asaas (se foi pago antes da exclusão, valem as regras 2 e 3 da quitação) |
| `PAID` | `REFUNDED` | quitou o período |
| `DUPLICATE_REFUNDING` | `REFUNDED`, `REFUND_FAILED` | estorno automático pedido |
| `CANCELED`, `FAILED` | `PAID`, `DUPLICATE_REFUNDING` | só quando o Asaas confirma um pagamento dela: exclusão que não chegou a tempo, instrução debitada entre 22h de D-1 e D, ou criação incerta que existia |
| `FORGIVEN`, `REFUNDED` | (terminais) | |
| `REFUND_FAILED` | (terminal) | gera alerta |

`kind`:
- `FIRST`: Jornada 3 do checkout;
- `MANUAL`: Jornada 3 de "Pagar agora" ou do modal;
- `AUTOMATIC`: instrução;
- `FALLBACK`: cobrança Pix comum quando a instrução não pôde ser criada a tempo. Período em reserva: no débito automático, o período que já teve cobrança `AUTOMATIC` ou `FALLBACK` e não tem instrução viva (`AUTOMATIC` em `CREATING`, `UNKNOWN` ou `AWAITING_PAYMENT`) é tratado como Pix manual para avisos e "Pagar agora". Toda `AUTOMATIC` que falha de vez ganha uma `FALLBACK` do período.

**Autorização (`billing_pix_authorizations.status`):** `CREATED` → `ACTIVE` | `REFUSED` | `EXPIRED`; `ACTIVE` → `CANCELLED` | `EXPIRED`; mais `UNKNOWN` (resultado incerto). Um plano tem no máximo uma autorização `ACTIVE`. Se uma segunda ficar `ACTIVE`, a mais antiga é cancelada no Asaas.

**Função única de transição:** `applyPlanClock(tx, planId, now)` roda sob `SELECT ... FOR UPDATE` no plano, antes de qualquer transição (webhook, job ou ação do usuário). Ela:
- aplica o perdão (RN-12): grava `FORGIVING`, avança `current_due_date` e define `ends_at = autoCancelAt`;
- aplica o cancelamento efetivo.

As chamadas ao Asaas decorrentes vão para a fila de efeitos (seção 14), depois do commit.

**Função única de quitação:** `applyPayment(tx, plan, charge, asaasPayment)`. Regras:
1. Mensalidade aberta: o pagamento quita o período creditado (regra 2), que nunca tem PAID:
   - `PAID`;
   - `paid_through_date = max(paid_through_date, nextDueAfter(anchor, período))`: nunca regride;
   - `current_due_date = max(current_due_date, paid_through_date)`;
   - `access_until = accessUntil(paid_through_date)`;
   - `ends_at` do cancelamento automático limpo só quando o novo `paid_through_date` alcança o `current_due_date` anterior (o atraso acabou). Pagar um mês antigo, com um mês posterior já pago, não mexe nele.
   - No `FIRST`, também: âncora = dia da data de pagamento em SP, `state = ACTIVE` e criação da empresa (RN-04). Se o plano é de reativação, a empresa já existe e nada é criado.
2. Período creditado (`creditedPeriod`, lugar único): o mês aberto na data do pagamento (`paymentDate` do Asaas). É calculado só com o período da própria cobrança, a âncora e a `paymentDate`, nunca com o estado atual do plano, para que a ordem de processamento não mude o resultado.
   - Pago antes do vencimento seguinte ao período da cobrança: credita o período dela, mesmo que já perdoado.
   - Pago depois: credita o vencimento mais recente até a `paymentDate`. O pagamento tardio de um mês perdoado vale para o mês atual (RN-12).
   Vale para qualquer cobrança do plano cujo período não tem PAID, seja aberta, com QR expirado, perdoada ou cancelada.
3. Duplicidade, com `DUPLICATE_REFUNDING` e estorno (RN-27), em qualquer destes casos:
   - o período da própria cobrança, ou o período creditado, já tem PAID;
   - a cobrança é `FIRST` e o plano já está `ACTIVE`;
   - o titular pediu o cancelamento;
   - o plano está `EXEMPT`, ou `CANCELED` sem restauração (regra 6) e sem mês antigo (regra 9).
4. Valor diferente de 24900 centavos: não aplica e gera alerta `billing_amount_mismatch`.
5. Plano `EXPIRED` com CNPJ ainda livre: reativa como 1º pagamento; com CNPJ ocupado: estorno.
6. Plano `CANCELED` pelo cancelamento automático (sem pedido do titular) volta a `ACTIVE` (evento `CANCEL_REVERSED`) quando, juntos:
   - a `paymentDate` é anterior à data local de `ends_at`;
   - o CNPJ está livre;
   - não há outro plano vivo da empresa;
   - o crédito da regra 1 alcança o `current_due_date`.
   Depois disso, segue a regra 1. O `debit_mode` continua `MANUAL`.
7. O perdão e o cancelamento que `applyPayment` avalia usam o relógio em `min(now, início do dia da paymentDate em SP)`.
8. A linha quitada (PAID ou DUPLICATE_REFUNDING) neutraliza, na mesma transação, os seus `DELETE_PAYMENT` pendentes. As outras cobranças abertas de períodos até o quitado (no FIRST, todas as abertas) viram `CANCELED` com `DELETE_PAYMENT`, ou `FAILED` `superseded_by_payment` quando não têm id no Asaas.
9. Mês antigo: crédito anterior ao `paid_through_date`, sem PAID, num plano `ACTIVE` ou `CANCELED` pelo cancelamento automático. Grava PAID e não mexe no plano: datas, `ends_at` e estado ficam como estão. Não restaura nem estorna, porque o mês estava aberto na data do pagamento (B3) e não há duplicidade (RN-27). É o resultado que o processamento na hora daria.

## 7. Modelo de dados (migration 0084; 0085: autorização dos efeitos; 0086: `billing_checkout_requests`; a 0083 é `0083_rls_links`, do RLS 01. Drizzle em `backend/database/src/schema.ts`)

Convenções do repositório: estados em `varchar` + `CHECK`, `timestamptz`, `request_key` + `request_hash`, `version`.

**`company_plans`**

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | |
| account_id | uuid NOT NULL FK accounts | |
| company_id | uuid NULL | FK composta `(account_id, company_id)` → `companies(account_id, id)` (`companies_account_id_id_uq` já existe) |
| tax_id | varchar(14) NULL | `^[A-Z0-9]{12}[0-9]{2}$`; NULL só com `state = 'EXEMPT'` |
| tax_id_exception | boolean NOT NULL default false | exceção do suporte (RN-06) |
| requested_trade_name | varchar(200) NULL | obrigatório se `company_id` IS NULL e state `PENDING` |
| state | varchar(16) NOT NULL | `PENDING`, `ACTIVE`, `EXEMPT`, `CANCELED`, `EXPIRED` |
| debit_mode | varchar(16) NOT NULL DEFAULT 'MANUAL' | `AUTOMATIC` ou `MANUAL` em todos os estados (forma da próxima mensalidade) |
| anchor_day | smallint NULL | 1 a 31 |
| paid_through_date | date NULL | 1º vencimento não pago |
| current_due_date | date NULL | vencimento da mensalidade aberta; `>= paid_through_date` |
| access_until | timestamptz NULL | `accessUntil(paid_through_date)` |
| ends_at | timestamptz NULL | fim por cancelamento (titular ou automático) |
| cancel_requested_at, cancel_requested_by | timestamptz, uuid NULL | cancelamento pelo titular |
| canceled_at, expired_at | timestamptz NULL | |
| exempt_reason | text NULL | |
| asaas_customer_id | varchar(40) NULL UNIQUE | |
| active_authorization_id | uuid NULL FK billing_pix_authorizations | |
| created_by_user_id | uuid NOT NULL FK users | |
| version | integer NOT NULL default 1 | |
| created_at, updated_at | timestamptz | |

CHECKs:
- `state <> 'ACTIVE' OR (anchor_day, paid_through_date, current_due_date, access_until, debit_mode IS NOT NULL)`;
- `state <> 'CANCELED' OR canceled_at IS NOT NULL`;
- `current_due_date >= paid_through_date`;
- `tax_id IS NOT NULL OR state = 'EXEMPT'`.

Índices:
- `UNIQUE (company_id) WHERE state IN ('PENDING','ACTIVE','EXEMPT')`: uma empresa tem um plano vigente;
- `UNIQUE (tax_id) WHERE state IN ('PENDING','ACTIVE','EXEMPT') AND NOT tax_id_exception`;
- `(state, current_due_date)`, `(state, ends_at)`, `(state, created_at)` para os jobs;
- `(account_id)`.

**`billing_charges`**

| Coluna | Tipo | Regra |
|---|---|---|
| id | uuid PK | também vai em `externalReference` e, sem hífens (32 caracteres), em `contractId` |
| plan_id | uuid NOT NULL FK | |
| period_due_date | date NOT NULL | vencimento que quita (no `FIRST`, provisório = data do checkout) |
| kind | varchar(16) | `FIRST`, `MANUAL`, `AUTOMATIC`, `FALLBACK` |
| status | varchar(24) | seção 6 |
| amount_cents | integer NOT NULL | `CHECK = 24900` nesta versão |
| asaas_payment_id | varchar(40) NULL UNIQUE | o mesmo pagamento nunca quita duas vezes |
| asaas_authorization_id | varchar(64) NULL | `FIRST` e `MANUAL` |
| asaas_instruction_id | varchar(64) NULL | última instrução (original ou reintento) |
| retry_count | smallint NOT NULL default 0 | 0 a 3 |
| next_retry_date | date NULL | |
| qr_payload | text NULL | copia e cola; o QR é desenhado no front |
| qr_expires_at | timestamptz NULL | |
| paid_at | timestamptz NULL | |
| payment_date | date NULL | data do pagamento no Asaas (âncora) |
| duplicate_of_charge_id | uuid NULL FK | |
| request_key, request_hash | NULL | idempotência do "Pagar agora" |
| requested_by_user_id | uuid NULL | |
| last_error | text NULL | |
| version, created_at, updated_at | | |

Índices:
- `UNIQUE (plan_id, period_due_date) WHERE status IN ('CREATING','UNKNOWN','AWAITING_PAYMENT')`: uma cobrança aberta por período;
- `UNIQUE (plan_id, period_due_date) WHERE status = 'PAID'`: nunca duas quitações do mesmo período;
- `UNIQUE (plan_id, request_key) WHERE request_key IS NOT NULL`;
- `(status, updated_at)` e `(status, next_retry_date)` para o reconciliador.

**`billing_pix_authorizations`:** id, plan_id FK, charge_id FK (a imediata), asaas_authorization_id UNIQUE NULL, contract_id varchar(35) UNIQUE, status (`CREATING`, `UNKNOWN`, `CREATED`, `ACTIVE`, `REFUSED`, `CANCELLED`, `EXPIRED`), start_date, cancellation_reason, activated_at, ended_at, timestamps. Índice parcial `UNIQUE (plan_id) WHERE status = 'ACTIVE'`.

**`billing_checkout_requests` (idempotência do checkout, migration 0086):** user_id (FK `users`), request_key varchar(200), request_hash char(64), plan_id (FK `company_plans`), created_at. `PRIMARY KEY (user_id, request_key)`. Toda chamada do checkout que devolve um plano, criado ou reaproveitado, grava a chave.

**`billing_webhook_events` (inbox):** id, provider_event_id varchar(80) UNIQUE, event_type, resource_type, resource_id, payload jsonb, state (`PENDING`, `PROCESSED`, `IGNORED`, `FAILED`), attempts, next_attempt_at, processed_at, last_error, received_at. Índice `(state, next_attempt_at)`. Retenção de 180 dias para `PROCESSED` e `IGNORED`.

**`billing_effects` (fila de efeitos no Asaas, mesmo padrão de `integration_outbox`):** id, plan_id, charge_id NULL, authorization_id NULL (FK para `billing_pix_authorizations`), type (`DELETE_PAYMENT`, `CANCEL_AUTHORIZATION`, `REFUND_PAYMENT`, `REQUEST_RETRY`, `CREATE_INSTRUCTION`), payload jsonb, state (`PENDING`, `DONE`, `FAILED`), attempts, available_at, last_error. Alvo único por tipo: `CANCEL_AUTHORIZATION` só com `authorization_id`, os demais só com `charge_id` (CHECK). `UNIQUE (type, charge_id) WHERE state = 'PENDING'` e `UNIQUE (type, authorization_id) WHERE state = 'PENDING'`: um efeito pendente por alvo.

**`billing_plan_events` (histórico imutável):** id, plan_id, charge_id NULL, event_type, actor (`USER`, `SYSTEM`, `WEBHOOK`, `SQL`), actor_user_id NULL, data jsonb, created_at. Sem update nem delete pela aplicação.

**Alterações em tabelas existentes:**
- `account_subscriptions`: aceitar `source = 'PLANS'` no `account_subscriptions_source_chk` e incluí-lo na exceção do `account_subscriptions_period_chk`. Contratações criadas pelo checkout ficam `ACTIVE`/`PLANS`. O gate de acesso deixa de olhar `account_subscriptions` (seção 11), que fica só com a cota de usuários.

## 8. Integração Asaas

**Configuração (env, validada no boot com Zod; flag `BILLING_ENABLED`):**
- `ASAAS_API_KEY`: header `access_token`; prefixo `$aact_hmlg_` no sandbox;
- `ASAAS_WEBHOOK_TOKEN`: 32 ou mais caracteres aleatórios;
- `ASAAS_BASE_URL`: `https://api-sandbox.asaas.com/v3` ou `https://api.asaas.com/v3`;
- `BILLING_ALERT_EMAIL`.

A chave de produção fica só nas variáveis do Railway. Nada disso é registrado em log.

**Cliente HTTP (`backend/src/billing/asaas.client.ts`, fronteira de I/O substituível nos testes):**
- timeout de 30 s;
- retentativa só em 429 (respeitando `RateLimit-Reset`), 5xx e erro de rede, com backoff exponencial com jitter e no máximo 3 tentativas;
- timeout ou rede sem resposta = **resultado incerto**: nunca repete uma criação sem antes consultar (seção 14).

**Chamadas usadas:**

| Uso | Chamada | Campos |
|---|---|---|
| Cliente por plano | `POST /customers`; `GET /customers?externalReference=` | name, cpfCnpj, email do titular, `externalReference = plan.id`, `notificationDisabled: true` |
| Jornada 3 | `POST /pix/automatic/authorizations` | customerId, `frequency: MONTHLY`, `contractId` (id da cobrança sem hífens), `startDate` (próximo vencimento), `value: 249.00`, `immediateQrCode { originalValue: 249.00, expirationSeconds: 3600, description: "GestãoNF · mensalidade" }`, `retryPolicy: ALLOW_THREE_IN_SEVEN_DAYS`, `paymentCreationMode: MANUAL`, description |
| Consultar ou cancelar autorização | `GET` / `DELETE /pix/automatic/authorizations/{id}`; `GET /pix/automatic/authorizations?customerId=` | |
| Instrução (débito automático) | `POST /payments` | customer, `billingType: PIX`, `value: 249.00`, `dueDate = D`, `externalReference = charge.id`, `pixAutomaticAuthorizationId` |
| Cobrança de reserva | `POST /payments` sem `pixAutomaticAuthorizationId` | idem |
| QR da cobrança | `GET /payments/{id}/pixQrCode` | payload e expirationDate |
| Consultar | `GET /payments/{id}`; `GET /payments?externalReference=` | |
| Perdão | `DELETE /payments/{id}` | |
| Estorno | `POST /payments/{id}/refund` | assíncrono: `PAYMENT_REFUND_IN_PROGRESS`, depois `PAYMENT_REFUNDED` ou `PAYMENT_REFUND_DENIED` |
| Instruções | `GET /pix/automatic/paymentInstructions?paymentId=`; `GET .../{id}` | status, `purpose` (SCHEDULE, RETRY_AFTER_DUE_DATE), retryAttempt |
| Reintento | `POST /pix/automatic/paymentInstructions/{id}/retries` | `{ dueDate }`; até 23:59 do dia anterior |
| Fila de webhook | `GET /webhooks` | estado de interrupção, para o alerta (campos confirmados na Etapa 0) |

**Eventos assinados no webhook do Asaas** (envio não sequencial, porque não dependemos de ordem):
- `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_RESTORED`, `PAYMENT_UPDATED`, `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_REFUND_DENIED`;
- `PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CREATED`, `_ACTIVATED`, `_REFUSED`, `_CANCELLED`, `_EXPIRED`;
- `PIX_AUTOMATIC_RECURRING_PAYMENT_INSTRUCTION_CREATED`, `_SCHEDULED`, `_REFUSED`, `_CANCELLED`.

**Tratamento após o GET do recurso (o corpo do webhook nunca é usado como verdade):**
- Pagamento `CONFIRMED` ou `RECEIVED`: `applyPayment`. Correlação, em ordem: `asaas_payment_id`; `externalReference`; autorização da Jornada 3 (campo confirmado na Etapa 0); cliente do plano + cobrança `FIRST`/`MANUAL` aberta. Sem correlação: alerta `billing_unmatched_payment`, sem aplicar.
- `PAYMENT_DELETED` de cobrança não perdoada por nós: alerta `billing_unexpected_deletion`. No Asaas, o pagamento excluído mantém o `status` e ganha `deleted: true` (sandbox, 12/12/2026); o DELETE repetido devolve 200; a busca por `externalReference` não traz excluídos. O cliente HTTP normaliza `deleted: true` para `DELETED`.
- Refund: RN-27 e RN-28.
- Autorização `ACTIVATED`: autorização `ACTIVE`, `debit_mode = AUTOMATIC`, `active_authorization_id`.
- Reintentos esgotados: a cobrança fica vencida, a instrução `REFUSED` e a autorização continua ativa; o plano segue `AUTOMATIC`, e o próximo ciclo cria a instrução normalmente. Autorização `REFUSED` nunca altera a cobrança (PAYMENT_RECEIVED seguido de REFUSED: a mensalidade fica paga e o plano em Pix manual).
- Autorização `REFUSED`, `CANCELLED` ou `EXPIRED` sendo a ativa: `debit_mode = MANUAL`, motivo registrado no histórico. `REQUESTED_BY_PAYER_USER` aparece em "Meus planos" como "Débito automático desativado no banco".
- Instrução `REFUSED` depois de D: agenda o próximo reintento elegível (RN-15) via `billing_effects`. Antes de D (recusa no agendamento): cria cobrança `FALLBACK` e o plano segue Pix manual nesse período.
- Elegibilidade: não há evento na documentação do Asaas; ela é confirmada com o suporte (Etapa 0, item 1). Se a conta ficar inelegível, o checkout passa à reserva da Etapa 0 (Pix comum) por flag `BILLING_PIX_AUTOMATIC_ENABLED`.

## 9. Contratos de API (módulo `backend/src/billing/`)

Todas as rotas usam `AccessGuard`, exceto a oferta e o webhook. As de plano exigem que o usuário seja o titular da contratação do plano (`accounts.owner_user_id`); quem não é recebe 403 `ACCOUNT_OWNER_REQUIRED` com a mensagem única de permissão. A entrada é validada com `parseInput`/Zod. Erros têm código estável.

**`GET /billing/offer`** (pública):
`{ priceCents: 24900, priceLabel: "R$ 249", interval: "MONTHLY" }`.
Os itens inclusos são texto do frontend.

**`POST /billing/checkout`** (header `Idempotency-Key` obrigatório):
- Corpo: `{ taxId, tradeName }` para empresa nova, ou `{ companyId }` para reativar empresa cancelada da contratação do titular.
- Resposta `201 ChargeView`.
- Erros:
  - 409 `TAX_ID_IN_USE`;
  - 409 `PENDING_LIMIT` ("Você já tem planos aguardando pagamento. Conclua ou aguarde o descarte em até 7 dias.");
  - 409 `COMPANY_HAS_PLAN` (empresa com plano vigente);
  - 409 `TAX_ID_SUPPORT_ONLY` na reativação de empresa cujo documento não é CNPJ (RN-06a);
  - 409 `IDEMPOTENCY_CONFLICT` (mesma chave, corpo diferente);
  - 503 `GATEWAY_UNAVAILABLE` ("Não foi possível gerar o Pix agora. Tente novamente em instantes.").
- Se o CNPJ já pertence a um plano `PENDING` do próprio titular, devolve esse plano e o QR aberto (não cria outro).

**`GET /billing/charges/:id`** (titular):

```
ChargeView = { id, planId, kind, status: 'PROCESSING'|'AWAITING_PAYMENT'|'PAID'|'EXPIRED'|'FAILED'|'REFUNDING'|'REFUNDED',
  periodDueDate, amountCents, qr: { payload, expiresAt, countdown: boolean } | null, companyId: string | null }
```

- `PROCESSING` cobre `CREATING` e `UNKNOWN`.
- `countdown = true` quando `expiresAt` está a menos de 24 h. No QR da própria cobrança automática, o front mostra "Válido até DD/MM/AAAA".
- `companyId` vem preenchido quando o pagamento foi aplicado e a empresa existe.

**`GET /billing/plans`** (titular): lista de `PlanView`:

```
PlanView = { id, companyId, companyName, taxId, standing, standingLabel, debitMode, debitModeLabel,
  dueDate, accessUntilLabel, endsAt, cancelRequested, debitDisabledByBank: boolean,
  openCharge: ChargeView | null, actions: { pay, cancel, undoCancel, reactivate } }
```

- `standingLabel` é o texto exibido: "Aguardando pagamento", "Pago", "Atrasado", "Bloqueado", "Cancelado · acesso até DD/MM", "Cancelado" ou "Liberado".
- `debitModeLabel` é "Débito automático" ou "Pix manual".
- Planos `EXPIRED` não aparecem. Planos `PENDING` aparecem com o QR aberto.

**`POST /billing/plans/:id/pay`** (`Idempotency-Key` obrigatório), devolve `ChargeView`:
- Débito automático com instrução recusada: devolve a cobrança automática aberta com o QR dela (`GET pixQrCode`), sem criar cobrança.
- Pix manual (ou cobrança `FALLBACK` aberta): reaproveita o QR aberto e válido por mais 2 min ou mais; senão, cria uma nova Jornada 3 para a mensalidade aberta. Em período em reserva de plano com autorização ativa, a cobrança nova é `FALLBACK` (Pix comum, sem nova autorização).
- Erro 409 `NOTHING_TO_PAY` ("Não há mensalidade para pagar agora.") fora da janela da RN-14 ou em plano Liberado ou Cancelado.

**`POST /billing/plans/:id/cancel`**: corpo `{ expectedVersion }`, devolve `PlanView`. Erro 409 `VERSION_CONFLICT`. Efeito pela RN-17: grava `cancel_requested_*` e `ends_at`, e enfileira `CANCEL_AUTHORIZATION`.

**`POST /billing/plans/:id/undo-cancel`**: corpo `{ expectedVersion }`, devolve `PlanView`. Erro 409 `CANNOT_UNDO` quando `now >= ends_at` ou o cancelamento não foi pedido pelo titular. Efeito pela RN-18: limpa `ends_at` e as colunas `cancel_*`, e define `debit_mode = MANUAL`.

**`POST /billing/asaas/webhook`** (pública, sem cookies):
- Header `asaas-access-token` comparado em tempo constante: SHA-256 dos dois lados e `timingSafeEqual`.
- Inválido: 401 sem detalhes, com log `billing_webhook_auth_failed` sem o token.
- Válido: grava na inbox (`ON CONFLICT (provider_event_id) DO NOTHING`) e responde 200. O corpo é JSON com `id` e `event` obrigatórios; sem eles, 400.

**Mudanças em rotas existentes:**
- `GET /companies` (`companies.service.ts:27-37`) passa a devolver, por empresa:
  - `access: 'OPERATIONAL'|'READ_ONLY'|'LOCKED'`;
  - `billing: { standing, standingLabel, noticeKind, dueDate, daysUntilDue, endsAt, debitMode, payableByMe }`;
  - `permissions` reduzido, quando só leitura, às chaves de tela (seção 11).
  - Com o usuário travado, a lista continua vindo (nomes e billing) e todas as empresas ficam `LOCKED`.
- `POST /companies` (`companies.service.ts:46-56`): sem `companyAccount` automático. Consome uma vaga (seção 14) ou responde 403 `PLAN_REQUIRED`. Com vaga, o `taxId` precisa ser igual ao `tax_id` do plano.
- `PATCH /companies/current` e Nero (`updateInTx`, `companies.service.ts:71-88`): rejeitam mudança de CNPJ de empresa com plano (RN-07).

Contrato de tipos no frontend: `frontend/src/api/client.ts` (tipo `Company` na linha 14 e novos `PlanView` e `ChargeView`), fonte única para as telas.

## 10. Jobs (worker, padrão de polling com `tick` reentrante de `jobs/invitation-expiry-worker.service.ts`, registrados em `jobs/worker.module.ts`)

| Job | Intervalo | Faz |
|---|---|---|
| `BillingWebhookWorker` | 2 s | Pega lotes `PENDING` da inbox com `FOR UPDATE SKIP LOCKED`, faz GET do recurso, aplica a máquina de estados numa transação com lock do plano, e marca `PROCESSED` ou `IGNORED`. Falha: backoff até 10 tentativas, depois `FAILED` + alerta. |
| `BillingEffectsWorker` | 5 s | Executa `billing_effects` (DELETE_PAYMENT, CANCEL_AUTHORIZATION, REFUND_PAYMENT, REQUEST_RETRY, CREATE_INSTRUCTION) fora de transação, com idempotência por consulta antes de repetir. Sucesso: `DONE` e atualização da cobrança (`FORGIVEN`, `REFUNDED`...). Falha definitiva: `FAILED` + alerta. |
| `BillingSchedulerWorker` | 1 h (idempotente) | Por plano, com `applyPlanClock`: (a) instrução de D quando faltam 7 dias ou menos (RN-15), com cobrança `AUTOMATIC` `CREATING` + efeito `CREATE_INSTRUCTION`; se faltar menos de 4 dias corridos ou o Asaas recusar por prazo, cria `FALLBACK`; (b) perdão; (c) cancelamento efetivo (`state = CANCELED`, cancela autorização e apaga cobranças abertas no Asaas); (d) `PENDING` com mais de 7 dias vira `EXPIRED` (cancela autorização e marca as cobranças `EXPIRED`); (e) `EXEMPT` com autorização ativa recebe `CANCEL_AUTHORIZATION`. |
| `BillingReconcilerWorker` | 10 min | Seção 15. Também apaga a inbox com mais de 180 dias. |

O acesso nunca depende desses jobs: bloqueio, fim de cancelamento e cancelamento automático saem de `access_until` e `ends_at` comparados com `now()`. Os jobs só produzem efeitos externos, histórico e mudança do estado de fundo.

## 11. Enforcement de acesso e pontos do código

> **Errata E19 (13/12/2026): integração com o RLS 01 (vínculos).** O RLS 01 liga RLS com FORCE em `companies`, `company_users`, `accounts`, `account_subscriptions` e `account_members`. A cobrança roda assim:
> - Tabelas de billing continuam sem RLS (grupo `'10'` pendente, `PENDING_LIMIT = 91`), com um teste estático que limita quem as cita a `src/billing/**`, `src/jobs/billing-*.ts`, `account-policy.ts`, `accounts.service.ts` e `companies.service.ts`.
> - Contextos, só em `src/billing/billing-context.ts`: `runAsPlanJob` (`{job, companyIds: [company_plans.company_id] quando o plano já tem empresa, senão [], accountIds: [company_plans.account_id]}`, origem R4g; as duas vêm da linha do plano no banco, e não de entrada do usuário; plano inexistente roda sem contexto, e o fluxo trata a ausência como antes) para webhook, efeitos, reconciliação, `issueCharge` e `applyPayment`; `runAsAccountOwner` (`{user, [], [conta]}`, origem R4h, só depois de conferir o titular) para pagar, cancelar, desfazer, listar planos e checkout de empresa existente. `assertPlanOwner` responde 403 a membro e 404 a estranho (padrão R14).
> - Resolvedor: consultas de vínculo no contexto do DEFINER `app_user_memberships` (fora de transação) ou no da transação. "Travado" usa `app_user_has_operational_company(user, at)` (DEFINER criado na 0084), espelho de `companyOperational`, com equivalência testada.
> - `whatsapp-document-access` roda em job com a empresa da mensagem; `email-dispatch` usa `usableCompanies` (operacional) e `authorMembership` (legível + operacional); o XML ao contador usa `fiscal/accountant-xml-candidates.ts` com `companyOperational`.
> - Limite de 10 empresas (RN-06b, decisão do Pedro em 13/12): o checkout de empresa nova chama `assertCompanyLimit` (409 `USER_COMPANY_LIMIT_REACHED`, texto do RLS 01). Pagamento recebido nunca é recusado: acima do limite, a empresa é criada e sai o alerta `billing_company_limit_exceeded`.
> - `POST /companies` segue a R12 do RLS 01 em dois passos. Passo 1, no contexto de usuário: pré-checagem do limite de 10 **sem trava** (`precheckCompanyLimit`: só a contagem de `app_user_company_count`, com o mesmo 409 e a mesma mensagem do `company-limit.ts`); depois, com a cobrança ligada ou `accountId` informado, `planSlotAccount`; desligada e sem `accountId`, `defaultPlansAccount`. Passo 2, no contexto da contratação: titular com trava, depois `assertCompanyLimit` com trava (a garantia, na ordem da R22 do RLS 01), depois vaga ou pré-cobrança. Nenhum caminho trava o limite antes da contratação: inverter a ordem causa deadlock entre cadastros concorrentes do mesmo usuário (E21). Ordem das recusas: 400 de dados; 409 do limite; contratação (404 ou `PLAN_REQUIRED` sem contratação); vaga/pré-cobrança. Quem tem 10 vínculos recebe o 409 já no cadastro, sem passar por `/planos`, e na pré-cobrança não ganha contratação vazia (E20). A R12 do RLS 01 fica desatualizada nesse ponto.

**11.1 Fonte única do acesso.** `backend/src/accounts/account-policy.ts` troca `companyAvailable` e `assertCompanyUsable` (linhas 7 a 13) por dois predicados SQL:
- `companyReadable(companyId)`: empresa `ACTIVE`, contratação `ACTIVE` e existe plano com `company_id` (qualquer estado, exceto `EXPIRED`).
- `companyOperational(companyId)`: empresa e contratação `ACTIVE` e existe plano com `company_id` em que:
  - `state = 'EXEMPT'`, ou
  - `state = 'ACTIVE'`, `now() < access_until` e (`ends_at IS NULL` ou `now() < ends_at`).

As condições de `account_subscriptions` deixam de fazer parte do gate. A regra de acesso fica só nesses predicados. `planStanding` (seção 5) é apresentação, e um teste de equivalência compara os dois numa matriz de datas (seção 17).

**11.2 Resolvedor.** `permissions/permission-resolver.ts`:
- `resolveMemberships` (linhas 17 a 36) passa a filtrar por `companyReadable` e calcula `access` por empresa.
- Se o usuário não tem nenhuma empresa operacional entre **todos** os seus vínculos (subconsulta independente de `scope`), todas viram `LOCKED`, e o resolvedor devolve lista vazia para acesso a dados. A forma com nomes fica só para `/companies` e billing. Workers que terminam operação já pedida (RN-26: DPS e eventos de NFS-e) revalidam o solicitante com `resolveRequesterMembership`: vínculo ativo, empresa legível e permissão, sem o corte de usuário travado.
- `Actor` (`permissions/actor.ts:5`) ganha `access: 'OPERATIONAL'|'READ_ONLY'`.
- `presentMembership` (linhas 44 a 51), para só leitura, devolve `permissions ∩ SCREEN_PERMISSIONS`. `SCREEN_PERMISSIONS` vem dos `requires` de `SCREENS` (`packages/permissions/src/screens.ts`), calculado, sem lista manual. Assim os botões de escrita do frontend somem pelas checagens que já existem.
- `requireMembershipPolicy` e `requireMembershipPermission` (linhas 57 a 66) ganham o parâmetro obrigatório `mode: 'read'|'write'|'download'`. Com `write` ou `download` em só leitura, lançam `CompanyReadOnlyException` (403 `COMPANY_READ_ONLY`, "Atenção, o pagamento da empresa X não foi reconhecido. A empresa está em modo somente leitura."). O parâmetro obrigatório força a classificação em cada ponto de chamada, verificada pelo compilador.

**11.3 Guards HTTP.**
- `CompanyGuard` (`auth/access.guard.ts:36-55`):
  - usuário travado: 403 `BILLING_REQUIRED`;
  - só leitura: nega métodos diferentes de GET/HEAD/OPTIONS, salvo rota marcada `@ReadOnlySafe()`; nega GET marcado `@Download()`.
- Novos decoradores em `permissions/permission.decorators.ts`: `@Download()` e `@ReadOnlySafe()`. Uso exige comentário de justificativa.
- `CompanyScopeGuard` (`auth/company-scope.guard.ts`): em rota `@Download()`, `companies=all` exclui as empresas só leitura; `companyIds` com uma delas gera 403 `COMPANY_READ_ONLY`. Usuário travado: 403 `BILLING_REQUIRED`.
- Rotas que recebem `@Download()` (mapeadas):
  - `crm/proposals.controller.ts:65` (`proposals/:id/pdf`);
  - `fiscal/nfse.controller.ts:46, 66, 114` (PDFs da prévia e da nota, XML);
  - `fiscal/nfse-xml-export.controller.ts:27` (`xml-export`); a linha 35 é POST e já fica negada como escrita;
  - `reports/reports-overview.controller.ts:42, 53` (CSV e PDF);
  - `reports/reports.controller.ts:22, 30, 37`;
  - `files/files.controller.ts:38` (`:id/access`).
  - Logotipo da empresa (`company-logo.controller.ts:18`) e avatar não são downloads: exibição continua permitida.
- Controllers sem guard de empresa (`accounts`, `users`, `profile`, `auth`, `account-access`):
  - `users.controller.ts`: convites continuam permitidos ao titular, mas vincular usuário (no convite ou na gestão de acesso) a empresa só leitura é negado com 403 `COMPANY_READ_ONLY`. Usuário cujo único acesso é a empresas só leitura fica travado e só vê o aviso "Fale com o responsável pela conta." (RN-23).
  - `accounts.controller.ts` (POST) continua, sem efeito de liberação.
- Fitness test: varre todos os controllers e falha se uma rota não-GET de empresa não tiver passado pelo `CompanyGuard`, ou se uma rota cujo nome contenha pdf, xml, csv, export, download ou access não tiver `@Download()` nem uma exceção listada.

**11.4 Pontos que hoje usam `companyAvailable`** (cada um escolhe explicitamente; o Implementador confirma lendo o trecho):

| Arquivo:linha | Uso | Predicado |
|---|---|---|
| `permissions/permission-resolver.ts:26` | autorização | readable + access |
| `crm/crm-policy.service.ts:18` | política do CRM | readable; escritas via `mode: 'write'` |
| `files/files.service.ts:80` | anexos | readable para listar; `download` para acesso |
| `companies/company-logo.service.ts:153` | exibir logo | readable |
| `crm/form-submission.service.ts:61, 142` | formulário público | operational ("Formulário indisponível no momento.") |
| `crm/meeting-reminder.service.ts:46` | lembretes | operational |
| `emails/email-dispatch.service.ts:58, 68` | e-mails da empresa | operational; pendentes de empresa só leitura são cancelados com motivo `COMPANY_READ_ONLY` |
| `fiscal/accountant-xml-delivery.service.ts:133` | XML ao contador | operational |
| `whatsapp/whatsapp-link.service.ts:35` | empresas do turno do Nero | readable |
| `whatsapp/whatsapp-link.service.ts:82, 151` | vincular empresa ao WhatsApp | operational |

**11.5 Nero e assistente do site.**
- `assistant/tools/registry.ts:24-25`: `writeOperations` vazio para atores só leitura; `readTools` exclui ferramentas que entregam arquivo (`document-tools.ts`, envio de PDF/XML da NFS-e, relatórios em arquivo), marcadas com `delivers: 'file'`.
- `assistant/actions/action.service.ts`: revalida `mode: 'write'` na execução de ação confirmada (a empresa pode ter bloqueado entre a pergunta e a resposta).
- Usuário travado: o orquestrador responde só com a orientação da RN-25, sem chamar o modelo para ferramentas.
- O assistente do site (`support/`) segue a mesma regra: a conversa é permitida em só leitura (`@ReadOnlySafe`), as ferramentas que gravam ou entregam arquivo saem da lista e a confirmação de ação continua `write`.

**11.6 RLS.** `app.company_ids` (`database/tenant-context.interceptor.ts`) recebe as empresas legíveis. Travado: lista vazia. As tabelas de billing não têm RLS nesta entrega; acesso só pelo módulo `billing`. Inclusão no plano de RLS em andamento.

**11.7 Remoções.**
- `accounts.service.ts:33-39`: `companyAccount` perde a criação automática `LEGACY_DEV` e passa a ser `planSlotAccount`, usado só pelo consumo de vaga.
- `localAccountActivationAllowed` e `ACCOUNTS_ALLOW_LOCAL_ACTIVATION` deixam de criar acesso. Em desenvolvimento, empresa nova vem pelo sandbox ou pela função SQL de Liberado.
- `applySubscription` fica intocado (fora do escopo).
- O README de usuários é atualizado.

## 12. Telas e textos (frontend, `frontend/src/features/billing/`)

**12.1 Rotas e gate** (`frontend/src/main.tsx:61-111`). Novas páginas `plans` (`/planos`) e `payment` (`/pagamento`), fora do mapa de permissões. `SessionGate`:
- sem nenhuma empresa e sem plano: `/planos`;
- com plano `PENDING`: `/pagamento`;
- todas as empresas `LOCKED`: `/pagamento` (o colaborador vê a variante sem botões);
- caso contrário, regra atual.
- cobrança desligada (`GET /billing/plans` responde 503 `BILLING_DISABLED`): sem empresa, `/empresa` (regra anterior à cobrança). `/pagamento` mostra o formulário sem "Meus planos", e "Gerar Pix" mostra a mensagem do servidor. O card de erro com "Tentar novamente" fica para os demais erros.

Substitui o redirecionamento para `/empresa` quando a lista está vazia (linha 73), exceto quando há vaga paga sem empresa.

**12.2 Componentes:**

| Componente | Responsabilidade | Estado próprio |
|---|---|---|
| `PlansPage` | card único "R$ 249/mês", itens inclusos, botão "Contratar" que leva a `/pagamento` | nenhum |
| `PaymentPage` | formulário (CNPJ com máscara e validação, nome da empresa), painel do QR, seção "Meus planos" | formulário (React Hook Form + Zod) e id da cobrança em andamento |
| `PixChargePanel` | QR desenhado com `qrcode` a partir de `qr.payload`, copia e cola, contagem de 1 h ou "Válido até DD/MM/AAAA", "Aguardando pagamento…", "Empresa criada!" | relógio de 1 s local, com limpeza no unmount |
| `MyPlansSection` | lista de `PlanView` com ações | id da ação em curso |
| `BillingNotices` | escolhe e renderiza banner (portal no `HeaderNoticeSlot`) e modal; montado no `WorkspaceLayout` ao lado de `NfseRejectionNotices` (linha 247) | dispensas por sessão |
| `billing-notices.ts` | função pura: dado `companies` e `isOwner`, devolve o banner e o modal da vez (prioridade: BLOCKED > OVERDUE_LAST_DAY > OVERDUE > DUE_TODAY_MANUAL > UPCOMING_MANUAL > UPCOMING_AUTO; várias empresas: "…da empresa X e mais N") | nenhum |
| `ReadOnlyCompanyBar` | faixa "Atenção, o pagamento da empresa X não foi reconhecido" e esmaecimento (`data-readonly` no conteúdo da tela da empresa ou `is-readonly` na linha de listas consolidadas) | nenhum |

**12.3 Dados.** TanStack Query:
- `['billing','plans']` e `['billing','charge',id]`, com `refetchInterval` de 3 s enquanto `PROCESSING` ou `AWAITING_PAYMENT`, parando nos estados finais e com a aba oculta;
- `['companies']` invalidado quando a cobrança vira `PAID`, e refetch ao focar a janela e a cada 15 min, para os avisos virarem de dia sem recarregar.

O `Idempotency-Key` é criado uma vez por intenção (`useRef` ao abrir o formulário ou o modal) e reaproveitado em retentativas e cliques repetidos. Os botões ficam desabilitados durante a mutação.

**12.4 Dispensas.** `sessionStorage` com chave `billing.<banner|modal>.<planId>.<dueDate>.<noticeKind>`. Banner fechado volta na próxima sessão; modal aparece uma vez por sessão. Sessão = aba do navegador; o login seguinte também conta como nova sessão, porque o logout limpa as chaves.

**12.5 Textos:**
- `/planos`:
  - título "Plano GestãoNF", preço "R$ 249/mês", subtítulo "Tudo incluso, por empresa";
  - itens: "Emissão de NFS-e", "Portal de Serviços", "Financeiro", "Relatórios", "CRM", "Nero no WhatsApp", "Usuários da sua equipe";
  - botão "Contratar".
- `/pagamento`:
  - formulário: rótulos "CNPJ" e "Nome da empresa", botão "Gerar Pix", ajuda "O Pix vale por 1 hora. Ao pagar, você pode autorizar o débito automático das próximas mensalidades no app do seu banco.";
  - painel: "Escaneie o QR Code ou use o Pix copia e cola", botão "Copiar código" (feedback "Copiado"), "Expira em MM:SS", "Aguardando pagamento…";
  - expirado: "O Pix expirou." com botão "Gerar novo Pix";
  - aprovado: "Empresa criada!" com botão "Completar cadastro da empresa", que leva a `/empresa?empresa=<id>`.
- "Meus planos": colunas Empresa, Situação, Vencimento, Forma; ações "Pagar agora", "Cancelar plano", "Desfazer cancelamento", "Contratar novo plano" (só com `actions.reactivate`, que é falso para empresa com CPF, RN-06a).
  - Confirmação de cancelamento: "Cancelar o plano da empresa X? O débito automático será desligado agora e o acesso continua até DD/MM. Depois disso, a empresa fica disponível só para consulta." Em atraso: "…a empresa fica disponível só para consulta imediatamente."
- Avisos: textos da RN-24. Colaborador: "Fale com o responsável pela conta." sem botão.
- Variante travada para colaborador em `/pagamento`: "O pagamento das empresas da sua conta não foi reconhecido. Fale com o responsável pela conta."
- Erros da API: mensagem do servidor.

**12.6 Acessibilidade, render e performance:**
- O QR tem `alt` "QR Code Pix para pagamento de R$ 249".
- O copia e cola fica num `input` somente leitura com `label`.
- "Aguardando pagamento…" e o resultado ficam em `aria-live="polite"`. A contagem atualiza o texto visual a cada segundo, mas o anúncio só a cada minuto.
- Ao aprovar, o foco vai para o título "Empresa criada!".
- Modais usam o `RegistrationDialog` existente (`<dialog>` com `showModal()`, foco preso e devolvido).
- Banner com `role="status"` e botão "Fechar aviso".
- Sem animação nova; movimento reduzido não se aplica.
- Esmaecimento por `opacity` (só composição).
- A contagem re-renderiza só o `PixChargePanel`.
- Verificação: Profiler na `/pagamento` com polling ativo, sem re-render da árvore do layout.

## 13. Segurança

- **Autorização por recurso:** toda rota de plano ou cobrança confere o titular pelo `account_id` do plano. Colaborador nunca recebe QR nem ação.
- **Valor:** sempre 24900 no servidor, também conferido no pagamento recebido (RN-06/`applyPayment` regra 4).
- **Webhook:**
  - token em tempo constante;
  - sem confiança no corpo (GET do recurso);
  - inbox com dedupe;
  - limite de corpo do Fastify (1 MB padrão);
  - logs sem token, sem CNPJ completo (só os 4 últimos dígitos) e sem payload Pix.
- **Segredos:** só no ambiente, nunca em log, Swagger ou erro. Validação no boot falha fechada quando `BILLING_ENABLED=true` e falta variável.
- **CSRF:** as rotas de billing usam o `AccessGuard`, que já exige `Origin` permitido em escrita com cookie (`access.guard.ts:24-27`).
- **Reserva de CNPJ:** limite de 3 pendentes por contratação e expiração em 7 dias.
- **Abuso:** rate limit do checkout e do "Pagar agora" por usuário (10 por hora), com o mecanismo existente de limites no PostgreSQL (`public_request_limits`).
- **LGPD:** só o necessário vai para o Asaas (nome, CNPJ e e-mail do titular). O histórico de eventos não guarda o QR.
- **Liberado e exceções:** só por função SQL com evento `actor = 'SQL'`, nunca por API.

## 14. Idempotência e concorrência (5 camadas, chamadas externas sempre fora de transação)

1. **Cliente:**
   - checkout: `billing_checkout_requests` `PRIMARY KEY (user_id, request_key)` + `request_hash`, gravada também no reaproveitamento;
   - pagar: `UNIQUE (plan_id, request_key)`.

   Mesma chave e mesmo corpo devolvem o mesmo plano e o mesmo QR; corpo diferente gera 409. Advisory lock por usuário no checkout, no padrão de `accounts.service.ts:24`.
2. **Banco:**
   - uma cobrança aberta por plano e período (índice parcial);
   - um plano vigente por empresa;
   - CNPJ único;
   - QR aberto e válido é reaproveitado antes de criar outro.
3. **Gravar antes de chamar:**
   - a cobrança `CREATING` (ou a autorização `CREATING`, com `contractId` = id da cobrança) é commitada antes da chamada ao Asaas;
   - resposta certa: `AWAITING_PAYMENT` ou `FAILED`;
   - resposta incerta: `UNKNOWN`, e o reconciliador consulta por `externalReference` (cobranças) ou por `customerId` + `contractId` (autorizações) antes de qualquer nova tentativa;
   - o cliente Asaas é consultado por `externalReference` antes de recriar.
4. **Webhook:** `provider_event_id` único na inbox, e `asaas_payment_id` único na cobrança. O mesmo pagamento nunca quita duas vezes. Além disso, há um único `PAID` por período.
5. **Duplicidade:** o pagamento excedente vira `DUPLICATE_REFUNDING`, com efeito `REFUND_PAYMENT` (único por cobrança) e alerta informativo.

**Concorrência:**
- Toda transição de plano roda sob `SELECT ... FOR UPDATE` do plano, na ordem fixa plano → cobrança, em `applyPlanClock`/`applyPayment`.
- **Consumo de vaga:**

```sql
UPDATE company_plans SET company_id = $1
WHERE id = (SELECT id FROM company_plans
            WHERE account_id = $2 AND company_id IS NULL AND state = 'ACTIVE' AND now() < access_until
              AND tax_id = $3
            ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
RETURNING id
```

  O `UPDATE` roda na mesma transação do INSERT da empresa ($3 é o CNPJ informado). Sem linha devolvida: se ainda há vaga livre de outro documento (consulta simples, sem trava), `PLAN_TAX_ID_MISMATCH`; senão, `PLAN_REQUIRED`.
- A criação automática da empresa no 1º pagamento acontece dentro de `applyPayment`, com o plano travado, e é idempotente: só cria se `company_id IS NULL`.
- Cancelar e desfazer usam `expectedVersion`.

## 15. Falhas, reconciliação e observabilidade

**Reconciliador (`BillingReconcilerWorker`, a cada 10 min).**
1. **Cobranças e autorizações em `CREATING` ou `UNKNOWN` há mais de 2 minutos.**
   - Cobranças: consulta `GET /payments?externalReference=`.
   - Autorizações: consulta `GET /pix/automatic/authorizations?customerId=` e procura o `contractId`.
   - Se encontrar, adota o recurso. Se não encontrar após 10 minutos, marca `FAILED`. Nada é recriado sem essa consulta. A `AUTOMATIC` marcada `FAILED` assim ganha uma `FALLBACK` do período, emitida depois do commit. `AUTOMATIC` com `CREATE_INSTRUCTION` pendente fica com o efeito, e o reconciliador não a marca.
2. **Cobranças em `AWAITING_PAYMENT`, e `EXPIRED` há menos de 24 h.** Faz GET do pagamento quando:
   - o QR venceu há 5 minutos ou mais (marca `EXPIRED` se não estiver pago);
   - o vencimento é hoje ou já passou;
   - a última atualização tem mais de 6 h.

   Assim, um webhook perdido não deixa pagamento sem aplicar.
   Cobranças `FORGIVING` e `CANCELED` são cobertas pelo efeito `DELETE_PAYMENT`: se o GET mostra o pagamento recebido, o efeito aplica `applyPayment` na hora (ator `SYSTEM`), numa transação curta, sem I/O dentro dela.
3. **Autorizações em `CREATED` com QR vencido e autorizações `ACTIVE`.** Faz GET uma vez por dia e aplica o status atual.
4. **Instruções recusadas sem reintento agendado** dentro da janela da RN-15: agenda o reintento.
5. **`billing_effects` em `FAILED` e cobranças em `DUPLICATE_REFUNDING` há mais de 24 h:** gera alerta.
6. **Fila de webhook.** Lê `GET /webhooks`. Se a fila estiver interrompida ou penalizada, alerta na hora. Lembrete: depois de 15 falhas o Asaas pausa a fila, e eventos parados há mais de 14 dias são apagados.
7. **Inbox com `PENDING` há mais de 15 minutos ou `FAILED`:** gera alerta.

**Comportamento diante de falhas.**

| Falha | O usuário vê | O que fica pendente e quem conclui |
|---|---|---|
| Asaas fora no checkout ou no "Pagar agora" | 503 `GATEWAY_UNAVAILABLE`, ou o status "Processando" com polling | Cobrança `UNKNOWN`, resolvida pelo reconciliador |
| Asaas fora no perdão, no cancelamento ou no estorno | Nada muda (o acesso já depende das datas) | `billing_effects`, com backoff até 24 h, depois alerta |
| Instrução não criada a tempo | Plano tratado como Pix manual naquele período (banner e modal) | Cobrança `FALLBACK` |
| Asaas recusa a emissão da `FALLBACK` | Período segue como Pix manual; "Pagar agora" gera outra | `FAILED` e alerta `billing_fallback_failed`; o sistema não recria sozinho |
| Worker parado | Bloqueio e cancelamento acontecem mesmo assim, por data | Os efeitos acontecem quando o worker voltar |
| Webhook perdido | Pagamento aplicado em até 10 minutos | Reconciliador |

**Alertas.** Log estruturado `level=error`, com `event` e ids (planId, chargeId, asaasId), mais e-mail para `BILLING_ALERT_EMAIL` pela outbox de e-mail existente (`emails/`). Eventos de alerta:
- `billing_webhook_queue_paused`
- `billing_unmatched_payment`
- `billing_amount_mismatch`
- `billing_unexpected_payment_date`
- `billing_unexpected_deletion`
- `billing_fallback_failed`
- `billing_effect_failed`
- `billing_refund_failed`
- `billing_inbox_stuck`
- `billing_refund_on_old_period`
- `billing_eligibility_changed`

**Métricas por log.** Pagamentos aplicados, recusas de instrução por motivo, reintentos, duplicidades estornadas, perdões, cancelamentos automáticos e tempo entre webhook e aplicação.

## 16. Migração e implantação

> **Errata E19:** `0083_billing_plans` passou a `0084_billing_plans` (0085 e 0086 seguem). Na produção, 0081 a 0083 (RLS) já estão aplicadas com FORCE (consulta de leitura em 13/12; papéis existem; 3 empresas). A 0084 cria a policy `accounts_owner_definer` (SELECT do dono em `accounts`) antes do backfill, porque sob FORCE o dono não via contratações e o backfill inseriria 0 planos sem erro; termina com uma conferência que aborta se planos ≠ empresas, e cria o DEFINER `app_user_has_operational_company`. A migration roda antes do código chegar ao Railway: código novo sem a 0084 deixa todas as empresas inacessíveis.

**Migration `0083_billing_plans` (só adiciona estrutura, dados existentes preservados).**
1. Cria as tabelas da seção 7 e altera os CHECKs de `account_subscriptions` (aceitar `PLANS`).
2. Backfill: um `company_plans` `EXEMPT` para **toda** empresa existente, ativa ou inativa, com:
   - `account_id` e `company_id`;
   - `tax_id` = `companies.tax_id` (pode ser NULL);
   - `exempt_reason = 'Migração: empresa existente antes da cobrança'`;
   - `created_by_user_id` = titular da contratação;
   - um evento `MIGRATED_EXEMPT` por plano.
3. Pré-checagem de CNPJ duplicado entre empresas existentes. Os duplicados recebem `tax_id_exception = true` (para o índice único não falhar) e a migration lista no log (via `RAISE NOTICE`) os IDs, para o Pedro decidir.
4. Funções SQL `SECURITY INVOKER`, executadas pelo Pedro:
   - `billing_set_exempt(plan_id uuid, reason text)`: estado `EXEMPT`, limpa `ends_at`, grava evento `actor = 'SQL'`. O job cancela a autorização no Asaas.
   - `billing_end_exemption(plan_id uuid)`: estado `ACTIVE`, `debit_mode = 'MANUAL'`, `anchor_day` = dia de hoje (SP), `paid_through_date = current_due_date = hoje`, `access_until = startOfDaySP(hoje + 6)`, mais o evento (RN-21).
   - `billing_allow_tax_id_exception(plan_id uuid)`.

   Todas gravam `version + 1`.
5. Grants: os papéis `gestaonf_app` e `gestaonf_system` recebem acesso pelos default privileges já definidos na 0081.

**Código no mesmo deploy:** predicados novos, remoção da criação automática de contratação (seção 11.7), módulo de billing e telas.

**Ordem de implantação.**
1. A migration é aplicada pelo Pedro antes do deploy do código, a partir do último commit, com `MIGRATION_DATABASE_URL` do Neon de produção (`backend/Dockerfile:13` não roda migrations). Código novo sem a 0083 deixa todas as empresas inacessíveis.
2. API e worker sobem com `BILLING_ENABLED=false`: sem checkout e sem jobs de billing. Como todas as empresas viram Liberado, nada muda para quem já usa o sistema. Com a flag desligada, `POST /companies` sem vaga e com CNPJ cria a empresa com um plano `EXEMPT` de pré-cobrança (`exempt_reason = 'Cadastro antes da ativação da cobrança'`, evento `PRE_BILLING_EXEMPT`), sem aviso até a ativação. Só as empresas anteriores ao deploy (backfill) continuam Liberadas depois da ativação. `PLAN_REQUIRED` só vale com `BILLING_ENABLED=true`.
3. Configurar no painel do Asaas o webhook (URL `https://api.gestaonf.com.br/billing/asaas/webhook`, token e eventos da seção 8).
4. Variáveis no Railway. Ativar `BILLING_ENABLED=true` depois da Etapa 0 e do piloto. Com o piloto aprovado, no mesmo dia, o Pedro encerra de uma vez a liberação de pré-cobrança: cada plano com esse motivo passa por `billing_end_exemption` e vira `ACTIVE`, Pix manual, com vencimento no dia da conversão, seguindo a régua normal (RN-10 e RN-24). A conversão é idempotente e não depende da flag.

**Reversão.** Desligar `BILLING_ENABLED` não basta, porque os predicados novos continuam valendo. Desligar para checkout, "Pagar agora" e jobs, e volta o cadastro de empresa à pré-cobrança. Religar não repete a conversão nem muda vencimentos. Planos já convertidos seguem a régua por data mesmo com a flag desligada, sem meio de pagar; uma pausa de mais de 5 dias exige decisão do Pedro (8.5). A reversão de código é voltar o commit; os predicados antigos funcionam porque as tabelas antigas não foram alteradas, exceto pelos CHECKs ampliados, que são compatíveis. As tabelas novas podem ficar. Não há migração destrutiva.

**Testes existentes.** Os helpers que criam empresas (por exemplo `backend/tests/helpers/crm-test-env.ts`) passam a criar o plano `EXEMPT` junto. Isso é obrigatório: sem plano, a empresa fica inacessível.

## 17. Estratégia de testes

**Unitários (funções puras).**
- **`billing-calendar`:**
  - âncora nos dias 28, 29, 30 e 31 em fevereiro, em ano bissexto e em meses de 30 dias, sempre voltando ao dia original no mês seguinte;
  - virada de ano;
  - fuso: pagamento às 23:30 e às 00:30 de SP, com servidor em UTC;
  - `accessUntil` e `overdueFrom` exatamente às 00:00 de SP.
- **`planStanding`:** tabela de casos D-4 a D+7; perdão em D2; D2+6; cancelamento pedido com o plano Pago e com o plano Atrasado; desfazer; Liberado; plano pendente.
- **`applyPayment`:** as cinco regras da seção 6.
- **`billing-notices` (front):** prioridade dos avisos, várias empresas, titular e colaborador, dispensa por sessão.
- **Equivalência:** `planStanding` (operacional ou só leitura) contra o predicado SQL `companyOperational`, numa matriz de datas e estados com banco real. Esse teste é a fitness function da regra única de acesso.

**Integração (PostgreSQL real, padrão de `backend/tests/`, Asaas simulado por um `AsaasClient` falso injetado).**
- **Concorrência:**
  - 10 `POST /companies` simultâneos com 1 vaga resultam em exatamente 1 empresa;
  - 10 checkouts simultâneos com o mesmo CNPJ resultam em 1 plano;
  - "Pagar agora" duplo com chaves iguais e com chaves diferentes produz uma única cobrança aberta e o mesmo QR.
- **Webhook:**
  - o mesmo evento 5 vezes é aplicado uma vez;
  - dois eventos distintos para o mesmo pagamento quitam uma vez;
  - dois pagamentos no mesmo período geram 1 `PAID` e 1 `DUPLICATE_REFUNDING` com o efeito de estorno;
  - eventos fora de ordem (`ACTIVATED` antes de `PAYMENT_RECEIVED`) chegam ao estado correto;
  - token inválido devolve 401.
- **Resultado incerto:** um timeout na criação adota o recurso existente pelo reconciliador, sem criar outro.
- **Datas com relógio injetado:** perdão (cobrança apagada, mensalidade única aberta), cancelamento automático em D2+6, expiração de pendentes, cancelamento efetivo.
- **Primeiro pagamento:** cria a empresa com o titular como OWNER; na reativação, não cria empresa; plano expirado com CNPJ ocupado gera estorno.
- **Migração:** banco com empresas e um CNPJ duplicado; todas viram `EXEMPT`, os duplicados ficam com exceção, e o acesso continua igual.

**Enforcement.**
- Teste que percorre a tabela de rotas da aplicação (`app.module`): com uma empresa só leitura, toda rota de escrita responde 403 `COMPANY_READ_ONLY`, toda rota `@Download()` responde 403, e as leituras respondem 200.
- Com o usuário travado: rotas de empresa respondem `BILLING_REQUIRED`; perfil, login e billing respondem 200.
- Fitness test de decoradores (seção 11.3).
- `requireMembershipPolicy` com `mode: 'write'` dentro da transação, com bloqueio entre o guard e a escrita.
- **Nero:** só leitura não oferece ferramentas de escrita nem de arquivo, e a ação confirmada depois do bloqueio é recusada; travado, só orienta.
- **Workers:** XML ao contador, lembretes, formulário público e e-mails pendentes são pausados; a NFS-e em transmissão termina.

**Front.**
- E2E Playwright:
  - checkout com API simulada (QR, polling, "Empresa criada!");
  - clique duplo em "Gerar Pix";
  - teclado no modal (Tab, Esc e foco devolvido);
  - banner fechado volta na nova sessão;
  - empresa só leitura sem botões de ação e de download.
- Typecheck do contrato em `client.ts`.

**Asaas real.** Roteiro manual no sandbox (Etapa 0) e piloto. Não entra na suíte automática.

**Procedimento do projeto.** Os testes novos seguem a regra de testes temporários de `ArquivosMD/procedimento-padrao-testes.md`, **com exceção** proposta para os de concorrência, equivalência e enforcement, que protegem dinheiro e acesso. Ver Q1.

## 18. Etapa 0 (antes de código de produção)

Feita com scripts no scratchpad, nunca no repositório. A chave do sandbox (`$aact_hmlg_...`) fica no `.env` como `ASAAS_API_KEY`.

1. **Elegibilidade** do Pix Automático na conta PJ do Pedro (suporte do Asaas; não há evento de elegibilidade na documentação) e confirmação da tarifa igual à do Pix comum.
2. **Jornada 3 no sandbox:**
   - criar a autorização com os campos da seção 8 e pagar o QR (`POST /pix/qrCodes/pay` do sandbox, se aceitar QR dinâmico);
   - ver a sequência `PAYMENT_CREATED` → `PAYMENT_RECEIVED` → `ACTIVATED`;
   - criar a instrução (D-7), simular débito, recusa e reintentos;
   - confirmar as restrições de data do reintento.

   Se o sandbox não suportar, fazer **um piloto real de R$ 1 em produção** (autorização com `value` 1,00, cancelada e estornada depois).
3. **Perdão:** comportamento do `DELETE /payments/{id}` em cobrança automática vencida com reintento agendado (cancela a instrução?). Pagar a cobrança vencida pelo QR dela cancela os reintentos pendentes?
4. **QR de 1 h:** `expirationSeconds: 3600` é respeitado? Depois da expiração, o QR não é pagável e chega `REFUSED`?
5. **Correlação:**
   - qual campo liga o pagamento imediato à autorização (no pagamento ou na autorização);
   - se a lista de autorizações filtra por `customerId`;
   - o formato e o fuso de `paymentDate`/`clientPaymentDate` usados para a âncora.
6. **Motivos de recusa** que permitem reintento (página "Motivos de Recusa") e `cancellationReason` possíveis.
7. **Webhook:** tipo de envio (não sequencial), assinatura dos eventos `PIX_AUTOMATIC_*` e campos de fila interrompida no `GET /webhooks`.
8. **Estorno Pix no sandbox:** confirmar e falhar o estorno pelos endpoints exclusivos do sandbox; eventos `PAYMENT_REFUND_*`. Como aparece uma devolução MED.
9. **Data de início:** `startDate` da autorização em relação ao `dueDate` das instruções (o `dueDate` precisa ser maior ou igual ao `startDate`?).

**Critério de saída.** Para implementar: Pix comum confirmado (QR, `externalReference`, perdão e estorno), o que ocorreu em 10/12/2026. Para ligar `BILLING_PIX_AUTOMATIC_ENABLED=true` em produção: itens 1, 2, 4, 5, 6 e 9 confirmados no sandbox com a permissão de Pix Automático. Até lá, a produção usa a reserva (Pix manual para todos).

**Reserva principal.** Se 1 ou 2 falharem: Pix manual para todos, com `BILLING_PIX_AUTOMATIC_ENABLED=false`.
- Cada pagamento vira uma cobrança Pix comum (`POST /payments` + `pixQrCode`). Esse QR vale até 12 meses após o vencimento, então a contagem de 1 h some e a tela mostra "Válido até DD/MM/AAAA".
- A mesma cobrança é reaproveitada até ser paga ou perdoada, sem duplicidade.
- Banner, modais e régua continuam iguais.
- Quando o Pix Automático for liberado, basta ligar a flag: o próximo pagamento de cada plano já vira Jornada 3.

## 19. Riscos

| Risco | Mitigação | Teste ou verificação |
|---|---|---|
| Elegibilidade ou sandbox do Pix Automático | Reserva Pix manual por flag; piloto de R$ 1 | Etapa 0, itens 1 e 2 |
| Autorização recusada mesmo com o pagamento feito | Plano segue pago e cai para Pix manual (RN-16) | Integração com `REFUSED` depois de `RECEIVED` |
| Pagador revoga no banco | Evento `CANCELLED` muda o plano para manual, com aviso em "Meus planos" | Integração |
| Webhook sem assinatura | Token em tempo constante + GET do recurso + dedupe | Integração com token inválido e corpo forjado |
| Fila de webhook pausada | Reconciliador de 10 minutos + alerta | Simulação no cliente falso |
| Pagamento duplicado (QR antigo, corrida entre débito e "Pagar agora") | Índices únicos + estorno automático | Integração de concorrência |
| Brecha entre guard e escrita no bloqueio às 00:00 | `mode: 'write'` dentro da transação | Integração com relógio injetado |
| Rota nova esquecida sem classificação | Negação por padrão + fitness test de decoradores e parâmetro obrigatório | Fitness test |
| Duas implementações da regra de acesso (SQL e apresentação) | Teste de equivalência | Seção 17 |
| Migração deixando alguém sem acesso | Backfill `EXEMPT` de todas as empresas + `BILLING_ENABLED=false` no primeiro deploy | Teste de migração + smoke em produção |
| Helpers de teste quebrando por falta de plano | Atualização obrigatória dos helpers (seção 16) | Suíte do backend verde |
| Instrução criada fora da janela de dias úteis (feriados) | Criação em D-7 corridos; reserva `FALLBACK` | Etapa 0, item 2 |

## 20. Alternativas descartadas

- **Jornada 4 (oferta automática em assinaturas via API, `pixAutomaticAuthorizationMode`):**
  - sem reintentos (`NOT_ALLOWED`), o que impede D+1, D+3 e D+5;
  - o calendário fica com a assinatura do Asaas, e mudar `nextDueDate` ou `value`, ou inativar, cancela a autorização, o que conflita com o perdão e a reativação;
  - não emite `REFUSED`.

  Também não serve de reserva, porque exige a mesma elegibilidade da Jornada 3.
- **`paymentCreationMode: SUBSCRIPTION`:** cria um segundo calendário (do Asaas) para conciliar com o nosso, e os reintentos continuam sendo pedidos por nós.
- **Mercado Pago e cartão:** fora do escopo por decisão do Pedro. Cartão fica para uma evolução futura, com página hospedada.
- **Uma contratação por plano:** fragmentaria usuários, convites e permissões.
- **Status de bloqueio gravado por job:** um atraso do worker atrasaria o bloqueio. As datas no banco eliminam essa dependência.

## 21. Questões em aberto

Nenhuma bloqueia a Spec.

**Confirmadas pelo Pedro em 10/12/2026:**
- **Q2.** RN-07 (CNPJ travado em empresa com plano, troca só pelo suporte) e RN-08 (até 3 planos pendentes por contratação): confirmadas.
- **Q3.** E-mails da empresa ainda na fila quando ela bloqueia: cancelar.
- **Q4.** RN-28 (estorno manual no Asaas desfaz a quitação mais recente): confirmada. Estornos são sempre feitos pelo Pedro no Asaas, exceto a duplicidade automática.
- RN-17: cancelar plano atrasado ou bloqueado encerra o acesso na hora; plano em dia segue até o vencimento. Confirmada.
- Pré-cobrança (decisão do Pedro em 13/12/2026): só as empresas anteriores ao deploy ficam Liberadas. Empresa criada com a cobrança desligada usa o sistema normalmente e passa a ser cobrada na ativação, com vencimento no dia da ativação, sem decisão caso a caso. Na janela, o CNPJ é obrigatório no cadastro ("Informe o CNPJ da empresa."), confirmado pelo Pedro em 13/12/2026.
- Rate limit de 10 por hora no checkout e no "Pagar agora": confirmado.
- Convites: permitidos, mas sem vincular usuário a empresa só leitura; usuário só com empresas só leitura fica travado e só vê o aviso (seção 11.3).

- **Q1.** Testes de concorrência, equivalência e enforcement ficam permanentes, como exceção ao procedimento de testes temporários (recomendação aceita na aprovação da Spec).
- **Q5.** Resolvida como detalhe técnico: na prática cada titular tem uma contratação (não há tela para criar outra; `POST /accounts` existe só na API). Se houver mais de uma, o plano vai para a contratação ativa mais antiga.

**Spec aprovada pelo Pedro em 10/12/2026.**

## 22. Critérios de aceite e ADR

**Critérios de aceite (verificáveis).**
1. Sem plano, o usuário só acessa `/planos`, `/pagamento`, o perfil e o logout. A API devolve `BILLING_REQUIRED` em rotas de empresa.
2. O checkout com CNPJ válido mostra um QR de 1 h. Ao pagar, a empresa é criada com o titular como OWNER, e o vencimento cai no dia do pagamento (último dia do mês para os dias 29 a 31).
3. Um segundo `POST /companies` sem vaga devolve 403 `PLAN_REQUIRED` com o texto da RN-05. Com 1 vaga e 10 requisições simultâneas, sai 1 empresa.
4. As datas produzem Pago, Atrasado (D+1 a D+4), modal em D+5 e Bloqueado às 00:00 de D+6 (SP), mesmo com o worker parado.
5. Pagar antes do vencimento seguinte mantém a âncora. No vencimento seguinte sem pagamento, a cobrança anterior é apagada no Asaas e só existe uma mensalidade aberta. Em D2+6 sem pagamento, o plano fica Cancelado.
6. Débito automático: a instrução é criada em D-7, e a recusa gera reintentos em D+1, D+3 e D+5 até o primeiro sucesso. Autorização recusada ou revogada leva o plano a Pix manual.
7. Empresa só leitura: todas as escritas e downloads (HTTP, Nero, workers) são recusados com `COMPANY_READ_ONLY`, as leituras funcionam, e a tela aparece esmaecida com a faixa e sem ações.
8. Cancelar mostra "Cancelado · acesso até DD/MM" e o acesso termina no fim de D. Desfazer volta para Pix manual.
9. Webhook repetido não aplica duas vezes, e um pagamento duplicado é estornado automaticamente.
10. Depois da migração, todas as empresas existentes estão Liberado, sem avisos, e nenhuma perde acesso.
11. Os testes e verificações da seção 17 passam. O typecheck do backend e do frontend fica verde.

**ADR sugerido: "Acesso por empresa derivado de datas de plano, com cobrança Pix pelo Asaas".**
- **Contexto:** cobrança obrigatória por empresa, sem uso grátis, com régua de atraso e bloqueio, e um gateway sem Pix recorrente no Mercado Pago.
- **Decisão:**
  - Asaas com Pix Automático (Jornada 3, modo MANUAL) e Pix manual de reserva;
  - plano por empresa dentro da contratação;
  - acesso calculado por `access_until` e `ends_at` em um único predicado SQL;
  - enforcement no servidor com negação por padrão;
  - idempotência em 5 camadas.
- **Alternativas:** seção 20.
- **Consequências:**
  - toda rota nova precisa ser classificada (fitness test);
  - Liberado e exceções ficam por SQL até existir painel;
  - cartão exige uma Spec própria;
  - o gate antigo de `account_subscriptions` deixa de autorizar acesso.
