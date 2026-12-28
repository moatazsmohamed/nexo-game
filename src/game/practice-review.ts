/** Session-local practice result. No IDs or answers leave the current dialog. */
export function practiceSelection(total: number, requested?: readonly number[]): number[] {
  const all = Array.from({ length: Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0 }, (_, index) => index)
  const selected = requested ? [...new Set(requested.filter(index => Number.isInteger(index) && index >= 0 && index < all.length))] : all
  return selected.length ? selected : all
}

export type PracticeMiss = { index: number; selectedFake: boolean }

export function recordPracticeMiss(misses: readonly PracticeMiss[], index: number, selectedFake: boolean, expectedFake: boolean): PracticeMiss[] {
  if (selectedFake === expectedFake || misses.some(miss => miss.index === index)) return [...misses]
  return [...misses, { index, selectedFake }]
}
