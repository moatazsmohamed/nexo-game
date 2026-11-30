import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { CONFIG } from '../src/game/config'
import { ISLANDS, LETTERS_PER_ISLAND, SHIELDS_PER_ISLAND } from '../src/game/content'
import { Game } from '../src/game/game'
import { ThemeStands, THEME_STAND_SITE } from '../src/game/themeStands'
import { THEMES } from '../src/game/themes'
import { bridgeEnds, HUB, World } from '../src/game/world'

function dispose(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse(o => {
    const mesh = o as THREE.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) materials.add(m)
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
  geometries.forEach(g => g.dispose())
  materials.forEach(m => m.dispose())
}

function representation(root: THREE.Object3D) {
  const objects: THREE.Object3D[] = []
  root.updateMatrixWorld(true)
  root.traverse(o => objects.push(o))
  return objects.map(o => ({ object: o, matrix: o.matrixWorld.clone(), geometry: (o as THREE.Mesh).geometry, material: (o as THREE.Mesh).material }))
}

function colliderLayout(physics: Physics) {
  const colliders: unknown[] = []
  physics.world.colliders.forEach(c => colliders.push({ handle: c.handle, shape: c.shape, translation: c.translation(), rotation: c.rotation() }))
  return colliders
}

describe('theme-exclusive physical hub stands', () => {
  let physics: Physics
  let world: World
  beforeEach(async () => { await initPhysics(); physics = new Physics(); world = new World(physics, 512) })
  afterEach(() => { physics.dispose(); dispose(world.scene) })

  it('places exactly one of each at a shared east-side site, not the Neon kiosk, beyond spawn reach', () => {
    const stations = world.stations.filter(s => s.kind === 'storybook' || s.kind === 'paperpost')
    expect(stations.map(s => s.kind)).toEqual(['storybook', 'paperpost'])
    for (const s of stations) {
      expect(s.island).toBe(-1)
      expect(s.pos.toArray()).toEqual([5.3, 1, 8.1])
      expect(s.mesh.position.toArray()).toEqual([5.3, 0, 8.1])
      expect(s.mesh.rotation.y).toBe(-Math.PI / 2)
      expect(s.pos.distanceTo(world.spawn)).toBeGreaterThan(CONFIG.run.reach)
      expect(s.pos.distanceTo(world.spawn)).toBeLessThan(6)
      expect(Math.hypot(s.pos.x, s.pos.z)).toBeLessThan(HUB.r)
      const boss = world.stations.find(s => s.kind === 'boss')!
      const neon = world.stations.find(s => s.kind === 'signal')!
      expect(s.pos.distanceTo(boss.pos)).toBeGreaterThan(CONFIG.run.reach * 2)
      expect(s.pos.distanceTo(neon.pos)).toBeGreaterThan(CONFIG.run.reach * 2)
      for (const island of ISLANDS) expect(s.pos.distanceTo(bridgeEnds(island).from)).toBeGreaterThan(CONFIG.run.reach + 1.7)
    }
    expect(THEME_STAND_SITE).toEqual({ x: 5.3, z: 8.1 })
  })

  it('has recognisable book/lantern versus folded, perforated envelope/keyed mailbox/flag silhouettes', () => {
    const story = world.scene.getObjectByName('story-lantern-stand')!
    const paper = world.scene.getObjectByName('paper-post-stand')!
    expect(story.getObjectByName('story-open-book')).toBeInstanceOf(THREE.Group)
    expect(story.getObjectByName('story-warm-lantern')).toBeInstanceOf(THREE.Group)
    expect(story.getObjectByName('story-book-page')).toBeInstanceOf(THREE.Mesh)
    for (const name of ['paper-keyed-mailbox', 'paper-keyhole', 'paper-origami-envelope', 'paper-origami-envelope-fold', 'paper-origami-envelope-perforation', 'paper-flag-mast']) expect(paper.getObjectByName(name)).toBeInstanceOf(THREE.Mesh)
    for (const root of [story, paper]) {
      const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3())
      expect(size.y).toBeGreaterThan(2.5)
      expect(size.y).toBeLessThan(3.5)
      expect(Math.max(size.x, size.z)).toBeLessThan(2.5)
      root.traverse(o => { expect(o instanceof THREE.Light).toBe(false); expect(o.userData.spin).toBeUndefined() })
    }
  })

  it('uses distinct before/after shapes with one steady star and a raised posted envelope flag', () => {
    const story = world.scene.getObjectByName('story-lantern-stand')!
    const paper = world.scene.getObjectByName('paper-post-stand')!
    const states = [story.getObjectByName('story-marker-unlit-disc')!, story.getObjectByName('story-marker-lit-star')!, paper.getObjectByName('paper-marker-lowered-pennant')!, paper.getObjectByName('paper-marker-posted-envelope-flag')!]
    const original = [representation(story), representation(paper)]
    for (const [s, p] of [[false, false], [true, false], [false, true], [true, true], [false, false]]) {
      world.setThemeKeepsakes(s, p)
      expect([story.userData.completed, paper.userData.completed]).toEqual([s, p])
      expect(states.map(o => o.visible)).toEqual([!s, s, !p, p])
      world.setThemeKeepsakes(s, p)
      world.mats.setOutlines(false)
      for (const reduced of [false, true]) world.update(10, world.spawn, reduced)
      expect([representation(story), representation(paper)]).toEqual(original)
    }
    expect(states[3].position.y).toBeGreaterThan(states[2].position.y)
    const star = states[1].children[0] as THREE.Mesh
    expect(star.geometry).toBeInstanceOf(THREE.ExtrudeGeometry)
    expect(star.material).toBeInstanceOf(THREE.MeshBasicMaterial)
    expect((star.material as THREE.MeshBasicMaterial).toneMapped).toBe(false)
    expect((star.material as THREE.MeshBasicMaterial).fog).toBe(false)
  })

  it('preserves bounds, collectibles, island station counts and every collider through switching and completion', () => {
    const layout = colliderLayout(physics)
    const islandStations = world.stations.filter(s => s.island >= 0).map(s => ({ kind: s.kind, island: s.island, pos: s.pos.clone() }))
    const shieldSpots = world.shields.map(s => s.pos.clone())
    const letterSpots = world.letters.map(s => s.pos.clone())
    const gates = world.gates.map(g => g.clone())
    expect(ISLANDS).toHaveLength(9)
    expect(islandStations).toHaveLength(ISLANDS.length * 2)
    expect(world.shields).toHaveLength(ISLANDS.length * SHIELDS_PER_ISLAND)
    expect(world.letters).toHaveLength(ISLANDS.length * LETTERS_PER_ISLAND)
    for (let cycle = 0; cycle < 3; cycle += 1) for (const theme of [THEMES.story, THEMES.paper, THEMES.neon]) {
      world.applyTheme(theme)
      world.setThemeKeepsakes(cycle % 2 === 0, cycle % 2 === 1)
      expect(world.scene.getObjectByName('story-lantern-stand')!.visible).toBe(theme.id === 'story')
      expect(world.scene.getObjectByName('paper-post-stand')!.visible).toBe(theme.id === 'paper')
      expect(world.scene.getObjectByName('signal-station')!.visible).toBe(theme.id === 'neon')
      expect(colliderLayout(physics)).toEqual(layout)
    }
    expect(world.stations.filter(s => s.island >= 0).map(s => ({ kind: s.kind, island: s.island, pos: s.pos.clone() }))).toEqual(islandStations)
    expect(world.shields.map(s => s.pos)).toEqual(shieldSpots)
    expect(world.letters.map(s => s.pos)).toEqual(letterSpots)
    expect(world.gates).toEqual(gates)
    expect(HUB).toEqual({ x: 0, z: 0, top: 0, r: 15 })
    physics.step(1 / 60)
    // A small ray grid through the entire footprint sees hub ground only, not props or trees.
    for (const dx of [-0.6, 0, 0.6]) for (const dz of [-0.8, 0, 0.8]) {
      const hit = physics.world.castRay(new RAPIER.Ray({ x: 5.3 + dx, y: 4, z: 8.1 + dz }, { x: 0, y: -1, z: 0 }), 5, true)
      expect(hit).not.toBeNull()
      expect(hit!.timeOfImpact).toBeCloseTo(4)
    }
  })
})

