import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { liveRandomness } from '../src/config.ts'
import { missions } from '../src/games/marea-missions.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup(n = 2, index = -1) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['alta_marea']
  cfg.games.alta_marea.mode = index === -1 ? 'base' : 'expert'
  let first = true
  const room = new Room(cfg, {
    ...liveRandomness,
    integer: (max) => {
      if (max === 36 && first && index >= 0) {
        first = false
        return index
      }
      return 0
    },
  })
  for (let i = 0; i < n; i++) room.join('Amico ' + i)
  room.start(0)
  readyAll(room)
  const view = (i: number) => room.view(room.members[i].id).question!
  const answer = (i: number, value: string) =>
    room.answer(room.members[i].id, view(i).id, value, room.deadline - 1)
  return { room, view, answer }
}

test('mani private, puntate in ordine e divieto di pareggio, Jolly e apertura della presa', () => {
  const { room, view, answer } = setup()
  assert.deepEqual(room.view().question!.tide!.hand, [])
  assert.deepEqual(view(0).tide!.hand, ['Jolly', '1', '2', '3', '4'])
  assert.throws(() => answer(1, '0'))
  answer(0, '2')
  assert.throws(() => answer(1, '3'))
  answer(1, '0')
  assert.throws(() => answer(0, 'J57'))
  assert.throws(() => answer(0, '8'))
  answer(0, 'J35')
  assert.equal(view(1).tide!.table[0].card, 'Jolly 35')
  answer(1, '6')
  assert.equal(view(1).tide!.table[0].taken, 1)
  room.tick(room.deadline)
  assert.throws(() => answer(0, 'J0'))
  answer(0, '1')
  answer(1, '5')
  room.tick(room.deadline)
  assert.equal(view(1).canAnswer, true)
})

test('8 giocatori, 36 missioni e chiusura a sei onde anche con scadenze automatiche', () => {
  assert.equal(missions.length, 36)
  for (const [index, m] of missions.entries()) {
    const { room, view } = setup(8, index)
    assert.equal(view(0).tide!.mission.name, m.name)
    assert.equal(view(0).tide!.mission.size, m.size)
    if (m.effect === 'forehead') {
      assert.equal(view(0).tide!.hand[0], '?')
      assert.ok(view(0).tide!.table[1].hand)
      assert.equal(room.view().question!.tide!.table[1].hand, undefined)
    } else assert.equal(new Set(room.members.flatMap((_, i) => view(i).tide!.hand)).size, m.size * 8)
    if (m.effect === 'memory' || m.effect === 'blind') {
      assert.equal(room.view().phaseDurationMs, m.effect === 'memory' ? 3000 : 5000)
      room.tick(room.deadline)
      assert.ok(view(0).tide!.hand.every((c) => c === '?'))
    }
    let steps = 0
    while (!view(0).tide!.finished && steps++ < 1000) room.tick(room.deadline)
    assert.ok(steps < 1000, m.name)
    const table = view(0).tide!.table
    assert.ok(table.some((p) => p.penalty >= 6))
    const min = Math.min(...table.map((p) => p.penalty))
    table.forEach((p, i) => assert.equal(room.members[i].points, p.penalty === min ? 300 : 0))
    room.tick(room.deadline)
    assert.equal(room.phase, 'ROUND_SCOREBOARD')
  }
})

test('puntata corretta senza onde, differenza in penalità e cambio mazziere', () => {
  const { room, view, answer } = setup()
  answer(0, '0')
  answer(1, '4')
  for (let i = 0; i < 5; i++) {
    room.tick(room.deadline)
    room.tick(room.deadline)
    if (i < 4) room.tick(room.deadline)
  }
  assert.deepEqual(
    view(0).tide!.table.map((p) => p.penalty),
    [0, 1],
  )
  room.tick(room.deadline)
  assert.equal(view(1).canAnswer, true)
  assert.equal(view(1).tide!.table[1].dealer, true)
})

