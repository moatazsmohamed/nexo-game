/**
 * Optional hub activities. They sit apart from the islands: finishing one is saved in its own
 * list and never changes stars, XP, badges or island progress. Text lives in the i18n files
 * (`lantern.*`), this module holds the structure so it can be tested without a browser.
 */
export type ActivityId = 'lantern' | CardActivityId

export const ACTIVITIES: { id: ActivityId; emoji: string }[] = [
  { id: 'lantern', emoji: '🏮' },
  { id: 'post', emoji: '📮' },
  { id: 'signal', emoji: '📡' },
  { id: 'robot', emoji: '🤖' },
  { id: 'dolphin', emoji: '🐬' },
]

export type LanternNode = {
  /** i18n key of the story text or the ending. */
  text: string
  /** Choices: i18n key of the label and the node it leads to. Empty on an ending. */
  choices: { label: string; to: string }[]
  /** i18n key of the lesson shown with an ending. */
  lesson?: string
}

/** Sami got hurtful messages in the team chat. Two caring choices, two different endings. */
export const LANTERN: Record<string, LanternNode> = {
  start: {
    text: 'lantern.start',
    choices: [
      { label: 'lantern.start.check', to: 'check' },
      { label: 'lantern.start.adult', to: 'adult' },
    ],
  },
  check: { text: 'lantern.check', choices: [], lesson: 'lantern.check.lesson' },
  adult: { text: 'lantern.adult', choices: [], lesson: 'lantern.adult.lesson' },
}

export function lanternKeys(): string[] {
  const keys: string[] = []
  for (const n of Object.values(LANTERN)) {
    keys.push(n.text)
    if (n.lesson) keys.push(n.lesson)
    for (const c of n.choices) keys.push(c.label)
  }
  return keys
}

export function isEnding(node: string): boolean {
  return (LANTERN[node]?.choices.length ?? 0) === 0
}

/** The other ending, for "try the other path" (null when `node` is not an ending). */
export function otherEnding(node: string): string | null {
  const ends = Object.keys(LANTERN).filter(isEnding)
  if (!ends.includes(node)) return null
  return ends.find(e => e !== node) ?? null
}

// ---------------------------------------------------------------------------------------------
// Card activities (Paper Post, Signal Station): a few imaginary cards, one choice each. A wrong
// choice gets a short explanation and a retry. Nothing is ever sent anywhere.

export type CardActivityId = 'post' | 'signal' | 'robot' | 'dolphin'

export type CardSpec = {
  /** i18n prefix of every text of this activity (`<prefix>.card0`, `<prefix>.intro`, ...). */
  prefix: CardActivityId
  /** i18n prefix of the option labels: `<optKey>.<option>`. */
  optKey: string
  options: string[]
  /** The right option for each card, in order. */
  cards: string[]
}

export const CARD_ACTIVITIES: Record<CardActivityId, CardSpec> = {
  post: { prefix: 'post', optKey: 'post.aud', options: ['me', 'team', 'all'], cards: ['me', 'team', 'all'] },
  robot: { prefix: 'robot', optKey: 'robot.opt', options: ['answer', 'skip', 'adult'], cards: ['answer', 'skip', 'adult'] },
  dolphin: { prefix: 'dolphin', optKey: 'dolphin.opt', options: ['answer', 'skip', 'adult'], cards: ['answer', 'skip', 'adult'] },
  signal: { prefix: 'signal', optKey: 'signal.opt', options: ['reply', 'block', 'adult'], cards: ['reply', 'block', 'adult'] },
}

export function isCardActivity(id: string): id is CardActivityId {
  return id in CARD_ACTIVITIES
}

/** What the player sees at a step. Steps: intro, c<N>, ok<N>, w<N>:<option>, end. */
export type CardView =
  | { kind: 'intro' }
  | { kind: 'card'; n: number }
  | { kind: 'good'; n: number; last: boolean }
  | { kind: 'wrong'; n: number; option: string }
  | { kind: 'end' }

export function cardView(id: CardActivityId, node: string): CardView | null {
  const spec = CARD_ACTIVITIES[id]
  if (node === 'start' || node === 'intro') return { kind: 'intro' }
  if (node === 'end') return { kind: 'end' }
  const m = /^(c|ok|w)(\d+)(?::(\w+))?$/.exec(node)
  if (!m) return null
  const n = Number(m[2])
  if (n >= spec.cards.length) return null
  if (m[1] === 'c') return { kind: 'card', n }
  if (m[1] === 'ok') return { kind: 'good', n, last: n === spec.cards.length - 1 }
  if (!m[3] || !spec.options.includes(m[3]) || m[3] === spec.cards[n]) return null
  return { kind: 'wrong', n, option: m[3] }
}

/** The step after choosing `option` on card `n`: the next one when right, an explanation when wrong. */
export function cardAnswer(id: CardActivityId, n: number, option: string): string {
  return CARD_ACTIVITIES[id].cards[n] === option ? `ok${n}` : `w${n}:${option}`
}

export function cardKeys(id: CardActivityId): string[] {
  const spec = CARD_ACTIVITIES[id]
  const p = spec.prefix
  const keys = ['title', 'intro', 'start', 'end', 'end.lesson', 'again', 'next', 'finish', 'retry', 'right', 'stamp', 'saved', 'done'].map(k => `${p}.${k}`)
  for (const o of spec.options) keys.push(`${spec.optKey}.${o}`)
  spec.cards.forEach((right, n) => {
    keys.push(`${p}.card${n}`)
    for (const o of spec.options) if (o !== right) keys.push(`${p}.card${n}.why.${o}`)
  })
  return keys
}
