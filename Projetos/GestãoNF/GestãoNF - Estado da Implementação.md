---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
base: commit e13cf61 + working tree de 11/11/2026
---

# Estado da implementação

Legenda: **Implementado** = existe e é verificável no código. **Parcial** = iniciado, com partes faltando. **Planejado** = só em documentação. **Divergência** = intenção documentada difere do código. **Não verificado** = não foi possível confirmar.

A análise leu código, schema, configurações e documentação. Testes não foram executados nesta análise, e as telas não foram abertas no navegador: "implementado" significa presente no código, não validado em uso.

## Matriz por funcionalidade

| Área | Funcionalidade | Situação |
|---|---|---|
| Acesso | Cadastro, login, refresh, logout com cookies ou tokens | Implementado |
| Acesso | Recuperação de senha por link, verificação de e-mail por código, troca de senha, rate limit no login | Implementado (09/12/2026) |
| Acesso | Login social, 2FA | Planejado/ausente |
| Acesso | Permissões granulares por chave (`packages/permissions`) e edição de acesso do membro (`PUT users/:id/access`) | Implementado (09/12/2026) |
| Acesso | RLS no PostgreSQL | Em desenho (09/12/2026); hoje o isolamento é feito na aplicação |
| Contas | Contratação, várias empresas, convites, cota de usuários | Implementado |
| Contas | Planos, funcionalidades por plano, cobrança | Planejado (só fronteira interna) |
| Cadastros | Empresa (com dados fiscais), clientes, serviços | Implementado |
| Cadastros | Importação de dados | Planejado |
| Portal de Serviços | Pedido rascunho, confirmação, parcelas, OS, anexos, cancelamento, histórico | Implementado |
| Financeiro | Contas a receber, recebimento, estorno, filtros, resumo | Implementado |
| Financeiro | Contas a pagar, fluxo de caixa, categorias | Planejado |
| Bancos | Integração bancária, saldo, extrato, conciliação | Planejado |
| Relatórios | 8 relatórios, CSV, PDF | Implementado |
| Dashboard | Painel inicial com indicadores | Planejado (não existe) |
| CRM | Leads, entradas com UTMs, negociações, histórico, duplicados | Implementado |
| CRM | Funil configurável (Kanban com várias colunas) | Parcial: só a coluna "Novo lead"; sem rotas de gestão |
| CRM | Agenda com lembretes no sistema | Implementado |
| CRM | Propostas, PDF, duplicação, conversão em pedido, automação de ganho | Implementado |
| CRM | Tarefas, formulários públicos, Meta/Google Ads, envio automático de proposta | Planejado |
| Fiscal | Pré-cadastros, séries, regras tributárias, certificado A1 | Implementado |
| Fiscal | Prévia, emissão, consulta, XML, cancelamento, substituição | Parcial: só homologação |
| Fiscal | Emissão em produção | Planejado (bloqueado no código) |
| Fiscal | NF-e, NFC-e, emissores municipais, outros regimes | Planejado |
| Nero | Vínculo WhatsApp por empresa, conversa, rajada, propostas com confirmação | Implementado (fase 0) |
| Nero | Áudio | Implementado (fase 1) |
| Nero | Consultas | Implementado (fase 2) |
| Nero | Cadastros de clientes e serviços | Implementado (fase 3) |
| Nero | Vendas, baixa, estorno, cancelamento | Implementado (fase 4, ainda não commitada) |
| Nero | Documentos/PDF e NFS-e pelo WhatsApp | Planejado (fases 5 e 6) |
| Nero | Ferramentas de CRM e bancos | Planejado |
| Suporte | Assistente de ajuda no site com rascunhos de cadastro | Implementado |
| Plataforma | App mobile | Planejado (não existe) |
| Plataforma | CI, observabilidade (Sentry/OpenTelemetry), deploy de produção | Planejado |
| Plataforma | E-mail transacional (Resend), arquivos privados (R2) | Implementado |

## Divergências entre planejamento e implementação

