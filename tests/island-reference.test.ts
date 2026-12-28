import { describe, expect, it } from 'vitest'
import { contentFor } from '../src/game/content'
import { islandReference } from '../src/game/island-reference'

describe('bilingual island reference', () => {
  it('provides two translated definitions for all nine islands and exactly the authored tips', () => {
    const arabic = contentFor('ar').ISLANDS
    const english = contentFor('en').ISLANDS
    expect(arabic.map(x=>x.id)).toEqual(english.map(x=>x.id))
    for (let i=0; i<arabic.length; i++) {
      const ar=islandReference(arabic[i],'ar'), en=islandReference(english[i],'en')
      expect(ar.glossary).toHaveLength(2)
      expect(en.glossary).toHaveLength(2)
      for (const word of ar.glossary) { expect(word.term).toMatch(/\p{Script=Arabic}/u); expect(word.meaning).toMatch(/\p{Script=Arabic}/u) }
      for (const word of en.glossary) { expect(word.term).toMatch(/[a-zA-Z]/); expect(word.meaning).toMatch(/[a-zA-Z]/) }
      expect(ar.tips).toEqual(arabic[i].decisions.map(x=>x.tip))
      expect(en.tips).toEqual(english[i].decisions.map(x=>x.tip))
      expect(ar.tips.every(Boolean)).toBe(true)
      expect(en.tips.every(Boolean)).toBe(true)
    }
  })
})
