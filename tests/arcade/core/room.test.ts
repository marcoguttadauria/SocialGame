import assert from 'node:assert/strict'
import { test } from 'node:test'
import defaults from '../../../config.default.json' with { type: 'json' }
import { Room } from '../../../src/room.ts'
import { ArcadeIngress, parseArcadeInput, placementPoints } from '../../../src/arcade/core/session.ts'
import { definition, game } from './fixture.ts'
import { arcadeHarness, fixedRandomness } from './harness.ts'

test('F0 · round fittizio in una sola fase play, due azioni dallo stesso telefono e un accredito', () => {
  const h = arcadeHarness()
  assert.equal(h.room.phase, 'ROUND_INTRO')
  h.ready()
  const first = h.capture()
  const player = h.room.members[0]
  assert.equal(first.screen.phase, 'PHASE_PLAY')
  assert.equal(first.screen.question!.kind, 'arcade')
  assert.deepEqual(first.screen.question!.options, [])
  assert.equal(first.phones[0].question!.canAnswer, false)
  assert.equal(first.screen.question!.arcade!.personal, undefined)
  assert.deepEqual(
    first.phones.map((v) => v.question!.arcade!.personal!.data.code),
    [11, 22, 33, 44],
  )
  assert.deepEqual(h.capture(), first)
  for (const draft of [true, false]) {
    assert.throws(
      () => h.room.answer(player.id, first.screen.question!.id, '1', h.time(), draft),
      /chiusa/,
    )
  }
  h.at(200)
  assert.equal(h.input(0, 1, { type: 'mark', code: 11 }), true)
  assert.equal(h.input(0, 1, { type: 'lock' }), false)
  h.at(350)
  h.pause('pause')
  assert.equal(h.room.arcadeWakeAt(), null)
  assert.equal(h.input(0, 2, { type: 'lock' }), false)
  h.at(9000)
  assert.equal(h.capture().screen.question!.arcade!.elapsedMs, 350)
  h.pause('unpause')
  assert.equal(h.room.arcadeWakeAt(), 20850)
  assert.equal(h.input(0, 2, { type: 'lock' }), true)
  h.at(10850)
  assert.equal(h.capture().screen.phase, 'PHASE_PLAY')
  assert.equal(h.capture().screen.question!.arcade!.stageId, '2')
  assert.equal(h.capture().phones[0].question!.arcade!.personal!.data.code, 55)
  assert.equal(h.capture().phones[0].question!.arcade!.personal!.lastSeq, 2)
  assert.equal(h.capture().phones[1].question!.arcade!.personal!.lastSeq, 0)
  assert.equal(h.input(0, 3, { type: 'mark', code: 55 }, { stageId: '1' }), false)
  assert.equal(player.points, 0)
  h.at(13050)
  const result = h.capture().screen.question!.result!
  assert.equal(h.room.phase, 'PHASE_REVEAL')
  assert.equal(result.totals[player.id], 1)
  assert.deepEqual(result.winners, [player.id])
  assert.deepEqual(result.outcomes[player.id], { delta: 100, afk: false, fast: false, streak: false })
  assert.deepEqual(result.outcomes[h.room.members[1].id], {
    delta: 0,
    afk: true,
    fast: false,
    streak: false,
  })
  assert.equal(player.points, 100)
  h.room.round!.reveal()
  h.room.tick(h.time())
  assert.equal(player.points, 100)
  h.room.tick(h.room.deadline)
  assert.equal(h.room.phase, 'ROUND_SCOREBOARD')
})

test('F0 · scadenze inclusive, pacchetti obsoleti e salto della manche incompleta', () => {
  const h = arcadeHarness(true)
  h.ready()
  const frame = h.capture().screen.question!.arcade!
  h.at(2199)
  assert.equal(h.input(0, 1, { type: 'mark', code: 11 }), true)
  h.at(2200)
  assert.equal(h.input(0, 2, { type: 'lock' }, { stageId: frame.stageId }), false)
  h.at(2201)
  assert.equal(h.input(0, 2, { type: 'mark', code: 55 }, { stageId: frame.stageId }), false)
  assert.equal(h.input(0, 2, { type: 'mark', code: 55 }), true)
  assert.equal(h.input(0, 3, { type: 'lock' }), true)
  h.room.advanceTest(h.time())
  assert.equal(h.capture().screen.question!.arcade!.elapsedMs, 2201)
  assert.equal(h.capture().screen.question!.result!.totals[h.room.members[0].id], 0)
  assert.deepEqual(h.capture().screen.question!.result!.winners, [])
  h.room.endTest()
  assert.equal(h.room.arcadeWakeAt(), null)
  assert.equal(h.room.phase, 'LOBBY')

  const renewed = arcadeHarness(true, fixedRandomness(Array(16).fill(11)))
  renewed.ready()
  const old = renewed.capture().screen.question!.arcade!.roundId
  renewed.input(0, 1, { type: 'mark', code: 11 })
  renewed.input(0, 2, { type: 'lock' })
  renewed.room.startTest(game.key, renewed.time())
  renewed.ready()
  assert.notEqual(renewed.capture().screen.question!.arcade!.roundId, old)
  assert.equal(renewed.input(0, 3, { type: 'mark', code: 11 }, { roundId: old }), false)
  assert.equal(renewed.capture().phones[0].question!.arcade!.personal!.lastSeq, 0)
})

