import * as THREE from 'three'
import { BOSS } from './content'
import { getCompanion, type Companion, type CompanionId } from './companions'
import { HUB } from './world'

/** «رفيق» the owl: floats beside the player and glows when it has a tip. */
export class Owl {
  readonly root = new THREE.Group()
  private eyes!: THREE.MeshStandardMaterial
  private readonly wings: THREE.Mesh[] = []
  private readonly side = new THREE.Vector3()
  private readonly want = new THREE.Vector3()
  private time = 0
  private companion: Companion
  alert = false

  constructor(companionId: CompanionId | string = 'rafeeq') {
    this.companion = getCompanion(companionId)
    this.build(this.companion)
  }

  get companionId(): CompanionId {
    return this.companion.id
  }

  /** Change the owl's friend without rebuilding when the setting is unchanged. */
  setCompanion(id: CompanionId | string): void {
    const next = getCompanion(id)
    if (next.id === this.companion.id) return
    this.disposeModel()
    this.companion = next
    this.build(next)
  }

  /** Release the procedural model when an Owl is used for a temporary portrait. */
  dispose(): void {
    this.disposeModel()
  }

  private build(companion: Companion): void {
    this.root.scale.setScalar(companion.scale)
    this.root.userData.companionId = companion.id
    this.root.userData.companionAccessory = companion.accessory
    const body = new THREE.MeshStandardMaterial({ color: companion.color, roughness: 0.8 })
    const belly = new THREE.MeshStandardMaterial({ color: companion.belly, roughness: 0.8 })
    this.eyes = new THREE.MeshStandardMaterial()
    this.eyes.color.set(companion.eyeColor)
    this.eyes.emissive.set(companion.eyeColor)
    this.eyes.emissiveIntensity = 1.6
    const dark = new THREE.MeshStandardMaterial({ color: '#1b1838' })
    const beak = new THREE.MeshStandardMaterial({ color: '#ffb020' })
    const accent = new THREE.MeshStandardMaterial({ color: companion.accent, roughness: 0.72 })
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
    add(new THREE.TorusGeometry(0.2, 0.05, 6, 16), accent, 0, -0.18, 0).rotation.x = Math.PI / 2
    this.addAccessory(companion.accessory, accent, dark, add)
  }

