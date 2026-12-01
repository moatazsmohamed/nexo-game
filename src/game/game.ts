import { nextDistrictStop, type DistrictStop, type DistrictProgress, type AdventureMode } from './district'
import { levelInfo } from './rules'
import { OWL_JOIN_LEVEL } from './content'
import * as THREE from 'three'
import type { Audio } from '../engine/audio'
import type { Input } from '../engine/input'
import { Physics, RAPIER } from '../engine/physics'
import type { Renderer } from '../engine/renderer'
import type { Hero, Quality, ThemeId } from '../engine/save'
import { FollowCamera } from './camera'
import { Boss, Owl } from './characters'
import { Collectibles } from './collectibles'
import { CONFIG } from './config'
import { ISLANDS } from './content'
import { Effects } from './fx'
import { Player, type PlayerEvent } from './player'
import type { Progress } from './progress'
import { THEMES } from './themes'
import { tuning } from './tuning'
import { World, stationTheme, type Station } from './world'
import { signalLightCount } from './signalBeacon'

export type Mode = 'attract' | 'playing' | 'paused' | 'dialog'
export type Hint = 'move' | 'look' | 'jump' | 'explore'
export type TargetKind = 'bridge' | 'decision' | 'quiz' | 'boss' | 'shield' | 'letter' | 'letters-boss' | 'district'
export type Compass = { angle: number; distance: number; rise: number; kind: TargetKind; island: number; stop?: DistrictStop }

export type GameHooks = {
  popup(text: string, screen: { x: number; y: number }, kind: 'score' | 'hurt' | 'info'): void
  prompt(station: Station | null): void
  open(station: Station): void
  hint(hint: Hint | null): void
  tutorialDone(): void
  location(island: number): void
  bossLetter(fake: boolean, left: number, total: number, text: string): void
  bossPhaseDone(): void
}

/**
 * One playable scene: world, physics, player, owl, collectibles, boss and stations. Translates
 * simulation events into progress, audio, particles and UI hooks. `main.ts` drives it.
 */
