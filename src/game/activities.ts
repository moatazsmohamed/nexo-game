/**
 * Optional hub activities. They sit apart from the islands: finishing one is saved in its own
 * list and never changes stars, XP, badges or island progress. Text lives in the i18n files
 * (`lantern.*`), this module holds the structure so it can be tested without a browser.
 */
export type ActivityId = 'lantern' | 'post'

export const ACTIVITIES: { id: ActivityId; emoji: string }[] = [
  { id: 'lantern', emoji: '🏮' },
  { id: 'post', emoji: '📮' },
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
// Paper Post: three imaginary cards, each gets a stamp that says who may see it. Nothing is sent.

export type Audience = 'me' | 'team' | 'all'
export const AUDIENCES: Audience[] = ['me', 'team', 'all']

/** The right audience for each card, in order. Text keys are `post.card<N>` and `post.card<N>.why.<audience>`. */
export const POST_CARDS: { correct: Audience }[] = [{ correct: 'me' }, { correct: 'team' }, { correct: 'all' }]

/** What the player sees at a Paper Post step. Steps: intro, c<N>, ok<N>, w<N>:<audience>, end. */
export type PostView =
  | { kind: 'intro' }
  | { kind: 'card'; n: number }
  | { kind: 'good'; n: number; last: boolean }
  | { kind: 'wrong'; n: number; audience: Audience }
  | { kind: 'end' }

export function postView(node: string): PostView | null {
  if (node === 'start' || node === 'intro') return { kind: 'intro' }
  if (node === 'end') return { kind: 'end' }
  const m = /^(c|ok|w)(\d+)(?::(me|team|all))?$/.exec(node)
  if (!m) return null
  const n = Number(m[2])
  if (n >= POST_CARDS.length) return null
  if (m[1] === 'c') return { kind: 'card', n }
  if (m[1] === 'ok') return { kind: 'good', n, last: n === POST_CARDS.length - 1 }
  if (!m[3] || m[3] === POST_CARDS[n].correct) return null
  return { kind: 'wrong', n, audience: m[3] as Audience }
}

/** The step after stamping card `n` with `audience`: the next one when right, an explanation when wrong. */
export function postAnswer(n: number, audience: Audience): string {
  return POST_CARDS[n].correct === audience ? `ok${n}` : `w${n}:${audience}`
}

export function postKeys(): string[] {
  const keys = ['post.intro', 'post.start', 'post.end', 'post.end.lesson', 'post.again', 'post.next', 'post.finish', 'post.retry', 'post.right', 'post.stamp']
  for (const a of AUDIENCES) keys.push(`post.aud.${a}`)
  POST_CARDS.forEach((c, n) => {
    keys.push(`post.card${n}`)
    for (const a of AUDIENCES) if (a !== c.correct) keys.push(`post.card${n}.why.${a}`)
  })
  return keys
}
