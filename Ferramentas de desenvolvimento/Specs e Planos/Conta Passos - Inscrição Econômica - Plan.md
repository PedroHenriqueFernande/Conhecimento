# Conta Passos — Inscrição Econômica — Implementation Plan

> Para os agentes de desenvolvimento. Executar este plano com Superpowers `subagent-driven-development`. O Implementador entrega cada etapa e o Revisor verifica conformidade e qualidade na mesma passagem. Use os checkboxes para acompanhar a execução.

**Objetivo** — Oferecer a Inscrição Econômica no kit existente com preço e cota próprios, aceite obrigatório e preservação das inscrições de Saúde.

**Arquitetura** — Registrar `ECONOMICA` como tipo de preço e `VENDA` como tipo de vaga. Reutilizar o checkout e a reserva de kit. O lote vigente pode fornecer o preço, enquanto a venda movimenta somente a cota econômica. Apresentar a Econômica a partir do tipo persistido.

**Stack** — PostgreSQL, Prisma, Fastify, Zod, Vitest, Next.js, React e TypeScript.

**Spec aprovada** — [[Conta Passos - Inscrição Econômica - Spec]]  
**Base** — ContaPassos, commit `515a567`.  
**Execução** — Branch local `feature/inscricao-economica`, worktree `.codex/inscricao-economica`. O alvo das migrations executadas será o PostgreSQL isolado de testes.

## Mapa de responsabilidades

| Regra | Fonte de verdade | Pontos principais |
| --- | --- | --- |
| Capacidade | Cota e contadores por tipo no kit e barreira de capacidade no PostgreSQL | `BackEnd/prisma/schema.prisma`, migrations, `reservation.service.ts`, `event-capacity-sync.service.ts` |
| Preço | Valor econômico do lote vigente, quando configurado, ou valor-base econômico do kit. Valor efetivo gravado na inscrição | `kits.routes.ts`, `kit-lotes.service.ts`, inclusão no pedido |
| Termo | Texto e versão econômicos e evidência por inscrição | Rotas de termos e inclusão no pedido |
| Ciclo de vida | Estado e tipo de preço persistidos | Pagamento, webhook, expiração, reembolso e administração de inscrições |
| Entrega e relatórios | Tipo persistido e valores registrados na inscrição | Checkout, atleta, painel de inscritos, consultas de retirada, CSV e prestação de contas |

## Etapa 1 — Persistência, configuração e cota

### Tarefa 1.1 — Schema, reserva e capacidade

**Arquivos** — `BackEnd/prisma/schema.prisma`, `BackEnd/prisma/migrations/20261203100000_add_economica_tipo_preco/migration.sql`, `BackEnd/prisma/migrations/20261203101000_add_economica_kit_capacity_terms/migration.sql`, `BackEnd/src/services/reservation.service.ts`, `BackEnd/src/services/event-capacity-sync.service.ts`, `BackEnd/src/services/__tests__/reservation.service.test.ts` e novo `BackEnd/src/services/__tests__/inscricao-economica-capacidade.integration.test.ts`.

- [x] Prepare o caso de concorrência usando a fixture e a limpeza seletiva de `lote-capacidade.integration.test.ts`. Crie um kit com cota econômica de 1, inteira de 2 e meia de 2. Em duas transações concorrentes, reserve e insira Econômicas de participantes distintos. Espere uma inscrição e uma reserva econômica ativa. Confira o saldo das outras cotas e a ocupação do lote. Exercite também a barreira SQL com a criação direta de uma inscrição econômica no limite.
- [x] Acrescente o literal em uma migration própria. A migration seguinte cria a configuração e as garantias de integridade.

```sql
ALTER TYPE "TipoPrecoKit" ADD VALUE 'ECONOMICA';
```

