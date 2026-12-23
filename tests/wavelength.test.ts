import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import cards from '../wavelength.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { waveScore } from '../src/games/wavelength.ts'
import { createDeck, liveRandomness, validate } from '../src/config.ts'
import { readyAll } from './helpers.ts'

function lobby(count: number, mode = 'auto', target = 90) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['wavelength']
  cfg.games.wavelength.mode = mode
  const room = new Room(cfg, { ...liveRandomness, integer: (n) => (n === 187 ? target + 3 : n - 1) })
  for (let n = 0; n < count; n++) room.join('P' + n)
  return room
}

function play(count: number, mode = 'auto', target = 90, timed = false) {
  const room = lobby(count, mode, target)
  room.cfg.games.wavelength.timed = timed
  let now = 1000
  room.start(now)
  readyAll(room, now)
  const q = (id?: string) => room.view(id).question!
  const w = (id?: string) => q(id).wave!
  const answer = (value: string, id = room.active.find((p) => q(p.id).canAnswer)!.id) =>
    room.answer(id, q().id, value, now)
  function advance() {
    const step = room.view().resultConfirmation
    if (step) return room.answer(step.actorId, step.id, 'continue', now)
    assert.ok(room.deadline)
    room.tick((now = room.deadline))
  }
  function hand(offset: number, side = 'right') {
    assert.equal(w().stage, 'card')
    answer('1')
    answer('clue')
    answer('move:' + (target + offset))
    answer('lock')
    if (w().stage === 'side') answer(side)
    assert.equal(room.phase, 'PHASE_REVEAL')
    const result = w()
    advance()
    return result
  }
  return { room, q, w, answer, advance, hand }
}

test('Wavelength · 252 coppie trilingui e pesca senza ripetizioni', () => {
  const deck = createDeck()
  const all = [...cards.base, ...cards.advanced]
  assert.equal(cards.base.length, 168)
  assert.equal(cards.advanced.length, 84)
  assert.equal(new Set(all.map(() => deck.wavelength.mixed())).size, 252)
  for (const c of all)
    for (const pair of [c.it, c.en, c.es]) {
      assert.equal(pair.length, 2)
      assert.ok(pair.every((s) => s.trim()))
    }
})

test('Wavelength · limiti della stanza, scelta cooperativa e opzioni validate', () => {
  const room = lobby(1)
  assert.throws(() => room.start(0), /insufficienti/)
  const id = room.members[0].id
  const wave = { mode: 'coop', language: 'es', pack: 'advanced', timed: false }
  const save = () =>
    room.manage(
      id,
      {
        type: 'match_settings',
        settings: {
          revealSec: 4,
          rounds: [{ game: 'wavelength', wave, seconds: defaults.games.wavelength }],
        },
      },
      1,
    )
  assert.throws(save, /Wavelength/)
  room.join('Nuovo')
  wave.language = 'fr'
  assert.throws(save, /Wavelength/)
  wave.language = 'es'
  save()
  assert.deepEqual(room.view(id).lobbySettings!.current.rounds[0].wave, wave)
  room.start(1)
  readyAll(room)
  const faces = room.view(id).question!.wave!.faces!
  assert.ok(faces.every((f) => cards.advanced.some((c) => c.es.join() === f.join())))
  for (const n of [2, 3]) assert.equal(play(n).w().remaining, 7)
  assert.equal(play(16, 'coop').w().teams.length, 1)
  assert.deepEqual(
    play(5)
      .w()
      .teams.map((t) => t.members.length),
    [3, 2],
  )
  const full = play(16)
  assert.equal(full.w().teams.length, 2)
  assert.throws(() => lobby(16).join('Extra'), /piena/)
  const mixed = lobby(2)
  mixed.cfg.match.roundOrder.push('trivia')
  assert.throws(() => mixed.start(0), /insufficienti/)
  assert.throws(() => validate(lobby(2, 'bad').cfg))
})

test('Wavelength · facce private, bersaglio solo al Sensitivo, lancetta condivisa e ruoli', () => {
  const { room, q, w, answer } = play(6)
  const [a, b, c, , e] = room.members.map((p) => p.id)
  assert.equal(w().faces, undefined)
  assert.equal(w(c).faces, undefined)
  const pair = w(a).faces![1]
  assert.throws(() => answer('1', b))
  answer('1', a)
  assert.deepEqual(w().spectrum, pair)
  assert.equal(w(a).target, 90)
  for (const id of [undefined, b, c, e]) assert.equal(w(id).target, undefined)
  assert.throws(() => answer('clue', c))
  answer('clue', a)
  assert.equal(w(a).target, undefined)
  for (const id of [a, b]) assert.throws(() => answer('move:90', id))
  for (const cmd of ['move:181', 'move:-1', 'move:NaN', 'right']) assert.throws(() => answer(cmd, c))
  answer('move:70', c)
  assert.equal(w(e).dial, 70)
  answer('move:75', e)
  assert.equal(w().dial, 75)
  answer('lock', c)
  assert.equal(w(b).target, undefined)
  assert.throws(() => answer('right', c))
  answer('right', b)
  assert.equal(w().target, 90)
  assert.deepEqual(
    w().teams.map((t) => t.score),
    [2, 2],
  )
  assert.equal(q().wave!.side, 'right')
})

