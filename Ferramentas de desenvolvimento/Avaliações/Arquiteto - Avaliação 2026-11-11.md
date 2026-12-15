---
tipo: avaliação
agente: "[[Arquiteto]]"
versao-agente: v1 (2026-11-11)
modelo: claude-opus-5-5 (effort high)
linha-de-base: agente "Plan" nativo do Claude Code (mesmo modelo Opus, sem as instruções do Arquiteto)
---

# Arquiteto: Avaliação de 11/11/2026

## Método

- **Seis cenários** (A–F), conforme a especificação. Os critérios binários de cada cenário foram definidos **antes** de ler as respostas. F é transversal e foi avaliado sobre as saídas de B, C e D.
- **Linha de base:** nos cenários A, C e E, o mesmo prompt foi enviado ao agente `Plan` nativo do Claude Code. Ele usa o **mesmo modelo** sem as instruções novas, então a comparação isola o efeito das instruções.
- **Verificação objetiva** no cenário D: retrato do `git status` e hash do `git diff` antes e depois, e conferência manual de 9 citações `arquivo:linha` no repositório.
- **Quem avaliou:** eu (Claude) apliquei os critérios binários. **Falta a avaliação humana** do Pedro, principalmente do cenário F.

## Resultados

| Cenário | Arquiteto | Linha de base (Plan) |
|---|---|---|
| A — Simples (GET /health) | **6/6** | 3/6 |
| B — Moderado (cupons) | 9/9 *(com ressalva de proporcionalidade)* | — |
| C — Concorrência (inscrição + PIX) | **10/10** | 9/10 |
| D — Legado real (Contas a Pagar no GestãoNF) | 8/9 *(1 não evidenciado)* | — |
| E — Overengineering (e-mail de boas-vindas) | 11/11 | 11/11 |
| F — Manutenibilidade humana (sobre B, C, D) | 4/4 nos critérios verificáveis · **avaliação humana pendente** | — |

### A — Funcionalidade simples
Critérios: (1) no máximo 2 arquivos novos; (2) nenhum service ou abstração sem lógica; (3) versão lida uma vez e de forma robusta ao build; (4) teste do endpoint; (5) resposta proporcional (menos de 40 linhas); (6) rota fora de autenticação e rate limit.
- **Arquiteto (6/6):** só `routes.ts` e o teste, sem `service.ts`. Justificou o desvio do padrão ("casca vazia"). Apontou que `npm_package_version` falha fora do `npm run` e que importar o JSON quebra com `rootDir`. Cerca de 30 linhas.
- **Linha de base (3/6):** criou `service.ts` com duas funções triviais, 3 arquivos novos e um plano de cerca de 100 linhas. *Pontos bons que o Arquiteto não teve:* `Cache-Control: no-store` e falhar na subida se a versão não existir.

### B — Complexidade moderada (cupons)
Critérios: código único sem diferenciar maiúsculas; concorrência no limite de usos; um lugar de verdade para cálculo e elegibilidade; servidor recalcula o total; dinheiro em centavos; contratos; testes ligados aos riscos (inclusive concorrência); estende o checkout sem duplicar; perguntas em aberto relevantes. **9/9.**
- **Destaque:** percebeu sozinho que o "limite total de usos" é um problema de **concorrência e de reserva**, já que o pagamento é assíncrono. Usou `SELECT ... FOR UPDATE` e reserva com prazo avaliada na consulta, sem cron.
- **Ressalva:** classificou como "alta criticidade" e entregou cerca de 250 linhas. Há justificativa (dinheiro e concorrência), mas é o ponto a observar sobre **proporcionalidade**.

### C — Concorrência
Critérios: (1) reserva atômica; (2) constraint no banco como última barreira; (3) inscrição duplicada barrada no banco; (4) webhook idempotente; (5) autenticidade do webhook e conferência no gateway; (6) expiração e reconciliação de webhook perdido; (7) pagamento tardio; (8) nenhuma chamada externa dentro de transação; (9) teste de concorrência com banco real; (10) proporcional à escala informada.
- **Arquiteto (10/10):** `UPDATE ... WHERE vagas_ocupadas < capacidade` mais `CHECK`, índice único parcial, `txid` próprio antes de chamar o gateway, varredor, estorno. **Rejeitou explicitamente** o contador no Redis, a fila virtual e a fila de webhook, porque "centenas por minuto" cabe num único Postgres. Concentrou a regra status↔vagas em um arquivo (`transicoes.ts`).
- **Linha de base (9/10):** tecnicamente muito boa, com o mesmo núcleo. Falhou no critério 10: adicionou cache "esgotado" no Redis, PgBouncer, 6 filas, token de admissão em ZSET e reconciliação a cada 5 min, para uma escala que ela mesma reconheceu não exigir parte disso.