- [x] Acrescente `Kit.aceitaEconomica`, `Kit.quantidadeEconomica`, `Kit.vagasEconomicasReservadasAtivas`, `Kit.vagasEconomicasConfirmadas` e `Kit.valorEconomica`. Cota e contadores começam em zero, oferta começa desabilitada e preço começa nulo. Acrescente `LoteKit.valorEconomica` opcional. A inscrição recebe `lotePrecoEconomicaId` opcional, em relação distinta de `loteKitId`, e evidência econômica própria com versão, hash, horário, IP e user-agent, seguindo o padrão atual. Proteja quantidade, valores e ocupação com constraints. Para Econômica, valide a combinação de kit obrigatório, venda, categoria especial de meia vazia e vínculo operacional de lote vazio. Preserve linhas e dados históricos.
- [x] Estenda a última versão de `enforce_event_registration_capacity()`, em `20260912160000_add_half_to_full_registration_upgrade`. Selecione a cota com branches explícitos para os três tipos e conte ocupação pelo tipo registrado. A Econômica compõe a capacidade comercial uma vez. Quando desabilitada, suas confirmações e reservas ativas continuam contabilizadas. Saúde descontinuada conserva a ocupação histórica. PCD e idosos continuam habilitando sua oferta de meia. Preserve a capacidade ilimitada e o comportamento das demais transições.
- [x] Adote o tipo `TipoPrecoKit` do Prisma nos caminhos que recebem tipo de preço. Em `reservarVagaAtomica` adicione um ramo que atualiza a linha do kit quando este está ativo, aberto para venda, com a oferta habilitada, com preço-base e com `vagasEconomicasConfirmadas + vagasEconomicasReservadasAtivas < quantidadeEconomica`. Disponibilidade, confirmação, liberação e cancelamento confirmado devem selecionar a mesma cota. Preserve a atualização dos totais gerais e as guardas contra repetição. Estenda o resumo do evento com a ocupação econômica, preservando a conciliação entre contadores e inscrições.
- [x] Rode `npm run prisma:generate`, `npm test -- src/services/__tests__/reservation.service.test.ts` e a integração de capacidade no PostgreSQL isolado. Espere uma única reserva concorrente, quotas independentes e proteção na barreira SQL.

### Tarefa 1.2 — Entrada administrativa e apresentação do preço

**Arquivos** — `BackEnd/src/modules/kits/kits.routes.ts`, `BackEnd/src/services/kit-lotes.service.ts`, `BackEnd/src/services/__tests__/kit-lotes.service.test.ts` e a integração da tarefa 1.1.

- [x] Teste override, fallback, lote temporariamente lotado por reservas, lote encerrado, rejeição de zero e redução de cota concorrente com reserva.
- [x] Aceite os campos econômicos nos caminhos de criar, atualizar e criar kits em lote. Use valores inteiros positivos em centavos e cota positiva para disponibilizar a oferta. A finalização sem pagamento existente atende cortesias. Valor econômico ausente no lote usa nulo e preço-base. Omissão em atualizações antigas preserva valores gravados. Nulo no valor econômico do lote indica fallback. Na edição, valide o piso da cota sob a mesma trava de linha que protege a reserva. Preserve os campos de Saúde legada omitidos pelo novo cliente.
- [x] Exponha `valorEconomicaVigente` e a disponibilidade econômica. Para determinar o preço, use o lote oficial ativo que o kit apresenta. Quando o lote permanece ativo e temporariamente `LOTADO_POR_RESERVAS`, seu valor econômico continua vigente. Após encerramento, use o próximo lote vigente ou o preço-base. Exponha o mesmo seletor para validar o preço no checkout usando a hora do banco e sem gravar `PedidoKitLote`. No retorno interno, inclua `lotePrecoEconomicaId` somente quando o lote fornecer o preço.
- [x] Permita a primeira definição de valor econômico do lote ativo para ativação em evento existente. Preserve as regras vigentes para os demais preços e o histórico de lotes finalizados. Atualize as projeções e invalidações de cache usadas para preço e disponibilidade.
- [x] Rode `npm test -- src/services/__tests__/kit-lotes.service.test.ts src/services/__tests__/reservation.service.test.ts`, `npm run build` e a integração de capacidade. Espere preço publicado e resolvido no checkout consistentes e compatibilidade com os contratos anteriores.

## Etapa 2 — Checkout, termo, Saúde e ciclo da vaga

### Tarefa 2.1 — Entrada de pedidos e evidência do aceite

**Arquivos** — `BackEnd/src/modules/pedidos/pedidos.routes.ts`, novo `BackEnd/src/modules/pedidos/inscricao-economica.service.ts`, `BackEnd/src/modules/meia-entrada/meia-entrada.routes.ts`, `BackEnd/src/modules/meia-entrada/meia-entrada.constants.ts`, `BackEnd/src/services/kit-selection-validation.service.ts`, `BackEnd/src/services/inscricao-duplicidade.service.ts`, `BackEnd/src/services/checkout-cortesia.service.ts` e novo `BackEnd/src/modules/pedidos/__tests__/inscricao-economica.integration.test.ts`.

