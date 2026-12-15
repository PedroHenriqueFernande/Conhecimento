# Conta Passos - Exclusão de Conta - Spec

- **Status:** aprovada pelo Pedro em 10/12/2026 (C1 a C3 fechados pela recomendação, ver §16)
- **Fluxo:** Brainstorm (desenho aprovado, abordagem B) → **Spec** → Plan
- **Projeto:** [[Conta Passos]], repositório `C:\Users\pedro\Documents\GitHub\ContaPassos`, branch `contapassosv2`
- **Escopo técnico:** backend (Fastify, Prisma, PostgreSQL) e frontend (Next.js 16, React 19, Tailwind 4)

## 1. Objetivo

Permitir que o titular exclua a própria conta pelo perfil, para cumprir o art. 18 da LGPD (achado crítico da auditoria de 01/09/2026). A exclusão:
- encerra o acesso na hora;
- revoga as permissões de marketing;
- elimina os dados de cadastro que não servem para resguardo.

Fica preservado, com prazo de retenção registrado, tudo o que protege a ContaPassos: inscrições, pagamentos, reembolsos, cortesias, aceites e auditoria (art. 16, I, e art. 7º, VI). A exclusão é irreversível e não tem carência.

## 2. Contexto verificado

| Tema | Evidência |
|---|---|
| Rota de perfil | `PUT /api/usuarios/me`, `BackEnd/src/modules/usuarios/usuarios.routes.ts:103`, registrada com prefixo `/api/usuarios` (`app.ts:201`) |
| Tela de perfil | `frontEnd/src/app/atleta/perfil/page.tsx`. Salvar no desktop no cabeçalho do card (`:392`, `hidden sm:inline-flex`) e no mobile no fim do form (`:668`). Os dois são `type="submit"` |
| Revogação de acesso | `invalidateAccountAccess` (`modules/auth/account-security.service.ts:45`), `identityTransaction` Serializable com retentativa (`:9`), `lockAccount` (`:24`) |
| Autenticação por requisição | `authMiddleware` consulta o banco e exige `status === 'ATIVO'` (`middlewares/auth.middleware.ts:46-53`). Todas as checagens do sistema usam `!== 'ATIVO'`, então um valor novo de enum fica bloqueado em todas elas |
| Regra única de reivindicação | `regra()` em `services/participante-conta.service.ts:13-16` |
| Consentimento de WhatsApp | `revogarConsentimentosWhatsapp` (`whatsapp-consent.service.ts:139`) abre a própria `$transaction`, por isso não entra numa transação externa. Opt-out por telefone em `WhatsappOptOut` |
| Supressão de e-mail marketing | Hoje só `usuario.newsletter=false`, pelo e-mail da conta (`.email-campaigns/send-formula-run-ultimas-50-campaign.ts:108`). As audiências vêm de `inscricao.email` mais a base legada |
| Meta CAPI | `MetaEventDelivery` com e-mail e telefone em hash (`services/meta-events.service.ts:46`). Status possíveis: `PENDING`, `PROCESSING`, `SENT`, `FAILED`, `DEAD` |
| Cascatas que impedem a exclusão física | `UsuarioDocumentoLegal` (`schema.prisma:2491`), `InscricaoTrocaKit` (`:1038`), `ComprovacaoMeia.enviadoPor` (`:1137`), `PresskitUpload` Restrict (`:2814`) |
| Unicidade de inscrição | Índices parciais `inscricoes_evento_usuario_ativas_idx` e `inscricoes_evento_cpf_ativas_idx` (um CPF por evento entre as inscrições ativas) |
| Destinatário dos e-mails transacionais | `inscricao.email`: INSCRICAO_CONFIRMADA (`pos-confirmacao-inscricao.service.ts:55`), REEMBOLSO_PROCESSADO (`refund.service.ts:497`), INGRESSO_CANCELADO, COMPROVANTE_MEIA_*. TICKET_RESPONDIDO usa `usuario.email` (`suporte.routes.ts:250`) |
| Outbox de e-mail | Linha `EmailJob` criada na transação. O recovery do worker publica os PENDING (`email.worker.ts:436`) |
| Avatar | `apagarAvatares(usuarioId)` apaga o prefixo inteiro no R2 (`modules/usuarios/avatar.service.ts:45`, **não commitado**) |
| Comprovação de meia | Campos em `schema.prisma:1123-1158`. "Em análise" = `decisao IS NULL` com inscrição CONFIRMADA (`meia-entrada.routes.ts:126-131`). Arquivos no bucket privado do R2; já existe `removerComprovantesEstritamente` (`meia-entrada.service.ts:79`) |
| PaymentOperation → usuário | `pagamentoId → Pagamento → inscricao / pedido / trocaKit` (`schema.prisma:688-710`) |
| Resultados de prova | Não há página pública. `tempoOficial` só aparece em `frontEnd/src/app/atleta/inscricoes/[id]/page.tsx` |
| Expurgo diário | `limparLogsAntigos` (`workers/expiration.worker.ts:279`). `Sessao` não é apagada em lugar nenhum |
| Migrations | A mais recente é `20261218100000_tipos_inscricao_contract`; a nova precisa ter timestamp posterior |

## 3. Escopo

**Dentro:**
- rotas de pré-checagem e de exclusão;
- migration;
- anonimização da conta;
- cópia de resguardo;
- supressão de marketing;
- revogação de acessos de equipe;
- bloqueio da reivindicação de inscrições antigas;
- trava no worker de e-mail para endereços de conta excluída;
- remoção de arquivos (avatar e comprovantes) com dono durável;
- expurgo de `Sessao` após 6 meses;
- botão e modal no perfil;
- contrato de supressão para os scripts de `BackEnd/.email-campaigns`.

**Fora:**
- texto da política de privacidade e dos termos (o Pedro já está atualizando);
- job de anonimização após 5 anos (segunda entrega, ver §16);
- fluxo de consentimento explícito de e-mail marketing;
- exclusão pedida pelo admin em nome do titular;
- exportação de dados (portabilidade);
- `BugReport` e o conteúdo de `SolicitacaoSuporte`;
- a edição dos próprios scripts de `.email-campaigns`, que estão fora do git e o Pedro aplica à mão.

## 4. Regras de negócio

