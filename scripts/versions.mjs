import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

export function versionOf(spec) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new Error('方案必须是 JSON 对象');
  const value = spec.version === undefined ? 1 : spec.version;
  if (!['number', 'string'].includes(typeof value) || !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) {
    throw new Error('方案 version 必须为正整数');
  }
  return Number(value);
}

export function fingerprint(spec) {
  const content = JSON.stringify(spec, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return createHash('sha256').update(content).digest('hex');
}

export function snapshotVersion(file) {
  const match = /^spec-v(\d+)\.json$/i.exec(basename(file));
  return match ? Number(match[1]) : null;
}

export function reviewFiles(root, depth = 2) {
  const files = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || ['archive', 'evidence', 'inbox'].includes(entry.name) || entry.name.startsWith('.')) continue;
    const folder = join(root, entry.name);
    const file = join(folder, 'spec.json');
    if (existsSync(file)) files.push(file);
    if (depth > 1) files.push(...reviewFiles(folder, depth - 1));
  }
  return files;
}

export function readSnapshot(directory, version) {
  const name = `spec-v${version}.json`;
  const spec = JSON.parse(readFileSync(join(directory, name), 'utf8'));
  if (versionOf(spec) !== version) throw new Error(`${name} 与内容版本不符`);
  return spec;
}

export function saveRevision(file, source, next, dry = false) {
  const directory = dirname(file);
  const current = versionOf(JSON.parse(source));
  if (versionOf(next) !== current + 1) throw new Error('下一轮必须从当前方案递增一版');
  const conflict = readdirSync(directory).find(name => snapshotVersion(name) >= current);
  if (conflict) throw new Error(`已有 ${conflict}，当前为 v${current}，请先核对当前方案与存档，未覆盖任何版本。`);
  if (dry) return;
  const backup = join(directory, `spec-v${current}.json`);
  const temporary = `${file}.${process.pid}.tmp`;
  const mode = statSync(file).mode;
  writeFileSync(temporary, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode });
  try {
    if (readFileSync(file, 'utf8') !== source) throw new Error('当前方案已被其他操作修改，请重新核对反馈');
    writeFileSync(backup, source, { flag: 'wx', mode });
    renameSync(temporary, file);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
  console.log(`✔ v${current} → v${next.version}，快照 ${backup}`);
}

function changesBetween(before, after) {
  const changes = [];
  const keys = (left, right) => [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter(key => !isDeepStrictEqual(left[key], right[key]));
  for (const key of keys(before, after)) {
    if (key === 'version' || key === 'reviewSources') continue;
    const left = before[key] ?? [], right = after[key] ?? [];
    const identifiable = list => Array.isArray(list) && list.every(item => item?.id != null)
      && new Set(list.map(item => item.id)).size === list.length;
    if (!identifiable(left) || !identifiable(right) || !(left.length || right.length)) {
      changes.push({ key, action: '修改' });
      continue;
    }
    const oldItems = new Map(left.map(item => [item.id, item]));
    const newItems = new Map(right.map(item => [item.id, item]));
    for (const [id, item] of newItems) {
      const old = oldItems.get(id);
      if (!old) changes.push({ key, id, action: '新增' });
      else {
        const fields = keys(old, item);
        if (fields.length) changes.push({ key, id, action: '修改', fields });
      }
    }
    for (const id of oldItems.keys()) if (!newItems.has(id)) changes.push({ key, id, action: '移除' });
    const kept = [...oldItems.keys()].filter(id => newItems.has(id));
    if (!isDeepStrictEqual(kept, [...newItems.keys()].filter(id => oldItems.has(id)))) {
      changes.push({ key, action: '调整顺序' });
    }
  }
  return changes;
}

export function reviewHistory(file, spec, capture) {
  const version = versionOf(spec);
  const directory = dirname(file);
  const history = [];
  const matches = new Map();
  let previous;
  if (basename(file) === 'spec.json' || snapshotVersion(file) !== null) {
    const versions = readdirSync(directory).map(snapshotVersion)
      .filter(number => number > 0 && number < version).sort((left, right) => left - right);
    for (const number of new Set(versions)) {
      try {
        const snapshot = readSnapshot(directory, number);
        append(snapshot);
        if (capture) capture(snapshot);
      } catch {
        console.warn(`⚠ spec-v${number}.json 无法读取或版本不符，跳过该快照`);
      }
    }
  }
  append(spec);
  return history.reverse();

  function append(current) {
    const number = versionOf(current);
    const changes = previous && versionOf(previous) === number - 1 ? changesBetween(previous, current) : null;
    const signature = fingerprint({ ...current, version: 1 });
    const sameAs = matches.get(signature);
    const sources = current.reviewSources?.filter(entry => entry.version === number).map(entry => entry.skill);
    history.push({ version: number, changes, sameAs, sources });
    matches.set(signature, number);
    previous = current;
  }
}
