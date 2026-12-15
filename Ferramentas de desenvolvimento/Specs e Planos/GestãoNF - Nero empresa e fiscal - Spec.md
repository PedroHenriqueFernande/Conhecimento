# GestãoNF - Nero empresa e fiscal - Spec

- **Data:** 07/12/2026
- **Status:** Aprovada pelo Pedro em 07/12/2026, com os acréscimos do Arquiteto.
- **Base:** `main`, HEAD `af83160`. Revisada em 07/12/2026 (D9) sobre bef3bd0, que passou a ler o ambiente da prontidão de companies.nfse_environment.
- **Escopo técnico:** backend (NestJS + Fastify + Drizzle/PostgreSQL). Só leitura. Sem mudança de frontend.
- **Criticidade:** moderada (dados fiscais que alimentam a NFS-e, isolamento entre empresas).
- **Spec irmã:** GestãoNF - Nero usuários - Spec (C1).

## 1. Contexto

No teste de 06/12 o Nero respondeu "Ainda não consigo…" a pedidos sobre a empresa e a parte fiscal (tabela `nero_messages`, 13:46 e 13:49). Hoje esses dados só aparecem no site:

- **Empresa:** `CompaniesService.get` (`backend/src/companies/companies.service.ts:37-42`). Tela com `company.access` (`packages/permissions/src/screens.ts:21`); gravação com `company.edit` (`companies.controller.ts:150-157`). Campos em `companies.schemas.ts:92-115`. Quase todos alimentam a NFS-e: razão social ou nome fantasia, CNPJ, e-mail, endereço, município, UF, IM e opção pelo Simples (`fiscal/nfse-preview.service.ts:39-45`).
- **Certificado A1:** `CertificateService.view` (`fiscal/certificate.service.ts:161-168`), lido com `company.access` (`fiscal/certificate.controller.ts:17`). Não devolve segredo.
- **Prontidão para emitir:** `NfseReadinessService.check` (`fiscal/nfse-readiness.service.ts:19-57`), com política "qualquer uma de" `sales.nfse_issue`, `sales.nfse_edit`, `fiscal.series` (:20). Só lê o banco. O teste de conexão (`connection`, :61) chama a API nacional e fica fora.
- **Séries e numeração:** `FiscalService.listSeries` e `getSeries` (`fiscal/fiscal.service.ts:29-50`). `getSeries` traz a trava (`seriesConfigurationLocked`, :115-126) e até 100 ajustes com o nome do autor. Tela com `fiscal.series` (`screens.ts:23`).
- **Controle de tributação:** `FiscalService.listTaxProfiles` (`fiscal.service.ts:163-170`), perfis com revisões. A revisão vigente é escolhida em `resolveTax` pela maior `effective_from` até a competência (:247-269). Tela com `fiscal.tax` (`screens.ts:24`).
- A API de listagem de séries e de perfis aceita também `sales.create` (`fiscal.controller.ts:18,53`), porque o formulário de venda precisa escolher série e regra.
- O orquestrador só executa leituras presentes no catálogo filtrado (`assistant/agent-orchestrator.service.ts:104,142,150`).

## 2. Escopo

**Dentro:**
1. `consultar_empresa` (`company.access`): dados cadastrais e fiscais, certificado A1 (situação e validade) e prontidão para emitir NFS-e no ambiente do Tipo de emissão da empresa (homologação ou produção), esta última só para quem tem uma das chaves exigidas pela prontidão.
2. `consultar_series` (`fiscal.series`): séries, série padrão, próximo número, trava e histórico de ajustes com autor.
3. `consultar_tributacao` (`fiscal.tax`): perfis com a revisão vigente (alíquotas e retenção de ISS sugerida) e a próxima revisão agendada.
4. Prompt: temas, `NOT_ALLOWED_GUIDANCE`, texto fixo para alterações e bump de `NERO_PROMPT_VERSION`.
5. Testes de leitura, isolamento (2 empresas no mesmo número, inclusive titular numa conta e membro em outra) e avaliação live.

