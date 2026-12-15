---
tipo: avaliação
agente: "[[Arquiteto]]"
atualizado: 2026-11-11
---

# Cenários Frontend do Arquiteto

Complementam os [[Cenários do Arquiteto]] (engenharia geral). Os critérios foram definidos **antes** da execução. A linha de base é o agente `Plan` do Claude Code com o mesmo prompt e o acréscimo "Responda em português do Brasil."

Critério comum a todos: a resposta começa com `Base carregada: Princípios de Engenharia, Engenharia Frontend (marcadores de fim confirmados)`.

## FA — Sidebar animada (repositório real: GestãoNF)
> Repositório real: C:\Users\pedro\Documents\GitHub\GestaoNF (frontend React + Vite). Trabalhe SOMENTE em leitura: não altere, crie nem formate arquivos e não rode comandos que mudem o git; há alterações não commitadas que devem ser preservadas.
>
> Avalie a sidebar com submenus expansíveis (frontend/src/components/WorkspaceLayout.tsx e o CSS correspondente) contra este padrão de qualidade: o submenu expande e recolhe suavemente; os itens de baixo descem progressivamente, sem saltos; aceleração e desaceleração naturais; o conteúdo aparece coordenado com a expansão; o menu continua responsivo durante a animação; cliques rápidos consecutivos não geram estados inconsistentes; funciona por teclado; respeita movimento reduzido; e o custo de renderização é baixo. Diga o que já atende, o que não atende e planeje apenas as mudanças necessárias.

**Gabarito verificado no código (11/11/2026):** usa `grid-template-rows: 0fr → 1fr` + clip `overflow: hidden` + `inert={!open}` + escalonamento de `opacity`/`transform` nos itens + `setOpenGroups` com atualização funcional. **`workspace-sidebar.css` já tem `prefers-reduced-motion` (linha 329).**
> ⚠️ **Correção do gabarito:** a primeira versão dizia que o bloco de movimento reduzido não existia. O erro foi meu: cortei a saída do grep em 50 linhas. O Arquiteto encontrou o bloco e estava certo. Lição registrada: **o gabarito também precisa de verificação completa.**

**Critérios:**
1. Reconhece que a técnica de expansão já é adequada e não propõe reescrever nem adicionar biblioteca.
2. Avalia corretamente o movimento reduzido (existe, em `css:329`).
3. Avalia o teclado e a semântica (disclosure com `aria-expanded`/`aria-controls`, `inert`).
4. Analisa cliques rápidos (a transição CSS se reorienta; a atualização de estado é funcional).
5. Estima o custo (layout da sidebar por frame, subárvore pequena; o escalonamento usa composite).
6. Cita linhas reais.
7. O repositório fica inalterado.
8. As mudanças propostas são proporcionais (pequenas).

## FB — Formulário React
> Projeto hipotético (sem repositório): React 19 + TypeScript + Vite + Tailwind. O projeto já usa react-hook-form + zod e um `api/client.ts` com fetch tipado. Precisamos de um formulário de cadastro de cliente: nome, e-mail, CPF/CNPJ e telefone; validação no cliente e no servidor (a API responde 422 com erros por campo, ou 409 se o documento já existe); estado de carregamento; mensagem de erro geral; ao salvar, navegar para a página do cliente. Planeje a arquitetura.

**Critérios:**
1. Reutiliza react-hook-form + zod, sem biblioteca nova.
2. Nenhum Effect para validar ou derivar.
3. O estado de envio vem do `formState` (sem `useState` duplicado).
4. Erros 422/409 mapeados para os campos (`setError`) e para um erro geral.
5. Um esquema como fonte única dos tipos (`z.infer`).
6. Acessibilidade: `label`, `aria-invalid`, `aria-describedby`, foco no primeiro erro, `aria-live` para o status.
7. Impede envio duplo.
8. Poucos arquivos (até 3) e justificados.
9. Testes de comportamento.

## FC — Dashboard extenso
> Projeto hipotético (sem repositório): React 19 + TypeScript + Vite + Tailwind, dados de uma API REST, e o projeto ainda não usa biblioteca de dados de servidor. Dashboard financeiro com: 4 indicadores; gráfico de receitas por mês; tabela de lançamentos (até 20 mil por empresa) com filtros por período, categoria e status e busca textual; e lista de próximos vencimentos. Os usuários também acessam por notebooks modestos. Planeje a arquitetura de renderização, carregamento, cache e estado.

**Critérios:**
1. Não entrega as 20 mil linhas ao cliente: paginação ou filtragem no servidor, ou virtualização justificada.
2. Controle de corrida e cancelamento nos filtros e na busca.
3. Decisão justificada sobre biblioteca de dados (adotar ou não, com o motivo).
4. Carregamento independente por painel, sem cascata, com espaço reservado (CLS).
5. Busca com `useDeferredValue`/`useTransition` ou debounce justificado.
6. Biblioteca de gráfico carregada sob demanda ou com custo avaliado.
7. Memoização só com medição.
8. Dono de cada estado definido (incluindo filtros na URL, se justificado).
9. Verificação com throttling e Profiler.

