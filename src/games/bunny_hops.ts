import { bunnyTeams, type BunnyCardResult, type Game, type Outcome, type Player, type QuestionView } from './round.ts'

type Category = 'mimo' | 'descrizione' | 'suoni'
const labels: Record<Category, string> = { mimo: 'Mimo', descrizione: 'Descrizione', suoni: 'Canzoni' }
const instructions: Record<Category, [string, string]> = {
  mimo: ['Usa solo gesti ed espressioni.', 'Niente suoni, parole, oggetti o lettere.'],
  descrizione: [
    'Descrivi senza dire la soluzione, le sue parti o derivati.',
    'Niente gesti, suoni, traduzioni o indizi sulle lettere.',
  ],
  suoni: ['Canticchia la melodia.', 'Niente parole, gesti, oggetti o registrazioni.'],
}

export const bunnyHops: Game = {
  title: 'Bunny Hops',
  create(cfg, players, deck) {
    const rules = cfg.games.bunny_hops
    function shuffle<T>(input: readonly T[]): T[] {
      const items = [...input]
      for (let i = items.length - 1; i > 0; i--) {
        const j = deck.randomness.integer(i + 1)
        ;[items[i], items[j]] = [items[j], items[i]]
      }
      return items
    }
    const shuffled = shuffle(players)
    const teams = [shuffled.filter((_, i) => i % 2 === 0), shuffled.filter((_, i) => i % 2 === 1)]
    const categories = shuffle<Category>(['mimo', 'descrizione', 'suoni'])
    const cards = Object.fromEntries(categories.map((c) => {
      const base = deck.bunnyCards[c]
      return [c, shuffle(rules.bunnyPlus === true ? [...base, ...deck.bunnyPlusCards[c]] : base)]
    })) as Record<Category, string[]>
    const scores = [0, 0]
    const words = [0, 0]
    const results: string[] = []
    let index = -1
    let preparing = true
    let id = ''
    let current = ''
    let correct = 0
    let turnCards: { label: string; status: BunnyCardResult }[] = []
    let lastCorrect: (typeof turnCards)[number] | undefined
    let suggester: Player | undefined
    let result: QuestionView['result']
    let cancelled = false
    const category = () => categories[Math.floor(index / 2)]
    const teamIndex = () => index % 2
    const active = (p: Player) => !p.expired && p.offlineSince === null
    const names = (team: Player[]) => team.map((p) => p.name).join(', ')
    function next() {
      if (index >= 5 && !preparing) return false
      if (!preparing || index < 0) {
        index++
        preparing = true
        const team = teams[teamIndex()]
        suggester = team[Math.floor(index / 2) % team.length]
        if (suggester.removed) suggester = team.find(active)
        correct = 0
        turnCards = []
        lastCorrect = undefined
      } else {
        preparing = false
        if (!suggester || !active(suggester)) suggester = teams[teamIndex()].find(active)
        current = cards[category()].shift() ?? ''
      }
      id = deck.randomness.uuid()
      result = undefined
      return true
    }
    function answer(playerId: string, value: string) {
      if (preparing || result || !suggester || playerId !== suggester.id || !active(suggester))
        throw new Error('Azione non disponibile.')
      if (value === 'undo' && lastCorrect) {
        correct--
        lastCorrect.status = 'wrong'
        lastCorrect = undefined
      } else if ((value === 'correct' || value === 'pass' || value === 'wrong') && current) {
        const played: (typeof turnCards)[number] = { label: current, status: value }
        turnCards.push(played)
        if (value === 'correct') {
          correct++
          lastCorrect = played
        }
        current = cards[category()].shift() ?? ''
      } else throw new Error('Azione non valida.')
    }
    function reveal() {
      if (result) return
      const outcomes: Record<string, Outcome> = {}
      if (!preparing) {
        if (current) turnCards.push({ label: current, status: 'wrong' })
        words[teamIndex()] += correct
        results[index] = `${labels[category()]} · Squadra ${bunnyTeams[teamIndex()]}: ${correct}`
        if (teamIndex() === 1) {
          const a = Number(results[index - 1].split(': ').at(-1))
          const b = correct
          if (a > b) scores[0] += 3
          else if (b > a) scores[1] += 3
          else if (a > 0) {
            scores[0]++
            scores[1]++
          }
        }
        if (index === 5) {
          cancelled = teams.some((team) => team.filter(active).length < 2)
          for (const [t, team] of teams.entries())
            for (const p of team) {
              const delta =
                cancelled || words[t] === 0
                  ? 0
                  : scores[0] === scores[1]
                    ? rules.tiePoints
                    : scores[t] > scores[1 - t]
                      ? rules.winPoints
                      : rules.losePoints
              p.points += delta
              outcomes[p.id] = { delta, afk: false, fast: false, streak: false }
            }
        }
      }
      result = { winners: [], totals: {}, outcomes, forfeit: false }
    }
    return {
      get skipReveal() {
        return preparing
      },
      get duration() {
        return preparing ? rules.prepareTimeSec : rules.turnTimeSec
      },
      next,
      answer,
      reveal,
      remove(id) {
        if (suggester?.id === id) suggester = teams[teamIndex()].find(p => p.id !== id && active(p))
      },
      complete: () => false,
      view(playerId) {
        const team = teams[teamIndex()]
        // If the suggester disconnects, a connected teammate takes over the same card.
        if (!result && (!suggester || !active(suggester))) suggester = team.find(active)
        const personal =
          !preparing && !result && !!suggester && playerId === suggester.id && active(suggester)
        const yourTeamIndex = teams.findIndex((members) => members.some((p) => p.id === playerId))
        const [instruction, restriction] = instructions[category()]
        const scoreText = `Punti squadra: A ${scores[0]} · B ${scores[1]}.`
        const overview = `Squadra A: ${names(teams[0])}. Squadra B: ${names(teams[1])}.`
        const detail =
          result && !preparing
            ? `${results[index]}. ${scoreText} ${index === 5 ? (cancelled ? 'Round annullato: una squadra non ha almeno due giocatori connessi.' : 'Round concluso.') : ''}`
            : `${overview} ${instruction} ${restriction} ${scoreText}${personal ? ` Carta: ${current || 'Mazzo esaurito.'}` : ''}`
        return {
          id,
          kind: 'bunny',
          prompt: `${preparing ? 'Preparazione' : 'In gioco'} · ${labels[category()]} · Squadra ${bunnyTeams[teamIndex()]} · Suggerisce ${suggester?.name ?? 'nessuno'}`,
          options: [],
          index: Math.floor(index / 2) + 1,
          count: 3,
          received: correct,
          expected: 0,
          canAnswer: !!personal,
          noSelf: false,
          actorId: suggester?.id,
          bunny: {
            category: labels[category()],
            stage: preparing ? 'prepare' : result ? 'result' : 'play',
            team: bunnyTeams[teamIndex()],
            yourTeam: bunnyTeams[yourTeamIndex],
            suggester: suggester?.name,
            overview: `${overview} ${scoreText}`,
            instruction,
            restriction,
            card: personal ? current : undefined,
            cards: !playerId && result ? turnCards : undefined,
            song: category() === 'suoni',
            canUndo: !!personal && !!lastCorrect,
          },
          detail,
          result: !preparing ? result : undefined,
        }
      },
    }
  },
}
