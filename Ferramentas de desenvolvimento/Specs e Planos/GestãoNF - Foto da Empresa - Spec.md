# GestãoNF - Foto da Empresa - Spec

**Status:** aguardando aprovação · **Data:** 14/11/2026 · **Projeto:** [[GestãoNF]] (`C:\Users\pedro\Documents\GitHub\GestaoNF`)
**Spec dependente:** *GestãoNF - Visão Consolidada Multiempresa* (Spec 2, posterior). Ela reutiliza o `CompanyLogo` e o endpoint `GET /companies/logos/access` desta Spec para identificar a empresa de cada linha consolidada.

## 1. Objetivo e escopo

Permitir que proprietário ou administrador cadastre, troque ou remova a foto de perfil de uma empresa. A foto aparece no seletor de empresas do header (gatilho e lista), na lista de `/empresa` e no cabeçalho do modal "Cadastro da empresa". Sem foto, aparecem as iniciais.

**Dentro do escopo**
- Envio no cadastro (logo após criar a empresa) e na edição; troca e remoção.
- Entrada em JPEG, PNG ou WebP de até 5 MiB, estática, com no mínimo 128 px no lado menor.
- Duas variantes WebP geradas no servidor:
  - **principal**, de até 1080 x 1080, guardada para usos futuros;
  - **miniatura**, de 128 x 128, usada em todas as telas desta entrega.
- Leitura privada por links assinados, buscados em lote para todas as empresas do usuário.
- Limpeza durável dos arquivos temporários, substituídos e abandonados.
- Normalização de imagem compartilhada com o avatar de usuário, sem mudar o comportamento do avatar.

**Fora do escopo**
- Endpoint de leitura da imagem de 1080 (ver D07).
- Editor de recorte; GIF, SVG, HEIC, AVIF e imagens animadas.
- Foto em DANFSe, PDF, propostas ou e-mails.
- Visão consolidada multiempresa (Spec 2).
- Tabela genérica de imagens: só quando surgir o 3º tipo de imagem.
- Contar a foto na quota de armazenamento da empresa.

## 2. Contexto existente reutilizado

| Código | Uso |
|---|---|
| `backend/src/profile/profile.service.ts`, `avatar-content.ts`, `user_avatar_files` (`schema.ts:306`, migration `0030`), `docs/architecture/meu-perfil.md` | Padrão validado com o R2 real: reserva idempotente, envio direto ao R2, finalização com conferência, associação transacional, limpeza durável |
| `backend/src/files/r2-storage.service.ts` (exportado pelo `FilesModule`) | `signUpload`, `head`, `read` (com `IfMatch`), `put`, `signDownload`, `remove` |
| `backend/src/auth/access.guard.ts` (`AccessGuard`, `CompanyGuard`) | Sessão e pertencimento à empresa por `X-Company-Id` |
| `backend/src/companies/companies.service.ts` | Regra OWNER/ADMIN (linhas 45 e 54) e trava `FOR UPDATE` da empresa |
| `backend/src/jobs/profile-avatar-cleanup-worker.service.ts` | Molde do worker de limpeza |
| `frontend/src/components/UserAvatar.tsx`, `features/profile/upload-avatar.ts` | Política de renovação e fallback; envio por XHR com progresso e cancelamento |
| `frontend/src/components/CompanyPicker.tsx` e `workspace-header.css` (**alterações não commitadas**) | Badge `.header-company__badge` (32 px) no gatilho e `.header-company__initials` (34 px) na lista. A implementação parte desse estado, sem sobrescrevê-lo |
| `frontend/src/features/companies/CompanyPage.tsx` | Modal de cadastro; `save` (linhas 91-106); certificado como ação imediata no mesmo modal |

## 3. Decisões

