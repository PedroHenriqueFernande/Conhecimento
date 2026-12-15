# Arcana - Tarefas - Plan

> **Para agentes de execução:** seguir `superpowers:subagent-driven-development`, com Implementador e Revisor próprios, por etapas e com checkboxes. As regras abaixo substituem os padrões de commits, testes e troca de threads da skill.

**Objetivo:** entregar a rota Tarefas com hierarquia recursiva, programação própria, estados independentes, filtros contextualizados e persistência segura.

**Arquitetura:** módulo próprio Fastify/PostgreSQL e tela React sobre navegação hash. Tabela única com pai imutável, até 32 níveis; lista completa no cliente e filtros derivados. Sem dependências novas.

**Tecnologias:** TypeScript estrito, React, Fastify, Zod, postgres.js e PostgreSQL já instalados.

**Referência:** [[Arcana - Tarefas - Spec]], aprovada explicitamente por Pedro em 15/11/2026.

**Estado:** desenho e Spec aprovados; Plan elaborado para revisão. Arquitetura encerra neste documento; implementação exige pedido próprio.

**Repositório:** `C:\Users\pedro\Documents\GitHub\Arcana`.

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Arcana - Tarefas - Spec.md`.

**Plan definitivo:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Arcana - Tarefas - Plan.md`.

**Base aplicada:** universal, backend e frontend/00, 01, 02, 04, 05, 07–12, reutilizadas na mesma thread. Formato: Superpowers 5.1.0 `writing-plans`.

---

## Regras de execução

- ZERO `git add` e commits. Repositório compartilhado: preservar alterações alheias.
- Não recriar suíte nem instalar infraestrutura/dependências de testes. Não usar `npm test`: o script residual do backend aponta para arquivo removido.
- Cada etapa: Implementador → Revisor, conformidade e qualidade juntas → correções no mesmo Implementador → nova revisão no mesmo Revisor. Avançar apenas sem bloqueios. Reutilizar threads na funcionalidade.
- Em cada delegação informar caminhos da Spec/Plan aprovados, repositório, etapa, arquivos sob responsabilidade, comandos e aceite. Não supor que o subagente vê a conversa.
- Achado de planejamento retorna ao Arquiteto com evidência; mudança de negócio volta a Pedro.
- Artefatos temporários somente no projeto. Evidências no relatório da execução, sem documento adicional obrigatório. Somente Spec/Plan definitivos entram no Obsidian.
- Não imprimir `.env`, credenciais ou URLs privadas. Não chamar `db:prepare` automaticamente.
- Migração com servidor encerrado; respeitar trava existente. Verificações de banco geram somente fixtures próprias e limpam por IDs, ou usam rollback.
- Os blocos especificam conteúdo técnico necessário. Checkboxes dividem ações; não repetir código existente nem refatorar módulos vizinhos.
- Nenhuma verificação prevista neste Plan foi executada sobre a funcionalidade: ela ainda não foi implementada.

## Mapa e etapas

| Etapa | Tarefas | Cobertura |
|---|---|---|
| A — contratos, persistência e API | 1–4 | R01–R04, R06–R09 |
| B — interface e integração | 5–8 | R01–R07, R09–R10 |
| C — verificação integrada | 9–10 | R01–R10 e os 19 cenários da Spec |

**Criar:** os sete arquivos de código e a migração do mapa da Spec: `backend/src/tarefas/{contratos,dados,rotas}.ts`, `backend/migracoes/0005_tarefas.sql`, `frontend/src/tarefas/{api.ts,Tarefas.tsx,FormularioTarefa.tsx,ItemTarefa.tsx}`. Acrescentar `frontend/src/tarefas/modelo.ts`, responsável pelas regras coesas de programação civil, índices e filtros; evita misturá-las com coordenação HTTP. Não é uma camada adicional.

**Modificar:** `backend/src/servidor.ts`, `backend/src/db/seguranca.ts`, `frontend/src/App.tsx`, `frontend/src/estilos.css`, `CLAUDE.md`.

## Etapa A — contratos, persistência e API

### Tarefa 1: contratos compartilhados

**Criar:** `backend/src/tarefas/contratos.ts`.

- [ ] Conferir `git status --short` e `git rev-parse --short HEAD`. Baseline da elaboração: limpo, `fb3f9af`. Não restaurar arquivos caso tenha mudado.
- [ ] Definir campos normalizados e limites:

```ts
import { z } from 'zod';

export const FUSO_TAREFAS = 'America/Sao_Paulo';
const tamanho = (texto: string) => Array.from(texto).length;
const UuidSchema = z.uuid().transform(valor => valor.toLowerCase());
export const DiaSchema = z.iso.date().refine(dia => dia >= '0001-01-01' && dia <= '9999-12-31');
const HorarioSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const TituloSchema = z.string().trim().refine(t => tamanho(t) >= 1 && tamanho(t) <= 200);
const AnotacaoSchema = z.string().nullable()
  .transform(t => t === null || t.trim() === '' ? null : t)
  .refine(t => t === null || tamanho(t) <= 2000);
const EstadoSchema = z.enum(['pendente', 'concluida']);
const VersaoSchema = z.number().int().positive().max(2147483647);
const instante = z.iso.datetime({ offset: true });
const campos = {
  titulo: TituloSchema, anotacao: AnotacaoSchema, estado: EstadoSchema,
  data: DiaSchema.nullable(), horario: HorarioSchema.nullable(),
};
const agendaValida = (t: { data: string | null; horario: string | null }) => t.horario === null || t.data !== null;
export const CamposTarefaSchema = z.strictObject(campos).refine(agendaValida, {
  path: ['horario'], message: 'Informe uma data para usar horário.',
});
export const CriarTarefaSchema = z.strictObject({
  ...campos, estado: z.literal('pendente'), id: UuidSchema, paiId: UuidSchema.nullable(),
}).refine(agendaValida, { path: ['horario'], message: 'Informe uma data para usar horário.' });
export const EditarTarefaSchema = z.strictObject({ ...campos, versaoEsperada: VersaoSchema })
  .refine(agendaValida, { path: ['horario'], message: 'Informe uma data para usar horário.' });
export const ExcluirTarefaSchema = z.strictObject({ versaoEsperada: VersaoSchema });
export const IdTarefaSchema = z.strictObject({ id: UuidSchema });
export const VazioSchema = z.strictObject({});
export const TarefaSchema = z.strictObject({
  ...campos, id: UuidSchema, paiId: UuidSchema.nullable(), versao: VersaoSchema,
  criadaEm: instante, atualizadaEm: instante,
}).refine(agendaValida);
export const TarefaRespostaSchema = z.strictObject({ tarefa: TarefaSchema });
export const ListaTarefasSchema = z.strictObject({
  tarefas: z.array(TarefaSchema), agoraEm: instante, fuso: z.literal(FUSO_TAREFAS),
});
export const ExclusaoRespostaSchema = IdTarefaSchema;
export const CodigoErroSchema = z.enum([
  'entrada_invalida', 'origem_nao_permitida', 'requisicao_nao_permitida',
  'nao_encontrada', 'pai_nao_encontrado', 'versao_desatualizada',
  'criacao_conflitante', 'limite_profundidade', 'entrada_muito_grande', 'erro_interno',
]);
export const ErroTarefasSchema = z.strictObject({ erro: CodigoErroSchema });
export type CodigoErro = z.infer<typeof CodigoErroSchema>;
export type CamposTarefa = z.infer<typeof CamposTarefaSchema>;
export type CriarTarefa = z.infer<typeof CriarTarefaSchema>;
export type EditarTarefa = z.infer<typeof EditarTarefaSchema>;
export type Tarefa = z.infer<typeof TarefaSchema>;
export type ListaTarefas = z.infer<typeof ListaTarefasSchema>;
```

- [ ] Conferir que todos os campos de domínio anuláveis continuam obrigatórios no corpo; ausências usam `null`. Somente auditoria/proprietário/versão inicial ficam fora da entrada.
- [ ] Rodar `npm run typecheck -w backend`; esperado: zero. Esse comando não demonstra regras de negócio.

### Tarefa 2: migração e segurança no startup

**Criar:** `backend/migracoes/0005_tarefas.sql`.
**Modificar:** `backend/src/db/seguranca.ts`.

- [ ] Criar tabela, constraints e índice:

```sql
CREATE TABLE public.tarefas (
  id uuid PRIMARY KEY,
  proprietario_banco name NOT NULL DEFAULT CURRENT_USER,
  pai_id uuid,
  titulo text NOT NULL,
  anotacao text,
  estado text NOT NULL DEFAULT 'pendente',
  data_programada date,
  horario_programado time without time zone,
  versao integer NOT NULL DEFAULT 1,
  criada_em timestamptz NOT NULL DEFAULT now(),
  atualizada_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tarefas_proprietario_id_uq UNIQUE (proprietario_banco, id),
  CONSTRAINT tarefas_pai_fk FOREIGN KEY (proprietario_banco, pai_id)
    REFERENCES public.tarefas (proprietario_banco, id) ON DELETE CASCADE,
  CONSTRAINT tarefas_titulo_ck CHECK (char_length(titulo) BETWEEN 1 AND 200 AND btrim(titulo) <> ''),
  CONSTRAINT tarefas_anotacao_ck CHECK (anotacao IS NULL OR char_length(anotacao) <= 2000),
  CONSTRAINT tarefas_estado_ck CHECK (estado IN ('pendente', 'concluida')),
  CONSTRAINT tarefas_versao_ck CHECK (versao > 0),
  CONSTRAINT tarefas_auto_pai_ck CHECK (pai_id IS NULL OR pai_id <> id),
  CONSTRAINT tarefas_data_ck CHECK (data_programada IS NULL OR
    (isfinite(data_programada) AND data_programada BETWEEN DATE '0001-01-01' AND DATE '9999-12-31')),
  CONSTRAINT tarefas_horario_ck CHECK (horario_programado IS NULL OR
    (data_programada IS NOT NULL AND horario_programado >= TIME '00:00'
     AND horario_programado < TIME '24:00' AND extract(second FROM horario_programado) = 0))
);
CREATE INDEX tarefas_filhos ON public.tarefas (proprietario_banco, pai_id, criada_em, id);
```

