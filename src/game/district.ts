export const DISTRICT_STOPS = ['notice', 'timetable', 'conductor', 'sign', 'workshop', 'library', 'crossing', 'studio', 'garden', 'clinic', 'club', 'keyshop'] as const
export type DistrictStop = typeof DISTRICT_STOPS[number]
export type AdventureMode = 'classic' | 'district'
export const DISTRICT_PLACES = ['workshop', 'library', 'crossing', 'studio', 'garden', 'clinic', 'club', 'keyshop'] as const
export type DistrictPlace = typeof DISTRICT_PLACES[number]
export type DistrictProgress = { clues: number; tram: boolean } & Record<DistrictPlace, boolean>
const CLUES = { notice: 1, timetable: 2, conductor: 4 } as const
export type DistrictAction = { type: 'inspect'; stop: keyof typeof CLUES } | { type: 'repair'; platform: 1 | 2 } | { type: 'finish'; place: DistrictPlace }
export const isDistrictStop = (v: unknown): v is DistrictStop => DISTRICT_STOPS.some(s => s === v)
export const emptyDistrict = (): DistrictProgress => ({ clues: 0, tram: false, workshop: false, library: false, crossing: false, studio: false, garden: false, clinic: false, club: false, keyshop: false })

export function parseDistrict(raw: unknown): DistrictProgress {
  const result = emptyDistrict()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result
  const d = raw as Record<string, unknown>
  result.clues = typeof d.clues === 'number' && Number.isInteger(d.clues) && d.clues >= 0 && d.clues <= 7 ? d.clues : 0
  result.tram = result.clues === 7 && d.tram === true
  for (const key of DISTRICT_PLACES) result[key] = d[key] === true
  return result
}

/** A retry or repeat returns the original object; callers can avoid saving it again. */
export function advanceDistrict(current: DistrictProgress, action: DistrictAction): DistrictProgress {
  switch (action.type) {
    case 'inspect': {
      if (!Object.hasOwn(CLUES, action.stop)) return current
      const clues = current.clues | CLUES[action.stop]
      return clues === current.clues ? current : { ...current, clues }
    }
    case 'repair': return action.platform === 2 && current.clues === 7 && !current.tram ? { ...current, tram: true } : current
    case 'finish': return DISTRICT_PLACES.includes(action.place) && !current[action.place] ? { ...current, [action.place]: true } : current
    default: return current
  }
}

export function districtStopDone(state: DistrictProgress, stop: DistrictStop): boolean {
  if (stop === 'notice' || stop === 'timetable' || stop === 'conductor') return !!(state.clues & CLUES[stop])
  return stop === 'sign' ? state.tram : state[stop]
}

export function nextDistrictStop(state: DistrictProgress): DistrictStop | null {
  return DISTRICT_STOPS.find(stop => !districtStopDone(state, stop)) ?? null
}

export function districtMissionCount(state: DistrictProgress): number {
  return Number(state.tram) + DISTRICT_PLACES.filter(place => state[place]).length
}

/** Merge exploration independently of the campaign winner and its selected starting mode. */
export function mergeDistrict(base: DistrictProgress, other: DistrictProgress): DistrictProgress {
  const clues = base.clues | other.clues
  const tram = base.tram || other.tram
  if (clues === base.clues && tram === base.tram && DISTRICT_PLACES.every(key => base[key] || !other[key])) return base
  const merged = { ...base, clues, tram }
  for (const key of DISTRICT_PLACES) merged[key] ||= other[key]
  return merged
}
