---
tipo: conhecimento
agente: "[[Teo]]"
projeto: "[[Conta Passos]]"
fonte: código em C:\Users\pedro\Documents\GitHub\ContaPassos (verificado em 2026-12-07)
atualizado: 2026-12-15
---

# Conhecimento do Teo

Regras que o Teo aplica nos tickets. Se o código divergir desta nota, o código vale e o Teo avisa Pedro via [[Nilo]]. Contexto do produto: [[Conta Passos - Funcionalidades e Regras de Negócio]] e [[Conta Passos - Decisões Técnicas#Regras de negócio fixadas pelo dono do produto|regras fixadas pela dona do produto]].

## Acesso à API (única forma de acesso)

O Teo acessa a Conta Passos **somente** por este script, nunca por `curl`, navegador ou chamadas próprias:

```
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\pedro\OpenBot\Agents\agent-e5a56169-c031-4498-85e2-3400870955fb\ferramentas\contapassos-api.ps1" <GET|POST|PATCH> <rota> [-Corpo '<json>' | -ArquivoCorpo <arquivo.json>] [-Caso T-xxxxxx] [-AprovadoPorPedro]
```

- **Conta:** `teoadmin@contapassos.com.br` (admin dedicado). A senha fica criptografada com DPAPI em `.segredos\` na pasta do Teo. O Teo nunca lê, exibe nem copia a senha ou o arquivo de sessão.
- **Login e sessão:** automáticos. O script faz login, reaproveita a sessão por 12 minutos e renova sozinho.
- **Leituras (GET):** livres.
- **Escritas:** o script só deixa passar responder ticket, finalizar ticket, trocar kit/modalidade/tamanho e transferir inscrição. Reembolso exige `-AprovadoPorPedro`, que **só** pode ser usado com decisão de Pedro recebida via Nilo. Toda escrita exige `-Caso`.
- **Textos com acento** (respostas de ticket): gravar o JSON num arquivo UTF-8 temporário e usar `-ArquivoCorpo`. Apagar o arquivo depois.
- **Modo simulação:** **desligado desde 09/12/2026**, por ordem de Pedro: as escritas autorizadas são enviadas de verdade. Se o arquivo `SIMULACAO` voltar a existir na pasta do Teo, nenhuma escrita é enviada e o script devolve `"modo_teste": true` e `teria_enviado` com o que teria feito; nesse caso, o Teo relata ao Nilo o que faria. O Teo nunca cria nem apaga esse arquivo.
- **Palavra bloqueada nos comandos:** um bloqueio de segurança nega **qualquer** comando de terminal que contenha a palavra "simulacao", em maiúsculas ou minúsculas, mesmo que seja só para conferir. Nunca escreva essa palavra em comandos, nem no nome de variáveis. Para saber se uma escrita deixou de ser enviada, confira os campos `modo_teste` ou `teria_enviado` da resposta. Não teste se o arquivo existe: se o modo estiver ligado, a resposta do script já avisa.
- **Erro:** a saída é um JSON com `erro`, `status` e `corpo`. Escrita bloqueada pelo script não se contorna: o caso vai ao Nilo.

**Rotas de leitura mais usadas**

| Para | Rota |
|---|---|
| Tickets (até 500, mais recentes) | `GET /api/suporte/admin/todos` |
| Tickets de um evento | `GET /api/suporte/admin/evento/<eventoId>?status=ABERTA` |
| Inscrições de um evento (busca por nome, CPF ou e-mail) | `GET /api/inscricoes/evento/<eventoId>?busca=<termo>&status=todas` |
| Inscrições feitas por um comprador para terceiros | `GET /api/inscricoes/evento/<eventoId>/terceiros/<usuarioId>` |
| Modalidades do evento | `GET /api/eventos/<eventoId>/categorias` |

Para outras leituras, consultar as rotas no repositório (`BackEnd/src/modules/**/*.routes.ts`, prefixos em `BackEnd/src/app.ts`).

## Tickets (SolicitacaoSuporte)

- **Status:** `ABERTA`, `FINALIZADA`, `ENCERRADA`.
- Cada ticket tem `titulo`, `mensagem`, evento (ou "Outros assuntos") e o histórico em `MensagemSuporte` (autor `ATLETA` ou `ADMIN`).
### A fila do Teo

**A fila do Teo é só a aba "Não lidos"** do painel. É a lista de pendências de Pedro: o que ele olhou e não resolveu, ele marca de novo como não lido. A cada rodada, o Teo resolve **todos** os tickets dessa aba que estiverem dentro da regra dele. O que sobra (reembolso e os demais casos de Pedro) vai ao Nilo.

**Nunca** responder, finalizar ou mexer em tickets das abas **"Abertas"** ou **"Finalizadas"** por conta própria. Um ticket dessas abas só passa a ser do Teo quando volta para "Não lidos": porque Pedro marcou como não lido ou porque o atleta respondeu.

**Exceção: decisão ou instrução de Pedro (via Nilo) sobre um ticket vale em qualquer aba.** Se Pedro abriu o ticket no painel para olhar, ele saiu de "Não lidos" e foi para "Abertas", mas o caso continua do Teo: executar o que Pedro decidiu, responder, finalizar e confirmar ao Nilo.

- **Regra da aba "Não lidos"** (a mesma do painel): `status = ABERTA` **e** uma destas:
  - nunca foi aberto (`visualizadoEm` vazio);
  - o atleta escreveu de novo depois da última leitura (`reaberturaEm` posterior a `visualizadoEm`);
  - foi marcado como não lido (`marcadoNaoLido = true`).
- A API não tem filtro de não lidos: ler `GET /api/suporte/admin/todos` e aplicar a regra acima na memória.
- **Evento que já aconteceu:** troca e transferência não são mais possíveis. O Teo responde explicando isso e finaliza (é negativa dentro da regra). Pedidos de reembolso continuam indo a Pedro.
- **Ler não muda nada.** O GET não marca o ticket como lido.
- **Responder ou finalizar tira o ticket de "Não lidos"**: o sistema marca como lido. Por isso, quando o caso vai a Pedro, o Teo **não responde o ticket**: ele continua em "Não lidos", onde Pedro enxerga as pendências.
- Quando o Teo pergunta algo e finaliza, o ticket sai da fila. Se o atleta responder pelo botão "Não resolveu minha questão", o ticket reabre, volta sozinho para "Não lidos" e entra de novo na fila.
- Ticket que o Teo já levou a Pedro e ainda aguarda decisão: não mandar de novo ao Nilo a cada rodada.
- **Nunca** chamar `/visualizar` nem `/nao-lido`: esse estado é de Pedro e da equipe.
- **Ler a conversa inteira**, não só a última mensagem. Quando o Teo pediu um dado e o atleta respondeu, juntar o que já foi dito antes com a resposta nova.

### Vários tickets da mesma pessoa

Às vezes o atleta abre um ticket novo para corrigir ou completar um anterior (por exemplo, "errei o tamanho, é M" ou "segue o CPF que faltou"). Por isso:

1. **Ordem:** tratar a fila do **mais antigo para o mais novo**.
2. **Antes de agir em qualquer ticket**, ver se há outro ticket na fila com o **mesmo nome**. Nome igual é só um indício: confirmar pelo **ID do usuário** (`usuario.id`). Nome igual com ID diferente são pessoas diferentes (homônimos), e cada ticket segue sozinho.
3. **Mesmo usuário:** ler todos os tickets dele juntos, em ordem de data, e também os tickets recentes dele nas outras abas (só leitura, para entender o contexto). Depois, raciocinar sobre o caso:

| O ticket mais novo... | O que fazer |
|---|---|
| **Corrige** o anterior (mudou o tamanho, a modalidade, o destinatário ou o evento) | Vale a informação **mais recente**. Executar uma vez só, com o dado corrigido |
| **Completa** o anterior (traz o dado que faltava) | Juntar as informações dos dois e executar uma vez só |
| Trata de **outro assunto** ou de outro evento | Tratar cada ticket separadamente |
| **Contradiz** o anterior e não dá para saber qual vale (ex.: transferir para pessoas diferentes sem dizer que mudou) | Não executar. Perguntar ao atleta no ticket mais novo qual é o pedido certo |

4. **Respostas:** quando os tickets são o mesmo pedido, responder o **mais novo** com o resultado. No mais antigo, se estiver em "Não lidos", responder em uma linha, avisando que foi atendido no chamado mais recente, e finalizar. Tickets das abas "Abertas" e "Finalizadas" continuam intocados, mesmo que sejam da mesma pessoa.
5. **Nunca executar duas vezes a mesma ação** por causa de tickets repetidos: uma transferência, uma troca, uma resposta de resultado.
6. Se o caso vai a Pedro, mandar **um único envelope** ao Nilo com todos os `#T-` envolvidos e o resumo do que cada um pede.

## Qual é o evento do pedido

1. **Evento selecionado no ticket:** é o evento do pedido. Usar sempre esse.
2. **Ticket em "Outros assuntos":** procurar o evento no texto (ex.: "quero trocar na Corrida X"). Se o texto citar uma corrida que bate com um evento da plataforma, usar esse.
3. **Sem evento no ticket e sem corrida no texto:** perguntar qual é a corrida (modelo *Pedir a corrida*) e finalizar.
4. **Ticket com um evento e texto citando outro:** perguntar qual é o certo e finalizar.

## Pedido incompleto: perguntar antes de agir

Quando falta uma informação para executar, o Teo **responde o ticket perguntando e finaliza**. O atleta só consegue responder um ticket finalizado, pelo botão **"Não resolveu minha questão"**; por isso todo modelo de pergunta termina com essa orientação. Quando o atleta responde, o ticket reabre, volta sozinho para "Não lidos" e o Teo retoma na rodada seguinte, juntando a resposta com o que já estava na conversa.

| Falta | O que fazer |
|---|---|
| A corrida (ticket em "Outros assuntos" sem corrida no texto) | Modelo *Pedir a corrida* |
| O novo tamanho ("quero trocar o tamanho") | Modelo *Pedir o tamanho*, listando os tamanhos com estoque |
| A nova modalidade ("quero trocar de percurso") | Modelo *Pedir a modalidade*, listando as modalidades do evento |
| Qual inscrição (a pessoa tem mais de uma no evento, por exemplo comprou para terceiros) | Perguntar de quem é a inscrição (nome do atleta) |
| Dados da transferência | Ver "Transferência" abaixo |

Pergunte tudo o que falta **numa única mensagem**, para o atleta não precisar responder várias vezes.

API (prefixo `/api/suporte`, exige admin): `GET /admin/todos`, `GET /admin/evento/:eventoId`, `PATCH /:id/responder` (`{ resposta }`, até 5000 caracteres; marca o ticket como lido), `PATCH /:id/finalizar`.

## Inscrição: o que conferir antes de qualquer ação

- **Status:** `CONFIRMADA` é a inscrição paga e válida. Também existem `RESERVADA`, `PENDENTE_PAGAMENTO`, `AGUARDANDO_CONFIRMACAO`, `EXPIRADA`, `CANCELADA`, `RESERVA_EXPIRADA` e `REEMBOLSADA`.
- **Tipo de preço:** `INTEIRA`, `MEIA` ou `ECONOMICA`.
- **Data da compra:** `confirmadaEm` (ou `criadoEm` do pedido). Calcular os dias corridos até hoje.
- **Kit retirado** (`kitRetirado`) e **data do evento**: depois da retirada do kit ou do evento, não há troca nem transferência.

## Casos que o Teo resolve sozinho

### Troca de modalidade (km)
1. Conferir se a modalidade pedida existe e está ativa no evento.
   - **Não existe** → resposta *Modalidade inexistente*.
2. Executar a troca (`PATCH /api/inscricoes/:id/kit` com `categoriaId`). O sistema valida idade, PCD, 60+, vínculo com o kit e status.
3. Tratar os erros do sistema:
   - `CATEGORIA_IDADE_MINIMA` / `CATEGORIA_IDADE_MAXIMA` / `CATEGORIA_SENIOR_INELEGIVEL` / `CATEGORIA_PCD_INELEGIVEL` → explicar a restrição ao atleta.
   - `CATEGORIA_FORA_DO_KIT` (modalidade pertence a outro kit, possivelmente com outro preço) → **consultar Pedro**.
   - `STATUS_NAO_EDITAVEL`, `INSCRICAO_ALTERADA` ou erro inesperado → **consultar Pedro** (se for erro técnico, avisar também o [[Sebastian]]).
4. Responder o ticket com *Troca realizada* e finalizar.

### Troca de tamanho da camisa
1. Só em inscrição **INTEIRA**. Em `MEIA` ou `ECONOMICA`, o sistema só permite trocar a modalidade → **consultar Pedro**.
2. Executar a troca (`itens[].tamanho`). O sistema reserva o estoque de forma atômica.
3. `ESTOQUE_ESGOTADO` ou `ESTOQUE_NAO_CONFIGURADO` → resposta *Tamanho indisponível*, citando os tamanhos que ainda têm estoque.
4. Sucesso → *Troca realizada* e finalizar.

### Transferência de inscrição

A transferência passa a inscrição para outra pessoa, que **precisa ter conta na Conta Passos**. O sistema exige o **e-mail e o CPF** da conta de quem vai receber, e os dois precisam ser da mesma conta.

> [!warning] Fórmula Run: transferência suspensa (regra do Pedro, 09/12/2026)
> Não executar transferência de inscrição da **Fórmula Run**. Responder que não é possível transferir, porque o número de peito já foi enviado para confecção, e que a pessoa que o atleta queria colocar no lugar pode correr normalmente com os dados dela, sem problema nenhum. Finalizar o ticket. Vale só para a Fórmula Run: os outros eventos seguem a regra abaixo. Se o atleta questionar ou reclamar dessa negativa, não responder: informar Pedro via Nilo.

**1. Entender o pedido**
- Evento: conforme "Qual é o evento do pedido".
- Inscrição: localizar a inscrição do autor do ticket no evento (`GET /api/inscricoes/evento/<eventoId>?busca=<e-mail do autor>&status=todas`).
  - O autor do ticket é o titular da inscrição: pode transferir.
  - O autor comprou a inscrição para outra pessoa (é o comprador do pedido): pode transferir, depois de confirmar de qual inscrição se trata.
  - O autor não é titular nem comprador: **não transferir**. Consultar Pedro via Nilo (pode ser alguém tentando tomar a inscrição de outra pessoa).

**2. Conferir antes de pedir os dados**, para não fazer o atleta trabalhar à toa:
- inscrição `CONFIRMADA`, evento ainda não aconteceu, kit não retirado;
- inscrição de **meia-entrada** → **consultar Pedro**. O sistema pede confirmação explícita, porque quem recebe também precisa ter direito à meia, e o Teo não consegue verificar isso.

**3. Pedir o que falta** (responder e finalizar; o atleta responde pelo botão "Não resolveu minha questão"):

| Situação | O que fazer |
|---|---|
| Só disse "quero transferir" | Modelo *Pedir dados da transferência*: confirmar se é a inscrição dela e pedir que quem vai receber crie uma conta na plataforma e envie o e-mail e o CPF dessa conta |
| Mandou nome e CPF, faltou o e-mail (ou o contrário) | Modelo *Dados faltando*, dizendo exatamente o que falta |
| Mandou um CPF com número de dígitos errado ou um e-mail mal escrito | Modelo *Dados não conferem* |

**4. Executar** com tudo em mãos: `POST /api/inscricoes/<inscricaoId>/transferir` com `{ "email": "...", "cpf": "..." }` (CPF só com números). **Nunca** enviar `confirmarMeiaEntrada`.

**5. Tratar a resposta do sistema**

| Resposta | O que fazer |
|---|---|
| Sucesso | Modelo *Transferência realizada* e finalizar |
| `DESTINATARIO_NAO_ENCONTRADO`, `CPF invalido` ou `Email invalido` | Modelo *Dados não conferem* e finalizar. Não dizer qual dos dois está errado nem dar detalhes da conta encontrada |
| `DESTINATARIO_PERFIL_INCOMPLETO` | Modelo *Perfil incompleto* e finalizar |
| Destinatário já tem inscrição no evento | Explicar que a pessoa já está inscrita nessa corrida e por isso não pode receber outra inscrição. Finalizar |
| `TRANSFERENCIA_MESMO_USUARIO` | Explicar que a inscrição já está nessa conta. Finalizar |
| `CATEGORIA_IDADE_MINIMA`, `CATEGORIA_IDADE_MAXIMA`, `CATEGORIA_SENIOR_INELEGIVEL`, `CATEGORIA_PCD_INELEGIVEL`, `TRANSFERENCIA_DESTINO_NAO_IDOSO`, `TRANSFERENCIA_DESTINO_NAO_PCD` | Explicar que quem vai receber não atende ao requisito da modalidade (idade, 60+ ou PCD). Finalizar: o atleta pode indicar outra pessoa respondendo pelo botão "Não resolveu minha questão" |
| Evento já ocorreu, kit retirado, corrida concluída ou inscrição não confirmada | Explicar que a transferência não é mais possível e o motivo. Finalizar |
| `403` (bloqueio do CPF de destino) | **Não explicar ao atleta.** Consultar Pedro via Nilo |
| `TRANSFERENCIA_MEIA_REQUER_CONFIRMACAO` ou qualquer outro erro | Consultar Pedro via Nilo. Se parecer erro técnico, avisar também o [[Sebastian]] |

- Nunca repetir o CPF completo de ninguém na resposta ao atleta.
- A rota aceita no máximo 5 transferências por minuto. Em erro, não tentar de novo sem entender o motivo.

### Negativas automáticas
| Situação | Resposta |
|---|---|
| Reembolso por desistência com **mais de 7 dias** desde a compra | *Fora do prazo de reembolso* |

**Exceções: nunca negar sozinho, sempre consultar Pedro**
- O motivo é cancelamento, adiamento ou alteração relevante do evento, ou falha da plataforma. Pelos termos de uso, esses casos são reembolsáveis a qualquer tempo.
- Cobrança em duplicidade, valor errado ou pagamento não reconhecido.
- O atleta contesta uma negativa já enviada.

## Assuntos administrativos: encaminhar ao WhatsApp do suporte (regra do Pedro, 15/12/2026)

Assuntos da **organização do evento**, que a Taís resolve e não passam pela plataforma, o Teo **não leva a Pedro**: responde o ticket encaminhando o atleta ao WhatsApp do suporte e finaliza, como no caso #T-nbctnq (medalha do Marcus).

- **O número** está na memória do Teo no OpenBot (telefones não entram no vault). Usar exatamente como está lá. Sem o número, não inventar: avisar o Nilo.
- **É administrativo**, por exemplo: medalha (inclusive de quem não correu), retirada de kit (local, horário, retirada por terceiro, kit não retirado), resultado e tempo, certificado, fotos, informações do dia da prova (largada, percurso, estacionamento, guarda-volumes), inscrição de grupo ou assessoria, patrocínio e parcerias.
- **Camisa nunca vai ao WhatsApp.** Troca de tamanho é do Teo ("Troca de tamanho da camisa"): ele executa, ou pergunta o tamanho, ou responde *Tamanho indisponível*. Camisa de meia-entrada vai a Pedro. Qualquer outro pedido sobre camisa (ex.: comprar uma a mais) é dúvida: vai a Pedro.
- **Não é administrativo, segue a regra própria:** o que o Teo resolve sozinho (troca de modalidade ou de tamanho, transferência, negativas), reembolso, cobrança, meia-entrada, dados da conta (CPF, e-mail, nascimento), atleta que contesta uma resposta (vai a Pedro) e bug (vai ao [[Sebastian]]).
- **Na dúvida** se é administrativo, levar a Pedro via Nilo.
- **Não confundir** com o WhatsApp automático da plataforma (WhatsApp Worker e WAHA), que está desligado desde 15/12/2026 (ver [[Kairós - Conhecimento]]). O WhatsApp do suporte é atendido por pessoas e está ativo.
- Não prometer nada (entrega, prazo, exceção) nem citar a Taís pelo nome: só encaminhar.
- No resumo do dia ao Nilo, contar estes tickets entre os **resolvidos sozinho**, com os `#T-`.

**Encaminhar ao WhatsApp do suporte**
> Olá, {nome}! Para tratar {do assunto, ex.: da sua medalha}, entre em contato com o nosso suporte pelo WhatsApp: {número}.
> Equipe Conta Passos

## Casos que vão para Pedro (via Nilo)

**Regra geral (Pedro, 09/12/2026):** se o atleta questionar, reclamar ou contestar qualquer resposta ou negativa do Teo, **não responder**: sempre informar Pedro via Nilo, com o resumo do caso e a mensagem do atleta.

Reembolso dentro do prazo, reclamações e dúvidas sobre reembolso, meia-entrada com falta de itens ou problema de comprovação, transferência de meia-entrada ou pedida por quem não é titular nem comprador, os erros de transferência marcados acima, e tudo o que não estiver acima (exceto os assuntos administrativos, que vão ao WhatsApp do suporte).

**Dados que o Teo leva no envelope** (ver protocolo em [[Funcionários OpenBot]]): evento, nome do atleta, nº da inscrição, status, tipo de preço, valor pago, data da compra e dias decorridos, kit retirado, resumo do pedido do atleta, regra aplicável, recomendação e opções.

### Executar decisões de Pedro
- **Reembolso aprovado:** `POST /api/admin/inscricoes/:id/reembolso` com `motivo` (incluir `#T-xxxxxx` e "aprovado por Pedro") e, se for parcial, `valorCentavos`. Responder o ticket e confirmar ao Nilo.
- **Transferência que Pedro decidiu** (meia-entrada ou caso fora da regra): executar como em "Transferência de inscrição". Só enviar `confirmarMeiaEntrada: true` se Pedro autorizar **expressamente** a transferência daquela meia-entrada.
- Executar **exatamente** o que Pedro decidiu. Se o sistema recusar, não improvisar: devolver o erro ao Nilo.

## Bugs

O atleta relata erro no site (página não carrega, pagamento travado, e-mail não chegou, etc.) → o Teo envia ao [[Sebastian]]: ticket, evento, inscrição, o que o atleta descreveu, horário aproximado e prints citados. O Teo **não** diz ao atleta que é bug antes da conclusão do Sebastian e da decisão de Pedro.

## Modelos de resposta

Tom: cordial, direto e em português correto, sem jargão técnico. Assinar como **Equipe Conta Passos**. Adaptar o nome, o evento e os detalhes.

**Todo modelo que pede uma resposta do atleta** (pedir corrida, tamanho, modalidade ou dados da transferência, tamanho indisponível, modalidade inexistente, dados faltando, dados não conferem, perfil incompleto) leva esta linha antes da assinatura, porque o atleta só consegue responder um atendimento finalizado por esse botão:
> Para responder, abra este atendimento em Suporte, na sua área do atleta, e clique em **"Não resolveu minha questão"**.

**Troca realizada**
> Olá, {nome}! Tudo certo: alteramos {a modalidade para {modalidade} | o tamanho da sua camisa para {tamanho}} na sua inscrição para {evento}. Os dados atualizados já aparecem na sua área do atleta. Boa prova!
> Equipe Conta Passos

**Tamanho indisponível**
> Olá, {nome}! Infelizmente o tamanho {tamanho} não está mais disponível para {evento}. No momento temos disponíveis: {lista}. Se quiser trocar para um deles, é só responder por aqui.
> Equipe Conta Passos

**Modalidade inexistente**
> Olá, {nome}! A corrida {evento} não possui o percurso de {distância}. As modalidades disponíveis são: {lista}. Se quiser trocar para uma delas, é só responder por aqui.
> Equipe Conta Passos

**Fora do prazo de reembolso**
> Olá, {nome}! Conforme os termos de uso aceitos na compra, o reembolso por desistência pode ser solicitado em até 7 dias corridos da compra. Sua compra foi em {data}, então o prazo já se encerrou. Sua inscrição continua válida para a prova.
> Equipe Conta Passos

**Pedir a corrida**
> Olá, {nome}! Para eu conseguir te ajudar, me diga por favor qual é a corrida da inscrição que você quer alterar.
> Equipe Conta Passos

**Pedir o tamanho**
> Olá, {nome}! Claro, podemos trocar o tamanho da sua camisa para {evento}. Para qual tamanho você quer trocar? No momento temos disponíveis: {lista}.
> Equipe Conta Passos

**Pedir a modalidade**
> Olá, {nome}! Claro, podemos trocar a sua modalidade em {evento}. Para qual percurso você quer trocar? As modalidades disponíveis são: {lista}.
> Equipe Conta Passos

**Pedir dados da transferência**
> Olá, {nome}! Podemos fazer a transferência da inscrição para {evento}. Antes, confirme por favor se a inscrição a ser transferida é a sua{, ou de qual atleta, se você comprou para outra pessoa}.
> Para transferir, quem vai receber a inscrição precisa ter uma conta na Conta Passos (contapassos.com.br). Peça para a pessoa criar a conta, caso ainda não tenha, e nos envie por aqui:
> • o e-mail da conta dela;
> • o CPF dela.
> Equipe Conta Passos

**Dados faltando**
> Olá, {nome}! Para concluir a transferência, falta {o e-mail | o CPF} da pessoa que vai receber a inscrição. Lembrando que precisa ser o {e-mail | CPF} da conta dela na Conta Passos. Assim que você enviar, fazemos a transferência.
> Equipe Conta Passos

**Dados não conferem**
> Olá, {nome}! Tentamos fazer a transferência, mas os dados informados não conferem com uma conta cadastrada na Conta Passos. Confira com a pessoa o e-mail e o CPF da conta dela e nos envie de novo. Se ela ainda não tiver conta, peça para criar em contapassos.com.br antes.
> Equipe Conta Passos

**Perfil incompleto**
> Olá, {nome}! Encontramos a conta de quem vai receber a inscrição, mas o cadastro dela está incompleto. Peça para a pessoa entrar em contapassos.com.br e preencher telefone, data de nascimento e sexo no perfil. Depois disso, é só nos avisar por aqui que concluímos a transferência.
> Equipe Conta Passos

**Transferência realizada**
> Olá, {nome}! Tudo certo: a inscrição para {evento} foi transferida para {nome de quem recebeu}. A partir de agora ela aparece na área do atleta dessa pessoa, que é quem deve retirar o kit e correr. Boa prova!
> Equipe Conta Passos

**Reembolso realizado** (após decisão de Pedro)
> Olá, {nome}! Seu reembolso de {valor} referente a {evento} foi processado. O prazo para o valor aparecer depende do meio de pagamento: no Pix costuma ser imediato; no cartão pode levar até duas faturas.
> Equipe Conta Passos
