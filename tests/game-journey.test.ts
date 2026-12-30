import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Game } from '../src/game/game'
import { ISLANDS } from '../src/game/content'
import { placesFor } from '../src/game/layouts'
import { World, bridgeEnds } from '../src/game/world'
import { SaveStore } from '../src/engine/save'
import { Progress } from '../src/game/progress'

let game: Game
let state: any
let save: SaveStore
let progress: Progress

beforeEach(() => {
  const mem = new Map<string, string>()
  save = new SaveStore({ getItem: k => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) })
  progress = new Progress(save)
  game = Object.create(Game.prototype)
  state = game
  Object.assign(state, {
    trackedIsland: null, trackedStation: null, themeId: 'story', bossPhase: false,
    progress,
    player: { root: { position: new THREE.Vector3(0, 1.2, 9) }, dashReadiness: 0.4 },
    cam: { yaw: 0 },
    world: {
      islands: ISLANDS, islandPlaces: ISLANDS,
      islandAt: World.prototype.islandAt,
      stations: [
        ...ISLANDS.flatMap((spec, island) => [
          { kind: 'decision', island, pos: new THREE.Vector3(spec.x + 1, spec.top + 1, spec.z) },
          { kind: 'quiz', island, pos: new THREE.Vector3(spec.x - 1, spec.top + 1, spec.z) },
        ]),
        { kind: 'boss', island: -1, pos: new THREE.Vector3(0, 1, -5) },
        { kind: 'activity', island: -1, theme: 'story', activity: 'lantern', pos: new THREE.Vector3(0, 1, 2) },
        { kind: 'activity', island: -1, theme: 'neon', activity: 'signal', pos: new THREE.Vector3(0, 1, 3) },
      ],
      setLocked: vi.fn(),
    },
    shields: { remaining: () => [], restore: vi.fn() },
    goldLetters: { remaining: () => [], restore: vi.fn() },
    boss: { letters: [] },
  })
})

function complete(index: number): void {
  const spec = ISLANDS[index]
  save.update({ islands: { ...save.data.islands, [spec.id]: { ...progress.island(index), done: true, decisions: spec.decisions.map(d => d.id), quizBest: 0 } } })
}

function standOn(index: number): void {
  const spec = ISLANDS[index]
  state.player.root.position.set(spec.x, spec.top + 1, spec.z)
}

