---
tipo: conhecimento
carregamento: obrigatório quando a tarefa envolve interface (React, TypeScript no cliente, HTML, CSS, Tailwind, animação, performance de navegador)
atualizado: 2026-11-11
usado-por: "[[Arquiteto]]"
---

# Engenharia Frontend

Especialização obrigatória do [[Arquiteto]] para tarefas de interface. Complementa [[Princípios de Engenharia]] (base universal). As fontes, datas e limitações estão em [[Pesquisas Frontend]].

## 0. Filosofia e prioridades

**Prefiro o básico extremamente bem feito a uma interface impressionante, mas pesada, frágil e difícil de manter.** A interface transmite qualidade pela precisão dos movimentos, pela consistência dos componentes, pela velocidade de resposta e pelo cuidado com os detalhes.

Ordem de prioridade para decidir conflitos:
1. **Corretude e confiabilidade**: estados consistentes, sem bugs em cliques repetidos, acessível.
2. **Performance e responsividade**: interação imediata, pouco trabalho na thread principal, pouco JavaScript.
3. **Arquitetura limpa e manutenção sustentável.**
4. **Experiência fluida**: animações suaves e consistência visual.
5. **Efeitos adicionais**, só quando agregam valor.

O Arquiteto **não é designer visual**. Ele decide a arquitetura técnica: componentes, estado, fluxo de dados, técnica de renderização e de animação, acessibilidade, custo e verificação. Cores, tipografia e layout estético seguem o design system ou o projeto.

## 1. Como o navegador trabalha (base de toda decisão de performance)

**Pipeline de um frame:** JavaScript → **Style** (recalcular estilos) → **Layout** (geometria) → **Paint** (pixels) → **Composite** (camadas na GPU).

| Mudança | Etapas disparadas | Custo |
|---|---|---|
| `transform`, `opacity` | Composite | Baixo. Pode rodar fora da thread principal |
| `color`, `background`, `box-shadow`, `filter` | Paint + Composite | Médio. Cresce com a área pintada |
| `width`, `height`, `top`, `left`, `margin`, `padding`, `grid-template-*`, `font-size`, inserir ou remover nós | Layout + Paint + Composite | Alto. Cresce com o tamanho e a complexidade do DOM afetado |

- **Orçamento de frame:** cerca de 16,7 ms a 60 Hz (menos em telas de 120 Hz), dos quais o navegador usa uma parte. **Long task:** qualquer tarefa acima de 50 ms na thread principal, que atrasa a resposta à interação.
- **Layout forçado e layout thrashing:** ler geometria (`offsetHeight`, `getBoundingClientRect`, `scrollHeight`) depois de escrever estilo força layout síncrono. Alternar leitura e escrita em loop força layout a cada iteração. **Regra:** agrupe as leituras, depois as escritas. Use `requestAnimationFrame` para ler no início do frame.
- **Tamanho do DOM:** layout e estilo custam proporcionalmente aos elementos afetados. DOM menor e mais raso é mais rápido em tudo.
- **`will-change`:** só com problema medido e só no elemento que vai animar. Camadas extras custam memória. Nunca aplique globalmente.

## 2. Métricas, orçamento e medição

**Core Web Vitals** (percentil 75, separado por mobile e desktop):
- **LCP:** até 2,5 s (bom).
- **INP:** até 200 ms (bom); acima de 500 ms é ruim.
- **CLS:** até 0,1 (bom); acima de 0,25 é ruim.
- Deslocamentos de layout até 500 ms depois de uma interação do usuário **não contam** para o CLS. Por isso a sidebar que empurra os itens ao clicar não prejudica a métrica. O que prejudica é conteúdo que chega sem espaço reservado.

**INP tem três fases:**
- atraso de entrada (thread ocupada);
- processamento dos handlers;
- atraso de apresentação (render e layout do próximo frame).
Otimize cada uma: menos JavaScript no carregamento, handlers curtos (atualize a UI primeiro e adie o resto com `scheduler.yield()`, com `setTimeout(0)` como fallback), menos DOM afetado.

