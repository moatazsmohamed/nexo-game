import type { SaveStore, IslandProgress } from '../engine/save'
import { BADGES, CHALLENGE, CHALLENGE_TARGET, ISLANDS, XP } from './content'
import { bossUnlocked, challengeXp, heroScore, islandComplete, islandUnlocked, levelInfo, newBadges } from './rules'
import { insertScore } from '../engine/save'

export type ProgressEvent =
  | { type: 'xp'; amount: number; reason: string }
  | { type: 'level'; level: number }
  | { type: 'badge'; id: string }
  | { type: 'island'; index: number }
  | { type: 'unlock'; index: number }
  | { type: 'boss-unlock' }

/**
 * Owns saved progression. Scene and UI report what happened; this applies the pure rules,
 * persists, and emits events for popups and audio.
 */
export class Progress {
  get xp(): number { return this.save.data.xp }
  streak = 0
  private listeners = new Set<(e: ProgressEvent) => void>()

  constructor(readonly save: SaveStore) {}

  on(fn: (e: ProgressEvent) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(e: ProgressEvent): void {
    for (const fn of this.listeners) fn(e)
  }

  island(index: number): IslandProgress {
    return this.save.island(ISLANDS[index].id)
  }

  unlocked(index: number): boolean {
    return islandUnlocked(index, this.save.data)
  }

  get bossOpen(): boolean {
    return bossUnlocked(this.save.data)
  }

  /** First open island that is not finished yet (-1 = all done). */
  get current(): number {
    return ISLANDS.findIndex((_, i) => this.unlocked(i) && !this.island(i).done)
  }

  private patchIsland(index: number, patch: Partial<IslandProgress>): void {
    const id = ISLANDS[index].id
    this.save.update({ islands: { ...this.save.data.islands, [id]: { ...this.island(index), ...patch } } })
  }

  /** A finished Haku challenge run: XP for each message judged right, a new best, and the badge. */
  challengeFinished(correct: number): void {
    const total = CHALLENGE.length
    const best = Math.max(this.save.data.challengeBest, correct)
    this.save.update({ challengeBest: best })
    this.addXp(challengeXp(correct), 'challenge')
    if (correct >= CHALLENGE_TARGET && !this.save.data.badges.includes('challenge-ace')) {
      this.save.update({ badges: [...this.save.data.badges, 'challenge-ace'] })
      this.emit({ type: 'badge', id: 'challenge-ace' })
    }
    void total
  }

  addXp(amount: number, reason: string): void {
    if (amount <= 0) return
    const before = levelInfo(this.save.data.xp).level
    this.save.update({ xp: this.save.data.xp + amount })
    this.emit({ type: 'xp', amount, reason })
    const after = levelInfo(this.save.data.xp).level
    if (after > before) this.emit({ type: 'level', level: after })
  }

  collect(kind: 'shield' | 'letter', island: number, index: number): void {
    const p = this.island(island)
    const list = kind === 'shield' ? p.shields : p.letters
    if (list.includes(index)) return
    this.patchIsland(island, kind === 'shield' ? { shields: [...p.shields, index] } : { letters: [...p.letters, index] })
    this.addXp(kind === 'shield' ? XP.shield : XP.letter, kind)
  }

  /** Record an answer (decision or quiz). Returns the badge ids earned. */
  answer(correct: boolean, island: number): void {
    this.save.update({ answered: this.save.data.answered + 1, correct: this.save.data.correct + (correct ? 1 : 0) })
    this.streak = correct ? this.streak + 1 : 0
    this.checkBadges(correct && island === 0)
  }

  decide(island: number, decisionId: string, correct: boolean): void {
    this.answer(correct, island)
    if (!correct) return
    const p = this.island(island)
    if (!p.decisions.includes(decisionId)) {
      this.patchIsland(island, { decisions: [...p.decisions, decisionId] })
      this.addXp(XP.decisionCorrect, 'decision')
    }
    this.checkIsland(island)
  }

  finishQuiz(island: number, correct: number): void {
    const p = this.island(island)
    this.patchIsland(island, { quizBest: Math.max(p.quizBest, correct) })
    this.checkIsland(island)
  }

  private checkIsland(index: number): void {
    const p = this.island(index)
    const spec = ISLANDS[index]
    if (p.done || !islandComplete(p, spec.decisions.length)) return
    const wasBoss = this.bossOpen
    this.patchIsland(index, { done: true })
    this.addXp(XP.island, 'island')
    this.emit({ type: 'island', index })
    if (index + 1 < ISLANDS.length && this.unlocked(index + 1)) this.emit({ type: 'unlock', index: index + 1 })
    if (!wasBoss && this.bossOpen) this.emit({ type: 'boss-unlock' })
    this.checkBadges(false)
  }

  bossDefeated(): void {
    if (this.save.data.bossDone) return
    this.save.update({ bossDone: true })
    this.addXp(XP.boss, 'boss')
    this.checkBadges(false)
    this.recordHero()
  }

  /** Save the hero on the local heroes board (one row per nickname, best kept). */
  recordHero(): number {
    const d = this.save.data
    const name = d.playerName || 'بطل'
    const score = heroScore(d)
    const prev = d.leaderboard.find(e => e.name === name)
    if (prev && prev.score >= score) return d.leaderboard.indexOf(prev)
    const { board, rank } = insertScore(d.leaderboard.filter(e => e.name !== name), { name, score, seconds: d.playSeconds, at: Date.now() })
    this.save.update({ leaderboard: board })
    return rank
  }

  private checkBadges(firstPhish: boolean): void {
    for (const id of newBadges(this.save.data, { streak: this.streak, firstPhish })) {
      this.save.update({ badges: [...this.save.data.badges, id] })
      this.emit({ type: 'badge', id })
    }
  }

  badge(id: string) {
    return BADGES.find(b => b.id === id)
  }
}
