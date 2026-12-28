import type { IslandProgress, SaveData } from '../engine/save'
import { ISLANDS, LETTERS_PER_ISLAND } from './content'
import { islandComplete, islandUnlocked } from './rules'

/** Read-only guidance mirrors existing rules, including completed legacy saves. */
export function nextIsland(save: Pick<SaveData,'islands'>): number {
  return ISLANDS.findIndex((s, i)=>islandUnlocked(i,save) && !save.islands[s.id]?.done)
}
export function missingPrerequisite(index: number, save: Pick<SaveData,'islands'>): number {
  if (index < 0 || index >= ISLANDS.length || !Number.isInteger(index)) return -1
  return ISLANDS.slice(0,index).findIndex(s=>!save.islands[s.id]?.done)
}
export function starRequirements(p: IslandProgress, decisions: number, quizLength: number) {
  const complete = islandComplete(p,decisions)
  return {
    complete, perfect: complete && p.quizBest >= quizLength, letters: complete && p.letters.length >= LETTERS_PER_ISLAND,
    remainingDecisions: p.done ? 0 : Math.max(0,decisions-p.decisions.length),
    quizTaken: p.done || p.quizBest >= 0,
    remainingQuiz: Math.max(0,quizLength-Math.max(0,p.quizBest)),
    remainingLetters: Math.max(0,LETTERS_PER_ISLAND-p.letters.length),
  }
}

/** Review only content previously completed; new decisions in legacy saves remain unearned. */
export function reviewAvailability(p: IslandProgress, ids: readonly string[], quizLength: number) {
  const decisions = ids.flatMap((id,index)=>p.decisions.includes(id)?[index]:[])
  return { decisions, quiz: p.done && p.quizBest >= 0 && quizLength > 0 }
}
