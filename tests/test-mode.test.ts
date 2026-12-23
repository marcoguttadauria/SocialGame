import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'

test('la modalità test isola la lobby e consente di completare i giochi originali', () => {
  const room = new Room(structuredClone(defaults))
  const occupied = new Room(structuredClone(defaults))
  occupied.join('Amico')
  assert.throws(() => occupied.startTest('infame', 1000))
  assert.throws(() => room.startTest('inesistente', 1000))
  for (const game of ['sputtanamento', 'botta_risposta', 'galleria_orrori', 'fabbrica_meme', 'preferiresti', 'bunny_hops', 'infame', 'finale']) {
    room.startTest(game, 1000)
    assert.equal(room.members.length, 4)
    assert.throws(() => room.join('Esterno'))
    let steps = 0
    while (room.phase !== 'GAME_OVER' && steps++ < 100) room.advanceTest(1000 + steps)
    assert.equal(room.phase, 'GAME_OVER', game)
  }
  room.endTest()
  assert.equal(room.phase, 'LOBBY')
  assert.equal(room.members.length, 0)
  assert.equal(room.testGame, undefined)
  room.join('Amico')
})

test('ogni giocatore virtuale può rispondere dalla propria vista', () => {
  const room = new Room(structuredClone(defaults))
  room.startTest('sputtanamento', 1000)
  room.advanceTest(1001)
  const id = room.view().question!.id
  for (const player of room.members) {
    const view = room.view(player.id).question!
    assert.equal(view.canAnswer, true)
    room.answer(player.id, id, view.options[0].id, 1002)
  }
  assert.equal(room.phase, 'PHASE_REVEAL')
})