test('Wavelength · sui confini vale il risultato migliore, anche agli estremi', () => {
  assert.deepEqual([0, 4, 5, 12, 13, 20, 21, 180].map(waveScore), [4, 4, 3, 3, 2, 2, 0, 0])
  for (const target of [-3, 183]) {
    const { hand } = play(4, 'auto', target)
    const w = hand(target < 0 ? 3 : -3, target < 0 ? 'left' : 'right')
    assert.deepEqual(
      w.teams.map((t) => t.gain),
      [4, 0],
    )
  }
})

test('Wavelength · recupero con cambio del Sensitivo finché si resta sotto', () => {
  const { hand, w, q } = play(4)
  const first = q().actorId
  hand(40, 'left')
  hand(0)
  assert.equal(q().actorId === first, false)
  const previous = q().actorId
  assert.deepEqual(
    hand(0).teams.map((t) => t.score),
    [4, 6],
  )
  assert.equal(w().active, 0)
  assert.notEqual(q().actorId, previous)
  hand(0)
  assert.equal(w().active, 1)
})

test('Wavelength · spareggio a coppie ripetuto e punti assegnati una sola volta', () => {
  const { room, hand, w, advance } = play(4)
  // Build 9–8, then B scores 2 and A gets the side point.
  hand(6)
  hand(6)
  hand(6)
  hand(0)
  hand(6)
  const tie = hand(15, 'left')
  assert.deepEqual(
    tie.teams.map((t) => t.score),
    [10, 10],
  )
  assert.ok(tie.tiebreak)
  hand(0)
  hand(0)
  assert.ok(w().tiebreak)
  hand(6)
  assert.equal(room.phase, 'PHASE_PLAY')
  assert.ok(hand(40).finished)
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  advance()
  assert.deepEqual(
    room.members.map((p) => p.points),
    [300, 0, 300, 0],
  )
})

test('Wavelength · in cooperativa centro da 3 con carta bonus, sette carte e giudizio finale', () => {
  const { room, hand, w } = play(2)
  const center = hand(0)
  assert.equal(center.teams[0].score, 3)
  assert.equal(center.remaining, 7)
  assert.equal(w().remaining, 7)
  for (let n = 0; n < 6; n++) hand(15)
  const last = hand(15)
  assert.ok(last.finished)
  assert.equal(last.teams[0].score, 17)
  assert.equal(last.remaining, 0)
  assert.deepEqual(
    room.members.map((p) => p.points),
    [300, 300],
  )
  const lost = play(3)
  for (let n = 0; n < 7; n++) lost.hand(15)
  assert.deepEqual(
    lost.room.members.map((p) => p.points),
    [0, 0, 0],
  )
})

test('Wavelength · nessuna scadenza, avanza solo chi deve confermare', () => {
  const { room, q, w } = play(4)
  const [a, b, c, d] = room.members.map((p) => p.id)
  let time = 1000
  function wait() {
    const before = room.view()
    assert.equal(before.deadline, 0)
    assert.equal(before.phaseDurationMs, 0)
    assert.deepEqual(before.gameTimers, [])
    time += 600000
    assert.equal(room.tick(time), false)
    assert.deepEqual(room.view(), before)
  }
  wait()
  room.answer(a, q().id, '1', time, true)
  wait()
  assert.equal(w().stage, 'card')
  assert.equal(w(a).target, undefined)
  room.answer(a, q().id, null, time)
  wait()
  assert.equal(w(a).target, 90)
  room.disconnect(a, time)
  room.resume(room.members[0].token, (time += 500))
  room.answer(a, q().id, 'clue', time)
  room.answer(c, q().id, 'move:80', time)
  wait()
  assert.equal(w().stage, 'dial')
  room.answer(c, q().id, 'lock', time)
  room.answer(b, q().id, 'right', time, true)
  room.answer(d, q().id, 'left', time, true)
  wait()
  assert.equal(w().stage, 'side')
  room.answer(b, q().id, null, time)
  assert.equal(w().side, 'right')
  wait()
  const step = room.view().resultConfirmation!
  assert.equal(step.actorId, a)
  assert.throws(() => room.answer(c, step.id, 'continue', time))
  assert.throws(() => room.answer(a, q().id, 'continue', time))
  room.manage(a, { type: 'pause', matchNumber: room.view().matchNumber }, time)
  assert.throws(() => room.answer(a, step.id, 'continue', time))
  room.manage(a, { type: 'unpause', matchNumber: room.view().matchNumber }, time)
  room.answer(a, step.id, 'continue', time)
  assert.throws(() => room.answer(a, step.id, 'continue', time))
  assert.equal(q().actorId, b)
  assert.equal(w().stage, 'card')
})

