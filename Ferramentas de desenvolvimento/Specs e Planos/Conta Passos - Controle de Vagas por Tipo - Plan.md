# Conta Passos - Controle de Vagas por Tipo - Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).
> **Regras do projeto:** não fazer commit nem staging (não há passos de commit). Não criar migration nem rodar migration em produção. Tailwind só com classes estáticas (lookup maps ou strings literais completas). Sem travessão no texto de interface. Padrões anti-overflow mobile.

**Spec:** [[Conta Passos - Controle de Vagas por Tipo - Spec]] (aprovada; D2 confirmada, aviso de reabertura mantido, kit inativo sem selo).

**Objetivo:** a tela `/admin/eventos/[id]/controle-de-vagas` mostra, por kit, cada tipo de inscrição, a cortesia e as inscrições sem tipo, com total e consumidas. O kit mostra a soma dessas linhas.

**Arquitetura:**
- **Backend:** acrescenta `legadasAtivas` por kit em `GET /eventos/admin/:id/vagas`. A cortesia confirmada passa a contar as inscrições ocultas (D2).
- **Frontend:**
  - função pura `resumoVagasDoKit` em `lib/controle-vagas.ts`, único lugar das regras de total, consumidas, percentual, faixa e esgotado;
  - a página só busca e renderiza.

**Stack:** Fastify + Prisma + Vitest (BackEnd); Next.js 16 App Router + React 19 + Tailwind 4 + Vitest/happy-dom/Testing Library (frontEnd).

**Etapas para o ciclo Implementador/Revisor:**
- **Etapa 1, Backend:** Tarefas 1 e 2.
- **Etapa 2, Função pura:** Tarefas 3 e 4.
- **Etapa 3, Página:** Tarefas 5, 6 e 7 (verificação final incluída).

**Pré-requisito pendente (decisão do Pedro antes da Etapa 1):**
- O Docker de teste aplica todas as migrations da pasta, inclusive a de contração `20261218100000_tipos_inscricao_contract`. Ela está no `.gitignore` (commit `8b66c50`), mas continua no disco.
- Ainda não foi conferido se o `Dockerfile.test` a exclui.
- Antes de rodar a integração, confirmar com o Pedro se o banco de teste descartável local pode ficar no estado da Fase 2. Nenhuma migration é criada e nada roda em produção.

**Nota da sessão principal (texto de interface):**
- `detalheConsumidas` e `textoPrincipalDaLinha` geram "1 confirmadas" e "1 ativas" quando o número é 1. Tratar o singular ("1 confirmada", "1 ativa", "1 consumida") na Tarefa 6.
- Os testes da Tarefa 5 usam valores no plural e continuam válidos.

---

## Estrutura de arquivos

| Arquivo | Ação | Responsabilidade |
|---|---|---|
| `BackEnd/src/modules/eventos/eventos.routes.ts` (rota `GET /admin/:id/vagas`, ~773-964) | modificar | Expor `legadasAtivas`; contar a cortesia confirmada sem filtro de visibilidade |
| `BackEnd/src/modules/eventos/__tests__/controle-vagas.integration.test.ts` | modificar | Testes de `legadasAtivas`, das ocultas e da invariante |
| `frontEnd/src/lib/controle-vagas.ts` | criar | Kit da API vira resumo de vagas |
| `frontEnd/src/lib/__tests__/controle-vagas.test.ts` | criar | Testes unitários |
| `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/page.tsx` | modificar | Título, aviso e cartões por kit |
| `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/__tests__/page.test.tsx` | criar | Teste de componente da página |

---

## Etapa 1: Backend

### Tarefa 1: Testes de integração de `legadasAtivas`, ocultas e invariante

**Arquivos:**
- Teste: `BackEnd/src/modules/eventos/__tests__/controle-vagas.integration.test.ts`

**Pré-requisito do ambiente** (banco de teste descartável local, nunca produção):

```bash
cd BackEnd
npm run test:docker:up
npm run test:docker:migrate
```

`test:docker:migrate` aplica as migrations existentes só no Postgres de teste do Docker. Ver o pré-requisito pendente no topo deste documento: confirmar com o Pedro antes.

- [ ] **Passo 1: deixar o helper `inscrever` marcar a inscrição como oculta.** Substituir a assinatura e o objeto `dados` do helper (linhas 15-29):

```ts
async function inscrever(
  c: Cenario,
  tipo: TipoInscricao | null,
  { tipoVaga = 'VENDA', status = 'CONFIRMADA', ocultarRelatorios = false }: {
    tipoVaga?: 'VENDA' | 'CORTESIA'; status?: 'CONFIRMADA' | 'RESERVADA'; ocultarRelatorios?: boolean;
  } = {},
) {
  const n = randomUUID().slice(0, 8);
  const dados: Prisma.InscricaoUncheckedCreateInput = {
    eventoId: c.evento.id, categoriaId: c.evento.categoriaId, kitId: c.kit.id, nomeAtleta: `Atleta ${n}`,
    cpf: cpfValido(), email: `vagas-${n}@example.test`, telefone: '61999999999', dataNascimento: new Date('1990-01-01'),
    sexo: 'NAO_INFORMAR', valorInscricao: 5000, valorFinal: 5000, valorTaxaServico: 0, status, tipoVaga, tipoInscricao: tipo,
    ocultarRelatorios,
    ...(tipoVaga === 'CORTESIA' ? { origemCortesia: 'MANUAL' as const } : {}),
    ...(tipo === null ? { tipoPrecoKit: 'MEIA' as const, categoriaEspecialKit: 'prof_saude' } : {}),
  };
  return db.inscricao.create({ data: dados });
}
```

- [ ] **Passo 2: incluir as asserções de `legadasAtivas` nos testes existentes.**
  - No primeiro teste ("INTEIRA 2 + SOLIDARIA 5..."), depois do `toMatchObject`: `expect(kit.legadasAtivas).toBe(0);`
  - No teste "uma legada ativa soma 1...", depois do `toMatchObject`:

