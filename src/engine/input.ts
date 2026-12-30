import { DEFAULT_KEYS, parseBindings, type KeyBindings } from './key-bindings'
/**
 * Unified input: keyboard + mouse (pointer lock), gamepad and touch all feed one action state.
 * Gameplay reads `move`, `look` and `pressed()/held()`; it never checks raw keys.
 *
 * Call `endFrame()` once per rendered frame after gameplay consumed edge-triggered presses.
 */
export type Action = 'jump' | 'sprint' | 'dash' | 'pause' | 'confirm' | 'back' | 'interact'
export type InputMethod = 'keyboard' | 'gamepad' | 'touch'
export type PadRecovery = 'lost' | 'ready'

const actionKeys = (b: KeyBindings): Record<Action, string[]> => ({
  jump: [b.jump],
  sprint: [b.sprint, 'ShiftRight'],
  dash: [b.dash, 'KeyJ'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'NumpadEnter'],
  // Menus handle Escape/Backspace themselves via DOM keydown; `back` is the gamepad B button.
  back: [],
  interact: [b.interact],
})
const moveKeys = (b: KeyBindings) => ({ up: [b.up, 'ArrowUp'], down: [b.down, 'ArrowDown'], left: [b.left, 'ArrowLeft'], right: [b.right, 'ArrowRight'] })
// Standard gamepad mapping: A=0, B=1, X=2, Y=3, LB=4, RB=5, RT=7, Start=9, L3=10.
const PAD_BINDINGS: Record<Action, number[]> = { jump: [0], sprint: [4, 10], dash: [2, 5, 7], pause: [9], confirm: [0], back: [1], interact: [3] }

export class Input {
  /** Movement intent in [-1, 1]: x = strafe right, y = forward. */
  readonly move = { x: 0, y: 0 }
  /** Camera look delta accumulated since the last `endFrame()` (radians-ish units, pre-sensitivity). */
  readonly look = { x: 0, y: 0 }
  method: InputMethod = 'keyboard'
  /** Multiplies look deltas; settings screen writes it. */
  sensitivity = 1
  invertY = false

  private binding: KeyBindings = { ...DEFAULT_KEYS }
  private actions = actionKeys(this.binding)
  private movement = moveKeys(this.binding)
  private keys = new Set<string>()
  private held_ = new Set<Action>()
  private pressed_ = new Set<Action>()
  private touchMove = { x: 0, y: 0 }
  private touchButtons = new Set<Action>()
  private padPrev: boolean[] = []
  private padIndex = -1
  private padId = ''
  private padRecovery = false
  private notifyRecovery = false
  onPadRecovery?: (state: PadRecovery) => void
  onPointerUnavailable?: () => void
  private listeners: Array<() => void> = []