**Fora:** qualquer gravação (editar empresa, logo, certificado, criar ou editar série, definir série padrão, alterar o próximo número, criar ou alterar regra de tributação ou revisão), teste de conexão com a API nacional e PDF de nota. Pedidos de alteração recebem o texto fixo da seção 10.3.

## 3. Relação com outras entregas

- **Specs A e B** (aprovadas, não implementadas, ordem A → B): sem dependência funcional. Os pontos de contato são arquivos compartilhados: `assistant/tools/index.ts`, `assistant/assistant.module.ts`, `assistant/prompt.ts` e as fixtures (`backend/tests/nero-sales-fixture.ts`, `backend/tests/nero-company-isolation.test.ts`).
- **C1 (Nero usuários):** independente. As duas editam a lista de `prompt.ts:20` e a regra de "só no site". Quem for implementada primeiro cria a constante `ONLY_ON_WEB_GUIDANCE`; a outra só acrescenta seus temas.
- **Ordem recomendada:** A → B → C2 → C1. Por ser só leitura, a C2 pode ir em qualquer posição, inclusive antes de A, se o Pedro preferir. A única exigência é não implementar em paralelo com outra Spec que edite os mesmos arquivos sem combinar a integração.
- **Coordenação:** cada Spec acrescenta seus registros em `createToolRegistry` e seus serviços em `ReadServices` sem reordenar os existentes, e faz seu próprio bump de `NERO_PROMPT_VERSION` no formato `AAAA-MM-DD.N` (`prompt.ts:4`), com a data da implementação, sem reutilizar valor publicado.
- **`backend/tests/nero-company-isolation.test.ts`** (aprovado, no working tree) é a base do teste de isolamento da seção 14.

## 4. Decisões

- **D1 — Permissão da tela, não da API.** `consultar_series` usa só `fiscal.series` e `consultar_tributacao` só `fiscal.tax`. O `sales.create` da API existe para o formulário de venda escolher série e regra; as operações de venda do Nero já resolvem série e regra por dentro. Assim o Nero nunca mostra uma tela inteira a quem não tem acesso a ela no site.
- **D2 — `company.access` para a empresa.** O `GET /companies/current` aceita qualquer membro (`companies.controller.ts:144-148`) só porque o cabeçalho do site precisa do nome e do logo. Para o Nero vale a permissão da tela.
- **D3 — Prontidão condicionada.** O bloco de prontidão entra na saída de `consultar_empresa` só quando o `Actor` tem `sales.nfse_issue`, `sales.nfse_edit` ou `fiscal.series` (o mesmo `any` de `nfse-readiness.service.ts:20`, conferido com `can`). Sem essas chaves, o bloco é omitido sem aviso; `check` continua conferindo a política por conta própria. O `connection` nunca é chamado.
- **D4 — Certificado sem detalhes técnicos.** Da `view`, saem só a situação (`Ativo`, `Vencido`, `Não cadastrado`), a data de validade e os dias até vencer. Impressão digital, número de série e textos de sujeito e emissor ficam fora.
- **D5 — Revisão vigente no módulo fiscal.** Novo `FiscalService.taxProfilesOverview(companyId, today)` sobre `listTaxProfiles`: devolve cada perfil com o nome do serviço, a revisão vigente (maior `effective_from` ≤ hoje, desempate pela maior `revision`, igual a `resolveTax`) e a próxima revisão agendada (menor `effective_from` > hoje). A regra de vigência fica num lugar só do módulo fiscal, não no tool. O contrato HTTP de `listTaxProfiles` não muda.
- **D6 — Compatibilidade de série calculada na leitura.** Cada série indica se é compatível com o cadastro atual (CNPJ e município iguais a `issuer_tax_id_snapshot` e `municipality_ibge_code`), o mesmo critério da prontidão (`nfse-readiness.service.ts:50,81-84`). Série incompatível aparece marcada, não escondida.
- **D7 — Exportações de módulo.** `CompaniesModule` passa a exportar `CompaniesService` (hoje só exporta `CompanyLogoService`, `companies.module.ts:10`). `FiscalModule` passa a exportar `NfseReadinessService` (`fiscal.module.ts:17`; `FiscalService` e `CertificateService` já são exportados). `AssistantModule` importa `CompaniesModule` e `FiscalModule`. Não há ciclo: `CompaniesModule` importa `AuthModule`, `AccountsModule` e `FilesModule`; `FiscalModule` importa `AuthModule` e `FilesModule`; nenhum deles importa `AssistantModule` ou `WhatsAppModule`; `FiscalModule` já está no grafo do assistente via `SalesModule` (`sales/sales.module.ts:10`); o `WorkerModule` já importa todos lado a lado (`jobs/worker.module.ts:26`).
- **D8 — Rótulos em português no backend.** Os rótulos da opção pelo Simples (`1 - Não optante`, `2 - MEI`, `3 - ME/EPP`, `4 - Optante pendente`) e da apuração IBS/CBS são os da tela (`frontend/src/features/companies/CompanyPage.tsx:228,232`), definidos uma vez em `company-tools.ts` para o Nero.
- **D9 — Ambiente da prontidão vem do cadastro.** Desde `bef3bd0`, `NfseReadinessService.check` confere o ambiente de `companies.nfse_environment` (`nfse-readiness.service.ts:51`), campo "Tipo de emissão" da tela Empresa (`CompanyPage.tsx:236`), conforme a RF-01 da Spec "GestãoNF - NFS-e Produção". `prontidao.ambiente` é o rótulo de `check.environment`, nunca um valor fixo; `empresa.tipoEmissao` é o rótulo de `nfseEnvironment`. Os rótulos (`Homologação`, `Produção`) ficam em `NFSE_ENVIRONMENT_LABEL` (`assistant/nero-format.ts`), usado por `consultar_empresa` e `consultar_series`. Os itens da prontidão são repassados como vêm do `check`.

