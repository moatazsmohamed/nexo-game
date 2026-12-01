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
    skyTop: '#0a0730', horizon: '#3b1f6e', fogNear: 50, fogFar: 170,
    sun: '#b9c8ff', sunI: 1.1, hemiSky: '#6c7cff', hemiGround: '#1a0f33', hemiI: 0.9, exposure: 0.95,
    stars: true, edges: { color: '#4a8a9c', opacity: 0.3 }, cloudTop: '#5b4aa8', cloudBottom: '#24164f',
    roles: {
      grass: { color: '#1d2357', emissive: '#2b3a9c', ei: 0.2, rough: 0.4, metal: 0.4 }, grassDark: { color: '#141a44' },
      rock: { color: '#231a4a', rough: 0.5, metal: 0.3 }, rockDark: { color: '#170f33' },
      stone: { color: '#2c2f7a', emissive: '#3b5bff', ei: 0.3, metal: 0.4 }, trunk: { color: '#2a2060' },
      leaf0: { color: '#2fb5a0', emissive: '#2fb5a0', ei: 0.3 }, leaf1: { color: '#c05aa8', emissive: '#c05aa8', ei: 0.3 }, leaf2: { color: '#58b0c0', emissive: '#58b0c0', ei: 0.3 },
      bridge: { color: '#1b2a7a', emissive: '#4c7dff', ei: 0.3, metal: 0.5, rough: 0.3 }, rail: { color: '#4f9fb0', emissive: '#4f9fb0', ei: 0.35 },
      wall: { color: '#20205a', metal: 0.5, rough: 0.35 }, roof: { color: '#b0508f', emissive: '#b0508f', ei: 0.35 },
      crystal: { color: '#58b0c0', emissive: '#58b0c0', ei: 0.7 }, gold: { color: '#e0c060', emissive: '#c9a030', ei: 0.7, rough: 0.2, metal: 0.3 },
      white: { color: '#d8e4ff', emissive: '#8fb0ff', ei: 0.2 }, dark: { color: '#0d0a26' }, red: { color: '#c0507a', emissive: '#c0507a', ei: 0.4 },
      barrier: { color: '#c0507a', emissive: '#c0507a', ei: 0.5 },
      ...islandRoles(i => ({
        ground: { color: mix(i.color, '#10123a', 0.82), emissive: i.color, ei: 0.08, rough: 0.35, metal: 0.4 },
        main: { color: mix(i.color, '#202060', 0.45), emissive: i.color, ei: 0.35, metal: 0.4 },
        accent: { color: '#58b0c0', emissive: '#58b0c0', ei: 0.5 },
      })),
    },
  },
  // Robot Factory: bright steel and white panels, warm orange trim, steady cyan "eyes". Nothing blinks.
  robots: {
    id: 'robots',
    ...THEME_NAMES.robots,
    skyTop: '#6fb2cf', horizon: '#e6f1f4', fogNear: 65, fogFar: 200,
    sun: '#ffffff', sunI: 2.1, hemiSky: '#dff1f7', hemiGround: '#6d7b86', hemiI: 1.1, exposure: 1,
    stars: false, edges: { color: '#2f4552', opacity: 0.55 }, cloudTop: '#f4fbfd', cloudBottom: '#c6dbe3',
    roles: {
      grass: { color: '#8fa7b3', rough: 0.55, metal: 0.35 }, grassDark: { color: '#6f8896', rough: 0.55, metal: 0.35 },
      rock: { color: '#7d8d98', rough: 0.6, metal: 0.4 }, rockDark: { color: '#566672', rough: 0.6, metal: 0.4 },
      stone: { color: '#dfe8ec', rough: 0.45, metal: 0.3 }, trunk: { color: '#62727d', rough: 0.5, metal: 0.5 },
      leaf0: { color: '#ff8a3d', rough: 0.5, metal: 0.2 }, leaf1: { color: '#3fc1d8', rough: 0.5, metal: 0.2 }, leaf2: { color: '#f2c94c', rough: 0.5, metal: 0.2 },
      bridge: { color: '#cfdbe1', rough: 0.4, metal: 0.45 }, rail: { color: '#ff8a3d', rough: 0.4, metal: 0.3 },
      wall: { color: '#eef4f6', rough: 0.4, metal: 0.3 }, roof: { color: '#ff8a3d', rough: 0.45, metal: 0.3 },
      crystal: { color: '#5fe3f5', emissive: '#5fe3f5', ei: 1.4 }, gold: { color: '#ffb02e', emissive: '#ff9a1a', ei: 0.9, rough: 0.35, metal: 0.5 },
      white: { color: '#ffffff', rough: 0.4 }, dark: { color: '#27343d', rough: 0.5, metal: 0.3 }, red: { color: '#e8573f', rough: 0.45, metal: 0.2 },
      barrier: { color: '#ff8a3d', emissive: '#ff8a3d', ei: 0.7 },
      ...islandRoles(i => ({
        ground: { color: mix(i.ground, '#aebfc8', 0.55), rough: 0.55, metal: 0.3 },
        main: { color: mix(i.color, '#dfe8ec', 0.35), rough: 0.45, metal: 0.35 },
        accent: { color: '#3fc1d8', emissive: '#3fc1d8', ei: 0.6 },
      })),
    },
  },
  // Calm Sea: soft blue water, sand, coral and driftwood. Matte everywhere, almost no glow.
  ocean: {
    id: 'ocean',
    ...THEME_NAMES.ocean,
    skyTop: '#2f80ad', horizon: '#a6dbe0', fogNear: 60, fogFar: 190,
    sun: '#fff6e0', sunI: 1.9, hemiSky: '#d2f0f3', hemiGround: '#4f7580', hemiI: 1.1, exposure: 1,
    stars: false, edges: null, cloudTop: '#f4fcfb', cloudBottom: '#a9d8dc',
    roles: {
      grass: { color: '#e6d6a4', rough: 0.9 }, grassDark: { color: '#d1bd86', rough: 0.9 },
      rock: { color: '#5f8fa0', rough: 0.8 }, rockDark: { color: '#3f6272', rough: 0.8 },
      stone: { color: '#f1e6c8', rough: 0.8 }, trunk: { color: '#9a7b55', rough: 0.9 },
      leaf0: { color: '#2fa58a', rough: 0.8 }, leaf1: { color: '#e88a7a', rough: 0.8 }, leaf2: { color: '#6cc3d5', rough: 0.8 },
      bridge: { color: '#d9c9a0', rough: 0.85 }, rail: { color: '#e88a7a', rough: 0.8 },
      wall: { color: '#f4efe2', rough: 0.8 }, roof: { color: '#3a8fb0', rough: 0.75 },
      crystal: { color: '#8fdce4', emissive: '#8fdce4', ei: 0.4 }, gold: { color: '#f0c060', emissive: '#d9a030', ei: 0.3, rough: 0.5 },
      white: { color: '#ffffff', rough: 0.7 }, dark: { color: '#274553', rough: 0.7 }, red: { color: '#e07060', rough: 0.75 },
      barrier: { color: '#f09a6a', emissive: '#f09a6a', ei: 0.4 },
      ...islandRoles(i => ({
        ground: { color: mix(i.ground, '#e6d6a4', 0.5), rough: 0.9 },
        main: { color: mix(i.color, '#f4efe2', 0.35), rough: 0.8 },
        accent: { color: '#2fa58a', emissive: '#2fa58a', ei: 0.15 },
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

export const THEME_ORDER: ThemeId[] = ['story', 'neon', 'paper', 'robots', 'ocean']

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
