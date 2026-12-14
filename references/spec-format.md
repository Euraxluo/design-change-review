# spec 格式

spec 是一个 JSON 对象。只有 `title` 加上 `pages` / `flows` / `backend` 至少其中一项是必需的，其余字段都可选。

### questions[] 扩展字段（v1.7 · Agent 预填判定）

Agent 能基于文档/代码证据自答的问题，不要空着等用户——预填判定并给出依据：

~~~jsonc
{
  "id": "q-x", "q": "问题",
  "options": ["A", "B", "先按 A 实现·答案后到再切"],
  "agentAnswer": "选③（实质=A）: 一句话结论",          // 🤖 Agent 判定行
  "default": "先按 A 实现·答案后到再切",               // 默认执行路径（无需操作即按此实现）
  "agentReason": "证据: 文档 3.3 明确…；实现: …"        // 依据行（写证据出处，不写猜测）
}
~~~

- 用户未点选时展示判定卡（绿框）；点选项=确认或否决（覆盖默认）；写文字=补充
- 原则：**能从已有材料推出答案的问题不许问用户**——问的只能是"材料里确实没有、且两种答案走向不同实现"的决策点，且必须附带不阻塞的默认执行路径
- 导出反馈时判定与用户选择一并进入「对 Agent 问题的回答」

~~~jsonc
{
  "title": "任务管理：用标签替代分类",      // 预览标题
  "summary": "一两段话说明这次改动",        // 画布左侧「这次改什么」，可换行
  "stage": "prototype",                     // prototype（未实现）| implementing | done（实现后回顾）
  "version": 1,                             // 方案轮次，正整数，省略按 1。一次回写只升一版
  "changes": [                              // 变更要点（写进反馈，供 Agent 对照）
    { "area": "frontend", "change": "added", "text": "新增标签管理页" }
  ],                                        // area: frontend | backend | data | api | flow | other；也可以直接写字符串
  "questions": [                            // 需要用户拍板的问题
    { "id": "q-color", "q": "标签要支持颜色吗？", "options": ["需要", "不需要"] }
  ],
  "pages": [ Page ],
  "flows": [ Flow ],
  "backend": [ Module ]
}
~~~

## 改动标注（所有层级通用）

页面、节点、流程、步骤、后端模块和条目都可以带这些字段：

| 字段 | 含义 |
|---|---|
| `change` | `added` / `removed` / `modified`，不写就是不变 |
| `before` | 只在 modified 时使用：被修改字段的**旧值**，例如 `{"label": "添加", "fn": null}`。`null` 表示改动前没有这个字段 |
| `movedTo` | 写在旧位置节点上（`change: "removed"`），指向新位置节点的 id |
| `movedFrom` | 写在新位置节点上（`change: "added"`），指向旧位置节点的 id |
| `note` | 一句话说明为什么改，会显示在元素下方（左侧显示删除的说明，右侧显示新增和修改的说明） |

渲染规则：左侧"改动前"隐藏 added 节点，并对 modified 节点套用 before；右侧"改动后"隐藏 removed 节点。颜色：左侧红色实线 = 删除/移出，红色虚线 = 修改前；右侧绿色实线 = 新增/移入，绿色虚线 = 修改后。

父节点被删除或新增时，子节点**不要**再逐个标注：预览只给最外层改动的模块画框编号（黄 = 修改，绿 = 新增，红 = 删除），里面的内容在点开详情后展示。

预览里的「改动单元」= 整页新增/删除的页面，或祖先都没改动的、最外层的改动节点。每个单元在画布上有一个编号，在左侧清单里有一条。

## Page

~~~jsonc
{
  "id": "inbox", "name": "工单工作台 · 打开一张工单", "route": "/tickets/:id",
  "width": 1440,             // 画布上这一屏的宽度（像素），默认 1280
  "change": "modified", "note": "...",
  "root": Node,              // 一般是 { "id": "...", "type": "page", "children": [...] }
  "overlays": [ Node ]       // 弹窗 / 抽屉 / 下拉菜单 / 气泡，各自用 trigger 指向打开它的元素 id
}
~~~

