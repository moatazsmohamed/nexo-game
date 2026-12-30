/**
 * The game's teaching content, in two languages. The data lives in `content.ar.ts` and
 * `content.en.ts` (same ids, same shape); this module owns the types, the shared numbers and
 * picks the bundle for the language the player chose. The language is read once at load and
 * a language change reloads the page, so these exports never need to change mid-run.
 */
import type { Locale, ThemeId } from '../engine/save'
import { readStoredLocale } from '../engine/save'
import * as AR from './content.ar'
import * as EN from './content.en'

export type Option = { text: string; correct: boolean; feedback: string }
export type Decision = { id: string; title: string; setup: string; question: string; options: Option[]; tip: string }
export type Question = { q: string; options: Option[] }

export type IslandSpec = {
  id: string
  name: string
  topic: string
  emoji: string
  /** Identity colour: ground and landmarks */
  color: string
  accent: string
  ground: string
  blurb: string
  /** Island position in the world */
  x: number
  z: number
  top: number
  r: number
  decisions: Decision[]
  quiz: Question[]
  /** One harder question, offered after a perfect quiz. */
  bonus: Question
  summary: string
}

export type Badge = { id: string; name: string; desc: string; emoji: string }

export type Boss = {
  name: string
  title: string
  intro: string
  taunt: string
  finale: string
  letters: { text: string; fake: boolean; lesson: string }[]
  quiz: Question[]
}

export type ThemeNames = Record<ThemeId, { name: string; desc: string }>

export type ChallengeMessage = { text: string; fake: boolean; lesson: string }

export type ContentBundle = {
  ISLANDS: IslandSpec[]
  BOSS: Boss
  /** Haku's leftovers: a timed spot-the-fake round, unlocked once an island is finished. */
  CHALLENGE: ChallengeMessage[]
  BADGES: Badge[]
  GUIDE_TIPS: string[]
  OWL_TIPS: string[]
  NICKS: string[]
  THEME_NAMES: ThemeNames
}

export const SHIELDS_PER_ISLAND = 8
export const LETTERS_PER_ISLAND = 3
export const XP = {
  shield: 10,
  letter: 30,
  decisionCorrect: 40,
  quizCorrect: 60,
  quizSpeed: 40,
  island: 150,
  boss: 500,
} as const

/** Seconds to judge each message in Haku's challenge round. */
export const CHALLENGE_SECONDS = 5
/** XP for the bonus question after a perfect quiz (once per island). */
export const BONUS_XP = 100
/** Correct messages needed for the challenge badge. */
export const CHALLENGE_TARGET = 10

/** Level at which the owl رفيق leaves the hub perch and flies beside the hero. */
export const OWL_JOIN_LEVEL = 5

export const CONTENT: Record<Locale, ContentBundle> = { ar: AR, en: EN }

export function contentFor(locale: Locale): ContentBundle {
  return CONTENT[locale] ?? CONTENT.ar
}

const current = contentFor(readStoredLocale())

export const ISLANDS = current.ISLANDS
export const BOSS = current.BOSS
export const CHALLENGE = current.CHALLENGE
export const BADGES = current.BADGES
export const GUIDE_TIPS = current.GUIDE_TIPS
export const OWL_TIPS = current.OWL_TIPS
export const NICKS = current.NICKS
export const THEME_NAMES = current.THEME_NAMES
