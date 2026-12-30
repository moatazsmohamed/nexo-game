import './styles/main.css'
import './styles/mobile.css'
import './styles/journey.css'
import './styles/heroRoster.css'
import './styles/accessories.css'
import './styles/emotes.css'
import './styles/readability.css'
import { Audio } from './engine/audio'
import { Accounts } from './engine/accounts'
import { I18n } from './engine/i18n'
import { Input } from './engine/input'
import { GameLoop } from './engine/loop'
import { QualityGovernor } from './engine/perf'
import { initPwa } from './engine/pwa'
import { SaveStore, progressScore, type SaveData } from './engine/save'
import type { Quality } from './engine/save'
import type { Game } from './game/game'
import { layoutOf } from './game/layouts'
import { Progress } from './game/progress'
import { TouchControls } from './ui/touch'
import { Ui } from './ui/ui'

/** One message for every way the 3D bundle can fail to arrive, so the child can try again. */
function showBootError(): void {
  const label = document.querySelector('.boot-label')
  const retry = document.querySelector('.boot-retry')
  if (label) label.textContent = document.documentElement.lang === 'en'
    ? 'Something went wrong while loading the game. Check that your device supports WebGL and try again.'
    : 'حصلت مشكلة واحنا بنحمّل اللعبة. اتأكد إن الجهاز بيدعم WebGL وجرّب تاني.'
  retry?.classList.remove('is-hidden')
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  const save = new SaveStore()
  const accounts = new Accounts(save)
  // Every save change is a sync point; the account layer debounces and never blocks play.
  save.onChange = () => accounts.queuePush()
  const firstRun = !save.data.started && save.data.xp === 0
  // A machine already set to reduce motion should not make a child hunt for the switch.
  if (firstRun && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) save.update({ reducedMotion: true })
  const i18n = new I18n()
  const input = new Input(canvas)
  const updateViewport = () => {
    const viewport = window.visualViewport
    const menuWidth = viewport?.width ?? window.innerWidth
    document.querySelector('#ui')?.setAttribute('data-menu-width', menuWidth <= 360 ? 'narrow' : menuWidth <= 760 ? 'compact' : 'wide')
    document.documentElement.style.setProperty('--view-w', `${viewport?.width ?? window.innerWidth}px`)
    document.documentElement.style.setProperty('--view-left', `${viewport?.offsetLeft ?? 0}px`)
    document.documentElement.style.setProperty('--view-h', `${viewport?.height ?? window.innerHeight}px`)
    document.documentElement.style.setProperty('--view-top', `${viewport?.offsetTop ?? 0}px`)
  }
  updateViewport()
  window.visualViewport?.addEventListener('resize', updateViewport)
  window.visualViewport?.addEventListener('scroll', updateViewport)
  window.addEventListener('resize', updateViewport)
  const audio = new Audio()
  const progress = new Progress(save)
  let game: Game | undefined
  let loop: GameLoop | undefined
  /** A play tap that arrived while the 3D bundle was still downloading. */
  let pendingStart: 'run' | 'practice' | null = null
  let gameLoading: Promise<void> | undefined
  const governor = new QualityGovernor()
  /** Resolution multiplier on top of the preset; the governor lowers it before dropping a preset. */
  let resolutionScale = 1
  const QUALITY_ORDER: Quality[] = ['low', 'medium', 'high']
  let lockLostAt = 0
  let hadPointerLock = false
  let playAcc = 0

  const systemMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const applySettings = (d: SaveData) => {
    const reduceMotion = d.reducedMotion || !!systemMotion?.matches
    input.setBindings(d.keyboardBindings)
    input.sensitivity = d.sensitivity
    input.invertY = d.invertY
    audio.setVolumes(d.musicVolume, d.sfxVolume, d.muted)
    document.documentElement.style.setProperty('--fs', String(d.fontScale))
    document.body.dataset.theme = d.theme
    audio.setMusicTheme(d.theme)
    document.body.classList.toggle('reduce-motion', reduceMotion)
    // Each world has its own map, built once: a world with another map means a fresh start of the page.
    if (game && layoutOf(d.theme) !== game.world.layoutId) {
      window.location.reload()
      return
    }
    if (game) {
      game.reducedMotion = reduceMotion
      game.setTheme(d.theme)
      game.setHero(d.hero)
      game.setAccessories(d.accessories)
      game.setCompanion(d.companion)
    }
  }

  systemMotion?.addEventListener('change', () => applySettings(save.data))

  /** Step quality down (or back up) without touching the player's saved choice unless it sticks. */
  const stepQuality = (dir: 'down' | 'up') => {
    if (!game) return
    const index = QUALITY_ORDER.indexOf(save.data.quality)
    if (dir === 'down') {
      if (resolutionScale > 0.72) {
        resolutionScale = Math.max(0.6, resolutionScale - 0.15)
        game.setResolutionScale(resolutionScale)
        return
      }
      if (index > 0) {
        resolutionScale = 1
        save.update({ quality: QUALITY_ORDER[index - 1] })
        game.setQuality(save.data.quality)
        ui.refreshSettings()
      }
      return
    }
    if (index < QUALITY_ORDER.length - 1) {
      save.update({ quality: QUALITY_ORDER[index + 1] })
      resolutionScale = 1
      game.setQuality(save.data.quality)
      ui.refreshSettings()
    } else if (resolutionScale < 1) {
      resolutionScale = Math.min(1, resolutionScale + 0.15)
      game.setResolutionScale(resolutionScale)
    }
  }

  const startRun = () => {
    if (!game) return
    audio.unlock()
    audio.startMusic(save.data.theme)
    applySettings(save.data)
    game.start(!save.data.tutorialDone)
    ui.setMovementPractice(null)
    ui.show('hud')
    ui.welcome()
    loop?.resetAccumulator()
    input.lockPointer()
    governor.reset()
  }
  const startPractice = () => {
    if (!game) return
    audio.unlock()
    audio.startMusic(save.data.theme)
    applySettings(save.data)
    game.startMovementPractice()
    ui.setMovementPractice(game.movementPractice)
    ui.show('hud')
    loop?.resetAccumulator()
    // Practice needs only jump/dash and movement. Don't trap keyboard focus behind pointer lock.
    input.unlockPointer()
    governor.reset()
  }
  const resumePractice = () => {
    if (!game?.movementPractice || !game.restartMovementPractice()) return
    ui.recoveryNotice(null)
    ui.setMovementPractice(game.movementPractice)
    ui.show('hud')
    loop?.resetAccumulator()
  }
  const pause = () => {
    if (game?.mode !== 'playing') return
    input.reset()
    game.pause()
    ui.show('pause')
    input.unlockPointer()
  }
  const resume = () => {
    if (game?.mode !== 'paused') return
    ui.recoveryNotice(null)
    game.resume()
    ui.show('hud')
    loop?.resetAccumulator()
    if (!game.movementPractice) input.lockPointer()
  }

  const ui = new Ui(i18n, save, progress, audio, input, {
    play: () => {
      // The title screen is up before the game bundle is: hold the tap, not the child.
      if (game) {
        startRun()
        return
      }
      pendingStart = 'run'
      ui.show('boot')
      void loadGame().catch(() => undefined)
    },
    movementPractice: () => {
      if (game) { startPractice(); return }
      pendingStart = 'practice'
      ui.show('boot')
      void loadGame().catch(() => undefined)
    },
    restartMovementPractice: resumePractice,
    resume,
    quit: () => {
      game?.toTitle()
      ui.setMovementPractice(null)
      ui.showBossHud(false)
      ui.show('title')
      input.unlockPointer()
    },
    settings: patchIn => {
      let patch = patchIn
      const qualityChanged = patch.quality !== undefined && patch.quality !== save.data.quality
      // Picking a preset by hand means the player wants that preset, not the governor's opinion.
      if (qualityChanged) patch = { ...patch, autoQuality: false }
      save.update(patch)
      applySettings(save.data)
      if (qualityChanged) {
        resolutionScale = 1
        game?.setQuality(save.data.quality)
        governor.reset()
      }
      if (patch.autoQuality !== undefined) governor.reset()
    },
    closeDialog: () => {
      game?.resume()
      loop?.resetAccumulator()
      input.lockPointer()
    },
    startBoss: () => {
      game?.resume()
      game?.startBoss()
      loop?.resetAccumulator()
      input.lockPointer()
    },
    bossWon: () => {
      game?.endBoss()
      progress.bossDefeated()
    },
    trackIsland: index => game?.trackIsland(index) ?? false,
    trackStation: id => game?.trackStation(id) ?? false,
    emote: id => game?.playEmote(id),
    resetProgress: () => {
      if (!save.resetProgress()) return false
      game?.trackIsland(null)
      game?.restore()
      game?.toTitle()
      pendingStart = null
      ui.setMovementPractice(null)
      ui.showBossHud(false)
      ui.refreshAccountStatus()
      input.reset()
      input.unlockPointer()
      ui.show('title')
      return true
    },
  }, accounts)
  // 1/2/3 play the three short emotes. Typing in a name field never triggers them.
  window.addEventListener('keydown', e => {
    if (e.repeat) return
    const typing = (e.target as HTMLElement | null)?.matches?.('input, textarea, [contenteditable="true"]')
    if (typing) return
    const id = ({ Digit1: 'wave', Digit2: 'cheer', Digit3: 'spin' } as const)[e.code as 'Digit1']
    if (id) game?.playEmote(id)
  })
  initPwa()
  ui.show('boot')
  applySettings(save.data)
  ui.refreshAccountStatus()
  // A device with an account catches up before the player sees the title screen.
  void accounts.pull().then(remote => {
    if (!remote || save.cloudRecoveryBlocked) return
    if (progressScore(remote) > progressScore(save.data)) {
      save.replace(remote)
      applySettings(save.data)
      ui.refreshAccountStatus()
    } else {
      // This device is ahead: send its progress up instead of taking the older copy.
      void accounts.push()
    }
  })

  input.onPointerUnavailable = () => {
    if (game?.mode === 'playing' && input.method === 'keyboard') ui.recoveryNotice('controls.pointerUnavailable')
  }

  input.onPadRecovery = state => {
    if (state === 'lost') {
      // A lost active controller pauses gameplay; menus already remain operable
      // by keyboard or touch. Never imply an existing dialog has paused a run.
      if (game?.mode === 'playing') pause()
      if (game?.mode === 'paused') ui.recoveryNotice('controls.padLost')
    } else if (game?.mode === 'paused') {
      ui.recoveryNotice('controls.padReady')
    }
  }

  progress.on(e => {
    if (e.type === 'unlock' || e.type === 'island' || e.type === 'boss-unlock') game?.restore()
    if (e.type === 'unlock') audio.play('gate')
  })

  /**
   * Everything 3D lives behind this: three.js, the physics WASM and the level builder are most of
   * the download, and none of it is needed to read the map, the guide, the settings or the report.
   * The title shows first and this streams in behind it; a tap on "ابدأ المغامرة" waits here.
   */
  const loadGame = (): Promise<void> => {
    gameLoading ??= (async () => {
      try {
        let loaded = 0
        const track = <T>(p: Promise<T>): Promise<T> => p.then(v => (ui.setBootProgress(0.15 + (++loaded / 4) * 0.8), v))
        ui.setBootProgress(0.15)
        const [{ Game }, { Renderer, suggestQuality }, physics] = await Promise.all([
          track(import('./game/game')),
          track(import('./engine/renderer')),
          track(import('./engine/physics')),
          track(document.fonts.ready),
        ])
        await physics.initPhysics()
        ui.setBootProgress(0.95)
        if (firstRun) {
          save.update({ quality: suggestQuality() })
          ui.refreshSettings()
        }

        const renderer = new Renderer(canvas, save.data.quality)
        const g = new Game(renderer, input, audio, progress, {
          popup: (text, at, kind) => ui.popup(text, at, kind),
          prompt: s => ui.setPrompt(s),
          open: s => {
            input.unlockPointer()
            ui.openStation(s)
          },
          hint: h => ui.hint(h),
          tutorialDone: () => save.update({ tutorialDone: true }),
          location: i => ui.location(i),
          rescued: (island, onPlaza, hasTarget) => ui.rescued(island, onPlaza, hasTarget),
          bossLetter: (fake, left, total, text) => ui.bossLetter(fake, left, total, text),
          bossPhaseDone: () => {
            g.mode = 'dialog'
            input.unlockPointer()
            ui.bossPhaseDone()
          },
        }, layoutOf(save.data.theme))
        game = g
        applySettings(save.data)

        const l = new GameLoop({
          beforeFrame: frameSeconds => input.update(frameSeconds),
          step: dt => g.step(dt),
          render: (alpha, frameSeconds) => {
            if (input.consume('pause') && performance.now() - lockLostAt > 300) {
              if (g.mode === 'playing') pause()
              else if (g.mode === 'paused' && ui.screen === 'pause') resume()
            }
            ui.frame(frameSeconds)
            l.paused = g.mode === 'paused'
            // Nothing to draw for a tab nobody is looking at; save the battery.
            if (document.hidden) return
            g.render(alpha, frameSeconds)
            if (g.mode === 'playing' && !g.movementPractice && save.data.autoQuality) {
              const step = governor.sample(frameSeconds)
              if (step) stepQuality(step)
            }
            if (g.mode === 'playing' && g.movementPractice) ui.setMovementPractice(g.movementPractice)
            else if (g.mode === 'playing') {
              ui.setHubHelp(save.data.hints && g.hubHelpReady)
              ui.updateHud(g.compass(), g.world.islandAt(g.playerPosition), frameSeconds, g.journeyHud())
              playAcc += frameSeconds
              if (playAcc >= 10) {
                save.update({ playSeconds: save.data.playSeconds + Math.round(playAcc) })
                playAcc = 0
              }
            }
          },
        })
        loop = l
        l.start()

        document.addEventListener('pointerlockchange', () => {
          const locked = document.pointerLockElement === canvas
          const lost = hadPointerLock && !locked
          hadPointerLock = locked
          if (lost && g.mode === 'playing' && input.method === 'keyboard') {
            lockLostAt = performance.now()
            pause()
            ui.recoveryNotice('controls.pointerLost')
          } else if (locked) {
            ui.recoveryNotice(null)
          }
        })
        document.addEventListener('pointerlockerror', () => {
          if (g.mode === 'playing' && input.method === 'keyboard') ui.recoveryNotice('controls.pointerUnavailable')
        })
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) pause()
        })
        window.addEventListener('game:pause', pause)
        window.addEventListener('game:map', () => {
          if (g.movementPractice) return
          pause()
          if (g.mode === 'paused') ui.push('map')
        })
        canvas.addEventListener('click', () => {
          if (g.mode === 'playing' && !g.movementPractice) input.lockPointer()
        })
        new TouchControls(document.getElementById('ui')!, input, () => g.mode === 'playing')

        // Debug/test hook (read-only use): smoke tests inspect run state through it.
        ;(window as unknown as { __game: unknown }).__game = { game: g, ui, input, save, progress }
        ui.setBootProgress(1)
        if (pendingStart) {
          const start = pendingStart
          pendingStart = null
          if (start === 'practice') startPractice()
          else startRun()
        }
      } catch (error) {
        console.error(error)
        showBootError()
        // Let a later tap try the download again instead of leaving a dead button.
        gameLoading = undefined
        throw error
      }
    })()
    return gameLoading
  }

  ui.setBootProgress(0.1)
  // Fonts are already preloaded; waiting for them keeps the title from reflowing as it appears.
  await document.fonts.ready.catch(() => undefined)
  ui.show('title')
  // Warm the 3D bundle only where data is cheap. On a metered or slow connection it waits for the
  // play tap, so a child who only reads the map never pays for 1.7 MB of physics.
  const connection = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  const slow = ['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '')
  if (!connection?.saveData && !slow) window.setTimeout(() => { if (!game) void loadGame().catch(() => undefined) }, 1500)
}

boot().catch(err => {
  console.error(err)
  showBootError()
})
