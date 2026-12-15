---
projeto: "[[PrimeShow]]"
atualizado: 2026-11-11
base: commit abfd47c + prospecção fora de commit
---

# Teoria vs implementação

Comparação entre a concepção ([[PrimeShow - Concepção e Modelo de Negócio]]) e o código em 11/11/2026. A comparação não assume que o código esteja certo e a teoria desatualizada, nem o contrário. As divergências ficam registradas para decisão do Pedro, preservando a intenção original do negócio.

## Visão geral do MVP planejado

| Item do MVP (slide 7) | Situação |
|---|---|
| Vitrine e portfólio | ✅ **Implementado** |
| Contas e cadastros (artistas, produtoras, contratantes) | 🟡 **Parcial**: não existe "produtora" |
| Prospecção por IA (extrair, qualificar, distribuir) | 🟡 **Parcial**: extrai e qualifica, mas não distribui |
| Disparos automatizados (base, região, gênero) | ⬜ **Planejado** |
| Contato e contratação | ⬜ **Planejado** (há só o link para a página do artista) |
| Pagamento com split | ⬜ **Planejado** |
| Dashboards (fora do MVP) | ⬜ Fora do MVP. Existem áreas mínimas (`/painel`, `/perfil`, `/portfolio`). |

## Implementado

Existe comprovadamente no código, com testes.

- **Landing/vitrine** com catálogo público dos artistas expostos, vídeo de fundo e chamada para cadastro.
- **Portfólio do artista:** fotos e vídeos de shows, envio múltiplo, corte de vídeo de 15 a 25 s, remoção de metadados e controle de exposição no catálogo.
- **Página pública do artista** (`/artistas/<slug>`): foto, nome artístico, bio, redes sociais, galeria, vídeos e **álbuns por cidade** (pelo GPS da foto). Esse último item é um extra que não aparece na teoria.
- **Cadastro e login** de artista e contratante, mais o admin (só pelo terminal), com segurança robusta.
- **Perfil:** nome, vulgo, bio, links, CPF/CNPJ cifrado e foto.
- **Extração e qualificação de leads por IA:** pesquisa web com OpenAI, categorias automáticas (prefeituras e secretarias de cultura/turismo primeiro), filtro por região/UF, meta de até 1.000, e-mail obrigatório verificado na fonte, deduplicação, fila persistente, pausar/retomar/cancelar e Excel.
- **Fontes da teoria cobertas indiretamente pela busca web:** prefeituras, casas de shows, bares e casas noturnas, festivais, produtoras e organizadores de eventos culturais.
- **Princípio "IA não negocia":** está nas instruções permanentes do modelo, e o sistema não envia nenhuma mensagem.
- **"Talento de todos os tamanhos":** qualquer pessoa pode se cadastrar como artista. Não há seleção nem curadoria.

## Parcialmente implementado

| Funcionalidade | O que existe | O que falta |
|---|---|---|
| **Contas e cadastros** | Artista, contratante e admin | **Produtora** como tipo de conta ou como representante de vários artistas. Recebimento da parte do show na conta da produtora. |
| **Prospecção por IA** | Extrai e qualifica | **Distribuir** os leads aos artistas. Hoje só o admin que pesquisou vê os leads (decisão registrada no spec de autenticação: "liberar a pesquisa para artista/contratante, hoje só admin, decisão fácil de mudar depois"). |
| **Fontes de leads** | Busca web e conector da Rede das Artes (desabilitado) | Portais de transparência e PNCP, agendas culturais e diretórios empresariais como **conectores diretos**. Estão pesquisados, mas não implementados. A Rede das Artes depende de homologação (HTTP 403). |
| **Contato direto** | Link "Contratar"/card leva à página do artista. A landing tem "VAMOS CONVERSAR", que leva a `/registrar` | Botão de contato real, mensagem ou conversa entre contratante e artista/produtora. |
| **Conta do contratante** | Cadastro e perfil | O contratante não tem nenhuma ação depois de cadastrado (contato, contratação, pagamento). |
| **Áreas de usuário** | `/painel` (links), `/perfil`, `/portfolio` | "Oportunidades", "Contratações", "Conversas" (artista), "Contatos", "Pagamentos" (contratante). Esses itens são da dashboard, que a teoria deixou fora do MVP. |
| **Base de contratantes** | Leads por pesquisa, com Excel | Base **global e reaproveitável** (pressuposto dos disparos "para toda a base"). Hoje a deduplicação vale só dentro de cada pesquisa. |
| **Catálogo por gênero** | Ilustrações da teoria mostram Sertanejo, MPB e Pop | O artista não tem campo de **gênero musical**, e não há filtro no catálogo. |

