import assert from 'node:assert/strict'
import { test } from 'node:test'
import views from './views.json' with { type: 'json' }
import { captureViews, send, startedAt, startRoom } from './harness.ts'

test('G03 · il dito della prova precedente e i pacchetti tardivi non invalidano Non toccare', () => {
  const room = startRoom([5])
  const [a, b, c, d] = room.members
  const oldStage = room.view().question!.arcade!.stageId
  assert.equal(send(room, a.id, 0, 1, { type: 'down' }), true)
  assert.equal(send(room, b.id, 0, 1, { type: 'down' }), true)
  assert.equal(send(room, a.id, 2700, 2, { type: 'up' }), true)
  assert.equal(send(room, b.id, 6000, 2, { type: 'up' }, oldStage), false)
  assert.equal(send(room, b.id, 6600, 2, { type: 'down' }, oldStage), false)
  assert.equal(send(room, b.id, 6601, 2, { type: 'up' }), false)
  assert.equal(room.view().question!.arcade!.public.kind, 'non_toccare')
  assert.equal(room.view(b.id).question!.arcade!.personal?.lastSeq, 1)
  assert.equal(room.view(b.id).question!.arcade!.personal?.data.outcome, null)
  assert.equal(room.phase, 'PHASE_PLAY')
  room.advanceTest(startedAt + 12600)
  assert.equal(room.phase, 'PHASE_REVEAL')
  const result = room.view().question!.result!
  assert.deepEqual(result.totals, { [a.id]: 2, [b.id]: 1, [c.id]: 0, [d.id]: 0 })
  assert.deepEqual(result.winners, [a.id])
  assert.deepEqual(result.outcomes[c.id], { delta: 0, afk: true, fast: false, streak: false })
  assert.deepEqual(
    room.members.map(({ points }) => points),
    [60, 30, 0, 0],
  )
  room.round!.reveal()
  assert.deepEqual(
    room.members.map(({ points }) => points),
    [60, 30, 0, 0],
  )
})

test('G03 · le viste anonime di Acchiappa sono riproducibili e il cestino è personale', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(captureViews())), views)
  assert.deepEqual(views.screen.public, views.phone.public)
  assert.equal('personal' in views.screen, false)
  assert.deepEqual(views.phone.personal.data, { outcome: null, lane: 0, caught: 0 })
})

test('G03 · un tocco in Non toccare viene registrato senza rendere attivo il giocatore', () => {
  const room = startRoom([])
  const { id } = room.members[0]
  assert.equal(send(room, id, 0, 1, { type: 'down' }), true)
  assert.equal(room.view(id).question!.arcade!.personal?.lastSeq, 1)
  assert.equal(room.view(id).question!.arcade!.personal?.data.outcome, 'failure')
  room.advanceTest(startedAt + 6000)
  assert.deepEqual(room.view().question!.result!.outcomes[id], {
    delta: 0,
    afk: true,
    fast: false,
    streak: false,
  })
})

test('G03 · Room confronta lo stageId dopo aver recuperato una scadenza arretrata', () => {
  const room = startRoom([5])
  const { id } = room.members[0]
  const { roundId, stageId } = room.view(id).question!.arcade!
  const packet = { roundId, stageId, seq: 1, action: { type: 'down' } }
  assert.equal(room.arcadeInput(id, packet, startedAt + 6600, true), false)
  const current = room.view(id).question!.arcade!
  assert.equal(current.public.kind, 'non_toccare')
  assert.equal(current.personal?.lastSeq, 0)
  assert.equal(current.personal?.data.outcome, null)
})
