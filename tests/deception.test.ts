import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { MatchJournal, type MatchEvent } from '../src/match-journal.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function play(n = 4, rules = {}) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['deception']
  Object.assign(cfg.games.deception, rules)
  const room = new Room(cfg)
  const ids = Array.from({ length: n }, (_, i) => room.join('P' + i).id)
  room.start(0)
  readyAll(room)
  const q = (id?: string) => room.view(id).question!
  const board = (id?: string) => q(id).deception!
  const role = (name: string) => ids.find((id) => board(id).role === name)!
  const answer = (id: string, value: string) => room.answer(id, q().id, value, 10001)
  return { room, ids, q, board, role, answer }
}

test('Deception · mani pubbliche, ruoli privati e soluzione riservata', () => {
  for (const n of [3, 13]) assert.throws(() => play(n), /giocatori/i)
  for (const n of [4, 5, 6, 12]) {
    const { board, role, answer } = play(n, { cards: 5 })
    const { hands } = board()
    assert.equal(hands.length, n - 1)
    assert.equal(new Set(hands.flatMap((h) => [...h.tools, ...h.clues])).size, 10 * (n - 1))
    assert.equal(board().role, undefined)
    const killer = role('Assassino')
    const doctor = role('Medico legale')
    const investigator = role('Investigatore')
    assert.ok(killer && doctor && investigator)
    assert.throws(() => answer(investigator, 'crime:0:1'))
    assert.throws(() => answer(killer, 'crime:5:0'))
    answer(killer, 'crime:0:1')
    const hand = hands.find((h) => h.id === killer)!
    assert.deepEqual(board(doctor).solution, {
      name: hand.name,
      tool: hand.tools[0],
      clue: hand.clues[1],
    })
    for (const id of [undefined, investigator, role('Testimone')]) {
      assert.equal(board(id).solution, undefined)
      assert.equal(board(id).locations, undefined)
    }
    if (n >= 6) {
      assert.deepEqual(board(role('Complice')).solution, board(doctor).solution)
      assert.deepEqual(
        new Set(board(role('Testimone')).suspects),
        new Set(hands.filter((h) => [killer, role('Complice')].includes(h.id)).map((h) => h.name)),
      )
    } else assert.equal(role('Complice'), undefined)
    assert.equal(board(doctor).locations!.length, 4)
  }
})

test('Deception · sei segnalini, discussione, presentazioni e sostituzioni fino al terzo giro', () => {
  const { board, answer, role, room, q } = play()
  const doctor = role('Medico legale')
  answer(role('Assassino'), 'crime:0:1')
  answer(doctor, 'location:2')
  assert.equal(board().tiles.length, 6)
  assert.equal(board().tiles[1].options[0], 'Casa vacanze')
  answer(doctor, 'mark:4:1')
  assert.throws(() => answer(doctor, 'mark:4:2'))
  assert.throws(() => answer(doctor, 'discuss'))
  for (const i of [1, 0, 2, 3, 5]) answer(doctor, 'mark:' + i + ':0')
  for (let round = 1; round <= 3; round++) {
    assert.equal(q().index, round)
    if (round > 1) {
      assert.equal(board().incoming, undefined)
      const tile = board(doctor).incoming![0]
      assert.throws(() => answer(doctor, 'replace:0:0'))
      assert.throws(() => answer(doctor, 'replace:1:0'))
      answer(doctor, 'replace:2:0')
      assert.equal(board().tiles[2].title, tile.title)
      answer(doctor, 'mark:2:3')
    }
    assert.equal(board().stage, 'discussion')
    answer(doctor, 'present')
    for (const hand of board().hands) {
      assert.equal(q().actorId, hand.id)
      assert.equal(room.view().phaseDurationMs, 30000)
      assert.throws(() => answer(doctor, 'done'))
      answer(hand.id, 'done')
    }
  }
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.deepEqual(q().result!.winners, [role('Assassino')])
  assert.equal(room.members.find((p) => p.id === role('Assassino'))!.points, 300)
})

test('Deception · un No non indica la carta giusta e non riavvia la presentazione', () => {
  const { board, answer, role, q, room } = play()
  const doctor = role('Medico legale')
  const killer = role('Assassino')
  const index = board().hands.findIndex((h) => h.id === killer)
  const investigator = role('Investigatore')
  const other = board().hands.find((h) => h.id !== killer && h.id !== investigator)!
  const correct = 'guess:' + index + ':0:1'
  assert.throws(() => answer(investigator, correct))
  answer(killer, 'crime:0:1')
  answer(doctor, 'location:0')
  for (let i = 0; i < 6; i++) answer(doctor, 'mark:' + i + ':0')
  answer(doctor, 'present')
  const deadline = room.deadline
  assert.throws(() => answer(killer, correct))
  assert.throws(() => answer(doctor, correct))
  room.answer(investigator, q().id, 'guess:' + index + ':0:0', deadline - 100)
  assert.equal(board().hands.find((h) => h.id === investigator)!.badge, false)
  assert.match(q().detail!, /No$/)
  assert.equal(board().solution, undefined)
  assert.throws(() => answer(investigator, correct))
  assert.equal(room.deadline, deadline)
  room.tick(deadline)
  room.answer(other.id, q().id, correct, deadline + 1)
  assert.equal(q().result!.winners.length, 3)
  assert.ok(board().hands.every((h) => h.role))
  assert.equal(board().solution!.name, board().hands[index].name)
})

