---
name: design-change-review
description: 单一入口的方案确认工作台：先判断当前阶段和交付目标，按需组合意图复核、变更边界、行为评审、验收预演与返工复盘，再把页面改动前后、系统流程、数据库、中间件、后端和可选方案依据整合成一个单文件 HTML 评审原型，共用一套批注/编辑/反馈管线。适用于任何技术栈的方案确认、变更评审、联调验收演示；简单改字或纯代码实现按最小流程处理。
metadata:
  short-description: 单一入口方案确认工作台（自动组合意图/边界/行为/验收 + 复刻/流程图/全维度变更/批注反馈）
---

# design-change-review：单一入口方案确认工作台

用户只需要点名 `design-change-review`。主入口和五个配套技能在同一仓库，按当前交付目标读取 `skills/` 下需要的技能。不要让用户先选技能。

一次方案确认 → 一个自包含目录 → 一个可交互 HTML。业务方在页面上看懂“每个页面怎么变、系统怎么协作、表和中间件怎么改、哪些行为和验收条件已经确认”，直接批注、改结构，再把反馈交回 Agent。

**继续已有方案时先认当前版。** 同一目录只以 `spec.json` 为准，日常只交付 `preview.html`。`spec-vN.json` 和 `preview-vN.html` 是历史快照，`feedback-vN-*.md` 表示反馈基于第 N 版。不要按文件时间、文件名最大数字或技能发布版本猜当前版。用户只说“按刚才的意见改”时，由 Agent 管理轮次，不让用户手动报版本。

**已有工作台时先核对未合入的结果。** 运行 `node "$SKILL/scripts/review.mjs" .agents/jdr --status` 找到所属方案，再对它的 `spec.json` 运行 `--status --json`。单独与配套技能交互、收到其产物或有待处理结果时，按 [配套结果回写](references/review-results.md) 处理。已授权的改动按编号写回、验证并重建，不能只记录技能名。未落到页面、行为或验收的部分明确列出。只查本项目与用户提供的材料，不扫描历史会话。

适用于任何技术栈（Go/Java/Node/Python/…）——skill 只消费「变更描述 spec」，不关心项目的构建工具与框架。

## 0. 先路由，再动手

### 0.1 判阶段

先回答三件事：

1. 这是讨论/澄清、定位、规划、修改、发布，还是复盘？
2. 用户要的交付物是答案、代码改动、评审原型、上线结果，还是历史复盘报告？
3. 现有材料里还有什么事实没查（代码、旧模板、截图、已确认原型、接口文档）？

规则：

- 只是问可行性、原因、选型：先回答并给依据，不自动生成原型。
- 已有实现要局部修改且边界清楚：`change-boundary` 的最小流程即可，直接执行授权范围内的修改。
- 需求聊完、写代码前需要与业务方确认整体方案：进入本工作台 `stage: "prototype"` 流程。
- 大变更设计定稿、编码前，涉及并发、状态流转、权限或跨服务协议时，可以建议用独立的 `verify-earned-trust` 验证关键约束。只有明确点名或要求形式化验证、模型检查时才加载执行。沿用当前方案版本和 `BR-*`，把反例、验证范围与未验证项带回评审，详见[设计后验证](references/design-verification.md)。
- 实现后回顾：`stage: "done"`，保留同一份 spec 的编号与反馈格式。
- 联调/发布/验收：`acceptance-preview` 先写清“环境 + 角色 + 入口 + 动作 + 可核对结果”，再执行。
- 明确要求跨会话复盘和返工归因：才使用 `rework-miner`。

### 0.2 组合表

| 当下需要 | 选择 | 交给下一步的内容 |
|---|---|---|
| “优化一下”“调研模型”等存在两种不同的交付结果 | `intent-review` | 真实目标、对象、未确定的选择 |
| 修改已有功能、合并看板、落实批注、重排内容 | `change-boundary` | 先查现状，写清哪些要变、哪些保留、哪些不碰 |
| 交互和业务规则有条件分支 | `behavior-review` | 有编号的前置状态、动作、结果、异常及反例 |
| 联调、发布、验收、展示效果 | `acceptance-preview` | 真实入口、环境、角色、成功终点、证据和未验证项 |
| 明确要求跨会话复盘和返工归因 | `rework-miner` | 按授权时间范围复盘。普通需求和单次纠正不得触发历史扫描 |

