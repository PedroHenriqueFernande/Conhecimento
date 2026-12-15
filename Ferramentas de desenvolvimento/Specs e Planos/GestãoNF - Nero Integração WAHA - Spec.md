---
tipo: spec
projeto: "[[GestãoNF]]"
funcionalidade: Nero Integração WAHA
data: 2026-12-05
status: aprovada
aprovada_em: 2026-12-05
---

# GestãoNF - Nero Integração WAHA - Spec

**Estado:** aprovada por Pedro em 05/12/2026 para elaboração do Plan. O pedido atual é apenas de planejamento.  
**Projeto:** [[GestãoNF]] · [[GestãoNF - Nero]]  
**Repositório:** `C:\Users\pedro\Documents\GitHub\GestaoNF`  
**Base aplicada:** Princípios de Engenharia e Engenharia Backend, pelo Arquiteto. Investigação do código e documentação oficial; nenhuma homologação real foi executada nesta etapa.

## 1. Objetivo e decisões

Usar WAHA como transporte principal do Nero, começando no Docker local com um contêiner exclusivo, IP privado próprio e uma sessão ligada ao número central do Nero. Em produção futura, o WAHA ficará em VPS com IP público de saída dedicado. A aplicação preserva a integração Meta como legado, reativável por escolha explícita da operação.

### 1.1. Decisões confirmadas pelo usuário

- WAHA passa a ser a integração principal; Meta permanece como legado para possível uso futuro, sem ser dependência operacional do WAHA.
- O ambiente atual é local. Não provisionar VPS nem exigir IP público dedicado para desenvolver ou homologar localmente.
- O WAHA terá um contêiner exclusivo e endereço privado próprio na rede Docker. O IP público dedicado fica para produção.
- Um número central do Nero recebe as mensagens de todos os usuários. Não conectar uma sessão WAHA para o WhatsApp de cada cliente.
- O vínculo do usuário permanece por mensagem com o código temporário visível e confirmação no GestãoNF. Não ocultar ou encurtar o código e não exigir pré-cadastro do telefone esperado.
- **O QR administrativo de pareamento fica exclusivamente no próprio dashboard do WAHA neste escopo.** O GestãoNF não terá nova tela, botão ou endpoint administrativo para exibir esse QR ou controlar a sessão.

O percurso do cliente permanece o atual. Ele escolhe a empresa em `/nero`, gera o QR Code ou usa **Abrir no WhatsApp**, envia a mensagem pré-preenchida com o código temporário visível e confirma o número no GestãoNF. O código continua aleatório, com validade de dez minutos, e a mensagem continua:

> Quero vincular minha empresa {nome da empresa} ao meu secretário virtual, meu código é {código}.

O QR Code administrativo do WAHA conecta o **número central** ao contêiner. O QR Code de `/nero` abre uma conversa com esse número. O cliente continua usando o próprio WhatsApp como remetente.

### 1.2. Decisões técnicas aprovadas nesta Spec

