import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { defaultSave, emptyIsland, SaveStore } from '../src/engine/save'
import { ISLANDS, XP } from '../src/game/content'
import { Game } from '../src/game/game'
import { Progress, type ProgressEvent } from '../src/game/progress'
import { bossUnlocked, islandUnlocked, totalStars } from '../src/game/rules'
import { distToSegment, placesFor } from '../src/game/layouts'

function newProgress(doneCount = 0): Progress {
  let raw: string | null = null
  const save = new SaveStore({getItem:()=>raw,setItem:(_key,value)=>{raw=value}})
  save.replace({ ...defaultSave(), islands: Object.fromEntries(ISLANDS.slice(0, doneCount).map(i => [i.id, { ...emptyIsland(), done: true }])) })
  return new Progress(save)
}

describe('Permission Port progression', () => {
  it('is ninth after Screen Time and requires all original islands, not an arbitrary done count', () => {
    expect(ISLANDS).toHaveLength(9)
    expect(ISLANDS[7].id).toBe('screentime')
    expect(ISLANDS[8].id).toBe('permissions')
    const p = newProgress(8)
    expect(p.current).toBe(8)
    expect(p.unlocked(8)).toBe(true)
    expect(p.bossOpen).toBe(false)
    p.save.data.islands.lab.done = false
    p.save.data.islands.unknown = { ...emptyIsland(), done: true }
    expect(p.unlocked(8)).toBe(false)
    for (const index of [-1, 9, 1.5, NaN]) expect(islandUnlocked(index, p.save.data)).toBe(false)
  })

  it('unlocks Permission Port from Screen Time and the boss only after Permission Port completion', () => {
    const p = newProgress(7)
    const events: ProgressEvent[] = []
    p.on(e => events.push(e))
    for (const d of ISLANDS[7].decisions) p.decide(7, d.id, true)
    p.finishQuiz(7, 0)
    expect(events).toContainEqual({ type: 'unlock', index: 8 })
    expect(events).not.toContainEqual({ type: 'boss-unlock' })
    expect(p.current).toBe(8)
    for (const d of ISLANDS[8].decisions) p.decide(8, d.id, true)
    expect(p.bossOpen).toBe(false)
    p.finishQuiz(8, ISLANDS[8].quiz.length)
    expect(p.island(8).done).toBe(true)
    expect(p.current).toBe(-1)
    expect(p.bossOpen).toBe(true)
    expect(events.filter(e => e.type === 'boss-unlock')).toHaveLength(1)
    expect(p.save.data.badges).toContain('permissions-champ')
    const xp = p.xp
    p.finishQuiz(8, ISLANDS[8].quiz.length)
    expect(p.xp).toBe(xp)
    expect(events.filter(e => e.type === 'island' && e.index === 8)).toHaveLength(1)
  })

  it('pays ninth-island pickups once and includes its three stars without erasing a legacy victory', () => {
    const p = newProgress(8)
    const before = p.xp
    p.collect('shield', 8, 0); p.collect('shield', 8, 0)
    p.collect('letter', 8, 0); p.collect('letter', 8, 0)
    expect(p.xp - before).toBe(XP.shield + XP.letter)
    p.save.update({ bossDone: true })
    expect(bossUnlocked(p.save.data)).toBe(true)
    for (const d of ISLANDS[8].decisions) p.decide(8, d.id, true)
    p.finishQuiz(8, ISLANDS[8].quiz.length)
    p.collect('letter', 8, 1); p.collect('letter', 8, 2)
    expect(totalStars(p.save.data)).toBe(8 + 3)
    const xp = p.xp
    p.bossDefeated()
    expect(p.xp).toBe(xp)
    expect(p.save.data.bossDone).toBe(true)
  })

  it('guides an old completed-eight player to the ninth bridge, then its decision and quiz stations', () => {
    const p = newProgress(8)
    p.save.update({ legacyBossUnlocked: true })
    const game = Object.create(Game.prototype) as Game
    const gate = new THREE.Vector3(-8, 1, -12)
    const decision = new THREE.Vector3(-30, 4, -44)
    const quiz = new THREE.Vector3(-33, 4, -40)
    const state = game as unknown as { target(pos: THREE.Vector3): { pos: THREE.Vector3; island: number; kind: string } }
    let here = -1
    const places = placesFor('ring')
    Object.assign(game, { progress: p, bossPhase: false, world: { gates: Array.from({ length: 9 }, () => gate), islandAt: () => here, islandPlaces: places, stations: [{ island: 8, kind: 'decision', pos: decision }, { island: 8, kind: 'quiz', pos: quiz }] } })
    // From the hub the arrow heads for the ninth bridge, on the way out to the island.
    const first = state.target(new THREE.Vector3())
    expect(first?.kind).toBe('bridge')
    expect(first?.island).toBe(8)
    expect(distToSegment(first!.pos.x, first!.pos.z, 0, 0, places[8].x, places[8].z)).toBeLessThan(2)
    here = 8
    // Standing on the island itself, the arrow points at its decision station, then its quiz.
    const onIsland = new THREE.Vector3(places[8].x, places[8].top, places[8].z)
    expect(state.target(onIsland)).toEqual({ pos: decision, island: 8, kind: 'decision' })
    for (const d of ISLANDS[8].decisions) p.decide(8, d.id, true)
    expect(state.target(onIsland)).toEqual({ pos: quiz, island: 8, kind: 'quiz' })
  })
})
