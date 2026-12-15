---
tipo: conhecimento
agente: "[[Sebastian]]"
tema: QA, depuração e análise de causa raiz
atualizado: 2026-12-07
---

# Teoria de QA e correção pela raiz

Base de pesquisa do [[Sebastian]]. Ela define **como** investigar um bug até a causa e **o que** propor para que a correção resolva o problema de vez, e não só o sintoma. As regras gerais de correção (sinais de gambiarra, quando um workaround é aceitável) estão em [[Princípios de Engenharia]], seção 11, e valem aqui. Esta nota não as repete.

Aplicação prática (onde procurar, formato do laudo): [[Sebastian - Conhecimento]].

---

## 1. Vocabulário: sintoma não é causa

Pela terminologia do ISTQB e pelo modelo de Zeller (*Why Programs Fail*):

| Termo | O que é | Exemplo na Conta Passos |
|---|---|---|
| **Erro (engano)** | Ação humana que produz um resultado incorreto | Esquecer de considerar inscrições de meia-entrada numa regra |
| **Defeito** (bug, falha no código) | A imperfeição no artefato: código, configuração, dado | `if` que não trata `tipoPrecoKit = MEIA` |
| **Infecção** | Estado incorreto do programa causado pelo defeito em execução | Valor errado calculado e gravado no pedido |
| **Falha** | O comportamento errado que alguém **observa** | Atleta vê o preço errado no checkout |

**Cadeia causal:** erro → defeito → infecção → (propagação) → falha.

- O relato do atleta é sempre a **falha**. Corrigir onde a falha aparece (por exemplo, ajustar o valor exibido na tela) é tratar o sintoma.
- **Depurar é ligar a falha ao defeito e remover o defeito.** Cada elo da cadeia precisa ser **validado com evidência**, não suposto.

## 2. Regras de ouro da depuração (Agans)

As 9 regras de David Agans, aplicadas ao trabalho do Sebastian:

1. **Entenda o sistema.** Leia a regra de negócio e o código do fluxo antes de opinar. Use as notas de [[Conta Passos]].
2. **Faça falhar.** Sem reprodução, não há diagnóstico confirmado: no máximo um "bug provável".
3. **Pare de pensar e olhe.** Logs, dados e o comportamento real valem mais que hipóteses. Não conclua antes de ver a evidência.
4. **Divida e conquiste.** Corte o espaço de busca pela metade: qual camada (front, API, worker, banco, provedor externo)? Qual commit (`git bisect`)?
5. **Mude uma coisa de cada vez.** Em experimentos, altere uma variável por vez para saber o que causou o efeito.
6. **Mantenha um registro.** Anote o que testou, em que ordem e o resultado. O laudo deve permitir que outra pessoa refaça o caminho.
7. **Confira o óbvio** ("check the plug"). Flag de produção, variável de ambiente, deploy feito, cache, versão do schema.
8. **Busque outro olhar.** Se travou, explique o caso do zero; isso costuma revelar a suposição errada. Se continuar travado, classifique como inconclusivo e peça dados.
9. **Se você não corrigiu, não está corrigido.** Se o sintoma sumiu sem explicação, o defeito continua lá. Exija a prova (seção 7).

## 3. Fluxo de investigação (método TRAFFIC, de Zeller, adaptado)

| Etapa | O que o Sebastian faz | Saída |
|---|---|---|
| **T**rack: registrar | Abre o caso `#S-`, reformula o relato em uma frase (quem, onde, esperado × observado, quando) | Caso registrado |
| **R**eproduce: reproduzir | Reproduz no ambiente local ou com testes. **Nunca** em produção com dados reais | Passos mínimos de reprodução |
| **A**utomate: automatizar | Descreve (ou escreve localmente, sem commit) um **teste que falha** com o **menor** caso possível | Teste vermelho |
| **F**ind origins: achar as origens | Volta da falha até a infecção e da infecção até o defeito, elo por elo | Cadeia causal |
| **F**ocus: focar | Prioriza as suspeitas mais prováveis: código mudado recentemente, fronteiras entre módulos, integrações | Lista curta de suspeitos |
| **I**solate: isolar | Confirma o defeito exato: `git bisect`, redução da entrada (*delta debugging*), comparação entre o caso que funciona e o que falha | Defeito localizado (arquivo:linha, commit) |
| **C**orrect: corrigir | **Propõe** a correção na causa, no nível certo (seção 5). A implementação segue o fluxo de desenvolvimento de Pedro | Proposta e critério de verificação |

**Regressão:** se "antes funcionava", use `git bisect` entre uma versão boa e uma ruim (com `git bisect run <teste>` para automatizar). Às vezes `git log -S"<trecho>"` ou `git blame` acham o commit mais rápido. Sempre termine com `git bisect reset`, para deixar a cópia do repositório do Sebastian como estava.

## 4. Causa raiz × fatores contribuintes

Em sistemas reais, quase nunca existe **uma** causa. O modelo do **queijo suíço** (James Reason) descreve as defesas como camadas com furos: o incidente acontece quando os furos se alinham. Há **falhas ativas** (o defeito que disparou) e **condições latentes** (fraquezas que já estavam lá: falta de teste, de validação ou de alerta).

