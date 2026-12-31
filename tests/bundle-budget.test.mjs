import { describe, it, expect } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const command = resolve('scripts/check-size.mjs')
function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'nexo-budget-'))
  try {
    mkdirSync(join(dir, 'fonts')); mkdirSync(join(dir, 'assets')); mkdirSync(join(dir, 'share'))
    writeFileSync(join(dir, 'index.html'), '<h1>NEXO</h1>')
    writeFileSync(join(dir, 'sw.js'), '/* synthetic worker */')
    writeFileSync(join(dir, 'fonts', 'original.woff2'), Buffer.from('synthetic font'))
    run(dir)
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
describe('final bundle budget', () => {
  it('includes social images, service worker and raw sizes in the estimate', () => fixture(dir => {
    writeFileSync(join(dir, 'share', 'og.png'), Buffer.alloc(32))
    const stdout = execFileSync(process.execPath, [command, dir], { encoding: 'utf8' })
    const stats = JSON.parse(stdout.split(': ').at(-1))
    expect(stats.share).toBe(32)
    expect(stats.fonts).toBe(14)
    expect(stats.js).toBeGreaterThan(0)
    expect(stats.transfer).toBeGreaterThan(stats.share + stats.fonts)
    expect(stats.raw).toBe(81)
  }))
  it('rejects duplicate font bytes even with names and sizes below the budget', () => fixture(dir => {
    writeFileSync(join(dir, 'assets', 'hashed.woff2'), Buffer.from('synthetic font'))
    const result = spawnSync(process.execPath, [command, dir], { encoding: 'utf8' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('duplicate font body')
  }))
  it('rejects the final shared-image budget', () => fixture(dir => {
    writeFileSync(join(dir, 'share', 'og.png'), Buffer.alloc(4 * 1024 * 1024 + 1))
    const result = spawnSync(process.execPath, [command, dir], { encoding: 'utf8' })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('over budget: share')
  }))
})
