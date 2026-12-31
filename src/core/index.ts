import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { Entry, Flow, Phase, Status, Task } from '../types.js'
import { ID, parsePlan, parseProgress } from './format.js'
import { readDisplay, runtimeJson } from './display.js'

export { ID, parseMarkdown } from './format.js'

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function exists(path: string, kind: 'file' | 'directory'): boolean {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return false
  if (stat.isSymbolicLink()) throw Error(`禁止符号链接 ${path}`)
  if (kind === 'file' ? !stat.isFile() : !stat.isDirectory())
    throw Error(`需要${kind === 'file' ? '普通文件' : '目录'} ${path}`)
  return true
}

function workflows(project: string) {
  const home = resolve(project, '.agent-flow')
  const dir = join(home, 'workflows')
  return exists(home, 'directory') && exists(dir, 'directory') ? dir : undefined
}

function segments(path: string) {
  const parts = path.split('/')
  if (parts.length % 2 === 0 || parts.some((p, i) => i % 2 ? p !== 'flows' : !ID.test(p)))
    throw Error(`无效工作流路径 ${path}，需要 <id> 或 <id>/flows/<id>`)
  return parts
}

export function safeDir(project: string, path: string): string {
  const parts = segments(path)
  let dir = workflows(project)
  if (!dir) throw Error('找不到 .agent-flow/workflows 目录')
  for (const part of parts) {
    dir = join(dir, part)
    if (!exists(dir, 'directory')) throw Error(`找不到工作流目录 ${dir}`)
  }
  exists(join(dir, 'workflow.md'), 'file')
  return dir
}

function optionalFile(dir: string, folder: string, filename: string) {
  const subdir = join(dir, folder)
  const file = join(subdir, filename)
  if (exists(subdir, 'directory') && exists(file, 'file')) return readFileSync(file, 'utf8')
}

export function listFlows(project: string): Entry[] {
  const dir = workflows(project)
  if (!dir) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory() || d.isSymbolicLink())
    .map(d => d.name).sort().map(id => {
      try {
        const { title, phase } = loadFlow(project, id, undefined, false)
        return { id, title, phase }
      } catch (error) {
        return { id, title: id, error: describe(error) }
      }
    })
}

// A partial, idle branch can look running. Only real running leaves outrank a blocker.
function aggregate(child: Flow, idle: Status): Status {
  if (child.done === child.tasks.length) return 'done'
  if (child.blocked) return hasRunner(child) ? 'running' : 'blocked'
  if (child.tasks.some(t => t.status === 'running') || (child.done && idle === 'ready')) return 'running'
  return idle
}

function hasRunner(flow: Flow): boolean {
  return flow.tasks.some(t => t.child ? hasRunner(t.child) : t.state === 'running')
}

function loadRuntime(dir: string, scope: string, task: Task) {
  const runtime = join(dir, 'runtime')
  const folder = join(runtime, task.id)
  try {
    if (!exists(runtime, 'directory')) return
    if (exists(folder, 'directory')) {
      const display = readDisplay(folder)
      if (display) {
        task.display = display
        return
      }
    }
  } catch (error) {
    task.displayError = `${scope}/runtime/${task.id}/display.json ${describe(error)}`
    return
  }
  try {
    const json = runtimeJson(join(runtime, task.id + '.json'))
    if (json !== undefined) task.progress = parseProgress(json)
  } catch (error) {
    task.progressError = `${scope}/runtime/${task.id}.json ${describe(error)}`
  }
}

/** Validate the entire tree, optionally substituting one workflow.md before a CLI commit. */
export function loadFlow(project: string, path: string, sourceOverride?: string, includeRuntime = true): Flow {
  const root = segments(path)[0]
  const hash = createHash('sha256')
  const scopes = new Map<string, Flow>()
  function record(file: string, source: string) {
    hash.update(JSON.stringify([file, source]))
  }

  function read(scope: string, inherited?: Phase, upstream?: string): Flow {
    const file = `${scope}/workflow.md`
    try {
      const dir = safeDir(project, scope)
      const source = scope === path && sourceOverride !== undefined
        ? sourceOverride : readFileSync(join(dir, 'workflow.md'), 'utf8')
      record(file, source)
      const plan = parsePlan(source)
      if (plan.id !== basename(scope)) throw Error(`id ${plan.id} 与目录名 ${basename(scope)} 不一致`)
      if (inherited && plan.phase) throw Error('子流程继承根阶段，请删除 phase')
      const phase = inherited ?? plan.phase
      if (!phase) throw Error('根工作流缺少 phase')

      const byId = new Map<string, typeof plan.tasks[number]>()
      const owners = new Map<string, string>()
      for (const t of plan.tasks) {
        if (byId.has(t.id)) throw Error(`任务 ID 重复 #${t.id}`)
        if (new Set(t.needs).size !== t.needs.length) throw Error(`#${t.id} needs 有重复依赖`)
        byId.set(t.id, t)
        if (t.flow) {
          if (owners.has(t.flow)) throw Error(`#${t.id} 和 #${owners.get(t.flow)} 重复引用 ${t.flow}`)
          owners.set(t.flow, t.id)
        }
      }

      // Evaluate prerequisites first, preserving file order in the returned array.
      const visiting = new Set<string>()
      const resolved = new Map<string, Task>()
      function visit(id: string): Task {
        const known = resolved.get(id)
        if (known) return known
        if (visiting.has(id)) throw Error(`依赖环 ${[...visiting, id].join(' → ')}`)
        visiting.add(id)
        const t = byId.get(id)!
        let unmet = upstream
        for (const need of t.needs) {
          if (!byId.has(need)) throw Error(`#${id} 未知依赖 ${need}`)
          if (visit(need).status !== 'done') unmet ??= `${scope}#${need}`
        }
        const idle = phase === 'draft' ? 'draft' : unmet ? 'waiting' : 'ready'
        const task: Task = { ...t, status: idle }
        const detail = optionalFile(dir, 'tasks', id + '.md')
        if (detail !== undefined) {
          task.detail = detail
          record(`${scope}/tasks/${id}.md`, detail)
        }
        if (t.flow) {
          task.child = read(`${scope}/${t.flow}`, phase, unmet)
          task.status = aggregate(task.child, idle)
        } else {
          task.state = t.state ?? 'pending'
          if (task.state !== 'pending') task.status = task.state
          if (task.state === 'running') {
            if (phase === 'active' && unmet) throw Error(`#${id} 不能运行，依赖 ${unmet} 未完成`)
            if (includeRuntime) loadRuntime(dir, scope, task)
          }
        }
        visiting.delete(id)
        resolved.set(id, task)
        return task
      }

      const tasks = plan.tasks.map(t => visit(t.id))
      const done = tasks.filter(t => t.status === 'done').length
      const blocked = tasks.reduce((sum, t) => sum + (t.child?.blocked ?? Number(t.state === 'blocked')), 0)
      if (phase === 'archived' && done !== tasks.length) throw Error('归档前必须完成全部任务')
      const flow = { id: plan.id, path: scope, title: plan.title, body: plan.body,
        phase, tasks, done, blocked, revision: '' }
      scopes.set(scope, flow)
      return flow
    } catch (error) {
      throw Error(`${file} ${describe(error)}`)
    }
  }

  read(root)
  const requested = scopes.get(path)
  if (!requested) throw Error(`根工作流 ${root} 没有引用 ${path}`)
  const revision = hash.digest('hex')
  for (const flow of scopes.values()) flow.revision = revision
  return requested
}
