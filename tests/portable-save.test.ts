import { describe, expect, it, vi } from 'vitest'
import { defaultSave, parseSave, SaveStore, SAVE_KEY } from '../src/engine/save'
import { Accounts, ACCOUNT_KEY } from '../src/engine/accounts'
import { exportPortableSave, MAX_PORTABLE_BYTES, MAX_PORTABLE_XP, parsePortableSave, PORTABLE_FIELDS, portableToLocal } from '../src/engine/portable-save'
import early from './fixtures/saves/v2-initial-ar.json'
import english from './fixtures/saves/v2-english.json'
import eight from './fixtures/saves/v2-eight-islands.json'

const raw = (xp = 100) => exportPortableSave({ ...defaultSave(), xp })!
const decoded = (xp = 100) => parsePortableSave(raw(xp))!
const store = (save = JSON.stringify(defaultSave()), withAccount = false) => {
  const values = new Map<string, string>([[SAVE_KEY, save]])
  if (withAccount) values.set(ACCOUNT_KEY, JSON.stringify({ nickname:'Synthetic', code:'ABCD-EFGH', token:'x'.repeat(64), rev:7 }))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}
const edit = (change: (envelope: any) => void) => { const envelope = JSON.parse(raw()); change(envelope); return JSON.stringify(envelope) }

describe('bounded portable progress format', () => {
  it.each([early, english, eight])('round-trips complete historical progress and preferences without names or score board', fixture => {
    const source = parseSave(JSON.stringify(fixture))
    const original = { ...source, playerName:'Private fixture', leaderboard:[{name:'Another fixture',score:30,seconds:4,at:123}] }
    const payload = exportPortableSave(original)
    expect(payload).not.toBeNull()
    expect(payload).not.toContain('Private fixture')
    expect(payload).not.toContain('Another fixture')
    expect(payload).not.toContain('leaderboard')
    expect(payload).not.toContain('playerName')
    const destination = { ...defaultSave(), playerName:'Destination', leaderboard:[{name:'Local fixture',score:10,seconds:5,at:4}] }
    const restored = portableToLocal(parsePortableSave(payload!)!, destination)
    expect(restored).toEqual({ ...source, playerName:destination.playerName, leaderboard:destination.leaderboard })
  })
  it('rejects malformed, oversized, unsupported, incomplete or invalid typed values without tolerant fallback', () => {
    const inputs = [
      '', '{', 'null', '[]', JSON.stringify(defaultSave()), raw().slice(0,-1),
      ' '.repeat(MAX_PORTABLE_BYTES + 1), edit(x=>x.version=2), edit(x=>x.progress.version=3),
      edit(x=>delete x.progress.xp), edit(x=>x.progress.xp='100'), edit(x=>x.progress.xp=-1), edit(x=>x.progress.xp=MAX_PORTABLE_XP+1),
      edit(x=>x.progress.correct=2), edit(x=>x.progress.answered=.2), edit(x=>delete x.progress.untimedQuiz),
      edit(x=>x.progress.sensitivity=99), edit(x=>x.progress.keyboardBindings.up=x.progress.keyboardBindings.down),
      edit(x=>x.progress.islands.mail={done:true}), edit(x=>x.progress.challengeBest=20),
      edit(x=>x.progress.badges=['unknown']), edit(x=>x.progress.bonus=['unknown']), edit(x=>x.progress.activities=['unknown']),
      edit(x=>x.progress.islands.mail={shields:[8],letters:[],decisions:[],quizBest:-1,done:false}),
      edit(x=>x.progress.islands.mail={shields:[],letters:[],decisions:['private-token'],quizBest:-1,done:false}),
      edit(x=>x.progress.badges=['first-phish','first-phish']),
      raw().replace('"xp":100','"xp":1e999'),
    ]
    for (const value of inputs) expect(parsePortableSave(value)).toBeNull()
    expect(parsePortableSave(raw(MAX_PORTABLE_XP))?.xp).toBe(MAX_PORTABLE_XP)
    for (const field of PORTABLE_FIELDS) expect(parsePortableSave(edit(x=>delete x.progress[field]))).toBeNull()
  })
  it('rejects identifying, unknown, prototype and hold fields anywhere in the envelope', () => {
    for (const input of [
      edit(x=>x.account={name:'fixture',token:'secret'}), edit(x=>x.progress.playerName='private'),
      edit(x=>x.progress.leaderboard=[]), edit(x=>x.progress.localRecoveryHold=true),
      edit(x=>x.progress.accessories.extra='private'), edit(x=>x.progress.keyboardBindings.token='private'),
      edit(x=>x.progress.islands=JSON.parse('{"__proto__":{"done":true}}')),
      edit(x=>x.progress.islands.mail={shields:[],letters:[],decisions:[],quizBest:-1,done:false,token:'secret'}),
    ]) expect(parsePortableSave(input)).toBeNull()
    expect(exportPortableSave({...defaultSave(),badges:['arbitrary-child-input']})).toBeNull()
    expect(exportPortableSave({...defaultSave(),islands:{private:{done:false,shields:[],letters:[],decisions:[],quizBest:-1}}})).toBeNull()
  })
})

