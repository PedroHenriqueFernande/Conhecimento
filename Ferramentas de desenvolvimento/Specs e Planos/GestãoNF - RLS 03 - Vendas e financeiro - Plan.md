# GestãoNF - RLS 03 - Vendas e financeiro - Plan

> **Para agentes:** use `superpowers:subagent-driven-development` (ou `executing-plans`). Siga as tarefas em ordem e marque os passos `- [ ]`. As regras do projeto prevalecem sobre a skill, inclusive quanto a commits.

**Objetivo:** corrigir a mídia do Nero, levar a limpeza de arquivos ao `system`, dar lease ao `complete()` (E1, implantável sozinha) e proteger as 14 tabelas da 03 com a migration 0088 (E2), com prova de plano e testes negativos (E3).

**Arquitetura:** contexto `user` no `ReceivedMediaService`; `FileCleanupService` no pool `system` com reivindicação atômica e lease único por arquivo; policies homogêneas por empresa, com 3 tabelas só de leitura e inclusão.

**Stack:** NestJS 12 com Fastify, Drizzle 0.45.3, postgres.js 3.4.9, PG 17 local e 18 no Neon, Vitest 5.

**Documentos:** [[GestãoNF - RLS 03 - Vendas e financeiro - Spec]] e [[GestãoNF - RLS - Spec Mestra]].

## Regras de execução
- **Pré-condição:** HEAD a partir de `56a3c26`, Docker de pé (`docker compose ps postgres`; se estiver parado, `npm run infra:up`).
- **Sem commit, stash, reset, restore ou checkout.** Para desfazer um arquivo novo, apague-o. Para desfazer uma edição, edite de volta. O commit da fase A é do Pedro.
- **Comandos**, no PowerShell, a partir de `C:\Users\pedro\Documents\GitHub\GestaoNF`:
  - um arquivo: `npm run test -w @gestaonf/api -- tests/rls/<arquivo>.test.ts`
  - suíte: `npm run backend:test`
  - `npm run backend:typecheck`
  - `npm run db:check`
- **Ambiente `PROD_*`** (`PROD_US_DATABASE_URL`, `PROD_DATABASE_URL`, `PROD_DATABASE_URL_POOLED`): não ler, não copiar, não imprimir. Nunca definir `GESTAONF_CONFIRM_REMOTE_DB` fora do checklist de produção conduzido pelo Pedro.
- **Ordem segura:** E1 inteira (e aprovada) antes da 0088. Sem a E1, a 0088 quebra a limpeza e a mídia.
- **Número da migration:** 0088. Se a Tarefa 0 achar outra 0088, pare.
- **Sem dependência nova** (`pdf-lib` já existe).
- **Divergência com a Tarefa 0:** se mudou só o nome, use o real e registre. Se mudou a semântica, pare e reporte.

## Estrutura de arquivos
Conforme a Spec, §5. Responsabilidades:

| Arquivo | Responsabilidade |
|---|---|
| `src/files/file-cleanup.ts` | Varredura e limpeza no `system` |
| `src/files/files.service.ts` | Ciclo de vida do arquivo no contexto do chamador; lease compartilhado |
| `src/assistant/media/received-media.service.ts` | Mídia do Nero no contexto da empresa |
| `src/assistant/fiscal/nfse-followup.service.ts` | Fatos do acompanhamento no contexto de job da empresa da linha (R1b) |
| `tests/helpers/nero-multicompany-kit.ts` | Modo `storage: 'real'` (FilesService real com R2 falso) |
| `tests/rls/sales-finance-seed.ts` | Dados de A e B nas 14 tabelas, mais o volume |
| Demais testes | Um arquivo por grupo de T-V |

---

## Etapa 0: Conferência

### Tarefa 0: conferir o estado do código (sem editar)
- [ ] 1. `git log -1 --format=%h`: espere `56a3c26` ou um descendente. `git status --short`.
- [ ] 2. Migrations e journal:
  - `Get-ChildItem backend/database/drizzle/*.sql | Select-Object -Last 2`: a última é `0087_rls_invitations.sql`, e não existe 0088;
  - `(Get-Content backend/database/drizzle/meta/_journal.json | ConvertFrom-Json).entries.Count`: espere 88;
  - o `when` da última entrada: espere 1797181975235.
- [ ] 3. `tests/rls/catalog.ts`: `PENDING_LIMIT = 87` e `PLANNED['03']` com as 14 tabelas. `rls-catalog.test.ts:31` com as 12 protegidas. `rls-pilot-policies.test.ts:14` chama `protectedCompanyTables()`. `source-rules.test.ts:18-27` tem `SYSTEM_ALLOWLIST`.
- [ ] 4. `files.service.ts`:
  - `access` em `:79`, `acquireReceivedPut` em `:137`, `storeReceivedFile` em `:169`, `complete` em `:229` (com `storage.head`, `read` e `put` dentro de `transaction`) e `cleanup` em `:349`;
  - `databaseNow`, `PUT_LEASE_MS` e `putLeaseAvailable` como constantes do módulo;
  - `Select-String -Path backend/src,backend/tests -Pattern '\.cleanup\(' -Recurse`: só `file-cleanup-worker.service.ts` chama `files.cleanup()` (as limpezas de logo e de avatar são de outros serviços).
- [ ] 5. `received-media.service.ts`: `storePending` em `:224` e `hasStored` em `:327`, sem `runWithContext`. `nilo.service.ts:527-541`, sem contexto. `tenantContextOf` em `assistant/execution-context.ts:29`.
- [ ] 6. `nero-multicompany-kit.ts`:
  - `storage?: boolean` (`:101`), `FakeDownload` (`:107`), `FakeFiles` (`:115`) e a montagem em `:218-219`;
  - `createHttpApp(db, ...)` sem `asAdmin`, ou seja, `DatabaseService` como app;
  - em `nero-multicompany.test.ts`, a partir da `:1840`, ache o primeiro `it` que guarda um PDF com **uma** empresa elegível e anote o nome e as linhas. É o cenário da Tarefa 1.
- [ ] 7. `r2-storage.service.ts`: `remove(bucket, key)` (`:92`), `put(..., abortSignal)` (`:83`), `head` (`:25`) e `read` (`:31`). Anote se `head` e `read` têm timeout próprio.
- [ ] 8. Para conferir outros caminhos que gravam `EXPIRED` em `stored_files`: `Select-String -Path backend/src -Pattern "'EXPIRED'" -Recurse | Select-String storedFiles`. Se algum deixar `object_deleted_at` nulo de propósito, pare e reporte.
- [ ] 9. Índices que começam por `company_id`, no banco local com as migrations aplicadas (psql no container):
  `docker compose exec -T postgres psql -U gestaonf -d gestaonf -c "select t.relname, i.relname as idx, a.attname as first_col from pg_index x join pg_class t on t.oid=x.indrelid join pg_class i on i.oid=x.indexrelid join pg_attribute a on a.attrelid=t.oid and a.attnum=x.indkey[0] where t.relname in ('stored_files','sale_order_codes','sales','sale_items','sale_installments','receivables','receivable_movements','finance_manual_entries','finance_manual_installments','finance_manual_movements','finance_manual_commands','sale_status_history','sale_reference_history','company_settings') order by 1,2;"`
  Registre as tabelas sem índice que começa por `company_id`. Não crie índices; o F7 decide.
- [ ] 10. `jobs/worker.module.ts` importa `FilesModule`. `SystemDatabaseService` é global (`database.module.ts:32-33`).
- [ ] 11. Leitores das 14 tabelas fora de HTTP e Nero: confirme o contexto em `nfse-worker.service.ts` (`inCompany`), `nfse-followup.service.ts`, `accountant-xml-*` e `finance-dates.service.ts`. Qualquer outro leitor sem contexto: pare (lacuna de planejamento).
- [ ] 12. Snapshots de referência da 00 em `tests/rls/plans/reference/`: anote os nomes de `sales-list`, `finance-overview-ledger` e `sales-report`. Em `links-plans.test.ts`, confira `capturedFor`, `addedByRls`, `stable` e `matchSnapshot`; em `plan-capture.ts`, `compareUnbounded`.
- [ ] 13. Preencha o "Registro da conferência E0" (parte 2) com o resultado de cada item.

---

## Etapa 1: Correções de contexto e de I/O (implantável sozinha, sem migration)

### Tarefa 1: teste vermelho da mídia do Nero (T-V4, parte 1)

**Arquivos:** modificar `backend/tests/helpers/nero-multicompany-kit.ts`; criar `backend/tests/rls/nero-media-context.test.ts`.

- [ ] 1. No kit, aceite `storage?: boolean | 'real'` e acrescente o R2 falso:

```ts
import { PDFDocument } from 'pdf-lib';
import { currentContext } from '../../src/database/tenant-context.js';
import type { R2StorageService } from '../../src/files/r2-storage.service.js';

/** Modo 'real': FilesService de verdade, como gestaonf_app, com R2 em memória. Registra o contexto de cada PUT. */
function fakeR2() {
  const contexts: unknown[] = [];
  return {
    enabled: true, contexts,
    config: { bucket: 'bucket-teste', companyQuotaBytes: 50 * 1024 * 1024 },
    put: vi.fn(async () => { contexts.push(currentContext()); }),
    remove: vi.fn(async () => undefined),
  };
}
async function validPdf() { const doc = await PDFDocument.create(); doc.addPage(); return Buffer.from(await doc.save()); }
```

- [ ] 2. `FakeDownload` passa a receber os bytes: `constructor(private readonly bytes = Buffer.from('%PDF-1.4 teste')) { super(undefined as never, undefined as never, undefined as never, undefined as never); }`, e `download()` devolve `{ bytes: this.bytes, mimeType: 'application/pdf' }`.
- [ ] 3. Na montagem (`:218-219`):

```ts
const r2 = opts.storage === 'real' ? fakeR2() : null;
const storage = opts.storage ? {
  download: new FakeDownload(r2 ? await validPdf() : undefined),
  files: r2 ? new FilesService(databaseService, r2 as unknown as R2StorageService) : new FakeFiles(databaseService),
  r2,
} : null;
```

  Acrescente `r2: ReturnType<typeof fakeR2> | null` ao tipo `storage` do `MultiCompanyKit` (`:74`). Se `fakeR2` não for exportável por causa do tipo, exporte o tipo `FakeR2 = ReturnType<typeof fakeR2>`.
- [ ] 4. Crie o teste:

```ts
// backend/tests/rls/nero-media-context.test.ts
import * as s from '@gestaonf/database/schema';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMultiCompanyKit, type MultiCompanyKit } from '../helpers/nero-multicompany-kit.js';

describe('Spec RLS 03, R1 (T-V4): mídia recebida pelo Nero guarda o arquivo no contexto da empresa', () => {
  let sk: MultiCompanyKit;
  beforeAll(async () => { sk = await createMultiCompanyKit({ storage: 'real' }); }, 90_000);
  afterAll(async () => { await sk?.close(); });

  it('PDF de um turno com uma empresa elegível: STORED, READY e PUT no contexto user da empresa', async () => {
    // Cenário copiado do `it` anotado na Tarefa 0, item 6 (uma empresa elegível, PDF, turnWith).
    // Ao fim: eventId (evento de mídia), company (Seeded) e conversationId.
    const [event] = await sk.db.select().from(s.whatsappInboxEvents).where(eq(s.whatsappInboxEvents.id, eventId));
    expect(event).toMatchObject({ mediaStatus: 'STORED', mediaError: null });
    const [file] = await sk.db.select().from(s.storedFiles).where(eq(s.storedFiles.id, event.storedFileId!));
    expect(file).toMatchObject({ companyId: company.companyId, status: 'READY' });
    expect(sk.storage!.r2!.put).toHaveBeenCalledTimes(1);
    expect(sk.storage!.r2!.contexts).toEqual([expect.objectContaining({ kind: 'user', companyIds: [company.companyId] })]);
    // hasStored sem contexto do chamador (como em nilo.service.ts:540).
    const ctx = { companyId: company.companyId, companyLinkId: company.companyLinkId, userId: sk.ownerId };
    expect(await sk.media.hasStored(conversationId, ctx, [eventId])).toBe(true);
  });
});
```

  Se o kit não expuser `media` com o `ReceivedMediaService` do modo `storage`, use o objeto construído em `:219` e exponha-o como `storage.media`. Registre o nome usado.
- [ ] 5. Rode `npm run test -w @gestaonf/api -- tests/rls/nero-media-context.test.ts`. **Espere FALHA**, com `mediaStatus: 'FAILED'` e o log `nero_media_store_failed` (`ForbiddenException` ou `rls_context_missing`). Copie a falha para o Registro. Se passar, pare: a premissa da Spec §1.3 mudou.
- [ ] 6. Rode `npm run test -w @gestaonf/api -- tests/nero-multicompany.test.ts`: tem de continuar verde (o modo `true` não muda).

### Tarefa 2: contexto no `ReceivedMediaService` (R1)

**Arquivo:** `backend/src/assistant/media/received-media.service.ts`.

- [ ] 1. Imports:

```ts
import { runWithContext } from '../../database/tenant-context.js';
import { tenantContextOf, type ExecutionContext } from '../execution-context.js';
```

  Funda com o `import type { ExecutionContext }` existente (l.14).
- [ ] 2. Transforme `storePending` e `hasStored` em portas que só aplicam o contexto, e mova os corpos atuais, sem mudança, para métodos privados:

```ts
  /** R1 (Spec RLS 03): a empresa vem do chamador (soleCompany dos vínculos) e o canReceive a confere de novo. */
  async storePending(conversationId: string, ctx: MediaContext, filter: PendingFilter = {}): Promise<StoreOutcome[]> {
    return runWithContext(tenantContextOf(ctx), () => this.storePendingInContext(conversationId, ctx, filter));
  }
  private async storePendingInContext(conversationId: string, ctx: MediaContext, filter: PendingFilter): Promise<StoreOutcome[]> {
    // corpo atual de storePending, sem mudança
  }

  async hasStored(conversationId: string, ctx: MediaContext, eventIds?: readonly string[]): Promise<boolean> {
    return runWithContext(tenantContextOf(ctx), () => this.hasStoredInContext(conversationId, ctx, eventIds));
  }
  private async hasStoredInContext(conversationId: string, ctx: MediaContext, eventIds?: readonly string[]): Promise<boolean> {
    // corpo atual de hasStored, sem mudança
  }
```

- [ ] 3. Rode o T-V4 (Tarefa 1): **verde**. Rode `tests/nero-multicompany.test.ts` e `tests/rls/nero-tool-context.test.ts`: verdes.
- [ ] 4. `npm run backend:typecheck`.

### Tarefa 3: limpeza de arquivos no `system` (R2, T-V3)

**Arquivos:** criar `backend/src/files/file-cleanup.ts` e `backend/tests/rls/file-cleanup-system.test.ts`; modificar `files.service.ts`, `files.module.ts`, `jobs/file-cleanup-worker.service.ts` e `tests/rls/source-rules.test.ts`.

- [ ] 1. Escreva o teste primeiro:

```ts
// backend/tests/rls/file-cleanup-system.test.ts
import * as s from '@gestaonf/database/schema';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SystemDatabaseService } from '../../src/database/system-database.service.js';
import { currentContext } from '../../src/database/tenant-context.js';
import { FileCleanupService } from '../../src/files/file-cleanup.js';
import type { R2StorageService } from '../../src/files/r2-storage.service.js';
import { createTestDatabase, roleClientsOf, seedCompany } from '../helpers/crm-test-env.js';

let env: Awaited<ReturnType<typeof createTestDatabase>>;
let a: Awaited<ReturnType<typeof seedCompany>>, b: typeof a;
beforeAll(async () => { env = await createTestDatabase('rls_fclean'); await env.migrate(); a = await seedCompany(env.db, 'A'); b = await seedCompany(env.db, 'B'); });
afterAll(async () => { await env?.drop(); });

const HOUR = 3_600_000;
async function file(company: typeof a, patch: Partial<typeof s.storedFiles.$inferInsert>) {
  const id = randomUUID();
  await env.db.insert(s.storedFiles).values({
    id, companyId: company.companyId, createdByUserId: company.ownerId, requestKey: randomUUID(), requestHash: 'a'.repeat(64),
    fileName: 'x.pdf', mimeType: 'application/pdf', expectedBytes: 10, bucket: 'bucket-teste',
    stagingKey: `uploads/${id}`, objectKey: `files/${id}/original.pdf`, expiresAt: new Date(Date.now() - 2 * HOUR), ...patch,
  });
  return id;
}
function storage(onRemove: (key: string) => Promise<void> = async () => undefined) {
  const removed: string[] = [];
  return { removed, enabled: true, remove: vi.fn(async (_bucket: string, key: string) => {
    expect(currentContext()).toBeUndefined();
    // Sem transação aberta segurando a linha: o admin consegue travá-la sem esperar.
    await env.client.unsafe('select id from stored_files where staging_key = $1 or object_key = $1 for update nowait', [key]);
    await onRemove(key); removed.push(key);
  }) };
}
const service = (r2: ReturnType<typeof storage>) =>
  new FileCleanupService(new SystemDatabaseService(roleClientsOf(env.db).systemClient), r2 as unknown as R2StorageService);
const row = async (id: string) => (await env.db.select().from(s.storedFiles).where(eq(s.storedFiles.id, id)))[0];
```

  Casos (`it` separados):
  - (a) `DELETING` em A, `READY` sem venda com `unattachedExpiresAt` vencido em B e `PENDING` vencido em A, depois `run()`:
    - estados `DELETED`, `EXPIRED` e `EXPIRED`;
    - `objectDeletedAt` preenchido, `putLeaseToken` nulo;
    - cada chave removida uma vez;
    - prova a travessia de empresas no `system`.
  - (b) Controles intocados:
    - `READY` com `saleId` (sem venda real: use uma venda criada por `env.db`, ou um `READY` com `unattachedExpiresAt` futuro, se a FK exigir venda);
    - `PENDING` com `putLeaseUntil` futuro.
  - (c) Concorrência: 5 `DELETING`, `await Promise.all([svc.run(), svc.run()])`. A soma de `cleaned` é 5 e cada chave aparece uma vez em `removed`.
  - (d) Falha no R2: o primeiro `remove` lança erro. `run()` dá `{ failed: 1 }`, a linha fica com `putLeaseToken` nulo, e o segundo `run()` conclui.
  - (e) `enabled: false` → `{ cleaned: 0, failed: 0 }`, sem chamar o R2.
- [ ] 2. Rode: **falha** (o módulo não existe).
- [ ] 3. Em `files.service.ts`, exporte as constantes usadas pela limpeza: `export const PUT_LEASE_MS`, `export const databaseNow` e `export const putLeaseAvailable`. Apague o método `cleanup` (l.349-380). Remova os imports que ficarem sem uso (o `typecheck` acusa).
- [ ] 4. Crie `file-cleanup.ts`:

```ts
// backend/src/files/file-cleanup.ts
import { Inject, Injectable, Logger } from '@nestjs/common';
import { storedFiles } from '@gestaonf/database/schema';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { SystemDatabaseService } from '../database/system-database.service.js';
import { CLEANUP_GRACE_MS } from './files.config.js';
import { PUT_LEASE_MS, databaseNow, putLeaseAvailable } from './files.service.js';
import { R2StorageService } from './r2-storage.service.js';

type StoredFile = typeof storedFiles.$inferSelect;

/**
 * Spec RLS 03, R2: a limpeza atravessa empresas, por isso roda no pool system (F2).
 * Reivindica cada arquivo num UPDATE atômico (estado de intenção + lease), chama o R2 fora de transação
 * e só finaliza com o mesmo lease. O lease é o mesmo do envio (put_lease_*): um ator por objeto.
 */
@Injectable()
export class FileCleanupService {
  private readonly logger = new Logger(FileCleanupService.name);
  constructor(@Inject(SystemDatabaseService) private readonly system: SystemDatabaseService, @Inject(R2StorageService) private readonly storage: R2StorageService) {}

  private due(now: Date) {
    return and(putLeaseAvailable, or(
      and(isNull(storedFiles.stagingCleanedAt), lt(storedFiles.expiresAt, new Date(now.getTime() - CLEANUP_GRACE_MS))),
      eq(storedFiles.status, 'DELETING'),
      and(eq(storedFiles.status, 'READY'), isNull(storedFiles.saleId), lt(storedFiles.unattachedExpiresAt, now)),
      and(eq(storedFiles.status, 'EXPIRED'), isNull(storedFiles.objectDeletedAt)),
    ));
  }

  async run(limit = 30) {
    if (!this.storage.enabled) return { cleaned: 0, failed: 0 };
    const candidates = await this.system.db.select({ id: storedFiles.id }).from(storedFiles)
      .where(this.due(new Date())).orderBy(storedFiles.updatedAt).limit(limit);
    let cleaned = 0, failed = 0;
    for (const { id } of candidates) {
      const token = randomUUID();
      try {
        const row = await this.claim(id, token, new Date());
        if (!row) continue;
        if (await this.clean(row, token)) cleaned++; else failed++;
      } catch (error) {
        failed++;
        this.logger.warn({ event: 'file_cleanup_failed', fileId: id, errorType: error instanceof Error ? error.name : 'Unknown' });
        await this.system.db.update(storedFiles).set({ putLeaseToken: null, putLeaseUntil: null })
          .where(and(eq(storedFiles.id, id), eq(storedFiles.putLeaseToken, token))).catch(() => undefined);
      }
    }
    return { cleaned, failed };
  }

  /** Estado de intenção: READY vencido sem venda e PENDING vencido viram EXPIRED já na reivindicação (nada mais os anexa). */
  private async claim(id: string, token: string, now: Date): Promise<StoredFile | undefined> {
    const [row] = await this.system.db.update(storedFiles).set({
      status: sql`CASE WHEN ${storedFiles.status} = 'PENDING'
        OR (${storedFiles.status} = 'READY' AND ${storedFiles.saleId} IS NULL AND ${storedFiles.unattachedExpiresAt} < ${now})
        THEN 'EXPIRED' ELSE ${storedFiles.status} END`,
      putLeaseToken: token, putLeaseUntil: sql`${databaseNow} + ${PUT_LEASE_MS} * interval '1 millisecond'`, updatedAt: now,
    }).where(and(eq(storedFiles.id, id), this.due(now))).returning();
    return row;
  }

  private async clean(row: StoredFile, token: string) {
    const removeStaging = !row.stagingCleanedAt && row.expiresAt.getTime() + CLEANUP_GRACE_MS < row.updatedAt.getTime();
    const removeObject = !row.objectDeletedAt && (row.status === 'DELETING' || row.status === 'REJECTED' || row.status === 'EXPIRED');
    if (removeStaging) await this.storage.remove(row.bucket, row.stagingKey);
    if (removeObject) await this.storage.remove(row.bucket, row.objectKey);
    const done = new Date();
    const [finished] = await this.system.db.update(storedFiles).set({
      ...(removeStaging ? { stagingCleanedAt: done } : {}),
      ...(removeObject ? { objectDeletedAt: done } : {}),
      ...(row.status === 'DELETING' ? { status: 'DELETED' as const } : {}),
      putLeaseToken: null, putLeaseUntil: null, updatedAt: done,
    }).where(and(eq(storedFiles.id, row.id), eq(storedFiles.putLeaseToken, token))).returning({ id: storedFiles.id });
    return !!finished;
  }
}
```

  Observações:
  - `row.updatedAt` é o `now` da reivindicação. Se o tipo do `status` reclamar do `sql`, use `sql<StoredFile['status']>`.
  - Se `status` for enum e o PG não resolver o literal no CASE, troque para `'EXPIRED'::<tipo do enum>`. Ache o nome do tipo em `schema.ts:218` e registre.