- **RN1. Quem pode excluir.** Somente o titular autenticado, sobre a própria conta (`request.usuario.id`). Nenhuma rota aceita id de outra conta.
- **RN2. Confirmação.** A pessoa precisa digitar exatamente `EXCLUIR MINHA CONTA`. A comparação diferencia maiúsculas e minúsculas, aceita só espaços nas pontas (que são removidos) e é validada no frontend e no backend. Não há senha, código por e-mail nem `ProvaConta`.
- **RN3. Irreversível.** Não há carência, reativação nem rota de restauração. A cópia de resguardo não pode ser usada para restaurar a conta.
- **RN4. Efeito imediato.** Na mesma transação: `status = EXCLUIDO`, `excluidoEm`, incremento de `authVersion` e revogação de sessões e tokens. A próxima requisição dessa sessão recebe 401.
- **RN5. Pendências bloqueiam.** A exclusão é recusada, com a mensagem que nomeia cada item, se existir qualquer um destes, considerando como "da pessoa" o que tem `usuarioId = U`, `usuarioPreVinculadoId = U` ou `pedido.compradorId = U`:
  - **PAGAMENTO_EM_ANDAMENTO:** inscrição RESERVADA, PENDENTE_PAGAMENTO ou AGUARDANDO_CONFIRMACAO, ou pedido AGUARDANDO_PAGAMENTO com `compradorId = U`. Pedido RASCUNHO não bloqueia.
  - **REEMBOLSO_EM_ANDAMENTO:** `PaymentOperation` do tipo REFUND ou CANCEL, com status PREPARED, DISPATCHED, IDENTIFIED ou UNCERTAIN, de um pagamento ligado a uma inscrição, pedido ou troca da pessoa.
  - **TROCA_KIT_AGUARDANDO_PAGAMENTO:** `InscricaoTrocaKit` com `usuarioId = U` e status AGUARDANDO_PAGAMENTO.
  - **COMPROVANTE_MEIA_EM_ANALISE:** `ComprovacaoMeia` com `decisao IS NULL`, inscrição CONFIRMADA e (`inscricao.usuarioId = U` ou `enviadoPorId = U`).
- **RN6. Último admin (C1).** Se a conta é `tipo = ADMIN` e não existe outro usuário `tipo = ADMIN` com `status = ATIVO`, a exclusão é recusada com ULTIMO_ADMIN: "Defina outro admin antes de excluir esta conta."
- **RN7. Acessos de equipe saem junto.** ADMIN, DEV, PDV, presskit e AdminAccess podem se excluir.
  - `AdminAccess` ATIVO ou SUSPENSO vira REVOGADO (`revogadoPorId = U`, `revogadoEm`).
  - `PresskitAccess` ATIVO ou SUSPENSO vira REVOGADO, com `versao + 1`.
  - As linhas de `ColaboradorPdvEvento` são apagadas. A linha `ColaboradorPdv` fica, porque `Inscricao.colaboradorPdvId` registra quem vendeu.
  - Os logs e o histórico de ações (logs_auditoria, autoria em eventos, cupons e auditoria de vagas) ficam.
  - O `tipo` da conta passa a ATLETA, e o tipo anterior fica em `ContaExcluida.tipoAnterior` e na auditoria.
- **RN8. Inscrição confirmada em corrida futura.** Não bloqueia. A inscrição continua CONFIRMADA, ligada ao id da conta excluída, com dados próprios na `Inscricao`. Ela segue na planilha de inscritos (regra "só CONFIRMADA") e os e-mails transacionais da corrida continuam indo para `inscricao.email`. `Pedido.compradorId` continua apontando para a conta excluída.
- **RN9. Chamado de suporte aberto.** Não bloqueia e não gera aviso. Respostas futuras não são entregues por e-mail, por causa da RN17.
- **RN10. Anonimização da conta.** Uma única atualização da linha `usuarios`:
  - `email` = `conta-excluida-<id>@excluida.invalid` (o TLD `.invalid` é reservado e nunca entrega);
  - `nome` = `Conta excluída`;
  - ficam nulos: `cpf`, `telefone`, `senha`, `dataNascimento`, `sexo`, `cep`, `logradouro`, `numero`, `complemento`, `bairro`, `cidade`, `estado`, `equipe`, `tipoPcd`, `avatar`, `googleId`, `googleEmail`, `googleHd`, `googleObservadoEm`, `googleVinculadoEm`, `emailVerificadoEm`, `emailVerificacaoOrigem`, `ultimoAcesso`;
  - `pcd = false`, `emailVerificado = false`, `newsletter = false`, `tipo = ATLETA`, `status = EXCLUIDO`, `excluidoEm = agora`.
- **RN11. Itens apagados.** `EventoFavorito`, `Notificacao` e `NotificacaoJob` da conta. Também os artefatos de login: `PasswordResetToken`, `MagicLinkToken`, `EmailRecoveryToken`, `EmailChangeRequest`, `ProvaConta` (`usuarioId`) e `OAuthTransacao` (`targetUserId`).
- **RN12. Cópia de resguardo.** Uma linha em `ContaExcluida` com nome, CPF, e-mail, `emailHash`, tipo anterior, data, IP, UA, requestId e `retencaoAte`.
  - `retencaoAte` = maior valor entre `excluidaEm` e a maior `evento.dataEvento` das inscrições com `usuarioId = U`, somado a 5 anos.
  - Sem UI. O papel `contapassos_app` não recebe DELETE.
- **RN13. Marketing.** Na transação:
  - WhatsApp: os consentimentos ATIVO são revogados nos telefones da conta e nos de consentimentos com `usuarioId = U`, com `origem = EXCLUSAO_CONTA`. Em cada um desses telefones é ativado um `WhatsappOptOut` no escopo `CATEGORY:MARKETING`.
  - `newsletter = false`.
  - Os `MetaEventDelivery` PENDING ou FAILED com `sourceType = INSCRICAO` e `sourceId` numa inscrição com `usuarioId = U`, ou com `sourceType = PEDIDO` e `sourceId` num pedido com `compradorId = U`, viram DEAD com `errorCode = 'ACCOUNT_DELETED'`. PROCESSING não é interrompido (risco aceito R5).
  - Supressão por `emailHash`: o e-mail original da conta e os e-mails distintos de todas as inscrições com `usuarioId = U`, inclusive as anexadas na RN15.
- **RN14. Novo consentimento prevalece.**
  - WhatsApp: o `PUT /api/whatsapp/preferencias` já desativa os opt-outs e registra consentimento novo (`whatsapp-preferences.routes.ts:65-80`), então não muda nada.
  - E-mail: a supressão só é retirada por `liberarSupressaoEmailMarketing` (§11), chamada exclusivamente por um ato explícito de consentimento. O `newsletter = true` padrão do cadastro e o envio automático desse campo pelo formulário do perfil **não** contam como consentimento. Hoje não existe fluxo explícito de consentimento de e-mail, então a supressão só será liberada quando esse fluxo existir (P2).
- **RN15. Nada anterior reaparece numa conta nova.**
  - (a) Na exclusão, as inscrições sem dono que atendem à `regra()` atual (`usuario_id IS NULL`, `status = 'CONFIRMADA'`, mesmo CPF e mesmo e-mail normalizados da conta) recebem `usuario_id = U` e `usuario_pre_vinculado_id = NULL`. Isso só vale se a conta tiver CPF. Conflito de unicidade é impossível, porque o índice de CPF por evento já impede duas inscrições ativas com o mesmo CPF.
  - (b) **Complemento necessário para cumprir a decisão (C2):** a `regra()` ganha a cláusula `AND NOT EXISTS (SELECT 1 FROM contas_excluidas ce WHERE ce.cpf = i.cpf AND ce.excluida_em > i.criado_em)`. Ela cobre os dois casos que a etapa (a) deixa passar: uma inscrição sem dono, criada antes da exclusão e confirmada depois, e uma inscrição com o CPF da pessoa mas outro e-mail. Inscrições criadas depois da exclusão vinculam normalmente.
  - Os vínculos por `usuarioPreVinculadoId` sempre vêm junto com `usuarioId` no fluxo atual (`tipos-inscricao/vinculo.service.ts:260,418`), então ficam cobertos pela RN5 (pendentes) e pela RN8 (confirmadas).