test('Deception · il testimone rimane segreto fino al capovolgimento', () => {
  for (const hit of [true, false]) {
    const { board, role, answer, q } = play(6)
    const killer = role('Assassino')
    const investigator = role('Investigatore')
    const witness = role('Testimone')
    const index = (id: string) => board().hands.findIndex((h) => h.id === id)
    answer(killer, 'crime:1:0')
    answer(investigator, 'guess:' + index(killer) + ':1:0')
    assert.equal(board().stage, 'counter')
    assert.equal(q().result, undefined)
    assert.ok(board().hands.every((h) => !h.role))
    assert.throws(() => answer(role('Complice'), 'identify:' + index(witness)))
    answer(killer, 'identify:' + index(hit ? witness : investigator))
    assert.equal(q().result!.winners.includes(killer), hit)
    assert.equal(q().result!.winners.includes(role('Complice')), hit)
    assert.equal(q().result!.winners.includes(witness), !hit)
  }
})

test('Deception · i sei eventi entrano dopo il primo giro', () => {
  for (const [index, event] of [
    'countdown',
    'mistake',
    'witness',
    'exclude',
    'twist',
    'useful',
  ].entries()) {
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['deception']
    cfg.games.deception.events = true
    let seq = 0
    const room = new Room(cfg, {
      integer: (max) => (max === 23 ? 17 + index : 0),
      uuid: () => String(++seq),
      fraction: () => 0,
    })
    const ids = Array.from({ length: 6 }, (_, i) => room.join('Agente ' + i).id)
    const [doctor, killer, , witness, solver] = ids
    const q = (id?: string) => room.view(id).question!
    const board = (id?: string) => q(id).deception!
    const answer = (id: string, v: string) => room.answer(id, q().id, v, 10000)
    room.start(0, false)
    readyAll(room)
    answer(killer, 'crime:0:1')
    answer(solver, 'guess:0:0:1')
    answer(killer, 'identify:3')
    for (let n = 0; n < 2; n++) {
      const step = room.view().resultConfirmation!
      room.answer(step.actorId, step.id, 'continue', 10000)
    }
    room.replay()
    room.start(0, false)
    readyAll(room)
    answer(killer, 'crime:0:1')
    answer(doctor, 'location:0')
    for (let i = 0; i < 6; i++) answer(doctor, 'mark:' + i + ':0')
    answer(doctor, 'present')
    for (const id of ids.slice(1)) answer(id, 'done')
    assert.equal(board().event?.id, event)
    if (event === 'countdown') {
      assert.equal(q().count, 2)
      assert.equal(board(doctor).incoming!.length, 2)
      answer(doctor, 'replace:2:0')
      assert.throws(() => answer(doctor, 'replace:2:0'))
      answer(doctor, 'replace:3:0')
      answer(doctor, 'mark:2:2')
      answer(doctor, 'mark:3:4')
    } else if (event === 'mistake') {
      assert.throws(() => answer(doctor, 'mark:2:0'))
      answer(doctor, 'mark:2:2')
    } else if (event === 'witness') {
      assert.equal(q().actorId, undefined)
      assert.throws(() => answer(doctor, 'remove:2'))
      answer(witness, 'remove:2')
      answer(doctor, 'mark:2:2')
    } else if (event === 'exclude') {
      for (const id of ids.slice(1).reverse()) {
        if (id === killer) assert.throws(() => answer(id, 'exclude:1'))
        answer(id, 'exclude:0')
      }
      assert.throws(() => answer(solver, 'guess:0:0:0'))
    } else if (event === 'twist') {
      answer(solver, 'guess:0:0:0')
      assert.equal(board().hands.find((h) => h.id === solver)!.badge, true)
    } else {
      assert.equal(board(doctor).incoming!.length, 5)
      answer(doctor, 'replace:0:4')
      answer(doctor, 'mark:0:1')
    }
    assert.equal(board().stage, 'discussion')
  }
})

