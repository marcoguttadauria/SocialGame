import type { CommitChoice, Game, Outcome, Player, QuestionView } from './round.ts'

type Role = 'Infame' | 'Guardone' | 'Scambiaruoli' | 'Scemo' | 'Innocente'
type Stage = 'night' | 'discussion' | 'vote' | 'tiebreak'

export const infame: Game = {
  title: 'L’Infame tra Noi',
  create(cfg, players, deck) {
    const rules = cfg.games.infame
    const table = rules.roleTable[String(players.length) as keyof typeof rules.roleTable]
    const shuffled = [...players].sort(() => deck.randomness.fraction() - 0.5)
    const roleList: Role[] = [
      ...Array<Role>(table.infami).fill('Infame'),
      ...Array<Role>(table.guardoni).fill('Guardone'),
      ...Array<Role>(table.scambiaruoli).fill('Scambiaruoli'),
      ...Array<Role>(table.scemi).fill('Scemo'),
    ]
    const roles = new Map(shuffled.map((p, i) => [p.id, roleList[i] ?? 'Innocente']))
    const finalRoles = new Map(roles)
    let stage: Stage = 'night'
    let started = false
    let id = ''
    let answers = new Map<string, string>()
    let initialVotes = new Map<string, string>()
    let fixed: string[] = []
    let tied: string[] = []
    let seats = 0
    let result: QuestionView['result']
    let finalDetail = ''
    const names = (ids: string[]) => ids.map((key) => players.find((p) => p.id === key)!.name).join(', ')
    const eligible = (p: Player) => !p.expired
    const options = () => players.filter(p => !p.removed && (stage !== 'tiebreak' || tied.includes(p.id)))
    function next() {
      if (!started) started = true
      else if (stage === 'night') stage = 'discussion'
      else if (stage === 'discussion') stage = 'vote'
      else if (stage === 'vote' && tied.length) stage = 'tiebreak'
      else return false
      id = deck.randomness.uuid()
      answers = new Map()
      result = undefined
      return true
    }
    function canAnswer(playerId?: string) {
      return (
        !!playerId &&
        !result &&
        stage !== 'discussion' &&
        players.some((p) => p.id === playerId && eligible(p)) &&
        !answers.has(playerId)
      )
    }
    function answer(playerId: string, value: string, commit: CommitChoice = (apply) => apply()) {
      if (!canAnswer(playerId)) throw new Error('Azione non disponibile.')
      if (stage === 'night') {
        const role = roles.get(playerId)
        const targets = value.split(',')
        if (role === 'Guardone' || role === 'Scambiaruoli') {
          const count = role === 'Guardone' ? 1 : 2
          if (
            targets.length !== count ||
            new Set(targets).size !== count ||
            targets.some((target) => target === playerId || !options().some((p) => p.id === target))
          )
            throw new Error('Scegli giocatori diversi da te.')
        } else if (value !== 'ready') throw new Error('Azione non valida.')
      } else if (!options().some((p) => p.id === value)) throw new Error('Voto non valido.')
      commit(() => answers.set(playerId, value))
    }
    function reveal() {
      if (result) return
      const totals: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]))
      const outcomes: Record<string, Outcome> = {}
      if (stage === 'night') {
        for (const p of players) {
          if (roles.get(p.id) !== 'Scambiaruoli') continue
          const targets = answers.get(p.id)?.split(',')
          if (targets?.length === 2) {
            const a = finalRoles.get(targets[0])!
            finalRoles.set(targets[0], finalRoles.get(targets[1])!)
            finalRoles.set(targets[1], a)
          }
        }
      } else if (stage === 'vote' || stage === 'tiebreak') {
        for (const value of answers.values()) totals[value]++
        const ranked = options()
          .filter((p) => totals[p.id] > 0)
          .sort((a, b) => totals[b.id] - totals[a.id])
        if (stage === 'vote') {
          initialVotes = new Map(answers)
          const cutoff = ranked[Math.min(table.executions, ranked.length) - 1]
          if (cutoff) {
            fixed = ranked.filter((p) => totals[p.id] > totals[cutoff.id]).map((p) => p.id)
            const candidates = ranked.filter((p) => totals[p.id] === totals[cutoff.id]).map((p) => p.id)
            seats = Math.min(table.executions - fixed.length, candidates.length)
            if (candidates.length > seats) tied = candidates
            else fixed.push(...candidates)
          }
        } else {
          // In caso di ulteriore parità si sorteggia tra i pari, anche se nessuno vota.
          const candidates = [...options()]
            .sort(() => deck.randomness.fraction() - 0.5)
            .sort((a, b) => totals[b.id] - totals[a.id])
          fixed.push(...candidates.slice(0, seats).map((p) => p.id))
          tied = []
        }
        if (!tied.length) {
          const scemi = fixed.filter((key) => finalRoles.get(key) === 'Scemo')
          const caught = fixed.filter((key) => finalRoles.get(key) === 'Infame')
          for (const p of players) {
            const role = finalRoles.get(p.id)!
            let delta = scemi.length
              ? scemi.includes(p.id)
                ? rules.scemoWinPoints
                : 0
              : caught.length
                ? role !== 'Infame' && role !== 'Scemo'
                  ? rules.innocentWinPoints
                  : 0
                : role === 'Infame'
                  ? rules.infameWinPoints
                  : 0
            if (
              !scemi.length &&
              caught.length &&
              (caught.includes(initialVotes.get(p.id) ?? '') ||
                (stage === 'tiebreak' && caught.includes(answers.get(p.id) ?? '')))
            )
              delta += cfg.globalScoring.sniperVoteBonusPoints
            if (!initialVotes.has(p.id)) delta += cfg.globalScoring.afkPenaltyPoints
            p.points += delta
            outcomes[p.id] = { delta, afk: !initialVotes.has(p.id), fast: false, streak: false }
          }
          finalDetail = `${fixed.length ? `Giustiziati: ${names(fixed)}.` : 'Nessuno giustiziato.'} ${scemi.length ? 'Vince lo Scemo!' : caught.length ? 'Vincono gli innocenti!' : 'Vincono gli Infami!'} Ruoli finali: ${players.map((p) => `${p.name}: ${finalRoles.get(p.id)}`).join(' · ')}`
        }
      }
      result = {
        winners: stage === 'vote' && tied.length ? [] : fixed,
        totals,
        outcomes,
        forfeit: false,
      }
    }
    return {
      get duration() {
        return stage === 'night'
          ? rules.nightActionTimeSec
          : stage === 'discussion'
            ? rules.discussionTimeSec
            : stage === 'vote'
              ? rules.voteTimeSec
              : rules.tiebreakerVoteTimeSec
      },
      next,
      answer,
      reveal,
      complete(keepNightTimer = false) {
        if (stage === 'discussion' || (stage === 'night' && keepNightTimer)) return false
        const participants = players.filter(eligible)
        return participants.length > 0 && participants.every((p) => answers.has(p.id))
      },
      view(playerId) {
        const role = playerId ? roles.get(playerId) : undefined
        const action = playerId ? answers.get(playerId) : undefined
        let roleInfo = ''
        let roleRule = ''
        let detail = ''
        if (stage === 'night' && role) {
          if (role === 'Infame')
            roleInfo = `Altri Infami: ${names(players.filter((p) => p.id !== playerId && roles.get(p.id) === 'Infame').map((p) => p.id)) || 'nessuno'}.`
          if (role === 'Guardone') {
            if (action) roleInfo = `${names([action])}: ${roles.get(action) === 'Infame' ? 'Infame' : 'Non Infame'}.`
            else roleRule = 'Scegli una persona per scoprirne la fazione.'
          }
          if (role === 'Scambiaruoli')
            roleRule = 'Scegli due altre persone: i loro ruoli finali saranno scambiati.'
          if (role === 'Scemo') roleRule = 'Vinci se vieni giustiziato.'
          if (role === 'Innocente') roleRule = 'Scopri chi sono gli Infami.'
          detail = [`Il tuo ruolo: ${role}.`, roleInfo, roleRule].filter(Boolean).join(' ')
        } else if (stage === 'discussion') detail = 'Discutete insieme: chi potrebbe essere l’Infame?'
        else if (stage === 'vote')
          detail =
            result && tied.length
              ? `Ballottaggio tra ${names(tied)}.`
              : 'Vota chi vuoi giustiziare. Puoi votare anche te stesso.'
        else if (stage === 'tiebreak') detail = 'Ballottaggio: scegli tra i giocatori in parità.'
        if (finalDetail && result && !tied.length && (stage === 'vote' || stage === 'tiebreak'))
          detail = finalDetail
        return {
          id,
          kind: 'infame',
          stage,
          prompt:
            stage === 'night'
              ? 'Notte: controlla il tuo telefono'
              : stage === 'discussion'
                ? 'Discussione'
                : stage === 'vote'
                  ? 'Votazione'
                  : 'Ballottaggio',
          options:
            stage === 'night' && (!role || !['Guardone', 'Scambiaruoli'].includes(role))
              ? []
              : stage === 'discussion'
                ? []
                : options()
                    .filter((p) => stage !== 'night' || p.id !== playerId)
                    .map((p) => ({ id: p.id, label: p.name })),
          index: 1,
          count: 1,
          received: stage === 'night' ? 0 : answers.size,
          expected: stage === 'night' || stage === 'discussion' ? 0 : players.filter(eligible).length,
          selected: action,
          canAnswer: canAnswer(playerId),
          canRevise:
            stage === 'vote' ||
            stage === 'tiebreak' ||
            (stage === 'night' && (role === 'Guardone' || role === 'Scambiaruoli')),
          noSelf: false,
          detail,
          secretRole: stage === 'night' ? role : undefined,
          roleInfo: roleInfo || undefined,
          roleRule: roleRule || undefined,
          result: stage === 'vote' || stage === 'tiebreak' ? result : undefined,
        }
      },
    }
  },
}