| ID | Decisão | Alternativa descartada |
|---|---|---|
| D01 | Tabela própria `company_logo_files` e coluna `companies.logo_id`, com chave estrangeira (FK) composta | Generalizar `user_avatar_files` (dono polimórfico enfraquece a FK e mexe numa funcionalidade validada); `stored_files` (semântica de anexo de venda) |
| D02 | O ciclo de vida (SQL e estados) é duplicado conscientemente em `CompanyLogoService`. Só a normalização de imagem e o envio no frontend são compartilhados | Serviço genérico de ciclo de vida: prematuro na 2ª ocorrência |
| D03 | Duas variantes num único registro: principal `fit: inside` até 1080, sem ampliar; miniatura 128 x 128 `fit: cover`, recorte central | Variantes em registros separados (dobra estados e FKs); só a principal (download de 1080 a cada renovação do link, multiplicado pelo número de empresas) |
| D04 | Entrada mínima de 128 px no lado menor | Aceitar qualquer tamanho e ampliar (miniatura borrada) |
| D05 | Aplicação imediata por `PUT /companies/current/logo`, separada do "Salvar" do formulário | Incluir `logoId` no `PATCH /companies/current` (mistura transições de arquivo com regras fiscais e não resolve a criação) |
| D06 | Links de leitura em lote, só da miniatura, válidos por 120 s, fora de `GET /companies` | Link por empresa (N requisições); link dentro de `GET /companies` (acopla a listagem ao R2, contra a mesma decisão tomada para `/auth/me`) |
| D07 | **A imagem de 1080 não tem endpoint de leitura nesta entrega.** Nenhuma tela a consome; um endpoint agora seria contrato, testes e superfície de ataque sem uso. A chave fica registrada, então expor depois é aditivo e sem migração | Expor já com `?variant=` |
| D08 | Na criação, o envio acontece depois do `POST /companies`. Se falhar, a empresa continua criada e o modal passa para edição com opção de tentar de novo | Transação única entre criação e foto (impossível entre PostgreSQL e R2) |
| D09 | Permissão: OWNER/ADMIN reservam, finalizam, associam e removem. Todo membro ativo vê. A regra de "quem gerencia a empresa" fica num único ponto em `companies.service.ts` | Repetir a lista de papéis em cada método |
| D10 | Reserva, finalização e associação ficam restritas a quem criou a reserva, além do papel | Qualquer administrador concluir a reserva de outro: sem caso de uso e com mais estados possíveis |
| D11 | A foto não conta na quota da empresa. O uso fica limitado por limites de pendência e frequência | Contar na quota: acopla ao domínio de anexos |
| D12 | O 412 do R2 no GET com `IfMatch` (temporário regravado entre o HEAD e a leitura) é traduzido em `R2StorageService.read` para conteúdo inválido: 400 e status REJECTED. A regra vale para foto, avatar e anexos | Tratar só no serviço da foto (duplica o conhecimento sobre o R2); responder 503 (sugere tentar de novo um conteúdo que já não é o verificado) |
| D13 | A renovação dos links de miniatura é agendada pela duração (`expiresInSeconds`), medida no relógio do cliente a partir do recebimento. O `expiresAt` absoluto não é comparado com o relógio do cliente. Depois de uma falha, a próxima tentativa espera 60 s | Comparar `expiresAt` com `Date.now()` (relógio do cliente adiantado gera renovação a cada segundo); cabeçalho `Date` (não exposto por CORS); piso fixo de 60 s (só mitiga); constante 120 no cliente (duplica regra do servidor) |

## 4. Modelo de dados e migração

### 4.1 Nova tabela `company_logo_files`

| Grupo | Colunas |
|---|---|
| Identidade | `id uuid PK default gen_random_uuid()`, `company_id uuid NOT NULL FK companies(id) ON DELETE RESTRICT`, `created_by_user_id uuid NOT NULL FK users(id) ON DELETE RESTRICT`, `created_at`, `updated_at` (padrão `timestamps`) |
| Idempotência | `request_key varchar(200) NOT NULL`, `request_hash char(64) NOT NULL` |
| Entrada | `input_mime_type varchar(32) NOT NULL`, `expected_bytes integer NOT NULL` |
| Principal | `mime_type varchar(32)`, `size_bytes integer`, `width integer`, `height integer`, `sha256 char(64)` |
| Miniatura | `thumb_size_bytes integer`, `thumb_width integer`, `thumb_height integer` |
| Armazenamento | `bucket text NOT NULL`, `staging_key text NOT NULL`, `object_key text NOT NULL`, `thumb_object_key text NOT NULL` (todas geradas pelo servidor na reserva) |
| Ciclo de vida | `status varchar(16) NOT NULL default 'PENDING'`, `upload_expires_at timestamptz NOT NULL`, `unattached_expires_at timestamptz`, `ready_at`, `deleted_at`, `staging_cleaned_at`, `object_deleted_at` (vale para as duas variantes) |

**Restrições**
- `UNIQUE (company_id, id)`: alvo da FK composta.
- `UNIQUE (company_id, created_by_user_id, request_key)`.
- `UNIQUE (staging_key)`, `UNIQUE (object_key)`, `UNIQUE (thumb_object_key)`.
- Índice único parcial `(company_id) WHERE status = 'ACTIVE'`: no máximo uma foto ativa por empresa.
- CHECK de status: `status IN ('PENDING','READY','ACTIVE','REJECTED','EXPIRED','DELETING','DELETED')`.
- CHECK de entrada: `input_mime_type IN ('image/jpeg','image/png','image/webp') AND expected_bytes BETWEEN 1 AND 5242880`.
- CHECK de saída: `status NOT IN ('READY','ACTIVE') OR (...)`, exigindo todas as condições abaixo (a mesma forma de `user_avatar_files_ready_chk`):
  - `mime_type`, `size_bytes`, `width`, `height`, `thumb_size_bytes`, `thumb_width` e `thumb_height` `IS NOT NULL`, porque um CHECK que resulta em NULL é aceito pelo PostgreSQL e deixaria passar uma linha READY incompleta;
  - `mime_type = 'image/webp'`;
  - `size_bytes BETWEEN 1 AND 2097152`;
  - `width BETWEEN 1 AND 1080` e `height BETWEEN 1 AND 1080`;
  - `sha256 IS NOT NULL`;
  - `thumb_size_bytes BETWEEN 1 AND 131072`;
  - `thumb_width = 128` e `thumb_height = 128`;
  - `ready_at IS NOT NULL`;
  - `object_deleted_at IS NULL`.

