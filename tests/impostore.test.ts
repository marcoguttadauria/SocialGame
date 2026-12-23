import assert from 'node:assert/strict'
import { test } from 'node:test'
import defaults from '../config.default.json' with { type: 'json' }
import cards from '../impostore.json' with { type: 'json' }
import { createDeck, liveRandomness } from '../src/config.ts'
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup(count: number, beforeDeal?: (room: Room) => void, legacyRules = false) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['impostore']
  cfg.match.timers.transitionSec = 0
  const room = new Room(cfg, { ...liveRandomness, integer: () => 0 })
  room.useLegacyImpostoreRules = legacyRules
  const players = Array.from({ length: count }, (_, i) => room.join(`P${i + 1}`))
  const { clueTimeSec, discussionTimeSec, voteTimeSec, guessTimeSec } = cfg.games.impostore
  room.manage(players[0].id, {
    type: 'match_settings',
    settings: {
      rounds: [{
        game: 'impostore',
        seconds: { clueTimeSec, discussionTimeSec, voteTimeSec, guessTimeSec },
        impostorePack: 'uncensored',
      }],
      revealSec: 1,
      transitionSec: 0,
    },
  }, 0)
  assert.equal(room.view(players[0].id).lobbySettings?.current.rounds[0].impostorePack, 'uncensored')
  room.start(0)
  beforeDeal?.(room)
  readyAll(room)
  const question = (who?: string) => room.view(who).question!
  const act = (who: string, value: string | null, draft = false) =>
    room.answer(who, question().id, value, room.deadline - 1, draft)
  const advance = () => room.tick(room.deadline)
  const votePhase = () => {
    while (question().impostore!.stage === 'clue') act(question().actorId!, 'clue')
    assert.equal(question().impostore!.stage, 'discussion')
    advance()
    assert.equal(question().impostore!.stage, 'vote')
  }
  const impostors = players.filter((p) => question(p.id).secretRole === 'Impostore')
  const innocents = players.filter((p) => question(p.id).impostore!.word)
  return { room, players, impostors, innocents, question, act, advance, votePhase }
}

test('L’Impostore · fasce da 4 a 16 e carte private', () => {
  for (const [first, last, expected] of [[4, 6, 1], [7, 10, 2], [11, 14, 3], [15, 16, 4]]) {
    for (let count = first; count <= last; count++) {
      const { players, impostors, innocents, question } = setup(count)
      assert.equal(impostors.length, expected)
      assert.equal(innocents.length, count - expected)
      assert.equal(question().impostore?.count, expected)
      const card = cards.uncensored[0]
      assert.equal(question().category, card.category)
      assert.equal(question().secretRole, undefined)
      for (const p of innocents) assert.equal(question(p.id).impostore?.word, card.word)
      for (const who of [undefined, ...impostors.map((p) => p.id)])
        assert.ok(!JSON.stringify(question(who)).includes(card.word))
      for (const who of [undefined, ...players.map((p) => p.id)])
        assert.equal(question(who).impostore?.revealedRoles, undefined)
    }
  }
  const { room, players, question } = setup(7, (room) => room.disconnect(room.members[6].id, 1))
  assert.equal(question().impostore?.count, 1)
  room.resume(players[6].token, 10001)
  assert.equal(question().impostore?.clueRound?.count, 3)
  assert.equal(question(players[6].id).impostore?.word, undefined)
  assert.equal(question(players[6].id).secretRole, undefined)
})

test('L’Impostore · tutti parlano in ogni giro prima della discussione e del voto', () => {
  for (const [count, rounds] of [[4, 3], [6, 3], [7, 2], [16, 2]]) {
    const { players, question, act, advance } = setup(count)
    for (let round = 1; round <= rounds; round++) {
      const heard = new Set<string>()
      for (let i = 1; i <= count; i++) {
        const q = question()
        assert.equal(q.impostore?.stage, 'clue')
        assert.deepEqual(q.impostore?.clueRound, { index: round, count: rounds })
        assert.equal(q.index, i)
        const speaker = q.actorId!
        heard.add(speaker)
        const listener = players.find((p) => p.id !== speaker)!
        assert.throws(() => act(listener.id, speaker, true), /Scelta non valida/)
        act(speaker, 'clue')
      }
      assert.deepEqual(heard, new Set(players.map((p) => p.id)))
    }
    assert.equal(question().impostore?.stage, 'discussion')
    advance()
    assert.equal(question().impostore?.stage, 'vote')
  }
})

test('L’Impostore · il voto resta segreto e un tentativo equivalente salva tutta la squadra', () => {
  const { impostors, innocents, question, act, votePhase, room, advance } = setup(7)
  const [caught, accomplice] = impostors
  const [voter, other] = innocents
  assert.throws(() => act(other.id, 'clue'), /Azione non disponibile/)
  votePhase()
  assert.throws(() => act(voter.id, voter.id, true), /Voto non valido/)
  act(voter.id, caught.id, true)
  assert.equal(question(voter.id).draft, caught.id)
  assert.equal(question(other.id).draft, undefined)
  assert.equal(question().result, undefined)
  act(other.id, caught.id, true)
  act(other.id, null)
  advance()
  assert.equal(question().actorId, caught.id)
  assert.equal(question().impostore?.word, undefined)
  assert.equal(question(accomplice.id).impostore?.revealedRoles, undefined)
  assert.throws(() => act(accomplice.id, cards.uncensored[0].word), /Azione non disponibile/)
  act(caught.id, 'DIRE IL NÓME DELL’EX!!!')
  assert.deepEqual(question().result?.winners, impostors.map((p) => p.id))
  assert.equal(question().result?.totals[caught.id], 2)
  assert.equal(question().impostore?.word, cards.uncensored[0].word)
  assert.equal(question().impostore?.revealedRoles?.length, 2)
  assert.deepEqual(room.members.map((p) => p.points), [300, 300, 0, 0, 0, 0, 0])
  advance()
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
})

