# Conta Passos - Endurecimento de Segurança - Plan 1 - Dependências

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar as vulnerabilidades críticas e altas das dependências de produção do frontend e do backend, e remover o worker Python sem uso (frente F1). A migração do backend para Zod 4 vem por último e não atrasa as correções urgentes.

**Architecture:** Atualizações dirigidas por pacote, sempre dentro da faixa semver quando a correção já existe nela. Major só onde é inevitável: bull-board 9, sharp 0.35 (que conta como major por estar em 0.x) e Zod 4 no backend. A seção `overrides` do npm só entra se faltar correção dentro da faixa, e cada override leva justificativa escrita. Os efeitos colaterais são cobertos por testes de caracterização escritos **antes** da troca de versão (pipelines do sharp; defaults, validação e contrato de `details` do Zod).

**Tech Stack:** Next.js 16.5 / React 19 / Tailwind 4 (Vercel); Fastify 5 / TypeScript / Prisma 5 / sharp / bull-board (Railway); Vitest 4; npm 11 (lockfile v3).

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Endurecimento de Segurança - Spec.md` (frente F1: R1.1 a R1.6, Aceite F1; D1, D2).

**Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (branch `main`, base e359269).

---

## Regras de execução

- **Sem commits nem staging.** Os passos de commit do formato padrão foram omitidos. Recomendação ao Pedro: ao fim de cada etapa aprovada pelo Revisor, ele mesmo faz o commit daquela etapa antes de começar a próxima. Assim cada etapa é publicada e revertida sozinha, e o Zod (Etapa 4) não se mistura às urgentes.
- **Trabalhar na `main` local, sem worktree.** As etapas mexem quase só em manifestos e lockfiles, e a separação entre elas vem dos commits do Pedro. Uma worktree duplicaria `node_modules` e o `.venv` sem ganho.
- **Nenhuma migration** neste Plan. Nada de `prisma db push`.
- **Versão do npm:** usar a instalada (11.x, `npm -v`) para não mudar o formato do lockfile.
- Não rodar `npm audit fix --force`. Não aceitar major que o Plan não autorize.
- Etapas 1, 2 e 3 são independentes e publicáveis sozinhas, na ordem recomendada 1 → 2 → 3. A Etapa 4 só começa depois que a Etapa 2 estiver publicada e verificada em produção.

## Baseline registrada em 12/12/2026

| Item | Backend | Frontend |
|---|---|---|
| `npx tsc --noEmit` | exit 0 | exit 0 |
| Testes unitários | 105 arquivos, 623 testes passando (`npm test`) | 27 arquivos, 231 testes passando (`npm test`) |
| Lint | não há script | `npx eslint`: 79 problemas (34 erros, 45 avisos), anteriores a este Plan. **Nova referência após a Etapa 1 (13/12/2026): 31 erros e 120 avisos**, com as 5 regras novas do react-hooks 7 (`set-state-in-effect`, `purity`, `immutability`, `static-components` e `refs`) rebaixadas para aviso em `frontEnd/eslint.config.mjs`, por decisão do Pedro (dívida para limpeza dedicada) |
| `npm audit --omit=dev` | 3 críticas, 9 altas, 9 moderadas | 2 críticas, 4 altas, 2 moderadas |

### Baseline da integração em Docker (registrada em 13/12/2026)

A suíte de integração **já está vermelha na base e359269**. A Etapa 2 não piorou nada: o Revisor encontrou o mesmo conjunto exato de 262 linhas `FAIL` na base e na Etapa 2. Nas duas, o vitest deu 260 falhando, 307 passando e 14 pulados (581 testes, sem presskit).

- **Causa provável:** os fixtures criam `precos` aninhados no `lote_kit`. Só que o gatilho legado `lotes_kit_precos_padrao_trigger` (`prisma/migrations/20261210100000_tipos_inscricao_expand/migration.sql:114`) já inseriu os preços padrão, e o resultado é `Unique constraint failed` em `lote_kit_precos (lote_id, tipo)`. A migration de contração da v2 (`20261218100000_tipos_inscricao_contract`) deve remover esse gatilho.
- **Por que `test:docker:migrate` não roda como está:** a pasta da migration de contração existe localmente, vazia (não é gitignorada; só não entra no git por estar vazia), e é do Pedro. **Não apagar, não mover e não preencher.** Como não há `BackEnd/.dockerignore`, ela entra no contexto de build e o `prisma migrate deploy` falha com P3015.
- **Lista de referência:** `BackEnd/logs/integracao/baseline-fails.txt` (262 linhas, gerada do log do Revisor da base e359269 e conferida igual à da Etapa 2). Fica em `logs/`, que é gitignorada: não versionar e não fazer staging. Se ela sumir, regerar pelo procedimento abaixo sobre a árvore da Etapa 2 publicada.

**Como reproduzir sem a pasta vazia (sem alterar o repositório).** Em Git Bash, na raiz do repo. `SCRATCH` é a pasta scratchpad indicada na delegação.

    CTX="$SCRATCH/ctx-backend"; rm -rf "$CTX"; mkdir -p "$CTX"
    tar -C BackEnd --exclude=node_modules --exclude=dist --exclude=test-results --exclude=logs \
        --exclude='prisma/migrations/20261218100000_tipos_inscricao_contract' -cf - . | tar -C "$CTX" -xf -
    CTXW=$(cygpath -m "$CTX")
    printf 'services:\n  migrate-test:\n    build:\n      context: %s\n  integration-test:\n    build:\n      context: %s\n' "$CTXW" "$CTXW" > "$SCRATCH/compose.ctx.yml"
    DC="docker compose -f docker-compose.yml -f $SCRATCH/compose.ctx.yml -p contapassos-test"
    $DC --profile test --profile load down --remove-orphans
    $DC --profile test up -d --wait postgres-test redis-test mercadopago-mock-test
    $DC --profile test run --rm --build migrate-test
    $DC --profile test run --rm --build -e NO_COLOR=1 integration-test 2>&1 | tee "$SCRATCH/integracao.log"
    $DC --profile test --profile load down --remove-orphans

Repetir a cópia (`tar`) a cada execução, para o contexto refletir a árvore de trabalho atual. Se o compose travar criando o `postgres-test` por causa de bind mount a partir da pasta Temp, montar imagens próprias sem bind mount, como fez o Revisor em 13/12.

**Como extrair o conjunto de FAIL:**

    sed -E 's/\x1b\[[0-9;]*m//g' "$SCRATCH/integracao.log" | grep -E '^\s*FAIL\s' \
      | sed -E 's/\s+[0-9]+(\.[0-9]+)?m?s\s*$//' | sort -u > "$SCRATCH/fails-etapa.txt"
    comm -13 BackEnd/logs/integracao/baseline-fails.txt "$SCRATCH/fails-etapa.txt"   # FAIL novos
    comm -23 BackEnd/logs/integracao/baseline-fails.txt "$SCRATCH/fails-etapa.txt"   # FAIL que sumiram

**Critério enquanto a contração estiver pendente:**
- `comm -13` tem de sair vazio. Qualquer linha ali é regressão da etapa.
- `comm -23` também deve sair vazio. Se aparecer linha, listar no relatório e confirmar que o teste passou de fato, e não foi pulado nem deixou de existir.
- O total do resumo do vitest (passed + failed + skipped) deve ser 581, mais os testes de integração que a etapa acrescentar.

**Quando o Pedro resolver a migration de contração** (preencher o `migration.sql` ou retirar a pasta):
- voltar aos comandos normais (`npm run test:docker:up`, `test:docker:migrate`, `test:docker:integration`, `test:docker:down`), sem override;
- o critério volta a ser **suíte verde (0 FAIL)**, e `baseline-fails.txt` deve ser apagado;
- se alguma falha continuar mesmo com a contração aplicada, ela deixa de ser "baseline conhecida": rodar a mesma suíte na base com a contração aplicada para decidir se é da etapa ou da base, e levar ao Arquiteto as que forem da base.

### Versões-alvo confirmadas (npm view, 12/12/2026)

| Pacote | Atual | Alvo | Motivo |
|---|---|---|---|
| next / eslint-config-next | 16.1.6 | 16.5.1 (ou o patch de 15/12, Task 6) | RCE no Image Optimization (AVIF/SVG), bypass de proxy, SSRF, DoS |
| jspdf | 4.2.0 | 4.2.1 | HTML injection, PDF object injection |
| jspdf-autotable | 5.0.7 | 5.0.9 (peer `jspdf ^2 \|\| ^3 \|\| ^4`) | acompanhar o jspdf |
| dompurify (transitivo do jspdf) | 3.3.2 | 3.5.1, dentro de `^3.3.1` | SAFE_FOR_TEMPLATES bypass |
| zod (frontend) | 4.3.6 | 4.6.7, dentro de `^4.3.6` | consumo de memória |
| postcss / sharp (do next) | 8.4.31 / 0.34.5 | vêm com next 16.5.1 (postcss 8.5.23, sharp ^0.35.6) | leitura de arquivo; libvips |
| fastify | 5.7.2 | 5.12.9 | validação de body, auth bypass em not-found encapsulado, find-my-way, fast-uri |
| @fastify/busboy (do multipart 9.4.0, `^3.0.0`) | 3.2.0 | 3.2.7, dentro da faixa, sem mudar o multipart | DoS no multipart público |
| sharp | 0.34.5 | 0.35.6 | libvips, libheif, librsvg |
| @bull-board/api e @bull-board/fastify | 7.0.0 | 9.14.0 | @fastify/static (path traversal) |
| @bull-board/express | 7.0.0 | **remover** | sem uso em `src/`; é ele que puxa express, body-parser e proxy-addr (crítico) |
| @types/sharp | 0.31.1 | **remover** | o sharp traz os próprios tipos; o pacote é stub antigo |
| @aws-sdk/client-s3 e s3-request-presigner | 3.988.0 | último 3.x (3.1189.0 hoje) | o xml-builder novo não depende mais de fast-xml-parser (crítico) |
| zod (backend) | 3.25.76 | 4.6.7 (Etapa 4) | consumo de memória; correção só na 4.x |
| `workers/notifications/` (msgpack, semver, pydantic-settings) | worker Python sem uso | **remover a pasta** (Etapa 3) | avisos da auditoria em código morto |

## Mapa de arquivos

| Arquivo | Etapa | Responsabilidade da mudança |
|---|---|---|
| `frontEnd/package.json`, `frontEnd/package-lock.json` | 1 | versões do Next, jsPDF, Zod e transitivas |
| `BackEnd/package.json`, `BackEnd/package-lock.json` | 2 e 4 | versões de fastify, sharp, bull-board, AWS SDK, busboy; Zod 4 |
| `BackEnd/src/lib/__tests__/sharp-pipelines.test.ts` (novo) | 2 | caracterização dos pipelines do sharp usados no projeto |
| `workers/notifications/` (removida) | 3 | worker Python sem uso; documentação viva atualizada |
| `BackEnd/src/config/__tests__/env-zod-defaults.test.ts` (novo) | 4 | caracterização dos defaults do env |
| `BackEnd/src/utils/validation-details.ts` (novo) | 4 | helper único do contrato `details` (R1.6) |
| `BackEnd/src/utils/__tests__/validation-details.test.ts` (novo) | 4 | teste do helper |
| `BackEnd/src/utils/__tests__/zod-formatos.test.ts` (novo) | 4 | caracterização de email e uuid |
| `BackEnd/src/modules/categorias/__tests__/categorias-validacao.test.ts` (novo) | 4 | caracterização de 400 com `details` e do PUT parcial sem defaults |
| `BackEnd/src/app.ts:402-464` | 4 | handler global usa `instanceof ZodError` e o helper |
| 16 arquivos de rotas com `error.errors` (lista na Task 21) | 4 | `.issues` e o helper |
| `BackEnd/src/modules/categorias/categorias.routes.ts:8-20` | 4 | schema base sem defaults para o PUT |
| `BackEnd/src/modules/whatsapp/whatsapp.routes.ts:141` | 4 | `z.record` com dois argumentos |
| `BackEnd/src/config/env.ts:46` | 4 | `COOKIE_SECURE` com default antes do transform |

---

# ETAPA 1: Frontend urgente (publicável sozinha)

Escopo: R1.1 e a parte de frontend de R1.4. Revisão Implementador → Revisor ao fim da Task 5.

### Task 1: Registrar a baseline do frontend

**Files:**
- Nenhuma alteração. A saída vai para o relatório da etapa.

- [ ] **Step 1: Confirmar árvore limpa**

Run: `git -C C:/Users/pedro/Documents/GitHub/ContaPassos status --short`
Expected: nenhuma linha em `frontEnd/`. Se houver, parar e avisar o coordenador.

- [ ] **Step 2: Registrar a auditoria atual**

Run (em `frontEnd/`): `npm audit --omit=dev`
Expected: `8 vulnerabilities (2 moderate, 4 high, 2 critical)`, com next, jspdf, dompurify, postcss, sharp e zod.

- [ ] **Step 3: Registrar a baseline de qualidade**

Run (em `frontEnd/`): `npx tsc --noEmit; npm test; npx eslint`
Expected: tsc sem saída (exit 0); `Tests 231 passed`; eslint com `79 problems (34 errors, 45 warnings)`. Anote os números exatos no relatório: eles são a referência das Tasks 4 e 5.

### Task 2: Atualizar Next.js e eslint-config-next

**Files:**
- Modify: `frontEnd/package.json` (`next` e `eslint-config-next`, hoje `16.1.6` com versão exata)
- Modify: `frontEnd/package-lock.json`

- [ ] **Step 1: Instalar as versões exatas**

Run (em `frontEnd/`): `npm install --save-exact next@16.5.1 && npm install --save-dev --save-exact eslint-config-next@16.5.1`
Expected: termina sem `ERESOLVE`. Os dois aparecem como `"16.5.1"` no `package.json`.

- [ ] **Step 2: Conferir a versão resolvida e as transitivas**

Run: `npm ls next postcss sharp --omit=dev`
Expected: `next@16.5.1`; debaixo do next, `postcss@8.5.23` e `sharp@0.35.x` (≥ 0.35.6).

- [ ] **Step 3: Conferir as entradas de plataforma do sharp no lockfile**

Run: `grep -c '"node_modules/@img/sharp-linux-x64"' package-lock.json`
Expected: `1` ou mais. Se der `0`, o lockfile perdeu as dependências opcionais de Linux (bug conhecido do npm em Windows). Nesse caso, rodar `npm install --include=optional` e conferir de novo antes de seguir.

- [ ] **Step 4: Conferir os pontos de uso (R1.4)**

Sem mudar código, conferir que continuam válidos na 16.5:
- `frontEnd/next.config.mjs`: `turbopack.root`, `redirects()`, `rewrites()` de `/api/:path*`, `images` (`formats: ['image/avif', 'image/webp']`, `remotePatterns`, `minimumCacheTTL`, `deviceSizes`);
- `frontEnd/src/proxy.ts`: convenção `proxy` com `export const config`;
- `frontEnd/vercel.json`: cabeçalhos.

Não ativar `experimental.imgOptSafeMode`: na Vercel ele é ignorado, porque a otimização de imagem é da plataforma.

Run: `npx next build 2>&1 | tee "$TEMP/next-build-16.5.txt" | tail -40`
Expected: `✓ Compiled successfully`, a tabela de rotas e a linha `ƒ Proxy (Middleware)` (ou equivalente) listando o proxy. Nenhum aviso de opção inválida ou removida em `next.config.mjs`. Se surgir aviso de config, registrar o texto e parar para avaliação; não alterar config sem motivo.

### Task 3: Atualizar jsPDF, jspdf-autotable e DOMPurify

**Files:**
- Modify: `frontEnd/package.json`, `frontEnd/package-lock.json`

- [ ] **Step 1: Instalar**

Run (em `frontEnd/`): `npm install jspdf@4.2.1 jspdf-autotable@5.0.9`
Expected: sem erro; `package.json` com `"jspdf": "^4.2.1"` e `"jspdf-autotable": "^5.0.9"`.

- [ ] **Step 2: Atualizar o DOMPurify transitivo dentro da faixa**

Run: `npm update dompurify && npm ls dompurify`
Expected: `dompurify@3.5.1` (ou ≥ 3.5.0) debaixo de `jspdf@4.2.1`.

- [ ] **Step 3: Conferir os pontos de uso (R1.4)**

Os geradores usam import dinâmico (`await import("jspdf")` e `await import("jspdf-autotable")`) em:
- `frontEnd/src/app/admin/eventos/[id]/prestacao-de-contas/_components/prestacaoDeContasPdf.ts:118`
- `frontEnd/src/app/admin/financeiro/inscricoes/page.tsx:224`
- `frontEnd/src/app/admin/financeiro/pdv/page.tsx:153`
- `frontEnd/src/app/admin/financeiro/taxa-inscricao/page.tsx:273`
- `frontEnd/src/app/admin/financeiro/taxas/page.tsx:292`
- `frontEnd/src/app/dev/financeiro/page.tsx:77`

Run: `npx tsc --noEmit`
Expected: exit 0. O PDF é verificado no smoke (Task 5).

### Task 4: Atualizar o Zod do frontend e resolver transitivas restantes

**Files:**
- Modify: `frontEnd/package.json`, `frontEnd/package-lock.json`

- [ ] **Step 1: Atualizar dentro da faixa**

Run (em `frontEnd/`): `npm install zod@^4.6.7 && npm ls zod`
Expected: `zod@4.6.7` deduplicado (inclusive sob `eslint-plugin-react-hooks`).

- [ ] **Step 2: Auditar**

Run: `npm audit --omit=dev`
Expected: `found 0 vulnerabilities` ou só moderadas.

Se ainda houver alta ou crítica, para cada uma:
- (a) rodar `npm ls <pacote>` para achar o pai;
- (b) tentar `npm update <pacote>`;
- (c) se não houver correção dentro da faixa, adicionar override em `frontEnd/package.json` com um registro no relatório: pacote, GHSA, versão forçada, por que o pai não resolve e condição de remoção ("remover quando <pai> depender de <pacote> ≥ X").

Formato do override:
```json
"overrides": {
  "<pacote>": "<versão corrigida>"
}
```
Rodar a auditoria de novo depois de cada ajuste.

### Task 5: Verificação da Etapa 1 e checklist de publicação

**Files:**
- Nenhuma alteração.

- [ ] **Step 1: Typecheck, testes e lint**

Run (em `frontEnd/`): `npx tsc --noEmit; npm test; npx eslint`
Expected: tsc exit 0; `Tests 231 passed` (ou mais, nunca menos); eslint com **no máximo** 34 erros. Se o número de erros subir só por regra nova do `eslint-config-next` 16.5.1, listar as regras e os arquivos no relatório, sem corrigir em massa. A decisão fica com o Revisor e o Pedro.

> Resolvido em 13/12/2026: o react-hooks 7.1.1 levou o lint a 105 erros. Pedro escolheu rebaixar as 5 regras novas para aviso, e a referência passou a 31 erros e 120 avisos (o +1 aviso é `@next/next/no-location-assign-relative-destination` em `src/lib/api.ts:91`, intencional).

- [ ] **Step 2: Build de produção**

Run: `npm run build`
Expected: build concluído, sem erro de tipo e sem aviso de configuração.

- [ ] **Step 3: Smoke local** (com `npm run dev` do frontend e o backend local rodando, via `npm run dev` em `BackEnd/`)
- [ ] Home com cards de evento e imagens carregando (next/image).
- [ ] Página de um evento com banner e imagem do kit.
- [ ] Login com e-mail e senha; o painel do atleta abre.
- [ ] Admin: gerar um PDF financeiro (`/admin/financeiro/inscricoes`) e um de prestação de contas; os dois abrem com as tabelas.
- [ ] `/dev` só abre para DEV (o guard do `proxy.ts` funciona).

- [ ] **Step 4: Relatório da etapa**

Registrar: versões finais (`npm ls next jspdf jspdf-autotable dompurify zod`), saída do `npm audit --omit=dev`, números de testes e lint, overrides (se houver) com justificativa.

**Checklist do Pedro para publicar a Etapa 1 (Aceite F1 d):**
1. Commit da etapa (Pedro).
2. Se possível, publicar primeiro na homologação (contapassosv2) e repetir o smoke lá.
3. Publicar na Vercel (produção).
4. Smoke em produção: home e evento com imagens; login; upload de imagem de evento no admin (o upload passa pelo proxy `/api`); painel de filas em `/dev/queues`; um PDF financeiro.

**O que observar em produção (primeiras 24 h):**
- Build da Vercel mostrando Next 16.5.1.
- Nos logs da Vercel, nenhum aumento de 5xx em páginas e nas chamadas a `/_next/image`.
- Cookies de sessão funcionando pelo proxy `/api` (login e refresh sem quedas).
- No console do navegador, nenhum script novo bloqueado pela CSP (SDK do Mercado Pago e pixel da Meta).

**Rollback:** "Instant Rollback" para o deployment anterior na Vercel e revert do commit da etapa.

### Task 6: Release de segurança do Next de 15/12/2026 (condicional)

O Next anunciou para 15/12/2026 uma release de segurança na linha 16.5.x (oito falhas altas). Esta task fecha a Etapa 1 com o patch.

**Files:**
- Modify: `frontEnd/package.json`, `frontEnd/package-lock.json`

- [ ] **Step 1: Ver se o patch saiu**

Run: `npm view next dist-tags.latest`
Expected: uma versão 16.5.x maior que 16.5.1. Se ainda for 16.5.1, a task fica pendente e é reaberta depois de 15/12.

- [ ] **Step 2: Atualizar**

Run (em `frontEnd/`): `npm install --save-exact next@<versão> && npm install --save-dev --save-exact eslint-config-next@<versão>`
Expected: os dois na mesma versão.

- [ ] **Step 3: Repetir as verificações**

Repetir a Task 2 (Steps 2 a 4) e a Task 5 inteira. A publicação segue o mesmo checklist.

---

# ETAPA 2: Backend urgente (publicável sozinha)

Escopo: R1.2 e a parte de backend de R1.4, **sem** o Zod (o aviso do Zod continua até a Etapa 4, por D2). Revisão ao fim da Task 14.

### Task 7: Registrar a baseline do backend

**Files:**
- Nenhuma alteração.

- [ ] **Step 1: Auditoria e caminhos**

Run (em `BackEnd/`): `npm audit --omit=dev; npm ls @fastify/busboy proxy-addr find-my-way fast-uri fast-xml-parser @aws-sdk/xml-builder body-parser brace-expansion @fastify/static sharp zod fastify`
Expected: `21 vulnerabilities (9 moderate, 9 high, 3 critical)`. Caminhos: proxy-addr e body-parser via `@bull-board/express > express`; brace-expansion via `@bull-board/fastify > @fastify/static`; fast-xml-parser via `@aws-sdk/client-s3 > @aws-sdk/core > @aws-sdk/xml-builder`; busboy 3.2.0 via `@fastify/multipart@9.4.0`; find-my-way e fast-uri via `fastify@5.7.2`.

- [ ] **Step 2: Qualidade**

Run: `npx tsc --noEmit -p tsconfig.json; npm test`
Expected: tsc exit 0; `Tests 623 passed`.

### Task 8: Teste de caracterização dos pipelines do sharp

Fixa o comportamento atual de cada pipeline do sharp antes da troca para 0.35. O teste roda o sharp de verdade, sem mock.

**Files:**
- Create: `BackEnd/src/lib/__tests__/sharp-pipelines.test.ts`

- [ ] **Step 1: Escrever o teste**

```ts
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