**Índices:** `(company_id, status)`, `(upload_expires_at)`, `(unattached_expires_at)` e `(status, staging_cleaned_at, object_deleted_at)` para a limpeza.

**Tetos de tamanho de saída.** WebP com qualidade 80 em 1080 x 1080 deve ficar tipicamente entre 100 e 400 KB, e a miniatura em poucos KB (**estimativa, não medida**). Os tetos de 2 MiB e 128 KiB dão folga de cerca de 5x para imagens com muito ruído e barram saídas anômalas. A estratégia de testes inclui uma imagem de pior caso para confirmar.

### 4.2 Alteração em `companies`
- `logo_id uuid NULL`. `NULL` significa mostrar as iniciais.
- FK `companies_logo_owner_fk (id, logo_id) → company_logo_files (company_id, id) ON DELETE RESTRICT`. **Impede no banco que uma empresa aponte para a foto de outra.**
- `logo_id` só muda por `PUT /companies/current/logo`. Ele não entra no `updateCompanySchema`, que é estrito.

### 4.3 Migração
- Aditiva, pelo fluxo Drizzle existente:
  1. criar a tabela, as restrições e os índices;
  2. adicionar `companies.logo_id`;
  3. criar a FK composta, depois que as duas tabelas existirem.
- A referência circular é declarada com `AnyPgColumn`, como em `users.avatar_id`. Sem preenchimento de dados: todas as empresas começam sem foto.
- **Reversão:** remover a FK, a coluna e a tabela. Os objetos no R2 sob `company-logos/` ficariam órfãos e seriam removidos manualmente.
- **Ordem de publicação:** migration, depois API e worker, depois frontend. O frontend trata `logoId` ausente como `null`.

## 5. Normalização de imagem compartilhada

- `backend/src/profile/avatar-content.ts` passa a ser `backend/src/files/image-normalize.ts`, que exporta:
  - os tipos aceitos;
  - o limite de entrada de 5 MiB;
  - o schema de reserva `{mimeType, sizeBytes}`;
  - `normalizeImage(body, mime, { minSide?, variants })`, onde cada variante tem `{ size, fit: 'inside' | 'cover', quality, maxBytes }`. Todas as variantes usam `withoutEnlargement: true` (nenhuma imagem é ampliada).
- **Validação única antes das variantes:**
  - assinatura real do arquivo: JPEG `FF D8 FF`; PNG com a assinatura de 8 bytes; WebP `RIFF....WEBP`;
  - `sharp` com `limitInputPixels: 20_000_000`, `failOn: 'warning'`, `animated: false`;
  - formato e quantidade de páginas compatíveis (uma só);
  - `minSide` conferido após a correção de orientação.
- **Cada variante:** `rotate()` (orientação EXIF), `resize`, `.webp({ quality })`, `timeout 15 s`, e teto de bytes conferido. Os metadados (EXIF/GPS) saem na recodificação.
- **Avatar, com comportamento idêntico ao atual:** `variants: [{ size: 512, fit: 'inside', quality: 80, maxBytes: 1048576 }]`, sem `minSide`, com as mesmas mensagens de erro.
- **Foto da empresa:** `minSide: 128`, e duas variantes:
  - principal: `{ 1080, inside, quality: 80, maxBytes: 2097152 }`;
  - miniatura: `{ 128, cover (centro), quality: 80, maxBytes: 131072 }`. Com `minSide` 128, recorte central e sem ampliação, ela sai sempre com 128 x 128.
- **Mensagens:** "Imagem menor que 128 × 128 pixels" (específica, conferida antes do bloco que gera a mensagem genérica) e "Imagem inválida, animada ou acima dos limites".
- **Condição obrigatória:** testes de caracterização do avatar escritos **antes** da mudança, porque os testes de "Meu perfil" foram removidos (doc §16).

## 6. Armazenamento e chaves

| Objeto | Chave | Gravação |
|---|---|---|
| Temporário | `uploads/company-logos/{companyId}/{fileId}/{uuid}` | PUT assinado do navegador; `Content-Type`, `Content-Length` e `Cache-Control: private, no-store` assinados |
| Principal | `company-logos/{companyId}/{fileId}/logo.webp` | `put` do servidor, `image/webp` |
| Miniatura | `company-logos/{companyId}/{fileId}/logo-128.webp` | `put` do servidor, `image/webp` |