**一个 page = 用户看到的一整屏**（例如「侧栏 + 主面板」），按真实布局画：`root.layout: "row"`，侧栏 `w: "1/4"`。不同路由或模式才拆成不同的 page。

整页新增：`change: "added"`，左侧显示"改动前不存在"。整页删除：`change: "removed"`，右侧显示"将被删除"。

## Node（线框元素）

| 字段 | 说明 |
|---|---|
| `id` | 稳定、有语义、整个 spec 内唯一 |
| `type` | 见下表 |
| `label` | 显示的文字：按钮文字、标题、字段名、容器标题（用界面上真实的名字） |
| `component` | 代码里对应的组件 / 文件，如 `"<TicketQueue> TicketQueue.vue"`。顶层区域都要写，用户靠它把框和真实模块对上 |
| `text` | 输入框的占位文字或示例值；其他类型显示为灰色说明 |
| `fn` | 函数/行为/接口占位：`onClick → openEditor()`、`GET /api/tags` |
| `children` | 子节点（容器类型） |
| `layout` | `col`（纵向）/ `row`（横向）/ `grid`（配合 `cols`） |
| `w` | 宽度：`"1/4"` `"1/3"` `"1/2"` `"2/3"` `"3/4"` `"full"`，或 flex 权重数字 |
| `variant` | 按钮类：`primary` / `secondary` / `danger` / `ghost` / `icon` |
| `items` | nav / tabs / list / select / radio / menu 的条目。条目可以是字符串，也可以是 `{"label": "...", "change": "added"}` |
| `columns` | table 的列，格式同 items（适合表达"新增一列、删掉一列"） |
| `rows` | table 的占位行数，默认 2 |
| `lines` | text 的灰色占位行数 |
| `trigger` | overlay 节点：打开它的按钮 / 链接 id；多个按钮打开同一个弹层时写成数组，如 `["ai-edit", "reply-polish"]`。画布上会从每个按钮画一条弯曲连线到弹层 |

**type 取值**

- 容器：`page` `section` `row` `col` `grid` `card` `form` `list` `item` `nav` `tabs` `header` `footer` `sidebar` `toolbar` `panel` `group`（`row` `nav` `toolbar` `header` `footer` `item` 默认横向排列）
- 浮层（放在 `overlays` 里）：`modal` `drawer` `menu`（下拉菜单/二级菜单）`popover`
- 控件：`button` `link` `input` `textarea` `select` `checkbox` `radio` `toggle` `upload`
- 展示：`heading` `text` `image` `table` `chart` `stat` `badge` `tag` `icon` `divider`
- `placeholder`：带斜纹的虚线框。只用于「这里将来会有内容」之类的占位；**没改动的模块不要用它**，画成真实模块、不展开 children 即可（显示「内容不变，未展开」）

## 交互（on / hidden / states）

让「▶ 演示」模式能真的点，也让画布能画出连线和单独面板。

| 字段 | 说明 |
|---|---|
| `on` | 点击这个元素后发生什么，数组：`[{ "action": "...", "target": "id", "state": "..." }]`，可以写多条（依次执行） |
| `hidden` | `true` = 默认不显示。被 toggle / show 指向时，画布上画成旁边的单独面板并连线，原位置留「在这里展开」的槽位；没人指向时表示「按条件出现」，演示模式左侧可以手动打开 |
| `states` | 这个元素的其他样子：`{ "状态名": { 要覆盖的字段 } }`，如 `{ "open": { "label": "▾ 已结束 57" } }` |
| `state` | 当前状态名（不写 = 默认样子） |

action：

