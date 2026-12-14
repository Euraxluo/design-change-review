import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const route = fileURLToPath(new URL('./skills.mjs', import.meta.url));
const intent = 'intent-review';
const boundary = 'change-boundary';
const behavior = 'behavior-review';
const acceptance = 'acceptance-preview';
const history = 'rework-miner';

for (const name of [intent, boundary, behavior, acceptance, history]) {
  const expected = fileURLToPath(new URL(`../skills/${name}/SKILL.md`, import.meta.url));
  const actual = execFileSync(process.execPath, [route, '--resolve', name], { encoding: 'utf8' }).trim();
  assert.equal(actual, expected, `应优先发现仓库内的 ${name}`);
}

const cases = [
  ['把按钮文案从保存改为确定', [boundary], [intent, behavior, acceptance]],
  ['优化性能', [intent]],
  ['调研模型', [intent]],
  ['把 Grafana 的现有看板合并，保留有用面板', [boundary]],
  ['左侧加号添加途经点，旧线仍在，取消时恢复原来的状态', [behavior]],
  ['新功能做好了，看看上架前后效果', [acceptance]],
  ['修改已有导航卡片，保留策略和费用，添加途经点时旧线仍在，验收微信分享结果', [boundary, behavior, acceptance]],
  ['复盘最近三个月的历史会话，做返工归因', [history]],
  ['把这几个月的会话都分析一遍，出我的返工归因报告', [history]],
  ['复盘这个月所有Codex对话的返工原因', [history]],
  ['复盘历史会话', [history]],
  ['本月会话返工归因', [history]],
  ['总结过去三个月压测失败的原因', []],
  ['看看之前的历史会话记录里为什么反复报错，只查当前这条', []],
  ['别翻历史会话，复盘今天这一次', []],
  ['已经修了，帮我看看这个到底行不行', [acceptance]],
  ['优化导航卡片，保留收费，添加途经点时不要把旧路线清掉，再给我验收计划', [intent, boundary, behavior, acceptance]],
  ['看看这个页面的历史会话列表为什么空白', []],
  ['帮我复盘今天这一次导出失败的原因', []],
  ['不要扫历史，只复盘这一次', []],
  ['按之前的批注改一下，这次不要读取历史会话', [boundary]],
  ['继续', []],
  ['把 $behavior-review 的结论放回工作台', [behavior], [history]],
  ['把 intent-review 和 acceptance-preview 的结论带回来', [intent, acceptance], [history]],
  ['把 change-boundary 的结果放回来', [boundary], [history]],
  ['查看历史版本 v3', [], [history]],
];

for (const [task, required, excluded = []] of cases) {
  const response = execFileSync(process.execPath, [route, '--for', task, '--json'], { encoding: 'utf8' });
  const { selected } = JSON.parse(response);
  const names = selected.map(item => item.skill);
  assert.equal(new Set(names).size, names.length, task);
  assert.equal(names.includes(history), required.includes(history), task);
  assert.ok(required.every(name => names.includes(name)), task);
  assert.ok(excluded.every(name => !names.includes(name)), task);
  for (const item of selected) {
    assert.equal(Boolean(item.skillPath), item.available, task);
    assert.ok(!item.readEvidence?.bodyRead, task);
  }
}
console.log(`${cases.length} 项路由回归通过`);