- Bucket privado já configurado; CORS e expiração de `uploads/` já cobrem o envio.
- **Não aplicar expiração automática a `company-logos/`.**
- Cada versão tem chaves próprias, então não há sobrescrita de objeto em uso.
- O banco guarda as chaves, nunca os bytes nem os links assinados.

## 7. Contratos de API

**Regras comuns**
- Schemas Zod estritos; query vazia obrigatória (padrão de `ProfileController`).
- `Cache-Control: private, no-store` em todas as respostas abaixo.
- Mensagens de erro em PT-BR.
- Swagger com `@ApiTags('Empresas')` e `@ApiHeader` conforme o padrão.

### 7.1 `POST /companies/current/logo/uploads`
- **Guards e cabeçalhos:** `AccessGuard`, `CompanyGuard`; `X-Company-Id`, `Idempotency-Key` (texto aparado, de 1 a 200 caracteres).
- **Corpo:** `{ "mimeType": "image/jpeg" | "image/png" | "image/webp", "sizeBytes": 1..5242880 }`.
- **201:**
  ```json
  { "file": { "id": "uuid", "status": "PENDING" },
    "upload": { "url": "...", "method": "PUT",
      "headers": { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
      "expiresAt": "ISO-8601" } }
  ```
- **200:** `{ "file": { "id", "status": "READY" | "ACTIVE" }, "upload": null }` quando a chave já levou a uma reserva concluída e não expirada.
- **Erros:**

| Código | Situação |
|---|---|
| 400 | Corpo ou chave inválidos |
| 403 | Sem vínculo (`CompanyGuard`) ou papel diferente de OWNER/ADMIN |
| 409 | Mesma chave com outro corpo |
| 410 | Reserva da chave expirada, rejeitada ou em exclusão |
| 429 | 3 ou mais uploads não limpos na empresa (fora a foto atual), ou 5 ou mais reservas no último minuto na empresa |
| 503 | `FILES_NOT_CONFIGURED`, ou falha ao assinar |

### 7.2 `POST /companies/current/logo/uploads/:id/complete`
- **Guards:** os mesmos. **Corpo:** ausente ou `{}`.
- **200:**
  ```json
  { "file": { "id", "status": "READY", "mimeType": "image/webp", "width", "height", "sizeBytes",
      "thumbnail": { "width": 128, "height": 128, "sizeBytes" } },
    "expiresAt": "ISO-8601 (ready_at + 24 h)" }
  ```
- **Repetição:** devolve o mesmo resultado sem reprocessar. Se o arquivo já estiver ACTIVE, devolve esse status.
- **Erros:**

| Código | Situação |
|---|---|
| 400 | Conteúdo inválido, inclusive conteúdo alterado durante a finalização (412 do R2 no GET com `IfMatch`). O status `REJECTED` é gravado **antes** de responder |
| 403 | Papel |
| 404 | Arquivo inexistente, de outra empresa ou de outro criador |
| 409 | O arquivo ainda não chegou ao R2 |
| 410 | Reserva vencida ou encerrada |
| 503 | R2 indisponível; pode tentar de novo dentro do prazo |

### 7.3 `PUT /companies/current/logo`
- **Corpo:** `{ "logoId": "uuid" | null }`. `null` remove a foto.
- **200:** o mesmo DTO de `GET /companies/current` (linha da empresa com `logoId` e `role`).
- **Mesma foto já ativa:** 200 sem nenhuma alteração.
- **Erros:**

| Código | Situação |
|---|---|
| 403 | Papel |
| 404 | Arquivo inexistente, de outra empresa ou de outro criador |
| 409 | Arquivo não está READY, ou a foto atual está inconsistente ("Recarregue a empresa") |
| 410 | Foto pronta expirada (mais de 24 h) |

### 7.4 `GET /companies/logos/access`
- **Guard:** só `AccessGuard`, sem `X-Company-Id`.
- **200:** `{ "items": [{ "companyId", "logoId", "url", "expiresAt", "expiresInSeconds" }] }`. `expiresInSeconds` (120) é a validade do link e é o campo que o cliente usa para agendar a renovação. `expiresAt` (relógio do servidor) é só informativo.
- **Escopo:** empresas em que o usuário é membro ativo, com empresa ativa, `companyAvailable`, e foto ACTIVE com `object_deleted_at IS NULL`. O join é por `companies.logo_id = f.id AND f.company_id = companies.id`.
- **Link:** só da miniatura, inline, válido por 120 s. A assinatura é local, sem chamada ao R2. Lista vazia devolve `items: []`.
- **Erro:** 503 se a assinatura falhar.

### 7.5 Contratos ampliados
- `GET /companies`: cada item ganha `logoId: string | null`.
- `GET /companies/current`, `POST /companies` e `PATCH /companies/current`: já devolvem a linha inteira, então passam a incluir `logoId`.

## 8. Ciclo de vida e estados

