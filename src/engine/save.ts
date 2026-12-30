/**
 * Versioned local save. Everything the player keeps between sessions lives in one JSON record so
 * it is easy to migrate. Corrupt or foreign data falls back to defaults instead of crashing.
 */
import { DEFAULT_KEYS, parseBindings, type KeyBindings } from './key-bindings'
import { isCompanionId, type CompanionId } from '../game/companions'
import { DEFAULT_ACCESSORIES, parseAccessories, type Accessories } from '../game/accessories'

export type Locale = 'ar' | 'en'
export type Quality = 'low' | 'medium' | 'high'
export type { Hero } from './heroes'
import { isHero, type Hero } from './heroes'
export type ThemeId = 'story' | 'neon' | 'paper' | 'robots' | 'ocean'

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
  keyboardBindings: KeyBindings
  untimedQuiz: boolean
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
  /** Glasses and hat the player picked; they sit on top of the island outfit. */
  accessories: Accessories
  companion: CompanionId
  theme: ThemeId
  started: boolean
  xp: number
  badges: string[]
  islands: Record<string, IslandProgress>
  bossDone: boolean
  /** Grandfathered boss access for saves that completed the original eight-island campaign. */
  legacyBossUnlocked: boolean
  /** Haku's challenge: best number of messages judged right (-1 = not played yet). */
  challengeBest: number
  /** Islands whose bonus question was answered right (the XP is paid once each). */
  bonus: string[]
  /** Optional hub activities finished (Story Lantern, Paper Post). Kept apart from stars and XP. */
  activities: string[]
  /** Total seconds played, for the teacher report. */
  playSeconds: number
  correct: number
  answered: number
  leaderboard: ScoreEntry[]
}

export const SAVE_KEY = 'nexo.save'
export const LEADERBOARD_SIZE = 10
/** Bound JSON parsing before allocating nested structures (UTF-16 code units, not network bytes).
 * A normal full campaign is much smaller; the account API retains its independent byte limit. */
export const MAX_LOCAL_SAVE_LENGTH = 128 * 1024
export type SaveRecovery = 'malformed' | 'oversized' | 'unsupported'
const LOCAL_RECOVERY_HOLD = 'localRecoveryHold' // local-only envelope metadata; never part of SaveData

function decodeSave(raw: string | null): { data?: Record<string, unknown>; recovery?: SaveRecovery } {
  if (raw === null) return {}
  if (raw.length > MAX_LOCAL_SAVE_LENGTH) return { recovery: 'oversized' }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { recovery: 'malformed' }
    if (parsed.version !== 2) return { recovery: 'unsupported' }
    return { data: parsed as Record<string, unknown> }
  } catch {
    return { recovery: 'malformed' }
  }
}

/** A cloud copy replacing a temporary recovery session must be a genuine complete historical
 * v2 record, not just an object that happens to have version 2. Local parsing remains tolerant.
 * Fields added after the earliest checked-in v2 schema may be absent. */
