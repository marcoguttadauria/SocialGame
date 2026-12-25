import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { liveRandomness } from '../src/config.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localMatch } from '../src/local-match.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

// Keep P0 as Hitler. Deal five mixed hands (F, F, L), then F, L.
function play(n: number) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['secret_hitler']
  const order = [...'LLLLLLFFFFFFFFFFF']
  const draws: number[] = []
  for (const card of [...'FFLFFLFFLFFLFFLFL'].reverse()) {
    const i = order.lastIndexOf(card)
    draws.push(i)
    order[i] = order[order.length - 1]
    order.pop()
  }
  let shuffle = false
  const room = new Room(cfg, {
    ...liveRandomness,
    integer(max) {
      if (max === 17) shuffle = true
      return shuffle && draws.length > 1 ? draws.shift()! : max - 1
    },
  })
  const ids = Array.from({ length: n }, (_, i) => room.join('P' + i).id)
  room.start(0)
  readyAll(room)
  const q = (id?: string) => room.view(id).question!
  const board = (id?: string) => q(id).parliament!
  const actor = () => ids.find((id) => q(id).canAnswer)!
  const answer = (value: string | null, id = actor(), draft = false) =>
    room.answer(id, q().id, value, 10001, draft)
  const all = (value: string) => {
    for (const id of ids.filter((i) => q(i).canAnswer)) answer(value, id)
  }
  function elect(target = q(actor()).options.find((o) => o.id !== ids[0])!.id) {
    assert.equal(board().stage, 'nominate')
    answer(target)
    all('yes')
  }
  function law(index = '0') {
    elect()
    assert.equal(board().stage, 'discard')
    answer('0')
    answer(index)
  }
  all('seen')
  return { room, ids, q, board, actor, answer, all, elect, law }
}

test('Secret Hitler · numero di giocatori, ruoli e alleati privati', () => {
  assert.throws(() => play(4))
  assert.throws(() => play(11))
  for (const [i, count] of [1, 1, 2, 2, 3, 3].entries()) {
    const { board, ids } = play(i + 5)
    assert.equal(board().identity, undefined)
    assert.ok(board().roster.every((p) => !p.role))
    assert.equal(board(ids[0]).identity?.role, 'Hitler')
    assert.equal(board(ids[0]).identity?.allies.length, i < 2 ? 1 : 0)
    for (const id of ids.slice(1, count + 1)) {
      assert.equal(board(id).identity?.role, 'Fascista')
      assert.equal(board(id).identity?.allies.length, count)
      assert.ok(board(id).identity?.allies.includes('P0 · Hitler'))
    }
    for (const id of ids.slice(count + 1))
      assert.deepEqual(board(id).identity, { role: 'Liberale', allies: [] })
  }
})

test('Secret Hitler · voto coperto, parità, limiti di mandato e carte private', () => {
  const { ids, room, board, q, actor, answer, all, elect } = play(6)
  assert.equal(room.deadline, 0)
  assert.throws(() => answer(actor()))
  answer(ids[1])
  answer('no', ids[0], true)
  assert.equal(q(ids[0]).draft, 'no')
  assert.equal(q(ids[1]).draft, undefined)
  answer(null, ids[0])
  assert.throws(() => answer('yes', ids[0]))
  for (const id of ids.slice(1, 4)) answer('yes', id)
  assert.equal(board().ballot, undefined)
  all('no')
  assert.equal(board().ballot?.passed, false)
  assert.equal(board().failures, 1)
  elect(ids[1])
  assert.equal(q(actor()).options.length, 3)
  assert.deepEqual(q().options, [])
  assert.deepEqual(q(ids[1]).options, [])
  assert.throws(() => answer('0', ids[1]))
  answer('0')
  assert.equal(q(ids[1]).options.length, 2)
  assert.equal(q(ids[0]).options.length, 0)
  assert.throws(() => answer('veto'))
  answer('1')
  assert.equal(board().liberal, 1)
  assert.equal(board().failures, 0)
  assert.equal(actor(), ids[1])
  assert.throws(() => answer(ids[0]))
  answer(ids[2])
  all('no')
  assert.throws(() => answer(ids[1]))
  assert.throws(() => answer(ids[0]))
})

test('Secret Hitler · il caos cancella i limiti e salta il potere', () => {
  const { actor, q, answer, all, law, board } = play(7)
  law()
  for (let i = 0; i < 3; i++) {
    answer(q(actor()).options[0].id)
    all('no')
  }
  assert.equal(board().stage, 'nominate')
  assert.equal(board().fascist, 2)
  assert.equal(board().failures, 0)
  assert.equal(q(actor()).options.length, 6)
})

test('Secret Hitler · indagini riservate, elezione speciale e ripresa dell’ordine', () => {
  const { law, ids, answer, actor, board, q, all } = play(9)
  law()
  answer(ids[0])
  assert.equal(board(actor()).report, 'P0 · Partito fascista')
  assert.equal(board().report, undefined)
  assert.equal(board(ids[1]).report, undefined)
  answer('seen')
  law()
  assert.ok(!q(actor()).options.some((o) => o.id === ids[0]))
  answer(ids[2])
  answer('seen')
  law()
  assert.equal(board().stage, 'special')
  answer(ids[2])
  assert.equal(actor(), ids[2])
  answer(q(actor()).options[0].id)
  all('no')
  assert.equal(actor(), ids[2])
  assert.equal(board().special, false)
})

