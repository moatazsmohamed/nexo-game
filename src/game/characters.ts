import * as THREE from 'three'
import { BOSS } from './content'
import { HUB } from './world'

/** «رفيق» the owl: floats beside the player and glows when it has a tip. */
export class Owl {
  readonly root = new THREE.Group()
  private readonly eyes: THREE.MeshStandardMaterial
  private readonly wings: THREE.Mesh[] = []
  private time = 0
  alert = false

  constructor() {
    const body = new THREE.MeshStandardMaterial({ color: '#8a5a3c', roughness: 0.8 })
    const belly = new THREE.MeshStandardMaterial({ color: '#f6ead6', roughness: 0.8 })
    this.eyes = new THREE.MeshStandardMaterial({ color: '#7ef9ff', emissive: '#4fe9ff', emissiveIntensity: 1.6 })
    const dark = new THREE.MeshStandardMaterial({ color: '#1b1838' })
    const beak = new THREE.MeshStandardMaterial({ color: '#ffb020' })
    const scarf = new THREE.MeshStandardMaterial({ color: '#2bb3a3' })
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(x, y, z)
      m.castShadow = true
      this.root.add(m)
      return m
    }
    add(new THREE.SphereGeometry(0.32, 18, 14), body, 0, 0, 0).scale.set(1, 1.05, 0.95)
    add(new THREE.SphereGeometry(0.22, 14, 10), belly, 0, -0.06, -0.14).scale.set(1, 1.1, 0.6)
    for (const sx of [-1, 1]) {
      add(new THREE.SphereGeometry(0.11, 12, 10), belly, sx * 0.12, 0.1, -0.24)
      add(new THREE.SphereGeometry(0.07, 12, 10), this.eyes, sx * 0.12, 0.1, -0.31)
      add(new THREE.SphereGeometry(0.03, 8, 6), dark, sx * 0.12, 0.1, -0.37)
      add(new THREE.ConeGeometry(0.06, 0.16, 4), body, sx * 0.18, 0.34, 0).rotation.z = -sx * 0.3
      const wing = add(new THREE.SphereGeometry(0.16, 10, 8), body, sx * 0.3, -0.02, 0.02)
      wing.scale.set(0.4, 1, 0.8)
      this.wings.push(wing)
    }
    add(new THREE.ConeGeometry(0.05, 0.12, 4), beak, 0, 0.0, -0.32).rotation.x = -Math.PI / 2
    add(new THREE.TorusGeometry(0.2, 0.05, 6, 16), scarf, 0, -0.18, 0).rotation.x = Math.PI / 2
  }

  update(dt: number, target: THREE.Vector3, facing: number, reducedMotion: boolean): void {
    this.time += dt
    const side = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing)).multiplyScalar(-1.1)
    const want = target.clone().add(side).add(new THREE.Vector3(0, 1.1 + (reducedMotion ? 0 : Math.sin(this.time * 2) * 0.12), 0))
    this.root.position.lerp(want, 1 - Math.exp(-4 * dt))
    this.root.rotation.y = THREE.MathUtils.damp(this.root.rotation.y, facing, 6, dt)
    const flap = reducedMotion ? 0 : Math.sin(this.time * 14) * 0.5
    this.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * flap))
    this.eyes.emissiveIntensity = this.alert ? 2.4 + Math.sin(this.time * 6) * 0.8 : 1.4
  }

  snap(target: THREE.Vector3): void {
    this.root.position.copy(target).add(new THREE.Vector3(-1, 1.1, 0))
  }
}

type Letter = { mesh: THREE.Group; fake: boolean; popped: boolean; base: THREE.Vector3; phase: number; text: string }

/**
 * «ضبّوب» boss: a purple smoky cloud over the plaza that throws paper letters. Phase 1 lives in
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
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ffcc33', emissiveIntensity: 3 })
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
