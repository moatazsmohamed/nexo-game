import * as THREE from 'three'
import { THEMES, type Role, type Theme } from './themes'

/**
 * Shared material registry. `mat(role)` returns the same material for every mesh with that role;
 * `apply(theme)` repaints them all in place.
 */
export class Materials {
  private readonly cache = new Map<string, THREE.MeshStandardMaterial>()
  private readonly edgeMats: THREE.LineBasicMaterial[] = []
  private readonly edgeLines: THREE.LineSegments[] = []
  theme: Theme = THEMES.story
  /** Outlines cost one draw call per mesh; the low quality preset turns them off. */
  outlines = true

  mat(role: Role): THREE.MeshStandardMaterial {
    let m = this.cache.get(role)
    if (!m) {
      m = new THREE.MeshStandardMaterial({ flatShading: true })
      this.cache.set(role, m)
      this.paint(role, m)
    }
    return m
  }

  /** Attach an outline to a mesh; visible only in themes with edges. */
  outline(mesh: THREE.Mesh, threshold = 30): void {
    const mat = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false })
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold), mat)
    lines.raycast = () => undefined
    mesh.add(lines)
    this.edgeMats.push(mat)
    this.edgeLines.push(lines)
    this.paintEdges(mat, lines)
  }

  /** Show or hide every outline at once (cheap: it only toggles visibility). */
  setOutlines(on: boolean): void {
    this.outlines = on
    this.edgeMats.forEach((m, i) => this.paintEdges(m, this.edgeLines[i]))
  }

  apply(theme: Theme): void {
    this.theme = theme
    for (const [role, m] of this.cache) this.paint(role, m)
    this.edgeMats.forEach((m, i) => this.paintEdges(m, this.edgeLines[i]))
  }

  private paint(role: string, m: THREE.MeshStandardMaterial): void {
    const p = this.theme.roles[role] ?? { color: '#ff00ff' }
    m.color.set(p.color)
    m.emissive.set(p.emissive ?? '#000000')
    m.emissiveIntensity = p.ei ?? 0
    m.roughness = p.rough ?? 0.9
    m.metalness = p.metal ?? 0
  }

  private paintEdges(m: THREE.LineBasicMaterial, lines: THREE.LineSegments): void {
    const e = this.theme.edges
    lines.visible = this.outlines && !!e
    if (e) {
      m.color.set(e.color)
      m.opacity = e.opacity
    }
  }
}
