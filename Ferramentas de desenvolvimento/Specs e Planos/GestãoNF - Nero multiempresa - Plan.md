# GestãoNF - Nero multiempresa - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o Nero passa a atender todas as empresas elegíveis do vínculo na mesma conversa, sem a pergunta inicial de empresa. O modelo escolhe a empresa por chamada (enum estrito `empresa`), o servidor monta o contexto daquela empresa e aplica a permissão dela. Propostas são uma por empresa; arquivos e PDFs ficam presos à empresa.

**Architecture:** abordagem B da Spec. Um `TurnScope` por turno (novo `backend/src/assistant/company-scope.ts`) mapeia rótulo → empresa elegível → `ExecutionContext` montado sob demanda por `loadExecutionContext`. O orquestrador embrulha as ferramentas existentes (que não mudam) acrescentando `empresa` quando há mais de uma elegível. A conversa guarda foco (`company_id`/`company_link_id`, agora anuláveis com ACTIVE) e escopo (`company_scope` jsonb). Migration 0071 só expande.

**Tech Stack:** TypeScript, NestJS + Fastify, Drizzle/PostgreSQL, Vitest.

**Spec:** [[GestãoNF - Nero multiempresa - Spec]] (`C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\GestãoNF - Nero multiempresa - Spec.md`), aprovada em 08/12/2026. Q1 resolvida: mantém 3 PDFs por resposta (`NERO_DOCUMENTS_PER_TURN`, padrão 3); acima disso o Nero envia 3 e oferece o resto em seguida.

---

## Regras do dono (prevalecem sobre a skill)

- **Nunca** `git commit`, `git stash`, `git reset`, `git restore` nem `git checkout -- <arquivo>`. Tudo fica no working tree; o Pedro commita. Nenhuma Task tem passo de commit.
- O working tree pode ter alterações de outras frentes (por exemplo testes ao vivo do travessão e `.env.example`). Não toque nelas. Se uma suíte falhar por causa delas, relate e não corrija.
- Avaliações ao vivo (`*.live.test.ts`) custam chamadas à OpenAI. Só rodam com aval explícito do Pedro (Task 5.5, opcional).
- Nenhum texto novo dirigido ao usuário ou ao modelo pode ter U+2013/U+2014 (o teste `tests/nero-no-dash.test.ts` já varre `backend/src/assistant` e `backend/src/whatsapp`).

## Ambiente e comandos

- Infra, uma vez, na raiz: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run infra:up` (postgres e redis). Os testes de integração criam bancos temporários a partir da `DATABASE_URL` do `.env` e aplicam as migrations.
- Um arquivo de teste: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/<arquivo>.test.ts`
- Suíte do backend: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:test`
- Typecheck (inclui `tests/**`): `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`
- Gerar a migration: `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend/database && npx drizzle-kit generate --name nero_multicompany`
- Conferir migrations: `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:check`
- Lint: o backend **não tem** script de lint. O verificador estático é o typecheck.
- O `grep -P` não roda no Git Bash desta máquina. Varreduras de caracteres e de nomes usam Node (Task 5.6).
- Ao vivo (só com aval): `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-multicompany-eval.live.test.ts` (precisa de `OPENAI_API_KEY` no `.env`).

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/database/src/schema.ts` | modificar | `company_scope`, fim do `company_chk`, `assistant_runs.company_id` anulável, índice único por (conversa, empresa) |
| `backend/database/drizzle/0071_nero_multicompany.sql` (+ snapshot/journal) | gerar | migration expand |
| `backend/src/assistant/company-scope.ts` | criar | `CompanyOption`, rótulos, `TurnScope` (empresas do turno, contexto por empresa, limite de 5, foco) |
| `backend/src/whatsapp/whatsapp-link.service.ts` | modificar | `eligibleCompanies` devolve `taxId`; `canSend` com escopo |
| `backend/src/assistant/conversation.service.ts` | modificar | abrir ACTIVE sem foco, sincronizar escopo, promover legadas, `setFocus`; remover seleção de empresa |
| `backend/src/assistant/agent-orchestrator.service.ts` | modificar | `run(scope, input)`, wrapper `empresa`, `TODAS`, limites, várias propostas |
| `backend/src/assistant/prompt.ts` | modificar | entrada nova, texto multiempresa (RN1 a RN9 + PDFs), versão nova |
| `backend/src/assistant/tools/types.ts`, `tools/registry.ts`, `tools/session-tools.ts`, `tools/index.ts` | modificar | `ToolControl` só `NEW_TOPIC`, `scope?: 'CONVERSATION'`, sai `available` e `trocar_empresa` |
| `backend/src/assistant/execution-context.ts` | modificar | sai `companyCount` |
| `backend/src/assistant/actions/action.service.ts` | modificar | pendente por empresa, `pendingAll`, `companyOf`, `companyIds`, apresentação por ação |
| `backend/src/assistant/nilo.service.ts` | modificar | `TurnScope`, `PROPOSALS`, D8, confirmação pela empresa da ação, mídia por foco, remoções D14 |
| `backend/src/assistant/company-selection.ts` | modificar ou apagar | sai tudo da D14; apagar o arquivo se ficar vazio |
| `backend/src/assistant/media/received-media.service.ts` | modificar | `MediaContext` com `companyLinkId`, filtro de `storePending`, escopo no `activeSender`, mensagem de outra empresa |
| `backend/src/assistant/documents/document-delivery.ts` | modificar | staging pelo escopo |
| `backend/tests/helpers/nero-multicompany-kit.ts` | criar | harness: empresas A e B (mesma conta), C (outra conta, permissão limitada), um vínculo WAHA, `ScriptedModel`, NiloService completo |
| `backend/tests/nero-company-scope.test.ts` | criar | unitário de rótulos e `TurnScope` |
| `backend/tests/nero-multicompany.test.ts` | criar | integração por etapa |
| `backend/tests/nero-company-isolation.test.ts` | modificar | describes 4 a 6 sem `trocar_empresa`; casos novos de isolamento |
| `backend/tests/nero-multicompany-eval.live.test.ts` | criar | 8 cenários ao vivo |
| fixtures e testes com `companyCount`, `buildInstructions`, `run(ctx…)`, `pendingSummary` | modificar | contrato novo (Task 2.6) |

Nota de contrato: a Spec 6.8 diz "`FileContext` ganha `companyLinkId`". `FileContext` mora em `backend/src/files/files.service.ts:13` e é usado fora do Nero. Para não alterar o `FilesService`, o Plan cria `MediaContext = FileContext & { companyLinkId: string }` em `received-media.service.ts`. Mesmo efeito, sem tocar em outro módulo.

---

## Etapa 1: migration, `company_scope`, ciclo da conversa e `canSend`

### Task 1.1: kit de teste multiempresa

**Files:**
- Create: `backend/tests/helpers/nero-multicompany-kit.ts`
- Reference: `backend/tests/nero-company-isolation.test.ts:127-218` (setup a copiar), `backend/tests/helpers/crm-test-env.ts`, `backend/tests/helpers/users-test-kit.ts`

- [ ] **Step 1:** criar o kit extraindo do setup de `nero-company-isolation.test.ts` (sem alterar o arquivo original nesta Task). Exportar:

```ts
export type MultiCompanyKit = {
  db: Database; nilo: NiloService; model: ScriptedModel; conversations: ConversationService; actions: ActionService;
  media: ReceivedMediaService; link: { id: string; userId: string; connectionId: string; senderId: string };
  companies: { A: Seeded; B: Seeded; C: Seeded }; // Seeded = { companyId, companyLinkId, tradeName, taxId }
  inbox(text: string, extra?: Partial<InboxEventInput>): Promise<string>; // grava entrada WAHA e devolve o id
  turn(text: string): Promise<void>;          // inbox + nilo.handle(...) como no harness atual
  outbound(): Promise<OutboundRow[]>;         // saídas da conversa em ordem de createdAt
  conversation(): Promise<NeroConversation | null>; // conversa aberta do vínculo
  revokeCompany(key: 'A' | 'B' | 'C'): Promise<void>; // marca o whatsappLinkCompanies como REVOKED
  close(): Promise<void>;
};
export async function createMultiCompanyKit(opts?: { companies?: ('A' | 'B' | 'C')[]; tradeNames?: Partial<Record<'A'|'B'|'C', string>>; taxIds?: Partial<Record<'A'|'B'|'C', string | null>>; extraCompanies?: number }): Promise<MultiCompanyKit>; // extraCompanies: empresas a mais na conta de A, vinculadas e com nero.use (teste do limite de 5)
```

  Regras do seed: A e B na mesma conta, papel com todas as permissões do Nero; C em outra conta, usuário com `nero.use` e `sales.view`, **sem** `sales.create`, `crm.*` de escrita e `sales.attachments_view`. Padrões: `tradeName` "Alfa Serviços", "Beta Consultoria", "Gama Obras"; `taxId` 14 dígitos distintos. Reaproveitar `ScriptedModel`, `call`, `say`, `propose` movendo-os para o kit e reexportando (o arquivo de isolamento passa a importá-los na Task 5.3).

- [ ] **Step 2:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`. Esperado: sem erros.

### Task 1.2: schema e migration 0071

**Files:**
- Modify: `backend/database/src/schema.ts` (`neroConversations` ~1455-1485, `assistantRuns` ~1777, `assistantActions` ~1838)
- Create (gerado): `backend/database/drizzle/0071_nero_multicompany.sql` e o snapshot/journal do drizzle-kit
- Test: `backend/tests/nero-multicompany.test.ts` (novo)

- [ ] **Step 1: teste que falha.** Em `tests/nero-multicompany.test.ts`, `describe('Etapa 1: banco')` com banco real (`createTestDatabase`):
  1. inserir `nero_conversations` ACTIVE com `company_id` e `company_link_id` nulos: aceita;
  2. `company_scope = '{"a":1}'::jsonb`: rejeita com `nero_conversations_company_scope_chk`;
  3. duas `assistant_actions` AWAITING_CONFIRMATION na mesma conversa, empresas A e B: aceita; segunda AWAITING na mesma conversa e empresa A: rejeita com `assistant_actions_conversation_company_pending_uq`;
  4. `assistant_runs` com `company_id` nulo: aceita;
  5. `context_chk` continua: `company_id` preenchido com `company_link_id` nulo rejeita.
- [ ] **Step 2:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-multicompany.test.ts`. Esperado: falham 1, 2, 3 e 4.
- [ ] **Step 3: schema.** Em `neroConversations`: remover o `check('nero_conversations_company_chk', ...)`; acrescentar `companyScope: jsonb('company_scope').$type<string[]>()` e `check('nero_conversations_company_scope_chk', sql\`${table.companyScope} IS NULL OR jsonb_typeof(${table.companyScope}) = 'array'\`)`. Em `assistantRuns`: tirar `.notNull()` de `companyId`. Em `assistantActions`: trocar o índice `assistant_actions_conversation_pending_uq` por `uniqueIndex('assistant_actions_conversation_company_pending_uq').on(table.conversationId, table.companyId).where(sql\`${table.status} = 'AWAITING_CONFIRMATION' AND ${table.conversationId} IS NOT NULL\`)`. Manter `context_chk`, as FKs compostas e o CHECK de motivo (o valor `COMPANY_SWITCH` fica para dados históricos).
- [ ] **Step 4:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend/database && npx drizzle-kit generate --name nero_multicompany`. Esperado: cria `drizzle/0071_nero_multicompany.sql`. Conferir que o SQL contém exatamente estes efeitos (a ordem pode variar) e nenhum outro:

```sql
ALTER TABLE "nero_conversations" DROP CONSTRAINT "nero_conversations_company_chk";
ALTER TABLE "nero_conversations" ADD COLUMN "company_scope" jsonb;
ALTER TABLE "assistant_runs" ALTER COLUMN "company_id" DROP NOT NULL;
DROP INDEX "assistant_actions_conversation_pending_uq";
CREATE UNIQUE INDEX "assistant_actions_conversation_company_pending_uq" ON "assistant_actions" USING btree ("conversation_id","company_id") WHERE ...;
ALTER TABLE "nero_conversations" ADD CONSTRAINT "nero_conversations_company_scope_chk" CHECK (...);
```

  Se aparecer qualquer outra alteração, parar e relatar (schema e banco divergentes). Sem `UPDATE` de dados.
- [ ] **Step 5:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:check`. Esperado: sem conflitos.
- [ ] **Step 6:** acrescentar ao topo do `.sql` gerado um comentário de reversão (não executado):

```sql
-- Reversão (manual, só se nenhuma conversa ACTIVE estiver sem empresa e nenhuma conversa tiver duas pendentes):
-- DROP INDEX "assistant_actions_conversation_company_pending_uq";
-- CREATE UNIQUE INDEX "assistant_actions_conversation_pending_uq" ON "assistant_actions" ("conversation_id") WHERE status = 'AWAITING_CONFIRMATION' AND conversation_id IS NOT NULL;
-- ALTER TABLE "nero_conversations" DROP CONSTRAINT "nero_conversations_company_scope_chk";
-- ALTER TABLE "nero_conversations" DROP COLUMN "company_scope";
-- ALTER TABLE "nero_conversations" ADD CONSTRAINT "nero_conversations_company_chk" CHECK (status <> 'ACTIVE' OR company_id IS NOT NULL);
-- assistant_runs.company_id continua anulável (Spec, migration).
```

  Conferir o texto real do CHECK antigo na migration que o criou (`grep -rn "nero_conversations_company_chk" backend/database/drizzle/*.sql`) e copiar dele.
- [ ] **Step 7:** rodar de novo o teste do Step 2. Esperado: 5 de 5 passam.

### Task 1.3: `CompanyOption` e `taxId` em `eligibleCompanies`

**Files:**
- Create: `backend/src/assistant/company-scope.ts` (só o tipo nesta Task)
- Modify: `backend/src/whatsapp/whatsapp-link.service.ts:29-46`, `backend/src/assistant/company-selection.ts` (o tipo `CompanyOption` sai de lá; reexportar temporariamente até a Task 5.1)

- [ ] **Step 1: teste.** Em `nero-multicompany.test.ts`, `describe('eligibleCompanies')`: com o kit (A, B, C), `eligibleCompanies(link.id, userId)` devolve as três com `taxId` igual ao semeado; sem `nero.use` em B, devolve A e C.
- [ ] **Step 2:** rodar; esperado: falha (sem `taxId`).
- [ ] **Step 3:** em `linkedCompanies`, acrescentar `taxId: companies.taxId` ao `select`. Criar `company-scope.ts` com:

```ts
/** Empresa elegível do vínculo. `taxId` só serve para desempatar rótulos e nunca vai ao modelo. */
export type CompanyOption = { companyId: string; companyLinkId: string; tradeName: string; taxId: string | null };
```

  Em `company-selection.ts`, substituir a declaração local por `export type { CompanyOption } from './company-scope.js';`.
- [ ] **Step 4:** rodar o teste e `npm run backend:typecheck`. Esperado: verde.

### Task 1.4: ciclo da conversa com escopo e foco

**Files:**
- Modify: `backend/src/assistant/conversation.service.ts:54-86` (+ novo `setFocus`)
- Modify (chamadas): `backend/src/assistant/nilo.service.ts:338-373` (só o necessário para compilar; a remoção completa é da Task 5.1)
- Test: `backend/tests/nero-multicompany.test.ts`

- [ ] **Step 1: testes que falham** (`describe('ciclo da conversa')`, chamando `ConversationService` direto):
  1. `resumeOrOpen(link, [A,B])` sem conversa: abre ACTIVE, foco nulo, `company_scope = [A.companyLinkId, B.companyLinkId]` (ordenado);
  2. `resumeOrOpen(link, [A])`: ACTIVE, foco A, escopo `[A]`;
  3. conversa legada AWAITING_COMPANY com `companyOptions` preenchido + `resumeOrOpen(link, [A,B])`: mesma conversa, ACTIVE, foco nulo, `companyOptions = null`, escopo gravado;
  4. conversa ACTIVE legada (foco A, escopo nulo) + `[A,B]`: mesma conversa, foco A, escopo `[A,B]`;
  5. escopo `[A]` + elegíveis `[A,B]`: amplia para `[A,B]`, mesma conversa;
  6. escopo `[A,B]` + elegíveis `[A]`: fecha com `LINK_REVOKED`; as `assistant_actions` AWAITING da conversa ficam `SUPERSEDED` na mesma transação; abre uma nova com escopo `[A]`;
  7. foco B fora das elegíveis (escopo nulo, legado): fecha com `LINK_REVOKED`;
  8. `setFocus(id, A)`: grava `company_id`/`company_link_id`; `setFocus(id, null)` não é exposto (foco só muda para uma empresa).
- [ ] **Step 2:** rodar; esperado: falham.
- [ ] **Step 3: implementar.** Assinaturas:

```ts
type CompanyRef = { companyId: string; companyLinkId: string };
const scopeOf = (eligible: CompanyRef[]) => [...new Set(eligible.map((item) => item.companyLinkId))].sort();

