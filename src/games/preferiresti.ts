import type { CommitChoice, Game, Player, QuestionView, Outcome } from './round.ts'

export const preferiresti: Game = {
  title: 'Preferiresti',
  create(cfg, players, deck) {
    const r = cfg.games.preferiresti
    const score = cfg.globalScoring
    const count = r.questionsCount
    const caviaCount = Math.round(count * r.caviaQuestionsRatio)
    let index = 0
    let stage: 'vote' | 'speechA' | 'speechB' | 'revote' = 'vote'
    let cavia = false
    let target: Player | undefined
    let targetPool: Player[] = []
    let eligible: Player[] = []
    let defenders: Player[] = []
    let initial = new Map<string, { choice: string; allIn: boolean }>()
    let answers = new Map<string, { choice: string; allIn: boolean }>()
    let question: QuestionView
    let result: QuestionView['result']
    let debate = false

    function next(): boolean {
      result = undefined
      if (stage === 'vote' && debate) stage = 'speechA'
      else if (stage === 'speechA') stage = 'speechB'
      else if (stage === 'speechB') stage = 'revote'
      else {
        if (index >= count) return false
        stage = 'vote'
        debate = false
        defenders = []
        cavia = Math.round(((index + 1) * caviaCount) / count) > Math.round((index * caviaCount) / count)
        index++
        eligible = players.filter((p) => !p.expired)
        if (cavia) {
          targetPool = targetPool.filter((p) => eligible.includes(p))
          if (!targetPool.length) targetPool = [...eligible]
          target = targetPool.splice(Math.floor(deck.randomness.fraction() * targetPool.length), 1)[0]
        } else target = undefined
        const card = deck.dilemma()
        question = {
          id: '',
          kind: 'prefer_vote',
          prompt: 'Preferiresti…',
          options: [
            { id: 'a', label: card.a },
            { id: 'b', label: card.b },
          ],
          index,
          count,
          received: 0,
          expected: 0,
          noSelf: false,
          canAnswer: false,
        }
      }
      answers = new Map()
      question = {
        ...question,
        id: deck.randomness.uuid(),
        kind: stage.startsWith('speech') ? 'prefer_speech' : 'prefer_vote',
      }
      return true
    }
    function voters() {
      return stage === 'revote' ? eligible.filter((p) => !defenders.includes(p)) : eligible
    }
    function canAnswer(id?: string) {
      return (
        !!id &&
        !result &&
        !stage.startsWith('speech') &&
        voters().some((p) => p.id === id) &&
        !answers.has(id)
      )
    }
    function answer(id: string, value: string, commit: CommitChoice = (apply) => apply()) {
      const [choice, wager, extra] = value.split(':')
      if (
        !canAnswer(id) ||
        !['a', 'b'].includes(choice) ||
        extra !== undefined ||
        (wager !== undefined && (wager !== 'allin' || !r.allInEnabled || (cavia && id === target?.id)))
      )
        throw new Error('Scelta non valida.')
      commit(() => answers.set(id, { choice, allIn: wager === 'allin' }))
    }
    function reveal() {
      if (result) return
      const totals: Record<string, number> = { a: 0, b: 0 }
      for (const v of answers.values()) totals[v.choice]++
      const outcomes: Record<string, Outcome> = {}
      const award = (p: Player, delta: number, afk = false, fast = false) => {
        delta = Math.round(delta / 10) * 10
        p.points += delta
        outcomes[p.id] = { delta, afk, fast, streak: false }
      }
      const wager = (base: number, bet: boolean, won: boolean) =>
        bet ? (won ? base * r.allInMultiplier : -Math.abs(base)) : won ? base : 0
      let winners: string[] = []
      if (stage.startsWith('speech')) {
        result = { winners, totals, outcomes, forfeit: false }
        return
      }
      if (stage === 'vote' && !cavia && totals.a && totals.b) {
        const valid = totals.a + totals.b
        const maxDiff = valid < r.largeSplitStartsAtPlayers ? valid % 2 : r.largeSplitMaxDiff
        debate = Math.abs(totals.a - totals.b) <= maxDiff
        if (debate) {
          initial = new Map(answers)
          defenders = ['a', 'b'].map((side) => {
            const candidates = eligible.filter((p) => answers.get(p.id)?.choice === side)
            return candidates[Math.floor(deck.randomness.fraction() * candidates.length)]
          })
          for (const p of eligible.filter((p) => !answers.has(p.id)))
            award(p, score.afkPenaltyPoints, true)
          result = { winners, totals, outcomes, forfeit: false }
          return
        }
      }
      if (stage === 'revote') {
        if (totals.a !== totals.b) winners = [totals.a > totals.b ? 'a' : 'b']
        for (const p of eligible) {
          if (defenders.includes(p)) {
            const side = initial.get(p.id)!.choice
            const won = winners.includes(side)
            award(p, winners.length ? wager(r.debateWinnerPoints, initial.get(p.id)!.allIn, won) : 0)
          } else {
            const v = answers.get(p.id)
            award(
              p,
              !v
                ? score.afkPenaltyPoints
                : winners.length
                  ? wager(r.debateWinningSidePoints, v.allIn, winners.includes(v.choice))
                  : 0,
              !v,
            )
          }
        }
      } else if (cavia) {
        const targetVote = target && answers.get(target.id)
        const guesses = [...answers].filter(([id]) => id !== target?.id)
        const correct = targetVote ? guesses.filter(([, v]) => v.choice === targetVote.choice) : []
        const first = correct[0]?.[0]
        if (targetVote) winners = [targetVote.choice]
        for (const p of eligible) {
          const v = answers.get(p.id)
          if (!v) {
            award(p, score.afkPenaltyPoints, true)
            continue
          }
          if (p === target) {
            const ratio = guesses.length ? correct.length / guesses.length : undefined
            const points =
              ratio === undefined
                ? 0
                : ratio === 1
                  ? r.caviaTargetAllGuessedPoints
                  : ratio === 0
                    ? r.caviaTargetNoneGuessedPoints
                    : ratio >= r.caviaTargetSweetSpotMin && ratio <= r.caviaTargetSweetSpotMax
                      ? r.caviaTargetSweetSpotPoints
                      : 0
            award(p, points)
          } else if (!targetVote) award(p, 0)
          else {
            const won = v.choice === targetVote.choice
            award(
              p,
              wager(r.caviaGuesserPoints, v.allIn, won) + (p.id === first ? score.speedBonusPoints : 0),
              false,
              p.id === first,
            )
          }
        }
      } else {
        const valid = totals.a + totals.b
        const unanimous = !totals.a || !totals.b
        const majority = totals.a > totals.b ? 'a' : 'b'
        if (!unanimous) winners = [majority]
        const first = !unanimous ? [...answers].find(([, v]) => v.choice === majority)?.[0] : undefined
        for (const p of eligible) {
          const v = answers.get(p.id)
          if (!v) {
            award(p, score.afkPenaltyPoints, true)
            continue
          }
          if (unanimous) {
            award(p, 0)
            continue
          }
          const n = totals[v.choice]
          const won =
            v.choice === majority ||
            (n >= 2 && n / valid <= r.braveMinorityMaxRatio) ||
            (n === 1 && r.uniqueDissidentMode === 'reward')
          const base =
            v.choice === majority
              ? r.majorityPoints
              : n === 1
                ? Math.abs(r.uniqueDissidentPoints)
                : r.braveMinorityPoints
          const penalty =
            n === 1 && v.choice !== majority && r.uniqueDissidentMode === 'punish'
              ? r.uniqueDissidentPoints
              : 0
          award(
            p,
            penalty || wager(base, v.allIn, won) + (p.id === first ? score.speedBonusPoints : 0),
            false,
            p.id === first,
          )
        }
      }
      result = { winners, totals, outcomes, forfeit: false }
    }
    return {
      get duration() {
        return stage.startsWith('speech')
          ? r.debateSpeechPerPlayerSec
          : stage === 'revote'
            ? r.debateRevoteTimeSec
            : cavia
              ? r.caviaVoteTimeSec
              : r.standardVoteTimeSec
      },
      next,
      answer,
      reveal,
      remove(id) {
        if (canAnswer(id)) eligible = eligible.filter(p => p.id !== id)
      },
      complete: () =>
        !stage.startsWith('speech') && voters().length > 0 && answers.size === voters().length,
      view: (id) => ({
        ...question,
        actorId: stage === 'speechA' ? defenders[0].id : stage === 'speechB' ? defenders[1].id
          : stage === 'vote' && cavia ? target?.id : undefined,
        stage: stage === 'vote' && cavia ? 'cavia' : stage,
        detail:
          stage === 'speechA' || stage === 'speechB'
            ? `Arringa: ${defenders[stage === 'speechA' ? 0 : 1].name} difende l’opzione ${stage === 'speechA' ? 'A' : 'B'}.`
            : stage === 'revote'
              ? 'Rivoto: i difensori ascoltano, gli altri scelgono.'
              : cavia
                ? `La cavia è ${target?.name ?? 'assente'}: indovina la sua scelta.`
                : 'Scegli la tua opzione.',
        allIn: r.allInEnabled && !(cavia && id === target?.id),
        received: answers.size,
        expected: stage.startsWith('speech') ? 0 : voters().length,
        selected: id ? answers.get(id)?.choice : undefined,
        canAnswer: canAnswer(id),
        canRevise: !stage.startsWith('speech'),
        result,
      }),
    }
  },
}
