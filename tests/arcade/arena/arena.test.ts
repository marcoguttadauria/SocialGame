import assert from 'node:assert/strict'
import test from 'node:test'
import defaults from '../../../config.default.json' with { type: 'json' }
import { Room } from '../../../src/room.ts'
import {
  advanceArenaDiscs,
  ArenaClock,
  ArenaMoves,
  ArenaSnapshots,
  ArenaWakeTimer,
  resolveArenaDiscs,
  type ArenaDisc,
} from '../../../src/arcade/arena/index.ts'
import { ArenaInterpolation } from '../../../web/arcade/arena/interpolation.ts'
import { fixedRandomness } from '../core/harness.ts'
import { arenaFixture, arenaGame } from './fixture.ts'

const move = (x: number, y = 0) => ({ type: 'move', x, y })
const players = ['a', 'b'].map((id) => ({ id, name: id, avatar: 0 }))

test('A · recupera tutti i passi interi e include la scadenza prima del comando', () => {
  const clock = new ArenaClock()
  const steps: number[] = []
  const step = (ms: number, seconds: number) => {
    assert.equal(seconds, 0.05)
    steps.push(ms)
  }
  clock.advanceTo(49, step)
  assert.equal(clock.steppedMs, 0)
  assert.equal(clock.elapsedMs, 49)
  clock.advanceTo(151, step)
  clock.advanceTo(150, step)
  assert.deepEqual(steps, [50, 100, 150])
  assert.equal(clock.elapsedMs, 151)
  clock.advanceTo(500, (at) => {
    assert.equal(at, 200)
    return false
  })
  assert.equal(clock.steppedMs, 200)
  assert.equal(clock.elapsedMs, 200)
  assert.equal(clock.nextStepMs, 250)
})

test('A · valida il joystick e scade a 350 ms esatti nel tempo attivo', () => {
  const moves = new ArenaMoves()
  const zero = { x: 0, y: 0 }
  assert.ok(moves.accept('a', move(100, 100), 0))
  assert.deepEqual(moves.atStep('a', 0), zero)
  assert.equal(Math.hypot(moves.atStep('a', 50).x, moves.atStep('a', 50).y), 1)
  for (const action of [move(100.2), move(-101), move(Infinity), move(NaN), { ...move(1), x: '1' }])
    assert.equal(moves.accept('a', action, 100), false)
  assert.notDeepEqual(moves.atStep('a', 349), zero)
  assert.deepEqual(moves.atStep('a', 350), zero)
  assert.ok(moves.accept('a', move(-12), 350))
  assert.deepEqual(moves.atStep('a', 400), { x: -0.12, y: 0 })
  assert.ok(moves.accept('a', move(-11), 400))
  assert.deepEqual(moves.atStep('a', 450), zero)

  assert.ok(moves.accept('a', move(100), 470))
  assert.ok(moves.accept('b', move(0, 100), 470))
  assert.ok(moves.accept('a', move(0, -100), 490))
  assert.deepEqual(moves.atStep('a', 500), { x: 0, y: -1 })
  moves.clear('a')
  assert.deepEqual(moves.atStep('a', 500), zero)
  assert.deepEqual(moves.atStep('b', 500), { x: 0, y: 1 })
  moves.clear()
  assert.deepEqual(moves.atStep('b', 500), zero)
})

test('A · il timer in memoria si ricalcola e si annulla quando l’arena si ferma', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let now = 0
  const fired: number[] = []
  const wake = new ArenaWakeTimer(
    () => now,
    (at) => fired.push(at),
  )
  wake.schedule(100)
  wake.schedule(100)
  now += 80
  t.mock.timers.tick(80)
  wake.schedule(null)
  wake.schedule(150)
  now += 20
  t.mock.timers.tick(20)
  assert.deepEqual(fired, [])
  now += 60
  t.mock.timers.tick(60)
  assert.deepEqual(fired, [160])
  now += 1000
  t.mock.timers.tick(1000)
  assert.deepEqual(fired, [160])
})

const disc = (x: number, vx: number): ArenaDisc => ({ x, y: 0, vx, vy: 0, radius: 10 })

test('A · separa i dischi a metà e applica impulso solo se convergono', () => {
  const a = disc(0, 10)
  const b = disc(16, -10)
  assert.equal(resolveArenaDiscs(a, b, 0.85), 18.5)
  assert.deepEqual([a.x, b.x, a.vx, b.vx], [-2, 18, -8.5, 8.5])
  const coincident = [disc(0, -3), disc(0, 5)] as const
  assert.equal(resolveArenaDiscs(...coincident, 1), 0)
  assert.deepEqual(
    coincident.map(({ x, vx }) => [x, vx]),
    [
      [-10, -3],
      [10, 5],
    ],
  )
})

