import * as THREE from 'three'
import { BOSS } from './content'
export { Owl } from './owl'
import { HUB } from './world'

type Letter = { mesh: THREE.Group; fake: boolean; popped: boolean; base: THREE.Vector3; phase: number; text: string }

/**
 * «هاكو» boss: a purple smoky cloud over the plaza that throws paper letters. Phase 1 lives in
 * the 3D world (pop the fake letters by touching them, avoid the real ones); later phases are UI.
 */
export class Boss {
  readonly root = new THREE.Group()
  readonly letters: Letter[] = []
  private readonly face: THREE.Group
  private time = 0
  active = false

  constructor() {
    const smoke = new THREE.MeshStandardMaterial({ color: '#7a4bc4', emissive: '#4a1f8a', emissiveIntensity: 0.6, roughness: 1, flatShading: true })
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 + (i % 3) * 0.3, 1), smoke)
      puff.position.set(Math.cos(a) * 1.6, Math.sin(i * 1.7) * 0.5, Math.sin(a) * 1.0)
      this.root.add(puff)
    }
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), smoke)
    this.root.add(core)
    this.face = new THREE.Group()
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ffcc33', emissiveIntensity: 1.5 })
    const browMat = new THREE.MeshStandardMaterial({ color: '#2a1050' })
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), eyeMat)
      eye.position.set(sx * 0.6, 0.3, -1.75)
      eye.scale.y = 0.7
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.14), browMat)
      brow.position.set(sx * 0.6, 0.72, -1.78)
      brow.rotation.z = sx * 0.35
      this.face.add(eye, brow)
    }
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 16, Math.PI), browMat)
    grin.position.set(0, -0.35, -1.8)
    grin.rotation.z = Math.PI
    this.face.add(grin)
    this.root.add(this.face)
    this.root.position.set(HUB.x, 16, HUB.z)
    this.root.visible = false

    BOSS.letters.forEach((l, i) => {
      const g = new THREE.Group()
      const tex = letterTexture(l.text, l.fake)
      const card = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true }))
      card.position.y = 0.6
      g.add(card)
      const a = (i / BOSS.letters.length) * Math.PI * 2
      const r = 6 + (i % 3) * 2.2
      const base = new THREE.Vector3(Math.cos(a) * r, 1.2, Math.sin(a) * r)
      g.position.copy(base)
      g.visible = false
      this.letters.push({ mesh: g, fake: l.fake, popped: false, base, phase: i * 0.9, text: l.text })
    })
  }

  start(): void {
    this.active = true
    this.root.visible = true
    for (const l of this.letters) {
      l.popped = false
      l.mesh.visible = true
    }
  }

  stop(): void {
    this.active = false
    this.root.visible = false
    for (const l of this.letters) l.mesh.visible = false
  }

  get fakesLeft(): number {
    return this.letters.filter(l => l.fake && !l.popped).length
  }

  get fakesTotal(): number {
    return this.letters.filter(l => l.fake).length
  }

  /** Letters touched this step. Real letters bounce away and stay. */
  touch(p: THREE.Vector3, radius: number): Letter[] {
    if (!this.active) return []
    const out: Letter[] = []
    for (const l of this.letters) {
      if (l.popped) continue
      const pos = l.mesh.position
      if (Math.hypot(pos.x - p.x, pos.z - p.z) < radius && Math.abs(pos.y + 0.6 - p.y) < 2) {
        out.push(l)
        if (l.fake) {
          l.popped = true
          l.mesh.visible = false
        } else {
          // push the real letter away from the player so the warning fires once
          const away = new THREE.Vector3(pos.x - p.x, 0, pos.z - p.z).normalize().multiplyScalar(3)
          l.base.add(away)
          l.base.setLength(Math.min(13, Math.max(5, l.base.length())))
          l.base.y = 1.2
        }
      }
    }
    return out
  }

  animate(dt: number, camera: THREE.Camera, reducedMotion: boolean): void {
    if (!this.root.visible) return
    this.time += reducedMotion ? dt * 0.2 : dt
    this.root.position.y = 16 + Math.sin(this.time * 1.2) * 0.6
    this.root.rotation.y = Math.sin(this.time * 0.5) * 0.4
    this.face.lookAt(camera.position)
    for (const l of this.letters) {
      if (l.popped) continue
      const t = this.time * 0.35 + l.phase
      l.mesh.position.set(l.base.x + Math.cos(t) * 1.2, l.base.y + Math.sin(t * 2) * 0.35, l.base.z + Math.sin(t) * 1.2)
      l.mesh.lookAt(camera.position.x, l.mesh.position.y, camera.position.z)
    }
  }
}

function letterTexture(text: string, _fake: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 300
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff8ea'
  ctx.strokeStyle = '#1b1838'
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.roundRect(8, 8, 496, 284, 26)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(8, 40)
  ctx.lineTo(256, 150)
  ctx.lineTo(504, 40)
  ctx.lineWidth = 8
  ctx.strokeStyle = '#d9a866'
  ctx.stroke()
  ctx.font = '800 54px "Baloo Bhaijaan 2", "Noto Kufi Arabic", sans-serif'
  ctx.fillStyle = '#1b1838'
  ctx.textAlign = 'center'
  ctx.direction = 'rtl'
  wrap(ctx, text, 256, 200, 460, 62)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number): void {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > max && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  lines.push(line)
  const start = y - ((lines.length - 1) * lh) / 2
  lines.forEach((l, i) => ctx.fillText(l, x, start + i * lh))
}
