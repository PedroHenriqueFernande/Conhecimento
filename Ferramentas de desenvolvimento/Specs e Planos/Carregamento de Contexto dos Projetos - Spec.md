---
tipo: spec
status: implementada (Tasks 1 a 5); aguardando verificação em sessões reais
atualizado: 2026-11-12
---

# Carregamento de Contexto dos Projetos — Spec

Regra global para o **chat principal** do Claude Code e do Codex: ao iniciar um chat ou após uma compactação, identificar o projeto ativo e recuperar sua documentação no Obsidian, com consumo de tokens proporcional ao pedido. Contexto pessoal: [[Pedro]]. Índice das ferramentas: [[Visão Geral]].

## 1. Objetivo

Hoje o chat só consulta o vault quando se lembra de fazê-lo, e uma compactação apaga o que foi carregado. A meta é que cada novo chat e cada contexto compactado recuperem sozinhos o conhecimento do projeto ativo, e que o restante da leitura seja dirigido pelo pedido.

Fora do escopo: os agentes Arquiteto, Implementador e Revisor (seguem como estão, recebendo contexto pelo prompt da delegação), a estrutura do vault e o conteúdo das notas.

## 2. Fatos verificados

Pesquisa nas documentações oficiais em 12/11/2026.

| Item | Claude Code | Codex |
|---|---|---|
| Hook `SessionStart` | Sim | Sim (já usado em `~/.codex/hooks.json`) |
| Filtro por origem (`source`) | `startup`, `resume`, `clear`, `compact` | `startup`, `resume`, `clear`, `compact`, `fork` |
| Injeção de contexto | `hookSpecificOutput.additionalContext` (JSON) ou texto puro no stdout | Os mesmos dois formatos |
| Limite da injeção | 10.000 caracteres por string; acima disso o modelo recebe só uma prévia de 2.000 e o caminho de um arquivo | Cerca de 2.500 tokens por padrão, ajustável por `additionalContextLimit` |
| Após compactação | `SessionStart` com `compact` | Hooks com `source: "compact"` rodam antes da próxima requisição |

A documentação atual do Codex descreve `additionalContextLimit` como campo do handler em `hooks.json`, mas o Codex instalado (0.130.0) não contém essa chave no binário. Como um campo desconhecido poderia derrubar o carregamento de todo o `hooks.json`, a decisão é **não usar a chave** e limitar o tamanho pelo próprio script (seção 6).

No vault, cada nota principal de projeto traz `tipo: projeto` e `repositorio:` no cabeçalho (PrimeShow, GestãoNF e Conta Passos). O PrimeShow traz também `concepcao:`. Isso permite identificar o projeto sem tabela manual.

## 3. Decisões

