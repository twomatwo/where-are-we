import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Languages, Pause, Play, RotateCcw } from 'lucide-react'
import type { Flow } from '../src/types'
import { Board, scopeKey } from '../web/Board'
import { useRoute } from '../web/data'
import { english, t } from '../web/language'
import mark from '../web/where-are-we.svg?no-inline'
import './style.css'

type Snapshot = { focus: string; flow: Flow }
const repo = 'https://github.com/twomatwo/where-are-we'

function frame(source: Flow): Flow {
  const copy = structuredClone(source)
  const now = new Date().toISOString()
  function update(flow: Flow) {
    for (const task of flow.tasks) {
      if (task.child) update(task.child)
      if (task.display) task.display.updated_at = now
      if (task.progress) task.progress.updated_at = now
    }
  }
  update(copy)
  return copy
}

function Demo({ frames }: { frames: Snapshot[] }) {
  const address = useRoute()
  const [second, setSecond] = useState(0)
  const [run, setRun] = useState(0)
  const [paused, setPaused] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches)
  const finished = second === frames.length - 1
  const snapshot = frames[second]
  const root = useMemo(() => frame(snapshot.flow), [snapshot])
  const langURL = (english ? './zh.html' : './') + location.search + location.hash
  useEffect(() => {
    if (paused || finished) return
    const timer = setInterval(() => setSecond(s => Math.min(s + 1, frames.length - 1)), 1000)
    return () => clearInterval(timer)
  }, [paused, finished, frames, run])

  function replay() {
    address.navigate(root.path, '', true, '')
    setSecond(0)
    setPaused(false)
    setRun(r => r + 1)
  }

  // Old links to the retired example open the full experiment.
  const route = address.path === 'survey' ? { ...address, path: root.path, task: '' } : address
  const path = route.path || root.path
  return <>
    <header>
      <div className="brand">
        <img src={mark} width="38" height="38" alt="" />
        <span>{t('进展如何？', 'Where Are We?')}</span>
        <b>{t('模拟演示', 'Demo')}</b>
      </div>
      <div className="transport" role="group" aria-label={t('模拟演示控制', 'Demo controls')}>
        {!finished && <button className="play" onClick={() => setPaused(!paused)}>
          {paused ? <><Play />{t('播放', 'Play')}</> : <><Pause />{t('暂停', 'Pause')}</>}
        </button>}
        <button className="replay" onClick={replay}><RotateCcw />{t('重放', 'Replay')}</button>
      </div>
      <div className="links">
        <a href={langURL} lang={english ? 'zh-CN' : 'en'}><Languages />{english ? '中文' : 'EN'}</a>
        <a href={repo} target="_blank" rel="noopener">GitHub <ArrowUpRight /></a>
      </div>
    </header>
    <main>
      <Board key={run + scopeKey('', path)} root={root} project="" address={route}
        presentation={path === root.path ? { focus: snapshot.focus, expanded: ['T02'] } : undefined} />
    </main>
  </>
}

const app = createRoot(document.getElementById('root')!)
app.render(<div className="empty">{t('载入演示…', 'Loading demo…')}</div>)
fetch(english ? './experiment-en.json' : './experiment-zh.json')
  .then(response => {
    if (!response.ok) throw Error(response.statusText)
    return response.json()
  })
  .then(frames => app.render(<Demo frames={frames} />))
  .catch(() => app.render(<div className="empty" role="alert">
    {t('演示加载失败。', 'Could not load the demo.')} <button onClick={() => location.reload()}>{t('重试', 'Retry')}</button>
  </div>))
