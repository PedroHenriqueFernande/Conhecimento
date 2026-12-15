# GestãoNF - Nero Integração WAHA - Plano de Implementação

> **Para os agentes de execução:** usar `superpowers:subagent-driven-development` instalado no Claude. Executar as etapas abaixo com o Implementador e o Revisor do usuário. As caixas registram somente trabalho comprovado.

**Objetivo:** operar o WhatsApp do Nero por uma sessão WAHA no Docker local, preservando a Meta como integração legada selecionável e mantendo o fluxo atual de vínculo do cliente.

**Arquitetura:** adaptadores Meta e WAHA convergem na conexão de plataforma, inbox e outbox do GestãoNF. A aplicação distingue a identidade validada do remetente, o endereço do chat e o identificador externo da mensagem. PostgreSQL preserva autorização, auditoria e estado de envio, enquanto BullMQ alimenta o worker.

**Tecnologias:** Node.js 24, NestJS/Fastify, Drizzle/PostgreSQL 17, Redis/BullMQ, Docker Compose, WAHA GOWS, Vitest 5 e Playwright.

**Spec aprovada:** [[GestãoNF - Nero Integração WAHA - Spec]] — Pedro aprovou na conversa de 05/12/2026.  
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`.  
**Base aplicada:** Princípios de Engenharia e Engenharia Backend, pelo Arquiteto.  
**Estado:** plano criado em 05/12/2026; nenhuma etapa implementada. O pedido atual termina neste documento. Implementação depende de pedido próprio do usuário.

---

## Regras de execução e verificação

- Confirmar `git status --short`, `git diff --stat`, o diretório de trabalho e a ponta de `backend/database/drizzle/meta/_journal.json`. O último estado lido tinha `HEAD fee9a32`, migration `0060_finance_manual_entries` e alterações concorrentes de filtros de empresa. Preservar inclusive o trabalho em `frontend/src/features/nilo/NiloPage.tsx` e `.tmp-company-filters-*`. Sem commit, `git add`, stash, restore, reset ou troca de branch.
- A cada etapa, o Implementador entrega arquivos, comandos, evidência e desvios. O Revisor verifica conformidade e qualidade em uma passagem. Corrigir e revisar de novo nas mesmas threads antes de avançar. Lacunas que mudem requisitos retornam ao Arquiteto. Ao final, solicitar revisão integrada com as evidências acumuladas.
- Consultar `ArquivosMD/procedimento-padrao-testes.md`. Os arquivos novos de casos de teste e resultados deste plano são temporários. Preservar os testes, fixtures e configurações permanentes existentes. Compartilhar os artefatos da etapa com o Revisor enquanto necessários à verificação, depois remover só os itens temporários desta execução. Registrar achados e comandos executados antes da limpeza. Se a revisão final precisar repetir um teste já limpo, recriar apenas o caso necessário.
- Rodar testes de banco com `backend/tests/helpers/crm-test-env.ts`, `CRM_TEST_DATABASE_URL` apontando para PostgreSQL exclusivamente de teste e Redis próprio da execução. O helper cai em `DATABASE_URL` se a variável dedicada estiver ausente. Rejeitar esse fallback na suíte WAHA de teste. Os comandos partem da raiz do repositório. Usar PowerShell para preparar o ambiente.

Exemplo de isolamento, com portas escolhidas após conferir disponibilidade e sem reutilizar contêiner ou volumes preexistentes:

```powershell
docker ps --format '{{.Names}} {{.Ports}}'
Get-NetTCPConnection -State Listen -LocalPort 15439,16389,14030,13001,13002 -ErrorAction SilentlyContinue
```

Preparar `.tmp-nero-waha/compose.env` com parâmetros descartáveis de PostgreSQL, `POSTGRES_PORT=15439`, `REDIS_PORT=16389`, credencial de teste e `WHATSAPP_PROVIDER=OFF`. A renderização do Compose exige também `JWT_SECRET`; fornecer um segredo sintético exclusivo de teste com pelo menos 32 caracteres. Para os testes completos, definir `API_PORT=14030`, `WEB_PORT=13001`, `NERO_WAHA_DASHBOARD_PORT=13002`, `API_ORIGIN=http://127.0.0.1:14030`, `WEB_ORIGIN=http://127.0.0.1:13001`, `VITE_API_URL=http://127.0.0.1:14030` e `LOCAL_HTTPS_ENABLED=false`. Se uma porta estiver ocupada, escolher outra e atualizar os endereços correspondentes, sem parar serviços existentes.

Subir somente `postgres` e `redis` em projeto `gestaonf-nero-waha-test`. Antes dos testes, definir `CRM_TEST_DATABASE_URL` para a porta `15439` e `REDIS_URL` para `16389`, usando os valores desse arquivo. O teste deve falhar cedo se qualquer conexão apontar para o ambiente normal. Nunca exibir o URL com senha. A cada caso de integração, o helper cria e remove apenas o banco temporário de nome `gestaonf_<prefixo>_<12hex>`.

```powershell
docker compose -p gestaonf-nero-waha-test --env-file .tmp-nero-waha/compose.env up -d --wait postgres redis
npm run backend:typecheck
npm run db:typecheck
npm run db:check
```

Esperado: serviços de teste disponíveis em portas exclusivas, verificações com código de saída zero. O diretório temporário contém só itens próprios da execução. Nenhum desses comandos substitui a prova de homologação.

## Mapa de implementação e critérios

| Etapa | Responsabilidade e arquivos principais | Spec |
|---|---|---|
| 1 | Seleção e identidade da conexão, migration, HTTP de vínculo e preparação de corte. `backend/src/whatsapp/whatsapp-config.ts`, `whatsapp-connection.service.ts`, `whatsapp-link.service.ts`, `backend/database/src/schema.ts`, `backend/scripts/whatsapp-cutover.ts`. | A2, A7 |
| 2 | Adaptador HTTP WAHA, recebimento autenticado, identidade e fila. `waha.client.ts`, `waha-webhook.controller.ts`, `waha-webhook.ts`, `waha-identity.service.ts`, `whatsapp-ingress.service.ts`. | A2, A3, A5 |
| 3 | Envio, ACK, leases, falhas e reconciliação. `whatsapp-send.service.ts`, `waha-delivery.service.ts`, `whatsapp-outbound.service.ts`, `backend/src/jobs/outbox-dispatcher.service.ts`, `nero-retention.service.ts`. | A5, A7 |
| 4 | Seleção de empresa e comandos vinculados à proposta. `assistant/actions/waha-action-command.ts`, `nilo.service.ts`, `action-summary.ts`, `action.service.ts`, `company-selection.ts`. | A4 |
| 5 | Mídia autorizada e staging de relatórios. `whatsapp-media.service.ts`, `assistant/documents/waha-pdf-staging.service.ts`, `document-delivery.ts`, áudio, anexos e worker de manutenção. | A6 |
| 6 | Compose, operação, regressão e homologação. `compose.yaml`, `compose.waha.yaml`, `.env.example`, `docs/operations/nero-whatsapp-waha.md`. | A1–A8 |
| 7 | Decisão por enquete e resposta digitada no WAHA. `waha.client.ts`, `waha-webhook.ts`, `waha-delivery.service.ts`, `whatsapp-outbound.service.ts`, `waha-action-command.ts`, `action.service.ts`, `nilo.service.ts`, `prompt.ts`, migration `0067`. | A4, A5 |

Os nomes de arquivo abreviados da tabela são relativos a `backend/src/whatsapp/` ou a `backend/src/assistant/` conforme o domínio indicado. Os caminhos completos constam em cada etapa. A ordem é sequencial: cada etapa só começa após aprovação da anterior pelo Revisor. As referências numéricas de migrations devem ser reconfirmadas contra o journal; nunca substituir uma migration concorrente.

## Etapa 1 — Conexão explícita e preservação da Meta

### Tarefa 1.1 — Expandir o banco e definir seleção de provedor

**Arquivos:** criar `backend/src/whatsapp/whatsapp-config.ts`, `backend/src/whatsapp/whatsapp-connection.service.ts` e a migration gerada `backend/database/drizzle/0061_whatsapp_waha_transport.sql` com snapshot e journal correspondentes, se `0060` ainda for a ponta. Modificar `backend/database/src/schema.ts`, `backend/src/whatsapp/whatsapp.module.ts` e `backend/src/whatsapp/whatsapp-link.service.ts`. Teste temporário `backend/tests/.tmp-nero-waha/connection.test.ts`.

- [ ] **Caracterizar a migração.** Aplicar as migrations até a versão antiga num banco de teste, criar conexão Meta e vínculo, desafio e saída com valores conhecidos e aplicar a expansão. Afirmar que os IDs, `phoneNumberId`, vínculo e referência de saída permanecem iguais e que a conexão ficou `META`. Criar em seguida uma conexão WAHA sem dados Meta. Testar rejeição de segunda conexão ativa no mesmo ambiente e de provedor/colunas incompatíveis.
- [ ] **Rodar o teste antes da alteração.** `npm run backend:test -- tests/.tmp-nero-waha/connection.test.ts` deve falhar na ausência de configuração ou colunas WAHA. Usar o helper explícito `../helpers/crm-test-env.js`.
- [ ] **Gerar e revisar a expansão.** Adicionar provedor `META | WAHA` com default `META`; preservar os registros atuais e tornar os campos exclusivamente Meta obrigatórios por `CHECK` para Meta. WAHA exige `waha_session`, `waha_account_id` e `display_phone_number`, e deixa os campos Meta nulos. Separar a configuração de tráfego da saúde da sessão. Usar `activation_id UUID` anulável como identificador da ativação, com `activated_at` e índice único parcial por ambiente para `ownership='PLATFORM' AND activation_id IS NOT NULL`. O schema conserva a unicidade Meta por ambiente/número e dá unicidade WAHA por ambiente/sessão/conta. Guardar em inbox e saída `activation_id` e `chat_id` opcionais para legado histórico. Guardar o horário original da entrada em `provider_occurred_at`. Ampliar IDs de mensagem para 256 caracteres, com o mesmo limite no contrato de entrada. Campos novos anuláveis permitem expandir antes do corte sem reatribuir FKs.

```sql
CREATE UNIQUE INDEX whatsapp_connections_platform_activation_uq
ON whatsapp_connections (environment)
WHERE ownership = 'PLATFORM' AND activation_id IS NOT NULL;
```

  `npm run db:generate -- --name whatsapp_waha_transport` gera a migration e seus metadados. Conferir que o diff contém apenas a expansão desta etapa. Se outra migration entrar durante a execução, usar o próximo índice livre e ajustar a referência no relatório. `npm run db:check` deve passar. O banco principal não pode receber migração de teste.
- [ ] **Implementar seleção efetiva.** Leitor único, com união discriminada, executado igualmente em API e worker após carregar dotenv. `WHATSAPP_PROVIDER=OFF` ou ausente não consulta nem chama provedor. Valor não reconhecido ou configuração incompleta do provedor explicitamente escolhido falha com erro sanitizado. Em `META`, ler e validar os `META_*` existentes e preservar `META_WHATSAPP_ENABLED` como interruptor legado, com configuração operacional documentada em `true`. Em `WAHA`, exigir `NERO_WAHA_BASE_URL`, `NERO_WAHA_SESSION`, `NERO_WAHA_ACCOUNT_ID`, `NERO_WAHA_DISPLAY_PHONE_NUMBER`, `NERO_WAHA_API_KEY` e `NERO_WAHA_WEBHOOK_SECRET`. Nenhum código ou frontend recebe o segredo. `WhatsAppConnectionService.active()` exige coincidência do provedor, ambiente, identidade configurada e `activation_id` persistida. Nenhum caminho cria ou ativa uma conexão como efeito colateral de consultar status.

```ts
export function parseWhatsAppProvider(raw: string | undefined) {
  const value = raw?.trim() || 'OFF';
  if (value === 'OFF' || value === 'META' || value === 'WAHA') return value;
  throw new Error('WHATSAPP_PROVIDER inválido');
}
```

- [ ] **Revalidar vínculo pelo registro correto.** `WhatsAppLinkService` usa `active()` para criar, consultar, confirmar e revogar desafios. No `confirm`, consultar a conexão ativa e aceitar somente desafio da ativação vigente e mesma empresa/usuário. Em `createChallenge`, conservar `randomBytes(18).toString('base64url')`, hash, validade de dez minutos, frase, `wa.me` e retorno atuais. Na migração, o vínculo legado continua associado à Meta. Não copiar para WAHA. `undelivered` retorna somente mensagens `FAILED` confirmadas do escopo autorizado, sem revelar outra empresa ou um evento de entrega incerta.
- [ ] **Reexecutar.** `npm run backend:test -- tests/.tmp-nero-waha/connection.test.ts`, `npm run backend:typecheck`, `npm run db:typecheck`. Esperado: casos acima verdes e `OFF` sem atividade mesmo com credenciais de ambos os provedores.

### Contratos adicionais obrigatórios da expansão da Tarefa 1.1

