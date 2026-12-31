import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const read = name => readFileSync(join('site-dist', name), 'utf8')
for (const lang of ['en', 'zh']) {
  const html = read(lang === 'en' ? 'index.html' : 'zh.html')
  assert.ok(html.includes('lang="' + (lang === 'en' ? 'en' : 'zh-CN') + '"'))
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(url.startsWith('./'), 'Asset paths must work under a repository subdirectory')
    assert.ok(read(url).length)
  }
  const raw = read('experiment-' + lang + '.json')
  if (lang === 'en') assert.doesNotMatch(raw, /\p{Script=Han}/u)
  const frames = JSON.parse(raw)
  assert.equal(frames[0].focus, 'T01')
  assert.equal(frames[0].flow.done, 0)
  const history = new Map()
  let parallel = false
  for (const { flow, focus } of frames) {
    const [, sampling, memory, analysis, report] = flow.tasks
    assert.equal(sampling.child.path, 'latency/flows/sampling')
    const [, single, batch] = sampling.child.tasks
    if ([single, batch, memory].every(task => task.status === 'running')) parallel = true
    if (sampling.status !== 'done' || memory.status !== 'done') assert.equal(analysis.status, 'waiting')
    if (analysis.status !== 'done') assert.equal(report.status, 'waiting')
    const selected = focus.split('/').reduce((node, id) =>
      (node.child ?? node).tasks.find(task => task.id === id), flow)
    assert.ok(['running', 'blocked', 'done'].includes(selected.status))
    for (const task of [...flow.tasks, ...sampling.child.tasks]) {
      if (task.child) continue
      const states = history.get(task.id) ?? new Set()
      states.add(task.status)
      history.set(task.id, states)
      assert.equal(task.displayError, undefined)
      if (task.status === 'running') assert.equal(task.display.widgets[0].type, 'progress')
    }
  }
  assert.ok(parallel)
  assert.deepEqual([...history.get('T03')], ['waiting', 'blocked', 'running', 'done'])
  assert.equal(history.size, 8)
  for (const [id, states] of history) assert.ok(states.has('running') && states.has('done'), id)
  assert.equal(frames.at(-1).focus, 'T05')
  assert.equal(frames.at(-1).flow.done, 5)
  assert.equal(frames.at(-1).flow.phase, 'archived')
}
for (const asset of readdirSync('site-dist/assets').filter(name => name.endsWith('.js'))) {
  assert.doesNotMatch(read('assets/' + asset), /EventSource|\/api\/snapshot|\/api\/projects/)
}
console.log('Verified standalone site in English and Chinese.')