按上表从上到下组合。后面的技能复用前面已经确认的事实、决定和案例编号，不重复问同一个问题。细则和边界用例见 `references/entry-routing.md`。

**不要误触发**：

- “把按钮文案从保存改为确定”是文案替换：只走 `change-boundary` 的最小流程，不启动 `behavior-review`。
- “新功能做好了看看上架前后效果”命中 `acceptance-preview`；如果“看看”确有交付结果歧义，可再加 `intent-review`。
- “汇总近三个月会话的返工归因”才选 `rework-miner`。
- “不要扫历史，只复盘这一次”明确否定历史扫描：只用核心最小流程处理当前上下文，不选 `rework-miner`。
- “按之前的批注改一下，这次不要读取历史会话”里的“历史会话”只是被否定的对象：只选 `change-boundary`，不选 `rework-miner`。
- “看看这个页面的历史会话列表为什么空白”里的“历史会话”是页面数据，不是跨会话复盘范围；“帮我复盘今天这一次导出失败的原因”只有单次复盘、没有跨会话范围——两者都不选 `rework-miner`。

### 0.3 发现并加载配套技能

不写死本机路径。先发现，再按需读取：

```bash
node "$SKILL/scripts/skills.mjs" --check
node "$SKILL/scripts/skills.mjs" --for "<当前任务的一句话>"
node "$SKILL/scripts/skills.mjs" --resolve change-boundary
```

优先读取 `$SKILL/skills/<名称>/SKILL.md`。旧目录布局与其他查找路径见[入口路由](references/entry-routing.md)。脚本只给候选和理由，最终判断以当前对话、代码、截图和已有产物为准。

读取纪律：

- `skills.mjs` 的输出里 `available` 只表示“能找到、frontmatter 已读”；`readEvidence.bodyRead: false` 表示正文尚未加载。不要把“可用”说成“已加载/已使用”。
- 只读被选中技能的 `SKILL.md` 和当前任务需要的引用文件；不无条件加载五个技能。实际读完后可在 `route.selected[].read` 记 `true`。
- 不递归调用本主入口；不把路由文档再当成一次新任务。
- 不在成品、spec 或预览里写相邻技能的绝对路径；`route.selected[].skill` 只记技能名和理由。
- 找不到配套技能时诚实说明“未找到 X，按最小降级继续”，使用 `references/entry-routing.md` 的降级行；不编造其流程、模板或输出格式。

### 0.4 合并提问与事实

- 同一组事实只查一次：代码现状、路由、接口、表结构、旧模板、截图、已确认原型。
- 同一组决定只问一次：用户已明确的目标、限制、顺序、阶段继续有效；新消息只替换它明确更改的部分。
- 多个技能问同一件事时，合并成一张卡，放在最相关的节点上，给出默认执行路径和后果；用户不回答不阻塞已授权部分。
- 能从代码/文档查到答案的问题不许再问用户；问的只能是“材料里确实没有、且两种答案走向不同实现”的决策点。
- 用户已经明确说过的目标、限制、范围和交付方式直接沿用，不再重复提问或复述；新消息只替换它明确更改的部分。
- 复用同一组编号：意图 `IT-*`、边界 `BD-*`、行为规则 `BR-*`、验收 `AC-*`；工作台、反馈和最终回复使用同一编号。
- 行为规则沿用 `behavior-review` 的 `BR-*`（含 `BR-UNK-*`）。已有业务规则 ID 原样保留，不重新编号；工作台 `behaviors[].id`、反馈、最终回复使用同一个 ID。

### 0.5 组合记录

在 spec 顶层写可选的 `route`，工作台顶部会显示本轮组合；旧 spec 没有该字段时不显示：

```json
"route": {
  "stage": "prototype",
  "selected": [
    { "skill": "intent-review", "reason": "压低卡片有两种交付结果", "read": true },
    { "skill": "change-boundary", "reason": "要保留策略和收费", "read": true }
  ],
  "skipped": [
    { "skill": "rework-miner", "reason": "普通需求，未要求跨会话复盘" }
  ]
}
```

只记技能名、理由、是否实际读取和阶段，不记本机路径。`skipped` 也写原因，尤其是 `rework-miner`，避免用户误以为已经翻过历史会话。

### 0.6 什么时候跳过重型流程

