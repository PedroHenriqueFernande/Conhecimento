# Exclusão de Conta pelo Titular Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O atleta exclui a própria conta pelo perfil (LGPD, art. 18). A conta é anonimizada e passa a EXCLUIDO de forma irreversível. O que resguarda a empresa fica guardado: inscrições, pagamentos, aceites, auditoria e uma cópia `ContaExcluida`. Login, permissões, marketing e arquivos pessoais saem.

**Architecture:** Uma transação `identityTransaction` (Serializable, com retentativa) faz tudo o que é banco, na ordem da Spec §8. Os efeitos externos (fila de e-mail, storage R2, cache) rodam depois do commit, e cada um tem um dono durável. As invariantes ficam no banco: CHECK de coerência em `usuarios`, papel da aplicação sem DELETE nas tabelas de resguardo, e a cláusula RN15(b) dentro da única `regra()` de reivindicação. A trava contra e-mail para o sentinela fica no ponto único de envio. No frontend, um `<dialog>` nativo com estado em união discriminada.

**Tech Stack:** Fastify + TypeScript + Prisma 5.22 (PostgreSQL), Vitest (unit e integração com Docker), BullMQ/Redis, Resend, R2. Frontend em Next.js 16, React 19 e Tailwind 4, com Vitest, happy-dom e Testing Library.

**Spec (aprovada em 10/12/2026):** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Exclusão de Conta - Spec.md`. Os códigos RNx, §x, Cx e Px deste Plan se referem a ela.

---

## Regras de execução (valem para todas as tarefas)

1. **Sem commit e sem staging.** O passo final de cada tarefa é "verificar diff" (`git diff -- <arquivos>` e `git status --short`). Os passos de commit da skill não se aplicam (regra do Pedro).
2. **Migration só local.** Use `npm run db:deploy` no banco local e `npm run test:docker:migrate` no banco de teste. Nunca rode migration em produção, porque quem executa é o Pedro. Nunca use `prisma db push`.
3. **O working tree tem trabalho não commitado de outras frentes.** Não reverta nem reescreva esses arquivos, só acrescente onde a tarefa indica:
   - avatar e "Remover foto": `avatar.service.ts`, `usuarios.routes.ts`, `perfil/page.tsx`;
   - opt-in de marketing no cadastro: `auth.routes.ts`, `identity-policy.service.ts`, `cadastro/page.tsx`;
   - retenção de acesso: `retencao-acesso.service.ts`, `expiration.worker.ts`;
   - tipos de inscrição: migrations, `schema.prisma` e os testes `migracao-*`;
   - documentos legais.

   Antes de editar um arquivo listado, leia o estado atual dele.
4. **Comandos.** Todos rodam a partir de `C:\Users\pedro\Documents\GitHub\ContaPassos\BackEnd` (ou `frontEnd`). No Git Bash use `cd /c/Users/pedro/Documents/GitHub/ContaPassos/BackEnd`.
   - Unit no backend: `npx vitest run <arquivo>`.
   - Integração no backend: suba a infraestrutura uma vez por sessão com `npm run test:docker:up`. Depois de cada migration nova, rode `npm run test:docker:migrate`. Um arquivo de integração roda com:
     ```
     docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts <arquivo>
     ```
     Neste Plan esse comando aparece abreviado como `INTEG <arquivo>`.
   - Frontend: `cd ../frontEnd && npx vitest run <arquivo>`.
5. **Fixtures de integração.** Reutilize `src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts` (`db`, `criarUsuario`, `criarEvento`, `criarPedido`, `criarInscricao`, `criarPagamentoDoPedido`, `chamar`, `cookiesDaResposta`, `limparFixtures`) e `src/modules/tipos-inscricao/__tests__/vinculo.fixtures.ts` (`cpfValido`, `criarAtleta`). O `limparFixtures` não apaga usuários que têm `ContaExcluida` (FK Restrict e papel sem DELETE). Isso é esperado, porque o banco de teste é descartável.
6. **Effort.** As Etapas 3 e 6 são de alto risco (dados pessoais, concorrência, autenticação). Acione o Implementador e o Revisor com `effort: high`.

## Deltas em relação à Spec (decisões técnicas deste Plan)

- **D1. RN22 já existe no working tree.** `src/services/retencao-acesso.service.ts` (não commitado) apaga as `sessoes` com `expiresEm < agora-190d OR revokedAt < agora-190d` e já é chamado por `limparLogsAntigos`. O critério da Spec (`expiresEm` e `lastUsedAt`) é equivalente na prática, porque o refresh dura no máximo 30 dias. A T12 só verifica, sem reimplementar.
- **D2. Mecanismo do "papel sem DELETE" (RN12, critério 8).** Os default privileges do dono das migrations dão DELETE a toda tabela nova, e o `db:verify-privileges` (`src/scripts/db/privilege-checks.ts:112-136`) exige DELETE em todas as tabelas. Por isso:
  - a migration faz `REVOKE DELETE` nas duas tabelas;
  - o verificador ganha a lista `TABELAS_SEM_DELETE`, em que a regra se inverte e a presença de DELETE vira falha.

  A alternativa descartada foi uma trigger BEFORE DELETE: contrariaria o texto aprovado.
- **D3. Lugar da trava RN17.** Ela fica em `enviar()` de `email.service.ts`, o único ponto que chama o Resend, e não na cadeia do worker. Assim cobre também o `PEDIDO_CONFIRMADO_RESUMO`, cujo destinatário é recalculado do pedido no envio (`email.worker.ts:226-231`) e poderia ser o sentinela. Continua sendo um lugar único.
- **D4. Teste 6 da Spec.** O envio do reembolso é privado ao seu serviço. A T10 prova que um `REEMBOLSO_PROCESSADO` com `to = inscricao.email` é enviado normalmente depois da exclusão. A T7 prova que a inscrição continua CONFIRMADA, ligada a U e com o e-mail próprio.
- **D5. Opt-in de marketing no cadastro (trabalho paralelo).** É um consentimento explícito. Pela RN14 ele deve liberar a supressão. **Confirmado pelo Pedro em 10/12/2026: a T18 deve ser executada.**

## Mapa de arquivos

**Criar (backend)**

| Arquivo | Responsabilidade |
|---|---|
| `prisma/migrations/20261219100000_exclusao_conta_enums/migration.sql` | Os três valores de enum novos, numa migration própria, porque não podem ser usados na mesma transação em que são criados |
| `prisma/migrations/20261219101000_exclusao_conta/migration.sql` | `excluido_em`, as tabelas de resguardo, a CHECK de coerência, os GRANTs sem DELETE e a RLS |
| `src/utils/conta-excluida.ts` | Formato e reconhecimento do e-mail sentinela |
| `src/services/supressao-marketing.service.ts` | Contrato da §11, que é o único lugar da regra de supressão de marketing |
| `src/modules/usuarios/conta-exclusao.service.ts` | Frase, bloqueios, consulta e a transação de exclusão (só banco) |
| `src/modules/usuarios/conta-excluida-arquivos.service.ts` | Remoção idempotente de avatar e comprovantes, e a varredura diária |
| Testes | Listados em cada tarefa |

**Modificar (backend)**

| Arquivo | Mudança |
|---|---|
| `prisma/schema.prisma` | Enums, `Usuario.excluidoEm`, `ContaExcluida` e `SupressaoEmailMarketing` |
| `src/scripts/db/privilege-checks.ts` | `TABELAS_SEM_DELETE` (D2) |
| `src/modules/whatsapp/whatsapp-consent.service.ts` | Variante transacional da revogação |
| `src/services/participante-conta.service.ts` | Cláusula RN15(b) em `regra()` e `anexarInscricoesSemDonoAContaExcluida` |
| `src/services/email.service.ts` | Trava do sentinela em `enviar()` e `sendContaExcluidaEmail` |
| `src/workers/email.worker.ts` | Ramificação `CONTA_EXCLUIDA` |
| `src/workers/expiration.worker.ts` | `limparArquivosContasExcluidas` no cleanup diário |
| `src/services/http-rate-limit.service.ts` | Política `contaExclusao` |
| `src/modules/usuarios/usuarios.routes.ts` | `GET` e `POST /me/exclusao`, mais os efeitos pós-commit (cookies, cache, fila, arquivos) |

**Frontend**

| Arquivo | Responsabilidade |
|---|---|
| `src/app/atleta/perfil/_components/ExcluirContaDialog.tsx` (criar) | Modal, pré-checagem, confirmação, envio e encerramento |
| `src/app/atleta/perfil/page.tsx` (modificar) | Estado `excluirAberto` e os dois botões de abrir (desktop e mobile) |

## Etapas e dependências

| Etapa | Tarefas | Depende de | Risco |
|---|---|---|---|
| 1. Fundação de dados | T1, T2 | nenhuma | Médio-alto (migration, privilégios) |
| 2. Blocos reutilizáveis | T3, T4, T5 | 1 | Médio (regra de reivindicação compartilhada) |
| 3. Serviço de exclusão | T6, T7, T8 | 2 | **Alto** (dados pessoais, concorrência) |
| 4. E-mail | T9, T10 | 1 | Médio |
| 5. Arquivos e retenção | T11, T12 | 1 (T11 é ligado no pós-commit da T14) | Médio |
| 6. Rotas | T13, T14 | 3, 4, 5 | **Alto** (autenticação, cookies) |
| 7. Frontend | T15, T16, T17 | 6 (contrato) | Médio |
| 8. Opt-in libera supressão (D5 confirmado) | T18 | 2 | Baixo |
| 9. Verificação final | T19 | todas | n/a |

As Etapas 4 e 5 podem rodar em paralelo à Etapa 3.

---

## Etapa 1: Fundação de dados

### Task 1: Schema, migrations e verificador de privilégios

**Files:**
- Modify: `BackEnd/prisma/schema.prisma`
- Create: `BackEnd/prisma/migrations/20261219100000_exclusao_conta_enums/migration.sql`
- Create: `BackEnd/prisma/migrations/20261219101000_exclusao_conta/migration.sql`
- Modify: `BackEnd/src/scripts/db/privilege-checks.ts`
- Test: `BackEnd/src/modules/usuarios/__tests__/exclusao-conta-schema.integration.test.ts`

- [x] **Step 1: Pré-condição.** Rode `npm run db:status`. Se as migrations de `tipos_inscricao`, que estão modificadas e não commitadas, aparecerem como falhas ou com drift, **pare e fale com o Pedro**. Não tente consertá-las.

- [x] **Step 2: Escreva o teste de integração (que vai falhar).**

```ts
// src/modules/usuarios/__tests__/exclusao-conta-schema.integration.test.ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, criarUsuario, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;

function anonimizado(id: string) {
  return {
    status: 'EXCLUIDO' as const, excluidoEm: new Date(), cpf: null, telefone: null, senha: null,
    googleId: null, email: `conta-excluida-${id}@excluida.invalid`,
  };
}

suite.sequential('exclusão de conta: garantias do banco', () => {
  afterAll(limparFixtures);

  it('CHECK recusa EXCLUIDO sem anonimizar', async () => {
    const u = await criarUsuario('ATLETA');
    await expect(db.usuario.update({ where: { id: u.id }, data: { status: 'EXCLUIDO', excluidoEm: new Date() } }))
      .rejects.toThrow(/usuarios_exclusao_coerente_chk/);
  });

  it('CHECK recusa excluidoEm com status ATIVO e EXCLUIDO sem excluidoEm', async () => {
    const u = await criarUsuario('ATLETA');
    await expect(db.usuario.update({ where: { id: u.id }, data: { excluidoEm: new Date() } }))
      .rejects.toThrow(/usuarios_exclusao_coerente_chk/);
    await expect(db.usuario.update({ where: { id: u.id }, data: { ...anonimizado(u.id), excluidoEm: null } }))
      .rejects.toThrow(/usuarios_exclusao_coerente_chk/);
  });

  it('CHECK aceita a linha anonimizada', async () => {
    const u = await criarUsuario('ATLETA');
    const r = await db.usuario.update({ where: { id: u.id }, data: anonimizado(u.id), select: { status: true } });
    expect(r.status).toBe('EXCLUIDO');
  });

  it('o papel da aplicação não apaga contas_excluidas nem supressoes_email_marketing', async () => {
    const u = await criarUsuario('ATLETA');
    const conta = await db.contaExcluida.create({
      data: {
        usuarioId: u.id, nome: 'Teste', cpf: u.cpf, email: `x-${u.id}@example.test`, emailHash: `h-${u.id}`,
        tipoAnterior: 'ATLETA', excluidaEm: new Date(), retencaoAte: new Date(),
      },
    });
    const sup = await db.supressaoEmailMarketing.create({ data: { emailHash: `h-${u.id}`, origem: 'TESTE', contaExcluidaId: conta.id } });
    await expect(db.contaExcluida.delete({ where: { id: conta.id } })).rejects.toThrow(/permission denied/i);
    await expect(db.supressaoEmailMarketing.delete({ where: { id: sup.id } })).rejects.toThrow(/permission denied/i);
  });
});
```

- [x] **Step 3: Rode e veja falhar.** `INTEG src/modules/usuarios/__tests__/exclusao-conta-schema.integration.test.ts`. Esperado: o build do TypeScript ou o teste falha por `contaExcluida`/`EXCLUIDO` inexistentes.

- [x] **Step 4: Altere o `schema.prisma`** (sem tocar no restante do trabalho em andamento):
  - No `enum StatusUsuario`, acrescente `EXCLUIDO`.
  - No `enum WhatsappConsentimentoOrigem`, acrescente `EXCLUSAO_CONTA`.
  - No `enum EmailJobType`, acrescente `CONTA_EXCLUIDA`.
  - No `model Usuario`, junto de `ultimoAcesso`, acrescente:
    ```prisma
      excluidoEm                   DateTime?                @map("excluido_em")
      contaExcluida                ContaExcluida?
    ```
  - Acrescente ao final do arquivo:

```prisma
/// Cópia de resguardo da conta excluída pelo titular (Spec Exclusão de Conta, RN12). Sem DELETE para a aplicação.
model ContaExcluida {
  id                  String      @id @default(cuid())
  usuarioId           String      @unique @map("usuario_id")
  nome                String
  cpf                 String?
  email               String
  emailHash           String      @map("email_hash")
  tipoAnterior        TipoUsuario @map("tipo_anterior")
  excluidaEm          DateTime    @map("excluida_em")
  ipAddress           String?     @map("ip_address")
  userAgent           String?     @map("user_agent") @db.Text
  requestId           String?     @map("request_id")
  retencaoAte         DateTime    @map("retencao_ate")
  arquivosRemovidosEm DateTime?   @map("arquivos_removidos_em")
  arquivosUltimoErro  String?     @map("arquivos_ultimo_erro") @db.Text

  usuario    Usuario                   @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
  supressoes SupressaoEmailMarketing[]

  @@index([cpf])
  @@index([arquivosRemovidosEm])
  @@map("contas_excluidas")
}

/// Supressão de e-mail marketing por hash (Spec §11). Só sai por consentimento explícito novo (RN14).
model SupressaoEmailMarketing {
  id                 String    @id @default(cuid())
  emailHash          String    @unique @map("email_hash")
  origem             String
  contaExcluidaId    String?   @map("conta_excluida_id")
  liberadaEm         DateTime? @map("liberada_em")
  liberacaoEvidencia String?   @map("liberacao_evidencia")
  criadoEm           DateTime  @default(now()) @map("criado_em")
  atualizadoEm       DateTime  @updatedAt @map("atualizado_em")

  contaExcluida ContaExcluida? @relation(fields: [contaExcluidaId], references: [id], onDelete: SetNull)

  @@index([liberadaEm])
  @@map("supressoes_email_marketing")
}
```

- [x] **Step 5: Crie `20261219100000_exclusao_conta_enums/migration.sql`.**

```sql
-- Valores novos de enum ficam numa migration própria: o Postgres não deixa usá-los na mesma transação.
ALTER TYPE "StatusUsuario" ADD VALUE IF NOT EXISTS 'EXCLUIDO';
ALTER TYPE "WhatsappConsentimentoOrigem" ADD VALUE IF NOT EXISTS 'EXCLUSAO_CONTA';
ALTER TYPE "EmailJobType" ADD VALUE IF NOT EXISTS 'CONTA_EXCLUIDA';
```

- [x] **Step 6: Crie `20261219101000_exclusao_conta/migration.sql`.**

```sql
-- Exclusão de conta pelo titular (Spec Exclusão de Conta, §5).
ALTER TABLE "usuarios" ADD COLUMN "excluido_em" TIMESTAMP(3);

CREATE TABLE "contas_excluidas" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "email" TEXT NOT NULL,
    "email_hash" TEXT NOT NULL,
    "tipo_anterior" "TipoUsuario" NOT NULL,
    "excluida_em" TIMESTAMP(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "request_id" TEXT,
    "retencao_ate" TIMESTAMP(3) NOT NULL,
    "arquivos_removidos_em" TIMESTAMP(3),
    "arquivos_ultimo_erro" TEXT,
    CONSTRAINT "contas_excluidas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "contas_excluidas_usuario_id_key" ON "contas_excluidas"("usuario_id");
CREATE INDEX "contas_excluidas_cpf_idx" ON "contas_excluidas"("cpf");
CREATE INDEX "contas_excluidas_arquivos_removidos_em_idx" ON "contas_excluidas"("arquivos_removidos_em");
ALTER TABLE "contas_excluidas" ADD CONSTRAINT "contas_excluidas_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "supressoes_email_marketing" (
    "id" TEXT NOT NULL,
    "email_hash" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "conta_excluida_id" TEXT,
    "liberada_em" TIMESTAMP(3),
    "liberacao_evidencia" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "supressoes_email_marketing_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "supressoes_email_marketing_email_hash_key" ON "supressoes_email_marketing"("email_hash");
CREATE INDEX "supressoes_email_marketing_liberada_em_idx" ON "supressoes_email_marketing"("liberada_em");
ALTER TABLE "supressoes_email_marketing" ADD CONSTRAINT "supressoes_email_marketing_conta_excluida_id_fkey"
    FOREIGN KEY ("conta_excluida_id") REFERENCES "contas_excluidas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Invariante: EXCLUIDO <=> excluido_em preenchido, e conta EXCLUIDO sempre anonimizada (RN10).
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_exclusao_coerente_chk" CHECK (
  ("status" = 'EXCLUIDO') = ("excluido_em" IS NOT NULL)
  AND ("status" <> 'EXCLUIDO' OR (
    "cpf" IS NULL AND "telefone" IS NULL AND "senha" IS NULL AND "google_id" IS NULL
    AND "email" LIKE 'conta-excluida-%@excluida.invalid'))
);

-- Grants e RLS (padrão de 20261213100000_auditoria_vagas_kit). Tabelas de resguardo: sem DELETE (RN12).
-- O REVOKE é necessário porque os default privileges do dono dão DELETE a toda tabela nova.
GRANT SELECT, INSERT, UPDATE ON TABLE "contas_excluidas" TO contapassos_app;
GRANT SELECT, INSERT, UPDATE ON TABLE "supressoes_email_marketing" TO contapassos_app;
REVOKE DELETE ON TABLE "contas_excluidas" FROM contapassos_app;
REVOKE DELETE ON TABLE "supressoes_email_marketing" FROM contapassos_app;
ALTER TABLE "contas_excluidas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supressoes_email_marketing" ENABLE ROW LEVEL SECURITY;
CREATE POLICY contapassos_app_acesso ON "contas_excluidas" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
CREATE POLICY contapassos_app_acesso ON "supressoes_email_marketing" AS PERMISSIVE FOR ALL TO contapassos_app USING (true) WITH CHECK (true);
```

- [x] **Step 7: Ajuste o verificador (D2)** em `src/scripts/db/privilege-checks.ts`.
  - Exporte, perto de `RLS_POLICY_NAME`:
    ```ts
    /** Tabelas de resguardo legal: o papel da aplicação lê, insere e atualiza, mas não apaga (Spec Exclusão de Conta, RN12). */
    export const TABELAS_SEM_DELETE: ReadonlySet<string> = new Set(['contas_excluidas', 'supressoes_email_marketing']);
    ```
  - Em `checkTables`, troque a coluna `has_dml` por duas:
    ```sql
    (has_table_privilege(${RUNTIME_GROUP}, c.oid, 'SELECT')
      AND has_table_privilege(${RUNTIME_GROUP}, c.oid, 'INSERT')
      AND has_table_privilege(${RUNTIME_GROUP}, c.oid, 'UPDATE')) AS has_siu,
    has_table_privilege(${RUNTIME_GROUP}, c.oid, 'DELETE') AS has_delete
    ```
  - Ajuste o tipo da linha para `{ relname: string; rls: boolean; has_policy: boolean; has_siu: boolean; has_delete: boolean }`.
  - Troque o `if (!row.has_dml) ...` por:
    ```ts
    const semDelete = TABELAS_SEM_DELETE.has(row.relname);
    if (!row.has_siu || (!semDelete && !row.has_delete)) detail.push(`${row.relname}: ${RUNTIME_GROUP} sem SELECT/INSERT/UPDATE/DELETE`);
    if (semDelete && row.has_delete) detail.push(`${row.relname}: ${RUNTIME_GROUP} com DELETE em tabela de resguardo`);
    ```

- [x] **Step 8: Gere, valide e aplique (somente local).**
  - `npx prisma validate`. Esperado: "The schema ... is valid".
  - `npx prisma generate`. Esperado: "Generated Prisma Client".
  - `npm run db:deploy`. Esperado: as duas migrations aplicadas e nenhuma pendente.
  - `npm run db:verify-privileges -- --expect=schema`. Esperado: sem falhas em `tabelas`.
  - `npm run test:docker:migrate`.

- [x] **Step 9: Rode e veja passar.** `INTEG src/modules/usuarios/__tests__/exclusao-conta-schema.integration.test.ts`. Esperado: 4 testes passando.

- [x] **Step 10: `npx tsc --noEmit`.** O enum novo `EXCLUIDO` pode quebrar `switch` exaustivos ou `Record<StatusUsuario, ...>`. Corrija só esses pontos, sem mudar comportamento. Para quem está EXCLUIDO, mapeie para o mesmo tratamento de INATIVO.

- [x] **Step 11: Verificar diff.** `git diff -- prisma/schema.prisma src/scripts/db/privilege-checks.ts` e `git status --short prisma/migrations src/modules/usuarios/__tests__`. Confirme que nada do trabalho de `tipos_inscricao` foi alterado.

### Task 2: Utilitário do sentinela

**Files:**
- Create: `BackEnd/src/utils/conta-excluida.ts`
- Test: `BackEnd/src/utils/__tests__/conta-excluida.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { describe, expect, it } from 'vitest';
import { ehEmailDeContaExcluida, emailSentinelaContaExcluida } from '../conta-excluida.js';

describe('e-mail sentinela de conta excluída', () => {
  it('gera o formato da RN10', () => {
    expect(emailSentinelaContaExcluida('abc123')).toBe('conta-excluida-abc123@excluida.invalid');
  });
  it('reconhece o sentinela com caixa e espaços', () => {
    expect(ehEmailDeContaExcluida(' Conta-Excluida-abc@EXCLUIDA.invalid ')).toBe(true);
  });
  it('não reconhece e-mail comum nem vazio', () => {
    expect(ehEmailDeContaExcluida('ana@example.com')).toBe(false);
    expect(ehEmailDeContaExcluida('conta-excluida-x@example.com')).toBe(false);
    expect(ehEmailDeContaExcluida(null)).toBe(false);
    expect(ehEmailDeContaExcluida('')).toBe(false);
  });
});
```

- [x] **Step 2:** `npx vitest run src/utils/__tests__/conta-excluida.test.ts`. Esperado: FAIL, porque o módulo não existe.
- [x] **Step 3: Implemente.**

```ts
// src/utils/conta-excluida.ts
/** Domínio reservado (.invalid nunca entrega). Spec Exclusão de Conta, RN10 e RN17. */
export const DOMINIO_SENTINELA_CONTA_EXCLUIDA = 'excluida.invalid';
const PREFIXO = 'conta-excluida-';

