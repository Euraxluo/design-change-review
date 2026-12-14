import { isDeepStrictEqual } from 'node:util';
import { fingerprint, versionOf } from './versions.mjs';

const pools = {
  'intent-review': 'intent', 'change-boundary': 'boundary',
  'behavior-review': 'behaviors', 'acceptance-preview': 'acceptance'
};
const fields = {
  intent: 'q options chosen default evidence impact status',
  boundary: 'area change keep avoid verify',
  behaviors: 'title precondition action result exception counterexample evidence uiRef status from ui decision note',
  acceptance: 'environment role entry action expected evidence status note refs tags'
};
const statuses = { intent: ['confirmed', 'open'], behaviors: ['planned', 'unverified', 'verified'], acceptance: ['planned', 'blocked', 'verified'] };
const columns = {
  rules: { from: 'from', trigger: 'action', guard: 'precondition', action: 'result', ui: 'ui', fallback: 'exception', uiRef: 'uiRef', status: 'decision', note: 'note' },
  acceptance: { given: 'entry', when: 'action', then: 'expected', refs: 'refs', tags: 'tags' }
};

export function decisionTable(spec, template) {
  const rows = (collection, entries) => (entries || []).map(item => {
    const row = { id: item.id };
    for (const [key, field] of Object.entries(columns[collection])) row[key] = item[field] ?? '';
    if (collection === 'rules') {
      row.status ||= '待确认';
      row.from ||= '*';
    }
    return row;
  });
  const rules = rows('rules', spec.behaviors);
  const data = {
    title: spec.title, entity: spec.title, version: versionOf(spec), baseHash: fingerprint(spec),
    states: [...new Set(rules.map(rule => rule.from).filter(value => value !== '*'))],
    rules, scenarios: [], acceptance: rows('acceptance', spec.acceptance)
  };
  const marker = /(<script type="application\/json" id="br-data">)[\s\S]*?(<\/script>)/;
  if (!marker.test(template)) throw new Error('行为决策表模板缺少 br-data');
  return template.replace(marker, (_, start, end) => start + JSON.stringify(data).replace(/</g, '\\u003c') + end);
}

export function parseResult(text) {
  const blocks = text.trimStart().startsWith('{') ? [JSON.parse(text)]
    : [...text.matchAll(/^```json\s*\n([\s\S]*?)^```/gm)].map(match => JSON.parse(match[1]));
  if (blocks.length !== 1) throw new Error('每份结果应包含一段完整 JSON');
  const [data] = blocks;
  const { format, base } = data;
  const baseHash = data.baseHash ?? data.data?.baseHash;
  if (format === 'behavior-review@1') {
    if (!Array.isArray(data.edits) || !data.edits.length) throw new Error('决策表没有编辑记录，独立快照请核对后按条目并入');
    const edits = data.edits.map(({ collection, id, field, from, to }) => ({ collection, id, field, from, to }));
    return { skill: 'behavior-review', base, baseHash, edits };
  }
  if (format !== 'jdr-result@1' || !Object.hasOwn(pools, data.skill)) throw new Error('无法识别的配套技能结果');
  if (!Array.isArray(data.items) || !data.items.length) throw new Error('结果需要非空 items');
  return { skill: data.skill, base, baseHash, items: data.items };
}

function tableUpdates(spec, edits) {
  const updates = new Map();
  for (const edit of edits) {
    const { collection, id, field, from, to } = edit;
    if (!Object.hasOwn(columns, collection)) throw new Error(`无法识别决策表分区 ${collection}`);
    const pool = collection === 'rules' ? 'behaviors' : 'acceptance';
    const current = spec[pool]?.find(item => item.id === id);
    if (field === '(整行)') {
      if (from !== '(新增)' || current || collection !== 'rules') throw new Error(`${id} 涉及删除或编号冲突，请先核对关联规则和验收例`);
      updates.set(id, { pool, item: { id, decision: '待确认' } });
      continue;
    }
    if (!Object.hasOwn(columns[collection], field)) throw new Error(`${id} 不支持的列 ${field}`);
    const key = columns[collection][field];
    const old = current?.[key] || (field === 'status' ? '待确认' : field === 'from' ? '*' : '');
    if (current && old !== from) throw new Error(`${id}.${field} 与原值不符，请核对决策表基线`);
    if (!current && !updates.has(id)) throw new Error(`当前方案没有 ${id}，请核对决策表来源`);
    if (!updates.has(id)) updates.set(id, { pool, item: { id } });
    updates.get(id).item[key] = to;
  }
  return [...updates.values()];
}

