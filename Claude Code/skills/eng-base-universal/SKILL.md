---
name: eng-base-universal
description: Base universal de engenharia (Arquiteto e Revisor): princípios, critérios de manutenibilidade, dívida técnica e cognitiva, refatoração, segurança e correção por causa raiz.
user-invocable: false
---

<!-- GERADO de 'C:\Desenvolvimento\Ferramentas de desenvolvimento\Conhecimento\Princípios de Engenharia.md' por ~/.claude/scripts/sync-agente-codex.py. Não edite à mão. -->

# Princípios de Engenharia

**Base universal obrigatória** dos meus agentes de desenvolvimento. As especializações obrigatórias por área são [[Engenharia Backend]] e [[Engenharia Frontend]]. As fontes estão em [[Pesquisas e Referências]] e [[Pesquisas Frontend]].

**Como ler.** Cada princípio indica o nível de evidência:
- **Consenso:** amplamente aceito na literatura e na prática.
- **Empírico:** há estudos com dados, com as limitações citadas.
- **Opinião:** recomendação de praticantes respeitados, ainda debatida. Usar com julgamento, nunca como regra absoluta.

---

## 1. O que é "complexidade" aqui

Uma definição operacional, adaptada do guia de code review do Google: o código é complexo demais quando **não pode ser entendido rapidamente por quem lê** ou quando **é provável que um desenvolvedor introduza bugs ao chamá-lo ou modificá-lo**. *(Consenso)*

- **Complexidade inerente** vem do problema (regras fiscais, concorrência de vagas, estados de pagamento). Ela não se elimina, só se organiza e se testa.
- **Complexidade acidental** vem da solução: camadas, indireções, generalizações e dependências que o problema não pede.

O objetivo é zerar a acidental, não fingir que a inerente não existe.

## 2. Sintaxe correta não é engenharia correta

Código que compila e passa nos testes do caminho feliz pode estar errado. As lentes abaixo valem para qualquer mudança relevante. Só as que se aplicam devem ser usadas.

| Lente | Pergunta | Sinal de problema típico em código gerado por IA |
|---|---|---|
| Regra de negócio | A regra está correta e completa? | Caso de borda do domínio ignorado |
| Concorrência | Dois atores ao mesmo tempo quebram algo? | `SELECT` seguido de `INSERT`/`UPDATE` sem atomicidade |
| Integridade | O banco impede estados inválidos? | Invariante protegida só por `if` na aplicação |
| Idempotência | Repetir a operação causa efeito duplicado? | Webhook ou retry processado duas vezes |
| Segurança | Quem pode fazer isso, com qual dado? | Autorização por rota, mas não por recurso; segredo no código |
| Falhas | O que acontece se a dependência cair? | Erro engolido, retry infinito, estado parcial |
| Observabilidade | Dá para diagnosticar em produção? | Falha silenciosa, log sem contexto |
| Compatibilidade | Dados e clientes existentes continuam funcionando? | Migração destrutiva, contrato de API alterado |

**Evidência.** Estudos encontram mais vulnerabilidades de alto risco em código gerado por LLM do que em código humano comparável (Cotroneo et al., ISSRE 2025). Também encontram escolhas inseguras em cerca de 45% de tarefas desenhadas para expor CWEs (Veracode 2025) e cerca de 40% de programas vulneráveis em cenários de risco (Pearce et al., IEEE S&P 2022). *(Empírico; os cenários são selecionados para expor falhas e não representam o código médio.)*

## 3. Concorrência e consistência

O princípio é universal: **toda operação que pode acontecer duas vezes ao mesmo tempo, ou ser repetida, precisa de uma garantia explícita**. No servidor, essa garantia vem de atomicidade, constraints e idempotência ([[Engenharia Backend]]). Na interface, vem de estado como fonte única, cancelamento de operações assíncronas e tolerância a cliques repetidos ([[Engenharia Frontend]]).

## 4. Organização do código

