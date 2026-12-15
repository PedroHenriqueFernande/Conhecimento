# Conta Passos: Inscrição para Terceiros sem Conta (Spec)

- **Projeto:** [[Conta Passos]]
- **Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos`, branch `contapassosv2`
- **Estado:** aprovada por Pedro em 09/12/2026
- **Desenho aprovado:** Abordagem A, em que os dados do participante ficam na própria `Inscricao` e a inscrição é vinculada à conta dele por reivindicação.
- **Restrições:** desenvolvimento na `contapassosv2`. Migrations só no ambiente local; quem aplica em produção é o Pedro. Sem commits.

## 1. Objetivo

Permitir que o **dono do pedido**, que sempre tem conta, inscreva **qualquer pessoa**, tenha ela conta ou não, preenchendo os dados do participante.

- A inscrição sempre chega ao e-mail que o dono digitou.
- Ela é vinculada automaticamente à conta do participante quando existir uma conta com e-mail verificado e CPF iguais aos da inscrição. Isso pode acontecer na confirmação do pagamento ou depois, quando a pessoa criar a conta ou entrar nela.
- A inscrição aparece para o dono e, depois do vínculo, também para o participante.
- O sistema deixa de criar conta-sombra a partir do e-mail digitado no checkout.

Entidades:
- **Usuário:** `Usuario`.
- **Dono do pedido:** `Pedido.compradorId`.
- **Pessoa inscrita:** os dados copiados para a `Inscricao` mais `Inscricao.usuarioId`, que é opcional.

## 2. Contexto do sistema existente

**O modelo de dados já comporta as três entidades.**
- `Inscricao` guarda `nomeAtleta`, `cpf`, `email`, `telefone`, `dataNascimento`, `sexo`, `cidade` e `estado` (`schema.prisma:312-319`), além de `usuarioId` e `usuarioPreVinculadoId`, ambos opcionais (`:307-308`).
- `Pedido.compradorId` está em `schema.prisma:1350`.
- `Usuario.email` e `Usuario.cpf` são únicos (`:13`, `:20`).

**Hoje, "Outra pessoa" exige conta.**
- `resolverBeneficiarioOutro` (`vinculo.service.ts:189-235`) recebe só o CPF e busca a conta. Sem conta, responde `404 CPF_LOOKUP_FAILED`, o que funciona como oráculo de existência de conta. Com perfil incompleto, responde `422 PERFIL_TITULAR_INCOMPLETO`.
- O schema de entrada está em `selecao.schemas.ts:26-29`.
- No frontend, o tratamento está em `VinculoStep.tsx:78` e `:241-245`, `:367-368`.

**Código legado de conta-sombra na confirmação (inativo hoje, reativado pelo fluxo novo).**
- `confirmarIdentidadeDaInscricao` (`participant-identity.service.ts:334-367`) ainda tem o ramo que cria a conta a partir do e-mail e do CPF digitados quando a inscrição não tem `usuarioId` nem pré-vínculo (`:279-332`).
- Na v2 atual esse ramo **não é alcançado**: "Eu" e "Outra pessoa" sempre gravam `usuarioPreVinculadoId` (no OUTRO, a conta achada pelo CPF), então a confirmação segue pelo pré-vínculo (Pedro confirmou em 10/12/2026 que a conta-sombra não ocorre mais).
- Com a nova reserva OUTRO sem pré-vínculo, o ramo legado voltaria a ser alcançado: criaria conta-sombra quando o CPF não tem conta, ou abortaria a confirmação com `CPF_DUPLICADO` quando o CPF tem conta com outro e-mail (reproduzido pelo Revisor na E2). Por isso a T8 remove esse código.
- É chamada em `payment-confirmation.service.ts:752` e `:952` e em `checkout-cortesia.service.ts:341`.

**Vínculo por reivindicação já existe para cortesias.**
- `vincularCortesiasManuaisAoUsuario` (`cortesia-manual.service.ts:34-68`) é chamada em `auth.routes.ts:398` (cadastro), `auth.routes.ts:724` (completar CPF) e `identity-policy.service.ts:134` (Google).
- A lista fixa de eventos está em `cortesia-manual.service.ts:4` e `:28`.

**E-mail com `requerCadastro`.**
- O admin-create monta o link `/cadastro?redirect=...` em `inscricoes.routes.ts:2424-2430`.
- O template fica em `email.service.ts:209-229`.

**Login.** Todo login e todo cadastro passam por `emitirSessao` (`session.service.ts:20`):
- `auth.routes.ts:410` (cadastro), `:538`, `:789` e `:1175`;
- `google.routes.ts:84`;
- `identity.routes.ts:51` e `:59`;
- `magic-link.service.ts:100`.

O refresh também passa por ela (`auth.routes.ts:1060`).

**E-mail verificado.** É gravado como verificado em:
- cadastro (`auth.routes.ts:376`);
- Google (`identity-policy.service.ts:123`, `:128`; `google.routes.ts:80`);
- magic link (`magic-link.service.ts:94`);
- troca de e-mail (`email-change.service.ts:54`).

**Unicidade por evento.**
- No banco, só `(evento_id, usuario_id)` para inscrições ativas (`migrations/20260505010000_finance_status_inventory_consistency/migration.sql:12`).
- Na aplicação, a checagem usa CPF **ou** e-mail (`inscricao-duplicidade.service.ts:106-126`).
- Ela é chamada em `vinculo.service.ts:273` e `:425` e em `inscricoes.routes.ts:1249` (transferência), `:2280` (admin-create) e `:2857` (PDV).
- A finalização de pedidos vencidos filtra só por usuário (`unpaid-finalization.service.ts:1085-1104`).

**Lista e acesso.**
- `/usuario/minhas` (`inscricoes.routes.ts:942-956`) mostra ao dono só as inscrições de terceiros CONFIRMADA, com `usuarioId: { not: usuarioId }`. Esse filtro não devolve as linhas com `usuarioId` NULL.
- `resolverAcessoInscricao` está em `:191-216`.
- O pagamento é escondido de quem não é comprador (`:224-229`).
- O titular que não comprou só vê a própria inscrição do pedido (`pedido-acesso.ts:67-71`, `:165-182`).
- "Concluir" exige `usuarioId` (`inscricoes.routes.ts:1831`).

**E-mails e notificações da confirmação.**
- `posConfirmarInscricoes` (`payment-confirmation.service.ts:432-462`) agenda WhatsApp para `inscricao.telefone` (`:441`).
- O e-mail só é enviado quando existe `usuarioId` (`:444`).
- A notificação in-app ignora quem não tem conta (`notificacoes.service.ts:77`).

**Comprovação de meia.** É enviada pelo comprador no checkout (`elegibilidade.ts:59`, `:84`). A decisão chega a `inscricao.email` (`meia-entrada.routes.ts:170-172`).

## 3. Solução e decisões principais

**D1. Dados do participante.** A `Inscricao` é a única fonte dos dados do participante, preenchidos pelo dono. Não há tabela nova. Alterar o perfil depois não muda a inscrição.

**D2. Regra única de vínculo.** Uma inscrição pertence à conta U somente se todas as condições valerem:
- U está ATIVO;
- `U.emailVerificado` é verdadeiro;
- `lower(trim(U.email)) = lower(trim(inscricao.email))`;
- `U.cpf = inscricao.cpf`, com U tendo CPF preenchido.

A regra fica num único módulo, `BackEnd/src/services/participante-conta.service.ts`.

**D3. Momento do vínculo.**
- Só inscrições **CONFIRMADA** com `usuario_id IS NULL` são vinculadas.
- A reserva nunca faz pré-vínculo de terceiro e nunca consulta contas.
- O vínculo é tentado depois do commit da confirmação (pagamento ou cortesia no checkout) e a cada login, cadastro, conclusão de CPF ou confirmação de troca de e-mail. O login cobre também as correções que o Pedro fizer direto no banco.

**D4. Fim da conta-sombra.** `confirmarIdentidadeDaInscricao` deixa de procurar e de criar contas. Ela devolve `usuarioId`, o titular pré-vinculado (fluxo "Eu") ou `null`.

**D5. Unicidade por evento só por CPF**, valendo para inscrições ativas (RESERVADA, PENDENTE_PAGAMENTO, AGUARDANDO_CONFIRMACAO e CONFIRMADA).
- Garantida por um índice único parcial `(evento_id, cpf)`.
- O e-mail pode se repetir entre participantes.

**D6. Comunicação com o participante sem conta.** Só e-mail; nem WhatsApp, nem notificação in-app. A regra vale para toda inscrição sem conta (site, admin e PDV). O WhatsApp não está em uso hoje: o envio da confirmação fica desligado pelo template `INSCRICAO_CONFIRMADA` inativo, sem mudança de código (Pedro, 09/12/2026).

**D7. Resumo ao dono.** Novo e-mail com o resumo do pedido, enviado quando o pedido confirmado tem ao menos uma inscrição de outra pessoa.

**D8. Cortesias sem conta.** Continuam limitadas à lista fixa de eventos. O vínculo delas passa a usar o serviço de D2, que substitui `vincularCortesiasManuaisAoUsuario`.

**Alternativas descartadas:**
- Tabela `Participante`: duplicaria a cópia de dados e tocaria todas as consultas por `usuarioId`.
- Conta-sombra: é a causa raiz das contas duplicadas e prende o CPF de quem recebe um e-mail digitado errado.
- Vínculo só por e-mail: entregaria dados pessoais a quem controla um e-mail digitado errado e colidiria com e-mails de família.

## 4. Regras de negócio

**RN1. Formulário "Outra pessoa".** Todos os campos são obrigatórios: nome, CPF, e-mail, telefone, data de nascimento, sexo, cidade e UF. Também valem os campos que o tipo de inscrição exigir: medidas dos itens obrigatórios do kit, aceite do termo (meia e econômica) e comprovação PcD. A validação acontece no backend, que é a fonte de verdade, e se repete no frontend.

**RN2. Validações de "Outra pessoa".**
- CPF válido e não banido.
- E-mail aprovado por `validateEmailAddress`.
- Telefone aceito por `normalizarTelefonePerfil`.
- Idade mínima do evento e da categoria, e a regra Sênior, calculadas a partir da data de nascimento **informada**.
- Elegibilidade do tipo pelas regras atuais (`validarElegibilidade`).

**RN3. Para mim.** Se o CPF informado for igual ao CPF do perfil do dono, a resposta é `400 USE_PARA_MIM`, como hoje. E-mail igual ao do dono com CPF diferente é permitido, por exemplo o pai usando o próprio e-mail para o filho.

**RN4. Sem oráculo de conta.** A resposta da reserva nunca depende de existir conta para aquele e-mail ou CPF.

**RN5. "Eu" não muda** (`resolverBeneficiarioEu`, `vinculo.service.ts:126-187`).

**RN6. Um CPF por evento** entre as inscrições ativas, em todos os fluxos: site, admin-create, PDV, cortesias e transferência.

**RN7. Vínculo.** Segue a D2 e a D3. É idempotente e não sobrescreve um `usuarioId` já preenchido. Não vincula se o usuário já tiver outra inscrição ativa no mesmo evento; nesse caso registra um log de conflito.

**RN8. Falhas no vínculo** nunca derrubam login, cadastro, confirmação de pagamento ou conclusão de CPF. Ficam só registradas em log.

**RN9. Permissões.**

| Ação | Dono do pedido | Participante com conta vinculada | Outros |
|---|---|---|---|
| Ver inscrição e ingresso | Sim, qualquer status exceto `RESERVA_EXPIRADA`, desde que não transferida | Sim | Não |
| Ver pagamento do pedido | Sim | Não (`pedidoDeOutroComprador`) | Não |
| Concluir corrida | Só se for o titular | Sim | Não |
| Cancelar, transferir, reembolsar | Admin | Admin | Admin |
| Ver outras inscrições do pedido | Sim | Não | Não |

**RN10. Minhas inscrições do dono.** Mostram as próprias e **todas** as inscrições dos pedidos dele, inclusive as de participantes sem conta e em qualquer status exceto `RESERVA_EXPIRADA`. Ficam de fora as transferidas e as removidas do carrinho (`isInscricaoRemovidaCarrinhoAudit`). A lista agrupa um card por evento; o carrossel do detalhe (`ingressosVinculados` do `GET /inscricoes/:id`) continua mostrando **só as CONFIRMADAS** do evento. Decisão do Pedro (10/12/2026): não é preciso abrir pelo carrossel uma inscrição pendente de outro pedido, porque no cartão a confirmação é imediata e no PIX o código chega por e-mail (inclusive do Mercado Pago).

**RN11. Correção de e-mail ou CPF digitado errado.** O Pedro corrige direto no banco. O próximo login da conta certa faz o vínculo.

**RN12. Autorização do dono (LGPD).** O formulário "Outra pessoa" tem um checkbox obrigatório, desmarcado por padrão: "Declaro que tenho autorização desta pessoa para informar os dados dela nesta inscrição." Sem ele marcado, o frontend não envia e o backend recusa (`400 AUTORIZACAO_TERCEIRO_OBRIGATORIA`). O aceite fica registrado na inscrição com data e hora (coluna nova, definida no Plan; ver M3).

**RN13. Nenhuma conta é criada automaticamente.** A conta só nasce pelo cadastro da própria pessoa. O sistema apenas reconhece uma conta existente pela regra D2.

## 5. Modelo de dados e migrations

**Uma coluna nova** (M3, aceite da RN12). `Inscricao.usuarioId` continua opcional. `usuarioPreVinculadoId` passa a ser usado só no fluxo "Eu" e nas inscrições legadas.

**M1: `<timestamp>_inscricao_cpf_unico_por_evento`**

```sql
CREATE UNIQUE INDEX "inscricoes_evento_cpf_ativas_idx"
ON "inscricoes" ("evento_id", "cpf")
WHERE "status" IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA');
```

- **Antes da M1**, roda um script só de leitura, `BackEnd/src/scripts/verificar-cpf-duplicado-por-evento.ts`, que lista:
  - (a) pares duplicados pelo valor exato;
  - (b) duplicados pelo CPF normalizado (só dígitos);
  - (c) inscrições ativas com CPF fora do formato de 11 dígitos.
- O Pedro resolve as ocorrências e só então aplica a M1. Se ainda houver duplicata, o `CREATE UNIQUE INDEX` falha e nada é aplicado.
- Não precisa de grant nem de política RLS, porque é só um índice numa tabela existente.

**M2: `<timestamp>_email_job_pedido_resumo`**

```sql
ALTER TYPE "EmailJobType" ADD VALUE 'PEDIDO_CONFIRMADO_RESUMO';
```

- Fica numa migration separada porque o valor novo do enum não pode ser usado na mesma transação em que é criado.
**M3: `<timestamp>_inscricao_autorizacao_terceiro`**

- Adiciona em `inscricoes` uma coluna anulável com a data e hora do aceite da RN12 (nome e tipo definidos no Plan). Preenchida só no ramo OUTRO; nula no "Eu" e no legado.
- Coluna nova em tabela existente: conferir se as políticas RLS e grants atuais da tabela já cobrem a coluna.

- Os timestamps de M1, M2 e M3 vêm depois de `20261212110000_capacidade_venda_evento` e não dependem de `20261218100000_tipos_inscricao_contract`, que segue ignorada até a Fase 2.

## 6. Contratos

### 6.1 API pública

**`POST /pedidos/vincular`** (`selecao.routes.ts:105`): o ramo OUTRO de `beneficiarioVinculoSchema` passa a ser:

```ts
z.object({
  destino: z.literal('OUTRO'),
  nome: z.string().trim().min(3).max(120),
  cpf: z.string().length(11),                        // e isValidCpf
  email: z.string().email().transform(normalizeEmail),
  telefone: z.string().min(10),                      // e normalizarTelefonePerfil
  dataNascimento: dataNascimentoSchema,
  sexo: sexoPerfilSchema,
  cidade: z.string().trim().min(2).max(80),
  estado: z.string().length(2),                      // UF válida, maiúscula
  autorizacaoTerceiro: z.literal(true),              // RN12; ausente/false => 400 AUTORIZACAO_TERCEIRO_OBRIGATORIA
})
```

- A resposta não muda: `{ pedidoId, inscricaoId }`, com status 201 ou 200 na repetição.
- **Códigos que deixam de existir no ramo OUTRO:** `CPF_LOOKUP_FAILED` e `PERFIL_TITULAR_INCOMPLETO`.
- **Códigos do ramo OUTRO:**
  - erro de validação do schema, no formato atual da rota;
  - `CPF_INVALIDO` (400);
  - `CPF_BLOQUEADO` (403);
  - `TELEFONE_INVALIDO` (400);
  - erro de e-mail de `emailValidationErrorPayload` (422);
  - `USE_PARA_MIM` (400);
  - `IDADE_MINIMA_EVENTO` (400, com `origem: 'informada'`);
  - `CATEGORIA_IDADE_MINIMA`, `CATEGORIA_IDADE_MAXIMA` e `CATEGORIA_SENIOR` (400);
  - `INSCRICAO_EVENTO_DUPLICADA` (409), também quando vier de violação do índice M1.

**`GET /inscricoes/usuario/minhas`:** o formato não muda e passam a vir mais itens, conforme a RN10. Os itens de terceiros vêm com `isInscricaoDeTerceiro: true` e `pedidoDeOutroComprador: false`.

**`GET /inscricoes/:id`:** o acesso do comprador vale para inscrição em qualquer status do pedido dele, exceto `RESERVA_EXPIRADA`, desde que não transferida. Antes valia só para CONFIRMADA.

### 6.2 Contratos internos

```ts
// services/participante-conta.service.ts (único lugar da regra D2)
export type OrigemReivindicacao =
  | 'LOGIN' | 'COMPLETAR_CPF' | 'TROCA_EMAIL' | 'CONFIRMACAO_PAGAMENTO' | 'CONFIRMACAO_CORTESIA';
