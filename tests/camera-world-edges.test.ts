import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics, RAPIER } from '../src/engine/physics'
import { FollowCamera } from '../src/game/camera'
import { CONFIG } from '../src/game/config'
import { layoutOf } from '../src/game/layouts'
import { THEMES } from '../src/game/themes'
import { World } from '../src/game/world'

describe('real themed camera obstacle edges', () => {
  it.each([['ocean', 'dolphin', 1], ['robots', 'robot', 0.9]] as const)(
    'protects the camera at the side of the actual %s activity collider', async (theme, activity, radius) => {
      await initPhysics()
      const physics = new Physics(CONFIG.player.gravity)
      const world = new World(physics, 256, layoutOf(theme))
      try {
        world.applyTheme(THEMES[theme])
        const station = world.stations.find(s => s.activity === activity)!
        expect(station).toBeDefined()
        const player = physics.world.createCollider(RAPIER.ColliderDesc.ball(CONFIG.player.radius)
          .setTranslation(0, 20, 0))
        physics.step(1 / 60)
        const camera = new FollowCamera(physics, player)
        camera.pitch = 0
        // An actual themed cylinder, not an artificial replacement. Verify the central ray
        // misses it (grazing edge) while an off-axis sample hits the same collider.
        const isLandmark = (c: RAPIER.Collider) => {
          const v = c.translation()
          return Math.hypot(v.x - station.pos.x, v.z - station.pos.z) < 0.01 && Math.abs(v.y - station.pos.y) < 0.01
        }
        const ray = (origin: THREE.Vector3, direction: THREE.Vector3, predicate?: (c: RAPIER.Collider) => boolean) =>
          physics.world.castRay(new RAPIER.Ray(origin, direction), CONFIG.camera.distance, true, undefined, undefined, player, undefined, predicate)
        for (const aspect of [1.6, 0.5]) {
          camera.camera.aspect = aspect
          let verified = 0
          const rise = CONFIG.camera.height * 0.45 + (aspect < 0.82 ? 0.18 : 0)
          for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const direction = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
            const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
            const focus = station.pos.clone().addScaledVector(direction, -2.5).addScaledVector(right, radius + 0.2)
            const target = focus.clone().setY(focus.y - rise)
            expect(ray(focus, direction, isLandmark)).toBeNull()
            const hit = ray(focus.clone().addScaledVector(right, -0.38), direction, isLandmark)
            expect(hit).not.toBeNull()
            camera.reset(target, yaw)
            const distance = camera.camera.position.distanceTo(focus)
            // Another real world obstacle may legitimately stop the boom even earlier.
            expect(distance).toBeLessThan(hit!.timeOfImpact)
            expect(distance).toBeGreaterThan(0)
            camera.addShake(1)
            camera.update(target, {x: 0, y: 0}, 1/60)
            expect(camera.camera.position.distanceTo(focus)).toBeCloseTo(distance, 4)
            expect(camera.camera.position.toArray().every(Number.isFinite)).toBe(true)
            verified++
          }
          expect(verified).toBe(4)
        }
      } finally {
        physics.dispose()
        world.scene.traverse(o => {
          const mesh = o as THREE.Mesh
          mesh.geometry?.dispose()
          for (const material of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) material.dispose()
        })
      }
    })
})