  private addAccessory(
    accessory: string,
    accent: THREE.MeshStandardMaterial,
    dark: THREE.MeshStandardMaterial,
    add: (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => THREE.Mesh,
  ): void {
    switch (accessory) {
      case 'explorer-hat': {
        add(new THREE.CylinderGeometry(0.31, 0.35, 0.08, 16), accent, 0, 0.37, 0)
        add(new THREE.CylinderGeometry(0.22, 0.25, 0.2, 12), accent, 0, 0.49, 0)
        add(new THREE.TorusGeometry(0.23, 0.025, 5, 12), dark, 0, 0.49, 0)
        break
      }
      case 'round-glasses':
        for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.09, 0.018, 6, 14), accent, sx * 0.12, 0.1, -0.36)
        add(new THREE.BoxGeometry(0.08, 0.018, 0.018), accent, 0, 0.1, -0.36)
        break
      case 'headphones': {
        const band = add(new THREE.TorusGeometry(0.29, 0.035, 6, 16, Math.PI), accent, 0, 0.18, 0)
        band.rotation.x = Math.PI / 2
        for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.08, 10, 8), dark, sx * 0.29, 0.14, 0)
        break
      }
      case 'flower-crown':
        for (let i = 0; i < 5; i += 1) {
          const a = (i / 4 - 0.5) * Math.PI * 0.75
          add(new THREE.SphereGeometry(0.065, 8, 6), accent, Math.sin(a) * 0.25, 0.3 + Math.cos(a) * 0.14, 0)
        }
        break
      case 'mail-satchel': {
        const bag = add(new THREE.BoxGeometry(0.24, 0.24, 0.12), accent, 0.27, -0.02, -0.02)
        bag.rotation.z = -0.18
        const strap = add(new THREE.TorusGeometry(0.27, 0.025, 5, 14, Math.PI), dark, 0.02, 0.03, 0.05)
        strap.rotation.x = Math.PI / 2
        break
      }
      case 'engineer-goggles':
        for (const sx of [-1, 1]) {
          const goggle = add(new THREE.TorusGeometry(0.1, 0.028, 6, 14), accent, sx * 0.12, 0.1, -0.36)
          goggle.scale.set(1.15, 0.8, 1)
        }
        add(new THREE.BoxGeometry(0.08, 0.035, 0.03), dark, 0, 0.1, -0.36)
        break
      case 'cape': {
        const cape = add(new THREE.ConeGeometry(0.4, 0.58, 5, 1, true), accent, 0, -0.01, 0.2)
        cape.rotation.x = Math.PI
        cape.scale.set(0.9, 1, 0.5)
        add(new THREE.TorusGeometry(0.2, 0.025, 5, 14), dark, 0, 0.17, 0).rotation.x = Math.PI / 2
        break
      }
      case 'moon-star': {
        const moon = add(new THREE.TorusGeometry(0.1, 0.035, 6, 12, Math.PI * 1.5), accent, -0.11, 0.28, -0.22)
        moon.rotation.z = Math.PI / 2
        add(new THREE.OctahedronGeometry(0.08, 0), accent, 0.11, 0.29, -0.22)
        break
      }
      case 'sailor-cap': {
        add(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 16), accent, 0, 0.37, 0)
        add(new THREE.SphereGeometry(0.2, 14, 8), accent, 0, 0.43, 0).scale.set(1, 0.45, 0.8)
        add(new THREE.BoxGeometry(0.18, 0.04, 0.02), dark, 0, 0.43, -0.17)
        break
      }
      case 'star-antenna': {
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), accent, 0, 0.44, 0)
        add(new THREE.OctahedronGeometry(0.08, 0), accent, 0, 0.56, 0)
        break
      }
      case 'robot-antenna':
        add(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), accent, 0, 0.45, 0)
        add(new THREE.SphereGeometry(0.07, 10, 8), accent, 0, 0.58, 0)
        add(new THREE.BoxGeometry(0.26, 0.05, 0.04), dark, 0, 0.3, -0.2)
        break
      case 'scarf':
      default:
        break
    }
  }

  private disposeModel(): void {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    this.root.traverse(object => {
      const mesh = object as THREE.Mesh
      if (mesh.geometry) geometries.add(mesh.geometry)
      const material = mesh.material
      for (const entry of Array.isArray(material) ? material : material ? [material] : []) materials.add(entry)
    })
    while (this.root.children.length > 0) this.root.remove(this.root.children[0])
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    this.wings.length = 0
  }

  update(dt: number, target: THREE.Vector3, facing: number, reducedMotion: boolean): void {
    this.time += dt
    this.side.set(Math.cos(facing), 0, -Math.sin(facing)).multiplyScalar(-1.1)
    this.want.copy(target).add(this.side)
    this.want.y += 1.1 + (reducedMotion ? 0 : Math.sin(this.time * 2) * 0.12)
    this.root.position.lerp(this.want, 1 - Math.exp(-4 * dt))
    const turn = Math.atan2(Math.sin(facing - this.root.rotation.y), Math.cos(facing - this.root.rotation.y))
    this.root.rotation.y += turn * (1 - Math.exp(-6 * dt))
    const flap = reducedMotion ? 0 : Math.sin(this.time * 14) * 0.5
    for (let i = 0; i < this.wings.length; i += 1) this.wings[i].rotation.z = (i ? -1 : 1) * flap
    this.eyes.emissiveIntensity = this.alert ? 2.4 + Math.sin(this.time * 6) * 0.8 : 1.4
  }

  snap(target: THREE.Vector3): void {
    this.root.position.copy(target)
    this.root.position.x -= 1
    this.root.position.y += 1.1
  }
}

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
