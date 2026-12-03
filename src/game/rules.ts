import { BADGES, ISLANDS, LETTERS_PER_ISLAND, SHIELDS_PER_ISLAND, XP } from './content'
import type { IslandProgress, SaveData } from '../engine/save'

/**
 * Pure progression rules: stars, unlocks, levels, quiz scoring and badges. No three.js, no DOM;
 * the scene and UI report events and read results. Unit tested.
 */

/** XP needed to reach `level` (level 1 = 0 XP). Grows gently so kids level up often. */
export function xpForLevel(level: number): number {
  return Math.round(100 * (level - 1) * (1 + (level - 2) * 0.15))
}

export function levelInfo(xp: number): { level: number; into: number; span: number } {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level += 1
  const base = xpForLevel(level)
  return { level, into: xp - base, span: xpForLevel(level + 1) - base }
}

/**
 * A quiz island is "complete" once all decisions are answered and the quiz was taken. A save
 * that already finished the island stays complete when a later update adds a new moment.
 */
export function islandComplete(p: IslandProgress, decisions: number): boolean {
  if (p.done) return true
  return p.decisions.length >= decisions && p.quizBest >= 0
}

/** 1 star for completing, +1 for a perfect quiz, +1 for finding every golden letter. Max 3. */
export function islandStars(p: IslandProgress, decisions: number, quizLength: number): number {
  if (!islandComplete(p, decisions)) return 0
  let n = 1
  if (p.quizBest >= quizLength) n += 1
  if (p.letters.length >= LETTERS_PER_ISLAND) n += 1
  return n
}

/** Island `index` is open when every earlier island is done. The first is always open. */
export function islandUnlocked(index: number, save: Pick<SaveData, 'islands'>): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= ISLANDS.length) return false
  for (let i = 0; i < index; i += 1) if (!save.islands[ISLANDS[i].id]?.done) return false
  return true
}

/** Haku's challenge opens as soon as one island is finished. */
export function challengeUnlocked(save: Pick<SaveData, 'islands'>): boolean {
  return ISLANDS.some(i => save.islands[i.id]?.done === true)
}

/** XP for a challenge run: every message judged right is worth one shield. */
export function challengeXp(correct: number): number {
  return Math.max(0, Math.floor(correct)) * XP.shield
}

/** New campaigns require every island; earned legacy access and boss victories are never revoked. */
export function bossUnlocked(save: Pick<SaveData, 'islands'> & Partial<Pick<SaveData, 'bossDone' | 'legacyBossUnlocked'>>): boolean {
  return save.bossDone === true || save.legacyBossUnlocked === true || ISLANDS.every(i => save.islands[i.id]?.done)
}

export function totalStars(save: Pick<SaveData, 'islands'>): number {
  return ISLANDS.reduce((n, isl) => n + islandStars(save.islands[isl.id] ?? { shields: [], letters: [], decisions: [], quizBest: -1, done: false }, isl.decisions.length, isl.quiz.length), 0)
}

/** XP for one quiz answer: base when correct, plus a linear speed bonus within `window` seconds. */
export function quizPoints(correct: boolean, seconds: number, window = 10): { xp: number; speed: number } {
  if (!correct) return { xp: 0, speed: 0 }
  const speed = Math.round(XP.quizSpeed * Math.max(0, 1 - seconds / window))
  return { xp: XP.quizCorrect + speed, speed }
}

/** Collectible counts per island, for HUD totals. */
export const COUNTS = { shields: SHIELDS_PER_ISLAND, letters: LETTERS_PER_ISLAND }

export type BadgeContext = { streak: number; firstPhish: boolean }

/** Badges newly earned given the current save and context. */
export function newBadges(save: Pick<SaveData, 'badges' | 'islands' | 'bossDone'>, ctx: BadgeContext): string[] {
  const has = new Set(save.badges)
  const out: string[] = []
  const add = (id: string) => {
    if (!has.has(id) && BADGES.some(b => b.id === id)) {
      has.add(id)
      out.push(id)
    }
  }
  if (ctx.firstPhish) add('first-phish')
  if (ctx.streak >= 5) add('streak-5')
  for (const isl of ISLANDS) if (save.islands[isl.id]?.done) add(`${isl.id}-champ`)
  if (save.bossDone) add('boss')
  return out
}

/** Final score for the local heroes board. */
export function heroScore(save: Pick<SaveData, 'xp' | 'islands' | 'bossDone'>): number {
  return save.xp + totalStars(save) * 100 + (save.bossDone ? 1000 : 0)
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const s = whole % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

/** Shuffle a copy deterministically by seed (option order per question). */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items]
  let a = seed >>> 0
  for (let i = out.length - 1; i > 0; i -= 1) {
    a = (a * 1664525 + 1013904223) >>> 0
    const j = a % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
