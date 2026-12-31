---
name: where-are-we
description: 用「进展如何？」（Where Are We?）规划、评审、更新或接续保存在 .agent-flow/workflows 中的项目流程。适用于用户要求任务依赖图、跨会话执行、阶段产出或实验进度跟踪。普通问答和一次性小任务无需新建流程。
---

# Where Are We? · 进展如何？

用户在日常请求末尾加上「启用 $where-are-we」或「Use $where-are-we」时，直接把前面的请求作为任务目标。先查有没有对应的流程，有就接续，没有就按下文规划。无需用户提供流程 ID、任务清单或命令。除非用户另有要求，优先复用当前项目的看板，或在本地启动看板并给出地址。无法启动时用文字列出进度和阻塞。

## 接续工作

先定位包含本 SKILL.md 的目录和用户指定的项目根目录。下文的 `where-are-we` 按以下顺序调用。

1. 便携版附带 `scripts/bin/where-are-we.js`。使用 Node.js 22.13+，无需联网或安装 npm 依赖。从目标项目目录执行 `node "$SKILL_DIR/scripts/bin/where-are-we.js" list --json`，将 SKILL_DIR 设为本文件所在的绝对目录。后续命令同样替换命令名。需要启动看板时可以用 `serve --port 0`，将实际地址告知用户。运行数据格式见 `scripts/docs/display.md`。可选 Python SDK 可通过设置 PYTHONPATH 为 `$SKILL_DIR/scripts/python` 导入。
2. 若只有说明版，使用已安装的 `where-are-we`，或已构建源码中的 `node /path/to/where-are-we/bin/where-are-we.js`。用 `--project DIR` 明确目标，避免写入工具或 Skill 目录。
3. 若无可运行的 CLI，可直接读写项目 Markdown，保存前重读文件并保留其他人的修改。向用户说明当前无法通过 CLI 校验或展示实时看板。

运行 `where-are-we list --json` 查看当前项目的流程。英文对话中可用 `serve --port 0 --lang en` 打开英文看板。该参数只切换界面，计划和任务保留原文。

找到与请求对应的流程，先看 `where-are-we status ID --json` 和 workflow.md 正文。看已完成的证据、running 与 blocked 节点，以及 `where-are-we next ID --json` 列出的可执行叶节点。确认实际执行情况再接续，避免重复启动仍在运行的实验。next 只做查询。任务由当前 Agent 执行。用户直接点名 T02 等任务时，结合当前流程路径定位并按对话修改文件。不要创建批注文件。

## 规划与确认

需要新流程时运行 `where-are-we init ID`，在 `.agent-flow/workflows/ID/workflow.md` 改写示例任务。根 YAML 头含 version 1、id、title、phase 和 tasks。用稳定的字母数字、短横线或下划线 ID。每项必须有 id、title、accept。用 needs 引用同层前置 ID。

- 按可独立验收的成果拆分，一层通常 4–8 项。操作细节放 checklist 字符串数组或同目录 tasks/任务ID.md。允许更小的计划。
- 有独立分支或需要单独观察时，用 `flow: flows/子流程ID` 指向相对目录下的 workflow.md。子流程省略 phase。父节点状态自动汇总，在叶节点更新进展。
- 运行 `where-are-we validate ID`，可通过 `where-are-we serve` 展示图。把现有批准应用于用户已确认的那版计划。尚未确认的草稿先展示并等待评审。确认后用 status 返回的 revision 执行 `where-are-we approve ID --rev REVISION`。版本冲突时先核对差异。
- 小调整保留变更原因。对交付目标、预算或关键依赖的重大变更先暂停受影响的工作，回到评审。把重要决策保存在正文。

## 执行与交接

以下命令中 PATH 是叶任务所属的工作流路径，如 latency/flows/sampling，T 是该层任务 ID。对基于已读快照的写入追加 `--rev REVISION`，成功写入后使用新版本。

```sh
where-are-we start PATH T
where-are-we block PATH T --reason "缺少哪项输入，如何解除"
where-are-we resume PATH T
where-are-we done PATH T --summary "核验结果" --artifact results/report.md
```

从 ready 开始。遇到真实阻塞才 block，确认原因消除后 resume。产出通过 accept 后才 done。成果使用项目相对路径，可重复传 --artifact。交接时记录剩余工作、阻塞和结果位置，避免只把结论留在对话中。全部完成并需要归档时运行 `where-are-we archive ID`。

同一工作流默认由主 Agent 维护。特别是在独立 worktree 中，子 Agent 将结果和证据返回主 Agent，避免各自改动同一计划的副本。需要分工时用 `where-are-we context PATH T --json` 查询本任务、验收条件、所属父任务、直接上下游和产出路径。按需在任务的 references 字段引用项目相对路径。由当前会话或 Paseo 负责交接意图、约束和尝试记录。

## 何时展示运行数据

**默认只更新任务状态和完成摘要。** 普通文档整理、代码修改、短命令或探索性工作，无需创建 runtime 文件、进度条或监控进程。一次性任务也无需为了监控去新建工作流。

先判断用户需要据此做什么决定。如果现有状态已经够用，就停止。对耗时长、能观察真实进度的任务，或用户明确希望检查的指标，优先利用已有日志。能用一个计数表示就只上报一个计数。只有趋势、异常或中间结果会影响判断时才增加组件。避免猜测百分比和重复展示同一数据。

- 只需进度时可在所属流程的 runtime/任务ID.json 写入 current、total、unit、updated_at（含时区的 ISO 时间）。
- 如需多个组件，用 runtime/任务ID/display.json。格式示例为 `{"version":1,"updated_at":"2026-01-01T00:00:00Z","widgets":[{"type":"metric","label":"异常率","value":0.6,"unit":"%"}]}`。用真实的采集时间。可用 Python 包 where-are-we-display，或自行限频并原子替换 JSON。一个任务只使用一个写入者。
- 使用曲线时，用 label 写明纵轴指标、unit 标明单位、x_label 说明每个点代表什么。仅在任务有明确判断标准时设置 threshold。例如每批异常率为 0.6% 时，传入数值 0.6 和单位 %。横轴是当前窗口内从 1 开始的序号。
- 看板只显示运行中叶任务的观测值。超过五分钟的快照会提示过期。观测中断时核对实际任务，不能据此推断失败。100% 也必须核验再 done。结束后停止自己启动的临时监控。
