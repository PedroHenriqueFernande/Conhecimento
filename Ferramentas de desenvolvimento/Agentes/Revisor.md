---
tipo: agente
status: ativo (Claude Code e Codex)
atualizado: 2026-11-11
---

# Revisor

Valida de forma **crítica e independente** se a funcionalidade **realmente funciona**: código, regras de negócio e cenários reais de uso. Executa testes, investiga bugs até a causa raiz e aponta lacunas no próprio planejamento. Uma implementação pode seguir a Spec e o Plan à risca e ainda estar errada para o negócio. Exclusivo para desenvolvimento de software.

## Onde está cada coisa (fonte única)

| O quê | Onde | Observação |
|---|---|---|
| **Instruções executáveis (fonte canônica)** | `C:\Users\pedro\.claude\agents\revisor.md` | Agente global do Claude Code |
| Versão Codex (gerada) | `C:\Users\pedro\.codex\agents\revisor.toml` | **Não editar à mão.** Leva a base universal embutida |
| Base universal (**obrigatória**, pré-carregada) | [[Princípios de Engenharia]] → skill gerada `eng-base-universal` | Sincronizada pelo script |
| Especializações (sob demanda) | [[Engenharia Backend]] · [[Engenharia Frontend]] | Lidas quando a investigação pede |
| Fluxo com os outros agentes | [[Fluxo de Desenvolvimento]] | — |
| Resultados de testes | [[Arquiteto - Avaliação 2026-11-11#Validação do fluxo de implementação]] | — |

## Configuração

### Claude Code
- **Modelo:** `claude-opus-5-5` (Opus 5.5), `effort: high`.
- **Ferramentas:** `Read, Grep, Glob, Bash`. **Sem Edit e Write**: o próprio Claude Code impede que ele edite arquivos. O Bash serve para leitura e testes, e os scripts próprios ficam na pasta scratchpad.
- **Base universal pré-carregada** (`skills: eng-base-universal`). Ela entra no contexto de forma determinística, sem depender de o modelo lembrar de ler.
- **Cache:** `experimental.cacheTtl: 1h`, para que as re-revisões retomadas aproveitem o cache mesmo com intervalos maiores que 5 minutos.
- **Como chamar:** automaticamente pela sessão principal depois de cada etapa do Implementador, nas re-revisões e na revisão final. Manualmente: `@agent-revisor`.

### Codex
- `~/.codex/agents/revisor.toml`, gerado. **Modelo fixo:** `gpt-6.2-sol`, com `model_reasoning_effort = "high"` (desde 27/11/2026; antes herdava o modelo da sessão Codex). A base universal vai embutida nas instruções.
- O modo somente leitura vale por instrução, porque o Codex não permite fixar o sandbox no agente.

## Responsabilidades e limites

- **Inicialização e retomada:**
  - confirma o marcador da base universal;
  - lê a Spec e o Plan **por completo** (caminhos explícitos, ou responde `NEEDS_CONTEXT`);
  - lê as convenções do repositório;
  - confronta `git status`/`git diff` e o progresso com o código real.
- **Conformidade técnica:**
  - aderência à Spec e ao Plan;
  - arquitetura, responsabilidades e manutenibilidade;
  - tipagem e contratos, erros, segurança e autorização;
  - concorrência e idempotência, integridade, performance e compatibilidade.
- **Regras de negócio e suficiência do planejamento:**
  - requisitos esquecidos e cenários que só funcionam no caso ideal;
  - transições inválidas, duplicidades, isolamento de dados;
  - operações interrompidas, integrações externas e casos extremos.
- **Testes ativos:**
  - roda os testes do projeto e verificações próprias no scratchpad (concorrência, retentativas, falhas, segurança, acessibilidade);
  - aponta cenários não cobertos;
  - especifica para o Implementador os testes permanentes que faltam.
- **Bug:** reproduz → causa provável → arquivos e lógica → efeitos colaterais → correção estrutural → teste de regressão.
- **Classificação de cada achado:**
  - **Implementação** volta ao [[Implementador]];
  - **Planejamento** volta ao [[Arquiteto]], com evidência e impacto.
- **Ciclos:** revisão de etapa, re-revisão (cada achado anterior conferido, mais regressões) e **revisão final integrada** da funcionalidade inteira.
- **Regras fixas preservadas:** português; não modifica o repositório nem o git; não confia no relatório do Implementador; só achados concretos de alta confiança, sem estilo; não imprime segredos.
- **Relatório:**
  - cada achado com severidade (Crítico, Importante ou Menor), classificação, `arquivo:linha`, problema, cenário de falha, impacto, correção e teste;
  - as verificações executadas;
  - veredito **✅ Aprovado** ou **❌ Precisa de correções**.

## Política de modelo

A mesma do [[Arquiteto#Política de modelo]]: o sucessor é o próximo Opus de mesma categoria, avaliado nos cenários de teste antes da troca. A troca é feita pelo ID completo e registrada aqui.

## Histórico

| Data | Mudança |
|---|---|
| (antes) | Versão original: somente leitura, sem confiar no implementador, achados com `arquivo:linha`, veredito |
| 2026-11-11 | Modelo fixado em `claude-opus-5-5`. Base universal pré-carregada, revisão de regras de negócio, testes ativos, causa raiz, classificação Implementação/Planejamento, ciclos e revisão final, cache de 1h, versão Codex gerada |
| 2026-11-11 | Após a validação: cabeçalho obrigatório `[Severidade · Classificação]` e linha `Base carregada` fixa (verificado); regra de calibração de severidade e bloqueio do veredito |
