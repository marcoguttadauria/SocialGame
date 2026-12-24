import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { MatchJournal, type MatchEvent } from '../src/match-journal.ts'
import {
  parseProfile,
  parseReaction,
  playerView,
  validVoice,
  voiceRate,
  voiceSeconds,
} from '../src/player-media.ts'

test('il profilo è personale, modificabile solo in lobby e recuperabile dal registro', () => {
  const events: MatchEvent[] = []
  const journal = new MatchJournal(structuredClone(defaults), (event) => events.push(event))
  for (const name of ['Anna', 'Bea', 'Dino', 'Gio']) journal.run({ type: 'join', name }, 0)
  const { room } = journal
  const { id } = room.members[1]
  const profile = { face: 2, color: 4 }
  journal.run({ type: 'profile', id, profile }, 1)
  assert.equal(room.view().players[0].profile, undefined)
  assert.deepEqual(room.view().players[1].profile, profile)
  const restored = new MatchJournal(structuredClone(defaults), () => assert.fail())
  for (const event of events) restored.replay(event)
  assert.deepEqual(restored.room.view().players, room.view().players)
  assert.throws(() => room.setProfile('assente', profile))
  room.setProfile(id, null)
  assert.equal(room.view().players[1].profile, undefined)
  room.start(2)
  assert.throws(() => room.setProfile(id, profile))
})

test('avatar non validi, HTML e foto fuori limite vengono respinti', () => {
  for (const input of [
    { face: 1, color: 1, samples: 'extra' },
    { face: 4, color: 1 },
    { face: 0, color: 6 },
    { face: -1, color: 2 },
    { face: 1.2, color: 3 },
    'data:image/svg+xml,<svg/>',
    'data:image/jpeg;base64,/9j/AAAA',
    'data:image/jpeg;base64,/9j/' + 'A'.repeat(12000),
    '"><img src=x>',
    undefined,
  ])
    assert.throws(() => parseProfile(input))
})

test('una foto viene trasferita una sola volta per connessione e solo a chi è entrato', () => {
  const room = new Room(structuredClone(defaults))
  const member = room.join('Anna')
  member.profile = 'jpeg'
  const first = {}
  assert.equal(playerView(first, room.view(), false).players[0].profile, undefined)
  assert.equal(playerView(first, room.view(), true).players[0].profile, 'jpeg')
  assert.equal(playerView(first, room.view(), true).players[0].profile, '')
  assert.equal(playerView({}, room.view(), true).players[0].profile, 'jpeg')
  member.profile = 'seconda foto'
  assert.equal(playerView(first, room.view(), true).players[0].profile, 'seconda foto')
})

test('il vocale rispetta il limite WebSocket e condivide la pausa con gli altri pulsanti', () => {
  const samples = Buffer.alloc(voiceRate * voiceSeconds, 128).toString('base64')
  assert.ok(validVoice(samples))
  assert.ok(JSON.stringify({ type: 'react', button: 'voice', samples }).length < 65536)
  for (const bad of [
    null,
    '',
    'data:audio/mp3',
    samples + 'AAAA',
    samples.slice(0, -1),
    '<' + samples.slice(1),
  ])
    assert.throws(() => parseReaction({ button: 'voice', samples: bad }))
  assert.deepEqual(parseReaction({ button: 'clown', samples }), { type: 'reaction', button: 'clown' })
  const room = new Room(structuredClone(defaults))
  const { id } = room.join('Anna')
  assert.ok(room.react(id, 'voice', 0))
  assert.ok(!room.react(id, 'clown', 2999))
  assert.ok(room.react(id, 'clown', 3000))
  assert.ok(!room.react(id, 'voice', 3001))
  room.cfg.crowdReactions.enabled = false
  assert.ok(!room.react(id, 'voice', 6000))
})
