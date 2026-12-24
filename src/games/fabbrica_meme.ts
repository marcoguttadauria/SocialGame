import type { CommitChoice, Game, Player, Outcome, QuestionView } from './round.ts'

export const fabbricaMeme: Game = {
  title: 'Fabbrica del meme',
  create(cfg, players, deck) {
    const rules = cfg.games.fabbrica_meme,
      score = cfg.globalScoring
    const shuffled = [...players]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = deck.randomness.integer(i + 1)
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    const count =
      players.length <= rules.singleGroupMaxPlayers
        ? 1
        : Math.min(Math.floor(players.length / 3), Math.ceil(players.length / rules.maxGroupSize))
    const groups: Player[][] = Array.from({ length: count }, () => [])
    shuffled.forEach((p, i) => groups[i % count].push(p))
    const images = groups.map(() => deck.memeImage())
    const hands = new Map(
      players.map((p) => [
        p.id,
        Array.from({ length: 5 }, () => ({ id: deck.randomness.uuid(), label: deck.memeCaption() })),
      ]),
    )
    const leaders = new Set(
      players.filter((p) => p.points === Math.max(...players.map((x) => x.points))).map((p) => p.id),
    )
    const submissions = new Map<string, { id: string; text: string }>()
    let votes = new Map<string, string>(),
      group = -1,
      stage: 'meme_write' | 'meme_vote' = 'meme_write',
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
      if (++group >= groups.length) return false
      stage = 'meme_vote'
      id = deck.randomness.uuid()
      eligible = active()
        .filter((p) => count === 1 || !groups[group].some((a) => a.id === p.id))
        .filter((p) => groups[group].some((a) => a.id !== p.id && submissions.has(a.id)))
      return true
    }
    function can(p?: string) {
      return (
        !!p &&
        !result &&
        eligible.some((x) => x.id === p) &&
        !(stage === 'meme_write' ? submissions.has(p) : votes.has(p))
      )
    }
    function answer(p: string, value: string, commit: CommitChoice = (apply) => apply()) {
      if (!can(p) || typeof value !== 'string') throw new Error('Azione non disponibile.')
      if (stage === 'meme_write') {
        const text =
          rules.mode === 'cards' ? hands.get(p)?.find((c) => c.id === value)?.label : value.trim()
        if (!text || text.length > 180)
          throw new Error('Scegli o scrivi una didascalia da 1 a 180 caratteri.')
        commit(() => submissions.set(p, { id: deck.randomness.uuid(), text }))
      } else {
        if (!groups[group].some((a) => a.id !== p && submissions.get(a.id)?.id === value))
          throw new Error('Voto non valido.')
        commit(() => votes.set(p, value))
      }
    }
    function reveal() {
      if (result) return
      const outcomes: Record<string, Outcome> = {}
      const add = (p: Player, delta: number, afk = false) => {
        delta = Math.round(delta / 10) * 10
        p.points += delta
        outcomes[p.id] = {
          delta: (outcomes[p.id]?.delta ?? 0) + delta,
          afk: afk || !!outcomes[p.id]?.afk,
          fast: false,
          streak: false,
        }
      }
      if (stage === 'meme_write') {
        for (const p of eligible) if (!submissions.has(p.id)) add(p, score.afkPenaltyPoints, true)
        result = { winners: [], totals: {}, outcomes, forfeit: false }
        return
      }
      const options = groups[group].flatMap((p) =>
        submissions.has(p.id) ? [submissions.get(p.id)!.id] : [],
      )
      const totals: Record<string, number> = Object.fromEntries(options.map((x) => [x, 0]))
      for (const v of votes.values()) totals[v]++
      const levels = [...new Set(Object.values(totals).filter((n) => n > 0))].sort((a, b) => b - a)
      const winners = options.filter((x) => levels.length > 0 && totals[x] === levels[0])
      const second =
        groups[group].length >= 4 && winners.length === 1 && levels.length > 1
          ? options.filter((x) => totals[x] === levels[1])
          : []
      for (const p of groups[group]) {
        const sub = submissions.get(p.id)
        if (!sub) continue
        let delta = 0
        if (winners.includes(sub.id)) {
          delta = rules.winGroupPoints / winners.length
          if (totals[sub.id] / votes.size >= score.unanimityThresholdRatio)
            delta *= score.unanimityBonusMultiplier
          if (groups[group].some((x) => x.id !== p.id && leaders.has(x.id)))
            delta *= score.bountyMultiplierOnLeader
        } else if (second.includes(sub.id)) delta = rules.secondPlacePoints / second.length
        else if (votes.size && !totals[sub.id]) delta = score.zeroVotesPenaltyPoints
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
        return stage === 'meme_write' ? rules.writeTimeSec : rules.voteTimeSec
      },
      next,
      answer,
      reveal,
      remove(id) {
        if (can(id)) eligible = eligible.filter(p => p.id !== id)
      },
      complete: () =>
        eligible.length > 0 &&
        (stage === 'meme_write' ? eligible.filter((p) => submissions.has(p.id)).length : votes.size) ===
          eligible.length,
      view: (who) => {
        const own = who ? submissions.get(who) : undefined
        const myGroup = groups.findIndex((g) => g.some((p) => p.id === who))
        const authors: Record<string, string> = {}
        const options =
          stage === 'meme_write'
            ? who && rules.mode === 'cards' && !own
              ? (hands.get(who) ?? [])
              : []
            : groups[group].flatMap((p) => {
                const s = submissions.get(p.id)
                if (!s) return []
                if (result) authors[s.id] = p.name
                return [{ id: s.id, label: s.text }]
              })
        return {
          id,
          kind: stage,
          prompt:
            stage === 'meme_write'
              ? 'Inventa una didascalia per questa immagine.'
              : 'Qual è il meme migliore?',
          image: stage === 'meme_write' ? (myGroup >= 0 ? images[myGroup] : undefined) : images[group],
          options,
          index: stage === 'meme_write' ? 1 : group + 1,
          count: stage === 'meme_write' ? 1 : count,
          received: stage === 'meme_write' ? submissions.size : votes.size,
          expected: eligible.length,
          selected:
            stage === 'meme_write' ? (own ? 'inviata' : undefined) : who ? votes.get(who) : undefined,
          canAnswer: can(who),
          canRevise: stage === 'meme_vote' || rules.mode === 'cards',
          noSelf: true,
          ownOption: own?.id,
          authors,
          result,
        }
      },
    }
  },
}