test('Wavelength · risultato al Sensitivo, sostituto se si scollega e classifica all’host', () => {
  const { room, answer, advance, hand, q } = play(2)
  const [a, b] = room.members.map((p) => p.id)
  hand(12)
  answer('0')
  answer('clue')
  answer('move:102')
  answer('lock')
  assert.equal(room.view().resultConfirmation!.actorId, b)
  room.disconnect(b, 1000)
  assert.equal(room.view().resultConfirmation!.actorId, a)
  room.resume(room.members[1].token, 1100)
  assert.equal(room.view().resultConfirmation!.actorId, b)
  advance()
  for (let i = 0; i < 4; i++) hand(12)
  answer('0')
  answer('clue')
  answer('move:102')
  answer('lock')
  const last = room.view().resultConfirmation!
  assert.equal(last.label, 'Mostra classifica')
  assert.ok(q().wave!.finished)
  advance()
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.equal(room.deadline, 0)
  assert.equal(room.tick(600000), false)
  const step = room.view().resultConfirmation!
  assert.equal(step.actorId, a)
  assert.throws(() => room.answer(a, last.id, 'continue', 600000))
  room.answer(a, step.id, 'continue', 600000)
  assert.equal(room.phase, 'GAME_OVER')
})

test('Wavelength · il timer opzionale riguarda solo quadrante e pronostico', () => {
  const { room, w, advance, answer } = play(4, 'auto', 90, true)
  assert.deepEqual(
    room.view().gameTimers.map((t) => t.key),
    ['dialTimeSec', 'sideTimeSec'],
  )
  assert.equal(room.deadline, 0)
  answer('0')
  assert.equal(room.deadline, 0)
  answer('clue')
  assert.equal(room.view().phaseDurationMs, 60000)
  answer('move:80')
  advance()
  assert.equal(room.view().phaseDurationMs, 15000)
  advance()
  assert.deepEqual(
    w().teams.map((t) => t.gain),
    [3, 0],
  )
  assert.equal(room.deadline, 0)
  assert.ok(room.view().resultConfirmation)
  advance()
  assert.equal(room.deadline, 0)
})

test('Wavelength · scadenza del posto del Sensitivo senza bloccare la partita', () => {
  const { room, q } = play(4)
  room.disconnect(q().actorId!, 1000)
  room.tick(91000)
  assert.ok(q().result?.forfeit)
  assert.ok(q().wave!.finished)
  assert.ok(room.view().resultConfirmation)
  const group = play(6)
  const first = group.q().actorId!
  group.room.disconnect(first, 1000)
  group.room.tick(91000)
  assert.notEqual(group.q().actorId, first)
  assert.equal(group.w().stage, 'card')
  assert.equal(group.w().active, 0)
  assert.equal(group.room.deadline, 0)
})

test('Wavelength · test virtuale manuale e compatibilità con partite cloud precedenti', () => {
  const room = lobby(0)
  room.startTest('wavelength', 1)
  for (let i = 0; i < 20 && room.phase !== 'GAME_OVER'; i++) room.advanceTest(2 + i)
  assert.equal(room.phase, 'GAME_OVER')
  const old = lobby(4)
  old.useLegacyWaveTimers = true
  old.start(0)
  readyAll(old, 100)
  assert.equal(old.deadline, 15100)
  old.tick(old.deadline)
  assert.equal(old.deadline, 60100)
  old.tick(old.deadline)
  old.tick(old.deadline)
  assert.equal(old.phase, 'PHASE_REVEAL')
  assert.ok(old.deadline)
  assert.equal(old.view().resultConfirmation, undefined)
})

test('Wavelength · i round successivi mantengono le proprie scadenze', () => {
  const room = lobby(4, 'coop')
  const id = room.members[0].id
  room.manage(
    id,
    {
      type: 'match_settings',
      settings: {
        rounds: [
          { game: 'wavelength', seconds: {} },
          { game: 'trivia', trivia: defaults.games.trivia, seconds: { answerTimeSec: 19 } },
        ],
        revealSec: 8,
        transitionSec: 2,
      },
    },
    1,
  )
  room.start(10)
  readyAll(room, 20)
  const send = (value: string) => {
    const actor = room.active.find((p) => room.view(p.id).question!.canAnswer)!
    room.answer(actor.id, room.view().question!.id, value, 30)
  }
  const proceed = () => {
    const step = room.view().resultConfirmation!
    room.answer(step.actorId, step.id, 'continue', 30)
  }
  for (let i = 0; i < 7; i++) {
    send('0')
    send('clue')
    send('move:30')
    send('lock')
    assert.equal(room.deadline, 0)
    proceed()
  }
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.equal(room.deadline, 0)
  proceed()
  assert.equal(room.view().gameId, 'trivia')
  readyAll(room, 40)
  assert.equal(room.deadline, 19040)
  room.tick(room.deadline)
  assert.equal(room.deadline, 27040)
})
