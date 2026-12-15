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

// Compactação já preserva o projeto no resumo: não relê o vault nem reinjeta as notas.
export function buildResumeContext(cwd) {
  return `Continuação após compactação (pasta atual: ${cwd}). Retome pelo resumo: projeto, etapa, aprovações, caminhos, IDs dos agentes, bases/módulos já consultados e pendências. Não releia automaticamente Pedro.md, notas, bases, Spec ou Plan. Recupere somente um detalhe ausente/alterado necessário à tarefa e confira o estado atual do código. Se o resumo não identificar o projeto, consulte o contexto de origem antes de prosseguir.`;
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
    const cwd = input.cwd || process.cwd();
    const text = input.source === 'compact'
      ? buildResumeContext(cwd)
      : buildContext({ cwd, vault: process.env.OBSIDIAN_VAULT || 'C:\\Desenvolvimento', max });
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));
  } catch { /* nunca falha a sessão */ }
  process.exitCode = 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
