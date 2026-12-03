import * as THREE from 'three'
import type { GuardianProp, GuardianSpec } from './guardians'

/**
 * A guardian is built from primitives, the same way the companion owls are: a round body in the
 * island's colour, big friendly eyes, and one small tool that shows what the island is about.
 * Nothing glows, nothing blinks, nothing spins.
 */
const standard = (color: string) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.55, metalness: 0.05 })

function tool(kind: GuardianProp, accent: string): THREE.Group {
  const group = new THREE.Group()
  switch (kind) {
    case 'envelope': {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.06), standard('#fffdf6')))
      const flap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.1, 3), standard(accent))
      flap.rotation.x = Math.PI
      flap.position.y = 0.1
      group.add(flap)
      break
    }
    case 'lock': {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.1), standard(accent)))
      const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 10, 20, Math.PI), standard('#fffdf6'))
      shackle.position.y = 0.12
      group.add(shackle)
      break
    }
    case 'flower': {
      for (let i = 0; i < 5; i++) {
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), standard(accent))
        const a = (i / 5) * Math.PI * 2
        petal.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0)
        group.add(petal)
      }
      group.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), standard('#ffc44d')))
      break
    }
    case 'hand': {
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), standard('#ffe0c2'))
      palm.scale.set(1, 0.9, 0.6)
      group.add(palm)
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.07, 6, 8), standard('#ffe0c2'))
        finger.position.set(-0.07 + i * 0.047, 0.13, 0)
        group.add(finger)
      }
      break
    }
    case 'wrench': {
      group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10), standard('#cfdbe1')))
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.032, 10, 18, Math.PI * 1.4), standard('#cfdbe1'))
      head.position.y = 0.2
      group.add(head)
      break
    }
    case 'door': {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.07), standard(accent)))
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), standard('#ffd35c'))
      knob.position.set(0.07, 0, 0.05)
      group.add(knob)
      break
    }
    case 'camera': {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.12), standard('#cfdbe1')))
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 16), standard(accent))
      lens.rotation.x = Math.PI / 2
      lens.position.z = 0.08
      group.add(lens)
      break
    }
    case 'clock': {
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 24), standard('#fffdf6'))
      face.rotation.x = Math.PI / 2
      group.add(face)
      const minute = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.02), standard('#1b2a6b'))
      minute.position.set(0, 0.04, 0.04)
      group.add(minute)
      const hour = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), standard('#ff8a7a'))
      hour.position.set(0.03, 0, 0.04)
      group.add(hour)
      break
    }
  }
  return group
}

export class Guardian {
  readonly root = new THREE.Group()
  private readonly parts: THREE.Mesh[] = []

  constructor(spec: GuardianSpec, colors: { color: string; accent: string }) {
    const add = (mesh: THREE.Mesh) => {
      this.parts.push(mesh)
      this.root.add(mesh)
      return mesh
    }

    const body = add(new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 32), standard(colors.color)))
    body.scale.set(1, 0.94, 0.9)

    const belly = add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 24), standard('#fff8eb')))
    belly.position.set(0, -0.12, 0.34)
    belly.scale.set(1, 0.85, 0.35)

    for (const side of [-1, 1]) {
      const eye = add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 20), standard('#ffffff')))
      eye.position.set(side * 0.17, 0.12, 0.37)
      const pupil = add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), standard('#1b2a6b')))
      pupil.position.set(side * 0.17, 0.12, 0.47)
      const foot = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), standard(colors.accent)))
      foot.scale.set(1, 0.5, 1)
      foot.position.set(side * 0.19, -0.44, 0.06)
    }

    const smile = add(new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 20, Math.PI), standard('#1b2a6b')))
    smile.rotation.z = Math.PI
    smile.position.set(0, -0.02, 0.43)

    const held = tool(spec.prop, colors.accent)
    held.scale.setScalar(1.45)
    held.position.set(0.44, 0.3, 0.12)
    held.rotation.z = -0.3
    this.root.add(held)
  }

  dispose(): void {
    for (const part of this.parts) {
      part.geometry.dispose()
      const material = part.material
      if (Array.isArray(material)) material.forEach(m => m.dispose())
      else material.dispose()
    }
    this.parts.length = 0
    this.root.clear()
  }
}