export function isRestorableCloudSave(raw: string | null): boolean {
  const d = decodeSave(raw).data
  if (!d) return false
  const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  const numberIn = (v: unknown, min: number, max: number): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
  const count = (v: unknown): v is number => numberIn(v, 0, Number.MAX_SAFE_INTEGER) && Number.isSafeInteger(v)
  const stringList = (v: unknown): boolean => Array.isArray(v) && v.every(x => typeof x === 'string' && x.length < 40)
  const indices = (v: unknown): boolean => Array.isArray(v) && v.every(x => Number.isInteger(x) && x >= 0 && x < 64)
  if (!(d.locale === 'ar' || d.locale === 'en') || !numberIn(d.musicVolume, 0, 1) || !numberIn(d.sfxVolume, 0, 1) ||
      !numberIn(d.sensitivity, 0.2, 3) || !numberIn(d.fontScale, .9, 1.5) ||
      (d.quality !== 'low' && d.quality !== 'medium' && d.quality !== 'high') || !isHero(d.hero) ||
      (typeof d.theme !== 'string' || !['story','neon','paper','robots','ocean'].includes(d.theme)) || typeof d.playerName !== 'string' ||
      !['muted','invertY','reducedMotion','tutorialDone','hints','narration','started','bossDone'].every(k => typeof d[k] === 'boolean') ||
      !count(d.xp) || !count(d.playSeconds) || !count(d.correct) || !count(d.answered) || d.correct > d.answered ||
      !stringList(d.badges) || !record(d.islands) || !Array.isArray(d.leaderboard)) return false
  if (!Object.entries(d.islands).every(([id, island]) =>
      id.length < 20 && !Object.hasOwn(Object.prototype, id) && id !== 'prototype' && record(island) &&
      indices(island.shields) && indices(island.letters) && stringList(island.decisions) &&
      numberIn(island.quizBest, -1, 20) && Number.isInteger(island.quizBest) && typeof island.done === 'boolean')) return false
  if (!d.leaderboard.every(e => record(e) && typeof e.name === 'string' && count(e.score) &&
      numberIn(e.seconds, 0, Number.MAX_SAFE_INTEGER) && numberIn(e.at, 0, Number.MAX_SAFE_INTEGER))) return false
  return (d.legacyBossUnlocked === undefined || typeof d.legacyBossUnlocked === 'boolean') &&
    (d.challengeBest === undefined || numberIn(d.challengeBest, -1, 20) && Number.isInteger(d.challengeBest)) &&
    (d.bonus === undefined || stringList(d.bonus)) && (d.activities === undefined || stringList(d.activities))
}

