# 工作法：从现状盘点到反馈闭环

## 0. 适用场景

聊完需求/规划后、写代码前的方案确认。产物是一个单文件 HTML，开会直接投屏。

## 0.5 格式红线（2026-11-16 软件市场回退复盘，build.mjs 已机器兜底）

背景：同一 agent 相隔 4 天产出的两份原型，1112（JT 集成）全项达标，1116（软件市场）出现三类回退——树内 0 张现状截图（evidence/ 截了没挂进 spec）、全「新增」无「修改」对照、无 0 改动上下文页。根因不是不懂规范，是规范只活在 references 里、执行时靠自觉。对策 = 红线进 build/embed 机器校验 + 本节置顶提醒：

| 红线 | 要求 | 兜底 |
|---|---|---|
| R1 证据入树 | 每个 modified/removed 页面，树内第一个子节点挂 `{type:"image", src:"evidence/..."}` 现状截图；截图=变更 tab 激活态 | build 阻断 |
| R2 上下文锚点 | 改动页≥3 时补 1-2 个「0 改动」现状页（change 不写+截图） | build 警告 |
| R3 modified 可辨识 | 页面级 modified 必带 before 或 note | build 警告 |
| R4 嵌入完整性 | evidence 引用必须全部内嵌成功才允许交付 | embed 阻断退出 |
| R5 tab 精准 | 截图必须是变更发生处的 tab/视图激活态，禁止相邻页面顶替 | 人工（无法机器判图） |
| R6 存量并入 | 新变更若触达任何未实施 prototype spec 的页面/路由，并入该 spec（version+1），不开新目录 | build 跨 spec 路由冲突检测 |
| R7 复刻覆盖层画布骨架 | htmlOverlay-only 弹层（无 children）在画布上必须显示骨架占位 +「在演示里看内容」直达按钮，不许空白框 | runtime 兜底 + build 警告 |
| R8 系统流程必选 Archify | Archify 可用时 sysflows 只允许 embedHtml；纯 steps 泳道 = 未完成品 | build 检查（doctor 探测 + 降级标注） |

写 spec 前自查三问：改动页的截图进树了吗？有几页是「0 改动」对照？modified 页面的 before 写了吗？

**第四问（2026-11-16 第二次回退）**：`.agents/jdr/` 下有没有未实施方案已经动过我要改的页面？有就并入当前方案。`build.mjs` 默认核对兄弟目录的 `spec.json`，包括再下一层的方案目录。已完成方案、`archive/` 与 `spec-vN.json` 不参与冲突检查。

## 1. 现状盘点（先于一切设计）

1. **启动真实应用截图**：
   - dev：`make dev`（Go :8080 + vite :5174）；compose：见项目 deploy/compose（UI 必须跑在宿主 vite，容器内 proxy 不到 host loopback）
   - Playwright 脚本先过 EULA（「继续」按钮），再逐路由 `page.screenshot`
   - **tab 精准原则**：变更发生在哪个 tab/视图，截图就先点开那个 tab（如 market 的「连接器」「我的·我的申请」，identity-access 的 `?view=connector-approvals`）
2. **源码盘点**：前端路由清单（find +page.svelte）、API 路由数（router.go 的 method+path）、CRD 模型（storage/apis）。页面树必须逐一对上源码：TabLayout 每个 view 的 value/label、内层 tabs（如 market 的 selectedMineTab）、列表条目的真实字段（名/理由/时间/徽章）。
3. 截图存 `docs/plans/<area>/evidence/current-pages/`，进 git。

## 2. 复刻原则（htmlBefore/htmlAfter）

- **1:1 临摹大 div 结构**：全局 Layout（侧边栏+导航分组+高亮项）、页面标题栏、tabs、内容区的 section/卡片格/表格。不追求像素，但结构、文案、徽章状态要与真机截图能一一对上。
- **变更点**：`class="mark" data-n="N"`（橙框编号，点击跳左侧清单第 N 项）；新增用 `mark markadd`。
- **说明性内容一律悬浮**：`<span class="tipdot">i<span class="tipcard">说明…</span></span>`——页面本体只放将来真实渲染的 UI 文案，防止"页面内容"与"功能描述"混淆。
- **联动节点**：与 spec 树对应的元素挂 `data-kind="node" data-id="<spec id>"`（如申请按钮→pkg1-apply），点击直达该节点详情（改动前后+批注）。其余任何元素点击会被 runtime 自动注册为 `rep-*` 节点，同样可批注——这就覆盖了"无标注的横杠"类反馈。
- 改动前一侧不加 mark（它是现状基准）。