- [ ] Criar proteção estrutural de linha. O pai precisa existir antes do filho; linhas futuras da mesma inserção não servem como pai. Vínculos anteriores são imutáveis, portanto uma cadeia válida não vira ciclo. Raiz é nível1. Não usar `SECURITY DEFINER`, trava global ou por raiz.

```sql
CREATE FUNCTION public.tarefas_validar_estrutura() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public
AS $estrutura$
DECLARE
  ancestral uuid;
  proximo uuid;
  nivel integer := 1;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.proprietario_banco IS DISTINCT FROM OLD.proprietario_banco
       OR NEW.pai_id IS DISTINCT FROM OLD.pai_id THEN
      RAISE EXCEPTION 'estrutura imutavel' USING ERRCODE = '23514', CONSTRAINT = 'tarefas_estrutura_imutavel';
    END IF;
    RETURN NEW;
  END IF;
  ancestral := NEW.pai_id;
  WHILE ancestral IS NOT NULL LOOP
    IF ancestral = NEW.id THEN
      RAISE EXCEPTION 'ciclo' USING ERRCODE = '23514', CONSTRAINT = 'tarefas_sem_ciclo';
    END IF;
    IF nivel >= 32 THEN
      RAISE EXCEPTION 'profundidade' USING ERRCODE = '23514', CONSTRAINT = 'tarefas_limite_profundidade';
    END IF;
    SELECT pai_id INTO proximo FROM public.tarefas
      WHERE id = ancestral AND proprietario_banco = NEW.proprietario_banco;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'pai ausente' USING ERRCODE = '23503', CONSTRAINT = 'tarefas_pai_fk';
    END IF;
    ancestral := proximo;
    nivel := nivel + 1;
  END LOOP;
  RETURN NEW;
END;
$estrutura$;
REVOKE ALL ON FUNCTION public.tarefas_validar_estrutura() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tarefas_validar_estrutura() TO arcana_app;
CREATE TRIGGER tarefas_estrutura BEFORE INSERT OR UPDATE ON public.tarefas
  FOR EACH ROW EXECUTE FUNCTION public.tarefas_validar_estrutura();
ALTER TABLE public.tarefas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tarefas FORCE ROW LEVEL SECURITY;
CREATE POLICY proprietario ON public.tarefas FOR ALL TO PUBLIC
  USING (proprietario_banco = CURRENT_USER) WITH CHECK (proprietario_banco = CURRENT_USER);
CREATE POLICY migrador ON public.tarefas FOR ALL TO arcana_migrador USING (true) WITH CHECK (true);
REVOKE ALL ON public.tarefas FROM PUBLIC, arcana_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tarefas TO arcana_app;
```

- [ ] Acrescentar `'tarefas'` a `TABELAS` e `'0005_tarefas.sql'` a `MIGRACOES` de `seguranca.ts`. Preservar comparação exata das migrações.
- [ ] Antes da consulta final de migrações de `verificarSeguranca`, acrescentar verificação de trigger/constraints:

```ts
const [estrutura] = await sql<{ ok: boolean }[]>`SELECT EXISTS (
  SELECT 1 FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_proc f ON f.oid = t.tgfoid
  JOIN pg_namespace nf ON nf.oid = f.pronamespace
  WHERE n.nspname = 'public' AND c.relname = 'tarefas'
    AND t.tgname = 'tarefas_estrutura' AND NOT t.tgisinternal
    AND t.tgenabled IN ('O', 'A') AND t.tgtype = 23
    AND nf.nspname = 'public' AND f.proname = 'tarefas_validar_estrutura'
    AND f.pronargs = 0 AND NOT f.prosecdef
    AND pg_get_userbyid(f.proowner) = 'arcana_migrador'
) AS ok`;
if (!estrutura?.ok) falhar('proteção estrutural de tarefas');
const esperadas = ['tarefas_pkey', 'tarefas_proprietario_id_uq', 'tarefas_pai_fk',
  'tarefas_titulo_ck', 'tarefas_anotacao_ck', 'tarefas_estado_ck', 'tarefas_versao_ck',
  'tarefas_auto_pai_ck', 'tarefas_data_ck', 'tarefas_horario_ck'];
const constraints = await sql<{ nome: string }[]>`SELECT conname AS nome FROM pg_constraint
  WHERE conrelid = 'public.tarefas'::regclass AND convalidated
    AND conname = ANY(${sql.array(esperadas)}::text[])`;
if (!igual(constraints.map(c => c.nome), esperadas)) falhar('constraints de tarefas');
```

O verificador comprova presença/ativação e privilégios; cenários diretos e revisão das definições comprovam a semântica. Não apresentar nomes de constraints como prova suficiente de comportamento.

- [ ] Com a instância encerrada, rodar `npm run db:migrate`; esperado: `0005_tarefas.sql` aplicada, ou nenhuma pendente em repetição. A migração inteira é transacional pelo migrador existente.
- [ ] Rodar `npm run typecheck -w backend`; esperado: zero.

### Tarefa 3: persistência e concorrência

**Criar:** `backend/src/tarefas/dados.ts`.

- [ ] Definir erro de domínio e projeção. Somente os instantes de auditoria passam por `Date`; data civil vem de `to_char`.

```ts
import postgres from 'postgres';
import type { Sql } from '../db/conexao.js';
import { TarefaSchema, type CodigoErro, type CriarTarefa, type EditarTarefa, type Tarefa } from './contratos.js';

export class ErroTarefas extends Error {
  constructor(readonly codigo: CodigoErro) { super(codigo); }
}
interface Registro {
  id: string; pai_id: string | null; titulo: string; anotacao: string | null;
  estado: string; dia: string | null; hora: string | null; versao: number;
  criada_em: Date; atualizada_em: Date;
}
const COLUNAS = `id, pai_id, titulo, anotacao, estado, versao, criada_em, atualizada_em,
  to_char(data_programada, 'YYYY-MM-DD') AS dia,
  to_char(horario_programado, 'HH24:MI') AS hora`;
function publico(r: Registro): Tarefa {
  return TarefaSchema.parse({ id: r.id, paiId: r.pai_id, titulo: r.titulo, anotacao: r.anotacao,
    estado: r.estado, data: r.dia, horario: r.hora, versao: r.versao,
    criadaEm: r.criada_em.toISOString(), atualizadaEm: r.atualizada_em.toISOString() });
}
async function ler(s: Pick<Sql, 'unsafe'>, id: string, bloquear: boolean): Promise<Tarefa | null> {
  const [r] = await s.unsafe<Registro[]>(`SELECT ${COLUNAS} FROM public.tarefas
    WHERE id = $1 AND proprietario_banco = CURRENT_USER${bloquear ? ' FOR UPDATE' : ''}`, [id]);
  return r ? publico(r) : null;
}
export async function listarTarefas(sql: Sql): Promise<Tarefa[]> {
  const linhas = await sql.unsafe<Registro[]>(`SELECT ${COLUNAS} FROM public.tarefas
    WHERE proprietario_banco = CURRENT_USER ORDER BY criada_em, id`);
  return linhas.map(publico);
}
function traduzir(erro: unknown): never {
  if (erro instanceof ErroTarefas) throw erro;
  if (erro instanceof postgres.PostgresError) {
    if (erro.code === '23503' && erro.constraint_name === 'tarefas_pai_fk') throw new ErroTarefas('pai_nao_encontrado');
    if (erro.code === '23514' && erro.constraint_name === 'tarefas_limite_profundidade') throw new ErroTarefas('limite_profundidade');
    if (erro.code === '23514') throw new ErroTarefas('entrada_invalida');
  }
  throw erro;
}
function mesmaCriacao(t: Tarefa, e: CriarTarefa): boolean {
  return t.id === e.id && t.paiId === e.paiId && t.titulo === e.titulo && t.anotacao === e.anotacao
    && t.estado === e.estado && t.data === e.data && t.horario === e.horario;
}
```

`Pick<Sql, 'unsafe'>` é compatível com transação: as declarações instaladas de `Sql` e `TransactionSql` estendem `ISql`, que define `unsafe` (`node_modules/postgres/types/index.d.ts:691–724`). Não precisa de `any`/asserção.

- [ ] Implementar criação sem atualizar conteúdo em conflito:

```ts
export async function criarTarefa(sql: Sql, entrada: CriarTarefa): Promise<{ tarefa: Tarefa; criada: boolean }> {
  try {
    return await sql.begin(async tx => {
      const existente = await ler(tx, entrada.id, true);
      if (existente) {
        if (!mesmaCriacao(existente, entrada)) throw new ErroTarefas('criacao_conflitante');
        return { tarefa: existente, criada: false };
      }
      const [inserida] = await tx<{ id: string }[]>`INSERT INTO public.tarefas
        (id, pai_id, titulo, anotacao, estado, data_programada, horario_programado)
        VALUES (${entrada.id}, ${entrada.paiId}, ${entrada.titulo}, ${entrada.anotacao},
          ${entrada.estado}, ${entrada.data}::date, ${entrada.horario}::time)
        ON CONFLICT (id) DO NOTHING RETURNING id`;
      const tarefa = await ler(tx, entrada.id, true);
      if (!tarefa || !mesmaCriacao(tarefa, entrada)) throw new ErroTarefas('criacao_conflitante');
      return { tarefa, criada: inserida !== undefined };
    });
  } catch (erro) { return traduzir(erro); }
}
```

A segunda leitura após `ON CONFLICT` ocorre em comando separado, enxergando a inserção concorrente já confirmada. O UUID existente é comparado com conteúdo atual, conforme a Spec. Exclusão física não deixa recibo histórico de idempotência.

- [ ] Implementar edição e exclusão, travando apenas o nó selecionado:

```ts
export async function editarTarefa(sql: Sql, id: string, entrada: EditarTarefa): Promise<Tarefa> {
  try {
    return await sql.begin(async tx => {
      const atual = await ler(tx, id, true);
      if (!atual) throw new ErroTarefas('nao_encontrada');
      if (atual.versao !== entrada.versaoEsperada) throw new ErroTarefas('versao_desatualizada');
      await tx`UPDATE public.tarefas SET titulo = ${entrada.titulo}, anotacao = ${entrada.anotacao},
        estado = ${entrada.estado}, data_programada = ${entrada.data}::date,
        horario_programado = ${entrada.horario}::time, versao = versao + 1, atualizada_em = clock_timestamp()
        WHERE id = ${id} AND proprietario_banco = CURRENT_USER AND versao = ${entrada.versaoEsperada}`;
      const salva = await ler(tx, id, false);
      if (!salva) throw new ErroTarefas('nao_encontrada');
      return salva;
    });
  } catch (erro) { return traduzir(erro); }
}
export async function excluirTarefa(sql: Sql, id: string, versaoEsperada: number): Promise<void> {
  try {
    await sql.begin(async tx => {
      const atual = await ler(tx, id, true);
      if (!atual) throw new ErroTarefas('nao_encontrada');
      if (atual.versao !== versaoEsperada) throw new ErroTarefas('versao_desatualizada');
      await tx`DELETE FROM public.tarefas WHERE id = ${id}
        AND proprietario_banco = CURRENT_USER AND versao = ${versaoEsperada}`;
    });
  } catch (erro) { traduzir(erro); }
}
```

Não incrementar versões de ancestrais, concluir descendentes ou criar revisão da subárvore. FK/cascata decidem a disputa estrutural com criação; o cliente não promete snapshot da exclusão.

- [ ] Rodar `npm run typecheck -w backend`; esperado: zero.

### Tarefa 4: API e registro

**Criar:** `backend/src/tarefas/rotas.ts`.
**Modificar:** `backend/src/servidor.ts`.

- [ ] Registrar módulo com respostas validadas, query vazia e erros estáveis:

```ts
import type { FastifyInstance } from 'fastify';
import type { Sql } from '../db/conexao.js';
import { CriarTarefaSchema, EditarTarefaSchema, ExcluirTarefaSchema, IdTarefaSchema,
  VazioSchema, TarefaRespostaSchema, ListaTarefasSchema, ExclusaoRespostaSchema,
  ErroTarefasSchema, FUSO_TAREFAS, type CodigoErro } from './contratos.js';
import { ErroTarefas, criarTarefa, editarTarefa, excluirTarefa, listarTarefas } from './dados.js';

const STATUS: Partial<Record<CodigoErro, number>> = {
  entrada_invalida: 400, nao_encontrada: 404, pai_nao_encontrado: 404,
  versao_desatualizada: 409, criacao_conflitante: 409, limite_profundidade: 409,
};
export function registrarTarefas(app: FastifyInstance, deps: { sql: Sql }): void {
  app.register(async escopo => {
    escopo.addHook('onSend', async (_req, reply, payload) => {
      reply.header('Cache-Control', 'no-store'); return payload;
    });
    escopo.setErrorHandler((erro, req, reply) => {
      const httpStatus = typeof erro === 'object' && erro !== null && 'statusCode' in erro
        && typeof erro.statusCode === 'number' ? erro.statusCode : undefined;
      const status = erro instanceof ErroTarefas ? STATUS[erro.codigo] ?? 500
        : httpStatus === 413 ? 413 : httpStatus && httpStatus < 500 ? 400 : 500;
      const codigo = erro instanceof ErroTarefas ? erro.codigo
        : status === 413 ? 'entrada_muito_grande' : status === 400 ? 'entrada_invalida' : 'erro_interno';
      if (status === 500) req.log.error({ etapa: 'tarefas_http', codigo }, 'Falha na operação de tarefas');
      return reply.code(status).send(ErroTarefasSchema.parse({ erro: codigo }));
    });
    escopo.setNotFoundHandler((_req, reply) => reply.code(404).send({ erro: 'nao_encontrada' }));
    escopo.addHook('preHandler', async req => {
      if (!VazioSchema.safeParse(req.query ?? {}).success) throw new ErroTarefas('entrada_invalida');
    });
    escopo.get('/', { prefixTrailingSlash: 'both' }, async (_req, reply) => reply.send(ListaTarefasSchema.parse({
      tarefas: await listarTarefas(deps.sql), agoraEm: new Date().toISOString(), fuso: FUSO_TAREFAS,
    })));
    escopo.post('/', { prefixTrailingSlash: 'both' }, async (req, reply) => {
      const entrada = CriarTarefaSchema.safeParse(req.body);
      if (!entrada.success) throw new ErroTarefas('entrada_invalida');
      const r = await criarTarefa(deps.sql, entrada.data);
      return reply.code(r.criada ? 201 : 200).send(TarefaRespostaSchema.parse({ tarefa: r.tarefa }));
    });
    escopo.put('/:id', async (req, reply) => {
      const p = IdTarefaSchema.safeParse(req.params); const e = EditarTarefaSchema.safeParse(req.body);
      if (!p.success || !e.success) throw new ErroTarefas('entrada_invalida');
      return reply.send(TarefaRespostaSchema.parse({ tarefa: await editarTarefa(deps.sql, p.data.id, e.data) }));
    });
    escopo.delete('/:id', async (req, reply) => {
      const p = IdTarefaSchema.safeParse(req.params); const e = ExcluirTarefaSchema.safeParse(req.body);
      if (!p.success || !e.success) throw new ErroTarefas('entrada_invalida');
      await excluirTarefa(deps.sql, p.data.id, e.data.versaoEsperada);
      return reply.send(ExclusaoRespostaSchema.parse({ id: p.data.id }));
    });
  }, { prefix: '/api/tarefas' });
}
```

`prefixTrailingSlash: 'both'` é opção real da rota instalada (`fastify/types/route.d.ts:74`, `lib/route.js:254`); aceita `/api/tarefas` e `/api/tarefas/` sem mudança global.

- [ ] Na criação de Fastify em `backend/src/servidor.ts`, tratar URL malformada antes dos hooks do módulo, preservando a resposta instalada nos demais namespaces:

```ts
const app = Fastify({
  https: lerTlsLocal(),
  logger: opcoes.logger ?? true,
  bodyLimit: 16 * 1024,
  routerOptions: {
    onBadUrl(path, req, res) {
      const emTarefas = /^\/api\/tarefas(?:\/|\?|$)/.test(req.url ?? path);
      const body = emTarefas
        ? '{"erro":"entrada_invalida"}'
        : JSON.stringify({
            error: 'Bad Request',
            code: 'FST_ERR_BAD_URL',
            message: `'${path}' is not a valid url component`,
            statusCode: 400,
          });
      res.writeHead(400, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        ...(emTarefas ? { 'Cache-Control': 'no-store' } : {}),
      });
      res.end(body);
    },
  },
});
```

- [ ] Verificar `PUT /api/tarefas/%ZZ`, `/api/tarefas/%` e `/api/tarefas/%C0%AF`: 400, `{erro:"entrada_invalida"}` e `Cache-Control: no-store`. Conferir também URL válida e desconhecida. Comparar escapes inválidos em AgenteNF, Finanças e `/api/tarefas-extra/%ZZ` com Fastify padrão: status, corpo e cabeçalhos relevantes preservados. Executar esses cenários na Tarefa 9 e na re-revisão do gate A.

**Delta de planejamento (15/11/2026):** o Revisor comprovou que `onBadUrl` precede o escopo do módulo. O Arquiteto confirmou a opção pública na versão instalada e definiu o tratamento acima; esclarece o contrato aprovado sem alterar negócio ou banco.


- [ ] Em `servidor.ts`, acrescentar import e chamada antes de `return app`:

```ts
import { registrarTarefas } from './tarefas/rotas.js';
// Dentro de criarServidor, após os registros atuais:
registrarTarefas(app, { sql: deps.sql });
```

- [ ] Rodar `npm run typecheck`, depois `npm run dev` com banco migrado; esperado: verificação de startup aprovada.
- [ ] Rodar `Invoke-RestMethod https://127.0.0.1:3050/api/tarefas`; esperado: coleção, fuso e instante válidos, sem proprietário. O proxy usa a porta real da API configurada, evitando ler/imprimir `.env`.