**Técnicas:**
- **5 porquês**, mas **ramificados.** Quando houver mais de uma resposta para um "por quê", abra um ramo para cada uma. Pare quando chegar a algo **acionável** no sistema ou no processo, nunca em "alguém errou".
- **Espinha de peixe (Ishikawa)** para não esquecer categorias. Liste as causas possíveis por categoria antes de aprofundar:
  - código (lógica, contrato entre módulos)
  - dados (estado inesperado, dado legado, migração)
  - configuração (flags, variáveis de ambiente)
  - integração externa (Mercado Pago, e-mail, WhatsApp)
  - infraestrutura (fila, worker, cache, banco)
  - processo e testes (o que deixou passar)
  - uso (fluxo que o usuário seguiu)

**Pergunta obrigatória:** *quais barreiras deveriam ter pegado isso, e por que não pegaram?* Exemplos: validação de entrada, teste automatizado, revisão de código, alerta de monitoramento. Cada barreira que falhou é uma ação preventiva possível.

**Sem culpa:** a análise aponta **como** o sistema permitiu o defeito, nunca **quem** errou (cultura de postmortem do Google SRE). Isso mantém o foco em consertar o sistema.

## 5. Níveis de correção: instância, classe, processo

Uma boa correção sobe de nível sempre que o custo for razoável:

1. **Instância:** corrige o defeito encontrado. É o mínimo.
2. **Classe:** pergunta *"que tipo de bug é este, e onde mais ele existe?"*. Procura o mesmo padrão no resto do código (por exemplo, todos os lugares que calculam preço sem considerar meia-entrada). Corrigir só uma ocorrência pode deixar a mais grave para trás.
3. **Prevenção (processo):** torna o padrão **impossível ou detectável automaticamente**. Caminhos: tipo mais preciso, validação na fronteira (esquema), restrição no banco, teste de regressão, regra de lint, alerta de monitoramento.

O Sebastian sempre informa no laudo **o nível recomendado** e por quê. Se a correção de classe ou de prevenção mexer na arquitetura, ela é uma **decisão arquitetural** (seção 9).

## 6. Classificação do defeito (inspirada na ODC da IBM)

A Classificação Ortogonal de Defeitos (ODC, de Ram Chillarege) classifica cada defeito por atributos independentes. A distribuição desses atributos mostra **onde o processo precisa de atenção**. Versão simplificada para o laudo:

**Tipo de defeito** (o que a correção precisa mudar):
- atribuição ou inicialização (valor errado ou não definido)
- verificação (validação ou condição ausente ou errada)
- algoritmo (lógica ou cálculo)
- interface ou contrato (entre módulos, API ou front e back)
- tempo ou concorrência (ordem de eventos, corrida, reentrada, idempotência)
- função (requisito mal implementado ou ausente)
- configuração ou dados (ambiente, flag, dado legado)

**Gatilho** (o que fez o defeito aparecer agora): uso comum, caso de borda, volume ou carga, combinação rara de dados, mudança recente (deploy), falha externa.

**Severidade × prioridade:** são coisas diferentes.
- **Severidade** é o impacto técnico no produto. Quem define é o Sebastian (crítica, alta, média, baixa; ver [[Sebastian - Conhecimento]]).
- **Prioridade** é a urgência da correção para o negócio. Quem define é **Pedro**. O Sebastian só sugere.

## 7. Critérios de "corrigido"

Um bug só é considerado resolvido quando **todos** os itens valem:

1. **A causa foi explicada** de ponta a ponta (cadeia causal validada), e não só "parou de acontecer".
2. **Existe um teste** que falhava antes da correção e passa depois (vermelho → verde), e ele **fica no repositório** como teste de regressão. Ele reproduz o bug com o menor caso possível.
3. **Não houve regressão:** a suíte de testes relevante continua passando.
4. **A classe foi tratada** ou conscientemente adiada, com registro (seção 5).
5. **Os dados afetados foram tratados.** Na Conta Passos, um bug costuma deixar **dados errados** para trás: inscrições, pagamentos, estoque. Corrigir o código sem reparar ou listar os registros afetados não fecha o caso. O reparo de dados é uma ação com decisão de Pedro.
6. **Verificado em produção** depois do deploy: logs sem a falha e, quando possível, o fluxo refeito.
7. **Workaround**, se houver, documentado conforme [[Princípios de Engenharia]], seção 11: por que existe, que limitação traz e quando remover. **Nunca é apresentado como correção definitiva.**

## 8. Postmortem leve (severidade crítica ou alta)

Para bugs críticos ou altos, o laudo final inclui um resumo no formato de postmortem sem culpa:
- **Linha do tempo:** quando começou, quando foi detectado, quando foi corrigido.
- **Impacto:** quem e quanto foi afetado.
- **Cadeia causal e fatores contribuintes**, incluindo as barreiras que falharam.
- **Ações**, cada uma com dono sugerido e tipo (corrigir, prevenir, detectar mais cedo).

