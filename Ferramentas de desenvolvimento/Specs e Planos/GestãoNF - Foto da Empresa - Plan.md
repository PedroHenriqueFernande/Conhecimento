# GestãoNF - Foto da Empresa - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Spec aprovada:** [[GestãoNF - Foto da Empresa - Spec]] · **Projeto:** [[GestãoNF]] · Repositório `C:\Users\pedro\Documents\GitHub\GestaoNF`

**Goal:** proprietário/administrador envia, troca e remove a foto da empresa (WebP 1080 + miniatura 128), exibida no header, no dropdown, na lista de `/empresa` e no modal, com fallback por iniciais.

**Architecture:** tabela `company_logo_files` + `companies.logo_id` com FK composta; `CompanyLogoService`/`CompanyLogoController` no módulo `companies`, reutilizando `R2StorageService` e uma normalização de imagem compartilhada com o avatar (`files/image-normalize.ts`); worker de limpeza próprio. Frontend com `CompanyLogo` (uma consulta em lote de links) e `CompanyLogoField` (envio imediato).

**Tech Stack:** NestJS 12 + Fastify, Drizzle 0.45 + PostgreSQL, sharp 0.35.5, AWS SDK S3 (R2), React 19 + TanStack Query 5.104.1, Vitest, Playwright 1.63.

---

## Regras de execução

- **Sem commits.** Nenhum agente executa `git commit`/`git add`. Cada "checkpoint" é uma verificação; as alterações ficam no working tree.
- **Working tree preexistente:** `frontend/src/components/CompanyPicker.tsx` e `frontend/src/components/workspace-header.css` têm alterações não commitadas (badge `.header-company__badge` 32 px com iniciais, `.header-company__initials` 34 px). Edite **a partir desse estado**; nunca `git checkout`/`git restore` nesses arquivos. Antes da Etapa 4, rode `git diff --stat frontend/src/components` e confirme que as alterações continuam lá.
- Comandos rodam na raiz do repositório. Pré-requisito dos testes de backend: PostgreSQL ativo (`npm run infra:up`) e `DATABASE_URL` no `.env` da raiz; cada arquivo de teste cria e apaga um banco isolado.
- Comandos verificados nos `package.json`:
  - Teste de um arquivo backend: `npm run test -w backend -- tests/<arquivo>.test.ts`
  - Suíte backend: `npm run backend:test`
  - Typecheck: `npm run backend:typecheck`, `npm run frontend:typecheck`, `npm run db:typecheck` (ou `npm run typecheck`)
  - Migration: `npm run db:generate`, `npm run db:check`, `npm run db:migrate` (aplica no banco local; aditiva)
  - Build frontend: `npm run frontend:build`
  - E2E: com o frontend em execução (`npm run frontend:dev`, porta 3001), `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts`

## Pontos resolvidos que a Spec deixou para o Plan

1. **`refetchInterval` na TanStack Query 5.104.1**: confirmado em `node_modules/@tanstack/query-core/build/modern/hydration-*.d.ts:2039`, `refetchInterval?: number | false | ((query: Query<...>) => number | false | undefined)`. `staleTime` também aceita função (`StaleTimeFunction`). O `CompanyLogo` usa as duas formas de função, sem timers manuais.
2. **Playwright usa rotas simuladas**, não API real: `frontend/e2e/*.spec.ts` interceptam `**:4030/**` com `page.route` e respondem JSON com cabeçalhos CORS (`localWebOrigin` de `frontend/e2e/origin.ts`); o PUT do R2 é simulado em `https://uploads.example.test/**` e downloads em `https://downloads.example.test/**` (padrão de `e2e/sale-attachments.spec.ts`). O novo spec segue o mesmo padrão. O app roda em `StrictMode` (`frontend/src/main.tsx:47`): efeitos montam duas vezes em dev, e o `CompanyLogoField` foi desenhado para isso (Task 15).
3. **sharp 0.35.5**: `sharp(Array<SharpInput>, { join: { animated: true } })` existe (gera imagem animada para teste) e `withMetadata({ orientation })` existe (`node_modules/sharp/lib/index.d.ts:756`).
4. **CORS da API** já permite `PUT` (`backend/src/main.ts:27`).

## Mapa de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `backend/src/files/image-normalize.ts` | Criar | Tipos/limites de entrada, schema de reserva, presets (avatar, logo) e `normalizeImage` |
| `backend/src/profile/avatar-content.ts` | Remover | Substituído por `image-normalize.ts` |
| `backend/src/profile/profile.service.ts` | Modificar | Usar `normalizeImage(..., AVATAR_IMAGE)` |
| `backend/src/profile/profile.schemas.ts` | Modificar | `beginAvatarUploadSchema` = schema compartilhado |
| `backend/database/src/schema.ts` | Modificar | `companyLogoFiles`, `companies.logoId` + FK composta |
| `backend/database/drizzle/00NN_*.sql` | Gerar | Migration aditiva |
| `backend/src/companies/company-access.ts` | Criar | Regra única "quem gerencia a empresa" (OWNER/ADMIN) |
| `backend/src/companies/companies.service.ts` | Modificar | Usar `company-access.ts`; `logoId` em `list` |
| `backend/src/companies/company-logo.schemas.ts` | Criar | Schemas HTTP da foto |
| `backend/src/companies/company-logo.service.ts` | Criar | Reserva, finalização, associação, links em lote, limpeza |
| `backend/src/companies/company-logo.controller.ts` | Criar | Rotas HTTP da foto |
| `backend/src/companies/companies.module.ts` | Modificar | Importar `FilesModule`; registrar e exportar o serviço |
| `backend/src/jobs/company-logo-cleanup-worker.service.ts` | Criar | Limpeza periódica |
| `backend/src/jobs/worker.module.ts` | Modificar | Registrar worker e `CompaniesModule` |
| `backend/tests/image-normalize.test.ts` | Criar | Caracterização do avatar + variantes da logo |
| `backend/tests/company-logo.test.ts` | Criar | Integração HTTP + PostgreSQL + R2 simulado |
| `frontend/src/api/signed-upload.ts` | Criar | `putSignedUpload` (movido de `upload-avatar.ts`) |
| `frontend/src/features/profile/upload-avatar.ts` | Remover | Movido |
| `frontend/src/features/profile/ProfilePage.tsx` | Modificar | Importar `putSignedUpload` |
| `frontend/src/api/client.ts` | Modificar | `logoId`, tipos e operações da foto |
| `frontend/src/components/CompanyLogo.tsx` | Criar | Hook do link e componente com fallback |
| `frontend/src/components/CompanyPicker.tsx` | Modificar | `CompanyLogo` no badge e nas opções |
| `frontend/src/components/workspace-header.css` | Modificar | Imagem e modificador `is-image` |
| `frontend/src/features/companies/CompanyLogoField.tsx` | Criar | Envio/troca/remoção no modal |
| `frontend/src/features/companies/company-logo.css` | Criar | Estilos do campo e do logo na lista |
| `frontend/src/features/companies/CompanyPage.tsx` | Modificar | Lista, modal, fluxo de criação, `logoId` no resumo |
| `frontend/e2e/company-logo.spec.ts` | Criar | E2E com rotas simuladas |

## Etapas para o ciclo Implementador → Revisor

| Etapa | Tarefas | Foco da revisão |
|---|---|---|
| 1. Normalização compartilhada | 1–3 | Avatar idêntico (caracterização), variantes, mensagens |
| 2. Banco | 4 | Constraints, FK composta, migration aditiva |
| 3. API e worker | 5–11 | Autorização, isolamento entre empresas, concorrência, idempotência, limpeza |
| 4. Frontend | 12–16 | Estado, cache, StrictMode, acessibilidade, preservação do working tree |
| Final | 17 | Critérios de aceite da Spec, suítes completas |

---

## Etapa 1 — Normalização compartilhada

### Task 1: Testes de caracterização do avatar (antes de mover o código)

**Files:**
- Create: `backend/tests/image-normalize.test.ts`

- [ ] **Step 1: Escrever os testes contra o código atual**

```ts
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { normalizeAvatar } from '../src/profile/avatar-content.js';

const image = (width: number, height: number, format: 'png' | 'jpeg' | 'webp' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#147b92' } }).toFormat(format).toBuffer();

describe('avatar (caracterização do comportamento atual)', () => {
  it('reduz para caber em 512 sem ampliar e gera WebP', async () => {
    const big = await normalizeAvatar(await image(2000, 1000), 'image/png');
    expect([big.width, big.height]).toEqual([512, 256]);
    expect((await sharp(big.body).metadata()).format).toBe('webp');
    const small = await normalizeAvatar(await image(100, 80, 'jpeg'), 'image/jpeg');
    expect([small.width, small.height]).toEqual([100, 80]);
    const webp = await normalizeAvatar(await image(600, 600, 'webp'), 'image/webp');
    expect([webp.width, webp.height]).toEqual([512, 512]);
  });
  it('aplica a orientação EXIF e remove metadados', async () => {
    const input = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#ffffff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const out = await normalizeAvatar(input, 'image/jpeg');
    expect([out.width, out.height]).toEqual([100, 300]);
    const meta = await sharp(out.body).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });
  it('recusa entradas inválidas com as mensagens atuais', async () => {
    await expect(normalizeAvatar(Buffer.alloc(0), 'image/png')).rejects.toThrow('Tamanho de imagem inválido');
    await expect(normalizeAvatar(Buffer.alloc(5 * 1024 * 1024 + 1, 1), 'image/png')).rejects.toThrow('Tamanho de imagem inválido');
    await expect(normalizeAvatar(Buffer.from('fake'), 'image/png')).rejects.toThrow('O conteúdo não corresponde a JPEG, PNG ou WebP');
    await expect(normalizeAvatar(await image(10, 10, 'jpeg'), 'image/png')).rejects.toThrow('O conteúdo não corresponde a JPEG, PNG ou WebP');
    const frame = await image(10, 10);
    const animated = await sharp([frame, frame], { join: { animated: true } }).webp().toBuffer();
    await expect(normalizeAvatar(animated, 'image/webp')).rejects.toThrow('Imagem inválida, animada ou acima dos limites');
    const huge = await sharp({ create: { width: 5000, height: 4001, channels: 3, background: '#000000' } }).png().toBuffer();
    await expect(normalizeAvatar(huge, 'image/png')).rejects.toThrow('Imagem inválida, animada ou acima dos limites');
  });
});
```

- [ ] **Step 2: Rodar e confirmar que passa (caracterização, não TDD)**

Run: `npm run test -w backend -- tests/image-normalize.test.ts`
Expected: 3 testes PASS. Se algum falhar, o teste descreve errado o comportamento atual: ajuste o **teste** (nunca `avatar-content.ts`) e registre o motivo para o Revisor.

- [ ] **Step 3: Checkpoint**: `git status` mostra só o novo teste, além das alterações preexistentes.

### Task 2: Criar `image-normalize.ts` e migrar o avatar

**Files:**
- Create: `backend/src/files/image-normalize.ts`
- Modify: `backend/src/profile/profile.service.ts` (import da linha 7; chamada da linha 59)
- Modify: `backend/src/profile/profile.schemas.ts:5-8`
- Delete: `backend/src/profile/avatar-content.ts`
- Modify: `backend/tests/image-normalize.test.ts` (import)

- [ ] **Step 1: Trocar o import do teste para o novo módulo (vai falhar)**

Substitua a linha `import { normalizeAvatar } from '../src/profile/avatar-content.js';` por:

```ts
import { AVATAR_IMAGE, normalizeImage } from '../src/files/image-normalize.js';
const normalizeAvatar = async (body: Buffer, mime: string) => (await normalizeImage(body, mime, AVATAR_IMAGE))[0];
```

Run: `npm run test -w backend -- tests/image-normalize.test.ts`
Expected: FAIL (módulo `../src/files/image-normalize.js` não encontrado).

- [ ] **Step 2: Criar `backend/src/files/image-normalize.ts`**

```ts
import sharp from 'sharp';
import { z } from 'zod';
import { InvalidStoredContent } from './r2-storage.service.js';

export const IMAGE_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageUploadMime = typeof IMAGE_UPLOAD_TYPES[number];
export const IMAGE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const IMAGE_MAX_PIXELS = 20_000_000;

export const beginImageUploadSchema = z.strictObject({
  mimeType: z.enum(IMAGE_UPLOAD_TYPES),
  sizeBytes: z.number().int().min(1).max(IMAGE_UPLOAD_MAX_BYTES),
});
export type BeginImageUpload = z.infer<typeof beginImageUploadSchema>;

export type ImageVariant = { size: number; fit: 'inside' | 'cover'; quality: number; maxBytes: number };
export type ImageProfile = { minSide?: number; variants: readonly ImageVariant[] };

// Avatar de usuário: comportamento fixado pelos testes de caracterização (Meu perfil).
export const AVATAR_IMAGE: ImageProfile = { variants: [{ size: 512, fit: 'inside', quality: 80, maxBytes: 1024 * 1024 }] };
// Foto da empresa: principal guardada para usos futuros + miniatura servida nas telas.
export const COMPANY_LOGO_IMAGE: ImageProfile = {
  minSide: 128,
  variants: [
    { size: 1080, fit: 'inside', quality: 80, maxBytes: 2 * 1024 * 1024 },
    { size: 128, fit: 'cover', quality: 80, maxBytes: 128 * 1024 },
  ],
};

const FORMATS: Record<string, 'jpeg' | 'png' | 'webp'> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

function hasSignature(body: Buffer, format: 'jpeg' | 'png' | 'webp' | undefined) {
  if (format === 'jpeg') return body.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (format === 'png') return body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (format === 'webp') return body.subarray(0, 4).toString() === 'RIFF' && body.subarray(8, 12).toString() === 'WEBP';
  return false;
}

/** Valida a imagem uma vez e gera cada variante como WebP sem metadados, na ordem de `profile.variants`. */
export async function normalizeImage(body: Buffer, mime: string, profile: ImageProfile) {
  if (!body.length || body.length > IMAGE_UPLOAD_MAX_BYTES) throw new InvalidStoredContent('Tamanho de imagem inválido');
  const format = FORMATS[mime];
  if (!hasSignature(body, format)) throw new InvalidStoredContent('O conteúdo não corresponde a JPEG, PNG ou WebP');
  const options = { limitInputPixels: IMAGE_MAX_PIXELS, failOn: 'warning' as const, animated: false };
  let width: number, height: number;
  try {
    const meta = await sharp(body, options).timeout({ seconds: 15 }).metadata();
    if (meta.format !== format || (meta.pages ?? 1) !== 1 || !meta.width || !meta.height || meta.width * meta.height > IMAGE_MAX_PIXELS) throw new Error('Formato ou dimensões inválidos');
    width = meta.width; height = meta.height;
  } catch { throw new InvalidStoredContent('Imagem inválida, animada ou acima dos limites'); }
  // O lado menor não muda com a rotação EXIF; por isso pode ser conferido antes de decodificar.
  if (profile.minSide && Math.min(width, height) < profile.minSide) throw new InvalidStoredContent(`Imagem menor que ${profile.minSide} × ${profile.minSide} pixels`);
  try {
    const variants: { body: Buffer; width: number; height: number }[] = [];
    for (const variant of profile.variants) {
      const output = await sharp(body, options).rotate()
        .resize(variant.size, variant.size, { fit: variant.fit, position: 'centre', withoutEnlargement: true })
        .webp({ quality: variant.quality }).timeout({ seconds: 15 }).toBuffer({ resolveWithObject: true });
      if (!output.data.length || output.data.length > variant.maxBytes) throw new Error('Saída acima do limite');
      variants.push({ body: output.data, width: output.info.width, height: output.info.height });
    }
    return variants;
  } catch { throw new InvalidStoredContent('Imagem inválida, animada ou acima dos limites'); }
}
```

- [ ] **Step 3: Migrar o perfil**

Em `backend/src/profile/profile.service.ts`, troque `import { normalizeAvatar } from './avatar-content.js';` por:

```ts
import { AVATAR_IMAGE, normalizeImage } from '../files/image-normalize.js';
```

e a linha `const normalized = await normalizeAvatar(read.body, row.inputMimeType);` por:

```ts
        const [normalized] = await normalizeImage(read.body, row.inputMimeType, AVATAR_IMAGE);
```

Em `backend/src/profile/profile.schemas.ts`, acrescente no topo `import { beginImageUploadSchema } from '../files/image-normalize.js';` e substitua a declaração de `beginAvatarUploadSchema` (linhas 5-8) por:

```ts
export const beginAvatarUploadSchema = beginImageUploadSchema;
```

Remova `backend/src/profile/avatar-content.ts`.

- [ ] **Step 4: Rodar teste e typecheck**

Run: `npm run test -w backend -- tests/image-normalize.test.ts` → Expected: 3 PASS (mesmo resultado da Task 1).
Run: `npm run backend:typecheck` → Expected: sem erros.
Run: `git grep -n "avatar-content" -- backend` → Expected: nenhuma ocorrência.

- [ ] **Step 5: Checkpoint**: o avatar mantém tipos, limites e mensagens (caracterização verde).

### Task 3: Variantes da foto da empresa

**Files:**
- Modify: `backend/tests/image-normalize.test.ts` (novo `describe` no fim; acrescentar `COMPANY_LOGO_IMAGE` ao import de `image-normalize.js`)

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa', () => {
  it('gera principal até 1080 (inside) e miniatura 128 × 128 (cover)', async () => {
    const [main, thumb] = await normalizeImage(await image(1080, 1080), 'image/png', COMPANY_LOGO_IMAGE);
    expect([main.width, main.height, thumb.width, thumb.height]).toEqual([1080, 1080, 128, 128]);
    const [wideMain, wideThumb] = await normalizeImage(await image(3000, 1000, 'jpeg'), 'image/jpeg', COMPANY_LOGO_IMAGE);
    expect([wideMain.width, wideMain.height]).toEqual([1080, 360]);
    expect([wideThumb.width, wideThumb.height]).toEqual([128, 128]);
    const [smallMain] = await normalizeImage(await image(400, 300), 'image/png', COMPANY_LOGO_IMAGE);
    expect([smallMain.width, smallMain.height]).toEqual([400, 300]);
    for (const out of [main, thumb]) expect((await sharp(out.body).metadata()).format).toBe('webp');
  });
  it('recusa lado menor que 128 px com mensagem específica', async () => {
    await expect(normalizeImage(await image(500, 127), 'image/png', COMPANY_LOGO_IMAGE)).rejects.toThrow('Imagem menor que 128 × 128 pixels');
  });
  it('aplica orientação e remove EXIF nas duas variantes', async () => {
    const input = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#ffffff' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const [main, thumb] = await normalizeImage(input, 'image/jpeg', COMPANY_LOGO_IMAGE);
    expect([main.width, main.height]).toEqual([200, 400]);
    for (const out of [main, thumb]) { const meta = await sharp(out.body).metadata(); expect(meta.exif).toBeUndefined(); expect(meta.orientation).toBeUndefined(); }
  });
  it('pior caso (ruído) fica abaixo dos tetos de 2 MiB e 128 KiB', async () => {
    const noise = Buffer.alloc(1080 * 1080 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(Math.random() * 256);
    // PNG de ruído 1080² passa de 5 MiB; JPEG q95 é o maior arquivo realista dentro do limite de entrada.
    const input = await sharp(noise, { raw: { width: 1080, height: 1080, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
    expect(input.length).toBeLessThanOrEqual(5 * 1024 * 1024);
    const [main, thumb] = await normalizeImage(input, 'image/jpeg', COMPANY_LOGO_IMAGE);
    expect(main.body.length).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(thumb.body.length).toBeLessThanOrEqual(128 * 1024);
    console.info({ event: 'logo_worst_case_bytes', input: input.length, main: main.body.length, thumb: thumb.body.length });
  });
});
```

- [ ] **Step 2: Rodar**

Run: `npm run test -w backend -- tests/image-normalize.test.ts`
Expected: 7 PASS. Registre na entrega os bytes de `logo_worst_case_bytes` (evidência dos tetos estimados na Spec). Se o pior caso estourar 2 MiB ou 128 KiB, **pare** e devolva ao Arquiteto como lacuna de planejamento, sem mudar os tetos por conta própria.

- [ ] **Step 3: Checkpoint da Etapa 1**: `npm run backend:typecheck` verde; enviar ao Revisor.

---

## Etapa 2 — Banco

### Task 4: Tabela `company_logo_files`, `companies.logo_id` e migration

**Files:**
- Modify: `backend/database/src/schema.ts` (`companies` em ~197-246; nova tabela logo após `userAvatarFiles`, ~linha 331)
- Create (gerado): `backend/database/drizzle/00NN_<nome>.sql` e `backend/database/drizzle/meta/*`

- [ ] **Step 1: Alterar `companies`**

Em `companies`, depois de `status: varchar('status', ...)`, acrescente:

```ts
    logoId: uuid('logo_id'),
```

e no array de restrições de `companies`, depois de `companies_status_chk`:

```ts
    foreignKey({ name: 'companies_logo_owner_fk', columns: [table.id, table.logoId], foreignColumns: [companyLogoFiles.companyId, companyLogoFiles.id] }).onDelete('restrict'),
```

(O mesmo padrão de referência adiantada usado por `users_avatar_owner_fk`.)

- [ ] **Step 2: Criar a tabela, logo depois de `userAvatarFiles`**

```ts
export const companyLogoFiles = pgTable('company_logo_files', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyId: uuid('company_id').notNull().references((): AnyPgColumn => companies.id, { onDelete: 'restrict' }),
  createdByUserId: uuid('created_by_user_id').notNull().references((): AnyPgColumn => users.id, { onDelete: 'restrict' }),
  requestKey: varchar('request_key', { length: 200 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  inputMimeType: varchar('input_mime_type', { length: 32 }).notNull(),
  expectedBytes: integer('expected_bytes').notNull(),
  mimeType: varchar('mime_type', { length: 32 }),
  sizeBytes: integer('size_bytes'),
  width: integer('width'),
  height: integer('height'),
  sha256: char('sha256', { length: 64 }),
  thumbSizeBytes: integer('thumb_size_bytes'),
  thumbWidth: integer('thumb_width'),
  thumbHeight: integer('thumb_height'),
  bucket: text('bucket').notNull(),
  stagingKey: text('staging_key').notNull(),
  objectKey: text('object_key').notNull(),
  thumbObjectKey: text('thumb_object_key').notNull(),
  status: varchar('status', { length: 16 }).default('PENDING').notNull(),
  uploadExpiresAt: timestamp('upload_expires_at', { withTimezone: true }).notNull(),
  unattachedExpiresAt: timestamp('unattached_expires_at', { withTimezone: true }),
  readyAt: timestamp('ready_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  stagingCleanedAt: timestamp('staging_cleaned_at', { withTimezone: true }),
  objectDeletedAt: timestamp('object_deleted_at', { withTimezone: true }),
  ...timestamps,
}, t => [
  unique('company_logo_files_company_id_id_uq').on(t.companyId, t.id),
  unique('company_logo_files_request_uq').on(t.companyId, t.createdByUserId, t.requestKey),
  unique('company_logo_files_staging_key_uq').on(t.stagingKey),
  unique('company_logo_files_object_key_uq').on(t.objectKey),
  unique('company_logo_files_thumb_object_key_uq').on(t.thumbObjectKey),
  uniqueIndex('company_logo_files_active_company_uq').on(t.companyId).where(sql`${t.status} = 'ACTIVE'`),
  index('company_logo_files_company_status_idx').on(t.companyId, t.status),
  index('company_logo_files_upload_expiry_idx').on(t.uploadExpiresAt),
  index('company_logo_files_unattached_expiry_idx').on(t.unattachedExpiresAt),
  index('company_logo_files_cleanup_idx').on(t.status, t.stagingCleanedAt, t.objectDeletedAt),
  check('company_logo_files_status_chk', sql`${t.status} IN ('PENDING','READY','ACTIVE','REJECTED','EXPIRED','DELETING','DELETED')`),
  check('company_logo_files_input_chk', sql`${t.inputMimeType} IN ('image/jpeg','image/png','image/webp') AND ${t.expectedBytes} BETWEEN 1 AND 5242880`),
  check('company_logo_files_ready_chk', sql`${t.status} NOT IN ('READY','ACTIVE') OR (${t.mimeType} IS NOT NULL AND ${t.sizeBytes} IS NOT NULL AND ${t.width} IS NOT NULL AND ${t.height} IS NOT NULL AND ${t.thumbSizeBytes} IS NOT NULL AND ${t.thumbWidth} IS NOT NULL AND ${t.thumbHeight} IS NOT NULL AND ${t.mimeType} = 'image/webp' AND ${t.sizeBytes} BETWEEN 1 AND 2097152 AND ${t.width} BETWEEN 1 AND 1080 AND ${t.height} BETWEEN 1 AND 1080 AND ${t.sha256} IS NOT NULL AND ${t.thumbSizeBytes} BETWEEN 1 AND 131072 AND ${t.thumbWidth} = 128 AND ${t.thumbHeight} = 128 AND ${t.readyAt} IS NOT NULL AND ${t.objectDeletedAt} IS NULL)`),
]);
```

- [ ] **Step 3: Gerar e revisar a migration**

Run: `npm run db:generate`
Expected: novo `backend/database/drizzle/00NN_<nome>.sql` (próximo número após `0039_nero_audio_quota.sql`). Revise o SQL e confirme, sem editar à mão:
- `CREATE TABLE "company_logo_files"` com as 3 CHECKs e 5 UNIQUEs;
- `ALTER TABLE "companies" ADD COLUMN "logo_id" uuid;` (nulo, sem default, sem preenchimento);
- FKs `company_id → companies`, `created_by_user_id → users` e `companies_logo_owner_fk (id, logo_id) → company_logo_files(company_id, id) ON DELETE restrict`, criadas **depois** das duas tabelas;
- índice único parcial `WHERE status = 'ACTIVE'`;
- nenhum `DROP` nem `ALTER ... TYPE`.

- [ ] **Step 4: Verificar**

Run: `npm run db:check` → Expected: sem divergências.
Run: `npm run db:typecheck` e `npm run backend:typecheck` → Expected: sem erros.
Run: `npm run db:migrate` → Expected: migration aplicada no banco local (aditiva; empresas existentes ficam com `logo_id` nulo).

- [ ] **Step 5: Checkpoint da Etapa 2**: enviar ao Revisor o SQL gerado.

---

## Etapa 3 — API e worker

### Task 5: Harness de teste, regra única de gestão e `logoId` em `GET /companies`

**Files:**
- Create: `backend/tests/company-logo.test.ts`
- Create: `backend/src/companies/company-access.ts`
- Modify: `backend/src/companies/companies.service.ts:15-19` (`list`) e `:43-72` (`update`)

- [ ] **Step 1: Criar o harness e o primeiro teste**

```ts
import 'reflect-metadata';
import { testAccount } from './account-fixture.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Global, Module, ServiceUnavailableException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { SignJWT } from 'jose';
import { config } from 'dotenv';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { and, eq } from 'drizzle-orm';
import * as s from '@gestaonf/database/schema';
import { DatabaseService } from '../src/database/database.module.js';
import { CompaniesModule } from '../src/companies/companies.module.js';
import { ObjectNotUploaded, R2StorageService } from '../src/files/r2-storage.service.js';

config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const databaseName = `gestaonf_logo_test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
const secret = 'company-logo-isolated-test-secret-with-32-chars-minimum';
let admin: ReturnType<typeof postgres>, client: ReturnType<typeof postgres>, db: ReturnType<typeof drizzle<typeof s>>;
let app: NestFastifyApplication, storage: R2StorageService;
let owner: string, adminUser: string, manager: string, collaborator: string, outsider: string, company: string, companyB: string;
let png: Buffer;
const objects = new Map<string, { body: Buffer; mimeType: string }>();
@Global() @Module({ providers: [{ provide: DatabaseService, useFactory: () => ({ db }) }], exports: [DatabaseService] }) class TestDatabaseModule {}
@Module({ imports: [TestDatabaseModule, CompaniesModule] }) class TestAppModule {}

async function http(method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, body?: unknown, userId = owner, companyId: string | null = company, key?: string) {
  const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuer('gestaonf').setAudience('gestaonf-api').setIssuedAt().setExpirationTime('5m').sign(new TextEncoder().encode(secret));
  return app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...(companyId ? { 'x-company-id': companyId } : {}), ...(key ? { 'idempotency-key': key } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(body !== undefined ? { payload: JSON.stringify(body) } : {}) });
}
const image = (width = 1080, height = 1080) => sharp({ create: { width, height, channels: 3, background: '#147b92' } }).png().toBuffer();
const reserve = (body = png, userId = owner, companyId = company, key = randomUUID()) =>
  http('POST', '/companies/current/logo/uploads', { mimeType: 'image/png', sizeBytes: body.length }, userId, companyId, key);
async function pending(body = png, userId = owner, companyId = company) {
  const res = await reserve(body, userId, companyId); expect(res.statusCode).toBe(201);
  const id = res.json().file.id as string;
  const [row] = await db.select().from(s.companyLogoFiles).where(eq(s.companyLogoFiles.id, id));
  return { id, row };
}
async function ready(body = png, userId = owner, companyId = company) {
  const upload = await pending(body, userId, companyId);
  objects.set(upload.row.stagingKey, { body, mimeType: 'image/png' });
  const res = await http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {}, userId, companyId);
  expect(res.statusCode).toBe(200);
  return upload;
}
async function activate(body = png, userId = owner, companyId = company) {
  const upload = await ready(body, userId, companyId);
  const res = await http('PUT', '/companies/current/logo', { logoId: upload.id }, userId, companyId);
  expect(res.statusCode).toBe(200);
  return upload;
}
const fileRow = async (id: string) => (await db.select().from(s.companyLogoFiles).where(eq(s.companyLogoFiles.id, id)))[0];
const companyRow = async (id = company) => (await db.select().from(s.companies).where(eq(s.companies.id, id)))[0];

beforeAll(async () => {
  const databaseUrl = process.env.CRM_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL requerida para banco isolado');
  admin = postgres(databaseUrl, { max: 1, onnotice: () => {} }); await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  const url = new URL(databaseUrl); url.pathname = `/${databaseName}`;
  client = postgres(url.toString(), { max: 10, onnotice: () => {} });
  for (const migration of readMigrationFiles({ migrationsFolder: fileURLToPath(new URL('../database/drizzle', import.meta.url)) })) for (const statement of migration.sql) await client.unsafe(statement);
  db = drizzle(client, { schema: s });
  for (const [name, value] of Object.entries({ JWT_SECRET: secret, R2_ENABLED: 'true', R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'private-test', R2_ACCESS_KEY_ID: 'test-access', R2_SECRET_ACCESS_KEY: 'test-secret', R2_ENDPOINT: '', R2_COMPANY_QUOTA_BYTES: '1073741824' })) vi.stubEnv(name, value);
  app = await NestFactory.create<NestFastifyApplication>(TestAppModule, new FastifyAdapter(), { logger: false });
  await app.register(cookie); await app.init(); await app.getHttpAdapter().getInstance().ready();
  storage = app.get(R2StorageService);
  png = await image();
}, 60_000);
beforeEach(async () => {
  await db.update(s.companies).set({ logoId: null });
  await db.delete(s.companyLogoFiles);
  objects.clear();
  vi.spyOn(storage, 'signUpload').mockResolvedValue('https://upload.example.test/temporary');
  vi.spyOn(storage, 'head').mockImplementation(async (_bucket, key) => { const o = objects.get(key); if (!o) throw new ObjectNotUploaded(); return { sizeBytes: o.body.length, mimeType: o.mimeType, etag: createHash('sha256').update(o.body).digest('hex') }; });
  vi.spyOn(storage, 'read').mockImplementation(async (_bucket, key) => { const o = objects.get(key); if (!o) throw new ObjectNotUploaded(); return { body: Buffer.from(o.body), mimeType: o.mimeType }; });
  vi.spyOn(storage, 'put').mockImplementation(async (_bucket, key, body, mimeType) => { objects.set(key, { body, mimeType }); });
  vi.spyOn(storage, 'remove').mockImplementation(async (_bucket, key) => { objects.delete(key); });
  vi.spyOn(storage, 'signDownload').mockImplementation(async (_bucket, key) => `https://download.example.test/${encodeURIComponent(key)}`);
  const users = await db.insert(s.users).values(['Dono', 'Admin', 'Gerente', 'Colaborador', 'Externo'].map(name => ({ name, email: `${randomUUID()}@example.test` }))).returning();
  [owner, adminUser, manager, collaborator, outsider] = users.map(u => u.id);
  const accountId = await testAccount(db, owner);
  [company, companyB] = (await db.insert(s.companies).values([{ accountId, name: 'Empresa A' }, { accountId, name: 'Empresa B' }]).returning()).map(c => c.id);
  await db.insert(s.companyUsers).values([
    { companyId: company, userId: owner, role: 'OWNER' }, { companyId: company, userId: adminUser, role: 'ADMIN' },
    { companyId: company, userId: manager, role: 'MANAGER' }, { companyId: company, userId: collaborator, role: 'COLLABORATOR' },
    { companyId: companyB, userId: owner, role: 'OWNER' }, { companyId: companyB, userId: outsider, role: 'OWNER' },
  ]);
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  if (app) await app.close(); if (client) await client.end();
  if (admin) { if (!/^gestaonf_logo_test_[a-f0-9]{12}$/.test(databaseName)) throw new Error('Banco isolado inválido'); await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`); await admin.end(); }
  vi.unstubAllEnvs();
});

describe('empresas: regra de gestão e logoId', () => {
  it('GET /companies inclui logoId e PATCH continua exigindo OWNER/ADMIN', async () => {
    const list = await http('GET', '/companies', undefined, owner, null);
    expect(list.statusCode).toBe(200);
    expect(list.json().find((c: { id: string }) => c.id === company)).toMatchObject({ logoId: null });
    expect((await http('PATCH', '/companies/current', { phone: '11999990000' }, collaborator)).statusCode).toBe(403);
    expect((await http('PATCH', '/companies/current', { phone: '11999990000' }, manager)).statusCode).toBe(403);
    const updated = await http('PATCH', '/companies/current', { phone: '11999990000' }, adminUser);
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({ logoId: null, role: 'ADMIN' });
    expect((await http('PATCH', '/companies/current', { logoId: randomUUID() })).statusCode).toBe(400);
  });
});
```

Se o `CompaniesModule` exigir provedores extras no teste (por exemplo, por causa do `AccountsModule`), siga o arranjo de módulos de `backend/tests/users.test.ts` e registre o ajuste para o Revisor.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL em `toMatchObject({ logoId: null })` da listagem (o campo ainda não é projetado em `list`).

- [ ] **Step 3: Criar `backend/src/companies/company-access.ts`**

```ts
import { ForbiddenException } from '@nestjs/common';
import { companyUsers } from '@gestaonf/database/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { DatabaseService } from '../database/database.module.js';

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0];
type Db = DatabaseService['db'] | Tx;

/** Único lugar da regra "quem altera os dados da empresa" (cadastro e foto). */
export const COMPANY_MANAGER_ROLES = ['OWNER', 'ADMIN'] as const;
export const isCompanyManagerRole = (role: string) => (COMPANY_MANAGER_ROLES as readonly string[]).includes(role);

export function companyManagerQuery(db: Db, companyId: string, userId: string) {
  return db.select({ role: companyUsers.role }).from(companyUsers)
    .where(and(eq(companyUsers.companyId, companyId), eq(companyUsers.userId, userId), eq(companyUsers.status, 'ACTIVE'), inArray(companyUsers.role, [...COMPANY_MANAGER_ROLES])));
}

export async function assertCompanyManager(db: Db, companyId: string, userId: string) {
  const [row] = await companyManagerQuery(db, companyId, userId).limit(1);
  if (!row) throw new ForbiddenException('Sem permissão para alterar a empresa');
  return row;
}
```

- [ ] **Step 4: Usar a regra em `companies.service.ts` e projetar `logoId`**

Em `list`, troque a projeção por `{ id: companies.id, name: companies.name, role: companyUsers.role, accountId: companies.accountId, logoId: companies.logoId }`.

Em `update`, troque a linha 45 por:

```ts
    if (!isCompanyManagerRole(current.role)) throw new ForbiddenException('Sem permissão para alterar a empresa');
```

e a definição de `allowed` (linhas 54-55) por:

```ts
    const allowed = companyManagerQuery(this.database.db, companyId, userId);
```

Acrescente `import { companyManagerQuery, isCompanyManagerRole } from './company-access.js';` e remova `inArray` do import do `drizzle-orm` se ficar sem uso. `get`, `create` e `update` já devolvem a linha completa, então incluem `logoId` sem mudança.

- [ ] **Step 5: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 1 PASS.
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 6: Checkpoint**: `git diff backend/src/companies/companies.service.ts` mostra só as trocas acima.

### Task 6: Reserva de upload (`POST /companies/current/logo/uploads`)

**Files:**
- Create: `backend/src/companies/company-logo.schemas.ts`
- Create: `backend/src/companies/company-logo.service.ts`
- Create: `backend/src/companies/company-logo.controller.ts`
- Modify: `backend/src/companies/companies.module.ts`
- Modify: `backend/tests/company-logo.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa: reserva', () => {
  it('exige OWNER/ADMIN e vínculo com a empresa', async () => {
    expect((await reserve(png, collaborator)).statusCode).toBe(403);
    expect((await reserve(png, manager)).statusCode).toBe(403);
    expect((await reserve(png, outsider, company)).statusCode).toBe(403);
    const res = await reserve(png, adminUser);
    expect(res.statusCode).toBe(201);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.json()).toMatchObject({ file: { status: 'PENDING' }, upload: { method: 'PUT', headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } } });
    const [row] = await db.select().from(s.companyLogoFiles).where(eq(s.companyLogoFiles.id, res.json().file.id));
    expect(row.stagingKey).toMatch(new RegExp(`^uploads/company-logos/${company}/${row.id}/`));
    expect(row.objectKey).toBe(`company-logos/${company}/${row.id}/logo.webp`);
    expect(row.thumbObjectKey).toBe(`company-logos/${company}/${row.id}/logo-128.webp`);
  });
  it('recusa corpo inválido', async () => {
    for (const body of [{ mimeType: 'image/svg+xml', sizeBytes: 10 }, { mimeType: 'image/gif', sizeBytes: 10 }, { mimeType: 'image/png', sizeBytes: 5 * 1024 * 1024 + 1 }, { mimeType: 'image/png', sizeBytes: 10, companyId: companyB }])
      expect((await http('POST', '/companies/current/logo/uploads', body, owner, company, randomUUID())).statusCode).toBe(400);
    expect((await http('POST', '/companies/current/logo/uploads', { mimeType: 'image/png', sizeBytes: 10 })).statusCode).toBe(400);
  });
  it('é idempotente por chave e detecta corpo diferente', async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, () => reserve(png, owner, company, key)));
    expect(results.every(r => r.statusCode === 201)).toBe(true);
    expect(new Set(results.map(r => r.json().file.id)).size).toBe(1);
    const other = await http('POST', '/companies/current/logo/uploads', { mimeType: 'image/png', sizeBytes: png.length + 1 }, owner, company, key);
    expect(other.statusCode).toBe(409);
    expect((await reserve(png, adminUser, company, key)).json().file.id).not.toBe(results[0].json().file.id);
  });
  it('limita pendências por empresa (429) sem afetar outra empresa', async () => {
    for (let i = 0; i < 3; i++) expect((await reserve()).statusCode).toBe(201);
    expect((await reserve()).statusCode).toBe(429);
    expect((await reserve(png, owner, companyB)).statusCode).toBe(201);
  });
  it('R2 indisponível responde 503 e a listagem de empresas continua funcionando', async () => {
    vi.spyOn(storage, 'requireClient').mockImplementation(() => { throw new ServiceUnavailableException({ code: 'FILES_NOT_CONFIGURED', message: 'O envio de arquivos ainda não foi configurado.' }); });
    expect((await reserve()).statusCode).toBe(503);
    expect((await http('GET', '/companies', undefined, owner, null)).statusCode).toBe(200);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL com 404 nas rotas `/companies/current/logo/uploads`.

- [ ] **Step 3: Criar `backend/src/companies/company-logo.schemas.ts`**

```ts
import { z } from 'zod';

export const logoFileIdSchema = z.uuid();
export const logoUploadKeySchema = z.string().trim().min(1).max(200);
export const setCompanyLogoSchema = z.strictObject({ logoId: z.uuid().nullable() });
export const emptySchema = z.strictObject({});
```

- [ ] **Step 4: Criar `backend/src/companies/company-logo.service.ts` com a reserva**

```ts
import { BadRequestException, ConflictException, GoneException, HttpException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { companies, companyLogoFiles, companyUsers } from '@gestaonf/database/schema';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { companyAvailable } from '../accounts/account-policy.js';
import { DatabaseService } from '../database/database.module.js';
import { COMPANY_LOGO_IMAGE, normalizeImage, type BeginImageUpload } from '../files/image-normalize.js';
import { InvalidStoredContent, ObjectNotUploaded, R2StorageService } from '../files/r2-storage.service.js';
import { assertCompanyManager } from './company-access.js';

export type LogoContext = { companyId: string; userId: string };
type LogoFile = typeof companyLogoFiles.$inferSelect;

const UPLOAD_TTL_MS = 600_000;
const READY_TTL_MS = 86_400_000;
const ACCESS_TTL_SECONDS = 120;
const MAX_PENDING = 3;
const MAX_PER_MINUTE = 5;
const EXPIRED_READY = 'Foto pronta expirada. Selecione a imagem novamente.';
const EXPIRED_UPLOAD = 'Upload expirado ou encerrado. Selecione a imagem novamente.';

const publicFile = (f: LogoFile) => ({ id: f.id, status: f.status, mimeType: f.mimeType, width: f.width, height: f.height, sizeBytes: f.sizeBytes,
  thumbnail: f.thumbWidth ? { width: f.thumbWidth, height: f.thumbHeight, sizeBytes: f.thumbSizeBytes } : null });

@Injectable()
export class CompanyLogoService {
  private readonly logger = new Logger(CompanyLogoService.name);
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService, @Inject(R2StorageService) private readonly storage: R2StorageService) {}

  async begin(ctx: LogoContext, input: BeginImageUpload, key: string) {
    this.storage.requireClient();
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const row = await this.database.db.transaction(async tx => {
      // Serializa reservas por empresa para os limites valerem sob concorrência.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`company-logo:reserve:${ctx.companyId}`}, 0))`);
      await assertCompanyManager(tx, ctx.companyId, ctx.userId);
      const [existing] = await tx.select().from(companyLogoFiles).where(and(eq(companyLogoFiles.companyId, ctx.companyId), eq(companyLogoFiles.createdByUserId, ctx.userId), eq(companyLogoFiles.requestKey, key))).limit(1);
      if (existing) { if (existing.requestHash !== hash) throw new ConflictException('Chave de upload já utilizada com outro arquivo'); return existing; }
      const [current] = await tx.select({ logoId: companies.logoId }).from(companies).where(eq(companies.id, ctx.companyId)).limit(1);
      const [limits] = await tx.select({
        pending: sql<number>`count(*) filter (where ${companyLogoFiles.id} is distinct from ${current?.logoId ?? null}::uuid and (${companyLogoFiles.stagingCleanedAt} is null or ${companyLogoFiles.objectDeletedAt} is null))`,
        recent: sql<number>`count(*) filter (where ${companyLogoFiles.createdAt} > now() - interval '1 minute')`,
      }).from(companyLogoFiles).where(eq(companyLogoFiles.companyId, ctx.companyId));
      if (Number(limits.pending) >= MAX_PENDING || Number(limits.recent) >= MAX_PER_MINUTE) throw new HttpException('Limite de envios de foto atingido. Aguarde alguns minutos.', 429);
      const id = randomUUID(), now = new Date(), base = `company-logos/${ctx.companyId}/${id}`;
      const [created] = await tx.insert(companyLogoFiles).values({ id, companyId: ctx.companyId, createdByUserId: ctx.userId, requestKey: key, requestHash: hash,
        inputMimeType: input.mimeType, expectedBytes: input.sizeBytes, bucket: this.storage.config!.bucket,
        stagingKey: `uploads/company-logos/${ctx.companyId}/${id}/${randomUUID()}`, objectKey: `${base}/logo.webp`, thumbObjectKey: `${base}/logo-128.webp`,
        status: 'PENDING', uploadExpiresAt: new Date(now.getTime() + UPLOAD_TTL_MS) }).returning();
      return created;
    });
    if (row.status === 'READY' && row.unattachedExpiresAt && row.unattachedExpiresAt <= new Date()) throw new GoneException(EXPIRED_READY);
    if (row.status === 'READY' || row.status === 'ACTIVE') return { file: { id: row.id, status: row.status }, upload: null };
    if (row.status !== 'PENDING' || row.uploadExpiresAt <= new Date()) throw new GoneException(EXPIRED_UPLOAD);
    try {
      const seconds = Math.max(1, Math.floor((row.uploadExpiresAt.getTime() - Date.now()) / 1000));
      const url = await this.storage.signUpload(row.bucket, row.stagingKey, row.inputMimeType, row.expectedBytes, seconds);
      return { file: { id: row.id, status: row.status }, upload: { url, method: 'PUT' as const, headers: { 'Content-Type': row.inputMimeType, 'Cache-Control': 'private, no-store' }, expiresAt: row.uploadExpiresAt.toISOString() } };
    } catch (error) { this.unavailable('company_logo_sign_upload', ctx, error); }
  }

  private unavailable(event: string, ids: Partial<LogoContext>, error: unknown): never {
    if (error instanceof ServiceUnavailableException) throw error;
    this.logger.warn({ event, ...ids, errorType: error instanceof Error ? error.name : 'Unknown' });
    throw new ServiceUnavailableException('Armazenamento temporariamente indisponível. Tente novamente em instantes.');
  }
}
```

Os imports ainda sem uso (`BadRequestException`, `NotFoundException`, `inArray`, `isNull`, `companyUsers`, `companyAvailable`, `normalizeImage`, `COMPANY_LOGO_IMAGE`, `InvalidStoredContent`, `ObjectNotUploaded`, `publicFile`, `READY_TTL_MS`, `ACCESS_TTL_SECONDS`) passam a ser usados nas Tasks 7–10. Se o typecheck reclamar de símbolo sem uso, inclua cada import na task que o usa.

- [ ] **Step 5: Criar `backend/src/companies/company-logo.controller.ts` com a rota de reserva**

```ts
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { AccessGuard, CompanyGuard, type RequestContext } from '../auth/access.guard.js';
import { parseInput } from '../common/validate.js';
import { beginImageUploadSchema } from '../files/image-normalize.js';
import { emptySchema, logoFileIdSchema, logoUploadKeySchema, setCompanyLogoSchema } from './company-logo.schemas.js';
import { CompanyLogoService } from './company-logo.service.js';