export function emailSentinelaContaExcluida(usuarioId: string): string {
  return `${PREFIXO}${usuarioId}@${DOMINIO_SENTINELA_CONTA_EXCLUIDA}`;
}

export function ehEmailDeContaExcluida(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  return e.startsWith(PREFIXO) && e.endsWith(`@${DOMINIO_SENTINELA_CONTA_EXCLUIDA}`);
}
```

- [x] **Step 4:** Rode de novo. Esperado: 3 testes passando.
- [x] **Step 5: Verificar diff.** `git status --short src/utils`.

---

## Etapa 2: Blocos reutilizáveis

### Task 3: Serviço de supressão de marketing (contrato §11)

**Files:**
- Create: `BackEnd/src/services/supressao-marketing.service.ts`
- Test: `BackEnd/src/services/__tests__/supressao-marketing.service.test.ts` (unit)
- Test: `BackEnd/src/services/__tests__/supressao-marketing.integration.test.ts`

- [x] **Step 1: Teste unit (que vai falhar).**

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { emailHashMarketing, estaSuprimido } from '../supressao-marketing.service.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('supressão de marketing: hash', () => {
  it('normaliza com trim e minúsculas antes do sha256', () => {
    expect(emailHashMarketing('  Ana.Silva@Example.COM ')).toBe(sha('ana.silva@example.com'));
  });
  it('estaSuprimido consulta o conjunto pelo hash normalizado', () => {
    const hashes = new Set([sha('ana@example.com')]);
    expect(estaSuprimido(hashes, 'ANA@example.com')).toBe(true);
    expect(estaSuprimido(hashes, 'bia@example.com')).toBe(false);
  });
});
```

- [x] **Step 2: Teste de integração (que vai falhar).**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import type { Prisma } from '@prisma/client';
import { db, criarUsuario, limparFixtures } from '../../modules/pedidos/__tests__/pedido-acesso.fixtures.js';
import {
  carregarHashesSuprimidos, emailHashMarketing, liberarSupressaoEmailMarketing, suprimirEmailsMarketing,
} from '../supressao-marketing.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const tx = db as unknown as Prisma.TransactionClient;

async function contaExcluidaDeTeste(): Promise<string> {
  const u = await criarUsuario('ATLETA');
  const c = await db.contaExcluida.create({ data: {
    usuarioId: u.id, nome: 'T', cpf: null, email: `t-${u.id}@example.test`, emailHash: `t-${u.id}`,
    tipoAnterior: 'ATLETA', excluidaEm: new Date(), retencaoAte: new Date(),
  } });
  return c.id;
}

suite.sequential('supressão de marketing no banco', () => {
  afterAll(limparFixtures);
  const run = Date.now();
  const a = `Sup-A-${run}@Example.test`;
  const b = `sup-b-${run}@example.test`;

  it('o hash em TS é igual ao da expressão SQL documentada para os scripts', async () => {
    const [{ h }] = await db.$queryRaw<{ h: string }[]>`
      SELECT encode(sha256(convert_to(lower(btrim(${' ' + a + ' '})), 'UTF8')), 'hex') AS h`;
    expect(h).toBe(emailHashMarketing(a));
  });

  it('suprime sem duplicar, ignora vazios e é idempotente', async () => {
    const conta = await contaExcluidaDeTeste();
    expect(await suprimirEmailsMarketing(tx, [a, a.toLowerCase(), b, null, '  '], conta)).toBe(2);
    expect(await suprimirEmailsMarketing(tx, [a, b], conta)).toBe(2);
    const hashes = await carregarHashesSuprimidos(tx);
    expect(hashes.has(emailHashMarketing(a))).toBe(true);
    expect(hashes.has(emailHashMarketing(b))).toBe(true);
  });

  it('liberar tira da supressão só uma vez, e suprimir de novo volta a valer', async () => {
    const conta = await contaExcluidaDeTeste();
    expect(await liberarSupressaoEmailMarketing(tx, a, 'teste:consentimento')).toBe(true);
    expect(await liberarSupressaoEmailMarketing(tx, a, 'teste:consentimento')).toBe(false);
    expect((await carregarHashesSuprimidos(tx)).has(emailHashMarketing(a))).toBe(false);
    await suprimirEmailsMarketing(tx, [a], conta);
    const linha = await db.supressaoEmailMarketing.findUnique({ where: { emailHash: emailHashMarketing(a) } });
    expect(linha).toMatchObject({ liberadaEm: null, liberacaoEvidencia: null, contaExcluidaId: conta });
    expect((await carregarHashesSuprimidos(tx)).has(emailHashMarketing(a))).toBe(true);
  });
});
```

- [x] **Step 3: Rode e veja falhar.**
  - `npx vitest run src/services/__tests__/supressao-marketing.service.test.ts`
  - `INTEG src/services/__tests__/supressao-marketing.integration.test.ts`

  Esperado: FAIL, porque o módulo não existe.

- [x] **Step 4: Implemente.**

```ts
// src/services/supressao-marketing.service.ts
import type { Prisma } from '@prisma/client';
import { hashToken } from '../utils/crypto.js';
import { normalizeEmail } from '../utils/email.js';

/**
 * Spec Exclusão de Conta §11: único lugar da regra de supressão de e-mail marketing.
 * Os scripts de `.email-campaigns` usam o equivalente SQL:
 *   encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex')
 */
export const ORIGEM_SUPRESSAO_EXCLUSAO_CONTA = 'EXCLUSAO_CONTA';

type Db = Pick<Prisma.TransactionClient, 'supressaoEmailMarketing'>;

export function emailHashMarketing(email: string): string {
  return hashToken(normalizeEmail(email));
}

/** Hashes com supressão vigente (`liberadaEm IS NULL`). */
export async function carregarHashesSuprimidos(db: Db): Promise<Set<string>> {
  const linhas = await db.supressaoEmailMarketing.findMany({ where: { liberadaEm: null }, select: { emailHash: true } });
  return new Set(linhas.map((l) => l.emailHash));
}

export function estaSuprimido(hashes: ReadonlySet<string>, email: string): boolean {
  return hashes.has(emailHashMarketing(email));
}

/** Upsert por hash. Uma supressão liberada antes volta a valer (RN13). Devolve quantos hashes distintos. */
export async function suprimirEmailsMarketing(
  tx: Db,
  emails: ReadonlyArray<string | null | undefined>,
  contaExcluidaId: string,
): Promise<number> {
  const hashes = [...new Set(emails.filter((e): e is string => !!e && e.trim() !== '').map(emailHashMarketing))];
  for (const emailHash of hashes) {
    await tx.supressaoEmailMarketing.upsert({
      where: { emailHash },
      create: { emailHash, origem: ORIGEM_SUPRESSAO_EXCLUSAO_CONTA, contaExcluidaId },
      update: { origem: ORIGEM_SUPRESSAO_EXCLUSAO_CONTA, contaExcluidaId, liberadaEm: null, liberacaoEvidencia: null },
    });
  }
  return hashes.length;
}

/** Só para consentimento explícito novo (RN14). `evidencia` identifica o ato, por exemplo `cadastro:<usuarioId>`. */
export async function liberarSupressaoEmailMarketing(tx: Db, email: string, evidencia: string): Promise<boolean> {
  const r = await tx.supressaoEmailMarketing.updateMany({
    where: { emailHash: emailHashMarketing(email), liberadaEm: null },
    data: { liberadaEm: new Date(), liberacaoEvidencia: evidencia },
  });
  return r.count === 1;
}
```

- [x] **Step 5: Rode os dois testes e veja passar.** Esperado: 2 testes unit e 3 de integração passando.
- [x] **Step 6: Verificar diff.** `git status --short src/services`.

> Armadilha: `normalizeEmail` usa `String.trim()`, que remove mais tipos de espaço do que o `btrim` do SQL. Para e-mails reais a diferença não aparece. O teste do Step 2 prova a equivalência com espaços comuns.

### Task 4: Revogação de WhatsApp dentro de uma transação externa

**Files:**
- Modify: `BackEnd/src/modules/whatsapp/whatsapp-consent.service.ts`
- Test: `BackEnd/src/modules/whatsapp/__tests__/whatsapp-consent-revogacao.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import type { Prisma } from '@prisma/client';
import { db } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { revogarConsentimentosWhatsapp, revogarConsentimentosWhatsappComCliente } from '../whatsapp-consent.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const telefones: string[] = [];
let seq = 0;
function telefoneUnico(): string {
  const t = `5561${String(Date.now() + seq++).slice(-9)}`;
  telefones.push(t);
  return t;
}
async function consentir(telefone: string, categoria: 'MARKETING' | 'ATUALIZACAO_EVENTO') {
  return db.whatsappConsentimento.create({ data: {
    telefone, categoria, origem: 'PERFIL', termosVersao: 'teste', evidenciaRef: 'teste', concedidoEm: new Date(),
  } });
}

suite.sequential('revogação de WhatsApp com cliente transacional', () => {
  afterAll(async () => {
    await db.whatsappConsentimentoEvento.deleteMany({ where: { consentimento: { telefone: { in: telefones } } } });
    await db.whatsappConsentimento.deleteMany({ where: { telefone: { in: telefones } } });
  });

  it('participa do rollback da transação externa', async () => {
    const telefone = telefoneUnico();
    await consentir(telefone, 'MARKETING');
    await expect(db.$transaction(async (tx) => {
      await revogarConsentimentosWhatsappComCliente(tx as unknown as Prisma.TransactionClient,
        { telefone, origem: 'EXCLUSAO_CONTA', evidenciaRef: 'conta-excluida:teste' });
      throw new Error('ROLLBACK');
    })).rejects.toThrow('ROLLBACK');
    const c = await db.whatsappConsentimento.findFirst({ where: { telefone } });
    expect(c?.status).toBe('ATIVO');
    expect(await db.whatsappConsentimentoEvento.count({ where: { consentimentoId: c!.id } })).toBe(0);
  });

  it('revoga todas as categorias ativas do telefone e registra o evento com a origem', async () => {
    const telefone = telefoneUnico();
    await consentir(telefone, 'MARKETING');
    await consentir(telefone, 'ATUALIZACAO_EVENTO');
    const n = await db.$transaction((tx) => revogarConsentimentosWhatsappComCliente(tx as unknown as Prisma.TransactionClient,
      { telefone, origem: 'EXCLUSAO_CONTA', evidenciaRef: 'conta-excluida:teste' }));
    expect(n).toBe(2);
    const linhas = await db.whatsappConsentimento.findMany({ where: { telefone }, include: { eventos: true } });
    expect(linhas.every((l) => l.status === 'REVOGADO' && l.revogadoEm)).toBe(true);
    expect(linhas.flatMap((l) => l.eventos).map((e) => [e.acao, e.origem])).toEqual([
      ['REVOKED', 'EXCLUSAO_CONTA'], ['REVOKED', 'EXCLUSAO_CONTA'],
    ]);
  });

  it('a função antiga continua funcionando', async () => {
    const telefone = telefoneUnico();
    await consentir(telefone, 'MARKETING');
    expect(await revogarConsentimentosWhatsapp({ telefone, origem: 'PERFIL', evidenciaRef: 'teste' })).toBe(1);
  });
});
```

- [x] **Step 2:** `INTEG src/modules/whatsapp/__tests__/whatsapp-consent-revogacao.integration.test.ts`. Esperado: FAIL, porque `revogarConsentimentosWhatsappComCliente` não existe.

- [x] **Step 3: Implemente.** No lugar de `revogarConsentimentosWhatsapp`, ponha o código abaixo. Acrescente `import type { Prisma } from '@prisma/client';` se o arquivo ainda não importar `Prisma`.

```ts
export type RevogacaoWhatsappInput = {
  telefone: string;
  categoria?: WhatsappCategoriaMensagem | null;
  origem: WhatsappConsentimentoOrigem;
  evidenciaRef: string;
  atorId?: string | null;
  ocorridoEm?: Date;
};

/** Mesma regra de revogação, dentro de uma transação do chamador (exclusão de conta, RN13). */
export async function revogarConsentimentosWhatsappComCliente(
  client: Prisma.TransactionClient,
  input: RevogacaoWhatsappInput,
): Promise<number> {
  const ocorridoEm = input.ocorridoEm ?? new Date();
  const consentimentos = await client.whatsappConsentimento.findMany({
    where: { telefone: input.telefone, status: 'ATIVO', ...(input.categoria ? { categoria: input.categoria } : {}) },
  });
  if (consentimentos.length === 0) return 0;
  await client.whatsappConsentimento.updateMany({
    where: { id: { in: consentimentos.map((item) => item.id) }, status: 'ATIVO' },
    data: { status: 'REVOGADO', revogadoEm: ocorridoEm },
  });
  for (const consentimento of consentimentos) {
    await client.whatsappConsentimentoEvento.createMany({
      data: [{
        consentimentoId: consentimento.id,
        acao: 'REVOKED',
        origem: input.origem,
        termosVersao: consentimento.termosVersao,
        evidenciaRef: input.evidenciaRef,
        evidenceHash: evidenceHash({
          telefone: input.telefone,
          categoria: consentimento.categoria,
          scopeKey: consentimento.scopeKey,
          acao: 'REVOKED',
          evidenciaRef: input.evidenciaRef,
        }),
        atorId: input.atorId ?? null,
        ocorridoEm,
      }],
      skipDuplicates: true,
    });
  }
  return consentimentos.length;
}

export async function revogarConsentimentosWhatsapp(input: RevogacaoWhatsappInput): Promise<number> {
  return prisma.$transaction((tx) => revogarConsentimentosWhatsappComCliente(tx as unknown as Prisma.TransactionClient, input));
}
```

  A única mudança de comportamento do caminho antigo é que o `findMany` passa para dentro da transação. Isso é mais seguro, e o resultado é o mesmo.

- [x] **Step 4: Rode e veja passar.**
  - `INTEG src/modules/whatsapp/__tests__/whatsapp-consent-revogacao.integration.test.ts`. Esperado: 3 testes passando.
  - `npx vitest run src/modules/whatsapp`. Esperado: a suíte unit existente passando.
- [x] **Step 5: Verificar diff.** `git diff -- src/modules/whatsapp/whatsapp-consent.service.ts`.

### Task 5: Reivindicação, cláusula RN15(b) e anexação RN15(a)

**Files:**
- Modify: `BackEnd/src/services/participante-conta.service.ts`
- Test: `BackEnd/src/services/__tests__/participante-conta-exclusao.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import type { Prisma } from '@prisma/client';
import {
  db, criarEvento, criarInscricao, criarUsuario, limparFixtures,
} from '../../modules/pedidos/__tests__/pedido-acesso.fixtures.js';
import { cpfValido } from '../../modules/tipos-inscricao/__tests__/vinculo.fixtures.js';
import { anexarInscricoesSemDonoAContaExcluida, reivindicarInscricoesDoUsuario } from '../participante-conta.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;

async function contaVerificada(cpf: string, email: string) {
  const u = await criarUsuario('ATLETA');
  await db.usuario.update({ where: { id: u.id }, data: { cpf, email, emailVerificado: true } });
  return u.id;
}

/** Simula uma conta já excluída: linha anonimizada + ContaExcluida com o CPF. */
async function contaJaExcluida(cpf: string, excluidaEm: Date) {
  const u = await criarUsuario('ATLETA');
  await db.usuario.update({ where: { id: u.id }, data: {
    status: 'EXCLUIDO', excluidoEm: excluidaEm, cpf: null, telefone: null, senha: null, googleId: null,
    email: `conta-excluida-${u.id}@excluida.invalid`,
  } });
  await db.contaExcluida.create({ data: {
    usuarioId: u.id, nome: 'T', cpf, email: `old-${u.id}@example.test`, emailHash: `h-${u.id}`,
    tipoAnterior: 'ATLETA', excluidaEm, retencaoAte: excluidaEm,
  } });
  return u.id;
}

suite.sequential('participante-conta: exclusão de conta (RN15)', () => {
  afterAll(limparFixtures);

  it('(a) anexa à conta a inscrição confirmada sem dono com mesmo CPF e e-mail, dentro da transação', async () => {
    const cpf = cpfValido();
    const email = `anexa-${Date.now()}@example.test`;
    const u = await contaVerificada(cpf, email);
    const evento = await criarEvento(u);
    const outroEvento = await criarEvento(u);
    const alvo = await criarInscricao({ pedidoId: null, evento, usuarioId: null, cpf, email: ` ${email.toUpperCase()} `,
      status: 'CONFIRMADA', usuarioPreVinculadoId: u });
    const outroEmail = await criarInscricao({ pedidoId: null, evento: outroEvento, usuarioId: null, cpf,
      email: `outro-${Date.now()}@example.test`, status: 'CONFIRMADA' });

    const ids = await db.$transaction((tx) =>
      anexarInscricoesSemDonoAContaExcluida(tx as unknown as Prisma.TransactionClient, { id: u, cpf, email }));

    expect(ids).toEqual([alvo]);
    expect(await db.inscricao.findUnique({ where: { id: alvo }, select: { usuarioId: true, usuarioPreVinculadoId: true } }))
      .toEqual({ usuarioId: u, usuarioPreVinculadoId: null });
    expect((await db.inscricao.findUnique({ where: { id: outroEmail } }))?.usuarioId).toBeNull();
  });

  it('(a) sem CPF não anexa nada', async () => {
    const u = await criarUsuario('ATLETA');
    const ids = await db.$transaction((tx) => anexarInscricoesSemDonoAContaExcluida(
      tx as unknown as Prisma.TransactionClient, { id: u.id, cpf: null, email: 'x@example.test' }));
    expect(ids).toEqual([]);
  });

  it('(b, c) a conta nova com o CPF não reivindica inscrição criada antes da exclusão; (d) a criada depois vincula', async () => {
    const cpf = cpfValido();
    const excluidaEm = new Date(Date.now() - 60_000);
    await contaJaExcluida(cpf, excluidaEm);
    const emailNovo = `volta-${Date.now()}@example.test`;
    const nova = await contaVerificada(cpf, emailNovo);
    const e1 = await criarEvento(nova);
    const e2 = await criarEvento(nova);
    const antes = await criarInscricao({ pedidoId: null, evento: e1, usuarioId: null, cpf, email: emailNovo, status: 'CONFIRMADA' });
    await db.inscricao.update({ where: { id: antes }, data: { criadoEm: new Date(excluidaEm.getTime() - 3_600_000) } });
    const depois = await criarInscricao({ pedidoId: null, evento: e2, usuarioId: null, cpf, email: emailNovo, status: 'CONFIRMADA' });

    const vinculadas = await reivindicarInscricoesDoUsuario(nova, 'CADASTRO');

    expect(vinculadas).toEqual([depois]);
    expect((await db.inscricao.findUnique({ where: { id: antes } }))?.usuarioId).toBeNull();
  });
});
```

- [x] **Step 2:** `INTEG src/services/__tests__/participante-conta-exclusao.integration.test.ts`. Esperado: FAIL, porque o export não existe. Depois de criar o export, o terceiro teste falha até a cláusula (b) existir.

- [x] **Step 3: Implemente** em `participante-conta.service.ts`.
  - Substitua `regra()` por:

```ts
/**
 * Spec D2: único lugar da regra inscrição→conta. A busca e o UPDATE usam o mesmo fragmento.
 * Exclusão de Conta RN15(b): inscrição com o CPF de uma conta excluída, criada antes da exclusão, não é reivindicada.
 */
function regra(conta: ContaElegivel): Prisma.Sql {
  return Prisma.sql`i."usuario_id" IS NULL AND i."status" = 'CONFIRMADA'
    AND i."cpf" = ${conta.cpf} AND lower(btrim(i."email")) = lower(btrim(${conta.email}))
    AND NOT EXISTS (SELECT 1 FROM "contas_excluidas" ce WHERE ce."cpf" = i."cpf" AND ce."excluida_em" > i."criado_em")`;
}
```

  - Acrescente ao final do arquivo:

```ts
/**
 * Exclusão de Conta RN15(a): dentro da transação de exclusão, as inscrições confirmadas sem dono que esta conta
 * reivindicaria passam a ser dela. Usa a mesma `regra()`. Sem efeitos fora do banco: o cache é limpo pelo chamador.
 */
export async function anexarInscricoesSemDonoAContaExcluida(
  tx: Prisma.TransactionClient,
  conta: { id: string; cpf: string | null; email: string },
): Promise<string[]> {
  if (!conta.cpf) return [];
  const elegivel: ContaElegivel = { id: conta.id, cpf: conta.cpf, email: conta.email };
  const linhas = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    UPDATE "inscricoes" AS i SET "usuario_id" = ${conta.id}, "usuario_pre_vinculado_id" = NULL, "atualizado_em" = now()
    WHERE ${regra(elegivel)} AND ${semOutraAtivaDaConta(elegivel)}
    RETURNING i."id"`);
  return linhas.map((l) => l.id);
}
```

  O `semOutraAtivaDaConta` evita o 23505 do índice (evento, usuário) quando há dado legado com outra inscrição ativa da conta no mesmo evento. A Spec afirma que o conflito é impossível pelo índice de CPF, mas essa garantia não cobre o índice de usuário.

- [x] **Step 4: Rode e veja passar.**
  - `INTEG src/services/__tests__/participante-conta-exclusao.integration.test.ts`. Esperado: 3 testes passando.
  - Regressão: `INTEG src/services/__tests__/participante-conta.integration.test.ts` e `npx vitest run src/services/__tests__/participante-conta.service.test.ts`. Esperado: tudo passando.
- [x] **Step 5: Verificar diff.** `git diff -- src/services/participante-conta.service.ts`.

> Armadilha: a cláusula usa o índice `contas_excluidas_cpf_idx` e só é avaliada para candidatas que já casam CPF e e-mail, então o custo é desprezível. O cast `tx as unknown as Prisma.TransactionClient` nos testes segue o padrão de `identityTransaction` para o client estendido. Se o tipo do `db.$transaction` já servir, o cast pode sair.

---

## Etapa 3: Serviço de exclusão (alto risco, `effort: high`)

### Task 6: Frase, bloqueios (RN5, RN6), inscrições futuras e consulta

**Files:**
- Create: `BackEnd/src/modules/usuarios/conta-exclusao.service.ts`
- Create: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao.fixtures.ts`
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao.service.test.ts` (unit)
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao-bloqueios.integration.test.ts`

- [x] **Step 1: Fixtures compartilhadas pelas Tasks 6 a 8 e 14.**

```ts
// src/modules/usuarios/__tests__/conta-exclusao.fixtures.ts
import type { TipoUsuario } from '@prisma/client';
import { db, criarEvento, criarInscricao, criarPedido, criarUsuario } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { cpfValido } from '../../tipos-inscricao/__tests__/vinculo.fixtures.js';

let seq = 0;
/** Telefone de perfil único (11 dígitos), para não colidir com o fixo de `criarAtleta`. */
export function telefoneUnico(): string {
  return `619${String(Date.now() + seq++).slice(-8)}`;
}

export type ContaTeste = { id: string; tipo: TipoUsuario; cpf: string; email: string; telefone: string };

/** Conta ATIVA com todos os campos que a RN10 apaga preenchidos. */
export async function criarConta(tipo: 'ATLETA' | 'ADMIN' = 'ATLETA'): Promise<ContaTeste> {
  const u = await criarUsuario(tipo);
  const cpf = cpfValido();
  const telefone = telefoneUnico();
  const r = await db.usuario.update({
    where: { id: u.id },
    data: {
      cpf, telefone, senha: 'hash-teste', emailVerificado: true, emailVerificadoEm: new Date(), emailVerificacaoOrigem: 'TESTE',
      dataNascimento: new Date('1990-01-01'), sexo: 'F', cep: '70000000', logradouro: 'Rua Teste', numero: '1',
      complemento: 'Apto 1', bairro: 'Centro', cidade: 'Brasília', estado: 'DF', equipe: 'Equipe', pcd: true, tipoPcd: 'FISICA',
      avatar: 'https://cdn.example.test/avatar.png', googleId: `g-${u.id}`, googleEmail: `g-${u.id}@example.test`,
      googleHd: 'example.test', googleObservadoEm: new Date(), googleVinculadoEm: new Date(), newsletter: true, ultimoAcesso: new Date(),
    },
    select: { email: true },
  });
  return { id: u.id, tipo: u.tipo, cpf, email: r.email, telefone };
}

/** Conta com um pedido CONFIRMADO e uma inscrição CONFIRMADA num evento futuro (2027-06-01), com e-mail próprio. */
export async function contaComHistorico(tipo: 'ATLETA' | 'ADMIN' = 'ATLETA') {
  const conta = await criarConta(tipo);
  const evento = await criarEvento(conta.id);
  const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: conta.id });
  await db.pedido.update({ where: { id: pedidoId }, data: { status: 'CONFIRMADO' } });
  const inscricaoEmail = `insc-${conta.id}@example.test`;
  const inscricaoId = await criarInscricao({
    pedidoId, evento, usuarioId: conta.id, cpf: conta.cpf, email: inscricaoEmail, status: 'CONFIRMADA',
  });
  return { conta, evento, pedidoId, inscricaoId, inscricaoEmail };
}

