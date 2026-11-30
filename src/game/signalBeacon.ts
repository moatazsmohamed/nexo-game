import * as THREE from 'three'

/** Invalid values are dark; finite counts are whole, clamped progress steps. */
export function signalLightCount(count: number): number {
  return Number.isFinite(count) ? Math.max(0, Math.min(3, Math.floor(count))) : 0
}

/** A walk-up kiosk, not a portal: no animation, dynamic lights, text or collision. */
export class SignalBeacon {
  readonly root = new THREE.Group()
  readonly indicators: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>[] = []
  private readonly on = new THREE.MeshBasicMaterial({ color: '#67fff0', fog: false, toneMapped: false })
  private readonly off = new THREE.MeshBasicMaterial({ color: '#24464d', fog: false, toneMapped: false })
  private count = -1

  constructor() {
    this.root.name = 'signal-station'
    this.root.userData.stationKind = 'signal'
    this.root.visible = false
    const casing = new THREE.MeshStandardMaterial({ color: '#172c40', roughness: 0.7, metalness: 0.35 })
    const metal = new THREE.MeshStandardMaterial({ color: '#92aeb9', roughness: 0.45, metalness: 0.6 })
    const trim = new THREE.MeshBasicMaterial({ color: '#eeb86c', toneMapped: false })
    const box = new THREE.BoxGeometry(1, 1, 1)
    const part = (name: string, material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
      const mesh = new THREE.Mesh(box, material)
      mesh.name = name
      mesh.position.set(x, y, z)
      mesh.scale.set(w, h, d)
      mesh.receiveShadow = true
      this.root.add(mesh)
      return mesh
    }
    part('signal-foot', metal, 0, 0.08, 0, 1.5, 0.16, 0.9)
    part('signal-pedestal', casing, 0, 0.65, 0, 0.7, 1.15, 0.55)
    part('signal-console', casing, 0, 1.43, 0.04, 1.6, 0.68, 0.66)
    part('signal-header', trim, 0, 1.81, 0.04, 1.7, 0.08, 0.7)
    part('signal-indicator-panel', metal, 0, 1.43, 0.38, 1.25, 0.52, 0.08)
    for (let i = 0; i < 3; i += 1) {
      const height = 0.16 + i * 0.1
      const bar = part(`signal-indicator-${i + 1}`, this.off, (i - 1) * 0.36, 1.23 + height / 2, 0.44, 0.23, height, 0.07)
      bar.userData.signalIndicator = i + 1
      this.indicators.push(bar as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>)
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.45, 8), metal)
    mast.name = 'signal-antenna'
    mast.position.set(-0.55, 2.52, -0.13)
    const crossbar = part('signal-antenna-crossbar', metal, -0.55, 3.04, -0.13, 0.8, 0.05, 0.05)
    crossbar.rotation.z = 0.15
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), trim)
    tip.position.set(-0.55, 3.28, -0.13)
    this.root.add(mast, tip)
    this.setLights(0)
  }

  /** Changes only material references when progress changes; all three bars remain physical. */
  setLights(count: number): void {
    const next = signalLightCount(count)
    if (next === this.count) return
    this.count = next
    this.root.userData.signalLights = next
    for (let i = 0; i < this.indicators.length; i += 1) {
      const lit = i < next
      this.indicators[i].material = lit ? this.on : this.off
      this.indicators[i].userData.signalLit = lit
    }
  }
}