**Gate A:** Revisor verifica contratos, chamadas reais do driver, SQL/trigger, RLS, startup e HTTP. Executar cenários de banco/API da Tarefa9 já disponíveis. Corrigir bloqueios antes de avançar.

## Etapa B — interface e integração

### Tarefa 5: programação civil, filtros e hierarquia

**Criar:** `frontend/src/tarefas/modelo.ts`.

- [ ] Implementar as funções abaixo, única fonte das regras temporais e de contexto no frontend:

```ts
import type { Tarefa } from '../../../backend/src/tarefas/contratos.js';
export type Filtros = {
  situacao: 'todas' | 'pendentes' | 'concluidas' | 'vencidas';
  programacao: 'todas' | 'sem_data' | 'hoje' | 'periodo';
  de: string; ate: string;
};
export const FILTROS_INICIAIS: Filtros = {
  situacao: 'todas', programacao: 'todas', de: '', ate: '',
};
const relogio = new Intl.DateTimeFormat('en-CA-u-ca-gregory-nu-latn', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function momentoSP(agora: number): { dia: string; horario: string } {
  const partes = new Map(relogio.formatToParts(new Date(agora)).map(p => [p.type, p.value]));
  const obter = (campo: Intl.DateTimeFormatPartTypes) => {
    const valor = partes.get(campo);
    if (valor === undefined) throw new Error('Relógio indisponível.');
    return valor;
  };
  return { dia: `${obter('year').padStart(4, '0')}-${obter('month')}-${obter('day')}`,
    horario: `${obter('hour')}:${obter('minute')}` };
}
export function estaVencida(t: Tarefa, agora: number): boolean {
  if (t.estado !== 'pendente' || t.data === null) return false;
  const atual = momentoSP(agora);
  return t.data < atual.dia
    || (t.data === atual.dia && t.horario !== null && t.horario <= atual.horario);
}
export function corresponde(t: Tarefa, f: Filtros, agora: number): boolean {
  const situacao = f.situacao === 'todas'
    || f.situacao === 'pendentes' && t.estado === 'pendente'
    || f.situacao === 'concluidas' && t.estado === 'concluida'
    || f.situacao === 'vencidas' && estaVencida(t, agora);
  const agenda = f.programacao === 'todas'
    || f.programacao === 'sem_data' && t.data === null
    || f.programacao === 'hoje' && t.data === momentoSP(agora).dia
    || f.programacao === 'periodo' && t.data !== null && t.data >= f.de && t.data <= f.ate;
  return situacao && agenda;
}
export function montarModelo(tarefas: Tarefa[], filtros: Filtros, agora: number) {
  const porId = new Map(tarefas.map(t => [t.id, t]));
  const filhos = new Map<string | null, Tarefa[]>();
  for (const t of tarefas) {
    const irmaos = filhos.get(t.paiId) ?? [];
    irmaos.push(t); filhos.set(t.paiId, irmaos);
  }
  for (const irmaos of filhos.values()) irmaos.sort((a, b) => {
    if (a.criadaEm !== b.criadaEm) return a.criadaEm < b.criadaEm ? -1 : 1;
    return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
  });
  const correspondentes = new Set(tarefas.filter(t => corresponde(t, filtros, agora)).map(t => t.id));
  const visiveis = new Set(correspondentes);
  for (const id of correspondentes) {
    let pai = porId.get(id)?.paiId ?? null;
    for (let nivel = 1; pai !== null && nivel < 32; nivel++) {
      visiveis.add(pai); pai = porId.get(pai)?.paiId ?? null;
    }
  }
  return { porId, filhos, correspondentes, visiveis,
    filtrado: filtros.situacao !== 'todas' || filtros.programacao !== 'todas' };
}
export type ModeloTarefas = ReturnType<typeof montarModelo>;
export function idsDaSubarvore(tarefas: Tarefa[], id: string): Set<string> {
  const ids = new Set([id]);
  for (let nivel = 0; nivel < 32; nivel++) {
    const antes = ids.size;
    for (const t of tarefas) if (t.paiId !== null && ids.has(t.paiId)) ids.add(t.id);
    if (antes === ids.size) break;
  }
  return ids;
}
export function caminho(modelo: ModeloTarefas, id: string): string {
  const titulos: string[] = [];
  let atual = modelo.porId.get(id);
  for (let nivel = 0; atual && nivel < 32; nivel++) {
    titulos.unshift(atual.titulo);
    atual = atual.paiId === null ? undefined : modelo.porId.get(atual.paiId);
  }
  return titulos.join(' › ');
}
export function exibirDia(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
}
```

- [ ] No formulário de filtros, importar `DiaSchema` do contrato; aplicar período somente com ambas as datas válidas e `de <= ate`. Rascunho inválido não substitui os filtros vigentes.
- [ ] Rodar `npm run typecheck -w frontend`; esperado: zero.

### Tarefa 6: cliente HTTP e coordenação de consultas/mutações

**Criar:** `frontend/src/tarefas/api.ts`, `frontend/src/tarefas/Tarefas.tsx`.

- [ ] Implementar cliente com validação das respostas, limite de espera e sem repetição automática:

```ts
import { ListaTarefasSchema, TarefaRespostaSchema, ExclusaoRespostaSchema, ErroTarefasSchema,
  type CriarTarefa, type EditarTarefa } from '../../../backend/src/tarefas/contratos.js';
export class ErroApiTarefas extends Error {
  constructor(readonly codigo: string, readonly status: number) { super(codigo); }
}
async function chamar<T>(caminho: string, metodo: string, corpo: unknown | undefined,
  signal: AbortSignal, schema: { parse(valor: unknown): T }): Promise<T> {
  const resposta = await fetch(`/api/tarefas${caminho}`, {
    method: metodo, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    ...(corpo === undefined ? {} : {
      headers: { 'Content-Type': 'application/json', 'X-Arcana': '1' }, body: JSON.stringify(corpo),
    }),
  });
  if (!resposta.ok) {
    const erro = ErroTarefasSchema.safeParse(await resposta.json().catch(() => null));
    throw new ErroApiTarefas(erro.success ? erro.data.erro : 'resposta_invalida', resposta.status);
  }
  return schema.parse(await resposta.json());
}
export const listar = (signal: AbortSignal) => chamar('', 'GET', undefined, signal, ListaTarefasSchema);
export const criar = (entrada: CriarTarefa, signal: AbortSignal) =>
  chamar('', 'POST', entrada, signal, TarefaRespostaSchema);
export const editar = (id: string, entrada: EditarTarefa, signal: AbortSignal) =>
  chamar(`/${encodeURIComponent(id)}`, 'PUT', entrada, signal, TarefaRespostaSchema);
export const excluir = (id: string, versaoEsperada: number, signal: AbortSignal) =>
  chamar(`/${encodeURIComponent(id)}`, 'DELETE', { versaoEsperada }, signal, ExclusaoRespostaSchema);
```

- [ ] Declarar os estados e refs da tela; não copiar o objeto selecionado:

```ts
type Consulta =
  | { estado: 'carregando'; dados: Tarefa[] | null }
  | { estado: 'pronto'; dados: Tarefa[] }
  | { estado: 'erro'; dados: Tarefa[] | null };
type Editor =
  | { tipo: 'criar'; paiId: string | null; chave: string }
  | { tipo: 'editar'; id: string; chave: string };
type Aviso = { tipo: 'erro' | 'sucesso'; texto: string } | null;
```

`Tarefas` mantém consulta, editor, aviso, filtros aplicados/rascunho, relógio `agora`, overrides de expansão `Record<string, boolean>`, operação `'ociosa'|'enviando'` e confirmação `{id,versao,paiId}|null`. Os metadados da confirmação são o snapshot escolhido, não uma segunda coleção. Índices/contagens são derivados por `montarModelo`.

Refs locais: `geracao` iniciada em 0, `controleLeitura`/`controleMutacao` anuláveis, `emMutacao=false`, `montado=false`, referência temporal `{servidor:Date.now(),cliente:Date.now()}`, botão de criar e mapa de botões por ID.

Imports da tela: hooks React `useCallback`, `useEffect`, `useRef`, `useState`; contratos `Tarefa`, `CamposTarefa`; API `listar`, `criar`, `editar`, `excluir`, `ErroApiTarefas`; modelo e componentes das Tarefas5/7.

- [ ] Implementar invalidação e leitura, protegendo respostas anteriores à mutação:

```ts
const invalidarLeitura = useCallback(() => {
  geracao.current++;
  controleLeitura.current?.abort();
}, []);
const carregar = useCallback(async (): Promise<Tarefa[] | null> => {
  if (emMutacao.current) return null;
  invalidarLeitura();
  const numero = geracao.current;
  const controle = new AbortController();
  controleLeitura.current = controle;
  setConsulta(atual => ({ estado: 'carregando', dados: atual.dados }));
  try {
    const resposta = await listar(controle.signal);
    if (!montado.current || controle.signal.aborted || numero !== geracao.current) return null;
    const agoraServidor = Date.parse(resposta.agoraEm);
    referenciaTempo.current = { servidor: agoraServidor, cliente: Date.now() };
    setAgora(agoraServidor);
    setConsulta({ estado: 'pronto', dados: resposta.tarefas });
    return resposta.tarefas;
  } catch {
    if (montado.current && !controle.signal.aborted && numero === geracao.current) {
      setConsulta(atual => ({ estado: 'erro', dados: atual.dados }));
    }
    return null;
  }
}, [invalidarLeitura]);
```

- [ ] Implementar mutação serializada. Estabilizar a consulta após abortar GET: uma falha da mutação não pode deixar carregamento preso. Falha de resposta não comprova ausência de gravação.