```ts
    expect(kit.legadasAtivas).toBe(1);
    // Invariante da Spec (D6): a capacidade do kit é a soma das cotas mais as legadas expostas.
    const somaCotas = kit.tipos.reduce((s: number, t: { quantidade: number }) => s + t.quantidade, 0);
    expect(kit.quantidade).toBe(somaCotas + kit.legadasAtivas);
```

- [ ] **Passo 3: acrescentar o teste das ocultas (D2)** antes do `});` final da suíte:

```ts
  it('inscrições ocultas dos relatórios consomem vaga: contam nos tipos, nas legadas e na cortesia', async () => {
    const c = await cenarioKit({ cotas: COTAS_SO_INTEIRA_E_SOLIDARIA });
    await db.kit.update({ where: { id: c.kit.id }, data: { quantidadeCortesia: 3 } });
    await inscrever(c, 'INTEIRA', { ocultarRelatorios: true });
    await inscrever(c, null, { ocultarRelatorios: true });
    await inscrever(c, 'INTEIRA', { tipoVaga: 'CORTESIA' });
    await inscrever(c, 'INTEIRA', { tipoVaga: 'CORTESIA', ocultarRelatorios: true });

    const kit = await vagasDoKit(c);
    const porTipo = Object.fromEntries(kit.tipos.map((t: { tipo: string }) => [t.tipo, t]));
    expect(porTipo.INTEIRA.confirmadas).toBe(1);
    expect(kit.legadasAtivas).toBe(1);
    expect(kit.cortesia).toMatchObject({ vagas: 3, confirmadas: 2, restantes: 1 });
  });
```

- [ ] **Passo 4: rodar e ver falhar.**

```bash
cd BackEnd
docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/modules/eventos/__tests__/controle-vagas.integration.test.ts
```

Esperado: FAIL em `legadasAtivas` (`undefined`) e em `cortesia.confirmadas` (1 em vez de 2). `porTipo.INTEIRA.confirmadas` já passa, porque os contadores dos tipos já incluem as ocultas.

### Tarefa 2: Implementar no endpoint

**Arquivos:**
- Modificar: `BackEnd/src/modules/eventos/eventos.routes.ts`

- [ ] **Passo 1: contar a cortesia confirmada sem o filtro de visibilidade.** Trocar a consulta `cortesiasConfirmadasPorKit` (~843-852) por:

```ts
        // Capacidade: inscrição oculta dos relatórios também ocupa a vaga de cortesia (Spec D2). Mesmo critério das legadas e dos contadores dos tipos.
        prisma.inscricao.groupBy({
          by: ['kitId'],
          where: { eventoId: id, tipoVaga: 'CORTESIA', status: 'CONFIRMADA', kitId: { not: null } },
          _count: { id: true },
        }),
```

- [ ] **Passo 2: expor `legadasAtivas`.** No `kitsComVendas.map` (~878-903):
  - substituir `const cotas = resumirCotasDoKit(kit.tipos, legadasPorKit.get(kit.id) ?? 0, kit.economicaLigada);` por:

```ts
        const legadasAtivas = legadasPorKit.get(kit.id) ?? 0;
        const cotas = resumirCotasDoKit(kit.tipos, legadasAtivas, kit.economicaLigada);
```

  - no objeto retornado, logo depois de `economicaLigada: kit.economicaLigada,`, acrescentar:

```ts
          legadasAtivas,
```

  Não remover nenhum outro campo (Spec D11).

- [ ] **Passo 3: rodar a integração.** Mesmo comando da Tarefa 1, Passo 4. Esperado: PASS em todos os testes do arquivo.

- [ ] **Passo 4: unitários e typecheck do backend.**

```bash
cd BackEnd
npm test
npx tsc --noEmit
```

Esperado: tudo verde, sem erros de tipo.

---

## Etapa 2: Função pura

### Tarefa 3: Testes de `resumoVagasDoKit`

**Arquivos:**
- Teste: `frontEnd/src/lib/__tests__/controle-vagas.test.ts`

- [ ] **Passo 1: escrever os testes.**

