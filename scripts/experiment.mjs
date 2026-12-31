import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parsePlan } from '../dist/node/core/format.js'
import { loadFlow } from '../dist/node/core/index.js'

export function experiment(lang) {
  const t = (zh, en) => lang === 'en' ? en : zh
  const samples = t('个样本', 'samples')
  const steps = {
    T01: { start: 0, end: 4, total: 4, unit: t('项检查', 'checks'),
      summary: t('基准输出一致，已记录运行环境。', 'Baseline reproduced. Environment recorded.') },
    S01: { start: 4, end: 8, total: 100, unit: t('次', 'runs'),
      summary: t('完成 100 次预热，无异常。', '100 warm-up runs without errors.') },
    S02: { start: 8, end: 20, total: 10000, unit: samples,
      summary: t('已保存 10,000 个单样本延迟记录。', 'Saved 10,000 single-input measurements.'),
      values: [13, 12, 11, 11.5, 10.7, 10.9, 11.2, 10.4, 11, 10.5, 10.7, 10.6] },
    S03: { start: 10, end: 24, total: 10000, unit: samples,
      summary: t('已保存 10,000 个批量延迟记录，每批 8 个样本。', 'Saved 10,000 measurements at batch size 8.'),
      values: [39, 37, 35, 36.5, 35.1, 34.4, 35, 34.3, 33, 34.1, 33.7, 33.1, 33.3, 33.2] },
    T03: { blocked: 4, start: 14, end: 25, total: 22, unit: t('次', 'runs'),
      summary: t('单卡峰值 7.8 GB，双卡每卡峰值 4.6 GB。', 'Peak per GPU fell from 7.8 GB to 4.6 GB with two GPUs.'),
      values: [6.3, 7.6, 7.8, 7.7, 7.8, 4.1, 4.3, 4.5, 4.4, 4.6, 4.5] },
    S04: { start: 24, end: 28, total: 6, unit: t('个分位数', 'percentiles'),
      summary: t('单样本 P95 为 12.4 ms，批量为 38.6 ms。', 'P95 was 12.4 ms for single inputs and 38.6 ms for batches.') },
    T04: { start: 28, end: 33, total: 5, unit: t('项对比', 'comparisons'),
      summary: t('批量推理的 P95 更高，双卡分摊了显存占用。', 'Batching raised P95 latency. Splitting work across GPUs reduced memory per GPU.') },
    T05: { start: 33, end: 37, total: 4, unit: t('节', 'sections'),
      summary: t('实验报告已交付，包含复现命令、20,000 条采样记录和显存对照结果。',
        'Report delivered with reproduction commands, 20,000 latency samples and GPU memory results.'),
      artifacts: ['results/report.md'] }
  }
  // Move the spotlight independently of the parallel tasks.
  const scenes = [[0, 'T01'], [4, 'T02/S01'], [8, 'T02/S02'], [12, 'T03'],
    [20, 'T02/S03'], [24, 'T02/S04'], [28, 'T04'], [33, 'T05']]

  function render(dir, { state, summary, reason, artifacts, ...task }, second) {
    if (task.flow) return task
    const step = steps[task.id]
    const { start, end, unit, total, values } = step
    if (second >= end) return { ...task, state: 'done', summary: step.summary, artifacts: step.artifacts ?? artifacts }
    if (second < start) return step.blocked !== undefined && second >= step.blocked ? { ...task, state: 'blocked', reason } : task
    const elapsed = second - start + 1
    const current = Math.floor(total * elapsed / (end - start))
    const widgets = [{ type: 'progress', label: task.title, current, total, unit }]
    if (values) {
      const memory = task.id === 'T03'
      widgets.push({ type: 'chart', label: memory ? t('每卡显存', 'Memory per GPU') : t('推理延迟', 'Latency'),
        values: values.slice(0, elapsed), unit: memory ? 'GB' : 'ms' })
    }
    if (task.id === 'T04') widgets.push({
      type: 'table', label: t('推理延迟 (ms)', 'Latency (ms)'),
      columns: [t('批量大小', 'Batch size'), 'P50', 'P95', 'P99'],
      rows: [[1, 10.6, 12.4, 14.1], [8, 33.2, 38.6, 42.5]]
    })
    const runtime = join(dir, 'runtime', task.id)
    mkdirSync(runtime, { recursive: true })
    writeFileSync(join(runtime, 'display.json'), JSON.stringify({ version: 1, updated_at: new Date().toISOString(), widgets }))
    return { ...task, state: 'running' }
  }

  // Reuse the real dependency resolver and widget validation in an isolated project.
  const project = mkdtempSync(join(tmpdir(), 'where-are-we-'))
  try {
    const plans = ['latency', 'latency/flows/sampling'].map(path => {
      const dir = join(project, '.agent-flow/workflows', path)
      mkdirSync(dir, { recursive: true })
      const file = join('examples', path, t('workflow.md', 'workflow.en.md'))
      const { body, ...plan } = parsePlan(readFileSync(file, 'utf8'))
      return { dir, body, plan }
    })
    const frames = []
    for (let second = 0; second <= steps.T05.end; second++) {
      for (const { dir, plan, body } of plans) {
        const tasks = plan.tasks.map(task => render(dir, task, second))
        const phase = plan.phase && second === steps.T05.end ? 'archived' : plan.phase
        writeFileSync(join(dir, 'workflow.md'), '---\n' + JSON.stringify({ ...plan, phase, tasks }) + '\n---\n' + body)
      }
      const focus = scenes.findLast(([time]) => second >= time)[1]
      frames.push({ focus, flow: loadFlow(project, 'latency') })
    }
    const json = JSON.stringify(frames, (key, value) => key === 'updated_at' ? '' : value)
    if (json.includes(project)) throw Error('Unexpected absolute path in demo')
    return json
  } finally { rmSync(project, { recursive: true, force: true }) }
}
