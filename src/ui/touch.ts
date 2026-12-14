import type { Action, Input } from '../engine/input'

/** Floating left stick, right drag-to-look and independent multi-touch action buttons. */
export class TouchControls {
  private stickId: number | null = null
  private lookId: number | null = null
  private origin = { x: 0, y: 0 }
  private last = { x: 0, y: 0 }
  private readonly stick: HTMLElement
  private readonly knob: HTMLElement
  private readonly buttons = new Map<HTMLElement, { id: number; action: Action }>()
  private readonly canvas: HTMLCanvasElement

  constructor(root: HTMLElement, private readonly input: Input, private readonly active: () => boolean) {
    const layer = root.querySelector<HTMLElement>('.touch')!
    this.stick = layer.querySelector('.touch-stick')!
    this.knob = this.stick.querySelector('i')!
    this.canvas = document.querySelector<HTMLCanvasElement>('#game')!
    const enable = () => {
      document.body.classList.add('has-touch')
      this.input.method = 'touch'
    }
    if (matchMedia('(pointer: coarse)').matches) enable()
    window.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') enable()
    }, { capture: true })

    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch' || !this.active()) return
      if (e.clientX < window.innerWidth * 0.45 && this.stickId === null) {
        this.stickId = e.pointerId
        this.origin = { x: e.clientX, y: e.clientY }
        this.stick.style.left = `${e.clientX}px`
        this.stick.style.top = `${e.clientY}px`
        this.stick.style.bottom = 'auto'
        this.stick.classList.add('is-active')
      } else if (this.lookId === null) {
        this.lookId = e.pointerId
        this.last = { x: e.clientX, y: e.clientY }
      } else return
      e.preventDefault()
      this.canvas.setPointerCapture(e.pointerId)
    })
    window.addEventListener('pointermove', e => {
      if (!this.active()) return this.reset()
      if (e.pointerId === this.stickId) {
        const radius = Math.min(56, this.stick.clientWidth * 0.43)
        let dx = e.clientX - this.origin.x
        let dy = e.clientY - this.origin.y
        const len = Math.hypot(dx, dy)
        if (len > radius) { dx *= radius / len; dy *= radius / len }
        this.knob.style.transform = `translate(${dx}px, ${dy}px)`
        this.input.setTouchMove(len < radius * 0.08 ? 0 : dx / radius, len < radius * 0.08 ? 0 : -dy / radius)
      } else if (e.pointerId === this.lookId) {
        this.input.addTouchLook(e.clientX - this.last.x, e.clientY - this.last.y)
        this.last = { x: e.clientX, y: e.clientY }
      }
    })
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.stickId) {
        this.stickId = null
        this.restoreStick()
        this.input.setTouchMove(0, 0)
      }
      if (e.pointerId === this.lookId) this.lookId = null
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    this.canvas.addEventListener('lostpointercapture', end)

    for (const btn of layer.querySelectorAll<HTMLElement>('[data-touch]')) {
      const action = btn.dataset.touch as Action
      btn.addEventListener('pointerdown', e => {
        if (!this.active() || this.buttons.has(btn)) return
        e.preventDefault()
        btn.setPointerCapture(e.pointerId)
        this.buttons.set(btn, { id: e.pointerId, action })
        btn.classList.add('is-down')
        this.input.setTouchButton(action, true)
      })
      const up = (e: PointerEvent) => {
        const held = this.buttons.get(btn)
        if (!held || held.id !== e.pointerId) return
        this.buttons.delete(btn)
        btn.classList.remove('is-down')
        if (e.type === 'pointerup') this.input.setTouchButton(action, false)
        else this.input.cancelTouchButton(action)
      }
      btn.addEventListener('pointerup', up)
      btn.addEventListener('pointercancel', up)
      btn.addEventListener('lostpointercapture', up)
    }
    window.addEventListener('blur', () => this.reset())
    window.addEventListener('resize', () => this.reset())
    window.addEventListener('orientationchange', () => this.reset())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset() })
    new MutationObserver(() => {
      if (root.dataset.activeScreen !== 'hud') this.reset()
    }).observe(root, { attributes: true, attributeFilter: ['data-active-screen'] })
  }

  private restoreStick(): void {
    this.knob.style.transform = ''
    this.stick.classList.remove('is-active')
    this.stick.style.left = this.stick.style.top = this.stick.style.bottom = ''
  }

  reset(): void {
    const ids = [this.stickId, this.lookId]
    this.stickId = this.lookId = null
    for (const id of ids) {
      if (id !== null && this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id)
    }
    for (const [btn, held] of this.buttons) {
      btn.classList.remove('is-down')
      if (btn.hasPointerCapture(held.id)) btn.releasePointerCapture(held.id)
    }
    this.buttons.clear()
    this.restoreStick()
    this.input.resetTouch()
  }
}
