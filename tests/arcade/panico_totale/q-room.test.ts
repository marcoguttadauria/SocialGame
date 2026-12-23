import assert from 'node:assert/strict'
import { test } from 'node:test'
import defaults from '../../../config.default.json' with { type: 'json' }
import { Room } from '../../../src/room.ts'
import { readyAll } from '../../helpers.ts'
import { fixedRandomness } from '../core/harness.ts'

const start = 10_000

function makeRoom(size: number) {
  const config = structuredClone(defaults)
  config.match.roundOrder = ['panico_totale']
  const room = new Room(config, fixedRandomness([1, ...Array(25).fill(0)]))
  for (let i = 1; i <= size; i++) room.join(`Controller QA ${String(i).padStart(2, '0')}`)
  room.start(start, false)
  readyAll(room, start)
  return room
}

test('Q G03 · gruppi da 4, 5 e 16, con scadenza inclusiva e un accredito', () => {
  for (const size of [4, 5, 16]) {
    const room = makeRoom(size)
    const [a, b, c] = room.members
    const { roundId, stageId, public: opening } = room.view().question!.arcade!
    assert.equal(opening.kind, 'schiaccia')
    const action = { type: 'tap', x: 800, y: 500 }
    assert.equal(room.arcadeInput(a.id, { roundId, stageId, seq: 1, action }, start + 5999), true)
    assert.equal(room.arcadeInput(a.id, { roundId, stageId, seq: 1, action }, start + 5999), false)
    assert.equal(room.arcadeInput(b.id, { roundId, stageId, seq: 1, action }, start + 6000), false)
    assert.equal(room.arcadeInput(c.id, { roundId, stageId, seq: 1, action }, start + 6001), false)
    assert.equal(room.view().players.length, size)
    assert.equal(room.view().question!.arcade!.public.phase, 'break')
    room.tick(start + 53400)
    assert.equal(room.view().question!.result!.outcomes[a.id].delta, 60)
    room.round!.reveal()
    assert.equal(a.points, 60)
    assert.equal(b.points, 0)
    assert.equal(c.points, 0)
  }
})

test('Q G03 · pausa, rientro dell’host entro la tolleranza e scadenza di un altro telefono', () => {
  const room = makeRoom(5)
  const [host, other] = room.members
  const matchNumber = room.view().matchNumber
  room.manage(host.id, { type: 'pause', matchNumber }, start + 100)
  room.disconnect(host.id, start + 200)
  room.resume(host.token, start + 220)
  assert.equal(room.view(host.id).isHost, true)
  room.disconnect(other.id, start + 230)
  const expiry = start + 230 + 1000 * room.cfg.match.timers.reconnectGraceSec
  room.tick(expiry)
  assert.throws(() => room.resume(other.token, expiry), /scaduta/)
  assert.equal(room.view().question!.arcade!.elapsedMs, 100)
  room.manage(host.id, { type: 'unpause', matchNumber }, expiry + 1)
  assert.equal(room.view().phase, 'PHASE_PLAY')
  assert.equal(room.arcadeWakeAt(), expiry + 5901)
})

test('Q G03 · chiusura da host durante azione, rivelazione e classifica', () => {
  for (const phase of ['PHASE_PLAY', 'PHASE_REVEAL', 'ROUND_SCOREBOARD']) {
    const room = makeRoom(4)
    const [host] = room.members
    const { roundId, stageId } = room.view().question!.arcade!
    const action = { type: 'tap', x: 200, y: 500 }
    assert.equal(room.arcadeInput(host.id, { roundId, stageId, seq: 1, action }, start), true)
    if (phase !== 'PHASE_PLAY') room.tick(start + 53400)
    if (phase === 'ROUND_SCOREBOARD') room.tick(room.deadline)
    assert.equal(room.phase, phase)
    room.manage(host.id, { type: 'end_match', matchNumber: room.view().matchNumber }, start + 60000)
    assert.equal(room.phase, 'LOBBY')
    assert.equal(room.deadline, 0)
    assert.equal(room.arcadeWakeAt(), null)
    assert.ok(room.members.every(({ points }) => points === 0))
    room.start(start + 61000, false)
    readyAll(room, start + 61000)
    assert.notEqual(room.view().question!.arcade!.roundId, roundId)
    assert.equal(room.arcadeInput(host.id, { roundId, stageId, seq: 2, action }, start + 61000), false)
  }
})
