/**
 * All gameplay tuning in one place. Change numbers here before touching game code; tests read
 * the same values so rule changes stay covered.
 */
export const DEFAULT_CONFIG = {
  run: {
    /** Falling below this height respawns at the last safe spot (no penalty: kids game). */
    killY: -18,
    /** Interaction reach for stations, in metres. */
    reach: 2.8,
  },
  player: {
    radius: 0.42,
    halfHeight: 0.5,
    walkSpeed: 6.5,
    sprintSpeed: 10,
    acceleration: 60,
    airControl: 0.5,
    jumpSpeed: 10.5,
    gravity: -30,
    /** Extra gravity when the jump button is released early, for variable jump height. */
    lowJumpGravity: -58,
    maxFall: -40,
    coyoteTime: 0.14,
    jumpBuffer: 0.14,
    dashSpeed: 20,
    dashTime: 0.16,
    dashCooldown: 0.9,
    turnSpeed: 14,
  },
  camera: {
    distance: 7,
    height: 2.4,
    minPitch: -0.3,
    maxPitch: 1.1,
    follow: 10,
    fov: 60,
  },
} as const

// Gameplay always reads active values here. Source defaults remain immutable for
// Tweak Reset and Save restore the source defaults; Apply never writes source or local storage.
type MutableConfig<T> = { -readonly [K in keyof T]: T[K] extends number ? number : T[K] extends object ? MutableConfig<T[K]> : T[K] }
export const CONFIG: MutableConfig<typeof DEFAULT_CONFIG> = structuredClone(DEFAULT_CONFIG)
