import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, cpSync, rmSync, renameSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { serve } from '../src/server/index.js'
import { loadFlow } from '../src/core/index.js'

function fixture(ctx: TestContext) {
  const project = mkdtempSync(join(tmpdir(), 'agentflow-serve-'))
  ctx.after(() => rmSync(project, {recursive:true, force:true}))
  return { project, root: join(project,'.agent-flow/workflows/latency') }
}
async function listen(project: string) {
  return serve(project, 0, resolve('web'))
}
async function subscribe(url: string) {
  const controller = new AbortController()
  const response = await fetch(url + '/events', {signal:controller.signal})
  assert.equal(response.headers.get('content-type'),'text/event-stream')
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  await reader.read()
  return {
    close: () => controller.abort(),
    async change() {
      const timer = setTimeout(() => controller.abort(), 3500)
      try {
        while (true) {
          const chunk = await reader.read()
          if (chunk.done) throw Error('连接提前关闭')
          if (chunk.value.includes('data: changed')) return
        }
      } finally { clearTimeout(timer) }
    }
  }
}

test('loopback server serves only the UI and validated read-only snapshots', async ctx => {
  const { project, root } = fixture(ctx)
  cpSync('examples/latency',root,{recursive:true})
  const app = await listen(project)
  try {
    const get = (path:string) => fetch(app.url + path)
    assert.match(await (await get('/')).text(),/Where Are We\? · 进展如何？/)
    assert.deepEqual(await (await get('/api/snapshot?flow=latency')).json(),loadFlow(project,'latency'))
    assert.equal((await get('/.agent-flow/workflows/latency/workflow.md')).status,404)
    assert.equal((await get('/api/snapshot?flow=..%2F..')).status,400)
    assert.equal((await fetch(app.url + '/api/flows',{method:'POST'})).status,405)
    assert.equal((await fetch(app.url + '/api/flows',{headers:{Origin:'https://elsewhere.invalid'}})).status,403)
  } finally { await app.close() }
})

test('SSE detects progress, atomic saves, invalid YAML and reconnects to the repaired flow', async ctx => {
  const { project, root } = fixture(ctx)
  cpSync('examples/latency',root,{recursive:true})
  const app = await listen(project)
  let client = await subscribe(app.url)
  try {
    const get = () => fetch(app.url + '/api/snapshot?flow=latency')
    const file = join(root,'workflow.md')
    const old = readFileSync(file, 'utf8')
    const rev = loadFlow(project,'latency').revision
    writeFileSync(join(root,'flows/sampling/runtime/S02.json'),JSON.stringify({
      current:7,total:9,unit:'次',updated_at:new Date().toISOString()
    }))
    await client.change()
    const flow = await (await get()).json()
    assert.equal(flow.revision,rev)
    assert.equal(flow.tasks[1].child.tasks[1].progress.current,7)
    const start = Date.now()
    writeFileSync(file + '.tmp',old.replace('推理延迟实验','新版实验'))
    renameSync(file + '.tmp',file)
    await client.change()
    assert.equal((await (await get()).json()).title,'新版实验')
    ctx.diagnostic('原子替换到重新获取快照 ' + (Date.now()-start) + ' ms')
    writeFileSync(file,'---\ninvalid: [\n---\n')
    await client.change()
    assert.equal((await get()).status,400)
    assert.match((await (await fetch(app.url+'/api/flows')).json())[0].error,/workflow.md/)
    client.close()
    writeFileSync(file,old)
    client = await subscribe(app.url)
    assert.deepEqual(await (await get()).json(),loadFlow(project,'latency'))
  } finally { client.close(); await app.close() }
})

test('start in an empty project, then create the first workflow', async ctx => {
  const {project,root} = fixture(ctx)
  const app = await listen(project)
  const client = await subscribe(app.url)
  try {
    assert.deepEqual(await (await fetch(app.url + '/api/flows')).json(),[])
    mkdirSync(root,{recursive:true})
    cpSync('examples/latency',root,{recursive:true})
    await client.change()
    assert.equal((await (await fetch(app.url + '/api/flows')).json())[0].id,'latency')
  } finally { client.close(); await app.close() }
})

test('project list is ephemeral, stable across argument order and isolates identical workflow IDs', async ctx => {
  const {project}=fixture(ctx)
  const roots=['one','two'].map(parent=>join(project,parent,'same'))
  for(const [i,dir] of roots.entries()){
    const dest=join(dir,'.agent-flow/workflows/mvp')
    cpSync('examples/mvp',dest,{recursive:true})
    const file=join(dest,'workflow.md')
    writeFileSync(file,readFileSync(file,'utf8').replace('「进展如何？」首版开发','工作流 '+i))
  }
  const app=await serve([...roots, roots[0]],0,resolve('web'))
  const client=await subscribe(app.url)
  let secondId=''
  try{
    const projects=await (await fetch(app.url+'/api/projects')).json()
    assert.deepEqual(projects.map((p:{name:string})=>p.name),['one/same','two/same'])
    assert.ok(!JSON.stringify(projects).includes(project))
    secondId=projects[1].id
    for(const [index,p] of projects.entries()){
      const list=await (await fetch(app.url+'/api/flows?project='+p.id)).json()
      assert.equal(list[0].title,'工作流 '+index)
    }
    assert.equal((await fetch(app.url+'/api/flows?project='+encodeURIComponent(roots[0]))).status,400)
    const get=async (query:string)=> (await fetch(app.url+'/api/snapshot?flow=mvp'+query)).json()
    const original=await get('')
    const file=join(roots[1],'.agent-flow/workflows/mvp/workflow.md')
    writeFileSync(file,readFileSync(file,'utf8').replace('工作流 1','第二个项目已更新'))
    await client.change()
    assert.equal((await get('&project='+secondId)).title,'第二个项目已更新')
    assert.deepEqual(await get(''),original)
  }finally{client.close();await app.close()}
  const again=await serve(roots.reverse(),0,resolve('web'))
  try{
    assert.equal((await (await fetch(again.url+'/api/projects')).json())[0].id,secondId)
  }finally{await again.close()}
})
