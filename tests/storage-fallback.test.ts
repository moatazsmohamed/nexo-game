import { describe, expect, it, vi } from 'vitest'
import { defaultSave, SaveStore, SAVE_KEY } from '../src/engine/save'
import { Accounts, ACCOUNT_KEY } from '../src/engine/accounts'
import { exportPortableSave, parsePortableSave } from '../src/engine/portable-save'

describe('synthetic unavailable browser storage', () => {
  it('retains in-memory progress on quota failure, preserves old bytes, pauses sync and allows later save', async () => {
    const original = JSON.stringify({...defaultSave(),xp:50})
    const values = new Map([[SAVE_KEY, original],[ACCOUNT_KEY, JSON.stringify({nickname:'Synthetic', token:'x'.repeat(64),code:'AAAA-BBBB',rev:1})]])
    let quota = true
    const storage = {
      getItem:(key:string)=>values.get(key)??null,
      setItem:(key:string,value:string)=>{ if(quota) throw new DOMException('fixture quota','QuotaExceededError'); values.set(key,value) },
      removeItem:(key:string)=>{values.delete(key)}
    }
    const save = new SaveStore(storage)
    const accounts = new Accounts(save,storage,'http://127.0.0.1:1')
    const fetcher=vi.fn()
    vi.stubGlobal('fetch',fetcher)
    try {
      save.update({xp:75})
      expect(save.data.xp).toBe(75)
      expect(save.localPersistenceUnavailable).toBe(true)
      expect(values.get(SAVE_KEY)).toBe(original)
      expect(parsePortableSave(exportPortableSave(save.data)!)?.xp).toBe(75)
      expect(await accounts.pull()).toBeNull()
      expect(await accounts.push()).toBe(false)
      accounts.queuePush()
      expect(fetcher).not.toHaveBeenCalled()
      quota=false
      save.update({muted:true})
      expect(save.localPersistenceUnavailable).toBe(false)
      expect(new SaveStore(storage).data.xp).toBe(75)
    } finally { vi.unstubAllGlobals() }
  })
  it('does not overwrite an original that was hidden by a failed initial read', () => {
    const original=JSON.stringify({...defaultSave(),xp:555})
    let denied=true, raw=original
    const store=new SaveStore({getItem:()=>{if(denied)throw new DOMException('fixture denied','SecurityError');return raw},setItem:(_k,v)=>{raw=v}})
    expect(store.localPersistenceUnavailable).toBe(true)
    expect(store.cloudRecoveryBlocked).toBe(true)
    store.update({xp:100})
    denied=false
    store.update({xp:150})
    expect(raw).toBe(original)
    expect(store.data.xp).toBe(150)
    expect(store.importCheckpoint()).toBeNull()
    expect(store.cloudRecoveryBlocked).toBe(true)
  })
  it('handles browser getter throwing without constructing an account or failing gameplay', async () => {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('fixture disabled','SecurityError')}})
    try {
      const save=new SaveStore()
      const account=new Accounts(save,undefined,'http://127.0.0.1:1')
      expect(account.connected).toBe(false)
      save.update({xp:30})
      expect(save.data.xp).toBe(30)
      expect(save.localPersistenceUnavailable).toBe(true)
      expect(await account.create('Synthetic')).toEqual({ok:false,error:'recovery'})
      expect(await account.signIn('AAAA-BBBB')).toEqual({ok:false,error:'recovery'})
    } finally {
      if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor)
      else Reflect.deleteProperty(globalThis,'localStorage')
    }
  })
})