- **RN16. Aviso por e-mail.** Na transação é criado um `EmailJob` do tipo `CONTA_EXCLUIDA` para o e-mail antigo, com `dedupeKey = CONTA_EXCLUIDA:<usuarioId>` e payload `{ excluidaEm }`. Sem nome nem outro dado pessoal. Texto genérico: "A conta ContaPassos ligada a este e-mail foi excluída em DD/MM/AAAA. Se não foi você, responda este e-mail."
- **RN17. Trava no envio.** O worker de e-mail não envia nada para endereço que case com o sentinela de conta excluída: o job termina como SKIP, com o motivo no log. Esse é o lugar único da proteção.
- **RN18. Arquivos.** O avatar (prefixo inteiro no R2 público) e os arquivos de `ComprovacaoMeiaArquivo` das comprovações de inscrições com `usuarioId = U` são apagados do storage.
  - Depois que o storage confirmar, as linhas de `ComprovacaoMeiaArquivo` são apagadas.
  - A linha `ComprovacaoMeia` fica, com categoria, data, decisão, motivo, quem analisou e quando.
  - Comprovações que ela enviou para a inscrição de **outra** pessoa não são tocadas: pertencem àquele atleta.
- **RN19. Auditoria.** Uma linha em `logs_auditoria` com `tipo = DELETAR`, `entidade = 'Usuario'`, `entidadeId = U`, `usuarioId = U`, `descricao = 'Conta excluída pelo titular'`, IP e UA.
  - `dadosDepois` leva só contagens e ids: inscrições anexadas, consentimentos revogados, e-mails suprimidos, envios Meta descartados, acessos revogados (ids) e tipo anterior.
  - Nenhum dado pessoal vai em `dadosAntes`: o retrato da conta fica em `ContaExcluida`.
- **RN20. Volta da pessoa.** O e-mail, o CPF e o Google ficam livres. O cadastro novo começa vazio (RN15). O `CpfBan` continua valendo, porque é por `cpfHash`. Uma revogação de WhatsApp continua soberana sobre o telefone até um consentimento explícito novo (`legal-document.service.ts:360`).
- **RN21. Base de retenção** (decisão do Pedro):

| Dado | Tratamento nesta entrega | Prazo e próxima etapa |
|---|---|---|
| Inscrições, pagamentos, reembolsos, cortesias, trocas, transferências | Mantidos intactos, ligados ao id | 5 anos, depois anonimização para agregado (segunda entrega) |
| Aceites: `UsuarioDocumentoLegal`, regulamento e aptidão do `Pedido`, termos de meia e econômica da `Inscricao` | Mantidos | 5 anos |
| Registros de acesso (`Sessao`: data, hora, IP, UA) | Mantidos | 6 meses, expurgo novo (RN22) |
| Login, senha, telefone, endereço, preferências, Google | Apagados (RN10, RN11) | Imediato |
| Consentimento de marketing | Revogado; fica só o registro (`WhatsappConsentimentoEvento`, supressão) | Registro conforme a política |
| Laudo PcD e documentos de meia | Arquivo apagado; registro mantido (RN18) | 5 anos para o registro |
| Cópia de resguardo (`ContaExcluida`) | Criada com `retencaoAte` | Até `retencaoAte` (segunda entrega) |

- **RN22. Expurgo de `Sessao` (Marco Civil, art. 15).** O `limparLogsAntigos` passa a apagar `sessoes` com `expiresEm < agora - 190 dias` **e** `lastUsedAt < agora - 190 dias`, ou seja, 6 meses com margem.
  - Vale para todas as contas. Não afeta a detecção de reuso, porque o refresh dura no máximo 30 dias.
  - O `SecurityEvent` (14 dias) e o `SlowRequestLog` (14 dias) são logs técnicos e de segurança. O registro de acesso oficial passa a ser a `Sessao`.
  - Divergência a avisar: a política publicada fala em "logs técnicos de 7 a 90 dias" (`app/privacidade/page.tsx:111`), e o texto que o Pedro está revisando deve citar os 6 meses dos registros de acesso.

## 5. Modelo de dados e migration

Uma migration nova, `BackEnd/prisma/migrations/<timestamp posterior a 20261218100000>_exclusao_conta/migration.sql`, aplicada com `npm run db:deploy` no local. Em produção quem executa é o Pedro. Nunca `prisma db push`.

**Schema Prisma:**

```prisma
enum StatusUsuario { ATIVO INATIVO BLOQUEADO EXCLUIDO }
enum WhatsappConsentimentoOrigem { ... EXCLUSAO_CONTA }
enum EmailJobType { ... CONTA_EXCLUIDA }

model Usuario {
  // ...
  excluidoEm    DateTime?      @map("excluido_em")
  contaExcluida ContaExcluida?
}

/// Cópia de resguardo da conta excluída pelo titular (art. 16, I / art. 7º, VI). Sem UI, sem uso para restaurar.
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
  usuario             Usuario     @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
  supressoes          SupressaoEmailMarketing[]

  @@index([cpf])
  @@index([arquivosRemovidosEm])
  @@map("contas_excluidas")
}

/// Supressão de e-mail marketing por hash. Sobrevive à anonimização. Só um consentimento explícito libera.
model SupressaoEmailMarketing {
  id                 String         @id @default(cuid())
  emailHash          String         @unique @map("email_hash")
  origem             String
  contaExcluidaId    String?        @map("conta_excluida_id")
  liberadaEm         DateTime?      @map("liberada_em")
  liberacaoEvidencia String?        @map("liberacao_evidencia")
  criadoEm           DateTime       @default(now()) @map("criado_em")
  atualizadoEm       DateTime       @updatedAt @map("atualizado_em")
  contaExcluida      ContaExcluida? @relation(fields: [contaExcluidaId], references: [id], onDelete: SetNull)

  @@index([liberadaEm])
  @@map("supressoes_email_marketing")
}
```

**Regras de hash:**
- `emailHash = hashToken(normalizeEmail(email))`, com `utils/crypto.ts:4` e `utils/email.ts:1`, mesmo padrão do `hashCpf`;
- o CPF fica em claro em `ContaExcluida`, porque a RN15(b) compara `inscricoes.cpf` e porque o resguardo precisa identificar a pessoa.

**SQL adicional da migration:**
- **Enums:** `ALTER TYPE ... ADD VALUE` dos três enums, sem uso dos valores novos no mesmo arquivo.
- **Invariantes no banco:**

```sql
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_exclusao_coerente_chk" CHECK (
  ("status" = 'EXCLUIDO') = ("excluido_em" IS NOT NULL)
  AND ("status" <> 'EXCLUIDO' OR (
    "cpf" IS NULL AND "telefone" IS NULL AND "senha" IS NULL AND "google_id" IS NULL
    AND "email" LIKE 'conta-excluida-%@excluida.invalid')));
```

