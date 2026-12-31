import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs'
import { extname, join } from 'node:path'
import { z } from 'zod'
import type { Display } from '../types.js'

const { localeError } = z.locales.zhCN()
const nonblank = (max: number) => z.string().max(max).refine(s => !!s.trim(), '不能为空')
const label = nonblank(80)
const unit = nonblank(32)
const cell = z.union([z.string().max(256), z.number()])
const filename = z.string().max(128).regex(/^[a-z0-9_-][a-z0-9_.-]*\.(png|jpe?g|webp)$/i, '需要本目录的 PNG、JPEG 或 WebP 文件名')

const widget = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('progress'), label, unit,
    current: z.number().nonnegative(), total: z.number().positive()
  }).refine(p => p.current <= p.total, 'current 不能超过 total'),
  z.strictObject({ type: z.literal('metric'), label, value: z.union([nonblank(256), z.number()]), unit: unit.optional() }),
  z.strictObject({ type: z.literal('text'), label, text: nonblank(4096) }),
  z.strictObject({
    type: z.literal('chart'), label, values: z.array(z.number()).min(1).max(512),
    x_label: unit.optional(), unit: unit.optional(), threshold: z.number().optional()
  }),
  z.strictObject({
    type: z.literal('table'), label,
    columns: z.array(label).min(1).max(12), rows: z.array(z.array(cell).max(12)).max(100)
  }).refine(t => t.rows.every(row => row.length === t.columns.length), '每行必须与表头列数一致'),
  z.strictObject({ type: z.literal('image'), label, src: filename })
])

const schema = z.strictObject({
  version: z.literal(1),
  updated_at: z.iso.datetime({ offset: true }).refine(s => Number.isFinite(Date.parse(s))),
  widgets: z.array(widget).min(1).max(12)
})

// Bound the actual read, even when a producer replaces or appends to the file.
function readBounded(path: string, limit: number) {
  const before = lstatSync(path, { throwIfNoEntry: false })
  if (!before) return
  if (before.isSymbolicLink()) throw Error('禁止符号链接')
  if (!before.isFile()) throw Error('需要普通文件')
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || before.dev !== stat.dev || before.ino !== stat.ino) throw Error('读取时文件已更换')
    if (stat.size > limit) throw Error(`文件大小超过 ${limit / 1024} KiB`)
    const buffer = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < buffer.length) {
      const n = readSync(fd, buffer, offset, buffer.length - offset, null)
      if (!n) break
      offset += n
    }
    if (offset !== stat.size) throw Error('读取时文件大小已变化')
    return buffer.subarray(0, offset)
  } finally {
    closeSync(fd)
  }
}

export function runtimeJson(path: string) {
  const raw = readBounded(path, 64 * 1024)
  if (raw) return new TextDecoder('utf-8', { fatal: true }).decode(raw)
}

function imageType(src: string, data: Buffer) {
  const ext = extname(src).toLowerCase()
  if (ext === '.png' && data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png'
  if ((ext === '.jpeg' || ext === '.jpg') && data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpeg'
  if (ext === '.webp' && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  throw Error(`${src} 图片签名与格式不符`)
}

export function readDisplay(dir: string): Display | undefined {
  const raw = runtimeJson(join(dir, 'display.json'))
  if (raw === undefined) return
  let input: unknown
  try { input = JSON.parse(raw) } catch { throw Error('JSON 格式无效') }
  const result = schema.safeParse(input, { error: localeError })
  if (!result.success) {
    const { path, message } = result.error.issues[0]
    throw Error(`${path.join('.')} ${message.slice(0, 180)}`)
  }
  const { updated_at, widgets } = result.data
  let bytes = 0
  for (const w of widgets) {
    if (w.type !== 'image') continue
    const data = readBounded(join(dir, w.src), 1024 * 1024)
    if (!data) throw Error(`找不到图片 ${w.src}`)
    bytes += data.length
    if (bytes > 2 * 1024 * 1024) throw Error('图片总大小超过 2 MiB')
    w.src = `data:image/${imageType(w.src, data)};base64,${data.toString('base64')}`
  }
  return { version: 1, updated_at, widgets, stale: Date.now() - Date.parse(updated_at) > 300_000 }
}