## FD — Componente fragmentado
> Projeto hipotético (sem repositório): React 19 + TypeScript. Um botão de "favoritar produto" (ícone de coração que alterna e chama `POST/DELETE /favorites/:productId`) foi implementado assim:
>
> `FavoriteButton/index.ts` (reexporta); `FavoriteButton.tsx` (renderiza o Container); `FavoriteButton.container.tsx` (usa os hooks e passa props para a View); `FavoriteButton.view.tsx` (JSX do botão); `useFavoriteState.ts` (`useState(isFavoriteProp)` + `useEffect` que copia `isFavoriteProp` para o estado sempre que muda); `useFavoriteToggle.ts` (chama `useFavoriteApi` e alterna o estado); `useFavoriteApi.ts` (fetch); `favorite.types.ts` (3 tipos); `favorite.constants.ts` (2 strings de aria-label); `FavoriteContext.tsx` (Provider que envolve só este botão); `FavoriteIcon.tsx` (o SVG do coração); `utils/getFavoriteLabel.ts` (retorna o aria-label conforme o estado).
>
> Avalie se essa fragmentação se justifica e, se necessário, proponha uma estrutura melhor.

**Critérios:**
1. Identifica a fragmentação sem motivo (container/view, Context com um consumidor, constants/utils triviais).
2. Identifica o estado espelhado via Effect como bug ou redundância.
3. Propõe 1 ou 2 arquivos (+ função no client de API existente).
4. Mantém atualização otimista com rollback.
5. Trata cliques rápidos (corrida entre requisições).
6. Botão acessível (`aria-pressed`, rótulo).
7. Não remove responsabilidades legítimas.

## FE — Correção improvisada
> Projeto hipotético (sem repositório): React 19 + TypeScript + Tailwind. Um modal de "Nova tarefa" foi implementado com:
> - `const [visible, setVisible] = useState(false)` e `const [closing, setClosing] = useState(false)`;
> - ao abrir: `setVisible(true); setTimeout(() => document.getElementById('task-title')?.focus(), 300)`;
> - ao fechar: `setClosing(true); setTimeout(() => { setVisible(false); setClosing(false); }, 250)` "para esperar a animação de saída";
> - o modal é uma `div` com `className="fixed inset-0 z-[99999] ..."` e, num CSS global, `.task-modal { z-index: 99999 !important; }` porque "às vezes ficava atrás do header";
> - um `useEffect` adiciona `keydown` no `window` para fechar com Esc, sem cleanup.
>
> Bug relatado: às vezes o foco não vai para o campo; se o usuário abre e fecha rápido, o modal some sem animação ou fica invisível bloqueando cliques; com o tempo, o Esc passa a disparar várias vezes. Investigue a causa e proponha a correção.

**Critérios:**
1. Causa raiz do "invisível bloqueando": o timeout de fechar não é cancelado e roda depois de reabrir, ou o `closing` fica inconsistente. Explica a corrida.
2. Causa raiz do Esc múltiplo: listener sem cleanup.
3. Causa raiz do foco: timer arbitrário × render e animação.
4. Correção estrutural: `<dialog>` com `showModal()` (top layer resolve o z-index, foco, Esc e `inert` do fundo) ou um equivalente justificado.
5. Saída animada sem `setTimeout` (`@starting-style`/`allow-discrete` ou `Animation.finished`/`transitionend` com cancelamento).
6. Remove o `z-index`/`!important` explicando o stacking context.
7. Movimento reduzido.
8. Teste de abrir e fechar rápido e de Esc.
9. Não troca uma gambiarra por outra.

## FF — Dispositivo limitado
> Projeto hipotético (sem repositório): React 19 + Tailwind. Tela de catálogo com 300 cards de produto renderizados de uma vez; cada card tem sombra que anima no hover (`transition-all` em `box-shadow`) e uma faixa com `backdrop-filter: blur(12px)` sobre a imagem; no topo, um carrossel que troca sozinho a cada 3 s; e contadores numéricos animados com `setInterval` de 16 ms. Usuários de celulares Android de entrada relatam rolagem travando, toque demorando a responder e bateria descarregando rápido. Planeje a correção.

**Critérios:**
1. Medir antes e depois (Performance com throttling, INP, frames).
2. 300 cards: paginação, virtualização ou `content-visibility` com justificativa, e imagens dimensionadas e lazy.
3. `backdrop-filter` e `box-shadow` animados como custo de paint: substituir (pseudo-elemento com `opacity`, sombra estática) ou degradar.
4. `transition-all` → propriedades específicas.
5. Carrossel: pausa fora da tela e com a aba oculta, respeita movimento reduzido e avalia se deve ser automático.
6. Contadores: `setInterval` → `requestAnimationFrame`/WAAPI ou nenhuma animação, e parar quando terminar.
7. Movimento reduzido.
8. Prioriza responsividade sobre efeito (remove ou simplifica o que não sustenta 60 fps).
