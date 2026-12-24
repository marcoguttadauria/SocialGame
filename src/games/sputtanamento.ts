import type { Game, Player, QuestionView, Outcome, Choice, CommitChoice } from './round.ts'

export const sputtanamento: Game = {
  title: 'Sputtanamento',
  create(cfg, players, deck) {
    const rules = cfg.games.sputtanamento
    const { questionsCount: count, allowSelfVoteMaxPlayersThreshold } = rules
    const quizzes = Math.round(count * rules.mixRatioQuizVsPoll)
    const scoring = cfg.globalScoring
    const streaks = new Map<string, number>()
    const answers = new Map<string, string>()
    let index = 0
    let question: Pick<QuestionView, 'id' | 'kind' | 'prompt' | 'options' | 'noSelf'>
    let eligible: Player[]
    let correct: string | undefined
    let result: QuestionView['result']

    function next() {
      if (index >= count) return false
      answers.clear()
      result = undefined
      // Durante la finestra di rientro si mantiene il diritto di rispondere.
      // La lista dei candidati del sondaggio resta fissa per tutta la domanda.
      eligible = players.filter((p) => !p.expired)
      // Distribuisce i quiz lungo il round, partendo con un quiz a parità di quote.
      const quiz = Math.round(((index + 1) * quizzes) / count) > Math.round((index * quizzes) / count)
      index++
      const id = deck.randomness.uuid()
      if (quiz) {
        const card = deck.quiz()
        correct = String(card.correctIndex)
        const options = card.options.map((label, i) => ({ id: String(i), label }))
        question = { id, kind: 'quiz', prompt: card.q, options, noSelf: false }
      } else {
        correct = undefined
        const options: Choice[] = eligible
          .filter((p) => p.offlineSince === null)
          .map((p) => ({ id: p.id, label: p.name }))
        const noSelf = options.length <= allowSelfVoteMaxPlayersThreshold
        question = { id, kind: 'poll', prompt: deck.poll(), options, noSelf }
        if (noSelf && options.length < 2) eligible = []
      }
      return true
    }

    function canAnswer(id?: string) {
      return !!id && !result && !answers.has(id) && eligible.some((p) => p.id === id)
    }

    function answer(id: string, choice: string, commit: CommitChoice = (apply) => apply()) {
      if (
        !canAnswer(id) ||
        !question.options.some((o) => o.id === choice) ||
        (question.noSelf && choice === id)
      )
        throw new Error('Scelta non valida.')
      commit(() => answers.set(id, choice))
    }

    function reveal() {
      if (result) return
      const totals: Record<string, number> = Object.fromEntries(question.options.map((o) => [o.id, 0]))
      for (const choice of answers.values()) totals[choice]++
      const high = Math.max(0, ...Object.values(totals))
      const winners =
        correct !== undefined
          ? [correct]
          : Object.keys(totals).filter((id) => high > 0 && totals[id] === high)
      // Map mantiene l'ordine di ricezione sul server, anche nello stesso millisecondo.
      const first = correct === undefined ? undefined : [...answers].find(([, v]) => v === correct)?.[0]
      const outcomes: Record<string, Outcome> = {}
      for (const player of eligible) {
        const { id } = player
        const choice = answers.get(id)
        const afk = choice === undefined
        const won = !afk && winners.includes(choice)
        const fast = id === first
        let streak = false
        let delta = afk ? scoring.afkPenaltyPoints : 0
        if (question.kind === 'quiz') {
          const run = won ? (streaks.get(id) ?? 0) + 1 : 0
          streaks.set(id, run)
          streak = run === scoring.streakTarget
          if (won) delta += rules.quizCorrectPoints
          if (fast) delta += scoring.speedBonusPoints
          if (streak) delta += scoring.streakBonusPoints
          if (streak) player.titles.push('Serie di fuoco')
        } else {
          if (won) delta += rules.pollMajorityMatchPoints
          if (winners.includes(id)) player.titles.push('Eletto · ' + index)
        }
        delta = Math.round(delta / 10) * 10
        player.points += delta
        outcomes[id] = { delta, afk, fast, streak }
      }
      result = {
        winners,
        totals,
        outcomes,
        forfeit: question.kind === 'poll' && cfg.meta.drinkingModeEnabled,
      }
    }

    return {
      duration: rules.answerTimeSec,
      next,
      answer,
      reveal,
      remove(id) {
        eligible = eligible.filter(p => p.id !== id)
        answers.delete(id)
        if (question.kind === 'poll') {
          question.options = question.options.filter(o => o.id !== id)
          for (const [voter, target] of answers) if (target === id) answers.delete(voter)
        }
      },
      complete: () => eligible.length > 0 && answers.size === eligible.length,
      view: (id) => ({
        ...question,
        index,
        count,
        received: answers.size,
        expected: eligible.length,
        selected: id ? answers.get(id) : undefined,
        canRevise: true,
        canAnswer: canAnswer(id),
        result,
      }),
    }
  },
}
