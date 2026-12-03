import { afterEach, describe, expect, it, vi } from 'vitest'
import { ISLANDS, type Option } from '../src/game/content'
import { Ui } from '../src/ui/ui'

afterEach(() => vi.unstubAllGlobals())
describe('menu confirmation', () => {
  it('confirms the new focus when direction and confirm arrive together', () => {
    const previous = { click: vi.fn() }
    const next = { click: vi.fn() }
    const document = { activeElement: previous }
    vi.stubGlobal('document', document)
    const ui = Object.assign(Object.create(Ui.prototype), {
      screen: 'settings', lastMethod: 'gamepad', navRepeat: 0,
      input: { method: 'gamepad', move: { x: 0, y: -1 }, consume: (action: string) => action === 'confirm' },
      moveFocus: () => { document.activeElement = next },
    }) as Ui
    ui.frame(1 / 60)
    expect(previous.click).not.toHaveBeenCalled()
    expect(next.click).toHaveBeenCalledOnce()
  })
})

it('varies decision choices by visit but preserves order for feedback and retry', () => {
  const flow = { kind: 'decision', island: 0, order: [1], at: 0, seed: 0, answered: false, review: false }
  const ui = Object.assign(Object.create(Ui.prototype), { flow }) as { currentOptions(): Option[] }
  const source = ISLANDS[0].decisions[1].options.slice()
  const positions = new Set<number>()
  for (let seed = 0; seed < 32; seed++) {
    Object.assign(flow, { seed, answered: false })
    const choices = ui.currentOptions()
    expect(new Set(choices)).toEqual(new Set(source))
    positions.add(choices.findIndex(o => o.correct))
    flow.answered = true
    expect(ui.currentOptions()).toEqual(choices)
    flow.answered = false
    expect(ui.currentOptions()).toEqual(choices)
  }
  expect(positions.size).toBe(source.length)
  expect(ISLANDS[0].decisions[1].options).toEqual(source)
})
