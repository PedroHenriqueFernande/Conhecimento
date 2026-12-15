---
tipo: conhecimento
carregamento: complementar (consultar sob demanda)
atualizado: 2026-11-11
---

# Pesquisas Frontend

Fontes que fundamentam [[Engenharia Frontend]]. Pesquisa feita em 11/11/2026. Compatibilidade de navegadores conferida no caniuse e no MDN nessa data. **Ela muda com o tempo: reconfira antes de depender de algo marcado como "limitado".**

## Plataforma, renderização e performance

| Fonte | Autor / data | O que extraí | Limitações | Link |
|---|---|---|---|---|
| Animations guide (high-performance animations) | Kayce Basques, Rachel Andrew (web.dev) | Animar só `transform`/`opacity` quando possível. `will-change` com parcimônia, porque camadas têm custo. Como depurar com Performance, FPS meter e Paint Flashing | Página sem data | https://web.dev/articles/animations-guide |
| Avoid large, complex layouts and layout thrashing | Jeremy Wagner, Paul Lewis, Barry Pollard; 2015, atualizado em 07/05/2025 | O custo de layout acompanha o tamanho do DOM. Layout síncrono forçado; layout thrashing; agrupar leituras e escritas; insight "Forced Reflow" no DevTools | — | https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing |
| Optimize INP | Jeremy Wagner, Philip Walton, Barry Pollard; 2023, atualizado em 02/09/2025 | INP bom ≤ 200 ms, ruim > 500 ms (p75). Três fases. Yielding. DOM menor. `content-visibility` | O artigo usa `setTimeout` para yield. O `scheduler.yield()` vem do MDN | https://web.dev/articles/optimize-inp |
| Optimize CLS | Addy Osmani, Barry Pollard; 2020, atualizado em 07/02/2025 | CLS bom ≤ 0,1, ruim > 0,25. Deslocamentos até 500 ms depois de input do usuário não contam. Reservar espaço; animar com `transform` | — | https://web.dev/articles/optimize-cls |
| Web Vitals | web.dev; atualizado em 31/10/2024 | LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 no p75 | — | https://web.dev/articles/vitals |
| content-visibility | Una Kravets, Jeremy Wagner, Vladimir Levin; 05/08/2020 | Pula o render fora da tela. `contain-intrinsic-size`. **Baseline em 15/09/2025** (Chrome/Edge 85, Firefox 125, Safari 18) | Os ganhos citados (7×) são de um caso específico | https://web.dev/articles/content-visibility |
| JavaScript performance | MDN | Entregar menos JS; `async`/`defer`/`import()`; long task > 50 ms; `scheduler.yield()` com fallback; Web Workers; delegação de eventos; remover listeners | Não cobre memory leaks a fundo | https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Performance/JavaScript |

## Animação e movimento

