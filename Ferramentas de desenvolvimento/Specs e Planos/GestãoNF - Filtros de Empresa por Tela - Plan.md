# GestãoNF — Filtros de Empresa por Tela — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: usar `superpowers:subagent-driven-development` do Superpowers instalado no Claude. Executar com `implementador` e `revisor`, com conformidade e qualidade em uma passagem por etapa. O revisor confere código e testes independentemente. Correções e nova revisão retornam às mesmas threads. Os passos usam `- [ ]`. A implementação exige pedido próprio. Não fazer commits, staging, stash, reset ou checkout.

**Goal:** Remover a escolha global de empresa e colocar o escopo de consulta, cadastro e operação onde a pessoa utiliza cada recurso.

**Architecture:** As páginas controlam o escopo e lembram o filtro por usuário e tela. As APIs consolidam leituras com autorização por empresa e mantêm as operações individuais no contexto do próprio registro. O seletor global sai por último, depois da migração de seus consumidores.

**Tech Stack:** React, React Router, TanStack Query, TypeScript, NestJS/Fastify, Drizzle, PostgreSQL, Zod, Vitest e Playwright.

---

**Data:** 04/12/2026  
**Estado:** implementação concluída em 05/12/2026; Etapas 1–8 e revisão final integrada aprovadas; temporários removidos; sem commit (working tree)  
**Projeto:** [[GestãoNF]]  
**Spec aprovada:** [[GestãoNF - Filtros de Empresa por Tela - Spec]]  
**Spec — caminho:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Filtros de Empresa por Tela - Spec.md`  
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`  
**Base final conferida:** `6219b07` — Remova: Botões de filtro nos cadastros; working tree limpo nessa conferência.  
**Base aplicada pelo Arquiteto:** Princípios de Engenharia, Engenharia Backend e frontend/00–05, 07–12 — continuidade do contexto.

## Ordem, dependências e cuidados da execução

| Etapa | Entrega | Depende de |
| --- | --- | --- |
| 1 | Autorização de navegação, contratos de escopo e componentes compartilhados | — |
| 2 | Portal de Serviços, CRM, Agenda e Propostas | 1 |
| 3 | Gestão de Formulários | 1; integração com CRM da 2 |
| 4 | Clientes e Serviços | 1; links de Propostas da 2 |
| 5 | Financeiro | 1; integração com Portal da 2; contrato ledger verificado em fee9a32 |
| 6 | Relatórios | 1; conferência dos contratos de Financeiro e cadastro |
| 7 | Fiscal, Empresas, Usuários, Nero, suporte e perfil | 1 |
| 8 | Remoção do cabeçalho, verificação final e limpeza | 2–7 aprovadas |

- [x] Antes da execução solicitada, registrar `git rev-parse --short HEAD`, `git status --short` e `git diff --stat`. Conferido no início da execução: `main`, HEAD `6219b07`, working tree limpo, sem sobreposições presentes. Preservar qualquer mudança paralela posterior. Durante a redação foram observados arquivos de lançamentos manuais, migração 0060, `shared/`, Dockerfiles e campos de fornecedor; eles não estão na base final conferida e não são requisitos deste Plan. Não restaurá-los como parte desta funcionalidade. Este Plan não inclui migração.
- [x] Em cada etapa, o principal passa Spec, Plan, escopo de arquivos, comandos e critérios ao Implementador. O Revisor verifica os casos focais e retorna aprovação ou achados com evidência. Corrigir achados de implementação com o mesmo Implementador e obter nova revisão na mesma thread. Encaminhar lacunas de planejamento ao Arquiteto; mudanças de negócio voltam ao usuário.
- [x] Antes de usar `createTestDatabase`, conferir que `CRM_TEST_DATABASE_URL` ou a configuração local aponta ao PostgreSQL de teste. Usar `backend/tests/helpers/crm-test-env.ts`, que aplica migrations somente no banco descartável. Não rodar `db:migrate` no banco de desenvolvimento como parte deste Plan.
- [x] Usar `npm run frontend:dev` em terminal separado para os testes de interface. Os specs Playwright abaixo interceptam HTTP com fixtures, inclusive `OPTIONS` e CORS quando a origem difere. Os testes de API usam Nest/Fastify com banco descartável. Esses dois níveis não equivalem a homologação externa.
- [x] Separar resultados das etapas de qualquer falha preexistente. Guardar evidência dos comandos e resultados no andamento, sem marcar critérios não comprovados.

`ArquivosMD/procedimento-padrao-testes.md` trata os casos criados para validação como temporários. Os arquivos `company-filters*` indicados abaixo são desta execução; conservar até a revisão final. Preservar todos os testes, configurações e resultados de terceiros. Remover, após conferência, somente os arquivos e saídas criados para esta execução.

## Mapa de arquivos

### Progresso da execução

| Etapa | Estado | Evidência de aprovação |
| --- | --- | --- |
| 1 — Fundação | Aprovada pelo Revisor | E2E 20/20, tipos frontend/diff check; API 4/4 anterior inalterada; bloqueios e caso adicional de criação B conferidos |
| 2 — Portal e CRM | Aprovada pelo Revisor | E2E 41/41, tipos/diff, API6 anterior; retry de link e 7 erros simultâneos com refresh único conferidos |
| 3 — Formulários | Aprovada pelo Revisor | UI16/16, tipos/diff; API31 anterior; resposta atrasada e links inválidos conferidos |
| 4 — Clientes e Serviços | Aprovada pelo Revisor | UI48/48, tipos/diff; API4 anterior; visibilidade/opções atuais e edição sem create conferidas |
| 5 — Financeiro | Aprovada pelo Revisor | API6/6, UI41/41, tipos/diff; FINANCE_OVERVIEW_CURSOR_INVALID restrito ao overview, recuperação sem ciclo e reprodução independente da navegação em B conferidas |
| 6 — Relatórios | Aprovada pelo Revisor | API17/17, backend 227/6 skips, UI32/32, tipos/diff; E(X) com vínculo em qualquer status, REPORT_FILTER_OUT_OF_SCOPE e REPORT_CURSOR_INVALID sem ciclo, exportação integral conferidos |
| 7 — Fiscal e contextos | Aprovada pelo Revisor | E2E22/22 final (admin12+context10), 37/37 anterior, backend 232/6, tipos/diff; 7.3 validado por 17+3 mutações |
| 8 — Cabeçalho e integração | Aprovada pelo Revisor + revisão integrada aprovada | E2E company-filters 159/159, cutover+nav 32/33 (1 flaky só no teste temporário), backend 237/6, typecheck/permissions/db:check/build; §9 1–8 com evidência |

Coordenação: Implementador `/root/filtros_implementacao`; Revisor `/root/filtros_revisao`; Arquiteto `/root/escopo_empresa` para lacunas do plano (threads das Etapas 1–5). A partir da re-revisão da Etapa 5 (05/12, nova sessão do Claude Code), novos agentes recebem resumo de transferência e são retomados na mesma sessão. Etapas 1–8 e revisão integrada aprovadas independentemente. Reutilizar as mesmas threads para correções e revisões. A remoção do seletor global depende da aprovação das etapas 2–7.

Entrega Etapa 1: API em PostgreSQL descartável (4 casos), interface com HTTP interceptado (7 casos), typechecks backend/frontend e `git diff --check` passaram no Implementador. Preferência/teclado/revogação/storage foram exercitados em harness React; aplicar/rascunho e respostas tardias na página migrada ficam para Etapa 2. Temporários próprios mantidos até revisão integrada. Nenhuma homologação externa. Durante a execução entrou o commit alheio `fee9a32` (contas a receber/pagar); alterações preservadas e fixture de navegação adaptada ao ledger. Arquiteto adequando Etapa 5 a esse contrato antes da execução.

Revisão independente Etapa 1: comandos focais e typechecks passaram, mas o Revisor reproduziu no Chrome dois bloqueios de implementação, encaminhados ao mesmo Implementador: (1) refetch que revoga empresa A troca o destino de cadastro aberto para B; (2) atalho autorizado por B pode consumir `novo=1` em A sem abrir criação. Exigir regressões desses cenários e re-revisão antes de aprovar etapa. Etapa 5 já foi adequada pelo Arquiteto ao ledger vigente em fee9a32.

Correções Etapa 1 entregues em 05/12/2026: adaptador transitório fixa a empresa após resolução inicial; operação aberta não recebe destino alternativo em refetch. Aviso/bloqueio de contexto revogado preserva rascunho e permite fechamento/troca explícita. Atalhos resolvem combinação completa de permissões na mesma empresa; único destino abre diretamente e vários exigem escolha. Implementador confirmou E2E 12/12, typecheck frontend e diff check; encaminhado ao mesmo Revisor. Casos incluem formulário preenchido + revogação sem POST, fechamento por ponteiro, troca via teclado e atalhos de vendas/clientes/propostas. Ainda não é aprovação independente.

Re-revisão de 05/12 confirmou as correções originais e E2E 12/12, tipos e diff check; geometria do wrapper preservada em 390/1440 px. Dois novos cenários de implementação exigiram correção: Cancelar/Escape da confirmação de inativação pode ficar bloqueado após revogação; o atalho em visão legada Todas pode perder B escolhida, ou substituir B por A se o destino explícito perder autorização. Encaminhados à mesma thread do Implementador com regressões de saída da confirmação sem gravações e de preservação/recusa do alvo explícito.

Segunda correção entregue em 05/12: controles de cancelamento/fechamento semanticamente identificados e Escape nas confirmações; empresa capturada no estado de editor/chooser/drawer; alvo explícito indisponível produz alerta e não cai em outra empresa. Implementador confirmou E2E 20/20 (30,8 s), frontend:typecheck e diff check, após red das variantes. Revisor recebeu o delta estável; aprovação independente pendente. Backend não mudou nesta rodada.

Aprovação independente da Etapa 1 em 05/12/2026: Revisor confirmou E2E 20/20, frontend:typecheck e diff check, mantendo prova API 4/4 do guard sem novo delta. Confirmações revogadas fecham e não gravam; atalhos preservam destino em Todas, recusam empresa indisponível e criação B continua em B após consumo da URL. Etapa 2 autorizada ao mesmo Implementador. O passo de testes de painel na página migrada permanece aberto até sua conclusão na Etapa 2.

Aprovação independente da Etapa 2: 41 E2E no Chrome passaram, tipos frontend e diff check confirmados; backend inalterado desde API6 aprovada. Revisor reproduziu retry de formulário A mantendo preferência B e sete 403 simultâneos com um único refresh e nenhuma repetição em 20 s; recuperação global ACCOUNT_OWNER_REQUIRED também aprovada. Etapa 3 encaminhada ao mesmo Implementador.

Entrega congelada Etapa 3: gestão de formulários consolidada com forms.access, estatísticas por companyId+formId e contrato de opções CRM preservado. Busca visível com preferência independente; destino escolhido antes do construtor e fixado em edição/situação/exclusão. Implementador confirmou API31/31 em quatro arquivos (10,93 s), E2E9/9 (16,4 s), tipos backend/frontend e diff check; layouts1440/390 conferidos. Mesmo Revisor recebeu entrega estável, sem alteração de helpers compartilhados nesta etapa. Aprovação pendente.

Revisão Etapa 3: API31/31, UI9/9, tipos e diff check confirmados. Revisor reproduziu PATCH iniciado em A cuja resposta atrasada reinicia paginação de B após troca de acesso (sem gravação em B); callback precisa preservar contexto de consulta original. Também `editar=` vazio deixa carregamento permanente, ou combinado com `novo=1` abre criação; exigir intenção validada e erro com retorno à lista. Dois achados de Implementação enviados à mesma thread, com regressões antes de nova revisão.

Correções Etapa 3 congeladas: apenas FormsPage e seu E2E; contexto capturado protege paginação/filtros de B da resposta tardia A, mantendo ajuste de página quando contexto original continua ativo. Intenções vazias/inválidas/conflitantes mostram erro com Voltar sem dependências. Implementador:16/16 E2E (27,8 s), frontend:typecheck e diff check; backend31 anterior sem delta. Revisor recebeu nova entrega.

