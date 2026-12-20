import { fakeTitles } from './titoli_falsi.ts'
import type { Game, Player, Outcome, QuestionView } from './round.ts'

// Tratti nel riquadro 0–1000. I numeri vengono ricostruiti, mai interpretati come markup.
export function drawing(value: string): string {
  if (typeof value !== 'string' || value.length > 48000) throw new Error('Disegno troppo grande.')
  let strokes: unknown
  try {
    strokes = JSON.parse(value)
  } catch {
    throw new Error('Disegno non valido.')
  }
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > 100)
    throw new Error('Disegna qualcosa prima di inviare.')
  let count = 0
  const safe = strokes.map((line) => {
    if (!Array.isArray(line) || !line.length) throw new Error('Disegno non valido.')
    return line.map((point) => {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !point.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) ||
        ++count > 3000
      )
        throw new Error('Disegno non valido.')
      return point
    })
  })
  return JSON.stringify(safe)
}
export const galleria: Game = {
  title: 'Galleria degli orrori',
  create(cfg, players, deck) {
    if (cfg.games.galleria_orrori.variant === 'fake_titles') return fakeTitles(cfg, players, deck)
    const rules = cfg.games.galleria_orrori,
      score = cfg.globalScoring
    const shuffled = [...players]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = deck.randomness.integer(i + 1)
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    const groups: Player[][] = []
    if (shuffled.length <= rules.arenaFreeForAllMaxPlayers) groups.push(shuffled)
    else {
      if (shuffled.length % 2) groups.push(shuffled.splice(0, 3))
      while (shuffled.length) groups.push(shuffled.splice(0, 2))
    }
    const prompts = new Map(players.map((p) => [p.id, deck.drawing()]))
    const leaders = new Set(
      players.filter((p) => p.points === Math.max(...players.map((p) => p.points))).map((p) => p.id),
    )
    const submissions = new Map<string, { id: string; data: string }>()
    let votes = new Map<string, string>(),
      group = -1,
      stage: 'draw' | 'art_vote' = 'draw',
      id = '',
      eligible: Player[] = [],
      result: QuestionView['result']
    const active = () => players.filter((p) => !p.expired)
    function next() {
      result = undefined
      votes = new Map()
      if (!id) {
        id = deck.randomness.uuid()
        eligible = active()
        return true
      }
      if (group + 1 >= groups.length) return false
      stage = 'art_vote'
      group++
      id = deck.randomness.uuid()
      eligible = active().filter((p) => groups.length === 1 || !groups[group].some((a) => a.id === p.id))
      eligible = eligible.filter((p) =>
        groups[group].some((a) => a.id !== p.id && submissions.has(a.id)),
      )
      return true
    }
    function can(p?: string) {
      return (
        !!p &&
        !result &&
        eligible.some((x) => x.id === p) &&
        !(stage === 'draw' ? submissions.has(p) : votes.has(p))
      )
    }
    function answer(p: string, value: string) {
      if (!can(p)) throw new Error('Azione non disponibile.')
      if (stage === 'draw') submissions.set(p, { id: deck.randomness.uuid(), data: drawing(value) })
      else {
        const entry = [...submissions.entries()].find(
          ([author, s]) => s.id === value && author !== p && groups[group].some((g) => g.id === author),
        )
        if (!entry) throw new Error('Voto non valido.')
        votes.set(p, value)
      }
    }
    function reveal() {
      if (result) return
      const outcomes: Record<string, Outcome> = {}
      const add = (p: Player, delta: number, afk = false) => {
        delta = Math.round(delta / 10) * 10
        const old = outcomes[p.id]?.delta ?? 0
        p.points += delta
        outcomes[p.id] = { delta: old + delta, afk, fast: false, streak: false }
      }
      if (stage === 'draw') {
        for (const p of eligible) if (!submissions.has(p.id)) add(p, score.afkPenaltyPoints, true)
        result = { winners: [], totals: {}, outcomes, forfeit: false }
        return
      }
      const options = groups[group].flatMap((p) =>
        submissions.has(p.id) ? [submissions.get(p.id)!.id] : [],
      )
      const totals: Record<string, number> = Object.fromEntries(options.map((x) => [x, 0]))
      for (const choice of votes.values()) totals[choice]++
      const max = Math.max(0, ...Object.values(totals))
      const winners = options.filter((x) => max > 0 && totals[x] === max)
      for (const p of groups[group]) {
        const sub = submissions.get(p.id)
        if (!sub) continue
        let delta = 0
        if (winners.includes(sub.id)) {
          delta = rules.winDuelPoints / winners.length
          if (groups[group].length === 3) delta *= score.trielloWinMultiplier
          if (votes.size && totals[sub.id] / votes.size >= score.unanimityThresholdRatio)
            delta *= score.unanimityBonusMultiplier
          if (groups[group].some((x) => x.id !== p.id && leaders.has(x.id)))
            delta *= score.bountyMultiplierOnLeader
        } else if (votes.size && !totals[sub.id]) delta = score.zeroVotesPenaltyPoints
        add(p, delta)
      }
      for (const p of eligible) {
        const choice = votes.get(p.id)
        add(
          p,
          choice === undefined
            ? score.afkPenaltyPoints
            : winners.includes(choice)
              ? score.sniperVoteBonusPoints
              : 0,
          choice === undefined,
        )
      }
      result = { winners, totals, outcomes, forfeit: false }
    }
    return {
      get duration() {
        return stage === 'draw' ? rules.drawTimeSec : rules.voteTimeSec
      },
      next,
      answer,
      reveal,
      complete: () =>
        eligible.length > 0 && (stage === 'draw' ? submissions.size : votes.size) === eligible.length,
      view: (who) => {
        const own = who ? submissions.get(who) : undefined
        const drawings: Record<string, string> = {},
          captions: Record<string, string> = {},
          authors: Record<string, string> = {}
        const options =
          stage === 'draw'
            ? []
            : groups[group].flatMap((p) => {
                const s = submissions.get(p.id)
                if (!s) return []
                drawings[s.id] = s.data
                captions[s.id] = prompts.get(p.id)!
                if (result) authors[s.id] = p.name
                return [{ id: s.id, label: prompts.get(p.id)! }]
              })
        return {
          id,
          kind: stage,
          prompt:
            stage === 'draw'
              ? who
                ? (prompts.get(who) ?? 'Attendi la prossima fase.')
                : 'Disegnate sul telefono.'
              : 'Qual è il disegno migliore?',
          options,
          index: stage === 'draw' ? 1 : group + 1,
          count: stage === 'draw' ? 1 : groups.length,
          received: stage === 'draw' ? submissions.size : votes.size,
          expected: eligible.length,
          selected: stage === 'draw' ? (own ? 'inviato' : undefined) : who ? votes.get(who) : undefined,
          canAnswer: can(who),
          noSelf: true,
          ownOption: own?.id,
          result,
          drawings,
          captions,
          authors,
        }
      },
    }
  },
}
