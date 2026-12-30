import { describe, expect, it } from 'vitest'
import { DEFAULT_KEYS, changeBinding, parseBindings, keyLabel } from '../src/engine/key-bindings'
import { defaultSave, parseSave, SaveStore, SAVE_KEY } from '../src/engine/save'

describe('accessible keyboard preferences', () => {
  it('validates partial old saves, unique safe bindings, and labels', () => {
    expect(parseBindings(undefined)).toEqual(DEFAULT_KEYS)
    expect(parseBindings({ up: 'KeyT' })).toEqual({ ...DEFAULT_KEYS, up: 'KeyT' })
    for (const bad of ['KeyS', 'Escape', 'ArrowUp', 'KeyP', 'KeyJ', '<img>', 42]) expect(parseBindings({ up: bad })).toEqual(DEFAULT_KEYS)
    expect(changeBinding(DEFAULT_KEYS, 'up', 'KeyS')).toBeNull()
    expect(changeBinding(DEFAULT_KEYS, 'jump', 'KeyQ')).toEqual({ ...DEFAULT_KEYS, jump:'KeyQ' })
    expect(keyLabel('KeyQ')).toBe('Q')
    expect(parseSave(JSON.stringify({ version:2, xp:120 })).keyboardBindings).toEqual(DEFAULT_KEYS)
  })
  it('persists and preserves accessibility preferences across reload, progress reset and cloud restore', () => {
    const mem = new Map<string,string>()
    const store = new SaveStore({getItem:k=>mem.get(k)??null,setItem:(k,v)=>void mem.set(k,v)})
    const remap = { ...DEFAULT_KEYS, jump:'KeyQ' }
    store.update({keyboardBindings:remap,untimedQuiz:true,xp:80})
    expect(parseSave(mem.get(SAVE_KEY)!).keyboardBindings).toEqual(remap)
    expect(parseSave(mem.get(SAVE_KEY)!).untimedQuiz).toBe(true)
    store.resetProgress(); expect(store.data.keyboardBindings).toEqual(remap); expect(store.data.untimedQuiz).toBe(true); expect(store.data.xp).toBe(0)
    store.replace({...defaultSave(),xp:900}); expect(store.data.xp).toBe(0) // held reset refuses automatic replacement
    expect(store.resolveCloudRecovery({...defaultSave(),keyboardBindings:remap,untimedQuiz:true,xp:900})).toBe(true)
    expect(store.data.keyboardBindings).toEqual(remap); expect(store.data.untimedQuiz).toBe(true); expect(store.data.xp).toBe(900)
  })
})
