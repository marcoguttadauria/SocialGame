import tiles from '../../deception.json' with { type: 'json' }
import extras from '../../deception-extra.json' with { type: 'json' }
import cards from '../../deception-carte.json' with { type: 'json' }
import { parseDeceptionSettings, playerLimitError } from '../match-settings.ts'
import type { Game, Player, QuestionView } from './round.ts'

type Role = 'Medico legale' | 'Assassino' | 'Complice' | 'Testimone' | 'Investigatore'
type Hand = {
  id: string
  name: string
  tools: string[]
  clues: string[]
  badge: boolean
  excluded?: number
  role?: Role
}
type Solution = { name: string; tool: string; clue: string }
type Tile = {
  fixed?: 'cause' | 'location'
  replaceable?: boolean
  title: string
  options: string[]
  mark?: number
  order?: number
}
type EventId = keyof typeof tiles.events
type Stage =
  | 'remove'
  | 'exclude'
  | 'bonus'
  | 'move'
  | 'crime'
  | 'location'
  | 'mark'
  | 'discussion'
  | 'present'
  | 'replace'
  | 'counter'
  | 'result'
export interface DeceptionView {
  stage: Stage
  event?: { id: EventId; name: string }
  acting: boolean
  tiles: Tile[]
  incoming?: Tile[]
  canGuess: boolean
  doctor: string
  hands: Hand[]
  role?: Role
  ally?: string
  suspects?: string[]
  solution?: Solution
  locations?: string[][]
}

