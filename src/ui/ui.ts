import type { Accounts } from '../engine/accounts'
import { accountsReady } from '../engine/accounts'
import type { Audio } from '../engine/audio'
import type { I18n } from '../engine/i18n'
import type { Input } from '../engine/input'
import type { Hero, Locale, Quality, SaveData, SaveStore, ThemeId } from '../engine/save'
import { HERO_IDS, isHero } from '../engine/heroes'
import { BADGES, BONUS_XP, BOSS, CHALLENGE, CHALLENGE_SECONDS, GUIDE_TIPS, ISLANDS, LETTERS_PER_ISLAND, NICKS, OWL_JOIN_LEVEL, OWL_TIPS, SHIELDS_PER_ISLAND, XP, type Option, type Question } from '../game/content'
import type { Compass, Hint } from '../game/game'
import type { Progress, ProgressEvent } from '../game/progress'
import { challengeUnlocked, challengeXp, formatClock, islandStars, levelInfo, quizPoints, shuffled, totalStars } from '../game/rules'
import { THEME_ORDER, THEMES } from '../game/themes'
import type { Station } from '../game/world'
import { SIGNAL_ROUNDS } from '../game/signalRounds'
import { LENS_SPOTS, missingLensSpots, toggleLensSpot, type LensSpot } from '../game/privacyLens'
import { renderPrivacyLensView, updatePrivacyLensView } from './privacyLensView'
import { mountStoryLantern } from './storyLantern'
import { mountPaperPost } from './paperPost'
import { DESK_CASES, assessDeskCase, type Verdict } from '../game/verificationDesk'
import { renderVerificationDeskInvitation, renderVerificationDeskResult, renderVerificationDeskView, updateVerificationDeskView, type DeskSourceId } from './verificationDeskView'
import { DISTRICT_STOPS, isDistrictStop, advanceDistrict, nextDistrictStop, districtStopDone, districtMissionCount, type DistrictStop, type DistrictAction, type DistrictProgress } from '../game/district'
import { mountDistrictView } from './districtView'
import { mountStreetView } from './streetView'
import '../styles/districtNavigation.css'
import { DISTRICT_LAYOUT } from '../game/districtWorld'

export type Screen = 'boot' | 'title' | 'hero' | 'hud' | 'pause' | 'settings' | 'heroes' | 'map' | 'guide' | 'dialog' | 'account'

export type UiActions = {
  play(): void
  resume(): void
  quit(): void
  settings(patch: Partial<SaveData>): void
  /** Dialog finished; return control to the player. */
  closeDialog(): void
  startBoss(): void
  bossWon(): void
  resetProgress(): void
}

const ICON = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6Z" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 5v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5Z" fill="currentColor"/><path d="m8 12 3 3 5-6" stroke="#1b1838" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  letter: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2.5" fill="currentColor"/><path d="m3 7 9 6 9-6" stroke="#1b1838" stroke-width="2" fill="none"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 20 12 15 4 20Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" fill="currentColor"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="currentColor"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3Z" fill="currentColor"/><path d="M9 3v15M15 6v15" stroke="#1b1838" stroke-width="1.6"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" stroke="currentColor" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.6" fill="none"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z" fill="currentColor"/><path d="M16 8a5 5 0 0 1 0 8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
}