/**
 * O banco de teste é compartilhado: rebaixa os outros ADMIN ATIVO para INATIVO durante `fn` e restaura no finally.
 * Seguro porque a integração roda com `fileParallelism: false`.
 */
export async function comSomenteEstesAdmins<T>(ids: string[], fn: () => Promise<T>): Promise<T> {
  const outros = await db.usuario.findMany({ where: { tipo: 'ADMIN', status: 'ATIVO', id: { notIn: ids } }, select: { id: true } });
  await db.usuario.updateMany({ where: { id: { in: outros.map((o) => o.id) } }, data: { status: 'INATIVO' } });
  try {
    return await fn();
  } finally {
    await db.usuario.updateMany({ where: { id: { in: outros.map((o) => o.id) } }, data: { status: 'ATIVO' } });
  }
}
```

- [x] **Step 2: Teste unit (que vai falhar).**

```ts
// src/modules/usuarios/__tests__/conta-exclusao.service.test.ts
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../config/database.js', () => ({ dbPrimary: () => ({}), prisma: {} }));

const { confirmacaoExclusaoValida, inicioDoDiaEmSaoPaulo, FRASE_CONFIRMACAO_EXCLUSAO } = await import('../conta-exclusao.service.js');

describe('confirmação da exclusão (RN2)', () => {
  it('aceita a frase exata, com espaços só nas pontas', () => {
    expect(FRASE_CONFIRMACAO_EXCLUSAO).toBe('EXCLUIR MINHA CONTA');
    expect(confirmacaoExclusaoValida('EXCLUIR MINHA CONTA')).toBe(true);
    expect(confirmacaoExclusaoValida('  EXCLUIR MINHA CONTA ')).toBe(true);
  });
  it.each(['excluir minha conta', '', 'EXCLUIR  MINHA CONTA', 'EXCLUIR MINHA CONTA agora', null, 42])(
    'recusa %j', (valor) => expect(confirmacaoExclusaoValida(valor)).toBe(false));
});

describe('início do dia em São Paulo', () => {
  it('usa a data civil de São Paulo, não a UTC', () => {
    expect(inicioDoDiaEmSaoPaulo(new Date('2026-12-10T02:00:00Z')).toISOString()).toBe('2026-12-09T03:00:00.000Z');
    expect(inicioDoDiaEmSaoPaulo(new Date('2026-12-10T15:00:00Z')).toISOString()).toBe('2026-12-10T03:00:00.000Z');
  });
});
```

- [x] **Step 3: Teste de integração (que vai falhar).**

```ts
// src/modules/usuarios/__tests__/conta-exclusao-bloqueios.integration.test.ts
import { afterAll, describe, expect, it } from 'vitest';
import type { Prisma } from '@prisma/client';
import {
  db, criarEvento, criarInscricao, criarPagamentoDoPedido, criarPedido, limparFixtures,
} from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { comSomenteEstesAdmins, contaComHistorico, criarConta } from './conta-exclusao.fixtures.js';
import { contarInscricoesFuturas, listarBloqueiosExclusao } from '../conta-exclusao.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const tx = db as unknown as Prisma.TransactionClient;
const codigos = async (u: { id: string; tipo: 'ATLETA' | 'ADMIN' | 'DEV' }) =>
  (await listarBloqueiosExclusao(tx, u)).map((b) => b.codigo);

suite.sequential('bloqueios da exclusão (RN5, RN6)', () => {
  afterAll(limparFixtures);

  it('conta com histórico confirmado e pedido RASCUNHO não tem bloqueio', async () => {
    const { conta, evento } = await contaComHistorico();
    await criarPedido({ eventoId: evento.id, compradorId: conta.id }); // RASCUNHO
    expect(await codigos(conta)).toEqual([]);
  });

  it('PAGAMENTO_EM_ANDAMENTO: inscrição pendente pré-vinculada, pedido aguardando e inscrição de terceiro no pedido dela', async () => {
    const a = await criarConta();
    const ev = await criarEvento(a.id);
    await criarInscricao({ pedidoId: null, evento: ev, usuarioId: null, usuarioPreVinculadoId: a.id, status: 'RESERVADA',
      reservaExpiraEm: new Date(Date.now() + 600_000) });
    const bloqueios = await listarBloqueiosExclusao(tx, a);
    expect(bloqueios).toEqual([{ codigo: 'PAGAMENTO_EM_ANDAMENTO',
      mensagem: 'Aguarde concluir o pagamento em andamento antes de excluir a conta.' }]);

    const b = await criarConta();
    const pedido = await criarPedido({ eventoId: ev.id, compradorId: b.id });
    await db.pedido.update({ where: { id: pedido }, data: { status: 'AGUARDANDO_PAGAMENTO' } });
    expect(await codigos(b)).toEqual(['PAGAMENTO_EM_ANDAMENTO']);

    const c = await criarConta();
    const pedidoC = await criarPedido({ eventoId: ev.id, compradorId: c.id });
    await criarInscricao({ pedidoId: pedidoC, evento: ev, usuarioId: null, status: 'PENDENTE_PAGAMENTO' });
    expect(await codigos(c)).toEqual(['PAGAMENTO_EM_ANDAMENTO']);
  });

  it('REEMBOLSO_EM_ANDAMENTO só com operação REFUND/CANCEL aberta', async () => {
    const { conta, pedidoId } = await contaComHistorico();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'APROVADO');
    const op = await db.paymentOperation.create({ data: {
      pagamentoId, type: 'REFUND', status: 'PREPARED', gatewayApiVersion: 'PAYMENTS_API',
      idempotencyKey: `refund-${pagamentoId}`, amountCentavos: 10000,
    } });
    expect(await codigos(conta)).toEqual(['REEMBOLSO_EM_ANDAMENTO']);
    await db.paymentOperation.update({ where: { id: op.id }, data: { status: 'SETTLED' } });
    expect(await codigos(conta)).toEqual([]);
  });

  it('TROCA_KIT_AGUARDANDO_PAGAMENTO', async () => {
    const { conta, evento, inscricaoId } = await contaComHistorico();
    const kit = await db.kit.create({ data: { eventoId: evento.id, nome: 'Kit troca' } });
    await db.inscricaoTrocaKit.create({ data: {
      inscricaoId, usuarioId: conta.id, eventoId: evento.id, kitId: kit.id, idempotencyKey: `troca-${inscricaoId}`,
      precoInteiraAtual: 10000, creditoMeia: 5000, valorComplemento: 5000, expiraEm: new Date(Date.now() + 600_000),
    } });
    expect(await codigos(conta)).toEqual(['TROCA_KIT_AGUARDANDO_PAGAMENTO']);
  });

  it('COMPROVANTE_MEIA_EM_ANALISE: da inscrição dela ou enviado por ela; decidido não bloqueia', async () => {
    const { conta, inscricaoId } = await contaComHistorico();
    const comp = await db.comprovacaoMeia.create({ data: { inscricaoId, enviadoPorId: conta.id, categoria: 'PCD' } });
    expect(await codigos(conta)).toEqual(['COMPROVANTE_MEIA_EM_ANALISE']);
    await db.comprovacaoMeia.update({ where: { id: comp.id }, data: { decisao: 'APROVADA' } });
    expect(await codigos(conta)).toEqual([]);

    const outro = await contaComHistorico();
    await db.comprovacaoMeia.create({ data: { inscricaoId: outro.inscricaoId, enviadoPorId: conta.id, categoria: 'PCD' } });
    expect(await codigos(conta)).toEqual(['COMPROVANTE_MEIA_EM_ANALISE']);
  });

  it('ULTIMO_ADMIN só para ADMIN sem outro ADMIN ATIVO (C1); DEV não conta', async () => {
    const admin = await criarConta('ADMIN');
    await comSomenteEstesAdmins([admin.id], async () => {
      expect(await codigos(admin)).toEqual(['ULTIMO_ADMIN']);
      const outro = await criarConta('ADMIN');
      expect(await codigos(admin)).toEqual([]);
      await db.usuario.update({ where: { id: outro.id }, data: { tipo: 'DEV' } });
      expect(await codigos(admin)).toEqual(['ULTIMO_ADMIN']);
    });
  });

  it('inscrições futuras: CONFIRMADA dela com evento a partir de hoje (São Paulo)', async () => {
    const { conta, evento } = await contaComHistorico();
    expect(await contarInscricoesFuturas(tx, conta.id)).toBe(1);
    await db.evento.update({ where: { id: evento.id }, data: { dataEvento: new Date('2025-01-01T10:00:00Z') } });
    expect(await contarInscricoesFuturas(tx, conta.id)).toBe(0);
  });
});
```

- [x] **Step 4: Rode e veja falhar.**
  - `npx vitest run src/modules/usuarios/__tests__/conta-exclusao.service.test.ts`
  - `INTEG src/modules/usuarios/__tests__/conta-exclusao-bloqueios.integration.test.ts`

  Esperado: FAIL, porque o módulo não existe.

- [x] **Step 5: Implemente a primeira parte do serviço.**

```ts
// src/modules/usuarios/conta-exclusao.service.ts
import type { Prisma, TipoUsuario } from '@prisma/client';
import { dbPrimary } from '../../config/database.js';

/** Spec Exclusão de Conta: único lugar das regras de exclusão de conta pelo titular. */
export const FRASE_CONFIRMACAO_EXCLUSAO = 'EXCLUIR MINHA CONTA';

/** RN2: exata, diferencia maiúsculas, aceita só espaços nas pontas. */
export function confirmacaoExclusaoValida(valor: unknown): boolean {
  return typeof valor === 'string' && valor.trim() === FRASE_CONFIRMACAO_EXCLUSAO;
}

export type CodigoBloqueioExclusao =
  | 'PAGAMENTO_EM_ANDAMENTO' | 'REEMBOLSO_EM_ANDAMENTO' | 'TROCA_KIT_AGUARDANDO_PAGAMENTO'
  | 'COMPROVANTE_MEIA_EM_ANALISE' | 'ULTIMO_ADMIN';
export type BloqueioExclusao = { codigo: CodigoBloqueioExclusao; mensagem: string };

const MENSAGENS: Record<CodigoBloqueioExclusao, string> = {
  PAGAMENTO_EM_ANDAMENTO: 'Aguarde concluir o pagamento em andamento antes de excluir a conta.',
  REEMBOLSO_EM_ANDAMENTO: 'Aguarde concluir o reembolso em andamento antes de excluir a conta.',
  TROCA_KIT_AGUARDANDO_PAGAMENTO: 'Aguarde concluir a troca de kit que está aguardando pagamento.',
  COMPROVANTE_MEIA_EM_ANALISE: 'Aguarde a análise do comprovante de meia-entrada.',
  ULTIMO_ADMIN: 'Defina outro admin antes de excluir esta conta.',
};

type Db = Prisma.TransactionClient;

/** RN5: "da pessoa" é a inscrição dela, pré-vinculada a ela ou de um pedido que ela comprou. */
function inscricaoDaPessoa(usuarioId: string): Prisma.InscricaoWhereInput {
  return { OR: [{ usuarioId }, { usuarioPreVinculadoId: usuarioId }, { pedido: { is: { compradorId: usuarioId } } }] };
}

/** RN5 e RN6, em ordem fixa. Consultas sequenciais: dentro da transação interativa o client é um só. */
export async function listarBloqueiosExclusao(db: Db, usuario: { id: string; tipo: TipoUsuario }): Promise<BloqueioExclusao[]> {
  const u = usuario.id;
  const codigos: CodigoBloqueioExclusao[] = [];

  const inscricoesPendentes = await db.inscricao.count({ where: { AND: [
    inscricaoDaPessoa(u), { status: { in: ['RESERVADA', 'PENDENTE_PAGAMENTO', 'AGUARDANDO_CONFIRMACAO'] } },
  ] } });
  const pedidosAguardando = await db.pedido.count({ where: { compradorId: u, status: 'AGUARDANDO_PAGAMENTO' } });
  if (inscricoesPendentes + pedidosAguardando > 0) codigos.push('PAGAMENTO_EM_ANDAMENTO');

  const reembolsos = await db.paymentOperation.count({ where: {
    type: { in: ['REFUND', 'CANCEL'] },
    status: { in: ['PREPARED', 'DISPATCHED', 'IDENTIFIED', 'UNCERTAIN'] },
    pagamento: { is: { OR: [
      { inscricao: { is: inscricaoDaPessoa(u) } },
      { pedido: { is: { compradorId: u } } },
      { trocaKit: { is: { usuarioId: u } } },
    ] } },
  } });
  if (reembolsos > 0) codigos.push('REEMBOLSO_EM_ANDAMENTO');

  const trocas = await db.inscricaoTrocaKit.count({ where: { usuarioId: u, status: 'AGUARDANDO_PAGAMENTO' } });
  if (trocas > 0) codigos.push('TROCA_KIT_AGUARDANDO_PAGAMENTO');

  const comprovantes = await db.comprovacaoMeia.count({ where: {
    decisao: null,
    inscricao: { is: { status: 'CONFIRMADA' } },
    OR: [{ enviadoPorId: u }, { inscricao: { is: { usuarioId: u } } }],
  } });
  if (comprovantes > 0) codigos.push('COMPROVANTE_MEIA_EM_ANALISE');

  if (usuario.tipo === 'ADMIN') {
    const outrosAdmins = await db.usuario.count({ where: { tipo: 'ADMIN', status: 'ATIVO', id: { not: u } } });
    if (outrosAdmins === 0) codigos.push('ULTIMO_ADMIN');
  }

  return codigos.map((codigo) => ({ codigo, mensagem: MENSAGENS[codigo] }));
}

/** Data civil de hoje em São Paulo, às 00:00 (-03:00; sem horário de verão desde 2019). */
export function inicioDoDiaEmSaoPaulo(agora: Date): Date {
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(agora);
  return new Date(`${dia}T00:00:00-03:00`);
}

export async function contarInscricoesFuturas(db: Db, usuarioId: string, agora = new Date()): Promise<number> {
  return db.inscricao.count({ where: {
    usuarioId, status: 'CONFIRMADA', evento: { is: { dataEvento: { gte: inicioDoDiaEmSaoPaulo(agora) } } },
  } });
}

export type ConsultaExclusao = {
  podeExcluir: boolean;
  bloqueios: BloqueioExclusao[];
  inscricoesFuturas: number;
  fraseConfirmacao: string;
};

/** GET /me/exclusao: pré-checagem. A decisão final é refeita dentro da transação. */
export async function consultarExclusao(usuarioId: string): Promise<ConsultaExclusao> {
  // Mesmo cast de identityTransaction: o client estendido preserva a API de consulta.
  const db = dbPrimary() as unknown as Db;
  const usuario = await db.usuario.findUniqueOrThrow({ where: { id: usuarioId }, select: { id: true, tipo: true } });
  const bloqueios = await listarBloqueiosExclusao(db, usuario);
  return {
    podeExcluir: bloqueios.length === 0,
    bloqueios,
    inscricoesFuturas: await contarInscricoesFuturas(db, usuario.id),
    fraseConfirmacao: FRASE_CONFIRMACAO_EXCLUSAO,
  };
}
```

- [x] **Step 6: Rode os dois testes e veja passar.** Esperado: 9 casos unit e 7 de integração passando.
  - Se a criação de `InscricaoTrocaKit` falhar por trigger de vagas, troque o kit avulso pelo `cenarioKit()` de `vinculo.fixtures.ts`.
  - Se a do `ComprovacaoMeia` falhar por campo obrigatório, confira o model no schema.
  - O teste não deve ser enfraquecido.
- [x] **Step 7: Verificar diff.** `git status --short src/modules/usuarios`.

### Task 7: Transação `excluirConta` (§8, RN4, RN7, RN8, RN10 a RN13, RN15a, RN16, RN19)

**Files:**
- Modify: `BackEnd/src/modules/usuarios/conta-exclusao.service.ts`
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
// src/modules/usuarios/__tests__/conta-exclusao.integration.test.ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, criarEvento, criarInscricao, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { contaComHistorico, criarConta, telefoneUnico } from './conta-exclusao.fixtures.js';
import { ExclusaoBloqueadaError, excluirConta } from '../conta-exclusao.service.js';
import { carregarHashesSuprimidos, emailHashMarketing } from '../../../services/supressao-marketing.service.js';
import { normalizarTelefoneWhatsapp } from '../../../utils/whatsapp-telefone.js';
import type { Prisma } from '@prisma/client';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const ctx = (usuarioId: string, agora?: Date) =>
  ({ usuarioId, ip: '203.0.113.7', userAgent: 'vitest', requestId: 'req-teste', agora });

suite.sequential('excluirConta', () => {
  afterAll(limparFixtures);

  it('caminho feliz: anonimiza (RN10), guarda a cópia (RN12), audita (RN19) e cria o aviso (RN16)', async () => {
    const { conta, inscricaoId, inscricaoEmail } = await contaComHistorico();
    const agora = new Date('2026-12-10T15:00:00Z');
    const r = await excluirConta(ctx(conta.id, agora));
    expect(r.jaExcluida).toBe(false);

    const u = await db.usuario.findUniqueOrThrow({ where: { id: conta.id } });
    expect(u).toMatchObject({
      email: `conta-excluida-${conta.id}@excluida.invalid`, nome: 'Conta excluída', cpf: null, telefone: null, senha: null,
      dataNascimento: null, sexo: null, cep: null, logradouro: null, numero: null, complemento: null, bairro: null,
      cidade: null, estado: null, equipe: null, tipoPcd: null, avatar: null, googleId: null, googleEmail: null, googleHd: null,
      googleObservadoEm: null, googleVinculadoEm: null, emailVerificadoEm: null, emailVerificacaoOrigem: null, ultimoAcesso: null,
      pcd: false, emailVerificado: false, newsletter: false, tipo: 'ATLETA', status: 'EXCLUIDO', excluidoEm: agora,
      authVersion: 1,
    });

    const copia = await db.contaExcluida.findUniqueOrThrow({ where: { usuarioId: conta.id } });
    expect(copia).toMatchObject({
      cpf: conta.cpf, email: conta.email, emailHash: emailHashMarketing(conta.email), tipoAnterior: 'ATLETA',
      excluidaEm: agora, ipAddress: '203.0.113.7', userAgent: 'vitest', requestId: 'req-teste',
      retencaoAte: new Date('2032-06-01T10:00:00Z'), // maior dataEvento (2027-06-01T10:00Z) + 5 anos
    });

    const audit = await db.logAuditoria.findFirstOrThrow({ where: { entidade: 'Usuario', entidadeId: conta.id, tipo: 'DELETAR' } });
    expect(audit).toMatchObject({ usuarioId: conta.id, descricao: 'Conta excluída pelo titular', dadosAntes: null, ipAddress: '203.0.113.7' });
    const serializado = JSON.stringify(audit.dadosDepois);
    for (const dado of [conta.cpf, conta.email, conta.telefone, inscricaoEmail]) expect(serializado).not.toContain(dado);

    const jobs = await db.emailJob.findMany({ where: { dedupeKey: `CONTA_EXCLUIDA:${conta.id}` } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ type: 'CONTA_EXCLUIDA', to: conta.email, status: 'PENDING',
      payloadJson: { excluidaEm: agora.toISOString() } });

    // RN8: a inscrição futura continua válida, ligada a U e com o e-mail próprio
    expect(await db.inscricao.findUnique({ where: { id: inscricaoId }, select: { status: true, usuarioId: true, email: true } }))
      .toEqual({ status: 'CONFIRMADA', usuarioId: conta.id, email: inscricaoEmail });
  });

  it('RN4 e RN11: revoga sessões e apaga artefatos de login, favoritos e notificações', async () => {
    const { conta, evento } = await contaComHistorico();
    await db.sessao.create({ data: { usuarioId: conta.id, tokenHash: `s-${conta.id}`, jti: `j-${conta.id}`, expiresEm: new Date(Date.now() + 86_400_000) } });
    await db.passwordResetToken.create({ data: { usuarioId: conta.id, tokenHash: `p-${conta.id}`, expiresAt: new Date(Date.now() + 600_000) } });
    await db.magicLinkToken.create({ data: { usuarioId: conta.id, tokenHash: `m-${conta.id}`, expiresAt: new Date(Date.now() + 600_000) } });
    await db.eventoFavorito.create({ data: { usuarioId: conta.id, eventoId: evento.id } });
    await db.notificacao.create({ data: { usuarioId: conta.id, tipo: 'BOAS_VINDAS', titulo: 't', mensagem: 'm' } });
    await db.notificacaoJob.create({ data: { usuarioId: conta.id, tipo: 'BOAS_VINDAS', dadosJson: {} } });

    await excluirConta(ctx(conta.id));

    expect(await db.sessao.findFirst({ where: { usuarioId: conta.id } })).toMatchObject({ revokedReason: 'ACCOUNT_DELETED' });
    expect(await db.sessao.count({ where: { usuarioId: conta.id, revokedAt: null } })).toBe(0);
    for (const n of await Promise.all([
      db.passwordResetToken.count({ where: { usuarioId: conta.id } }),
      db.magicLinkToken.count({ where: { usuarioId: conta.id } }),
      db.eventoFavorito.count({ where: { usuarioId: conta.id } }),
      db.notificacao.count({ where: { usuarioId: conta.id } }),
      db.notificacaoJob.count({ where: { usuarioId: conta.id } }),
    ])) expect(n).toBe(0);
  });

  it('RN7: revoga AdminAccess e Presskit, remove eventos do PDV, mantém ColaboradorPdv e guarda o tipo anterior', async () => {
    const outroAdmin = await criarConta('ADMIN'); // evita ULTIMO_ADMIN
    const { conta, evento } = await contaComHistorico('ADMIN');
    await db.adminAccess.create({ data: { usuarioId: conta.id } });
    const presskit = await db.presskitAccess.create({ data: { usuarioId: conta.id } });
    const colab = await db.colaboradorPdv.create({ data: { usuarioId: conta.id } });
    await db.colaboradorPdvEvento.create({ data: { colaboradorId: colab.id, eventoId: evento.id } });

    await excluirConta(ctx(conta.id));

    expect(await db.adminAccess.findUnique({ where: { usuarioId: conta.id } })).toMatchObject({ status: 'REVOGADO', revogadoPorId: conta.id });
    expect(await db.presskitAccess.findUnique({ where: { usuarioId: conta.id } })).toMatchObject({ status: 'REVOGADO', versao: presskit.versao + 1 });
    expect(await db.colaboradorPdvEvento.count({ where: { colaboradorId: colab.id } })).toBe(0);
    expect(await db.colaboradorPdv.findUnique({ where: { id: colab.id } })).not.toBeNull();
    expect((await db.contaExcluida.findUniqueOrThrow({ where: { usuarioId: conta.id } })).tipoAnterior).toBe('ADMIN');
    expect((await db.usuario.findUniqueOrThrow({ where: { id: conta.id } })).tipo).toBe('ATLETA');
    expect(outroAdmin.id).toBeTruthy();
  });

  it('RN13: WhatsApp revogado com opt-out de MARKETING, Meta da conta vira DEAD e e-mails suprimidos', async () => {
    const { conta, inscricaoEmail, pedidoId, inscricaoId } = await contaComHistorico();
    const telefone = normalizarTelefoneWhatsapp(conta.telefone)!;
    const outroTelefone = normalizarTelefoneWhatsapp(telefoneUnico())!;
    await db.whatsappConsentimento.create({ data: { telefone, categoria: 'MARKETING', origem: 'PERFIL', usuarioId: conta.id,
      termosVersao: 't', evidenciaRef: 't', concedidoEm: new Date() } });
    await db.whatsappConsentimento.create({ data: { telefone: outroTelefone, categoria: 'ATUALIZACAO_EVENTO', origem: 'CHECKOUT',
      usuarioId: conta.id, termosVersao: 't', evidenciaRef: 't', concedidoEm: new Date() } });
    const integ = await db.metaIntegration.create({ data: { scopeKey: `exclusao-${conta.id}`, datasetId: 'ds' } });
    const meta = (sourceType: string, sourceId: string, status: 'PENDING' | 'FAILED' | 'SENT') => db.metaEventDelivery.create({ data: {
      integrationId: integ.id, eventName: 'Purchase', eventId: `${sourceId}-${status}-${Math.random()}`, sourceType, sourceId,
      eventTime: new Date(), payloadJson: {}, status } });
    const pend = await meta('INSCRICAO', inscricaoId, 'PENDING');
    const falha = await meta('PEDIDO', pedidoId, 'FAILED');
    const enviado = await meta('PEDIDO', pedidoId, 'SENT');
    const deOutro = await meta('PEDIDO', `outro-${pedidoId}`, 'PENDING');

    await excluirConta(ctx(conta.id));

    const consent = await db.whatsappConsentimento.findMany({ where: { usuarioId: conta.id }, include: { eventos: true } });
    expect(consent.every((c) => c.status === 'REVOGADO' && c.eventos.some((e) => e.origem === 'EXCLUSAO_CONTA'))).toBe(true);
    for (const t of [telefone, outroTelefone]) {
      expect(await db.whatsappOptOut.findUnique({ where: { telefone_scopeKey: { telefone: t, scopeKey: 'CATEGORY:MARKETING' } } }))
        .toMatchObject({ ativo: true, categoria: 'MARKETING' });
    }
    const st = async (id: string) => (await db.metaEventDelivery.findUniqueOrThrow({ where: { id } }));
    expect(await st(pend.id)).toMatchObject({ status: 'DEAD', errorCode: 'ACCOUNT_DELETED' });
    expect(await st(falha.id)).toMatchObject({ status: 'DEAD', errorCode: 'ACCOUNT_DELETED' });
    expect((await st(enviado.id)).status).toBe('SENT');
    expect((await st(deOutro.id)).status).toBe('PENDING');

    const hashes = await carregarHashesSuprimidos(db as unknown as Prisma.TransactionClient);
    expect(hashes.has(emailHashMarketing(conta.email))).toBe(true);
    expect(hashes.has(emailHashMarketing(inscricaoEmail))).toBe(true);

    await db.metaEventDelivery.deleteMany({ where: { integrationId: integ.id } });
    await db.metaIntegration.delete({ where: { id: integ.id } });
  });

  it('RN15(a): inscrição sem dono com CPF e e-mail da conta é anexada e o e-mail dela é suprimido', async () => {
    const { conta } = await contaComHistorico();
    const ev = await criarEvento(conta.id);
    const semDono = await criarInscricao({ pedidoId: null, evento: ev, usuarioId: null, cpf: conta.cpf, email: conta.email, status: 'CONFIRMADA' });
    await excluirConta(ctx(conta.id));
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: semDono } })).usuarioId).toBe(conta.id);
  });

  it('bloqueio não altera nada; segunda chamada depois da exclusão é idempotente', async () => {
    const bloqueada = await criarConta();
    const ev = await criarEvento(bloqueada.id);
    await criarInscricao({ pedidoId: null, evento: ev, usuarioId: bloqueada.id, cpf: bloqueada.cpf, status: 'RESERVADA',
      reservaExpiraEm: new Date(Date.now() + 600_000) });
    await expect(excluirConta(ctx(bloqueada.id))).rejects.toBeInstanceOf(ExclusaoBloqueadaError);
    expect(await db.usuario.findUniqueOrThrow({ where: { id: bloqueada.id } })).toMatchObject({ status: 'ATIVO', cpf: bloqueada.cpf, authVersion: 0 });
    expect(await db.contaExcluida.count({ where: { usuarioId: bloqueada.id } })).toBe(0);

    const { conta } = await contaComHistorico();
    const primeira = await excluirConta(ctx(conta.id));
    const segunda = await excluirConta(ctx(conta.id));
    expect(segunda).toMatchObject({ jaExcluida: true, emailJobId: null, contaExcluidaId: primeira.contaExcluidaId });
    expect(segunda.excluidaEm.toISOString()).toBe(primeira.excluidaEm.toISOString());
    expect(await db.emailJob.count({ where: { dedupeKey: `CONTA_EXCLUIDA:${conta.id}` } })).toBe(1);
  });
});
```