- [ ] **Representar remetente ainda não resolvido.** Tornar somente `whatsapp_inbox_events.sender_id` anulável e adicionar `sender_resolution` com `PENDING | RESOLVED | UNRESOLVED`. O default é `RESOLVED` para compatibilidade Meta; backfill preserva os IDs atuais e marca os eventos antigos como resolvidos. Constraint: `(sender_resolution = 'RESOLVED') = (sender_id IS NOT NULL)`. `whatsapp_links.sender_id` e `whatsapp_outbound_messages.recipient_id` continuam obrigatórios. WAHA ingressa com `PENDING`, `senderId:null` e `chatId` obrigatório. Resolução comprovada muda atomicamente para `RESOLVED`; falha transitória mantém `PENDING` dentro do prazo; falta definitiva ou conflito muda para `UNRESOLVED` e encerra o processamento sem entrar no Nero.
- [ ] **Persistir geração nos agregados que podem autorizar efeitos.** Além da conexão, adicionar snapshot `activation_id` em `whatsapp_link_challenges`, `whatsapp_inbox_events`, `whatsapp_outbound_messages`, `whatsapp_status_events` e `nero_conversations`. Histórico existente fica com snapshot nulo, sem autoridade retroativa. O snapshot é um UUID de versão, sem FK para o campo mutável da conexão. `assistant_actions` herda a geração de `conversation_id → nero_conversations`; ações históricas sem conversa não autorizam comandos. Tentativas herdam de `outbound_message_id`; staging guarda snapshot próprio. Outbox dos tópicos WhatsApp carrega geração no payload e a confere com o agregado. Vínculos de usuário/empresa e consentimentos ficam sem geração para continuar válidos no retorno ao mesmo provedor. Nenhum consumidor aceita item antigo só porque o `connectionId` voltou a ser ativo.

### Tarefa 1.2 — Tornar o corte uma operação explícita de banco

**Arquivos:** criar `backend/scripts/whatsapp-cutover.ts`. Modificar `backend/src/whatsapp/whatsapp-connection.service.ts`. Teste temporário `backend/tests/.tmp-nero-waha/cutover.test.ts`.

- [ ] **Provar o estado desejado antes de alterar a ativação.** Cobrir primeira ativação, rejeição de execução com envio em curso, mudança Meta → WAHA e retorno WAHA → Meta. Afirmar que entradas/saídas antigas, desafios e propostas pendentes perdem capacidade de executar, e que vínculos válidos da Meta voltam a ser encontrados quando Meta retorna.
- [ ] **Implementar comando com preflight.** `status` somente lê ambiente, provedor ativo, contagem de pendências e contagem em `SENDING`. `activate --provider WAHA|META|OFF` exige `--expected-current WAHA|META|OFF` e `--apply`. Exigir alvo `DATABASE_URL` explicitamente informado pelo operador. O roteiro requer API e worker antigos parados. Bloquear com advisory lock transacional por ambiente e abortar se o provedor atual divergir ou houver um `SENDING` sem desfecho. O comando não chama a API do WAHA para pareamento ou controle.
- [ ] **Encerrar uma ativação sem reatribuir dados.** No mesmo commit, fechar outbox e saídas ainda não despachadas da conexão anterior com motivo `PROVIDER_DEACTIVATED`, marcar entradas pendentes como encerradas, cancelar desafios pendentes e invalidar propostas aguardando confirmação por conversas ligadas à conexão. Limpar a marca ativa anterior, conservar suas FKs e criar uma nova `activation_id` no alvo com horário do banco. Usar a identidade única do alvo para recuperar a conexão original em um retorno. Aplicação de `OFF` desativa o vínculo operacional sem apagar registros. Os consumidores comparam a geração em cada efeito, inclusive retries que sobreviveram ao corte. A etapa 3 completa o fechamento de tentativas WAHA e a etapa 5 limpa bytes dos cancelamentos.
- [ ] **Fechar conversas da ativação anterior.** Modificar também `backend/src/assistant/conversation.service.ts` para filtrar/criar conversas pela geração vigente. No corte, encerrar conversas abertas com `closed_reason='TRANSPORT_SWITCH'`, acrescentando esse valor à constraint de motivo. Na primeira ativação com pendências Meta sem geração, exigir `--legacy-connection-id <UUID>` para identificar explicitamente a origem a drenar ou encerrar. Não carimbar geração nova em itens antigos. Retorno à Meta encontra os vínculos válidos e abre conversa nova. Testar a reintrodução de um job de uma geração anterior após reativar o mesmo `connectionId`: nenhum efeito pode ocorrer.
- [ ] **Rodar `npm run backend:test -- tests/.tmp-nero-waha/connection.test.ts tests/.tmp-nero-waha/cutover.test.ts`.** Esperado: corte atômico e retorno sem mudança de `connectionId` original. Demonstrar `npm exec --workspace backend -- tsx scripts/whatsapp-cutover.ts status` no banco de teste. Nenhuma operação de corte no ambiente normal durante a validação.

## Etapa 2 — Webhook WAHA, sessão e remetente

### Tarefa 2.1 — Separar autenticação, normalização e persistência

**Arquivos:** criar `backend/src/whatsapp/waha-webhook.ts`, `backend/src/whatsapp/waha-webhook.controller.ts` e `backend/src/whatsapp/waha.client.ts`. Modificar `backend/src/whatsapp/whatsapp.module.ts`, `backend/src/whatsapp/meta-webhook.controller.ts`, `backend/src/whatsapp/whatsapp-ingress.service.ts`, `backend/src/whatsapp/whatsapp.schemas.ts` e `backend/src/main.ts`. Testes temporários `backend/tests/.tmp-nero-waha/webhook.test.ts` e `backend/tests/.tmp-nero-waha/waha-stub.ts`.

- [ ] **Criar testes de contrato com Fastify real.** Usar `createHttpApp` com o mesmo plugin raw-body do bootstrap. Assinar JSON com espaços e UTF-8, enviar os mesmos bytes e exigir sucesso. Alterar um byte mantendo o HMAC e exigir `401`, sem linhas no banco. Exercitar header inválido, rota inativa, sessão ou conta errada, tamanho máximo, histórico anterior à ativação, `fromMe`, grupos, `@broadcast`, `@newsletter` e ACK próprio. Usar dois envelopes com a mesma mensagem e afirmar uma linha de inbox e uma linha de outbox. Manter caso Meta de verificação `GET` e POST assinado.
- [ ] **Limitar e verificar os bytes da rota WAHA.** Configurar raw-body como `Buffer` por `encoding: false`, com `rawBody: true` só nas rotas marcadas. Adequar Meta a ler o `Buffer` preservando o protocolo. Registrar a configuração de transporte específica antes de inicializar as rotas, com `onRoute` para `POST /integrations/whatsapp/waha/webhook` e `bodyLimit` de 256 KiB. Verificar a assinatura antes de interpretar o evento no domínio. Nunca reconstruir JSON para calcular HMAC WAHA.

```ts
export function hasValidWahaHmac(
  body: Buffer | undefined, signature: string | undefined,
  algorithm: string | undefined, secret: string,
) {
  if (!body || algorithm?.toLowerCase() !== 'sha512' ||
      !signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac('sha512', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
```