## Planejado, sem implementação no código

- **Disparos automatizados** por toda a base, região, gênero musical ou combinação de filtros. Não há envio de e-mail nem de WhatsApp, nem provedor configurado. O plano da prospecção coloca o envio de e-mails explicitamente **fora** da entrega.
- **Pagamento com split** e **comissão** (15%, informado pelo Pedro): não há gateway, tabela de pagamento nem cálculo de comissão.
- **Fluxo de contratação:** pedido, proposta, agenda, preço, status da contratação.
- **Preparação de comunicações comerciais pela IA** (informado pelo Pedro): ausente.
- **Dashboards** do artista/produtor e do contratante (previstas para depois do MVP).
- **Deploy de produção** (domínio, hospedagem, armazenamento S3/R2).

## Divergências

Pontos a avaliar:

1. **Destino dos leads.** Na teoria, a IA **distribui os leads aos artistas**. No código, os leads são uma ferramenta **interna do admin** (o dono da pesquisa), exportada em Excel. É preciso decidir se a PrimeShow prospecta *para* o artista (a equipe intermedia) ou entrega os leads *ao* artista.
2. **"Produtora".** A teoria trata artista e produtora como contas próprias (inclusive para receber pagamento). O código só tem `artista` e `contratante`.
3. **Gênero musical.** A teoria usa gênero no catálogo e nos disparos. O código não tem esse dado em lugar nenhum. Sem ele, o filtro "por gênero" dos disparos é impossível.
4. **Ordem de construção.** A teoria põe a prospecção a serviço dos artistas e o pagamento/contratação no MVP. A implementação priorizou vitrine, portfólio e a prospecção interna, e ainda não começou contratação, pagamento ou disparos. Isso não é um erro, mas o MVP descrito no slide 7 ainda está longe de completo.
5. **Links sociais.** O spec de 10/11 diz que os links "ainda não aparecem na página pública". O código atual **exibe** os cartões de Instagram, Spotify e YouTube na página do artista. A mudança veio do commit do sócio e não tem spec atualizado.
6. **Visual das páginas públicas.** Os specs descrevem "HTML básico, sem estilo" para a `/` e a `/artistas/<slug>`. As duas já têm visual completo (landing preta/laranja, carrossel, DockNav). A divergência é esperada, já que o visual é feito depois pelo Biel, mas os specs não refletem o estado atual.
7. **Álbuns por cidade** (`shows` na página do artista, GPS → município do IBGE): implementados sem spec em `docs/`. Documentados só nos READMEs.
8. **README do backend desatualizado.** Ainda diz "uma única rota `POST /leads/relatorio`" e "não há frontend, cadastro...". O README raiz e o código já têm auth, perfil, portfólio e prospecção.
9. **Fontes da teoria vs prioridade da pesquisa.** A teoria lista prefeituras, portais públicos, espaços e produtores, agendas culturais e diretórios empresariais. A pesquisa técnica priorizou Mapas Culturais/Rede das Artes, depois PNCP, Cadastur, Querido Diário, SALIC e CNPJ, e **descartou Google Places** (sem e-mail e com restrições). É coerente com a teoria, mas os "diretórios empresariais" dependem de fontes que permitam exportar dados.
10. **Contato pede conta.** A teoria diz "com sua conta, segue para o contato". No código, a seção de contato da landing já leva ao cadastro do contratante, o que está alinhado, mas não há nada depois do cadastro.
11. **Distribuição das categorias no Brasil inteiro.** O plano automático é cortado em 200 tarefas, menos que as 216 combinações de UF × categoria de uma rodada nacional. Uma parte das combinações não é pesquisada na primeira rodada. Isso pode ser intencional (limite de custo), mas vale confirmar.

## Não verificado e a confirmar

**Em aberto no negócio:** comissão e gateway de pagamento, disparos, produtora, destino dos leads, curadoria de artistas e hospedagem. Não há detalhamento aqui: esses pontos serão definidos com o tempo.

**Não verificado nesta análise:**

- Rendimento e custo real da prospecção. Nenhuma pesquisa paga foi documentada.
- Homologação da Rede das Artes.
- Teste da fila em PostgreSQL e testes com ffmpeg real (pulados aqui) e testes E2E (não executados).
- Se o autor `ANROOT` dos commits é o Biel.
