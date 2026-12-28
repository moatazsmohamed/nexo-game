import { describe, expect, it } from 'vitest'
import { quizReview } from '../src/game/quiz-review'
import * as AR from '../src/game/content.ar'
import * as EN from '../src/game/content.en'
import ar from '../src/i18n/ar.json'
import en from '../src/i18n/en.json'

describe('quiz learning review', () => {
  it.each([AR, EN])('reviews every wrong option but never correct answers', ({ ISLANDS }) => {
    for (const island of ISLANDS) island.quiz.forEach((q, i) => {
      const right = q.options.find(o => o.correct)!
      for (const chosen of q.options) {
        const review = quizReview(q, chosen, i + 1)
        if (chosen.correct) expect(review).toBeNull()
        else expect(review).toEqual({ number: i + 1, question: q.q, chosen: chosen.text, feedback: chosen.feedback, correct: right.text, lesson: right.feedback })
      }
    })
  })
  it('does not review unknown options or malformed question data', () => {
    const q = EN.ISLANDS[0].quiz[0]
    expect(quizReview(q, { ...q.options.find(o => !o.correct)! }, 1)).toBeNull()
    expect(quizReview({ ...q, options: [] }, q.options[0], 1)).toBeNull()
  })
  it('provides translated review labels with the same placeholders', () => {
    for (const key of ['quiz.review.title', 'quiz.review.intro', 'quiz.review.chosen', 'quiz.review.correct'] as const) {
      expect(ar[key]).toBeTruthy()
      expect(en[key]).toBeTruthy()
      expect(ar[key].includes('{answer}')).toBe(en[key].includes('{answer}'))
    }
  })
})
