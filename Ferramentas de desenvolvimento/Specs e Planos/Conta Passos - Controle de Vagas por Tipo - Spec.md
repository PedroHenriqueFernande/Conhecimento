# Conta Passos - Controle de Vagas por Tipo - Spec

**Projeto:** ContaPassos, repositório `C:\Users\pedro\Documents\GitHub\ContaPassos`, branch `contapassosv2`. Faz parte da funcionalidade "tipos de inscrição", que ainda não foi publicada.
**Relacionada:** [[Conta Passos - Fluxo de Inscrição por Tipo - Spec]]
**Estado:** aprovada em 09/12/2026.

## 1. Objetivo

A tela `/admin/eventos/[id]/controle-de-vagas` passa a controlar as vagas pelos tipos de inscrição da v2:
- cada tipo, cada kit, mostra o total e as vagas consumidas;
- a cortesia e as inscrições antigas sem tipo também aparecem como linhas;
- cada kit mostra o próprio total e as consumidas, que são exatamente a soma das suas linhas;
- os cards de resumo do evento, a barra "Ocupação geral" e a seção "Por Categoria" saem da tela.

Vaga consumida = inscrição confirmada ou em pagamento. Em pagamento = RESERVADA, PENDENTE_PAGAMENTO ou AGUARDANDO_CONFIRMACAO.

## 2. Contexto do sistema existente

- **Tela atual:** `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/page.tsx`, componente cliente.
  - Usa `apiFetch` para buscar `GET /eventos/admin/:id/vagas` e `GET /eventos/admin/:id` (este só para o título).
  - O "Vagas por tipo" atual é um `<details>` dentro do próprio arquivo (linhas 301 a 329).
  - Não há testes da tela.
  - `components/eventos/VagasPorTipo.tsx` é o editor de cotas do GerenciadorKits e não muda.
- **Endpoint:** `BackEnd/src/modules/eventos/eventos.routes.ts:773-964`. A página é o único consumidor (busca no frontend).
  - **Por kit:**
    - `quantidade` = `resumirCotasDoKit(...).capacidade` (`services/prestacao-lotes.service.ts:44`): soma das cotas dos tipos + legadas ativas. Fica nula se a Inteira estiver sem limite. Com a Econômica desligada, a cota dela conta só o que já está ocupado.
    - `ocupados`, `vendidos` e `reservados` vêm de `groupBy` com `apenasInscricoesVisiveisEmRelatorios`, que esconde as inscrições ocultas.
    - `tipos` traz `kit_tipos_inscricao` (quantidade, reservadas, confirmadas).
    - `cortesia` = `{ vagas, confirmadas, reservadas, restantes }`. `confirmadas` vem de `groupBy` com o filtro de visibilidade; `reservadas` vem do contador `vagasCortesiaReservadasAtivas`.
  - **Legadas ativas** (`tipos-inscricao/legadas-ativas.ts`): contagem de VENDA sem tipo, nos status que ocupam vaga e sem filtro de visibilidade. Já entram em `quantidade`, mas não saem na resposta.
- **Contadores dos tipos:** mantidos por gatilho no banco. `recalcular_contadores_tipo_inscricao` (migration `20261210101000_tipos_inscricao_converter`) conta só VENDA, incluindo as inscrições ocultas.
- **O que é reaproveitado no frontend:**
  - de `@/lib/tipo-inscricao`: `TIPOS_INSCRICAO` e `rotuloTipo`;
  - de `@/lib/lotes-kit`: `ocupacaoDaCota`;
  - o padrão de teste de componente (`// @vitest-environment happy-dom` e `vi.mock('@/lib/api')`, como em `components/eventos/__tests__/GerenciadorKits.test.tsx`).
- **Ordem das linhas:** segue o editor de cotas, que põe a cortesia logo depois da Meia PcD (`VagasPorTipo`, prop `celulaAposMeiaPcd`).

## 3. Solução e decisões

**Cartão por kit (layout A, aprovado):**
- No topo, o bloco do kit: nome, "Consumidas X de Y", barra e selo "Esgotado".
- Abaixo, sempre visível, a grade de linhas: tipos, cortesia e, quando houver, as inscrições sem tipo.
- Todos os números do cartão saem de uma única função pura, `resumoVagasDoKit(kit)`. O total e as consumidas do kit são calculados somando as linhas que a função devolve, então a coerência é garantida pela construção, não pela convenção.