| action | 效果 | target |
|---|---|---|
| `open` | 打开弹层（modal 居中变暗、drawer 右侧滑出、menu / popover 贴着按钮）；target 是普通元素时等于 show | 必填 |
| `close` | 关闭弹层 | 可省略，默认关闭自己所在的弹层 |
| `navigate` | 跳到另一个 page | page id |
| `toggle` | 展开 / 收起（hidden 元素或弹层） | 必填 |
| `show` / `hide` | 显示 / 隐藏 | 必填 |
| `state` | 切换状态；写了 state 就切到它，没写就在几个状态间轮换 | 可省略，默认自己 |
| `back` | 关闭最上层弹层，或回到上一屏 | — |

弹层上的 `trigger` 等价于触发按钮上的 `{ "action": "open" }`，两种写一种就行。

```jsonc
{ "id": "g-worker", "type": "button", "label": "✓ worker · 46 秒", "on": [{ "action": "toggle", "target": "td-node" }] },
{ "id": "td-node", "type": "section", "label": "这个 agent 说了什么", "hidden": true, "children": [ ... ] },
{ "id": "ac-btn", "type": "button", "label": "验收通过",
  "states": { "done": { "label": "已验收", "variant": "ghost" } },
  "on": [{ "action": "state", "target": "ac-btn", "state": "done" }] }
```

## Flow

~~~jsonc
{
  "id": "flow-create", "name": "创建任务", "change": "modified",
  "steps": [
    { "id": "c1", "actor": "user", "text": "点击「新建任务」", "node": "btn-new" },
    { "id": "c2", "actor": "frontend", "text": "展开新建卡片", "fn": "openCreate()", "change": "added" },
    { "id": "c4", "actor": "frontend", "text": "提交表单", "fn": "POST /api/tasks {title, tags}",
      "change": "modified", "before": { "fn": "POST /api/tasks {title, categoryId}" } },
    { "id": "c9", "actor": "backend", "kind": "decision", "text": "标签存在吗？不存在则创建" }
  ]
}
~~~

`actor` 决定步骤落在哪条泳道：`user` `frontend` `backend` `db` `external` `system`（写别的值会作为自定义泳道）。`kind`：`decision`（判断/分支）或 `note`（备注）。`node` 写这一步发生在哪个界面元素上（元素 id，或 id 数组）：改动详情会把它列进「相关交互」，流程页可一键定位回画布。`page` 关联整个页面 id（没有具体元素时用）。步骤的顺序就是数组顺序；移动步骤同样用 removed + movedTo / added + movedFrom。

## Module（后端）

~~~jsonc
{
  "id": "m-tag", "name": "TagService", "kind": "service", "change": "added", "note": "...",
  "items": [
    { "id": "tag-ensure", "kind": "function", "name": "ensure(names: string[]): Tag[]", "note": "..." },
    { "id": "api-list", "kind": "api", "name": "GET /api/tasks", "note": "新增 tags 参数",
      "change": "modified", "before": { "note": "categoryId 参数" } }
  ]
}
~~~

模块 `kind`：module service controller api model table store component job config other
条目 `kind`：api function method model field table column job event config state other

## 反馈格式（用户复制回来的 Markdown）

~~~markdown
# 原型反馈：<title>
> 基于方案 v1（原型阶段 · 尚未实现）· 导出于 … · 批注 2 条 · 方案修改 3 处
**✅ 用户已确认方案**                       ← 只在用户点了确认时出现
## 整体意见                                 ← 风格标签 / 意见 / 风格参考
## 对 Agent 问题的回答
## 批注                                     ← 1. **[必须改][交互方式]** 页面「任务列表」› 改动后 › … #btn-new
## 用户直接对方案做的修改（按操作顺序）       ← 每条一句话，说明意图
## 给 Agent 的处理说明
<details><summary>jdr-patch（相对 v1 的结构修改，N 条）</summary>
```json
{"format":"jdr-patch@1","base":1,"ops":[ … ]}
```
</details>
<details><summary>revisedSpec（备用：完整方案）</summary> …   ← 只在用户勾选时出现
~~~

### jdr-patch@1

