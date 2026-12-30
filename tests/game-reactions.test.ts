import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Game } from '../src/game/game'
import { SaveStore } from '../src/engine/save'
import { Progress } from '../src/game/progress'
import { CONFIG } from '../src/game/config'

let game: Game
let state: any
beforeEach(() => {
  game = Object.create(Game.prototype)
  state = game
  const pos = new THREE.Vector3(0, 2, 0)
  Object.assign(state, {
    mode: 'playing', simTime: 0, bossPhase: false, near: null, lastIsland: -2, tutorial: null,
    feet: new THREE.Vector3(), stepDist: 0,
    input: { consume: () => false, move: { x: 0, y: 0 }, held: () => false, endFrame() {}, takeLook() {}, reset: vi.fn() },
    physics: { step() {} },
    player: { position: pos, root: { position: pos }, velocity: new THREE.Vector3(), grounded: false, safe: new THREE.Vector3(10, 2, 10), step() {}, setOutfit() {}, teleport: vi.fn() },
    owl: { react: vi.fn(), setAttention: vi.fn(), alert: false },
    cam: { yaw: 0, addShake: vi.fn(), reset: vi.fn() },
    fx: { puff: vi.fn(), burst: vi.fn() }, audio: { play: vi.fn() },
    shields: { collect: () => [] }, goldLetters: { collect: () => [] },
    world: { stations: [], islandAt: () => -1, spawn: new THREE.Vector3(0, 1.2, 9) },
    progress: { unlocked: () => true, bossOpen: false },
    hooks: { prompt: vi.fn(), open: vi.fn(), hint: vi.fn(), popup: vi.fn() },
    snapOwl: vi.fn(), project: () => ({ x: 0, y: 0 }),
  })
})

describe('owl gameplay reactions', () => {
  it('receives actual progression events without celebrating every shield', () => {
    const progress = new Progress(new SaveStore(undefined))
    progress.on(e => state.onProgress(e))
    progress.addXp(10, 'shield')
    expect(state.owl.react).not.toHaveBeenCalled()
    progress.decide(0, 'test-answer', true)
    expect(state.owl.react).toHaveBeenCalledWith('success')
    const count = state.owl.react.mock.calls.length
    progress.decide(0, 'test-answer', true)
    expect(state.owl.react).toHaveBeenCalledTimes(count)
    progress.bossDefeated()
    expect(state.owl.react.mock.calls.length).toBeGreaterThan(count)
  })

  it('reacts to jumps and meaningful landings but not idle contact', () => {
    const pos = state.player.position
    state.onPlayerEvent({ type: 'jump' }, pos)
    state.onPlayerEvent({ type: 'land', impact: 0.1 }, pos)
    state.onPlayerEvent({ type: 'land', impact: 0.7 }, pos)
    expect(state.owl.react.mock.calls).toEqual([['jump'], ['land']])
    expect(state.cam.addShake).toHaveBeenCalledWith(0.7 * 0.4)
  })

  it('targets a nearby station only on entering and clears on leaving', () => {
    const station = { kind: 'decision', island: 0, pos: new THREE.Vector3(1, 2, 0) }
    state.world.stations = [station]
    game.step(1 / 60)
    game.step(1 / 60)
    expect(state.owl.setAttention).toHaveBeenCalledExactlyOnceWith(station.pos)
    expect(state.owl.alert).toBe(true)
    state.player.position.x = 30
    game.step(1 / 60)
    expect(state.owl.setAttention).toHaveBeenLastCalledWith(null)
    expect(state.owl.alert).toBe(false)
  })

  it('clears attention before opening a dialog', () => {
    const station = { kind: 'decision', island: 0, pos: new THREE.Vector3(1, 2, 0) }
    state.world.stations = [station]
    state.input.consume = (key: string) => key === 'interact'
    game.step(1 / 60)
    expect(game.mode).toBe('dialog')
    expect(state.owl.setAttention).toHaveBeenLastCalledWith(null)
    expect(state.owl.alert).toBe(false)
    expect(state.hooks.open).toHaveBeenCalledWith(station)
  })

  it('reacts after rescue has reset the companion, not before snap clears it', () => {
    state.player.position.y = CONFIG.run.killY - 1
    state.near = { kind: 'decision', island: 0, pos: state.player.position.clone() }
    state.world.stations = [state.near]
    state.owl.alert = true
    game.step(1 / 60)
    expect(state.player.teleport).toHaveBeenCalledWith(state.player.safe)
    expect(state.near).toBe(null)
    expect(state.owl.alert).toBe(false)
    expect(state.owl.setAttention).toHaveBeenLastCalledWith(null)
    expect(state.hooks.prompt).toHaveBeenLastCalledWith(null)
    expect(state.owl.react).toHaveBeenCalledExactlyOnceWith('fall')
    expect(state.input.reset).toHaveBeenCalledOnce()
    expect(state.snapOwl.mock.invocationCallOrder[0]).toBeLessThan(state.owl.react.mock.invocationCallOrder[0])
  })

  it('falls back to the world spawn when a recovery point is itself below the rescue plane', () => {
    state.player.position.y = CONFIG.run.killY - 1
    state.player.safe.set(30, CONFIG.run.killY - 2, 40)
    game.step(1 / 60)
    expect(state.player.safe.toArray()).toEqual(state.world.spawn.toArray())
    expect(state.player.teleport).toHaveBeenCalledWith(state.world.spawn)
  })

  it('transitions once when two final boss letters overlap, without replacing the shield dialog with a station', () => {
    state.bossPhase = true
    state.hooks.bossLetter = vi.fn()
    state.hooks.bossPhaseDone = vi.fn(() => { game.mode = 'dialog' })
    const letter = { fake: true, text: 'Synthetic trap', mesh: { position: new THREE.Vector3(1, 2, 0) } }
    state.boss = { touch: () => [letter, letter], fakesLeft: 0, fakesTotal: 6 }
    state.world.stations = [{ kind: 'decision', island: 0, pos: new THREE.Vector3(1, 2, 0) }]
    state.input.consume = (key: string) => key === 'interact'
    game.step(1 / 60)
    expect(state.hooks.bossLetter).toHaveBeenCalledTimes(2)
    expect(state.hooks.bossPhaseDone).toHaveBeenCalledOnce()
    expect(state.hooks.open).not.toHaveBeenCalled()
    expect(game.mode).toBe('dialog')
    game.step(1 / 60)
    expect(state.hooks.bossPhaseDone).toHaveBeenCalledOnce()
  })

  it('releases and restores attention around pause', () => {
    const pos = new THREE.Vector3(1, 2, 0)
    state.near = { pos }
    game.pause()
    expect(game.mode).toBe('paused')
    expect(state.owl.setAttention).toHaveBeenLastCalledWith(null)
    game.resume()
    expect(game.mode).toBe('playing')
    expect(state.owl.setAttention).toHaveBeenLastCalledWith(pos)
  })
})