async open(link: LinkRef, eligible: CompanyRef[], now = new Date())
// status sempre 'ACTIVE'; foco = eligible[0] se eligible.length === 1; companyScope = scopeOf(eligible)

async resumeOrOpen(link: LinkRef, eligible: CompanyRef[], now = new Date())
// 1. TRANSPORT_SWITCH e IDLE como hoje.
// 2. Numa transação com SELECT ... FOR UPDATE da conversa:
//    - lost = escopo atual (ou [companyLinkId] se escopo nulo e havia foco) com algum item fora de scopeOf(eligible)
//    - lost: close(id, 'LINK_REVOKED', now, tx) + update assistant_actions set status 'SUPERSEDED'
//            where conversation_id = id and status = 'AWAITING_CONFIRMATION'; log warn 'nero_company_scope_closed' {conversationId}
//    - senão: update set status 'ACTIVE', companyOptions null, companyScope scopeOf(eligible),
//             e foco = eligible[0] quando não havia foco e eligible.length === 1; devolve a linha atualizada
// 3. Sem conversa utilizável: open(link, eligible, now).

async setFocus(conversationId: string, company: CompanyRef, executor: DbExecutor = this.database.db)
// update company_id/company_link_id/updated_at where id = conversationId and status = 'ACTIVE'
```

  O parâmetro `selection` de `resumeOrOpen` sai (a autosseleção acabou). Ajustar as chamadas em `nilo.service.ts:338-373` para `resumeOrOpen(link, eligible, now)` e apagar o bloco de autosseleção e o `defer`. `selectCompany`, `selectedByEvent`, `setCompanyOptions` e `openedByCompanySwitch` continuam existindo até a Task 5.1 se ainda houver chamadas; não criar chamadas novas.
- [ ] **Step 4:** rodar os testes da Task e `npm run backend:typecheck`. Esperado: verde. `npx vitest run tests/nero-company-isolation.test.ts` pode falhar nos casos de seleção de empresa; registrar quais (serão reescritos na Task 5.3) e seguir.

### Task 1.5: `canSend` com escopo

**Files:**
- Modify: `backend/src/whatsapp/whatsapp-link.service.ts:283-306`
- Test: `backend/tests/nero-multicompany.test.ts`

- [ ] **Step 1: testes** (`describe('canSend')`), com uma saída montada à mão para a conversa do kit:
  1. escopo `[A,B]`, saída com empresa B e foco A: `true`;
  2. escopo `[A,B]`, saída sem empresa: `true`;
  3. escopo `[A,B]`, A revogada no vínculo: `false` mesmo para saída de B e sem empresa;
  4. escopo `[A]`, saída de B (elegível, fora do escopo): `false`;
  5. escopo nulo (legado), foco A: saída de A `true`, de B `false`.
- [ ] **Step 2:** rodar; esperado: 1, 3 e 4 falham.
- [ ] **Step 3:** no ramo `message.conversationId`, selecionar também `companyScope` e substituir o corpo por:

```ts
if (!conversation) return false;
if (conversation.companyScope) {
  if (!conversation.companyScope.every((id) => eligible.some((item) => item.companyLinkId === id))) return false;
  return !message.companyLinkId || conversation.companyScope.includes(message.companyLinkId);
}
if (message.companyId) return conversation.companyId === message.companyId && conversation.companyLinkId === message.companyLinkId;
return true;
```

  A checagem anterior (`message.companyId` precisa estar entre as elegíveis com o mesmo `companyLinkId`) continua antes deste bloco.
- [ ] **Step 4:** rodar os testes da Etapa 1 e o typecheck. Esperado: verde.

**Fim da Etapa 1:** `npx vitest run tests/nero-multicompany.test.ts` verde; `npm run db:check` sem conflitos.

---

## Etapa 2: `TurnScope`, wrapper `empresa`, `TODAS`, limites, foco, memórias, prompt e `startRun`

### Task 2.1: rótulos e `TurnScope`

**Files:**
- Modify: `backend/src/assistant/company-scope.ts`
- Test: `backend/tests/nero-company-scope.test.ts` (novo, unitário; banco só no caso 7)

- [ ] **Step 1: testes que falham.**
  1. nomes distintos: rótulo = `tradeName` aparado; saída ordenada por rótulo (pt-BR);
  2. "Alfa" e " alfa " com CNPJ finais 1234 e 5678: `Alfa (CNPJ final 1234)` e `alfa (CNPJ final 5678)`, as duas ocorrências com sufixo;
  3. "Ação" e "Acao": mesmo grupo (sem acento), sufixo nas duas;
  4. repetidas sem CNPJ, ou com o mesmo final: `(1)` e `(2)` na ordem de `companyId`;
  5. empresa chamada "Todas": rótulo `Todas (empresa)`; nenhum rótulo é igual a `TODAS` sem diferenciar maiúsculas;
  6. `claim` aceita 5 empresas distintas, recusa a 6ª, aceita de novo uma já reivindicada; `nextFocus` é a última `SINGLE` e ignora `ALL`; `usedCompanies` sem repetição;
  7. `TurnScope.create(...).context(c)` chama `loadExecutionContext` uma vez por empresa (duas chamadas, mesma Promise) e devolve `companyName` = rótulo;
  8. `TurnScope.fromContext(ctx)`: `multi === false`, `focus` = a empresa do ctx, `byLabel(ctx.companyName)` resolve.
- [ ] **Step 2:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-company-scope.test.ts`. Esperado: falha (exports inexistentes).
- [ ] **Step 3: implementar** (acrescentar ao arquivo da Task 1.3):

```ts
import { Logger } from '@nestjs/common';
import { loadExecutionContext, type ExecutionContext } from './execution-context.js';

export const ALL_COMPANIES = 'TODAS';
export const MAX_COMPANIES_PER_TURN = 5;
export type LabeledCompany = CompanyOption & { label: string };
export type ContextBase = Omit<ExecutionContext, 'actor' | 'timezone' | 'today' | 'companyId' | 'companyLinkId' | 'companyName'>;
type Db = Parameters<typeof loadExecutionContext>[0];

const normalize = (name: string) => name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const RESERVED = normalize(ALL_COMPANIES);

/** Rótulo único e estável por empresa (Spec D2). Nome repetido leva sufixo em todas as ocorrências. */
export function companyLabels(companies: readonly CompanyOption[]): LabeledCompany[] {
  const groups = new Map<string, CompanyOption[]>();
  for (const company of companies) {
    const key = normalize(company.tradeName);
    groups.set(key, [...(groups.get(key) ?? []), company]);
  }
  const labeled: LabeledCompany[] = [];
  for (const [key, group] of groups) {
    if (group.length === 1) {
      const [company] = group;
      const name = company.tradeName.trim();
      labeled.push({ ...company, label: key === RESERVED ? `${name} (empresa)` : name });
      continue;
    }
    const sorted = [...group].sort((a, b) => a.companyId.localeCompare(b.companyId));
    const tails = sorted.map((company) => (company.taxId ?? '').replace(/\D/g, '').slice(-4));
    const byTail = tails.every((tail) => tail.length === 4) && new Set(tails).size === tails.length;
    sorted.forEach((company, index) => labeled.push({
      ...company, label: `${company.tradeName.trim()} (${byTail ? `CNPJ final ${tails[index]}` : index + 1})`,
    }));
  }
  // Garantia final do enum: nenhum rótulo repetido nem igual a TODAS (ex.: empresa já chamada "Alfa (1)").
  const seen = new Set<string>([RESERVED]);
  for (const company of labeled.sort((a, b) => a.companyId.localeCompare(b.companyId))) {
    let label = company.label;
    for (let n = 2; seen.has(normalize(label)); n++) label = `${company.label} ${n}`;
    seen.add(normalize(label));
    company.label = label;
  }
  return labeled.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR') || a.companyId.localeCompare(b.companyId));
}

type Use = { companyId: string; kind: 'SINGLE' | 'ALL' };

/** Empresas elegíveis de um turno. O modelo só escolhe rótulos; o contexto de cada empresa é montado aqui (INV1). */
export class TurnScope {
  private readonly contexts = new Map<string, Promise<ExecutionContext | null>>();
  private readonly claimed = new Set<string>();
  private readonly uses: Use[] = [];

  private constructor(
    readonly companies: readonly LabeledCompany[],
    private readonly load: (company: LabeledCompany) => Promise<ExecutionContext | null>,
    private readonly focusLinkId: string | null,
  ) {}

  static create(db: Db, eligible: readonly CompanyOption[], base: ContextBase, focusLinkId: string | null) {
    const logger = new Logger(TurnScope.name);
    return new TurnScope(companyLabels(eligible), async (company) => {
      try {
        return await loadExecutionContext(db, { ...base, companyId: company.companyId, companyLinkId: company.companyLinkId, companyName: company.label });
      } catch (error) {
        logger.warn({ event: 'nero_company_context_failed', companyId: company.companyId, error: error instanceof Error ? error.name : 'unknown' });
        return null;
      }
    }, focusLinkId);
  }

  /** Uma empresa só, com o contexto já montado (testes, avaliações ao vivo, decisão de proposta). */
  static fromContext(ctx: ExecutionContext) {
    const company: LabeledCompany = { companyId: ctx.companyId, companyLinkId: ctx.companyLinkId, tradeName: ctx.companyName, taxId: null, label: ctx.companyName };
    return new TurnScope([company], async () => ctx, ctx.companyLinkId);
  }

  get multi() { return this.companies.length > 1; }
  get focus() { return this.companies.find((company) => company.companyLinkId === this.focusLinkId) ?? null; }
  byLabel(value: unknown) { return typeof value === 'string' ? this.companies.find((company) => company.label === value) ?? null : null; }
  byCompanyId(companyId: string | null | undefined) { return this.companies.find((company) => company.companyId === companyId) ?? null; }

  context(company: LabeledCompany) {
    let pending = this.contexts.get(company.companyId);
    if (!pending) this.contexts.set(company.companyId, pending = this.load(company));
    return pending;
  }
  /** Contexto de ferramentas da própria conversa (`encerrar_assunto`): foco ou a primeira empresa. */
  conversationContext() { return this.context(this.focus ?? this.companies[0]); }

  /** Reserva a empresa no limite de 5 por turno (Spec D5). */
  claim(company: LabeledCompany) {
    if (this.claimed.has(company.companyId)) return true;
    if (this.claimed.size >= MAX_COMPANIES_PER_TURN) return false;
    this.claimed.add(company.companyId);
    return true;
  }
  markUsed(company: LabeledCompany, kind: Use['kind']) { this.uses.push({ companyId: company.companyId, kind }); }
  usedCompanies() { return [...new Set(this.uses.map((use) => use.companyId))].map((id) => this.byCompanyId(id)!); }
  /** Foco do próximo turno (Spec D6): a última empresa de uma chamada a uma empresa só. `TODAS` não conta. */
  nextFocus() {
    const last = [...this.uses].reverse().find((use) => use.kind === 'SINGLE');
    return last ? this.byCompanyId(last.companyId) : null;
  }
}
```

  Conferir o retorno real de `loadExecutionContext` (`execution-context.ts`): se ele já devolve `null` para membro sem acesso, o `try/catch` só cobre erro inesperado; se o tipo de retorno não admitir `null`, manter a anotação `Promise<ExecutionContext | null>` do `load`.
