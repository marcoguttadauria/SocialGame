import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { liveRandomness } from '../src/config.ts'
import { createFlash, flashPlan } from '../src/flash.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

const first = { ...liveRandomness, integer: () => 0 }

function lobby(count = 4) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = Array(6).fill('sputtanamento')
  cfg.games.sputtanamento.questionsCount = 1
  const room = new Room(cfg, first)
  for (let i = 0; i < count; i++) room.join('Amico ' + i)
  return room
}

test('le sorprese occupano solo pause interne, distinte e non consecutive', () => {
  for (let rounds = 1; rounds <= 32; rounds++) {
    for (let gap = 0; gap < Math.max(1, rounds - 1); gap++) {
      const plan = flashPlan(rounds, { ...first, integer: (max) => gap % max })
      assert.equal(plan.size, rounds < 4 ? 0 : rounds < 6 ? 1 : 2)
      assert.equal(new Set(plan.values()).size, plan.size)
      for (const index of plan.keys()) {
        assert.ok(index >= 0 && index < rounds - 1)
        assert.ok(!plan.has(index + 1))
      }
    }
  }
})

function finishRound(room: Room, now: number) {
  assert.equal(room.phase, 'ROUND_INTRO')
  readyAll(room, now)
  room.tick(room.deadline)
  room.tick(room.deadline)
  assert.equal(room.view().phase, 'ROUND_SCOREBOARD')
  const end = room.deadline
  room.tick(end)
  return end
}

test('Dieci netti misura il tempo sul server, esclude la pausa e somma una sola volta i bonus', () => {
  const room = lobby(8)
  const [a, b] = room.active
  room.manage(a.id, { type: 'start' }, 0)
  finishRound(room, 1)
  const { id, kind } = room.view().flash!
  assert.equal(kind, 'timer')
  assert.throws(() => room.answer(a.id, id, 'tap', room.deadline - 1))
  const start = room.deadline
  room.tick(start)
  const initial = a.points
  room.setPause({ type: 'pause', matchNumber: 1 }, start + 1000)
  assert.throws(() => room.answer(a.id, id, 'tap', start + 2000))
  room.setPause({ type: 'unpause', matchNumber: 1 }, start + 4000)
  const resumedStart = start + 3000
  assert.throws(() => room.answer(a.id, id, '10000', resumedStart + 8000))
  assert.throws(() => room.answer(a.id, id, 'tap', resumedStart + 8000, true))
  const times = [8999, 9000, 9400, 9750, 10250, 10600, 11000, 11001]
  room.members.forEach((m, i) => {
    room.answer(m.id, id, 'tap', resumedStart + times[i])
    assert.throws(() => room.answer(m.id, id, 'tap', resumedStart + times[i]))
    if (!i) {
      room.disconnect(a.id, resumedStart + 8999)
      room.resume(a.token, resumedStart + 9000)
      assert.equal(room.view(a.id).flash!.submitted, true)
      assert.equal(room.view(b.id).flash!.submitted, false)
      assert.equal(a.points, initial)
    }
  })
  assert.deepEqual(
    room.members.map((m) => m.points - initial),
    [0, 30, 60, 100, 100, 60, 30, 0],
  )
  assert.equal(room.view().flash!.result!.scores[3].label, '9,750 s')
  room.tick(room.deadline)
  assert.equal(room.view().roundNumber, 2)
  assert.equal(room.view().flash, undefined)
  assert.equal(b.points, initial + 30)
})

test('la partita completa conserva i sei round, due sorprese e il podio, poi azzera i bonus', () => {
  const room = lobby()
  room.start(0)
  let now = 1
  const seen = []
  for (let i = 1; i <= 6; i++) {
    assert.equal(room.view().roundNumber, i)
    now = finishRound(room, now)
    if (room.view().flash) seen.push([i, room.view().flash!.kind])
    while (room.phase === 'FLASH') {
      now = room.deadline
      room.tick(now)
    }
  }
  assert.deepEqual(seen, [
    [1, 'timer'],
    [3, 'intruder'],
  ])
  assert.equal(room.phase, 'GAME_OVER')
  room.replay()
  assert.ok(room.active.every((p) => p.points === 0))
  room.start(now, false)
  finishRound(room, now)
  assert.equal(room.view().phase, 'ROUND_INTRO')
})

test('solo lo schermo comune mostra gli indizi e ogni tentativo resta privato fino ai risultati', () => {
  for (const kind of ['intruder', 'sequence', 'ducks'] as const) {
    const players = lobby().active
    const [a, b, c] = players
    const flash = createFlash(kind, players, first)
    flash.next()
    const watch = flash.view().watch!
    assert.equal(flash.view(a.id).watch, undefined)
    flash.next()
    const { options } = flash.view(a.id)
    assert.equal(flash.view().watch, undefined)
    const answer = {
      intruder: options!.find((option) => !watch.includes(option)),
      sequence: watch.map((icon) => options!.indexOf(icon)).join(''),
      ducks: String(watch.filter(Boolean).length),
    }[kind]!
    assert.throws(() => flash.answer(a.id, '', 100))
    flash.answer(a.id, answer, 100)
    assert.equal(flash.view(b.id).result, undefined)
    assert.equal(a.points, 0)
    if (kind === 'ducks') {
      flash.answer(b.id, String(Number(answer) + 1), 200)
      flash.answer(c.id, String(Number(answer) + 2), 300)
    }
    flash.next()
    assert.deepEqual(
      players.map((p) => p.points),
      kind === 'ducks' ? [100, 60, 30, 0] : [100, 0, 0, 0],
    )
  }
})

test('Falso via consuma anche i tocchi anticipati e scarta i segnali futuri', () => {
  const players = lobby().active
  const [a, b, c] = players
  const flash = createFlash('signal', players, first)
  flash.next()
  const decoy = flash.view().signal!
  assert.throws(() => flash.answer(a.id, 'VIA!', 100))
  flash.answer(a.id, decoy, 200)
  flash.next()
  flash.next()
  assert.equal(flash.view().signal, 'VIA!')
  assert.throws(() => flash.answer(a.id, 'VIA!', 300))
  flash.answer(b.id, 'VIA!', 300)
  flash.answer(c.id, decoy, 300)
  flash.next()
  assert.deepEqual(
    players.map((p) => p.points),
    [0, 100, 0, 0],
  )
})

test('Uno solo non rivela i tocchi e premia esclusivamente un unico partecipante', () => {
  for (const count of [0, 1, 2, 4]) {
    const players = lobby().active
    const flash = createFlash('solo', players, first)
    flash.next()
    const before = flash.view()
    for (const p of players.slice(0, count)) flash.answer(p.id, 'tap', 100)
    assert.deepEqual(flash.view(), before)
    flash.next()
    assert.deepEqual(
      players.map((p) => p.points),
      [count === 1 ? 100 : 0, 0, 0, 0],
    )
  }
})