- [ ] **Normalizar por evento.** Validar `session`, `engine=GOWS`, `me.id` quando exigido pelo tipo, sessão/conta e `activation_id`. Eventos sem identidade suficiente para autorizar um turno são recusados ou ignorados conforme tipo. `session.status` de sessão autorizada pode sinalizar indisponibilidade sem `me.id`, mas só uma consulta autenticada que confirme conta e `WORKING` habilita envios. `message` aceita somente chat direto `@c.us` ou `@lid`, mensagem recebida `fromMe === false`, timestamp original válido posterior à ativação e ID opaco não vazio de até 256 caracteres. `message.ack` é tratado em outro ramo e exige evidência de saída do próprio número. Assinatura cobre o corpo, não o timestamp do header. Normalizar `payload.timestamp` em segundos e timestamps de estado em milissegundos segundo o contrato de cada evento. Filtro de replay pelo marco persistido e deduplicação por `(connection_id, provider_message_id)`. Ignorar `message.any`, atualizações, históricos e excertos citados como origem de operação. Persistir só campos tipados necessários, sem `_data`, base64 ou QR.
- [ ] **Persistir em transação.** `WhatsAppIngressService.persistIncoming(connectionId, activationId, event)` revalida a geração, insere a entrada com `ON CONFLICT` e cria outbox somente se inseriu. `persistAck(connectionId, activationId, ack)` guarda evidência sem criar turno. A rota devolve `2xx` apenas depois de `commit` ou ao ignorar evento autenticado de forma deliberada. Falha transitória de banco devolve `5xx`, inválidos devolvem `4xx` sanitizado. Meta usa seu parser atual e a mesma identificação de conexão ativa. O stub só aceita loopback e chave sintética no teste, com respostas determinísticas e contador de chamadas.
- [ ] **Validar a etapa.** `npm run backend:test -- tests/.tmp-nero-waha/webhook.test.ts` deve falhar antes dos handlers e passar depois, inclusive para `413` e bytes UTF-8 preservados. Documento de contrato: [Eventos WAHA](https://waha.devlike.pro/docs/how-to/events/) e [Recebimento WAHA](https://waha.devlike.pro/docs/how-to/receive-messages/).

### Tarefa 2.2 — Resolver identidade antes de vínculo, rajada e autorização

**Arquivos:** criar `backend/src/whatsapp/waha-identity.service.ts`. Modificar `backend/database/src/schema.ts`, `backend/src/whatsapp/waha.client.ts`, `backend/src/whatsapp/whatsapp-link.service.ts`, `backend/src/whatsapp/whatsapp.module.ts`, `backend/src/jobs/whatsapp-workers.service.ts` e `backend/src/assistant/nilo.service.ts`. Teste temporário `backend/tests/.tmp-nero-waha/identity.test.ts`.

- [ ] **Cobrir as identidades do contrato.** Simular o mesmo número recebido como `5521999991234@c.us` e como `84300000000001@lid`. O stub devolve o mapeamento para aquele par. Afirmar candidato e vínculo únicos, exibição de telefone correto e resposta ao chat de entrada. Outros casos: mapeamento nulo/rejeitado, dois LIDs conflitantes, QR anterior após regeneração, confirmação após expiração, confirmação por empresa/usuário incorreto, revogação em uma empresa mantendo a outra. Os números de exemplo são dados sintéticos de fixture, nunca alvos para envio real.
- [ ] **Resolver em worker antes de chamar o Nero.** Enfileirar WAHA com `chatId` original e `senderId` nulo até resolução. Manter o contrato `senderId` preenchido em dados Meta e em WAHA processável. No worker, `resolveInboxSender(inboxEventId)` verifica sessão e geração, valida dígitos de `@c.us` como telefone internacional ou consulta `GET /api/{session}/lids/{lid}` via base configurada e chave da sessão. `pn:null`, conflito ou histórico de alias revogado não autorizam acesso. Uma falha transitória permite retry dentro do prazo da inbox. Usar associação de alias comprovada vinculada ao `(connectionId, linkId)`, com unicidade ativa por alias. Antes da confirmação, a prova do candidato permanece no desafio, com telefone e chat declarado pelo evento autenticado. Não criar um alias ativo a partir de candidato sem confirmação. Aplicar consistência de alias e vínculo dentro da transação de confirmação. A forma canônica para `senderId` são dígitos verificados e `phoneE164` carrega `+` seguido dos dígitos.
- [ ] **Separar a rota de resposta da identidade de negócio.** `NiloService` agrupa e mantém lock pelo `(connectionId, senderId)` canônico. Ao preparar saída, usa `recipientId` canônico para autorização e `chatId` persistido da entrada como endereço WAHA. Na saída de informação genérica anterior ao vínculo, permitir apenas a resposta pública já prevista ao chat assinado da entrada, sem dados da empresa e sem ferramentas. Revalidar vínculo, empresa e chat na entrega de conteúdo restrito. Sem mapear código de vínculo por nome de perfil ou telefone vindo do texto.
- [ ] **Impedir entrada não resolvida no domínio.** Definir `isResolvedInboxEvent` como type guard que exige `sender_resolution='RESOLVED'` e `senderId` não nulo antes do lock e da chamada ao Nero. `collectBurst` filtra somente resolvidos da mesma geração. A resolução atualiza a inbox sob condição de geração e estado. Um evento nulo injetado diretamente no worker também deve ser rejeitado. Quando não há identidade comprovada, terminar sem resposta nesta versão; não enfraquecer o contrato obrigatório de destinatário para enviar orientação pública. Isso não impede a resposta de vínculo a remetente resolvido ainda não associado a um usuário.
- [ ] **Executar `npm run backend:test -- tests/.tmp-nero-waha/identity.test.ts tests/.tmp-nero-waha/webhook.test.ts`.** Esperado: os aliases convergem somente com prova, rotas antigas mantêm o contrato, e nenhum LID desconhecido executa o Nero. A aprovação de contrato simulado não substitui a comprovação da correspondência para contato não salvo durante homologação. [API de LIDs do WAHA](https://waha.devlike.pro/docs/how-to/contacts/#api---lids).

## Etapa 3 — Envio durável e reconciliação

### Tarefa 3.1 — Separar despacho WAHA e preservar comportamento Meta

**Arquivos:** criar `backend/src/whatsapp/waha-delivery.service.ts` e `backend/src/whatsapp/whatsapp-delivery.types.ts`. Modificar `backend/src/whatsapp/waha.client.ts`, `backend/src/whatsapp/whatsapp-send.service.ts`, `backend/src/whatsapp/whatsapp-outbound.service.ts`, `backend/src/whatsapp/whatsapp.module.ts` e `backend/database/src/schema.ts`. Incluir expansão complementar `0062_whatsapp_waha_delivery` se for a próxima migration livre. Teste temporário `backend/tests/.tmp-nero-waha/delivery.test.ts`.

- [ ] **Reproduzir a corrida e a falha ambígua.** Fazer duas chamadas concorrentes a `process` para a mesma saída e um stub HTTP que confirma recepção, mas interrompe a resposta. Contar uma chamada externa nos dois casos. Caso separado com indisponibilidade verificada antes de despachar não pode criar tentativa. No caminho Meta, manter o teste de classificação dos erros legados.
- [ ] **Fixar o contrato de resultado sem expor payloads.**

```ts
export type DispatchResult =
  | { kind: 'ACCEPTED'; providerMessageId: string }
  | { kind: 'REJECTED'; code: string; retryable: boolean }
  | { kind: 'AMBIGUOUS'; code: 'WAHA_DELIVERY_UNCONFIRMED' };
```

  O adaptador WAHA chama `POST /api/sendText` e, na etapa 5, `POST /api/sendFile`. Usar `X-Api-Key`, timeout máximo de 30 segundos, `redirect:'error'`, validação do ID retornado e erro sanitizado. Validar sessão pelo `GET /api/sessions/{session}` de origem fixa, exigir conta esperada e `WORKING` antes de enviar. Sessão indisponível, erro de configuração ou erro local antes do POST são estados sem tentativa externa. Status HTTP sozinho não comprova ausência de aceitação. Só permitir `REJECTED` para rejeição inequívoca documentada/validada no contrato. Timeout, conexão rompida após despacho, resposta ilegível/sem ID e `5xx` são `AMBIGUOUS`. Manter o despachante Meta no seu ramo e preservar sua classificação existente.
- [ ] **Adquirir a tentativa no banco e separar chamada do commit.** Para WAHA, em transação, validar geração e `canSend`, mudar somente `QUEUED → SENDING` e inserir `whatsapp_send_attempts` com identificador de dono e horário de início. Um `SENDING` nunca é reclamado para outro POST. Fazer HTTP fora da transação. No desfecho, atualizar somente se a tentativa ainda corresponder à saída e ao dono. `ACCEPTED` grava ID e `SENT`; `REJECTED` terminal grava `FAILED`; retentativa comprovadamente segura volta a `QUEUED` dentro do prazo e limite atuais. `AMBIGUOUS` deixa a tentativa para reconciliação. Preservar a tentativa se a chamada foi iniciada e houve revogação ou erro no commit. Trabalho não despachado pode terminar em `CANCELED` quando permissão ou conexão deixam de valer. Adicionar `UNKNOWN` ao `CHECK` de saída.
- [ ] **Executar `npm run backend:test -- tests/.tmp-nero-waha/delivery.test.ts` e `npm run db:check`.** Esperado: uma tentativa despachada por claim, sem reenvio ambíguo e sem mudança no caminho de falha da Meta.

### Tarefa 3.2 — Aplicar ACK, concluir pendências e retomar a fila

**Arquivos:** modificar `backend/src/whatsapp/whatsapp-ingress.service.ts`, `backend/src/whatsapp/waha-delivery.service.ts`, `backend/src/jobs/whatsapp-workers.service.ts`, `backend/src/jobs/outbox-dispatcher.service.ts`, `backend/src/jobs/outbox-stale.ts`, `backend/src/assistant/nero-retention.service.ts`. Teste temporário `backend/tests/.tmp-nero-waha/reconciliation.test.ts`.

- [ ] **Provar ordem e falhas em banco e fila isolados.** Emitir ACK `READ` antes de a resposta HTTP registrar ID, depois `SERVER` e `ERROR`. Repetir ACK e disparar entrega/ACK concorrentes. Afirmar `READ`, timestamps preservados e ausência de novo turno. Criar tentativa interrompida, avançar relógio de teste para cinco minutos e afirmar `UNKNOWN`, outbox fechada, dependências encerradas e nenhum novo POST. Retomar sessão dentro do prazo com permissão ativa e testar revogação enquanto a sessão está fora do ar.
- [ ] **Serializar a correlação.** Persistência de ACK e gravação do ID de resposta usam advisory lock transacional pela mesma chave `(connectionId, providerMessageId)` antes de aplicar evidências. Nenhum lock atravessa HTTP. Guardar ACK autenticado mesmo quando a saída ainda não tiver ID registrado. `SERVER=1 → SENT`, `DEVICE=2 → DELIVERED`, `READ=3/PLAYED=4 → READ`, `PENDING=0` sem avanço e `ERROR=-1` só altera falha quando compatível com evidência anterior. Usar progressão monotônica para `SENT < DELIVERED < READ`. Correlação por ID externo e conexão, jamais por texto ou janela temporal. `UNKNOWN` pode receber correção tardia se esse vínculo inequívoco já existir ou for comprovado pela evidência da mesma tentativa.
- [ ] **Concluir reconciliação durável.** Usar o dispatcher do worker para varrer WAHA `SENDING` com início vencido. No mesmo commit, `SENDING → UNKNOWN`, fechar outbox, registrar `WAHA_DELIVERY_UNCONFIRMED` e finalizar as dependências de uma saída incerta sem enviar arquivos separados. A rotina genérica de publicação não pode converter `SENDING` WAHA em `FAILED` só porque o BullMQ perdeu ou esgotou o job. Garantir que rows nativas desativadas sejam encerradas pela operação de corte, sem redirecionamento. Incluir `UNKNOWN` entre estados elegíveis para redação em 30 dias. O endpoint de não entregues continua exibindo apenas falhas comprovadas.
- [ ] **Conter indisponibilidade.** Se sessão WAHA não estiver operacional antes do POST, manter a saída `QUEUED`. Adiar o job sem gastar tentativas de envio, com espera de 15 segundos e um prazo máximo de uma hora desde o enfileiramento. O consumidor recebe o token do BullMQ, usa `job.moveToDelayed(nextAt, token)` e lança `DelayedError` para não completar o job. Recusar se o prazo da saída, da proposta de ação, do desafio ou do documento vencer antes. O mesmo limite de idade impede responder a uma entrada WAHA velha após queda longa. A retomada exige sessão/conta, geração e autorizações atuais. Registrar backlog, idade, sessão indisponível e `UNKNOWN` com códigos e IDs internos, sem corpo, chat, segredo ou URL.
- [ ] **Executar `npm run backend:test -- tests/.tmp-nero-waha/delivery.test.ts tests/.tmp-nero-waha/reconciliation.test.ts` e `npm run backend:typecheck`.** Esperado: cenários de envio em disputa, recuperação e ACK antecipado resolvidos, sem job indevidamente pendente e sem duplicar efeitos.

## Etapa 4 — Escolhas e controles do Nero por texto

### Tarefa 4.1 — Identificar escolhas e propostas sem depender de botões

**Arquivos:** criar `backend/src/assistant/actions/waha-action-command.ts`. Modificar `backend/src/assistant/actions/action-summary.ts`, `backend/src/assistant/actions/action.service.ts`, `backend/src/assistant/nilo.service.ts`, `backend/src/assistant/company-selection.ts`, `backend/src/whatsapp/waha-webhook.ts`, `backend/src/whatsapp/whatsapp-outbound.service.ts`, `backend/database/src/schema.ts` e migration `0063_nero_waha_action_controls` se for o próximo índice. Teste temporário `backend/tests/.tmp-nero-waha/action-controls.test.ts`.

- [ ] **Cobrir confirmação sem ambiguidade.** Fixar relógio, criar duas empresas e duas propostas sucessivas. Exercitar `CONFIRMAR`, `CORRIGIR`, `CANCELAR` com referência válida, código anterior e de outra sessão/empresa, comentário com referência no meio, texto citado, legenda, transcrição, `sim` e confirmação em rajada. Testar permissão retirada antes do comando, repetição concorrente e commit de proposta com resultado de conexão incerto. Verificar que o usuário Meta conserva o botão e o tratamento legado de texto.
- [ ] **Definir referência e parser exatos.** Gerar dez caracteres independentes com `randomInt(32)` do alfabeto abaixo. Parser ancorado, ASCII para o código, comparação em maiúsculas e tolerância a espaços externos. Processar somente o corpo original de texto direto autenticado, sem atuar por texto citado, legenda ou transcrição. Tratar verbos de controle sem referência como recusa segura quando há proposta; desabilitar o ramo `CONFIRM_TEXT`/`CANCEL_TEXT` legado para WAHA. A entrada WAHA persiste somente hash e verbo para comando válido, com forma de histórico sem código, e nunca oferece esse controle ao modelo.

```ts
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newWahaActionReference = () =>
  Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const COMMAND = /^(CONFIRMAR|CORRIGIR|CANCELAR)[ \t]+([0-9ABCDEFGHJKMNPQRSTVWXYZ]{10})$/i;
```

- [ ] **Associar proposta à sua saída.** No commit que registra a resposta WAHA, registrar o hash em `assistant_actions.confirmationTokenHash` por atualização condicional da proposta pendente e ainda válida. Criar índice único parcial para hashes não nulos. Em colisão apenas desse índice, repetir a transação com outro código dentro de limite explícito de cinco gerações. `whatsapp_outbound_messages.assistant_action_id` aponta para a proposta, e a outbox registra a mesma referência interna. A mensagem em texto contém resumo, referência e os três comandos. Gravar em `nero_messages` e `assistant_runs` somente resumo sem código, com texto de ajuda WAHA sem “Toque”. `hasProposalReply` verifica a associação ação/saída/outbox para o WAHA e conserva a verificação de botões em registros Meta existentes. Mantém-se o vínculo entre commit do turno, saída e término da inbox.
- [ ] **Reutilizar a execução transacional.** Resolver o hash para uma ação da conversa, empresa, usuário e ativação correspondentes. Confirmar pelo `ActionService.confirm`, verificando estado/TTL/versões sob lock. Corrigir e cancelar também exigem estado `AWAITING_CONFIRMATION` e expiração futura, com atualização condicional. Corrigir invalida a anterior antes de chamar o modelo para a próxima. A referência anterior continua sem efeito mesmo após abrir outro assunto. Copy WAHA de retry usa o comando exibido, sem pedir um botão.
- [ ] **Conservar a unicidade histórica na retenção.** Modificar `backend/src/assistant/nero-retention.service.ts` para preservar `confirmationTokenHash` enquanto existir a linha da ação, mesmo após limpar argumentos e resumo. Testar reaproveitamento do hash de uma ação expirada e já redigida: o índice deve recusar. Manter essa regra sem conservar o código em claro.
- [ ] **Preservar significado da lista de empresas.** Para WAHA, `companyQuestion` gera lista numerada em texto. Persistir na conversa as posições e `companyLinkId` apresentados na saída daquela revisão. Resolver posição contra o snapshot, revalidar elegibilidade ao selecionar e recusar opção obsoleta. Nunca recalcular uma posição para outra empresa depois de mudança na lista. Distinguir escolha de empresa de comando e de continuação de assunto. Meta preserva seus formatos atuais.
- [ ] **Executar `npm run backend:test -- tests/.tmp-nero-waha/action-controls.test.ts tests/nero-sales-conversation.test.ts tests/nero-sales-concurrency.test.ts`.** Esperado: ação referenciada aplica no máximo uma vez; só formatos WAHA mudam. Confirmar que nenhuma referência em claro aparece em logs, memória do modelo ou histórico interno separado da própria saída.

## Etapa 5 — Áudio, anexos e PDF de relatório

### Tarefa 5.1 — Ler mídia apenas após autorização

**Arquivos:** criar `backend/src/whatsapp/whatsapp-media.service.ts`. Modificar `backend/src/whatsapp/waha.client.ts`, `backend/src/whatsapp/waha-webhook.ts`, `backend/src/whatsapp/whatsapp.module.ts`, `backend/src/assistant/audio/audio-transcription.service.ts`, `backend/src/assistant/media/received-media.service.ts` e, por compatibilidade de DI, `backend/tests/nero-sales-fixture.ts`. Teste temporário `backend/tests/.tmp-nero-waha/media.test.ts`.

- [ ] **Criar casos com mídia real de teste.** Fixture de áudio Ogg/Opus e PDF pequenos sem dados pessoais. Afirmar zero chamadas de download sem vínculo, permissão ou quota. Simular `hasMedia:true`, `media.url:null` e metadados MIME/filename. Exercitar conteúdo acima do limite, MIME incompatível, redirecionamento, caminho inesperado, revogação após ingresso e download transitório indisponível.
- [ ] **Definir a entrada e a chamada.** Normalizar áudio, imagem e PDF somente a partir de metadados tipados do evento WAHA. `WhatsAppMediaService.download(event, { maxBytes, sha256 })` usa o legado `MetaMediaClient` para dados Meta e o caminho WAHA para o novo provedor, sem reescrever payload histórico. Os chamadores mantêm as checagens existentes antes do download, incluindo autorização/quotas antes de buscar bytes e antes de anexar/vincular. Chamar `GET /api/{session}/chats/{chatId}/messages/{messageId}?downloadMedia=true` com path segments codificados, `X-Api-Key` e a identidade da mesma entrada.
- [ ] **Restringir a transferência.** O URL devolvido pelo endpoint autenticado deve ter a origem configurada para WAHA, caminho `/api/files/` de sessão/mensagem permitida, sem credenciais, query inesperada, fragmento ou redirecionamento. O worker não interpreta URL de mensagem, legenda ou `_data` como origem. Limitar `Content-Length` quando presente e bytes durante streaming, com timeout e verificação de MIME e hash quando fornecido. Em Compose, configurar `WAHA_EVENTS_DOWNLOAD_MEDIA=false`, `WAHA_API_DOWNLOAD_MEDIA=false` e `WHATSAPP_FILES_LIFETIME=180` como cache transitório inicial. `downloadMedia=true` só sai dessa regra por demanda autorizada. Adaptar o fixture permanente ao novo contrato de download mantendo suas asserções. [Download WAHA](https://waha.devlike.pro/docs/how-to/chats/#get-message-by-id).
- [ ] **Executar `npm run backend:test -- tests/.tmp-nero-waha/media.test.ts tests/nero-sales-conversation.test.ts`.** Esperado: fluxo Meta segue válido, mídia WAHA processada sob autorização e as recusas não chamam destino fora do contrato.

### Tarefa 5.2 — Guardar PDF WAHA para o worker e limpar no desfecho

**Arquivos:** criar `backend/src/assistant/documents/waha-pdf-staging.service.ts` e `backend/src/jobs/waha-pdf-staging-worker.service.ts`. Modificar `backend/database/src/schema.ts`, `backend/src/assistant/assistant.module.ts`, `backend/src/assistant/documents/document-delivery.ts`, `backend/src/assistant/tools/document-tools.ts`, `backend/src/assistant/tools/types.ts`, `backend/src/assistant/nilo.service.ts`, `backend/src/whatsapp/whatsapp-outbound.service.ts`, `backend/src/whatsapp/waha-delivery.service.ts`, `backend/src/jobs/worker.module.ts` e `backend/tests/nero-sales-fixture.ts`. Gerar `0064_whatsapp_waha_pdf_staging` se for o próximo índice. Teste temporário `backend/tests/.tmp-nero-waha/pdf-staging.test.ts`.

- [ ] **Verificar comportamento durável.** Criar PDF com R2 desligado, fechar e recriar o contexto do worker, solicitar envio e conferir bytes equivalentes. Exercitar N preparações concorrentes no teto reduzido do teste, tamanho excedido, segredo incorreto, associação cruzada, reinício, staging abandonado, revogação, fila expirada e expiração após POST já despachado.
- [ ] **Definir os dois formatos da referência.** Conservar a forma legado `{ mediaId, fileName }` em registros Meta. Para WAHA, salvar `{ kind: 'WAHA_STAGED', stagingId, fileName }` onde hoje fica o `document` da saída. O tipo `OutgoingDocument` acrescenta `title` aos formatos e continua dentro do pipeline de legenda e encadeamento. Nenhuma referência WAHA pode ser publicada sem preparar os bytes e provar empresa, vínculo, usuário, conversa e ativação.
- [ ] **Persistir bytes limitados.** Tabela `whatsapp_waha_pdf_staging` com UUID, contexto, bytes criptografados `bytea`, tamanho, versão, `keyId`, `createdAt`/`expiresAt` e associação única opcional à saída. Usar AES-256-GCM de Node, IV aleatório de 12 bytes, tag autenticada e AAD com `stagingId`, versão, empresa, usuário, vínculo, conversa e ativação. `NERO_WAHA_PDF_KEY` decodifica exatamente 32 bytes e tem `NERO_WAHA_PDF_KEY_ID` separado. Impedir acesso quando a identificação da chave não confere. Reservar dentro de advisory lock transacional por ambiente a capacidade hábil de no máximo 25 MiB por arquivo e 250 MiB para a soma das preparações desse ambiente que ainda ocupam espaço. Não contar só jobs em fila. Associar o staging à saída e à outbox no mesmo commit. Um staging ainda não associado pode estar em uso pelo turno e fica indisponível ao completar uma hora, quando passa a órfão elegível.
- [ ] **Despachar e limpar.** Em `sendFile`, revalidar permissão, geração, vínculo, contexto e expiração na tentativa. Abrir bytes no worker, montar `file:{ mimetype:'application/pdf', filename, data: bytes.toString('base64') }` e legenda já validada. Não manter bytes ou URLs nos jobs ou ferramentas do modelo. Apagar bytes na conclusão de entrega, falha terminal, cancelamento ou `UNKNOWN`. Worker de staging roda no startup e a cada `300_000` ms, sem sobreposição dentro da instância, removendo expirados com lotes concorrentes seguros. Ao expirar, encerrar o que ainda não foi despachado com motivo explícito. Se está `SENDING` após despacho possível, limpar o binário e manter a tentativa para reconciliação. A regra geral de retenção de 30 dias não governa esse blob temporário. Se mudar uma chave, drenar ou expirar o material da chave anterior antes de removê-la.
- [ ] **Reexecutar `npm run backend:test -- tests/.tmp-nero-waha/pdf-staging.test.ts tests/.tmp-nero-waha/delivery.test.ts tests/.tmp-nero-waha/reconciliation.test.ts`.** Esperado: PDF funciona sem R2, staging limitado some após desfecho/expiração e não altera a verdade de uma tentativa incerta. `npm run db:typecheck`, `npm run db:check` e `npm run backend:typecheck` passam.

## Etapa 6 — Docker local, regressões e homologação

### Tarefa 6.1 — Configurar os dois modos sem misturar a infraestrutura

**Arquivos:** criar `compose.waha.yaml` e `docs/operations/nero-whatsapp-waha.md`. Modificar `compose.yaml` e `.env.example`. Testes temporários em `.tmp-nero-waha/`.

- [ ] **Parametrizar a porta web sem alterar o ambiente normal.** No serviço `web` do Compose base, trocar somente o lado host por `127.0.0.1:${WEB_PORT:-3001}:3001`; Vite continua em `3001` dentro do contêiner. Para o projeto de teste, criar override temporário `.tmp-nero-waha/compose.test.yaml` com `services.web.environment.VITE_API_URL: ${VITE_API_URL:?Set VITE_API_URL for isolated tests}`. Incluir esse override nos comandos de Compose de teste. Não adicionar default fixo `http://localhost:4030` à configuração normal: `frontend/src/api/client.ts` já deriva esquema e hostname da janela quando a variável não é fornecida. O teste completo usa `API_PORT=14030` nas portas interna e externa existentes da API e `WEB_PORT=13001`; conferir CORS e callbacks com esses endereços.

- [ ] **Confirmar a imagem antes de usar.** O registry Docker Hub respondeu que a tag nua `2026.11.1` não existe. O manifesto da tag `gows-2026.11.1` para `linux/amd64` tem digest `sha256:21fe3a3be3f500764ab7705609ad045e147845726423e896a90f7ba4ca179b76`. O host consultado retornou `linux/amd64`. Para ARM64, a tag `gows-arm-2026.11.1` tem digest `sha256:748ea1b7d5d58fda52f1041a6e69c9d84fd8d491fdef055086b25b683e4df720`. Inspecionar antes de qualquer pull, uma vez por arquitetura adotada. Esses identificadores verificam publicação, não funcionalidade. Evidência obtida em 05/12/2026 por consulta ao [registry oficial](https://hub.docker.com/v2/repositories/devlikeapro/waha/tags?page_size=20&name=gows) e `docker manifest inspect` da referência amd64 completa.

```powershell
docker version --format '{{.Server.Os}}/{{.Server.Arch}}'
docker manifest inspect devlikeapro/waha:gows-2026.11.1@sha256:21fe3a3be3f500764ab7705609ad045e147845726423e896a90f7ba4ca179b76
```

- [ ] **Adicionar serviço e rede.** Compose base encaminha `WHATSAPP_PROVIDER` e somente as variáveis operacionais `NERO_WAHA_*` aos serviços que precisam delas. O override integra API e worker à bridge e configura o endereço interno em Compose. PostgreSQL e Redis permanecem na rede padrão. O perfil `waha` adiciona o contêiner nos dois modos. Escolher subnet privada configurável, conferindo rotas e outras bridges. Usar volume `waha_sessions` em `/app/.sessions` e mídia temporária separada. Dashboard anunciado pelo endereço de loopback do host. Exemplo do núcleo:

```yaml
services:
  waha:
    profiles: [waha]
    image: ${NERO_WAHA_IMAGE:-devlikeapro/waha:gows-2026.11.1@sha256:21fe3a3be3f500764ab7705609ad045e147845726423e896a90f7ba4ca179b76}
    restart: unless-stopped
    ports:
      - "127.0.0.1:${NERO_WAHA_DASHBOARD_PORT:-3002}:3000"
    volumes:
      - waha_sessions:/app/.sessions
    networks:
      nero_waha:
        ipv4_address: ${NERO_WAHA_PRIVATE_IP:-172.29.248.10}
    environment:
      WHATSAPP_DEFAULT_ENGINE: GOWS
      WAHA_DASHBOARD_ENABLED: "true"
      WAHA_PRINT_QR: "false"
      WAHA_EVENTS_DOWNLOAD_MEDIA: "false"
      WAHA_API_DOWNLOAD_MEDIA: "false"
      WHATSAPP_FILES_LIFETIME: "180"
      WHATSAPP_HOOK_EVENTS: "message,message.ack,session.status"
  api:
    networks: [default, nero_waha]
  worker:
    networks: [default, nero_waha]
networks:
  nero_waha:
    driver: bridge
    ipam:
      config:
        - subnet: ${NERO_WAHA_SUBNET:-172.29.248.0/24}
volumes:
  waha_sessions:
```

  Complementar a configuração com `WAHA_DASHBOARD_USERNAME`, `WAHA_DASHBOARD_PASSWORD`, `WAHA_API_KEY` de administração armazenada como hash conforme o contrato WAHA, `WAHA_BASE_URL`, `WAHA_PUBLIC_URL`, `WHATSAPP_HOOK_URL`, `WHATSAPP_HOOK_HMAC_KEY` e retries explícitos. Não repassar chave administrativa para API/worker, nem segredos PostgreSQL/Redis/R2 ao WAHA. Responsável usa o próprio dashboard para parear o número central, verificar `WORKING` e emitir chave de sessão com `read/send` e `control/setting/app/delete=false`. A rota de health verifica o processo, enquanto a autorização do transporte verifica a sessão. Verificar se a imagem protege a mídia por chave de sessão antes de liberar o fluxo. [Configuração WAHA](https://waha.devlike.pro/docs/how-to/config/) · [Chaves WAHA](https://waha.devlike.pro/docs/how-to/security/).
- [ ] **Documentar endereços e validação isolada.** No modo host configurar URL da aplicação para WAHA e `WAHA_BASE_URL` em `http://127.0.0.1:3002`; callback `http://host.docker.internal:4030/integrations/whatsapp/waha/webhook` no cenário HTTP local de teste. Para HTTPS, usar CA confiável no WAHA e certificado com hostname do callback, sem ignorar verificação TLS. No modo Compose, usar `http://waha:3000` para API/worker e `WAHA_BASE_URL`, e `http://api:4030/integrations/whatsapp/waha/webhook` para retorno, conforme portas internas efetivas. Dashboard usa o mesmo bind publicado em `127.0.0.1`. `npm run start -w backend` e `npm run worker:start -w backend`, em processos separados com os mesmos overrides, evitam `predev` executar migrations no alvo padrão. Aplicar migrations do projeto isolado explicitamente antes.

  Os endereços acima descrevem as portas padrão. **Na execução isolada deste plano**, substituir WAHA externo por `http://127.0.0.1:13002`, callback host por `http://host.docker.internal:14030/integrations/whatsapp/waha/webhook` e callback Compose por `http://api:14030/integrations/whatsapp/waha/webhook`. Não usar as portas dos serviços de desenvolvimento atuais.

```powershell
docker compose -p gestaonf-nero-waha-test --env-file .tmp-nero-waha/compose.env -f compose.yaml -f compose.waha.yaml -f .tmp-nero-waha/compose.test.yaml --profile waha config --quiet
docker compose -p gestaonf-nero-waha-test --env-file .tmp-nero-waha/compose.env -f compose.yaml -f compose.waha.yaml -f .tmp-nero-waha/compose.test.yaml --profile full --profile waha config --quiet
```

  Esperado: configuração válida sem impressão de segredos. Após subir cada perfil de teste, consultar a porta de `waha:3000` com o mesmo projeto/arquivos deve reportar `127.0.0.1` e a porta reservada no arquivo de teste. `docker network inspect` deve mostrar WAHA na bridge com o IP previsto. O dashboard deve exigir autenticação, `/api/sessions` sem chave deve ser recusado e o GestãoNF não deve expor QR de sessão. Confirmar recepção de POST sintético assinado a partir de um cliente de teste na mesma bridge e acesso HTTP da API/worker ao stub nos dois modos. Rodar os modos em sequência, com portas livres e variáveis WAHA correspondentes. O teste simulado injeta conta/assinatura sintéticas e usa DB/Redis exclusivos. A conexão real usa ambiente de homologação separado.
- [ ] **Escrever roteiro operacional no repositório.** Incluir ativação/retorno usando o comando da etapa 1, resolução de pendências e exigência de parada dos escritores, limites WAHA/PDF, gestão de chave e backup da sessão, diagnóstico de `UNKNOWN`, limpeza sem perder a sessão real e funcionamento em ambas as topologias. Para produção futura, especificar VPS dedicada, acesso administrativo privado, saída pública medida dentro do contêiner e repetição da medida após reboot, para IPv4 e IPv6 habilitado. Se o IP público do WAHA tiver de diferir do IP principal da VPS, descrever a dependência de segundo endereço fornecido e verificação de SNAT/roteamento. Nenhum provisionamento nesta execução. [Configuração de saída Docker](https://docs.docker.com/engine/network/port-publishing/#masquerade-or-snat-for-outgoing-packets).

### Tarefa 6.2 — Regressão integrada e evidência real

**Arquivos:** teste temporário `frontend/tests/nero-company-links.spec.ts` se o caminho estiver livre, usando os padrões de `frontend/playwright.nero.config.ts`, ou `frontend/tests/.tmp-nero-waha/nero-waha-linking.spec.ts` com configuração temporária no mesmo diretório. Preservar a configuração permanente. Criar relatório em `docs/superpowers/reviews/2026-12-05-nero-waha.md` na execução futura, conforme data da verificação.

- [ ] **Verificar o percurso web atual com Playwright.** Usar empresa A, empresa B, usuário com `nero.use` e usuário sem permissão. Afirmar que o QR/link gera a frase completa com token aleatório, que **Confirmar este número** aparece desabilitado até candidato, que confirmação exibe o telefone na empresa certa e que desvincular A mantém B. Simular expiração sem dormir dez minutos. Verificar viewport desktop e móvel. Assertar que nenhuma rota, tela ou CTA do GestãoNF oferece o pareamento administrativo. Se o nome `frontend/tests/nero-company-links.spec.ts` já existir, preservar o arquivo e usar a configuração temporária. Não redesenhar `NiloPage.tsx`.
- [ ] **Rodar regressões automatizadas.**

```powershell
npm run backend:test
npm run backend:typecheck
npm run frontend:typecheck
npm run db:typecheck
npm run db:check
npm run permissions:typecheck
npm exec --workspace frontend -- playwright test --config playwright.nero.config.ts
git diff --check
```

  Esperado: suites aplicáveis com saída zero, sem mensagens/calls reais causadas por fixtures, e relatório de testes ignorados. Se Vitest excluir diretórios ocultos pela configuração, usar arquivos temporários `backend/tests/nero-waha-*.test.ts` e ajustar a linha de comando. Testes de regressão de vendas e fixtures permanentes continuam. Se Playwright precisar configuração temporária por arquivo existente ou porta ocupada, executar com a opção `--config` apontando ao arquivo temporário criado. Usar diretórios de resultado próprios e remover só artefatos produzidos pela tarefa.
- [ ] **Homologar com WAHA real após pareamento pelo usuário.** Em ambiente descartável e sem número de produção: Pedro pareia o número central de teste pelo dashboard em loopback. Validar conta central e chave de sessão, iniciar etapa de corte local por configuração explícita e usar um segundo telefone de teste que não esteja salvo nos contatos do número central. Enviar a mensagem de vínculo atual e confirmar no GestãoNF. Cobrir empresa única e múltiplas empresas, confirmação textual em operação de teste com autorização e revogação, áudio, imagem, PDF recebido e PDF enviado. Registrar ACK real no escopo correto, testar desconexão com fila suspensa e retomar após recriar o contêiner preservando o volume da sessão. Usar apenas conversas de teste iniciadas pelo remetente. Capturar apenas campos sanitizados para corrigir fixture de contrato, sem números, código, conteúdo, HMAC, QR ou chaves.
- [ ] **Distinguir estado da entrega.** Verificações de código, banco/Redis, Compose e navegador podem ficar aprovadas com A8 pendente. Se o pareamento ou a resolução identificada pelo GOWS não puderem ser demonstrados, registrar o requisito bloqueado e a evidência disponível. Não declarar A8 com simulador nem ampliar acesso quando a correspondência LID faltar. Solicitar a revisão integrada com evidências por A1–A8. Nenhuma etapa deste Plan é marcada por antecipação.

## Etapa 7 — Decisão da proposta por enquete e resposta digitada no WAHA

*(Acrescentada em 06/12/2026 após decisão de Pedro na homologação real; Spec 1.2.2 e 5.4 revisadas.)*

Regras de execução: as mesmas do topo do Plan (sem commit e sem stash; banco e Redis isolados; testes em `backend/tests/.tmp-nero-waha/`). Implementar na worktree `GestaoNF-nero-waha` e, aprovada a etapa, copiar os arquivos de produto alterados para a main (o ambiente de desenvolvimento de Pedro roda na main). Antes de começar, confirmar que o journal termina em `0066_whatsapp_waha_pdf_staging`. O código dos botões interativos da Meta **não é removido**.

### Tarefa 7.1 — Saída `POLL`, envio e guarda Meta

**Arquivos:**
- Modificar: `backend/database/src/schema.ts:1673`, `backend/src/whatsapp/waha.client.ts`, `backend/src/whatsapp/whatsapp-outbound.service.ts`, `backend/src/whatsapp/waha-delivery.service.ts`, `backend/src/whatsapp/whatsapp-delivery.types.ts`, `backend/src/whatsapp/whatsapp-send.service.ts:55-70`, `backend/src/assistant/actions/waha-action-command.ts`, `backend/tests/.tmp-nero-waha/waha-stub.ts`.
- Gerar: `0067_whatsapp_waha_proposal_poll`.
- Teste temporário: `backend/tests/.tmp-nero-waha/poll-delivery.test.ts`.

- [ ] **Ampliar o stub.** `POST /api/sendPoll` registra `calls.sendPoll: { session, chatId, name, options, multipleAnswers }[]` e responde `{ id: 'true_<chat>_<SEQ>' }`; comportamentos de `SendBehavior` via `setPollBehavior`.
- [ ] **Escrever testes que falham.**
  1. `POLL` pendente com predecessor `SENT` chama `sendPoll` uma vez, com `multipleAnswers:false` e as opções exatas, e grava `provider_message_id`.
  2. Predecessor `FAILED`, `CANCELED` ou `UNKNOWN`: saída `CANCELED` (`PREDECESSOR_NOT_SENT`, ou `PREDECESSOR_UNKNOWN` pela conciliação) sem chamada.
  3. Proposta `EXECUTED`, `SUPERSEDED` ou vencida antes do claim: `CANCELED` (`PROPOSAL_CLOSED`) sem tentativa.
  4. Proposta fecha entre o claim e o POST: tentativa `NOT_SENT`.
  5. `HTTP_422` → `FAILED`; `DROP` → `AMBIGUOUS` e depois `UNKNOWN`, sem novo POST.
  6. Dois `process` concorrentes geram um POST.
  7. `POLL` sem `assistant_action_id` é recusada pelo CHECK.
  8. `POLL` no caminho Meta é falha terminal, sem `sendText`.
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/poll-delivery.test.ts`. Esperado: falha por export ou tipo ausente.
- [ ] **Constantes** em `waha-action-command.ts`:

```ts
export const WAHA_PROPOSAL_POLL = { name: 'Posso gravar?', options: ['Confirmar', 'Corrigir', 'Cancelar'] } as const;
const POLL_VERBS = new Map<string, WahaVerb>([['Confirmar', 'CONFIRMAR'], ['Corrigir', 'CORRIGIR'], ['Cancelar', 'CANCELAR']]);
/** Rótulo exato devolvido pelo WhatsApp; nada de normalizar caixa ou acento. */
export const pollOptionVerb = (label: string): WahaVerb | null => POLL_VERBS.get(label) ?? null;
export const WAHA_POLL_VOTE_TYPE = 'poll_vote';
```

- [ ] **Schema e migration.** Acrescentar `'POLL'` ao CHECK de tipo e o CHECK abaixo em `schema.ts`; rodar `npm run db:generate` e conferir equivalência:

```sql
ALTER TABLE "whatsapp_outbound_messages" DROP CONSTRAINT "whatsapp_outbound_messages_type_chk";--> statement-breakpoint
ALTER TABLE "whatsapp_outbound_messages" ADD CONSTRAINT "whatsapp_outbound_messages_type_chk" CHECK ("whatsapp_outbound_messages"."message_type" IN ('TEXT', 'TEMPLATE', 'DOCUMENT', 'INTERACTIVE', 'POLL'));--> statement-breakpoint
ALTER TABLE "whatsapp_outbound_messages" ADD CONSTRAINT "whatsapp_outbound_messages_poll_chk" CHECK ("whatsapp_outbound_messages"."message_type" <> 'POLL' OR ("whatsapp_outbound_messages"."assistant_action_id" IS NOT NULL AND "whatsapp_outbound_messages"."chat_id" IS NOT NULL AND "whatsapp_outbound_messages"."conversation_id" IS NOT NULL AND "whatsapp_outbound_messages"."link_id" IS NOT NULL));
```

- [ ] **Cliente** (`waha.client.ts`):

```ts
/** `POST /api/sendPoll`, opção única. Mesmo contrato de resultado do `sendText`: ambíguo nunca autoriza reenvio. */
async sendPoll(chatId: string, poll: { name: string; options: readonly string[] }, options: { timeoutMs?: number } = {}): Promise<DispatchResult> {
  return this.dispatch('/api/sendPoll', chatId, (session) => ({ session, chatId, poll: { name: poll.name, options: [...poll.options], multipleAnswers: false } }), options.timeoutMs);
}
```

  Exportar também `export const messageKeyId = (id: string) => MESSAGE_KEY_ID.exec(id)?.[1] ?? (/^[A-Za-z0-9]{8,64}$/.test(id) ? id : null);` (usado na citação, Tarefa 7.3).
- [ ] **Saída** (`whatsapp-outbound.service.ts`): variante `{ messageType: 'POLL'; predecessorLogicalKey: string }` no `enqueue`, gravando `predecessorLogicalKey` no payload da outbox; `enqueuePoll(input: OutboundInput & { assistantActionId: string; predecessorLogicalKey: string }, tx)` recusa sem `chatId`, `linkId` ou `conversationId`, usa `body = WAHA_PROPOSAL_POLL.name` (≤ 255, limite a confirmar na homologação); e:

```ts
async proposalPolls(actionId: string) {
  const [row] = await this.database.db.select({ total: sql<number>`count(*)::int`, failed: sql<number>`(count(*) filter (where ${whatsappOutboundMessages.status} = 'FAILED'))::int` })
    .from(whatsappOutboundMessages).where(and(eq(whatsappOutboundMessages.assistantActionId, actionId), eq(whatsappOutboundMessages.messageType, 'POLL')));
  return { total: row?.total ?? 0, failed: (row?.failed ?? 0) > 0 };
}
```

- [ ] **Entrega WAHA.** Incluir `assistantActionId` em `OutboundRow` e no select de `whatsapp-send.service.ts:70`. Em `waha-delivery.service.ts`, `pollGate(job, message)` devolve `'PROPOSAL_CLOSED'` sem ação `AWAITING_CONFIRMATION` com `confirmation_expires_at > now()`, `'PREDECESSOR_NOT_SENT'` quando o `predecessorLogicalKey` da outbox não aponta para saída `SENT`/`DELIVERED`/`READ`, e `'OK'` nos demais casos. Chamar antes do claim (`ops.cancel(code)`) e de novo depois do claim e do `canSend` (`notSent(..., code)`). Despachar com `this.waha.sendPoll(chatId, WAHA_PROPOSAL_POLL)` e seguir para `settle`.
- [ ] **Meta.** Em `whatsapp-send.service.ts:59`: `if (messageType === 'POLL') throw new UnrecoverableError('Enquete incompatível com o transporte');`.
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/poll-delivery.test.ts tests/.tmp-nero-waha/delivery.test.ts tests/.tmp-nero-waha/reconciliation.test.ts`, depois `npm run db:check` e `npm run db:typecheck`. Esperado: verde.

### Tarefa 7.2 — Webhook de voto e citação

**Arquivos:**
- Modificar: `backend/src/whatsapp/waha-webhook.ts`, `backend/src/whatsapp/whatsapp-ingress.service.ts:121-131`, `backend/tests/.tmp-nero-waha/action-rig.ts` (helpers `vote`, `pollSent`, opção `quote`).
- Teste temporário: `backend/tests/.tmp-nero-waha/poll-webhook.test.ts`.

- [ ] **Escrever testes que falham** (unidade do `normalizeWahaEvent` e Fastify assinado com `app.inject` e os mesmos bytes):
  - voto válido com horário em segundos e em milissegundos persiste uma entrada `eventType='POLL_VOTE'`, `messageType='poll_vote'`, `messageText` nulo e payload `{source:'WAHA', event:'poll.vote', chatId, timestamp, vote:{pollMessageId, verb:'CONFIRMAR', failed:false}}`, sem `selectedOptions`;
  - mesmo envelope duas vezes: uma entrada e uma outbox;
  - `poll.fromMe=false` → `IGNORED/POLL_NOT_OURS`; grupo (`@g.us`) → `NOT_DIRECT_CHAT`; `[]` → `POLL_UNVOTE`; duas opções ou rótulo desconhecido → `POLL_OPTION`;
  - horário anterior à ativação é ignorado; futuro além de 5 min ou não numérico → `400`;
  - `me.id` ausente ou divergente → `403`; engine diferente de GOWS → `403`; HMAC alterado → `401` sem linhas;
  - `poll.vote.failed` com `[]` persiste `vote:{verb:null, failed:true}` com ID `vote-failed:…`;
  - ID com caractere de controle ou longo demais → `400`;
  - `message` com `replyTo.id` válido persiste `quote.messageId`; `replyTo` sem `id` ou com `id` inválido persiste `quote.messageId = null`; `replyTo.body` nunca aparece na linha persistida.
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/poll-webhook.test.ts`. Esperado: falha.
- [ ] **Normalizar o voto.** Acrescentar `eventType: 'MESSAGE' | 'POLL_VOTE'` a `WahaIncomingMessage` (`normalizeMessage` passa `'MESSAGE'`) e `'POLL_NOT_OURS' | 'POLL_UNVOTE' | 'POLL_OPTION'` a `IgnoredReason`:

```ts
const POLL_EVENTS = new Set(['poll.vote', 'poll.vote.failed']);
const MAX_SELECTED = 12;
const MAX_OPTION_LENGTH = 100;

/** O WAHA documenta segundos, às vezes milissegundos: abaixo de 1e11 são segundos. */
function voteTimestampMs(value: unknown, now: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  const ms = value >= 100_000_000_000 ? Math.trunc(value) : Math.trunc(value * 1000);
  return ms > now + FUTURE_SKEW_MS ? null : ms;
}

/** Voto numa enquete do próprio número, em chat direto. Guarda só a enquete e o verbo (nunca o texto das opções). */
function normalizeVote(event: 'poll.vote' | 'poll.vote.failed', payload: Record<string, unknown>, context: WahaEventContext, now: number): WahaDecision {
  const vote = object(payload.vote), poll = object(payload.poll);
  if (!vote || !poll) return invalid('PAYLOAD');
  if (poll.fromMe !== true) return ignored('POLL_NOT_OURS');
  if (vote.fromMe !== false) return ignored('FROM_ME');
  if (!isDirectChat(vote.from)) return ignored('NOT_DIRECT_CHAT');
  if (!validMessageId(vote.id) || !validMessageId(poll.id)) return invalid('MESSAGE_ID');
  const at = voteTimestampMs(vote.timestamp, now);
  if (at === null) return invalid('TIMESTAMP');
  if (at <= context.activatedAt.getTime()) return ignored('BEFORE_ACTIVATION');
  const selected = vote.selectedOptions;
  if (!Array.isArray(selected) || selected.length > MAX_SELECTED || selected.some((option) => typeof option !== 'string' || option.length > MAX_OPTION_LENGTH)) return invalid('SELECTED_OPTIONS');
  const failed = event === 'poll.vote.failed';
  let verb: WahaVerb | null = null;
  if (!failed) {
    if (selected.length === 0) return ignored('POLL_UNVOTE');
    verb = selected.length === 1 ? pollOptionVerb(selected[0] as string) : null;
    if (!verb) return ignored('POLL_OPTION');
  }
  const providerMessageId = `${failed ? 'vote-failed' : 'vote'}:${vote.id}:${at}`;
  if (providerMessageId.length > MAX_PROVIDER_MESSAGE_ID) return invalid('MESSAGE_ID');
  return { kind: 'MESSAGE', message: {
    providerMessageId, chatId: vote.from, occurredAt: new Date(at), eventType: 'POLL_VOTE', messageType: WAHA_POLL_VOTE_TYPE, text: null,
    payload: { source: 'WAHA', event, chatId: vote.from, timestamp: at, vote: { pollMessageId: poll.id, verb, failed } },
  } };
}
```

  No fim de `normalizeWahaEvent`:

```ts
if (envelope.event !== 'message' && envelope.event !== 'message.ack' && !POLL_EVENTS.has(envelope.event)) return ignored('EVENT_TYPE');
// ... engine, me.id e payload como hoje
if (POLL_EVENTS.has(envelope.event)) return normalizeVote(envelope.event as 'poll.vote' | 'poll.vote.failed', payload, context, now);
```

- [ ] **Guardar a citação.** Em `normalizeMessage`, depois de montar `typed`:

```ts
// Só o ID da mensagem citada (nunca o corpo): serve para ligar uma resposta digitada a uma proposta.
const reply = object(payload.replyTo);
if (reply) typed.quote = { messageId: validMessageId(reply.id) ? reply.id : null };
```

- [ ] **Ingresso.** `persistIncoming` grava `eventType: message.eventType`; o resto não muda (texto nulo, sem máscara).
- [ ] **Rig.** `vote(label, { pollMessageId, failed?, chat?, voteId?, at?, selected? })` monta o envelope como na documentação, normaliza, persiste, resolve identidade e processa; `pollSent(index = -1)` marca a `POLL` como `SENT` com `provider_message_id = 'true_<chat>_<HEX16>'` e devolve o ID; `markSent(logicalKeyPrefix, sentAt)`; `receive`/`say` ganham `quote?: string | null` (com `null`, envia `replyTo` sem `id`).
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/poll-webhook.test.ts tests/.tmp-nero-waha/webhook.test.ts`. Esperado: verde (ajustar em `webhook.test.ts` só o caso que hoje espera `EVENT_TYPE` para `poll.vote`, se existir).

### Tarefa 7.3 — Proposta, voto, resposta digitada e reapresentação no Nero

**Arquivos:**
- Modificar: `backend/src/assistant/actions/action-summary.ts`, `backend/src/assistant/execution-context.ts:12`, `backend/src/assistant/actions/action.service.ts`, `backend/src/assistant/actions/waha-action-command.ts`, `backend/src/assistant/nilo.service.ts`, `backend/src/assistant/prompt.ts`.
- Testes temporários: criar `backend/tests/.tmp-nero-waha/action-poll.test.ts`; adaptar `action-controls.test.ts` e `action-collision.test.ts`. Não alterar `action-meta.test.ts`.

- [ ] **Escrever os testes que falham** em `action-poll.test.ts` (banco real, `Promise.all` na concorrência):
  1. A proposta gera no mesmo commit `TEXT` terminando em "Se quiser mudar algo, é só me dizer.", sem `CONFIRMAR` e sem código, e `POLL` "Posso gravar?" com `assistant_action_id`, `logicalKey` `nero-poll:<id>` e predecessor igual à chave do resumo; `confirmation_token_hash` nulo. Resumo, enquete e documentos do mesmo commit têm o mesmo `created_at`.
  2. Votar Confirmar grava uma vez sem chamar o modelo; repetir o envelope ou votar de novo não duplica; o segundo voto recebe "já foi gravado".
  3. Trocar o voto (Cancelar e depois Confirmar): a primeira decisão vence, nada é gravado, a segunda resposta é "não está mais disponível".
  4. Corrigir: proposta `SUPERSEDED` antes do modelo; voto posterior na enquete antiga não age.
  5. Correção em texto livre gera nova proposta com nova enquete; voto na enquete antiga → `TEXT.stale`.
  6. Voto de outro usuário ou número, de outra ativação, na conversa de outra empresa ou de enquete inexistente sem proposta pendente: nenhum efeito.
  7. Proposta vencida: voto → `TEXT.expired`.
  8. Permissão retirada antes do voto: nada gravado.
  9. `poll.vote.failed` reapresenta (abertura, resumo e nova `POLL` da mesma ação); ao chegar à terceira enquete, a falha seguinte manda o recurso com código, com hash gravado; `CONFIRMAR <código>` grava uma vez.
  10. **Resposta digitada** (`it.each` quando indicado, proposta nova por caso):
      - **10a.** Com resumo e enquete `SENT`, gravam uma vez, sem modelo e sem nova enquete: `sim`, `ok`, `Ok!`, `pode`, `Confirmo!`, `CONFIRMAR`, `SIM 👍`, `sim 👍🏽`, `pode gravar`, `Sim, pode gravar`. **10a'.** `ok` com vínculo de empresa pendente (`hasPendingCandidate`) segue o fluxo de vínculo (`LINK_ACK`) e não decide a proposta.
      - **10b.** `não` e `cancela` → `REJECTED` com "Cancelado"; `corrigir` → `SUPERSEDED` e modelo chamado com a nota de correção.
      - **10c.** Resumo ainda `QUEUED` ou `UNKNOWN`: `sim` reapresenta (nova `POLL`), nada gravado.
      - **10d.** `sim` com horário do provedor anterior ao `sentAt` do resumo: reapresenta.
      - **10e.** Outra fala do Nero depois da proposta (outro turno, ou aviso `nilo-error` sem conversa): `sim` reapresenta. Depois da resposta `RETRYABLE` da mesma proposta, `confirmar` grava.
      - **10f.** `sim` junto com outro texto na mesma rajada: vai ao modelo, nada gravado. Áudio transcrito "sim" e imagem com legenda "sim": nada gravado.
      - **10g.** `sim` citando o resumo, mesmo depois de outra fala do Nero, grava; citando a enquete pelo ID curto, grava; citando outra mensagem, reapresenta; `replyTo` sem `id`, reapresenta.
      - **10h.** `beleza`, `👍`, `pode ser`, `sim, mas muda o valor`: vão ao modelo, nada gravado.
      - **10i.** Sem proposta pendente (inclusive logo depois de uma proposta vencida), `sim`/`confirmar` vão ao modelo e nada é gravado.
      - **10j.** `sim` e voto Confirmar ao mesmo tempo (`Promise.all` em `processInboxEvent`): uma execução e uma resposta de sucesso. Voto Cancelar seguido de `sim`: nada gravado; sem proposta pendente, o `sim` vai ao modelo (regra 10i). *(Ajustado em 06/12/2026 após a revisão: a resposta "não está mais disponível" vale para voto depois da decisão, caso 3.)*
      - **10k.** `sim` de outro número, ou na conversa de outra empresa do mesmo usuário: nenhum efeito sobre a proposta.
      - **10l.** `confirmar xyz` reapresenta; `CONFIRMAR <código válido do recurso final>` mantém a regra da Etapa 4.
  11. A primeira enquete termina `FAILED`: verbo com token extra digitado manda direto o recurso com código.
  12. Voto em enquete com ID desconhecido havendo proposta pendente reapresenta, sem decidir.
  13. Confirmações concorrentes (dois votos e o comando de código) gravam uma vez.
  14. Commit incerto: `fault.mode='AFTER_COMMIT'` reconhece a proposta pela `POLL` ligada; `'BEFORE_COMMIT'` não deixa pendência e avisa a falha.
  15. A entrada do voto não entra na rajada de texto nem no histórico do modelo.

  Exemplo do caso 2:

```ts
it('Confirmar na enquete grava uma vez; o mesmo voto de novo não duplica', async () => {
  const { customerName } = await openProposal();
  const pollId = await rig.pollSent();
  const calls = rig.model.requests.length;
  const voteId = `false_5521999991234@c.us_${randomUUID().slice(0, 12)}`;
  await rig.vote('Confirmar', { pollMessageId: pollId, voteId });
  expect(await customers(customerName)).toHaveLength(1);
  expect((await actionRows())[0].status).toBe('EXECUTED');
  expect(rig.model.requests.length).toBe(calls);
  await rig.vote('Confirmar', { pollMessageId: pollId });
  expect((await rig.lastReply())!.body).toMatch(/já foi gravado/);
  expect(await customers(customerName)).toHaveLength(1);
});
```

- [ ] **Adaptar os testes da Etapa 4.** Os casos de `CONFIRMAR/CORRIGIR/CANCELAR` referenciados e de colisão obtêm o código pelo recurso final com o helper `openFallbackProposal()` (abrir a proposta, marcar a `POLL` como `FAILED` e digitar um verbo com token extra). Unicidade, máscara, retenção do hash e escopo continuam iguais. Em `action-controls.test.ts`, os casos que hoje esperam "sim", "confirma" e "cancela" indo ao modelo passam a seguir 10a, 10b e 10h; o caso "verbo sem referência é recusa segura" passa a esperar a reapresentação.
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/action-poll.test.ts`. Esperado: falha.
- [ ] **Estilo do resumo.** `ConfirmationStyle = 'BUTTONS' | 'POLL'`; `execution-context.ts` usa `confirmation?: 'BUTTONS' | 'POLL'`; `companyQuestion` mantém o próprio estilo `TEXT`. Em `buildSummary`:

```ts
const closing = style === 'POLL'
  ? `Vale por ${ttlMinutes} minutos. Se quiser mudar algo, é só me dizer.`
  : `Toque em *Confirmar* para gravar. Vale por ${ttlMinutes} minutos.`;
```

- [ ] **Vocabulário e citação** (`waha-action-command.ts`):

```ts
const TYPED_DECISIONS = new Map<string, WahaVerb>([
  ...['sim', 'ok', 'pode', 'confirmar', 'confirmo', 'confirma', 'grava', 'gravar', 'pode gravar', 'pode confirmar', 'pode lancar', 'pode salvar', 'sim pode gravar'].map((t) => [t, 'CONFIRMAR'] as const),
  ...['cancelar', 'cancela', 'cancelo', 'nao', 'nao grava', 'deixa pra la', 'esquece'].map((t) => [t, 'CANCELAR'] as const),
  ...['corrigir', 'corrige', 'quero corrigir'].map((t) => [t, 'CORRIGIR'] as const),
]);
const TRAILING = /(?:\s|[.!]|\u{1F44D}|✅|✔|\u{1F44C}|\u{1F64F}|\u{FE0F}|[\u{1F3FB}-\u{1F3FF}])+$/u;

/** Vocabulário fechado da resposta digitada. Fora dele: null (vai ao modelo). Nunca interpreta frases. */
export function typedDecision(text: string | null | undefined): WahaVerb | null {
  if (typeof text !== 'string' || text.length > 40) return null;
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(TRAILING, '').replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim();
  return TYPED_DECISIONS.get(normalized) ?? null;
}

/** Citação guardada na entrada WAHA: `undefined` = sem citação; `null` = citação sem ID utilizável. */
export function storedQuote(payload: unknown): string | null | undefined {
  const quote = (payload as { quote?: { messageId?: unknown } } | null)?.quote;
  if (!quote || typeof quote !== 'object') return undefined;
  return typeof quote.messageId === 'string' ? quote.messageId : null;
}

export const WAHA_CODE_FALLBACK_INTRO = 'A enquete não funcionou por aqui. Para decidir, envie só um destes comandos:';
```

  Substituir `StoredWahaCommand`/`storedWahaCommand` por:

```ts
export type StoredWahaCommand =
  | { kind: 'REFERENCE'; verb: WahaVerb; hash: string }
  | { kind: 'POLL_VOTE'; verb: WahaVerb; pollMessageId: string }
  | { kind: 'POLL_VOTE_FAILED'; pollMessageId: string };

export function storedWahaCommand(payload: unknown): StoredWahaCommand | null {
  if (!payload || typeof payload !== 'object') return null;
  const { source, command, vote } = payload as { source?: unknown; command?: { verb?: unknown; hash?: unknown } | null; vote?: { pollMessageId?: unknown; verb?: unknown; failed?: unknown } | null };
  if (source !== 'WAHA') return null;
  if (vote && typeof vote === 'object' && typeof vote.pollMessageId === 'string' && vote.pollMessageId) {
    if (vote.failed === true) return { kind: 'POLL_VOTE_FAILED', pollMessageId: vote.pollMessageId };
    return WAHA_VERBS.includes(vote.verb as WahaVerb) ? { kind: 'POLL_VOTE', verb: vote.verb as WahaVerb, pollMessageId: vote.pollMessageId } : null;
  }
  if (!command || typeof command !== 'object') return null;
  const { verb, hash } = command;
  if (!WAHA_VERBS.includes(verb as WahaVerb) || typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return null;
  return { kind: 'REFERENCE', verb: verb as WahaVerb, hash };
}
```

  `parseWahaCommand`, hash, máscara e `wahaCommandLines` não mudam.
- [ ] **ActionService** — `holdPending`, `byPoll` e o ponto único das condições da resposta digitada:

```ts
/** Trava a proposta pendente e válida até o commit da saída que a apresenta (a confirmação usa FOR UPDATE). */
async holdPending(tx: Pick<DbExecutor, 'select'>, actionId: string) {
  const [row] = await tx.select({ id: assistantActions.id }).from(assistantActions)
    .where(and(eq(assistantActions.id, actionId), eq(assistantActions.status, 'AWAITING_CONFIRMATION'), gt(assistantActions.confirmationExpiresAt, new Date())))
    .limit(1).for('share');
  return Boolean(row);
}

/** Proposta apresentada pela enquete `pollMessageId`, só no mesmo escopo (conexão, ativação, destinatário, vínculo, conversa, empresa, usuário). */
async byPoll(pollMessageId: string, scope: { connectionId: string; activationId: string; linkId: string; recipientId: string; conversationId: string; companyId: string; userId: string }) {
  const [row] = await this.database.db.select({ action: assistantActions }).from(whatsappOutboundMessages)
    .innerJoin(assistantActions, eq(assistantActions.id, whatsappOutboundMessages.assistantActionId))
    .where(and(eq(whatsappOutboundMessages.connectionId, scope.connectionId), eq(whatsappOutboundMessages.providerMessageId, pollMessageId),
      eq(whatsappOutboundMessages.messageType, 'POLL'), eq(whatsappOutboundMessages.activationId, scope.activationId),
      eq(whatsappOutboundMessages.linkId, scope.linkId), eq(whatsappOutboundMessages.recipientId, scope.recipientId),
      eq(whatsappOutboundMessages.conversationId, scope.conversationId), eq(assistantActions.conversationId, scope.conversationId),
      eq(assistantActions.companyId, scope.companyId), eq(assistantActions.userId, scope.userId))).limit(1);
  return row?.action ?? null;
}

export type TypedDecisionCheck = 'OK' | 'NOT_PENDING' | 'NOT_SEEN' | 'NOT_LAST' | 'QUOTE_MISMATCH';

async typedDecisionCheck(actionId: string, scope: { connectionId: string; activationId: string; linkId: string; recipientId: string; conversationId: string; companyId: string; userId: string },
  inbound: { occurredAt: Date; quote: string | null | undefined }): Promise<TypedDecisionCheck> {
  const db = this.database.db, m = whatsappOutboundMessages;
  const [action] = await db.select({ id: assistantActions.id }).from(assistantActions).where(and(eq(assistantActions.id, actionId),
    eq(assistantActions.conversationId, scope.conversationId), eq(assistantActions.companyId, scope.companyId), eq(assistantActions.userId, scope.userId),
    eq(assistantActions.status, 'AWAITING_CONFIRMATION'), gt(assistantActions.confirmationExpiresAt, new Date()))).limit(1);
  if (!action) return 'NOT_PENDING';
  const recipient = and(eq(m.connectionId, scope.connectionId), eq(m.recipientId, scope.recipientId));
  // Apresentação vigente: a saída mais recente ligada à proposta e as linhas do mesmo commit (mesmo now() da transação).
  const [anchor] = await db.select({ createdAt: m.createdAt }).from(m).where(and(recipient, eq(m.assistantActionId, actionId),
    eq(m.conversationId, scope.conversationId), eq(m.linkId, scope.linkId), eq(m.activationId, scope.activationId))).orderBy(desc(m.createdAt)).limit(1);
  if (!anchor) return 'NOT_SEEN';
  const presentation = await db.select({ messageType: m.messageType, status: m.status, sentAt: m.sentAt, providerMessageId: m.providerMessageId })
    .from(m).where(and(recipient, eq(m.conversationId, scope.conversationId), eq(m.createdAt, anchor.createdAt)));
  const text = presentation.find((row) => row.messageType === 'TEXT');
  if (!text?.sentAt || !['SENT', 'DELIVERED', 'READ'].includes(text.status)) return 'NOT_SEEN';
  if (inbound.occurredAt.getTime() < Math.floor(text.sentAt.getTime() / 1000) * 1000) return 'NOT_SEEN';
  if (inbound.quote !== undefined) {
    const quoted = inbound.quote ? messageKeyId(inbound.quote) : null;
    const keys = presentation.flatMap((row) => row.providerMessageId ? [messageKeyId(row.providerMessageId)] : []);
    return quoted && keys.includes(quoted) ? 'OK' : 'QUOTE_MISMATCH';
  }
  const [later] = await db.select({ id: m.id }).from(m).where(and(recipient, gt(m.createdAt, anchor.createdAt),
    not(like(m.logicalKey, `nero-action:${actionId}:%`)))).limit(1);
  return later ? 'NOT_LAST' : 'OK';
}
```

  Importar `desc`, `not` e `like` de `drizzle-orm` e `messageKeyId` de `waha.client.ts`.
- [ ] **NiloService.**
  - `private readonly logger = new Logger(NiloService.name)` (logs só com ID da ação e motivo).
  - Textos em `TEXT`: `usePoll: 'Para decidir, toque numa opção da enquete abaixo.'`, `voteFailed: 'Não consegui ler sua escolha na enquete. Toque de novo numa opção, por favor.'`, `pollUnknown: 'Não reconheci essa enquete. Esta é a proposta que está valendo:'`, `useSentCommand: 'Para decidir, envie o comando com o código que mandei acima.'`; `retryWaha` passa a `'Não consegui gravar agora e nada foi alterado. Tente confirmar de novo em instantes.'`; remover `needReference`.
  - `MAX_PROPOSAL_POLLS = 3` e `const pollKey = (eventId: string) => \`nero-poll:${eventId}\``.
  - `isWahaControl`: voto sempre é controle; palavra do vocabulário **não** é controle (segue para a rajada, garantindo "sozinha na rajada"); comando com código e verbo com token extra continuam controle:

```ts
private isWahaControl(event: Event) {
  if (!isWahaEvent(event) || isMediaEvent(event)) return false;
  if (event.messageType === WAHA_POLL_VOTE_TYPE) return true;
  return event.messageType === 'text' && (storedWahaCommand(event.payload) !== null
    || (isBareWahaControl(event.messageText) && typedDecision(event.messageText) === null));
}
```

  - `processLockedEvent:315`: acrescentar `!wahaControl &&` à condição de `TEXT.unsupported` (voto nunca recebe "Consigo entender texto…").
  - `say`: opção `proposal: { actionId }` — dentro da transação chama `holdPending` (falhou → `ProposalUnavailableError`), enfileira o resumo com `enqueueText(input, tx)` e, criada a saída, `enqueuePoll({ ...input, logicalKey: pollKey(event.id), body: WAHA_PROPOSAL_POLL.name, assistantActionId: options.proposal.actionId, predecessorLogicalKey: key }, tx)`. Opção nova `codeFallback: { actionId; reference }` mantém o bloco atual de `bindReference` com texto `${body}\n\n${WAHA_CODE_FALLBACK_INTRO}\n${wahaCommandLines(reference)}`. `splitReply(..., Boolean(options.buttons) || Boolean(options.proposal) || Boolean(options.codeFallback))`.
  - `respond` (WAHA): `say(event, link, conversation, summary, key, { proposal: { actionId }, documents, finishEvents: batchIds })`. `sayWahaProposal` vira `sayWahaCodeFallback(event, link, conversation, body, key, actionId)`, com o mesmo laço de cinco gerações e `codeFallback`.
  - `hasProposalReply` (WAHA): procura a `POLL` com `logicalKey = pollKey(event.id)`, `conversationId`, `assistantActionId = actionId` e a outbox com o mesmo `assistantActionId`, sem exigir hash.
  - Reapresentação:

```ts
/** Voto ilegível, enquete não reconhecida ou resposta digitada fora das condições: reapresenta a MESMA proposta. Código só no último recurso. */
private async representProposal(event: Event, link: Link, conversation: Conversation, action: { id: string; summaryText: string | null; confirmationTokenHash: string | null }, prefix: string) {
  const key = replyKey(event.id);
  const body = [prefix, action.summaryText ?? ''].filter(Boolean).join('\n\n');
  const polls = await this.outbound.proposalPolls(action.id);
  try {
    if (polls.total < MAX_PROPOSAL_POLLS && !polls.failed) return await this.say(event, link, conversation, body, key, { proposal: { actionId: action.id } });
    if (action.confirmationTokenHash) return await this.say(event, link, conversation, TEXT.useSentCommand, key);
    return await this.sayWahaCodeFallback(event, link, conversation, body, key, action.id);
  } catch (error) {
    if (error instanceof ProposalUnavailableError) return this.say(event, link, conversation, TEXT.expired, key);
    throw error;
  }
}
```

  - `handleWahaCommand`: ação por `command.kind === 'REFERENCE'` ? `byReference(hash, scope)` : `byPoll(command.pollMessageId, { ...scope, connectionId: event.connectionId, activationId: event.activationId!, linkId: link.id, recipientId: event.senderId })`. Sem ação: no voto, com `actions.pending(conversation.id)`, `representProposal(..., TEXT.pollUnknown)`; senão `stale`. `POLL_VOTE_FAILED`: ação `AWAITING_CONFIRMATION` no prazo → `representProposal(..., TEXT.voteFailed)`; senão `TEXT.expired`/`TEXT.stale`. Ação `EXECUTED` com verbo diferente de `CONFIRMAR` → `TEXT.already`. Verbos: mesmo código de hoje (`confirmAction`, `reject`, `supersede` com `unexpired`).
  - `refuseBareControl`: com proposta pendente, `representProposal(event, link, conversation, pending, TEXT.usePoll)` e devolve `true`.
  - `handleTurn`, antes de `appendTurn` no ramo ativo (o ramo `legacyText` da Meta fica intacto):

```ts
if (isWahaEvent(last) && current.length === 1 && last.messageType === 'text' && !isMediaEvent(last)) {
  const verb = typedDecision(texts[0]);
  if (verb && pending) return this.handleTypedDecision(last, link, conversation, eligible, pending, verb, batchIds);
}
```

  - Novos métodos:

```ts
private typedScope(event: Event, link: Link, conversation: Conversation) {
  return { connectionId: event.connectionId, activationId: event.activationId!, linkId: link.id, recipientId: event.senderId,
    conversationId: conversation.id, companyId: conversation.companyId!, userId: link.userId };
}

/** Resposta digitada do vocabulário fechado: decide só sob as condições de 5.4; fora delas, reapresenta a proposta. */
private async handleTypedDecision(event: Event, link: Link, conversation: Conversation, eligible: CompanyOption[], pending: { id: string; summaryText: string | null; confirmationTokenHash: string | null }, verb: WahaVerb, batchIds: string[]) {
  if (!conversation.companyId || conversation.activationId !== event.activationId) return this.say(event, link, conversation, TEXT.stale, replyKey(event.id));
  const check = await this.actions.typedDecisionCheck(pending.id, this.typedScope(event, link, conversation),
    { occurredAt: event.providerOccurredAt ?? event.receivedAt, quote: storedQuote(event.payload) });
  if (check !== 'OK') {
    this.logger.log({ event: 'waha_typed_decision_refused', actionId: pending.id, reason: check });
    return this.representProposal(event, link, conversation, pending, TEXT.usePoll);
  }
  if (verb === 'CONFIRMAR') return this.confirmAction(event, link, conversation, eligible, pending.id, batchIds);
  const key = `nero-action:${pending.id}:${event.id}`;
  if (verb === 'CANCELAR') {
    if (!await this.actions.reject(pending.id, conversation.id, link.userId, { unexpired: true })) return this.say(event, link, conversation, TEXT.expired, key);
    await this.conversations.append(conversation.id, [{ role: 'TOOL', content: 'Usuário cancelou a proposta. Nada foi gravado.', source: 'SYSTEM' }]);
    return this.say(event, link, conversation, TEXT.canceled, key);
  }
  if (!await this.actions.supersede(pending.id, conversation.id, link.userId, { unexpired: true })) return this.say(event, link, conversation, TEXT.expired, key);
  await this.conversations.append(conversation.id, [{ role: 'USER', content: 'Quero corrigir a proposta.', source: 'TEXT', inboxEventId: event.id }]);
  return this.respond(event, link, conversation, eligible, batchIds, 'O usuário pediu para corrigir a proposta. Pergunte o que ele quer mudar e depois prepare uma nova proposta completa.');
}
```

  - `contextFor`: `confirmation: isWahaEvent(event) ? 'POLL' : undefined`.
- [ ] **Prompt.** Atualizar `NERO_PROMPT_VERSION` uma única vez (ex.: `2026-12-06.2`). Trocar `text` por `poll = input.confirmation === 'POLL'`. No modo enquete, complemento de `propor_operacoes`: `'o sistema mostra o resumo e uma enquete com Confirmar, Corrigir e Cancelar.'`; regra: `'- Você não confirma propostas. Só o usuário decide: tocando numa opção da enquete enviada com o resumo, ou respondendo só "sim"/"confirmar", "cancelar" ou "corrigir" logo depois do resumo — o sistema trata essas respostas, nunca você. Se ele pedir para confirmar dentro de outra frase, peça que toque em Confirmar na enquete. Nunca escreva comandos nem códigos de confirmação.'`
- [ ] **Executar** `npm run backend:test -- tests/.tmp-nero-waha/action-poll.test.ts tests/.tmp-nero-waha/action-controls.test.ts tests/.tmp-nero-waha/action-collision.test.ts tests/.tmp-nero-waha/action-command.test.ts tests/.tmp-nero-waha/action-meta.test.ts tests/nero-sales-conversation.test.ts tests/nero-sales-concurrency.test.ts` e `npm run backend:typecheck`. Esperado: verde; Meta sem mudança; nenhum código em claro em logs, histórico do modelo, `assistant_runs` ou `nero_messages`; nenhuma resposta "Consigo entender texto…" para votos.

### Tarefa 7.4 — Assinatura dos eventos, operação e homologação real

**Arquivos:**
- Modificar: `compose.waha.yaml:64`, `docs/operations/nero-whatsapp-waha.md:191` e seção de diagnóstico, `.env.example` (só se listar eventos).
- Relatório: `docs/superpowers/reviews/2026-12-06-nero-waha.md`.

- [ ] **Assinar os eventos.** `WHATSAPP_HOOK_EVENTS: message,message.ack,session.status,poll.vote,poll.vote.failed`. No roteiro: a configuração de webhook **da sessão** precisa listar os mesmos eventos (a sessão pode sobrescrever o padrão global; a sessão de desenvolvimento `default` já criada precisa ser atualizada); votos usam o mesmo HMAC; reapresentação no máximo 3 vezes; código só no último recurso; vocabulário da resposta digitada; logs `waha_poll_*`/`waha_typed_decision_*` só com IDs internos.
- [ ] **Validar o Compose.** Os dois `docker compose ... config --quiet` da Tarefa 6.1. Esperado: válido, sem segredos impressos.
- [ ] **Regressão.** Comandos da Tarefa 6.2 com os novos arquivos temporários.
- [ ] **Copiar para a main.** Copiar os arquivos de produto alterados nesta etapa (e a migration `0067` com snapshot e journal) para `C:\Users\pedro\Documents\GitHub\GestaoNF`, conferindo que nenhum coincide com trabalho não relacionado da main; aplicar `db:migrate` no banco de desenvolvimento só com o aval de Pedro.
- [ ] **Homologação real (Pedro).** Capturar só campos sanitizados.
  1. A chave `read/send` permite `sendPoll`.
  2. O resumo chega antes da enquete; a enquete é de opção única.
  3. Formato real do voto: (3.1) `me.id` no envelope; (3.2) `poll.id` igual ao ID devolvido pelo `sendPoll` e gravado na saída; (3.3) `vote.from` como `@lid`; (3.4) unidade de `vote.timestamp`; (3.5) ID do voto ao trocar o voto; (3.6) **se chega também um evento `message` para o voto**; (3.7) se o GOWS preenche `replyTo.id` ao citar o resumo e a enquete, e em que formato.
  4. Votar Confirmar grava uma vez; trocar o voto não grava de novo.
  5. Votar Corrigir, digitar a correção, votar na enquete nova: grava o corrigido; votar na enquete antiga não age.
  6. Votar Cancelar.
  7. Recriar o contêiner com o volume preservado entre a proposta e o voto e observar se chega `poll.vote.failed`, seguido da reapresentação e de um voto válido.
  8. Verbo com token extra reapresenta a proposta.
  9. ACK da enquete registrado.
  10. Pelo menos um celular Android ou iPhone e, se usado, o WhatsApp Web.
  11. "sim" logo após a proposta grava; "sim" depois de outra fala do Nero reapresenta; "sim" citando o resumo grava; "ok" logo após a proposta grava; "beleza" não grava.

  **Bloqueio:** divergência em 3.1, 3.2 ou 3.6 volta ao Arquiteto antes de qualquer ajuste; não relaxar nenhuma checagem. Se 3.7 falhar (ID ausente), registrar e seguir: citação sem ID só reapresenta.
- [ ] **Distinguir a evidência.** A aprovação simulada não substitui o item 3 real. Registrar A4 e A5 separadamente no relatório.

## Apêndice — Exemplos executáveis de teste

Os exemplos abaixo são arquivos a criar **somente durante a implementação** e remover após revisão conforme a regra do projeto. Os imports referem-se aos módulos novos definidos nas tarefas 1.1 e 2.1. No módulo de HMAC, importar `createHmac` e `timingSafeEqual` de `node:crypto`; no gerador de referência da etapa 4, importar `randomInt` da mesma biblioteca.

Arquivo temporário `backend/tests/nero-waha-config.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseWhatsAppProvider } from '../src/whatsapp/whatsapp-config.js';

describe('seleção explícita do transporte', () => {
  it.each([undefined, '', ' ', 'OFF'])('desliga com %s', (value) => {
    expect(parseWhatsAppProvider(value)).toBe('OFF');
  });
  it.each(['WAHA', 'META'] as const)('aceita %s explicitamente', (value) => {
    expect(parseWhatsAppProvider(value)).toBe(value);
  });
  it('recusa valor desconhecido', () => {
    expect(() => parseWhatsAppProvider('AUTO')).toThrow('WHATSAPP_PROVIDER inválido');
  });
});
```

Arquivo temporário `backend/tests/nero-waha-hmac.test.ts`:

```ts
import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { hasValidWahaHmac } from '../src/whatsapp/waha-webhook.js';

it('verifica HMAC sobre os bytes UTF-8 originais', () => {
  const raw = Buffer.from('{ "text": "Olá" }\n', 'utf8');
  const secret = 'nero-waha-secret-fixture';
  const signature = createHmac('sha512', secret).update(raw).digest('hex');

  expect(hasValidWahaHmac(raw, signature, 'sha512', secret)).toBe(true);
  expect(hasValidWahaHmac(Buffer.from('{"text":"Olá"}'), signature, 'sha512', secret)).toBe(false);
  expect(hasValidWahaHmac(undefined, signature, 'sha512', secret)).toBe(false);
  expect(hasValidWahaHmac(raw, 'a'.repeat(127), 'sha512', secret)).toBe(false);
  expect(hasValidWahaHmac(raw, signature, 'sha256', secret)).toBe(false);
});
```

```powershell
npm run backend:test -- tests/nero-waha-config.test.ts tests/nero-waha-hmac.test.ts
```

Antes das tarefas correspondentes, esperar falha por módulo ou export ausente. Depois, esperar oito casos aprovados. Nos testes Fastify da tarefa 2.1, complementar com `app.inject`, payload de texto nos mesmos bytes UTF-8 e `content-type: application/json`, verificando status e contagens de inbox/outbox. Nos testes de banco das demais etapas, usar as receitas de contexto, concorrência, estado inicial e resultado especificadas em cada tarefa; não substituir os efeitos reais em PostgreSQL/Redis por asserções de mocks. Estes exemplos não foram executados no planejamento.

## Conferência final do documento

| Critério da Spec | Tarefas que o implementam e verificam |
|---|---|
| A1 — Docker exclusivo e duas topologias locais | 6.1; isolamento de teste nas regras iniciais |
| A2 — Dashboard administrativo e vínculo por código | 1.1, 2.2, 6.1 e 6.2 |
| A3 — Identidade comprovada e revogação por empresa | 2.2 e homologação 6.2 |
| A4 — Empresa contextual e decisão da proposta (enquete, resposta digitada, código como último recurso) | 4.1 e 7.1–7.4 |
| A5 — Deduplicação, ACK e incerteza sem reenvio | 2.1, 3.1 e 3.2 |
| A6 — Mídia autorizada e PDF temporário limitado | 5.1 e 5.2 |
| A7 — Legado Meta, revínculo e corte explícito | 1.1, 1.2, 3.2 e regressão 6.2 |
| A8 — Evidência real e produção separada | 6.1 e homologação/revisão integrada 6.2 |

O planejamento foi produzido pelo Arquiteto e revisado pelo coordenador, com retorno dos ajustes de contrato ao mesmo Arquiteto. Isso é revisão do documento, não revisão independente de uma implementação. A existência das tarefas, exemplos ou digests não comprova execução de código, alteração de banco, subida de WAHA ou homologação WhatsApp.

### Suposições

O journal é reconfirmado ao iniciar cada etapa de schema. O número central e os usuários de teste são providos para a homologação real. A imagem está identificada por manifesto, enquanto as capacidades da sessão e os limites efetivos dos arquivos continuam sendo critérios de ensaio.

### Perguntas em aberto

Nenhuma para iniciar a implementação quando ela for solicitada. Homologação real depende de pareamento no próprio dashboard e de um segundo número de teste.

### Fora do escopo

Novo painel administrativo no GestãoNF, escolha de empresa por enquete, envio proativo do código quando a enquete falha, remoção dos botões Meta ou do comando com código, troca do QR de cliente, importação de histórico, envio proativo, operação simultânea WAHA/Meta, fallback automático, provisionamento de VPS e alteração do número definitivo.