- [x] **Step 2:** `INTEG src/modules/usuarios/__tests__/conta-exclusao.integration.test.ts`. Esperado: FAIL, porque `excluirConta` não existe.

- [x] **Step 3: Implemente.** Acrescente ao `conta-exclusao.service.ts`:
  - imports no topo:

```ts
import { identityTransaction, invalidateAccountAccess, lockAccount } from '../auth/account-security.service.js';
import { anexarInscricoesSemDonoAContaExcluida } from '../../services/participante-conta.service.js';
import { emailHashMarketing, suprimirEmailsMarketing } from '../../services/supressao-marketing.service.js';
import { revogarConsentimentosWhatsappComCliente } from '../whatsapp/whatsapp-consent.service.js';
import { emailSentinelaContaExcluida } from '../../utils/conta-excluida.js';
import { normalizarTelefoneWhatsapp } from '../../utils/whatsapp-telefone.js';
```

  - e, ao final do arquivo:

```ts
export class ExclusaoBloqueadaError extends Error {
  constructor(readonly bloqueios: BloqueioExclusao[]) {
    super('CONTA_EXCLUSAO_BLOQUEADA');
    this.name = 'ExclusaoBloqueadaError';
  }
}

/** Conta inexistente ou fora de ATIVO/EXCLUIDO (INATIVO, BLOQUEADO). A rota responde 401. */
export class ContaInativaError extends Error {
  constructor() {
    super('CONTA_INATIVA');
    this.name = 'ContaInativaError';
  }
}

export type ContextoExclusao = {
  usuarioId: string;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
  agora?: Date;
};
export type ResultadoExclusao = { excluidaEm: Date; contaExcluidaId: string; emailJobId: string | null; jaExcluida: boolean };

const MOTIVO_EXCLUSAO = 'Conta excluída pelo titular';
const ESCOPO_OPT_OUT_MARKETING = 'CATEGORY:MARKETING';

function somarAnos(data: Date, anos: number): Date {
  const d = new Date(data);
  d.setUTCFullYear(d.getUTCFullYear() + anos);
  return d;
}

/**
 * Spec §8: tudo o que é banco numa transação Serializable com retentativa (identityTransaction).
 * Retentar é seguro: só há escrita no banco, o EmailJob tem dedupeKey e as supressões são upsert.
 * Efeitos externos ficam para `dispararEfeitosPosExclusao` (Task 14), depois do commit.
 */
export async function excluirConta(ctx: ContextoExclusao): Promise<ResultadoExclusao> {
  return identityTransaction(async (tx) => {
    const u = ctx.usuarioId;
    const agora = ctx.agora ?? new Date();

    // 1. Lock e status. Conta já excluída: resposta idempotente (§9).
    await lockAccount(tx, u);
    const conta = await tx.usuario.findUnique({
      where: { id: u },
      select: {
        id: true, nome: true, email: true, cpf: true, telefone: true, tipo: true, status: true,
        contaExcluida: { select: { id: true, excluidaEm: true } },
      },
    });
    if (conta?.status === 'EXCLUIDO' && conta.contaExcluida) {
      return { excluidaEm: conta.contaExcluida.excluidaEm, contaExcluidaId: conta.contaExcluida.id, emailJobId: null, jaExcluida: true };
    }
    if (!conta || conta.status !== 'ATIVO') throw new ContaInativaError();

    // 2. Bloqueios (RN5, RN6), relidos sob o lock e o Serializable.
    const bloqueios = await listarBloqueiosExclusao(tx, conta);
    if (bloqueios.length > 0) throw new ExclusaoBloqueadaError(bloqueios);

    // RN15(a) antes da leitura: as anexadas entram na supressão, no Meta e no retencaoAte.
    const inscricoesAnexadas = await anexarInscricoesSemDonoAContaExcluida(tx, { id: u, cpf: conta.cpf, email: conta.email });

    // 3. Leitura.
    const inscricoes = await tx.inscricao.findMany({
      where: { usuarioId: u }, select: { id: true, email: true, evento: { select: { dataEvento: true } } },
    });
    const pedidos = await tx.pedido.findMany({ where: { compradorId: u }, select: { id: true } });

    // 5. RN4: authVersion+1, sessões revogadas, tokens marcados.
    await invalidateAccountAccess(tx, u, 'ACCOUNT_DELETED');

    // 6. RN11 (jobs antes das notificações).
    await tx.passwordResetToken.deleteMany({ where: { usuarioId: u } });
    await tx.magicLinkToken.deleteMany({ where: { usuarioId: u } });
    await tx.emailRecoveryToken.deleteMany({ where: { usuarioId: u } });
    await tx.emailChangeRequest.deleteMany({ where: { usuarioId: u } });
    await tx.provaConta.deleteMany({ where: { usuarioId: u } });
    await tx.oAuthTransacao.deleteMany({ where: { targetUserId: u } });
    await tx.eventoFavorito.deleteMany({ where: { usuarioId: u } });
    await tx.notificacaoJob.deleteMany({ where: { usuarioId: u } });
    await tx.notificacao.deleteMany({ where: { usuarioId: u } });

    // 7. RN7.
    const abertos = { usuarioId: u, status: { in: ['ATIVO', 'SUSPENSO'] as Array<'ATIVO' | 'SUSPENSO'> } };
    const adminAccess = (await tx.adminAccess.findMany({ where: abertos, select: { id: true } })).map((a) => a.id);
    await tx.adminAccess.updateMany({
      where: { id: { in: adminAccess } }, data: { status: 'REVOGADO', revogadoPorId: u, revogadoEm: agora },
    });
    const presskitAccess = (await tx.presskitAccess.findMany({ where: abertos, select: { id: true } })).map((p) => p.id);
    await tx.presskitAccess.updateMany({
      where: { id: { in: presskitAccess } },
      data: { status: 'REVOGADO', revogadoPorId: u, revogadoEm: agora, versao: { increment: 1 } },
    });
    const pdv = await tx.colaboradorPdvEvento.deleteMany({ where: { colaborador: { is: { usuarioId: u } } } });

    // 8. RN13: WhatsApp nos telefones da conta e dos consentimentos dela; Meta pendente descartado.
    const telefones = new Set<string>();
    const telefoneConta = normalizarTelefoneWhatsapp(conta.telefone);
    if (telefoneConta) telefones.add(telefoneConta);
    const consentidos = await tx.whatsappConsentimento.findMany({
      where: { usuarioId: u }, select: { telefone: true }, distinct: ['telefone'],
    });
    for (const c of consentidos) telefones.add(c.telefone);
    let consentimentosWhatsappRevogados = 0;
    for (const telefone of telefones) {
      consentimentosWhatsappRevogados += await revogarConsentimentosWhatsappComCliente(tx, {
        telefone, origem: 'EXCLUSAO_CONTA', evidenciaRef: `conta-excluida:${u}`, atorId: u, ocorridoEm: agora,
      });
      await tx.whatsappOptOut.upsert({
        where: { telefone_scopeKey: { telefone, scopeKey: ESCOPO_OPT_OUT_MARKETING } },
        create: { telefone, categoria: 'MARKETING', scopeKey: ESCOPO_OPT_OUT_MARKETING, ativo: true, origem: 'EXCLUSAO_CONTA', motivo: MOTIVO_EXCLUSAO },
        update: { ativo: true, origem: 'EXCLUSAO_CONTA', motivo: MOTIVO_EXCLUSAO },
      });
    }
    const meta = await tx.metaEventDelivery.updateMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        OR: [
          { sourceType: 'INSCRICAO', sourceId: { in: inscricoes.map((i) => i.id) } },
          { sourceType: 'PEDIDO', sourceId: { in: pedidos.map((p) => p.id) } },
        ],
      },
      data: { status: 'DEAD', errorCode: 'ACCOUNT_DELETED', errorMessage: MOTIVO_EXCLUSAO },
    });

    // 9. RN12: cópia de resguardo com os dados de antes da anonimização.
    const maiorData = inscricoes.reduce((max, i) => (i.evento.dataEvento > max ? i.evento.dataEvento : max), agora);
    const copia = await tx.contaExcluida.create({
      data: {
        usuarioId: u, nome: conta.nome, cpf: conta.cpf, email: conta.email, emailHash: emailHashMarketing(conta.email),
        tipoAnterior: conta.tipo, excluidaEm: agora, ipAddress: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId,
        retencaoAte: somarAnos(maiorData, 5),
      },
      select: { id: true },
    });

    // 10. Supressão de e-mail marketing (conta + inscrições, inclusive anexadas).
    const emailsSuprimidos = await suprimirEmailsMarketing(tx, [conta.email, ...inscricoes.map((i) => i.email)], copia.id);

    // 11. RN10: anonimização numa única atualização (a CHECK do banco garante a coerência).
    await tx.usuario.update({
      where: { id: u },
      data: {
        email: emailSentinelaContaExcluida(u), nome: 'Conta excluída',
        cpf: null, telefone: null, senha: null, dataNascimento: null, sexo: null, cep: null, logradouro: null, numero: null,
        complemento: null, bairro: null, cidade: null, estado: null, equipe: null, tipoPcd: null, avatar: null,
        googleId: null, googleEmail: null, googleHd: null, googleObservadoEm: null, googleVinculadoEm: null,
        emailVerificadoEm: null, emailVerificacaoOrigem: null, ultimoAcesso: null,
        pcd: false, emailVerificado: false, newsletter: false, tipo: 'ATLETA', status: 'EXCLUIDO', excluidoEm: agora,
      },
    });

    // 12. RN19: só contagens e ids; o retrato da conta fica na ContaExcluida.
    await tx.logAuditoria.create({
      data: {
        usuarioId: u, tipo: 'DELETAR', entidade: 'Usuario', entidadeId: u, descricao: MOTIVO_EXCLUSAO,
        dadosDepois: {
          tipoAnterior: conta.tipo, contaExcluidaId: copia.id, inscricoesAnexadas, consentimentosWhatsappRevogados,
          telefonesComOptOut: telefones.size, emailsSuprimidos, enviosMetaDescartados: meta.count,
          adminAccessRevogados: adminAccess, presskitAccessRevogados: presskitAccess, pdvEventosRemovidos: pdv.count,
        },
        ipAddress: ctx.ip, userAgent: ctx.userAgent,
      },
    });

    // 13. RN16: aviso para o e-mail antigo, publicado na fila depois do commit.
    const job = await tx.emailJob.create({
      data: { type: 'CONTA_EXCLUIDA', to: conta.email, payloadJson: { excluidaEm: agora.toISOString() }, dedupeKey: `CONTA_EXCLUIDA:${u}` },
      select: { id: true },
    });

    return { excluidaEm: agora, contaExcluidaId: copia.id, emailJobId: job.id, jaExcluida: false };
  });
}
```

- [x] **Step 4: Rode e veja passar.** `INTEG src/modules/usuarios/__tests__/conta-exclusao.integration.test.ts`. Esperado: 6 testes passando.
  - Se algum `deleteMany` da RN11 falhar por FK Restrict, porque alguma tabela referencia `ProvaConta`, `EmailChangeRequest` ou `OAuthTransacao`, apague primeiro os dependentes que são artefatos de login da mesma conta e registre isso no relatório.
  - Se o dependente for histórico de resguardo, **pare e acione o Arquiteto**.
- [x] **Step 5: Regressões de autenticação.** `npx vitest run src/modules/auth` e `INTEG src/modules/auth/__tests__/identity-flows.integration.test.ts`. Esperado: passando.
- [x] **Step 6: Verificar diff.** `git diff -- src/modules/usuarios/conta-exclusao.service.ts` (arquivo novo: `git status --short src/modules/usuarios`).

> Armadilhas:
> - Não troque a ordem anexar→ler→suprimir (RN15a × RN13).
> - Não chame Redis, R2 nem fila dentro da transação, porque a retentativa repetiria efeitos externos.
> - Não ponha CPF, e-mail ou telefone em `dadosAntes`/`dadosDepois` nem em logs.

### Task 8: Concorrência (§9)

**Files:**
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao-concorrencia.integration.test.ts`

- [x] **Step 1: Teste.**

```ts
import { afterAll, describe, expect, it } from 'vitest';
import { db, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { comSomenteEstesAdmins, contaComHistorico, criarConta } from './conta-exclusao.fixtures.js';
import { ExclusaoBloqueadaError, excluirConta } from '../conta-exclusao.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const ctx = (usuarioId: string) => ({ usuarioId, ip: null, userAgent: null, requestId: null });

suite.sequential('exclusão de conta: concorrência', () => {
  afterAll(limparFixtures);

  it('duas exclusões simultâneas da mesma conta: uma efetiva, uma idempotente, um aviso', async () => {
    const { conta } = await contaComHistorico();
    const resultados = await Promise.all([excluirConta(ctx(conta.id)), excluirConta(ctx(conta.id))]);
    expect(resultados.map((r) => r.jaExcluida).sort()).toEqual([false, true]);
    expect(await db.contaExcluida.count({ where: { usuarioId: conta.id } })).toBe(1);
    expect(await db.emailJob.count({ where: { dedupeKey: `CONTA_EXCLUIDA:${conta.id}` } })).toBe(1);
    expect(await db.logAuditoria.count({ where: { entidade: 'Usuario', entidadeId: conta.id, tipo: 'DELETAR' } })).toBe(1);
  });

  it('dois últimos admins se excluindo ao mesmo tempo: exatamente um sai, o outro recebe ULTIMO_ADMIN', async () => {
    const a = await criarConta('ADMIN');
    const b = await criarConta('ADMIN');
    await comSomenteEstesAdmins([a.id, b.id], async () => {
      const r = await Promise.allSettled([excluirConta(ctx(a.id)), excluirConta(ctx(b.id))]);
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      const recusa = r.find((x): x is PromiseRejectedResult => x.status === 'rejected');
      expect(recusa?.reason).toBeInstanceOf(ExclusaoBloqueadaError);
      expect((recusa?.reason as ExclusaoBloqueadaError).bloqueios.map((x) => x.codigo)).toEqual(['ULTIMO_ADMIN']);
      expect(await db.usuario.count({ where: { id: { in: [a.id, b.id] }, tipo: 'ADMIN', status: 'ATIVO' } })).toBe(1);
    });
  });
});
```

- [x] **Step 2: Rode.** `INTEG src/modules/usuarios/__tests__/conta-exclusao-concorrencia.integration.test.ts`. Esperado: 2 testes passando, sem mudar código, porque a T7 já usa lock e Serializable.
  - Se o segundo teste falhar (os dois excluídos), o Serializable não está detectando o write skew. **Não contorne com retry manual. Pare e acione o Arquiteto** com a saída do teste.
  - Se falhar por esgotar as 3 tentativas do `identityTransaction` (P2034 propagado), registre a saída e acione o Arquiteto.
- [x] **Step 3: Rode 3 vezes seguidas** para detectar intermitência. Esperado: verde nas 3.
- [x] **Step 4: Verificar diff.** `git status --short src/modules/usuarios/__tests__`.

---

## Etapa 4: E-mail

### Task 9: Trava do sentinela em `enviar()` (RN17, D3) e template do aviso (RN16)

**Files:**
- Modify: `BackEnd/src/services/email.service.ts`
- Test: `BackEnd/src/services/__tests__/email-conta-excluida.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn().mockResolvedValue({ data: { id: 'msg-1' }, error: null }));
vi.mock('resend', () => ({ Resend: class { emails = { send }; } }));

import { sendContaExcluidaEmail, sendReembolsoEmail } from '../email.service.js';

describe('e-mail de conta excluída', () => {
  beforeEach(() => send.mockClear());

  it('envia o aviso genérico com a data de São Paulo, sem dado pessoal e sem travessão', async () => {
    await sendContaExcluidaEmail('ana@example.com', '2026-12-10T15:00:00.000Z', 'job-1');
    expect(send).toHaveBeenCalledTimes(1);
    const [msg, opts] = send.mock.calls[0];
    expect(msg.to).toBe('ana@example.com');
    expect(msg.subject).toBe('Sua conta foi excluída - ContaPassos');
    expect(msg.html).toContain('A conta ContaPassos ligada a este e-mail foi excluída em 10/12/2026.');
    expect(msg.html).toContain('Se não foi você, responda este e-mail.');
    expect(msg.html).not.toContain('—');
    expect(opts).toEqual({ idempotencyKey: 'job-1' });
  });

  it('usa a data civil de São Paulo perto da meia-noite UTC', async () => {
    await sendContaExcluidaEmail('ana@example.com', '2026-12-10T02:00:00.000Z', 'job-2');
    expect(send.mock.calls[0][0].html).toContain('excluída em 09/12/2026.');
  });

  it('RN17: nenhum envio para o sentinela, qualquer que seja o tipo', async () => {
    const r = await sendReembolsoEmail('conta-excluida-abc@excluida.invalid', 'Nome', 'Evento', 100, 'job-3');
    expect(r).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});
```

- [x] **Step 2:** `npx vitest run src/services/__tests__/email-conta-excluida.test.ts`. Esperado: FAIL, porque `sendContaExcluidaEmail` não existe e o teste de RN17 chama o `send`.

- [x] **Step 3: Implemente** em `email.service.ts`.
  - Import: `import { ehEmailDeContaExcluida } from '../utils/conta-excluida.js';`
  - Primeira instrução de `enviar()`, **antes** do ramo de desenvolvimento local:

```ts
  // Spec Exclusão de Conta RN17: ponto único de envio. Nada sai para o sentinela, inclusive
  // destinatários recalculados no envio (PEDIDO_CONFIRMADO_RESUMO). O worker marca o job SENT sem providerId.
  if (ehEmailDeContaExcluida(to)) {
    console.info('[Email] SKIP: destinatário é conta excluída', { emailJobId: emailJobId ?? null, subject });
    return null;
  }
```

  - Nova função, junto de `sendResetPasswordEmail`. Os helpers `layout`, `rotulo`, `titulo`, `paragrafo` e `nota` já são importados de `./email-layout.js`.

```ts
/** Spec Exclusão de Conta RN16: aviso genérico, sem nome nem outro dado pessoal. */
export async function sendContaExcluidaEmail(to: string, excluidaEmIso: string, emailJobId: string): Promise<string | null> {
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(excluidaEmIso));
  return enviar({
    to,
    emailJobId,
    subject: 'Sua conta foi excluída - ContaPassos',
    html: layout(
      rotulo('Conta excluída') +
        titulo('Sua conta foi excluída.') +
        paragrafo(`A conta ContaPassos ligada a este e-mail foi excluída em ${data}.`) +
        nota('Se não foi você, responda este e-mail.'),
      'Sua conta ContaPassos foi excluída.',
    ),
  });
}
```

- [x] **Step 4: Rode e veja passar.**
  - `npx vitest run src/services/__tests__/email-conta-excluida.test.ts`. Esperado: 3 testes passando.
  - `npx vitest run src/services/__tests__/email-inscricao-terceiro.test.ts src/services/__tests__/email-layout.test.ts`. Esperado: passando.
- [x] **Step 5: Verificar diff.** `git diff -- src/services/email.service.ts`.

### Task 10: Worker de e-mail, tipo `CONTA_EXCLUIDA` e envio normal pós-exclusão (D4)

**Files:**
- Modify: `BackEnd/src/workers/email.worker.ts`
- Test: `BackEnd/src/workers/__tests__/email-conta-excluida.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Job } from 'bullmq';
import type { EmailJobData } from '../../queues/email.queue.js';

