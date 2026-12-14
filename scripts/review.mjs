import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint, reviewFiles, reviewHistory, saveRevision, snapshotVersion, versionOf } from './versions.mjs';
import { decisionTable, mergeResults, parseResult, resultState } from './results.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const [input, action = '--status', ...args] = process.argv.slice(2);
const read = file => readFileSync(file, 'utf8');
const run = (name, ...params) => execFileSync(process.execPath, [join(scripts, name + '.mjs'), ...params], { encoding: 'utf8', stdio: 'pipe' });

function main() {
  if (input && basename(input) === 'jdr' && action === '--status') {
    const rows = reviewFiles(resolve(input)).map(file => {
      const path = relative(input, file);
      try {
        const status = processReview(file);
        return { path, title: status.title, version: status.version, stage: status.stage, preview: status.preview,
          snapshots: status.history.length - 1, pending: status.pending.filter(entry => entry.state !== '已合入').length, routes: status.routes };
      } catch (error) { return { path, error: error.message }; }
    });
    if (args.includes('--json')) return console.log(JSON.stringify(rows, null, 2));
    for (const row of rows) console.log(row.path, row.error || `· ${row.title} · v${row.version} · ${row.stage} · 预览${row.preview} · ${row.snapshots} 个快照 · 待处理 ${row.pending} · ${row.routes.join('、')}`);
    return;
  }
  if (!input || basename(input) !== 'spec.json' || !['--status', '--build', '--table', '--merge'].includes(action)) {
    throw new Error('用法：node review.mjs <spec.json> [--status [--json] | --build | --table | --merge [结果.json 结果.md ...] [--dry-run]]\n项目总览：node review.mjs .agents/jdr --status [--json]');
  }
  const status = processReview(resolve(input));
  if (action !== '--status') return;
  if (args.includes('--json')) return console.log(JSON.stringify(status, null, 2));
  console.log(`${status.title} · 当前 v${status.version} · 预览${status.preview}\n基线 ${status.baseHash}`);
  for (const entry of status.history) console.log(`v${entry.version} · ${entry.changes ? entry.changes.length + ' 项变化' : entry.version === 1 ? '初版' : '缺少上版'} ${(entry.sources || []).join('、')}`);
  for (const entry of status.pending) console.log(`${entry.state} · ${entry.name}`);
}

function processReview(file) {
  const directory = dirname(file);
  const preview = join(directory, 'preview.html');
  const source = read(file);
  const spec = JSON.parse(source);
  const version = versionOf(spec);
  const baseHash = fingerprint(spec);
  const inbox = join(directory, 'inbox');
  const files = existsSync(inbox) ? readdirSync(inbox).filter(name => /\.(md|json)$/i.test(name)).sort().map(name => join(inbox, name)) : [];
  const pending = files.map(path => {
    try {
      const result = parseResult(read(path));
      return { name: basename(path), skill: result.skill, state: resultState(spec, result) };
    } catch (error) { return { name: basename(path), state: '需核对：' + error.message }; }
  });
  if (action === '--status') {
    const meta = existsSync(preview) && read(preview).match(/id="jdr-review">([^<]+)</);
    const current = meta && JSON.parse(meta[1]).baseHash === baseHash;
    const routes = (spec.pages || []).filter(page => page.change && page.change !== 'unchanged').map(page => page.route || page.id);
    return { title: spec.title, version, baseHash, stage: spec.stage || 'prototype', routes, preview: current ? '同步' : '缺失或已过期', history: reviewHistory(file, spec), pending };
  }
  if (action === '--table') {
    const skill = run('skills', '--resolve', 'behavior-review').trim();
    const template = read(join(dirname(skill), 'assets', 'decision-table-template.html'));
    const output = join(directory, `behavior-review-v${version}-${baseHash.slice(0, 8)}.html`);
    const html = decisionTable(spec, template);
    if (!existsSync(output) || read(output) !== html) writeFileSync(output, html, { flag: 'wx' });
    return console.log(output);
  }
  let next;
  if (action === '--merge') {
    const explicit = args.filter(arg => arg !== '--dry-run');
    const paths = explicit.length ? explicit : files;
    if (!paths.length) throw new Error('没有结果文件，请指定文件或将结果放入同目录 inbox/');
    next = mergeResults(spec, paths.map(path => parseResult(read(path))));
    if (!next) return console.log('结果已合入或没有实际变化，版本不变。');
    for (const entry of next.reviewSources.filter(item => item.version === next.version)) {
      console.log(`v${next.version} · ${entry.skill} → ${entry.ids.join('、')}`);
    }
    run('build', file, '--check');
  } else {
    for (const entry of pending.filter(item => item.state !== '已合入')) console.warn(`⚠ ${entry.name} ${entry.state}，本次构建不会自动采纳`);
  }
  const staging = mkdtempSync(join(directory, '.review-'));
  try {
    const output = join(staging, 'preview.html');
    if (next) {
      for (const name of readdirSync(directory)) {
        if (snapshotVersion(name) !== null) copyFileSync(join(directory, name), join(staging, name));
      }
      writeFileSync(join(staging, `spec-v${version}.json`), source, { flag: 'wx' });
      const candidate = join(staging, 'spec.json');
      writeFileSync(candidate, JSON.stringify(next));
      run('build', candidate, '--with-history', '--no-lint-siblings', '-o', output);
    } else {
      run('build', file, '--with-history', '-o', output);
    }
    run('embed', output, '--root', directory);
    if (read(file) !== source) throw new Error('构建期间方案已更新，请重新核对');
    if (next) saveRevision(file, source, next, args.includes('--dry-run'));
    if (args.includes('--dry-run')) return console.log('预演通过，未写入');
    renameSync(output, preview);
    console.log(`✔ 当前 v${next?.version ?? version} · ${preview}（含本地历史）`);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

try { main(); } catch (error) {
  console.error('✖ ' + (error.stderr || error.message).trim());
  process.exitCode = 1;
}
