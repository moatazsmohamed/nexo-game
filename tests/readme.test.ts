import { describe, expect, it } from 'vitest'
import { ISLANDS } from '../src/game/content.ar'
import { ACTIVITIES } from '../src/game/activities'
import ar from '../src/i18n/ar.json'

import README from '../README.md?raw'

describe('README', () => {
  it('lists every island by name', () => {
    for (const isl of ISLANDS) expect(README, isl.name).toContain(isl.name)
  })

  it('states the real number of islands', () => {
    expect(README).toContain(`بيلعب ${ISLANDS.length} جزر`)
  })

  it('lists every hub activity by name', () => {
    for (const a of ACTIVITIES) expect(README, a.id).toContain((ar as Record<string, string>)[`station.${a.id}`])
  })
})
