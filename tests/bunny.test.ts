import { test } from 'node:test'
import assert from 'node:assert/strict'
import base from '../bunny-decks.json' with { type: 'json' }
import extra from '../bunny-zerochiacchiere-plus.json' with { type: 'json' }
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import type { BunnyTeam } from '../src/games/round.ts'
import { readyAll } from './helpers.ts'

function setup(bunnyPlus?: boolean) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['bunny_hops']
  const room = new Room(cfg)
  for (const name of ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena']) room.join(name)
  if (bunnyPlus !== undefined) {
    const host = room.members[0].id
    const settings = room.view(host).lobbySettings!.current
    settings.rounds[0].bunnyPlus = bunnyPlus
    room.manage(host, { type: 'match_settings', settings }, 0)
  }
  room.start(1000)
  readyAll(room, 1001)
  return room
}
function advance(room: Room) {
  room.tick(room.deadline)
}

test('tre prove, squadre equilibrate, carte riservate e punteggi individuali', () => {
  const room = setup()
  const seen = new Set<string>()
  const teams = new Map<string, BunnyTeam>()
  for (let turn = 0; turn < 6; turn++) {
    const prep = room.view().question!
    assert.match(prep.prompt, /^Preparazione/)
    assert.equal(room.view().phaseDurationMs, defaults.games.bunny_hops.prepareTimeSec * 1000)
    advance(room)
    assert.equal(room.view().phaseDurationMs, defaults.games.bunny_hops.turnTimeSec * 1000)
    const host = room.view().question!
    assert.equal(host.bunny?.team, turn % 2 === 0 ? 'A' : 'B')
    assert.equal(host.bunny?.yourTeam, undefined)
    for (const p of room.members) {
      const team = room.view(p.id).question!.bunny?.yourTeam
      assert.ok(team)
      if (turn === 0) teams.set(p.id, team)
      assert.equal(team, teams.get(p.id))
    }
    const suggester = room.members.find((p) => room.view(p.id).question!.canAnswer)!
    assert.ok(suggester)
    const secret = room.view(suggester.id).question!
    assert.equal(secret.bunny?.yourTeam, host.bunny?.team)
    assert.match(secret.detail!, /Carta: /)
    const card = secret.bunny?.card
    assert.ok(card)
    assert.equal(secret.bunny?.canUndo, false)
    assert.ok(!seen.has(card))
    seen.add(card)
    assert.ok(!host.detail!.includes(card))
    assert.equal(host.bunny?.card, undefined)
    for (const p of room.members.filter((p) => p.id !== suggester.id)) {
      const spectator = room.view(p.id).question!
      assert.ok(!spectator.detail!.includes(card))
      assert.equal(spectator.bunny?.card, undefined)
      assert.throws(() => room.answer(p.id, host.id, 'correct', room.deadline - 1))
    }
    if (turn % 2 === 0) {
      room.answer(suggester.id, host.id, 'correct', room.deadline - 1)
      assert.equal(room.view(suggester.id).question!.bunny?.canUndo, true)
      room.answer(suggester.id, host.id, 'undo', room.deadline - 1)
      assert.equal(room.view(suggester.id).question!.bunny?.canUndo, false)
      assert.throws(() => room.answer(suggester.id, host.id, 'undo', room.deadline - 1))
      room.answer(suggester.id, host.id, 'correct', room.deadline - 1)
    }
    advance(room)
    advance(room)
  }
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.ok(room.members.every((p) => p.points === 0 || p.points === 300))
  assert.ok(room.members.some((p) => p.points === 300))
  assert.ok(room.members.some((p) => p.points === 0))
})

test('senza risposte nessuno guadagna punti', () => {
  const room = setup()
  for (let i = 0; i < 18; i++) advance(room)
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  assert.ok(room.members.every((p) => p.points === 0))
})

test('Lo schermo mostra indovinate, passate, sbagliate e carta scaduta solo al termine del turno', () => {
  const room = setup()
  advance(room)
  const who = room.members.find((p) => room.view(p.id).question?.canAnswer)!
  const id = room.view().question!.id
  const plays = ['correct', 'pass', 'wrong', 'correct', 'undo']
  const cards = plays.map((action) => {
    const card = room.view(who.id).question!.bunny!.card!
    room.answer(who.id, id, action, room.deadline - 1)
    assert.equal(room.view().question!.bunny?.cards, undefined)
    return card
  })
  advance(room)
  assert.deepEqual(room.view().question!.bunny?.cards, [
    { label: cards[0], status: 'correct' },
    { label: cards[1], status: 'pass' },
    { label: cards[2], status: 'wrong' },
    { label: cards[3], status: 'wrong' },
    { label: cards[4], status: 'wrong' },
  ])
  assert.equal(room.view().question!.received, 1)
  advance(room)
  assert.equal(room.view().question!.bunny?.cards, undefined)
})

test('il suggeritore viene sostituito anche durante la preparazione e il rientrato resta spettatore', () => {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['bunny_hops']
  const room = new Room(cfg)
  const guest = room.join('Elena')
  for (const name of ['Anna', 'Bruno', 'Carla', 'Dario']) room.join(name)
  room.disconnect(guest.id, 0)
  room.start(1000)
  readyAll(room, 1001)
  room.resume(guest.token, 1050)
  const leader = room.members.find((p) => p.name === room.view().question!.bunny!.suggester)!
  room.disconnect(leader.id, 1100)
  const prep = room.view(guest.id).question!.bunny!
  assert.notEqual(prep.suggester, leader.name)
  assert.equal(prep.yourTeam, undefined)
  advance(room)
  const turn = room.view(guest.id).question!.bunny!
  assert.equal(turn.suggester, prep.suggester)
  assert.equal(turn.yourTeam, undefined)
  assert.equal(turn.card, undefined)
})

test('zerochiacchiere+ aggiunge le carte alla categoria corretta solo se selezionato', () => {
  const keys = { Mimo: 'mimo', Descrizione: 'descrizione', Canzoni: 'suoni' } as const
  for (const enabled of [true, false, undefined]) {
    const room = setup(enabled)
    for (let turn = 0; turn < 6; turn++) {
      advance(room)
      const { id, actorId, bunny } = room.view().question!
      const key = keys[bunny!.category as keyof typeof keys]
      const expected = turn % 2 ? [] : [...base[key], ...(enabled ? extra[key] : [])]
      const drawn: string[] = []
      for (let i = 0; i < expected.length; i++) {
        drawn.push(room.view(actorId).question!.bunny!.card!)
        room.answer(actorId!, id, 'pass', room.deadline - 1)
      }
      assert.equal(room.view(actorId).question!.bunny!.card, '')
      assert.deepEqual(drawn.sort(), expected.sort())
      advance(room)
      advance(room)
    }
  }
})
