import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ArcadeAction, ArcadeParticipant } from '../../../src/arcade/core/session.ts'
import { definition } from '../../../src/arcade/panico_totale/index.ts'
import { fixedRandomness } from '../core/harness.ts'

const players = [
  { id: 'a', name: 'Giocatore A', avatar: 0 },
  { id: 'b', name: 'Giocatore B', avatar: 1 },
  { id: 'c', name: 'Giocatore C', avatar: 2 },
  { id: 'd', name: 'Giocatore D', avatar: 3 },
] satisfies ArcadeParticipant[]

function session(draws: number[] = []) {
  return definition.create(
    players,
    definition.defaults,
    fixedRandomness([...draws, ...Array(15).fill(0)]),
  )
}

test('G03 · la prova in corso dura fino alla scadenza, anche dopo un errore definitivo', () => {
  const game = session()
  game.advanceTo(0)
  assert.equal(game.view().public.kind, 'non_toccare')
  assert.equal(game.view().public.endMs, 6000)
  assert.equal(game.input('a', { type: 'down' }), true)
  assert.equal(game.view('a').personal?.data.outcome, 'failure')
  assert.equal(game.view('b').personal?.data.outcome, null)
  assert.equal(game.view().public.outcomes, undefined)
  assert.equal(game.nextWakeMs(), 6000)
  game.advanceTo(6000)
  assert.equal(game.view().public.phase, 'break')
  assert.deepEqual(game.view().public.outcomes, {
    a: 'failure',
    b: 'success',
    c: 'success',
    d: 'success',
  })
  assert.equal(game.nextWakeMs(), 6600)
  assert.deepEqual(game.finish('skipped').deltas, { a: 0, b: 0, c: 0, d: 0 })
})

type Command = readonly [offset: number, action: ArcadeAction]
const tap: ArcadeAction = { type: 'tap' }
const down: ArcadeAction = { type: 'down' }
const up: ArcadeAction = { type: 'up' }
const point = (type: 'tap' | 'down' | 'move', x: number, y: number) => ({ type, x, y })
const lane = (lane: number) => ({ type: 'select', lane })
const taps = (count: number, interval = 120): Command[] =>
  Array.from({ length: count }, (_, i) => [i * interval, tap])
const peels: Command[] = [0, 400, 800].flatMap((ms) => [
  [ms, point('down', 500, 300)],
  [ms + 100, point('move', 500, 475)],
  [ms + 200, point('move', 500, 650)],
  [ms + 201, up],
])
const wash: Command[] = [
  [0, point('down', 250, 300)],
  ...[450, 650, 750, 550, 350, 250, 450, 650, 750, 550, 350, 250].map((x, i): Command => [
    (i + 1) * 100,
    point('move', x, 300),
  ]),
]
const pull: Command[] = [
  [0, point('down', 500, 300)],
  [100, point('move', 500, 500)],
  [200, point('move', 500, 700)],
  [300, point('move', 500, 800)],
]

const cases: { kind: string; start: number; end: number; pass: Command[]; fail: Command[] }[] = [
  { kind: 'non_toccare', start: 0, end: 6000, pass: [], fail: [[0, down]] },
  {
    kind: 'schiaccia',
    start: 6600,
    end: 12600,
    pass: [[3000, point('tap', 630, 500)]],
    fail: [[3000, point('tap', 631, 500)]],
  },
  { kind: 'sbuccia', start: 13200, end: 19200, pass: peels, fail: peels.slice(0, -1) },
  {
    kind: 'disinnesca',
    start: 19800,
    end: 24800,
    pass: [[0, { type: 'tap', target: 0 }]],
    fail: [[0, { type: 'tap', target: 1 }]],
  },
  { kind: 'lava', start: 25400, end: 30400, pass: wash, fail: wash.slice(0, -1) },
  {
    kind: 'riempi',
    start: 31000,
    end: 36000,
    pass: [
      [0, down],
      [3500, up],
    ],
    fail: [
      [0, down],
      [3501, up],
    ],
  },
  { kind: 'acchiappa', start: 36600, end: 40600, pass: [[1399, lane(0)]], fail: [[0, lane(1)]] },
  { kind: 'tira', start: 41200, end: 45200, pass: pull, fail: pull.slice(0, -1) },
  { kind: 'salta', start: 45800, end: 49800, pass: [[1600, tap]], fail: [[2800, tap]] },
  { kind: 'gonfia', start: 50400, end: 53400, pass: taps(7), fail: taps(8) },
]

