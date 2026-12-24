import { parseCodeSettings, type CodeWord } from '../match-settings.ts'
import type { Game, Player, QuestionView } from './round.ts'

type Team = 'red' | 'blue'
type Identity = Team | 'civilian' | 'assassin'
type Stage = 'roles' | 'clue' | 'guess' | 'enemy' | 'bonus' | 'result'
type Clue = { word: string; number: string; team: Team }

export interface CodeView {
  stage: Stage
  active: Team
  coop: boolean
  mine?: Team
  master: boolean
  canInvalidate: boolean
  shared?: string
  teams: { color: Team; remaining: number; members: string[]; master?: string }[]
  cards: { word: CodeWord; identity?: Identity; revealed: boolean }[]
  clues: Clue[]
  guesses: number
  limit?: number
  last?: number
  winner?: Team
}

const colors: Team[] = ['red', 'blue']
const label = { red: 'Rossi', blue: 'Blu', civilian: 'Civile', assassin: 'Assassino' }
const opposite = (team: Team) => (team === 'red' ? 'blue' : 'red')

export const codenames: Game = {
  title: 'Codenames',
  create(cfg, players, deck) {
    if (players.length < 2) throw new Error('Codenames richiede almeno 2 giocatori.')
    const { pack, mode } = parseCodeSettings(cfg.games.codenames)
    const coop = mode === 'coop' || players.length === 2
    function shuffle<T>(items: T[]) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = deck.randomness.integer(i + 1)
        ;[items[i], items[j]] = [items[j], items[i]]
      }
      return items
    }
    const roster = shuffle([...players])
    const shared = !coop && players.length === 3 ? roster.pop() : undefined
    const members = {
      red: roster.filter((_, i) => coop || i % 2 === 0),
      blue: roster.filter((_, i) => !coop && i % 2 === 1),
    }
    const masters: Partial<Record<Team, Player>> = shared ? { red: roster[0], blue: roster[1] } : {}
    let active: Team = coop ? 'red' : colors[deck.randomness.integer(2)]
    const key = shuffle<Identity>([
      ...Array(9).fill(active),
      ...Array(8).fill(opposite(active)),
      ...Array(7).fill('civilian'),
      'assassin',
    ])
    const words = deck.codenames(pack)
    const revealed = new Set<number>()
    const remaining = (color: Team) => key.filter((v, i) => v === color && !revealed.has(i)).length
    const clues: Clue[] = []
    let stage: Stage = shared ? 'clue' : 'roles'
    let questionId = ''
    let guesses = 0
    let limit: number | undefined
    let last: number | undefined
    let winner: Team | undefined
    let result: QuestionView['result']
    let detail = ''
    let pending: (() => void) | undefined
    const invalidRoster = () => players.some((p) => p.expired)
    const myTeam = (id?: string) => colors.find((color) => members[color].some((p) => p.id === id))
    const isMaster = (id?: string) => !!id && colors.some((c) => masters[c]?.id === id)
    const canInvalidate = (id?: string) =>
      !!id && stage === 'guess' && !guesses && masters[active]?.id === id
    function allowed(id?: string) {
      if (!id || result || pending || invalidRoster()) return false
      const team = myTeam(id)
      if (stage === 'roles') return !!team && !masters[team]
      if (stage === 'guess') return shared?.id === id || (team === active && !isMaster(id))
      return masters[active]?.id === id
    }

    function finish(team?: Team) {
      winner = team
      stage = 'result'
      result = { winners: [], outcomes: {}, totals: {}, forfeit: !team }
      if (!team) detail = 'Partita interrotta · nessun punto'
      if (coop && team === 'red') detail += ' · Punteggio cooperativo ' + remaining('blue') + '/8'
      for (const p of players) {
        const won = team && (members[team].includes(p) || p === shared)
        const delta = won ? 300 : 0
        if (won) result.winners.push(p.id)
        p.points += delta
        result.outcomes[p.id] = { delta, afk: false, fast: false, streak: false }
      }
    }

    function endTurn(invalid = false) {
      guesses = 0
      limit = undefined
      if (coop) stage = 'enemy'
      else {
        active = opposite(active)
        stage = invalid ? 'bonus' : 'clue'
      }
    }

    function uncover(index: number) {
      const identity = key[index]
      last = index
      revealed.add(index)
      detail = label[identity]
      if (identity === 'assassin') return finish(opposite(active))
      if (identity !== 'civilian' && !remaining(identity)) return finish(identity)
      if (stage === 'enemy' || stage === 'bonus') stage = 'clue'
      else {
        guesses++
        if (identity !== active || guesses === limit) endTurn()
      }
    }

    function giveClue(word: string, number: string) {
      clues.push({ word, number, team: active })
      limit = number === '0' || number === '∞' ? undefined : Number(number) + 1
      stage = 'guess'
      detail = ''
      last = undefined
    }

    function claim(color: Team, player: Player) {
      masters[color] = player
      if (masters.red && (coop || masters.blue)) stage = 'clue'
    }

    // Only the test console can advance without an answer.
    function skip() {
      if (stage === 'roles') {
        for (const color of colors)
          if (members[color].length && !masters[color]) claim(color, members[color][0])
      } else if (stage === 'clue') giveClue('Prova', '1')
      else if (stage === 'bonus') stage = 'clue'
      else
        uncover(
          key.findIndex(
            (color, i) => color === (stage === 'enemy' ? 'blue' : active) && !revealed.has(i),
          ),
        )
    }

    function prompt() {
      if (stage === 'roles') return coop ? 'Chi dà gli indizi?' : 'Scegliete i capi spia'
      if (stage === 'result')
        return !winner
          ? 'Partita annullata'
          : coop
            ? winner === 'red'
              ? 'Missione compiuta!'
              : 'Missione fallita'
            : 'Vincono i ' + label[winner] + '!'
      if (stage === 'enemy') return 'Copri una carta blu'
      if (stage === 'bonus') return 'Una carta bonus per i ' + label[active]
      if (stage === 'clue') return masters[active]!.name + ' dà l’indizio'
      const clue = clues.at(-1)!
      return clue.word + ' · ' + clue.number
    }

    return {
      duration: undefined,
      completeOnExpiry: true,
      get skipReveal() {
        return !result
      },
      next() {
        if (result) return false
        questionId = deck.randomness.uuid()
        return true
      },
      answer(id, value, commit) {
        // The room flushes all teammates' drafts on reveal. Only the first confirmation counts.
        const queue = (apply: () => void) => {
          pending ??= apply
        }
        if (!commit && value === 'invalid' && canInvalidate(id)) {
          return queue(() => {
            last = undefined
            detail = 'Indizio non valido · turno perso'
            clues.pop()
            endTurn(true)
          })
        }
        if (!allowed(id)) throw new Error('Non è il tuo turno.')
        if (stage === 'roles' && value === 'master')
          return queue(() =>
            claim(
              myTeam(id)!,
              players.find((p) => p.id === id)!,
            ),
          )
        if (stage === 'clue') {
          const match = /^([0-9∞]):([\p{L}\p{N}][\p{L}\p{M}\p{N}’'-]{0,31})$/u.exec(value.normalize())
          if (!match) throw new Error('Scrivi una sola parola e scegli un numero.')
          const [, number, word] = match
          const normalized = word.toUpperCase().replaceAll('’', "'")
          const visible = words.some(
            (translations, i) =>
              !revealed.has(i) &&
              Object.values(translations).some((text) => {
                const card = text.normalize().toUpperCase().replaceAll('’', "'")
                return card === normalized || card.split(/[^\p{L}\p{M}\p{N}]+/u).includes(normalized)
              }),
          )
          if (visible) throw new Error('Questa parola è ancora sul tabellone.')
          return queue(() => giveClue(word, number))
        }
        if (!commit && stage === 'guess' && value === 'pass' && guesses > 0)
          return queue(() => endTurn())
        if (!commit && stage === 'bonus' && value === 'skip')
          return queue(() => {
            stage = 'clue'
          })
        const index = Number(value)
        if (
          !/^(?:[0-9]|1[0-9]|2[0-4])$/.test(value) ||
          revealed.has(index) ||
          (stage !== 'guess' && stage !== 'enemy' && stage !== 'bonus') ||
          (stage === 'enemy' && key[index] !== 'blue') ||
          (stage === 'bonus' && key[index] !== active)
        )
          throw new Error('Carta non disponibile.')
        const select = () => queue(() => uncover(index))
        return commit ? commit(select) : select()
      },
      complete() {
        return !!pending || invalidRoster()
      },
      reveal() {
        if (result) return
        if (invalidRoster()) return finish()
        if (pending) pending()
        else skip()
        pending = undefined
      },
      view(id) {
        const master = isMaster(id)
        const canAnswer = allowed(id)
        return {
          kind: 'codenames',
          id: questionId,
          prompt: prompt(),
          detail,
          result,
          index: clues.length + (stage === 'clue' ? 1 : 0),
          count: 1,
          options: [],
          noSelf: false,
          canAnswer,
          canRevise: canAnswer && ['guess', 'enemy', 'bonus'].includes(stage),
          received: 0,
          expected: 1,
          code: {
            stage,
            active,
            canInvalidate: canInvalidate(id),
            mine: myTeam(id),
            master,
            coop,
            shared: shared?.name,
            teams: colors.map((color) => ({
              color,
              remaining: remaining(color),
              members: members[color].map((p) => p.name),
              master: masters[color]?.name,
            })),
            cards: words.map((word, i) => ({
              word,
              revealed: revealed.has(i),
              ...(revealed.has(i) || (master && stage !== 'roles') || result
                ? { identity: key[i] }
                : {}),
            })),
            clues: [...clues],
            guesses,
            limit,
            last,
            winner,
          },
        }
      },
    }
  },
}
