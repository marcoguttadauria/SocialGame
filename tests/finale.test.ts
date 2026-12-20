import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup(n: number) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['finale']
  const room = new Room(cfg)
  for (let i = 0; i < n; i++) room.join(`Giocatore ${i}`).points = 1000 - i * 100
  room.start(0)
  readyAll(room)
  return room
}
function submit(room: Room, i: number, value: unknown) {
  room.answer(
    room.members[i].id,
    room.view().question!.id,
    typeof value === 'string' ? value : JSON.stringify(value),
    room.deadline - 1,
  )
}
function advance(room: Room) {
  room.tick(room.deadline)
  room.tick(room.deadline)
}

test('finalisti, limiti delle puntate, sabotaggio e punteggi', () => {
  const room = setup(7)
  const finalists = room.members.slice(0, 3)
  assert.deepEqual(
    room.view().question!.options.map((o) => o.id),
    finalists.map((p) => p.id),
  )
  assert.throws(() => submit(room, 0, { amount: 501 }))
  assert.throws(() =>
    submit(room, 3, { amount: 10, target: room.members[4].id, sabotage: finalists[0].id }),
  )
  for (let i = 0; i < 3; i++) submit(room, i, { amount: 100 })
  for (let i = 3; i < 7; i++)
    submit(room, i, { amount: 100, target: finalists[0].id, sabotage: finalists[0].id })
  assert.equal(room.phase, 'PHASE_REVEAL')
  room.tick(room.deadline)
  assert.match(room.view(finalists[0].id).question!.detail!, /dimezzato/)
  assert.equal(room.view(room.members[3].id).question!.canAnswer, false)
  // Riveliamo dopo le risposte; il risultato permette di verificare il premio rispetto alla carta estratta.
  for (let i = 0; i < 3; i++) submit(room, i, '0')
  const correct = room.view().question!.result!.winners[0] === '0'
  assert.equal(room.members[0].points, 1000 + (correct ? 250 : -100))
  assert.equal(room.members[1].points, 900 + (correct ? 400 : -100))
  assert.equal(room.members[3].points, 700 + (correct ? 100 : -100))
  advance(room)
  assert.equal(room.phase, 'GAME_OVER')
})

test('tutti giocano fino a sei e i pari merito passano la soglia', () => {
  assert.equal(setup(6).view().question!.options.length, 6)
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['finale']
  const room = new Room(cfg)
  for (let i = 0; i < 12; i++) room.join(`G ${i}`).points = i < 2 ? 200 : i < 5 ? 100 : 0
  room.start(0)
  readyAll(room)
  assert.equal(room.view().question!.options.length, 5)
})

test('scommessa restituita se il finalista non risponde e AFK applicato una sola volta', () => {
  const room = setup(7)
  submit(room, 3, { amount: 100, target: room.members[0].id, sabotage: room.members[1].id })
  advance(room)
  room.tick(room.deadline)
  assert.equal(room.members[0].points, 900)
  assert.equal(room.members[3].points, 700)
})
