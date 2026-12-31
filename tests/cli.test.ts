import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import {
  appendFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
  rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { promisify } from 'node:util'
import { main } from '../src/cli/index.js'
import { loadFlow } from '../src/core/index.js'

function fixture(t: TestContext) {
  const project = mkdtempSync(join(tmpdir(), 'agentflow-cli-'))
  t.after(() => rmSync(project, { recursive: true, force: true }))
  const home = join(project, '.agent-flow', 'workflows')
  const logs: string[] = []
  t.mock.method(console, 'log', (text: string) => { logs.push(text) })
  async function cli(...args: string[]) {
    await main([...args, '--json'], project)
    return JSON.parse(logs.pop()!)
  }
  return { project, home, cli, logs }
}

test('offline draft, approval, blockage, delivery and archive preserve Markdown', async t => {
  const { project, home, cli, logs } = fixture(t)
  assert.deepEqual(await cli('list'), [])
  const draft = await cli('init', 'sample')
  assert.equal(draft.phase, 'draft')
  assert.equal((await cli('list'))[0].id, 'sample')
  assert.deepEqual(await cli('next', 'sample'), [])
  const dir = join(home, 'sample')
  const file = join(dir, 'workflow.md')
  const original = readFileSync(file, 'utf8')
  await assert.rejects(cli('init', 'sample'), /已存在/)
  await assert.rejects(cli('approve', 'sample'), /--rev/)
  await assert.rejects(cli('start', 'sample', 'T01'), /active/)
  assert.equal(readFileSync(file, 'utf8'), original)

  const body = '\r\n# 写入记录\r\n---\r\n末尾没有换行  '
  const source = original.slice(0, original.lastIndexOf('---') + 4)
    .replace('id: T01', 'id: T01 # 交付').replaceAll('\n', '\r\n') + body
  writeFileSync(file, source)
  await assert.rejects(cli('approve', 'sample', '--rev', draft.revision), /冲突/)
  const status = await cli('status', 'sample')
  assert.equal(status.revision, (await cli('validate', 'sample')).revision)
  const active = await cli('approve', 'sample', '--rev', status.revision)
  assert.equal(active.phase, 'active')
  await assert.rejects(cli('archive', 'sample'), /完成/)
  await assert.rejects(cli('done', 'sample', 'T01', '--summary', 'ok'), /running/)
  assert.equal((await cli('next', 'sample'))[0].id, 'T01')
  await cli('start', 'sample', 'T01')
  await assert.rejects(cli('start', 'sample', 'T01'), /ready/)
  await assert.rejects(cli('block', 'sample', 'T01', '--reason', '   '), /--reason/)
  const blocked = await cli('block', 'sample', 'T01', '--reason', '缺少样例')
  assert.equal(blocked.tasks[0].reason, '缺少样例')
  assert.equal(blocked.blocked, 1)
  const resumed = await cli('resume', 'sample', 'T01')
  assert.equal(resumed.tasks[0].reason, undefined)
  assert.equal(resumed.tasks[0].status, 'running')
  await assert.rejects(cli('done', 'sample', 'T01'), /--summary/)
  await assert.rejects(cli('done', 'sample', 'T01', '--summary', 'ok', '--artifact', '../bad'), /相对路径/)
  assert.equal(loadFlow(project, 'sample').revision, resumed.revision)
  const done = await cli('done', 'sample', 'T01', '--summary', '完成: #1', '--artifact', 'a', '--artifact', 'b')
  assert.deepEqual(done.tasks[0].artifacts, ['a', 'b'])
  assert.equal(done.tasks[0].summary, '完成: #1')
  const archived = await cli('archive', 'sample', '--rev', done.revision)
  assert.equal(archived.phase, 'archived')
  assert.deepEqual(archived, loadFlow(project, 'sample'))
  await assert.rejects(cli('start', 'sample', 'T01'), /active/)
  assert.deepEqual(readdirSync(dir), ['workflow.md'])
  const saved = readFileSync(file, 'utf8')
  assert.ok(saved.includes('# 交付'))
  assert.ok(saved.endsWith(body))
  await main(['status', 'sample'], project)
  assert.ok(logs.pop()!.includes(archived.revision))
})

test('init rejects traversal and symlinks at every level', async t => {
  const { project, home, cli } = fixture(t)
  await assert.rejects(cli('init', '../bad'), /ID/)
  const dest = join(project, 'outside')
  mkdirSync(dest)
  for (const path of [join(project, '.agent-flow'), home, join(home, 'sample')]) {
    symlinkSync(dest, path, 'dir')
    await assert.rejects(cli('init', 'sample'), /符号链接|已存在/)
    assert.deepEqual(readdirSync(dest), [])
    unlinkSync(path)
    mkdirSync(path)
  }
})

test('next lists only executable leaves and edits observe the whole root revision', async t => {
  const { project, home, cli } = fixture(t)
  const root = join(home, 'latency')
  cpSync('examples/latency', root, { recursive: true })
  const child = 'latency/flows/sampling'
  const tasks = await cli('next', 'latency')
  assert.deepEqual(tasks.map((task: { path: string; id: string }) => [task.path, task.id]), [[child, 'S03']])
  await assert.rejects(cli('start', 'latency', 'T02'), /子流程/)
  await assert.rejects(cli('start', 'latency', 'T04'), /waiting/)
  const before = loadFlow(project, child).revision
  appendFileSync(join(root, 'workflow.md'), '\n计划已修改')
  await assert.rejects(cli('start', child, 'S03', '--rev', before), /冲突/)
  const after = await cli('start', child, 'S03')
  assert.equal(after.revision, loadFlow(project, 'latency').revision)
  assert.deepEqual(await cli('next', 'latency'), [])
})

test('separate processes updating different files at the same revision cannot both succeed', async t => {
  const { project, home } = fixture(t)
  const root = join(home, 'latency')
  cpSync('examples/latency', root, { recursive: true })
  const rev = loadFlow(project, 'latency').revision
  const entry = new URL('../src/cli/index.ts', import.meta.url)
  const code = `import { main } from '${entry}'; await main(process.argv.slice(2), process.argv[1])`
  const run = (...args: string[]) => promisify(execFile)(process.execPath, [
    '--import', 'tsx', '--input-type=module', '-e', code, project, ...args, '--rev', rev, '--json',
  ])
  const results = await Promise.allSettled([
    run('resume', 'latency', 'T03'),
    run('start', 'latency/flows/sampling', 'S03'),
  ])
  const success = results.filter(r => r.status === 'fulfilled')
  assert.equal(success.length, 1)
  assert.match(results.find(r => r.status === 'rejected')!.reason.stderr, /冲突/)
  const current = loadFlow(project, 'latency')
  assert.equal(current.revision, JSON.parse(success[0].value.stdout).revision)
  assert.deepEqual(readdirSync(root).filter(f => /\.(tmp|lock)$/.test(f)), [])
})

test('waiting for a root lock rechecks external edits, even without an explicit --rev', async t => {
  const { home, cli } = fixture(t)
  const root = join(home, 'latency')
  cpSync('examples/latency', root, { recursive: true })
  const lock = join(root, '.agentflow.lock')
  writeFileSync(lock, '')
  const change = cli('start', 'latency/flows/sampling', 'S03')
  appendFileSync(join(root, 'workflow.md'), '\n外部编辑')
  unlinkSync(lock)
  await assert.rejects(change, /冲突/)
  assert.equal((await cli('next', 'latency'))[0].id, 'S03')
})

test('help, malformed commands and unsupported flags leave the project intact', async t => {
  const { project, cli, logs } = fixture(t)
  await main(['--help'], project)
  assert.match(logs.pop()!, /approve ID --rev/)
  await assert.rejects(cli('unknown'), /--help/)
  await assert.rejects(cli('init', 'one', 'two'), /参数/)
  await assert.rejects(cli('init', 'one', '--summary', 'ok'), /--summary/)
  await assert.rejects(cli('start', 'one', 'T01', '--rev', 'a', '--rev', 'b'), /--rev/)
  assert.deepEqual(readdirSync(project), [])
})

test('task context shows direct dependencies, parent gates and references without runtime payloads', async t => {
  const { home, cli, project, logs } = fixture(t)
  const root = join(home, 'latency')
  cpSync('examples/latency', root, {recursive:true})
  const path = 'latency/flows/sampling'
  const file = join(home,path,'workflow.md')
  const source = readFileSync(file,'utf8')
  writeFileSync(file, source.replace('id: S02','id: S02\n    references: [docs/input.md]'))
  const context = await cli('context',path,'S02')
  assert.equal(context.owners[0].id,'T02')
  assert.deepEqual(context.owners[0].upstream[0].artifacts,['results/environment.txt'])
  assert.equal(context.upstream[0].id,'S01')
  assert.equal(context.downstream[0].id,'S04')
  assert.deepEqual(context.task.references,['docs/input.md'])
  assert.ok(!JSON.stringify(context).includes('6420'))
  assert.equal(context.revision,(await cli('status','latency')).revision)
  await main(['context',path,'S02'],project)
  assert.match(logs.pop()!,/docs\/input.md/)
  await assert.rejects(cli('context','latency','S02'),/找不到/)
  await assert.rejects(cli('context','latency/../outside','T01'),/找不到/)
  writeFileSync(file,source.replace('id: S02','id: S02\n    references: [../input.md]'))
  await assert.rejects(cli('context',path,'S02'),/相对路径/)
})
