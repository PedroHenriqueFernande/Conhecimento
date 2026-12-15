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

test('script: compact retoma pelo resumo sem reinjetar notas do vault', () => {
  const run = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ cwd: 'C:\\repos\\pai\\beta', source: 'compact' }),
    env: { ...process.env, OBSIDIAN_VAULT: vault }, encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  const out = JSON.parse(run.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(out.hookSpecificOutput.additionalContext, /Continuação após compactação/);
  assert.doesNotMatch(out.hookSpecificOutput.additionalContext, /TEXTO-DO-PEDRO|TEXTO-PRINCIPAL/);
  assert.ok(out.hookSpecificOutput.additionalContext.length < 800);
});

test('script: clear faz inicialização completa, sem reutilizar um resumo antigo', () => {
  const run = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ cwd: 'C:\\repos\\pai\\beta', source: 'clear' }),
    env: { ...process.env, OBSIDIAN_VAULT: vault }, encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  const text = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  assert.match(text, /Projeto ativo: Beta/);
  assert.match(text, /TEXTO-DO-PEDRO/);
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
