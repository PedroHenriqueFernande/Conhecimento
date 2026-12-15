---
tipo: plan
status: Tasks 1 a 5 concluídas; Task 6 (sessões reais) aguardando Pedro
atualizado: 2026-11-12
---

# Carregamento de Contexto dos Projetos — Plan

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`).
>
> **Regras desta execução:**
> - **Nunca fazer `git commit`, `git add` ou `git rm`.** Pedro commita manualmente. As pastas `~/.claude` e `~/.codex` não são repositórios de qualquer forma.
> - Spec aprovada: [[Carregamento de Contexto dos Projetos - Spec]] (nesta mesma pasta).
> - O script e os testes vivem em `C:\Users\pedro\.claude\scripts\` (pasta de scripts próprios; `hooks\` é gerenciada pelo GSD e não deve receber arquivos novos).
> - Faça um **backup** antes de editar cada arquivo de configuração. Se um JSON ficar inválido, restaure o backup antes de continuar.
> - Textos em português do Brasil.

**Goal:** Ao iniciar um chat ou após uma compactação, o chat principal do Claude Code e do Codex recebe automaticamente `Pedro.md` e a nota principal do projeto da pasta aberta, e passa a seguir uma regra de leitura proporcional.

**Architecture:** Um único script Node (`contexto-projeto.mjs`) lê o vault do Obsidian, identifica o projeto comparando a pasta aberta com o campo `repositorio:` das notas de projeto e devolve o contexto no formato `hookSpecificOutput.additionalContext`. Ele é registrado como hook `SessionStart` (`startup|clear|compact`) nos dois ambientes. A regra de comportamento é escrita nas instruções globais de cada ferramenta.

**Tech Stack:** Node.js 24 (`node:test`, sem dependências), hooks do Claude Code (`settings.json`) e do Codex (`hooks.json`), arquivos Markdown de instruções.

**Estado de partida verificado em 12/11/2026:** `~/.claude/scripts/` existe e contém só `sync-agente-codex.py`; `settings.json` e `hooks.json` do Codex já têm `SessionStart` com os hooks do GSD (`gsd-check-update.js` e `gsd-session-state.sh`), que não devem ser alterados. O protótipo desta tarefa foi validado antes (15 testes) e depois corrigido na revisão (23 testes passando e execução contra o vault real).

---

## Mapa de arquivos

| Arquivo | Ação |
| --- | --- |
| `C:\Users\pedro\.claude\scripts\contexto-projeto.mjs` | Criar: o hook |
| `C:\Users\pedro\.claude\scripts\tests\contexto-projeto.test.mjs` | Criar: testes do hook |
| `C:\Users\pedro\.claude\settings.json` | Modificar: nova entrada em `hooks.SessionStart` |
| `C:\Users\pedro\.codex\hooks.json` | Modificar: nova entrada em `SessionStart` |
| `C:\Users\pedro\.claude\CLAUDE.md` | Modificar: nova seção no final |
| `C:\Users\pedro\.codex\AGENTS.md` | Modificar: nova seção antes de "Nossos agentes" |
| `C:\Users\pedro\.codex\config.toml` | Modificar só se o limite do Codex for configurável (Task 4) |

---

### Task 1: Script e testes (TDD)

**Files:**
- Create: `C:\Users\pedro\.claude\scripts\tests\contexto-projeto.test.mjs`
- Create: `C:\Users\pedro\.claude\scripts\contexto-projeto.mjs`

- [x] **Step 1: Criar a pasta de testes e escrever o teste**

Run: `mkdir -p /c/Users/pedro/.claude/scripts/tests`

Criar `C:\Users\pedro\.claude\scripts\tests\contexto-projeto.test.mjs` com exatamente:

```js
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContext, cutBySections, norm, parseNote } from '../contexto-projeto.mjs';

const script = fileURLToPath(new URL('../contexto-projeto.mjs', import.meta.url));
let vault;

const note = (props, body) => `---\n${Object.entries(props).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n`;
const write = (rel, text) => { const path = join(vault, rel); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text, 'utf8'); };