const send = vi.hoisted(() => vi.fn().mockResolvedValue({ data: { id: 'msg-1' }, error: null }));
vi.mock('resend', () => ({ Resend: class { emails = { send }; } }));

import { processor } from '../email.worker.js';
import { db, limparFixtures } from '../../modules/pedidos/__tests__/pedido-acesso.fixtures.js';
import { contaComHistorico } from '../../modules/usuarios/__tests__/conta-exclusao.fixtures.js';
import { excluirConta } from '../../modules/usuarios/conta-exclusao.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const processar = (emailJobId: string) => processor({ data: { emailJobId } } as Job<EmailJobData>);
const jobsCriados: string[] = [];
async function job(type: 'REEMBOLSO_PROCESSADO', to: string) {
  const j = await db.emailJob.create({ data: { type, to, payloadJson: { nome: 'Nome', nomeEvento: 'Evento', valorReembolsado: 100 } } });
  jobsCriados.push(j.id);
  return j.id;
}

suite.sequential('email.worker e exclusão de conta', () => {
  beforeEach(() => send.mockClear());
  afterAll(async () => {
    await db.emailJob.deleteMany({ where: { id: { in: jobsCriados } } });
    await limparFixtures();
  });

  it('envia o CONTA_EXCLUIDA para o e-mail antigo', async () => {
    const { conta } = await contaComHistorico();
    const r = await excluirConta({ usuarioId: conta.id, ip: null, userAgent: null, requestId: null });
    await processar(r.emailJobId!);
    const j = await db.emailJob.findUniqueOrThrow({ where: { id: r.emailJobId! } });
    expect(j.status).toBe('SENT');
    expect(j.providerId).not.toBeNull();
  });

  it('RN17: job para o sentinela termina SENT sem providerId e sem chamar o provedor', async () => {
    const sentinela = 'conta-excluida-teste@excluida.invalid';
    const id = await job('REEMBOLSO_PROCESSADO', sentinela);
    await processar(id);
    expect(await db.emailJob.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'SENT', providerId: null });
    expect(send.mock.calls.some(([m]) => m.to === sentinela)).toBe(false);
  });

  it('D4: depois da exclusão, um reembolso para o e-mail da inscrição é enviado normalmente', async () => {
    const { conta, inscricaoEmail } = await contaComHistorico();
    await excluirConta({ usuarioId: conta.id, ip: null, userAgent: null, requestId: null });
    const id = await job('REEMBOLSO_PROCESSADO', inscricaoEmail);
    await processar(id);
    const j = await db.emailJob.findUniqueOrThrow({ where: { id } });
    expect(j.status).toBe('SENT');
    expect(j.providerId).not.toBeNull();
  });
});
```

- [x] **Step 2:** `INTEG src/workers/__tests__/email-conta-excluida.integration.test.ts`. Esperado: o primeiro teste falha com "Tipo de email sem handler no worker: CONTA_EXCLUIDA".

- [x] **Step 3: Implemente.**
  - No bloco de imports de `../services/email.service.js`, acrescente `sendContaExcluidaEmail`.
  - Logo depois do ramo `REEMBOLSO_PROCESSADO` (`email.worker.ts:297-299`), acrescente:

```ts
    } else if (emailJob.type === 'CONTA_EXCLUIDA') {
      const p = emailJob.payloadJson as { excluidaEm: string };
      providerId = await comTimeout(sendContaExcluidaEmail(emailJob.to, p.excluidaEm, emailJob.id), SEND_TIMEOUT_MS);
```

- [x] **Step 4: Rode e veja passar.**
  - `INTEG src/workers/__tests__/email-conta-excluida.integration.test.ts`. Esperado: 3 testes passando.
  - Regressão: `INTEG src/workers/__tests__/email-resumo-pedido.integration.test.ts`.
- [x] **Step 5: Verificar diff.** `git diff -- src/workers/email.worker.ts`.

> Armadilha: se o ambiente de integração usar `LOCAL_DEVELOPMENT=true` com a chave desabilitada, o `enviar()` devolve `local-email-<id>` sem chamar o Resend. Por isso os testes verificam `providerId` e não o mock. A trava do sentinela vem antes desse ramo e é determinística.

---

## Etapa 5: Arquivos e retenção

### Task 11: Remoção de arquivos da conta excluída (RN18, §10)

**Files:**
- Create: `BackEnd/src/modules/usuarios/conta-excluida-arquivos.service.ts`
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-excluida-arquivos.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).** O storage é mockado na fronteira.

```ts
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const apagarAvatares = vi.hoisted(() => vi.fn().mockResolvedValue(1));
const removerComprovantesEstritamente = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../avatar.service.js', () => ({ apagarAvatares }));
vi.mock('../../meia-entrada/meia-entrada.service.js', () => ({ removerComprovantesEstritamente }));

import { db, limparFixtures } from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { contaComHistorico } from './conta-exclusao.fixtures.js';
import { excluirConta } from '../conta-exclusao.service.js';
import { limparArquivosContasExcluidas, removerArquivosContaExcluida } from '../conta-excluida-arquivos.service.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;

async function comprovacaoComArquivos(inscricaoId: string, enviadoPorId: string, n: number) {
  const c = await db.comprovacaoMeia.create({ data: { inscricaoId, enviadoPorId, categoria: 'PCD', decisao: 'APROVADA' } });
  const chaves: string[] = [];
  for (let i = 0; i < n; i++) {
    const chaveR2 = `teste/comprovantes/${c.id}-${i}.pdf`;
    await db.comprovacaoMeiaArquivo.create({ data: { comprovacaoId: c.id, chaveR2, nomeOriginal: `laudo-${i}.pdf`, mimeType: 'application/pdf', tamanhoBytes: 1000 } });
    chaves.push(chaveR2);
  }
  return { comprovacaoId: c.id, chaves };
}

async function cenario() {
  const { conta, inscricaoId } = await contaComHistorico();
  const dela = await comprovacaoComArquivos(inscricaoId, conta.id, 2);
  const outro = await contaComHistorico();
  const deOutro = await comprovacaoComArquivos(outro.inscricaoId, conta.id, 1); // enviada por ela para outro atleta
  const r = await excluirConta({ usuarioId: conta.id, ip: null, userAgent: null, requestId: null });
  return { conta, dela, deOutro, contaExcluidaId: r.contaExcluidaId };
}

suite.sequential('arquivos da conta excluída', () => {
  beforeEach(() => { apagarAvatares.mockClear(); removerComprovantesEstritamente.mockReset().mockResolvedValue(undefined); });
  afterAll(limparFixtures);

  it('apaga avatar e comprovantes dela, mantém a ComprovacaoMeia e não toca no outro atleta', async () => {
    const { conta, dela, deOutro, contaExcluidaId } = await cenario();
    expect(await removerArquivosContaExcluida(contaExcluidaId)).toBe(true);
    expect(apagarAvatares).toHaveBeenCalledWith(conta.id);
    expect(removerComprovantesEstritamente.mock.calls[0][0].sort()).toEqual([...dela.chaves].sort());
    expect(await db.comprovacaoMeiaArquivo.count({ where: { comprovacaoId: dela.comprovacaoId } })).toBe(0);
    expect(await db.comprovacaoMeia.findUnique({ where: { id: dela.comprovacaoId } })).toMatchObject({ decisao: 'APROVADA' });
    expect(await db.comprovacaoMeiaArquivo.count({ where: { comprovacaoId: deOutro.comprovacaoId } })).toBe(1);
    expect((await db.contaExcluida.findUniqueOrThrow({ where: { id: contaExcluidaId } })).arquivosRemovidosEm).not.toBeNull();

    apagarAvatares.mockClear();
    expect(await removerArquivosContaExcluida(contaExcluidaId)).toBe(true); // idempotente
    expect(apagarAvatares).not.toHaveBeenCalled();
  });

  it('falha de storage deixa pendente com o erro, e a varredura conclui depois', async () => {
    const { dela, contaExcluidaId } = await cenario();
    removerComprovantesEstritamente.mockRejectedValueOnce(new Error('R2 indisponível'));
    expect(await removerArquivosContaExcluida(contaExcluidaId)).toBe(false);
    const pendente = await db.contaExcluida.findUniqueOrThrow({ where: { id: contaExcluidaId } });
    expect(pendente).toMatchObject({ arquivosRemovidosEm: null, arquivosUltimoErro: 'R2 indisponível' });
    expect(await db.comprovacaoMeiaArquivo.count({ where: { comprovacaoId: dela.comprovacaoId } })).toBe(2);

    const r = await limparArquivosContasExcluidas(1000);
    expect(r.concluidas).toBeGreaterThanOrEqual(1);
    expect(await db.contaExcluida.findUniqueOrThrow({ where: { id: contaExcluidaId } }))
      .toMatchObject({ arquivosUltimoErro: null });
    expect(await db.comprovacaoMeiaArquivo.count({ where: { comprovacaoId: dela.comprovacaoId } })).toBe(0);
  });
});
```

- [x] **Step 2:** `INTEG src/modules/usuarios/__tests__/conta-excluida-arquivos.integration.test.ts`. Esperado: FAIL, porque o módulo não existe.

- [x] **Step 3: Implemente.**

```ts
// src/modules/usuarios/conta-excluida-arquivos.service.ts
import { dbPrimary } from '../../config/database.js';
import { apagarAvatares } from './avatar.service.js';
import { removerComprovantesEstritamente } from '../meia-entrada/meia-entrada.service.js';

/**
 * Spec Exclusão de Conta RN18 e §10: remove do storage o avatar e os comprovantes das inscrições da conta.
 * As linhas de ComprovacaoMeiaArquivo só saem depois de o storage confirmar. Idempotente e nunca lança:
 * a falha fica em `arquivosUltimoErro` e a varredura diária tenta de novo.
 */
export async function removerArquivosContaExcluida(contaExcluidaId: string): Promise<boolean> {
  const db = dbPrimary();
  const conta = await db.contaExcluida.findUnique({
    where: { id: contaExcluidaId }, select: { usuarioId: true, arquivosRemovidosEm: true },
  });
  if (!conta) return false;
  if (conta.arquivosRemovidosEm) return true;
  try {
    await apagarAvatares(conta.usuarioId);
    const arquivos = await db.comprovacaoMeiaArquivo.findMany({
      where: { comprovacao: { is: { inscricao: { is: { usuarioId: conta.usuarioId } } } } },
      select: { id: true, chaveR2: true },
    });
    if (arquivos.length > 0) {
      await removerComprovantesEstritamente(arquivos.map((a) => a.chaveR2));
      await db.comprovacaoMeiaArquivo.deleteMany({ where: { id: { in: arquivos.map((a) => a.id) } } });
    }
    await db.contaExcluida.update({
      where: { id: contaExcluidaId }, data: { arquivosRemovidosEm: new Date(), arquivosUltimoErro: null },
    });
    return true;
  } catch (erro) {
    const mensagem = (erro instanceof Error ? erro.message : String(erro)).slice(0, 500);
    console.error('[ContaExcluida] remocao_arquivos_falhou', { contaExcluidaId, erro: mensagem });
    await db.contaExcluida.update({ where: { id: contaExcluidaId }, data: { arquivosUltimoErro: mensagem } }).catch(() => undefined);
    return false;
  }
}

/** Varredura diária: contas excluídas com arquivos ainda pendentes, das mais antigas para as mais novas. */
export async function limparArquivosContasExcluidas(limite = 50): Promise<{ processadas: number; concluidas: number }> {
  const pendentes = await dbPrimary().contaExcluida.findMany({
    where: { arquivosRemovidosEm: null }, orderBy: { excluidaEm: 'asc' }, take: limite, select: { id: true },
  });
  let concluidas = 0;
  for (const p of pendentes) if (await removerArquivosContaExcluida(p.id)) concluidas++;
  return { processadas: pendentes.length, concluidas };
}
```

- [x] **Step 4: Rode e veja passar.**
  - `INTEG src/modules/usuarios/__tests__/conta-excluida-arquivos.integration.test.ts`. Esperado: 2 testes passando.
  - `npx vitest run src/modules/usuarios/__tests__/avatar.service.test.ts`. Esperado: passando, sem alteração no `avatar.service.ts`.
- [x] **Step 5: Verificar diff.** `git status --short src/modules/usuarios`. O `avatar.service.ts` não deve aparecer com mudanças desta tarefa.

### Task 12: Varredura diária e verificação da RN22 (D1)

**Files:**
- Modify: `BackEnd/src/workers/expiration.worker.ts`
- Verify (sem alterar): `BackEnd/src/services/retencao-acesso.service.ts` e `BackEnd/src/services/__tests__/retencao-acesso.service.test.ts`

- [x] **Step 1: Ligue a varredura** em `limparLogsAntigos()`. Esta é uma ligação de uma linha. O comportamento já é coberto pela T11, e a função privada não tem teste próprio.
  - Import: `import { limparArquivosContasExcluidas } from '../modules/usuarios/conta-excluida-arquivos.service.js';`
  - Logo depois de `const identityDeleted = await cleanupIdentityFlows();`:

```ts
    // Spec Exclusão de Conta §10: dono durável da remoção de arquivos de contas excluídas.
    const arquivosContas = await limparArquivosContasExcluidas();
```

  - Some `arquivosContas.concluidas` ao `total` e acrescente `, ${arquivosContas.concluidas} contas excluídas sem arquivos` à mensagem do `console.log`, sem tirar nada do que já existe.

- [x] **Step 2: Verifique a RN22 sem reimplementar.**
  - `npx vitest run src/services/__tests__/retencao-acesso.service.test.ts`. Esperado: passando.
  - Confira em `retencao-acesso.service.ts` que:
    - `RETENCAO_REGISTRO_ACESSO_DIAS = 190`;
    - as sessões são apagadas por `expiresEm < limite OR revokedAt < limite`;
    - a função é chamada em `limparLogsAntigos`.
  - Registre no relatório o delta D1: critério OR com `revokedAt`, em vez de `expiresEm` e `lastUsedAt`. São equivalentes na prática porque o refresh dura no máximo 30 dias.
  - **Não** altere esse arquivo.
- [x] **Step 3:** `npx tsc --noEmit` e `npx vitest run src/workers`. Esperado: sem erros e suíte passando.
- [x] **Step 4: Verificar diff.** `git diff -- src/workers/expiration.worker.ts`. Confirme que só entraram o import, a chamada e o log, e que o trabalho de retenção não commitado continua intacto.

---

## Etapa 6: Rotas (alto risco, `effort: high`)

### Task 13: Política de rate limit `contaExclusao`

**Files:**
- Modify: `BackEnd/src/services/http-rate-limit.service.ts`
- Test: `BackEnd/src/services/__tests__/http-rate-limit.service.test.ts` (acrescentar caso)

O `config.rateLimit` declarado na rota é neutralizado (`app.ts:123-125`), então o limite precisa de uma política central.

- [x] **Step 1: Teste (que vai falhar).** Acrescente dentro do `describe` existente, usando o helper `request` do arquivo:

```ts
  it('limita a exclusão de conta por ator: 5 tentativas em 15 minutos', () => {
    expect(resolveHttpRateLimitPolicy(request({ method: 'POST', url: '/api/usuarios/me/exclusao', actor: 'user:u1' })))
      .toMatchObject({ id: 'contaExclusao', max: 5, windowMs: 15 * 60_000, enabled: true, identity: 'actor' });
    expect(resolveHttpRateLimitPolicy(request({ method: 'GET', url: '/api/usuarios/me/exclusao', actor: 'user:u1' })).id)
      .not.toBe('contaExclusao');
  });
```

- [x] **Step 2:** `npx vitest run src/services/__tests__/http-rate-limit.service.test.ts`. Esperado: FAIL, porque hoje resolve para `defaultMutation`.
- [x] **Step 3: Implemente.**
  - No mapa `defaults`, depois de `bugReport`:
    ```ts
      // Exclusão de conta: ação irreversível; poucas tentativas por ator bastam (Spec Exclusão de Conta, §7).
      contaExclusao: { max: 5, windowMs: 15 * 60_000, enabled: true, identity: 'actor' },
    ```
  - Em `resolveHttpRateLimitPolicy`, logo depois de `if (path === '/api/test-support/rate-limit') ...`:
    ```ts
      if (method === 'POST' && path === '/api/usuarios/me/exclusao') return policy('contaExclusao');
    ```
- [x] **Step 4:** Rode de novo. Esperado: a suíte inteira do arquivo passando.
- [x] **Step 5: Verificar diff.** `git diff -- src/services/http-rate-limit.service.ts src/services/__tests__/http-rate-limit.service.test.ts`.

### Task 14: `GET` e `POST /api/usuarios/me/exclusao` e efeitos pós-commit (§7, §10)

**Files:**
- Modify: `BackEnd/src/modules/usuarios/usuarios.routes.ts` (acrescentar; não mexer em PUT /me nem nas rotas de avatar não commitadas)
- Test: `BackEnd/src/modules/usuarios/__tests__/conta-exclusao.routes.integration.test.ts`

- [x] **Step 1: Teste (que vai falhar).**

```ts
import { afterAll, describe, expect, it, vi } from 'vitest';

const apagarAvatares = vi.hoisted(() => vi.fn().mockResolvedValue(0));
vi.mock('../avatar.service.js', async (orig) => ({ ...(await orig<typeof import('../avatar.service.js')>()), apagarAvatares }));
vi.mock('../../meia-entrada/meia-entrada.service.js', async (orig) => ({
  ...(await orig<typeof import('../../meia-entrada/meia-entrada.service.js')>()),
  removerComprovantesEstritamente: vi.fn().mockResolvedValue(undefined),
}));

import { env } from '../../../config/env.js';
import { hashPassword } from '../../../utils/hash.js';
import { getEmailQueue } from '../../../queues/email.queue.js';
import { resolverIdentidadePendente } from '../../../services/participant-identity.service.js';
import { reivindicarInscricoesDoUsuario } from '../../../services/participante-conta.service.js';
import {
  db, chamar, cookiesDaResposta, criarEvento, criarInscricao, limparFixtures,
} from '../../pedidos/__tests__/pedido-acesso.fixtures.js';
import { contaComHistorico, criarConta } from './conta-exclusao.fixtures.js';

const suite = process.env.TEST_DATABASE_URL ? describe : describe.skip;
const URL = '/api/usuarios/me/exclusao';
const SENHA = 'Senha-teste-123';

async function login(email: string): Promise<string> {
  const r = await chamar('POST', '/api/auth/login', { payload: { email, senha: SENHA } });
  expect(r.status).toBe(200);
  return cookiesDaResposta(r.headers).map((c) => c.split(';')[0]).join('; ');
}

suite.sequential('rotas de exclusão de conta', () => {
  afterAll(limparFixtures);

  it('401 sem sessão', async () => {
    expect((await chamar('GET', URL)).status).toBe(401);
    expect((await chamar('POST', URL, { payload: { confirmacao: 'EXCLUIR MINHA CONTA' } })).status).toBe(401);
  });

  it('GET devolve a pré-checagem', async () => {
    const { conta } = await contaComHistorico();
    const r = await chamar('GET', URL, { usuario: conta });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ podeExcluir: true, bloqueios: [], inscricoesFuturas: 1, fraseConfirmacao: 'EXCLUIR MINHA CONTA' });
  });

  it.each([{ confirmacao: 'excluir minha conta' }, { confirmacao: '' }, { confirmacao: 'EXCLUIR MINHA CONTA agora' }, {}, { confirmacao: 'x'.repeat(101) }])(
    'POST %j: 400 CONFIRMACAO_INVALIDA e nada muda', async (payload) => {
      const conta = await criarConta();
      const r = await chamar('POST', URL, { usuario: conta, payload });
      expect(r.status).toBe(400);
      expect(r.body).toMatchObject({ code: 'CONFIRMACAO_INVALIDA', error: 'Digite EXCLUIR MINHA CONTA exatamente como mostrado.' });
      expect(await db.usuario.findUniqueOrThrow({ where: { id: conta.id } })).toMatchObject({ status: 'ATIVO', cpf: conta.cpf });
    });

  it('POST com pendência: 409 com os bloqueios e nada muda', async () => {
    const conta = await criarConta();
    const ev = await criarEvento(conta.id);
    await criarInscricao({ pedidoId: null, evento: ev, usuarioId: conta.id, cpf: conta.cpf, status: 'PENDENTE_PAGAMENTO' });
    const r = await chamar('POST', URL, { usuario: conta, payload: { confirmacao: 'EXCLUIR MINHA CONTA' } });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: 'CONTA_EXCLUSAO_BLOQUEADA', error: 'Não é possível excluir a conta agora.',
      bloqueios: [{ codigo: 'PAGAMENTO_EM_ANDAMENTO', mensagem: 'Aguarde concluir o pagamento em andamento antes de excluir a conta.' }] });
    expect((await db.usuario.findUniqueOrThrow({ where: { id: conta.id } })).status).toBe('ATIVO');
  });

  it('POST feliz: 200, limpa cookies, derruba sessão e refresh, publica o aviso e remove arquivos', async () => {
    const { conta } = await contaComHistorico();
    await db.usuario.update({ where: { id: conta.id }, data: { senha: await hashPassword(SENHA) } });
    const cookies = await login(conta.email);

    const r = await chamar('POST', URL, { cookiesExtras: cookies, payload: { confirmacao: '  EXCLUIR MINHA CONTA ' } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ excluida: true, excluidaEm: expect.any(String) });
    const setCookies = cookiesDaResposta(r.headers);
    for (const nome of [env.COOKIE_NAME_ACCESS, env.COOKIE_NAME_REFRESH]) {
      const c = setCookies.find((x) => x.startsWith(`${nome}=`));
      expect(c).toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/i);
    }

    expect((await chamar('GET', '/api/usuarios/me', { cookiesExtras: cookies })).status).toBe(401);
    expect((await chamar('POST', '/api/auth/refresh', { cookiesExtras: cookies })).status).toBe(401);

    const copia = await db.contaExcluida.findUniqueOrThrow({ where: { usuarioId: conta.id } });
    const job = await db.emailJob.findUniqueOrThrow({ where: { dedupeKey: `CONTA_EXCLUIDA:${conta.id}` } });
    expect(await getEmailQueue().getJob(job.id)).toBeTruthy();
    await vi.waitFor(async () => {
      expect((await db.contaExcluida.findUniqueOrThrow({ where: { id: copia.id } })).arquivosRemovidosEm).not.toBeNull();
    });
    expect(apagarAvatares).toHaveBeenCalledWith(conta.id);
  });

  it('duas requisições simultâneas: 200/200 ou 200/401, uma cópia e um aviso', async () => {
    const { conta } = await contaComHistorico();
    const corpo = { confirmacao: 'EXCLUIR MINHA CONTA' };
    const r = await Promise.all([chamar('POST', URL, { usuario: conta, payload: corpo }), chamar('POST', URL, { usuario: conta, payload: corpo })]);
    const status = r.map((x) => x.status).sort();
    expect([[200, 200], [200, 401]]).toContainEqual(status);
    expect(await db.contaExcluida.count({ where: { usuarioId: conta.id } })).toBe(1);
    expect(await db.emailJob.count({ where: { dedupeKey: `CONTA_EXCLUIDA:${conta.id}` } })).toBe(1);
  });

  it('a pessoa volta com o mesmo e-mail, CPF e telefone: conta nova vazia e WhatsApp reativável (RN20, testes 7 e 10)', async () => {
    const { conta } = await contaComHistorico();
    const ev = await criarEvento(conta.id);
    const antiga = await criarInscricao({ pedidoId: null, evento: ev, usuarioId: null, cpf: conta.cpf, email: conta.email, status: 'CONFIRMADA' });
    expect((await chamar('POST', URL, { usuario: conta, payload: { confirmacao: 'EXCLUIR MINHA CONTA' } })).status).toBe(200);

    const identidade = await resolverIdentidadePendente(db, { email: conta.email, cpf: conta.cpf, nome: 'Pessoa' });
    expect(identidade.usuarioPreVinculadoId).toBeNull();

    const nova = await db.usuario.create({ data: {
      nome: 'Pessoa de volta', email: conta.email, cpf: conta.cpf, telefone: conta.telefone, emailVerificado: true,
    }, select: { id: true, tipo: true } });
    expect(await reivindicarInscricoesDoUsuario(nova.id, 'CADASTRO')).toEqual([]);
    expect((await db.inscricao.findUniqueOrThrow({ where: { id: antiga } })).usuarioId).toBe(conta.id);
    for (const n of await Promise.all([
      db.inscricao.count({ where: { OR: [{ usuarioId: nova.id }, { usuarioPreVinculadoId: nova.id }] } }),
      db.pedido.count({ where: { compradorId: nova.id } }),
      db.eventoFavorito.count({ where: { usuarioId: nova.id } }),
      db.notificacao.count({ where: { usuarioId: nova.id } }),
      db.whatsappConsentimento.count({ where: { usuarioId: nova.id, status: 'ATIVO' } }),
      db.adminAccess.count({ where: { usuarioId: nova.id } }),
    ])) expect(n).toBe(0);

    const put = await chamar('PUT', '/api/whatsapp/preferencias', {
      usuario: { id: nova.id, tipo: nova.tipo, cpf: conta.cpf }, payload: { marketing: true, atualizacoesEvento: false },
    });
    expect(put.status).toBe(200);
    const telefone = `55${conta.telefone}`;
    expect((await db.whatsappOptOut.findUnique({ where: { telefone_scopeKey: { telefone, scopeKey: 'CATEGORY:MARKETING' } } }))?.ativo).toBe(false);
    expect(await db.whatsappConsentimento.count({ where: { telefone, categoria: 'MARKETING', status: 'ATIVO' } })).toBe(1);
  });
});
```

- [x] **Step 2:** `INTEG src/modules/usuarios/__tests__/conta-exclusao.routes.integration.test.ts`. Esperado: FAIL com 404 nas rotas novas.
  - Se o `POST /api/auth/login` do ambiente de teste exigir algo além de e-mail e senha (captcha, por exemplo), registre e use a forma de login que os testes de `src/modules/auth/__tests__` já usam para obter o cookie de refresh.

- [x] **Step 3: Implemente** em `usuarios.routes.ts`.
  - Imports:

```ts
import { env } from '../../config/env.js';
import { getClearCookieOptions } from '../auth/cookies.js';
import { invalidarCacheInscricoesUsuario } from '../../services/inscricoes-cache.service.js';
import { emailJobPriority, getEmailQueue } from '../../queues/email.queue.js';
import {
  ContaInativaError, ExclusaoBloqueadaError, confirmacaoExclusaoValida, consultarExclusao, excluirConta,
  type ResultadoExclusao,
} from './conta-exclusao.service.js';
import { removerArquivosContaExcluida } from './conta-excluida-arquivos.service.js';
```

  - Funções de módulo, antes do `export`:

```ts
const exclusaoSchema = z.object({ confirmacao: z.string().max(100) });