**Decisões:**

- **D1. Fonte dos números do kit.**
  - **Decisão:** usar só as linhas: os contadores dos tipos, `legadasAtivas` e a cortesia.
  - **Por quê:** `kit.ocupados` usa outro critério (esconde as ocultas) e pode divergir da soma.
  - O frontend deixa de ler `ocupados`, `vendidos`, `reservados`, `quantidade` e `restantes`.
- **D2. Inscrições ocultas dos relatórios.**
  - **Decisão:** contam como consumidas em todas as linhas.
  - **Por quê:**
    - esta é uma tela de capacidade, e uma inscrição oculta ocupa vaga e trava a venda;
    - `report-visibility.service.ts:8-10` diz que o filtro "não deve ser usado em capacidade, estoque";
    - o editor de cotas usa os mesmos contadores como piso (`min` do campo e erro 409 `COTA_ABAIXO_DA_OCUPACAO`), então a tela de vagas e o editor mostram o mesmo número.
  - **Consequência no backend:** a contagem de cortesia confirmada por kit (`cortesiasConfirmadasPorKit`) deixa de usar `apenasInscricoesVisiveisEmRelatorios`. Não usamos o contador `vagasCortesiaConfirmadas`, porque ele é atualizado pelo código da aplicação, não por gatilho. A mesma consulta alimenta os totais do evento (ver seção 6), que passam a misturar critérios até serem removidos (recomendação separada). Por isso as Etapas 1 (backend) e 3 (página) são publicadas juntas, nunca a 1 sozinha.
- **D3. Linhas do kit, nesta ordem:** Inteira, Solidária, Meia Idoso, Meia PcD, Cortesia, Econômica e, por último, "Sem tipo (anteriores)" só se `legadasAtivas > 0`. Tipo sem linha em `kit.tipos` não aparece.
- **D4. Estado de cada linha:**
  - `COM_LIMITE`: total numérico, "X de Y" e barra.
  - `SEM_LIMITE`: Inteira sem cota. Mostra "X consumidas · Sem limite", sem barra.
  - `DESLIGADA`: Econômica desligada. Total = consumidas. Mostra "Desligada · X consumidas", sem barra.
  - `SEM_COTA`: inscrições sem tipo. Total = consumidas, porque essas inscrições ocupam vaga sem consumir cota. Mostra "X ativas", sem barra.
  - Linha com total 0: "0 de 0", sem barra e nunca "Esgotada".
- **D5. Cortesia:** é uma linha `COM_LIMITE`, com total `cortesia.vagas` e consumidas `confirmadas + reservadas`, e entra na soma do kit.
- **D6. Total do kit:**
  - **Nulo** ("Sem limite", sem barra e sem selo) se alguma linha estiver `SEM_LIMITE`, ou se o kit não tiver nenhuma linha de tipo. Neste último caso o texto é "Sem vagas por tipo cadastradas".
  - **Caso contrário,** a soma dos totais das linhas.
  - **Invariante:** sempre que `kit.quantidade` não for nulo, total do kit = `kit.quantidade + kit.cortesia.vagas`.
- **D7. Percentual:** `Math.floor(consumidas / total * 100)`, limitado a 100. Usa floor para mostrar 100% só quando a linha estiver realmente cheia.
  - **Faixas:** abaixo de 70 normal, 70 a 89 alerta, 90 ou mais crítica.
  - **Esgotada (linha):** `total > 0 && consumidas >= total`, avaliada em cada linha `COM_LIMITE`.
  - **Esgotado (kit):** avaliado por linha, nunca pela soma. Exige três condições:
    - o total do kit não é nulo (não há linha `SEM_LIMITE` e o kit tem cotas por tipo);
    - existe ao menos uma linha `COM_LIMITE` com total maior que 0;
    - todas essas linhas estão esgotadas.

    As linhas `DESLIGADA` e `SEM_COTA` (total = consumidas) e as de total 0 não têm vaga a oferecer e ficam fora da regra.
    Motivo: uma linha acima do próprio total compensaria na soma a vaga livre de outra. O banco impede isso nos tipos (`kit_tipos_ocupacao_ate_cota`), mas não na cortesia, cujas confirmadas vêm de uma contagem e as reservadas de um contador da aplicação.
  - "Consumidas X de Y" e o percentual do kit continuam sendo a soma bruta das linhas (requisito aprovado). Numa linha estourada, o kit pode mostrar 100% sem o selo "Esgotado"; a linha estourada aparece em vermelho com "X de Y", X maior que Y.
