import { Graph, layout, type Point } from '@dagrejs/dagre'
import type { Flow } from '../src/types.js'

type Shape = { id: string; needs: string[]; children?: Shape[] }
type Box = { id: string; parentId?: string; width: number; height: number; position: Point }
type Route = { source: string; target: string; bends: Point[] }
const card = { width: 216, height: 130 }
const padding = 24, heading = 94

/** Exclude live data and collapsed branches from the layout cache key. */
export function structureOf(flow: Flow, expanded: string[]) {
  return JSON.stringify(flow.tasks.map(({ id, needs, child }): Shape => ({
    id, needs,
    children: child && expanded.includes(id)
      ? child.tasks.map(t => ({ id: id + '/' + t.id, needs: t.needs.map(n => id + '/' + n) }))
      : undefined,
  })))
}

export function arrange(structure: string, vertical: boolean) {
  const cross = vertical ? 'x' : 'y'
  function layer(tasks: Shape[], parentId?: string): { boxes: Box[]; paths: Route[]; width: number; height: number } {
    const graph = new Graph().setGraph({
      rankdir: vertical ? 'TB' : 'LR', ranksep: vertical ? 42 : 56, nodesep: vertical ? 24 : 42,
    })
    const groups = new Map<string, ReturnType<typeof layer>>()
    for (const { id, children } of tasks) {
      if (children) {
        const group = layer(children, id)
        groups.set(id, group)
        graph.setNode(id, { width: group.width + 2 * padding, height: group.height + heading + padding })
      } else graph.setNode(id, { ...card })
    }
    for (const { id, needs } of tasks) for (const from of needs) graph.setEdge(from, id, {})
    layout(graph)

    // Keep skipped-rank routes inside the frame even if Dagre routes around the outermost row.
    const paths: Route[] = graph.edges().map(({ v, w }: { v: string; w: string }) => {
      const points: Point[] = graph.edge(v, w).points
      const bends: Point[] = []
      // Odd points mark the gaps between ranks. Turn there to clear unequal-width neighbors.
      for (let i = 1; i < points.length - 1; i += 2) {
        const before = i === 1 ? graph.node(v) : points[i - 1]
        const after = i === points.length - 2 ? graph.node(w) : points[i + 1]
        if (before[cross] !== after[cross]) {
          bends.push({ ...points[i], [cross]: before[cross] }, { ...points[i], [cross]: after[cross] })
        }
      }
      return { source: v, target: w, bends }
    })
    const points = paths.flatMap(p => p.bends)
    const left = Math.min(0, ...points.map(p => p.x)), top = Math.min(0, ...points.map(p => p.y))
    const width = Math.max(graph.graph().width, ...points.map(p => p.x)) - left
    const height = Math.max(graph.graph().height, ...points.map(p => p.y)) - top
    const dx = (parentId ? padding : 0) - left, dy = (parentId ? heading : 0) - top
    const boxes: Box[] = []
    for (const { id } of tasks) {
      const { x, y, width, height } = graph.node(id)
      const position = { x: x - width / 2 + dx, y: y - height / 2 + dy }
      boxes.push({ id, parentId, width, height, position })
      const group = groups.get(id)
      if (group) {
        boxes.push(...group.boxes)
        // React Flow positions child nodes relative to the frame but draws every edge globally.
        for (const path of group.paths) {
          for (const p of path.bends) { p.x += position.x; p.y += position.y }
        }
      }
    }
    for (const path of paths) for (const p of path.bends) { p.x += dx; p.y += dy }
    for (const group of groups.values()) paths.push(...group.paths)
    return { boxes, paths, width, height }
  }
  return layer(JSON.parse(structure))
}
