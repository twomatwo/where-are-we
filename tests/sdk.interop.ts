import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { loadFlow } from '../src/core/index.js'

test('Python producer, monitor and TypeScript consumer share one runtime protocol', ctx => {
  const project = mkdtempSync(join(tmpdir(), 'agentflow-python-'))
  ctx.after(() => rmSync(project, {recursive:true,force:true}))
  cpSync('examples/latency',join(project,'.agent-flow/workflows/latency'),{recursive:true})
  const scope = 'latency/flows/sampling'
  const initial = loadFlow(project,scope)
  const env = {...process.env, PYTHONDONTWRITEBYTECODE:'1', PYTHONPATH:resolve('python')}
  const python = process.env.PYTHON || 'python3'
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X4ZyyQAAAABJRU5ErkJggg=='
  writeFileSync(join(project,'image.png'),Buffer.from(png,'base64'))
  execFileSync(python,['-c',`
from where_are_we import Display
with Display("S02", flow="latency/flows/sampling") as ui:
    for t in ui.track(range(3)):
        ui.metric("耗时", t, "ms")
        ui.chart("趋势", t, x_label="批次", unit="%", threshold=2)
    ui.text("当前步骤", "核对结果")
    ui.table("样本", ["ID"], [[1]])
    ui.image("预览", "image.png")
`],{cwd:project,env})
  const updated = loadFlow(project,scope)
  const task = updated.tasks[1]
  assert.equal(task.displayError,undefined)
  assert.equal(task.status,'running')
  assert.equal(task.display?.stale,false)
  assert.deepEqual(task.display?.widgets.map(w=>w.type),['progress','metric','chart','text','table','image'])
  assert.deepEqual(task.display?.widgets[2],{type:'chart',label:'趋势',values:[0,1,2],x_label:'批次',unit:'%',threshold:2})
  assert.equal(initial.revision,updated.revision)
  execFileSync(python,['python/examples/monitor.py','S02','--flow',scope,'--project',project],
    {env,input:'discard\nstep=7 total=100 latency_ms=8.2\n'})
  const widget = loadFlow(project,scope).tasks[1].display?.widgets[0]
  assert.ok(widget?.type==='progress' && widget.current===7)
})
