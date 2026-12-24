import type { CommitChoice, Game, Player, QuestionView, Outcome } from './round.ts'

export const bottaRisposta: Game = {
  title: 'Botta e risposta',
  create(cfg, players, deck) {
    const rules = cfg.games.botta_risposta,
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
    const cycles =
      players.length <= rules.smallGroupMaxPlayers
        ? rules.promptsPerPlayerSmallGroup
        : rules.promptsPerPlayerLargeGroup
    const leaders = new Set(
      players.filter((p) => p.points === Math.max(...players.map((p) => p.points))).map((p) => p.id),
    )
    let cycle = 0,
      groupIndex = -1,
      stage: 'write' | 'duel' = 'write',
      id = '',
      result: QuestionView['result']
    let prompts: string[] = [],
      submissions = new Map<string, { text: string; panic: boolean; order: number; id: string }>(),
      votes = new Map<string, string>(),
      eligible: Player[] = []
    const active = () => players.filter((p) => !p.expired)
    const promptFor = (g: Player[]) =>
      deck.prompt().replace(/\{PLAYER_\d+\}/g, () => g[deck.randomness.integer(g.length)].name)
    function next() {
      result = undefined
      votes = new Map()
      if ((groupIndex === -1 && cycle === 0) || (stage === 'duel' && groupIndex === groups.length - 1)) {
        if (cycle >= cycles) return false
        cycle++
        stage = 'write'
        groupIndex = -1
        submissions = new Map()
        prompts = groups.map(promptFor)
        eligible = active()
        id = deck.randomness.uuid()
        return true
      }
      stage = 'duel'
      groupIndex++
      id = deck.randomness.uuid()
      eligible = active().filter(
        (p) => !groups[groupIndex].some((x) => x.id === p.id) || groups.length === 1,
      )
      eligible = eligible.filter((p) =>
        [...submissions.entries()].some(
          ([author]) => groups[groupIndex].some((x) => x.id === author) && author !== p.id,
        ),
      )
      return true
    }
    function options() {
      return groups[groupIndex].flatMap((p) => {
        const s = submissions.get(p.id)
        return s ? [{ id: s.id, label: s.text }] : []
      })
    }
    function can(id?: string) {
      return (
        !!id &&
        !result &&
        eligible.some((p) => p.id === id) &&
        !(stage === 'write' ? submissions.has(id) : votes.has(id))
      )
    }
    function answer(player: string, value: string, commit: CommitChoice = (apply) => apply()) {
      if (!can(player)) throw new Error('Risposta non valida.')
      if (stage === 'write') {
        const panic = value === '__panic__'
        const text = (panic ? deck.panic() : value).trim()
        if (!text || text.length > 180) throw new Error('Scrivi una risposta da 1 a 180 caratteri.')
        submissions.set(player, { text, panic, order: submissions.size, id: deck.randomness.uuid() })
      } else {
        const own = submissions.get(player)?.id
        if (!options().some((o) => o.id === value) || own === value)
          throw new Error('Non puoi votare questa risposta.')
        commit(() => votes.set(player, value))
      }
    }
    function reveal() {
      if (result) return
      const outcomes: Record<string, Outcome> = {}
      const add = (p: Player, delta: number, afk = false) => {
        delta = Math.round(delta / 10) * 10
        p.points += delta
        outcomes[p.id] = { delta, afk, fast: false, streak: false }
      }
      if (stage === 'write') {
        for (const p of eligible) if (!submissions.has(p.id)) add(p, score.afkPenaltyPoints, true)
        result = { winners: [], totals: {}, outcomes, forfeit: false }
        return
      }
      const opts = options(),
        totals: Record<string, number> = Object.fromEntries(opts.map((o) => [o.id, 0]))
      for (const choice of votes.values()) totals[choice]++
      const max = Math.max(0, ...Object.values(totals))
      let winners = opts.filter((o) => max > 0 && totals[o.id] === max).map((o) => o.id)
      if (!rules.tieSplitPoints && winners.length > 1)
        winners = [
          winners.sort(
            (a, b) =>
              [...submissions.values()].find((s) => s.id === a)!.order -
              [...submissions.values()].find((s) => s.id === b)!.order,
          )[0],
        ]
      for (const p of groups[groupIndex]) {
        const sub = submissions.get(p.id)
        if (!sub) continue
        let delta = 0
        if (winners.includes(sub.id)) {
          delta = rules.winDuelPoints / (rules.tieSplitPoints ? winners.length : 1)
          if (groups[groupIndex].length === 3) delta *= score.trielloWinMultiplier
          if (votes.size && totals[sub.id] / votes.size >= score.unanimityThresholdRatio)
            delta *= score.unanimityBonusMultiplier
          if (groups[groupIndex].some((x) => x.id !== p.id && leaders.has(x.id)))
            delta *= score.bountyMultiplierOnLeader
          if (sub.panic) delta *= rules.panicCardPointMultiplier
        } else if (votes.size && totals[sub.id] === 0) delta += score.zeroVotesPenaltyPoints
        add(p, delta)
      }
      for (const p of eligible) {
        const choice = votes.get(p.id)
        let delta =
          choice === undefined
            ? score.afkPenaltyPoints
            : winners.includes(choice)
              ? score.sniperVoteBonusPoints
              : 0
        if (outcomes[p.id]) delta += outcomes[p.id].delta
        const old = outcomes[p.id]?.delta ?? 0
        p.points -= old
        add(p, delta, choice === undefined)
      }
      result = { winners, totals, outcomes, forfeit: false }
    }
    return {
      get duration() {
        return stage === 'write' ? rules.writeTimeSec : rules.voteTimeSec
      },
      next,
      answer,
      reveal,
      remove(id) {
        if (can(id)) eligible = eligible.filter(p => p.id !== id)
      },
      complete: () =>
        eligible.length > 0 && (stage === 'write' ? submissions.size : votes.size) === eligible.length,
      view: (who) => {
        const group =
          stage === 'write' ? groups.findIndex((g) => g.some((p) => p.id === who)) : groupIndex
        const own = who ? submissions.get(who) : undefined
        const authors: Record<string, string> = {}
        if (stage === 'duel' && result)
          for (const p of groups[groupIndex]) {
            const s = submissions.get(p.id)
            if (s) authors[s.id] = p.name
          }
        return {
          id,
          kind: stage,
          prompt:
            stage === 'write'
              ? who && group >= 0
                ? prompts[group]
                : 'Scrivete la vostra risposta sul telefono.'
              : prompts[groupIndex],
          options: stage === 'write' ? [] : options(),
          index: stage === 'write' ? cycle : groupIndex + 1,
          count: stage === 'write' ? cycles : groups.length,
          received: stage === 'write' ? submissions.size : votes.size,
          expected: eligible.length,
          selected: stage === 'write' ? (own ? 'inviata' : undefined) : who ? votes.get(who) : undefined,
          canAnswer: can(who),
          canRevise: stage === 'duel',
          noSelf: true,
          ownOption: own?.id,
          result,
          authors,
        }
      },
    }
  },
}
