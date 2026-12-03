/**
 * Three short emotes the child can trigger at any time: a wave, a cheer and a spin. They are pure
 * numbers applied to the shared rig joints in player.ts, so every hero, every island outfit and
 * every accessory moves with them. Nothing flashes and nothing loops: each one plays once.
 */
export type EmoteId = 'wave' | 'cheer' | 'spin'

export const EMOTE_IDS: readonly EmoteId[] = ['wave', 'cheer', 'spin']
/** How long each emote lasts, in seconds. */
export const EMOTE_SECONDS: Record<EmoteId, number> = { wave: 1.8, cheer: 1.4, spin: 1.1 }

export function isEmoteId(value: unknown): value is EmoteId {
  return typeof value === 'string' && (EMOTE_IDS as readonly string[]).includes(value)
}

export type EmotePose = {
  /** Upper-arm rotation for the left and right arm (negative lifts the arm forward). */
  armX: [number, number]
  /** Upper-arm swing out to the side, so a raised arm clears the head instead of crossing the face. */
  armZ: [number, number]
  /** Lean of the whole body, in radians. */
  lean: number
  /** Extra yaw added to the hero's facing, so a spin returns exactly where it started. */
  spin: number
  /** Head tilt, in radians. */
  head: number
}

/**
 * The pose at `elapsed` seconds into the emote. Reduced motion keeps the arms moving but removes
 * the spin and halves the swing, so nothing turns the whole screen.
 */
export function emotePose(id: EmoteId, elapsed: number, reducedMotion = false): EmotePose {
  const t = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0
  const swing = reducedMotion ? 0.5 : 1
  if (id === 'wave') {
    return { armX: [0.1, -0.55 * swing], armZ: [0, (2 + Math.sin(t * 9) * 0.2) * swing], lean: 0.04 * swing, spin: 0, head: 0.06 * swing }
  }
  if (id === 'cheer') {
    const bounce = Math.sin(t * 7)
    return { armX: [-0.35 * swing, -0.35 * swing], armZ: [(2.6 + bounce * 0.12) * swing, -(2.6 + bounce * 0.12) * swing], lean: 0, spin: 0, head: -0.05 * swing }
  }
  const turn = Math.min(1, t / EMOTE_SECONDS.spin)
  return { armX: [-0.5 * swing, -0.5 * swing], armZ: [1.35 * swing, -1.35 * swing], lean: 0, spin: reducedMotion ? 0 : turn * Math.PI * 2, head: 0 }
}
