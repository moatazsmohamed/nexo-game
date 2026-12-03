/**
 * Player-picked accessories: glasses and a hat, chosen in Settings and saved with the character.
 * They ride on top of the island outfit, so the island still colours the hero while the choice
 * stays the child's own. Every piece is a few flat shapes on the existing head joint: nothing is
 * downloaded and nothing flashes.
 */
import * as THREE from 'three'
import type { OutfitHat } from './outfits'

export type GlassesId = 'none' | 'round' | 'square' | 'sun'
/** 'auto' keeps the island's own hat; 'none' takes the hat off. */
export type HatChoice = 'auto' | 'none' | 'cap' | 'visor' | 'beanie'
export type Accessories = { glasses: GlassesId; hat: HatChoice }

export const GLASSES_IDS: readonly GlassesId[] = ['none', 'round', 'square', 'sun']
export const HAT_CHOICES: readonly HatChoice[] = ['auto', 'none', 'cap', 'visor', 'beanie']
export const DEFAULT_ACCESSORIES: Accessories = { glasses: 'none', hat: 'auto' }

export function isGlasses(value: unknown): value is GlassesId {
  return typeof value === 'string' && (GLASSES_IDS as readonly string[]).includes(value)
}

export function isHatChoice(value: unknown): value is HatChoice {
  return typeof value === 'string' && (HAT_CHOICES as readonly string[]).includes(value)
}

/** Untrusted stored data: anything unrecognised falls back to the default piece, never throws. */
export function parseAccessories(value: unknown): Accessories {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_ACCESSORIES }
  const o = value as Record<string, unknown>
  return { glasses: isGlasses(o.glasses) ? o.glasses : 'none', hat: isHatChoice(o.hat) ? o.hat : 'auto' }
}

/** The hat actually drawn: the island's own unless the player picked one. */
export function resolveHat(islandHat: OutfitHat, choice: HatChoice): OutfitHat {
  if (choice === 'auto') return islandHat
  return choice === 'none' ? 'none' : choice
}

/** Glasses on the face, at the eye line on the -Z side the camera reads as the front. */
export function addGlasses(head: THREE.Object3D, glasses: GlassesId): void {
  if (glasses === 'none') return
  const frame = new THREE.MeshStandardMaterial({ color: glasses === 'sun' ? '#332f45' : '#2b2536', roughness: glasses === 'sun' ? 0.25 : 0.55 })
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, frame)
    mesh.name = `glasses-${glasses}`
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    head.add(mesh)
    return mesh
  }
  if (glasses === 'round') {
    for (const x of [-0.13, 0.13]) add(new THREE.TorusGeometry(0.11, 0.022, 6, 18), x, 0.04, -0.34)
    add(new THREE.BoxGeometry(0.09, 0.022, 0.03), 0, 0.04, -0.34)
  } else if (glasses === 'square') {
    for (const x of [-0.13, 0.13]) add(new THREE.BoxGeometry(0.2, 0.14, 0.03), x, 0.04, -0.35)
    add(new THREE.BoxGeometry(0.08, 0.025, 0.03), 0, 0.04, -0.35)
  } else {
    // Dark lenses, barely curved, so they read as sunglasses and never catch a bright highlight.
    for (const x of [-0.13, 0.13]) add(new THREE.SphereGeometry(0.1, 12, 8), x, 0.04, -0.36).scale.z = 0.3
    add(new THREE.BoxGeometry(0.08, 0.025, 0.03), 0, 0.04, -0.36)
  }
}
