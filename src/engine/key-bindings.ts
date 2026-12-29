/** Codes represent physical key positions, not characters in an active keyboard layout. */
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', dash: 'KeyF', interact: 'KeyE' } as const
export type Binding = keyof typeof DEFAULT_KEYS
export type KeyBindings = Record<Binding, string>
export const BINDINGS = Object.keys(DEFAULT_KEYS) as Binding[]
// Keep arrow movement, right Shift, J dash and Escape/P pause as dependable alternatives.
const fixed = new Set(['KeyJ', 'KeyP'])
export const AVAILABLE_KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(ch => `Key${ch}`).filter(code => !fixed.has(code)).concat('Space', 'ShiftLeft')
export function parseBindings(raw: unknown): KeyBindings {
  const original = { ...DEFAULT_KEYS }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return original
  const chosen = { ...original, ...Object.fromEntries(BINDINGS.filter(k => Object.hasOwn(raw, k)).map(k => [k, (raw as Record<string, unknown>)[k]])) } as KeyBindings
  if (BINDINGS.some(k => !AVAILABLE_KEYS.includes(chosen[k])) || new Set(Object.values(chosen)).size !== BINDINGS.length) return original
  return chosen
}
export function changeBinding(current: KeyBindings, action: Binding, code: string): KeyBindings | null {
  if (!BINDINGS.includes(action) || !AVAILABLE_KEYS.includes(code) || BINDINGS.some(k => k !== action && current[k] === code)) return null
  return { ...current, [action]: code }
}
export function keyLabel(code: string): string {
  return code === 'ShiftLeft' ? 'Shift' : code === 'Space' ? 'Space' : code.startsWith('Key') ? code.slice(3) : ''
}