/**
 * Spec Exclusão de Conta §10: efeitos externos depois do commit, por melhor esforço.
 * Dono durável se falharem: recovery do email.worker (PENDING) e varredura diária de arquivos.
 */
async function dispararEfeitosPosExclusao(r: ResultadoExclusao): Promise<void> {
  if (r.emailJobId) {
    await getEmailQueue()
      .add('send-email', { emailJobId: r.emailJobId }, { jobId: r.emailJobId, priority: emailJobPriority('CONTA_EXCLUIDA') })
      .catch((erro) => console.error('[ContaExclusao] publicar_email_falhou', { emailJobId: r.emailJobId, erro: String(erro) }));
  }
  if (!r.jaExcluida) {
    void removerArquivosContaExcluida(r.contaExcluidaId).catch((erro) =>
      console.error('[ContaExclusao] remover_arquivos_falhou', { contaExcluidaId: r.contaExcluidaId, erro: String(erro) }));
  }
}
```

  - Rotas, depois das rotas de avatar:

```ts
  // Spec Exclusão de Conta §7: pré-checagem. RN1: sempre a própria conta.
  app.get('/me/exclusao', { preHandler: [authMiddleware] }, async (request, reply) => {
    return reply.send(await consultarExclusao(request.usuario!.id));
  });

  app.post('/me/exclusao', { preHandler: [authMiddleware] }, async (request, reply) => {
    const body = exclusaoSchema.safeParse(request.body ?? {});
    if (!body.success || !confirmacaoExclusaoValida(body.data.confirmacao)) {
      return reply.status(400).send({
        error: 'Digite EXCLUIR MINHA CONTA exatamente como mostrado.', code: 'CONFIRMACAO_INVALIDA', statusCode: 400,
      });
    }
    const usuarioId = request.usuario!.id;
    try {
      const resultado = await excluirConta({
        usuarioId, ip: request.ip ?? null, userAgent: request.headers['user-agent'] ?? null, requestId: String(request.id),
      });
      reply.clearCookie(env.COOKIE_NAME_ACCESS, getClearCookieOptions());
      reply.clearCookie(env.COOKIE_NAME_REFRESH, getClearCookieOptions());
      await Promise.allSettled([cacheService.del(meKey(usuarioId)), invalidarCacheInscricoesUsuario(usuarioId)]);
      await dispararEfeitosPosExclusao(resultado);
      return reply.send({ excluida: true, excluidaEm: resultado.excluidaEm.toISOString() });
    } catch (erro) {
      if (erro instanceof ExclusaoBloqueadaError) {
        return reply.status(409).send({
          error: 'Não é possível excluir a conta agora.', code: 'CONTA_EXCLUSAO_BLOQUEADA', statusCode: 409, bloqueios: erro.bloqueios,
        });
      }
      if (erro instanceof ContaInativaError) {
        return reply.status(401).send({ error: 'Sua sessão expirou. Entre novamente.', code: 'AUTH_REVOKED', statusCode: 401 });
      }
      request.log.error({ err: erro, usuarioId }, 'conta_exclusao_falhou');
      return reply.status(500).send({
        error: 'Não foi possível excluir a conta. Nada foi alterado. Tente novamente.', code: 'CONTA_EXCLUSAO_FALHOU', statusCode: 500,
      });
    }
  });
```

- [x] **Step 4: Rode e veja passar.**
  - `INTEG src/modules/usuarios/__tests__/conta-exclusao.routes.integration.test.ts`. Esperado: 11 casos passando.
  - Regressão: `npx vitest run src/modules/usuarios` e `INTEG src/modules/pedidos/__tests__`.
- [x] **Step 5:** `npx tsc --noEmit`. Esperado: sem erros.
- [x] **Step 6: Verificar diff.** `git diff -- src/modules/usuarios/usuarios.routes.ts`. Só podem aparecer os imports, as duas funções de módulo e as duas rotas. O PUT /me e as rotas de avatar continuam como estavam no working tree.

> Armadilhas:
> - Os cookies só são limpos depois do commit. Num 409 ou 500 a sessão continua válida, e isso é intencional.
> - Não use `config.rateLimit` na rota, porque é ignorado. O limite vem da T13.
> - O 500 não pode vazar a mensagem do erro.
> - O `request.ip` depende do `trustProxy` já configurado. Não leia `x-forwarded-for` direto.

---

## Etapa 7: Frontend

### Task 15: `ExcluirContaDialog`

**Files:**
- Create: `frontEnd/src/app/atleta/perfil/_components/ExcluirContaDialog.tsx`
- Test: `frontEnd/src/app/atleta/perfil/_components/__tests__/ExcluirContaDialog.test.tsx`

Decisões de UI (Spec §12):
- `<dialog>` nativo com `showModal()`, para ter foco preso, inert e Escape sem biblioteca.
- O componente externo devolve `null` quando fechado. Assim o estado reinicia a cada abertura, sem Effect de reset.
- Effects só sincronizam o diálogo nativo e o foco, e buscam a pré-checagem com `AbortController`.
- `fraseCorreta` é derivada no render.
- `useRef` impede POST duplo.
- Classes estáticas em lookup, `rounded-xl` e textos sem travessão.
- Movimento: nenhuma animação nova. O spinner usa `motion-reduce:animate-none`. O custo é desprezível, um modal e uma requisição sob demanda.
- O Tailwind 4 zera a `margin` de todos os elementos, então o `<dialog>` precisa de `m-auto` para centralizar.

- [x] **Step 1: Teste (que vai falhar).**

```tsx
// @vitest-environment happy-dom
import { useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const apiFetch = vi.fn();
vi.mock("@/lib/api", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
const logout = vi.fn();
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ logout }) }));

import ExcluirContaDialog from "../ExcluirContaDialog";

const resposta = (status: number, corpo: unknown) => ({ ok: status < 300, status, json: async () => corpo });
const livre = { podeExcluir: true, bloqueios: [], inscricoesFuturas: 2, fraseConfirmacao: "EXCLUIR MINHA CONTA" };
const ehPost = (c: unknown[]) => (c[1] as RequestInit | undefined)?.method === "POST";
const dialogo = () => document.querySelector("dialog") as HTMLDialogElement;
const escape = () => fireEvent(dialogo(), new Event("cancel", { cancelable: true }));

beforeAll(() => {
  // Polyfill mínimo e guardado, só se o happy-dom não implementar.
  const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  if (typeof proto.showModal !== "function") proto.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  if (typeof proto.close !== "function") proto.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
});
beforeEach(() => { apiFetch.mockReset(); logout.mockReset(); });
afterEach(cleanup);

function Harness() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}>Abrir exclusão</button>
      <ExcluirContaDialog aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}

async function abrir() {
  render(<Harness />);
  const botao = screen.getByRole("button", { name: "Abrir exclusão" });
  botao.focus();
  fireEvent.click(botao);
  return botao;
}

async function digitarFrase(valor = "EXCLUIR MINHA CONTA") {
  fireEvent.change(await screen.findByLabelText("Para confirmar, digite EXCLUIR MINHA CONTA"), { target: { value: valor } });
}

describe("ExcluirContaDialog", () => {
  it("mostra os bloqueios e fecha com Entendi", async () => {
    apiFetch.mockResolvedValueOnce(resposta(200, { podeExcluir: false, inscricoesFuturas: 0, fraseConfirmacao: "EXCLUIR MINHA CONTA",
      bloqueios: [{ codigo: "ULTIMO_ADMIN", mensagem: "Defina outro admin antes de excluir esta conta." }] }));
    await abrir();
    expect(await screen.findByText("Defina outro admin antes de excluir esta conta.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(document.querySelector("dialog")).toBeNull());
  });

  it("avisa sobre as inscrições futuras e só habilita Excluir conta com a frase exata", async () => {
    apiFetch.mockResolvedValueOnce(resposta(200, livre));
    await abrir();
    await digitarFrase("excluir minha conta");
    expect(screen.getByText(/Você tem 2 inscrições confirmadas em corridas futuras/)).toBeTruthy();
    const excluir = screen.getByRole("button", { name: "Excluir conta" }) as HTMLButtonElement;
    expect(excluir.disabled).toBe(true);
    await digitarFrase("  EXCLUIR MINHA CONTA ");
    expect(excluir.disabled).toBe(false);
  });

  it("clique repetido gera um único POST e Escape não fecha durante o envio", async () => {
    let concluir: (v: unknown) => void = () => {};
    apiFetch.mockResolvedValueOnce(resposta(200, livre)).mockImplementationOnce(() => new Promise((r) => { concluir = r; }));
    await abrir();
    await digitarFrase();
    const excluir = screen.getByRole("button", { name: "Excluir conta" });
    fireEvent.click(excluir);
    fireEvent.click(excluir);
    escape();
    expect(apiFetch.mock.calls.filter(ehPost)).toHaveLength(1);
    expect(dialogo()).not.toBeNull();
    concluir(resposta(200, { excluida: true, excluidaEm: "2026-12-10T15:00:00.000Z" }));
    expect(await screen.findByText("Sua conta foi excluída.")).toBeTruthy();
  });

  it("409 no envio volta para os bloqueios", async () => {
    apiFetch.mockResolvedValueOnce(resposta(200, livre)).mockResolvedValueOnce(resposta(409, {
      code: "CONTA_EXCLUSAO_BLOQUEADA", bloqueios: [{ codigo: "PAGAMENTO_EM_ANDAMENTO",
        mensagem: "Aguarde concluir o pagamento em andamento antes de excluir a conta." }] }));
    await abrir();
    await digitarFrase();
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(await screen.findByText("Aguarde concluir o pagamento em andamento antes de excluir a conta.")).toBeTruthy();
  });

  it("400 mostra o erro ligado ao campo, mantém o texto e marca aria-invalid", async () => {
    apiFetch.mockResolvedValueOnce(resposta(200, livre)).mockResolvedValueOnce(resposta(400, { code: "CONFIRMACAO_INVALIDA" }));
    await abrir();
    await digitarFrase();
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    const erro = await screen.findByText("Digite EXCLUIR MINHA CONTA exatamente como mostrado.");
    const campo = screen.getByLabelText("Para confirmar, digite EXCLUIR MINHA CONTA") as HTMLInputElement;
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe(erro.id);
    expect(campo.value).toBe("EXCLUIR MINHA CONTA");
  });

  it.each(["botao", "escape"])("concluída: fechar por %s chama logout", async (via) => {
    apiFetch.mockResolvedValueOnce(resposta(200, livre)).mockResolvedValueOnce(resposta(200, { excluida: true, excluidaEm: "x" }));
    await abrir();
    await digitarFrase();
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await screen.findByText("Sua conta foi excluída.");
    if (via === "botao") fireEvent.click(screen.getByRole("button", { name: "Ir para o início" }));
    else escape();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("o foco volta ao botão que abriu", async () => {
    apiFetch.mockResolvedValueOnce(resposta(200, livre));
    const botao = await abrir();
    await screen.findByLabelText("Para confirmar, digite EXCLUIR MINHA CONTA");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.activeElement).toBe(botao));
  });
});
```

- [x] **Step 2:** `cd ../frontEnd && npx vitest run src/app/atleta/perfil/_components/__tests__/ExcluirContaDialog.test.tsx`. Esperado: FAIL, porque o módulo não existe.

- [x] **Step 3: Implemente (parte 1: tipos e lógica).**

```tsx
// frontEnd/src/app/atleta/perfil/_components/ExcluirContaDialog.tsx
"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, SyntheticEvent } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

const FRASE = "EXCLUIR MINHA CONTA";
const MENSAGEM_FALHA = "Não foi possível excluir a conta. Nada foi alterado. Tente novamente.";
const MENSAGEM_FRASE = "Digite EXCLUIR MINHA CONTA exatamente como mostrado.";

const BOTAO = {
  secundario:
    "inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed7424] focus-visible:ring-offset-2",
  perigo:
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-black text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed7424] focus-visible:ring-offset-2",
} as const;

type Bloqueio = { codigo: string; mensagem: string };
type Estado =
  | { fase: "carregando" }
  | { fase: "erroCarregamento" }
  | { fase: "bloqueado"; bloqueios: Bloqueio[] }
  | { fase: "confirmar"; inscricoesFuturas: number }
  | { fase: "enviando"; inscricoesFuturas: number }
  | { fase: "erroEnvio"; inscricoesFuturas: number; mensagem: string; campoInvalido: boolean }
  | { fase: "concluida" };

function lerBloqueios(valor: unknown): Bloqueio[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((b): b is Bloqueio =>
    typeof b === "object" && b !== null
    && typeof (b as Bloqueio).codigo === "string" && typeof (b as Bloqueio).mensagem === "string");
}

function lerConsulta(corpo: unknown): { bloqueios: Bloqueio[]; inscricoesFuturas: number } | null {
  if (typeof corpo !== "object" || corpo === null) return null;
  const c = corpo as Record<string, unknown>;
  if (typeof c.podeExcluir !== "boolean" || typeof c.inscricoesFuturas !== "number" || !Array.isArray(c.bloqueios)) return null;
  return { bloqueios: lerBloqueios(c.bloqueios), inscricoesFuturas: c.inscricoesFuturas };
}

function textoInscricoesFuturas(n: number): string {
  const inicio = n === 1
    ? "Você tem 1 inscrição confirmada em corrida futura. Ela continua válida"
    : `Você tem ${n} inscrições confirmadas em corridas futuras. Elas continuam válidas`;
  return `${inicio}, e a retirada do kit é feita com documento. O comprovante deixará de aparecer no site.`;
}

type Props = { aberto: boolean; onFechar: () => void };

export default function ExcluirContaDialog({ aberto, onFechar }: Props) {
  if (!aberto) return null;
  return <ConteudoExcluirConta onFechar={onFechar} />;
}

function ConteudoExcluirConta({ onFechar }: { onFechar: () => void }) {
  const { logout } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const campoRef = useRef<HTMLInputElement>(null);
  const enviandoRef = useRef(false);
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });
  const [texto, setTexto] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const idTitulo = useId();
  const idDescricao = useId();
  const idCampo = useId();
  const idErro = useId();

  // Sincroniza com o <dialog> nativo: abre como modal e devolve o foco a quem abriu.
  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      anterior?.focus();
    };
  }, []);

  // Pré-checagem ao abrir (e em "Tentar de novo"); cancelada se o modal fechar antes.
  useEffect(() => {
    const controle = new AbortController();
    apiFetch("/usuarios/me/exclusao", { signal: controle.signal })
      .then(async (res) => {
        const dados = res.ok ? lerConsulta(await res.json().catch(() => null)) : null;
        if (controle.signal.aborted) return;
        if (!dados) setEstado({ fase: "erroCarregamento" });
        else if (dados.bloqueios.length > 0) setEstado({ fase: "bloqueado", bloqueios: dados.bloqueios });
        else setEstado({ fase: "confirmar", inscricoesFuturas: dados.inscricoesFuturas });
      })
      .catch(() => {
        if (!controle.signal.aborted) setEstado({ fase: "erroCarregamento" });
      });
    return () => controle.abort();
  }, [tentativa]);

  // Foco inicial por fase (§12): campo em confirmar; título em carregando, bloqueado, erro e concluída.
  const fase = estado.fase;
  useEffect(() => {
    if (fase === "confirmar") campoRef.current?.focus();
    else if (fase !== "enviando" && fase !== "erroEnvio") tituloRef.current?.focus();
  }, [fase]);

  function fechar() {
    if (estado.fase === "enviando") return;
    if (estado.fase === "concluida") {
      void logout();
      return;
    }
    onFechar();
  }

  function aoCancelar(e: SyntheticEvent<HTMLDialogElement>) {
    e.preventDefault(); // Escape passa pelo estado: bloqueado em "enviando", logout em "concluida".
    fechar();
  }

  function tentarDeNovo() {
    setEstado({ fase: "carregando" });
    setTentativa((t) => t + 1);
  }

  const fraseCorreta = texto.trim() === FRASE;

  async function excluir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (estado.fase !== "confirmar" && estado.fase !== "erroEnvio") return;
    if (!fraseCorreta || enviandoRef.current) return;
    const { inscricoesFuturas } = estado;
    enviandoRef.current = true;
    setEstado({ fase: "enviando", inscricoesFuturas });
    try {
      const res = await apiFetch("/usuarios/me/exclusao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmacao: texto }),
      });
      if (res.ok) {
        setEstado({ fase: "concluida" });
        return;
      }
      const corpo: unknown = await res.json().catch(() => null);
      if (res.status === 409) {
        const bloqueios = lerBloqueios((corpo as { bloqueios?: unknown } | null)?.bloqueios);
        if (bloqueios.length > 0) {
          setEstado({ fase: "bloqueado", bloqueios });
          return;
        }
      }
      const fraseRecusada = res.status === 400;
      setEstado({
        fase: "erroEnvio", inscricoesFuturas,
        mensagem: fraseRecusada ? MENSAGEM_FRASE : MENSAGEM_FALHA, campoInvalido: fraseRecusada,
      });
    } catch {
      setEstado({ fase: "erroEnvio", inscricoesFuturas, mensagem: MENSAGEM_FALHA, campoInvalido: false });
    } finally {
      enviandoRef.current = false;
    }
  }

  // JSX: Step 4.
```

- [x] **Step 4: Implemente (parte 2: render),** no lugar do comentário `// JSX: Step 4.`, dentro de `ConteudoExcluirConta`.

```tsx
  const enviando = estado.fase === "enviando";
  const emFormulario = estado.fase === "confirmar" || estado.fase === "enviando" || estado.fase === "erroEnvio";
  const campoInvalido = estado.fase === "erroEnvio" && estado.campoInvalido;
  const titulo = estado.fase === "concluida" ? "Sua conta foi excluída."
    : estado.fase === "bloqueado" ? "Ainda não é possível excluir a conta" : "Excluir conta";

  return (
    <dialog
      ref={dialogRef}
      onCancel={aoCancelar}
      aria-labelledby={idTitulo}
      aria-describedby={idDescricao}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/60"
    >
      <div className="max-h-[85dvh] overflow-y-auto p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-red-50">
            <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
          </div>
          <h2 id={idTitulo} ref={tituloRef} tabIndex={-1}
            className="min-w-0 break-words pt-1.5 text-lg font-bold text-slate-900 focus:outline-none">
            {titulo}
          </h2>
        </div>

        <div id={idDescricao} aria-live="polite" className="mt-4 space-y-3 break-words text-sm text-slate-600">
          {estado.fase === "carregando" && (
            <p className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Verificando sua conta...
            </p>
          )}
          {estado.fase === "erroCarregamento" && <p>Não foi possível verificar sua conta agora.</p>}
          {estado.fase === "bloqueado" && (
            <>
              <p>Resolva estes itens antes de excluir a conta:</p>
              <ul className="list-disc space-y-1 pl-5">
                {estado.bloqueios.map((b) => <li key={b.codigo}>{b.mensagem}</li>)}
              </ul>
            </>
          )}
          {emFormulario && (
            <>
              <p className="font-semibold text-slate-900">Esta ação é definitiva e não pode ser desfeita.</p>
              <p>Seus dados de cadastro, login e preferências serão apagados.</p>
              <p>Mantemos o histórico de inscrições, pagamentos e aceites pelo prazo exigido por lei.</p>
              {estado.inscricoesFuturas > 0 && <p>{textoInscricoesFuturas(estado.inscricoesFuturas)}</p>}
            </>
          )}
        </div>

        {emFormulario ? (
          <form onSubmit={excluir} noValidate className="mt-5 space-y-3">
            <label htmlFor={idCampo} className="block break-words text-sm font-semibold text-slate-800">
              Para confirmar, digite EXCLUIR MINHA CONTA
            </label>
            <input
              id={idCampo}
              ref={campoRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              disabled={enviando}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="characters"
              aria-invalid={campoInvalido ? true : undefined}
              aria-describedby={campoInvalido ? idErro : undefined}
              className="h-11 w-full min-w-0 rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed7424] disabled:bg-slate-50"
            />
            <div aria-live="polite">
              {estado.fase === "erroEnvio" && (
                <p id={idErro} className="break-words text-sm font-medium text-red-600">{estado.mensagem}</p>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={fechar} disabled={enviando} className={BOTAO.secundario}>Cancelar</button>
              <button type="submit" disabled={!fraseCorreta || enviando} className={BOTAO.perigo}>
                {enviando ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    Excluindo...
                  </>
                ) : "Excluir conta"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {estado.fase === "carregando" && (
              <button type="button" onClick={fechar} className={BOTAO.secundario}>Cancelar</button>
            )}
            {estado.fase === "erroCarregamento" && (
              <>
                <button type="button" onClick={fechar} className={BOTAO.secundario}>Cancelar</button>
                <button type="button" onClick={tentarDeNovo} className={BOTAO.secundario}>Tentar de novo</button>
              </>
            )}
            {estado.fase === "bloqueado" && (
              <button type="button" onClick={fechar} className={BOTAO.secundario}>Entendi</button>
            )}
            {estado.fase === "concluida" && (
              <button type="button" onClick={fechar} className={BOTAO.perigo}>Ir para o início</button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
```

