import type { Deck } from '../config.ts'
import type { CommitChoice, Game, Player, QuestionView } from './round.ts'

type Stage = NonNullable<QuestionView['impostore']>['stage']
const labels = {
  clue: 'Indizi',
  discussion: 'Discussione',
  vote: 'Chi è un impostore?',
  extra_clue: 'Indizi supplementari',
  runoff: 'Ballottaggio',
  guess: 'Ultimo tentativo',
}

function normalize(value: string) {
  return value.toLocaleLowerCase('it').normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export const impostore: Game = {
  title: 'L’Impostore',
  create(cfg, players, deck, legacyRules) {
    const rules = cfg.games.impostore
    const seconds: Record<Stage, number> = {
      clue: rules.clueTimeSec,
      discussion: rules.discussionTimeSec,
      vote: rules.voteTimeSec,
      extra_clue: rules.clueTimeSec,
      runoff: rules.voteTimeSec,
      guess: rules.guessTimeSec,
    }
    const order: Player[] = []
    const roles = new Set<string>()
    let votes = new Map<string, string>()
    let speakers: Player[] = []
    let finalists: Player[] = []
    let card: ReturnType<Deck['impostore']>
    let stage: Stage = 'clue'
    let id = ''
    let clueIndex = -1
    let clueGiven = false
    let accused: string | undefined
    let guess: string | undefined
    let totals: Record<string, number> = {}
    let detail = ''
    let result: QuestionView['result']
    const cluePhase = () => stage === 'clue' || stage === 'extra_clue'
    const voting = () => stage === 'vote' || stage === 'runoff'
    const voters = () => order.filter((p) => !finalists.includes(p))

    function deal() {
      const pool = players.filter((p) => p.offlineSince === null && !p.expired)
      if (pool.length < 4) return false
      const impostorCount = Math.floor((pool.length + 1) / 4)
      while (pool.length) order.push(pool.splice(deck.randomness.integer(pool.length), 1)[0])
      const candidates = [...order]
      for (let i = 0; i < impostorCount; i++) {
        const [player] = candidates.splice(deck.randomness.integer(candidates.length), 1)
        roles.add(player.id)
      }
      card = deck.impostore(rules.pack)
      const rounds = legacyRules ? 1 : order.length < 7 ? 3 : 2
      for (let i = 0; i < rounds; i++) speakers.push(...order.slice(i), ...order.slice(0, i))
      return true
    }

    function advanceClue() {
      do {
        clueIndex++
      } while (speakers[clueIndex]?.expired)
      clueGiven = false
      return clueIndex < speakers.length
    }

    function startRunoff() {
      stage = 'runoff'
      votes = new Map()
    }

    function next() {
      if (result) return false
      switch (stage) {
        case 'clue':
          if (clueIndex < 0 && !deal()) return false
          if (!advanceClue()) stage = 'discussion'
          break
        case 'discussion':
          stage = 'vote'
          break
        case 'vote':
          if (finalists.length) {
            stage = 'extra_clue'
            speakers = finalists
            clueIndex = -1
            if (!advanceClue()) startRunoff()
          } else stage = 'guess'
          break
        case 'extra_clue':
          if (!advanceClue()) startRunoff()
          break
        case 'runoff':
          stage = 'guess'
          break
        case 'guess':
          return false
      }
      id = deck.randomness.uuid()
      return true
    }

    function canAnswer(who?: string) {
      if (result || !who || !order.some((p) => p.id === who && !p.expired)) return false
      if (cluePhase()) return who === speakers[clueIndex].id && !clueGiven
      if (voting()) return voters().some((p) => p.id === who) && !votes.has(who)
      if (stage === 'guess') return who === accused && guess === undefined
      return false
    }

    function answer(who: string, value: string, commit: CommitChoice = (apply) => apply()) {
      if (!canAnswer(who)) throw new Error('Azione non disponibile.')
      if (cluePhase()) {
        if (value !== 'clue') throw new Error('Indizio non valido.')
        clueGiven = true
      } else if (voting()) {
        const candidates = stage === 'runoff' ? finalists : order
        if (value === who || !candidates.some((p) => !p.removed && p.id === value)) throw new Error('Voto non valido.')
        commit(() => votes.set(who, value))
      } else {
        if (value.length > 120 || !normalize(value)) throw new Error('Scrivi la parola o la frase che vuoi tentare.')
        guess = value.trim()
      }
    }

    function finish(outcome: 'empty' | 'tie' | 'escaped' | 'guessed' | 'caught') {
      const impostorsWin = outcome === 'tie' || outcome === 'escaped' || outcome === 'guessed'
      const winners = impostorsWin ? [...roles] : outcome === 'caught'
        ? [...votes].filter(([voter, target]) => !roles.has(voter) && target === accused).map(([voter]) => voter)
        : []
      const points = impostorsWin ? rules.impostorPoints : rules.detectivePoints
      const outcomes = Object.fromEntries(order.map((p) => {
        const delta = winners.includes(p.id) ? points : 0
        p.points += delta
        return [p.id, { delta, afk: false, fast: false, streak: false }]
      }))
      detail = {
        empty: 'Nessun voto. Il turno vale zero punti.',
        tie: legacyRules ? 'Parità in testa. La squadra degli impostori vince.'
          : 'Ballottaggio senza verdetto. La squadra degli impostori vince.',
        escaped: 'Il gruppo ha accusato la persona sbagliata. La squadra degli impostori vince.',
        guessed: 'Parola indovinata. La squadra degli impostori vince.',
        caught: 'Impostore smascherato! Guadagna punti chi l’ha votato senza essere un impostore.',
      }[outcome]
      result = { winners, outcomes, totals, forfeit: false }
    }

    function reveal() {
      if (result) return
      if (voting()) {
        totals = Object.fromEntries(order.map((p) => [p.id, 0]))
        for (const target of votes.values()) totals[target]++
        const max = Math.max(...Object.values(totals))
        if (!max) return finish(stage === 'runoff' ? 'tie' : 'empty')
        const leaders = order.filter((p) => totals[p.id] === max)
        if (leaders.length > 1) {
          if (legacyRules || stage === 'runoff') return finish('tie')
          finalists = leaders
          if (finalists.every((p) => p.expired) && voters().every((p) => p.expired)) finish('tie')
          return
        }
        const suspect = leaders[0]
        accused = suspect.id
        if (!roles.has(accused)) return finish('escaped')
        if (suspect.expired) finish('caught')
      } else if (stage === 'extra_clue') {
        if (speakers.slice(clueIndex + 1).every((p) => p.expired) && voters().every((p) => p.expired)) finish('tie')
      } else if (stage === 'guess') {
        const attemptedWord = guess && normalize(guess)
        const correct = attemptedWord && [card.word, ...card.aliases]
          .some((value) => normalize(value) === attemptedWord)
        finish(correct ? 'guessed' : 'caught')
      }
    }

    return {
      get duration() { return seconds[stage] },
      get skipReveal() { return !result },
      completeOnExpiry: true,
      next,
      answer,
      reveal,
      complete() {
        if (cluePhase()) return clueGiven || speakers[clueIndex].expired
        if (voting()) return voters().every((p) => p.expired || votes.has(p.id))
        if (stage === 'guess') return guess !== undefined || order.some((p) => p.id === accused && p.expired)
        return false
      },
      view(who) {
        const participating = order.some((p) => p.id === who)
        const isImpostor = !!who && roles.has(who)
        const votingNow = voting()
        const eligibleVoters = votingNow ? voters() : []
        const candidates = stage === 'runoff' ? finalists : order
        return {
          id,
          kind: 'impostore',
          prompt: result ? 'Risultato' : labels[stage],
          category: card.category,
          options: !result && eligibleVoters.some((p) => p.id === who)
            ? candidates.filter((p) => !p.removed && p.id !== who).map((p) => ({ id: p.id, label: p.name }))
            : [],
          index: stage === 'clue' ? clueIndex % order.length + 1 : stage === 'extra_clue' ? clueIndex + 1 : 1,
          count: stage === 'clue' ? order.length : stage === 'extra_clue' ? speakers.length : 1,
          expected: eligibleVoters.filter((p) => !p.expired || votes.has(p.id)).length,
          received: votingNow ? votes.size : 0,
          selected: who && votingNow ? votes.get(who) : undefined,
          canAnswer: canAnswer(who),
          canRevise: votingNow,
          noSelf: true,
          actorId: cluePhase() ? speakers[clueIndex].id : stage === 'guess' ? accused : undefined,
          secretRole: !result && isImpostor ? 'Impostore' : undefined,
          impostore: {
            stage,
            count: roles.size,
            clueRound: stage === 'clue'
              ? { index: Math.floor(clueIndex / order.length) + 1, count: speakers.length / order.length }
              : undefined,
            finalists: finalists.length ? finalists.map((p) => p.id) : undefined,
            word: result || (participating && !isImpostor) ? card.word : undefined,
            revealedRoles: result ? [...roles] : undefined,
            guess: result ? guess : undefined,
          },
          detail: result ? detail : undefined,
          result,
        }
      },
    }
  },
}