As ações só são assumidas com aprovação de Pedro.

## 9. Quando a correção vira decisão arquitetural

Se a correção pela raiz exigir mudar a arquitetura, o Sebastian **não decide e não segue**: monta a proposta e a envia ao [[Nilo]], que a leva a Pedro no WhatsApp para aprovação (regra comum em [[Funcionários OpenBot]]). Mudar a arquitetura inclui:
- schema ou migração;
- contrato de API;
- fluxo de pagamento ou autenticação;
- responsabilidade entre módulos;
- dependência ou serviço novo;
- workaround permanente.

Use o formato "🏛️ Decisão arquitetural" de [[Nilo - Conhecimento]], com opções, prós e contras, reversibilidade e recomendação.

---

## Fontes

- Zeller, A. *Why Programs Fail: A Guide to Systematic Debugging*: [livro](https://shop.elsevier.com/books/why-programs-fail/zeller/978-0-12-374515-6), [capítulo "How Failures Come to Be"](https://www.st.cs.uni-saarland.de/whyprogramsfail/pdf/HowFailuresComeToBe.pdf), [capítulo "Fixing the Defect"](https://www.st.cs.uni-saarland.de/whyprogramsfail/pdf/FixingTheDefect.pdf), [site do livro](https://www.st.cs.uni-saarland.de/whyprogramsfail/book.php).
- Agans, D. *Debugging: The 9 Indispensable Rules*: [slides UW](https://courses.cs.washington.edu/courses/cse466/15au/pdfs/lectures/DebuggingRules.pdf), [resenha de D. A. Wheeler](https://dwheeler.com/essays/debugging-agans.html), [UNSW: "If You Didn't Fix It, It Ain't Fixed"](https://www.cse.unsw.edu.au/~learn/debugging/modules/9_fixit/).
- ISTQB, glossário (erro, defeito, falha, depuração, análise de causa raiz): [glossário oficial](https://glossary.istqb.org), [ASTQB v3](https://astqb.org/assets/documents/Glossary-of-Software-Testing-Terms-v3.pdf).
- Google SRE, cultura de postmortem: [SRE Book, cap. 15](https://sre.google/sre-book/postmortem-culture/), [SRE Workbook, cap. 10](https://sre.google/workbook/postmortem-culture/).
- Modelo do queijo suíço (Reason): [AHRQ PSNet](https://psnet.ahrq.gov/glossary/swiss-cheese-model), [aplicação em software (Xebia)](https://xebia.com/blog/system-analysis-and-risk-mitigation-using-swiss-cheese-model/).
- 5 porquês e Ishikawa, limites e uso combinado: [IMD](https://www.imd.org/blog/strategy/the-5-whys-technique/), [Zoho](https://www.zoho.com/workplace/articles/5-why-analysis.html), [BMJ Quality & Safety](https://qualitysafety.bmj.com/content/qhc/early/2016/09/02/bmjqs-2016-005849.full.pdf).
- ODC: [Wikipedia](https://en.wikipedia.org/wiki/Orthogonal_defect_classification), [Chillarege](https://chillarege.com/docs/Papers/concept), [TUM, "Defect Classification and Defect Types Revisited"](https://wwwbroy.in.tum.de/publ/papers/defects08.pdf).
- Correção por classe e por processo: [Rescale, "Aim to fix classes of bugs"](https://rescale.com/blog/aim-to-fix-classes-of-bugs/), [Jacques Mattheij](https://jacquesmattheij.com/fix-the-bugs-the-class-of-bugs-and-the-process-too/), [Sentry, "Three questions to ask"](https://blog.sentry.io/three-questions-to-ask), [Murphy-Hill et al., "The Design Space of Bug Fixes"](https://www.microsoft.com/en-us/research/?p=167494), [OO Reengineering Patterns, "Fix Problems, Not Symptoms"](https://eng.libretexts.org/Bookshelves/Computer_Science/Programming_and_Computation_Fundamentals/Book%3A_Object-Oriented_Reengineering_Patterns_(Demeyer_Ducasse_and_Nierstrasz)/02%3A_Setting_Direction/2.06%3A_Fix_Problems_Not_Symptoms).
- Teste de regressão antes da correção: [Flavio Copes](https://flaviocopes.com/courses/practical-debugging/write-a-regression-test/), [PHPUnit, Testing Practices](https://phpunit.de/manual/5.7/en/testing-practices.html), [visão alternativa (Microsoft)](https://learn.microsoft.com/en-us/archive/blogs/cellfish/when-to-write-passing-tests-before-fixing-a-bug).
- `git bisect`: [documentação oficial](https://git-scm.com/docs/git-bisect).
- Severidade × prioridade e ciclo de vida do defeito: [U. Michigan, aula sobre bug reports](https://web.eecs.umich.edu/~weimerw/2022-481F/lectures/se-10-bugreport.pdf), [GitLab Handbook](https://handbook.gitlab.com/handbook/engineering/infrastructure/test-platform/bug-prioritization).
