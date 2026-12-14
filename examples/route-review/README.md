# 路线规划评审示例

在技能根目录运行以下命令，打开生成的 `examples/route-review/preview.html`。

```sh
node scripts/review.mjs examples/route-review/spec.json --build
```

本例用本地模拟页面展示改动。`spec.json` 是回写反馈后的第二版，内嵌截图取自模拟页面。原始第一版 `spec-v1.json` 和导出的 `feedback-v1.md` 可用于在临时目录重放一次反馈。

打开「方案 v2 · 版本记录」可以定位 `BD-02` 的变动。点击「查看 v1」回看旧版，再点「返回 v2」继续编辑。运行 `node scripts/review.mjs examples/route-review/spec.json --table` 可以用内置模板从当前规则生成行为决策表。

```sh
sample=examples/route-review
scratch=$(mktemp -d)
cp "$sample/spec-v1.json" "$scratch/spec.json"
cp -R "$sample/evidence" "$scratch/"
node scripts/apply-feedback.mjs "$sample/feedback-v1.md" "$scratch/spec.json"
node scripts/review.mjs "$scratch/spec.json" --build
```

在「需求意图」里查看两种压缩卡片的做法。在「变更边界」检查费用、策略和时长保留要求。在「行为规则」点 `BR-01` 定位添加按钮，切到演示模式添加途经点，检查原路线仍然可见。编辑或批注后，在「反馈」下载修改记录。

「验收预演」将本机展示和目标端分开记录。未实测微信内跳转、策略切换和实际算路，不能根据本例判定生产功能已经通过。
