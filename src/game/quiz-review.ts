import type { Option, Question } from './content'

/** In-memory only: feedback for a missed question, in the active content locale. */
export type QuizReview = {
  number: number
  question: string
  chosen: string
  feedback: string
  correct: string
  lesson: string
}

export function quizReview(question: Question, chosen: Option, number: number): QuizReview | null {
  const correct = question.options.find(option => option.correct)
  if (chosen.correct || !correct || !question.options.includes(chosen)) return null
  return { number, question: question.q, chosen: chosen.text, feedback: chosen.feedback, correct: correct.text, lesson: correct.feedback }
}