Aprovação independente da Etapa 3: UI16/16, tipos frontend e diff check; API31 anterior inalterada. Revisor confirmou resposta tardia A preservando página2/busca/situação B, exclusão ajustando página do contexto original e erro recuperável de links vazios/inválidos/conflitantes sem gravação. Etapa 4 encaminhada ao mesmo Implementador.

Marco parcial Etapa 4: infraestrutura esteve indisponível (Docker parado, PostgreSQL5173 recusando); principal iniciou Docker Desktop mediante autorização quando sandbox exigia. Focal HTTP não registrou RED404, pois os controllers foram escritos enquanto a infraestrutura era restabelecida; não apresentar esse bloqueio como falha esperada de produto. Depois API4/4 passou em banco descartável e quatro E2E iniciais passaram: listas Todas sem consulta antes da busca, País/Empresa desktop/mobile e fornecedor POST B, troca de destino do serviço preservando nome e limpando código municipal. Vite próprio passou a HTTP via env de processo para contornar certificado local não confiável, sem alterar .env/certificados. Ambiente voltou a acesso irrestrito/sem aprovação; Implementador retomado na mesma thread para variantes e entrega congelada. Etapa 4 ainda não aprovada.

Entrega congelada Etapa 4: Implementador confirmou API4/4, E2E39/39 (22 catálogos +17 navegação,1 min), focal visual1/1 (3,5 s), tipos backend/frontend e diff check. Provas incluem criação com destinos autorizados, fornecedor, País/Empresa1440/390, preço/códigos municipais por empresa, resposta PATCH A liberada após B página2 em ambas listas e ServiceCreateModal de venda B sem chooser/POST B. Arquivos de APIs/módulos/serviços, cliente, páginas/modais e estilos dos cadastros; nenhum commit/índice/vault. Revisor recebeu código congelado; aprovação pendente.

Revisão Etapa 4: API4/UI39/tipos/diff confirmados. Dois achados de Implementação: Empresa é ocultada se B só tem acesso a outro módulo, mas deve contar todas as empresas acessíveis da sessão (A único destino autorizado deve aparecer); opções de criação capturadas continuam oferecendo B após perda de create com access preservado, permitindo consultas dependentes e botão ativo, embora a guarda final tenha impedido POST. Exigir opções revalidadas, rascunho/destino preservados sem fallback e bloqueio de consultas/gravação no destino revogado. Encaminhados ao mesmo Implementador e Revisor.

Correções Etapa 4 congeladas: visibilidade por todas as empresas da sessão; opções derivadas de permissões atuais dentro do escopo capturado, destino revogado preservado como indisponível sem consultas/envio nem fallback. Edição com edit sem create preservada. Seis casos RED→GREEN e três regressões adicionais; Implementador confirmou UI48/48 (31 catálogos +17 navegação,1,2 min), frontend:typecheck/diff, API4 anterior inalterada. Mesmo Revisor recebeu o delta, aprovação pendente.

Aprovação independente Etapa 4: UI48/48 Chrome, tipos frontend/diff e API4 anterior inalterada. Revisor confirmou Empresa com A única opção quando B só Financeiro; perda de create retira destino, preserva rascunho e bloqueia dependências/envio sem fallback; editar sem create mantém empresa. Etapa 5 encaminhada ao mesmo Implementador.

Marco parcial Etapa 5: Implementador confirmou contratos ledger SALE/MANUAL e receivables sales-only; duas caracterizações singulares passaram e três overview deram RED404 antes da implementação. Após leitura comum/cursor composto e data local por empresa, API6/6 passou (incluindo grupo com parcelas de contexto e resumo só matching). UI3 RED reais: filtro ausente, link Portal gravava empresa sobre preferência Financeiro, criação manual Todas selecionava primeira empresa. Migração frontend escrita e tipos verdes no marco; primeiros E2E pós-mudança em execução. Aprovação independente pendente.

Entrega congelada Etapa 5: API6/6 e Chrome38/38 (13 Financeiro+8 Portal+17 navegação,1,2min), tipos backend/frontend e diff check no Implementador. Leitura ledger comum preserva wire/cursor singulares e sales-only; resumo por direção, dia local, cursor composto e autorização. UI aplica Empresa no painel, preserva preferência Financeiro no link Portal, cria/atua na empresa capturada e invalida overview afetado. Preservada retirada paralela anterior dos cartões: N/A na UI vigente, contador/lista/Tipo exercitados e totais API comprovados; ajuste documental confirmado pelo Arquiteto. Screens1440/390 inspecionadas. API em DB descartável e E2E HTTP interceptado, sem homologação externa. Revisor recebeu código congelado; aprovação pendente.

Revisão Etapa 5: API6/UI38/tipos/diff confirmados, link Portal preserva Financeiro. Achado importante: revogar A entre páginas de Todas A+B gera cursor400 correto no backend, mas UI repete cursor antigo no Retry sem atualizar companies, impedindo navegar em B. Implementador deve introduzir código estável específico no erro overview, revalidar empresas uma vez e reiniciar cursores com filtros/preferência válidos preservados; não reinterpretar qualquer400. Regressão de escopo entre páginas e erro400 não relacionado exigida antes de re-revisão.

Correção Etapa 5 congelada: overview usa FINANCE_OVERVIEW_CURSOR_INVALID400, mantendo envelope legado; UI descarta cursores/caches capturados e recupera primeira página após revalidação única, com filtros/preferência válidos e erro persistente recuperável sem ciclo. Implementador confirmou API6/6, UI41/41 (16 Financeiro+8 Portal+17 navegação,1,3min), tipos backend/frontend e diff. Vite próprio antigo encerrou; processo desconhecido3001 preservado. Novo servidor próprio HTTP127.0.0.1:3002 (sessão18625), HTTP200 e testes verdes; Revisor deve usar E2E_BASE_URL dessa URL. Sem alterações shared; nova revisão pendente.

Aprovação independente da Etapa 5 em 05/12/2026 (novo Revisor, esforço alto): API6/6 (6,1 s) em banco descartável, E2E41/41 (1,3 min; Financeiro+Portal+navegação em 127.0.0.1:3002), tipos backend/frontend e diff check. Código `FINANCE_OVERVIEW_CURSOR_INVALID` emitido só em `listForCompanies`; rota singular mantém corpo legado sem `code`. UI trata apenas 403 ou esse código: reinicia cursores, invalida caches do escopo falho, revalida empresas uma vez e exige retry explícito se persistir; 400 VALIDATION segue erro comum. Reprodução própria: página2 de Todas A+B, revogação de A e Atualizar → página1 só B e navegação para página2 de B sem chamadas extras. Restante da etapa sem regressão. Nenhum achado. Etapa 6 encaminhada a novo Implementador.

Entrega congelada Etapa 6: rotas `/reports/overview/:type` (+options/pdf/csv) com `reportViewActors`, leitura única legado/consolidado via CTE `report_scope` e fuso por linha, `scopeVersion` sha256 e exportação versão→export de todos os atores→stream. UI só overview, preferência por assunto com união como `preferenceEligibleIds`. Implementador: API12/12 (RED404 prévio), backend completo 223 passaram/6 skips, tipos/diff, E2E reports10/10 e navegação17/17 (3002). RED do E2E obtido após implementação, com troca temporária para a página do HEAD (declarado). Dois pontos de planejamento enviados ao Arquiteto: código `REPORT_CURSOR_INVALID` não previsto e leitura do filtro `assignedUserId` em Todas. Revisor recebeu o código congelado; aprovação pendente.

Revisão Etapa 6: API12/12, backend completo 223/6 skips, tipos/diff e E2E27/27 confirmados. Isolamento, exportação (versão→export→leitura, sem parcial), taxas 20.00, recebimentos sem manuais, paridade legada, fusos, preferência e SQL parametrizado corretos; 51 empresas em 103–155 ms, sem índice necessário. Arquiteto decidiu: `REPORT_CURSOR_INVALID` conforme (registrado em 6.1/6.2); `assignedUserId` restrito a E(X) (texto da 6.1 substituído, sem mudança de negócio). Achados de Implementação devolvidos ao mesmo Implementador: (A) responsável aplicado fora de E(X) — Todas somava venda A cujo singular dava 400; (B) filtro de cliente/serviço/responsável inválido após revogação prende tela em 400 técnico repetido — exigir código estável `REPORT_FILTER_OUT_OF_SCOPE`, revalidação única e descarte só do filtro incompatível; (C) faltam E2E de cursor/400 não relacionado. Re-revisão pendente.

Correções Etapa 6 congeladas: E(X) via `responsible()` nas quatro definições (query/readAll/count/export; legado inalterado); `REPORT_FILTER_OUT_OF_SCOPE` 400 `{code, field, message}` legível só no overview; UI revalida empresas uma vez e descarta só o filtro recusado com aviso, além de descartar filtros cujo campo deixou de ser oferecido; três E2E de cursor. RED backend4/E2E2. Implementador: API16/16, backend completo 227/6 skips, tipos/diff, E2E reports15/15 e navegação17/17. Ponto novo no Arquiteto: "membro" implementado como `company_users.status='ACTIVE'`, o que tira ex-responsáveis das opções/filtro da tela de Relatórios. Re-revisão pendente.

Decisão do Arquiteto sobre membro ativo: só-ACTIVE é regressão (HEAD listava/aceitava qualquer status; saída grava INACTIVE e mantém vínculo). E(X) e opções do overview passam a aceitar vínculo em qualquer status, mantendo restrição por `crm.access` em cada empresa; sem mudança de regra de negócio. Texto da 6.1 ajustado; correção de Implementação a enviar junto com o resultado da re-revisão.

Re-revisão Etapa 6: A/B/C corrigidos e confirmados — API16/16, backend completo 227/6 skips, tipos/diff, E2E32/32; reproduções próprias (Todas com responsável = 1 venda 10.00; A singular 400 `REPORT_FILTER_OUT_OF_SCOPE`; cliente B revogado descartado com uma revalidação; cursor revogado volta à página1 de B). `refreshCompanyAccess` direto aceito; sem risco de cache revogado. Único pendente: ajuste do vínculo em qualquer status, enviado ao mesmo Implementador; nova conferência focal do Revisor após entrega.

Aprovação independente da Etapa 6 em 05/12/2026: ajuste entregue (RED 2/17 → GREEN 17/17; ex-membro INACTIVE listado e filtrável; sem vínculo → 400 `REPORT_FILTER_OUT_OF_SCOPE`). Revisor confirmou focal 17/17, tipos/diff e reprodução (leitor com crm.access só em B: Todas = B, 1 venda 10.00; A singular 400). E2E 32/32 da rodada anterior vale, pois UI/fixture não mudaram. Nenhum achado. Etapa 7 encaminhada a Implementador.

Entrega congelada Etapa 7 (DONE_WITH_CONCERNS): Fiscal singular por tela com proteção de rascunho; Empresas por `modal.companyId`; Usuários por contratação (`?contratacao=` validado, chaves por accountId, aceite sem empresa global); Nero com `?empresa` validado, links sem escolha silenciosa e `/nilo` preservando parâmetro; `SupportHelpGeneralController` (`/support/general-help`, AccessGuard, `to:null`); perfil/sem acesso sem empresa global. Fora da lista: `WorkspaceLayout.tsx` (companyId do suporte só em escopo single) e ajuda `nero-whatsapp.md`/`usuarios.md`. RED: suporte 3 falhas; administration 9/10 antes do código; context 7.3 sem RED real (código antes do spec; reversão temporária negada pelo classificador de permissões — não contornada). Implementador: E2E52/52, backend nero+suporte 10/10, completo 232/6, tipos/diff. Pendências para Etapa 8: ajuda `meu-perfil.md`/`permissoes-e-acesso.md` ainda cita seletor. Revisor recebeu o código com pedido de avaliar a eficácia do spec 7.3 contra o HEAD; aprovação pendente.