## 2.5 技术方案纪律（中间件最小化 + 数据库全量盘点）

- **中间件**：默认方案只允许出现 现有组件。新 topic/缓存键/新组件 = 需求明确要求才提，提了就要写选型对比（为什么不用现有回调+轮询/现有表）。中间件变更 tab 里"无变更"也要显式写一行说明"未引入新中间件（复用 HTTP 回调 + DB 轮询）"。
- **数据库**：写 datachanges 前先做全量盘点（来源：CRD=storage/apis 的 Kind→表名全小写；GORM=gateway/types + AutoMigrate 注册）。产出三桶：动（新增/修改/停用）· 不动 · 历史遗留。列字段级 +/~/−，含迁移链路（kinm AutoMigrate 或 GORM migrations 表记账）。

## 3. 各 tab 的 spec 字段

| tab | 字段 | 形态 |
|---|---|---|
| 界面改动 | pages[].htmlBefore/htmlAfter/htmlCss | 复刻双态；无复刻的页退回抽象线框（image 节点 src=evidence 相对路径，build 后由 embed.mjs 内嵌 base64） |
| 流程变化 | flows[] | 基础字段（steps: actor/text/fn/node） |
| 系统流程 | sysflows[] | **必选** `embedHtml`（Archify: `archify guide` 选型 → `render` → `check` → `wrap-archify.mjs`）；Archify 不可用或逐条写明理由才降级泳道 steps（`kind:"note"` 或「——」分隔） |
| 数据库变更 | datachanges[] | 模块→items，详见 spec-format.md「datachanges 完整字段」 |
| 中间件变更 | middleware[] | 模块→items，详见 spec-format.md「middleware 完整字段」 |
| 后端变化 | backend[] | 基础字段 |
| 需求意图 | intent[] | 可选；只写有实际内容的问题、候选结果、已选/默认、依据和影响 |
| 变更边界 | boundary[] | 可选；`change` 是自由文本，写要变/保留/不碰/核对，不要当 UI change 枚举 |
| 行为规则 | behaviors[] | 可选；沿用 `BR-*`/`BR-UNK-*`，写前置、动作、结果、异常、反例和验证状态；可用 `uiRef` 指到界面节点 |
| 验收预演 | acceptance[] | 可选；环境+角色+入口+动作+预期+证据；`verified/planned/blocked` 分开写 |

依据池为空时不出现 tab；旧 spec 不需要补字段。复刻夹具截图只能作为演示证据，不能在验收里写成生产真机截图或第三方目标端实测。

## 4. 构建与验证

```bash
node $SKILL/scripts/build.mjs <spec>
node $SKILL/scripts/embed.mjs <preview.html>
```

