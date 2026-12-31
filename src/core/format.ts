import { parseDocument, visit, type Document } from 'yaml'
import { z } from 'zod'
import type { Progress } from '../types.js'

export const ID = /^[A-Za-z0-9_-]+$/
const id = z.string().regex(ID, 'ID 只能包含字母、数字、下划线或短横线')
const text = z.string().refine(value => value.trim().length > 0, '内容不能为空')
const relativePath = text.refine(
  value => !/^[a-z]:/i.test(value) && !/[\\\0]/.test(value) &&
    value.split('/').every(part => part && part !== '..' && part !== '.'),
  '请使用项目内的相对路径'
)

const task = z.strictObject({
  id, title: text, accept: text,
  needs: z.array(id).default([]),
  flow: z.string().regex(/^flows\/[A-Za-z0-9_-]+$/, '子流程路径必须是 flows/<id>').optional(),
  state: z.enum(['pending', 'running', 'blocked', 'done']).optional(),
  reason: text.optional(),
  summary: text.optional(),
  checklist: z.array(text).optional(),
  artifacts: z.array(relativePath).optional(),
  references: z.array(relativePath).optional()
}).superRefine((t, ctx) => {
  if (t.flow) {
    for (const key of ['state', 'reason', 'summary', 'artifacts', 'checklist'] as const) {
      if (t[key] !== undefined) ctx.addIssue({ code: 'custom', path: [key], message: '父节点不支持此字段' })
    }
  }
  if (t.state === 'blocked' && !t.reason)
    ctx.addIssue({ code: 'custom', path: ['reason'], message: '受阻任务必须填写原因' })
  if (t.state === 'done' && !t.summary)
    ctx.addIssue({ code: 'custom', path: ['summary'], message: '已完成任务必须填写摘要' })
})

const plan = z.strictObject({
  version: z.literal(1),
  id, title: text,
  phase: z.enum(['draft', 'active', 'archived']).optional(),
  tasks: z.array(task).min(1, '任务列表不能为空')
})

export function parseMarkdown(source: string): { doc: Document; body: string } {
  const start = /^\uFEFF?---[ \t]*\r?\n/.exec(source)
  if (!start) throw Error('第 1 行应为 YAML 起始标记 ---')
  const rest = source.slice(start[0].length)
  const end = /^---[ \t]*(?:\r?\n|$)/m.exec(rest)
  if (!end) throw Error('缺少 YAML 结束标记 ---')
  // Keep the first line for YAML error locations, but leave delimiters to the writer.
  const doc = parseDocument('\n' + rest.slice(0, end.index))
  const problem = doc.errors[0] ?? doc.warnings[0]
  if (problem) throw Error(problem.message)
  // A write to an anchored state could otherwise change an unrelated task.
  visit(doc, { Alias(_, alias) { throw Error(`请将 YAML 别名 *${alias.source} 替换为独立值`) } })
  return { doc, body: rest.slice(end.index + end[0].length) }
}

export function parsePlan(source: string) {
  const { doc, body } = parseMarkdown(source)
  const data = doc.toJS()
  const result = plan.safeParse(data)
  if (!result.success) {
    const { path, message } = result.error.issues[0]
    const taskId = typeof path[1] === 'number' && data?.tasks?.[path[1]]?.id
    throw Error(`${path.join('.')}${taskId ? ' #' + taskId : ''} ${message}`)
  }
  return { ...result.data, body }
}

const snapshot = z.object({
  current: z.number().nonnegative(),
  total: z.number().positive(),
  unit: text,
  updated_at: z.iso.datetime({ offset: true })
}).refine(p => p.current <= p.total, 'current 不能超过 total')

export function parseProgress(source: string): Progress {
  const p = snapshot.parse(JSON.parse(source))
  return { ...p, stale: Date.now() - Date.parse(p.updated_at) > 5 * 60_000 }
}