- [ ] 5. `files.module.ts`: acrescente `FileCleanupService` em `providers` e `exports`.
- [ ] 6. `file-cleanup-worker.service.ts`: injete `@Inject(FileCleanupService) private readonly cleanup: FileCleanupService` no lugar de `FilesService` e chame `this.cleanup.run()`. Logs iguais.
- [ ] 7. `source-rules.test.ts`, `SYSTEM_ALLOWLIST`: acrescente `'src/files/file-cleanup.ts', // varredura de arquivos (Spec RLS 03, R2)`.
- [ ] 8. Rode `file-cleanup-system.test.ts` e `source-rules.test.ts`: verdes. Rode `npm run backend:typecheck`.

### Tarefa 4: `complete()` com lease (R3, T-V8)

**Arquivos:** modificar `backend/src/files/files.service.ts`; criar `backend/tests/rls/files-complete-lease.test.ts`.

- [ ] 1. Teste primeiro. `FilesService(appDatabaseOf(env.db), r2)`, chamado com `asCompany(a.companyId, a.ownerId, ...)` (`context-kit.ts:7`).
  - Linha `PENDING` inserida pelo admin, com `expiresAt` futuro e `createdByUserId = a.ownerId`.
  - R2 falso: `enabled`, `requireClient()`, `config` e `head`, `read` e `put`. Cada um roda a sonda `for update nowait` do Tarefa 3 e registra a chamada.
  - Casos:
    - (a) conclusão: READY, um `put`, sonda sem erro;
    - (b) `Promise.all` de duas conclusões: as duas devolvem o mesmo id READY e há **um** `put`;
    - (c) `read` devolve um PDF inválido: 400 e `REJECTED`, com `putLeaseToken` nulo;
    - (d) `head` lança `ObjectNotUploaded`: 409, com a linha `PENDING` e o lease nulo;
    - (e) lease perdido: no `put`, o admin troca `put_lease_token`. O resultado é 503 e a linha continua `PENDING`.
  - Use `validPdf()` como na Tarefa 1 (copie a função; o teste é independente do kit).
- [ ] 2. Rode: (a) passa e (b) a (e) falham ou travam a sonda (`55P03`). Registre.
- [ ] 3. Em `files.service.ts`:
  - renomeie `acquireReceivedPut` para `acquirePutLease(record, leaseMs = PUT_LEASE_MS)` e use `leaseMs` no `putLeaseUntil` e no `deadline` (`claimed.putLeaseUntil.getTime() - CLEANUP_GRACE_MS`);
  - atualize a chamada em `storeReceivedFile`;
  - acrescente `const COMPLETE_LEASE_MS = 2 * R2_PUT_TIMEOUT_MS + CLEANUP_GRACE_MS;` com um comentário dizendo que o lease cobre a leitura e a gravação.
- [ ] 4. Substitua `complete`:

```ts
  async complete(ctx: FileContext, id: string) {
    const current = await this.file(ctx, id, 'write'); this.storage.requireClient();
    const gone = () => new GoneException('Upload expirado ou encerrado. Envie o arquivo novamente.');
    if (current.status === 'READY' && (!current.unattachedExpiresAt || current.unattachedExpiresAt.getTime() > Date.now())) return publicFile(current);
    if (current.status !== 'PENDING' || current.expiresAt.getTime() <= Date.now()) throw gone();

    let claim: ReceivedPutClaim;
    try { claim = await this.acquirePutLease(current, COMPLETE_LEASE_MS); } catch (error) {
      if (!(error instanceof FileRejected)) throw error;
      const latest = await this.file(ctx, id, 'write');
      if (latest.status === 'PENDING' && latest.expiresAt.getTime() > Date.now()) this.unavailable('complete_upload_busy', error);
      throw gone();
    }
    const { file, lease } = claim;
    if (!lease) return publicFile(file);
    const owned = and(eq(storedFiles.id, file.id), eq(storedFiles.putLeaseToken, lease.token));
    const release = () => this.database.db.update(storedFiles).set({ putLeaseToken: null, putLeaseUntil: null }).where(owned);

    let verified: Awaited<ReturnType<typeof validateFileContent>>;
    try {
      const object = await this.storage.head(file.bucket, file.stagingKey);
      if (object.sizeBytes !== file.expectedBytes || object.mimeType !== file.mimeType || !object.etag) throw new InvalidStoredContent('Tipo ou tamanho do arquivo diferente do informado');
      const uploaded = await this.storage.read(file.bucket, file.stagingKey, object.etag, file.expectedBytes);
      if (uploaded.body.length !== file.expectedBytes || uploaded.mimeType !== file.mimeType) throw new InvalidStoredContent('Conteúdo do upload inválido');
      verified = await validateFileContent(uploaded.body, file.mimeType as FileMime);
      const timeout = Math.min(R2_PUT_TIMEOUT_MS, lease.deadline - Date.now());
      if (timeout <= 0) throw new Error('lease_expired');
      // A chave de staging, mutável, nunca é exposta: o conteúdo aceito vai para outro objeto.
      const signal = AbortSignal.timeout(timeout);
      await this.storage.put(file.bucket, file.objectKey, verified.body, file.mimeType, file.fileName, signal);
      signal.throwIfAborted();
    } catch (error) {
      if (error instanceof ObjectNotUploaded) { await release(); throw new ConflictException('O arquivo ainda não chegou. Conclua o upload e tente novamente.'); }
      if (error instanceof InvalidStoredContent) {
        await this.database.db.update(storedFiles).set({ status: 'REJECTED', putLeaseToken: null, putLeaseUntil: null, updatedAt: new Date() })
          .where(and(owned, eq(storedFiles.status, 'PENDING')));
        throw new BadRequestException(error.message);
      }
      await release();
      this.unavailable('complete_upload', error);
    }
    const now = new Date();
    const [saved] = await this.database.db.update(storedFiles).set({
      status: 'READY', sizeBytes: verified.body.length, sha256: createHash('sha256').update(verified.body).digest('hex'),
      width: verified.width, height: verified.height, pageCount: verified.pageCount, readyAt: now, updatedAt: now, putLeaseToken: null,
    }).where(and(owned, eq(storedFiles.status, 'PENDING'),
      gt(storedFiles.putLeaseUntil, sql`${databaseNow} + ${CLEANUP_GRACE_MS} * interval '1 millisecond'`))).returning();
    if (!saved) this.unavailable('complete_upload', new Error('lease_lost'));
    return publicFile(saved);
  }
```

  Antes de usar `this.file(ctx, id, 'write')` fora de transação, confira na Tarefa 0 que o parâmetro `db` tem o padrão `this.database.db` (l.92). Se `head` ou `read` não tiverem timeout próprio (Tarefa 0, item 7), registre: o prazo do lease ainda impede a finalização tardia.
- [ ] 5. Rode `files-complete-lease.test.ts`: verde. Rode também os testes HTTP de arquivos, se existirem (`Select-String -Path backend/tests -Pattern 'files/.*/complete' -Recurse -List`).
- [ ] 6. `Select-String -Path backend/src/files/files.service.ts,backend/src/files/file-cleanup.ts -Pattern 'transaction'`: confira à mão que nenhum bloco de transação contém `this.storage.`.
- [ ] 7. `npm run backend:typecheck`.

### Tarefa 4b: contexto no acompanhamento de NFS-e do Nero (R1b, T-V9)
**Arquivos:** modificar `src/assistant/fiscal/nfse-followup.service.ts` e `tests/nero-nfse-followup.test.ts`.

- [ ] 1. **Teste vermelho (T-V9).** Em `tests/nero-nfse-followup.test.ts`, no `beforeAll`, logo depois de `database = await createIsolatedDatabase('nero_nfse_followup'); db = database.db;`, acrescente o bloco abaixo e importe `sql` de `drizzle-orm`:

```ts
  // Spec RLS 03, R1b (T-V9): até a 0088, simula nesta base a policy da R5 em `sales`, para o varredor (gestaonf_app, sem contexto
  // do chamador) rodar como em produção depois dela. Com a 0088 aplicada, o bloco não faz nada; sai na Tarefa 8, passo 6b.
  await db.execute(sql.raw(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sales' AND policyname = 'sales_app') THEN
      ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.sales FORCE ROW LEVEL SECURITY;
      CREATE POLICY sales_app ON public.sales AS PERMISSIVE FOR ALL TO gestaonf_app
        USING (company_id = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK (company_id = ANY ((SELECT public.app_company_ids())::uuid[]));
      CREATE POLICY sales_system ON public.sales AS PERMISSIVE FOR ALL TO gestaonf_system USING (true) WITH CHECK (true);
    END IF;
  END $$`));
