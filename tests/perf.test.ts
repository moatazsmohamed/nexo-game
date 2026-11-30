import { describe, expect, it, vi } from 'vitest'
import { QualityGovernor } from '../src/engine/perf'
import { QUALITY_PRESETS, Renderer, suggestQualityFrom } from '../src/engine/renderer'

/** Feed the governor `seconds` of frames at a fixed frame time and collect the steps it asks for. */
function run(g: QualityGovernor, seconds: number, frameMs: number): string[] {
  const steps: string[] = []
  const frames = Math.round((seconds * 1000) / frameMs)
  for (let i = 0; i < frames; i += 1) {
    const step = g.sample(frameMs / 1000)
    if (step) steps.push(step)
  }
  return steps
}

describe('quality governor', () => {
  it('ignores the warm-up window', () => {
    const g = new QualityGovernor()
    expect(run(g, 2, 40)).toEqual([])
  })

  it('steps down when frames stay slow', () => {
    const g = new QualityGovernor()
    expect(run(g, 10, 60)[0]).toBe('down')
  })

  it('steps up only after a long comfortable stretch', () => {
    const g = new QualityGovernor()
    expect(run(g, 8, 12)).toEqual([])
    expect(run(g, 12, 12)).toContain('up')
  })

  it('leaves a steady 30 fps device alone', () => {
    const g = new QualityGovernor()
    expect(run(g, 20, 33)).toEqual([])
  })

  it('keeps stepping down while frames stay terrible', () => {
    const g = new QualityGovernor()
    expect(run(g, 20, 70).filter(s => s === 'down').length).toBeGreaterThan(1)
  })

  it('ignores a stalled frame and a hidden-tab gap', () => {
    const g = new QualityGovernor()
    run(g, 3, 16)
    expect(g.sample(2)).toBe(null)
    expect(g.sample(0)).toBe(null)
    expect(g.sample(Number.NaN)).toBe(null)
  })
})

describe('first-run quality guess', () => {
  it('picks low for software renderers and weak devices', () => {
    expect(suggestQualityFrom({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' })).toBe('low')
    expect(suggestQualityFrom({ cores: 4, memoryGb: 4, coarsePointer: false })).toBe('low')
    expect(suggestQualityFrom({ cores: 8, memoryGb: 2 })).toBe('low')
    expect(suggestQualityFrom({ cores: 8, memoryGb: 6, coarsePointer: true, screenPixels: 3_000_000 })).toBe('low')
  })

  it('picks medium for ordinary phones and high only for strong desktops', () => {
    expect(suggestQualityFrom({ cores: 8, memoryGb: 6, coarsePointer: true, screenPixels: 1_500_000 })).toBe('medium')
    expect(suggestQualityFrom({ cores: 8, memoryGb: 8, coarsePointer: false, screenPixels: 2_073_600 })).toBe('high')
    expect(suggestQualityFrom({ cores: 16, memoryGb: 16, coarsePointer: false, screenPixels: 5_000_000 })).toBe('medium')
  })

  it('drops outlines and bloom on the low preset', () => {
    expect(QUALITY_PRESETS.low.outlines).toBe(false)
    expect(QUALITY_PRESETS.low.bloom).toBe(false)
    expect(QUALITY_PRESETS.low.shadows).toBe(false)
    expect(QUALITY_PRESETS.high.outlines).toBe(true)
  })
})

it('scales existing bloom targets along with the drawing buffer', () => {
  const gl = { setPixelRatio: vi.fn(), setSize: vi.fn() }
  const composer = { setPixelRatio: vi.fn(), setSize: vi.fn() }
  const renderer: Renderer = Object.assign(Object.create(Renderer.prototype), {
    gl, composer, canvas: { clientWidth: 800, clientHeight: 600 },
    preset: QUALITY_PRESETS.high, resolutionScale: 1,
  })
  vi.stubGlobal('window', { devicePixelRatio: 2 })
  try {
    renderer.setResolutionScale(0.75)
    expect(gl.setPixelRatio).toHaveBeenCalledWith(1.5)
    expect(composer.setPixelRatio).toHaveBeenCalledWith(1.5)
    expect(composer.setSize).toHaveBeenCalledWith(800, 600)
  } finally {
    vi.unstubAllGlobals()
  }
})
