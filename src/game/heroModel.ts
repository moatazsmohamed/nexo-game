import * as THREE from 'three'
import type { Hero } from '../engine/heroes'
import { addOutfitBadge, addOutfitHat, type Outfit } from './outfits'
import { addGlasses, DEFAULT_ACCESSORIES, resolveHat, type Accessories } from './accessories'

type NewHero = Exclude<Hero, 'boy' | 'girl'>

export type LimbRig = { upper: THREE.Object3D; lower: THREE.Object3D; end: THREE.Object3D }
/** The joint layout the shared walk cycle, breath, dash lean and scarf swing animate. */
export type HeroRig = {
  body: THREE.Object3D
  head: THREE.Object3D
  arms: [LimbRig, LimbRig]
  legs: [LimbRig, LimbRig]
  scarf: THREE.Object3D
  ponytail?: THREE.Object3D
}

/**
 * Costume for the three extra heroes, facing -Z, with the back signature on +Z for the chase
 * camera. Every piece is built in model space and then attached to the shared rig joints, so one
 * animation drives all five heroes and each costume moves like the two original ones.
 */
export function populateNewHero(model: THREE.Group, hero: NewHero, outfit: Outfit, accessories: Accessories = DEFAULT_ACCESSORIES): HeroRig {
  const material = (color: string, roughness = 0.7) => new THREE.MeshStandardMaterial({ color, roughness })
  const skin = material(hero === 'farida' ? '#ad7049' : hero === 'younes' ? '#70452f' : '#aa7454', 0.6)
  // Clothes come from the island outfit; skin and hair stay the hero's own.
  const cloth = material(outfit.cloth)
  const trousers = material(outfit.trousers)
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
  const group = (name: string, x = 0, y = 0, z = 0, parent: THREE.Object3D = model) => {
    const result = new THREE.Group()
    result.name = name
    result.position.set(x, y, z)
    parent.add(result)
    return result
  }

  // Joints first: the same pivot positions the boy/girl avatar uses.
  const body = group('body', 0, -0.28, 0)
  const head = group('head', 0, 0.42, 0)
  const scarf = group('scarf', 0, 0.34, 0, body)

  const headParts: THREE.Object3D[] = []
  const bodyParts: THREE.Object3D[] = []
  const backParts: THREE.Object3D[] = []

  bodyParts.push(add('torso', hero === 'salma'
    ? new THREE.CylinderGeometry(0.29, 0.4, 0.7, 14)
    : new THREE.CapsuleGeometry(0.34, 0.34, 6, 14), cloth, 0, -0.28, 0))
  headParts.push(add('face', new THREE.SphereGeometry(0.36, 22, 16), skin, 0, 0.42, 0))
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'left' : 'right'
    headParts.push(add(`eye-${side}`, new THREE.SphereGeometry(0.06, 10, 8), eye, sx * 0.13, 0.46, -0.32))
    if (hero !== 'salma') headParts.push(add(`ear-${side}`, new THREE.SphereGeometry(0.07, 8, 6), skin, sx * 0.36, 0.4, 0))
  }

  if (hero === 'farida') {
    const hair = material('#241813', 0.85)
    const aqua = material('#70e6df', 0.4)
    const brass = material('#e6b763', 0.5)
    headParts.push(add('curly-hair', new THREE.SphereGeometry(0.37, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), hair, 0, 0.48, 0.03))
    for (const sx of [-1, 1]) {
      const bun = group(`puff-bun-${sx < 0 ? 'left' : 'right'}`, sx * 0.31, 0.78, 0.06)
      add('puff-core', new THREE.IcosahedronGeometry(0.2, 1), hair, 0, 0, 0, bun)
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI * 2 / 7
        add('curl', new THREE.IcosahedronGeometry(0.075, 1), hair, Math.cos(angle) * 0.16, Math.sin(angle) * 0.15, 0.07, bun)
      }
      headParts.push(bun)
      bodyParts.push(add('overall-strap-front', new THREE.BoxGeometry(0.08, 0.4, 0.035), cloth, sx * 0.18, -0.06, -0.3))
      bodyParts.push(add('overall-strap-back', new THREE.BoxGeometry(0.08, 0.42, 0.035), cloth, sx * 0.18, -0.08, 0.31))
      bodyParts.push(add('overall-button', new THREE.SphereGeometry(0.026, 8, 6), brass, sx * 0.18, -0.17, -0.33))
    }
    // Her own aqua spectacles are part of her portrait, so they only give way to a pair the
    // player actually picked; 'none' leaves her as she is drawn everywhere else.
    if (accessories.glasses === 'none') {
      const glasses = group('aqua-spectacles', 0, 0.46, -0.374)
      for (const sx of [-1, 1]) add('round-frame', new THREE.TorusGeometry(0.102, 0.018, 6, 18), aqua, sx * 0.13, 0, 0, glasses)
      add('spectacle-bridge', new THREE.BoxGeometry(0.07, 0.023, 0.024), aqua, 0, 0, 0, glasses)
      for (const sx of [-1, 1]) add('spectacle-temple', new THREE.BoxGeometry(0.025, 0.025, 0.22), aqua, sx * 0.25, 0, 0.1, glasses)
      headParts.push(glasses)
    }
    const blueprint = group('back-blueprint', 0, -0.2, 0.41)
    const paper = material('#9edbdc')
    const cream = material('#fff0cf')
    add('blueprint-roll', new THREE.CylinderGeometry(0.071, 0.071, 0.46, 12), paper, 0, 0, 0, blueprint).rotation.z = Math.PI / 2
    for (const sx of [-1, 1]) {
      add('paper-end', new THREE.CylinderGeometry(0.074, 0.074, 0.015, 12), cream, sx * 0.23, 0, 0, blueprint).rotation.z = Math.PI / 2
    }
    add('blueprint-tie', new THREE.CylinderGeometry(0.075, 0.075, 0.035, 12), cloth, 0, 0, 0, blueprint).rotation.z = Math.PI / 2
    bodyParts.push(add('overall-bib', new THREE.BoxGeometry(0.3, 0.24, 0.04), cloth, 0, -0.2, -0.34))
    backParts.push(blueprint)
  } else if (hero === 'younes') {
    const hair = material('#1d1714', 0.85)
    const mustard = material('#dcab36')
    const leather = material('#b18554')
    const paper = material('#f5e7c6')
    headParts.push(add('short-coils', new THREE.SphereGeometry(0.365, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), hair, 0, 0.48, 0.03))
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9
      headParts.push(add('coil', new THREE.IcosahedronGeometry(0.07, 1), hair, Math.cos(a) * 0.3, 0.6, Math.sin(a) * 0.3 + 0.04))
    }
    const cap = group('explorer-cap')
    add('cap-crown', new THREE.SphereGeometry(0.37, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mustard, 0, 0.66, 0.02, cap).scale.y = 0.65
    add('cap-brim', new THREE.CylinderGeometry(0.43, 0.43, 0.045, 20), mustard, 0, 0.65, -0.06, cap).scale.z = 1.2
    add('cap-band', new THREE.CylinderGeometry(0.371, 0.371, 0.04, 18), cloth, 0, 0.69, 0.02, cap)
    headParts.push(cap)
    for (const sx of [-1, 1]) bodyParts.push(add('vest-pocket', new THREE.BoxGeometry(0.12, 0.16, 0.035), leather, sx * 0.17, -0.3, -0.34))
    bodyParts.push(add('vest-opening', new THREE.BoxGeometry(0.035, 0.42, 0.035), paper, 0, -0.18, -0.34))
    const strap = add('satchel-strap', new THREE.BoxGeometry(0.065, 0.68, 0.035), leather, 0, -0.2, 0.33)
    strap.rotation.z = -0.45
    bodyParts.push(strap)
    const satchel = group('back-map-satchel', 0.06, -0.32, 0.4)
    add('satchel-pouch', new THREE.BoxGeometry(0.34, 0.28, 0.13), leather, 0, 0, 0, satchel)
    add('map-flap', new THREE.BoxGeometry(0.29, 0.19, 0.018), paper, 0, 0.045, 0.075, satchel)
    const ink = material('#426c7b')
    add('map-fold', new THREE.BoxGeometry(0.012, 0.17, 0.012), leather, 0, 0.045, 0.09, satchel)
    add('map-route', new THREE.BoxGeometry(0.2, 0.014, 0.013), ink, 0, 0.045, 0.095, satchel).rotation.z = 0.4
    add('map-marker', new THREE.SphereGeometry(0.024, 8, 6), ink, 0.08, 0.08, 0.095, satchel)
    backParts.push(satchel)
  } else {
    const plum = material('#71386d')
    const cream = material('#fff0d4')
    const hijab = group('plum-hijab')
    // Back hemisphere, crown and side folds frame the face without any hair meshes.
    add('hijab-back', new THREE.SphereGeometry(0.395, 18, 14, 0, Math.PI), plum, 0, 0.43, 0.02, hijab)
    add('hijab-crown', new THREE.SphereGeometry(0.395, 18, 10, 0, Math.PI * 2, 0, 1.18), plum, 0, 0.43, 0.02, hijab)
    for (const sx of [-1, 1]) add('hijab-side-fold', new THREE.CapsuleGeometry(0.095, 0.35, 4, 8), plum, sx * 0.31, 0.28, -0.03, hijab)
    headParts.push(hijab)
    const wrap = add('hijab-shoulder-wrap', new THREE.CapsuleGeometry(0.34, 0.12, 4, 14), plum, 0, 0.015, 0.06)
    wrap.scale.set(1.12, 0.38, 1)
    bodyParts.push(wrap)
    const drape = add('hijab-drape', new THREE.ConeGeometry(0.34, 0.55, 12), plum, 0, 0.2, 0.21)
    drape.scale.z = 0.6
    bodyParts.push(drape)
    bodyParts.push(add('tunic-hem', new THREE.CylinderGeometry(0.395, 0.4, 0.06, 14), cream, 0, -0.6, 0))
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
    backParts.push(crane)
  }

  // Two-segment limbs on the same pivots as the boy/girl rig, so the walk cycle reads the same.
  const limb = (side: 'left' | 'right', x: number, y: number, kind: 'arm' | 'thigh'): LimbRig => {
    const upper = group(`${kind === 'arm' ? 'arm' : 'thigh'}-${side}`, x, y, 0)
    add(kind === 'arm' ? 'sleeve' : 'trouser-leg', kind === 'arm' ? new THREE.CapsuleGeometry(0.09, 0.3, 4, 8) : new THREE.CapsuleGeometry(0.1, 0.16, 4, 8), kind === 'arm' ? cloth : trousers, 0, kind === 'arm' ? -0.14 : -0.07, 0, upper)
    const lower = group(`${kind === 'arm' ? 'forearm' : 'shin'}-${side}`, 0, kind === 'arm' ? -0.22 : -0.12, 0, upper)
    add(kind === 'arm' ? 'forearm-mesh' : 'shin-mesh', kind === 'arm' ? new THREE.CapsuleGeometry(0.082, 0.24, 4, 8) : new THREE.CapsuleGeometry(0.09, 0.18, 4, 8), kind === 'arm' ? skin : trousers, 0, kind === 'arm' ? -0.1 : -0.07, 0, lower)
    const end = group(`${kind === 'arm' ? 'hand' : 'feet'}-${side}`, 0, kind === 'arm' ? -0.2 : -0.14, 0, lower)
    add(kind === 'arm' ? 'hand-mesh' : 'shoe', kind === 'arm' ? new THREE.SphereGeometry(0.09, 8, 6) : new THREE.BoxGeometry(0.18, 0.12, 0.3), kind === 'arm' ? skin : shoe, 0, 0, kind === 'arm' ? 0 : -0.07, end)
    return { upper, lower, end }
  }
  const arms: [LimbRig, LimbRig] = [limb('left', -0.38, -0.08, 'arm'), limb('right', 0.38, -0.08, 'arm')]
  const legs: [LimbRig, LimbRig] = [limb('left', -0.15, -0.6, 'thigh'), limb('right', 0.15, -0.6, 'thigh')]

  // attach() keeps every piece exactly where it was drawn and re-parents it onto its joint.
  for (const part of headParts) head.attach(part)
  for (const part of bodyParts) body.attach(part)
  // The back signature hangs from the scarf joint, so it swings with the run and the dash.
  for (const part of backParts) scarf.attach(part)

  addOutfitHat(head, outfit, hero === 'salma', resolveHat(outfit.hat, accessories.hat))
  addGlasses(head, accessories.glasses)
  addOutfitBadge(body, outfit)

  return { body, head, arms, legs, scarf }
}