- [x] **Step 5: Rode e veja passar.** `npx vitest run src/app/atleta/perfil/_components/__tests__/ExcluirContaDialog.test.tsx`. Esperado: 8 casos passando.
  - Se o happy-dom não disparar o `onCancel` do React com o `fireEvent` de `cancel`, ajuste só o helper `escape()` do teste, nunca o componente. A versão do happy-dom é a 21.x.
- [x] **Step 6:** `npx eslint src/app/atleta/perfil/_components` e `npx tsc --noEmit`. Esperado: sem erros. Não há `setState` síncrono em Effect: só em callbacks assíncronos e handlers.
- [x] **Step 7: Verificar diff.** `git status --short src/app/atleta/perfil`.

### Task 16: Botões no perfil

**Files:**
- Modify: `frontEnd/src/app/atleta/perfil/page.tsx` (partir do estado atual, que tem "Remover foto" não commitado)
- Test: `frontEnd/src/app/atleta/perfil/__tests__/perfil-excluir-conta.test.tsx`

- [x] **Step 1: Teste (que vai falhar).**

```tsx
// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const apiFetch = vi.fn();
vi.mock("@/lib/api", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", nome: "Ana", email: "ana@example.com" }, setUser: vi.fn(), logout: vi.fn() }),
}));
vi.mock("react-easy-crop", () => ({ default: () => null }));
vi.mock("@/app/loading", () => ({ default: () => <div>carregando</div> }));
vi.mock("next/link", () => ({ default: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a> }));

import PerfilPage from "../page";

const resposta = (status: number, corpo: unknown) => ({ ok: status < 300, status, json: async () => corpo });
const usuario = {
  id: "u1", nome: "Ana", email: "ana@example.com", cpf: "12345678909", telefone: "61999999999",
  dataNascimento: "1990-01-01T00:00:00.000Z", sexo: "F", cep: "70000000", logradouro: "Rua", numero: "1", complemento: null,
  bairro: "Centro", cidade: "Brasília", estado: "DF", equipe: null, pcd: false, tipoPcd: null, newsletter: false,
  criadoEm: "2020-01-01T00:00:00.000Z",
};

beforeAll(() => {
  const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  if (typeof proto.showModal !== "function") proto.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  if (typeof proto.close !== "function") proto.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };
});
afterEach(() => { cleanup(); apiFetch.mockReset(); });

describe("perfil: excluir conta", () => {
  it("o botão não envia o formulário e abre o modal com a pré-checagem", async () => {
    apiFetch.mockImplementation((path: string) => Promise.resolve(path === "/auth/me"
      ? resposta(200, { usuario })
      : resposta(200, { podeExcluir: true, bloqueios: [], inscricoesFuturas: 0, fraseConfirmacao: "EXCLUIR MINHA CONTA" })));
    render(<PerfilPage />);
    const botoes = await screen.findAllByRole("button", { name: "Excluir conta" });
    expect(botoes).toHaveLength(2); // desktop e mobile; a visibilidade é por CSS
    for (const b of botoes) expect(b.getAttribute("type")).toBe("button");
    fireEvent.click(botoes[0]);
    expect(await screen.findByLabelText("Para confirmar, digite EXCLUIR MINHA CONTA")).toBeTruthy();
    expect(apiFetch.mock.calls.some(([p, o]) => p === "/usuarios/me" && (o as RequestInit | undefined)?.method === "PUT")).toBe(false);
    expect(apiFetch.mock.calls.some(([p]) => p === "/usuarios/me/exclusao")).toBe(true);
  });
});
```

- [x] **Step 2:** `npx vitest run src/app/atleta/perfil/__tests__/perfil-excluir-conta.test.tsx`. Esperado: FAIL, porque não há botão "Excluir conta". Se a página quebrar no happy-dom por um import não mockado, acrescente o mock mínimo correspondente e registre.

- [x] **Step 3: Implemente** em `page.tsx`, por âncoras e sem reescrever o arquivo.
  - Import: `import ExcluirContaDialog from "./_components/ExcluirContaDialog";`. Confirme que `Trash2` está no import de `lucide-react`, que hoje vem do "Remover foto". Se não estiver, acrescente.
  - Estado, junto dos outros `useState`: `const [excluirAberto, setExcluirAberto] = useState(false);`
  - Lookup no escopo do módulo:
    ```tsx
    const BOTAO_EXCLUIR_CONTA =
      "inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 font-black text-[13px] tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed7424] focus-visible:ring-offset-2";
    ```
  - Cabeçalho do card "Dados Pessoais" (`page.tsx:398`): troque `flex items-center justify-between gap-4` por `flex flex-wrap items-center justify-between gap-4`.
  - Envolva o Salvar do desktop num contêiner e mantenha o botão idêntico. A única troca no início da `className` é de `hidden sm:inline-flex` para `inline-flex`, porque quem esconde passa a ser o contêiner:
    ```tsx
    <div className="hidden sm:flex gap-2 flex-shrink-0">
      <button type="button" onClick={() => setExcluirAberto(true)} className={BOTAO_EXCLUIR_CONTA}>
        <Trash2 className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
        Excluir conta
      </button>
      {/* botão Salvar existente (type="submit"), com className começando em "inline-flex flex-shrink-0 ..." */}
    </div>
    ```
  - Mobile (`page.tsx:700`): troque `<div className="sm:hidden">` por `<div className="sm:hidden space-y-3">` e acrescente, depois do Salvar:
    ```tsx
    <button type="button" onClick={() => setExcluirAberto(true)} className={`w-full ${BOTAO_EXCLUIR_CONTA}`}>
      <Trash2 className="w-4 h-4" aria-hidden="true" />
      Excluir conta
    </button>
    ```
    A interpolação junta duas strings estáticas completas, e o Tailwind detecta ambas.
  - Logo depois de `</form>`, antes do modal de crop: `<ExcluirContaDialog aberto={excluirAberto} onFechar={() => setExcluirAberto(false)} />`

- [x] **Step 4: Rode e veja passar.**
  - `npx vitest run src/app/atleta/perfil`. Esperado: os dois arquivos passando.
  - `npx vitest run`. Esperado: a suíte inteira do frontend passando.
- [x] **Step 5:** `npm run lint` e `npx tsc --noEmit` em `frontEnd`. Esperado: sem erros novos.
- [x] **Step 6: Verificar diff.** `git diff -- src/app/atleta/perfil/page.tsx`. O "Remover foto" e o resto do trabalho não commitado continuam presentes. Só as âncoras acima mudam.

### Task 17: Verificação manual (frontend)

- [ ] **Step 1:** Com backend e frontend locais rodando, entre com um atleta de teste local e abra `/atleta/perfil`.
- [ ] **Step 2: Teclado.**
  - Tab chega ao "Excluir conta", e Enter abre o modal com o foco no campo.
  - Tab e Shift+Tab ficam presos no modal.
  - Escape fecha o modal e devolve o foco ao botão.
  - Em "Excluindo...", o Escape não fecha. Use o throttling do DevTools para ver esse estado.
- [ ] **Step 3: Larguras de 360, 640 e 768px.**
  - Não há rolagem horizontal na página nem no modal.
  - O cabeçalho do card quebra linha sem estourar entre 640 e 760px.
  - Os botões do modal empilham no mobile.
- [ ] **Step 4: Leitor de tela** (Narrator ou NVDA). O título, os bloqueios e o erro de frase são anunciados.
- [ ] **Step 5: Exclusão real num usuário de teste local.**
  - A navegação vai para `/`.
  - Voltar a `/atleta/perfil` pede login.
  - No banco local, existem `contas_excluidas` e o `EmailJob` `CONTA_EXCLUIDA`.
- [x] **Step 6:** Registre no relatório o que foi verificado e o que não pôde ser. Não chame de "testado" o que não foi executado.

---

## Etapa 8: Opt-in de marketing libera a supressão (D5 confirmado pelo Pedro em 10/12/2026)

### Task 18: Opt-in de marketing no cadastro libera a supressão (RN14)

**Decisão:** o Pedro confirmou que o checkbox "Quero receber novidades e ofertas de corridas por e-mail (opcional)" conta como consentimento explícito. Esse checkbox é trabalho não commitado e vem desmarcado por padrão. Se ele não estiver no working tree na hora da execução, pare e avise, sem recriá-lo.

**Files:**
- Modify: `BackEnd/src/modules/auth/auth.routes.ts`. O ponto é a transação de criação do fluxo de e-mail que grava `newsletter: payload.aceitaMarketing === true`.
- Modify: `BackEnd/src/modules/auth/identity-policy.service.ts`. O ponto é o `tx.usuario.create` do Google que grava `newsletter: input.aceitaMarketing === true`.
- Test: um caso novo no teste de integração do cadastro que já existe em `src/modules/auth/__tests__`. Localize-o com `grep -rln "aceitaMarketing\|/api/auth/cadastro" src/modules/auth/__tests__`.

- [x] **Step 1: Teste (que vai falhar).**
  - Antes do cadastro, chame `suprimirEmailsMarketing(tx, [email], contaExcluidaId)` usando uma `ContaExcluida` de teste.
  - Conclua o cadastro com `aceitaMarketing: true` e verifique que `carregarHashesSuprimidos` não contém o hash e que a linha tem `liberacaoEvidencia = 'cadastro:<id>'`.
  - Num segundo caso, com `aceitaMarketing: false`, a supressão continua.
  - Se houver teste do fluxo Google com perfil, acrescente o caso equivalente.
- [x] **Step 2:** Rode o arquivo com `INTEG`. Esperado: FAIL.
- [x] **Step 3: Implemente.** Em cada criação, dentro da **mesma** transação e logo depois do `create`:
  ```ts
  if (payload.aceitaMarketing === true) {
    await liberarSupressaoEmailMarketing(tx, created.email, `cadastro:${created.id}`);
  }
  ```
  - No fluxo Google, use `input` e o nome local da conta criada.
  - O import vem de `../../services/supressao-marketing.service.js`.
  - O `newsletter` salvo pelo perfil **não** libera (RN14).
- [x] **Step 4:** Rode de novo e veja passar. Rode também `INTEG src/modules/auth/__tests__/identity-flows.integration.test.ts`.
- [x] **Step 5: Verificar diff.** `git diff -- src/modules/auth/auth.routes.ts src/modules/auth/identity-policy.service.ts`. O trabalho do opt-in continua intacto, com só as chamadas novas acrescentadas.

---

## Etapa 9: Verificação final

### Task 19: Suítes, tipos, privilégios e passagem

- [x] **Step 1: Backend unit.** `npx vitest run`. Esperado: tudo passando.
- [x] **Step 2: Backend integração.** `npm run test:docker:migrate` e depois `npm run test:docker:integration`. Esperado: tudo passando, inclusive as suítes de participante-conta, auth, pedidos e email worker.
- [x] **Step 3: Tipos.** `npx tsc --noEmit` no `BackEnd` e no `frontEnd`. Esperado: sem erros.
- [ ] **Step 4: Frontend.** `npx vitest run` e `npm run lint`. Esperado: tudo passando.
- [x] **Step 5: Banco local.**
  - `npm run db:status`. Esperado: em dia.
  - `npm run db:verify-privileges -- --expect=schema`. Esperado: sem falhas em `tabelas`.
  - Nada em produção. Na passagem, avise o Pedro de que:
    - o deploy exige `db:deploy:production` com as duas migrations, executado por ele;
    - o `db:verify-privileges:production` passa a exigir a **ausência** de DELETE nas duas tabelas de resguardo.
- [x] **Step 6: Varredura.**
  - Nenhum travessão nas linhas acrescentadas de UI ou e-mail: `git diff -U0 | grep "^+" | grep -n "—"` deve vir vazio. Repita para os arquivos novos com `grep -rn "—" <arquivo>`.
  - Nenhum `console.*` com CPF, e-mail ou telefone nos arquivos novos.
- [x] **Step 7: Revisão do diff completo.** `git status --short` e `git diff --stat`.
  - Confira que nenhum arquivo do trabalho paralelo perdeu mudanças: `avatar.service.ts`, `retencao-acesso.service.ts`, as migrations de `tipos_inscricao`, `cadastro/page.tsx`, os documentos legais, o "Remover foto" e o opt-in.
  - **Sem commit e sem staging.**
- [x] **Step 8: Nota de passagem ao Pedro**, sem executar nada:
  - **P1:** aplicar o contrato da §11 nos scripts de `BackEnd/.email-campaigns` e no `update-master-audience.ts`. Use `carregarHashesSuprimidos` ou a expressão SQL documentada no cabeçalho de `supressao-marketing.service.ts`.
  - **P2** fica fechada pela T18. **P3 a P5** continuam pendentes.

---

## Self-review: cobertura da Spec

| Spec | Tarefa(s) |
|---|---|
| RN1 (só a própria conta) | T14: as rotas não recebem id e usam `request.usuario.id` |
| RN2 (frase) | T6 (unit), T14 (400), T15 |
| RN3 (irreversível) | Não existe rota de restauração. Na T7, a chamada idempotente não restaura |
| RN4 (efeito imediato) | T7, T14 (401 na sessão e no refresh) |
| RN5, RN6, C1 | T6, T8, T14 (409) |
| RN7 | T7 |
| RN8 | T7 (a inscrição segue CONFIRMADA e ligada a U), T10 (o reembolso é entregue) |
| RN9 | Sem código: o chamado não bloqueia, e as respostas caem na RN17 |
| RN10 | T1 (CHECK), T7 |
| RN11 | T7 |
| RN12 | T1 (sem DELETE, D2), T7 (`retencaoAte`) |
| RN13 | T3, T4, T7 |
| RN14 | T3 (`liberar`), T14 (o PUT do WhatsApp reativa), T18 (opt-in do cadastro) |
| RN15 (a) e (b), C2 | T5, T7, T14 |
| RN16 | T7, T9, T10, T14 (publicação na fila) |
| RN17 | T9 (`enviar()`, D3), T10 |
| RN18, C3 | T11, T12, T14 (disparo pós-commit). A `ComprovacaoMeia` e seus campos não são alterados |
| RN19 | T7 |
| RN20 | T14 (volta com o mesmo e-mail, CPF e telefone) |
| RN21, RN22 | T12 (verifica o existente, D1) |
| §7 contratos | T14 |
| §8 ordem | T7 (anexar, ler, …, e-mail) |
| §9 concorrência | T8, T14 |
| §10 pós-commit | T11, T12, T14 |
| §11 supressão | T3, e a nota P1 na T19 |
| §12 frontend | T15, T16, T17 |
| §14 testes | Ver abaixo |
| §15 critérios | Ver abaixo |

Testes da §14, por tarefa:

| Teste | Tarefa(s) |
|---|---|
| 1 | T1, T7 |
| 2 | T14 |
| 3 | T14 |
| 4 | T6, T14 |
| 5 | T6, T8 |
| 6 | T7, T10 (D4) |
| 7 | T14 |
| 8 | T5, T7 |
| 9 | T3 |
| 10 | T7, T14 |
| 11 | T7 |
| 12 | T7 |
| 13 | T8, T14 |
| 14 | T10 |
| 15 | T11 |
| 16 | T12 |
| Frontend | T15, T16 |
| Manual | T17 |

Critérios da §15, por tarefa:

| Critério | Tarefa(s) |
|---|---|
| 1 | T7, T14 |
| 2 | T6, T14 |
| 3 | T7 |
| 4 | T5, T14 |
| 5 | T3, T9, T10 |
| 6 | T11 |
| 7 | T12 |
| 8 | T1 |

**Consistência de nomes.** Os nomes abaixo são os mesmos em todas as tarefas:
- `excluirConta(ctx)` e `consultarExclusao(usuarioId)`;
- `listarBloqueiosExclusao(db, { id, tipo })` e `contarInscricoesFuturas(db, usuarioId, agora?)`;
- `ExclusaoBloqueadaError.bloqueios`, `ContaInativaError` e `ResultadoExclusao { excluidaEm, contaExcluidaId, emailJobId, jaExcluida }`;
- `anexarInscricoesSemDonoAContaExcluida(tx, { id, cpf, email })` e `revogarConsentimentosWhatsappComCliente(client, input)`;
- `suprimirEmailsMarketing(tx, emails, contaExcluidaId)` e `liberarSupressaoEmailMarketing(tx, email, evidencia)`;
- `removerArquivosContaExcluida(id)` e `limparArquivosContasExcluidas(limite)`;
- `sendContaExcluidaEmail(to, excluidaEmIso, emailJobId)`, `ehEmailDeContaExcluida` e `emailSentinelaContaExcluida`.

**Placeholders.**
- O código de toda tarefa está completo.
- Dois pontos dependem de leitura no momento da execução, ambos com critério explícito:
  - o nome local da conta criada no fluxo Google da T18;
  - o arquivo de teste do cadastro da T18.
- Os pontos em que o Implementador deve parar e acionar o Arquiteto estão marcados nas T7 e T8.

## Adendo de execução após revisão da Etapa 2 (10/12/2026)

Origem: revisão independente e desenho do Arquiteto. Estes passos complementam T1/T5/T7/T8/T11 e prevalecem sobre snippets conflitantes. Etapa 2 original passou em 115 testes unitários e 20 de integração, com typecheck aprovado pelo Implementador e pelo Revisor. A integração final depende dos ajustes abaixo. Sem commits, staging, produção ou reescrita das migrations existentes.

### A5. Conjunto efetivo e resguardo de inscrições em colisão

- [x] T1 adicional: adicionar `inscricoesEmResguardoIds String[] @default([])` a ContaExcluida, com coluna `inscricoes_em_resguardo_ids`, em migration aditiva posterior às duas migrations da exclusão. Aplicar apenas local/teste, gerar cliente e verificar schema/privilégios existentes.
- [x] T5 adicional: centralizar seleção de candidatas em participante-conta.service.ts usando `regra()` e classificar colisão via `semOutraAtivaDaConta`. Passar a mesma seleção ao vínculo; aplicar UPDATE apenas nas compatíveis e conferir IDs efetivamente atualizados. Preservar API de anexação já criada quando possível.
- [x] T7 adicional: reunir inscrições de U e IDs de candidatas com colisão para RN12/RN13, deduplicar por ID e persistir os colididos em `inscricoesEmResguardoIds` na cópia, na mesma transação. Manter as duas inscrições e os índices únicos.
- [x] T11 adicional: selecionar arquivos de inscrições com usuarioId=U OU ID em inscricoesEmResguardoIds E usuarioId nulo. O retry diário usa a seleção persistida. Não apagar arquivos cujo titular atual seja outra conta.
- [x] Integração adicional: colisão com dois CPFs, ambos os registros preservados, candidata protegida no recadastro, retenção considerando data do evento, descarte de Meta, supressão e limpeza com retentativa. O e-mail da candidata casa com o da conta, portanto o hash pode deduplicar.

### A6. Preferências WhatsApp serializadas com exclusão (Etapa 3/T8)

- [x] Alterar BackEnd/src/modules/whatsapp/whatsapp-preferences.routes.ts: após validar body, usar identityTransaction; primeira operação lockAccount(tx, request.usuario.id), seguida de releitura id/status/authVersion/telefone no primário. Usar assertAuthVersion({sub: request.usuario.id, av: request.usuario.authVersion}, usuarioRelido). Status não ATIVO ou sessão revogada recebe 401 AUTH_REVOKED. Preservar os contratos de sucesso e telefone inválido.
- [x] Executar todas as escritas de opt-outs e consentimentos das duas categorias pelo mesmo tx, reutilizando registrarConsentimentoWhatsappComCliente e revogarConsentimentosWhatsappComCliente. Não chamar o wrapper que abre outra transação.
- [x] Teste com banco real: coordenar PUT após autenticação e antes da trava com exclusão commitada; liberar PUT e exigir 401, opt-out de MARKETING ativo e nenhum consentimento ativo ou evento novo criado pelo PUT. Cobrir também PUT primeiro e exclusão depois, que revoga os consentimentos. Preservar cenário de conta nova da T14.

### A7. Bloqueios de candidatas sem dono: decisão de negócio pendente

Foi solicitada confirmação ao Pedro para incluir candidatas RN15(a), inclusive colisões em resguardo, nos bloqueios existentes de reembolso/cancelamento e comprovante de meia em análise. Não implementar este delta antes da resposta. A redação e os testes serão incorporados após a decisão. T6/T7 dependem desta confirmação; T9 e T18 podem avançar independentemente.
### A8. Aceite legal autenticado também serializa (Etapa 3/T8)

- [x] Em legal-document.service.ts, wrapper autenticado de acceptCurrentTerms recebe id/authVersion e usa identityTransaction + lockAccount + assertAuthVersion antes de acceptCurrentTermsWithClient. Preservar helper transacional do cadastro e demais chamadores; conferir os usos antes de alterar assinatura.
- [x] Em legal.routes.ts, passar contexto autenticado e preservar resposta 401, sem reempacotar como erro genérico.
- [x] Teste coordenado com aceite existente PENDENTE: requisição antiga autenticada para antes da trava, exclusão conclui, requisição prossegue e recebe 401, sem alterar aceite nem criar consentimento/evento operacional. Cobrir também a ordem inversa para provar que a exclusão revoga o consentimento.

Precisão dos testes A5: no caso colidido, data do evento e hash de e-mail coincidem com dados já considerados e não discriminam a correção. Exigir ID em resguardo, Meta do sourceId específico DEAD, remoção/retry do arquivo da candidata, arquivo de terceiro preservado e nenhuma recuperação na conta nova. Usar candidata anexável em evento separado para provar ampliação de retencaoAte.
### A9. Complemento da T9 (RN16/RN17)

- [x] Em BackEnd/src/services/email.service.ts, acrescentar replyTo opcional a OpcoesEnvio, encaminhar ao SDK quando informado e preencher contapassos@gmail.com apenas em sendContaExcluidaEmail. Preservar EMAIL_FROM e chave de idempotência.
- [x] Em email-conta-excluida.test.ts, verificar replyTo, remetente e chave no payload do aviso e ausência de replyTo em envio comum. Preservar teste sem chamada ao provedor para sentinela e teste T10 SENT/providerId nulo. Manter enum de status existente. Entrega real e monitoramento da caixa não foram verificados.
### A10. RN5: aprovação do Pedro registrada em 10/12/2026 (substitui pendência A7)

Resposta explícita: "Sim, aplicar os mesmos bloqueios (recomendado)".

- [x] T6/T7: GET e POST usam a mesma seleção prévia de candidatas RN15(a), inclusive colisões em resguardo; POST calcula sob lock antes de qualquer vínculo e reaproveita a seleção na transação. Incluir esses IDs nos predicados existentes de PaymentOperation REFUND/CANCEL e comprovante indeciso.
- [x] Integração: candidata sem dono com comprovante indeciso enviado por outro comprador e candidata com reembolso em andamento. GET apresenta e POST devolve o mesmo código de bloqueio, com linhas, arquivos e conta intactos. Resolver cada pendência libera a exclusão.