/** Resolving the browser storage getter itself can throw in restricted browsing contexts. */
export function browserStorage(): Storage | undefined {
  try { return globalThis.localStorage } catch { return undefined }
}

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
    keyboardBindings: { ...DEFAULT_KEYS },
    untimedQuiz: false,
    quality: 'high',
    autoQuality: true,
    reducedMotion: false,
    tutorialDone: false,
    fontScale: 1,
    hints: true,
    narration: false,
    playerName: '',
    hero: 'boy',
    accessories: { ...DEFAULT_ACCESSORIES },
    companion: 'rafeeq',
    theme: 'story',
    started: false,
    xp: 0,
    badges: [],
    islands: {},
    bossDone: false,
    legacyBossUnlocked: false,
    challengeBest: -1,
    bonus: [],
    activities: [],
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
  if (!v || typeof v !== 'object' || Array.isArray(v)) return emptyIsland()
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
  const data = decodeSave(raw).data
  if (!data) return base
  const board = Array.isArray(data.leaderboard) ? data.leaderboard : []
  const islands: Record<string, IslandProgress> = {}
  if (data.islands && typeof data.islands === 'object' && !Array.isArray(data.islands)) {
    for (const [k, v] of Object.entries(data.islands as Record<string, unknown>)) if (k.length < 20 && !Object.hasOwn(Object.prototype, k) && k !== 'prototype') islands[k] = parseIsland(v)
  }
  return {
    version: 2,
    locale: data.locale === 'en' ? 'en' : 'ar',
    musicVolume: clamp01(data.musicVolume, base.musicVolume),
    sfxVolume: clamp01(data.sfxVolume, base.sfxVolume),
    muted: data.muted === true,
    sensitivity: typeof data.sensitivity === 'number' && data.sensitivity >= 0.2 && data.sensitivity <= 3 ? data.sensitivity : base.sensitivity,
    invertY: data.invertY === true,
    keyboardBindings: parseBindings(data.keyboardBindings),
    untimedQuiz: data.untimedQuiz === true,
    quality: data.quality === 'low' || data.quality === 'medium' || data.quality === 'high' ? data.quality : base.quality,
    autoQuality: data.autoQuality !== false,
    reducedMotion: data.reducedMotion === true,
    tutorialDone: data.tutorialDone === true,
    fontScale: typeof data.fontScale === 'number' && data.fontScale >= 0.9 && data.fontScale <= 1.5 ? data.fontScale : 1,
    hints: data.hints !== false,
    narration: data.narration === true,
    playerName: typeof data.playerName === 'string' ? data.playerName.trim().slice(0, 16) : '',
    hero: isHero(data.hero) ? data.hero : base.hero,
    accessories: parseAccessories(data.accessories),
    companion: isCompanionId(data.companion) ? data.companion : base.companion,
    theme: data.theme === 'neon' || data.theme === 'paper' || data.theme === 'robots' || data.theme === 'ocean' ? data.theme : 'story',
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
    bonus: strs(data.bonus),
    activities: strs(data.activities),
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

export function readStoredLocale(storage: Pick<Storage, 'getItem'> | undefined = browserStorage()): Locale {
  try {
    const raw = storage?.getItem(SAVE_KEY) ?? null
    return decodeSave(raw).data?.locale === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export class SaveStore {
  data: SaveData
  recovery: SaveRecovery | null = null
  private recoveryRaw: string | null = null
  /** Remains set after local replacement, including reload, until explicit cloud reconciliation. */
  private recoveryHold = false
  private lastStoredRaw: string | null = null
  /** Changes only after an explicitly confirmed portable import or local reset. Async account requests use it to
   * reject a response started before the new local record existed. */
  private imports = 0
  private storageIssue = false
  private initialReadFailed = false
  /** In-memory progress may be newer than disk (or disk could not be read). */
  get localPersistenceUnavailable(): boolean {
    if (!this.storageIssue) {
      try { this.storage?.getItem(SAVE_KEY) } catch { this.storageIssue = true }
    }
    return this.storageIssue
  }
  get importGeneration(): number { return this.imports }
  get cloudRecoveryBlocked(): boolean {
    if (this.recovery || this.recoveryHold || this.localPersistenceUnavailable) return true
    try {
      const current = decodeSave(this.storage?.getItem(SAVE_KEY) ?? null)
      return !!current.recovery || current.data?.[LOCAL_RECOVERY_HOLD] === true
    } catch { this.storageIssue = true; return true }
  }
  /** Called after every write; the account sync layer hooks in here. */
  onChange: (() => void) | null = null

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = browserStorage()) {
    let raw: string | null = null
    this.storageIssue = !storage
    try {
      raw = this.storage?.getItem(SAVE_KEY) ?? null
    } catch {
      raw = null
      this.storageIssue = true
      this.initialReadFailed = true
    }
    this.lastStoredRaw = raw
    const decoded = decodeSave(raw)
    this.recovery = decoded.recovery ?? null
    this.recoveryHold = decoded.data?.[LOCAL_RECOVERY_HOLD] === true
    this.recoveryRaw = this.recovery ? raw : null
    this.data = parseSave(raw)
  }

  update(patch: Partial<SaveData>): void {
    this.data = { ...this.data, ...patch, ...(patch.keyboardBindings !== undefined ? { keyboardBindings: parseBindings(patch.keyboardBindings) } : {}) }
    this.write()
    this.onChange?.()
  }

  /** Replace the whole save, for a cloud save pulled from an account. */
  replace(data: SaveData): void {
    if (this.cloudRecoveryBlocked) return
    // Companion is this device's cosmetic preference, not a progress reward to overwrite on sync.
    this.data = { ...data, companion: this.data.companion, keyboardBindings: this.data.keyboardBindings, untimedQuiz: this.data.untimedQuiz }
    this.write()
    this.onChange?.()
  }

  /** The unreadable original remains untouched until the player explicitly chooses a fresh
   * local record. Never replace a record changed by another tab while recovery was pending. */
  acceptRecovery(): boolean {
    if (!this.recovery || !this.storage) return false
    try {
      if (this.storage.getItem(SAVE_KEY) !== this.recoveryRaw) return false
      const raw = this.serializeLocal(this.data, true)
      this.storage.setItem(SAVE_KEY, raw)
      this.lastStoredRaw = raw
      this.storageIssue = false
      this.recoveryHold = true
      this.recovery = null
      this.recoveryRaw = null
      // No automatic account upload on this local-only action.
      return true
    } catch { return false }
  }

  /** Release a recovery hold only for an explicitly selected valid cloud save or new account.
   * Local write is completed before clearing the hold. No onChange callback/automatic push. */
  resolveCloudRecovery(data: SaveData): boolean {
    if (this.recovery || !this.recoveryHold || !this.storage) return false
    try {
      const current = this.storage.getItem(SAVE_KEY)
      if (current !== this.lastStoredRaw || decodeSave(current).data?.[LOCAL_RECOVERY_HOLD] !== true) return false
      const raw = this.serializeLocal(data, false)
      this.storage.setItem(SAVE_KEY, raw)
      this.lastStoredRaw = raw
      this.storageIssue = false
      this.data = data
      this.recoveryHold = false
      return true
    } catch { this.storageIssue = true; return false }
  }

  /** Capture before opening/reading the file. Another tab or local edit invalidates confirmation. */
  importCheckpoint(): { raw: string | null; data: SaveData } | null {
    if (!this.storage) return null
    try {
      const raw = this.storage.getItem(SAVE_KEY)
      if (raw !== this.lastStoredRaw) return null
      return { raw, data: this.data }
    } catch { return null }
  }

  /** Commit an already validated local replacement (portable import or reset) after confirmation. Set a persistent
   * local-only hold even on a guest device; never invoke onChange or auto-sync imported contents.
   * Write failure leaves the original record and session untouched. */
  importLocal(data: SaveData, checkpoint: { raw: string | null; data: SaveData }): boolean {
    if (!this.storage || checkpoint.data !== this.data) return false
    try {
      if (this.storage.getItem(SAVE_KEY) !== checkpoint.raw || checkpoint.raw !== this.lastStoredRaw) return false
      const raw = this.serializeLocal(data, true)
      if (raw.length > MAX_LOCAL_SAVE_LENGTH) return false
      this.storage.setItem(SAVE_KEY, raw)
      this.lastStoredRaw = raw
      this.storageIssue = false
      this.data = data
      this.recoveryHold = true
      this.recovery = null
      this.recoveryRaw = null
      this.imports++
      return true
    } catch { return false }
  }

  private serializeLocal(data: SaveData, hold = this.recoveryHold): string {
    return JSON.stringify(hold ? { ...data, [LOCAL_RECOVERY_HOLD]: true } : data)
  }

  private write(): void {
    if (this.recovery) return
    try {
      if (!this.storage) { this.storageIssue = true; return }
      const current = this.storage.getItem(SAVE_KEY)
      // A stale tab must not erase an imported/held record. Reload or explicitly reconcile it.
      if (current !== this.lastStoredRaw) {
        const decoded = decodeSave(current)
        if (this.storageIssue || this.initialReadFailed || this.recoveryHold || decoded.recovery || decoded.data?.[LOCAL_RECOVERY_HOLD] === true) { this.storageIssue = true; return }
      }
      const raw = this.serializeLocal(this.data)
      this.storage.setItem(SAVE_KEY, raw)
      this.lastStoredRaw = raw
      this.storageIssue = false
      this.initialReadFailed = false
    } catch {
      this.storageIssue = true
      // Private browsing or quota: the game keeps working with in-memory settings.
    }
  }

  island(id: string): IslandProgress {
    return Object.hasOwn(this.data.islands, id) ? this.data.islands[id] : emptyIsland()
  }

  /** Explicitly reset this browser's run, not the account or device preferences.
   * Use the same checked, durable local write/hold as portable import: no onChange,
   * no stale-tab overwrite, no in-flight account response replacing the newly reset record.
   * An unreadable original requires its own recovery action; reset never discards it. */
  resetProgress(): boolean {
    if (this.recovery) return false
    const checkpoint = this.importCheckpoint()
    if (!checkpoint) return false
    const fresh = defaultSave()
    return this.importLocal({
      ...checkpoint.data,
      tutorialDone: fresh.tutorialDone,
      playerName: fresh.playerName,
      started: fresh.started,
      xp: fresh.xp,
      badges: fresh.badges,
      islands: fresh.islands,
      bossDone: fresh.bossDone,
      legacyBossUnlocked: fresh.legacyBossUnlocked,
      challengeBest: fresh.challengeBest,
      bonus: fresh.bonus,
      activities: fresh.activities,
      playSeconds: fresh.playSeconds,
      correct: fresh.correct,
      answered: fresh.answered,
    }, checkpoint)
  }
}