- **Grants e RLS,** no padrão de `20261213100000_auditoria_vagas_kit/migration.sql:193-197`:
  - `contas_excluidas`: `GRANT SELECT, INSERT, UPDATE` (sem DELETE);
  - `supressoes_email_marketing`: `GRANT SELECT, INSERT, UPDATE` (sem DELETE);
  - nas duas: `ENABLE ROW LEVEL SECURITY` e a policy `contapassos_app_acesso`.

Hoje não existe nenhuma linha com `EXCLUIDO`, então a CHECK entra válida. A migration é aditiva e não tem passo destrutivo.

## 6. Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `BackEnd/src/modules/usuarios/conta-exclusao.service.ts` (novo) | Lugar único da regra: `listarBloqueiosExclusao(db, usuarioId)`, `excluirConta(contexto)` (a transação da §8) e a constante `FRASE_CONFIRMACAO_EXCLUSAO` |
| `BackEnd/src/modules/usuarios/conta-excluida-arquivos.service.ts` (novo) | `removerArquivosContaExcluida(contaExcluidaId)` e `limparArquivosContasExcluidas(limite)`: avatar e comprovantes, com dono durável |
| `BackEnd/src/utils/conta-excluida.ts` (novo) | `emailSentinelaContaExcluida(id)` e `ehEmailDeContaExcluida(email)`, usados pela anonimização e pelo worker |
| `BackEnd/src/services/supressao-marketing.service.ts` (novo) | Contrato de supressão (§11) |
| `BackEnd/src/modules/usuarios/usuarios.routes.ts` | Rotas `GET /me/exclusao` e `POST /me/exclusao` |
| `BackEnd/src/modules/whatsapp/whatsapp-consent.service.ts` | `revogarConsentimentosWhatsappComCliente(tx, ...)`. A função atual passa a delegar a ela, sem mudar o comportamento |
| `BackEnd/src/services/participante-conta.service.ts` | RN15: cláusula nova em `regra()` e `anexarInscricoesSemDonoAContaExcluida(tx, conta)`, que usa a mesma `regra()` |
| `BackEnd/src/workers/email.worker.ts` | RN17 (trava do sentinela) e envio do tipo `CONTA_EXCLUIDA` |
| `BackEnd/src/services/email.service.ts` (template) | Template `CONTA_EXCLUIDA` no modelo de e-mail transacional aprovado |
| `BackEnd/src/workers/expiration.worker.ts` | No `limparLogsAntigos`: expurgo de `Sessao` (RN22) e `limparArquivosContasExcluidas` |
| `frontEnd/src/app/atleta/perfil/_components/ExcluirContaDialog.tsx` (novo) | Modal com pré-checagem, confirmação e envio |
| `frontEnd/src/app/atleta/perfil/page.tsx` | Botão de abrir o modal no desktop e no mobile |

## 7. Contratos

**`GET /api/usuarios/me/exclusao`** (`authMiddleware`). Só leitura, sem efeito colateral.

```ts
200 {
  podeExcluir: boolean;
  bloqueios: Array<{ codigo: 'PAGAMENTO_EM_ANDAMENTO' | 'REEMBOLSO_EM_ANDAMENTO' | 'TROCA_KIT_AGUARDANDO_PAGAMENTO' | 'COMPROVANTE_MEIA_EM_ANALISE' | 'ULTIMO_ADMIN'; mensagem: string }>;
  inscricoesFuturas: number;          // CONFIRMADA, usuarioId = U, evento.dataEvento >= hoje (fuso America/Sao_Paulo)
  fraseConfirmacao: 'EXCLUIR MINHA CONTA';
}
401 padrão do authMiddleware
```

Mensagens, sem travessão:

| Código | Mensagem |
|---|---|
| PAGAMENTO_EM_ANDAMENTO | "Aguarde concluir o pagamento em andamento antes de excluir a conta." |
| REEMBOLSO_EM_ANDAMENTO | "Aguarde concluir o reembolso em andamento antes de excluir a conta." |
| TROCA_KIT_AGUARDANDO_PAGAMENTO | "Aguarde concluir a troca de kit que está aguardando pagamento." |
| COMPROVANTE_MEIA_EM_ANALISE | "Aguarde a análise do comprovante de meia-entrada." |
| ULTIMO_ADMIN | "Defina outro admin antes de excluir esta conta." |

**`POST /api/usuarios/me/exclusao`** (`authMiddleware`, proteção de Origin já aplicada a POST, rate limit de 5 por 15 minutos).

```ts
body { confirmacao: string }   // zod: string, max 100
200 { excluida: true, excluidaEm: string }   // limpa os cookies de access e refresh (getClearCookieOptions)
400 { code: 'CONFIRMACAO_INVALIDA', error: 'Digite EXCLUIR MINHA CONTA exatamente como mostrado.' }
409 { code: 'CONTA_EXCLUSAO_BLOQUEADA', error: 'Não é possível excluir a conta agora.', bloqueios: [...] }  // mesmo formato do GET
401 padrão
500 { error: 'Não foi possível excluir a conta. Nada foi alterado. Tente novamente.' }  // a transação garante o "nada foi alterado"
```

Se a conta já estiver `EXCLUIDO` dentro da transação (requisição concorrente), a resposta é 200 com o `excluidaEm` existente, sem repetir nenhum efeito.

## 8. Transação: passos e ordem

A frase é validada antes de abrir a transação. Depois, `identityTransaction` (Serializable, 3 tentativas):

1. `lockAccount(tx, U)` e releitura da conta. Se já está `EXCLUIDO`, retorna idempotente. Se não está `ATIVO`, responde 401.
2. `listarBloqueiosExclusao(tx, U)`, incluindo a RN6. Se houver bloqueio, lança e o route responde 409.
3. Leitura do que será guardado: telefone normalizado, ids das inscrições e dos pedidos, e e-mails distintos das inscrições com `usuarioId = U`.
4. RN15(a): anexar as inscrições sem dono. Tem de vir antes do passo 10, para não depender da cláusula (b), e antes do passo 8, para que os e-mails dessas inscrições também sejam suprimidos.
5. `invalidateAccountAccess(tx, U, 'ACCOUNT_DELETED')`.
6. RN11: apagar os artefatos de login, favoritos, notificações e jobs de notificação.
7. RN7: revogar os acessos de equipe.
8. RN13: WhatsApp (variante transacional), opt-out de MARKETING, Meta passa a DEAD, `newsletter=false`.
9. Inserir `ContaExcluida` com os dados da conta antes da anonimização e o `retencaoAte` (RN12).
10. Upsert de `SupressaoEmailMarketing` por hash, ligado à `ContaExcluida`. Se o hash já existir, `liberadaEm` e `liberacaoEvidencia` voltam a nulo.
11. RN10: atualização de anonimização. A CHECK do banco valida o resultado.
12. RN19: auditoria.
13. RN16: `tx.emailJob.create` do tipo `CONTA_EXCLUIDA`.

