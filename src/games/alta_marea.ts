import type { Game, QuestionView, Choice } from './round.ts'
import { missions, training, type Mission } from './marea-missions.ts'

type Stage = 'preview' | 'bid' | 'pass' | 'link' | 'play' | 'joker' | 'pick' | 'swap'
export interface TideView {
  mission: Mission
  stage: Stage
  hand: string[]
  finished: boolean
  table: {
    name: string
    bid?: number
    taken: number
    card?: string
    won: boolean
    penalty: number
    change?: number
    hand?: string[]
    linked?: string
    dealer: boolean
  }[]
}
const label = (n: number) => (n === 0 ? 'Jolly' : String(n))
const choice = (id: string, label: string): Choice => ({ id, label })
const ranks = Array.from({ length: 57 }, (_, i) => choice('J' + i, 'Jolly ' + i))

export const altaMarea: Game = {
  title: 'Alta Marea',
  create(cfg, players, deck) {
    const rules = cfg.games.alta_marea
    const draw = <T>(pile: T[]) => pile.splice(deck.randomness.integer(pile.length), 1)[0]
    const seats = players.map((player) => ({
      player,
      hand: [] as number[],
      bid: undefined as number | undefined,
      taken: 0,
      penalty: 0,
      extra: 0,
      change: undefined as number | undefined,
      linked: undefined as number | undefined,
      outgoing: [] as number[],
    }))
    const n = seats.length
    let pile: Mission[] = []
    let mission = training
    let stage: Stage = 'bid'
    let dealer = -1,
      actor = 0,
      handNo = 0,
      trick = 0,
      size = 0
    let partner = -1,
      winner = -1
    let questionId = ''
    let result: QuestionView['result']
    let finished = false,
      show = false
    let stock: number[] = []
    const played = new Map<number, string>()
    let choices = new Map<number, string>()
    let previousBid: number | undefined
    const nextSeat = (i: number) => (i + 1) % n
    const effect = () => mission.effect
    const visibleCard = (value: string) => value.replace('J', 'Jolly ')
    function deal() {
      if (!pile.length) pile = missions.filter((m) => rules.mode === 'expert' || !m.expert)
      mission = rules.mode === 'base' ? training : draw(pile)
      size = mission.size + Number(effect() === 'draw')
      stock = Array.from({ length: 56 }, (_, i) => i)
      handNo++
      dealer = nextSeat(dealer)
      actor = dealer
      trick = 1
      winner = partner = -1
      previousBid = undefined
      played.clear()
      for (const s of seats) {
        s.hand = Array.from({ length: mission.size }, () => draw(stock))
        s.bid = s.change = s.linked = undefined
        s.extra = s.taken = 0
        s.outgoing = []
      }
      stage = effect() === 'memory' || effect() === 'blind' ? 'preview' : 'bid'
    }
    function actors() {
      if (stage === 'preview') return []
      if (stage === 'swap') return [winner, partner]
      if (stage === 'pass' || stage === 'link' || (stage === 'play' && effect() === 'together'))
        return seats.map((_, i) => i)
      return [actor]
    }
    function options(i: number): Choice[] {
      const s = seats[i]
      if (stage === 'bid') {
        const last = nextSeat(i) === dealer
        const sum = seats.reduce((total, x) => total + (x.bid ?? 0), 0)
        return Array.from({ length: size + 1 }, (_, v) => v)
          .filter(
            (v) =>
              !(last && sum + v === size) &&
              !(effect() === 'ban' && v === mission.value) &&
              !(effect() === 'unique' && v === previousBid),
          )
          .map((v) => choice(String(v), String(v)))
      }
      if (stage === 'pick' || stage === 'link')
        return seats.flatMap((other, j) => (i === j ? [] : [choice(String(j), other.player.name)]))
      if (stage === 'joker') return ranks
      if (stage === 'play' && effect() === 'blind')
        return s.hand.map((_, j) => choice('B' + j, '? ' + (j + 1)))
      const numbers = s.hand.filter(Boolean)
      return s.hand.flatMap((v) => {
        if (stage === 'play' && v === 0) return ranks
        if (
          stage === 'play' &&
          effect() === 'extreme' &&
          v !== Math.min(...numbers) &&
          v !== Math.max(...numbers)
        )
          return []
        return [choice(String(v), label(v))]
      })
    }
    function take(i: number, value: string) {
      const hand = seats[i].hand
      const index = value.startsWith('B')
        ? Number(value.slice(1))
        : hand.indexOf(value.startsWith('J') ? 0 : Number(value))
      return hand.splice(index, 1)[0]
    }
    function passCards() {
      const offset = mission.value! > 0 ? 1 : n - 1
      const bundles = seats.map((s) => (effect() === 'rotate' ? s.hand.splice(0) : s.outgoing.splice(0)))
      bundles.forEach((bundle, i) => seats[(i + offset) % n].hand.push(...bundle))
    }
    function score() {
      const errors = seats.map((s) => Math.abs(s.taken - s.bid!))
      seats.forEach((s, i) => {
        const change =
          effect() === 'refund' && !errors[i]
            ? -Math.min(s.penalty, s.bid!)
            : errors[i] + s.extra + (s.linked === undefined ? 0 : errors[s.linked])
        s.change = change
        s.penalty += change
      })
      finished = seats.some((s) => s.penalty >= 6)
      if (!finished) return
      const eligible = seats.filter((s) => !s.player.expired)
      const min = Math.min(...eligible.map((s) => s.penalty))
      for (const s of seats) {
        const delta = !s.player.expired && s.penalty === min ? 300 : 0
        s.player.points += delta
        if (delta) result!.winners.push(s.player.id)
        result!.outcomes[s.player.id] = { delta, afk: s.player.expired, fast: false, streak: false }
      }
    }
    function resolveTrick() {
      let best = effect() === 'reverse' ? Infinity : -Infinity
      let reef = false
      for (const [i, value] of played) {
        const rank = Number(value.replace('J', ''))
        if (rank >= 3 && rank <= 8) reef = true
        if (effect() === 'reverse' ? rank < best : rank > best) {
          winner = i
          best = rank
        }
      }
      const seat = seats[winner]
      seat.taken++
      if (
        (effect() === 'reef' && reef) ||
        (effect() === 'edge' &&
          ((trick === 1 && mission.value! & 1) || (trick === size && mission.value! & 2)))
      )
        seat.extra++
      if (trick === size) score()
      show = true
    }
    function startTrick() {
      trick++
      actor = winner
      played.clear()
      stage = 'play'
    }
    // Postpone changes of stage until the room has shown the completed trick.
    let advance = deal
    function resolve() {
      const get = (i: number) => choices.get(i)!
      switch (stage) {
        case 'preview':
          advance = () => {
            stage = 'bid'
          }
          return
        case 'bid':
          previousBid = seats[actor].bid = Number(get(actor))
          advance = () => {
            actor = nextSeat(actor)
            if (actor !== dealer) return
            if (effect() === 'rotate') passCards()
            if (effect() === 'draw') for (const s of seats) s.hand.push(draw(stock))
            stage = effect() === 'pass' ? 'pass' : effect() === 'link' ? 'link' : 'play'
          }
          return
        case 'pass':
          seats.forEach((s, i) => s.outgoing.push(take(i, get(i))))
          advance = () => {
            if (seats[0].outgoing.length === Math.abs(mission.value!)) {
              passCards()
              stage = 'play'
            }
          }
          return
        case 'link':
          seats.forEach((s, i) => (s.linked = Number(get(i))))
          advance = () => {
            stage = 'play'
          }
          return
        case 'pick':
          partner = Number(get(winner))
          advance = () => {
            stage = 'swap'
          }
          return
        case 'swap': {
          const a = take(winner, get(winner)),
            b = take(partner, get(partner))
          seats[winner].hand.push(b)
          seats[partner].hand.push(a)
          advance = startTrick
          return
        }
        case 'play':
          for (let offset = 0; offset < (effect() === 'together' ? n : 1); offset++) {
            const i = (actor + offset) % n
            const value = get(i)
            const card = take(i, value)
            if (!card && effect() === 'blind') {
              advance = () => {
                stage = 'joker'
              }
              return
            }
            played.set(i, card ? String(card) : value)
          }
          break
        case 'joker':
          played.set(actor, get(actor))
          break
      }
      if (played.size < n) {
        advance = () => {
          actor = nextSeat(actor)
          stage = 'play'
        }
        return
      }
      resolveTrick()
      advance =
        trick === size
          ? deal
          : effect() === 'swap'
            ? () => {
                stage = 'pick'
                actor = winner
              }
            : startTrick
    }
    function canAnswer(i: number) {
      return !result && i >= 0 && !seats[i].player.expired && actors().includes(i) && !choices.has(i)
    }
    function prompt() {
      if (finished)
        return (
          'Vince chi ha meno onde · ' +
          seats
            .filter((s) => result!.winners.includes(s.player.id))
            .map((s) => s.player.name)
            .join(', ')
        )
      if (show) return seats[winner].player.name + ' vince la presa'
      const name = seats[actor].player.name
      switch (stage) {
        case 'preview':
          return 'Memorizza la mano'
        case 'bid':
          return name + ' · Quante prese?'
        case 'pass':
          return 'Scegli una carta da passare'
        case 'link':
          return 'Scegli il tuo compagno'
        case 'pick':
          return name + ' · Con chi scambi?'
        case 'swap':
          return (
            seats[winner].player.name + ' e ' + seats[partner].player.name + ' · Scambiate una carta'
          )
        case 'joker':
          return name + ' · Dai un valore al Jolly'
        case 'play':
          return effect() === 'together' ? 'Giocate insieme' : name + ' · Gioca una carta'
      }
    }
    return {
      get duration() {
        if (stage === 'preview') return effect() === 'memory' ? 3 : 5
        if (actors().every((i) => seats[i].player.expired)) return 0.5
        return stage === 'bid' ? rules.bidTimeSec : rules.playTimeSec
      },
      get skipReveal() {
        return !show
      },
      completeOnExpiry: true,
      next() {
        if (finished) return false
        result = undefined
        show = false
        choices = new Map()
        advance()
        questionId = deck.randomness.uuid()
        return true
      },
      answer(id, value, commit = (apply) => apply()) {
        const i = seats.findIndex((s) => s.player.id === id)
        if (!canAnswer(i) || !options(i).some((o) => o.id === value))
          throw new Error('Scelta non valida.')
        commit(() => choices.set(i, value))
      },
      complete() {
        return stage !== 'preview' && actors().every((i) => !canAnswer(i))
      },
      reveal() {
        if (result) return
        for (const i of actors()) if (!choices.has(i)) choices.set(i, options(i)[0].id)
        result = { winners: [], totals: {}, outcomes: {}, forfeit: false }
        resolve()
      },
      view(id) {
        const me = seats.findIndex((s) => s.player.id === id)
        const hidden =
          stage !== 'preview' &&
          (effect() === 'blind' ||
            (stage === 'bid' &&
              (effect() === 'memory' || (effect() === 'forehead' && seats[me]?.bid === undefined))))
        const hand = seats[me]?.hand ?? []
        const enabled = canAnswer(me)
        return {
          id: questionId,
          kind: 'alta_marea',
          index: trick,
          count: size,
          category: 'Mano ' + handNo,
          prompt: prompt(),
          canRevise: true,
          canAnswer: enabled,
          noSelf: false,
          selected: choices.get(me),
          received: choices.size,
          expected: actors().length,
          options: enabled ? options(me) : [],
          tide: {
            stage,
            mission,
            finished,
            hand: hand.map((v) => (hidden ? '?' : label(v))),
            table: seats.map((s, i) => ({
              name: s.player.name,
              bid: s.bid,
              taken: s.taken,
              dealer: i === dealer,
              card: played.has(i) ? visibleCard(played.get(i)!) : undefined,
              won: show && winner === i,
              penalty: s.penalty,
              change: s.change,
              linked: s.linked === undefined ? undefined : seats[s.linked].player.name,
              hand:
                (effect() === 'open' && stage !== 'bid') ||
                (effect() === 'forehead' && stage === 'bid' && me >= 0 && i !== me)
                  ? s.hand.map(label)
                  : undefined,
            })),
          },
          result,
        }
      },
    }
  },
}