1. **A ativação do WAHA cria uma conexão de plataforma própria.** Quem já usava o Nero pela Meta repete o vínculo por empresa pelo fluxo atual. Dados, consentimentos e histórico Meta permanecem associados à conexão original.
2. **No WAHA, a decisão sobre gravações usa enquete de opção única ligada à proposta.** O WAHA documenta botões como depreciados e listas como frágeis; a enquete (`sendPoll`) e os eventos `poll.vote`/`poll.vote.failed` são suportados pelo GOWS. Cada proposta sai como resumo em texto seguido da enquete "Posso gravar?" com **Confirmar**, **Corrigir** e **Cancelar**: um toque decide, sem código visível. A pessoa continua podendo digitar a próxima instrução, e respostas curtas de um vocabulário fechado ("sim", "cancelar", "corrigir"…) decidem sob as condições da seção 5.4. O comando de texto com referência permanece só como último recurso. A Meta mantém seus botões como legado; o código desses botões não é removido. Decisão de Pedro em 06/12/2026, na homologação real, substituindo a versão aprovada em 05/12. [Enquetes WAHA](https://waha.devlike.pro/docs/how-to/polls/) · [Botões do WAHA](https://waha.devlike.pro/docs/how-to/send-messages/#send-buttons).

Essas duas consequências foram propostas na revisão da Spec e passaram a integrar o escopo com a aprovação do documento por Pedro em 05/12/2026.

## 2. Contexto do sistema

A Meta entra por `backend/src/whatsapp/meta-webhook.controller.ts:9`, e `whatsapp-ingress.service.ts:60` grava inbox e outbox. O dispatcher alimenta o BullMQ. `assistant/nilo.service.ts` agrupa mensagens, resolve a empresa e planeja ou executa respostas. `whatsapp-send.service.ts:49` chama diretamente o cliente Meta. `whatsapp-link.service.ts:21` configura o número pela Meta e, a partir da linha 88, gera e confirma o desafio.

O schema de `whatsapp_connections` exige dados Meta (`backend/database/src/schema.ts:1273`). Os vínculos e as mensagens carregam `connectionId`. Isso já fornece a fronteira entre transportes. O domínio de documentos também está acoplado: `assistant/documents/document-delivery.ts:24` prepara PDF via upload Meta, e os serviços de áudio e anexos consomem o cliente de mídia Meta. A nota [[GestãoNF - Nero]] descreve uma fase anterior. O código atual inclui recebimento de arquivos, anexação e envio de PDF de relatório.

Permanecem como base a inbox/outbox em PostgreSQL, filas BullMQ, vínculo por usuário e empresa, escopo e permissões, transações de ações, histórico de conversa, áudio, arquivos, relatórios em PDF e retenção do Nero.

O checkout contém alterações concorrentes de filtros de empresa, incluindo `frontend/src/features/nilo/NiloPage.tsx`. A implementação futura deve preservar essas mudanças e conferir o estado real do código antes de alterar a integração. Esta Spec não altera nem avalia a conclusão daquela funcionalidade.

## 3. Arquitetura e infraestrutura

```mermaid
flowchart LR
  C["WhatsApp do cliente"] <--> N["Número central do Nero"]
  N <--> W["WAHA: contêiner exclusivo"]
  W -->|"Webhook assinado"| A["API GestãoNF"]
  A --> B["PostgreSQL: inbox e outbox"]
  B --> J["BullMQ e worker do Nero"]
  J -->|"Texto, documentos e leitura de mídia autorizada"| W
```

A integração fica no módulo `whatsapp` existente. Adaptadores Meta e WAHA traduzem entrada, saída, erros e mídia. As políticas do Nero continuam no GestãoNF. As mensagens funcionam de forma reativa, em resposta a uma conversa individual iniciada pelo remetente.

Usar uma única sessão WAHA com **GOWS como engine de referência**, versão e imagem fixadas na homologação. A release `2026.11.1` é referência pesquisada. O Plan deve verificar a imagem e o digest para a arquitetura do host. O contêiner usa volume próprio de sessão, com permissão restrita e backup protegido. O GestãoNF usa chave dedicada e limitada à sessão e às operações de que precisa. [GOWS](https://waha.devlike.pro/docs/engines/gows/) · [Releases](https://github.com/devlikeapro/waha/releases) · [Chaves WAHA](https://waha.devlike.pro/docs/how-to/security/).

O **dashboard próprio do WAHA permanece habilitado**, autenticado e publicado apenas no loopback (`127.0.0.1`) nos dois modos locais, inclusive no Compose completo. O operador faz o pareamento e eventual reconexão por esse dashboard. O QR administrativo e as credenciais de administração não são repassados ao frontend do GestãoNF. A aplicação não automatiza logout ou novo pareamento diante de falhas transitórias. Em produção futura, o acesso administrativo deve ocorrer pela rede privada ou túnel autenticado.

- **Docker local, modo completo.** Rede bridge dedicada com IP privado configurável e exclusivo para o WAHA. Somente o WAHA e os serviços que precisam falar com ele participam dessa rede. API e worker usam DNS do serviço. PostgreSQL, Redis e frontend permanecem na rede da aplicação. A bridge tem saída para internet.
- **Docker local, API/worker no host.** O host acessa WAHA por porta configurável vinculada ao loopback, por exemplo `3002` quando livre. O webhook usa um endereço do host acessível pelo contêiner, como `host.docker.internal` no Docker Desktop. O modo HTTPS local exige certificado confiável e compatível com o hostname usado no callback; não desabilitar a validação TLS. A porta do frontend, `3001`, e a da API, `4030`, permanecem disponíveis conforme o Compose atual.
- **Produção futura.** WAHA em VPS própria, comunicação privada entre a VPS e os serviços do GestãoNF, sem publicar API ou painel WAHA na internet. A VPS fornece o IP público de saída. Um IP adicional só será necessário se a saída do WAHA tiver de diferir do IP principal da VPS. Nesse caso, o roteamento e o SNAT dependem do provedor e do Docker. A validação de produção verifica o endereço observado saindo do contêiner, inclusive IPv6 quando habilitado. [Rede bridge e SNAT do Docker](https://docs.docker.com/engine/network/port-publishing/#masquerade-or-snat-for-outgoing-packets).

O IP privado exclusivo no Docker não constitui um IP público adicional. O isolamento local não depende de contratar ou simular um endereço público.

O adaptador reutiliza o processamento existente. Substituir toda a camada WhatsApp perderia garantias de fila e vínculo já construídas. Reutilizar o mesmo registro de conexão para os dois provedores misturaria identificadores históricos, consentimentos e tentativas. Um serviço adicional entre o GestãoNF e o WAHA duplicaria a fronteira de integração.

## 4. Responsabilidades no código

Os caminhos abaixo são relativos a `backend/src/`, salvo indicação diferente. São limites de responsabilidade para a solução; o detalhamento de arquivos novos e tarefas pertence ao Plan.

| Área | Responsabilidade |
|---|---|
| `whatsapp/`, configuração e `whatsapp.module.ts` | Selecionar o provedor em API e worker. Traduzir mensagens, ACKs, mídia e estados externos. Preservar clientes e rota Meta. |
| `whatsapp-ingress.service.ts` e nova entrada WAHA | Autenticar no controller, normalizar eventos e gravar inbox/outbox de forma comum. Manter a proveniência da conexão. |
| `whatsapp-link.service.ts` e regras de identidade WAHA | Determinar a conexão da plataforma, validar remetente, capturar candidato, confirmar e revogar o vínculo com as políticas atuais. |
| `whatsapp-send.service.ts`, `whatsapp-outbound.service.ts` e worker | Revalidar acesso e conexão, enviar pelo adaptador original da mensagem, tratar concorrência, ACK e término de tentativas. |
| `assistant/nilo.service.ts`, `assistant/actions/` e `assistant/company-selection.ts` | Adaptar escolhas e comandos à capacidade do transporte, mantendo uma regra de autorização e execução. |
| `assistant/audio/`, `assistant/media/`, `assistant/documents/` e retenção | Consumir referências de mídia do transporte, preservar limites e propriedade dos arquivos, guardar e limpar a preparação temporária de documentos WAHA. |
| `backend/database/src/schema.ts`, migração e Compose | Isolar dados dos provedores, estender os contratos persistidos e adicionar ambiente WAHA isolado. |
| `frontend/src/features/nilo/` e contratos HTTP, se necessários | Preservar o vínculo e apresentar falhas de entrega compatíveis com os novos resultados, sem painel administrativo WAHA. |

## 5. Fluxos e regras

### 5.1. Sessão e ingresso

O operador pareia o número central **no dashboard do WAHA** e verifica que a sessão esperada está operacional e corresponde à conta configurada. Só eventos autenticados da sessão e da conta autorizadas entram. O webhook recebe `message`, `message.ack`, `session.status`, `poll.vote` e `poll.vote.failed`. Apenas `message` individual recebido de terceiros pode criar um turno de conversa; um voto só decide a proposta ligada à sua enquete. Mensagens próprias, grupo, status, canais, listas de transmissão e histórico anterior à ativação são ignorados também no backend. A ativação fixa um marco de tempo para que sincronizações antigas nunca sejam tratadas como novas solicitações. A entrada responde com sucesso depois da persistência durável. Erros transitórios de persistência admitem retry do remetente. [Eventos WAHA](https://waha.devlike.pro/docs/how-to/events/) · [Filtro de sessões](https://waha.devlike.pro/docs/how-to/sessions/#ignore).

Mensagens próprias não criam turnos, mas eventos `message.ack` das saídas da própria sessão continuam válidos para atualizar a entrega. Distinguir o tipo de evento antes de filtrar `fromMe`. Eventos de alteração, exclusão, reação e conteúdo citado não são novas solicitações nem autorização de operações. A ausência de metadados suficientes para determinar origem ou identidade não pode ser compensada por inferência do modelo.

### 5.2. Identidade e vínculo

A chave canônica WAHA usada pelo domínio é o telefone validado do remetente, normalizado para os formatos internos já usados pelo vínculo e pela UI. O endereço do chat e o identificador externo da mensagem continuam separados. Para `@lid`, usa-se uma associação previamente verificada na conexão ou o mapeamento fornecido pela sessão WAHA autenticada. O ID opaco jamais é interpretado como telefone. Se o WAHA ainda não fornecer a correspondência, o evento pode orientar nova tentativa, mas fica impedido de criar candidato, acessar ferramentas ou baixar arquivos. Conflitos entre identidades conhecidas exigem revalidação. O endereço de resposta é o chat direto do próprio evento, verificado contra a mesma identidade, evitando montar endereços a partir do telefone por suposição. [Contatos e LIDs](https://waha.devlike.pro/docs/how-to/contacts/#api---lids).

A resolução ocorre antes de agrupar rajadas ou autorizar efeitos. Pode ocorrer no worker, com rejeição segura e nova tentativa limitada quando o WAHA estiver indisponível. O código do desafio recebido em texto direto identifica uma solicitação ainda válida daquela conexão. O backend valida a propriedade do número, modo de vínculo e acesso à empresa. O candidato só se torna vínculo após confirmação do usuário autenticado na empresa correta. Os modos de novo número e número já verificado, a regeneração de QR e a desvinculação permanecem disponíveis. O código não entra em prompts, respostas ou logs.

### 5.3. Escolha de empresa

No WAHA, quando houver mais de uma empresa disponível, usar lista numerada em texto. A escolha resolve a posição na lista que o Nero apresentou para aquela conversa e revalida a associação e a permissão atuais. Mudanças na lista não reinterpretam uma posição antiga como outra empresa. A seleção fora do contexto válido solicita nova escolha.

### 5.4. Confirmação de ação

*(Revisada em 06/12/2026 — enquete e resposta digitada; ver decisão 1.2.2.)*

**Apresentação.** No WAHA, a proposta sai num único commit, sob trava da proposta pendente: o resumo determinístico em texto, sem código, terminando com "Vale por 10 minutos. Se quiser mudar algo, é só me dizer."; e a enquete "Posso gravar?" com Confirmar, Corrigir e Cancelar (opção única), ligada à proposta pela própria saída (`assistant_action_id`), com o resumo como predecessor. A enquete só é despachada com a proposta pendente e no prazo e com o resumo aceito pelo WAHA; o ID externo devolvido identifica a enquete.

**Voto.** Um voto age sobre a proposta somente quando: a enquete é desta conexão e ativação, foi enviada pelo próprio número (`poll.fromMe`) e tem ID comprovado; quem vota é a identidade canônica à qual a enquete foi enviada, com vínculo ativo; a proposta é da mesma conversa, empresa e usuário; e valem o prazo de dez minutos e a máquina de estados atual. A confirmação usa o serviço transacional existente e executa no máximo uma vez. Corrigir invalida a proposta antes de o modelo preparar a próxima. Votos repetidos, trocados, retirados ou feitos depois da decisão não geram nova gravação; a primeira decisão processada vale. Voto em enquete de outra proposta, conversa, empresa, pessoa ou ativação não age.

**Resposta digitada.** Também decide a proposta uma resposta digitada do vocabulário fechado — confirmação: "sim", "ok", "pode", "confirmar", "confirmo", "confirma", "grava/gravar", "pode gravar/confirmar/lançar/salvar", "sim, pode gravar"; cancelamento: "cancelar", "cancela", "cancelo", "não", "não grava", "deixa pra lá", "esquece"; correção: "corrigir", "corrige", "quero corrigir". A comparação ignora caixa, acentos, pontuação final e um conjunto fechado de emojis finais (👍 ✅ ✔ 👌 🙏, com tons de pele). A decisão só ocorre quando todas valem:
- a mensagem é texto digitado e está sozinha na rajada;
- existe uma proposta pendente e no prazo nesta conversa, empresa, usuário, vínculo e ativação;
- o resumo dela já foi aceito pelo WAHA antes do horário da mensagem;
- nenhuma outra fala do Nero ao usuário veio depois da apresentação (salvo respostas sobre essa mesma proposta), **ou** a mensagem cita o resumo, a enquete ou o texto com código dessa proposta.

"Ok" e "pode" entram por decisão de Pedro (06/12/2026). Quando o mesmo remetente tem um vínculo de empresa aguardando confirmação no GestãoNF, "ok" segue o fluxo de vínculo e não decide a proposta. Fora dessas condições, havendo proposta pendente, o Nero reapresenta a proposta; sem proposta pendente, a mensagem segue ao modelo. Emoji isolado, frases com outras palavras, fala transcrita, legenda e citação de outra mensagem nunca gravam. A citação é identificada só pelo ID da mensagem citada, nunca pelo texto citado. Texto fora do vocabulário vai ao modelo; uma correção gera nova proposta e invalida a anterior.

**Reapresentação.** O Nero reapresenta a proposta pendente (frase de abertura, resumo e nova enquete da mesma proposta) quando o voto é ilegível (`poll.vote.failed`), quando o voto é numa enquete não reconhecida ou quando a resposta digitada não cumpre as condições acima. Limite de três enquetes por proposta, e só em resposta a uma mensagem do usuário — sem envio proativo e sem reenvio de saída `UNKNOWN`.

**Último recurso: comando com referência.** Depois do limite, ou se uma enquete foi comprovadamente recusada, o Nero envia uma vez por proposta o resumo com `CONFIRMAR <referência>`, `CORRIGIR <referência>` e `CANCELAR <referência>`, com as regras aprovadas em 05/12: o servidor gera por fonte criptográfica uma referência de dez caracteres uniformes do alfabeto Crockford Base32 `0123456789ABCDEFGHJKMNPQRSTVWXYZ`, distinta do código de vínculo; a comparação ignora maiúsculas e espaços externos, sem substituir caracteres, e exige o comando inteiro no texto direto; o parser determinístico fica antes do agrupamento e da IA; o hash identifica a proposta na mesma conversa, empresa, usuário e conexão; o texto de entrada é mascarado.

**Persistência.** As saídas da proposta (resumo, enquete ou texto com código) e a outbox registram referência interna à ação no mesmo commit, preservando a verificação de commit incerto. A associação é interna, sem expor UUID na conversa. A referência do último recurso reutiliza `assistant_actions.confirmationTokenHash`, com unicidade parcial dos hashes não nulos, mantidos enquanto o registro existir; colisão emite nova referência; nenhuma cópia do código em claro fora do texto de saída sujeito à retenção.

O caminho legado Meta mantém seus botões, controles e formatos atuais. As regras de enquete, vocabulário e último recurso valem só para o transporte WAHA e ficam no texto determinístico, sem depender de instrução gerada pela IA.

### 5.5. Mídia

Desativar download automático do WAHA para eventos e buscas genéricas. Após a autorização, o worker solicita a mídia pela identidade, chat e mensagem já persistidos, confere tipo, tamanho e conteúdo com os limites atuais e só aceita origem/path do WAHA configurado para a transferência. A camada mantém prazo, permissão, cotas e validação existentes de áudio e anexos. O cache WAHA tem vida finita e distinta do armazenamento de arquivos do GestãoNF. O padrão documentado de 180 segundos conta a partir do download local e não serve como garantia de retenção do histórico do provedor. [Download sob demanda](https://waha.devlike.pro/docs/how-to/chats/#get-message-by-id) · [Armazenamento e vida útil da mídia](https://waha.devlike.pro/docs/how-to/storages/).

Para PDF de relatório, o worker WAHA envia por `sendFile` com bytes e legenda, usando uma referência temporária persistida no GestãoNF. O payload binário fica criptografado em tabela de preparação no PostgreSQL, com chave separada da integração e dos e-mails, associação a empresa, usuário, vínculo e conversa e prazo de uma hora para envio. Esse armazenamento usa a infraestrutura já existente e permite recuperação em qualquer worker, sem exigir R2 ou volume de arquivos compartilhado. A criptografia usa os recursos nativos do Node e formato autenticado, com versão e identificação da chave.

O limite inicial é **25 MiB por PDF WAHA** e **250 MiB agregados por ambiente**, com reserva atômica de capacidade para impedir ultrapassagem por jobs concorrentes. Uma configuração pode reduzir esses tetos; ampliá-los exige nova validação de capacidade. Antes da ativação, homologar o limite efetivo do request, incluindo a expansão base64 e o proxy, com rejeição segura se ele for menor. Exceder limite ou capacidade não pode publicar referência sem bytes nem criar uma mensagem de sucesso. O limite legado Meta permanece independente.

O armazenamento dura o necessário para a outbox e sobrevive à reinicialização. Ao completar uma hora, novas leituras e novas tentativas de envio ficam imediatamente impedidas. Apagar o binário no desfecho e varrer expirados e órfãos no startup do worker e a cada cinco minutos, sem depender da rotina de retenção de trinta dias. Uma expiração encerra as mensagens ainda não despachadas e suas dependências com motivo explícito. Se a tentativa já foi despachada, a expiração ou remoção dos bytes não prova ausência de envio: manter a trilha de tentativa e a reconciliação da seção 5.6, inclusive `UNKNOWN` quando aplicável, sem repetir a chamada. O caminho de relatórios funciona em local mesmo quando R2 estiver desligado. Anexos de venda continuam seguindo a configuração R2 atual. Dados de documento, bytes e URLs jamais são incluídos em logs ou Redis. [Envio de arquivos WAHA](https://waha.devlike.pro/docs/how-to/send-messages/#send-file).

### 5.6. Entrega e falhas

O worker confere provedor, sessão, destinatário e acesso antes de cada envio. Uma tentativa durável tem dono e prazo, e entra em `SENDING` antes da chamada HTTP, o que impede jobs concorrentes de enviar a mesma saída. Retentativas são limitadas e reservadas a falhas que comprovem rejeição antes de aceitação. Se o WAHA puder ter aceitado a mensagem antes de perder a resposta, ou se o worker cair entre chamada e commit, o resultado fica classificado como incerto. Um lease expirado não autoriza nova chamada: a tentativa permanece em reconciliação por até **cinco minutos desde seu início**. O worker reconcilia somente com evidência inequívoca que associe a tentativa ao identificador externo.

Sem prova ao fim dessa janela, persistir `UNKNOWN`, finalizar a outbox sem reagendamento, remover a preparação temporária e encerrar dependências com motivo explícito. Registrar código sanitizado `WAHA_DELIVERY_UNCONFIRMED` e métrica distinta de falha confirmada. Nunca reenviar automaticamente uma saída sem evidência de rejeição antes da aceitação. Isso evita duplicação pelo sistema sem prometer entrega exatamente uma vez no WhatsApp. Um ACK posterior só corrige `UNKNOWN` quando houver correlação segura, sem gerar novo envio.

O ACK do WAHA pode chegar antes do identificador ser salvo pelo worker. Persistir a evidência e aplicá-la quando houver correlação. ACK servidor equivale a enviado, dispositivo a entregue, e leitura/reprodução a lido. `PENDING` não confirma entrega, e `ERROR` não rebaixa uma entrega ou leitura já comprovada. Desconexões suspendem tentativas para a sessão, sinalizam indisponibilidade e deixam a fila retomar com prazo e revalidação. Propostas vencidas, eventos de uma conexão que deixou de operar e respostas expiradas não são enviados depois da retomada. O status operacional da sessão fica separado da configuração e dos vínculos da plataforma.

## 6. Contratos e compatibilidade

- **Contrato de runtime.** `WHATSAPP_PROVIDER` possui valores `WAHA`, `META` e `OFF`. Ausência de seleção significa `OFF`; credenciais `META_*` existentes não ativam o legado sozinhas. O perfil local WAHA seleciona `WAHA` explicitamente. Seleção efetiva idêntica na API e no worker. WAHA exige base URL, sessão, identificação da conta central, número público exibido, chave de API e segredo HMAC próprios. A configuração Meta continua operacional mediante seleção explícita `META`, credenciais válidas e registro da conexão apropriada. Uma instalação que deva continuar na Meta precisa declará-la na configuração. Falha de configuração é identificável e não promove troca automática de provedor.
- **Webhooks.** Nova rota `POST /integrations/whatsapp/waha/webhook`. HMAC SHA-512 verificado no corpo original com comparação em tempo constante antes de interpretar o evento. O timestamp do header é diagnóstico, pois o HMAC documentado é do corpo. Validar esquema, tamanho, sessão, conta, tipo e data do evento. O caminho Meta mantém rota e assinatura próprias. [Contrato HMAC WAHA](https://waha.devlike.pro/docs/how-to/events/#hmac-authentication). `poll.vote` e `poll.vote.failed` passam pelos mesmos HMAC, limite de corpo, sessão, engine e conta, e exigem `poll.fromMe=true`, `vote.fromMe=false`, chat direto, horário (segundos ou milissegundos) posterior à ativação e, em `poll.vote`, exatamente um rótulo conhecido; lista vazia (voto retirado) é ignorada. A sessão WAHA precisa assinar esses eventos.
- **Eventos internos.** Mensagem de entrada carrega `connectionId`, identificador original opaco, endereço de chat, remetente resolvido ou identidade nativa a resolver, horário do provedor, tipo e metadados mínimos de mídia. ACK carrega conexão, identificador da mensagem, estado e horário. Validação e bounds de identificadores cobrem os formatos reais da release homologada. A unicidade por conexão e identificador da mensagem preserva deduplicação entre retries, sem usar o ID do envelope. Identificadores legados permanecem intactos. O voto vira entrada `POLL_VOTE` com ID `vote:<id>:<ms>` ou `vote-failed:<id>:<ms>`, payload só com a enquete e o verbo (nunca o texto das opções), e segue o mesmo pipeline de identidade, geração e prazo, fora da rajada de texto e do histórico do modelo. A entrada de texto WAHA guarda, quando houver citação, só `quote: { messageId | null }`, nunca o conteúdo citado.
- **Banco.** `whatsapp_connections` ganha discriminador `META | WAHA`, referência da sessão e identidade da conta aplicáveis ao WAHA. Registros existentes são classificados como `META`. Valores obrigatórios e índices respeitam o provedor e o ambiente. Apenas uma conexão de plataforma fica habilitada para ingressar e enviar em cada ambiente. IDs externos originais, `connectionId`, associações, históricos e dados de auditoria continuam em seus registros originais. O caminho WAHA guarda endereços e aliases onde necessários, com unicidade dos ativos e sem transferir propriedade automaticamente. Preparação de PDF usa referência discriminada por transporte e bytes temporários fora de `whatsapp_outbound_messages`. O documento Meta mantém `mediaId`. A retenção remove a preparação WAHA sem assumir expiração do `media_id` da Meta. `whatsapp_outbound_messages` aceita o tipo `POLL`; uma `POLL` exige proposta, chat, conversa e vínculo (migration `0067`).
- **Estados de envio.** Preservar `QUEUED`, `SENDING`, `SENT`, `DELIVERED`, `READ`, `FAILED` e `CANCELED`; acrescentar `UNKNOWN` ao contrato e à constraint para incerteza WAHA. `SENDING` exige tentativa durável com dono e início; `UNKNOWN` é terminal para o agendamento e continua sujeito à retenção de trinta dias. Dependências de uma saída `UNKNOWN` devem terminar explicitamente, sem espera infinita. O status interno distingue aceitação incerta de falha comprovada.
- **HTTP do produto.** Os contratos de `status`, `challenges`, `confirm`, desvinculação e `undelivered` permanecem compatíveis. `displayPhoneNumber` usa a conexão selecionada. Mensagens técnicas que hoje exigem integração oficial podem informar indisponibilidade do canal sem citar um fornecedor. `NiloPage.tsx` continua usando estado da solicitação, expiração e confirmação por empresa. `UNKNOWN` fica visível na operação com significado de entrega não confirmada e não é apresentado como falha comprovada no endpoint atual de não entregues. O dashboard do WAHA é a única interface de QR administrativo neste escopo.
- **Troca e retorno.** O corte encerra a ingestão e a escrita concorrentes do transporte anterior e resolve ou fecha suas pendências antes de ativar o novo. Jobs e mensagens continuam associados ao provedor original. Desafios e ações pendentes de uma conexão desativada não autorizam efeitos após a troca. Retorno à Meta é decisão operacional explícita e usa a configuração e os vínculos originais ainda válidos, sem sobrescrever ou reenviar dados WAHA. Disponibilidade simultânea do número nos dois modos não é premissa. A migração usa expansão do banco para preservar dados e possibilitar retorno controlado.

## 7. Riscos e respostas operacionais

| Risco | Resposta exigida |
|---|---|
| LID sem telefone comprovado, troca de identidade ou colisão | Identidade validada antes de autenticar o vínculo. Bloqueio seguro da ação enquanto a identidade for ambígua. Homologação com conta sem contato salvo. |
| Instabilidade de sessão, mudança de contrato ou bloqueio do número central | Engine e imagem fixados, chave/volume protegidos, recuperação pelo dashboard do operador, alertas e ensaio de religamento. IP dedicado atende à infraestrutura, sem garantia de disponibilidade do serviço externo. |
| Reenvio de webhook, sincronização de histórico e ACK atrasado | Proveniência, marco de ativação, unicidade, transições monotônicas e reconciliação por ID. |
| Queda do worker ou perda da resposta WAHA após envio | Tentativa persistida, classificação explícita de incerteza e prazo de encerramento sem repetição automática. |
| Voto, resposta digitada ou comando antigo, enganoso ou de outra empresa; voto ilegível | Ligação pela enquete (ou pela apresentação vigente/citação), contexto e prazo verificados, vocabulário fechado sem IA, transação de confirmação existente, reapresentação limitada e código só como último recurso. |
| Exposição de credenciais, token, mídia ou dados de clientes | API administrativa privada, chave de sessão restrita, HMAC, rotas fixas de download, mídia baixada após autorização, logs sanitizados e expiração dos binários. |
| Retomada indevida de pendências antigas após troca | Mesmo provedor em API e worker, corte com pendências identificadas e histórico mantido na origem. |

A operação observa saúde de processo **e** estado da sessão, backlog, idade de jobs e tentativas, falhas de assinatura, resultado incerto, falha de resolução de identidade e expiração de mídia. Logs usam identificadores internos de correlação e códigos técnicos sanitizados. Credenciais e conteúdo de mensagens não entram em logs de diagnóstico.

## 8. Estratégia de testes

1. **Contrato e integração simulada.** Payloads da versão GOWS fixada e fixtures Meta existentes. Verificar HMAC sobre os bytes reais, sessão indevida, evento repetido, histórico, remetente `@lid`/`@c.us`, mídia e ACK fora de ordem; voto, voto ilegível, voto retirado ou trocado, enquete alheia, resposta digitada do vocabulário e citação.
2. **Banco e filas.** Executar com PostgreSQL e Redis isolados. Exercitar concorrência no vínculo, propostas e jobs, ACK anterior à resposta, crash após claim ou chamada, migração de registros Meta, troca de provedor e saneamento de payloads temporários.
3. **Regressão do produto.** Verificar `/nero` em mobile e desktop com o QR/link atual, confirmação, múltiplas empresas, revogação, número verificado, mensagens não entregues, texto, áudio, envio de relatório PDF, recebimento e anexação de arquivos e os comandos de ação WAHA. A Meta continua passando pelos fluxos de caracterização atuais. Verificar que nenhum QR administrativo é exposto pelo GestãoNF.
4. **Homologação real.** Usar número de WhatsApp dedicado à homologação e ambiente de teste. Demonstrar recebimento e resposta por WAHA, vínculo com cliente que não esteja salvo em contatos, permissão por empresa, comandos e arquivos, ACK, recuperação após parar/recriar o contêiner com o volume preservado e sessão fora do ar, decisão por enquete (inclusive após reiniciar o contêiner) e por resposta digitada. O pareamento deve ser feito no dashboard do WAHA. Registrar as evidências simuladas e reais separadamente.

## 9. Critérios de aceitação

| ID | Evidência |
|---|---|
| A1 | WAHA sobe como serviço exclusivo, com rede, IP privado e volume próprios. A API, o worker e o WAHA se comunicam localmente sem webhook público, com configurações Meta ausentes. Validar os modos API/worker no host e Compose completo. |
| A2 | O operador conecta o número central exclusivamente pelo dashboard próprio do WAHA, autenticado e publicado apenas em `127.0.0.1` nos dois modos locais. O GestãoNF não fornece QR administrativo. Um QR de cliente abre a mensagem atual com código completo. Novo código invalida o anterior, prazo é de dez minutos e a associação só fica ativa após confirmação no GestãoNF. |
| A3 | Alias `@lid` e `@c.us` que apontam para identidade comprovada reconhecem o mesmo usuário na conexão. LID sem correspondência ou conflito fica sem vínculo e sem acesso. A revogação por empresa não afeta as demais. |
| A4 | Com várias empresas, a seleção textual é contextual e revalidada. No WAHA, a proposta sai como resumo sem código seguido de enquete ligada a ela. Um voto Confirmar, Corrigir ou Cancelar age uma vez, só sobre essa proposta, dentro do prazo, pela mesma identidade, conversa, empresa e ativação. Texto digitado só decide quando pertence ao vocabulário fechado e cumpre as condições de 5.4; fora delas, reapresenta a proposta ou vai ao modelo. Votos repetidos, trocados, antigos, desconhecidos ou de terceiros não gravam. Voto ilegível reapresenta a proposta. O comando com referência só aparece como último recurso. |
| A5 | Recebimento, resposta e entrega funcionam com segregação por conexão. Webhooks repetidos geram uma única entrada de processamento. ACKs fora de ordem não regridem o status. Resultado ambíguo é reconciliado por até cinco minutos desde o início da tentativa, termina como `UNKNOWN` sem prova e não é reenviado automaticamente. Dependências não ficam presas. |
| A6 | Texto, áudio, PDF de relatório, imagens e documentos mantêm seus controles de permissão e retenção. Mídia sem autorização não é buscada. PDF temporário sobrevive à reinicialização, respeita os tetos de 25 MiB por arquivo e 250 MiB por ambiente, fica inacessível após uma hora e é eliminado no desfecho ou na varredura de até cinco minutos, inclusive após reboot. |
| A7 | Ativar WAHA preserva dados Meta, exige revalidação dos vínculos para uso no WAHA e impede envio ou ingestão paralelos do legado. Selecionar Meta explicitamente mantém o contrato legado com dados válidos. Sem provedor declarado, o canal fica desligado; não há fallback automático. |
| A8 | Há evidência de teste real do número de homologação. O documento de operação separa o ambiente local da validação futura do IP público em produção. |

## 11. Decisão de arquitetura

O provedor passa a ser parte explícita da identidade da conexão de plataforma. A escolha mantém proveniência de eventos, consentimentos e filas e permite ativação ou retorno controlado. O custo é um novo vínculo por empresa ao trocar para WAHA. A alternativa de conservar o mesmo ID de conexão exigiria reinterpretar remetentes e mídias de outro fornecedor e introduziria risco de autorização cruzada. A alternativa de reescrever o sistema abandonaria controles que já existem.

### Suposições

A homologação dispõe de um número central de teste e de ao menos outro número para simular um cliente. O provedor de VPS, a topologia do IP público e a portabilidade do número definitivo serão verificados antes de produção. O suporte efetivo à resolução de LID sem número salvo, aos tipos de mídia e aos limites do PDF depende da combinação de engine, imagem e sessão homologadas. O formato real do voto no GOWS homologado (`me` no envelope, igualdade entre `poll.id` e o ID devolvido pelo `sendPoll`, unidade do horário, ausência de evento `message` paralelo) e o preenchimento de `replyTo.id` são confirmados na homologação; sem `replyTo.id`, toda resposta com citação apenas reapresenta a proposta.

### Perguntas em aberto

Nenhuma pergunta bloqueia o planejamento. A revalidação dos vínculos integra a versão aprovada. A decisão por enquete e resposta digitada (06/12/2026) substitui o comando textual como caminho principal; o comando fica como último recurso. Sem proposta pendente, "confirmar" depois de uma proposta vencida vai ao modelo (recomendação do Arquiteto; a mensagem explícita de vencida pode virar tarefa separada).

### Fora do escopo

Provisionar a VPS, migrar o número definitivo, configurar novo IP público agora, reescrever a tela de vínculo, cadastrar uma sessão WAHA para cada cliente, automatizar fallback, disparar mensagens proativas, criar painel ou endpoints administrativos de sessão no GestãoNF ou importar histórico do WhatsApp para execução no Nero, escolha de empresa por enquete, envio proativo do código quando a enquete falha e remoção dos botões Meta ou do comando com código.

### Próxima etapa documental

Com a aprovação desta Spec, o Arquiteto elabora [[GestãoNF - Nero Integração WAHA - Plan]], seguindo o fluxo do usuário. O pedido atual termina no Plan; implementação depende de um novo pedido. Não fazer commits ou alterações no índice Git como consequência da criação destes documentos.
