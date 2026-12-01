/**
 * Optional hub activities. They sit apart from the islands: finishing one is saved in its own
 * list and never changes stars, XP, badges or island progress. Text lives in the i18n files
 * (`lantern.*`), this module holds the structure so it can be tested without a browser.
 */
export type ActivityId = 'lantern'

export const ACTIVITIES: { id: ActivityId; emoji: string }[] = [{ id: 'lantern', emoji: '🏮' }]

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