  constructor(private readonly canvas: HTMLCanvasElement) {
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts)
      this.listeners.push(() => target.removeEventListener(type, fn as EventListener, opts))
    }
    on(window, 'keydown', e => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
      const typing = (e.target as HTMLElement | null)?.matches?.('input, textarea, select, [contenteditable="true"]')
      if (typing) return
      this.method = 'keyboard'
      // Menu controls must receive their native Space/Enter/arrow behaviour. Only the
      // pause shortcut on the pause screen still belongs to the game's frame loop.
      const screen = document.getElementById?.('ui')?.dataset.activeScreen
      if (screen && screen !== 'hud' && screen !== 'boot') {
        if (screen === 'pause' && this.actions.pause.includes(e.code)) this.pressed_.add('pause')
        return
      }
      this.keys.add(e.code)
      for (const [action, codes] of Object.entries(this.actions) as [Action, string[]][]) {
        if (codes.includes(e.code)) this.pressed_.add(action)
      }
      // Keep the page from scrolling, but never block typing in text fields (leaderboard name).
      if (!typing && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault()
    })
    on(window, 'keyup', e => this.keys.delete(e.code))
    on(window, 'blur', () => this.reset())
    on(window, 'gamepaddisconnected', e => {
      if (e.gamepad.index === this.padIndex) this.losePad()
    })
    on(window, 'mousedown', e => {
      // Left click dashes while the mouse is captured for camera look.
      if (document.pointerLockElement === canvas && e.button === 0) this.pressed_.add('dash')
    })
    on(window, 'mousemove', e => {
      if (document.pointerLockElement !== canvas) return
      this.look.x += e.movementX * 0.0022
      this.look.y += e.movementY * 0.0022
    })
  }

  setBindings(raw: unknown): void {
    const next = parseBindings(raw)
    if (Object.keys(next).every(key => next[key as keyof KeyBindings] === this.binding[key as keyof KeyBindings])) return
    this.binding = next
    this.actions = actionKeys(next)
    this.movement = moveKeys(next)
    this.reset()
  }

  /** Request pointer lock for mouse look (must be called from a user gesture). */
  lockPointer(): void {
    if (this.method === 'keyboard' && document.pointerLockElement !== this.canvas) {
      try {
        if (!this.canvas.requestPointerLock) return this.onPointerUnavailable?.()
        const result = this.canvas.requestPointerLock()
        result?.catch?.(() => this.onPointerUnavailable?.())
      } catch { this.onPointerUnavailable?.() }
    }
  }

  unlockPointer(): void {
    if (document.pointerLockElement) document.exitPointerLock()
  }

  /** Touch controls feed these from the on-screen joystick and buttons. */
  setTouchMove(x: number, y: number): void {
    this.method = 'touch'
    this.touchMove.x = x
    this.touchMove.y = y
  }

  addTouchLook(dx: number, dy: number): void {
    this.method = 'touch'
    this.look.x += dx * 0.006
    this.look.y += dy * 0.006
  }

  setTouchButton(action: Action, down: boolean): void {
    this.method = 'touch'
    if (down && !this.touchButtons.has(action)) this.pressed_.add(action)
    if (down) this.touchButtons.add(action)
    else this.touchButtons.delete(action)
  }

  cancelTouchButton(action: Action): void {
    this.touchButtons.delete(action)
    this.held_.delete(action)
    this.pressed_.delete(action)
  }

  /** Cancel all touch intent on rotation, lost capture, menus or app backgrounding. */
  resetTouch(): void {
    for (const action of this.touchButtons) {
      this.held_.delete(action)
      this.pressed_.delete(action)
    }
    this.touchButtons.clear()
    this.touchMove.x = this.touchMove.y = 0
    this.move.x = this.move.y = 0
    this.look.x = this.look.y = 0
  }

  /** Keep the chosen input method, but never carry an old press into a resumed game. */
  reset(): void {
    this.resetTouch()
    this.keys.clear()
    this.held_.clear()
    this.pressed_.clear()
    // Blurring, pausing or rescuing can interrupt a still-connected controller.
    // Require a neutral sample before admitting its held sticks or buttons again.
    if (this.padIndex >= 0) this.padRecovery = true
  }

  private resetPad(): void {
    this.padPrev = []
    this.padIndex = -1
    this.padId = ''
  }

  private losePad(): void {
    if (this.padIndex < 0) return
    const wasActive = this.method === 'gamepad'
    this.resetPad()
    this.padRecovery = true
    this.notifyRecovery ||= wasActive
    if (wasActive) {
      this.reset()
      this.method = 'keyboard'
      this.onPadRecovery?.('lost')
    }
  }

  /** Sample once per rendered frame; elapsed time scales continuous stick look only. */
  update(frameSeconds = 1 / 60): void {
    const k = (codes: string[]) => codes.some(code => this.keys.has(code))
    let x = (k(this.movement.right) ? 1 : 0) - (k(this.movement.left) ? 1 : 0)
    let y = (k(this.movement.up) ? 1 : 0) - (k(this.movement.down) ? 1 : 0)
    this.held_.clear()
    for (const [action, codes] of Object.entries(this.actions) as [Action, string[]][]) {
      if (k(codes)) this.held_.add(action)
    }
    for (const action of this.touchButtons) this.held_.add(action)
    if (this.touchMove.x !== 0 || this.touchMove.y !== 0) {
      x = this.touchMove.x
      y = this.touchMove.y
    }
    const pad = navigator.getGamepads?.().find(p => p && p.connected)
    if (this.padIndex >= 0 && (!pad || pad.index !== this.padIndex || pad.id !== this.padId)) {
      const wasActive = this.method === 'gamepad'
      this.losePad()
      if (wasActive) x = y = 0
    }
    if (pad) {
      if (pad.index !== this.padIndex || pad.id !== this.padId) this.padPrev = []
      this.padIndex = pad.index
      this.padId = pad.id
      const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v)
      const lx = dead(pad.axes[0] ?? 0)
      const ly = dead(pad.axes[1] ?? 0)
      const rx = dead(pad.axes[2] ?? 0)
      const ry = dead(pad.axes[3] ?? 0)
      const padActive = lx !== 0 || ly !== 0 || rx !== 0 || ry !== 0 || pad.buttons.some(b => b.pressed)
      // Reconnection/replacement must first see a neutral controller. A held A,
      // Start, D-pad or deflected stick is never interpreted as a fresh action.
      if (this.padRecovery) {
        if (!padActive) {
          this.padRecovery = false
          this.padPrev = pad.buttons.map(b => b.pressed)
          if (this.notifyRecovery) this.onPadRecovery?.('ready')
          this.notifyRecovery = false
        }
        const len = Math.hypot(x, y)
        this.move.x = len > 1 ? x / len : x
        this.move.y = len > 1 ? y / len : y
        return
      }
      if (padActive) this.method = 'gamepad'
      const dx = (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0)
      const dy = (pad.buttons[12]?.pressed ? 1 : 0) - (pad.buttons[13]?.pressed ? 1 : 0)
      if (lx !== 0 || ly !== 0 || dx !== 0 || dy !== 0) {
        x = dx || lx
        y = dy || -ly
      }
      // Preserve the 60 Hz turn rate at every render frequency.
      this.look.x += rx * 2.7 * frameSeconds
      this.look.y += ry * 2.7 * frameSeconds
      for (const [action, buttons] of Object.entries(PAD_BINDINGS) as [Action, number[]][]) {
        if (buttons.some(i => pad.buttons[i]?.pressed)) this.held_.add(action)
        // Alternate bindings are independent physical presses, even when another is held.
        if (buttons.some(i => pad.buttons[i]?.pressed && !this.padPrev[i])) this.pressed_.add(action)
      }
      this.padPrev = pad.buttons.map(b => b.pressed)
    }
    const len = Math.hypot(x, y)
    this.move.x = len > 1 ? x / len : x
    this.move.y = len > 1 ? y / len : y
  }

  held(action: Action): boolean {
    return this.held_.has(action)
  }

  /** True once per physical press. */
  pressed(action: Action): boolean {
    return this.pressed_.has(action)
  }

  /**
   * Read and clear a press. Use this inside fixed simulation steps: several steps can run in one
   * rendered frame, and a press must trigger exactly one jump/confirm.
   */
  consume(action: Action): boolean {
    return this.pressed_.delete(action)
  }

  /** Consume the look delta with sensitivity/invert applied. */
  takeLook(): { x: number; y: number } {
    const out = { x: this.look.x * this.sensitivity, y: this.look.y * this.sensitivity * (this.invertY ? -1 : 1) }
    this.look.x = 0
    this.look.y = 0
    return out
  }

  endFrame(): void {
    this.pressed_.clear()
  }

  dispose(): void {
    for (const off of this.listeners) off()
    this.listeners = []
  }
}
