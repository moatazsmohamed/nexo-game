import { describe, expect, it } from 'vitest'
import { nextIsland, missingPrerequisite, starRequirements, reviewAvailability } from '../src/game/map-guidance'
import { ISLANDS } from '../src/game/content'
import { islandStars } from '../src/game/rules'
const empty = { shields:[], letters:[], decisions:[], quizBest: -1, done:false }
describe('read-only map guidance',()=>{
  it('recommends first unlocked unfinished and names first missing prerequisite',()=>{
    expect(nextIsland({islands:{}})).toBe(0)
    expect(missingPrerequisite(2,{islands:{}})).toBe(0)
    const initials={islands:{[ISLANDS[0].id]:{...empty,done:true}}}
    expect(nextIsland(initials)).toBe(1)
    expect(missingPrerequisite(2,initials)).toBe(1)
    expect(missingPrerequisite(0,initials)).toBe(-1)
    expect(nextIsland({islands:Object.fromEntries(ISLANDS.map(i=>[i.id,{...empty,done:true}]))})).toBe(-1)
  })
  it('offers only completed decision IDs and previously finished quiz for reward-free review',()=>{
    const ids=['a','b','c']
    expect(reviewAvailability(empty,ids,5)).toEqual({decisions:[],quiz:false})
    expect(reviewAvailability({...empty,decisions:['b','legacy','b']},ids,5)).toEqual({decisions:[1],quiz:false})
    expect(reviewAvailability({...empty,done:true,decisions:['a','c'],quizBest:3},ids,5)).toEqual({decisions:[0,2],quiz:true})
    expect(reviewAvailability({...empty,done:true},ids,5).quiz).toBe(false)
  })
  it('mirrors legacy completion and independent star requirements',()=>{
    for(const p of [empty,{...empty,done:true},{...empty,done:true,quizBest:5},{...empty,done:true,quizBest:5,letters:[1,2,3,4,5,6,7,8,9,10]},{...empty,decisions:['a','b'],quizBest:5}]){
      const r=starRequirements(p,2,5)
      expect(Number(r.complete)+Number(r.perfect)+Number(r.letters)).toBe(islandStars(p,2,5))
    }
    expect(starRequirements(empty,2,5)).toMatchObject({remainingDecisions:2,quizTaken:false,remainingQuiz:5})
    expect(starRequirements({...empty,done:true},2,5)).toMatchObject({complete:true,remainingDecisions:0,quizTaken:true})
  })
})
