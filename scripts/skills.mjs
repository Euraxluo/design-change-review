#!/usr/bin/env node
// Discover the adjacent review skills and recommend which ones this task needs.
// The recommendation is a deterministic reading aid, not a replacement for judging the
// conversation. Paths are derived from this skill's own location, env overrides and the
// standard agent skill directories, so no machine-specific absolute path is baked in.
//
// Usage:
//   node skills.mjs --check
//   node skills.mjs --resolve acceptance-preview
//   node skills.mjs --for "压低导航卡片，保留策略和收费" [--existing] [--history] [--json]
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(HERE, '..');
const PEERS = ['intent-review', 'change-boundary', 'behavior-review', 'acceptance-preview', 'rework-miner'];
const CORE = 'design-change-review';
const HOME = process.env.HOME || '';

function addRoot(list, p) {
  if (!p) return;
  const abs = resolve(p);
  if (!list.includes(abs)) list.push(abs);
}

const roots = [];
addRoot(roots, join(SKILL_DIR, 'skills'));
addRoot(roots, dirname(SKILL_DIR));
for (const folder of String(process.env.DCR_SKILL_ROOTS || '').split(delimiter).filter(Boolean)) addRoot(roots, folder);
if (process.env.CODEX_HOME) addRoot(roots, join(process.env.CODEX_HOME, 'skills'));
if (HOME) {
  addRoot(roots, join(HOME, '.codex', 'skills'));
  addRoot(roots, join(HOME, '.agents', 'skills'));
  addRoot(roots, join(HOME, '.config', 'magpie', 'library', 'skills'));
}
// Project-level installs: walk up from the working directory.
let dir = process.cwd();
for (let i = 0; i < 6; i++) {
  addRoot(roots, join(dir, '.agents', 'skills'));
  addRoot(roots, join(dir, '.codex', 'skills'));
  const up = dirname(dir);
  if (up === dir) break;
  dir = up;
}