```ts
import { describe, expect, it } from 'vitest';
import { faixaDoPercentual, resumoVagasDoKit, type CotaTipoVagasApi, type KitVagasApi } from '../controle-vagas';
import type { TipoInscricao } from '../tipo-inscricao';

const cota = (tipo: TipoInscricao, quantidade: number | null, confirmadas = 0, reservadas = 0): CotaTipoVagasApi =>
  ({ tipo, quantidade, confirmadas, reservadas });

const kitBase = (extra: Partial<KitVagasApi> = {}): KitVagasApi => ({
  id: 'k1', nome: 'Kit Atleta', economicaLigada: true, participaCapacidadeVenda: true, legadasAtivas: 0,
  cortesia: { vagas: 0, confirmadas: 0, reservadas: 0 },
  tipos: [cota('INTEIRA', 2, 1, 1), cota('SOLIDARIA', 5, 2), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
  ...extra,
});

const somaTotais = (r: ReturnType<typeof resumoVagasDoKit>) => r.linhas.reduce((s, l) => s + (l.total ?? 0), 0);
const somaConsumidas = (r: ReturnType<typeof resumoVagasDoKit>) => r.linhas.reduce((s, l) => s + l.consumidas, 0);

describe('resumoVagasDoKit', () => {
  it('soma tipos e cortesia no kit, na ordem do editor (cortesia depois da Meia PcD)', () => {
    const r = resumoVagasDoKit(kitBase({ cortesia: { vagas: 3, confirmadas: 1, reservadas: 0 } }));
    expect(r.linhas.map((l) => l.chave)).toEqual(['INTEIRA', 'SOLIDARIA', 'MEIA_IDOSO', 'MEIA_PCD', 'CORTESIA', 'ECONOMICA']);
    expect(r).toMatchObject({ total: 10, consumidas: 5, confirmadas: 4, emPagamento: 1, semTipo: 0, percentual: 50, faixa: 'NORMAL', esgotado: false });
    expect(r.total).toBe(somaTotais(r));
    expect(r.consumidas).toBe(somaConsumidas(r));
    const inteira = r.linhas[0];
    expect(inteira).toMatchObject({ estado: 'COM_LIMITE', rotulo: 'Inteira', total: 2, consumidas: 2, confirmadas: 1, emPagamento: 1, percentual: 100, faixa: 'CRITICA', esgotada: true });
    expect(r.linhas[4]).toMatchObject({ rotulo: 'Cortesia', estado: 'COM_LIMITE', total: 3, consumidas: 1 });
  });

  it('linha com total 0 mostra 0 de 0 sem barra e nunca esgotada', () => {
    const meiaIdoso = resumoVagasDoKit(kitBase()).linhas[2];
    expect(meiaIdoso).toMatchObject({ total: 0, consumidas: 0, percentual: null, faixa: null, esgotada: false });
  });

  it('legadas viram a linha "Sem tipo (anteriores)" dentro da soma, só quando existem', () => {
    expect(resumoVagasDoKit(kitBase()).linhas.some((l) => l.chave === 'SEM_TIPO')).toBe(false);
    const r = resumoVagasDoKit(kitBase({ legadasAtivas: 2 }));
    const ultima = r.linhas[r.linhas.length - 1];
    expect(ultima).toMatchObject({ chave: 'SEM_TIPO', rotulo: 'Sem tipo (anteriores)', estado: 'SEM_COTA', total: 2, consumidas: 2, percentual: null, esgotada: false });
    expect(r).toMatchObject({ total: 9, consumidas: 6, confirmadas: 3, emPagamento: 1, semTipo: 2 });
    expect(r.confirmadas + r.emPagamento + r.semTipo).toBe(r.consumidas);
  });

  it('Econômica desligada: total = consumidas, sem barra, sem inflar o kit', () => {
    const r = resumoVagasDoKit(kitBase({
      economicaLigada: false,
      tipos: [cota('INTEIRA', 2, 1, 1), cota('SOLIDARIA', 5, 2), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 50, 3)],
    }));
    expect(r.linhas.find((l) => l.chave === 'ECONOMICA')).toMatchObject({ estado: 'DESLIGADA', total: 3, consumidas: 3, percentual: null, esgotada: false });
    expect(r.total).toBe(10);
  });

  it('Inteira sem limite: kit sem total, sem percentual e sem esgotado', () => {
    const r = resumoVagasDoKit(kitBase({
      tipos: [cota('INTEIRA', null, 4), cota('SOLIDARIA', 5, 2), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
    }));
    expect(r.linhas[0]).toMatchObject({ estado: 'SEM_LIMITE', total: null, consumidas: 4, percentual: null, esgotada: false });
    expect(r).toMatchObject({ total: null, consumidas: 6, percentual: null, faixa: null, esgotado: false, semCotasPorTipo: false });
  });

  it('cortesia cheia esgota a linha; o kit só esgota com todas as linhas cheias', () => {
    const parcial = resumoVagasDoKit(kitBase({ cortesia: { vagas: 2, confirmadas: 1, reservadas: 1 } }));
    expect(parcial.linhas.find((l) => l.chave === 'CORTESIA')).toMatchObject({ esgotada: true, percentual: 100 });
    expect(parcial.esgotado).toBe(false);
    const cheio = resumoVagasDoKit(kitBase({
      tipos: [cota('INTEIRA', 2, 2), cota('SOLIDARIA', 1, 1), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
      cortesia: { vagas: 1, confirmadas: 1, reservadas: 0 },
    }));
    expect(cheio).toMatchObject({ total: 4, consumidas: 4, percentual: 100, faixa: 'CRITICA', esgotado: true });
  });

  it('kit sem linhas de tipo: sem total, com cortesia e legadas visíveis', () => {
    const r = resumoVagasDoKit(kitBase({ tipos: [], legadasAtivas: 1, cortesia: { vagas: 1, confirmadas: 0, reservadas: 0 } }));
    expect(r.linhas.map((l) => l.chave)).toEqual(['CORTESIA', 'SEM_TIPO']);
    expect(r).toMatchObject({ semCotasPorTipo: true, total: null, consumidas: 1, percentual: null, esgotado: false });
  });

  it('kit fora da capacidade do evento e sem vagas livres (como um kit inativo com inscrições): mesma regra', () => {
    const r = resumoVagasDoKit(kitBase({
      participaCapacidadeVenda: false,
      tipos: [cota('INTEIRA', 3, 3), cota('SOLIDARIA', 0), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
    }));
    expect(r).toMatchObject({ total: 3, consumidas: 3, esgotado: true });
    expect(r.total).toBe(somaTotais(r));
  });

  it('percentual arredonda para baixo: 3192 de 3204 fica em 99, sem esgotar', () => {
    const r = resumoVagasDoKit(kitBase({
      tipos: [cota('INTEIRA', 3204, 3192), cota('SOLIDARIA', 0), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
    }));
    expect(r.linhas[0]).toMatchObject({ percentual: 99, esgotada: false });
    expect(r).toMatchObject({ percentual: 99, esgotado: false });
  });
});

describe('faixaDoPercentual', () => {
  it('abaixo de 70 normal, 70 a 89 alerta, 90 ou mais crítica, null sem barra', () => {
    expect(faixaDoPercentual(69)).toBe('NORMAL');
    expect(faixaDoPercentual(70)).toBe('ALERTA');
    expect(faixaDoPercentual(89)).toBe('ALERTA');
    expect(faixaDoPercentual(90)).toBe('CRITICA');
    expect(faixaDoPercentual(null)).toBeNull();
  });
});
```

