# 让配套技能的结果回到同一份方案

适用于一个已存在的工作台。`SKILL` 指向 `design-change-review`，`DIR` 是本次方案目录。以下步骤由 Agent 执行，用户可以继续口述、编辑或批注。

## 先找对方案

```sh
node "$SKILL/scripts/review.mjs" .agents/jdr --status
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --status --json
```

总览列出每个当前方案的阶段、触及路由、版本、快照数、预览状态和待处理数量。按用户明确指定的项目、方案、页面和已有编号定位。多个候选都合理时只问一次，不按最新时间选。单方案查询返回 `version` 与 `baseHash`，启动配套工作时就记录这组值。后续不能把旧结果改成新基线来规避冲突。

## 把交流结果记到原条目

已有授权修改方案且结论明确时，Agent 把本轮各技能的结果分别写入 `$DIR/inbox/`。沿用已有 ID，仅写更改字段。文件名建议 `v2-change-boundary-01.json`，同名另存。同一轮多技能先收齐再一次合并。只是提问、比较或明确不修改时不写文件。没有原型时沿用各技能的轻量工作方式。

```json
{
  "format": "jdr-result@1",
  "skill": "change-boundary",
  "base": 2,
  "baseHash": "替换为开始评审时 status 返回的完整 baseHash",
  "items": [
    { "id": "BD-02", "keep": "保留已有途经点和当前路线" }
  ]
}
```

| 来源 | 落点 | 可写内容举例 |
|---|---|---|
| `intent-review` | `intent` | `IT-01` 的 `q`、`options`、`chosen`、`impact`、`status` |
| `change-boundary` | `boundary` | `BD-02` 的 `area`、`change`、`keep`、`avoid`、`verify` |
| `behavior-review` | `behaviors` | `BR-01` 的 `precondition`、`action`、`result`、`exception`、`uiRef` |
| `acceptance-preview` | `acceptance` | `AC-02` 的 `environment`、`role`、`entry`、`action`、`expected`、`status`、`evidence` |

字段见 `spec-format.md`。补充新 ID 时写完整可读条目。只有本轮观察到结果且有新证据才能填 `verified`。`rework-miner` 的原始会话、轨迹和归因不进入方案。用户明确采纳的改进可以转成变更边界或验收条件。

## 独立行为决策表

```sh
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --table
```

用内置 `behavior-review` 模板从当前 `BR-*` 和 `AC-*` 生成已绑定版本的决策表。把用户导出的 Markdown 或 JSON 放进 `inbox/`，保留原文。只处理 `edits`，未修改字段、未列出的规则与原 UI 均保留。确认状态与执行验证分开，模拟日志不当实测。无指纹的旧表、只有快照没有编辑记录、整行删除、错版或原值不符时，先对照原材料、关联页面和验收条目，明确处理后再以本轮结果合入。不能直接把独立快照覆盖到工作台。

## 合入与检查

```sh
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --merge --dry-run
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --merge
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --status
```

无文件参数会处理该目录 `inbox/` 内的 JSON、Markdown。若只授权其中几份，在 `--merge` 后显式传这些文件。相同结果不重复升版。冲突会指出条目和字段，整批停止写入。已有旧文件需要人工处理时保留原件，不把它当作已合入。`--status` 只核对当前 spec 与预览记录的方案指纹，不能替代浏览器检查。

合入后打开 `preview.html`，点「本版已合入」的编号核对字段，再查看「版本记录」和旧版内容。合并脚本只修改依据条目。若决定影响界面、后端、流程、保留项或验收，Agent 在同一轮继续更新对应内容，复核关联的已验证结论，运行 `review.mjs "$DIR/spec.json" --build`，再在查看和演示模式实测。只完成依据回写时，不能称实际界面或业务逻辑已改。

本地 `--build` 和 `--merge` 生成含历史全文的单文件。对外交付前按实际授权选择范围，当前版单独交付用 `build.mjs` 生成到独立文件再 `embed.mjs`，不带 `--with-history`。默认构建仍有版本摘要、字段名和条目编号。历史快照复用素材路径，更新截图请使用新文件名。
