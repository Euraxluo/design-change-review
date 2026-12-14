<div align="center">

# design-change-review

**把需求讨论变成一份可以试玩、批注、回看历史的离线评审原型。**

[![CI](https://github.com/Euraxluo/design-change-review/actions/workflows/ci.yml/badge.svg)](https://github.com/Euraxluo/design-change-review/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache--2.0-22c55e.svg)](LICENSE)

[试用示例](#试用示例) · [安装](#安装) · [版本管理](#版本管理) · [配套技能](#配套技能) · [大变更设计验证](#大变更设计验证) · [Changelog](#changelog)

</div>

**一个仓库，六个技能，一次安装。** 日常只需点名 `$design-change-review`，主入口会按需使用仓库内的五个配套技能。试着把这句话交给 Agent。

> $design-change-review 把路线规划页右侧的导航卡片压低，保留策略、收费和时长。左侧加一个途经点入口，点开后原路线还要看得见。先做成能点的原型给我确认。

Agent 根据现有页面和需求生成 `preview.html`。评审人用浏览器打开，切换改动前后，点「演示」试一下添加途经点，再把批注或直接编辑的内容交回 Agent。下一轮继续打开同一个文件。

![路线规划示例中，点击添加途经点后出现待填写行，地图仍保留原路线](docs/screenshots/route-demo.png)

## Changelog

### 1.8.0 · 2026-12-14

这一版把五个配套技能放进同一仓库。评审时可以直接核对两件事，**上次改了什么**，以及**单独讨论过的结论有没有进方案**。

- **回看与恢复**　从「版本记录」打开只读快照，返回当前版继续编辑。恢复历史内容会生成新一轮，保留中间版本。
- **合并评审结果**　需求意图、变更边界、行为规则和验收条件可以按编号合入同一轮。点「本版已合入」中的编号，直接核对具体条目。
- **防止错版回写**　新反馈带有方案版本和内容指纹。同号但内容不同、反馈过期或同一字段意见冲突时，脚本会停止并提示核对。
- **项目总览**　一次查看各方案的阶段、当前版、历史快照数、预览同步状态和待处理结果。

**此前更新**　1.7 支持 Agent 预填问题答案和依据，1.6 加强系统流程图检查，1.5 支持在演示中打开复刻弹层。[查看完整更新记录](CHANGELOG.md)

## 试用示例

构建需要 Node.js 18 或更高版本，无需安装 npm 依赖。评审人只需要浏览器。在本仓库根目录执行以下命令。

```sh
node scripts/build.mjs --doctor
node scripts/review.mjs examples/route-review/spec.json --build
```

打开生成的 `examples/route-review/preview.html`，依次体验三个操作。

1. 在「版本记录」查看 `v1 → v2`，点「定位」检查 `BD-02` 的保留项。打开 v1，再返回 v2。
2. 在「行为规则」找到 `BR-01`，点「在界面上定位」。切换到「演示」，添加途经点，检查旧路线是否保留。
3. 在「编辑方案」修改一条保留项，添加批注，到「反馈」复制或下载 Markdown。按[示例说明](examples/route-review/README.md)在临时目录重放一次反馈。

示例使用模拟页面。真实算路、第三方分享等需要在目标环境另行验证。也可以试用[审计日志示例](examples/demo-review/README.md)，查看系统流程、数据库和后端变更。

## 安装

首次安装时，将完整仓库放进 Agent 识别的技能目录。以下示例使用 `~/.agents/skills`。团队共用时可改用项目内的 `.agents/skills`。保留根目录的 `SKILL.md` 和 `skills/` 子目录。

```sh
SKILL="$HOME/.agents/skills/design-change-review"
git clone https://github.com/Euraxluo/design-change-review.git "$SKILL"
node "$SKILL/scripts/skills.mjs" --check
node "$SKILL/scripts/build.mjs" --doctor
```

已有安装时先检查实际目录、软链接和未提交修改。使用 Git 安装且工作树干净时可执行 `git -C "$SKILL" pull --ff-only`。更新技能后，对已有方案重新构建即可使用新版工作台，方案轮次保持不变。

可选工具按需准备。生成交互式系统图可参考 [Archify 集成说明](references/archify-integration.md)。跨会话返工复盘需要 Python 3.11 或更高版本，普通方案评审无需 Python。

## 版本管理

**一个方案，一个目录，一个当前入口。** 方案的 `v1`、`v2`、`v3` 表示评审轮次。界面里的「改动前 / 改动后」对比业务现状与提案。上面的 `1.8.0` 是技能版本。

下图展示在路线规划示例的 v2 上合入四类评审结果后生成的 v3。

![版本记录列出 v3 的四项变动、来源技能、条目定位和查看 v1、v2 的入口](docs/screenshots/review-history.png)

| 评审目录中的文件 | 用途 |
| --- | --- |
| `spec.json` | 当前方案，版本号以这里的 `version` 为准 |
| `preview.html` | 当前工作台。浏览器中的编辑和批注在回写前仍是草稿 |
| `spec-v2.json` | 第 2 版的方案快照，后续回写不会覆盖它 |
| `feedback-v2-*.md` | 基于第 2 版导出的反馈 |
| `inbox/` | 等待核对或已合入的配套技能结果 |
| `evidence/` | 截图等素材。要准确回看旧画面，更新素材时请使用新文件名 |

**分享前检查历史范围。** `review.mjs --build` 生成的本地工作台包含历史方案全文。只需分享当前内容时，可用 `build.mjs` 和 `embed.mjs` 另建一份文件，保留版本摘要和条目编号，去掉历史正文。

<details>
<summary>维护命令 · 项目总览、反馈回写、恢复和分享</summary>

在业务项目根目录中设置路径，`DIR` 换成实际方案目录。

```sh
SKILL="$HOME/.agents/skills/design-change-review"
DIR=".agents/jdr/20261214-route"
node "$SKILL/scripts/review.mjs" .agents/jdr --status
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --status --json
```

每轮根据输入选择 **一条** 回写命令。`FEEDBACK` 指向收到的反馈文件。可追加 `--dry-run` 预演。

```sh
# 工作台中的结构编辑
node "$SKILL/scripts/apply-feedback.mjs" "$FEEDBACK" "$DIR/spec.json"

# 只有批注，需要修改方案
node "$SKILL/scripts/apply-feedback.mjs" "$FEEDBACK" "$DIR/spec.json" --next

# 只有口述的新要求，先备份再编辑当前方案
node "$SKILL/scripts/apply-feedback.mjs" --next "$DIR/spec.json"

# 将 v1 的内容恢复成新一轮
node "$SKILL/scripts/apply-feedback.mjs" --restore 1 "$DIR/spec.json"
```

同一轮内落实剩余意见后重新构建。单纯查看、确认和构建都不增加版本号。

```sh
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --build
```

单独生成不含历史正文的分享文件。

```sh
node "$SKILL/scripts/build.mjs" "$DIR/spec.json" -o "$DIR/share.html"
node "$SKILL/scripts/embed.mjs" "$DIR/share.html"
```

</details>

## 配套技能

五个配套技能随主入口一起安装和更新，优先使用本仓库的版本。点击技能名可以查看它的工作方式。

| 配套技能 | 评审人能核对什么 | 工作台位置 |
| --- | --- | --- |
| [intent-review](skills/intent-review/SKILL.md) | 压缩间距还是折叠内容，为什么选这个方案 | 需求意图 `IT-*` |
| [change-boundary](skills/change-boundary/SKILL.md) | 哪些字段必须保留，哪些功能不动 | 变更边界 `BD-*` |
| [behavior-review](skills/behavior-review/SKILL.md) | 添加、取消、失败时，原路线如何显示 | 行为规则 `BR-*` |
| [acceptance-preview](skills/acceptance-preview/SKILL.md) | 谁在哪个环境做了什么，实际观察到什么 | 验收预演 `AC-*` |
| [rework-miner](skills/rework-miner/SKILL.md) | 仅在明确要求跨会话复盘时分析返工原因 | 原始会话不写入方案 |

**已有讨论怎么带回来？** 让 Agent 把确认的结论整理为带原方案编号和基线的结果文件。独立行为决策表可以直接交回绑定当前方案的 Markdown 或 JSON。脚本只合入已提供的结果，不会自动读取其他会话。规则已确认和产品已验证分别记录。

```sh
# 将 DIR 换成实际方案目录
DIR=".agents/jdr/20261214-route"

# 使用内置行为评审模板，生成与当前方案绑定的决策表
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --table

# 将收到的结果放进方案目录的 inbox/，先预演再合入
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --merge --dry-run
node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --merge
```

合并会更新评审条目并重建预览。涉及真实页面或业务逻辑的变更仍需单独落实和验收。详见[配套结果回写](references/review-results.md)。

## 大变更设计验证

涉及并发、权限、跨服务协议或复杂状态流转时，建议在**设计定稿后、编码前**，用独立项目 [verify-earned-trust](https://github.com/Euraxluo/verify-earned-trust) 检查关键约束。例如，页面上能看到新增途经点，仍需考虑两次算路的结果乱序返回时会发生什么。

> 用 $verify-earned-trust 对刚定稿的路线规划方案做模型检查。用户连续修改两次途经点，第一次请求最后才返回，它能覆盖第二次的结果吗？请给出反例或检查范围，并关联原来的行为规则。

把发现的反例写回对应的 `BR-*`，把需要实测的场景放入 `AC-*`。模型在给定范围内未发现反例，实际产品仍需按目标环境验收。仅在明确点名或要求形式化验证时使用此独立技能。[查看验证交接示例](references/design-verification.md)

## 更多评审视图

| 界面与交互 | 系统与数据 |
| --- | --- |
| [界面前后对照](docs/screenshots/tab-ui.png) · [改动详情](docs/screenshots/detail-unit.png) | [系统流程图](docs/screenshots/tab-sysflow.png) · [数据库字段对比](docs/screenshots/tab-db.png) |
| [流程泳道](docs/screenshots/tab-flows.png) · [反馈汇总](docs/screenshots/tab-feedback.png) | [中间件与任务](docs/screenshots/tab-mw.png) · [后端接口](docs/screenshots/tab-backend.png) |

## 文档与贡献

- **使用**　[技能入口](SKILL.md) · [选择配套技能](references/entry-routing.md) · [评审与验证流程](references/workflow.md)
- **开发**　[方案字段与反馈格式](references/spec-format.md) · [运行时架构](references/runtime-notes.md) · [贡献指南](CONTRIBUTING.md)
- **项目**　[路线图](ROADMAP.md) · [完整 Changelog](CHANGELOG.md) · [安全策略](SECURITY.md) · [Apache-2.0 许可证](LICENSE)
