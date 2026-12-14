#!/usr/bin/env node
// apply-feedback: apply the jdr-patch block from the feedback Markdown the user pasted back to spec.json
// (falls back to a full revisedSpec block if present), back up the old spec as spec-v<N>.json and write v<N+1>.
// Usage: node apply-feedback.mjs <feedback.md> <spec.json> [--dry-run]
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fingerprint, readSnapshot, saveRevision, snapshotVersion, versionOf } from './versions.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const advance = args.includes('--next');
const restore = args.includes('--restore');
const files = args.filter(arg => !['--dry-run', '--next', '--restore'].includes(arg));
const specPath = files.at(-1);
const mdPath = !restore && files.length === 2 ? files[0] : null;
if (!specPath || files.some(file => file.startsWith('--')) || (restore ? files.length !== 2 || advance : !mdPath && !(advance && files.length === 1))) {
  console.log('用法: node apply-feedback.mjs <反馈.md> <spec.json> [--next] [--dry-run]\n      node apply-feedback.mjs --next <spec.json> [--dry-run]\n      node apply-feedback.mjs --restore <旧版号> <spec.json> [--dry-run]');
  process.exit(2);
}
const fail = (msg) => { console.error('✖ ' + msg); process.exit(1); };
try { main(); } catch (error) { fail(error.message); }

function main() {
  const specFile = resolve(specPath);
  if (snapshotVersion(specFile) !== null) fail('历史快照不能回写。请使用同目录的 spec.json。');
  const directory = dirname(specFile);
  const source = readFileSync(specFile, 'utf8');
  const spec = JSON.parse(source);
  const curVer = versionOf(spec);
  let next;
  if (restore) {
    const number = versionOf({ version: files[0] });
    if (number >= curVer) fail('只能恢复早于当前 v' + curVer + ' 的快照');
    next = readSnapshot(directory, number);
    console.log(`· 沿用 v${number} 的方案内容，请重新核对截图和已验证结论`);
  } else if (mdPath) {
    next = fromFeedback(readFileSync(resolve(mdPath), 'utf8'), spec, curVer);
    if (!next && !advance) {
      console.log(`· 无结构修改，保留 v${curVer}。落实批注需要改方案时，追加 --next 再执行一次。`);
      return;
    }
  }
  next ??= spec;
  next.version = versionOf({ version: curVer + 1 });
  saveRevision(specFile, source, next, dry);
  if (dry) { console.log(JSON.stringify(next, null, 2)); return; }
  console.log('  在 ' + specFile + ' 落实本轮其余修改，无需再次升版。完成后重新 build + embed。');
}

