/**
 * Frame-time governor: keeps the game playable on weak phones by watching how long frames
 * actually take and stepping quality down (and back up) instead of trusting the first guess
 * forever. Pure logic, no DOM and no three.js, so it is unit tested.
 */
export type QualityStep = 'down' | 'up' | null

export type GovernorOptions = {
  /** A 1-second window slower than this (ms per frame) counts as slow. ~24 fps: 30 fps is fine. */
  slowMs: number
  /** A 1-second window faster than this counts as comfortable. ~57 fps. */
  fastMs: number
  /** Seconds of sustained slow frames before stepping down. */
  downAfter: number
  /** Seconds of sustained comfortable frames before stepping back up. */
  upAfter: number
  /** Ignore this many seconds at the start (shader compile, first frames). */
  warmup: number
}

export const DEFAULT_GOVERNOR: GovernorOptions = { slowMs: 42, fastMs: 17.5, downAfter: 3, upAfter: 10, warmup: 2.5 }

/**
 * Feed it one `frameSeconds` per rendered frame; it returns `'down'` or `'up'` at most once per
 * window. Callers decide what a step means (preset, resolution scale) and stop when they run out
 * of room. `enabled` is a hard switch: while false the governor forgets everything.
 */
export class QualityGovernor {
  private windowTime = 0
  private frames = 0
  private slowFor = 0
  private fastFor = 0
  private elapsed = 0
  private cooldown = 0

  constructor(private readonly opts: GovernorOptions = DEFAULT_GOVERNOR) {}

  /** True once the warm-up window has passed, so callers can skip the first seconds. */
  get ready(): boolean {
    return this.elapsed >= this.opts.warmup
  }

  reset(): void {
    this.windowTime = 0
    this.frames = 0
    this.slowFor = 0
    this.fastFor = 0
    this.elapsed = 0
    this.cooldown = 0
  }

  sample(frameSeconds: number): QualityStep {
    // A tab that was hidden or a device that stalled reports a huge frame; ignore it.
    if (!Number.isFinite(frameSeconds) || frameSeconds <= 0 || frameSeconds > 0.5) return null
    const dt = frameSeconds
    this.elapsed += dt
    if (this.elapsed < this.opts.warmup) return null
    if (this.cooldown > 0) {
      this.cooldown -= dt
      return null
    }
    this.windowTime += dt
    this.frames += 1
    if (this.windowTime < 1) return null
    const avgMs = (this.windowTime / this.frames) * 1000
    this.windowTime = 0
    this.frames = 0

    if (avgMs > this.opts.slowMs) {
      this.slowFor += 1
      this.fastFor = 0
    } else if (avgMs < this.opts.fastMs) {
      this.fastFor += 1
      this.slowFor = 0
    } else {
      // Comfortable middle ground: keep the current setting, do not accumulate either way.
      this.slowFor = Math.max(0, this.slowFor - 1)
      this.fastFor = 0
    }
    if (this.slowFor >= this.opts.downAfter) {
      this.slowFor = 0
      this.cooldown = 2
      return 'down'
    }
    if (this.fastFor >= this.opts.upAfter) {
      this.fastFor = 0
      this.cooldown = 4
      return 'up'
    }
    return null
  }
}
