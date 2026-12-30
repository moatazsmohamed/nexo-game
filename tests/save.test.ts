import { describe, expect, it } from 'vitest'
import { defaultSave, insertScore, LEADERBOARD_SIZE, parseSave, progressScore, SAVE_KEY, SaveStore } from '../src/engine/save'

describe('save', () => {
  it('falls back to defaults for missing, corrupt or foreign data', () => {
    expect(parseSave(null)).toEqual(defaultSave())
    expect(parseSave('{nope')).toEqual(defaultSave())
    expect(parseSave('[]')).toEqual(defaultSave())
    expect(parseSave(JSON.stringify({ version: 1, musicVolume: 0.1 }))).toEqual(defaultSave())
  })

  it('clamps and validates fields', () => {
    const s = parseSave(JSON.stringify({ version: 2, musicVolume: 5, sfxVolume: -1, quality: 'ultra', sensitivity: 9, theme: 'disco', hero: 'x', fontScale: 4, playerName: '  a very long player name here ', xp: -4 }))
    expect(s.musicVolume).toBe(1)
    expect(s.sfxVolume).toBe(0)
    expect(s.quality).toBe('high')
    expect(s.sensitivity).toBe(1)
    expect(s.theme).toBe('story')
    expect(s.hero).toBe('boy')
    expect(s.fontScale).toBe(1)
    expect(s.xp).toBe(0)
    expect(s.playerName).toBe('a very long play')
  })

  it('migrates missing or invalid companions without losing progress', () => {
    const old = parseSave(JSON.stringify({ version: 2, xp: 240, companion: 'not-an-owl', islands: { paper: { done: true } } }))
    expect(old.companion).toBe('rafeeq')
    expect(old.xp).toBe(240)
    expect(old.islands.paper.done).toBe(true)

    const selected = parseSave(JSON.stringify({ version: 2, xp: 240, companion: 'bahri' }))
    expect(selected.companion).toBe('bahri')
  })

  it('parses island progress defensively', () => {
    const s = parseSave(JSON.stringify({ version: 2, islands: { mail: { shields: [0, 0, 1, -1, 'x'], letters: [2], decisions: ['mail-1'], quizBest: 4, done: true }, bad: 7 } }))
    expect(s.islands.mail).toEqual({ shields: [0, 1], letters: [2], decisions: ['mail-1'], quizBest: 4, done: true })
    expect(s.islands.bad).toEqual({ shields: [], letters: [], decisions: [], quizBest: -1, done: false })
  })

  it('keeps a bounded, ordered leaderboard', () => {
    let board = [] as ReturnType<typeof defaultSave>['leaderboard']
    for (let i = 0; i < LEADERBOARD_SIZE + 3; i += 1) board = insertScore(board, { name: `p${i}`, score: i * 10, seconds: 60, at: i }).board
    expect(board).toHaveLength(LEADERBOARD_SIZE)
    expect(board[0].score).toBe((LEADERBOARD_SIZE + 2) * 10)
    expect(insertScore(board, { name: 'low', score: 0, seconds: 1, at: 1 }).rank).toBe(-1)
  })

  it('persists, resets progress but keeps settings, and survives storage errors', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    const store = new SaveStore(storage)
    store.update({ musicVolume: 0.3, theme: 'neon', companion: 'handasa', xp: 500, playerName: 'صقر' })
    expect(JSON.parse(mem.get(SAVE_KEY)!).musicVolume).toBe(0.3)
    expect(new SaveStore(storage).data.theme).toBe('neon')
    store.resetProgress()
    expect(store.data.xp).toBe(0)
    expect(store.data.playerName).toBe('')
    expect(store.data.theme).toBe('neon')
    expect(store.data.musicVolume).toBe(0.3)
    expect(store.data.companion).toBe('handasa')
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('quota') } }
    const b = new SaveStore(broken)
    expect(() => b.update({ muted: true })).not.toThrow()
    expect(b.data.muted).toBe(true)
  })

  it('ranks saves by how far the player got, so the cloud never overwrites a further one', () => {
    const fresh = defaultSave()
    const played = { ...defaultSave(), xp: 120, started: true }
    const finished = {
      ...played,
      xp: 400,
      islands: { paper: { shields: [1], letters: [2], decisions: ['d1'], quizBest: 3, done: true } },
    }
    expect(progressScore(fresh)).toBe(0)
    expect(progressScore(played)).toBeGreaterThan(progressScore(fresh))
    expect(progressScore(finished)).toBeGreaterThan(progressScore(played))
    // A save that only changed a setting is not "further along" than real progress.
    expect(progressScore({ ...fresh, musicVolume: 0.1, locale: 'en' })).toBe(0)
  })

  it('keeps the local buddy when restoring cloud progress from before companions existed', () => {
    let raw: string | null = null
    const store = new SaveStore({getItem:()=>raw,setItem:(_key,value)=>{raw=value}})
    store.update({ companion: 'robot' })
    store.replace(parseSave(JSON.stringify({ version: 2, xp: 900, started: true })))
    expect(store.data.companion).toBe('robot')
    expect(store.data.xp).toBe(900)
  })
})