function fromFeedback(md, spec, curVer) {
  if (/"format"\s*:\s*"(behavior-review|jdr-result)@1"/.test(md)) fail('这是配套技能结果，请用 review.mjs <spec.json> --merge <结果文件>。');
  const blocks = [];
  const fence = '```';
  for (let index = md.indexOf(fence + 'json'); index >= 0; index = md.indexOf(fence + 'json', index + 1)) {
    const start = md.indexOf('\n', index) + 1;
    const end = md.indexOf('\n' + fence, start);
    if (!start || end < 0) fail('JSON 代码块没有结束标记，请重新复制完整反馈。');
    try { blocks.push(JSON.parse(md.slice(start, end))); }
    catch (error) { fail('反馈里的 JSON 不完整：' + error.message); }
    index = end;
  }
  const patches = blocks.filter(block => ['jdr-patch@1', 'smyw-patch@1'].includes(block?.format));
  const pools = ['pages', 'flows', 'backend', 'intent', 'boundary', 'behaviors', 'acceptance'];
  const fullSpecs = blocks.filter(block => block && !block.format && pools.some(key => Array.isArray(block[key])));
  if (patches.length > 1 || fullSpecs.length > 1) fail('检测到多份反馈，请先分别核对基线，再合并为一轮。');
  const [patch] = patches, [full] = fullSpecs;
  const header = md.match(/^>\s*基于方案 v(\d+)/m);
  const bases = [header?.[1], patch?.base, full?.basedOnVersion ?? full?.version].filter(value => value != null);
  if (patch && patch.base == null) fail('补丁缺少基线版本 base');
  if (!bases.length && (full || advance)) fail('反馈缺少基线版本，请核对来源并重新导出。');
  for (const base of bases) {
    if (versionOf({ version: base }) !== curVer) fail(`反馈基于 v${base}，当前为 v${curVer}。请对照原快照合并意见，不要直接覆盖当前方案。`);
  }
  const hashes = [patch?.baseHash, full?.basedOnHash].filter(value => value != null);
  if (hashes.length) {
    const expected = fingerprint(spec);
    if (hashes.some(value => value !== expected)) fail(`同为 v${curVer}，但方案内容不同。请核对方案目录或同版修改，未写入。`);
  } else {
    console.warn('⚠ 旧反馈没有内容指纹，仅校验版本号，请核对所属方案。');
  }
  if (patch) {
    if (!Array.isArray(patch.ops)) fail('补丁缺少 ops 数组');
    if (!patch.ops.length) return null;
    const next = applyPatch(spec, patch);
    console.log('· 应用 jdr-patch：' + patch.ops.length + ' 条结构修改');
    return next;
  }
  if (full) {
    delete full.basedOnVersion;
    delete full.basedOnHash;
    console.log('· 反馈里没有补丁，使用附带的完整方案');
    return full;
  }
  if (/##\s*用户直接对方案做的修改/.test(md)) fail('用户改过方案结构，但反馈里没有 jdr-patch。请重新复制完整反馈。');
  return null;
}

function applyPatch(spec, patch) {
  const EXT_POOLS = ['intent', 'boundary', 'behaviors', 'acceptance'];
  const KIDS = { page: ['overlays'], node: ['children'], flow: ['steps'], mod: ['items'], ext: [] };
  const CHILD_KIND = { pages: 'page', flows: 'flow', backend: 'mod', root: 'node', overlays: 'node', children: 'node', steps: 'step', items: 'item', intent: 'ext', boundary: 'ext', behaviors: 'ext', acceptance: 'ext' };
  let idx;
  const reindex = () => {
    idx = new Map([['#spec', { obj: spec, kind: 'spec' }]]);
    const put = (o, kind, holder, key) => {
      if (!o || typeof o !== 'object' || o.id == null) return;
      if (idx.has(String(o.id))) fail('spec 里有重复的 id "' + o.id + '"，先修好再应用反馈');
      idx.set(String(o.id), { obj: o, kind, holder, key });
      if (kind === 'page' && o.root) put(o.root, 'node', o, 'root');
      (KIDS[kind] || []).forEach((k) => (Array.isArray(o[k]) ? o[k] : []).forEach((c) => put(c, CHILD_KIND[k], o, k)));
    };
    ['pages', 'flows', 'backend'].concat(EXT_POOLS).forEach((k) => (spec[k] || []).forEach((o) => put(o, CHILD_KIND[k], spec, k)));
  };
  const get = (id, what) => { const e = idx.get(String(id)); if (!e) fail(what + '：spec 里找不到 id "' + id + '"（spec 和预览对不上，或节点没写 id）。请让用户勾选「附带完整方案 JSON」后重新复制。'); return e; };
  const detach = (e) => { if (e.key === 'root') { delete e.holder.root; return; } const list = e.holder[e.key]; const i = list ? list.indexOf(e.obj) : -1; if (i >= 0) list.splice(i, 1); };
  const attach = (parentId, key, obj) => {
    const p = get(parentId, '放入位置').obj;
    if (key === 'root') { p.root = obj; return; }
    if (!Array.isArray(p[key])) p[key] = [];
    p[key].push(obj);
  };
  const order = (k) => ['del', 'move', 'add', 'set', 'order', 'top'].indexOf(k.op);
  const ops = patch.ops.slice().sort((a, b) => order(a) - order(b));
  const missed = [];
  for (const op of ops) {
    reindex();
    if (op.op === 'del') { const e = idx.get(String(op.id)); if (e) detach(e); else missed.push('del ' + op.id); }
    else if (op.op === 'move') { const e = get(op.id, '移动'); detach(e); attach(op.parent, op.key, e.obj); }
    else if (op.op === 'add') {
      const ids = []; (function walk(o) { if (o && typeof o === 'object') { if (o.id != null) ids.push(String(o.id)); ['root', 'overlays', 'children', 'steps'].forEach((k) => { const v = o[k]; if (Array.isArray(v)) v.forEach(walk); else if (k === 'root' && v) walk(v); }); if (Array.isArray(o.items)) o.items.forEach(walk); } })(op.node);
      ids.forEach((id) => { const e = idx.get(id); if (e) detach(e); }); // same id elsewhere = it was moved here
      attach(op.parent, op.key, op.node);
    }
    else if (op.op === 'set') { const o = get(op.id, '修改').obj; Object.assign(o, op.set || {}); (op.unset || []).forEach((k) => delete o[k]); }
    else if (op.op === 'order') {
      const p = get(op.parent, '排序').obj; const list = Array.isArray(p[op.key]) ? p[op.key] : [];
      const by = new Map(list.map((o) => [String(o.id), o]));
      p[op.key] = op.ids.map((id) => by.get(String(id))).filter(Boolean).concat(list.filter((o) => !op.ids.includes(String(o.id))));
    }
    else if (op.op === 'top') { Object.assign(spec, op.set || {}); (op.unset || []).forEach((k) => delete spec[k]); }
    else fail('不认识的补丁操作 "' + op.op + '"');
  }
  if (missed.length) console.log('⚠ 未命中(目标已不在当前 spec): ' + missed.join(', '));
  return spec;
}
