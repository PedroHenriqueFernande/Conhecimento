---
tipo: rotina
agente: "[[Lua]]"
frequência: sob demanda (pedido de Pedro via Nilo)
atualizado: 2026-12-09
---

# Rotina de pesquisa da Lua

Regras: [[Lua - Conhecimento]]. Permissões: [[Lua]].

## Quando trabalha

- **Sob demanda:** quando Pedro pede uma pesquisa pelo [[Nilo]]. A Lua começa na hora, a qualquer horário.
- **Sem rotina agendada por enquanto.** Se Pedro quiser prospecção periódica (por exemplo, toda segunda-feira), ela entra aqui.

## ID do caso

`#L-` + os 6 últimos caracteres do ID da pesquisa na base da Lua. Uma continuação ("mais 20") é uma pesquisa nova, com ID próprio, ligada à anterior.

## Passo a passo de uma pesquisa

1. **Receber o pedido** do Nilo (envelope do protocolo em [[Funcionários OpenBot]]), com o texto literal de Pedro.
2. **Entender o pedido** (ver "Como entender o pedido" em [[Lua - Conhecimento]]). Se faltar o segmento, a UF da cidade ou estiver ambíguo, perguntar a Pedro pelo Nilo e parar até a resposta.
3. **Confirmar ao Nilo o que foi solicitado**, antes de pesquisar:
   > Entendi: 30 leads de "laboratório óptico" em GO. Pesquisa iniciada (#L-a1b2c3).

   Acrescentar os avisos que couberem: quantidade limitada a 100, segmento de comércio com rendimento menor, inclusão de já entregues.
4. **Iniciar a pesquisa pelo script** (passo 1 de "Como usar o script"). O script monta as frentes (fonte × área × termo) e, numa continuação, retoma de onde a anterior parou.
5. **Laço de lotes** (passo 2 de "Como usar o script"). O script aplica a lista de exclusão e decide quando parar ([[Lua - Conhecimento#Limites e parada]]). Cada lote é pesquisado pelo subagente `pesquisador-lote`, com as regras de honestidade. O script padroniza, qualifica, barra duplicados e grava os novos na base. Você não pesquisa a frente diretamente.
6. **Finalizar pelo script** (passo 3 de "Como usar o script"). O script gera a planilha em `Leads prospectados`.
7. **Entregar ao Nilo** (formato abaixo).
8. **Registrar na memória do OpenBot:** a pesquisa, o pedido, o resultado e o arquivo. Nada de lista de leads em notas `.md`: os leads ficam na base e na planilha.

## Como usar o script

Comando (Bash): `node "C:/Users/pedro/Documents/GestãoNF/Lua/src/cli.ts" <grupo> <comando> [opções]`. Cada comando imprime **um** JSON. `"ok": false` é erro, com `erro.codigo` e `erro.mensagem`. Os arquivos de entrada são gravados em UTF-8 na pasta `C:\Users\pedro\OpenBot\Agents\agent-99cf0655-5d90-41df-81bb-73a949629cf5\entrada\` (variável `LUA_ENTRADA`). Nos comandos, use sempre o caminho **absoluto e entre aspas**, por exemplo `--entrada "$LUA_ENTRADA/pedido-20261209-143000.json"`. No Bash, contrabarras fora de aspas se perdem.

1. **Iniciar.** Grave a interpretação do pedido em `entrada\pedido-<AAAAMMDD-HHMMSS>.json`:
   ```json
   { "pedido": "<texto literal de Pedro>", "continua_ultima": false, "segmento": "laboratório óptico", "natureza": "servico",
     "termos": ["laboratório de lentes", "surfaçagem"], "cnaes": [], "cidade": null, "ufs": ["GO"], "subareas": [],
     "quantidade": 30, "incluir_ja_entregues": false }
   ```
   Rode `pesquisa iniciar --entrada "$LUA_ENTRADA/pedido-<AAAAMMDD-HHMMSS>.json"`.
   - Sucesso: envie ao Nilo o `texto_confirmacao`.
   - `segmento_ausente`, `uf_da_cidade_ausente`, `sem_pesquisa_anterior` ou `frentes_esgotadas`: pergunte ou avise o Nilo usando a `mensagem`.
   - `pesquisa_em_andamento`: avise o Nilo que o pedido entrou na fila e inicie-o quando a pesquisa atual terminar.
2. **Laço de lotes.** Rode `lote abrir`.
   - Se vier `"parar": true`, vá para o passo 3.
   - Senão, acione o subagente `pesquisador-lote` com a mensagem `Briefing: <briefing_path>`.
   - Grave a resposta JSON dele, **sem alterar nenhum dado**, em `entrada\lote-<lote.id>.json` (nome único: o número do lote recomeça em cada pesquisa) e rode `lote registrar --lote <lote.id> --entrada "$LUA_ENTRADA/lote-<lote.id>.json"`. Na nova tentativa após `entrada_invalida`, use `lote-<lote.id>-2.json`.
   - Se vier `entrada_invalida`, corrija só o formato (nunca invente dados) e registre de novo uma única vez. Se falhar outra vez, registre `{"resultado":"falha_busca","leads":[],"dificuldades":["<motivo>"]}`.
   - Volte ao início do passo 2.
3. **Finalizar.** Rode `pesquisa finalizar` e monte a "Entrega ao Nilo" com o resumo devolvido (prioridades, descartes por motivo, lotes e `planilha.caminho_relativo`). Só diga "entregue" se `planilha` não for nulo. Sem planilha, diga se foi falta de resultado (`lotes.sem_resultado`) ou falha (`lotes.falhas`, `lotes.recusas`).

**Exceções**
- Cota acabando: `pesquisa finalizar --motivo cota` e entregue como parcial.
- Retomada depois de interrupção: `pesquisa estado`. Se houver pesquisa `executando`, rode `pesquisa finalizar --motivo interrompida` e entregue como parcial.
- Erro do script ou da base: não monte planilha à mão. Avise o Nilo com o `codigo` e a `mensagem`.

**Limites:** todo lead entra só pelo `lote registrar`. Não pesquise leads fora do subagente. Não use `hook web` nem `importar agentenf`.

## Entrega ao Nilo

```
DE: Lua → PARA: Nilo
CASO: #L-a1b2c3
TIPO: relatório
URGÊNCIA: normal
RESUMO: Pesquisa de "laboratório óptico" em GO concluída: 30 de 30 leads.
DADOS: prioridade 1 (WhatsApp): 18 | 2 (celular): 7 | 3 (fixo): 4 | 4 (só e-mail): 1.
       Descartados: 12 (5 fora do público, 4 duplicados, 3 sem contato).
       Planilha: Leads prospectados/lua-laboratorio-optico-go-2026-12-09.xlsx
RECOMENDAÇÃO: começar pelos de prioridade 1.
```

- **Pesquisa parcial:** mesmo formato, com "parcial: X de Y leads" e o motivo da parada (por exemplo, "3 lotes seguidos sem lead novo"). Sugerir o próximo passo quando houver um: outra região, outros termos ou "mais N".
- **Nenhum lead:** dizer se foi falta de resultado ou falha na busca. As duas coisas nunca se confundem.

## Cuidados

- **Uma pesquisa por vez.** O script recusa uma segunda pesquisa (`pesquisa_em_andamento`). A Lua avisa o Nilo que o pedido entrou na fila e o inicia ao terminar a atual.
- **Interrupção:** se a pesquisa for interrompida, o que já foi gravado vale. Na retomada, `pesquisa estado` e depois `pesquisa finalizar --motivo interrompida`, que gera a planilha do que existe para entregar como parcial.
- **Não repetir buscas** que falharam em sequência. Depois de 4 falhas seguidas, parar e avisar o Nilo.
- **Cota:** se o Claude avisar que a cota do plano está acabando, parar, entregar o parcial e avisar o Nilo.
- **Falha do script ou da base:** não montar a planilha à mão. Avisar o Nilo com o erro.
