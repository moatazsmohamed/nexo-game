import ar from '../i18n/ar.json'
import type { Locale } from './save'

export type Dictionary = Record<string, string>
const DICT: Dictionary = ar

/** The game ships one language (Egyptian Arabic, RTL). */
export function resolveLocale(): Locale {
  return 'ar'
}

export class I18n {
  readonly locale: Locale = 'ar'

  constructor() {
    document.documentElement.lang = 'ar'
    document.documentElement.dir = 'rtl'
  }

  /** Look up `key`, replacing `{name}` placeholders. Missing keys render the key so gaps are visible. */
  t(key: string, vars: Record<string, string | number> = {}): string {
    const text = DICT[key] ?? key
    return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
  }

  /** Arabic-Indic digits for display. */
  n(value: number): string {
    return value.toLocaleString('ar-EG')
  }
}

export const DICTIONARY_KEYS = Object.keys(ar)
