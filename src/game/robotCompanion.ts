/**
 * The robot companion: a small friendly robot that hovers beside the hero instead of an owl. It is
 * built from flat, rounded shapes with soft steady colours, so nothing flashes and nothing glows
 * hard. The model and its idle pose are pure, which keeps the geometry testable without a renderer.
 */
import * as THREE from 'three'
import type { Companion } from './companions'

export type RobotRig = {
  root: THREE.Group
  head: THREE.Group
  arms: [THREE.Group, THREE.Group]
  eyes: THREE.Mesh[]
  hover: THREE.Mesh
}

export type RobotPose = {
  /** Vertical bob of the whole robot, in world units. */
  bob: number
  /** Forward lean while it follows the hero. */
  lean: number
  /** Arm swing for the left and right arm, in radians. */
  armX: [number, number]
  /** Head tilt, in radians. */
  head: number
}

const TAU = Math.PI * 2

/** A steady, quiet idle: a slow bob, a small lean while following, and a gentle arm sway. */
export function robotPose(elapsed: number, moving = false, reducedMotion = false): RobotPose {
  const t = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0
  const amount = reducedMotion ? 0 : 1
  const sway = Math.sin(t * 2.4)
  return {
    bob: Math.sin(t * 1.9) * 0.035 * amount,
    lean: (moving ? -0.16 : -0.04) * amount + 0,
    armX: [sway * 0.16 * amount + 0, -sway * 0.16 * amount + 0],
    head: Math.sin(t * 1.3 + 0.7) * 0.08 * amount,
  }
}

/** Build the robot from a companion's palette, so it stays in the same colour family. */
export function buildRobotCompanion(companion: Companion): RobotRig {
  const root = new THREE.Group()
  root.name = `companion-${companion.id}`
  const shell = new THREE.MeshStandardMaterial({ color: companion.color, roughness: 0.55 })
  const panel = new THREE.MeshStandardMaterial({ color: companion.belly, roughness: 0.5 })
  const accent = new THREE.MeshStandardMaterial({ color: companion.accent, roughness: 0.45 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2b3138', roughness: 0.6 })
  const eye = new THREE.MeshStandardMaterial({ color: companion.eyeColor, roughness: 0.35, emissive: companion.eyeColor, emissiveIntensity: 0.35 })
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, name = ''): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    if (name) mesh.name = name
    parent.add(mesh)
    return mesh
  }

  // Torso: a boxy shell with a lighter belly panel, so it reads as a machine and not an owl.
  const torso = new THREE.Group()
  torso.name = 'robot-torso'
  torso.position.y = 0.02
  root.add(torso)
  add(torso, new THREE.BoxGeometry(0.34, 0.3, 0.26), shell, 0, 0, 0, 'robot-shell')
  add(torso, new THREE.BoxGeometry(0.22, 0.16, 0.02), panel, 0, -0.02, -0.14, 'robot-belly')
  add(torso, new THREE.BoxGeometry(0.08, 0.03, 0.02), accent, 0, 0.06, -0.14, 'robot-light')

  // Head: a smaller box with a dark visor band and two soft round eyes.
  const head = new THREE.Group()
  head.name = 'robot-head'
  head.position.y = 0.26
  torso.add(head)
  add(head, new THREE.BoxGeometry(0.28, 0.22, 0.24), shell, 0, 0, 0, 'robot-skull')
  add(head, new THREE.BoxGeometry(0.26, 0.09, 0.02), dark, 0, 0.01, -0.125, 'robot-visor')
  const eyes = [-0.07, 0.07].map(x => add(head, new THREE.SphereGeometry(0.035, 10, 8), eye, x, 0.01, -0.135, 'robot-eye'))
  // Antenna with a soft ball on top: the one thing that says "robot" from far away.
  add(head, new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), dark, 0.09, 0.18, 0, 'robot-antenna')
  add(head, new THREE.SphereGeometry(0.035, 10, 8), accent, 0.09, 0.26, 0, 'robot-antenna-tip')
  for (const side of [-1, 1]) add(head, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 10), accent, side * 0.15, 0.02, 0, 'robot-ear').rotation.z = Math.PI / 2

  // Stubby arms on their own pivots, so the pose can swing them.
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Group()
    arm.name = `robot-arm-${side < 0 ? 'left' : 'right'}`
    arm.position.set(side * 0.19, 0.05, 0)
    torso.add(arm)
    add(arm, new THREE.CapsuleGeometry(0.045, 0.1, 4, 8), shell, 0, -0.08, 0, 'robot-arm-shell')
    add(arm, new THREE.SphereGeometry(0.05, 10, 8), accent, 0, -0.16, 0, 'robot-hand')
    return arm
  }) as [THREE.Group, THREE.Group]

  // Hover ring: it floats, so the hero's walk cycle never has to reach it.
  const hover = add(root, new THREE.TorusGeometry(0.16, 0.035, 8, 20), accent, 0, -0.2, 0, 'robot-hover')
  hover.rotation.x = Math.PI / 2
  add(root, new THREE.CylinderGeometry(0.1, 0.13, 0.06, 12), dark, 0, -0.16, 0, 'robot-base')

  root.scale.setScalar(companion.scale * 1.15)
  return { root, head, arms, eyes, hover }
}

/** Apply an idle pose to a built rig. The caller owns the travel position. */
export function applyRobotPose(rig: RobotRig, pose: RobotPose): void {
  rig.root.position.y += pose.bob
  rig.root.rotation.x = pose.lean
  rig.head.rotation.x = pose.head
  rig.arms[0].rotation.x = pose.armX[0]
  rig.arms[1].rotation.x = pose.armX[1]
  rig.hover.rotation.z = (rig.hover.rotation.z + TAU / 240) % TAU
}