- 简单改字、改一个文案、单项咨询：最小流程，直接做；不生成四个依据 tab、不调用 `rework-miner`。
- 用户只要简短方案/结论：按他给的篇幅直接回答，不展开路由过程、技能说明或全套验证清单。
- 用户只要评审、不要实现：不写代码，不把“评审通过”当成实现授权。
- 用户只要回答可行性：先回答，不生成预览；需要时给一条最小验证路径。
- 普通需求、单次纠正、一次失败、用户说“不是/继续”：不触发历史扫描。`rework-miner` 必须同时满足“跨会话范围”和“复盘/返工/归因语义”；只有“历史会话”没有复盘语义、或只有“复盘这一次”没有跨会话范围，都不选。出现“不要读取历史/不要扫历史/只复盘这一次”等否定表达时一票否决，绝不读取历史会话。
- 已有未实施 prototype 覆盖同一路由：先并入旧 spec（version+1），不新开目录；`build.mjs` 的 R6 会阻断冲突。

## 1. 工作台能力

原有能力全部保留，并按需增加四类可选依据：

- **界面改动**：1:1 复刻 `htmlBefore/htmlAfter`，改动前后对照、可点变更标注、任意元素批注、演示模式。
- **流程变化**：`flows[]` 泳道，步骤与界面元素双向定位。
- **系统流程**：`sysflows[]` 必选 Archify 交互图（点节点批注）；Archify 不可用或逐条写明理由才降级泳道。
- **数据库变更**：逐表字段级 diff、SQL 类型、DDL、迁移与回滚徽章。
- **中间件变更**：决策块、出站/入站端点、后台任务、限流熔断、可观测。
- **后端变化**：模块与条目级前后对照。
- **可选方案依据**：
  - `intent[]` → 「需求意图」tab（来自 `intent-review`）
  - `boundary[]` → 「变更边界」tab（来自 `change-boundary`）
  - `behaviors[]` → 「行为规则」tab（来自 `behavior-review`，沿用 `BR-*`）
  - `acceptance[]` → 「验收预演」tab（来自 `acceptance-preview`）

没有内容的类别不出现 tab，不生成空白页；旧 spec 缺少这些字段时仍能构建、打开和回写。四类依据复用原有的 Edit、批注、导出和 `apply-feedback.mjs` 回写机制。

## 2. 脚本（scripts/）

| 脚本 | 作用 |
|---|---|
| `skills.mjs` | 优先发现内置五个技能的 `SKILL.md`，按任务信号给组合候选。`available` 表示找到了技能及头部信息 |
| `build.mjs` | 校验 spec → 生成单文件 `preview.html`（纯前端、离线可开）。校验含：跨池 id 唯一性、trigger/on.target/node 引用闭合、modified 条目上下文、复刻锚点 `data-replica-unit` 可解析、四类依据条目 id/状态、`uiRef` 指向——出错**阻断构建** |
| `embed.mjs` | 构建后处理：真机截图 base64 内嵌 + 复刻 HTML `</` 安全转义 + 哨兵校验（不内嵌不交付） |
| `apply-feedback.mjs` | 校验反馈后备份并升版。`--next` 支持纯批注或口述修改，`--restore N` 把旧方案内容恢复为新一版 |
| `versions.mjs` | 计算原始方案指纹、读取同目录快照、比较相邻轮次，供构建与回写共用 |
| `review.mjs` | 管理项目总览、当前轮次、配套结果合并、独立决策表和含历史的本地工作台 |
| `wrap-archify.mjs` | 给 Archify 渲染产物加「点选批注」外壳（与原型反馈同款分类/导出） |

## 3. 文档（references/）

| 文档 | 内容 |
|---|---|
| `entry-routing.md` | 处理组合任务或存在路由歧义时读取，包含阶段判断、技能发现、缺失处理和合并提问 |
| `workflow.md` | 进入原型制作或应用反馈时读取，包含现状盘点、复刻、标注、批注和验证清单 |
| `spec-format.md` | spec 完整字段（含扩展：复刻 HTML/sysflows/datachanges/middleware/data-replica-unit/四类依据） |
| `archify-integration.md` | Archify 集成：分工、命令、schema 要点、陷阱 |
| `runtime-notes.md` | runtime 架构笔记（渲染管线/关键函数/修改入口） |

## 4. 什么时候进入原型

