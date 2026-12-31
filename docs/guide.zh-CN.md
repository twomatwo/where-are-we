# 进展如何？ · 使用指南

[返回首页](../README.zh-CN.md) · [English guide](guide.md)

## 接进自己的项目，要改多少东西？

- **轻量。** 一份 [Markdown 计划](../examples/survey/workflow.md)就能起步。无需账号和数据库，想看图时再启动本地服务。
- **非侵入。** 继续用原来的 Agent 和脚本。Agent 通过命令行更新任务，看板只读项目文件，不读聊天记录，也不接管任务执行。
- **易改装。** 让[日志读取脚本](../python/examples/monitor.py)读取现有输出，或用任意语言写一份 [JSON 快照](display.md)，就能在任务旁加上进度条、曲线、表格或图片。

在[演示](../README.zh-CN.md#看板演示)中切到「实验室」里的「推理延迟实验」，展开 **T02**，选中 **S02**。点击 **T02** 右上角的「进入」单独查看采样步骤，再点「返回上级」回到展开的主图。

![在延迟采样子流程中查看单样本进度，同时保留显存对照分支的阻塞信息。](assets/nested.png)

## 交给 Agent 使用

使用 Node.js 22.13 或更高版本，在源码根目录依次运行 `npm ci` 和 `npm run pack:skill` 构建便携包，需要 zip 工具。将 `releases/where-are-we-skill-*.zip` 解压到目标项目的 `.agents/skills/`，或放在其他 Agent 能读取的位置。入口为 `where-are-we/SKILL.md`。包内含命令行、示例、预构建网页和可选 Python SDK，接收方只需 Node.js，无需安装 npm 依赖。

在 Codex 中可用 `$where-are-we` 调用，也可以在目标项目中把下面这段话发给 Agent。

> 读 .agents/skills/where-are-we/SKILL.md。把这次数据复核拆成能独立验收的任务，标出可以并行的步骤。先打开本地看板给我看计划，等我确认再开始。只为能统计批次的任务上报进度，完成时记录报告路径。

源码中的 [Skill](../skill/where-are-we/SKILL.md) 是说明版，需配合已构建的 CLI 使用。在本仓库执行 `npm run build` 后，运行 `npm start` 查看当前项目。没有工作流时请先初始化草稿，或运行 `npm run demo` 体验演示。

### 在一个端口临时打开多个项目

```sh
node bin/where-are-we.js serve . ../another-project --port 4310
# 已安装 CLI 时
where-are-we serve ~/Projects/A ~/Projects/B
```

启动时只读指定目录中的 .agent-flow，首个目录为默认项目。真实路径去重，名称相同时显示必要的父目录。服务不写全局项目清单。项目 ID 来自目录路径，参数顺序改变后旧链接仍可定位，移动目录后需重新选择。关掉服务即可结束本次挂载。CLI 写入始终针对单个项目。

## 在其他项目使用

从源码构建后，直接在目标目录运行 `node /绝对路径/where-are-we/bin/where-are-we.js list`。也可以在仓库执行 `npm pack`，将生成的包路径传给 `npm install -g` 安装本地包，获得下文使用的 `where-are-we` 命令。安装包包含预构建网页和 Skill。

在目标项目根目录执行，或用 `--project DIR` 指定项目。服务只绑定 127.0.0.1，端口冲突时用 `where-are-we serve --port 0` 自动选择。可用 `where-are-we serve --demo` 启动独立示例。

```sh
where-are-we init paper
where-are-we serve
```

编辑 `.agent-flow/workflows/paper/workflow.md`。保留示例任务 ID 或改成自己的 ID。另开终端校验和评审。

```sh
where-are-we list
where-are-we validate paper
where-are-we status paper --json
```

用户确认当前计划后，将下方 REVISION 替换为 status 输出中的 revision。若文件已变更，请重新核对差异。

```sh
where-are-we approve paper --rev REVISION
where-are-we next paper
where-are-we context paper T01 --json
where-are-we start paper T01
# 仅在遇到实际阻塞并解除后执行以下两步
where-are-we block paper T01 --reason "等待实验样本"
where-are-we resume paper T01
# 核验产物后记录结果
where-are-we done paper T01 --summary "复核全部样本" --artifact report.md
where-are-we archive paper
```

- `next` 递归列出可开始的叶任务。嵌套任务的命令路径示例为 `where-are-we status latency/flows/sampling`。调度、执行和重试由调用方决定。
- 状态修改命令可附 `--rev`。写入前校验整棵树，成功后返回新版本。多份产出重复传 `--artifact`，路径相对于项目根目录。CLI 记录路径，调用方负责核实文件。
- 查询和修改命令支持 `--json`。list 返回根流程数组，next 返回含所属路径的任务数组，context 返回本任务、验收条件、所属父任务、直接上下游及相关成果路径，跳过运行数据。其余返回流程快照。图片二进制仅发送给看板。失败时进程返回非零，错误写入 stderr。
- 让 Agent 读取 [SKILL.md](../skill/where-are-we/SKILL.md) 可直接使用。需要自动发现时，可把整个 `skill/where-are-we` 文件夹复制到目标项目的 `.agents/skills/`。

## 文件和进度

每个根流程一个目录。文件由 YAML 头和 Markdown 正文组成。流程与任务 ID 使用英文字母、数字、下划线和短横线。流程 ID 与目录同名。结构字段严格校验，请把自由文本、决策和补充说明放入正文。YAML 别名和工作流目录内的符号链接不受支持。

- 根流程有 version、id、title、phase、tasks。phase 依次为 draft、active、archived。每个任务有 id、title、accept。同层前置依赖写在 needs 数组中。大段说明可以单独放在 tasks/任务ID.md。references 数组可列出项目相对路径，context 不会跟随读取引用文件。
- 子流程节点通过 `flow: flows/sampling` 引用子目录的 workflow.md。子流程继承阶段，省略 phase。父节点状态自动推导，只更新叶任务。
- 叶任务可附 checklist 数组。state 默认为 pending。running 表示执行中，blocked 需要 reason，done 需要 summary。系统根据前置任务判断能否开始。
- 执行脚本可以原子替换所属流程下的 `runtime/任务ID.json`。只在 running 时展示进度，超过五分钟显示过期。无效 JSON 只影响对应任务。达到 100% 仍需验收和 done。

```json
{"current":6420,"total":10000,"unit":"次","updated_at":"2026-12-26T20:20:00Z"}
```

### 按需增加观测

简单任务仅记录状态、阻塞原因和完成摘要。长任务可直接写上面的旧版进度文件，或选用 [Display v1](display.md) 的进度、指标、曲线、文字、表格和图片。看板优先读取 `runtime/任务ID/display.json`。不强制安装 Python 或接入某种训练框架。

如果已经安装[可选 SDK](../python/README.md)，下面的写法仅包装迭代器。示例假定在目标项目内运行，且目标任务已经由 Agent 开始。

```python
from where_are_we import track

for batch in track(batches, task_id="T02", flow="paper", unit="批"):
    process(batch)
```

多 Agent 使用同一工作流时，建议只由主 Agent 更新主项目中的工作流。Paseo 等工具自行维护交接会话，`where-are-we context` 只提供项目事实。子 Agent 如处于其他 worktree，应把结果交回主 Agent，避免各自写入独立计划副本。

## 故障排查和验证

- 页面显示过期时查看连接状态或错误文件。无效修改会保留当前页面上一次有效图。修复后自动恢复。重新加载页面不会保留旧快照。
- 版本冲突时重读 status 并核对差异。CLI 通过根流程锁和同目录原子替换避免并发覆盖。外部编辑器不遵守锁，最后检查和替换间仍有短暂竞态。
- 写入异常中断可能留下根流程目录下的 `.agentflow.lock`。若重试仍超时，在确认没有其他进程写入后再移除该锁。
- `npm test` 执行测试类型检查、模型与命令行测试、临时 HTTP/SSE 服务和 jsdom 交互测试。需要允许本机回环端口。Node 的实验性 EventSource 提示仅涉及测试客户端。
- `npm run test:interop` 用 Python 3.9+ 和 TypeScript 核对跨语言格式。Python 单元测试见 [SDK 文档](../python/README.md)。

## 旧项目升级

已有计划仍保存在 `.agent-flow/workflows/`，无需迁移。原有的 `agentflow` 命令和 Python 导入方式继续可用。新脚本建议使用 `where-are-we` 命令和 `where_are_we` Python 模块。

## 开源许可

[MIT](../LICENSE)