export class Game {
  mode: Mode = 'attract'
  reducedMotion = false
  bossPhase = false
  private readonly physics: Physics
  readonly world: World
  private readonly player: Player
  private readonly cam: FollowCamera
  private readonly shields: Collectibles
  private readonly goldLetters: Collectibles
  private readonly owl = new Owl()
  private readonly owlPerch = new THREE.Vector3()
  private readonly shoulder = new THREE.Vector3()
  private readonly feet = new THREE.Vector3()
  private readonly boss = new Boss()
  private readonly fx = new Effects()
  private simTime = 0
  private time = 0
  private tutorial: Hint | null = null
  private tutorialLook = 0
  private tutorialStart = new THREE.Vector3()
  private near: Station | null = null
  private adventureMode: AdventureMode = 'classic'
  private lastDistrict?: DistrictProgress
  private boardingView = 0
  private lastIsland = -2
  private lastSignalLights = -1
  private lastStoryLanternDone: boolean | undefined
  private lastPaperPostDone: boolean | undefined
  /** Metres walked since the last footstep. */
  private stepDist = 0
  private readonly down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })

  constructor(
    private readonly renderer: Renderer,
    private readonly input: Input,
    private readonly audio: Audio,
    private readonly progress: Progress,
    private readonly hooks: GameHooks,
  ) {
    this.physics = new Physics(CONFIG.player.gravity)
    this.world = new World(this.physics, renderer.shadowMapSize)
    this.player = new Player(this.physics, this.world.spawn, [])
    this.cam = new FollowCamera(this.physics, this.player.collider)
    this.shields = new Collectibles('shield', this.world.shields, this.world.mats)
    this.goldLetters = new Collectibles('letter', this.world.letters, this.world.mats)
    this.world.scene.add(this.player.root, this.player.shadowMesh, this.shields.group, this.goldLetters.group, this.owl.root, this.boss.root, this.fx.mesh)
    for (const l of this.boss.letters) this.world.scene.add(l.mesh)
    this.cam.reset(this.world.spawn, 0)
    this.owlPerch.copy(this.world.spawn).add(new THREE.Vector3(2.2, 0.6, -1.5))
    this.owl.snap(this.world.spawn)
    this.restore()
  }

  get playerPosition(): THREE.Vector3 {
    return this.player.root.position
  }

  get camera(): THREE.PerspectiveCamera {
    return this.cam.camera
  }

  /** Sync locks and collectibles with saved progress. */
  restore(): void {
    ISLANDS.forEach((_, i) => this.world.setLocked(i, !this.progress.unlocked(i)))
    this.shields.restore(i => this.progress.island(i).shields)
    this.goldLetters.restore(i => this.progress.island(i).letters)
    this.syncDistrict(true)
    this.syncSignalLights(true)
    this.syncThemeKeepsakes(true)
  }

  /** Progress may change while a dialog is open or while remaining beside the kiosk. */
  private syncSignalLights(force = false): void {
    // Optional access keeps lightweight test/preview stubs and pre-signal saves compatible.
    const data = this.progress.save?.data as { signalLights?: number } | undefined
    const count = signalLightCount(data?.signalLights ?? 0)
    if (!force && count === this.lastSignalLights) return
    this.lastSignalLights = count
    this.world.setSignalLights?.(count)
  }

  /** Save fields and projection are optional for legacy saves and lightweight scene stubs. */
  private syncThemeKeepsakes(force = false): void {
    const data = this.progress.save?.data as { storyLanternDone?: boolean; paperPostDone?: boolean } | undefined
    const story = data?.storyLanternDone === true
    const paper = data?.paperPostDone === true
    if (!force && story === this.lastStoryLanternDone && paper === this.lastPaperPostDone) return
    this.lastStoryLanternDone = story
    this.lastPaperPostDone = paper
    this.world.setThemeKeepsakes?.(story, paper)
  }

  private syncDistrict(force = false): void {
    const state = this.progress.save?.data?.district
    if (!state || (!force && (state === this.lastDistrict || this.mode === 'dialog'))) return
    if (!force && this.adventureMode === 'district' && this.mode === 'playing' && this.lastDistrict?.tram === false && state.tram) {
      this.boardingView = this.reducedMotion ? 0 : 4
    }
    this.lastDistrict = state
    this.world.setDistrictProgress?.(state)
  }

  private get activeSpawn(): THREE.Vector3 {
    return this.adventureMode === 'district' ? this.world.districtSpawn : this.world.spawn
  }

  /** Move the hero, camera and fall recovery point together when changing neighbourhoods. */
  private resetAtSpawn(): void {
    const spawn = this.activeSpawn
    this.boardingView = 0
    this.player.teleport(spawn)
    this.player.safe.copy(spawn)
    this.player.facing = 0
    this.cam.pitch = 0.35
    this.cam.reset(spawn, 0)
    this.owl.snap(spawn)
    this.fx.clear()
    this.near = null
    this.lastIsland = -2
    this.owl.alert = false
    this.hooks.prompt(null)
  }

  setAdventureMode(mode: AdventureMode): void {
    if (mode === this.adventureMode) return
    this.adventureMode = mode
    const district = mode === 'district'
    this.endBoss()
    this.world.setDistrictActive(district)
    this.shields.group.visible = !district
    this.goldLetters.group.visible = !district
    this.tutorial = null
    this.hooks.hint(null)
    this.resetAtSpawn()
    this.syncDistrict(true)
  }

  private stationInTheme(station: Station): boolean {
    if (station.kind === 'district' || this.adventureMode === 'district') return station.kind === 'district' && this.adventureMode === 'district'
    const theme = stationTheme(station.kind)
    return theme === null || theme === this.world.mats.theme.id
  }

  private clearInactivePrompt(): void {
    if (!this.near || this.stationInTheme(this.near)) return
    this.near = null
    this.owl.alert = false
    this.hooks.prompt(null)
  }

  setTheme(id: ThemeId): void {
    this.world.applyTheme(THEMES[id])
    this.clearInactivePrompt()
    this.renderer.gl.toneMappingExposure = THEMES[id].exposure
    this.renderer.setBloom(id === 'neon' ? 0.9 : 0.35)
  }

  setHero(hero: Hero): void {
    this.player.setHero(hero)
  }

  start(tutorial: boolean): void {
    tuning.activate('run')
    this.restore()
    this.resetAtSpawn()
    this.mode = 'playing'
    this.input.endFrame()
    this.input.takeLook()
    this.tutorial = tutorial && this.adventureMode !== 'district' ? 'move' : null
    this.tutorialLook = 0
    this.tutorialStart.copy(this.activeSpawn)
    this.hooks.hint(this.tutorial)
  }

  pause(): void {
    if (this.mode === 'playing') this.mode = 'paused'
  }

  resume(): void {
    if (this.mode !== 'paused' && this.mode !== 'dialog') return
    this.mode = 'playing'
    this.syncSignalLights()
    this.syncThemeKeepsakes()
    this.syncDistrict()
    this.clearInactivePrompt()
    this.input.endFrame()
    this.input.takeLook()
  }

  toTitle(): void {
    this.mode = 'attract'
    this.endBoss()
    this.hooks.hint(null)
    this.hooks.prompt(null)
  }

  /** Lower the render resolution without changing the preset (adaptive quality). */
  setResolutionScale(scale: number): void {
    this.renderer.setResolutionScale(scale)
  }

  setQuality(quality: Quality): void {
    this.renderer.applyQuality(quality)
    this.world.mats.setOutlines(this.renderer.outlinesEnabled)
    const size = this.renderer.shadowMapSize
    const shadow = this.world.sun.shadow
    shadow.map?.dispose()
    shadow.map = null
    shadow.mapSize.set(size, size)
    this.world.scene.traverse(obj => {
      const material = (obj as THREE.Mesh).material
      for (const m of Array.isArray(material) ? material : material ? [material] : []) m.needsUpdate = true
    })
  }

  /** Boss phase 1: pop the fake letters in the plaza. */
  startBoss(): void {
    if (this.adventureMode === 'district') return
    this.bossPhase = true
    this.boss.start()
    this.audio.play('boss')
  }

  endBoss(): void {
    this.bossPhase = false
    this.boss.stop()
  }

  /** Low spot on the hero's shoulder, used while رفيق still hasn't learned to fly. */
  private shoulderSpot(target: THREE.Vector3): THREE.Vector3 {
    return this.shoulder.set(Math.cos(this.player.facing) * -0.55, 0.55, Math.sin(this.player.facing) * 0.55).add(target)
  }

  step(dt: number): void {
    this.simTime += dt
    this.syncSignalLights()
    this.syncThemeKeepsakes()
    this.syncDistrict()
    this.clearInactivePrompt()
    const jumpPressed = this.input.consume('jump')
    const dashPressed = this.input.consume('dash')
    const playing = this.mode === 'playing'
    // In menus and dialogs the focused control owns the gamepad's confirm press.
    const confirmPressed = playing && this.input.consume('confirm')
    const interactPressed = this.input.consume('interact') || confirmPressed

    const events: PlayerEvent[] = []
    if (playing) {
      this.player.step(
        dt,
        { moveX: this.input.move.x, moveY: this.input.move.y, sprint: this.input.held('sprint'), jumpPressed, jumpHeld: this.input.held('jump'), dashPressed },
        this.cam.yaw,
        events,
      )
    }
    this.physics.step(dt)
    if (!playing) return

    const pos = this.player.position
    for (const e of events) this.onPlayerEvent(e, pos)

    this.footsteps(dt)

    if (this.adventureMode !== 'district') this.stepCampaign(pos)

    // Nearest station within reach.
    let near: Station | null = null
    let best = CONFIG.run.reach
    for (const s of this.world.stations) {
      if (!this.stationInTheme(s)) continue
      if (s.kind === 'boss' && (!this.progress.bossOpen || this.bossPhase)) continue
      if (s.island >= 0 && !this.progress.unlocked(s.island)) continue
      const d = Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z)
      if (d < best && Math.abs(s.pos.y - pos.y) < 2.5) {
        best = d
        near = s
      }
    }
    if (near !== this.near) {
      this.near = near
      this.owl.alert = !!near
      this.hooks.prompt(near)
      if (near) this.audio.play('ui')
    }
    if (near && interactPressed) {
      this.mode = 'dialog'
      this.hooks.prompt(null)
      this.near = null
      this.hooks.open(near)
    }

    const isl = this.adventureMode === 'district' ? -1 : this.world.islandAt(pos)
    if (isl !== this.lastIsland) {
      if (this.lastIsland !== -2 && isl >= 0) this.hooks.location(isl)
      this.lastIsland = isl
    }

    if (pos.y < CONFIG.run.killY) {
      this.audio.play('whoosh')
      this.player.teleport(this.player.safe)
      this.cam.reset(this.player.safe)
      this.hooks.popup(this.progress.save?.data.locale === 'en' ? 'Back on safe ground!' : 'رجّعناك لمكان آمن!', this.project(this.player.safe.clone().setY(this.player.safe.y + 1)), 'info')
    }

    if (this.adventureMode !== 'district') this.updateTutorial(pos)
  }

  private stepCampaign(pos: THREE.Vector3): void {
    const reach = CONFIG.player.radius + 0.85
    const open = (i: number) => this.progress.unlocked(i)
    for (const spot of this.shields.collect(pos, reach, open)) {
      this.progress.collect('shield', spot.island, spot.index)
      this.audio.play('pickup')
      this.fx.burst(spot.pos, '#ffd35c', 22, 6)
    }
    for (const spot of this.goldLetters.collect(pos, reach + 0.2, open)) {
      this.progress.collect('letter', spot.island, spot.index)
      this.audio.play('letter')
      this.fx.burst(spot.pos, '#ff9f5c', 40, 8)
    }

    if (this.bossPhase) {
      for (const l of this.boss.touch(pos, 1.6)) {
        const at = l.mesh.position.clone().setY(l.mesh.position.y + 0.6)
        if (l.fake) {
          this.audio.play('pop')
          this.fx.burst(at, '#b58cff', 40, 9)
        } else {
          this.audio.play('oops')
          this.cam.addShake(0.4)
        }
        this.hooks.bossLetter(l.fake, this.boss.fakesLeft, this.boss.fakesTotal, l.text)
        if (l.fake && this.boss.fakesLeft === 0) {
          this.bossPhase = false
          this.hooks.bossPhaseDone()
        }
      }
    }
  }

  render(alpha: number, frameSeconds: number): void {
    this.time += frameSeconds
    this.syncSignalLights()
    this.syncThemeKeepsakes()
    this.syncDistrict()
    this.clearInactivePrompt()
    this.physics.sync(alpha)
    const target = this.player.root.position
    if (this.mode === 'attract') {
      const t = this.time * 0.04 + 0.6
      const cam = this.cam.camera
      if (this.adventureMode === 'district') {
        const { x, z } = this.world.districtSpawn
        cam.position.set(x + 22 + Math.sin(t) * 8, 17, z + 19 + Math.cos(t) * 4)
        cam.lookAt(x + 4, 2, z - 7)
      } else {
        cam.position.set(Math.sin(t) * 62, 24 + Math.sin(this.time * 0.2) * 2, Math.cos(t) * 62)
        cam.lookAt(0, 2, 0)
      }
    } else {
      const look = this.mode === 'playing' ? this.input.takeLook() : { x: 0, y: 0 }
      if (this.mode === 'playing' && this.tutorial === 'look') {
        this.tutorialLook += Math.abs(look.x) + Math.abs(look.y)
        if (this.tutorialLook > 0.05) this.advanceTutorial('jump')
      }
      this.cam.update(target, look, frameSeconds, false, this.reducedMotion)
      // Briefly show the consequence of repairing the sign; movement or looking returns control.
      if (this.boardingView > 0 && this.mode === 'playing') {
        if (Math.abs(look.x) + Math.abs(look.y) > 0.015 || this.input.move.x || this.input.move.y || this.reducedMotion) this.boardingView = 0
        else {
          this.boardingView = Math.max(0, this.boardingView - frameSeconds)
          const sign = this.world.stations.find(s => s.stop === 'sign')
          if (sign) {
            this.cam.camera.position.set(sign.pos.x - 6, 4.1, sign.pos.z - 4)
            this.cam.camera.lookAt(sign.pos.x - 11, 1.35, sign.pos.z + 6)
          }
        }
      }
    }
    this.player.animate(frameSeconds, this.time, false, this.groundBelow(target))
    // رفيق rides on the hero's shoulder until OWL_JOIN_LEVEL, then opens his wings and flies.
    const flying = levelInfo(this.progress.xp).level >= OWL_JOIN_LEVEL
    if (flying) this.owl.update(frameSeconds, target, this.player.facing, this.reducedMotion)
    else this.owl.update(frameSeconds, this.shoulderSpot(target), this.player.facing, this.reducedMotion)
    if (this.adventureMode === 'district') this.world.animateDistrict(frameSeconds, this.reducedMotion)
    else {
      this.shields.animate(frameSeconds, this.reducedMotion)
      this.goldLetters.animate(frameSeconds, this.reducedMotion)
      this.boss.animate(frameSeconds, this.cam.camera, this.reducedMotion)
    }
    for (const s of this.world.stations) {
      s.mesh.visible = this.stationInTheme(s) && (s.kind !== 'boss' || this.progress.bossOpen)
    }
    this.fx.update(frameSeconds)
    this.world.update(frameSeconds, target, this.reducedMotion)
    this.renderer.render(this.world.scene, this.cam.camera)
  }

  /** Where the player should head next, relative to the camera (HUD arrow). */
  compass(): Compass | null {
    const pos = this.player.root.position
    const t = this.target(pos)
    if (!t) return null
    let angle = Math.atan2(-(t.pos.x - pos.x), -(t.pos.z - pos.z)) - this.cam.yaw
    angle = Math.atan2(Math.sin(angle), Math.cos(angle))
    return { angle, distance: Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z), rise: t.pos.y - pos.y, kind: t.kind, island: t.island, ...(t.stop && { stop: t.stop }) }
  }

  private target(pos: THREE.Vector3): { pos: THREE.Vector3; kind: TargetKind; island: number; stop?: DistrictStop } | null {
    if (this.adventureMode === 'district') {
      const stop = nextDistrictStop(this.progress.save.data.district)
      const station = stop && this.world.stations.find(s => s.kind === 'district' && s.stop === stop)
      return station && stop ? { pos: station.pos, kind: 'district', island: -1, stop } : null
    }
    if (this.bossPhase) {
      const l = this.boss.letters.filter(x => x.fake && !x.popped).sort((a, b) => a.mesh.position.distanceTo(pos) - b.mesh.position.distanceTo(pos))[0]
      return l ? { pos: l.mesh.position, kind: 'letters-boss', island: -1 } : null
    }
    const cur = this.progress.current
    if (cur >= 0) {
      const here = this.world.islandAt(pos)
      if (here !== cur) return { pos: this.world.gates[cur], kind: 'bridge', island: cur }
      const p = this.progress.island(cur)
      const kind = p.decisions.length < ISLANDS[cur].decisions.length ? 'decision' : 'quiz'
      const st = this.world.stations.find(s => s.island === cur && s.kind === kind)!
      return { pos: st.pos, kind, island: cur }
    }
    if (this.progress.bossOpen && !this.progress.save.data.bossDone) {
      const st = this.world.stations.find(s => s.kind === 'boss')!
      return { pos: st.pos, kind: 'boss', island: -1 }
    }
    let best: { pos: THREE.Vector3; kind: TargetKind } | null = null
    let bestDist = Infinity
    const consider = (p: THREE.Vector3, kind: TargetKind) => {
      const d = p.distanceToSquared(pos)
      if (d < bestDist) {
        bestDist = d
        best = { pos: p, kind }
      }
    }
    for (const p of this.shields.remaining()) consider(p, 'shield')
    for (const p of this.goldLetters.remaining()) consider(p, 'letter')
    const nearest = best as { pos: THREE.Vector3; kind: TargetKind } | null
    return nearest ? { pos: nearest.pos, kind: nearest.kind, island: this.world.islandAt(nearest.pos) } : null
  }

  /** A soft footfall every ~1.7 m walking, ~2.1 m sprinting, silent in the air. */
  private footsteps(dt: number): void {
    const speed = Math.hypot(this.player.velocity.x, this.player.velocity.z)
    if (!this.player.grounded || speed < 1.2) {
      this.stepDist = 0
      return
    }
    this.stepDist += speed * dt
    if (this.stepDist >= (speed > 8 ? 2.1 : 1.7)) {
      this.stepDist = 0
      this.audio.play('step')
    }
  }

  private onPlayerEvent(e: PlayerEvent, pos: THREE.Vector3): void {
    const feet = this.feet.copy(pos).setY(pos.y - CONFIG.player.halfHeight - CONFIG.player.radius)
    if (e.type === 'jump') {
      this.audio.play('jump')
      this.fx.puff(feet, 0.3)
      if (this.tutorial === 'jump') this.advanceTutorial('explore')
    } else if (e.type === 'land') {
      this.audio.play('land')
      this.fx.puff(feet, e.impact)
      if (e.impact > 0.5) this.cam.addShake(e.impact * 0.4)
    } else if (e.type === 'dash') {
      this.audio.play('dash')
      this.fx.burst(pos, '#7ef9ff', 10, 3)
    }
  }

  private updateTutorial(pos: THREE.Vector3): void {
    if (this.tutorial === 'move' && pos.distanceTo(this.tutorialStart) > 2.5) this.advanceTutorial(this.input.method === 'touch' ? 'jump' : 'look')
    if (this.tutorial === 'explore' && this.world.islandAt(pos) >= 0) {
      this.advanceTutorial(null)
      this.hooks.tutorialDone()
    }
  }

  private advanceTutorial(next: Hint | null): void {
    this.tutorial = next
    this.tutorialLook = 0
    this.hooks.hint(next)
  }

  private groundBelow(p: THREE.Vector3): number | null {
    this.down.origin = { x: p.x, y: p.y, z: p.z }
    const hit = this.physics.world.castRay(this.down, 30, true, undefined, undefined, this.player.collider)
    return hit ? p.y - hit.timeOfImpact : null
  }

  project(world: THREE.Vector3): { x: number; y: number } {
    const v = world.clone().project(this.cam.camera)
    const canvas = this.renderer.canvas
    return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight }
  }
}
