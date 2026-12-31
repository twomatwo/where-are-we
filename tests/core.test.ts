import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { listFlows, loadFlow, parseMarkdown, safeDir } from '../src/core/index.js'

function fixture(ctx: TestContext) {
  const project = mkdtempSync(join(tmpdir(), 'agentflow-core-'))
  ctx.after(() => rmSync(project, { recursive: true, force: true }))
  const base = join(project, '.agent-flow', 'workflows')
  function put(name: string, data: string) {
    mkdirSync(dirname(join(base, name)), { recursive: true })
    writeFileSync(join(base, name), data)
  }
  function plan(path: string, tasks: object[], phase = 'active') {
    const header = { version: 1, id: basename(path), title: '测试',
      phase: path.includes('/') ? undefined : phase,
      tasks: tasks.map(t => ({ title: '任务', accept: '验收', ...t })) }
    put(path + '/workflow.md', '---\n' + JSON.stringify(header) + '\n---\n正文\n')
  }
  return { project, base, put, plan, load: (path = 'root') => loadFlow(project, path) }
}

const complete = { state: 'done', summary: '已有成果' }
const blocked = { state: 'blocked', reason: '缺少资源' }

test('front matter retains comments and the exact body, with errors on the original line', () => {
  const body = '\r\n# 标题\r\n---\r\n正文\r\n'
  const { doc, body: actual } = parseMarkdown('---\r\ntitle: 测试 # comment\r\n---\r\n' + body)
  assert.equal(actual, body)
  assert.match(String(doc), /# comment/)
  assert.equal(parseMarkdown('---\nx: 1\n---').body, '')
  assert.throws(() => parseMarkdown('---\nx: 1\nx: 2\n---'), /line 3/)
  assert.throws(() => parseMarkdown('---\nx: 1'), /结束/)
  assert.throws(() => parseMarkdown('---\nx: &s pending\ny: *s\n---'), /别名.*s/)
})

test('sample statuses, isolated broken entry, shared revision, and optional details', ctx => {
  const { project, base, load, put } = fixture(ctx)
  assert.deepEqual(listFlows(project), [])
  cpSync('examples/latency', join(base, 'latency'), { recursive: true })
  put('broken/workflow.md', '---\ntasks: [[\n---')
  const entries = listFlows(project)
  assert.match(entries[0].error!, /broken\/workflow.md.*line/)
  assert.equal(entries[1].phase, 'active')
  const root = load('latency')
  assert.equal(root.done, 1)
  assert.equal(root.blocked, 1)
  assert.deepEqual(root.tasks.map(t => t.status), ['done', 'running', 'blocked', 'waiting', 'waiting'])
  const scope = 'latency/flows/sampling'
  assert.deepEqual(load(scope), root.tasks[1].child)
  assert.equal(load(scope).revision, root.revision)
  assert.equal(load(scope).tasks[1].progress?.current, 6420)
  put('latency/tasks/T03.md', '- [ ] 显存对照\n')
  assert.equal(load('latency').tasks[2].detail, '- [ ] 显存对照\n')
  assert.notEqual(load(scope).revision, root.revision)
})

test('two nested levels inherit parent gates and release an out-of-order join only when done', ctx => {
  const { plan, load } = fixture(ctx)
  const inner = 'root/flows/a/flows/b'
  const tasks = [{ id: 'join', needs: ['a', 'c'] }, { id: 'a', flow: 'flows/a', needs: ['gate'] },
    { id: 'c', ...complete }, { id: 'gate' }]
  plan('root', tasks, 'draft')
  plan('root/flows/a', [{ id: 'a', flow: 'flows/b' }])
  plan(inner, [{ id: 'a' }, { id: 'b' }])
  assert.equal(load(inner).tasks[0].status, 'draft')
  plan('root', tasks)
  assert.equal(load(inner).tasks[0].status, 'waiting')
  assert.equal(load().tasks[1].status, 'waiting')
  plan(inner, [{ id: 'a', state: 'running' }])
  assert.throws(() => load(inner), /#a.*root#gate/)
  plan(inner, [{ id: 'a' }, { id: 'b' }])
  plan('root', [...tasks.slice(0, 3), { id: 'gate', ...complete }])
  assert.equal(load(inner).tasks[0].status, 'ready')
  plan(inner, [{ id: 'a', ...complete }, { id: 'b' }])
  assert.equal(load().tasks[1].status, 'running')
  assert.equal(load().tasks[0].status, 'waiting')
  plan(inner, [{ id: 'a', state: 'running' }, { id: 'b', ...blocked }])
  assert.equal(load().tasks[1].status, 'running')
  assert.equal(load().blocked, 1)
  plan(inner, [{ id: 'a', ...blocked }, { id: 'b', ...blocked }])
  assert.equal(load().tasks[1].status, 'blocked')
  assert.equal(load().blocked, 2)
  plan(inner, [{ id: 'a', ...complete }, { id: 'b', ...complete }])
  assert.equal(load().tasks[0].status, 'ready')
  assert.equal(load().done, 3)
  plan('root', [...tasks, { id: 'bad', needs: ['missing'] }])
  assert.throws(() => load(inner), /bad.*missing/)
})

test('invalid or stale progress is local and never changes revision or completion', ctx => {
  const { plan, put, load } = fixture(ctx)
  plan('root', [{ id: 'x', state: 'running' }, { id: 'y' }])
  const { revision } = load()
  assert.equal(load().tasks[0].progress, undefined)
  assert.equal(load().tasks[0].progressError, undefined)
  put('root/runtime/x.json', '{')
  assert.match(load().tasks[0].progressError!, /runtime\/x.json/)
  const record = { current: 10, total: 10, unit: '次', updated_at: new Date(0).toISOString() }
  put('root/runtime/x.json', JSON.stringify(record))
  put('root/runtime/y.json', '{')
  assert.equal(load().tasks[0].progress?.stale, true)
  assert.equal(load().tasks[0].status, 'running')
  assert.equal(load().tasks[1].progressError, undefined)
  put('root/runtime/x.json', JSON.stringify({ ...record, updated_at: new Date().toISOString() }))
  assert.equal(load().tasks[0].progress?.stale, false)
  for (const invalid of [{ current: -1 }, { current: 11 }, { total: 0 }, { updated_at: 'bad' }]) {
    put('root/runtime/x.json', JSON.stringify({ ...record, ...invalid }))
    assert.match(load().tasks[0].progressError!, /runtime\/x.json/)
    assert.equal(load().revision, revision)
  }
})

test('a partially complete idle branch does not hide a blocker in another branch', ctx => {
  const { plan, load } = fixture(ctx)
  plan('root', [{ id: 'parent', flow: 'flows/first' }])
  plan('root/flows/first', [{ id: 'a', ...blocked }, { id: 'b', flow: 'flows/second' }])
  const path = 'root/flows/first/flows/second'
  plan(path, [{ id: 'x', ...complete }, { id: 'y' }])
  assert.equal(load().tasks[0].child?.tasks[1].status, 'running')
  assert.equal(load().tasks[0].status, 'blocked')
  plan(path, [{ id: 'x', ...complete }, { id: 'y', state: 'running' }])
  assert.equal(load().tasks[0].status, 'running')
  assert.equal(load().blocked, 1)
})

test('rejects invalid graphs, fields, phases and unreferenced directories', ctx => {
  const { plan, load } = fixture(ctx)
  const bad: [object[], RegExp][] = [
    [[{ id: 'x' }, { id: 'x' }], /重复.*x/],
    [[{ id: 'x', needs: ['z'] }], /x.*未知依赖.*z/],
    [[{ id: 'x', needs: ['y'] }, { id: 'y', needs: ['x'] }], /依赖环.*x.*y.*x/],
    [[{ id: 'x', state: 'done' }], /summary.*x/],
    [[{ id: 'x', state: 'blocked' }], /reason.*x/],
    [[{ id: 'x', flow: 'flows/a', state: 'running' }], /state.*x/],
    [[{ id: 'x', flow: 'flows/a' }, { id: 'y', flow: 'flows/a' }], /重复引用/],
    [[{ id: 'x', flow: 'flows/../x' }], /flow.*x/],
    [[{ id: 'x', artifacts: ['../secret'] }], /artifacts.*x/]
  ]
  for (const [tasks, message] of bad) {
    plan('root', tasks)
    assert.throws(() => load(), message)
  }
  plan('root', [{ id: 'x' }], 'archived')
  assert.throws(() => load(), /归档/)
  plan('root', [{ id: 'x', ...complete }], 'archived')
  plan('root/flows/orphan', [{ id: 'x' }])
  assert.throws(() => load('root/flows/orphan'), /没有引用/)
})

test('rejects traversal and symlinks from the project metadata directory to individual files', ctx => {
  const { project, base, plan, load } = fixture(ctx)
  plan('root', [{ id: 'x' }])
  for (const path of ['../root', '/root', 'root/flows/..', 'root//x', 'root/other/x', 'root\\x'])
    assert.throws(() => safeDir(project, path), /无效/)
  symlinkSync(project, join(base, 'root/tasks'))
  assert.throws(() => load(), /符号链接/)
  mkdirSync(join(base, 'other'))
  symlinkSync(join(base, 'root/workflow.md'), join(base, 'other/workflow.md'))
  assert.throws(() => safeDir(project, 'other'), /符号链接/)
  const nested = join(project, 'nested')
  mkdirSync(nested)
  symlinkSync(join(project, '.agent-flow'), join(nested, '.agent-flow'))
  assert.throws(() => safeDir(nested, 'root'), /符号链接/)
})