### 4.1 Por funcionalidade × por camada técnica
- **Por camada** (`controllers/`, `services/`, `repositories/`) espalha uma funcionalidade por várias pastas. É útil quando as camadas têm regras realmente diferentes.
- **Por funcionalidade ou módulo** (`inscricoes/`, `pagamentos/`) mantém junto o que muda junto. *"Minimize o acoplamento entre fatias e maximize o acoplamento dentro da fatia"* (Bogard, 2018). *(Opinião bem fundamentada; o próprio autor exige um time que saiba refatorar.)*
- **Regra prática:** siga a organização do repositório. Num projeto novo, prefira módulos por domínio com camadas internas só quando houver motivo.

### 4.2 Quando separar arquivos e quando manter juntos
Separe quando houver uma **responsabilidade distinta que muda por motivo diferente**, quando o arquivo **mistura níveis de abstração** (HTTP + regra + SQL) ou quando há **reuso real**. Mantenha junto quando separar obrigaria o leitor a pular entre arquivos para entender uma única regra.

Não existe limite correto de linhas ou de arquivos. O critério é: *cada arquivo tem uma responsabilidade que cabe em uma frase*.

### 4.3 Módulos profundos × rasos
Ousterhout (*A Philosophy of Software Design*) defende **módulos profundos**: interface simples que esconde muita funcionalidade. Um módulo raso, cuja interface é quase tão complexa quanto a implementação, acrescenta custo sem esconder nada.

O debate Ousterhout × Martin (2024–2025) mostra o desacordo: Martin prefere decompor em funções muito pequenas, e Ousterhout aponta que a decomposição excessiva gera **entrelaçamento** (para entender um método, é preciso ler vários). *(Opinião, controverso.)*

**Posição adotada:** decompor quando o pedaço extraído tem um nome que comunica um conceito e pode ser entendido sozinho. Não decompor só para encurtar.

### 4.4 Interfaces e abstrações
- Abstração se justifica com **duas implementações reais** ou com uma **fronteira de I/O** que precisa ser substituída em teste ou isolada de um fornecedor (gateway de pagamento, e-mail, storage).
- Uma interface com uma implementação só, sem fronteira de I/O, é indireção.
- **Regra de três** para generalizar: duplicação em dois lugares pode ser aceitável, e na terceira ocorrência extrai-se o conceito, já conhecendo a variação real. *(Opinião de praticantes, amplamente usada.)*
- **DRY é sobre conhecimento, não sobre texto.** Dois trechos parecidos que mudam por razões diferentes não são duplicação. Já uma regra de negócio repetida em dois lugares sempre é.

### 4.5 Nomes, funções e complexidade
- Use nomes do domínio do negócio, consistentes com o repositório.
- **Complexidade cognitiva** (Campbell/SonarSource) mede o esforço humano de leitura melhor que a ciclomática, porque penaliza o aninhamento. Use como sinal, não como meta.
- Comentários explicam **por quê** e restrições não óbvias, não o que o código já diz (Google; Ousterhout).

## 5. Princípios clássicos e seus limites

| Princípio | Quando ajuda | Quando atrapalha | Evidência |
|---|---|---|---|
| **KISS / YAGNI** | Sempre como padrão: não construir o que não é necessário agora | YAGNI **não** se aplica a práticas que tornam o código fácil de mudar (testes, refatoração), nem a escolhas futuras que não custam nada (Fowler, 2015) | Consenso |
| **DRY** | Regras de negócio e conhecimento | Quando une coisas que só *parecem* iguais e cria acoplamento | Consenso |
| **Separação de responsabilidades** | Separar regra de negócio de I/O e de transporte HTTP | Quando vira fragmentação: uma regra espalhada em 6 arquivos | Consenso |
| **Alta coesão, baixo acoplamento** | Sempre. É o critério de fundo de toda decisão de módulo | Baixo acoplamento obtido por indireção excessiva só esconde o acoplamento | Consenso |
| **SOLID** | Código orientado a objetos com variação real, em bibliotecas e frameworks | Aplicado mecanicamente: interface para tudo (DIP) e classes de um método só (SRP) | Opinião |
| **Clean Architecture / Hexagonal** | Domínio rico e longevo, várias interfaces de entrada e saída, troca real de infraestrutura | CRUD e apps pequenos: camadas e mapeamentos sem benefício | Opinião |
| **DDD** | Domínio complexo, linguagem ubíqua, limites de contexto entre áreas de negócio | Padrões táticos (agregados, repositórios, value objects) em domínios simples | Opinião |
| **Design by Contract** | Pré e pós-condições explícitas em fronteiras: validação de entrada (Zod) e tipos | Contratos formais em todo código interno | Consenso no conceito |
| **Monólito modular × microsserviços** | Monólito modular como padrão (Fowler, *Monolith First*). Microsserviços cobram um "prêmio" de operação | Microsserviços sem time, escala ou limites de domínio estáveis | Opinião bem fundamentada; o próprio Fowler admite que a evidência é anedótica |
| **Arquitetura evolutiva** | Mudança incremental guiada por **fitness functions**: testes ou métricas que verificam objetivamente uma característica (ex.: o "módulo X não importa Y") | — | Opinião bem fundamentada |
| **Clean Code** | Nomes, funções focadas, teste | Funções minúsculas em excesso, aversão a comentários. Ver o debate Ousterhout × Martin | Opinião, controverso |

