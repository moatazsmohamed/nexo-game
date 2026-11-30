import * as THREE from 'three'
import type { ThemeId } from '../engine/save'
import { ISLANDS, THEME_NAMES } from './content'

/**
 * Three switchable art directions. Geometry is built once; every mesh takes its material from a
 * shared role registry, so switching a theme only repaints materials, sky, fog, lights and outline
 * edges. Nothing in physics changes.
 */
export type Paint = { color: string; emissive?: string; ei?: number; rough?: number; metal?: number }

export type Theme = {
  id: ThemeId
  name: string
  desc: string
  skyTop: string
  horizon: string
  fogNear: number
  fogFar: number
  sun: string
  sunI: number
  hemiSky: string
  hemiGround: string
  hemiI: number
  exposure: number
  stars: boolean
  /** Outline edges drawn on flagged meshes (null = none). */
  edges: { color: string; opacity: number } | null
  cloudTop: string
  cloudBottom: string
  roles: Record<string, Paint>
}

const BASE_ROLES = {
  grass: '', grassDark: '', rock: '', rockDark: '', stone: '', trunk: '', leaf0: '', leaf1: '', leaf2: '',
  bridge: '', rail: '', wall: '', roof: '', crystal: '', gold: '', white: '', dark: '', red: '', barrier: '',
}
export type Role = keyof typeof BASE_ROLES | `isl:${string}:${'ground' | 'main' | 'accent'}`

function islandRoles(fn: (c: { color: string; accent: string; ground: string }) => { ground: Paint; main: Paint; accent: Paint }): Record<string, Paint> {
  const out: Record<string, Paint> = {}
  for (const isl of ISLANDS) {
    const r = fn(isl)
    out[`isl:${isl.id}:ground`] = r.ground
    out[`isl:${isl.id}:main`] = r.main
    out[`isl:${isl.id}:accent`] = r.accent
  }
  return out
}

const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()

/** Opaque, unlit scenery colors; route symbols stay readable without bloom or outlines. */
export const NEON_SCENERY_PALETTE = { body: '#24345c', cyan: '#5ef2ff', amber: '#ffc56b' } as const

