# Changelog

本项目的显著变更记录。格式遵循 [Keep a Changelog](https://keepachangelog.com/)，版本遵循 [SemVer](https://semver.org/)。

## [1.8.0] - 2026-12-14

**更新摘要**　主入口和五个配套技能现在随同一仓库安装。每份方案都有一个当前入口。评审人可以回看旧版、返回草稿继续修改，也可以从条目编号追溯单独讨论过的结论。维护者可以在项目总览中查看哪些预览需要重建、哪些配套结果还没合入。

**升级说明**　沿用原有 `spec.json` 与 `spec-vN.json`，执行 `node scripts/review.mjs <方案目录>/spec.json --build` 重建本地工作台即可查看历史。旧反馈缺少内容指纹时，脚本会提示人工核对所属方案。需要分享当前版时，请参考 [README 的版本管理说明](README.md#版本管理)，避免带出历史正文。

### 新增
- `review.mjs` 统一查看项目总览、当前版与待处理结果，生成可直接切换历史快照的本地工作台。支持按编号合入四个配套技能的结论，以及从当前方案生成和回收独立行为决策表
- `apply-feedback.mjs` 支持口述改版、纯批注和恢复旧版。补丁与完整反馈都校验基线，新反馈携带方案指纹，禁止覆盖已有快照
- `scripts/skills.mjs` 优先使用 `skills/` 内置的 `intent-review`、`change-boundary`、`behavior-review`、`acceptance-preview` 和 `rework-miner`，兼容旧的同级安装方式。
- [大变更设计验证](references/design-verification.md) 说明如何在设计定稿后交给独立项目 `verify-earned-trust` 检查，如何把反例和待验收项带回工作台。
- 工作台四类可选依据 tab：`intent[]` 需求意图、`boundary[]` 变更边界、`behaviors[]` 行为规则、`acceptance[]` 验收预演；只有有内容才出现，旧 spec 无空白页
- 行为规则沿用 `behavior-review` 的 `BR-*` / `BR-UNK-*`，已有业务规则 ID 原样保留；`uiRef` 可定位界面节点
- 依据条目复用批注、编辑、反馈导出和 `apply-feedback.mjs` 回写；jdr-patch 支持四个顶层池
- 演示模式复刻页应用 hidden 状态：`show/toggle` 后新增行会真正出现，旧线等未隐藏元素保持可见

### 修复
- 历史快照不再占用进行中的页面路由。历史预览独立命名，回看时不会覆盖当前页或未导出的草稿
- `boundary[].change` 明确为业务自由文本，build 不再按 UI change 枚举拒绝；`stripSpec` 不把内容为 `unchanged` 的自由文本删除
- 路由历史条件收紧：必须同时有跨会话范围和复盘/归因语义；出现“不要读取历史/不要扫历史/只复盘这一次”等否定表达时一票否决
- 简单文案替换（如“保存改为确定”）不自动触发 `behavior-review`
- 交付篇幅按用户目标：普通问答/简短方案不汇报技能组合、跳过项、历史扫描和旧版兼容；只有工作台交付或用户问起时才说明
- `SKILL.md` 与 `workflow.md` 的 git 提交/tag 规则限定为“用户明确授权时执行”，默认不自动提交/推送/打 tag

### 验证
- `node scripts/test-routing.mjs` 覆盖 26 条任务路由。`node scripts/test-versions.mjs` 覆盖跨轮回写、快照、结果合并、冲突和目录总览。
- [路线规划示例](examples/route-review/README.md) 涵盖四类评审内容、批注、编辑、演示、导出和 `apply-feedback` 回写。微信目标端保留为未验证。


## 主线开发记录（2026-11-16，按提交说明）

- 1.7.0 支持预填问题判定、依据和默认选择。
- 1.6.0 增加系统流程的 Archify 检查，并修复多个系统图挤压显示。
- 1.5.0 支持只有复刻 HTML 的弹层在画布显示骨架和演示入口。
- 1.4.0 增加跨目录检查，避免未实施方案同时改动同一路由。
- 1.3.0 增加现状截图、上下文页与修改说明检查。

## [1.2.1] - 2026-11-18（修复记录）

### 修复
- `wrap-archify.mjs`：Archify 连线约 2px，点不中。包装时按 `g[data-edge-id]` 给每条连线补一条透明热区；水平箭头拉成 14px 高的细带。点击记为「连线「消息名」」，嵌入评审页后走外层批注。正则用字符组而不是 `\s`，避免模板字符串把转义吃掉。

## [1.2.0] - 2026-11-14

### 新增
- `extract-gorm.mjs`：Go GORM struct → datachanges columns 半自动盘点（PK/UQ/IDX/default 标注、Go→SQL 类型映射、缩写词 snake_case 正确处理）
- 演示模式浮层复刻化：modal/drawer/popover/menu 节点支持 `htmlOverlay` 字段，演示时以真实 UI 渲染（复用页面 htmlCss），无则回落抽象线框
- 反馈批注正文支持行内 Markdown（`code` **粗体** *斜体*），渲染时先转义防注入
- `build.mjs --doctor`：环境自检（Node 版本/资产完整/示例可构建/Archify 可选探测），对齐 archify doctor 体验
- 开箱示例 `examples/demo-review/`：绿地场景完整 spec（复刻页+泳道+2 表 diff+决策块+3 API+2 待确认问题）+ 产物 + README，含可点击的复刻抽屉演示链路
- CI 新增 runtime-smoke job（构建示例 → chromium 打开 → 7 tab 文本断言 + 0 pageerror）

### 修复
- apply-feedback：`del` 未命中目标不再静默，汇总报告"未命中"清单
- spec-format 文档补充 on/trigger 语义（trigger 是触发元素 id 不是说明文字；open 目标必须是 overlays 池成员）

## [1.0.1] - 2026-11-14

### 修复（Archify 系统流程集成）
- 嵌入模式批注统一：壳内不再有独立批注侧栏，点节点 postMessage → 外层标准批注面板（单 UI 单管线），独立打开时回落本地批注
- 图内批注直通统一反馈管线（kind=archify，反馈 tab 汇总 / sysflow 卡头徽标 / jump 联动）
- 泳道/boundary 大框批注锚文本聚合（此前显示空白 "SVG 元素"）
- 嵌入时隐藏 Archify 冗余头部（toolbar/标题），SVG 画布上移约 100px
- sysflow tab 弹性满视口布局（iframe 占视口 76%，替代固定 78vh），去掉误留的「列表」按钮、`#main` padding 归零
- 修复 wrap-archify.mjs 模板字面量转义（\s / \n 被吃导致壳 SyntaxError）

### 工程化
- 新增 CONTRIBUTING / SECURITY / Issue 模板 ×2 / PR 模板 / .gitignore
- CI 拆分为 lint / structure / build-smoke / wrap-smoke 四个 job，含结构完整性与产物残留检查

## [1.0.0] - 2026-11-13

首个独立版本（与历史分叉上游终止同步，自有路线）。

### 核心能力
- 单文件 HTML 评审原型：界面改动（1:1 复刻+变更徽标）/ 流程变化 / 系统流程 / 数据库变更 / 中间件变更 / 后端变化 / 反馈 七 tab
- 复刻标注体系：`data-replica-unit` 锚点 + build 期静态注入编号/颜色/中文类型徽标（单一事实源，零手写编号）
- 改动单元详情：前后复刻小图对照，单屏提取（pickScreenHtml）+ 实测宽等比缩放（fitbox），零横向溢出/零纵向截断
- 任意元素点击自动注册批注；@scope(.replica-scope) 复刻样式隔离
- 演示模式：复刻页以真实 UI 演示原型交互（open/close/navigate/state/back）
- Archify 集成：系统流程 tab 嵌入交互图 + wrap-archify.mjs 点选批注外壳（泳道大框聚合标注）
- 数据库变更：逐表独立条目 + 字段级 diff（+/~/−/·）+ SQL 类型 + 迁移/回滚徽章
- 中间件变更：决策块（量化依据）+ 端点失败语义 + 任务/限流/熔断/可观测
- 反馈闭环：统一批注分类 + jdr-patch 结构修改 + apply-feedback 自动应用（兼容旧 smyw-patch 格式）
- 构建期质量门：跨池 id 冲突 / 悬空引用（trigger/on.target/node） / modified 缺上下文 / 锚点不可解析 → 阻断构建

### 工程化
- scripts: build / embed / apply-feedback / wrap-archify（零 npm 依赖）
- references: workflow / spec-format / archify-integration / runtime-notes
- SKILL.md + README + ROADMAP + CHANGELOG + LICENSE