describe('local portable import commit and account safety', () => {
  it('preserves destination identity, writes a local hold, and does not invoke automatic sync', () => {
    const storage = store(JSON.stringify({...defaultSave(),playerName:'Destination',xp:943}),true)
    const accountBefore = storage.getItem(ACCOUNT_KEY)
    const save = new SaveStore(storage)
    const change = vi.fn()
    save.onChange = change
    const checkpoint = save.importCheckpoint()!
    expect(save.importLocal(portableToLocal(decoded(), save.data),checkpoint)).toBe(true)
    expect(save.data.playerName).toBe('Destination')
    expect(save.data.xp).toBe(100)
    expect(save.importGeneration).toBe(1)
    expect(change).not.toHaveBeenCalled()
    expect(save.cloudRecoveryBlocked).toBe(true)
    expect(storage.getItem(ACCOUNT_KEY)).toBe(accountBefore)
    expect(new SaveStore(storage).cloudRecoveryBlocked).toBe(true)
    save.resetProgress()
    expect(new SaveStore(storage).cloudRecoveryBlocked).toBe(true)
  })
  it('replaces unreadable data only on explicit local import and retains the hold', () => {
    const storage = store('{broken')
    const save = new SaveStore(storage)
    const checkpoint = save.importCheckpoint()!
    expect(storage.getItem(SAVE_KEY)).toBe('{broken')
    expect(save.importLocal(portableToLocal(decoded()),checkpoint)).toBe(true)
    expect(save.recovery).toBeNull()
    expect(new SaveStore(storage).data.xp).toBe(100)
    expect(new SaveStore(storage).cloudRecoveryBlocked).toBe(true)
  })
  it('rejects same-tab change, stale tab change, stale write over a held save, and failed storage', () => {
    const storage = store()
    const a = new SaveStore(storage), b = new SaveStore(storage)
    const checkpoint = a.importCheckpoint()!
    a.update({xp:1})
    expect(a.importLocal(portableToLocal(decoded()),checkpoint)).toBe(false)
    expect(a.importLocal(portableToLocal(decoded()),a.importCheckpoint()!)).toBe(true)
    const imported = storage.getItem(SAVE_KEY)
    expect(b.cloudRecoveryBlocked).toBe(true)
    b.update({xp:999})
    expect(storage.getItem(SAVE_KEY)).toBe(imported)
    expect(b.importCheckpoint()).toBeNull()
    const heldStale = new SaveStore(storage)
    expect(a.importLocal(portableToLocal(decoded(200)),a.importCheckpoint()!)).toBe(true)
    heldStale.update({xp:300})
    expect(new SaveStore(storage).data.xp).toBe(200)
    const asReadOnly = new SaveStore({getItem:storage.getItem,setItem:()=>{throw Error('quota')}})
    const before = asReadOnly.data
    expect(asReadOnly.importLocal(portableToLocal(decoded(300)),asReadOnly.importCheckpoint()!)).toBe(false)
    expect(asReadOnly.data).toBe(before)
    expect(new SaveStore(storage).data.xp).toBe(200)
  })
  it('discards the earlier pending pull and blocks upload after import, even on reload', async () => {
    const storage = store(JSON.stringify({...defaultSave(),xp:500}),true)
    const save = new SaveStore(storage), account = new Accounts(save,storage,'http://127.0.0.1:1')
    let finish!: (response: Response)=>void
    const fetcher = vi.fn().mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve}))
    vi.stubGlobal('fetch',fetcher)
    try {
      const pending = account.pull()
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(save.importLocal(portableToLocal(decoded(100)),save.importCheckpoint()!)).toBe(true)
      finish(new Response(JSON.stringify({rev:8,save:JSON.stringify({...defaultSave(),xp:2000})})))
      expect(await pending).toBeNull()
      expect(account.account?.rev).toBe(7)
      expect(await account.push()).toBe(false)
      expect(await account.pull()).toBeNull()
      const restored = new SaveStore(storage), reconnected = new Accounts(restored,storage,'http://127.0.0.1:1')
      expect(await reconnected.push()).toBe(false)
      expect(await reconnected.pull()).toBeNull()
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(restored.data.xp).toBe(100)
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify({rev:7,save:JSON.stringify({...defaultSave(),xp:2000})})))
      expect(await reconnected.restoreRecovery()).toBe(true)
      expect(restored.data.xp).toBe(2000)
      expect(restored.cloudRecoveryBlocked).toBe(false)
      expect(fetcher.mock.calls.map(c=>c[1].method)).toEqual(['GET','GET'])
    } finally { vi.unstubAllGlobals() }
  })
  it('does not let a pending explicit cloud restoration release a newer import hold', async () => {
    const storage=store('{broken',true)
    const save=new SaveStore(storage)
    expect(save.acceptRecovery()).toBe(true)
    const account=new Accounts(save,storage,'http://127.0.0.1:1')
    let finish!: (response:Response)=>void
    vi.stubGlobal('fetch',vi.fn().mockImplementation(()=>new Promise<Response>(resolve=>{finish=resolve})))
    try {
      const pending=account.restoreRecovery()
      expect(save.importLocal(portableToLocal(decoded(500)),save.importCheckpoint()!)).toBe(true)
      finish(new Response(JSON.stringify({rev:7,save:JSON.stringify({...defaultSave(),xp:2000})})))
      expect(await pending).toBe(false)
      expect(save.data.xp).toBe(500)
      expect(save.cloudRecoveryBlocked).toBe(true)
    } finally { vi.unstubAllGlobals() }
  })
})