export const deception: Game = {
  title: 'Deception',
  create(cfg, players, deck) {
    const error = playerLimitError('deception', players.length)
    if (error) throw new Error(error)
    const rules = parseDeceptionSettings(cfg.games.deception)
    function draw<T>(pool: T[]) {
      return pool.splice(deck.randomness.integer(pool.length), 1)[0]
    }
    const pool = [...players]
    const doctor = draw(pool)
    const killer = draw(pool)
    const accomplice = players.length >= 6 && rules.roles !== 'base' ? draw(pool) : undefined
    const witness = accomplice && rules.roles === 'both' ? draw(pool) : undefined
    const roleOf = (p: Player): Role =>
      p === doctor
        ? 'Medico legale'
        : p === killer
          ? 'Assassino'
          : p === accomplice
            ? 'Complice'
            : p === witness
              ? 'Testimone'
              : 'Investigatore'
    const start = players.indexOf(doctor)
    const seated = [...players.slice(start + 1), ...players.slice(0, start)]
    const packs = [
      cards,
      ...(rules.pack === 'base' ? [] : [extras.allies]),
      ...(rules.pack === 'all' ? [extras.promo] : []),
    ]
    const tools = packs.flatMap((pack) => Object.values(pack.tools))
    const clues = packs.flatMap((pack) => Object.values(pack.clues))
    const hands: Hand[] = seated.map(({ id, name }) => ({
      id,
      name,
      badge: true,
      tools: Array.from({ length: rules.cards }, () => draw(tools)),
      clues: Array.from({ length: rules.cards }, () => draw(clues)),
    }))
    const guilty = (id: string) => id === killer.id || id === accomplice?.id
    const suspects = hands.filter((h) => guilty(h.id)).map((h) => h.name)
    const own = hands.find((h) => h.id === killer.id)!
    let solution: Solution | undefined
    let stage: Stage = 'crime'
    let questionId = ''
    let advanced = false

    const scenes: Tile[] = Object.entries(tiles.scenes).map(([title, options]) => ({ title, options }))
    const table: Tile[] = []
    let incoming: Tile[] = []
    const previous = hands.find((h) => h.id === deck.deceptionSolver)
    const events = rules.events ? (Object.keys(tiles.events) as EventId[]) : []
    let event: EventId | undefined
    let round = 1
    let finalRound = 3
    let speaker = 0
    let sequence = 0
    let result: QuestionView['result']
    let solver: string | undefined
    let detail = ''
    const invalid = () => players.some((p) => p.expired)

    function finish(criminals?: boolean) {
      stage = 'result'
      deck.deceptionSolver = solver
      result = { forfeit: criminals === undefined, winners: [], outcomes: {}, totals: {} }
      for (const player of players) {
        const won = guilty(player.id) === criminals
        const delta = won ? 300 : 0
        if (won) result.winners.push(player.id)
        player.points += delta
        result.outcomes[player.id] = { delta, afk: false, fast: false, streak: false }
      }
    }

    function nextClue() {
      // Draw without replacement. Extra scene draws always skip events.
      event = undefined
      while (events.length) {
        const index = deck.randomness.integer(scenes.length + events.length)
        if (index < scenes.length) break
        const picked = events.splice(index - scenes.length, 1)[0]
        if ((picked === 'twist' && !previous) || (picked === 'witness' && !witness)) continue
        event = picked
        break
      }
      switch (event) {
        case 'mistake':
          stage = 'move'
          return
        case 'witness':
          stage = 'remove'
          return
        case 'exclude':
          speaker = hands.length - 1
          stage = 'exclude'
          return
        case 'twist':
          stage = 'bonus'
          return
        case 'countdown':
          finalRound = round
          break
      }
      const count = event === 'useful' ? 5 : event === 'countdown' ? 2 : 1
      incoming = Array.from({ length: count }, () => draw(scenes))
      stage = 'replace'
    }

    function endSpeech() {
      if (++speaker < hands.length) return
      if (round === finalRound) return finish(true)
      round++
      nextClue()
    }

    function actor() {
      if (stage === 'crime' || stage === 'counter') return killer.id
      if (stage === 'remove') return witness!.id
      if (stage === 'bonus') return previous!.id
      if (stage === 'present' || stage === 'exclude') return hands[speaker].id
      if (stage !== 'result') return doctor.id
    }

    function prompt() {
      switch (stage) {
        case 'move':
          return 'Sposta un segnalino'
        case 'remove':
          return 'Il testimone sceglie in segreto'
        case 'exclude':
          return hands[speaker].name + ' scarta un indizio'
        case 'bonus':
          return 'Tentativo extra per ' + previous!.name
        case 'crime':
          return 'Il crimine'
        case 'location':
          return 'Il luogo del crimine'
        case 'mark':
          return 'Raccolta delle prove'
        case 'discussion':
          return 'Discutete le prove'
        case 'present':
          return 'Parla ' + hands[speaker].name
        case 'replace':
          return 'Una nuova tessera'
        case 'counter':
          return 'Chi è il testimone?'
        case 'result':
          return result!.forfeit
            ? 'Caso annullato'
            : result!.winners.includes(killer.id)
              ? 'L’assassino è libero!'
              : 'Caso risolto!'
      }
    }

    function canGuess(hand?: Hand) {
      if (stage === 'bonus') return !!hand && hand === previous && !invalid()
      return (
        !!hand && hand.badge && !!solution && stage !== 'counter' && stage !== 'result' && !invalid()
      )
    }

    function guess(id: string, target: Hand, tool: number, clue: number) {
      const hand = hands.find((h) => h.id === id)
      if (
        !hand ||
        !canGuess(hand) ||
        !target ||
        target === hand ||
        !target.tools[tool] ||
        !target.clues[clue] ||
        target.excluded === clue
      )
        throw new Error('Tentativo non valido.')
      if (stage !== 'bonus') hand.badge = false
      if (
        target === own &&
        target.tools[tool] === solution!.tool &&
        target.clues[clue] === solution!.clue
      ) {
        solver = id
        detail = hand.name + ' ha risolto il caso!'
        if (witness) stage = 'counter'
        else finish(false)
      } else {
        detail =
          hand.name +
          ' · ' +
          target.name +
          ' · ' +
          target.tools[tool] +
          ' + ' +
          target.clues[clue] +
          ' · No'
        if (hands.every((h) => !h.badge)) finish(true)
        else if (stage === 'bonus') stage = 'discussion'
        else return // Keep the speaker's deadline and the active question.
      }
      advanced = true
    }

    function replaceable(tile?: Tile) {
      // The countdown and useful clue cards explicitly allow any tile on display.
      return tile?.mark !== undefined && (!tile.fixed || event === 'countdown' || event === 'useful')
    }

    function act(id: string, value: string) {
      const attempt = /^guess:([0-9]|10):([0-4]):([0-4])$/.exec(value)
      if (attempt) return guess(id, hands[+attempt[1]], +attempt[2], +attempt[3])
      if (invalid() || id !== actor()) throw new Error('Non è il tuo turno.')
      const [, action, a, b] = /^([a-z]+)(?::([0-9]|10))?(?::([0-9]))?$/.exec(value) ?? []
      const i = Number(a),
        j = Number(b)
      if (stage === 'crime' && action === 'crime' && i < rules.cards && j < rules.cards) {
        solution = { name: own.name, tool: own.tools[i], clue: own.clues[j] }
        stage = 'location'
      } else if (stage === 'location' && action === 'location' && !b && tiles.locations[i]) {
        table.push(
          { fixed: 'cause', title: 'Causa del decesso', options: tiles.cause },
          { fixed: 'location', title: 'Luogo del crimine', options: tiles.locations[i] },
        )
        for (let k = 0; k < 4; k++) table.push(draw(scenes))
        stage = 'mark'
      } else if (stage === 'remove' && action === 'remove' && !b && table[i] && !table[i].fixed) {
        table[i] = draw(scenes)
        stage = 'mark'
      } else if (
        stage === 'exclude' &&
        action === 'exclude' &&
        !b &&
        hands[speaker].clues[i] &&
        !(id === killer.id && own.clues[i] === solution!.clue)
      ) {
        hands[speaker].excluded = i
        if (--speaker < 0) stage = 'discussion'
      } else if (stage === 'bonus' && value === 'pass') {
        stage = 'discussion'
      } else if (
        action === 'mark' &&
        table[i] &&
        j < 6 &&
        ((stage === 'mark' && table[i].mark === undefined) || (stage === 'move' && table[i].mark !== j))
      ) {
        table[i].mark = j
        table[i].order = ++sequence
        if (table.every((t) => t.mark !== undefined)) stage = 'discussion'
      } else if (stage === 'discussion' && value === 'present') {
        speaker = 0
        stage = 'present'
      } else if (stage === 'present' && value === 'done') endSpeech()
      else if (stage === 'replace' && action === 'replace' && replaceable(table[i]) && incoming[j]) {
        table[i] = incoming[j]
        if (event === 'countdown') incoming.splice(j, 1)
        else incoming = []
        if (!incoming.length) stage = 'mark'
      } else if (
        stage === 'counter' &&
        action === 'identify' &&
        !b &&
        hands[i] &&
        !guilty(hands[i].id)
      ) {
        const hit = hands[i].id === witness!.id
        detail += ' ' + hands[i].name + (hit ? ' era il testimone.' : ' non era il testimone.')
        finish(hit)
      } else throw new Error('Scelta non valida.')
      advanced = true
    }

    // Only the test console advances untimed steps without a player action.
    function skip() {
      const actions: Partial<Record<Stage, string>> = {
        move: 'mark:2:' + (((table[2]?.mark ?? 0) + 1) % 6),
        remove: 'remove:2',
        bonus: 'pass',
        exclude: 'exclude:' + (hands[speaker] === own && own.clues[0] === solution?.clue ? 1 : 0),
        crime: 'crime:0:0',
        location: 'location:0',
        mark: 'mark:' + table.findIndex((t) => t.mark === undefined) + ':0',
        discussion: 'present',
        counter: 'identify:' + hands.findIndex((h) => !guilty(h.id)),
        present: 'done',
        replace: 'replace:' + (table[2]?.mark === undefined ? 3 : 2) + ':0',
      }
      act(actor()!, actions[stage]!)
    }

    return {
      get duration() {
        return stage === 'present' ? cfg.games.deception.speechTimeSec : undefined
      },
      get skipReveal() {
        return !result
      },
      completeOnExpiry: true,
      next() {
        if (result) return false
        questionId = deck.randomness.uuid()
        advanced = false
        return true
      },
      answer: act,
      complete() {
        return advanced || invalid()
      },
      reveal() {
        if (result) return
        if (invalid()) return finish()
        if (!advanced) skip()
      },
      view(id) {
        const player = players.find((p) => p.id === id)
        const role = player && roleOf(player)
        const guessAllowed = canGuess(hands.find((h) => h.id === id))
        const canAnswer = guessAllowed || (!!player && id === actor() && !invalid())
        const revealRoles = result && !result.forfeit
        return {
          kind: 'deception',
          id: questionId,
          index: round,
          count: finalRound,
          prompt: prompt(),
          detail,
          result,
          actorId: stage === 'present' ? actor() : undefined,
          canAnswer,
          options: [],
          noSelf: true,
          received: 0,
          expected: 1,
          deception: {
            acting: !!player && id === actor(),
            event: event ? { id: event, name: tiles.events[event] } : undefined,
            stage,
            doctor: doctor.name,
            role,
            canGuess: guessAllowed,
            hands: hands.map((h, i) => ({ ...h, ...(revealRoles ? { role: roleOf(seated[i]) } : {}) })),
            tiles: table.map((t) => ({ ...t, replaceable: replaceable(t) })),
            incoming: stage === 'replace' && id === doctor.id ? incoming : undefined,
            ally:
              role === 'Complice' ? killer.name : role === 'Assassino' ? accomplice?.name : undefined,
            suspects: role === 'Testimone' && solution ? suspects : undefined,
            solution:
              revealRoles || stage === 'counter' || (player && (player === doctor || guilty(player.id)))
                ? solution
                : undefined,
            locations: stage === 'location' && id === doctor.id ? tiles.locations : undefined,
          },
        }
      },
    }
  },
}
