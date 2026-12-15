---
projeto: "[[PrimeShow]]"
atualizado: 2026-12-02
---

# Decisões técnicas

Decisões tiradas dos specs (`docs/superpowers/specs/`), dos planos e pesquisas e do código. Quem mexer no PrimeShow precisa preservá-las, a menos que haja uma decisão nova registrada aqui.

## Produto e processo

- **A IA não negocia nem fecha contratos.** Ela pesquisa, qualifica e prepara. A negociação é humana. O prompt de pesquisa proíbe negociar, enviar mensagens e preencher formulários.
- **Divisão do frontend:** as telas novas são feitas em **HTML puro, sem CSS** (Pedro). O visual é aplicado depois pelo sócio do frontend (Biel). Não adicionar estilos nas telas de lógica.
- **Fluxo de trabalho com specs:** cada funcionalidade nasce como um spec de design aprovado em conversa (`docs/superpowers/specs/`), vira um plano (`plans/`) e é implementada com testes. Pesquisas externas ficam em `research/`.
- **Implementação por agentes:** a prospecção foi feita por implementadores separados de backend e frontend, com um contrato de API (`.docker/agentes/contrato.md`) e um revisor independente. Regras dadas a eles: sem commits, sem imprimir segredos, sem chamadas pagas em testes e sem contornar bloqueios de fontes.
- **Commits são manuais** (feitos pelo Pedro). Agentes não commitam.

## Arquitetura

- **Backend sem framework web:** `node:https` com roteador próprio e módulos `tipos → store → servico → rotas` com dependências injetadas. Os testes usam stores falsos com o mesmo contrato do SQL.
- **SQL à mão, sem ORM.** O schema evolui no `initialize()` com instruções idempotentes (`IF NOT EXISTS`). Não há migrations versionadas nos módulos originais: essa limitação é conhecida e aceita. A prospecção já usa migração versionada (`ps_migracoes`) com advisory lock, porque a API e o worker inicializam ao mesmo tempo.
- **Frontend como porteiro que nega por padrão:** só passam as rotas listadas em `rotas-api.mjs`. `:id` aceita apenas UUID e `:slug`, apenas o formato válido. A query string só é repassada na paginação da prospecção.
- **Defesa em profundidade:** o backend sempre valida sessão e papel, mesmo atrás do porteiro.
- **TLS em todo lugar, inclusive em desenvolvimento** (CA local), com o Postgres em `verify-full`.
- **Armazenamento de mídia atrás da interface `Armazenamento`.** Hoje é uma pasta local e, no futuro, S3/R2. O upload já segue o formato pedido → envio → confirmação, compatível com URL assinada.
- **Fila no PostgreSQL** (`FOR UPDATE SKIP LOCKED`, lease com token e fencing). **Redis/BullMQ só se houver necessidade futura.**
- **Worker separado da API**, sem porta HTTP. A API detecta a ausência dele pelo heartbeat.

## Segurança e privacidade

- **Autenticação própria** (Argon2id + pepper, sessão no banco e cookie `__Host-` SameSite=Strict). O admin nasce **só pelo terminal**.
- **Papel errado recebe 404 nas páginas** (não revela a área). **Conteúdo não público recebe 404** (não revela que existe).
- **O tipo de arquivo vem dos bytes**, não do nome. SVG é proibido.
- **Metadados sempre removidos** de fotos e vídeos. Da localização, guarda-se **só cidade/UF/código IBGE**, nunca as coordenadas.
- **CPF/CNPJ cifrado** (AES-256-GCM com o id do usuário como AAD) e exibido só mascarado ao dono. Ninguém vê o documento completo pela web.
- **Pepper e chave do documento são imutáveis.** Trocá-los quebra todas as senhas ou todos os documentos.
- **Cadastro que revela e-mail existente** foi aceito conscientemente (não há envio de e-mail), com o risco mitigado pelo limite por IP.
- **Proteção contra SSRF** em toda leitura de URL externa.
- **Conteúdo da web é dado não confiável** nos prompts. O modelo não segue instruções encontradas nele.

## Prospecção

Decisões confirmadas pelo Pedro, registradas em `research/2026-11-11-fontes-prospeccao.md`:

- Descobrir **automaticamente** todas as categorias de contratantes. O admin não escreve o pedido.
- Filtros só de **região e UF**. Sem filtro, a busca cobre o Brasil inteiro.
- Meta de **1 a 1.000 contratantes únicos**. É uma quantidade de leads, não de chamadas de API, e **não é garantia**.
- **E-mail público com fonte é obrigatório** para um lead contar. Telefone sozinho não conta. O e-mail precisa estar na página de origem, junto do nome da organização.
- **Excel é a entrega principal.**
- **Medir consumo e rendimento antes de definir o teto financeiro.** Os limites técnicos continuam finitos.
- **Uma pesquisa aberta por admin.** Os resultados pertencem ao admin que iniciou a pesquisa.
- **Chamada paga com resultado incerto nunca é repetida automaticamente:** a pesquisa pausa para análise.
- **Falha de fonte não é lista vazia.** Uma fonte não homologada não pode aparecer como consultada com sucesso.
- **Rede das Artes só é liberada com homologação:** acesso JSON permitido, schema real conferido e as duas flags ligadas. Proibido contornar o 403.
- **Deduplicação conservadora:** e-mail ou domínio compartilhado não une organizações, e dois CNPJs diferentes nunca são unidos.
- **Google Places não é usado como base exportável** (não tem e-mail e tem restrições de uso).

## Portfólio e página pública

- Todo vídeo publicado tem **15 a 25 s**, cortado no servidor. Só o corte é guardado, em MP4/H.264. O processamento roda dentro da confirmação; com S3, deve virar um worker.
- O slug **acompanha o nome exibido**, e **todo slug antigo fica reservado ao artista para sempre**, redirecionando para o atual. Isso substituiu a regra anterior de slug permanente.
- O envio múltiplo é **só no frontend**, um arquivo por vez, reaproveitando os limites do backend. Não existe rota de lote.
- Os links sociais foram previstos no spec de 10/11 como **não públicos**. A implementação atual **exibe** os links na página do artista (ver [[PrimeShow - Teoria vs Implementação#Divergências]]).

## Pagamento

Decisões do Pedro em 01 e 02/12/2026. Elas substituem as anteriores. O fluxo completo está em [[PrimeShow - Concepção e Modelo de Negócio#Fluxo de contratação e pagamento (informado pelo Pedro, 01/12/2026)]].

- **Gateway: Mercado Pago**, com Pix e cartão de crédito, sem boleto. Asaas, AppMax e o split do Mercado Pago foram descartados.
- **Repasse automático por Pix pela API Payouts do Mercado Pago** (`POST /v1/payouts`, idempotência por `X-Idempotency-Key`, assinatura Ed25519 em produção). O dinheiro entra na conta da PrimeShow e o backend transfere a parte do artista **assim que o pagamento é aprovado, inclusive no cartão**, sem esperar a liberação do saldo. A PrimeShow mantém saldo próprio na conta Mercado Pago para cobrir os repasses de cartão ainda não liberados. O risco de chargeback ou estorno depois do repasse fica com a PrimeShow.
- **Comissão de 15%**, com a taxa do Mercado Pago absorvida pela PrimeShow. O artista recebe 85%.
- **Chave Pix** é o único dado de recebimento do artista, sem validação de titularidade. Sem chave cadastrada, o repasse fica pendente e o dashboard mostra o alerta. Ao confirmar a chave, os repasses pendentes são executados.
- **Reserva atômica, idempotente e invisível de 10 minutos.** Ela não é gravada em `agenda_bloqueios`, que é reescrita pelo artista ao editar o dia.
- **Cachê fixo e duração do show** são definidos pelo artista.
- **50%/50%:** só a 1ª metade é cobrada na v1.
- **Fora da v1:** o chat e a opção "negociar com o artista".
- **Fiscal:** estruturar a operação como intermediação (validar com o contador).

## Próximos passos já registrados nos specs

- Admin ver o documento (CPF/CNPJ), com registro de cada consulta.
- Exigir documento na contratação, quando ela existir.
- Fluxo real do botão "Contratar", em um spec próprio.
- Editar o slug manualmente.
- Migrar a mídia para S3/R2 e passar o corte de vídeo para um worker.
- Arrastar e soltar arquivos, mostrar progresso por bytes e reordenar posts.
- Piloto de prospecção com metas 10, 50 e 100, para definir o teto financeiro.