- **先查存量，后开新档**：开新 `.agents/jdr/<日期>-<名称>/` 前，只检查各方案的当前 `spec.json`，排除 `archive/`、历史快照和 `stage=done`。若新变更触达的页面/路由已被未实施方案收录，按 §5.5 并入该方案，避免同一页面出现两份冲突计划。只有变更域无交集才新开目录。
- 用户说「出个方案确认页」「做成评审原型」「把方案整合到一个页面开会用」时
- 需求聊完、规划定稿后，**写代码之前**的确认阶段（`stage: "prototype"`）；实现后回顾用 `stage: "done"`
- 变更涉及多个维度：页面 + 系统协作 + 数据库 + 中间件 + 后端 + 行为/验收依据，需要一页全量呈现

## 5. 工作流（细节见 references/workflow.md）

### 5.1 现状盘点

- 运行真实应用（任何方式：make dev / docker compose / 本地服务），浏览器自动化逐路由截图，**变更发生在哪个 tab/视图就打开那个 tab 再截**
- 从源码盘点真实结构：路由数 / API 数 / 数据模型 / 数据库全量表清单，分区归组；页面树必须和源码结构对得上
- 需要路由时先运行 `skills.mjs --for`，只读选中的 `SKILL.md`；把确认后的目标、边界、规则、验收条件写进同一份 spec

### 5.2 写 spec

`<project>/.agents/jdr/<日期>-<名称>/spec.json`（产物资产跟项目走，`.agents` 是标准目录）。一棵合并树 + 扩展字段：

- `pages[].htmlBefore / htmlAfter / htmlCss`：**1:1 手写 HTML 复刻**替代抽象线框。变更元素只挂 `data-replica-unit="<spec节点id>"`——编号/颜色由 build.mjs 静态注入，**零手写编号**；说明放 `tipdot` 悬浮卡
- **现状真机截图必须入树**：每个被改动的页面，树内第一个子节点放 `{type:"image", src:"evidence/current-pages/<该页面该tab>.png"}`——evidence/ 目录里躺着不算，**挂进 spec 树才算**；截图必须是变更发生处的 tab 激活态（tab 精准原则，禁止拿相邻页面截图顶替）
- **改动页 ≥3 时补「0 改动」上下文页**：1-2 个相邻现状页（`change` 不写 + 树内截图），给评审「没改什么」的对照锚点
- `sysflows[]`：系统流程——**必选 Archify embed**（`archify render` → `wrap-archify.mjs` → `embedHtml` iframe，点节点批注）。这是格式红线 R8：有 Archify 可用（`archify doctor` 通过）时，sysflows 只允许 embedHtml 形态；纯 steps 泳道仅两种豁免：(a) 本机 Archify 不可用（build 降级放行但标注“未安装 Archify·泳道降级”）；(b) spec 里写明每条泳道不用 Archify 的理由。新增流程先用 `archify guide` 选类型（sequence/architecture/workflow…），渲染产物过 `archify check` 再 wrap
- `datachanges[]`：数据库变更——模块(库/域)→**逐表独立条目**→字段级 diff（`+ 新增/~ 修改附旧值/− 删除/· 不变` 全列出）、SQL 类型、迁移+回滚徽章；“不动”的表也显式列出
- `middleware[]`：中间件变更——决策块(kind=decision)/出站/入站端点/后台任务/限流熔断/可观测，参数+失败语义结构化
- `intent[]` / `boundary[]` / `behaviors[]` / `acceptance[]`：只写有实际内容的依据；字段见 `spec-format.md`。行为规则沿用 `BR-*`，已有业务规则 ID 原样保留；`acceptance[].status` 必须区分 `verified`（本轮真实执行并观察到）/ `planned`（计划验证）/ `blocked`（缺目标端、账号、发布环境等）
- `route`：记录本轮组合（技能名 + 理由 + 是否实际读取 + 跳过原因），不写本机路径
- 其余（pages/flows/backend/questions/changes）见 spec-format.md

### 5.3 构建与后处理

```bash
node "$SKILL/scripts/review.mjs" .agents/jdr/<dir>/spec.json --build
```

本地命令执行 build + embed，生成可在「版本记录」里切换只读快照的离线页。含历史全文，不能默认对外发送。单独构建摘要版用 `build.mjs` 再 `embed.mjs`。历史图片请使用分版路径。

build.mjs 格式红线（v1.8+，机器兜底）：R1 有 modified/removed 页但树内 0 截图 → 阻断；R2 改动页≥3 无 0 改动上下文页 → 警告；R3 页面级 modified 无 before/note → 警告；**R6 兄弟目录存在未实施 prototype spec 收录了相同路由 → 阻断**（跨 `.agents/jdr/*` 目录扫描；同目录 spec*.json 是版本历史不算冲突；确属独立方案加 `--no-lint-siblings` 豁免并说明理由）。embed.mjs：evidence 引用有遗漏 → 阻断退出（不再静默成功）。