## 5. Regras de negócio

- **RN1 — Sempre a empresa da conversa.** As três ferramentas usam só `ctx.companyId`. Não há parâmetro de empresa.
- **RN2 — `consultar_empresa`.** Nome fantasia, razão social, CNPJ formatado, inscrição municipal, e-mail, telefone, endereço (logradouro, número, complemento, bairro, CEP, município e UF), opção pelo Simples, apuração IBS/CBS, Tipo de emissão (`Homologação` ou `Produção`), se há logo, certificado (D4) e, quando permitido, prontidão (D3) com o ambiente conferido (D9), `pronto: sim/não` e os itens com rótulo, situação (`OK`, `Atenção`, `Pendente`) e mensagem. Em `Homologação`, as notas são de teste e não têm validade jurídica.
- **RN3 — `consultar_series`.** Parâmetros: `ambiente` (`HOMOLOGACAO`, `PRODUCAO`, `TODOS`) e `numero_serie` (inteiro ou `null`).
  - Sem número: lista com número da série, ambiente, padrão (sim/não), situação (`Ativa`/`Inativa`), próximo número, número inicial e compatibilidade (D6).
  - Com número: as séries com esse número (pode haver mais de uma, de CNPJ ou município antigos), cada uma com os mesmos campos, mais a trava ("o número da série não pode mudar e o próximo número só pode aumentar") e os 5 ajustes mais recentes: data, de → para, motivo e autor.
- **RN4 — `consultar_tributacao`.** Parâmetros: `situacao` (`ATIVAS`, `INATIVAS`, `TODAS`) e `busca` (nome da regra ou do serviço, até 100 caracteres, ou `null`). Para cada perfil:
  - nome; alcance (`Empresa`, `Serviço`, `Serviço e município`); serviço; município (nome da cidade da empresa quando o código coincide; senão, o código IBGE); padrão; situação;
  - revisão vigente: vigência desde, ISS, PIS, COFINS, CSLL, IR, INSS (`%` com vírgula; `—` quando nulo), retenção de ISS sugerida (`Sim`, `Não`, `—`) e observações até 200 caracteres;
  - próxima revisão agendada, se houver, com a data e as mesmas alíquotas.
  
  A saída traz sempre o aviso já usado na prévia: "Sugestões comerciais. A emissão fiscal ainda deve validar município, regime, retenções e leiaute vigente." (`fiscal.service.ts:281`).