1. **Posicionamento.** O posicionamento "Venda, emita e gerencie sem perder tempo com tarefas repetitivas." não aparece no repositório. O contexto mestre ainda usa a tagline "Controle sua operação com praticidade."
2. **Público.** A visão inclui médias empresas; o código e os documentos fiscais miram MEI e ME/EPP do Simples Nacional, e o prompt do assistente de suporte descreve o produto como "para MEI e empresas do Simples Nacional".
3. **Estrutura do monorepo.** O contexto mestre prevê `apps/web`, `apps/mobile`, `apps/api`, `apps/worker` e `packages/*` com Turborepo. O código usa `frontend/`, `backend/` e `backend/database/` com npm workspaces, sem pacotes compartilhados.
4. **Estados da venda.** O contexto mestre sugere `DRAFT/OPEN/PARTIALLY_PAID/PAID/CANCELED`. O código usa `DRAFT/CONFIRMED/CANCELED` e calcula a situação de pagamento a partir dos recebimentos.
5. **Estados fiscais.** O contexto mestre sugere `DRAFT/PENDING/PROCESSING/AUTHORIZED/REJECTED` e estados de cancelamento. O código separa DPS (`RESERVED…AUTHORIZED`), documento (`AUTHORIZED/CANCELLED/SUBSTITUTED`) e eventos.
6. **Permissões.** Resolvida em 09/12/2026: o código tem permissões granulares por chave em `account_members.permissions`, catálogo em `packages/permissions` e rota para editar o acesso do membro. Plano por capacidades continua planejado.
7. **Funil do CRM.** O contexto mestre descreve um funil configurável com várias etapas; o código cria uma só coluna e não oferece gestão de colunas.
8. **Assistentes.** A visão fala de uma IA presente na web, no app e no WhatsApp. Hoje o Nero existe só no WhatsApp e há um segundo assistente, separado e mais limitado, no site.
9. **Nome do assistente.** O produto se chama Nero, mas o código mantém `nilo` em serviços, variáveis e pastas.
10. **Documentação de HTTPS local.** `docs/local-https.md` cita frontend em 5173, API em 3000 e os scripts `api:dev`/`web:dev`. O código usa web 3001, API 4030 e os scripts `backend:dev`/`frontend:dev`; a porta 5173 é a porta local padrão do PostgreSQL no Compose.
11. **Testes citados que não existem.** READMEs citam `tests/reports.test.ts` e o script `test:e2e` do backend aponta para `tests/api.e2e.test.ts`; os arquivos não existem por causa do procedimento de testes temporários.
12. **Documentação principal fora do Git.** `ArquivosMD/` (contexto mestre, ADR-007, ADR-008, especificações do CRM) está no `.gitignore`. Não é versionada nem vai para outra máquina.
13. **Fase 4 do Nero.** Concluída e verificada em 11/11/2026 (suíte do backend, typechecks e avaliação real 4/4; registro no plano da fase), mas ainda não commitada. O working tree apaga testes temporários das fases anteriores que tinham entrado no commit `e13cf61` (`nero-action-summary`, `nero-domain-intx`, `nero-fixture`, `nero-write-operations`) e altera `SalesService`/`SalesPaymentsService` usados pela web.

## Não verificado

- Se alguma NFS-e já foi autorizada no ambiente oficial de homologação (a documentação de 30/10/2026 diz que não; não há registro posterior).
- Existência de ambiente de produção, hospedagem, domínio e banco (o contexto mestre cita Neon; nada está configurado no repositório).
- Situação da conta Meta/WhatsApp: número oficial em uso, verificação do negócio e limites de envio (a spec registra bloqueio 131037 resolvido com número próprio, fora do código).
- Funcionamento ponta a ponta de cada tela (a interface não foi aberta nesta análise).
- Preços, planos e gateway de cobrança definitivos (abertos por decisão).
- Atendimento a médias empresas e a regimes fora do Simples.
- DANFSe oficial: existe só PDF de prévia.

## Oportunidades de melhoria (sem alteração feita)

1. Versionar `ArquivosMD/` ou mover os documentos de decisão para `docs/`, para não depender de uma única máquina.
2. Atualizar `docs/local-https.md` com as portas e scripts atuais.
3. Corrigir ou remover o script `test:e2e` do backend e as referências a testes apagados nos READMEs.
4. ~~Definir se COLLABORATOR pode cancelar pedidos e estornar recebimentos.~~ Resolvido pelas permissões granulares (`sales.delete`, `finance.reverse`).
5. ~~Criar rota/tela para alterar o papel de um usuário.~~ Resolvido (`PUT users/:id/access`).
6. ~~Adicionar limite de tentativas no login.~~ Resolvido no endurecimento de segurança (rate limit por IP, e-mail e IP+e-mail).
7. Antes da produção: cobrança real, emissão fiscal em produção, gestão de chaves (KMS) para o certificado, CI e observabilidade. (O frontend de produção com Caddy já existe, commit `1b8cc1e`.)
8. Gestão de colunas do funil, para que as automações de proposta (coluna após envio) façam sentido com mais de uma coluna.
9. Registrar o novo posicionamento e o público-alvo no contexto mestre do repositório.
10. Concluir a troca do identificador `nilo` por `nero` quando houver oportunidade, para reduzir confusão.
