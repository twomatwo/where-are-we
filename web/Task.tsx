import { t } from './language'
import {
  ArrowRight, ArrowUp, BookOpen, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, Play,
  OctagonAlert, CirclePlay, ClipboardCheck, FileText, FolderOpen, GitMerge, Layers, ListChecks,
  PanelRight, Target, Timer, TriangleAlert,
} from 'lucide-react'
import type { Flow, Status, Task } from '../src/types'
import { Meter, Widgets } from './Widgets'

export { Meter }

export type Actions = {
  select: (id: string) => void
  enter: (child: Flow, id?: string) => void
}
export const states = {
  running: [t('进行中', 'Running'), Play],
  blocked: [t('受阻', 'Blocked'), OctagonAlert],
  ready: [t('可开始', 'Ready'), CirclePlay],
  waiting: [t('等待依赖', 'Waiting'), Timer],
  done: [t('已完成', 'Done'), CircleCheck],
  draft: [t('草稿', 'Draft'), CircleDashed],
} as const

// A running group may also contain a blocked branch.
export function matchesStatus(task: Task, status: Status) {
  return task.status === status || (status === 'blocked' && !!task.child?.blocked)
}

export function Badge({ status }: { status: Status }) {
  const [label, Icon] = states[status]
  return <span className={'badge ' + status}><Icon size={14} />{label}</span>
}

function TaskLink({ task, onClick }: { task: Task; onClick: () => void }) {
  return <button className="task-link" data-target={task.id} onClick={onClick}>
    <code>{task.id}</code><span>{task.title}</span><Badge status={task.status} /><ChevronRight size={15} />
  </button>
}

export function Detail({ flow, task, select, enter }: Actions & { flow: Flow; task: Task }) {
  const { tasks } = flow
  const { id, status, reason, child, summary, artifacts, references, checklist, needs } = task
  const index = tasks.indexOf(task)
  function step(by: number) { select(tasks[(index + by + tasks.length) % tasks.length].id) }
  return <aside data-task={id}>
    <div className="panel-heading">
      <PanelRight />{t('节点详情', 'Task details')}
      <div className="pager">
        <button aria-label={t('上一项', 'Previous task')} disabled={tasks.length === 1} onClick={() => step(-1)}><ChevronLeft /></button>
        {index + 1} / {tasks.length}
        <button aria-label={t('下一项', 'Next task')} disabled={tasks.length === 1} onClick={() => step(1)}><ChevronRight /></button>
      </div>
    </div>
    <div className="detail" key={id}>
      <div className="identity"><code>{id}</code><Badge status={status} /></div>
      <h2>{task.title}</h2>
      {reason && <div className="warning"><b><TriangleAlert />{t('阻塞原因', 'Blocker')}</b>{reason}</div>}
      {task.displayError && <div className="warning display-error">{t('运行数据无效', 'Invalid run data')} · {task.displayError}</div>}
      {status === 'running' && task.display && <Widgets display={task.display} />}
      {task.progressError && <div className="warning progress-error">{t('进度无效', 'Invalid progress')} · {task.progressError}</div>}
      {status === 'running' && task.progress && <Meter progress={task.progress} />}
      <h3><Target />{t('验收标准', 'Acceptance criteria')}</h3><p>{task.accept}</p>
      {!!references?.length && <><h3><BookOpen />{t('参考资料', 'References')}</h3>
        {references.map((path, i) => <code className="file" key={i}>{path}</code>)}</>}
      {summary && <><h3><ClipboardCheck />{t('完成摘要', 'Summary')}</h3><p>{summary}</p></>}
      {!!artifacts?.length && <><h3><FolderOpen />{t('产出', 'Artifacts')}</h3>
        {artifacts.map((a, i) => <code className="file" key={i}>{a}</code>)}</>}
      {child && <>
        <h3><Layers />{t('子流程', 'Subflow')}<span>{child.done} / {child.tasks.length} {t('项完成', 'done')}</span></h3>
        {!!child.blocked && <p className="blocked">{child.blocked} {t('项受阻', 'blocked')}</p>}
        {child.tasks.map(t => <TaskLink key={t.id} task={t} onClick={() => enter(child, t.id)} />)}
        <button className="primary" onClick={() => enter(child)}>{t('进入子流程', 'Open subflow')} <ArrowRight /></button>
      </>}
      {!!checklist?.length && <><h3><ListChecks />{t('检查清单', 'Checklist')}<span>{checklist.length}</span></h3>
        <ul>{checklist.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
      <h3><GitMerge />{t('前置依赖', 'Dependencies')}</h3>
      {needs.length ? needs.map(n =>
        <TaskLink key={n} task={tasks.find(t => t.id === n)!} onClick={() => select(n)} />
      ) : <p className="muted">{t('本层无前置依赖', 'No dependencies at this level')}</p>}
      {task.detail && <><h3><FileText />{t('任务说明', 'Notes')}</h3><p>{task.detail}</p></>}
      {flow.phase === 'draft' && <p className="note">{t('计划待确认，编辑 workflow.md 可实时预览修改。', 'Pending approval. Edit workflow.md for a live preview.')}</p>}
      <button className="back" onClick={() => window.scrollTo({ top: 0 })}><ArrowUp />{t('返回流程图', 'Back to flowchart')}</button>
    </div>
  </aside>
}