- **D8. Detalhe das consumidas.** Em texto menor: "X confirmadas · Y em pagamento". No bloco do kit, acrescenta-se " · Z sem tipo" quando houver legadas, porque o backend entrega as legadas só como total, e assim X + Y + Z = consumidas.
- **D9. `participaCapacidadeVenda = false`:** o kit aparece normalmente, com o selo "Fora da capacidade do evento".
- **D10. O que a tela mostra:** título, nome do evento, o aviso de reabertura pendente (mantido; ver Decisões finais) e um cartão por kit, na ordem do endpoint.
  - **Evento sem kits:** estado vazio "Este evento não tem kits cadastrados.", com link "Cadastrar kits" para `/admin/eventos/[id]/editar`. A etapa Kits é estado interno da página de edição e não tem rota própria.
- **D11. Campos do endpoint que ficam sem uso:**
  - **Decisão:** ficam no contrato, mas saem do tipo TypeScript da página: `capacidade`, `categorias`, `totais` (exceto `totais.vendas.restantes`, que o aviso usa) e, no kit, `quantidade`, `vendidos`, `reservados`, `ocupados` e `restantes`.
  - **Por quê:**
    - removê-los não traz ganho funcional;
    - os testes de integração existentes verificam esses campos;
    - `kit.quantidade` serve de conferência da invariante da D6;
    - as consultas de categoria custam pouco.
  - A limpeza fica como recomendação separada.
  - Os campos `totais.confirmadas`, `totais.ocupadas`, `totais.restantes` e `totais.cortesias.*` ficam com critério misto após a D2 (seção 6). Isso reforça a recomendação de removê-los.
- **D12. Barra sem animação.** A largura muda só na carga. A transição atual (`transition-all duration-1000`) anima `width`, que é layout, em várias barras por kit, sem ganho. A barra é decorativa (`aria-hidden`), e o texto "X de Y" é a informação acessível.

**Alternativas descartadas:**
- tabela por kit: risco de overflow no mobile e mais código;
- calcular o resumo no backend: amplia o contrato sem ganho, já que a regra é de apresentação e já tem um ponto único;
- usar `kit.ocupados`: critério divergente;
- usar o contador `vagasCortesiaConfirmadas`: atualizado só pelo código da aplicação.

## 4. Arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `BackEnd/src/modules/eventos/eventos.routes.ts` | modificar | Expor `legadasAtivas` por kit. Contar a cortesia confirmada por kit sem o filtro de visibilidade (D2) |
| `BackEnd/src/modules/eventos/__tests__/controle-vagas.integration.test.ts` | modificar | Cobrir `legadasAtivas`, cortesia com inscrição oculta e a invariante da D6 |
| `frontEnd/src/lib/controle-vagas.ts` | criar | Transforma o kit da API no resumo de vagas (linhas, total, consumidas, percentual, faixa, esgotado) |
| `frontEnd/src/lib/__tests__/controle-vagas.test.ts` | criar | Testes unitários da função pura |
| `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/page.tsx` | modificar | Busca e renderiza título, aviso e cartões por kit. Remove os cards, a barra geral e a seção por categoria |
| `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/__tests__/page.test.tsx` | criar | Teste de componente da página: renderização, estado vazio, erro e soma visível |

## 5. Fluxo

1. A página monta, lê `id` com `useParams` e busca os dois endpoints em paralelo, como hoje.
   - **Falha em `/vagas`:** estado de erro com "Tentar novamente", como hoje.
   - **Falha em `/admin/:id`:** só o nome do evento some, como hoje.
2. **Backend:** monta cada kit como hoje e acrescenta `legadasAtivas = legadasPorKit.get(kit.id) ?? 0` (o mapa já existe na rota). A `cortesia.confirmadas` vem do `groupBy` CORTESIA/CONFIRMADA sem o filtro de visibilidade.
3. **Frontend:** `kits.length === 0` leva ao estado vazio (D10). Caso contrário, cada kit vira `resumoVagasDoKit(kit)` durante a renderização. Nada vai para estado: o resumo é derivado.
4. O cartão mostra o bloco do kit a partir do resumo e a grade a partir de `resumo.linhas`.
5. O aviso de reabertura aparece quando `evento.reaberturaPendente && (totais.vendas.restantes ?? 0) > 0`, como hoje.

