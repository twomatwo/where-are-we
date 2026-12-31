import { createServer, type ServerResponse } from 'node:http'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { watch } from 'chokidar'
import { openProjects } from './projects.js'
import { listFlows, loadFlow } from '../core/index.js'

const staticRoot = fileURLToPath(new URL('../../web/', import.meta.url))
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }

export async function serve(input: string | readonly string[], port = 4310, webRoot = staticRoot, lang: 'en' | 'zh' = 'zh') {
  const registry = openProjects(input)
  if (!existsSync(join(webRoot, 'index.html'))) throw Error('缺少看板资源，请先运行 npm run build')
  const clients = new Set<ServerResponse>()
  const app = createServer((req, res) => {
    const json = (status: number, data: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    res.setHeader('cache-control', 'no-store')
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    res.setHeader('content-security-policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    const host = req.headers.host
    if ((host !== '127.0.0.1:' + req.socket.localPort && host !== 'localhost:' + req.socket.localPort) ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return json(403, {error: '只允许本机同源访问'})
    }
    if (req.method !== 'GET') return json(405, {error: '仅支持 GET'})
    try {
      const url = new URL(req.url!, 'http://' + host)
      if (url.pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', connection: 'keep-alive' })
        res.write('retry: 1200\n\n')
        clients.add(res)
        res.on('close', () => clients.delete(res))
        return
      }
      if (url.pathname === '/api/projects') return json(200, registry.projects)
      if (url.pathname === '/api/flows') return json(200, listFlows(registry.select(url.searchParams.get('project'))))
      if (url.pathname === '/api/snapshot') {
        const path = url.searchParams.get('flow')
        if (!path) throw Error('需要 flow 参数')
        return json(200, loadFlow(registry.select(url.searchParams.get('project')), path))
      }
      // Only Vite's flat asset directory and the HTML shell are public.
      const name = url.pathname === '/' ? '/index.html' : url.pathname
      if (name !== '/index.html' && !/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css|svg)$/.test(name))
        return json(404, {error: '没有该资源'})
      const content = readFileSync(join(webRoot, name))
      const ext = name.split('.').pop() as keyof typeof mime
      res.writeHead(200, {'content-type': mime[ext] + '; charset=utf-8'})
      if (ext === 'html' && lang === 'en') {
        res.end(content.toString('utf8').replace('lang="zh-CN"', 'lang="en"')
          .replace('Where Are We? · 进展如何？', 'Where Are We?'))
      } else res.end(content)
    } catch (err) {
      json(400, {error: (err as Error).message})
    }
  })
  const watcher = watch(registry.watchPaths, {
    ignoreInitial: true, followSymlinks: false, atomic: 60,
    ignored: (file, stat) => !!stat?.isFile() && !/\.(md|json|png|jpe?g|webp)$/i.test(file)
  })
  let timer: NodeJS.Timeout | undefined
  const invalidate = () => {
    // Throttle bursts without starving continuously changing progress files.
    timer ??= setTimeout(() => {
      timer = undefined
      for (const client of clients) client.write('data: changed\n\n')
    }, 65)
  }
  watcher.on('all', invalidate)
  try {
    await once(watcher, 'ready')
    watcher.on('error', err => console.error('文件监听异常', err))
    app.listen(port, '127.0.0.1')
    await once(app, 'listening')
  } catch (err) {
    clearTimeout(timer)
    await watcher.close()
    throw err
  }
  const pulse = setInterval(() => {
    for (const client of clients) client.write(': heartbeat\n\n')
  }, 15000)
  const address = app.address()
  if (!address || typeof address === 'string') throw Error('无法确定服务地址')
  return {
    url: 'http://127.0.0.1:' + address.port,
    async close() {
      clearInterval(pulse)
      clearTimeout(timer)
      for (const client of clients) client.end()
      await Promise.all([watcher.close(), new Promise<void>(resolve => app.close(() => resolve()))])
    }
  }
}
