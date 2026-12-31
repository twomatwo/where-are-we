import { t, locale } from './language'
import { useEffect, useId, useState } from 'react'
import { Activity, ChartNoAxesCombined, TriangleAlert } from 'lucide-react'
import type { Display, Progress, Task, Widget } from '../src/types'
import './widgets.css'

type Timestamp = Pick<Display, 'updated_at' | 'stale'>
function useStale({ updated_at, stale }: Timestamp) {
  const expires = Date.parse(updated_at) + 300_000
  const [now, setNow] = useState(Date.now)
  const expired = stale || now > expires
  useEffect(() => {
    if (expired) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(1, expires - Date.now() + 1)))
    return () => window.clearTimeout(timer)
  }, [expires, expired, now])
  return expired
}

const timestamp = (iso: string) => new Date(iso).toLocaleString(locale, { hour12: false })
function number(value: number) {
  const magnitude = Math.abs(value)
  return magnitude >= 1e12 || (magnitude > 0 && magnitude < 1e-6)
    ? value.toExponential(3)
    : value.toLocaleString(locale, { maximumSignificantDigits: 12 })
}

function Gauge({ progress: p, label, expired }: {
  progress: Pick<Progress, 'current' | 'total' | 'unit'>; label: string; expired?: boolean
}) {
  return <>
    <span className="line">
      <span>{expired ? t('进度已过期', 'Progress is stale') : `${number(p.current)} / ${number(p.total)} ${p.unit}`}</span>
      <b>{(p.current / p.total * 100).toFixed(1)}%</b>
    </span>
    <progress aria-label={label} value={p.current} max={p.total} />
  </>
}

export function Meter({ progress: p, compact = false }: { progress: Progress; compact?: boolean }) {
  const stale = useStale(p)
  const updated = timestamp(p.updated_at)
  return <span className={'meter' + (stale ? ' stale' : '')} title={t('最后上报 ', 'Updated ') + updated}>
    <Gauge progress={p} label={t('任务进度', 'Task progress')} expired={compact && stale} />
    {!compact && <small>{stale && t('进度已过期 · ', 'Stale · ')}{t('最后上报 ', 'Updated ')}{updated}</small>}
  </span>
}

function Summary({ display }: { display: Display }) {
  const stale = useStale(display)
  const progress = display.widgets.find(w => w.type === 'progress')
  const metric = display.widgets.find(w => w.type === 'metric')
  if (progress) return <span className={'meter card-info' + (stale ? ' stale' : '')} title={progress.label}>
    <Gauge progress={progress} label={progress.label} expired={stale} />
  </span>
  if (stale) return <span className="hint card-info stale"><TriangleAlert />{t('数据已过期', 'Stale data')}</span>
  return <span className="hint card-info"><Activity /><span>{metric
    ? <>{metric.label} <b>{metric.value} {metric.unit}</b></>
    : display.widgets[0].label}</span></span>
}

export function CardInfo({ task }: { task: Task }) {
  if (task.displayError) return <span className="hint display-error"><TriangleAlert />{t('运行数据无效', 'Invalid run data')}</span>
  return task.display ? <Summary display={task.display} /> : null
}

type Curve = Extract<Widget, {type: 'chart'}>

