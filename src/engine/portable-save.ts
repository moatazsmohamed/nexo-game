/** The portable format deliberately excludes names, device credentials and the local score board.
 * It is independent of tolerant local-save loading: importing must prove a complete known shape. */
import { defaultSave, isRestorableCloudSave, MAX_LOCAL_SAVE_LENGTH, parseSave, type SaveData } from './save'
import { BADGES, ISLANDS, SHIELDS_PER_ISLAND, LETTERS_PER_ISLAND, CHALLENGE } from '../game/content'
import { ACTIVITIES } from '../game/activities'

export const PORTABLE_FORMAT = 'nexo-progress'
export const PORTABLE_VERSION = 1
export const MAX_PORTABLE_BYTES = 128 * 1024
/** The game derives levels iteratively. Bound imported XP far above ordinary campaign totals
 * so a crafted safe-integer value cannot stall rendering; this is an interchange limit only. */
export const MAX_PORTABLE_XP = 10_000_000

// Explicit projection: adding a field to SaveData must not silently add it to a portable file.
export const PORTABLE_FIELDS = [
  'version', 'locale', 'musicVolume', 'sfxVolume', 'muted', 'sensitivity', 'invertY',
  'keyboardBindings', 'untimedQuiz', 'quality', 'autoQuality', 'reducedMotion', 'tutorialDone',
  'fontScale', 'hints', 'narration', 'hero', 'accessories', 'companion', 'theme', 'started',
  'xp', 'badges', 'islands', 'bossDone', 'legacyBossUnlocked', 'challengeBest', 'bonus',
  'activities', 'playSeconds', 'correct', 'answered',
] as const satisfies readonly (keyof SaveData)[]

export type PortableProgress = Pick<SaveData, typeof PORTABLE_FIELDS[number]>

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

// Compare only the bounded, canonical reference, including nested keys. No recursion through
// arbitrary untrusted object trees, no string coercion or accepting unknown fields.
function sameShape(v: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(v) && v.length === expected.length && expected.every((x, i) => sameShape(v[i], x))
  if (record(expected)) {
    return record(v) && Object.keys(v).length === Object.keys(expected).length &&
      Object.keys(expected).every(k => Object.hasOwn(v, k) && sameShape(v[k], expected[k]))
  }
  return v === expected
}

function project(d: SaveData): PortableProgress {
  return Object.fromEntries(PORTABLE_FIELDS.map(k => [k, d[k]])) as PortableProgress
}

/** Strings are limited to authored enum/lesson identifiers. Arbitrary user-supplied values,
 * including from old permissive saves, cannot be exported as hidden names or credentials. */
function knownProgress(d: SaveData): boolean {
  const islandIds = ISLANDS.map(i => i.id)
  return d.xp <= MAX_PORTABLE_XP && d.badges.every(id => BADGES.some(b => b.id === id)) &&
    d.bonus.every(id => islandIds.includes(id)) &&
    d.activities.every(id => ACTIVITIES.some(a => a.id === id)) &&
    d.challengeBest <= CHALLENGE.length &&
    Object.entries(d.islands).every(([id, p]) => {
      const spec = ISLANDS.find(i => i.id === id)
      return !!spec && p.shields.every(i => i < SHIELDS_PER_ISLAND) &&
        p.letters.every(i => i < LETTERS_PER_ISLAND) &&
        p.decisions.every(decision => spec.decisions.some(x => x.id === decision)) &&
        p.quizBest <= spec.quiz.length
    })
}

export function parsePortableSave(raw: string): PortableProgress | null {
  if (raw.length > MAX_LOCAL_SAVE_LENGTH || new TextEncoder().encode(raw).byteLength > MAX_PORTABLE_BYTES) return null
  try {
    const envelope: unknown = JSON.parse(raw)
    if (!record(envelope) || Object.keys(envelope).length !== 3 || envelope.format !== PORTABLE_FORMAT ||
        envelope.version !== PORTABLE_VERSION || !record(envelope.progress)) return null
    // Names and board are intentionally NOT present in the interchange format.
    const full = { ...envelope.progress, playerName: '', leaderboard: [] }
    const serialized = JSON.stringify(full)
    if (!isRestorableCloudSave(serialized)) return null
    const canonical = parseSave(serialized)
    if (!knownProgress(canonical)) return null
    const normalized = project(canonical)
    return sameShape(envelope.progress, normalized) ? normalized : null
  } catch {
    return null
  }
}

/** Returns null, not an incomplete backup, when local data no longer matches the format. */
export function exportPortableSave(data: SaveData): string | null {
  try {
    // Project nested data as well: reject any unknown extra field rather than leaking it.
    const raw = JSON.stringify({ format: PORTABLE_FORMAT, version: PORTABLE_VERSION, progress: project(data) })
    return parsePortableSave(raw) ? raw : null
  } catch {
    return null
  }
}

/** Preserve the destination device's local nickname and scoreboard. The rest is replaced. */
export function portableToLocal(progress: PortableProgress, destination: SaveData = defaultSave()): SaveData {
  return { ...progress, playerName: destination.playerName, leaderboard: destination.leaderboard }
}