```ts
async function mutar<T>(operacao: (signal: AbortSignal) => Promise<T>,
  aplicar: (dados: Tarefa[], resposta: T) => Tarefa[]): Promise<boolean> {
  if (emMutacao.current) return false;
  emMutacao.current = true;
  setOperacao('enviando'); setAviso(null); invalidarLeitura();
  setConsulta(atual => atual.dados === null
    ? { estado: 'erro', dados: null } : { estado: 'pronto', dados: atual.dados });
  const controle = new AbortController();
  controleMutacao.current = controle;
  let sucesso = false;
  try {
    const resposta = await operacao(controle.signal);
    if (!montado.current || controle.signal.aborted) return false;
    invalidarLeitura();
    setConsulta(atual => ({ estado: 'pronto', dados: aplicar(atual.dados ?? [], resposta) }));
    setAviso({ tipo: 'sucesso', texto: 'Alteração confirmada.' });
    sucesso = true;
    return true;
  } catch (erro) {
    if (montado.current && !controle.signal.aborted) {
      setConsulta(atual => atual.dados === null
        ? { estado: 'erro', dados: null } : { estado: 'pronto', dados: atual.dados });
      setAviso({ tipo: 'erro', texto: mensagemErro(erro) });
    }
    return false;
  } finally {
    emMutacao.current = false;
    if (montado.current) {
      setOperacao('ociosa');
      if (sucesso) void carregar();
    }
  }
}
```

- [ ] Definir `mensagemErro(erro: unknown): string` pelo código de `ErroApiTarefas`:

| Código | Texto |
|---|---|
| entrada_invalida | Confira os campos informados. |
| nao_encontrada | Esta tarefa não está mais disponível. Atualize a lista. |
| pai_nao_encontrado | A tarefa principal não está mais disponível. Atualize a lista. |
| versao_desatualizada | Esta tarefa mudou em outra janela. Seu rascunho foi preservado. |
| criacao_conflitante | Esta criação já foi registrada com outro conteúdo. Atualize a lista antes de repetir. |
| limite_profundidade | A hierarquia aceita até 32 níveis. |
| entrada_muito_grande | O conteúdo enviado é muito grande. |
| Demais erros | Não consegui confirmar a operação. Atualize a lista antes de repetir; o rascunho foi preservado. |

Não mostrar `erro.message` bruto. Falha oferece reconciliação explícita por “Atualizar lista”; essa ação não descarta o rascunho nem troca sua versão.

- [ ] Effect de ciclo de vida: marcar `montado=true`, chamar `carregar`; na limpeza marcar falso, invalidar GET e abortar espera da mutação. Funcionar também no ciclo extra do Strict Mode. Abortar cliente não promete cancelar gravação no servidor.
- [ ] Atualizar relógio sem polling de rede:

```ts
useEffect(() => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const atualizar = () => {
    clearTimeout(timer);
    const referencia = referenciaTempo.current;
    setAgora(referencia.servidor + Date.now() - referencia.cliente);
    if (!document.hidden) timer = setTimeout(atualizar, 30000);
  };
  atualizar();
  window.addEventListener('focus', atualizar);
  document.addEventListener('visibilitychange', atualizar);
  return () => {
    clearTimeout(timer);
    window.removeEventListener('focus', atualizar);
    document.removeEventListener('visibilitychange', atualizar);
  };
}, []);
```

O timer atende vencimento visível; não espera render. Pausa em segundo plano e recalcula imediatamente em foco/visibilidade.

- [ ] Conectar operações com os contratos concretos:
  - Criação: `criar({...campos,estado:'pendente',id:meta.id,paiId},signal)`; anexar retornada somente se ID ainda não está na lista.
  - Edição: primeiro conferir `meta.versaoEsperada !== null`; se nula, apresentar erro de formulário e retornar falso. Depois `editar(id,{...campos,versaoEsperada:meta.versaoEsperada},signal)`. Não usar `!` ou `as number`.
  - Concluir/reabrir: mesma edição, campos completos do nó selecionado, estado absoluto e versão escolhida. Não tocar filhos.
  - Exclusão: `excluir(id,versao,signal)`; remover localmente `idsDaSubarvore(dados,id)`, fechar modal só em sucesso. GET posterior reconcilia outras abas.
  - Fechar editor somente após criação/edição confirmada; em falha manter componente e chave.
- [ ] Bloquear outra mutação imediatamente pela ref, e ações incompatíveis pelo estado visível. Permitir rascunho persistir em refresh; não remontar formulário por atualizar coleção.

### Tarefa 7: formulário, árvore e acessibilidade

**Criar:** `frontend/src/tarefas/FormularioTarefa.tsx`, `frontend/src/tarefas/ItemTarefa.tsx`.
**Completar:** `frontend/src/tarefas/Tarefas.tsx`.

- [ ] Definir interfaces dos componentes:

```ts
// FormularioTarefa.tsx: importar Tarefa, CamposTarefa e CamposTarefaSchema do contrato.
export interface MetadadosFormulario { id: string; versaoEsperada: number | null }
export interface PropsFormulario {
  tipo: 'criar' | 'editar'; inicial: Tarefa | null; ocupado: boolean;
  aoSalvar(campos: CamposTarefa, meta: MetadadosFormulario): Promise<boolean>;
  aoDescartar(): void; aoRecarregar(): Promise<void>;
}
// ItemTarefa.tsx: importar Tarefa do contrato e ModeloTarefas de modelo.ts.
export interface PropsItem {
  tarefa: Tarefa; modelo: ModeloTarefas; nivel: number; agora: number;
  expansoes: Record<string, boolean>; ocupado: boolean;
  aoExpandir(id: string, expandido: boolean): void;
  aoEditar(id: string): void; aoAdicionar(paiId: string): void;
  aoEstado(tarefa: Tarefa, estado: Tarefa['estado']): void;
  aoExcluir(tarefa: Tarefa): void;
  registrarBotao(id: string, elemento: HTMLButtonElement | null): void;
}
```

- [ ] Exportar `FormularioTarefa(props: PropsFormulario)` e `ItemTarefa(props: PropsItem)` como componentes de módulo. Exportar `Tarefas()` como tela; não definir componentes dentro do render.
- [ ] Formulário guarda rascunho e versão apenas ao montar. Strings vazias dos inputs data/hora viram `null` antes de validar com `CamposTarefaSchema`; criação permanece pendente. Edição pode alterar estado.
- [ ] Gerar UUID no primeiro envio de criação, guardado em ref; tentativas mantêm esse UUID. Guardar versão inicial da edição em ref; props novas não a substituem.
- [ ] Campos: título com `required`, anotação em textarea, data em `input type='date'`, horário em `input type='time' step={60}` e estado na edição. Cada label tem `htmlFor`; erros usam `aria-invalid` e `aria-describedby`. Focar primeiro campo inválido via `formRef.current.elements.namedItem(nome)` e `instanceof HTMLElement`, sem timer/querySelector.
- [ ] Associar erros Zod pelo primeiro elemento string de `issue.path`; `horario` recebe erro de horário sem data. Somente enviar saída normalizada de `CamposTarefaSchema.safeParse`.
- [ ] Botões “Salvar”, bloqueado no envio, “Descartar rascunho” e, na edição, “Descartar rascunho e recarregar”. A última ação carrega coleção e somente troca chave do editor se o nó existir; se não existir, informa e conserva rascunho.
- [ ] Manter formulário montado se ID deixar de existir em uma recarga externa. Seu modo continua editar; não virar criação nem desmontar rascunho. Uma nova gravação recebe404. Chave muda só por seleção explícita ou descarte/recarregamento explícito.
- [ ] Item usa li, bloco textual e ul filha. Filhos vêm de `modelo.filhos.get(id)`, restritos a `visiveis`, com `key={filho.id}` e `nivel+1`. Raízes partem de `filhos.get(null)` restritas a visíveis.
- [ ] Expansão normal: override por ID ou default `paiId===null`. Durante filtro, caminhos ficam abertos; controles não ocultam resultados nem alteram overrides. Sem filhos visíveis, não mostrar expansão.
- [ ] Controle de expansão com `aria-expanded` e nome com o título. Ações nativas Editar/Adicionar subtarefa/Concluir ou Reabrir/Excluir. No nível32 bloquear adicionar e informar limite; pai concluído pode receber filha.
- [ ] Identificar “Contexto” em nós sem correspondência. Contagem é `correspondentes.size`. Níveis acima de5 mostram `caminho(modelo,id)` com quebra de texto.
- [ ] Anotação como texto `{tarefa.anotacao}` e `white-space:pre-wrap`; não interpretar HTML/Markdown. Data por `exibirDia`, horário literal; “Vencida” somente por `estaVencida`.
- [ ] Filtros em form: rascunho/aplicados separados, opções da Spec, validar período antes de Aplicar. Limpar repõe `FILTROS_INICIAIS` e preserva expansão normal.
- [ ] Estados observáveis: carregamento inicial, coleção vazia, ausência de correspondências, falha inicial, falha de refresh com dados anteriores e tentativa explícita. Não afirmar que gravação não ocorreu quando resposta falhou.
- [ ] Modal nativo dialog, título associado e texto: “Excluir esta tarefa e todas as suas subtarefas, em qualquer nível? A exclusão será permanente.” Botões Cancelar/Excluir permanentemente. Effect abre `showModal` na seleção e fecha `close` ao limpar. Escape cancela fora do envio; durante envio impedir fechamento que aparente cancelamento de gravação.
- [ ] Após exclusão, foco no botão do pai sobrevivente registrado ou Nova tarefa. Cancelamento devolve ao gatilho. Executar foco após fechar/atualizar pelo Effect correspondente, sem timer. Mensagens de sucesso em `role='status'`, erros em `role='alert'`; foco visível.
- [ ] Todas as ações por teclado. Não usar roles tree/menu sem seus comportamentos completos. Nenhuma animação é necessária para entender a hierarquia.

