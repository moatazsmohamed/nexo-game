import { describe, expect, it } from 'vitest'
import { advanceDistrict, DISTRICT_PLACES, districtMissionCount, emptyDistrict, nextDistrictStop, parseDistrict } from '../src/game/district'
import { defaultSave, parseSave, progressScore, reconcileProgress } from '../src/engine/save'

describe('the neighbourhood logbook', () => {
  it('starts newcomers in town and keeps existing journeys in the islands', () => {
    expect(defaultSave().adventureMode).toBe('district')
    expect(parseSave(JSON.stringify({ version: 2, started: true, hero: 'younes', xp: 180 })).adventureMode).toBe('classic')
    expect(parseSave(JSON.stringify({ version: 2, started: true, adventureMode: 'district' })).adventureMode).toBe('district')
    expect(parseSave(JSON.stringify({ version: 2, adventureMode: 'classic' })).adventureMode).toBe('classic')
  })
  it('needs three independent sources before the correct sign can be fitted', () => {
    let state = emptyDistrict()
    for (const stop of ['conductor', 'notice', 'timetable'] as const) {
      expect(advanceDistrict(state, { type: 'repair', platform: 2 })).toBe(state)
      state = advanceDistrict(state, { type: 'inspect', stop })
      expect(advanceDistrict(state, { type: 'inspect', stop })).toBe(state)
    }
    expect(state.clues).toBe(7)
    expect(advanceDistrict(state, { type: 'repair', platform: 1 })).toBe(state)
    state = advanceDistrict(state, { type: 'repair', platform: 2 })
    expect(state.tram).toBe(true)
    expect(advanceDistrict(state, { type: 'repair', platform: 2 })).toBe(state)
    for (const place of DISTRICT_PLACES) {
      state = advanceDistrict(state, { type: 'finish', place })
      expect(advanceDistrict(state, { type: 'finish', place })).toBe(state)
    }
    expect(districtMissionCount(state)).toBe(9)
    expect(nextDistrictStop(state)).toBeNull()
  })
  it('ignores forged shapes and inconclusive sign saves', () => {
    for (const clues of [null, true, 8, -1, '7', 2.5]) expect(parseDistrict({clues, tram: true, club: 'yes'})).toEqual(emptyDistrict())
    expect(parseDistrict({clues: 3, tram: true, library: true})).toEqual({ ...emptyDistrict(), clues: 3, library: true })
  })
  it('merges district discoveries separately from classic progress and the chosen mode', () => {
    const a = { ...defaultSave(), xp: 300, adventureMode: 'classic' as const, district: { ...emptyDistrict(), clues: 1, garden: true } }
    const b = { ...defaultSave(), district: { ...emptyDistrict(), clues: 6, keyshop: true } }
    const merged = reconcileProgress(a, b)
    expect(merged).toEqual({ ...a, district: { ...a.district, clues: 7, keyshop: true } })
    expect(reconcileProgress(b, a)).toEqual(merged)
    expect(progressScore(merged)).toBe(progressScore(a))
    expect(parseSave(JSON.stringify(merged))).toEqual(merged)
    expect(reconcileProgress(merged, a)).toBe(merged)
  })
})