Commit. Nenhuma chamada externa acontece dentro da transação.

## 9. Concorrência e idempotência

- **Duplo clique ou duas abas:** o `lockAccount` serializa. A segunda requisição cai no passo 1 e recebe o 200 idempotente. As seguintes recebem 401.
- **Último admin:** dois admins se excluindo ao mesmo tempo leem a contagem de admins e escrevem. O Serializable aborta uma das transações (P2034), a retentativa relê e encontra zero, e responde ULTIMO_ADMIN.
- **Exclusão durante um checkout:** o checkout não trava a linha da conta. Pior caso: surge uma inscrição pendente da conta excluída, criada depois do passo 2. Ela expira pelo worker ou confirma com os dados próprios. A RN17 impede e-mail ao sentinela e a RN15(b) impede a reivindicação. Aceito como R3.
- **Retentativa Serializable:** é segura porque todos os passos são só de banco. O `EmailJob` tem `dedupeKey` e as supressões usam upsert.

## 10. Efeitos pós-commit e quem garante cada um

| Efeito | Quando | Quem garante se falhar |
|---|---|---|
| Limpar cookies | Na resposta | Se falhar, o próximo refresh devolve 401 e limpa os cookies (`auth.routes.ts:834-839`) |
| `cacheService.del(meKey(U))` e `invalidarCacheInscricoesUsuario(U)` | Logo após o commit, com `catch` | O cache tem TTL, e o `authMiddleware` consulta o banco de qualquer forma |
| Publicar o `EmailJob` na fila | Melhor esforço | O recovery do `email.worker` publica os PENDING |
| `removerArquivosContaExcluida(contaExcluidaId)` | Disparado sem bloquear a resposta, com `catch` e log | `limparArquivosContasExcluidas` no expurgo diário processa as `ContaExcluida` com `arquivosRemovidosEm IS NULL`, até 50 por execução, e grava `arquivosUltimoErro` quando falha |

Ordem dentro da remoção de arquivos:
1. `apagarAvatares(U)`.
2. `removerComprovantesEstritamente(chaves)`.
3. Apagar as linhas de `ComprovacaoMeiaArquivo` dessas chaves.
4. `arquivosRemovidosEm = agora`.

A função é idempotente: apagar um objeto que já não existe não gera erro.

## 11. Contrato de supressão (repo e scripts de `.email-campaigns`)

Em `BackEnd/src/services/supressao-marketing.service.ts`:

```ts
export function emailHashMarketing(email: string): string;                 // hashToken(normalizeEmail(email))
export async function carregarHashesSuprimidos(db: DbClient): Promise<Set<string>>; // liberadaEm IS NULL
export function estaSuprimido(hashes: Set<string>, email: string): boolean;
export async function suprimirEmailsMarketing(tx, emails: string[], contaExcluidaId: string): Promise<number>;
export async function liberarSupressaoEmailMarketing(tx, email: string, evidencia: string): Promise<boolean>; // só para consentimento explícito (RN14)
```

**Aplicação manual pelo Pedro nos scripts:**
- Em cada `send-*.ts` e no `update-master-audience.ts`: carregar `carregarHashesSuprimidos(prisma)` uma vez e descartar todo destinatário com `estaSuprimido`. É um filtro a mais, que não substitui o atual de `newsletter=false`.
- O contador `suppressionExcluded` entra no resumo do dry-run.
- O banco deve ser o de produção (`DATABASE_URL` do `.env.main` só no processo, como já é feito).

Equivalente em SQL, caso o script não importe o serviço:

```sql
SELECT email_hash FROM supressoes_email_marketing WHERE liberada_em IS NULL;
-- hash do candidato: encode(sha256(convert_to(lower(btrim(:email)), 'UTF8')), 'hex')
```

O `normalizeEmail` faz `trim` e `toLowerCase`. Para e-mails ASCII, o `lower()` do PostgreSQL produz o mesmo resultado.

## 12. Frontend

**Árvore e estado:**
- `perfil/page.tsx` é dono só de `excluirAberto: boolean`.
- O `ExcluirContaDialog` (props `aberto`, `onFechar`) é dono de todo o resto, numa união discriminada:
  `carregando | erroCarregamento | bloqueado{bloqueios} | confirmar{inscricoesFuturas} | enviando | erroEnvio{mensagem} | concluida`.
- O texto digitado fica num estado local. `fraseCorreta = texto.trim() === FRASE` é derivado no render, sem Effect.
- A pré-checagem só roda quando o modal abre, com `AbortController` no cleanup. Não roda ao carregar o perfil.

**Fluxo:**
1. Abrir o modal e chamar `GET /usuarios/me/exclusao`.
2. Se houver bloqueio, mostrar a lista de mensagens e o botão "Entendi".
3. Se não houver, mostrar o aviso:
   - "Esta ação é definitiva e não pode ser desfeita."
   - "Seus dados de cadastro, login e preferências serão apagados."
   - "Mantemos o histórico de inscrições, pagamentos e aceites pelo prazo exigido por lei."
   - Se houver inscrições futuras: "Você tem N inscrições confirmadas em corridas futuras. Elas continuam válidas, e a retirada do kit é feita com documento. O comprovante deixará de aparecer no site."
   - Campo com o rótulo "Para confirmar, digite EXCLUIR MINHA CONTA".
   - Botões "Cancelar" e "Excluir conta" (vermelho sólido, habilitado só com a frase correta e fora do estado `enviando`).
4. `POST` com `{ confirmacao }`:
   - 409 volta para `bloqueado`;
   - 400 ou 500 vai para `erroEnvio`, mantendo o texto;
   - 200 vai para `concluida`: "Sua conta foi excluída." e o botão "Ir para o início".

   Fechar o estado `concluida` por qualquer caminho, inclusive Escape, chama o `logout()` do `AuthContext` (`contexts/AuthContext.tsx:172`), que limpa o cache local e navega para `/`.

**Acessibilidade:**
- `<dialog>` nativo com `showModal()`, `aria-labelledby` e `aria-describedby`.
- Escape fecha, exceto em `enviando`, em que o evento `cancel` é impedido.
- O foco inicial vai para o campo no estado `confirmar` e para o título nos demais. Ao fechar, o foco volta ao botão que abriu o modal.
- O campo tem `<label>` associado, `autoComplete="off"`, `spellCheck={false}` e `autoCapitalize="characters"`. O erro fica ligado por `aria-describedby` e usa `aria-invalid` só depois de uma tentativa de envio.
- Status e erros são anunciados em `aria-live="polite"`.

**Botão no perfil:**
- `type="button"` obrigatório, porque fica dentro do `<form>`. Contorno vermelho: `border border-red-200 text-red-600 hover:bg-red-50`, com o mesmo foco visível do Salvar.
- No desktop, o Salvar e o Excluir ficam lado a lado num contêiner `hidden sm:flex gap-2 flex-shrink-0`. O cabeçalho do card ganha `flex-wrap` para não estourar entre 640 e 760px.
- No mobile, o Excluir aparece abaixo do Salvar, com largura total.

