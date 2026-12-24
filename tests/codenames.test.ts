import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localMatch } from '../src/local-match.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import words from '../codenames.json' with { type: 'json' }
import { createDeck, validate } from '../src/config.ts'
import { languagesForPack, codePacks, parseMatchSettings } from '../src/match-settings.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function play(n = 4, mode = 'auto') {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['codenames']
  cfg.games.codenames.mode = mode
  const room = new Room(cfg)
  const ids = Array.from({ length: n }, (_, i) => room.join('P' + i).id)
  room.start(0)
  readyAll(room)
  const q = (id?: string) => room.view(id).question!
  const board = (id?: string) => q(id).code!
  const actor = () => ids.find((id) => q(id).canAnswer)!
  const answer = (value: string | null, id = actor(), draft = false) =>
    room.answer(id, q().id, value, 10001, draft)
  while (board().stage === 'roles') answer('master')
  const master = actor()
  const card = (type: string) => {
    const i = board(master).cards.findIndex((c) => !c.revealed && c.identity === type)
    assert.ok(i >= 0)
    return String(i)
  }
  const guess = (type: string) => answer(card(type))
  const other = () => (board().active === 'red' ? 'blue' : 'red')
  return { room, ids, q, board, actor, answer, master, card, guess, other }
}

test('Codenames · 13 mazzi, anche tra due pescate consecutive a cavallo del rimescolamento', () => {
  const deck = createDeck()
  assert.equal(Object.keys(codePacks).length, 13)
  for (const pack of Object.keys(codePacks) as (keyof typeof codePacks)[]) {
    for (let i = 0; i < Math.ceil(words[pack].length / 25) + 1; i++) {
      const cards = deck.codenames(pack)
      assert.equal(new Set(cards).size, 25)
      for (const language of languagesForPack(pack)) {
        const labels = cards.map((c) => c[language])
        assert.ok(labels.every(Boolean))
        assert.equal(new Set(labels).size, 25)
      }
    }
  }
  assert.throws(
    () =>
      parseMatchSettings(
        {
          rounds: [{ game: 'codenames', seconds: {}, code: { mode: 'auto', pack: 'bad' } }],
          revealSec: 5,
        },
        defaults,
        1,
      ),
    /Codenames/,
  )
  const cfg = structuredClone(defaults)
  cfg.games.codenames.mode = 'bad'
  assert.throws(() => validate(cfg), /Codenames/)
})

test('Codenames · chiave privata, ruolo, indizio valido, tentativo extra e conferme concorrenti', () => {
  const { room, ids, q, board, actor, answer, master, card, guess, other } = play(8)
  const team = board().active
  const next = other()
  assert.equal(room.deadline, 0)
  assert.equal(ids.filter((id) => board(id).master).length, 2)
  for (const id of [undefined, ...ids]) {
    const cards = board(id).cards
    assert.equal(cards.length, 25)
    if (!board(id).master) assert.ok(cards.every((c) => !('identity' in c)))
    else
      assert.deepEqual(
        [team, next, 'civilian', 'assassin'].map((t) => cards.filter((c) => c.identity === t).length),
        [9, 8, 7, 1],
      )
  }
  assert.throws(() => answer('1:due parole'))
  for (const word of Object.values(board().cards[0].word))
    assert.throws(() => answer('1:' + word.toLowerCase()))
  assert.throws(() =>
    answer(
      '1:Prova',
      ids.find((id) => id !== master)!,
    ),
  )
  answer('1:Prova')
  assert.throws(() => answer('pass'))
  assert.throws(() => answer(card(team), master))
  const agents = ids.filter((id) => q(id).canAnswer)
  const first = card(team)
  const questionId = q().id
  answer(first, agents[0], true)
  answer(card('assassin'), agents[1], true)
  assert.equal(q(agents[0]).draft, first)
  assert.equal(q().draft, undefined)
  answer(null, agents[0])
  assert.throws(() => room.answer(agents[1], questionId, null, 10002))
  assert.equal(board().cards.filter((c) => c.identity).length, 1)
  assert.equal(board().guesses, 1)
  assert.throws(() => answer(first))
  guess(team)
  assert.equal(board().active, next)
  assert.equal(board().stage, 'clue')
  answer('0:Prova')
  assert.equal(board().limit, undefined)
  guess(next)
  answer('pass')
  assert.equal(actor(), master)
  answer('∞:Prova')
  assert.equal(board().limit, undefined)
  guess('civilian')
  assert.equal(board().active, next)
})