1. **Mecanismo híbrido (escolhido por Pedro).** Um hook de sessão injeta o contexto de forma determinística; a regra de leitura proporcional fica escrita nas instruções globais.
2. **Hook em `startup`, `clear` e `compact`.** `resume` fica de fora: a conversa retomada já contém o contexto e reinjetar só gastaria tokens.
3. **Um único script**, `~/.claude/scripts/contexto-projeto.mjs`, referenciado pelos dois ambientes. Sem cópia no Codex, para não haver divergência entre versões. Fica em `scripts/` (onde já vivem os scripts próprios, como o `sync-agente-codex.py`) e não em `hooks/`, que é gerenciada pelo GSD.
4. **Identificação pela pasta aberta**, lendo o vault. Nenhuma tabela de projetos mantida à mão.
5. **O hook nunca abre `Specs e Planos\`.** Spec e Plan ativos são lidos pelo chat, só quando pertinentes (regra já existente).
6. **Texto injetado em forma de fatos**, não de comandos. As ordens de comportamento ficam só no `CLAUDE.md` e no `AGENTS.md`.

## 4. Componente: script `contexto-projeto.mjs`

### 4.1 Entrada e saída

- **Entrada:** o JSON do hook, lido do stdin, com `cwd` e `source`. Se `cwd` faltar, usa `process.cwd()`.
- **Saída:** um único objeto JSON no stdout:

```json
{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"<texto>"}}
```

- **Raiz do vault:** variável de ambiente `OBSIDIAN_VAULT`, com padrão `C:\Desenvolvimento`.
- **Argumento opcional:** `--max-chars N` (padrão 9.500), para ajustar o orçamento por ambiente.
- O script sempre termina com código 0. Qualquer erro (vault ausente, nota ilegível, JSON inválido) resulta em saída vazia ou em um aviso curto de uma linha, nunca em falha da sessão.

### 4.2 Descoberta dos projetos

Percorre `Projetos\*\*.md` (um nível). Considera projeto a nota cujo cabeçalho tenha `tipo: projeto`. Lê as linhas `repositorio:` e `concepcao:` (valores simples; não depende de biblioteca YAML). A nota principal é a própria nota com `tipo: projeto`; as demais do mesmo diretório são as notas irmãs.

### 4.3 Identificação

Normaliza os caminhos (minúsculas, `\` vira `/`, sem barra final) e compara a pasta atual com `repositorio` e `concepcao` de cada projeto.

| Situação | Resultado |
|---|---|
| A pasta atual é um repositório ou está dentro de um (vence o caminho mais longo) | **Projeto identificado** |
| A pasta atual contém um ou mais repositórios (por exemplo `PrimeShow\`, que também guarda o PesquisePlaca) | **Ambíguo**: lista os projetos candidatos |
| Nenhum caso acima | **Não identificado** |

### 4.4 Conteúdo injetado

Em ordem:

1. Cabeçalho de uma linha: o texto a seguir foi carregado automaticamente do Obsidian, é documentação e a fonte da verdade do código continua sendo o código.
2. Situação da identificação: `Projeto ativo: <nome> (repositório <caminho>)`, ou `Pasta atual contém mais de um projeto: A, B`, ou `Nenhum projeto da base corresponde à pasta atual`.
3. `Pedro.md` completo, sem o cabeçalho de propriedades.
4. Nota principal do projeto, sem o cabeçalho de propriedades (apenas quando identificado).
5. Mapa das notas irmãs: nome e caminho, uma linha cada (apenas quando identificado).
6. Caminho de `Ferramentas de desenvolvimento\Visão Geral.md`, como ponto de partida para localizar documentos.

Quando a situação é ambígua ou não identificada, entram só os itens 1, 2, 3 e 6.

### 4.5 Orçamento e truncamento

- Teto total: **9.500 caracteres** (abaixo do limite de 10.000 do Claude).
- Reservas: cabeçalho e situação até 600; mapa até 900; `Pedro.md` inteiro (cerca de 2.900 caracteres). O restante vai para a nota principal.
- Se a nota principal não couber, corta no limite de uma seção (`## `) e termina com `[nota truncada; leia o arquivo completo: <caminho>]`. Se a primeira seção sozinha já exceder, corta no último parágrafo que couber.
- Na prática, com o teto de 9.500 (Claude), a nota do PrimeShow (cerca de 6.800 caracteres) perde suas seções finais e as demais notas cabem inteiras. Com o teto de 7.500 do Codex, o corte chega mais cedo: no PrimeShow ficam as duas primeiras seções de sete e no GestãoNF as três primeiras de seis (medido em 12/11/2026). O aviso `[nota truncada; leia o arquivo completo: ...]` indica o caminho para o restante.

### 4.6 Cálculo do custo

Cerca de 2.500 a 3.000 tokens por chat novo ou compactação quando há projeto identificado; cerca de 900 quando não há.

## 5. Componente: regra escrita

