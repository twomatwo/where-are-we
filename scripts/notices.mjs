import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Include notices for the Node bundles and client libraries embedded in the Vite build.
const lock = JSON.parse(readFileSync('package-lock.json','utf8')).packages
const included = new Set()
function include(name) {
  if (included.has(name)) return
  const pkg = lock['node_modules/'+name]
  if (!pkg) return
  included.add(name)
  for (const dep of Object.keys(pkg.dependencies || {})) include(dep)
}
for (const dep of [...Object.keys(lock[''].dependencies),'react','react-dom','@xyflow/react','@dagrejs/dagre','lucide-react']) include(dep)
const notices = [...included].sort().map(name=>{
  // react-compiler-runtime references the React repository's root MIT license.
  const base = join('node_modules',name === 'react-compiler-runtime' ? 'react' : name)
  const file = readdirSync(base).find(f=>/^licen[sc]e(\..*)?$/i.test(f))
  if (!file) throw Error('Missing license for '+name)
  return name+'\n'+readFileSync(join(base,file),'utf8')
})
writeFileSync('dist/THIRD_PARTY_NOTICES.txt',notices.join('\n\n'))