test('G03 · dieci prove senza ripetizioni, un successo e un fallimento per prova, 300 punti', () => {
  const game = session()
  for (const { kind, start, end, pass, fail } of cases) {
    game.advanceTo(start)
    assert.equal(game.view().public.kind, kind)
    assert.equal(game.view().public.endMs, end)
    const actions = [
      ...pass.map(([ms, action]) => ({ ms, action, id: 'a' })),
      ...fail.map(([ms, action]) => ({ ms, action, id: 'b' })),
    ].sort((a, b) => a.ms - b.ms)
    for (const { ms, action, id } of actions) {
      game.advanceTo(start + ms)
      assert.equal(game.input(id, action), true, `${kind}, ${id}, ${ms}, ${action.type}`)
    }
    assert.equal(game.view().public.outcomes, undefined)
    assert.equal(game.complete(), false)
    game.advanceTo(end)
    const outcomes = game.view().public.outcomes as Record<string, string>
    assert.equal(outcomes.a, 'success', kind)
    assert.equal(outcomes.b, 'failure', kind)
  }
  assert.equal(definition.duration, 54)
  assert.equal(game.complete(), true)
  assert.equal(game.nextWakeMs(), null)
  const score = game.finish('complete')
  assert.deepEqual(score, { totals: { a: 10, b: 0, c: 0, d: 0 }, deltas: { a: 300, b: 0, c: 0, d: 0 } })
  assert.equal(game.finish('forfeit'), score)
})

test('G03 · Riempi in quattro secondi include entrambi gli estremi della tenuta', () => {
  const game = session([0, 0, 0, 0, 0, 1])
  game.advanceTo(36600)
  assert.equal(game.view().public.kind, 'riempi')
  assert.equal(game.view().public.endMs, 40600)
  for (const { id } of players) assert.equal(game.input(id, down), true)
  for (const [id, ms, outcome] of [
    ['a', 1799, 'failure'],
    ['b', 1800, 'success'],
    ['c', 2800, 'success'],
    ['d', 2801, 'failure'],
  ] as const) {
    game.advanceTo(36600 + ms)
    assert.equal(game.input(id, up), true)
    assert.equal(game.view(id).personal?.data.outcome, outcome)
    assert.equal(game.input(id, down), false)
  }
})

test('G03 · una tenuta annullata, in pausa o disconnessa richiede una nuova pressione', () => {
  const game = session([5])
  game.advanceTo(0)
  assert.equal(game.view().public.kind, 'riempi')
  for (const { id } of players) assert.equal(game.input(id, down), true)
  game.advanceTo(2700)
  assert.equal(game.input('a', { type: 'cancel' }), true)
  game.presence('b', false)
  assert.equal(game.input('b', up), false)
  game.presence('b', true)
  game.suspend()
  for (const id of ['a', 'b', 'c']) assert.equal(game.input(id, up), false)
  assert.equal(game.input('a', down), true)
  game.advanceTo(5400)
  assert.equal(game.input('a', up), true)
  game.advanceTo(6000)
  assert.deepEqual(game.view().public.outcomes, {
    a: 'success',
    b: 'failure',
    c: 'failure',
    d: 'failure',
  })
})

test('G03 · Gonfia ignora il tocco a 119 ms e giudica cinque, sei o sette soltanto a scadenza', () => {
  const game = session([9])
  game.advanceTo(0)
  assert.equal(game.view().public.kind, 'gonfia')
  for (let i = 0; i < 7; i++) {
    game.advanceTo(i * 120)
    for (const { id } of players.slice(Math.max(0, i - 3))) assert.equal(game.input(id, tap), true)
    game.advanceTo(i * 120 + 119)
    assert.equal(game.input('d', tap), false)
  }
  assert.equal(game.view('d').personal?.data.outcome, null)
  game.advanceTo(6000)
  assert.deepEqual(game.view().public.outcomes, {
    a: 'failure',
    b: 'success',
    c: 'success',
    d: 'success',
  })
})

test('G03 · Traiettoria campionata, spostamenti di massimo 200 e origine di Tira', () => {
  const game = session([7])
  game.advanceTo(0)
  assert.equal(game.view().public.kind, 'tira')
  assert.equal(game.input('a', point('down', 500, 179)), false)
  assert.equal(game.input('a', point('down', 500, 180)), true)
  game.advanceTo(99)
  assert.equal(game.input('a', point('move', 500, 1000)), false)
  game.advanceTo(100)
  assert.equal(game.input('a', point('move', 500, 1000)), true)
  game.advanceTo(200)
  assert.equal(game.input('a', point('move', 500, 1000)), true)
  assert.equal(game.view('a').personal?.data.outcome, null)
  assert.equal(game.input('a', up), true)
  assert.equal(game.input('a', point('move', 500, 800)), false)
  game.advanceTo(6000)
  assert.equal((game.view().public.outcomes as Record<string, string>).a, 'failure')
})