function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}
function declaresSkill(file, name) {
  let handle;
  try {
    handle = openSync(file, 'r');
    const header = Buffer.alloc(4096);
    const length = readSync(handle, header, 0, header.length, 0);
    const front = header.toString('utf8', 0, length).match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
    const declared = front?.[1].match(/^name:\s*['"]?([a-z0-9-]+)['"]?\s*$/m);
    return declared?.[1] === name && /^description:\s*\S/m.test(front[1]);
  } catch {
    return false;
  } finally {
    if (handle !== undefined) closeSync(handle);
  }
}

const found = new Map();
const missing = [];
for (const name of PEERS) {
  for (const root of roots) {
    const file = join(root, name, 'SKILL.md');
    if (!isFile(file) || !declaresSkill(file, name)) continue;
    found.set(name, { path: file });
    break;
  }
  if (!found.has(name)) missing.push(name);
}

const args = process.argv.slice(2);
const flag = (x) => args.includes(x);
const value = (x) => {
  const i = args.indexOf(x);
  return i >= 0 ? args[i + 1] : null;
};

if (flag('--help') || flag('-h')) {
  console.log([
    '用法:',
    '  node skills.mjs --check                 检查五个配套技能是否可发现',
    '  node skills.mjs --resolve <name>        输出某个技能的 SKILL.md 路径',
    '  node skills.mjs --for "<任务>" [--existing] [--history] [--json]',
    '                                         按任务信号推荐组合（候选，不替代上下文判断）',
    '',
    '查找顺序: 仓库内 skills/ → 本技能同级目录 → DCR_SKILL_ROOTS → CODEX_HOME/skills → ~/.codex/skills',
    '          → ~/.agents/skills → ~/.config/magpie/library/skills → 当前目录向上 6 层的 .agents/.codex',
    '本脚本不写死任何机器绝对路径。'
  ].join('\n'));
  process.exit(0);
}

if (flag('--check')) {
  console.log('技能发现根目录:');
  for (const r of roots) console.log('  - ' + r);
  console.log('\n配套技能:');
  for (const name of PEERS) {
    const f = found.get(name);
    console.log((f ? '[ok] ' : '[missing] ') + (name + '                    ').slice(0, 21) + (f ? f.path : ''));
  }
  console.log((isFile(join(SKILL_DIR, 'SKILL.md')) ? '[ok] ' : '[missing] ') + (CORE + '                    ').slice(0, 21) + join(SKILL_DIR, 'SKILL.md'));
  if (missing.length) {
    console.error('\n✖ 缺少: ' + missing.join(', ') + '。按 references/entry-routing.md 的最小降级方式继续，不要编造其流程。');
    process.exit(1);
  }
  console.log('\n✔ 已找到五个配套技能。');
  process.exit(0);
}

const resolveName = value('--resolve');
if (resolveName) {
  if (resolveName === CORE) { console.log(join(SKILL_DIR, 'SKILL.md')); process.exit(0); }
  const f = found.get(resolveName);
  if (!f) { console.error('✖ 找不到技能 ' + resolveName + '（已查 ' + roots.join(' ; ') + '）'); process.exit(1); }
  console.log(f.path);
  process.exit(0);
}

const task = (value('--for') || '').trim();
const existing = flag('--existing');
const history = flag('--history');
const stage = (value('--stage') || '').trim();
const text = task.toLowerCase().replace(/\s+/g, ' ');
const SIMPLE_COPY = /文案|改字|措辞|按钮文字|标签文字|提示文案|保存改为|改成确定|从.+改为/.test(text)
  && !/状态|条件|分支|审批|例外|失败|重试|权限|角色|规则|添加|删除|切换|展开|收起|流程|同时|旧线|仍在/.test(text);
// History work needs two independent signals: a cross-session scope AND retrospective/attribution
// semantics. A negation ("不要读取历史", "只复盘这一次") always vetoes, even if both are present.
const NO_HISTORY_RE = /(?:不要|不得|不|别|无需|不用|禁止|停止|勿).{0,6}(?:读|扫|查|翻|看|分析|复盘|打开).{0,14}(?:历史|会话|对话|session|记录)|(?:历史|会话|对话).{0,6}(?:不要|不许|别|无需|不用|禁止|停止|勿).{0,6}(?:读|扫|查|翻|看|分析|复盘|打开)|(?:只|仅).{0,6}(?:当前|本次|本条|这一次|这条|这个会话|本会话|这次)|(?:不跨会话|不看其他|不查其他|不含历史|不要历史|不要跨会话)/;
const CROSS_RE = /(?:历史|以往|之前|过去|所有|全部|多条|多个|多次|跨|本机|本月|这几|最近|近|上月|上周|这周|这个月|\d+月).{0,14}(?:会话|对话|聊天记录|sessions?)|(?:会话|对话|sessions?).{0,5}(?:历史|记录|汇总)/;
const RETRO_RE = /复盘|返工|归因|反复纠正|为什么.*反复|漏做|偏差|改进顺序/;
const NO_HISTORY = NO_HISTORY_RE.test(text);
const CROSS_SESSION = CROSS_RE.test(text);
const RETRO_SEMANTICS = RETRO_RE.test(text);

function matches(re) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  const m = text.match(g);
  return m ? [...new Set(m)].slice(0, 6) : [];
}

const SIGNALS = {
  'intent-review': {
    re: /优化|调研|看看|评估|比较|选型|两个|两种|要不要|是否|能不能|目标(?!端)|模型|方案|重排|重新组织|复验|确认一下|交付结果|排序|提到|最上面|压低|压缩|挪|移动/g,
    reason: '任务里出现“优化/调研/方案”等可能有两种交付结果的词，先压实真实目标'
  },
  'change-boundary': {
    re: /改|修改|调整|压低|压缩|合并|落实|批注|重构|替换|保留|不动|兼容|沿用|迁移|新增|看板|导航卡片|排序|提到|最上面|挪|移动|布局|位置/g,
    reason: '任务要改已有实现或方案，先查现状并写清要变/保留/不碰'
  },
  'behavior-review': {
    re: /按钮|点击|状态|条件|分支|审批|例外|失败|重试|权限|角色|规则|添加|删除|切换|展开|收起|如果|当.*时|同时|旧线|仍在|分享/g,
    reason: '动作或状态有条件分支，需要可编号的前置状态、动作、结果、异常和反例'
  },
  'acceptance-preview': {
    re: /联调|发布|上线|验收|交付|真机|目标端|微信|分享|部署|回执|证据|演示|开会|确认原型|评审原型|核对|上架|前后效果|效果对比|灰度|可见性|看看效果|复验|修好了?没|修了.{0,10}(?:看看|验证)|实际跑|跑通|能用了吗|测试一下/g,
    reason: '任务涉及真实入口、目标环境或交付证据，需要验收预演并区分计划验证/已验证'
  },
  'rework-miner': {
    re: /复盘|返工归因|反复纠正|历史会话|跨会话|多轮返工|为什么.*反复/g,
    reason: '用户明确要求跨会话复盘或返工归因'
  }
};

const selected = [];
const skipped = [];
for (const name of PEERS) {
  const sig = SIGNALS[name];
  let hits = name === 'rework-miner' ? (history ? ['--history'] : matches(sig.re)) : matches(sig.re);
  if (name === 'rework-miner') {
    const crossHits = matches(CROSS_RE);
    if (history) crossHits.push('--history');
    if (NO_HISTORY) hits = [];
    else if (!(crossHits.length && RETRO_SEMANTICS)) hits = [];
    else hits = [...new Set([...hits, ...crossHits])].slice(0, 6);
  }
  if (name === 'behavior-review' && SIMPLE_COPY) hits = [];
  if (name === 'intent-review' && SIMPLE_COPY) hits = [];
  if (name === 'intent-review' && existing && /改|调整|压低|压缩|合并|落实|批注/.test(text)) {
    // An explicit implementation edit is not automatically an intent review; keep intent only
    // when the wording still leaves the deliverable open.
    if (!/优化|调研|看看|评估|比较|选型|要不要|是否|能不能|目标|方案|重排|重新组织|复验/.test(text)) hits = [];
  }
  if (name === 'change-boundary' && existing) hits = hits.length ? hits : ['--existing'];
  if (name === 'acceptance-preview' && (stage === 'verify' || stage === 'acceptance')) hits = hits.length ? hits : [stage];
  if (name !== 'rework-miner' && text.includes(name) && !new RegExp('(?:不要|跳过|不使用|别用|不用)\\s*\\$?' + name).test(text)) hits.push(name);
  if (hits.length) {
    const f = found.get(name);
    selected.push({
      skill: name,
      reason: sig.reason,
      signals: hits,
      available: !!f,
      skillPath: f ? f.path : null,
      // The script reads SKILL.md only far enough to parse frontmatter. Do not claim the body
      // was loaded; the agent must read the selected SKILL.md itself and can record that in spec.route.
      readEvidence: f ? { frontmatterRead: true, bodyRead: false } : null
    });
  } else {
    let reason = '本次任务没有出现该阶段的明确信号；不加载其全文';
    if (name === 'rework-miner') {
      if (NO_HISTORY) reason = '用户明确“不要扫历史/只复盘这一次/不要读取历史会话”；不读取历史会话，只处理当前上下文';
      else if (!CROSS_SESSION && !history) reason = '只有当前这次或单次复盘意图，没有跨会话范围；不读取历史会话';
      else if (!RETRO_SEMANTICS) reason = '有历史范围但没有复盘/归因语义；不启动返工复盘';
      else reason = '未要求跨会话复盘/返工归因；普通需求与单次纠正不触发历史扫描';
    }
    if (name === 'behavior-review' && SIMPLE_COPY) reason = '只是文案替换，没有状态/条件/分支；不启动行为评审';
    if (name === 'intent-review' && SIMPLE_COPY) reason = '文案替换的交付结果没有歧义；不启动意图复核';
    skipped.push({ skill: name, reason });
  }
}

const out = {
  core: CORE,
  corePath: join(SKILL_DIR, 'SKILL.md'),
  task,
  stage: stage || null,
  selected,
  skipped,
  missing,
  note: '候选由关键词与上下文信号生成；最终按 references/entry-routing.md 判断。缺少技能时用最小降级方式继续，不编造流程。'
};

if (flag('--json')) {
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

console.log('核心入口: ' + CORE);
if (task) console.log('任务: ' + task);
console.log('\n建议组合:');
if (!selected.length) console.log('  （没有命中相邻技能；按 design-change-review 的最小流程处理）');
for (const s of selected) {
  console.log('  + ' + s.skill.padEnd(20) + s.reason);
  console.log('    信号: ' + s.signals.join(' / '));
  console.log('    可用: ' + (s.available ? s.skillPath + '（仅读 frontmatter；正文按需读取）' : '未找到——按最小降级继续'));
}
console.log('\n本轮跳过:');
for (const s of skipped) console.log('  - ' + s.skill.padEnd(20) + s.reason);
console.log('\n' + out.note);
if (missing.length) console.error('\n⚠ 未找到: ' + missing.join(', ') + '（不要假装已加载）');