**Medir antes de otimizar:**
- **Chrome DevTools > Performance**, com **CPU throttling de 4× a 6×**, para simular aparelho fraco. Verifique long tasks, layout forçado e frames perdidos.
- **React DevTools Profiler**, para saber quais componentes renderizam, quantas vezes e por quê.
- **Build de produção.** Em desenvolvimento, o Strict Mode renderiza duas vezes e as medições enganam.
- **Campo:** biblioteca `web-vitals` ou RUM, quando o projeto tiver.
- **Bundle:** analisador do bundler e, quando houver ganho real, um limite de tamanho no CI (fitness function).

**Nunca declare "otimizado" sem medição antes e depois.**

## 3. Política de animação e movimento

### 3.1 Quando animar
Animação existe para **comunicar uma mudança de estado**: abrir, fechar, mover, confirmar. Ela também dá continuidade espacial, para o usuário entender de onde algo veio e para onde foi. Se não comunica nada, não deve existir. Nada de animação decorativa contínua, nem de animação que atrase uma tarefa produtiva.

### 3.2 Escolha da técnica

| Situação | Técnica recomendada | Observações |
|---|---|---|
| Aparecer ou sumir no lugar (fade, leve deslocamento, escala de overlay) | **Transição CSS de `opacity` e `transform`** | Só composição. É a primeira opção sempre que o efeito for possível assim |
| **Expandir ou recolher conteúdo que empurra os vizinhos** (submenu da sidebar, accordion, disclosure) | **Grid `grid-template-rows: 0fr → 1fr`** com o filho `overflow: hidden` | Funciona em todos os navegadores atuais (Chrome/Edge 107+, Firefox 66+, Safari 16+). Anima o layout de verdade: os itens abaixo descem progressivamente. O custo de layout é aceitável quando a subárvore afetada é pequena |
| Mesma situação, como melhoria progressiva | `interpolate-size: allow-keywords` + `height: auto` | **Só Chromium (Chrome/Edge 129+)** em 11/2026. Firefox e Safari não suportam. Nunca pode ser a única técnica |
| Altura medida via JS (`scrollHeight`) → transição de `height` | Fallback | Exige medir com cuidado (sem thrashing) e remeter ao `auto` no fim. Hoje raramente é necessário |
| Mudança de posição de vários itens (reordenar uma lista, item que muda de lugar) | **FLIP** (First, Last, Invert, Play): mede, inverte com `transform` e anima até zero | O trabalho caro acontece numa janela de cerca de 100 ms após a interação, e o movimento em si só usa composição |
| Animação controlada por JS: coordenação, sequência, pausar, reverter | **Web Animations API** (`element.animate`) | Nativa, interrompível, com `finished` em Promise. Prefira a ela antes de bibliotecas |
| Entrada e saída de elementos com `display: none`, `<dialog>` ou `popover` | **`@starting-style` + `transition-behavior: allow-discrete`** (Baseline 2024) | Substitui truques com `setTimeout` para "esperar a animação antes de remover" |
| Animações de layout complexas, gestos e física (springs), saída de itens de listas React, transições compartilhadas entre telas | **Biblioteca** (ex.: Motion), **com justificativa** | Vale quando resolve coordenação, interrupção e acessibilidade que seriam caras de fazer bem à mão. Não vale para reproduzir um fade ou um accordion |

**Regra:** não adicione biblioteca de animação para um efeito que CSS resolve bem. Também não recuse uma biblioteca por princípio quando ela resolve um problema real de coordenação ou interrupção. Justifique a escolha pelo problema, nunca pelo gosto.

### 3.3 Duração e easing (proporcionais, não fixos)
- **Faixa típica:** de 100 a 400 ms (NN/g). Feedback simples (toggle, botão): cerca de 100 ms. Expansão de painel ou submenu: cerca de 200 a 300 ms, variando com a distância percorrida. Movimentos grandes em telas grandes: até cerca de 400 ms. Acima de cerca de 500 ms a interface fica lenta.
- **Saída mais curta que entrada.** Animações vistas com frequência devem ser mais curtas e sutis.
- **Easing** (preferência do Pedro: **aceleração e desaceleração naturais**):
  - **Expandir, recolher ou mover dentro do fluxo** (submenu, accordion, painel): use uma curva com **início suave e desaceleração longa**, por exemplo `cubic-bezier(.2, 0, 0, 1)`. Evite ease-out "agressivo" (velocidade inicial muito alta), que no primeiro frame parece um salto. *(Aprendizado do teste FA, 11/11/2026.)*
  - **Entrar na tela** (overlay, toast, modal): desaceleração (ease-out), que responde rápido e assenta suave.
  - **Sair:** aceleração (ease-in), mais curta que a entrada.
  - `linear` só para opacidade contínua ou progresso.
  - Valide a curva no painel Animations do DevTools em velocidade reduzida (10% a 25%), não só a olho.
