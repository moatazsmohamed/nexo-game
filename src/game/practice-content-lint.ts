import { PRACTICE_ACTIONS, type PracticeCard } from './practice-catalog'
/** Content lint is deliberately conservative: no real clickable links in fictional lessons. */
const unsafe = /(?:https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|app|dev)\b|\{[^}]*\}|TODO|TBD|Lorem ipsum)/i
export function lintPracticeContent(ar: readonly PracticeCard[], en: readonly PracticeCard[], actions = PRACTICE_ACTIONS): string[] {
  const issues: string[] = []
  const ids = new Set(ar.map(c=>c.id))
  const shape = (c: PracticeCard) => JSON.stringify([c.id,c.category,c.fake,c.islandId])
  if (ar.length !== en.length || ar.some((c,i)=>!en[i] || shape(c)!==shape(en[i]))) issues.push('locale metadata mismatch')
  if (ids.size !== ar.length || new Set(en.map(c=>c.id)).size !== en.length) issues.push('duplicate ID')
  for (const [locale,cards] of [['ar',ar],['en',en]] as const) for(const c of cards) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.id)) issues.push(locale+': invalid ID '+c.id)
    for(const [field,value] of [['text',c.text],['lesson',c.lesson],['action',actions[c.id]?.[locale]]] as const) {
      if (!value?.trim() || unsafe.test(value)) issues.push(locale+': invalid '+field+' '+c.id)
    }
  }
  for(const id of Object.keys(actions)) if (!ids.has(id)) issues.push('orphan action '+id)
  return issues
}
