import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stringify } from 'yaml'
import { parsePlan } from '../core/format.js'

function replace(path: string, content: string) {
  writeFileSync(path + '.tmp', content, {flag:'wx'})
  renameSync(path + '.tmp', path)
}

// Only replay inside disposable projects. The normal server stays read-only.
export function createDemo(examples: string, lang: 'en' | 'zh' = 'zh') {
  const en = lang === 'en'
  const base = mkdtempSync(join(tmpdir(), 'where-are-we-demo-'))
  const roots = [join(base, en ? 'Data review' : '数据复核'), join(base, en ? 'Lab' : '实验室')]
  const dispose = () => rmSync(base, {recursive:true, force:true})
  try {
    for (const name of ['survey', 'latency', 'mvp']) {
      const dest = join(roots[name === 'survey' ? 0 : 1], '.agent-flow/workflows', name)
      cpSync(join(examples, name), dest, {recursive:true})
      if (en) {
        const dirs = name === 'latency' ? [dest, join(dest,'flows/sampling')] : [dest]
        for (const dir of dirs) cpSync(join(dir,'workflow.en.md'), join(dir,'workflow.md'))
      }
    }
    const survey = join(roots[0], '.agent-flow/workflows/survey')
    const file = join(survey, 'workflow.md')
    const sample = join(roots[1], '.agent-flow/workflows/latency/flows/sampling/runtime/S02.json')
    const display = join(survey, 'runtime/R02/display.json')
    const {body, ...original} = parsePlan(readFileSync(file, 'utf8'))
    const rates = [0.4,0.8,0.6,1.2,0.6,1,1.4,1.6,1.2,1.8,1,0.8,0.8,0.4,1,0.8,1.2,0.6,1.4,0.4,
      1,0.6,0.8,0.6,1,1.6,1.2,0.8,1.4,1.2,1.8,1,1.2,0.8,0.4,0.6,1.2,0.6,0.8,0.4]
    let previous = ''
    function render(tick: number) {
      const second = tick % 36
      const current = Math.min(12 + second, rates.length)
      const updated_at = new Date().toISOString()
      replace(sample, JSON.stringify({current: 1000 + (tick % 90) * 100, total:10000, unit:en ? 'runs' : '次', updated_at}))
      replace(display, JSON.stringify({version:1, updated_at, widgets:[
        {type:'progress', label:en ? 'Reviewed' : '已复核', current, total:rates.length, unit:en ? 'batches' : '批'},
        {type:'chart', label:en ? 'Anomaly rate' : '每批异常率', x_label:en ? 'Batch' : '批次', unit:'%', threshold:2, values:rates.slice(0,current)}
      ]}))
      const plan = structuredClone(original)
      const [, check, notes, report] = plan.tasks
      if (second >= 5 && second < 13) {
        notes.state = 'blocked'
        notes.reason = en ? 'Missing device model' : '等待补录设备型号'
      } else if (second >= 18) {
        notes.state = 'done'
        notes.summary = en ? 'Device model added' : '已补齐采集记录'
      }
      // Keep 100% visible before the simulated review unlocks the report.
      if (second >= 30) {
        check.state = 'done'
        check.summary = en ? '40 batches passed. The highest anomaly rate was 1.8%, below the 2% threshold.' : '40 批均通过复核。最高异常率为 1.8%，未超过 2% 复核线。'
        check.artifacts = ['batches.csv']
      }
      if (second >= 33) report.state = 'running'
      const next = JSON.stringify(plan)
      if (next !== previous) {
        const intro = en
          ? '36-second demo · See how batch checks and missing device details affect the report.'
          : '模拟演示 · 每 36 秒重播。观察 R02 的异常率和 R03 的阻塞如何影响报告。'
        replace(file, '---\n' + stringify(plan) + '---\n' + intro + '\n' + body)
        previous = next
      }
    }
    writeFileSync(join(roots[0], 'batches.csv'), 'batch,anomaly_percent\n' + rates.map((v,i) => [i+1,v].join(',')).join('\n') + '\n')
    render(0)
    return {roots, render, dispose}
  } catch (error) {
    dispose()
    throw error
  }
}