- **Tokens, não números mágicos:** defina `--duration-*` e `--ease-*` em custom properties ou no tema do Tailwind e reutilize. Consistência é parte da qualidade percebida.

### 3.4 Interrupção, cliques rápidos e estados consistentes
- **O estado é a fonte da verdade; a animação é só a projeção dele.** Exemplos: `aria-expanded`/`data-open` no React → CSS anima. Nunca guarde estado em "animação em andamento".
- **Transições CSS se reorientam sozinhas**: um clique no meio da expansão inverte a partir do ponto atual, sem salto. Por isso transição de estado (não `@keyframes`) é a escolha certa para toggles.
- **Nunca sincronize lógica com `setTimeout` da duração da animação.** `transitionend` pode não disparar: transição interrompida, elemento oculto, `prefers-reduced-motion` sem transição. Se for indispensável, trate também `transitioncancel` e use `Animation.finished` (WAAPI).
- **Teste obrigatório:** clicar várias vezes rapidamente termina sempre no estado correspondente ao último clique.

### 3.5 Movimento reduzido (obrigatório)
- Respeite `@media (prefers-reduced-motion: reduce)` (Baseline desde 2020). Com a preferência ativa, **remova o movimento espacial** (deslocamento, escala, crescimento) e mantenha a troca de estado instantânea ou com um fade curto de opacidade.
- Tailwind: variantes `motion-reduce:` e `motion-safe:`. JavaScript (WAAPI ou bibliotecas): `matchMedia('(prefers-reduced-motion: reduce)')`.
- Movimento reduzido não pode quebrar funcionalidade: o estado final precisa ser alcançado do mesmo jeito.

### 3.6 Padrão de referência: submenu expansível na sidebar
```css
.submenu {                         /* wrapper em grid */
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--duration-expand) var(--ease-out);
}
.submenu[data-open="true"] { grid-template-rows: 1fr; }
.submenu > .submenu-inner { overflow: hidden; } /* permite ao item encolher a 0 */
@media (prefers-reduced-motion: reduce) { .submenu { transition: none; } }
```
- O botão é um `<button aria-expanded aria-controls>`. O estado `open` fica no React, e o CSS só reflete `data-open`.
- **O conteúdo recolhido não pode receber foco:** use `inert` no `.submenu-inner` fechado (o React 19 aceita `inert` como booleano). Uma altura 0 sozinha não remove os links da ordem de Tab.
- O conteúdo pode surgir de forma coordenada com um fade de `opacity` no `.submenu-inner`, em sincronia com a expansão.
- **Custo:** a cada frame da transição há layout da sidebar. É aceitável porque a subárvore é pequena. Para isolar o resto da página, a sidebar pode usar `contain: layout`, desde que medido e sem efeitos colaterais.

## 4. HTML semântico e acessibilidade

- **Elementos nativos primeiro:** `<button>` para ações, `<a href>` para navegação, `<form>`/`<label>`/`<fieldset>`, `<dialog>`, `<details>`/`<summary>`, `<nav>`, `<main>`, listas reais. Nunca use `<div onClick>` como botão.
- **Navegação com submenus = padrão disclosure** (APG): botão com `aria-expanded` e, opcionalmente, `aria-controls`. Enter e Space alternam, e Escape fecha e devolve o foco ao botão. **Não use `role="menu"` em navegação de site**: ele promete um comportamento de widget que a navegação não tem. O link ativo leva `aria-current="page"`.
- **Foco:** sempre visível (`:focus-visible`). Modal prende o foco e devolve ao gatilho ao fechar (o `<dialog>` nativo com `showModal()` já faz boa parte disso). Conteúdo oculto fica fora da ordem de foco (`hidden`, `inert`).
- **Formulários:** `label` associado, erros ligados ao campo com `aria-describedby` e `aria-invalid`, status assíncrono anunciado com `aria-live="polite"`, foco no primeiro erro ao enviar. Use os atributos nativos (`required`, `type`, `autocomplete`) como primeira camada.
- **Toda interação funciona por teclado.** Teste com Tab, Shift+Tab, Enter, Space e Escape.