A execução de T6/T7 e das demais dependências está liberada. Não permanece confirmação de negócio pendente neste ponto.
Esclarecimento técnico A10 (Arquiteto): os reembolsos em aberto incluem PaymentOperation ligada ao pagamento do pedido que contém uma candidata, mesmo com comprador diferente, além do pagamento direto da inscrição e da troca de kit. O serviço de reembolso usa o pagamento do pedido como fallback; PaymentOperation não tem inscrição-alvo estruturada. Usar relações pedido.inscricoes, não interpretar idempotencyKey. Uma operação parcial da cobrança compartilhada também pode bloquear; pedidos sem candidata ficam fora desta ampliação.
### A11. T8: conflito Serializable em SQL bruto (Arquiteto, 10/12/2026)

A segunda transação pode falhar no SELECT FOR UPDATE com SQLSTATE 40001 encapsulado pelo Prisma em P2010. Esclarecimento técnico da retentativa já aprovada na Spec §9.

- [x] Em identityTransaction (account-security.service.ts), repetir a transação inteira também quando code=P2010 e meta.code='40001'. Preservar Serializable, lock e máximo de três tentativas totais, além do tratamento existente P2034/P2002. Propagar erro original ao esgotar 40001 e imediatamente para outros P2010.
- [x] Testar helper: 40001 seguido de sucesso, três falhas40001, P2010 com outro SQLSTATE. Executar três vezes integração de concorrência: mesma conta gera uma exclusão efetiva, uma idempotente e um único aviso/resguardo/auditoria. Rodar suíte pertinente de identidade.
### A12. T6: reembolso em pedido de outro comprador (RN5 existente)

- [x] O predicado de inscrição relevante para reembolso é inscricaoDaPessoa(U) OU ID da seleção de candidatas A10. Reutilizar em pagamento.inscricao e pagamento.pedido.inscricoes.some, preservando pedido com comprador U e troca. Inscrição vinculada ou pré-vinculada a U pode ser reembolsada pelo pagamento do pedido de terceiro.
- [x] Teste banco com pagamento só pedidoId: REFUND/CANCEL aberto bloqueia, SETTLED libera e outro pedido do mesmo comprador sem inscrição relevante não bloqueia. Sem mudança de regra de negócio; correção do predicado técnico T6 original.
### A13. Protocolo de perfil/avatar e exclusão (Arquiteto, T11/T12/T14)

Os passos seguintes substituem a restrição anterior de não alterar PUT /me e rotas de avatar, somente para manter as invariantes da exclusão. Preservar comportamento e alterações visuais preexistentes.

- [x] Migration aditiva/schema: model AvatarUploadPendente mapeado avatar_uploads_pendentes; chaveR2 String @id (coluna chave_r2), usuarioId String FK Restrict Usuario, multipartId String? (multipart_id), expiraEm DateTime (expira_em), expurgoLeaseAte DateTime? (expurgo_lease_ate); índices usuarioId e [expiraEm,chaveR2]. Grant SELECT/INSERT/UPDATE/DELETE e RLS operacional, diferentemente das tabelas de resguardo. Adicionar relação no Usuario. Só migrate local/teste e prisma generate.
- [x] avatar-upload.service.ts coordena enviarAvatarDaConta({usuarioId,authVersion,corpo}) e limparUploadsAvatarPendentes({limite,usuarioId?}). avatar.service.ts preserva preparo da imagem e expõe primitivas multipart e remoção exata; manter compatibilidade de chamadores existentes. Cada chave usa UUID de uso único. Reserva 2min, timeout cancelável R2 15s por operação, lease de expurgo 2min. Prazos administram trabalho; confirmação NoSuchUpload garante ausência de commit tardio.
- [x] POST avatar: preparar imagem; tx1 lockAccount/reler/assertAuthVersion/reservar; CreateMultipartUpload fora tx; tx2 lock/reler/validar reserva ainda vigente sem claim e persistir multipartId; somente depois autorizar UploadPart1 e CompleteMultipartUpload fora tx; tx3 lock/reler/assert/reserva vigente para mesmo ID sem claim, publicar URL e consumir reserva atomicamente. Rejeição de sessão é 401. Erro antes da publicação antecipa expiraEm e mantém registro para expurgo. Create cujo ID nunca foi registrado não autoriza UploadPart/Complete; sessão vazia expira no R2. Preservar limite/tipo de imagem atuais.
- [x] Expurgo: buscar vencidas e reivindicar por updateMany condicional com lease nula/vencida. Guardar valor da lease para finalizar condicionalmente. Com multipartId, AbortMultipartUpload e confirmar ListParts 404 NoSuchUpload; somente então DeleteObject exato e remover reserva com claim. Erro/ambiguidade mantém registro. Sem multipartId, nenhum envio de parte pode ter sido autorizado: limpar chave exata se pertinente e retirar registro vencido. Não interpretar 404 de HeadObject como cancelamento. Respostas parciais DeleteObjects com erros não contam como sucesso.
- [x] T7 antecipa vencimento das reservas da conta dentro da transação de exclusão. T11 executa expurgo por U e só marca arquivosRemovidosEm se não restar reserva, depois de varrer prefixo e comprovantes. T12 chama expurgo também de contas ativas para tentativas abandonadas antes da varredura de excluídas.
- [x] PUT perfil: mutações/sincronização/auditoria em identityTransaction após lockAccount + releitura status/authVersion + assertAuthVersion; cache após commit e 401 preservado no catch. DELETE avatar valida da mesma forma e captura URL antiga sob lock. Troca/remoção usam somente chave anterior exata pertencente ao prefixo de U, nunca varredura que possa apagar uma foto nova concorrente. Preservar contrato das rotas e Remover foto.
- [x] POST exclusão: passar authVersion autenticada ao serviço e comparar sob lock no ramo ATIVO antes dos efeitos. Preservar ramo EXCLUIDO primeiro para idempotência. Teste versão revogada com conta ainda ATIVA entre auth/lock:401 sem efeitos.
- [x] Testes coordenados em banco real e storage mockado: PUT atrasado401 sem repor dados da conta/inscrição; POST pausado antes da reserva401 com R2 intocado; POST após reserva/Put antes de publicar, exclusão vence401, avatar nulo, limpeza aguarda reserva e retry limpa chave. Simular crashes entre Create/persistência, persistência/Complete e Complete/publicação; falha de Delete mantém pendência. Exigir confirmação NoSuchUpload antes de declarar limpeza. Cobrir dois uploads simultâneos e upload vs DELETE, URL final quando presente deve apontar a objeto existente. Rodar regressões avatar/usuários/identidade.

O A13 é correção técnica para invariantes aprovadas, sem alterar os requisitos de negócio. A implementação das primitivas é validada por testes de fronteira; execução real contra R2 deve ser relatada separadamente.
### A14. T10: leitura após claim no primário

- [x] No processor de email, leitura após claim PENDING→PROCESSING usa dbPrimary().emailJob.findUnique. A leitura padrão pode ir à réplica sem o job recém-criado.
- [x] Teste réplica retornando nulo/primário entregando CONTA_EXCLUIDA: provedor chamado uma vez e job SENT com providerId. Manter testes aviso/reembolso/sentinela/resumo.

Limitação compartilhada preexistente: PROCESSING de processo interrompido é recuperado no boot de server/worker, não pelo recovery periódico PENDING. Não resetar por idade sem lease/propriedade de claim nesta entrega, pois pode disputar envio vivo; timeout Promise.race não cancela provedor. Correção A14 elimina o lag de réplica no processo saudável.
Esclarecimento A13 de concorrência: não há promessa de sucesso dos dois uploads simultâneos. Teste allSettled exige pelo menos uma publicação; só aceita rejeição por conflito de serialização esgotado P2010/meta.code40001 ou P2034. URL final corresponde a publicação bem-sucedida e objeto existente, preservado pelo expurgo; uploads usam chaves distintas. Após reserva, rejeitado mantém a reserva e expurgo remove somente sua chave. Exercitar também conflito esgotado/recovery determinístico sem depender de acertar janela. Preservar três tentativas. Na rota T14, traduzir conflito esgotado do upload para 409 AVATAR_UPLOAD_CONFLICT com mensagem para tentar novamente; preservar401 de sessão revogada e não mascarar outros erros.
### A15. Expurgo com rotação de tentativas (T11/T12/A13)

- [x] Adicionar ContaExcluida.arquivosUltimaTentativaEm DateTime? @map("arquivos_ultima_tentativa_em") por migration aditiva, somente local/teste.
- [x] Antes de qualquer expurgo de reserva/storage de conta existente pendente, removerArquivosContaExcluida grava now no primário por updateMany id+arquivosRemovidosEm:null. Se count0, reler conclusão e não voltar ao storage de conta já concluída. Catch registra diagnóstico somente por updateMany id+arquivosRemovidosEm:null.
- [x] Sweep ordena arquivosUltimaTentativaEm ASC NULLS FIRST, excluidaEm ASC, id ASC. Reservas mantêm elegibilidade/claim e ordenam expurgoLeaseAte ASC NULLS FIRST, expiraEm ASC, chaveR2 ASC; lease expirada é histórico de última reivindicação e não é zerada após falha.
- [x] Testes limite2 com três falhas persistentes antigas e uma nova saudável: primeiro lote consome duas falhas; segundo alcança saudável em vez de repetir antigas. Reservas: vencer as leases antigas antes do segundo sweep, provando que eram elegíveis e não foram evitadas apenas pela lease. Testar erro tardio concorrente preservando arquivosRemovidosEm e diagnósticoNULL de outra execução concluída.

Precisão D1/A3/RN22: o critério OR(expiresEm antigo, revokedAt antigo), já aprovado e preservado, não é matematicamente equivalente a AND(expiresEm antigo, lastUsedAt antigo). A aprovação A3 é a definição executada; os trechos anteriores que afirmam equivalência são imprecisos. Nenhuma mudança no serviço de retenção faz parte desta correção. O sweep não promete SLA sob chegadas acima da capacidade do lote.
### A16. Comprovações preservadas após reembolso/cancelamento (RN18/RN21, T7/T11/T12)

- [x] Em meia-entrada-cleanup.service.ts, compartilhar regra nas duas seleções e mutação final: protegida se titular atual statusEXCLUIDO OU usuarioIdNULL e ID da inscrição consta em ContaExcluida.inscricoesEmResguardoIds. Nunca usar enviadoPorId como titular. Candidata terminal protegida só entra no lote se possui arquivos; aplicar antes de take.
- [x] Após sucesso de R2 estrito, reavaliar proteção/status no primário sob lock curto da linha ComprovacaoMeia no bloco final de banco. Se protegida, apagar somente filhos IDs/chaves confirmados e preservar todos metadados do pai; só contar sucesso quando houve arquivo limpo. Se não protegida/descartável, preservar DELETE legado do pai. Falha storage preserva filhos.
- [x] T7 adquire o mesmo lock de ComprovacaoMeia em IDs ordenados após selecionar candidatas e antes dos bloqueios/anexação; incluir comprovações de inscrições da conta e candidatas. Efeitos R2 sempre fora de transação. Se exclusão vence lock, cleaner relê e preserva; se cleaner vence com inscrição terminal/conta ativa, aplica regra legada antes do resguardo. Pode usar SQL parametrizado com predicado compartilhado pois Prisma não possui relação da inscrição com o array de resguardo.
- [x] Banco real e storage mock: direta e resguardo, comprovação decidida de inscrição CONFIRMADA, excluir conta, mudar REEMBOLSADA/CANCELADA, parametrizar ambos limpadores, metadados pai preservados e só filhos removidos. Falha R2 mantém filhos, conta ativa ainda apaga pai. Lote limite2 com protegidas vazias antigas antes de descartável avança. Testar corrida cleaner vs exclusão na trava comum. Anonimização dos metadados após retenção continua P3 fora desta entrega.
Precisão de execução T14: a prova de revogação da sessão usa GET /api/auth/me (endpoint autenticado real consumido pelo frontend), além do refresh. O snippet anterior com GET /api/usuarios/me apontava para stub preexistente501 sem autenticação; a asserção foi corrigida, sem implementar esse stub fora do escopo.
### A17. T14: resposta independente dos efeitos pós-commit

- [x] Após commit, limpar cookies na resposta e disparar independentemente invalidação do perfil, invalidação de inscrições, publicação do EmailJob quando houver ID e limpeza de arquivos na primeira exclusão. Cada efeito trata throws síncronos e rejeições. POST devolve200 sem aguardar Redis/fila/R2. Não encadear início do storage à conclusão de cache/fila. TTL/leitura do primário, outbox/recovery e expurgo diário permanecem donos das garantias.
- [x] Teste promises diferidas para ambos caches e Queue.add: 200/cookies e storage iniciado enquanto todas permanecem pendentes. No teste de fila real, usar vi.waitFor para presença do job, fora do contrato da resposta. Preservar casos de falhas síncronas e PENDING/arquivos pendentes.
Precisão de passagem T19: após os ajustes técnicos, a entrega inclui CINCO migrations relacionadas à exclusão, não somente as duas fundações citadas no texto original: 20261219100000_exclusao_conta_enums, 20261219101000_exclusao_conta, 20261219102000_exclusao_conta_resguardo, 20261219103000_avatar_uploads_pendentes, 20261219104000_exclusao_conta_tentativa_arquivos. Somente local/teste foram autorizados nesta execução; o Pedro executa db:deploy:production e verificação de privilégios em produção. Confirmar nomes reais no relatório final, sem renomear migrations.
### A18. T15/T16: foco, resultado de transporte e conclusão local

- [x] PerfilPage guarda o botão invocador HTMLButtonElement|null obtido de event.currentTarget em ambos gatilhos; abertura é derivada. Dialog recebe invocador e, ao fechar dialog nativo, restaura foco ao invocador conectado. Confirmar foca campo; demais fases, inclusive enviando/erroEnvio, focam h2 tabIndex=-1. Região aria-live=polite permanece montada e anuncia Excluindo... e erros.
- [x] Sucesso exige HTTP200 e excluida:true. Texto "Não foi possível excluir a conta. Nada foi alterado. Tente novamente." somente para HTTP500 com codeCONTA_EXCLUSAO_FALHOU. Rede/5xx sem contrato/outra resposta ambígua: "Não foi possível confirmar se a conta foi excluída. Tente novamente.". Preservar frase e nova tentativa.
- [x] Em concluida, botão/Escape chama uma única vez logout({sessaoJaEncerrada:true}). AuthContext pula POST/auth/logout somente nessa opção e limpa refresh/cache/usuário e navega/. Reutilizar setUserDirect(null), incrementando fetchVersion antes da limpeza. Verificar versão também dentro aplicarUsuario após res.json assíncrono. Demais logout preservam POST antes da limpeza.
- [x] Testar clique com outro elemento focado em ambos gatilhos; POST diferido prova foco e live; 500 contratual/5xx sem contrato/rede separadamente. AuthProvider real com logout HTTP travado não chamado, estado/cache limpos, navegação e fetchMe antigo com headers recebidos/JSON atrasado não repopula estado. Preservar prevenção clique duplo e repetição de fechamento após sucesso.

Proveniência visual: a implementação original usou contorno aprovado. Após a entrega T15/T16 outra frente alterou botão sólido, feedback de salvamento, scroll e sombras no perfil; os snapshots do Implementador distinguem essas alterações. Preservar o estado visual paralelo atual, sem atribuir sua aprovação a esta revisão e sem revertê-lo para ajustar o diff desta funcionalidade. A18 trata apenas dos achados funcionais/acessíveis acima.
### A19. Navegação única após exclusão confirmada

- [x] AuthProvider é único dono de push('/') após exclusão. No ramo logout({sessaoJaEncerrada:true}), publicar saindoAposExcluirConta no contexto na mesma atualização que limpa usuário/cache e então navegar/. AtletaLayout não renderiza filhos protegidos e suprime redirect/login enquanto sinal ativo. Limpar sinal ao estabelecer sessão válida e após confirmar saída da área /atleta via pathname, permitindo futura visita anônima normal. Logout comum/expiração/anônimo mantêm fluxo anterior.
- [x] Teste AuthProvider+AtletaLayout+Dialog reais com pathname ainda/atleta/perfil e navegação/pendente: somente push('/'), nenhum/login e nenhumfilhoprotegido. Após saída confirmada, novo acesso anônimo/atleta volta a/login.
### A20. Ciclo de exclusão e expiração concorrente (complementa A19)

Origem: revisão final reproduziu POST200 → confirmação visível → polling real do sino401/refresh401 → /login sem fechamento. Também há respostas antigas de perfil e apiFetch com redirect padrão. O ciclo abaixo só protege a tentativa explícita de exclusão, preservando a revogação real.

- [x] AuthProvider possui fase privada inativa|enviando|confirmada|saindo com ref síncrona; expõe exclusaoContaEmCurso derivado e saindoAposExcluirConta derivado de saindo. iniciarExclusaoConta():boolean inicia uma tentativa síncrona imediatamente antes do POST, invalida fetchMe anterior; resolverExclusaoConta(confirmada:boolean):void é chamado uma vez em finally após validar resposta/definir estado. false volta inativa sem restaurar usuário; true limpa usuário/cache/refresh/invalida refetch sem navegar. fetchMe não inicia durante enviando/confirmada. Fechar sucesso chama logout local uma vez e Provider navega/uma vez.
- [x] SESSION_EXPIRED_EVENT emitido por api.ts é cancelável; retorno de dispatchEvent só condiciona redirect hard. Provider SEMPRE aplica expiração real e limpa usuário/cache/fetchVersion, mas preventDefault apenas durante cicloativo. Fora dele, redirecionamento padrão e redirectOnAuthFailure permanecem. Expiração durante falha/abandono volta à guarda normal quando ciclo se encerra; não restaurar sessão por falha do POST.
- [x] AtletaLayout passa a ser dono do invocador e mantém Dialog como irmão estável da região protegida inclusive no Loading (fragmento/posição estáveis). Dialog exporta contexto local+useAbrirExcluirConta com assinatura (invocador:HTMLButtonElement)=>void; Layout fornece a abertura, Perfil usa ambos gatilhos e remove montagem/estado local anteriores. Não usar portal cujo owner é Perfil, pois a guarda desmontaria o dono. Ocultar filhos protegidos em confirmada/saindo e em !user durante enviando; suprimir/login somente durante ciclo. Não armazenar DOM no AuthContext.
- [x] Atualizações assíncronas de perfil não são novo login. Adicionar opção de setUser somenteSessaoExistente (ou callback equivalente) exigindo usuário vigente de mesmoID, ciclo inativo e versão/ref válida. Usar nos três pontos setAuthUser do perfil (salvar/upload/remover). Novo login mantém estabelecimento de sessão e reset do ciclo. Evitar resposta antiga repor usuário após exclusão.
- [x] Teste Provider+Layout+Dialog+Sino+apiFetch reais: após200 e antes fechar, polling401/refresh401 limpa sessão mas mantém somente confirmação/Loading, sem/login; botão/Escape gera único/. Durante POST pendente, outra chamada apiFetch defaulttrue401 não causa hardredirect; se POSTfalha, volta guarda anônima normal. Cobrir 400/409/500/rede encerrando ciclo sem esconder revogação; JSONfetchMe e respostas PUT/avatar antigas não repõem usuário; login novo e visita anônima futura preservados. Nada de operação R2/Resend real.
Precisão A20 de ciclo e testes: com POST200 cujo json() está diferido, emitir expiração durante enviando, exigir cache limpo/filhos ausentes/sem pushlogin e mesmo diálogo ao confirmar depois. Repetir evento na confirmação e testar botão/Escape separados com único/ e pathnamependente. Ao fechar concluída, chamar onFechar/limpar invocador para retirar overlay mesmo se navegação demora. Se abandonar o perfil, resetar invocador/fase sem transportar modal a outra rota; saindo permanece protegida até sair da área/atleta. Usar identidade/token de tentativa para ignorar resposta tardia de tentativa abandonada. Parametrizar falhas400/409/500/rede e expiração+falha devolvendo guarda normal; apiFetch real defaulttrue preserva redirecionamento normal fora do ciclo.
Refino final A20 (prevalece sobre assinaturas anteriores): iniciarExclusaoConta():number|null devolve identidade da tentativa; resolverExclusaoConta(tentativa,confirmada) só atua para identidade vigente. Cancelamento ao abandonar perfil invalida somente a tentativa desse modal em enviando/confirmada; saindo mantém A19. Expiração durante POST limpa usuário mas não invalida a tentativa, permitindo receber seu200. Login novo invalida identidade anterior. Para Perfil, callback atualizarUsuarioDaSessao (ou opção equivalente) exige usuário vigente de mesmoID e não redefine fase; pode aplicar atualização durante enviando enquanto sessão real continua válida, sem restaurar usuário nulo ou sucesso confirmado. Não reabrir diálogo por resposta tardia de tentativa cancelada.
Precisão A20 HTTP de resposta tardia (Arquiteto): apiFetch captura geração no início. Após401 e após awaitrefreshSession, se geração mudou retornar401 original sem refresh/replay/expiração/redirect da requisição antiga. Geração avança na confirmação da exclusão e em setUserDirect (nova sessão/invalidação local), nunca por mudança de pathname. refreshInFlight é associado à geração e finally só remove a própria promise registrada; uma chamada nova não aproveita refresh antigo. Antes de iniciar refresh sob WebLock e ao gravar marcador após rede, checar geração vigente. Testar PUT iniciado antes da exclusão401 depois de pathname/ e nova sessão com mesmoID; não navegar/login nem limpar sessão nova, novas requisições anônimas continuam comportamento normal. APIs de atualização de perfil usam geração estável da sessão e patch de campos, sem comparar identidade do objeto user; duas respostas da mesma sessão válida podem aplicar seus campos sem restaurar snapshots antigos (PUTdados não repõe avatar).
Precisão A20 de cancelamento do refresh (11/12/2026): o refresh401 também limpa cookies por headers. Ao invalidar a geração confirmada, abortar o refresh local derivado em voo por AbortController vinculado ao slot da geração, passado ao fetch. Na espera de WebLock, verificar geração/signal antes de rede. Não abortar a requisição original: ela conserva a resposta401 para seu caller. A geração e as checagens continuam impedindo dispatch/redirect/replay antigos e a gravação de marcadores de refresh de geração obsoleta.
## Fechamento da execução e revisão integrada (11/12/2026)

Implementação do escopo aprovada pelo Revisor independente, incluindo A19/A20 e regressões de autenticação, perfil/avatar e navegação. Sem staging, commit ou execução em produção. Alterações das outras frentes preservadas.

Evidências finais: backend completo104arquivos/608unitários e49arquivos/562integraçõesPASS; primeiro teste integral teve falha apenas no teardown do harness de migração, seguido de33PASS isolados e nova execução integral verde sem alteração do harness. Frontend completo28arquivos/249testesPASS; TypeScript backend/frontend e lint funcional dirigido aprovados. Logs de backend e fechamento em BackEnd/.local/exclusao-final-*.log. Banco local atual116migrations em dia (inclui novidades_plataforma de outra frente); privilégios9OK/0falhas. As cinco migrations desta funcionalidade foram aplicadas somente local/teste.

Limitações mantidas abertas: T17passos1–5 (navegador/teclado/larguras/leitor de tela e exclusão manual), porque CUA e serviço nativo estavam indisponíveis. Serviços R2/Resend foram simulados na fronteira; não houve homologação real de envio/storage. T19Step4 continua aberto: testesfrontendpassam, mas lintglobal tem37erros/44avisos fora do escopo; o layout contém três textos decorativos /// preexistentes e globals.css paralelo tem whitespace. O diff funcional dirigido está limpo. Revisão dos arquivos alheios não representa aprovação de suas funcionalidades.

Passagem ao Pedro: executar db:deploy:production e db:verify-privileges:production conforme processo, incluindo as CINCO migrations de exclusão191000(enums),191010(conta),191020(resguardo),191030(avatar_uploads_pendentes),191040(tentativa_arquivos). Verificador exige ausência de DELETE nas duas tabelas de resguardo. P1 permanece: aplicar carregarHashesSuprimidos/estaSuprimido ou SQL§11 nos scripts privados .email-campaigns/update-master-audience. P2 está fechada pela T18; P3–P5 continuam fora desta entrega (anonimização futura após retenção, política de privacidade e demais retenções).