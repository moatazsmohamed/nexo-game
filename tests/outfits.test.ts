import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { initPhysics, Physics } from '../src/engine/physics'
import { Player } from '../src/game/player'
import { HERO_IDS } from '../src/engine/heroes'
import { ISLANDS } from '../src/game/content'
import { OUTFITS, outfitFor } from '../src/game/outfits'

const HEX = /^#[0-9a-f]{6}$/i

describe('island outfits', () => {
  it('gives the plaza and every island its own colours and one trim piece', () => {
    expect(OUTFITS).toHaveLength(ISLANDS.length + 1)
    expect(new Set(OUTFITS.map(o => o.id)).size).toBe(OUTFITS.length)
    // Two islands in the same garment colour would read as the same island.
    expect(new Set(OUTFITS.map(o => o.cloth)).size).toBe(OUTFITS.length)
    for (const outfit of OUTFITS) {
      for (const colour of [outfit.cloth, outfit.trousers, outfit.accent]) expect(colour, outfit.id).toMatch(HEX)
      expect(['none', 'cap', 'visor', 'beanie'], outfit.id).toContain(outfit.hat)
    }
  })

  it('maps an island index to its own outfit and anything else to the plaza', () => {
    ISLANDS.forEach((island, index) => expect(outfitFor(index).id).toBe(island.id))
    for (const value of [null, undefined, -1, -7, ISLANDS.length, 99, 1.5, Number.NaN]) {
      expect(outfitFor(value as number | null).id).toBe('hub')
    }
  })

  it('dresses every hero in the island outfit and keeps the walk joints', async () => {
    await initPhysics()
    const physics = new Physics()
    const player = new Player(physics, new THREE.Vector3(0, 2, 0), [])
    for (const hero of HERO_IDS) {
      player.setHero(hero)
      for (const island of [null, 0, 4, ISLANDS.length - 1]) {
        player.setOutfit(outfitFor(island))
        const badge = player.root.getObjectByName('island-badge')
        expect(badge, `${hero} on ${island}`).toBeTruthy()
        for (const joint of ['body', 'head', 'arm-left', 'thigh-right']) {
          expect(player.root.getObjectByName(joint), `${hero} ${joint}`).toBeTruthy()
        }
        const hat = player.root.getObjectByName(`outfit-hat-${outfitFor(island).hat}`)
        // Salma keeps her hijab instead of a hat; everyone else wears the island trim.
        if (hero !== 'salma' && outfitFor(island).hat !== 'none') expect(hat, `${hero} hat`).toBeTruthy()
      }
    }
    physics.dispose()
  })

  it('rebuilds only when the outfit actually changes', async () => {
    await initPhysics()
    const physics = new Physics()
    const player = new Player(physics, new THREE.Vector3(0, 2, 0), [])
    player.setOutfit(outfitFor(3))
    const badge = player.root.getObjectByName('island-badge') as THREE.Mesh
    player.setOutfit(outfitFor(3))
    // The same outfit keeps the same meshes: nothing is thrown away and rebuilt every step.
    expect(player.root.getObjectByName('island-badge')).toBe(badge)
    player.setOutfit(outfitFor(4))
    expect(player.root.getObjectByName('island-badge')).not.toBe(badge)
    physics.dispose()
  })
})
