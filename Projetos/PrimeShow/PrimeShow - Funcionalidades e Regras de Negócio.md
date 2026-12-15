---
projeto: "[[PrimeShow]]"
atualizado: 2026-12-03
---

# Funcionalidades e regras de negócio

Esta nota cobre só o que existe no código hoje. O que foi planejado e ainda não existe está em [[PrimeShow - Teoria vs Implementação]]. A prospecção tem nota própria: [[PrimeShow - Prospecção e IA]].

## Páginas

| Rota | Acesso | O que faz |
|---|---|---|
| `/` | público | Landing com vídeo de fundo (YouTube, temporário), menu Início / Artistas / Contato, **catálogo** dos artistas expostos e seção de contato ("O próximo show é seu") que leva a `/registrar`. Botão "QUERO CONTRATAR" no topo rola até o contato. |
| `/registrar` | visitante | Cadastro com nome, e-mail, senha e tipo (artista ou contratante). |
| `/entrar` | visitante | Login. Quem já está logado é mandado ao `/painel`. |
| `/painel` | logado | "Olá, {nome} ({papel})" e links para Portfólio (artista), Perfil (artista e contratante) e Admin (admin). Botão Sair. |
| `/perfil` | artista, contratante | Dados (nome, vulgo), Bio e links (só artista), CPF/CNPJ e foto de perfil. |
| `/portfolio` | artista | Expor no catálogo (liga/desliga), envio múltiplo de fotos e vídeos com o trecho de cada vídeo, lista "Meus posts" e exclusão. |
| `/artistas/<slug>` | público | Página pública do artista: avatar, nome exibido, bio, cartões do Instagram/Spotify/YouTube, carrossel de fotos, álbuns por cidade e vídeos. |
| `/admin` | admin | Prospecção de contratantes. |

As telas de cadastro, login, painel, perfil e portfólio são HTML básico. A landing, a página do artista e o `/admin` já têm a camada visual (Biel).

## Contas e cadastro

