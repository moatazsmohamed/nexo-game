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
import type { CompanionId } from './companions'
import type { Accessories } from './accessories'
import type { EmoteId } from './emotes'
import { CONFIG } from './config'
import { ISLANDS } from './content'
import { outfitFor } from './outfits'
import type { LayoutId } from './layouts'
import { Effects } from './fx'
import { routeObjective, type JourneyHud, type NavigationTarget } from './navigation'
import { ObjectiveBeacon } from './objective-beacon'
import { Player, type PlayerEvent } from './player'
import type { Progress, ProgressEvent } from './progress'
import { THEMES } from './themes'
import { tuning } from './tuning'
import { World, HUB, type Station } from './world'
import { stationDestination } from './station-routes'

export type Mode = 'attract' | 'playing' | 'paused' | 'dialog'
export type Hint = 'move' | 'look' | 'jump' | 'explore'
export type MovementPracticeStage = 'jump' | 'dash' | 'complete'
export type MovementPracticeStatus = { stage: MovementPracticeStage; recovered: boolean; dashReady: number }
export type TargetKind = NavigationTarget['kind']
export type Compass = { angle: number; distance: number; rise: number; kind: TargetKind; island: number; labelKey?: string }

export type GameHooks = {
  popup(text: string, screen: { x: number; y: number }, kind: 'score' | 'hurt' | 'info'): void
  prompt(station: Station | null): void
  open(station: Station): void
  hint(hint: Hint | null): void
  tutorialDone(): void
  location(island: number): void
  rescued?(island: number, onPlaza: boolean, hasTarget: boolean): void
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
  private readonly shoulder = new THREE.Vector3()
  private readonly feet = new THREE.Vector3()
  private readonly boss = new Boss()
  private readonly fx = new Effects()
  private readonly beacon = new ObjectiveBeacon()
  /** Optional per-run guidance, deliberately not part of persistent/cloud progress. */
  private trackedIsland: number | null = null
  private trackedStation: string | null = null
  private simTime = 0
  private time = 0
  private practiceStage: MovementPracticeStage | null = null
  private practiceRecovered = false
  private hubIdle = 0
  private tutorial: Hint | null = null
  private tutorialLook = 0
  private tutorialStart = new THREE.Vector3()
  private near: Station | null = null
  private themeId: ThemeId = 'story'
  private lastIsland = -2
  /** Metres walked since the last footstep. */
  private stepDist = 0
  private readonly down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })

  constructor(
    private readonly renderer: Renderer,
    private readonly input: Input,
    private readonly audio: Audio,
    private readonly progress: Progress,
    private readonly hooks: GameHooks,
    layoutId: LayoutId = 'ring',
  ) {
    this.physics = new Physics(CONFIG.player.gravity)
    this.world = new World(this.physics, renderer.shadowMapSize, layoutId)
    this.player = new Player(this.physics, this.world.spawn, [])
    this.cam = new FollowCamera(this.physics, this.player.collider)
    this.shields = new Collectibles('shield', this.world.shields, this.world.mats)
    this.goldLetters = new Collectibles('letter', this.world.letters, this.world.mats)
    this.world.scene.add(this.player.root, this.player.shadowMesh, this.shields.group, this.goldLetters.group, this.owl.root, this.boss.root, this.fx.mesh, this.beacon.root)
    for (const l of this.boss.letters) this.world.scene.add(l.mesh)
    this.cam.reset(this.world.spawn, 0)
    this.snapOwl(this.world.spawn)
    this.restore()
    // Game and Progress share the page lifetime. Subscribe once, never on start/restart.
    this.progress.on(e => this.onProgress(e))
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
    if (this.trackedIsland != null && !this.progress.unlocked(this.trackedIsland)) this.trackedIsland = null
    if (this.trackedStation && !this.selectedStation(this.trackedStation)) this.trackedStation = null
  }

  setTheme(id: ThemeId): void {
    this.themeId = id
    if (this.trackedStation && !this.selectedStation(this.trackedStation)) this.trackedStation = null
    this.world.applyTheme(THEMES[id])
    this.renderer.gl.toneMappingExposure = THEMES[id].exposure
    this.renderer.setBloom(id === 'neon' ? 0.1 : 0.35)
  }

  setHero(hero: Hero): void {
    this.player.setHero(hero)
  }

  setAccessories(accessories: Accessories): void {
    this.player.setAccessories(accessories)
  }

  playEmote(id: EmoteId): void {
    this.player.playEmote(id)
  }

  setCompanion(id: CompanionId): void {
    this.owl.setCompanion(id)
  }

  start(tutorial: boolean): void {
    tuning.activate('run')
    this.trackedIsland = null
    this.restore()
    this.fx.clear()
    this.practiceStage = null
    this.practiceRecovered = false
    this.hubIdle = 0
    this.player.teleport(this.world.spawn)
    this.player.facing = 0
    this.cam.pitch = 0.35
    this.cam.reset(this.world.spawn, 0)
    this.snapOwl(this.world.spawn)
    this.near = null
    this.owl.alert = false
    this.hooks.prompt(null)
    this.mode = 'playing'
    this.lastIsland = -2
    this.input.endFrame()
    this.input.takeLook()
    this.tutorial = tutorial ? 'move' : null
    this.tutorialLook = 0
    this.tutorialStart.copy(this.world.spawn)
    this.hooks.hint(this.tutorial)
  }

  /** Opt-in rehearsal from the title, never a campaign session or saved accomplishment. */
  startMovementPractice(): void {
    this.start(false)
    this.player.setOutfit(outfitFor(null))
    this.practiceStage = 'jump'
    this.resetPracticePosition(false)
  }

  get movementPractice(): MovementPracticeStatus | null {
    return this.practiceStage ? { stage: this.practiceStage, recovered: this.practiceRecovered, dashReady: this.player.dashReadiness } : null
  }

  restartMovementPractice(): boolean {
    if (!this.practiceStage) return false
    this.practiceStage = 'jump'
    this.resetPracticePosition(false)
    this.mode = 'playing'
    return true
  }

  private resetPracticePosition(recovered: boolean): void {
    this.player.resetMovement(this.world.spawn)
    this.cam.reset(this.world.spawn, 0)
    this.snapOwl(this.world.spawn)
    this.input.reset()
    this.fx.clear()
    this.practiceRecovered = recovered
  }

  pause(): void {
    this.hubIdle = 0
    if (this.mode === 'playing') this.mode = 'paused'
    this.owl.setAttention(null)
  }

  resume(): void {
    if (this.mode !== 'paused' && this.mode !== 'dialog') return
    this.mode = 'playing'
    this.hubIdle = 0
    this.owl.setAttention(this.near?.pos ?? null)
    this.input.endFrame()
    this.input.takeLook()
  }

  toTitle(): void {
    if (this.practiceStage) this.resetPracticePosition(false)
    this.mode = 'attract'
    this.hubIdle = 0
    this.practiceStage = null
    this.practiceRecovered = false
    this.trackedStation = null
    this.endBoss()
    this.owl.setAttention(null)
    this.owl.alert = false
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
    return this.shoulder.set(Math.cos(this.player.facing) * -0.52, 0.32, Math.sin(this.player.facing) * 0.52).add(target)
  }

  private snapOwl(target: THREE.Vector3): void {
    const flying = levelInfo(this.progress.xp).level >= OWL_JOIN_LEVEL
    this.owl.snap(flying ? target : this.shoulderSpot(target), this.player.facing, flying)
  }
  step(dt: number): void {
    this.simTime += dt
    const jumpPressed = this.input.consume('jump')
    const dashPressed = this.input.consume('dash')
    const interactPressed = this.input.consume('interact') || this.input.consume('confirm')
    const playing = this.mode === 'playing'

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
    // A bounded, no-rewards rehearsal. Exit before every collection, progression, station,
    // boss, outfit and campaign tutorial path, even if an interaction key was pressed.
    if (this.practiceStage) {
      if (pos.y < CONFIG.run.killY || Math.hypot(pos.x - this.world.spawn.x, pos.z - this.world.spawn.z) > 4) {
        this.resetPracticePosition(true)
        return
      }
      for (const e of events) {
        this.onPlayerEvent(e, pos)
        if (e.type === 'jump' && this.practiceStage === 'jump') {
          this.practiceStage = 'dash'
          this.practiceRecovered = false
        } else if (e.type === 'dash' && this.practiceStage === 'dash') {
          this.practiceStage = 'complete'
          this.practiceRecovered = false
        }
      }
      return
    }
    for (const e of events) this.onPlayerEvent(e, pos)

    this.footsteps(dt)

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
          this.owl.react('success')
          this.fx.burst(at, '#b58cff', 40, 9)
        } else {
          this.audio.play('oops')
          this.cam.addShake(0.4)
        }
        this.hooks.bossLetter(l.fake, this.boss.fakesLeft, this.boss.fakesTotal, l.text)
      }
      // Boss.touch may pop several overlapping letters in one step. Transition only once.
      if (this.boss.fakesLeft === 0) {
        this.bossPhase = false
        this.hooks.bossPhaseDone()
        // The newly opened shield dialog owns input; do not open a nearby station in this step.
        return
      }
    }

    // Nearest station within reach.
    let near: Station | null = null
    let best = CONFIG.run.reach
    for (const s of this.world.stations) {
      if (s.kind === 'boss' && (!this.progress.bossOpen || this.bossPhase)) continue
      if (s.theme && s.theme !== this.themeId) continue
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
      this.owl.setAttention(near?.pos ?? null)
      this.hooks.prompt(near)
      if (near) this.audio.play('ui')
    }
    if (near && interactPressed) {
      this.mode = 'dialog'
      this.hooks.prompt(null)
      this.near = null
      this.owl.alert = false
      this.owl.setAttention(null)
      this.hooks.open(near)
    }

    const isl = this.world.islandAt(pos)
    this.player.setOutfit(outfitFor(isl >= 0 ? isl : null))
    if (isl !== this.lastIsland) {
      if (this.lastIsland !== -2 && isl >= 0) this.hooks.location(isl)
      this.lastIsland = isl
    }

    if (pos.y < CONFIG.run.killY) {
      this.audio.play('whoosh')
      // Decorative lower geometry can be reported as grounded. Never respawn below the rescue
      // plane or at a corrupt coordinate, otherwise every fixed step would rescue again.
      const safe = this.player.safe
      if (![safe.x, safe.y, safe.z].every(Number.isFinite) || safe.y <= CONFIG.run.killY + 2) safe.copy(this.world.spawn)
      this.player.teleport(this.player.safe)
      this.cam.reset(this.player.safe)
      this.snapOwl(this.player.safe)
      this.near = null
      this.owl.alert = false
      this.owl.setAttention(null)
      this.hooks.prompt(null)
      this.owl.react('fall')
      // Recovery never moves or rewards the player beyond the existing safe checkpoint.
      // Discard held/queued input so a missed jump doesn't immediately repeat.
      this.input.reset()
      this.hubIdle = 0
      this.hooks.rescued?.(this.world.islandAt(safe), Math.hypot(safe.x - HUB.x, safe.z - HUB.z) <= HUB.r, !!this.target(safe))
    }

    this.updateTutorial(pos)
    this.updateHubHelp(dt, pos, jumpPressed || dashPressed || interactPressed)
  }

  /** Optional help only while standing safely on the plaza, not on a bridge or near a station. */
  get hubHelpReady(): boolean {
    return this.mode === 'playing' && !this.practiceStage && !this.bossPhase && this.hubIdle >= 3
  }

  private updateHubHelp(dt: number, pos: THREE.Vector3, actionPressed: boolean): void {
    const standingOnHub = this.player.grounded && Math.hypot(pos.x - HUB.x, pos.z - HUB.z) < HUB.r - 0.8
      && Math.abs(pos.y - (HUB.top + CONFIG.player.radius + CONFIG.player.halfHeight)) < 0.6
    const still = Math.hypot(this.player.velocity.x, this.player.velocity.z) < 0.15
      && Math.hypot(this.input.move.x, this.input.move.y) < 0.05
      && !this.player.dashing && !actionPressed
    const tutorialAllowsHelp = this.tutorial === null || this.tutorial === 'explore'
    if (this.mode !== 'playing' || this.practiceStage || this.bossPhase || !standingOnHub || !still || this.near || !tutorialAllowsHelp) {
      this.hubIdle = 0
      return
    }
    this.hubIdle = Math.min(3, (this.hubIdle || 0) + dt)
  }

  render(alpha: number, frameSeconds: number): void {
    this.time += frameSeconds
    this.physics.sync(alpha)
    const target = this.player.root.position
    if (this.mode === 'attract') {
      const t = this.time * 0.04 + 0.6
      const cam = this.cam.camera
      cam.position.set(Math.sin(t) * 62, 24 + Math.sin(this.time * 0.2) * 2, Math.cos(t) * 62)
      cam.lookAt(0, 2, 0)
    } else {
      const look = this.mode === 'playing' ? this.input.takeLook() : { x: 0, y: 0 }
      if (this.mode === 'playing' && this.tutorial === 'look') {
        this.tutorialLook += Math.abs(look.x) + Math.abs(look.y)
        if (this.tutorialLook > 0.05) this.advanceTutorial('jump')
      }
      this.cam.update(target, look, frameSeconds, false, this.reducedMotion)
    }
    this.player.animate(frameSeconds, this.time, false, this.groundBelow(target), this.reducedMotion)
    // رفيق rides on the hero's shoulder until OWL_JOIN_LEVEL, then opens his wings and flies.
    const flying = levelInfo(this.progress.xp).level >= OWL_JOIN_LEVEL
    this.owl.update(frameSeconds, flying ? target : this.shoulderSpot(target), this.player.facing, this.reducedMotion, flying)
    this.shields.animate(frameSeconds, this.reducedMotion)
    this.goldLetters.animate(frameSeconds, this.reducedMotion)
    this.boss.animate(frameSeconds, this.cam.camera, this.reducedMotion)
    for (const s of this.world.stations) s.mesh.visible = (s.kind !== 'boss' || this.progress.bossOpen) && (!s.theme || s.theme === this.themeId)
    this.fx.update(frameSeconds)
    this.world.update(frameSeconds, target, this.reducedMotion)
    this.beacon.update(this.mode === 'playing' && !this.practiceStage ? this.target(target) : null, this.cam.camera, frameSeconds, this.reducedMotion, target)
    this.renderer.render(this.world.scene, this.cam.camera)
  }

  /** Tracking changes guidance only: no teleport, unlock, XP, or saved-state writes. */
  trackIsland(index: number | null): boolean {
    if (index !== null && (!Number.isInteger(index) || index < 0 || index >= ISLANDS.length || !this.progress.unlocked(index))) return false
    this.trackedIsland = index
    this.trackedStation = null
    return true
  }

  private selectedStation(id: string): NavigationTarget | null {
    const station = stationDestination(this.world.stations, id, this.themeId, i => this.progress.unlocked(i), this.progress.bossOpen)
    if (station?.kind === 'quiz' && this.progress.island(station.island).decisions.length < ISLANDS[station.island].decisions.length) return null
    return station
  }

  /** Route to a named station without modifying progression, position or world access. */
  trackStation(id: string): boolean {
    if (!this.selectedStation(id)) return false
    this.trackedIsland = null
    this.trackedStation = id
    return true
  }

  journeyHud(): JourneyHud {
    const tracked = this.trackedIsland ?? null
    const here = this.world.islandAt(this.player.root.position)
    const current = tracked ?? this.progress.current
    const station = this.trackedStation ? this.selectedStation(this.trackedStation) : null
    const island = this.bossPhase ? -1 : station ? station.island : current >= 0 ? current : here
    const spec = ISLANDS[island]
    const p = spec ? this.progress.island(island) : null
    return {
      island: spec ? island : -1,
      decisions: p?.decisions.length ?? 0,
      decisionTotal: spec?.decisions.length ?? 0,
      quizBest: p?.quizBest ?? -1,
      quizTotal: spec?.quiz.length ?? 0,
      dashReady: this.player.dashReadiness,
      trackedIsland: tracked,
      trackedStation: station ? this.trackedStation : null,
    }
  }

  /** Where the player should head next, relative to the camera (HUD arrow). */
  compass(): Compass | null {
    const pos = this.player.root.position
    const t = this.target(pos)
    if (!t) return null
    let angle = Math.atan2(-(t.pos.x - pos.x), -(t.pos.z - pos.z)) - this.cam.yaw
    angle = Math.atan2(Math.sin(angle), Math.cos(angle))
    return { angle, distance: Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z), rise: t.pos.y - pos.y, kind: t.kind, island: t.island, labelKey: t.labelKey }
  }

  private target(pos: THREE.Vector3): NavigationTarget | null {
    if (this.bossPhase) {
      const l = this.boss.letters.filter(x => x.fake && !x.popped).sort((a, b) => a.mesh.position.distanceTo(pos) - b.mesh.position.distanceTo(pos))[0]
      return l ? { pos: l.mesh.position, kind: 'letters-boss', island: -1 } : null
    }
    const here = this.world.islandAt(pos)
    const station = this.trackedStation ? this.selectedStation(this.trackedStation) : null
    if (station) return routeObjective(pos, station, here, this.world.islandPlaces)
    const tracked = this.trackedIsland ?? null
    const cur = tracked ?? this.progress.current
    if (cur >= 0) {
      const p = this.progress.island(cur)
      // Revisiting a completed island prioritises its unfound rewards before quiz practice.
      if (tracked !== null && p.done) {
        const reward = this.nearestReward(pos, cur)
        if (reward) return routeObjective(pos, reward, here, this.world.islandPlaces)
      }
      const kind = p.decisions.length < ISLANDS[cur].decisions.length ? 'decision' : 'quiz'
      const st = this.world.stations.find(s => s.island === cur && s.kind === kind)
      return st ? routeObjective(pos, { pos: st.pos, kind, island: cur }, here, this.world.islandPlaces) : null
    }
    if (this.progress.bossOpen && !this.progress.save.data.bossDone) {
      const st = this.world.stations.find(s => s.kind === 'boss')
      return st ? routeObjective(pos, { pos: st.pos, kind: 'boss', island: -1 }, here, this.world.islandPlaces) : null
    }
    const reward = this.nearestReward(pos)
    return reward ? routeObjective(pos, reward, here, this.world.islandPlaces) : null
  }

  private nearestReward(pos: THREE.Vector3, island?: number): NavigationTarget | null {
    let best: { pos: THREE.Vector3; kind: TargetKind } | null = null
    let bestDist = Infinity
    const consider = (p: THREE.Vector3, kind: TargetKind) => {
      const d = p.distanceToSquared(pos)
      if (d < bestDist) {
        bestDist = d
        best = { pos: p, kind }
      }
    }
    for (const p of this.shields.remaining(island)) consider(p, 'shield')
    for (const p of this.goldLetters.remaining(island)) consider(p, 'letter')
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
      this.owl.react('jump')
      this.audio.play('jump')
      this.fx.puff(feet, 0.3)
      if (this.tutorial === 'jump') this.advanceTutorial('explore')
    } else if (e.type === 'land') {
      if (e.impact > 0.25) this.owl.react('land')
      this.audio.play('land')
      this.fx.puff(feet, e.impact)
      if (e.impact > 0.5) this.cam.addShake(e.impact * 0.4)
    } else if (e.type === 'dash') {
      this.audio.play('dash')
      this.fx.burst(pos, '#7ef9ff', 10, 3)
    }
  }

  private onProgress(e: ProgressEvent): void {
    // Ignore routine shield pickups; Owl owns cooldown and priority for clustered achievements.
    if (e.type === 'level' || e.type === 'island' || e.type === 'boss-unlock'
      || (e.type === 'xp' && e.reason !== 'shield')) this.owl.react('success')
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