test('A · suddivide il movimento rapido e rileva l’urto senza scambiare i dischi', () => {
  const a = disc(-25, 1400)
  const b = disc(25, -1400)
  let impacts = 0
  advanceArenaDiscs([a, b], 0.05, { restitution: 1, maxSpeed: 1200, onImpact: () => impacts++ })
  assert.equal(impacts, 1)
  assert.equal(a.vx, -1200)
  assert.equal(b.vx, 1200)
  assert.ok(b.x - a.x >= 20)
})

test('A · campiona al più a 10 Hz e interpola con 100 ms di ritardo', () => {
  const snapshots = new ArenaSnapshots<readonly { id: string; x: number; y: number }[]>()
  const sample = (ms: number) => snapshots.capture(ms, () => [{ id: 'a', x: ms, y: ms / 2 }])
  const interpolation = new ArenaInterpolation()
  const initial = sample(0)
  assert.equal(sample(50), initial)
  for (const ms of [0, 100, 200, 300]) interpolation.push('round', 'arena', ms ? sample(ms) : initial)
  interpolation.push('round', 'arena', initial)
  assert.deepEqual(interpolation.positions(250), [{ id: 'a', x: 150, y: 75 }])
  assert.deepEqual(interpolation.positions(250, true), [{ id: 'a', x: 300, y: 150 }])
  assert.deepEqual(interpolation.positions(1000), interpolation.positions(400))
  interpolation.push('round', 'foto', { sampledMs: 350, state: [{ id: 'b', x: 1, y: 1 }] })
  assert.deepEqual(interpolation.positions(350), [{ id: 'b', x: 1, y: 1 }])
})

test('A · due dischi, stesso urto e punteggio a 30 e 60 fps, in ritardo e dopo replay', () => {
  const trace = [
    { ms: 0, id: 'b', action: move(-100) },
    { ms: 0, id: 'a', action: move(100) },
    { ms: 100, id: 'b', action: move(0) },
    { ms: 100, id: 'a', action: move(0) },
  ]
  function play(fps: number, restore = false) {
    let session = arenaFixture(players)
    let read = 0
    const interpolation = new ArenaInterpolation()
    for (let frame = 0; frame <= fps * 2; frame++) {
      const at = (frame * 1000) / fps
      while (trace[read]?.ms <= at) {
        const { ms, id, action } = trace[read++]
        session.advanceTo(ms)
        assert.ok(session.input(id, action))
      }
      session.advanceTo(at)
      if (restore && at === 200) {
        const checkpoint = session.inspect()
        session = arenaFixture(players)
        for (const { ms, id, action } of trace.slice(0, read)) {
          session.advanceTo(ms)
          assert.ok(session.input(id, action))
        }
        // No physics steps or motion snapshots are in the command log.
        session.advanceTo(at)
        assert.deepEqual(session.inspect(), checkpoint)
      }
      assert.equal(session.inspect().steppedMs, Math.floor(at / 50) * 50)
      interpolation.push('round', 'arena', session.view().public.motion)
      interpolation.positions(at)
    }
    assert.equal(session.finish(), session.finish())
    return { ...session.inspect(), score: session.finish() }
  }
  const continuous = play(60)
  assert.deepEqual(continuous.impacts, [{ at: 100, between: ['a', 'b'] }])
  assert.deepEqual(continuous.score.deltas, { a: 1, b: 1 })
  assert.deepEqual(play(30), continuous)
  assert.deepEqual(play(1), continuous)
  assert.deepEqual(play(60, true), continuous)
})

test('A · caso minimo F0: un campione grafico fa restituire true a Room.tick', () => {
  const room = new Room(structuredClone(defaults), fixedRandomness(), arenaGame)
  room.startTest(arenaGame.key, 1000)
  room.advanceTest(1000)
  assert.equal(room.phase, 'PHASE_PLAY')
  assert.equal(room.arcadeWakeAt(), 1100)
  assert.equal(room.tick(1099), false)
  assert.equal(room.tick(1100), true)
  assert.equal(room.phase, 'PHASE_PLAY')
  assert.equal(room.arcadeWakeAt(), 1200)
  assert.deepEqual(room.view().question!.arcade!.public.motion, {
    sampledMs: 100,
    state: room.active.map(({ id }, index) => ({ id, x: index * 40, y: 0 })),
  })
})
