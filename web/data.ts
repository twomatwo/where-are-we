import { t } from './language'
import { useEffect, useState } from 'react'
import type { Entry, Flow, Project } from '../src/types'

async function get<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || response.statusText)
  return data
}

export function useSnapshot(requested: string, id: string) {
  const [projects, setProjects] = useState<Project[]>([])
  const project = requested || projects[0]?.id || ''
  const [entries, setEntries] = useState<{ project: string; list: Entry[] }>()
  const [snapshot, setSnapshot] = useState<{ project: string; flow: Flow }>()
  const [error, setError] = useState('')
  const [live, setLive] = useState<'connecting' | 'online' | 'offline'>('connecting')
  const [loaded, setLoaded] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => setError(''), [requested, id])

  useEffect(() => {
    const session = new AbortController()
    const { signal } = session
    let busy = false
    let queued = false
    setLoaded(false)
    async function refresh() {
      if (signal.aborted) return
      // Finish the current read even when progress reports arrive faster than HTTP.
      // A burst only needs one trailing read of the most recent snapshot.
      if (busy) {
        queued = true
        return
      }
      busy = true
      queued = false
      try {
        const available = await get<Project[]>('/api/projects', signal)
        if (signal.aborted) return
        setProjects(available)
        const project = requested || available[0]?.id
        if (!project || !available.some(p => p.id === project)) {
          setEntries(undefined)
          setSnapshot(undefined)
          throw Error(t('项目不可用，请切换项目。', 'Project unavailable. Choose another project.'))
        }
        const query = new URLSearchParams({ project })
        const list = await get<Entry[]>('/api/flows?' + query, signal)
        if (signal.aborted) return
        setEntries({ project, list })
        const flow = id || list[0]?.id
        if (flow) {
          query.set('flow', flow)
          const value = await get<Flow>('/api/snapshot?' + query, signal)
          if (signal.aborted) return
          setSnapshot({ project, flow: value })
        } else setSnapshot(undefined)
        setError('')
      } catch (e) {
        if (!signal.aborted) setError(e instanceof Error ? e.message : String(e))
      } finally {
        busy = false
        if (!signal.aborted) {
          setLoaded(true)
          if (queued) void refresh()
        }
      }
    }
    const source = new EventSource('/events')
    source.onopen = () => { setLive('online'); refresh() }
    source.onmessage = refresh
    source.onerror = () => setLive('offline')
    refresh()
    return () => { session.abort(); source.close() }
  }, [requested, id, retry])

  const list = entries?.project === project ? entries.list : []
  const root = id || list[0]?.id
  return {
    projects, project, entries: list,
    snapshot: snapshot?.project === project && snapshot.flow.id === root ? snapshot.flow : undefined,
    error, live, loaded, refresh: () => setRetry(n => n + 1),
  }
}

function route() {
  const query = new URLSearchParams(location.search)
  return { project: query.get('project') || '', path: query.get('flow') || '', task: location.hash.slice(1) }
}

export function useRoute() {
  const [address, setAddress] = useState(route)
  useEffect(() => {
    const update = () => setAddress(route())
    window.addEventListener('popstate', update)
    window.addEventListener('hashchange', update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener('hashchange', update)
    }
  }, [])
  function navigate(path: string, task = '', replace = false, project = address.project) {
    const query = []
    if (project) query.push('project=' + encodeURIComponent(project))
    if (path) query.push('flow=' + path.split('/').map(encodeURIComponent).join('/'))
    const href = '?' + query.join('&') + (task ? '#' + task : '')
    if (replace) history.replaceState(null, '', href)
    else history.pushState(null, '', href)
    setAddress({ project, path, task })
  }
  return { ...address, navigate }
}

/** Resolve using the latest tree so nested views never hold on to old task objects. */
export function ancestors(root: Flow, path: string) {
  const trail = [root]
  let flow = root
  while (flow.path !== path) {
    const next = flow.tasks.find(t => t.child && (path === t.child.path || path.startsWith(t.child.path + '/')))
    if (!next?.child) break
    flow = next.child
    trail.push(flow)
  }
  return trail
}