## 6. Dívida técnica e dívida de compreensão

- **Dívida técnica:** decisões que aumentam o custo de mudanças futuras.
- **Dívida cognitiva** (Storey, 2026): a erosão do **entendimento compartilhado** do sistema pela equipe. O sistema fica difícil de *entender*, não só de *mudar*.
- **Dívida de intenção** (Storey, 2026): a ausência ou perda do **porquê** explícito (objetivos, restrições, justificativas) que orienta humanos e agentes. ADRs e notas do Obsidian combatem diretamente esse tipo de dívida.

**O que a evidência diz** *(Empírico, com nuances)*:
- O **Echoes of AI** (Borg et al., 151 participantes, 2025/2026) **não encontrou** degradação de manutenibilidade quando outros desenvolvedores evoluíram código feito com IA. Mas a tarefa era delimitada, e os autores apontam *code bloat* e dívida cognitiva como riscos a estudar.
- O estudo sobre o **Cursor** (He et al., MSR 2026, 807 repositórios) encontrou ganho de velocidade transitório e aumento persistente de warnings (+30%) e de complexidade (+41%), que segundo os autores contribui para a desaceleração posterior.
- A **GitClear** (2025) mostra queda do código "movido" (proxy de refatoração) e alta de blocos duplicados entre 2021 e 2024. É uma correlação de época e não prova autoria por IA.
- O **METR** (2025), num RCT com 16 desenvolvedores experientes em projetos maduros, mediu que eles ficaram **19% mais lentos** com IA, mesmo acreditando estar mais rápidos.
- O **DORA 2025** conclui que a IA funciona como **amplificador**: potencializa as forças e as fraquezas que a organização já tem.

**Conclusão prática:** a IA não é intrinsecamente pior nem melhor. Ela **acelera tudo**, inclusive duplicação, complexidade e perda de entendimento, quando falta processo. Os controles que funcionam são plano antes de implementar, revisão independente, testes de risco, decisões registradas e revisão que inclua o entendimento humano.

## 7. Critérios verificáveis de manutenibilidade

Use-os no plano (Arquiteto) e na revisão (Revisor). Cada um tem resposta sim ou não.

1. Cada arquivo novo ou alterado tem uma responsabilidade declarável em uma frase.
2. Cada regra de negócio tem **um** lugar de verdade, e é possível apontar o arquivo.
3. Nenhuma interface ou abstração tem uma única implementação, salvo em fronteira de I/O justificada.
4. Nenhuma dependência nova entra sem justificativa escrita.
5. O código segue os padrões existentes do repositório, ou o desvio está justificado.
6. O caminho principal pode ser descrito em poucos saltos, do ponto de entrada à persistência.
7. As invariantes críticas estão no banco (constraint ou transação) ou em um único ponto de controle testado.
8. Cada risco identificado tem teste correspondente, inclusive concorrência e falha.
9. Não há código morto, artefatos de debug nem segredos hardcoded (padrões frequentes em código gerado por LLM, segundo Cotroneo et al.).
10. Um desenvolvedor que não participou consegue responder, só lendo o código e as notas: *onde está a regra X? o que acontece se Y falhar?*