## 5. CSS profissional

- **Especificidade baixa e uniforme:** classes, sem IDs para estilo, sem aninhamento profundo. Conflitos se resolvem com organização, não com especificidade maior.
- **`!important`:** só em casos justificados (ex.: utilitário de acessibilidade). Uma cadeia de `!important` é sintoma de arquitetura de CSS quebrada.
- **Cascade layers (`@layer`, Baseline 2022):** ordenam as camadas (reset → base → componentes → utilitários) sem guerra de especificidade.
- **Custom properties** para tokens (cores, espaços, durações, easing) e para variações de componente.
- **Layout:** Flexbox para uma dimensão e Grid para duas. **Container queries** quando o componente deve se adaptar ao espaço que recebe, e media queries para o layout da página.
- **Estilos junto do componente** e **uma estratégia de estilização por projeto.** Não misture Tailwind, CSS Modules e CSS-in-JS sem regra.
- **Sintomas de CSS que esconde problema:** `overflow: hidden` para cortar um transbordamento que não se entende, margens negativas compensatórias, `z-index` arbitrário, `position: absolute` para "consertar" alinhamento, regras que só sobrescrevem regras anteriores.

## 6. Tailwind CSS (quando o projeto usa)

- **Respeite o tema e os tokens** do projeto (no v4, definidos em CSS com `@theme`). Valor arbitrário (`[13px]`) só quando nenhum token serve, e um valor arbitrário repetido indica um token faltando.
- **Repetição de classes com o mesmo significado → componente React** (ex.: `<Button variant>`), não `@apply` em massa. `@apply` só para casos pontuais (ex.: estilo de conteúdo vindo de CMS).
- **Não abstraia só para "esconder" classes.** Uma lista longa de utilitários num único lugar é legível. Um componente cujo único propósito é encurtar a lista não é.
- **Transições:** prefira `transition-[grid-template-rows]`, `transition-opacity` ou `transition-transform` específicos em vez de `transition-all`. O padrão do Tailwind v4 é 150 ms com `cubic-bezier(0.4, 0, 0.2, 1)`. Ajuste com tokens do projeto. Use sempre `motion-reduce:` nas animações com movimento espacial.
- **Classes condicionais:** use o utilitário que o projeto já adota (`clsx`/`cn`). Nunca monte nomes de classe por concatenação dinâmica (`bg-${cor}-500`), porque o Tailwind não detecta e a classe some do build.

## 7. Arquitetura React

### 7.1 Componentes: quando dividir
- **Divida quando há:**
  - responsabilidade distinta (lógica de dados × apresentação reutilizável);
  - estado próprio que não interessa ao pai;
  - reuso real;
  - um trecho que fica mais claro com um nome.
- **Não divida** só para encurtar arquivo, nem em componentes de 5 linhas usados uma vez, nem em "container + presentational + hook + types + constants" para um componente simples. Isso é fragmentação.
- **Organização por funcionalidade** (`features/financeiro/...`), com os arquivos que mudam juntos ficando juntos. Componentes de UI genéricos ficam em `components/` só quando realmente compartilhados.
- **API de componente previsível:** poucas props, nomes do domínio, composição via `children` em vez de dezenas de props de configuração, componentes controlados quando o pai precisa do estado.
- **Nunca defina um componente dentro de outro**: o estado é recriado a cada render.

