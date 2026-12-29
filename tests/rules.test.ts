import { describe, expect, it } from 'vitest'
import { ISLANDS, LETTERS_PER_ISLAND, XP } from '../src/game/content'
import { bossUnlocked, challengeUnlocked, challengeXp, formatClock, heroScore, islandStars, islandUnlocked, levelInfo, newBadges, quizPoints, shuffled, totalStars, xpForLevel } from '../src/game/rules'
import { emptyIsland, type IslandProgress } from '../src/engine/save'

// Every decision of the first island, so this helper keeps working when content grows.
const allDecisions = ISLANDS[0].decisions.map(d => d.id)
const done = (over: Partial<IslandProgress> = {}): IslandProgress => ({ ...emptyIsland(), decisions: allDecisions, quizBest: 3, done: true, ...over })

describe('progression rules', () => {
  it('levels grow monotonically and report progress within a level', () => {
    for (let l = 1; l < 20; l += 1) expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l))
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, span: xpForLevel(2) })
    const mid = levelInfo(xpForLevel(3) + 5)
    expect(mid.level).toBe(3)
    expect(mid.into).toBe(5)
  })

  it('rates island stars: complete, perfect quiz, all golden letters', () => {
    expect(islandStars(emptyIsland(), 3, 5)).toBe(0)
    expect(islandStars({ ...emptyIsland(), decisions: ['a', 'b', 'c'], quizBest: 2 }, 3, 5)).toBe(1)
    expect(islandStars({ ...emptyIsland(), decisions: ['a', 'b', 'c'], quizBest: 5 }, 3, 5)).toBe(2)
    expect(islandStars({ ...emptyIsland(), decisions: ['a', 'b', 'c'], quizBest: 5, letters: [0, 1, 2] }, 3, 5)).toBe(3)
    expect(islandStars({ ...emptyIsland(), decisions: ['a', 'b'], quizBest: 5, letters: [0, 1, 2] }, 3, 5)).toBe(0)
  })

  it('keeps an island complete after a new moment is added to it', () => {
    // A save finished before the update: three decisions answered, the island marked done.
    const old = { ...emptyIsland(), decisions: ['a', 'b', 'c'], quizBest: 5, done: true }
    expect(islandStars(old, 4, 5)).toBe(2)
    expect(islandStars({ ...old, done: false }, 4, 5)).toBe(0)
  })

  it('unlocks islands in order and the boss after every island', () => {
    const islands: Record<string, IslandProgress> = {}
    expect(islandUnlocked(0, { islands })).toBe(true)
    expect(islandUnlocked(1, { islands })).toBe(false)
    islands[ISLANDS[0].id] = done()
    expect(islandUnlocked(1, { islands })).toBe(true)
    expect(islandUnlocked(2, { islands })).toBe(false)
    expect(bossUnlocked({ islands })).toBe(false)
    for (const i of ISLANDS) islands[i.id] = done()
    expect(bossUnlocked({ islands })).toBe(true)
  })

  it('opens the challenge after the first island and pays XP per right answer', () => {
    expect(challengeUnlocked({ islands: {} })).toBe(false)
    expect(challengeUnlocked({ islands: { [ISLANDS[0].id]: done() } })).toBe(true)
    expect(challengeXp(0)).toBe(0)
    expect(challengeXp(12)).toBe(12 * XP.shield)
    expect(challengeXp(-3)).toBe(0)
  })

  it('gives a speed bonus only for fast correct answers', () => {
    expect(quizPoints(false, 1)).toEqual({ xp: 0, speed: 0 })
    expect(quizPoints(true, 0).xp).toBe(XP.quizCorrect + XP.quizSpeed)
    expect(quizPoints(true, 30)).toEqual({ xp: XP.quizCorrect, speed: 0 })
    expect(quizPoints(true, 5).speed).toBeGreaterThan(0)
    expect(quizPoints(true, Infinity)).toEqual({ xp: XP.quizCorrect, speed: 0 })
    expect(quizPoints(false, Infinity)).toEqual({ xp: 0, speed: 0 })
  })

  it('awards each badge once', () => {
    const islands = { [ISLANDS[0].id]: done() }
    const first = newBadges({ badges: [], islands, bossDone: false }, { streak: 5, firstPhish: true })
    expect(first).toEqual(expect.arrayContaining(['first-phish', 'streak-5', 'mail-champ']))
    expect(newBadges({ badges: first, islands, bossDone: true }, { streak: 6, firstPhish: true })).toEqual(['boss'])
  })

  it('scores heroes from XP, stars and the boss', () => {
    const islands = { [ISLANDS[0].id]: done({ letters: Array.from({ length: LETTERS_PER_ISLAND }, (_, i) => i), quizBest: 5 }) }
    expect(totalStars({ islands })).toBe(3)
    expect(heroScore({ xp: 50, islands, bossDone: true })).toBe(50 + 300 + 1000)
  })

  it('shuffles deterministically without losing items', () => {
    const a = shuffled([1, 2, 3, 4], 9)
    expect(shuffled([1, 2, 3, 4], 9)).toEqual(a)
    expect([...a].sort()).toEqual([1, 2, 3, 4])
  })

  it('formats clocks', () => {
    expect(formatClock(65)).toBe('1:05')
    expect(formatClock(3725)).toBe('1:02:05')
  })

  it('every question has exactly one correct option with feedback', () => {
    for (const isl of ISLANDS) {
      for (const q of [...isl.quiz, isl.bonus, ...isl.decisions.map(d => ({ q: d.question, options: d.options }))]) {
        expect(q.options.filter(o => o.correct)).toHaveLength(1)
        for (const o of q.options) expect(o.feedback.length).toBeGreaterThan(5)
      }
    }
  })
})
