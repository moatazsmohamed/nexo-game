import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Input } from '../src/engine/input'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { CONFIG } from '../src/game/config'
import { ISLANDS } from '../src/game/content'
import { Game } from '../src/game/game'
import { SignalBeacon } from '../src/game/signalBeacon'
import { THEMES } from '../src/game/themes'
import { bridgeEnds, World } from '../src/game/world'

function dispose(root: THREE.Object3D) {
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

describe('optional Neon hub Signal Station', () => {
  let physics: Physics
  let world: World
  beforeEach(async () => { await initPhysics(); physics = new Physics(); world = new World(physics, 512) })
  afterEach(() => { physics.dispose(); dispose(world.scene) })

  it('is a distinct small antenna kiosk near spawn, away from boss, tower and entrances', () => {
    const stations = world.stations.filter(s => s.kind === 'signal')
    expect(stations).toHaveLength(1)
    const s = stations[0]
    expect(s.island).toBe(-1)
    expect(s.pos.toArray()).toEqual([-4.8, 1, 8.6])
    expect(s.mesh.name).toBe('signal-station')
    expect(s.mesh.position.toArray()).toEqual([-4.8, 0, 8.6])
    expect(s.mesh.getObjectByName('signal-antenna')).toBeInstanceOf(THREE.Mesh)
    expect(s.pos.distanceTo(world.spawn)).toBeLessThan(5)
    expect(s.pos.distanceTo(world.spawn)).toBeGreaterThan(CONFIG.run.reach)
    expect(Math.hypot(s.pos.x, s.pos.z)).toBeGreaterThan(8)
    const boss = world.stations.find(st => st.kind === 'boss')!
    expect(s.pos.distanceTo(boss.pos)).toBeGreaterThan(CONFIG.run.reach * 2)
    for (const island of ISLANDS) {
      const { from } = bridgeEnds(island)
      expect(Math.hypot(s.pos.x - from.x, s.pos.z - from.z)).toBeGreaterThan(CONFIG.run.reach + 1.7)
    }
    // No kiosk collider: a downward ray through its casing sees only the hub ground.
    physics.step(1 / 60)
    const hit = physics.world.castRay(new RAPIER.Ray({ x: s.pos.x, y: 4, z: s.pos.z }, { x: 0, y: -1, z: 0 }), 5, true)
    expect(hit).not.toBeNull()
    expect(hit!.timeOfImpact).toBeCloseTo(4)
  })

  it('is Neon-only, changes no physics, and leaves the existing scenery batches alone', () => {
    const kiosk = world.scene.getObjectByName('signal-station')!
    const neon = world.scene.getObjectByName('neon-scenery')!
    expect(kiosk.visible).toBe(false)
    expect(neon.children).toHaveLength(5)
    const colliders = physics.world.colliders.len()
    for (let cycle = 0; cycle < 3; cycle += 1) {
      for (const theme of [THEMES.neon, THEMES.paper, THEMES.story]) {
        world.applyTheme(theme)
        expect(kiosk.visible).toBe(theme.id === 'neon')
        expect(physics.world.colliders.len()).toBe(colliders)
        expect(neon.children).toHaveLength(5)
      }
    }
  })

  it('has exactly three steady physical bars, progressively lit without rebuilding', () => {
    world.applyTheme(THEMES.neon)
    const kiosk = world.scene.getObjectByName('signal-station')!
    const bars = [1, 2, 3].map(i => kiosk.getObjectByName(`signal-indicator-${i}`) as THREE.Mesh)
    const objects: THREE.Object3D[] = []
    kiosk.traverse(o => { objects.push(o); expect(o instanceof THREE.Light).toBe(false) })
    const geometries = bars.map(b => b.geometry)
    world.setSignalLights(0)
    const dark = bars[0].material
    world.setSignalLights(3)
    const lit = bars[0].material
    expect(lit).not.toBe(dark)
    for (const [count, expected] of [[0, 0], [1, 1], [2, 2], [3, 3], [99, 3], [-1, 0], [2.9, 2], [NaN, 0], [Infinity, 0]] as const) {
      world.setSignalLights(count)
      world.setSignalLights(count)
      expect(kiosk.userData.signalLights).toBe(expected)
      expect(bars.map(b => b.userData.signalLit)).toEqual([0, 1, 2].map(i => i < expected))
      bars.forEach((b, i) => {
        expect(b.visible).toBe(true)
        expect(b.material).toBe(i < expected ? lit : dark)
        expect(b.geometry).toBe(geometries[i])
        const material = b.material as THREE.MeshBasicMaterial
        expect(material.fog).toBe(false)
        expect(material.toneMapped).toBe(false)
        expect(material.opacity).toBe(1)
      })
      for (const reduced of [true, false]) world.update(10, world.spawn, reduced)
      expect(bars.map(b => b.userData.signalLit)).toEqual([0, 1, 2].map(i => i < expected))
    }
    const after: THREE.Object3D[] = []
    kiosk.traverse(o => after.push(o))
    expect(after).toEqual(objects)
    world.setSignalLights(2)
    world.applyTheme(THEMES.paper)
    world.applyTheme(THEMES.neon)
    expect(kiosk.userData.signalLights).toBe(2)
  })
})

describe('Signal Station game integration', () => {
  let game: Game
  let state: any
  let input: Input
  let beacon: SignalBeacon
  let listeners: Record<string, (e: any) => void>
  let buttons: { pressed: boolean }[]
  beforeEach(() => {
    listeners = {}
    buttons = Array.from({ length: 16 }, () => ({ pressed: false }))
    vi.stubGlobal('window', { addEventListener(type: string, fn: (e: any) => void) { listeners[type] = fn }, removeEventListener() {} })
    vi.stubGlobal('document', { pointerLockElement: null })
    vi.stubGlobal('navigator', { getGamepads: () => [{ index: 0, id: 'pad', connected: true, axes: [0, 0, 0, 0], buttons }] })
    input = new Input({} as HTMLCanvasElement)
    beacon = new SignalBeacon()
    beacon.root.visible = true
    const station = { kind: 'signal', island: -1, pos: new THREE.Vector3(-4.8, 1, 8.6), mesh: beacon.root }
    const pos = station.pos.clone().add(new THREE.Vector3(1.5, 0, 0))
    game = Object.create(Game.prototype)
    state = game
    Object.assign(state, {
      mode: 'playing', simTime: 0, time: 0, bossPhase: false, lastIsland: -1, tutorial: null, near: null,
      input, physics: { step() {}, sync() {} },
      player: { position: pos, root: { position: pos }, velocity: new THREE.Vector3(), grounded: false, step() {}, animate() {}, facing: 0 },
      cam: { yaw: 0, camera: new THREE.PerspectiveCamera(), update() {} },
      shoulder: new THREE.Vector3(), owl: { alert: false, update() {} }, boss: { animate() {} },
      shields: { collect: () => [], animate() {}, restore() {}, remaining: () => [] },
      goldLetters: { collect: () => [], animate() {}, restore() {}, remaining: () => [] },
      fx: { update() {} }, audio: { play: vi.fn() }, groundBelow: () => null,
      renderer: { render() {} }, progress: { save: { data: { signalLights: 2, bossDone: true } }, unlocked: () => true, island: () => ({ shields: [], letters: [] }), xp: 0, bossOpen: false, current: -1, collect: vi.fn() },
      world: { stations: [station], mats: { theme: THEMES.neon }, islandAt: () => -1, update() {}, setLocked() {}, gates: [new THREE.Vector3(0, 1, -14)], setSignalLights: vi.fn((count: number) => beacon.setLights(count)) },
      hooks: { prompt: vi.fn(), open: vi.fn(), hint: vi.fn() },
    })
  })
  afterEach(() => { input.dispose(); dispose(beacon.root); vi.unstubAllGlobals() })

  for (const method of ['keyboard E', 'keyboard Enter', 'gamepad Y', 'gamepad A', 'touch'] as const) {
    it(`dispatches the usual proximity hook with ${method}, without rewards`, () => {
      if (method.startsWith('keyboard')) listeners.keydown({ code: method === 'keyboard E' ? 'KeyE' : 'Enter', repeat: false })
      else if (method.startsWith('gamepad')) buttons[method === 'gamepad Y' ? 3 : 0].pressed = true
      else input.setTouchButton('interact', true)
      input.update()
      game.step(1 / 60)
      expect(state.hooks.open).toHaveBeenCalledExactlyOnceWith(state.world.stations[0])
      expect(game.mode).toBe('dialog')
      expect(state.progress.collect).not.toHaveBeenCalled()
      expect(beacon.root.userData.signalLights).toBe(2)
      game.step(1 / 60)
      expect(state.hooks.open).toHaveBeenCalledTimes(1)
    })
  }

  for (const theme of [THEMES.story, THEMES.paper]) {
    it(`does not prompt or interact outside Neon (${theme.id})`, () => {
      state.world.mats.theme = theme
      beacon.root.visible = false
      input.setTouchButton('interact', true)
      game.step(1 / 60)
      game.render(0, 1 / 60)
      expect(state.hooks.open).not.toHaveBeenCalled()
      expect(state.hooks.prompt).not.toHaveBeenCalled()
      expect(beacon.root.visible).toBe(false)
    })
  }

  it('restores progress, syncs while standing, during a dialog and on closing; caches unchanged frames', () => {
    game.restore()
    expect(state.world.setSignalLights).toHaveBeenCalledExactlyOnceWith(2)
    game.step(1 / 60)
    expect(state.hooks.prompt).toHaveBeenCalledWith(state.world.stations[0])
    state.progress.save.data.signalLights = 3
    game.step(1 / 60)
    expect(beacon.root.userData.signalLights).toBe(3)
    // Proximity need not change to update the bars.
    expect(state.hooks.prompt).toHaveBeenCalledTimes(1)
    state.mode = 'dialog'
    state.progress.save.data.signalLights = 1
    game.render(0, 1 / 60)
    expect(beacon.root.userData.signalLights).toBe(1)
    state.progress.save.data.signalLights = 2
    game.resume()
    expect(beacon.root.userData.signalLights).toBe(2)
    const calls = state.world.setSignalLights.mock.calls.length
    for (let i = 0; i < 20; i += 1) { game.step(1 / 60); game.render(0, 1 / 60) }
    expect(state.world.setSignalLights).toHaveBeenCalledTimes(calls)
    state.player.position.x += 10
    game.step(1 / 60)
    state.progress.save.data.signalLights = 3
    state.player.position.x -= 10
    game.step(1 / 60)
    expect(beacon.root.userData.signalLights).toBe(3)
  })

  it('leaves a new gamepad confirmation for the open dialog after simulation steps', () => {
    state.mode = 'dialog'
    buttons[0].pressed = true
    input.update()
    game.step(1 / 60)
    game.step(1 / 60)
    expect(input.consume('confirm')).toBe(true)
    expect(input.consume('confirm')).toBe(false)
    expect(state.hooks.open).not.toHaveBeenCalled()
  })

  it('reacquires the prompt after answering and closing without moving or reopening on a stale press', () => {
    state.hooks.open.mockImplementation(() => {
      state.progress.save.data.signalLights = 3
      game.resume()
    })
    input.setTouchButton('interact', true)
    game.step(1 / 60)
    expect(game.mode).toBe('playing')
    expect(beacon.root.userData.signalLights).toBe(3)
    expect(state.near).toBeNull()
    game.step(1 / 60)
    expect(state.near).toBe(state.world.stations[0])
    expect(state.hooks.prompt).toHaveBeenLastCalledWith(state.world.stations[0])
    expect(state.hooks.open).toHaveBeenCalledTimes(1)
  })

  it('never takes over the compass, and tolerates legacy progress/world stubs', () => {
    state.progress.current = 0
    expect(game.compass()?.kind).toBe('bridge')
    state.progress.save.data.signalLights = 3
    game.render(0, 1 / 60)
    expect(game.compass()?.kind).toBe('bridge')
    delete state.progress.save
    delete state.world.setSignalLights
    expect(() => game.render(0, 1 / 60)).not.toThrow()
    expect(() => game.restore()).not.toThrow()
  })
})