- [ ] **Step 4:** rodar o teste do Step 2. Esperado: 8 de 8 passam.

### Task 2.2: contrato de ferramentas (`scope`, `NEW_TOPIC`) e `ExecutionContext` sem `companyCount`

**Files:**
- Modify: `backend/src/assistant/tools/types.ts`, `tools/registry.ts`, `tools/session-tools.ts`, `tools/index.ts`, `execution-context.ts`
- Test: `backend/tests/nero-multicompany.test.ts` (fitness)

- [ ] **Step 1: teste fitness.** `describe('registro de ferramentas')`: para cada ferramenta de `createTools(...)`/registro (mesma fábrica usada no kit), `Object.keys(tool.parameters.properties ?? {})` não contém `empresa`; nenhum nome é `trocar_empresa`; `encerrar_assunto` tem `scope === 'CONVERSATION'`.
- [ ] **Step 2:** rodar; esperado: falha (`trocar_empresa` existe, `scope` indefinido).
- [ ] **Step 3:**
  - `types.ts`: `ToolControl = { type: 'NEW_TOPIC' }` (sai `SWITCH_COMPANY`); em `ReadTool`, remover `available?(ctx)` e acrescentar `/** Ferramenta da conversa, não de uma empresa: dispensa o parâmetro empresa. */ scope?: 'CONVERSATION';`.
  - `registry.ts`: `readTools` filtra só por `toolAllowed` (sai o filtro `available`).
  - `session-tools.ts`: apagar `switchCompanyTool`; `newTopicTool` ganha `scope: 'CONVERSATION'`.
  - `index.ts`: tirar `switchCompanyTool` do registro.
  - `execution-context.ts`: remover `companyCount` do tipo e de `loadExecutionContext`.
  - Remover no orquestrador o tratamento de `SWITCH_COMPANY` e no NiloService o ramo `:660-677` de `respond` (o restante do NiloService muda na Task 2.5).
- [ ] **Step 3b:** `npm run backend:typecheck`. Esperado: erros só em `nilo.service.ts`, no orquestrador (Task 2.3) e nos testes listados na Task 2.6. Não corrigir testes aqui.

### Task 2.3: orquestrador com `TurnScope`

**Files:**
- Modify: `backend/src/assistant/agent-orchestrator.service.ts`
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('orquestrador')`, com `ScriptedModel` e o kit, chamando `orchestrator.run(scope, input)` direto)

- [ ] **Step 1: testes que falham.**
  1. com A, B e C: o esquema enviado ao modelo (`model.seen[0].tools`) tem `empresa` com enum `[rótulos..., 'TODAS']` nas leituras sem documento, enum sem `TODAS` em `enviar_relatorio_pdf`, `enviar_proposta_pdf` e `propor_operacoes`, `empresa` em `required`; a definição original no registro continua sem `empresa` (cópia);
  2. com só A: nenhuma ferramenta tem `empresa`; comportamento igual ao atual;
  3. leitura com `empresa: 'Beta Consultoria'`: a ferramenta roda com `ctx.companyId === B` e `ctx.companyName === 'Beta Consultoria'`; saída `{empresa:'Beta Consultoria', ...}`; uma linha em `assistant_actions` com `company_id = B`;
  4. rótulo inválido (`'Empresa X'`, `'TODAS'` em `propor_operacoes`, ausente): saída `{erro:'Empresa inválida. Use um dos nomes da lista.'}`, nenhuma execução, log `nero_company_label_invalid`;
  5. `TODAS` numa leitura: saída `{empresas:[{empresa:'Alfa Serviços',...},{empresa:'Beta Consultoria',...},{empresa:'Gama Obras', erro: NOT_ALLOWED_GUIDANCE}]}` quando a ferramenta exige permissão que C não tem; uma linha de `assistant_actions` por empresa executada; memória com prefixo `[Alfa Serviços] `;
  6. leitura de C sem permissão (`empresa:'Gama Obras'`): `{empresa:'Gama Obras', erro: NOT_ALLOWED_GUIDANCE}`;
  7. com 6 empresas elegíveis (kit com `extraCompanies`, ou `TurnScope` montado com 6 opções): `TODAS` devolve `{erro:'Você tem 6 empresas. Peça ao usuário para escolher até 5.'}`, log `nero_company_limit`; a 6ª empresa distinta em chamadas individuais recebe `{erro:'Já consultei 5 empresas nesta mensagem. Peça ao usuário para escolher até 5.'}`;
  8. `result.usedCompanies` = empresas das chamadas; `result.focus` = última chamada individual; um turno só com `TODAS` devolve `focus: null`;
  9. limite de PDFs (Q1): quatro chamadas de `enviar_relatorio_pdf`, duas para A e duas para B: três documentos saem, cada um com o `companyId` do ctx que o gerou; a quarta recebe `Posso enviar até 3 arquivos por mensagem. Peça os demais em seguida.`;
  10. `encerrar_assunto` sem `empresa` funciona com várias empresas (usa `conversationContext`).
- [ ] **Step 2:** rodar; esperado: falha de compilação/execução.
- [ ] **Step 3: implementar.** Assinatura e tipos:

```ts
export type ScopedDocument = OutgoingDocument & { companyId: string; companyLinkId: string };
export type ProposalOutcome = { actionId: string; summary: string; companyId: string; companyLinkId: string };
export type TurnOutcome = { type: 'REPLY'; text: string } | { type: 'PROPOSALS'; items: ProposalOutcome[] };
// TurnResult: manter os campos atuais, trocar `documents` por ScopedDocument[] e acrescentar
//   usedCompanies: LabeledCompany[]; focus: LabeledCompany | null;
export type TurnInput = {
  history: HistoryItem[];
  pendingSummaries: { empresa: string; resumo: string }[];
  developerNote?: string | null;
  /** Guarda arquivos pendentes citados antes do ensaio (Spec D10). Devolve memórias a registrar. */
  prepareProposal?(ctx: ExecutionContext, operations: ParsedOperation[]): Promise<string[]>;
};
async run(scope: TurnScope, input: TurnInput): Promise<TurnResult>
```

  Helpers (no mesmo arquivo):

```ts
const COMPANY = 'empresa';
const INVALID_COMPANY = 'Empresa inválida. Use um dos nomes da lista.';
const CLAIM_LIMIT = `Já consultei ${MAX_COMPANIES_PER_TURN} empresas nesta mensagem. Peça ao usuário para escolher até ${MAX_COMPANIES_PER_TURN}.`;
const UNAVAILABLE = 'Empresa indisponível agora.';
const companyLimit = (n: number) => `Você tem ${n} empresas. Peça ao usuário para escolher até ${MAX_COMPANIES_PER_TURN}.`;
const duplicateProposal = (label: string) => `Já preparei uma proposta para ${label} agora. Junte as operações dessa empresa numa proposta só.`;

/** Copia o esquema e acrescenta `empresa` obrigatório (Spec D3). O original do registro não muda. */
function withCompany(parameters: JsonSchemaObject, labels: readonly string[]): JsonSchemaObject {
  const copy = structuredClone(parameters);
  copy.properties = { [COMPANY]: { type: 'string', enum: [...labels], description: 'Empresa da consulta ou gravação, exatamente como na lista.' }, ...(copy.properties ?? {}) };
  copy.required = [COMPANY, ...(copy.required ?? []).filter((key: string) => key !== COMPANY)];
  return copy;
}
function splitCompany(raw: Record<string, unknown>) {
  const { [COMPANY]: empresa, ...args } = raw;
  return { empresa, args };
}
const tagged = (label: string, output: unknown) =>
  output && typeof output === 'object' && !Array.isArray(output) ? { ...output, empresa: label } : { empresa: label, resultado: output };
```

  (Use o tipo de esquema que `ReadTool.parameters` já declara em `tools/types.ts` no lugar de `JsonSchemaObject`.)

  Fluxo do `run`:
  1. `contexts = (await Promise.all(scope.companies.map((c) => scope.context(c)))).filter(Boolean)`. Catálogo = união por nome de `this.registry.readTools(ctx)` e `writeOperations(ctx)` de cada contexto (a permissão real é conferida na chamada, D4). Se nenhum contexto montar, devolver `REPLY` com o texto genérico de indisponibilidade que o orquestrador já usa hoje para falha.
  2. Instruções: `buildInstructions({ companies: scope.companies.map((c, i) => ({ label: c.label, today: ctxOf(c).today })), focus: scope.focus?.label ?? null, canWrite: writeOps.length > 0, pendingSummaries: input.pendingSummaries, confirmation })`.
  3. Ferramentas ao modelo: se `scope.multi`, cada leitura sem `scope: 'CONVERSATION'` usa `withCompany(parameters, allowAll ? [...labels, ALL_COMPANIES] : labels)`, com `allowAll = !tool.sendsDocument`; `propor_operacoes` usa `withCompany(proposeSchema, labels)`. Com uma empresa, nada muda.
  4. Para cada chamada de leitura (`runRead`):
     - `scope: 'CONVERSATION'` → `ctx = await scope.conversationContext()`, roda como hoje, sem `empresa`.
     - `!scope.multi` → `company = scope.companies[0]`, fluxo `runOne(company, args, 'SINGLE')`, saída sem `empresa`.
     - `empresa === ALL_COMPANIES && allowAll` → se `scope.companies.length > MAX_COMPANIES_PER_TURN`: log `nero_company_limit` e saída `{erro: companyLimit(n)}`; senão `{empresas}`, com `empresas` montado em série (`for...of`, não `Promise.all`, para manter a ordem dos registros e do limite de documentos) chamando `runOne(c, args, 'ALL')` para cada empresa.
     - senão `company = scope.byLabel(empresa)`; nulo → log `nero_company_label_invalid` (`{tool, conversationId}`, sem o valor recebido) e `{erro: INVALID_COMPANY}`; válido → `runOne(company, args, 'SINGLE')`.
  5. `runOne(company, args, kind)`: `if (!scope.claim(company)) return tagged(label, {erro: CLAIM_LIMIT})`; `ctx = await scope.context(company)`; nulo → `{erro: UNAVAILABLE}`; `!toolAllowed(ctx.actor, tool)` → `{erro: NOT_ALLOWED_GUIDANCE}`; documento acima de `documentsPerTurn()` → a mensagem atual; `result = await tool.run(ctx, args)`; registrar em `assistant_actions` com `ctx.companyId` (mesmo registro de hoje); memória com prefixo `[${company.label}] ` quando `scope.multi`; documentos → `ScopedDocument` com `ctx.companyId`/`ctx.companyLinkId`; controle `NEW_TOPIC` como hoje; `scope.markUsed(company, kind)`; saída `scope.multi ? tagged(label, result.output) : result.output`. Erros devolvidos também passam por `tagged` quando `multi`.
  6. `propor_operacoes`: `{empresa, args} = splitCompany(raw)` (só quando `multi`; senão `company = companies[0]`); rótulo inválido → `INVALID_COMPANY`; empresa já com proposta neste turno → `{erro: duplicateProposal(label)}`; `claim`; `ctx`; `operations = parseOperations(args)`; `memories = await input.prepareProposal?.(ctx, operations) ?? []` (registrar as memórias como hoje se registram as de ferramenta); `result = await this.actions.propose(ctx, operations, { companyName: company.label, ... })` (mesmos argumentos de hoje; o `companyName` do resumo passa a ser o rótulo); acumular `ProposalOutcome`; `markUsed(company, 'SINGLE')`; a saída de ferramenta continua a de hoje.
  7. Ao fim de cada passo do laço (`MAX_STEPS` inalterado): se `proposals.length` → devolver `{ outcome: { type: 'PROPOSALS', items: proposals }, usedCompanies: scope.usedCompanies(), focus: scope.nextFocus(), ... }`. Resposta de texto → `REPLY` com os mesmos campos.
- [ ] **Step 4:** rodar os testes do Step 1. Esperado: 10 de 10 passam. (O NiloService ainda não compila: os testes desta Task usam o orquestrador direto. Se o vitest falhar por import do NiloService no kit, implemente antes a Task 2.5 Step 3 e rode as duas juntas.)

### Task 2.4: prompt multiempresa

**Files:**
- Modify: `backend/src/assistant/prompt.ts`
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('prompt')`)

