import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, ChartNoAxesCombined, Languages, Layers, Pause, Play, RotateCcw } from 'lucide-react'
import type { Flow } from '../src/types'
import { Board, scopeKey } from '../web/Board'
import { useRoute } from '../web/data'
import { english, t } from '../web/language'
import mark from '../web/where-are-we.svg?no-inline'
import './style.css'

type Examples = Record<'survey' | 'latency', Flow[]>
type Address = ReturnType<typeof useRoute>
const repo = 'https://github.com/twomatwo/where-are-we'
const sampling = 'latency/flows/sampling'

function clock(second: number) {
  return Math.floor(second / 60) + ':' + String(second % 60).padStart(2, '0')
}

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

function Player({ frames, address }: { frames: Flow[]; address: Address }) {
  const [second, setSecond] = useState(0)
  const [playing, setPlaying] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const root = useMemo(() => frame(frames[second]), [frames, second])
  const review = root.id === 'survey'
  const { navigate, path } = address
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setSecond(s => (s + 1) % frames.length), 1000)
    return () => clearInterval(timer)
  }, [playing, frames])
  function jump(to: number, task: string) {
    setPlaying(false)
    setSecond(to)
    navigate(root.path, task)
  }
  const toggle = playing ? t('暂停演示', 'Pause demo') : t('播放演示', 'Play demo')
  const restart = t('重新播放', 'Restart demo')
  return <>
    <div className="player" role="group" aria-label={t('模拟演示控制', 'Demo controls')}>
      <div className="transport">
        <button className="play" title={toggle} aria-label={toggle} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause /> : <Play />}
        </button>
        <button title={restart} aria-label={restart} onClick={() => { setSecond(0); setPlaying(true) }}>
          <RotateCcw />
        </button>
        <input type="range" aria-label={t('演示进度', 'Demo timeline')} min={0} max={frames.length - 1}
          value={second} aria-valuetext={clock(second)} onChange={e => { setPlaying(false); setSecond(e.target.valueAsNumber) }}
          style={{backgroundSize: (second / (frames.length - 1) * 100) + '% 100%'}} />
        <span>{clock(second)} / {clock(frames.length)}</span>
      </div>
      <div className="moments">
        {review ? <>
          <button onClick={() => jump(9, 'R03')}>{t('查看阻塞', 'See blocker')}</button>
          <button onClick={() => jump(28, 'R02')}>{t('跳到 100%', 'Jump to 100%')}</button>
        </> : <>
          <button onClick={() => navigate(path === sampling ? 'latency' : sampling, path === sampling ? 'T02/S02' : 'S02')}>
            {path === sampling ? t('返回全图', 'Full graph') : t('进入采样', 'Open sampling')}
          </button>
          <button onClick={() => navigate('latency', 'T03')}>{t('查看阻塞', 'See blocker')}</button>
        </>}
      </div>
    </div>
    <main>
      <Board key={scopeKey('', path || root.path)} root={root} project="" address={address} />
    </main>
  </>
}

function Demo({ examples }: { examples: Examples }) {
  const address = useRoute()
  const nested = address.path === 'latency' || address.path === sampling
  const id = nested ? 'latency' : 'survey'
  const langURL = (english ? './zh.html' : './') + location.search + location.hash
  return <>
    <header>
      <div className="brand">
        <img src={mark} width="38" height="38" alt="" />
        <span>{t('进展如何？', 'Where Are We?')}</span>
        <b>{t('模拟演示', 'Demo')}</b>
      </div>
      <div className="cases" role="group" aria-label={t('切换案例', 'Choose a demo')}>
        <button aria-pressed={!nested} onClick={() => address.navigate('survey', 'R02')}>
          <ChartNoAxesCombined />{t('数据复核', 'Batch review')}
        </button>
        <button aria-pressed={nested} onClick={() => address.navigate('latency', 'T02/S02')}>
          <Layers />{t('嵌套实验', 'Nested workflow')}
        </button>
      </div>
      <div className="links">
        <a href={langURL} lang={english ? 'zh-CN' : 'en'}><Languages />{english ? '中文' : 'EN'}</a>
        <a href={repo} target="_blank" rel="noopener">GitHub <ArrowUpRight /></a>
      </div>
    </header>
    <Player key={id} address={address} frames={examples[id]} />
  </>
}

const app = createRoot(document.getElementById('root')!)
app.render(<div className="empty">{t('载入演示…', 'Loading demo…')}</div>)
fetch(english ? './demo-en.json' : './demo-zh.json')
  .then(response => {
    if (!response.ok) throw Error(response.statusText)
    return response.json()
  })
  .then(examples => app.render(<Demo examples={examples} />))
  .catch(() => app.render(<div className="empty" role="alert">
    {t('演示加载失败。', 'Could not load the demo.')} <button onClick={() => location.reload()}>{t('重试', 'Retry')}</button>
  </div>))