### Tarefa 8: navegação, estilos e documentação

**Modificar:** `frontend/src/App.tsx`, `frontend/src/estilos.css`, `CLAUDE.md`.

- [ ] Importar `Tarefas` e preservar listener hash/instância do chat. Modificar apenas seleção e composição:

```tsx
const emFinancas = tela === '#/financas';
const emTarefas = tela === '#/tarefas';
const emAgenteNF = !emFinancas && !emTarefas;
// Dentro do nav existente:
<a href="#/agentenf" aria-current={emAgenteNF ? 'page' : undefined}>AgenteNF</a>
<a href="#/financas" aria-current={emFinancas ? 'page' : undefined}>Finanças</a>
<a href="#/tarefas" aria-current={emTarefas ? 'page' : undefined}>Tarefas</a>
// Conteúdo, mantendo Chat montado:
<div hidden={!emAgenteNF}><Chat /></div>
{emFinancas && <Financas />}
{emTarefas && <Tarefas />}
```

- [ ] Acrescentar CSS do domínio, sem trocar estratégia:

```css
.tarefas { max-width: 960px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; box-sizing: border-box; }
.tarefas h1 { font-size: 1.25rem; margin: 0; }
.tarefas-cabecalho, .tarefas-acoes { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tarefas-lista, .tarefas-lista ul { list-style: none; margin: 0; padding: 0; }
.tarefa-bloco { padding: 12px; margin-block: 8px; border: 1px solid #dce2e6; border-radius: 8px; background: #fff; overflow-wrap: anywhere; }
.tarefa-anotacao { white-space: pre-wrap; }
.tarefa-caminho { display: block; overflow-wrap: anywhere; }
.tarefa-contexto { border-style: dashed; }
.tarefas-formulario { display: flex; flex-direction: column; gap: 8px; }
.tarefas-formulario input, .tarefas-formulario textarea, .tarefas-formulario select { font: inherit; max-width: 100%; box-sizing: border-box; }
.tarefas-confirmacao { max-width: min(480px, calc(100vw - 32px)); border: 1px solid #dce2e6; border-radius: 8px; padding: 16px; }
.navegacao { flex-wrap: wrap; }
```

Recuo apenas no bloco de cada nó com `paddingInlineStart: Math.min(nivel-1,4)*12`; listas não acumulam padding. Sem animação contínua, memoização ou virtualização sem medição. Expansão custa layout/paint apenas quando acionada.

- [ ] Em `CLAUDE.md`, acrescentar rota/mapa, referências Spec/Plan no local autorizado, São Paulo, estados independentes, limite32 e exclusão permanente. Preservar regras de credenciais, HTTPS, papéis e ausência de suíte.
- [ ] Rodar `npm run typecheck` e `npm run build -w frontend`; esperado: ambos zero, sem dependência nova.

**Gate B:** Revisor confere Spec e Tarefas5–8, teclado, filtros, hierarquia profunda, falha/rascunho, atualização temporal e disputa GET/mutação. Corrigir bloqueios com mesmos agentes antes da etapa final.

## Etapa C — verificação integrada

### Tarefa 9: banco, API e regras derivadas

**Arquivos de produção:** nenhum adicional.
**Artefato temporário futuro:** `.local/planejamento/verificar-tarefas.mjs`, somente durante execução. Não é suíte, dependência ou arquivo versionado; pode ser removido após registrar resultados.

- [ ] Rodar `npm run typecheck` e `npm run build -w frontend`. Esperado: zero. Se falhar, corrigir antes dos cenários comportamentais.
- [ ] Executar `npm run dev` após migração, ou usar instância existente confirmada. A CLI do verificador abaixo roda na raiz e usa TLS com CA local real; nunca usar bypass de certificado.
- [ ] Para verificações repetíveis sem montar suíte, usar este conteúdo no artefato temporário indicado. Todas as raízes de API usam UUIDs gerados nesta execução; SQL de invariantes faz rollback. A fixture de outro proprietário usa somente o migrador e é removida pelo seu UUID no finally.

