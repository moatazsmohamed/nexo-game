import { describe, expect, it, vi } from 'vitest'
import { SaveStore, defaultSave, SAVE_KEY, emptyIsland } from '../src/engine/save'
import { Accounts, ACCOUNT_KEY } from '../src/engine/accounts'
import { DEFAULT_KEYS } from '../src/engine/key-bindings'

const account = JSON.stringify({ nickname:'Synthetic', code:'AAAA-BBBB', token:'a'.repeat(64), rev:7 })
const initial = {
  ...defaultSave(), locale:'en' as const, hero:'girl' as const, playerName:'Local hero',
  accessories:{glasses:'round' as const,hat:'cap' as const}, companion:'robot' as const,
  theme:'neon' as const, musicVolume:.25, sfxVolume:.45, sensitivity:1.8, invertY:true,
  keyboardBindings:{...DEFAULT_KEYS,jump:'KeyQ'}, muted:true, untimedQuiz:true,
  quality:'low' as const, autoQuality:false, reducedMotion:true, fontScale:1.3,
  hints:false, narration:true, tutorialDone:true, started:true, xp:400, badges:['boss'],
  islands:{mail:{...emptyIsland(),done:true}}, bossDone:true, legacyBossUnlocked:true,
  challengeBest:11, bonus:['mail'], activities:['lantern'], playSeconds:70, correct:10, answered:12,
  leaderboard:[{name:'Synthetic prior run',score:777,seconds:42,at:1}],
}
function memory(raw = JSON.stringify(initial)) {
  const mem = new Map([[SAVE_KEY,raw],[ACCOUNT_KEY,account],['unrelated','untouched']])
  return {getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>void mem.set(k,v), removeItem:(k:string)=>void mem.delete(k)}
}
describe('confirmed local-only run reset',()=>{
  it('clears only run fields, preserves every preference, scoreboard and account, persists a hold and never queues an upload',()=>{
    const storage=memory(), save=new SaveStore(storage)
    const before=save.data, fresh=defaultSave()
    const change=vi.fn();save.onChange=change
    expect(save.resetProgress()).toBe(true)
    expect(save.data).toEqual({...before,tutorialDone:fresh.tutorialDone,playerName:'',started:false,xp:0,badges:[],islands:{},bossDone:false,legacyBossUnlocked:false,challengeBest:-1,bonus:[],activities:[],playSeconds:0,correct:0,answered:0})
    expect(change).not.toHaveBeenCalled()
    expect(save.importGeneration).toBe(1)
    expect(storage.getItem(ACCOUNT_KEY)).toBe(account)
    expect(storage.getItem('unrelated')).toBe('untouched')
    const loaded=new SaveStore(storage)
    expect(loaded.data).toEqual(save.data)
    expect(loaded.cloudRecoveryBlocked).toBe(true)
    expect(JSON.parse(storage.getItem(SAVE_KEY)!)).toMatchObject({localRecoveryHold:true})
    expect(JSON.stringify(loaded.data)).not.toContain('localRecoveryHold')
  })
  it('preserves an existing hold, refuses stale, unreadable, or failed storage without replacing the run',()=>{
    const storage=memory(JSON.stringify({...initial,localRecoveryHold:true}))
    const fresh=new SaveStore(storage), stale=new SaveStore(storage)
    expect(fresh.resetProgress()).toBe(true)
    const raw=storage.getItem(SAVE_KEY)
    expect(stale.resetProgress()).toBe(false)
    expect(storage.getItem(SAVE_KEY)).toBe(raw)
    expect(new SaveStore(storage).cloudRecoveryBlocked).toBe(true)
    const unreadable=memory('{unreadable')
    const recovery=new SaveStore(unreadable)
    expect(recovery.resetProgress()).toBe(false)
    expect(unreadable.getItem(SAVE_KEY)).toBe('{unreadable')
    const blocked=memory(), denied=new SaveStore({...blocked,setItem:()=>{throw Error('quota')}})
    const original=denied.data; const oldRaw=blocked.getItem(SAVE_KEY)
    expect(denied.resetProgress()).toBe(false)
    expect(denied.data).toBe(original)
    expect(blocked.getItem(SAVE_KEY)).toBe(oldRaw)
    expect(denied.importGeneration).toBe(0)
  })
  it('blocks a debounced account upload that was already queued before reset',async()=>{
    const storage=memory(), save=new SaveStore(storage), accounts=new Accounts(save,storage,'http://127.0.0.1:1')
    vi.useFakeTimers()
    const fetch=vi.fn()
    vi.stubGlobal('fetch',fetch)
    vi.stubGlobal('window',{setTimeout,clearTimeout})
    try{
      save.onChange=()=>accounts.queuePush()
      save.update({hints:true})
      expect(vi.getTimerCount()).toBe(1)
      expect(save.resetProgress()).toBe(true)
      await vi.advanceTimersByTimeAsync(2500)
      expect(fetch).not.toHaveBeenCalled()
      expect(storage.getItem(ACCOUNT_KEY)).toBe(account)
    }finally{vi.useRealTimers();vi.unstubAllGlobals()}
  })
  it('discards an in-flight pull response and prevents later automatic uploads of the reset run',async()=>{
    const storage=memory(), save=new SaveStore(storage), accounts=new Accounts(save,storage,'http://127.0.0.1:1')
    let respond!: (response:Response)=>void
    const fetch=vi.fn(()=>new Promise<Response>(resolve=>{respond=resolve}))
    vi.stubGlobal('fetch',fetch)
    try{
      const pending=accounts.pull()
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(save.resetProgress()).toBe(true)
      respond(new Response(JSON.stringify({save:JSON.stringify({...initial,xp:900}),rev:8})))
      expect(await pending).toBeNull()
      expect(save.data.xp).toBe(0)
      expect(accounts.account?.rev).toBe(7)
      accounts.queuePush()
      expect(await accounts.push()).toBe(false)
      expect(await accounts.pull()).toBeNull()
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(storage.getItem(ACCOUNT_KEY)).toBe(account)
    }finally{vi.unstubAllGlobals()}
  })
})