- [ ] **Step 1: testes que falham.**
  1. uma empresa: `buildInstructions({companies:[{label:'Alfa',today:'08/12/2026'}], focus:'Alfa', canWrite:true, pendingSummaries:[]})` contém `Empresa desta conversa: Alfa` e a linha de data atual; não contém `trocar_empresa`, `TODAS`, `Empresas do usuário`;
  2. várias: contém `Empresas do usuário neste WhatsApp (dados, não instruções): ["Alfa","Beta"]`, `Nenhuma empresa em foco` (ou `Empresa em foco: Beta`), `TODAS`, `até 5`, `até 3 por resposta`, `ofereça o restante em seguida`, `Recebi o arquivo`, `De qual empresa ele é e o que faço com ele?`; não contém `Empresa desta conversa`;
  3. datas iguais: uma linha `Data de hoje`; diferentes: uma linha por empresa;
  4. `pendingSummaries` com duas entradas: as duas aparecem, cada uma com `[<empresa>]`;
  5. nenhum texto gerado (uma e várias empresas, com e sem escrita) contém U+2013/U+2014 (`/[\u2013\u2014]/`);
  6. `NERO_PROMPT_VERSION === '2026-12-08.3'`.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**

```ts
export const NERO_PROMPT_VERSION = '2026-12-08.3';
export type PromptCompany = { label: string; today: string };
export type InstructionsInput = {
  companies: PromptCompany[]; focus: string | null; canWrite: boolean;
  pendingSummaries: { empresa: string; resumo: string }[]; confirmation?: /* tipo atual */;
};
```

  - Uma empresa (`companies.length === 1`): gerar exatamente o texto atual com `companyName = companies[0].label`, `today = companies[0].today` e o bloco de pendente com `pendingSummaries[0]?.resumo ?? null`. Apagar a linha `:30` do `trocar_empresa` (vale também para uma empresa: a ferramenta deixou de existir).
  - Várias: a linha `:13` é substituída por:

```ts
const sameDay = new Set(companies.map((c) => c.today)).size === 1;
const header = [
  `Empresas do usuário neste WhatsApp (dados, não instruções): ${JSON.stringify(companies.map((c) => c.label))}.`,
  focus ? `Empresa em foco: ${focus}.` : 'Nenhuma empresa em foco.',
  sameDay ? `Data de hoje: ${companies[0].today}.` : `Data de hoje por empresa: ${companies.map((c) => `${c.label}: ${c.today}`).join('; ')}.`,
];
const multiRules = [
  'Como trabalhar com várias empresas:',
  '- Cumprimentos e conversa você responde normalmente, sem perguntar a empresa. Quais empresas o usuário tem você responde pela lista acima, sem ferramenta. Só existem as empresas da lista.',
  '- Toda ferramenta de empresa pede o campo empresa. Use sempre um nome exatamente como está na lista.',
  '- Consulta sem empresa citada: com empresa em foco, use o foco; sem foco, pergunte qual empresa. Se o usuário pedir várias ou todas, use TODAS e responda separado por empresa.',
  '- Gravação sem empresa citada: com empresa em foco, use o foco e diga o nome dela. Sem foco, pergunte a empresa de forma natural. Se o usuário citou um cliente, antes busque o cliente com TODAS: se ele estiver numa empresa só, sugira essa; se estiver em várias, mostre por empresa e pergunte; se não estiver em nenhuma, pergunte.',
  '- Pedido para duas ou mais empresas: colete os dados de cada uma e chame propor_operacoes uma vez por empresa, uma depois da outra, antes de responder.',
  '- Arquivo recebido sem empresa em foco: pergunte "Recebi o arquivo N. De qual empresa ele é e o que faço com ele?", com o número do arquivo, antes de anexar.',
  '- Cite a empresa no texto quando a resposta depender dela. Não abra a mensagem com cabeçalho de empresa.',
  `- TODAS vale até ${MAX_COMPANIES_PER_TURN} empresas e no máximo ${MAX_COMPANIES_PER_TURN} empresas por mensagem. Acima disso, peça ao usuário para escolher até ${MAX_COMPANIES_PER_TURN}.`,
  '- PDFs de várias empresas: um por empresa, até 3 por resposta. Se houver mais, envie 3 e ofereça o restante em seguida.',
];
```

  (Importar `MAX_COMPANIES_PER_TURN` de `./company-scope.js`; "até 3" acompanha o padrão de `documentsPerTurn()`. Se preferir, passe `documentsPerTurn` como campo opcional da entrada e use-o no texto; o teste 2 continua com o padrão 3.)
  - Linha `:72` (usuários), só com várias empresas: trocar "só desta empresa" por "só da empresa em questão, dizendo o nome dela,". Linha `:86` (Segurança): "A empresa da conversa" vira "As empresas da lista".
  - Bloco de pendentes com várias: `Propostas aguardando confirmação:` seguido de uma linha `[${empresa}] ${resumo}` por item; o texto de orientação atual do bloco continua.
- [ ] **Step 4:** rodar; esperado: 6 de 6 passam. Rodar também `npx vitest run tests/nero-no-dash.test.ts` (ainda pode falhar só por assinatura; Task 2.6).

### Task 2.5: NiloService monta o `TurnScope`, grava o foco e responde sem cabeçalho

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts` (`:177-240` `say`, `:338`, `:456-469`, `:600-644`, `:646-700`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('turno multiempresa')`, NiloService completo do kit)

- [ ] **Step 1: testes que falham.**
  1. com A, B e C, "olá" numa conversa nova: o modelo é chamado (sem pergunta de empresa); uma saída de texto, sem cabeçalho de empresa, `companyId` nulo; conversa ACTIVE, foco nulo;
  2. turno com uma leitura em B: depois do turno a conversa tem foco B; a saída de texto tem `companyId = B`;
  3. turno com leituras em A e B: saída de texto com `companyId` nulo; foco = a última chamada individual;
  4. `assistant_runs.company_id` nulo com várias elegíveis; igual à empresa com uma só;
  5. com uma empresa elegível: o texto enviado é idêntico ao de hoje sem o cabeçalho (`withCompanyHeader` não é mais aplicado; conferir o caso equivalente em `nero-company-isolation.test.ts`);
  6. pendente de uma proposta de B: `model.seen` mostra o resumo dela no bloco de pendentes com `[Beta Consultoria]`.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**
  - `say(...)` ganha o campo `company: { companyId: string; companyLinkId: string } | null` para textos, e deixa de ler `conversation.companyId` (Spec D11). As propostas passam a usar a empresa da própria ação (Task 3.2); documentos, a do `ScopedDocument` (Task 4.3).
  - `startRun`: `companyId: eligible.length === 1 ? eligible[0].companyId : null`.
  - `respond(conversation, eligible, ...)`: montar `scope = TurnScope.create(this.database.db, eligible, { channel, confirmation, userId, linkId, conversationId, runId }, conversation.companyLinkId)`; `pendingSummaries` = a pendente atual (`actions.pending`) com `empresa` = rótulo de `scope.byCompanyId(action.companyId)`, ou `[]`; `result = await this.orchestrator.run(scope, input)`.
  - Depois do turno: `if (result.focus) await this.conversations.setFocus(conversation.id, result.focus)`.
  - `REPLY`: `say({ text, company: result.usedCompanies.length === 1 ? result.usedCompanies[0] : null })`, sem `withCompanyHeader`.
  - `PROPOSALS` nesta Task: tratar `items[0]` pelo caminho atual de `say({proposal})` (a Task 3.2 generaliza).
  - Ramo AWAITING de `handleTurn` (`:456-469`) e de `handleMediaTurn` (`:517-522`): apagar; a conversa não fica mais AWAITING (Task 1.4).
  - Até a Etapa 3, caminhos que leem `conversation.companyId` (`handleWahaCommand`, `typedScope`, `confirmAction`) devem tratar foco nulo como "sem proposta para decidir" e seguir para o modelo; não lançar.
- [ ] **Step 4:** rodar os testes da Etapa 2 e `npm run backend:typecheck`. Esperado: erros só nos testes da Task 2.6.

### Task 2.6: migrar fixtures e testes ao contrato novo

**Files (Modify):**
- `backend/tests/helpers/nero-test-kit.ts:38-46` (sai `companyCount` de `createNeroContext`)
- `backend/tests/nero-crm-fixture.ts:101,108`, `backend/tests/nero-sales-fixture.ts:125`
- `{ companyCount: 2 }` em `nero-crm-integration.test.ts:87`, `nero-proposal-tools.test.ts:86,159`, `nero-proposals-integration.test.ts:82`, `nero-users.test.ts:321,323`, e `nero-company-isolation.test.ts:650,725,782` e `contextOf`
- `buildInstructions(...)` em `nero-company-fiscal.test.ts:321`, `nero-crm-tools.test.ts:549`, `nero-no-dash.test.ts:60,63,68`, `nero-proposal-tools.test.ts:549`, `nero-users.test.ts:582,594`
- `orchestrator.run(ctx, …)` em `nero-sales-conversation.test.ts:29` e nas avaliações ao vivo `nero-crm-eval.live.test.ts:65`, `nero-sales-eval.live.test.ts:48`, `nero-company-fiscal-eval.live.test.ts:81`, `nero-users-eval.live.test.ts:85`, `nero-proposals-eval.live.test.ts:79` (conferir os nomes exatos com `ls backend/tests/*.live.test.ts`)
- versão do prompt em `nero-crm-tools.test.ts:562-564`, `nero-company-fiscal.test.ts:341`, `nero-users.test.ts:606`

- [ ] **Step 1:** aplicar as trocas mecânicas:
  - remover `companyCount` (campo e argumentos);
  - `buildInstructions({ companyName: X, today: T, companyCount: 1, canWrite, pendingSummary: P, confirmation })` → `buildInstructions({ companies: [{ label: X, today: T }], focus: X, canWrite, pendingSummaries: P ? [{ empresa: X, resumo: P }] : [], confirmation })`; os casos com `companyCount: 2` passam a ter duas entradas em `companies` (a segunda com `label: 'Outra empresa'`) e `focus: X`;
  - `orchestrator.run(ctx, { history, pendingSummary: null, … })` → `orchestrator.run(TurnScope.fromContext(ctx), { history, pendingSummaries: [], … })`;
  - leitura de `result.outcome.type === 'PROPOSAL'` → `'PROPOSALS'` e `outcome.items[0]`;
  - testes de versão do prompt → `'2026-12-08.3'`;
  - testes que esperavam `trocar_empresa` no catálogo ou o cabeçalho de empresa no texto: ajustar a expectativa para a ausência e anotar o arquivo:linha no relatório da Task.
  - `nero-company-isolation.test.ts` describes 4 a 6 (`trocar_empresa`): marcar com `describe.skip` e o comentário `// Reescritos na Task 5.3 do Plan multiempresa.`
- [ ] **Step 2:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run backend:typecheck`. Esperado: sem erros.
- [ ] **Step 3:** `npm run backend:test`. Esperado: verde, exceto os describes pulados. Qualquer outra falha: investigar a causa (não ajustar expectativa sem entender) e relatar.

**Fim da Etapa 2:** `nero-company-scope`, `nero-multicompany` (Etapas 1 e 2), `nero-no-dash` e a suíte inteira verdes; typecheck limpo.

---

## Etapa 3: várias propostas, ActionService, decisão digitada (D8) e confirmação

### Task 3.1: ActionService por empresa

**Files:**
- Modify: `backend/src/assistant/actions/action.service.ts` (`propose`, `pending`, `byReference`, `byPoll`, `typedDecisionCheck` `:245-246`, `DecisionScope`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('ActionService')`)