@ApiTags('Empresas') @ApiBearerAuth()
@UseGuards(AccessGuard)
@Controller('companies')
export class CompanyLogoController {
  constructor(@Inject(CompanyLogoService) private readonly logos: CompanyLogoService) {}

  @Post('current/logo/uploads')
  @UseGuards(CompanyGuard)
  @ApiHeader({ name: 'X-Company-Id', required: true }) @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiBody({ schema: z.toJSONSchema(beginImageUploadSchema, { io: 'input' }) as Record<string, unknown> })
  @ApiOperation({ summary: 'Reserva envio da foto da empresa e gera PUT temporário para o R2 privado (OWNER/ADMIN)' })
  async begin(@Req() request: RequestContext, @Body() body: unknown, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    parseInput(emptySchema, query ?? {});
    reply.header('Cache-Control', 'private, no-store');
    const result = await this.logos.begin(this.ctx(request), parseInput(beginImageUploadSchema, body), parseInput(logoUploadKeySchema, request.headers['idempotency-key']));
    if (!result.upload) reply.code(200);
    return result;
  }

  private ctx(request: RequestContext) { return { companyId: request.companyId!, userId: request.userId! }; }
}
```

(`Get`, `HttpCode`, `Param`, `Put`, `logoFileIdSchema` e `setCompanyLogoSchema` entram nas Tasks 7–9; inclua cada import quando a rota correspondente for criada, se o typecheck reclamar.)

- [ ] **Step 6: Registrar no módulo**

`backend/src/companies/companies.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FilesModule } from '../files/files.module.js';
import { CompaniesController } from './companies.controller.js';
import { CompaniesService } from './companies.service.js';
import { CompanyLogoController } from './company-logo.controller.js';
import { CompanyLogoService } from './company-logo.service.js';