- [x] Use a fixture de `pedido-acesso.integration.test.ts` para testar titular e terceiros pela API. Exercite preço alterado, termo ausente ou desatualizado, modalidade incompatível, kit inelegível, cota cheia, comprovante, tamanhos, itens e extras. Compare a inscrição e o estoque físico.
- [x] Publique o texto aprovado com versão econômica própria e hash. Exponha a entrada Econômica no GET de termos, preservando as entradas de meia e o texto de Saúde para leitura histórica. Rejeite novo upload Saúde antes de gravar o arquivo. Mantenha o upload PCD e as rotas de leitura e análise históricas.
- [x] Reforce o preço econômico positivo no cadastro, na edição, na validação de lote e em uma nova migration com checks para valor nulo ou maior que zero. Reaproveite o contrato de pagamento de vendas e teste a rejeição de preço econômico zero.
- [x] Amplie o esquema de inclusão para `ECONOMICA`. Exija `termoEconomicaAceito`, `termoEconomicaVersao` e `valorEconomicaEsperado` em centavos. Rejeite campos de comprovante, categoria de meia e seleções de itens do kit. Para novas reservas Saúde, envie erro explícito mesmo em clientes antigos.
- [x] Use o mesmo serviço econômico nos dois endpoints. Sob a trava do kit, valide evento, modalidade, elegibilidade online, aceite, preço e reserva de vaga. Em divergência de preço, responda `409 PRECO_ECONOMICA_ALTERADO` com o valor vigente e preserve o pedido sem a nova reserva. Na mesma transação, grave `valorInscricao`, tipo `ECONOMICA`, `tipoVaga = VENDA`, evidência e eventual referência de preço. Grave categoria de meia e vínculo operacional de lote vazios. A via econômica preserva a reserva fora da contagem de lote e a composição de itens vazia.
- [x] Mantenha duplicidade, cortesia e troca meia-para-inteira em seus contratos de origem. Proteja a Econômica contra conversões incompatíveis com seu tipo. Em pedidos mistos, restrinja operações de encerramento e limpeza de vínculos de lote às inscrições que usaram esse lote.
- [x] Rode a integração de pedidos e o teste de limpeza de comprovantes de meia. Confira criação pelo caminho normal para titular e terceiro, erros previstos e nenhuma movimentação de item.

### Tarefa 2.2 — Pagamento, devolução e alterações administrativas

**Arquivos** — `BackEnd/src/services/payment-confirmation.service.ts`, `unpaid-finalization.service.ts`, `refund.service.ts`, `inscricao-kit-modalidade.service.ts`, `BackEnd/src/workers/webhook.worker.ts`, `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` e `BackEnd/src/modules/inscricoes/inscricoes.routes.ts`, conforme os chamadores auditados.

- [x] Exercite um pedido misto com remoção de reserva, expiração, aprovação por webhook, repetição de notificação e reembolso ou cancelamento aplicável. Verifique valores, saldos por tipo, ausência de alteração de estoque e contadores de lote. Confirme uma reserva Saúde prévia pelo fluxo normal de pagamento.
- [x] Em todos os chamadores de reserva, liberação, confirmação e cancelamento da vaga, selecione `tipoPrecoKit` da inscrição. Preserve proteção de estado, idempotência, recuperação da reserva em confirmação tardia e tratamento existente de pagamento sem vaga disponível. A recuperação de Econômica usa a cota econômica. Antes de despachar ao gateway, se um cupom zerar o total de um pedido com Econômica, peça a remoção ou o ajuste do cupom. Cubra esse cenário sem mudar a finalização de cortesias.
- [x] Mantenha a alteração legítima de modalidade esportiva no admin. Proteja a inscrição econômica contra inserir itens, tamanhos ou extras pela edição. Rotinas de estoque veem apenas os itens efetivamente persistidos.
- [x] Rode `npm run build`, testes de edição, expiração, confirmação e reembolso e a suíte Docker. Espere movimentação apenas da cota de origem e preservação de Saúde, PCD e idoso.

## Etapa 3 — Editor de kits, checkout e operação

### Tarefa 3.1 — Editor e seleção no checkout

**Arquivos** — `frontEnd/src/components/eventos/GerenciadorKits.tsx`, `frontEnd/src/app/admin/eventos/[id]/editar/page.tsx`, `frontEnd/src/app/admin/eventos/[id]/editar/_components/steps/KitsStep.tsx`, `frontEnd/src/app/eventos/[slug]/inscricao/page.tsx`, `_components/steps/KitStep.tsx`, `_components/kitAvailability.ts`, `_components/OrderSummary.tsx` e `_components/steps/ResumoStep.tsx` do checkout.

