import ar from '../i18n/ar.json'
import en from '../i18n/en.json'
import { readStoredLocale, type Locale } from './save'

export type Dictionary = Record<string, string>
const DICTS: Record<Locale, Dictionary> = { ar, en }

/** The language the player picked, read from the save before anything renders. */
export function resolveLocale(): Locale {
  return readStoredLocale()
}

export class I18n {
  readonly locale: Locale
  private readonly dict: Dictionary

  constructor(locale: Locale = resolveLocale()) {
    this.locale = locale
    this.dict = DICTS[locale] ?? DICTS.ar
    document.documentElement.lang = locale
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  }

  /** Look up `key`, replacing `{name}` placeholders. Missing keys render the key so gaps are visible. */
  t(key: string, vars: Record<string, string | number> = {}): string {
    const text = this.dict[key] ?? key
    return text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
  }

  /** Digits in the reader's own numerals: Arabic-Indic for Arabic, Latin for English. */
  n(value: number): string {
    return value.toLocaleString(this.locale === 'ar' ? 'ar-EG' : 'en-GB')
  }

  /** A percentage in the reader's own numerals and sign. */
  pct(value: number): string {
    return this.n(value) + (this.locale === 'ar' ? '٪' : '%')
  }
}

export const DICTIONARY_KEYS = Object.keys(ar)
