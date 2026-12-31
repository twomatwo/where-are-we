// Build a skill that can run offline with just Node. Keep server module URLs relative to dist/web.
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const {version, engines} = JSON.parse(readFileSync('package.json','utf8'))
const staging = mkdtempSync(join(tmpdir(), 'where-are-we-skill-'))
const root = join(staging, 'where-are-we')
const scripts = join(root, 'scripts')
const archive = resolve('releases', 'where-are-we-skill-' + version + '.zip')
try {
  cpSync('skill/where-are-we',root,{recursive:true})
  for (const item of ['bin/where-are-we.js','bin/agentflow.js','dist/web','examples','docs/display.md','python/where_are_we/__init__.py','python/agentflow/__init__.py','python/examples/monitor.py','python/README.md']) {
    cpSync(item,join(scripts,item),{recursive:true})
  }
  writeFileSync(join(scripts,'package.json'),JSON.stringify({private:true,type:'module',version,engines}))
  await build({
    entryPoints:['dist/node/cli/index.js','dist/node/server/index.js','dist/node/server/demo.js'],
    outbase:'dist/node',outdir:join(scripts,'dist/node'),format:'esm',bundle:true,
    splitting:true,platform:'node',target:'node22',legalComments:'inline',
    banner:{js:"import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);"}
  })
  cpSync('dist/THIRD_PARTY_NOTICES.txt',join(scripts,'THIRD_PARTY_NOTICES.txt'))
  cpSync('LICENSE', join(root,'LICENSE'))
  mkdirSync('releases',{recursive:true})
  execFileSync('zip',['-qr','skill.zip','where-are-we'],{cwd:staging})
  cpSync(join(staging,'skill.zip'),archive)
  console.log(archive)
} finally {
  rmSync(staging,{recursive:true,force:true})
}