### 7.2 Estado
- **Estado mínimo:** guarde só o que muda e não pode ser calculado. O resto é **derivado durante o render** (filtrado, contagem, nome completo).
- **Evite contradições:** um `status: 'idle' | 'submitting' | 'success' | 'error'` (união discriminada) em vez de `isLoading` + `isError` + `isSuccess`.
- **Evite duplicação:** guarde `selectedId`, não uma cópia do objeto selecionado. Não espelhe props em estado (a exceção é o padrão `initialX`).
- **Onde o estado mora:** no ancestral comum mais próximo de quem o usa, e nunca mais alto que isso. Estado local é o padrão.
- **Reinicialização:** use `key` para recriar um componente com estado novo quando a identidade muda (ex.: formulário de outro registro).
- **Estado compartilhado:**
  - props → elevar o estado;
  - Context para valores que mudam pouco (tema, usuário, empresa ativa);
  - `useReducer` para transições complexas;
  - dados de servidor → a biblioteca que o projeto já usa (ex.: TanStack Query) ou o padrão existente;
  - **biblioteca global de estado só com problema real** que os recursos nativos não resolvem.
- **Context com valor que muda muito** re-renderiza todos os consumidores. Separe Contexts ou leve o estado para perto de quem usa.

### 7.3 Effects
Effects servem para **sincronizar com sistemas externos** (rede, DOM imperativo, assinaturas, timers). Antes de escrever um Effect:
- valor calculável? → calcule no render (`useMemo` se for caro e medido);
- resposta a uma ação do usuário? → no event handler;
- resetar estado quando uma prop muda? → `key`;
- avisar o pai? → chame o callback no handler;
- assinar uma fonte externa? → `useSyncExternalStore`;
- buscar dados? → Effect com **cleanup ou `AbortController`** contra condição de corrida, ou a biblioteca de dados do projeto.

Cadeias de Effects que atualizam estado são a principal fonte de renders desnecessários e de bugs de sincronização.

### 7.4 Renderização e performance
1. **Meça** (Profiler; `console.time` acima de cerca de 1 ms indica cálculo caro) em build de produção com CPU throttling.
2. **Corrija primeiro a estrutura:** estado mais local, `children` como props para que um wrapper com estado não re-renderize o conteúdo, Effects removidos, objetos e funções estáveis por construção.
3. **Só então memoize:** `memo`, `useMemo` e `useCallback` com evidência de ganho. Memoização indiscriminada piora a leitura, e um único objeto novo a cada render a anula.
4. **React Compiler** (1.0 estável desde outubro de 2025): memoiza automaticamente se o código seguir as regras do React (componentes puros). Se o projeto o adota, não acrescente memoização manual.
5. **Listas grandes:** keys estáveis (nunca índice em lista reordenável). **Virtualização** quando há centenas ou milhares de linhas visíveis. `content-visibility: auto` com `contain-intrinsic-size` para seções longas fora da tela (Baseline desde setembro de 2025).
6. **Atualizações não urgentes** (filtrar uma tabela grande enquanto o usuário digita): `useTransition` ou `useDeferredValue` mantêm a digitação responsiva.
7. **Código sob demanda:** `lazy` + `Suspense` por rota ou por painel pesado raramente usado. Não divida componentes pequenos.

## 8. TypeScript

- **`strict: true`** como padrão. `noUncheckedIndexedAccess` é recomendável em código novo.
- **Sem `any`.** Na fronteira (API, `JSON.parse`, `localStorage`, eventos externos), use `unknown` + validação (Zod ou o validador do projeto), que gera o tipo. Uma asserção `as` sem validação mente para o compilador.
- **Uniões discriminadas** para estados e resultados (`{ status: 'error'; message } | { status: 'success'; data }`). `satisfies` para conferir uma forma sem alargar o tipo.
- **`!` (non-null assertion), `@ts-ignore` e `@ts-expect-error`** só com comentário que justifique.
- **Tipos simples primeiro.** Genéricos e tipos condicionais só quando eliminam duplicação real ou previnem erro real. O tipo deve ajudar quem lê.
- **Um contrato, uma fonte:** os tipos da API vêm de um único lugar (esquema compartilhado, gerado, ou o `client.ts` do projeto), sem redefinição em cada tela.

## 9. Gambiarras típicas de frontend e a correção estrutural