export function resultState(spec, result) {
  if (spec.reviewSources?.some(entry => entry.digest === fingerprint(result))) return '已合入';
  if (result.base !== versionOf(spec)) return '版本不符';
  if (!result.baseHash) return '未绑定方案';
  return result.baseHash === fingerprint(spec) ? '待合入' : '方案内容不同';
}

export function mergeResults(spec, results) {
  const next = structuredClone(spec);
  const version = versionOf(spec) + 1;
  const edits = new Map();
  const sources = [];
  for (const result of results) {
    const state = resultState(spec, result);
    const { skill } = result;
    const digest = fingerprint(result);
    if (state === '已合入' || sources.some(source => source.digest === digest)) continue;
    if (state !== '待合入') throw new Error(`${skill} ${state}，请核对 v${version - 1} 的来源和条目，不自动套用`);
    const updates = result.edits ? tableUpdates(spec, result.edits) : result.items.map(item => ({ pool: pools[skill], item }));
    const ids = new Set();
    for (const { pool, item } of updates) {
      const { id, ...values } = item;
      if (typeof id !== 'string' || !id.trim() || !Object.keys(values).length) throw new Error(`${skill} 缺少 id 或修改内容`);
      const list = next[pool] ??= [];
      let target = list.find(entry => entry.id === id);
      if (!target) {
        target = { id };
        list.push(target);
      }
      for (const [key, value] of Object.entries(values)) {
        if (!fields[pool].split(' ').includes(key)) throw new Error(`${id}.${key} 无法在工作台展示，请检查字段`);
        if (key === 'options' ? !Array.isArray(value) || value.some(option => typeof option !== 'string') : typeof value !== 'string') {
          throw new Error(`${id}.${key} 值类型不符`);
        }
        if (key === 'status' && !statuses[pool].includes(value)) throw new Error(`${id} 的状态无效`);
        const address = `${id}.${key}`;
        if (edits.has(address) && !isDeepStrictEqual(edits.get(address), value)) throw new Error(`${address} 存在冲突，请先确认采用哪条结论`);
        edits.set(address, value);
        if (!isDeepStrictEqual(target[key], value)) {
          target[key] = value;
          ids.add(id);
        }
      }
    }
    if (ids.size) sources.push({ skill, ids: [...ids], version, digest });
  }
  if (!sources.length) return null;
  for (const pool of ['behaviors', 'acceptance']) {
    for (const item of next[pool] || []) {
      const old = spec[pool]?.find(entry => entry.id === item.id);
      if (isDeepStrictEqual(old, item)) continue;
      const changed = Object.keys(item).some(field => !['note', 'status', 'evidence', 'decision', 'tags'].includes(field) && old?.[field] !== item[field]);
      const fresh = item.evidence?.trim() && item.evidence !== old?.evidence && edits.get(`${item.id}.status`) === 'verified';
      if (item.status === 'verified' && !fresh && (changed || old?.status !== 'verified')) {
        if (edits.get(`${item.id}.status`) === 'verified') throw new Error(`${item.id} 标为已验证需要本轮新证据`);
        item.status = 'planned';
        delete item.evidence;
      }
      item.status ??= 'planned';
    }
  }
  next.version = version;
  next.reviewSources = [...(spec.reviewSources || []), ...sources];
  return next;
}
