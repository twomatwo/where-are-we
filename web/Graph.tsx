import { t } from './language'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Background, BaseEdge, Handle, MarkerType, Position, ReactFlow, useReactFlow, useViewportStore, useViewport,
  type Edge, type EdgeProps, type Node, type NodeProps, type Viewport, type XYPosition,
} from '@xyflow/react'
import { ArrowUpRight, Check, ChevronsDownUp, ChevronsUpDown, GitMerge, Layers, Maximize, Minus, Plus, TriangleAlert } from 'lucide-react'
import type { Flow, Status, Task } from '../src/types'
import { type Actions, Badge, matchesStatus, Meter } from './Task'
import { CardInfo } from './Widgets'
import { arrange, structureOf } from './layout'

type TaskNode = Node<Actions & {
  task: Task; vertical: boolean; active: boolean; open: boolean; toggle?: () => void; highlight?: Status
}, 'task'>
// Leave room for the selection outline and the zoom controls on narrow screens.
const fit = { padding: { x: '18px', top: '18px', bottom: '60px' }, maxZoom: 1.25 } as const

function Card({ id, data }: NodeProps<TaskNode>) {
  const { task, active, vertical, select, enter, open, toggle } = data
  const { status, needs, child, progress, reason, summary } = task
  const slim = useViewportStore(state => state.transform[2] < 0.58)
  const Icon = reason ? TriangleAlert : summary ? Check : GitMerge
  const Expand = open ? ChevronsDownUp : ChevronsUpDown
  const label = open ? t('收起', 'Collapse') : t('展开', 'Expand')
  const dimmed = data.highlight && !matchesStatus(task, data.highlight)
  return <div className={['card', status, active && 'active', open && 'frame', slim && 'slim', dimmed && 'dimmed'].filter(Boolean).join(' ')}>
    <Handle type="target" position={vertical ? Position.Top : Position.Left} />
    <button className="choose nodrag nopan" aria-pressed={active} onClick={() => select(id)}>
      <span className="line"><code>{task.id}</code><Badge status={status} /></span>
      <strong title={task.title}>{task.title}</strong>
      {!child && !slim && (task.display || task.displayError ? <CardInfo task={task} />
        : task.progressError ? <span className="hint progress-error"><TriangleAlert />{t('进度无效', 'Invalid progress')}</span>
        : status === 'running' && progress ? <Meter progress={progress} compact />
        : <span className="hint"><Icon /><span>{reason || summary || (needs.length ? t('依赖 ', 'Needs ') + needs.join(t('、', ', ')) : t('无前置依赖', 'No dependencies'))}</span></span>)}
    </button>
    {child && <div className="branch">
      {toggle && <button className="expand nodrag nopan" aria-expanded={open} aria-label={t(label + task.title + '子流程', label + ' ' + task.title)} onClick={toggle}>
        <Expand />{label}
      </button>}
      <button className="enter nodrag nopan" title={t('进入子流程 · ', 'Open subflow · ') + child.title} onClick={() => enter(child)}>
        <Layers />{t('进入', 'Open')} {child.done}/{child.tasks.length}
        {!!child.blocked && <span className="blocked">{child.blocked} {t('受阻', 'Blocked')}</span>}<ArrowUpRight />
      </button>
    </div>}
    <Handle type="source" position={vertical ? Position.Bottom : Position.Right} />
  </div>
}
const nodeTypes = { task: Card }

// Cards and expanded frames have fixed layout dimensions. Supply the ports with
// every controlled update, even before ResizeObserver has delivered its first size.
function ports(width: number, height: number, vertical: boolean): TaskNode['handles'] {
  const port = { width: 9, height: 9 }
  const x = (vertical ? width / 2 : 0) - port.width / 2
  const y = (vertical ? 0 : height / 2) - port.height / 2
  return [
    { ...port, type: 'target', position: vertical ? Position.Top : Position.Left, x, y },
    { ...port, type: 'source', position: vertical ? Position.Bottom : Position.Right,
      x: vertical ? x : width - port.width, y: vertical ? height - port.height : y },
  ]
}

