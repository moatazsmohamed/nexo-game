// Check the entire final precache set, not only Vite output before social metadata/PWA emission.
// Gzip text at a fixed level; already-compressed binary assets count as shipped. These are
// deterministic file estimates, not measured HTTP transfer or browser storage quota.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'

const KiB = 1024
const MiB = 1024 * KiB
const BUDGET = { js: 2 * MiB, css: 24 * KiB, fonts: 250 * KiB, share: 4 * MiB, transfer: 9.5 * MiB, raw: 13 * MiB }
const root = resolve(process.argv[2] || 'dist')
const walk = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : [path]
})
const files = walk(root).map(path => {
  const raw = readFileSync(path)
  const text = /\.(js|css|html|json|svg|webmanifest)$/.test(path)
  return { path, size: raw.length, wire: text ? gzipSync(raw, { level: 9 }).length : raw.length,
    fontHash: /\.(ttf|woff2)$/.test(path) ? createHash('sha256').update(raw).digest('hex') : null }
})
const sum = pred => files.filter(pred).reduce((n, f) => n + f.wire, 0)
const js = sum(f => f.path.endsWith('.js'))
const css = sum(f => f.path.endsWith('.css'))
const fonts = sum(f => f.fontHash)
const share = sum(f => f.path.startsWith(join(root, 'share') + '/'))
const transfer = sum(() => true)
const raw = files.reduce((n, f) => n + f.size, 0)
const totals = { js, css, fonts, share, transfer, raw }
console.log('bundle bytes (gzip level 9 for text; raw binary): ' + JSON.stringify(totals))
const duplicateFonts = files.filter(f => f.fontHash).filter((f, i, all) => all.findIndex(other => other.fontHash === f.fontHash) !== i)
const over = Object.entries(totals).filter(([name, value]) => value > BUDGET[name])
for (const [name, value] of over) console.error(`over budget: ${name} ${value} bytes > ${BUDGET[name]} bytes`)
for (const f of duplicateFonts) console.error('duplicate font body: ' + f.path)
if (over.length || duplicateFonts.length) process.exit(1)
