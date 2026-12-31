import { randomUUID } from 'node:crypto'
import {
  closeSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { stringify, type Document } from 'yaml'
import { ID, loadFlow, parseMarkdown, safeDir } from '../core/index.js'
import type { Flow } from '../types.js'

function existsError(error: unknown) {
  return (error as NodeJS.ErrnoException).code === 'EEXIST'
}

function stage(dir: string, source: string, mode: number, commit: (temp: string) => void) {
  const temp = join(dir, `.${randomUUID()}.tmp`)
  const fd = openSync(temp, 'wx', mode)
  try {
    try {
      writeFileSync(fd, source)
    } finally {
      closeSync(fd)
    }
    commit(temp)
  } finally {
    // A successful rename already moved the staged file.
    rmSync(temp, { force: true })
  }
}

export function init(project: string, id: string): Flow {
  if (!ID.test(id)) throw new Error('工作流 ID 只能使用英文字母、数字、下划线和连字符')
  let parent = project
  for (const part of ['.agent-flow', 'workflows']) {
    parent = join(parent, part)
    try {
      mkdirSync(parent)
    } catch (error) {
      if (!existsError(error)) throw error
    }
    if (!lstatSync(parent).isDirectory()) throw new Error(`需要真实目录，不能使用符号链接 ${parent}`)
  }
  const dir = join(parent, id)
  try {
    mkdirSync(dir)
  } catch (error) {
    if (existsError(error)) throw new Error(`目录已存在，无法初始化 ${dir}`)
    throw error
  }

  try {
    const header = stringify({
      version: 1, id, title: id, phase: 'draft',
      tasks: [{ id: 'T01', title: '填写第一项交付成果', accept: '填写具体的验收条件。' }],
    })
    const source = `---\n${header}---\n在这里记录目标、决策和计划变更。\n`
    const flow = loadFlow(project, id, source)
    // Linking publishes the complete draft and fails if a file appeared meanwhile.
    stage(dir, source, 0o666, temp => linkSync(temp, join(dir, 'workflow.md')))
    return flow
  } catch (error) {
    try { rmdirSync(dir) } catch { /* Leave any concurrent additions intact. */ }
    throw error
  }
}

async function acquire(lock: string) {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      closeSync(openSync(lock, 'wx'))
      return
    } catch (error) {
      if (!existsError(error)) throw error
      await delay(25)
    }
  }
  throw new Error(`工作流写入锁超时，请重试。确认没有其他写入进程后可删除 ${lock}`)
}

export async function update(
  project: string, path: string, revision: string | undefined,
  edit: (flow: Flow, doc: Document) => void,
): Promise<Flow> {
  const expected = revision ?? loadFlow(project, path, undefined, false).revision
  const lock = join(safeDir(project, path.split('/')[0]!), '.agentflow.lock')
  function current() {
    const flow = loadFlow(project, path, undefined, false)
    if (flow.revision !== expected) throw new Error(`版本冲突，请重新运行 where-are-we status ${path} 并核对变更`)
    return flow
  }

  await acquire(lock)
  try {
    const flow = current()
    const dir = safeDir(project, path)
    const file = join(dir, 'workflow.md')
    const source = readFileSync(file, 'utf8')
    const { doc, body } = parseMarkdown(source)
    edit(flow, doc)
    const opening = source.slice(0, source.indexOf('\n') + 1)
    const eol = opening.endsWith('\r\n') ? '\r\n' : '\n'
    const next = opening + String(doc).replaceAll('\n', eol) + '---' + eol + body
    const result = loadFlow(project, path, next)
    stage(dir, next, lstatSync(file).mode & 0o777, temp => {
      current() // External editors may ignore the lock.
      renameSync(temp, file)
    })
    return result
  } finally {
    unlinkSync(lock)
  }
}
