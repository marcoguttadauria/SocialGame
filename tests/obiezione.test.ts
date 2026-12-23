import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import cards from '../obiezione.json' with { type: 'json' }
import { createDeck, validate } from '../src/config.ts'
import { parseDebateSettings } from '../src/match-settings.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function start(helps = 1, turns = 1) {
  const room = new Room(structuredClone(defaults))
  const [judge, a, b, c] = ['Ada', 'Bea', 'Ciro', 'Dario'].map((name) => room.join(name))
  const seconds = { assignTimeSec: 8, prepareTimeSec: 12, teamTimeSec: 60, verdictTimeSec: 10 }
  const debate = {
    pack: 'uncensored',
    target: 2,
    exchanges: 3,
    helps,
    lineup: { [judge.id]: 'judge', [a.id]: 'A', [c.id]: 'A', [b.id]: 'B' },
  }
  room.manage(
    judge.id,
    {
      type: 'match_settings',
      settings: {
        rounds: [{ game: 'obiezione', seconds, debate, turns }],
        transitionSec: 0,
        revealSec: 2,
      },
    },
    0,
  )
  room.start(0)
  readyAll(room, 100)
  const q = (player?: string) => room.view(player).question!
  const act = (who: string, value: string | null, draft = false) =>
    room.answer(who, q().id, value, room.deadline - 1, draft)
  const advance = () => room.tick(room.deadline)
  return { room, q, act, advance, judge, a, b, c }
}

test('Obiezione! · aiuto esclusivo, sei interventi, verdetto privato e seconda carta decisiva', () => {
  const { room, q, act, advance, judge, a, b, c } = start()
  const card = cards.uncensored.find((card) => card.claim === q().prompt)!
  assert.ok(card)
  assert.equal(q().debate!.judge, judge.id)
  assert.equal(room.deadline, 8100)
  assert.throws(() => act(a.id, 'A'))
  act(judge.id, 'B')
  assert.equal(room.view().phaseDurationMs, 12000)
  act(c.id, 'help')
  assert.throws(() => act(a.id, 'help'))
  assert.throws(() => act(b.id, 'help'))
  for (const id of [a.id, c.id]) assert.equal(q(id).debate!.hints?.attack, card.attack)
  for (const id of [b.id, judge.id, undefined])
    assert.ok(!JSON.stringify(room.view(id)).includes(card.defense))
  assert.equal(q().debate!.teams[0].helps, 0)
  act(judge.id, 'next')
  for (const [i, speaking] of ['B', 'A', 'B', 'A', 'B', 'A'].entries()) {
    assert.equal(q().debate!.speaking, speaking)
    assert.equal(q().debate!.exchange, Math.floor(i / 2) + 1)
    assert.equal(room.view().phaseDurationMs, 20000)
    assert.equal(q(a.id).debate!.hints?.defense, card.defense)
    assert.throws(() => act(b.id, 'next'))
    advance()
  }
  assert.equal(q().debate!.stage, 'verdict')
  assert.equal(q(a.id).debate!.hints, undefined)
  assert.throws(() => act(b.id, 'B'))
  act(judge.id, 'B', true)
  assert.equal(q().draft, undefined)
  act(judge.id, 'A', true)
  assert.equal(q(judge.id).draft, 'A')
  act(judge.id, null)
  assert.deepEqual(q().result?.totals, { A: 1, B: 0 })
  assert.deepEqual(
    room.members.map((p) => p.points),
    [50, 100, 0, 100],
  )
  advance()
  assert.notEqual(q().prompt, card.claim)
  act(judge.id, 'A')
  assert.equal(q(a.id).canAnswer, false)
  assert.equal(q(b.id).canAnswer, true)
  for (let i = 0; i < 7; i++) act(judge.id, 'next')
  act(judge.id, 'A', true)
  advance()
  assert.equal(q().debate!.finished, true)
  assert.deepEqual(
    room.members.map((p) => p.points),
    [100, 200, 0, 200],
  )
  advance()
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
})