test('Deception · mazzo base e carte opzionali del catalogo, solo con i ruoli scelti', () => {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['deception']
  const room = new Room(cfg, { integer: (n) => n - 1, uuid: () => String(++seq), fraction: () => 0 })
  let seq = 0
  const ids = Array.from({ length: 6 }, (_, i) => room.join('P' + i).id)
  const settings = (pack: string) =>
    room.manage(
      ids[0],
      {
        type: 'match_settings',
        settings: {
          rounds: [
            {
              game: 'deception',
              seconds: { speechTimeSec: 12 },
              deception: { cards: 3, events: false, roles: 'base', pack },
            },
          ],
          revealSec: 5,
        },
      },
      0,
    )
  assert.throws(() => settings('altro'), /Deception/)
  for (const [pack, tool, clue] of [
    ['base', 'Morsi e lacerazioni', 'Tessere del mahjong'],
    ['allies', 'Palloncino', 'Pellicola'],
    ['all', 'Racchetta da tennis', 'Bandiera britannica'],
  ]) {
    settings(pack)
    room.start(1, false)
    readyAll(room)
    const { hands } = room.view().question!.deception!
    assert.equal(hands[0].tools[0], tool)
    assert.equal(hands[0].clues[0], clue)
    assert.equal(hands[0].tools.length, 3)
    assert.equal(
      ids.filter((id) => room.view(id).question!.deception!.role === 'Investigatore').length,
      4,
    )
    room.endMatch(room.view().matchNumber)
  }
})

test('Deception · i distintivi esauriti chiudono subito il caso', () => {
  const { board, answer, role, q } = play()
  answer(role('Assassino'), 'crime:0:0')
  for (const [i, h] of board().hands.entries()) answer(h.id, 'guess:' + ((i + 1) % 3) + ':1:1')
  assert.deepEqual(q().result!.winners, [role('Assassino')])
})

test('Deception · il registro riproduce ruoli, soluzione e segnalini, una rimozione annulla il caso', () => {
  const events: MatchEvent[] = []
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['deception']
  const journal = new MatchJournal(cfg, (e) => events.push(e))
  for (let i = 0; i < 6; i++) journal.run({ type: 'join', name: 'P' + i }, 0)
  const { room } = journal
  journal.run({ type: 'start' }, 1)
  for (const { id } of room.active) journal.run({ type: 'ready', id }, 2)
  const actor = () => room.active.find(({ id }) => room.view(id).question!.deception!.acting)!.id
  const answer = (choice: string) =>
    journal.run({ type: 'answer', id: actor(), question: room.view().question!.id, choice }, 3)
  answer('crime:1:0')
  answer('location:0')
  answer('mark:2:4')
  const restored = new MatchJournal(cfg, () => assert.fail())
  for (const event of events) restored.replay(event)
  for (const id of [undefined, ...room.active.map((p) => p.id)]) {
    assert.deepEqual(restored.room.view(id).question, room.view(id).question)
  }
  const { matchNumber } = room.view()
  room.setPause({ type: 'pause', matchNumber }, 4)
  room.kick({ type: 'kick', target: actor(), matchNumber })
  room.setPause({ type: 'unpause', matchNumber }, 5)
  assert.equal(room.view().question!.result!.forfeit, true)
  assert.equal(room.view().question!.deception!.solution, undefined)
  assert.ok(room.active.every((p) => !p.points))
})

const allies = { guard: true, technician: true, insider: true }

test('Undercover Allies · ruoli facoltativi, soglie e identità protette', () => {
  for (const n of [5, 6, 7, 8, 13, 14]) {
    const { role, ids, board, answer } = play(n, allies)
    const guard = role('Guardia del corpo')
    const tech = role('Tecnico di laboratorio')
    const spy = role('Infiltrato')
    const witness = role('Testimone')
    const name = (id: string) => board().hands.find((h) => h.id === id)!.name
    assert.equal(!!guard, n >= 6)
    assert.equal(!!tech, n >= 7)
    assert.equal(!!spy, n >= 8)
    const killer = role('Assassino')
    answer(killer, 'crime:0:1')
    if (guard) {
      assert.equal(board(guard).protectedWitness, name(witness))
      for (const id of [undefined, ...ids.filter((id) => id !== guard)]) {
        assert.equal(board(id).protectedWitness, undefined)
      }
      assert.deepEqual(new Set(board(witness).suspects), new Set([name(killer), name(role('Complice'))]))
    }
    if (spy) {
      assert.equal(board(spy).solution, undefined)
      assert.equal(board(spy).ally, undefined)
      assert.equal(board(spy).suspects, undefined)
    }
  }
  assert.throws(() => play(15, allies), /giocatori/i)
  assert.equal(play(8, { roles: 'accomplice', ...allies }).role('Guardia del corpo'), undefined)
  assert.equal(play(8).role('Infiltrato'), undefined)
  assert.throws(() => play(8, { technician: 'yes' }), /Deception/)
})

