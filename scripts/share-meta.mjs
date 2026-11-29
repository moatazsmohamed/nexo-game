// Adds the social sharing tags to the built page and copies the share images into dist/.
// Runs after `vite build`; everything comes from game-sharing.json, and the images live in the
// repo (assets/share/) instead of a hosting service.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const root = process.cwd()
const dist = join(root, 'dist')
const indexPath = join(dist, 'index.html')
if (!existsSync(indexPath)) {
  console.error('[share] dist/index.html is missing; run vite build first')
  process.exit(1)
}

let sharing
try {
  sharing = JSON.parse(readFileSync(join(root, 'game-sharing.json'), 'utf8'))
} catch (error) {
  console.warn(`[share] game-sharing.json could not be read (${error.message}); skipping share tags`)
  process.exit(0)
}

// Absolute URLs are needed by most social scrapers. Set PUBLIC_ORIGIN at build time
// (e.g. PUBLIC_ORIGIN=https://nexo.example.com) to emit them; without it the tags use
// relative paths, which still work for the page itself and local previews.
const origin = (process.env.PUBLIC_ORIGIN ?? '').replace(/\/+$/, '')
const absolute = path => (origin ? `${origin}/${path.replace(/^\/+/, '')}` : `./${path.replace(/^\/+/, '')}`)

const shareDir = join(dist, 'share')
mkdirSync(shareDir, { recursive: true })
const assets = sharing.assets ?? {}
for (const [key, rel] of Object.entries(assets)) {
  const source = join(root, rel)
  if (!existsSync(source)) {
    console.warn(`[share] ${rel} (${key}) is missing; skipping it`)
    continue
  }
  copyFileSync(source, join(shareDir, basename(rel)))
}

const escape = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const title = sharing.title ?? 'NEXO'
const description = sharing.description ?? ''
const ogImage = assets.og ? absolute(`share/${basename(assets.og)}`) : ''
const icon = assets.favicon ? absolute(`share/${basename(assets.favicon)}`) : ''

const tags = [
  `<meta property="og:type" content="website">`,
  `<meta property="og:title" content="${escape(title)}">`,
  `<meta property="og:description" content="${escape(description)}">`,
  ogImage ? `<meta property="og:image" content="${escape(ogImage)}">` : '',
  `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">`,
  `<meta name="twitter:title" content="${escape(title)}">`,
  `<meta name="twitter:description" content="${escape(description)}">`,
  ogImage ? `<meta name="twitter:image" content="${escape(ogImage)}">` : '',
  icon ? `<link rel="icon" type="image/png" href="${escape(icon)}">` : '',
].filter(Boolean).join('\n    ')

let html = readFileSync(indexPath, 'utf8')
html = html.replace(/<title>[\s\S]*?<\/title>/u, `<title>${escape(title)}</title>`)
html = html.replace(/<meta name="description"[^>]*>/u, `<meta name="description" content="${escape(description)}">`)
if (!/<meta name="description"/u.test(html)) html = html.replace('</title>', `</title>\n    <meta name="description" content="${escape(description)}">`)
if (icon) html = html.replace(/<link rel="icon"[^>]*>/u, '')
html = html.replace('</head>', `  ${tags}\n  </head>`)
writeFileSync(indexPath, html)
console.log(`[share] social tags written${ogImage ? ` (image: ${ogImage})` : ''}`)
