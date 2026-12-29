/**
 * Web Audio mixer with music and SFX buses. Browsers only allow audio after a user gesture, so
 * call `unlock()` from the first click/key press (the title screen does this).
 *
 * Every sound here is synthesised at runtime: there are no audio files to download, no samples to
 * license, and the bundle stays small. Each of the three worlds gets its own generative music
 * (chords, tempo, timbre) plus a matching ambience bed. To use recorded assets instead,
 * `load(url)` an AudioBuffer and `playBuffer()` it on either bus.
 */
import type { ThemeId } from './save'

export type Sfx =
  | 'pickup' | 'jump' | 'land' | 'hurt' | 'ui' | 'win' | 'lose' | 'dash' | 'letter' | 'pop' | 'oops'
  | 'whoosh' | 'correct' | 'wrong' | 'level' | 'badge' | 'boss' | 'open'
  /** Soft footfall while walking or running. */
  | 'step'
  /** Tiny tick when focus moves between buttons. */
  | 'hover'
  /** Quiz countdown tick (last seconds). */
  | 'tick'
  /** Two-note flourish for a streak. */
  | 'combo'
  /** Cracking sound when a shield breaks. */
  | 'shield-break'
  /** Bridge/gate opening chime. */
  | 'gate'
  /** رفيق's soft double hoot. */
  | 'owl'
  /** Star earned on the island-done card. */
  | 'star'
  /** A personal best beaten: a short rising bell. */
  | 'record'
  /** The bonus question is offered after a perfect quiz. */
  | 'bonus'

/** Per-world music: chords, tempo, pad timbre, a lead melody, a bass and a groove. */
export type MusicPlan = {
  /** Chord voicings in Hz, one per bar. */
  chords: number[][]
  /** Seconds per bar. */
  bar: number
  /** Pad oscillator shape. */
  wave: OscillatorType
  /** Pad level per voice (0..1). */
  pad: number
  /** A melodic layer over the pad. */
  arp: 'none' | 'pluck' | 'blips'
  /**
   * The tune: one entry per eighth note of the bar, as an index into the bar's chord tones
   * (0, 1, 2 = the voicing, 3 and 4 = the root and third an octave up). -1 is a rest.
   * Staying on chord tones keeps every bar consonant whatever the progression does.
   */
  melody: number[]
  /** Lead voice shape and level. */
  lead: { wave: OscillatorType; vol: number }
  /** Bass level for the bar's root (0 = no bass). */
  bass: number
  /** Groove: a soft storybook lilt, a steady neon pulse, or none. */
  drums: 'none' | 'soft' | 'pulse'
  /** Background bed. */
  ambience: 'wind' | 'hum' | 'paper'
}

/** Chord tones a melody index can pick: the voicing, then root and third an octave up. */
const CHORD_TONES = 5

export const MUSIC_PLANS: Record<ThemeId, MusicPlan> = {
  // Warm, slow, storybook: gentle sine pad in A major, a hummable lullaby line, soft wind.
  story: {
    chords: [[220, 277.2, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 261.6, 329.6]],
    bar: 3.6,
    wave: 'sine',
    pad: 0.075,
    arp: 'pluck',
    melody: [3, -1, 4, 3, 2, -1, 1, 2],
    lead: { wave: 'triangle', vol: 0.13 },
    bass: 0.05,
    drums: 'soft',
    ambience: 'wind',
  },
  // Neon city: faster, brighter, a little mysterious. Saw pad, driving pulse, blips.
  neon: {
    chords: [[261.6, 311.1, 392], [233.1, 293.7, 349.2], [207.7, 261.6, 311.1], [246.9, 311.1, 415.3]],
    bar: 2.8,
    wave: 'sawtooth',
    pad: 0.05,
    arp: 'blips',
    melody: [4, 3, 4, 2, 3, 4, -1, 2],
    lead: { wave: 'square', vol: 0.07 },
    bass: 0.06,
    drums: 'pulse',
    ambience: 'hum',
  },
  // Egyptian paper craft: warm and plucky, a rising line over a triangle pad and paper rustle.
  paper: {
    chords: [[293.7, 349.2, 440], [261.6, 329.6, 392], [233.1, 293.7, 349.2], [261.6, 311.1, 392]],
    bar: 3.2,
    wave: 'triangle',
    pad: 0.06,
    arp: 'pluck',
    melody: [0, 2, 3, 2, 4, -1, 2, 0],
    lead: { wave: 'sawtooth', vol: 0.125 },
    bass: 0.042,
    drums: 'soft',
    ambience: 'paper',
  },
  // Calm sea: slow sine pad, a soft pluck tune, a gentle bass and a quiet wave bed. No drums at all.
  ocean: {
    chords: [[196, 246.9, 293.7], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 311.1]],
    bar: 4.4,
    wave: 'sine',
    pad: 0.07,
    arp: 'pluck',
    melody: [3, -1, -1, 4, 3, -1, 2, -1],
    lead: { wave: 'sine', vol: 0.1 },
    bass: 0.045,
    drums: 'none',
    ambience: 'wind',
  },
  // Robot factory: bright and tidy. A clean square lead over a soft pad, gentle blips, a quiet hum.
  robots: {
    chords: [[261.6, 329.6, 392], [220, 277.2, 329.6], [246.9, 311.1, 370], [220, 293.7, 349.2]],
    bar: 3,
    wave: 'triangle',
    pad: 0.055,
    arp: 'blips',
    melody: [2, 4, 3, -1, 4, 3, 2, -1],
    lead: { wave: 'square', vol: 0.06 },
    bass: 0.05,
    drums: 'soft',
    ambience: 'hum',
  },
}