/** Vincula as inscrições CONFIRMADA sem conta que casam com a conta. Nunca lança erro; falha vira log e retorna []. */
export function reivindicarInscricoesDoUsuario(usuarioId: string, origem: OrigemReivindicacao): Promise<string[]>;
/** Tenta vincular uma inscrição recém-confirmada. Nunca lança erro. Retorna o usuarioId vinculado ou null. */
export function reivindicarInscricaoConfirmada(inscricaoId: string, origem: OrigemReivindicacao): Promise<string | null>;
```

Ambas usam uma única instrução atômica, numa transação própria:

```sql
UPDATE inscricoes i SET usuario_id = $usuario, usuario_pre_vinculado_id = NULL, atualizado_em = now()
WHERE i.usuario_id IS NULL AND i.status = 'CONFIRMADA'
  AND i.cpf = $cpfConta AND lower(trim(i.email)) = lower(trim($emailConta))
  [AND i.id = $inscricaoId]
  AND NOT EXISTS (SELECT 1 FROM inscricoes o
                  WHERE o.evento_id = i.evento_id AND o.usuario_id = $usuario
                    AND o.status IN ('RESERVADA','PENDENTE_PAGAMENTO','AGUARDANDO_CONFIRMACAO','CONFIRMADA'))
RETURNING i.id, i.evento_id, i.pedido_id;
```

- A conta é carregada antes da instrução. Se não estiver ATIVA, não tiver e-mail verificado ou não tiver CPF, nenhuma instrução é executada.
- Se a instrução falhar por violação de unicidade (`23505`), o erro é capturado e registrado no log `inscricao_reivindicacao_conflito`.
- Depois do vínculo, invalida o cache de inscrições do usuário e do comprador de cada pedido afetado, além do cache do evento.

Outras alterações de contrato:
- `emitirSessao(..., context)` (`session.service.ts:20`) ganha `context.reivindicarInscricoes?: boolean`, verdadeiro por padrão. Com esse valor, chama `reivindicarInscricoesDoUsuario(usuario.id, 'LOGIN')` depois de criar a sessão e antes de responder. O refresh (`auth.routes.ts:1060`) passa `false`.
- `confirmarIdentidadeDaInscricao(tx, inscricao): Promise<string | null>`. Remove `criarOuEncontrarUsuarioNaConfirmacao` e mantém o caminho do pré-vínculo.
- `consultarInscricaoAtivaPorIdentidadeNoEvento` e `buscarInscricaoAtivaPorIdentidadeNoEvento` deixam de receber `email`. A identidade passa a ser CPF, `usuarioId` e `usuarioPreVinculadoId`.
- `finalizarPedidosNaoPagosVencidos` ganha `cpf?: string`, que filtra pedidos com `inscricoes: { some: { cpf } }`. É usado por `reconciliarPedidosVencidosDaIdentidade`.
- E-mail `INSCRICAO_CONFIRMADA`: o payload ganha `cpfMascarado`, no formato `***.***.789-**`, usado quando `requerCadastro` é verdadeiro.
- E-mail `PEDIDO_CONFIRMADO_RESUMO`:
  - `to` é o e-mail do comprador;
  - `dedupeKey` é `PEDIDO_CONFIRMADO_RESUMO:{pedidoId}`;
  - o payload é `{ pedidoId }`, e o worker monta o conteúdo com os dados atuais, sem gravar dados pessoais no job.

## 7. Fluxos

### 7.1 Reserva ("Outra pessoa")

1. A rota valida o corpo com o schema da seção 6.1.
2. `resolverBeneficiarioOutro` é reescrita para:
   - normalizar e validar CPF, banimento, e-mail e telefone;
   - recusar o próprio CPF do dono com `USE_PARA_MIM`;
   - aplicar as regras de idade com a data informada;
   - **não consultar `usuario` pelo CPF nem pelo e-mail**.

   O resultado tem `usuarioPreVinculadoId: null` e os dados digitados.
3. `validarAntesDaTransacao` (`vinculo.service.ts:241-285`):
   - finaliza pedidos vencidos que prendam o mesmo CPF no evento;
   - verifica duplicidade por CPF;
   - verifica elegibilidade.
4. A transação segue a ordem de locks atual (`:400-478`). A checagem de duplicidade é refeita dentro dela, por CPF. A inscrição é criada com `usuarioId: null` e `usuarioPreVinculadoId: null`.
5. **Não** é criado o job `INSCRICAO_PRE_VINCULADA` para OUTRO (remove `:461-468`).
6. Uma violação de unicidade de M1 dentro da transação vira `409 INSCRICAO_EVENTO_DUPLICADA`. O tratamento entra junto do que já existe em `:479-487`.

### 7.2 Confirmação (pagamento e cortesia no checkout)

1. Dentro da transação (`payment-confirmation.service.ts:751-799`; `checkout-cortesia.service.ts:340-347`), `confirmarIdentidadeDaInscricao` devolve `usuarioId`, o pré-vinculado (fluxo "Eu") ou `null`.
   - A inscrição vai para CONFIRMADA com esse valor.
   - `cupomCodigo.usuarioId` recebe `usuarioConfirmadoId ?? pedido.compradorId`.
   - A transação nunca procura nem cria conta de terceiro.
2. Depois do commit, em `posConfirmarInscricoes` (`:432-462`) e no equivalente da cortesia, para cada inscrição confirmada:
   - a. Se `usuarioId` for nulo, chama `reivindicarInscricaoConfirmada(id, origem)`.
   - b. **E-mail ao participante**, `INSCRICAO_CONFIRMADA` para `inscricao.email`, com o mesmo dedupe de hoje:
     - com conta, vai o magic link para `/atleta/inscricoes/{id}`;
     - sem conta, vai com `requerCadastro: true`, o link `/cadastro?redirect=/atleta/inscricoes/{id}`, a opção de entrar (`/login?redirect=...`) e o texto "crie sua conta com este e-mail e o CPF {cpfMascarado}".

     A inscrição do próprio dono continua recebendo a confirmação dele.
   - c. WhatsApp e notificação in-app só quando há `usuarioId`. A checagem fica em `agendarMensagemInscricaoConfirmada`.
3. Se o pedido tiver ao menos uma inscrição confirmada com `usuarioId` diferente do `compradorId` (inclusive nulo), enfileira `PEDIDO_CONFIRMADO_RESUMO`. O resumo traz:
   - evento;
   - nome, modalidade, kit e tipo de cada participante, sem CPF nem e-mail;
   - valor pago, que é o `valor` do pagamento que confirmou o pedido, já com o acréscimo do parcelamento; em pedido de cortesia (sem pagamento) a linha "Total pago" é omitida (Pedro, 10/12/2026);
   - link para `/atleta/inscricoes`.

### 7.3 Reivindicação depois do pagamento

- **Login:** qualquer `emitirSessao` exceto o refresh, conforme a seção 6.2.
- **Completar CPF:** depois do commit em `auth.routes.ts:~690-740`, substituindo a chamada da linha 724.
- **Troca de e-mail confirmada:** depois do commit de `email-change.service.ts:54`.
- **Cadastro e Google:** cobertos pelo `emitirSessao` que já roda no fim de cada fluxo. As chamadas a `vincularCortesiasManuaisAoUsuario` dentro das transações (`auth.routes.ts:398`, `identity-policy.service.ts:134`) são removidas, e a função deixa de existir. As funções da lista fixa de eventos continuam.
- **Consequência aceita:** inscrições legadas CONFIRMADA sem `usuarioId` que casem com a regra D2 também serão vinculadas no login. Não há migração de dados.

### 7.4 Caminhos de erro

| Situação | Resultado |
|---|---|
| Conta não elegível (sem verificação, sem CPF ou CPF diferente) | Nada é vinculado. A inscrição fica com o dono. O e-mail de confirmação já foi enviado. |
| Conflito de unicidade ou erro de banco no vínculo | Log. Login, cadastro e confirmação seguem normalmente. |
| Processo cai depois do commit da confirmação | O vínculo acontece no próximo login do participante. O e-mail segue o reprocessamento atual do `EmailJob` e do worker. |

## 8. Frontend

**`VinculoStep.tsx`** (761 linhas)
- O ramo OUTRO passa a ter um formulário completo, num componente `FormularioParticipante`. A extração se justifica porque é uma responsabilidade distinta, com estado próprio, que o pai só precisa ler ao enviar.
- **Estado:** os campos ficam no `FormularioParticipante`. O pai guarda `destino` e o status de envio como união discriminada (`idle`, `enviando`, `erro`). Trocar entre EU e OUTRO recria o formulário com `key`, para nenhum dado de terceiro ir para o ramo EU.
- **Validação local:** função pura em `vinculoRegras.ts` que devolve o erro de cada campo. Tem os mesmos limites da seção 6.1 e usa `isCpfValido` do `useCpfLookup`. O backend continua decidindo.
- **Mapeamento de erros** para os campos: `CPF_INVALIDO`, `CPF_BLOQUEADO` e `INSCRICAO_EVENTO_DUPLICADA` vão para o CPF; erro de e-mail (422) vai para o e-mail; `TELEFONE_INVALIDO` vai para o telefone; erros de idade (`IDADE_MINIMA_EVENTO`, `CATEGORIA_IDADE_MINIMA`, `CATEGORIA_IDADE_MAXIMA`, `CATEGORIA_SENIOR`) vão para a data de nascimento; `AUTORIZACAO_TERCEIRO_OBRIGATORIA` vai para o checkbox. Os demais aparecem como erro geral. `USE_PARA_MIM` mantém o comportamento existente: o passo troca para "Para mim", sem mensagem (decisão do Pedro, 10/12/2026). Saem os ramos `CPF_LOOKUP_FAILED` e `PERFIL_TITULAR_INCOMPLETO`.
- **Acessibilidade:**
  - `<fieldset>`/`<legend>` e `label` associado a cada campo;
  - `required`, `type="email"`, `type="tel"`, `inputMode="numeric"` no CPF e `type="date"`;
  - `autoComplete="off"` nos dados do terceiro, para o navegador não preencher com os dados do dono;
  - erros ligados ao campo com `aria-invalid` e `aria-describedby`, e foco no primeiro campo com erro ao enviar;
  - erro geral num `aria-live="polite"`.
- **Clique repetido:** o botão fica desabilitado enquanto `enviando`. A `idempotencyKey` atual é preservada entre as tentativas da mesma submissão.
- **Texto da interface** (sem travessão): "Vamos enviar a inscrição para este e-mail. Se a pessoa criar uma conta com este e-mail e CPF, a inscrição também aparece na conta dela."
- **Custo de renderização:** sem animação. Os inputs controlados atualizam só o `FormularioParticipante`.
- **Estilo:** Tailwind com classes estáticas, mapas de lookup para variações e o cuidado já definido contra overflow horizontal no mobile.

**`atleta/inscricoes/page.tsx`**
- Passa a exibir as inscrições de terceiros sem conta que vêm da API. O aviso "esta inscrição não está em seu nome" foi retirado do card pelo Pedro (10/12/2026), de propósito. O rótulo de valor do card segue o status: "Valor pago" só em CONFIRMADA; nos demais, "Valor".
- O menu "Solicitar reembolso" (`:521`) fica oculto quando `pedidoDeOutroComprador` é verdadeiro, ou seja, para o participante vinculado que não é dono. Para o dono, nas inscrições de terceiros, continua oculto como hoje (decisão final 1).

**`atleta/inscricoes/[id]/page.tsx`**
- Usa a mesma regra de acesso da API. Não mostra ao dono se o participante tem conta.

## 9. Autorização

- **`resolverAcessoInscricao`** (`inscricoes.routes.ts:191-216`): o ramo do comprador passa a valer para qualquer status da inscrição de um pedido dele, exceto `RESERVA_EXPIRADA`, desde que não transferida. O ramo do titular continua com prioridade.
- **`/usuario/minhas`** (`:942-956`): o terceiro `OR` passa a ser
  `{ pedido: { compradorId: usuarioId }, status: { not: 'RESERVA_EXPIRADA' }, transferencias: { none: {} }, OR: [{ usuarioId: null }, { usuarioId: { not: usuarioId } }] }`.
- **`pedido-acesso.ts`:** sem mudança. O titular vê só a própria inscrição, e o comprador vê todas.
- **`PATCH /:id/concluir`:** sem mudança, continua exigindo `usuarioId`.
- **Transferir, cancelar e reembolsar:** continuam exclusivos do admin.
- **Ingresso em PDF com QR:** fica sujeito à mesma regra do `GET /:id`. Não foi verificado se existe rota própria. Se existir, o Plan aplica `resolverAcessoInscricao` a ela.

## 10. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| E-mail digitado errado entrega a inscrição a um estranho | O vínculo exige CPF igual e e-mail verificado. O e-mail de confirmação mascara o CPF e não traz a data de nascimento. A correção é feita pelo Pedro no banco. |
| Oráculo de existência de conta | A reserva não consulta contas. As respostas não variam com a conta. O dono não é avisado do vínculo. |
| Conta-sombra e contas duplicadas | A criação automática de conta é removida. Há teste confirmando que o total de usuários não muda. |
| Duplicidade de CPF por corrida | Índice M1. A violação vira 409. Há teste com requisições simultâneas. |
| Reserva vencida de outro dono bloqueando o CPF | Os pedidos vencidos com aquele CPF são finalizados antes da checagem. |
| Vínculo concorrente (dois logins, login e confirmação) | `UPDATE` condicional com `usuario_id IS NULL`, transação própria e o erro `23505` capturado. |
| Colisão com o índice `(evento_id, usuario_id)` | `NOT EXISTS` mais captura do erro. O índice M1 torna o caso praticamente impossível. |
| Login mais lento | Um `UPDATE` indexado por CPF (`inscricoes_cpf_idx`), e só quando a conta tem e-mail verificado e CPF. |
| Lista do dono omitindo inscrições sem conta | Filtro corrigido e teste que falharia com o código atual. |
| Legado com CPF duplicado ou fora do formato | Script de verificação antes da M1, com as ocorrências resolvidas pelo Pedro. |
| Cupom de usuários selecionados (`cupom-validacao.service.ts:303-310`) | Participante sem conta não é elegível. É o comportamento esperado, porque a elegibilidade é por conta. |
| Regra de WhatsApp aplicada em `agendarMensagemInscricaoConfirmada` | Também deixa de enviar WhatsApp nas cortesias sem conta do admin-create e do PDV (veja Suposições). |

**LGPD**
- O dono informa dados de terceiro e continua vendo esses dados.
- O participante vinculado vê só a própria inscrição, sem pagamento.
- Os logs registram só IDs e origem, sem CPF nem e-mail.
- O job do resumo guarda só o `pedidoId`.

## 11. Estratégia de testes

**Integração com banco real**, no padrão de `tipos-inscricao/__tests__/vincular.integration.test.ts`. Os testes que dependem de OUTRO por conta (`inscricao-economica.integration.test.ts:216-217`, `pedido-acesso.fixtures.ts`) são atualizados.

1. **OUTRO sem conta, com todos os campos:** 201; `usuarioId` e `usuarioPreVinculadoId` nulos; dados gravados; nenhum job `INSCRICAO_PRE_VINCULADA`.
2. **Cada campo ausente ou inválido:** erro com o código certo; cota e estoque sem alteração.
3. **OUTRO com e-mail e CPF de conta existente:** resposta com o mesmo formato e status de quem não tem conta; sem pré-vínculo.
4. **`USE_PARA_MIM`:** devolvido quando o CPF é o do dono. Mesmo e-mail do dono com CPF diferente devolve 201.
5. **Duplicidade por CPF:** 409. Mesmo e-mail com CPFs diferentes no evento: 201 nas duas.
6. **Concorrência:** N vínculos simultâneos do mesmo CPF por donos diferentes resultam em 1 sucesso e N-1 respostas 409, com cota e estoque coerentes.
7. **Reserva vencida de outro dono com o mesmo CPF:** é finalizada e o novo vínculo é aceito.
8. **Confirmação sem conta:** inscrição CONFIRMADA com `usuarioId` nulo; total de usuários inalterado; e-mail com `requerCadastro` e `cpfMascarado`; nenhum WhatsApp; resumo enviado ao dono uma única vez.
9. **Confirmação com conta elegível:** vínculo depois do commit; e-mail com magic link.
10. **Contas não elegíveis não recebem vínculo:** e-mail não verificado, CPF diferente, CPF nulo, conta bloqueada.
11. **Login:** vincula inscrições CONFIRMADA; não vincula pendentes nem canceladas; o refresh não dispara o vínculo. Cobre senha, magic link e cadastro com Google.
12. **Idempotência:** dois logins simultâneos geram um único vínculo; uma nova execução retorna `[]`.
13. **Conflito:** usuário que já tem inscrição ativa no evento não recebe o vínculo; o log é registrado e o login responde 200.
14. **Falha simulada no serviço:** login, cadastro e confirmação concluem normalmente.
15. **Completar CPF e confirmar troca de e-mail** disparam o vínculo.
16. **Cortesia sem conta da lista fixa** é vinculada pelo serviço novo (adaptando `cortesia-manual.service.test.ts`).
17. **`/usuario/minhas`:** o dono vê inscrições de terceiros sem conta (este teste falha com o código atual), pendentes e canceladas do pedido dele; não vê as transferidas.
18. **Autorização:**
    - o participante vinculado acessa `GET /:id` sem pagamento e não vê as outras inscrições do pedido;
    - o dono acessa;
    - um terceiro qualquer recebe 403;
    - só o titular consegue concluir.
19. **M1:** o script detecta duplicatas; o índice impede uma segunda inscrição ativa do mesmo CPF e permite depois que a primeira vira CANCELADA.

**Frontend** (Testing Library):
- erros em cada campo obrigatório, com `aria-invalid` e foco no primeiro erro;
- erros do backend aparecendo nos campos certos;
- clique duplo gera uma única requisição;
- alternar entre EU e OUTRO não leva dados de um ramo para o outro;
- a lista mostra a inscrição de terceiro sem conta;
- o menu de reembolso fica oculto para quem não é dono.

## 12. Critérios de aceitação

1. Um dono logado inscreve uma pessoa sem conta preenchendo todos os campos e marcando o checkbox de autorização. Sem algum campo ou sem o checkbox, a inscrição é recusada no frontend e no backend; com ele, o aceite fica registrado com data e hora.
2. Nenhuma resposta da reserva permite deduzir se existe conta com aquele e-mail ou CPF.
3. Confirmar um pagamento nunca cria `Usuario`.
4. O participante recebe o e-mail de confirmação no endereço digitado. Sem conta, o e-mail traz o cadastro e o login com o CPF mascarado. Com conta elegível, traz o magic link.
5. Uma conta com e-mail verificado e CPF iguais passa a ver a inscrição depois da confirmação ou do próximo login. Uma conta sem essas condições não vê.
6. O dono vê em "Minhas inscrições" todas as inscrições dos pedidos dele, inclusive as de quem não tem conta. O pagamento só aparece para ele.
7. O participante sem conta não recebe WhatsApp nem notificação in-app.
8. O dono recebe um único resumo por pedido que tenha ao menos uma pessoa além dele.
9. Nenhuma falha de vínculo impede login, cadastro ou confirmação.
10. O banco impede duas inscrições ativas com o mesmo CPF no mesmo evento.
11. As cortesias sem conta da lista fixa continuam funcionando e são vinculadas pelo serviço novo.
12. Os testes da seção 11 passam, junto com os testes, o lint e o typecheck já existentes.

## 13. ADR sugerido: identidade do participante

- **Contexto:** a conta-sombra criada pelo e-mail do checkout gerou três casos de contas duplicadas com CPF preso na conta errada. O fluxo "Outra pessoa" exigia conta e expunha um oráculo de CPF.
- **Decisão:** os dados do participante ficam na `Inscricao`. O vínculo com a conta acontece depois, por reivindicação, quando e-mail verificado e CPF coincidem. O CPF passa a ser único por evento no banco.
- **Alternativas:** tabela `Participante`, conta-sombra e vínculo só por e-mail, todas descartadas na seção 3.
- **Consequências:**
  - inscrições podem ficar sem conta por tempo indefinido;
  - o vínculo depende de login ou de correção manual;
  - o login passa a executar um `UPDATE` indexado;
  - a cópia dos dados na inscrição não acompanha o perfil.

## Suposições

- "Qualquer outro campo que o tipo ou evento peça" corresponde a medidas, termo e comprovação. Endereço completo não é coletado, porque `Inscricao` não tem colunas de endereço; cidade e UF são obrigatórios.
- Só inscrições CONFIRMADA são vinculadas. Pendentes são resolvidas na confirmação; canceladas, expiradas e reembolsadas ficam com o dono.
- A checagem de WhatsApp fica num único ponto, `agendarMensagemInscricaoConfirmada`. Com isso, as cortesias sem conta do admin-create e do PDV também deixam de receber WhatsApp.
- O e-mail de decisão da comprovação de meia continua indo para `inscricao.email` (`meia-entrada.routes.ts:172`).
- O texto novo do template `requerCadastro` vale também para as cortesias do admin-create.

## Decisões finais do Pedro (09/12/2026)

1. "Solicitar reembolso" continua **oculto** para o dono nas inscrições de terceiros do pedido dele. O reembolso delas segue pelo admin.
2. **Checkbox obrigatório de autorização (LGPD)** no formulário "Outra pessoa": o dono declara que tem autorização para informar os dados do participante. Ver RN12.

## Fora do escopo / Recomendações separadas

- Remover `/enriquecimento/cpf-conta` (achado da auditoria LGPD).
- Fundir as contas-sombra antigas.
- Tela de correção de e-mail ou CPF da inscrição.
- `CHECK` de formato de CPF em `inscricoes`, depois do saneamento do legado.
- Atualizar a memória `contas-duplicadas-email-checkout`, que ainda cita `BeneficiarioStep.tsx`, hoje `VinculoStep.tsx`.
