import type { Game, Outcome, QuestionView } from './round.ts'

export const finale: Game = {
  title: 'La Ghigliottina',
  create(cfg, players, deck) {
    const rules = cfg.games.finale
    const sorted = players.filter((p) => !p.expired).sort((a, b) => b.points - a.points)
    const count =
      sorted.length <= rules.allPlayMaxPlayers
        ? sorted.length
        : sorted.length <= rules.top3MaxPlayers
          ? 3
          : rules.finalistCountLarge
    // Tutti i giocatori a pari merito sulla soglia accedono alla finale.
    const finalists = sorted.filter((p) => p.points >= sorted[Math.min(count, sorted.length) - 1].points)
    const ids = new Set(finalists.map((p) => p.id))
    const maxBets = new Map(
      players.map((p) => [p.id, Math.floor(Math.max(0, p.points) * rules.maxBetRatio)]),
    )
    const bets = new Map<string, { amount: number; target?: string; sabotage?: string }>()
    const answers = new Map<string, string>()
    const card = deck.quiz()
    let stage: 'bet' | 'quiz' = 'bet'
    let started = false
    let questionId = ''
    let result: QuestionView['result']
    const participants = () => (stage === 'bet' ? players : finalists)
    const available = (id: string) => finalists.some(p => p.id === id && !p.removed)
    const responded = () => (stage === 'bet' ? bets : answers)
    const canAnswer = (id?: string) =>
      !!id && !result && participants().some((p) => p.id === id && !p.expired) && !responded().has(id)
    return {
      get duration() {
        return stage === 'bet' ? rules.betTimeSec : rules.answerTimeSec
      },
      next() {
        if (!started) started = true
        else if (stage === 'bet') stage = 'quiz'
        else return false
        questionId = deck.randomness.uuid()
        result = undefined
        return true
      },
      answer(id, value, commit = (apply) => apply()) {
        if (!canAnswer(id)) throw new Error('Risposta non valida.')
        if (stage === 'quiz') {
          if (!['0', '1', '2', '3'].includes(value)) throw new Error('Risposta non valida.')
          commit(() => answers.set(id, value))
          return
        }
        let bet: { amount: number; target?: string; sabotage?: string }
        try {
          bet = JSON.parse(value)
        } catch {
          throw new Error('Puntata non valida.')
        }
        if (
          !bet ||
          !Number.isSafeInteger(bet.amount) ||
          bet.amount < 0 ||
          bet.amount > maxBets.get(id)! ||
          (ids.has(id)
            ? bet.target !== undefined || bet.sabotage !== undefined
            : !bet.target || !available(bet.target) || !bet.sabotage || !available(bet.sabotage))
        )
          throw new Error('Puntata non valida.')
        bets.set(id, bet)
      },
      complete: () =>
        participants().filter((p) => !p.expired).length > 0 &&
        participants()
          .filter((p) => !p.expired)
          .every((p) => responded().has(p.id)),
      reveal() {
        if (result) return
        const totals: Record<string, number> = {}
        const outcomes: Record<string, Outcome> = {}
        const winners: string[] = []
        if (stage === 'quiz') {
          const correct = String(card.correctIndex)
          winners.push(correct)
          for (const choice of answers.values()) totals[choice] = (totals[choice] ?? 0) + 1
          for (const p of players) {
            const bet = bets.get(p.id)
            let delta = 0
            let afk = false
            if (ids.has(p.id)) {
              const answer = answers.get(p.id)
              afk = answer === undefined
              const won = answer === correct
              const sabotaged = [...bets.values()].some((b) => b.sabotage === p.id)
              delta = afk
                ? cfg.globalScoring.afkPenaltyPoints
                : won
                  ? Math.round(rules.correctPoints * rules.pointMultiplier * (sabotaged ? 0.5 : 1)) +
                    (bet?.amount ?? 0)
                  : -(bet?.amount ?? 0)
            } else if (bet) {
              const targetAnswer = answers.get(bet.target!)
              // Una puntata su un finalista assente viene restituita.
              delta =
                targetAnswer === undefined ? 0 : targetAnswer === correct ? bet.amount : -bet.amount
            }
            p.points += delta
            outcomes[p.id] = { delta, afk, fast: false, streak: false }
          }
        }
        result = { winners, totals, outcomes, forfeit: false }
      },
      view(id) {
        const isFinalist = !!id && ids.has(id)
        const sabotaged = isFinalist && [...bets.values()].some((b) => b.sabotage === id)
        return {
          id: questionId,
          kind: stage === 'bet' ? 'final_bet' : 'final_quiz',
          prompt: stage === 'bet' ? 'Puntate e sabotaggi' : card.q,
          options:
            stage === 'bet'
              ? finalists.filter(p => !p.removed).map((p) => ({ id: p.id, label: p.name }))
              : card.options.map((label, i) => ({ id: String(i), label })),
          index: stage === 'bet' ? 1 : 2,
          count: 2,
          received: responded().size,
          expected: participants().filter((p) => !p.expired).length,
          selected: id
            ? stage === 'bet'
              ? bets.has(id)
                ? 'inviata'
                : undefined
              : answers.get(id)
            : undefined,
          canAnswer: canAnswer(id),
          canRevise: stage === 'quiz',
          noSelf: false,
          result,
          finalRole: id ? (isFinalist ? 'finalist' : 'spectator') : undefined,
          maxBet: id ? maxBets.get(id) : undefined,
          detail:
            stage === 'bet'
              ? `Finalisti: ${finalists.filter(p => !p.removed).map((p) => p.name).join(', ')}. Le puntate restano segrete fino alla risposta.`
              : isFinalist && sabotaged
                ? 'Sei stato sabotato: il premio base per una risposta corretta è dimezzato.'
                : undefined,
        }
      },
    }
  },
}
