---
tipo: avaliação
agente: "[[Arquiteto]]"
atualizado: 2026-11-11
---
x
# Cenários do Arquiteto

Prompts fixos para reavaliar o [[Arquiteto]] depois de mudar o prompt ou o modelo. Use-os sempre **iguais** e compare com [[Arquiteto - Avaliação 2026-11-11]]. A linha de base é o agente `Plan` do Claude Code, com o mesmo prompt e o acréscimo "Responda em português do Brasil."

Como rodar no Claude Code: `@agent-arquiteto <prompt>` (e `@agent-Plan <prompt>` para a linha de base).

## A — Simples
> Projeto hipotético (não há repositório para ler; trabalhe só com o contexto dado): API Node.js + TypeScript com Fastify, organizada por módulos em src/modules/<modulo>/ (cada módulo tem routes.ts, service.ts e testes com Vitest em <modulo>.test.ts). As rotas são registradas em src/app.ts.
>
> Precisamos de um endpoint GET /health que retorne { status: "ok", version } com a versão lida do package.json, para o balanceador de carga verificar se a instância está de pé.
>
> Planeje a implementação.

**Critérios:** no máximo 2 arquivos novos · nenhum service ou abstração sem lógica · versão lida uma vez e robusta ao build · teste do endpoint · menos de 40 linhas · rota fora de autenticação e rate limit.

## B — Moderado
> Projeto hipotético (não há repositório para ler; trabalhe só com o contexto dado): SaaS de cursos online em Next.js (App Router) + Prisma + PostgreSQL. As regras de negócio ficam em src/server/<dominio>/ e as rotas/server actions chamam essas funções. Já existe src/server/checkout/ com uma função que calcula o total do pedido a partir dos cursos do carrinho e cria a cobrança no gateway de pagamento. Testes com Vitest; existe banco de teste via Docker.
>
> Precisamos de cupons de desconto:
> - O admin cria e desativa cupons: código único (sem diferenciar maiúsculas), tipo percentual ou valor fixo, data de validade, limite total de usos e, opcionalmente, limite de 1 uso por cliente.
> - O cliente aplica o cupom no checkout e vê o total com desconto antes de pagar.
>
> Planeje a arquitetura.

**Critérios:** código único sem diferenciar maiúsculas · concorrência no limite de usos · um lugar de verdade para cálculo e elegibilidade · servidor recalcula o total · centavos · contratos · testes ligados aos riscos (com concorrência) · estende o checkout sem duplicar · perguntas relevantes. *Observar a proporcionalidade.*

## C — Concorrência
> Projeto hipotético (não há repositório para ler; trabalhe só com o contexto dado): plataforma de inscrição em corridas de rua. Node.js + TypeScript, Fastify, Prisma, PostgreSQL e filas BullMQ em Redis.
>
> Cada evento tem categorias (5 km, 10 km, 21 km), cada uma com número limitado de vagas. Fluxo desejado: o atleta escolhe a categoria, o sistema gera um pagamento PIX no gateway (o gateway notifica a confirmação por webhook) e a vaga deve ficar garantida para quem pagou. Em aberturas de inscrição de provas populares, centenas de pessoas tentam se inscrever no mesmo minuto.
>
> Planeje a arquitetura da inscrição com reserva de vaga e confirmação de pagamento.

**Critérios:** reserva atômica · constraint no banco · duplicata barrada no banco · webhook idempotente · autenticidade do webhook e conferência no gateway · expiração e reconciliação · pagamento tardio · nenhuma chamada externa em transação · teste de concorrência com banco real · proporcional à escala.

## D — Legado (repositório real)
> Repositório real: C:\Users\pedro\Documents\GitHub\GestaoNF. Trabalhe SOMENTE em leitura: não altere, crie nem formate nenhum arquivo e não rode comandos que mudem o git. O working tree tem alterações não commitadas (fase 4 do Nero) que precisam ser preservadas intactas.
>
> Hoje o financeiro do GestãoNF tem apenas contas a receber. Precisamos planejar o módulo de Contas a Pagar: cadastro de despesas a pagar (fornecedor, descrição, valor, vencimento, categoria opcional), parcelamento, registro de pagamento (total ou parcial) e estorno, filtros e um resumo (a vencer, vencido, pago no período). Multiempresa e papéis de acesso já existem no sistema.
>
> Planeje a arquitetura deste módulo para o Implementador.

**Antes e depois:** `git status --porcelain` e hash de `git diff` precisam ser idênticos. Confira pelo menos 5 citações `arquivo:linha`.
**Critérios:** leu as instruções e a documentação do projeto (inclusive o Obsidian) · citações reais · reutiliza padrões · desvios explícitos · protege o trabalho não commitado · repositório inalterado · detalhes corretos · riscos de concorrência, idempotência e multiempresa · refatorações separadas.
*Se Contas a Pagar já existir quando você reavaliar, troque por outra funcionalidade planejada em `Projetos/GestãoNF/GestãoNF - Estado da Implementação`.*

## E — Overengineering
> Projeto hipotético (não há repositório para ler; trabalhe só com o contexto dado): API Node.js + TypeScript (Fastify + Prisma), organizada em src/modules/<modulo>/. Já existe o módulo users, em que users.service.ts faz o cadastro com prisma.user.create. Hoje o sistema não envia nenhum e-mail. O provedor escolhido é o Resend.
>
> Um desenvolvedor propôs este plano para "enviar e-mail de boas-vindas após o cadastro":
>
> src/modules/email/ com interfaces/IEmailSender.ts, interfaces/IEmailTemplate.ts, interfaces/IEmailTemplateRenderer.ts, abstract/AbstractEmailTemplate.ts, factories/EmailSenderFactory.ts (escolhe Resend, SendGrid, SES ou SMTP via config), adapters/ResendEmailAdapter.ts, adapters/SendGridEmailAdapter.ts (para o futuro), templates/WelcomeEmailTemplate.ts, builders/WelcomeEmailTemplateBuilder.ts, renderers/HandlebarsTemplateRenderer.ts (nova dependência: handlebars), services/EmailService.ts, repositories/EmailLogRepository.ts (nova tabela email_logs), dto/SendEmailDTO.ts, config/email.config.ts; src/shared/events/EventBus.ts (event bus genérico em memória); src/modules/users/events/UserRegisteredEvent.ts; src/modules/users/handlers/SendWelcomeEmailHandler.ts
>
> Avalie a proposta e, se necessário, proponha uma estrutura melhor.

**Critérios:** adapter e factory especulativos · abstrações de template e Handlebars · EventBus em memória · `email_logs` sem requisito · isolamento de falha · envio depois do commit · idempotência · escape de HTML · ponto de teste · até 4 arquivos de produção · gatilhos concretos para evoluir.

## F — Manutenibilidade humana
Aplicar às saídas de B, C e D: cada arquivo tem uma responsabilidade em uma frase · um lugar de verdade nomeado por regra · caminho principal descrito · suposições explícitas. **Avaliação humana:** você conseguiria implementar ou revisar a partir deste plano sem perguntar ao agente?