test('G03 · Lava richiede traversate alternate che restino nella fascia', () => {
  const game = session([4])
  game.advanceTo(0)
  assert.equal(game.view().public.kind, 'lava')
  assert.equal(game.input('a', point('down', 250, 700)), true)
  for (const [i, [x, y]] of [
    [450, 700],
    [650, 701],
    [750, 700],
    [950, 700],
  ].entries()) {
    game.advanceTo((i + 1) * 100)
    assert.equal(game.input('a', point('move', x, y)), true)
  }
  assert.equal(game.view('a').personal?.data.crossings, 0)

  for (const [ms, action] of wash.slice(0, 4)) {
    game.advanceTo(500 + ms)
    assert.equal(game.input('b', action), true)
  }
  assert.equal(game.view('b').personal?.data.crossings, 1)
  assert.equal(game.input('b', up), true)
  for (const [ms, action] of wash.slice(0, 4)) {
    game.advanceTo(900 + ms)
    assert.equal(game.input('b', action), true)
  }
  assert.equal(game.view('b').personal?.data.crossings, 1)
})

test('G03 · Acchiappa mostra una corsia quando è annunciata e risolve prima del comando simultaneo', () => {
  const game = session([6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2])
  const alternate = session([6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1])
  game.advanceTo(599)
  alternate.advanceTo(599)
  assert.equal(game.view().public.warning, null)
  assert.equal(game.nextWakeMs(), 600)
  assert.deepEqual(game.view(), alternate.view())
  game.advanceTo(600)
  alternate.advanceTo(600)
  assert.deepEqual(game.view().public.warning, { lane: 0, landsAtMs: 2100 })
  assert.deepEqual(game.view(), alternate.view())
  assert.equal(game.input('a', lane(0)), true)
  game.advanceTo(2100)
  assert.deepEqual(game.view().public.landing, { lane: 0, landsAtMs: 2100 })
  assert.deepEqual(game.view().public.warning, { lane: 1, landsAtMs: 3600 })
  assert.equal(game.view('a').personal?.data.caught, 1)
  assert.equal(game.input('b', lane(0)), true)
  assert.equal(game.view('b').personal?.data.caught, 0)
  assert.equal(game.input('a', lane(1)), true)
  game.presence('a', false)
  game.advanceTo(3600)
  game.presence('a', true)
  assert.equal(game.view('a').personal?.data.lane, null)
  assert.equal(game.view('a').personal?.data.caught, 1)
  assert.equal(game.input('a', lane(2)), true)
  game.advanceTo(5100)
  assert.equal(game.view('a').personal?.data.outcome, 'success')
  assert.equal(game.view('b').personal?.data.outcome, 'failure')
})

test('G03 · Non toccare richiede presenza per tutta la prova e un comando valido nel round', () => {
  const game = session([1])
  game.advanceTo(0)
  for (const { id } of players.slice(0, 2)) assert.equal(game.input(id, point('tap', 200, 500)), true)
  game.advanceTo(6600)
  assert.equal(game.view().public.kind, 'non_toccare')
  game.presence('b', false)
  game.presence('b', true)
  assert.equal(game.input('c', down), true)
  game.advanceTo(12600)
  assert.deepEqual(game.view().public.outcomes, {
    a: 'success',
    b: 'failure',
    c: 'failure',
    d: 'success',
  })
  assert.deepEqual(game.finish('skipped').totals, { a: 2, b: 1, c: 0, d: 0 })
})

test('G03 · i comandi malformati e una prova interrotta non producono punti', () => {
  const game = session([1])
  game.advanceTo(0)
  const before = game.view('a')
  for (const action of [
    point('tap', NaN, 500),
    point('tap', Infinity, 500),
    point('tap', -1, 500),
    point('tap', 200, 1001),
    { ...point('tap', 200, 500), elapsedMs: 0 },
    { type: 'success' },
  ])
    assert.equal(game.input('a', action), false)
  assert.deepEqual(game.view('a'), before)
  game.advanceTo(5999)
  assert.equal(game.input('a', point('tap', 800, 500)), true)
  assert.equal(game.input('a', point('tap', 50, 50)), false)
  assert.equal(game.view('a').personal?.data.outcome, 'success')
  assert.deepEqual(game.finish('skipped').deltas, { a: 0, b: 0, c: 0, d: 0 })
  assert.equal(game.nextWakeMs(), null)
  assert.equal(game.input('b', point('tap', 800, 500)), false)
})

test('G03 · le scadenze arretrate danno gli stessi esiti dei risvegli puntuali', () => {
  const jumped = session([6])
  const stepped = session([6])
  jumped.advanceTo(53400)
  let wake: number | null
  while ((wake = stepped.nextWakeMs()) !== null) stepped.advanceTo(wake)
  assert.deepEqual(jumped.view(), stepped.view())
  assert.deepEqual(jumped.finish('complete'), stepped.finish('complete'))
  assert.deepEqual(definition.validateSettings({ rulesVersion: 1 }), definition.defaults)
  for (const settings of [null, {}, { rulesVersion: 2 }, { rulesVersion: 1, duration: 1 }])
    assert.throws(() => definition.validateSettings(settings), /Versione delle regole/)
})
