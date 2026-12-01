import * as THREE from 'three'
import type { Hero } from '../engine/heroes'

type NewHero = Exclude<Hero, 'boy' | 'girl'>

/** Visual-only costumes, facing -Z; back signatures sit on +Z for the chase camera. */
export function populateNewHero(model: THREE.Group, hero: NewHero): THREE.Object3D[] {
  const material = (color: string, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness })
  const skin = material(hero === 'farida' ? '#ad7049' : hero === 'younes' ? '#70452f' : '#aa7454', 0.6)
  const cloth = material(hero === 'farida' ? '#168b8d' : hero === 'younes' ? '#243957' : '#c96e54')
  const trousers = material(hero === 'farida' ? '#14686e' : hero === 'younes' ? '#b6a080' : '#68415c')
  const shoe = material('#f4f1ea', 0.5)
  const eye = material('#211b29', 0.3)
  const add = (name: string, geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = model) => {
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.name = name
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  const group = (name: string, x = 0, y = 0, z = 0) => {
    const result = new THREE.Group()
    result.name = name
    result.position.set(x, y, z)
    model.add(result)
    return result
  }
  add('torso', hero === 'salma'
    ? new THREE.CylinderGeometry(0.29, 0.4, 0.7, 14)
    : new THREE.CapsuleGeometry(0.34, 0.34, 6, 14), cloth, 0, -0.28, 0)
  add('head', new THREE.SphereGeometry(0.36, 22, 16), skin, 0, 0.42, 0)
  for (const sx of [-1, 1]) {
    add(`eye-${sx < 0 ? 'left' : 'right'}`, new THREE.SphereGeometry(0.06, 10, 8), eye, sx * 0.13, 0.46, -0.32)
    if (hero !== 'salma') add('ear', new THREE.SphereGeometry(0.07, 8, 6), skin, sx * 0.36, 0.4, 0)
  }

  if (hero === 'farida') {
    const hair = material('#241813', 0.85)
    const aqua = material('#70e6df', 0.4)
    const brass = material('#e6b763', 0.5)
    add('curly-hair', new THREE.SphereGeometry(0.37, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), hair, 0, 0.48, 0.03)
    for (const sx of [-1, 1]) {
      const bun = group(`puff-bun-${sx < 0 ? 'left' : 'right'}`, sx * 0.31, 0.78, 0.06)
      add('puff-core', new THREE.IcosahedronGeometry(0.2, 1), hair, 0, 0, 0, bun)
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI * 2 / 7
        add('curl', new THREE.IcosahedronGeometry(0.075, 1), hair, Math.cos(angle) * 0.16, Math.sin(angle) * 0.15, 0.07, bun)
      }
      add('overall-strap-front', new THREE.BoxGeometry(0.08, 0.4, 0.035), cloth, sx * 0.18, -0.06, -0.3)
      add('overall-strap-back', new THREE.BoxGeometry(0.08, 0.42, 0.035), cloth, sx * 0.18, -0.08, 0.31)
      add('overall-button', new THREE.SphereGeometry(0.026, 8, 6), brass, sx * 0.18, -0.17, -0.33)
    }
    const glasses = group('aqua-spectacles', 0, 0.46, -0.374)
    for (const sx of [-1, 1]) add('round-frame', new THREE.TorusGeometry(0.102, 0.018, 6, 18), aqua, sx * 0.13, 0, 0, glasses)
    add('spectacle-bridge', new THREE.BoxGeometry(0.07, 0.023, 0.024), aqua, 0, 0, 0, glasses)
    for (const sx of [-1, 1]) add('spectacle-temple', new THREE.BoxGeometry(0.025, 0.025, 0.22), aqua, sx * 0.25, 0, 0.1, glasses)
    const blueprint = group('back-blueprint', 0, -0.2, 0.41)
    const paper = material('#9edbdc')
    const cream = material('#fff0cf')
    add('blueprint-roll', new THREE.CylinderGeometry(0.071, 0.071, 0.46, 12), paper, 0, 0, 0, blueprint).rotation.z = Math.PI / 2
    for (const sx of [-1, 1]) {
      add('paper-end', new THREE.CylinderGeometry(0.074, 0.074, 0.015, 12), cream, sx * 0.23, 0, 0, blueprint).rotation.z = Math.PI / 2
    }
    add('blueprint-tie', new THREE.CylinderGeometry(0.075, 0.075, 0.035, 12), cloth, 0, 0, 0, blueprint).rotation.z = Math.PI / 2
    add('overall-bib', new THREE.BoxGeometry(0.3, 0.24, 0.04), cloth, 0, -0.2, -0.34)
  } else if (hero === 'younes') {
    const hair = material('#1d1714', 0.85)
    const mustard = material('#dcab36')
    const leather = material('#b18554')
    const paper = material('#f5e7c6')
    add('short-coils', new THREE.SphereGeometry(0.365, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), hair, 0, 0.48, 0.03)
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9
      add('coil', new THREE.IcosahedronGeometry(0.07, 1), hair, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3 + 0.04)
    }
    const cap = group('explorer-cap')
    add('cap-crown', new THREE.SphereGeometry(0.37, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mustard, 0, 0.66, 0.02, cap).scale.y = 0.65
    add('cap-brim', new THREE.CylinderGeometry(0.43, 0.43, 0.045, 20), mustard, 0, 0.65, -0.06, cap).scale.z = 1.2
    add('cap-band', new THREE.CylinderGeometry(0.371, 0.371, 0.04, 18), cloth, 0, 0.69, 0.02, cap)
    for (const sx of [-1, 1]) add('vest-pocket', new THREE.BoxGeometry(0.12, 0.16, 0.035), leather, sx * 0.17, -0.3, -0.34)
    add('vest-opening', new THREE.BoxGeometry(0.035, 0.42, 0.035), paper, 0, -0.18, -0.34)
    add('satchel-strap', new THREE.BoxGeometry(0.065, 0.68, 0.035), leather, 0, -0.2, 0.33).rotation.z = -0.45
    const satchel = group('back-map-satchel', 0.06, -0.32, 0.4)
    add('satchel-pouch', new THREE.BoxGeometry(0.34, 0.28, 0.13), leather, 0, 0, 0, satchel)
    add('map-flap', new THREE.BoxGeometry(0.29, 0.19, 0.018), paper, 0, 0.045, 0.075, satchel)
    const ink = material('#426c7b')
    add('map-fold', new THREE.BoxGeometry(0.012, 0.17, 0.012), leather, 0, 0.045, 0.09, satchel)
    add('map-route', new THREE.BoxGeometry(0.2, 0.014, 0.013), ink, 0, 0.045, 0.095, satchel).rotation.z = 0.4
    add('map-marker', new THREE.SphereGeometry(0.024, 8, 6), ink, 0.08, 0.08, 0.095, satchel)
  } else {
    const plum = material('#71386d')
    const cream = material('#fff0d4')
    const hijab = group('plum-hijab')
    // Back hemisphere, crown and side folds frame the face without any hair meshes.
    add('hijab-back', new THREE.SphereGeometry(0.395, 18, 14, 0, Math.PI), plum, 0, 0.43, 0.02, hijab)
    add('hijab-crown', new THREE.SphereGeometry(0.395, 18, 10, 0, Math.PI * 2, 0, 1.18), plum, 0, 0.43, 0.02, hijab)
    for (const sx of [-1, 1]) add('hijab-side-fold', new THREE.CapsuleGeometry(0.095, 0.35, 4, 8), plum, sx * 0.31, 0.28, -0.03, hijab)
    add('hijab-shoulder-wrap', new THREE.CapsuleGeometry(0.34, 0.12, 4, 14), plum, 0, 0.015, 0.06, hijab).scale.set(1.12, 0.38, 1)
    add('hijab-drape', new THREE.ConeGeometry(0.34, 0.55, 12), plum, 0, 0.2, 0.21, hijab).scale.z = 0.6
    add('tunic-hem', new THREE.CylinderGeometry(0.395, 0.4, 0.06, 14), cream, 0, -0.6, 0)
    const crane = group('back-origami-crane', 0, -0.3, 0.41)
    const triangle = (name: string, points: [number, number][]) => {
      const shape = new THREE.Shape()
      shape.moveTo(points[0][0], points[0][1])
      points.slice(1).forEach(([x, y]) => shape.lineTo(x, y))
      shape.closePath()
      return add(name, new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, steps: 1 }), cream, 0, 0, 0, crane)
    }
    triangle('crane-wing-left', [[0, -0.035], [-0.24, 0.16], [-0.12, -0.1]])
    triangle('crane-wing-right', [[0, -0.035], [0.24, 0.16], [0.12, -0.1]])
    triangle('crane-body', [[-0.1, -0.04], [0.1, -0.04], [0, -0.16]])
    triangle('crane-neck', [[0.03, -0.04], [0.09, 0.19], [0.14, 0.14]])
    triangle('crane-beak', [[0.09, 0.19], [0.14, 0.14], [0.19, 0.15]])
  }

  // Keep the original pivot positions and interleaved arm/leg ordering for the walk cycle.
  const limbs: THREE.Object3D[] = []
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right'
    const arm = new THREE.Group()
    arm.name = `arm-${side}`
    arm.position.set(sx * 0.38, -0.08, 0)
    add('sleeve', new THREE.CapsuleGeometry(0.09, 0.3, 4, 8), cloth, 0, -0.2, 0, arm)
    add('hand', new THREE.SphereGeometry(0.09, 8, 6), skin, 0, -0.42, 0, arm)
    model.add(arm)
    const leg = new THREE.Group()
    leg.name = `leg-${side}`
    leg.position.set(sx * 0.15, -0.6, 0)
    add('trouser-leg', new THREE.CapsuleGeometry(0.1, 0.16, 4, 8), trousers, 0, -0.1, 0, leg)
    add('shoe', new THREE.BoxGeometry(0.18, 0.12, 0.3), shoe, 0, -0.26, -0.04, leg)
    model.add(leg)
    limbs.push(arm, leg)
  }
  return limbs
}

/** Each avatar owns its geometries/materials. Shared references within it are released once. */
export function releaseAvatarResources(model: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    geometries.add(object.geometry)
    const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
    meshMaterials.forEach(mat => materials.add(mat))
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(mat => mat.dispose())
}
