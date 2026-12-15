---
projeto: "[[PrimeShow]]"
fonte: C:\Users\pedro\Documents\GitHub\primeshowa
atualizado: 2026-12-02
---

# Concepção e modelo de negócio

A principal fonte é a **apresentação comercial** em `C:\Users\pedro\Documents\GitHub\primeshowa`, criada em 26/10/2026: o `index.html` e o `presentation.js` têm os slides animados, o `README.md` descreve o roteiro e o `DESIGN.md` traz a filosofia visual. Essa pasta não tem especificação escrita além disso. A visão de negócio está no texto e nas ilustrações dos slides, transcritos e organizados abaixo. Os acréscimos que eu informei por fora da apresentação estão marcados como **(informado pelo Pedro)**.

## Proposta

- **Frase de capa:** "A única plataforma de agenciamento comercial e contratação de shows."
- **O que é:** "Um marketplace de contratação de artistas com prospecção ativa."
- **Objetivo:** "Mais shows com menos burocracia". Levar artistas até os contratantes e simplificar as contratações, **com foco também em shows municipais**.
- **Quem atingir:** "Talento de todos os tamanhos". Artistas de todos os portes, abrindo mais palco e oportunidades também para os pequenos.
- **Encerramento:** "O futuro da prospecção de shows começa com a gente."

## Participantes

| Participante | Papel na plataforma |
|---|---|
| **Artista** | Expõe o portfólio (fotos e vídeos de shows), recebe oportunidades (leads distribuídos), conversa com contratantes e acompanha as contratações. |
| **Produtora / produtor** | Mesmo lado do artista: pode representar artistas, recebe a parte do pagamento na própria conta e tem a mesma dashboard ("artista / produtor"). |
| **Contratante** | Prefeitura, casa de shows, organizador de evento e afins. Explora o catálogo, vê o artista no palco, cria a conta, entra em contato direto e paga. |
| **Empresa (PrimeShow)** | Faz a prospecção ativa com IA, os disparos e a intermediação, e recebe a comissão pelo split. |
| **IA** | Extrai, qualifica e distribui leads e prepara comunicações. **Não negocia nem fecha contratos (informado pelo Pedro).** |

## Os dois lados do marketplace

### Lado da oferta — vitrine

Slides 5 e 6, "Como funcionará na prática" e "O fluxo real":

1. **Entra no site:** o contratante conhece a plataforma pela vitrine de artistas (a landing page é a vitrine, com artistas, fotos e vídeos em destaque).
2. **Explora o catálogo:** encontra artistas para o evento, organizados por gênero (os exemplos são Sertanejo, MPB e Pop).
3. **Vê vídeos e fotos:** assiste aos vídeos dos shows, vê as fotos e escolhe o artista.
4. **Contato e pagamento:** **com a conta criada**, segue para o contato direto com o artista ou a produtora e para o fluxo de pagamento. "Sua escolha vira contratação."

O botão **"Contratar artista"** conecta a escolha ao contato direto e ao pagamento.

### Lado da demanda — prospecção ativa

Slide 2, "A inteligência por trás da prospecção": "Uma IA para extrair, qualificar e distribuir leads comerciais."

| Etapa | O que faz |
|---|---|
| **01 Extrai** | Localiza possíveis contratantes e extrai informações comerciais. |
| **02 Qualifica** | Analisa as informações e identifica leads com potencial de contratação. |
| **03 Distribui** | Organiza e distribui os leads qualificados **aos artistas da plataforma**. |

**Onde encontrar os leads (cinco categorias de fontes):**

1. **Prefeituras:** sites oficiais, especialmente das secretarias de Cultura e Turismo.
2. **Portais públicos:** portais de transparência e de contratações públicas.
3. **Espaços e produtores:** sites de casas de shows, bares, eventos e produtoras.
4. **Agendas culturais:** agendas de festivais e eventos culturais.
5. **Outras fontes:** diretórios empresariais e outras fontes que permitam esse uso.

**Requisito (informado pelo Pedro):** a prospecção deve ser abrangente e descobrir sozinha as categorias de organização. Eu não devo precisar especificar cada tipo de contratante.

### Disparos automatizados

Slide 3, "O sistema inteligente de disparos": "Você define o público. A plataforma automatiza os envios."

