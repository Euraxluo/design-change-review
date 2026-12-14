import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint, reviewHistory } from './versions.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'dcr-versions-'));
const sample = join(scripts, '../examples/route-review');
const live = join(root, 'spec.json');
const feedback = join(root, 'feedback.md');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const write = (file, data) => writeFileSync(file, JSON.stringify(data));
const block = data => '```json\n' + JSON.stringify(data) + '\n```\n';

function run(script, args, error) {
  const result = spawnSync(process.execPath, [join(scripts, script + '.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, error ? 1 : 0, result.stderr + result.stdout);
  if (error) assert.match(result.stderr, error);
}

function refuse(data, error) {
  const original = read(live);
  writeFileSync(feedback, block(data));
  run('apply-feedback', [feedback, live], error);
  assert.equal(read(live), original);
}

try {
  const first = join(root, 'spec-v1.json');
  const second = join(root, 'spec-v2.json');
  const versionOne = read(join(sample, 'spec-v1.json'));
  const versionTwo = json(join(sample, 'spec.json'));
  const legacy = join(sample, 'feedback-v1.md');
  writeFileSync(live, versionOne);
  run('apply-feedback', [legacy, live, '--dry-run']);
  assert.equal(read(live), versionOne);
  assert.ok(!existsSync(first));
  run('apply-feedback', [legacy, live]);
  assert.equal(read(first), versionOne);
  assert.deepEqual(json(live), versionTwo);
  run('apply-feedback', [legacy, live], /当前为 v2/);
  run('apply-feedback', ['--next', first], /历史快照/);
  run('build', [live]);
  const preview = read(join(root, 'preview.html'));
  const metadata = JSON.parse(preview.match(/id="jdr-review">([^<]+)</)[1]);
  assert.equal(metadata.baseHash, fingerprint(versionTwo));
  assert.deepEqual(metadata.history[0].changes, [{ key: 'boundary', id: 'BD-02', action: '修改', fields: ['change', 'keep'] }]);
  run('build', [first]);
  assert.match(read(join(root, 'preview-v1.html')), /历史快照 v1/);
  run('build', [first, '-o', join(root, 'preview.html')], /不能覆盖/);
  assert.equal(read(join(root, 'preview.html')), preview);
  console.log('✔ 旧版反馈重放、快照隔离、变动摘要');

  const patch = { format: 'jdr-patch@1', base: 2, baseHash: metadata.baseHash, ops: [] };
  refuse({ ...versionTwo, basedOnVersion: 1 }, /当前为 v2/);
  refuse({ ...versionTwo, basedOnHash: 'other' }, /方案内容不同/);
  refuse({ ...patch, baseHash: 'other' }, /方案内容不同/);
  assert.ok(!existsSync(second));
  write(live, Object.fromEntries(Object.entries(versionTwo).reverse()));
  writeFileSync(feedback, block(patch) + block({ ...versionTwo, basedOnVersion: 2, basedOnHash: metadata.baseHash }));
  run('apply-feedback', [feedback, live]);
  assert.ok(!existsSync(second));
  run('apply-feedback', [feedback, live, '--next']);
  assert.deepEqual(json(second), versionTwo);
  assert.equal(json(live).version, 3);
  run('apply-feedback', ['--restore', '1', live]);
  assert.deepEqual(json(live), { ...json(first), version: 4 });
  assert.equal(reviewHistory(live, json(live))[0].sameAs, 1);
  run('apply-feedback', ['--next', live]);
  assert.equal(json(live).version, 5);
  const original = read(live);
  const collision = join(root, 'spec-v5.json');
  writeFileSync(collision, '保留存档');
  run('apply-feedback', ['--next', live], /已有 spec-v5/);
  assert.equal(read(collision), '保留存档');
  assert.equal(read(live), original);
  console.log('✔ 完整反馈与补丁基线、空反馈、纯批注、口述改版、恢复、存档冲突');

  const current = join(root, 'jdr', 'one');
  const sibling = join(root, 'jdr', 'two', 'nested');
  for (const folder of [current, sibling]) mkdirSync(folder, { recursive: true });
  const target = join(current, 'spec.json');
  const other = join(sibling, 'spec.json');
  const historical = join(sibling, 'spec-v1.json');
  write(target, versionTwo);
  writeFileSync(historical, versionOne);
  write(other, { ...versionTwo, stage: 'done' });
  run('build', [target, '--check']);
  write(other, versionTwo);
  run('build', [target, '--check'], /格式红线R6/);
  run('build', [historical, '--check']);
  assert.equal(reviewHistory(target, versionTwo)[0].changes, null);
  write(target, { ...versionTwo, version: -1 });
  run('build', [target, '--check'], /正整数/);
  console.log('✔ 仅当前方案参与路由互斥、缺失快照、非法版本');

  const review = join(root, 'jdr', 'workflow');
  mkdirSync(join(review, 'inbox'), { recursive: true });
  const workflow = join(review, 'spec.json');
  const resultFile = name => join(review, 'inbox', name + '.json');
  const initial = { title: '联合评审', version: 1, behaviors: [{ id: 'BR-01', action: '保存', result: '成功', status: 'verified', evidence: '原证据' }] };
  write(workflow, initial);
  const base = { base: 1, baseHash: fingerprint(initial) };
  const decision = { ...base, format: 'behavior-review@1', edits: [
    { collection: 'rules', id: 'BR-01', field: 'action', from: '成功', to: '保存后留在当前页' },
    { collection: 'rules', id: 'BR-01', field: 'status', from: '待确认', to: '已确认' }
  ] };
  write(resultFile('behavior'), decision);
  const result = (skill, item) => ({ ...base, format: 'jdr-result@1', skill, items: [item] });
  write(resultFile('intent'), result('intent-review', { id: 'IT-01', q: '保存后去哪？', chosen: '留在当前页' }));
  write(resultFile('boundary'), result('change-boundary', { id: 'BD-01', keep: '筛选和滚动位置' }));
  write(resultFile('acceptance'), result('acceptance-preview', { id: 'AC-01', expected: '留在当前页', status: 'planned' }));
  const bad = join(root, 'bad.json');
  const reject = (data, error) => {
    write(bad, data);
    run('review', [workflow, '--merge', resultFile('behavior'), bad], error);
    assert.deepEqual(json(workflow), initial);
    assert.ok(!existsSync(join(review, 'spec-v1.json')));
  };
  reject({ ...decision, baseHash: null }, /未绑定方案/);
  reject({ ...decision, baseHash: 'other' }, /方案内容不同/);
  reject({ ...decision, base: 2 }, /版本不符/);
  reject(result('behavior-review', { id: 'BR-01', result: '返回首页' }), /BR-01.result 存在冲突/);
  reject(result('behavior-review', { id: 'BR-01', uiRef: 'off-page' }), /悬空引用/);
  reject(result('acceptance-preview', { id: 'AC-01', status: 'verified' }), /需要本轮新证据/);
  run('review', [workflow, '--merge', '--dry-run']);
  assert.deepEqual(json(workflow), initial);
  run('review', [workflow, '--merge']);
  const merged = json(workflow);
  assert.equal(merged.version, 2);
  assert.equal(merged.reviewSources.length, 4);
  assert.deepEqual(merged.behaviors[0], { id: 'BR-01', action: '保存', result: '保存后留在当前页', status: 'planned', decision: '已确认' });
  assert.equal(merged.boundary[0].keep, '筛选和滚动位置');
  assert.deepEqual(json(join(review, 'spec-v1.json')), initial);
  assert.match(read(join(review, 'preview.html')), /id="jdr-snapshots">\{"1":/);
  run('review', [workflow, '--merge']);
  assert.deepEqual(json(workflow), merged);
  const list = spawnSync(process.execPath, [join(scripts, 'review.mjs'), join(root, 'jdr'), '--status', '--json'], { encoding: 'utf8' });
  const row = JSON.parse(list.stdout).find(entry => entry.title === initial.title);
  assert.equal(row.snapshots, 1);
  assert.equal(row.preview, '同步');
  assert.equal(row.pending, 0);
  console.log('✔ 四技能合并、来源、重复导入、冲突保护、旧验证失效、历史内嵌、项目总览');
} finally {
  rmSync(root, { recursive: true, force: true });
}
