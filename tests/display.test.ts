import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { loadFlow } from '../src/core/index.js'

function fixture(ctx: TestContext) {
  const project = mkdtempSync(join(tmpdir(), 'agentflow-display-'))
  ctx.after(() => rmSync(project, { recursive: true, force: true }))
  const dir = join(project, '.agent-flow/workflows/demo')
  const runtime = join(dir, 'runtime')
  function put(file: string, content: string | Buffer) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  const tasks = [{ id: 'x', state: 'running' }, { id: 'y', state: 'running' }, { id: 'wait' },
    { id: 'done', state: 'done', summary: '已交付' }, { id: 'parent', flow: 'flows/child' }]
  function plan(folder: string, id: string, items: object[], phase?: string) {
    const header = { version: 1, title: id, id, phase, tasks: items.map(t => ({ title: '采样', accept: '完成', ...t })) }
    put(join(folder, 'workflow.md'), '---\n' + JSON.stringify(header) + '\n---\n')
  }
  plan(dir, 'demo', tasks, 'active')
  plan(join(dir, 'flows/child'), 'child', [{ id: 'x', state: 'running' }])
  return {
    dir, runtime,
    write: (name: string, content: string | Buffer) => put(join(runtime, name), content),
    load: (include = true) => loadFlow(project, 'demo', undefined, include),
  }
}

const progress = { type: 'progress', label: '采样', current: 10, total: 10, unit: '次' }
const metric = { type: 'metric', label: '耗时', value: 3.14, unit: 'ms' }
const image = { type: 'image', label: '分布', src: 'result.png' }
const png = Buffer.from('89504e470d0a1a0a', 'hex')
function display(widgets: object[] = [metric], override = {}) {
  return JSON.stringify({ version: 1, widgets, updated_at: new Date().toISOString(), ...override })
}

test('all six widgets are transient and isolated to running leaves in their own scope', ctx => {
  const { write, load } = fixture(ctx)
  const { revision } = load()
  const widgets = [progress, metric, { type: 'chart', label: '趋势', values: [-5, 0, 12] },
    { type: 'text', label: '说明', text: '<b>文本</b>' },
    { type: 'table', label: '记录', columns: ['阶段', '耗时'], rows: [['采样', 3.14]] }]
  write('x/result.png', png)
  write('x/display.json', display([...widgets, image]))
  write('../flows/child/runtime/x/display.json', display([metric], { updated_at: '2020-10-10T12:30:45+08:00' }))
  for (const id of ['wait', 'done', 'parent']) write(id + '/display.json', '{')
  const { tasks, revision: next } = load()
  assert.equal(next, revision)
  assert.equal(tasks[0].status, 'running')
  assert.equal(tasks[0].display?.stale, false)
  assert.deepEqual(tasks[0].display?.widgets, [...widgets, { ...image, src: 'data:image/png;base64,' + png.toString('base64') }])
  for (const task of tasks.slice(1)) {
    assert.equal(task.display, undefined)
    assert.equal(task.displayError, undefined)
  }
  assert.equal(tasks[4].child?.tasks[0].display?.stale, true)
  assert.equal(load(false).tasks[0].display, undefined)
  assert.equal(load(false).tasks[4].child?.tasks[0].display, undefined)
})

test('legacy fallback only when display is absent, and errors do not affect sibling or revision', ctx => {
  const { write, load } = fixture(ctx)
  const { revision } = load()
  write('x.json', JSON.stringify({ ...progress, updated_at: new Date().toISOString() }))
  write('x/preview.png', png)
  assert.equal(load().tasks[0].progress?.current, 10)
  assert.equal(load(false).tasks[0].progress, undefined)
  write('y/display.json', display())
  write('x/display.json', display())
  assert.equal(load().tasks[0].progress, undefined)
  for (const raw of [
    '{', ' '.repeat(65537), display([], {}), display(Array(13).fill(metric)), display([metric], { version: 2 }),
    display([metric], { updated_at: '2025-10-11T12:00:00' }), display([metric], { stale: false }),
    display([{ type: 'html', label: '测试' }]), display([{ ...progress, current: 11 }]), display([{ ...progress, total: 0 }]),
    display([{ ...metric, label: ' ' }]), display([{ ...metric, value: 'x'.repeat(257) }]),
    display([{ type: 'text', label: '测试', text: 'x'.repeat(4097) }]),
    display([{ type: 'chart', label: '趋势', values: [] }]), display([{ type: 'chart', label: '趋势', values: Array(513).fill(1) }]),
    display([{ type: 'table', label: '表格', columns: ['列'], rows: [[1, 2]] }]),
  ]) {
    write('x/display.json', raw)
    const flow = load()
    assert.match(flow.tasks[0].displayError!, /runtime\/x\/display.json/)
    assert.equal(flow.tasks[0].progress, undefined)
    assert.ok(flow.tasks[1].display)
    assert.equal(flow.revision, revision)
  }
})

test('accept matching image signatures and reject paths, URLs, mismatches, and size overruns', ctx => {
  const { write, load } = fixture(ctx)
  for (const [src, mime, data] of [['a.JPG', 'jpeg', Buffer.from('ffd8ff', 'hex')], ['a.webp', 'webp', Buffer.from('RIFF0000WEBP')]] as const) {
    write('x/' + src, data)
    write('x/display.json', display([{ ...image, src }]))
    assert.deepEqual(load().tasks[0].display?.widgets[0], { ...image, src: 'data:image/' + mime + ';base64,' + data.toString('base64') })
  }
  write('x/result.png', '<svg/>')
  for (const src of ['https://host/a.png', '../a.png', '/a.png', 'a\\b.png', 'data:image/png;base64,abc', 'a.svg', 'missing.png', 'result.png']) {
    write('x/display.json', display([{ ...image, src }]))
    assert.ok(load().tasks[0].displayError)
  }
  const oversized = Buffer.alloc(1024 * 1024 + 1)
  png.copy(oversized)
  write('x/result.png', oversized)
  assert.match(load().tasks[0].displayError!, /1024 KiB/)
  write('x/result.png', oversized.subarray(0, -1))
  write('x/display.json', display([image, image, image]))
  assert.match(load().tasks[0].displayError!, /2 MiB/)
})

test('reject symlinks at every runtime path component', ctx => {
  for (const tail of ['', 'x', 'x/display.json', 'x/result.png']) {
    const { dir, runtime, write, load } = fixture(ctx)
    if (tail.endsWith('.png')) write('x/display.json', display([image]))
    const link = join(runtime, tail)
    mkdirSync(dirname(link), { recursive: true })
    symlinkSync(join(dir, 'workflow.md'), link)
    assert.match(load().tasks[0].displayError!, /符号链接/)
    assert.equal(load(false).tasks[0].displayError, undefined)
  }
})
