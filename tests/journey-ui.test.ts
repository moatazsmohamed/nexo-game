import { beforeEach, describe, expect, it } from 'vitest'
import { Ui } from '../src/ui/ui'
import { ISLANDS } from '../src/game/content'
import type { JourneyHud } from '../src/game/navigation'

class ElementStub {
  classes = new Set<string>()
  attrs = new Map<string, string>()
  properties = new Map<string, string>()
  textContent = ''
  dataset: Record<string, string> = {}
  style = {
    transform: '',
    setProperty: (key: string, value: string) => { this.properties.set(key, value) },
    removeProperty: (key: string) => { this.properties.delete(key) },
  }
  classList = {
    add: (...names: string[]) => names.forEach(name => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach(name => this.classes.delete(name)),
    toggle: (name: string, on: boolean) => on ? this.classes.add(name) : this.classes.delete(name),
  }
  setAttribute(key: string, value: string): void { this.attrs.set(key, value) }
  removeAttribute(key: string): void { this.attrs.delete(key) }
}

let state: any
let elements: Record<string, ElementStub>
let slots: Record<string, string>
const status = (patch: Partial<JourneyHud> = {}): JourneyHud => ({ island: 0, decisions: 2, decisionTotal: 4, quizBest: -1, quizTotal: 5, dashReady: 1, trackedIsland: null, ...patch })

beforeEach(() => {
  elements = Object.fromEntries(['.journey-card', '.hud-dash-meter', '.touch-dash', '.touch-dash-state', '.hud-dash-meter-fill'].map(selector => [selector, new ElementStub()]))
  slots = {}
  state = Object.assign(Object.create(Ui.prototype), {
    trackedIndex: null,
    progress: { unlocked: (index: number) => index === 0 },
    i18n: { n: (value: number) => String(value) },
    t: (key: string, values: Record<string, string> = {}) => `${key}:${Object.values(values).join('/')}`,
    q: (selector: string) => elements[selector],
    set: (key: string, value: string) => { slots[key] = value },
  })
})

describe('journey UI', () => {
  it('shows automatic current-island progress without manual map tracking', () => {
    state.updateJourneyHud(status())
    expect(elements['.journey-card'].classes.has('is-hidden')).toBe(false)
    expect(slots['journey-target']).toContain(ISLANDS[0].name)
    expect(slots['journey-decisions']).toBe('journey.decisions:2/4')
    expect(slots['journey-quiz']).toBe('journey.quizNotYet:')
    expect(state.trackedIndex).toBe(null)
  })

  it('counts a completed zero-score quiz as done and hides the card during boss/hub guidance', () => {
    state.updateJourneyHud(status({ quizBest: 0, trackedIsland: 0 }))
    expect(slots['journey-quiz']).toBe('journey.quizDone:')
    expect(state.trackedIndex).toBe(0)
    state.updateJourneyHud(status({ island: -1, trackedIsland: 0 }))
    expect(elements['.journey-card'].classes.has('is-hidden')).toBe(true)
    expect(state.trackedIndex).toBe(0)
  })

  it('renders a bounded cooldown without disabling touch input or depending only on colour', () => {
    state.updateJourneyHud(status({ dashReady: 0.25 }))
    expect(elements['.hud-dash-meter-fill'].style.transform).toBe('scaleX(0.25)')
    expect(elements['.touch-dash'].dataset.state).toBe('recharging')
    expect(elements['.touch-dash-state'].textContent).toBe('journey.dashRecharging:')
    expect(elements['.touch-dash'].attrs.has('disabled')).toBe(false)
    state.updateJourneyHud(status({ dashReady: 4 }))
    expect(elements['.touch-dash'].dataset.state).toBe('ready')
    state.updateJourneyHud(status({ dashReady: NaN, trackedIsland: 7 }))
    expect(elements['.hud-dash-meter-fill'].style.transform).toBe('scaleX(0)')
    expect(state.trackedIndex).toBe(null)
  })

  it('hides only the added metadata for legacy HUD calls while keeping the original dash control', () => {
    state.updateJourneyHud(status({ dashReady: 0.5 }))
    state.updateJourneyHud(undefined)
    expect(elements['.journey-card'].classes.has('is-hidden')).toBe(true)
    expect(elements['.hud-dash-meter'].classes.has('is-hidden')).toBe(true)
    expect(elements['.touch-dash'].classes.has('is-hidden')).toBe(false)
    expect(elements['.touch-dash-state'].textContent).toBe('')
  })
})
