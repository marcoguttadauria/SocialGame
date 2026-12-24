import { triviaCards, triviaCategories, triviaQuestionCount } from '../trivia-cards.ts'
import type { CommitChoice, Game, Player, QuestionView } from './round.ts'

export const trivia: Game = {
  title: 'Trivia',
  create(cfg, players, deck) {
    const rules = cfg.games.trivia
    const scoring = cfg.globalScoring
    const pool = triviaCards(rules)
    const answers = new Map<string, string>()
    let index = 0
    let eligible: Player[]
    let question: QuestionView
    let correct: string
    let explanation: string
    let result: QuestionView['result']

    function next() {
      if (index >= triviaQuestionCount) return false
      const { randomness } = deck
      const [card] = pool.splice(randomness.integer(pool.length), 1)
      const choices = card.options.map((label, originalIndex) => ({ label, originalIndex }))
      const options = card.options.map((_, i) => {
        const [choice] = choices.splice(randomness.integer(choices.length), 1)
        const id = String(i)
        if (choice.originalIndex === card.correctIndex) correct = id
        return { id, label: choice.label }
      })
      explanation = card.explanation
      eligible = players.filter((player) => !player.expired)
      answers.clear()
      result = undefined
      question = {
        id: randomness.uuid(),
        kind: 'quiz',
        prompt: card.q,
        category: triviaCategories[card.category as keyof typeof triviaCategories],
        options,
        index: ++index,
        count: triviaQuestionCount,
        received: 0,
        expected: eligible.length,
        noSelf: false,
        canAnswer: false,
        canRevise: true,
      }
      return true
    }

    function canAnswer(id?: string) {
      return !!id && !result && !answers.has(id) && eligible.some((player) => player.id === id)
    }

    function answer(id: string, choice: string, commit: CommitChoice = (apply) => apply()) {
      if (!canAnswer(id) || !question.options.some((option) => option.id === choice))
        throw new Error('Scelta non valida.')
      commit(() => answers.set(id, choice))
    }

    function reveal() {
      if (result) return
      const totals: Record<string, number> = Object.fromEntries(
        question.options.map(({ id }) => [id, 0]),
      )
      for (const choice of answers.values()) totals[choice]++
      const first = [...answers].find(([, choice]) => choice === correct)?.[0]
      const outcomes = Object.fromEntries(
        eligible.map((player) => {
          const choice = answers.get(player.id)
          const afk = choice === undefined
          const fast = player.id === first
          const points = afk ? scoring.afkPenaltyPoints : choice === correct ? rules.correctPoints : 0
          const delta = Math.round((points + (fast ? scoring.speedBonusPoints : 0)) / 10) * 10
          player.points += delta
          return [player.id, { delta, afk, fast, streak: false }]
        }),
      )
      result = { winners: [correct], totals, outcomes, forfeit: false }
    }

    return {
      duration: rules.answerTimeSec,
      next,
      answer,
      reveal,
      remove(id) {
        eligible = eligible.filter(p => p.id !== id)
        answers.delete(id)
      },
      complete: () => eligible.length > 0 && answers.size === eligible.length,
      view: (id) => ({
        ...question,
        received: answers.size,
        expected: eligible.length,
        selected: id ? answers.get(id) : undefined,
        canAnswer: canAnswer(id),
        detail: result ? explanation : undefined,
        result,
      }),
    }
  },
}