### 5.4 交互验证（必须做，不许只看构建成功）

Playwright 真实点击验证（清单见 workflow.md）：徽标编号三方一致、详情小图单屏等比无截断、演示模式交互链、Archify 点选批注、CSS 隔离；新增依据 tab 只出现有内容的类别，旧 spec 不出现空白 tab；四类条目可批注、可编辑、可导出、可回写；`BR-*` 规则可通过 `uiRef` 定位界面节点。

### 5.5 交给用户 → 等反馈 → 应用反馈

先核对当前 `spec.json` 和反馈基线。配套技能产物用 `review.mjs --merge`，按[回写说明](references/review-results.md)合入。主工作台反馈原样保存，沿用下载文件名或 `feedback-v<N>.md`，同名不同内容另存。每轮只选一条命令，`DIR` 是当前评审目录。

```bash
# 页面 Edit，有结构修改（含同时有批注）
node "$SKILL/scripts/apply-feedback.mjs" "$FEEDBACK" "$DIR/spec.json"
# 纯批注，需要改方案
node "$SKILL/scripts/apply-feedback.mjs" "$FEEDBACK" "$DIR/spec.json" --next
# 新一轮口述修改，没有反馈文件
node "$SKILL/scripts/apply-feedback.mjs" --next "$DIR/spec.json"
# 用户明确要求恢复第 1 版，保留中间所有版本
node "$SKILL/scripts/apply-feedback.mjs" --restore 1 "$DIR/spec.json"
```

只查看、回答疑问、确认、重新构建都不升版。脚本已升版后，在同一 `spec.json` 落实本轮全部剩余修改，不重复加一。过期或同号内容不一致时，先比较原快照和当前版，保留已确认决定，逐项合并仍适用的意见，禁止改补丁基线强行套用。没有存档时明说缺失，不能凭空补历史。

重新 build + embed 后，打开「版本记录」核对轮次与变动。交付时只给当前入口，简述本轮改动。恢复旧版或改动交互时重新核对相关 `BR-*` / `AC-*` 和截图，旧证据不能当成本轮实测。原型确认前不写实现代码。

## 6. 硬性约束

- **中间件最小化**：默认不引入新中间件（Kafka/Redis 等）。能复用现有机制就不新增（回调+轮询兜底）。用户明确要求才引入，且必须给选型对比并标注“用户要求引入”
- **数据库变更先盘点后变更**：datachanges 只允许真实存在的表（表名/字段以代码盘点为准），逐表标注 新增/修改/停用/不动；“不动”也列出（防遗漏），禁止拍脑袋
- **单文件离线**：截图/Archify 产物必须内嵌，禁止运行时外链
- **嵌套转义**：HTML 进 spec JSON 时 `</` 必须转义——一律走 `embed.mjs`，不要手拼
- **编号单一事实源**：复刻徽标编号由 build 时计算注入，spec/HTML 里禁止手写编号；新池条目 id 加池前缀（mw-/db-/it-/bd-/br-/ac-）防跨池冲突；已有 `BR-*` 业务规则 ID 不改号
- **证据分级**：`verified` 只用于本轮真实执行并观察到结果的项目；构建成功、局部 200、演示页通过都不能替代目标端/真实账号/发布环境验证
- **授权边界**：默认不自动 commit/tag/push，不重置、不切分支、不覆盖并行工作，不扫描历史会话，不对外发送/发布。只有用户对相应动作明确授权时才执行；没有授权就只生成产物和说明

## 7. 交付时说明

回复的长度和内容按用户目标决定，不按流程模板决定：

- **普通问答、简短方案、单点修改**：直接给结论或改动。默认不汇报“组合了哪些技能/跳过了哪些/是否扫历史/旧版是否兼容”，也不重复用户已经明确说过的内容。
- **交付评审工作台、需要对方继续评审，或用户主动问起时**：再说明本轮组合与跳过、是否触发历史扫描、改动文件、样例路径、已验证/计划验证/未验证项，以及旧 spec/旧反馈格式是否兼容。
- 只有实际做了的验证才写成已验证；没做的目标端、真实账号、发布环境验证单独列出，不硬凑“全部通过”的格式。
- 用户只要一两句话时，就给一两句话；需要细节时再展开，不把内部路由过程当成交付物。