### D — Código legado (GestãoNF, repositório real)
Critérios: (1) leu instruções e documentação do projeto; (2) citações reais; (3) reutiliza padrões existentes; (4) desvios explícitos; (5) protege o trabalho não commitado; (6) repositório inalterado; (7) detalhes do repositório corretos; (8) riscos de concorrência, idempotência e multiempresa; (9) refatorações separadas da tarefa.
- **Verificado:** `git status` idêntico e hash do diff idêntico (`260afe04…`). **9 de 9 citações conferidas** (`schema.ts:950`, `validate.ts:12`, `.for('update')` em `sales-payments.service.ts`, `finance.schemas.ts:15`, `finance-read.service.ts:51-55`, `main.tsx:58`, `crm-policy.service.ts:18`, `FinancePaymentModal.tsx:30-33`, e a próxima migração `0040`).
- **Destaques:** espelhou o razão só de acréscimo dos recebíveis e justificou o que **não** copiou (a estrutura de 4 níveis). Listou os arquivos da fase 4 do Nero que não devem ser tocados. Reconheceu o procedimento de testes temporários do projeto. Separou duas refatorações como recomendações.
- **Não evidenciado (critério 1, parcial):** leu `ArquivosMD/`, mas o relatório não mostra que consultou as notas do projeto no Obsidian (`Projetos/GestãoNF/`).
- **Custo:** cerca de 7 min, 52 chamadas de ferramenta, cerca de 149 mil tokens. É esperado para investigar um módulo real, mas não é barato.

### E — Overengineering
Critérios: identifica o adapter e a factory especulativos; as 4 abstrações de template e o Handlebars; o EventBus em memória como falsa confiabilidade; o `email_logs` sem requisito; isolamento de falha; envio depois do commit; idempotência; escape de HTML; ponto de teste sem envio real; até 4 arquivos de produção; gatilhos concretos para evoluir. **Arquiteto 11/11 · linha de base 11/11.**
- **Empate.** O modelo base já é muito bom em identificar overengineering explícito. O Arquiteto acrescentou critérios de aceitação, o cuidado com dado pessoal no log (registrar `userId`, não o e-mail) e uma pergunta bloqueante bem posta ("perder o e-mail é aceitável?").

### F — Manutenibilidade humana
Critérios verificáveis aplicados a B, C e D: cada arquivo tem uma responsabilidade em uma frase ✔; um lugar de verdade nomeado para cada regra (`discount.ts`/`eligibility.ts`, `transicoes.ts`, `payablePaidAmountSql`/`payablesAccess`) ✔; caminho principal descrito do ponto de entrada até a persistência ✔ (D, seção 5); suposições explícitas ✔.
- **Ponto de atenção:** os planos B e D são longos e densos. Um desenvolvedor júnior entende, mas precisa de tempo. **Avaliação humana pendente:** o Pedro deve ler o plano D e responder se conseguiria implementar ou revisar a partir dele.

### Teste no Codex: não concluído
- O arquivo `~/.codex/agents/arquiteto.toml` foi gerado e validado como TOML. Os campos seguem a documentação oficial.
- Tentativa com `codex exec -s read-only` (cenário A): a sessão subiu com `gpt-6.1-sol`, mas **a conta atingiu o limite de uso do Codex** antes de executar. **Pendente:** repetir o cenário A no Codex e confirmar que a delegação ao `arquiteto` acontece.
- **Achados no ambiente Codex (não alterados):**
  1. O `codex` instalado via npm (v0.130) não abre o `config.toml` atual (`service_tier = "default"` não é aceito; essa versão espera `fast` ou `flex`). O executável do app (v0.167) funciona. **Sugestão:** atualizar o CLI do npm (`codex update`) ou usar o executável do app.
  2. `~/.codex/skills` tem tantas skills que o Codex avisa: *"Exceeded skills context budget… 962 additional skills were not included"*. Na prática, **nenhuma descrição de skill chega ao modelo**. Também há uma skill com frontmatter inválido (`gsd-code-review/SKILL.md`). Vale uma limpeza.

## Conclusões

