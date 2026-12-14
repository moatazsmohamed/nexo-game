/** Saved IDs are stable across languages, worlds and visual updates. */
export const HERO_IDS = ['boy', 'girl', 'farida', 'younes', 'salma'] as const
export type Hero = typeof HERO_IDS[number]

export function isHero(value: unknown): value is Hero {
  return typeof value === 'string' && HERO_IDS.some(id => id === value)
}