## 6. Contratos

**Backend:** em `GET /eventos/admin/:id/vagas`, cada item de `kits[]` ganha um campo e um deles muda de critério.

```ts
legadasAtivas: number;      // novo: VENDA sem tipo, status que ocupa vaga, inclui ocultas
cortesia: { vagas: number; confirmadas: number /* agora inclui ocultas */; reservadas: number; restantes: number };
```

Os demais campos de `kits[]` não mudam. Como `totalCortesiasConfirmadas` é a soma da mesma consulta de cortesia, cinco campos de `totais` passam a incluir as cortesias ocultas:
- `totais.cortesias.confirmadas`;
- `totais.cortesias.restantes`;
- `totais.confirmadas` (= vendas confirmadas visíveis + cortesias confirmadas com ocultas);
- `totais.ocupadas`;
- `totais.restantes`.

Os quatro últimos ficam com **critério misto**: a parte de venda ainda vem da contagem por categoria, que esconde as ocultas, e a parte de cortesia passa a incluí-las. Nenhum desses campos é lido pela página nova. A página atual lê `totais.confirmadas`, `totais.ocupadas` e `totais.reservadas`, e a Etapa 3 a substitui.

**Regra de publicação:** as Etapas 1 e 3 sobem juntas. Publicar a 1 sem a 3 faria a página antiga mostrar "Atletas confirmados" e "% ocupado" com critério misto. `totais.vendas.restantes`, o único campo de `totais` que a página nova lê, não muda: só depende das vendas.

**Frontend** (`lib/controle-vagas.ts`):

```ts
export interface KitVagasApi {
  id: string; nome: string;
  tipos: { tipo: TipoInscricao; quantidade: number | null; reservadas: number; confirmadas: number }[];
  economicaLigada: boolean;
  participaCapacidadeVenda: boolean;
  legadasAtivas: number;
  cortesia: { vagas: number; confirmadas: number; reservadas: number };
}
export type ChaveLinhaVagas = TipoInscricao | 'CORTESIA' | 'SEM_TIPO';
export type EstadoLinhaVagas = 'COM_LIMITE' | 'SEM_LIMITE' | 'DESLIGADA' | 'SEM_COTA';
export type FaixaOcupacao = 'NORMAL' | 'ALERTA' | 'CRITICA';
export interface LinhaVagas {
  chave: ChaveLinhaVagas; rotulo: string; estado: EstadoLinhaVagas;
  total: number | null;            // null só em SEM_LIMITE
  consumidas: number; confirmadas: number; emPagamento: number; // SEM_TIPO: consumidas = total, sem divisão
  percentual: number | null;       // null sem barra (sem limite, desligada, sem cota, total 0)
  faixa: FaixaOcupacao | null; esgotada: boolean;
}
export interface ResumoVagasKit {
  linhas: LinhaVagas[];
  total: number | null; semCotasPorTipo: boolean;
  consumidas: number; confirmadas: number; emPagamento: number; semTipo: number;
  percentual: number | null; faixa: FaixaOcupacao | null; esgotado: boolean;
}
export function resumoVagasDoKit(kit: KitVagasApi): ResumoVagasKit;
```

- Rótulo da cortesia: "Cortesia". Rótulo das legadas: "Sem tipo (anteriores)".
- Na página, as cores da barra e dos selos vêm de lookup maps estáticos indexados por `FaixaOcupacao`. Nenhuma classe é montada por concatenação.

**Interface:**
- **Árvore:** `ControleDeVagasPage` é dona do estado `dados | loading | erro | eventoNome`, como hoje. `CartaoVagasKit` recebe `{ kit }` e `CelulaVagas` recebe `{ linha }`. Os dois são funções no nível do módulo, não exportadas (o arquivo de página só pode exportar o default) e sem estado próprio.
- **Semântica:**
  - `h1` da página;
  - cada kit é uma `<section aria-labelledby>` com `h2` no nome;
  - as linhas ficam em `<ul>`/`<li>`;
  - os selos são texto;
  - o link do estado vazio é `<Link>` nativo;
  - não há elementos interativos novos.