Revisão Etapa 7: ✅ com um achado Menor. E2E37/37 (context+admin+nav), backend 232/6 e focal suporte/Nero10/10, tipos/diff. Spec 7.3 validado por 17 mutações em cópia no scratchpad (versões HEAD e mutantes pontuais de Nero/suporte/perfil/sem acesso/Usuários/Fiscal), todas detectadas, compensando a ausência de RED. Isolamento entre contratações, ausência de empresa por acaso, ajuda genérica sem dado operacional e rotas antigas sob CompanyGuard conferidos; whatsapp/assistant inalterados. Achado Menor de Implementação: uma contratação + `?contratacao` inválido deixa página sem saída. Observação: Fiscal não zera `touched` em Cancelar revisão. Ambos enviados ao mesmo Implementador antes da Etapa 8. Incidente: Vite do Revisor sobrescreveu `frontend/node_modules/.vite/deps/_metadata.json` (ignorado); 3001/3002 seguem servindo.

Aprovação independente da Etapa 7 em 05/12/2026: ajustes entregues (RED 2/12 → GREEN). Usuários exibe navegação de contratações também no estado indisponível, sem fallback; Fiscal `cancelRevision()` reseta o formulário de nova regra (inclusive `touched`), corrigindo defeito latente do HEAD em que campos da regra revisada reapareciam preenchidos — Revisor conferiu contra HEAD, dentro do escopo, sem mudança de negócio. E2E22/22, tipos/diff; 3 mutações detectadas (cacheDir isolado). Nenhum achado. Etapa 8 encaminhada ao Implementador, incluindo ajuda `permissoes-e-acesso.md`/`meu-perfil.md`.

Entrega congelada Etapa 8 (DONE_WITH_CONCERNS): removidos `CompanyPicker.tsx`, `company-scope.ts`, props legadas do layout, `changeCompany`, chave `gestaonf.companyId` e CSS `.header-company*`; `supportCompanyId?` só em 12 telas single; ajuda `permissoes-e-acesso.md`/`formularios.md`. Buscas: legado exit1. RED cutover 3/14 → 14/14. typecheck, permissions3/3, db:check (drizzle-kit check, sem banco), build, backend 237/6 skips (live Nero), E2E company-filters 152/155 — 3 do panel falharam por cache `.vite/deps` corrompido pelo Vite do Revisor; principal reiniciou o Vite próprio 3002 com `--force` (react.js 200). Integração nova (4 testes) no PostgreSQL de teste. Desempenho 51 empresas: Portal/CRM/Financeiro 6–26 ms, Relatórios até 63,8 ms (`loss-rate`); EXPLAIN Financeiro 14,6 ms, loss-rate 13,4 ms; sem índice. Build prod CPU4×: abrir painel ~560 ms, aplicar 300–360 ms. Temporários extras: `company-filters-performance` (front/back) e `company-filters-integration.test.ts`. Revisor recebeu Etapa 8 + revisão final integrada; limpeza aguarda aprovação.

Revisão Etapa 8 e revisão final integrada em 05/12/2026: ✅ ambas, com um achado Menor. E2E company-filters 159/159 (6,5 min, inclusive panel após reinício do Vite), backend 237/6, typecheck, permissions3/3, db:check, build e diff check. Asserções adaptadas conferidas contra cópia da Etapa 7, sem enfraquecer isolamento; `meu-perfil.md` sem mudança procedente. CPU4×: 560 ms era tempo do roteiro Playwright; Event Timing no build de produção dá abrir 64–104 ms, trocar <16 ms, aplicar até 184 ms (<200 ms) — registrar Aplicar em aparelhos fracos como atenção. Critérios §9 1–8 com evidência executada. Achado Menor de Implementação: rótulo de papel cai em "Usuário" em Perfil/Usuários/Empresas para titular de uma empresa (paridade com HEAD) — enviado ao Implementador. Preexistentes registrados: transbordo do menu do usuário (1–7 px conforme nome), consulta de NFS-e por linha no Portal, animação `grid-template-rows`. Riscos: E2E com HTTP simulado; sem homologação Meta/NFS-e/e-mail; desempenho com dados sintéticos; após limpeza não restam testes automatizados permanentes. Inventário de limpeza: 16 arquivos do Plan + support/integration/performance tests, fixtures E2E, `backend/perf-out.jsonl` e 53 pastas `.tmp-company-filters-*`.

Aprovação final em 05/12/2026: rótulo de papel corrigido (uma empresa → papel dessa empresa sem contexto; RED1 → GREEN; cutover+nav 33/33 no Implementador). Revisor confirmou paridade ("Proprietário" em /Clientes, /meu-perfil, /usuarios, /empresa), tipos/diff; teste temporário da chave legada intermitente (~1/10, corrida com `location.assign` no logout, sem impacto no produto). Etapa 8 e funcionalidade integrada ✅.

Limpeza final autorizada pelo usuário ("limpe tudo"): removidos 76 alvos não rastreados (53 pastas `.tmp-company-filters-*`, 9 testes backend `company-filters-*`, 16 specs/fixtures em `frontend/e2e/` — diretório removido por ficar vazio —, `backend/perf-out.jsonl`), conferidos com `git ls-files` (0 rastreados). Scratchpad da sessão limpo (sem junções). Vite próprio 3002 encerrado; 3001 e containers preservados. Após limpeza: `npm run typecheck` exit0, `git diff --check` exit0; working tree com 90 modificados + 8 novos de produção (4 `*-overview.controller.ts`, `CompanyFilter.tsx`, `company-filter.ts`, `company-access-refresh.ts`, `finance-query-keys.ts`). Nenhum commit. Não restam testes automatizados permanentes desta feature (decisão do usuário).

### Responsabilidades dos arquivos

Adaptação transitória da Etapa 2: nas páginas já migradas, o cabeçalho ainda presente até a Etapa 8 poderá apenas informar o escopo local, sem selecionar empresas ou escrever preferências. `CompanyPicker` recebe apresentação somente leitura nessas páginas; consumidores legados mantêm o comportamento até sua migração. O layout distingue o escopo da lista do contexto capturado de uma operação: revogar uma empresa não bloqueia a vista Todas quando outras continuam autorizadas, e uma operação aberta conserva seu destino. Não é substituição da remoção final do componente.

Marco parcial da Etapa 2 em 05/12: Portal com 3 novos E2E verdes no Implementador após red, cobrindo Todas inicial sem header de empresa, seleção/persistência B, detalhe explícito A sem alterar lista B, alvo incompatível recusado, rascunho/aplicação e resposta atrasada sem contaminar novo escopo. Typecheck frontend passou nesse marco. CRM/Agenda/Propostas e revalidação dos testes da Etapa 1 ainda não entregues; aprovação independente da Etapa 2 pendente.

Entrega estável da Etapa 2 em 05/12: Implementador informou rodada final com status passed e failedTests vazio, contendo 30 casos previstos (Portal 4, CRM 5, painel 4, navegação 17), tipos frontend e diff check verdes. Provas adicionais incluem criar lead com create sem edit, preservar semana da Agenda, aguardar escolha em criação Todas, proposta B com lista A e conversão na empresa B. Screenshots próprios de painel móvel/desktop preservados; principal inspecionou móvel sem overflow visível. Revisor recebeu código estável para confirmar resultados e conformidade; nenhuma aprovação da Etapa 2 ainda.

Estabilidade da Etapa 2 retirada pelo Implementador na última conferência própria: preferências da Agenda e configurações de Propostas ainda precisavam capturar destino separado da lista. Revisor pausou execuções iniciadas, cujos resultados parciais não contarão como aprovação. Aguardar correção/teste focal e nova entrega explicitamente congelada.

Entrega definitiva congelada da Etapa 2: Implementador confirmou 32/32 E2E em 59,0 s, frontend:typecheck e diff check, com captura das preferências/configurações e zero PATCH após revogação. Não editará durante a revisão. A rodada independente foi interrompida por limite de créditos e retomada na mesma thread após o pedido de continuar. A aprovação da Etapa 2 segue pendente; etapas 3–8 ainda não iniciadas.

Revisão independente da Etapa 2: 32/32 E2E em 59,3 s, tipos e diff check confirmados. Dois bloqueios: erro 403 persistente realimenta refetch de empresas/consulta (28 chamadas de cada em 1 s reproduzidas); lookup genérico de responsáveis permite empresas com CRM mas sem Agenda. Primeiro é correção de implementação; segundo é lacuna do Plan resolvida pelo Arquiteto com endpoint específico da Agenda, descrito na Tarefa 2.2. Retornar ao mesmo Implementador e Revisor, sem avançar Etapa 3.

Correções congeladas da Etapa 2: Implementador confirmou focais 22/22 (42,7 s), navegação 17/17 (28,1 s), HTTP 6/6 em banco descartável, tipos backend/frontend e diff check. Hook bloqueia revalidação automática de mesmo escopo após 403 e expõe retry explícito; recuperação AB→B e preservação de preferência testadas. Endpoint específico de responsáveis da Agenda exclui C sem acesso, deduplica e mantém Todas com 51 empresas. Enviado ao mesmo Revisor; aprovação pendente.

Re-revisão Etapa 2: API 6/6, tipos e diff confirmados; 38 E2E passaram e um falhou por localizador ambíguo do botão Retry do CRM. Responsáveis da Agenda e interrupção do loop original confirmados. Achado importante: Retry do CRM aberto por `formulario` + empresa explícita não gera nova consulta após403 PERMISSION_DENIED; preservar alvo e preferência ao corrigir. Ajustes menores: QueryCache global e hook duplicam atualização de empresas no erro padronizado; restringir localizador do teste ao alerta global. Encaminhados ao mesmo Implementador, sem avanço de etapa.

Novo delta congelado: Implementador confirmou 41/41 E2E (1,2 min), tipos frontend e diff check. Link explícito participa do escopo efetivo do hook sem gravar preferência; novo `company-access-refresh.ts` compartilha revalidação por QueryClient/erro e preserva recuperação global400; teste aponta alerta específico. TDD com envelope real PERMISSION_DENIED e regressão de ACCOUNT_OWNER_REQUIRED400. Backend sem novo delta; provas API6 anteriores preservadas. Mesmo Revisor recebeu o delta; nenhuma aprovação da Etapa 2 ainda.