**Mobile e estilo:**
- Modal `w-[calc(100%-2rem)] max-w-md`, conteúdo com `max-h-[85dvh] overflow-y-auto`, botões `flex-col-reverse sm:flex-row` e frase com `break-words`.
- Classes estáticas por lookup e a identidade visual do painel do atleta (`rounded-xl`).
- Textos sem travessão.

**Movimento e custo:**
- Sem animação nova. Se houver, só `opacity` com `motion-reduce:transition-none`, que custa apenas composite.
- O custo de render é desprezível: um modal e uma requisição sob demanda.

**Coexistência:** o mesmo arquivo `page.tsx` tem a alteração de "Remover foto" ainda não commitada. O Plan precisa partir do estado atual do arquivo.

## 13. Riscos

| ID | Risco | Tratamento |
|---|---|---|
| R1 | **Aceito pelo Pedro:** alguém com sessão aberta num aparelho de terceiro exclui a conta só digitando a frase | Mitigação parcial: o e-mail `CONTA_EXCLUIDA` (RN16) avisa o titular. Não há reversão |
| R2 | Um bloqueio preso (reembolso UNCERTAIN ou pedido AGUARDANDO_PAGAMENTO que nunca expira) impede a exclusão indefinidamente | A mensagem nomeia o item. O suporte resolve pela receita existente (memória "reembolso travado") |
| R3 | Corrida com um checkout em outra aba | §9: sem corrupção. A inscrição fica pendente na conta excluída e expira ou confirma |
| R4 | E-mails transacionais da corrida têm links para `/atleta/inscricoes/<id>`, que deixam de funcionar | Aceito: a informação está no próprio e-mail, e o kit é retirado com documento |
| R5 | Envio Meta em PROCESSING sai mesmo assim | Aceito: o consentimento valia no checkout e a janela é curta |
| R6 | Os scripts de `.email-campaigns` não aplicam a supressão (estão fora do git) | §11 e P1. Até o Pedro aplicar, a pessoa pode receber campanha pelo `inscricao.email` |
| R7 | Falha ao apagar arquivos no R2 | Dono durável no expurgo diário, com `arquivosUltimoErro` |
| R8 | A cópia de resguardo usada para outro fim | Sem UI, sem DELETE para o papel da aplicação, e uso operacional restrito à RN15(b), cuja finalidade é garantir a própria eliminação |
| R9 | A conta nova com o mesmo telefone não recebe consentimento operacional de WhatsApp automático | É consequência de a revogação ser soberana. Um consentimento explícito resolve. O WhatsApp está desligado hoje |
| R10 | Uma comprovação que ela enviou para outro atleta fica com `enviadoPorId` apontando para a conta excluída | Correto: o documento pertence ao outro atleta |

## 14. Testes

**Integração backend com banco real** (`npm run test:integration` e infraestrutura `test:docker:*`):
1. A exclusão feliz cobre RN10 por completo, a CHECK do banco, a `ContaExcluida` com `retencaoAte` correto, a auditoria sem dados pessoais e o `EmailJob CONTA_EXCLUIDA` único.
2. Depois da exclusão, a sessão antiga recebe 401 nas rotas autenticadas e o refresh também dá 401.
3. Frase inválida ("excluir minha conta", vazia, com texto extra): 400 e nada alterado.
4. Cada pendência da RN5 bloqueia com o código certo e não altera nada. Pedido RASCUNHO e comprovação já decidida não bloqueiam.
5. Último admin: 409 ULTIMO_ADMIN. Com outro admin ATIVO, a exclusão passa. Dois admins excluindo em `Promise.all`: exatamente um é excluído.
6. Inscrição CONFIRMADA em evento futuro continua CONFIRMADA, ligada a U, aparece na consulta da planilha e um REEMBOLSO_PROCESSADO posterior é enfileirado para `inscricao.email`.
7. **Volta com o mesmo e-mail e CPF:** o cadastro novo é permitido e não traz nenhuma inscrição, pedido, favorito, notificação, consentimento de WhatsApp ativo nem acesso de equipe.
8. **Reivindicação bloqueada:**
   - (a) inscrição CONFIRMADA sem dono com CPF e e-mail iguais é anexada a U na exclusão e não vai para a conta nova;
   - (b) inscrição sem dono criada antes e confirmada depois da exclusão não é reivindicada;
   - (c) inscrição com o mesmo CPF e outro e-mail, criada antes, não é reivindicada;
   - (d) inscrição de terceiro criada depois da exclusão é reivindicada normalmente.
9. **Supressão:**
   - os hashes do e-mail da conta e dos e-mails das inscrições estão em `carregarHashesSuprimidos`;
   - `liberarSupressaoEmailMarketing` tira o e-mail da supressão;
   - excluir de novo uma conta com e-mail já liberado volta a suprimir.
10. WhatsApp: consentimentos revogados com evento `EXCLUSAO_CONTA` e opt-out de MARKETING ativo. Depois disso, o `PUT /preferencias` com marketing ligado reativa.
11. Meta: PENDING e FAILED de U viram DEAD. Os de outra conta não mudam.
12. Acessos de equipe: AdminAccess e PresskitAccess REVOGADO, `ColaboradorPdvEvento` apagados, `ColaboradorPdv` e o histórico de vendas mantidos, `tipo = ATLETA` e `tipoAnterior` gravado.
13. Idempotência: duas requisições simultâneas da mesma sessão produzem uma `ContaExcluida`, um `EmailJob` e respostas 200 e 200 (ou 200 e 401).
14. O worker de e-mail pula um job cujo `to` é o sentinela (TICKET_RESPONDIDO depois da exclusão).
15. Arquivos, com o storage mockado na fronteira:
    - os comprovantes da inscrição de U são removidos e as linhas de `ComprovacaoMeiaArquivo` apagadas, mantendo a `ComprovacaoMeia`;
    - a comprovação que U enviou para outro atleta fica intacta;
    - uma falha de storage deixa `arquivosRemovidosEm` nulo e o sweep conclui depois.
16. Expurgo de `Sessao`: apaga só as que estão além de 190 dias pelos dois critérios.

**Frontend** (Vitest e Testing Library):
- o botão do perfil não envia o formulário;
- o modal mostra os bloqueios;
- "Excluir conta" fica desabilitado até a frase exata e durante o envio (clique repetido gera um único POST);
- Escape não fecha em `enviando`;
- 409 volta para os bloqueios;
- `concluida` chama `logout`;
- o foco volta ao botão de abrir.

**Manual:** teclado (Tab, Shift+Tab, Escape), larguras de 360, 640 e 768px sem rolagem horizontal, e leitor de tela anunciando os erros.

## 15. Critérios de aceitação

