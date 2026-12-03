/**
 * Island outfits. Every island dresses the hero in its own colours and one small trim piece, so a
 * child can tell at a glance which island they are standing on. Nothing here downloads anything:
 * an outfit is a palette plus one hat and one chest badge on the existing hero rig.
 *
 * The five heroes share the outfit; their hair, face and back signature stay their own, which is
 * what keeps Farida, Younes and Salma recognisable from behind.
 */
import * as THREE from 'three'
import { ISLANDS } from './content'

export type OutfitHat = 'none' | 'cap' | 'visor' | 'beanie'

export type Outfit = {
  /** Stable id: an island id, or 'hub' for the starting plaza. */
  id: string
  /** Main garment colour. */
  cloth: string
  trousers: string
  /** Trim colour: scarf, hat and the chest badge. */
  accent: string
  hat: OutfitHat
}

/** The plaza: the hero's own colours, no island trim. */
const HUB: Outfit = { id: 'hub', cloth: '#1f6f86', trousers: '#c9a46a', accent: '#e0622d', hat: 'none' }

/**
 * One palette per island, kept in the island's own colour family but deep enough to read against
 * the ground. Trim comes from the island accent, so the badge and hat match its landmarks.
 */
const ISLAND_OUTFITS: Record<string, Outfit> = {
  mail: { id: 'mail', cloth: '#d2603f', trousers: '#6b4a35', accent: '#ffd35c', hat: 'cap' },
  locks: { id: 'locks', cloth: '#2f6f9e', trousers: '#2d3a52', accent: '#38c6b0', hat: 'beanie' },
  privacy: { id: 'privacy', cloth: '#6a4a9e', trousers: '#35304f', accent: '#ffd35c', hat: 'visor' },
  friends: { id: 'friends', cloth: '#2f8f6f', trousers: '#33503f', accent: '#ffb020', hat: 'cap' },
  lab: { id: 'lab', cloth: '#5a7f2e', trousers: '#3a4432', accent: '#8f8ec0', hat: 'visor' },
  strangers: { id: 'strangers', cloth: '#2f7f7a', trousers: '#2f4a48', accent: '#ffe066', hat: 'beanie' },
  images: { id: 'images', cloth: '#8a4f8f', trousers: '#40304a', accent: '#ff9ecb', hat: 'cap' },
  screentime: { id: 'screentime', cloth: '#3a6fa8', trousers: '#2c3f5c', accent: '#ffd479', hat: 'visor' },
  permissions: { id: 'permissions', cloth: '#e0b25c', trousers: '#6b5227', accent: '#238e99', hat: 'cap' },
}

/** The plaza first, then one outfit per island in island order. */
export const OUTFITS: Outfit[] = [HUB, ...ISLANDS.map(island => ISLAND_OUTFITS[island.id] ?? HUB)]

/** The outfit for an island index; anything unknown or off the map is the plaza outfit. */
export function outfitFor(island: number | null | undefined): Outfit {
  if (island == null || !Number.isInteger(island) || island < 0 || island >= ISLANDS.length) return HUB
  return ISLAND_OUTFITS[ISLANDS[island].id] ?? HUB
}

/**
 * A trim hat on the head joint. Salma wears a hijab, so she keeps her own head shape and the
 * badge carries her island instead: passing `true` skips the hat rather than drawing one over it.
 * The hat can also be overridden, which is how a hat the player picked replaces the island's own.
 */
export function addOutfitHat(head: THREE.Object3D, outfit: Outfit, coveredHead = false, hat: OutfitHat = outfit.hat): void {
  if (coveredHead) return
  addTrimHat(head, hat, outfit.accent)
}

/** One hat shape in one colour, on the head joint. */
export function addTrimHat(head: THREE.Object3D, hat: OutfitHat, color: string): void {
  if (hat === 'none') return
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = `outfit-hat-${hat}`
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    head.add(mesh)
    return mesh
  }
  if (hat === 'cap') {
    // Crown over the hair, and a short brim that only sticks out at the front.
    add(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.12, 0.02).scale.y = 0.75
    add(new THREE.BoxGeometry(0.52, 0.035, 0.3), 0, 0.13, -0.34)
  } else if (hat === 'visor') {
    add(new THREE.BoxGeometry(0.5, 0.035, 0.26), 0, 0.17, -0.35)
    add(new THREE.TorusGeometry(0.36, 0.04, 6, 22), 0, 0.17, 0).rotation.x = Math.PI / 2
  } else {
    // A soft beanie over the hair, with a folded band above the ears.
    add(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.6), 0, 0.1, 0.02).scale.y = 0.85
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 22), 0, 0.06, 0.02)
  }
}

/** One flat plate on the chest, in the island trim colour: the island's badge. */
export function addOutfitBadge(body: THREE.Object3D, outfit: Outfit): void {
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.17, 0.03),
    new THREE.MeshStandardMaterial({ color: outfit.accent, roughness: 0.5 }),
  )
  badge.name = 'island-badge'
  badge.position.set(0, -0.03, -0.35)
  badge.castShadow = true
  body.add(badge)
}
