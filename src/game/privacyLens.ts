/** The postcard is fictional. Masks live only in the currently open editor. */
export const LENS_SPOTS = ['address', 'school', 'star', 'skyline'] as const
export type LensSpot = typeof LENS_SPOTS[number]

const PRIVATE_SPOTS: readonly LensSpot[] = ['address', 'school']

/** Covering extra details is fine; only exposed private information blocks the preview. */
export function missingLensSpots(mask: readonly LensSpot[]): LensSpot[] {
  return PRIVATE_SPOTS.filter(id => !mask.includes(id))
}

export function toggleLensSpot(mask: readonly LensSpot[], id: LensSpot): LensSpot[] {
  return mask.includes(id) ? mask.filter(spot => spot !== id) : [...mask, id]
}