```

- [ ] 2. `npm run test -w @gestaonf/api -- tests/nero-nfse-followup.test.ts`. **Espere FALHA** nos casos que chegam ao aviso final ou ao aviso de espera: sem mensagem, com a linha ainda `PENDING` e `failures` maior ou igual a 1. O log é `nero_nfse_followup_failed`. Copie a falha para o Registro.
  - Falha no preparo com `rls_*`: se vier de uma chamada direta do teste, envolva só o preparo com `asCompany` e registre. Se vier da ação do Nero ou de um worker, pare e reporte (outra lacuna).
  - Se o arquivo passar, pare: a premissa da Spec, §1.3b, mudou.
- [ ] 3. **Implementação.** Em `nfse-followup.service.ts`:
  - renomeie `private async facts(row: Followup): Promise<Facts> {` para `private async readFacts(row: Followup): Promise<Facts> {` e mantenha o comentário dele;
  - acrescente acima:

```ts
  /**
   * R1b (Spec RLS 03): os fatos leem `sales` (e as tabelas fiscais) no contexto de job da empresa da linha, como o `inCompany`
   * do nfse-worker (R25 da 01). Origem: `row.companyId`, gravado pela ação confirmada no contexto do usuário. A autoridade do
   * usuário é conferida depois, em `access()`; nada é enviado antes dela.
   */
  private facts(row: Followup): Promise<Facts> {
    return runWithContext({ kind: 'job', userId: null, companyIds: [row.companyId] }, () => this.readFacts(row));
  }
```

  O `runWithContext` já é importado (`:8`). Nenhuma outra linha muda.
- [ ] 4. Rode de novo `tests/nero-nfse-followup.test.ts` e também `tests/billing-enforcement-nero-workers.test.ts`, que usa o varredor. Os dois verdes.
- [ ] 5. `npm run backend:typecheck`.

### Tarefa 5: fechamento da E1
- [ ] 1. `npm run backend:test` (suíte inteira, sem a 0088). Triagem pela R12 da Spec.
- [ ] 2. `npm run backend:typecheck` e `npm run db:check` (nenhuma migration nova).
- [ ] 3. **Checkpoint E1 com o Revisor.** Envie a Spec, o Plan, a lista de arquivos, as falhas vermelhas do T-V4 e do T-V9 e as saídas. Só siga com ✅ Aprovado.
- [ ] 4. **Implantação antecipada (fase A), feita pelo Pedro:**
  1. Commit e push só dos arquivos da E1. Não há migration.
  2. O Railway publica `api` e `worker`.
  3. Verificação: enviar um PDF ao Nero numa conversa com uma empresa elegível e confirmar que ele foi guardado (aparece em Arquivos).
  4. Ver os logs do `worker` por 15 minutos: `files_cleanup` sem `file_cleanup_failed` repetido, sem `nero_media_store_failed` e sem `nero_nfse_followup_failed`.

  A E2 pode seguir localmente antes da fase A, mas **a fase B (0088) em produção exige a fase A publicada**.

---

## Etapa 2: Policies das 14 tabelas (migration 0088)

### Tarefa 6: seed da 03 (A, A2 e B nas 14 tabelas, mais o volume)

**Arquivo:** criar `backend/tests/rls/sales-finance-seed.ts`.

- [ ] 1. Localize os corpos de requisição dos testes HTTP que já existem:
  `Select-String -Path backend/tests -Recurse -Pattern "url: '/sales'|/finance/receivables|/finance/manual|company-settings|/history" -List`.
  Anote no Registro (item 14) os arquivos e as linhas de onde copiou os corpos de: criar cliente e serviço, criar venda confirmada com 2 parcelas, registrar recebimento, criar lançamento manual com parcela e baixa, alterar a referência da venda e gravar as configurações da empresa.
- [ ] 2. `seedSalesFinance(db)` usa `seedPilot` e `seedSiblingCompany` (de `pilot-seed.ts`) para ter A, A2 (do mesmo dono) e B. Para cada empresa, monta um app com `createHttpApp(db, Feature)` (Feature com `SalesModule`, `FinanceModule`, `ReportsModule`, `FilesModule` e o módulo das configurações da empresa) e roda os fluxos do item 1 por `app.inject`, com o token do dono e `x-company-id`. São os caminhos do produto, como `gestaonf_app`.
  - Insira `stored_files` direto pelo admin: 1 `READY` anexado à venda e 1 `READY` sem venda.
  - Cada empresa recebe um cliente com o nome `Cliente <empresa>-MARCA`, usado pelo T-V2.
  - Devolve `{ a, a2, b, owner, ownerB, saleA, saleB, entryA, entryB, token, tokenB }`.
  - `owner` é membro de A e A2. `ownerB` é membro só de B.
- [ ] 3. Termine com a cobertura obrigatória:

```ts
export const SALES_FINANCE_TABLES = ['stored_files', 'sale_order_codes', 'sales', 'sale_items', 'sale_installments', 'receivables',
  'receivable_movements', 'finance_manual_entries', 'finance_manual_installments', 'finance_manual_movements', 'finance_manual_commands',
  'sale_status_history', 'sale_reference_history', 'company_settings'] as const;

/** O kit exige linhas de A e de B em cada tabela (policy-kit, pré-condição do caso 1 e do caso 5). */
export async function assertSeedCoverage(client: Sql, companies: string[]) {
  for (const table of SALES_FINANCE_TABLES) {
    const rows = await client.unsafe(`select company_id::text as id, count(*)::int as n from public."${table}" where company_id = any($1::uuid[]) group by 1`, [companies]);
    expect(rows.map((row) => row.id).sort(), table).toEqual([...companies].sort());
  }
}
```

  Se alguma tabela ficar vazia, procure quem grava nela (`Select-String -Path backend/src -Recurse -Pattern 'insert\(<simboloDrizzle>\)'`) e acrescente a ação de produto correspondente ao fluxo. Registre a ação.
- [ ] 4. Volume (F7). A função clona a venda e o lançamento manual-modelo de cada empresa dentro de uma transação de admin:

```ts
/** Spec 03, R11: ~8,5 mil vendas (A 1500, A2 1000, B 6000) com filhos, ~8,5 mil lançamentos manuais e arquivos, e VACUUM ANALYZE.
 *  FKs desligadas só no seed (superusuário local); os IDs dos filhos são md5(nova venda || id antigo), o que preserva as FKs por construção. */
export async function seedSalesFinanceVolume(client: Sql, plan: { companyId: string; saleId: string; entryId: string; copies: number }[]) {
  await client.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    for (const { companyId, saleId, entryId, copies } of plan) {
      await tx`create temp table vol on commit drop as
        select gen_random_uuid() as id, c.code from (
          select lpad(x::text, 5, '0') as code from generate_series(10000, 99999) x
          where not exists (select 1 from sale_order_codes o where o.company_id = ${companyId} and o.order_code = lpad(x::text, 5, '0'))
          order by x limit ${copies}) c`;
      const remap = (col: string) => `md5(v.id::text || r.${col}::text)::uuid`;
      await cloneRows(tx, 'sales', `vol v join sales r on r.id = '${saleId}'`, { id: 'v.id', order_code: 'v.code' });
      await cloneRows(tx, 'sale_order_codes', `vol v join sale_order_codes r on r.company_id = '${companyId}' and r.sale_id = '${saleId}'`, { sale_id: 'v.id', order_code: 'v.code' });
      for (const table of ['sale_items', 'sale_installments', 'sale_status_history', 'sale_reference_history']) {
        await cloneRows(tx, table, `vol v join ${table} r on r.sale_id = '${saleId}'`, { id: remap('id'), sale_id: 'v.id' });
      }
      await cloneRows(tx, 'receivables', `vol v join receivables r on r.sale_id = '${saleId}'`,
        { id: remap('id'), sale_id: 'v.id', sale_installment_id: remap('sale_installment_id') });
      await cloneRows(tx, 'receivable_movements', `vol v join receivable_movements r on r.receivable_id in (select id from receivables where sale_id = '${saleId}')`,
        { id: remap('id'), receivable_id: remap('receivable_id'), reverses_movement_id: `case when r.reverses_movement_id is null then null else ${remap('reverses_movement_id')} end` });
      await cloneRows(tx, 'finance_manual_entries', `vol v join finance_manual_entries r on r.id = '${entryId}'`, { id: remap('id') });
      await cloneRows(tx, 'finance_manual_installments', `vol v join finance_manual_installments r on r.entry_id = '${entryId}'`, { id: remap('id'), entry_id: remap('entry_id') });
      await cloneRows(tx, 'finance_manual_movements', `vol v join finance_manual_movements r on r.installment_id in (select id from finance_manual_installments where entry_id = '${entryId}')`,
        { id: remap('id'), installment_id: remap('installment_id'), reverses_movement_id: `case when r.reverses_movement_id is null then null else ${remap('reverses_movement_id')} end` });
      await cloneRows(tx, 'stored_files', `vol v join stored_files r on r.company_id = '${companyId}' and r.sale_id = '${saleId}'`,
        { id: 'v.id', sale_id: 'v.id', staging_key: `'uploads/vol/' || v.id`, object_key: `'files/vol/' || v.id`, request_key: 'v.id::text' });
      await tx`drop table vol`;
    }
  });
  for (const table of SALES_FINANCE_TABLES) await client.unsafe(`vacuum analyze public."${table}"`);
}

/** Insere em `table` uma linha por linha de `from`, com as colunas de `overrides` trocadas por expressões SQL (r = linha-modelo, v = vol). */
async function cloneRows(tx: TransactionSql, table: string, from: string, overrides: Record<string, string>) {
  const columns = (await tx<{ name: string }[]>`select attname as name from pg_attribute where attrelid = ${`public.${table}`}::regclass
    and attnum > 0 and not attisdropped and attgenerated = '' and attidentity = '' order by attnum`).map((row) => row.name);
  const values = columns.map((column) => overrides[column] ?? `r."${column}"`);
  await tx.unsafe(`insert into public."${table}" (${columns.map((c) => `"${c}"`).join(', ')}) select ${values.join(', ')} from ${from}`);
}
```

  Confira em `schema.ts` os nomes das colunas de FK usadas acima (`sale_installment_id` em `:1197-1211`, `reverses_movement_id` em `:1250` e `:1319`, `entry_id` das parcelas manuais em `:1287` e `:1303`). Se o nome for outro, use o real e registre. Se uma unicidade global recusar a cópia (por exemplo `paycode` ou `request_key`), troque a coluna por uma expressão derivada de `v.id` e registre.
- [ ] 5. Na mesma Tarefa, rode um teste rápido descartável (`it` local, não salvo) que chama `seedSalesFinance`, `assertSeedCoverage` e `seedSalesFinanceVolume` num banco `createTestDatabase('rls_sf_seed')`. Espere tudo verde, em menos de 60 s. Apague o teste descartável.

### Tarefa 7: catálogo, F1 e kit em vermelho (R8)

**Arquivos:** modificar `tests/rls/catalog.ts`, `catalog-check.ts`, `policy-kit.ts`, `rls-catalog.test.ts` e `rls-pilot-policies.test.ts`; criar `tests/rls/sales-finance-policies.test.ts`.

- [ ] 1. `catalog.ts`:
  - `export type RlsMode = 'company' | 'vinculos' | 'contratacao' | 'movimento';`
  - em `PROTECTED`, acrescente as 11 tabelas da R5 com `'company'` e as 3 da R6 com `'movimento'`;
  - troque o comentário e o valor do limite:

```ts
/** M4: ... 73 = 87 (Spec 02) menos as 14 da Spec 03. As de billing seguem pendentes (Spec 10). */
export const PENDING_LIMIT = 73;
```

- [ ] 2. `catalog-check.ts`: depois de `CONTRATACAO_POLICIES`, acrescente:

```ts
/** Spec 03, R6: movimentos e comandos só com leitura e inclusão para o app (imutáveis no banco). */
const movimento = (t: string): ExpectedPolicy[] => [appPolicy(t, '', 'SELECT', COMPANY_POLICY_EXPR, null),
  appPolicy(t, '_insert', 'INSERT', null, COMPANY_POLICY_EXPR), system(t)];