| Estado | Significado | Próximos estados |
|---|---|---|
| `PENDING` | Reserva criada, sem conteúdo aceito | READY, REJECTED, EXPIRED |
| `READY` | Duas variantes gravadas e validadas; ainda não associada; vale 24 h | ACTIVE, EXPIRED |
| `ACTIVE` | Referenciada por `companies.logo_id` | DELETING |
| `REJECTED` / `EXPIRED` | Recusada ou fora do prazo; os bytes aguardam limpeza | DELETED (bytes) |
| `DELETING` | Substituída ou removida; exclusão física pendente | DELETED |
| `DELETED` | Objetos apagados; o registro fica para diagnóstico | — |

**Worker `CompanyLogoCleanupWorkerService`** (a cada 60 s, sem execuções sobrepostas, desligamento controlado):
- Seleciona lotes de 30 com `FOR UPDATE SKIP LOCKED`.
- Apaga o temporário só depois de `upload_expires_at + 60 s`.
- Para REJECTED, EXPIRED, DELETING, PENDING vencido ou READY vencido, **desde que não referenciado por nenhum `companies.logo_id`**: apaga a miniatura e a principal (a remoção no R2 é idempotente), grava `object_deleted_at` e o novo status.
- Não trava linhas de `companies`, evitando inversão da ordem de travas com o `PUT`.

## 9. Segurança e autorização

- **Autorização por recurso:**
  - toda consulta filtra por `company_id` da empresa validada pelo `CompanyGuard`;
  - reserva, finalização e associação exigem também `created_by_user_id = userId`;
  - o papel OWNER/ADMIN é revalidado em cada chamada, e dentro da transação no `PUT`;
  - recursos de outra empresa ou de outro criador respondem 404, sem revelar que existem.
- **Validação do conteúdo:**
  - tipo e tamanho declarados, conferidos de novo com o HEAD do R2;
  - leitura limitada ao tamanho esperado e presa ao ETag (`IfMatch`). Um ETag divergente (412) é tratado como conteúdo inválido (D12);
  - assinatura real do arquivo, decodificação real e recodificação, que remove metadados e qualquer conteúdo extra embutido;
  - imagens animadas e com muitas páginas recusadas.
- **O temporário nunca é servido.** Só a miniatura é lida, por link assinado de 120 s. Um link já emitido pode continuar válido até expirar depois de uma remoção (limite aceito, igual ao avatar).
- **Credenciais do R2** ficam só no servidor. O navegador recebe apenas o link de envio e os cabeçalhos assinados.
- **Logs** sem link assinado, sem conteúdo e sem nome de arquivo do usuário.

## 10. Concorrência e idempotência

| Situação | Garantia |
|---|---|
| Reservas simultâneas na mesma empresa | `pg_advisory_xact_lock(hashtextextended('company-logo:reserve:{companyId}', 0))` antes de contar os limites |
| Reserva repetida | `UNIQUE (company_id, created_by_user_id, request_key)` mais `request_hash` (409 se o corpo divergir) |
| Finalização repetida ou simultânea | `SELECT ... FOR UPDATE` no arquivo. A segunda chamada vê READY e devolve o resultado sem reprocessar |
| Temporário regravado durante a finalização (PUT assinado reaproveitado entre o HEAD e o GET) | O GET com `IfMatch` falha com 412; `R2StorageService.read` o converte em conteúdo inválido: 400, REJECTED, nenhuma variante gravada |
| Duas trocas simultâneas (A e B) | `PUT` trava a empresa (`FOR UPDATE`, mesma ordem do `update`) e depois os arquivos em ordem de ID. Resultado serial: uma foto ACTIVE, a outra DELETING. O índice único parcial garante isso no banco |
| `PUT` concorrendo com a edição do formulário | As duas operações travam a linha da empresa; o `update` não grava `logo_id` |
| Limpeza concorrendo com associação | As duas travam a linha do arquivo. A limpeza confere a referência e a expiração; o `PUT` confere o status e a expiração. Quem perde vê o novo estado (410 ou ignorado) |
| Falha entre gravar no R2 e o commit | As chaves já estão gravadas desde a reserva; a limpeza remove os objetos órfãos conhecidos |

## 11. Frontend

### 11.1 Arquivos e responsabilidades
- `frontend/src/api/client.ts`:
  - `Company.logoId: string | null` (`CompanyProfile` herda);
  - novas operações `beginCompanyLogoUpload(companyId, input, key)`, `completeCompanyLogoUpload(companyId, id)`, `setCompanyLogo(companyId, logoId | null)` e `companyLogosAccess()`.
- `frontend/src/api/signed-upload.ts`: `putSignedUpload`, que é o `putAvatar` movido sem mudança de comportamento. `ProfilePage` passa a importar daqui.
- `frontend/src/components/CompanyLogo.tsx`: exporta `CompanyLogo` e o hook `useCompanyLogoUrl(company)` (seção 11.2).
- `frontend/src/features/companies/CompanyLogoField.tsx`: envio, troca e remoção no modal (seção 11.3).
- `CompanyPicker.tsx`:
  - no badge do gatilho (32 px) e em cada `.header-company__initials` (34 px), as iniciais passam a ser o fallback do `CompanyLogo`;
  - o `Building2` continua quando não há empresa ativa;
  - **partir do estado não commitado atual.**