| Arquivo ou conjunto de arquivos | Responsabilidade |
| --- | --- |
| `backend/src/auth/auth.module.ts`, `backend/src/auth/company-scope.guard.ts` | Exportar o guard e resolver empresas autorizadas em leituras consolidadas, com eventos por domínio. |
| Novos `frontend/src/components/company-filter.ts`, `frontend/src/components/CompanyFilter.tsx` | Estado por tela, resolução do escopo e campo controlado. |
| `frontend/src/features/permissions/screens.ts`, `usePermissions.ts` no mesmo diretório, `frontend/src/main.tsx` | Acesso por empresa elegível, atalhos, página inicial e links com alvo explícito. |
| `frontend/src/components/WorkspaceLayout.tsx` | Autorização do menu e atalhos na Etapa 1, manutenção temporária do seletor e remoção na Etapa 8. |
| `frontend/src/components/FilterPanel.tsx`, `frontend/src/api/client.ts` | Integração nas áreas de filtros vigentes e contratos tipados. Preservar painel somente nas telas que já o utilizam. |
| `frontend/src/features/sales/SalesPage.tsx` | Filtro do Portal, ações por pedido e criação. |
| `frontend/src/features/sales/SaleActionsMenu.tsx` | Remover a escrita de empresa global ao navegar para o Financeiro na Etapa 5. Preservar `saleFinancePath(orderCode)` em `sale-permissions.ts`. |
| `frontend/src/features/crm/CrmPage.tsx`, `AgendaPage.tsx`, `ProposalsPage.tsx`, `CompanyField.tsx` no mesmo diretório | Filtros independentes, criação e vínculos de origem. |
| `backend/src/crm/crm-overview.controller.ts`, `forms.service.ts`, `form.schemas.ts` no mesmo diretório | Lista de gestão de Formulários consolidada e contratos existentes do CRM. |
| `frontend/src/features/crm/forms/FormsPage.tsx`, `FormBuilder.tsx` no mesmo diretório | Filtro, editor e ações no contexto do formulário. |
| Novos `backend/src/customers/customers-overview.controller.ts`, `backend/src/services/services-overview.controller.ts`; módulos e serviços de cada diretório | Rotas consolidadas de cadastros e consultas compartilhadas com as rotas atuais. |
| `frontend/src/features/customers/CustomersPage.tsx`, `CustomerForm.tsx`, `customer-form.css`; `frontend/src/features/services/ServicesPage.tsx`, `ServiceForm.tsx`, `ServiceCreateModal.tsx` | Listagem e escolha de empresa no cadastro, com ações por registro. Preservar consumidores de criação já vinculados a uma empresa. |
| Novo `backend/src/finance/finance-overview.controller.ts`; `finance.module.ts`, `finance-ledger.service.ts`, `finance-ledger.schemas.ts`, `finance-sale-balances.ts`, `finance-read.service.ts` | Consolidar ledger SALE/MANUAL por direção, mantendo helper de saldo e API antiga de vendas. |
| `frontend/src/api/client.ts`, `frontend/src/api/finance-manual.types.ts`; `frontend/src/features/finance/FinancePage.tsx`, `FinanceManualEntryDialog.tsx`, `finance.css`, novo `finance-query-keys.ts` | Consultas/cache do ledger por escopo, Empresa, criação manual com destino singular e operações por empresa do grupo. |
| `frontend/src/features/sales/SalesPage.tsx` | Invalidar ledger consolidado que inclui a empresa alterada ao confirmar/excluir venda ou movimentar recebíveis. |
| Novo `backend/src/reports/reports-overview.controller.ts`; `reports.module.ts`, `report-access.ts`, `reports.schemas.ts`, `reports-read.service.ts`, `reports-csv.service.ts`, `reports-pdf.service.ts`, `reports-pdf.ts` | Escopo por assunto, leitura e exportações consolidadas. |
| `frontend/src/features/reports/ReportsPage.tsx`, `report-definitions.ts` | Assuntos disponíveis, filtros, resumo e exportações coerentes. |
| `frontend/src/features/fiscal/FiscalPage.tsx`, `frontend/src/features/companies/CompanyPage.tsx`, `frontend/src/features/users/UsersPage.tsx`, `AcceptInvitationPage.tsx` no diretório de usuários | Fiscal singular, cadastro de empresa por item e administração da contratação. |
| `frontend/src/features/nilo/NiloPage.tsx`; `frontend/src/features/support/SupportWidget.tsx`, `SupportPanel.tsx`, `SupportHelp.tsx` | Contexto explícito, continuidade de vínculos e acesso à ajuda. |
| `backend/src/support/support.controller.ts`, `support.module.ts` no mesmo diretório | Declarar e registrar ajuda genérica autenticada, preservando guards das rotas operacionais. |
| `frontend/src/features/profile/ProfilePage.tsx`, `frontend/src/features/permissions/NoAccessPage.tsx` | Perfil e saída de telas sem acesso sem depender da seleção global. |
| `frontend/src/components/CompanyPicker.tsx`, `company-scope.ts` no mesmo diretório; `frontend/src/styles.css` | Estilo responsivo das buscas visíveis nas etapas 3/4 e remoção do seletor/estado global na Etapa 8. |

## Etapa 1 — Fundação

### Tarefa 1.1 — Autorizar cada rota e ação em pelo menos uma empresa

**Arquivos:** `frontend/src/features/permissions/screens.ts`, `frontend/src/features/permissions/usePermissions.ts`, `frontend/src/main.tsx`, `frontend/src/components/WorkspaceLayout.tsx`. Criar `frontend/e2e/company-filters-navigation.spec.ts`.

- [x] Criar fixture Playwright com A sem `finance.access` e B com `finance.access`. Interceptar `/auth/me`, `/companies` e rota do Financeiro; validar que `/financeiro` abre com A armazenada na chave legada. Adicionar A com `reports.access` e B com `sales.access` sem nenhuma empresa com ambas; não deve existir acesso ao assunto Serviços fechados.
- [x] Executar `npm run frontend:test:e2e -- company-filters-navigation.spec.ts`. Esperado inicial: falha na abertura do Financeiro por dependência da empresa legada.
- [x] Na fronteira frontend, usar `permissionView` por item. Alterar `menuEntries` e `landingPath` para receberem uma função `(screen: ScreenId) => boolean` em vez de um `ScreenViewer`. Definir `anyCompanyCanOpen` e `companiesWithPermissions` em `usePermissions.ts`, com imports dos tipos de `client.ts`, permissões e `canOpenScreen`:

```ts
export function anyCompanyCanOpen(companies: readonly Company[], screen: ScreenId) {
  return companies.some(company =>
    canOpenScreen(permissionView(companies, company.id).viewer, screen));
}

export function companiesWithPermissions(
  companies: readonly Company[], permissions: readonly PermissionKey[],
) {
  return companies.filter(company => permissions.every(key => company.permissions.includes(key)));
}
```

  `/companies` já publica permissões efetivas: `CompaniesService.list` usa `resolveMemberships` e `presentMembership`; o resolver atribui `ALL_PERMISSIONS` ao titular e o presenter serializa o conjunto. Usar `company.permissions` para chaves exigidas e `accountOwner` para telas com regra de titularidade. Fixtures de titular refletem os dois campos da resposta real.
- [x] Em `SessionGate`, decidir abertura e página inicial com `anyCompanyCanOpen`. Preservar autenticação, perfil, onboarding e `/sem-acesso`. Validar empresa de links na página de destino e manter todas as permissões exigidas naquele contexto. Um parâmetro inválido não rebaixa o link para outro registro. No layout, adotar a função de autorização para menu, grupos, Nero e atalhos, mantendo o seletor legado durante a transição. Páginas ainda não migradas escolhem primeiro item elegível para sua tela se o ID legado não for elegível, evitando consulta inicial proibida.
- [x] Reexecutar o spec e `npm run frontend:typecheck`. Esperado: rota B acessível; caso sem empresa elegível vai para destino permitido; nenhuma permissão composta é obtida pela união de empresas.

### Tarefa 1.2 — Resolução de escopo em backend e frontend

**Arquivos:** `backend/src/auth/auth.module.ts`, `backend/src/auth/company-scope.guard.ts`, novos `frontend/src/components/company-filter.ts`, `frontend/src/components/CompanyFilter.tsx`, `frontend/src/api/client.ts`. Criar `backend/tests/company-filters-scope.test.ts` e `frontend/e2e/company-filters-panel.spec.ts`.

- [x] No backend, testar rota consolidada de CRM com vínculo em A/B e autorização só em B: `?companies=all` resolve `[B]`, `?companyIds=A` retorna `403`, parâmetros simultâneos retornam `400`. Ampliar fixture para 51 empresas autorizadas e conferir que Todas inclui as 51. Caracterizar isolamento entre contratações com e sem vínculo.
- [x] Executar `npm run backend:test -- tests/company-filters-scope.test.ts`. Esperado inicial: 51 empresas falham pelo limite atual.
- [x] Exportar `CompanyScopeGuard` em `AuthModule`. Preservar UUIDs únicos e limite de 50 IDs explícitos. Em `companies=all`, resolver todos os vínculos elegíveis sem impor esse limite ao resultado. Preservar autorização e códigos existentes, incluindo `PERMISSION_DENIED` do CRM quando aplicável. Classificar eventos pelo domínio da rota, sem usar classificação como fonte de política. Conferir eventos de Financeiro, Relatórios, Clientes e Serviços e preservar nomes do Portal/CRM:

```ts
const scopeArea = (entry: string): string =>
  /\/(crm|sales|finance|reports|customers|services)\/overview(?:\/|$)/.exec(entry)?.[1]
  ?? 'company';

const actors = allowed.map(membership => membership.actor)
  .sort((a, b) => a.companyId.localeCompare(b.companyId));
request.companyActors = actors;
request.companyIds = actors.map(actor => actor.companyId);
```

- [x] Definir estes contratos em `company-filter.ts`, importando `companiesWithPermissions` da Tarefa 1.1. Ler `sessionStorage` com tratamento de falhas, chave `gestaonf.company-filter:v1:${userId}:${screen}`, aceitando somente `ALL` ou UUID válido. Não gravar a resolução de um link na preferência:

```ts
export type CompanyFilterScreen = 'sales' | 'finance' | 'crm' | 'agenda'
  | 'proposals' | 'forms' | 'reports' | 'customers' | 'services'
  | 'fiscal-series' | 'fiscal-tax';
export type CompanySelection = 'ALL' | { companyId: string };
export type EffectiveCompanyScope =
  | { kind: 'none' }
  | { kind: 'single'; companyId: string; key: string }
  | { kind: 'all'; companyIds: readonly string[]; key: string };

// Tipo do contrato público do hook useCompanyFilter.
export type UseCompanyFilter = (
  userId: string,
  screen: CompanyFilterScreen,
  eligibleCompanies: readonly Company[] | undefined,
  mode: 'consolidated' | 'single',
  preferenceEligibleIds?: ReadonlySet<string>,
) => {
  rememberedSelection: CompanySelection;
  filterSelection: CompanySelection;
  scope: EffectiveCompanyScope;
  setSelection: (selection: CompanySelection) => void;
  revokeSelection: () => void;
};

export function resolveCompanyScope(
  selection: CompanySelection, eligible: readonly Company[], mode: 'consolidated' | 'single',
): EffectiveCompanyScope {
  const first = eligible[0];
  if (!first) return { kind: 'none' };
  const selected = selection === 'ALL' ? undefined : eligible.find(c => c.id === selection.companyId);
  if (selected || mode === 'single' || eligible.length === 1) {
    const companyId = (selected ?? first).id;
    return { kind: 'single', companyId, key: `company:${companyId}` };
  }
  const companyIds = eligible.map(c => c.id).sort();
  return { kind: 'all', companyIds, key: `all:${companyIds.join(',')}` };
}

export function possibleCreationCompanies(
  companies: readonly Company[], scope: EffectiveCompanyScope,
  requires: readonly PermissionKey[],
): Company[] {
  const eligible = companiesWithPermissions(companies, requires);
  if (scope.kind === 'none') return [];
  if (scope.kind === 'single') return eligible.filter(c => c.id === scope.companyId);
  return eligible.filter(c => scope.companyIds.includes(c.id));
}
```

- [x] Retornar `none` antes de concluir o carregamento de empresas, sem invalidar a preferência enquanto `eligibleCompanies` for indefinido. A lista define opções e escopo da consulta; `preferenceEligibleIds` define validade da preferência na sessão e, por padrão, deriva da lista elegível. No modo consolidado, `filterSelection` cai para `ALL` quando a preferência ainda é válida no módulo, mas não naquela consulta; `rememberedSelection` permanece intacta. Assim, mostrar Todas e consultar uma única empresa são compatíveis. No modo singular, `filterSelection` é a empresa válida ou a primeira elegível, sem opção Todas. Quando preferência perde validade no conjunto de persistência, resetar e anunciar durante uso ativo. Relatórios tem uma chave por módulo. Se `403` invalidar permissões, refazer `['companies']`, descartar resultados antigos e reconsultar só após resolver escopo, evitando ciclo de `403`/nova consulta.
- [x] Em `CompanyFilter.tsx`, criar `select` nativo controlado com rótulo associado via `useId`. Consolidado oferece somente `ALL` e IDs individuais, podendo ocultar com até uma elegível. Fiscal renderiza sempre, sem `ALL`. Criação aceita valor vazio, sem Todas, `required` com múltiplos destinos e `disabled` durante gravação. Clientes/Serviços controlam visibilidade pelo número de empresas acessíveis, não pelo número de destinos de criação. Inserir o campo na área vigente: Formulários, Clientes e Serviços usam `.client-search` sempre visível, sem reintroduzir botão ou painel recolhível; Usuários mantém sua busca sem filtro Empresa.
- [x] Reutilizar `CompanyScopeParam` em `client.ts`; rotas antigas continuam com `X-Company-Id`. Chaves de consulta: `[recurso, user.id, scope.key, filtros, páginaOuCursor]`. Com **Aplicar**, iniciar rascunho em `filterSelection`, marcar campo Empresa quando editado e chamar `setSelection` no submit somente para escolha explicitamente editada. Aplicar outros filtros não grava fallback de assunto. Mudança efetiva reinicia página e revalida filtros dependentes; **Limpar filtros** pode atualizar preferência para o padrão.
- [x] Executar `npm run backend:test -- tests/company-filters-scope.test.ts`, `npm run backend:typecheck` e `npm run frontend:typecheck`. Na primeira página migrada, completar `company-filters-panel.spec.ts` com Tab, seleção por teclado, rótulo, aplicar versus rascunho, recarga e resposta atrasada. Não exibir dados de A ao mostrar B.
- [x] Revisão independente da etapa: nenhuma combinação de permissões entre empresas, nenhum vazamento com usuário B e nenhuma query HTTP com `scope.kind === 'none'`.

