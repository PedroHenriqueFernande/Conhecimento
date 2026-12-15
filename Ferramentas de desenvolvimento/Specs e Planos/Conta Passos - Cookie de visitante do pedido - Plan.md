# Conta Passos - Cookie de visitante do pedido - Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exigir login em toda rota de pedido, inscrição no carrinho e pagamento do atleta, com uma regra única de autorização (comprador altera; titular só lê; admin altera com auditoria), removendo o cookie `cp_pedido_{slug}` e as rotas guest, sem mudar a UX de login.

**Architecture:** Um módulo novo, `BackEnd/src/modules/pedidos/pedido-acesso.ts`, concentra a regra pura `avaliarAcessoPedido` e helpers finos de I/O (`autorizarPedido`, `filtrarPedidoParaResposta`, `podeAcessarPedidoDoPagamento`, `limparCookiesPedidoLegado`, `registrarAlteracaoAdminPedido`). As rotas de `pedidos.routes.ts` e `pagamentos.routes.ts` passam a usar `authMiddleware` e esse módulo; `compradorId` só nasce na criação do pedido. O frontend deixa de ler cookie e só carrega pedido com usuário autenticado, dentro da tela de carregamento atual. Não há migration.

**Tech Stack:** Fastify 5 + TypeScript + Prisma 5.22 (PostgreSQL 16 no perfil Docker de teste, com RLS e role de runtime `cp_api_v1`), Vitest; Next.js 16 / React 19 / Tailwind 4 no frontend.

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Cookie de visitante do pedido - Spec.md` ([[Conta Passos - Cookie de visitante do pedido - Spec]]), aprovada pelo usuário em 15/11/2026, com DN1 a DN6.

**Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (abaixo, "raiz"). Caminhos relativos à raiz. Linhas conferidas no commit `de5b690`; elas são aproximadas: localize sempre pelo trecho "Antes".

---

## Regras para quem executa

- **Sem commits.** Cada tarefa termina com o checkpoint de diff e a varredura de segredo. Quem commita é o usuário.
- **Nunca produção.** Não conectar ao Neon (produção ou réplica), não ler nem imprimir `BackEnd/.env.main` nem valores de variáveis de produção, não rodar `prisma migrate`, `db push` ou `reset` contra nada além do perfil Docker de teste.
- **Docker só pelos scripts do perfil isolado** (`npm run test:docker:*`, projeto `-p contapassos-test`) ou pelo comando de integração de um arquivo da tabela abaixo. **Nunca rodar `docker compose ... down` sem `-p contapassos-test`**: sem o projeto, o `down` derruba o banco, os Redis e o pgAdmin do dev.
- **Não há migration nesta funcionalidade.** Se alguma tarefa parecer exigir tabela ou coluna nova, pare e devolva ao Arquiteto. (Regra do projeto: tabela nova depois de `20261114121000_rls_deny_by_default` exige `ENABLE ROW LEVEL SECURITY` e a política `contapassos_app_acesso` na própria migration.)
- **`autorizarPedido` é a primeira instrução** de cada handler de pedido, logo depois de ler `request.params`, antes de validar corpo, flags de ambiente ou qualquer consulta.
- **TDD:** escreva o teste, rode e veja falhar pelo motivo indicado, implemente, rode e veja passar. Se um Expected divergir, pare e reporte; não ajuste o teste para passar.
- **Frontend:** não mudar visual, textos, ordem nem o momento do `AuthGate` (DN4). Texto de interface sem travessão.
- **Arquivos temporários** (saídas de lint, logs) vão para a pasta scratchpad informada na delegação, nunca para o repositório.
- Execute as etapas na ordem. Cada etapa termina com revisão do Revisor antes da seguinte.

### Checkpoint (fim de cada tarefa)

```bash
cd /c/Users/pedro/Documents/GitHub/ContaPassos
git status --short
git diff --stat
{ git diff; git ls-files --others --exclude-standard -z | xargs -0 cat 2>/dev/null; } \
  | grep -nEi "(senha|password|secret|api[_-]?key|token)[A-Za-z_]*[\"' ]*[:=][ ]*[\"'][A-Za-z0-9_/+=-]{12,}" \
  || echo sem-segredo-no-diff
```

Na primeira execução (início da Task 1.1), salve a saída desses comandos na pasta scratchpad como linha de base: o repositório já tem alterações não commitadas da funcionalidade de RLS.
Expected em cada checkpoint: em relação à linha de base, só aparecem os arquivos da tarefa, e não surge nenhuma ocorrência nova na varredura (o ideal é a última linha ser `sem-segredo-no-diff`). Ocorrência nova: pare e reporte.

## Comandos de teste (referência)

| O quê | Comando (diretório) | Esperado |
|---|---|---|
| Unitários do backend | `npm test` (BackEnd) | todos passam |
| Unitário de um arquivo | `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts` (BackEnd) | conforme a tarefa |
| Tipos do backend | `npx tsc --noEmit` (BackEnd) | sem erros |
| Subir o perfil de teste | `npm run test:docker:up && npm run test:docker:migrate` (BackEnd) | serviços saudáveis; migrations aplicadas |
| Integração de um arquivo | `docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts` (BackEnd) | conforme a tarefa |
| Integração completa | `npm run test:docker:integration` (BackEnd) | todos passam |
| Derrubar o perfil de teste | `npm run test:docker:down` (BackEnd) | só o projeto `contapassos-test` é removido |
| Tipos do frontend | `npx tsc --noEmit` (frontEnd) | sem erros |
| Lint dos arquivos do frontend | `npx eslint "src/app/eventos/[slug]/inscricao/page.tsx" "src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx"` (frontEnd) | sem erro novo em relação à linha de base da Task 4.1 |
| Build do frontend | `npm run build` (frontEnd) | build concluído |

O comando "Integração de um arquivo" é abreviado abaixo como **INTEGRACAO_PEDIDO**. Ele sobe as dependências do perfil de teste (banco com RLS, Redis, mock do Mercado Pago) e roda só o arquivo indicado.

## File Structure

**Criar**
| Arquivo | Responsabilidade |
|---|---|
| `BackEnd/src/modules/pedidos/pedido-acesso.ts` | Regra única de acesso a pedido (pura) e helpers de I/O: autorização das rotas, filtro da resposta, acesso a pagamento de pedido, limpeza do cookie legado e registro de auditoria de admin |
| `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts` | Matriz de 25 casos da regra e testes dos helpers sem banco |
| `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts` | Fixtures de banco e `inject` autenticado para a integração (não é arquivo de teste) |
| `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts` | Integração HTTP das rotas de pedido, pagamento, cortesia e guest com banco real |

**Modificar**
| Arquivo | Mudança |
|---|---|
| `BackEnd/src/modules/pedidos/pedidos.routes.ts` | `authMiddleware` e `autorizarPedido` em todas as rotas do atleta; `/iniciar` e `/retomar` sem cookie; hook do cookie legado; remoção das gravações de `compradorId`; auditoria de admin; remoção dos helpers antigos |
| `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` | `authMiddleware` nas quatro rotas do atleta; `podeAcessarPagamento` delega ao módulo; `GET /:id` sem cópia da regra |
| `BackEnd/src/services/checkout-cortesia.service.ts` | Checagem de comprador sem aceitar pedido sem comprador; `updateMany` sem `compradorId` |
| `BackEnd/src/app.ts` | Deixa de registrar `inscricoesGuestRoutes` |
| `BackEnd/src/services/http-rate-limit.service.ts` | Remove a política `guestRegistration` |
| `frontEnd/src/app/eventos/[slug]/inscricao/page.tsx` | Sem cookie; pedido da URL só com usuário e dentro da tela de carregamento; retomada só sem pedido da URL; guarda em `iniciarPedido` |
| `frontEnd/src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx` | `redirect` do Google e da recuperação com a query (`?pedidoId=`) |
| `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` (Etapa 4b) | 409 para pagamento avulso de inscrição de pedido (D10) |
| `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` | `pedidoDeOutroComprador` em `/minhas` e `GET /:id`; pagamento do pedido só ao comprador, e ao admin no detalhe (D11, D12) |
| `BackEnd/src/services/inscricoes-cache.service.ts` | Chave `v5` |
| `frontEnd/src/types/atleta.ts`, `frontEnd/src/app/atleta/inscricoes/page.tsx`, `frontEnd/src/app/atleta/inscricoes/[id]/page.tsx`, `frontEnd/src/components/atleta/Dashboard.tsx` | Link de pagar só do comprador; nada de pagamento para quem não é o comprador (DN7) |

Criar também (Etapa 4b): `frontEnd/src/lib/pagamento-inscricao.ts`, regra de qual ação de pagamento mostrar para inscrição de pedido (DN7).

**Apagar**
| Arquivo | Motivo |
|---|---|
| `BackEnd/src/modules/inscricoes/inscricoes-guest.routes.ts` | Inscrição sem conta contraria DN1; sem chamador no frontend (Spec 4.8) |

## Etapas

| Etapa | Tarefas | Resultado |
|---|---|---|
| 1. Regra única | 1.1, 1.2 | `pedido-acesso.ts` completo e testado sem banco |
| 2. Rotas de pedido | 2.1 a 2.6 | todas as rotas de pedido com login e regra única; DN5 e DN6 |
| 3. Pagamentos, guest e varreduras | 3.1 a 3.4 | pagamentos com login; rotas guest removidas; suítes completas; níveis de acesso ao pagamento e resposta mínima ao titular |
| 4. Frontend | 4.1 a 4.3 | página sem cookie, UX igual; build |
| 4b. Pagamento de inscrição de pedido | 4.4, 4.5 | avulso recusa inscrição de pedido; área do atleta mostra o link de pagar só ao comprador; pagamento do pedido só ao comprador (DN7, D10 a D12) |
| 5. Verificação manual e deploy | 5.1 (usuário), 5.2 (não executada pelo Implementador) | roteiro no navegador e checklist de produção |

---

## Etapa 1: Regra única

### Task 1.1: Regra pura `avaliarAcessoPedido`

**Files:**
- Create: `BackEnd/src/modules/pedidos/pedido-acesso.ts`
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts`

- [x] **Step 1: Escrever o teste da matriz (Spec 4.3, 25 casos)**

Criar `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  avaliarAcessoPedido,
  type AcaoPedido,
  type ContextoAcessoPedido,
  type InscricaoAcesso,
  type UsuarioAcesso,
} from '../pedido-acesso.js';

const C: UsuarioAcesso = { id: 'u-comprador', tipo: 'ATLETA' };
const T: UsuarioAcesso = { id: 'u-titular', tipo: 'ATLETA' };
const X: UsuarioAcesso = { id: 'u-outro', tipo: 'ATLETA' };
const ADMIN: UsuarioAcesso = { id: 'u-admin', tipo: 'ADMIN' };

const semTitular: InscricaoAcesso = { id: 'i-sem-conta', usuarioId: null };
const doTitular: InscricaoAcesso = { id: 'i-titular', usuarioId: T.id };
const transferida: InscricaoAcesso = { id: 'i-transferida', usuarioId: 'u-novo-dono' };

function contexto(
  compradorId: string | null,
  inscricoes: InscricaoAcesso[],
  usuario: UsuarioAcesso,
  acao: AcaoPedido,
  transferidas: string[] = [],
): ContextoAcessoPedido {
  return { pedido: { id: 'p-1', compradorId, inscricoes }, inscricoesTransferidas: new Set(transferidas), usuario, acao };
}

type Esperado =
  | { permitido: false }
  | { permitido: true; via: 'ADMIN' | 'COMPRADOR' | 'TITULAR'; inscricoesVisiveis: string[]; exigeAuditoriaAdmin: boolean };

const ok = (via: 'ADMIN' | 'COMPRADOR' | 'TITULAR', inscricoesVisiveis: string[], exigeAuditoriaAdmin = false): Esperado =>
  ({ permitido: true, via, inscricoesVisiveis, exigeAuditoriaAdmin });
const negado: Esperado = { permitido: false };

const casos: Array<[string, ContextoAcessoPedido, Esperado]> = [
  ['1 comprador lê as não transferidas', contexto(C.id, [semTitular, doTitular, transferida], C, 'LEITURA', [transferida.id]), ok('COMPRADOR', [semTitular.id, doTitular.id])],
  ['2 comprador com todas transferidas não lê', contexto(C.id, [transferida], C, 'LEITURA', [transferida.id]), negado],
  ['3 comprador lê pedido vazio', contexto(C.id, [], C, 'LEITURA'), ok('COMPRADOR', [])],
  ['4 titular lê só a dele', contexto(C.id, [semTitular, doTitular], T, 'LEITURA'), ok('TITULAR', [doTitular.id])],
  ['5 titular não altera (DN5)', contexto(C.id, [semTitular, doTitular], T, 'ALTERACAO'), negado],
  ['6 titular não inclui', contexto(C.id, [semTitular, doTitular], T, 'INCLUSAO_INSCRICAO'), negado],
  ['7 outro não lê', contexto(C.id, [semTitular], X, 'LEITURA'), negado],
  ['8 outro não altera', contexto(C.id, [semTitular], X, 'ALTERACAO'), negado],
  ['9 outro não inclui (A3)', contexto(C.id, [semTitular], X, 'INCLUSAO_INSCRICAO'), negado],
  ['10 ninguém inclui em pedido sem comprador (A2, A4)', contexto(null, [semTitular], X, 'INCLUSAO_INSCRICAO'), negado],
  ['11 outro não lê pedido sem comprador', contexto(null, [semTitular], X, 'LEITURA'), negado],
  ['12 titular lê pedido sem comprador', contexto(null, [doTitular], T, 'LEITURA'), ok('TITULAR', [doTitular.id])],
  ['13 titular não inclui em pedido sem comprador', contexto(null, [doTitular], T, 'INCLUSAO_INSCRICAO'), negado],
  ['14 admin lê tudo, sem auditoria', contexto(C.id, [semTitular, doTitular], ADMIN, 'LEITURA'), ok('ADMIN', [semTitular.id, doTitular.id])],
  ['15 admin não inclui (DN6)', contexto(C.id, [semTitular], ADMIN, 'INCLUSAO_INSCRICAO'), negado],
  ['16 comprador inclui', contexto(C.id, [semTitular], C, 'INCLUSAO_INSCRICAO'), ok('COMPRADOR', [semTitular.id])],
  ['17 comprador altera', contexto(C.id, [semTitular], C, 'ALTERACAO'), ok('COMPRADOR', [semTitular.id])],
  ['18 comprador com todas transferidas não altera', contexto(C.id, [transferida], C, 'ALTERACAO', [transferida.id]), negado],
  ['19 titular não altera pedido sem comprador', contexto(null, [doTitular], T, 'ALTERACAO'), negado],
  ['20 admin altera com auditoria (DN6)', contexto(C.id, [semTitular, doTitular], ADMIN, 'ALTERACAO'), ok('ADMIN', [semTitular.id, doTitular.id], true)],
  ['21 admin não faz ação exclusiva do comprador', contexto(C.id, [semTitular], ADMIN, 'EXCLUSIVA_COMPRADOR'), negado],
  ['22 admin no próprio pedido altera como comprador', contexto(ADMIN.id, [semTitular], ADMIN, 'ALTERACAO'), ok('COMPRADOR', [semTitular.id])],
  ['23 comprador faz ação exclusiva', contexto(C.id, [semTitular], C, 'EXCLUSIVA_COMPRADOR'), ok('COMPRADOR', [semTitular.id])],
  ['24 titular não faz ação exclusiva', contexto(C.id, [doTitular], T, 'EXCLUSIVA_COMPRADOR'), negado],
  ['25 admin altera pedido sem comprador com auditoria', contexto(null, [semTitular], ADMIN, 'ALTERACAO'), ok('ADMIN', [semTitular.id], true)],
];

describe('avaliarAcessoPedido (Spec 4.3)', () => {
  it.each(casos)('%s', (_nome, ctx, esperado) => {
    expect(avaliarAcessoPedido(ctx)).toEqual(esperado);
  });

  it('inscrição com usuarioId nulo nunca concede TITULAR', () => {
    expect(avaliarAcessoPedido(contexto(C.id, [semTitular], { id: 'qualquer', tipo: 'ATLETA' }, 'LEITURA'))).toEqual(negado);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: FAIL, com erro de resolução do import `../pedido-acesso.js` (o arquivo ainda não existe).

- [x] **Step 3: Implementar a regra pura**

Criar `BackEnd/src/modules/pedidos/pedido-acesso.ts`:

```ts
/**
 * Regra única de acesso a pedidos (Spec "Cookie de visitante do pedido", DN1 a DN6).
 * A posse do pedido é provada só pela sessão autenticada; nenhum cookie de pedido é credencial.
 * - COMPRADOR: lê, altera, faz as ações exclusivas e inclui inscrições.
 * - TITULAR (não comprador): só lê a própria inscrição (DN5).
 * - ADMIN (não comprador): lê tudo e altera com auditoria (DN6); não faz ações exclusivas nem inclui.
 */

export type AcaoPedido =
  | 'LEITURA'
  | 'ALTERACAO'            // remover inscrição, aplicar e remover cupom
  | 'EXCLUSIVA_COMPRADOR'  // checkout, opções de parcelamento, cortesia
  | 'INCLUSAO_INSCRICAO';  // incluir inscrição, para si ou para terceiro
export type ViaAcesso = 'ADMIN' | 'COMPRADOR' | 'TITULAR';

export interface UsuarioAcesso { id: string; tipo: string }
export interface InscricaoAcesso { id: string; usuarioId: string | null }

export interface ContextoAcessoPedido {
  pedido: { id: string; compradorId: string | null; inscricoes: InscricaoAcesso[] }; // inscrições ativas
  inscricoesTransferidas: ReadonlySet<string>;
  usuario: UsuarioAcesso;
  acao: AcaoPedido;
}

export interface DecisaoPermitida {
  permitido: true;
  via: ViaAcesso;
  inscricoesVisiveis: string[];
  exigeAuditoriaAdmin: boolean; // true só com via ADMIN e acao ALTERACAO
}
export type DecisaoAcessoPedido = DecisaoPermitida | { permitido: false };

const NEGADO: DecisaoAcessoPedido = { permitido: false };

function permitir(via: ViaAcesso, inscricoesVisiveis: string[], exigeAuditoriaAdmin = false): DecisaoPermitida {
  return { permitido: true, via, inscricoesVisiveis, exigeAuditoriaAdmin };
}

export function avaliarAcessoPedido(contexto: ContextoAcessoPedido): DecisaoAcessoPedido {
  const { pedido, inscricoesTransferidas, usuario, acao } = contexto;
  const ehComprador = pedido.compradorId !== null && pedido.compradorId === usuario.id;
  const visiveisComprador = pedido.inscricoes
    .filter((inscricao) => inscricao.usuarioId === usuario.id || !inscricoesTransferidas.has(inscricao.id))
    .map((inscricao) => inscricao.id);

  // A rota exige RASCUNHO para incluir; a condição de transferência não se aplica.
  if (acao === 'INCLUSAO_INSCRICAO') return ehComprador ? permitir('COMPRADOR', visiveisComprador) : NEGADO;

  // Condição de comprador de hoje (prepararPedidoParaResposta): pedido vazio ou com inscrição não transferida.
  const condicaoComprador = ehComprador
    && (pedido.inscricoes.length === 0 || pedido.inscricoes.some((inscricao) => !inscricoesTransferidas.has(inscricao.id)));
  if (condicaoComprador) return permitir('COMPRADOR', visiveisComprador);

  if (usuario.tipo === 'ADMIN') {
    const todas = pedido.inscricoes.map((inscricao) => inscricao.id);
    if (acao === 'LEITURA') return permitir('ADMIN', todas);
    if (acao === 'ALTERACAO') return permitir('ADMIN', todas, true);
    return NEGADO;
  }

  if (acao === 'LEITURA') {
    const proprias = pedido.inscricoes
      .filter((inscricao) => inscricao.usuarioId === usuario.id)
      .map((inscricao) => inscricao.id);
    if (proprias.length > 0) return permitir('TITULAR', proprias);
  }
  return NEGADO;
}
```

- [x] **Step 4: Rodar e ver passar**

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: PASS, 26 testes (25 da matriz e 1 do `usuarioId` nulo).

- [x] **Step 5: Tipos**

Run (BackEnd): `npx tsc --noEmit`
Expected: sem erros.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Antes do Step 1 desta tarefa, salve a linha de base (Regras, "Checkpoint"). Agora rode o bloco "Checkpoint". Expected: além da linha de base, só `BackEnd/src/modules/pedidos/pedido-acesso.ts` e `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts` novos; nenhuma ocorrência nova na varredura.

### Task 1.2: Helpers de I/O do módulo

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedido-acesso.ts`
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts`

`carregarContextoAcessoPedido`, `autorizarPedido` e `podeAcessarPedidoDoPagamento` dependem do banco e são cobertos pela integração da Etapa 2. Aqui entram os testes sem banco de `filtrarPedidoParaResposta`, `limparCookiesPedidoLegado` e `registrarAlteracaoAdminPedido`.

- [x] **Step 1: Acrescentar os testes dos helpers**

No topo de `pedido-acesso.test.ts`, trocar as duas primeiras linhas de import por:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  avaliarAcessoPedido,
  filtrarPedidoParaResposta,
  limparCookiesPedidoLegado,
  registrarAlteracaoAdminPedido,
  type AcaoPedido,
  type ContextoAcessoPedido,
  type DecisaoPermitida,
  type InscricaoAcesso,
  type UsuarioAcesso,
} from '../pedido-acesso.js';
```

(Remover o bloco de import antigo de `../pedido-acesso.js`, que fica substituído por este.) No fim do arquivo, acrescentar:

```ts
describe('filtrarPedidoParaResposta', () => {
  it('mantém só as inscrições visíveis e o resto do pedido', () => {
    const decisao: DecisaoPermitida = { permitido: true, via: 'TITULAR', inscricoesVisiveis: ['i-2'], exigeAuditoriaAdmin: false };
    const pedido = { id: 'p-1', status: 'RASCUNHO', inscricoes: [{ id: 'i-1', cpf: '111' }, { id: 'i-2', cpf: '222' }] };
    expect(filtrarPedidoParaResposta(pedido, decisao)).toEqual({ id: 'p-1', status: 'RASCUNHO', inscricoes: [{ id: 'i-2', cpf: '222' }] });
  });
});

describe('limparCookiesPedidoLegado', () => {
  it('expira todo cookie cp_pedido_* recebido, com Path=/, e ignora os demais', () => {
    const clearCookie = vi.fn();
    const request = { cookies: { cp_pedido_corrida: 'p-1', cp_pedido_outra: 'p-2', cp_access: 'sessao' } } as unknown as FastifyRequest;
    limparCookiesPedidoLegado(request, { clearCookie } as unknown as FastifyReply);
    expect(clearCookie.mock.calls).toEqual([
      ['cp_pedido_corrida', { path: '/' }],
      ['cp_pedido_outra', { path: '/' }],
    ]);
  });

  it('não falha sem cookies', () => {
    const clearCookie = vi.fn();
    limparCookiesPedidoLegado({} as FastifyRequest, { clearCookie } as unknown as FastifyReply);
    expect(clearCookie).not.toHaveBeenCalled();
  });
});

describe('registrarAlteracaoAdminPedido', () => {
  const request = {
    usuario: { id: 'u-admin', tipo: 'ADMIN' },
    ip: '10.0.0.1',
    headers: { 'user-agent': 'vitest' },
  } as unknown as FastifyRequest;

  it('grava LogAuditoria com admin, pedido, ação, antes e depois na transação recebida', async () => {
    const create = vi.fn().mockResolvedValue({});
    await registrarAlteracaoAdminPedido({ logAuditoria: { create } }, request, {
      pedidoId: 'p-1',
      tipo: 'DELETAR',
      descricao: 'Admin removeu a inscrição i-1 do pedido p-1',
      dadosAntes: { inscricaoId: 'i-1', statusInscricao: 'RESERVADA' },
      dadosDepois: { inscricaoId: 'i-1', statusInscricao: 'CANCELADA' },
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        usuarioId: 'u-admin',
        tipo: 'DELETAR',
        entidade: 'Pedido',
        entidadeId: 'p-1',
        descricao: 'Admin removeu a inscrição i-1 do pedido p-1',
        dadosAntes: { inscricaoId: 'i-1', statusInscricao: 'RESERVADA' },
        dadosDepois: { inscricaoId: 'i-1', statusInscricao: 'CANCELADA' },
        ipAddress: '10.0.0.1',
        userAgent: 'vitest',
      },
    });
  });

  it('propaga a falha da gravação, para a transação ser desfeita', async () => {
    const create = vi.fn().mockRejectedValue(new Error('falha no banco'));
    await expect(registrarAlteracaoAdminPedido({ logAuditoria: { create } }, request, {
      pedidoId: 'p-1', tipo: 'EDITAR', descricao: 'x', dadosAntes: {}, dadosDepois: {},
    })).rejects.toThrow('falha no banco');
  });

  it('recusa registrar sem usuário autenticado', async () => {
    const create = vi.fn();
    await expect(registrarAlteracaoAdminPedido({ logAuditoria: { create } }, { headers: {} } as FastifyRequest, {
      pedidoId: 'p-1', tipo: 'EDITAR', descricao: 'x', dadosAntes: {}, dadosDepois: {},
    })).rejects.toThrow('AUDITORIA_ADMIN_SEM_USUARIO');
    expect(create).not.toHaveBeenCalled();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: FAIL nos novos `describe` (`filtrarPedidoParaResposta`, `limparCookiesPedidoLegado` e `registrarAlteracaoAdminPedido` não são funções exportadas); os 26 testes da Task 1.1 continuam passando.

- [x] **Step 3: Implementar os helpers**

Em `BackEnd/src/modules/pedidos/pedido-acesso.ts`, acrescentar no topo do arquivo, antes do comentário de abertura:

```ts
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Prisma } from '@prisma/client';
import { dbPrimary } from '../../config/database.js';
import { logSecurityEvent } from '../../services/security.service.js';
```

E acrescentar no fim do arquivo:

```ts
// Mesmo padrão de reservation.service.ts e checkout-cortesia.service.ts: o client estendido do
// Prisma (dbPrimary e o tx de $transaction) não é atribuível a Prisma.TransactionClient.
type Tx = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const STATUS_INSCRICAO_FORA_DO_PEDIDO = ['CANCELADA', 'EXPIRADA', 'RESERVA_EXPIRADA'] as const;
const STATUS_TENTATIVA_EM_ANDAMENTO = ['PENDENTE', 'PROCESSANDO', 'AGUARDANDO_3DS', 'RETRY', 'RECONCILIACAO'] as const;
export const PREFIXO_COOKIE_PEDIDO_LEGADO = 'cp_pedido_';

export async function carregarContextoAcessoPedido(
  db: Tx,
  pedidoId: string,
  usuario: UsuarioAcesso,
  acao: AcaoPedido,
): Promise<ContextoAcessoPedido | null> {
  const pedido = await db.pedido.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      compradorId: true,
      inscricoes: {
        where: { status: { notIn: [...STATUS_INSCRICAO_FORA_DO_PEDIDO] } },
        select: { id: true, usuarioId: true },
      },
    },
  });
  if (!pedido) return null;
  const ids: string[] = pedido.inscricoes.map((inscricao: InscricaoAcesso) => inscricao.id);
  const transferencias: Array<{ inscricaoId: string }> = ids.length > 0
    ? await db.inscricaoTransferencia.findMany({ where: { inscricaoId: { in: ids } }, select: { inscricaoId: true } })
    : [];
  return {
    pedido: { id: pedido.id, compradorId: pedido.compradorId, inscricoes: pedido.inscricoes },
    inscricoesTransferidas: new Set(transferencias.map((transferencia) => transferencia.inscricaoId)),
    usuario,
    acao,
  };
}

/** Único ponto de entrada das rotas de pedido. Responde 401, 404, 403 ou 409 e devolve null nesses casos. */
export async function autorizarPedido(
  request: FastifyRequest,
  reply: FastifyReply,
  pedidoId: string,
  opcoes: { acao: AcaoPedido; bloquearSePagamentoEmAndamento: boolean },
): Promise<DecisaoPermitida | null> {
  const usuario = request.usuario;
  if (!usuario) {
    await reply.status(401).send({ error: 'Não autenticado', statusCode: 401, code: 'MISSING_ACCESS_TOKEN' });
    return null;
  }
  const db = dbPrimary();
  const contexto = await carregarContextoAcessoPedido(db, pedidoId, { id: usuario.id, tipo: usuario.tipo }, opcoes.acao);
  if (!contexto) {
    await reply.status(404).send({ error: 'Pedido não encontrado', statusCode: 404 });
    return null;
  }
  const decisao = avaliarAcessoPedido(contexto);
  if (!decisao.permitido) {
    logSecurityEvent({
      event: 'FORBIDDEN_ACCESS',
      ip: request.ip,
      userAgent: request.headers['user-agent'],
      userId: usuario.id,
      userTipo: usuario.tipo,
      route: request.url,
      details: { motivo: 'PEDIDO_ACESSO_NEGADO', pedidoId, acao: opcoes.acao },
    });
    await reply.status(403).send({ error: 'Acesso negado ao pedido', code: 'PEDIDO_ACESSO_NEGADO', statusCode: 403 });
    return null;
  }
  if (opcoes.bloquearSePagamentoEmAndamento) {
    const tentativa = await db.paymentAttempt.findFirst({
      where: { pedidoId, status: { in: [...STATUS_TENTATIVA_EM_ANDAMENTO] } },
      select: { pagamentoId: true },
    });
    if (tentativa) {
      await reply.status(409).send({
        error: 'Aguarde a conclusão do pagamento antes de alterar o pedido.',
        code: 'PAYMENT_IN_PROGRESS',
        pagamentoId: tentativa.pagamentoId,
        statusCode: 409,
      });
      return null;
    }
  }
  return decisao;
}

export function filtrarPedidoParaResposta<T extends { inscricoes?: Array<{ id: string }> | null }>(
  pedido: T,
  decisao: DecisaoPermitida,
): T {
  if (!Array.isArray(pedido.inscricoes)) return pedido;
  const visiveis = new Set(decisao.inscricoesVisiveis);
  return { ...pedido, inscricoes: pedido.inscricoes.filter((inscricao) => visiveis.has(inscricao.id)) } as T;
}

/** Acesso a pagamento de pedido = acesso de leitura ao pedido (Spec 4.4). */
export async function podeAcessarPedidoDoPagamento(db: Tx, usuario: UsuarioAcesso, pedidoId: string): Promise<boolean> {
  const contexto = await carregarContextoAcessoPedido(db, pedidoId, usuario, 'LEITURA');
  return contexto !== null && avaliarAcessoPedido(contexto).permitido;
}

/** DD3: o cookie antigo não vale mais; o servidor o expira quando o recebe. */
export function limparCookiesPedidoLegado(request: FastifyRequest, reply: FastifyReply): void {
  for (const nome of Object.keys(request.cookies ?? {})) {
    if (nome.startsWith(PREFIXO_COOKIE_PEDIDO_LEGADO)) reply.clearCookie(nome, { path: '/' });
  }
}

export interface AlteracaoAdminPedido {
  pedidoId: string;
  tipo: 'EDITAR' | 'DELETAR';
  descricao: string;
  dadosAntes: Prisma.InputJsonObject;  // só IDs, status e valores; nunca CPF, e-mail ou nome
  dadosDepois: Prisma.InputJsonObject;
}

/** DN6: chamado com o tx da própria alteração. Erro aqui desfaz a alteração. */
export async function registrarAlteracaoAdminPedido(tx: Tx, request: FastifyRequest, params: AlteracaoAdminPedido): Promise<void> {
  const usuario = request.usuario;
  if (!usuario) throw new Error('AUDITORIA_ADMIN_SEM_USUARIO');
  await tx.logAuditoria.create({
    data: {
      usuarioId: usuario.id,
      tipo: params.tipo,
      entidade: 'Pedido',
      entidadeId: params.pedidoId,
      descricao: params.descricao,
      dadosAntes: params.dadosAntes,
      dadosDepois: params.dadosDepois,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
    },
  });
}
```

- [x] **Step 4: Rodar e ver passar**

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: PASS, 32 testes (26 da Task 1.1 e 6 dos helpers).

- [x] **Step 5: Tipos e suíte unitária**

Run (BackEnd): `npx tsc --noEmit && npm test`
Expected: sem erros de tipo; todos os unitários passam.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base, só os dois arquivos da Task 1.1; nenhuma ocorrência nova na varredura.

**Fim da Etapa 1: revisão do Revisor antes da Etapa 2.**

---

## Etapa 2: Rotas de pedido

Todas as tarefas desta etapa usam o arquivo de integração `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`, que cresce a cada tarefa com um novo `describe`. Antes da primeira execução, suba o perfil de teste uma vez:

Run (BackEnd): `npm run test:docker:up && npm run test:docker:migrate`
Expected: `postgres-test`, `redis-test` e `mercadopago-mock-test` saudáveis; `migrate-test` conclui sem erro.

### Task 2.1: Fixtures de integração

**Files:**
- Create: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts`

O arquivo não termina em `.test.ts`, então nenhuma suíte o executa sozinho. Inscrições de fixture têm `kitId: null`, para a remoção não mexer em capacidade de kit (`reservationService.liberarVagaReservada` retorna cedo sem kit).

- [x] **Step 1: Criar as fixtures**

```ts
import { randomUUID } from 'node:crypto';
import type { InjectOptions } from 'light-my-request';
import { app } from '../../../app.js';
import { dbPrimary } from '../../../config/database.js';
import { env } from '../../../config/env.js';
import { generateAccessToken } from '../../../utils/jwt.js';

export const db = dbPrimary();

const runId = randomUUID().slice(0, 8);
let sequencia = 0;
const criados = { usuarios: [] as string[], eventos: [] as string[], cupons: [] as string[] };

export interface UsuarioTeste { id: string; tipo: string; cpf: string }
export interface EventoTeste { id: string; slug: string; categoriaId: string }
export type Metodo = 'GET' | 'POST' | 'DELETE';

function proximo(): number {
  sequencia += 1;
  return sequencia;
}

/** CPF de 11 dígitos, único por execução (não precisa ser válido: a fixture grava direto no banco). */
function gerarCpf(n: number): string {
  const base = parseInt(runId.slice(0, 6), 16) % 1_000_000;
  return `8${String(base).padStart(6, '0')}${String(n).padStart(4, '0')}`;
}

export async function criarUsuario(tipo: 'ATLETA' | 'ADMIN'): Promise<UsuarioTeste> {
  const n = proximo();
  const cpf = gerarCpf(n);
  const usuario = await db.usuario.create({
    data: { nome: `Acesso Pedido ${n}`, email: `acesso-pedido-${runId}-${n}@example.test`, tipo, cpf },
    select: { id: true, tipo: true },
  });
  criados.usuarios.push(usuario.id);
  return { id: usuario.id, tipo: usuario.tipo, cpf };
}

export async function criarEvento(criadoPorId: string): Promise<EventoTeste> {
  const n = proximo();
  const id = `pa_evt_${runId}_${n}`;
  const slug = `acesso-pedido-${runId}-${n}`;
  await db.evento.create({
    data: {
      id, criadoPorId, slug, titulo: 'Evento acesso ao pedido', descricao: 'Teste', regulamento: 'Teste',
      dataEvento: new Date('2027-06-01T10:00:00Z'), localNome: 'Local', endereco: 'Endereco',
      cidade: 'Brasilia', estado: 'DF', status: 'INSCRICOES_ABERTAS',
    },
  });
  const categoriaId = `pa_cat_${runId}_${n}`;
  await db.categoria.create({ data: { id: categoriaId, eventoId: id, nome: '5 km', distancia: '5 km' } });
  criados.eventos.push(id);
  return { id, slug, categoriaId };
}

export async function criarPedido(params: { eventoId: string; compradorId: string | null }): Promise<string> {
  const pedido = await db.pedido.create({
    data: {
      eventoId: params.eventoId,
      compradorId: params.compradorId,
      status: 'RASCUNHO',
      expiraEm: new Date(Date.now() + 15 * 60_000),
      valorBruto: 10000,
      valorFinal: 10000,
    },
    select: { id: true },
  });
  return pedido.id;
}

export async function criarInscricao(params: {
  pedidoId: string; evento: EventoTeste; usuarioId: string | null; cpf?: string;
}): Promise<string> {
  const n = proximo();
  const inscricao = await db.inscricao.create({
    data: {
      pedidoId: params.pedidoId,
      usuarioId: params.usuarioId,
      eventoId: params.evento.id,
      categoriaId: params.evento.categoriaId,
      kitId: null,
      nomeAtleta: `Atleta ${n}`,
      cpf: params.cpf ?? gerarCpf(5000 + n),
      email: `atleta-${runId}-${n}@example.test`,
      telefone: '61999999999',
      dataNascimento: new Date('1990-01-01'),
      sexo: 'NAO_INFORMAR',
      valorInscricao: 10000,
      valorFinal: 10000,
      status: 'RESERVADA',
      reservaExpiraEm: new Date(Date.now() + 15 * 60_000),
    },
    select: { id: true },
  });
  return inscricao.id;
}

```ts
export async function criarPagamentoDoPedido(pedidoId: string, status: 'PENDENTE' | 'APROVADO'): Promise<string> {
  const pagamento = await db.pagamento.create({
    data: { pedidoId, valor: 10000, valorLiquido: 10000, metodoPagamento: 'PIX', status },
    select: { id: true },
  });
  return pagamento.id;
}

export async function criarTentativaEmAndamento(pedidoId: string, pagamentoId: string): Promise<void> {
  const n = proximo();
  await db.paymentAttempt.create({
    data: {
      pagamentoId, pedidoId, status: 'PROCESSANDO', paymentMethodId: 'pix',
      clientIdempotencyKey: `pa-${runId}-${n}`, gatewayIdempotencyKey: `pa-gw-${runId}-${n}`,
      deadlineAt: new Date(Date.now() + 10 * 60_000),
    },
  });
}

export async function criarCupomPublico(eventoId: string): Promise<{ id: string; codigo: string }> {
  const codigo = `ADM${runId.toUpperCase()}${proximo()}`;
  const cupom = await db.cupom.create({
    data: {
      eventoId, codigo, tipo: 'PORCENTAGEM', valor: 10,
      dataInicio: new Date(Date.now() - 86_400_000), dataFim: new Date(Date.now() + 86_400_000),
    },
    select: { id: true, codigo: true },
  });
  criados.cupons.push(cupom.id);
  return cupom;
}

/** inject com Origin permitido; `usuario` vira o cookie de sessão; `cookiesExtras` simula cookie forjado. */
export async function chamar(
  method: Metodo,
  url: string,
  opcoes: { usuario?: UsuarioTeste; cookiesExtras?: string; payload?: unknown } = {},
) {
  const cookies = [
    opcoes.usuario ? `${env.COOKIE_NAME_ACCESS}=${generateAccessToken({ sub: opcoes.usuario.id, tipo: opcoes.usuario.tipo })}` : null,
    opcoes.cookiesExtras ?? null,
  ].filter(Boolean).join('; ');
  const response = await app.inject({
    method,
    url,
    headers: { origin: 'http://localhost:3000', ...(cookies ? { cookie: cookies } : {}) },
    payload: opcoes.payload as InjectOptions['payload'],
  });
  let body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try { body = response.json(); } catch { body = response.body; }
  return { status: response.statusCode, body, headers: response.headers };
}

export function cookiesDaResposta(headers: Record<string, unknown>): string[] {
  const valor = headers['set-cookie'];
  if (!valor) return [];
  return Array.isArray(valor) ? valor.map(String) : [String(valor)];
}

/** Retrato do pedido para provar "nenhum efeito no banco". */
export async function estadoDoPedido(pedidoId: string) {
  const pedido = await db.pedido.findUniqueOrThrow({
    where: { id: pedidoId },
    select: { compradorId: true, status: true, cupomId: true, valorFinal: true },
  });
  const inscricoesAtivas = await db.inscricao.count({ where: { pedidoId, status: { in: ['RESERVADA', 'PENDENTE_PAGAMENTO'] } } });
  return { ...pedido, inscricoesAtivas };
}

export async function limparFixtures(): Promise<void> {
  const pedidos = (await db.pedido.findMany({ where: { eventoId: { in: criados.eventos } }, select: { id: true } }))
    .map((pedido) => pedido.id);
  const etapas: Array<() => Promise<unknown>> = [
    () => db.logAuditoria.deleteMany({ where: { entidade: 'Pedido', entidadeId: { in: pedidos } } }),
    () => db.securityEvent.deleteMany({ where: { userId: { in: criados.usuarios } } }),
    () => db.paymentAttempt.deleteMany({ where: { pedidoId: { in: pedidos } } }),
    () => db.pagamento.deleteMany({ where: { pedidoId: { in: pedidos } } }),
    () => db.inscricao.deleteMany({ where: { eventoId: { in: criados.eventos } } }),
    () => db.pedido.deleteMany({ where: { id: { in: pedidos } } }),
    () => db.cupom.deleteMany({ where: { id: { in: criados.cupons } } }),
    () => db.categoria.deleteMany({ where: { eventoId: { in: criados.eventos } } }),
    () => db.evento.deleteMany({ where: { id: { in: criados.eventos } } }),
    () => db.usuario.deleteMany({ where: { id: { in: criados.usuarios } } }),
  ];
  // Limpeza não deve mascarar o resultado dos testes: cada etapa falha sozinha, em silêncio.
  for (const etapa of etapas) await etapa().catch(() => undefined);
}
```

- [x] **Step 2: Tipos**

Run (BackEnd): `npx tsc --noEmit`
Expected: sem erros. (Se o model de eventos de segurança não se chamar `securityEvent` no client, o erro de tipo aponta; ele é o usado por `BackEnd/src/services/security.service.ts`, `prisma.securityEvent.create`.)

- [x] **Step 3: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base, só `pedido-acesso.fixtures.ts` novo; nenhuma ocorrência nova na varredura.

### Task 2.2: `/iniciar`, `GET /:pedidoId`, `/retomar` e cookie legado

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (import ~10; `pedidosRoutes` ~770; `/iniciar` ~805-856; `/retomar` ~860-947; `GET /:pedidoId` ~951-998; constante `STATUS_INSCRICAO_RETOMAVEL` ~571-575)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

- [x] **Step 1: Criar o arquivo de integração com o primeiro bloco de testes**

Criar `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Permite simular falha no registro de auditoria (Task 2.5) sem tocar no banco.
const controle = vi.hoisted(() => ({ falharAuditoria: false }));
vi.mock('../pedido-acesso.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../pedido-acesso.js')>();
  return {
    ...original,
    registrarAlteracaoAdminPedido: async (...args: Parameters<typeof original.registrarAlteracaoAdminPedido>) => {
      if (controle.falharAuditoria) throw new Error('falha simulada no registro de auditoria');
      return original.registrarAlteracaoAdminPedido(...args);
    },
  };
});

import { app } from '../../../app.js';
import { disconnectDatabase } from '../../../config/database.js';
import {
  chamar, cookiesDaResposta, criarCupomPublico, criarEvento, criarInscricao, criarPagamentoDoPedido, criarPedido,
  criarTentativaEmAndamento, criarUsuario, db, estadoDoPedido, limparFixtures,
  type EventoTeste, type Metodo, type UsuarioTeste,
} from './pedido-acesso.fixtures.js';

let comprador: UsuarioTeste;
let titular: UsuarioTeste;
let outro: UsuarioTeste;
let admin: UsuarioTeste;
let evento: EventoTeste;

beforeAll(async () => {
  await app.ready();
  comprador = await criarUsuario('ATLETA');
  titular = await criarUsuario('ATLETA');
  outro = await criarUsuario('ATLETA');
  admin = await criarUsuario('ADMIN');
  evento = await criarEvento(admin.id);
});

afterAll(async () => {
  await limparFixtures();
  await app.close();
  await disconnectDatabase();
});

/** Pedido RASCUNHO do comprador com uma inscrição dele e uma do titular. */
async function pedidoDoCompradorComTitular() {
  const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: comprador.id });
  const inscricaoComprador = await criarInscricao({ pedidoId, evento, usuarioId: comprador.id });
  const inscricaoTitular = await criarInscricao({ pedidoId, evento, usuarioId: titular.id });
  return { pedidoId, inscricaoComprador, inscricaoTitular };
}

const cookieForjado = (pedidoId: string) => `cp_pedido_${evento.slug}=${pedidoId}`;
const idsDasInscricoes = (body: { inscricoes: Array<{ id: string }> }) => body.inscricoes.map((inscricao) => inscricao.id).sort();
const semDadosPessoais = (body: unknown) => expect(JSON.stringify(body)).not.toMatch(/cpf|email|nomeAtleta|pixQrCode|cartaoNome/i);