- **Grade:** `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`, com `min-w-0` nas células, `break-words` nos rótulos, `shrink-0` só nos números curtos e `flex-wrap` na linha de nome e selos do kit. Sem `whitespace-nowrap` e sem largura mínima fixa no mobile.
- **Movimento:** não há animação nova (D12), então não há o que tratar para movimento reduzido. O spinner de carregamento continua como hoje.
- **Cliques repetidos:** só "Tentar novamente", que já fica desabilitado em `loading`, pois a tela inteira troca para o spinner.
- **Performance:** poucos kits, com até 7 linhas cada. A derivação na renderização é O(linhas), sem memoização. Verificação: o React Profiler na carga mostra um único commit após os dados chegarem.
- **Textos de interface:** sem travessão; separadores com "·" ou vírgula.

## 7. Riscos e casos excepcionais

| Risco | Mitigação |
|---|---|
| Total do kit diverge da soma das linhas | O total é calculado a partir das linhas na função pura. Teste de igualdade e teste da invariante `kit.quantidade + cortesia.vagas` no backend |
| Inteira sem limite mostra 0, NaN ou "de null" | Estado `SEM_LIMITE`, total do kit nulo e `percentual` nulo. Teste |
| Linha com total 0 aparece "Esgotada" ou com divisão por zero | `esgotada` exige `total > 0`, e o percentual é nulo com total 0. Teste |
| Econômica desligada infla o total | Total = consumidas, mesma regra de `resumirCotasDoKit`. Teste |
| Kit sem linhas de tipo | `semCotasPorTipo`, total nulo, mensagem própria. A cortesia e as legadas ainda aparecem. Teste |
| Kit inativo com inscrições ativas (o endpoint inclui) | Calculado como qualquer kit. Teste de que os números batem. Sem selo "Inativo" (Decisões finais, item 3) |
| Cortesia passa a contar ocultas e o número muda | Alinha com os tipos e as legadas (D2). O endpoint não tem outro consumidor. Teste com inscrição oculta |
| Os contadores dos tipos podem estar dessincronizados | Fora do escopo: são mantidos por gatilho e recalculáveis por `recalcular_contadores_tipo_inscricao`. A tela mostra o mesmo número que o editor usa como piso |
| Overflow no mobile | Padrões da seção 6. Verificação manual em 375px e 320px |
| Evento sem kit fica sem informação | Estado vazio com link (D10). Teste |
| Linha acima do próprio total (cortesia com contagem e contador dessincronizados) esconde a vaga livre de outra linha no selo do kit | Esgotado do kit avaliado por linha (D7). A soma bruta continua visível e a linha estourada aparece em vermelho. Teste unitário com Solidária 4 de 5 e Cortesia 4 de 3 |
| Totais do evento com critério misto (vendas sem ocultas, cortesias com ocultas) | Nenhum deles é lido pela página nova. As Etapas 1 e 3 são publicadas juntas. A remoção desses campos fica como recomendação separada |
| A prestação de contas mostra vagas de cortesia restantes diferentes do controle de vagas quando há cortesia oculta | Divergência que já existia; registrada em "Fora do escopo" |

## 8. Estratégia de testes

**Unitários** (`lib/__tests__/controle-vagas.test.ts`):
1. Cotas INTEIRA 2 e SOLIDARIA 5 + cortesia 3, com consumidas e em pagamento. Conferir o total do kit (soma das linhas), o detalhe confirmadas/em pagamento e a ordem das linhas (cortesia depois da Meia PcD).
2. Legada: a linha "Sem tipo (anteriores)" aparece só com `legadasAtivas > 0`, entra no total e nas consumidas, e o kit mostra `semTipo`.
3. Econômica desligada: estado `DESLIGADA`, total = consumidas e sem barra.
4. Inteira sem limite: total do kit nulo, nenhum percentual e nenhum esgotado.
5. Cortesia cheia: a linha fica esgotada, e o kit só fica esgotado quando todas as linhas `COM_LIMITE` com total maior que 0 estão esgotadas. Casos:
   - Solidária 4 de 5 + Cortesia 4 de 3: kit "8 de 8", 100%, **sem** selo; cortesia esgotada.
   - Kit com todas as cotas e a cortesia em 0: total 0, sem selo.
6. Kit sem linhas de tipo: `semCotasPorTipo` e total nulo.
7. Kit inativo com inscrições: os números batem com a mesma regra.
8. Linha com total 0 e o limite de 99%: 3192 de 3204 dá 99, não 100.

