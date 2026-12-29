import type { ThemeId } from '../engine/save'
import type { ActivityId } from './activities'
import type { Station } from './world'
import type { NavigationTarget } from './navigation'

/** A station's stable map key does not depend on its localized labels or 3D coordinates. */
export const ACTIVITY_THEME: Record<ActivityId, ThemeId> = {
  lantern: 'story', post: 'paper', signal: 'neon', robot: 'robots', dolphin: 'ocean',
}

export const islandStationId = (island: number, kind: 'decision' | 'quiz'): string => `island-${island}-${kind}`
export const activityStationId = (id: ActivityId): string => `activity-${id}`
export function stationRouteId(station: Station): string {
  if (station.kind === 'boss') return 'boss'
  if (station.kind === 'activity') return `activity-${station.activity}`
  return islandStationId(station.island, station.kind)
}

/** Only a real spawned, eligible station can become a navigation destination. */
export function stationDestination(
  stations: readonly Station[], id: string, theme: ThemeId,
  unlocked: (island: number) => boolean, bossOpen: boolean,
): NavigationTarget | null {
  const station = stations.find(s => stationRouteId(s) === id)
  if (!station || (station.theme && station.theme !== theme) ||
      (station.kind === 'boss' && !bossOpen) ||
      (station.island >= 0 && !unlocked(station.island))) return null
  return {
    pos: station.pos, island: station.island, kind: station.kind,
    ...(station.kind === 'activity' ? { labelKey: `station.${station.activity}` } : {}),
  }
}