- `CompanyPage.tsx`:
  - `CompanyLogo` na lista de `/empresa`;
  - `CompanyLogoField` no lugar de `.company-form__mark`;
  - estado do arquivo escolhido na criação;
  - `logoId` incluído no resumo montado no `onSuccess` do `save`.

### 11.2 `CompanyLogo` e cache
- **Uma consulta compartilhada:** `['company-logos-access']`, buscando `api.companyLogosAccess`.
  - Ativa só quando o `company.logoId` exibido não é nulo.
  - `retry: false`.
  - Prazo de uso medido só no relógio do cliente: `min(expiresInSeconds) × 1000 - 5 s`, contado a partir do recebimento (`dataUpdatedAt`). O `expiresAt` nunca é comparado com `Date.now()`, porque os relógios podem divergir (D13).
  - `staleTime` igual a esse prazo (a TanStack conta o `staleTime` a partir do `dataUpdatedAt`).
  - `refetchInterval` como função (confirmado na TanStack Query 5.104.1), sem timers manuais por componente. Renova quando o prazo vence. Se a última tentativa falhou (`errorUpdatedAt > dataUpdatedAt`), espera 60 s, e a miniatura já exibida continua visível. A renovação nunca roda sem limite: com sucesso, uma consulta a cada ~115 s; com falha, uma a cada 60 s.
- **Para cada empresa:** usa o item com `companyId` igual ao da empresa e só aceita o link se `item.logoId === company.logoId`.
  - Se divergir, invalida a consulta **uma vez por `logoId`** e mostra as iniciais enquanto isso.
  - Em `onError` da imagem: invalida uma vez e, se falhar de novo, mostra as iniciais. Nunca repete sem limite.
- **Marcação:** o container já existente (classe recebida por prop) com `aria-hidden="true"`, porque o nome já está no `aria-label` do gatilho e no texto da opção. Dentro dele, `<img alt="" decoding="async" width height>` com `width:100%; height:100%; object-fit: cover; border-radius: inherit`.
- **Fundo do container:** quando há imagem, o container recebe o modificador `is-image`, que neutraliza o fundo colorido (inclusive o `.is-selected` em cor primária). Assim, logos com transparência não ficam tingidos; a seleção continua indicada pelo ícone de check.
- **Custo de renderização:** tamanho fixo, então não há deslocamento de layout; sem animação nova (vale o `stagger` existente); miniatura de poucos KB. Por renovação, uma requisição em lote e uma miniatura por empresa visível.
- **Invalidação após trocar ou remover:**
  - atualizar na hora o `logoId` do item em `['companies']`, de onde o modal e o header leem a foto;
  - invalidar `['company', id]` sem refetch (`refetchType: 'none'`), sem gravar nele: o formulário do modal é reiniciado quando esse dado muda e perderia edições não salvas;
  - invalidar `['companies']` e `['company-logos-access']`.
  - Outras sessões e usuários veem na próxima consulta, sem atualização em tempo real.
- O logout já limpa o cache (`queryClient.clear()`).

### 11.3 `CompanyLogoField`
- **Props:** `company` (ou `null` na criação), `editable` (OWNER/ADMIN ou modo criação), `pendingFile` com seu callback (criação), `initialFile` (envio automático depois de criar).
- **Estado em união discriminada:**
  - `idle`;
  - `uploading { progress }`;
  - `processing`;
  - `applying`;
  - `error { message, step: 'upload' | 'apply', fileId? }`.

  Um arquivo selecionado leva consigo `{ file, idempotencyKey }`, com a chave gerada na seleção por `crypto.randomUUID()`.
- **Fluxo na edição:**
  1. Seleção, com pré-checagem local de tipo e tamanho (o servidor continua sendo a autoridade).
  2. Prévia local por object URL.
  3. Reserva, envio por `putSignedUpload` com `AbortController` e finalização.
  4. `PUT logo` e atualização do cache.
- **Novas tentativas:** um erro em `apply` repete só o `PUT` com o mesmo `fileId`. Um erro em `upload` repete a reserva com a mesma chave; se a resposta for 410, gera chave nova.
- **Fluxo na criação:**
  1. A seleção só guarda `pendingFile` no `CompanyPage`.
  2. Quando o `POST /companies` dá certo, com arquivo pendente, o modal passa para `{ mode: 'edit', companyId }` em vez de fechar, e monta o campo com `key = companyId` e `initialFile`.
  3. Se a foto falhar: "A empresa foi cadastrada, mas a foto não foi enviada", com o botão "Tentar novamente".