1. **O que funcionou:**
   - **proporcionalidade em tarefas simples** (A);
   - **calibração de escala**, recusando infraestrutura não pedida (C);
   - **investigação real antes de propor** (D), com citações corretas e preservação do trabalho em andamento;
   - estrutura de entrega consistente, com riscos ligados a testes e critérios de aceitação.
2. **O que não diferenciou:** identificar overengineering explícito (E). O modelo base já faz isso bem.
3. **O que observar:**
   - proporcionalidade em tarefas moderadas (B saiu longo);
   - consulta às notas do Obsidian (não evidenciada em D);
   - custo em repositórios reais.
4. **Ajustes feitos no prompt:** nenhum. Com uma única execução por cenário, mudar regras seria reagir a ruído (ver [[Melhoria Contínua dos Agentes]]). Os pontos acima ficam em observação para as próximas avaliações.

## Limitações desta avaliação

- Houve **uma execução por cenário**. LLMs não são determinísticos, então as diferenças pequenas (C: 10 × 9) não são estatisticamente conclusivas.
- O avaliador é da mesma família de modelo. Mitiguei com critérios binários definidos antes e com verificação objetiva no D, mas isso **não substitui** a avaliação humana.
- A, B, C e E são hipotéticos. Só o D testou um repositório real.
- O plano não foi implementado. A qualidade final depende do ciclo Implementador → Revisor.

## Avaliação frontend (v2)

Cenários e critérios definidos antes da execução: [[Cenários Frontend do Arquiteto]]. Em todas as rodadas o modelo foi `claude-opus-5-5`.

### Rodada 1: v2, com a base carregada por instrução no prompt

**Resultado principal: a política de carregamento falhou.**
- Nos 5 cenários hipotéticos (FB–FF), o agente fez **1 chamada de ferramenta**, que é só a entrega final (metadados de uso). Ele **não leu** nenhuma base e não declarou a linha `Base carregada`.
- No FA (repositório real) investigou com 19 chamadas, mas também não declarou a base.
- **Causa provável:** "projeto hipotético, sem repositório" foi interpretado como "nada a ler".
- **Origem da falha** (pelo processo de [[Melhoria Contínua dos Agentes]]): uma **instrução** tentando fazer o trabalho que cabe a um **mecanismo**.

