---
tipo: projeto
status: em desenvolvimento (MVP, ambiente local)
repositorio: C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW
concepcao: C:\Users\pedro\Documents\GitHub\primeshowa
atualizado: 2026-11-11
---

# PrimeShow

> "A única plataforma de agenciamento comercial e contratação de shows."
> "O futuro da prospecção de shows começa com a gente."

Marketplace de contratação de artistas com **prospecção ativa**. A plataforma leva artistas até quem contrata shows (prefeituras, casas de shows, organizadores de eventos, produtoras e outros contratantes) e simplifica a contratação, com atenção especial aos **shows municipais**. É um produto próprio, do qual sou sócio (ver [[Pedro]]).

## O problema que resolve

- Artistas, sobretudo os pequenos e médios, dependem de contatos pessoais e de agenciamento manual para conseguir palco.
- Contratantes não têm um lugar único para descobrir artistas, ver o show em fotos e vídeos e contratar com pouca burocracia.
- Encontrar contratantes (e o contato certo dentro deles) é trabalhoso. A PrimeShow automatiza essa descoberta com IA e entrega oportunidades qualificadas.

## Visão comercial

- **Público dos artistas:** "talento de todos os tamanhos", abrindo mais palco também para os pequenos.
- **Contratantes-alvo:** prefeituras (secretarias de Cultura e Turismo), órgãos públicos, casas de shows, bares e casas noturnas, festivais, agendas culturais, produtoras e organizadores de eventos. A prospecção deve descobrir as categorias sozinha, sem que alguém precise listar cada tipo de organização.
- **Diferencial:** prospecção ativa por IA (extrai, qualifica e distribui leads) + disparos automatizados para o público escolhido.
- **Limite da IA:** a IA encontra oportunidades, qualifica contatos e prepara comunicações. **Ela não negocia nem fecha contratos.** A negociação é feita por pessoas.
- **Receita:** comissão de **15%** sobre shows contratados pela plataforma (informado por mim, confirmado em 02/12/2026). O contratante paga na conta Mercado Pago da PrimeShow, e o backend repassa automaticamente 85% ao artista por Pix (Mercado Pago Payouts). O split foi descartado. Ver [[PrimeShow - Decisões Técnicas#Pagamento]].

Detalhes em [[PrimeShow - Concepção e Modelo de Negócio]].

## Sociedade e responsabilidades

Sem percentuais societários, cargos formais ou responsabilidades jurídicas definidos nesta documentação.

| Sócio | Área | Observações |
|---|---|---|
| **Pedro Henrique** ([[Pedro]]) | Backend e desenvolvimento | Backend, arquitetura, integrações, regras de negócio e desenvolvimento da plataforma. Participa das decisões técnicas e de produto. |
| **Amorim (Biel)** | Frontend | Produtor musical e parceiro de desenvolvimento. Responsável principalmente pelo frontend (camada visual). |
| **Kevin** | Marketing | Filho de Duque J, cantor da Tribo da Periferia. Integra a sociedade na área de marketing. |
| **Vitão** | Produção audiovisual | Produtor audiovisual e sócio do projeto. |
| **John** | Gestão de marketing e tráfego | Meu melhor amigo, sócio e especialista em gestão de tráfego. Responsável pela gestão de marketing e pelas estratégias de tráfego. |

**Divisão de trabalho no código:** eu escrevo as telas em HTML básico, sem CSS, e o Biel faz a camada visual. Os specs registram isso ("o visual será feito depois por outra pessoa"). No git aparecem dois autores: `pedrovasconcellos-hue` (eu) e `ANROOT`, autor dos commits de visual e de "novos envios do sócio". Ainda falta confirmar se `ANROOT` é o Biel.

## Estado atual (11/11/2026)

- **Funcionando localmente** (Docker Compose ou npm, HTTPS em localhost): cadastro e login (artista, contratante e admin), perfil, portfólio com fotos e vídeos (corte de 15 a 25 s), álbuns por cidade, catálogo público na landing, página pública do artista e **prospecção automática de contratantes** para o admin (fila no PostgreSQL, worker, OpenAI com pesquisa web, verificação de e-mail na fonte e Excel).
- **Ainda não existe:** contato ou contratação real, pagamento e split, disparos de e-mail ou WhatsApp, distribuição de leads aos artistas, gênero musical, papel "produtora", dashboards e deploy em produção.
- **Rede das Artes:** o conector está implementado, mas **desabilitado**. O acesso real retornou HTTP 403 e a fonte não está homologada.
- **Git:** o último commit é `abfd47c` (11/11/2026). Todo o módulo de prospecção nova (`backend/src/prospeccao/`, worker, telas e docs de pesquisa) ainda está **fora de commit**.
- **Testes executados nesta análise:** no backend, o typecheck passou e houve 198 aprovações em 209 testes, sem falhas (11 foram pulados: o teste da fila em PostgreSQL, que exige banco de teste, e os de ffmpeg real). No frontend, o typecheck passou e os 18 testes unitários foram aprovados. Os testes E2E não foram executados.

## Documentação

- [[PrimeShow - Concepção e Modelo de Negócio]]: a visão teórica (apresentação comercial), os participantes, os fluxos, o MVP planejado e a identidade visual.
- [[PrimeShow - Arquitetura]]: stack, estrutura do código, processos, banco de dados, autenticação, autorização e segurança.
- [[PrimeShow - Funcionalidades e Regras de Negócio]]: o que está implementado e as regras presentes no código.
- [[PrimeShow - Prospecção e IA]]: o pipeline de prospecção, a IA, as fontes de leads, a qualificação, o Excel e o roadmap de conectores.
- [[PrimeShow - Integrações e Infraestrutura]]: OpenAI, Rede das Artes, IBGE, ffmpeg, Docker, segredos e operação.
- [[PrimeShow - Decisões Técnicas]]: decisões e regras que precisam ser preservadas.
- [[PrimeShow - Teoria vs Implementação]]: o que foi implementado, o que está parcial, o que é só planejado, as divergências e o que não foi verificado.

## Fontes

- **Concepção:** `C:\Users\pedro\Documents\GitHub\primeshowa`, com a apresentação comercial animada (`index.html`, 8 slides + capa, de 26/10/2026), o `README.md` (roteiro dos slides) e o `DESIGN.md` (filosofia visual "Presença Cênica"). Também há exportações em PDF e PNG em `exports/`.
- **Implementação:** `C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW` (atenção à pasta aninhada `PrimeShow\PrimeSHOW`), com `backend/`, `frontend/`, `infra/`, `compose.yaml` e os READMEs.
- **Specs e planos** (no repositório): `docs/superpowers/specs/` (autenticação, portfólio, corte de vídeo, página do artista, perfil, bio e links), `docs/superpowers/plans/` e `docs/superpowers/research/` (fontes de prospecção, Rede das Artes).
- `.docker/agentes/` traz o contrato de API e as instruções dos implementadores de backend e frontend da prospecção. A pasta é local e fica fora do Git.

## Em aberto

A comissão (15%) e o gateway (Mercado Pago) foram definidos em 02/12/2026. Disparos, produtora, destino dos leads e hospedagem ainda não estão definidos. Eles serão decididos com o tempo, conforme o produto evoluir. Ver [[PrimeShow - Teoria vs Implementação#Não verificado e a confirmar]].