describe('criação, leitura, cookie legado e retomada (Task 2.2)', () => {
  it('POST /iniciar exige login e grava o comprador da sessão, sem cookie de pedido', async () => {
    const antes = await db.pedido.count({ where: { eventoId: evento.id } });
    const anonimo = await chamar('POST', '/api/pedidos/iniciar', { payload: { eventoId: evento.id } });
    expect(anonimo.status).toBe(401);
    expect(await db.pedido.count({ where: { eventoId: evento.id } })).toBe(antes);

    const logado = await chamar('POST', '/api/pedidos/iniciar', { usuario: comprador, payload: { eventoId: evento.id } });
    expect(logado.status).toBe(201);
    expect(logado.body).toEqual(expect.objectContaining({ pedidoId: expect.any(String), eventoSlug: evento.slug }));
    const criado = await db.pedido.findUniqueOrThrow({ where: { id: logado.body.pedidoId }, select: { compradorId: true } });
    expect(criado.compradorId).toBe(comprador.id);
    expect(cookiesDaResposta(logado.headers).filter((c) => c.startsWith('cp_pedido_') || c.startsWith('cp_visitante_'))).toEqual([]);
  });

  it('GET /:pedidoId: anônimo com cookie forjado recebe 401 sem dados', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const resposta = await chamar('GET', `/api/pedidos/${pedidoId}`, { cookiesExtras: cookieForjado(pedidoId) });
    expect(resposta.status).toBe(401);
    semDadosPessoais(resposta.body);
  });

  it('GET /:pedidoId: comprador vê tudo, titular só a dele, outro 403, admin tudo', async () => {
    const { pedidoId, inscricaoComprador, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const todas = [inscricaoComprador, inscricaoTitular].sort();

    const doComprador = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: comprador });
    expect(doComprador.status).toBe(200);
    expect(idsDasInscricoes(doComprador.body)).toEqual(todas);

    const doTitular = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: titular });
    expect(doTitular.status).toBe(200);
    expect(idsDasInscricoes(doTitular.body)).toEqual([inscricaoTitular]);

    const deOutro = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: outro, cookiesExtras: cookieForjado(pedidoId) });
    expect(deOutro.status).toBe(403);
    expect(deOutro.body).toEqual({ error: 'Acesso negado ao pedido', code: 'PEDIDO_ACESSO_NEGADO', statusCode: 403 });

    const doAdmin = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: admin });
    expect(doAdmin.status).toBe(200);
    expect(idsDasInscricoes(doAdmin.body)).toEqual(todas);
  });

  it('expira o cookie legado cp_pedido_* recebido', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const resposta = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: comprador, cookiesExtras: 'cp_pedido_abc=qualquer' });
    expect(resposta.status).toBe(200);
    const limpeza = cookiesDaResposta(resposta.headers).find((c) => c.startsWith('cp_pedido_abc='));
    expect(limpeza).toBeDefined();
    expect(limpeza).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(limpeza).toMatch(/Path=\//);
  });

  it('POST /retomar devolve só o pedido do comprador, inclusive vazio, e nunca grava cookie', async () => {
    const eventoRetomada = await criarEvento(admin.id);
    const vazio = await criarPedido({ eventoId: eventoRetomada.id, compradorId: comprador.id });
    const retomada = await chamar('POST', '/api/pedidos/retomar', { usuario: comprador, payload: { eventoId: eventoRetomada.id } });
    expect(retomada.status).toBe(200);
    expect(retomada.body).toEqual(expect.objectContaining({ encontrado: true, pedidoId: vazio }));
    expect(cookiesDaResposta(retomada.headers).filter((c) => c.startsWith('cp_pedido_'))).toEqual([]);

    // Pedido de outro comprador, achado só por CPF ou com o usuário só como titular: não volta (DN5).
    const eventoAlheio = await criarEvento(admin.id);
    const pedidoAlheio = await criarPedido({ eventoId: eventoAlheio.id, compradorId: outro.id });
    await criarInscricao({ pedidoId: pedidoAlheio, evento: eventoAlheio, usuarioId: null, cpf: titular.cpf });
    await criarInscricao({ pedidoId: pedidoAlheio, evento: eventoAlheio, usuarioId: titular.id });
    const alheia = await chamar('POST', '/api/pedidos/retomar', { usuario: titular, payload: { eventoId: eventoAlheio.id } });
    expect(alheia.status).toBe(200);
    expect(alheia.body).toEqual({ encontrado: false });
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL nos 5 testes: `/iniciar` anônimo responde 201 (esperado 401); GET anônimo com cookie forjado responde 200; o 403 do usuário sem relação não traz `code: "PEDIDO_ACESSO_NEGADO"`; não há `Set-Cookie` de limpeza do cookie legado; `/retomar` não acha o pedido vazio (`encontrado: false`).

- [x] **Step 3: Import e hook do cookie legado**

Em `BackEnd/src/modules/pedidos/pedidos.routes.ts`, logo depois da linha `import { optionalAuthMiddleware, authMiddleware } from '../../middlewares/auth.middleware.js';`, acrescentar:

```ts
import { autorizarPedido, filtrarPedidoParaResposta, limparCookiesPedidoLegado } from './pedido-acesso.js';
```

Antes:
```ts
export async function pedidosRoutes(app: FastifyInstance) {
  app.post('/:pedidoId/opcoes-parcelamento', {
```
Depois:
```ts
export async function pedidosRoutes(app: FastifyInstance) {
  // DD3: o cookie cp_pedido_{slug} não vale mais; toda rota de pedido o expira quando o recebe.
  app.addHook('onRequest', async (request, reply) => {
    limparCookiesPedidoLegado(request, reply);
  });

  app.post('/:pedidoId/opcoes-parcelamento', {
```

- [x] **Step 4: `/iniciar` com login e sem cookie**

Antes:
```ts
    '/iniciar',
    { preHandler: [optionalAuthMiddleware], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { eventoId } = z.object({ eventoId: z.string().min(1) }).parse(request.body);
      const usuarioId = (request as any).usuario?.id ?? null;
```
Depois:
```ts
    '/iniciar',
    { preHandler: [authMiddleware], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { eventoId } = z.object({ eventoId: z.string().min(1) }).parse(request.body);
      // DN1: o pedido sempre nasce vinculado ao usuário da sessão; nenhuma rota altera compradorId depois.
      const usuarioId = request.usuario!.id;
```

Antes (no mesmo handler, depois do `db.pedido.create`):
```ts
      // Definir cookie de ownership.
      // Nota de segurança: httpOnly: false (desvio intencional da spec original) permite que o
      // frontend leia o pedidoId via document.cookie para restaurar o carrinho após refresh.
      // CSRF é mitigado por SameSite=Lax. O risco XSS é aceito: o cookie é um ID opaco que
      // só é válido para acessar o próprio carrinho do usuário — sem privilegios elevados.
      const cookieName = nomeCookiePedido(pedido.evento.slug);
      reply.setCookie(cookieName, pedido.id, {
        httpOnly: false,
        secure: env.COOKIE_SECURE,
        sameSite: 'lax',
        path: '/',
        expires: expiraEm,
      });

      return reply.status(201).send({ pedidoId: pedido.id, expiraEm: pedido.expiraEm, eventoSlug: pedido.evento.slug });
```
Depois:
```ts
      return reply.status(201).send({ pedidoId: pedido.id, expiraEm: pedido.expiraEm, eventoSlug: pedido.evento.slug });
```

- [x] **Step 5: `/retomar` alinhado à regra e sem cookie**

Antes:
```ts
      const usuario = await db.usuario.findUnique({
        where: { id: usuarioId },
        select: { cpf: true },
      });
      const cpfUsuario = usuario?.cpf?.replace(/\D/g, '') || null;

```
Depois: remover essas linhas (o CPF não é mais usado na busca).

Antes:
```ts
      const orOwnership: any[] = [
        { compradorId: usuarioId },
        { inscricoes: { some: { usuarioId, status: { in: [...STATUS_INSCRICAO_RETOMAVEL] } } } },
        { inscricoes: { some: { usuarioPreVinculadoId: usuarioId, status: { in: [...STATUS_INSCRICAO_RETOMAVEL] } } } },
      ];
      if (cpfUsuario) {
        orOwnership.push({
          inscricoes: { some: { cpf: cpfUsuario, status: { in: [...STATUS_INSCRICAO_RETOMAVEL] } } },
        });
      }

      const pedido = await db.pedido.findFirst({
        where: {
          eventoId: evento.id,
          status: { in: ['RASCUNHO', 'AGUARDANDO_PAGAMENTO'] },
          expiraEm: { gt: new Date() },
          inscricoes: { some: { status: { in: [...STATUS_INSCRICAO_RETOMAVEL] } } },
          OR: orOwnership,
        },
```
Depois:
```ts
      // DN1/DN5: só o comprador continua a compra. Inclui o pedido vazio: sem o cookie antigo,
      // é esta busca que restaura o carrinho no refresh durante a escolha do kit.
      const pedido = await db.pedido.findFirst({
        where: {
          eventoId: evento.id,
          compradorId: usuarioId,
          status: { in: ['RASCUNHO', 'AGUARDANDO_PAGAMENTO'] },
          expiraEm: { gt: new Date() },
        },
```

Antes:
```ts
      reply.setCookie(nomeCookiePedido(evento.slug), pedido.id, {
        httpOnly: false,
        secure: env.COOKIE_SECURE,
        sameSite: 'lax',
        path: '/',
        ...(pedido.expiraEm ? { expires: pedido.expiraEm } : {}),
      });

      return reply.send({
```
Depois:
```ts
      return reply.send({
```

Remover a constante que ficou sem uso (hoje ~571-575):
```ts
const STATUS_INSCRICAO_RETOMAVEL = [
  'RESERVADA',
  'PENDENTE_PAGAMENTO',
  'AGUARDANDO_CONFIRMACAO',
] as const;

```
Antes de remover, confirme: `grep -n "STATUS_INSCRICAO_RETOMAVEL" src/modules/pedidos/pedidos.routes.ts` (BackEnd) deve mostrar só a declaração.

- [x] **Step 6: `GET /:pedidoId` com a regra única**

Antes:
```ts
  app.get(
    '/:pedidoId',
    { preHandler: [optionalAuthMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const usuarioId = (request as any).usuario?.id ?? null;
      const tipoUsuario = (request as any).usuario?.tipo ?? null;
      const db = dbPrimary();
```
Depois:
```ts
  app.get(
    '/:pedidoId',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const decisao = await autorizarPedido(request, reply, pedidoId, { acao: 'LEITURA', bloquearSePagamentoEmAndamento: false });
      if (!decisao) return;
      const db = dbPrimary();
```

Antes:
```ts
      const prepararRespostaPedido = async (pedidoBase: any) =>
        prepararPedidoParaResposta(db, pedidoBase, usuarioId, tipoUsuario);
      const acessoPedido = await prepararRespostaPedido(pedido);

      // Validar propriedade: cookie para guests, comprador/atleta para logados
      if (usuarioId) {
        if (!acessoPedido.permitido && pedido.compradorId !== null) {
          return reply.status(403).send({ error: 'Acesso negado', statusCode: 403 });
        }
        // Carrinho anonimo sem vinculo ao usuario ainda exige cookie.
        if (!acessoPedido.permitido && pedido.compradorId === null) {
          if (!await validarCookiePedido(request, reply, pedidoId)) return;
        }
      } else {
        // Guest: exigir cookie cp_pedido_{slug}
        if (!await validarCookiePedido(request, reply, pedidoId)) return;
      }
```
Depois:
```ts
      // Toda resposta deste handler passa pelo mesmo filtro da decisão (Spec 4.4).
      const prepararRespostaPedido = async (pedidoBase: any) =>
        ({ pedido: normalizarPedidoComPagamentoAtual(filtrarPedidoParaResposta(pedidoBase, decisao)) });
      const acessoPedido = await prepararRespostaPedido(pedido);
```
As três chamadas existentes a `prepararRespostaPedido` e o `return reply.send(acessoPedido.pedido);` do fim do handler não mudam.

- [x] **Step 7: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; PASS nos 5 testes do `describe` da Task 2.2.

- [x] **Step 8: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `pedidos.routes.ts` alterado e o arquivo de integração novo; nenhuma ocorrência nova na varredura.

### Task 2.3: Inclusão de inscrição (A2, A3, A4)

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (`adicionar-inscricao` ~1083-1110 e ~1441-1444; `adicionar-inscricao-terceiro` ~1536-1572 e ~1906-1907)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

Os testes mandam corpo vazio (`{}`). Com a autorização como primeira instrução, quem não tem direito recebe 403 antes da validação; o comprador passa da autorização e cai na validação do Zod (400). Assim o teste não depende de DNS de e-mail, kit nem capacidade.

- [x] **Step 1: Acrescentar o bloco de testes**

No fim de `pedido-acesso.integration.test.ts`:

```ts
describe('inclusão de inscrição (Task 2.3)', () => {
  const rotas = ['adicionar-inscricao', 'adicionar-inscricao-terceiro'] as const;

  it.each(rotas)('A2/A4: %s em pedido sem comprador é negado e não vincula ninguém', async (rota) => {
    const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: null });
    await criarInscricao({ pedidoId, evento, usuarioId: null });
    const antes = await estadoDoPedido(pedidoId);
    const resposta = await chamar('POST', `/api/pedidos/${pedidoId}/${rota}`, {
      usuario: outro, cookiesExtras: cookieForjado(pedidoId), payload: {},
    });
    expect(resposta.status).toBe(403);
    expect(resposta.body.code).toBe('PEDIDO_ACESSO_NEGADO');
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
    expect(antes.compradorId).toBeNull();
  });

  it.each(rotas)('A3: %s em pedido de outro comprador é negado', async (rota) => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    const resposta = await chamar('POST', `/api/pedidos/${pedidoId}/${rota}`, {
      usuario: outro, cookiesExtras: cookieForjado(pedidoId), payload: {},
    });
    expect(resposta.status).toBe(403);
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
  });

  it.each(rotas)('DN5/DN6: %s pelo titular ou pelo admin é negado', async (rota) => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    for (const usuario of [titular, admin]) {
      const resposta = await chamar('POST', `/api/pedidos/${pedidoId}/${rota}`, { usuario, payload: {} });
      expect(resposta.status).toBe(403);
    }
  });

  it.each(rotas)('comprador sem cookie passa da autorização em %s (corpo vazio cai no Zod: 400)', async (rota) => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const resposta = await chamar('POST', `/api/pedidos/${pedidoId}/${rota}`, { usuario: comprador, payload: {} });
    expect(resposta.status).toBe(400);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL nos testes A2/A4, A3 e DN5/DN6 das duas rotas (hoje o corpo é validado antes de qualquer checagem e a resposta é 400, não 403). O teste do comprador já passa (400). Os testes da Task 2.2 continuam passando.

- [x] **Step 3: `adicionar-inscricao` autoriza primeiro e não grava comprador**

Antes:
```ts
    '/:pedidoId/adicionar-inscricao',
    { preHandler: [optionalAuthMiddleware], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const body = adicionarInscricaoSchema.parse(request.body);
```
Depois:
```ts
    '/:pedidoId/adicionar-inscricao',
    { preHandler: [authMiddleware], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      // Só o comprador inclui inscrições (Spec 4.3; fecha A2 e A3).
      if (!await autorizarPedido(request, reply, pedidoId, { acao: 'INCLUSAO_INSCRICAO', bloquearSePagamentoEmAndamento: false })) return;
      const body = adicionarInscricaoSchema.parse(request.body);
```

Remover a checagem por cookie. O par de linhas abaixo aparece igual em `adicionar-inscricao` (~1105) e em `adicionar-inscricao-terceiro` (~1545), e só nessas duas rotas; remova as duas ocorrências (Edit com `replace_all`), junto com a linha em branco seguinte:

```ts
      // ── Validar ownership via cookie ──────────────────────────────────────
      if (!await validarCookiePedido(request, reply, pedidoId)) return;

```

Conferência: `grep -n "Validar ownership via cookie" src/modules/pedidos/pedidos.routes.ts` (BackEnd) não imprime nada.

Antes (na transação de `adicionar-inscricao`, ~1441):
```ts
          // Associar compradorId se usuário logado e pedido ainda não tem comprador
          if (usuarioId && !pedido.compradorId) {
            await tx.pedido.update({ where: { id: pedidoId }, data: { compradorId: usuarioId } });
          }

```
Depois: remover essas linhas (D3: `compradorId` só nasce em `/iniciar`).

- [x] **Step 4: `adicionar-inscricao-terceiro` autoriza primeiro e não grava comprador**

Antes:
```ts
    '/:pedidoId/adicionar-inscricao-terceiro',
    { preHandler: [authMiddleware], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const body = adicionarInscricaoTerceiroSchema.parse(request.body);
```
Depois:
```ts
    '/:pedidoId/adicionar-inscricao-terceiro',
    { preHandler: [authMiddleware], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      // Só o comprador inclui inscrições, inclusive para terceiros (Spec 4.3, DN2; fecha A4).
      if (!await autorizarPedido(request, reply, pedidoId, { acao: 'INCLUSAO_INSCRICAO', bloquearSePagamentoEmAndamento: false })) return;
      const body = adicionarInscricaoTerceiroSchema.parse(request.body);
```

Antes (coberto pela regra, ~1568):
```ts
      // ── Validar propriedade do pedido ─────────────────────────────────────
      if (pedido.compradorId !== null && pedido.compradorId !== usuarioId) {
        return reply.status(403).send({ error: 'Pedido pertence a outro usuário', statusCode: 403 });
      }

```
Depois: remover essas linhas.

Antes (na transação de `adicionar-inscricao-terceiro`, ~1906):
```ts
          // Sempre garantir compradorId = usuário logado
          await tx.pedido.update({ where: { id: pedidoId }, data: { compradorId: usuarioId } });

```
Depois: remover essas linhas.

- [x] **Step 5: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; PASS nos `describe` das Tasks 2.2 e 2.3 (13 testes).

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `pedidos.routes.ts` e o arquivo de integração alterados; nenhuma ocorrência nova na varredura.

### Task 2.4: Mutações do pedido e remoção dos helpers antigos

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (`opcoes-parcelamento` ~771; `DELETE /:pedidoId/inscricoes/:inscricaoId` ~1962; `POST` e `DELETE /:pedidoId/cupom` ~2054 e ~2125; seis rotas de cortesia ~2175-2288; `checkout` ~2290-2308; helpers ~349-487; import ~10)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

Ações por rota (Spec 4.4, com o desvio 2 da self-review): `ALTERACAO` em remover inscrição e cupom; `EXCLUSIVA_COMPRADOR` em opções de parcelamento, checkout e nas seis rotas de cortesia. O bloqueio de pagamento em andamento reproduz o de hoje: ligado nas mutações, desligado em `checkout`, `opcoes-parcelamento` e nos dois `GET` de cortesia.

- [x] **Step 1: Acrescentar o bloco de testes**

No fim de `pedido-acesso.integration.test.ts`:

```ts
type Chamada = [Metodo, string, unknown];

function alteracoes(pedidoId: string, inscricaoId: string): Chamada[] {
  return [
    ['DELETE', `/api/pedidos/${pedidoId}/inscricoes/${inscricaoId}`, undefined],
    ['POST', `/api/pedidos/${pedidoId}/cupom`, { codigo: 'NAOEXISTE' }],
    ['DELETE', `/api/pedidos/${pedidoId}/cupom`, undefined],
  ];
}

function exclusivasDoComprador(pedidoId: string, inscricaoId: string): Chamada[] {
  return [
    ['POST', `/api/pedidos/${pedidoId}/opcoes-parcelamento`, { mode: 'availability', schemaVersion: 2 }],
    ['POST', `/api/pedidos/${pedidoId}/cortesia/reconhecer`, { codigo: 'NAOEXISTE' }],
    ['GET', `/api/pedidos/${pedidoId}/cortesia/opcoes/${inscricaoId}`, undefined],
    ['POST', `/api/pedidos/${pedidoId}/cortesia`, { inscricaoId, codigo: 'NAOEXISTE' }],
    ['GET', `/api/pedidos/${pedidoId}/cortesia/${inscricaoId}/previa-remocao`, undefined],
    ['DELETE', `/api/pedidos/${pedidoId}/cortesia/${inscricaoId}`, { valorFinalEsperado: 0 }],
    ['POST', `/api/pedidos/${pedidoId}/finalizar-cortesia`, {}],
    ['POST', `/api/pedidos/${pedidoId}/checkout`, {}],
  ];
}

describe('mutações do pedido (Task 2.4)', () => {
  it('anônimo com cookie forjado recebe 401 em todas as rotas de pedido, sem dados e sem efeito', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    const chamadas: Chamada[] = [
      ['POST', '/api/pedidos/iniciar', { eventoId: evento.id }],
      ['POST', '/api/pedidos/retomar', { eventoId: evento.id }],
      ['GET', `/api/pedidos/${pedidoId}`, undefined],
      ['POST', `/api/pedidos/${pedidoId}/adicionar-inscricao`, {}],
      ['POST', `/api/pedidos/${pedidoId}/adicionar-inscricao-terceiro`, {}],
      ...alteracoes(pedidoId, inscricaoTitular),
      ...exclusivasDoComprador(pedidoId, inscricaoTitular),
    ];
    for (const [metodo, url, payload] of chamadas) {
      const resposta = await chamar(metodo, url, { cookiesExtras: cookieForjado(pedidoId), payload });
      expect({ url, status: resposta.status }).toEqual({ url, status: 401 });
      semDadosPessoais(resposta.body);
    }
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
  });

  it('usuário sem relação recebe 403 em alterações e ações exclusivas, sem efeito', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    for (const [metodo, url, payload] of [...alteracoes(pedidoId, inscricaoTitular), ...exclusivasDoComprador(pedidoId, inscricaoTitular)]) {
      const resposta = await chamar(metodo, url, { usuario: outro, cookiesExtras: cookieForjado(pedidoId), payload });
      expect({ url, status: resposta.status, code: resposta.body.code }).toEqual({ url, status: 403, code: 'PEDIDO_ACESSO_NEGADO' });
    }
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
  });

  it('titular não comprador só lê (DN5): 403 em todas as alterações, inclusive da própria inscrição', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    for (const [metodo, url, payload] of [...alteracoes(pedidoId, inscricaoTitular), ...exclusivasDoComprador(pedidoId, inscricaoTitular)]) {
      const resposta = await chamar(metodo, url, { usuario: titular, payload });
      expect({ url, status: resposta.status }).toEqual({ url, status: 403 });
    }
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
    const leitura = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: titular });
    expect(idsDasInscricoes(leitura.body)).toEqual([inscricaoTitular]);
  });

  it('admin não executa ações exclusivas do comprador (DN6)', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    for (const [metodo, url, payload] of exclusivasDoComprador(pedidoId, inscricaoTitular)) {
      const resposta = await chamar(metodo, url, { usuario: admin, payload });
      expect({ url, status: resposta.status }).toEqual({ url, status: 403 });
    }
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
  });

  it('pagamento em andamento bloqueia alteração, mas não o checkout (comportamento atual)', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    await criarTentativaEmAndamento(pedidoId, pagamentoId);
    const cupom = await chamar('DELETE', `/api/pedidos/${pedidoId}/cupom`, { usuario: comprador });
    expect(cupom.status).toBe(409);
    expect(cupom.body.code).toBe('PAYMENT_IN_PROGRESS');
    const checkout = await chamar('POST', `/api/pedidos/${pedidoId}/checkout`, { usuario: comprador, payload: {} });
    expect(checkout.status).toBe(400);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL em 4 testes novos: o anônimo recebe resposta diferente de 401 em `opcoes-parcelamento`, remoção de inscrição, cupom e `checkout` (o cookie forjado ainda vale); o usuário sem relação recebe 403 sem `code` ou 503 nas rotas de cortesia (a flag é checada antes do acesso); titular e admin ainda passam da autorização. O teste de pagamento em andamento já passa. Os 13 testes anteriores continuam passando.

Se aparecer 429 em alguma rota, é o limite por IP do `inject` (todas as chamadas saem de 127.0.0.1): não acrescente chamadas além das previstas e reporte.

- [x] **Step 3: `opcoes-parcelamento`**

Antes:
```ts
  app.post('/:pedidoId/opcoes-parcelamento', {
    preHandler: [optionalAuthMiddleware], config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.post('/:pedidoId/opcoes-parcelamento', {
    preHandler: [authMiddleware], config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: false })) return;
```

- [x] **Step 4: Remover inscrição do carrinho**

Antes:
```ts
    '/:pedidoId/inscricoes/:inscricaoId',
    { preHandler: [optionalAuthMiddleware] },
    async (request, reply) => {
      const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
      const db = dbPrimary();

      if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
    '/:pedidoId/inscricoes/:inscricaoId',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
      const decisao = await autorizarPedido(request, reply, pedidoId, { acao: 'ALTERACAO', bloquearSePagamentoEmAndamento: true });
      if (!decisao) return;
      const db = dbPrimary();
```
(`decisao` passa a ser usada na Task 2.5.)

- [x] **Step 5: Aplicar cupom**

Antes:
```ts
    '/:pedidoId/cupom',
    { preHandler: [optionalAuthMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const { codigo } = z.object({ codigo: z.string().trim().min(1) }).parse(request.body);
      const usuarioId = (request as any).usuario?.id ?? null;
      const db = dbPrimary();

      if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
    '/:pedidoId/cupom',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const decisao = await autorizarPedido(request, reply, pedidoId, { acao: 'ALTERACAO', bloquearSePagamentoEmAndamento: true });
      if (!decisao) return;
      const { codigo } = z.object({ codigo: z.string().trim().min(1) }).parse(request.body);
      const usuarioId = request.usuario!.id;
      const db = dbPrimary();
```

- [x] **Step 6: Remover cupom**

Antes:
```ts
    '/:pedidoId/cupom',
    { preHandler: [optionalAuthMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const db = dbPrimary();

      if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
    '/:pedidoId/cupom',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const decisao = await autorizarPedido(request, reply, pedidoId, { acao: 'ALTERACAO', bloquearSePagamentoEmAndamento: true });
      if (!decisao) return;
      const db = dbPrimary();
```

- [x] **Step 7: Rotas de cortesia (autorização antes da flag de ambiente)**

Antes:
```ts
  app.post('/:pedidoId/cortesia/reconhecer', { preHandler: [authMiddleware], config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.post('/:pedidoId/cortesia/reconhecer', { preHandler: [authMiddleware], config: { rateLimit: { max: 12, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: true })) return;
```

Antes:
```ts
  app.get('/:pedidoId/cortesia/opcoes/:inscricaoId', { preHandler: [authMiddleware] }, async (request, reply) => {
    if (env.CHECKOUT_CORTESIA_ENABLED !== 'true') return reply.status(503).send({ error: 'Cortesia no checkout temporariamente indisponível.', code: 'CORTESIA_CHECKOUT_DESATIVADA', statusCode: 503 });
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.get('/:pedidoId/cortesia/opcoes/:inscricaoId', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: false })) return;
    if (env.CHECKOUT_CORTESIA_ENABLED !== 'true') return reply.status(503).send({ error: 'Cortesia no checkout temporariamente indisponível.', code: 'CORTESIA_CHECKOUT_DESATIVADA', statusCode: 503 });
```

Antes:
```ts
  app.post('/:pedidoId/cortesia', { preHandler: [authMiddleware], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (env.CHECKOUT_CORTESIA_ENABLED !== 'true') return reply.status(503).send({ error: 'Cortesia no checkout temporariamente indisponível.', code: 'CORTESIA_CHECKOUT_DESATIVADA', statusCode: 503 });
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.post('/:pedidoId/cortesia', { preHandler: [authMiddleware], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: true })) return;
    if (env.CHECKOUT_CORTESIA_ENABLED !== 'true') return reply.status(503).send({ error: 'Cortesia no checkout temporariamente indisponível.', code: 'CORTESIA_CHECKOUT_DESATIVADA', statusCode: 503 });
```

Antes:
```ts
  app.get('/:pedidoId/cortesia/:inscricaoId/previa-remocao', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.get('/:pedidoId/cortesia/:inscricaoId/previa-remocao', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: false })) return;
```

Antes:
```ts
  app.delete('/:pedidoId/cortesia/:inscricaoId', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.delete('/:pedidoId/cortesia/:inscricaoId', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { pedidoId, inscricaoId } = request.params as { pedidoId: string; inscricaoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: true })) return;
```

Antes:
```ts
  app.post('/:pedidoId/finalizar-cortesia', { preHandler: [authMiddleware], config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;
```
Depois:
```ts
  app.post('/:pedidoId/finalizar-cortesia', { preHandler: [authMiddleware], config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { pedidoId } = request.params as { pedidoId: string };
    if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: true })) return;
```

- [x] **Step 8: Checkout**

Antes:
```ts
    '/:pedidoId/checkout',
    { preHandler: [optionalAuthMiddleware], config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      const body = checkoutSchema.parse(request.body);
```
Depois:
```ts
    '/:pedidoId/checkout',
    { preHandler: [authMiddleware], config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { pedidoId } = request.params as { pedidoId: string };
      // Aceites legais e pagamento em nome do comprador: só ele faz o checkout (DN6).
      if (!await autorizarPedido(request, reply, pedidoId, { acao: 'EXCLUSIVA_COMPRADOR', bloquearSePagamentoEmAndamento: false })) return;
      const body = checkoutSchema.parse(request.body);
```

Antes (no mesmo handler, ~2306):
```ts
      const db = dbPrimary();

      if (!await autorizarAcessoPedido(request, reply, pedidoId)) return;

      const asyncCardKey = body.metodoPagamento === 'CARTAO_CREDITO' && body.tokenCartao
```
Depois:
```ts
      const db = dbPrimary();

      const asyncCardKey = body.metodoPagamento === 'CARTAO_CREDITO' && body.tokenCartao
```

- [x] **Step 9: Remover os helpers antigos e o import sem uso**

Conferir que não há mais chamadas: `grep -nE "autorizarAcessoPedido\(|validarCookiePedido\(|prepararPedidoParaResposta\(|nomeCookiePedido\(" src/modules/pedidos/pedidos.routes.ts` (BackEnd) deve listar só linhas de dentro dos próprios helpers (as definições e as chamadas entre eles, hoje entre ~349 e ~487).

Apagar o bloco que começa na linha `/** Cookie name para o carrinho deste evento */` (inclusive) e termina logo antes da linha `function validarCPF(cpf: string): boolean {` (exclusive). Ele contém `nomeCookiePedido`, `validarCookiePedido`, `prepararPedidoParaResposta`, `autorizarAcessoPedido` e `autorizarAcessoPedidoInterno`, com seus comentários.

Antes:
```ts
import { optionalAuthMiddleware, authMiddleware } from '../../middlewares/auth.middleware.js';
```
Depois:
```ts
import { authMiddleware } from '../../middlewares/auth.middleware.js';
```

- [x] **Step 10: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo (em particular, nenhum uso restante de `optionalAuthMiddleware` em `pedidos.routes.ts`); PASS nos 18 testes das Tasks 2.2 a 2.4.

- [x] **Step 11: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `pedidos.routes.ts` e o arquivo de integração alterados; nenhuma ocorrência nova na varredura.

### Task 2.5: Auditoria das alterações de admin (DN6)

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (import ~10; transações de `DELETE /:pedidoId/inscricoes/:inscricaoId` ~1973, `POST /:pedidoId/cupom` ~2067 e `DELETE /:pedidoId/cupom` ~2136)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

Mecanismo: `LogAuditoria` existente, gravado por `registrarAlteracaoAdminPedido` com o `tx` da própria transação (Spec D8). Sem tabela nova.

- [x] **Step 1: Acrescentar o bloco de testes**

No fim de `pedido-acesso.integration.test.ts`:

```ts
describe('DN6: alteração por admin com auditoria (Task 2.5)', () => {
  const registrosDo = (pedidoId: string) => db.logAuditoria.findMany({ where: { entidade: 'Pedido', entidadeId: pedidoId } });

  it('admin remove inscrição e cupom de pedido alheio, com um LogAuditoria por ação', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const remocao = await chamar('DELETE', `/api/pedidos/${pedidoId}/inscricoes/${inscricaoTitular}`, { usuario: admin });
    expect(remocao.status).toBe(200);
    const inscricao = await db.inscricao.findUniqueOrThrow({ where: { id: inscricaoTitular }, select: { status: true } });
    expect(inscricao.status).toBe('CANCELADA');
    const semCupom = await chamar('DELETE', `/api/pedidos/${pedidoId}/cupom`, { usuario: admin });
    expect(semCupom.status).toBe(200);

    const registros = await registrosDo(pedidoId);
    expect(registros.map((registro) => registro.tipo).sort()).toEqual(['DELETAR', 'EDITAR']);
    for (const registro of registros) {
      expect(registro.usuarioId).toBe(admin.id);
      expect(registro.ipAddress).toBeTruthy();
      expect(registro.dadosAntes).toBeTruthy();
      expect(registro.dadosDepois).toBeTruthy();
      expect(JSON.stringify([registro.dadosAntes, registro.dadosDepois])).not.toMatch(/cpf|email|nomeAtleta/i);
    }
  });

  it('admin aplica cupom em pedido alheio, com auditoria', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const cupom = await criarCupomPublico(evento.id);
    const resposta = await chamar('POST', `/api/pedidos/${pedidoId}/cupom`, { usuario: admin, payload: { codigo: cupom.codigo } });
    expect(resposta.status).toBe(200);
    const registros = await registrosDo(pedidoId);
    expect(registros).toHaveLength(1);
    expect(registros[0]).toEqual(expect.objectContaining({ tipo: 'EDITAR', usuarioId: admin.id }));
    expect((registros[0].dadosDepois as { cupomId: string | null }).cupomId).toBe(cupom.id);
  });

  it('falha no registro de auditoria desfaz a alteração', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    const antes = await estadoDoPedido(pedidoId);
    controle.falharAuditoria = true;
    try {
      const resposta = await chamar('DELETE', `/api/pedidos/${pedidoId}/inscricoes/${inscricaoTitular}`, { usuario: admin });
      expect(resposta.status).toBe(500);
    } finally {
      controle.falharAuditoria = false;
    }
    expect(await estadoDoPedido(pedidoId)).toEqual(antes);
    expect(await registrosDo(pedidoId)).toHaveLength(0);
  });

  it('alterações do comprador, inclusive admin no próprio pedido, não geram auditoria', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    expect((await chamar('DELETE', `/api/pedidos/${pedidoId}/inscricoes/${inscricaoTitular}`, { usuario: comprador })).status).toBe(200);
    const pedidoDoAdmin = await criarPedido({ eventoId: evento.id, compradorId: admin.id });
    expect((await chamar('DELETE', `/api/pedidos/${pedidoDoAdmin}/cupom`, { usuario: admin })).status).toBe(200);
    expect(await registrosDo(pedidoId)).toHaveLength(0);
    expect(await registrosDo(pedidoDoAdmin)).toHaveLength(0);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL em 3 testes: o admin altera, mas nenhum `LogAuditoria` é gravado (registros vazios); com a falha simulada, a remoção conclui (200, inscrição `CANCELADA`). O teste do comprador já passa. Os 18 testes anteriores continuam passando.

- [x] **Step 3: Importar o helper**

Antes:
```ts
import { autorizarPedido, filtrarPedidoParaResposta, limparCookiesPedidoLegado } from './pedido-acesso.js';
```
Depois:
```ts
import {
  autorizarPedido,
  filtrarPedidoParaResposta,
  limparCookiesPedidoLegado,
  registrarAlteracaoAdminPedido,
} from './pedido-acesso.js';
```

- [x] **Step 4: Auditoria na remoção de inscrição**

Antes:
```ts
          const pedidoAtual = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { status: true } });
```
Depois:
```ts
          const pedidoAtual = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { status: true, valorFinal: true } });