- [ ] **Passo 2: rodar e ver falhar.**

```bash
cd frontEnd
npx vitest run src/lib/__tests__/controle-vagas.test.ts
```

Esperado: FAIL, porque o módulo `../controle-vagas` não existe.

### Tarefa 4: Implementar `lib/controle-vagas.ts`

**Arquivos:**
- Criar: `frontEnd/src/lib/controle-vagas.ts`

- [ ] **Passo 1: escrever o módulo.**

```ts
import { ocupacaoDaCota } from '@/lib/lotes-kit';
import { rotuloTipo, TIPOS_INSCRICAO, type TipoInscricao } from '@/lib/tipo-inscricao';

/** Cota de um tipo como vem de `GET /eventos/admin/:id/vagas` (contadores do banco; incluem inscrições ocultas dos relatórios). */
export interface CotaTipoVagasApi {
  tipo: TipoInscricao;
  quantidade: number | null;
  reservadas: number;
  confirmadas: number;
}

/** Campos do kit que o controle de vagas usa. O endpoint manda mais campos, que a tela não lê (Spec D11). */
export interface KitVagasApi {
  id: string;
  nome: string;
  tipos: CotaTipoVagasApi[];
  economicaLigada: boolean;
  participaCapacidadeVenda: boolean;
  /** Inscrições de venda sem tipo (anteriores à v2) que ainda ocupam vaga. */
  legadasAtivas: number;
  cortesia: { vagas: number; confirmadas: number; reservadas: number };
}

export type ChaveLinhaVagas = TipoInscricao | 'CORTESIA' | 'SEM_TIPO';
export type EstadoLinhaVagas = 'COM_LIMITE' | 'SEM_LIMITE' | 'DESLIGADA' | 'SEM_COTA';
export type FaixaOcupacao = 'NORMAL' | 'ALERTA' | 'CRITICA';

export interface LinhaVagas {
  chave: ChaveLinhaVagas;
  rotulo: string;
  estado: EstadoLinhaVagas;
  /** null só em SEM_LIMITE. */
  total: number | null;
  consumidas: number;
  confirmadas: number;
  emPagamento: number;
  /** null quando a linha não tem barra (sem limite, desligada, sem cota ou total 0). */
  percentual: number | null;
  faixa: FaixaOcupacao | null;
  esgotada: boolean;
}

export interface ResumoVagasKit {
  linhas: LinhaVagas[];
  /** null com alguma linha sem limite ou sem nenhuma cota por tipo. */
  total: number | null;
  semCotasPorTipo: boolean;
  consumidas: number;
  confirmadas: number;
  emPagamento: number;
  /** Consumidas pelas inscrições sem tipo: confirmadas + emPagamento + semTipo = consumidas. */
  semTipo: number;
  percentual: number | null;
  faixa: FaixaOcupacao | null;
  esgotado: boolean;
}

const LIMITE_ALERTA = 70;
const LIMITE_CRITICO = 90;

/** Mesma ordem do editor de cotas: a cortesia logo depois da Meia PcD. */
const ORDEM_DAS_LINHAS: readonly (TipoInscricao | 'CORTESIA')[] =
  TIPOS_INSCRICAO.flatMap((tipo) => (tipo === 'MEIA_PCD' ? [tipo, 'CORTESIA' as const] : [tipo]));

/** Arredonda para baixo: 100% só quando a linha está de fato cheia. */
function percentualDe(consumidas: number, total: number | null): number | null {
  if (total === null || total <= 0) return null;
  return Math.min(100, Math.floor((consumidas / total) * 100));
}

export function faixaDoPercentual(percentual: number | null): FaixaOcupacao | null {
  if (percentual === null) return null;
  if (percentual >= LIMITE_CRITICO) return 'CRITICA';
  if (percentual >= LIMITE_ALERTA) return 'ALERTA';
  return 'NORMAL';
}

function linhaComLimite(chave: ChaveLinhaVagas, rotulo: string, total: number, confirmadas: number, emPagamento: number): LinhaVagas {
  const consumidas = confirmadas + emPagamento;
  const percentual = percentualDe(consumidas, total);
  return {
    chave, rotulo, estado: 'COM_LIMITE', total, consumidas, confirmadas, emPagamento,
    percentual, faixa: faixaDoPercentual(percentual), esgotada: total > 0 && consumidas >= total,
  };
}

function linhaSemBarra(chave: ChaveLinhaVagas, rotulo: string, estado: Exclude<EstadoLinhaVagas, 'COM_LIMITE'>, total: number | null, confirmadas: number, emPagamento: number, consumidas: number): LinhaVagas {
  return { chave, rotulo, estado, total, consumidas, confirmadas, emPagamento, percentual: null, faixa: null, esgotada: false };
}

function linhaDoTipo(cota: CotaTipoVagasApi, economicaLigada: boolean): LinhaVagas {
  const rotulo = rotuloTipo(cota.tipo);
  const consumidas = ocupacaoDaCota(cota);
  // Econômica desligada conta só a ocupação, como a capacidade de venda (resumirCotasDoKit, D-E6).
  if (cota.tipo === 'ECONOMICA' && !economicaLigada) {
    return linhaSemBarra(cota.tipo, rotulo, 'DESLIGADA', consumidas, cota.confirmadas, cota.reservadas, consumidas);
  }
  if (cota.quantidade === null) {
    return linhaSemBarra(cota.tipo, rotulo, 'SEM_LIMITE', null, cota.confirmadas, cota.reservadas, consumidas);
  }
  return linhaComLimite(cota.tipo, rotulo, cota.quantidade, cota.confirmadas, cota.reservadas);
}

/** Único lugar da regra do controle de vagas: o total e as consumidas do kit são a soma das linhas devolvidas. */
export function resumoVagasDoKit(kit: KitVagasApi): ResumoVagasKit {
  const cotaPorTipo = new Map(kit.tipos.map((cota) => [cota.tipo, cota]));
  const linhas: LinhaVagas[] = [];
  for (const chave of ORDEM_DAS_LINHAS) {
    if (chave === 'CORTESIA') {
      linhas.push(linhaComLimite('CORTESIA', 'Cortesia', kit.cortesia.vagas, kit.cortesia.confirmadas, kit.cortesia.reservadas));
      continue;
    }
    const cota = cotaPorTipo.get(chave);
    if (cota) linhas.push(linhaDoTipo(cota, kit.economicaLigada));
  }
  // Inscrições sem tipo ocupam vaga sem consumir cota: o total é o que elas ocupam.
  if (kit.legadasAtivas > 0) {
    linhas.push(linhaSemBarra('SEM_TIPO', 'Sem tipo (anteriores)', 'SEM_COTA', kit.legadasAtivas, 0, 0, kit.legadasAtivas));
  }

  const semCotasPorTipo = kit.tipos.length === 0;
  const algumaSemLimite = linhas.some((linha) => linha.estado === 'SEM_LIMITE');
  const total = semCotasPorTipo || algumaSemLimite ? null : linhas.reduce((soma, linha) => soma + (linha.total ?? 0), 0);
  const consumidas = linhas.reduce((soma, linha) => soma + linha.consumidas, 0);
  const percentual = percentualDe(consumidas, total);
  return {
    linhas,
    total,
    semCotasPorTipo,
    consumidas,
    confirmadas: linhas.reduce((soma, linha) => soma + linha.confirmadas, 0),
    emPagamento: linhas.reduce((soma, linha) => soma + linha.emPagamento, 0),
    semTipo: kit.legadasAtivas,
    percentual,
    faixa: faixaDoPercentual(percentual),
    esgotado: total !== null && total > 0 && consumidas >= total,
  };
}
```