`base` 是评审所依据的 `spec.json` 轮次。新预览在补丁里附 `baseHash`，完整方案里附 `basedOnVersion` 和 `basedOnHash`。指纹取自注入标注和截图前的 spec，按对象键排序后序列化计算 SHA-256，保留数组顺序。只调整 JSON 缩进或对象键顺序不影响指纹。外部图片内容不参与计算。

回写会核对反馈头、补丁和完整方案提供的基线，版本或指纹不符时停止。旧反馈有版本无指纹时只校验版本并提示人工核对。纯批注也会导出 `ops: []`，用于校验基线，默认不写文件。`--next` 可在落实批注前主动备份升版。节点按 `id` 定位，`parent` 为 `"#spec"` 表示 spec 本身。

| op | 字段 | 含义 |
|---|---|---|
| `del` | `id` | 删掉这个节点（连同子节点） |
| `move` | `id` `parent` `key` | 挪到另一个容器（key：pages / flows / backend / root / overlays / children / steps / items） |
| `add` | `parent` `key` `node` | 新增节点，`node` 是带子节点的完整内容 |
| `set` | `id` `set` `unset` | 改这个节点自己的字段（不含子节点），`unset` 是要删掉的字段名 |
| `order` | `parent` `key` `ids` | 这个容器里子节点的最终顺序 |
| `top` | `set` `unset` | 改 spec 顶层字段（title、summary…） |

`scripts/apply-feedback.mjs` 按 del → move → add → set → order → top 的顺序应用。补丁和「完整方案」应用后的结果完全一致（端到端测试里有校验）。

---

# 本 skill 扩展字段（design-change-review）

## pages[]
- `htmlBefore` / `htmlAfter`：1:1 手写复刻 HTML（替代抽象线框渲染）。变更元素挂 `data-replica-unit="<spec节点id>"`（编号/颜色 build 注入）；说明用 `.tipdot>.tipcard` 悬浮卡；联动元素挂 `data-kind="node" data-id="<spec节点id>"`。含 `</` 的内容写 spec 时先哨兵转义由 embed.mjs 校验。
- `htmlCss`：复刻配套样式，随复刻一起注入容器。
- 无 htmlBefore/htmlAfter 的页退回上游线框渲染；image 节点 `src: "evidence/<area>/xx.png"` 相对 docs/plans，build 后 embed.mjs 内嵌 base64。

## sysflows[]（系统流程 tab）
- **必选** `embedHtml`（R8）：`archify guide <场景>` 选类型 → 写 input.json → `archify render <type> in.json out.html` → `archify check out.html` → `node $SKILL/scripts/wrap-archify.mjs out.html wrapped.html` → 读入为 embedHtml 字符串（含 `</` 走哨兵转义）。点节点批注与原型反馈管线共用
- 降级 `steps[]` 泳道（仅 Archify 不可用或逐条写明理由）：actor 用系统名（用户/本平台/JT 授权服务器/资源服务器…），`kind:"note"` 或 text 以 `——` 开头作为阶段分隔标题；spec 顶层加 note 说明降级原因

## datachanges[]（数据库变更 tab）
模块：`{ id, name, change, note, items: [{ id, table, change, columns: [{name, type, change, note}], indexes, note }] }`，columns.change: added/modified/removed 渲染 +/~/−(删除线)。

## middleware[]（中间件变更 tab）
模块：`{ id, name, change, note, items: [{ id, name, kind: topic|cache|egress|job, change, config, note }] }`。

## overlay 复刻（htmlOverlay）

modal/drawer/popover/menu 节点可带 `htmlOverlay`：该浮层的复刻 HTML。演示模式点开浮层时
优先渲染它（复刻视觉 + 真实交互），无则回落抽象线框。样式沿用所属页面的 `htmlCss`；
浮层内控件可挂 `data-kind="node" data-id` 继续触发原型交互链。

## 复刻变更标注（data-replica-unit）