1. Com a frase exata e sem pendências, a conta fica com `status = EXCLUIDO` e os campos da RN10, a sessão cai na próxima requisição, e existem `ContaExcluida`, supressões, auditoria e o `EmailJob` de aviso.
2. Com uma pendência da RN5 ou a RN6, a exclusão é recusada com a mensagem do item e o banco não muda.
3. Inscrições, pedidos, pagamentos, aceites, `logs_auditoria` e sessões da conta continuam no banco, e as inscrições confirmadas em corridas futuras seguem válidas.
4. Um cadastro novo com o mesmo e-mail e CPF começa vazio, e nenhuma inscrição anterior à exclusão pode ser reivindicada por ele.
5. Nenhum e-mail é enviado ao sentinela, e o contrato da §11 está disponível para os scripts.
6. Avatar e arquivos de comprovante da pessoa saem do storage, com os registros de comprovação mantidos.
7. Sessões com mais de 190 dias pelos dois critérios são expurgadas diariamente.
8. A migration aplica no local com `db:deploy`, com grants e RLS nas duas tabelas novas e sem DELETE para o papel da aplicação.

## 16. Pontos a confirmar e pendências

**Fechados na aprovação (pela recomendação):**
- **C1. Trava do último ADMIN (RN6): mantida.** Conta só `tipo = ADMIN` com `status = ATIVO`. Não vale para DEV.
- **C2. Complemento da RN15(b): aplicado.** A cláusula em `regra()` bloqueia a reivindicação de inscrições com o mesmo CPF criadas antes da exclusão.
- **C3. Comprovação de meia:** `conselhoProfissional` e `numeroRegistroProfissional` ficam no registro, por serem a declaração que sustenta a meia concedida. Os arquivos são apagados.

**Pendências registradas:**
- **P1.** O Pedro aplica o contrato da §11 nos scripts de `BackEnd/.email-campaigns` e no `update-master-audience.ts`.
- **P2. Fechada pelo adendo A4.** O opt-in do cadastro é o fluxo explícito de consentimento de e-mail marketing que chama `liberarSupressaoEmailMarketing`.
- **P3 (segunda entrega).** Job de anonimização após `retencaoAte`. Ele transforma inscrições e pagamentos em agregado e anonimiza os campos em claro de `ContaExcluida`, mantendo `emailHash` e as supressões. Também define o bloqueio de acesso a dados de eventos passados.
- **P4.** Política de privacidade: citar a exclusão pelo perfil e os 6 meses dos registros de acesso (o Pedro já está fazendo).
- **P5.** Revisar a retenção de `BugReport`, `SolicitacaoSuporte`, `EmailJob.to` e do IP em `logs_auditoria` na segunda entrega.

**Recomendações separadas (fora do escopo):**
- O `newsletter` nasce `true` sem consentimento na tela, e o formulário do perfil envia esse campo em todo salvamento. Corrigir junto com o P2.
- A RN22 vale para todas as contas, não só para as excluídas. Se o Pedro preferir, pode virar uma tarefa separada sem afetar o resto da Spec.

## 16.1 Adendo (aprovado pelo Pedro em 10/12/2026, durante o Plan)

- **A1. Papel sem DELETE (RN12, §5, critério 8).** Os default privileges do dono das migrations dão DELETE a toda tabela nova. Por isso a migration faz `REVOKE DELETE` explícito em `contas_excluidas` e `supressoes_email_marketing`. O `db:verify-privileges` (`src/scripts/db/privilege-checks.ts`) ganha a lista `TABELAS_SEM_DELETE`, em que a presença de DELETE vira falha. Isso vale também para o `db:verify-privileges:production`.
- **A2. Lugar da trava RN17.** A trava contra envio ao sentinela fica em `enviar()` de `email.service.ts`, o único ponto que chama o Resend, e não no worker. Assim também cobre o `PEDIDO_CONFIRMADO_RESUMO`, cujo destinatário é recalculado do pedido na hora do envio. Continua sendo um lugar único.
- **A3. RN22 já implementada.** O `retencao-acesso.service.ts` (trabalho paralelo) já apaga `sessoes` com `expiresEm` ou `revokedAt` além de 190 dias e é chamado por `limparLogsAntigos`. É equivalente ao critério da RN22; o Plan só verifica.
- **A4. Opt-in do cadastro libera a supressão (RN14, fecha a P2).** O checkbox opcional de marketing no cadastro, desmarcado por padrão, conta como consentimento explícito. Marcado, ele chama `liberarSupressaoEmailMarketing` na mesma transação da criação da conta (e-mail e Google), com evidência `cadastro:<id>`. O `newsletter` salvo pelo perfil continua não liberando.

## 17. ADR sugerido: exclusão de conta por anonimização com cópia de resguardo

- **Contexto:** o art. 18 exige eliminação. Cascatas do schema apagariam evidências legais. A unicidade de e-mail e CPF bloquearia a volta da pessoa e as inscrições feitas por terceiros.
- **Decisão:** status `EXCLUIDO`, anonimização da linha da conta, retrato mínimo em `ContaExcluida` com `retencaoAte`, supressão de marketing por hash e bloqueio da reivindicação de dados anteriores.
- **Alternativas descartadas:**
  - desativar mantendo o cadastro: descumpre o art. 18 e trava o cadastro novo e os checkouts;
  - exclusão física: as cascatas apagam aceites e trocas;
  - carência antes de anonimizar: acrescenta estado e worker sem pedido do negócio.
- **Consequências:** a exclusão é irreversível. A cópia de resguardo precisa do job de expurgo da segunda entrega. Os scripts de campanha passam a depender da tabela de supressão.

## 18. Adendo técnico de execução (10/12/2026)

Desenho definido pelo Arquiteto após revisão independente da Etapa 2. Os ajustes abaixo tornam concretas as regras aprovadas e prevalecem sobre os trechos técnicos anteriores conflitantes. A ampliação de bloqueios RN5 está pendente de confirmação e não está autorizada por este adendo.

### RN14 e §9: serialização de preferências WhatsApp

Um consentimento explícito de uma conta ATIVA prevalece. O PUT /api/whatsapp/preferencias serializa com a exclusão pela trava da mesma conta. Sob a trava, relê status, authVersion e telefone no primário. Opt-outs e consentimentos das duas categorias são gravados na mesma transação. Uma sessão revogada recebe 401 e deixa a revogação intacta.

Se o PUT obtém a trava primeiro, a exclusão posterior revoga o que o PUT gravou. Se a exclusão conclui primeiro, a releitura do PUT devolve 401. O consentimento explícito de conta nova com o mesmo telefone continua permitido.

### RN15(a), RN12, RN13, RN18 e §8: colisões legadas

Se outra inscrição ativa da mesma conta no evento impedir o vínculo pelo índice (evento, usuário), preserve as duas inscrições e registre o ID da candidata em ContaExcluida.inscricoesEmResguardoIds. As candidatas tratadas em RN15(a), vinculadas ou registradas em resguardo, integram RN12 e RN13. A RN18 também abrange as registradas em resguardo enquanto permanecerem sem outro titular. RN15(b) continua impedindo a recuperação em conta nova.