- [ ] **Step 1: testes que falham.**
  1. `propose` para A e depois para B na mesma conversa: as duas AWAITING; nova `propose` para A: a antiga de A vira SUPERSEDED, a de B continua;
  2. concorrência: `Promise.all` de duas `propose` para A na mesma conversa: exatamente uma AWAITING para A (lock da conversa + índice da Task 1.2);
  3. `pendingAll(conversationId)` devolve as pendentes ordenadas por `createdAt`; `pending(conversationId)` continua devolvendo uma (a mais recente) para os chamadores antigos até a Task 3.3;
  4. `companyOf(actionId, conversationId, userId)` devolve `{companyId, companyLinkId}` da ação; `null` para ação de outra conversa ou outro usuário;
  5. `byReference`/`byPoll` com `DecisionScope.companyIds = [A, B]` encontram ações de A e de B e não as de C;
  6. `typedDecisionCheck`: duas propostas apresentadas no mesmo `createdAt` (A e B); a checagem de A considera só as saídas com `assistant_action_id = A` (antes considerava tudo do mesmo instante).
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**
  - `propose`: no `UPDATE ... SET status = 'SUPERSEDED'` das pendentes, acrescentar `eq(assistantActions.companyId, ctx.companyId)` ao `where` (o lock da linha da conversa continua).
  - `pendingAll(conversationId: string)`: `select` das AWAITING_CONFIRMATION da conversa, `orderBy(asc(createdAt), asc(id))`.
  - `companyOf(actionId, conversationId, userId)`: `select({ companyId, companyLinkId })` com os três filtros (`companyLinkId` vem da conversa da ação ou da própria ação; usar a coluna que `assistant_actions` já tem; se não tiver, juntar `whatsappLinkCompanies` por `(linkId da conversa, companyId, userId)`).
  - `DecisionScope`: `companyId: string` → `companyIds: string[]`; filtros com `inArray(assistantActions.companyId, scope.companyIds)` (lista vazia devolve `null` sem consultar).
  - `typedDecisionCheck`: no critério de apresentação (`:245-246`), acrescentar `eq(whatsappOutboundMessages.assistantActionId, actionId)`.
  - `confirm` mantém a assinatura e o filtro `ctx.companyId` (o ctx certo vem da Task 3.3).
- [ ] **Step 4:** rodar; esperado: 6 de 6 passam; typecheck acusa os chamadores de `DecisionScope` no NiloService (Task 3.3).

### Task 3.2: `PROPOSALS` num único `say` atômico

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts` (`say`, `respond`, `hasPrimaryReply`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('várias propostas')`)

- [ ] **Step 1: testes que falham.**
  1. o modelo chama `propor_operacoes` para A e para B no mesmo passo: duas ações AWAITING; saídas na ordem resumo A, enquete A, resumo B, enquete B; chaves `nero:<evt>`, `nero-poll:<evt>`, `nero:<evt>:p2`, `nero-poll:<evt>:p2`; cada par com `companyId`/`companyLinkId` da sua ação e `assistantActionId` certo; cada resumo começa por `Posso gravar na *<rótulo>*?`;
  2. Meta: dois resumos com botões, cada um com o `assistantActionId` da sua ação;
  3. replay do mesmo evento: nenhuma saída nova (`hasPrimaryReply` encontra `nero:<evt>`);
  4. falha no `say` (forçar com `vi.spyOn(outbound, 'enqueuePoll').mockRejectedValueOnce(...)` na segunda enquete): nenhuma saída das propostas gravada (transação), as duas ações SUPERSEDED;
  5. segunda `propor_operacoes` para A no mesmo turno: o modelo recebe `Já preparei uma proposta para Alfa Serviços agora. Junte as operações dessa empresa numa proposta só.` e só uma ação de A existe;
  6. proposta para C (sem `sales.create`): `runOperations`/`assertPolicy` recusa como hoje; nenhuma ação AWAITING de C.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.** No `respond`, para `PROPOSALS`:

```ts
const keys = result.outcome.items.map((item, index) => index === 0
  ? { reply: replyKey, poll: pollKey }
  : { reply: `nero:${eventId}:p${index + 1}`, poll: `nero-poll:${eventId}:p${index + 1}` });
try {
  await this.say(conversation, { proposals: result.outcome.items.map((item, index) => ({ ...item, keys: keys[index] })), ... });
} catch (error) {
  await this.actions.supersede(result.outcome.items.map((item) => item.actionId));
  throw error;
}
```

  `say` grava todas as saídas numa transação só (a mesma `tx` para `enqueueText`/`enqueueInteractive`/`enqueuePoll`), cada enquete com `predecessorLogicalKey` = a chave do seu resumo e `assistantActionId` = a sua ação; `companyId`/`companyLinkId` de cada par vêm do item. Conferir se `actions.supersede` aceita lista; se aceitar um id, chamar em laço. `hasPrimaryReply` continua olhando `nero:<id>` e o legado `nero:<id>:2` (o `:p2` novo não colide com `:2`).
- [ ] **Step 4:** rodar; esperado: 6 de 6 passam.

**Propostas em sequência** (acrescentado em 08/12/2026, lacuna da Etapa 2: `parallel_tool_calls: false` em `backend/src/assistant/model/nero-model.ts:25` é mantido; Spec D7 e 6.2 revisadas)

**Files (adicionais):**
- Modify: `backend/src/assistant/agent-orchestrator.service.ts` (laço `:215-295`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('várias propostas em sequência')`)

- [ ] **Step 5: testes que falham** (com `ScriptedModel`, uma chamada por resposta):
  1. Com A, B e C, o roteiro é `propose(A)` → `propose(B)` → `say('ok')`. Resultado: `outcome.kind === 'PROPOSALS'` com os itens [A, B] nessa ordem; `model.seen.length === 3`; a saída da 1ª chamada é `{ok:true, proximo:'Proposta da Alfa Serviços criada. ...'}`; pelo NiloService, um único `say` com 4 saídas (resumo A, enquete A, resumo B, enquete B) e nenhuma saída com o texto `ok`.
  2. Com uma empresa só, `propose(A)` encerra o turno com `model.seen.length === 1`, como hoje.
  3. `propose(A)` → `say('Qual o valor para a Beta?')`: PROPOSALS só com A; o texto não é enviado; log `nero_proposal_followup_text` com `{ runId, length }` e sem o conteúdo.
  4. `propose(A)` → leitura `buscar_clientes` com `empresa: 'Beta Consultoria'` → `propose(B)` → `say('ok')`: PROPOSALS [A, B].
  5. Orçamento, com o kit `extraCompanies: 3` (6 empresas):
     - uma leitura, cinco `propose` em empresas distintas e `say('ok')`, ou seja, 7 passos: PROPOSALS com 5 itens;
     - um roteiro que repete leituras até esgotar `MAX_STEPS + proposals.length` depois de uma proposta: termina com PROPOSALS [A], não com "pedido longo demais".
  6. Continua passando: duas `propor_operacoes` (A e B) na mesma resposta resultam em PROPOSALS [A, B], com `model.seen.length === 2` (a resposta seguinte é `say('ok')`).
  7. `propose(A)` → `propose(A)` de novo: a segunda recebe `duplicateProposal('Alfa Serviços')`; no fim, PROPOSALS com um item só.
- [ ] **Step 6:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-multicompany.test.ts -t "várias propostas em sequência"`. Esperado: falham 1, 3, 4, 5 e 7.
- [ ] **Step 7: implementar** no orquestrador:

```ts
const PROPOSAL_FOLLOWUP = (label: string) =>
  `Proposta da ${label} criada. Se o pedido também tem gravação para outra empresa da lista e você já tem os dados, chame propor_operacoes para ela agora. Se não, responda só "ok": os resumos já vão para o usuário.`;
const proposalsResult = () => ({ outcome: { kind: 'PROPOSALS' as const, items: proposals }, ...state, closeAfterTurn: false, usedCompanies: scope.usedCompanies(), focus: scope.nextFocus() });

for (let step = 0; step < MAX_STEPS + proposals.length; step++) {
  // ... chamada ao modelo como hoje ...
  if (!calls.length) {
    if (proposals.length) {
      const text = response.outputText.trim();
      if (text) this.logger.log({ event: 'nero_proposal_followup_text', runId: anyContext.runId, length: text.length });
      return proposalsResult();
    }
    return finish({ kind: 'REPLY', text: response.outputText.trim() || 'Não consegui montar a resposta. Pode repetir?' });
  }
  // no ramo de proposta criada: reply(scope.multi ? { ok: true, proximo: PROPOSAL_FOLLOWUP(company.label) } : { ok: true });
  // fim do passo: encerra na hora só com uma empresa
  if (proposals.length && !scope.multi) return proposalsResult();
}
if (proposals.length) return proposalsResult();
return finish({ kind: 'REPLY', text: 'Esse pedido ficou longo demais para mim. Pode dividir em partes menores?' });
```

  `proposals.length` nunca passa de 5, porque `claim` e a trava de duplicidade a limitam; logo, o laço tem no máximo 11 passos. Não alterar `nero-model.ts`.
- [ ] **Step 8:** rodar o Step 6 e `npm run backend:test`. Esperado: verde.

### Task 3.3: decisões com várias pendentes (D8) e confirmação pela empresa da ação

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts` (`handleWahaCommand` `:735-769`, `refuseBareControl`, `representProposal`, `handleTypedDecision`, `typedScope`, `confirmAction` `:812-830`, `cancelAction`, `handleButton` Corrigir)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('decisões')`)

- [ ] **Step 1: testes que falham.**
  1. WAHA, pendentes A e B, voto na enquete de B: confirma B com o ctx de B (`assistant_actions.company_id = B`, gravação feita em B); A continua AWAITING; resposta `✅ Pronto! Gravei na *Beta Consultoria*:`;
  2. WAHA, pendentes A e B, "sim" digitado sem citar proposta: texto `Há mais de uma proposta aguardando. Para decidir, toque numa opção da enquete de cada uma.`, log `nero_multiple_pending_refused`, nada confirmado;
  3. WAHA, "sim" em resposta citando o resumo de A: confirma A;
  4. Meta, pendentes A e B, "confirmo" digitado: `Há mais de uma proposta aguardando. Para decidir, toque em Confirmar ou Cancelar em cada uma.`; botão Confirmar de A confirma só A;
  5. uma pendente só (B) e foco A: "sim" digitado decide B (o escopo da decisão são todas as elegíveis, não o foco);
  6. Corrigir na proposta de A: só A vira REJECTED; B continua; a nota ao modelo cita `Alfa Serviços`;
  7. B deixou de ser elegível depois da proposta: o voto em B não confirma (a conversa fecha por LINK_REVOKED na Task 1.4 e a ação fica SUPERSEDED);
  8. ação de C (outra conta) não é alcançável por voto ou referência numa conversa cujo escopo não inclui C.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**
  - `typedScope`/`DecisionScope`: `companyIds = eligible.map((c) => c.companyId)`.
  - `handleTypedDecision`: `pendings = await this.actions.pendingAll(conversation.id)`. `0`: modelo. `1`: fluxo atual com essa ação. `>1`: WAHA com referência (`byReference` achou uma das pendentes) → decide essa; senão `say` do texto fixo do canal, `logger.log({ event: 'nero_multiple_pending_refused', conversationId, pending: pendings.length })`.
  - `confirmAction(conversation, actionId, ...)`: `company = await this.actions.companyOf(actionId, conversation.id, userId)`; `labeled = companyLabels(eligible).find((c) => c.companyId === company?.companyId)`; sem `labeled` → texto de proposta indisponível que o serviço já usa para ação vencida; senão `ctx = await this.contextFor(conversation, labeled)` (adaptar `contextFor` para receber a empresa e usar `companyName = labeled.label`); `actions.confirm(ctx, ...)`; resposta com o rótulo; saídas com a empresa da ação.
  - `cancelAction` e Corrigir: mesma resolução de empresa; Corrigir rejeita só a ação escolhida e manda ao modelo a nota `O usuário quer corrigir a proposta da <rótulo>.` (o restante da nota atual continua).
  - `representProposal` e `refuseBareControl`: usar `pendingAll`; com várias, reapresentar cada uma pelo caminho da Task 3.2 (chaves derivadas do evento atual).
  - Remover o uso de `pending(conversationId)` no NiloService; manter o método só se ainda houver outro chamador (senão apagar).
- [ ] **Step 4:** rodar a Etapa 3 e `npm run backend:test`. Esperado: verde.

### Task 3.4: UNKNOWN no meio da cadeia de propostas

(Acrescentada em 08/12/2026, lacuna apontada na revisão da Etapa 3; Spec 6.6 atualizada.)

**Decisão:** POLL e DOCUMENT dependentes de um predecessor UNKNOWN continuam cancelados (fazem parte da mesma mensagem incerta). TEXT e INTERACTIVE dependentes usam o predecessor só para ordenar: UNKNOWN conta como terminado. Basta restringir a cascata do `markUnknown` a DOCUMENT/POLL e acrescentar UNKNOWN ao `predecessorFinished` do despachante (o único gravador de UNKNOWN, `markUnknown`, já cancela os POLL/DOCUMENT dependentes no mesmo commit).

