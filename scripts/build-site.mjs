import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { experiment } from './experiment.mjs'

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
  writeFileSync(outDir + '/experiment-' + lang + '.json', experiment(lang))
}