@Module({ imports: [AuthModule, AccountsModule, FilesModule], controllers: [CompaniesController, CompanyLogoController], providers: [CompaniesService, CompanyLogoService], exports: [CompanyLogoService] })
export class CompaniesModule {}
```

- [ ] **Step 7: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 6 PASS.
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 8: Checkpoint**: nenhuma rota existente de `/companies` mudou de comportamento (teste da Task 5 continua verde).

### Task 7: Finalização (`POST /companies/current/logo/uploads/:id/complete`)

**Files:**
- Modify: `backend/src/companies/company-logo.service.ts`, `company-logo.controller.ts`
- Modify: `backend/tests/company-logo.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa: finalização', () => {
  it('gera principal 1080 e miniatura 128 WebP, sem expor chaves', async () => {
    const upload = await pending();
    objects.set(upload.row.stagingKey, { body: png, mimeType: 'image/png' });
    const res = await http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {});
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ file: { status: 'READY', mimeType: 'image/webp', width: 1080, height: 1080, thumbnail: { width: 128, height: 128 } } });
    for (const field of ['bucket', 'objectKey', 'thumbObjectKey', 'stagingKey', 'requestKey', 'requestHash']) expect(res.json().file).not.toHaveProperty(field);
    const row = await fileRow(upload.id);
    expect((await sharp(objects.get(row.objectKey)!.body).metadata()).width).toBe(1080);
    expect((await sharp(objects.get(row.thumbObjectKey)!.body).metadata()).width).toBe(128);
    expect(row.unattachedExpiresAt!.getTime() - row.readyAt!.getTime()).toBe(86_400_000);
  });
  it('finalização concorrente ou repetida não reprocessa', async () => {
    const upload = await pending();
    objects.set(upload.row.stagingKey, { body: png, mimeType: 'image/png' });
    const results = await Promise.all(Array.from({ length: 3 }, () => http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {})));
    expect(results.every(r => r.statusCode === 200)).toBe(true);
    expect(storage.put).toHaveBeenCalledTimes(2);
    const again = await reserve(png, owner, company, upload.row.requestKey);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ file: { id: upload.id, status: 'READY' }, upload: null });
  });
  it('upload ausente dá 409; conteúdo falso ou pequeno dá 400 e REJECTED', async () => {
    const missing = await pending();
    expect((await http('POST', `/companies/current/logo/uploads/${missing.id}/complete`, {})).statusCode).toBe(409);
    const fake = Buffer.from('not-a-png-but-same-size');
    const bad = await pending(fake);
    objects.set(bad.row.stagingKey, { body: fake, mimeType: 'image/png' });
    expect((await http('POST', `/companies/current/logo/uploads/${bad.id}/complete`, {})).statusCode).toBe(400);
    expect((await fileRow(bad.id)).status).toBe('REJECTED');
    const tiny = await image(500, 100);
    const small = await pending(tiny);
    objects.set(small.row.stagingKey, { body: tiny, mimeType: 'image/png' });
    const res = await http('POST', `/companies/current/logo/uploads/${small.id}/complete`, {});
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe('Imagem menor que 128 × 128 pixels');
  });
  it('outro criador ou outra empresa recebe 404; papel rebaixado recebe 403', async () => {
    const upload = await pending();
    objects.set(upload.row.stagingKey, { body: png, mimeType: 'image/png' });
    expect((await http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {}, adminUser)).statusCode).toBe(404);
    expect((await http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {}, owner, companyB)).statusCode).toBe(404);
    const byAdmin = await pending(png, adminUser);
    await db.update(s.companyUsers).set({ role: 'COLLABORATOR' }).where(and(eq(s.companyUsers.companyId, company), eq(s.companyUsers.userId, adminUser)));
    expect((await http('POST', `/companies/current/logo/uploads/${byAdmin.id}/complete`, {}, adminUser)).statusCode).toBe(403);
  });
});
```

O teste de 400 depende da mensagem estar em `message`; confira o formato de erro do Nest no projeto (em `files.test.ts` a resposta de `BadRequestException(texto)` expõe `message`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL com 404 na rota `/complete`.

- [ ] **Step 3: Implementar `complete` no serviço (antes de `unavailable`)**

```ts
  async complete(ctx: LogoContext, id: string) {
    this.storage.requireClient();
    let rejection: string | null = null;
    const result = await this.database.db.transaction(async tx => {
      await assertCompanyManager(tx, ctx.companyId, ctx.userId);
      const [row] = await tx.select().from(companyLogoFiles).where(this.own(ctx, id)).for('update').limit(1);
      if (!row) throw new NotFoundException('Foto não encontrada');
      if (row.status === 'READY' && row.unattachedExpiresAt && row.unattachedExpiresAt <= new Date()) throw new GoneException(EXPIRED_READY);
      if (row.status === 'READY' || row.status === 'ACTIVE') return { file: publicFile(row), expiresAt: row.unattachedExpiresAt?.toISOString() ?? null };
      if (row.status !== 'PENDING' || row.uploadExpiresAt <= new Date()) throw new GoneException(EXPIRED_UPLOAD);
      try {
        const head = await this.storage.head(row.bucket, row.stagingKey);
        if (head.sizeBytes !== row.expectedBytes || head.mimeType !== row.inputMimeType || !head.etag) throw new InvalidStoredContent('Tipo ou tamanho diferente do declarado');
        const read = await this.storage.read(row.bucket, row.stagingKey, head.etag, row.expectedBytes);
        if (read.body.length !== row.expectedBytes || read.mimeType !== row.inputMimeType) throw new InvalidStoredContent('Upload incompleto ou alterado');
        const [main, thumb] = await normalizeImage(read.body, row.inputMimeType, COMPANY_LOGO_IMAGE);
        // O temporário nunca é servido: as variantes aceitas vão para chaves próprias.
        await this.storage.put(row.bucket, row.objectKey, main.body, 'image/webp', 'logo.webp');
        await this.storage.put(row.bucket, row.thumbObjectKey, thumb.body, 'image/webp', 'logo-128.webp');
        const now = new Date();
        const [saved] = await tx.update(companyLogoFiles).set({ status: 'READY', mimeType: 'image/webp', sizeBytes: main.body.length, width: main.width, height: main.height,
          sha256: createHash('sha256').update(main.body).digest('hex'), thumbSizeBytes: thumb.body.length, thumbWidth: thumb.width, thumbHeight: thumb.height,
          readyAt: now, unattachedExpiresAt: new Date(now.getTime() + READY_TTL_MS), updatedAt: now }).where(eq(companyLogoFiles.id, row.id)).returning();
        return { file: publicFile(saved), expiresAt: saved.unattachedExpiresAt!.toISOString() };
      } catch (error) {
        if (error instanceof ObjectNotUploaded) throw new ConflictException('A imagem ainda não chegou. Conclua o envio e tente novamente.');
        if (error instanceof InvalidStoredContent) {
          rejection = error.message;
          await tx.update(companyLogoFiles).set({ status: 'REJECTED', updatedAt: new Date() }).where(eq(companyLogoFiles.id, row.id));
          return null;
        }
        this.unavailable('company_logo_complete', ctx, error);
      }
    });
    if (rejection) {
      this.logger.log({ event: 'company_logo_rejected', ...ctx, fileId: id, reason: rejection });
      throw new BadRequestException(rejection);
    }
    return result!;
  }

  private own(ctx: LogoContext, id: string) {
    return and(eq(companyLogoFiles.id, id), eq(companyLogoFiles.companyId, ctx.companyId), eq(companyLogoFiles.createdByUserId, ctx.userId))!;
  }
```

A rejeição é gravada dentro da transação, que faz commit ao retornar `null`; só então o 400 é lançado (mesmo padrão de `profile.service.ts`).

- [ ] **Step 4: Rota no controller (antes de `ctx`)**

```ts
  @Post('current/logo/uploads/:id/complete') @HttpCode(200)
  @UseGuards(CompanyGuard)
  @ApiHeader({ name: 'X-Company-Id', required: true })
  @ApiOperation({ summary: 'Valida a imagem, gera as variantes WebP e deixa a foto pronta; repetição é idempotente' })
  complete(@Req() request: RequestContext, @Param('id') id: string, @Body() body: unknown, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    parseInput(emptySchema, body === undefined ? {} : body);
    parseInput(emptySchema, query ?? {});
    reply.header('Cache-Control', 'private, no-store');
    return this.logos.complete(this.ctx(request), parseInput(logoFileIdSchema, id));
  }
