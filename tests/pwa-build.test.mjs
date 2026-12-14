import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')
const buildScript = join(root, 'scripts/build-pwa.mjs')

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

describe('build-pwa', () => {
  it('emits every dist file with its hash and keeps relative manifest paths', () => {
    const tempRoot = mkdtempSync(join(tmpdir(), 'nexo-pwa-'))
    const dist = join(tempRoot, 'dist')
    mkdirSync(join(dist, 'assets'), { recursive: true })
    mkdirSync(join(dist, 'share'), { recursive: true })
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>NEXO</title>')
    writeFileSync(join(dist, 'manifest.webmanifest'), JSON.stringify({
      name: 'NEXO', icons: [{ src: './icons/icon-192.png' }], start_url: '/wrong', scope: '/wrong',
    }))
    writeFileSync(join(dist, 'assets', 'lazy.js'), 'export const lazy = true')
    writeFileSync(join(dist, 'share', 'og.png'), Buffer.from([0, 1, 2, 3]))

    try {
      const relativeDist = relative(root, dist)
      execFileSync(process.execPath, [buildScript], {
        cwd: root,
        env: { ...process.env, DIST_DIR: relativeDist, PWA_VERSION: 'test-version' },
        stdio: 'pipe',
      })
      const worker = readFileSync(join(dist, 'sw.js'), 'utf8')
      const entries = JSON.parse(worker.match(/const PRECACHE = (\[[\s\S]*?\]);\nconst PRECACHE_URLS/u)[1])
      const expected = [
        ['./assets/lazy.js', 'assets/lazy.js'],
        ['./index.html', 'index.html'],
        ['./manifest.webmanifest', 'manifest.webmanifest'],
        ['./share/og.png', 'share/og.png'],
      ]
      expect(entries.map(entry => entry.url)).toEqual(expected.map(item => item[0]))
      for (const [url, file] of expected) {
        const entry = entries.find(candidate => candidate.url === url)
        expect(entry.hash).toBe(hash(readFileSync(join(dist, file))))
        expect(entry.size).toBe(readFileSync(join(dist, file)).byteLength)
      }
      expect(entries.some(entry => entry.url === './sw.js')).toBe(false)
      const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest',), 'utf8'))
      expect(manifest.start_url).toBe('./')
      expect(manifest.scope).toBe('./')
      expect(manifest.id).toBe('./')
      expect(worker).toContain("event.data?.type === 'SKIP_WAITING'")
      expect(worker).toContain("request.mode === 'navigate'")
      expect(worker).toContain("event.data?.type === 'PWA_REPAIR'")
      expect(worker).toContain("encodeURIComponent(new URL(self.registration.scope).pathname)")
      expect(worker).toContain('self.registration.installing || self.registration.waiting')
      expect(worker).toContain("client.postMessage({ type: 'PWA_CLIENT_ENTRY' }")
    } finally {
      rmSync(tempRoot, { recursive: true, force: true })
    }
  })
})