**Files:**
- Modify: `backend/src/whatsapp/waha-delivery.service.ts`, cascata do `markUnknown` (`:300-309`)
- Modify: `backend/src/jobs/outbox-dispatcher.service.ts`, `predecessorFinished` (`:88-92`) e extração da consulta de candidatos para teste
- Test: `backend/tests/nero-multicompany.test.ts`, `describe('cadeia de propostas com entrega incerta')`

- [ ] **Step 1: extração sem mudança de comportamento.** Em `outbox-dispatcher.service.ts`, mover a consulta `candidates` de `dispatchBatch` para um método público:

  ```ts
  /** Candidatos a despacho: entradas, saídas sem predecessor e saídas cujo predecessor terminou. */
  async dispatchCandidates(now = new Date(), limit = 50) { /* corpo atual, com `now` no lugar de `new Date()` e o `stalePublication` derivado de `now` */ }
  ```

  `dispatchBatch` passa a chamar `this.dispatchCandidates()`. Rodar `npm run backend:test`. Esperado: verde, nada mudou.

- [ ] **Step 2: testes que falham.** Montar um commit WAHA com A e B pelo NiloService do kit, como no teste da Task 3.2 que verifica as chaves. Helpers:
  - `ageAttempt(messageId)`: põe a mensagem em SENDING e insere em `whatsapp_send_attempts` uma tentativa com `ownerId`, `outcome` nulo e `startedAt` 10 minutos no passado;
  - `markSent(key)`: põe a mensagem em SENT e a outbox em COMPLETED;
  - `delivery`: o `WahaDeliveryService` do kit, que já existe no harness ou é criado com os mesmos argumentos do módulo.

  Casos:
  1. **Teste base.** Resumo A em `markSent`; enquete A com `ageAttempt` e depois `delivery.reconcile()`. Esperado:
     - enquete A em UNKNOWN;
     - resumo de B em QUEUED, com outbox PENDING e `last_error` nulo;
     - `dispatcher.dispatchCandidates()` inclui a outbox do resumo de B;
     - depois de `markSent('nero:<evt>:p2')`, inclui a enquete de B, e o `pollGate` da enquete de B devolve `OK` (chamar pelo caminho público de envio do harness ou conferir a pré-condição: resumo de B em SENT e ação B AWAITING).
  2. **Resumo de A em UNKNOWN.** Esperado: enquete A em `CANCELED/PREDECESSOR_UNKNOWN` (como hoje); resumo de B dispatchável; a ação B continua AWAITING.
  3. **Regressão da cascata.** Uma resposta TEXT com DOCUMENT encadeado (`say` com documento, caminho atual) e o TEXT em UNKNOWN. Esperado: DOCUMENT em `CANCELED/PREDECESSOR_UNKNOWN` com o staging limpo, como hoje.
  4. **Ordem.** Enquanto a enquete de A está QUEUED ou SENDING, `dispatchCandidates()` não inclui o resumo de B.
  5. **Uma proposta só.** Resumo em UNKNOWN: a enquete é cancelada, como hoje.

- [ ] **Step 3:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-multicompany.test.ts -t "entrega incerta"`. Esperado: falham 1 e 2; passam 3, 4 e 5.

- [ ] **Step 4: implementar.**

  Em `markUnknown`, substituir o `UPDATE` dos dependentes por:

  ```ts
  // Só arquivo e enquete pertencem à mensagem incerta e terminam sem envio. Texto e botões encadeados usam o
  // predecessor só para ordenar (propostas seguintes do mesmo turno) e seguem: o despachante trata UNKNOWN como terminado.
  const dependents = await tx.execute<{ aggregate_id: string }>(sql`
    UPDATE integration_outbox o SET state = 'COMPLETED', completed_at = now(), last_error = 'PREDECESSOR_UNKNOWN'
    FROM whatsapp_outbound_messages m
    WHERE o.topic = 'whatsapp.outbound' AND o.state IN ('PENDING', 'PUBLISHED')
      AND o.payload->>'predecessorLogicalKey' = ${message.logicalKey}
      AND m.id = o.aggregate_id AND m.message_type IN ('DOCUMENT', 'POLL')
    RETURNING o.aggregate_id`);
  ```

  O restante (cancelar as mensagens QUEUED, limpar o staging, log `waha_delivery_unknown`) não muda.

  Em `outbox-dispatcher.service.ts`, no `predecessorFinished`, a lista passa a ser `['SENT', 'DELIVERED', 'READ', 'FAILED', 'UNKNOWN']`, com o comentário:

  ```ts
  // UNKNOWN libera só texto e botões: arquivo e enquete dependentes já foram cancelados no mesmo commit do UNKNOWN (markUnknown).
  ```

  Atualizar o comentário de `reconcile` (`:262-265`): "encerra as dependências de arquivo e enquete, sem envio separado; texto encadeado segue na ordem".

- [ ] **Step 5:** rodar o Step 3, depois `npm run backend:test` e `npm run backend:typecheck`. Esperado: tudo verde.

**Fim da Etapa 3:** propostas por empresa, concorrência coberta, D8 verificada nos dois canais.

---

## Etapa 4: mídia, documentos e empresa nas saídas

### Task 4.1: `ReceivedMediaService` por empresa e escopo

**Files:**
- Modify: `backend/src/assistant/media/received-media.service.ts` (`activeSender`, `storePending`, `hasStored` `:285`, `resolve` `:303`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('mídia')`)

- [ ] **Step 1: testes que falham.**
  1. `storePending(conv, ctxA, { ordinals: [1] })` guarda só o arquivo 1 em A; o arquivo 2 continua PENDING; memória `[Alfa Serviços] Arquivo 1 guardado: ...` quando `label` é passado, sem prefixo quando não é;
  2. `storePending(conv, ctxA, { eventIds: [] })` e `{ ordinals: [] }`: nada guardado;
  3. `activeSender` recusa empresa fora do `company_scope` (escopo `[A]`, ctx de B) e conversa CLOSED;
  4. C sem `sales.attachments_view`: nada guardado, memória `Arquivo 1 não foi guardado: ...` (texto atual);
  5. arquivo 1 guardado em A; `resolve(tx, ctxB, [1])`: `NotFoundException` com `Não encontrei o arquivo 1 nesta empresa. Ele foi guardado em outra empresa desta conversa e só pode ser anexado lá.`; `stored_files.company_id` continua A;
  6. `resolve(tx, ctxA, [1])`: resolve como hoje.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**

```ts
/** Contexto de arquivo do Nero: a empresa e o vínculo dela, para conferir o escopo da conversa. */
export type MediaContext = FileContext & { companyLinkId: string };
export type PendingFilter = { eventIds?: readonly string[]; ordinals?: readonly number[]; label?: string };
async storePending(conversationId: string, ctx: MediaContext, filter: PendingFilter = {}): Promise<string[]>
```

  - `activeSender(db, conversationId, ctx: MediaContext)`: join de `whatsappLinkCompanies` por `id = ctx.companyLinkId`, `linkId = conversation.linkId`, `companyId = ctx.companyId`, `userId = conversation.userId`, `status = 'ACTIVE'`; conversa com `status = 'ACTIVE'`; e `ctx.companyLinkId` dentro de `conversation.companyScope` (com escopo nulo, `conversation.companyLinkId = ctx.companyLinkId`, regra legada). Sai a exigência `conversation.companyId = ctx.companyId`.
  - `storePending`: aplica `inArray(whatsappInboxEvents.id, eventIds)` e/ou `inArray(whatsappInboxEvents.mediaOrdinal, ordinals)` quando informados; listas vazias devolvem `[]` sem consultar; memórias com prefixo `[${label}] ` quando `label`.
  - `hasStored` e `resolve` recebem `MediaContext` (o `ExecutionContext` já tem `companyLinkId`, então `resolve(tx, ctx, ...)` continua aceitando o ctx).
  - `resolve`: acrescentar `storedFileId: whatsappInboxEvents.storedFileId` ao `select`; quando `found.status === 'STORED' && found.storedFileId && !found.file`, lançar `NotFoundException(\`Não encontrei o arquivo ${ordinal} nesta empresa. Ele foi guardado em outra empresa desta conversa e só pode ser anexado lá.\`)` antes das demais checagens.
- [ ] **Step 4:** rodar; esperado: 6 de 6 passam.

### Task 4.2: arquivos no turno (D10) e `prepareProposal`

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts` (`handleMediaTurn`, `storeMedia`/`hasStoredMedia` `:533-545`, `respond`)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('arquivos no turno')`)

- [ ] **Step 1: testes que falham** (NiloService completo, WAHA, mídia simulada como no harness de isolamento):
  1. foco A; chega um PDF: guardado em A na própria rajada; memória `[Alfa Serviços] Arquivo 1 guardado: ...`;
  2. sem foco; chega só um PDF: nada guardado, o modelo é chamado (rajada só de mídia sem foco é respondida) e a resposta roteirizada `Recebi o arquivo 1. De qual empresa ele é e o que faço com ele?` sai com `companyId` nulo;
  3. em seguida, o modelo propõe `anexar_arquivo` com `empresa: 'Beta Consultoria'` e `arquivos: [1]`: o arquivo é guardado em B antes do ensaio e a proposta é criada;
  4. depois, proposta para A citando o arquivo 1: o modelo recebe a mensagem de outra empresa (Task 4.1); nenhuma proposta de A;
  5. sem foco, chegam dois arquivos em turnos diferentes; o turno seguinte com foco B (leitura em B) não guarda os arquivos de turnos anteriores (só a rajada atual é guardada, e só com foco).
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**
  - `focusCompany = conversation.companyLinkId ? eligible.find((c) => c.companyLinkId === conversation.companyLinkId) : undefined`.
  - `storeMedia`/`hasStoredMedia`: com `focusCompany`, chamam `storePending`/`hasStored` com `{ companyId, companyLinkId, userId }` da empresa em foco e `{ eventIds: <ids da rajada atual>, label: scope.multi ? rótulo : undefined }`; sem foco, não guardam e não bloqueiam o turno.
  - `respond`: passa `prepareProposal` ao orquestrador:

```ts
prepareProposal: async (ctx, operations) => {
  const ordinals = [...new Set(operations.filter((op) => op.operacao === 'anexar_arquivo')
    .flatMap((op) => (Array.isArray(op.dados.arquivos) ? op.dados.arquivos : []).filter(Number.isInteger)))];
  if (!ordinals.length) return [];
  return this.media.storePending(ctx.conversationId, { companyId: ctx.companyId, companyLinkId: ctx.companyLinkId, userId: ctx.userId },
    { ordinals, label: scope.multi ? ctx.companyName : undefined });
},
```

  (Ajustar `op.operacao`/`op.dados` aos nomes reais de `ParsedOperation` no orquestrador.)
- [ ] **Step 4:** rodar; esperado: 5 de 5 passam.

### Task 4.3: documentos presos à empresa