test('L’Impostore · esiti di vittoria, parità, assenza di voti e scadenza del tentativo', () => {
  for (const scenario of ['wrong-guess', 'timeout', 'wrong-suspect', 'empty']) {
    const { impostors, innocents, question, act, advance, votePhase } = setup(7)
    const [caught, accomplice] = impostors
    const [voter, other] = innocents
    votePhase()
    if (scenario === 'wrong-guess' || scenario === 'timeout') {
      act(voter.id, caught.id)
      act(accomplice.id, caught.id)
      advance()
      if (scenario === 'wrong-guess') act(caught.id, 'Scoreggia in ascensore')
      else advance()
      assert.deepEqual(question().result?.winners, [voter.id])
      assert.equal(question().result?.outcomes[voter.id].delta, 200)
      assert.equal(question().result?.outcomes[accomplice.id].delta, 0)
    } else {
      if (scenario !== 'empty') act(other.id, voter.id)
      advance()
      assert.deepEqual(question().result?.winners, scenario === 'empty' ? [] : impostors.map((p) => p.id))
    }
  }
})

test('L’Impostore · solo i pari merito parlano e solo gli altri votano nel ballottaggio', () => {
  const { impostors, innocents, question, act, advance, votePhase } = setup(7)
  const [caught] = impostors
  const [rival, initialVoter, runoffVoter] = innocents
  votePhase()
  act(initialVoter.id, caught.id)
  act(runoffVoter.id, rival.id)
  advance()
  const candidates = new Set([caught.id, rival.id])
  const speakers = new Set<string>()
  for (let i = 0; i < candidates.size; i++) {
    const q = question()
    assert.equal(q.impostore?.stage, 'extra_clue')
    assert.deepEqual(new Set(q.impostore?.finalists), candidates)
    assert.equal(q.impostore?.word, undefined)
    assert.equal(q.impostore?.revealedRoles, undefined)
    assert.equal(q.result, undefined)
    assert.throws(() => act(initialVoter.id, 'clue'), /Azione non disponibile/)
    speakers.add(q.actorId!)
    if (i === 0) act(q.actorId!, 'clue')
    else advance()
  }
  assert.deepEqual(speakers, candidates)
  assert.equal(question().impostore?.stage, 'runoff')
  assert.equal(question().received, 0)
  assert.equal(question().expected, 5)
  for (const id of candidates) {
    assert.equal(question(id).canAnswer, false)
    assert.equal(question(id).options.length, 0)
    assert.throws(() => act(id, caught.id), /Azione non disponibile/)
  }
  assert.deepEqual(new Set(question(runoffVoter.id).options.map((p) => p.id)), candidates)
  assert.throws(() => act(runoffVoter.id, initialVoter.id), /Voto non valido/)
  act(runoffVoter.id, caught.id, true)
  advance()
  assert.equal(question().impostore?.stage, 'guess')
  assert.equal(question().actorId, caught.id)
  act(caught.id, 'Risposta sbagliata')
  assert.deepEqual(question().result?.winners, [runoffVoter.id])
  assert.equal(question().result?.totals[caught.id], 1)
  assert.equal(question().result?.totals[rival.id], 0)
})

test('L’Impostore · parità persistente e ballottaggio senza voti chiudono il turno', () => {
  for (const withVotes of [true, false]) {
    const { impostors, innocents, question, act, advance, votePhase } = setup(7)
    const [caught] = impostors
    const [rival, first, second] = innocents
    votePhase()
    act(first.id, caught.id)
    act(second.id, rival.id)
    advance()
    while (question().impostore?.stage === 'extra_clue') advance()
    assert.equal(question().impostore?.stage, 'runoff')
    if (withVotes) {
      act(first.id, caught.id)
      act(second.id, rival.id)
    }
    advance()
    assert.deepEqual(question().result?.winners, impostors.map((p) => p.id))
  }

  const { players, impostors, question, act, advance, votePhase } = setup(4)
  votePhase()
  for (const [index, player] of players.entries()) act(player.id, players[(index + 1) % players.length].id)
  for (const _ of players) {
    assert.equal(question().impostore?.stage, 'extra_clue')
    advance()
  }
  assert.deepEqual(question().result?.winners, impostors.map((p) => p.id))
})

test('L’Impostore · le partite già avviate con le vecchie regole mantengono un giro e nessun ballottaggio', () => {
  const { players, impostors, innocents, question, act, advance } = setup(7, undefined, true)
  assert.equal(question().impostore?.clueRound?.count, 1)
  for (const _ of players) act(question().actorId!, 'clue')
  assert.equal(question().impostore?.stage, 'discussion')
  advance()
  assert.equal(question().impostore?.stage, 'vote')
  const [caught] = impostors
  const [first, second] = innocents
  act(first.id, caught.id)
  act(second.id, first.id)
  advance()
  assert.deepEqual(question().result?.winners, impostors.map((p) => p.id))
})

test('L’Impostore · due mazzi condividono la pesca senza doppioni', () => {
  const deck = createDeck()
  const first = deck.impostore('bar')
  const second = deck.impostore('uncensored')
  assert.ok(cards.bar.includes(first))
  assert.ok(cards.uncensored.includes(second))
  const full = [...cards.bar, ...cards.uncensored]
  const drawn = [first, second]
  while (drawn.length < full.length) drawn.push(deck.impostore('mixed'))
  assert.equal(new Set(drawn.map((c) => c.word)).size, full.length)
})