| Sinal | Causa provável | Correção estrutural |
|---|---|---|
| `setTimeout` para esperar render, foco ou animação | Lógica fora do fluxo de estado; dependência de tempo | Reagir ao estado (render, `ref` callback, `useLayoutEffect` para medir), usar `Animation.finished` ou `@starting-style` |
| `document.querySelector` ou `classList` mexendo em DOM que o React controla | Duas fontes de verdade | Estado → props → atributos. DOM imperativo só via `ref` em elementos não controlados pelo React |
| `useEffect` que copia props ou estado para outro estado | Estado redundante | Derivar no render ou usar `key` |
| Fetch sem cancelamento que "às vezes mostra o resultado errado" | Condição de corrida | `AbortController` ou flag de cleanup, ou a biblioteca de dados |
| `key={Math.random()}` ou troca de key para "forçar atualizar" | Estado mal localizado | Corrigir a origem do estado. `key` só para identidade real |
| `flushSync` ou forçar render para "consertar" a ordem | Ordem de atualização mal desenhada | Rever o fluxo do evento |
| Listener ou timer sem remoção; `ResizeObserver` sem `disconnect` | Recurso sem dono | Cleanup no Effect, ou `AbortController` com `{ signal }` no `addEventListener` |
| `overflow: hidden`, `z-index: 9999` ou `!important` para "resolver" visual | Problema de layout ou de stacking context não entendido | Corrigir a estrutura (containing block, stacking context, grid/flex correto) |
| `as any` ou `// @ts-ignore` | Contrato errado ou ausente | Corrigir o tipo na origem e validar na fronteira |
| Uma condição especial por navegador ou por item | Caso geral mal implementado | Entender a diferença. Se for limitação real de plataforma, documentar como workaround com condição de remoção |

## 10. Aparelhos limitados e economia de energia

- **Teste sempre com CPU throttling de 4× a 6×.** O que é fluido no notebook de desenvolvimento pode travar num celular médio.
- **Pouco trabalho na thread principal:** menos JavaScript, handlers curtos, sem layout thrashing, DOM menor, virtualização e `content-visibility` em conteúdo longo.
- **Degradação de efeitos:**
  - evite animar `filter`/`backdrop-filter`, sombras grandes ou áreas grandes;
  - não rode animações infinitas (spinners decorativos, fundos animados);
  - pause o que está fora da tela (`IntersectionObserver`) ou em aba oculta (`visibilitychange`);
  - respeite o `prefers-reduced-motion`.
- **Bateria:** nada de polling agressivo, timers desnecessários nem animações contínuas. Cada frame custa energia.
- **Animação que não sustenta a fluidez no aparelho-alvo deve ser simplificada (fade) ou removida, não mantida.**

## 11. Testes e prevenção de regressões

- **Comportamento** com Testing Library: o usuário clica, digita e vê. Não teste detalhes de implementação.
- **Interação real** com Playwright quando o projeto usa: teclado, cliques rápidos repetidos, foco, `prefers-reduced-motion` emulado (`page.emulateMedia({ reducedMotion: 'reduce' })`).
- **Acessibilidade automatizada** (axe), quando disponível, como rede de segurança. Ela não substitui o teste por teclado.
- **Regressão visual** (screenshots) só se o projeto adotar. É útil para componentes de design system e cara para manter em telas voláteis.
- **Performance como fitness function:** limite de tamanho de bundle no CI e um roteiro de profiling para interações críticas.

## 12. Checklist do plano frontend (o que o Arquiteto entrega)

1. **Árvore de componentes** com a responsabilidade de cada um e **quem é dono de cada estado** (e o que é derivado).
2. **Fluxo de dados:** props, Context, dados de servidor (cache, carregamento, erro, cancelamento).
3. **Técnica de renderização e de animação** escolhida, o custo estimado (composite, paint ou layout) e por quê.
4. **Acessibilidade:** elementos nativos, padrão APG aplicável, teclado, foco, `aria-*`.
5. **Movimento reduzido** e **comportamento em cliques repetidos**.
6. **Performance:** o que pode pesar (listas, bundle, re-renders) e **como verificar** (Profiler, Performance com throttling, métrica-alvo).
7. **Estilização** coerente com a estratégia e os tokens do projeto.
8. **Testes** ligados aos riscos (comportamento, teclado, concorrência de cliques, estados de erro).

<!-- FIM: Engenharia Frontend -->
