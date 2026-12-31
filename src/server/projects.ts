import { createHash } from 'node:crypto'
import { lstatSync, realpathSync, statSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import type { Project } from '../types.js'

/** Only command-line arguments can register a project. Never resolve HTTP input as a path. */
export function openProjects(input: string | readonly string[]) {
  const roots = [...new Set((typeof input === 'string' ? [input] : input).map(dir => realpathSync(dir)))]
  if (!roots.length) throw Error('至少需要一个项目目录')
  const ids = new Map<string, string>()
  const projects: Project[] = roots.map(dir => {
    if (!statSync(dir).isDirectory()) throw Error('项目目录不存在 ' + dir)
    const base = join(dir, '.agent-flow')
    if (lstatSync(base, {throwIfNoEntry:false})?.isSymbolicLink()) throw Error('不支持符号链接 ' + base)
    const id = createHash('sha256').update(dir).digest('hex').slice(0,16)
    ids.set(id, dir)
    // Use just enough of the parent path to distinguish identically named worktrees.
    const parts = dir.split(sep)
    let depth = 1
    while (depth < parts.length && roots.some(other => other !== dir &&
      other.split(sep).slice(-depth).join(sep) === parts.slice(-depth).join(sep))) depth++
    return {id, name: parts.slice(-depth).join(sep) || basename(dir) || dir}
  })
  return {
    projects,
    watchPaths: roots.map(root => join(root, '.agent-flow')),
    select(id: string | null) {
      const path = id === null ? roots[0] : ids.get(id)
      if (!path) throw Error('未知项目，请从当前看板重新选择')
      if (realpathSync(path) !== path) throw Error('项目位置已改变，请重新启动服务')
      return path
    }
  }
}