export const MOVIMENTO_POLICIES: Readonly<Record<string, readonly ExpectedPolicy[]>> = Object.fromEntries(
  ['receivable_movements', 'finance_manual_movements', 'finance_manual_commands'].map((t) => [t, movimento(t)]));
```

  E, ao lado das linhas 107-108:
  `if (entry.mode === 'movimento') problems.push(...expectedPolicyProblems(MOVIMENTO_POLICIES, 'R6', 'Spec 03', entry.table, table.owner, own));`
- [ ] 3. `policy-kit.ts`: troque `protectedCompanyTables()` por `protectedCompanyTables(spec?: string)`, que filtra os modos `'company'` e `'movimento'` e, se `spec` vier, também `entry.spec === spec`. Em `rls-pilot-policies.test.ts:14`, chame `protectedCompanyTables('00')`.
- [ ] 4. `rls-catalog.test.ts:31`: a lista esperada passa a ter 26 tabelas (as 12 atuais mais as 14 da R5 e da R6, em ordem alfabética). Acrescente dois casos negativos ao padrão das linhas 42-57:
  - `alter policy receivable_movements_app on receivable_movements using (true)` deve dar `['policy fora da R6: receivable_movements_app']`;
  - `create policy receivable_movements_app_update on receivable_movements for update to gestaonf_app using (true)` deve dar `['policies diferentes da R6 (Spec 03): receivable_movements']`.
- [ ] 5. Crie `sales-finance-policies.test.ts`:

```ts
// backend/tests/rls/sales-finance-policies.test.ts
let env: Awaited<ReturnType<typeof createTestDatabase>>;
let seed: Awaited<ReturnType<typeof seedSalesFinance>>;
beforeAll(async () => { env = await createTestDatabase('rls_sf_pol'); await env.migrate(); seed = await seedSalesFinance(env.db);
  await assertSeedCoverage(env.client, [seed.a, seed.b]); }, 120_000);
afterAll(async () => { await env?.drop(); });

describe('Spec 03, R5 e R6: kit de isolamento nas 14 tabelas', () => {
  it('o kit cobre exatamente as 14 tabelas da 03', () => {
    expect(protectedCompanyTables('03').sort()).toEqual([...SALES_FINANCE_TABLES].sort());
  });
  it.each([...SALES_FINANCE_TABLES])('%s: leitura, escrita, cópia, sem contexto e system', async (table) => {
    await assertCompanyIsolation(env, table, seed.a, seed.b);
  });
});