```

Antes:
```ts
          await recalcularTotaisPedido(pedidoId, tx);
          return inscricao.eventoId;
```
Depois:
```ts
          await recalcularTotaisPedido(pedidoId, tx);
          if (decisao.exigeAuditoriaAdmin) {
            const depois = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { valorFinal: true } });
            await registrarAlteracaoAdminPedido(tx, request, {
              pedidoId,
              tipo: 'DELETAR',
              descricao: `Admin removeu a inscrição ${inscricaoId} do pedido ${pedidoId}`,
              dadosAntes: { inscricaoId, statusInscricao: inscricao.status, valorFinalPedido: pedidoAtual.valorFinal },
              dadosDepois: { inscricaoId, statusInscricao: 'CANCELADA', valorFinalPedido: depois?.valorFinal ?? null },
            });
          }
          return inscricao.eventoId;
```

- [x] **Step 5: Auditoria ao aplicar cupom**

Antes:
```ts
          await acquirePaymentSubjectTransactionLock(tx, 'pedido', pedidoId);
          const validacao = await validarCupomParaPedido({
```
Depois:
```ts
          await acquirePaymentSubjectTransactionLock(tx, 'pedido', pedidoId);
          const antes = decisao.exigeAuditoriaAdmin
            ? await tx.pedido.findUnique({ where: { id: pedidoId }, select: { cupomId: true, valorDesconto: true, valorFinal: true } })
            : null;
          const validacao = await validarCupomParaPedido({
```

Antes:
```ts
          await tx.pedido.update({ where: { id: pedidoId }, data: { cupomId: validacao.cupom.id } });
          await recalcularTotaisPedido(pedidoId, tx);
          return validacao;
```
Depois:
```ts
          await tx.pedido.update({ where: { id: pedidoId }, data: { cupomId: validacao.cupom.id } });
          await recalcularTotaisPedido(pedidoId, tx);
          if (decisao.exigeAuditoriaAdmin) {
            const depois = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { cupomId: true, valorDesconto: true, valorFinal: true } });
            await registrarAlteracaoAdminPedido(tx, request, {
              pedidoId,
              tipo: 'EDITAR',
              descricao: `Admin aplicou o cupom ${validacao.cupom.id} no pedido ${pedidoId}`,
              dadosAntes: { cupomId: antes?.cupomId ?? null, valorDesconto: antes?.valorDesconto ?? null, valorFinal: antes?.valorFinal ?? null },
              dadosDepois: { cupomId: depois?.cupomId ?? null, valorDesconto: depois?.valorDesconto ?? null, valorFinal: depois?.valorFinal ?? null },
            });
          }
          return validacao;
```

- [x] **Step 6: Auditoria ao remover cupom**

Antes:
```ts
          const atual = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { compradorId: true, status: true, eventoId: true } });
```
Depois:
```ts
          const atual = await tx.pedido.findUnique({
            where: { id: pedidoId },
            select: { compradorId: true, status: true, eventoId: true, cupomId: true, valorDesconto: true, valorFinal: true },
          });
```

Antes:
```ts
          await tx.pedido.update({ where: { id: pedidoId }, data: { cupomId: null } });
          await recalcularTotaisPedido(pedidoId, tx);
          return atual;
```
Depois:
```ts
          await tx.pedido.update({ where: { id: pedidoId }, data: { cupomId: null } });
          await recalcularTotaisPedido(pedidoId, tx);
          if (decisao.exigeAuditoriaAdmin) {
            const depois = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { cupomId: true, valorDesconto: true, valorFinal: true } });
            await registrarAlteracaoAdminPedido(tx, request, {
              pedidoId,
              tipo: 'EDITAR',
              descricao: `Admin removeu o cupom do pedido ${pedidoId}`,
              dadosAntes: { cupomId: atual.cupomId, valorDesconto: atual.valorDesconto, valorFinal: atual.valorFinal },
              dadosDepois: { cupomId: depois?.cupomId ?? null, valorDesconto: depois?.valorDesconto ?? null, valorFinal: depois?.valorFinal ?? null },
            });
          }
          return atual;