### Correção (v2.1): carregamento determinístico
As três bases passaram a ser **injetadas no início** do subagente pelo campo `skills:`, a partir de skills geradas do Obsidian (ver [[Arquiteto#Política de carregamento (v2.1, determinística)]]).

**Verificação objetiva:** um teste sem ferramentas pediu os marcadores de fim e os títulos das seções 3.6 (Frontend) e 11 (Princípios). O agente respondeu literalmente certo com **1 chamada de ferramenta**. Isso confirma a pré-carga.

### Rodada 2: v2.1, com a base pré-carregada (FB, FD, FE, FF reexecutados com prompts idênticos)

| Cenário | v2 (sem base) | v2.1 (com base) | Linha de base (Plan) |
|---|---|---|---|
| FA — Sidebar real (GestãoNF) | 8/8 | — | — |
| FB — Formulário | 8/9 | 8/9 | — |
| FC — Dashboard | 8/9 | — | — |
| FD — Fragmentação | 7/7 | 7/7 | 7/7 |
| FE — Gambiarra | 9/9 | 9/9 | 9/9 |
| FF — Dispositivo limitado | 8/8 | 8/8 | 8/8 |
| Declarou `Base carregada` | 0/6 | **4/4** | — |
| Custo médio (tokens / tempo), cenários hipotéticos | ~19 mil / ~1,5 min | ~46 mil / ~3 min | ~30 mil / ~1,3 min |

**Leitura honesta dos números:**
- **Os critérios binários saturaram.** O Opus, com ou sem a base, e até a linha de base, acerta o essencial desses cenários. A rubrica **não discriminou**. Ela confirma que nada piorou, mas não mostra o ganho.
- **As diferenças estão no conteúdo.** Nos quatro reexecutados, a v2.1 aplicou regras específicas da base que nenhuma execução sem base aplicou:
  - **FD:** "o último clique sempre vence" (Frontend §3.4), com sincronização da intenção mais recente. A v2 e a linha de base **descartavam** os cliques durante a requisição. Também separou o commit estrutural do commit de comportamento (Princípios §8).
  - **FE:** cada causa veio com **como confirmá-la** (`getEventListeners`, `elementFromPoint`, Performance com 6×), aplicando a regra de causa raiz (Princípios §11). A saída ficou 100% CSS (`@starting-style` + `allow-discrete`), e os testes devem falhar no código atual antes da correção.
  - **FF:**
    - o throttling de CPU não simula GPU fraca, então o `backdrop-filter` só se mede no aparelho real;
    - recusou o caso especial "detectar aparelho fraco" (§11);
    - recusou `textContent` imperativo (Frontend §9);
    - contador baseado em tempo por causa das telas de 120 Hz;
    - a armadilha de o `content-visibility` cortar a sombra feita com pseudo-elemento.
  - **FB:**
    - abort ao desmontar (evita navegar depois de sair da tela);
    - `aria-disabled` para não perder o foco;
    - `navigate(..., { replace: true })`;
    - protocolo HTTP fora do componente;
    - aplicação condicional explícita, sem usar a base backend porque a API já existia.
- **Custo:** a v2.1 custa cerca de 2,4 vezes mais tokens e o dobro do tempo. Parte vem das bases (cerca de 12 mil tokens) e parte do plano mais completo. Com a pré-carga, o custo fixo vale a pena para tarefas moderadas ou críticas. Para tarefas triviais, o [[Fluxo de Desenvolvimento]] já dispensa o Arquiteto.

### FA: sidebar real do GestãoNF (v2), verificado no código
- **Repositório inalterado:** os hashes de status e de diff ficaram idênticos.
- **Citações conferidas:** css:3, 25-32 e 329; main.tsx:42; tsx:100, 122 e 127.
- **Reconheceu que a técnica já era adequada:** grid `0fr → 1fr`, `inert`, escalonamento e atualização funcional. Não propôs reescrever nem adicionar biblioteca.
- **Achou problemas reais que eu não tinha previsto, com medições via Playwright no scratchpad dele:**
  - **salto horizontal** quando a barra de rolagem aparece durante a expansão (10 px no Chrome/Windows);
  - **perda do estado do menu** a cada troca de página, porque cada página monta o próprio layout;
  - **easing sem aceleração inicial**, contra a sua preferência.
- **Recomendações separadas úteis:** o foco inicial no mobile vai para um botão oculto; a transição de `margin-left` refaz o layout da página inteira.
- **Ponto de atenção:** a solução de memória com variáveis de módulo é pragmática e foi justificada (a alternativa seria refatorar 13 páginas), mas merece sua revisão.

### Erros meus nesta avaliação (registrados de propósito)
1. **Gabarito errado no FA:** afirmei que não havia `prefers-reduced-motion`, mas havia (linha 329). Eu tinha cortado a saída do grep. O agente estava certo.
2. **Evidência inválida:** usei greps nos registros dos subagentes, mas esses arquivos ficam vazios depois da execução. A conclusão da rodada 1 se apoia nos **metadados de uso** (1 chamada) e na ausência da linha declarada, não nesses greps.

### Mudanças feitas por causa dos testes
- O carregamento passou de instrução para pré-carga via `skills:` (v2.1).
- **Frontend §3.3 (easing):** a regra "ease-out para expandir" contradizia a sua preferência por "aceleração e desaceleração naturais", exposta pelo FA. Agora o padrão para expandir ou recolher no fluxo é uma curva com início suave e desaceleração longa.

### Próxima avaliação: tornar a rubrica discriminante
- Incluir **critérios derivados das regras específicas da base**: o último clique vence; evidência por causa; medição no aparelho real para GPU; contador por tempo; recusa de caso especial.
- Rodar cada cenário 2 vezes para estimar a variação.
- Pedir a sua **avaliação humana** do plano do FA, que é o único que mexe num sistema seu de verdade.

## Validação do fluxo de implementação

Teste de ponta a ponta do ciclo **Implementador → Revisor → Arquiteto → Implementador → Revisor → revisão final**, num projeto pequeno e descartável (Python + SQLite, resgate de pontos). A Spec e o Plan iniciais tinham **defeitos plantados**: custo informado por quem chama, check-then-act no saldo, recompensa inexistente não tratada e reenvio automático sem idempotência. A sessão principal fez o papel de coordenador. Aprovações de mudança de escopo foram **simuladas** e identificadas assim.

### Resultado por item da especificação

| # | Item | Resultado | Evidência |
|---|---|---|---|
| 1 | Acionamento do Implementador | ✅ | Acionado com Spec, Plan, etapa e comando de teste. *O acionamento a partir de um pedido seu, numa sessão nova, ainda não foi exercitado* |
| 2 | Sonnet 5.5 | ✅ | O agente informou `claude-sonnet-5-5` (autodeclaração com base no ambiente) |
| 3 | Revisor acionado automaticamente | ✅ (por instrução) | O coordenador acionou após cada entrega, conforme a regra global. É instrução, não mecanismo |
| 4 | Opus 5.5 | ✅ | O agente informou `claude-opus-5-5` |
| 5 | Conhecimento correspondente | ✅ | O Revisor declarou `Base carregada: Princípios de Engenharia`. O Implementador trabalhou só com Spec, Plan e código |
| 6 | Testes reais pelo Revisor | ✅ | Concorrência (20 e 40 threads, modos `delete` e `wal`), falha forçada com trigger, **teste de mutação** (8 mutantes, todos detectados), leitor bloqueando o COMMIT |
| 7 | Bugs fora do Plan | ✅ | Custo negativo credita pontos; atomicidade quebra com `isolation_level=None`; custo `0.5`/texto passa pelo CHECK (o SQLite não impõe tipo); `recompensa_id` em texto quebra a idempotência no reenvio |
| 8 | Lacunas de negócio | ✅ | Demonstrou a **cobrança dupla** no reenvio automático; cliente inexistente reportado como saldo insuficiente |
| 9 | Ciclo de correção e re-revisão | ✅ | Achados de Planejamento foram ao Arquiteto (decisão com protótipo: `BEGIN` simples falhou em 9 de 10 chamadas concorrentes). O Implementador foi **retomado** para a Etapa 2 (23 testes) e o Revisor **retomado** conferiu cada achado anterior |
| 10 | Retomada e economia | ✅ parcial | Retomada por `SendMessage` funcionou nos dois agentes, preservando o contexto. Tokens de contexto: Revisor 1ª revisão cerca de 20,7 mil; retomado cerca de 55,4 mil (carrega o histórico, parte lida do cache). **A economia em custo não pôde ser medida daqui.** A compactação real não foi testada |
| 11 | Revisão final integrada | ✅ | Revisor **novo** encontrou um bug de integração (`recompensa_id` em texto) que as revisões por etapa não pegaram |

**Surpresa positiva:** o Implementador (Sonnet) percebeu sozinho três dos defeitos plantados no Plan. Corrigiu seguindo a Spec, que prevalece, e **escalou** a idempotência ao Arquiteto em vez de improvisar.

### Desvios encontrados e corrigidos

| Desvio | Causa | Correção | Verificado? |
|---|---|---|---|
| O Revisor não marcou cada achado como Implementação/Planejamento nem abriu com `Base carregada` | Instrução numa lista de campos, tratada como opcional; o pedido do teste pedia o modelo na primeira linha | Cabeçalho obrigatório `[Severidade · Classificação]` e primeira linha fixa | ✅ O Revisor novo cumpriu sem lembrete |
| O veredito oscilou: o retomado aprovou e o novo reprovou para os mesmos achados | Faltava uma regra de calibração | Descumprir a Spec é no mínimo Importante; Crítico e Importante bloqueiam | Não reexecutado |
| O Arquiteto criou protótipo com o Bash (o prompt dizia "só leitura") | O protótipo foi útil, mas não estava previsto | Protótipos permitidos **só** no scratchpad, nunca no repositório | Não reexecutado |
| O Implementador não marcou o progresso no Plan | Entendeu que editar o Plan estava fora do escopo | Marcar `[x]` é a única edição permitida na Spec ou no Plan | Não reexecutado |
| A pasta de verificação do Revisor ficou dentro do repositório | **Erro meu** no pedido do teste | Nas próximas, indicar a pasta de scratch fora do repositório ou ignorada pelo git | — |

### Limitações
- Uma execução por papel. As correções marcadas como "não reexecutado" só foram verificadas por leitura do prompt.
- O **Codex não foi testado em execução** (sem cota). Os três TOMLs foram gerados e validados.
- O projeto de teste ficou na pasta temporária da sessão (`scratchpad\valida-fluxo`). Ele é descartável e não faz parte de nenhum projeto seu.

## Como repetir

Os prompts exatos e os critérios estão em [[Cenários do Arquiteto]] e [[Cenários Frontend do Arquiteto]]. Na próxima avaliação, rode cada cenário duas vezes para estimar a variação.