export function musicPlan(theme: ThemeId): MusicPlan {
  return MUSIC_PLANS[theme] ?? MUSIC_PLANS.story
}

/** Every SFX name, for tests and for tools that list what the game can play. */
export const SFX_NAMES: Sfx[] = [
  'pickup', 'jump', 'land', 'hurt', 'ui', 'win', 'lose', 'dash', 'letter', 'pop', 'oops', 'whoosh',
  'correct', 'wrong', 'level', 'badge', 'boss', 'open', 'step', 'hover', 'tick', 'combo', 'shield-break', 'gate', 'owl', 'star', 'record', 'bonus',
]

export class Audio {
  readonly ctx: AudioContext
  /** Semantic UI feedback must work even while audio is unavailable or muted. */
  onCue?: (cue: Sfx) => void
  private master: GainNode
  private limiter: DynamicsCompressorNode
  private music: GainNode
  private sfx: GainNode
  private musicTimer = 0
  private musicOn = false
  private theme: ThemeId = 'story'
  private bar = 0
  private ambience: { src: AudioBufferSourceNode; gain: GainNode } | null = null
  private noiseBuffer?: AudioBuffer
  private stepFlip = false
  private buffers = new Map<string, AudioBuffer>()

  constructor() {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.music = this.ctx.createGain()
    this.sfx = this.ctx.createGain()
    // A gentle limiter: the score is mixed loud, and this keeps peaks from clipping.
    this.limiter = this.ctx.createDynamicsCompressor()
    this.limiter.threshold.value = -12
    this.limiter.knee.value = 12
    this.limiter.ratio.value = 5
    this.limiter.attack.value = 0.005
    this.limiter.release.value = 0.18
    this.music.connect(this.master)
    this.sfx.connect(this.master)
    this.master.connect(this.limiter)
    this.limiter.connect(this.ctx.destination)
  }

  unlock(): void {
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  /** Volumes in 0..1. */
  setVolumes(music: number, sfx: number, muted = false): void {
    const t = this.ctx.currentTime
    this.music.gain.setTargetAtTime(muted ? 0 : music * 0.9, t, 0.05)
    this.sfx.gain.setTargetAtTime(muted ? 0 : sfx * 0.8, t, 0.05)
  }

  async load(url: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(url)
    if (cached) return cached
    const data = await (await fetch(url)).arrayBuffer()
    const buffer = await this.ctx.decodeAudioData(data)
    this.buffers.set(url, buffer)
    return buffer
  }

  playBuffer(buffer: AudioBuffer, bus: 'music' | 'sfx' = 'sfx', loop = false): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = loop
    src.connect(bus === 'music' ? this.music : this.sfx)
    src.start()
    return src
  }