**Sinais automatizáveis** (fitness functions possíveis): lint e typecheck verdes, regras de dependência entre módulos (ex.: `eslint-plugin-boundaries`, `dependency-cruiser`), detecção de duplicação, limite de complexidade cognitiva como alerta, varredura de segredos, testes de concorrência na suíte de integração.

## 8. Refatoração segura

- **Definição:** mudar a estrutura preservando o comportamento observável.
- Antes de mexer, escreva **testes de caracterização** que fixam o comportamento atual.
- Faça passos pequenos e verificáveis, separados de mudanças de comportamento (em commits distintos).
- Refatorar pode **reduzir** arquivos: juntar abstrações sem uso, eliminar camadas de repasse.
- Toda refatoração precisa de objetivo, escopo, justificativa e validação. Gosto estético não justifica.

## 9. Segurança por design

- Use o **OWASP ASVS 5.0** (maio de 2025) como checklist de requisitos. Nível 1 é o mínimo para qualquer app, e nível 2 para apps com dados pessoais ou pagamento.
- **Modelagem de ameaças leve**, para funcionalidades sensíveis: quem é o ator, qual o ativo, o que pode dar errado e qual a mitigação.
- **Autorização por recurso**, não só por rota: o usuário A não acessa o pedido do usuário B.
- Valide entradas na fronteira (esquema), nunca confie no cliente para preço, quantidade ou status, mantenha segredos fora do código e registre logs sem dados sensíveis.

## 10. Decisões e documentação

- Escreva um **ADR** para decisões **arquiteturalmente significativas**, aquelas com efeito mensurável na arquitetura ou na qualidade, ou difíceis de reverter. Formato curto: contexto, decisão, alternativas, consequências.
- A documentação deve ser **proporcional**: explicar o porquê e o mapa do sistema, não repetir o código.
- O Obsidian guarda a intenção e as decisões. O repositório guarda instruções executáveis (`CLAUDE.md`, `AGENTS.md`) e o código.

## 11. Correções: causa raiz, sem gambiarras

**Uma correção resolve a causa real, não esconde o sintoma.** Isso não é uma proibição absoluta de soluções pragmáticas: é a exigência de que elas sejam conscientes e documentadas.

### Antes de propor uma correção, responda
1. Qual comportamento está incorreto (reprodução concreta)?
2. Qual é a causa provável, e qual evidência a sustenta?
3. Quais componentes são responsáveis?
4. A correção preserva a arquitetura, ou cria um caminho paralelo?
5. Que outros comportamentos podem ser afetados?
6. Como validar que o problema foi realmente resolvido (teste que falhava e passa a passar)?

### Sinais que exigem investigação (não são proibidos, mas precisam de justificativa)
- Temporizador (`setTimeout`, `sleep`, retry cego) usado para "esperar" algo ficar pronto, em vez de reagir ao evento ou ao estado correto.
- Condição especial para um caso específico (`if (id === 42)`, `if (isSafari)`) sem entender por que o caso geral falha.
- Lógica duplicada para não precisar entender uma implementação existente.
- Silenciar o verificador: `any`, `as` sem validação, `@ts-ignore`, `eslint-disable`, `catch` vazio.
- Dependência nova para contornar um problema que o código atual deveria resolver.
- Ajuste que esconde um defeito estrutural: CSS que mascara layout errado, `!important` em cadeia, `z-index: 9999`.
- Recursos sem dono: listeners, timers, assinaturas e operações assíncronas sem limpeza ou cancelamento.
- Correção que resolve um caso e quebra outro, ou que exige "não mexer aqui".

### Quando um workaround é inevitável
Documente no código e no plano: **por que** é necessário, **qual limitação** introduz e **qual condição** permite removê-lo (com issue ou nota vinculada). Exemplo: `// WORKAROUND (2026-11): Safari < 18 não dispara X; remover quando o suporte mínimo for Safari 18.` **Uma correção temporária nunca é apresentada como solução definitiva.**

<!-- FIM: Princípios de Engenharia -->
