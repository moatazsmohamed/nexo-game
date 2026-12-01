import './styles/main.css'
import './styles/mobile.css'
import './styles/journey.css'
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
  const governor = new QualityGovernor()
  /** Resolution multiplier on top of the preset; the governor lowers it before dropping a preset. */
  let resolutionScale = 1
  const QUALITY_ORDER: Quality[] = ['low', 'medium', 'high']
  let lockLostAt = 0
  let playAcc = 0

  const applySettings = (d: SaveData) => {
    input.sensitivity = d.sensitivity
    input.invertY = d.invertY
    audio.setVolumes(d.musicVolume, d.sfxVolume, d.muted)
    document.documentElement.style.setProperty('--fs', String(d.fontScale))
    document.body.dataset.theme = d.theme
    audio.setMusicTheme(d.theme)
    document.body.classList.toggle('reduce-motion', d.reducedMotion)
    // Each world has its own map, built once: a world with another map means a fresh start of the page.
    if (game && layoutOf(d.theme) !== game.world.layoutId) {
      window.location.reload()
      return
    }
    if (game) {
      game.reducedMotion = d.reducedMotion
      game.setTheme(d.theme)
      game.setHero(d.hero)
      game.setCompanion(d.companion)
    }
  }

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
    ui.show('hud')
    ui.welcome()
    loop.resetAccumulator()
    input.lockPointer()
    governor.reset()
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
    game.resume()
    ui.show('hud')
    loop.resetAccumulator()
    input.lockPointer()
  }

  const ui = new Ui(i18n, save, progress, audio, input, {
    play: startRun,
    resume,
    quit: () => {
      game?.toTitle()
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
      loop.resetAccumulator()
      input.lockPointer()
    },
    startBoss: () => {
      game?.resume()
      game?.startBoss()
      loop.resetAccumulator()
      input.lockPointer()
    },
    bossWon: () => {
      game?.endBoss()
      progress.bossDefeated()
    },
    trackIsland: index => game?.trackIsland(index) ?? false,
    resetProgress: () => {
      save.resetProgress()
      game?.trackIsland(null)
      game?.restore()
      ui.show('title')
    },
  }, accounts)
  initPwa()
  ui.show('boot')
  applySettings(save.data)
  ui.refreshAccountStatus()
  // A device with an account catches up before the player sees the title screen.
  void accounts.pull().then(remote => {
    if (!remote) return
    if (progressScore(remote) > progressScore(save.data)) {
      save.replace(remote)
      applySettings(save.data)
      ui.refreshAccountStatus()
    } else {
      // This device is ahead: send its progress up instead of taking the older copy.
      void accounts.push()
    }
  })

  progress.on(e => {
    if (e.type === 'unlock' || e.type === 'island' || e.type === 'boss-unlock') game?.restore()
    if (e.type === 'unlock') audio.play('gate')
  })

  let loaded = 0
  const track = <T>(p: Promise<T>): Promise<T> => p.then(v => (ui.setBootProgress(0.1 + (++loaded / 4) * 0.9), v))
  ui.setBootProgress(0.1)
  const [{ Game }, { Renderer, suggestQuality }, physics] = await Promise.all([
    track(import('./game/game')),
    track(import('./engine/renderer')),
    track(import('./engine/physics')),
    track(document.fonts.ready),
  ])
  await physics.initPhysics()
  if (firstRun) {
    save.update({ quality: suggestQuality() })
    ui.refreshSettings()
  }

  const renderer = new Renderer(canvas, save.data.quality)
  game = new Game(renderer, input, audio, progress, {
    popup: (text, at, kind) => ui.popup(text, at, kind),
    prompt: s => ui.setPrompt(s),
    open: s => {
      input.unlockPointer()
      ui.openStation(s)
    },
    hint: h => ui.hint(h),
    tutorialDone: () => save.update({ tutorialDone: true }),
    location: i => ui.location(i),
    bossLetter: (fake, left, total, text) => ui.bossLetter(fake, left, total, text),
    bossPhaseDone: () => {
      game!.mode = 'dialog'
      input.unlockPointer()
      ui.bossPhaseDone()
    },
  }, layoutOf(save.data.theme))
  applySettings(save.data)
  const g = game

  const loop = new GameLoop({
    beforeFrame: frameSeconds => input.update(frameSeconds),
    step: dt => g.step(dt),
    render: (alpha, frameSeconds) => {
      if (input.consume('pause') && performance.now() - lockLostAt > 300) {
        if (g.mode === 'playing') pause()
        else if (g.mode === 'paused' && ui.screen === 'pause') resume()
      }
      ui.frame(frameSeconds)
      loop.paused = g.mode === 'paused'
      // Nothing to draw for a tab nobody is looking at; save the battery.
      if (document.hidden) return
      g.render(alpha, frameSeconds)
      if (g.mode === 'playing' && save.data.autoQuality) {
        const step = governor.sample(frameSeconds)
        if (step) stepQuality(step)
      }
      if (g.mode === 'playing') {
        ui.updateHud(g.compass(), g.world.islandAt(g.playerPosition), frameSeconds, g.journeyHud())
        playAcc += frameSeconds
        if (playAcc >= 10) {
          save.update({ playSeconds: save.data.playSeconds + Math.round(playAcc) })
          playAcc = 0
        }
      }
    },
  })
  loop.start()

  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && g.mode === 'playing' && input.method === 'keyboard') {
      lockLostAt = performance.now()
      pause()
    }
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  window.addEventListener('game:pause', pause)
  window.addEventListener('game:map', () => {
    pause()
    if (g.mode === 'paused') ui.push('map')
  })
  canvas.addEventListener('click', () => {
    if (g.mode === 'playing') input.lockPointer()
  })
  new TouchControls(document.getElementById('ui')!, input, () => g.mode === 'playing')

  window.setTimeout(() => ui.show('title'), 250)
  // Debug/test hook (read-only use): smoke tests inspect run state through it.
  ;(window as unknown as { __game: unknown }).__game = { game: g, ui, input, save, progress }
}

boot().catch(err => {
  console.error(err)
  const label = document.querySelector('.boot-label')
  const retry = document.querySelector('.boot-retry')
  if (label) label.textContent = document.documentElement.lang === 'en'
    ? 'Something went wrong while loading the game. Check that your device supports WebGL and try again.'
    : 'حصلت مشكلة واحنا بنحمّل اللعبة. اتأكد إن الجهاز بيدعم WebGL وجرّب تاني.'
  retry?.classList.remove('is-hidden')
})
