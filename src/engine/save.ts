import { emptyDistrict, mergeDistrict, parseDistrict, type AdventureMode, type DistrictProgress } from '../game/district'
import { isHero, type Hero } from './heroes'

/**
 * Versioned local save. Everything the player keeps between sessions lives in one JSON record so
 * it is easy to migrate. Corrupt or foreign data falls back to defaults instead of crashing.
 */
export type Locale = 'ar' | 'en'
export type Quality = 'low' | 'medium' | 'high'
export type { Hero } from './heroes'
export type ThemeId = 'story' | 'neon' | 'paper'

export type ScoreEntry = { name: string; score: number; seconds: number; at: number }

export type IslandProgress = {
  shields: number[]
  letters: number[]
  decisions: string[]
  /** Best quiz result: correct answers out of the quiz length (-1 = not taken). */
  quizBest: number
  done: boolean
}

export type SaveData = {
  version: 2
  locale: Locale
  musicVolume: number
  sfxVolume: number
  muted: boolean
  sensitivity: number
  invertY: boolean
  quality: Quality
  /** Let the game step quality down/up by itself when frames are slow. */
  autoQuality: boolean
  reducedMotion: boolean
  tutorialDone: boolean
  /** UI text scale (1 = default). */
  fontScale: number
  hints: boolean
  narration: boolean
  playerName: string
  hero: Hero
  theme: ThemeId
  adventureMode: AdventureMode
  district: DistrictProgress
  started: boolean
  xp: number
  badges: string[]
  islands: Record<string, IslandProgress>
  bossDone: boolean
  /** Grandfathered boss access for saves that completed the original eight-island campaign. */
  legacyBossUnlocked: boolean
  /** Haku's challenge: best number of messages judged right (-1 = not played yet). */
  challengeBest: number
  /** Lit lamps on the optional Neon Signal Station, independent of campaign scoring. */
  signalLights: number
  /** Number of resolved verification files, separate from XP and island answers. */
  deskCases: number
  /** Keepsakes for the two optional themed hub activities; never part of the island score. */
  storyLanternDone: boolean
  paperPostDone: boolean
  /** Islands whose bonus question was answered right (the XP is paid once each). */
  bonus: string[]
  /** Total seconds played, for the teacher report. */
  playSeconds: number
  correct: number
  answered: number
  leaderboard: ScoreEntry[]
}

export const SAVE_KEY = 'nexo.save'
export const LEADERBOARD_SIZE = 10

export function emptyIsland(): IslandProgress {
  return { shields: [], letters: [], decisions: [], quizBest: -1, done: false }
}

export function defaultSave(): SaveData {
  return {
    version: 2,
    locale: 'ar',
    musicVolume: 0.5,
    sfxVolume: 0.8,
    muted: false,
    sensitivity: 1,
    invertY: false,
    quality: 'high',
    autoQuality: true,
    reducedMotion: false,
    tutorialDone: false,
    fontScale: 1,
    hints: true,
    narration: false,
    playerName: '',
    hero: 'boy',
    theme: 'story',
    adventureMode: 'district',
    district: emptyDistrict(),
    started: false,
    xp: 0,
    badges: [],
    islands: {},
    bossDone: false,
    legacyBossUnlocked: false,
    challengeBest: -1,
    signalLights: 0,
    deskCases: 0,
    storyLanternDone: false,
    paperPostDone: false,
    bonus: [],
    playSeconds: 0,
    correct: 0,
    answered: 0,
    leaderboard: [],
  }
}

const clamp01 = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback)
const nat = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const ints = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 64))] : [])
const strs = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && s.length < 40))] : [])

function parseIsland(v: unknown): IslandProgress {
  if (!v || typeof v !== 'object') return emptyIsland()
  const o = v as Record<string, unknown>
  return {
    shields: ints(o.shields),
    letters: ints(o.letters),
    decisions: strs(o.decisions),
    quizBest: typeof o.quizBest === 'number' && Number.isInteger(o.quizBest) && o.quizBest >= -1 && o.quizBest <= 20 ? o.quizBest : -1,
    done: o.done === true,
  }
}