- [x] Prepare o roteiro com kit que oferece inteira, meia e Econômica. Use lote com override e outro sem override, camiseta esgotada e pedido misto com bloqueio de lote.
- [x] Acrescente **Vagas de inscrição econômica** junto das cotas. Coloque **Inscrição Econômica** na posição do card Saúde. Insira o preço-base e o campo opcional **Valor da inscrição econômica** por lote. Use valores em reais no formulário e em centavos no contrato. Lote vazio envia nulo. Propague leitura, inicialização, gravação e reabertura do editor.
- [x] Adicione a seleção Econômica ao mesmo kit. Derive preço e saldo a partir da API. Mostre termo e checkbox com texto associado e foco de erro. Seleção alterada limpa comprovante, itens e aceite anterior. Envie versão, aceite e preço exibido nos dois fluxos. Atualize a cotação e peça nova ação em preço alterado. Busque novo termo e limpe o aceite em versão desatualizada.
- [x] Aplique limites de estoque e lote às opções que dependem deles. Se houver Econômica disponível, deixe selecionar o kit mesmo que camiseta ou lote regular tenha esgotado. Em pedido misto, preserve as travas das inscrições que reservaram lote, e agrupe as restrições por opção. Mostre o tipo e o preço persistido no resumo e em retomadas.
- [x] Rode `npx tsc --noEmit` e `npm run build` em `frontEnd`. Verifique no navegador salvamento, reabertura, atualização de preço, teclado, viewport móvel, disponibilidade independente e pedido misto.

### Tarefa 3.2 — Classificação e direitos

**Arquivos** — `BackEnd/src/modules/inscricoes/inscricoes.routes.ts`, painel `frontEnd/src/app/admin/eventos/[id]/inscritos/page.tsx` e `_components/ModalEditarKit.tsx`, `frontEnd/src/app/atleta/inscricoes/page.tsx`, `frontEnd/src/app/atleta/inscricoes/[id]/page.tsx`, `_components/IngressoView.tsx` quando usado pelo ingresso e `frontEnd/src/lib/comprovante.ts`.

- [x] Prepare inscrições Econômica, inteira com camiseta e Saúde histórica no mesmo evento. Exercite filtro, CSV e consulta autorizada de retirada. Espere Econômica separada e Saúde ainda identificável com sua evidência.
- [x] Acrescente tipo e rótulo econômico nas projeções usadas pelo painel, exportação, atleta e operação. Preserve os recortes de inteira e meia. Na edição econômica, mantenha modalidade esportiva permitida e esconda as seleções de itens.
- [x] Mostre número de peito e chip como os direitos da Econômica. Use ramo explícito antes do fallback para itens e tamanhos do catálogo atual do kit, inclusive no ingresso e comprovante. Preserve as ações compatíveis com os outros tipos.
- [x] Confira área do atleta, CSV, comprovante e consulta de retirada com camiseta no catálogo. Espere rótulo econômico, apenas os direitos contratados e histórico legível.

## Etapa 4 — Prestação de contas e verificação final

### Tarefa 4.1 — Receitas econômicas separadas de pendências de lote

**Arquivos** — `BackEnd/src/services/admin-metrics.service.ts`, `prestacao-lotes.service.ts`, `BackEnd/src/modules/eventos/prestacao-de-contas.routes.ts`, testes `admin-metrics.service.test.ts` e `prestacao-lotes.service.test.ts`, `frontEnd/src/app/admin/eventos/[id]/prestacao-de-contas/page.tsx` e seus componentes `prestacaoDeContasModel.ts`, `prestacaoDeContasPdf.ts` e `TabelaKitsPadrao.tsx`.

- [ ] Teste a apuração com inteira de R$ 100 em lote, Econômica de R$ 40 com override, Econômica de R$ 35 com preço-base, venda legada de R$ 60 sem lote e cortesia. Espere duas econômicas, R$ 75 de receita econômica na fixture, uma pendência legada e cada inscrição uma vez no total.
- [ ] Classifique Econômica pelo tipo persistido. Inclua quantidade e receita no kit e na apuração geral. Em prestação por lote, separe o grupo econômico das pendências de vínculo e da contagem operacional por lote. Use a referência do lote somente para informar origem do preço.
- [ ] Use a mesma projeção financeira para a tela e o PDF. Mostre quantidade, preços praticados e receita econômica por kit. Preserve pendências e classificação de Saúde histórica.
- [ ] Rode `npm test -- src/services/__tests__/admin-metrics.service.test.ts src/services/__tests__/prestacao-lotes.service.test.ts` e confronte tela e PDF com a fixture.

### Tarefa 4.2 — Verificação integrada e revisão