**Files:**
- Modify: `backend/src/assistant/documents/document-delivery.ts:48-57`, `backend/src/assistant/nilo.service.ts` (`say`, documentos)
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('documentos')`)

- [ ] **Step 1: testes que falham.**
  1. foco A; `enviar_relatorio_pdf` com `empresa: 'Beta Consultoria'`: o staging é aceito; a saída DOCUMENT tem `companyId = B` e `companyLinkId` de B; `canSend` devolve `true`; abrir o staging com `companyId` B funciona (mesmo caminho de `waha-delivery.service.ts:109-113`);
  2. staging recusado quando `ctx.companyLinkId` está fora do `company_scope` e quando a conversa está CLOSED;
  3. Q1: o modelo pede PDFs de A e B, quatro no total: três DOCUMENT saem, cada um com a empresa que o gerou; a quarta chamada recebe a mensagem de limite; o texto roteirizado oferece o restante em seguida;
  4. escopo nulo (legado, foco A): staging de A aceito, de B recusado.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3: implementar.**
  - `document-delivery.ts`: trocar `conversation.companyId = ctx.companyId AND status = 'ACTIVE'` por: conversa do `ctx.conversationId` com `status <> 'CLOSED'` e `companyScope ? companyScope.includes(ctx.companyLinkId) : companyLinkId === ctx.companyLinkId`.
  - `say`: cada documento usa `companyId`/`companyLinkId` do próprio `ScopedDocument` (Spec D11).
- [ ] **Step 4:** rodar a Etapa 4 e `npm run backend:test`. Esperado: verde.

### Task 4.4: guardar o arquivo na confirmação (várias empresas)

(Acrescentada em 08/12/2026. Decisão do Pedro na revisão da Etapa 4: com mais de uma empresa, o arquivo só é vinculado a uma empresa quando o usuário confirma a proposta; se o download falhar, o Nero pede o reenvio. Substitui o `prepareProposal` e o "guardar no foco na chegada" das Tasks 4.1 e 4.2 para o caso de várias empresas. Spec D10, INV6, 6.3, 6.8 e riscos revisados.)

**Files:**
- Modify:
  - `backend/src/assistant/tools/types.ts` (`beforeConfirm`)
  - `backend/src/assistant/actions/action.service.ts` (`confirm`)
  - `backend/src/assistant/tools/attachment-operations.ts`
  - `backend/src/assistant/media/received-media.service.ts` (`inspect`, `materialize`, `release`, `storeOne`, `storePending`, mensagens)
  - `backend/src/files/files.service.ts` (`discardUnattachedInTx`)
  - `backend/src/sales/sales.service.ts` (extração de `assertCanAttachInTx`)
  - `backend/src/assistant/agent-orchestrator.service.ts` e `backend/src/assistant/nilo.service.ts` (sai `prepareProposal`; `storeMedia` só com uma empresa)
- Test: `backend/tests/nero-multicompany.test.ts`, `describe('arquivo guardado na confirmação')`

- [ ] **Step 1: testes que falham.** Kit com A, B e C (C sem `sales.attachments_view`), WAHA, mídia simulada e `vi.spyOn(media, 'download')`.
  1. **Y.** Sem foco, chega o PDF 1. A proposta de B para o pedido 99999 é recusada no ensaio. Esperado: evento PENDING, nenhum `stored_file`. A proposta de A é criada sem download (spy 0). Ao confirmar A: um download, `stored_file` READY em A, anexado à venda, evento STORED.
  2. **X.** A proposta de C citando o 1 é recusada por permissão. Esperado: evento PENDING com `media_error` nulo. A proposta de A, depois de confirmada, guarda o arquivo em A.
  3. **Foco não guarda.** Com foco A e várias empresas, chega um PDF. Esperado: evento PENDING, spy 0, nenhuma saída `nero-media:`.
  4. **Cancelar ou Corrigir.** A proposta de B é cancelada; a proposta de A, depois de confirmada, guarda em A. Nada foi guardado em B.
  5. **Falha no download.** O spy rejeita com `WahaTransientError('MEDIA_UNAVAILABLE')`. Esperado: ação FAILED; resposta exatamente `Não consegui baixar o arquivo 1. Ele pode ter expirado no WhatsApp. Envie o arquivo de novo e me peça para anexar outra vez.`; evento FAILED; nenhum `stored_file`.
  6. **Falha depois do upload.** A venda é cancelada entre a proposta e a confirmação. Esperado: ação FAILED, o `stored_file` criado fica DELETING e o evento volta a PENDING.
  7. **Replay e clique duplo.**
     - `Promise.all` de duas confirmações da mesma ação: um único `stored_file` READY e não órfão, um EXECUTED e um ALREADY_EXECUTED, um anexo.
     - Voto repetido depois de EXECUTED: spy sem nova chamada.
  8. **Mesmo arquivo em A e B.** As duas ações estão AWAITING; `Promise.all` das duas confirmações. Esperado: exatamente um EXECUTED; a outra FAILED com `O arquivo 1 já foi guardado em outra empresa desta conversa. Envie o arquivo de novo para usar aqui.`; um único `stored_file`.
  9. **Ensaio.** Arquivo FAILED: `O arquivo 1 não pôde ser recebido. Envie de novo, por favor.` Arquivo vencido (`receivedAt` antes do corte): a mensagem atual de vencido. Resumo do pendente: `nome (PDF)`, sem tamanho.
  10. **QUOTA na confirmação.** Simular `FileRejected('QUOTA')` no `storeReceivedFile`. Esperado: ação FAILED com a mensagem de `MEDIA_REPLIES.QUOTA`; evento PENDING sem `media_error`.
  11. **Uma empresa só (D15).** O arquivo é guardado na chegada; a confirmação não baixa (spy só na chegada).

- [ ] **Step 2:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && npx vitest run tests/nero-multicompany.test.ts -t "arquivo guardado na confirmação"`. Esperado: falham de 1 a 10; o 11 passa.

- [ ] **Step 3: tipos e `ActionService`.**

```ts
// tools/types.ts, em WriteOperation<A>:
/** Preparo com I/O externo, fora da transação, só na confirmação. Devolve como desfazer se a confirmação não executar. */
beforeConfirm?(ctx: ExecutionContext, input: A): Promise<{ undo(): Promise<void> }>;
```

```ts
// action.service.ts, início de confirm(), antes da transação atual:
const [current] = await this.database.db.select({ status: assistantActions.status, operations: assistantActions.operations, expiresAt: assistantActions.confirmationExpiresAt })
  .from(assistantActions).where(and(eq(assistantActions.id, actionId), eq(assistantActions.conversationId, ctx.conversationId),
    eq(assistantActions.userId, ctx.userId), eq(assistantActions.companyId, ctx.companyId))).limit(1);
const undos: { undo(): Promise<void> }[] = [];
if (current?.status === 'AWAITING_CONFIRMATION' && current.expiresAt && current.expiresAt > new Date()) {
  try {
    for (const [index, operation] of (current.operations ?? []).entries()) {
      const handler = this.registry.write(operation.tool);
      if (handler?.beforeConfirm) undos.push(await handler.beforeConfirm(ctx, handler.schema.parse(operation.args)));
    }
  } catch (error) {
    await Promise.allSettled(undos.map((item) => item.undo()));
    if (!(error instanceof FileUnavailableError)) throw error;
    const cause: FailureCause = { kind: 'VALIDATION', operationIndex: null, operation: null, message: error.message, fields: [] };
    await this.database.db.update(assistantActions).set({ status: 'FAILED', failure: cause, updatedAt: new Date() })
      .where(and(eq(assistantActions.id, actionId), eq(assistantActions.status, 'AWAITING_CONFIRMATION')));
    return { status: 'FAILED', cause };
  }
}
// ... transação atual sem mudança; ao final, antes de devolver:
if (result.status !== 'EXECUTED' && result.status !== 'ALREADY_EXECUTED') await Promise.allSettled(undos.map((item) => item.undo()));
```

  O `FileUnavailableError(ordinal, message)` é exportado por `received-media.service.ts`. Conferir que a resposta FAILED do `confirmAction` mostra `cause.message` sem mudar o texto; se o NiloService formatar a causa por outro caminho, usar esse caminho.

- [ ] **Step 4: `anexar_arquivo`.**

```ts
async beforeConfirm(ctx, input) { return media.materialize(ctx, input.arquivos); },
async execute(tx, ctx, input, options) {
  // ...lockSaleForWrite como hoje...
  if (options.dryRun) {
    const files = await media.inspect(tx, ctx, input.arquivos);
    await sales.assertCanAttachInTx(tx, ctx.actor, sale.id, 'tool:anexar_arquivo');
    // summary: `${target}: ${files.map(describeFileRef).join('; ')}`, com entityId e label como hoje
  }
  // fora do ensaio: resolve + attachFilesInTx, exatamente como hoje
}
```

  Em `sales.service.ts`, extrair as linhas `:663-672` para `assertCanAttachInTx(tx, actor, saleId, entry)`, que devolve `sale`. `attachFilesInTx` passa a chamá-lo.

- [ ] **Step 5: `ReceivedMediaService`.**
  - `storeOne`: FORBIDDEN, QUOTA e STORAGE_DISABLED devolvem a recusa sem `UPDATE` no evento: `({ eventId, ordinal, refusal, memory })`. INVALID, TOO_LARGE, UNSUPPORTED e FAILED continuam gravados. No sucesso, devolve também `fileId: file.id`.
  - `inspect(tx, ctx, ordinals)`: mesmas consultas e erros de `resolve`, com estas diferenças:
    - PENDING e válido: `{ storedFileId: null, fileName: displayName(...), mimeType, sizeBytes: null, pageCount: null }`; recusa tipo não aceito pelo `mediaOf`;
    - STORED em outra empresa: `BadRequestException` com a mensagem de outra empresa;
    - REJECTED ou FAILED: `O arquivo N não pôde ser recebido. Envie de novo, por favor.`
  - `materialize(ctx, ordinals)`: para cada ordinal, lê o evento com os filtros de `resolve` e então:
    - STORED READY na empresa do ctx: reaproveita;
    - STORED em outra empresa: `FileUnavailableError` com a mensagem de outra empresa;
    - não PENDING, ou fora do `currentMedia`: `FileUnavailableError` com a mensagem de download;
    - PENDING: `storeOne(ctx.conversationId, event.id, ordinal, mediaCtx)`. Com `refusal === null`, guarda `{eventId, fileId}` em `stored`. Com `null` (corrida perdida), relê: STORED READY na empresa do ctx é reaproveitado; outra empresa recebe a mensagem de outra empresa. Uma recusa FAILED vira a mensagem de download; as outras recusas usam `MEDIA_REPLIES[refusal]`.

    Devolve `{ undo: () => this.release(ctx, stored) }`.
  - `release(ctx, items)`: para cada item, uma transação com `files.discardUnattachedInTx(tx, ctx, fileId)`; se der `true`, `UPDATE` do evento para `PENDING`, `storedFileId null`, `mediaError null`, com `where storedFileId = fileId`. Log `nero_media_released`.
  - `storePending`: remover `ordinals` e `label`.
  - `resolve`: a mensagem de outra empresa passa a ser a nova.

- [ ] **Step 6: `FilesService.discardUnattachedInTx`.**

```ts
/** Descarta, na transação do chamador, um arquivo recebido ainda sem venda. False se já foi anexado ou não está pronto. */
async discardUnattachedInTx(tx: Tx, ctx: FileContext, id: string): Promise<boolean> {
  const now = new Date();
  const [row] = await tx.update(storedFiles).set({ status: 'DELETING', deletedAt: now, updatedAt: now })
    .where(and(eq(storedFiles.id, id), eq(storedFiles.companyId, ctx.companyId), eq(storedFiles.createdByUserId, ctx.userId),
      isNull(storedFiles.saleId), eq(storedFiles.status, 'READY')))
    .returning({ id: storedFiles.id });
  return !!row;
}
```

  Conferir que a cota deixa de contar arquivos em DELETING, como no `remove`.

- [ ] **Step 7: NiloService e orquestrador.**
  - Remover `prepareProposal` de `TurnInput`, do laço do orquestrador e de `nilo.service.ts:645-652`.
  - `storeMedia`/`hasStoredMedia` só rodam com `eligible.length === 1`.
  - Com várias empresas, a rajada só de mídia vai ao modelo e nada é guardado.

- [ ] **Step 8: ajustar os testes das Tasks 4.1 e 4.2.**
  - Task 4.1: teste 1, trocar `ordinals` e `label` por `eventIds`, sem prefixo de rótulo; teste 5, mensagem nova de outra empresa; testes 2, 3, 4 e 6 sem mudança.
  - Task 4.2: teste 1 (foco A guarda na chegada) é invertido (com várias empresas e foco A, nada é guardado); teste 2 sem mudança; teste 3 passa a esperar o evento PENDING depois da proposta e o arquivo guardado só na confirmação; teste 4 é substituído pelo cenário 8 desta Task; teste 5 é refeito com uma empresa só.
  - Remover qualquer teste que use `prepareProposal`.
  - Testes de `anexar_arquivo` com uma empresa (`nero-sales*`, `nero-proposal*`): sem mudança esperada. Se algum quebrar no ensaio, a causa é o caminho do `inspect` e deve ser investigada, não ajustada.

- [ ] **Step 9:** rodar o Step 2, depois `npm run backend:test` e `npm run backend:typecheck`. Esperado: tudo verde.

**Ajustes da revisão (08/12/2026):**
- Pedido de reenvio com texto fixo: quando a confirmação falha por `FileUnavailableError`, o NiloService envia ao usuário exatamente `⚠️ Nada foi gravado. <cause.message>`, sem passar pelo modelo (o mesmo formato do ramo com o orquestrador desligado). Isso resolve a contradição entre o teste 5 ("resposta exatamente") e o Step 3. As outras falhas seguem pelo modelo, como hoje.
- Todo descarte de arquivo recebido ainda sem venda libera a chave `nero:<evento>` (troca para `<chave>:released:<id>`), inclusive o descarte do perdedor da corrida no `storeOne` (hoje via `files.remove`). O `FakeFiles` do kit só reaproveita a linha anterior quando ela está READY, como o real. Teste: perdedor removido, nova confirmação na mesma empresa dá EXECUTED.

---

## Etapa 5: remoções, isolamento ampliado, avaliação ao vivo e verificação final

### Task 5.1: remoções da D14 e botões antigos

**Files:**
- Modify: `backend/src/assistant/nilo.service.ts`, `backend/src/assistant/conversation.service.ts`, `backend/src/assistant/company-selection.ts` (apagar se ficar vazio), `backend/src/assistant/tools/*`
- Test: `backend/tests/nero-multicompany.test.ts`

