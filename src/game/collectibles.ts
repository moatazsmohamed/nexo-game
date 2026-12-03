import * as THREE from 'three'
import type { Materials } from './materials'
import type { Spot } from './world'

type Item = { mesh: THREE.Group; spot: Spot; taken: boolean; phase: number }
export type ItemKind = 'shield' | 'letter'

/**
 * Collectibles of one kind (shields or golden letters). Pickup is a distance check against the
 * player each fixed step. Taken state is restored from the save on start.
 */
export class Collectibles {
  readonly group = new THREE.Group()
  private items: Item[] = []
  private time = 0

  constructor(readonly kind: ItemKind, spots: Spot[], mats: Materials) {
    const halo = haloTexture()
    const geo = kind === 'shield' ? shieldGeometry() : new THREE.BoxGeometry(0.8, 0.52, 0.08)
    for (const spot of spots) {
      const mesh = new THREE.Group()
      const body = new THREE.Mesh(geo, mats.mat('gold'))
      body.castShadow = true
      if (kind === 'letter') {
        const flap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 4, 1), mats.mat('red'))
        flap.rotation.set(Math.PI / 2, Math.PI / 4, 0)
        flap.scale.set(1, 1, 0.12)
        flap.position.set(0, 0.06, 0.05)
        body.add(flap)
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: kind === 'shield' ? '#ffd35c' : '#ff9f5c', transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }))
      glow.scale.setScalar(kind === 'shield' ? 2 : 2.6)
      mesh.add(glow, body)
      mesh.position.copy(spot.pos)
      this.group.add(mesh)
      this.items.push({ mesh, spot, taken: false, phase: spot.pos.x * 0.7 + spot.pos.z * 0.3 })
    }
  }

  /** Mark items as taken from saved progress: `taken(island)` returns collected indices. */
  restore(taken: (island: number) => number[]): void {
    for (const it of this.items) {
      it.taken = taken(it.spot.island).includes(it.spot.index)
      it.mesh.visible = !it.taken
    }
  }

  remaining(island?: number): THREE.Vector3[] {
    return this.items.filter(i => !i.taken && (island === undefined || i.spot.island === island)).map(i => i.spot.pos)
  }

  /** Items picked up this step. `allowed(island)` gates locked islands. */
  collect(player: THREE.Vector3, radius: number, allowed: (island: number) => boolean): Spot[] {
    const got: Spot[] = []
    for (const it of this.items) {
      if (it.taken || !allowed(it.spot.island)) continue
      if (it.spot.pos.distanceToSquared(player) < radius * radius) {
        it.taken = true
        it.mesh.visible = false
        got.push(it.spot)
      }
    }
    return got
  }

  animate(frameSeconds: number, reducedMotion: boolean): void {
    this.time += reducedMotion ? 0 : frameSeconds
    for (const it of this.items) {
      if (it.taken) continue
      it.mesh.position.y = it.spot.pos.y + Math.sin(this.time * 2.2 + it.phase) * 0.15
      it.mesh.children[1].rotation.y = this.time * 1.6 + it.phase
    }
  }
}

function shieldGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape()
  s.moveTo(0, 0.42)
  s.quadraticCurveTo(0.2, 0.36, 0.36, 0.38)
  s.quadraticCurveTo(0.36, -0.1, 0, -0.42)
  s.quadraticCurveTo(-0.36, -0.1, -0.36, 0.38)
  s.quadraticCurveTo(-0.2, 0.36, 0, 0.42)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 })
  g.center()
  return g
}

/** Soft radial gradient drawn once to a canvas; shared by every glow sprite. */
let haloCache: THREE.Texture | undefined
export function haloTexture(): THREE.Texture {
  if (haloCache) return haloCache
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  haloCache = new THREE.CanvasTexture(canvas)
  haloCache.colorSpace = THREE.SRGBColorSpace
  return haloCache
}
