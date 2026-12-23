import type { Deck } from '../config.ts'
import type { Game, Player, QuestionView, Outcome, Choice } from './round.ts'

type Team = 'A' | 'B'
const teams = ['A', 'B'] as const
const other = (team: Team) => (team === 'A' ? 'B' : 'A')
const criteria = [
  ['Umorismo', 'Vince chi fa ridere di più con battute e ironia.'],
  ['Dialettica', 'Contano la logica, gli esempi e la solidità delle prove.'],
  ['Discorso ispirato', 'Vince chi trascina il pubblico e lo convince.'],
  ['Prontezza', 'Conta solo la velocità di risposta, anche se la tesi non regge.'],
  ['Improvvisazione', 'Il giudice sceglie liberamente cosa premiare.'],
]

export const obiezione: Game = {
  title: 'Obiezione!',
  create(cfg, players, deck) {
    const r = cfg.games.obiezione
    const members: Record<Team, Player[]> = { A: [], B: [] }
    const cards = { A: 0, B: 0 }
    const helps = { A: r.helps, B: r.helps }
    let judge: Player
    let stage: NonNullable<QuestionView['debate']>['stage'] = 'assign'
    let card: ReturnType<Deck['debate']>
    let criterion: string[]
    let id = ''
    let index = 0
    let attacking: Team | undefined
    let helpTeam: Team | undefined
    let speech = 0
    let winner: Team | undefined
    let done = false
    let misses = 0
    let result: QuestionView['result']

    function seatPlayers() {
      const pool = players.filter((p) => !p.expired && p.offlineSince === null)
      if (pool.length < 3) return false
      const assigned = (p: Player) => r.lineup?.[p.id]
      const unassigned = pool.filter((p) => !assigned(p))
      const candidates = unassigned.length ? unassigned : pool
      judge =
        pool.find((p) => assigned(p) === 'judge') ??
        candidates[deck.randomness.integer(candidates.length)]
      const free: Player[] = []
      for (const p of pool) {
        if (p === judge) continue
        const team = assigned(p)
        if (team === 'A' || team === 'B') members[team].push(p)
        else free.push(p)
      }
      while (free.length) {
        const team = members.A.length <= members.B.length ? 'A' : 'B'
        members[team].push(free.splice(deck.randomness.integer(free.length), 1)[0])
      }
      // A departure since setup can leave one of the two sides empty.
      for (const team of teams)
        if (!members[team].length) members[team].push(members[other(team)].pop()!)
      return true
    }

    const teamOf = (player?: string) => teams.find((team) => members[team].some((p) => p.id === player))
    const unavailable = () => judge.expired || teams.some((t) => members[t].every((p) => p.expired))
    const finished = () => cards.A >= r.target || cards.B >= r.target || misses >= 2 || unavailable()
    function next() {
      if (!index && !seatPlayers()) return false
      if (finished()) return false
      if (!index || stage === 'verdict') {
        index++
        card = deck.debate(r.pack)
        criterion = criteria[deck.randomness.integer(criteria.length)]
        stage = 'assign'
        attacking = helpTeam = winner = undefined
        speech = 0
      } else if (stage === 'assign') stage = 'prepare'
      else if (stage === 'prepare') stage = 'speech'
      else if (++speech === 2 * r.exchanges) stage = 'verdict'
      id = deck.randomness.uuid()
      result = undefined
      done = false
      return true
    }

    function actions(player?: string): Choice[] {
      if (!player || result || done) return []
      if (judge.id === player) {
        if (stage === 'assign')
          return teams.map((id) => ({ id, label: `Attacca ${id} · Difende ${other(id)}` }))
        if (stage === 'verdict')
          return teams.map((id) => ({
            id,
            label: `Squadra ${id} · ${attacking === id ? 'Attacco' : 'Difesa'}`,
          }))
        return [{ id: 'next', label: stage === 'prepare' ? 'Via al dibattito' : 'Chiudi intervento' }]
      }
      const team = teamOf(player)
      if (stage === 'prepare' && team && !helpTeam && helps[team])
        return [
          {
            id: 'help',
            label: `Chiedi aiuto · ${helps[team]} ${helps[team] === 1 ? 'rimasto' : 'rimasti'}`,
          },
        ]
      return []
    }

    function reveal() {
      if (result) return
      if (stage === 'assign') attacking ??= index % 2 ? 'A' : 'B'
      if (stage !== 'verdict' && !unavailable()) return
      const outcomes: Record<string, Outcome> = {}
      if (unavailable()) winner = undefined
      if (winner) {
        cards[winner]++
        misses = 0
        for (const p of [judge, ...members[winner]]) {
          if (p.expired) continue
          const delta = p === judge ? r.judgePoints : r.cardPoints
          p.points += delta
          outcomes[p.id] = { delta, afk: false, fast: false, streak: false }
        }
      } else misses++
      result = {
        winners: winner ? [winner] : [],
        totals: { ...cards },
        outcomes,
        forfeit: unavailable(),
      }
    }

    return {
      get duration() {
        return {
          assign: r.assignTimeSec,
          prepare: r.prepareTimeSec,
          speech: r.teamTimeSec / r.exchanges,
          verdict: r.verdictTimeSec,
        }[stage]
      },
      get skipReveal() {
        return !result
      },
      completeOnExpiry: true,
      complete: () => done || unavailable(),
      next,
      reveal,
      answer(player, value, commit = (apply) => apply()) {
        if (!actions(player).some((choice) => choice.id === value))
          throw new Error('Azione non disponibile.')
        if (value === 'help') {
          helpTeam = teamOf(player)!
          helps[helpTeam]--
          return
        }
        commit(() => {
          if (stage === 'assign') attacking = value as Team
          if (stage === 'verdict') winner = value as Team
          done = true
        })
      },
      view(player) {
        const options = actions(player)
        const speaking = stage === 'speech' ? (speech % 2 ? other(attacking!) : attacking) : undefined
        return {
          kind: 'debate',
          id,
          prompt: card.claim,
          index,
          count: 1,
          options,
          canAnswer: !!options.length,
          canRevise: stage === 'verdict' && player === judge.id && !result,
          expected: stage === 'verdict' ? 1 : 0,
          received: winner ? 1 : 0,
          noSelf: false,
          debate: {
            stage,
            criterion: criterion[0],
            rule: criterion[1],
            judge: judge.id,
            teams: teams.map((id) => ({
              id,
              members: members[id].map((p) => p.id),
              cards: cards[id],
              helps: helps[id],
            })),
            attacking,
            speaking,
            exchange: Math.min(r.exchanges, Math.floor(speech / 2) + 1),
            helpTeam,
            hints:
              helpTeam && teamOf(player) === helpTeam && (stage === 'prepare' || stage === 'speech')
                ? { attack: card.attack, defense: card.defense }
                : undefined,
            finished: finished(),
          },
          result,
        }
      },
    }
  },
}