- Tipos públicos: **artista** e **contratante**. Não existe tipo "produtora". O **admin** só é criado pelo terminal (`docker compose exec backend node dist/admin-cli.js criar-admin <email> <nome>`). Os comandos `trocar-senha` e `desativar` encerram todas as sessões da conta.
- Nome com 2 a 100 caracteres. E-mail único, guardado em minúsculas. As regras de senha e sessão estão em [[PrimeShow - Arquitetura#Autenticação]].
- Não há exclusão de usuário, apenas desativação pelo CLI. A conta desativada some do catálogo e da página pública.
- O chat usa as contas existentes de artista e contratante. A abertura de conversa é feita pelo terminal com `abrir-conversa`.

## Perfil

- **Nome:** os dois papéis podem editar.
- **Vulgo** (nome artístico): só artista, de 2 a 60 caracteres e opcional. **Nome exibido** = vulgo, ou nome se não houver vulgo. É o nome que aparece no catálogo e na página pública.
- **Bio:** só artista, até 500 caracteres (contados por ponto de código), texto puro com parágrafos. Quebras são normalizadas e caracteres de controle removidos.
- **Links:** só artista (Instagram, Spotify, YouTube). Precisam ser `https`, com host exato da rede (`instagram.com`/`www.instagram.com`, `open.spotify.com`, `youtube.com`/`www.`/`m.`/`youtu.be`), caminho não vazio, sem usuário, senha ou porta, e até 200 caracteres. Sem `https://`, o sistema completa.
- **Contratante** que envia vulgo, bio ou links recebe 400 ("Só artista tem vulgo, bio e links.").
- **CPF/CNPJ:** opcional para os dois papéis e validado pelos dígitos verificadores. Aceita o **CNPJ alfanumérico** (em vigor desde julho/2026) e recusa dígitos todos iguais. Não precisa ser único (a mesma pessoa pode ter conta de artista e de contratante). É gravado cifrado e mostrado **só mascarado** ao dono (`***.456.789-**`, `**.345.678/0001-**`). Ninguém vê o documento completo, nem o admin (isso está registrado como próximo passo).
- **Foto de perfil:** JPEG, PNG ou WebP até 5 MB, com no máximo 20 envios por hora. Os metadados são removidos. A foto do artista é pública enquanto ele estiver ativo e exposto; a do contratante só o dono vê.

## Portfólio

- Só o papel **artista** tem portfólio.
- **Formatos:** fotos JPEG, PNG e WebP até **10 MB**; vídeos MP4, WebM e MOV (iPhone/HEVC) até **200 MB**. SVG é proibido. O tipo é conferido pelo conteúdo.
- **Limites:** **30 posts por artista** (os pendentes contam), 2 envios simultâneos, 30 pedidos de envio por hora e até 4 vídeos sendo cortados ao mesmo tempo no servidor (acima disso a resposta é 503 com `Retry-After`).
- **Envio em 3 etapas:** pedido → envio do arquivo (PUT) → confirmação. É o mesmo formato de um upload para S3 com URL assinada. Um envio pendente não confirmado em 1 hora é apagado.
- **Envio múltiplo** (frontend): vários arquivos de uma vez, enviados um por vez. A falha de um não interrompe os demais. Os que falham ficam na lista. Em caso de 503 na fila de vídeo, há até 5 novas tentativas. Em caso de 429, o processo para.
- **Vídeo:** o artista escolhe um trecho de **15 a 25 s** (o original precisa ter pelo menos 15 s). O servidor corta com ffmpeg e grava **só o corte**, em MP4/H.264, até 1920 px, 30 fps, cerca de 6 Mbps, áudio AAC, sem metadados e com no máximo 25 MB. O original é apagado. WebM gravado direto no navegador (sem duração no cabeçalho) é recusado.
- **Fotos:** a orientação é aplicada e a foto é regravada **sem metadados** (GPS, aparelho, data).
- **Cidade do show:** antes de limpar o EXIF, o backend lê o GPS e identifica o **município brasileiro** com a malha local do IBGE. Guarda só código IBGE, cidade e UF, nunca as coordenadas. Não faz consulta externa. Fotos sem GPS ou na divisa podem ficar sem cidade.
- **Exposição:** com "Expor no catálogo" desligado, nada do artista aparece em público (a resposta é 404, sem revelar que existe).

## Catálogo e página pública

- **Catálogo** (`GET /catalogo`): até 100 artistas expostos, ativos e com slug, ordenados por nome, com o nome exibido, o slug e as mídias (mais recentes primeiro). Na landing, a foto e o nome abrem a página do artista. Existe um mapa fixo de logos por slug em `landing-page.tsx` (hoje só AGRIFF, em `public/images/artists/agriff.svg`).
- **Slug** (`/artistas/<slug>`): gerado a partir do nome exibido (sem acentos, minúsculo, com hífens, até 60 caracteres; vazio vira `artista`). Em caso de colisão, usa `-2` até `-50` e depois um sufixo aleatório. Nasce na primeira vez que o artista usa "Expor no catálogo" e **acompanha a mudança do nome exibido**. Todo slug antigo fica **reservado ao artista para sempre** e redireciona para o atual.
- **Página do artista** (`GET /artistas/:slug`): nome exibido, slug atual, foto de perfil (sem ela, usa a primeira foto publicada), bio, **links** (exibidos como cartões, só HTTPS e domínios válidos), mídias e `shows` (álbuns por cidade; as fotos sem cidade ficam no álbum "Sem localização"). Não expõe e-mail nem id do usuário.
- A conversa do chat tem abertura independente da página pública do artista e do fluxo de contratação.

## Chat entre contratante e artista

- Cada par tem uma conversa. O comando `abrir-conversa <email-contratante> <email-artista>` no `admin-cli` abre ou reutiliza a conversa. A criação pelo fluxo de contratação fica para uma etapa futura.
- O histórico é persistido em PostgreSQL. Os participantes podem trocar texto de até 4.000 pontos de código e anexos JPEG, PNG, WebP ou PDF de até 10 MB. As imagens são regravadas sem metadados e o PDF é servido para download.
- A entrega e a leitura avançam por sequência. Presença e digitação ficam em memória e são visíveis apenas aos participantes. Contas administrativas ficam sem acesso à conversa.
- A futura interface usa `socket.io-client` com `transports: ['websocket']`, `path: '/api/chat/socket.io'`, `addTrailingSlash: false` e `auth: { versao: 1 }`. Na conexão, reconexão ou lacuna de sequência, sincroniza o histórico pelo endpoint HTTP.
- **Requisito da futura tela.** Exibir sempre, no topo ou no rodapé da conversa, o texto **“Este bate-papo está sendo moderado ao vivo.”** como constante da interface. O fluxo de moderação ao vivo ainda está pendente. Antes de abrir a usuários reais, cumprir a pendência P3 da [[PrimeShow - Chat - Spec]].

## Prospecção (admin)

Resumo, com os detalhes em [[PrimeShow - Prospecção e IA]]:

- O admin escolhe **região e/ou UF** (sem filtro, Brasil inteiro) e a **quantidade de 1 a 1.000** contratantes. Não escreve nenhum pedido: as categorias são pesquisadas automaticamente.
- A pesquisa roda em segundo plano (worker + fila no PostgreSQL), continua com a aba fechada e pode ser pausada, retomada ou cancelada.
- **Um lead só conta** se for um contratante plausível, estiver dentro do território escolhido e tiver **pelo menos um e-mail público encontrado de fato na página de origem**, junto do nome da organização. Telefone sozinho não conta.
- Entrega: lista paginada na tela e **Excel** com as abas Leads, Fontes e Pesquisa.
- Cada admin vê só as próprias pesquisas e só pode ter **uma pesquisa aberta** por vez.
- O sistema não envia e-mail nem mensagem a nenhum lead.

## Regras transversais

- Mensagens de erro em português e genéricas quando necessário, para não revelar se uma conta ou área existe.
- Todo JSON de entrada usa schema estrito: campo extra gera 400. O corpo JSON tem limite de 8 KB.
- O que não está visível publicamente responde **404**, nunca 403, nas rotas públicas.
- Estimativas de custo nunca aparecem como valor faturado. Consumo desconhecido não aparece como zero.