test('F0 · il rientro recupera la sequenza, la presenza dura anche in pausa e chiudere svuota il round', () => {
  const h = arcadeHarness()
  h.ready()
  const [player, off] = h.room.members
  h.input(0, 1, { type: 'mark', code: 11 })
  h.at(10)
  h.room.disconnect(player.id, h.time())
  assert.equal(h.capture().phones[0].question!.arcade!.personal, undefined)
  h.room.resume(player.token, h.time())
  const personal = h.capture().phones[0].question!.arcade!.personal!
  assert.equal(personal.lastSeq, 1)
  assert.equal(personal.data.marked, false)
  assert.equal(h.input(0, 2, { type: 'lock' }), false)
  h.pause('pause')
  h.room.disconnect(off.id, h.time())
  h.at(11 + h.room.cfg.match.timers.reconnectGraceSec * 1000)
  assert.throws(() => h.room.resume(off.token, h.time()), /scaduta/)
  h.room.endMatch(h.room.view().matchNumber)
  assert.equal(h.room.phase, 'LOBBY')
  assert.equal(h.room.round, undefined)
  assert.ok(h.room.members.every((p) => p.points === 0))
})

test('F0 · minimo all’avvio e abbandono senza premi futuri', () => {
  const forfeit = arcadeHarness()
  const off = forfeit.room.members[3]
  forfeit.room.disconnect(off.id, forfeit.time())
  forfeit.ready()
  const result = forfeit.capture().screen.question!.result!
  assert.equal(result.forfeit, true)
  assert.deepEqual(Object.values(result.totals), [0, 0, 0, 0])
  assert.deepEqual(result.winners, [])

  const empty = arcadeHarness()
  empty.ready()
  empty.input(0, 1, { type: 'mark', code: 11 })
  empty.input(0, 2, { type: 'lock' })
  empty.pause('pause')
  for (const p of empty.room.active) empty.room.disconnect(p.id, empty.time())
  assert.equal(empty.room.phase, 'PHASE_REVEAL')
  assert.deepEqual(empty.capture().screen.question!.result!.winners, [])
  assert.equal(empty.room.members[0].points, 0)
})

test('F0 · il catalogo resta identico e il punteggio per posizione gestisce parità e partecipante singolo', () => {
  const room = new Room(structuredClone(defaults))
  const baseline = room.view(room.join('Giulia').id).lobbySettings!
  const injected = new Room(structuredClone(defaults), fixedRandomness(), game)
  assert.deepEqual(injected.view(injected.join('Giulia').id).lobbySettings, baseline)
  assert.throws(() => room.startTest(game.key, 1000), /non valido/)
  assert.deepEqual(placementPoints({ a: 10, b: 8, c: 6, d: 0 }), { a: 300, b: 200, c: 100, d: 0 })
  assert.deepEqual(placementPoints({ a: 10, b: 8, c: 8, d: 0 }), { a: 300, b: 200, c: 200, d: 0 })
  assert.deepEqual(placementPoints({ a: 10 }), { a: 150 })
  assert.throws(() => definition.validateSettings({ windowMs: Infinity }), /non valida/)

  const session = definition.create(
    [{ id: 'one', name: 'Uno', avatar: 0 }],
    definition.defaults,
    fixedRandomness(),
  )
  assert.equal(session.finish('skipped'), session.finish('timeout'))
})

test('F0 · l’involucro del comando limita sequenze e byte UTF-8 prima del gioco', () => {
  const packet = { roundId: 'a', stageId: 'b', seq: 1, action: { type: 'lock' } }
  assert.deepEqual(parseArcadeInput(packet), packet)
  assert.equal(parseArcadeInput({ ...packet, seq: 1.5 }), undefined)
  assert.equal(parseArcadeInput({ ...packet, seq: Number.MAX_SAFE_INTEGER + 1 }), undefined)
  assert.equal(
    parseArcadeInput({ ...packet, action: { type: 'lock', text: 'à'.repeat(250) } }),
    undefined,
  )
})

test('F0 · budget per controller, recupero a 20 messaggi al secondo e breve picco', () => {
  const limiter = new ArcadeIngress()
  const socket = {}
  for (let i = 0; i < 25; i++) assert.equal(limiter.allow(socket, 'uno', 1000), true)
  assert.equal(limiter.allow(socket, 'uno', 1000), false)
  assert.equal(limiter.allow(socket, 'due', 1000), true)
  assert.equal(limiter.allow(socket, 'uno', 1049), false)
  assert.equal(limiter.allow(socket, 'uno', 1050), true)
  assert.equal(limiter.allow(socket, 'uno', 1050), false)
  for (let i = 0; i < 20; i++) assert.equal(limiter.allow(socket, 'uno', 2050), true)
  assert.equal(limiter.allow(socket, 'uno', 2050), false)
})
