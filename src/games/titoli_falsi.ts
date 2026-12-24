import type { Config, Deck } from '../config.ts'
import type { CommitChoice, Player, QuestionView, Outcome, Round } from './round.ts'
import { drawing } from '../drawing.ts'

export function fakeTitles(cfg: Config, players: Player[], deck: Deck): Round {
  const rules = cfg.games.galleria_orrori,
    prompts = new Map(players.map((p) => [p.id, deck.drawing()]))
  const submissions = new Map<string, string>(),
    fake = new Map<string, { id: string; text: string; author: string }>(),
    targets = new Map<string, string>()
  const realIds = new Map(players.map((p) => [p.id, deck.randomness.uuid()]))
  let stage: 'draw' | 'title_write' | 'title_vote' = 'draw',
    index = -1,
    id = '',
    result: QuestionView['result'],
    eligible: Player[] = [],
    votes = new Map<string, string>(),
    order: Player[] = []
  const active = () => players.filter((p) => !p.expired)
  function next() {
    result = undefined
    votes = new Map()
    if (!id) {
      id = deck.randomness.uuid()
      eligible = active()
      return true
    }
    if (stage === 'draw') {
      order = players.filter((p) => submissions.has(p.id))
      if (order.length < 2) return false
      for (const [i, p] of order.entries()) targets.set(p.id, order[(i + 1) % order.length].id)
      stage = 'title_write'
      eligible = active().filter((p) => targets.has(p.id))
      id = deck.randomness.uuid()
      return true
    }
    if (stage === 'title_write') {
      stage = 'title_vote'
      index = 0
    } else index++
    if (index >= order.length) return false
    const artist = order[index].id
    eligible = active().filter((p) => p.id !== artist && p.id !== fake.get(artist)?.author)
    id = deck.randomness.uuid()
    return true
  }
  function can(p?: string) {
    return (
      !!p &&
      !result &&
      eligible.some((x) => x.id === p) &&
      !(stage === 'draw'
        ? submissions.has(p)
        : stage === 'title_write'
          ? fake.has(targets.get(p)!)
          : votes.has(p))
    )
  }
  function opts() {
    const artist = order[index].id
    const f = fake.get(artist)
    const values = [
      { id: realIds.get(artist)!, label: prompts.get(artist)! },
      ...(f ? [{ id: f.id, label: f.text }] : []),
    ]
    return values.sort((a, b) => a.id.localeCompare(b.id))
  }
  function answer(p: string, value: string, commit: CommitChoice = (apply) => apply()) {
    if (!can(p)) throw new Error('Azione non disponibile.')
    if (stage === 'draw') submissions.set(p, drawing(value))
    else if (stage === 'title_write') {
      const text = value.trim()
      if (
        !text ||
        text.length > 180 ||
        text.toLocaleLowerCase() === prompts.get(targets.get(p)!)!.toLocaleLowerCase()
      )
        throw new Error('Scrivi un titolo falso diverso da quello reale.')
      fake.set(targets.get(p)!, { id: deck.randomness.uuid(), text, author: p })
    } else {
      if (!opts().some((o) => o.id === value)) throw new Error('Voto non valido.')
      commit(() => votes.set(p, value))
    }
  }
  function reveal() {
    if (result) return
    const outcomes: Record<string, Outcome> = {}
    function add(p: Player, delta: number, afk = false) {
      delta = Math.round(delta / 10) * 10
      p.points += delta
      const old = outcomes[p.id]?.delta ?? 0
      outcomes[p.id] = { delta: old + delta, afk, fast: false, streak: false }
    }
    if (stage === 'draw' || stage === 'title_write') {
      for (const p of eligible)
        if (stage === 'draw' ? !submissions.has(p.id) : !fake.has(targets.get(p.id)!))
          add(p, cfg.globalScoring.afkPenaltyPoints, true)
      result = { winners: [], totals: {}, outcomes, forfeit: false }
      return
    }
    const artist = order[index].id,
      f = fake.get(artist),
      correct = realIds.get(artist)!,
      totals: Record<string, number> = Object.fromEntries(opts().map((o) => [o.id, 0]))
    for (const choice of votes.values()) totals[choice]++
    for (const p of eligible) {
      const choice = votes.get(p.id)
      add(
        p,
        choice === undefined
          ? cfg.globalScoring.afkPenaltyPoints
          : choice === correct
            ? rules.guessRealTitlePoints
            : 0,
        choice === undefined,
      )
    }
    if (f) {
      const author = players.find((p) => p.id === f.author)!
      add(author, (totals[f.id] ?? 0) * rules.trickVoterPoints)
    }
    result = { winners: [correct], totals, outcomes, forfeit: false }
  }
  return {
    get duration() {
      return stage === 'draw'
        ? rules.drawTimeSec
        : stage === 'title_write'
          ? rules.fakeTitleWriteTimeSec
          : rules.voteTimeSec
    },
    next,
    answer,
    reveal,
    remove(id) {
      if (can(id)) eligible = eligible.filter(p => p.id !== id)
    },
    complete: () =>
      eligible.length > 0 &&
      (stage === 'draw'
        ? eligible.filter((p) => submissions.has(p.id)).length
        : stage === 'title_write'
          ? eligible.filter((p) => fake.has(targets.get(p.id)!)).length
          : votes.size) === eligible.length,
    view: (who) => {
      const target = who ? targets.get(who) : undefined
      const artist = order[index]?.id
      return {
        id,
        kind: stage,
        prompt:
          stage === 'draw'
            ? who
              ? (prompts.get(who) ?? 'Attendi.')
              : 'Disegnate sul telefono.'
            : stage === 'title_write'
              ? 'Inventa un titolo falso per questo disegno.'
              : 'Qual è il titolo originale?',
        drawing:
          stage === 'title_write'
            ? target
              ? submissions.get(target)
              : undefined
            : stage === 'title_vote'
              ? submissions.get(artist)
              : undefined,
        options: stage === 'title_vote' ? opts() : [],
        index: stage === 'title_vote' ? index + 1 : 1,
        count: stage === 'title_vote' ? order.length : 1,
        received: stage === 'draw' ? submissions.size : stage === 'title_write' ? fake.size : votes.size,
        expected: eligible.length,
        selected: who
          ? (stage === 'draw' && submissions.has(who)) ||
            (stage === 'title_write' && target && fake.has(target))
            ? 'inviato'
            : votes.get(who)
          : undefined,
        canAnswer: can(who),
        canRevise: stage === 'title_vote',
        noSelf: true,
        result,
      }
    },
  }
}