/** Parse untrusted stored JSON into a valid SaveData (pure; unit tested). */
export function parseSave(raw: string | null): SaveData {
  const base = defaultSave()
  if (!raw) return base
  let data: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base
    data = parsed as Record<string, unknown>
  } catch {
    return base
  }
  if (data.version !== 2) return base
  const board = Array.isArray(data.leaderboard) ? data.leaderboard : []
  const islands: Record<string, IslandProgress> = {}
  if (data.islands && typeof data.islands === 'object' && !Array.isArray(data.islands)) {
    for (const [k, v] of Object.entries(data.islands as Record<string, unknown>)) if (k.length < 20) islands[k] = parseIsland(v)
  }
  return {
    version: 2,
    locale: data.locale === 'en' ? 'en' : 'ar',
    musicVolume: clamp01(data.musicVolume, base.musicVolume),
    sfxVolume: clamp01(data.sfxVolume, base.sfxVolume),
    muted: data.muted === true,
    sensitivity: typeof data.sensitivity === 'number' && data.sensitivity >= 0.2 && data.sensitivity <= 3 ? data.sensitivity : base.sensitivity,
    invertY: data.invertY === true,
    quality: data.quality === 'low' || data.quality === 'medium' || data.quality === 'high' ? data.quality : base.quality,
    autoQuality: data.autoQuality !== false,
    reducedMotion: data.reducedMotion === true,
    tutorialDone: data.tutorialDone === true,
    fontScale: typeof data.fontScale === 'number' && data.fontScale >= 0.9 && data.fontScale <= 1.5 ? data.fontScale : 1,
    hints: data.hints !== false,
    narration: data.narration === true,
    playerName: typeof data.playerName === 'string' ? data.playerName.trim().slice(0, 16) : '',
    hero: isHero(data.hero) ? data.hero : base.hero,
    theme: data.theme === 'neon' || data.theme === 'paper' ? data.theme : 'story',
    adventureMode: data.adventureMode === 'classic' || data.adventureMode === 'district' ? data.adventureMode
      : data.started === true || nat(data.xp) > 0 || Object.keys(islands).length > 0 ? 'classic' : 'district',
    district: parseDistrict(data.district),
    started: data.started === true,
    xp: nat(data.xp),
    badges: strs(data.badges),
    islands,
    bossDone: data.bossDone === true,
    // Explicit false on new saves prevents eight completions from masquerading as a legacy save.
    legacyBossUnlocked: data.legacyBossUnlocked === true || (
      data.legacyBossUnlocked === undefined && !Object.hasOwn(islands, 'permissions') &&
      ['mail', 'locks', 'privacy', 'friends', 'lab', 'strangers', 'images', 'screentime'].every(id => islands[id]?.done)
    ),
    challengeBest: typeof data.challengeBest === 'number' && Number.isInteger(data.challengeBest) && data.challengeBest >= -1 && data.challengeBest <= 20 ? data.challengeBest : -1,
    signalLights: typeof data.signalLights === 'number' && Number.isInteger(data.signalLights) && data.signalLights >= 0 && data.signalLights <= 3 ? data.signalLights : 0,
    deskCases: data.signalLights === 3 && (data.deskCases === 1 || data.deskCases === 2) ? data.deskCases : 0,
    storyLanternDone: data.storyLanternDone === true,
    paperPostDone: data.paperPostDone === true,
    bonus: strs(data.bonus),
    playSeconds: nat(data.playSeconds),
    correct: nat(data.correct),
    answered: nat(data.answered),
    leaderboard: board
      .filter((e): e is ScoreEntry => !!e && typeof e === 'object' && typeof (e as ScoreEntry).name === 'string' && Number.isFinite((e as ScoreEntry).score))
      .map(e => ({ name: e.name.slice(0, 16), score: Math.max(0, Math.floor(e.score)), seconds: Number.isFinite(e.seconds) ? e.seconds : 0, at: Number.isFinite(e.at) ? e.at : 0 }))
      .slice(0, LEADERBOARD_SIZE),
  }
}