- [ ] **Passo 2: rodar os testes.**

```bash
cd frontEnd
npx vitest run src/lib/__tests__/controle-vagas.test.ts
```

Esperado: PASS (todos).

---

## Etapa 3: Página

### Tarefa 5: Testes de componente da página

**Arquivos:**
- Teste: `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/__tests__/page.test.tsx`

- [ ] **Passo 1: confirmar que a pasta de teste não vira rota.** Já verificado, mas registre de novo na entrega da etapa:
  - pela documentação oficial do Next (App Router, "Project structure", seções *Colocation* e *Private folders*), só um arquivo `page` ou `route` torna um segmento público, e uma pasta com prefixo `_` (`__tests__` começa com `_`) fica fora do roteamento com todas as subpastas;
  - `page.test.tsx` também não é o arquivo `page`;
  - `frontEnd/next.config.*` não altera `pageExtensions` (conferido por grep).
  - O build da Tarefa 7 confirma na prática.

- [ ] **Passo 2: escrever os testes.**

```tsx
// @vitest-environment happy-dom
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import ControleDeVagasPage from '../page';

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'ev1' }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode; className?: string }) => <a href={href} {...resto}>{children}</a>,
}));

const apiFetchMock = vi.mocked(apiFetch);
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const cota = (tipo: string, quantidade: number | null, confirmadas = 0, reservadas = 0) => ({ tipo, quantidade, confirmadas, reservadas });
const kitApi = (extra: Record<string, unknown> = {}) => ({
  id: 'k1', nome: 'Kit Atleta', economicaLigada: true, participaCapacidadeVenda: true, legadasAtivas: 0,
  quantidade: 7, vendidos: 3, reservados: 1, ocupados: 4, restantes: 3,
  cortesia: { vagas: 3, confirmadas: 1, reservadas: 0, restantes: 2 },
  tipos: [cota('INTEIRA', 2, 1, 1), cota('SOLIDARIA', 5, 2), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
  ...extra,
});
const vagasApi = (kits: unknown[], extra: Record<string, unknown> = {}) => ({
  evento: { status: 'ATIVO', reaberturaPendente: false, motivoUltimaLiberacao: null },
  capacidade: { origem: 'KITS', kitsSemQuantidade: 0 },
  totais: { vagas: 10, confirmadas: 4, reservadas: 1, ocupadas: 5, restantes: 5, vendas: { vagas: 7, confirmadas: 3, reservadas: 1, ocupadas: 4, restantes: 3 }, cortesias: { vagas: 3, confirmadas: 1, restantes: 2 } },
  categorias: [{ id: 'c1', nome: '5KM', distancia: '5km', confirmadas: 3, reservadas: 1, ocupadas: 4 }],
  kits,
  ...extra,
});

function responderCom(vagas: unknown) {
  apiFetchMock.mockImplementation(async (caminho: string) =>
    caminho.endsWith('/vagas') ? resposta(vagas) : resposta({ evento: { titulo: 'Corrida Teste' } }));
}

describe('Controle de vagas por tipo', () => {
  afterEach(() => { cleanup(); apiFetchMock.mockReset(); });

  it('mostra um cartão por kit com a soma e as linhas, sem os blocos antigos', async () => {
    responderCom(vagasApi([kitApi()]));
    render(<ControleDeVagasPage />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Kit Atleta' })).toBeTruthy();
    expect(screen.getByText('Consumidas 5 de 10')).toBeTruthy();
    expect(screen.getByText('4 confirmadas · 1 em pagamento')).toBeTruthy();
    expect(screen.getByText('Inteira')).toBeTruthy();
    expect(screen.getByText('2 de 2')).toBeTruthy();
    expect(screen.getByText('Cortesia')).toBeTruthy();
    expect(screen.getByText('1 de 3')).toBeTruthy();
    expect(screen.queryByText('Por Categoria')).toBeNull();
    expect(screen.queryByText('Capacidade total de pessoas')).toBeNull();
    expect(screen.queryByText('Ocupação Geral')).toBeNull();
    expect(screen.queryByText('Vagas por tipo')).toBeNull();
  });

  it('evento sem kits mostra o estado vazio com link para a edição do evento', async () => {
    responderCom(vagasApi([]));
    render(<ControleDeVagasPage />);
    expect(await screen.findByText('Este evento não tem kits cadastrados.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Cadastrar kits' }).getAttribute('href')).toBe('/admin/eventos/ev1/editar');
  });

  it('erro ao carregar as vagas oferece tentar novamente', async () => {
    apiFetchMock.mockRejectedValue(new Error('rede'));
    render(<ControleDeVagasPage />);
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeTruthy();
  });

  it('Inteira sem limite mostra "Sem limite" e nunca NaN', async () => {
    responderCom(vagasApi([kitApi({ tipos: [cota('INTEIRA', null, 4), cota('SOLIDARIA', 5, 2), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)] })]));
    render(<ControleDeVagasPage />);
    expect(await screen.findByText('7 consumidas · Sem limite')).toBeTruthy();
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('mantém o aviso de reabertura pendente', async () => {
    responderCom(vagasApi([kitApi()], { evento: { status: 'ESGOTADO', reaberturaPendente: true, motivoUltimaLiberacao: null } }));
    render(<ControleDeVagasPage />);
    expect(await screen.findByText('Existem vagas, mas o evento continua esgotado.')).toBeTruthy();
  });
});
```