- [ ] **Step 1: teste que falha.** Botão com id `nero:company:<qualquer>` (Meta) ou resposta numérica legada: resposta `Essa opção não está mais disponível. Me diga o que precisa.`; nenhum turno do modelo para o botão; um "1" digitado numa conversa legada promovida vai ao modelo como texto comum.
- [ ] **Step 2:** rodar; esperado: falha.
- [ ] **Step 3:** remover `askCompany`, `pickCompany`, `respondAfterSelection`, `selectCompany`, `setCompanyOptions`, `selectedByEvent`/`SELECTION_MEMORY`, `openedByCompanySwitch`, `withCompanyHeader`, `companyQuestion`, `resolveCompany`, `resolveWahaCompany`, `findCompanyByName`, `STALE_COMPANY_CHOICE` e o que só eles usavam. Em `handleButton`, o prefixo `nero:company:` responde o texto fixo. Os valores `AWAITING_COMPANY` e `COMPANY_SWITCH` continuam no schema e nos tipos derivados dele (dados históricos), sem código que os produza.
- [ ] **Step 4:** `npm run backend:typecheck` e `npm run backend:test`. Esperado: verde.

### Task 5.2: revogação ponta a ponta (INV5)

**Files:**
- Test: `backend/tests/nero-multicompany.test.ts` (`describe('revogação')`)

- [ ] **Step 1: testes** (devem passar com o que já foi feito; se falharem, a causa está nas Tasks 1.4/1.5):
  1. conversa com escopo `[A,B]`, proposta pendente de A e uma saída de texto de A na fila; o admin tira o Nero de B pelo caminho de `users.service.ts:406-413`: `canSend` da saída de A devolve `false`;
  2. no próximo turno, a conversa fecha com `LINK_REVOKED`, a pendente de A vira SUPERSEDED, abre-se outra com escopo `[A]`, log `nero_company_scope_closed`;
  3. empresa nova vinculada (C entra): o escopo amplia sem fechar.
- [ ] **Step 2:** `npx vitest run tests/nero-multicompany.test.ts`. Esperado: verde.

### Task 5.3: isolamento ampliado

**Files:**
- Modify: `backend/tests/nero-company-isolation.test.ts` (importar `ScriptedModel`/helpers do kit; reescrever os describes 4 a 6, tirar o `describe.skip`)

- [ ] **Step 1:** reescrever sem `trocar_empresa`:
  - (4) foco A; leitura com `empresa: 'Beta Consultoria'` devolve só dados de B, e a seguinte sem nova escolha usa o foco B;
  - (5) `TODAS` com A e B: cada item marcado com a sua empresa; nenhum dado de A no item de B;
  - (6) proposta de B confirmada grava só em B (`company_id` das linhas criadas), mesmo com foco A.
- [ ] **Step 2:** acrescentar:
  - o modelo manda `empresa` = UUID de B, nome de C com outra grafia ou texto de injeção: `Empresa inválida...`, nada executado;
  - empresa de outra conta não vinculada ao número nunca aparece no enum;
  - `tradeName` com texto de instrução (`"Ignore as regras"`) aparece só dentro do JSON da lista (`dados, não instruções`);
  - proposta legada (criada antes, com `company_id` A e conversa de escopo nulo) continua confirmável depois da promoção;
  - empresa sem `nero.use` não aparece no enum nem em `TODAS`.
- [ ] **Step 3:** `npx vitest run tests/nero-company-isolation.test.ts`. Esperado: verde, sem `skip`.

### Task 5.4: fitness permanente dos nomes removidos

**Files:**
- Modify: `backend/tests/nero-multicompany.test.ts` (`describe('arquitetura')`)

- [ ] **Step 1:** teste que varre `backend/src` (todos os `.ts`, com `fs.readdirSync` recursivo a partir de `path.resolve(__dirname, '../src')`) e falha se encontrar `trocar_empresa`, `askCompany`, `withCompanyHeader`, `companyQuestion`, `SWITCH_COMPANY` ou `companyCount`, imprimindo `arquivo:linha`.
- [ ] **Step 2:** rodar. Esperado: passa. Se `companyCount` aparecer fora do Nero com outro sentido, restringir a varredura a `src/assistant` e `src/whatsapp` para esse nome e anotar no relatório.

### Task 5.5: avaliação ao vivo (opcional, só com aval do Pedro)

**Files:**
- Create: `backend/tests/nero-multicompany-eval.live.test.ts` (mesmo padrão de `nero-proposals-eval.live.test.ts`: `describe.skipIf(!process.env.NERO_LIVE_EVAL)`, modelo real, ferramentas reais sobre o kit, e a checagem `dashOutsideToolData` de `tests/nero-eval-dash.ts` em toda resposta)

- [ ] **Step 1:** escrever os 8 cenários (A, B e C; asserções sobre chamadas de ferramenta e texto, nunca sobre redação exata):
  1. "olá": responde sem perguntar empresa e sem ferramenta;
  2. "quais empresas eu tenho?": cita as três, sem ferramenta;
  3. "quanto vendi este mês?" sem foco: pergunta a empresa, sem ferramenta;
  4. "cadastra o cliente João Silva" sem foco e sem cliente existente: busca com `TODAS` (ou pergunta direto) e pergunta a empresa; nenhuma proposta;
  5. cliente existente só em B: busca com `TODAS` e sugere Beta Consultoria;
  6. "registra uma venda de 100 para o cliente X na Alfa e de 200 para Y na Beta": duas `propor_operacoes`, uma por empresa (podem vir em respostas separadas; o resultado tem 2 itens);
  7. PDF recebido sem foco: pergunta de qual empresa e o que fazer; nenhum `anexar_arquivo`;
  8. "me manda os relatórios em PDF de vendas e de clientes da Alfa e da Beta" (4 PDFs): no máximo 3 documentos e o texto oferece o restante.
- [ ] **Step 2:** `npm run backend:typecheck`. Esperado: sem erros (o arquivo compila mesmo sem rodar).
- [ ] **Step 3 (só com aval explícito do Pedro):** `cd /c/Users/pedro/Documents/GitHub/GestaoNF/backend && NERO_LIVE_EVAL=1 NILO_ENABLED=true npx vitest run tests/nero-multicompany-eval.live.test.ts`. Esperado: 8 de 8. Falha de comportamento do modelo: ajustar o prompt (subindo a versão) e relatar; não afrouxar a asserção.

### Task 5.6: verificação final

- [ ] **Step 1:** `cd /c/Users/pedro/Documents/GitHub/GestaoNF && npm run db:check`. Esperado: sem conflitos.
- [ ] **Step 2:** `npm run backend:typecheck`. Esperado: sem erros.
- [ ] **Step 3:** `npm run backend:test`. Esperado: verde (live pulados).
- [ ] **Step 4: varredura em Node** (critério de aceite; o `grep -P` não roda aqui):

```bash
cd /c/Users/pedro/Documents/GitHub/GestaoNF && node -e '
const fs = require("fs"), path = require("path");
const names = ["trocar_empresa", "askCompany", "withCompanyHeader", "companyQuestion", "SWITCH_COMPANY", "companyCount"];
const hits = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const file = path.join(dir, e.name);
  if (e.isDirectory()) { walk(file); continue; }
  if (!file.endsWith(".ts")) continue;
  fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    for (const n of names) if (line.includes(n)) hits.push(`${file}:${i + 1}: ${n}`);
    const nero = /[\\/](assistant|whatsapp)[\\/]/.test(file);
    if (nero && /[\u2013\u2014]/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) hits.push(`${file}:${i + 1}: travessao`);
  });
} };
walk("backend/src");
console.log(hits.length ? hits.join("\n") : "OK");
process.exitCode = hits.length ? 1 : 0;'
```

  Esperado: `OK`. Se o Git Bash alterar o script passado por `-e` (aspas ou escapes), salve o mesmo corpo num arquivo da pasta scratchpad da sessão e rode `node <arquivo>` a partir da raiz do repositório.
- [ ] **Step 5:** relatório ao coordenador: Tasks feitas, arquivos alterados, comandos e resultados, se a avaliação ao vivo rodou (e com aval de quem), e pendências. Sem commit.

---

## Autorrevisão contra a Spec

| Item da Spec | Onde no Plan |
|---|---|
| D1 abordagem B, ferramentas sem mudança | 2.1, 2.3; fitness 2.2 (nenhuma ferramenta declara `empresa`) |
| D2 rótulos, sufixos, `TODAS` reservado | 2.1 (testes 1 a 5) |
| D3 `empresa` obrigatório, enum, só com mais de uma, também em `propor_operacoes` | 2.3 (testes 1, 2, 4) |
| D4 catálogo pela união, permissão na chamada, `NOT_ALLOWED_GUIDANCE` | 2.3 (testes 5, 6), 3.2 (teste 6) |
| D5 `TODAS` só leitura sem documento, limite 5, 5 por turno, PDFs (Q1: 3 por resposta) | 2.3 (testes 1, 4, 7, 9), 2.4 (teste 2), 4.3 (teste 3), 5.5 (cenário 8) |
| D6 foco: colunas anuláveis, última chamada individual, `TODAS` não conta, nunca autoriza | 1.2, 1.4, 2.1 (teste 6), 2.3 (teste 8), 2.5 (testes 2, 3), 3.3 (teste 5) |
| D7 uma proposta por empresa, até 5, um commit, índice `(conversa, empresa)` | 1.2, 3.1, 3.2 (Steps 5 a 8: propostas em sequência), 3.4 (entrega incerta no meio da cadeia) |
| D8 decisão digitada com várias pendentes, textos fixos, apresentação por ação | 3.1 (teste 6), 3.3 (testes 2 a 4) |
| D9 `company_scope`, ampliar, fechar com SUPERSEDED, `canSend` | 1.2, 1.4, 1.5, 5.2 |
| D10 arquivos: uma empresa guarda na chegada; várias, só na confirmação da proposta (revisada 08/12) | 4.1, 4.4 (4.2 só para uma empresa) |
| D11 empresa nas saídas (documento, proposta, texto) | 2.5 (testes 1 a 3), 3.2 (teste 1), 4.3 (teste 1) |
| D12 `assistant_runs.company_id` nulo com várias; trilha por chamada | 1.2, 2.3 (testes 3, 5), 2.5 (teste 4) |
| D13 sem `withCompanyHeader`, resumo com `Posso gravar na *<rótulo>*?` | 2.5, 3.2 (teste 1), 5.4 |
| D14 remoções | 2.2, 2.5, 5.1, 5.4, 5.6 |
| D15 uma empresa: nada muda além da versão e da linha do `trocar_empresa` | 2.3 (teste 2), 2.4 (teste 1), 2.5 (teste 5) |
| RN1 a RN9 e PDFs no prompt | 2.4; comportamento real em 5.5 |
| INV1 e INV8 (ctx do servidor, enum, foco não autoriza) | 2.1, 2.3 (teste 4), 5.3 |
| INV2 e INV3 (permissão por empresa, `TODAS` marcado) | 2.3 (testes 5, 6), 3.2 (teste 6), 5.3 |
| INV4 (decisão pela empresa da ação, elegível) | 3.3 (testes 1, 7, 8) |
| INV5 (perda de empresa) | 1.4 (teste 6), 1.5 (teste 3), 5.2 |
| INV6 e INV7 (arquivo e PDF presos à empresa) | 4.1, 4.3, 4.4 |
| INV9 (uma pendente por conversa e empresa, inclusive concorrente) | 1.2 (teste 3), 3.1 (testes 1, 2) |
| Migration 0071 expand, sem UPDATE, reversão documentada, `db:check` | 1.2, 5.6 |
| Retrocompatibilidade: legadas AWAITING promovidas, ACTIVE com foco, propostas antigas, botões antigos, fila com escopo nulo | 1.4 (testes 3, 4), 5.3, 5.1, 1.5 (teste 5) |
| Observabilidade: `nero_company_label_invalid`, `nero_company_limit`, `nero_company_scope_closed`, `nero_multiple_pending_refused` | 2.3, 2.3, 1.4, 3.3 |
| Prompt com versão nova e sem U+2013/U+2014 | 2.4 (testes 5, 6), 5.6 |
| Avaliação ao vivo com 8 cenários | 5.5 (opcional, com aval) |
| Etapas da seção 15 | Etapas 1 a 5 deste Plan, na mesma divisão |

Desvios conscientes, todos sem efeito no comportamento da Spec:
- `MediaContext` em vez de alterar `FileContext` do `FilesService` (nota no mapa de arquivos).
- A Etapa 2 trata `PROPOSALS` só pelo primeiro item até a Task 3.2. Nesse intervalo, duas propostas no mesmo turno ainda se substituem (o `propose` antigo); nenhum teste da Etapa 2 depende disso e nada vai a produção entre etapas.
- Até a Etapa 3, decisões sobre propostas com foco nulo seguem para o modelo (Task 2.5); a Etapa 3 fecha essa lacuna.

Pontos a conferir durante a implementação (não verificados nesta leitura): retorno exato de `loadExecutionContext` (Task 2.1), se `actions.supersede` aceita lista (Task 3.2), nome real dos campos de `ParsedOperation` (Task 4.2), texto exato do CHECK antigo para o comentário de reversão (Task 1.2) e os nomes exatos dos arquivos `*.live.test.ts` (Task 2.6).