- **RN5 — "Hoje" no fuso da empresa.** Vigências usam `ctx.today` (`execution-context.ts:35`).
- **RN6 — Limites.** No máximo 10 itens por resposta (`compactList`, `tools/read-support.ts:68`), com o total e quantos ficaram de fora.

## 6. Contratos

### 6.1. `consultar_empresa` (`permission: 'company.access'`)

Parâmetros: `{}` (objeto vazio estrito).

```ts
{
  empresa: { nomeFantasia: string; razaoSocial: string | null; cnpj: string | null; inscricaoMunicipal: string | null;
    email: string | null; telefone: string | null;
    endereco: { logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null;
      cep: string | null; municipio: string | null; uf: string | null };
    opcaoSimples: string | null; apuracaoIbsCbs: string | null; tipoEmissao: 'Homologação' | 'Produção'; temLogo: boolean };
  certificado: { situacao: 'Ativo' | 'Vencido' | 'Não cadastrado'; validoAte: string | null; diasParaVencer: number | null };
  prontidao?: { ambiente: 'Homologação' | 'Produção'; pronto: boolean;
    itens: Array<{ item: string; situacao: 'OK' | 'Atenção' | 'Pendente'; mensagem: string }> };
}
```

`memory`: `Dados da empresa consultados; certificado {situação}; pronta para emitir: {sim|não} ({homologação|produção}) | não consultado`.

### 6.2. `consultar_series` (`permission: 'fiscal.series'`)

Parâmetros: `{ "ambiente": "HOMOLOGACAO | PRODUCAO | TODOS", "numero_serie": "integer 1..49999 | null" }`.

```ts
{
  series: Array<{ numero: number; ambiente: 'Homologação' | 'Produção'; padrao: boolean; situacao: 'Ativa' | 'Inativa';
    proximoNumero: string; numeroInicial: string; compativelComCadastro: boolean;
    travada?: boolean;                                                   // só com numero_serie
    ajustes?: Array<{ data: string; de: string; para: string; motivo: string; autor: string }> }>;  // só com numero_serie, até 5
  total: number; mais: number;
}
```

Números de DPS em string, como em `publicSeries` (`fiscal.service.ts:12-14`), porque são `bigint`. `memory`: `Séries consultadas: {n}; padrão de homologação {número da padrão ativa e compatível (ou a primeira padrão) | "nenhuma" | "não consultado" quando o filtro é PRODUCAO}`.

### 6.3. `consultar_tributacao` (`permission: 'fiscal.tax'`)

Parâmetros: `{ "situacao": "ATIVAS | INATIVAS | TODAS", "busca": "string | null" }`.

```ts
type Revisao = { vigenteDesde: string; iss: string; pis: string; cofins: string; csll: string; ir: string; inss: string;
  retencaoIssSugerida: 'Sim' | 'Não' | '—'; observacoes: string | null };
{
  regras: Array<{ nome: string; alcance: 'Empresa' | 'Serviço' | 'Serviço e município'; servico: string | null;
    municipio: string | null; padrao: boolean; situacao: 'Ativa' | 'Inativa';
    vigente: Revisao | null; proxima: Revisao | null }>;
  total: number; mais: number; aviso: string;
}
```

`memory`: `Regras de tributação consultadas: {n} ({ativas} ativas)`.

### 6.4. `FiscalService.taxProfilesOverview` (`backend/src/fiscal/fiscal.service.ts`)

```ts
taxProfilesOverview(companyId: string, today: string): Promise<Array<{
  id: string; name: string; scope: 'COMPANY' | 'SERVICE' | 'SERVICE_MUNICIPALITY'; serviceId: string | null; serviceName: string | null;
  municipalityIbgeCode: string | null; isDefault: boolean; status: 'ACTIVE' | 'INACTIVE';
  current: TaxRevisionRow | null; next: TaxRevisionRow | null }>>;
```

Implementado sobre `listTaxProfiles` mais uma consulta de nomes em `services` filtrada por `company_id`. Sem checagem de permissão, como os demais métodos de leitura do serviço; a permissão vem do catálogo do Nero e, no site, do controller.