const GLYPH = {
  keyboard: { keys: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', jump: '<kbd class="wide">Space</kbd>', talk: '<kbd>E</kbd>' },
  gamepad: { keys: '<kbd class="round">L</kbd>', stickR: '<kbd class="round">R</kbd>', jump: '<kbd class="round a">A</kbd>', talk: '<kbd class="round y">Y</kbd>' },
}

const THEME_ACTIVITIES = {
  storybook: { theme: 'story', flag: 'storyLanternDone', mount: mountStoryLantern },
  paperpost: { theme: 'paper', flag: 'paperPostDone', mount: mountPaperPost },
} as const

type ThemeActivity = keyof typeof THEME_ACTIVITIES
function isThemeActivity(kind: string | undefined): kind is ThemeActivity {
  return kind === 'storybook' || kind === 'paperpost'
}

type Flow =
  | { kind: 'district'; stop: DistrictStop }
  | { kind: ThemeActivity }
  | { kind: 'decision'; island: number; order: number[]; seed: number; at: number; answered: boolean; review: boolean }
  | { kind: 'quiz'; island: number; qs: { q: Question; opts: Option[] }[]; at: number; correct: number; shownAt: number; answered: boolean; speed: number }
  | { kind: 'boss-intro' }
  | { kind: 'boss-quiz'; at: number; opts: Option[]; answered: boolean; ok: boolean }
  | { kind: 'challenge'; at: number; order: number[]; correct: number; answered: boolean; deadline: number; saidFake: boolean }
  | { kind: 'challenge-result'; correct: number; total: number; best: number }
  | { kind: 'bonus'; island: number; opts: Option[]; answered: boolean; ok: boolean }
  | { kind: 'victory'; rank: number }
  | { kind: 'island-done'; island: number }
  | { kind: 'info'; title: string; body: string }
  | { kind: 'signal-intro' }
  | { kind: 'signal'; at: number; replay: boolean; answered: boolean; ok: boolean }
  | { kind: 'signal-result' }
  | { kind: 'lens-edit'; mask: LensSpot[]; feedback: string }
  | { kind: 'lens-preview'; mask: LensSpot[] }
  | { kind: 'desk-case'; at: number; replay: boolean; opened: DeskSourceId[]; expanded: DeskSourceId[]; verdict: Verdict | null; ok: boolean; feedback: string }
  | { kind: 'desk-result' }

/**
 * DOM game UI (Arabic, RTL): title, hero select, HUD, decision/quiz/boss dialogs, map, settings,
 * guide and heroes board as HTML/CSS layered over the canvas. Keyboard, gamepad and touch.
 */
export class Ui {
  screen: Screen = 'boot'
  private readonly root: HTMLElement
  private readonly stack: Screen[] = []
  private hudCache = new Map<string, string>()
  private hintKey: Hint | null = null
  private navRepeat = 0
  private lastMethod = ''
  private flow: Flow | null = null
  private queue: Flow[] = []
  private releaseActivity: (() => void) | null = null
  private owlTimer = 0
  private owlIdle = 18
  private tipIndex = 0
  private prompt: Station | null = null
  private heroPick: Hero = 'boy'
  private heroCommitted: Hero | null = null
  private nickCommitted: string | null = null
  private quizTick = 0
  private lastHover: HTMLElement | null = null
  private lastTickSecond = -1
  private lastCompass: Compass | null = null
  private lastIsland = -1

  constructor(
    private readonly i18n: I18n,
    private readonly save: SaveStore,
    private readonly progress: Progress,
    private readonly audio: Audio,
    private readonly input: Input,
    private readonly actions: UiActions,
    private readonly accounts: Accounts,
  ) {
    this.root = document.getElementById('ui')!
    this.root.innerHTML = this.template()
    this.root.addEventListener('click', e => this.onClick(e))
    this.root.addEventListener('input', e => this.onInput(e))
    this.root.addEventListener('pointerover', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-nav]')
      if (el && el !== this.lastHover) {
        this.lastHover = el
        this.audio.play('hover')
      }
    })
    this.root.addEventListener('focusin', e => {
      if ((e.target as HTMLElement).matches('.btn, .seg button, .toggle, .opt, .card-pick')) this.audio.play('ui')
      const target = e.target as HTMLElement
      const card = target.closest<HTMLElement>('.screen-hero .modal, .screen-settings .modal, .dialog-card[data-kind^="signal"], .dialog-card[data-kind^="lens"], .dialog-card[data-kind^="desk"], .dialog-card[data-kind="storybook"], .dialog-card[data-kind="paperpost"], .dialog-card[data-kind="district"]')
      if (card) {
        // Scroll only the inner card, not the game/embedding page; focus remains visible on phones.
        const frame = card.getBoundingClientRect()
        const item = target.getBoundingClientRect()
        if (item.bottom > frame.bottom - 12) card.scrollTop += item.bottom - frame.bottom + 12
        else if (item.top < frame.top + 12) card.scrollTop -= frame.top - item.top + 12
      }
    })
    window.addEventListener('keydown', e => this.onKey(e))
    progress.on(e => this.onProgress(e))
    this.translate()
    this.refreshSettings()
    this.heroPick = save.data.hero
  }

  private t(key: string, vars?: Record<string, string | number>): string {
    return this.i18n.t(key, vars)
  }

  /** Old test doubles without an adventureMode are intentionally classic. */
  private isDistrict(): boolean {
    return this.save?.data?.adventureMode === 'district'
  }

  private districtProgressText(): string {
    return this.t('district.progress', { n: this.i18n.n(districtMissionCount(this.save.data.district)), m: this.i18n.n(9) })
  }

  private districtObjective(): string {
    const stop = nextDistrictStop(this.save.data.district)
    return stop ? this.t(`district.hint.${stop}`) : this.t('district.allDone')
  }

  /** Refresh existing buttons in place, preserving keyboard/gamepad focus. */
  private renderAdventureModes(): void {
    for (const screen of ['title', 'settings'] as const) {
      const host = this.q(`[data-screen="${screen}"]`)
      host.dataset.currentAdventure = this.isDistrict() ? 'district' : 'classic'
      for (const button of host.querySelectorAll<HTMLButtonElement>('button[data-adventure-mode]')) {
        button.setAttribute('aria-pressed', String(button.dataset.adventureMode === (this.isDistrict() ? 'district' : 'classic')))
      }
      const detail = host.querySelector<HTMLElement>('.adventure-description')
      if (detail) detail.textContent = this.t(this.isDistrict() ? 'district.intro' : 'district.classicHint')
      const status = host.querySelector<HTMLElement>('.adventure-progress')
      if (status) status.textContent = this.isDistrict() ? this.districtProgressText() : this.t('district.new')
    }
    document.title = this.t(this.isDistrict() ? 'district.title' : 'game.docTitle')
  }

  // ─── screens ────────────────────────────────────────────────────────────

  show(screen: Screen): void {
    this.stack.length = 0
    this.setScreen(screen)
  }

  push(screen: Screen): void {
    this.stack.push(this.screen)
    this.setScreen(screen)
  }

  back(): void {
    const prev = this.stack.pop()
    if (prev) this.setScreen(prev)
    else if (this.screen === 'pause') this.actions.resume()
  }

  private setScreen(screen: Screen): void {
    if (this.screen === 'dialog' && screen !== 'dialog') this.unmountActivity()
    this.screen = screen
    const overHud = screen === 'pause' || screen === 'dialog' || ((screen === 'settings' || screen === 'map') && this.stack.includes('pause')) || (screen === 'map' && this.stack.includes('hud'))
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-screen]')) {
      const active = el.dataset.screen === screen || (el.dataset.screen === 'hud' && overHud)
      el.classList.toggle('is-active', active)
      // Only the screen on top is exposed: a modal hides the HUD behind it, and `inert` takes the
      // rest out of the tab order (`aria-hidden` alone still lets Tab reach those buttons).
      const exposed = el.dataset.screen === screen
      el.setAttribute('aria-hidden', String(!exposed))
      el.toggleAttribute('inert', !exposed)
    }
    this.root.dataset.activeScreen = screen
    if (screen === 'title') this.renderTitle()
    if (screen === 'hero') this.renderHero()
    if (screen === 'heroes') this.renderHeroes()
    if (screen === 'map') this.renderMap()
    if (screen === 'guide') this.renderGuide()
    if (screen === 'settings') this.refreshSettings()
    if (screen === 'account') this.renderAccount()
    requestAnimationFrame(() => {
      if (this.screen !== screen || (screen === 'dialog' && isThemeActivity(this.flow?.kind))) return
      const first = this.navItems()[0]
      if (first && this.input.method !== 'touch') first.focus({ preventScroll: true })
      else (document.activeElement as HTMLElement | null)?.blur?.()
    })
  }

  setBootProgress(progress: number): void {
    const pct = Math.max(0.04, Math.min(1, progress))
    this.q<HTMLElement>('.boot-bar i').style.transform = `scaleX(${pct})`
    const num = this.root.querySelector<HTMLElement>('.boot-pct')
    if (num) num.textContent = this.i18n.n(Math.round(pct * 100)) + '%'
  }

  bootFailed(): void {
    this.q('.boot-label').textContent = this.t('boot.error')
    this.q('.boot-retry').classList.remove('is-hidden')
  }

  // ─── title / hero ───────────────────────────────────────────────────────

  private renderTitle(): void {
    const d = this.save.data
    this.q('[data-action="play"] span').textContent = d.started ? this.t('menu.continue') : this.t('menu.start')
    const lv = levelInfo(d.xp).level
    const sum = this.q('.title-summary')
    sum.classList.toggle('is-hidden', !d.started)
    sum.innerHTML = d.started ? this.isDistrict() ? '<span class="chip district-title-progress"></span>' : `<span class="chip">${ICON.star} ${this.i18n.n(totalStars(d))} / ${this.i18n.n(ISLANDS.length * 3)}</span><span class="chip">${this.t('hud.level', { n: this.i18n.n(lv) })}</span>` : ''
    const districtSummary = sum.querySelector('.district-title-progress')
    if (districtSummary) districtSummary.textContent = this.districtProgressText()
    this.q('.screen-title .tagline').textContent = this.t(this.isDistrict() ? 'district.title' : 'game.tagline')
    this.renderAdventureModes()
    this.renderThemes()
  }

  /** Portraits follow the world the child picked (story / neon / paper). */
  private refreshPortraits(): void {
    const theme = this.save.data.theme
    for (const img of this.qa<HTMLImageElement>('img[data-portrait]')) {
      const src = `./ui/portrait-${img.dataset.portrait}-${theme}.webp`
      if (img.getAttribute('src') !== src) img.setAttribute('src', src)
    }
  }

  private renderThemes(): void {
    this.refreshPortraits()
    for (const box of this.qa('.theme-picker')) {
      box.innerHTML = THEME_ORDER.map(id => {
        const th = THEMES[id]
        const on = this.save.data.theme === id
        return `<button data-nav class="card-pick theme-card" data-theme-pick="${id}" aria-pressed="${on}"><img src="./ui/theme-${id}.webp" alt=""><b>${th.name}</b><small>${th.desc}</small>${on ? `<i class="pick-check">${ICON.check}</i>` : ''}</button>`
      }).join('')
    }
  }

  private renderHero(): void {
    // Opening is a fresh draft of the current save, including cloud pulls and replays.
    this.heroPick = this.save.data.hero
    this.heroCommitted = this.save.data.hero
    this.nickCommitted = this.save.data.playerName
    const input = this.q<HTMLInputElement>('.screen-hero .nick-input')
    input.value = this.save.data.playerName
    input.removeAttribute('aria-invalid')
    this.refreshHeroSelection('initial')
    this.refreshPortraits()
    this.q('.nick-error').classList.add('is-hidden')
    this.refreshAccountStatus()
  }

  /** Only a changed committed value replaces a draft; ordinary settings refreshes do not. */
  private syncHeroSave(): void {
    const d = this.save.data
    if (this.heroCommitted !== d.hero) {
      this.heroCommitted = d.hero
      this.heroPick = d.hero
      this.refreshHeroSelection('initial')
    }
    if (this.nickCommitted !== d.playerName) {
      this.nickCommitted = d.playerName
      this.q<HTMLInputElement>('.screen-hero .nick-input').value = d.playerName
    }
    this.refreshHeroSelection('settings')
  }

  /** Update existing nodes in place: portraits, focus and the typed nickname stay intact. */
  private refreshHeroSelection(mode: 'initial' | 'settings'): void {
    const selected = mode === 'initial' ? this.heroPick : this.save.data.hero
    const attr = mode === 'initial' ? 'data-hero' : 'data-settings-hero'
    const host = this.q<HTMLElement>(`[data-hero-roster="${mode}"]`)
    for (const button of host.querySelectorAll<HTMLButtonElement>(`[${attr}]`)) {
      button.setAttribute('aria-pressed', String(button.getAttribute(attr) === selected))
    }
    const name = this.t(`hero.${selected}`)
    const bio = this.t(`hero.bio.${selected}`)
    const nameEl = host.querySelector<HTMLElement>('.hero-selected-name')!
    const bioEl = host.querySelector<HTMLElement>('.hero-selected-bio')!
    if (nameEl.textContent !== name) nameEl.textContent = name
    if (bioEl.textContent !== bio) bioEl.textContent = bio
  }

  private confirmHero(): void {
    const input = this.q<HTMLInputElement>('.screen-hero .nick-input')
    const nick = input.value.trim().replace(/\s+/g, ' ').slice(0, 16)
    if (nick.length < 2) {
      this.q('.nick-error').classList.remove('is-hidden')
      input.setAttribute('aria-invalid', 'true')
      this.audio.play('wrong')
      input.focus()
      return
    }
    this.actions.settings({ playerName: nick, hero: this.heroPick, started: true })
    this.actions.play()
  }

  // ─── HUD ────────────────────────────────────────────────────────────────

  updateHud(compass: Compass | null, island: number, frameSeconds: number): void {
    const d = this.save.data
    this.lastCompass = compass
    this.lastIsland = island
    const district = this.isDistrict()
    this.q('.screen-hud').dataset.currentAdventure = district ? 'district' : 'classic'
    this.q('.hud-player').classList.toggle('is-hidden', district)
    this.q('.hud-stars').classList.toggle('is-hidden', district)
    const lv = levelInfo(d.xp)
    this.set('level', this.t('hud.level', { n: this.i18n.n(lv.level) }))
    this.q<HTMLElement>('.xp-bar i').style.transform = `scaleX(${lv.span ? lv.into / lv.span : 1})`
    this.set('xp', `${this.i18n.n(lv.into)} / ${this.i18n.n(lv.span)} XP`)
    this.set('stars', `${this.i18n.n(totalStars(d))}`)
    if (district) {
      const stop = this.prompt?.kind === 'district' ? this.prompt.stop : compass?.kind === 'district' ? compass.stop : null
      this.set('place', stop && isDistrictStop(stop) ? this.t(`district.${stop}`) : this.t('district.title'))
      this.set('district-progress', this.districtProgressText())
      this.q('.hud-boss').classList.remove('is-active')
    } else if (island >= 0) {
      const spec = ISLANDS[island]
      const p = this.progress.island(island)
      this.set('place', `${spec.emoji} ${spec.name}`)
      this.set('shields', `${this.i18n.n(p.shields.length)}/${this.i18n.n(SHIELDS_PER_ISLAND)}`)
      this.set('letters', `${this.i18n.n(p.letters.length)}/${this.i18n.n(LETTERS_PER_ISLAND)}`)
    } else {
      this.set('place', `☁️ ${this.t('hud.hub')}`)
    }
    this.q('.hud-counts').classList.toggle('is-hidden', district || island < 0)
    this.q('.hud-district-progress').classList.toggle('is-hidden', !district)

    const c = this.q<HTMLElement>('.hud-compass')
    if (district && compass?.kind !== 'district') compass = null
    if (!district && compass?.kind === 'district') compass = null
    c.classList.toggle('is-hidden', !compass)
    if (compass) {
      this.q<HTMLElement>('.hud-compass-arrow').style.transform = `rotate(${-compass.angle}rad)`
      const label = compass.kind === 'district' ? (compass.stop && isDistrictStop(compass.stop) ? this.t(`district.${compass.stop}`) : this.t('district.title')) : compass.kind === 'bridge' ? this.t('target.bridge', { island: ISLANDS[compass.island].name }) : this.t(`target.${compass.kind}`)
      this.set('target', `${label} · ${this.t('hud.meters', { n: this.i18n.n(Math.round(compass.distance)) })}`)
    }

    // «رفيق» idle tips.
    if (d.hints && this.screen === 'hud') {
      this.owlIdle -= frameSeconds
      if (this.owlIdle <= 0) {
        this.owlSay(district ? this.districtObjective() : OWL_TIPS[this.tipIndex++ % OWL_TIPS.length])
        this.owlIdle = 40
      }
    }
    if (this.owlTimer > 0) {
      this.owlTimer -= frameSeconds
      if (this.owlTimer <= 0) this.q('.owl-bubble').classList.remove('is-active')
    }
  }

  owlSay(text: string, seconds = 7): void {
    if (!this.save.data.hints) return
    this.q('.owl-text').textContent = text
    this.q('.owl-bubble').classList.add('is-active')
    this.audio.play('owl')
    this.owlTimer = seconds
    this.speak(text)
  }

  welcome(): void {
    this.owlIdle = 25
    window.setTimeout(() => this.owlSay(this.isDistrict() ? `${this.t('district.welcome')}. ${this.districtObjective()}` : this.t('owl.welcome', { name: this.save.data.playerName })), 900)
  }

  setPrompt(station: Station | null): void {
    if (station?.kind === 'district') {
      if (!this.isDistrict() || !isDistrictStop(station.stop)) station = null
    } else if (station && this.isDistrict()) station = null
    // Hub activities belong only to the matching world and can never be island prompts.
    if (station?.kind === 'signal' && (this.save.data.theme !== 'neon' || station.island !== -1)) station = null
    if (station && isThemeActivity(station.kind) && (station.island !== -1 || THEME_ACTIVITIES[station.kind].theme !== this.save.data.theme)) station = null
    this.prompt = station
    const el = this.q('.hud-prompt')
    el.classList.toggle('is-active', !!station)
    document.body.classList.toggle('can-talk', !!station)
    document.body.toggleAttribute('data-theme-activity-near', isThemeActivity(station?.kind))
    if (!station) return
    const label = this.t(station.kind === 'district' ? `district.${station.stop}` : `station.${station.kind}`)
    const g = this.input.method === 'gamepad' ? GLYPH.gamepad.talk : GLYPH.keyboard.talk
    el.innerHTML = `${this.input.method === 'touch' ? '' : `<span>${this.t('prompt.key', { key: g })}</span>`}<b>${label}</b>`
    if (this.save.data.hints) this.owlSay(this.t(station.kind === 'district' ? `district.hint.${station.stop}` : `owl.near.${station.kind}`), 4)
  }

  location(island: number): void {
    if (this.isDistrict()) return
    const spec = ISLANDS[island]
    this.banner(`${spec.emoji} ${spec.name}`, spec.topic)
    this.owlSay(spec.blurb, 6)
  }

  popup(text: string, at: { x: number; y: number }, kind: 'score' | 'hurt' | 'info'): void {
    const el = document.createElement('div')
    el.className = `popup popup-${kind}`
    el.textContent = text
    el.style.left = `${at.x}px`
    el.style.top = `${at.y}px`
    this.q('.popups').append(el)
    el.addEventListener('animationend', () => el.remove())
  }

  toast(text: string, kind: 'xp' | 'badge' | 'level' | 'info' = 'info'): void {
    const el = document.createElement('div')
    el.className = `toast toast-${kind}`
    el.textContent = text
    this.q('.toasts').append(el)
    window.setTimeout(() => el.classList.add('out'), 2600)
    window.setTimeout(() => el.remove(), 3200)
  }

  hint(hint: Hint | null): void {
    this.hintKey = hint
    this.renderHint()
  }

  private renderHint(): void {
    const el = this.q('.hint')
    const hint = this.hintKey
    if (this.isDistrict()) {
      el.querySelector('span')!.textContent = this.districtObjective()
      el.classList.toggle('is-active', this.save.data.hints)
      return
    }
    if (!hint) {
      el.classList.remove('is-active')
      return
    }
    const method = this.input.method
    const glyph = method === 'gamepad' ? GLYPH.gamepad : GLYPH.keyboard
    const key = hint === 'explore' ? 'hint.explore' : `hint.${hint}.${method === 'touch' && hint === 'look' ? 'keyboard' : method}`
    el.querySelector('span')!.innerHTML = this.t(key, { keys: GLYPH.keyboard.keys, stick: hint === 'look' ? GLYPH.gamepad.stickR : GLYPH.gamepad.keys, key: glyph.jump })
    el.classList.add('is-active')
  }

  private banner(text: string, sub = ''): void {
    const el = this.q('.banner')
    el.innerHTML = `<b></b><small></small>`
    el.querySelector('b')!.textContent = text
    el.querySelector('small')!.textContent = sub
    el.classList.remove('show')
    void (el as HTMLElement).offsetWidth
    el.classList.add('show')
  }

  bossLetter(fake: boolean, left: number, total: number, text: string): void {
    if (this.isDistrict()) return
    this.set('boss-left', this.t('boss.left', { n: this.i18n.n(left) }))
    this.q<HTMLElement>('.boss-bar i').style.transform = `scaleX(${left / total})`
    this.toast(`${fake ? this.t('boss.fake') : this.t('boss.real')} — «${text}»`, fake ? 'xp' : 'info')
  }

  showBossHud(on: boolean): void {
    if (this.isDistrict()) on = false
    this.q('.hud-boss').classList.toggle('is-active', on)
    if (on) {
      this.set('boss-left', this.t('boss.left', { n: this.i18n.n(BOSS.letters.filter(l => l.fake).length) }))
      this.q<HTMLElement>('.boss-bar i').style.transform = 'scaleX(1)'
    }
  }

  // ─── dialogs ────────────────────────────────────────────────────────────

  openStation(station: Station): void {
    if (station.kind === 'district') {
      if (!this.isDistrict() || !isDistrictStop(station.stop)) return
      this.audio.play('open')
      this.startFlow({ kind: 'district', stop: station.stop })
      return
    }
    if (this.isDistrict()) return
    if (isThemeActivity(station.kind)) {
      if (station.island !== -1 || this.save.data.theme !== THEME_ACTIVITIES[station.kind].theme) return
      this.audio.play('open')
      this.startFlow({ kind: station.kind })
      return
    }
    if (station.kind === 'signal') {
      if (this.save.data.theme !== 'neon' || station.island !== -1) return
      this.audio.play('open')
      this.startFlow({ kind: 'signal-intro' })
      return
    }
    this.audio.play('open')
    if (station.kind === 'boss') {
      this.startFlow({ kind: 'boss-intro' })
      return
    }
    const i = station.island
    const spec = ISLANDS[i]
    const p = this.progress.island(i)
    if (station.kind === 'decision') {
      const pending = spec.decisions.map((_, k) => k).filter(k => !p.decisions.includes(spec.decisions[k].id))
      const review = pending.length === 0
      this.startFlow({ kind: 'decision', island: i, order: review ? spec.decisions.map((_, k) => k) : pending, seed: Date.now() & 0xffff, at: 0, answered: false, review })
    } else {
      if (p.decisions.length < spec.decisions.length) {
        this.startFlow({ kind: 'info', title: this.t('quiz.title'), body: this.t('quiz.locked') })
        return
      }
      const seed = Date.now() & 0xffff
      this.startFlow({ kind: 'quiz', island: i, qs: spec.quiz.map((q, k) => ({ q, opts: shuffled(q.options, seed + k * 31) })), at: 0, correct: 0, shownAt: performance.now(), answered: false, speed: 0 })
    }
  }

  bossPhaseDone(): void {
    this.audio.play('shield-break')
    this.showBossHud(false)
    this.startFlow({ kind: 'boss-quiz', at: 0, opts: shuffled(BOSS.quiz[0].options, 7), answered: false, ok: false })
  }

  /** The harder question after a perfect quiz, one per island. */
  startBonus(): void {
    this.audio.play('bonus')
    const island = this.lastQuizIsland
    const spec = ISLANDS[island]
    const seed = Date.now() & 0xffff
    this.startFlow({ kind: 'bonus', island, opts: shuffled(spec.bonus.options, seed), answered: false, ok: false })
  }

  /** Haku's leftovers: a timed spot-the-fake round, unlocked once one island is finished. */
  startChallenge(): void {
    if (!challengeUnlocked(this.save.data)) {
      this.startFlow({ kind: 'info', title: this.t('challenge.title'), body: this.t('challenge.locked') })
      return
    }
    const seed = Date.now() & 0xffff
    this.startFlow({ kind: 'challenge', at: 0, order: shuffled(CHALLENGE.map((_, k) => k), seed), correct: 0, answered: false, deadline: performance.now() + CHALLENGE_SECONDS * 1000, saidFake: false })
  }

  private startFlow(flow: Flow): void {
    this.flow = flow
    if (document.pointerLockElement) document.exitPointerLock()
    if (this.screen !== 'dialog') this.show('dialog')
    this.renderFlow()
  }

  private endFlow(): void {
    const next = this.queue.shift()
    if (next) {
      this.flow = next
      this.renderFlow()
      return
    }
    this.flow = null
    this.show('hud')
    this.actions.closeDialog()
  }

  /** Only the three saved lamps belong to this activity: no progress/XP events. */
  private signalLights(): number {
    return Math.max(0, Math.min(3, this.save.data.signalLights))
  }

  private beginSignal(replay: boolean): void {
    if (this.save.data.theme !== 'neon') return
    const at = replay ? 0 : this.signalLights()
    if (at >= 3) this.startFlow({ kind: 'signal-result' })
    else this.startFlow({ kind: 'signal', at, replay, answered: false, ok: false })
  }

  private deskUnlocked(): boolean {
    return this.save.data.theme === 'neon' && this.save.data.signalLights === 3
  }

  private deskCases(): number {
    return Math.max(0, Math.min(2, this.save.data.deskCases))
  }

  private deskText(key: string, vars: Record<string, string | number> = {}): string {
    return this.t(key, Object.fromEntries(Object.entries(vars).map(([name, value]) => [name, typeof value === 'number' ? this.i18n.n(value) : value])))
  }

  private beginDesk(replay = false): void {
    if (!this.deskUnlocked()) return
    const count = this.deskCases()
    this.openDeskCase(replay || count >= 2 ? 0 : count, replay || count >= 2)
  }

  private openDeskCase(at: number, replay: boolean): void {
    if (!this.deskUnlocked() || !DESK_CASES[this.i18n.locale][at]) return
    this.startFlow({ kind: 'desk-case', at, replay, opened: [], expanded: [], verdict: null, ok: false, feedback: '' })
  }

  private toggleDeskSource(id: DeskSourceId): void {
    const f = this.flow
    if (this.screen !== 'dialog' || f?.kind !== 'desk-case' || !this.deskUnlocked()) return
    const c = DESK_CASES[this.i18n.locale][f.at]
    const source = c.sources.find(s => s.id === id)
    if (!source) return
    const wasExpanded = f.expanded.includes(id)
    f.expanded = wasExpanded ? f.expanded.filter(s => s !== id) : [...f.expanded, id]
    if (!f.opened.includes(id)) f.opened.push(id)
    updateVerificationDeskView(this.q('.dialog-body'), (key, vars) => this.deskText(key, vars), c, f)
    this.audio.play('ui')
    if (!wasExpanded) this.speak(`${source.source}. ${source.detail}`)
  }

  private judgeDesk(verdict: Verdict): void {
    const f = this.flow
    if (this.screen !== 'dialog' || f?.kind !== 'desk-case' || f.ok || !this.deskUnlocked()) return
    const c = DESK_CASES[this.i18n.locale][f.at]
    const result = assessDeskCase(c, f.opened, verdict)
    f.verdict = result === 'unread' ? null : verdict
    f.ok = result === 'solved'
    f.feedback = result === 'unread' ? this.t('desk.needSources') : result === 'retry' ? c.retry : ''
    // Correct current cases persist immediately. Replay never rewrites any save field.
    if (f.ok && !f.replay && f.at === this.deskCases()) {
      this.save.update({ deskCases: Math.min(2, f.at + 1) })
    }
    updateVerificationDeskView(this.q('.dialog-body'), (key, vars) => this.deskText(key, vars), c, f)
    this.audio.play(f.ok ? 'correct' : 'wrong')
    this.speak(f.ok ? c.why : f.feedback)
    if (f.ok) requestAnimationFrame(() => {
      if (this.flow === f && this.input.method !== 'touch') this.q<HTMLElement>('[data-action="desk-next"]').focus({ preventScroll: true })
    })
  }

  private nextDesk(): void {
    const f = this.flow
    if (f?.kind !== 'desk-case' || !f.ok || !this.deskUnlocked()) return
    if (f.at + 1 < DESK_CASES[this.i18n.locale].length) this.openDeskCase(f.at + 1, f.replay)
    else this.startFlow({ kind: 'desk-result' })
  }

  /** Lens state exists only in the open flow; it never touches saves, lamps or XP. */
  private toggleLens(id: LensSpot): void {
    const f = this.flow
    if (this.screen !== 'dialog' || f?.kind !== 'lens-edit') return
    f.mask = toggleLensSpot(f.mask, id)
    f.feedback = ''
    updatePrivacyLensView(this.q('.dialog-body'), key => this.t(key), f.mask, false)
    this.audio.play('ui')
    this.speak(`${this.t(`lens.spot.${id}`)}: ${this.t(f.mask.includes(id) ? 'lens.hidden' : 'lens.visible')}`)
  }

  private checkLens(): void {
    const f = this.flow
    if (f?.kind !== 'lens-edit') return
    const missing = missingLensSpots(f.mask)
    if (missing.length) {
      const items = missing.map(id => this.t(`lens.spot.${id}`)).join(this.i18n.locale === 'ar' ? '، ' : ', ')
      f.feedback = this.t('lens.missing', { items })
      updatePrivacyLensView(this.q('.dialog-body'), key => this.t(key), f.mask, false, f.feedback)
      this.audio.play('wrong')
      this.speak(f.feedback)
      return
    }
    this.audio.play('correct')
    this.startFlow({ kind: 'lens-preview', mask: [...f.mask] })
  }

  private isHubActivityFlow(): boolean {
    const kind = this.flow?.kind
    return kind === 'district' || isThemeActivity(kind) || kind === 'signal-intro' || kind === 'signal' || kind === 'signal-result' || kind === 'lens-edit' || kind === 'lens-preview' || kind === 'desk-case' || kind === 'desk-result'
  }

  private renderSignalCircuit(): void {
    const slot = this.root.querySelector('.signal-circuit')
    if (!slot) return
    const lights = this.signalLights()
    const at = this.flow?.kind === 'signal' ? this.flow.at : -1
    slot.innerHTML = `<p class="signal-progress" role="status"></p><ol class="signal-lamps">${SIGNAL_ROUNDS[this.i18n.locale].map((_, k) => `<li data-signal-lamp="${k}" data-lit="${k < lights}" class="${k < lights ? 'is-lit' : ''} ${k === at ? 'is-current' : ''}" ${k === at ? 'aria-current="step"' : ''}><i class="signal-lamp" aria-hidden="true">${k < lights ? ICON.check : this.i18n.n(k + 1)}</i><b></b><small></small></li>`).join('')}</ol>`
    slot.querySelector('.signal-progress')!.textContent = this.t('signal.progress', { n: this.i18n.n(lights), m: this.i18n.n(3) })
    slot.querySelectorAll('.signal-lamps li').forEach((el, k) => {
      el.querySelector('b')!.textContent = `${this.i18n.n(k + 1)} · ${SIGNAL_ROUNDS[this.i18n.locale][k].title}`
      el.querySelector('small')!.textContent = this.t(k < lights ? 'signal.lit' : 'signal.unlit')
    })
  }

  private unmountActivity(): void {
    if (!this.releaseActivity) return
    this.releaseActivity()
    this.releaseActivity = null
    window.speechSynthesis?.cancel()
  }

  private applyDistrictAction(flow: Extract<Flow, { kind: 'district' }>, action: DistrictAction): DistrictProgress {
    const current = this.save.data.district
    if (this.flow !== flow || this.screen !== 'dialog' || !this.isDistrict() || !action || typeof action !== 'object') return current
    // A mounted place cannot inspect another clue or complete another mission.
    const valid = action.type === 'inspect' ? action.stop === flow.stop
      : action.type === 'repair' ? flow.stop === 'sign'
      : action.type === 'finish' ? action.place === flow.stop : false
    if (!valid) return current
    const next = advanceDistrict(current, action)
    if (next !== current) {
      this.save.update({ district: next })
      this.refreshDistrictSurfaces()
    }
    return this.save.data.district
  }

  private renderFlow(): void {
    this.unmountActivity()
    const f = this.flow
    const body = this.q('.dialog-body')
    const card = this.q('.dialog-card')
    const wasLens = card.dataset.kind?.startsWith('lens-')
    const scrollTop = card.scrollTop
    card.dataset.kind = f?.kind ?? ''
    if (!f) return
    if (f.kind === 'district') {
      if (!this.isDistrict() || !isDistrictStop(f.stop)) { this.endFlow(); return }
      card.scrollTop = 0
      const mount = ['studio', 'garden', 'clinic', 'club', 'keyshop'].includes(f.stop) ? mountStreetView : mountDistrictView
      this.releaseActivity = mount(body, {
        stop: f.stop,
        theme: this.save.data.theme,
        locale: this.i18n.locale,
        state: this.save.data.district,
        apply: (action: DistrictAction) => this.applyDistrictAction(f, action),
        exit: () => { if (this.flow === f && this.screen === 'dialog') this.endFlow() },
        narrate: (text: string, force = false) => {
          if (this.flow !== f || this.screen !== 'dialog' || !this.isDistrict()) return
          if (force) this.speakForce(text)
          else this.speak(text)
        },
      })
      const heading = body.querySelector<HTMLElement>('h2')
      if (heading) heading.id = 'dialog-title'
      requestAnimationFrame(() => {
        if (this.flow !== f || this.screen !== 'dialog' || this.input.method === 'touch') return
        this.navItems()[0]?.focus({ preventScroll: true })
      })
      return
    }
    if (isThemeActivity(f.kind)) {
      const activity = THEME_ACTIVITIES[f.kind]
      card.scrollTop = 0
      this.releaseActivity = activity.mount(body, this.i18n.locale, {
        narrate: (text: string, force = false) => {
          if (this.flow !== f || this.screen !== 'dialog') return
          if (force) this.speakForce(text)
          else this.speak(text)
        },
        complete: () => {
          if (this.flow !== f || this.screen !== 'dialog' || this.save.data.theme !== activity.theme) return
          if (!this.save.data[activity.flag]) this.save.update({ [activity.flag]: true })
        },
        exit: () => { if (this.flow === f && this.screen === 'dialog') this.endFlow() },
      })
      return
    }
    const head = (kicker: string, title: string, emoji = '') => `<div class="d-head">${emoji ? `<span class="d-emoji">${emoji}</span>` : ''}<div><small>${kicker}</small><h2 id="dialog-title">${title}</h2></div><button class="d-speak" data-action="speak" aria-label="${this.t('quiz.readAloud')}">${ICON.speaker}</button></div>`
    const dots = (n: number, at: number, states: string[] = []) => `<div class="d-dots">${Array.from({ length: n }, (_, k) => `<i class="${k === at ? 'is-now' : ''} ${states[k] ?? ''}"></i>`).join('')}</div>`
    let html = ''
    const texts: string[] = []

    if (f.kind === 'desk-case' || f.kind === 'desk-result') {
      body.innerHTML = head(this.t('desk.kicker'), this.t('desk.title')) + '<div class="desk-view-slot"></div>'
      body.querySelector('.d-speak')?.setAttribute('data-nav', '')
      const host = body.querySelector<HTMLElement>('.desk-view-slot')!
      if (f.kind === 'desk-case') {
        const c = DESK_CASES[this.i18n.locale][f.at]
        renderVerificationDeskView(host, (key, vars) => this.deskText(key, vars), c, f, f.at, DESK_CASES[this.i18n.locale].length)
        this.speak([c.title, c.claim, this.t('desk.instructions')].join('. '))
      } else {
        renderVerificationDeskResult(host, (key, vars) => this.deskText(key, vars))
        this.speak(`${this.t('desk.done')}. ${this.t('desk.doneBody')}`)
      }
      card.scrollTop = 0
      requestAnimationFrame(() => {
        if (this.flow !== f) return
        const first = body.querySelector<HTMLElement>(f.kind === 'desk-case' ? '[data-desk-source]' : '.desk-actions .btn-primary')
        if (first && this.input.method !== 'touch') first.focus({ preventScroll: true })
      })
      return
    }

    if (f.kind === 'lens-edit' || f.kind === 'lens-preview') {
      const preview = f.kind === 'lens-preview'
      body.innerHTML = head(this.t('lens.kicker'), this.t(preview ? 'lens.preview' : 'lens.title')) + '<div class="lens-view-slot"></div>'
      body.querySelector('.d-speak')?.setAttribute('data-nav', '')
      renderPrivacyLensView(body.querySelector<HTMLElement>('.lens-view-slot')!, key => this.t(key), f.mask, preview, preview ? '' : f.feedback)
      if (wasLens) card.scrollTop = scrollTop
      this.speak([this.t('lens.title'), this.t(preview ? 'lens.ready' : 'lens.instruction'), this.t('lens.privacy')].join('. '))
      requestAnimationFrame(() => {
        if (this.flow !== f) return
        const first = body.querySelector<HTMLElement>(preview ? '[data-action="lens-edit"]' : '[data-lens-spot]')
        if (first && this.input.method !== 'touch') first.focus({ preventScroll: true })
      })
      return
    }

    if (f.kind === 'signal-intro') {
      const lights = this.signalLights()
      const action = lights >= 3 ? 'signal-replay' : lights > 0 ? 'signal-resume' : 'signal-start'
      const label = lights >= 3 ? 'signal.replay' : lights > 0 ? 'signal.resume' : 'signal.start'
      html = head(this.t('signal.eyebrow'), this.t('signal.title'))
        + `<div class="signal-circuit"></div><p class="d-setup signal-intro"></p><div class="d-actions"><button data-nav class="btn btn-primary" data-action="${action}"><span>${this.t(label)}</span></button><button type="button" data-nav class="btn" data-action="lens-open"><span>${this.t('lens.title')}</span></button><button data-nav class="btn" data-action="signal-exit"><span>${this.t('signal.exit')}</span></button></div>`
      texts.push(this.t('signal.intro'))
    } else if (f.kind === 'signal') {
      const round = SIGNAL_ROUNDS[this.i18n.locale][f.at]
      html = head(`${this.t('signal.eyebrow')} · ${this.i18n.n(f.at + 1)} / ${this.i18n.n(3)}`, this.t('signal.title'))
        + `<div class="signal-circuit"></div><p class="d-question signal-round-title"></p><p class="d-setup"></p><div class="d-opts-slot"></div><div class="d-feedback"></div><div class="signal-exit-row"><button data-nav class="btn btn-small" data-action="signal-exit"><span>${this.t('signal.exit')}</span></button></div>`
      texts.push(round.setup)
    } else if (f.kind === 'signal-result') {
      html = head(this.t('signal.eyebrow'), this.t('signal.done'))
        + `<div class="signal-celebration" aria-hidden="true"><i>${ICON.check}</i><span></span><span></span><span></span></div><div class="signal-circuit"></div><p class="d-setup signal-result-body"></p><div class="d-actions"><button data-nav class="btn btn-primary" data-action="signal-exit"><span>${this.t('signal.exit')}</span></button><button data-nav class="btn" data-action="signal-replay"><span>${this.t('signal.replay')}</span></button><button type="button" data-nav class="btn" data-action="lens-open"><span>${this.t('lens.title')}</span></button></div>`
      texts.push(this.t('signal.doneBody'))
    } else if (f.kind === 'decision') {
      const spec = ISLANDS[f.island]
      const d = spec.decisions[f.order[f.at]]
      html = head(`${spec.emoji} ${spec.name} · ${this.t('decision.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.order.length) })}`, d.title, '✉️')
        + `<div class="d-scene"><p class="d-setup"></p></div><p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback"></div>`
        + dots(f.order.length, f.at)
      texts.push(d.setup, d.question)
    } else if (f.kind === 'quiz') {
      const spec = ISLANDS[f.island]
      const item = f.qs[f.at]
      html = head(`${spec.emoji} ${this.t('quiz.title')} · ${this.t('quiz.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.qs.length) })}`, spec.topic, '❓')
        + `<div class="quiz-timer"><i></i><small>${this.t('quiz.speed')}</small></div><p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback"></div>`
        + dots(f.qs.length, f.at)
      texts.push(item.q.q)
      f.shownAt = performance.now()
    } else if (f.kind === 'boss-intro') {
      html = head(this.t('boss.subtitle'), this.t('boss.title'), '😈')
        + `<img class="boss-portrait" data-portrait="haku" src="./ui/portrait-haku-story.webp" alt=""><p class="d-setup boss-quote"></p>`
        + `<ol class="boss-phases"><li><b>${this.t('boss.phase1')}</b><span>${this.t('boss.phase1.desc')}</span></li><li><b>${this.t('boss.phase2')}</b><span>${this.t('boss.phase2.desc')}</span></li><li><b>${this.t('boss.phase3')}</b></li></ol>`
        + `<div class="d-actions"><button data-nav class="btn btn-primary" data-action="boss-go"><span>${this.t('boss.go')}</span></button><button data-nav class="btn" data-action="flow-close"><span>${this.t('menu.back')}</span></button></div>`
      texts.push(BOSS.intro)
    } else if (f.kind === 'boss-quiz') {
      const q = BOSS.quiz[f.at]
      html = head(`${this.t('boss.phase2')} · ${this.t('boss.shield', { n: this.i18n.n(f.at) })}`, this.t('boss.title'), '🛡️')
        + `<div class="boss-shield">${Array.from({ length: 3 }, (_, k) => `<i class="${k < f.at ? 'is-broken' : ''}">${ICON.shield}</i>`).join('')}</div><p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback"></div>`
      texts.push(q.q)
    } else if (f.kind === 'victory') {
      html = head(this.t('boss.phase3'), this.t('boss.win'), '🏆')
        + `<div class="victory-burst" aria-hidden="true">${ICON.star}${ICON.star}${ICON.star}</div><div class="victory-pair"><img data-portrait="${this.save.data.hero}" src="./ui/portrait-${this.save.data.hero}-story.webp" alt=""><img data-portrait="rafeeq" src="./ui/portrait-rafeeq-story.webp" alt=""></div><p class="d-setup"></p>`
        + `<p class="d-note">${f.rank >= 0 ? this.t('victory.board') : ''}</p>`
        + `<div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('victory.keep')}</span></button><button data-nav class="btn" data-action="open-heroes"><span>${this.t('menu.heroes')}</span></button></div>`
      texts.push(BOSS.finale)
    } else if (f.kind === 'island-done') {
      const spec = ISLANDS[f.island]
      const p = this.progress.island(f.island)
      const n = islandStars(p, spec.decisions.length, spec.quiz.length)
      const next = ISLANDS[f.island + 1]
      const lines = [
        [true, this.t('island.star1')],
        [p.quizBest >= spec.quiz.length, this.t('island.star2')],
        [p.letters.length >= LETTERS_PER_ISLAND, this.t('island.star3')],
      ] as const
      html = head(spec.name, this.t('island.done'), spec.emoji)
        + `<div class="big-stars">${[0, 1, 2].map(k => `<i class="${k < n ? 'is-on' : ''}" style="animation-delay:${0.2 + k * 0.2}s">${ICON.star}</i>`).join('')}</div>`
        + `<ul class="star-list">${lines.map(([ok, txt]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? ICON.check : ICON.star}</i>${txt}</li>`).join('')}</ul>`
        + `<div class="learn-box"><b>${this.t('island.learned')}</b><ul class="learn-list">${spec.decisions.map(() => `<li>${ICON.check}<span></span></li>`).join('')}</ul></div>`
        + `<p class="d-note">${next ? this.t('island.unlock', { name: `${next.emoji} ${next.name}` }) : this.t('island.boss')}</p>`
        + `<p class="d-note">${this.t('island.starsTotal', { n: this.i18n.n(totalStars(this.save.data)), m: this.i18n.n(ISLANDS.length * 3) })}</p>`
        + `<div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`
    } else if (f.kind === 'challenge') {
      const item = CHALLENGE[f.order[f.at]]
      html = head(`${this.t('challenge.title')} · ${this.t('challenge.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.order.length) })}`, this.t('challenge.left', { n: this.i18n.n(f.order.length - f.at) }), '🕵️')
        + `<div class="quiz-timer challenge-timer"><i></i></div><p class="d-note challenge-hint"></p>`
        + `<div class="challenge-msg"><p class="d-question"></p></div>`
        + `<div class="d-opts-slot"></div><div class="d-feedback"></div>`
        + dots(f.order.length, f.at)
      texts.push(item.text)
      f.deadline = performance.now() + CHALLENGE_SECONDS * 1000
      this.lastTickSecond = 0
    } else if (f.kind === 'challenge-result') {
      const perfect = f.correct === f.total
      html = head(this.t('challenge.title'), perfect ? this.t('challenge.perfect') : this.t('challenge.done', { n: this.i18n.n(f.correct), m: this.i18n.n(f.total) }), perfect ? '🏆' : '🕵️')
        + `<p class="d-note">${this.t('challenge.best', { n: this.i18n.n(f.best), m: this.i18n.n(f.total) })}</p>`
        + `<p class="d-note">${this.t('xp.gain', { n: this.i18n.n(challengeXp(f.correct)) })}</p>`
        + `<div class="d-actions"><button data-nav class="btn btn-primary" data-action="challenge-again"><span>${this.t('challenge.again')}</span></button><button data-nav class="btn" data-action="flow-close"><span>${this.t('challenge.exit')}</span></button></div>`
    } else if (f.kind === 'bonus') {
      const spec = ISLANDS[f.island]
      html = head(`${this.t('bonus.title')} · ${spec.name}`, spec.topic, '❓')
        + `<p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback"></div>`
        + `<p class="d-note">${this.t('bonus.offer', { n: this.i18n.n(BONUS_XP) })} · ${this.t('bonus.note')}</p>`
      texts.push(spec.bonus.q)
    } else if (f.kind === 'info') {
      html = head('', f.title, '🦉') + `<p class="d-setup"></p><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`
      texts.push(f.body)
    }
    body.innerHTML = html
    if (f.kind === 'signal-intro' || f.kind === 'signal' || f.kind === 'signal-result') {
      this.renderSignalCircuit()
      body.querySelector('.d-setup')!.textContent = texts[0]
      if (f.kind === 'signal') body.querySelector('.signal-round-title')!.textContent = SIGNAL_ROUNDS[this.i18n.locale][f.at].title
      // Include the read-aloud control in Signal Station's keyboard/gamepad focus order.
      body.querySelector('.d-speak')?.setAttribute('data-nav', '')
    }
    if (f.kind === 'signal-intro' || f.kind === 'signal-result') {
      renderVerificationDeskInvitation(body, (key, vars) => this.deskText(key, vars), this.deskCases(), this.deskUnlocked())
    }
    if (f.kind === 'island-done') {
      this.audio.play('star')
      // Recap concrete actions rather than the names of the scenarios.
      body.querySelectorAll<HTMLElement>('.learn-list li span').forEach((el, k) => {
        el.textContent = ISLANDS[f.island].decisions[k]?.tip ?? ''
      })
    }
    // Player-visible content assigned as text, never HTML.
    const setup = body.querySelector('.d-setup')
    const question = body.querySelector('.d-question')
    if (f.kind === 'decision' || f.kind === 'boss-intro' || f.kind === 'victory' || f.kind === 'info') {
      if (setup) setup.textContent = texts[0]
      if (question && texts[1]) question.textContent = texts[1]
    } else if (question && f.kind !== 'signal') question.textContent = texts[0]
    if (f.kind === 'challenge') {
      const hint = body.querySelector('.challenge-hint')
      if (hint) hint.textContent = this.t('challenge.hint')
    }
    this.refreshPortraits()
    this.renderOptions(-1)
    if (f.kind === 'challenge') this.renderChallengeButtons()
    this.speak(texts.join('. '))
    requestAnimationFrame(() => {
      const isSignal = f.kind === 'signal-intro' || f.kind === 'signal' || f.kind === 'signal-result'
      const first = isSignal ? body.querySelector<HTMLElement>('.opt:not(:disabled), .d-actions .btn-primary') ?? this.navItems()[0] : this.navItems()[0]
      if (first && this.input.method !== 'touch') first.focus({ preventScroll: true })
    })
  }

  private currentOptions(): Option[] | null {
    const f = this.flow
    if (!f) return null
    // Fixed content ordering is intentional: feedback, retry and future visits never move a choice.
    if (f.kind === 'signal') return SIGNAL_ROUNDS[this.i18n.locale][f.at].options
    if (f.kind === 'decision') {
      const k = f.order[f.at]
      // The seed lives with the visit: drawing feedback or retrying never moves the choices.
      return shuffled(ISLANDS[f.island].decisions[k].options, f.seed + k * 31)
    }
    if (f.kind === 'quiz') return f.qs[f.at].opts
    if (f.kind === 'boss-quiz') return f.opts
    if (f.kind === 'bonus') return f.opts
    return null
  }

  /** The two big answers for Haku's challenge: fake or real. */
  private renderChallengeButtons(): void {
    const f = this.flow
    const slot = this.root.querySelector('.d-opts-slot')
    if (!f || f.kind !== 'challenge' || !slot) return
    slot.innerHTML = `<div class="opts opts-pair">
      <button data-nav class="opt opt-fake" data-challenge="fake" ${f.answered ? 'disabled' : ''}><i>${ICON.cross}</i><span></span></button>
      <button data-nav class="opt opt-real" data-challenge="real" ${f.answered ? 'disabled' : ''}><i>${ICON.check}</i><span></span></button>
    </div>`
    const labels = slot.querySelectorAll('.opt span')
    if (labels[0]) labels[0].textContent = this.t('challenge.fake')
    if (labels[1]) labels[1].textContent = this.t('challenge.real')
  }

  /** Judge the current challenge message; `saidFake` is the player's answer. */
  private judgeChallenge(saidFake: boolean): void {
    const f = this.flow
    if (!f || f.kind !== 'challenge' || f.answered) return
    const item = CHALLENGE[f.order[f.at]]
    const right = saidFake === item.fake
    f.answered = true
    f.saidFake = saidFake
    if (right) f.correct += 1
    this.audio.play(right ? 'correct' : 'wrong')
    const last = f.at >= f.order.length - 1
    const fb = this.q('.d-feedback')
    fb.innerHTML = `<div class="fb ${right ? 'fb-right' : 'fb-wrong'}"><b>${right ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
    fb.querySelector('p')!.textContent = item.fake ? this.t('challenge.wasFake') : this.t('challenge.wasReal')
    this.renderChallengeButtons()
    requestAnimationFrame(() => this.q<HTMLElement>('.d-feedback .btn')?.focus({ preventScroll: true }))
  }

  private renderOptions(picked: number): void {
    const slot = this.root.querySelector('.d-opts-slot')
    const list = this.currentOptions()
    const f = this.flow
    if (!slot || !list || !f) return
    const answered = 'answered' in f && f.answered
    slot.innerHTML = `<div class="opts">${list.map((o, k) => {
      const state = answered ? (o.correct ? 'is-right' : k === picked ? 'is-wrong' : 'is-dim') : ''
      const mark = answered && (o.correct || k === picked) ? `<i>${o.correct ? ICON.check : ICON.cross}</i>` : `<i class="opt-n">${f.kind === 'signal' ? this.i18n.n(k + 1) : this.optLetter(k)}</i>`
      return `<button data-nav class="opt ${state}" data-opt="${k}" ${answered ? 'disabled' : ''}>${mark}<span></span></button>`
    }).join('')}</div>`
    slot.querySelectorAll('.opt span').forEach((el, k) => (el.textContent = list[k].text))
  }

  private pick(k: number): void {
    const f = this.flow
    const list = this.currentOptions()
    if (!f || !list || !('answered' in f) || f.answered) return
    const o = list[k]
    if (!o) return
    f.answered = true
    this.audio.play(o.correct ? 'correct' : 'wrong')
    const fb = this.q('.d-feedback')
    let actions = ''
    if (f.kind === 'signal') {
      f.ok = o.correct
      // Persist on the correct answer, before Next or Exit. Replay never rewrites saved lamps.
      if (o.correct && !f.replay && f.at === this.signalLights()) {
        this.save.update({ signalLights: Math.min(3, this.signalLights() + 1) })
      }
      const label = o.correct ? (f.at >= 2 ? 'signal.finish' : 'signal.next') : 'signal.retry'
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}" role="status"><b>${this.t(o.correct ? 'decision.right' : 'decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="${o.correct ? 'signal-next' : 'signal-retry'}"><span>${this.t(label)}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
      this.renderSignalCircuit()
    } else if (f.kind === 'decision') {
      const spec = ISLANDS[f.island]
      const d = spec.decisions[f.order[f.at]]
      if (!f.review) this.progress.decide(f.island, d.id, o.correct)
      const last = f.at >= f.order.length - 1
      actions = o.correct
        ? `<button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('menu.resume') : this.t('decision.next')}</span></button>`
        : `<button data-nav class="btn btn-primary" data-action="flow-retry"><span>${this.t('decision.retry')}</span></button>`
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p>${o.correct ? `<p class="fb-tip">🦉 </p>` : ''}</div><div class="d-actions">${actions}</div>`
      fb.querySelector('p')!.textContent = o.feedback
      const tip = fb.querySelector('.fb-tip')
      if (tip) tip.textContent = `🦉 ${d.tip}`
    } else if (f.kind === 'quiz') {
      const secs = (performance.now() - f.shownAt) / 1000
      const pts = quizPoints(o.correct, secs)
      this.progress.answer(o.correct, f.island)
      if (o.correct) {
        f.correct += 1
        f.speed += pts.speed
        if (f.correct === 3 || f.correct === 5) this.audio.play('combo')
        this.progress.addXp(pts.xp, 'quiz')
      }
      const last = f.at >= f.qs.length - 1
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${o.correct ? `${this.t('decision.right')} ${pts.speed ? this.t('quiz.bonus', { n: this.i18n.n(pts.speed) }) : ''}` : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
    } else if (f.kind === 'bonus') {
      // The "get it right once" hint has done its job; the answer card takes over.
      this.root.querySelector('.dialog-card[data-kind="bonus"] .d-note')?.remove()
      const id = ISLANDS[f.island].id
      const first = !this.save.data.bonus.includes(id)
      f.ok = o.correct
      if (o.correct && first) {
        this.save.update({ bonus: [...this.save.data.bonus, id] })
        this.progress.addXp(BONUS_XP, 'bonus')
        this.audio.play('win')
      }
      const note = o.correct && first ? this.t('xp.gain', { n: this.i18n.n(BONUS_XP) }) : o.correct ? this.t('bonus.done') : ''
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p>${note ? `<p class="fb-tip"></p>` : ''}</div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${this.t('menu.resume')}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
      const tip = fb.querySelector('.fb-tip')
      if (tip) tip.textContent = note
    } else if (f.kind === 'boss-quiz') {
      f.ok = o.correct
      this.progress.answer(o.correct, -1)
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="${o.correct ? 'flow-next' : 'flow-retry'}"><span>${o.correct ? (f.at >= 2 ? this.t('boss.phase3') : this.t('quiz.next')) : this.t('decision.retry')}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
    }
    this.renderOptions(k)
    this.speak(o.feedback)
    requestAnimationFrame(() => this.q<HTMLElement>('.d-feedback .btn')?.focus({ preventScroll: true }))
  }

  private flowNext(): void {
    const f = this.flow
    if (!f) return
    if (f.kind === 'signal') {
      if (!f.answered || !f.ok) return
      if (f.at < 2) this.startFlow({ kind: 'signal', at: f.at + 1, replay: f.replay, answered: false, ok: false })
      else {
        this.audio.play('win')
        this.startFlow({ kind: 'signal-result' })
      }
      return
    }
    if (f.kind === 'challenge') {
      if (f.at < f.order.length - 1) {
        f.at += 1
        f.answered = false
        this.renderFlow()
      } else {
        const total = f.order.length
        const challengeBestBefore = this.save.data.challengeBest
        this.progress.challengeFinished(f.correct)
        // Beating your own best is worth its own sound, even when the round was not perfect.
        this.audio.play(challengeBestBefore >= 0 && this.save.data.challengeBest > challengeBestBefore ? 'record' : 'correct')
        this.queue.unshift({ kind: 'challenge-result', correct: f.correct, total, best: this.save.data.challengeBest })
        this.endFlow()
      }
      return
    }
    if (f.kind === 'bonus') {
      this.endFlow()
      return
    }
    if (f.kind === 'decision') {
      if (f.at < f.order.length - 1) {
        f.at += 1
        f.answered = false
        this.renderFlow()
      } else {
        const p = this.progress.island(f.island)
        if (!f.review && p.quizBest < 0) this.queue.unshift({ kind: 'info', title: this.t('decision.title'), body: this.t('decision.done') })
        this.endFlow()
      }
    } else if (f.kind === 'quiz') {
      if (f.at < f.qs.length - 1) {
        f.at += 1
        f.answered = false
        this.renderFlow()
      } else {
        this.showQuizResult(f)
      }
    } else if (f.kind === 'boss-quiz') {
      if (f.at < BOSS.quiz.length - 1) {
        f.at += 1
        f.answered = false
        f.opts = shuffled(BOSS.quiz[f.at].options, 11 + f.at)
        this.audio.play('pop')
        this.renderFlow()
      } else {
        this.actions.bossWon()
        const rank = this.progress.recordHero()
        this.audio.play('win')
        this.startFlow({ kind: 'victory', rank })
      }
    }
  }

  private showQuizResult(f: Extract<Flow, { kind: 'quiz' }>): void {
    const n = f.qs.length
    const perfect = f.correct >= n
    const wasDone = this.progress.island(f.island).done
    const bestBefore = this.progress.island(f.island).quizBest
    this.progress.finishQuiz(f.island, f.correct)
    const beatBest = bestBefore >= 0 && this.progress.island(f.island).quizBest > bestBefore
    const body = this.q('.dialog-body')
    body.innerHTML = `<div class="d-head"><span class="d-emoji">${perfect ? '🏅' : '💪'}</span><div><small>${ISLANDS[f.island].name}</small><h2>${this.t('quiz.score', { c: this.i18n.n(f.correct), n: this.i18n.n(n) })}</h2></div></div>`
      + `<div class="big-stars">${Array.from({ length: n }, (_, k) => `<i class="${k < f.correct ? 'is-on' : ''}" style="animation-delay:${0.1 + k * 0.12}s">${ICON.shield}</i>`).join('')}</div>`
      + `<p class="d-setup">${perfect ? this.t('quiz.perfect') : this.t('quiz.good')}</p>`
      + (f.speed ? `<p class="d-note">${this.t('quiz.bonus', { n: this.i18n.n(f.speed) })}</p>` : '')
      + `<div class="d-actions">${perfect ? `<button data-nav class="btn btn-primary" data-action="bonus"><span>${this.t('bonus.offer', { n: this.i18n.n(BONUS_XP) })}</span></button>` : `<button data-nav class="btn" data-action="quiz-retake"><span>${this.t('quiz.retake')}</span></button>`}<button data-nav class="btn" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`
    this.audio.play(perfect ? 'win' : beatBest ? 'record' : 'correct')
    if (!wasDone && this.progress.island(f.island).done) this.queue.push({ kind: 'island-done', island: f.island })
    this.flow = { kind: 'info', title: '', body: '' }
    this.lastQuizIsland = f.island
    requestAnimationFrame(() => this.navItems()[0]?.focus({ preventScroll: true }))
  }

  private lastQuizIsland = 0

  frameDialog(): void {
    const f = this.flow
    if (f?.kind === 'challenge' && !f.answered && this.screen === 'dialog') {
      const left = (f.deadline - performance.now()) / 1000
      const bar = this.root.querySelector<HTMLElement>('.challenge-timer i')
      if (bar) bar.style.transform = `scaleX(${Math.max(0, left / CHALLENGE_SECONDS)})`
      const whole = Math.ceil(left)
      if (whole <= 3 && whole > 0 && whole !== this.lastTickSecond) {
        this.lastTickSecond = whole
        this.audio.play('tick')
      }
      if (left <= 0) {
        // Out of time counts as a miss, and the round moves on by itself.
        f.answered = true
        this.audio.play('oops')
        const fb = this.q('.d-feedback')
        const last = f.at >= f.order.length - 1
        fb.innerHTML = `<div class="fb fb-wrong"><b>${this.t('challenge.miss')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
        fb.querySelector('p')!.textContent = CHALLENGE[f.order[f.at]].fake ? this.t('challenge.wasFake') : this.t('challenge.wasReal')
        this.renderChallengeButtons()
      }
      return
    }
    if (f?.kind !== 'quiz' || f.answered || this.screen !== 'dialog') return
    if (++this.quizTick % 3) return
    const secs = (performance.now() - f.shownAt) / 1000
    const bar = this.root.querySelector<HTMLElement>('.quiz-timer i')
    if (bar) bar.style.transform = `scaleX(${Math.max(0, 1 - secs / 10)})`
    const left = Math.ceil(10 - secs)
    if (left <= 3 && left > 0 && left !== this.lastTickSecond) {
      this.lastTickSecond = left
      this.audio.play('tick')
    }
  }

  // ─── progress events ────────────────────────────────────────────────────

  private onProgress(e: ProgressEvent): void {
    if (this.isDistrict()) return
    if (e.type === 'xp' && (e.reason === 'shield' || e.reason === 'letter')) this.toast(this.t('xp.gain', { n: this.i18n.n(e.amount) }) + (e.reason === 'letter' ? ' ✉️' : ' 🛡️'), 'xp')
    if (e.type === 'level') {
      this.audio.play('level')
      this.toast(this.t('level.up', { n: this.i18n.n(e.level) }), 'level')
      if (e.level === OWL_JOIN_LEVEL) setTimeout(() => this.toast(this.t('owl.joined'), 'badge'), 1400)
    }
    if (e.type === 'badge') {
      const b = BADGES.find(x => x.id === e.id)
      if (b) {
        window.setTimeout(() => this.audio.play('badge'), 300)
        this.toast(`${b.emoji} ${this.t('badge.new', { name: b.name })}`, 'badge')
      }
    }
  }

  // ─── map / guide / heroes ───────────────────────────────────────────────

  private renderMap(): void {
    const d = this.save.data
    const district = this.isDistrict()
    const screen = this.q('.screen-map')
    screen.dataset.currentAdventure = district ? 'district' : 'classic'
    this.q('.screen-map .modal-title').textContent = this.t(district ? 'district.map' : 'map.title')
    this.q('.district-map').classList.toggle('is-hidden', !district)
    for (const el of this.qa('.screen-map .map-list, .screen-map .neon-route-key, .screen-map .badge-grid, .screen-map .sub-title, .screen-map [data-action="challenge"]')) el.classList.toggle('is-hidden', district)
    if (district) {
      // Use the actual walkable district coordinates: east is +X and north is -Z.
      const next = nextDistrictStop(d.district)
      const map = this.q('.district-map')
      map.innerHTML = `<p class="district-map-progress" role="status"></p><p class="district-map-objective"></p><div class="district-map-scroll" tabindex="0"><div class="district-map-plan"><svg viewBox="0 0 740 620" aria-hidden="true" class="district-map-roads"><path d="M80 94H660 M80 220H660 M80 337H660 M80 516H660 M180 70V550 M370 70V550 M560 70V550"/><path class="district-map-tramline" d="M64 337H676"/></svg><span class="district-map-north" aria-hidden="true">N ↑</span><ol class="district-map-stops">${DISTRICT_STOPS.map((stop, index) => {
        const [x, z] = DISTRICT_LAYOUT[stop]
        const done = districtStopDone(d.district, stop)
        return `<li data-district-stop="${stop}" class="district-map-stop ${done ? 'is-done' : ''} ${stop === next ? 'is-next' : ''}" style="--map-x:${((x + 29) / 58) * 100}%;--map-y:${((z + 28) / 56) * 100}%" ${stop === next ? 'aria-current="step"' : ''}><i aria-hidden="true">${done ? ICON.check : this.i18n.n(index + 1)}</i><b></b><small></small></li>`
      }).join('')}</ol></div></div><p class="district-map-help"></p>`
      map.querySelector('.district-map-progress')!.textContent = this.districtProgressText()
      map.querySelector('.district-map-objective')!.textContent = this.districtObjective()
      map.querySelector('.district-map-help')!.textContent = this.t('district.intro')
      for (const node of map.querySelectorAll<HTMLElement>('[data-district-stop]')) {
        const stop = node.dataset.districtStop as DistrictStop
        node.querySelector('b')!.textContent = this.t(`district.${stop}`)
        node.querySelector('small')!.textContent = this.t(districtStopDone(d.district, stop) ? 'district.done' : 'map.open')
      }
      this.q('.map-list').innerHTML = ''
      this.q('.badge-grid').innerHTML = ''
      return
    }
    const rows = ISLANDS.map((spec, i) => {
      const p = this.progress.island(i)
      const open = this.progress.unlocked(i)
      const n = islandStars(p, spec.decisions.length, spec.quiz.length)
      const state = p.done ? this.t('map.done') : open ? this.t('map.open') : this.t('map.locked')
      return `<li class="map-node ${p.done ? 'is-done' : open ? 'is-open' : 'is-locked'}" style="--c:${spec.color}">
        <span class="map-emoji">${open ? spec.emoji : ICON.lock}</span>
        <div class="map-info"><b>${spec.name}</b><small>${spec.topic} · ${state}</small>
          <div class="map-stats"><span>${ICON.shield} ${this.i18n.n(p.shields.length)}/${this.i18n.n(SHIELDS_PER_ISLAND)}</span><span>${ICON.letter} ${this.i18n.n(p.letters.length)}/${this.i18n.n(LETTERS_PER_ISLAND)}</span><span>✉️ ${this.i18n.n(p.decisions.length)}/${this.i18n.n(spec.decisions.length)} ${this.t('map.decisions')}</span><span>❓ ${p.quizBest >= 0 ? `${this.i18n.n(p.quizBest)}/${this.i18n.n(spec.quiz.length)}` : '—'}</span></div></div>
        <div class="map-stars">${[0, 1, 2].map(k => `<i class="${k < n ? 'is-on' : ''}">${ICON.star}</i>`).join('')}</div></li>`
    }).join('')
    const boss = d.bossDone ? this.t('map.bossDone') : this.progress.bossOpen ? this.t('map.bossOpen') : this.t('map.bossLocked')
    const challengeLine = d.challengeBest >= 0 ? this.t('challenge.best', { n: this.i18n.n(d.challengeBest), m: this.i18n.n(CHALLENGE.length) }) : this.t('challenge.locked')
    const challenge = `<li class="map-node map-challenge ${challengeUnlocked(d) ? 'is-open' : 'is-locked'}"><span class="map-emoji">${challengeUnlocked(d) ? '🕵️' : ICON.lock}</span><div class="map-info"><b>${this.t('challenge.title')}</b><small>${challengeLine}</small></div></li>`
    this.q('.map-list').innerHTML = rows + challenge + `<li class="map-node map-boss ${d.bossDone ? 'is-done' : this.progress.bossOpen ? 'is-open' : 'is-locked'}"><span class="map-emoji">${this.progress.bossOpen ? '😈' : ICON.lock}</span><div class="map-info"><b>${this.t('map.boss')}</b><small>${boss}</small></div></li>`
    if (d.theme === 'neon') {
      const hint = document.createElement('li')
      hint.className = 'signal-map-hint'
      const title = document.createElement('b')
      title.textContent = this.t('station.signal')
      const description = document.createElement('span')
      description.textContent = this.t('signal.mapHint')
      const status = document.createElement('small')
      status.textContent = this.t('signal.progress', { n: this.i18n.n(this.signalLights()), m: this.i18n.n(3) })
      hint.append(title, description, status)
      this.q('.map-list').prepend(hint)
    } else {
      const kind = d.theme === 'story' ? 'storybook' : 'paperpost'
      const entry = document.createElement('li')
      entry.className = 'theme-activity-hint'
      entry.dataset.mapActivity = kind
      const title = document.createElement('b')
      title.textContent = this.t(`station.${kind}`)
      const detail = document.createElement('span')
      detail.textContent = this.t(`activity.hint.${kind}`)
      const status = document.createElement('small')
      status.textContent = this.t(d[THEME_ACTIVITIES[kind].flag] ? 'activity.revisit' : 'activity.optional')
      entry.append(title, detail, status)
      this.q('.map-list').prepend(entry)
    }
    this.q('.badge-grid').innerHTML = BADGES.map(b => {
      const has = d.badges.includes(b.id)
      return `<li class="${has ? 'has' : ''}" title="${b.desc}"><span>${has ? b.emoji : '❔'}</span><b>${b.name}</b><small>${b.desc}</small>${has ? '' : `<em>${ICON.lock}</em>`}</li>`
    }).join('')
  }

  private renderGuide(): void {
    const d = this.save.data
    const acc = d.answered ? Math.round((d.correct / d.answered) * 100) : 0
    this.q('.guide-lessons').innerHTML = ISLANDS.map(s => `<li><b>${s.emoji} ${s.name} — ${s.topic}</b><p>${s.summary}</p></li>`).join('')
    this.q('.guide-tips').innerHTML = GUIDE_TIPS.map(t => `<li>${t}</li>`).join('')
    const rows = ISLANDS.map((s, i) => {
      const p = this.progress.island(i)
      const n = islandStars(p, s.decisions.length, s.quiz.length)
      return `<tr><td>${s.name}</td><td>${this.i18n.n(p.decisions.length)}/${this.i18n.n(s.decisions.length)}</td><td>${p.quizBest >= 0 ? `${this.i18n.n(p.quizBest)}/${this.i18n.n(s.quiz.length)}` : '—'}</td><td>${'★'.repeat(n)}${'☆'.repeat(3 - n)}</td></tr>`
    }).join('')
    const r = this.q('.guide-report')
    r.innerHTML = `<dl class="report-grid">
      <div><dt>${this.t('guide.player')}</dt><dd class="rp-name"></dd></div>
      <div><dt>${this.t('guide.level')}</dt><dd>${this.i18n.n(levelInfo(d.xp).level)} (${this.i18n.n(d.xp)} XP)</dd></div>
      <div><dt>${this.t('guide.accuracy')}</dt><dd>${this.i18n.pct(acc)} (${this.i18n.n(d.correct)}/${this.i18n.n(d.answered)})</dd></div>
      <div><dt>${this.t('guide.time')}</dt><dd>${formatClock(d.playSeconds)}</dd></div>
      <div><dt>${this.t('guide.badges')}</dt><dd>${this.i18n.n(d.badges.length)}/${this.i18n.n(BADGES.length)}</dd></div>
      ${accountsReady() ? `<div><dt>${this.t('account.row')}</dt><dd>${this.accounts.account ? this.t('account.connected', { name: this.accounts.account.nickname }) : this.t('account.none')}</dd></div>` : ''}
    </dl>
    <table class="report-table"><thead><tr><th>${this.t('guide.islands')}</th><th>${this.t('map.decisions')}</th><th>${this.t('map.quiz')}</th><th>${this.t('hud.stars')}</th></tr></thead><tbody>${rows}</tbody></table>`
    r.querySelector('.rp-name')!.textContent = d.playerName || '—'
    // The counts in the intro come from the content, so the guide cannot claim an old number of moments.
    const intro = this.q<HTMLElement>('.guide-intro')
    intro.textContent = this.t('guide.intro', { d: this.i18n.n(ISLANDS[0].decisions.length), q: this.i18n.n(ISLANDS[0].quiz.length) })
    // The privacy note follows the truth: on-device only, or on-device plus a nickname account.
    const privacy = this.q<HTMLElement>('.guide-privacy')
    const key = this.accounts.account ? 'guide.privacyAccount' : accountsReady() ? 'guide.privacyNoAccount' : 'guide.privacy'
    privacy.dataset.i18n = key
    privacy.textContent = this.t(key, { name: this.accounts.account?.nickname ?? '' })
  }

  /** The account screen: create, sign in with a code, or the connected state with the code. */
  private renderAccount(): void {
    const body = this.q('.account-body')
    const account = this.accounts.account
    if (!accountsReady()) {
      body.innerHTML = `<p class="d-note"></p>`
      body.querySelector('.d-note')!.textContent = this.t('account.notReady')
      return
    }
    if (account) {
      body.innerHTML = `<p class="d-setup"></p>
        <div class="account-code"><small></small><b></b></div>
        <p class="d-note"></p>
        <div class="d-actions">
          <button data-nav class="btn btn-small" data-action="account-copy"><span></span></button>
          <button data-nav class="btn btn-small" data-action="account-signout"><span></span></button>
          <button data-nav class="btn btn-small btn-danger" data-action="account-delete"><span></span></button>
        </div>`
      body.querySelector('.d-setup')!.textContent = this.t('account.connected', { name: account.nickname })
      body.querySelector('.account-code small')!.textContent = this.t('account.code')
      body.querySelector('.account-code b')!.textContent = account.code
      body.querySelector('.d-note')!.textContent = this.t('account.codeHelp')
      const [copy, out, del] = [...body.querySelectorAll<HTMLElement>('.d-actions button span')]
      copy.textContent = this.t('account.copy')
      out.textContent = this.t('account.signOut')
      del.textContent = this.t('account.delete')
      return
    }
    body.innerHTML = `<p class="d-note"></p>
      <p class="account-error is-hidden" role="alert"></p>
      <label class="nick"><span></span><input data-nav class="account-nick-input nick-input" type="text" maxlength="16" autocomplete="off" spellcheck="false"></label>
      <div class="d-actions"><button data-nav class="btn btn-primary" data-action="account-create"><span></span></button></div>
      <p class="d-note"></p>
      <label class="nick"><span></span><input data-nav class="account-code-input" type="text" maxlength="9" autocomplete="off" spellcheck="false"></label>
      <div class="d-actions"><button data-nav class="btn" data-action="account-signin"><span></span></button></div>`
    const notes = [...body.querySelectorAll<HTMLElement>('.d-note')]
    notes[0].textContent = this.t('account.intro')
    notes[1].textContent = this.t('account.orCode')
    const labels = [...body.querySelectorAll<HTMLElement>('.nick > span')]
    labels[0].textContent = this.t('account.nick')
    labels[1].textContent = this.t('account.code')
    const nickInput = body.querySelector<HTMLInputElement>('.account-nick-input')!
    nickInput.value = this.save.data.playerName
    nickInput.placeholder = this.t('hero.placeholder')
    body.querySelector<HTMLInputElement>('.account-code-input')!.placeholder = this.t('account.codePlaceholder')
    const [create, signIn] = [...body.querySelectorAll<HTMLElement>('.d-actions button span')]
    create.textContent = this.t('account.create')
    signIn.textContent = this.t('account.signIn')
  }

  private accountError(message: string): void {
    const el = this.q('.account-error')
    if (!el) return
    el.textContent = message
    el.classList.toggle('is-hidden', !message)
  }

  private async createAccount(): Promise<void> {
    const nickname = (this.q<HTMLInputElement>('.account-nick-input')?.value || this.save.data.playerName || '').trim()
    if (nickname.length < 2) return this.accountError(this.t('account.nickname'))
    this.accountError('')
    const res = await this.accounts.create(nickname)
    if (!res.ok) return this.accountError(this.t(res.error === 'offline' ? 'account.offline' : res.error === 'nickname' ? 'account.nickname' : 'account.notFound'))
    this.audio.play('badge')
    this.renderAccount()
    this.refreshAccountStatus()
  }

  private async signInAccount(): Promise<void> {
    const code = this.q<HTMLInputElement>('.account-code-input')?.value ?? ''
    this.accountError('')
    const res = await this.accounts.signIn(code)
    if (!res.ok) {
      const key = res.error === 'bad_code' ? 'account.badCode' : res.error === 'not_found' ? 'account.notFound' : 'account.offline'
      return this.accountError(this.t(key))
    }
    this.audio.play('badge')
    this.audio.play('level')
    this.renderAccount()
    this.refreshAccountStatus()
  }

  /** The little status label in Settings, and the hero button that opens the account screen. */
  refreshAccountStatus(): void {
    this.syncHeroSave()
    this.refreshPortraits()
    const account = this.accounts.account
    const el = this.root.querySelector('.account-status')
    if (el) el.textContent = account ? account.nickname : this.t('account.none')
    const hero = this.root.querySelector('.account-hero-label')
    if (hero) hero.textContent = account ? this.t('account.heroSignedIn', { name: account.nickname }) : this.t('account.create')
  }

  private renderHeroes(): void {
    const list = this.q('.board')
    const board = this.save.data.leaderboard
    if (board.length === 0) {
      list.innerHTML = `<li class="board-empty">${this.t('heroes.empty')}</li>`
      return
    }
    list.innerHTML = board.map((e, i) => `<li class="${e.name === this.save.data.playerName ? 'is-me' : ''}"><b>${this.i18n.n(i + 1)}</b><span class="board-name"></span><span>${formatClock(e.seconds)}</span><em>${this.i18n.n(e.score)}</em></li>`).join('')
    list.querySelectorAll('.board-name').forEach((el, i) => (el.textContent = board[i].name))
  }

  // ─── settings ───────────────────────────────────────────────────────────

  refreshSettings(): void {
    const d = this.save.data
    this.q<HTMLInputElement>('[name="musicVolume"]').value = String(d.musicVolume)
    this.q<HTMLInputElement>('[name="sfxVolume"]').value = String(d.sfxVolume)
    this.q<HTMLInputElement>('[name="sensitivity"]').value = String(d.sensitivity)
    for (const t of this.qa<HTMLButtonElement>('.toggle')) {
      const on = d[t.dataset.setting as 'muted'] === true
      t.setAttribute('aria-pressed', String(on))
      t.querySelector('span')!.textContent = on ? this.t('settings.on') : this.t('settings.off')
    }
    for (const b of this.qa<HTMLButtonElement>('.seg button')) {
      const key = b.parentElement!.dataset.setting as 'quality' | 'fontScale' | 'locale'
      const current = String(d[key])
      b.setAttribute('aria-pressed', String(b.dataset.value === current))
    }
    this.refreshAccountStatus()
    for (const r of this.qa<HTMLInputElement>('input[type="range"]')) r.style.setProperty('--fill', `${((Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min))) * 100}%`)
    this.renderThemes()
    this.renderAdventureModes()
    if (this.screen === 'title') this.renderTitle()
    if (this.screen === 'map') this.renderMap()
  }

  private refreshDistrictSurfaces(): void {
    this.updateHud(this.lastCompass, this.lastIsland, 0)
    this.renderHint()
    this.renderTitle()
    this.renderAdventureModes()
    this.renderMap()
  }

  // ─── narration ──────────────────────────────────────────────────────────

  private speak(text: string): void {
    if (!this.save.data.narration || this.save.data.muted || !('speechSynthesis' in window) || !text) return
    try {
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text.replace(/[«»]/g, ''))
      const lang = this.i18n.locale === 'en' ? 'en-GB' : 'ar-EG'
      u.lang = lang
      const voice = speechSynthesis.getVoices().find(v => v.lang.startsWith(lang.slice(0, 2)))
      if (voice) u.voice = voice
      u.rate = 0.95
      speechSynthesis.speak(u)
    } catch {
      // Narration is optional; the text stays on screen.
    }
  }

  // ─── events ─────────────────────────────────────────────────────────────

  private onClick(e: MouseEvent): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action], .toggle, .seg button, [data-opt], [data-hero], [data-settings-hero], [data-theme-pick], [data-adventure-mode], [data-challenge], [data-lens-spot], [data-desk-source]')
    if (!target || (target as HTMLButtonElement).disabled) return
    this.audio.unlock()
    if (target.dataset.adventureMode !== undefined) {
      const mode = target.dataset.adventureMode
      if ((this.screen !== 'title' && this.screen !== 'settings') || target.closest('[data-screen]')?.getAttribute('data-screen') !== this.screen || (mode !== 'district' && mode !== 'classic')) return
      if (mode !== (this.isDistrict() ? 'district' : 'classic')) {
        this.setPrompt(null)
        this.q('.owl-bubble').classList.remove('is-active')
        this.q('.banner').classList.remove('show')
        this.lastCompass = null
        this.lastIsland = -1
        this.actions.settings({ adventureMode: mode })
        this.refreshSettings()
        this.refreshDistrictSurfaces()
        this.audio.play('open')
      }
      return
    }
    if (target.dataset.deskSource !== undefined) {
      this.toggleDeskSource(target.dataset.deskSource)
      return
    }
    if (target.dataset.lensSpot !== undefined) {
      const id = target.dataset.lensSpot
      if (LENS_SPOTS.some(spot => spot === id)) this.toggleLens(id as LensSpot)
      return
    }
    if (target.dataset.challenge) return this.judgeChallenge(target.dataset.challenge === 'fake')
    if (target.dataset.opt !== undefined) return this.pick(Number(target.dataset.opt))
    if (target.dataset.settingsHero !== undefined) {
      if (this.screen !== 'settings' || !isHero(target.dataset.settingsHero)) return
      // Cosmetic switch only: never restart or rewrite the nickname/progress.
      this.actions.settings({ hero: target.dataset.settingsHero })
      this.syncHeroSave()
      this.audio.play('ui')
      return
    }
    if (target.dataset.hero !== undefined) {
      if (this.screen !== 'hero' || !isHero(target.dataset.hero)) return
      this.heroPick = target.dataset.hero
      this.refreshHeroSelection('initial')
      this.audio.play('ui')
      return
    }
    if (target.dataset.themePick) {
      this.actions.settings({ theme: target.dataset.themePick as ThemeId })
      this.refreshSettings()
      this.audio.play('open')
      return
    }
    if (target.matches('.toggle')) {
      const key = target.dataset.setting as 'muted' | 'invertY' | 'reducedMotion' | 'hints' | 'narration' | 'autoQuality'
      this.actions.settings({ [key]: !this.save.data[key] })
      this.refreshSettings()
      this.audio.play('ui')
      return
    }
    if (target.matches('.seg button')) {
      const key = target.parentElement!.dataset.setting
      if (key === 'quality') this.actions.settings({ quality: target.dataset.value as Quality })
      if (key === 'fontScale') this.actions.settings({ fontScale: Number(target.dataset.value) })
      if (key === 'locale' && target.dataset.value !== this.i18n.locale) {
        // Content and layout are built once per language, so switch by reloading.
        this.actions.settings({ locale: target.dataset.value as Locale })
        location.reload()
        return
      }
      this.refreshSettings()
      this.audio.play('ui')
      return
    }
    switch (target.dataset.action) {
      case 'play':
        if (this.save.data.started && this.save.data.playerName) this.actions.play()
        else this.push('hero')
        break
      case 'hero-go': this.confirmHero(); break
      case 'suggest': {
        const input = this.q<HTMLInputElement>('.nick-input')
        input.value = NICKS[Math.floor(Math.random() * NICKS.length)]
        input.removeAttribute('aria-invalid')
        this.q('.nick-error').classList.add('is-hidden')
        break
      }
      case 'resume': this.actions.resume(); break
      case 'quit': this.actions.quit(); break
      case 'settings': this.push('settings'); break
      case 'heroes': this.push('heroes'); break
      case 'map': this.push('map'); break
      case 'guide': this.push('guide'); break
      case 'print': window.print(); break
      case 'back': this.back(); break
      case 'pause': window.dispatchEvent(new CustomEvent('game:pause')); break
      case 'hud-map': window.dispatchEvent(new CustomEvent('game:map')); break
      case 'account': this.push('account'); break
      case 'account-create': void this.createAccount(); break
      case 'account-signin': void this.signInAccount(); break
      case 'account-copy': {
        const code = this.accounts.account?.code
        if (code) void navigator.clipboard?.writeText(code).then(() => this.toast(this.t('account.copied'), 'xp'))
        break
      }
      case 'account-signout':
        this.accounts.signOut()
        this.renderAccount()
        this.refreshAccountStatus()
        break
      case 'account-delete':
        if (window.confirm(this.t('account.deleteConfirm'))) {
          void this.accounts.remove().then(() => {
            this.renderAccount()
            this.refreshAccountStatus()
          })
        }
        break
      case 'bonus': this.startBonus(); break
      case 'challenge': this.startChallenge(); break
      case 'challenge-again': this.startChallenge(); break
      case 'desk-open':
        if (this.flow?.kind === 'signal-intro' || this.flow?.kind === 'signal-result') this.beginDesk()
        break
      case 'desk-confirmed': this.judgeDesk('confirmed'); break
      case 'desk-unverified': this.judgeDesk('unverified'); break
      case 'desk-next': this.nextDesk(); break
      case 'desk-back':
        if (this.flow?.kind === 'desk-case' || this.flow?.kind === 'desk-result') this.startFlow({ kind: 'signal-intro' })
        break
      case 'desk-again':
        if (this.flow?.kind === 'desk-result') this.beginDesk(true)
        break
      case 'lens-open':
        if (this.save.data.theme === 'neon' && (this.flow?.kind === 'signal-intro' || this.flow?.kind === 'signal-result')) this.startFlow({ kind: 'lens-edit', mask: [], feedback: '' })
        break
      case 'lens-check': this.checkLens(); break
      case 'lens-edit':
        if (this.flow?.kind === 'lens-preview') this.startFlow({ kind: 'lens-edit', mask: [...this.flow.mask], feedback: '' })
        break
      case 'lens-again':
        if (this.flow?.kind === 'lens-preview') this.startFlow({ kind: 'lens-edit', mask: [], feedback: '' })
        break
      case 'lens-back':
        if (this.flow?.kind === 'lens-edit' || this.flow?.kind === 'lens-preview') this.startFlow({ kind: 'signal-intro' })
        break
      case 'signal-start':
      case 'signal-resume':
        if (this.flow?.kind === 'signal-intro') this.beginSignal(false)
        break
      case 'signal-replay':
        if (this.signalLights() >= 3 && (this.flow?.kind === 'signal-intro' || this.flow?.kind === 'signal-result')) this.beginSignal(true)
        break
      case 'signal-next':
        if (this.flow?.kind === 'signal') this.flowNext()
        break
      case 'signal-retry': {
        const f = this.flow
        if (f?.kind === 'signal' && f.answered && !f.ok) {
          f.answered = false
          this.renderFlow()
        }
        break
      }
      case 'signal-exit':
        if (this.isHubActivityFlow()) this.endFlow()
        break
      case 'flow-next': this.flowNext(); break
      case 'flow-retry': {
        const f = this.flow
        if (f && 'answered' in f) {
          f.answered = false
          this.q('.d-feedback').innerHTML = ''
          this.renderOptions(-1)
          requestAnimationFrame(() => this.navItems()[0]?.focus({ preventScroll: true }))
        }
        break
      }
      case 'flow-close': this.endFlow(); break
      case 'quiz-retake': {
        this.queue = this.queue.filter(x => x.kind !== 'island-done')
        const spec = ISLANDS[this.lastQuizIsland]
        const seed = Date.now() & 0xffff
        this.startFlow({ kind: 'quiz', island: this.lastQuizIsland, qs: spec.quiz.map((q, k) => ({ q, opts: shuffled(q.options, seed + k * 31) })), at: 0, correct: 0, shownAt: performance.now(), answered: false, speed: 0 })
        break
      }
      case 'boss-go':
        this.flow = null
        this.show('hud')
        this.showBossHud(true)
        this.actions.startBoss()
        break
      case 'open-heroes': this.endFlow(); this.push('heroes'); break
      case 'speak': {
        this.speakForce(this.q('.dialog-body').innerText)
        break
      }
      case 'reset':
        if (window.confirm(this.t('settings.resetConfirm'))) this.actions.resetProgress()
        break
      case 'retry-boot': location.reload(); break
    }
  }

  private speakForce(text: string): void {
    const was = this.save.data.narration
    this.save.data.narration = true
    this.speak(text)
    this.save.data.narration = was
  }

  private onInput(e: Event): void {
    const el = e.target as HTMLInputElement
    if (el.matches('.nick-input') && el.value.trim().length >= 2) {
      this.q('.nick-error').classList.add('is-hidden')
      el.removeAttribute('aria-invalid')
    }
    if (el.type !== 'range') return
    el.style.setProperty('--fill', `${((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100}%`)
    this.actions.settings({ [el.name]: Number(el.value) } as Partial<SaveData>)
  }

  private onKey(e: KeyboardEvent): void {
    if (this.screen === 'hud' || this.screen === 'boot') return
    // Use the visual grid for arrow navigation, leaving Tab and confirmation native.
    if ((this.screen === 'hero' || this.screen === 'settings') && /^Arrow(Left|Right|Up|Down)$/.test(e.code)) {
      const card = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hero], [data-settings-hero]')
      const grid = card?.closest<HTMLElement>('.hero-cards')
      if (card && grid) {
        const cards = [...grid.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
        const at = cards.indexOf(card)
        if (at >= 0 && cards.length > 1) {
          const columns = cards.filter(item => Math.abs(item.offsetTop - cards[0].offsetTop) <= 1).length
          const stride = columns > 0 && columns < cards.length ? columns : 1
          const horizontal = getComputedStyle(grid).direction === 'rtl' ? -1 : 1
          const step = e.code === 'ArrowRight' ? horizontal : e.code === 'ArrowLeft' ? -horizontal : e.code === 'ArrowDown' ? stride : -stride
          e.preventDefault()
          cards[(at + step + cards.length) % cards.length].focus({ preventScroll: true })
          return
        }
      }
    }
    const typing = (e.target as HTMLElement).matches?.('input[type="text"]')
    if (this.screen === 'dialog' && !typing && /^Digit[1-4]$/.test(e.code)) {
      this.pick(Number(e.code.slice(5)) - 1)
      return
    }
    if (typing && e.code === 'Enter' && this.screen === 'hero') {
      e.preventDefault()
      this.confirmHero()
      return
    }
    const inHubActivity = this.screen === 'dialog' && this.isHubActivityFlow()
    if (inHubActivity && e.code === 'Tab') {
      // Trap Tab inside this dialog, including its read-aloud and Exit controls.
      const items = this.navItems()
      const at = items.indexOf(document.activeElement as HTMLElement)
      if ((e.shiftKey && at <= 0) || (!e.shiftKey && (at < 0 || at === items.length - 1))) {
        e.preventDefault()
        items[e.shiftKey ? items.length - 1 : 0]?.focus()
      }
    }
    if ((e.code === 'Escape' || (e.code === 'Backspace' && !typing)) && this.screen !== 'title') {
      if (inHubActivity) {
        e.preventDefault()
        this.input.consume('pause')
        this.endFlow()
        return
      }
      if (this.screen !== 'pause' && this.screen !== 'dialog') {
        e.preventDefault()
        this.input.consume('pause')
        this.back()
      }
      return
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      if (typing) return
      e.preventDefault()
      this.moveFocus(e.code === 'ArrowDown' ? 1 : -1)
    }
  }

  /** Per-frame gamepad menu navigation (keyboard uses native focus + onKey). */
  frame(frameSeconds: number): void {
    if (this.input.method !== this.lastMethod) {
      this.lastMethod = this.input.method
      this.renderHint()
      if (this.prompt) this.setPrompt(this.prompt)
    }
    this.frameDialog()
    if (this.screen === 'hud' || this.screen === 'boot') return
    if (this.input.method !== 'gamepad') {
      this.input.consume('confirm')
      this.input.consume('back')
      return
    }
    const y = this.input.move.y
    this.navRepeat = Math.max(0, this.navRepeat - frameSeconds)
    if (Math.abs(y) > 0.6 && this.navRepeat <= 0) {
      this.moveFocus(y < 0 ? 1 : -1)
      this.navRepeat = 0.22
    } else if (Math.abs(y) < 0.3) {
      this.navRepeat = 0
    }
    if (this.input.consume('confirm')) (document.activeElement as HTMLElement | null)?.click()
    if (this.input.consume('back')) {
      if (this.screen === 'dialog' && this.isHubActivityFlow()) this.endFlow()
      else if (this.screen !== 'title' && this.screen !== 'dialog') this.back()
    }
  }

  private navItems(): HTMLElement[] {
    const screen = this.q(`[data-screen="${this.screen}"]`)
    return [...screen.querySelectorAll<HTMLElement>('[data-nav]')].filter(el => el.offsetParent !== null && !el.closest('.is-hidden') && !(el as HTMLButtonElement).disabled)
  }

  private moveFocus(dir: 1 | -1): void {
    const items = this.navItems()
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    items[(current + dir + items.length) % items.length].focus()
  }

  // ─── helpers ────────────────────────────────────────────────────────────

  private translate(): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-i18n]')) el.textContent = this.t(el.dataset.i18n!)
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-i18n-label]')) el.setAttribute('aria-label', this.t(el.dataset.i18nLabel!))
    for (const el of this.root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) el.placeholder = this.t(el.dataset.i18nPlaceholder!)
    this.hudCache.clear()
    document.title = this.t('game.docTitle')
  }

  private set(slot: string, html: string): boolean {
    if (this.hudCache.get(slot) === html) return false
    this.hudCache.set(slot, html)
    const el = this.root.querySelector(`[data-slot="${slot}"]`)
    if (el) el.innerHTML = html
    return true
  }

  /** Option labels: Latin letters in English, Arabic letters in Arabic. */
  private optLetter(index: number): string {
    return (this.i18n.locale === 'en' ? ['A', 'B', 'C', 'D'] : ['أ', 'ب', 'ج', 'د'])[index] ?? ''
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    return this.root.querySelector<T>(sel)!
  }

  private qa<T extends HTMLElement = HTMLElement>(sel: string): T[] {
    return [...this.root.querySelectorAll<T>(sel)]
  }

  private template(): string {
    const range = (name: string, label: string, min: number, max: number, step: number) =>
      `<label class="row"><span data-i18n="${label}"></span><input data-nav type="range" name="${name}" min="${min}" max="${max}" step="${step}"></label>`
    const toggle = (setting: string, label: string) =>
      `<div class="row"><span data-i18n="${label}"></span><button data-nav class="toggle" data-setting="${setting}" aria-pressed="false"><i></i><span></span></button></div>`
    const adventure = (screen: 'title' | 'settings') => `<div class="adventure-overview">
      <h3 id="${screen}-adventure-label" data-i18n="district.mode"></h3>
      <div class="adventure-picker" role="group" aria-labelledby="${screen}-adventure-label">
        <button type="button" data-nav class="btn adventure-mode-btn" data-adventure-mode="district" aria-pressed="false"><span data-i18n="district.title"></span><i class="adventure-active-mark" aria-hidden="true">${ICON.check}</i></button>
        <button type="button" data-nav class="btn adventure-mode-btn" data-adventure-mode="classic" aria-pressed="false"><span data-i18n="district.classic"></span><i class="adventure-active-mark" aria-hidden="true">${ICON.check}</i></button>
      </div>
      <p class="adventure-description"></p><p class="adventure-progress" role="status" aria-live="polite"></p>
    </div>`
    const logo = `<div class="logo"><img class="logo-img logo-light" src="./ui/logo-full-light.webp" alt="NEXO"><img class="logo-img logo-dark" src="./ui/logo-full-dark.webp" alt="NEXO"></div>`
    const roster = (mode: 'initial' | 'settings') => `<div class="hero-roster" data-hero-roster="${mode}">
      <div class="hero-cards" role="group" data-i18n-label="hero.roster">
        ${HERO_IDS.map(id => `<button type="button" data-nav class="card-pick hero-card" ${mode === 'initial' ? 'data-hero' : 'data-settings-hero'}="${id}" data-i18n-label="hero.${id}" aria-pressed="false">
          <img data-portrait="${id}" src="./ui/portrait-${id}-${this.save.data.theme}.webp" alt="" width="240" height="240" decoding="async">
          <b data-i18n="hero.${id}"></b><span class="hero-active-label" data-i18n="hero.active" aria-hidden="true"></span><i class="pick-check" aria-hidden="true">${ICON.check}</i>
        </button>`).join('')}
      </div>
      <div class="hero-selected" role="status" aria-live="polite" aria-atomic="true"><b class="hero-selected-name"></b><p class="hero-selected-bio"></p></div>
      <p class="hero-equal" data-i18n="hero.equal"></p>
    </div>`
    return /* html */ `
<section class="screen screen-boot is-active" data-screen="boot">
  <div class="boot-sky" aria-hidden="true">
    <i class="boot-isle isle-a"></i><i class="boot-isle isle-b"></i><i class="boot-isle isle-c"></i>
    <i class="boot-cloud cloud-a"></i><i class="boot-cloud cloud-b"></i>
  </div>
  <div class="boot-card">
    <div class="boot-logo"><img class="logo-img logo-light" src="./ui/logo-full-light.webp" alt="NEXO"><img class="logo-img logo-dark" src="./ui/logo-full-dark.webp" alt="NEXO"></div>
    <p class="boot-tagline" data-i18n="game.tagline"></p>
    <div class="boot-bar"><i></i><span class="boot-pct">0%</span></div>
    <div class="boot-label" data-i18n="boot.loading"></div>
    <p class="boot-tip"><b data-i18n="boot.tipLabel"></b><span data-i18n="boot.tip"></span></p>
    <button class="btn btn-primary boot-retry is-hidden" data-action="retry-boot"><span data-i18n="boot.retry"></span></button>
  </div>
</section>

<section class="screen screen-title" data-screen="title">
  <div class="title-vignette"></div>
  <div class="title-block">
    ${logo}
    <p class="tagline" data-i18n="game.tagline"></p>
    <div class="title-summary is-hidden"></div>
    <nav class="menu">
      <button data-nav class="btn btn-primary" data-action="play"><span></span></button>
      <button data-nav class="btn" data-action="map"><span data-i18n="menu.map"></span></button>
      <button data-nav class="btn" data-action="heroes"><span data-i18n="menu.heroes"></span></button>
      <button data-nav class="btn" data-action="settings"><span data-i18n="menu.settings"></span></button>
      <button data-nav class="btn btn-ghost" data-action="guide"><span data-i18n="menu.guide"></span></button>
    </nav>
  </div>
  <aside class="title-worlds">
    ${adventure('title')}
    <h3 data-i18n="menu.world"></h3>
    <div class="theme-picker"></div>
  </aside>
  <footer class="bottom-bar"><small data-i18n="credits.fonts"></small></footer>
</section>

<section class="screen screen-hero screen-modal" data-screen="hero">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="hero.title"></h2>
    ${roster('initial')}
    <label class="nick"><span data-i18n="hero.nick"></span>
      <div class="nick-row"><input data-nav class="nick-input" aria-describedby="hero-nickname-error" type="text" maxlength="16" autocomplete="off" spellcheck="false" data-i18n-placeholder="hero.placeholder"><button data-nav class="btn btn-small" data-action="suggest"><span>🎲 <b data-i18n="hero.suggest"></b></span></button></div>
    </label>
    <p id="hero-nickname-error" class="nick-error is-hidden" role="alert" data-i18n="hero.needNick"></p>
    <div class="account-line">
      <p class="note">☁️ <span data-i18n="account.heroLine"></span></p>
      <div class="d-actions"><button data-nav class="btn btn-small" data-action="account"><span class="account-hero-label" data-i18n="account.create"></span></button></div>
    </div>
    <p class="note">🔒 <span data-i18n="hero.tip"></span></p>
    <div class="controls-help"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> <b data-i18n="controls.move"></b></span><span><kbd class="wide">Space</kbd> <b data-i18n="controls.jump"></b></span><span><kbd>Shift</kbd> <b data-i18n="controls.run"></b></span><span><kbd>E</kbd> <b data-i18n="controls.talk"></b></span><span><kbd>Esc</kbd> <b data-i18n="controls.pause"></b></span><span>🖱️ <b data-i18n="controls.look"></b></span></div>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="hero-go"><span data-i18n="hero.go"></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-hud" data-screen="hud">
  <div class="popups" aria-hidden="true"></div>
  <div class="hud-top-right">
    <div class="hud-player"><div class="hud-level"><b data-slot="level"></b><div class="xp-bar"><i></i></div><small data-slot="xp"></small></div></div>
    <div class="hud-place"><b data-slot="place"></b><div class="hud-counts"><span>${ICON.shield}<b data-slot="shields"></b></span><span>${ICON.letter}<b data-slot="letters"></b></span></div></div>
    <div class="hud-district-progress is-hidden"><b data-slot="district-progress"></b></div>
  </div>
  <div class="hud-top-center">
    <div class="hud-compass"><span class="hud-compass-arrow">${ICON.arrow}</span><b data-slot="target"></b></div>
    <div class="hud-boss"><b>😈 <span data-i18n="boss.phase1"></span></b><div class="boss-bar"><i></i></div><small data-slot="boss-left"></small></div>
  </div>
  <div class="hud-top-left">
    <button class="hud-btn" data-action="pause" data-i18n-label="hud.pause">${ICON.pause}</button>
    <button class="hud-btn" data-action="hud-map" data-i18n-label="hud.map">${ICON.map}</button>
    <div class="hud-stars">${ICON.star}<b data-slot="stars"></b></div>
  </div>
  <div class="hud-prompt"></div>
  <div class="owl-bubble" role="status"><img data-portrait="rafeeq" src="./ui/portrait-rafeeq-story.webp" alt=""><div><b data-i18n="owl.name"></b><p class="owl-text"></p></div></div>
  <div class="toasts" role="status" aria-live="polite"></div>
  <div class="banner"></div>
  <div class="hint"><span></span></div>
  <div class="touch">
    <div class="touch-stick"><i></i></div>
    <button class="touch-btn touch-talk" data-touch="interact"><span data-i18n="hud.talk"></span></button>
    <button class="touch-btn touch-jump" data-touch="jump"><span data-i18n="controls.jump"></span></button>
  </div>
</section>

<section class="screen screen-dialog screen-modal" data-screen="dialog">
  <div class="modal dialog-card" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-live="polite"><div class="dialog-body"></div></div>
</section>

<section class="screen screen-pause screen-modal" data-screen="pause">
  <div class="modal">
    <h2 class="modal-title" data-i18n="hud.pause"></h2>
    <nav class="menu">
      <button data-nav class="btn btn-primary" data-action="resume"><span data-i18n="menu.resume"></span></button>
      <button data-nav class="btn" data-action="map"><span data-i18n="menu.map"></span></button>
      <button data-nav class="btn" data-action="settings"><span data-i18n="menu.settings"></span></button>
      <button data-nav class="btn" data-action="quit"><span data-i18n="menu.quit"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-settings screen-modal" data-screen="settings">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="settings.title"></h2>
    ${adventure('settings')}
    <fieldset class="fs-heroes"><legend data-i18n="hero.roster"></legend>${roster('settings')}</fieldset>
    <fieldset class="fs-world"><legend data-i18n="settings.world"></legend><div class="theme-picker"></div></fieldset>
    <div class="settings-grid">
      <fieldset><legend data-i18n="settings.audio"></legend>
        ${range('musicVolume', 'settings.music', 0, 1, 0.05)}
        ${range('sfxVolume', 'settings.sfx', 0, 1, 0.05)}
        ${toggle('muted', 'settings.mute')}
        ${toggle('narration', 'settings.narration')}
      </fieldset>
      <fieldset><legend data-i18n="settings.controls"></legend>
        ${range('sensitivity', 'settings.sensitivity', 0.2, 3, 0.1)}
        ${toggle('invertY', 'settings.invertY')}
        ${toggle('hints', 'settings.hints')}
      </fieldset>
      <fieldset><legend data-i18n="settings.display"></legend>
        <div class="row"><span data-i18n="account.row"></span><button data-nav class="btn btn-small" data-action="account"><span class="account-status"></span></button></div>
        <div class="row"><span data-i18n="settings.language"></span><div class="seg" data-setting="locale">
          <button data-nav data-value="ar">العربية</button><button data-nav data-value="en">English</button>
        </div></div>
        <div class="row"><span data-i18n="settings.font"></span><div class="seg" data-setting="fontScale">
          <button data-nav data-value="1" data-i18n="settings.font.s"></button><button data-nav data-value="1.15" data-i18n="settings.font.m"></button><button data-nav data-value="1.3" data-i18n="settings.font.l"></button>
        </div></div>
        <div class="row"><span data-i18n="settings.quality"></span><div class="seg" data-setting="quality">
          <button data-nav data-value="low" data-i18n="settings.quality.low"></button><button data-nav data-value="medium" data-i18n="settings.quality.medium"></button><button data-nav data-value="high" data-i18n="settings.quality.high"></button>
        </div></div>
        ${toggle('autoQuality', 'settings.autoQuality')}
        ${toggle('reducedMotion', 'settings.reducedMotion')}
      </fieldset>
    </div>
    <nav class="menu menu-row"><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button><button data-nav class="btn btn-danger" data-action="reset"><span data-i18n="settings.reset"></span></button></nav>
  </div>
</section>

<section class="screen screen-map screen-modal" data-screen="map">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="map.title"></h2>
    <div class="district-map is-hidden"></div>
    <div class="neon-route-key" role="group" data-i18n-label="map.signals">
      <span><svg class="route-open-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-6 7 6M5 19l7-6 7 6"/></svg><b data-i18n="map.routeOpen"></b></span>
      <span><svg class="route-locked-mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M4 8h16M4 15h16"/></svg><b data-i18n="map.routeLocked"></b></span>
    </div>
    <ol class="map-list"></ol>
    <h3 class="sub-title" data-i18n="map.badges"></h3>
    <ul class="badge-grid"></ul>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="challenge"><span data-i18n="challenge.open"></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-account screen-modal" data-screen="account">
  <div class="modal">
    <h2 class="modal-title" data-i18n="account.title"></h2>
    <div class="account-body"></div>
    <nav class="menu menu-row"><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-heroes screen-modal" data-screen="heroes">
  <div class="modal">
    <h2 class="modal-title" data-i18n="heroes.title"></h2>
    <div class="board-head"><b>#</b><span></span><span data-i18n="heroes.time"></span><em data-i18n="heroes.score"></em></div>
    <ol class="board"></ol>
    <nav class="menu menu-row"><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-guide screen-modal" data-screen="guide">
  <div class="modal modal-wide guide">
    <h2 class="modal-title" data-i18n="guide.title"></h2>
    <p class="guide-intro" data-i18n="guide.intro"></p>
    <p class="rule" data-i18n="guide.rule"></p>
    <h3 class="sub-title" data-i18n="guide.lessons"></h3>
    <ol class="guide-lessons"></ol>
    <h3 class="sub-title" data-i18n="guide.tips"></h3>
    <ul class="guide-tips"></ul>
    <h3 class="sub-title" data-i18n="guide.report"></h3>
    <div class="guide-report"></div>
    <p class="note guide-privacy" data-i18n="guide.privacy"></p>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="print"><span data-i18n="guide.print"></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>`
  }
}

export { XP }
