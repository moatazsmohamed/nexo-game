// Read-only, per-file release review. Reports evidence, not license clearance.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'
const sha = buffer => createHash('sha256').update(buffer).digest('hex')
const walk = dir => readdirSync(dir).sort().flatMap(n => {
  const p = join(dir,n)
  return statSync(p).isDirectory() ? walk(p) : [p]
})
const file = p => ({path:p, bytes:statSync(p).size, sha256:sha(readFileSync(p))})
const source = ['public','assets/share','design'].flatMap(walk).map(file)
const report = walk('dist').map(p => {
  const row = file(p)
  const matches = source.filter(s=>s.sha256===row.sha256).map(s=>s.path)
  const rel = relative('dist',p)
  const medium = /\.(webp|png|jpg|woff2|ttf|wav|ogg|mp3)$/i.test(p)
  const noticeMarkers = /\.(js|css|txt)$/.test(p) ? [...new Set(readFileSync(p,'utf8').match(/@license|SPDX-License-Identifier|Copyright \(c\)|MIT License|Apache License|SIL Open Font License/gi)||[])] : []
  if (medium && matches.length===0) throw new Error('Unmapped shipped media: '+p)
  const status = medium ? (rel.startsWith('fonts/') ? 'font: verify upstream subset and full OFL notice' : 'media: rights evidence unresolved') : rel==='fonts/OFL.txt' ? 'short font attribution only' : 'generated/configuration: review applicable source and dependency notices'
  return {...row,matches,noticeMarkers,status}
})
const runtime = ['three','@dimforge/rapier3d-compat'].map(name => {
  const dir=join('node_modules',name)
  const pkg=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
  const notices=readdirSync(dir).filter(n=>/^(LICENSE|NOTICE|COPYING)(\.|$)/i.test(n)).map(n=>file(join(dir,n)))
  return {name,version:pkg.version,declaredLicense:pkg.license,notices,shippedNoticePaths:report.filter(f=>notices.some(n=>n.sha256===f.sha256)).map(f=>f.path)}
})
console.log(JSON.stringify({artifacts:report,sourceMedia:source.filter(s=>/\.(png|webp|jpg|pdf|woff2)$/i.test(s.path)).map(s=>({...s,matchingArtifacts:report.filter(r=>r.matches.includes(s.path)).map(r=>r.path)})), runtime,rootLicensePresent:readdirSync('.').some(n=>/^LICENSE(\.|$)/i.test(n)),note:'Hash equality identifies checked-in copies, not creators or distribution permission. Marker scan is not legal clearance.'},null,2))