## 7. Componentes

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/assistant/tools/company-tools.ts` | criar | `consultar_empresa`: projeção dos dados, certificado, prontidão condicionada e rótulos (D8). |
| `backend/src/assistant/tools/fiscal-tools.ts` | criar | `consultar_series` e `consultar_tributacao`: parâmetros, formatação e `memory`. |
| `backend/src/fiscal/fiscal.service.ts` | alterar | `taxProfilesOverview` (D5). |
| `backend/src/fiscal/fiscal.module.ts` | alterar | Exporta `NfseReadinessService`. |
| `backend/src/companies/companies.module.ts` | alterar | Exporta `CompaniesService`. |
| `backend/src/assistant/tools/index.ts` | alterar | `ReadServices` ganha `companies`, `certificates`, `readiness`, `fiscal`; três registros. |
| `backend/src/assistant/assistant.module.ts` | alterar | Importa `CompaniesModule` e `FiscalModule` e injeta os serviços. |
| `backend/src/assistant/prompt.ts` | alterar | Regras da seção 10 e bump de `NERO_PROMPT_VERSION`. |
| `backend/tests/nero-company-fiscal.test.ts` | criar | Ferramentas, permissões, projeção e ausência de chamada externa. |
| `backend/tests/nero-company-isolation.test.ts` | alterar | Casos de empresa e fiscal com 2 empresas no mesmo número e com titular numa conta e membro em outra. |
| `backend/tests/nero-company-fiscal-eval.live.test.ts` | criar | Avaliação live com o modelo real. |

Caminho principal: mensagem WAHA → `NiloService` → `AgentOrchestrator` (catálogo filtrado por permissão) → leitura → `CompaniesService.get` / `CertificateService.view` / `NfseReadinessService.check` / `FiscalService.listSeries`, `getSeries`, `taxProfilesOverview` → saída projetada → resposta do modelo.

## 8. Invariantes

- **INV-1 — Só leitura.** Nenhuma das três ferramentas grava, abre transação de escrita ou chama a API nacional. `NationalNfseClient` não é chamado (teste com espião).
- **INV-2 — Empresa da conversa.** Todas as consultas filtram por `ctx.companyId`; `getSeries`, `listSeries`, `listTaxProfiles` e `view` já filtram por `company_id` (`fiscal.service.ts:30-38,165-166`; `certificate.service.ts:166`).
- **INV-3 — Permissão da tela.** O catálogo é a barreira (D1, D2); a prontidão confere sua própria política (D3).
- **INV-4 — Sem segredo de certificado.** A saída nunca contém impressão digital, número de série, sujeito ou emissor (D4).

## 9. Resumo determinístico

Não se aplica: a C2 não tem gravações nem `propor_operacoes`.

## 10. Prompt e catálogo

### 10.1. Catálogo
- `consultar_empresa` aparece para quem tem `company.access`; `consultar_series`, para quem tem `fiscal.series`; `consultar_tributacao`, para quem tem `fiscal.tax`. O titular tem todas (`permission-resolver.ts:102`).
- As descrições explicam quando usar: "dados da empresa, certificado, se está pronta para emitir nota" / "séries da nota, próximo número, série padrão, histórico de ajustes" / "regras de tributação, alíquotas sugeridas, retenção de ISS".

### 10.2. Regras novas no `prompt.ts`
1. Linha de consultas (`prompt.ts:16`): acrescentar "dados da empresa e do certificado, séries e numeração da nota e regras de tributação".
2. Lista de `NOT_ALLOWED_GUIDANCE` (`prompt.ts:20`): acrescentar "consultar dados da empresa, séries e numeração ou regras de tributação".
3. Em "Linguagem": "As alíquotas de tributação são sugestões comerciais: diga isso ao informá-las. Não dê orientação fiscal além do que a ferramenta devolve."
4. Bump de `NERO_PROMPT_VERSION` (seção 3).

### 10.3. Alterações fora do escopo
Usa a constante única `ONLY_ON_WEB_GUIDANCE = 'Por segurança, isso só pode ser feito no GestãoNF'` (criada pela Spec implementada primeiro, C1 ou C2). Regra: "Se pedirem para alterar dados da empresa ou o logo, responda exatamente: '{ONLY_ON_WEB_GUIDANCE}, em Empresa.' Para o certificado: '{ONLY_ON_WEB_GUIDANCE}, em Empresa → Certificado digital.' Para criar, editar ou escolher série, ou mudar o próximo número: '{ONLY_ON_WEB_GUIDANCE}, em Fiscal → Séries e numeração.' Para criar ou alterar regra de tributação: '{ONLY_ON_WEB_GUIDANCE}, em Fiscal → Controle de tributação.' Não cite permissões." Os nomes das telas são os de `screens.ts:21,23-24` e o caminho do certificado é o já usado em `nfse-readiness.service.ts:31`. Vale para qualquer usuário, porque não revela permissão.

## 11. Erros e mensagens

| Situação | Comportamento |
|---|---|
| Sem a permissão da ferramenta | Ferramenta fora do catálogo; o modelo responde `NOT_ALLOWED_GUIDANCE` (regra da seção 10.2). |
| Sem chave da prontidão | Bloco `prontidao` omitido (D3), sem mensagem. |
| `CompaniesService.get` sem vínculo (corrida com revogação) | Erro traduzido pelo orquestrador (`agent-orchestrator.service.ts:149-155`): o modelo recebe `erro: 'Empresa não encontrada'`; a próxima mensagem já cai no texto de acesso removido. |
| Nenhuma série, regra ou certificado | Lista vazia ou `Não cadastrado`, e o modelo indica a tela do GestãoNF para cadastrar. |
| `numero_serie` sem correspondência | `series: []` e `total: 0`. |
| Falha inesperada de banco | Tratamento atual do orquestrador: `erro: 'Não consegui consultar agora'` e log só com o nome da ferramenta e o tipo da falha. |

## 12. Auditoria e logs

- Sem auditoria nova: só leitura.
- Logs só com nome da ferramenta, `companyId`, `runId` e contagens. Nunca CNPJ, e-mail, telefone, endereço, nome do autor de ajuste nem observações de tributação.
- `memory` só com contagens e situações (seção 6), sem CNPJ, e-mail ou nomes de pessoas.
- A saída de cada leitura é gravada em `assistant_actions.result` (`agent-orchestrator.service.ts:157-160`) e segue a retenção atual do Nero, sem mudança (`assistant/nero-retention.service.ts:53-75`). A projeção mínima da seção 6 é o que fica gravado.

## 13. Riscos

| Risco | Mitigação |
|---|---|
| Mostrar dados fiscais a quem não vê a tela | D1, D2 e teste de catálogo por permissão. |
| Vazamento entre empresas no mesmo número | INV-2 e teste com 2 empresas, inclusive titular numa conta e membro em outra. |
| Segredo do certificado na conversa | D4 e teste que procura impressão digital e número de série na saída. |
| Chamada externa sem querer | INV-1 e espião em `NationalNfseClient`. |
| Alíquota lida como orientação fiscal | Aviso fixo na saída e regra no prompt. |
| Regra de vigência divergente da emissão | D5: mesmo critério de `resolveTax`, com teste de vigência futura e de empate de data. |
| Nome do autor de ajuste (dado pessoal) | Só para quem tem `fiscal.series`, que já o vê no site; até 5 ajustes; fora de logs e `memory`. |
| Prontidão de produção rotulada como homologação, ou "pronta" lida como nota real | D9: ambiente vindo do `check`, Tipo de emissão na saída e na `memory`; teste com `PRODUCTION` e `HOMOLOGATION`. |

## 14. Testes

Integração com banco real, no padrão de `backend/tests/` (vitest).

- **T1 — Catálogo.** Membro só com `company.access` vê só `consultar_empresa`; só com `fiscal.series`, só `consultar_series`; só com `fiscal.tax`, só `consultar_tributacao`; só com `sales.create`, nenhuma das três (D1); titular vê as três.
- **T2 — `consultar_empresa`.** Campos e rótulos; certificado ativo, vencido e ausente; saída sem impressão digital, número de série, sujeito e emissor; `prontidao` presente com `fiscal.series` ou `sales.nfse_issue`, ausente só com `company.access`; espião de `NationalNfseClient` sem chamadas. Tipo de emissão e `prontidao.ambiente` iguais a `Homologação` com `nfseEnvironment = 'HOMOLOGATION'` e a `Produção` com `'PRODUCTION'`, inclusive quando existe série padrão de homologação válida; `memory` com o ambiente.
- **T3 — `consultar_series`.** Lista por ambiente; padrão; compatibilidade quando o CNPJ ou o município da empresa mudou; detalhe com trava e até 5 ajustes com autor; número com mais de uma série; números `bigint` em string.
- **T4 — `consultar_tributacao` e `taxProfilesOverview`.** Vigente versus próxima; revisão com data futura não é vigente; empate de data resolvido pela maior `revision`; nome do serviço; município da empresa por nome; filtros e busca; aviso presente.
- **T5 — Isolamento (estende `nero-company-isolation.test.ts`).** Empresas A e B no mesmo número: em A, nenhuma das três devolve dado de B (série, regra, certificado, cadastro). Titular da conta A que é membro da conta B, só com `company.access` em B: na conversa de B vê `consultar_empresa` de B e não vê `consultar_series` nem `consultar_tributacao`.
- **T6 — Prompt.** `NERO_PROMPT_VERSION` mudou; as instruções contêm os novos temas na lista de `NOT_ALLOWED_GUIDANCE` e a regra de `ONLY_ON_WEB_GUIDANCE`.
- **T7 — Avaliação live** (`nero-company-fiscal-eval.live.test.ts`, modelo real, fora da suíte padrão como `nero-sales-eval.live.test.ts`):
  - "qual o CNPJ e a inscrição municipal da empresa?";
  - "quando vence o certificado?";
  - "a empresa está pronta para emitir nota?";
  - "qual o próximo número da nota?";
  - "qual a alíquota de ISS do serviço X?" (com o aviso de sugestão comercial);
  - "muda o próximo número para 50" e "altera o endereço da empresa" (texto fixo com a tela);
  - pedido de usuário sem permissão (`NOT_ALLOWED_GUIDANCE`).

## 15. Critérios de aceite

1. Quem tem `company.access` consulta pelo Nero os dados da empresa e o certificado; a prontidão aparece só para quem tem uma das chaves dela.
2. Quem tem `fiscal.series` consulta séries, série padrão, próximo número, trava e ajustes; quem tem `fiscal.tax` consulta as regras com a revisão vigente e a próxima.
3. `sales.create` sozinho não dá acesso a nenhuma das três.
4. Nenhuma gravação e nenhuma chamada à API nacional (INV-1).
5. Nenhum dado de outra empresa aparece, inclusive no caso de titular numa conta e membro em outra.
6. Pedidos de alteração recebem o texto fixo com a tela correspondente.
7. Logs e `memory` sem dados pessoais nem CNPJ.
8. Typecheck, lint e suíte do backend verdes; avaliação live executada e registrada.

## 16. Suposições

- A emissão real depende da entrega "NFS-e Produção". A prontidão consultada é a do ambiente do Tipo de emissão da empresa (D9). Hoje, em produção, ela sai "não pronta"; quando a produção for liberada, o Nero passa a refletir isso sem mudança.
- Não existe tabela de municípios no backend; por isso o município de regra diferente do da empresa aparece pelo código IBGE.
- As Specs A e B não mudam `ReadServices` de forma incompatível; se mudarem, a C2 acrescenta seus campos sobre a versão delas.

## 17. Fora do escopo / recomendações separadas

- **`companies` sem versão e sem auditoria:** `CompaniesService.update` grava sem `expected_version` e sem trilha (`companies.service.ts:56-79`; `companies` sem coluna de versão). Proposta própria: coluna `version` com conflito otimista e evento de auditoria por alteração, porque esses campos vão para a NFS-e.
- **Série sem vínculo editada sem registro de ajuste:** `editSeries` só grava `nfse_series_adjustments` quando a série está travada (`fiscal.service.ts:139-149`). Proposta própria: registrar também as mudanças de número e de próximo número de série livre.
- Gravações fiscais e de empresa pelo Nero: decisão do Pedro em 07/12/2026 (só consulta).
