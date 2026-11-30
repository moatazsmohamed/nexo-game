import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import type { Quality } from './save'

type Preset = { pixelRatio: number; shadows: boolean; shadowMap: number; bloom: boolean; antialias: boolean; outlines: boolean }
export const QUALITY_PRESETS: Record<Quality, Preset> = {
  // Outlines are one extra draw call per mesh, and the world has hundreds of them, so the low
  // preset drops them entirely. That is the single biggest win on a weak phone.
  low: { pixelRatio: 1, shadows: false, shadowMap: 512, bloom: false, antialias: false, outlines: false },
  medium: { pixelRatio: 1.5, shadows: true, shadowMap: 1024, bloom: false, antialias: true, outlines: true },
  high: { pixelRatio: 2, shadows: true, shadowMap: 2048, bloom: true, antialias: true, outlines: true },
}

export type DeviceProfile = {
  cores?: number
  /** navigator.deviceMemory, in GB (Chromium only). */
  memoryGb?: number
  coarsePointer?: boolean
  /** Physical pixels of the screen, width * height * dpr^2. */
  screenPixels?: number
  /** WebGL renderer string, when it could be read. */
  renderer?: string
}

/** Software rasterisers and old mobile GPUs cannot hold the pretty preset, whatever the CPU says. */
const WEAK_GPU = /swiftshader|llvmpipe|software|mali-4|mali-t[0-7]|adreno \(tm\) [23]|powervr sgx|videocore/i

/** Pure device-to-preset guess, so the thresholds stay testable. */
export function suggestQualityFrom(p: DeviceProfile): Quality {
  const cores = p.cores ?? 4
  const memory = p.memoryGb ?? 4
  const screen = p.screenPixels ?? 1_000_000
  if (p.renderer && WEAK_GPU.test(p.renderer)) return 'low'
  if (cores <= 4 || memory <= 2) return 'low'
  if (p.coarsePointer || cores <= 6 || memory <= 3) return screen > 2_600_000 ? 'low' : 'medium'
  return screen > 4_000_000 ? 'medium' : 'high'
}

/** Read the device hints once; the player can override the result in Settings. */
export function suggestQuality(): Quality {
  const dpr = window.devicePixelRatio || 1
  let renderer: string | undefined
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    if (gl && info) renderer = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '')
  } catch {
    renderer = undefined
  }
  return suggestQualityFrom({
    cores: navigator.hardwareConcurrency,
    memoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    screenPixels: Math.round(screen.width * dpr) * Math.round(screen.height * dpr),
    renderer,
  })
}

/**
 * Owns the WebGL renderer, the optional post-processing chain and resize handling.
 * Scenes call `render(scene, camera)`; they never touch the composer directly.
 */
export class Renderer {
  readonly gl: THREE.WebGLRenderer
  private composer?: EffectComposer
  private bloom?: UnrealBloomPass
  private preset: Preset
  private scene?: THREE.Scene
  private camera?: THREE.PerspectiveCamera
  private bloomStrength = 0.35
  /** Multiplier on the preset's pixel ratio; the governor lowers it when frames stay slow. */
  private resolutionScale = 1
  private quality: Quality = 'medium'

  constructor(readonly canvas: HTMLCanvasElement, quality: Quality) {
    this.preset = QUALITY_PRESETS[quality]
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: this.preset.antialias, powerPreference: 'high-performance' })
    this.gl.outputColorSpace = THREE.SRGBColorSpace
    this.gl.toneMapping = THREE.ACESFilmicToneMapping
    this.gl.toneMappingExposure = 1
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap
    this.applyQuality(quality)
    window.addEventListener('resize', () => this.resize())
  }

  get shadowMapSize(): number {
    return this.preset.shadowMap
  }

  get currentQuality(): Quality {
    return this.quality
  }

  get outlinesEnabled(): boolean {
    return this.preset.outlines
  }

  /** 1 = the preset's full resolution; lower values render fewer pixels and stretch the result. */
  get scale(): number {
    return this.resolutionScale
  }

  setResolutionScale(scale: number): void {
    const next = Math.min(1, Math.max(0.55, scale))
    if (Math.abs(next - this.resolutionScale) < 0.001) return
    this.resolutionScale = next
    this.applyPixelRatio()
  }

  private applyPixelRatio(): void {
    const base = Math.min(window.devicePixelRatio || 1, this.preset.pixelRatio)
    const ratio = Math.max(0.55, base * this.resolutionScale)
    this.gl.setPixelRatio(ratio)
    // Bloom render targets keep their own pixel ratio, separate from the canvas.
    this.composer?.setPixelRatio(ratio)
    this.resize()
  }

  applyQuality(quality: Quality): void {
    this.quality = quality
    this.preset = QUALITY_PRESETS[quality]
    this.gl.shadowMap.enabled = this.preset.shadows
    this.bloom?.dispose()
    this.composer?.dispose()
    this.composer = undefined
    this.bloom = undefined
    this.applyPixelRatio()
  }

  private ensureComposer(scene: THREE.Scene, camera: THREE.PerspectiveCamera): EffectComposer | undefined {
    if (!this.preset.bloom) return undefined
    if (this.composer && this.scene === scene && this.camera === camera) return this.composer
    this.scene = scene
    this.camera = camera
    const size = this.gl.getSize(new THREE.Vector2())
    this.composer = new EffectComposer(this.gl)
    this.composer.addPass(new RenderPass(scene, camera))
    this.bloom = new UnrealBloomPass(size, this.bloomStrength, 0.4, 1.2)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.composer.setSize(size.x, size.y)
    return this.composer
  }

  /** Bloom strength for the active theme (neon glows more). */
  setBloom(strength: number): void {
    this.bloomStrength = strength
    if (this.bloom) this.bloom.strength = strength
  }
  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.gl.setSize(w, h, false)
    this.composer?.setSize(w, h)
    if (this.camera) {
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
    }
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    if (Math.abs(camera.aspect - w / h) > 1e-3) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const composer = this.ensureComposer(scene, camera)
    if (composer) composer.render()
    else this.gl.render(scene, camera)
  }
}
