import type { Accounts } from '../engine/accounts'
import { accountsReady } from '../engine/accounts'
import { SFX_NAMES, type Audio } from '../engine/audio'
import type { I18n } from '../engine/i18n'
import { AVAILABLE_KEYS, BINDINGS, DEFAULT_KEYS, changeBinding, keyLabel, type Binding } from '../engine/key-bindings'
import type { Input } from '../engine/input'
import type { Hero, Locale, Quality, SaveData, SaveStore, ThemeId } from '../engine/save'
import { exportPortableSave, MAX_PORTABLE_BYTES, parsePortableSave, portableToLocal } from '../engine/portable-save'
import { HERO_IDS, isHero } from '../engine/heroes'
import { PRACTICE_CARDS, PRACTICE_TOPICS, isPracticeTopic, practiceTopicIndices, practiceRoundSize, practiceAction, type PracticeTopic } from '../game/practice-catalog'
import { nextIsland, missingPrerequisite, starRequirements, reviewAvailability } from '../game/map-guidance'
import { ACTIVITY_THEME, activityStationId, islandStationId } from '../game/station-routes'
import { practiceSelection, recordPracticeMiss, type PracticeMiss } from '../game/practice-review'
import { quizReview, type QuizReview } from '../game/quiz-review'
import { islandReference } from '../game/island-reference'
import { CLASSROOM_STEPS, CLASSROOM_PROMPTS, classroomReferenceCards } from '../game/classroom'
import { BADGES, BONUS_XP, BOSS, CHALLENGE, CHALLENGE_SECONDS, GUIDE_TIPS, ISLANDS, LETTERS_PER_ISLAND, NICKS, OWL_JOIN_LEVEL, OWL_TIPS, SHIELDS_PER_ISLAND, XP, type Option, type Question } from '../game/content'
import { ACTIVITIES, cardAnswer, cardView, CARD_ACTIVITIES, isCardActivity, isEnding, LANTERN, otherEnding } from '../game/activities'
import { COMPANIONS, getCompanion, isCompanionId, type CompanionId } from '../game/companions'
import { GLASSES_IDS, HAT_CHOICES, isGlasses, isHatChoice } from '../game/accessories'
import { EMOTE_IDS, isEmoteId, type EmoteId } from '../game/emotes'
import { guardianFor } from '../game/guardians'
import type { Compass, Hint, MovementPracticeStatus } from '../game/game'
import type { JourneyHud } from '../game/navigation'
import type { Progress, ProgressEvent } from '../game/progress'
import { challengeUnlocked, challengeXp, formatClock, islandStars, levelInfo, quizPoints, shuffled, totalStars } from '../game/rules'
import { THEME_ORDER, THEMES } from '../game/themes'
import type { Station } from '../game/world'

export type Screen = 'boot' | 'title' | 'hero' | 'hud' | 'pause' | 'settings' | 'heroes' | 'map' | 'guide' | 'dialog' | 'account' | 'app' | 'companions' | 'classroom' | 'discussion' | 'lesson-cards' | 'school-offline'

export type UiActions = {
  /** Play a short emote on the hero (wave, cheer, spin). */
  emote: (id: EmoteId) => void
  play(): void
  movementPractice(): void
  restartMovementPractice(): void
  resume(): void
  quit(): void
  settings(patch: Partial<SaveData>): void
  /** Dialog finished; return control to the player. */
  closeDialog(): void
  startBoss(): void
  bossWon(): void
  resetProgress(): boolean
  trackIsland(index: number | null): boolean
  trackStation(id: string): boolean
}

/** Accessory chip icons: each one draws the piece it stands for, in the theme's own colour. */
const ACC_ICON: Record<string, string> = {
  none: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
  round: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/><path d="M12 11.4v1.2" stroke-linecap="round"/></svg>',
  square: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="7" height="6" rx="1.4"/><rect x="14" y="8" width="7" height="6" rx="1.4"/><path d="M10 11h4" stroke-linecap="round"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="7" height="6" rx="1.6" fill="currentColor"/><rect x="14" y="8" width="7" height="6" rx="1.6" fill="currentColor"/><path d="M10 11h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  auto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15a6 6 0 0 1 12 0Z" fill="currentColor"/><rect x="3" y="15" width="14" height="2.4" rx="1.2" fill="currentColor"/><circle cx="19" cy="8" r="1.6" fill="currentColor"/><circle cx="21.5" cy="12" r="1" fill="currentColor"/></svg>',
  cap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14a8 8 0 0 1 16 0Z" fill="currentColor"/><rect x="3" y="14" width="18" height="2.4" rx="1.2" fill="currentColor"/></svg>',
  visor: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 13a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="3" y="13" width="18" height="2.6" rx="1.3" fill="currentColor"/></svg>',
  beanie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 14a7 7 0 0 1 14 0Z" fill="currentColor"/><rect x="4" y="14" width="16" height="3.4" rx="1.7" fill="currentColor"/></svg>',
  wave: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 12V6"/><path d="M12 12V5"/><path d="M15 12V7"/><path d="M6 12.6V10"/><path d="M6 12.6c0 4.2 2.6 6.9 6 6.9s6-2.7 6-6.9"/></svg>',
  cheer: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 21v-8l-2.4-4.4"/><path d="M16 21v-8l2.4-4.4"/><circle cx="5" cy="7" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="7" r="1.7" fill="currentColor" stroke="none"/></svg>',
  spin: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 12a8.5 8.5 0 1 1-3.2-6.6"/><path d="M20.5 3.5v5h-5"/></svg>',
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
  gamepad: { keys: '<kbd class="round">L</kbd>', stickR: '<kbd class="round">R</kbd>', jump: '<kbd class="round a">A</kbd>', talk: '<kbd class="round y">Y</kbd>' },
}

type ReturnFocus = { launcher: HTMLElement | null; action: string | undefined; island: string | undefined; scroll: {element: HTMLElement; top: number}[] }

type Flow =
  | { kind: 'decision'; island: number; order: number[]; seed: number; at: number; answered: boolean; review: boolean }
  | { kind: 'quiz'; island: number; qs: { q: Question; opts: Option[] }[]; at: number; correct: number; shownAt: number; answered: boolean; speed: number; untimed: boolean; missed: QuizReview[] }
  | { kind: 'boss-intro' }
  | { kind: 'boss-quiz'; at: number; opts: Option[]; answered: boolean; ok: boolean }
  | { kind: 'practice-config'; topic: PracticeTopic; short: boolean }
  | { kind: 'challenge'; at: number; order: number[]; correct: number; answered: boolean; deadline: number; saidFake: boolean; practice: boolean; missed: PracticeMiss[] }
  | { kind: 'challenge-result'; correct: number; total: number; best: number; practice: boolean; missed: PracticeMiss[] }
  | { kind: 'bonus'; island: number; opts: Option[]; answered: boolean; ok: boolean }
  | { kind: 'victory'; rank: number }
  | { kind: 'island-done'; island: number }
  | { kind: 'activity'; id: string; node: string }
  | { kind: 'info'; title: string; body: string }

/**
 * DOM game UI (Arabic, RTL): title, hero select, HUD, decision/quiz/boss dialogs, map, settings,
 * guide and heroes board as HTML/CSS layered over the canvas. Keyboard, gamepad and touch.
 */
