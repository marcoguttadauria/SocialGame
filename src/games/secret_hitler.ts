// Adattamento di Secret Hitler, CC BY-NC-SA 4.0. Crediti e modifiche in regole.md.
import type { Choice, Game, Player, QuestionView } from './round.ts'
import { playerLimitError } from '../match-settings.ts'

type Party = 'Liberale' | 'Fascista'
type Role = Party | 'Hitler'
type Power = 'investigate' | 'special' | 'peek' | 'execute'
type Stage = 'roles' | 'nominate' | 'vote' | 'discard' | 'enact' | 'veto' | Power | 'report' | 'result'
type Ballot = { government: string; passed: boolean; votes: { name: string; yes: boolean }[] }

export interface ParliamentView {
  stage: Stage
  president: string
  chancellor?: string
  special: boolean
  liberal: number
  fascist: number
  failures: number
  powers: (Power | null)[]
  draw: number
  discarded: number
  roster: { name: string; dead: boolean; investigated: boolean; blocked: boolean; role?: Role }[]
  ballot?: Ballot
  history: string[]
  identity?: { role: Role; allies: string[] }
  peek?: Party[]
  report?: string
  eliminated: boolean
}

export const secretHitler: Game = {
  title: 'Secret Hitler',
  create(_cfg, players, deck) {
    const n = players.length
    const error = playerLimitError('secret_hitler', n)
    if (error) throw new Error(error)
    function shuffle<T>(cards: T[]) {
      for (let i = cards.length - 1; i > 0; i--) {
        const j = deck.randomness.integer(i + 1)
        ;[cards[i], cards[j]] = [cards[j], cards[i]]
      }
      return cards
    }
    const fascists = Math.floor((n - 3) / 2)
    const roles = shuffle<Role>([
      'Hitler',
      ...Array(fascists).fill('Fascista'),
      ...Array(n - fascists - 1).fill('Liberale'),
    ])
    const role = (p: Player) => roles[players.indexOf(p)]
    const party = (p: Player): Party => (role(p) === 'Liberale' ? 'Liberale' : 'Fascista')
    const powers: ParliamentView['powers'] = [
      n >= 9 ? 'investigate' : null,
      n >= 7 ? 'investigate' : null,
      n >= 7 ? 'special' : 'peek',
      'execute',
      'execute',
      null,
    ]
    let draw = shuffle<Party>([...Array(6).fill('Liberale'), ...Array(11).fill('Fascista')])
    const discarded: Party[] = []
    let hand: Party[] = []
    let liberal = 0,
      fascist = 0,
      failures = 0,
      election = 1
    let president = players[deck.randomness.integer(n)]
    let chancellor: Player | undefined
    let last: { president: Player; chancellor: Player } | undefined
    let resumeAfter: Player | undefined
    let vetoDenied = false
    const dead = new Set<Player>(),
      investigated = new Set<Player>()
    const living = () => players.filter((p) => !dead.has(p))
    const blocked = (p: Player) => p === last?.chancellor || (n - dead.size > 5 && p === last?.president)
    const interrupted = () => players.some((p) => p.expired)
    let stage: Stage = 'roles'
    let questionId = ''
    const answers = new Map<Player, string>()
    let ballot: Ballot | undefined
    const history: string[] = []
    let report = ''
    let result: QuestionView['result']
    let verdict = ''
    const record = (text: string) => history.unshift(election + ' · ' + text)
    function finish(reason: string, winner?: Party) {
      stage = 'result'
      verdict =
        winner === 'Liberale'
          ? 'Vincono i liberali!'
          : winner
            ? 'Vincono i fascisti!'
            : 'Partita annullata'
      record(reason)
      result = { winners: [], outcomes: {}, totals: {}, forfeit: !winner }
      for (const p of players) {
        const delta = party(p) === winner ? 300 : 0
        if (delta) result.winners.push(p.id)
        p.points += delta
        result.outcomes[p.id] = { delta, afk: false, fast: false, streak: false }
      }
    }

    function nextElection(special?: Player) {
      election++
      if (special) {
        resumeAfter = president
        president = special
      } else {
        // The special election borrows the presidency for exactly one election.
        let index = players.indexOf(resumeAfter ?? president)
        do {
          index = (index + 1) % n
        } while (dead.has(players[index]))
        president = players[index]
        resumeAfter = undefined
      }
      chancellor = undefined
      vetoDenied = false
      stage = 'nominate'
    }
    function refill() {
      if (draw.length < 3) draw = shuffle(draw.concat(discarded.splice(0)))
    }
    function enact(policy: Party, chaos = false) {
      failures = 0
      record((chaos ? 'Caos! ' : '') + 'Approvata una legge ' + policy.toLowerCase() + '.')
      if (policy === 'Liberale') liberal++
      else fascist++
      if (liberal === 5 || fascist === 6)
        return finish(
          liberal === 5 ? 'Cinque leggi liberali approvate.' : 'Sei leggi fasciste approvate.',
          policy,
        )
      refill()
      const power = !chaos && policy === 'Fascista' && powers[fascist - 1]
      if (power) stage = power
      else nextElection()
    }
    function failElection() {
      failures++
      if (failures < 3) return nextElection()
      last = undefined
      enact(draw.shift()!, true)
    }
    function tally() {
      const votes = living().map((p) => ({ name: p.name, yes: answers.get(p) === 'yes' }))
      const yes = votes.filter((v) => v.yes).length
      const passed = yes > votes.length / 2
      const government = president.name + ' / ' + chancellor!.name
      ballot = { government, passed, votes }
      record(
        government +
          (passed ? ' · Fiducia' : ' · Respinto') +
          ' (' +
          yes +
          ' sì, ' +
          (votes.length - yes) +
          ' no)',
      )
      if (!passed) return failElection()
      last = { president, chancellor: chancellor! }
      if (fascist >= 3 && role(chancellor!) === 'Hitler')
        return finish(chancellor!.name + ' è Hitler ed è stato eletto Cancelliere.', 'Fascista')
      hand = draw.splice(0, 3)
      stage = 'discard'
    }

    function act(choice: string) {
      const target = () => players.find((p) => p.id === choice)!
      switch (stage) {
        case 'roles':
          stage = 'nominate'
          break
        case 'nominate':
          chancellor = target()
          stage = 'vote'
          break
        case 'vote':
          tally()
          break
        case 'discard':
          discarded.push(...hand.splice(Number(choice), 1))
          stage = 'enact'
          break
        case 'enact': {
          if (choice === 'veto') {
            stage = 'veto'
            break
          }
          const [policy] = hand.splice(Number(choice), 1)
          discarded.push(...hand.splice(0))
          enact(policy)
          break
        }
        case 'veto':
          if (choice === 'yes') {
            discarded.push(...hand.splice(0))
            record('Veto accolto. Nessuna legge votata.')
            refill()
            failElection()
          } else {
            vetoDenied = true
            stage = 'enact'
            record('Veto respinto. Il Cancelliere deve scegliere una legge.')
          }
          break
        case 'investigate':
          investigated.add(target())
          record(president.name + ' ha indagato su ' + target().name + '.')
          report = target().name + ' · Partito ' + party(target()).toLowerCase()
          stage = 'report'
          break
        case 'report':
        case 'peek':
          nextElection()
          break
        case 'special':
          record('Elezione speciale affidata a ' + target().name + '.')
          nextElection(target())
          break
        case 'execute':
          dead.add(target())
          if (role(target()) === 'Hitler')
            return finish(target().name + ' era Hitler. Esecuzione riuscita.', 'Liberale')
          record(target().name + ' è fuori gioco. Non era Hitler.')
          nextElection()
          break
      }
    }
    const everyone = () => stage === 'roles' || stage === 'vote'
    const actor = () => (stage === 'enact' ? chancellor! : president)
    function choices(p: Player): Choice[] {
      if (result || dead.has(p) || answers.has(p) || interrupted() || (!everyone() && p !== actor()))
        return []
      switch (stage) {
        case 'roles':
        case 'report':
        case 'peek':
          return [{ id: 'seen', label: 'Ho letto' }]
        case 'vote':
          return [
            { id: 'yes', label: 'Sì' },
            { id: 'no', label: 'No' },
          ]
        case 'veto':
          return [
            { id: 'yes', label: 'Accetta il veto' },
            { id: 'no', label: 'Rifiuta il veto' },
          ]
        case 'discard':
        case 'enact': {
          const options: Choice[] = hand.map((label, i) => ({ id: String(i), label }))
          if (stage === 'enact' && fascist === 5 && !vetoDenied)
            options.push({ id: 'veto', label: 'Chiedi il veto' })
          return options
        }
        default:
          return living()
            .filter(
              (t) =>
                t !== president &&
                !(stage === 'nominate' && blocked(t)) &&
                !(stage === 'investigate' && investigated.has(t)),
            )
            .map(({ id, name }) => ({ id, label: name }))
      }
    }
    function prompt() {
      switch (stage) {
        case 'roles':
          return 'Scopri il tuo ruolo in segreto'
        case 'nominate':
          return president.name + ' sceglie il Cancelliere'
        case 'vote':
          return 'Fiducia al governo?'
        case 'discard':
          return president.name + ' scarta una legge'
        case 'enact':
          return chancellor!.name + ' sceglie la legge da approvare'
        case 'veto':
          return president.name + ' decide sul veto'
        case 'special':
          return president.name + ' sceglie il prossimo Presidente'
        case 'investigate':
          return president.name + ' sceglie su chi indagare'
        case 'report':
          return president.name + ' verifica il partito'
        case 'peek':
          return president.name + ' esamina le prossime tre leggi'
        case 'execute':
          return president.name + ' sceglie chi eliminare'
        case 'result':
          return verdict
      }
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
        const p = players.find((p) => p.id === id)
        if (!p || !choices(p).some((o) => o.id === value)) throw new Error('Scelta non disponibile.')
        const apply = () => {
          answers.set(p, value)
        }
        if (commit) commit(apply)
        else apply()
      },
      complete() {
        return interrupted() || answers.size === (everyone() ? n - dead.size : 1)
      },
      reveal() {
        if (result) return
        if (interrupted()) return finish('Un giocatore ha lasciato la partita. Nessun punto assegnato.')
        // Only the test console can skip outstanding decisions.
        for (const p of everyone() ? living() : [actor()]) {
          if (!answers.has(p)) answers.set(p, choices(p)[0].id)
        }
        act(answers.get(actor())!)
        answers.clear()
      },
      view(id) {
        const me = players.find((p) => p.id === id)
        const options = me ? choices(me) : []
        const knows = me && (role(me) === 'Fascista' || (role(me) === 'Hitler' && n <= 6))
        return {
          kind: 'secret_hitler',
          id: questionId,
          prompt: prompt(),
          result,
          options,
          index: election,
          count: 1,
          noSelf: false,
          canAnswer: !!options.length,
          canRevise: options.length > 1,
          received: answers.size,
          expected: everyone() ? n - dead.size : 1,
          parliament: {
            stage,
            president: president.name,
            chancellor: chancellor?.name,
            special: !!resumeAfter,
            liberal,
            fascist,
            failures,
            powers,
            draw: draw.length,
            discarded: discarded.length,
            ballot,
            history: history.slice(0, 20),
            roster: players.map((p) => ({
              name: p.name,
              dead: dead.has(p),
              investigated: investigated.has(p),
              blocked: blocked(p),
              role: result ? role(p) : undefined,
            })),
            identity:
              me && !result
                ? {
                    role: role(me),
                    allies: knows
                      ? players
                          .filter((p) => p !== me && party(p) === 'Fascista')
                          .map((p) => p.name + ' · ' + role(p))
                      : [],
                  }
                : undefined,
            eliminated: !!me && dead.has(me),
            peek: stage === 'peek' && me === president ? draw.slice(0, 3) : undefined,
            report: stage === 'report' && me === president ? report : undefined,
          },
        }
      },
    }
  },
}
