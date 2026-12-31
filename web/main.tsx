import { t, english } from './language'
import { createRoot } from 'react-dom/client'
import { ChevronDown, Eye, Folder, Folders, Network, RefreshCw, TriangleAlert } from 'lucide-react'
import { useSnapshot, useRoute } from './data'
import { Board, scopeKey } from './Board'
import mark from './where-are-we.svg?no-inline'

const connection = { online: t('实时同步', 'Live'), connecting: t('正在连接', 'Connecting'), offline: t('连接中断，正在重连', 'Reconnecting') }

function App() {
  const address = useRoute()
  const id = address.path.split('/')[0]
  const { project, projects, entries, snapshot, error, live, refresh, loaded } = useSnapshot(address.project, id)
  const current = id || entries[0]?.id
  return <>
    <header>
      <div className="brand">
        <img src={mark} width="38" height="38" alt="" />
        <div><span lang="en">Where Are We?</span>{!english && <small>进展如何？</small>}</div>
      </div>
      {(projects.length > 1 || (projects.length > 0 && !projects.some(p => p.id === project))) && <label className="switch project">
        <Folders />
        <select id="project" aria-label={t('切换项目', 'Switch project')} value={project} onChange={e => address.navigate('', '', false, e.target.value)}>
          {!projects.some(p => p.id === project) && <option value={project}>{project}</option>}
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <ChevronDown />
      </label>}
      {entries.length > 0 && <label className="switch">
        <Folder />
        <select id="workflow" aria-label={t('切换工作流', 'Switch workflow')} value={current} onChange={e => address.navigate(e.target.value, '', false, project)}>
          {!entries.some(f => f.id === current) && <option value={current}>{current}</option>}
          {entries.map(f => <option key={f.id} value={f.id}>{f.title}{f.error && t(' · 错误', ' · Error')}</option>)}
        </select>
        <ChevronDown />
      </label>}
      <div className={'live ' + live} role="status"><i />{connection[live]}</div>
      <span className="readonly"><Eye />{t('只读', 'Read-only')}</span>
    </header>
    <main>
      {(error || live === 'offline') && <div className="error-banner" role="alert">
        <TriangleAlert />
        <span><b>{snapshot ? t('数据已过期，保留上次有效快照。', 'Showing the last valid snapshot. ') : t('无法同步工作流。', 'Unable to sync workflow. ')}</b>{error || t('正在等待服务重新连接。', 'Waiting for the server to reconnect.')}</span>
        <button onClick={refresh}><RefreshCw />{t('重试', 'Retry')}</button>
      </div>}
      {snapshot ? <Board key={scopeKey(project, address.path || snapshot.path)} root={snapshot} address={address} project={project} /> : !error && <div className="empty">
        <Network />
        {!loaded ? t('正在加载工作流…', 'Loading workflow…') : <><h2>{t('暂无工作流', 'No workflows yet')}</h2><p>{t('在项目目录运行', 'Run')} <code>where-are-we init mvp</code> {t('创建首个工作流。', 'in your project to create a workflow.')}</p></>}
      </div>}
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