```

- [ ] **Step 4b: ETag divergente vira conteúdo inválido na fronteira do R2 (Spec D12)**

Em `backend/src/files/r2-storage.service.ts`, envolver só o `send` de `read` (o restante do método fica igual):

```ts
  async read(bucket: string, key: string, etag: string, limit: number) {
    const abort = AbortSignal.timeout(30_000);
    let object;
    try {
      object = await this.requireClient().send(new GetObjectCommand({ Bucket: bucket, Key: key, IfMatch: etag }), { abortSignal: abort });
    } catch (error) {
      // O temporário foi regravado entre o HEAD e o GET: o conteúdo já não é o que foi conferido.
      if (isPreconditionFailed(error)) throw new InvalidStoredContent('O arquivo foi alterado durante o envio. Selecione o arquivo novamente.');
      throw error;
    }
    // ...restante sem alteração
```

Ao lado de `isMissingObject`, no mesmo estilo:

```ts
function isPreconditionFailed(error: unknown) {
  return typeof error === 'object' && error !== null && (('name' in error && String(error.name) === 'PreconditionFailed') || ('$metadata' in error && (error.$metadata as { httpStatusCode?: number })?.httpStatusCode === 412));
}
```

Testes (escreva primeiro e veja falhar):

1. `backend/tests/files-content.test.ts` (importar `InvalidStoredContent` de `../src/files/r2-storage.service.js` e `S3ServiceException`, `type S3Client` de `@aws-sdk/client-s3`):

```ts
  it('GET com ETag divergente (412) vira InvalidStoredContent; outras falhas do R2 propagam', async () => {
    for (const [key, value] of Object.entries({ R2_ENABLED: 'true', R2_ACCOUNT_ID: 'a'.repeat(32), R2_BUCKET: 'private-files', R2_ACCESS_KEY_ID: 'testing-access-key', R2_SECRET_ACCESS_KEY: 'testing-secret-access-key', R2_ENDPOINT: '' })) vi.stubEnv(key, value);
    const storage = new R2StorageService();
    try {
      const send = vi.fn()
        .mockRejectedValueOnce(new S3ServiceException({ name: 'PreconditionFailed', $fault: 'client', $metadata: { httpStatusCode: 412 }, message: 'At least one of the pre-conditions you specified did not hold' }))
        .mockRejectedValueOnce(new S3ServiceException({ name: 'InternalError', $fault: 'server', $metadata: { httpStatusCode: 500 }, message: 'internal' }));
      vi.spyOn(storage, 'requireClient').mockReturnValue({ send } as unknown as S3Client);
      await expect(storage.read('private-files', 'uploads/x', '"etag"', 1024)).rejects.toBeInstanceOf(InvalidStoredContent);
      expect(send.mock.calls[0][0].input).toMatchObject({ IfMatch: '"etag"' });
      const other = storage.read('private-files', 'uploads/x', '"etag"', 1024);
      await expect(other).rejects.toThrow('internal');
      await expect(other).rejects.not.toBeInstanceOf(InvalidStoredContent);
    } finally { storage.onModuleDestroy(); }
  });
```

2. `backend/tests/company-logo.test.ts` (importar `InvalidStoredContent`, se ainda não estiver importado):

```ts
  it('conteúdo alterado durante a finalização (ETag divergente) dá 400 e REJECTED, sem gravar variantes', async () => {
    const upload = await pending();
    objects.set(upload.row.stagingKey, { body: png, mimeType: 'image/png' });
    vi.mocked(storage.read).mockRejectedValueOnce(new InvalidStoredContent('O arquivo foi alterado durante o envio. Selecione o arquivo novamente.'));
    const res = await http('POST', `/companies/current/logo/uploads/${upload.id}/complete`, {});
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toBe('O arquivo foi alterado durante o envio. Selecione o arquivo novamente.');
    expect((await fileRow(upload.id)).status).toBe('REJECTED');
    expect(storage.put).not.toHaveBeenCalled();
  });
```

3. `backend/tests/files.test.ts`, anexos. Este teste registra a mudança de comportamento: antes era 503 e PENDING, agora é 400 e REJECTED. Importar `InvalidStoredContent`.

```ts
  it('conteúdo alterado durante a finalização (ETag divergente) dá 400 e REJECTED, sem publicar objeto', async () => {
    const upload = await pending(); objects.set(upload.row.stagingKey, { body: pdf, mimeType: 'application/pdf' });
    vi.mocked(storage.read).mockRejectedValueOnce(new InvalidStoredContent('O arquivo foi alterado durante o envio. Selecione o arquivo novamente.'));
    expect((await http('POST', `/files/${upload.id}/complete`, {})).statusCode).toBe(400);
    expect(objects.has(upload.row.objectKey)).toBe(false);
    expect((await http('GET', `/files/${upload.id}`)).json().status).toBe('REJECTED');
  });
```

O avatar fica coberto pelo teste 1 e pelo `catch` de `InvalidStoredContent` que já existe em `profile.service.ts`. Nenhum serviço consumidor muda.

- [ ] **Step 5: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 11 PASS.
Run: `npm run test -w backend -- tests/files-content.test.ts tests/files.test.ts` → Expected: todos PASS, inclusive os dois testes novos de ETag divergente.
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 6: Checkpoint**: confirmar que nenhum log inclui URL, chave do temporário ou nome do arquivo.

### Task 8: Associar, trocar e remover (`PUT /companies/current/logo`)

**Files:**
- Modify: `backend/src/companies/company-logo.service.ts`, `company-logo.controller.ts`
- Modify: `backend/tests/company-logo.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa: associação', () => {
  it('associa, troca e remove mantendo no máximo uma ACTIVE', async () => {
    const first = await activate();
    expect((await companyRow()).logoId).toBe(first.id);
    expect((await fileRow(first.id)).status).toBe('ACTIVE');
    const second = await ready();
    const res = await http('PUT', '/companies/current/logo', { logoId: second.id });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: company, logoId: second.id, role: 'OWNER' });
    expect((await fileRow(first.id)).status).toBe('DELETING');
    expect((await fileRow(second.id)).status).toBe('ACTIVE');
    expect((await http('PUT', '/companies/current/logo', { logoId: second.id })).statusCode).toBe(200);
    const removed = await http('PUT', '/companies/current/logo', { logoId: null });
    expect(removed.json()).toMatchObject({ logoId: null });
    expect((await fileRow(second.id)).status).toBe('DELETING');
  });
  it('trocas simultâneas deixam exatamente uma foto ACTIVE', async () => {
    const a = await ready(), b = await ready(png, adminUser);
    const results = await Promise.all([http('PUT', '/companies/current/logo', { logoId: a.id }), http('PUT', '/companies/current/logo', { logoId: b.id }, adminUser)]);
    expect(results.every(r => r.statusCode === 200)).toBe(true);
    const active = await db.select().from(s.companyLogoFiles).where(and(eq(s.companyLogoFiles.companyId, company), eq(s.companyLogoFiles.status, 'ACTIVE')));
    expect(active).toHaveLength(1);
    expect((await companyRow()).logoId).toBe(active[0].id);
    const other = active[0].id === a.id ? b.id : a.id;
    expect((await fileRow(other)).status).toBe('DELETING');
  });
  it('recusa foto de outra empresa ou de outro criador; o banco rejeita logo_id cruzado', async () => {
    const foreign = await ready(png, owner, companyB);
    expect((await http('PUT', '/companies/current/logo', { logoId: foreign.id })).statusCode).toBe(404);
    const byOwner = await ready();
    expect((await http('PUT', '/companies/current/logo', { logoId: byOwner.id }, adminUser)).statusCode).toBe(404);
    await expect(db.update(s.companies).set({ logoId: foreign.id }).where(eq(s.companies.id, company))).rejects.toThrow();
  });
  it('não pronta dá 409, expirada dá 410, sem papel dá 403', async () => {
    const notReady = await pending();
    expect((await http('PUT', '/companies/current/logo', { logoId: notReady.id })).statusCode).toBe(409);
    const old = await ready();
    await db.update(s.companyLogoFiles).set({ unattachedExpiresAt: new Date(Date.now() - 1000) }).where(eq(s.companyLogoFiles.id, old.id));
    expect((await http('PUT', '/companies/current/logo', { logoId: old.id })).statusCode).toBe(410);
    expect((await http('PUT', '/companies/current/logo', { logoId: null }, collaborator)).statusCode).toBe(403);
    expect((await http('PUT', '/companies/current/logo', { logoId: 'x' })).statusCode).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL com 404 em `PUT /companies/current/logo`.

- [ ] **Step 3: Implementar `setLogo` no serviço**

```ts
  async setLogo(ctx: LogoContext, logoId: string | null) {
    const outcome = await this.database.db.transaction(async tx => {
      // Mesma ordem de travas de CompaniesService.update: empresa primeiro, depois arquivos por ID.
      await tx.execute(sql`select id from companies where id = ${ctx.companyId} for update`);
      const { role } = await assertCompanyManager(tx, ctx.companyId, ctx.userId);
      const [company] = await tx.select().from(companies).where(and(eq(companies.id, ctx.companyId), eq(companies.status, 'ACTIVE'))).limit(1);
      if (!company) throw new NotFoundException('Empresa não encontrada');
      if (company.logoId === logoId) return { company, role, previous: undefined as string | null | undefined };
      const ids = [...new Set([company.logoId, logoId].filter((value): value is string => !!value))].sort();
      const files = ids.length ? await tx.select().from(companyLogoFiles)
        .where(and(eq(companyLogoFiles.companyId, ctx.companyId), inArray(companyLogoFiles.id, ids))).orderBy(companyLogoFiles.id).for('update') : [];
      if (company.logoId) {
        const current = files.find(f => f.id === company.logoId);
        if (!current || current.status !== 'ACTIVE' || current.objectDeletedAt) throw new ConflictException('Foto atual inconsistente. Recarregue a empresa.');
      }
      if (logoId) {
        const next = files.find(f => f.id === logoId && f.createdByUserId === ctx.userId);
        if (!next) throw new NotFoundException('Foto não encontrada');
        if (next.status !== 'READY') throw new ConflictException('A foto ainda não está pronta');
        if (!next.unattachedExpiresAt || next.unattachedExpiresAt <= new Date()) throw new GoneException(EXPIRED_READY);
      }
      const now = new Date();
      // A anterior sai de ACTIVE antes da nova entrar, por causa do índice único parcial.
      if (company.logoId) await tx.update(companyLogoFiles).set({ status: 'DELETING', deletedAt: now, updatedAt: now }).where(eq(companyLogoFiles.id, company.logoId));
      if (logoId) await tx.update(companyLogoFiles).set({ status: 'ACTIVE', unattachedExpiresAt: null, updatedAt: now }).where(eq(companyLogoFiles.id, logoId));
      const [saved] = await tx.update(companies).set({ logoId, updatedAt: now }).where(eq(companies.id, ctx.companyId)).returning();
      return { company: saved, role, previous: company.logoId };
    });
    if (outcome.previous !== undefined) this.logger.log({ event: 'company_logo_changed', ...ctx, previousLogoId: outcome.previous, logoId });
    return { ...outcome.company, role: outcome.role };
  }
```

- [ ] **Step 4: Rota no controller**

```ts
  @Put('current/logo')
  @UseGuards(CompanyGuard)
  @ApiHeader({ name: 'X-Company-Id', required: true })
  @ApiBody({ schema: z.toJSONSchema(setCompanyLogoSchema, { io: 'input' }) as Record<string, unknown> })
  @ApiOperation({ summary: 'Associa a foto pronta à empresa ou remove com logoId null (OWNER/ADMIN)' })
  setLogo(@Req() request: RequestContext, @Body() body: unknown, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    parseInput(emptySchema, query ?? {});
    reply.header('Cache-Control', 'private, no-store');
    return this.logos.setLogo(this.ctx(request), parseInput(setCompanyLogoSchema, body).logoId);
  }
```

- [ ] **Step 5: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 15 PASS.
Run: `npm run backend:typecheck` → Expected: sem erros.

- [ ] **Step 6: Checkpoint**: o `PATCH /companies/current` continua sem aceitar `logoId` (teste da Task 5).

### Task 9: Links em lote (`GET /companies/logos/access`)

**Files:**
- Modify: `backend/src/companies/company-logo.service.ts`, `company-logo.controller.ts`
- Modify: `backend/tests/company-logo.test.ts`

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa: links em lote', () => {
  it('devolve só a miniatura das empresas com vínculo ativo e foto ACTIVE', async () => {
    expect((await http('GET', '/companies/logos/access', undefined, owner, null)).json()).toEqual({ items: [] });
    const a = await activate();
    const b = await activate(png, outsider, companyB);
    const mine = await http('GET', '/companies/logos/access', undefined, owner, null);
    expect(mine.statusCode).toBe(200);
    expect(mine.headers['cache-control']).toBe('private, no-store');
    const items = mine.json().items as { companyId: string; logoId: string; url: string; expiresAt: string }[];
    expect(items.map(i => i.companyId).sort()).toEqual([company, companyB].sort());
    const rowA = await fileRow(a.id);
    expect(items.find(i => i.companyId === company)).toMatchObject({ logoId: a.id, url: `https://download.example.test/${encodeURIComponent(rowA.thumbObjectKey)}`, expiresInSeconds: 120 });
    expect(storage.signDownload).toHaveBeenCalledWith(rowA.bucket, rowA.thumbObjectKey, 'logo-128.webp', 'image/webp', false, 120);
    const theirs = (await http('GET', '/companies/logos/access', undefined, outsider, null)).json().items;
    expect(theirs).toEqual([expect.objectContaining({ companyId: companyB, logoId: b.id })]);
    await db.update(s.companyUsers).set({ status: 'INACTIVE' }).where(and(eq(s.companyUsers.companyId, companyB), eq(s.companyUsers.userId, owner)));
    expect((await http('GET', '/companies/logos/access', undefined, owner, null)).json().items.map((i: { companyId: string }) => i.companyId)).toEqual([company]);
    await db.update(s.companies).set({ status: 'INACTIVE' }).where(eq(s.companies.id, company));
    expect((await http('GET', '/companies/logos/access', undefined, owner, null)).json()).toEqual({ items: [] });
  });
  it('recusa query desconhecida', async () => {
    expect((await http('GET', '/companies/logos/access?companyId=x', undefined, owner, null)).statusCode).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL (404 em `/companies/logos/access`).

- [ ] **Step 3: Implementar `access` no serviço**

```ts
  async access(userId: string) {
    const rows = await this.database.db.select({ companyId: companies.id, logoId: companyLogoFiles.id, bucket: companyLogoFiles.bucket, key: companyLogoFiles.thumbObjectKey })
      .from(companyUsers)
      .innerJoin(companies, eq(companies.id, companyUsers.companyId))
      .innerJoin(companyLogoFiles, and(eq(companyLogoFiles.id, companies.logoId), eq(companyLogoFiles.companyId, companies.id)))
      .where(and(eq(companyUsers.userId, userId), eq(companyUsers.status, 'ACTIVE'), eq(companies.status, 'ACTIVE'), companyAvailable(companies.id),
        eq(companyLogoFiles.status, 'ACTIVE'), isNull(companyLogoFiles.objectDeletedAt)));
    if (!rows.length) return { items: [] };
    try {
      const expiresAt = new Date(Date.now() + ACCESS_TTL_SECONDS * 1000).toISOString();
      // A assinatura é local (sem chamada ao R2); só a miniatura é servida nesta entrega.
      // O cliente agenda a renovação por expiresInSeconds (relógio dele); expiresAt é só informativo (Spec D13).
      const items = await Promise.all(rows.map(async row => ({ companyId: row.companyId, logoId: row.logoId, expiresAt, expiresInSeconds: ACCESS_TTL_SECONDS,
        url: await this.storage.signDownload(row.bucket, row.key, 'logo-128.webp', 'image/webp', false, ACCESS_TTL_SECONDS) })));
      return { items };
    } catch (error) { this.unavailable('company_logo_access', { userId }, error); }
  }
```

- [ ] **Step 4: Rota no controller (antes das rotas `current/...`)**

```ts
  @Get('logos/access')
  @ApiOperation({ summary: 'Links temporários (120 s) das miniaturas das empresas do usuário' })
  access(@Req() request: RequestContext, @Query() query: unknown, @Res({ passthrough: true }) reply: FastifyReply) {
    parseInput(emptySchema, query ?? {});
    reply.header('Cache-Control', 'private, no-store');
    return this.logos.access(request.userId!);
  }
```

- [ ] **Step 5: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 17 PASS.

- [ ] **Step 6: Checkpoint**: `GET /companies/logos/access` não exige `X-Company-Id` e não conflita com `GET /companies/current`.

### Task 10: Limpeza durável e worker

**Files:**
- Modify: `backend/src/companies/company-logo.service.ts`
- Create: `backend/src/jobs/company-logo-cleanup-worker.service.ts`
- Modify: `backend/src/jobs/worker.module.ts` (imports e providers, linhas 17-23)
- Modify: `backend/tests/company-logo.test.ts` (acrescentar `import { CompanyLogoService } from '../src/companies/company-logo.service.js';`)

- [ ] **Step 1: Escrever os testes**

```ts
describe('foto da empresa: limpeza', () => {
  const past = (ms: number) => new Date(Date.now() - ms);
  it('apaga substituída, rejeitada e abandonada, sem tocar na ativa', async () => {
    const logos = app.get(CompanyLogoService);
    const old = await activate();
    const current = await activate();
    const abandoned = await ready(png, adminUser);
    await db.update(s.companyLogoFiles).set({ unattachedExpiresAt: past(1000), uploadExpiresAt: past(120_000) }).where(eq(s.companyLogoFiles.id, abandoned.id));
    await db.update(s.companyLogoFiles).set({ uploadExpiresAt: past(120_000) }).where(inArray(s.companyLogoFiles.id, [old.id, current.id]));
    const stats = await logos.cleanup();
    expect(stats.failed).toBe(0);
    const [oldRow, currentRow, abandonedRow] = await Promise.all([fileRow(old.id), fileRow(current.id), fileRow(abandoned.id)]);
    expect(oldRow).toMatchObject({ status: 'DELETED' });
    expect(abandonedRow).toMatchObject({ status: 'EXPIRED' });
    for (const row of [oldRow, abandonedRow]) { expect(row.objectDeletedAt).not.toBeNull(); expect(objects.has(row.objectKey)).toBe(false); expect(objects.has(row.thumbObjectKey)).toBe(false); }
    expect(currentRow).toMatchObject({ status: 'ACTIVE', objectDeletedAt: null });
    expect(currentRow.stagingCleanedAt).not.toBeNull();
    expect(objects.has(currentRow.objectKey)).toBe(true);
    expect(objects.has(currentRow.thumbObjectKey)).toBe(true);
  });
  it('limpeza concorrente com associação não apaga a foto ativa nem deixa estado inválido', async () => {
    const logos = app.get(CompanyLogoService);
    const candidate = await ready();
    await db.update(s.companyLogoFiles).set({ unattachedExpiresAt: past(1000) }).where(eq(s.companyLogoFiles.id, candidate.id));
    const [put] = await Promise.all([http('PUT', '/companies/current/logo', { logoId: candidate.id }), logos.cleanup()]);
    const row = await fileRow(candidate.id);
    // Já vencida: o PUT nunca associa. Se o PUT travar primeiro, responde 410 e a limpeza pula a linha (SKIP LOCKED);
    // se a limpeza travar primeiro, a foto vira EXPIRED e o PUT responde 409.
    expect([409, 410]).toContain(put.statusCode);
    expect((await companyRow()).logoId).toBeNull();
    expect(['READY', 'EXPIRED']).toContain(row.status);
    if (row.status === 'EXPIRED') expect(row.objectDeletedAt).not.toBeNull();
  });
  it('falha do R2 conta como failed e o item volta no próximo ciclo', async () => {
    const logos = app.get(CompanyLogoService);
    const old = await activate(); await activate();
    vi.mocked(storage.remove).mockRejectedValueOnce(new Error('r2 down'));
    expect((await logos.cleanup()).failed).toBeGreaterThan(0);
    expect((await fileRow(old.id)).status).toBe('DELETING');
    await logos.cleanup();
    expect((await fileRow(old.id)).status).toBe('DELETED');
  });
});
```

Acrescente `inArray` ao import de `drizzle-orm` do teste. No teste de concorrência a foto já está vencida quando as duas operações disputam a trava. Qualquer ordem serializada é válida; a asserção confere a invariante (nunca ACTIVE vencida, nunca empresa apontando para foto sem objetos).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test -w backend -- tests/company-logo.test.ts`
Expected: FAIL com `logos.cleanup is not a function`.

- [ ] **Step 3: Implementar `cleanup` no serviço**

```ts
  async cleanup(limit = 30) {
    if (!this.storage.enabled) return { cleaned: 0, failed: 0 };
    const due = sql`(
      (${companyLogoFiles.stagingCleanedAt} is null and ${companyLogoFiles.uploadExpiresAt} < now() - interval '60 seconds') or
      (${companyLogoFiles.objectDeletedAt} is null and (
        ${companyLogoFiles.status} in ('REJECTED','EXPIRED','DELETING') or
        (${companyLogoFiles.status} = 'PENDING' and ${companyLogoFiles.uploadExpiresAt} < now()) or
        (${companyLogoFiles.status} = 'READY' and ${companyLogoFiles.unattachedExpiresAt} < now())
      ))
    )`;
    const candidates = await this.database.db.select({ id: companyLogoFiles.id }).from(companyLogoFiles).where(due).orderBy(companyLogoFiles.updatedAt).limit(limit);
    let cleaned = 0, failed = 0;
    for (const candidate of candidates) {
      try {
        const changed = await this.database.db.transaction(async tx => {
          const [row] = await tx.select().from(companyLogoFiles).where(and(eq(companyLogoFiles.id, candidate.id), due)).for('update', { skipLocked: true }).limit(1);
          if (!row) return false;
          // Não trava a empresa: evita inverter a ordem de travas do PUT (empresa → arquivo).
          const [referenced] = await tx.select({ id: companies.id }).from(companies).where(and(eq(companies.id, row.companyId), eq(companies.logoId, row.id))).limit(1);
          const time = new Date(), patch: Partial<typeof companyLogoFiles.$inferInsert> = { updatedAt: time };
          // O PUT temporário pode ser reutilizado até vencer; só apaga depois do prazo + 1 minuto.
          if (!row.stagingCleanedAt && row.uploadExpiresAt.getTime() + 60_000 < time.getTime()) { await this.storage.remove(row.bucket, row.stagingKey); patch.stagingCleanedAt = time; }
          const expired = (row.status === 'PENDING' && row.uploadExpiresAt <= time) || (row.status === 'READY' && !!row.unattachedExpiresAt && row.unattachedExpiresAt <= time);
          if (!referenced && !row.objectDeletedAt && (expired || ['REJECTED', 'EXPIRED', 'DELETING'].includes(row.status))) {
            await this.storage.remove(row.bucket, row.thumbObjectKey);
            await this.storage.remove(row.bucket, row.objectKey);
            patch.objectDeletedAt = time;
            if (row.status === 'DELETING') patch.status = 'DELETED';
            else if (expired) patch.status = 'EXPIRED';
          }
          if (Object.keys(patch).length === 1) return false;
          await tx.update(companyLogoFiles).set(patch).where(eq(companyLogoFiles.id, row.id));
          return true;
        });
        if (changed) cleaned++;
      } catch (error) {
        failed++;
        this.logger.warn({ event: 'company_logo_cleanup_failed', fileId: candidate.id, errorType: error instanceof Error ? error.name : 'Unknown' });
      }
    }
    return { cleaned, failed };
  }
```

A remoção no R2 é idempotente: se a primeira chamada apagar a miniatura e a segunda falhar, a transação desfaz `objectDeletedAt` e o próximo ciclo repete as duas.

- [ ] **Step 4: Criar `backend/src/jobs/company-logo-cleanup-worker.service.ts`**

```ts
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { CompanyLogoService } from '../companies/company-logo.service.js';

@Injectable()
export class CompanyLogoCleanupWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CompanyLogoCleanupWorkerService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running: Promise<void> | null = null;
  private stopping = false;
  constructor(@Inject(CompanyLogoService) private readonly logos: CompanyLogoService) {}
  onApplicationBootstrap() { this.tick(); this.timer = setInterval(() => this.tick(), 60_000); }
  private tick() {
    if (this.running || this.stopping) return;
    this.running = this.logos.cleanup().then(stats => { if (stats.cleaned || stats.failed) this.logger.log({ event: 'company_logo_cleanup', ...stats }); })
      .catch(error => this.logger.error({ event: 'company_logo_cleanup_failed', errorType: error instanceof Error ? error.name : 'Unknown' }))
      .finally(() => { this.running = null; });
  }
  async onModuleDestroy() { this.stopping = true; if (this.timer) clearInterval(this.timer); await this.running; }
}
```

- [ ] **Step 5: Registrar no worker**

Em `backend/src/jobs/worker.module.ts`: importe `CompaniesModule` (`../companies/companies.module.js`) e `CompanyLogoCleanupWorkerService` (`./company-logo-cleanup-worker.service.js`); acrescente `CompaniesModule` ao array `imports` e `CompanyLogoCleanupWorkerService` ao array `providers`, ao lado de `ProfileAvatarCleanupWorkerService`.

- [ ] **Step 6: Rodar**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 20 PASS.
Run: `npm run backend:typecheck` → Expected: sem erros.
Run (smoke do worker, opcional se o ambiente local estiver configurado): `npm run worker:start -w backend`, aguardar a inicialização sem erro de injeção de dependência e encerrar com Ctrl+C.

### Task 11: Contratos no Swagger e verificação da Etapa 3

**Files:**
- Modify: `backend/tests/company-logo.test.ts` (acrescentar `import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';`)

- [ ] **Step 1: Teste de contrato e autenticação**

```ts
describe('foto da empresa: contratos', () => {
  it('publica as rotas no Swagger e exige autenticação', async () => {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
    expect(document.paths['/companies/current/logo/uploads'].post?.requestBody).toBeTruthy();
    expect(document.paths['/companies/current/logo'].put?.requestBody).toBeTruthy();
    expect(document.paths['/companies/logos/access'].get).toBeTruthy();
    expect((await app.inject({ method: 'GET', url: '/companies/logos/access' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PUT', url: '/companies/current/logo', payload: { logoId: null } })).statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Rodar o arquivo e a suíte inteira**

Run: `npm run test -w backend -- tests/company-logo.test.ts` → Expected: 21 PASS.
Run: `npm run backend:test` → Expected: todos os arquivos PASS, inclusive `files.test.ts`, `files-content.test.ts` e `users.test.ts` (regressão de anexos e usuários).
Run: `npm run typecheck` → Expected: sem erros em todos os workspaces.

- [ ] **Step 3: Checkpoint da Etapa 3**: enviar ao Revisor com foco em autorização (403/404 por papel, criador e empresa), FK composta, travas e idempotência.

---

## Etapa 4 — Frontend

Antes de começar: `git diff --stat frontend/src/components` deve listar `CompanyPicker.tsx` e `workspace-header.css` com as alterações preexistentes.

### Task 12: Mover o envio por PUT para `api/signed-upload.ts`

**Files:**
- Create: `frontend/src/api/signed-upload.ts`
- Delete: `frontend/src/features/profile/upload-avatar.ts`
- Modify: `frontend/src/features/profile/ProfilePage.tsx:8` e `:113`

- [ ] **Step 1: Criar `frontend/src/api/signed-upload.ts`** com o conteúdo atual de `upload-avatar.ts`, trocando apenas o nome da função (mensagens idênticas).

```ts
export function putSignedUpload(file: File, upload: { url: string; method: 'PUT'; headers: Record<string, string> }, onProgress: (percent: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    if (signal.aborted) { reject(new DOMException('Envio cancelado', 'AbortError')); return; }
    signal.addEventListener('abort', abort, { once: true });
    xhr.open(upload.method, upload.url);
    xhr.timeout = 120_000;
    for (const [key, value] of Object.entries(upload.headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => { signal.removeEventListener('abort', abort); xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Não foi possível enviar a imagem. Tente novamente.')); };
    xhr.onerror = () => { signal.removeEventListener('abort', abort); reject(new Error('Não foi possível enviar a imagem. Tente novamente.')); };
    xhr.ontimeout = () => { signal.removeEventListener('abort', abort); reject(new Error('O envio da imagem demorou demais. Tente novamente.')); };
    xhr.onabort = () => { signal.removeEventListener('abort', abort); reject(new DOMException('Envio cancelado', 'AbortError')); };
    xhr.send(file);
  });
}
```

- [ ] **Step 2: Atualizar o perfil**: em `ProfilePage.tsx`, troque `import { putAvatar } from './upload-avatar';` por `import { putSignedUpload } from '../../api/signed-upload';` e a chamada `await putAvatar(` por `await putSignedUpload(`. Remova `upload-avatar.ts`.

- [ ] **Step 3: Verificar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `git grep -n "upload-avatar\|putAvatar" -- frontend/src` → Expected: nenhuma ocorrência.

- [ ] **Step 4: Checkpoint**: mudança só de local, sem alteração de comportamento.

### Task 13: Contratos no cliente da API

**Files:**
- Modify: `frontend/src/api/client.ts:8` (tipo `Company`), tipos novos após a linha 8, e o objeto `api` junto de `companies`/`company` (~linha 406)

- [ ] **Step 1: Tipos**

Troque a linha 8 por:

```ts
export type Company = { id: string; name: string; role: string; accountId: string; logoId: string | null };
export type CompanyLogoMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type CompanyLogoUpload = { file: { id: string; status: string }; upload: { url: string; method: 'PUT'; headers: Record<string, string>; expiresAt: string } | null };
export type CompanyLogoCompletion = { file: { id: string; status: string; mimeType: string; width: number; height: number; sizeBytes: number; thumbnail: { width: number; height: number; sizeBytes: number } | null }; expiresAt: string | null };
export type CompanyLogoAccess = { companyId: string; logoId: string; url: string; expiresAt: string; expiresInSeconds: number };
```

(`CompanyProfile = Company & {...}` herda `logoId`.)

- [ ] **Step 2: Operações**, logo depois de `updateCompany`:

```ts
  beginCompanyLogoUpload: (companyId: string, input: { mimeType: CompanyLogoMime; sizeBytes: number }, key: string) => request<CompanyLogoUpload>('/companies/current/logo/uploads', { method: 'POST', headers: { 'Idempotency-Key': key }, body: json(input) }, { companyId }),
  completeCompanyLogoUpload: (companyId: string, id: string) => request<CompanyLogoCompletion>(`/companies/current/logo/uploads/${id}/complete`, { method: 'POST', body: '{}' }, { companyId }),
  setCompanyLogo: (companyId: string, logoId: string | null) => request<CompanyProfile>('/companies/current/logo', { method: 'PUT', body: json({ logoId }) }, { companyId }),
  companyLogosAccess: () => request<{ items: CompanyLogoAccess[] }>('/companies/logos/access'),
```

- [ ] **Step 3: Rodar o typecheck e corrigir os pontos que montam `Company` à mão**

Run: `npm run frontend:typecheck`
Expected: erro em `frontend/src/features/companies/CompanyPage.tsx` no `summary` do `onSuccess` de `save` (falta `logoId`). Corrija para:

```ts
        const summary = { id: result.id, name: result.name, role: result.role, accountId: result.accountId, logoId: result.logoId };
```

Corrija da mesma forma qualquer outro objeto `Company` montado à mão que o typecheck apontar (não use `as`). Rode de novo: Expected: sem erros.

- [ ] **Step 4: Checkpoint**: critério de aceite 13 da Spec coberto pelo compilador (`logoId` obrigatório no tipo).

### Task 14: `CompanyLogo` no header

**Files:**
- Create: `frontend/src/components/CompanyLogo.tsx`
- Modify: `frontend/src/components/CompanyPicker.tsx` (badge do gatilho e `.header-company__initials` das opções; **a partir do estado não commitado**)
- Modify: `frontend/src/components/workspace-header.css` (acrescentar no fim; não reescrever os blocos existentes)
- Create: `frontend/e2e/company-logo.spec.ts`

- [ ] **Step 1: Criar o E2E com a simulação de API (base para as Tasks 14 e 15)**

`frontend/e2e/company-logo.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { localWebOrigin } from './origin';

const companyA = '11111111-1111-4111-8111-111111111111', companyB = '22222222-2222-4222-8222-222222222222';
const logoA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', fileNew = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
type Role = 'OWNER' | 'COLLABORATOR';
type MockCompany = { id: string; name: string; role: Role; accountId: string; logoId: string | null };
type State = { companies: MockCompany[]; logoStatus: number; begins: number; puts: { logoId: string | null }[]; uploads: number; failApply: boolean; accessCalls: number; accessStatus: number };

const initialState = (logoId: string | null = logoA, role: Role = 'OWNER'): State => ({
  companies: [{ id: companyA, name: 'Alfa Serviços', role, accountId: 'acc', logoId }], logoStatus: 200, begins: 0, puts: [], uploads: 0, failApply: false, accessCalls: 0, accessStatus: 200,
});
const profile = (company: MockCompany) => ({ ...company, kind: 'PJ', legalName: null, tradeName: null, taxId: null, email: null, phone: null, street: null, number: null,
  complement: null, district: null, postalCode: null, cityName: null, cityIbgeCode: null, stateCode: null, countryCode: 'BR', municipalRegistration: null,
  stateRegistration: null, cnaeCode: null, simplesNationalOption: null, simplesTaxationRegime: null, simplesIbsCbsRegime: null, caepfCode: null,
  specialTaxRegime: null, timezone: 'America/Sao_Paulo', locale: 'pt-BR', status: 'ACTIVE', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z' });

async function mockApi(page: Page, state: State) {
  await page.addInitScript(id => sessionStorage.setItem('gestaonf.companyId', id), companyA);
  const cors = { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type, X-Company-Id, Idempotency-Key', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, OPTIONS' };
  await page.route('https://uploads.example.test/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': localWebOrigin, 'access-control-allow-methods': 'PUT, OPTIONS', 'access-control-allow-headers': 'content-type, cache-control' } });
    expect(route.request().headers()).not.toHaveProperty('cookie');
    state.uploads++;
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': localWebOrigin } });
  });
  await page.route('https://downloads.example.test/**', route => state.logoStatus === 200 ? route.fulfill({ body: pngBytes, headers: { 'content-type': 'image/png' } }) : route.fulfill({ status: state.logoStatus }));
  await page.route('**:4030/**', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    const reply = (json: unknown, status = 200) => route.fulfill({ status, json, headers: cors });
    if (method === 'OPTIONS') return reply({});
    const current = state.companies.find(c => c.id === request.headers()['x-company-id']);
    if (url.pathname === '/auth/me') return reply({ id: 'user', name: 'Pedro', email: 'pedro@example.test', avatarId: null, profileVersion: 1 });
    if (url.pathname === '/companies' && method === 'GET') return reply(state.companies);
    if (url.pathname === '/companies' && method === 'POST') {
      const created: MockCompany = { id: companyB, name: (request.postDataJSON() as { name: string }).name, role: 'OWNER', accountId: 'acc', logoId: null };
      state.companies.push(created); return reply(profile(created), 201);
    }
    if (url.pathname === '/companies/logos/access') {
      state.accessCalls++;
      // expiresAt usa o relógio real do Node de propósito, para divergir do page.clock.
      if (state.accessStatus !== 200) return reply({ message: 'Armazenamento temporariamente indisponível.' }, state.accessStatus);
      return reply({ items: state.companies.filter(c => c.logoId).map(c => ({ companyId: c.id, logoId: c.logoId, url: `https://downloads.example.test/${c.logoId}?v=${state.accessCalls}`, expiresAt: new Date(Date.now() + 120_000).toISOString(), expiresInSeconds: 120 })) });
    }
    if (url.pathname === '/companies/current' && method === 'GET' && current) return reply(profile(current));
    if (url.pathname === '/companies/current/logo/uploads') {
      state.begins++; expect(request.headers()['idempotency-key']).toBeTruthy(); expect(request.headers()['x-company-id']).toBe(current?.id);
      return reply({ file: { id: fileNew, status: 'PENDING' }, upload: { url: 'https://uploads.example.test/staging', method: 'PUT', headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' }, expiresAt: new Date(Date.now() + 600_000).toISOString() } }, 201);
    }
    if (url.pathname === `/companies/current/logo/uploads/${fileNew}/complete`) return reply({ file: { id: fileNew, status: 'READY', mimeType: 'image/webp', width: 1080, height: 1080, sizeBytes: 1000, thumbnail: { width: 128, height: 128, sizeBytes: 100 } }, expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    if (url.pathname === '/companies/current/logo' && method === 'PUT' && current) {
      const body = request.postDataJSON() as { logoId: string | null }; state.puts.push(body);
      if (state.failApply) { state.failApply = false; return reply({ message: 'Armazenamento temporariamente indisponível.' }, 503); }
      current.logoId = body.logoId; return reply(profile(current));
    }
    if (url.pathname === '/fiscal/certificate') return reply(null);
    return reply({ items: [], total: 0 });
  });
}
```

Testes do header, no mesmo arquivo:

```ts
test('header: miniatura no gatilho e no dropdown, iniciais sem foto, uma única consulta em lote', async ({ page }) => {
  const state = initialState();
  state.companies.push({ id: companyB, name: 'Beta Consultoria', role: 'OWNER', accountId: 'acc', logoId: null });
  await mockApi(page, state);
  await page.goto('/empresa');
  const trigger = page.getByRole('button', { name: /Empresa ativa: Alfa Serviços/ });
  await expect(trigger.locator('.header-company__badge')).toHaveClass(/is-image/);
  await expect(trigger.locator('.header-company__badge img')).toHaveAttribute('src', /downloads\.example\.test\/aaaaaaaa/);
  await trigger.click();
  const menu = page.locator('#workspace-company-menu');
  await expect(menu.getByRole('button', { name: /Alfa Serviços/ }).locator('img')).toBeVisible();
  const beta = menu.getByRole('button', { name: /Beta Consultoria/ }).locator('.header-company__initials');
  await expect(beta).not.toHaveClass(/is-image/);
  await expect(beta.locator('img')).toHaveCount(0);
  expect(state.accessCalls).toBe(1);
});

test('header: imagem com erro renova uma vez e depois mostra iniciais, sem repetição', async ({ page }) => {
  const state = initialState(); state.logoStatus = 404;
  await mockApi(page, state);
  await page.goto('/empresa');
  const badge = page.getByRole('button', { name: /Empresa ativa/ }).locator('.header-company__badge');
  await expect.poll(() => state.accessCalls).toBeGreaterThanOrEqual(2);
  await expect(badge.locator('img')).toHaveCount(0);
  await expect(badge).not.toHaveClass(/is-image/);
  const calls = state.accessCalls;
  await page.waitForTimeout(1500); // asserção negativa: nenhuma nova renovação
  expect(state.accessCalls).toBe(calls);
  expect(calls).toBeLessThanOrEqual(2);
});

test('header: relógio do navegador adiantado não renova os links em laço', async ({ page }) => {
  const state = initialState();
  await page.clock.install({ time: new Date(Date.now() + 10 * 60_000) });
  await mockApi(page, state);
  await page.goto('/empresa');
  const badge = page.getByRole('button', { name: /Empresa ativa/ }).locator('.header-company__badge');
  await expect(badge.locator('img')).toBeVisible();
  // Passos de 1 s dão tempo às respostas da rota (assíncronas em tempo real) entre um timer e outro.
  for (let second = 0; second < 240; second++) await page.clock.runFor(1_000);
  expect(state.accessCalls).toBeGreaterThanOrEqual(2);
  expect(state.accessCalls).toBeLessThanOrEqual(3);
});

test('header: renovação que falha espera 60 s entre tentativas e mantém a miniatura', async ({ page }) => {
  const state = initialState();
  await page.clock.install();
  await mockApi(page, state);
  await page.goto('/empresa');
  const badge = page.getByRole('button', { name: /Empresa ativa/ }).locator('.header-company__badge');
  await expect(badge.locator('img')).toBeVisible();
  state.accessStatus = 503;
  for (let second = 0; second < 240; second++) await page.clock.runFor(1_000);
  expect(state.accessCalls).toBeGreaterThanOrEqual(2);
  expect(state.accessCalls).toBeLessThanOrEqual(4);
  await expect(badge.locator('img')).toBeVisible();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run (com `npm run frontend:dev` em outro terminal): `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts`
Expected: FAIL (o badge ainda mostra iniciais; não há `img`).

- [ ] **Step 3: Criar `frontend/src/components/CompanyLogo.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import { api, type CompanyLogoAccess } from '../api/client';
import { initials } from '../utils/format';

export const COMPANY_LOGOS_KEY = ['company-logos-access'] as const;
type LogoOwner = { id: string; name: string; logoId?: string | null };
const MARGIN_MS = 5_000;
const AFTER_ERROR_MS = 60_000;
type LogosState = { data?: { items: CompanyLogoAccess[] }; dataUpdatedAt: number; errorUpdatedAt: number };

/** Por quanto tempo os links valem depois de recebidos. Só usa o relógio do cliente; expiresAt (relógio do servidor) nunca é comparado com Date.now() (Spec D13). */
function usableFor(items: CompanyLogoAccess[] | undefined) {
  return items?.length ? Math.min(...items.map(item => item.expiresInSeconds)) * 1000 - MARGIN_MS : 0;
}

/** Espera até a próxima renovação; false sem links. Depois de uma falha, espera AFTER_ERROR_MS em vez de repetir em seguida. */
function refreshIn(state: LogosState) {
  if (!state.data?.items.length) return false as const;
  const due = state.errorUpdatedAt > state.dataUpdatedAt ? state.errorUpdatedAt + AFTER_ERROR_MS : state.dataUpdatedAt + usableFor(state.data.items);
  return Math.max(1_000, due - Date.now());
}

export function useCompanyLogoUrl(company: LogoOwner | undefined) {
  const client = useQueryClient();
  const logoId = company?.logoId ?? null;
  // Uma consulta compartilhada por todas as instâncias; a renovação vem do refetchInterval (sem timers próprios).
  const access = useQuery({
    queryKey: COMPANY_LOGOS_KEY, queryFn: api.companyLogosAccess, enabled: Boolean(logoId), retry: false,
    staleTime: query => usableFor(query.state.data?.items),
    refetchInterval: query => refreshIn(query.state),
  });
  const item = access.data?.items.find(entry => entry.companyId === company?.id);
  const url = logoId && item?.logoId === logoId ? item.url : null;
  // Orçamento de UMA renovação extra por logoId: lista desatualizada ou falha ao carregar a imagem.
  const [renewedFor, setRenewedFor] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ logoId: string; urls: string[] } | null>(null);
  const failedUrls = failed?.logoId === logoId ? failed.urls : [];
  const renew = () => { if (!logoId || renewedFor === logoId) return; setRenewedFor(logoId); void client.invalidateQueries({ queryKey: COMPANY_LOGOS_KEY }, { cancelRefetch: false }); };
  useEffect(() => {
    // Sincroniza com dado externo: a lista de links ainda não conhece o logoId exibido.
    if (logoId && access.isSuccess && item?.logoId !== logoId) renew();
  });
  const visible = url && failedUrls.length < 2 && !failedUrls.includes(url) ? url : null;
  function onError() {
    if (!logoId || !url) return;
    const urls = [...failedUrls, url];
    setFailed({ logoId, urls });
    if (urls.length === 1) renew();
  }
  return { url: visible, onError };
}

export function CompanyLogo({ company, className }: { company: LogoOwner | undefined; className: string }) {
  const logo = useCompanyLogoUrl(company);
  return <span className={logo.url ? `${className} is-image` : className} aria-hidden="true">
    {logo.url ? <img src={logo.url} alt="" width={128} height={128} decoding="async" onError={logo.onError} />
      : company ? initials(company.name) : <Building2 size={16} strokeWidth={2} />}
  </span>;
}
```

O efeito sem lista de dependências é intencional e barato: só chama `renew()` quando há divergência, e `renew()` é limitado a uma vez por `logoId`. O `cancelRefetch: false` impede que várias instâncias com a mesma falha disparem várias buscas simultâneas.

- [ ] **Step 4: Usar no `CompanyPicker.tsx` (sobre o estado não commitado)**

No gatilho, substitua o bloco

```tsx
      <span className="header-company__badge" aria-hidden="true">
        {activeCompany ? initials(activeCompany.name) : <Building2 size={16} strokeWidth={2} />}
      </span>
```

por

```tsx
      <CompanyLogo company={activeCompany} className="header-company__badge" />
```

e, em cada opção, `<span className="header-company__initials" aria-hidden="true">{initials(item.name)}</span>` por

```tsx
            <CompanyLogo company={item} className="header-company__initials" />
```

Acrescente `import { CompanyLogo } from './CompanyLogo';` e remova `Building2` e `initials` dos imports se ficarem sem uso. Não altere mais nada no arquivo.

- [ ] **Step 5: CSS, acrescentado no fim de `workspace-header.css`**

```css
/* Foto da empresa (CompanyLogo): a imagem ocupa o badge; o fundo colorido sai para não tingir logos com transparência. */
.header-company__badge,
.header-company__initials { overflow: hidden; }
.header-company__badge.is-image,
.header-company__initials.is-image,
.header-company__option.is-selected .header-company__initials.is-image { background: #fff; box-shadow: inset 0 0 0 1px rgba(16, 78, 100, .14); }
.header-company__badge img,
.header-company__initials img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
```

Custo: tamanho fixo (32 e 34 px), sem animação nova e sem deslocamento de layout; a miniatura tem poucos KB.

- [ ] **Step 6: Rodar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts` → Expected: 4 PASS.
Run: `git diff frontend/src/components/CompanyPicker.tsx frontend/src/components/workspace-header.css` → Expected: as alterações preexistentes continuam presentes e as novas se limitam às trocas acima.

- [ ] **Step 7: Checkpoint**: verificação manual por teclado no header (Tab até o gatilho, Enter abre, Escape fecha e devolve o foco), sem regressão.

### Task 15: `CompanyLogoField`, lista de `/empresa` e fluxo de cadastro

**Files:**
- Create: `frontend/src/features/companies/CompanyLogoField.tsx`
- Create: `frontend/src/features/companies/company-logo.css`
- Modify: `frontend/src/features/companies/CompanyPage.tsx` (estado, `save.onSuccess` ~91-106, `openCompany`/`newCompany`/`closeModal`, lista ~166, intro do modal ~183)
- Modify: `frontend/e2e/company-logo.spec.ts`

- [ ] **Step 1: Ampliar a simulação e escrever os testes**

No `mockApi`: acrescente `keys: string[]` ao tipo `State`, `keys: []` em `initialState` e, no handler de `/companies/current/logo/uploads`, `state.keys.push(request.headers()['idempotency-key']);`.

```ts
const choosePng = async (page: Page, trigger: () => Promise<void>) => {
  const chooser = page.waitForEvent('filechooser');
  await trigger();
  await (await chooser).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: pngBytes });
};
const headerBadge = (page: Page) => page.getByRole('button', { name: /Empresa ativa/ }).locator('.header-company__badge');

test('modal: envia por teclado, troca e remove; reflete no header e na lista', async ({ page }) => {
  const state = initialState(null);
  await mockApi(page, state);
  await page.goto('/empresa');
  await page.getByRole('button', { name: 'Abrir cadastro de Alfa Serviços' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Enviar foto' }).focus();
  await choosePng(page, () => page.keyboard.press('Enter'));
  await expect(dialog.getByText('Foto atualizada.')).toBeVisible();
  expect([state.begins, state.uploads]).toEqual([1, 1]);
  expect(state.puts).toEqual([{ logoId: fileNew }]);
  await expect(headerBadge(page).locator('img')).toHaveAttribute('src', /bbbbbbbb/);
  await expect(page.locator('.company-list__logo img')).toHaveAttribute('src', /bbbbbbbb/);
  await expect(dialog.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Remover foto' }).click();
  await expect(dialog.getByText('Foto removida.')).toBeVisible();
  expect(state.puts.at(-1)).toEqual({ logoId: null });
  await expect(headerBadge(page).locator('img')).toHaveCount(0);
});

test('modal: falha ao aplicar permite tentar de novo sem reenviar; clique duplo não duplica', async ({ page }) => {
  const state = initialState(null); state.failApply = true;
  await mockApi(page, state);
  await page.goto('/empresa');
  await page.getByRole('button', { name: 'Abrir cadastro de Alfa Serviços' }).click();
  const dialog = page.getByRole('dialog');
  await choosePng(page, () => dialog.getByRole('button', { name: 'Enviar foto' }).click());
  await expect(dialog.getByRole('alert')).toContainText('Armazenamento temporariamente indisponível');
  await dialog.getByRole('button', { name: 'Tentar novamente' }).dblclick();
  await expect(dialog.getByText('Foto atualizada.')).toBeVisible();
  expect([state.begins, state.uploads]).toEqual([1, 1]);
  expect(state.puts).toHaveLength(2);
});

test('modal: colaborador vê a foto e não tem ações', async ({ page }) => {
  await mockApi(page, initialState(logoA, 'COLLABORATOR'));
  await page.goto('/empresa');
  await page.getByRole('button', { name: 'Abrir cadastro de Alfa Serviços' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.company-logo-field img')).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Enviar foto|Trocar foto|Remover foto/ })).toHaveCount(0);
});

test('cadastro: foto escolhida sobe logo após criar; falha mantém a empresa e permite tentar de novo', async ({ page }) => {
  const state = initialState(null); state.failApply = true;
  await mockApi(page, state);
  await page.goto('/empresa');
  await page.getByRole('button', { name: 'Novo' }).click();
  const dialog = page.getByRole('dialog');
  await choosePng(page, () => dialog.getByRole('button', { name: 'Escolher foto' }).click());
  await expect(dialog.getByRole('img', { name: 'Prévia da foto selecionada' })).toBeVisible();
  expect(state.begins).toBe(0);
  await dialog.getByLabel(/Nome de exibição/).fill('Beta Consultoria');
  await dialog.getByRole('button', { name: 'Cadastrar empresa' }).click();
  await expect(dialog.getByRole('alert')).toContainText('A empresa foi cadastrada, mas a foto não foi enviada');
  expect(state.companies.map(c => c.name)).toContain('Beta Consultoria');
  await dialog.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(dialog.getByText('Foto atualizada.')).toBeVisible();
  // Em dev o StrictMode repete o efeito: pode haver 2 reservas, sempre com a MESMA chave, e um único envio ao R2.
  expect(new Set(state.keys).size).toBe(1);
  expect(state.uploads).toBe(1);
  expect(state.puts.at(-1)).toEqual({ logoId: fileNew });
});
```

Se o formulário de criação exigir outros campos obrigatórios além do nome, preencha-os no teste com valores válidos (consulte `field(...)` com `required: true` em `CompanyPage.tsx`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts`
Expected: os 4 testes do header PASS; os 4 novos FAIL (botão "Enviar foto" inexistente).

- [ ] **Step 3: Criar `frontend/src/features/companies/CompanyLogoField.tsx`**

```tsx
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { api, ApiError, type Company, type CompanyLogoMime, type CompanyProfile } from '../../api/client';
import { putSignedUpload } from '../../api/signed-upload';
import { CompanyLogo, COMPANY_LOGOS_KEY } from '../../components/CompanyLogo';
import './company-logo.css';

const LOGO_TYPES: readonly CompanyLogoMime[] = ['image/jpeg', 'image/png', 'image/webp'];
const LOGO_MAX_BYTES = 5 * 1024 * 1024;
export type LogoSelection = { file: File; key: string };
type Step = { selection: LogoSelection } | { fileId: string };
type Status =
  | { kind: 'idle'; message?: string }
  | { kind: 'uploading'; progress: number }
  | { kind: 'processing' }
  | { kind: 'applying' }
  | { kind: 'error'; message: string; retry: Step | null };
type Props =
  | { mode: 'create'; pending: LogoSelection | null; onPendingChange: (selection: LogoSelection | null) => void }
  | { mode: 'edit'; company: Company | undefined; editable: boolean; initialSelection?: LogoSelection | null };

/** Pré-checagem local; o servidor continua sendo a autoridade (assinatura, pixels, dimensões). */
function pickLogo(file: File): LogoSelection | string {
  if (!LOGO_TYPES.includes(file.type as CompanyLogoMime)) return 'Use uma imagem JPEG, PNG ou WebP.';
  if (file.size > LOGO_MAX_BYTES) return 'A imagem deve ter até 5 MB.';
  return { file, key: crypto.randomUUID() };
}

function applyToCache(client: QueryClient, profile: CompanyProfile) {
  // Não grava ['company', id]: o formulário do modal é reiniciado quando esse dado muda e perderia edições não salvas.
  client.setQueryData<Company[]>(['companies'], previous => previous?.map(item => item.id === profile.id ? { ...item, logoId: profile.logoId } : item));
  void client.invalidateQueries({ queryKey: ['company', profile.id], refetchType: 'none' });
  void client.invalidateQueries({ queryKey: ['companies'] });
  void client.invalidateQueries({ queryKey: COMPANY_LOGOS_KEY });
}

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function CompanyLogoField(props: Props) {
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const company = props.mode === 'edit' ? props.company : undefined;
  const initial = props.mode === 'edit' ? props.initialSelection ?? null : null;
  const [selection, setSelection] = useState<LogoSelection | null>(initial);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const busy = status.kind === 'uploading' || status.kind === 'processing' || status.kind === 'applying';
  const preview = useObjectUrl((props.mode === 'create' ? props.pending : status.kind === 'idle' ? null : selection)?.file ?? null);

  async function send(companyId: string, step: Step, controller: AbortController) {
    const active = abortRef.current;
    if (busyRef.current && active && active !== controller && !active.signal.aborted) return; // clique repetido
    abortRef.current = controller; busyRef.current = true;
    const update = (value: Status) => { if (!controller.signal.aborted) setStatus(value); };
    let fileId = 'fileId' in step ? step.fileId : undefined;
    try {
      if ('selection' in step) {
        const { file, key } = step.selection;
        update({ kind: 'uploading', progress: 0 });
        const reservation = await api.beginCompanyLogoUpload(companyId, { mimeType: file.type as CompanyLogoMime, sizeBytes: file.size }, key);
        // O abort cancela só o envio ao R2; finalizar e aplicar seguem mesmo se o modal fechar.
        if (reservation.upload) await putSignedUpload(file, reservation.upload, progress => update({ kind: 'uploading', progress }), controller.signal);
        update({ kind: 'processing' });
        fileId = (await api.completeCompanyLogoUpload(companyId, reservation.file.id)).file.id;
      }
      update({ kind: 'applying' });
      applyToCache(client, await api.setCompanyLogo(companyId, fileId!));
      if (!controller.signal.aborted) { setSelection(null); setStatus({ kind: 'idle', message: 'Foto atualizada.' }); }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      const code = cause instanceof ApiError ? cause.status : 0;
      const restart = code === 400 || code === 410;
      // Conteúdo recusado ou prazo vencido: a próxima tentativa precisa de nova reserva (nova chave).
      if (restart && 'selection' in step) setSelection(current => current?.key === step.selection.key ? { ...current, key: crypto.randomUUID() } : current);
      const retry: Step | null = code === 400 && !fileId ? null : fileId && !restart ? { fileId } : selection ? { selection } : null;
      const message = cause instanceof Error ? cause.message : 'Não foi possível enviar a foto.';
      update({ kind: 'error', retry, message: initial ? `A empresa foi cadastrada, mas a foto não foi enviada. ${message}` : message });
    } finally { if (abortRef.current === controller) busyRef.current = false; }
  }

  useEffect(() => () => abortRef.current?.abort(), []);
  const companyId = company?.id;
  useEffect(() => {
    // Continuação do cadastro: a empresa acabou de ser criada com uma foto escolhida.
    // Em StrictMode o efeito roda duas vezes; a 1ª execução é abortada e a reserva é idempotente pela mesma chave.
    if (!initial || !companyId) return;
    const controller = new AbortController();
    void send(companyId, { selection: initial }, controller);
    return () => controller.abort();
  }, [initial, companyId]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    const picked = pickLogo(file);
    if (typeof picked === 'string') { setStatus({ kind: 'error', message: picked, retry: null }); return; }
    if (props.mode === 'create') { props.onPendingChange(picked); setStatus({ kind: 'idle' }); return; }
    if (!company) return;
    setSelection(picked);
    void send(company.id, { selection: picked }, new AbortController());
  }

  function retry() {
    if (status.kind !== 'error' || !status.retry || !company) return;
    const step = 'selection' in status.retry && selection ? { selection } : status.retry;
    void send(company.id, step, new AbortController());
  }

  async function remove() {
    if (!company || busyRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller; busyRef.current = true;
    setStatus({ kind: 'applying' });
    try {
      applyToCache(client, await api.setCompanyLogo(company.id, null));
      if (!controller.signal.aborted) setStatus({ kind: 'idle', message: 'Foto removida.' });
    } catch (cause) {
      if (!controller.signal.aborted) setStatus({ kind: 'error', message: cause instanceof Error ? cause.message : 'Não foi possível remover a foto.', retry: null });
    } finally { if (abortRef.current === controller) busyRef.current = false; }
  }

  const statusText = status.kind === 'uploading' ? `Enviando foto… ${status.progress}%` : status.kind === 'processing' ? 'Processando a imagem…'
    : status.kind === 'applying' ? 'Aplicando a foto…' : status.kind === 'idle' ? status.message ?? '' : '';
  const canEdit = props.mode === 'create' || props.editable;
  const chooseLabel = props.mode === 'create' ? (props.pending ? 'Trocar foto' : 'Escolher foto') : company?.logoId ? 'Trocar foto' : 'Enviar foto';

  return <div className="company-logo-field">
    <div className="company-form__mark company-logo-field__image">
      {preview ? <img src={preview} alt="Prévia da foto selecionada" /> : <CompanyLogo company={company} className="company-logo-field__logo" />}
    </div>
    {canEdit && <div className="company-logo-field__actions">
      <input ref={inputRef} type="file" accept={LOGO_TYPES.join(',')} hidden onChange={choose} />
      <button type="button" className="button button--secondary" disabled={busy} onClick={() => inputRef.current?.click()}><ImagePlus size={15} aria-hidden="true" />{chooseLabel}</button>
      {props.mode === 'create' && props.pending && <button type="button" className="button button--secondary" onClick={() => props.onPendingChange(null)}><Trash2 size={15} aria-hidden="true" />Remover seleção</button>}
      {props.mode === 'edit' && company?.logoId && <button type="button" className="button button--secondary" disabled={busy} onClick={() => void remove()}><Trash2 size={15} aria-hidden="true" />Remover foto</button>}
    </div>}
    {canEdit && <p className="company-logo-field__hint">JPEG, PNG ou WebP, até 5 MB, mínimo 128 × 128 px. Imagens não quadradas são recortadas no centro.{props.mode === 'create' ? ' A foto é enviada logo após cadastrar a empresa.' : ''}</p>}
    <p className="company-logo-field__status" role="status" aria-live="polite">{statusText}</p>
    {status.kind === 'error' && <div className="inline-error" role="alert">{status.message}{status.retry && <button type="button" onClick={retry}><RotateCcw size={14} aria-hidden="true" />Tentar novamente</button>}</div>}
  </div>;
}
```

O `<input type="file">` fica `hidden` (fora da ordem de foco e do focus trap do modal, que filtra elementos sem `getClientRects`); o `<button>` nativo é o controle acessível por teclado. Com o atributo `disabled` e o `busyRef`, cliques repetidos não iniciam uma segunda operação.

- [ ] **Step 4: Criar `frontend/src/features/companies/company-logo.css`**

```css
.company-logo-field { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px 14px; }
.company-logo-field__image { width: 56px; height: 56px; overflow: hidden; }
.company-logo-field__image > img,
.company-logo-field__logo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.company-logo-field__logo { display: grid; place-items: center; width: 100%; height: 100%; font-size: 15px; font-weight: 700; }
.company-logo-field__logo.is-image { background: #fff; }
.company-logo-field__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.company-logo-field__actions .button { min-height: 32px; padding: 0 11px; font-size: 12px; }
.company-logo-field__hint,
.company-logo-field__status { grid-column: 1 / -1; margin: 0; color: var(--muted); font-size: 10.5px; }
.company-logo-field > .inline-error { grid-column: 1 / -1; }
.company-list__identity-row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.company-list__logo { display: grid; place-items: center; flex: none; width: 32px; height: 32px; overflow: hidden; border-radius: 6px; background: #eef2f4; color: #4a5761; font-size: 11.5px; font-weight: 700; }
.company-list__logo.is-image { background: #fff; box-shadow: inset 0 0 0 1px rgba(16, 78, 100, .14); }
.company-list__logo img { display: block; width: 100%; height: 100%; object-fit: cover; }
```

- [ ] **Step 5: Integrar no `CompanyPage.tsx`**

1. Imports:

```tsx
import { CompanyLogo } from '../../components/CompanyLogo';
import { CompanyLogoField, type LogoSelection } from './CompanyLogoField';
```

2. Estado, junto de `certificateFile`:

```tsx
  const [logoSelection, setLogoSelection] = useState<LogoSelection | null>(null);
  const [autoLogo, setAutoLogo] = useState<LogoSelection | null>(null);
```

3. Em `openCompany`, `newCompany` e `closeModal`, acrescente `setLogoSelection(null); setAutoLogo(null);` ao lado dos resets existentes.

4. Em `save.onSuccess`, logo depois de `if (target.mode === 'create') setCompanyId(result.id);`:

```tsx
      if (target.mode === 'create' && logoSelection) {
        // A foto escolhida no cadastro sobe logo após criar; o modal continua aberto, agora em edição.
        setAutoLogo(logoSelection);
        setLogoSelection(null);
        setModal({ mode: 'edit', companyId: result.id });
        setToast('Empresa cadastrada com sucesso.');
        save.reset();
        return;
      }
```

(O `summary` já inclui `logoId` desde a Task 13, então a nova empresa aparece em `['companies']` e o campo a encontra.)

5. Lista: dentro de cada `company-list__item`, envolva o `<span className="company-list__identity">…</span>` existente:

```tsx
              <span className="company-list__identity-row"><CompanyLogo company={item} className="company-list__logo" /><span className="company-list__identity"><strong>{item.name}</strong><small>{item.id === companyId ? 'Empresa selecionada' : 'Clique para abrir o cadastro'}</small></span></span>
```

6. Intro do modal: substitua `<div className="company-form__mark"><Building2 size={22} /></div>` por:

```tsx
          {modal.mode === 'create'
            ? <CompanyLogoField mode="create" pending={logoSelection} onPendingChange={setLogoSelection} />
            : <CompanyLogoField key={editingId} mode="edit" company={companies.data?.find((item) => item.id === editingId)} editable={editable} initialSelection={autoLogo} />}
```

O `key={editingId}` recria o campo ao trocar de empresa; a troca de `create` para `edit` também remonta o campo, o que dispara o envio automático. `Building2` continua importado porque o estado vazio da lista o usa.

- [ ] **Step 6: Rodar**

Run: `npm run frontend:typecheck` → Expected: sem erros.
Run: `npm run test:e2e -w frontend -- e2e/company-logo.spec.ts` → Expected: 8 PASS.

- [ ] **Step 7: Checkpoint**: editar um campo do formulário, enviar a foto e confirmar que o valor digitado continua no campo (o cache de `['company', id]` não foi sobrescrito).

### Task 16: Verificação da Etapa 4

- [ ] **Step 1: Suítes e build**

Run: `npm run frontend:typecheck` e `npm run frontend:build` → Expected: sem erros.
Run: `npm run frontend:test:e2e` (todos os specs de `frontend/e2e`) → Expected: PASS, inclusive `sale-attachments.spec.ts` e `users.spec.ts`. As suítes de `frontend/tests` com configs próprias (`playwright.crm.config.ts` etc.) não são afetadas e ficam fora desta verificação.

- [ ] **Step 2: Regressão manual do avatar**: em `/meu-perfil`, enviar uma foto e salvar; ela aparece no menu do usuário (o envio agora usa `putSignedUpload`).

- [ ] **Step 3: Verificação de interface**
- Teclado: Tab até "Enviar foto", Enter abre o seletor; foco visível; Escape fecha o modal e devolve o foco.
- `git diff --stat frontend/src/components` confirma que as alterações preexistentes do header continuam no working tree.
- DevTools > Network com a página aberta por 3 minutos: uma chamada a `/companies/logos/access` a cada ~115 s e uma miniatura por empresa visível, sem repetição em laço.

- [ ] **Step 4: Checkpoint da Etapa 4**: enviar ao Revisor.

---

## Etapa final

### Task 17: Revisão integrada e critérios de aceite

- [ ] **Step 1: Suítes completas**

Run: `npm run typecheck`, `npm run db:check`, `npm run backend:test`, `npm run frontend:build`, `npm run frontend:test:e2e` → Expected: tudo verde.

- [ ] **Step 2: Validação real com R2 (ambiente local configurado)**

Com `npm run infra:up`, `npm run backend:dev` e `npm run frontend:dev`: enviar uma imagem 1080 × 1080 real em `/empresa`. Conferir:
- reserva 201, PUT no R2 200, finalização 200, `PUT /companies/current/logo` 200;
- no banco, a linha em `company_logo_files` está ACTIVE com `width` 1080 e `thumb_width` 128;
- no bucket, existem `company-logos/<companyId>/<fileId>/logo.webp` e `logo-128.webp`;
- depois de trocar a foto e esperar pelo menos 2 ciclos do worker, os objetos da anterior foram removidos.

Use uma empresa de teste. Se o CORS do bucket recusar o PUT, siga `infra/r2/cors.local.json` e `backend/src/files/README.md`; isso é ambiente, não mudança de código.

- [ ] **Step 3: Matriz dos critérios de aceite da Spec (seção 15)**

| Critério | Evidência |
|---|---|
| 1 Envio aparece no header, dropdown, lista e modal | E2E "modal: envia por teclado…" e "header: miniatura…" |
| 2 Troca mantém uma ACTIVE e a anterior é limpa | `company-logo.test.ts` (associação e limpeza) |
| 3 Remoção volta às iniciais | E2E "modal: envia…" (remover) |
| 4 Cadastro com foto; falha mantém a empresa | E2E "cadastro: …" |
| 5 MANAGER/COLLABORATOR sem ações e com 403 | E2E colaborador; testes de 403 |
| 6 Isolamento entre empresas e FK | Testes 404 e violação de FK |
| 7 Conteúdo inválido recusado com REJECTED | Teste de finalização (falso, pequeno) e `image-normalize.test.ts` |
| 8 Variantes WebP 1080/128 sem metadados, só a miniatura servida | `image-normalize.test.ts`; teste de links (`logo-128.webp`) |
| 9 Concorrência e idempotência | Testes de reserva concorrente, finalização concorrente e trocas simultâneas |
| 10 R2 indisponível não quebra empresas | Teste de 503 e listagem 200; fallback no E2E de erro |
| 11 Sem repetição infinita | E2E "imagem com erro renova uma vez…" |
| 12 Avatar inalterado | Caracterização (Task 1) e regressão manual (Task 16) |
| 13 `logoId` preservado ao salvar o formulário | Typecheck (`logoId` obrigatório) e Task 15 Step 7 |
| 14 Working tree do header preservado | `git diff --stat` (Tasks 14 e 16) |
| 15 Teclado, foco e `aria-live` | E2E por teclado e Task 16 Step 3 |

- [ ] **Step 4: Entrega ao usuário**: relatório consolidado com etapas, achados do Revisor e correções, testes executados (com os bytes de `logo_worst_case_bytes`) e riscos remanescentes. **Sem commit.**

---

## Autorrevisão do Plan contra a Spec

- **Cobertura:** modelo de dados e migração (Task 4); normalização compartilhada e avatar intacto (1–3); contratos 7.1–7.5 (5–9, 11); armazenamento e chaves (6, 7); ciclo de vida e worker (10); segurança e autorização (5–9); concorrência e idempotência (6–8, 10); frontend 11.1–11.3 (12–15); observabilidade (eventos `company_logo_sign_upload`, `company_logo_complete`, `company_logo_access`, `company_logo_rejected`, `company_logo_changed`, `company_logo_cleanup`, `company_logo_cleanup_failed` nas Tasks 6–10); testes (seção 13 da Spec, Tasks 1–15); critérios de aceite (17).
- **Invalidação após trocar ou remover (Spec 11.2):** `['company', id]` é invalidado sem refetch (`refetchType: 'none'`), sem gravar nele, porque `CompanyPage` reinicia o formulário sempre que esse dado muda e descartaria edições não salvas. O modal lê o `logoId` de `['companies']`, que é atualizado na hora.
- **Nomes consistentes:** `normalizeImage`, `AVATAR_IMAGE`, `COMPANY_LOGO_IMAGE`, `beginImageUploadSchema`, `CompanyLogoService.begin/complete/setLogo/access/cleanup`, `COMPANY_LOGOS_KEY`, `useCompanyLogoUrl`, `CompanyLogo`, `CompanyLogoField`, `LogoSelection`, `putSignedUpload`.