test('Obiezione! · niente aiuti, due verdetti mancanti e ripartenza del turno', () => {
  const { room, q, advance, a, b } = start(0, 2)
  for (const first of ['A', 'B']) {
    advance()
    assert.equal(q().debate!.attacking, first)
    assert.equal(q(a.id).canAnswer, false)
    assert.equal(q(b.id).canAnswer, false)
    for (let i = 0; i < 8; i++) advance()
    assert.deepEqual(q().result?.winners, [])
    advance()
  }
  assert.equal(room.view().turnNumber, 2)
  assert.equal(q().index, 1)
  assert.deepEqual(
    room.members.map((p) => p.points),
    [0, 0, 0, 0],
  )
})

test('Obiezione! · squadre automatiche, rientro e scadenza del giudice', () => {
  for (const n of [3, 4, 5, 16]) {
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['obiezione']
    const room = new Room(cfg)
    for (let i = 0; i < n; i++) room.join('P' + i)
    room.start(0)
    readyAll(room, 1)
    const { judge, teams } = room.view().question!.debate!
    assert.equal(new Set([judge, ...teams.flatMap((t) => t.members)]).size, n)
    assert.ok(Math.abs(teams[0].members.length - teams[1].members.length) <= 1)
    room.disconnect(judge, 10)
    room.resume(room.members.find((p) => p.id === judge)!.token, 11)
    assert.ok(room.view(judge).question!.canAnswer)
    room.disconnect(judge, 12)
    room.tick(90013)
    assert.equal(room.view().question!.result?.forfeit, true)
    room.tick(room.deadline)
    assert.equal(room.phase, 'ROUND_SCOREBOARD')
  }
})

test('Obiezione! · limiti e ruoli non validi vengono rifiutati', () => {
  const base = defaults.games.obiezione
  for (const changes of [
    { target: 0 },
    { target: 11 },
    { exchanges: 4 },
    { helps: -1 },
    { helps: 1.5 },
    { pack: 'unknown' },
    { lineup: { a: 'judge', b: 'judge' } },
    { lineup: { a: 'A', b: 'A' } },
    { lineup: { z: 'B' } },
    { lineup: { a: 'D' } },
  ]) {
    assert.throws(() => parseDebateSettings({ ...base, ...changes }, ['a', 'b', 'c']))
  }
  const cfg = structuredClone(defaults)
  cfg.games.obiezione.teamTimeSec = 0
  assert.throws(() => validate(cfg))
})

test('Obiezione! · i mazzi condividono la pesca senza doppioni anche cambiando filtro', () => {
  const deck = createDeck()
  const all = [...cards.bar, ...cards.uncensored]
  const drawn = [deck.debate('bar'), deck.debate('uncensored')]
  assert.ok(cards.bar.includes(drawn[0]))
  assert.ok(cards.uncensored.includes(drawn[1]))
  while (drawn.length < all.length) drawn.push(deck.debate('mixed'))
  assert.equal(new Set(drawn.map((c) => c.claim)).size, all.length)
  assert.ok(cards.bar.includes(deck.debate('bar')))
})

test('Obiezione! · il turno predefinito finisce sul 5 a 4 anche in modalità test', () => {
  const room = new Room(structuredClone(defaults))
  room.startTest('obiezione', 100)
  room.advanceTest(110)
  const judge = room.view().question!.debate!.judge
  const seen = new Set<string>()
  for (let i = 0; i < 9; i++) {
    const card = room.view().question!
    assert.equal(card.debate?.judge, judge)
    assert.ok(cards.bar.some((c) => c.claim === card.prompt))
    seen.add(card.prompt)
    for (let phase = 0; phase < 8; phase++) {
      if (phase >= 2) assert.equal(room.view().phaseDurationMs, 40000)
      room.tick(room.deadline)
    }
    const verdict = room.view(judge).question!
    assert.equal(verdict.debate!.stage, 'verdict')
    room.answer(judge, verdict.id, i % 2 ? 'B' : 'A', room.deadline - 1)
    assert.equal(room.view().question!.debate!.finished, i === 8)
    if (i === 8) assert.deepEqual(room.view().question!.result!.totals, { A: 5, B: 4 })
    room.tick(room.deadline)
  }
  assert.equal(seen.size, 9)
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
})
