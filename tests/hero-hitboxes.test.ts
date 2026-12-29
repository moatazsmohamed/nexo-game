import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { HERO_IDS } from '../src/engine/heroes'
import { Player, type PlayerIntent, type PlayerEvent } from '../src/game/player'
import { CONFIG } from '../src/game/config'
import { OUTFITS } from '../src/game/outfits'

const neutral: PlayerIntent = { moveX: 0, moveY: 0, sprint: false, jumpPressed: false, jumpHeld: false, dashPressed: false }

describe('hero core-model and physics parity', () => {
  it.each(HERO_IDS)('%s keeps shared capsule and fits its grounded core in every outfit', async hero => {
    await initPhysics()
    const physics = new Physics(CONFIG.player.gravity)
    const floor = new THREE.Vector3(0, -0.5, 0)
    physics.addStaticBox(floor, new THREE.Vector3(12, 1, 12))
    physics.addStaticBox(new THREE.Vector3(2.5, 1.5, 0), new THREE.Vector3(1, 3, 12))
    const player = new Player(physics, new THREE.Vector3(0, 1.2, 0), [])
    const handle = player.collider.handle
    try {
      player.setHero(hero)
      // Neutral feet and core geometry intentionally match one shared collision capsule.
      // Hair, scarves, arms, glasses and hats are cosmetic articulated overhangs, not hitboxes.
      const P = CONFIG.player
      for (const outfit of OUTFITS) {
        player.setOutfit(outfit)
        expect(player.collider.handle).toBe(handle)
        expect(player.collider.shapeType()).toBe(RAPIER.ShapeType.Capsule)
        expect(player.collider.radius()).toBeCloseTo(P.radius, 5)
        expect(player.collider.halfHeight()).toBeCloseTo(P.halfHeight, 5)
        player.root.updateMatrixWorld(true)
        const root = player.root.position
        for (const name of ['feet-left', 'feet-right']) {
          const foot = player.root.getObjectByName(name)!
          expect(foot).toBeDefined()
          expect(new THREE.Box3().setFromObject(foot).min.y - root.y).toBeCloseTo(-P.halfHeight - P.radius, 2)
        }
        for (const name of ['torso', 'face']) {
          const mesh = player.root.getObjectByName(name)!
          expect(mesh).toBeDefined()
          const b = new THREE.Box3().setFromObject(mesh)
          expect(b.min.x - root.x).toBeGreaterThanOrEqual(-P.radius - 0.001)
          expect(b.max.x - root.x).toBeLessThanOrEqual(P.radius + 0.001)
          expect(b.min.y - root.y).toBeGreaterThanOrEqual(-P.halfHeight - P.radius - 0.005)
          expect(b.max.y - root.y).toBeLessThanOrEqual(P.halfHeight + P.radius + 0.005)
        }
      }
      // Let real Rapier settle the player, walk into an actual wall, and prove neither outfit
      // changes nor a different skin changes collision radius or grounding/jump eligibility.
      for (let i = 0; i < 90; i++) {
        player.step(1/60, neutral, 0, []); physics.step(1/60)
      }
      expect(player.grounded).toBe(true)
      expect(player.position.y).toBeCloseTo(P.halfHeight + P.radius + 0.02, 1)
      for (let i = 0; i < 120; i++) {
        player.step(1/60, {...neutral, moveX: 1}, 0, []); physics.step(1/60)
      }
      expect(player.position.x).toBeGreaterThan(1.4)
      expect(player.position.x + P.radius).toBeLessThanOrEqual(2.0)
      const events: PlayerEvent[] = []
      player.step(1/60, {...neutral, jumpPressed: true, jumpHeld: true}, 0, events)
      expect(events.map(e => e.type)).toContain('jump')
      physics.step(1/60)
      expect(player.position.y).toBeGreaterThan(P.halfHeight + P.radius + 0.1)
    } finally { physics.dispose() }
  })
})
