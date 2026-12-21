import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup(n = 4) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['infame']
  const room = new Room(cfg)
  for (let i = 0; i < n; i++) room.join(`Giocatore ${i}`)
  room.start(0)
  readyAll(room)
  return room
}
function advance(room: Room) {
  room.tick(room.deadline)
  room.tick(room.deadline)
}
function answer(room: Room, i: number, value: string) {
  room.answer(room.members[i].id, room.view().question!.id, value, room.deadline - 1)
}
function role(room: Room, i: number) {
  return room.view(room.members[i].id).question!.secretRole
}

test('ruoli segreti e guardone visibile soltanto al destinatario', () => {
  const room = setup()
  assert.equal(room.view().question!.secretRole, undefined)
  assert.equal(room.view().question!.detail, '')
  const spy = room.members.findIndex((_, i) => role(room, i) === 'Guardone')
  const wolf = room.members.findIndex((_, i) => role(room, i) === 'Infame')
  assert.throws(() => answer(room, spy, room.members[spy].id))
  answer(room, spy, room.members[wolf].id)
  assert.match(room.view(room.members[spy].id).question!.detail!, /: Infame/)
  assert.doesNotMatch(room.view().question!.detail!, /Infame/)
  advance(room)
  assert.equal(room.view().question!.prompt, 'Discussione')
  advance(room)
  for (let i = 0; i < 4; i++) answer(room, i, room.members[wolf].id)
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.equal(room.members[wolf].points, 40)
  assert.ok(room.members.filter((_, i) => i !== wolf).every((p) => p.points === 290))
  assert.match(room.view().question!.detail!, /Ruoli finali/)
})

test('la notte termina all’ultima conferma e il Guardone vede la sua scoperta', () => {
  const room = setup()
  const spy = room.members.find((_, i) => role(room, i) === 'Guardone')!
  const wolf = room.members.find((_, i) => role(room, i) === 'Infame')!
  const night = room.view().question!.id
  const nightDeadline = room.deadline
  room.answer(spy.id, night, wolf.id, 10100, true)
  for (const player of room.members.filter((player) => player !== spy))
    room.answer(player.id, night, 'ready', 10200)

  assert.equal(room.phase, 'PHASE_PLAY')
  assert.equal(room.deadline, nightDeadline)
  const confirmedAt = 10300
  room.answer(spy.id, night, null, confirmedAt)
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.equal(room.deadline, confirmedAt + room.cfg.match.timers.revealPerItemSec * 1000)
  assert.match(room.view(spy.id).question!.roleInfo!, /: Infame/)
  assert.equal(room.view().question!.roleInfo, undefined)
  assert.ok(room.deadline < nightDeadline)

  room.tick(room.deadline)
  assert.equal(room.view().question!.prompt, 'Discussione')
})

test('scambio determina ruoli finali e vittoria dello Scemo', () => {
  const room = setup(6)
  const swapper = room.members.findIndex((_, i) => role(room, i) === 'Scambiaruoli')
  const fool = room.members.findIndex((_, i) => role(room, i) === 'Scemo')
  const other = room.members.findIndex(
    (_, i) => i !== swapper && i !== fool && role(room, i) === 'Innocente',
  )
  answer(room, swapper, `${room.members[fool].id},${room.members[other].id}`)
  advance(room)
  advance(room)
  for (let i = 0; i < 6; i++) answer(room, i, room.members[other].id)
  assert.equal(room.members[other].points, 400)
  assert.ok(room.members.filter((_, i) => i !== other).every((p) => p.points === 0))
})

test('ballottaggio risolve la parità e assegna penalità AFK una sola volta', () => {
  const room = setup()
  const roles = room.members.map((_, i) => role(room, i))
  advance(room)
  advance(room)
  answer(room, 0, room.members[0].id)
  answer(room, 1, room.members[1].id)
  room.tick(room.deadline)
  assert.match(room.view().question!.detail!, /Ballottaggio/)
  room.tick(room.deadline)
  assert.equal(room.view().question!.prompt, 'Ballottaggio')
  assert.throws(() => answer(room, 0, room.members[2].id))
  for (let i = 0; i < 4; i++) answer(room, i, room.members[0].id)
  assert.equal(
    room.members[2].points,
    -100 +
      (roles[2] === 'Infame' && roles[0] !== 'Infame'
        ? 300
        : roles[0] === 'Infame' && roles[2] !== 'Infame'
          ? 290
          : 0),
  )
})
