import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createDemo } from '../src/server/demo.js'
import { loadFlow } from '../src/core/index.js'

test('English demo keeps both projects in English through the review cycle', () => {
  const demo = createDemo(resolve('examples'), 'en')
  const [project, lab] = demo.roots
  try {
    for (const tick of [0, 5, 13, 18, 28, 30, 33, 36]) {
      demo.render(tick)
      const survey = loadFlow(project, 'survey')
      const flows = [survey, loadFlow(lab, 'latency'), loadFlow(lab, 'mvp')]
      assert.doesNotMatch(JSON.stringify(flows), /\p{Script=Han}/u)
      if (tick === 5) assert.equal(survey.tasks[2].reason, 'Missing device model')
      if (tick === 30) assert.equal(survey.tasks[3].status, 'ready')
    }
  } finally { demo.dispose() }
})

test('demo isolates the examples, replays review and releases the report only after verification', () => {
  const fixture = 'examples/survey/runtime/R02/display.json'
  const original = readFileSync(fixture, 'utf8')
  const demo = createDemo(resolve('examples'))
  const [project, lab] = demo.roots
  const snapshot = () => loadFlow(project, 'survey')
  try {
    const first = snapshot()
    assert.equal(first.tasks[1].display?.stale, false)
    assert.equal(loadFlow(lab, 'latency/flows/sampling').tasks[1].progress?.stale, false)
    demo.render(2)
    assert.equal(snapshot().revision, first.revision)
    demo.render(5)
    assert.equal(snapshot().blocked, 1)
    demo.render(13)
    assert.equal(snapshot().tasks[2].status, 'running')
    demo.render(28)
    const tasks = snapshot().tasks
    const [progress, chart] = tasks[1].display!.widgets
    assert.ok(progress.type === 'progress' && progress.current === progress.total)
    assert.ok(chart.type === 'chart' && chart.values.length === progress.current)
    assert.equal(tasks[3].status, 'waiting')
    demo.render(30)
    assert.equal(snapshot().tasks[3].status, 'ready')
    assert.ok(existsSync(join(project, snapshot().tasks[1].artifacts![0])))
    demo.render(33)
    assert.equal(snapshot().tasks[3].status, 'running')
    demo.render(36)
    assert.equal(snapshot().revision, first.revision)
    assert.equal(readFileSync(fixture, 'utf8'), original)
  } finally { demo.dispose() }
  assert.ok(demo.roots.every(path => !existsSync(path)))
})