function firstPresentations(n = 8, options: Record<string, unknown> = allies) {
  const game = play(n, options)
  const { board, role, answer } = game
  const doctor = role('Medico legale')
  const killer = role('Assassino')
  const tech = role('Tecnico di laboratorio')
  const spy = role('Infiltrato')
  const index = (id: string) => board().hands.findIndex((h) => h.id === id)
  answer(killer, 'crime:0:1')
  answer(doctor, 'location:1')
  for (let i = 0; i < 6; i++) answer(doctor, 'mark:' + i + ':1')
  const speeches = () => {
    answer(doctor, 'present')
    for (const hand of board().hands) answer(hand.id, 'done')
  }
  return { ...game, doctor, killer, tech, spy, index, speeches }
}

test('Undercover Allies · il tecnico verifica una sola carta in privato dopo le prime presentazioni', () => {
  for (const [kind, position, correct] of [
    ['tool', 0, true],
    ['clue', 1, true],
    ['clue', 0, false],
  ] as const) {
    const { board, role, answer, killer, tech, index, speeches, ids, q, doctor } = firstPresentations(7)
    const target = index(killer)
    const check = 'check:' + target + ':' + kind + ':' + position
    assert.throws(() => answer(tech, check))
    speeches()
    assert.equal(board().stage, 'lab')
    assert.equal(q().actorId, undefined)
    assert.equal(q(tech).canAnswer, true)
    assert.throws(() => answer(role('Investigatore'), check))
    assert.throws(() => answer(tech, 'check:20:tool:0'))
    assert.throws(() => answer(tech, 'check:0:clue:4'))
    assert.throws(() => answer(tech, 'guess:' + target + ':0:1'))
    answer(tech, check)
    assert.equal(board().stage, 'replace')
    assert.equal(q().index, 2)
    assert.equal(board(tech).analysis!.match, correct)
    assert.equal(board(tech).solution, undefined)
    for (const id of [undefined, ...ids.filter((id) => id !== tech)])
      assert.equal(board(id).analysis, undefined)
    assert.throws(() => answer(tech, check))
    assert.equal(board().hands[index(tech)].badge, true)
    answer(doctor, 'replace:2:0')
    answer(doctor, 'mark:2:0')
    speeches()
    assert.equal(q().index, 3)
    assert.equal(board().stage, 'replace')
  }
})

test('Undercover Allies · l’infiltrato può perdere il proprio distintivo, senza perdere il potere', () => {
  for (const hit of [true, false]) {
    const { board, role, answer, killer, tech, spy, index, speeches, q } = firstPresentations()
    const check = 'check:' + index(killer) + ':clue:1'
    const witness = role('Testimone')
    answer(tech, 'guess:' + index(killer) + ':0:0')
    speeches()
    assert.equal(board().stage, 'lab')
    assert.throws(() => answer(spy, 'revoke:' + index(witness)))
    answer(tech, check)
    assert.equal(board(tech).analysis!.match, true)
    assert.equal(board().stage, 'revoke')
    assert.equal(q().actorId, undefined)
    assert.throws(() => answer(tech, 'revoke:' + index(witness)))
    assert.throws(() => answer(spy, 'revoke:' + index(tech)))
    assert.throws(() => answer(spy, 'revoke:9'))
    assert.throws(() => answer(spy, 'guess:' + index(killer) + ':0:1'))
    answer(spy, 'revoke:' + index(spy))
    assert.equal(board().hands[index(spy)].badge, false)
    assert.equal(board().stage, 'replace')
    assert.throws(() => answer(spy, 'guess:' + index(killer) + ':0:1'))
    answer(witness, 'guess:' + index(killer) + ':0:1')
    answer(killer, 'identify:' + index(hit ? witness : spy))
    for (const name of ['Assassino', 'Complice', 'Infiltrato'])
      assert.equal(q().result!.winners.includes(role(name)), hit)
    for (const name of ['Guardia del corpo', 'Tecnico di laboratorio', 'Testimone', 'Medico legale'])
      assert.equal(q().result!.winners.includes(role(name)), !hit)
  }
})

test('Undercover Allies · il ritiro dell’ultimo distintivo chiude il caso anche senza tecnico', () => {
  const { board, answer, spy, index, speeches, q } = firstPresentations(8, { insider: true })
  for (const h of board().hands.slice(1)) answer(h.id, 'guess:0:1:0')
  speeches()
  assert.equal(board().stage, 'revoke')
  assert.ok(index(spy) >= 0)
  answer(spy, 'revoke:0')
  assert.equal(board().stage, 'result')
  assert.equal(q().result!.winners.includes(spy), true)
})
