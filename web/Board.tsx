import { t, brand } from './language'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, FileText, Network, X } from 'lucide-react'
import type { Flow, Status } from '../src/types'
import { ancestors, type useRoute } from './data'
import { Detail, matchesStatus, states } from './Task'
import { Graph } from './Graph'
import '@xyflow/react/dist/style.css'
import './style.css'

const phases = { active: t('执行中', 'Active'), draft: t('草稿', 'Draft'), archived: t('已归档', 'Archived') }

function Overview({ flow }: { flow: Flow }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const total = flow.tasks.length
  return <div className="overview">
    <div className="intro">
      <div className="heading">
        <h1 title={flow.title}>{flow.title}</h1>
        <span className={'phase ' + flow.phase}>{phases[flow.phase]}</span>
      </div>
      <div className="description">
        <span>{flow.body.trim().split('\n')[0] || flow.path + '/workflow.md'}</span>
        <button onClick={() => dialog.current?.showModal()}><FileText />{t('流程说明', 'Plan notes')}</button>
      </div>
      <dialog ref={dialog} aria-label={t('流程说明', 'Plan notes')}>
        <button aria-label={t('关闭', 'Close')} onClick={() => dialog.current?.close()}><X /></button>
        <h2>{flow.title}</h2>
        <code>{flow.path}/workflow.md</code>
        <p>{flow.body.trim() || t('暂无说明', 'No notes')}</p>
        <small>{t('计划版本', 'Revision')} {flow.revision}</small>
      </dialog>
    </div>
    <div className="count">
      <svg viewBox="0 0 42 42" aria-hidden>
        <circle cx="21" cy="21" r="17" />
        <circle cx="21" cy="21" r="17" pathLength="1" strokeDasharray={flow.done / total + ' 1'} />
      </svg>
      <div><b>{flow.done}</b> / {total} {t('项完成', 'done')}
        <small>{t('本层进度', 'This level')}{!!flow.blocked && <span className="blocked"> · {flow.blocked} {t('项受阻', 'blocked')}</span>}</small>
      </div>
    </div>
  </div>
}

export function scopeKey(project: string, path: string) {
  return 'agentflow:' + project + ':' + path
}

function recall(scope: string): { task: string; expanded: string[] } {
  try {
    const saved = JSON.parse(localStorage.getItem(scope) || '{}')
    return {
      task: typeof saved.task === 'string' ? saved.task : '',
      expanded: Array.isArray(saved.expanded) ? saved.expanded.filter((id: unknown) => typeof id === 'string') : [],
    }
  } catch { return { task: '', expanded: [] } }
}

function remember(scope: string, task: string, expanded: string[]) {
  try { localStorage.setItem(scope, JSON.stringify({ task, expanded })) } catch { /* Private browsing. */ }
}

