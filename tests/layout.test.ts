import test from 'node:test'
import assert from 'node:assert/strict'
import type { Flow, Task } from '../src/types.js'
import { arrange, structureOf } from '../web/layout.js'

function task(id: string, needs: string[] = [], child?: Flow): Task {
  return { id, needs, title: id, accept: id, status: 'ready', child }
}
function flow(id: string, tasks: Task[]): Flow {
  return { id, path: id, title: id, body: '', tasks, phase: 'active', done: 0, blocked: 0, revision: '1' }
}
function sample() {
  const sub = (id: string) => flow(id, [
    task('a'), task('b', ['a']), task('c', ['a']), task('d', ['a', 'b', 'c'], flow('inner', [task('z')])),
  ])
  return flow('root', [
    task('a'), task('b', ['a'], sub('one')), task('c', ['a'], sub('two')), task('d', ['a', 'b', 'c']),
  ])
}

for (const vertical of [false, true]) {
  test('expanded siblings fit independent frames and keep local edges in ' + (vertical ? 'TB' : 'LR'), () => {
    const root = sample()
    const key = structureOf(root, ['c', 'b'])
    const { boxes, paths } = arrange(key, vertical)
    assert.equal(boxes.length, 12)
    assert.equal(paths.length, 15)
    assert.equal(new Set(boxes.map(b => b.id)).size, 12)
    assert.equal(key, structureOf(root, ['b', 'c']))
    for (const [i, box] of boxes.entries()) {
      const { position: { x, y }, width, height, parentId } = box
      assert.ok(x >= 0 && y >= 0)
      if (parentId) {
        const frame = boxes.slice(0, i).find(b => b.id === parentId)!
        assert.ok(frame && y > 80 && x + width < frame.width && y + height < frame.height)
      }
      for (const other of boxes.slice(i + 1)) {
        if (other.parentId !== parentId) continue
        const { position: p } = other
        assert.ok(x + width < p.x || y + height < p.y || p.x + other.width < x || p.y + other.height < y)
      }
    }
    for (const { source, target, bends } of paths) {
      const a = boxes.find(b => b.id === source)!, b = boxes.find(b => b.id === target)!
      assert.equal(a.parentId, b.parentId)
      if (vertical) assert.ok(a.position.y + a.height < b.position.y)
      else assert.ok(a.position.x + a.width < b.position.x)
      if (a.parentId) {
        const frame = boxes.find(n => n.id === a.parentId)!
        for (const { x, y } of bends) {
          assert.ok(x > frame.position.x && x < frame.position.x + frame.width)
          assert.ok(y > frame.position.y + 80 && y < frame.position.y + frame.height)
        }
      }
    }
    const collapsed = arrange(structureOf(root, ['c']), vertical)
    assert.deepEqual(collapsed.boxes.filter(b => b.parentId).map(b => b.id), ['c/a', 'c/b', 'c/c', 'c/d'])
    assert.equal(collapsed.paths.length, 10)
  })
}

test('layout identity only changes for structural edits in visible layers', () => {
  const root = sample()
  const key = structureOf(root, ['b'])
  const child = root.tasks[1].child!.tasks[1]
  child.title = 'Updated'
  child.status = 'running'
  child.progress = { current: 1, total: 10, stale: false, unit: '项', updated_at: '2026-10-01T00:00:00Z' }
  root.tasks[2].child!.tasks.push(task('hidden'))
  assert.equal(structureOf(root, ['b']), key)
  child.needs = []
  assert.notEqual(structureOf(root, ['b']), key)
})