/** Insert a run into a bounded, deterministically ordered leaderboard (higher score, then faster, then earlier). */
export function insertScore(board: ScoreEntry[], entry: ScoreEntry): { board: ScoreEntry[]; rank: number } {
  const next = [...board, entry].sort((a, b) => b.score - a.score || a.seconds - b.seconds || a.at - b.at).slice(0, LEADERBOARD_SIZE)
  return { board: next, rank: next.indexOf(entry) }
}

/**
 * The stored language, read before anything renders. Modules that build text at import time
 * (content, i18n) use this instead of waiting for a SaveStore instance.
 */
/** How far along a save is, used to decide which side wins when a device meets the cloud. */
export function progressScore(d: SaveData): number {
  const islands = Object.values(d.islands ?? {})
  return (
    d.xp +
    (d.badges?.length ?? 0) * 50 +
    islands.filter(i => i.done).length * 100 +
    islands.reduce((n, i) => n + i.shields.length + i.letters.length + i.decisions.length, 0) * 10 +
    (d.bossDone ? 100 : 0) +
    (d.bonus?.length ?? 0) * 20
  )
}

/** Keep the established campaign winner and reconcile the independent station progress. */
export function reconcileProgress(local: SaveData, remote: SaveData): SaveData {
  const winner = progressScore(remote) > progressScore(local) ? remote : local
  const signalLights = Math.max(local.signalLights, remote.signalLights)
  const deskCases = Math.max(local.deskCases, remote.deskCases)
  const storyLanternDone = local.storyLanternDone || remote.storyLanternDone
  const paperPostDone = local.paperPostDone || remote.paperPostDone
  const district = mergeDistrict(winner.district, winner === local ? remote.district : local.district)
  return winner.district === district && winner.signalLights === signalLights && winner.deskCases === deskCases
    && winner.storyLanternDone === storyLanternDone && winner.paperPostDone === paperPostDone
    ? winner
    : { ...winner, district, signalLights, deskCases, storyLanternDone, paperPostDone }
}

export function readStoredLocale(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Locale {
  try {
    const raw = storage?.getItem(SAVE_KEY) ?? null
    if (!raw) return 'ar'
    const parsed = JSON.parse(raw) as { locale?: unknown } | null
    return parsed && parsed.locale === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export class SaveStore {
  data: SaveData
  /** Called after every write; the account sync layer hooks in here. */
  onChange: (() => void) | null = null

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = globalThis.localStorage) {
    let raw: string | null = null
    try {
      raw = this.storage?.getItem(SAVE_KEY) ?? null
    } catch {
      raw = null
    }
    this.data = parseSave(raw)
  }

  update(patch: Partial<SaveData>): void {
    this.data = { ...this.data, ...patch }
    this.write()
    this.onChange?.()
  }

  /** Replace the whole save, for a cloud save pulled from an account. */
  replace(data: SaveData): void {
    this.data = data
    this.write()
    this.onChange?.()
  }

  private write(): void {
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify(this.data))
    } catch {
      // Private browsing or quota: the game keeps working with in-memory settings.
    }
  }

  island(id: string): IslandProgress {
    return this.data.islands[id] ?? emptyIsland()
  }

  /** Reset progress but keep settings. */
  resetProgress(): void {
    const d = defaultSave()
    const s = this.data
    this.update({ ...d, musicVolume: s.musicVolume, sfxVolume: s.sfxVolume, muted: s.muted, sensitivity: s.sensitivity, invertY: s.invertY, quality: s.quality, autoQuality: s.autoQuality, reducedMotion: s.reducedMotion, fontScale: s.fontScale, hints: s.hints, narration: s.narration, theme: s.theme, adventureMode: s.adventureMode, locale: s.locale, leaderboard: s.leaderboard })
  }
}