- 复刻 HTML 里变更元素挂 `data-replica-unit="<spec 节点 id>"`（节点本身或其最外层变更祖先的 id 均可，build 会用 unitOf 换算）
- build.mjs 静态注入 `data-unit-n`（真实编号）+ `data-unit-chg`（颜色）+ `data-unit-chg-zh`（中文类型：修改/新增/删除）——徽标用 CSS 伪元素渲染，零 DOM 注入
- **禁止**在 HTML 里手写编号（data-n）或变更色 class——spec 变更后 rebuild 自动重排，手写必漂移
- before 侧也要给对应现状元素挂锚点（详情面板"改动前"小图的高亮定位依赖它）
- 绑定错误会在构建时报 `data-unit-miss`（阻断）

## datachanges 完整字段

模块级（datachanges[] 元素）：
- `id` / `name` / `note`：模块=库或域（如「Gateway GORM 库(49 张·逐表)」），note 写引擎与迁移链说明
- `change`：模块整体标记（通常 unchanged，变更在表级）
- `items[]`：**逐表条目**（一张表=一个条目，有自己的 id，可独立批注）

表级（items[] 元素）：
- `table` / `id`（池前缀 db-）/ `owner`（模型文件路径）/ `change`：added/modified/removed/unchanged
- `columns[]`：**字段级 diff**，每列 `{name, type, change, note}`：
  - change: `added`（绿）/ `modified`（黄，配 `before` 旧值）/ `removed`（红删除线）/ `unchanged`（·灰点）
  - **修改表的 after 侧把全部列出**（不变列也给 ·），before 侧为现状全列
  - type 用 SQL 类型（BIGINT/TIMESTAMPTZ/TEXT/BOOLEAN·def=…）
- **语义变化**（列没动、行为变）：columns 里放一条 `{name:"▸ 表语义", before, note}`——渲染为卡头黄条「旧→新」行为对比行
- `ddl`：可执行 DDL 文本（新表给完整 CREATE TABLE）
- `migration` / `rollback`：迁移方式与回滚方式徽章文本（如「无 DDL(代码层停用)」「AutoMigrate+投影列」「恢复代码即可·数据未动」）
- `indexes[]`：索引变更
- `note`：变更摘要（显示在卡头）
- 不动的表也要列（change=unchanged + 一句用途），防遗漏

## middleware 完整字段

模块级：`id` / `name` / `note`（净变更摘要行）/ `change`

`kind` 合法值（渲染标签）：
| kind | 标签 | 用途 |
|---|---|---|
| `decision` | 决策 | 决策记录块（不引入 Kafka/Redis 等）——渲染为不可漏的蓝框说明卡，note 按「·」分段、含「xx:」前缀的段自动变 label:value 行 |
| `mw` | 中间件 | 通用模块 |
| `topic`/`cache` | Topic/缓存 | 引入时用（需用户确认+选型对比） |
| `egress`/`ingress` | 出站/入站端点 | HTTP 端点：config 写 timeout/retry/幂等，note 写失败语义 |
| `job` | 定时任务 | config 写间隔/并发防护，note 写失败→退避→升级与读写的表 |
| `ratelimit`/`circuit` | 限流/熔断 | config 写阈值，note 写依据数字 |
| `metrics`/`alert`/`trace` | 指标/告警/追踪 | 挂现有可观测基建 |

- 条目 `{id(池前缀 mw-), name, kind, change, config, note}`：config 一行参数（渲染为参数行），note 失败语义/依据（渲染为说明行），均可批注
- 决策块条目 note 的写法示例：`依据: QPS<1/s·替代机制: 回调+轮询·重评条件: SLA<10s`

## sysflows 泳道步骤字段

- `steps[]`: `{id, actor, text, kind?, fn?, note?, page?}`——actor 决定泳道；kind=decision 渲染 ◇；fn 显示 ƒ 接口；page/page 关联可「在界面上定位」
- 分组分隔：`{kind:"note", text:"—— 阶段名"}` 或 text 以「——」开头

## on / trigger 语义（易错）