  play(name: Sfx): void {
    this.onCue?.(name)
    if (this.ctx.state !== 'running') return
    const t = this.ctx.currentTime
    const tone = (freq: number, end: number, dur: number, type: OscillatorType, vol: number, delay = 0, bus: GainNode = this.sfx) => {
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(freq, t + delay)
      o.frequency.exponentialRampToValueAtTime(Math.max(end, 20), t + delay + dur)
      g.gain.setValueAtTime(0.0001, t + delay)
      g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.012)
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur)
      o.connect(g).connect(bus)
      o.start(t + delay)
      o.stop(t + delay + dur + 0.05)
    }
    switch (name) {
      case 'pickup': tone(880, 1320, 0.12, 'triangle', 0.35); tone(1320, 1760, 0.16, 'sine', 0.25, 0.06); break
      case 'jump': tone(300, 620, 0.14, 'square', 0.12); break
      case 'land': tone(160, 70, 0.1, 'sine', 0.25); this.noise(0.08, 0.12, 900); break
      case 'hurt': tone(220, 90, 0.28, 'sawtooth', 0.22); break
      case 'ui': tone(660, 700, 0.06, 'triangle', 0.18); break
      case 'dash': tone(500, 180, 0.18, 'sawtooth', 0.1); this.noise(0.16, 0.1, 2400); break
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.3, 'triangle', 0.25, i * 0.11)); break
      case 'letter': [988, 1319, 1568].forEach((f, i) => tone(f, f * 1.02, 0.18, 'triangle', 0.25, i * 0.07)); break
      case 'pop': tone(700, 1400, 0.08, 'square', 0.15); tone(1400, 300, 0.2, 'triangle', 0.2, 0.05); break
      case 'oops': tone(330, 220, 0.18, 'sine', 0.25); tone(260, 180, 0.22, 'sine', 0.2, 0.14); break
      case 'whoosh': tone(900, 120, 0.5, 'sine', 0.18); this.noise(0.45, 0.09, 700); break
      // A rising major third, then a sparkle: unmistakably "yes" without being loud.
      case 'correct': tone(660, 660, 0.12, 'triangle', 0.25); tone(990, 990, 0.18, 'triangle', 0.24, 0.1); tone(1320, 1320, 0.22, 'sine', 0.13, 0.2); break
      // A soft sigh rather than a buzzer: a child got it wrong, they are not in trouble.
      case 'wrong': tone(300, 245, 0.2, 'sine', 0.2); tone(200, 178, 0.3, 'sine', 0.14, 0.09); break
      case 'level': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.22, 'square', 0.12, i * 0.08)); break
      case 'badge': [784, 988, 1175, 1568].forEach((f, i) => tone(f, f * 1.01, 0.3, 'triangle', 0.22, i * 0.09)); break
      case 'boss': [196, 185, 175, 165].forEach((f, i) => tone(f, f * 0.97, 0.4, 'sawtooth', 0.12, i * 0.18)); break
      case 'open': tone(520, 780, 0.16, 'triangle', 0.2); break
      case 'lose': [392, 330, 262].forEach((f, i) => tone(f, f * 0.98, 0.38, 'sine', 0.25, i * 0.16)); break
      // Footfalls alternate a little in pitch so a run does not sound like a metronome.
      case 'step': {
        this.stepFlip = !this.stepFlip
        this.noise(0.06, 0.075, this.stepFlip ? 1100 : 860)
        tone(this.stepFlip ? 132 : 118, 70, 0.06, 'sine', 0.06)
        break
      }
      case 'hover': tone(1240, 1300, 0.04, 'sine', 0.07); break
      case 'tick': tone(1040, 1040, 0.035, 'square', 0.07); break
      case 'combo': tone(880, 880, 0.1, 'triangle', 0.2); tone(1174, 1174, 0.14, 'triangle', 0.2, 0.08); break
      case 'shield-break': this.noise(0.22, 0.2, 1800); tone(420, 90, 0.3, 'sawtooth', 0.16); break
      case 'gate': [523, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.26, 'triangle', 0.18, i * 0.1)); this.noise(0.5, 0.06, 500); break
      case 'owl': tone(430, 400, 0.13, 'sine', 0.16); tone(392, 360, 0.2, 'sine', 0.14, 0.17); break
      case 'star': [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.16, i * 0.06)); break
      case 'record': [784, 1047, 1319, 1568].forEach((f, i) => tone(f, f * 1.01, 0.22, 'triangle', 0.2, i * 0.08)); this.noise(0.3, 0.05, 3200); break
      case 'bonus': tone(1175, 1175, 0.1, 'triangle', 0.18); tone(1568, 1568, 0.16, 'triangle', 0.16, 0.09); this.noise(0.26, 0.045, 4200); break
    }
  }

  /** Short filtered noise burst, used for footsteps, dust, breaks and whooshes. */
  private noise(dur: number, vol: number, cutoff: number, bus: GainNode = this.sfx): void {
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseSource()
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.4), t + dur)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter).connect(g).connect(bus)
    src.start(t)
    src.stop(t + dur + 0.02)
  }

  /** One second of white noise, created once and reused by every burst and ambience bed. */
  private noiseSource(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer
    const len = Math.floor(this.ctx.sampleRate)
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1
    this.noiseBuffer = buffer
    return buffer
  }

  /** Start the generative score for `theme` (defaults to the storybook world). */
  startMusic(theme: ThemeId = 'story'): void {
    if (this.musicOn) {
      this.setMusicTheme(theme)
      return
    }
    this.musicOn = true
    this.theme = theme
    this.bar = 0
    this.startAmbience()
    this.scheduleBar()
  }

  /** Crossfade to another world's score without a hard stop. */
  setMusicTheme(theme: ThemeId): void {
    if (!this.musicOn || theme === this.theme) return
    this.theme = theme
    this.bar = 0
    const t = this.ctx.currentTime
    const level = this.music.gain.value
    // Duck the old bar out, then let the new world take over at the same level.
    this.music.gain.cancelScheduledValues(t)
    this.music.gain.setTargetAtTime(0.0001, t, 0.12)
    window.setTimeout(() => this.music.gain.setTargetAtTime(level, this.ctx.currentTime, 0.3), 260)
    clearTimeout(this.musicTimer)
    this.startAmbience()
    this.musicTimer = window.setTimeout(() => this.scheduleBar(), 300)
  }

  private scheduleBar(): void {
    if (!this.musicOn) return
    const plan = musicPlan(this.theme)
    const t = this.ctx.currentTime + 0.05
    const chord = plan.chords[this.bar % plan.chords.length]
    for (const f of chord) {
      for (const detune of [-7, 7]) {
        const o = this.ctx.createOscillator()
        const g = this.ctx.createGain()
        o.type = plan.wave
        o.frequency.value = f / 2
        o.detune.value = detune
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(plan.pad, t + plan.bar * 0.35)
        g.gain.linearRampToValueAtTime(0.0001, t + plan.bar * 1.05)
        o.connect(g).connect(this.music)
        o.start(t)
        o.stop(t + plan.bar * 1.1)
      }
    }
    if (plan.arp !== 'none') this.scheduleArp(plan, chord, t)
    this.scheduleMelody(plan, chord, t)
    if (plan.bass > 0) this.scheduleBass(plan, chord, t)
    if (plan.drums !== 'none') this.scheduleDrums(plan, t)
    this.bar += 1
    this.musicTimer = window.setTimeout(() => this.scheduleBar(), plan.bar * 1000)
  }

  /** A light melodic layer: plucks in story/paper, short blips in neon. */
  private scheduleArp(plan: MusicPlan, chord: number[], start: number): void {
    const steps = plan.arp === 'blips' ? 8 : 6
    const order = [0, 1, 2, 1, 2, 0, 2, 1]
    for (let i = 0; i < steps; i += 1) {
      const f = chord[order[i % order.length]] * 2
      const at = start + (i * plan.bar) / steps
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.type = plan.arp === 'blips' ? 'square' : 'triangle'
      o.frequency.setValueAtTime(f, at)
      const dur = plan.arp === 'blips' ? 0.12 : 0.5
      const vol = plan.arp === 'blips' ? 0.022 : 0.03
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(vol, at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      o.connect(g).connect(this.music)
      o.start(at)
      o.stop(at + dur + 0.02)
    }
  }

  /**
   * The tune of the bar: one note per eighth, picked from the bar's chord tones so it always
   * fits the harmony. Soft attack, a little vibrato on the long notes, and it sits above the pad.
   */
  private scheduleMelody(plan: MusicPlan, chord: number[], start: number): void {
    const step = plan.bar / plan.melody.length
    const tones = [chord[0], chord[1], chord[2], chord[0] * 2, chord[1] * 2]
    plan.melody.forEach((index, i) => {
      if (index < 0 || index >= CHORD_TONES) return
      const at = start + i * step
      const dur = Math.min(step * 2.1, plan.bar * 0.5)
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(plan.lead.wave === 'square' ? 1800 : 2600, at)
      filter.Q.value = 0.7
      o.type = plan.lead.wave
      o.frequency.setValueAtTime(tones[index], at)
      // A touch of glide into the next note keeps the line singing rather than beeping.
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(plan.lead.vol, at + 0.035)
      g.gain.exponentialRampToValueAtTime(plan.lead.vol * 0.55, at + dur * 0.6)
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      o.connect(filter).connect(g).connect(this.music)
      o.start(at)
      o.stop(at + dur + 0.02)
    })
  }

  /** A warm root note under each bar, with a soft swell so the low end is felt, not heard. */
  private scheduleBass(plan: MusicPlan, chord: number[], start: number): void {
    const o = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(chord[0] / 2, start)
    g.gain.setValueAtTime(0.0001, start)
    g.gain.linearRampToValueAtTime(plan.bass, start + 0.12)
    g.gain.linearRampToValueAtTime(plan.bass * 0.8, start + plan.bar * 0.7)
    g.gain.linearRampToValueAtTime(0.0001, start + plan.bar * 0.98)
    o.connect(g).connect(this.music)
    o.start(start)
    o.stop(start + plan.bar)
  }

  /** Soft kick and shaker for the storybook worlds, a steady four-to-the-floor pulse for neon. */
  private scheduleDrums(plan: MusicPlan, start: number): void {
    const beat = plan.bar / 4
    const kick = (at: number, vol: number) => {
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(120, at)
      o.frequency.exponentialRampToValueAtTime(42, at + 0.14)
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(vol, at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
      o.connect(g).connect(this.music)
      o.start(at)
      o.stop(at + 0.24)
    }
    const hat = (at: number, vol: number) => {
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseSource()
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 7000
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(vol, at + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06)
      src.connect(filter).connect(g).connect(this.music)
      src.start(at, 0, 0.09)
    }
    if (plan.drums === 'pulse') {
      for (let i = 0; i < 4; i += 1) kick(start + i * beat, 0.16)
      for (let i = 0; i < 8; i += 1) hat(start + (i * beat) / 2, i % 2 === 0 ? 0.03 : 0.018)
      return
    }
    // storybook: a light lilt, kick on one and three, shaker on the off-beats.
    kick(start, 0.12)
    kick(start + beat * 2, 0.09)
    for (let i = 0; i < 8; i += 1) if (i % 2 === 1) hat(start + (i * beat) / 2, 0.016)
  }

  /** Continuous, very quiet background bed: wind, electrical hum or paper rustle. */
  private startAmbience(): void {
    const plan = musicPlan(this.theme)
    this.ambience?.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2)
    const old = this.ambience
    if (old) window.setTimeout(() => { try { old.src.stop() } catch { /* already stopped */ } }, 900)
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseSource()
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = plan.ambience === 'hum' ? 'lowpass' : 'bandpass'
    filter.frequency.value = plan.ambience === 'hum' ? 120 : plan.ambience === 'paper' ? 1600 : 620
    filter.Q.value = plan.ambience === 'paper' ? 0.9 : 0.6
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(plan.ambience === 'hum' ? 0.05 : 0.035, t + 1.2)
    // Slow breathing of the bed so it never sounds like a static hiss.
    const lfo = this.ctx.createOscillator()
    const lfoGain = this.ctx.createGain()
    lfo.frequency.value = plan.ambience === 'hum' ? 0.12 : 0.06
    lfoGain.gain.value = plan.ambience === 'hum' ? 18 : 220
    lfo.connect(lfoGain).connect(filter.frequency)
    src.connect(filter).connect(gain).connect(this.music)
    src.start(t)
    lfo.start(t)
    this.ambience = { src, gain }
  }

  stopMusic(): void {
    this.musicOn = false
    clearTimeout(this.musicTimer)
    if (this.ambience) {
      this.ambience.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15)
      try { this.ambience.src.stop(this.ctx.currentTime + 0.8) } catch { /* already stopped */ }
      this.ambience = null
    }
  }
}
