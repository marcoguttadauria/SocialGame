import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup() {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['bunny_hops']
  const room = new Room(cfg)
  for (const name of ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']) room.join(name)
  room.start(1000)
  readyAll(room, 1001)
  return room
}
function advance(room: Room) {
  room.tick(room.deadline)
}

test('tre prove, squadre equilibrate, carte riservate e punteggi individuali', () => {
  const room = setup()
  const seen = new Set<string>()
  for (let turn = 0; turn < 6; turn++) {
    const prep = room.view().question!
    assert.match(prep.prompt, /^Preparazione/)
    advance(room)
    advance(room)
    const host = room.view().question!
    const suggester = room.members.find((p) => room.view(p.id).question!.canAnswer)!
    assert.ok(suggester)
    const secret = room.view(suggester.id).question!
    assert.match(secret.detail!, /Carta: /)
    const card = secret.bunny?.card
    assert.ok(card)
    assert.equal(secret.bunny?.canUndo, false)
    assert.ok(!seen.has(card))
    seen.add(card)
    assert.ok(!host.detail!.includes(card))
    assert.equal(host.bunny?.card, undefined)
    for (const p of room.members.filter((p) => p.id !== suggester.id)) {
      const spectator = room.view(p.id).question!
      assert.ok(!spectator.detail!.includes(card))
      assert.equal(spectator.bunny?.card, undefined)
      assert.throws(() => room.answer(p.id, host.id, 'correct', room.deadline - 1))
    }
    if (turn % 2 === 0) {
      room.answer(suggester.id, host.id, 'correct', room.deadline - 1)
      assert.equal(room.view(suggester.id).question!.bunny?.canUndo, true)
      room.answer(suggester.id, host.id, 'undo', room.deadline - 1)
      assert.equal(room.view(suggester.id).question!.bunny?.canUndo, false)
      assert.throws(() => room.answer(suggester.id, host.id, 'undo', room.deadline - 1))
      room.answer(suggester.id, host.id, 'correct', room.deadline - 1)
    }
    advance(room)
    advance(room)
  }
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.ok(room.members.every((p) => p.points === 0 || p.points === 300))
  assert.ok(room.members.some((p) => p.points === 300))
  assert.ok(room.members.some((p) => p.points === 0))
})

test('senza risposte nessuno guadagna punti', () => {
  const room = setup()
  for (let i = 0; i < 24; i++) advance(room)
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.ok(room.members.every((p) => p.points === 0))
})