// Caracterização dos pipelines do sharp usados no projeto (Plan 1, Etapa 2).
// Cada caso replica uma chamada real; o teste protege a troca de versão do sharp.

async function pngDeTeste(width: number, height: number, alpha = false): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: alpha ? 4 : 3,
      background: alpha ? { r: 200, g: 30, b: 30, alpha: 0.5 } : { r: 200, g: 30, b: 30 },
    },
  }).png().toBuffer();
}

describe('pipelines do sharp', () => {
  it('upload de evento (uploads.routes.ts:141): inside sem ampliar, webp 85', async () => {
    const entrada = await pngDeTeste(2000, 1000);
    const saida = await sharp(entrada)
      .resize(1400, 500, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1000);
    expect(meta.height).toBe(500);
  });

  it('upload de evento: não amplia imagem menor que o alvo', async () => {
    const entrada = await pngDeTeste(300, 200);
    const saida = await sharp(entrada)
      .resize(1400, 500, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const meta = await sharp(saida).metadata();
    expect(meta.width).toBe(300);
    expect(meta.height).toBe(200);
  });

  it('avatar (avatar.service.ts:92): rotate, cover 512, webp 85', async () => {
    const entrada = await pngDeTeste(1200, 800);
    const saida = await sharp(entrada)
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(512);
    expect(meta.height).toBe(512);
    expect(meta.exif).toBeUndefined();
  });

  it('bug report (bug-reports.service.ts:51): rotate, largura 1600, webp 82', async () => {
    const entrada = await pngDeTeste(3200, 1600, true);
    const saida = await sharp(entrada)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(800);
  });

  it('comprovante de meia (meia-entrada.service.ts:51): rotate, webp 88', async () => {
    const entrada = await pngDeTeste(640, 480);
    const saida = await sharp(entrada).rotate().webp({ quality: 88 }).toBuffer();
    expect((await sharp(saida).metadata()).format).toBe('webp');
  });

  it('presskit (presskit.validation.ts:76-81): metadata e miniatura com limitInputPixels', async () => {
    const entrada = await pngDeTeste(1600, 900);
    const meta = await sharp(entrada, { limitInputPixels: 40_000_000 }).metadata();
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(900);
    const miniatura = await sharp(entrada, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
    const metaMini = await sharp(miniatura).metadata();
    expect(metaMini.format).toBe('webp');
    expect(metaMini.width).toBe(640);
    expect(metaMini.height).toBe(360);
  });

  it('limitInputPixels recusa imagem acima do limite', async () => {
    const entrada = await pngDeTeste(100, 100);
    await expect(
      sharp(entrada, { limitInputPixels: 1_000 }).resize(10, 10).toBuffer(),
    ).rejects.toThrow();
  });

  it('QR do e-mail (email.service.ts:99): nearest e png com paleta', async () => {
    const entrada = await pngDeTeste(690, 690);
    const destino = 690 / 3;
    const saida = await sharp(entrada)
      .resize(destino, destino, { kernel: 'nearest' })
      .png({ compressionLevel: 9, palette: true })
      .toBuffer();
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(230);
    expect(meta.height).toBe(230);
  });

  it('entrada que não é imagem é recusada', async () => {
    await expect(sharp(Buffer.from('<html><script>x</script></html>')).metadata()).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Rodar na versão atual (0.34.5)**

Run (em `BackEnd/`): `npx vitest run src/lib/__tests__/sharp-pipelines.test.ts`
Expected: PASS (9 testes). É caracterização: se algum caso falhar já na 0.34, ajuste a **expectativa** para o comportamento observado na 0.34 (é ela que define o contrato), registre o ajuste no relatório e rode de novo até passar.

### Task 9: Remover dependências sem uso que puxam vulnerabilidades

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`

- [ ] **Step 1: Confirmar que não há uso**

Run (em `BackEnd/`): `grep -rn "bull-board/express\|from 'express'\|@types/sharp" src scripts prisma test-support --include=*.ts --include=*.mjs`
Expected: nenhuma linha.

- [ ] **Step 2: Remover**

Run: `npm uninstall @bull-board/express @types/sharp`
Expected: sem erro.

- [ ] **Step 3: Conferir**

Run: `npm ls express proxy-addr body-parser; npx tsc --noEmit -p tsconfig.json`
Expected: `npm ls` vazio (`(empty)`) para os três; tsc exit 0 (os tipos vêm do próprio sharp).

### Task 10: Atualizar fastify e os plugins @fastify dentro da faixa

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`

- [ ] **Step 1: Instalar o fastify**

Run (em `BackEnd/`): `npm install fastify@^5.12.9`
Expected: `"fastify": "^5.12.9"`.

- [ ] **Step 2: Atualizar plugins e transitivas sem trocar major**

Run: `npm update @fastify/compress @fastify/cookie @fastify/cors @fastify/helmet @fastify/multipart @fastify/rate-limit @fastify/busboy find-my-way fast-uri`
Expected: `npm ls @fastify/busboy find-my-way fast-uri` mostra busboy ≥ 3.2.2 (hoje 3.2.7), find-my-way ≥ 9.10.0 e fast-uri ≥ 3.1.9. O `@fastify/multipart` continua 9.x e o `@fastify/compress` continua 8.x: as majors 10 e 9 desses dois não fazem parte deste Plan.

Se `npm update` não mexer num transitivo, rodar `npm audit fix --omit=dev` (sem `--force`) e revisar o diff do `package.json`: só o lockfile pode mudar.

- [ ] **Step 3: Conferir os pontos de uso (R1.4)**

As correções do Fastify endurecem o parsing de Content-Type, a validação de schemas e `request.host`/`request.protocol` com proxy. Pontos a conferir:
- webhooks: `BackEnd/src/modules/webhooks/webhooks.routes.ts`, Mercado Pago com assinatura;
- `BackEnd/src/modules/whatsapp/whatsapp-webhook.routes.ts:124`, com `bodyLimit`;
- multipart: `uploads.routes.ts:66`, avatar em `usuarios.routes.ts:288`, bug-reports em `bug-reports.routes.ts:95`, comprovantes de meia;
- `trustProxy: env.TRUST_PROXY_HOPS` (`app.ts:83`) e `aplicarIpDoClienteViaProxy` (`app.ts:87-89`).

Run: `npx tsc --noEmit -p tsconfig.json && npm test`
Expected: tsc exit 0; `Tests 623 passed` ou mais (com os 9 da Task 8, 632). Inclui `src/services/__tests__/client-ip.service.test.ts` e `http-rate-limit.service.test.ts`.

### Adendo à Task 10 (12/12/2026): `trustProxy` no Fastify ≥ 5.12.1 (Spec D23)

**Causa:** a partir do Fastify 5.12.1, `getTrustProxyFn` (`node_modules/fastify/lib/request.js:45-64`) trata `trustProxy` numérico como `() => false`, e o tipo (`fastify.d.ts:153`) não aceita mais `number`. Com `trustProxy: env.TRUST_PROXY_HOPS` (`app.ts:83`), `request.ip` viraria o IP do edge do Railway para todos, quebrando rate limit, antifraude e sessões. As versões 5.8.5, 5.11.3 e 5.12.0 usam `function (a, i) { return i < tp }`.

**Decisão (A'):** fábrica `confiancaDeProxy(hops)` com a mesma semântica de hops do Fastify ≤ 5.12.0 (`false` para 0; `(addr, hop) => hop < hops`). `TRUST_PROXY_HOPS` mantém valor e significado. Descartadas: allowlist de CIDR do edge (o Railway não publica faixa estável) e pinar o Fastify ≤ 5.12.0 (mantém advisories altas). Telemetria `[proxy-peer]` só de observação.

**Risco aceito:** quem alcançar o container sem passar pelo edge consegue forjar XFF; hoje só de dentro da rede privada do Railway (pergunta ao Pedro no checklist).

**Files:**
- Modify: `BackEnd/src/services/client-ip.service.ts`
- Modify: `BackEnd/src/app.ts:79-89`
- Modify: `BackEnd/src/services/__tests__/client-ip.service.test.ts`
- Create: `BackEnd/src/services/__tests__/proxy-peer.test.ts`

- [ ] **Step 10.a: testes primeiro (devem falhar)**

Em `client-ip.service.test.ts`: import passa a `import { aplicarIpDoClienteViaProxy, confiancaDeProxy } from '../client-ip.service.js';`; em `ipVisto`, usar `Fastify({ trustProxy: confiancaDeProxy(1) })` (as 4 expectativas atuais não mudam). Acrescentar:

```ts
describe('confiancaDeProxy (semântica de hops do Fastify ≤5.12.0, Spec D23)', () => {
  async function visto(hops: number, headers: Record<string, string>) {
    const app = Fastify({ trustProxy: confiancaDeProxy(hops) });
    app.get('/', async (r) => ({ ip: r.ip, host: r.host }));
    const res = await app.inject({ method: 'GET', url: '/', remoteAddress: '10.0.0.5', headers });
    await app.close();
    return res.json() as { ip: string; host: string };
  }
  it('hops 0 ignora XFF', async () => expect((await visto(0, { 'x-forwarded-for': '6.6.6.6' })).ip).toBe('10.0.0.5'));
  it('hops 1 usa a entrada mais à direita', async () => expect((await visto(1, { 'x-forwarded-for': '6.6.6.6, 200.1.1.1' })).ip).toBe('200.1.1.1'));
  it('hops 2 usa a segunda a partir da direita', async () => expect((await visto(2, { 'x-forwarded-for': '1.1.1.1, 6.6.6.6, 200.1.1.1' })).ip).toBe('6.6.6.6'));
  it('hops 1 confia em X-Forwarded-Host como antes', async () => expect((await visto(1, { host: 'interno:8080', 'x-forwarded-host': 'api.exemplo.com' })).host).toBe('api.exemplo.com'));
  it('fábrica devolve false para hops 0', () => expect(confiancaDeProxy(0)).toBe(false));
});
```

Criar `proxy-peer.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { classificarPeer, criarMonitorDePeer } from '../client-ip.service.js';

describe('classificarPeer', () => {
  it.each([
    ['127.0.0.1', 'loopback'], ['::1', 'loopback'], ['10.1.2.3', 'privada'], ['172.20.0.1', 'privada'],
    ['192.168.0.9', 'privada'], ['100.64.0.1', 'cgnat'], ['100.127.255.1', 'cgnat'], ['100.128.0.1', 'publica'],
    ['fd12::1', 'ula'], ['fe80::1', 'linklocal'], ['::ffff:100.70.0.1', 'cgnat'], ['177.10.20.30', 'publica'],
    [undefined, 'desconhecida'], ['lixo', 'desconhecida'],
  ])('%s → %s', (addr, classe) => expect(classificarPeer(addr)).toBe(classe));
});

describe('criarMonitorDePeer', () => {
  function monitor() {
    let t = 0;
    const log = { info: vi.fn(), warn: vi.fn() };
    const m = criarMonitorDePeer({ agora: () => t, intervaloAvisoMs: 1000, log });
    return { m, log, avancar: (ms: number) => { t += ms; } };
  }
  it('registra cada combinação uma única vez e não avisa no caso normal', () => {
    const { m, log } = monitor();
    m({ remoteAddress: '100.64.0.2', viaProxyVercel: false, temXff: true });
    m({ remoteAddress: '100.64.0.3', viaProxyVercel: false, temXff: true });
    m({ remoteAddress: '100.64.0.2', viaProxyVercel: true, temXff: true });
    expect(log.info).toHaveBeenCalledTimes(2);
    expect(log.warn).not.toHaveBeenCalled();
  });
  it('avisa peer público com limite por intervalo', () => {
    const { m, log, avancar } = monitor();
    m({ remoteAddress: '177.1.1.1', viaProxyVercel: false, temXff: true });
    m({ remoteAddress: '177.1.1.2', viaProxyVercel: false, temXff: true });
    expect(log.warn).toHaveBeenCalledTimes(1);
    avancar(1000);
    m({ remoteAddress: '177.1.1.3', viaProxyVercel: false, temXff: true });
    expect(log.warn).toHaveBeenCalledTimes(2);
  });
  it('avisa peer não-loopback sem XFF e ignora loopback sem XFF (dev local)', () => {
    const { m, log } = monitor();
    m({ remoteAddress: '127.0.0.1', viaProxyVercel: false, temXff: false });
    expect(log.warn).not.toHaveBeenCalled();
    m({ remoteAddress: '100.64.0.2', viaProxyVercel: false, temXff: false });
    expect(log.warn).toHaveBeenCalledTimes(1);
  });
});
```

Run: `npx vitest run src/services/__tests__/client-ip.service.test.ts src/services/__tests__/proxy-peer.test.ts`
Expected: FALHA (as funções ainda não existem).

- [ ] **Step 10.b: implementar em `client-ip.service.ts`**

Imports: `import type { IncomingHttpHeaders } from 'node:http'` (no lugar de `IncomingMessage`) e `import { BlockList, isIP } from 'node:net'`. Assinatura: `export function aplicarIpDoClienteViaProxy(raw: { headers: IncomingHttpHeaders }, secret: string | undefined): boolean` (corpo igual; resolve TS2345/TS2769 com `IncomingMessage | Http2ServerRequest`). Acrescentar:

```ts
/** Fastify ≥5.12.1 trata trustProxy numérico como fail-closed. Esta função mantém a semântica de hops (Spec D23). */
export function confiancaDeProxy(hops: number): false | ((addr: string, hop: number) => boolean) {
  if (hops <= 0) return false;
  return (_addr, hop) => hop < hops;
}

export type ClassePeer = 'loopback' | 'privada' | 'cgnat' | 'ula' | 'linklocal' | 'publica' | 'desconhecida';

function faixa(subnets: Array<[string, number, 'ipv4' | 'ipv6']>): BlockList {
  const lista = new BlockList();
  for (const [rede, prefixo, tipo] of subnets) lista.addSubnet(rede, prefixo, tipo);
  return lista;
}

const FAIXAS: ReadonlyArray<readonly [ClassePeer, BlockList]> = [
  ['loopback', faixa([['127.0.0.0', 8, 'ipv4'], ['::1', 128, 'ipv6']])],
  ['privada', faixa([['10.0.0.0', 8, 'ipv4'], ['172.16.0.0', 12, 'ipv4'], ['192.168.0.0', 16, 'ipv4']])],
  ['cgnat', faixa([['100.64.0.0', 10, 'ipv4']])],
  ['ula', faixa([['fc00::', 7, 'ipv6']])],
  ['linklocal', faixa([['169.254.0.0', 16, 'ipv4'], ['fe80::', 10, 'ipv6']])],
];

export function classificarPeer(remoteAddress: string | undefined): ClassePeer {
  if (!remoteAddress) return 'desconhecida';
  const mapeado = remoteAddress.startsWith('::ffff:') ? remoteAddress.slice(7) : '';
  const addr = isIP(mapeado) === 4 ? mapeado : remoteAddress;
  const versao = isIP(addr);
  if (versao === 0) return 'desconhecida';
  const tipo = versao === 4 ? 'ipv4' : 'ipv6';
  for (const [classe, lista] of FAIXAS) if (lista.check(addr, tipo)) return classe;
  return 'publica';
}

export interface ObservacaoPeer { remoteAddress: string | undefined; viaProxyVercel: boolean; temXff: boolean }

/** Só telemetria: confirma em produção que o peer é o edge e que request.ip vem do XFF. Não muda comportamento. */
export function criarMonitorDePeer(opcoes: { agora?: () => number; intervaloAvisoMs?: number; log?: Pick<Console, 'info' | 'warn'> } = {}) {
  const agora = opcoes.agora ?? Date.now;
  const intervalo = opcoes.intervaloAvisoMs ?? 10 * 60_000;
  const log = opcoes.log ?? console;
  const vistos = new Set<string>();
  const ultimoAviso = new Map<string, number>();
  return ({ remoteAddress, viaProxyVercel, temXff }: ObservacaoPeer): void => {
    const classe = classificarPeer(remoteAddress);
    const origem = viaProxyVercel ? 'vercel' : 'direta';
    const chave = `${classe}|${origem}|${temXff ? 'xff' : 'sem-xff'}`;
    if (!vistos.has(chave)) {
      vistos.add(chave);
      log.info(`[proxy-peer] combinação nova classe=${classe} origem=${origem} xff=${temXff} amostraPeer=${remoteAddress ?? '-'}`);
    }
    const anomalia = classe === 'publica' || (classe !== 'loopback' && !temXff);
    if (!anomalia) return;
    const t = agora();
    const ultimo = ultimoAviso.get(chave);
    if (ultimo !== undefined && t - ultimo < intervalo) return;
    ultimoAviso.set(chave, t);
    log.warn(`[proxy-peer] request.ip pode não ser o do cliente classe=${classe} origem=${origem} xff=${temXff} peer=${remoteAddress ?? '-'}`);
  };
}
```

- [ ] **Step 10.c: ajustar `app.ts`**

Importar `confiancaDeProxy` e `criarMonitorDePeer` do mesmo módulo de `aplicarIpDoClienteViaProxy`. Linha 83: `trustProxy: confiancaDeProxy(env.TRUST_PROXY_HOPS),`. Hook das linhas 86-89 (continua o primeiro, antes do rate limit; o XFF é lido depois de `aplicarIpDoClienteViaProxy` de propósito):

```ts
const monitorDePeer = criarMonitorDePeer();
app.addHook('onRequest', async (request) => {
  const viaProxyVercel = aplicarIpDoClienteViaProxy(request.raw, env.PROXY_CLIENT_IP_SECRET);
  monitorDePeer({
    remoteAddress: request.raw.socket?.remoteAddress,
    viaProxyVercel,
    temXff: typeof request.raw.headers['x-forwarded-for'] === 'string',
  });
});
```

- [ ] **Step 10.d: verificar**

Run: os dois arquivos de teste acima (PASS); `npx tsc --noEmit -p tsconfig.json` (0 erros); `npm test` (verde, incluindo os 9 de caracterização do sharp); integração em Docker pelo procedimento da seção "Baseline da integração em Docker" (contexto sem a pasta de contração), com critério `comm -13` contra `baseline-fails.txt` vazio e mesmo total de testes; a suíte só precisa ficar verde quando a migration de contração estiver resolvida (ver a mesma seção); `grep -rn "trustProxy" src` (só `app.ts` e testes, via `confiancaDeProxy`).

**Armadilhas:** não usar `trustProxy: true` (confia em todo o XFF); não usar lista de CIDR; não mudar o schema de `TRUST_PROXY_HOPS` (`env.ts:169`).

### Task 11: Atualizar o sharp para 0.35

Quebras da 0.35 que importam aqui:
- Node mínimo 20.9.0;
- o script de install foi removido (só binário pré-compilado ou WebAssembly);
- `limitInputChannels` novo, com default 5;
- saem `failOnError`, `paletteBitDepth`, propriedades antigas do `sharpen` e `format.jp2k`.

O projeto não usa nenhuma das APIs removidas (busca feita em 12/12).

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`

- [ ] **Step 1: Instalar**

Run (em `BackEnd/`): `npm install sharp@^0.35.6`
Expected: `"sharp": "^0.35.6"`.

- [ ] **Step 2: Conferir os binários de plataforma no lockfile**

Run: `grep -o '"node_modules/@img/sharp-linux[a-z]*-x64"' package-lock.json | sort -u`
Expected: as duas linhas `"node_modules/@img/sharp-linux-x64"` (Railway) e `"node_modules/@img/sharp-linuxmusl-x64"` (Docker de teste, alpine). Se faltar alguma, rodar `npm install --include=optional` e conferir de novo.

- [ ] **Step 3: Rodar a caracterização**

Run: `npx vitest run src/lib/__tests__/sharp-pipelines.test.ts src/modules/usuarios/__tests__/avatar.service.test.ts`
Expected: PASS em todos. Se algum falhar, comparar com o registro da Task 8. Corrigir o **uso** só se a diferença vier de API alterada, e registrar o motivo. Não mudar a expectativa para esconder regressão.

- [ ] **Step 4: Confirmar que não há uso de API removida**

Run: `grep -rnE "failOnError|paletteBitDepth|jp2k|sharpen\(" src --include=*.ts`
Expected: nenhuma linha.

### Task 12: Atualizar o bull-board para 9.x

O painel só existe em desenvolvimento e só aceita loopback (`app.ts:474-521`). O risco em produção é zero, mas o pacote entra na auditoria.

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`
- Ponto de uso: `BackEnd/src/app.ts:21-23` (imports) e `:496-521` (registro)

- [ ] **Step 1: Instalar**

Run (em `BackEnd/`): `npm install @bull-board/api@^9.14.0 @bull-board/fastify@^9.14.0`
Expected: os dois na 9.14.x. `npm ls @fastify/static` mostra ≥ 10.1.10. `npm ls bull` vazio (o peer `bull` é opcional).

- [ ] **Step 2: Typecheck dos imports**

Os imports `createBullBoard` (`@bull-board/api`), `BullMQAdapter` (`@bull-board/api/bullMQAdapter`) e `FastifyAdapter` (`@bull-board/fastify`) e as chamadas `setBasePath` e `registerPlugin()` precisam continuar compilando.

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: exit 0. Se a API mudou, ajustar só o bloco de `app.ts:496-521`, mantendo o prefixo `/admin/queues` e o hook `bullBoardLocalOnly`.

- [ ] **Step 3: Smoke local do painel**

Com `npm run dev` em `BackEnd/` (perfil local), abrir `http://localhost:4000/admin/queues`.
Expected: o painel lista as filas (email, webhook, notificações, gerador, expiração, cartão). Pelo IP da rede local (não loopback), a resposta é 404.

### Task 13: Atualizar o AWS SDK e resolver transitivas restantes

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`

- [ ] **Step 1: Atualizar o SDK do S3 (R2)**

Run (em `BackEnd/`): `npm install @aws-sdk/client-s3@^3.1189.0 @aws-sdk/s3-request-presigner@^3.1189.0`
Expected: os dois na mesma versão 3.x. `npm ls fast-xml-parser @aws-sdk/xml-builder` sem fast-xml-parser ≤ 5.12.0.

- [ ] **Step 2: Auditar**

Run: `npm audit --omit=dev`
Expected: nenhuma crítica. A única alta restante é a do `zod` (resolvida na Etapa 4). Moderadas são aceitáveis e ficam listadas no relatório.

Se sobrar outra alta ou crítica, aplicar o procedimento da Task 4, Step 2 (`npm ls`, `npm update`, override com justificativa e condição de remoção, agora em `BackEnd/package.json`).

- [ ] **Step 3: Pontos de uso do SDK**

`BackEnd/src/config/r2.ts`, `uploads.service.ts` (`getSignedUrl`, `PutObjectCommand`, `GetObjectCommand`), `avatar.service.ts` (multipart upload e `ListObjectsV2`), `presskit.storage.ts`, `meia-entrada.service.ts`, `bug-reports.service.ts`.

Run: `npx tsc --noEmit -p tsconfig.json && npm test`
Expected: tsc exit 0; todos os testes passando (inclui `presskit.storage.test.ts`, `avatar-multipart.test.ts`, `avatar.service.test.ts`).

### Task 14: Verificação da Etapa 2 e checklist de publicação

**Files:**
- Nenhuma alteração.

- [ ] **Step 1: Build**

Run (em `BackEnd/`): `npm run build`
Expected: `prisma generate` e `tsc` sem erro.

- [ ] **Step 2: Suíte de integração em Linux (valida lockfile, binário musl do sharp e Fastify novo)**

Run: o procedimento da seção "Baseline da integração em Docker" (contexto copiado sem a pasta `20261218100000_tipos_inscricao_contract`, override de compose no scratchpad, log em `$SCRATCH/integracao.log`).
Expected:
- o `npm ci` do `Dockerfile.test` (node:22-alpine) passa;
- o `migrate-test` conclui;
- `comm -13` contra `BackEnd/logs/integracao/baseline-fails.txt` sai vazio (nenhum FAIL novo);
- `comm -23` sai vazio ou vem justificado no relatório;
- o total é 581 testes, mais os de integração acrescentados.

Não usar `git stash` nem mexer na pasta da migration de contração. Se ela já estiver resolvida, usar os comandos `npm run test:docker:*` normais, com critério de 0 FAIL.

> Executado pelo Revisor em 13/12/2026 (imagens próprias, sem bind mount): `npm ci` e sharp musl ok, 260 falhando, 307 passando, 14 pulados, conjunto de FAIL idêntico ao da base.

- [ ] **Step 3: Relatório da etapa**

Registrar: `npm ls fastify sharp @bull-board/api @bull-board/fastify @aws-sdk/client-s3 @fastify/busboy`, saída do `npm audit --omit=dev` (esperado: só o zod como alta), números de testes, overrides (se houver) com justificativa, e a contagem do vitest de integração (passed, failed, skipped) com as saídas de `comm -13` e `comm -23`.

**Checklist do Pedro para publicar a Etapa 2 (Aceite F1 d):**
1. Confirmar no Railway que o serviço Backend roda Node ≥ 20.9.0 (exigência do sharp 0.35 e do Fastify 5). Se a versão não estiver fixada, fixar antes do deploy.
2. Commit da etapa (Pedro). Se possível, publicar primeiro na homologação.
3. Publicar os serviços do Railway que usam este `package.json`: Backend, Workers e WhatsApp Worker (o push na main já republica os três).
4. Smoke em produção:
   - login;
   - upload de imagem de evento no admin (multipart e sharp);
   - troca de avatar;
   - envio de um relatório de bug com imagem (multipart público);
   - painel de filas em `/dev/queues`;
   - um PDF financeiro (sem relação com o backend novo, mas faz parte do aceite);
   - um pagamento Pix de teste ou a conferência de um webhook recente processado no painel `/dev`.


**Verificado em 13/12/2026 (sessão principal, só leitura):**
- Railway produção: Backend (2 réplicas, us-east4), Workers (us-east4) e **WhatsApp Worker** (us-west2, `npm run start:worker:whatsapp`) usam `/BackEnd` e rodam **Node 22.23.5** (Railpack, versão não fixada; a homologação já usa Node 26.13.1). Os três serviços são republicados a cada push na main, porque não há watch patterns.
- Não existe serviço do worker Python no Railway.
- Linha de base D23 (24 h até 13/12 15:50 UTC): 761 sessões, 26 IPs distintos, nenhuma `COMPROMISED`. Os dois IPs 46.151.x.x somam 722 sessões de cerca de 260 usuários. **Correção de 13/12:** esses IPs são nós da CDN da borda da Railway em São Paulo, não da Vercel. O navegador chama `api.contapassos.com.br` direto e, com `TRUST_PROXY_HOPS=1`, o Fastify fica com o nó da CDN; o caminho pela Vercel (segredo válido) grava o IP real. **Isso já acontece antes da Etapa 2.** A correção (usar o `X-Real-Ip` da Railway fora do caminho da Vercel) fica para depois da Etapa 2 conferida. Depois do deploy, a comparação do item 3 vale contra este cenário.

**Acréscimo ao checklist do Pedro (D23, `trustProxy`):**
1. Antes do deploy (linha de base, só leitura): `SELECT count(DISTINCT ip_address), count(*) FROM sessoes WHERE criado_em > now() - interval '24 hours';`
2. Até 15 min depois do deploy, no log do Railway: buscar `[proxy-peer]`. Esperado `classe=cgnat` ou `classe=privada`, com `origem=direta` e `origem=vercel`, sempre `xff=true`. Não deve aparecer `request.ip pode não ser o do cliente`.
3. Depois de 1 a 24 h: repetir a consulta; a proporção de IPs distintos deve ficar parecida com a da linha de base (um único IP repetido indica regressão). Observar SESSION_COMPROMISED ou 429 em massa.
4. Rollback se 2 ou 3 falharem: reverter o deploy (Fastify anterior). Não mexer em `TRUST_PROXY_HOPS`. Enviar classe e peer registrados ao Arquiteto.
5. Nas semanas seguintes: qualquer `classe=publica` é anomalia a investigar.
6. Perguntas de topologia (não bloqueiam): o serviço do Backend no Railway tem TCP Proxy ou outro domínio público além de `api.contapassos.com.br`? (se sim, recomenda-se desativar). Algum serviço chama o Backend pela rede privada (`*.railway.internal`)?

**Verificado em 14/12/2026 (pós-deploy das Etapas 1 a 3, push 4b94b65 em 13/12 16:08 UTC, só leitura):**
- Vercel: build com Next 16.5.1, Ready. Railway: Fastify novo no ar (o `Content-Type` estrito devolve 415), `/health` ok.
- Comparação entre janelas de 22 h antes e depois: sessões 660 → 637, IPs distintos 20 → 27, nenhuma COMPROMISED, sem buraco por hora. Nenhum 5xx no `ErrorLog`, nenhum erro de sharp ou plugin, o único 415 foi o teste da verificação.
- Webhooks do MP: 46 jobs DONE, nenhum FAILED. Os 7 `signature_invalid` são de um único pagamento, com retentativas, dentro do histórico. E-mails: todos SENT, nada preso. Workers ok.
- O aumento de 403 vem do aceite dos Termos de Serviço, sem relação com o Plan 1.
- Novo na Vercel: 3 erros 500 em requisições `?_rsc` ("The router state header was sent but could not be parsed"). Há zero na janela anterior. Baixo impacto; acompanhar no patch do Next (Task 6).
- Railway (depois do login no CLI): os três serviços em SUCCESS desde 13/12 13:08 (-03). `[proxy-peer]`: só `classe=cgnat` com `origem=direta` (peer 100.64.0.1) e `origem=vercel` (100.64.0.2 e .4), sempre `xff=true`, nenhum aviso `request.ip pode não ser o do cliente`. Nenhum erro de sharp, de plugin ou de nível error. Duas réplicas no ar. O único 415 nos logs HTTP é o teste. Os timeouts do Redis do rate limit continuam (pré-existentes, Plan 2).
- Smoke com login (upload, avatar, PDF, `/dev/queues`) fica com o Pedro.

**O que observar em produção (primeiras 24 h):**
- Logs de subida sem `Could not load the "sharp" module` nem erro de plugin Fastify.
- `/health` respondendo.
- No `/dev`, sem aumento de `ErrorLog` (rotas de upload, webhooks, multipart). Nos logs HTTP do Railway, nenhum aumento de **400 ou 415** em rotas que antes aceitavam a mesma requisição. O parser de `Content-Type` do Fastify 5.12 ficou mais estrito (RFC 9110): `application/json; charset=utf-8; boundary`, por exemplo, passou a dar 415.
- **Webhooks do Mercado Pago e do WAHA:** conferir nos logs HTTP do Railway que as rotas de webhook não respondem 415, e no painel de notificações do Mercado Pago que as entregas recentes foram aceitas. Se aparecer 415 em webhook, é regressão desta etapa: fazer o rollback (reverter o deploy) e mandar ao Arquiteto o `Content-Type` exato registrado.
- Webhooks do Mercado Pago processados normalmente.
- Fila de e-mails escoando (o e-mail com QR usa sharp).

**Rollback:** redeploy do deployment anterior no Railway e revert do commit da etapa.

---

# ETAPA 3: Remoção do worker Python (publicável sozinha)

Escopo: R1.3 (revisado em 12/12/2026). O Pedro confirmou e a verificação no código comprovou que o worker Python `workers/notifications/` está fora de uso:
- teve um único commit (`49d0a2e`, 18/05/2026);
- a fila `notificacoes` é consumida pelo worker Node (`BackEnd/src/workers/notificacoes.worker.ts`, iniciado em `server.ts:127` e `worker.ts:132`);
- nada no repositório inicia o worker (package.json, docker-compose, `scripts/local-dev.mjs`);
- o ADR-017 (item 7) registra que ele não roda em produção e não tem role no banco.

A pasta é removida em vez de atualizada. Isso também elimina os avisos de msgpack, pydantic-settings e semver. Revisão ao fim da Task 16.

### Task 15: Remover a pasta do worker

**Files:**
- Delete: `workers/notifications/` inteira (app, tests, pyproject.toml, uv.lock, README.md e os logs locais `notifications-worker.*.log`)
- Delete: `workers/`, se ficar vazia

- [ ] **Step 1: Conferir que nada referencia a pasta antes de apagar**

Run (na raiz do repo): `git grep -n -I -e "workers/notifications" -e "notifications-worker" -- . ":(exclude)workers/notifications"`
Expected: só referências em documentação (por exemplo, o ADR-017, a auditoria antiga, `.planning/`). Se aparecer referência em código, script, Dockerfile, docker-compose ou package.json, PARAR e reportar.

- [ ] **Step 2: Apagar**

Run: `git rm -r -q --cached workers/notifications 2>/dev/null; rm -rf workers/notifications && rmdir workers 2>/dev/null; git status --short workers`
Expected: a pasta deixa de existir. Sem commit nem staging: se o `git rm --cached` tiver deixado arquivos no índice, desfazer com `git restore --staged workers` para que a remoção apareça apenas como deleção não preparada (o commit é do Pedro).

Observação: não mexer nas cópias em `.worktrees/` e em `BackEnd/.local/`; são outras árvores de trabalho.

### Task 16: Atualizar referências na documentação do repositório e verificar

**Files:**
- Modify: documentos do repositório que descrevem o worker Python como componente ativo (localizados no Step 1 da Task 15), exceto registros históricos datados (auditorias antigas, entradas do `.planning/STATE.md`), que ficam como estão.

- [ ] **Step 1: Ajustar a documentação viva**

Em cada documento vivo (por exemplo, README da raiz, `docs/operations/local-development.md`, ADR-017 se descrever o worker como existente), trocar a menção por uma nota curta: "O worker Python `workers/notifications/` foi removido em 13/12/2026 (decisão D22 de 12/12/2026); a fila `notificacoes` é consumida pelo worker Node (`BackEnd/src/workers/notificacoes.worker.ts`)."

- [ ] **Step 2: Verificar que nada quebrou**

Run (em `BackEnd/`): `npx tsc --noEmit; npm test`
Expected: tsc exit 0; mesma contagem de testes da baseline (ou da Etapa 2, se já concluída).

Run (na raiz): `git grep -n -I "workers/notifications"`
Expected: só registros históricos e a nota de remoção.

- [ ] **Step 3: Relatório**

Registrar: arquivos removidos, documentos alterados e o resultado das verificações.

**Checklist do Pedro para publicar a Etapa 3:**
1. Conferir na lista de serviços do Railway que não existe serviço rodando o worker Python. Se existir, desligá-lo **antes** do commit (ele disputaria a fila com o worker Node).
2. Commit da etapa (deleção da pasta e documentação).
3. Nenhum deploy é necessário além do normal: nenhum serviço publicado usa a pasta.

**Rollback:** `git revert` do commit; a pasta continua no histórico do git.

---

# ETAPA 4: Zod 4 no backend (etapa final)

Escopo: R1.5, R1.6 e Aceite F1 (e). Só começa com a Etapa 2 publicada e verificada em produção.

**Estratégia:** primeiro, testes de caracterização ainda na v3. Depois, todas as mudanças que funcionam nas duas versões (helper de `details`, `.issues`, `z.record` com dois argumentos, `COOKIE_SECURE`, schema de categoria sem defaults). Só então a troca de versão, seguida de correção dos erros de compilação e da caracterização de novo.

**Riscos específicos já encontrados no código:**

| Risco na v4 | Onde | Efeito se ignorado | Task |
|---|---|---|---|
| `.default()` deixa de passar pelo `transform` (retorna o valor default cru) | `BackEnd/src/config/env.ts:46` (`COOKIE_SECURE: z.string().transform(...).default('false')`) | `env.COOKIE_SECURE` viraria a string `'false'`, que é verdadeira em JS (cookie `Secure` invertido) | 18, 22 |
| Defaults passam a ser aplicados dentro de campos opcionais, inclusive via `.partial()` | `categorias.routes.ts:20` (`categoriaSchema.partial()` com `tipo` e `genero` com default) | O PUT de categoria sobrescreveria `tipo` e `genero` | 18, 22 |
| `z.record` com um argumento deixa de existir | `whatsapp.routes.ts:141` | erro de compilação | 22 |
| `ZodError.errors` removido | 16 arquivos de rotas | erro de compilação | 21 |
| `error.name === 'ZodError'` no handler global | `app.ts:407,443` | depende do nome da classe na v4 | 20 |
| Mensagens default mudam ("Required" vira "Invalid input: ...") | campos sem mensagem própria | texto em inglês diferente para o usuário | 25 |

### Task 18: Testes de caracterização (ainda na v3)

**Files:**
- Create: `BackEnd/src/config/__tests__/env-zod-defaults.test.ts`
- Create: `BackEnd/src/utils/__tests__/zod-formatos.test.ts`
- Create: `BackEnd/src/modules/categorias/__tests__/categorias-validacao.test.ts`

- [ ] **Step 1: Defaults do env**

`BackEnd/src/config/__tests__/env-zod-defaults.test.ts`:
```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Sem o .env local: o teste controla todas as variáveis.
vi.mock('dotenv/config', () => ({}));

const ORIGINAL = { ...process.env };
const SEGREDO = 'x'.repeat(40);

beforeEach(() => {
  vi.resetModules();
  process.env.JWT_SECRET = SEGREDO;
  process.env.JWT_ACCESS_SECRET = SEGREDO;
  process.env.JWT_REFRESH_SECRET = SEGREDO;
  process.env.RESEND_API_KEY = 're_teste';
  delete process.env.COOKIE_SECURE;
  delete process.env.RATE_LIMIT_MODE;
  delete process.env.TRUST_PROXY_HOPS;
  delete process.env.PAYMENT_GATEWAY;
});

afterEach(() => {
  process.env = { ...ORIGINAL };
});

async function carregarEnv() {
  return (await import('../env.js')).env;
}

describe('env: defaults sensíveis à versão do Zod', () => {
  it('COOKIE_SECURE ausente vira o booleano false', async () => {
    const env = await carregarEnv();
    expect(env.COOKIE_SECURE).toBe(false);
  });

  it('COOKIE_SECURE=true vira o booleano true', async () => {
    process.env.COOKIE_SECURE = 'true';
    const env = await carregarEnv();
    expect(env.COOKIE_SECURE).toBe(true);
  });

  it('COOKIE_SECURE=false vira o booleano false', async () => {
    process.env.COOKIE_SECURE = 'false';
    const env = await carregarEnv();
    expect(env.COOKIE_SECURE).toBe(false);
  });

  it('defaults de enum e número continuam com o tipo de saída', async () => {
    const env = await carregarEnv();
    expect(env.RATE_LIMIT_MODE).toBe('enforce');
    expect(env.TRUST_PROXY_HOPS).toBe(1);
    expect(env.PAYMENT_GATEWAY).toBe('mercadopago');
  });

  it('variáveis opcionais ausentes ficam undefined (preprocess com optional)', async () => {
    delete process.env.RATE_LIMIT_REDIS_URL;
    delete process.env.PROXY_CLIENT_IP_SECRET;
    const env = await carregarEnv();
    expect(env.RATE_LIMIT_REDIS_URL).toBeUndefined();
    expect(env.PROXY_CLIENT_IP_SECRET).toBeUndefined();
  });

  it('variável opcional só com espaços vira undefined', async () => {
    process.env.RATE_LIMIT_KEY_SECRET = '   ';
    const env = await carregarEnv();
    expect(env.RATE_LIMIT_KEY_SECRET).toBeUndefined();
  });
});
```

- [ ] **Step 2: Formatos (email e uuid)**

`BackEnd/src/utils/__tests__/zod-formatos.test.ts`:
```ts
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

// Caracterização: estes são os formatos aceitos hoje pela validação de e-mail e uuid.
// Na v4 o resultado precisa ser igual, senão usuários existentes deixam de entrar.
const email = z.string().email();
const uuid = z.string().uuid();

const EMAILS_ACEITOS = [
  'atleta@contapassos.com.br',
  'Nome.Sobrenome+corrida@gmail.com',
  "o'neil@example.com",
  'joao_silva-1@sub.dominio.com.br',
  'user@xn--exmplo-bva.com',
  'MAIUSCULO@DOMINIO.COM',
];

const EMAILS_RECUSADOS = [
  'user@localhost',
  'user@dominio.c',
  '.user@dominio.com',
  'a..b@dominio.com',
  'user@-dominio.com',
  'sem-arroba.com',
  'user@dominio..com',
];

describe('formato de e-mail', () => {
  it.each(EMAILS_ACEITOS)('aceita %s', (valor) => {
    expect(email.safeParse(valor).success).toBe(true);
  });
  it.each(EMAILS_RECUSADOS)('recusa %s', (valor) => {
    expect(email.safeParse(valor).success).toBe(false);
  });
});

describe('formato de uuid', () => {
  it('aceita crypto.randomUUID()', () => {
    for (let i = 0; i < 20; i += 1) expect(uuid.safeParse(randomUUID()).success).toBe(true);
  });
  it('recusa texto que não é uuid', () => {
    expect(uuid.safeParse('nao-e-uuid').success).toBe(false);
    expect(uuid.safeParse('cmabc123def456ghi789jkl0').success).toBe(false);
  });
});
```

- [ ] **Step 3: Rotas de categoria (contrato 400 e PUT parcial)**

`BackEnd/src/modules/categorias/__tests__/categorias-validacao.test.ts`:
```ts
import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  prisma: {
    evento: { findUnique: vi.fn() },
    categoria: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  },
  invalidarCacheEvento: vi.fn(),
}));

vi.mock('../../../config/database.js', () => ({ prisma: mocks.prisma }));
vi.mock('../../../middlewares/auth.middleware.js', () => ({ adminMiddleware: async () => {} }));
vi.mock('../../eventos/eventos-cache.js', () => ({ invalidarCacheEvento: mocks.invalidarCacheEvento }));

async function buildApp() {
  const { categoriasRoutes } = await import('../categorias.routes.js');
  const app = Fastify();
  await app.register(categoriasRoutes, { prefix: '/api' });
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('categorias: validação', () => {
  it('POST inválido devolve details como array com a mensagem do schema', async () => {
    const app = await buildApp();
    const resposta = await app.inject({
      method: 'POST',
      url: '/api/eventos/ev1/categorias',
      payload: { nome: '', distancia: '' },
    });
    expect(resposta.statusCode).toBe(400);
    const corpo = resposta.json();
    expect(Array.isArray(corpo.details)).toBe(true);
    expect(corpo.details[0].message).toBe('Nome é obrigatório');
    expect(corpo.details[0].path).toEqual(['nome']);
    expect(typeof corpo.details[0].code).toBe('string');
    expect(corpo.details[1].message).toBe('Distância é obrigatória');
    expect(mocks.prisma.categoria.create).not.toHaveBeenCalled();
    await app.close();
  });

  it('PUT parcial não aplica defaults de tipo e genero', async () => {
    mocks.prisma.categoria.findUnique.mockResolvedValue({ id: 'c1', eventoId: 'ev1', tipo: 'PCD', genero: 'FEMININO' });
    mocks.prisma.categoria.update.mockResolvedValue({ id: 'c1', nome: '5K Noturna' });
    const app = await buildApp();
    const resposta = await app.inject({
      method: 'PUT',
      url: '/api/categorias/c1',
      payload: { nome: '5K Noturna' },
    });
    expect(resposta.statusCode).toBe(200);
    const data = mocks.prisma.categoria.update.mock.calls[0][0].data;
    expect(data).toEqual({ nome: '5K Noturna' });
    expect('tipo' in data).toBe(false);
    expect('genero' in data).toBe(false);
    await app.close();
  });

  it('POST válido aplica os defaults de tipo e genero', async () => {
    mocks.prisma.evento.findUnique.mockResolvedValue({ id: 'ev1', slug: 'corrida' });
    mocks.prisma.categoria.findFirst.mockResolvedValue(null);
    mocks.prisma.categoria.create.mockResolvedValue({ id: 'c2' });
    const app = await buildApp();
    const resposta = await app.inject({
      method: 'POST',
      url: '/api/eventos/ev1/categorias',
      payload: { nome: '5K', distancia: '5km' },
    });
    expect(resposta.statusCode).toBe(201);
    const data = mocks.prisma.categoria.create.mock.calls[0][0].data;
    expect(data.tipo).toBe('UNISSEX');
    expect(data.genero).toBe('MISTO');
    await app.close();
  });
});
```

- [ ] **Step 4: Rodar na v3**

Run (em `BackEnd/`): `npx vitest run src/config/__tests__/env-zod-defaults.test.ts src/utils/__tests__/zod-formatos.test.ts src/modules/categorias/__tests__/categorias-validacao.test.ts`
Expected: tudo PASS, **exceto** um teste. No primeiro teste das categorias, `typeof corpo.details[0].code` e o `path` passam, mas o objeto da v3 tem campos extras; isso é aceito, porque o teste só checa os três campos.

Se algum caso de e-mail ou uuid falhar na v3, a expectativa está errada: ajuste a lista para o comportamento real da v3, registre e rode de novo. Todos os testes destes três arquivos precisam passar na v3 antes de seguir.

### Task 19: Helper único de `details` (R1.6)

**Files:**
- Create: `BackEnd/src/utils/validation-details.ts`
- Create: `BackEnd/src/utils/__tests__/validation-details.test.ts`

- [ ] **Step 1: Escrever o teste**

```ts
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { detalhesValidacao } from '../validation-details.js';

const schema = z.object({
  email: z.string().email('Email inválido'),
  senha: z.string().min(1, 'Senha é obrigatória'),
  itens: z.array(z.object({ qtd: z.number().int().min(1, 'Quantidade mínima é 1') })),
});

function erroDe(valor: unknown) {
  const resultado = schema.safeParse(valor);
  if (resultado.success) throw new Error('era para falhar');
  return resultado.error;
}

describe('detalhesValidacao', () => {
  it('devolve só { message, path, code } por issue, na ordem', () => {
    const detalhes = detalhesValidacao(erroDe({ email: 'x', senha: '', itens: [] }));
    expect(detalhes).toEqual([
      { message: 'Email inválido', path: ['email'], code: expect.any(String) },
      { message: 'Senha é obrigatória', path: ['senha'], code: expect.any(String) },
    ]);
    for (const item of detalhes) expect(Object.keys(item).sort()).toEqual(['code', 'message', 'path']);
  });

  it('preserva índices numéricos no path', () => {
    const detalhes = detalhesValidacao(erroDe({ email: 'a@b.com', senha: 'x', itens: [{ qtd: 0 }] }));
    expect(detalhes).toEqual([{ message: 'Quantidade mínima é 1', path: ['itens', 0, 'qtd'], code: expect.any(String) }]);
  });

  it('é serializável em JSON sem perda', () => {
    const detalhes = detalhesValidacao(erroDe({ email: 'x', senha: '', itens: [] }));
    expect(JSON.parse(JSON.stringify(detalhes))).toEqual(detalhes);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/utils/__tests__/validation-details.test.ts`
Expected: FAIL com `Failed to resolve import "../validation-details.js"`.

- [ ] **Step 3: Implementar**

`BackEnd/src/utils/validation-details.ts`:
```ts
import type { ZodError } from 'zod';

export interface DetalheValidacao {
  message: string;
  path: (string | number)[];
  code: string;
}

/**
 * Contrato estável do campo `details` nas respostas 400 de validação (Spec R1.6).
 * O frontend lê `details[0].message`; manter só message, path e code isola o contrato
 * das diferenças internas entre versões do Zod.
 */
export function detalhesValidacao(error: ZodError): DetalheValidacao[] {
  return error.issues.map((issue) => ({
    message: issue.message,
    path: issue.path.filter((parte): parte is string | number => typeof parte !== 'symbol'),
    code: String(issue.code),
  }));
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/utils/__tests__/validation-details.test.ts`
Expected: PASS (3 testes).

### Task 20: Usar o helper em todas as respostas de validação e no handler global

**Files:**
- Modify: `BackEnd/src/app.ts:402-449`
- Modify: as respostas com `details` de validação Zod:
  - `modules/admin/meta-integrations.routes.ts:35`
  - `modules/auth/auth.routes.ts:277,551`
  - `modules/auth/magic-link-pedido.legacy.routes.ts:49`
  - `modules/auth/magic-link.routes.ts:40`
  - `modules/bug-reports/bug-reports.routes.ts:130`
  - `modules/categorias/categorias.routes.ts:78,218`
  - `modules/colaboradores-pdv/colaboradores-pdv.routes.ts:378,425`
  - `modules/cupons/cupons.routes.ts:424,569,839,873,955`
  - `modules/eventos/eventos.routes.ts:328,458`
  - `modules/eventos/prestacao-de-contas.routes.ts:446`
  - `modules/inscricoes/cortesia.routes.ts:825`
  - `modules/inscricoes/inscricoes.routes.ts:1405,2193,2472,2540,3074`
  - `modules/inscricoes/trocas-kit.routes.ts:16`
  - `modules/itens-evento/itens-evento.routes.ts:269,308,383` (conferir se enviam `details`)
  - `modules/kits/kits.routes.ts:112,972,1292`
  - `modules/pagamentos/pagamentos.routes.ts:450,865,1788,2048`
  - `modules/suporte/suporte.routes.ts:71`

  As linhas são da base e359269; confirmar com a busca do Step 1.
- **Não alterar** `details` que não vêm do Zod: `inscricoes.routes.ts:2005`, `kits.routes.ts:121` (`KitLoteError`), `inscricoes.routes.ts:2479,3081` (erros de domínio).

- [ ] **Step 1: Listar todas as ocorrências**

Run (em `BackEnd/src`): `grep -rnE "details: *[a-zA-Z.]*(error|err|e)\b[a-zA-Z.()]*" --include=*.ts . | grep -v __tests__`
Expected: a lista acima. Para cada linha, confirmar que o objeto é um `ZodError` (bloco `instanceof z.ZodError` ou `safeParse(...).error`).

- [ ] **Step 2: Substituir cada ocorrência**

Antes:
```ts
return reply.status(400).send({ error: 'Dados inválidos', details: error.errors, statusCode: 400 });
```
Depois:
```ts
return reply.status(400).send({ error: 'Dados inválidos', details: detalhesValidacao(error), statusCode: 400 });
```
Com o import no topo do arquivo (caminho relativo conforme a pasta, por exemplo, a partir de `src/modules/<modulo>/`):
```ts
import { detalhesValidacao } from '../../utils/validation-details.js';
```
Nos três casos com `.flatten()` (`bug-reports.routes.ts:130`, `suporte.routes.ts:71`, `meta-integrations.routes.ts:35`), trocar `parsed.error.flatten()` ou `.flatten().fieldErrors` por `detalhesValidacao(parsed.error)`. Nenhuma tela do frontend lê esses `details` (verificado em 12/12), e o contrato passa a ser único (R1.6).

- [ ] **Step 3: Handler global**

Em `BackEnd/src/app.ts`, adicionar os imports:
```ts
import { ZodError } from 'zod';
import { detalhesValidacao } from './utils/validation-details.js';
```
Trocar a linha 407:
```ts
const isExpectedValidation = error instanceof ZodError || error.name === 'PrismaClientKnownRequestError';
```
Trocar o bloco das linhas 442-449:
```ts
  // Erros de validacao Zod
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: 'Dados invalidos',
      statusCode: 400,
      details: detalhesValidacao(error),
    });
  }
```

- [ ] **Step 4: Rodar**

Run: `npx tsc --noEmit -p tsconfig.json && npm test`
Expected: tsc exit 0; todos os testes passando, inclusive os três arquivos da Task 18 e o da Task 19.

### Task 21: Trocar `ZodError.errors` por `.issues` (compatível com a v3)

**Files:**
- Modify (apenas usos sobre `ZodError`):
  - `modules/auth/auth.routes.ts`, `modules/auth/identity.routes.ts`
  - `modules/auth/magic-link-pedido.legacy.routes.ts`, `modules/auth/magic-link.routes.ts`
  - `modules/categorias/categorias.routes.ts`, `modules/colaboradores-pdv/colaboradores-pdv.routes.ts`
  - `modules/cupons/cupons.routes.ts`, `modules/eventos/eventos.routes.ts`
  - `modules/eventos/prestacao-de-contas.routes.ts`, `modules/inscricoes/cortesia.routes.ts`
  - `modules/inscricoes/inscricoes.routes.ts`, `modules/inscricoes/trocas-kit.routes.ts`
  - `modules/itens-evento/itens-evento.routes.ts`, `modules/kits/kits.routes.ts`
  - `modules/pagamentos/pagamentos.routes.ts`, `modules/usuarios/usuarios.routes.ts`
- **Não alterar** os `.errors` que não são do Zod: `services/gateway/asaas.gateway.ts:53-54`, `services/instance.service.ts`, `services/metrics.service.ts`, `services/mercadopago-orders-error.service.ts:15`, `services/mercadopago-orders.service.ts:265-274` e `services/cortesias-legado-*.runner.ts`.

- [ ] **Step 1: Listar**

Run (em `BackEnd/src`): `grep -rnE "\.errors\b" --include=*.ts modules | grep -v __tests__`
Expected: só ocorrências sobre `ZodError` (por exemplo, `error.errors[0].message`, `parsed.error.errors`).

- [ ] **Step 2: Substituir**

Antes: `error.errors[0].message` · Depois: `error.issues[0].message`
Antes: `result.error.errors.map(...)` · Depois: `result.error.issues.map(...)`
(`.issues` existe na v3; a mudança não altera comportamento.)

- [ ] **Step 3: Conferir**

Run: `grep -rnE "\.errors\b" --include=*.ts modules | grep -v __tests__; npx tsc --noEmit -p tsconfig.json && npm test`
Expected: grep vazio; tsc exit 0; todos os testes passando.

### Task 22: Ajustes que funcionam nas duas versões

**Files:**
- Modify: `BackEnd/src/config/env.ts:46`
- Modify: `BackEnd/src/modules/categorias/categorias.routes.ts:7-20`
- Modify: `BackEnd/src/modules/whatsapp/whatsapp.routes.ts:141`

- [ ] **Step 1: `COOKIE_SECURE` com default antes do transform**

Antes:
```ts
  COOKIE_SECURE: z.string().transform(v => v === 'true').default('false'),
```
Depois:
```ts
  // O default fica antes do transform: no Zod 4, um .default() depois do transform devolveria a string crua.
  COOKIE_SECURE: z.string().default('false').transform(v => v === 'true'),
```

- [ ] **Step 2: Schema de categoria sem defaults no PUT**

Substituir as linhas 7-20 de `categorias.routes.ts` por:
```ts
// Campos de categoria sem defaults: base do PUT parcial. No Zod 4, defaults dentro de campos
// opcionais (o que .partial() produz) seriam aplicados e sobrescreveriam tipo e genero.
const categoriaCamposSchema = z.object({
  nome:        z.string().min(1, 'Nome é obrigatório'),
  descricao:   z.string().optional(),
  distancia:   z.string().min(1, 'Distância é obrigatória'),
  tipo:        z.enum(['UNISSEX', 'SENIOR', 'PCD']),
  genero:      z.enum(['MASCULINO', 'FEMININO', 'MISTO']).optional(),
  idadeMinima: z.number().int().min(0).optional(),
  idadeMaxima: z.number().int().positive().optional(),
  ordem:       z.number().int().optional(),
  ativo:       z.boolean().optional(),
});

// Schema de validação para criar categoria (com defaults)
const categoriaSchema = categoriaCamposSchema.extend({
  tipo:   z.enum(['UNISSEX', 'SENIOR', 'PCD']).default('UNISSEX'),
  genero: z.enum(['MASCULINO', 'FEMININO', 'MISTO']).optional().default('MISTO'),
});

const atualizarCategoriaSchema = categoriaCamposSchema.partial();
```

- [ ] **Step 3: `z.record` com dois argumentos**

Em `whatsapp.routes.ts:141`:
Antes: `evidence: z.record(z.unknown()).nullish(),`
Depois: `evidence: z.record(z.string(), z.unknown()).nullish(),`

- [ ] **Step 4: Revisar `.default()` depois de transform, pipe ou preprocess, e default dentro de opcional, em várias linhas**

Usar a ferramenta Grep (ripgrep) com `multiline: true` em `BackEnd/src`, tipo `ts`, com cada padrão:
- `\.(transform|pipe|refine|superRefine)\([\s\S]{0,400}?\)\s*\.default\(`
- `\.default\([^)]*\)\s*\.(optional|nullish)\(\)`
- `\.partial\(|deepPartial\(`

Expected:
- 1º padrão: só `env.ts:46`, já corrigido.
- 2º padrão: vazio.
- 3º padrão: `categorias.routes.ts` (corrigido), `eventos.routes.ts:105` (sem `.default` no schema, conferido), `admin/fornecedores.routes.ts:80` e `presskit/presskit.common.ts:63` (sem `.default`, conferir).

Qualquer ocorrência nova recebe o mesmo tratamento (default antes do transform, ou schema base sem defaults) e um caso de teste.

- [ ] **Step 5: Revisar os `z.preprocess`**

Arquivos: `config/env.ts`, `modules/bug-reports/bug-reports.routes.ts`, `modules/inscricoes/inscricoes.routes.ts`, `modules/pagamentos/pagamentos.routes.ts`, `utils/endereco.ts` (13 usos). Para cada um, confirmar que não há `.default()` encadeado no preprocess (na v4 o default não passaria pela função). Registrar a conclusão por arquivo no relatório.

- [ ] **Step 6: Rodar**

Run: `npx tsc --noEmit -p tsconfig.json && npm test`
Expected: tsc exit 0; todos os testes passando (ainda na v3).

### Task 22b: Guarda do handler global para ZodError (ainda na v3)

Acrescentada em 14/12/2026 (achado Menor de Planejamento do Revisor na revisão da 4a; decisão do Arquiteto, opção c).

Rotas cujo `.parse` não tem catch local, como `modules/tipos-inscricao/selecao.routes.ts:79` (conferir-selecao) e `:97` (vincular), dependem do handler global de `app.ts`. Se a v4 quebrasse esse caminho, a resposta viraria 500 com ErrorLog em vez de 400, e nenhum teste avisaria. A tradução ZodError → 400 passa a ter um lugar só (`utils/validation-details.ts`, R1.6), e o handler global usa esse resultado também para não gravar ErrorLog.

Por que não injetar no app real: nenhum teste unitário importa `app.ts` (só os de integração), e importá-lo abre Redis na hora (`lazyConnect: false`), registra todas as rotas e inicia o sync de métricas. Por que não extrair o handler inteiro: ele depende de funções de observabilidade usadas também por `onSend` e `onResponse`. Limite conhecido: a ligação em `app.ts` (duas linhas) fica coberta pelo typecheck e pelo grep do Step 5, não por teste.

**Files:**
- Modify: `BackEnd/src/utils/validation-details.ts`
- Modify: `BackEnd/src/app.ts:78-79` (imports) e o handler global (`:415` e `:451-457`)
- Create: `BackEnd/src/utils/__tests__/resposta-validacao.test.ts`

- [ ] **Step 1: Escrever o teste**

`BackEnd/src/utils/__tests__/resposta-validacao.test.ts`:
```ts
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { conferirSelecaoSchema } from '../../modules/tipos-inscricao/selecao.schemas.js';
import { respostaDeErroDeValidacao } from '../validation-details.js';

// Mesma ligação do handler global de app.ts. Importar app.ts aqui abriria Redis e registraria todas as rotas.
async function appComHandlerGlobal() {
  const app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    const resposta = respostaDeErroDeValidacao(error);
    if (resposta) return reply.status(resposta.statusCode).send(resposta.body);
    return reply.status(500).send({ error: 'Erro interno do servidor', statusCode: 500 });
  });
  // Mesmo padrão de selecao.routes.ts:79: .parse sem catch local, o erro sobe ao handler global.
  app.post('/conferir-selecao', async (request) => conferirSelecaoSchema.parse(request.body));
  await app.ready();
  return app;
}

describe('respostaDeErroDeValidacao (handler global, Spec R1.6)', () => {
  it('ZodError lançado por .parse sem catch vira 400 com details no contrato', async () => {
    const app = await appComHandlerGlobal();
    const resposta = await app.inject({
      method: 'POST',
      url: '/conferir-selecao',
      payload: { eventoId: 'e1', kitId: 'k1', tipo: 'NAO_EXISTE', categoriaId: 'c1', precoEsperado: 100 },
    });
    await app.close();

    expect(resposta.statusCode).toBe(400);
    const corpo = resposta.json();
    expect(corpo.error).toBe('Dados invalidos');
    expect(corpo.statusCode).toBe(400);
    expect(Array.isArray(corpo.details)).toBe(true);
    expect(corpo.details).toHaveLength(1);
    expect(Object.keys(corpo.details[0]).sort()).toEqual(['code', 'message', 'path']);
    expect(corpo.details[0].path).toEqual(['tipo']);
    expect(typeof corpo.details[0].message).toBe('string');
    expect(typeof corpo.details[0].code).toBe('string');
  });

  it('erro que não é do Zod não é validação (segue para ErrorLog e status próprio)', () => {
    expect(respostaDeErroDeValidacao(new Error('falha'))).toBeNull();
    expect(respostaDeErroDeValidacao(Object.assign(new Error('x'), { name: 'ZodError', issues: [] }))).toBeNull();
    expect(respostaDeErroDeValidacao(undefined)).toBeNull();
  });
});
```
O teste não confere o valor de `code` nem o texto de `message`, porque os dois mudam da v3 para a v4 (Tasks 24 e 25). Só confere o formato. Suposições a conferir: `'NAO_EXISTE'` não pertence a `TIPOS_INSCRICAO` (`modules/tipos-inscricao/tipo-inscricao.ts`; se pertencer, usar outro valor fora da lista) e os demais campos do payload são válidos no `selecaoBaseSchema`.

- [ ] **Step 2: Rodar e ver falhar**

Run (em `BackEnd/`): `npx vitest run src/utils/__tests__/resposta-validacao.test.ts`
Expected: FAIL, porque `respostaDeErroDeValidacao` não é exportado.

- [ ] **Step 3: Implementar**

Em `BackEnd/src/utils/validation-details.ts`:
- trocar `import type { ZodError } from 'zod';` por `import { ZodError } from 'zod';`;
- acrescentar no fim:
```ts
export interface RespostaDeValidacao {
  statusCode: 400;
  body: { error: 'Dados invalidos'; statusCode: 400; details: DetalheValidacao[] };
}

/**
 * Única tradução de um ZodError não tratado em resposta HTTP (handler global de app.ts).
 * `null` significa que o erro não é de validação; o handler segue para ErrorLog e status próprio.
 */
export function respostaDeErroDeValidacao(error: unknown): RespostaDeValidacao | null {
  if (!(error instanceof ZodError)) return null;
  return { statusCode: 400, body: { error: 'Dados invalidos', statusCode: 400, details: detalhesValidacao(error) } };
}
```

Em `BackEnd/src/app.ts`:
- remover `import { ZodError } from 'zod';` (`:78`; não há outro uso no arquivo);
- trocar `import { detalhesValidacao } from './utils/validation-details.js';` (`:79`) por `import { respostaDeErroDeValidacao } from './utils/validation-details.js';`;
- no handler global, substituir a linha do `isExpectedValidation` (`:415`) por:
```ts
  const respostaValidacao = respostaDeErroDeValidacao(error);
  const isExpectedValidation = respostaValidacao !== null || error.name === 'PrismaClientKnownRequestError';
```
- substituir o bloco "Erros de validacao Zod" (`:450-457`) por:
```ts
  // Erros de validacao Zod (contrato de details em utils/validation-details.ts, R1.6)
  if (respostaValidacao) {
    return reply.status(respostaValidacao.statusCode).send(respostaValidacao.body);
  }
```
O corpo da resposta continua idêntico (`error`, `statusCode`, `details`). Não mexer no resto do handler.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/utils/__tests__/resposta-validacao.test.ts && npx tsc --noEmit -p tsconfig.json && npm test`
Expected: os 2 testes novos passando; tsc com exit 0; todos os testes passando (ainda na v3).

- [ ] **Step 5: Conferir a ligação**

Run: `grep -n "ZodError\|respostaDeErroDeValidacao\|respostaValidacao\|detalhesValidacao" src/app.ts`
Expected: só o import de `respostaDeErroDeValidacao`, a chamada que define `respostaValidacao` e os dois usos (`isExpectedValidation` e o `if` da resposta). Nenhum `ZodError` nem `detalhesValidacao` em `app.ts`.

### Task 23: Trocar para Zod 4

**Files:**
- Modify: `BackEnd/package.json`, `BackEnd/package-lock.json`
- Modify: arquivos apontados pelo tsc (lista no relatório)

- [ ] **Step 1: Instalar**

Run (em `BackEnd/`): `npm install zod@^4.6.7 && npm ls zod`
Expected: `zod@4.6.7` sem duplicata da v3.

- [ ] **Step 2: Typecheck e classificação dos erros**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | tee "$TEMP/tsc-zod4.txt" | tail -60`

Corrigir por categoria, sempre com a menor mudança que preserve o comportamento:

| Erro | Correção |
|---|---|
| `.default(x)` com `x` do tipo de entrada, e não de saída | mover o `.default` para antes do `transform` ou do `pipe` (como na Task 22) |
| tipos de `ctx.addIssue` em `superRefine` | manter `code: 'custom'` (ou `z.ZodIssueCode.custom`, que ainda existe) e `message`; sem `fatal` |
| `z.record` com um argumento | dois argumentos, `z.string()` como chave |
| inferência de chave opcional em objeto com `z.preprocess(..., X.optional())` | tipar o resultado onde for consumido, sem `any` e sem `as` sem validação |
| outro erro | registrar o texto e a correção no relatório |

APIs marcadas como deprecated que continuam funcionando na v4 (`z.string().email()`, `.uuid()`, `.datetime()`, `.strict()`, `.passthrough()`, `message:`, `z.ZodIssueCode`, `error.format()`) **ficam como estão**. A modernização fica para outra oportunidade.

Expected: depois das correções, tsc exit 0.

- [ ] **Step 3: Testes**

Run: `npm test`
Expected: todos passando, inclusive os quatro arquivos das Tasks 18 e 19 e o `resposta-validacao` da Task 22b. Em especial:
- `env-zod-defaults`: COOKIE_SECURE booleano;
- `categorias-validacao`: PUT sem `tipo`/`genero`; `details[0].message`;
- `resposta-validacao`: ZodError da v4 lançado sem catch chega ao handler e vira 400; `details` é array com só `message`, `path` e `code`; erro que não é do Zod devolve `null`.

Se o `resposta-validacao` falhar com 500, o `instanceof ZodError` não reconheceu o erro. Conferir `npm ls zod` (duplicata da v3) antes de mexer no código. Não trocar por `error.name === 'ZodError'`.

### Task 24: Divergências de formato depois da troca

**Files:**
- Create (somente se necessário): `BackEnd/src/utils/email-schema.ts`

- [ ] **Step 1: Rodar a caracterização de formatos**

Run: `npx vitest run src/utils/__tests__/zod-formatos.test.ts`
Expected: PASS. Se algum e-mail mudar de resultado, seguir o Step 2. Se algum uuid mudar, registrar e avaliar com o coordenador: `idempotencyKey` e `cadastroRequestId` vêm de `crypto.randomUUID()` no frontend.

- [ ] **Step 2 (somente se o Step 1 falhar em e-mail): fixar o padrão da v3**

Criar `BackEnd/src/utils/email-schema.ts`:
```ts
import { z } from 'zod';

// Padrão de e-mail aceito pelo Zod 3, mantido para não recusar e-mails de contas existentes.
export const PADRAO_EMAIL_V3 = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i;

export function emailSchema(mensagem?: string) {
  return z.string().regex(PADRAO_EMAIL_V3, mensagem ?? 'Email inválido');
}
```
Trocar cada `z.string().email(...)` dos 18 usos (`grep -rn "\.email(" src --include=*.ts`) por `emailSchema(...)`, preservando a mensagem e os `.transform` encadeados. Trocar também `const email = z.string().email();` no teste por `emailSchema()` e rodar de novo até passar.

### Task 25: Mensagens default que mudaram

**Files:**
- Modify (somente se necessário): testes que comparam mensagens default do Zod

- [ ] **Step 1: Procurar dependências de mensagens default**

Run (em `BackEnd/src`): `grep -rnE "'Required'|\"Required\"|Invalid email|Expected (string|number)|invalid_type|invalid_string" --include=*.ts .`
Expected: nenhuma ocorrência fora de comentários (verificado em 12/12). Se aparecer alguma em teste, atualizar a expectativa só para mensagem default (sem mensagem própria no schema) e registrar.

- [ ] **Step 2: Registrar o impacto visível**

No relatório, listar que campos sem mensagem própria passam a responder a mensagem default da v4 (por exemplo, campo obrigatório ausente: de "Required" para "Invalid input: expected string, received undefined"). É apenas texto. As telas principais (cadastro, login, perfil) usam mensagens próprias ou mensagens do frontend.

### Task 26: Verificação da Etapa 4 e checklist de publicação

**Files:**
- Nenhuma alteração.

- [ ] **Step 1: Typecheck, testes e build**

Run (em `BackEnd/`): `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`
Expected: tudo verde.

- [ ] **Step 2: Integração em Linux**

Run: se a migration de contração ainda estiver pendente, o procedimento da seção "Baseline da integração em Docker". Se já estiver resolvida, `npm run test:docker:up`, `test:docker:migrate`, `test:docker:integration`, `test:docker:down`.
Expected:
- com a contração pendente: `comm -13` vazio contra `BackEnd/logs/integracao/baseline-fails.txt`, e o mesmo total de testes mais os de integração acrescentados na Etapa 4;
- com a contração resolvida: suíte sem falha.

Atenção na Etapa 4: o Zod 4 muda mensagens e formato de `details`. Um FAIL novo cuja asserção compara mensagem ou `details` é da etapa, não da baseline (ver Tasks 24 e 25).

- [ ] **Step 3: Auditoria final do backend**

Run: `npm audit --omit=dev`
Expected: nenhuma alta nem crítica (Aceite F1 a).

- [ ] **Step 4: Relatório**

Registrar:
- versões;
- a lista de arquivos alterados por task;
- as conclusões das revisões de `z.preprocess` e `.default`;
- os erros de compilação encontrados na troca e as correções;
- a contagem do vitest de integração e as saídas de `comm -13` e `comm -23`, ou "suíte verde" se a contração já estiver resolvida;
- divergências de formato (se houver);
- resultado do `resposta-validacao` na v4 (Task 22b);
- números de testes;
- a saída da auditoria.

**Checklist do Pedro para publicar a Etapa 4 (Aceite F1 d e e):**
1. Commit da etapa. Se possível, publicar primeiro na homologação.
2. Publicar o Backend e os Workers no Railway.
3. Smoke em produção:
   - cadastro com um campo inválido (a mensagem de erro aparece abaixo do formulário);
   - login;
   - edição de perfil com dado inválido (aparece a mensagem);
   - admin: criar e editar uma categoria (editar só o nome não muda tipo nem gênero);
   - salvar um evento no editor;
   - validar um cupom;
   - checkout Pix de teste até a geração do QR;
   - upload de imagem e PDF financeiro, para repetir o aceite F1 (d).

**O que observar em produção (primeiras 24 h):**
- Nos logs de subida, nenhum erro de `Variaveis de ambiente invalidas`.
- Cookies de sessão com o atributo `Secure` no navegador, como antes (confirma o `COOKIE_SECURE` booleano).
- No `/dev`, sem aumento de respostas 400 em rotas de inscrição, pagamento, cupom e cadastro.
- No `ErrorLog`, nenhum `ZodError` não tratado (500) novo.

**Rollback:** redeploy do deployment anterior no Railway e revert do commit da etapa.

**Publicado em 14/12/2026:** commits `ec5dbd9` (preparação, compatível com a v3) e `6d975e0` (troca para o Zod 4.6.7), push às 12:16 (-03). Conferido logo depois do deploy:
- Backend (2 réplicas), Workers e WhatsApp Worker em SUCCESS, todos com "Variáveis de ambiente validadas".
- Cookies com `Secure`, `HttpOnly` e `SameSite=Lax`.
- 400 de validação no formato `{ message, path, code }`, com mensagem da v4.
- Nenhum 5xx novo no `ErrorLog`.
- Fica para observar nas 24 h seguintes: 400 em inscrição, pagamento, cupom e cadastro, e ZodError como 500.

---

## Self-review (cobertura da Spec)

| Requisito | Tasks |
|---|---|
| R1.1 Frontend (Next 16.5.x, jsPDF, transitivas, Zod front) | 2, 3, 4, 6 |
| R1.2 Backend (fastify, busboy, sharp, bull-board, transitivas e overrides com justificativa) | 9, 10, 11, 12, 13 |
| R1.3 Worker Python (removido) | 15, 16 |
| R1.4 Pontos de uso | 2.4, 3.3, 10.3, 11, 12, 13.3 |
| R1.5 Zod 4 no backend | 18 a 25 |
| R1.6 Contrato `details` | 18.3, 19, 20 |
| Aceite F1 a (audit) | 4.2, 13.2, 26.3 |
| Aceite F1 b (worker removido) | 15, 16 |
| Aceite F1 c (build, typecheck, testes) | 5, 14, 17, 26 |
| Aceite F1 d (smoke) | checklists das Tasks 5, 14 e 26 |
| Aceite F1 e (details[0].message) | 18.3, 23.3 |
| D2 (Zod sem atrasar as urgentes) | Etapa 4 só depois da Etapa 2 publicada |

