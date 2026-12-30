import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Input } from '../src/engine/input'
import { Game } from '../src/game/game'
import { Owl } from '../src/game/characters'
import { OWL_JOIN_LEVEL } from '../src/game/content'
import { xpForLevel } from '../src/game/rules'

let input: Input
let axes: number[]
let game: Game
let state: any
let hint: ReturnType<typeof vi.fn>

beforeEach(() => {
  axes = [0, 0, 0, 0]
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('document', { pointerLockElement: null })
  vi.stubGlobal('navigator', { getGamepads: () => [{ index: 0, id: 'pad', connected: true, axes, buttons: [] }] })
  input = new Input({} as HTMLCanvasElement)
  hint = vi.fn()
  // Exercise the real input, render and tutorial transition without constructing WebGL/physics.
  game = Object.create(Game.prototype)
  state = game
  Object.assign(state, {
    input, mode: 'playing', tutorial: 'look', tutorialLook: 0, time: 0,
    physics: { sync() {} }, player: { root: { position: new THREE.Vector3() }, animate() {}, facing: 0 },
    cam: { update: vi.fn(), camera: {} }, owl: { update() {} }, boss: { animate() {} },
    shields: { animate() {} }, goldLetters: { animate() {} }, fx: { update() {} },
    progress: { bossOpen: false, xp: 0 }, shoulder: new THREE.Vector3(), world: { update() {}, stations: [] }, renderer: { render() {} }, groundBelow: () => null,
    beacon: { update: vi.fn() }, target: () => null,
    hooks: { hint },
  })
})
afterEach(() => { input.dispose(); vi.unstubAllGlobals() })
function frame(hz: number): void { input.update(1 / hz); game.render(0, 1 / hz) }

describe('look tutorial', () => {
  for (const hz of [30, 60, 120, 144]) {
    it(`advances with a diagonal right stick at ${hz} Hz`, () => {
      axes[2] = axes[3] = Math.SQRT1_2
      for (let i = 0; i < hz; i++) frame(hz)
      expect(hint).toHaveBeenCalledExactlyOnceWith('jump')
    })
    it(`advances with a single-axis right stick at ${hz} Hz, including low sensitivity`, () => {
      input.sensitivity = 0.25
      axes[2] = 0.5
      for (let i = 0; i < hz; i++) frame(hz)
      expect(hint).toHaveBeenCalledExactlyOnceWith('jump')
      expect(state.tutorial).toBe('jump')
    })
  }
  it('does not advance from stick drift within the dead zone', () => {
    axes[2] = 0.1
    for (let i = 0; i < 144; i++) frame(144)
    expect(hint).not.toHaveBeenCalled()
  })
  it('preserves mouse-sized look deltas and the delta passed to the camera', () => {
    input.look.x = 0.06
    game.render(0, 1 / 144)
    expect(hint).toHaveBeenCalledExactlyOnceWith('jump')
    expect(state.cam.update.mock.calls[0][1]).toEqual({ x: 0.06, y: 0 })
  })
  it('does not count movement in another hint or while paused', () => {
    state.tutorial = 'move'; axes[2] = 1
    frame(60)
    state.advanceTutorial('look'); hint.mockClear()
    axes[2] = 0; input.takeLook(); frame(144)
    expect(hint).not.toHaveBeenCalled()
    state.mode = 'paused'; axes[2] = 1
    for (let i = 0; i < 60; i++) frame(60)
    expect(hint).not.toHaveBeenCalled()
    expect(state.tutorialLook).toBe(0)
  })
  it('clears partial progress when entering a new tutorial stage', () => {
    input.look.x = 0.04; game.render(0, 1 / 60)
    expect(hint).not.toHaveBeenCalled()
    state.advanceTutorial('look'); hint.mockClear()
    input.look.x = 0.02; game.render(0, 1 / 60)
    expect(hint).not.toHaveBeenCalled()
  })
})

describe('animation integration', () => {
  it('shows the routed objective only while playing and forwards reduced motion', () => {
    const target = { pos: new THREE.Vector3(10, 2, -4), kind: 'bridge', island: 0 }
    state.target = () => target
    state.reducedMotion = true
    game.render(0, 1 / 60)
    expect(state.beacon.update).toHaveBeenLastCalledWith(target, state.cam.camera, 1 / 60, true, new THREE.Vector3())
    for (const mode of ['paused', 'dialog', 'attract']) {
      state.mode = mode
      if (mode === 'attract') state.cam.camera = { position: { set() {} }, lookAt() {} }
      game.render(0, 1 / 60)
      expect(state.beacon.update).toHaveBeenLastCalledWith(null, state.cam.camera, 1 / 60, true, new THREE.Vector3())
    }
  })
  it('passes reduced motion to both hero and companion, with an explicit perch/flight mode', () => {
    state.reducedMotion = true
    state.player.animate = vi.fn()
    state.owl.update = vi.fn()
    game.render(0, 1 / 60)
    expect(state.player.animate.mock.calls[0][4]).toBe(true)
    expect(state.owl.update.mock.calls[0].slice(3)).toEqual([true, false])
    state.progress.xp = xpForLevel(OWL_JOIN_LEVEL)
    game.render(0, 1 / 60)
    expect(state.owl.update.mock.calls[1].slice(3)).toEqual([true, true])
  })
  it('seats the actual owl on the shoulder without the old duplicate flight offset', () => {
    const owl = new Owl()
    state.owl = owl
    state.player.root.position.set(4, 3, -2)
    game.render(0, 1 / 60)
    expect(owl.root.userData.flightState).toBe('perched')
    expect(owl.root.position.toArray()).toEqual([3.48, 3.32, -2])
    state.progress.xp = xpForLevel(OWL_JOIN_LEVEL)
    game.render(0, 1 / 60)
    expect(owl.root.userData.flightState).toBe('flying')
    owl.dispose()
  })
  it('restores the correct shoulder/flight anchor on spawn or respawn', () => {
    const owl = new Owl()
    state.owl = owl
    const safe = new THREE.Vector3(20, 5, -30)
    state.snapOwl(safe)
    expect(owl.root.position.distanceTo(new THREE.Vector3(19.48, 5.32, -30))).toBeLessThan(1e-10)
    state.progress.xp = xpForLevel(OWL_JOIN_LEVEL)
    state.snapOwl(safe)
    expect(owl.root.position.distanceTo(new THREE.Vector3(18.9, 5.95, -29.6))).toBeLessThan(1e-10)
    owl.dispose()
  })
})
