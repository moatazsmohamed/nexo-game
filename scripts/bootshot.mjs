import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
const port = 4999
const srv = spawn(process.execPath, ['node_modules/vite/bin/vite.js','preview','--port',String(port),'--strictPort','--host','127.0.0.1'],{stdio:'ignore'})
await new Promise(r=>setTimeout(r,2500))
const b = await chromium.launch(); const ctx = await b.newContext({viewport:{width:1280,height:720}})
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:300,downloadThroughput:200*1024,uploadThroughput:200*1024})
await page.goto(`http://127.0.0.1:${port}/`)
await page.waitForTimeout(2200)
await page.screenshot({path:'shots/boot-story.png'})
await page.evaluate(()=>document.body.dataset.theme='neon')
await page.waitForTimeout(400); await page.screenshot({path:'shots/boot-neon.png'})
await page.evaluate(()=>document.body.dataset.theme='paper')
await page.waitForTimeout(400); await page.screenshot({path:'shots/boot-paper.png'})
await b.close(); srv.kill()
