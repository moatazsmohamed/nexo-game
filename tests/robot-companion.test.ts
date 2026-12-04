import { describe, expect, it } from 'vitest'
import { applyRobotPose, buildRobotCompanion, robotPose } from '../src/game/robotCompanion'
import { COMPANIONS, getCompanion } from '../src/game/companions'

describe('robot companion', () => {
  it('builds a robot rig with a head, two arms, two eyes and a hover ring', () => {
    const rig = buildRobotCompanion(getCompanion('robot'))
    expect(rig.root.name).toBe('companion-robot')
    expect(rig.head.name).toBe('robot-head')
    expect(rig.arms.map(a => a.name)).toEqual(['robot-arm-left', 'robot-arm-right'])
    expect(rig.eyes).toHaveLength(2)
    expect(rig.hover.name).toBe('robot-hover')
    const names: string[] = []
    rig.root.traverse(o => { if (o.name) names.push(o.name) })
    for (const part of ['robot-shell', 'robot-visor', 'robot-antenna', 'robot-antenna-tip', 'robot-belly']) expect(names).toContain(part)
  })

  it('keeps the idle quiet and steady', () => {
    const idle = robotPose(0.4)
    expect(Math.abs(idle.bob)).toBeLessThan(0.06)
    expect(Math.abs(idle.lean)).toBeLessThan(0.25)
    expect(Math.abs(idle.armX[0])).toBeLessThan(0.25)
    expect(Math.abs(idle.head)).toBeLessThan(0.12)
  })

  it('leans forward while it follows and goes still with reduced motion', () => {
    expect(robotPose(0.4, true).lean).toBeLessThan(robotPose(0.4, false).lean)
    const still = robotPose(0.4, true, true)
    expect([still.bob, still.lean, still.head, ...still.armX].every(v => v === 0)).toBe(true)
  })

  it('stays finite for odd elapsed values', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -3]) {
      const pose = robotPose(bad, true)
      for (const value of [pose.bob, pose.lean, pose.head, pose.armX[0], pose.armX[1]]) expect(Number.isFinite(value)).toBe(true)
    }
  })

  it('gives every companion palette a robot that builds', () => {
    for (const companion of COMPANIONS) expect(buildRobotCompanion(companion).root.children.length).toBeGreaterThan(0)
  })

  it('applies a pose without moving the rig off its travel position', () => {
    const rig = buildRobotCompanion(getCompanion('robot'))
    rig.root.position.set(1, 2, 3)
    const before = rig.hover.rotation.z
    applyRobotPose(rig, robotPose(0.5, true))
    expect(rig.root.position.x).toBe(1)
    expect(rig.root.position.z).toBe(3)
    expect(rig.hover.rotation.z).not.toBe(before)
  })
})