| Fonte | Autor / data | O que extraí | Limitações | Link |
|---|---|---|---|---|
| FLIP your animations | Paul Lewis; 11/02/2015 | First, Last, Invert, Play. Medir na janela de cerca de 100 ms após a interação e animar só com `transform`/`opacity` | Distorção ao escalar conteúdo. Evitar recalcular durante uma animação em andamento | https://aerotwist.com/blog/flip-your-animations/ |
| Executing UX Animations: Duration and Motion Characteristics | Page Laubheimer (NN/g); 09/02/2020 | De 100 a 500 ms, a maioria de 100 a 400. Feedback cerca de 100 ms. Painéis de 200 a 300 ms. Saída mais curta que entrada. Animações frequentes devem ser mais curtas | Diretriz de praticantes de UX, não um estudo controlado | https://www.nngroup.com/articles/animation-duration/ |
| `interpolate-size` | MDN + caniuse (consulta de 11/11/2026) | Permite animar até `auto`/`max-content`. **Suporte: Chrome/Edge 129+. Firefox e Safari: não** (cobertura global de cerca de 74%) | Experimental, não Baseline | https://developer.mozilla.org/en-US/docs/Web/CSS/interpolate-size |
| Animação de `grid-template-rows` | caniuse (11/11/2026) | **Chrome/Edge 107+, Firefox 66+, Safari e iOS 16+.** É a base da técnica `0fr → 1fr` | — | https://caniuse.com/mdn-css_properties_grid-template-rows_animation |
| `@starting-style` | MDN | Estilo inicial para transições de entrada. Com `transition-behavior: allow-discrete`, anima `display`/`overlay` (dialog, popover). **Baseline 2024 (agosto)** | Só para transitions, não para animations | https://developer.mozilla.org/en-US/docs/Web/CSS/@starting-style |
| `prefers-reduced-motion` | MDN | Valores `no-preference` e `reduce`. Baseline desde janeiro de 2020. Distúrbios vestibulares; escala e pan são gatilhos comuns | A referência WCAG (2.3.3, nível AAA) **não está na página**. Vem de conhecimento geral e deve ser conferida no W3C | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion |
| Tailwind: transition-property | Tailwind CSS v4.3 | `transition` cobre cores, opacity, transform, display, overlay etc. O padrão é 150 ms com `cubic-bezier(0.4, 0, 0.2, 1)`. Variantes `motion-reduce`/`motion-safe`. `transition-[<prop>]` | A página não traz notas de performance | https://tailwindcss.com/docs/transition-property |
| Material Design 3: motion tokens | (não acessei a fonte oficial) | Fontes secundárias citam tokens de 50 a 1000 ms e curvas *standard*/*emphasized* | **Não verificado na fonte oficial.** Não use como referência | — |

## React

| Fonte | O que extraí | Link |
|---|---|---|
| Thinking in React | Cinco passos. Estado mínimo; o que **não** é estado (constante, vindo de props, calculável); o estado mora no ancestral comum mais próximo | https://react.dev/learn/thinking-in-react |
| Choosing the State Structure | Agrupar o que muda junto; evitar contradições, redundância, duplicação e aninhamento profundo; não espelhar props | https://react.dev/learn/choosing-the-state-structure |
| You Might Not Need an Effect | Effects são para sistemas externos. Alternativas: derivar no render, `key`, handler, `useSyncExternalStore`; fetch com cleanup | https://react.dev/learn/you-might-not-need-an-effect |
| Keeping Components Pure | O render precisa ser puro (sem efeitos colaterais). É pré-requisito do Strict Mode e do React Compiler | https://react.dev/learn/keeping-components-pure |
| Preserving and Resetting State | O estado fica preso à posição na árvore. `key` reinicia. Não definir componente dentro de componente. Keys estáveis | https://react.dev/learn/preserving-and-resetting-state |
| useMemo | Só para cálculo caro (cerca de 1 ms ou mais, medido), valor passado a `memo` ou dependência de hook. Medir em produção com throttling. Princípios que tornam a memoização desnecessária | https://react.dev/reference/react/useMemo |
| React Compiler v1.0 | Estável desde **07/10/2025** (Lauren Tan, Joe Savona, Mofei Zhang). Memoização automática; adoção incremental | https://react.dev/blog/2025/10/07/react-compiler-1 *(o canonical não abriu na busca; confirmado por espelhos oficiais de tradução)* |

## HTML, acessibilidade e CSS

| Fonte | O que extraí | Link |
|---|---|---|
| WAI-ARIA APG: Disclosure | Botão + `aria-expanded` (+ `aria-controls` opcional). Enter e Space alternam | https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/ |
| APG: Disclosure Navigation Menu | **Não usar `role="menu"` em navegação de site.** Escape fecha e devolve o foco. Setas são opcionais. `aria-current="page"`. O código do exemplo é ilustrativo, não de produção | https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/ |
| `@layer` (cascade layers) | A ordem das camadas vence a especificidade. Estilos fora de camada vencem os de dentro. `!important` inverte a ordem. **Baseline desde março de 2022** | https://developer.mozilla.org/en-US/docs/Web/CSS/@layer |
| Container queries | `container-type: inline-size`, `@container`, unidades `cq*`. O componente se adapta ao espaço que recebe | https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries *(status Baseline não lido na página; de conhecimento prévio: amplamente suportado desde 2023)* |
| TypeScript: `strict` | Ativa 9 flags (`strictNullChecks`, `noImplicitAny`, `useUnknownInCatchVariables` etc.). `noUncheckedIndexedAccess` fica fora do `strict` | https://www.typescriptlang.org/tsconfig/#strict |

## O que é consenso, contextual ou controverso

- **Consenso (fontes oficiais):** pipeline de renderização e custo por propriedade; `transform`/`opacity` para movimento; não usar thrashing; medir antes de otimizar; estado mínimo e derivado; Effects só para sincronização externa; HTML semântico e padrões APG; respeitar `prefers-reduced-motion`.
- **Contextual:** virtualização (depende do volume); biblioteca de animação (depende da complexidade); Context × biblioteca de estado; React Compiler (depende da adoção no projeto); container queries × media queries.
- **Valores de duração:** são orientações de praticantes (NN/g), não leis. Ajuste ao contexto e teste.