test('Secret Hitler · ispezione senza riordino, esecuzione di Hitler e classifica', () => {
  const { law, ids, answer, actor, board, q, elect, room } = play(5)
  law()
  law()
  law()
  const top = board(actor()).peek
  assert.deepEqual(top, ['Fascista', 'Fascista', 'Liberale'])
  assert.equal(board().peek, undefined)
  answer('seen')
  elect()
  assert.deepEqual(
    q(actor()).options.map((o) => o.label),
    top,
  )
  answer('0')
  answer('0')
  answer(ids[0])
  assert.deepEqual(q().result?.winners, ids.slice(2))
  assert.equal(board().roster[0].role, 'Hitler')
  assert.deepEqual(
    room.members.map((p) => p.points),
    [0, 0, 300, 300, 300],
  )
  for (const phase of ['ROUND_SCOREBOARD', 'GAME_OVER']) {
    const step = room.view().resultConfirmation!
    room.answer(step.actorId, step.id, 'continue', 20000)
    assert.equal(room.phase, phase)
  }
})

test('Secret Hitler · vittoria elettorale e vittoria con cinque leggi liberali', () => {
  const game = play(5)
  game.law()
  game.law()
  game.law()
  game.answer('seen')
  game.elect(game.ids[0])
  assert.deepEqual(game.q().result?.winners, game.ids.slice(0, 2))
  const liberals = play(5)
  for (let i = 0; i < 5; i++) liberals.law('1')
  assert.deepEqual(liberals.q().result?.winners, liberals.ids.slice(2))
})

test('Secret Hitler · eliminazioni, rimescolamento e veto accettato o rifiutato', () => {
  for (const accept of [true, false]) {
    const { law, board, q, actor, ids, answer, elect, all } = play(6)
    law()
    law()
    law()
    answer('seen')
    law()
    answer(ids[5])
    assert.equal(board(ids[5]).eliminated, true)
    assert.equal(board().roster[5].role, undefined)
    assert.equal(q(actor()).options.length, 3)
    law()
    assert.equal(board().draw, 12)
    answer(ids[4])
    if (accept)
      for (let i = 0; i < 2; i++) {
        answer(q(actor()).options[0].id)
        assert.equal(q().expected, 4)
        assert.throws(() => answer('yes', ids[5]))
        all('no')
      }
    elect()
    answer('1')
    answer('veto')
    answer(accept ? 'yes' : 'no')
    if (!accept) {
      assert.throws(() => answer('veto'))
      answer('0')
    }
    if (accept) {
      assert.equal(board().liberal, 1)
      assert.equal(board().failures, 0)
      assert.ok(board().history[0].includes('Caos'))
      continue
    }
    assert.equal(board().fascist, 6)
    assert.deepEqual(q().result?.winners, ids.slice(0, 2))
  }
})

test('Secret Hitler · la modalità test adatta il tavolo e conclude una partita', () => {
  const r = new Room(defaults)
  r.startTest('trivia', 0)
  r.startTest('secret_hitler', 1)
  assert.equal(r.active.length, 5)
  for (let i = 0; i < 150 && r.phase !== 'GAME_OVER'; i++) r.advanceTest(2 + i)
  assert.equal(r.phase, 'GAME_OVER')
  r.startTest('trivia', 200)
  assert.equal(r.active.length, 4)
})

test('Secret Hitler · dopo il riavvio ruoli, mano e scarto in sospeso restano privati', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'parlamento-recovery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'partita')
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['secret_hitler']
  const { room, run } = localMatch(cfg, file)
  const players = Array.from({ length: 7 }, (_, i) => room.join('P' + i))
  run({ type: 'start' }, 1)
  for (const { id } of players) run({ type: 'ready', id }, 2)
  const answer = (id: string, choice: string, draft = false) =>
    run({ type: 'answer', id, question: room.view().question!.id, choice, draft }, 3)
  for (const { id } of players) answer(id, 'seen')
  const president = players.find((p) => room.view(p.id).question!.canAnswer)!
  const chancellor = players.find((p) => p !== president)!
  answer(president.id, chancellor.id)
  for (const { id } of players) answer(id, 'yes')
  answer(president.id, '1', true)
  const restored = localMatch(structuredClone(defaults), file)
  assert.equal(restored.warning(), undefined)
  const state = restored.room.view()
  assert.deepEqual(state.question!.options, [])
  assert.equal(state.question!.draft, undefined)
  for (const { id } of players) assert.deepEqual(restored.room.view(id).question, room.view(id).question)
  restored.run({ type: 'screen_back' }, 4)
  for (const { token } of players) restored.run({ type: 'resume', token }, 5)
  restored.run({ type: 'unpause', matchNumber: state.matchNumber }, 6)
  restored.run({ type: 'answer', id: president.id, question: state.question!.id, choice: null }, 7)
  const hand = (id: string) => restored.room.view(id).question!.options.map((o) => o.label)
  const cards = room.view(president.id).question!.options
  assert.deepEqual(hand(chancellor.id), [cards[0].label, cards[2].label])
  assert.deepEqual(hand(president.id), [])
  restored.run({ type: 'pause', matchNumber: state.matchNumber }, 8)
  restored.run({ type: 'kick', target: chancellor.id, matchNumber: state.matchNumber }, 9)
  restored.run({ type: 'unpause', matchNumber: state.matchNumber }, 10)
  assert.equal(restored.room.view().question!.result?.forfeit, true)
  assert.ok(restored.room.active.every((p) => p.points === 0))
})