export function Board({ root, project, address, presentation }: {
  root: Flow; project: string; address: ReturnType<typeof useRoute>
  presentation?: { focus: string; expanded: string[] }
}) {
  const { path, task, navigate } = address
  const trail = ancestors(root, path)
  const flow = trail.at(-1)!
  const parentFlow = trail.at(-2)
  const { tasks } = flow
  const scope = scopeKey(project, flow.path)
  const [saved] = useState(() => recall(scope))
  const [open, setOpen] = useState(presentation?.expanded ?? saved.expanded)
  const [highlight, setHighlight] = useState<Status>()
  useEffect(() => {
    if (highlight && !tasks.some(t => matchesStatus(t, highlight))) setHighlight(undefined)
  }, [tasks, highlight])
  // A manual selection in the URL takes precedence over the demo's moving focus.
  const follow = presentation && !task
  const [id, nested] = (task || presentation?.focus || saved.task).split('/')
  const parent = tasks.find(t => t.id === id)
  const childTask = parent?.child?.tasks.find(t => t.id === nested)
  const selected = childTask || parent
    || tasks.find(t => t.status === 'running')
    || tasks.find(t => t.status === 'blocked')
    || tasks.find(t => t.status === 'ready') || tasks[0]
  const detailFlow = childTask ? parent!.child! : flow
  const prefix = childTask ? id + '/' : ''
  const selection = prefix + selected.id
  const expanded = tasks.filter(t => t.child && (open.includes(t.id) || (childTask && t.id === id))).map(t => t.id)
  // Normalize the selection before the next input can navigate to a different flow.
  useLayoutEffect(() => {
    document.title = flow.title + ' · ' + brand
    if (!follow && (path !== flow.path || task !== selection || address.project !== project)) {
      navigate(flow.path, selection, true, project)
    }
  }, [flow.path, flow.title, path, selection, task, project, address.project, follow])
  useEffect(() => {
    if (prefix && !open.includes(id)) setOpen([...open, id])
    remember(scope, selection, expanded)
  }, [scope, selection, open, prefix])

  function select(next: string) {
    if (follow || next !== selection) navigate(flow.path, next)
    if (window.innerWidth < 1080) document.querySelector('aside')?.scrollIntoView?.()
  }
  function toggle(owner: string) {
    if (prefix === owner + '/') navigate(flow.path, owner)
    else if (follow) navigate(flow.path, selection)
    setOpen(expanded.includes(owner) ? expanded.filter(t => t !== owner) : [...expanded, owner])
  }
  function enter(child: Flow, next?: string) {
    const inline = childTask && child === detailFlow
    const [, group, deeper] = ancestors(flow, child.path)
    const owner = tasks.find(t => t.child === group)!
    if (deeper) {
      // Entering a grandchild directly from an expanded frame skips its own focused view.
      const nested = group.tasks.find(t => t.child === deeper)!
      const groupKey = scopeKey(project, group.path)
      remember(groupKey, nested.id, recall(groupKey).expanded)
      remember(scope, owner.id + '/' + nested.id, expanded)
    } else remember(scope, inline ? selection : owner.id, expanded)
    navigate(child.path, next || (inline ? childTask.id : undefined))
    if (window.innerWidth < 1080) document.querySelector('main')?.scrollIntoView?.()
  }
  function back(parent: Flow, child: Flow) {
    const owner = parent.tasks.find(t => t.child === child)
    const previous = recall(scopeKey(project, parent.path)).task
    navigate(parent.path, previous || owner?.id)
  }
  return <>
    {trail.length > 1 && <nav aria-label={t('面包屑', 'Breadcrumbs')}>
      {trail.slice(0, -1).map((parent, index) => <Fragment key={parent.path}>
        <button className={index === trail.length - 2 ? 'parent' : undefined}
          title={t(`返回「${parent.title}」`, `Back to ${parent.title}`)} onClick={() => back(parent, trail[index + 1])}>
          {index === trail.length - 2 && <ArrowLeft aria-hidden />}
          {parent.title}
        </button>
        <ChevronRight />
      </Fragment>)}
      <span aria-current="page">{flow.title}</span>
    </nav>}
    <Overview key={flow.path} flow={flow} />
    <div className="workspace">
      <section>
        <div className="panel-heading"><Network />{t('依赖图', 'Dependency graph')}
          <div className="legend" role="group" aria-label={t('按状态突出显示节点', 'Highlight tasks by status')}>
            {(Object.keys(states) as Status[]).map(status => {
              const count = tasks.filter(t => matchesStatus(t, status)).length
              const [label, Icon] = states[status]
              const pressed = highlight === status
              const hint = status === 'blocked' ? t('（含子流程受阻）', ' (including blocked subtasks)') : ''
              return count > 0 && <button className={status} key={status} aria-pressed={pressed}
                title={pressed ? t('取消突出显示', 'Clear highlight') : t(`突出显示本层${label}节点`, `Highlight ${label.toLowerCase()} tasks`) + hint}
                onClick={() => setHighlight(pressed ? undefined : status)}>
                {pressed ? <X aria-hidden /> : <Icon aria-hidden />}{label} {count}
              </button>
            })}
          </div>
        </div>
        <div className="canvas">
          {parentFlow && <button className="canvas-back" type="button"
            title={t(`返回「${parentFlow.title}」`, `Back to ${parentFlow.title}`)} onClick={() => back(parentFlow, flow)}>
            <ArrowLeft aria-hidden />{t('返回上级', 'Back')}
          </button>}
          <Graph flow={flow} scope={scope} selected={selection} select={select} enter={enter}
            expanded={expanded} toggle={toggle} highlight={highlight} />
        </div>
      </section>
      <Detail key={detailFlow.path} flow={detailFlow} task={selected} select={next => select(prefix + next)} enter={enter} />
    </div>
  </>
}
