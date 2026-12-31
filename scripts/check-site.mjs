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
  const raw = read('demo-' + lang + '.json')
  if (lang === 'en') assert.doesNotMatch(raw, /\p{Script=Han}/u)
  const { survey, latency } = JSON.parse(raw)
  assert.equal(survey.length, 36)
  assert.equal(survey[9].tasks[2].status, 'blocked')
  const bar = survey[28].tasks[1].display.widgets[0]
  assert.equal(bar.current, bar.total)
  assert.equal(survey[28].tasks[3].status, 'waiting')
  assert.equal(survey[30].tasks[3].status, 'ready')
  assert.equal(latency.length, 90)
  latency.forEach((flow, i) => {
    assert.equal(flow.tasks[2].status, 'blocked')
    const child = flow.tasks[1].child
    assert.equal(child.path, 'latency/flows/sampling')
    assert.equal(child.tasks[1].progress.current, 1000 + i * 100)
  })
}
for (const asset of readdirSync('site-dist/assets').filter(name => name.endsWith('.js'))) {
  assert.doesNotMatch(read('assets/' + asset), /EventSource|\/api\/snapshot|\/api\/projects/)
}
console.log('Verified standalone site in English and Chinese.')