export const THEMES: Record<ThemeId, Theme> = {
  story: {
    id: 'story',
    ...THEME_NAMES.story,
    skyTop: '#4f8fe0', horizon: '#ffd9b8', fogNear: 60, fogFar: 190,
    sun: '#fff0d8', sunI: 2.2, hemiSky: '#cfe8ff', hemiGround: '#7a5d48', hemiI: 1.05, exposure: 1,
    stars: false, edges: null, cloudTop: '#ffffff', cloudBottom: '#f3d6d6',
    roles: {
      grass: { color: '#86d37a' }, grassDark: { color: '#5bb565' }, rock: { color: '#a07a62' }, rockDark: { color: '#6e5444' },
      stone: { color: '#f0dcb4' }, trunk: { color: '#80553a' }, leaf0: { color: '#4fa860' }, leaf1: { color: '#6cc46a' }, leaf2: { color: '#f2a65a' },
      bridge: { color: '#fff7ec' }, rail: { color: '#ffd3a8' }, wall: { color: '#fff3e0' }, roof: { color: '#e8716a' },
      crystal: { color: '#8ee9ff', emissive: '#8ee9ff', ei: 1.6 }, gold: { color: '#ffd35c', emissive: '#ffb020', ei: 1.8, rough: 0.3 },
      white: { color: '#ffffff' }, dark: { color: '#2b2747' }, red: { color: '#e5534b' },
      barrier: { color: '#ffcf6b', emissive: '#ffb020', ei: 1.2 },
      ...islandRoles(i => ({ ground: { color: i.ground }, main: { color: i.color }, accent: { color: i.accent, emissive: i.accent, ei: 0.25 } })),
    },
  },
  neon: {
    id: 'neon',
    ...THEME_NAMES.neon,
    skyTop: '#080d26', horizon: '#18254d', fogNear: 65, fogFar: 270,
    sun: '#b9c8ff', sunI: 1.1, hemiSky: '#6c7cff', hemiGround: '#1a0f33', hemiI: 0.9, exposure: 1.15,
    stars: true, edges: { color: '#5ef2ff', opacity: 0.85 }, cloudTop: '#34456e', cloudBottom: '#151d3d',
    roles: {
      grass: { color: '#1d2357', emissive: '#2b3a9c', ei: 0.35, rough: 0.4, metal: 0.4 }, grassDark: { color: '#141a44' },
      rock: { color: '#231a4a', rough: 0.5, metal: 0.3 }, rockDark: { color: '#170f33' },
      stone: { color: '#2c2f7a', emissive: '#3b5bff', ei: 0.6, metal: 0.4 }, trunk: { color: '#2a2060' },
      leaf0: { color: '#1fe2c4', emissive: '#1fe2c4', ei: 0.9 }, leaf1: { color: '#ffc56b', emissive: '#ffc56b', ei: 0.7 }, leaf2: { color: '#5ef2ff', emissive: '#5ef2ff', ei: 0.9 },
      bridge: { color: '#172746', emissive: '#294470', ei: 0.22, metal: 0.25, rough: 0.5 }, rail: { color: '#5ef2ff', emissive: '#5ef2ff', ei: 1.1 },
      wall: { color: '#20205a', metal: 0.5, rough: 0.35 }, roof: { color: '#ffc56b', emissive: '#ffc56b', ei: 1.1 },
      crystal: { color: '#5ef2ff', emissive: '#5ef2ff', ei: 3 }, gold: { color: '#ffe066', emissive: '#ffcc33', ei: 2.6, rough: 0.2, metal: 0.3 },
      white: { color: '#d8e4ff', emissive: '#8fb0ff', ei: 0.5 }, dark: { color: '#0d0a26' }, red: { color: '#ffc56b', emissive: '#ffc56b', ei: 1.1 },
      barrier: { color: '#ffc56b', emissive: '#ffc56b', ei: 1.2 },
      ...islandRoles(i => ({
        ground: { color: mix(i.color, '#10123a', 0.82), emissive: i.color, ei: 0.12, rough: 0.35, metal: 0.4 },
        main: { color: mix(i.color, '#202060', 0.45), emissive: i.color, ei: 1.2, metal: 0.4 },
        accent: { color: '#5ef2ff', emissive: '#5ef2ff', ei: 2 },
      })),
    },
  },
  paper: {
    id: 'paper',
    ...THEME_NAMES.paper,
    skyTop: '#59b7e8', horizon: '#fbe7c0', fogNear: 70, fogFar: 210,
    sun: '#fff6e6', sunI: 2.4, hemiSky: '#fff4dc', hemiGround: '#9a6a3c', hemiI: 1.15, exposure: 1,
    stars: false, edges: { color: '#4a2f1d', opacity: 0.9 }, cloudTop: '#fffaf0', cloudBottom: '#efdcbc',
    roles: {
      grass: { color: '#9cc65a', rough: 1 }, grassDark: { color: '#6f9a3c', rough: 1 }, rock: { color: '#c9935a', rough: 1 }, rockDark: { color: '#9c6a3a', rough: 1 },
      stone: { color: '#e8c58a', rough: 1 }, trunk: { color: '#8a5a32', rough: 1 }, leaf0: { color: '#2f9e6b', rough: 1 }, leaf1: { color: '#5cb85c', rough: 1 }, leaf2: { color: '#f2b134', rough: 1 },
      bridge: { color: '#d9a866', rough: 1 }, rail: { color: '#b3263a', rough: 1 }, wall: { color: '#f1d9a8', rough: 1 }, roof: { color: '#1f8f9c', rough: 1 },
      crystal: { color: '#1fb5c4', emissive: '#1fb5c4', ei: 0.6, rough: 1 }, gold: { color: '#f2b134', emissive: '#c77d10', ei: 0.9, rough: 0.8 },
      white: { color: '#fffaf0', rough: 1 }, dark: { color: '#3b2516', rough: 1 }, red: { color: '#c8402f', rough: 1 },
      barrier: { color: '#c8402f', emissive: '#8a1d12', ei: 0.6, rough: 1 },
      ...islandRoles(i => ({
        ground: { color: mix(i.ground, '#e8c58a', 0.35), rough: 1 },
        main: { color: mix(i.color, '#c8402f', 0.15), rough: 1 },
        accent: { color: '#1f8f9c', rough: 1 },
      })),
    },
  },
}

export const THEME_ORDER: ThemeId[] = ['story', 'neon', 'paper']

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