Uma seção nova, **"Contexto de projeto"**, logo após "Segundo cérebro (Obsidian)", no `~/.claude/CLAUDE.md` e no `~/.codex/AGENTS.md`. Nada do que já existe é removido; as regras sobre `Specs e Planos\` continuam valendo e são referenciadas, não duplicadas. Texto proposto:

> ## Contexto de projeto (início de chat e compactação)
>
> Esta regra vale para o chat principal. Os agentes delegados (Arquiteto, Implementador e Revisor) recebem o contexto pelo prompt da delegação, não pelo hook.
>
> No início de cada chat e após cada compactação, um hook carrega do Obsidian o `Pedro.md` e a nota principal do projeto da pasta aberta. A partir daí:
>
> 1. **Projeto ativo.** Confie na identificação feita pelo hook. Se ela for ambígua ou ausente e a tarefa depender do projeto, peça a Pedro que confirme antes de seguir.
> 2. **Leitura proporcional.** Não carregue mais do que o pedido exige. Use os índices, os links e o mapa de notas para chegar direto ao que importa:
>    - *Análise de dados:* os documentos e arquivos relacionados aos dados pedidos.
>    - *Dúvida sobre o projeto:* a nota principal e os trechos relevantes das notas irmãs.
>    - *Bug:* o contexto do projeto e os arquivos de código envolvidos.
>    - *Arquitetura:* o contexto do projeto e o fluxo do Arquiteto.
>    - *Implementação:* identifique a Spec e o Plan ativos e siga o fluxo do Implementador e do Revisor.
>    A `Visão Geral.md` serve para localizar documentos. As bases de engenharia são consultadas quando pertinentes à tarefa.
> 3. **Depois de uma compactação.** Identifique o projeto ativo, releia sua nota principal, recupere os documentos pertinentes ao pedido em andamento, identifique a tarefa atual e seu estado de execução, recupere as referências de Spec e Plan quando houver (somente os da funcionalidade em curso) e continue com o contexto atualizado.
> 4. **Durante a sessão.** Reutilize o que já foi carregado na mesma janela. Ao mudar de projeto, consulte a documentação do novo. Se o pedido exigir informação adicional, faça buscas direcionadas nos documentos relevantes.

No `AGENTS.md`, o texto é o mesmo; a leitura continua usando os comandos `obsidian ... vault=Desenvolvimento` já descritos ali.

## 6. Registro nos dois ambientes

Em ambos, uma entrada nova de `SessionStart`, **acrescentada** às existentes (os hooks do GSD não são alterados).

- **Claude Code (`~/.claude/settings.json`):** matcher `startup|clear|compact`, comando `"C:/Program Files/nodejs/node.exe" "C:/Users/pedro/.claude/scripts/contexto-projeto.mjs"`, timeout de 5 segundos.
- **Codex (`~/.codex/hooks.json`):** matcher `^(startup|clear|compact)$`, o mesmo script em `~/.claude/scripts/` com `--max-chars 7500`, timeout de 5 segundos.
- **Limite do Codex:** o comando do hook leva `--max-chars 7500` (cerca de 2.300 tokens, abaixo do padrão de 2.500). A chave `additionalContextLimit` não é usada, porque o Codex instalado (0.130.0) não a reconhece. Se o Codex for atualizado para uma versão que a documente e aceite, a decisão pode ser revista.

## 7. Tratamento de falhas

| Falha | Comportamento |
|---|---|
| Vault inexistente ou fechado | Saída vazia; a sessão segue normalmente |
| Nota de projeto ilegível | Injeta o que conseguiu ler e informa a nota ausente |
| Dois projetos com o mesmo `repositorio` | Trata como ambíguo |
| Script excede 5 s | O hook é interrompido pelo ambiente; a sessão segue sem o contexto |
| Texto acima do orçamento | Truncamento da seção 4.5 |

## 8. Verificação

1. **Script, sem sessão real,** com entrada simulada em cada caso: `...\PrimeShow\PrimeSHOW` (identificado), `...\GestaoNF` (identificado), `...\ContaPassos` (identificado), `...\PrimeShow` (ambíguo), uma subpasta de projeto, `C:\Windows` (não identificado) e `source: "compact"`.
2. **Conferir:** JSON válido; tamanho do `additionalContext` abaixo de 9.500 caracteres; ausência de qualquer leitura em `Specs e Planos\`; código de saída 0 em todos os casos, inclusive com `OBSIDIAN_VAULT` apontando para uma pasta inexistente.
3. **Claude Code real:** abrir um chat novo na pasta do PrimeShow, perguntar qual é o projeto ativo e o que a nota principal diz sobre ele; depois forçar `/compact` e repetir.
4. **Codex real:** o mesmo teste; confirmar também se o Codex exige aprovação do hook novo e se o texto chega sem a mensagem de saída despejada em arquivo com `--max-chars 7500`. A chave `additionalContextLimit` não deve ser experimentada no `hooks.json` real.
5. **Regressão:** os hooks do GSD continuam executando em `SessionStart`.

## 9. Critérios de aceite

- Um chat novo na pasta de cada um dos três projetos recebe `Pedro.md` e a nota principal correta, sem Pedro pedir nada.
- Depois de uma compactação, o chat recupera o contexto e a tarefa em andamento sem Pedro repetir informações.
- Em pasta ambígua ou desconhecida, o chat carrega só o `Pedro.md` e pede a confirmação do projeto quando a tarefa depender dele.
- Nenhuma Spec ou Plan é carregado pelo hook.
- Uma pergunta simples não dispara leitura extra além da injeção inicial.
- A remoção das duas entradas de hook e da seção nas instruções desfaz tudo, sem outro efeito.

## 10. Riscos

- **Custo fixo por chat** (2.500 a 3.000 tokens) mesmo em perguntas triviais. Aceito na decisão pelo mecanismo híbrido.
- **Truncamento** das seções finais da nota do PrimeShow. Mitigado pelo aviso com o caminho do arquivo completo.
- **Notas desatualizadas** são injetadas como estão. O cabeçalho lembra que o código é a verdade atual, conforme a regra já existente.
- **Mudança de comportamento do hook no Codex** entre versões. A verificação da seção 8 detecta isso na primeira execução real.