Conta do teste "Sem limite": Inteira 4 + Solidária 2 + Cortesia 1 = 7.

- [ ] **Passo 3: rodar e ver falhar.**

```bash
cd frontEnd
npx vitest run "src/app/admin/eventos/[id]/controle-de-vagas/__tests__/page.test.tsx"
```

Esperado: FAIL, porque a página atual não tem "Consumidas 5 de 10", estado vazio nem link "Cadastrar kits", e ainda mostra "Por Categoria".

### Tarefa 6: Reescrever a página

**Arquivos:**
- Modificar: `frontEnd/src/app/admin/eventos/[id]/controle-de-vagas/page.tsx` (arquivo inteiro)

- [ ] **Passo 1: substituir o conteúdo do arquivo.** Tratar o singular nos textos, conforme a nota da sessão principal no topo.

```tsx
'use client';

import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Loader2, AlertCircle, Users, Package } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { resumoVagasDoKit, type FaixaOcupacao, type KitVagasApi, type LinhaVagas, type ResumoVagasKit } from '@/lib/controle-vagas';

// Só o que a tela lê. O endpoint manda mais campos, mantidos por compatibilidade (Spec D11).
interface VagasData {
  evento: { reaberturaPendente: boolean };
  totais: { vendas: { restantes: number | null } };
  kits?: KitVagasApi[];
}

const BARRA_POR_FAIXA: Record<FaixaOcupacao, string> = {
  NORMAL: 'bg-emerald-500',
  ALERTA: 'bg-[#ed7424]',
  CRITICA: 'bg-red-500',
};

const formatar = (n: number) => n.toLocaleString('pt-BR');

function detalheConsumidas(confirmadas: number, emPagamento: number, semTipo = 0): string {
  const base = `${formatar(confirmadas)} confirmadas · ${formatar(emPagamento)} em pagamento`;
  return semTipo > 0 ? `${base} · ${formatar(semTipo)} sem tipo` : base;
}

/** Barra decorativa: o texto "X de Y" ao lado é a informação acessível (Spec D12, sem animação). */
function BarraOcupacao({ percentual, faixa, grossa }: { percentual: number; faixa: FaixaOcupacao; grossa?: boolean }) {
  return (
    <div aria-hidden className={grossa ? 'h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100' : 'h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200'}>
      <div className={`h-full rounded-full ${BARRA_POR_FAIXA[faixa]}`} style={{ width: `${percentual}%` }} />
    </div>
  );
}

function textoPrincipalDaLinha(linha: LinhaVagas): string {
  switch (linha.estado) {
    case 'COM_LIMITE': return `${formatar(linha.consumidas)} de ${formatar(linha.total ?? 0)}`;
    case 'SEM_LIMITE': return `${formatar(linha.consumidas)} consumidas · Sem limite`;
    case 'DESLIGADA': return `Desligada · ${formatar(linha.consumidas)} consumidas`;
    case 'SEM_COTA': return `${formatar(linha.consumidas)} ativas`;
  }
}

function CelulaVagas({ linha }: { linha: LinhaVagas }) {
  return (
    <li className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 break-words text-xs font-bold text-slate-700">{linha.rotulo}</span>
        <span className={linha.esgotada ? 'text-xs font-black text-red-600' : 'text-xs font-black text-slate-800'}>
          {textoPrincipalDaLinha(linha)}
        </span>
      </div>
      {linha.percentual !== null && linha.faixa !== null && (
        <div className="mt-2 flex items-center gap-2">
          <BarraOcupacao percentual={linha.percentual} faixa={linha.faixa} />
          {linha.esgotada && <span className="shrink-0 text-[10px] font-bold text-red-600">Esgotada</span>}
        </div>
      )}
      {linha.estado !== 'SEM_COTA' && (
        <p className="mt-1.5 break-words text-[10px] text-slate-400">{detalheConsumidas(linha.confirmadas, linha.emPagamento)}</p>
      )}
    </li>
  );
}

function textoDoKit(resumo: ResumoVagasKit): string {
  if (resumo.total !== null) return `Consumidas ${formatar(resumo.consumidas)} de ${formatar(resumo.total)}`;
  if (resumo.semCotasPorTipo) return `${formatar(resumo.consumidas)} consumidas · Sem vagas por tipo cadastradas`;
  return `${formatar(resumo.consumidas)} consumidas · Sem limite`;
}

function CartaoVagasKit({ kit }: { kit: KitVagasApi }) {
  const resumo = resumoVagasDoKit(kit);
  const tituloId = `kit-${kit.id}-titulo`;
  return (
    <section aria-labelledby={tituloId} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h2 id={tituloId} className="min-w-0 break-words text-base font-extrabold text-slate-900">{kit.nome}</h2>
        {resumo.esgotado && (
          <span className="rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-bold text-red-600">Esgotado</span>
        )}
        {!kit.participaCapacidadeVenda && (
          <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">Fora da capacidade do evento</span>
        )}
      </div>
      <p className="mt-2 break-words text-sm font-black text-slate-800">{textoDoKit(resumo)}</p>
      {resumo.percentual !== null && resumo.faixa !== null && (
        <div className="mt-2 flex items-center gap-3">
          <BarraOcupacao percentual={resumo.percentual} faixa={resumo.faixa} grossa />
          <span className="shrink-0 text-xs font-black text-slate-600">{resumo.percentual}%</span>
        </div>
      )}
      <p className="mt-1 break-words text-[11px] text-slate-400">{detalheConsumidas(resumo.confirmadas, resumo.emPagamento, resumo.semTipo)}</p>
      <ul className="mt-4 grid min-w-0 grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
        {resumo.linhas.map((linha) => <CelulaVagas key={linha.chave} linha={linha} />)}
      </ul>
    </section>
  );
}

export default function ControleDeVagasPage() {
  const params = useParams();
  const eventoId = params.id as string;

  const [dados, setDados] = useState<VagasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [eventoNome, setEventoNome] = useState('');

  const carregarDados = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const [vagasRes, eventoRes] = await Promise.all([
        apiFetch(`/eventos/admin/${eventoId}/vagas`),
        apiFetch(`/eventos/admin/${eventoId}`),
      ]);
      if (!vagasRes.ok) throw new Error('Erro ao carregar vagas');
      const vagasData = await vagasRes.json();
      const eventoData = eventoRes.ok ? await eventoRes.json() : {};
      setDados(vagasData);
      setEventoNome(eventoData.evento?.titulo ?? eventoData.titulo ?? '');
    } catch {
      setErro('Erro ao carregar dados de vagas.');
    } finally {
      setLoading(false);
    }
  }, [eventoId]);

  useEffect(() => { carregarDados(); }, [carregarDados]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50/50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-[#ed7424] animate-spin" />
      </div>
    );
  }

  if (erro || !dados) {
    return (
      <div className="min-h-screen bg-slate-50/50 flex flex-col items-center justify-center gap-5">
        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>
        <p className="text-slate-700 font-semibold text-lg">{erro ?? 'Erro ao carregar dados.'}</p>
        <button onClick={carregarDados} className="px-5 py-2.5 bg-[#ed7424] hover:bg-[#de5a1a] transition-colors shadow-lg shadow-orange-500/25 text-white rounded-xl text-sm font-bold">
          Tentar novamente
        </button>
      </div>
    );
  }

  const kits = dados.kits ?? [];

  return (
    <div className="space-y-8 w-full max-w-5xl mx-auto">
      <div>
        <Link
          href={`/admin/eventos/${eventoId}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900 transition-colors mb-6 bg-white px-4 py-2 rounded-full shadow-sm border border-slate-200"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar ao painel do evento
        </Link>

        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
          <Users className="w-8 h-8 text-blue-600" />
          Controle de Vagas
        </h1>
        {eventoNome && <p className="text-base text-slate-500 mt-2 font-medium">{eventoNome}</p>}
        <p className="text-slate-400 mt-1 text-sm">Inscrições confirmadas e em pagamento consomem vaga.</p>
      </div>

      {dados.evento.reaberturaPendente && (dados.totais.vendas.restantes ?? 0) > 0 && (
        <div className="flex items-start gap-3 border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="text-sm font-bold">Existem vagas, mas o evento continua esgotado.</p>
            <p className="mt-0.5 text-xs font-medium text-amber-700">
              Reabra as inscrições manualmente no status do evento.
            </p>
          </div>
        </div>
      )}

      {kits.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-8 sm:p-12 flex flex-col items-center gap-4 text-center">
          <Package className="w-10 h-10 text-slate-300" />
          <p className="text-slate-500 font-semibold">Este evento não tem kits cadastrados.</p>
          <Link href={`/admin/eventos/${eventoId}/editar`} className="text-sm font-bold text-[#ed7424] hover:text-[#de5a1a]">
            Cadastrar kits
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {kits.map((kit) => <CartaoVagasKit key={kit.id} kit={kit} />)}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Passo 2: rodar o teste da página e o unitário.**

```bash
cd frontEnd
npx vitest run "src/app/admin/eventos/[id]/controle-de-vagas/__tests__/page.test.tsx" src/lib/__tests__/controle-vagas.test.ts
```

Esperado: PASS (todos).

### Tarefa 7: Verificação final

- [ ] **Passo 1: suíte, typecheck e lint do frontend.**

```bash
cd frontEnd
npm test
npx tsc --noEmit
npm run lint
```

Esperado: tudo verde.

- [ ] **Passo 2: typecheck e unitários do backend.**

```bash
cd BackEnd
npx tsc --noEmit
npm test
```

Esperado: verde.

- [ ] **Passo 3: build do frontend para confirmar as rotas.**

```bash
cd frontEnd
npm run build
```

Esperado: build ok, e a lista de rotas mostra `/admin/eventos/[id]/controle-de-vagas` sem nenhuma rota com `__tests__`. Se o build falhar por variável de ambiente ausente, registrar a causa e manter a evidência da documentação (Tarefa 5, Passo 1).

- [ ] **Passo 4: varreduras.**

```bash
cd frontEnd
grep -n "—" "src/app/admin/eventos/[id]/controle-de-vagas/page.tsx" src/lib/controle-vagas.ts
grep -nE "(bg|text|border|w|h)-\\$\\{" "src/app/admin/eventos/[id]/controle-de-vagas/page.tsx"
```

Esperado: nenhuma ocorrência (sem travessão; sem classe montada por interpolação).

- [ ] **Passo 5: verificação manual em 375px e 320px.**
  - Com `npm run dev` (backend e frontend locais), abrir `/admin/eventos/<id>/controle-de-vagas` de um evento com kits no DevTools, modo dispositivo em 375px e depois em 320px:
    - sem rolagem horizontal da página;
    - nome longo de kit quebra linha;
    - selos quebram para a linha de baixo;
    - células em 1 coluna;
    - os textos "X de Y" e o detalhe não vazam.
  - Conferir também um evento sem kits (estado vazio) e um kit com Inteira sem limite, se houver na base local.
  - Profiler do React na carga: um commit após chegarem os dados.

- [ ] **Passo 6: registro de publicação.** Registrar na entrega que as Etapas 1 e 3 são publicadas juntas (Spec, seção 6, regra de publicação).

---

## Adendo: correção da Etapa 2 (achados do Revisor)

Decidido pelo Arquiteto após a revisão da Etapa 2. Vale sobre o código das Tarefas 3 e 4 acima.

**Esgotado do kit avaliado por linha (Spec D7, teste 5).**
- Em `resumoVagasDoKit`, logo depois de `const percentual = percentualDe(consumidas, total);`:

```ts
  // Esgotado por linha, não pela soma: uma linha acima do próprio total (cortesia com contagem e contador
  // dessincronizados) não pode cobrir a vaga livre de outra. DESLIGADA, SEM_COTA e linhas de total 0 não oferecem vaga.
  const linhasComVagas = linhas.filter((linha) => linha.estado === 'COM_LIMITE' && (linha.total ?? 0) > 0);
```

- No retorno, trocar `esgotado: total !== null && total > 0 && consumidas >= total,` por:

```ts
    esgotado: total !== null && linhasComVagas.length > 0 && linhasComVagas.every((linha) => linha.esgotada),
```

- Comentário acima do campo `esgotado` em `ResumoVagasKit`: `/** Todas as linhas COM_LIMITE com total > 0 esgotadas (avaliado por linha, nunca pela soma). */`

**Testes novos** (em `controle-vagas.test.ts`):

```ts
  it('linha acima do próprio total não esgota o kit enquanto outra linha tem vaga (Solidária 4 de 5, Cortesia 4 de 3)', () => {
    const r = resumoVagasDoKit(kitBase({
      tipos: [cota('INTEIRA', 0), cota('SOLIDARIA', 5, 4), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
      cortesia: { vagas: 3, confirmadas: 4, reservadas: 0 },
    }));
    // A soma bruta continua sendo o requisito: 8 de 8.
    expect(r).toMatchObject({ total: 8, consumidas: 8, percentual: 100, esgotado: false });
    expect(r.linhas.find((l) => l.chave === 'SOLIDARIA')).toMatchObject({ esgotada: false });
    expect(r.linhas.find((l) => l.chave === 'CORTESIA')).toMatchObject({ total: 3, consumidas: 4, esgotada: true });
  });

  it('kit sem nenhuma vaga ofertada (todas as cotas e a cortesia em 0) não aparece esgotado', () => {
    const r = resumoVagasDoKit(kitBase({
      tipos: [cota('INTEIRA', 0), cota('SOLIDARIA', 0), cota('MEIA_IDOSO', 0), cota('MEIA_PCD', 0), cota('ECONOMICA', 0)],
    }));
    expect(r).toMatchObject({ total: 0, consumidas: 0, percentual: null, esgotado: false });
  });
```

- Também acrescentar testes de regressão para: o percentual da linha limitado a 100 com consumidas acima do total; a Inteira sem limite junto com a Econômica desligada; e o kit sem tipos com cortesia 0.
- TDD: antes da troca do código, o teste "linha acima do próprio total..." precisa falhar com `esgotado: true`. Registrar essa falha na entrega.
- A Etapa 3 não muda: a página já usa `resumo.esgotado` para o selo e `linha.esgotada` para a cor da linha.

## Autorrevisão (cobertura da Spec)

| Item da Spec | Tarefa |
|---|---|
| D1, D3 a D8 (regras) | 3 e 4 |
| D2 | 1 e 2 (cortesia e verificação dos tipos e legadas) |
| D9 | 6 (selo) |
| D10 (tela, aviso, vazio) | 5 e 6 |
| D11 | 2 (nada removido); 6 (tipo mínimo) |
| D12 | 6 (barra `aria-hidden`, sem transição) |
| Testes 1 a 15 da Spec | 3 (1 a 8 e faixas), 1 (9 a 11), 5 (12 a 15, mais o aviso) |
| Critérios 1 a 10 | 5, 6 e 7 |

## Mudanças em relação à Spec

1. **`faixaDoPercentual` é exportada** para ser testada de forma isolada. Não muda o comportamento.
2. **A invariante do teste 11 ficou como `kit.quantidade === soma das cotas + legadasAtivas`.** Somar `cortesia.vagas` dos dois lados seria uma tautologia; a forma adotada confere que `legadasAtivas` é o mesmo número que entrou na capacidade.
3. **O tipo da cota se chama `CotaTipoVagasApi`** e é exportado, para tipar `KitVagasApi.tipos` e os testes. A Spec trazia a cota inline.
4. **Teste extra da página para o aviso de reabertura**, já que ele foi mantido.

Nenhuma mudança de comportamento ou de requisito.