```

- [x] **Step 7: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; PASS nos 22 testes das Tasks 2.2 a 2.5. No teste da falha simulada, o log do Fastify mostra o erro `falha simulada no registro de auditoria` (esperado).

- [x] **Step 8: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `pedidos.routes.ts` e o arquivo de integração alterados; nenhuma ocorrência nova na varredura.

### Task 2.6: Serviços de cortesia exigem o comprador

**Files:**
- Modify: `BackEnd/src/services/checkout-cortesia.service.ts` (~78, ~150, ~362)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

Hoje `carregarPedidoMutavel` e `opcoesCortesiaCheckout` aceitam pedido **sem** comprador, e `finalizarPedidoCortesiaGratuita` grava `compradorId` no `updateMany`. A rota já barra isso desde a Task 2.4; aqui o serviço fica coerente com a regra e deixa de gravar `compradorId`.

- [x] **Step 1: Acrescentar o import e o bloco de testes**

No bloco de imports de `pedido-acesso.integration.test.ts`, depois do import de `../../../config/database.js`, acrescentar:

```ts
import { opcoesCortesiaCheckout, removerCortesiaCheckout } from '../../../services/checkout-cortesia.service.js';
```

No fim do arquivo:

```ts
describe('serviços de cortesia exigem o comprador (Task 2.6)', () => {
  it('pedido sem comprador: rota e serviço negam, e compradorId continua nulo', async () => {
    const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: null });
    const inscricaoId = await criarInscricao({ pedidoId, evento, usuarioId: outro.id });

    const rota = await chamar('POST', `/api/pedidos/${pedidoId}/finalizar-cortesia`, { usuario: outro, payload: {} });
    expect(rota.status).toBe(403);
    await expect(opcoesCortesiaCheckout(pedidoId, inscricaoId, outro.id))
      .rejects.toMatchObject({ statusCode: 403, code: 'PEDIDO_SEM_ACESSO' });
    await expect(removerCortesiaCheckout({ pedidoId, inscricaoId, usuarioId: outro.id, previa: true }))
      .rejects.toMatchObject({ statusCode: 403, code: 'PEDIDO_SEM_ACESSO' });

    const pedido = await db.pedido.findUniqueOrThrow({ where: { id: pedidoId }, select: { compradorId: true } });
    expect(pedido.compradorId).toBeNull();
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL no teste novo: a rota responde 403, mas os serviços seguem adiante e falham com outro código (por exemplo `PEDIDO_EXPIRADO`, inscrição única ou cortesia inexistente), não `PEDIDO_SEM_ACESSO`. Os 22 testes anteriores continuam passando.

- [x] **Step 3: Alinhar as checagens e remover a gravação**

Em `BackEnd/src/services/checkout-cortesia.service.ts`:

Antes (em `carregarPedidoMutavel`, ~78):
```ts
  if (!pedido || (pedido.compradorId && pedido.compradorId !== usuarioId)) {
```
Depois:
```ts
  // Spec 4.3: só o comprador altera o pedido; pedido sem comprador não pertence a ninguém.
  if (!pedido || pedido.compradorId !== usuarioId) {
```

Antes (em `opcoesCortesiaCheckout`, ~150):
```ts
  if (!pedido || (pedido.compradorId && pedido.compradorId !== usuarioId)) throw erro('Pedido não encontrado.', 'PEDIDO_SEM_ACESSO', 403);
```
Depois:
```ts
  if (!pedido || pedido.compradorId !== usuarioId) throw erro('Pedido não encontrado.', 'PEDIDO_SEM_ACESSO', 403);
```

Antes (em `finalizarPedidoCortesiaGratuita`, ~362):
```ts
      status: 'CONFIRMADO', compradorId: params.usuarioId, cupomId: null,
```
Depois:
```ts
      status: 'CONFIRMADO', cupomId: null,
```
(O `compradorId` já é o do usuário: `carregarPedidoMutavel` acabou de exigir isso. D3: nenhuma rota altera `compradorId` depois da criação.)

- [x] **Step 4: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit && npm test` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; unitários passam (incluindo `cortesia-manual.service.test.ts`); PASS nos 23 testes de integração das Tasks 2.2 a 2.6.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `checkout-cortesia.service.ts` e o arquivo de integração alterados nesta tarefa; nenhuma ocorrência nova na varredura.

**Fim da Etapa 2: revisão do Revisor antes da Etapa 3.**

---

## Etapa 3: Pagamentos, rotas guest e varreduras

### Task 3.1: Pagamentos do atleta com login e regra do pedido (A5, A7)

**Files:**
- Modify: `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` (import ~7; `podeAcessarPagamento` ~135-147; rotas ~1170, ~1196, ~1253 e ~1327-1377)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

- [x] **Step 1: Acrescentar o bloco de testes**

No fim de `pedido-acesso.integration.test.ts`:

```ts
describe('pagamentos do atleta (Task 3.1)', () => {
  it('leitura e status: comprador e titular leem; outro 403 WRONG_USER; anônimo 401', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    for (const url of [`/api/pagamentos/${pagamentoId}`, `/api/pagamentos/${pagamentoId}/status`]) {
      expect({ url, status: (await chamar('GET', url, { usuario: comprador })).status }).toEqual({ url, status: 200 });
      expect({ url, status: (await chamar('GET', url, { usuario: titular })).status }).toEqual({ url, status: 200 });
      const deOutro = await chamar('GET', url, { usuario: outro });
      expect({ url, status: deOutro.status, code: deOutro.body.code }).toEqual({ url, status: 403, code: 'WRONG_USER' });
      const anonimo = await chamar('GET', url, { cookiesExtras: cookieForjado(pedidoId) });
      expect({ url, status: anonimo.status }).toEqual({ url, status: 401 });
      semDadosPessoais(anonimo.body);
    }
    for (const url of [`/api/pagamentos/${pagamentoId}/refresh-status`, `/api/pagamentos/${pagamentoId}/3ds-complete`]) {
      expect({ url, status: (await chamar('POST', url, { usuario: outro })).status }).toEqual({ url, status: 403 });
      expect({ url, status: (await chamar('POST', url, { cookiesExtras: cookieForjado(pedidoId) })).status }).toEqual({ url, status: 401 });
    }
  });

  it('A7: anônimo não lê nem dispara a confirmação de pagamento aprovado', async () => {
    const pedidoId = await criarPedido({ eventoId: evento.id, compradorId: comprador.id });
    await criarInscricao({ pedidoId, evento, usuarioId: comprador.id });
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'APROVADO');
    const resposta = await chamar('GET', `/api/pagamentos/${pagamentoId}`);
    expect(resposta.status).toBe(401);
    semDadosPessoais(resposta.body);
    const pedido = await db.pedido.findUniqueOrThrow({ where: { id: pedidoId }, select: { status: true } });
    expect(pedido.status).toBe('RASCUNHO');
  });
});
```

> Corrigido na Task 3.4 (D9): o titular deixa de ler `GET /api/pagamentos/:id` (403) e lê só `/status`, sem o desafio 3DS.

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL nos 2 testes novos: o anônimo com cookie forjado recebe 200 em `/status`; o anônimo recebe 200 em `GET /api/pagamentos/:id` (sem nenhuma checagem). Os 23 testes anteriores continuam passando.

- [x] **Step 3: Regra de acesso a pagamento**

Em `BackEnd/src/modules/pagamentos/pagamentos.routes.ts`, acrescentar depois dos imports existentes:

```ts
import { podeAcessarPedidoDoPagamento } from '../pedidos/pedido-acesso.js';
```

Antes:
```ts
function podeAcessarPagamento(request: any, pagamento: any): boolean {
  const usuario = request.usuario;
  if (usuario?.tipo === 'ADMIN') return true;
  if (usuario) {
    return pagamento.inscricao?.usuarioId === usuario.id
      || pagamento.trocaKit?.usuarioId === usuario.id
      || pagamento.pedido?.compradorId === usuario.id
      || pagamento.pedido?.inscricoes?.some((item: any) => item.usuarioId === usuario.id);
  }
  const pedido = pagamento.pedido;
  const slug = pedido?.evento?.slug;
  return Boolean(pedido?.id && slug && request.cookies?.[`cp_pedido_${slug}`] === pedido.id);
}
```
Depois:
```ts
/** Pagamento de pedido segue a regra única do pedido (leitura); inscrição avulsa e troca de kit, o dono. */
async function podeAcessarPagamento(request: any, pagamento: any): Promise<boolean> {
  const usuario = request.usuario;
  if (!usuario) return false;
  if (usuario.tipo === 'ADMIN') return true;
  if (pagamento.inscricao?.usuarioId === usuario.id || pagamento.trocaKit?.usuarioId === usuario.id) return true;
  if (pagamento.pedidoId) {
    return podeAcessarPedidoDoPagamento(dbPrimary(), { id: usuario.id, tipo: usuario.tipo }, pagamento.pedidoId);
  }
  return false;
}
```

- [x] **Step 4: Login nas quatro rotas e chamada assíncrona da regra**

Trocar o `preHandler` das quatro rotas:

| Antes | Depois |
|---|---|
| `app.get<{ Params: { id: string } }>('/:id/status', { preHandler: [optionalAuthMiddleware] }, async (request, reply) => {` | `app.get<{ Params: { id: string } }>('/:id/status', { preHandler: [authMiddleware] }, async (request, reply) => {` |
| `app.post<{ Params: { id: string } }>('/:id/refresh-status', { preHandler: [optionalAuthMiddleware] }, async (request, reply) => {` | `app.post<{ Params: { id: string } }>('/:id/refresh-status', { preHandler: [authMiddleware] }, async (request, reply) => {` |
| `app.post<{ Params: { id: string } }>('/:id/3ds-complete', { preHandler: [optionalAuthMiddleware] }, async (request, reply) => {` | `app.post<{ Params: { id: string } }>('/:id/3ds-complete', { preHandler: [authMiddleware] }, async (request, reply) => {` |
| `app.get<{ Params: { id: string } }>('/:id', { preHandler: [optionalAuthMiddleware] }, async (request, reply) => {` | `app.get<{ Params: { id: string } }>('/:id', { preHandler: [authMiddleware] }, async (request, reply) => {` |

Nas três chamadas existentes (em `/status`, `/refresh-status` e `/3ds-complete`), a função passa a ser assíncrona:

| Antes | Depois |
|---|---|
| `if (!podeAcessarPagamento(request, pagamento)) {` | `if (!(await podeAcessarPagamento(request, pagamento))) {` |
| `if (!podeAcessarPagamento(request, current)) {` | `if (!(await podeAcessarPagamento(request, current))) {` |

(A primeira linha aparece duas vezes, em `/status` e em `/3ds-complete`; troque as duas.)

Em `GET /:id`, remover a cópia da regra. Antes:
```ts
      const usuarioLogado = request.usuario;
      if (usuarioLogado && usuarioLogado.tipo !== 'ADMIN') {
        const pertenceAoUsuario =
          pagamento.inscricao?.usuarioId === usuarioLogado.id ||
          pagamento.trocaKit?.usuarioId === usuarioLogado.id ||
          pagamento.pedido?.compradorId === usuarioLogado.id ||
          pagamento.pedido?.inscricoes?.some((inscricao: { usuarioId: string | null }) => inscricao.usuarioId === usuarioLogado.id);

        if (!pertenceAoUsuario) {
          return reply.status(403).send({ error: 'Pagamento não pertence a este usuário', code: 'WRONG_USER', statusCode: 403 });
        }
      }
```
Depois:
```ts
      if (!(await podeAcessarPagamento(request, pagamento))) {
        return reply.status(403).send({ error: 'Pagamento não pertence a este usuário', code: 'WRONG_USER', statusCode: 403 });
      }
```

Por fim, tirar `optionalAuthMiddleware` do import, se não houver outro uso no arquivo:

Run (BackEnd): `grep -n "optionalAuthMiddleware" src/modules/pagamentos/pagamentos.routes.ts`
Expected: só a linha do import. Então, Antes:
```ts
import { authMiddleware, adminMiddleware, optionalAuthMiddleware } from '../../middlewares/auth.middleware.js';
```
Depois:
```ts
import { authMiddleware, adminMiddleware } from '../../middlewares/auth.middleware.js';
```

- [x] **Step 5: Rodar e ver passar**

Run (BackEnd): `npx tsc --noEmit && npm test` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; unitários passam; PASS nos 25 testes de integração das Tasks 2.2 a 3.1.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `pagamentos.routes.ts` e o arquivo de integração alterados nesta tarefa; nenhuma ocorrência nova na varredura.

### Task 3.2: Remover as rotas guest (D7)

**Files:**
- Delete: `BackEnd/src/modules/inscricoes/inscricoes-guest.routes.ts`
- Modify: `BackEnd/src/app.ts` (~44 e ~208), `BackEnd/src/services/http-rate-limit.service.ts` (~28 e ~102)
- Test: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`

A remoção no código não depende da contagem nos logs de produção; essa contagem é um portão do deploy (Task 5.2, item 2). Se o usuário encontrar chamadas, o deploy para até ele decidir.

- [x] **Step 1: Acrescentar o teste**

No fim de `pedido-acesso.integration.test.ts`:

```ts
describe('rotas guest removidas (Task 3.2)', () => {
  it.each(['/api/inscricoes/guest', '/api/inscricoes/guest/retry-pix'])('%s responde 404', async (url) => {
    const resposta = await chamar('POST', url, { payload: {} });
    expect(resposta.status).toBe(404);
  });
});
```

- [x] **Step 2: Rodar e ver falhar**

Run (BackEnd): **INTEGRACAO_PEDIDO**
Expected: FAIL nos 2 testes novos (a rota existe e responde 400 ao corpo vazio). Os 25 anteriores passam.

- [x] **Step 3: Conferir que o módulo não exporta nada usado em outro lugar**

Run (BackEnd): `grep -rn "inscricoes-guest" src --include=*.ts`
Expected: só `src/app.ts` (o import). Se aparecer outro arquivo, pare e reporte.

- [x] **Step 4: Remover**

Em `BackEnd/src/app.ts`, apagar as duas linhas:
```ts
import { inscricoesGuestRoutes } from './modules/inscricoes/inscricoes-guest.routes.js';
```
```ts
app.register(inscricoesGuestRoutes, { prefix: '/api/inscricoes' });
```

Apagar o arquivo `BackEnd/src/modules/inscricoes/inscricoes-guest.routes.ts`.

Em `BackEnd/src/services/http-rate-limit.service.ts`, apagar as duas linhas:
```ts
  guestRegistration: { max: 5, windowMs: 15 * 60_000, enabled: true, identity: 'event' },
```
```ts
  if (path.includes('/inscricoes/guest')) return policy('guestRegistration');
```

- [x] **Step 5: Rodar e ver passar**

Run (BackEnd): `grep -rn "guestRegistration\|inscricoes/guest\|inscricoesGuestRoutes" src --include=*.ts || echo ok-guest`
Expected: `ok-guest`.

Run (BackEnd): `npx tsc --noEmit && npm test` e depois **INTEGRACAO_PEDIDO**
Expected: sem erros de tipo; unitários passam (incluindo `http-rate-limit.service.test.ts`, que não cita a política guest); PASS nos 27 testes de integração.

- [x] **Step 6: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, `app.ts` e `http-rate-limit.service.ts` alterados, `inscricoes-guest.routes.ts` apagado e o arquivo de integração alterado; nenhuma ocorrência nova na varredura.

### Task 3.3: Varreduras e suítes completas do backend

**Files:** nenhum arquivo novo; só verificação (Spec 6.3, critérios 1 a 4, 8, 9 e 14).

- [x] **Step 1: Varreduras (fitness functions)**

Run (BackEnd), um comando por vez:

```bash
grep -n "optionalAuthMiddleware" src/modules/pedidos/pedidos.routes.ts || echo ok-pedidos-com-login
grep -nE "'/:id(/status|/refresh-status|/3ds-complete)?'.*optionalAuthMiddleware" src/modules/pagamentos/pagamentos.routes.ts || echo ok-pagamentos-com-login
grep -rn "cp_pedido_" src --include=*.ts | grep -v "pedido-acesso.ts" | grep -v "__tests__" || echo ok-cookie-backend
grep -rnE "validarCookiePedido|nomeCookiePedido|autorizarAcessoPedidoInterno|autorizarAcessoPedido\(|prepararPedidoParaResposta" src --include=*.ts || echo ok-helpers-removidos
grep -rnE "inscricoes-guest|inscricoesGuestRoutes" src --include=*.ts || echo ok-guest
```
Expected: as cinco linhas `ok-...`.

Gravação de `compradorId` em `update`, `updateMany` ou `upsert` de pedido em `src/modules` e `src/services` (critério 4; scripts de suporte em `src/scripts` ficam fora, Spec 4.4):

```bash
node -e 'const fs=require("fs"),path=require("path");const arquivos=[];function andar(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);if(fs.statSync(p).isDirectory()){if(f!=="__tests__")andar(p);}else if(p.endsWith(".ts"))arquivos.push(p);}};andar("src/modules");andar("src/services");let achou=0;for(const f of arquivos){const s=fs.readFileSync(f,"utf8");const re=/pedido\.(update|updateMany|upsert)\(\{([\s\S]*?)\}\);/g;let m;while((m=re.exec(s))){const dados=m[2].split("data:")[1]||"";if(/compradorId/.test(dados)){achou++;console.log(f+":"+s.slice(0,m.index).split("\n").length);}}}console.log(achou?"COMPRADOR-GRAVADO-EM-UPDATE":"ok-comprador-imutavel");'
```
Expected: `ok-comprador-imutavel`.

- [x] **Step 2: Suítes completas**

Run (BackEnd): `npx tsc --noEmit && npm test`
Expected: sem erros de tipo; todos os unitários passam.

Run (BackEnd): `npm run test:docker:integration`
Expected: todas as suítes de integração passam, incluindo `pedido-acesso.integration.test.ts` (27 testes; 32 depois da Task 3.4), `identity-flows`, `async-card-payment`, `lote-capacidade` e as de privilégios e RLS.

- [x] **Step 3: Derrubar o perfil de teste**

Run (BackEnd): `npm run test:docker:down`
Expected: só containers e rede do projeto `contapassos-test` removidos. `docker ps --format "{{.Names}}"` continua mostrando os containers do dev que estavam de pé antes (por exemplo `conta-passos-db`).

- [x] **Step 4: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: nenhum arquivo novo em relação à Task 3.2; nenhuma ocorrência nova na varredura.

### Task 3.4: Níveis de acesso ao pagamento e resposta mínima ao titular (D9, DN5)

Correção da revisão da Etapa 3. O 3DS é ação do pagador; o titular e o admin só leem. O titular recebe do pedido só a lista de permissão.

**Files:**
- Modify: `BackEnd/src/modules/pedidos/pedido-acesso.ts` (`filtrarPedidoParaResposta` ~164-171; `podeAcessarPedidoDoPagamento` ~173-177 vira `acessoAoPedidoDoPagamento`)
- Modify: `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` (import 8; `statusPagamentoPublico` 89-133; `podeAcessarPagamento` 135-146; usos em 1188-1191, 1214-1216, 1248, 1271-1273 e 1365-1367)
- Modify: `BackEnd/src/modules/pedidos/pedidos.routes.ts` (~2322, ramo `'guest'`)
- Modify: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.test.ts`, `pedido-acesso.fixtures.ts`, `pedido-acesso.integration.test.ts`

- [x] **Step 1: Fixtures**

Em `pedido-acesso.fixtures.ts`, `criarInscricao` aceita inscrição avulsa (sem pedido).

Antes:
```ts
export async function criarInscricao(params: {
  pedidoId: string; evento: EventoTeste; usuarioId: string | null; cpf?: string;
}): Promise<string> {
```
Depois:
```ts
export async function criarInscricao(params: {
  pedidoId: string | null; evento: EventoTeste; usuarioId: string | null; cpf?: string;
}): Promise<string> {
```

Acrescentar depois de `criarTentativaEmAndamento`:
```ts
/** Pagamento de cartão com tentativa aguardando o desafio 3DS, do pedido ou da inscrição avulsa. */
export async function criarPagamentoCartaoAguardando3ds(
  vinculo: { pedidoId?: string; inscricaoId?: string },
): Promise<{ pagamentoId: string; tentativaId: string }> {
  const n = proximo();
  const pagamento = await db.pagamento.create({
    data: { ...vinculo, valor: 10000, valorLiquido: 10000, metodoPagamento: 'CARTAO_CREDITO', status: 'PENDENTE' },
    select: { id: true },
  });
  const tentativa = await db.paymentAttempt.create({
    data: {
      pagamentoId: pagamento.id, ...vinculo, status: 'AGUARDANDO_3DS', paymentMethodId: 'visa',
      clientIdempotencyKey: `pa3ds-${runId}-${n}`, gatewayIdempotencyKey: `pa3ds-gw-${runId}-${n}`,
      deadlineAt: new Date(Date.now() + 10 * 60_000),
      externalResourceUrl: 'https://acs.example.test/challenge',
      creq: 'creq-de-teste',
      actionExpiresAt: new Date(Date.now() + 10 * 60_000),
    },
    select: { id: true },
  });
  return { pagamentoId: pagamento.id, tentativaId: tentativa.id };
}
```
`limparFixtures` não muda: pagamento e tentativa do pedido saem pelas etapas por `pedidoId`; os da inscrição avulsa saem em cascata ao apagar a inscrição (`Pagamento.inscricao` e `PaymentAttempt.pagamento` com `onDelete: Cascade`; `PaymentStatusEvent.pagamento` idem).

- [x] **Step 2: Testes unitários da resposta ao titular**

Em `pedido-acesso.test.ts`, dentro de `describe('filtrarPedidoParaResposta', ...)`, depois do teste existente (que continua valendo):
```ts
  it('titular recebe só os campos da lista de permissão (DN5)', () => {
    const decisao: DecisaoPermitida = { permitido: true, via: 'TITULAR', inscricoesVisiveis: ['i-2'], exigeAuditoriaAdmin: false };
    const criadoEm = new Date('2026-11-15T10:00:00Z');
    const pedido = {
      id: 'p-1', eventoId: 'e-1', status: 'RASCUNHO', expiraEm: null, criadoEm, compradorId: 'u-comprador',
      aceiteLegalIp: '203.0.113.7', aceiteLegalUserAgent: 'UA', metaClientIpAddress: '203.0.113.8', metaFbp: 'fb.1',
      valorFinal: 10000, cupom: { codigo: 'X' }, pagamentos: [{ id: 'pg-1', pixQrCode: 'QR' }],
      inscricoes: [{ id: 'i-1' }, { id: 'i-2' }],
    };
    expect(filtrarPedidoParaResposta(pedido, decisao)).toStrictEqual({
      id: 'p-1', eventoId: 'e-1', status: 'RASCUNHO', expiraEm: null, criadoEm, inscricoes: [{ id: 'i-2' }],
    });
  });

  it.each(['COMPRADOR', 'ADMIN'] as const)('%s recebe o pedido inteiro, com as inscrições visíveis', (via) => {
    const decisao: DecisaoPermitida = { permitido: true, via, inscricoesVisiveis: ['i-1'], exigeAuditoriaAdmin: false };
    const pedido = { id: 'p-1', aceiteLegalIp: '203.0.113.7', valorFinal: 10000, inscricoes: [{ id: 'i-1' }, { id: 'i-2' }] };
    expect(filtrarPedidoParaResposta(pedido, decisao)).toStrictEqual({ id: 'p-1', aceiteLegalIp: '203.0.113.7', valorFinal: 10000, inscricoes: [{ id: 'i-1' }] });
  });
```

- [x] **Step 3: Testes de integração**

Em `pedido-acesso.integration.test.ts`, no import das fixtures, acrescentar `criarPagamentoCartaoAguardando3ds`:

Antes:
```ts
  criarTentativaEmAndamento, criarUsuario, db, estadoDoPedido, limparFixtures,
```
Depois:
```ts
  criarPagamentoCartaoAguardando3ds, criarTentativaEmAndamento, criarUsuario, db, estadoDoPedido, limparFixtures,
```

No teste "leitura e status" da Task 3.1, o titular sai do laço de `GET /api/pagamentos/:id` (passa a ser coberto abaixo):

Antes:
```ts
  it('leitura e status: comprador e titular leem; outro 403 WRONG_USER; anônimo 401', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    for (const url of [`/api/pagamentos/${pagamentoId}`, `/api/pagamentos/${pagamentoId}/status`]) {
      expect({ url, status: (await chamar('GET', url, { usuario: comprador })).status }).toEqual({ url, status: 200 });
      expect({ url, status: (await chamar('GET', url, { usuario: titular })).status }).toEqual({ url, status: 200 });
```
Depois:
```ts
  it('leitura e status: comprador lê; titular lê o status; outro 403 WRONG_USER; anônimo 401', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    expect((await chamar('GET', `/api/pagamentos/${pagamentoId}/status`, { usuario: titular })).status).toBe(200);
    for (const url of [`/api/pagamentos/${pagamentoId}`, `/api/pagamentos/${pagamentoId}/status`]) {
      expect({ url, status: (await chamar('GET', url, { usuario: comprador })).status }).toEqual({ url, status: 200 });
```

Novo `describe`, depois de `describe('pagamentos do atleta (Task 3.1)', ...)`:
```ts
describe('níveis de acesso ao pagamento e resposta ao titular (Task 3.4)', () => {
  const tentativa = (id: string) => db.paymentAttempt.findUniqueOrThrow({ where: { id }, select: { status: true, threeDsCompletedAt: true } });
  const pendente3ds = { status: 'AGUARDANDO_3DS', threeDsCompletedAt: null };

  it('D9: só o comprador conclui o 3DS do pedido; titular e admin recebem 403 sem efeito', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const { pagamentoId, tentativaId } = await criarPagamentoCartaoAguardando3ds({ pedidoId });
    const url = `/api/pagamentos/${pagamentoId}/3ds-complete`;
    for (const usuario of [titular, admin]) {
      const resposta = await chamar('POST', url, { usuario });
      expect({ tipo: usuario.tipo, status: resposta.status, code: resposta.body.code }).toEqual({ tipo: usuario.tipo, status: 403, code: 'WRONG_USER' });
      expect(await tentativa(tentativaId)).toEqual(pendente3ds);
    }
    const doComprador = await chamar('POST', url, { usuario: comprador });
    expect(doComprador.status).toBe(202);
    expect((await tentativa(tentativaId)).status).toBe('RECONCILIACAO');
  });

  it('D9: /status entrega o desafio 3DS só ao comprador', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const { pagamentoId } = await criarPagamentoCartaoAguardando3ds({ pedidoId });
    const url = `/api/pagamentos/${pagamentoId}/status`;
    const doComprador = await chamar('GET', url, { usuario: comprador });
    expect(doComprador.status).toBe(200);
    expect(doComprador.body.action).toEqual(expect.objectContaining({ type: 'THREE_DS', url: 'https://acs.example.test/challenge' }));
    for (const usuario of [titular, admin]) {
      const resposta = await chamar('GET', url, { usuario });
      expect({ tipo: usuario.tipo, status: resposta.status, action: resposta.body.action }).toEqual({ tipo: usuario.tipo, status: 200, action: null });
      expect(JSON.stringify(resposta.body)).not.toMatch(/acs\.example\.test|creq-de-teste/);
    }
  });

  it('D9: GET /api/pagamentos/:id é do comprador e do admin; titular 403', async () => {
    const { pedidoId } = await pedidoDoCompradorComTitular();
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    const url = `/api/pagamentos/${pagamentoId}`;
    expect((await chamar('GET', url, { usuario: comprador })).status).toBe(200);
    expect((await chamar('GET', url, { usuario: admin })).status).toBe(200);
    const doTitular = await chamar('GET', url, { usuario: titular });
    expect({ status: doTitular.status, code: doTitular.body.code }).toEqual({ status: 403, code: 'WRONG_USER' });
    semDadosPessoais(doTitular.body);
  });

  it('D9: na inscrição avulsa, o dono conclui o 3DS; admin e outro recebem 403 sem efeito', async () => {
    const inscricaoId = await criarInscricao({ pedidoId: null, evento, usuarioId: outro.id });
    const { pagamentoId, tentativaId } = await criarPagamentoCartaoAguardando3ds({ inscricaoId });
    const url = `/api/pagamentos/${pagamentoId}/3ds-complete`;
    for (const usuario of [admin, titular]) {
      expect({ tipo: usuario.tipo, status: (await chamar('POST', url, { usuario })).status }).toEqual({ tipo: usuario.tipo, status: 403 });
      expect(await tentativa(tentativaId)).toEqual(pendente3ds);
    }
    expect((await chamar('POST', url, { usuario: outro })).status).toBe(202);
    expect((await tentativa(tentativaId)).status).toBe('RECONCILIACAO');
  });

  it('DN5: GET /api/pedidos/:id do titular traz só a lista de permissão; o do comprador traz tudo', async () => {
    const { pedidoId, inscricaoTitular } = await pedidoDoCompradorComTitular();
    await db.pedido.update({
      where: { id: pedidoId },
      data: {
        aceiteLegalIp: '203.0.113.7', aceiteLegalUserAgent: 'UA-DO-COMPRADOR',
        metaClientIpAddress: '203.0.113.8', metaClientUserAgent: 'UA-DO-COMPRADOR', metaFbp: 'fb.1.teste', metaFbc: 'fb.1.clique',
      },
    });
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    await db.pagamento.update({ where: { id: pagamentoId }, data: { pixQrCode: 'QR-DO-COMPRADOR', pixCopiaECola: 'QR-DO-COMPRADOR' } });

    const doTitular = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: titular });
    expect(doTitular.status).toBe(200);
    expect(Object.keys(doTitular.body).sort()).toEqual(
      ['criadoEm', 'eventoId', 'expiraEm', 'id', 'inscricoes', 'pagamento', 'pagamentoAtual', 'status'],
    );
    expect(doTitular.body.inscricoes.map((inscricao: { id: string }) => inscricao.id)).toEqual([inscricaoTitular]);
    expect({ pagamento: doTitular.body.pagamento, pagamentoAtual: doTitular.body.pagamentoAtual }).toEqual({ pagamento: null, pagamentoAtual: null });
    expect(JSON.stringify(doTitular.body)).not.toMatch(/203\.0\.113|UA-DO-COMPRADOR|fb\.1\.|QR-DO-COMPRADOR/);

    const doComprador = await chamar('GET', `/api/pedidos/${pedidoId}`, { usuario: comprador });
    expect(doComprador.status).toBe(200);
    expect(doComprador.body).toEqual(expect.objectContaining({ aceiteLegalIp: '203.0.113.7', metaFbp: 'fb.1.teste', compradorId: comprador.id }));
  });
});
```

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: FAIL só em "titular recebe só os campos da lista de permissão (DN5)"; os dois casos de `it.each` passam (caracterizam o comportamento que não muda).

Run (BackEnd), INTEGRACAO_PEDIDO com `src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`
Expected: FAIL nos 5 testes do `describe` da Task 3.4 (titular e admin recebem 202 no 3DS; `action` vai ao titular; titular lê `GET /pagamentos/:id`; titular vê `aceiteLegalIp`); os 27 anteriores passam, incluindo o teste da Task 3.1 já ajustado.

- [x] **Step 4: `pedido-acesso.ts`**

Antes:
```ts
export function filtrarPedidoParaResposta<T extends { inscricoes?: Array<{ id: string }> | null }>(
  pedido: T,
  decisao: DecisaoPermitida,
): T {
  if (!Array.isArray(pedido.inscricoes)) return pedido;
  const visiveis = new Set(decisao.inscricoesVisiveis);
  return { ...pedido, inscricoes: pedido.inscricoes.filter((inscricao) => visiveis.has(inscricao.id)) } as T;
}

/** Acesso a pagamento de pedido = acesso de leitura ao pedido (Spec 4.4). */
export async function podeAcessarPedidoDoPagamento(db: Tx, usuario: UsuarioAcesso, pedidoId: string): Promise<boolean> {
  const contexto = await carregarContextoAcessoPedido(db, pedidoId, usuario, 'LEITURA');
  return contexto !== null && avaliarAcessoPedido(contexto).permitido;
}
```
Depois:
```ts
/** DN5: o titular não comprador recebe só estes campos. Lista de permissão: coluna nova em `pedidos` não vaza. */
export const CAMPOS_DO_PEDIDO_PARA_TITULAR = ['id', 'eventoId', 'status', 'expiraEm', 'criadoEm', 'inscricoes'] as const;

export function filtrarPedidoParaResposta<T extends { inscricoes?: Array<{ id: string }> | null }>(
  pedido: T,
  decisao: DecisaoPermitida,
): Partial<T> {
  const visiveis = new Set(decisao.inscricoesVisiveis);
  const comInscricoesVisiveis = Array.isArray(pedido.inscricoes)
    ? { ...pedido, inscricoes: pedido.inscricoes.filter((inscricao) => visiveis.has(inscricao.id)) } as T
    : pedido;
  if (decisao.via !== 'TITULAR') return comInscricoesVisiveis;
  const origem = comInscricoesVisiveis as unknown as Record<string, unknown>;
  const resposta: Record<string, unknown> = {};
  for (const campo of CAMPOS_DO_PEDIDO_PARA_TITULAR) {
    if (campo in origem) resposta[campo] = origem[campo];
  }
  return resposta as Partial<T>;
}

/** D9: `leitura` é o acesso de leitura ao pedido; `pagador` diz se o usuário age como comprador (3DS). */
export interface AcessoAoPedidoDoPagamento { leitura: DecisaoPermitida | null; pagador: boolean }

export async function acessoAoPedidoDoPagamento(db: Tx, usuario: UsuarioAcesso, pedidoId: string): Promise<AcessoAoPedidoDoPagamento> {
  const contexto = await carregarContextoAcessoPedido(db, pedidoId, usuario, 'LEITURA');
  if (!contexto) return { leitura: null, pagador: false };
  const leitura = avaliarAcessoPedido(contexto);
  const pagador = avaliarAcessoPedido({ ...contexto, acao: 'EXCLUSIVA_COMPRADOR' }).permitido;
  return { leitura: leitura.permitido ? leitura : null, pagador };
}
```
`carregarContextoAcessoPedido` não usa `acao` na consulta; reaproveitar o contexto evita uma segunda ida ao banco.

- [x] **Step 5: `pagamentos.routes.ts`**

Import (linha 8):

Antes:
```ts
import { podeAcessarPedidoDoPagamento } from '../pedidos/pedido-acesso.js';
```
Depois:
```ts
import { acessoAoPedidoDoPagamento } from '../pedidos/pedido-acesso.js';
```

Assinatura e campo `action` de `statusPagamentoPublico`:

Antes:
```ts
function statusPagamentoPublico(pagamento: any) {
```
Depois:
```ts
/** `incluirAcaoDoPagador`: o desafio 3DS (URL e creq) só vai para quem pode concluí-lo (D9). */
function statusPagamentoPublico(pagamento: any, opcoes: { incluirAcaoDoPagador: boolean }) {
```
Antes:
```ts
    action: attempt?.status === 'AGUARDANDO_3DS'
      && !attempt.threeDsCompletedAt
```
Depois:
```ts
    action: opcoes.incluirAcaoDoPagador
      && attempt?.status === 'AGUARDANDO_3DS'
      && !attempt.threeDsCompletedAt
```

Regra de acesso (135-146):

Antes:
```ts
/** Pagamento de pedido segue a regra única do pedido (leitura); inscrição avulsa e troca de kit, o dono. */
async function podeAcessarPagamento(request: any, pagamento: any): Promise<boolean> {
  const usuario = request.usuario;
  if (!usuario) return false;
  if (usuario.tipo === 'ADMIN') return true;
  if (pagamento.inscricao?.usuarioId === usuario.id || pagamento.trocaKit?.usuarioId === usuario.id) return true;
  if (pagamento.pedidoId) {
    return podeAcessarPedidoDoPagamento(dbPrimary(), { id: usuario.id, tipo: usuario.tipo }, pagamento.pedidoId);
  }
  return false;
}
```
Depois:
```ts
/**
 * D9. PAGADOR: comprador do pedido (regra única do pedido) ou dono da inscrição avulsa ou da troca de kit;
 * conclui o 3DS e recebe o desafio. ADMIN e TITULAR só leem. Pagamento de pedido segue só a regra do pedido.
 */
type NivelAcessoPagamento = 'NENHUM' | 'TITULAR' | 'ADMIN' | 'PAGADOR';

async function nivelDeAcessoAoPagamento(request: any, pagamento: any): Promise<NivelAcessoPagamento> {
  const usuario = request.usuario;
  if (!usuario) return 'NENHUM';
  if (pagamento.pedidoId) {
    const acesso = await acessoAoPedidoDoPagamento(dbPrimary(), { id: usuario.id, tipo: usuario.tipo }, pagamento.pedidoId);
    if (acesso.pagador) return 'PAGADOR';
    if (!acesso.leitura) return 'NENHUM';
    return acesso.leitura.via === 'ADMIN' ? 'ADMIN' : 'TITULAR';
  }
  if (pagamento.inscricao?.usuarioId === usuario.id || pagamento.trocaKit?.usuarioId === usuario.id) return 'PAGADOR';
  return usuario.tipo === 'ADMIN' ? 'ADMIN' : 'NENHUM';
}
```

`GET /:id/status` (1188-1191):

Antes:
```ts
    if (!(await podeAcessarPagamento(request, pagamento))) {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    return reply.send(statusPagamentoPublico(pagamento));
```
Depois:
```ts
    const nivel = await nivelDeAcessoAoPagamento(request, pagamento);
    if (nivel === 'NENHUM') {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    return reply.send(statusPagamentoPublico(pagamento, { incluirAcaoDoPagador: nivel === 'PAGADOR' }));
```

`POST /:id/refresh-status` (1214-1216 e 1248). Leitura: só sincroniza com o provedor (D9).

Antes:
```ts
    if (!(await podeAcessarPagamento(request, current))) {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    try {
      await refreshPaymentStatus(current.id, 'USER_REFRESH');
```
Depois:
```ts
    const nivel = await nivelDeAcessoAoPagamento(request, current);
    if (nivel === 'NENHUM') {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    try {
      await refreshPaymentStatus(current.id, 'USER_REFRESH');
```
Antes:
```ts
    return reply.send(statusPagamentoPublico(refreshed));
```
Depois:
```ts
    return reply.send(statusPagamentoPublico(refreshed, { incluirAcaoDoPagador: nivel === 'PAGADOR' }));
```

`POST /:id/3ds-complete` (1271-1273). Grava a tentativa: só o pagador (DN5, DN6).

Antes (o trecho seguido de `if (!pagamento.paymentAttempt) {`):
```ts
    if (!(await podeAcessarPagamento(request, pagamento))) {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    if (!pagamento.paymentAttempt) {
```
Depois:
```ts
    if ((await nivelDeAcessoAoPagamento(request, pagamento)) !== 'PAGADOR') {
      return reply.status(403).send({ error: 'Pagamento nao pertence a este usuario', code: 'WRONG_USER', statusCode: 403 });
    }
    if (!pagamento.paymentAttempt) {
```

`GET /:id` (1365-1367). Pagamento inteiro: pagador ou admin.

Antes:
```ts
      if (!(await podeAcessarPagamento(request, pagamento))) {
        return reply.status(403).send({ error: 'Pagamento não pertence a este usuário', code: 'WRONG_USER', statusCode: 403 });
      }
```
Depois:
```ts
      const nivel = await nivelDeAcessoAoPagamento(request, pagamento);
      if (nivel !== 'PAGADOR' && nivel !== 'ADMIN') {
        return reply.status(403).send({ error: 'Pagamento não pertence a este usuário', code: 'WRONG_USER', statusCode: 403 });
      }
```

- [x] **Step 6: Ramo morto no checkout (`pedidos.routes.ts` ~2322)**

Antes:
```ts
        request.usuario?.id ?? pedido.compradorId ?? 'guest',
```
Depois:
```ts
        request.usuario!.id, // a rota exige authMiddleware (DN1)
```
O valor que entra no hash de evidência não muda: com login, `request.usuario.id` já era o primeiro termo.

- [x] **Step 7: Verde**

Run (BackEnd): `npx vitest run src/modules/pedidos/__tests__/pedido-acesso.test.ts`
Expected: PASS em todos, incluindo os 3 novos de `filtrarPedidoParaResposta`.

Run (BackEnd), INTEGRACAO_PEDIDO com `src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`
Expected: PASS nos 32 testes.

Run (BackEnd), um comando por vez:
```bash
grep -rnE "podeAcessarPagamento|podeAcessarPedidoDoPagamento" src --include=*.ts || echo ok-regra-antiga-removida
grep -n "'guest'" src/modules/pedidos/pedidos.routes.ts || echo ok-sem-guest
grep -c "await nivelDeAcessoAoPagamento(request" src/modules/pagamentos/pagamentos.routes.ts
```
Expected: `ok-regra-antiga-removida`; `ok-sem-guest`; `4` (status, refresh-status, 3ds-complete e `GET /:id`).

- [x] **Step 8: Suítes completas e perfil de teste**

Repetir os Steps 1 a 3 da Task 3.3 (varreduras, `npx tsc --noEmit && npm test`, `npm run test:docker:integration`, `npm run test:docker:down`).
Expected: os mesmos da Task 3.3, com `pedido-acesso.integration.test.ts` em 32 testes.

- [x] **Step 9: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: nenhum arquivo novo em relação à Task 3.3; só os seis arquivos listados em **Files** alterados nesta Task.

**Fim da Etapa 3: revisão do Revisor antes da Etapa 4.**

---

## Etapa 4: Frontend

O frontend não tem suíte de testes. A verificação é por tipos, lint, build e pelo roteiro manual da Task 5.1. O que o usuário vê não muda (DN4): o `AuthGate` continua em `page.tsx:1499-1505`, antes do primeiro passo, e o pedido já é criado só depois do login (`iniciarPedido` é chamado apenas nos passos `kit` e `beneficiario`, que exigem `auth.user`). Nada precisa ser movido.

### Task 4.1: Página de inscrição sem cookie e com pedido só após autenticação

**Files:**
- Modify: `frontEnd/src/app/eventos/[slug]/inscricao/page.tsx` (helpers ~152-167; `carregarPedido` ~309-346; efeito de carga ~348-395; retomada ~397-424; `iniciarPedido` ~752-780; usos de `clearCookiePedido`; render ~1378)

- [x] **Step 1: Linha de base do lint e dos tipos**

Run (frontEnd):
```bash
npx eslint "src/app/eventos/[slug]/inscricao/page.tsx" "src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx" > "<scratchpad>/eslint-antes.txt" 2>&1; npx tsc --noEmit > "<scratchpad>/tsc-antes.txt" 2>&1; echo feito
```
(`<scratchpad>` é a pasta informada na delegação.) Expected: `feito`; os dois arquivos guardam os avisos e erros que já existem hoje.

- [x] **Step 2: Remover os helpers de cookie**

Apagar as duas funções (hoje ~152-167):
```tsx
function getCookiePedido(eventoSlug: string): string | null {
  if (typeof document === "undefined") return null;
  const name = `cp_pedido_${eventoSlug}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const c = part.trim();
    if (c.startsWith(name)) return c.substring(name.length);
  }
  return null;
}

function clearCookiePedido(eventoSlug: string, pedidoIdEsperado?: string): void {
  if (typeof document === "undefined") return;
  if (pedidoIdEsperado && getCookiePedido(eventoSlug) !== pedidoIdEsperado) return;
  document.cookie = `cp_pedido_${eventoSlug}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
}

```

- [x] **Step 3: `carregarPedido` sem cookie**

Antes:
```tsx
    const res = await apiFetch(`/pedidos/${pedidoId}`);
    if (!res.ok) {
      if (res.status === 410 || res.status === 404) clearCookiePedido(slug, pedidoId);
      return null;
    }
    const data: Pedido = await res.json();
    if (["EXPIRADO", "CANCELADO"].includes(data.status)) {
      clearCookiePedido(slug, pedidoId);
      setPedido(null);
```
Depois:
```tsx
    const res = await apiFetch(`/pedidos/${pedidoId}`);
    if (!res.ok) return null;
    const data: Pedido = await res.json();
    // A página é do comprador (DN5). O titular recebe a visão mínima, sem compradorId nem valores.
    if (data.compradorId !== authUserId) return null;
    if (["EXPIRADO", "CANCELADO"].includes(data.status)) {
      setPedido(null);
```

E o fechamento do `useCallback` de `carregarPedido` (hoje ~346), que não usa mais `slug`:

Antes:
```tsx
    return data;
  }, [slug]);
```
Depois:
```tsx
    return data;
  }, [authUserId]);
```

- [x] **Step 4: Remover os demais usos de `clearCookiePedido`**

Apagar cada linha que contém só `clearCookiePedido(slug);` (hoje 12 linhas: ~597, 670, 680, 700, 729, 744, 1115, 1215, 1287, 1724, 1730 e 1777). Todas são instruções isoladas; o estado do pedido (`setPedido`, `setFase`, `setStep`) já é tratado nas linhas vizinhas e não muda.

Run (frontEnd): `grep -n "CookiePedido\|cp_pedido_" "src/app/eventos/[slug]/inscricao/page.tsx" || echo ok-sem-cookie`
Expected: só a linha de `savedId` (~350), que sai no Step 5; depois do Step 5, `ok-sem-cookie`.

- [x] **Step 5: Efeito de carga só do evento**

Antes:
```tsx
  useEffect(() => {
    let cancelled = false;
    const savedId = pedidoIdUrl ?? getCookiePedido(slug);
    const cached = getCachedEventoDetalhes(slug);
```
Depois:
```tsx
  useEffect(() => {
    let cancelled = false;
    const cached = getCachedEventoDetalhes(slug);
```

Antes:
```tsx
        const eventoPromise = fetch(`${API_BASE}/eventos/${slug}`);
        const pedidoPromise = savedId ? carregarPedido(savedId) : Promise.resolve(null);
        const [res] = await Promise.all([eventoPromise, pedidoPromise]);
```
Depois:
```tsx
        // O evento é público (DN3). O pedido da URL só é carregado com usuário autenticado (efeito abaixo).
        const res = await fetch(`${API_BASE}/eventos/${slug}`);
```

Antes:
```tsx
    return () => { cancelled = true; };
  }, [slug, pedidoIdUrl, carregarPedido]);

  // ── Retomar reserva ativa quando o usuario entra no evento ────────────────
```
Depois:
```tsx
    return () => { cancelled = true; };
  }, [slug]);

  // ── Pedido do link (?pedidoId=): só com usuário autenticado (DN1, DN4) ───
  // Sem usuário, nenhuma rota de pedido é chamada e o AuthGate aparece como hoje. Com usuário,
  // a carga acontece dentro da LoadingScreen existente, sem passo intermediário visível.
  const chavePedidoUrl = pedidoIdUrl && authUserId ? `${pedidoIdUrl}:${authUserId}` : null;
  const [pedidoUrlResolvido, setPedidoUrlResolvido] = useState<string | null>(null);
  const carregandoPedidoUrl = chavePedidoUrl !== null && pedidoUrlResolvido !== chavePedidoUrl;

  useEffect(() => {
    if (auth.loading || !chavePedidoUrl || !pedidoIdUrl) return;
    let cancelled = false;
    carregarPedido(pedidoIdUrl)
      .catch(() => null)
      .finally(() => { if (!cancelled) setPedidoUrlResolvido(chavePedidoUrl); });
    return () => { cancelled = true; };
  }, [auth.loading, chavePedidoUrl, pedidoIdUrl, carregarPedido]);

  // ── Retomar reserva ativa quando o usuario entra no evento ────────────────
```

- [x] **Step 6: Retomada só quando o pedido da URL não carregou**

Antes:
```tsx
  useEffect(() => {
    if (!evento || !authUserId || pedido || loading) return;
```
Depois:
```tsx
  useEffect(() => {
    // Com ?pedidoId=, espera a carga do link; só retoma se ela não trouxe pedido.
    if (!evento || !authUserId || pedido || loading || carregandoPedidoUrl) return;
```

Antes:
```tsx
    retomarPedidoAtivo().catch(() => {});
  }, [evento, authUserId, pedido, loading, retomarPedidoAtivo]);
```
Depois:
```tsx
    retomarPedidoAtivo().catch(() => {});
  }, [evento, authUserId, pedido, loading, carregandoPedidoUrl, retomarPedidoAtivo]);
```

- [x] **Step 7: Guarda em `iniciarPedido`**

Antes:
```tsx
  const iniciarPedido = useCallback(async (): Promise<Pedido | null> => {
    if (!evento) return null;
```
Depois:
```tsx
  const iniciarPedido = useCallback(async (): Promise<Pedido | null> => {
    // DN1: pedido só nasce com sessão. Hoje só os passos que exigem auth.user chamam esta função.
    if (!evento || !authUserId) return null;
```

Antes:
```tsx
  }, [evento, carregarPedido]);
```
Depois:
```tsx
  }, [evento, authUserId, carregarPedido]);
```

- [x] **Step 8: Tela de carregamento cobre a carga do pedido do link**

Antes:
```tsx
  if (loading || auth.loading) return <LoadingScreen />;
```
Depois:
```tsx
  if (loading || auth.loading || carregandoPedidoUrl) return <LoadingScreen />;
```

- [x] **Step 9: Verificar**

Run (frontEnd): `grep -n "CookiePedido\|cp_pedido_" "src/app/eventos/[slug]/inscricao/page.tsx" || echo ok-sem-cookie`
Expected: `ok-sem-cookie`.

Run (frontEnd): `npx tsc --noEmit`
Expected: nenhum erro além dos já listados em `tsc-antes.txt` (o ideal é nenhum).

Run (frontEnd): `npx eslint "src/app/eventos/[slug]/inscricao/page.tsx"`
Expected: nenhum erro ou aviso novo em relação a `eslint-antes.txt` (em especial, nenhum aviso de `react-hooks/exhaustive-deps` nos efeitos alterados).

- [x] **Step 10: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das etapas anteriores, só `page.tsx` alterado nesta tarefa; nenhuma ocorrência nova na varredura.

### Task 4.2: Retorno do login com a query (`?pedidoId=`)

**Files:**
- Modify: `frontEnd/src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx` (import ~4; `AuthGate` ~95 e ~151; `StepSenha` ~264, ~318 e ~349)

Botões, textos, ordem e a chave de `sessionStorage` do cadastro (`pendingStorageKey`, que usa só o `pathname`) não mudam. O backend já preserva a query no redirect (`safeAuthRedirect`, `BackEnd/src/modules/auth/auth-flow.utils.ts:57-63`). A página já está dentro de um `Suspense` (`page.tsx:2184`), exigido por `useSearchParams`.

- [x] **Step 1: Import e hook de caminho de retorno**

Antes:
```tsx
import { usePathname } from "next/navigation";
```
Depois:
```tsx
import { usePathname, useSearchParams } from "next/navigation";
```

Logo antes da linha `export function AuthGate({ onAuthenticated }: AuthGateProps) {`, acrescentar:

```tsx
/** Caminho atual com a query (ex.: ?pedidoId=), para voltar ao mesmo pedido depois do login. */
function useCaminhoDeRetorno(): string {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

```

- [x] **Step 2: Link do Google**

Antes:
```tsx
export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const pathname = usePathname();
```
Depois:
```tsx
export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const pathname = usePathname();
  const caminhoDeRetorno = useCaminhoDeRetorno();
```

Antes:
```tsx
        href={`${IDENTITY_API_BASE}/auth/google?mode=login&redirect=${encodeURIComponent(pathname)}`}
```
Depois:
```tsx
        href={`${IDENTITY_API_BASE}/auth/google?mode=login&redirect=${encodeURIComponent(caminhoDeRetorno)}`}
```

- [x] **Step 3: Recuperação de senha e de e-mail (`StepSenha`)**

Em `StepSenha` (hoje ~264), o `pathname` só é usado nos dois `redirect`. Antes:
```tsx
  onAuthenticated: (u: AuthUsuario) => void;
}) {
  const pathname = usePathname();
  const [senha, setSenha] = useState("");
```
Depois:
```tsx
  onAuthenticated: (u: AuthUsuario) => void;
}) {
  const caminhoDeRetorno = useCaminhoDeRetorno();
  const [senha, setSenha] = useState("");
```

Antes:
```tsx
        body: JSON.stringify({ cpf, redirect: pathname }),
```
Depois:
```tsx
        body: JSON.stringify({ cpf, redirect: caminhoDeRetorno }),
```

Antes:
```tsx
        body: JSON.stringify({ cpf, novoEmail: novoEmailRecuperacao, redirect: pathname }),
```
Depois:
```tsx
        body: JSON.stringify({ cpf, novoEmail: novoEmailRecuperacao, redirect: caminhoDeRetorno }),
```

- [x] **Step 4: Verificar**

Run (frontEnd): `grep -n "redirect" "src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx"`
Expected: as três ocorrências usam `caminhoDeRetorno`; nenhuma usa `pathname`.

Run (frontEnd): `npx tsc --noEmit` e `npx eslint "src/app/eventos/[slug]/inscricao/_components/AuthGate.tsx"`
Expected: nada novo em relação a `tsc-antes.txt` e `eslint-antes.txt`.

- [x] **Step 5: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: além da linha de base e das tarefas anteriores, só `AuthGate.tsx` alterado nesta tarefa; nenhuma ocorrência nova na varredura.

### Task 4.3: Build do frontend

**Files:** nenhum; só verificação.

- [x] **Step 1: Build**

Run (frontEnd): `npm run build`
Expected: build concluído sem erro de tipo ou de compilação. (Se o build exigir variáveis de ambiente públicas, use as do `.env.local` de desenvolvimento; nunca as de produção.)

- [x] **Step 2: Varredura do cookie no frontend**

Run (frontEnd): `grep -rn "cp_pedido_" src || echo ok-cookie-frontend`
Expected: `ok-cookie-frontend`.

- [x] **Step 3: Checkpoint: revisar diff (sem commit)**

Rodar o bloco "Checkpoint" das Regras. Expected: nenhum arquivo novo em relação à Task 4.2 (artefatos de build ficam fora do Git, como hoje); nenhuma ocorrência nova na varredura.

**Fim da Etapa 4: revisão do Revisor (aprovada em 15/11/2026, com as lacunas que geraram a Etapa 4b).**

---

## Etapa 4b: Pagamento de inscrição de pedido na área do atleta (DN7, D10, D11, D12)

Correção das lacunas da revisão da Etapa 4, aprovada pelo usuário em 15/11/2026. Dentro da etapa, o backend vem antes. No deploy continua valendo 5.3 (frontend primeiro): o frontend trata a ausência do campo.

### Task 4.4: Backend: avulso recusa inscrição de pedido; área do atleta diz quem paga; pagamento do pedido só ao comprador

**Files:**
- Modify: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.fixtures.ts` (`criarInscricao` ~74-99; `chamar` ~157-175)
- Modify: `BackEnd/src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts` (imports; novo `describe` no fim)
- Modify: `BackEnd/src/modules/pagamentos/pagamentos.routes.ts` (~68-72; `/pix` ~279-284; `/cartao` ~511-515)
- Modify: `BackEnd/src/modules/inscricoes/inscricoes.routes.ts` (antes de `anexarAcessoInscricao` ~206; `/minhas` ~966-982; `GET /:id` ~848-866)
- Modify: `BackEnd/src/services/inscricoes-cache.service.ts:8`

- [x] **Step 1: Fixtures**

Antes:
```ts
export async function criarInscricao(params: {
  pedidoId: string | null; evento: EventoTeste; usuarioId: string | null; cpf?: string;
}): Promise<string> {
```
Depois:
```ts
export async function criarInscricao(params: {
  pedidoId: string | null; evento: EventoTeste; usuarioId: string | null; cpf?: string;
  /** Formato real da inscrição de pedido antes da confirmação: `usuarioId` nulo e o atleta pré-vinculado. */
  usuarioPreVinculadoId?: string | null;
  reservaExpiraEm?: Date;
}): Promise<string> {
```
Antes:
```ts
      usuarioId: params.usuarioId,
      eventoId: params.evento.id,
```
Depois:
```ts
      usuarioId: params.usuarioId,
      usuarioPreVinculadoId: params.usuarioPreVinculadoId ?? null,
      eventoId: params.evento.id,
```
Antes: `      reservaExpiraEm: new Date(Date.now() + 15 * 60_000),` (dentro de `criarInscricao`)
Depois: `      reservaExpiraEm: params.reservaExpiraEm ?? new Date(Date.now() + 15 * 60_000),`

Em `chamar`, Antes:
```ts
  opcoes: { usuario?: UsuarioTeste; cookiesExtras?: string; payload?: unknown } = {},
```
Depois:
```ts
  opcoes: { usuario?: UsuarioTeste; cookiesExtras?: string; payload?: unknown; headers?: Record<string, string> } = {},
```
Antes:
```ts
    headers: { origin: 'http://localhost:3000', ...(cookies ? { cookie: cookies } : {}) },
```
Depois:
```ts
    headers: { origin: 'http://localhost:3000', ...opcoes.headers, ...(cookies ? { cookie: cookies } : {}) },
```

- [x] **Step 2: Testes de integração (Spec 6.2, testes 22 a 25)**

Em `pedido-acesso.integration.test.ts`, depois do import de `checkout-cortesia.service.js`:
```ts
import { paymentPublicConfig } from '../../../services/payment-public-config.service.js';
```
Novo `describe` no fim do arquivo:
```ts
describe('pagamento de inscrição de pedido na área do atleta (Task 4.4, DN7)', () => {
  // `/cartao` exige a versão da configuração em LOCAL_DEVELOPMENT; enviar sempre torna o teste independente do ambiente.
  const cabecalhoCartao = { 'x-payment-config-version': paymentPublicConfig().configVersion };
  const pagamentosAvulsos = (inscricaoId: string) => [
    { url: '/api/pagamentos/pix', payload: { inscricaoId }, headers: {} },
    { url: '/api/pagamentos/cartao', payload: { inscricaoId, token: 'tok-de-teste', paymentMethodId: 'visa' }, headers: cabecalhoCartao },
  ];
  const estadoDaInscricao = async (inscricaoId: string) => ({
    status: (await db.inscricao.findUniqueOrThrow({ where: { id: inscricaoId }, select: { status: true } })).status,
    pagamentos: await db.pagamento.count({ where: { inscricaoId } }),
  });

  it('D10: PIX e cartão avulsos recusam inscrição de pedido, do comprador e do titular, sem efeito', async () => {
    // `pedidoDoCompradorComTitular` grava `usuarioId`: é o dado fora da regra em que a checagem de dono passa.
    const { inscricaoComprador, inscricaoTitular } = await pedidoDoCompradorComTitular();
    for (const { papel, usuario, inscricaoId } of [
      { papel: 'comprador', usuario: comprador, inscricaoId: inscricaoComprador },
      { papel: 'titular', usuario: titular, inscricaoId: inscricaoTitular },
    ]) {
      for (const { url, payload, headers } of pagamentosAvulsos(inscricaoId)) {
        const resposta = await chamar('POST', url, { usuario, payload, headers });
        expect({ papel, url, status: resposta.status, code: resposta.body.code })
          .toEqual({ papel, url, status: 409, code: 'INSCRICAO_PAGA_PELO_PEDIDO' });
      }
      expect({ papel, estado: await estadoDaInscricao(inscricaoId) }).toEqual({ papel, estado: { status: 'RESERVADA', pagamentos: 0 } });
    }
    const deOutro = await chamar('POST', '/api/pagamentos/pix', { usuario: outro, payload: { inscricaoId: inscricaoTitular } });
    expect({ status: deOutro.status, code: deOutro.body.code }).toEqual({ status: 403, code: undefined });
  });

  it('D10: inscrição avulsa do dono passa pela regra e chega à validação seguinte', async () => {
    const eventoAvulso = await criarEvento(admin.id);
    const inscricaoId = await criarInscricao({
      pedidoId: null, evento: eventoAvulso, usuarioId: outro.id, reservaExpiraEm: new Date(Date.now() - 60_000),
    });
    for (const { url, payload, headers } of pagamentosAvulsos(inscricaoId)) {
      const resposta = await chamar('POST', url, { usuario: outro, payload, headers });
      expect({ url, status: resposta.status, error: resposta.body.error })
        .toEqual({ url, status: 400, error: 'Reserva expirou. Faca uma nova inscricao.' });
    }
    expect(await estadoDaInscricao(inscricaoId)).toEqual({ status: 'RESERVADA', pagamentos: 0 });
  });

  it('D11, D12: o comprador recebe o pagamento do pedido e pedidoDeOutroComprador false; o titular, true e sem pagamento', async () => {
    const eventoDoPedido = await criarEvento(admin.id);
    const pedidoId = await criarPedido({ eventoId: eventoDoPedido.id, compradorId: comprador.id });
    // Formato real antes da confirmação: usuarioId nulo e o atleta pré-vinculado (pedidos.routes.ts, criação da inscrição).
    const daCompra = await criarInscricao({ pedidoId, evento: eventoDoPedido, usuarioId: null, usuarioPreVinculadoId: comprador.id });
    const doTitular = await criarInscricao({ pedidoId, evento: eventoDoPedido, usuarioId: null, usuarioPreVinculadoId: titular.id });
    // Antes de qualquer /minhas: a resposta fica em cache por usuário (10 min).
    const pagamentoId = await criarPagamentoDoPedido(pedidoId, 'PENDENTE');
    await db.pagamento.update({ where: { id: pagamentoId }, data: { pixQrCode: 'QR-DO-COMPRADOR', pixCopiaECola: 'QR-DO-COMPRADOR' } });

    const card = async (usuario: UsuarioTeste, inscricaoId: string) => {
      const resposta = await chamar('GET', '/api/inscricoes/usuario/minhas', { usuario });
      expect(resposta.status).toBe(200);
      return resposta.body.inscricoes.find((item: { id: string }) => item.id === inscricaoId);
    };
    const detalhe = async (usuario: UsuarioTeste, inscricaoId: string) => {
      const resposta = await chamar('GET', `/api/inscricoes/${inscricaoId}`, { usuario });
      expect(resposta.status).toBe(200);
      return resposta.body.inscricao;
    };
    const resumo = (item: { pedidoId?: string; pedidoDeOutroComprador?: boolean; pagamento?: { id: string } | null } | undefined) =>
      ({ pedidoId: item?.pedidoId, pedidoDeOutroComprador: item?.pedidoDeOutroComprador, pagamentoId: item?.pagamento?.id ?? null });

    expect(resumo(await card(comprador, daCompra))).toEqual({ pedidoId, pedidoDeOutroComprador: false, pagamentoId });
    expect(resumo(await detalhe(comprador, daCompra))).toEqual({ pedidoId, pedidoDeOutroComprador: false, pagamentoId });

    const doTitularNaLista = await card(titular, doTitular);
    const doTitularNoDetalhe = await detalhe(titular, doTitular);
    expect(resumo(doTitularNaLista)).toEqual({ pedidoId, pedidoDeOutroComprador: true, pagamentoId: null });
    expect(resumo(doTitularNoDetalhe)).toEqual({ pedidoId, pedidoDeOutroComprador: true, pagamentoId: null });
    const textoDoTitular = JSON.stringify([doTitularNaLista, doTitularNoDetalhe]);
    expect(textoDoTitular).not.toContain('QR-DO-COMPRADOR');
    expect(textoDoTitular).not.toContain(pagamentoId);

    // D9: o admin lê o pagamento no detalhe, mas não é o comprador.
    expect(resumo(await detalhe(admin, doTitular))).toEqual({ pedidoId, pedidoDeOutroComprador: true, pagamentoId });
  });
});
```

- [x] **Step 3: Vermelho**

Run (BackEnd): INTEGRACAO_PEDIDO com `src/modules/pedidos/__tests__/pedido-acesso.integration.test.ts`
Expected:
- FAIL em "D10: PIX e cartão..." (o `/pix` do comprador responde 201 pelo gateway mock, ou um erro, e não 409).
- FAIL em "D11, D12: ..." (`pedidoDeOutroComprador` ausente; o titular recebe `pagamentoId`).
- PASS em "D10: inscrição avulsa..." (caracteriza o que não muda) e nos 35 anteriores.

- [x] **Step 4: `pagamentos.routes.ts`**

Depois de `PAYMENT_METHOD_REQUIRED_RESPONSE` (fecha em `};`, ~72), acrescentar:
```ts
/**
 * D10 (DN7): inscrição de pedido só é paga pelo checkout do pedido, pelo comprador. Um pagamento avulso
 * confirmaria a inscrição fora do pedido e o pedido cobraria de novo, sem reembolso automático.
 */
const INSCRICAO_PAGA_PELO_PEDIDO_RESPONSE = {
  error: 'Esta inscrição faz parte de um pedido. O pagamento é feito pelo pedido.',
  code: 'INSCRICAO_PAGA_PELO_PEDIDO',
  statusCode: 409,
};
```
`/pix`, Antes:
```ts
      // Verificar se pertence ao usuario
      if (inscricao.usuarioId !== usuarioId) {
        return reply.status(403).send({ error: 'Inscricao nao pertence a este usuario' });
      }
```
Depois:
```ts
      // Verificar se pertence ao usuario
      if (inscricao.usuarioId !== usuarioId) {
        return reply.status(403).send({ error: 'Inscricao nao pertence a este usuario' });
      }

      // D10: inscrição de pedido tem usuarioId nulo até a confirmação; chegar aqui indica dado fora da regra.
      if (inscricao.pedidoId) {
        console.warn(`[Pagamento PIX] Recusado: inscricao ${inscricao.id} pertence ao pedido ${inscricao.pedidoId}`);
        return reply.status(409).send(INSCRICAO_PAGA_PELO_PEDIDO_RESPONSE);
      }
```
`/cartao`, Antes (trecho único: no `/pix`, a linha do comentário termina em "da inscricao"):
```ts
      if (inscricao.usuarioId !== usuarioId) {
        return reply.status(403).send({ error: 'Inscricao nao pertence a este usuario' });
      }

      // 2. Validar status
      if (
```
Depois:
```ts
      if (inscricao.usuarioId !== usuarioId) {
        return reply.status(403).send({ error: 'Inscricao nao pertence a este usuario' });
      }

      // D10: ver /pix.
      if (inscricao.pedidoId) {
        console.warn(`[Pagamento Cartao] Recusado: inscricao ${inscricao.id} pertence ao pedido ${inscricao.pedidoId}`);
        return reply.status(409).send(INSCRICAO_PAGA_PELO_PEDIDO_RESPONSE);
      }

      // 2. Validar status
      if (
```

- [x] **Step 5: `inscricoes.routes.ts` e cache**

Antes: `function anexarAcessoInscricao(`
Depois:
```ts
/**
 * D11 e D12 (DN7): inscrição de pedido é paga só pelo comprador, no checkout do pedido. `true` quando quem consulta
 * não é o comprador (titular, admin ou pedido legado sem comprador): a tela não mostra pagamento e a API não entrega
 * o pagamento do pedido. Quem autoriza é `EXCLUSIVA_COMPRADOR` (pedido-acesso.ts). Não usar `compradoPorTerceiro`:
 * ele compara com `usuarioId`, nulo até a confirmação.
 */
function pedidoDeOutroComprador(
  inscricao: { pedido?: { compradorId: string | null } | null },
  usuarioId: string,
): boolean {
  return inscricao.pedido ? inscricao.pedido.compradorId !== usuarioId : false;
}

function anexarAcessoInscricao(
```
`/minhas`, Antes:
```ts
        const pagamento = i.pagamentos[0] ?? i.pedido?.pagamentos?.[0] ?? null;
```
Depois:
```ts
        const deOutroComprador = pedidoDeOutroComprador(i, usuarioId);
        // D12: o pagamento do pedido é do comprador; quem não é o comprador não o recebe.
        const pagamento = i.pagamentos[0] ?? (deOutroComprador ? null : i.pedido?.pagamentos?.[0]) ?? null;
```
`/minhas`, Antes:
```ts
          compradoPorTerceiro,
          compradorPedidoNome: compradoPorTerceiro ? (i.pedido?.comprador?.nome ?? null) : null,
```
Depois:
```ts
          compradoPorTerceiro,
          pedidoDeOutroComprador: deOutroComprador,
          compradorPedidoNome: compradoPorTerceiro ? (i.pedido?.comprador?.nome ?? null) : null,
```
`GET /:id`, Antes:
```ts
        const pagamentoAtual = selecionarPagamentoAtual([
          ...(item.pagamentos ?? []),
          ...(item.pedido?.pagamentos ?? []),
        ]);
```
Depois:
```ts
        const deOutroComprador = pedidoDeOutroComprador(item, usuarioId);
        // D12: o pagamento do pedido (PIX, valor do pedido inteiro) é do comprador; o admin também lê (D9).
        const pagamentosDoPedido = !deOutroComprador || isAdmin ? (item.pedido?.pagamentos ?? []) : [];
        const pagamentoAtual = selecionarPagamentoAtual([
          ...(item.pagamentos ?? []),
          ...pagamentosDoPedido,
        ]);
```
`GET /:id`, Antes:
```ts
          compradoPorTerceiro,
          compradorPedidoNome: compradoPorTerceiro ? (item.pedido?.comprador?.nome ?? null) : null,
```
Depois:
```ts
          compradoPorTerceiro,
          pedidoDeOutroComprador: deOutroComprador,
          compradorPedidoNome: compradoPorTerceiro ? (item.pedido?.comprador?.nome ?? null) : null,
```
`inscricoes-cache.service.ts:8`, Antes: `` `inscricoes:usuario:v4:${usuarioId}` `` Depois: `` `inscricoes:usuario:v5:${usuarioId}` `` (o formato de `/minhas` mudou).

Se os nomes `usuarioId` e `isAdmin` não existirem nesses escopos com esse significado, use os equivalentes já presentes na rota e registre o desvio.

- [x] **Step 6: Verde e varreduras**

Run (BackEnd): INTEGRACAO_PEDIDO com o mesmo arquivo. Expected: PASS nos 38 testes.

Run (BackEnd), um comando por vez:
```bash
grep -c "INSCRICAO_PAGA_PELO_PEDIDO_RESPONSE" src/modules/pagamentos/pagamentos.routes.ts
grep -c "pedidoDeOutroComprador(" src/modules/inscricoes/inscricoes.routes.ts
grep -c "pagamentosDoPedido" src/modules/inscricoes/inscricoes.routes.ts
grep -rn "inscricoes:usuario:v4" src || echo ok-cache-v5
```
Expected: `3`, `3` (definição e dois usos), `2` e `ok-cache-v5`.

- [x] **Step 7: Suítes completas**

Repetir os Steps 1 a 3 da Task 3.3 (`npx tsc --noEmit && npm test`, `npm run test:docker:integration`, `npm run test:docker:down`). Expected: os mesmos resultados, com 38 testes no arquivo de integração. `inscricoes-transferir.routes.test.ts` passa (ele mocka o módulo de cache).

- [x] **Step 8: Checkpoint (sem commit)**

Bloco "Checkpoint" das Regras. Expected: só os cinco arquivos de **Files** alterados nesta tarefa e nenhuma ocorrência nova na varredura.

### Task 4.5: Frontend: link de pagar só do comprador; nada de pagamento para os demais

**Files:**
- Create: `frontEnd/src/lib/pagamento-inscricao.ts`
- Modify: `frontEnd/src/types/atleta.ts` (`InscricaoAtletaDTO`)
- Modify: `frontEnd/src/app/atleta/inscricoes/page.tsx` (interface ~33-78; card ~410-413 e ~491-493)
- Modify: `frontEnd/src/components/atleta/Dashboard.tsx` (~81-84; banner ~151-153 e título do evento)
- Modify: `frontEnd/src/app/atleta/inscricoes/[id]/page.tsx` (interface; `fetchInscricao` ~258-261; render ~684-685, ~831 e ~940-948)

- [x] **Step 1: Linha de base** (frontEnd)
```bash
npx tsc --noEmit > <scratchpad>/tsc-4.5-antes.txt 2>&1
npx eslint "src/app/atleta/inscricoes/page.tsx" "src/app/atleta/inscricoes/[id]/page.tsx" "src/components/atleta/Dashboard.tsx" "src/types/atleta.ts" > <scratchpad>/eslint-4.5-antes.txt 2>&1
```

- [x] **Step 2: Criar `frontEnd/src/lib/pagamento-inscricao.ts`**
```ts
/** DN7: inscrição de pedido é paga só pelo comprador, no checkout do pedido. Fonte única das telas do atleta. */
export type PagamentoPeloPedido =
  | { tipo: "PAGAR"; href: string } // comprador, ou campo ausente (backend anterior, Spec 5.3)
  | { tipo: "DE_OUTRA_PESSOA" } // quem não é o comprador: nada de pagamento na tela
  | { tipo: "NENHUM" }; // sem pedido ou fora de RESERVADA/PENDENTE_PAGAMENTO

const STATUS_AGUARDANDO_PAGAMENTO = new Set(["RESERVADA", "PENDENTE_PAGAMENTO"]);

export function pagamentoPeloPedido(inscricao: {
  status: string;
  pedidoId?: string | null;
  pedido?: { id: string } | null;
  pedidoDeOutroComprador?: boolean;
  evento: { slug: string };
}): PagamentoPeloPedido {
  const pedidoId = inscricao.pedidoId ?? inscricao.pedido?.id ?? null;
  if (!pedidoId || !STATUS_AGUARDANDO_PAGAMENTO.has(inscricao.status)) return { tipo: "NENHUM" };
  if (inscricao.pedidoDeOutroComprador) return { tipo: "DE_OUTRA_PESSOA" };
  return { tipo: "PAGAR", href: `/eventos/${inscricao.evento.slug}/inscricao?pedidoId=${encodeURIComponent(pedidoId)}` };
}
```

- [x] **Step 3: Tipos**
- `types/atleta.ts`, em `InscricaoAtletaDTO`, depois de `isInscricaoDeTerceiro?: boolean;`: `pedidoDeOutroComprador?: boolean;`
- `atleta/inscricoes/page.tsx`, interface `Inscricao`, depois de `compradorPedidoNome?: string | null;`: `pedidoDeOutroComprador?: boolean;`
- `[id]/page.tsx`, interface `InscricaoDetalhes`, depois de `compradorPedidoNome?: string | null;`: `pedidoId?: string | null;` e `pedidoDeOutroComprador?: boolean;`

- [x] **Step 4: Minhas inscrições** (`import { pagamentoPeloPedido } from "@/lib/pagamento-inscricao";`)

Antes:
```tsx
            const pedidoPagamentoId = inscricao.pedidoId ?? inscricao.pedido?.id ?? null;
            const podePagar = ["RESERVADA", "PENDENTE_PAGAMENTO"].includes(inscricao.status) && !!pedidoPagamentoId;
            const pagamentoHref = `/eventos/${inscricao.evento.slug}/inscricao?pedidoId=${pedidoPagamentoId}`;
```
Depois:
```tsx
            const pagamentoDoPedido = pagamentoPeloPedido(inscricao);
```
Antes:
```tsx
                  {podePagar && (
                    <Link
                      href={pagamentoHref}
```
Depois:
```tsx
                  {pagamentoDoPedido.tipo === "PAGAR" && (
                    <Link
                      href={pagamentoDoPedido.href}
```
O resto do `Link` não muda. Não há aviso para quem não é o comprador.

- [x] **Step 5: Dashboard** (importar `pagamentoPeloPedido`; sem ícone novo)

Antes:
```tsx
    const inscricaoPendentePagamento = inscricoes.find((i) =>
        ["RESERVADA", "PENDENTE_PAGAMENTO"].includes(i.status) && !!(i.pedidoId ?? i.pedido?.id)
    );
    const pedidoPendenteId = inscricaoPendentePagamento?.pedidoId ?? inscricaoPendentePagamento?.pedido?.id ?? null;
```
Depois:
```tsx
    // DN7: o banner de pagar é só do comprador do pedido; para os demais, nenhum banner.
    const pendenteAPagar = inscricoes
        .map((inscricao) => ({ inscricao, pagamento: pagamentoPeloPedido(inscricao) }))
        .find(({ pagamento }) => pagamento.tipo === "PAGAR");
```
Antes:
```tsx
            {!loadingDados && inscricaoPendentePagamento && pedidoPendenteId && (
                <Link
                    href={`/eventos/${inscricaoPendentePagamento.evento.slug}/inscricao?pedidoId=${pedidoPendenteId}`}
```
Depois:
```tsx
            {!loadingDados && pendenteAPagar && pendenteAPagar.pagamento.tipo === "PAGAR" && (
                <Link
                    href={pendenteAPagar.pagamento.href}
```
No mesmo `Link`: Antes `{inscricaoPendentePagamento.evento.titulo}`, Depois `{pendenteAPagar.inscricao.evento.titulo}`.

- [x] **Step 6: Detalhe** (importar `pagamentoPeloPedido`; `Link` e `CreditCard` já são importados)

`fetchInscricao`, Antes:
```tsx
          && ["PENDENTE", "PROCESSANDO"].includes(principal.pagamento.status)
        ) {
```
Depois:
```tsx
          && ["PENDENTE", "PROCESSANDO"].includes(principal.pagamento.status)
          // DN7: o cartão do pedido é do comprador; o modal não abre sozinho para mais ninguém (admin, D9).
          && !(principal.pedidoId && principal.pedidoDeOutroComprador)
        ) {
```
Render, Antes:
```tsx
  const dateInfo = formatDate(inscricao.evento.dataEvento);
  const isPast = new Date(inscricao.evento.dataEvento) < new Date();
```
Depois:
```tsx
  const dateInfo = formatDate(inscricao.evento.dataEvento);
  const isPast = new Date(inscricao.evento.dataEvento) < new Date();
  const pagamentoDoPedido = pagamentoPeloPedido(inscricao);
```
Banner de status, Antes:
```tsx
          <p className="text-sm text-slate-500 mt-0.5 leading-snug">{statusConfig.description}</p>
```
Depois:
```tsx
          {/* DN7: a instrução de pagar não aparece para quem não é o comprador do pedido. */}
          {pagamentoDoPedido.tipo !== "DE_OUTRA_PESSOA" && (
            <p className="text-sm text-slate-500 mt-0.5 leading-snug">{statusConfig.description}</p>
          )}
```
Botão, Antes: `      {inscricao.status === "PENDENTE_PAGAMENTO" && (` (o bloco de "Realizar Pagamento").
Depois: `      {inscricao.status === "PENDENTE_PAGAMENTO" && !inscricao.pedidoId && (`. O botão não muda. Depois do `)}` que o fecha:
```tsx
      {/* DN7: inscrição de pedido só é paga pelo comprador, no checkout do pedido. */}
      {pagamentoDoPedido.tipo === "PAGAR" && (
        <Link
          href={pagamentoDoPedido.href}
          className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 bg-slate-900 hover:bg-slate-800 text-white text-base font-bold rounded-xl shadow-md shadow-slate-900/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed7424] focus-visible:ring-offset-2"
        >
          <CreditCard className="w-5 h-5" aria-hidden="true" />
          Pague sua inscrição
        </Link>
      )}
```

- [x] **Step 7: Verificação** (frontEnd)
```bash
npx tsc --noEmit
npx eslint "src/lib/pagamento-inscricao.ts" "src/app/atleta/inscricoes/page.tsx" "src/app/atleta/inscricoes/[id]/page.tsx" "src/components/atleta/Dashboard.tsx" "src/types/atleta.ts"
grep -rln "pagamentoPeloPedido" src
grep -rnE '\["RESERVADA", "PENDENTE_PAGAMENTO"\]\.includes' src/app/atleta src/components/atleta || echo ok-regra-no-helper
grep -rn "Aguardando o pagamento de" src || echo ok-sem-aviso
grep -n "—" src/lib/pagamento-inscricao.ts || echo ok-sem-travessao
npm run build
```
Expected:
- Nada novo em `tsc` e `eslint` em relação às linhas de base.
- 4 arquivos com `pagamentoPeloPedido`.
- `ok-regra-no-helper`, `ok-sem-aviso` e `ok-sem-travessao`.
- Build concluído.

- [x] **Step 8: Checkpoint (sem commit).** Expected: só os cinco arquivos de **Files**.

**Fim da Etapa 4b: revisão do Revisor; depois, revisão final integrada.**

---

## Etapa 5: Verificação manual local e checklist de deploy

### Task 5.1: Roteiro no navegador em modo mock (executado pelo usuário)

**Files:** nenhum. O Implementador não executa esta tarefa; ele só a entrega pronta ao usuário. Modo mock: nenhuma cobrança real.

- [ ] **Step 1: Subir o ambiente local em modo mock**

Na pasta BackEnd:
```powershell
npm run local:env -- --mock
npm run local:up
docker compose -f ../docker-compose.yml -f ../docker-compose.local.yml --profile local up -d mercadopago-mock
npm run dev
```
Na pasta frontEnd, em outro terminal: `npm run dev`. Abrir `http://localhost:3002`, com o DevTools aberto (abas Network e Application).

- [ ] **Step 2: Roteiro (Spec 6.3)**

| # | Ação | Esperado |
|---|---|---|
| 1 | Sem login, abrir `/eventos/<slug>/inscricao` de um evento com inscrições abertas | O `AuthGate` aparece como hoje; a aba Network não mostra chamada a `/api/pedidos` |
| 2 | Entrar por e-mail e senha; repetir com um cadastro novo; repetir com o Google | Os três voltam ao primeiro passo da inscrição, como hoje |
| 3 | Escolher um kit (isso cria o pedido) e dar refresh | O pedido vazio volta, com o cronômetro da reserva |
| 4 | Com uma inscrição no carrinho, dar refresh | Volta ao resumo |
| 5 | Copiar a URL de um pedido pendente (`?pedidoId=...`, por exemplo de "Minhas inscrições"), sair da conta, abrir a URL e entrar (e-mail; depois Google) | Depois do login, o pedido abre na fase de pagamento, sem passar por outra tela |
| 6 | Logado com outra conta, abrir a mesma URL | O carrinho recomeça; nenhum dado do pedido alheio aparece |
| 7 | Pagar um pedido por PIX no mock até confirmar; repetir com cartão e 3DS no mock | Fluxo igual ao de hoje |
| 8 | Em Application > Cookies, procurar `cp_pedido_` | Nenhum cookie com esse prefixo é criado |
| 9 | No navegador, inscrever um terceiro (opção "Para outra pessoa") | Funciona como hoje (DN2) |
| 10 | Preparação: a conta A inscreve como terceiro a conta B (e-mail e CPF de B) e não paga. Logado como B: "Minhas inscrições", Dashboard e detalhe da inscrição | A inscrição aparece na lista com o status. Não há link, banner, aviso nem modal de pagamento, e o detalhe não mostra "Realize o pagamento..." nem "Gere o pagamento...". A aba Network não mostra `POST /api/pagamentos/pix` nem `/cartao`. A resposta de `GET /api/inscricoes/<id>` traz `pagamento: null`, sem `pixCopiaECola` |
| 11 | Logado como A: "Pague sua inscrição" na lista, no banner do Dashboard e no detalhe | Abre `/eventos/<slug>/inscricao?pedidoId=` na fase de pagamento. "Realizar Pagamento" não aparece no detalhe da inscrição de pedido |
| 12 | Repetir o item 11 com a janela em 375 px | Sem rolagem horizontal |

- **Link de pedido alheio:** logado como titular (não comprador), abrir `/eventos/<slug>/inscricao?pedidoId=<pedido do comprador>`. Esperado: a página não mostra o carrinho do comprador nem quebra; segue como se não houvesse pedido no link.

- [ ] **Step 3: Voltar ao modo real**

Na pasta BackEnd: `npm run local:env` e depois `npm run dev`, que sobe o túnel e regrava a URL de notificação antes dos workers (procedimento já documentado em `docs/operations/local-development.md`).

### Task 5.2: Checklist de deploy (NÃO executado pelo Implementador)

Executado pelo usuário, ou pela sessão principal com confirmação do usuário a cada item. O Implementador e o Revisor não acessam produção.

- [ ] **1. Revisão final integrada aprovada** e diff commitado pelo usuário.
- [ ] **2. Rotas guest sem uso:** nos logs do serviço Backend no Railway, buscar `/api/inscricoes/guest` nos últimos 30 dias (ou no período de retenção disponível). Havendo chamadas, **parar**: há um consumidor externo desconhecido, e o usuário decide antes de seguir.
- [ ] **3. Carrinhos abertos sem comprador (DD3),** consulta somente leitura:
  ```sql
  SELECT count(*) FROM pedidos
  WHERE comprador_id IS NULL
    AND status IN ('RASCUNHO', 'AGUARDANDO_PAGAMENTO')
    AND expira_em > now();
  ```
  Esperado: 0 (a UI já exige login). Se for maior, aguardar a expiração ou escolher outro horário.
- [ ] **3b. Pagamentos avulsos em inscrição de pedido (D10),** consulta somente leitura:
  ```sql
  SELECT pg.status, count(*) FROM pagamentos pg
  JOIN inscricoes i ON i.id = pg.inscricao_id
  WHERE i.pedido_id IS NOT NULL AND pg.pedido_id IS NULL
  GROUP BY pg.status;
  ```
  Esperado: nenhuma linha. Linha `APROVADO`: **parar** e reportar ao usuário (pode ser cobrança em dobro antiga, caso de suporte). Linha `PENDENTE`: aguardar a expiração.
- [ ] **4. Horário de pouco movimento** (DD3): poucos carrinhos abertos; sem abertura de lote ou evento em andamento.
- [ ] **5. Frontend primeiro (DD9):** publicar o frontend. Conferir que a página de inscrição abre, que o `AuthGate` aparece sem login e que um usuário logado retoma o carrinho. O backend antigo continua aceitando o fluxo (Spec 5.3).
- [ ] **6. Backend:** publicar o serviço Backend no Railway. Não há migration. Os serviços Workers e WhatsApp Worker não dependem da mudança; seguem o processo de deploy habitual.
- [ ] **7. Verificação pós-deploy:**
  - `GET https://<api>/api/pedidos/<id-qualquer>` sem cookie responde 401;
  - `POST https://<api>/api/inscricoes/guest` responde 404;
  - uma inscrição logada de ponta a ponta conclui, no procedimento habitual de verificação de produção do usuário;
  - nas horas seguintes, acompanhar `security_events` com `event = 'FORBIDDEN_ACCESS'` e `details->>'motivo' = 'PEDIDO_ACESSO_NEGADO'`: volume alto e inesperado indica um fluxo legítimo bloqueado.
- [ ] **8. Rollback (Spec 5.3):** voltar o backend reabre as falhas, mas não quebra dados (não há migration); o frontend novo funciona com o backend antigo e pode ficar.

---

## Self-review

### 1. Cobertura da Spec

| Requisito da Spec | Tarefa |
|---|---|
| DN1, D1: login em toda rota de pedido, inscrição e pagamento do atleta | 2.2, 2.3, 2.4, 3.1 (teste do anônimo em todas as rotas: 2.4 e 3.1) |
| DN2: compra para terceiros só logado, pelo comprador | 2.3 (comprador passa da autorização em `adicionar-inscricao-terceiro`); 5.1 item 9 |
| DN3: navegação pública sem login | 4.1 (evento continua com `fetch` público); 5.1 item 1 |
| DN4: momento e fluxo de login iguais | 4.1, 4.2, 4.3; 5.1 itens 1, 2 e 5 |
| DN5: só o comprador altera; titular só lê | 1.1 (casos 4 a 6, 19 e 24); 2.3; 2.4 (titular) |
| D9: níveis de acesso ao pagamento (3DS e desafio só do pagador; `GET /pagamentos/:id` do pagador e do admin) | 3.4 (Steps 3 e 5) |
| DN5, 4.3: resposta mínima ao titular em `GET /pedidos/:id` | 3.4 (Steps 2 a 4); 4.1 Step 3 (página descarta pedido alheio); 5.1 |
| DN6, D8: admin altera com `LogAuditoria` na mesma transação; não faz ações exclusivas | 1.1 (casos 14, 15, 20 a 22 e 25); 1.2 (`registrarAlteracaoAdminPedido`); 2.4 (admin); 2.5 |
| D2, 4.2, 4.3: regra única em `pedido-acesso.ts` | 1.1, 1.2; uso em 2.2 a 3.1 |
| D3: `compradorId` só na criação | 2.2 (`/iniciar`), 2.3 (remove 1443 e 1907), 2.6 (remove 362); varredura em 3.3 |
| D4: sem constraint e sem migration | nenhuma migration em nenhuma tarefa; varredura de `compradorId` em 3.3 |
| D5: pedido sem comprador só para titular (leitura) e admin | 1.1 (casos 10 a 13, 19 e 25); 2.3 (A2/A4); 2.6 |
| D6, 4.9: frontend sem cookie, pedido do link só com usuário, retomada, guarda em `iniciarPedido` | 4.1 |
| 4.9 item 5: `redirect` com a query | 4.2 |
| D7, 4.8: rotas guest removidas, com portão nos logs | 3.2; 5.2 item 2 |
| 4.4: tabela de rotas, bloqueio de pagamento em andamento | 2.2 a 2.4 (bloqueio testado em 2.4); 3.1 |
| 4.4: serviços de cortesia | 2.6 |
| 4.5: `/retomar` | 2.2 |
| 4.6: contrato de erros (401, 404, 403 `PEDIDO_ACESSO_NEGADO`, 409 `PAYMENT_IN_PROGRESS`, 403 `WRONG_USER`, 404 guest) | 1.2; testes de 2.2 a 3.2 |
| 4.7, DD3: cookie legado expirado pelo servidor | 1.2 (`limparCookiesPedidoLegado`), 2.2 (hook e teste) |
| 4.10: impactos (links, 3DS, transferências, PDV, várias abas) | 5.1; matriz 1 e 2 (transferências); integração completa em 3.3 |
| 4.11: observabilidade | 1.2 (`logSecurityEvent`); 2.5 (`LogAuditoria`); 5.2 item 7 |
| 5.2, 5.3, DD9: transição, ordem de deploy e rollback | 5.2 itens 3 a 8 |
| 6.1: unidade da regra | 1.1, 1.2 |
| 6.2: integração, testes 1 a 19 | 1: 2.4; 2: 2.2; 3 a 6: 2.3; 7: 2.2; 8: 2.3 e 2.4; 9: 2.4; 10: 3.1; 11 e 12: 2.2; 13: 3.2; 14: 2.4; 15, 16 e 18: 2.5; 17: 2.3 e 2.4; 19: 2.6 |
| 6.3: regressão e varreduras | 3.3, 4.3, 5.1 |

| Critério de aceite | Tarefa |
|---|---|
| 1. Login em todas as rotas; anônimo 401 sem dados e sem efeito | 2.4, 3.1, 3.3 |
| 2. Regra só em `pedido-acesso.ts`; pagamentos delegam | 1.2, 2.2 a 2.4, 3.1 |
| 3. Helpers antigos e cópia da regra em `GET /pagamentos/:id` removidos | 2.4 (Step 9), 3.1 (Step 4), 3.3 |
| 4. `compradorId` só na criação; A2, A3 e A4 sem efeito | 2.3, 2.6, 3.3 |
| DN7, D10: avulso recusa inscrição de pedido | 4.4 (Steps 2 a 4); 5.2 item 3b |
| DN7, D11, 4.12: link de pagar só do comprador; nada para os demais | 4.4 (Step 5), 4.5; 5.1 itens 10 a 12 |
| D12: pagamento do pedido só ao comprador (admin no detalhe) | 4.4 (Steps 2 e 5); 5.1 item 10 |
| 6.2: testes 22 a 25 | 4.4 (o 24 e o 25 no mesmo teste, porque o cache de /minhas é por usuário) |
| Critérios 16 a 18 | 4.4, 4.5 e 5.1 |
| 5. Comprador inclui sem cookie; titular só lê | 2.3, 2.4 |
| 6. 25 casos da matriz | 1.1 |
| 7. Auditoria de admin na mesma transação; rollback; sem tabela nova | 2.4, 2.5 |
| 8. `/retomar` sem cookie, com pedido vazio, sem busca por CPF ou pré-vínculo | 2.2 |
| 9. Cookie `cp_pedido_*` expirado pelo servidor | 2.2 |
| 10. Rotas guest 404 e módulo removido | 3.2 |
| 11. Frontend sem cookie; pedido do link na tela de carregamento; `AuthGate` igual | 4.1, 4.3, 5.1 |
| 12. Google preserva `?pedidoId=` | 4.2, 5.1 item 5 |
| 13. Nenhuma migration | todas (nenhuma tarefa cria migration) |
| 14. `npm test`, integração, lint e build | 3.3, 4.1, 4.2, 4.3 |

### 2. Placeholders

Busca no Plan por "TBD", "TODO", "implementar depois", "tratar casos de borda" e "semelhante à Task": nenhuma ocorrência. `<scratchpad>` (Task 4.1) e `<api>`/`<id-qualquer>`/`<slug>` (Etapa 5) são valores que só existem na execução (pasta da delegação, host de produção, evento escolhido pelo usuário), não lacunas de conteúdo.

### 3. Consistência de tipos e nomes

`AcaoPedido` (`LEITURA`, `ALTERACAO`, `EXCLUSIVA_COMPRADOR`, `INCLUSAO_INSCRICAO`), `DecisaoPermitida.exigeAuditoriaAdmin`, `autorizarPedido(request, reply, pedidoId, { acao, bloquearSePagamentoEmAndamento })`, `filtrarPedidoParaResposta(pedido, decisao): Partial<T>` (lista de permissão do titular na Task 3.4), `acessoAoPedidoDoPagamento(db, usuario, pedidoId)` (substitui `podeAcessarPedidoDoPagamento` na Task 3.4, usado só por `nivelDeAcessoAoPagamento`), `limparCookiesPedidoLegado(request, reply)` e `registrarAlteracaoAdminPedido(tx, request, { pedidoId, tipo, descricao, dadosAntes, dadosDepois })` são definidos nas Tasks 1.1 e 1.2 e usados com a mesma assinatura nas Tasks 2.2 a 3.1. As fixtures (`chamar`, `criarPedido`, `criarInscricao`, `estadoDoPedido`, `criarCupomPublico`, `criarPagamentoDoPedido`, `criarTentativaEmAndamento`, `cookiesDaResposta`, `limparFixtures`) são definidas na Task 2.1 (`criarPagamentoCartaoAguardando3ds` e `pedidoId: string | null` em `criarInscricao` na Task 3.4) e importadas no cabeçalho criado na Task 2.2. Contagem de testes de integração: 5, 13, 18, 22, 23, 25, 27 e 32, nessa ordem.

### 4. Desvios em relação à Spec

1. **`/retomar` devolve só pedido do comprador.** A Spec 4.5 também incluía o pedido em que o usuário é titular por `usuarioId`. Com DN5, o titular não comprador não altera nem paga o pedido; retomá-lo na página de inscrição levaria a um checkout que responde 403.
2. **Os dois `GET` de cortesia usam `EXCLUSIVA_COMPRADOR`**, não `LEITURA` (Spec 4.4). Os serviços (`opcoesCortesiaCheckout`, `removerCortesiaCheckout` em prévia) já exigem o comprador; com `LEITURA`, titular e admin passariam pela rota e cairiam num 403 do serviço. O comportamento observável é o mesmo, e a regra fica num lugar só.
3. **Evento de segurança:** a negativa usa o tipo existente `FORBIDDEN_ACCESS`, com `details.motivo = "PEDIDO_ACESSO_NEGADO"`, em vez de um tipo novo (Spec 4.11). `FORBIDDEN_ACCESS` já é sempre registrado por `logSecurityEvent`, inclusive para admin.
4. **A autorização vem antes da validação do corpo e da flag de cortesia.** Quem não tem direito recebe 401 ou 403 antes de 400 ou 503. A Spec não fixava a ordem; autorizar antes de qualquer trabalho evita revelar detalhes de validação a quem não tem acesso.
5. **Os `include` das rotas de pagamento não foram enxugados** (a Spec diz que "podem sair"); manter reduz o diff.
6. **Testes:** um único arquivo de integração, com numeração própria (mapa na seção 1). O caminho permitido do comprador nas rotas de inclusão e no checkout é provado pelo 400 do Zod (autorização passou), não por uma inscrição completa, para o teste não depender de DNS de e-mail, kit e capacidade; o fluxo completo fica no roteiro manual 5.1 e na suíte de regressão. Em `refresh-status`, o teste cobre 401 e 403, não o 200, para não chamar o gateway. `3ds-complete` não chama o gateway; a Task 3.4 cobre o 202 do pagador e o 403 de titular e admin.
7. **`type Tx = any`** em `pedido-acesso.ts`, seguindo `reservation.service.ts` e `checkout-cortesia.service.ts`: o client estendido do Prisma não é atribuível a `Prisma.TransactionClient`.
8. **(Execução, Etapas 1 a 3) Fixture `criarEvento` com `possuiKit: false`.** O trigger de capacidade (`KIT_OBRIGATORIO_EVENTO`) rejeita inscrição com `kitId: null` quando `possui_kit` é `true`, o padrão do `Evento`.
9. **(Execução) Um evento novo por pedido de teste.** O índice único `inscricoes_evento_usuario_ativas_idx` (evento, usuário) impede a mesma conta de ter duas inscrições ativas no mesmo evento. `pedidoDoCompradorComTitular()` cria um evento próprio a cada chamada e o devolve; o teste de cupom aplicado por admin cria o cupom nesse evento.
10. **(Execução) Comentários reescritos para as varreduras da Task 3.3 não casarem com texto de comentário:** `pedidos.routes.ts` ("cookie legado de pedido", no lugar de `cp_pedido_{slug}`) e `pedido-acesso.ts` ("regra de visibilidade anterior", no lugar do nome do helper removido). O comentário do `/iniciar` passou a "Exige login; compradorId = usuário da sessão".
11. **(Execução) A varredura do Step 5 da Task 3.2** (`grep ... "guestRegistration\|inscricoes/guest\|inscricoesGuestRoutes"`) também casa com o próprio teste das rotas removidas, que cita a URL `/api/inscricoes/guest`. A conferência vale para o código de produção (sem ocorrência fora do teste); a varredura da Task 3.3 (`inscricoes-guest|inscricoesGuestRoutes`) não tem esse problema.
12. **(Execução) Testes adicionais** em `pedido-acesso.integration.test.ts` (Spec 6.2.15, 6.2.16 e 6.2.19): falha da auditoria em `POST /cupom` desfaz a aplicação (500, pedido inalterado, sem `LogAuditoria`, `quantidadeUsada` 0), `userAgent` e `ipAddress` gravados no registro de auditoria e `POST /:pedidoId/cortesia` em pedido sem comprador (403). Total: 30 testes de integração no arquivo (os 27 do Plan mais 3).
13. **(Execução) Ambiente:** com o cwd do shell em `c:\...` (drive em minúscula), o Vitest falha em todos os arquivos com `Cannot read properties of undefined (reading 'config')`. Rodar com o drive em maiúscula (`C:\...`) resolve; não é defeito do código.
14. **(Execução) Gate de deploy das rotas guest:** a remoção no código foi feita; a contagem de chamadas a `/api/inscricoes/guest` nos logs do Railway continua no checklist de deploy (Task 5.2), antes do deploy.
15. **(Execução, Task 3.4) Contagem:** o arquivo de integração termina com 35 testes (os 32 previstos mais os 3 de cobertura adicional do desvio 12), não 32.
16. **(Execução, Task 3.4) Evento próprio no teste da inscrição avulsa:** `outro` já tem inscrição ativa no evento global (Task 2.6), e o índice `inscricoes_evento_usuario_ativas_idx` impede a segunda; o teste cria `eventoAvulso` com `criarEvento`.
17. **(Execução, Task 3.4) Parte do frontend** (Task 4.1 Step 3, `carregarPedido` descarta pedido de outro comprador) fica para a Etapa 4.
18. **(Execução, delta) Aplicação nos documentos:** na Spec, D9 foi inserido depois de D7 (que no arquivo vem depois de D8), os itens 20 e 21 de 6.2 vão depois do 19 e o item de 4.9 entrou como item 9 numerado. O critério de aceite 2 da Spec (seção 8) ainda cita `podeAcessarPagamento` e `podeAcessarPedidoDoPagamento`; está desatualizado em relação a D9, sem efeito no código.
19. **(Execução, Etapa 4) `slug` saiu das dependências** de dois `useCallback` de `page.tsx` (`[pedido?.id]` e `[pedido, cupomCodigo, carregarPedido]`): com o cookie removido ele ficou sem uso e o lint apontaria dependência desnecessária. O aviso `installmentQuote` já existia na linha de base.
20. **(Execução, Etapa 4) Polling de status para de insistir em 403 e 404** (`useLocalPaymentStatusPolling.ts`, 3 linhas): sem acesso ao pagamento (D9) ou pagamento inexistente, o laço de 5 s não repete. O titular não recebe 403 em `/status` (recebe 200 com `action: null`), então é só defesa contra laço infinito. Fora da lista de arquivos do Plan.
21. **(Execução, Etapa 4) Efeito do titular na tela:** com `carregarPedido` descartando pedido de outro comprador, o titular que abre `?pedidoId=` de um pedido já `CONFIRMADO` do comprador deixa de ver a `ConfirmadoView` e cai no carrinho vazio (retomada normal). É a consequência prevista do desvio 17 e da Spec 4.9 item 9; a área do atleta continua mostrando a inscrição dele.
22. **(Execução, Etapa 4b) `usuarioId` e `isAdmin`** existem com esse significado nas rotas `GET /:id` e `/minhas` de `inscricoes.routes.ts` (`request.usuario!.id` e `tipo === 'ADMIN'`); nenhum equivalente foi necessário.
23. **(Execução, Etapa 4b) Finais de linha mistos:** `inscricoes.routes.ts` mistura CRLF (3059 linhas) e LF (10 linhas) desde o commit anterior; as substituições casaram com `\r?\n` e preservaram o final de linha de cada trecho, sem reescrever o arquivo.
24. **(Execução, Etapa 4b) Varredura de segredo:** passou de 3 para 4 ocorrências. A nova é o `token: 'tok-de-teste'` do corpo de teste do `/cartao` (valor fictício do próprio Plan), não é segredo.
25. **(Execução, Etapa 4b) Contagem:** o arquivo de integração termina com 38 testes (os 35 anteriores mais os 3 da Task 4.4); a base de lint do frontend nos arquivos da 4.5 é de 7 problemas (2 erros e 5 avisos) que já existiam e não mudaram.

### 5. Riscos remanescentes

- **Cupom aplicado por admin é validado com o `usuarioId` do admin** (comportamento atual de `validarCupomParaPedido`). Cupons restritos a usuários selecionados podem ser recusados ou aceitos pelo admin, não pelo comprador. Fora do escopo; registrar como recomendação separada se o painel passar a usar essa rota.
- **Limite por IP no `inject`:** as rotas de checkout e de finalizar cortesia têm `max: 5` por minuto e o arquivo de integração usa até 5 chamadas de cada. Novos testes nessas rotas devem ir para outro arquivo ou usar outro pedido e esperar a janela.
- **`GET /pedidos/:id` com efeito colateral:** em `AGUARDANDO_PAGAMENTO` sem pagamento em andamento, a leitura reabre o pedido (`reabrirPedidoParaRetry`), inclusive quando quem lê é o titular ou o admin. É o comportamento anterior, idempotente e sem dado pessoal; fora do escopo. Recomendação separada: mover a reabertura para o worker de expiração ou restringi-la ao comprador.
- **Página do atleta (`atleta/inscricoes/[id]`):** se o titular abrir a própria inscrição de um pedido com cartão do comprador em `PENDENTE`/`PROCESSANDO`, o modal de acompanhamento pode abrir; com `action: null`, nenhum desafio 3DS aparece e `3ds-complete` não é chamado. Comportamento visual anterior; conferir no roteiro 5.1 se houver caso real. Resolvido na Task 4.5: o modal não abre sozinho para quem não é o comprador, e o titular não recebe o pagamento do pedido (D12).
