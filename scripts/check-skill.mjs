// Start the built ZIP away from the source tree so missing dependencies fail here.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const {version} = JSON.parse(readFileSync('package.json','utf8'))
const cwd = mkdtempSync(join(tmpdir(), 'check-skill-'))
try {
  execFileSync('unzip', ['-q', resolve('releases/where-are-we-skill-' + version + '.zip')], {cwd})
  assert.equal(readFileSync(join(cwd,'where-are-we/LICENSE'),'utf8'),readFileSync('LICENSE','utf8'))
  assert.equal(readFileSync('python/LICENSE','utf8'),readFileSync('LICENSE','utf8'))
  const cli = join(cwd,'where-are-we/scripts/bin/where-are-we.js')
  const run = (...args) => execFileSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'}).trim()
  assert.equal(run('--version'),version)
  assert.match(run('--help'),/where-are-we \[--project/)
  assert.match(readFileSync(join(cwd,'where-are-we/SKILL.md'),'utf8'),/^name: where-are-we$/m)
  run('init','smoke')
  assert.equal(JSON.parse(run('status','smoke','--json')).phase,'draft')
  assert.ok(existsSync(join(cwd,'where-are-we/scripts/THIRD_PARTY_NOTICES.txt')))
  const child = spawn(process.execPath,[cli,'demo','--lang','en','--port','0'],{cwd,stdio:['ignore','pipe','inherit']})
  const exited = once(child,'exit')
  const timeout = setTimeout(() => child.kill('SIGKILL'), 15000)
  try {
    let url
    for await (const line of createInterface({input:child.stdout})) {
      url = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (url) break
    }
    assert.ok(url,'Demo exited before printing its local URL')
    const get = async path => {
      const response = await fetch(url + path,{signal:AbortSignal.timeout(3000)})
      assert.equal(response.status,200)
      return response
    }
    const html = await (await get('/')).text()
    assert.ok(html.includes('<html lang="en">'))
    assert.ok(html.includes('<title>Where Are We?</title>'))
    const icon = html.match(/href="(\/assets\/[^"]+\.svg)"/)?.[1]
    assert.ok(icon)
    assert.match(await (await get(icon)).text(), /<svg/)
    const asset = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
    assert.ok(asset)
    await (await get(asset)).arrayBuffer()
    const progress = async () => {
      const flow = await (await get('/api/snapshot?flow=survey')).json()
      assert.equal(flow.title, 'Sample quality review')
      return flow.tasks[1].display.widgets[0].current
    }
    const initial = await progress()
    await delay(1300)
    assert.ok(await progress() > initial)
  } finally {
    child.kill('SIGTERM')
    const [code] = await exited
    clearTimeout(timeout)
    assert.equal(code,0)
  }
  console.log('Standalone skill verified',version)
} finally {
  rmSync(cwd,{recursive:true,force:true})
}