- **Remover:** botão "Remover foto", que chama `PUT { logoId: null }`.
- **Somente leitura** (MANAGER/COLLABORATOR): mostra só a foto ou as iniciais.
- **Acessibilidade:**
  - `<button type="button">` nativo ("Enviar foto" / "Trocar foto"), alcançável por teclado com foco visível, que aciona um `<input type="file" accept="image/jpeg,image/png,image/webp" hidden>`. O input oculto fica fora da ordem de foco e do focus trap do modal, que ignora elementos sem `getClientRects`; o botão é o único controle focável;
  - status anunciado em `aria-live="polite"` e erros em `role="alert"`;
  - texto de ajuda: "JPEG, PNG ou WebP, até 5 MB, mínimo 128 × 128 px; imagens não quadradas são recortadas no centro".
- **Cliques repetidos:** ações desabilitadas fora de `idle` e `error`; uma única operação por vez.
- **Ciclo de vida:**
  - ao desmontar ou fechar o modal, aborta o envio e libera a prévia (`revokeObjectURL`) ao trocar ou desmontar;
  - se a operação já estiver em `processing` ou `applying`, a requisição termina no servidor e o cache é atualizado pelo `queryClient`, sem depender de o componente estar montado.

## 12. Observabilidade e logs

Logs estruturados com `companyId`, `userId` e `fileId`, e a classe do erro:

| Evento | Quando |
|---|---|
| `company_logo_sign_upload`, `company_logo_complete`, `company_logo_access` | Avisos de falha do R2 ou da assinatura |
| `company_logo_rejected` | Recusa do conteúdo, com o motivo resumido |
| `company_logo_changed` | `previousLogoId` → `logoId`, após o commit |
| `company_logo_cleanup` | Resumo `{ cleaned, failed }`, só quando há algum valor diferente de zero |
| `company_logo_cleanup_failed` | Falha de um item na limpeza |

Nunca registrar link assinado, bytes, chave do temporário ou nome de arquivo.

## 13. Estratégia de testes

**Backend: `backend/tests/company-logo.test.ts`**, no padrão de `files.test.ts` (PostgreSQL isolado com migrations, `R2StorageService` simulado):

| Risco | Teste |
|---|---|
| Papel | COLLABORATOR e MANAGER recebem 403 em reserva, finalização e `PUT`; OWNER e ADMIN conseguem; papel rebaixado entre a reserva e a finalização recebe 403 |
| Vazamento entre empresas | Finalizar ou associar um arquivo de outra empresa ou de outro criador dá 404; inserir `logo_id` de outra empresa direto no SQL viola a FK; `logos/access` não devolve empresas sem vínculo ativo, inativas ou com contratação indisponível |
| Idempotência | Mesma chave e mesmo corpo devolvem a mesma reserva; corpo diferente dá 409; finalização repetida não chama `put` de novo |
| Concorrência | Dois `PUT` simultâneos (`Promise.all`) deixam exatamente uma foto ACTIVE e a outra DELETING; dez reservas simultâneas respeitam 3 pendentes e 5 por minuto (429) |
| Limpeza contra associação | A limpeza não apaga a foto ACTIVE; foto READY vencida e associada ao mesmo tempo dá 410 ou é ignorada, sem estado inconsistente |
| Conteúdo | Assinatura falsa, imagem animada, mais de 20 milhões de pixels, menos de 128 px, tamanho divergente do declarado e ETag alterado dão 400 e status REJECTED gravado |
| Falhas | Com R2 desligado, reserva e finalização dão 503 e `GET /companies` continua respondendo 200; falha no `put` deixa o status PENDING e permite tentar de novo |
| Contratos | `logoId` em `GET /companies`; o `PATCH /companies/current` não aceita `logoId`; `logos/access` devolve `expiresInSeconds: 120` em cada item |

**Unitários de `normalizeImage`: `backend/tests/image-normalize.test.ts`**
- Caracterização do avatar **antes** de mover o código: saída 512 com `inside`, sem ampliar, WebP, até 1 MiB, mesmas mensagens.
- Foto da empresa:
  - entrada de 1080 gera a principal em 1080 e a miniatura em 128 x 128;
  - entrada de 3000 x 1000 gera a principal em 1080 x 360 e a miniatura em 128 x 128;
  - EXIF e GPS removidos e orientação aplicada;
  - imagem de pior caso, com ruído, abaixo dos tetos de 2 MiB e 128 KiB.

