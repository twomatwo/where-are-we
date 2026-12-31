import { parseArgs } from 'node:util'
import { listFlows, loadFlow } from '../core/index.js'
import type { Flow, Task } from '../types.js'
import { formatContext, taskContext } from './context.js'
import { init, update } from './write.js'

const help = `Where Are We? · 进展如何？

where-are-we [--project 项目目录] 命令 [--json]

  init ID                           创建草稿，已有目录不会覆盖
  list                              列出根流程
  validate 路径                     校验整个流程树
  status 路径                       显示当前状态及 revision
  context 路径 任务ID               查看验收条件、父任务、上下游和产出
  next 路径                         递归列出可以开始的叶任务
  approve ID --rev 版本             用户确认计划后激活根流程
  start 路径 任务ID                 开始就绪任务
  block 路径 任务ID --reason 原因   标记进行中的任务受阻
  resume 路径 任务ID                恢复受阻任务
  done 路径 任务ID --summary 摘要 [--artifact 项目相对路径]...
  archive ID                        归档全部完成的根流程
  demo [--port 0] [--lang en|zh]    临时演示任务进度与依赖解锁
  serve [目录 ...] [--lang en|zh]    临时打开一个或多个项目，--demo 使用样例
  --version                         显示版本

路径示例  latency 或 latency/flows/sampling
修改已有流程时可用 --rev 指定 status 返回的版本。approve 必须指定版本。`

type LocatedTask = Task & { path: string }
function ready(flow: Flow): LocatedTask[] {
  return flow.tasks.flatMap(task => {
    if (task.child) return ready(task.child)
    return task.status === 'ready' ? [{ ...task, path: flow.path }] : []
  })
}

function report(flow: Flow): string {
  const lines = [
    `${flow.path}  ${flow.title}  ${flow.phase}  完成 ${flow.done}/${flow.tasks.length}  受阻 ${flow.blocked}`,
    `revision  ${flow.revision}`,
  ]
  for (const task of flow.tasks) {
    const progress = task.display?.widgets.find(w => w.type === 'progress') ?? task.progress
    const observation = task.display ?? task.progress
    lines.push([
      task.id, task.status, task.title, task.child?.path,
      task.child && `完成 ${task.child.done}/${task.child.tasks.length}  受阻 ${task.child.blocked}`,
      task.reason, task.summary, task.artifacts?.join(', '),
      progress && `${progress.current}/${progress.total} ${progress.unit}${observation?.stale ? ' 上次更新 ' + observation.updated_at : ''}`,
      task.progressError, task.displayError,
      !progress && task.display && (task.display.widgets.length + ' 项观测' + (task.display.stale ? ' (已过期)' : '')),
    ].filter(Boolean).join('  '))
  }
  return lines.join('\n')
}

const commands = ['init', 'context', 'list', 'validate', 'status', 'next', 'approve', 'start', 'block', 'resume', 'done', 'archive']
const transitions = {
  start: ['ready', 'running'],
  block: ['running', 'blocked'],
  resume: ['blocked', 'running'],
  done: ['running', 'done'],
} as const

export async function main(args: string[], project: string): Promise<void> {
  const { values, positionals, tokens } = parseArgs({
    args, allowPositionals: true, tokens: true,
    options: {
      json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
      rev: { type: 'string' }, reason: { type: 'string' }, summary: { type: 'string' },
      artifact: { type: 'string', multiple: true },
    },
  })
  if (!args.length || values.help || positionals[0] === 'help') return console.log(help)
  const [command, path, id] = positionals
  if (!commands.includes(command)) throw new Error('未知命令。请运行 where-are-we --help')
  const taskCommand = Object.hasOwn(transitions, command)
  const count = command === 'list' ? 1 : (taskCommand || command === 'context') ? 3 : 2
  if (positionals.length !== count) throw new Error(`${command} 参数数量错误。请运行 where-are-we --help`)

  const allowed = ['json']
  if (taskCommand || command === 'approve' || command === 'archive') allowed.push('rev')
  if (command === 'block') allowed.push('reason')
  if (command === 'done') allowed.push('summary', 'artifact')
  const seen = new Set<string>()
  for (const token of tokens) {
    if (token.kind !== 'option') continue
    const { name, value } = token
    if (!allowed.includes(name)) throw new Error(`${command} 不支持 --${name}`)
    if (seen.has(name) && name !== 'artifact') throw new Error(`重复参数 --${name}`)
    if (typeof value === 'string' && !value.trim()) throw new Error(`--${name} 不能为空`)
    seen.add(name)
  }
  if (command === 'approve' && !values.rev) throw new Error('approve 需要 --rev，请先运行 status 并确认计划')
  if (command === 'block' && !values.reason) throw new Error('block 需要 --reason')
  if (command === 'done' && !values.summary) throw new Error('done 需要 --summary')

  const output = (value: unknown, text: string) => console.log(values.json ? JSON.stringify(value, (key, item) =>
    key === 'src' && typeof item === 'string' && item.startsWith('data:image/') ? '[图片请在看板查看]' : item) : text)
  if (command === 'list') {
    const entries = listFlows(project)
    return output(entries, entries.map(e => [e.id, e.phase, e.title, e.error].filter(Boolean).join('  ')).join('\n') || '暂无工作流')
  }
  if (command === 'context') {
    const context = taskContext(project, path, id)
    return output(context, formatContext(context))
  }
  if (command === 'init') {
    const flow = init(project, path)
    return output(flow, `已创建 .agent-flow/workflows/${path}/workflow.md\n${report(flow)}`)
  }
  if (['validate', 'status', 'next'].includes(command)) {
    const flow = loadFlow(project, path)
    if (command === 'next') {
      const tasks = ready(flow)
      return output(tasks, tasks.map(t => `${t.path}#${t.id}  ${t.title}  ${t.accept}`).join('\n') || '暂无可开始的任务')
    }
    return output(flow, command === 'validate' ? `${path} 校验通过  ${flow.revision}` : report(flow))
  }

  const result = await update(project, path, values.rev, (flow, doc) => {
    if (command === 'approve' || command === 'archive') {
      if (path.includes('/')) throw new Error(`${command} 仅适用于根流程`)
      if (command === 'approve') {
        if (flow.phase !== 'draft') throw new Error('仅可激活 draft 流程')
        doc.set('phase', 'active')
      } else {
        if (flow.phase !== 'active' || flow.done !== flow.tasks.length) throw new Error('仅可归档任务全部完成的 active 流程')
        doc.set('phase', 'archived')
      }
      return
    }

    if (flow.phase !== 'active') throw new Error('仅可更新 active 流程中的任务')
    const index = flow.tasks.findIndex(t => t.id === id)
    const task = flow.tasks[index]
    if (!task) throw new Error(`找不到任务 ${path}#${id}`)
    if (task.child) throw new Error(`请在子流程 ${task.child.path} 更新叶任务`)
    const [from, to] = transitions[command as keyof typeof transitions]
    if (task.status !== from) throw new Error(`${path}#${id} 当前为 ${task.status}，${command} 需要 ${from}`)
    const key = ['tasks', index]
    doc.setIn([...key, 'state'], to)
    if (command === 'block') doc.setIn([...key, 'reason'], values.reason)
    if (command === 'resume') doc.deleteIn([...key, 'reason'])
    if (command === 'done') {
      doc.setIn([...key, 'summary'], values.summary)
      if (values.artifact) doc.setIn([...key, 'artifacts'], values.artifact)
    }
  })
  output(result, report(result))
}