## Etapa 2 — Portal de Serviços, CRM, Agenda e Propostas

### Tarefa 2.1 — Portal e pedidos

**Arquivos:** `frontend/src/features/sales/SalesPage.tsx`, `frontend/src/features/permissions/screens.ts`, `frontend/src/components/WorkspaceLayout.tsx`, `frontend/e2e/company-filters-panel.spec.ts`. Criar `frontend/e2e/company-filters-portal.spec.ts`. Depende da autorização de navegação da Tarefa 1.1.

- [x] Na fixture, devolver pedidos A/B com mesmo código. Primeira abertura consulta overview sem `X-Company-Id`; selecionar B consulta vendas com header B. Abrir pedido A via `?editar=<idA>&empresa=<A>` com B lembrada: detalhe usa A e lista conserva B após recarga. Link com empresa B e ID A mostra recurso indisponível.
- [x] Executar `npm run frontend:test:e2e -- company-filters-portal.spec.ts company-filters-panel.spec.ts`. Esperado inicial: seletor ausente do painel e/ou link altera empresa ativa.
- [x] Trocar `multiple/activeCompanyId` pelo escopo local. Usar `api.salesOverview({companies:'all'}, filters)` ou `api.sales(scope.companyId, filters)`. Preservar filtros aplicados, total, paginação, atualização e tags. Criação usa escopo e permissões `sales.access + sales.create`; editor prende destino ao rascunho. Respostas e invalidadores usam empresa e sessão do editor capturadas. `editar` resolve detalhe separadamente da lista.
- [x] Marcar atalhos globais `novo=1` no `QUICK_ACTIONS` e CTA do layout com `origem=atalho`. Eles apresentam opções autorizadas à criação; botão da página respeita filtro local. Remover parâmetros consumidos com `replace`, preservando os outros.
- [x] Preservar o link atual Portal→Financeiro nesta etapa. A Tarefa 5.2 remove a escrita global da navegação e verifica que o Financeiro mantém seu próprio filtro, conservando a pesquisa por `pedido`.
- [x] Reexecutar os dois specs e `npm run frontend:typecheck`. Esperado: pedidos e estados corretos, ação fiscal B usa header B e respostas tardias não alteram seleção.

### Tarefa 2.2 — CRM, Agenda e Propostas

**Arquivos:** `frontend/src/features/crm/CrmPage.tsx`, `AgendaPage.tsx`, `ProposalsPage.tsx`, `CompanyField.tsx`; `ProposalEditor.tsx` para parâmetros dos links de origem; `backend/src/crm/crm-overview.controller.ts`, `frontend/src/api/client.ts`, `backend/tests/company-filters-scope.test.ts` para lookup autorizado da Agenda. Criar `frontend/e2e/company-filters-crm.spec.ts`.

- [x] Testar CRM B → Agenda Todas → Propostas Todas → CRM B. Na Agenda, aplicar A, avançar uma semana, voltar à anterior e conferir A e os limites de data de cada semana. A base atual só tem calendário semanal; não criar modo Lista para satisfazer uma expectativa documental inexistente. Abrir proposta B de cliente/negociação com `empresa=B` e lista A; converter e abrir rascunho via `editar` e `empresa=B`.
- [x] Executar `npm run frontend:test:e2e -- company-filters-crm.spec.ts`. Esperado inicial: estado compartilhado ou filtro local ausente.
- [x] Usar chaves `'crm'`, `'agenda'`, `'proposals'`. Para `all`, chamadas de overview existentes; para `single`, chamadas singulares. Aplicar escopo a responsáveis, formulário, quadro e lista do CRM, e calendário semanal da Agenda. Limpar apenas filtros dependentes incompatíveis. Preservar semana/datas da Agenda e reiniciar paginação ao mudar escopo. Divergência documental conferida pelo Arquiteto no código em 05/12, sem ampliar o produto.
- [x] Derivar criação com `possibleCreationCompanies`, exigindo permissão da tela e `crm.create`, `agenda.manage` ou `proposals.manage`. Para lead, usar ['crm.access', 'crm.create']; crm.edit continua exigida apenas na edição/alteração de oportunidade. Conferido pelo Arquiteto no POST /crm/leads e no catálogo, sem mudar regras de permissão. Cobrir A com access+edit sem create e B com access+create sem edit: em Todas somente B pode criar. Único destino é preenchido; vários exigem escolha antes de carregar contatos/serviços/responsáveis. Ação de registro passa `{ companyId: item.companyId, id: item.id }` a diálogo, comando e cache. Links de origem incluem `empresa` e validam destino antes de consultar; alvo inválido não abre criação genérica.
- [x] Preservar mover do quadro e ocultação de campos sem acesso a serviços. Permissões por linha usam `permissionView(companies, item.companyId)`; criação agregada deriva das opções autorizadas.
- [x] Adicionar GET `/crm/overview/meetings/responsibles` com `@RequirePermission('agenda.access')` e `@scopeDoc()`, sob o guard atual. Validar `scopeOnlySchema` e responder `consolidated(reply, companyIds, this.meetings.overviewResponsibles(companyIds))` com IDs do guard. Resposta `{items:{id,name}[],companyIds:string[]}`, cache privado, deduplicação por usuário já existente. Preservar a rota genérica OR e a singular, sem alterar seus consumidores.
- [x] Criar `api.agendaOverviewResponsibles(scope)` para a Agenda em Todas usando `companies=all`; manter `meetingResponsibles(companyId)` no singular e modal. Validar o responsável pelo resultado do escopo atual e limpar seleção que não exista nele. Não substituir Todas por lista de IDs explícitos com limite 50.
- [x] Ampliar teste HTTP: A+B com `agenda.access`, C apenas `crm.access`, em contratações que permitam essa diferença. Todas deve retornar mesmo conjunto autorizado das reuniões, excluir responsável exclusivo C e deduplicar comum A+B; `companyIds=A,C` deve retornar403. Cobrir Todas com mais de50 empresas elegíveis nessa rota. E2E seleciona responsávelA e mudaB, limpando incompatível. Rodar `npm run backend:test -- tests/company-filters-scope.test.ts` e `npm run frontend:test:e2e -- company-filters-crm.spec.ts`.
- [x] Regressão da recuperação de autorização em Portal/CRM/Agenda/Propostas: um403 atualiza empresas uma vez por falha/escopo; se conjunto não mudar e a consulta continuar recusada, apresentar erro com tentativa explícita, sem ciclo automático. Testar escopo inalterado com403persistente, recuperação quando empresas autorizadas mudam e retry manual posterior. Consultas none continuam desabilitadas; resultados do escopo anterior não são reapresentados.
- [x] Executar o spec e revisão independente de Portal + CRM. Esperado: persistência independente e operações com empresa do registro.

## Etapa 3 — Gestão de Formulários

### Tarefa 3.1 — Listagem consolidada de formulários disponíveis

**Arquivos:** `backend/src/crm/crm-overview.controller.ts`, `form.schemas.ts`, `forms.service.ts`, `frontend/src/api/client.ts`, `frontend/src/features/crm/forms/FormsPage.tsx`, `FormBuilder.tsx`, `frontend/src/styles.css`. Criar `backend/tests/company-filters-forms.test.ts` e `frontend/e2e/company-filters-forms.spec.ts`.

- [x] Usar `seedCompany`, `createHttpApp`, `AuthService.issueTokens` e campos obrigatórios de `crm-form-listing.test.ts`. Usuário tem `forms.access` em A/B e apenas `crm.access` em C. Criar formulários ativos A/B, removido A e ativo C; duas captações em A, uma em B. Busca comum com `limit=1` retorna total 2, contagens 2 e 1 em páginas distintas, sem removidos/C. Caracterizar endpoint de opções CRM com removidos.
- [x] Executar `npm run backend:test -- tests/company-filters-forms.test.ts`. Esperado inicial: nova rota retorna `404`.
- [x] Adicionar GET `/crm/overview/managed-forms`, `@RequirePermission('forms.access')`, schema `formListSchema.extend(scopeQueryFields)` e helper `consolidated` do controller. `FormsService.list` preserva `policy.access(ctx)` e delega a `listForCompanies([companyId], input)`. Na leitura comum:

```ts
const stats = db.select({
  companyId: crmLeadEntries.companyId, formId: crmLeadEntries.formId,
  entryCount: count().as('entry_count'),
  lastEntryAt: max(crmLeadEntries.receivedAt).as('last_entry_at'),
}).from(crmLeadEntries)
  .where(and(inArray(crmLeadEntries.companyId, [...companyIds]), isNotNull(crmLeadEntries.formId)))
  .groupBy(crmLeadEntries.companyId, crmLeadEntries.formId).as('form_stats');
const statsJoin = and(eq(stats.companyId, crmForms.companyId), eq(stats.formId, crmForms.id));
const scope = inArray(crmForms.companyId, [...companyIds]);
```

  Incluir `companyId` no item. Usar escopo e `isNull(crmForms.deletedAt)` na página/contagem. Preservar busca, situação e ordem `updatedAt DESC, id DESC`. Manter `/crm/overview/forms` como opções CRM com `crm.access`.
- [x] Separar escopo da lista e contexto do editor. O campo Empresa entra na busca visível `.client-search`, com disposição responsiva em `styles.css`. Sua troca lembra o escopo imediatamente, mantém termo aplicado e reinicia página; como a lista já carrega na abertura, refaz a consulta. Não restaurar botão de filtro recolhível. Links incluem `editar=<id>&empresa=<id>` ou `formulario=<id>&empresa=<id>`, conforme destino. Novo formulário escolhe destino antes de `FormBuilder`, slug/contexto/logo. Exclusão/situação usam empresa e ID capturados; invalidar listas afetadas. Preservar `/f/:slug`.
- [x] No Playwright, criar formulário B, conferir header B na sugestão/gravação; editar A de Todas com URL explícita e alternar situação B, sem trocar empresas das operações. Verificar link público.
- [x] Executar `npm run backend:test -- tests/company-filters-forms.test.ts tests/crm-form-listing.test.ts tests/crm-forms-routes.test.ts tests/public-forms-http.test.ts`, `npm run frontend:test:e2e -- company-filters-forms.spec.ts` e revisão. Esperado: contratos antigos e consolidados passam.

## Etapa 4 — Clientes e Serviços

### Tarefa 4.1 — Consultas de cadastros

**Arquivos:** novos `backend/src/customers/customers-overview.controller.ts`, `backend/src/services/services-overview.controller.ts`; `customers.module.ts`, `customers.service.ts`, `services.module.ts`, `services.service.ts` nos respectivos diretórios; `frontend/src/api/client.ts`. Criar `backend/tests/company-filters-catalogs.test.ts`.

- [x] Testar GET `/customers/overview?companies=all` e `/services/overview?companies=all` com A/B autorizadas e C sem vínculo. Duplicatas válidas CPF/código em A/B e serviço de outro estado em A. Esperar total/paginação global, duplicatas preservadas e nenhum registro C.
- [x] Executar `npm run backend:test -- tests/company-filters-catalogs.test.ts`. Esperado inicial: rotas inexistentes.
- [x] Controllers read-only usam `AccessGuard`, `CompanyScopeGuard`, `@RequirePermission('customers.access')` ou `services.access`. Registrar módulos. Estender schema existente com `scopeQueryFields` quando estrito e passar ao serviço só filtros, com validação singular. Resposta privada sem cache compartilhado: `{ ...result, companyIds }`.
- [x] Preservar `list` singular como adaptador de `listForCompanies([companyId], input)`. Compartilhar condições atuais de busca/situação, sem mudá-las. Usar a mesma condição de escopo em contagem/itens e ordenação global estável:

```ts
// CustomersService: extrair as expressões de busca e situação do list atual.
const filter = and(
  inArray(customers.companyId, [...companyIds]), statusCondition, searchCondition,
);
const page = db.select().from(customers).where(filter)
  .orderBy(asc(customers.name), asc(customers.id))
  .limit(input.limit).offset(input.page * input.limit);
```

  Em Serviços aplicar a tabela `services` e suas condições existentes. Preservar transformação da página do contrato, tipos e códigos fiscais. Criar `customersOverview(scope, filters)` e `servicesOverview(scope, filters)` no cliente; itens incluem `companyId`.
- [x] Executar `npm run backend:test -- tests/company-filters-catalogs.test.ts`. Esperado: paridade dos contratos de cadastro e isolamento nas consultas consolidadas.

### Tarefa 4.2 — Filtros, criação e ações por item

**Arquivos:** `frontend/src/features/customers/CustomersPage.tsx`, `CustomerForm.tsx`, `customer-form.css`; `frontend/src/features/services/ServicesPage.tsx`, `ServiceForm.tsx`, `ServiceCreateModal.tsx`; `frontend/src/styles.css`. Criar `frontend/e2e/company-filters-catalogs.spec.ts`.

- [x] Fixture: uma empresa esconde campo; duas acessíveis com criação só em B exibem B; duas autorizadas em Todas exigem escolha antes de enviar; A filtrada e autorizada preenche A. Conferir posição País/Empresa via `boundingBox` em 1440 px e ordem em viewport estreito. Serviço consulta códigos municipais da empresa escolhida. Verificar seletor na busca visível e ausência de botão de filtro recolhível.
- [x] Executar `npm run frontend:test:e2e -- company-filters-catalogs.spec.ts`. Esperado inicial: falta campo ou visão Todas.
- [x] Associar consulta ao escopo, preservando pesquisa visível `.client-search` e títulos atuais. Troca de empresa lembra seleção imediatamente, mantém termo já aplicado e reinicia página. Antes da primeira busca, escolher empresa não dispara consulta. Não reintroduzir botão ou painel recolhível. Ajustar disposição responsiva em `styles.css` e estruturar modal por operação:

```ts
type CatalogDialog<T extends { companyId: string }> =
  | { kind: 'create'; companyId: string; choices: readonly Company[] }
  | { kind: 'edit'; item: T };
const companyIdForDialog = dialog.kind === 'edit' ? dialog.item.companyId : dialog.companyId;
```

  Destinos de criação usam permissão da tela e de criar; inicializar único ID ou vazio. Mostrar Empresa à direita de País no grid de endereço, sem duplicar País. Exigir ID autorizado no submit e passá-lo na variável da mutation.
- [x] `ServiceForm` recebe destino singular ou vazio até escolha. Consultas de perfil/contexto fiscal/códigos só rodam com ID válido autorizado. Manter formulário montado; troca em criação limpa valores/consultas dependentes incompatíveis. `canEditPrice` pertence à empresa do modal. `ServiceCreateModal` de origem singular conserva essa empresa.
- [x] Editar, reativar, inativar e criar proposta com empresa do item, em desktop/mobile. Link `/propostas?cliente=<id>&empresa=<id>` exige `proposals.manage` naquela empresa. Invalidar listas consolidadas/singulares afetadas sem escrever resposta de outro escopo na lista atual.
- [x] Executar o spec, `npm run frontend:typecheck` e revisão. Esperado: cadastro, regras municipais, foco, pesquisa visível e edição por empresa preservados.

## Etapa 5 — Financeiro

### Tarefa 5.1 — Consolidar o ledger de contas a receber e a pagar

**Arquivos:** novo `backend/src/finance/finance-overview.controller.ts`; `finance.module.ts`, `finance-ledger.service.ts`, `finance-ledger.schemas.ts`, `finance-sale-balances.ts`, `finance-read.service.ts` no mesmo diretório. Criar `backend/tests/company-filters-finance.test.ts`.

- [x] Caracterizar GET `/finance/ledger` e `/finance/ledger/summary` com `X-Company-Id`, que retornam vendas e manuais, e GET `/finance/receivables` e seu resumo, que continuam vendas. Conferir lista, resumo, cursores e detalhe das origens. Usar `FinanceModule` e DB descartável com migrations vigentes, criando manuais pelos comandos HTTP reais. Incluir membro autorizado só em A e empresa externa. A migração 0060 é da base externa; esta feature não cria migração.
- [x] Fixar relógio em `2026-12-05T01:00Z`, A em `America/Sao_Paulo` e B em `UTC`. Vendas confirmadas de mesmo código: A100 com baixa40; B70 com baixa30 estornada. B tem receita manual15 baixada e despesa manual50 com baixa estornada. A tem despesa manual20 baixada. Vencer vendas e despesa aberta em 04/12; criar venda cancelada excluída. Esperar:

```ts
expect(summary.revenue).toEqual({
  paymentCount: 3, originalAmount: '185.00', paidAmount: '55.00',
  remainingAmount: '130.00', overdueAmount: '70.00',
});
expect(summary.expense).toEqual({
  paymentCount: 2, originalAmount: '70.00', paidAmount: '20.00',
  remainingAmount: '50.00', overdueAmount: '50.00',
});
```

- [x] Conferir Tipo Receita/Despesa/Todos; estados PENDING/PARTIAL/PAID, atraso ONLY/EXCLUDE, bases POSTED/DUE/RECEIPT e busca cliente/período. RECEIPT considera só baixas vigentes. Código de pedido, pagamento, OS, forma e PARTIAL conservam restrição à origem vendas. Grupo de várias parcelas inclui contexto `matchesFilter=false`, mas resumo conta só parcelas filtradas. Percorrer `limit=1` com empate de `entered_at`, sem repetição. Cursor de outro escopo/filtro retorna400. Comparar overview de1 com singular, excetuando metadados/cursor. Todas de usuário sóA não retorna B; explícitoB403. Detalhe/baixa/estorno manual B com headerA não afeta B.
- [x] Executar `npm run backend:test -- tests/company-filters-finance.test.ts`. Esperado red: singular passa e overview404.
- [x] Criar GET `/finance/overview/ledger` e `/finance/overview/ledger/summary`, registrar controller no módulo, usando `AccessGuard`, `CompanyScopeGuard`, `finance.access`, cache privado/no-store. Compor `scopeQueryFields` nos campos de `finance-ledger.schemas.ts` antes de `orderedDates`; tirar escopo do input do serviço e usar IDs do guard. Contrato a declarar no frontend:

```ts
export type FinanceOverviewGroup = FinanceLedgerGroup & {
  companyId: string; companyToday: string;
};
export type FinanceLedgerOverviewList = Omit<FinanceLedgerList, 'items'> & {
  items: FinanceOverviewGroup[]; companyIds: string[];
};
export type FinanceLedgerOverviewSummary = FinanceLedgerSummary & { companyIds: string[] };
```

- [x] Expor `FinanceLedgerService.listForCompanies(companyIds,input)` e `summaryForCompanies(companyIds,filters)` sobre a mesma `projection` UNION ALL SALE/REVENUE e MANUAL/REVENUE|EXPENSE e mesmas `conditions` singulares. Generalizar `financeSaleBalanceRows` para `readonly string[]`, projetar `r.company_id` e restringir IN parametrizado. `FinanceReadService` passa `[companyId]` ao helper, preservando API sales-only. Junção venda usa empresa+ID. Manual restringe `p.company_id` e mantém `financeManualLiveSettlement()` ligado à empresa/parcela. Em candidates, juntar companies por empresa da linha; capturar now uma vez e projetar dia local para régua e atraso:

```ts
const companyToday = sql`(${now.toISOString()}::timestamptz
  AT TIME ZONE COALESCE(c.timezone, 'America/Sao_Paulo'))::date`;
const overdue = sql`p.remaining_amount > 0 AND p.due_on < ${companyToday}`;
```

  `companyToday` é data civil textual. Preservar campos de origem, totais do grupo por suas parcelas e resumo separado revenue/expense por `matches_filter`, sem LIMIT nem compensação entre direções.
- [x] Ordenar página consolidada `(entered_at DESC, kind DESC, group_id DESC, company_id DESC)` e usar predicado cursor simétrico. Agrupar/juntar/presentear por kind+group_id+company_id; parcelas por number. Cursor overview acrescenta `companyId:z.uuid()`, hash de IDs ordenados/filtros validados incluindo type, sem cursor/limit. Preservar microssegundos e cursor/hash wire singulares atuais; adapters singulares não acrescentam metadados novos. Singular delega à mesma leitura interna com desempate de empresa fixo.
- [x] Rodar focal, `npm run backend:typecheck` e revisão independente: paridade singular, direções, fusos, filtros, cursor e isolamento; preservar migrations e regras de escrita.

### Tarefa 5.2 — Filtro, criação e operações no Financeiro

**Arquivos:** `frontend/src/api/client.ts`, `frontend/src/api/finance-manual.types.ts`; `frontend/src/features/finance/FinancePage.tsx`, `FinanceManualEntryDialog.tsx`, `finance.css`, novo `finance-query-keys.ts`; `frontend/src/features/sales/SaleActionsMenu.tsx`, `SalesPage.tsx`. Diálogos de detalhe/baixa conservam interfaces com companyId; mudar o alvo fornecido. Criar `frontend/e2e/company-filters-finance.spec.ts`.

- [x] Testar Todas inicial e B só após Aplicar. Cruzar Tipo Todos/Receita/Despesa com ambos escopos, origens, contador de parcelas filtradas e paginação; dois dias locais para régua de vencimento. Cartões de totais são N/A na interface vigente, removidos por trabalho paralelo anterior; totais por direção são verificados na API (5.1). Portal de pedidoA sem preferência Financeiro busca em Todas com código repetido A/B, sem abrir detalhe; B lembrada e código sóA mantémB e vazio. Confirmar/excluir vendaA deve invalidar cache overview antes de reabrir Financeiro.
- [x] Testar Lançar valor em Todas com dois destinos: sem escolha não consulta empresa/lookup nem envia POST. EscolherB habilita lookupB e despesa POST headerB; Ver lançamento abre parcelaB e lista mantémTodas. Único elegível preenchido; filtroB limita destinoB; B sem criar oculta botão mesmo seA pode. Operações SALE A e MANUAL B usam empresas capturadas para detalhe/baixa/estorno/datas aplicáveis. Rodar E2E antes da mudança; esperado red por empresa do cabeçalho.
- [x] Declarar tipos overview em `finance-manual.types.ts`. No client usar serializador ledger em `financeLedgerOverview(scope:CompanyScopeParam,filters:FinanceLedgerFilters,cursor:string|null,limit=20)` e `financeLedgerOverviewSummary(scope,filters)` nas novas rotas. Preservar todos métodos singulares e API sales-only.
- [x] FinancePage usa hook finance com empresas `finance.access`; Empresa integra rascunho/Aplicar, limpar voltaTodas. Overview recebe all ou companyIds de umUUID; none desabilita lista/resumo. Resetar cursores por filtro/escopo. Régua usa `group.companyToday`, removendo perfil consultado apenas para calcular today. Manter lista única, filtro Tipo e contador de parcelas existente, calculado do resumo com o mesmo escopo e filtros da lista. Preservar a remoção paralela dos cartões, sem restabelecê-los para atender à fotografia antiga do Plan; não criar abas.
- [x] Portal não transmite empresa nem altera escopo do Financeiro, nem temporariamente. Preservar helper de pesquisa pelo pedido e retirar escrita de sessão:

```ts
const goToFinance = () => navigate(saleFinancePath(orderCode));
```

- [x] Estados de detalhe/baixa recebem `companyId` do grupo. Vendas verificam finance.receive/reverse/edit_dates da linha; manuais finance.manual_settle/manual_reverse mais finance.access na mesma empresa. Capturar IDs/empresa ao abrir. Toast guarda empresa+parcela para Ver lançamento. Sucesso invalida consultas da empresa capturada sem alterar filtro.
- [x] Modal de criação usa destinos do escopo aplicado e predicado `canCreateManualEntry` vigente (finance.access+finance.manual_create+customers.access na mesma empresa). Trocar activeCompanyId por initialCompanyId derivado: Todas vários começa vazio; um destino ou singular autorizado preenche. Lookup/perfil/envio só com ID válido selecionado; conservar fornecedor, parcelamento, baixa inicial, idempotência e limpeza dependente na troca. Criar mantém filtro e oferece detalhe na empresa criada.
- [x] Definir prefixos/chaves overview em `finance-query-keys.ts`: `[prefixo,userId,companyIdsOrdenados,filtros,cursor?]`. Usar predicado em invalidadores FinancePage e SalesPage, preservando invalidações singulares:

```ts
export function isFinanceOverviewFor(
  key: readonly unknown[], userId: string, companyId: string,
): boolean {
  const [kind, owner, companyIds] = key;
  return owner === userId
    && (kind === 'finance-ledger-overview' || kind === 'finance-ledger-overview-summary')
    && Array.isArray(companyIds) && companyIds.includes(companyId);
}
```

- [x] Rodar `npm run frontend:test:e2e -- company-filters-finance.spec.ts company-filters-portal.spec.ts`, `npm run frontend:typecheck` e revisão: duas direções, independência Portal/Financeiro, destino de criação e operações de origem.

## Etapa 6 — Relatórios

### Tarefa 6.1 — Escopo por assunto, consulta e opções

**Arquivos:** novo `backend/src/reports/reports-overview.controller.ts`; `reports.module.ts`, `report-access.ts`, `reports.schemas.ts`, `reports-read.service.ts`; `frontend/src/api/client.ts`. Criar `backend/tests/company-filters-reports.test.ts`.

- [x] Fixture A/B/C: A/B têm `reports.access` e origem do assunto; C tem apenas `reports.access`. Verificar oito assuntos sem C. Em taxas, A tem 1 perda em 1 decisão e B tem 1 em 9; esperar perdas 2, decisões 10, taxa `20.00` e duas linhas de perda. Preservar CPF/código repetidos em catálogos. Reuniões têm instantes nas bordas do dia local. Verificar cursor de outro escopo ou filtro: overview responde `400 { statusCode, code: 'REPORT_CURSOR_INVALID', message }`; rota legada mantém o corpo atual sem `code`. Verificar opções com permissões distintas.
- [x] Recebimento de serviços preserva a fonte vigente `receivable_movements` de vendas. Incluir receita manual baixada no período: aparece no ledger financeiro, mas permanece fora desse relatório. O commit fee9a32 ampliou Financeiro e não mudou o contrato dos assuntos de Relatórios; não absorver manuais ou criar assunto novo nesta feature.
- [x] Executar `npm run backend:test -- tests/company-filters-reports.test.ts`. Esperado inicial: rotas consolidadas retornam `404`.
- [x] Criar GET `/reports/overview/:type`, `/reports/overview/:type/options`, `/reports/overview/:type/pdf` e `/reports/overview/:type/csv`. CSV aceita os dois catálogos que já têm formato. Preservar rotas legadas. Usar `CompanyScopeGuard`, `@RequirePermission('reports.access')` e validação de `type`. Encaminhar atores, modo validado da query e `routeEntry(request)` a `reportViewActors` em `report-access.ts`. UI singular usa `companyIds` com um UUID; Todas compara conjunto efetivamente autorizado ao assunto:

```ts
// report-access.ts: acrescentar can/PermissionDeniedException ao import de actor.js.
export function reportViewActors(
  actors: readonly Actor[], type: ReportType,
  mode: 'all' | 'explicit', entry: string,
): readonly Actor[] {
  if (mode === 'explicit') {
    for (const actor of actors) requireReportView(actor, type, entry);
    if (actors.length) return actors;
  } else {
    const eligible = actors.filter(actor =>
      can(actor, 'reports.access') && can(actor, REPORT_PERMISSIONS[type]));
    if (eligible.length) return eligible;
  }
  throw new PermissionDeniedException(REPORT_PERMISSIONS[type]);
}
```

  Nas opções, aplicar `REPORT_OPTION_PERMISSION[field]` aos atores autorizados ao assunto. Validar vínculo de `customerId`/`serviceId` com empresa elegível ao campo. Para `assignedUserId`, calcular E(X) = empresas da consulta em que o leitor tem `REPORT_OPTION_PERMISSION.assignedUserId` e X possui vínculo em `company_users` em qualquer status (ex-membros `INACTIVE` continuam filtráveis, como na rota legada); as opções do campo usam o mesmo critério; o filtro equivale a `responsável = X AND scoped.company_id IN E(X)`, de modo que empresas fora de E(X) não contribuem linhas nem totais (Todas = união dos singulares válidos). E(X) vazio, cliente ou serviço fora das empresas permitidas ao campo geram `400` de filtro. `companyIds`/`scopeVersion` continuam sendo o conjunto da consulta. Testar leitor com `crm.access` só em A e X com linhas em A e B: Todas = singular A; singular B = `400`. Testar X com vínculo `INACTIVE` em A e linhas históricas em A: listado nas opções e filtrável em Todas e no singular A. (Decisão do Arquiteto em 05/12/2026, sem mudança de regra de negócio.)
- [x] Generalizar oito definições de `ReportsReadService` com CTE de empresas/fusos autorizados. Singular usa mesmo construtor de linhas/resumo e preserva campos públicos. Consolidado retorna também `companyIds`, `scopeVersion` e `rowTimezone` interno onde houver instante. Versão vincula usuário, assunto, empresas e filtros canônicos, excluindo limite/cursor:

```ts
const authorizedIds = actors.map(actor => actor.companyId).sort();
const scopedIds = sql.join(authorizedIds.map(id => sql`${id}::uuid`), sql`, `);
const reportScope = sql`
  SELECT id AS company_id, timezone FROM companies WHERE id IN (${scopedIds})
`;
const localPeriod = (column: SQL, from: string, to: string) => sql`
  ${column} >= (${from}::date::timestamp AT TIME ZONE scoped.timezone)
  AND ${column} < ((${to}::date + 1)::timestamp AT TIME ZONE scoped.timezone)
`;
const scopeVersion = createHash('sha256').update(JSON.stringify({
  userId: actors[0].userId, type, companyIds: authorizedIds, filters,
})).digest('hex');
```

  Cada definição liga `report_scope scoped` à própria empresa. Datas civis continuam comparadas como `date`. CTE retorna empresa única; mesma base `report_rows` serve a cálculo e itens. Taxas calculam sobre decisões totais e aplicam `decisionStatus=target` apenas às linhas detalhadas. Leads únicos são identificados por empresa, sem deduplicar documento. Catálogos totalizam quantidades/estados, sem somar preço sugerido. Preservar ordem global por `(_order, id)`, precisão de `_sort` e cursor com hash de escopo/filtros (`scopeVersion`). Cursor malformado ou de hash diferente gera, só no overview, `400 REPORT_CURSOR_INVALID`, mesmo padrão de `FINANCE_OVERVIEW_CURSOR_INVALID`.
- [x] Executar teste focal. Esperado: oito assuntos, agregação, filtros, autorização e fusos corretos.

### Tarefa 6.2 — Exportação fiel e filtro local

**Arquivos:** `backend/src/reports/reports-read.service.ts`, `reports-csv.service.ts`, `reports-pdf.service.ts`, `reports-pdf.ts`, `reports-overview.controller.ts`; `frontend/src/features/reports/ReportsPage.tsx`, `report-definitions.ts`; `frontend/src/api/client.ts`. Criar `frontend/e2e/company-filters-reports.spec.ts`.

- [x] Ampliar HTTP da tarefa anterior: usuário lê A+B e exporta só A; Todas retorna `403` sem arquivo. Conceder exportação B, reconsultar/exportar e comparar linhas, números e estados. Revogar acesso entre consulta/exportação e exigir recusa/escopo alterado, sem arquivo parcial. Limite vale para o conjunto. PDF usa linhas/resumo da mesma leitura: conferir entrada da montagem, assinatura `%PDF-` e ausência de coluna Empresa no layout. CSV preserva BOM, cabeçalhos, contagens e escape.
- [x] Executar `npm run backend:test -- tests/company-filters-reports.test.ts`. Esperado inicial: exportação consolidada indisponível.
- [x] Exigir `scopeVersion` da consulta no endpoint de exportação consolidada. Recalcular versão a partir de atores autorizados à consulta/filtros; comparar antes de stream/PDF, depois exigir direito de exportação de cada ator:

```ts
if (input.scopeVersion !== acceptedScopeVersion) {
  throw new ConflictException({
    code: 'REPORT_SCOPE_CHANGED',
    message: 'O acesso às empresas mudou. Atualize o relatório para exportar.',
  });
}
for (const actor of viewActors) requireReportExport(actor, type, entry);
```

  Excluir `scopeVersion` dos filtros do próprio hash. Não reduzir atores por permissão de exportação. Reutilizar `report_rows`, filtro alvo das taxas e ordenação em `readAll`/`exportRows`; preservar limites, streaming/batches e proteção de células. Cabeçalho PDF consolidado usa **Todas as empresas** como contexto; conteúdo conserva colunas do assunto. Instantes usam `rowTimezone` quando disponível e fallback atual. Não exportar campos técnicos como colunas.
- [x] `ReportsPage` oferece assunto quando existe empresa com `reports.access` e `REPORT_PERMISSIONS[type]` juntas. Usar essa elegibilidade no hook de Relatórios, passando como `preferenceEligibleIds` a união das empresas elegíveis a pelo menos um assunto, sempre avaliando a combinação na mesma empresa. Troca de assunto e aplicação de outros campos sem editar Empresa não gravam fallback. No mês inicial de Todas, propor mês civil no fuso do navegador; backend interpreta por empresa conforme assunto. Em empresa única, conservar mês inicial no fuso dela. Revalidar opções e cursor, distinguindo rascunho/aplicado. UI usa overview também no singular, com um UUID, para versão uniforme; API legada permanece.
- [x] Indicar exportação indisponível se faltar permissão em alguma empresa consultada. Enviar versão do resultado e filtros aplicados. Em `REPORT_SCOPE_CHANGED`, invalidar, informar e reconsultar. Preservar `ReportMetrics`, formatos/colunas e estado de assunto sem acesso. Em `403` ou `REPORT_CURSOR_INVALID` da consulta, descartar cursores, invalidar caches do escopo falho, revalidar empresas uma única vez e oferecer nova tentativa explícita, sem ciclo, como no Financeiro; outros `400` seguem erro comum.
- [x] Playwright verifica assuntos com elegibilidade diferente: lembrar A em X, abrir Y onde só B é elegível, aplicar outro filtro sem editar Empresa e voltar a X mantendo A; revogar A de todos os assuntos deve resetar para Todas. Conferir PDF/CSV com mesmo escopo, intervalo, filtros e versão. Executar teste backend focal, `npm run frontend:test:e2e -- company-filters-reports.spec.ts`, `npm run backend:typecheck` e `npm run frontend:typecheck`. Revisor confere soma por assunto, exportação e ausência de nova divisão por empresa.

## Etapa 7 — Fiscal, Administração, Nero e suporte

### Tarefa 7.1 — Fiscal e Empresas

**Arquivos:** `frontend/src/features/fiscal/FiscalPage.tsx`, `frontend/src/features/companies/CompanyPage.tsx`. Criar `frontend/e2e/company-filters-administration.spec.ts`.

- [x] Fixture A/B: A só tem Séries e B só tem Tributação. Esperar campo com opção única sem Todas em cada tela, chamada na empresa correta e gravação na empresa que abriu modal. Em Empresas, abrir B da lista e conferir perfil/logo/certificado B.
- [x] Executar `npm run frontend:test:e2e -- company-filters-administration.spec.ts`. Esperado inicial: Fiscal depende do cabeçalho.
- [x] Fiscal usa `useCompanyFilter(user.id, mode === 'series' ? 'fiscal-series' : 'fiscal-tax', eligible, 'single')`, exigindo `fiscal.series` ou `fiscal.tax`. Consultar só em `single`; passar empresa a detalhe, série, perfil e serviço. Modais conservam destino de origem. Troca respeita proteção de rascunho, limpa dependências incompatíveis e fica bloqueada durante gravação. Em Empresas, remover `is-current`/Empresa selecionada; `modal.companyId` define consulta/edição.

### Tarefa 7.2 — Administração sem empresa ativa

**Arquivos:** `frontend/src/features/users/UsersPage.tsx`, `AcceptInvitationPage.tsx` no mesmo diretório; `frontend/e2e/company-filters-administration.spec.ts`.