**Frontend: `frontend/e2e/company-logo.spec.ts`** (Playwright, no padrão de `frontend/e2e/`; o Plan confirma se a suíte usa API real ou rotas simuladas):
- enviar, trocar e remover refletem no gatilho, no dropdown, na lista de `/empresa` e no modal;
- criação com foto; falha simulada da foto mantém a empresa e permite tentar de novo;
- fallback para iniciais quando o link dá 404 ou a imagem dá erro, com uma única nova tentativa;
- renovação dos links: com o relógio do navegador 10 min adiantado (`page.clock`), entre 2 e 3 consultas em 240 s; com as renovações falhando (503) depois da primeira consulta, entre 2 e 4 consultas em 240 s, e a miniatura continua visível;
- clique duplo não gera duas reservas;
- teclado: Tab até "Enviar foto", Enter abre o seletor, foco visível;
- perfil COLLABORATOR não vê as ações;
- avatar do usuário sem regressão: envio em "Meu perfil" segue funcionando.

Também: typecheck, build e `db:check`.

## 14. Riscos remanescentes

- PostgreSQL e R2 não têm transação conjunta. Resíduos são tratados pela limpeza; se o worker parar por muito tempo, os novos envios ficam bloqueados pelo limite de pendências (429).
- Um link de leitura já emitido continua válido por até 120 s depois de uma remoção ou do logout.
- A cada renovação (cerca de 2 min) as miniaturas são baixadas de novo (poucos KB por empresa). É aceitável para o número atual de empresas por usuário, e o prazo é ajustável.
- O processamento das imagens roda na API, com limites e timeout. Fila só se medições futuras justificarem.
- O ciclo de vida fica duplicado entre perfil e empresa (D02). No 3º tipo de imagem, avaliar uma tabela e um serviço genéricos.
- Os tetos de bytes de saída são estimativas até o teste de pior caso.

## 15. Critérios de aceite

1. OWNER/ADMIN envia JPEG, PNG ou WebP de até 5 MiB, com no mínimo 128 px, e a foto aparece no gatilho do header, no dropdown, na lista de `/empresa` e no modal, sem recarregar a página.
2. Trocar mantém uma única foto ACTIVE por empresa; a anterior vai para DELETING e tem os objetos apagados pelo worker.
3. Remover volta às iniciais em todos os pontos.
4. Na criação com foto, a empresa é criada e a foto aplicada em seguida. Se a foto falhar, a empresa existe e é possível tentar de novo.
5. MANAGER e COLLABORATOR veem a foto e não têm ações; as rotas de escrita respondem 403 para eles.
6. Nenhum usuário obtém, finaliza ou associa a foto de uma empresa em que não é membro ativo, e o banco rejeita `logo_id` de outra empresa.
7. Arquivo falso, animado, corrompido, acima dos limites, abaixo de 128 px ou alterado durante a finalização é recusado no servidor com mensagem clara e status REJECTED.
8. A principal fica guardada como WebP de até 1080, e a miniatura como WebP de 128 x 128, sem metadados, dentro dos tetos de bytes. Só a miniatura é servida.
9. Trocas simultâneas e reservas repetidas não geram duas fotos ativas nem efeitos duplicados.
10. Com R2 desligado ou indisponível, a listagem e a edição da empresa funcionam, e a foto cai para as iniciais.
11. Uma falha de carregamento da imagem não gera repetição infinita: no máximo uma renovação, depois as iniciais. A renovação periódica dos links não depende de o relógio do cliente estar certo e não roda sem limite: uma consulta a cada ~115 s com sucesso e uma a cada 60 s em falha.
12. O avatar de usuário mantém o comportamento atual: 512, mesmas regras e mensagens, confirmado pelos testes de caracterização.
13. Salvar o formulário da empresa não apaga o `logoId` do cache (`onSuccess` do `save`).
14. As alterações em `CompanyPicker.tsx` e `workspace-header.css` que estavam no working tree antes desta implementação continuam presentes.
15. Teclado, foco visível e anúncios `aria-live` funcionam no campo de foto.

## 16. ADR sugerido: tabela própria para a foto da empresa

- **Contexto:** já existe um ciclo de vida de imagem validado (`user_avatar_files`). Uma segunda entidade, a empresa, precisa de imagem com duas variantes.
- **Decisão:** tabela `company_logo_files` com FK composta e ciclo de vida próprio, compartilhando só a normalização e o envio no frontend. O original de 1080 é guardado sem endpoint de leitura.
- **Alternativas:** tabela genérica com dono polimórfico; reutilizar `stored_files`; expor o original já.
- **Consequências:** integridade forte no banco e nenhum risco ao avatar, ao custo de cerca de 120 linhas de ciclo de vida duplicadas. Unificar exigirá migração quando surgir um 3º tipo de imagem.

## Suposições
- O número de empresas por usuário é pequeno, então `logos/access` não precisa de paginação.
- Remover a foto não pede confirmação: é uma ação simples e a foto pode ser enviada de novo.
- Empresa desativada mantém a foto sem limpeza; isso fica fora desta entrega.

## Perguntas em aberto
Nenhuma bloqueante.

## Fora do escopo / recomendações separadas
- Spec 2 (visão consolidada).
- Recriar a suíte de testes de "Meu perfil".
- Foto em documentos e PDFs.
- Tabela genérica de imagens no 3º uso.