export class Ui {
  screen: Screen = 'boot'
  private readonly root: HTMLElement
  private readonly stack: Screen[] = []
  private narrationUtterance: SpeechSynthesisUtterance | null = null
  private readonly returnFocus: ReturnFocus[] = []
  private screenRevision = 0
  private hudCache = new Map<string, string>()
  private hintKey: Hint | null = null
  private hubHelp = false
  private navRepeat = 0
  private lastMethod = ''
  private flow: Flow | null = null
  private practicePool: number[] = []
  private mapReview: { island: number; kind: 'decision' | 'quiz' } | null = null
  private mapHintDismissed = false
  private discussionIndex = 0
  private discussionRevealed = false
  private queue: Flow[] = []
  private owlTimer = 0
  private owlIdle = 18
  private tipIndex = 0
  private prompt: Station | null = null
  private heroPick: Hero = 'boy'
  /** Last value the save actually committed, so a settings refresh never eats a draft. */
  private heroCommitted: Hero | null = null
  private quizTick = 0
  private lastHover: HTMLElement | null = null
  private recoveryKey: string | null = null
  private readingBackup = false
  private pendingGateText = false
  private lastTickSecond = -1
  private portraits: Partial<Record<CompanionId, string>> = {}
  private portraitsLoading = false
  private guardianFaces: Record<string, string> = {}
  private guardianFacesLoading = false
  private trackedIndex: number | null = null
  private trackedStation: string | null = null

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
    // A gate-opening chime is important even when the device is muted.
    // Other learning feedback already has text on the respective cards/HUD.
    this.audio.onCue = cue => {
      if (cue !== 'gate') return
      if (this.screen === 'hud') this.toast(this.t('cue.gate'), 'info')
      else if (this.screen === 'dialog') this.pendingGateText = true
    }
    this.root.addEventListener('input', e => this.onInput(e))
    this.root.addEventListener('change', e => {
      const target = e.target as HTMLInputElement
      if (target.matches('[data-backup-file]')) { void this.readBackup(target); return }
      this.changeKey(e)
    })
    this.root.addEventListener('pointerover', e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-nav]')
      if (el && el !== this.lastHover) {
        this.lastHover = el
        this.audio.play('hover')
      }
    })
    this.root.addEventListener('focusin', e => {
      if ((e.target as HTMLElement).matches('.btn, .seg button, .toggle, .opt, .card-pick')) this.audio.play('ui')
    })
    this.q('.account-line').classList.toggle('is-hidden', !accountsReady())
    window.addEventListener('keydown', e => this.onKey(e))
    progress.on(e => this.onProgress(e))
    this.translate()
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.stopNarration() })
    this.refreshSettings()
    this.heroPick = save.data.hero
  }

  private t(key: string, vars?: Record<string, string | number>): string {
    return this.i18n.t(key, vars)
  }

  // ─── screens ────────────────────────────────────────────────────────────

  show(screen: Screen): void {
    this.stack.length = 0
    this.returnFocus.length = 0
    this.setScreen(screen)
  }

  push(screen: Screen, launcher = document.activeElement as HTMLElement | null): void {
    const current = this.q<HTMLElement>(`[data-screen="${this.screen}"]`)
    const source = launcher && current.contains(launcher) ? launcher : null
    const scroll = [...current.querySelectorAll<HTMLElement>('.modal, .map-list')].map(element => ({element, top: element.scrollTop}))
    this.returnFocus.push({launcher: source, action: source?.dataset.action, island: source?.dataset.island, scroll})
    this.stack.push(this.screen)
    this.setScreen(screen)
  }

  back(): void {
    const prev = this.stack.pop()
    const focus = this.returnFocus.pop()
    if (prev) this.setScreen(prev, focus)
    else if (this.screen === 'pause') this.actions.resume()
  }

  private renderSaveRecovery(): void {
    const notice = this.q<HTMLElement>('.save-recovery')
    notice.classList.toggle('is-hidden', !this.save.recovery)
    const hold = this.q<HTMLElement>('.save-cloud-hold')
    hold.classList.toggle('is-hidden', !(this.save.cloudRecoveryBlocked && !this.save.recovery && !this.save.localPersistenceUnavailable && this.accounts.connected))
    this.q<HTMLElement>('.save-storage-warning').classList.toggle('is-hidden', !this.save.localPersistenceUnavailable)
    if (this.save.recovery) this.set('save-recovery-text', this.t('save.recovery.' + this.save.recovery))
  }

  private setScreen(screen: Screen, restore?: ReturnFocus): void {
    this.stopNarration()
    const revision = ++this.screenRevision
    if (this.screen === 'hud' && screen !== 'hud') {
      this.input.reset()
      this.setHubHelp(false)
    }
    this.screen = screen
    const overHud = screen === 'pause' || (screen === 'dialog' && !this.stack.includes('title')) || ((screen === 'settings' || screen === 'map') && this.stack.includes('pause')) || (screen === 'map' && this.stack.includes('hud'))
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-screen]')) {
      const active = el.dataset.screen === screen || (el.dataset.screen === 'hud' && overHud)
      el.classList.toggle('is-active', active)
      // Only the screen on top is exposed: a modal hides the HUD behind it, and `inert` takes the
      // rest out of the tab order (`aria-hidden` alone still lets Tab reach those buttons).
      const exposed = el.dataset.screen === screen
      el.setAttribute('aria-hidden', String(!exposed))
      el.toggleAttribute('inert', !exposed)
      if (el.classList.contains('screen-modal')) {
        const modal = el.querySelector<HTMLElement>('.modal')
        modal?.setAttribute('role', 'dialog')
        if (exposed) modal?.setAttribute('aria-modal', 'true')
        else modal?.removeAttribute('aria-modal')
        const heading = modal?.querySelector<HTMLElement>('.modal-title')
        if (heading && modal) {
          heading.id = `${el.dataset.screen}-title`
          modal.setAttribute('aria-labelledby', heading.id)
        }
      }
    }
    if (screen !== 'guide') document.body.classList.remove('print-report-only')
    this.root.dataset.activeScreen = screen
    if (screen === 'hud' && this.pendingGateText) {
      this.pendingGateText = false
      this.toast(this.t('cue.gate'), 'info')
    } else if (screen === 'title') this.pendingGateText = false
    window.dispatchEvent(new CustomEvent('nexo:screenchange'))
    if (screen === 'title') { this.recoveryNotice(null); this.renderTitle(); this.renderSaveRecovery() }
    if (screen === 'hero') this.renderHero()
    if (screen === 'heroes') this.renderHeroes()
    if (screen === 'map') this.renderMap()
    if (screen === 'guide') this.renderGuide()
    if (screen === 'classroom') this.renderClassroom()
    if (screen === 'lesson-cards') this.renderLessonCards()
    if (screen === 'discussion') { this.discussionIndex = 0; this.discussionRevealed = false; this.renderDiscussion() }
    if (screen === 'settings') this.refreshSettings()
    if (screen === 'account') this.renderAccount()
    if (screen === 'companions') this.renderCompanions()
    // Dialogue content is replaced by renderFlow(), which owns its own heading focus.
    if (screen === 'dialog') return
    requestAnimationFrame(() => {
      if (revision !== this.screenRevision) return
      const active = this.q<HTMLElement>(`[data-screen="${screen}"]`)
      if (restore) {
        // Map review buttons may have been rebuilt. Resolve the same action/island,
        // not an unrelated first map item, and restore both possible scrollers.
        const launcher = restore.launcher?.isConnected && active.contains(restore.launcher)
          ? restore.launcher
          : [...active.querySelectorAll<HTMLElement>('[data-action]')].find(el =>
              restore.action !== undefined && el.dataset.action === restore.action && el.dataset.island === restore.island)
        launcher?.focus({preventScroll:true})
        for (const {element, top} of restore.scroll) if (element.isConnected) element.scrollTop = top
        if (launcher && document.activeElement === launcher) return
      }
      if (screen === 'hud') {
        // The game canvas itself is not tabbable or exposed as a meaningless input.
        (document.activeElement as HTMLElement | null)?.blur?.()
        return
      }
      if (this.input.method === 'touch') {
        (document.activeElement as HTMLElement | null)?.blur?.()
        return
      }
      const target = this.navItems()[0]
      target?.focus()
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
    sum.innerHTML = d.started ? `<span class="chip">${ICON.star} ${this.i18n.n(totalStars(d))} / ${this.i18n.n(ISLANDS.length * 3)}</span><span class="chip">${this.t('hud.level', { n: this.i18n.n(lv) })}</span>` : ''
    this.renderThemes()
    this.refreshKeyBindings()
  }

  /** Portraits follow the world the child picked (story / neon / paper / robots / ocean). */
  private refreshPortraits(): void {
    // Every world has its own four portraits, so the picture always matches the world around it.
    const theme = this.save.data.theme
    for (const img of this.qa<HTMLImageElement>('img[data-portrait]')) {
      const src = `./ui/portrait-${img.dataset.portrait}-${theme}.webp`
      if (img.getAttribute('src') !== src) img.setAttribute('src', src)
    }
    const companion = getCompanion(this.save.data.companion)
    this.q('.owl-bubble [data-i18n="owl.name"]').textContent = companion.name[this.i18n.locale]
    for (const el of this.qa<HTMLElement>('[data-companion-face]')) el.innerHTML = this.companionFace(companion.id)
  }

  /** Island guardians are drawn from their own meshes, lazily, the same way companions are. */
  private ensureGuardianFaces(): void {
    if (this.guardianFacesLoading) return
    this.guardianFacesLoading = true
    void import('../game/guardian-portraits').then(m => m.createGuardianPortraits()).then(faces => {
      this.guardianFaces = faces
      this.paintGuardianFaces()
    }).catch(() => {
      // The guardian's first letter stays usable when WebGL is unavailable.
    })
  }

  private paintGuardianFaces(): void {
    for (const el of this.qa<HTMLElement>('[data-guardian]')) {
      const url = this.guardianFaces[el.dataset.guardian ?? '']
      if (url && !el.querySelector('img')) el.innerHTML = `<img src="${url}" alt="">`
    }
  }

  private guardianFace(index: number): string {
    const spec = guardianFor(index)
    if (!spec) return ''
    const url = this.guardianFaces[spec.island]
    const initial = spec.name[this.i18n.locale].slice(0, 1)
    return `<span class="guardian-face" data-guardian="${spec.island}" aria-hidden="true">${url ? `<img src="${url}" alt="">` : initial}</span>`
  }

  private companionFace(id: CompanionId): string {
    const friend = getCompanion(id)
    const src = this.portraits[id]
    return `<span class="companion-portrait" style="--friend:${friend.color}">${src ? `<img src="${src}" alt="">` : `<span class="companion-initial" aria-hidden="true">${friend.name[this.i18n.locale].slice(0, 1)}</span>`}</span>`
  }

  private renderCompanions(): void {
    const locale = this.i18n.locale
    const selected = getCompanion(this.save.data.companion)
    this.q('.companion-selected').innerHTML = `<small>${this.t('companions.selected')}</small><b>${selected.name[locale]} · ${selected.role[locale]}</b><p>${selected.description[locale]}</p>`
    const previous = this.q('.companion-grid').innerHTML ? this.q('.companion-grid').scrollTop : 0
    this.q('.companion-grid').innerHTML = COMPANIONS.map(friend => {
      const active = friend.id === selected.id
      return `<button data-nav class="card-pick companion-card" data-companion="${friend.id}" aria-pressed="${active}" aria-label="${friend.name[locale]} — ${friend.role[locale]}">${this.companionFace(friend.id)}<b>${friend.name[locale]}</b><small>${friend.role[locale]}</small><span class="friend-state">${this.t(active ? 'companions.active' : 'companions.choose')}</span>${active ? `<i class="pick-check">${ICON.check}</i>` : ''}</button>`
    }).join('')
    this.q('.companion-grid').scrollTop = previous
    if (!this.portraitsLoading && !this.portraits.rafeeq) {
      this.portraitsLoading = true
      void import('../game/companion-portraits').then(m => m.createCompanionPortraits()).then(portraits => {
        this.portraits = portraits
        const focused = (document.activeElement as HTMLElement | null)?.dataset.companion
        const modal = this.q('.companions-modal')
        const scroll = modal.scrollTop
        if (this.screen === 'companions') {
          this.renderCompanions()
          if (focused) this.q<HTMLElement>(`[data-companion="${focused}"]`)?.focus({ preventScroll: true })
          modal.scrollTop = scroll
        }
        this.refreshPortraits()
      }).catch(() => {
        // Names, roles and colored initials remain usable if the extra WebGL context is unavailable.
      })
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
    const input = this.q<HTMLInputElement>('.nick-input')
    if (!input.value) input.value = this.save.data.playerName
    this.refreshHeroSelection('initial')
    this.q('.nick-error').classList.add('is-hidden')
    this.refreshAccountStatus()
  }

  /** Only a changed committed value replaces the draft; ordinary settings refreshes do not. */
  private syncHeroSave(): void {
    const d = this.save.data
    if (this.heroCommitted !== d.hero) {
      this.heroCommitted = d.hero
      this.heroPick = d.hero
      this.refreshHeroSelection('initial')
    }
    this.refreshHeroSelection('settings')
  }

  /** Update existing nodes in place: portraits, focus and the typed nickname stay intact. */
  private refreshHeroSelection(mode: 'initial' | 'settings'): void {
    const host = this.root.querySelector<HTMLElement>(`[data-hero-roster="${mode}"]`)
    if (!host) return
    const selected = mode === 'initial' ? this.heroPick : this.save.data.hero
    const attr = mode === 'initial' ? 'data-hero' : 'data-settings-hero'
    for (const button of host.querySelectorAll<HTMLElement>(`[${attr}]`)) {
      button.setAttribute('aria-pressed', String(button.getAttribute(attr) === selected))
    }
    const name = this.t(`hero.${selected}`)
    const bio = this.t(`hero.bio.${selected}`)
    const nameEl = host.querySelector<HTMLElement>('.hero-selected-name')
    const bioEl = host.querySelector<HTMLElement>('.hero-selected-bio')
    if (nameEl && nameEl.textContent !== name) nameEl.textContent = name
    if (bioEl && bioEl.textContent !== bio) bioEl.textContent = bio
  }

  /**
   * Print either the progress report alone or the full guide. The class on <body> is what the
   * print stylesheet reads, so the same page can print two very different sheets.
   */
  private printSheet(reportOnly: boolean): void {
    document.body.classList.toggle('print-report-only', reportOnly)
    const done = () => document.body.classList.remove('print-report-only')
    window.addEventListener('afterprint', done, { once: true })
    window.print()
    // Keep scope until the dialog closes or the guide is left. A zero-delay timer
    // can clear it before an asynchronous print renderer captures the page.
  }

  private confirmHero(): void {
    const input = this.q<HTMLInputElement>('.nick-input')
    const nick = input.value.trim().replace(/\s+/g, ' ').slice(0, 16)
    if (nick.length < 2) {
      this.q('.nick-error').classList.remove('is-hidden')
      this.audio.play('wrong')
      input.focus()
      return
    }
    this.actions.settings({ playerName: nick, hero: this.heroPick, started: true })
    this.actions.play()
  }

  // ─── HUD ────────────────────────────────────────────────────────────────

  updateHud(compass: Compass | null, island: number, frameSeconds: number, status?: JourneyHud): void {
    const d = this.save.data
    const lv = levelInfo(d.xp)
    this.set('level', this.t('hud.level', { n: this.i18n.n(lv.level) }))
    this.q<HTMLElement>('.xp-bar i').style.transform = `scaleX(${lv.span ? lv.into / lv.span : 1})`
    this.set('xp', `${this.i18n.n(lv.into)} / ${this.i18n.n(lv.span)} XP`)
    this.set('stars', `${this.i18n.n(totalStars(d))}`)
    if (island >= 0) {
      const spec = ISLANDS[island]
      const p = this.progress.island(island)
      this.set('place', `${spec.emoji} ${spec.name}`)
      this.set('shields', `${this.i18n.n(p.shields.length)}/${this.i18n.n(SHIELDS_PER_ISLAND)}`)
      this.set('letters', `${this.i18n.n(p.letters.length)}/${this.i18n.n(LETTERS_PER_ISLAND)}`)
    } else {
      this.set('place', `☁️ ${this.t('hud.hub')}`)
    }
    this.q('.hud-counts').classList.toggle('is-hidden', island < 0)

    const c = this.q<HTMLElement>('.hud-compass')
    c.classList.toggle('is-hidden', !compass)
    if (compass) {
      this.q<HTMLElement>('.hud-compass-arrow').style.transform = `rotate(${-compass.angle}rad)`
      const label = compass.kind === 'bridge' ? this.t('target.bridge', { island: ISLANDS[compass.island].name }) : this.t(compass.labelKey ?? `target.${compass.kind}`)
      this.set('target', `${label} · ${this.t('hud.meters', { n: this.i18n.n(Math.round(compass.distance)) })}`)
    }
    this.updateJourneyHud(status)

    // «رفيق» idle tips.
    if (d.hints && this.screen === 'hud') {
      this.owlIdle -= frameSeconds
      if (this.owlIdle <= 0) {
        const tips = [...OWL_TIPS, ...getCompanion(d.companion).tips[this.i18n.locale]]
        this.owlSay(tips[this.tipIndex++ % tips.length])
        this.owlIdle = 40
      }
    }
    if (this.owlTimer > 0) {
      this.owlTimer -= frameSeconds
      if (this.owlTimer <= 0) this.q('.owl-bubble').classList.remove('is-active')
    }
  }

  setMovementPractice(status: MovementPracticeStatus | null): void {
    const active = status !== null
    this.root.toggleAttribute('data-movement-practice', active)
    const panel = this.q<HTMLElement>('.movement-practice')
    panel.classList.toggle('is-hidden', !active)
    if (!status) return
    const hint = status.stage === 'jump' ? this.t('movementPractice.jump', { key: keyLabel(this.save.data.keyboardBindings.jump) })
      : status.stage === 'dash' ? this.t('movementPractice.dash', { key: keyLabel(this.save.data.keyboardBindings.dash) })
      : this.t('movementPractice.complete')
    const feedback = status.recovered ? this.t('movementPractice.recovered') + ' ' + hint : hint
    const live = this.q('.movement-practice-status')
    if (live.textContent !== feedback) live.textContent = feedback
    this.updateDashReadiness(status.dashReady)
  }

  private updateJourneyHud(status?: JourneyHud): void {
    const card = this.q<HTMLElement>('.journey-card')
    const meter = this.q<HTMLElement>('.hud-dash-meter')
    const dash = this.q<HTMLButtonElement>('.touch-dash')
    if (!status) {
      this.trackedIndex = null
      this.trackedStation = null
      card.classList.add('is-hidden')
      card.setAttribute('aria-hidden', 'true')
      meter.classList.add('is-hidden')
      dash.classList.remove('is-hidden', 'is-ready', 'is-recharging')
      dash.removeAttribute('data-dash-ready')
      dash.removeAttribute('data-state')
      dash.removeAttribute('aria-description')
      dash.style.removeProperty('--dash-ready')
      this.q<HTMLElement>('.touch-dash-state').textContent = ''
      return
    }

    const tracked = status.trackedIsland !== null
      && Number.isSafeInteger(status.trackedIsland)
      && status.trackedIsland >= 0
      && status.trackedIsland < ISLANDS.length
      && this.progress.unlocked(status.trackedIsland)
      ? status.trackedIsland
      : null
    this.trackedIndex = tracked
    this.trackedStation = status.trackedStation ?? null
    const currentIsland = Number.isSafeInteger(status.island) && status.island >= 0 && status.island < ISLANDS.length ? status.island : null

    if (currentIsland === null) {
      card.classList.add('is-hidden')
      card.setAttribute('aria-hidden', 'true')
    } else {
      const decisionTotal = Math.max(0, Math.trunc(status.decisionTotal))
      const decisions = Math.max(0, Math.min(decisionTotal, Math.trunc(status.decisions)))
      card.classList.remove('is-hidden')
      card.setAttribute('aria-hidden', 'false')
      this.set('journey-kicker', this.t('journey.target'))
      this.set('journey-target', `${ISLANDS[currentIsland].emoji} ${ISLANDS[currentIsland].name}`)
      this.set('journey-decisions', this.t('journey.decisions', { n: this.i18n.n(decisions), m: this.i18n.n(decisionTotal) }))
      this.set('journey-quiz', status.quizBest >= 0 ? this.t('journey.quizDone') : this.t('journey.quizNotYet'))
    }

    this.updateDashReadiness(status.dashReady)
  }

  private updateDashReadiness(value: number): void {
    const meter = this.q<HTMLElement>('.hud-dash-meter')
    const dash = this.q<HTMLButtonElement>('.touch-dash')
    const ready = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
    const readyState = ready >= 1 ? 'ready' : 'recharging'
    const readyText = this.t(readyState === 'ready' ? 'journey.dashReady' : 'journey.dashRecharging')
    meter.classList.remove('is-hidden')
    meter.dataset.state = readyState
    meter.setAttribute('aria-label', `${this.t('journey.dash')}: ${readyText}`)
    this.q<HTMLElement>('.hud-dash-meter-fill').style.transform = `scaleX(${ready})`
    dash.classList.remove('is-hidden')
    dash.classList.toggle('is-ready', readyState === 'ready')
    dash.classList.toggle('is-recharging', readyState !== 'ready')
    dash.dataset.dashReady = ready.toFixed(3)
    dash.dataset.state = readyState
    dash.style.setProperty('--dash-ready', String(ready))
    dash.setAttribute('aria-description', readyText)
    this.q<HTMLElement>('.touch-dash-state').textContent = readyText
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
    window.setTimeout(() => {
      if (this.screen !== 'hud') return
      const friend = getCompanion(this.save.data.companion)
      this.owlSay(`${friend.name[this.i18n.locale]}: ${friend.greeting[this.i18n.locale]}`)
    }, 900)
  }

  setPrompt(station: Station | null): void {
    this.prompt = station
    const el = this.q('.hud-prompt')
    el.classList.toggle('is-active', !!station)
    document.body.classList.toggle('can-talk', !!station)
    if (!station) return
    const label = station.kind === 'activity' ? this.t(`station.${station.activity}`) : station.kind === 'decision' ? this.t('station.decision') : station.kind === 'quiz' ? this.t('station.quiz') : this.t('station.boss')
    const g = this.input.method === 'gamepad' ? GLYPH.gamepad.talk : this.keyGlyph('interact')
    el.innerHTML = `${this.input.method === 'touch' ? '' : `<span>${this.t('prompt.key', { key: g })}</span>`}<b>${label}</b>`
    if (this.save.data.hints) this.owlSay(this.t(`owl.near.${station.kind === 'activity' ? station.activity : station.kind}`), 4)
  }

  location(island: number): void {
    const spec = ISLANDS[island]
    this.banner(`${spec.emoji} ${spec.name}`, spec.topic)
    this.owlSay(spec.blurb, 6)
  }

  /** Bilingual, static-in-reduced-motion orientation after recovery. */
  rescued(island: number, onPlaza: boolean, hasTarget: boolean): void {
    const place = island >= 0 ? ISLANDS[island].name : this.t(onPlaza ? 'hud.hub' : 'rescue.bridge')
    this.toast(this.t('rescue.returned', { place }) + ' ' + this.t(hasTarget ? 'rescue.follow' : 'rescue.explore'), 'info', true)
  }

  popup(text: string, at: { x: number; y: number }, kind: 'score' | 'hurt' | 'info'): void {
    const el = document.createElement('div')
    el.className = `popup popup-${kind}`
    el.textContent = text
    el.style.left = `${at.x}px`
    el.style.top = `${at.y}px`
    this.q('.popups').append(el)
    // Static reduced-motion feedback must remain visible even when no animation runs.
    window.setTimeout(() => el.remove(), 1400)
  }

  toast(text: string, kind: 'xp' | 'badge' | 'level' | 'info' = 'info', rescue = false): void {
    const el = document.createElement('div')
    el.className = `toast toast-${kind}${rescue ? ' toast-rescue' : ''}`
    el.textContent = text
    if (rescue) this.q('.toasts').querySelector('.toast-rescue')?.remove()
    this.q('.toasts').append(el)
    window.setTimeout(() => el.classList.add('out'), rescue ? 4600 : 2600)
    window.setTimeout(() => el.remove(), rescue ? 5200 : 3200)
  }

  hint(hint: Hint | null): void {
    this.hintKey = hint
    this.renderHint()
  }

  private keyGlyph(action: Binding): string { return `<kbd>${keyLabel(this.save.data.keyboardBindings[action])}</kbd>` }
  private moveGlyph(): string { return `${this.keyGlyph('up')}${this.keyGlyph('left')}${this.keyGlyph('down')}${this.keyGlyph('right')}` }
  private refreshKeyBindings(): void {
    const keys = this.save.data.keyboardBindings
    for (const select of this.qa<HTMLSelectElement>('[data-binding]')) {
      const action = select.dataset.binding as Binding
      select.value = keys[action]
      for (const opt of select.options) opt.disabled = BINDINGS.some(k => k !== action && keys[k] === opt.value)
    }
    for (const el of this.qa<HTMLElement>('[data-key-glyph]')) {
      const key = el.dataset.keyGlyph as Binding | 'move'
      el.innerHTML = key === 'move' ? this.moveGlyph() : this.keyGlyph(key)
    }
  }
  private changeKey(e: Event): void {
    const el = e.target as HTMLSelectElement
    if (this.screen !== 'settings' || !el.matches('[data-binding]')) return
    const key = el.dataset.binding as Binding
    const next = changeBinding(this.save.data.keyboardBindings, key, el.value)
    if (next) this.actions.settings({ keyboardBindings: next })
    this.refreshKeyBindings()
    this.renderHint()
    if (this.prompt) this.setPrompt(this.prompt)
    this.q('[data-key-status]').textContent = this.t(next ? 'controls.keysSaved' : 'controls.keysConflict')
  }

  /** Uses the existing hint surface, never a modal, score event or saved preference. */
  setHubHelp(ready: boolean): void {
    if (this.hubHelp === ready) return
    this.hubHelp = ready
    this.renderHint()
  }

  private renderHint(): void {
    const el = this.q('.hint')
    const hint = this.hintKey
    const help = this.hubHelp && this.save.data.hints && (!hint || hint === 'explore')
    if (help) {
      const method = this.input.method
      const key = method === 'gamepad' ? 'Y' : keyLabel(this.save.data.keyboardBindings.interact)
      el.querySelector('span')!.textContent = this.t('hubHelp.' + method, { key })
      el.classList.add('is-active')
      el.setAttribute('aria-hidden', 'false')
      return
    }
    if (!hint) {
      el.classList.remove('is-active')
      el.setAttribute('aria-hidden', 'true')
      return
    }
    const method = this.input.method
    const jump = method === 'gamepad' ? GLYPH.gamepad.jump : this.keyGlyph('jump')
    const key = hint === 'explore' ? 'hint.explore' : `hint.${hint}.${method}`
    el.querySelector('span')!.innerHTML = this.t(key, { keys: this.moveGlyph(), stick: hint === 'look' ? GLYPH.gamepad.stickR : GLYPH.gamepad.keys, key: jump })
    el.classList.add('is-active')
    el.setAttribute('aria-hidden', 'false')
  }

  private bannerTimer = 0
  private banner(text: string, sub = ''): void {
    const el = this.q('.banner')
    el.innerHTML = `<b></b><small></small>`
    el.querySelector('b')!.textContent = text
    el.querySelector('small')!.textContent = sub
    el.classList.remove('show')
    void (el as HTMLElement).offsetWidth
    el.classList.add('show')
    window.clearTimeout(this.bannerTimer)
    this.bannerTimer = window.setTimeout(() => el.classList.remove('show'), 3000)
  }

  bossLetter(fake: boolean, left: number, total: number, text: string): void {
    this.set('boss-left', this.t('boss.left', { n: this.i18n.n(left) }))
    this.q<HTMLElement>('.boss-bar i').style.transform = `scaleX(${left / total})`
    const lesson = BOSS.letters.find(letter => letter.text === text && letter.fake === fake)?.lesson
    this.set('boss-feedback', `${fake ? this.t('boss.fake') : this.t('boss.real')} — «${text}» ${lesson ?? ''}`)
    // Keep the last scenario and safe action visible in the HUD until the next touch.
  }

  showBossHud(on: boolean): void {
    this.q('.hud-boss').classList.toggle('is-active', on)
    if (on) {
      this.set('boss-left', this.t('boss.left', { n: this.i18n.n(BOSS.letters.filter(l => l.fake).length) }))
      this.q<HTMLElement>('.boss-bar i').style.transform = 'scaleX(1)'
      this.set('boss-feedback', this.t('boss.phase1.hint'))
    }
  }

  // ─── dialogs ────────────────────────────────────────────────────────────

  openStation(station: Station): void {
    this.audio.play('open')
    if (station.kind === 'boss') {
      this.startFlow({ kind: 'boss-intro' })
      return
    }
    if (station.kind === 'activity') {
      this.startFlow({ kind: 'activity', id: station.activity ?? '', node: 'start' })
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
      this.startFlow({ kind: 'quiz', island: i, qs: spec.quiz.map((q, k) => ({ q, opts: shuffled(q.options, seed + k * 31) })), at: 0, correct: 0, shownAt: performance.now(), answered: false, speed: 0, untimed: this.save.data.untimedQuiz, missed: [] })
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

  /** Timed Haku challenge unlocks after an island; the learning lab is available from the map. */
  startChallenge(practice = false, requested?: readonly number[]): void {
    if (!practice && !challengeUnlocked(this.save.data)) {
      this.startFlow({ kind: 'info', title: this.t('challenge.title'), body: this.t('challenge.locked') })
      return
    }
    const seed = Date.now() & 0xffff
    // Practice can start from the map before any island is completed and returns there.
    if (practice && (this.screen === 'map' || this.screen === 'title')) this.push('dialog')
    this.startFlow({ kind: 'challenge', practice, at: 0, order: shuffled(practiceSelection(practice ? PRACTICE_CARDS.length : CHALLENGE.length, practice ? requested ?? this.practicePool : undefined), seed), correct: 0, answered: false, deadline: performance.now() + CHALLENGE_SECONDS * 1000, saidFake: false, missed: [] })
  }

  private openPracticeConfig(launcher?: HTMLElement): void {
    this.practicePool = []
    if (this.screen === 'map' || this.screen === 'title') this.push('dialog', launcher)
    this.startFlow({ kind: 'practice-config', topic: 'all', short: false })
  }

  private updatePracticeConfig(): void {
    if (this.flow?.kind !== 'practice-config') return
    const f = this.flow
    const candidates = practiceTopicIndices(PRACTICE_CARDS, f.topic)
    this.qa<HTMLElement>('[data-practice-topic]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.practiceTopic === f.topic)))
    this.qa<HTMLElement>('[data-practice-length]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.practiceLength === (f.short ? 'short' : 'full'))))
    this.q('.practice-config-count').textContent = this.t('challenge.practice.selectionCount', {n: this.i18n.n(practiceRoundSize(candidates.length, f.short))})
  }

  private practiceExit(): void {
    if (this.flow?.kind === 'practice-config' || ((this.flow?.kind === 'challenge' || this.flow?.kind === 'challenge-result') && this.flow.practice)) {
      this.flow = null
      this.practicePool = []
      this.back()
    }
  }

  private practiceExitLabel(): string {
    return this.t(this.stack.at(-1) === 'title' ? 'challenge.practice.exitTitle' : 'challenge.practice.exit')
  }

  private practiceChoice(fake: boolean): string {
    return this.t(fake ? 'challenge.practice.suspicious' : 'challenge.practice.ordinary')
  }

  /** Read-only review launched from map; never enters campaign scoring or unlock logic. */
  private startMapReview(island: number, kind: 'decision' | 'quiz', launcher?: HTMLElement): void {
    if (!Number.isInteger(island) || island < 0 || island >= ISLANDS.length) return
    if (this.screen !== 'map' && !(this.screen === 'dialog' && this.mapReview?.island === island && this.mapReview.kind === kind)) return
    const spec = ISLANDS[island]
    const access = reviewAvailability(this.progress.island(island), spec.decisions.map(d=>d.id), spec.quiz.length)
    if (!this.progress.unlocked(island) || (kind === 'decision' ? !access.decisions.length : !access.quiz)) return
    if (this.screen === 'map') this.push('dialog', launcher)
    this.mapReview = { island, kind }
    const seed = Date.now() & 0xffff
    if (kind === 'decision') this.startFlow({kind:'decision', island, order:access.decisions, seed, at:0, answered:false, review:true})
    else this.startFlow({kind:'quiz', island, qs:spec.quiz.map((q,k)=>({q,opts:shuffled(q.options,seed+k*31)})),at:0,correct:0,shownAt:performance.now(),answered:false,speed:0,untimed:true,missed:[]})
  }
  private renderMapHint(): void {
    this.q('.map-help').classList.toggle('is-hidden',this.mapHintDismissed)
    this.q('[data-action="map-help-show"]').classList.toggle('is-hidden',!this.mapHintDismissed)
  }

  private startFlow(flow: Flow): void {
    this.flow = flow
    if (document.pointerLockElement) document.exitPointerLock()
    if (this.screen !== 'dialog') this.show('dialog')
    this.renderFlow()
  }

  private endFlow(): void {
    if(this.mapReview) {
      this.mapReview = null
      this.flow = null
      this.back()
      return
    }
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

  private renderFlow(): void {
    this.stopNarration()
    const f = this.flow
    const body = this.q('.dialog-body')
    const card = this.q('.dialog-card')
    card.dataset.kind = f?.kind ?? ''
    if (!f) return
    const head = (kicker: string, title: string, emoji = '') => `<div class="d-head">${emoji ? `<span class="d-emoji">${emoji}</span>` : ''}<div><small>${kicker}</small><h2 id="dialog-title" tabindex="-1">${title}</h2></div>${this.narrationControls()}</div>`
    const dots = (n: number, at: number, states: string[] = []) => `<div class="d-dots">${Array.from({ length: n }, (_, k) => `<i class="${k === at ? 'is-now' : ''} ${states[k] ?? ''}"></i>`).join('')}</div>`
    let html = ''
    const texts: string[] = []

    if (f.kind === 'decision') {
      const spec = ISLANDS[f.island]
      const d = spec.decisions[f.order[f.at]]
      const welcome = f.at === 0 && guardianFor(f.island)
        ? `<div class="guardian-strip">${this.guardianFace(f.island)}<div><b>${guardianFor(f.island)!.name[this.i18n.locale]}</b><span>${guardianFor(f.island)!.greet[this.i18n.locale]}</span></div></div>`
        : ''
      html = head(`${spec.emoji} ${spec.name} · ${this.t('decision.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.order.length) })}`, d.title, '✉️')
        + welcome
        + `<div class="d-scene"><p class="d-setup"></p></div><p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback" aria-live="polite"></div>`
         + dots(f.order.length, f.at)
      if (this.mapReview) html += `<p class="d-note map-review-note">${this.t('map.reviewNote')}</p><div class="d-actions"><button data-nav class="btn" data-action="flow-close"><span>${this.t('map.reviewReturn')}</span></button></div>`
      texts.push(d.setup, d.question)
    } else if (f.kind === 'quiz') {
      const spec = ISLANDS[f.island]
      const item = f.qs[f.at]
      html = head(`${spec.emoji} ${this.t(this.mapReview ? 'map.modePractice' : 'map.modeAssessment')} · ${this.t('quiz.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.qs.length) })}`, spec.topic, '❓')
        + (this.mapReview ? `<p class="map-review-note">${this.t('map.reviewNote')}</p>` : f.untimed ? `<p class="d-note untimed-quiz-note">${this.t('quiz.untimedNote')}</p>` : `<div class="quiz-timer"><i></i><small>${this.t('quiz.speed')}</small></div>`) + `<p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback" aria-live="polite"></div>`
        + dots(f.qs.length, f.at)
      if(this.mapReview) html += `<div class="d-actions"><button data-nav class="btn" data-action="flow-close"><span>${this.t('map.reviewReturn')}</span></button></div>`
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
      html = head(`${this.t('boss.phase2')} · ${this.t('boss.shield', { n: this.i18n.n(f.at), total: this.i18n.n(BOSS.quiz.length) })}`, this.t('boss.title'), '🛡️')
        + `<p class="d-note boss-retry-note">${this.t('boss.retryHint')}</p><div class="boss-shield" aria-hidden="true">${Array.from({ length: BOSS.quiz.length }, (_, k) => `<i class="${k < f.at ? 'is-broken' : ''}">${ICON.shield}</i>`).join('')}</div><p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback" aria-live="polite"></div>`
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
        + `<section class="learn-box" aria-labelledby="island-checklist-title"><h3 id="island-checklist-title">${this.t('island.checklist')}</h3><p class="d-note">${this.t('island.checklistNote')}</p><ul class="learn-list">${spec.decisions.map(() => `<li><label><input type="checkbox" data-nav><span></span></label></li>`).join('')}</ul></section><p class="d-note score-limits">${this.t('guide.scoreLimits')}</p>`
        + `<p class="d-note">${next ? this.t('island.unlock', { name: `${next.emoji} ${next.name}` }) : this.t('island.boss')}</p>`
        + `<p class="d-note">${this.t('island.starsTotal', { n: this.i18n.n(totalStars(this.save.data)), m: this.i18n.n(ISLANDS.length * 3) })}</p>`
        + (guardianFor(f.island)
          ? `<div class="guardian-strip">${this.guardianFace(f.island)}<div><b>${guardianFor(f.island)!.name[this.i18n.locale]}</b><span>${guardianFor(f.island)!.tip[this.i18n.locale]}</span></div></div>`
          : '')
        + `<div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`
    } else if (f.kind === 'practice-config') {
      html = head(this.t('challenge.practice.title'), this.t('challenge.practice.configure'), '🕵️')
        + `<p class="practice-caution">${this.t('challenge.practice.caution')}</p><fieldset class="practice-config"><legend>${this.t('challenge.practice.topic')}</legend><div class="practice-config-options">${PRACTICE_TOPICS.map(topic => `<button data-nav class="btn" data-action="practice-topic" data-practice-topic="${topic}" aria-pressed="${f.topic === topic}" aria-label="${this.t('challenge.practice.topicCount', {topic: this.t('challenge.practice.topic.' + topic), n: this.i18n.n(practiceTopicIndices(PRACTICE_CARDS, topic).length)})}"><span class="practice-topic-choice"><b>${this.t('challenge.practice.topic.' + topic)}</b><small>${this.i18n.n(practiceTopicIndices(PRACTICE_CARDS, topic).length)}</small></span></button>`).join('')}</div></fieldset>`
        + `<fieldset class="practice-config"><legend>${this.t('challenge.practice.length')}</legend><div class="practice-config-options"><button data-nav class="btn" data-action="practice-length" data-practice-length="full" aria-pressed="${!f.short}"><span>${this.t('challenge.practice.full')}</span></button><button data-nav class="btn" data-action="practice-length" data-practice-length="short" aria-pressed="${f.short}"><span>${this.t('challenge.practice.short')}</span></button></div></fieldset><p class="practice-config-count" role="status"></p><div class="d-actions"><button data-nav class="btn btn-primary" data-action="practice-begin"><span>${this.t('challenge.practice.begin')}</span></button><button data-nav class="btn" data-action="practice-exit"><span>${this.practiceExitLabel()}</span></button></div>`
    } else if (f.kind === 'challenge') {
      const item = (f.practice ? PRACTICE_CARDS : CHALLENGE)[f.order[f.at]]
      const practiceIsland = f.practice ? ISLANDS.find(island => island.id === PRACTICE_CARDS[f.order[f.at]].islandId) : undefined
      html = head(`${this.t(f.practice ? 'challenge.practice.title' : 'challenge.title')} · ${this.t('challenge.of', { i: this.i18n.n(f.at + 1), n: this.i18n.n(f.order.length) })}`, this.t('challenge.left', { n: this.i18n.n(f.order.length - f.at) }), '🕵️')
        + (f.practice ? '' : `<div class="quiz-timer challenge-timer"><i></i></div>`) + `<p class="d-note challenge-hint"></p>`
        + (f.practice ? `<p class="practice-caution">${this.t('challenge.practice.caution')}</p><p class="practice-topic-label">${this.t('challenge.practice.topic.' + PRACTICE_CARDS[f.order[f.at]].category)}${practiceIsland ? ` · <span data-practice-island="${practiceIsland.id}">${practiceIsland.name}</span>` : ''}</p>` : '') + `<div class="challenge-msg"><p class="d-question"></p></div>`
        + `<div class="d-opts-slot"></div><div class="d-feedback" aria-live="polite"></div>`
        + (f.practice ? `<progress class="practice-progress" max="${f.order.length}" value="${f.at}" aria-label="${this.t('challenge.practice.progress', {done: this.i18n.n(f.at), total: this.i18n.n(f.order.length)})}"></progress><p class="practice-keys controls-help">${this.t('challenge.practice.keys')}</p>` : dots(f.order.length, f.at))
        + (f.practice ? `<div class="d-actions"><button data-nav class="btn" data-action="practice-exit"><span>${this.practiceExitLabel()}</span></button></div>` : '')
      texts.push(item.text)
      f.deadline = performance.now() + CHALLENGE_SECONDS * 1000
      this.lastTickSecond = 0
    } else if (f.kind === 'challenge-result') {
      const perfect = f.correct === f.total
      html = head(this.t(f.practice ? 'challenge.practice.title' : 'challenge.title'), perfect && !f.practice ? this.t('challenge.perfect') : this.t('challenge.done', { n: this.i18n.n(f.correct), m: this.i18n.n(f.total) }), perfect ? '🏆' : '🕵️')
        + (f.practice ? `<p class="d-note">${this.t(perfect ? 'challenge.practice.perfect' : 'challenge.practice.done')}</p><p class="d-setup">${this.t('challenge.practice.rule')}</p>${f.missed.length ? `<section class="quiz-review practice-review" aria-labelledby="practice-review-title"><h3 id="practice-review-title">${this.t('challenge.practice.review')}</h3><ol class="quiz-review-list practice-review-list"></ol></section>` : ''}`
          : `<p class="d-note">${this.t('challenge.best', { n: this.i18n.n(f.best), m: this.i18n.n(f.total) })}</p><p class="d-note">${this.t('xp.gain', { n: this.i18n.n(challengeXp(f.correct)) })}</p>`)
        + `<div class="d-actions">${f.practice && f.missed.length ? `<button data-nav class="btn btn-primary" data-action="practice-missed"><span>${this.t('challenge.practice.retryMissed', {n: this.i18n.n(f.missed.length)})}</span></button>` : ''}<button data-nav class="btn ${!f.practice || !f.missed.length ? 'btn-primary' : ''}" data-action="${f.practice ? 'practice-again' : 'challenge-again'}"><span>${this.t(f.practice ? 'challenge.practice.retryAll' : 'challenge.again')}</span></button><button data-nav class="btn" data-action="${f.practice ? 'practice-exit' : 'flow-close'}"><span>${f.practice ? this.practiceExitLabel() : this.t('challenge.exit')}</span></button></div>`
    } else if (f.kind === 'bonus') {
      const spec = ISLANDS[f.island]
      html = head(`${this.t('bonus.title')} · ${spec.name}`, spec.topic, '❓')
        + `<p class="d-question"></p><div class="d-opts-slot"></div><div class="d-feedback" aria-live="polite"></div>`
        + `<p class="d-note">${this.t('bonus.offer', { n: this.i18n.n(BONUS_XP) })} · ${this.t('bonus.note')}</p>`
      texts.push(spec.bonus.q)
    } else if (f.kind === 'activity' && isCardActivity(f.id)) {
      const spec = CARD_ACTIVITIES[f.id]
      const p = spec.prefix
      const v = cardView(f.id, f.node) ?? { kind: 'intro' as const }
      const btn = (act: string, label: string, primary = true) => `<button data-nav class="btn${primary ? ' btn-primary' : ''}" data-act="${p}:${act}"><span>${this.t(label)}</span></button>`
      let text = `${p}.intro`
      let fb = ''
      let body = ''
      if (v.kind === 'intro') body = `<div class="d-actions">${btn('c0', `${p}.start`)}</div>`
      else if (v.kind === 'card') {
        text = `${p}.card${v.n}`
        const id = f.id
        body = `<p class="d-note">${this.t(`${p}.stamp`)}</p><div class="opts">${spec.options.map(o => `<button data-nav class="opt" data-act="${p}:${cardAnswer(id, v.n, o)}"><i>${ICON.check}</i><span>${this.t(`${spec.optKey}.${o}`)}</span></button>`).join('')}</div>`
      } else if (v.kind === 'wrong') {
        text = `${p}.card${v.n}.why.${v.option}`
        body = `<div class="d-actions">${btn(`c${v.n}`, `${p}.retry`)}</div>`
      } else if (v.kind === 'good') {
        text = `${p}.right`
        body = `<div class="d-actions">${btn(v.last ? 'end' : `c${v.n + 1}`, v.last ? `${p}.finish` : `${p}.next`)}</div>`
      } else {
        text = `${p}.end`
        fb = `<div class="fb fb-right"><p>${this.t(`${p}.end.lesson`)}</p></div>`
        body = `<div class="d-actions">${btn('c0', `${p}.again`, false)}<button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t(`${p}.done`)}</span></button></div>`
      }
      const emoji = ACTIVITIES.find(x => x.id === f.id)?.emoji ?? ''
      html = head(`${emoji} ${this.t(`${p}.title`)}`, this.t(`${p}.title`), emoji) + `<div class="d-scene"><p class="d-setup"></p></div>` + fb + body
      texts.push(this.t(text))
    } else if (f.kind === 'activity') {
      const node = LANTERN[f.node] ?? LANTERN.start
      const ending = isEnding(f.node)
      const other = otherEnding(f.node)
      html = head(`🏮 ${this.t('lantern.title')}`, this.t('lantern.title'), '🏮')
        + `<div class="d-scene"><p class="d-setup"></p></div>`
        + (ending ? `<div class="fb fb-right"><p>${this.t(node.lesson ?? '')}</p></div>` : '')
        + `<div class="opts">${node.choices.map(c => `<button data-nav class="opt" data-act="lantern:${c.to}"><i>${ICON.check}</i><span>${this.t(c.label)}</span></button>`).join('')}</div>`
        + (ending ? `<div class="d-actions">${other ? `<button data-nav class="btn" data-action="activity-other" data-to="${other}"><span>${this.t('lantern.tryOther')}</span></button>` : ''}<button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('lantern.done')}</span></button></div>` : '')
      texts.push(this.t(node.text))
      if (ending) texts.push(this.t(node.lesson ?? ''))
    } else if (f.kind === 'info') {
      html = head('', f.title, '🦉') + `<p class="d-setup"></p><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`
      texts.push(f.body)
    }
    body.innerHTML = html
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
    if (f.kind === 'decision' || f.kind === 'boss-intro' || f.kind === 'victory' || f.kind === 'info' || f.kind === 'activity') {
      if (setup) setup.textContent = texts[0]
      if (question && texts[1] && f.kind !== 'activity') question.textContent = texts[1]
    } else if (question) question.textContent = texts[0]
    if (f.kind === 'challenge') {
      const hint = body.querySelector('.challenge-hint')
      if (hint) hint.textContent = this.t(f.practice ? 'challenge.practice.hint' : 'challenge.hint', { n: this.i18n.n(f.order.length) })
    }
    if (f.kind === 'challenge-result' && f.practice && f.missed.length) {
      const list = body.querySelector('.practice-review-list')
      for (const miss of f.missed) {
        const item = PRACTICE_CARDS[miss.index]
        const row = document.createElement('li')
        row.className = 'quiz-review-item practice-review-item'
        const heading = document.createElement('h4')
        heading.textContent = item.text
        const selected = document.createElement('p')
        selected.textContent = this.t('quiz.review.chosen', {answer: this.practiceChoice(miss.selectedFake)})
        const correct = document.createElement('p')
        correct.className = 'quiz-review-correct'
        correct.textContent = this.t('quiz.review.correct', {answer: this.practiceChoice(item.fake)})
        const lesson = document.createElement('p')
        lesson.textContent = item.lesson
        row.append(heading, selected, correct, lesson)
        this.appendPracticeGuidance(row, item.id, item.fake)
        list?.append(row)
      }
    }
    if (f.kind === 'practice-config') this.updatePracticeConfig()
    this.refreshPortraits()
    this.ensureGuardianFaces()
    this.renderOptions(-1)
    if (f.kind === 'challenge') this.renderChallengeButtons()
    this.speak(texts.join('. '))
    // Every flow has a stable name and a focusable heading, including campaign,
    // timed assessment, activities and informational notices. Keep a late retry
    // from stealing focus when a player has already advanced or chosen a control.
    const heading = body.querySelector<HTMLElement>('#dialog-title')
    const focusHeading = () => {
      if (this.screen !== 'dialog' || this.flow !== f || !heading?.isConnected) return
      if (card.contains(document.activeElement) && document.activeElement !== heading) return
      // A controller needs a real clickable selection, not the heading.
      const target = this.input.method === 'gamepad' ? this.navItems()[0] : heading
      if (document.activeElement !== target) {
        target?.focus({preventScroll:true})
        card.scrollTop = 0
      }
    }
    focusHeading()
    requestAnimationFrame(focusHeading)
    window.setTimeout(focusHeading, 300)
    window.setTimeout(focusHeading, 800)
  }

  private currentOptions(): Option[] | null {
    const f = this.flow
    if (!f) return null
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
    if (labels[0]) labels[0].textContent = this.t(f.practice ? 'challenge.practice.suspicious' : 'challenge.fake')
    if (labels[1]) labels[1].textContent = this.t(f.practice ? 'challenge.practice.ordinary' : 'challenge.real')
  }

  /** Judge the current challenge message; `saidFake` is the player's answer. */
  private judgeChallenge(saidFake: boolean): void {
    const f = this.flow
    if (!f || f.kind !== 'challenge' || f.answered) return
    const item = (f.practice ? PRACTICE_CARDS : CHALLENGE)[f.order[f.at]]
    const right = saidFake === item.fake
    f.answered = true
    f.saidFake = saidFake
    if (right) f.correct += 1
    if (f.practice) f.missed = recordPracticeMiss(f.missed, f.order[f.at], saidFake, item.fake)
    const meter = this.q<HTMLProgressElement>('.practice-progress')
    if (meter) {
      meter.value = f.at + 1
      meter.setAttribute('aria-label', this.t('challenge.practice.progress', {done: this.i18n.n(f.at + 1), total: this.i18n.n(f.order.length)}))
    }
    this.audio.play(right ? 'correct' : 'wrong')
    const last = f.at >= f.order.length - 1
    const fb = this.q('.d-feedback')
    fb.innerHTML = `<div class="fb ${right ? 'fb-right' : 'fb-wrong'}"><b>${this.answerState(right)} ${right ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
    fb.querySelector('p')!.textContent = item.lesson
    if (f.practice) {
      const choice = document.createElement('p')
      choice.className = 'practice-classification'
      choice.textContent = this.t('quiz.review.correct', {answer: this.practiceChoice(item.fake)})
      const panel = fb.querySelector('.fb')
      panel?.append(choice)
      if (panel) this.appendPracticeGuidance(panel, PRACTICE_CARDS[f.order[f.at]].id, item.fake)
    }
    this.speak(f.practice ? item.lesson + '. ' + practiceAction(PRACTICE_CARDS[f.order[f.at]].id, this.i18n.locale) : item.lesson)
    this.renderChallengeButtons()
    requestAnimationFrame(() => this.root.querySelector<HTMLElement>('.dialog-card .d-feedback .btn')?.focus())
  }

  private appendPracticeGuidance(panel: Element, id: string, needsCaution: boolean): void {
    const assessment = document.createElement('p')
    assessment.className = 'practice-assessment'
    assessment.textContent = this.t(needsCaution ? 'challenge.practice.cautionAssessment' : 'challenge.practice.ordinaryAssessment')
    const next = document.createElement('p')
    next.className = 'practice-next-action'
    const label = document.createElement('strong')
    label.textContent = this.t('challenge.practice.action') + ': '
    next.append(label, document.createTextNode(practiceAction(id, this.i18n.locale)))
    panel.append(assessment, next)
    const lesson = panel.querySelector('p:not(.quiz-review-correct):not(.practice-assessment)')
    // The selected response is first in recap, so locate the authored lesson specifically there.
    const why = panel.classList.contains('practice-review-item') ? panel.querySelector('p:nth-of-type(3)') : lesson
    if (why) {
      const title = document.createElement('strong')
      title.className = 'practice-explanation-label'
      title.textContent = this.t('challenge.practice.why')
      why.before(title)
      why.classList.add('practice-explanation')
    }
  }

  private renderOptions(picked: number): void {
    const slot = this.root.querySelector('.d-opts-slot')
    const list = this.currentOptions()
    const f = this.flow
    if (!slot || !list || !f) return
    const answered = 'answered' in f && f.answered
    slot.innerHTML = `<div class="opts">${list.map((o, k) => {
      const state = answered ? (o.correct ? 'is-right' : k === picked ? 'is-wrong' : 'is-dim') : ''
      const mark = answered && (o.correct || k === picked) ? `<i>${o.correct ? ICON.check : ICON.cross}</i>` : `<i class="opt-n">${this.optLetter(k)}</i>`
      return `<button data-nav class="opt ${state}" data-opt="${k}" ${answered ? 'disabled' : ''}>${mark}<span></span>${answered && (o.correct || k === picked) ? `<small class="opt-state">${this.t(o.correct ? 'quiz.correctAnswer' : 'quiz.incorrectAnswer')}</small>` : ''}</button>`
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
    if (f.kind === 'decision') {
      const spec = ISLANDS[f.island]
      const d = spec.decisions[f.order[f.at]]
      if (!f.review) this.progress.decide(f.island, d.id, o.correct)
      const last = f.at >= f.order.length - 1
      actions = o.correct
        ? `<button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t(this.mapReview ? 'map.reviewReturn' : 'menu.resume') : this.t('decision.next')}</span></button>`
        : `<button data-nav class="btn btn-primary" data-action="flow-retry"><span>${this.t('decision.retry')}</span></button>`
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${this.answerState(o.correct)} ${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p>${o.correct ? `<p class="fb-tip">🦉 </p>` : ''}</div><div class="d-actions">${actions}</div>`
      fb.querySelector('p')!.textContent = o.feedback
      const tip = fb.querySelector('.fb-tip')
      if (tip) tip.textContent = `🦉 ${d.tip}`
    } else if (f.kind === 'quiz') {
      const secs = (performance.now() - f.shownAt) / 1000
      const pts = this.mapReview ? {xp:0,speed:0} : quizPoints(o.correct, f.untimed ? Infinity : secs)
      const review = quizReview(f.qs[f.at].q, o, f.at + 1)
      if (review) f.missed.push(review)
      if(!this.mapReview) this.progress.answer(o.correct, f.island)
      if (o.correct) {
        f.correct += 1
        f.speed += pts.speed
        if (f.correct === 3 || f.correct === 5) this.audio.play('combo')
        if(!this.mapReview) this.progress.addXp(pts.xp, 'quiz')
      }
      const last = f.at >= f.qs.length - 1
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${this.answerState(o.correct)} ${o.correct ? `${this.t('decision.right')} ${pts.speed ? this.t('quiz.bonus', { n: this.i18n.n(pts.speed) }) : ''}` : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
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
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${this.answerState(o.correct)} ${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p>${note ? `<p class="fb-tip"></p>` : ''}</div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${this.t('menu.resume')}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
      const tip = fb.querySelector('.fb-tip')
      if (tip) tip.textContent = note
    } else if (f.kind === 'boss-quiz') {
      f.ok = o.correct
      this.progress.answer(o.correct, -1)
      fb.innerHTML = `<div class="fb ${o.correct ? 'fb-right' : 'fb-wrong'}"><b>${this.answerState(o.correct)} ${o.correct ? this.t('decision.right') : this.t('decision.wrong')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="${o.correct ? 'flow-next' : 'flow-retry'}"><span>${o.correct ? (f.at >= BOSS.quiz.length - 1 ? this.t('boss.phase3') : this.t('quiz.next')) : this.t('decision.retry')}</span></button></div>`
      fb.querySelector('p')!.textContent = o.feedback
      const guidance = document.createElement('p')
      guidance.className = 'fb-tip boss-answer-guidance'
      guidance.textContent = this.t(o.correct ? 'boss.correctHint' : 'boss.retryHint')
      fb.querySelector('.fb')!.append(guidance)
      if (o.correct) {
        this.q('.boss-shield').children[f.at]?.classList.add('is-broken')
      }
    }
    this.renderOptions(k)
    this.speak(o.feedback)
    requestAnimationFrame(() => this.root.querySelector<HTMLElement>('.dialog-card .d-feedback .btn')?.focus())
  }

  /** One step of a hub activity: `lantern:<node>`. Reaching an ending saves it, once. */
  private activityStep(act: string): void {
    const f = this.flow
    if (!f || f.kind !== 'activity') return
    const [id, ...rest] = act.split(':')
    const node = rest.join(':')
    if (isCardActivity(id) ? !cardView(id, node) : id !== 'lantern' || !LANTERN[node]) return
    f.node = node
    this.audio.play(isCardActivity(id) && node.startsWith('w') ? 'oops' : 'pop')
    if ((isCardActivity(id) ? node === 'end' : isEnding(node)) && !this.save.data.activities.includes(id)) {
      this.save.update({ activities: [...this.save.data.activities, id] })
      this.audio.play('correct')
      this.toast(this.t(`${id}.saved`), 'info')
    }
    this.renderFlow()
  }

  private flowNext(): void {
    const f = this.flow
    if (!f || ('answered' in f && !f.answered)) return
    if (f.kind === 'decision' && !f.review && !this.progress.island(f.island).decisions.includes(ISLANDS[f.island].decisions[f.order[f.at]].id)) return
    if (f.kind === 'boss-quiz' && !f.ok) return
    if (f.kind === 'challenge') {
      if (f.at < f.order.length - 1) {
        f.at += 1
        f.answered = false
        this.renderFlow()
      } else {
        const total = f.order.length
        if (f.practice) {
          this.audio.play('correct')
          this.startFlow({ kind: 'challenge-result', practice: true, correct: f.correct, total, best: -1, missed: f.missed })
        } else {
          const challengeBestBefore = this.save.data.challengeBest
          this.progress.challengeFinished(f.correct)
          // Beating your own best is worth its own sound, even when the round was not perfect.
          this.audio.play(challengeBestBefore >= 0 && this.save.data.challengeBest > challengeBestBefore ? 'record' : 'correct')
          this.queue.unshift({ kind: 'challenge-result', practice: false, correct: f.correct, total, best: this.save.data.challengeBest, missed: [] })
          this.endFlow()
        }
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
    this.stopNarration()
    const n = f.qs.length
    const perfect = f.correct >= n
    const wasDone = this.progress.island(f.island).done
    const bestBefore = this.progress.island(f.island).quizBest
    const reviewOnly = this.mapReview !== null
    if(!reviewOnly) this.progress.finishQuiz(f.island, f.correct)
    const beatBest = bestBefore >= 0 && this.progress.island(f.island).quizBest > bestBefore
    const body = this.q('.dialog-body')
    body.innerHTML = `<div class="d-head"><span class="d-emoji">${perfect ? '🏅' : '💪'}</span><div><small>${ISLANDS[f.island].name}</small><h2 id="dialog-title" tabindex="-1">${this.t(reviewOnly ? 'map.reviewScore' : 'quiz.score', { c: this.i18n.n(f.correct), n: this.i18n.n(n) })}</h2></div>${this.narrationControls()}</div>`
      + `<div class="big-stars">${Array.from({ length: n }, (_, k) => `<i class="${k < f.correct ? 'is-on' : ''}" style="animation-delay:${0.1 + k * 0.12}s">${ICON.shield}</i>`).join('')}</div>`
      + `<p class="d-setup">${reviewOnly ? this.t('map.reviewNote') : perfect ? this.t('quiz.perfect') : this.t('quiz.good')}</p><p class="d-note score-limits">${this.t('guide.scoreLimits')}</p>`
      + (!reviewOnly && this.pendingGateText ? `<p class="d-note gate-cue">${this.t('cue.gate')}</p>` : '')
      + (!reviewOnly && !perfect ? `<p class="d-note quiz-practice-prompt">${this.t('quiz.practicePrompt')}</p>` : '')
      + (!reviewOnly && f.untimed ? `<p class="d-note untimed-quiz-note">${this.t('quiz.untimedNote')}</p>` : '')
      + (f.speed ? `<p class="d-note">${this.t('quiz.bonus', { n: this.i18n.n(f.speed) })}</p>` : '')
      + (f.missed.length ? `<section class="quiz-review" aria-labelledby="quiz-review-title"><h3 id="quiz-review-title">${this.t('quiz.review.title')}</h3><p>${this.t('quiz.review.intro')}</p><ol class="quiz-review-list"></ol></section>` : '')
      + (reviewOnly ? `<div class="d-actions"><button data-nav class="btn" data-action="map-review-retry"><span>${this.t('map.reviewRetry')}</span></button><button data-nav class="btn btn-primary" data-action="flow-close"><span>${this.t('map.reviewReturn')}</span></button></div>` : `<div class="d-actions">${perfect ? `<button data-nav class="btn btn-primary" data-action="bonus"><span>${this.t('bonus.offer', { n: this.i18n.n(BONUS_XP) })}</span></button>` : `<button data-nav class="btn" data-action="quiz-retake"><span>${this.t('quiz.retake')}</span></button>`}<button data-nav class="btn" data-action="flow-close"><span>${this.t('menu.resume')}</span></button></div>`)
    const reviewList = body.querySelector('.quiz-review-list')
    for (const review of f.missed) {
      const item = document.createElement('li')
      item.className = 'quiz-review-item'
      const question = document.createElement('h4')
      question.textContent = `${this.i18n.n(review.number)}. ${review.question}`
      const selected = document.createElement('p')
      selected.textContent = this.t('quiz.review.chosen', { answer: review.chosen })
      const feedback = document.createElement('p')
      feedback.textContent = review.feedback
      const correct = document.createElement('p')
      correct.className = 'quiz-review-correct'
      correct.textContent = this.t('quiz.review.correct', { answer: review.correct })
      const lesson = document.createElement('p')
      lesson.textContent = review.lesson
      item.append(question, selected, feedback, correct, lesson)
      reviewList?.append(item)
    }
    this.audio.play(perfect ? 'win' : beatBest ? 'record' : 'correct')
    if (!reviewOnly && !wasDone && this.progress.island(f.island).done) this.queue.push({ kind: 'island-done', island: f.island })
    this.flow = { kind: 'info', title: '', body: '' }
    if(!reviewOnly) this.lastQuizIsland = f.island
    requestAnimationFrame(() => {
      const heading = body.querySelector<HTMLElement>('#dialog-title')
      heading?.focus({ preventScroll: true })
      const card = body.closest<HTMLElement>('.dialog-card')
      if (card) card.scrollTop = 0
    })
  }

  private lastQuizIsland = 0

  frameDialog(): void {
    const f = this.flow
    if (f?.kind === 'challenge' && !f.practice && !f.answered && this.screen === 'dialog') {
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
        fb.innerHTML = `<div class="fb fb-wrong"><b><i class="answer-state-icon">${ICON.cross}</i> ${this.t('challenge.miss')}</b><p></p></div><div class="d-actions"><button data-nav class="btn btn-primary" data-action="flow-next"><span>${last ? this.t('quiz.result') : this.t('quiz.next')}</span></button></div>`
        fb.querySelector('p')!.textContent = CHALLENGE[f.order[f.at]].lesson
        this.speak(CHALLENGE[f.order[f.at]].lesson)
        this.renderChallengeButtons()
        requestAnimationFrame(() => this.root.querySelector<HTMLElement>('.dialog-card .d-feedback .btn')?.focus())
      }
      return
    }
    if (f?.kind !== 'quiz' || this.mapReview || f.untimed || f.answered || this.screen !== 'dialog') return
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

  private mapStation(id: string, label: string, available: boolean, context = ''): string {
    const selected = available && this.trackedStation === id
    return `<li data-map-station="${id}"><span>${label}</span>${available ? `<button data-nav class="map-track" data-track-station="${id}" aria-pressed="${selected}" aria-label="${this.t(selected ? 'map.tracked' : 'map.track')} — ${label}${context ? ' — ' + context : ''}"><span>${this.t(selected ? 'map.tracked' : 'map.track')}</span></button>` : ''}</li>`
  }

  private renderMap(): void {
    const d = this.save.data
    this.renderMapHint()
    const recommended = nextIsland(d)
    this.q('.map-recommendation').textContent = recommended >= 0 ? this.t('map.recommended', {island: ISLANDS[recommended].name}) : this.t('map.allCompleted')
    const rows = ISLANDS.map((spec, i) => {
      const p = this.progress.island(i)
      const open = this.progress.unlocked(i)
      const n = islandStars(p, spec.decisions.length, spec.quiz.length)
      const state = p.done ? this.t('map.done') : open ? this.t('map.open') : this.t('map.locked')
      const selected = open && this.trackedIndex === i && !this.trackedStation
      const track = open ? `<button data-nav class="map-track" data-track-island="${i}" aria-pressed="${selected}" aria-label="${this.t(selected ? 'map.tracked' : 'map.track')} — ${spec.name}"><span>${this.t(selected ? 'map.tracked' : 'map.track')}</span></button>` : ''
      const prerequisite = missingPrerequisite(i,d)
      const req = starRequirements(p,spec.decisions.length,spec.quiz.length)
      const earned = this.t('map.star.earned')
      const pending = this.t('map.star.pending')
      const state1 = req.complete ? earned : this.t('map.star.moments', {n: this.i18n.n(req.remainingDecisions),quiz:this.t(req.quizTaken ? 'map.star.quizTaken' : 'map.star.quizNeeded')})
      const state2 = req.perfect ? earned : (req.remainingQuiz ? this.t('map.star.quizRemaining',{n:this.i18n.n(req.remainingQuiz)}) : pending)
      const state3 = req.letters ? earned : (req.remainingLetters ? this.t('map.star.letterRemaining',{n:this.i18n.n(req.remainingLetters)}) : pending)
      const availability = reviewAvailability(p,spec.decisions.map(d=>d.id),spec.quiz.length)
      const reviewButtons = open ? `<div class="map-review-actions">${availability.decisions.length ? `<button data-nav class="btn btn-small" data-action="map-review-moments" data-island="${i}"><span>${this.t('map.reviewMoments')}</span></button>` : ''}${availability.quiz ? `<button data-nav class="btn btn-small" data-action="map-review-quiz" data-island="${i}"><span>${this.t('map.reviewQuiz')}</span></button>` : ''}</div>` : ''
      const guidance = `<div class="map-requirements">${!open && prerequisite>=0 ? `<p data-map-prerequisite="${prerequisite}">${this.t('map.prerequisite',{island:ISLANDS[prerequisite].name})}</p>` : ''}<ul class="map-star-requirements">${[state1,state2,state3].map((state,k)=>`<li data-star-requirement="${k+1}">${this.t(['map.star.complete','map.star.perfect','map.star.letters'][k],{state})}</li>`).join('')}</ul></div>`
      const namedStations = `<ul class="map-station-list" aria-label="${this.t('map.stationList')}">${this.mapStation(islandStationId(i,'decision'), this.t('station.decision'), open, spec.name)}${this.mapStation(islandStationId(i,'quiz'), this.t('station.quiz'), open && p.decisions.length >= spec.decisions.length, spec.name)}</ul>`
      const keeper = guardianFor(i) ? `${guardianFor(i)!.name[this.i18n.locale]} · ` : ''
      return `<li data-map-island="${i}" class="map-node ${p.done ? 'is-done' : open ? 'is-open' : 'is-locked'}" style="--c:${spec.color}">
        <span class="map-emoji">${open ? spec.emoji : ICON.lock}</span>
        <div class="map-info"><b>${this.guardianFace(i)}${spec.name}</b><small>${keeper}${spec.topic} · <span class="map-status">${open ? ICON.check : ICON.lock} ${state}</span></small>
          <div class="map-stats"><span>${ICON.shield} ${this.i18n.n(p.shields.length)}/${this.i18n.n(SHIELDS_PER_ISLAND)}</span><span>${ICON.letter} ${this.i18n.n(p.letters.length)}/${this.i18n.n(LETTERS_PER_ISLAND)}</span><span>✉️ ${this.i18n.n(p.decisions.length)}/${this.i18n.n(spec.decisions.length)} ${this.t('map.decisions')}</span><span>❓ ${p.quizBest >= 0 ? `${this.i18n.n(p.quizBest)}/${this.i18n.n(spec.quiz.length)}` : '—'}</span></div></div>
        <div class="map-stars">${[0, 1, 2].map(k => `<i class="${k < n ? 'is-on' : ''}">${ICON.star}</i>`).join('')}</div>${track}${namedStations}${guidance}${reviewButtons}</li>`
    }).join('')
    const activityRows = ACTIVITIES.map(a => {
      const theme = ACTIVITY_THEME[a.id]
      const available = theme === d.theme
      return `<li class="map-node map-activity ${d.activities.includes(a.id) ? 'is-done' : available ? 'is-open' : 'is-locked'}"><span class="map-emoji">${a.emoji}</span><div class="map-info"><b>${this.t(`station.${a.id}`)}</b><small>${d.activities.includes(a.id) ? this.t('map.done') : this.t(available ? 'map.open' : 'map.otherWorld')} · ${THEMES[theme].name}</small></div><ul class="map-station-list">${this.mapStation(activityStationId(a.id), this.t(`station.${a.id}`), available)}</ul></li>`
    }).join('')
    const boss = d.bossDone ? this.t('map.bossDone') : this.progress.bossOpen ? this.t('map.bossOpen') : this.t('map.bossLocked')
    const challengeLine = d.challengeBest >= 0 ? this.t('challenge.best', { n: this.i18n.n(d.challengeBest), m: this.i18n.n(CHALLENGE.length) }) : this.t('challenge.locked')
    const challenge = `<li class="map-node map-challenge ${challengeUnlocked(d) ? 'is-open' : 'is-locked'}"><span class="map-emoji">${challengeUnlocked(d) ? '🕵️' : ICON.lock}</span><div class="map-info"><b>${this.t('challenge.title')}</b><small>${challengeLine}</small></div></li>`
    // How many islands exist and how many are open: counted from the content, never typed in.
    const openCount = ISLANDS.filter((_, i) => this.progress.unlocked(i)).length
    this.q('.map-count').textContent = this.t('map.count', { n: this.i18n.n(ISLANDS.length), open: this.i18n.n(openCount) })
    this.q('.map-list').innerHTML = rows + challenge + activityRows + `<li class="map-node map-boss ${d.bossDone ? 'is-done' : this.progress.bossOpen ? 'is-open' : 'is-locked'}"><span class="map-emoji">${this.progress.bossOpen ? '😈' : ICON.lock}</span><div class="map-info"><b>${this.t('map.boss')}</b><small>${boss}</small></div><ul class="map-station-list">${this.mapStation('boss', this.t('station.boss'), this.progress.bossOpen)}</ul></li>`
    this.ensureGuardianFaces()
    // The islands are taller than their box: fade the cut edge so a child knows to keep scrolling.
    // Which box scrolls depends on the screen, so follow whichever one actually does.
    const list = this.q<HTMLElement>('.map-list')
    const modal = list.closest<HTMLElement>('.modal')
    const scroller = modal && modal.scrollHeight > modal.clientHeight + 8 ? modal : list
    const syncFade = () => {
      scroller.classList.toggle('is-more', scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 8)
    }
    syncFade()
    scroller.onscroll = syncFade
    this.q('.badge-grid').innerHTML = BADGES.map(b => {
      const has = d.badges.includes(b.id)
      return `<li class="${has ? 'has' : ''}" title="${b.desc}"><span>${has ? b.emoji : '❔'}</span><b>${b.name}</b><small>${b.desc}</small>${has ? '' : `<em>${ICON.lock}</em>`}</li>`
    }).join('')
  }

  /** Static content only: this surface does not read SaveData or account state. */
  private renderClassroom(): void {
    const host = this.q('.classroom-steps')
    host.replaceChildren()
    for (const step of CLASSROOM_STEPS) {
      const item = document.createElement('li')
      const title = document.createElement('h3')
      title.textContent = `${this.t('classroom.minutes', {n: this.i18n.n(step.minutes)})} · ${step.title[this.i18n.locale]}`
      const body = document.createElement('p')
      body.textContent = step.activity[this.i18n.locale]
      item.append(title, body)
      host.append(item)
    }
  }

  /** Three static sheets, each with three real lesson cards. No learner data. */
  private renderLessonCards(): void {
    const host = this.q('.lesson-card-sheets')
    host.replaceChildren()
    const cards = classroomReferenceCards(this.i18n.locale)
    const total = Math.ceil(cards.length / 3)
    for (let offset = 0; offset < cards.length; offset += 3) {
      const sheet = document.createElement('section')
      sheet.className = 'lesson-card-sheet'
      const heading = document.createElement('h3')
      heading.id = `lesson-sheet-${offset}`
      heading.textContent = this.t('classroom.referenceSheet', { n: this.i18n.n(offset / 3 + 1), total: this.i18n.n(total) })
      sheet.setAttribute('aria-labelledby', heading.id)
      sheet.append(heading)
      for (const card of cards.slice(offset, offset + 3)) {
        const item = document.createElement('article')
        item.className = 'lesson-reference-card'
        item.dataset.lesson = card.id
        const title = document.createElement('h4')
        title.id = `lesson-card-${card.id}`
        title.textContent = card.name + ' · ' + card.topic
        item.setAttribute('aria-labelledby', title.id)
        const vocabulary = document.createElement('dl')
        for (const entry of card.glossary) {
          const term = document.createElement('dt')
          term.textContent = entry.term
          const meaning = document.createElement('dd')
          meaning.textContent = entry.meaning
          vocabulary.append(term, meaning)
        }
        const tipTitle = document.createElement('h5')
        tipTitle.textContent = this.t('classroom.referenceHabits')
        const tips = document.createElement('ul')
        for (const tip of card.tips) {
          const li = document.createElement('li')
          li.textContent = tip
          tips.append(li)
        }
        item.append(title, vocabulary, tipTitle, tips)
        sheet.append(item)
      }
      host.append(sheet)
    }
  }

  private renderDiscussion(focusCard = false): void {
    const card = CLASSROOM_PROMPTS[this.discussionIndex]
    this.q('.discussion-position').textContent = this.t('classroom.position', {n: this.i18n.n(this.discussionIndex + 1), total: this.i18n.n(CLASSROOM_PROMPTS.length)})
    this.q('.discussion-topic').textContent = card.topic[this.i18n.locale]
    this.q('.discussion-prompt').textContent = card.prompt[this.i18n.locale]
    this.q('.discussion-question').textContent = card.question[this.i18n.locale]
    this.q('.discussion-takeaway-text').textContent = card.takeaway[this.i18n.locale]
    const reveal = this.q<HTMLButtonElement>('[data-action="discussion-reveal"]')
    reveal.textContent = this.t(this.discussionRevealed ? 'classroom.hide' : 'classroom.reveal')
    reveal.setAttribute('aria-expanded', String(this.discussionRevealed))
    const takeaway = this.q('#discussion-takeaway')
    takeaway.hidden = !this.discussionRevealed
    this.q<HTMLButtonElement>('[data-action="discussion-prev"]').disabled = this.discussionIndex === 0
    this.q<HTMLButtonElement>('[data-action="discussion-next"]').disabled = this.discussionIndex === CLASSROOM_PROMPTS.length - 1
    if (focusCard) this.q<HTMLElement>('.discussion-topic').focus()
  }

  private changeDiscussion(index: number): void {
    if (this.screen !== 'discussion' || index < 0 || index >= CLASSROOM_PROMPTS.length) return
    this.discussionIndex = index
    this.discussionRevealed = false
    this.renderDiscussion(true)
  }

  private renderGuide(): void {
    const d = this.save.data
    const accuracy = d.answered ? `${this.i18n.pct(Math.round((d.correct / d.answered) * 100))} (${this.i18n.n(d.correct)}/${this.i18n.n(d.answered)})` : this.t('guide.noAnswers')
    this.q('.guide-journey-totals').textContent = this.t('guide.journeyTotals',{done:this.i18n.n(ISLANDS.filter((_,i)=>this.progress.island(i).done).length),total:this.i18n.n(ISLANDS.length),stars:this.i18n.n(totalStars(this.save.data)),max:this.i18n.n(ISLANDS.length*3)})
    this.q('.guide-lessons').innerHTML = ISLANDS.map((s,i) => {
      const p=this.progress.island(i)
      const state=this.t(p.done?'map.done':this.progress.unlocked(i)?'map.open':'map.locked')
      return `<li><b>${s.emoji} ${s.name} — ${s.topic}</b><p>${s.summary}</p><p class="guide-island-state">${this.t('guide.journeyStatus',{state,stars:this.i18n.n(islandStars(p,s.decisions.length,s.quiz.length))})}</p></li>`
    }).join('')
    const reference = this.q('.guide-island-reference')
    reference.replaceChildren()
    for (const [i, island] of ISLANDS.entries()) {
      const entry = islandReference(island, this.i18n.locale)
      const details = document.createElement('details')
      const summary = document.createElement('summary')
      summary.setAttribute('data-nav', '')
      summary.textContent = `${island.emoji} ${island.name} — ${island.topic}`
      details.append(summary)
      const glossaryHeading = document.createElement('h4')
      glossaryHeading.textContent = this.t('guide.glossary')
      const definitions = document.createElement('dl')
      definitions.className = 'island-glossary'
      for (const { term, meaning } of entry.glossary) {
        const dt = document.createElement('dt')
        dt.textContent = term
        const dd = document.createElement('dd')
        dd.textContent = meaning
        definitions.append(dt, dd)
      }
      const letterHeading = document.createElement('h4')
      letterHeading.textContent = this.t('guide.letterAppendix')
      const count = document.createElement('p')
      count.className = 'guide-letter-count'
      count.textContent = this.t('guide.letterProgress', {found: this.i18n.n(this.progress.island(i).letters.length), total: this.i18n.n(LETTERS_PER_ISLAND)})
      const tips = document.createElement('ul')
      tips.className = 'guide-letter-tips'
      for (const tip of entry.tips) {
        const li = document.createElement('li')
        li.textContent = tip
        tips.append(li)
      }
      details.append(glossaryHeading, definitions, letterHeading, count, tips)
      reference.append(details)
    }
    this.q('.guide-tips').innerHTML = GUIDE_TIPS.map(t => `<li>${t}</li>`).join('')
    const rows = ISLANDS.map((s, i) => {
      const p = this.progress.island(i)
      const n = islandStars(p, s.decisions.length, s.quiz.length)
      return `<tr><td>${s.name}</td><td>${this.i18n.n(p.decisions.length)}/${this.i18n.n(s.decisions.length)}</td><td>${p.quizBest >= 0 ? `${this.i18n.n(p.quizBest)}/${this.i18n.n(s.quiz.length)}` : '—'}</td><td>${'★'.repeat(n)}${'☆'.repeat(3 - n)}</td></tr>`
    }).join('')
    const r = this.q('.guide-report')
    r.innerHTML = `<dl class="report-grid">
      <div class="report-identity"><dt>${this.t('guide.player')}</dt><dd class="rp-name"></dd></div>
      <div><dt>${this.t('guide.level')}</dt><dd>${this.i18n.n(levelInfo(d.xp).level)} (${this.i18n.n(d.xp)} XP)</dd></div>
      <div><dt>${this.t('guide.accuracy')}</dt><dd>${accuracy}</dd></div>
      <div><dt>${this.t('guide.time')}</dt><dd>${formatClock(d.playSeconds)}</dd></div>
      <div><dt>${this.t('guide.badges')}</dt><dd>${this.i18n.n(d.badges.length)}/${this.i18n.n(BADGES.length)}</dd></div>
      ${accountsReady() ? `<div class="report-identity"><dt>${this.t('account.row')}</dt><dd class="rp-account"></dd></div>` : ''}
    </dl>
    <table class="report-table"><thead><tr><th>${this.t('guide.islands')}</th><th>${this.t('map.decisions')}</th><th>${this.t('map.quiz')}</th><th>${this.t('hud.stars')}</th></tr></thead><tbody>${rows}</tbody></table>`
    r.querySelector('.rp-name')!.textContent = d.playerName || '—'
    const account = r.querySelector('.rp-account')
    if (account) account.textContent = this.accounts.account ? this.t('account.connected', { name: this.accounts.account.nickname }) : this.t('account.none')
    // A printed sheet needs its own date; Latin digits keep it unambiguous on paper.
    const stamp = new Date().toLocaleDateString(document.documentElement.lang.startsWith('en') ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
    this.q('.rp-date').textContent = stamp
    // The counts in the intro come from the content, so the guide cannot claim an old number of moments.
    const intro = this.q<HTMLElement>('.guide-intro')
    intro.textContent = this.t('guide.intro', { d: this.i18n.n(ISLANDS[0].decisions.length), q: this.i18n.n(ISLANDS[0].quiz.length) })
    // The privacy note follows the configured account and the persisted local-only hold.
    const privacy = this.q<HTMLElement>('.guide-privacy')
    const key = this.privacyKey()
    privacy.dataset.i18n = key
    privacy.textContent = this.t(key)
  }

  private privacyKey(): string {
    if (this.save.localPersistenceUnavailable) return 'guide.privacyUnavailable'
    if (this.save.recovery) return 'guide.privacyRecovery'
    if (!accountsReady()) return this.save.cloudRecoveryBlocked ? 'guide.privacyHeldLocal' : 'guide.privacy'
    if (this.save.cloudRecoveryBlocked) return 'guide.privacyHeld'
    return this.accounts.connected ? 'guide.privacyAccount' : 'guide.privacyNoAccount'
  }

  private backupStatus(key: string): void {
    const status = this.q<HTMLElement>('[data-slot="backup-status"]')
    status.dataset.backupResult = key
    status.textContent = key ? this.t(key) : ''
  }

  private downloadBackup(): void {
    // Do not export temporary defaults from a malformed record as if it were the original.
    const raw = this.save.recovery ? null : exportPortableSave(this.save.data)
    if (raw === null) { this.backupStatus('backup.unavailable'); return }
    let url: string | undefined
    try {
      url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'nexo-progress.json'
      a.hidden = true
      document.body.append(a)
      a.click()
      a.remove()
      this.backupStatus('backup.downloaded')
    } catch {
      this.backupStatus('backup.unavailable')
    } finally {
      if (url) { const objectUrl = url; window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000) }
    }
  }

  private async readBackup(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    input.value = ''
    if (!file || this.screen !== 'settings' || this.readingBackup) return
    const checkpoint = this.save.importCheckpoint()
    if (!checkpoint) { this.backupStatus('backup.failed'); return }
    if (file.size > MAX_PORTABLE_BYTES) { this.backupStatus('backup.invalid'); return }
    this.readingBackup = true
    const revision = this.screenRevision
    try {
      const parsed = parsePortableSave(await file.text())
      if (this.screen !== 'settings' || this.screenRevision !== revision) return
      if (!parsed) { this.backupStatus('backup.invalid'); return }
      if (!window.confirm(this.t('backup.confirm', { xp: this.i18n.n(parsed.xp) }))) {
        this.backupStatus('backup.cancelled')
        return
      }
      if (!this.save.importLocal(portableToLocal(parsed, checkpoint.data), checkpoint)) {
        this.backupStatus('backup.failed')
        return
      }
      // Full reload reconstructs language, theme, progress and game world from the committed
      // record. The persisted hold prevents an automatic account pull/push on startup.
      window.location.reload()
    } catch {
      this.backupStatus('backup.invalid')
    } finally {
      this.readingBackup = false
      if (this.screen === 'settings') this.q<HTMLElement>('[data-action="backup-import"]').focus()
    }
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
      if (this.save.cloudRecoveryBlocked) {
        const note = document.createElement('p')
        note.className = 'd-note account-recovery'
        note.setAttribute('role', 'status')
        note.textContent = this.t(this.save.localPersistenceUnavailable ? 'guide.privacyUnavailable' : this.save.recovery ? 'account.recoveryLocalFirst' : 'account.recoveryRestore')
        body.append(note)
        if (!this.save.recovery && !this.save.localPersistenceUnavailable) {
          const restore = document.createElement('button')
          restore.className = 'btn btn-small'
          restore.dataset.nav = ''
          restore.dataset.action = 'account-restore-recovery'
          restore.textContent = this.t('account.recoveryButton')
          body.append(restore)
        }
      }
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
    notes[0].textContent = this.t(this.save.localPersistenceUnavailable ? 'guide.privacyUnavailable' : this.save.recovery ? 'account.recoveryLocalFirst' : this.save.cloudRecoveryBlocked ? 'account.recoverySignIn' : 'account.intro')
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
    if (this.save.localPersistenceUnavailable) {
      for (const button of body.querySelectorAll<HTMLButtonElement>('button')) button.disabled = true
    }
  }

  private accountError(message: string): void {
    const el = this.q('.account-error')
    if (!el) return
    el.textContent = message
    el.classList.toggle('is-hidden', !message)
  }

  private async createAccount(): Promise<void> {
    if (this.save.localPersistenceUnavailable) return this.accountError(this.t('guide.privacyUnavailable'))
    const nickname = (this.q<HTMLInputElement>('.account-nick-input')?.value || this.save.data.playerName || '').trim()
    if (nickname.length < 2) return this.accountError(this.t('account.nickname'))
    this.accountError('')
    const res = await this.accounts.create(nickname)
    if (!res.ok) return this.accountError(this.t(res.error === 'recovery' ? 'account.recoveryFailed' : res.error === 'offline' ? 'account.offline' : res.error === 'nickname' ? 'account.nickname' : 'account.notFound'))
    this.audio.play('badge')
    this.renderAccount()
    this.refreshAccountStatus()
  }

  private async signInAccount(): Promise<void> {
    if (this.save.localPersistenceUnavailable) return this.accountError(this.t('guide.privacyUnavailable'))
    const code = this.q<HTMLInputElement>('.account-code-input')?.value ?? ''
    if (this.save.cloudRecoveryBlocked && !this.save.recovery && !window.confirm(this.t('account.recoveryConfirm'))) return
    this.accountError('')
    const recoverySignIn = this.save.cloudRecoveryBlocked
    const res = await this.accounts.signIn(code)
    if (!res.ok) {
      const key = res.error === 'recovery' ? 'account.recoveryFailed' : res.error === 'bad_code' ? 'account.badCode' : res.error === 'not_found' ? 'account.notFound' : 'account.offline'
      return this.accountError(this.t(key))
    }
    if (recoverySignIn) { window.location.reload(); return }
    this.audio.play('badge')
    this.audio.play('level')
    this.renderAccount()
    this.refreshAccountStatus()
  }

  /** The little status label in Settings, and the hero button that opens the account screen. */
  refreshAccountStatus(): void {
    this.syncHeroSave()
    const account = this.accounts.account
    const el = this.root.querySelector('.account-status')
    if (el) el.textContent = account ? account.nickname + (this.save.cloudRecoveryBlocked ? ' — ' + this.t('account.recoveryPaused') : '') : this.t('account.none')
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

  recoveryNotice(key: string | null): void {
    if (this.recoveryKey === key) return
    this.recoveryKey = key
    const notice = this.q<HTMLElement>('.input-recovery')
    notice.textContent = key ? this.t(key) : ''
    notice.classList.toggle('is-hidden', !key)
    if (key && this.screen === 'hud') this.toast(this.t(key), 'info')
  }

  // ─── settings ───────────────────────────────────────────────────────────

  refreshSettings(): void {
    const privacy = this.q<HTMLElement>('.settings-privacy')
    privacy.dataset.i18n = this.privacyKey()
    privacy.textContent = this.t(this.privacyKey())
    const d = this.save.data
    if (d.muted || !d.narration) this.stopNarration()
    this.q<HTMLInputElement>('[name="musicVolume"]').value = String(d.musicVolume)
    this.q<HTMLInputElement>('[name="sfxVolume"]').value = String(d.sfxVolume)
    this.q<HTMLInputElement>('[name="sensitivity"]').value = String(d.sensitivity)
    for (const t of this.qa<HTMLButtonElement>('.toggle')) {
      const on = d[t.dataset.setting as 'muted'] === true
      t.setAttribute('aria-pressed', String(on))
      t.querySelector('span')!.textContent = on ? this.t('settings.on') : this.t('settings.off')
    }
    for (const b of this.qa<HTMLButtonElement>('.seg button')) {
      const key = b.parentElement!.dataset.setting as 'quality' | 'fontScale' | 'locale' | 'sensitivity'
      const current = String(d[key])
      b.setAttribute('aria-pressed', String(b.dataset.value === current))
    }
    this.q('[data-sensitivity-status]').textContent = this.t('settings.sensitivityValue', {n:this.i18n.n(d.sensitivity)})
    for (const chip of this.qa<HTMLButtonElement>('[data-acc-glasses]')) chip.setAttribute('aria-pressed', String(chip.dataset.accGlasses === d.accessories.glasses))
    for (const chip of this.qa<HTMLButtonElement>('[data-acc-hat]')) chip.setAttribute('aria-pressed', String(chip.dataset.accHat === d.accessories.hat))
    this.refreshAccountStatus()
    for (const r of this.qa<HTMLInputElement>('input[type="range"]')) r.style.setProperty('--fill', `${((Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min))) * 100}%`)
    this.renderThemes()
    this.refreshKeyBindings()
  }

  // ─── narration ──────────────────────────────────────────────────────────

  private answerState(correct: boolean): string {
    return `<span class="answer-state"><i class="answer-state-icon">${correct ? ICON.check : ICON.cross}</i> ${this.t(correct ? 'quiz.correctAnswer' : 'quiz.incorrectAnswer')}</span>`
  }

  private narrationControls(): string {
    return `<div class="d-narration"><button data-nav class="d-speak" data-action="speak" aria-label="${this.t('quiz.readAloud')}">${ICON.speaker}<span>${this.t('quiz.readAloud')}</span></button><button data-nav class="d-stop" data-action="speak-stop"><span>${this.t('quiz.stopReading')}</span></button><span class="d-narration-status" role="status"></span></div>`
  }

  private narrationStatus(key: string): void {
    const status = this.root.querySelector('.d-narration-status')
    if (status) status.textContent = key ? this.t(key) : ''
  }

  private stopNarration(report = false): void {
    const utterance = this.narrationUtterance
    this.narrationUtterance = null
    if (utterance) {
      try { window.speechSynthesis.cancel() } catch { /* optional device API */ }
    }
    if (report || utterance) this.narrationStatus(report ? 'quiz.narrationStopped' : '')
  }

  private speak(text: string, explicit = false): void {
    this.stopNarration()
    if ((!explicit && !this.save.data.narration) || !text.trim()) return
    if (this.save.data.muted) {
      if (explicit) this.narrationStatus('quiz.narrationMuted')
      return
    }
    try {
      const synth = window.speechSynthesis
      const lang = this.i18n.locale === 'en' ? 'en-GB' : 'ar-EG'
      // Only installed, local voices: never require or send text to a remote speech service.
      const voice = synth?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(lang.slice(0, 2)))
      if (!voice || typeof SpeechSynthesisUtterance === 'undefined') {
        if (explicit) this.narrationStatus('quiz.narrationUnavailable')
        return
      }
      const utterance = new SpeechSynthesisUtterance(text.replace(/[«»]/g, ''))
      utterance.lang = lang
      utterance.voice = voice
      utterance.rate = 0.95
      this.narrationUtterance = utterance
      const finish = (key: string) => {
        if (this.narrationUtterance !== utterance) return
        this.narrationUtterance = null
        this.narrationStatus(key)
      }
      utterance.onend = () => finish('')
      utterance.onerror = () => finish('quiz.narrationUnavailable')
      this.narrationStatus('quiz.narrationReading')
      synth.speak(utterance)
    } catch {
      this.narrationUtterance = null
      if (explicit) this.narrationStatus('quiz.narrationUnavailable')
    }
  }

  // ─── events ─────────────────────────────────────────────────────────────

  private onClick(e: MouseEvent): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action], [data-track-island], [data-track-station], .toggle, .seg button, [data-opt], [data-hero], [data-settings-hero], [data-theme-pick], [data-challenge], [data-act], [data-companion], [data-acc-glasses], [data-acc-hat]')
    if (!target) return
    this.audio.unlock()
    if (target.dataset.trackStation !== undefined) {
      const id = target.dataset.trackStation
      if (this.screen === 'map' && /^island-\d+-(decision|quiz)$|^activity-(lantern|post|signal|robot|dolphin)$|^boss$/.test(id) && this.actions.trackStation(id)) {
        this.trackedIndex = null
        this.trackedStation = id
        const modal = this.q<HTMLElement>('.screen-map .modal')
        const scroll = modal.scrollTop
        this.renderMap()
        this.q<HTMLElement>(`[data-track-station="${id}"]`).focus({ preventScroll: true })
        modal.scrollTop = scroll
      }
      return
    }
    if (target.dataset.trackIsland !== undefined) {
      const raw = target.dataset.trackIsland
      if (!raw || !/^(?:0|[1-9]\d*)$/.test(raw)) return
      const index = Number(raw)
      if (!Number.isSafeInteger(index) || index >= ISLANDS.length || !this.progress.unlocked(index)) return
      if (this.actions.trackIsland(index)) {
        this.trackedIndex = index
        this.trackedStation = null
        this.renderMap()
        this.q<HTMLElement>(`[data-track-island="${index}"]`)?.focus({ preventScroll: true })
      }
      return
    }
    if (isCompanionId(target.dataset.companion)) {
      const id = target.dataset.companion
      const modal = this.q('.companions-modal')
      const scroll = modal.scrollTop
      this.actions.settings({ companion: id })
      this.renderCompanions()
      this.refreshPortraits()
      this.q<HTMLElement>(`[data-companion="${id}"]`)?.focus({ preventScroll: true })
      modal.scrollTop = scroll
      this.audio.play('owl')
      return
    }
    if (target.dataset.act) return this.activityStep(target.dataset.act)
    if (target.dataset.challenge) return this.judgeChallenge(target.dataset.challenge === 'fake')
    if (target.dataset.opt !== undefined) return this.pick(Number(target.dataset.opt))
    if (target.dataset.settingsHero !== undefined) {
      if (this.screen !== 'settings' || !isHero(target.dataset.settingsHero)) return
      this.actions.settings({ hero: target.dataset.settingsHero })
      this.syncHeroSave()
      this.audio.play('ui')
      return
    }
    if (target.dataset.accGlasses !== undefined || target.dataset.accHat !== undefined) {
      const glasses = target.dataset.accGlasses
      const hat = target.dataset.accHat
      if (this.screen !== 'settings') return
      if (glasses !== undefined && isGlasses(glasses)) this.actions.settings({ accessories: { ...this.save.data.accessories, glasses } })
      else if (hat !== undefined && isHatChoice(hat)) this.actions.settings({ accessories: { ...this.save.data.accessories, hat } })
      else return
      this.refreshSettings()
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
      const key = target.dataset.setting as 'muted' | 'invertY' | 'reducedMotion' | 'hints' | 'narration' | 'autoQuality' | 'untimedQuiz'
      this.actions.settings({ [key]: !this.save.data[key] })
      this.refreshSettings()
      this.audio.play('ui')
      return
    }
    if (target.matches('.seg button')) {
      const key = target.parentElement!.dataset.setting
      if (key === 'quality') this.actions.settings({ quality: target.dataset.value as Quality })
      if (key === 'fontScale') this.actions.settings({ fontScale: Number(target.dataset.value) })
      if (key === 'sensitivity') this.actions.settings({ sensitivity: Number(target.dataset.value) })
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
        else this.push('hero',target)
        break
      case 'movement-practice': this.actions.movementPractice(); break
      case 'movement-practice-restart': this.actions.restartMovementPractice(); break
      case 'hero-go': this.confirmHero(); break
      case 'suggest': {
        const input = this.q<HTMLInputElement>('.nick-input')
        input.value = NICKS[Math.floor(Math.random() * NICKS.length)]
        this.q('.nick-error').classList.add('is-hidden')
        break
      }
      case 'resume': this.actions.resume(); break
      case 'quit': this.trackedStation = null; this.trackedIndex = null; this.actions.quit(); break
      case 'settings': this.push('settings',target); break
      case 'backup-export': if (this.screen === 'settings') this.downloadBackup(); break
      case 'backup-import':
        if (this.screen === 'settings' && !this.readingBackup) {
          this.backupStatus('')
          this.q<HTMLInputElement>('[data-backup-file]').click()
        }
        break
      case 'reset-keys':
        if (this.screen === 'settings') { this.actions.settings({ keyboardBindings: { ...DEFAULT_KEYS } }); this.refreshKeyBindings(); this.renderHint(); if (this.prompt) this.setPrompt(this.prompt); this.q('[data-key-status]').textContent = this.t('controls.keysReset') }
        break
      case 'heroes': this.push('heroes',target); break
      case 'map': this.push('map',target); break
      case 'map-help-dismiss': this.mapHintDismissed=true;this.renderMapHint();this.q<HTMLElement>('[data-action="map-help-show"]').focus();break
      case 'map-help-show': this.mapHintDismissed=false;this.renderMapHint();this.q<HTMLElement>('[data-action="map-help-dismiss"]').focus();break
      case 'map-review-moments': this.startMapReview(Number(target.dataset.island),'decision',target);break
      case 'map-review-quiz': this.startMapReview(Number(target.dataset.island),'quiz',target);break
      case 'map-review-retry': if(this.mapReview) this.startMapReview(this.mapReview.island,this.mapReview.kind);break
      case 'track-auto':
        if (this.actions.trackIsland(null)) {
          this.trackedIndex = null
          this.trackedStation = null
          this.renderMap()
        }
        break
      case 'guide': this.push('guide',target); break
      case 'classroom': if (this.screen === 'guide') this.push('classroom',target); break
      case 'discussion': if (this.screen === 'classroom') this.push('discussion',target); break
      case 'lesson-cards': if (this.screen === 'classroom' || this.screen === 'school-offline') this.push('lesson-cards',target); break
      case 'lesson-cards-print': if (this.screen === 'lesson-cards') window.print(); break
      case 'school-offline': if (this.screen === 'classroom') this.push('school-offline',target); break
      case 'classroom-print': if (this.screen === 'classroom') window.print(); break
      case 'discussion-prev': this.changeDiscussion(this.discussionIndex - 1); break
      case 'discussion-next': this.changeDiscussion(this.discussionIndex + 1); break
      case 'discussion-restart': this.changeDiscussion(0); break
      case 'discussion-reveal':
        if (this.screen === 'discussion') {
          this.discussionRevealed = !this.discussionRevealed
          this.renderDiscussion()
        }
        break
      case 'app': this.push('app',target); break
      case 'companions': this.push('companions',target); break
      // The report prints on its own; the whole guide (lessons and tips) has its own button.
      case 'print': this.printSheet(true); break
      case 'print-guide': this.printSheet(false); break
      case 'back': this.back(); break
      case 'pause': window.dispatchEvent(new CustomEvent('game:pause')); break
      case 'hud-map': window.dispatchEvent(new CustomEvent('game:map')); break
      case 'emote-wave': case 'emote-cheer': case 'emote-spin': {
        const id = String(target.dataset.action).slice('emote-'.length)
        if (isEmoteId(id)) this.actions.emote(id)
        break
      }
      case 'account': this.push('account',target); break
      case 'account-restore-recovery':
        if (this.save.localPersistenceUnavailable) { this.renderAccount(); break }
        if (window.confirm(this.t('account.recoveryConfirm'))) {
          ;(target as HTMLButtonElement).disabled = true
          void this.accounts.restoreRecovery().then(ok => {
            if (ok) { window.location.reload(); return }
            this.renderAccount()
            this.refreshAccountStatus()
            if (!ok) {
              const notice = this.root.querySelector('.account-recovery')
              if (notice) notice.textContent = this.t('account.recoveryFailed')
            }
          }).catch(() => {
            this.renderAccount()
            const notice = this.root.querySelector('.account-recovery')
            if (notice) notice.textContent = this.t('account.recoveryFailed')
          })
        }
        break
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
      case 'practice-title':
      case 'practice-challenge': this.openPracticeConfig(target); break
      case 'practice-again': this.startChallenge(true); break
      case 'practice-topic': {
        if (this.flow?.kind === 'practice-config' && isPracticeTopic(target.dataset.practiceTopic)) {
          this.flow.topic = target.dataset.practiceTopic
          this.updatePracticeConfig()
        }
        break
      }
      case 'practice-length': {
        if (this.flow?.kind === 'practice-config' && (target.dataset.practiceLength === 'short' || target.dataset.practiceLength === 'full')) {
          this.flow.short = target.dataset.practiceLength === 'short'
          this.updatePracticeConfig()
        }
        break
      }
      case 'practice-begin': {
        if (this.flow?.kind === 'practice-config') {
          const pool = practiceTopicIndices(PRACTICE_CARDS, this.flow.topic)
          this.practicePool = shuffled(pool, Date.now() & 0xffff).slice(0, practiceRoundSize(pool.length, this.flow.short))
          if (this.practicePool.length) this.startChallenge(true)
        }
        break
      }
      case 'practice-missed': {
        if (this.flow?.kind === 'challenge-result' && this.flow.practice && this.flow.missed.length)
          this.startChallenge(true, this.flow.missed.map(miss => miss.index))
        break
      }
      case 'practice-exit': this.practiceExit(); break
      case 'flow-next': this.flowNext(); break
      case 'flow-retry': {
        const f = this.flow
        if (f && 'answered' in f && f.answered && (f.kind !== 'boss-quiz' || !f.ok)) {
          f.answered = false
          if (f.kind === 'boss-quiz') f.ok = false
          this.q('.d-feedback').innerHTML = ''
          this.renderOptions(-1)
          requestAnimationFrame(() => this.navItems()[0]?.focus({ preventScroll: true }))
        }
        break
      }
      case 'flow-close': this.endFlow(); break
      case 'activity-other': this.activityStep(`lantern:${target.dataset.to ?? 'start'}`); break
      case 'quiz-retake': {
        this.queue = this.queue.filter(x => x.kind !== 'island-done')
        const spec = ISLANDS[this.lastQuizIsland]
        const seed = Date.now() & 0xffff
        this.startFlow({ kind: 'quiz', island: this.lastQuizIsland, qs: spec.quiz.map((q, k) => ({ q, opts: shuffled(q.options, seed + k * 31) })), at: 0, correct: 0, shownAt: performance.now(), answered: false, speed: 0, untimed: this.save.data.untimedQuiz, missed: [] })
        break
      }
      case 'save-recovery-accept':
        if (this.save.acceptRecovery()) {
          this.renderSaveRecovery()
          this.refreshAccountStatus()
          this.q<HTMLElement>('[data-action="play"]').focus()
        } else this.set('save-recovery-text', this.t('save.recovery.failed'))
        break
      case 'boss-go':
        if (this.flow?.kind !== 'boss-intro' || !this.progress.bossOpen) break
        this.flow = null
        this.show('hud')
        this.showBossHud(true)
        this.actions.startBoss()
        break
      case 'open-heroes': this.endFlow(); this.push('heroes',target); break
      case 'speak': {
        // Read the current question/feedback, not stale speech or control text.
        const body = this.q<HTMLElement>('.dialog-body')
        const controls = body.querySelector<HTMLElement>('.d-narration')
        this.speak(controls ? body.innerText.replace(controls.innerText, '') : body.innerText, true)
        break
      }
      case 'speak-stop': this.stopNarration(true); break
      case 'reset':
        if (this.screen !== 'settings' || !window.confirm(this.t('settings.resetConfirm'))) break
        if (this.actions.resetProgress()) {
          this.trackedStation = null
          this.trackedIndex = null
          this.set('reset-status', '')
        } else {
          this.set('reset-status', this.t('settings.resetFailed'))
          this.refreshSettings()
        }
        break
      case 'retry-boot': location.reload(); break
    }
  }

  private onInput(e: Event): void {
    const el = e.target as HTMLInputElement
    if (el.matches('.screen-hero .nick-input')) {
      if (el.value.trim().length >= 2) this.q('.nick-error').classList.add('is-hidden')
      return
    }
    if (el.type !== 'range') return
    el.style.setProperty('--fill', `${((Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100}%`)
    this.actions.settings({ [el.name]: Number(el.value) } as Partial<SaveData>)
    if (el.name === 'sensitivity') {
      this.q('[data-sensitivity-status]').textContent = this.t('settings.sensitivityValue', {n:this.i18n.n(Number(el.value))})
      for (const button of this.qa<HTMLButtonElement>('[data-setting="sensitivity"] button'))
        button.setAttribute('aria-pressed', String(Number(button.dataset.value) === Number(el.value)))
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (this.screen === 'hud' || this.screen === 'boot') return
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
    const target = e.target as HTMLElement
    const typing = target.matches?.('input:not([type="range"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]')
    const nativeArrows = target.matches?.('input, textarea, select, [contenteditable="true"]')
    if (e.code === 'Tab' && this.screen !== 'title') {
      const items = this.navItems()
      const index = items.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      if (items.length) {
        const next = index < 0 ? (e.shiftKey ? items.length - 1 : 0) : (index + (e.shiftKey ? -1 : 1) + items.length) % items.length
        items[next].focus()
      }
      return
    }
    if(this.screen==='dialog' && this.mapReview && e.code==='Escape'){e.preventDefault();this.input.consume('pause');this.endFlow();return}
    if (this.screen === 'dialog' && !typing && (this.flow?.kind === 'practice-config' || ((this.flow?.kind === 'challenge' || this.flow?.kind === 'challenge-result') && this.flow.practice))) {
      if (e.code === 'Escape') {
        e.preventDefault()
        this.input.consume('pause')
        this.practiceExit()
        return
      }
      if (this.flow.kind === 'challenge' && /^Digit[12]$/.test(e.code)) {
        e.preventDefault()
        this.judgeChallenge(e.code === 'Digit1')
        return
      }
    }
    if (this.screen === 'dialog' && !typing && /^Digit[1-4]$/.test(e.code)) {
      this.pick(Number(e.code.slice(5)) - 1)
      return
    }
    if (typing && e.code === 'Enter' && this.screen === 'hero') {
      e.preventDefault()
      this.confirmHero()
      return
    }
    if ((e.code === 'Escape' || (e.code === 'Backspace' && !typing)) && this.screen !== 'title') {
      if (this.screen !== 'pause' && this.screen !== 'dialog') {
        e.preventDefault()
        this.input.consume('pause')
        this.back()
      }
      return
    }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      if (nativeArrows) return
      e.preventDefault()
      this.moveFocus(e.code === 'ArrowDown' ? 1 : -1)
    }
  }

  /** Per-frame gamepad menu navigation (keyboard uses native focus + onKey). */
  frame(frameSeconds: number): void {
    if (this.input.method !== this.lastMethod) {
      this.lastMethod = this.input.method
      if (this.input.method === 'gamepad' && this.screen !== 'hud' && this.screen !== 'boot' &&
          !this.navItems().includes(document.activeElement as HTMLElement)) this.navItems()[0]?.focus()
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
    if (this.input.consume('back') && this.screen !== 'title') {
      if (this.screen !== 'dialog') this.back()
      else if (this.mapReview) this.endFlow()
      else this.practiceExit()
    }
  }

  private navItems(): HTMLElement[] {
    const screen = this.q(`[data-screen="${this.screen}"]`)
    // Include genuine DOM controls even if a later screen designer forgot data-nav.
    return [...screen.querySelectorAll<HTMLElement>('button, input, select, textarea, summary, a[href], [tabindex]')].filter(el =>
      el.tabIndex >= 0 && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' &&
      !el.closest('[hidden], [inert], .is-hidden') && !(el as HTMLButtonElement).disabled)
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
      `<div class="row"><span data-i18n="${label}"></span><button data-nav class="toggle" data-setting="${setting}" data-i18n-label="${label}" aria-pressed="false"><i></i><span></span></button></div>`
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
    const accChip = (group: 'glasses' | 'hat', value: string, label: string) =>
      `<button type="button" data-nav class="acc-chip" data-acc-${group}="${value}" data-i18n-label="${label}" aria-pressed="false">${ACC_ICON[value] ?? ''}<b data-i18n="${label}"></b></button>`
    const accPicker = () => `<div class="acc-rows">
      <div class="acc-row"><span data-i18n="acc.glasses"></span><div class="acc-grid" role="group" data-i18n-label="acc.glasses">${GLASSES_IDS.map(id => accChip('glasses', id, `acc.${id}`)).join('')}</div></div>
      <div class="acc-row"><span data-i18n="acc.hat"></span><div class="acc-grid" role="group" data-i18n-label="acc.hat">${HAT_CHOICES.map(id => accChip('hat', id, `acc.${id}`)).join('')}</div></div>
      <p class="acc-hint" data-i18n="acc.hint"></p>
    </div>`
    const logo = `<div class="logo"><img class="logo-img logo-light" src="./ui/logo-full-light.webp" alt="NEXO"><img class="logo-img logo-dark" src="./ui/logo-full-dark.webp" alt="NEXO"></div>`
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
    <p class="save-storage-warning d-note is-hidden" role="status" data-i18n="guide.privacyUnavailable"></p>
    <p class="save-cloud-hold d-note is-hidden" role="status" data-i18n="account.recoveryRestore"></p>
    <section class="save-recovery panel is-hidden" aria-label="" data-i18n-label="save.recovery.title">
      <p data-slot="save-recovery-text" role="status"></p>
      <button data-nav class="btn btn-small" data-action="save-recovery-accept"><span data-i18n="save.recovery.accept"></span></button>
    </section>
    <nav class="menu">
      <button data-nav class="btn btn-primary" data-action="play"><span></span><small data-i18n="map.modeExplore"></small></button>
      <button data-nav class="btn" data-action="practice-title"><span><span data-i18n="challenge.practice.open"></span><br><small data-i18n="map.modePractice"></small></span></button>
      <button data-nav class="btn" data-action="movement-practice"><span data-i18n="movementPractice.title"></span></button>
      <button data-nav class="btn" data-action="companions"><span data-i18n="companions.menu"></span></button>
      <button data-nav class="btn" data-action="map"><span data-i18n="menu.map"></span></button>
      <button data-nav class="btn" data-action="heroes"><span data-i18n="menu.heroes"></span></button>
      <button data-nav class="btn" data-action="settings"><span data-i18n="menu.settings"></span></button>
      <button data-nav class="btn btn-small" data-action="app"><span data-i18n="app.menu"></span></button>
      <button data-nav class="btn btn-ghost" data-action="guide"><span data-i18n="menu.guide"></span></button>
    </nav>
  </div>
  <aside class="title-worlds">
    <h3 data-i18n="menu.world"></h3>
    <div class="theme-picker"></div>
    <div class="offline-chip" data-offline-status role="status" aria-live="polite"></div>
  </aside>
  <footer class="bottom-bar"><small data-i18n="credits.fonts"></small></footer>
</section>

<section class="screen screen-hero screen-modal" data-screen="hero">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="hero.title"></h2>
    ${roster('initial')}
    <label class="nick"><span data-i18n="hero.nick"></span>
      <div class="nick-row"><input data-nav class="nick-input" type="text" maxlength="16" autocomplete="off" spellcheck="false" data-i18n-placeholder="hero.placeholder"><button data-nav class="btn btn-small" data-action="suggest"><span>🎲 <b data-i18n="hero.suggest"></b></span></button></div>
    </label>
    <p class="nick-error is-hidden" role="alert" data-i18n="hero.needNick"></p>
    <div class="account-line">
      <p class="note">☁️ <span data-i18n="account.heroLine"></span></p>
      <div class="d-actions"><button data-nav class="btn btn-small" data-action="account"><span class="account-hero-label" data-i18n="account.create"></span></button></div>
    </div>
    <p class="note">🔒 <span data-i18n="hero.tip"></span></p>
    <p class="note touch-help" data-i18n="controls.touchHelp"></p>
    <div class="controls-help"><span><span data-key-glyph="move"></span> <b data-i18n="controls.move"></b></span><span><span data-key-glyph="jump"></span> <b data-i18n="controls.jump"></b></span><span><span data-key-glyph="sprint"></span> <b data-i18n="controls.run"></b></span><span><span data-key-glyph="interact"></span> <b data-i18n="controls.talk"></b></span><span><kbd>Esc</kbd> <b data-i18n="controls.pause"></b></span><span>🖱️ <b data-i18n="controls.look"></b></span></div>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="hero-go"><span data-i18n="hero.go"></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-hud" data-screen="hud">
  <div class="popups" aria-hidden="true"></div>
  <div class="hud-top-right">
    <div class="hud-player"><div class="hud-level"><b data-slot="level"></b><div class="xp-bar"><i></i></div><small data-slot="xp"></small></div></div>
    <div class="hud-place"><b data-slot="place"></b><div class="hud-counts"><span>${ICON.shield}<b data-slot="shields"></b></span><span>${ICON.letter}<b data-slot="letters"></b></span></div></div>
  </div>
  <div class="hud-top-center">
    <div class="hud-compass"><span class="hud-compass-arrow">${ICON.arrow}</span><b data-slot="target"></b></div>
    <div class="journey-card is-hidden" aria-hidden="true"><small data-slot="journey-kicker"></small><b data-slot="journey-target"></b><div class="journey-progress"><span data-slot="journey-decisions"></span><span data-slot="journey-quiz"></span></div></div>
    <div class="hud-boss"><b>😈 <span data-i18n="boss.phase1"></span></b><div class="boss-bar"><i></i></div><small data-slot="boss-left"></small><span class="boss-feedback" data-slot="boss-feedback" role="status" aria-live="polite"></span></div>
  </div>
  <div class="hud-top-left">
    <button class="hud-btn" data-action="pause" data-i18n-label="hud.pause">${ICON.pause}</button>
    <button class="hud-btn" data-action="hud-map" data-i18n-label="hud.map">${ICON.map}</button>
    <div class="hud-stars">${ICON.star}<b data-slot="stars"></b></div>
    <div class="hud-dash-meter is-hidden" role="img"><span data-i18n="journey.dash"></span><i><b class="hud-dash-meter-fill"></b></i></div>
  </div>
  <section class="movement-practice panel is-hidden" aria-labelledby="movement-practice-title">
    <h2 id="movement-practice-title" data-i18n="movementPractice.title"></h2>
    <p data-i18n="movementPractice.rule"></p>
    <p class="movement-practice-status" role="status" aria-live="polite" aria-atomic="true"></p>
    <div class="movement-practice-actions">
      <button class="btn btn-small" data-action="movement-practice-restart"><span data-i18n="movementPractice.restart"></span></button>
      <button class="btn btn-small" data-action="quit"><span data-i18n="movementPractice.exit"></span></button>
    </div>
  </section>
  <div class="hud-emotes" role="group" data-i18n-label="emote.group">${EMOTE_IDS.map(id => `<button class="hud-btn" data-action="emote-${id}" data-i18n-label="emote.${id}">${ACC_ICON[id]}</button>`).join('')}</div>
  <div class="hud-prompt"></div>
  <div class="owl-bubble" role="status"><span data-companion-face></span><div><b data-i18n="owl.name"></b><p class="owl-text"></p></div></div>
  <div class="toasts" role="status" aria-live="polite"></div>
  <div class="banner"></div>
  <div class="hint" role="status" aria-live="polite" aria-hidden="true"><span></span></div>
  <div class="touch" role="group" data-i18n-label="controls.touchGroup" aria-describedby="touch-directions">
    <div class="touch-stick" aria-hidden="true"><i></i></div>
    <span class="touch-look-label" data-i18n="controls.touchLook"></span>
    <span class="control-sr-only" id="touch-directions" data-i18n="controls.touchDirections"></span>
    <button class="touch-btn touch-talk" data-touch="interact" data-i18n-label="controls.talk"><span data-i18n="hud.talk"></span></button>
    <button class="touch-btn touch-jump" data-touch="jump" data-i18n-label="controls.jump"><span data-i18n="controls.jump"></span></button>
    <button class="touch-btn touch-run" data-touch="sprint" data-i18n-label="controls.run"><span data-i18n="controls.run"></span></button>
    <button class="touch-btn touch-dash" data-touch="dash" data-i18n-label="controls.dash"><span data-i18n="controls.dash"></span><span class="touch-dash-state" aria-hidden="true"></span></button>
  </div>
</section>

<section class="screen screen-dialog screen-modal" data-screen="dialog">
  <div class="modal dialog-card" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><div class="dialog-body"></div></div>
</section>

<section class="screen screen-pause screen-modal" data-screen="pause">
  <div class="modal">
    <h2 class="modal-title" data-i18n="hud.pause"></h2>
    <p class="input-recovery d-note is-hidden" role="status"></p>
    <nav class="menu">
      <button data-nav class="btn btn-primary" data-action="resume"><span data-i18n="menu.resume"></span></button>
      <button data-nav class="btn movement-practice-pause" data-action="movement-practice-restart"><span data-i18n="movementPractice.restart"></span></button>
      <button data-nav class="btn" data-action="companions"><span data-i18n="companions.menu"></span></button>
      <button data-nav class="btn" data-action="map"><span data-i18n="menu.map"></span></button>
      <button data-nav class="btn" data-action="settings"><span data-i18n="menu.settings"></span></button>
      <button data-nav class="btn" data-action="guide"><span data-i18n="menu.guide"></span></button>
      <button data-nav class="btn btn-small" data-action="app"><span data-i18n="app.menu"></span></button>
      <button data-nav class="btn" data-action="quit"><span data-i18n="menu.quit"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-settings screen-modal" data-screen="settings">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="settings.title"></h2>
    <fieldset class="fs-heroes"><legend data-i18n="hero.roster"></legend>${roster('settings')}</fieldset>
    <fieldset class="fs-accessories"><legend data-i18n="acc.title"></legend>${accPicker()}</fieldset>
    <fieldset class="fs-world"><legend data-i18n="settings.world"></legend><div class="theme-picker"></div></fieldset>
    <section class="control-instructions" aria-labelledby="settings-input-instructions"><h3 id="settings-input-instructions" data-i18n="controls.instructions"></h3><p data-i18n="controls.touchDirections"></p><p data-i18n="controls.padDirections"></p><p data-i18n="controls.padActions"></p></section>
    <fieldset class="keyboard-settings"><legend data-i18n="controls.keyboard"></legend><p class="d-note" data-i18n="controls.keyboardNote"></p><div class="keyboard-grid">${BINDINGS.map(action => `<label><span data-i18n="controls.bind.${action}"></span><select data-binding="${action}" data-nav dir="ltr">${AVAILABLE_KEYS.map(code => `<option value="${code}">${keyLabel(code)}</option>`).join('')}</select></label>`).join('')}</div><p class="d-note" data-key-status role="status"></p><button type="button" class="btn btn-small" data-nav data-action="reset-keys"><span data-i18n="controls.resetKeys"></span></button></fieldset>
    <div class="settings-shortcuts"><button data-nav class="btn btn-small" data-action="companions"><span data-i18n="companions.menu"></span></button><button data-nav class="btn btn-small" data-action="app"><span data-i18n="app.menu"></span></button></div>
    <div class="settings-grid">
      <fieldset><legend data-i18n="settings.audio"></legend>
        ${range('musicVolume', 'settings.music', 0, 1, 0.05)}
        ${range('sfxVolume', 'settings.sfx', 0, 1, 0.05)}
        ${toggle('muted', 'settings.mute')}
        ${toggle('narration', 'settings.narration')}
      </fieldset>
      <fieldset><legend data-i18n="settings.controls"></legend>
        <div class="sensitivity-presets">
          <p id="sensitivity-presets-title" data-i18n="settings.sensitivityPresets"></p>
          <div class="seg" data-setting="sensitivity" role="group" aria-labelledby="sensitivity-presets-title">
            <button type="button" data-nav data-value="0.5" data-i18n="settings.sensitivitySlow"></button>
            <button type="button" data-nav data-value="1" data-i18n="settings.sensitivityNormal"></button>
            <button type="button" data-nav data-value="1.8" data-i18n="settings.sensitivityFast"></button>
          </div>
          <p class="d-note" data-sensitivity-status></p>
        </div>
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
        ${toggle('untimedQuiz', 'settings.untimedQuiz')}
        <p class="d-note" data-i18n="quiz.untimedNote"></p>
      </fieldset>
    </div>
    <section class="control-instructions" aria-labelledby="backup-title">
      <h3 id="backup-title" data-i18n="backup.title"></h3>
      <p class="settings-privacy" data-i18n="guide.privacy"></p>
      <p data-i18n="backup.scope"></p>
      <p data-i18n="backup.keepPrivate"></p>
      <div class="menu menu-row">
        <button type="button" data-nav class="btn btn-small" data-action="backup-export"><span data-i18n="backup.export"></span></button>
        <button type="button" data-nav class="btn btn-small" data-action="backup-import"><span data-i18n="backup.import"></span></button>
        <input type="file" data-backup-file accept=".json,application/json" hidden>
      </div>
      <p role="status" class="d-note" data-slot="backup-status"></p>
    </section>
    <section class="control-instructions" aria-labelledby="reset-title">
      <h3 id="reset-title" data-i18n="settings.reset"></h3>
      <p id="reset-removes" data-i18n="settings.resetRemoves"></p>
      <p id="reset-keeps" data-i18n="settings.resetKeeps"></p>
      <p id="reset-cloud" data-i18n="settings.resetCloud"></p>
      <p role="status" class="d-note" data-slot="reset-status"></p>
      <div class="menu menu-row"><button type="button" data-nav class="btn btn-danger" data-action="reset" aria-describedby="reset-removes reset-keeps reset-cloud"><span data-i18n="settings.reset"></span></button></div>
    </section>
    <nav class="menu menu-row"><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-map screen-modal" data-screen="map">
  <div class="modal modal-wide">
    <h2 class="modal-title" data-i18n="map.title"></h2>
    <div class="map-guidance"><button data-nav class="btn btn-small" data-action="track-auto"><span data-i18n="map.trackAuto"></span></button></div>
    <aside class="map-help"><h3 data-i18n="map.hintTitle"></h3><p data-i18n="map.hintExplore"></p><p data-i18n="map.hintAssessment"></p><p data-i18n="map.hintPractice"></p><p data-i18n="map.hintControls"></p><button data-nav class="btn btn-small" data-action="map-help-dismiss"><span data-i18n="map.hintDismiss"></span></button></aside>
    <button data-nav class="btn btn-small is-hidden" data-action="map-help-show"><span data-i18n="map.hintShow"></span></button>
    <p class="map-count" aria-live="polite"></p><p class="map-recommendation" aria-live="polite"></p>
    <ol class="map-list"></ol>
    <h3 class="sub-title" data-i18n="map.badges"></h3>
    <ul class="badge-grid"></ul>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="practice-challenge"><span><span data-i18n="challenge.practice.open"></span><br><small data-i18n="map.modePractice"></small></span></button><button data-nav class="btn" data-action="challenge"><span><span data-i18n="challenge.open"></span><br><small data-i18n="map.modeAssessment"></small></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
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

<section class="screen screen-app screen-modal" data-screen="app">
  <div class="modal modal-wide app-card">
    <h2 class="modal-title" data-i18n="app.title"></h2>
    <p class="note" data-i18n="app.intro"></p>
    <div class="offline-chip" data-offline-status role="status" aria-live="polite"></div>
    <div class="app-help" data-pwa-help></div>
    <div class="d-actions"><button data-nav class="btn btn-primary" data-pwa-install hidden></button><button data-nav class="btn" data-pwa-update hidden></button><button data-nav class="btn" data-pwa-retry hidden></button></div>
    <p class="note" data-i18n="app.limits"></p>
    <nav class="menu menu-row"><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>

<section class="screen screen-companions screen-modal" data-screen="companions">
  <div class="modal modal-wide companions-modal">
    <h2 class="modal-title" data-i18n="companions.title"></h2>
    <p class="note" data-i18n="companions.intro"></p>
    <div class="companion-selected" role="status" aria-live="polite"></div>
    <div class="companion-grid"></div>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="back"><span data-i18n="companions.done"></span></button></nav>
  </div>
</section>

<section class="screen screen-classroom screen-modal" data-screen="classroom">
  <div class="modal modal-wide classroom">
    <h2 class="modal-title" data-i18n="classroom.title"></h2>
    <p data-i18n="classroom.intro"></p>
    <p data-i18n="classroom.materials"></p>
    <ol class="classroom-steps"></ol>
    <aside class="safety-conversation control-instructions">
      <h3 data-i18n="classroom.safetyTitle"></h3>
      <p data-i18n="classroom.safetyChild"></p>
      <p data-i18n="classroom.safetyAdult"></p>
      <p data-i18n="classroom.safetyPrivacy"></p>
    </aside>
    <p class="classroom-footer" data-i18n="classroom.footer"></p>
    <nav class="menu menu-row">
      <button type="button" data-nav class="btn btn-primary" data-action="classroom-print"><span data-i18n="classroom.print"></span></button>
      <button type="button" data-nav class="btn" data-action="discussion"><span data-i18n="classroom.discussion"></span></button>
      <button type="button" data-nav class="btn" data-action="lesson-cards"><span data-i18n="classroom.referenceOpen"></span></button>
      <button type="button" data-nav class="btn" data-action="school-offline"><span data-i18n="classroom.schoolOpen"></span></button>
      <button type="button" data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-lesson-cards screen-modal" data-screen="lesson-cards">
  <div class="modal modal-wide lesson-cards">
    <h2 class="modal-title" data-i18n="classroom.referenceTitle"></h2>
    <p class="lesson-card-intro" data-i18n="classroom.referenceIntro"></p>
    <div class="lesson-card-sheets"></div>
    <nav class="menu menu-row">
      <button type="button" data-nav class="btn btn-primary" data-action="lesson-cards-print"><span data-i18n="classroom.referencePrint"></span></button>
      <button type="button" data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-school-offline screen-modal" data-screen="school-offline">
  <div class="modal modal-wide school-offline">
    <h2 class="modal-title" data-i18n="classroom.schoolTitle"></h2>
    <p data-i18n="classroom.schoolIntro"></p>
    <ol class="school-offline-steps">
      <li><h3 data-i18n="classroom.schoolPermissionTitle"></h3><p data-i18n="classroom.schoolPermission"></p></li>
      <li><h3 data-i18n="classroom.schoolPrepareTitle"></h3><p data-i18n="classroom.schoolPrepare"></p></li>
      <li><h3 data-i18n="classroom.schoolCheckTitle"></h3><p data-i18n="classroom.schoolCheck"></p></li>
      <li><h3 data-i18n="classroom.schoolStorageTitle"></h3><p data-i18n="classroom.schoolStorage"></p></li>
    </ol>
    <section class="control-instructions" aria-labelledby="school-offline-status-title">
      <h3 id="school-offline-status-title" data-i18n="classroom.schoolStatus"></h3>
      <div class="offline-chip" data-offline-status role="status" aria-live="polite"></div>
      <p data-i18n="classroom.schoolStatusNote"></p>
    </section>
    <p class="note" data-i18n="classroom.schoolFallback"></p>
    <nav class="menu menu-row">
      <button type="button" data-nav class="btn btn-primary" data-action="app"><span data-i18n="classroom.schoolApp"></span></button>
      <button type="button" data-nav class="btn" data-action="lesson-cards"><span data-i18n="classroom.referenceOpen"></span></button>
      <button type="button" data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-discussion screen-modal" data-screen="discussion">
  <div class="modal modal-wide discussion">
    <h2 class="modal-title" data-i18n="classroom.discussionTitle"></h2>
    <p data-i18n="classroom.discussionIntro"></p>
    <aside class="safety-conversation control-instructions">
      <h3 data-i18n="classroom.safetyTitle"></h3>
      <p data-i18n="classroom.safetyChild"></p>
      <p data-i18n="classroom.safetyAdult"></p>
      <p data-i18n="classroom.safetyPrivacy"></p>
    </aside>
    <section class="discussion-card control-instructions" aria-labelledby="discussion-topic">
      <p class="discussion-position" role="status"></p>
      <h3 class="discussion-topic" id="discussion-topic" tabindex="-1"></h3>
      <p class="discussion-prompt"></p>
      <p class="discussion-question"></p>
      <button type="button" data-nav class="btn" data-action="discussion-reveal" aria-controls="discussion-takeaway" aria-expanded="false"></button>
      <div id="discussion-takeaway" hidden>
        <h4 data-i18n="classroom.takeaway"></h4>
        <p class="discussion-takeaway-text"></p>
      </div>
    </section>
    <nav class="menu menu-row">
      <button type="button" data-nav class="btn" data-action="discussion-prev"><span data-i18n="classroom.previous"></span></button>
      <button type="button" data-nav class="btn btn-primary" data-action="discussion-next"><span data-i18n="classroom.next"></span></button>
      <button type="button" data-nav class="btn" data-action="discussion-restart"><span data-i18n="classroom.restart"></span></button>
      <button type="button" data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button>
    </nav>
  </div>
</section>

<section class="screen screen-guide screen-modal" data-screen="guide">
  <div class="modal modal-wide guide">
    <h2 class="modal-title" data-i18n="guide.title"></h2>
    <p class="guide-intro" data-i18n="guide.intro"></p>
    <p class="rule" data-i18n="guide.rule"></p>
    <nav class="menu menu-row"><button type="button" data-nav class="btn" data-action="classroom"><span data-i18n="classroom.open"></span></button></nav>
    <section class="control-instructions" aria-labelledby="guide-input-instructions"><h3 id="guide-input-instructions" data-i18n="controls.instructions"></h3><p data-i18n="controls.touchDirections"></p><p data-i18n="controls.padDirections"></p><p data-i18n="controls.padActions"></p></section>
    <details class="cue-guide control-instructions"><summary data-nav data-i18n="cue.title"></summary><p data-i18n="cue.intro"></p><ul>${SFX_NAMES.map(name => `<li data-i18n="cue.${name}"></li>`).join('')}</ul></details>
    <section class="guide-learning"><h3 class="sub-title" data-i18n="guide.journey"></h3><p class="guide-journey-totals"></p><ol class="guide-lessons"></ol></section>
    <section class="guide-reference" aria-labelledby="guide-reference-heading"><h3 class="sub-title" id="guide-reference-heading" data-i18n="guide.reference"></h3><p class="note" data-i18n="guide.referenceNote"></p><div class="guide-island-reference"></div></section>
    <h3 class="sub-title" data-i18n="guide.tips"></h3>
    <ul class="guide-tips"></ul>
    <section class="report-sheet">
      <h3 class="sub-title" data-i18n="guide.report"></h3>
      <p class="report-meta"><span data-i18n="guide.reportDate"></span>: <span class="rp-date"></span></p>
      <div class="guide-report"></div>
      <p class="note score-limits" data-i18n="guide.scoreLimits"></p>
      <section class="report-interpretation">
        <h4 data-i18n="guide.metricTitle"></h4>
        <ul>
          <li data-i18n="guide.metricAccuracy"></li>
          <li data-i18n="guide.metricQuiz"></li>
          <li data-i18n="guide.metricXp"></li>
        </ul>
        <h4 data-i18n="guide.transferTitle"></h4>
        <p data-i18n="guide.transferIntro"></p>
        <p data-i18n="guide.transferFooter"></p>
      </section>
      <p class="note report-print-privacy" data-i18n="guide.printPrivacy"></p>
      <p class="note guide-privacy" data-i18n="guide.privacy"></p>
      <p class="report-foot" data-i18n="guide.reportFoot"></p>
    </section>
    <nav class="menu menu-row"><button data-nav class="btn btn-primary" data-action="print"><span data-i18n="guide.print"></span></button><button data-nav class="btn" data-action="print-guide"><span data-i18n="guide.printAll"></span></button><button data-nav class="btn" data-action="back"><span data-i18n="menu.back"></span></button></nav>
  </div>
</section>`
  }
}

export { XP }