describe('theme stand game integration', () => {
  let game: Game
  let state: any
  let stands: ThemeStands
  let interaction: boolean
  beforeEach(() => {
    interaction = false
    stands = new ThemeStands()
    const stations = [
      { kind: 'storybook', island: -1, pos: new THREE.Vector3(5.3, 1, 8.1), mesh: stands.story },
      { kind: 'paperpost', island: -1, pos: new THREE.Vector3(5.3, 1, 8.1), mesh: stands.paper },
    ]
    const pos = stations[0].pos.clone().add(new THREE.Vector3(-1.5, 0, 0))
    game = Object.create(Game.prototype)
    state = game
    Object.assign(state, {
      mode: 'playing', simTime: 0, time: 0, bossPhase: false, lastIsland: -1, tutorial: null, near: null,
      input: { move: { x: 0, y: 0 }, held: () => false, consume: (key: string) => { if (key !== 'interact') return false; const pressed = interaction; interaction = false; return pressed }, endFrame() { interaction = false }, takeLook: () => ({ x: 0, y: 0 }) },
      physics: { step() {}, sync() {} },
      player: { position: pos, root: { position: pos }, velocity: new THREE.Vector3(), grounded: false, step() {}, animate() {}, facing: 0 },
      cam: { yaw: 0, camera: new THREE.PerspectiveCamera(), update() {} },
      shoulder: new THREE.Vector3(), owl: { alert: false, update() {} }, boss: { animate() {} },
      shields: { collect: () => [], animate() {}, restore() {}, remaining: () => [] },
      goldLetters: { collect: () => [], animate() {}, restore() {}, remaining: () => [] },
      fx: { update() {} }, audio: { play: vi.fn() }, groundBelow: () => null,
      renderer: { gl: {}, setBloom: vi.fn(), render() {} },
      progress: { save: { data: { storyLanternDone: false, paperPostDone: false, bossDone: true } }, unlocked: () => true, island: () => ({ shields: [], letters: [] }), xp: 0, bossOpen: false, current: -1, collect: vi.fn() },
      world: { stations, mats: { theme: THEMES.story }, applyTheme(theme: typeof THEMES.story) { this.mats.theme = theme }, islandAt: () => -1, update() {}, setLocked: vi.fn(), gates: [new THREE.Vector3(0, 1, -14)], setThemeKeepsakes: vi.fn((s: boolean, p: boolean) => stands.setCompleted(s, p)) },
      hooks: { prompt: vi.fn(), open: vi.fn(), hint: vi.fn() },
    })
  })
  afterEach(() => { dispose(stands.story); dispose(stands.paper) })

  for (const [theme, index] of [[THEMES.story, 0], [THEMES.paper, 1]] as const) {
    it(`only renders, prompts and opens the ${theme.id} station, without scoring or compass changes`, () => {
      game.setTheme(theme.id)
      game.render(0, 1 / 60)
      expect([stands.story.visible, stands.paper.visible]).toEqual([index === 0, index === 1])
      interaction = true
      game.step(1 / 60)
      expect(state.hooks.open).toHaveBeenCalledExactlyOnceWith(state.world.stations[index])
      expect(game.mode).toBe('dialog')
      expect(state.progress.collect).not.toHaveBeenCalled()
      expect(state.progress.xp).toBe(0)
      expect(state.progress.save.data).toEqual({ storyLanternDone: false, paperPostDone: false, bossDone: true })
      state.progress.current = 0
      expect(game.compass()?.kind).toBe('bridge')
    })
  }

  it('never prompts at spawn or the old Neon kiosk, or outside horizontal/vertical reach', () => {
    for (const theme of [THEMES.story, THEMES.paper, THEMES.neon]) for (const pos of [new THREE.Vector3(0, 1.2, 9), new THREE.Vector3(-4.8, 1, 8.6), new THREE.Vector3(5.3 + CONFIG.run.reach, 1, 8.1), new THREE.Vector3(5.3, 4, 8.1)]) {
      game.setTheme(theme.id)
      state.player.position.copy(pos)
      interaction = true
      game.step(1 / 60)
      game.render(0, 1 / 60)
      expect(state.hooks.open).not.toHaveBeenCalled()
      expect(state.near).toBeNull()
    }
    expect(state.hooks.prompt).not.toHaveBeenCalled()
    expect([stands.story.visible, stands.paper.visible]).toEqual([false, false])
  })

  it('clears stale prompts immediately on a theme switch and dispatches the new theme only', () => {
    game.step(1 / 60)
    expect(state.near).toBe(state.world.stations[0])
    game.setTheme('paper')
    expect(state.near).toBeNull()
    expect(state.owl.alert).toBe(false)
    expect(state.hooks.prompt).toHaveBeenLastCalledWith(null)
    interaction = true
    game.step(1 / 60)
    expect(state.hooks.open).toHaveBeenCalledExactlyOnceWith(state.world.stations[1])
    game.resume()
    game.step(1 / 60)
    game.setTheme('neon')
    interaction = true
    game.step(1 / 60)
    expect(state.hooks.open).toHaveBeenCalledTimes(1)
    expect(state.near).toBeNull()
    game.render(0, 1 / 60)
    expect([stands.story.visible, stands.paper.visible]).toEqual([false, false])
  })

  it('render/resume also discard stale prompts after an externally applied theme change', () => {
    game.step(1 / 60)
    state.world.mats.theme = THEMES.neon
    game.render(0, 1 / 60)
    expect(state.near).toBeNull()
    expect(state.hooks.prompt).toHaveBeenLastCalledWith(null)
    game.setTheme('paper')
    game.step(1 / 60)
    state.mode = 'paused'
    state.world.mats.theme = THEMES.story
    game.resume()
    expect(state.near).toBeNull()
  })

  it('projects saved booleans on restore, step, dialog render and resume, caching unchanged frames', () => {
    state.progress.save.data.storyLanternDone = true
    game.restore()
    expect(state.world.setThemeKeepsakes).toHaveBeenCalledExactlyOnceWith(true, false)
    expect(stands.story.userData.completed).toBe(true)
    for (let i = 0; i < 4; i += 1) { game.step(1 / 60); game.render(0, 1 / 60) }
    expect(state.world.setThemeKeepsakes).toHaveBeenCalledTimes(1)
    state.progress.save.data.paperPostDone = true
    state.mode = 'dialog'
    game.render(0, 1 / 60)
    expect(stands.paper.userData.completed).toBe(true)
    state.progress.save.data.storyLanternDone = false
    game.resume()
    expect(stands.story.userData.completed).toBe(false)
    state.progress.save.data.paperPostDone = false
    game.step(1 / 60)
    expect(stands.paper.userData.completed).toBe(false)
    const calls = state.world.setThemeKeepsakes.mock.calls.length
    for (let i = 0; i < 4; i += 1) game.render(0, 1 / 60)
    expect(state.world.setThemeKeepsakes).toHaveBeenCalledTimes(calls)
    expect(state.progress.collect).not.toHaveBeenCalled()
    expect(state.progress.xp).toBe(0)
  })

  it('accepts missing save fields and projection methods in legacy stubs', () => {
    delete state.progress.save
    expect(() => game.restore()).not.toThrow()
    expect(state.world.setThemeKeepsakes).toHaveBeenLastCalledWith(false, false)
    delete state.world.setThemeKeepsakes
    expect(() => { game.restore(); game.render(0, 1 / 60); game.step(1 / 60); state.mode = 'paused'; game.resume() }).not.toThrow()
  })
})
