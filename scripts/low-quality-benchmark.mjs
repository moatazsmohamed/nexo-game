// Reproducible production-browser benchmark; software rendering is not a mobile GPU proxy.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { chromium } from 'playwright'

const root = resolve('dist')
const types = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2', '.json':'application/json', '.webmanifest':'application/manifest+json' }
const server = createServer((req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    assert(file.startsWith(root + sep))
    const bytes = readFileSync(file)
    res.writeHead(200, {'content-type':types[extname(file)] || 'application/octet-stream'})
    res.end(bytes)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(r => server.listen(0,'127.0.0.1',r))
let browser
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const result = {browser:browser.version(), viewport:[390,844], deviceScaleFactor:1, windowMs:3000, cases:[]}
  for (const locale of ['ar','en']) {
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'})
    try {
      await context.addInitScript(locale => localStorage.setItem('nexo.save',JSON.stringify({version:2,locale,muted:true,quality:'low',autoQuality:false,started:true,playerName:'Benchmark',tutorialDone:true})),locale)
      const page = await context.newPage()
      const errors = []
      page.on('pageerror',e=>errors.push(String(e)))
      await page.goto('http://127.0.0.1:'+server.address().port+'/')
      await page.waitForFunction(()=>window.__game?.game,null,{timeout:60_000})
      await page.locator('[data-screen="title"] [data-action="play"]').tap()
      await page.waitForSelector('[data-screen="hud"].is-active')
      await page.waitForFunction(()=>window.__game.game.player.grounded)
      await page.evaluate(()=>document.fonts.ready)
      const sample = async () => page.evaluate(async duration => {
        const renderer = window.__game.game.renderer
        const gl = renderer.gl.getContext()
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        const frameMs = [], calls = [], triangles = []
        await new Promise(resolve => {
          const start = performance.now()
          let previous
          const tick = now => {
            if (previous !== undefined) frameMs.push(now-previous)
            previous=now
            calls.push(renderer.gl.info.render.calls)
            triangles.push(renderer.gl.info.render.triangles)
            if(now-start >= duration) resolve()
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        })
        const percentile = values => {
          const sorted=[...values].sort((a,b)=>a-b)
          return {p50:+sorted[Math.floor((sorted.length-1)*.5)].toFixed(1),p95:+sorted[Math.floor((sorted.length-1)*.95)].toFixed(1),max:+sorted.at(-1).toFixed(1)}
        }
        return {quality:renderer.currentQuality, shadows:renderer.gl.shadowMap.enabled, outlines:renderer.outlinesEnabled, canvas:[renderer.canvas.width,renderer.canvas.height], renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null, frameIntervals:frameMs.length, frameMs:percentile(frameMs), calls:percentile(calls), triangles:percentile(triangles)}
      },result.windowMs)
      const scene=await sample()
      const mapStart=Date.now()
      await page.locator('[data-screen="hud"] [data-action="hud-map"]').tap()
      await page.waitForSelector('[data-screen="map"].is-active')
      const mapActionToVisibleMs=Date.now()-mapStart
      const map=await sample()
      for (const s of [scene,map]) {
        assert.equal(s.quality,'low'); assert.equal(s.shadows,false); assert.equal(s.outlines,false)
        assert.match(s.renderer||'',/swiftshader|llvmpipe|software/i)
        assert(s.frameIntervals>=2 && s.calls.max>0 && s.triangles.max>0)
      }
      assert.deepEqual(errors,[])
      result.cases.push({locale,scene,mapActionToVisibleMs,map})
    } finally { await context.close() }
  }
  console.log(JSON.stringify(result,null,2))
} finally {await browser?.close(); await new Promise(r=>server.close(r))}