test('il nono posto blocca salvataggio e avvio anche dopo una selezione valida', () => {
  const room = new Room(defaults)
  const host = room.join('Anna')
  const settings = {
    rounds: [{ game: 'alta_marea', seconds: { bidTimeSec: 10, playTimeSec: 10 } }],
    revealSec: 3,
  }
  const save = () => room.manage(host.id, { type: 'match_settings', settings }, 0)
  assert.throws(save, /Alta Marea/)
  for (let i = 1; i < 8; i++) {
    room.join('Amico ' + i)
    save()
  }
  const extra = room.join('Nono')
  assert.throws(save, /Alta Marea/)
  assert.throws(() => room.start(0), /Alta Marea/)
  assert.equal(room.phase, 'LOBBY')
  room.disconnect(extra.id, 0)
  assert.throws(() => room.start(1), /Alta Marea/)
  room.leave(extra.id)
  room.start(2)
  assert.equal(room.phase, 'ROUND_INTRO')
})

test('il minimo di una partita mista rispetta gli altri giochi', () => {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['alta_marea', 'obiezione']
  assert.equal(new Room(cfg).view().min, 3)
  cfg.match.roundOrder.push('trivia')
  assert.equal(new Room(cfg).view().min, 4)
})

function mission(effect: (typeof missions)[number]['effect']) {
  const index = missions.findIndex((m) => m.effect === effect)
  assert.ok(index >= 0)
  return setup(2, index)
}

test('Corrente scambia solo dopo entrambe le scelte e non rivela la carta ceduta', () => {
  const { answer, view, room } = mission('pass')
  answer(0, '0')
  answer(1, '0')
  answer(0, '0')
  assert.equal(view(1).tide!.table[0].hand, undefined)
  assert.equal(room.view().question!.selected, undefined)
  answer(1, '5')
  assert.deepEqual(view(0).tide!.hand, ['1', '2', '3', '5'])
  assert.deepEqual(view(1).tide!.hand, ['4', '6', '7', 'Jolly'])
})

test('Nebbia nasconde perfino le opzioni e chiede il valore del Jolly solo dopo la scelta', () => {
  const { room, view, answer } = mission('blind')
  room.tick(room.deadline)
  answer(0, '0')
  answer(1, '0')
  assert.deepEqual(
    view(0).options.map((o) => o.id),
    ['B0', 'B1', 'B2', 'B3'],
  )
  assert.throws(() => answer(0, 'J56'))
  answer(0, 'B0')
  assert.equal(view(0).tide!.stage, 'joker')
  answer(0, 'J56')
  answer(1, 'B0')
  assert.equal(view(1).tide!.table[0].taken, 1)
})

test('Riflusso, Onda unica e pareggio col Jolly', () => {
  const reverse = mission('reverse')
  reverse.answer(0, '0')
  reverse.answer(1, '0')
  reverse.answer(0, 'J0')
  reverse.answer(1, '5')
  assert.equal(reverse.view(0).tide!.table[0].taken, 1)
  const { view, answer } = mission('together')
  answer(0, '0')
  answer(1, '0')
  answer(1, '4')
  assert.equal(view(0).tide!.table[1].card, undefined)
  answer(0, 'J4')
  assert.equal(view(0).tide!.table[0].taken, 1)
})

test('In tandem somma gli scarti senza propagare le penalità', () => {
  const { room, view, answer } = mission('link')
  answer(0, '1')
  answer(1, '1')
  answer(0, '1')
  answer(1, '0')
  for (let i = 0; i < 11; i++) room.tick(room.deadline)
  assert.deepEqual(
    view(0).tide!.table.map((p) => p.penalty),
    [4, 4],
  )
})

test('Baratto lascia scegliere una carta a entrambi e riapre dal vincitore', () => {
  const { room, view, answer } = mission('swap')
  answer(0, '0')
  answer(1, '0')
  answer(0, '1')
  answer(1, '5')
  room.tick(room.deadline)
  answer(1, '0')
  answer(0, '0')
  answer(1, '6')
  assert.equal(view(1).canAnswer, true)
  assert.ok(view(1).tide!.hand.includes('Jolly'))
  assert.ok(view(0).tide!.hand.includes('6'))
})