test('Codenames · assassino, rivelazione, punteggio e ritorno al podio', () => {
  const { room, board, q, answer, guess, other } = play()
  const winner = other()
  answer('1:Prova')
  guess('assassin')
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.equal(board().winner, winner)
  assert.equal(q().result!.winners.length, 2)
  assert.ok(board().cards.every((c) => c.identity))
  for (const p of room.members) assert.equal(p.points, board(p.id).mine === winner ? 300 : 0)
  for (const phase of ['ROUND_SCOREBOARD', 'GAME_OVER']) {
    const step = room.view().resultConfirmation!
    room.answer(step.actorId, step.id, 'continue', 10002)
    assert.equal(room.phase, phase)
  }
})

test('Codenames · in tre l’agente comune può scoprire l’ultima carta degli avversari', () => {
  const { board, answer, actor, guess, q } = play(3)
  const first = board().active
  answer('∞:Prova')
  const agent = actor()
  for (let i = 0; i < 8; i++) guess(first)
  answer('pass')
  answer('2:Prova')
  assert.equal(actor(), agent)
  guess(first)
  assert.equal(board().winner, first)
  assert.ok(q().result!.winners.includes(agent))
})

test('Codenames · due giocatori, avversario simulato, bonus e vittoria cooperativa', () => {
  const { board, answer, actor, master, guess, q } = play(2)
  answer('1:Prova')
  guess('blue')
  assert.equal(board().stage, 'enemy')
  assert.equal(actor(), master)
  assert.throws(() => guess('red'))
  guess('blue')
  answer('0:Prova')
  for (let i = 0; i < 9; i++) guess('red')
  assert.equal(board().winner, 'red')
  assert.match(q().detail!, /6\/8/)
  assert.equal(q().result!.winners.length, 2)
  const group = play(6, 'coop')
  assert.equal(group.board().coop, true)
  for (let i = 0; i < 4; i++) {
    group.answer('1:Prova')
    group.guess('blue')
    group.guess('blue')
  }
  assert.equal(group.board().winner, 'blue')
  assert.equal(group.q().result!.winners.length, 0)
})

test('Codenames · indizio annullato e carta bonus riservata al capo spia avversario', () => {
  const { board, answer, master, guess, other } = play()
  const next = other()
  answer('1:Prova')
  answer('invalid', master)
  assert.equal(board().stage, 'bonus')
  assert.equal(board().active, next)
  assert.throws(() => guess('civilian'))
  guess(next)
  assert.equal(board().stage, 'clue')
  assert.equal(board().active, next)
  assert.equal(board().teams.find((t) => t.color === next)!.remaining, 7)
})

test('Codenames · il riavvio conserva la chiave privata, il mazzo e la bozza', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'codenames-recovery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'partita')
  const { room, run } = localMatch(structuredClone(defaults), file)
  const master = room.join('Alice')
  const agent = room.join('Bob')
  const code = { mode: 'coop', pack: 'potter' }
  run(
    {
      type: 'manage',
      id: master.id,
      command: {
        type: 'match_settings',
        settings: {
          rounds: [{ game: 'codenames', seconds: {}, code }],
          revealSec: 5,
        },
      },
    },
    1,
  )
  run({ type: 'start' }, 2)
  for (const id of [master.id, agent.id]) run({ type: 'ready', id }, 3)
  const current = () => room.view().question!.id
  run({ type: 'answer', id: master.id, question: current(), choice: 'master' }, 4)
  run({ type: 'answer', id: master.id, question: current(), choice: '1:Prova' }, 5)
  run({ type: 'answer', id: agent.id, question: current(), choice: '0', draft: true }, 6)
  const restored = localMatch(structuredClone(defaults), file)
  assert.equal(restored.warning(), undefined)
  const state = restored.room.view(master.id)
  assert.deepEqual(state.codeRules, code)
  assert.ok(
    state.question!.code!.cards.every((c) =>
      words.potter.some((w) => w.it === c.word.it && w.en === c.word.en),
    ),
  )
  assert.deepEqual(state.question, room.view(master.id).question)
  assert.equal(restored.room.view(agent.id).question!.draft, '0')
  assert.ok(restored.room.view().question!.code!.cards.every((c) => !c.identity))
  restored.run({ type: 'screen_back' }, 7)
  for (const p of [master, agent]) restored.run({ type: 'resume', token: p.token }, 8)
  restored.run({ type: 'unpause', matchNumber: state.matchNumber }, 9)
  restored.run({ type: 'answer', id: agent.id, question: current(), choice: null }, 10)
  assert.ok(restored.room.view().question!.code!.cards[0].revealed)
})

test('Codenames · una rimozione in pausa chiude il tabellone senza trasferire i segreti', () => {
  const { room, master, q } = play()
  const { matchNumber } = room.view()
  room.setPause({ type: 'pause', matchNumber }, 11000)
  room.kick({ type: 'kick', target: master, matchNumber })
  room.setPause({ type: 'unpause', matchNumber }, 12000)
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.equal(q().result!.forfeit, true)
  assert.ok(room.active.every((p) => !p.points))
})
