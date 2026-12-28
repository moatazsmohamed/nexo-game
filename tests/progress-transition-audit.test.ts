import { describe, expect, it, vi } from 'vitest'
import { defaultSave, emptyIsland, parseSave, SAVE_KEY, SaveStore } from '../src/engine/save'
import { BONUS_XP, CHALLENGE, ISLANDS, XP } from '../src/game/content'
import { Progress, type ProgressEvent } from '../src/game/progress'
import { ACTIVITIES } from '../src/game/activities'
import { quizPoints } from '../src/game/rules'
import { Ui } from '../src/ui/ui'

function fixture() {
  const memory = new Map<string,string>()
  const storage = {getItem:(k:string)=>memory.get(k)??null, setItem:(k:string,v:string)=>void memory.set(k,v)}
  let save=new SaveStore(storage)
  save.update({ ...defaultSave(), playerName:'Test', started:true })
  let progress=new Progress(save)
  const reload=()=>{save=new SaveStore(storage); progress=new Progress(save); return progress}
  return { get progress(){return progress}, reload, get raw(){return memory.get(SAVE_KEY)!} }
}

describe('campaign save and reward audit', () => {
  it('saves every island, earns pickup/island/decision rewards only once across reloads, and preserves all unlocks and stars', () => {
    const f=fixture()
    for (let i=0;i<ISLANDS.length;i++){
      let p=f.progress
      expect(p.unlocked(i)).toBe(true)
      if(i+1<ISLANDS.length) expect(p.unlocked(i+1)).toBe(false)
      const before=p.xp
      const events:ProgressEvent[]=[]
      p.on(e=>events.push(e))
      p.collect('shield',i,0);p.collect('letter',i,0)
      p.decide(i,ISLANDS[i].decisions[0].id,false)
      expect(p.island(i).decisions).toHaveLength(0)
      for(const decision of ISLANDS[i].decisions) p.decide(i,decision.id,true)
      expect(p.island(i).done).toBe(false)
      p.finishQuiz(i,0)
      expect(p.xp-before).toBe(XP.shield+XP.letter+ISLANDS[i].decisions.length*XP.decisionCorrect+XP.island)
      expect(events.filter(e=>e.type==='island')).toHaveLength(1)
      p=f.reload()
      const stable=p.xp
      p.collect('shield',i,0);p.collect('letter',i,0)
      p.decide(i,ISLANDS[i].decisions[0].id,true)
      p.finishQuiz(i,ISLANDS[i].quiz.length)
      p.finishQuiz(i,0)
      expect(p.xp).toBe(stable)
      expect(p.island(i)).toMatchObject({ done:true, quizBest:ISLANDS[i].quiz.length, shields:[0],letters:[0] })
      expect(parseSave(f.raw)).toEqual(p.save.data)
    }
    expect(f.progress.bossOpen).toBe(true)
    const prev=f.progress.xp
    f.progress.bossDefeated()
    expect(f.progress.xp-prev).toBe(XP.boss)
    expect(f.progress.save.data.leaderboard).toHaveLength(1)
    const p=f.reload()
    p.bossDefeated();p.recordHero()
    expect(p.xp-prev).toBe(XP.boss)
    expect(p.save.data.leaderboard).toHaveLength(1)
    expect(new Set(p.save.data.badges).size).toBe(p.save.data.badges.length)
  })
  it('keeps genuine scored replays repeatable, including original timed challenge and best retention',()=>{
    const f=fixture()
    let p=f.progress
    const count=CHALLENGE.length
    p.challengeFinished(count-1)
    expect(p.xp).toBe((count-1)*XP.shield)
    expect(p.save.data.challengeBest).toBe(count-1)
    expect(p.save.data.badges).toContain('challenge-ace')
    p=f.reload();p.challengeFinished(1)
    expect(p.xp).toBe(count*XP.shield)
    expect(p.save.data.challengeBest).toBe(count-1)
    expect(p.save.data.badges.filter(id=>id==='challenge-ace')).toHaveLength(1)
    const amount=quizPoints(true,0).xp
    p.answer(true,0);p.addXp(amount,'quiz')
    p.answer(false,0)
    expect(p.save.data.answered).toBe(2)
    expect(p.save.data.correct).toBe(1)
    expect(p.xp).toBe(count*XP.shield+amount)
  })
  it('keeps bonus XP one-time per island across reload and hub activities completion-only', ()=>{
    const f=fixture()
    const field = { textContent: '' }
    const feedback = {innerHTML:'', querySelector:()=>field}
    const ui=Object.assign(Object.create(Ui.prototype), {
      flow:null, save:f.progress.save, progress:f.progress, root:{querySelector:()=>null},
      audio:{play:()=>{}}, q:()=>feedback, t:(key:string)=>key,
      i18n:{n:(n:number)=>String(n)}, renderOptions:()=>{},speak:()=>{},
      renderFlow:()=>{},toast:()=>{}
    }) as any
    vi.stubGlobal('requestAnimationFrame',()=>0)
    try {
      for(let i=0;i<ISLANDS.length;i++){
        const bonus=ISLANDS[i].bonus.options
        const initial=f.progress.xp
        ui.flow={kind:'bonus',island:i,opts:bonus,answered:false,ok:false}
        ui.pick(bonus.findIndex(o=>!o.correct))
        expect(f.progress.xp).toBe(initial)
        ui.flow.answered=false
        ui.pick(bonus.findIndex(o=>o.correct))
        ui.pick(bonus.findIndex(o=>o.correct))
        expect(f.progress.xp).toBe(initial+BONUS_XP)
        expect(f.progress.save.data.bonus.filter(id=>id===ISLANDS[i].id)).toHaveLength(1)
        const p=f.reload(); ui.progress=p;ui.save=p.save;ui.flow.answered=false
        ui.pick(bonus.findIndex(o=>o.correct))
        expect(p.xp).toBe(initial+BONUS_XP)
      }
      const p=f.progress, before=p.xp
      for(const a of ACTIVITIES){
        const ending=a.id==='lantern'?'check':'end'
        ui.flow={kind:'activity',id:a.id,node:'start'}
        ui.activityStep(`${a.id}:${ending}`)
        ui.activityStep(`${a.id}:${ending}`)
        expect(p.save.data.activities.filter(id=>id===a.id)).toHaveLength(1)
      }
      expect(p.xp).toBe(before)
      expect(f.reload().save.data.activities).toEqual(ACTIVITIES.map(a=>a.id))
    } finally {vi.unstubAllGlobals()}
  })
  it('preserves compatibility for legacy eight-island boss access and missing new fields',()=>{
    const ids=ISLANDS.slice(0,8).map(x=>x.id)
    const old={version:2,xp:900,bossDone:true,islands:Object.fromEntries(ids.map(id=>[id,{...emptyIsland(),done:true}]))}
    const p=new Progress(new SaveStore({getItem:()=>JSON.stringify(old),setItem:()=>{}}))
    expect(p.bossOpen).toBe(true)
    expect(p.save.data.legacyBossUnlocked).toBe(true)
    expect(p.island(8)).toEqual(emptyIsland())
    p.bossDefeated()
    expect(p.xp).toBe(900)
  })
  it('ignores stale duplicate Next events before an answer and after a wrong campaign decision or boss answer',()=>{
    const next=vi.fn()
    const f=fixture()
    const ui=Object.assign(Object.create(Ui.prototype), {flow:null, progress:f.progress, renderFlow:next}) as any
    for(const kind of ['quiz','challenge','decision','bonus','boss-quiz']){
      ui.flow={kind,answered:false,at:0}
      ui.flowNext()
      expect(ui.flow.at).toBe(0)
    }
    ui.flow={kind:'decision',answered:true,review:false,island:0,order:[0,1],at:0}
    ui.flowNext()
    expect(next).not.toHaveBeenCalled()
    f.progress.decide(0,ISLANDS[0].decisions[0].id,true)
    ui.flowNext()
    expect(ui.flow.at).toBe(1)
    expect(ui.flow.answered).toBe(false)
    ui.flowNext()
    expect(ui.flow.at).toBe(1)
    expect(next).toHaveBeenCalledOnce()
    ui.flow={kind:'boss-quiz',answered:true,ok:false,at:0}
    ui.flowNext()
    expect(next).toHaveBeenCalledOnce()
  })
})
