import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { createDemo } from '../dist/node/server/demo.js'
import { loadFlow } from '../dist/node/core/index.js'

// Only replay the checked-in examples, never a developer's local workflow directory.
const outDir = resolve('site-dist')
await build({
  configFile: resolve('vite.config.ts'), root: resolve('site'), base: './',
  publicDir: false, build: { outDir, emptyOutDir: true }
})
copyFileSync('LICENSE', outDir + '/LICENSE.txt')
copyFileSync('dist/THIRD_PARTY_NOTICES.txt', outDir + '/THIRD_PARTY_NOTICES.txt')
const html = readFileSync(outDir + '/index.html', 'utf8')
writeFileSync(outDir + '/zh.html', html.replace('lang="en"', 'lang="zh-CN"')
  .replace('Where Are We? · Interactive demo', '进展如何？ · 交互演示')
  .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="体验模拟的 AI 任务看板，查看实时进度、阻塞原因和嵌套子流程。">'))

for (const lang of ['en', 'zh']) {
  const demo = createDemo(resolve('examples'), lang)
  try {
    const [review, lab] = demo.roots
    const survey = [], latency = []
    for (let second = 0; second < 90; second++) {
      demo.render(second)
      if (second < 36) survey.push(loadFlow(review, 'survey'))
      latency.push(loadFlow(lab, 'latency'))
    }
    // The browser timestamps each simulated observation at playback time.
    const json = JSON.stringify({survey, latency}, (key, value) => key === 'updated_at' ? '' : value)
    if (json.includes(demo.roots[0]) || json.includes(demo.roots[1])) throw Error('Unexpected absolute path in demo')
    writeFileSync(outDir + '/demo-' + lang + '.json', json)
  } finally { demo.dispose() }
}
