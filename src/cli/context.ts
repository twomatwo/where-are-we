import { loadFlow } from '../core/index.js'
import type { Task } from '../types.js'

function brief(t: Task) {
  return {
    id: t.id, title: t.title, status: t.status, summary: t.summary, reason: t.reason,
    artifacts: t.artifacts, references: t.references,
    child: t.child && {path:t.child.path, done:t.child.done, total:t.child.tasks.length, blocked:t.child.blocked}
  }
}

// Only the selected scope and its ancestors are relevant. Omit telemetry, siblings and file contents.
export function taskContext(project: string, path: string, id: string) {
  let scope = loadFlow(project, path.split('/')[0], undefined, false)
  const owners = []
  while (scope.path !== path) {
    const owner = scope.tasks.find(t => t.child && (t.child.path === path || path.startsWith(t.child.path + '/')))
    if (!owner?.child) throw Error('找不到已引用的子流程 ' + path)
    owners.push({
      path:scope.path, ...brief(owner), accept:owner.accept,
      upstream:scope.tasks.filter(t => owner.needs.includes(t.id)).map(brief)
    })
    scope = owner.child
  }
  const task = scope.tasks.find(t => t.id === id)
  if (!task) throw Error('找不到任务 ' + path + '#' + id)
  return {
    workflow: scope.path, title: scope.title, phase:scope.phase, revision:scope.revision,
    owners, task: {...brief(task), accept:task.accept, checklist:task.checklist, detail:task.detail},
    upstream:scope.tasks.filter(t => task.needs.includes(t.id)).map(brief),
    downstream:scope.tasks.filter(t => t.needs.includes(id)).map(brief)
  }
}

export function formatContext(c: ReturnType<typeof taskContext>) {
  const row = (t:ReturnType<typeof brief>) => [
    t.id, t.title, '[' + t.status + ']', t.reason, t.summary,
    t.artifacts?.join(', '), t.references?.join(', '), t.child?.path
  ].filter(Boolean).join('  ')
  const lines = [
    '# ' + c.workflow + ' · ' + c.title + ' (' + c.phase + ')',
    ...c.owners.flatMap(t => ['父任务 ' + t.path + '#' + row(t), '验收 ' + t.accept,
      ...t.upstream.map(n => '  父级依赖 ' + row(n))]),
    '## ' + row(c.task), '验收 ' + c.task.accept,
    ...(c.task.checklist || []).map(item => '- ' + item), c.task.detail,
    '## 上游', ...c.upstream.map(row), '## 下游', ...c.downstream.map(row), 'revision ' + c.revision
  ]
  return lines.filter(Boolean).join('\n')
}