Avalie as candidatas antes de criar ContaExcluida. Aplique os vínculos permitidos pelo índice, monte o conjunto efetivo para retenção, Meta e supressão e grave os IDs com colisão na cópia de resguardo na mesma transação. A lista de IDs é uma fotografia durável da exclusão, sem conceder acesso ou alterar os vínculos públicos das inscrições.
Complemento RN13: o fluxo autenticado POST /api/legal/aceites também serializa com a exclusão antes de conceder consentimento operacional de WhatsApp. O wrapper autenticado recebe id/authVersion e usa identityTransaction, lockAccount e assertAuthVersion antes de acceptCurrentTermsWithClient. Preservar o helper transacional do cadastro e o 401 de sessão revogada na rota. Nenhum consentimento de requisição autenticada antiga pode ser gravado depois da exclusão.
A9. Aviso respondível e descarte do sentinela (RN16/RN17). O aviso CONTA_EXCLUIDA direciona respostas para contapassos@gmail.com, o endereço público de contato da plataforma, via Reply-To. Em RN17, enviar() registra SKIP com o motivo e encerra sem chamar o Resend. O worker conclui o job em SENT com providerId nulo. Neste caso, SENT indica processamento concluído. SKIP é o resultado operacional no log.
### A10. Ampliação RN5 aprovada pelo Pedro em 10/12/2026

Na análise de reembolso/cancelamento em andamento e comprovante de meia em análise, incluir as candidatas de RN15(a) que serão tratadas como da conta na exclusão, inclusive as registradas em resguardo por colisão. GET e POST usam a mesma seleção. POST a calcula sob lock antes de qualquer vínculo. Este adendo fecha a confirmação pendente do A7 do Plan.
Esclarecimento técnico A10 (Arquiteto): os reembolsos em aberto incluem PaymentOperation ligada ao pagamento do pedido que contém uma candidata, mesmo com comprador diferente, além do pagamento direto da inscrição e da troca de kit. O serviço de reembolso usa o pagamento do pedido como fallback; PaymentOperation não tem inscrição-alvo estruturada. Usar relações pedido.inscricoes, não interpretar idempotencyKey. Uma operação parcial da cobrança compartilhada também pode bloquear; pedidos sem candidata ficam fora desta ampliação.
### A13. Mutações antigas de perfil e avatar (RN4/RN10/RN18)

As mutações autenticadas de perfil e avatar serializam com a exclusão pela trava da conta e pela versão da sessão. Após exclusão, requisições já autenticadas recebem 401 e não podem restaurar dados ou publicar avatar.

O upload usa reserva durável por chave UUID, criada sob a trava antes de escrever no R2. O upload multipart de uma parte ocorre fora das transações. A publicação exige nova trava, mesma versão ATIVO e reserva válida. Tentativa interrompida/rejeitada/ambígua permanece sob responsabilidade do expurgo. A limpeza da conta só marca arquivosRemovidosEm após resolver reservas e terminar a limpeza dos arquivos. Troca e remoção normais apagam somente a chave anterior exata, validada no prefixo da própria conta.

Garantia externa: depois de ListParts retornar 404 NoSuchUpload para o identificador multipart, nenhuma conclusão pendente desse identificador pode gravar objeto. Timeout isoladamente não é confirmação de cancelamento. Fonte técnica: https://developers.cloudflare.com/r2/api/s3/conditional-operations/#reconcile-an-ambiguous-completion . Homologação R2 real permanece distinta dos testes com fronteira mockada.

POST de exclusão também revalida a authVersion autenticada sob a trava no ramo ATIVO. O ramo EXCLUIDO permanece anterior à comparação para preservar a resposta idempotente concorrente aprovada.
A15. Precisão RN22/A3: aplica-se o critério aprovado de retenção por expiresEm OU revokedAt além de190dias. Ele não é matematicamente equivalente ao critério original com expiresEm E lastUsedAt. A3 define o comportamento executado; a alegação anterior de equivalência fica corrigida sem alteração do código de retenção. A limpeza RN18 registra a última tentativa e prioriza pendências inéditas e tentativas mais antigas, evitando repetir somente as contas ou reservas mais antigas que falham persistentemente.
A16. RN18/RN21: os limpadores de comprovantes de inscrições reembolsadas/canceladas preservam ComprovacaoMeia de titular EXCLUIDO e de inscrição sem titular cujo ID consta no resguardo. Removem somente os arquivos confirmados pelo storage; enviadoPorId não define titularidade. A exclusão e a mutação final do limpador compartilham trava de comprovação para reavaliar a proteção sem janela check-then-delete. Registros protegidos já sem arquivos não ocupam o lote. Metadados seguem preservados até o tratamento de retenção P3.
A17. Precisão §10: os efeitos externos pós-commit são disparados independentemente e não bloqueiam o envio do200/cookies. Uma conexão Redis sem resposta não pode prender a confirmação da exclusão nem impedir o início da limpeza. Cada efeito mantém tratamento de falha e dono durável já definido; a publicação na fila é eventual, não pré-condição da resposta HTTP.
### A18. Precisão §12: foco e conclusão sem nova dependência de rede

Guardar explicitamente o botão invocador e restaurar seu foco ao fechar; não depender de o navegador focar botões clicados. Foco no campo em confirmar e no título nas outras fases, com anúncio de envio/erros na região live. Resultado de transporte desconhecido não pode afirmar que nada mudou; essa afirmação vale apenas para HTTP500 com CONTA_EXCLUSAO_FALHOU. Só HTTP200 com excluida:true confirma a exclusão. Após confirmação, concluir uma vez com logout({sessaoJaEncerrada:true}), sem nova requisição necessária ao servidor; limpar estado/cache/refresh, invalidar fetchMe em voo inclusive JSON atrasado e navegar/. Fluxos de logout comuns permanecem com seu POST.
### A19. Navegação única após exclusão confirmada

- [ ] AuthProvider é único dono de push('/') após exclusão. No ramo logout({sessaoJaEncerrada:true}), publicar saindoAposExcluirConta no contexto na mesma atualização que limpa usuário/cache e então navegar/. AtletaLayout não renderiza filhos protegidos e suprime redirect/login enquanto sinal ativo. Limpar sinal ao estabelecer sessão válida e após confirmar saída da área /atleta via pathname, permitindo futura visita anônima normal. Logout comum/expiração/anônimo mantêm fluxo anterior.
- [ ] Teste AuthProvider+AtletaLayout+Dialog reais com pathname ainda/atleta/perfil e navegação/pendente: somente push('/'), nenhum/login e nenhumfilhoprotegido. Após saída confirmada, novo acesso anônimo/atleta volta a/login.
### A20. Confirmação estável com sessão já revogada

A exclusão possui ciclo transitório iniciado imediatamente antes do POST. Expiração concorrente sempre limpa a sessão real, mas durante esse ciclo não remove o diálogo nem disputa o destino de navegação. O diálogo pertence ao layout, fora da região protegida; nenhum conteúdo protegido é mantido quando a sessão cai ou a exclusão é confirmada. Sucesso confirma/limpa localmente sem navegar até o fechamento explícito; falha encerra o ciclo e devolve a guarda normal. Chamadas antigas e atualizações do perfil não podem estabelecer uma nova sessão. Fora da tentativa de exclusão, expiração e redirecionamentos mantêm comportamento normal.