- `on: [{ action, target, state? }]` 挂在**触发者节点**上；`target` 必须是：
  - `open/toggle/show` → **overlays 池成员**（`pages[].overlays[]` 里的 modal/drawer/popover/menu），不是 root.children 里的普通节点
  - `navigate` → 页面 id
- `trigger` 字段是**触发元素 id**（连线用），不是说明文字；说明写 `note`
- 复刻 HTML 里的可点元素要挂 `data-kind="node" data-id="<spec节点id>"`，演示模式才会走 runIA

## 方案依据：intent / boundary / behaviors / acceptance（v1.8+，全部可选）

这四个池只有「存在且非空」时才出现对应 tab；缺省时旧 spec 不产生空白 tab。条目都按 `id` 参与批注、jdr-patch 和 `apply-feedback.mjs` 回写，id 在整个 spec 内唯一。

### intent[]（需求意图）

```jsonc
{
  "id": "IT-01",
  "q": "“压低卡片”要做到哪一步？",
  "options": ["压缩间距，保留全部入口", "折叠信息到二级面板"],
  "chosen": "压缩间距，保留全部入口",
  "default": "先按压缩间距实现",       // 用户不回答时的非阻塞默认
  "evidence": "用户明确保留策略和收费",
  "impact": "选二级面板会多一次点击",
  "status": "confirmed"                // confirmed | open
}
```

`options` 是候选交付结果，不是普通 UI 选项。工作台在编辑模式可点选项切换 `chosen`；批注按 `IT-*` 编号回写。

### boundary[]（变更边界）

```jsonc
{
  "id": "BD-01",
  "area": "导航卡片",
  "change": "压缩间距，策略两种选项/收费/时长保持可见", // 自由文本，不是 added/removed/modified 枚举
  "keep": "策略展示、收费、时长、开始导航",
  "avoid": "不改计价规则、不折叠收费",
  "verify": "改完从路线规划页核对策略/收费/时长仍可见"
}
```

**`boundary[].change` 是业务自由文本**，build 不按 UI change 枚举校验，`stripSpec` 也不会把内容为 `unchanged` 的自由文本删掉；补丁回写按普通字符串字段处理。

### behaviors[]（行为规则）

```jsonc
{
  "id": "BR-01",                       // 沿用 behavior-review 的 BR-* / BR-UNK-*，已有业务规则 ID 原样保留
  "title": "已有路线时添加途经点",
  "precondition": "已有路线，3 个站点（含 1 个途经点）",
  "action": "点左侧「＋ 添加途经点」",
  "result": "新增待填写行；原路线和已有站点仍在",
  "exception": "达到上限时按钮禁用；空白点不算路",
  "counterexample": "点加号后旧线消失",
  "evidence": "本机 preview 点按验证",
  "uiRef": "wp-add",                   // 可选：指向界面节点 id，工作台提供「在界面上定位」
  "status": "verified"                 // verified | planned | unverified
}
```

`uiRef` 必须指向真实存在的节点 id；build 会做悬空引用检查。`verified` 只用于本轮真实执行并观察到结果的项目。

### acceptance[]（验收预演）

```jsonc
{
  "id": "AC-01",
  "environment": "本机 Chromium · 离线 preview.html",
  "role": "路线规划调度员",
  "entry": "路线规划页 → 右侧导航卡片",
  "action": "对比改动前后",
  "expected": "策略两种选项、收费、时长仍在首屏",
  "evidence": "preview 改动前/后复刻对照",
  "status": "verified",                // verified | planned | blocked
  "note": "只验证本机复刻夹具，不代表生产真机截图或目标端实测"
}
```

`verified` = 本轮真实执行并观察到；`planned` = 计划验证；`blocked` = 缺目标端、账号、发布环境等条件。反馈导出保持这些状态，不把计划验证改写成已验证。

### route（组合记录，可选）

```jsonc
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

只记技能名、理由、是否实际读取和阶段，不写本机路径。工作台顶部显示本轮组合；旧 spec 没有该字段时不显示。