```js
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { request } from 'node:https';
import { loadEnvFile } from 'node:process';
import postgres from 'postgres';
import { lerCaLocal } from '../../backend/src/http/tls.ts';
import { verificarSeguranca } from '../../backend/src/db/seguranca.ts';
import { montarModelo, estaVencida, FILTROS_INICIAIS } from '../../frontend/src/tarefas/modelo.ts';

let sql;
let migrador;
try {
  loadEnvFile('backend/.env.migracoes');
  if (!process.env.DATABASE_URL || !process.env.MIGRATION_DATABASE_URL) throw new Error('Configuração ausente.');
  sql = postgres(process.env.DATABASE_URL, { max: 5, onnotice: () => {} });
  migrador = postgres(process.env.MIGRATION_DATABASE_URL, { max: 1, onnotice: () => {} });
} catch {
  console.error('Configuração de banco indisponível ou inválida. Confira os arquivos privados sem imprimir seus valores.');
  process.exit(1);
}
const raizes = new Set();
const outroId = randomUUID();
const ca = lerCaLocal();
const porta = Number(process.env.PORT ?? 4050);
function api(metodo, caminho = '', corpo, proteger = true) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? undefined : JSON.stringify(corpo);
    const req = request({ hostname: '127.0.0.1', port: porta, path: `/api/tarefas${caminho}`,
      method: metodo, ca, headers: dados === undefined ? {} : {
        'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados), ...(proteger ? { 'X-Arcana': '1' } : {}),
      } }, res => {
      let texto = '';
      res.setEncoding('utf8'); res.on('data', parte => { texto += parte; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, corpo: JSON.parse(texto), headers: res.headers }); }
        catch { reject(new Error('Resposta não JSON.')); }
      });
    });
    req.on('error', reject);
    req.setTimeout(10000, () => req.destroy(new Error('Tempo esgotado.')));
    req.end(dados);
  });
}
const nova = (id, paiId = null) => ({ id, paiId, titulo: 'Verificação dirigida Tarefas',
  anotacao: null, estado: 'pendente', data: null, horario: null });
const edicao = t => ({ titulo: t.titulo, anotacao: t.anotacao, estado: t.estado,
  data: t.data, horario: t.horario, versaoEsperada: t.versao });
const codigo = (r, status, erro) => { assert.equal(r.status, status); assert.equal(r.corpo.erro, erro); };
try {
  await verificarSeguranca(sql);
  await migrador`INSERT INTO public.tarefas (id, proprietario_banco, titulo)
    VALUES (${outroId}, 'arcana_verificacao_outro', 'Fixture de isolamento')`;
  assert.equal((await sql`SELECT id FROM public.tarefas WHERE id = ${outroId}`).length, 0);
  assert.equal((await sql`UPDATE public.tarefas SET titulo = 'inacessivel' WHERE id = ${outroId} RETURNING id`).length, 0);
  assert.equal((await sql`DELETE FROM public.tarefas WHERE id = ${outroId} RETURNING id`).length, 0);

  const rollback = new Error('rollback deliberado');
  try {
    await sql.begin(async tx => {
      const raiz = randomUUID();
      await tx`INSERT INTO public.tarefas (id, titulo) VALUES (${raiz}, 'Fixture rollback')`;
      const rejeitar = (operacao, estado) => assert.rejects(tx.savepoint(operacao),
        e => e instanceof postgres.PostgresError && e.code === estado);
      await rejeitar(s => s`UPDATE public.tarefas SET id = ${randomUUID()} WHERE id = ${raiz}`, '23514');
      await rejeitar(s => s`UPDATE public.tarefas SET pai_id = ${randomUUID()} WHERE id = ${raiz}`, '23514');
      await rejeitar(s => s`INSERT INTO public.tarefas (id, titulo, data_programada)
        VALUES (${randomUUID()}, 'Invalida', 'infinity'::date)`, '23514');
      await rejeitar(s => s`INSERT INTO public.tarefas (id, titulo, data_programada, horario_programado)
        VALUES (${randomUUID()}, 'Invalida', DATE '2026-11-15', TIME '24:00')`, '23514');
      await rejeitar(s => s`INSERT INTO public.tarefas (id, titulo, data_programada, horario_programado)
        VALUES (${randomUUID()}, 'Invalida', DATE '2026-11-15', TIME '09:00:01')`, '23514');
      await rejeitar(s => s`INSERT INTO public.tarefas (id, proprietario_banco, titulo)
        VALUES (${randomUUID()}, 'arcana_verificacao_outro', 'Inacessivel')`, '42501');
      await rejeitar(s => s`INSERT INTO public.tarefas (id, pai_id, titulo)
        VALUES (${randomUUID()}, ${outroId}, 'Pai de outro proprietario')`, '23503');
      const a = randomUUID(); const b = randomUUID();
      await rejeitar(s => s`INSERT INTO public.tarefas (id, pai_id, titulo)
        VALUES (${a}, ${b}, 'Ciclo A'), (${b}, ${a}, 'Ciclo B')`, '23503');
      const proprio = randomUUID();
      await rejeitar(s => s`INSERT INTO public.tarefas (id, pai_id, titulo)
        VALUES (${proprio}, ${proprio}, 'Ciclo direto')`, '23514');
      throw rollback;
    });
  } catch (erro) { if (erro !== rollback) throw erro; }

  const raizId = randomUUID(); raizes.add(raizId);
  const entrada = nova(raizId);
  const criada = await api('POST', '', entrada);
  assert.equal(criada.status, 201);
  assert.equal(criada.headers['cache-control'], 'no-store');
  assert.equal((await api('POST', '', entrada)).status, 200);
  codigo(await api('POST', '', { ...entrada, titulo: 'Outro conteúdo' }), 409, 'criacao_conflitante');
  codigo(await api('POST', '', { ...nova(randomUUID()), horario: '09:00' }), 400, 'entrada_invalida');
  codigo(await api('POST', '', { ...nova(randomUUID()), proprietario_banco: 'x' }), 400, 'entrada_invalida');
  codigo(await api('POST', '', nova(randomUUID()), false), 403, 'requisicao_nao_permitida');
  codigo(await api('POST', '', { ...nova(randomUUID()), anotacao: 'x'.repeat(20000) }), 413, 'entrada_muito_grande');
  codigo(await api('POST', '', nova(randomUUID(), randomUUID())), 404, 'pai_nao_encontrado');

  const filhaId = randomUUID();
  const filha = await api('POST', '', { ...nova(filhaId, raizId), data: '2026-11-15', horario: '09:00' });
  assert.equal(filha.status, 201);
  const concluida = await api('PUT', `/${raizId}`, { ...edicao(criada.corpo.tarefa), estado: 'concluida' });
  assert.equal(concluida.status, 200);
  codigo(await api('PUT', `/${raizId}`, edicao(criada.corpo.tarefa)), 409, 'versao_desatualizada');
  codigo(await api('DELETE', `/${raizId}`, { versaoEsperada: 1 }), 409, 'versao_desatualizada');
  const lista = await api('GET'); assert.equal(lista.status, 200);
  const filhaAtual = lista.corpo.tarefas.find(t => t.id === filhaId);
  assert.equal(filhaAtual.estado, 'pendente'); assert.equal(filhaAtual.horario, '09:00');
  assert.equal(Object.hasOwn(filhaAtual, 'proprietario_banco'), false);
  const modelo = montarModelo([concluida.corpo.tarefa, filhaAtual],
    { ...FILTROS_INICIAIS, situacao: 'pendentes' }, Date.parse('2026-11-15T12:00:00Z'));
  assert.deepEqual([...modelo.correspondentes], [filhaId]); assert(modelo.visiveis.has(raizId));
  assert.equal(estaVencida(filhaAtual, Date.parse('2026-11-15T11:59:59.999Z')), false);
  assert.equal(estaVencida(filhaAtual, Date.parse('2026-11-15T12:00:00Z')), true);
  assert.equal(estaVencida({ ...filhaAtual, horario: null }, Date.parse('2026-11-16T02:59:59.999Z')), false);
  assert.equal(estaVencida({ ...filhaAtual, horario: null }, Date.parse('2026-11-16T03:00:00Z')), true);
  assert.equal(estaVencida({ ...filhaAtual, estado: 'concluida' }, Date.parse('2026-11-16T03:00:00Z')), false);

  const repetir = nova(randomUUID(), raizId);
  const criacoes = await Promise.all([api('POST', '', repetir), api('POST', '', repetir)]);
  assert.deepEqual(criacoes.map(r => r.status).sort(), [200, 201]);
  const edicoes = await Promise.all([
    api('PUT', `/${filhaId}`, { ...edicao(filhaAtual), titulo: 'Janela A' }),
    api('PUT', `/${filhaId}`, { ...edicao(filhaAtual), titulo: 'Janela B' }),
  ]);
  assert.deepEqual(edicoes.map(r => r.status).sort(), [200, 409]);

  const profundaId = randomUUID(); raizes.add(profundaId);
  let pai = null;
  for (let nivel = 1; nivel <= 32; nivel++) {
    const id = nivel === 1 ? profundaId : randomUUID();
    assert.equal((await api('POST', '', nova(id, pai))).status, 201); pai = id;
  }
  codigo(await api('POST', '', nova(randomUUID(), pai)), 409, 'limite_profundidade');
  const disputaId = randomUUID(); raizes.add(disputaId);
  assert.equal((await api('POST', '', nova(disputaId))).status, 201);
  const novaFilha = randomUUID();
  const disputa = await Promise.all([
    api('POST', '', nova(novaFilha, disputaId)), api('DELETE', `/${disputaId}`, { versaoEsperada: 1 }),
  ]);
  assert([201, 404].includes(disputa[0].status)); assert.equal(disputa[1].status, 200);
  assert.equal((await sql`SELECT id FROM public.tarefas WHERE id IN (${disputaId}, ${novaFilha})`).length, 0);
  assert.equal((await api('DELETE', `/${raizId}`, { versaoEsperada: concluida.corpo.tarefa.versao })).status, 200);
  assert.equal((await sql`SELECT id FROM public.tarefas WHERE id IN (${raizId}, ${filhaId}, ${repetir.id})`).length, 0);
  console.log('Verificação dirigida de banco/API/modelo concluída.');
} catch (erro) {
  const local = erro instanceof assert.AssertionError
    ? erro.stack?.split('\n').find(linha => linha.includes('verificar-tarefas.mjs')) : undefined;
  console.error('Verificação dirigida falhou.', local ?? 'Confira a etapa com saída redigida; não imprima erros de conexão ou SQL bruto.');
  process.exitCode = 1;
} finally {
  try {
    if (raizes.size > 0) await sql`DELETE FROM public.tarefas
      WHERE proprietario_banco = CURRENT_USER AND id = ANY(${sql.array([...raizes])}::uuid[])`;
    await migrador`DELETE FROM public.tarefas WHERE id = ${outroId}
      AND proprietario_banco = 'arcana_verificacao_outro'`;
  } catch {
    console.error('Limpeza das fixtures não concluída; remover somente os UUIDs gerados nesta execução.');
    console.error(JSON.stringify({ raizesDaVerificacao: [...raizes], fixtureIsolamento: outroId }));
    process.exitCode = 1;
  } finally {
    await Promise.all([sql.end({ timeout: 5 }), migrador.end({ timeout: 5 })]);
  }
}
```

Comando PowerShell na raiz:

```powershell
node --env-file=backend/.env --import tsx .local/planejamento/verificar-tarefas.mjs
```

Esperado: mensagem de conclusão e exit0. Se falhar, registrar qual asserção falhou sem imprimir ambiente, payloads privados ou erro bruto do driver. Não repetir indiscriminadamente com fixtures de execução anterior: guardar os IDs próprios para eventual limpeza exata. Esse roteiro não altera proteções do banco pessoal.

- [ ] Complementar fronteiras de contrato: título vazio/200/201 caracteres, anotação2000/2001, ano0000, dia inexistente, hora24:00/segundos, campos omitidos em vez de null, versaoEsperada0/fracionária, ID inválido e query não vazia. Esperado:400, sem alteração de linha; entradas válidas dos limites devem persistir e retornar normalizadas.
- [ ] Verificar dados após reiniciar a aplicação; fixtures criadas manualmente devem reaparecer com datas intactas. Não confundir sucesso de resposta com prova de persistência após reinício.
- [ ] Conferir startup positivo pelo script e logs sem credenciais. Para cenário negativo de schema/trigger/RLS divergente, usar somente banco descartável preparado com mesmos papéis/migrações: remover/desabilitar proteção nele, iniciar com login runtime e conferir falha antes de jobs; restaurar somente o descartável. Se ambiente descartável não estiver disponível, registrar cenário negativo não executado e revisão estática realizada. Nunca quebrar RLS/trigger do banco pessoal para testar.

### Tarefa 10: cenários de interface e revisão final

**Modificar:** somente arquivos já pertencentes à etapa corrigida, quando houver achado concreto.

- [ ] Executar roteiro na interface local, usando fixtures próprias. Conferir cada linha abaixo e registrar resultado/limitação, sem inventar evidência automatizada:

| Cenário da Spec | Ação e resultado esperado |
|---|---|
| 1 | Criar raiz/filha/neta com agendas diferentes; recarregar e reiniciar; dados preservados. |
| 2 | Árvore de32 níveis aceita; adicionar33 rejeita sem nó parcial. Script também cobre API. |
| 3 | Banco/API rejeitam pai ausente, ciclos e mudanças de identidade/vínculo; isolamento preservado. |
| 4 | Concluir/reabrir ancestral conserva descendentes; criar filha pendente sob concluído continua permitido. |
| 5 | Filtrar pendentes encontra neta sob ancestrais concluídos; estes são Contexto e não contam como resultados. |
| 6 | Combinar filtros por E; período inclusivo; inválido conserva filtro anterior; limpar restaura expansão normal. |
| 7 | 08:59:59.999 antes e09:00:00 vencida; sem hora vence no dia seguinte; concluída não vence. Script cobre instantes fixos. |
| 8 | Agendar horário próximo e deixar tela aberta; atualizar em até1min. Ocultar aba e retornar; atualizar imediatamente sem GET periódico. |
| 9 | Clique repetido/reenvio mantém UUID e uma linha. Conteúdo divergente recebe conflito. Sem retry automático. |
| 10 | Editar em duas abas a partir da mesma versão; segunda falha e mantém rascunho; descarte/recarregamento é explícito. |
| 11 | Abrir confirmação, editar o nó em outra aba, confirmar;409 e nenhuma exclusão. |
| 12 | Abrir confirmação, adicionar descendente em outra aba, confirmar; remove toda subárvore atual, incluindo o novo nó. |
| 13 | Disputar criar filha/excluir ancestral: ambos podem confirmar com filha depois removida, ou criação404; jamais órfão/500 exposto. |
| 14 | DevTools offline durante envio/refresh: manter rascunho, mensagem de resultado não confirmado e atualização explícita. GET abortado por mutação que falha não deixa carregamento infinito. |
| 15 | Anotação `<img src=x onerror=alert(1)>` é texto literal; quebras de linha preservadas. |
| 16 | Conversar no AgenteNF, alternar Finanças/Tarefas e voltar: chat preservado, somente link atual marcado; acesso direto `#/tarefas` funciona. |
| 17 | Tab/Shift+Tab/Enter/Space/Escape; foco modal/retorno; excluir devolve foco ao pai/Nova tarefa; viewport320px e árvore profunda legíveis. |
| 18 | RLS/runtime/startup positivo executados; negativo somente em descartável ou limitação explícita. |
| 19 | Leitura antiga terminando depois de mutação confirmada não restaura valor anterior; testar o mesmo caso com mutação que falha e conferir estado estável. |

- [ ] Para cenário19, usar override temporário de fetch somente no DevTools e restaurá-lo ao terminar; reter a resposta de um GET já recebido antes de expô-la ao código da tela. Assim o snapshot antigo é real. Não deixar override em código de produção:

```js
const fetchOriginalTarefas = window.fetch.bind(window);
let liberarLeituraAntiga;
window.fetch = async (entrada, opcoes) => {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  const metodo = (opcoes?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
  const resposta = await fetchOriginalTarefas(entrada, opcoes);
  if (url.endsWith('/api/tarefas') && metodo === 'GET') {
    window.fetch = fetchOriginalTarefas;
    await new Promise(resolve => { liberarLeituraAntiga = resolve; });
  }
  return resposta;
};
```

Clicar Atualizar lista, aguardar o GET aparecer concluído em Network, editar/concluir um nó, esperar confirmação, executar `liberarLeituraAntiga()` no console. Valor confirmado permanece. Repetir com resposta de mutação bloqueada/falha; a consulta não permanece carregando. Ao fim, `window.fetch = fetchOriginalTarefas`. Esse procedimento verifica também token de geração, porque não depende apenas de abortar uma conexão ainda pendente.

- [ ] Verificar ordenação estável entre irmãos após editar/concluir; datas não reordenam. Sem filtro, raízes começam abertas e overrides mantêm escolhas; filtro abre caminhos sem alterar overrides.
- [ ] Servir o build em preview HTTPS local, sem nova infraestrutura ou arquivo de configuração. Com API ativa e build pronto, executar em outro terminal na raiz:

```powershell
$previewCodigo = @'
import { preview } from 'vite';
import { Agent } from 'node:https';
import { lerTlsLocal, lerCaLocal } from './backend/src/http/tls.ts';
const servidor = await preview({
  configFile: false,
  root: 'frontend',
  preview: {
    host: '127.0.0.1', port: 3051, strictPort: true, https: lerTlsLocal(),
    proxy: {
      '/api': {
        target: 'https://127.0.0.1:' + (process.env.PORT ?? 4050),
        agent: new Agent({ ca: lerCaLocal() }), secure: true,
      },
    },
  },
});
servidor.printUrls();
'@
$previewCodigo | node --env-file=backend/.env --import tsx --input-type=module
```

Esperado: preview em `https://127.0.0.1:3051/#/tarefas`, arquivos de `frontend/dist` e API via proxy com certificado verificado. Encerrar com Ctrl+C ao fim. A API `preview` e `PreviewOptions extends CommonServerOptions`/`https` foram conferidas nas declarações locais do Vite.
- [ ] Medir build de produção com conjunto representativo de várias raízes e árvore profunda, CPU4–6×. Usar o preview HTTPS do passo anterior, com proxy API e CA preservados; não trocar para HTTP ou desabilitar TLS. Se só houver ambiente dev disponível, registrar medição como dev, não evidência de produção. Registrar interação dos filtros, expandir e editar; investigar long tasks e interações acima200ms antes de introduzir memoização/virtualização. Nenhuma otimização declarada sem medição.
- [ ] Conferir sem movimento: funcionalidades equivalentes com `prefers-reduced-motion`; não há animação necessária. Confirmar ausência de timers ativos em aba oculta e ausência de polling de tarefas em Network.
- [ ] Rodar uma vez ao final `npm run typecheck`, `npm run build -w frontend`, `git diff --check` e `git status --short`. Esperado: comandos zero e apenas alterações da funcionalidade (além de alterações alheias previamente identificadas). Não repetir checks sem mudança/falha nova.

**Gate C — revisão final integrada:** mesmo Revisor inspeciona código real e evidências, incluindo arquivos novos e funções chamadas. Requisitos antes de qualidade/segurança/integração. Achados com severidade, arquivo/linha, cenário, impacto e correção; distinguir implementação de planejamento e melhoria opcional. Implementador corrige bloqueios e o mesmo Revisor reavalia o delta. Entrega não é concluída com bloqueio pendente.

## Rastreabilidade final

| Requisito | Tarefas/aceite principal |
|---|---|
| R01 | 4,6,8,10: rota/API e navegação ativa/acesso direto. |
| R02 | 1–3,7,9: contrato completo/null, normalização, texto literal e programação. |
| R03 | 2,3,5,7,9: recursividade própria, ciclo impossível,32 níveis. |
| R04 | 3,6,7,9–10: estados absolutos/independentes, nenhuma cascata de conclusão. |
| R05 | 5,7,10: correspondências com ancestrais, expansão restaurada e ordenação estável. |
| R06 | 1,2,5–7,9–10: dia civil/SP, fronteiras e atualização em foco/tempo. |
| R07 | 2–4,6–7,9–10: confirmação abrangente, versão do nó e cascata atômica. |
| R08 | 2–4,9: PG/RLS/FORCE, identidade, migração exata, UUID/versionamento e disputas. |
| R09 | 1,4,6–7,9–10: erros estáveis, rascunho, leitura antiga e falha sem sucesso fictício. |
| R10 | 8,10: chat montado, Finanças preservadas, build/typecheck e escopo controlado. |

Critérios transversais da Spec: teclado/viewport nas Tarefas7/10; evidências e limitações em9/10; sem dependências/suíte/commits nas regras e revisão final.

## Evidências esperadas e limites

Relatório final da futura execução: arquivos alterados, resultados/exit codes, cenários efetivamente exercitados, achados corrigidos, medições e limitações. Checkboxes marcam realização comprovada, não existência de código.

Typecheck/build verificam tipos/empacotamento; smoke dirigido não é suíte automatizada nem prova universal de ausência de corridas. Cenários de tempo, foco e respostas atrasadas precisam de interação real; revisão estática não deve ser apresentada como execução. Registrar especificamente se startup negativo ou medição de produção não puderam ser feitos.

## Suposições

Uso pessoal/local; infraestrutura provisionada segundo o projeto; sem sincronização em tempo real. Deduplicação vale enquanto o UUID existe. Listagem completa tem verificação representativa, não promessa de escala ilimitada.

## Perguntas em aberto

Nenhuma decisão de negócio bloqueia o plano. Disponibilidade de ambiente descartável e medição de produção afetam a evidência futura e devem ser registradas durante execução.

## Fora do escopo / recomendações separadas

Notificações, recorrência, calendário, chat/IA, sincronização Obsidian, colaboração, projetos/categorias, prioridades, anexos, drag/drop, reparenting, conclusão em cascata, offline, lixeira, histórico, paginação e infraestrutura de testes. Script residual `test` e notas conceituais antigas permanecem questões separadas.

## Self-review da elaboração

- Cobertura: R01–R10 e todos os19 cenários têm tarefa e resultado verificável.
- Contratos: nomes e assinaturas compartilhados; versão anulável do formulário é conferida antes de PUT; DiaSchema exportado; status indexável tipado.
- Integridade: proteção no banco, profundidade com raiz1, FK de proprietário, cascata somente na exclusão.
- Concorrência: UUID estável, edição/exclusão versionadas, mutação serial na tela, invalidação de GET antes/depois e estabilização da consulta em falha.
- Fontes locais: assinatura postgres e prefixTrailingSlash conferidos nas dependências instaladas; nenhuma API externa presumida.
- Escopo: nenhuma dependência, commit ou implementação executados na elaboração; somente este scratchpad documental foi escrito para transferência ao principal.
- Plano não contém requisitos pendentes ou passos para implementar funcionalidade fora do escopo; instruções ao executor descrevem como verificar e relatam limites reais.


- Revisão do principal: cobertura da Spec conferida; corrigidas orientações de tipagem, estado após falha, diagnóstico seguro das fixtures e quoting PowerShell.
- Verificação documental realizada: sintaxe dos dois blocos JavaScript conferida com node --check; dois blocos PowerShell analisados sem erros; dez tarefas e nenhum marcador de rascunho. Blocos TypeScript e funcionalidade não foram compilados nem executados nesta etapa.

- Correção do verificador durante execução: o cliente node:https envia Content-Length explícito quando há corpo, inclusive DELETE; isso evita confundir ausência de transporte do corpo com rejeição da API.
