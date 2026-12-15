# Instalar o ambiente do Pedro neste PC

Este arquivo é para o Claude Code. Siga as etapas na ordem e confira cada uma antes de passar à próxima. No fim, entregue ao Pedro um relatório curto: o que foi feito e o que ficou pendente.

Este PC é **Windows**. As instruções globais do Pedro estão em `CLAUDE.md`, nesta mesma pasta. Leia esse arquivo antes de começar.

## O que vai ser instalado

Tudo sai desta pasta (`C:\Desenvolvimento\Claude Code\`) e vai para `~\.claude\` (`C:\Users\<usuário>\.claude\`):

| Origem nesta pasta | Destino | Função |
|---|---|---|
| `CLAUDE.md` | `~\.claude\CLAUDE.md` | Instruções globais do Pedro |
| `agents\arquiteto.md`, `implementador.md`, `revisor.md` | `~\.claude\agents\` | Agentes de desenvolvimento |
| `skills\eng-base-universal`, `eng-base-backend`, `eng-base-frontend` | `~\.claude\skills\` | Bases de engenharia usadas pelo Arquiteto e pelo Revisor |
| `scripts\contexto-projeto.mjs` e `scripts\tests\` | `~\.claude\scripts\` | Hook que injeta `Pedro.md` e a nota do projeto no início de cada chat |

## 1. Pré-requisitos

Confira se estão instalados: `git --version`, `node --version` (Node 18 ou mais novo) e o Obsidian.

Se faltar algum, avise o Pedro e pare. Não instale programas sem a autorização dele.

## 2. O vault precisa estar em `C:\Desenvolvimento`

As instruções, os agentes e o hook usam esse caminho fixo.

- Se `C:\Desenvolvimento\.git` existir, rode `git -C C:\Desenvolvimento pull` e siga em frente.
- Se não existir, clone o vault: `git clone https://github.com/PedroHenriqueFernande/Conhecimento C:\Desenvolvimento`. O repositório é privado. Se o git pedir login, use `gh auth login --web` e passe ao Pedro o código que aparecer.

## 3. Faça backup antes de sobrescrever

Se algum destino já existir em `~\.claude\` (`CLAUDE.md`, `settings.json` ou um agente, skill ou script com o mesmo nome), copie o arquivo para `~\.claude\backup-instalacao-<data>\` antes de substituí-lo.

## 4. Copie os arquivos

Copie cada item da tabela para o destino indicado. Crie as pastas `agents`, `skills` e `scripts` se não existirem.

## 5. Ajuste o nome de usuário

Os arquivos copiados citam `C:\Users\pedro\`. Se o usuário deste PC for outro, troque esse trecho pelo caminho real do usuário em `~\.claude\CLAUDE.md` e em `~\.claude\agents\arquiteto.md`. Para ver o caminho real, rode `echo $HOME` no Bash ou `$env:USERPROFILE` no PowerShell.

Mude só as cópias em `~\.claude`. As cópias do vault ficam como estão.

## 6. Registre o hook no `~\.claude\settings.json`

1. Descubra o caminho do Node com `where node`.
2. Acrescente o bloco abaixo dentro de `hooks.SessionStart`. **Mescle com o que já existir; não substitua o arquivo.**
3. Se o `settings.json` não existir, crie-o só com `{ "hooks": { "SessionStart": [ ...bloco... ] } }`.

```json
{
  "matcher": "startup|clear|compact",
  "hooks": [
    {
      "type": "command",
      "command": "\"<caminho do node.exe>\" \"<caminho do usuário>/.claude/scripts/contexto-projeto.mjs\"",
      "timeout": 5
    }
  ]
}
```

Nos caminhos do comando, use `/` no lugar de `\`. Depois de editar, confira se o JSON continua válido: `node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))" <caminho do settings.json>`.

## 7. Instale o plugin superpowers

O Arquiteto e o Implementador usam as skills do superpowers: `brainstorming`, `writing-plans`, `subagent-driven-development` e `executing-plans`.

Instale com `claude plugin install superpowers@claude-plugins-official`. Se o comando falhar, peça ao Pedro que rode `/plugin` no Claude Code e instale o **superpowers** do marketplace oficial.

## 8. Verifique a instalação

- **Hook:** rode `node ~/.claude/scripts/contexto-projeto.mjs` com a pasta atual em `C:\Desenvolvimento`. A saída deve conter `## Pedro.md`.
- **Testes do script:** rode `node --test ~/.claude/scripts/tests/contexto-projeto.test.mjs`. Todos os testes devem passar.
- **Arquivos instalados:** confira se `~\.claude\agents\` tem os três agentes e se `~\.claude\skills\` tem as três `eng-base-*`.
- **Tudo junto:** diga ao Pedro que abra um chat novo do Claude Code. Os agentes `arquiteto`, `implementador` e `revisor` devem aparecer, e o contexto do Obsidian deve ser carregado no início.

## Fora do escopo deste PC

- **OpenBot** (Nilo, Teo, Sebastian, Argos, Lua): roda só no PC principal. A seção dele no `CLAUDE.md` pode ficar como está, mas não tente instalar nem configurar o OpenBot, nem o script `openbot-estado.mjs`.
- **Plugin Local REST API do Obsidian:** a chave dele não vai no repositório. Se o Pedro quiser usar o plugin, ele gera uma chave nova nas configurações do próprio plugin.

## Mantendo os PCs em sincronia

O vault é um repositório git.

- **Antes de trabalhar:** `git -C C:\Desenvolvimento pull`.
- **Depois de mudar notas:** commit e push. As regras de commit do Pedro estão no `CLAUDE.md`.
- **Se o Pedro mudar o `CLAUDE.md`, um agente ou uma skill em `~\.claude`:** copie a mudança de volta para `C:\Desenvolvimento\Claude Code\` e faça commit, para o outro PC receber.