- [x] Adicionar duas contratações do titular: A/B em uma e C em outra; D é empresa na qual ele é convidado. Lista A/B reúne membros/convites. A outra contratação segue acessível por contexto de conta, sem filtro Empresa. Comando B usa conta A/B, nunca C. Ser convidado em D não dá acesso à administração de sua contratação.
- [x] Derivar `accountId` administráveis por `accountOwner`, confirmando em `api.accounts()`, sem empresa ativa. Única contratação é automática; várias têm navegação explícita por contratação, `?contratacao=<id>` validado, mantendo conjunto completo das empresas em cada uma. Chave `[managed-users, user.id, accountId, busca, página]`; comandos/modal/capacidade prendem conta de origem. Convite não pré-seleciona empresa pela navegação; preservar seleção de empresas do formulário. Remover escrita de empresa global em `AcceptInvitationPage`; `SessionGate` resolve tela após aceite.
- [x] Executar o spec. Esperado: empresas juntas por contratação, cotas/contextos isolados.

### Tarefa 7.3 — Nero, suporte, perfil e sem acesso

**Arquivos:** `frontend/src/features/nilo/NiloPage.tsx`; `frontend/src/features/support/SupportWidget.tsx`, `SupportPanel.tsx`, `SupportHelp.tsx`; `backend/src/support/support.controller.ts`, `support.module.ts`; `frontend/src/features/profile/ProfilePage.tsx`, `frontend/src/features/permissions/NoAccessPage.tsx`, `frontend/src/main.tsx`, `frontend/src/api/client.ts`. Criar `frontend/e2e/company-filters-context.spec.ts`.

- [x] Testar `/nero?empresa=B`, QR/confirmação B, empresa C sem acesso e entrada geral com várias elegíveis sem escolha silenciosa. Desconectar B preserva A. Suporte abre ajuda em Todas sem empresa; não consulta conversa até alvo explícito; conversa/ação A continuam em A e revogação impede ação. Cobrir perfil/sem acesso.
- [x] Em `NiloPage`, resolver URL ou contexto singular autorizado; único elegível pode ser automático. Alvo informado inválido bloqueia sem fallback. Entrada geral com várias empresas oferece links de navegação para os contextos elegíveis do cartão de conexão existente, com nome e `?empresa=<id>`, sem estado de filtro ou alteração do formato da conversa. Preservar `/nilo` e parâmetro no redirecionamento. Retirar instrução antiga sobre cabeçalho; manter vínculo, conversa e uma hora de inatividade. Consultas, QR/polling/confirmação/remoção usam empresa capturada na operação. Nenhum arquivo da conversa WhatsApp muda.
- [x] Separar ajuda estática do contexto da conversa no `SupportWidget`. Página singular/única elegível `support.assistant` informa alvo; Todas com várias não seleciona uma empresa. Ajuda fica acessível e entrada em conversa/ação identifica destino. Painel mantém empresa até fechar ou seleção explícita; cache/chamadas por usuário+empresa. Para ajuda genérica, declarar `SupportHelpGeneralController` em `support.controller.ts` e registrá-lo em `support.module.ts`. GET `/support/general-help` e `/support/general-help/:id` usam `AccessGuard` e `SupportHelpCatalog` atual, devolvendo só catálogo/artigos, com `to: null` sem empresa. Preservar rotas antigas; `SupportHelp.tsx` usa variante genérica sem `companyId`. Conversa, ações e dados operacionais permanecem sob `CompanyGuard`.
- [x] Perfil deixa de guardar empresa global. `NoAccessPage` usa `anyCompanyCanOpen` para saída e ajuda genérica de orientação. Nome/avatar são do usuário. Preservar onboarding.
- [x] Executar `npm run frontend:test:e2e -- company-filters-context.spec.ts company-filters-administration.spec.ts`, `npm run backend:test -- tests/nero-sales-conversation.test.ts`, `npm run backend:typecheck` e `npm run frontend:typecheck`. Conferir seleção/timeout no código e guia do WhatsApp. Simulação de interface não comprova homologação Meta. Revisor confere que nenhum fluxo recebe empresa por acaso.

## Etapa 8 — Corte do cabeçalho e validação final

### Tarefa 8.1 — Remover a seleção legada

**Arquivos:** `frontend/src/components/WorkspaceLayout.tsx`, `CompanyPicker.tsx`, `company-scope.ts`, `frontend/src/styles.css`, páginas migradas, `frontend/src/features/permissions/usePermissions.ts`, `frontend/src/main.tsx`. Criar `frontend/e2e/company-filters-cutover.spec.ts`.

- [x] Em desktop/mobile, navegar por todas as telas. Cabeçalho sem seletor; filtros e atalhos locais disponíveis. Semear `gestaonf.companyId` de outra sessão e conferir ausência de efeito. Em Todas, medir chamada única de consulta por lista, além de resumo/opções previstos. Verificar foco/layout no mobile.
- [x] Executar `npm run frontend:test:e2e -- company-filters-cutover.spec.ts`. Esperado inicial: seletor ainda presente.
- [x] Remover `CompanyPicker`, props legadas `companyId/onCompanyChange/allowMultiple/scope` e redirecionamento `changeCompany` do layout. Quando necessário, contexto opcional `supportCompanyId?: string` é passado explicitamente. Preservar perfil/sessão. Remover CSS `.header-company*` sem consumidor. Remover `company-scope.ts` só após migrar usos; qualquer detecção de overview remanescente vai ao novo mecanismo. Remover `storedCompanyId` e efeitos de gravação/remoção da chave legada. Não limpar sessão inteira.
- [x] Conferir buscas e integridade do diff:

```powershell
rg -n "CompanyPicker|storedCompanyId|storedCrmOverviewCompany|gestaonf\.companyId|gestaonf\.companyView|useCompanyScope" frontend/src
rg -n "<WorkspaceLayout|supportCompanyId" frontend/src
git diff --check
```

  Primeira busca: nenhum resultado de produção (exit 1 do `rg` significa ausência, esperada). Segunda: contexto explícito apenas onde necessário. Diff sem erros. Corrigir referências de CSS/ajuda diretamente invalidadas pela remoção.

### Tarefa 8.2 — Verificar integração, desempenho e entrega

- [x] No PostgreSQL de teste, combinar permissões diferentes entre empresas, empresa externa e revogação durante uso. A pode Financeiro, B pode Relatórios/Clientes, mas nenhuma combina `reports.access` e `finance.access`: Recebimentos só fica disponível ao existir combinação na mesma empresa. Com CRM/Vendas em B, criar proposta, converter e abrir pedido B com empresa explícita. Ao ir ao Financeiro, conservar Todas ou a escolha própria já lembrada pela tela; a parcela B aparece quando incluída nesse escopo. O link do Portal não muda essa escolha.
- [x] Rodar `npm run typecheck`, `npm run permissions:test`, `npm run db:check`, `npm run frontend:build`, `npm run backend:test` e `npm run frontend:test:e2e -- company-filters`. Esperado: validações passam; falhas preexistentes só são distinguidas com reprodução/evidência. Registrar skips e simulações de integração separadamente. Não repetir suíte completa sem mudança/falha que justifique.
- [x] Medir latência/chamadas em Todas para Portal, CRM, Financeiro e Relatórios: pelo menos duas empresas com mais de uma página e fixture de 51 empresas no escopo. Em banco de teste, usar `EXPLAIN (ANALYZE, BUFFERS)` no Financeiro e relatório de maior custo observado. Registrar tempo/cardinalidade/paginação; índice exige medição de gargalo. Em build de produção, conferir interação de abrir/aplicar filtros, trocas repetidas, teclado, viewport estreito e CPU 4×. Preservar movimento reduzido do painel.
- [x] Revisor confere objetivo integrado, critérios, deltas preexistentes e paridade singular. Encaminhar bloqueios ao agente responsável e reexecutar casos pertinentes. Explicitar limites de integrações simuladas.
- [x] Após aprovação integrada, remover só os temporários listados abaixo e saídas próprias verificadas. Se usuário adotou um arquivo durante execução, preservar. Antes de excluir diretório de saída, confirmar caminho absoluto dentro do workspace e titularidade; não apagar `coverage`/`test-results` compartilhados. Conferir `git status --short` e `git diff --check`.

```text
backend/tests/company-filters-scope.test.ts
backend/tests/company-filters-forms.test.ts
backend/tests/company-filters-catalogs.test.ts
backend/tests/company-filters-finance.test.ts
backend/tests/company-filters-reports.test.ts
frontend/e2e/company-filters-navigation.spec.ts
frontend/e2e/company-filters-panel.spec.ts
frontend/e2e/company-filters-portal.spec.ts
frontend/e2e/company-filters-crm.spec.ts
frontend/e2e/company-filters-forms.spec.ts
frontend/e2e/company-filters-catalogs.spec.ts
frontend/e2e/company-filters-finance.spec.ts
frontend/e2e/company-filters-reports.spec.ts
frontend/e2e/company-filters-administration.spec.ts
frontend/e2e/company-filters-context.spec.ts
frontend/e2e/company-filters-cutover.spec.ts
```

## Rastreabilidade de aceite

| Spec §9 | Tarefas | Evidência mínima |
| --- | --- | --- |
| 1. Cabeçalho e navegação | 1.1, 7.3, 8.1 | Cabeçalho sem seletor, rota B sem permissão em A, perfil/onboarding e atalhos. |
| 2. Preferência independente e Fiscal singular | 1.2, 2.2, 7.1, 8.2 | CRM/Agenda/Propostas independentes; Fiscal sem Todas e com destino de gravação. |
| 3. Financeiro | 5.1, 5.2 | Vendas, receitas/despesas manuais, totais por direção na API e contador de parcelas na interface, cursor por escopo, criação com destino, código repetido e filtro independente do Portal; operação pela empresa do lançamento. |
| 4. Relatórios | 6.1, 6.2 | Oito assuntos, taxas pelas bases totais, fusos, exportação integral autorizada e sem nova divisão por empresa. |
| 5. Cadastros | 4.1, 4.2 | Todas, posição do campo, autorização de criação, edição por registro e pesquisa visível preservada. |
| 6. CRM, Agenda, Propostas, Formulários | 2.2, 3.1 | Escopo por tela, publicação, links, contagens e conversão na empresa correta. |
| 7. Empresas, Usuários, Nero e suporte | 7.1–7.3 | Contextos por empresa/contratação, vínculo/conversa do Nero e suporte autorizado. |
| 8. Isolamento | 1.1–1.2, 3.1–6.2, 8.2 | Negativas HTTP, corrida de filtros e escopo atualizado após mudança de acesso. |

## Auto-revisão do Plan

Cobertura conferida contra as seções 3–9 da Spec. O corte ocorre após migrar os consumidores conhecidos do cabeçalho. Rotas singulares são preservadas. Filtros, listas, exportações e paginação mantêm autorização por empresa. O mapa e os testes incluem as sobreposições verificadas, preservando arquivos de outras funcionalidades. Os nomes `pedido`, os módulos citados e a origem das permissões efetivas foram conferidos no código.

**Base e sobreposições:** início da execução em `6219b07`, com busca sempre visível nos cadastros. Durante a Etapa 1 entrou o commit alheio `fee9a32` — Contas a receber/pagar: ledger SALE/MANUAL, migração 0060 e fornecedor são agora parte da base e devem ser preservados. A Etapa 5 foi atualizada pelo Arquiteto para esse contrato; Relatórios mantém fontes vigentes por assunto. Comparar novos deltas antes de cada etapa. Esta feature não cria migração.

**Dependência de código em movimento:** nenhuma pergunta de negócio impede as etapas independentes. Se o Financeiro mudar de contrato antes da Etapa 5, o Arquiteto atualiza essa etapa com a evidência do contrato real antes de sua execução.

**Fora do escopo:** transferir registros entre empresas, mudar escrita/regras de lançamento manual, mudar a conversa do Nero, adicionar formatos de exportação ou mudar permissões de negócio. O fluxo de arquitetura termina neste Plan; implementar exige pedido próprio do usuário, seguindo [[Fluxo de Desenvolvimento]].