before(() => {
  vault = mkdtempSync(join(tmpdir(), 'vault-'));
  write('Pedro.md', '# Quem sou eu\n\nTEXTO-DO-PEDRO');
  write('Ferramentas de desenvolvimento/Visão Geral.md', '# Visão geral');
  write('Ferramentas de desenvolvimento/Specs e Planos/Segredo - Spec.md', 'SEGREDO-DA-SPEC');
  write('Projetos/Alfa/Alfa.md', note({ tipo: 'projeto', repositorio: 'C:\\repos\\alfa' }, '# Alfa\n\nTEXTO-PRINCIPAL-ALFA'));
  write('Projetos/Alfa/Alfa - Decisões.md', '# Decisões do Alfa');
  write('Projetos/Beta/Beta.md', note({ tipo: 'projeto', repositorio: 'C:\\repos\\pai\\beta', concepcao: 'C:\\repos\\conceito-beta' }, '# Beta\n\nTEXTO-PRINCIPAL-BETA'));
  write('Projetos/Beta/Beta - Arquitetura.md', '# Arquitetura do Beta');
  write('Projetos/Gama/Gama.md', note({ tipo: 'projeto', repositorio: 'C:\\repos\\alfa' }, '# Gama duplicado'));
  write('Projetos/Grande/Grande.md', note({ tipo: 'projeto', repositorio: 'C:\\repos\\grande' },
    `# Grande\n\n${['A', 'B', 'C', 'D'].map((s) => `## Seção ${s}\n${`linha da seção ${s}. `.repeat(40)}`).join('\n\n')}`));
});
after(() => rmSync(vault, { recursive: true, force: true }));

test('norm aceita barras, caixa e estilo Git Bash', () => {
  assert.equal(norm('C:\\Repos\\Alfa\\'), 'c:/repos/alfa');
  assert.equal(norm('/c/Repos/Alfa'), 'c:/repos/alfa');
});

test('parseNote separa propriedades e corpo', () => {
  const parsed = parseNote('---\ntipo: projeto\nrepositorio: C:\\x\n---\n\nCorpo');
  assert.equal(parsed.props.tipo, 'projeto');
  assert.equal(parsed.props.repositorio, 'C:\\x');
  assert.equal(parsed.body, 'Corpo');
});

test('pasta dentro do repositório identifica o projeto e injeta Pedro e a nota principal', () => {
  const text = buildContext({ cwd: 'C:\\repos\\pai\\beta\\src\\app', vault });
  assert.match(text, /Projeto ativo: Beta/);
  assert.match(text, /TEXTO-DO-PEDRO/);
  assert.match(text, /TEXTO-PRINCIPAL-BETA/);
  assert.match(text, /Visão Geral\.md/);
});

test('o campo concepcao também identifica o projeto', () => {
  assert.match(buildContext({ cwd: 'C:\\repos\\conceito-beta', vault }), /Projeto ativo: Beta/);
});

test('mapa lista as notas irmãs com o caminho; sem irmãs, a seção não aparece', () => {
  const text = buildContext({ cwd: 'C:\\repos\\pai\\beta', vault });
  assert.match(text, /## Notas do projeto\n- Beta - Arquitetura — /);
  assert.doesNotMatch(buildContext({ cwd: 'C:\\repos\\grande', vault }), /## Notas do projeto/);
});

test('pasta pai de um repositório é ambígua e só carrega Pedro', () => {
  const text = buildContext({ cwd: 'C:\\repos\\pai', vault });
  assert.match(text, /não identifica um único projeto/);
  assert.match(text, /Beta/);
  assert.match(text, /TEXTO-DO-PEDRO/);
  assert.doesNotMatch(text, /TEXTO-PRINCIPAL-BETA/);
});

test('dois projetos com o mesmo repositório são ambíguos', () => {
  const text = buildContext({ cwd: 'C:\\repos\\alfa', vault });
  assert.match(text, /não identifica um único projeto/);
  assert.match(text, /Alfa, Gama|Gama, Alfa/);
});

test('pasta desconhecida carrega só o Pedro', () => {
  const text = buildContext({ cwd: 'C:\\Windows', vault });
  assert.match(text, /Nenhum projeto da base corresponde/);
  assert.match(text, /TEXTO-DO-PEDRO/);
  assert.doesNotMatch(text, /TEXTO-PRINCIPAL/);
});

test('nunca lê a pasta Specs e Planos', () => {
  for (const cwd of ['C:\\repos\\pai\\beta', 'C:\\repos\\pai', 'C:\\Windows']) {
    assert.doesNotMatch(buildContext({ cwd, vault }), /SEGREDO-DA-SPEC/);
  }
});

test('nota grande é cortada no limite de seção, com aviso, dentro do orçamento', () => {
  const text = buildContext({ cwd: 'C:\\repos\\grande', vault, max: 3000 });
  assert.ok(text.length <= 3000, `tamanho ${text.length}`);
  assert.match(text, /nota truncada; leia o arquivo completo/);
  assert.match(text, /## Seção A/);
  assert.doesNotMatch(text, /## Seção D/);
});

test('cutBySections devolve o texto inteiro quando cabe', () => {
  assert.equal(cutBySections('curto', 100, 'x.md'), 'curto');
});

test('cutBySections corta no parágrafo quando a primeira seção já excede', () => {
  const text = '# T\n\n' + 'p1 '.repeat(50) + '\n\n' + 'p2 '.repeat(50);
  const out = cutBySections(text, 260, 'x.md');
  assert.ok(out.length <= 260);
  assert.match(out, /nota truncada/);
});

test('script: JSON válido no stdout com source compact, código 0', () => {
  const run = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ cwd: 'C:\\repos\\pai\\beta', source: 'compact' }),
    env: { ...process.env, OBSIDIAN_VAULT: vault }, encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  const out = JSON.parse(run.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(out.hookSpecificOutput.additionalContext, /Projeto ativo: Beta/);
  assert.ok(out.hookSpecificOutput.additionalContext.length <= 9500);
});

test('script: --max-chars reduz o orçamento', () => {
  const run = spawnSync(process.execPath, [script, '--max-chars', '2000'], {
    input: JSON.stringify({ cwd: 'C:\\repos\\grande' }), env: { ...process.env, OBSIDIAN_VAULT: vault }, encoding: 'utf8',
  });
  assert.ok(JSON.parse(run.stdout).hookSpecificOutput.additionalContext.length <= 2000);
});

test('script: vault inexistente e entrada inválida terminam com código 0 e saída vazia', () => {
  const run = spawnSync(process.execPath, [script], { input: 'isto não é json', env: { ...process.env, OBSIDIAN_VAULT: join(vault, 'nao-existe') }, encoding: 'utf8' });
  assert.equal(run.status, 0);
  assert.equal(run.stdout, '');
});

test('buildContext devolve string vazia quando o vault não existe', () => {
  assert.equal(buildContext({ cwd: 'C:\\repos\\pai\\beta', vault: join(vault, 'nao-existe') }), '');
});

test('orçamento: com título real e mapa, o texto cabe em max e preserva a cauda em toda a faixa de tamanhos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vault-budget-'));
  try {
    const name = 'Projeto com nome bem comprido 123456';
    assert.equal(name.length, 36);
    const put = (rel, text) => { const path = join(dir, rel); mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text, 'utf8'); };
    put('Pedro.md', '# Pedro\n\nTEXTO');
    put(`Projetos/${name}/${name}.md`, '');
    put(`Projetos/${name}/${name} - Arquitetura.md`, '# Arq');
    put(`Projetos/${name}/${name} - Decisões.md`, '# Dec');
    for (let size = 8000; size <= 9600; size += 3) {
      let body = '# T\n\n';
      for (let i = 0; body.length < size; i++) body += `## s${i}\nx\n\n`;
      put(`Projetos/${name}/${name}.md`, note({ tipo: 'projeto', repositorio: 'C:\\repos\\longo' }, body));
      const text = buildContext({ cwd: 'C:\\repos\\longo', vault: dir });
      assert.ok(text.length <= 9500, `tamanho ${text.length} com corpo ${size}`);
      assert.ok(text.endsWith('Visão Geral.md'), `cauda perdida com corpo ${size}`);
      assert.ok(text.includes('## Notas do projeto'), `mapa perdido com corpo ${size}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('nota principal ilegível gera aviso e não some em silêncio', () => {
  const reader = (path) => {
    if (path.endsWith(join('Beta', 'Beta.md'))) return null;
    try { return readFileSync(path, 'utf8'); } catch { return null; }
  };
  const text = buildContext({ cwd: 'C:\\repos\\pai\\beta', vault, reader });
  assert.match(text, /Não foi possível ler: .*Beta\.md/);
  assert.match(text, /TEXTO-DO-PEDRO/);
});

test('sem nota ilegível, não há linha de aviso', () => {
  assert.doesNotMatch(buildContext({ cwd: 'C:\\repos\\pai\\beta', vault }), /Não foi possível ler/);
});

test('script: não fica preso quando o stdin nunca fecha', async () => {
  const child = spawn(process.execPath, [script], { cwd: vault, env: { ...process.env, OBSIDIAN_VAULT: vault }, stdio: ['pipe', 'pipe', 'ignore'] });
  let stdout = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  const result = await new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill(); resolve('timeout'); }, 3000);
    child.on('close', (code) => { clearTimeout(timer); resolve(code); });
  });
  assert.equal(result, 0);
  assert.equal(JSON.parse(stdout).hookSpecificOutput.hookEventName, 'SessionStart');
});

const contextLength = (args) => {
  const run = spawnSync(process.execPath, [script, ...args], {
    input: JSON.stringify({ cwd: 'C:\\repos\\grande' }), env: { ...process.env, OBSIDIAN_VAULT: vault }, encoding: 'utf8',
  });
  return JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
};

test('--max-chars aceita a forma com igual', () => {
  assert.ok(contextLength(['--max-chars=2000']).length <= 2000);
});

test('--max-chars abaixo de 1000 usa 1000, e valor não numérico volta ao padrão', () => {
  const small = contextLength(['--max-chars', '500']);
  assert.ok(small.length <= 1000, `tamanho ${small.length}`);
  assert.match(small, /nota truncada/);
  const fallback = contextLength(['--max-chars', 'abc']);
  assert.match(fallback, /## Seção D/);
  assert.doesNotMatch(fallback, /nota truncada/);
});

test('parseNote normaliza CRLF e a nota CRLF mantém conteúdo ao ser cortada por parágrafo', () => {
  const crlf = '---\r\ntipo: projeto\r\n---\r\n\r\n# T\r\n\r\n' + 'p1 '.repeat(50) + '\r\n\r\n' + 'p2 '.repeat(50);
  const { props, body } = parseNote(crlf);
  assert.equal(props.tipo, 'projeto');
  assert.ok(!body.includes('\r'));
  const out = cutBySections(body, 260, 'x.md');
  assert.match(out, /p1 p1/);
  assert.match(out, /nota truncada/);
});
```

- [x] **Step 2: Rodar o teste e confirmar que falha**

Run: `node --test /c/Users/pedro/.claude/scripts/tests/contexto-projeto.test.mjs`
Expected: falha com `ERR_MODULE_NOT_FOUND` (o script ainda não existe).

- [x] **Step 3: Criar o script**

Criar `C:\Users\pedro\.claude\scripts\contexto-projeto.mjs` com exatamente:

```js
#!/usr/bin/env node
// contexto-projeto.mjs — hook SessionStart (Claude Code e Codex).
// Identifica o projeto pela pasta aberta e injeta Pedro.md + a nota principal do projeto, do vault do Obsidian.
// Nunca falha a sessão: qualquer erro resulta em saída vazia e código 0. Nunca abre "Specs e Planos".
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_MAX = 9500;
const MAP_MAX = 900;

export const norm = (p) =>
  String(p ?? '').trim().replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/').replace(/\/+$/, '').toLowerCase();

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return null; } };
const list = (path) => { try { return readdirSync(path, { withFileTypes: true }); } catch { return []; } };

export function parseNote(text) {
  const m = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { props: {}, body: String(text).replace(/\r\n/g, '\n').trim() };
  const props = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) props[kv[1].toLowerCase()] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { props, body: m[2].trim() };
}

export function loadProjects(vault, reader = read) {
  const projects = [];
  const unreadable = [];
  const root = join(vault, 'Projetos');
  for (const folder of list(root).filter((d) => d.isDirectory())) {
    const dir = join(root, folder.name);
    const files = list(dir).filter((d) => d.isFile() && d.name.endsWith('.md')).map((d) => join(dir, d.name));
    let main = null;
    for (const path of files) {
      const text = reader(path);
      if (text === null) { unreadable.push(path); continue; }
      const note = parseNote(text);
      if (note.props.tipo === 'projeto') { main = { path, ...note }; break; }
    }
    if (!main) continue;
    projects.push({
      name: folder.name,
      mainPath: main.path,
      body: main.body,
      repos: [main.props.repositorio, main.props.concepcao].filter(Boolean),
      siblings: files.filter((path) => path !== main.path),
    });
  }
  return { projects, unreadable };
}

export function identify(cwd, projects) {
  const here = norm(cwd);
  if (!here) return { kind: 'nao_identificado' };
  let bestLen = -1;
  let hits = [];
  for (const project of projects) {
    for (const repo of project.repos) {
      const r = norm(repo);
      if (!r || !(here === r || here.startsWith(r + '/'))) continue;
      if (r.length > bestLen) { bestLen = r.length; hits = [{ project, repo }]; }
      else if (r.length === bestLen && !hits.some((h) => h.project === project)) hits.push({ project, repo });
    }
  }
  if (hits.length === 1) return { kind: 'identificado', project: hits[0].project, repo: hits[0].repo };
  if (hits.length > 1) return { kind: 'ambiguo', candidates: hits.map((h) => h.project) };
  const candidates = projects.filter((p) => p.repos.some((repo) => norm(repo).startsWith(here + '/')));
  return candidates.length ? { kind: 'ambiguo', candidates } : { kind: 'nao_identificado' };
}

export function cutBySections(text, budget, path) {
  if (text.length <= budget) return text;
  const marker = `\n\n[nota truncada; leia o arquivo completo: ${path}]`;
  const room = Math.max(0, budget - marker.length);
  let out = '';
  for (const part of text.split(/^(?=## )/m)) {
    if ((out + part).length > room) break;
    out += part;
  }
  if (!out.trim()) {
    const paragraphs = text.slice(0, room).split(/\n\n/);
    paragraphs.pop();
    out = paragraphs.join('\n\n');
  }
  return out.trimEnd() + marker;
}

const names = (list_) => list_.map((p) => p.name).join(', ');

export function buildContext({ cwd, vault, max = DEFAULT_MAX, reader = read }) {
  const { projects, unreadable } = loadProjects(vault, reader);
  const found = identify(cwd, projects);
  const pedroText = reader(join(vault, 'Pedro.md'));
  if (pedroText === null && projects.length === 0 && unreadable.length === 0) return '';
  const header = 'Contexto carregado automaticamente do Obsidian (vault Desenvolvimento). É documentação de apoio; se divergir do código, o código é a verdade atual.';
  const status = found.kind === 'identificado'
    ? `Projeto ativo: ${found.project.name} (repositório ${found.repo}).`
    : found.kind === 'ambiguo'
      ? `A pasta atual não identifica um único projeto. Projetos relacionados a ela: ${names(found.candidates)}. Não é possível saber qual está ativo.`
      : `Nenhum projeto da base corresponde à pasta atual (${cwd}).`;
  const situation = [status, ...unreadable.map((path) => `Não foi possível ler: ${path}`)].join('\n');
  const pedro = pedroText === null ? 'Pedro.md não encontrado no vault.' : parseNote(pedroText).body;
  const visao = join(vault, 'Ferramentas de desenvolvimento', 'Visão Geral.md');

  const sections = [header, situation, `## Pedro.md\n${pedro}`];
  let mapText = '';
  if (found.kind === 'identificado') {
    const lines = [];
    let used = 0;
    for (const path of found.project.siblings) {
      const line = `- ${basename(path, '.md')} — ${path}`;
      if (used + line.length + 1 > MAP_MAX) { lines.push('- …'); break; }
      lines.push(line);
      used += line.length + 1;
    }
    mapText = lines.join('\n');
  }
  const tail = `## Ponto de partida para localizar documentos\n${visao}`;
  const mapSection = mapText ? `## Notas do projeto\n${mapText}` : '';
  if (found.kind === 'identificado') {
    // Mede as seções fixas reais (com o título verdadeiro da nota); a nota principal ocupa o que sobra, separadores incluídos.
    const notaHeading = `## Nota principal: ${found.project.name}\n`;
    const fixedLength = [...sections, notaHeading, mapSection, tail].filter(Boolean).join('\n\n').length;
    const room = Math.max(0, max - fixedLength);
    sections.push(`${notaHeading}${cutBySections(found.project.body, room, found.project.mainPath)}`);
    if (mapSection) sections.push(mapSection);
  }
  sections.push(tail);
  const text = sections.join('\n\n');
  return text.length > max ? text.slice(0, max) : text;
}

// --max-chars N ou --max-chars=N; inteiro abaixo de 1000 vira 1000; valor ausente ou não numérico usa o padrão.
function parseMax(args) {
  const index = args.findIndex((a) => a === '--max-chars' || a.startsWith('--max-chars='));
  if (index < 0) return DEFAULT_MAX;
  const raw = args[index].includes('=') ? args[index].split('=')[1] : args[index + 1];
  const n = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(n) ? Math.max(1000, n) : DEFAULT_MAX;
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  return await new Promise((resolve) => {
    let data = '';
    const done = () => {
      clearTimeout(timer);
      process.stdin.removeAllListeners();
      process.stdin.on('error', () => {});
      process.stdin.destroy();
      resolve(data);
    };
    const timer = setTimeout(done, 1500);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { data += chunk; });
    process.stdin.on('end', done);
    process.stdin.on('error', done);
  });
}

async function main() {
  try {
    let input = {};
    try { input = JSON.parse((await readStdin()) || '{}'); } catch { /* entrada inválida: usa a pasta do processo */ }
    const max = parseMax(process.argv.slice(2));
    const text = buildContext({ cwd: input.cwd || process.cwd(), vault: process.env.OBSIDIAN_VAULT || 'C:\\Desenvolvimento', max });
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));
  } catch { /* nunca falha a sessão */ }
  process.exitCode = 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
```

- [x] **Step 4: Rodar o teste e confirmar que passa**

Run: `node --test /c/Users/pedro/.claude/scripts/tests/contexto-projeto.test.mjs`
Expected: `ℹ tests 23`, `ℹ pass 23`, `ℹ fail 0`.

---

### Task 2: Verificação contra o vault real

**Files:** nenhum arquivo do ambiente é alterado. O verificador fica na pasta scratchpad da sessão.

- [x] **Step 1: Criar o verificador temporário**

Criar `<scratchpad>\verificar-vault-real.mjs` (qualquer pasta fora de `~/.claude`) com:

```js
import { spawnSync } from 'node:child_process';
const script = 'C:\\Users\\pedro\\.claude\\scripts\\contexto-projeto.mjs';
const cwds = [
  'C:\\Users\\pedro\\Documents\\GitHub\\PrimeShow\\PrimeSHOW\\backend',
  'C:\\Users\\pedro\\Documents\\GitHub\\GestaoNF',
  'C:\\Users\\pedro\\Documents\\GitHub\\ContaPassos\\frontEnd',
  'C:\\Users\\pedro\\Documents\\GitHub\\PrimeShow',
  'C:\\Windows',
];
for (const cwd of cwds) {
  const run = spawnSync(process.execPath, [script], { input: JSON.stringify({ cwd, source: 'compact' }), encoding: 'utf8' });
  const text = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  console.log(`status=${run.status}`, `chars=${text.length}`, `truncada=${/nota truncada/.test(text)}`, `specs=${/Specs e Planos\\[^\\]+ - (Spec|Plan)/.test(text)}`, '|', text.split('\n')[2].slice(0, 70));
}
```

- [x] **Step 2: Executar**

Run: `node <scratchpad>/verificar-vault-real.mjs`
Expected (os tamanhos podem variar poucos caracteres se as notas mudarem):

```
status=0 chars=~8800 truncada=true  specs=false | Projeto ativo: PrimeShow (...)
status=0 chars=~9300 truncada=false specs=false | Projeto ativo: GestãoNF (...)
status=0 chars=~7100 truncada=false specs=false | Projeto ativo: Conta Passos (...)
status=0 chars=~3300 truncada=false specs=false | A pasta atual não identifica um único projeto. ...
status=0 chars=~3300 truncada=false specs=false | Nenhum projeto da base corresponde à pasta atual (C:\Windows).
```

Todos com `chars` abaixo de 9.500, `status=0` e `specs=false`. Se algum projeto passar de 9.500, o script deve ter truncado (`truncada=true`); qualquer outro resultado é defeito do script e volta à Task 1.

---

### Task 3: Registrar o hook no Claude Code

**Files:**
- Modify: `C:\Users\pedro\.claude\settings.json` (bloco `hooks.SessionStart`)

- [x] **Step 1: Backup**

Run: `cp /c/Users/pedro/.claude/settings.json /c/Users/pedro/.claude/settings.json.bak-contexto`
Expected: sem saída.

- [x] **Step 2: Acrescentar a entrada**

Com a ferramenta Edit em `C:\Users\pedro\.claude\settings.json`, trocar

```
    "SessionStart": [
```

(string única no arquivo, com 4 espaços de recuo) por

```
    "SessionStart": [
      {
        "matcher": "startup|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "\"C:/Program Files/nodejs/node.exe\" \"C:/Users/pedro/.claude/scripts/contexto-projeto.mjs\"",
            "timeout": 5
          }
        ]
      },
```

As duas entradas do GSD logo abaixo permanecem exatamente como estão.

- [x] **Step 3: Validar o JSON e a presença das três entradas**

Run:

```bash
node -e "const s=JSON.parse(require('fs').readFileSync('C:/Users/pedro/.claude/settings.json','utf8'));const e=s.hooks.SessionStart;console.log('entradas:',e.length);for(const i of e)console.log(i.matcher??'(sem matcher)','|',i.hooks[0].command.slice(-45))"
```

Expected: `entradas: 3`; a primeira com matcher `startup|clear|compact` terminando em `contexto-projeto.mjs"`, e as duas do GSD (`gsd-check-update.js"` e `gsd-session-state.sh`) sem matcher.
Se der erro de JSON: `cp /c/Users/pedro/.claude/settings.json.bak-contexto /c/Users/pedro/.claude/settings.json` e repita o passo 2.

---

### Task 4: Registrar o hook no Codex

**Files:**
- Modify: `C:\Users\pedro\.codex\hooks.json` (bloco `SessionStart`)
- Modify (condicional): `C:\Users\pedro\.codex\config.toml`

- [x] **Step 1: Backup**

Run: `cp /c/Users/pedro/.codex/hooks.json /c/Users/pedro/.codex/hooks.json.bak-contexto`

- [x] **Step 2: Descobrir se o limite de contexto é configurável**

O limite padrão de contexto injetado pelo Codex é de cerca de 2.500 tokens. A documentação (https://learn.chatgpt.com/docs/hooks, seção `SessionStart`) cita a chave `additionalContextLimit` por handler, mas ela não existe no Codex instalado. Por isso o comando do hook no passo 3 recebe `--max-chars 7500` (cerca de 2.300 tokens, abaixo do padrão de 2.500), sem a chave.

**Decisão registrada (12/11/2026):** a documentação atual do Codex descreve `additionalContextLimit` por handler, mas o Codex instalado (0.130.0) não contém a chave no binário, e um campo desconhecido poderia impedir o carregamento de todo o `hooks.json`. Caminho adotado: **sem a chave, com `--max-chars 7500`**.

- [x] **Step 3: Acrescentar a entrada**

Com a ferramenta Edit em `C:\Users\pedro\.codex\hooks.json`, trocar

```
  "SessionStart": [
```

(string única, com 2 espaços de recuo) por

```
  "SessionStart": [
    {
      "matcher": "^(startup|clear|compact)$",
      "hooks": [
        {
          "type": "command",
          "command": "\"C:/Program Files/nodejs/node.exe\" \"C:/Users/pedro/.claude/scripts/contexto-projeto.mjs\"",
          "timeout": 5
        }
      ]
    },
```

Se o passo 2 indicou o orçamento reduzido, o valor de `command` termina com ` --max-chars 7500` (fora das aspas do caminho): `... \"C:/Users/pedro/.claude/scripts/contexto-projeto.mjs\" --max-chars 7500`.

- [x] **Step 4: Validar o JSON**

Run:

```bash
node -e "const s=JSON.parse(require('fs').readFileSync('C:/Users/pedro/.codex/hooks.json','utf8'));const e=s.SessionStart;console.log('entradas:',e.length);for(const i of e)console.log(i.matcher??'(sem matcher)','|',i.hooks[0].command.slice(-60))"
```

Expected: `entradas: 3` (a nova primeiro, as duas do GSD sem matcher).
Se der erro: `cp /c/Users/pedro/.codex/hooks.json.bak-contexto /c/Users/pedro/.codex/hooks.json` e repita.

---

### Task 5: Escrever a regra nas instruções globais

**Files:**
- Modify: `C:\Users\pedro\.claude\CLAUDE.md` (acrescentar no final)
- Modify: `C:\Users\pedro\.codex\AGENTS.md` (inserir antes de "Nossos agentes")

- [x] **Step 1: Backups**

Run:

```bash
cp /c/Users/pedro/.claude/CLAUDE.md /c/Users/pedro/.claude/CLAUDE.md.bak-contexto
cp /c/Users/pedro/.codex/AGENTS.md /c/Users/pedro/.codex/AGENTS.md.bak-contexto
```

- [x] **Step 2: `CLAUDE.md` — acrescentar a seção ao final**

O arquivo termina com a seção "Escrita" de "Segundo cérebro (Obsidian)". Acrescentar ao final do arquivo, depois de uma linha em branco, exatamente:

```markdown
## Contexto de projeto (início de chat e compactação)

Esta regra vale para o chat principal. Os agentes delegados (Arquiteto, Implementador e Revisor) recebem o contexto pelo prompt da delegação, não pelo hook.

No início de cada chat e após cada compactação, um hook carrega do Obsidian o `Pedro.md` e a nota principal do projeto da pasta aberta. A partir daí:

1. **Projeto ativo.** Confie na identificação feita pelo hook. Se ela for ambígua ou ausente e a tarefa depender do projeto, peça a Pedro que confirme antes de seguir.
2. **Leitura proporcional.** Não carregue mais do que o pedido exige. Use os índices, os links e o mapa de notas para chegar direto ao que importa:
   - *Análise de dados:* os documentos e arquivos relacionados aos dados pedidos.
   - *Dúvida sobre o projeto:* a nota principal e os trechos relevantes das notas irmãs.
   - *Bug:* o contexto do projeto e os arquivos de código envolvidos.
   - *Arquitetura:* o contexto do projeto e o fluxo do Arquiteto.
   - *Implementação:* identifique a Spec e o Plan ativos e siga o fluxo do Implementador e do Revisor.

   A `Visão Geral.md` serve para localizar documentos. As bases de engenharia são consultadas quando pertinentes à tarefa.
3. **Depois de uma compactação.** Identifique o projeto ativo, releia sua nota principal, recupere os documentos pertinentes ao pedido em andamento, identifique a tarefa atual e seu estado de execução, recupere as referências de Spec e Plan quando houver (somente os da funcionalidade em curso) e continue com o contexto atualizado.
4. **Durante a sessão.** Reutilize o que já foi carregado na mesma janela. Ao mudar de projeto, consulte a documentação do novo. Se o pedido exigir informação adicional, faça buscas direcionadas nos documentos relevantes.
```

- [x] **Step 3: `AGENTS.md` — inserir a seção antes de "Nossos agentes"**

Com a ferramenta Edit em `C:\Users\pedro\.codex\AGENTS.md`, trocar a linha `## “Nossos agentes”: implementador e revisor` (com aspas curvas) por exatamente o bloco abaixo, seguido de uma linha em branco e da mesma linha original:

```markdown
## Contexto de projeto (início de chat e compactação)

Esta regra vale para o chat principal. Os agentes delegados (Arquiteto, Implementador e Revisor) recebem o contexto pelo prompt da delegação, não pelo hook.

No início de cada chat e após cada compactação, um hook carrega do Obsidian o `Pedro.md` e a nota principal do projeto da pasta aberta. A partir daí:

1. **Projeto ativo.** Confie na identificação feita pelo hook. Se ela for ambígua ou ausente e a tarefa depender do projeto, peça a Pedro que confirme antes de seguir.
2. **Leitura proporcional.** Não carregue mais do que o pedido exige. Use os índices, os links e o mapa de notas para chegar direto ao que importa:
   - *Análise de dados:* os documentos e arquivos relacionados aos dados pedidos.
   - *Dúvida sobre o projeto:* a nota principal e os trechos relevantes das notas irmãs.
   - *Bug:* o contexto do projeto e os arquivos de código envolvidos.
   - *Arquitetura:* o contexto do projeto e o fluxo do Arquiteto.
   - *Implementação:* identifique a Spec e o Plan ativos e siga o fluxo do Implementador e do Revisor.

   A `Visão Geral.md` serve para localizar documentos. As bases de engenharia são consultadas quando pertinentes à tarefa.
3. **Depois de uma compactação.** Identifique o projeto ativo, releia sua nota principal, recupere os documentos pertinentes ao pedido em andamento, identifique a tarefa atual e seu estado de execução, recupere as referências de Spec e Plan quando houver (somente os da funcionalidade em curso) e continue com o contexto atualizado.
4. **Durante a sessão.** Reutilize o que já foi carregado na mesma janela. Ao mudar de projeto, consulte a documentação do novo. Se o pedido exigir informação adicional, faça buscas direcionadas nos documentos relevantes.
```

Depois do bloco, o arquivo continua com `## “Nossos agentes”: implementador e revisor`.

- [x] **Step 4: Conferir**

Run:

```bash
grep -n "^## Contexto de projeto" /c/Users/pedro/.claude/CLAUDE.md /c/Users/pedro/.codex/AGENTS.md
grep -n "^## “Nossos agentes”" /c/Users/pedro/.codex/AGENTS.md
grep -c "Specs e Plans" /c/Users/pedro/.claude/CLAUDE.md /c/Users/pedro/.codex/AGENTS.md
```

Expected: uma ocorrência de `## Contexto de projeto` em cada arquivo; "Nossos agentes" ainda presente no `AGENTS.md`, depois da nova seção; as regras antigas sobre Specs e Plans intactas (as contagens iguais às de antes da edição, que o backup permite comparar com `grep -c ... *.bak-contexto`).

---

### Task 6: Verificação em sessões reais e fechamento

**Files:** nenhum arquivo de configuração novo. Atualiza o status da Spec.

- [ ] **Step 1: Claude Code — chat novo**

Abrir um chat novo do Claude Code na pasta `C:\Users\pedro\Documents\GitHub\PrimeShow\PrimeSHOW`. Sem ler nenhum arquivo, perguntar: "Qual é o projeto ativo e o que você sabe sobre ele?"
Expected: responde PrimeShow, com dados que só existem na nota do vault (por exemplo, a sociedade, o split de pagamento e a prospecção por IA), sem ter lido arquivos.

- [ ] **Step 2: Claude Code — compactação**

No mesmo chat, executar `/compact` e repetir a pergunta do passo 1.
Expected: o contexto volta a estar disponível; o chat identifica o projeto e retoma sem pedir informações.

- [ ] **Step 3: Pasta ambígua**

Abrir um chat novo em `C:\Users\pedro\Documents\GitHub\PrimeShow` (a pasta que também guarda o PesquisePlaca) e pedir algo que dependa do projeto.
Expected: o chat informa que a pasta não identifica um único projeto e pede a confirmação.

- [ ] **Step 4: Codex**

Repetir os passos 1 a 3 no Codex. Com o teto de 7.500 caracteres, a nota do PrimeShow chega só com as duas primeiras seções (de sete) e a do GestãoNF com as três primeiras (de seis); o Codex deve citar o que está nessas seções e mencionar o aviso `[nota truncada...]`. Dados de seções cortadas, como a sociedade do PrimeShow, **não** são critério de reprovação no Codex. Confirmar também: se o Codex pediu aprovação do hook novo; se o texto chegou sem a mensagem "Full hook output saved to" (saída despejada em arquivo).

- [ ] **Step 5: Regressão dos hooks do GSD**

Em um chat novo, confirmar que os hooks do GSD continuam rodando em `SessionStart` (no Claude Code, `/hooks` lista as três entradas; no Codex, o comportamento anterior, como a verificação de atualização do GSD, permanece).

- [ ] **Step 6: Fechar a Spec**

Com a ferramenta Edit em `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Carregamento de Contexto dos Projetos - Spec.md`, trocar `status: aguardando revisão` por `status: implementada` e `atualizado: 2026-11-12` pela data da conclusão. Trocar `status: aguardando implementação` por `status: concluído` neste Plan.

- [ ] **Step 7: Limpeza**

Apagar os backups só depois de tudo aprovado por Pedro:
`rm /c/Users/pedro/.claude/settings.json.bak-contexto /c/Users/pedro/.codex/hooks.json.bak-contexto /c/Users/pedro/.claude/CLAUDE.md.bak-contexto /c/Users/pedro/.codex/AGENTS.md.bak-contexto`

**Como desfazer tudo:** restaurar os quatro backups (ou remover a entrada `contexto-projeto.mjs` dos dois hooks e a seção "Contexto de projeto" das duas instruções) e apagar `~/.claude/scripts/contexto-projeto.mjs` e `~/.claude/scripts/tests/`.

---

## Cobertura da Spec

| Seção da Spec | Onde |
| --- | --- |
| 3. Decisões (híbrido; `startup|clear|compact`; script único; identificação pela pasta; sem Specs e Planos; texto em fatos) | Tasks 1, 3, 4 |
| 4.1 Entrada, saída e erros | Task 1 (testes de JSON, `--max-chars`, vault inexistente, entrada inválida) |
| 4.2 e 4.3 Descoberta e identificação | Task 1 (identificado, `concepcao`, pasta pai, duplicado, desconhecida), Task 2 |
| 4.4 Conteúdo injetado | Task 1 (conteúdo, mapa), Task 2 |
| 4.5 Orçamento e truncamento | Task 1 (corte por seção e por parágrafo), Task 2 |
| 5. Regra escrita | Task 5 |
| 6. Registro nos dois ambientes e limite do Codex | Tasks 3 e 4 |
| 7. Falhas | Task 1 (testes de falha), Task 3 e 4 (backups e restauração) |
| 8. Verificação e 9. Critérios de aceite | Tasks 2 e 6 |
| 10. Riscos (custo, truncamento, nota desatualizada, hook do Codex) | Task 2 (tamanhos), Task 6 (Codex) |


## Registro da execução — 12/11/2026

Tasks 1 a 5 executadas pelo Implementador e revisadas de forma independente pelo Revisor, em duas etapas. Nenhum commit foi feito.

**Etapa 1 (Tasks 1 e 2).** O Revisor reprovou a primeira entrega com três achados Importantes e três Menores, todos vindos do código do Plan: conta do orçamento curta (o corte final apagava a cauda sem aviso), vault inexistente gerando texto enganoso em vez de saída vazia, nota ilegível ignorada em silêncio, processo preso com o stdin aberto, `--max-chars` inválido voltando ao padrão e o corte por parágrafo falhando com CRLF. Todos foram corrigidos com TDD (de 15 para 23 testes), com mutações em cópias provando que cada teste novo falha se o defeito voltar. O bloco de código deste Plan foi atualizado para o script final. Re-revisão: aprovada.

**Etapa 2 (Tasks 3 a 5).** O Revisor reprovou o uso de `additionalContextLimit` no `hooks.json` do Codex: a documentação atual cita o campo, mas o Codex instalado (0.130.0) não o contém no binário, e um campo desconhecido poderia impedir o carregamento de todo o `hooks.json`, junto com os hooks do GSD. Adotado o caminho de contingência do Plan: sem a chave, com `--max-chars 7500`. Foi acrescentado à regra escrita o escopo (vale para o chat principal; os agentes delegados recebem o contexto pelo prompt da delegação). Re-revisão: aprovada.

**Estado final verificado**
- `~/.claude/scripts/contexto-projeto.mjs` e `~/.claude/scripts/tests/contexto-projeto.test.mjs`: 23 testes passando.
- `~/.claude/settings.json`: entrada nova de `SessionStart` (`startup|clear|compact`, timeout 5); as duas entradas do GSD idênticas.
- `~/.codex/hooks.json`: entrada nova (`^(startup|clear|compact)$`, `--max-chars 7500`, timeout 5); as duas entradas do GSD idênticas.
- `~/.claude/CLAUDE.md` e `~/.codex/AGENTS.md`: seção "Contexto de projeto" acrescentada, só linhas adicionadas em relação aos backups.
- Tamanhos reais com o hook: PrimeShow 8.834 caracteres no Claude (truncada) e 6.288 no Codex (truncada); GestãoNF 9.293 e 6.876; Conta Passos 7.067; pasta ambígua 3.337; pasta desconhecida 3.275. Cada execução leva de 76 a 173 ms.

**Pendente: Task 6.** Os testes em chats reais (Claude Code e Codex, inclusive `/compact`) dependem de Pedro. Backups `.bak-contexto` mantidos até lá: `settings.json`, `CLAUDE.md`, `hooks.json` do Codex e `AGENTS.md`.