**Integração backend** (`controle-vagas.integration.test.ts`, roda com `TEST_DATABASE_URL`):
9. `legadasAtivas` = 1 com uma legada e 0 sem legadas.
10. Cortesia confirmada com `ocultarRelatorios = true` conta em `cortesia.confirmadas`.
11. Invariante: `quantidade + cortesia.vagas` igual à soma das cotas dos tipos + legadas + cortesia.

**Componente** (`page.test.tsx`, happy-dom, com `apiFetch` e `next/navigation` mockados):
12. Renderiza um cartão por kit com "Consumidas X de Y" e as células. Não renderiza "Por Categoria", "Capacidade total de pessoas" nem "Ocupação geral".
13. Evento sem kits mostra o estado vazio com o link para `/admin/eventos/:id/editar`.
14. Erro em `/vagas` mostra "Tentar novamente".
15. Inteira sem limite mostra "Sem limite" e nenhum "NaN".

## 9. Critérios de aceitação

1. A tela mostra só: título, nome do evento, o aviso de reabertura (quando aplicável) e um cartão por kit. Os cards de resumo, a "Ocupação geral" e a seção "Por Categoria" saem.
2. Cada tipo do kit, a cortesia e as inscrições sem tipo (quando existirem) aparecem sempre visíveis, com total e consumidas no formato da D4 e o detalhe "X confirmadas · Y em pagamento".
3. O total e as consumidas do kit são iguais à soma das linhas mostradas, inclusive a cortesia.
4. Inteira sem limite mostra "Sem limite", sem barra, e nunca 0 nem NaN.
5. A Econômica desligada aparece como "Desligada" com as consumidas.
6. Evento sem kits mostra "Este evento não tem kits cadastrados." com o link para a edição do evento.
7. As consumidas contam as inscrições ocultas dos relatórios, em todas as linhas.
8. Sem overflow horizontal em 375px e 320px.
9. Sem classes Tailwind dinâmicas e sem travessão no texto de interface.
10. Os testes 1 a 15 passam. `npm test` e o typecheck do frontend e do backend ficam verdes. Os testes de integração existentes continuam passando.
11. As alterações de backend (Etapa 1) e da página (Etapa 3) são publicadas no mesmo deploy.

## Suposições

- "Sem tipo (anteriores)" mostra só o total ativo, sem divisão por status, porque `legadasAtivas` é um número.
- A ordem dos kits é a do endpoint (`ordem` ascendente).
- O texto de apoio abaixo do título passa a ser "Inscrições confirmadas e em pagamento consomem vaga."
- A pasta `__tests__` dentro de `app/` segue o padrão de nomes do `vitest.config.ts`, mas ainda não tem precedente no repositório. Confirmar na implementação que o Next não a trata como rota.

## Decisões finais (antes perguntas em aberto)

Aprovadas pelo Pedro em 09/12/2026, junto com a Spec, como estavam propostas:

1. **D2 confirmada:** a cortesia confirmada passa a contar as inscrições ocultas, mantendo um critério único.
2. **Aviso de reabertura pendente:** mantido.
3. **Kit inativo com inscrições ativas:** aparece sem selo. `ativo` não é exposto no endpoint.

## Fora do escopo / Recomendações separadas

- **Remover os campos do endpoint que ficam sem uso** (D11), com prioridade para os cinco campos de `totais` que passam a ter critério misto (seção 6), ajustando os testes de integração que os verificam.
- **Prestação de contas: vagas de cortesia restantes pelo critério de capacidade.** Em `BackEnd/src/modules/eventos/prestacao-de-contas.routes.ts`, `vagasCortesiaRestantes = quantidadeCortesia - resumoKit.vagasCortesia - vagasCortesiaReservadasAtivas`, e `resumoKit.vagasCortesia` só conta cortesias visíveis (`ocultarRelatorios: false`). Com cortesia oculta, o número restante fica maior que o real e diverge do controle de vagas e do piso do editor. A correção é usar o critério de capacidade (contagem sem o filtro de visibilidade) só no cálculo das restantes, mantendo as contagens de exibição do relatório com o filtro, porque o relatório é apresentação. Precisa de um teste de integração com cortesia oculta. Não alterar agora.
- Cancelamento da busca (`AbortController`) ao trocar de evento na página.
- Deep link para a etapa Kits da edição do evento.
- Investigar se `vagasCortesiaConfirmadas`, atualizado pelo código da aplicação, deveria virar gatilho, como os contadores dos tipos.

Restrições do projeto: sem commit nem staging; sem migration (esta Spec não cria nenhuma).