describe('T-V7: movimentos e comandos imutáveis para o app', () => {
  it.each(['receivable_movements', 'finance_manual_movements', 'finance_manual_commands'])('%s: UPDATE e DELETE da própria empresa afetam 0 linhas', async (table) => {
    const app = contextualClient(roleClientsOf(env.db).appClient);
    await runWithContext(companyContext(seed.a), async () => {
      expect(await app.unsafe(`update public."${table}" set company_id = company_id where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
      expect(await app.unsafe(`delete from public."${table}" where company_id = $1 returning 1`, [seed.a])).toHaveLength(0);
    });
    const [left] = await env.client.unsafe(`select count(*)::int as n from public."${table}" where company_id = $1`, [seed.a]);
    expect(left.n).toBeGreaterThan(0);
  });
});
```

  A inclusão já é provada pelo próprio seed (o fluxo de produto grava os movimentos como app) e pelo caso 3 do kit.
- [ ] 6. Rode `rls-catalog.test.ts` e `sales-finance-policies.test.ts`. **Espere falha**: o F1 acusa `protegida sem ENABLE/FORCE` nas 14 tabelas, e o kit falha no caso 1 ou no 4. Registre. O `rls-pilot-policies.test.ts` continua verde.

### Tarefa 8: migration 0088 (R5 a R7)

- [ ] 1. `npm run db:generate -w backend/database -- --custom --name=rls_sales_finance`. Confira no `meta/_journal.json` que a entrada nova tem `when` maior que 1797181975235. Se o arquivo gerado tiver outro número que não 0088, pare.
- [ ] 2. Conteúdo de `backend/database/drizzle/0088_rls_sales_finance.sql`:

```sql
-- Spec RLS 03, R5 a R7. Reversão (Spec 03, 7.4, nível A): NO FORCE e DISABLE ROW LEVEL SECURITY nas 14 tabelas; as policies podem ficar.
-- R6: receivable_movements, finance_manual_movements e finance_manual_commands só com SELECT e INSERT para o app (imutáveis).
ALTER TABLE "stored_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stored_files" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "stored_files_app" ON "stored_files" AS PERMISSIVE FOR ALL TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[])) WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "stored_files_system" ON "stored_files" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  Repita esse bloco de 4 comandos, trocando só o nome, para: `sale_order_codes`, `sales`, `sale_items`, `sale_installments`, `receivables`, `finance_manual_entries`, `finance_manual_installments`, `sale_status_history`, `sale_reference_history` e `company_settings`. Depois, para cada uma das 3 da R6:

```sql
ALTER TABLE "receivable_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "receivable_movements" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "receivable_movements_app" ON "receivable_movements" AS PERMISSIVE FOR SELECT TO "gestaonf_app"
  USING ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "receivable_movements_app_insert" ON "receivable_movements" AS PERMISSIVE FOR INSERT TO "gestaonf_app"
  WITH CHECK ("company_id" = ANY ((SELECT public.app_company_ids())::uuid[]));--> statement-breakpoint
CREATE POLICY "receivable_movements_system" ON "receivable_movements" AS PERMISSIVE FOR ALL TO "gestaonf_system" USING (true) WITH CHECK (true);--> statement-breakpoint
```

  Repita para `finance_manual_movements` e `finance_manual_commands`. A última linha do arquivo fica sem `--> statement-breakpoint`. Ao todo são 59 comandos: 11 × 4 mais 3 × 5.
- [ ] 3. `Select-String -Path backend/database/drizzle/0088_rls_sales_finance.sql -Pattern 'CREATE POLICY' | Measure-Object`: espere 31 (11 × 2 mais 3 × 3; corrigido de 25 em 14/12, erro aritmético). `-Pattern 'FORCE ROW'`: espere 14. Nenhum `INDEX`, `FUNCTION` ou `TRIGGER`.
- [ ] 4. `npm run db:migrate` (Docker local) e `npm run db:check`.
- [ ] 5. Rode `rls-catalog.test.ts`, `sales-finance-policies.test.ts`, `rls-pilot-policies.test.ts` e `migrations-owner.test.ts`: todos verdes.
- [ ] 6. Rode de novo os testes da E1 (`nero-media-context`, `file-cleanup-system` e `files-complete-lease`): verdes com a 0088. O T-V4 agora prova também o `hasStored` sob RLS.
- [ ] 6b. Em `tests/nero-nfse-followup.test.ts`, remova o bloco `DO $$ ... $$` da Tarefa 4b e o import de `sql`, se ficar sem uso. Rode o arquivo e `tests/billing-enforcement-nero-workers.test.ts`: verdes com a 0088.
  - **Prova:** troque temporariamente o corpo de `facts()` por `return this.readFacts(row);` e rode `nero-nfse-followup.test.ts`. Espere FALHA, como no passo 2 da Tarefa 4b.
  - Restaure e rode de novo: verde. Anote no Registro.
- [ ] 7. `npm run backend:typecheck`.
- [ ] 8. **Checkpoint E2 com o Revisor.** Envie a migration, o catálogo, a saída do F1, o kit, a cobertura do seed e o Registro. Só siga com ✅ Aprovado.

---

## Etapa 3: Prova de plano, testes negativos e suíte

### Tarefa 9a: migration 0089, JIT desligado (R7b)
- [ ] 1. `npm run db:generate -w backend/database -- --custom --name=planner_jit_off`. Confira no journal que o `when` da 0089 é maior que o da 0088. Outro número que não 0089: pare.
- [ ] 2. Conteúdo de `0089_planner_jit_off.sql`:

```sql
-- Spec RLS 03, R7b: JIT desligado no banco. A policy `= ANY (InitPlan)` não tem estimativa, infla o custo dos planos e faz o JIT
-- (jit_above_cost) disparar em consultas curtas: +160 ms medidos no ledger do financeiro. Vale para sessões novas.
-- Reversão: ALTER DATABASE <banco> RESET jit (independente da 0088).
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET jit = off', current_database()); END $$;
```

- [ ] 3. `npm run db:migrate` (Docker local) e `npm run db:check`.
- [ ] 4. Em `tests/rls/migrations-owner.test.ts`, depois do laço que aplica as migrations como o dono sem superusuário, acrescente:

```ts
      // R7b (Spec 03): com dono sem superusuário, a 0089 grava jit = off no banco.
      const [jit] = await inspector.unsafe(`select setconfig from pg_db_role_setting
        where setdatabase = (select oid from pg_database where datname = current_database()) and setrole = 0`);
      expect(jit.setconfig).toContain('jit=off');
```

  Se `inspector` não estiver conectado ao banco do F8, use a conexão que estiver e registre.
- [ ] 5. Rode `migrations-owner.test.ts`: verde.

### Tarefa 9: F7 da 03 (R11)

**Arquivos:** criar `tests/rls/sales-finance-plans.test.ts` e `plans/sales-finance/*.json`; modificar `tests/rls/rls-plans.test.ts`; apagar `tests/rls/plans/reference/sales-list.json`, `finance-overview-ledger.json` e `sales-report.json`.

- [ ] 1. Estrutura (padrão de `rls-plans.test.ts` e `links-plans.test.ts`):
  - `createTestDatabase('rls_sf_plans')`, `seedSalesFinance`, `seedSalesFinanceVolume` (A 1500, A2 1000, B 6000);
  - `createHttpApp(env.db, Feature)` e `recordAppQueries`;
  - helper `get(path, scope)` igual ao de `rls-plans.test.ts:43-48`;
  - índices das 14 tabelas lidos de `pg_index`, como em `reloadPilotIndexes` (`:100-107`), com os conjuntos `companyLed` e `pointKeys` (PK de uma coluna `id`).
- [ ] 2. Casos:

```ts
/** `gate`: mais trabalho com RLS nesta consulta volta ao Arquiteto com medição (Spec 03, R11). */
type PlanCase = { run: () => Promise<unknown>; companies: () => string[]; tables: RegExp; gate?: true };
const T = /\b(stored_files|sale_order_codes|sales|sale_items|sale_installments|receivables|receivable_movements|finance_manual_\w+|sale_status_history|sale_reference_history|company_settings)\b/;
const CASES: Record<string, PlanCase> = {
  'sales-list': { run: get('/sales', 'company'), companies: () => [a], tables: T, gate: true },
  'receivables-list': { run: get('/finance/receivables', 'company'), companies: () => [a], tables: T, gate: true },
  'sales-overview': { run: get('/sales/overview?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: T },
  'finance-overview-ledger': { run: get('/finance/overview/ledger?companyIds={A},{A2}', 'overview'), companies: () => [a, a2], tables: T },
  'sales-report': { run: get('/reports/closed-services?from=2026-01-01&to=2026-12-31', 'company'), companies: () => [a], tables: T },
  'files-list': { run: get('/files', 'company'), companies: () => [a], tables: /\bstored_files\b/ },
};
```

- [ ] 3. Para cada caso e cada consulta capturada:
  - `compareUnbounded(...)` com `addedByRls(withRls, withoutRls)` igual a `[]`;
  - `comparePlans(...)` sem `Seq Scan` nas 14 tabelas;
  - todo nó sobre índice de uma das 14 tabelas usa índice de `companyLed`, com o sufixo `[policy]`. A exceção é `Index Scan` ou `Index Only Scan` sobre um índice de `pointKeys` (busca pontual: no máximo uma linha por laço);
  - `relationsOf(withRls)` igual a `relationsOf(withoutRls)` (relações iguais com e sem RLS);
  - `compareBuffers(...)`: `withRls ≤ max(ceil(withoutRls × 1,10), withoutRls + 16)` (gate por páginas lidas);
  - `matchSnapshot(\`${PLANS}${name}.json\`, stable(plans.map(relationsOf)))`. O snapshot guarda só as relações.
  - um teste à parte: o `show jit` do papel app dá `off` (R7b).

  **Código para `sales-finance-plans.test.ts` (decisões do Arquiteto, 14/12: `pointKeys`; depois, relações e páginas lidas no lugar da forma):**
  - declare `let pointKeys: Set<string>;`;
  - no `beforeAll`, use a consulta:

```ts
  const rows = await env.client<{ name: string; company_led: boolean; point_key: boolean }[]>`
    select i.indexrelid::regclass::text as name, coalesce(a.attname = 'company_id', false) as company_led,
      coalesce(i.indisprimary and i.indnkeyatts = 1 and a.attname = 'id', false) as point_key
    from pg_index i left join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
    where i.indrelid = any(${SALES_FINANCE_TABLES.map((table) => `public.${table}`)}::regclass[])`;
  companyLed = new Set(rows.filter((row) => row.company_led).map((row) => row.name));
  pointKeys = new Set(rows.filter((row) => row.point_key).map((row) => row.name));
  tableIndexes = new Set(rows.map((row) => row.name));
```

  - em `violations`, logo depois de `if (index === undefined || !tableIndexes.has(index)) return [];`:

```ts
    // R11 (14/12): busca pontual pela PK de uma coluna (`id`) lê no máximo uma linha por laço; a policy como Filter não amplia a leitura.
    if (pointKeys.has(index) && /^Index (Only )?Scan /.test(node)) return [];
```

  - remova o `expect(planShape(...))`, o import de `planShape` e o campo `estimateFlip`;
  - em `plan-capture.ts`, acrescente (export novo, sem mudar os existentes):

```ts
/**
 * Spec 03, R11: páginas lidas (shared hit + read) pelo SQL executado com as configurações de produção, numa transação desfeita.
 * Mede o trabalho, que não depende do desempate do planner entre Bitmap e Index Scan nem entre índices equivalentes.
 */
async function analyzedBuffers(sql: Sql, captured: RecordedQuery): Promise<number> {
  type Buffers = { 'Shared Hit Blocks'?: number; 'Shared Read Blocks'?: number };
  const rollback = new Error('rollback');
  let plan: Buffers | undefined;
  await sql.begin(async (tx) => {
    const [row] = await tx.unsafe(`explain (analyze, buffers, format json) ${captured.query}`, captured.parameters as never[]);
    plan = (row['QUERY PLAN'] as { Plan: Buffers }[])[0].Plan;
    throw rollback;
  }).catch((error: unknown) => { if (error !== rollback) throw error; });
  return (plan?.['Shared Hit Blocks'] ?? 0) + (plan?.['Shared Read Blocks'] ?? 0);
}

/** O mesmo SQL executado como dono (sem RLS) e como gestaonf_app com o contexto da requisição. */
export async function compareBuffers(admin: Sql, appClient: Sql, context: TenantContext, captured: RecordedQuery) {
  return {
    withoutRls: await analyzedBuffers(admin, captured),
    withRls: await runWithContext(context, () => analyzedBuffers(contextualClient(appClient), captured)),
  };
}
```

  - em `sales-finance-plans.test.ts`, acrescente:

```ts
/** Relações da 03 acessadas, ordenadas: sem o tipo do nó e sem o índice (o Bitmap Index Scan não tem relação e sai). */
const relationsOf = (nodes: string[]) => nodes
  .map((node) => SALES_FINANCE_TABLES.find((table) => node.includes(` ${table} `) || node.endsWith(` ${table}`)))
  .filter((table): table is (typeof SALES_FINANCE_TABLES)[number] => table !== undefined).sort();
```

    e, no laço de cada consulta, no lugar do `planShape`:

```ts
      expect(relationsOf(plan.withRls), `${name}: relações com e sem RLS`).toEqual(relationsOf(plan.withoutRls));
      const buffers = await compareBuffers(env.client, appClient, context, query);
      expect(buffers.withRls, `${name}${planCase.gate ? ' (gate)' : ''}: páginas lidas com RLS (sem: ${buffers.withoutRls})`)
        .toBeLessThanOrEqual(Math.max(Math.ceil(buffers.withoutRls * 1.1), buffers.withoutRls + 16));
      plans.push(relationsOf(plan.withRls));
```

    e grave o snapshot com `matchSnapshot(\`${PLANS}${name}.json\`, stable(plans))`, sem a variável antiga de nós.
  - em `sales-finance-seed.ts`, reverta o ID determinístico das vendas clonadas (`md5('sfvol:' ...)` volta a ser o UUID aleatório anterior) e o comentário que promete planos iguais entre execuções.
  - apague os 6 JSON de `tests/rls/plans/sales-finance/` antes do passo 5.
  - acrescente depois do `describe`:

```ts
it('R7b: o papel app roda com o JIT desligado', async () => {
  const [row] = await roleClientsOf(env.db).appClient`show jit`;
  expect(row.jit).toBe('off');
});
```

  **Se qualquer caso falhar em páginas lidas, relações, `addedByRls` ou na regra do índice:** pare, registre os dois planos e as páginas e tempos de `EXPLAIN (ANALYZE, BUFFERS)` com e sem RLS, e devolva ao Arquiteto. Nos casos com `gate` (listagens de vendas e recebíveis), essa é a condição do gate da R11. Não crie índice, não ajuste o limite e não rode `RLS_PLANS_UPDATE=1` por conta própria.
- [ ] 3b. **Ledger (R11b, T-V10).**
  1. **Caracterização primeiro.** Em `tests/rls/sales-finance-entrypoints.test.ts`, crie o caso T-V10 e rode-o **antes** de mexer no serviço. Tem de passar.
     - Preparo (admin): `update companies set timezone = 'Pacific/Kiritimati' where id = A2`. Pegue uma parcela em aberto (`remaining > 0`) de A e uma de A2. Em cada empresa, ponha o `due_on` de uma delas em ontem e o de outra em hoje, no fuso da empresa. Calcule com `new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())`.
     - Chamada: `runWithContext({ kind: 'user', userId: owner, companyIds: [a, a2] }, () => ledger.listForCompanies([a, a2], <input padrão do controller>))`, mais o `summaryForCompanies` com os filtros padrão.
     - Asserções:
       - `companyToday` de cada item igual ao hoje do fuso da empresa;
       - a parcela de ontem com `isOverdue` verdadeiro e a de hoje com falso;
       - o `overdueAmount` do resumo inclui a de ontem e não a de hoje.
     - Se o nome dos campos for outro, use o real e registre.
  2. **Implementação.** Em `src/finance/finance-ledger.service.ts`, troque o corpo de `candidates()` por:

```ts
  // Spec RLS 03, R11b: o "hoje" de cada empresa sai de um CTE materializado com só as empresas pedidas, lido uma vez. Com a policy
  // de companies (InitPlan sem estimativa), o join direto por linha virava uma busca em companies por linha do ledger (+36% de páginas).
  const today = sql`company.today`;
  const overdue = sql`p.remaining_amount > 0 AND p.due_on IS NOT NULL AND p.due_on < ${today}`;
  return sql`WITH company_day AS MATERIALIZED (
      SELECT id, (${now.toISOString()}::timestamptz AT TIME ZONE COALESCE(timezone, 'America/Sao_Paulo'))::date AS today
      FROM companies WHERE id IN (${sql.join(companyIds.map(id => sql`${id}::uuid`), sql`, `)})
    ),
    projection AS (${projection(companyIds)}),
    candidates AS (
      SELECT p.*, to_char(${today}, 'YYYY-MM-DD') AS company_today, (${overdue}) AS is_overdue, COALESCE((${conditions(filters, overdue)}), FALSE) AS matches_filter
      FROM projection p JOIN company_day company ON company.id = p.company_id
    )`;
```

     A assinatura, `readList`, `summaryForCompanies` e o resto do arquivo não mudam.
  3. Rode de novo `sales-finance-entrypoints.test.ts`: T-V1 e T-V10 verdes.
  4. Rode `sales-finance-plans.test.ts` **cinco vezes**, cada uma num banco novo: 7/7 em todas, sem mudar o limite do gate.
     - O snapshot do ledger não muda, porque `companies` não é tabela da 03.
     - Se o gate do ledger ainda falhar em alguma rodada, pare e devolva com o `EXPLAIN (ANALYZE, BUFFERS)` dela.
- [ ] 4. Em `rls-plans.test.ts`, deixe no `REFERENCE` só `crm-overview-opportunities` (da 04) e apague os 3 JSON de referência da 03. Registre que o F7 da 03 compara com e sem RLS no mesmo banco, com volume, o que substitui a referência anterior.
- [ ] 5. Rode `sales-finance-plans.test.ts` cinco vezes. A primeira grava os snapshots, as outras quatro têm de passar sem gravar, cada uma num banco novo, depois `rls-plans.test.ts`, `links-plans.test.ts`, `invitations-plans.test.ts` e `migrations-owner.test.ts`. Se algum caso `PILOT` do `rls-plans` mudar por causa de uma junção com tabela da 03, pare e devolva ao Arquiteto.

### Tarefa 10: pontos de entrada (T-V1, T-V2, T-V5 e T-V6)

**Arquivo:** criar `tests/rls/sales-finance-entrypoints.test.ts`, com `seedSalesFinance` e um app com os módulos de vendas, financeiro e relatórios.

- [ ] 1. T-V1:
  - `runWithContext(companyContext(a, owner), () => app.get(SalesService).overview([a, b], <input padrão>))` devolve só linhas de A;
  - o mesmo vale para `app.get(FinanceLedgerService).listForCompanies([a, b], <input padrão>)`;
  - pela rota, `GET /sales/overview?companyIds={A},{A2}` com o token do dono traz A e A2;
  - pela rota, `?companyIds={A},{B}` com o mesmo token devolve o status atual do guard. Anote no Registro o que o código atual responde e mantenha o mesmo status;
  - para o input padrão, use o `parseInput(listSalesOverviewSchema, {})` e o `financeLedgerOverviewListSchema` dos controllers.
- [ ] 2. T-V2:
  - `GET /reports/closed-services?...`, `GET /reports/closed-services/pdf?...` e `GET /reports/overview/closed-services/csv?companyIds={A},{A2}` (rotas em `reports*.controller.ts`) com o token do dono: o payload (texto do CSV; para o PDF, só o status 200 e o `content-type`) não contém `B-MARCA` e o CSV contém `A-MARCA`;
  - com o token de `ownerB`, `x-company-id: A` mantém a negação atual.
- [ ] 3. T-V5: localize o fixture de `tests/nfse-sale-auto-cancel.test.ts` que cria um evento de cancelamento com `cancelSale` para uma venda. Reaproveite-o como import ou copie só a preparação. Monte o evento em B, e então:
  - `runWithContext({ kind: 'job', userId: null, companyIds: [a] }, () => service.apply(b, eventB))` rejeita (ou devolve `'DONE'` sem efeito), e a venda de B continua com o status anterior (leitura pelo admin);
  - o controle `runWithContext({ kind: 'job', userId: null, companyIds: [b] }, ...)` aplica o efeito atual.

  O serviço é construído com `appDatabaseOf(env.db)`. Se o fixture exigir admin, pare e registre o motivo.
- [ ] 4. T-V6:

```ts
it('T-V6: o código de B não colide em A; repetir o código de A dá 23505', async () => {
  const [codeB] = await env.client`select order_code from sale_order_codes where company_id = ${b} limit 1`;
  const [codeA] = await env.client`select order_code from sale_order_codes where company_id = ${a} limit 1`;
  const app = contextualClient(roleClientsOf(env.db).appClient);
  await runWithContext(companyContext(a, owner), async () => {
    await app`insert into sale_order_codes (company_id, order_code, sale_id) values (${a}, ${codeB.order_code}, gen_random_uuid())`;
    await expectPgError(app`insert into sale_order_codes (company_id, order_code, sale_id) values (${a}, ${codeA.order_code}, gen_random_uuid())`, '23505');
  });
});
```

  Se o código de B coincidir com um de A, sorteie outro código de B. `expectPgError` vem de `pg-error.ts`.
- [ ] 5. Rode o arquivo: verde.

### Tarefa 11: suíte como app e inventário de fixtures (R12)

- [ ] 1. `npm run backend:test`. Para cada falha, aplique a triagem:
  - chamada direta ou preparo: corrige só o teste, com `asCompany` ou `withContext` de `context-kit.ts`;
  - erro de RLS (`42501`, `rls_*`) em `app.inject`, no Nero, em worker ou em job: é caminho de produção. Pare e reporte com a pilha;
  - comportamento diferente sem erro de RLS: pare.
- [ ] 2. Inventário, sem converter nada: `Select-String -Path backend/tests -Recurse -Pattern 'adminContextDatabaseOf|as unknown as DatabaseService' -List`. Liste no Registro os arquivos que tocam as 14 tabelas e continuam como admin (Spec, R12; risco "fixtures em admin").
- [ ] 3. `npm run backend:typecheck` e `npm run db:check`.

### Tarefa 12: verificação final
- [ ] 1. Rode os arquivos da 03 juntos: `nero-media-context`, `nero-nfse-followup` (em `tests/`), `file-cleanup-system`, `files-complete-lease`, `sales-finance-policies`, `sales-finance-plans`, `sales-finance-entrypoints`, `rls-catalog` e `source-rules`.
- [ ] 2. `npm run backend:test` inteira, verde.
- [ ] 3. Critério 4 da Spec: leia cada bloco `transaction(` de `files.service.ts` e de `file-cleanup.ts` e confirme que nenhum contém `this.storage.`.
- [ ] 4. Preencha o Registro e a Autorrevisão.
- [ ] 5. **Checkpoint final com o Revisor** (funcionalidade integrada). Só depois siga para o checklist local.

---

## Checklist de implantação local
1. `docker compose ps postgres`. Se estiver parado: `npm run infra:up`.
2. `npm run db:migrate` (aplica a 0088 e a 0089 no Docker local; `DATABASE_URL`) e `npm run db:check`.
3. Na base local, `select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in (<14 tabelas>) order by 1;` mostra as 14 com `t` e `t`, e `select setconfig from pg_db_role_setting where setdatabase = (select oid from pg_database where datname = current_database()) and setrole = 0;` mostra `{jit=off}`.
4. `npm run backend:dev`. Com um usuário local, abra Vendas, Financeiro (recebíveis e lançamentos), Relatórios (CSV e PDF), Arquivos (envie um PDF: conclusão do upload) e Configurações. O log não pode ter `42501` nem `rls_`.
5. Worker local: confira um `files_cleanup` sem `file_cleanup_failed` em dois ciclos (2 minutos).

## Checklist de produção (fase B: 0088 e 0089; conduzido pelo Pedro)

**Pré-condição:** a fase A (E1) está publicada no Railway e verificada (Tarefa 5, item 4). Sem ela, a 0088 derruba a limpeza e a mídia do Nero.

- **Alvo:** Neon, projeto `twilight-wave-71434519`, branch `production`, us-east-1, host `ep-….us-east-1.aws.neon.tech`, banco `neondb`.
- **Parâmetros desta Spec:** N = **88**; `ultima` = **1797181975235**; branch de backup `antes-rls-03`.

1. **Conferência (SQL Editor do Neon, branch `production`):**
   ```sql
   select count(*) as migrations, max(created_at) as ultima from drizzle.__drizzle_migrations;
   -- espere 88 e 1797181975235
   select relname, relrowsecurity, relforcerowsecurity from pg_class
   where relname in ('stored_files','sale_order_codes','sales','sale_items','sale_installments','receivables','receivable_movements',
     'finance_manual_entries','finance_manual_installments','finance_manual_movements','finance_manual_commands',
     'sale_status_history','sale_reference_history','company_settings') order by 1;
   -- espere 14 linhas com f e f
   show jit;  -- informativo: anote (o Neon pode já estar com off)
   select pg_get_userbyid(datdba) from pg_database where datname = 'neondb';
   -- espere o mesmo usuário da URL do passo 4 (neondb_owner): a 0089 exige ser dono do banco; se não for, a transação desfaz a 0088 junto
   ```
   Se qualquer número divergir, pare.
2. **Backup:** criar o branch `antes-rls-03` a partir de `production` no console do Neon.
3. **Janela:** parar `api` e `worker` no Railway.
4. **Aplicação** (PowerShell, em `C:\Users\pedro\Documents\GitHub\GestaoNF`, numa janela nova):
   ```powershell
   $env:MIGRATION_DATABASE_URL = '<URL do neondb_owner, conexão direta, us-east-1>'
   npm run db:migrate            # tem de ser RECUSADO pela trava de ambiente
   $env:GESTAONF_CONFIRM_REMOTE_DB = '<host>/neondb'
   npm run db:migrate
   exit
   ```
5. **Conferência:**
   - o primeiro SQL dá **90** migrations e a `ultima` igual ao `when` da 0089 no journal;
   - `select setconfig from pg_db_role_setting where setdatabase = (select oid from pg_database where datname = 'neondb') and setrole = 0;` contém `jit=off`;
   - o segundo dá 14 linhas com `t` e `t`;
   - `select tablename, count(*) from pg_policies where tablename in (<14 tabelas>) group by 1 order by 1;` dá 2 para as 11 da R5 e 3 para `receivable_movements`, `finance_manual_movements` e `finance_manual_commands`.
6. **Deploy:** religar `api` e `worker` com o commit da E2 e da E3. A E3 muda uma consulta de runtime: o ledger (R11b), com o mesmo resultado. Na verificação, abra também o Financeiro multiempresa (ledger e resumo).
7. **Verificação:**
   - abrir Vendas, Financeiro, Relatórios e Arquivos com um usuário real;
   - enviar um PDF ao Nero;
   - logs de `api` e `worker` sem `42501`, `rls_`, `nero_nfse_followup_failed` ou `file_cleanup_failed` repetido por 15 minutos;
   - `show jit` por uma conexão da aplicação dá `off` (critério 7). Se a aplicação usa o pooler, conexões de servidor antigas podem manter o JIT ligado até serem recicladas: só desempenho, temporário.

**SQL de reversão (dono, SQL Editor):**
```sql
do $$ declare t text; begin
  foreach t in array array['stored_files','sale_order_codes','sales','sale_items','sale_installments','receivables','receivable_movements',
    'finance_manual_entries','finance_manual_installments','finance_manual_movements','finance_manual_commands',
    'sale_status_history','sale_reference_history','company_settings'] loop
    execute format('alter table public.%I no force row level security', t);
    execute format('alter table public.%I disable row level security', t);
  end loop; end $$;
-- Só se for preciso remover as policies também:
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('stored_files','sale_order_codes','sales','sale_items',
    'sale_installments','receivables','receivable_movements','finance_manual_entries','finance_manual_installments','finance_manual_movements',
    'finance_manual_commands','sale_status_history','sale_reference_history','company_settings') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop; end $$;
```

- **Reversão A:** o primeiro bloco. Mantém a entrada da 0088 no journal e a E1 ativa.
- **Reversão da 0089:** `alter database neondb reset jit;`. Vale para as sessões novas: reinicie `api` e `worker` no Railway.
- **Reversão B:** restaurar `production` a partir do branch `antes-rls-03`. Dados gravados depois do backup se perdem; só com decisão do Pedro.
- **Reversão C (fase A):** reverter o commit da E1. Não é recomendada, porque o bug da mídia volta.

---

## Registro da conferência E0
| Item | Esperado | Encontrado | Ação |
|---|---|---|---|
| 1 HEAD | `56a3c26` ou descendente | `56a3c26`; `git status --short` vazio (14/12) | ok |
| 2 journal | 88 entradas, `when` 1797181975235, sem 0088 | última `0087_rls_invitations.sql`; 88 entradas; `when` 1797181975235; sem 0088 | ok |
| 3 catálogo | `PENDING_LIMIT` 87; 12 protegidas; allowlist F2 em `:18-27` | `catalog.ts:43` `PENDING_LIMIT = 87`; `PLANNED['03']` em `:9`; 12 protegidas em `rls-catalog.test.ts:~31`; `rls-pilot-policies.test.ts:14` chama `protectedCompanyTables()`; `SYSTEM_ALLOWLIST` em `source-rules.test.ts:18-27` com 9 entradas (última `invitation-expiry-candidates.ts`) | ok |
| 4 `files.service.ts` | `:79`, `:137`, `:169`, `:229`, `:349`; um chamador de `cleanup` | linhas conferem; `PUT_LEASE_MS :31`, `databaseNow :32`, `putLeaseAvailable :39` (não exportados); `complete` faz `head`, `read` e `put` dentro de `transaction`; único chamador de `files.cleanup()`: `jobs/file-cleanup-worker.service.ts:14` | ok |
| 5 mídia | `storePending :224`, `hasStored :327`; sem contexto em `nilo.service.ts:527-541` | confere, sem `runWithContext`; `tenantContextOf` em `execution-context.ts:29` | ok |
| 6 kit | `storage?: boolean`; app sem `asAdmin`; cenário do PDF (nome e linhas) | `storage?: boolean`, `FakeDownload`, `FakeFiles`, montagem ~`:218`; o kit já expõe `media`; `createHttpApp` sem `asAdmin`. O primeiro `it` após `:1840` (`:1921`) chama `storePending` direto com 3 empresas e não serve. Cenário: `describe('uma empresa só (D15)')` `:2199`, `it('o arquivo é guardado na chegada e a confirmação não baixa de novo')` `:2204-2219` (`pdfEvent('unica.pdf')`, `turnWith`; B e C revogadas no `beforeAll`) | desvio de linha registrado; T-V4 usa esse cenário com `storage:'real'`, `companies:['A']` |
| 7 R2 | assinaturas e timeouts de `head` e `read` | `head` 15 s (`:25`); `read` 30 s (`:31`); `remove` 15 s (`:92`); `put` (`:83`) aceita `abortSignal`, padrão `AbortSignal.timeout(R2_PUT_TIMEOUT_MS)` (30 s). `CLEANUP_GRACE_MS` 60 s → `COMPLETE_LEASE_MS` 120 s; no pior caso (`head` + `read` esgotados) sobram 15 s ao `put` | ok; o 503 do caso extremo já está na R3 |
| 8 `EXPIRED` | outros gravadores | só `files.service.ts:371`, que grava `objectDeletedAt` no mesmo `patch`; `received-media :379` e `:484` só leem | ok |
| 9 índices | tabelas sem índice que começa por `company_id` | nenhuma: as 14 têm ao menos um (`company_settings`, `finance_manual_commands` e `sale_order_codes` pela PK) | nada a registrar |
| 10 módulos | `worker.module` importa `FilesModule` | `worker.module.ts:9` (usado em `:35`); `SystemDatabaseService` global em `database.module.ts:32-33` | ok |
| 11 leitores | contexto confirmado em cada um | Com contexto: `nfse-worker` (`inCompany`, `:27-29`); `accountant-xml-delivery` (job por empresa, `:133`, com a falha em `:203` dentro dele); `accountant-xml-candidates` (`system`); `whatsapp-document-access` (job, `:18`); `finance-dates` (HTTP e Nero). **Sem contexto:** `nfse-followup.service.ts`, `facts()` (`:124-146`, `sales` em `:131` e `:137`). Os demais workers de `jobs/` não leem as 14 tabelas. | Arquiteto, 14/12: Tarefa 4b (R1b) |
| 12 F7 | nomes das referências e dos helpers | `tests/rls/plans/reference/`: `sales-list.json`, `finance-overview-ledger.json`, `sales-report.json` (e `crm-overview-opportunities.json`); `links-plans.test.ts`: `capturedFor :60`, `addedByRls :68`, `stable :73`, `matchSnapshot :74`; `compareUnbounded` em `plan-capture.ts:68` | ok |
| 13 T-V4 vermelho | falha copiada | antes da R1: `nero-media-context.test.ts:22`, esperado `mediaStatus: 'STORED'`, recebido `mediaStatus: 'FAILED'`, `mediaError: 'FAILED'`; verde (1/1) depois da R1 | ok (log `nero_media_store_failed` não capturado localmente) |
| 13b T-V9 vermelho | falha copiada (Tarefa 4b, passo 2) e prova da Tarefa 8, passo 6b | antes da R1b, com `sales` sob a R5 simulada: 13/13 falharam só no varredor, sem erro de preparo (ex.: `:84` sem a mensagem final; `:158` `[]` em vez de `nero-nfse:<id>:waiting`; linha `PENDING` em vez de `CANCELED/ACCESS_REVOKED`); dezenas de `nero_nfse_followup_failed` (o log só traz `errorType`); verde 13/13 depois da R1b. Prova 6b (com a 0088 real): simulação removida, arquivo idêntico ao original; `nero-nfse-followup` 13/13 e `billing-enforcement-nero-workers` 24/24; com `facts()` revertido para `return this.readFacts(row);` 13/13 falharam no mesmo padrão; restaurado, 13/13 | ok |
| 14 corpos HTTP do seed | arquivos e linhas | nenhum teste HTTP anterior com esses corpos (só `tests/company-settings.test.ts`, que chama o serviço); corpos derivados dos schemas zod: `sales/sales.schemas.ts` (`createSaleSchema`, `updateSaleSchema`, `confirmSaleSchema`, `receiptSchema`), `finance/finance-manual.schemas.ts` (`manualCreateSchema`, `manualSettleSchema`), `companies/company-settings.schemas.ts` | cliente, serviço e os 2 `stored_files` por insert do administrador, como `seedPilot` |
| Desvios de nome (Tarefas 3, 6, 9 e 10) | | T3: `Date` no CASE do `claim` virou `${now.toISOString()}::timestamptz` (postgres.js não serializa `Date` em `sql` cru); controle "READY com `saleId`" virou READY com `unattachedExpiresAt` futuro (alternativa do Plan). T6: no volume, `sales.idempotency_key` = `v.id` e `receivable_movements.idempotency_key` por `remap`, por unicidade. T8: 31 `CREATE POLICY`, não 25 (Plan corrigido); `when` da 0088 = 1797260795755; `meta/0088_snapshot.json` gerado. T9a: 0089 com idx 89, `when` 1797262741675, `ALTER DATABASE` ok na transação do migrator. T10: `?companyIds=A,B` com token do dono de A/A2 dá 403 (guard atual); `x-company-id: A` com token de `ownerB` dá 403; `closed-services` não tem CSV overview, então o T-V2 usa `GET /reports/customers.csv` e `/reports/overview/customers/csv?companyIds=A,A2&scopeVersion=...` (marcas `Empresa A-MARCA`, `A2-MARCA`, `B-MARCA`), e o JSON/PDF de `closed-services` por `/reports/closed-services` e `/pdf`; T-V5: `apply(B, eventoB)` em job de A rejeita (venda de B segue CONFIRMED, `saleEffect` nulo), controle em job de B aplica `SALE_CANCELED`; T-V6: código novo em A ok, repetido dá 23505. T-V10: lançamentos manuais novos por HTTP (as parcelas do seed já estavam pagas); campos reais `companyToday` no item, `isOverdue`/`dueOn` em `installments[]`/`payments[]`, resumo `revenue.overdueAmount`. R12: `FakeFiles.storeReceivedFile` em `nero-multicompany.test.ts:2097` passou para dentro de `asCompany` (só o teste) | aceitos |
| Fixtures admin restantes (Tarefa 11) | | continuam admin e tocam as 14 tabelas (referências): `nfse-production.test.ts` (13), `nero-multicompany.test.ts` (9), `nero-company-isolation.test.ts` (8), `company-settings.test.ts` (5), `nfse-fixtures.ts` (3), `nero-sales-fixture.ts` (3), `accountant-xml-automation.test.ts` (2); outros 13 arquivos usam o padrão admin sem tocar essas tabelas | registrado, sem conversão (fora do escopo) |
| Remoção das 3 referências da 00 (Tarefa 9) | | `sales-list.json`, `finance-overview-ledger.json` e `sales-report.json` apagados; `REFERENCE` do `rls-plans.test.ts` só com `crm-overview-opportunities`, com comentário de que o F7 da 03 (com e sem RLS no mesmo banco, com volume) substitui a referência | ok; `rls-plans` 8/8 |
| Gate R11 (14/12) | receivables-list: PK isenta (D1); ledger: estimateFlip + 0089 (D2) | medições do Arquiteto: ledger com RLS 333,9 ms com JIT x 142,9 ms sem JIT (sem RLS 133,5/136,8); custo 50.881 → 199.950; buffers 40.702 x 41.007; receivables 0,93 x 1,19 ms, buffers 484 | Tarefas 9a e 9 |
| F7 instável (14/12) | forma trocada por relações e páginas lidas; seed revertido; snapshots regravados | 3 bancos: razão ≤ 1,02, +5 páginas; antes, 1 de 9 rodadas passava (Bitmap x Index Scan no mesmo índice, inclusive sem RLS; desempate entre índices por empresa) | Tarefa 9 |
| Gate do ledger instável (14/12) | join com companies por linha (estimativa da policy da 01); R11b | 8 bancos: resultados idênticos; laço forçado: companies 7.506 → 1 laço; antes, 2 de 5 rodadas com 55,7 mil x 41 mil páginas | Tarefa 9, passo 3b |
| Verificação final (14/12) | | T-V10 8/8 antes e depois da R11b; `sales-finance-plans` 7/7 em 5 bancos novos; `rls-plans` 8/8, `links-plans` 4/4, `invitations-plans` 4/4, `migrations-owner` 2/2; Tarefa 12 passo 1: 9 arquivos, 73/73; suíte inteira 127 passed + 9 skipped (136), 1692 passed + 58 skipped (1750); typecheck e `db:check` ok; critério 4 conferido | antes do Checkpoint final |

## Autorrevisão de cobertura
| Requisito ou risco da Spec | Tarefa | Prova |
|---|---|---|
| R1 mídia do Nero | 1, 2 e 8.6 | T-V4 (vermelho e depois verde, inclusive com a 0088) |
| R1b acompanhamento de NFS-e do Nero | 4b e 8.6b | T-V9 (vermelho com a R5 simulada em `sales`, verde, e prova por reversão com a 0088) |
| R2 limpeza no `system` | 3 | T-V3 (a) a (e), F2 |
| R3 `complete()` com lease | 4 | T-V8 (a) a (e) |
| R4 E1 sem migration | 5 | `db:check` sem migration nova; fase A |
| R5, R6 e R7 migration | 8 | contagens do passo 3; F1; kit |
| R7b JIT desligado | 9a e 9 | `show jit` no F7; `setconfig` no F8; checklists local e de produção |
| R6 imutabilidade | 7 | T-V7 |
| R8 catálogo | 7 | `rls-catalog.test.ts` (26 protegidas, negativos R6) |
| R9 sem mecanismo | 10 | T-V1, T-V2, T-V5 e T-V6 |
| R10 sem regra nova | 4 e 11 | mensagens iguais no T-V8; suíte verde |
| R11 F7 | 9 | sales-finance-plans.test.ts: addedByRls, sem Seq Scan, regra do índice, relações iguais e gate por páginas lidas; 5 execuções verdes |
| R11b ledger | 9.3b | T-V10 (caracterização antes e depois); gate de páginas do F7 em 5 execuções |
| R12 triagem | 11 | Registro |
| Subestimativa | 9 | gate devolvido ao Arquiteto |
| Fixtures em admin | 1, 3, 4, 10 e 11 | testes novos como app; inventário |
| Disputa limpeza × envio | 3 e 4 | T-V3 (c), T-V8 (b) e (e) |
| `remove` além do lease | 3 | finalização por token, T-V3 (d) |
| Bug em produção | 5 | fase A antes da fase B |

**Lacunas conhecidas:**
- CSV em `repeatable read` (fora do escopo).
- Tabelas de cobrança (Spec 10).
- FK do inbox (07b).
- O T-V5 depende do fixture de `nfse-sale-auto-cancel.test.ts`. Se ele exigir admin, o caso volta ao Arquiteto.

**Placeholders:** o único texto a preencher é o do Registro E0. Os pontos "conferir na Tarefa 0" têm a regra de divergência das Regras de execução: se mudou só o nome, use o real e registre; se mudou a semântica, pare.