- **Alcance:** toda a base, por região (Norte, Nordeste, Centro-Oeste, Sudeste, Sul), por gênero musical (Sertanejo, MPB, Pop...) ou combinando filtros ("contatos do Sudeste compatíveis com sertanejo").
- "O usuário define para quem quer chegar e nosso sistema faz a parte complicada."
- O slide não define o canal (e-mail, WhatsApp etc.) nem quem é "o usuário" que escolhe o público (artista? equipe PrimeShow?). Ver [[PrimeShow - Teoria vs Implementação#Não verificado e a confirmar]].

### Pagamento com split

Slide 4, "E como será processado o pagamento?":

- O contratante faz **um pagamento** e o split divide os valores automaticamente.
- **A comissão da empresa** vai para a conta da PrimeShow.
- **A parte do artista** vai para a conta do artista ou da produtora.
- "Pagamento de maneira totalmente simplificada", "com menos burocracia".
- **Percentual:** a apresentação não informa. O modelo é **15% sobre shows contratados pela plataforma (informado pelo Pedro, confirmado em 02/12/2026)**.
- **Mudança de 02/12/2026:** o repasse deixou de ser por split. Ver a seção abaixo.

### Fluxo de contratação e pagamento (informado pelo Pedro, 01/12/2026)

Atualizado em 02/12/2026. A Spec da funcionalidade está em elaboração.

1. O contratante clica em **"Contratar"** na **página pública do portfólio do artista**.
2. Aparece a **agenda do artista**.
3. O contratante escolhe a **data e a hora de início**. O **cachê é fixo por apresentação** e a **duração do show** é definida pelo artista.
4. O backend faz uma **reserva atômica e idempotente de 10 minutos**, **invisível** para o contratante (sem contador nem aviso). Se ele sair do fluxo, a reserva é perdida.
5. No **pagamento** (Pix ou cartão de crédito), o contratante escolhe o **valor total** ou **50%/50%**. Na primeira versão, só a 1ª metade do 50%/50% é cobrada; a cobrança da 2ª metade fica para uma implementação futura.
6. Com o pagamento aprovado, a contratação é confirmada.

**Ficam para depois:** o chat entre contratante e artista e a opção "quero negociar com o artista".

**Gateway: Mercado Pago.** O contratante paga na conta Mercado Pago da PrimeShow. O backend **transfere automaticamente** a parte do artista por **Pix**, pela API **Payouts** do Mercado Pago. Não é split.

**Comissão: 15%.** A PrimeShow absorve a taxa do Mercado Pago, e o artista recebe 85% do valor pago.

**Chave Pix do artista:** o artista ou empresário cadastra **só a chave Pix** no dashboard, sem validação de titularidade (decisão consciente). Se houver valor a receber e a chave não estiver cadastrada, aparece um **alerta no topo: "Valor pendente para recebimento, por favor insira a chave Pix"**. Ao inserir a chave e clicar em **Confirmar**, as transferências pendentes são feitas.

**Descartados:**
- Split do Mercado Pago (exige conta Mercado Pago do artista, conectada por OAuth).
- Asaas e AppMax. O recebedor do AppMax exige CNPJ e reconhecimento facial.

**Fiscal (validar com o contador):** como o dinheiro passa pela conta da PrimeShow, a operação precisa ser estruturada como **intermediação**. Os termos dizem que a PrimeShow recebe em nome e por conta do artista, o artista emite a nota do show e a PrimeShow emite nota só da comissão. Assim, a receita da PrimeShow é só a comissão (Solução de Consulta Cosit nº 159/2020).

## Áreas do produto

Slide 5:

| Área | Conteúdo previsto |
|---|---|
| **Landing page** | Vitrine: portfólio dos artistas (fotos e vídeos) e acesso à contratação ("Contratar artista"). |
| **Dashboard do artista / produtor** | "Seu trabalho, suas oportunidades": Meu portfólio, Oportunidades, Contratações, fotos e vídeos dos shows, conversas com contratantes. |
| **Dashboard do contratante** | "Suas escolhas em um só lugar": Artistas, Contatos, Contratações e Pagamento. Cria a conta e acompanha contatos, pagamentos e contratações. |

## MVP planejado

Slide 7: "Tudo o que apresentamos, com exceção das dashboards."

**Entra na primeira versão:**

1. **Vitrine e portfólio:** landing page, catálogo de artistas e fotos e vídeos dos shows.
2. **Contas e cadastros:** artistas, produtoras e contratantes.
3. **Prospecção por IA:** extração, qualificação e distribuição dos leads.
4. **Disparos automatizados:** envio para toda a base ou por região, gênero e outros critérios.
5. **Contato e contratação:** conexão direta entre o contratante e o artista ou a produtora.
6. **Pagamento com split:** divisão automática entre a comissão da empresa e a parte do artista.

**Fica fora da primeira versão:** as **dashboards** (áreas do artista/produtor e do contratante), para uma etapa posterior.

## Identidade visual: "Presença Cênica"

Do `DESIGN.md` da apresentação, que é a referência de tom para o visual do produto:

- O vazio é matéria ativa: uma superfície ampla e uma única presença com escala, sem ornamentos.
- A cor vem da relação entre sombra e matéria aquecida: negro levemente mineral, marfim e um âmbar contido ("metal iluminado à distância").
- Tipografia generosa e precisa, com uma segunda voz pequena e sóbria. As fontes da apresentação são **Outfit** e **Instrument Sans**.
- Movimento que acompanha a respiração do olhar: a presença se revela uma vez e depois só a luz se desloca. Respeita movimento reduzido.
- No produto, a landing e a página do artista usam preto, branco e o laranja `#C26818` (ver o README do frontend).

## Princípios de negócio a preservar

1. A PrimeShow é um **agenciamento comercial ativo**, não só um catálogo passivo. A prospecção é o diferencial.
2. **Inclusão de artistas de todos os portes.**
3. **Shows municipais** são um foco explícito (prefeituras e secretarias de Cultura e Turismo).
4. **A IA não negocia nem fecha contratos.** Pessoas negociam.
5. **A comissão é retida automaticamente pela plataforma**, sem que o artista precise repassar valores manualmente. Desde 02/12/2026, isso é feito com o recebimento na conta da PrimeShow e o repasse automático por Pix, não mais por split.
6. **O contato com o contratante exige conta** (o contratante cria a conta antes do contato e do pagamento).

O estado de cada ponto no código está em [[PrimeShow - Teoria vs Implementação]].
