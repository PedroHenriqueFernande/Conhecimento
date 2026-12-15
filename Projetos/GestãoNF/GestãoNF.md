---
tipo: projeto
proprietario: Pedro Henrique
autoria: própria (100%, sem sócios)
status: em desenvolvimento (pré-lançamento, sem produção identificada)
repositorio: C:\Users\pedro\Documents\GitHub\GestaoNF
atualizado: 2026-11-11
---

# GestãoNF

Plataforma SaaS de gestão empresarial para micro, pequenas e médias empresas, com foco em prestadores de serviço. Junta numa mesma aplicação cadastros, vendas de serviços, contas a receber, CRM comercial, emissão de NFS-e e um assistente que opera o sistema pelo WhatsApp (o **Nero**).

**Posicionamento:** "Venda, emita e gerencie sem perder tempo com tarefas repetitivas."

A proposta é tirar trabalho administrativo repetitivo do dono da empresa: o lead vira negociação, a negociação vira proposta, a proposta vira pedido, o pedido gera contas a receber e a nota fiscal sai a partir do pedido. Tudo isso também pode ser pedido em linguagem natural ao Nero.

## Propriedade e autoria

- O GestãoNF é um projeto **100% de autoria e propriedade de Pedro Henrique** ([[Pedro]]).
- Pedro é o idealizador, proprietário e desenvolvedor responsável: concepção do produto, decisões estratégicas, arquitetura, desenvolvimento e evolução.
- **Não há sócios.**
- É um produto próprio, separado da agência VÖXTR e dos projetos de clientes (por exemplo, [[Conta Passos]]).

## Nomes que não se confundem

- **Nero:** assistente inteligente *do GestãoNF*, usado pelos clientes da plataforma pelo WhatsApp. No código ainda aparece o identificador legado `nilo` (`nilo.service.ts`, `NILO_ENABLED`, rota `/nilo` que redireciona para `/nero`).
- **Arcana:** assistente pessoal de Pedro. Não faz parte do GestãoNF.
- **Assistente de suporte:** segundo assistente de IA do GestãoNF, dentro do site (widget). Não se chama Nero e tem escopo menor. Ver [[GestãoNF - Nero]].

## Módulos

| Módulo | Situação | Nota |
|---|---|---|
| Contas, empresas, usuários e convites | Implementado (cobrança não) | [[GestãoNF - Arquitetura e Tecnologias]] |
| Clientes e serviços | Implementado | [[GestãoNF - Portal de Serviços e Financeiro]] |
| Portal de Serviços (pedidos/vendas) | Implementado | [[GestãoNF - Portal de Serviços e Financeiro]] |
| Financeiro (contas a receber) | Implementado; contas a pagar e conciliação não | [[GestãoNF - Portal de Serviços e Financeiro]] |
| Relatórios (8 relatórios, CSV e PDF) | Implementado | [[GestãoNF - Portal de Serviços e Financeiro]] |
| CRM: leads, negociações, agenda, propostas | Implementado; funil configurável e tarefas não | [[GestãoNF - CRM]] |
| Emissão fiscal (NFS-e nacional) | Parcial: só homologação | [[GestãoNF - Emissão Fiscal]] |
| Nero (WhatsApp, texto e áudio) | Parcial: fases 0 a 3 prontas, fase 4 em andamento | [[GestãoNF - Nero]] |
| Integração bancária, conciliação, app mobile, planos e cobrança | Planejado | [[GestãoNF - Estado da Implementação]] |

## Documentação

1. [[GestãoNF - Negócio e Regras Operacionais]]: problema, público, proposta comercial, fluxo de ponta a ponta e regras de negócio que precisam ser preservadas.
2. [[GestãoNF - Arquitetura e Tecnologias]]: stack, organização do código, banco, autenticação, permissões, multiempresa, infraestrutura, integrações e testes.
3. [[GestãoNF - Portal de Serviços e Financeiro]]: clientes, serviços, pedidos/vendas, parcelas, recebimentos, financeiro, relatórios e anexos.
4. [[GestãoNF - CRM]]: leads, negociações, funil, agenda, propostas e conversão em pedido.
5. [[GestãoNF - Emissão Fiscal]]: cadastros fiscais, séries, tributação, certificado A1 e ciclo da NFS-e.
6. [[GestãoNF - Nero]]: assistente pelo WhatsApp, fases, ferramentas e segurança; assistente de suporte do site.
7. [[GestãoNF - Decisões Técnicas]]: resumo das decisões de arquitetura (ADRs e contexto mestre).
8. [[GestãoNF - Estado da Implementação]]: matriz implementado/parcial/planejado, divergências, pontos não verificados e oportunidades de melhoria.

## Repositório

- Caminho: `C:\Users\pedro\Documents\GitHub\GestaoNF`, branch `main`.
- Monorepo npm workspaces: `frontend/` (React + Vite), `backend/` (NestJS + Fastify, API e worker) e `backend/database/` (schema Drizzle e migrations).
- Estado analisado em 11/11/2026: commit `e13cf61` (26 commits desde 07/10/2026) e alterações não commitadas da fase 4 do Nero no working tree.
- Regra do dono: agentes **não fazem commit**; as alterações ficam no working tree para revisão.

## Fontes de documentação dentro do repositório

- `ArquivosMD/CONTEXTO-MESTRE.md`: visão completa do produto e diretrizes de arquitetura (cerca de 4.200 linhas). **A pasta `ArquivosMD/` está no `.gitignore`**: existe só na máquina local, não é versionada.
- `ArquivosMD/`: ADRs 007 e 008, especificações e planejamento do CRM, arquitetura de clientes, serviços, portal, financeiro, WhatsApp, pesquisas fiscais e o procedimento padrão de testes.
- `docs/architecture/`: ADRs e arquitetura fiscal (emissão nacional, certificado, configuração fiscal da venda, séries, pré-cadastros) e "Meu perfil".
- `docs/superpowers/`: especificações, planos e revisões recentes (NFS-e: correção, cancelamento e substituição; Nero fases 0 a 4; Meu perfil).
- READMEs e ARCHITECTURE.md por módulo em `backend/src/` (crm, emails, files, reports, users).
- Ajuda do produto para o usuário final: `backend/src/support/help/*.md` (17 tópicos).

Quando a nota e o código divergirem, o código é a verdade atual.