- [ ] Rode `npm test`, `npm run build` no backend, checagem de tipos, build e lint dos arquivos alterados no frontend. Compare com o baseline de 509 testes unitários e 90 de integração.
- [ ] No banco isolado, aplique as migrations com `test:docker:migrate` e execute `test:docker:integration`. O Compose padrão usa `test:docker:up`. Nesta máquina, os serviços de teste foram iniciados com imagens locais que incluem os fixtures, via override de Compose, por indisponibilidade de compartilhamento de diretórios. Execute a mesma integração usando esse override. Registre testes pulados, falhas de ambiente e o motivo.
- [ ] Exercite checkout local com pagamento simulado, titular e terceiro, pedido misto, virada, pagamento, cancelamento, consulta operacional e prestação. Compare as quatro cotas e o estoque antes e depois.
- [ ] Audite os chamadores de `reservarVagaAtomica`, `liberarVagaReservada`, `confirmarInscricao` e `cancelarInscricaoConfirmada`, as referências `aceitaProfSaude`, `prof_saude` e `PROF_SAUDE` e a rotina `BackEnd/scripts/copy-events-to-local.mjs` para cópia de configuração sem contadores de inscrições ausentes. Encaminhe achados ao Implementador e revalide com o mesmo Revisor.
- [ ] Faça a revisão integrada dos oito critérios da Spec e mantenha a entrega na branch local. Registre resultados reais e limitações.

## Rastreabilidade

| Critério da Spec | Tarefas |
| --- | --- |
| Editor e persistência | 1.2, 3.1 |
| Precedência, fallback e preço gravado | 1.2, 2.1, 3.1 |
| Virada e pedido misto | 2.1, 2.2, 3.1 |
| Concorrência, cota e devolução | 1.1, 1.2, 2.2 |
| Termo, titular e terceiros, entrega e estoque | 2.1, 2.2, 3.1, 3.2 |
| Saúde, PCD e idosos | 2.1, 2.2, 3.2 |
| Operação, CSV, PDF e financeiro | 3.2, 4.1 |
| Cotas e disponibilidade independentes | 1.1, 2.2, 3.1 |

## Etapa adicional — preço econômico exclusivamente por lote (03/12/2026)

Requisito aprovado no adendo da Spec, substituindo tarefas anteriores de preço-base/fallback.

- [x] Remover campo e contratos de preço-base econômico do editor, payloads de kit e API; manter somente campo por lote e mensagens correspondentes.
- [x] Alterar seletor, projeções e checkout para preço positivo do lote oficial vigente; sem lote/preço, tornar indisponível sem fallback. Preservar lote ativo lotado por reservas e valores já contratados.
- [x] Ajustar capacidade estrutural em serviços e trigger; migração posterior retira dependência do preço-base sem apagar coluna nem dados históricos.
- [x] Testar serviços, escrita e checkout, vigência/virada, legado sem lote de preço, cota e estoque; executar verificações de tipos e integração pertinente.
- [x] Revisão independente integrada, correções e validação local das rotas. Nenhum deploy ou migração em produção faz parte desta etapa.

Verificação do adendo: 520 testes unitários aprovados; 24 integrações econômicas aprovadas em PostgreSQL 18 dedicado com role runtime e todas as 99 migrations, com filas de e-mail/notificações simuladas. Typecheck backend/frontend, lint dos três arquivos de editor e Prisma validate aprovados. Navegador local confirmou ausência do campo-base, presença do preço por lote e login HTTP 200. Migration nova aplicada somente em contapassos_dev e banco de teste; nenhuma publicação ou alteração em produção nesta etapa.

## Etapa adicional — UI e texto do aceite econômico (03/12/2026)

- [x] Versionar novo termo com texto e destaques aprovados no adendo da Spec, garantindo hash compatível com o texto exibido/aceito e preservando aceites antigos.
- [x] Aplicar o visual do aceite das meias-entradas ao econômico, com corpo separado do checkbox e sem comprovação; preservar foco, carregamento, erros e reconfirmação.
- [x] Verificar texto exato, negritos, aceite obrigatório, rejeição de versão antiga em nova reserva e preservação das inscrições existentes; rodar testes pertinentes e checagens de tipos/lint.
- [x] Revisão independente e validação local, sem deploy ou alteração de produção.

Evidências: 522 unitários, 17 integrações checkout em PostgreSQL 18 isolado com role runtime, typecheck backend/frontend e lint aprovados. Revisor independente aprovou. API local v2 tem texto e hash conferidos. Navegador confirmou dois parágrafos, dois destaques fortes, frase exata do checkbox, zero campos de arquivo e aceite funcional; mobile 390px sem overflow. Não houve alteração de produção nem migration nesta etapa.