type Link = Edge<{ bends: XYPosition[] }, 'route'>
function Route({ id, sourceX, sourceY, targetX, targetY, data, style, markerEnd }: EdgeProps<Link>) {
  // React Flow zooms the whole SVG via a CSS transform, including the arrowhead.
  const scale = useViewportStore(state => Math.max(1, 0.72 / state.transform[2]))
  const points = [{ x: sourceX, y: sourceY }, ...data!.bends, { x: targetX, y: targetY }]
  let path = 'M ' + sourceX + ' ' + sourceY
  for (let i = 1; i < points.length - 1; i++) {
    const { x, y } = points[i]
    function near(point: XYPosition) {
      const dx = point.x - x, dy = point.y - y
      const ratio = Math.min(0.5, 10 / Math.hypot(dx, dy))
      return (x + dx * ratio) + ' ' + (y + dy * ratio)
    }
    path += ' L ' + near(points[i - 1]) + ' Q ' + x + ' ' + y + ' ' + near(points[i + 1])
  }
  return <BaseEdge id={id} path={path + ' L ' + targetX + ' ' + targetY}
    style={{ ...style, strokeWidth: Number(style?.strokeWidth) * scale }} markerEnd={markerEnd} />
}
const edgeTypes = { route: Route }

function Controls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const { zoom } = useViewport()
  const width = useViewportStore(state => state.width)
  const lastWidth = useRef(width)
  useEffect(() => {
    if (!width) return
    if (lastWidth.current && lastWidth.current !== width) void fitView(fit)
    lastWidth.current = width
  }, [width, fitView])
  return <div className="controls nodrag nopan">
    <button aria-label={t('缩小', 'Zoom out')} onClick={() => zoomOut()}><Minus /></button>
    <span>{Math.round(zoom * 100)}%</span>
    <button aria-label={t('放大', 'Zoom in')} onClick={() => zoomIn()}><Plus /></button>
    <button title={t('适应画布', 'Fit to view')} aria-label={t('适应画布', 'Fit to view')} onClick={() => fitView(fit)}><Maximize /></button>
  </div>
}

function loadView(key: string, structure: string): Viewport | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    if (value?.structure === structure && value.windowWidth === window.innerWidth &&
      [value.x, value.y, value.zoom].every(Number.isFinite)) return value
  } catch { /* Storage may be disabled. */ }
}

type GraphProps = Actions & {
  flow: Flow; selected: string; scope: string; expanded: string[]; toggle: (id: string) => void
  highlight?: Status
}
export function Graph({ flow, selected, scope, expanded, toggle, ...actions }: GraphProps) {
  const [vertical, setVertical] = useState(window.innerWidth < 850)
  useEffect(() => {
    const resize = () => setVertical(window.innerWidth < 850)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const key = scope + (vertical ? ':tb' : ':lr') + (expanded.length ? ':open' : '')
  const structure = structureOf(flow, expanded)
  const { boxes, paths } = useMemo(() => arrange(structure, vertical), [structure, vertical])
  const view = useMemo(() => loadView(key, structure), [key, structure])
  function saveView(viewport: Viewport) {
    try { localStorage.setItem(key, JSON.stringify({ ...viewport, structure, windowWidth: window.innerWidth })) } catch { /* Private browsing. */ }
  }
  const tasks = new Map<string, Task>()
  for (const task of flow.tasks) {
    tasks.set(task.id, task)
    if (task.child && expanded.includes(task.id)) {
      for (const t of task.child.tasks) tasks.set(task.id + '/' + t.id, t)
    }
  }
  const nodes: TaskNode[] = boxes.map(box => ({
    ...box, type: 'task',
    handles: ports(box.width, box.height, vertical),
    measured: { width: box.width, height: box.height },
    // Frame backgrounds below the two edge layers, task cards above both.
    zIndex: expanded.includes(box.id) ? 0 : 3,
    data: {
      ...actions, task: tasks.get(box.id)!, vertical, active: box.id === selected,
      open: expanded.includes(box.id), toggle: box.parentId ? undefined : () => toggle(box.id),
    },
  }))
  const edges: Link[] = paths.map(({ source, target, bends }) => {
    const active = target === selected || source === selected
    const color = active ? '#5651d9' : '#484463'
    return {
      id: source + ':' + target, source, target, type: 'route', data: { bends },
      zIndex: active ? 2 : 1,
      markerEnd: { type: MarkerType.Arrow, color, width: 13, height: 13 },
      style: { stroke: color, strokeWidth: active ? 2.7 : 2.2 },
    }
  })
  return <ReactFlow key={key + structure} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
    zIndexMode="manual"
    defaultViewport={view} fitView={!view} fitViewOptions={fit} minZoom={0.15} maxZoom={2}
    onMoveEnd={(_, viewport) => saveView(viewport)}
    nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
    nodesFocusable={false} edgesFocusable={false} deleteKeyCode={null}>
    <Background gap={21} size={1.3} color="#d4d1ee" />
    <Controls />
  </ReactFlow>
}