**构建期静态检查（build.mjs 自动执行，出错阻断构建）**：
- 全局 id 唯一（pages/flows/backend/**datachanges/middleware/sysflows** 跨池查重——历史 bug：中间件 h1-h6 与数据库历史表撞 id 导致 inspector 显示错条目）
- 引用闭合：trigger / on.target / flow·sysflow 的 node 必须指向存在的 id（悬空引用=✖ 报错）
- modified 条目必须带 before 或 note（否则 ⚠ 看不出改了什么）
- change 值合法 / before 类型 / unchanged+before（现状列清单）豁免警告

**Playwright 必测清单**（历史踩坑都在这）：
- 复刻徽标编号三方一致：图上徽标编号 == 左侧清单编号 == 点开详情标题编号（点 1/2/5 号各验一次）
- 详情面板前后小图：单屏提取正确（点多屏页的两个单元各验一次）、等比无横向溢出（scrollW==clientW）、无纵向截断（frame 底缘 <= 容器底缘）、命中锚点高亮可见
- 演示模式：复刻页渲染真实 UI（非抽象线框）、点控件→弹窗打开→点暗处关闭→换页→再交互，全程 0 pageerror；无复刻页回落抽象线框
- Archify embed（若用）：iframe 内点节点→批注表单打开、点泳道大框→聚合信息（非"SVG 元素"）、点一条没有贴着文字的连线→批注对象是「连线「消息名」」、导出 MD 可下载
- 复刻 CSS 隔离：htmlCss 已包 @scope(.replica-scope)——检查工具自身布局未被复刻样式污染（body 背景色等）
- 每个自定义 tab 可点且渲染（db: .be-tbl 行数；mw: topic 名出现；sysflow: iframe canvas≥2 或泳道 step 数）
- 复刻 mark 点击 → `#inspector` 出现且内容含该单元 before/after
- `data-kind=node` 点击 → inspector 显示 #id
- 无标注元素点击 → 自动注册 rep-* → 写批注 → 反馈 tab 出现该批注
- `pageerror` 数组为空
- 踩坑记录：
  - runtime `h()` 原版不支持 innerHTML（setAttribute 无效）→ 二开已加分支
  - `</script>` 在 JSON 内嵌时终止外层脚本 → `\u002f` 转义，embed.mjs 自动做
  -   - iframe srcdoc 里 inline script 闭合标签必须是真的 `</script>`（所以只在外层 JSON 转义，srcdoc 内还原）
  - headless Chrome 的 `--virtual-time-budget` 对重 JS 页面要给足 8-12s
  - 跨池 id 冲突会让 findBe 命中错误条目（inspector 文不对题）——新池条目 id 一律加池前缀（mw-/db-），并依赖构建期检查拦截

## 5. 反馈闭环

先区分来源。配套技能的结果按 [配套结果回写](review-results.md) 合并，主工作台反馈按下列步骤处理。面向本地的重建统一运行 `node "$SKILL/scripts/review.mjs" "$DIR/spec.json" --build`，会依次校验、构建并内嵌截图及历史版本。

1. 打开当前 `preview.html`，点顶部「版本记录」查看相邻轮次变化。界面里的「改动前 / 改动后」仍指业务现状与提案。浏览器编辑、批注是本地草稿，导出反馈时仍沿用打开时的基线。
2. 复制或下载反馈，存入方案目录。`feedback-v2-xxxxxxxx.md` 来自第 2 版。多人反馈要分别保存，先按相同基线汇总，逐份用 `--dry-run` 核对，不要连续对已升版的文件套用旧补丁。
3. 用 `apply-feedback.mjs <反馈.md> <spec.json>` 应用 Edit。纯批注需要改方案时追加 `--next`，仅确认或讨论保持原版。新一轮口述改动先用 `apply-feedback.mjs --next <spec.json>`。脚本创建 `spec-vN.json`，并把 `spec.json` 推进到下一轮，在这份文件里一次落实所有意见。
4. 「必须改」全落实、「建议」不采纳要说明、「疑问」先回答。复查涉及的保留项、行为规则和验收结论。执行 `build`、`embed` 后实际打开当前页，核对版本记录和反馈下载名，确认未串用旧稿。用户确认方案后才开始实现。
5. 回看某版用 `build.mjs <dir>/spec-vN.json`，再对生成的 `preview-vN.html` 执行 `embed`。快照仅保存 spec，截图路径仍指向同目录素材。需要保留原画面时使用分版素材路径并保留当时内嵌后的离线页。
6. 用户要求恢复时，用 `apply-feedback.mjs --restore N <spec.json>` 将第 N 版内容写入新一轮。可先加 `--dry-run`。例如从 v4 恢复 v1 后得到 v5，v4 仍有快照。阶段、验证状态和证据随内容恢复，交付前必须重新核对其适用性。

## 6. 存档纪律

默认只生成产物和说明，**不自动 git 提交、tag 或 push**。只有用户对本次交付明确授权时才提交；方案大改版前需要 `archive/` 存档或 git tag（如 jt-integration-v1-20261112）时，也先取得对应授权，再记录已确认决策。
  - 复刻卡片网格必须 `repeat(3,minmax(0,1fr))`——`1fr` 的 min-content 被 nowrap 文本撑爆会溢出 frame 被裁（Atlassian 卡片曾超界 97-213px）
  - 缩放分母用实测 offsetWidth（transform:none 后测），禁用常量 DW——布局宽与缩放比必须同源
  - 单屏提取（pickScreenHtml）后才按 ratio 等比呈现；整份多屏 HTML 塞小图必然挤压截断
