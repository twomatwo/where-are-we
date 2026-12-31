#!/usr/bin/env node
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const args = process.argv.slice(2)
if (args[0] === 'demo') args.splice(0, 1, 'serve', '--demo')
try {
  let project = process.cwd()
  const opt = args.findIndex(arg => arg === '--project' || arg.startsWith('--project='))
  if (opt >= 0) {
    const raw = args[opt] === '--project' ? args.splice(opt, 2)[1] : args.splice(opt, 1)[0].slice(10)
    if (!raw || raw.startsWith('--')) throw Error('--project 需要项目根目录')
    project = resolve(raw)
  }
  if (args.length === 1 && ['--version', '-v'].includes(args[0])) {
    const {readFileSync} = await import('node:fs')
    console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url),'utf8')).version)
  } else if (args[0] === 'serve') {
    const { values, positionals } = parseArgs({args: args.slice(1), allowPositionals:true, options: {
      lang: {type:'string',default:'zh'}, port: {type:'string',default:'4310'}, demo: {type:'boolean'}, help: {type:'boolean',short:'h'}
    }})
    if (values.help) {
      console.log('where-are-we serve [DIR ... | --project DIR | --demo] [--lang en|zh] [--port 4310]  仅监听 127.0.0.1，端口 0 表示自动选择')
    } else {
      if (!/^\d+$/.test(values.port) || Number(values.port) > 65535) throw Error('端口应为 0 到 65535 的整数')
      if (positionals.length && (opt >= 0 || values.demo)) throw Error('请使用目录列表、--project 或 --demo 中的一种方式')
      if (!['en', 'zh'].includes(values.lang)) throw Error('--lang must be en or zh')
      const english = values.lang === 'en'
      const { serve } = await import('../dist/node/server/index.js')
      if (values.demo && opt >= 0) throw Error('演示模式使用独立临时目录，不能同时指定 --project')
      const demo = values.demo
        ? (await import('../dist/node/server/demo.js')).createDemo(fileURLToPath(new URL('../examples/', import.meta.url)), values.lang)
        : undefined
      const roots = demo?.roots ?? (positionals.length ? positionals.map(p => resolve(p)) : [project])
      const app = await serve(roots, Number(values.port), undefined, values.lang).catch(error => {
        demo?.dispose()
        throw error
      })
      let tick = 0
      let closing = false
      async function close() {
        if (closing) return
        closing = true
        clearInterval(timer)
        try { await app.close() } finally { demo?.dispose() }
      }
      const timer = demo && setInterval(() => {
        try { demo.render(++tick) } catch (error) {
          console.error(error)
          process.exitCode = 1
          void close()
        }
      }, 1000)
      if (demo) console.log(english ? 'Simulated review · Replays every 36 seconds. Press Ctrl+C to stop.' : '模拟演示 · 每 36 秒重播数据复核，Ctrl+C 退出。')
      console.log((english ? 'Where Are We?  ' : 'Where Are We? · 进展如何？  ') + app.url + '  ·  ' + roots.join('  ·  '))
      for (const signal of ['SIGINT','SIGTERM']) process.once(signal, close)
    }
  } else {
    const { main } = await import('../dist/node/cli/index.js')
    await main(args, project)
  }
} catch (err) {
  const error = err.code === 'EADDRINUSE' ? '端口已占用，请指定 --port 0 自动选择空闲端口' : err.message
  console.error(args.includes('--json') ? JSON.stringify({error}) : 'Where Are We? · 进展如何？ · ' + error)
  process.exitCode = 1
}