describe('journey integration', () => {
  it('passes the selected world geometry to navigation rather than the original ring', () => {
    const places = ISLANDS.map((spec, i) => ({ ...spec, ...placesFor('factory')[i] }))
    state.world.islands = state.world.islandPlaces = places
    state.world.stations = [{ kind: 'decision', island: 0, pos: new THREE.Vector3(places[0].x, places[0].top + 1, places[0].z) }]
    const target = state.target(state.player.root.position)
    expect(target.pos).toEqual(bridgeEnds(places[0]).from)
    expect(target.pos).not.toEqual(bridgeEnds(ISLANDS[0]).from)
  })
  it('rejects locked, out-of-range, non-integer and non-number tracking requests', () => {
    for (const index of [1, 7, -1, 8, 0.5, NaN, Infinity, '0', undefined]) {
      expect(game.trackIsland(index as number)).toBe(false)
      expect(state.trackedIsland).toBe(null)
    }
    expect(game.trackIsland(0)).toBe(true)
    expect(game.trackIsland(null)).toBe(true)
  })

  it('tracking never writes save progress, teleports, or unlocks an island', () => {
    const before = JSON.stringify(save.data)
    const at = state.player.root.position.clone()
    expect(game.trackIsland(0)).toBe(true)
    expect(game.trackIsland(1)).toBe(false)
    expect(state.trackedIsland).toBe(0)
    expect(JSON.stringify(save.data)).toBe(before)
    expect(state.player.root.position.equals(at)).toBe(true)
    expect(progress.unlocked(1)).toBe(false)
  })

  it('automatic progression returns via the previous island bridge to the plaza', () => {
    complete(0)
    standOn(0)
    const target = state.target(state.player.root.position)
    expect(progress.current).toBe(1)
    expect(target.kind).toBe('hub')
    expect(target.pos.equals(bridgeEnds(ISLANDS[0]).to)).toBe(true)
  })

  it('uses the unfinished decision station, then the quiz on the target island', () => {
    standOn(0)
    expect(state.target(state.player.root.position).kind).toBe('decision')
    const spec = ISLANDS[0]
    save.update({ islands: { [spec.id]: { ...progress.island(0), decisions: spec.decisions.map(d => d.id) } } })
    expect(state.target(state.player.root.position).kind).toBe('quiz')
    expect(game.journeyHud()).toMatchObject({ island: 0, decisions: spec.decisions.length, decisionTotal: spec.decisions.length, quizBest: -1, quizTotal: spec.quiz.length, dashReady: 0.4, trackedIsland: null })
  })

  it('a completed tracked island guides toward remaining rewards, then quiz practice', () => {
    complete(0)
    standOn(0)
    const spec = ISLANDS[0]
    const reward = new THREE.Vector3(spec.x + 2, spec.top + 1, spec.z + 2)
    state.goldLetters.remaining = (index?: number) => index === 0 ? [reward] : []
    expect(game.trackIsland(0)).toBe(true)
    expect(state.target(state.player.root.position)).toMatchObject({ pos: reward, kind: 'letter', island: 0 })
    state.goldLetters.remaining = () => []
    expect(state.target(state.player.root.position).kind).toBe('quiz')
    expect(game.journeyHud()).toMatchObject({ island: 0, quizBest: 0, trackedIsland: 0 })
    game.trackIsland(null)
    expect(game.journeyHud().island).toBe(1)
    expect(state.target(state.player.root.position).kind).toBe('hub')
  })

  it('boss fake letters override optional island tracking without losing the selection', () => {
    game.trackIsland(0)
    state.bossPhase = true
    const fake = { fake: true, popped: false, mesh: { position: new THREE.Vector3(2, 3, 4) } }
    state.boss.letters = [fake, { fake: false, popped: false, mesh: { position: new THREE.Vector3() } }]
    expect(state.target(state.player.root.position)).toMatchObject({ pos: fake.mesh.position, kind: 'letters-boss', island: -1 })
    expect(game.journeyHud()).toMatchObject({ island: -1, trackedIsland: 0 })
  })

  it('restoring reset progress clears tracking of a newly locked island', () => {
    complete(0)
    expect(game.trackIsland(1)).toBe(true)
    save.resetProgress()
    game.restore()
    expect(game.journeyHud().trackedIsland).toBe(null)
  })

  it('the final boss target still returns through the current island bridge', () => {
    ISLANDS.forEach((_, i) => complete(i))
    standOn(7)
    expect(progress.current).toBe(-1)
    expect(progress.bossOpen).toBe(true)
    expect(state.target(state.player.root.position).kind).toBe('hub')
    state.player.root.position.set(0, 1.2, 9)
    expect(state.target(state.player.root.position).kind).toBe('boss')
    expect(game.journeyHud().island).toBe(-1)
  })
})

describe('named station routes', () => {
  it('selects a real open mailbox by ID and denies locked/absent/inactive stations', () => {
    const before = JSON.stringify(save.data)
    const position = state.player.root.position.clone()
    expect(game.trackStation('island-0-decision')).toBe(true)
    expect(state.target(position).pos).toEqual(bridgeEnds(ISLANDS[0]).from)
    for (const bad of ['island-0-quiz', 'island-1-decision', 'activity-signal', 'boss', 'unknown']) {
      expect(game.trackStation(bad)).toBe(false)
      expect(game.journeyHud().trackedStation).toBe('island-0-decision')
    }
    expect(game.trackStation('activity-lantern')).toBe(true)
    expect(state.target(position)).toMatchObject({ kind: 'activity', island: -1, labelKey: 'station.lantern' })
    expect(JSON.stringify(save.data)).toBe(before)
    expect(state.player.root.position).toEqual(position)
    expect(game.trackIsland(null)).toBe(true)
    expect(game.journeyHud().trackedStation).toBe(null)
  })

  it('uses the selected named quiz once its decisions are done and resets on invalidation', () => {
    complete(0)
    expect(game.trackStation('island-0-quiz')).toBe(true)
    standOn(0)
    expect(state.target(state.player.root.position).kind).toBe('quiz')
    expect(game.journeyHud().trackedStation).toBe('island-0-quiz')
    save.resetProgress()
    game.restore()
    expect(game.journeyHud().trackedStation).toBe(null)
  })
})