function Trend({ values, label, x_label: axis = t('采样序号', 'Sample'), unit = '', threshold }: Curve) {
  const fill = useId()
  const [cursor, setCursor] = useState<number>()
  const last = values.length - 1
  const selected = Math.min(cursor ?? last, last)
  const min = Math.min(...values), max = Math.max(...values)
  // Give rates a zero baseline. Keep other measurements close to their own range.
  const low = Math.min(min, threshold ?? min, unit === '%' ? 0 : min)
  const high = Math.max(max, threshold ?? max, unit === '%' ? 0 : max)
  const scale = Math.max(Math.abs(low), Math.abs(high)) || 1
  const x = (i: number) => last ? 100 * i / last : 50
  const y = (v: number) => low === high ? 50 : 100 * (high / scale - v / scale) / (high / scale - low / scale)
  const fmt = (v: number) => number(v) + unit
  const horizontal = [...new Set([0, Math.round(last / 3), Math.round(2 * last / 3), last])]
  const vertical = [...new Set([high, high / 2 + low / 2, low])].filter(n => n >= low && n <= high)
  const point = (i: number) => axis + ' ' + (i + 1) + ' · ' + fmt(values[i])
  const line = values.map((v, i) => x(i) + ',' + y(v)).join(' ')
  const range = t('最低 ', 'Min ') + fmt(min) + t('，最高 ', ', max ') + fmt(max)
  function inspect(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width) setCursor(Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * last))
  }
  return <div className="trend">
    <div className="line trend-head">
      <span>{label}</span>
      <span>{selected === last ? t('最新 · ', 'Latest · ') : ''}{axis} {selected + 1}　<b>{fmt(values[selected])}</b></span>
    </div>
    <div className="trend-body">
      <div className="trend-y" aria-hidden>
        {vertical.map(v => <span key={v} style={{top:y(v)+'%'}}>{fmt(v)}</span>)}
      </div>
      <div className="trend-plot" role="slider" tabIndex={0} aria-label={label + t('，', ', ') + range}
        aria-valuemin={1} aria-valuemax={values.length} aria-valuenow={selected+1} aria-valuetext={point(selected)}
        onPointerDown={inspect} onPointerMove={inspect}
        onPointerLeave={e=>{ if (e.pointerType === 'mouse') setCursor(undefined) }}
        onBlur={()=>setCursor(undefined)}
        onKeyDown={e=>{
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setCursor(Math.max(0,selected-1))
          else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setCursor(Math.min(last,selected+1))
          else if (e.key === 'Home') setCursor(0)
          else if (e.key === 'End' || e.key === 'Escape') setCursor(undefined)
          else return
          e.preventDefault()
        }}>
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".18" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient></defs>
          {vertical.map(v => <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} stroke="#d4dcec" vectorEffect="non-scaling-stroke" />)}
          {last > 0 && <>
            <polygon points={`0,100 ${line} 100,100`} fill={`url(#${fill})`} />
            <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </>}
          {threshold !== undefined && <line x1="0" x2="100" y1={y(threshold)} y2={y(threshold)}
            stroke="#ba532d" strokeDasharray="4 3" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
          <line x1={x(selected)} x2={x(selected)} y1={y(values[selected])} y2="100" stroke="currentColor"
            strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>
        <i className="trend-point" style={{left:x(selected)+'%',top:y(values[selected])+'%'}} />
        {horizontal.map(i => <span className="trend-tick" key={i} style={{left:x(i)+'%'}}>{i+1}</span>)}
        <span className="trend-axis">{axis}</span>
      </div>
    </div>
    <div className="trend-summary">
      <span>{t('最低', 'Min')} {fmt(min)}</span><span>{t('最高', 'Max')} {fmt(max)}</span>
      {threshold !== undefined && <span className="trend-limit">{t('阈值', 'Limit')} {fmt(threshold)}</span>}
    </div>
  </div>
}

function Preview({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState<string>()
  if (failed === src || !/^data:image\/(png|jpeg|webp);base64,/.test(src))
    return <div className="display-error">{t('图片无法显示', 'Image unavailable')}</div>
  return <img src={src} alt={label} loading="lazy" onError={() => setFailed(src)} />
}

function Content({ widget: w }: { widget: Widget }) {
  switch (w.type) {
    case 'metric': return <div className="metric-value">{w.value}{w.unit && <small>{w.unit}</small>}</div>
    case 'progress': return <div className="meter"><Gauge progress={w} label={w.label} /></div>
    case 'text': return <p>{w.text}</p>
    case 'chart': return <Trend {...w} />
    case 'image': return <Preview src={w.src} label={w.label} />
    case 'table': return <div className="widget-scroll">
      <table aria-label={w.label}>
        <thead><tr>{w.columns.map((c, i) => <th scope="col" key={i}>{c}</th>)}</tr></thead>
        <tbody>{w.rows.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
      </table>
      {!w.rows.length && <small>{t('暂无记录', 'No records')}</small>}
    </div>
  }
}

export function Widgets({ display }: { display: Display }) {
  const stale = useStale(display)
  return <div className={'display' + (stale ? ' stale' : '')}>
    <h3><ChartNoAxesCombined />{t('运行数据', 'Live data')}{stale && <span>{t('数据已过期', 'Stale data')}</span>}</h3>
    <time dateTime={display.updated_at}>{t('最后上报 ', 'Updated ')}{timestamp(display.updated_at)}</time>
    <div className="widget-grid">
      {display.widgets.map((w, i) => <div key={i} className="widget" data-widget={w.type}>
        {w.type !== 'chart' && <div className="widget-label">{w.label}</div>}
        <Content widget={w} />
      </div>)}
    </div>
  </div>
}
