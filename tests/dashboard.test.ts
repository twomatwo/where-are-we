import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { build as buildWeb } from 'vite'
import { JSDOM, VirtualConsole } from 'jsdom'
import { main } from '../src/cli/index.js'
import { serve } from '../src/server/index.js'

test('React Flow receives live edits, preserves a last-good graph, navigates two levels and changes roots',async ctx=>{
  const project=mkdtempSync(join(tmpdir(),'agentflow-ui-'))
  ctx.after(()=>rmSync(project,{recursive:true,force:true}))
  const base=join(project,'.agent-flow/workflows')
  const scope=join(base,'latency/flows/sampling')
  const other=join(project,'other')
  const second=join(other,'.agent-flow/workflows/latency')
  cpSync('examples/latency',second,{recursive:true})
  const otherFile=join(second,'workflow.md')
  writeFileSync(otherFile,readFileSync(otherFile,'utf8').replace('推理延迟实验','另一份实验'))
  cpSync('examples',base,{recursive:true})
  mkdirSync(join(scope,'flows/batch'),{recursive:true})
  const scopeFile=join(scope,'workflow.md')
  writeFileSync(scopeFile, readFileSync(scopeFile,'utf8').replace('id: S03','id: S03\n    flow: flows/batch'))
  writeFileSync(join(scope,'flows/batch/workflow.md'),
    '---\nversion: 1\nid: batch\ntitle: 批量\ntasks: [{id: B1, title: 执行, accept: 完成采样}]\n---\n')
  // Exercise the production JSX transform. jsdom needs the emitted ES modules in one script.
  const webRoot=join(project,'web')
  await buildWeb({logLevel:'error',build:{outDir:webRoot}})
  const html=readFileSync(join(webRoot,'index.html'),'utf8')
  const entry=JSDOM.fragment(html).querySelector('script[type="module"]')?.getAttribute('src')
  assert.ok(entry)
  const bundle=await build({entryPoints:[join(webRoot,entry)],bundle:true,write:false,format:'iife'})
  let app=await serve([project,other],0,webRoot)
  const errors:string[]=[]
  const console=new VirtualConsole()
  console.on('jsdomError',e=>errors.push(e.message))
  console.on('error',e=>errors.push(String(e)))
  const dom=new JSDOM('<div id="root"></div>',{
    url:app.url+'/?flow=latency#T02',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:console
  })
  const w=dom.window
  const sources=new Set<EventSource>()
  ctx.after(async ()=>{
    for(const source of sources) source.close()
    w.close()
    await app.close()
  })
  // Real HTTP and SSE. jsdom has no layout engine, so provide sizes for React Flow.
  Object.assign(w,{
    structuredClone, AbortController,
    fetch:(url:string,init:RequestInit)=>fetch(new URL(url,app.url),init),
    EventSource:class extends EventSource{
      constructor(url:string){super(new URL(url,app.url));sources.add(this)}
      close(){sources.delete(this);super.close()}
    },
    ResizeObserver:class {observe(){} unobserve(){} disconnect(){}},
    DOMMatrixReadOnly:class {m22=1},
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})
  })
  for(const [key,value] of [['offsetWidth',1080],['offsetHeight',620]] as const){
    Object.defineProperty(w.HTMLElement.prototype,key,{get(){return value}})
  }
  w.eval(bundle.outputFiles[0].text)
  const find=(s:string)=>w.document.querySelector<HTMLElement>(s)
  const wait=async (fn:()=>unknown)=>{
    for(let i=0;i<160&&!fn()&&!errors.length;i++)await sleep(20)
    assert.deepEqual(errors,[])
    assert.ok(fn(),String(fn)+' '+find('#root')?.textContent?.slice(0,350))
  }
  await wait(()=>find('.live.online') && find('[data-id="T02"] .enter'))
  assert.ok(find('.brand')?.textContent?.includes('Where Are We?'))
  assert.ok(find('.brand')?.textContent?.includes('进展如何？'))
  assert.equal(w.document.title,'推理延迟实验 · Where Are We? · 进展如何？')
  // No ResizeObserver callback in this harness. The layout already knows all port positions.
  const checkEdges = (count:number) => {
    const paths = w.document.querySelectorAll<SVGPathElement>('.react-flow__edge-path')
    assert.equal(paths.length,count)
    for (const path of paths) {
      const d=path.getAttribute('d')!
      const coords=d.match(/^M ([\d.-]+) ([\d.-]+) .*L ([\d.-]+) ([\d.-]+)$/)
      assert.ok(coords,d)
      assert.doesNotMatch(d,/NaN|Infinity|undefined/)
      const [,x1,y1,x2,y2]=coords.map(Number)
      assert.ok(w.innerWidth < 850 ? y2 > y1 : x2 > x1,d)
      assert.ok(path.getAttribute('marker-end'))
      assert.ok(Number(path.style.strokeWidth)>0)
      assert.ok(['1','2'].includes(path.ownerSVGElement!.style.zIndex))
    }
  }
  checkEdges(5)
  const originalProject = (find('#project') as HTMLSelectElement).value
  const legend = (status:string) => find('.legend button.' + status)!
  const viewport = find('.react-flow__viewport')
  legend('blocked').click()
  await wait(()=>find('[data-id="T02"] .card.running.dimmed'))
  checkEdges(5)
  assert.ok(find('[data-id="T03"] .card.blocked:not(.dimmed)'))
  assert.equal(legend('blocked').getAttribute('aria-pressed'),'true')
  assert.equal(find('.react-flow__viewport'),viewport)
  assert.equal(w.location.hash,'#T02')
  legend('blocked').click()
  await wait(()=>!find('.card.dimmed'))
  const expand = () => find('[data-id="T02"] .expand')!.click()
  expand()
  await wait(()=>find('[data-id="T02/S02"] .choose'))
  assert.equal(find('.canvas-back'),null)
  checkEdges(9)
  assert.equal(find('[data-id="T02"]')!.style.zIndex,'0')
  assert.equal(find('[data-id="T02/S02"]')!.style.zIndex,'3')
  for(const width of [640,1080]){
    Object.defineProperty(w,'innerWidth',{value:width,configurable:true})
    w.dispatchEvent(new w.Event('resize'))
    await wait(()=>find('[data-id="T02/S02"] .react-flow__handle-'+(width<850?'bottom':'right')))
    checkEdges(9)
  }
  legend('running').click()
  await wait(()=>find('[data-id="T02/S01"] .card.done.dimmed'))
  assert.ok(find('[data-id="T02/S02"] .card.running:not(.dimmed)'))
  assert.ok(find('[data-id="T02"] .frame.running:not(.dimmed)'))
  legend('running').click()
  await wait(()=>!find('.card.dimmed'))
  // A blocker below a running group must remain visible in the overview.
  const batchFile=join(scope,'flows/batch/workflow.md')
  const batch=readFileSync(batchFile,'utf8')
  writeFileSync(batchFile,batch.replace('id: B1','id: B1, state: blocked, reason: 缺少样本'))
  await wait(()=>legend('blocked')?.textContent==='受阻 2')
  legend('blocked').click()
  await wait(()=>find('[data-id="T02/S02"] .card.running.dimmed'))
  assert.ok(find('[data-id="T02"] .frame.running:not(.dimmed) .enter .blocked'))
  assert.ok(find('[data-id="T02/S03"] .card.blocked:not(.dimmed)'))
  legend('blocked').click()
  writeFileSync(batchFile,batch)
  await wait(()=>legend('blocked')?.textContent==='受阻 1' && !find('.card.dimmed'))
  assert.equal(find('[data-id="T02"] .expand')!.getAttribute('aria-expanded'),'true')
  find('[data-id="T02/S02"] .choose')!.click()
  await wait(()=>w.location.hash==='#T02/S02' && find('aside[data-task="S02"]'))
  checkEdges(9)
  find('[data-id="T02"] .enter')!.click()
  await wait(()=>find('nav button.parent') && w.location.hash==='#S02')
  checkEdges(4)
  const back=find('.canvas > .canvas-back')!
  assert.equal(back.textContent,'返回上级')
  assert.equal(back.title,'返回「推理延迟实验」')
  back.click()
  await wait(()=>find('[data-id="T02/S02"] .choose[aria-pressed=true]'))
  assert.equal(find('.canvas-back'),null)
  checkEdges(9)
  expand()
  await wait(()=>!find('[data-id="T02/S02"]') && find('aside[data-task="T02"]'))
  checkEdges(5)
  find('[data-id="T02"] .enter')!.click()
  await wait(()=>find('aside[data-task="S02"]')?.textContent?.includes('64.2%'))
  assert.equal(w.location.hash,'#S02')
  const pane=find('.react-flow__viewport')!
  const progress=join(scope,'runtime/S02.json')
  writeFileSync(progress,JSON.stringify({current:80,total:100,unit:'次',updated_at:'2020-01-01T01:00:00Z'}))
  await wait(()=>find('aside .stale')?.textContent?.includes('80.0%'))
  checkEdges(4)
  writeFileSync(progress,'{')
  await wait(()=>find('aside .progress-error'))
  assert.equal(find('.react-flow__viewport'),pane)
  const folder=join(scope,'runtime/S02')
  mkdirSync(folder,{recursive:true})
  const image=join(folder,'preview.png')
  writeFileSync(image,Buffer.from('89504e470d0a1a0a','hex'))
  const display=join(folder,'display.json')
  writeFileSync(display,JSON.stringify({version:1,updated_at:new Date().toISOString(),widgets:[
    {type:'progress',label:'样本',current:4,total:10,unit:'项'},
    {type:'metric',label:'平均延迟',value:4.5,unit:'ms'},
    {type:'chart',label:'延迟趋势',values:[7,5,4]},
    {type:'table',label:'结果',columns:['耗时'],rows:[[10]]},
    {type:'text',label:'配置',text:'<em>保留原文</em>'},
    {type:'image',label:'检查图',src:'preview.png'}
  ]}))
  await wait(()=>w.document.querySelectorAll('aside .widget').length===6)
  assert.ok(!find('aside .progress-error'))
  assert.match(find('.widget p')!.textContent!,/<em>/)
  assert.ok(find('.widget polyline') && find('.widget td'))
  const preview=find('.widget img')!.getAttribute('src')
  writeFileSync(image,Buffer.from('89504e470d0a1a0a01','hex'))
  await wait(()=>find('.widget img')?.getAttribute('src')!==preview)
  writeFileSync(display,'{')
  await wait(()=>find('aside .display-error'))
  assert.equal(find('.react-flow__viewport'),pane)
  const original=readFileSync(scopeFile,'utf8')
  writeFileSync(scopeFile,'---\ninvalid: [\n---\n')
  await wait(()=>find('.error-banner'))
  assert.equal(find('.react-flow__viewport'),pane)
  writeFileSync(scopeFile,original.replace('单样本推理','恢复后的单样本推理'))
  await wait(()=>!find('.error-banner') && find('aside h2')?.textContent?.startsWith('恢复后'))
  find('[data-id="S03"] .enter')!.click()
  await wait(()=>find('aside[data-task="B1"]'))
  assert.equal(w.document.querySelectorAll('nav button').length,2)
  assert.equal(find('nav button.parent'),find('nav button:last-of-type'))
  assert.equal(find('.canvas-back')!.title,'返回「延迟采样」')
  find('.canvas-back')!.click()
  await wait(()=>find('aside[data-task="S03"]'))
  find('nav button')!.click()
  await wait(()=>find('aside[data-task="T02"]'))
  ctx.mock.method(globalThis.console,'log',()=>{})
  legend('blocked').click()
  await wait(()=>find('.card.dimmed'))
  await main(['resume','latency','T03'],project)
  await wait(()=>find('[data-id="T03"] .running') && !find('.card.dimmed') && !legend('blocked'))
  assert.equal(find('aside')!.dataset.task,'T02')
  const port=Number(new URL(app.url).port)
  await app.close()
  await wait(()=>find('.live.offline') && find('.error-banner'))
  await main(['done','latency','T03','--summary','复核完成'],project)
  app=await serve([project,other],port,webRoot)
  await wait(()=>find('.live.online') && !find('.error-banner') && find('[data-id="T03"] .done'))
  const select=find('#workflow') as HTMLSelectElement
  // Switch immediately on mount. A delayed URL update must not undo the next choice.
  select.value='mvp'
  select.dispatchEvent(new w.Event('change',{bubbles:true}))
  await wait(()=>find('aside[data-task="M1"]'))
  assert.equal(w.location.hash,'#M1')
  assert.equal(w.document.querySelectorAll('.card.draft').length,5)
  select.value='survey'
  select.dispatchEvent(new w.Event('change',{bubbles:true}))
  await wait(()=>find('aside[data-task="R02"] .trend-plot'))
  assert.equal(w.location.hash,'#R02')
  const chart=find('.trend-plot')!
  assert.equal(find('.trend-axis')!.textContent,'批次')
  assert.deepEqual(Array.from(w.document.querySelectorAll('.trend-y span'),s=>s.textContent),['2%','1%','0%'])
  assert.match(find('.trend-summary')!.textContent!,/最低 0.4%最高 1.8%阈值 2%/)
  assert.match(find('.trend-head')!.textContent!,/最新/)
  assert.equal(chart.getAttribute('aria-valuetext'),'批次 24 · 0.6%')
  chart.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',bubbles:true}))
  await wait(()=>chart.getAttribute('aria-valuetext')==='批次 1 · 0.4%')
  Object.defineProperty(chart,'getBoundingClientRect',{value:()=>({left:0,width:230})})
  chart.dispatchEvent(new w.MouseEvent('pointermove',{bubbles:true,clientX:90}))
  await wait(()=>chart.getAttribute('aria-valuetext')==='批次 10 · 1.8%')
  const changeProject=(id:string)=>{
    const projectSelect=find('#project') as HTMLSelectElement
    projectSelect.value=id
    projectSelect.dispatchEvent(new w.Event('change',{bubbles:true}))
  }
  changeProject((find('#project') as HTMLSelectElement).options[1].value)
  await wait(()=>find('h1')?.textContent==='另一份实验')
  assert.ok(find('[data-id="T03"] .blocked'))
  expand()
  await wait(()=>find('[data-id="T02/S01"]'))
  changeProject(originalProject)
  await wait(()=>find('h1')?.textContent==='推理延迟实验' && find('[data-id="T03"] .done'))
  assert.equal(find('[data-id="T02/S01"]'),null)
  assert.equal(new URL(w.location.href).searchParams.get('project'),originalProject)
})
