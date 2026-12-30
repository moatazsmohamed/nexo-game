import { describe, expect, it } from 'vitest'
import doc from '../docs/persisted-data-audit.md?raw'
import schema from '../server/schema.sql?raw'
import { defaultSave } from '../src/engine/save'
import { type Account } from '../src/engine/accounts'
import { PORTABLE_FIELDS } from '../src/engine/portable-save'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'

const rows = (text: string) => [...text.matchAll(/^\| `([^\x60]+)` \|[^\n]+/gm)].map(m=>m[1])
const section = (start: string, end: string) => doc.split(start)[1].split(end)[0]

describe('checked-in persisted field inventory',()=>{
  it('accounts for each current SaveData field exactly once and matches the explicit portable projection',()=>{
    const table=section('## Local progress record','## Device account record')
    expect(rows(table).sort()).toEqual(Object.keys(defaultSave()).sort())
    const yes=[...table.matchAll(/^\| `([^\x60]+)` \|[^\n]+\| Yes \|$/gm)].map(m=>m[1])
    expect(yes.sort()).toEqual([...PORTABLE_FIELDS].sort())
    expect(Object.keys(defaultSave()).filter(k=>!yes.includes(k)).sort()).toEqual(['leaderboard','playerName'])
  })
  it('covers the four device account fields and every declared D1 column',()=>{
    const synthetic: Account={nickname:'Fixture',code:'AAAA-BBBB',token:'fixture',rev:0}
    expect(rows(section('## Device account record','## Account-worker schema')).sort()).toEqual(Object.keys(synthetic).sort())
    const declared=[...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\);/g)].flatMap(([,table,cols])=>
      [...cols.matchAll(/^\s+(\w+)\s+(?:TEXT|INTEGER)\b/gm)].map(([,col])=>table+'.'+col))
    expect(rows(section('## Account-worker schema','## Offline cache')).sort()).toEqual(declared.sort())
  })
  it('keeps the parent privacy and backup explanation available in both languages',()=>{
    for(const dictionary of [ar,en]){
      for(const key of ['guide.privacy','guide.privacyNoAccount','guide.privacyAccount','guide.privacyRecovery','guide.privacyHeldLocal','guide.privacyHeld','backup.scope','backup.keepPrivate','backup.confirm']){
        expect(dictionary[key as keyof typeof dictionary].length).toBeGreaterThan(60)
      }
    }
    expect(en['guide.privacyAccount']).toContain('score board')
    expect(en['guide.privacyAccount']).toContain('sign-in token')
    expect(en['guide.privacyAccount']).not.toContain('no personal data')
    expect(en['guide.privacyHeld']).toContain('not automatically sent')
    expect(en['guide.privacyRecovery']).toContain('not stored or sent')
    expect(en['guide.privacyHeldLocal']).toContain('not enabled in this build')
    expect(en['backup.scope']).toContain('not included')
  })
})
