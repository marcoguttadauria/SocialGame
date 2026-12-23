import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

const sketch = '[[[20,30],[400,400]]]'

function drawingRoom(game: string, count = 4) {
  const room = new Room({ ...defaults, match: { ...defaults.match, roundOrder: [game] } })
  for (let i = 0; i < count; i++) room.join(`Giocatore ${i + 1}`)
  room.start(0)
  readyAll(room)
  return room
}

function answer(room: Room, player: string, value: string) {
  return room.answer(player, room.view().question!.id, value, room.deadline ? room.deadline - 1 : 10000)
}

test('Indovina la parola: tentativi pubblici, soluzione privata e punti proporzionali al tempo', () => {
  const room = drawingRoom('indovina_parola')
  const [artist, first, second, third] = room.members
  const choices = room.view(artist.id).question!.options
  assert.equal(new Set(choices.map((choice) => choice.label)).size, 3)
  assert.deepEqual(room.view().question!.options, [])
  assert.deepEqual(room.view(first.id).question!.options, [])
  assert.throws(() => answer(room, first.id, choices[0].id))
  const { id, label } = choices[0]
  const chooseId = room.view().question!.id
  answer(room, artist.id, id)
  assert.equal(room.phase, 'PHASE_PLAY')
  assert.equal(room.view(artist.id).question!.prompt, label)
  assert.notEqual(room.view().question!.prompt, label)
  assert.throws(() => room.answer(artist.id, chooseId, sketch, room.deadline - 1))
  assert.throws(() => answer(room, artist.id, '[[[1001,4]]]'))
  assert.equal(answer(room, artist.id, sketch), 'screen')
  assert.equal(room.view().question!.drawing, sketch)
  assert.equal(room.view(first.id).question!.drawing, undefined)
  room.disconnect(artist.id, room.deadline - 200)
  room.resume(artist.token, room.deadline - 100)
  assert.equal(room.view(artist.id).question!.drawing, sketch)
  answer(room, artist.id, '[]')
  assert.equal(room.view().question!.drawing, undefined)
  const duration = room.view().phaseDurationMs
  const start = room.deadline - duration
  const attempt = (p: typeof first, value: string, fraction: number, pauseMs = 0) =>
    room.answer(p.id, room.view().question!.id, value, start + duration * fraction + pauseMs)
  attempt(first, 'parola inventata', 0.05)
  assert.equal(room.view().question!.received, 0)
  assert.equal(room.view(first.id).question!.guessFailed, true)
  assert.deepEqual(room.view().question!.guessAttempts, [
    { playerId: first.id, correct: false, text: 'parola inventata' },
  ])
  attempt(first, `  ${label.toUpperCase()}  `, 0.1)
  assert.equal(room.view(first.id).question!.selected, 'corretta')
  assert.equal(room.view().question!.guessAttempts?.at(-1)?.text, undefined)
  assert.deepEqual(room.view().question!.guessers, [
    { id: first.id, guessed: true },
    { id: second.id, guessed: false },
    { id: third.id, guessed: false },
  ])
  assert.equal(room.view(second.id).question!.guessAttempts, undefined)
  assert.throws(() => answer(room, first.id, label))
  const matchNumber = room.view().matchNumber
  room.setPause({ type: 'pause', matchNumber }, start + duration * 0.25)
  room.setPause({ type: 'unpause', matchNumber }, start + duration * 0.25 + 20000)
  attempt(second, label, 0.45, 20000)
  attempt(third, label, 0.75, 20000)
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.equal(room.view().question!.prompt, label)
  assert.deepEqual(
    room.members.map((p) => p.points),
    [50, 90, 55, 25],
  )
  room.tick(room.deadline)
  assert.ok(room.view(first.id).question!.guessArtist)
  assert.equal(room.view().question!.received, 0)
  room.tick(room.deadline)
  assert.equal(room.view().question!.kind, 'guess_draw')
  room.tick(room.deadline)
  assert.equal(room.phase, 'PHASE_REVEAL')
  assert.deepEqual(
    room.members.map((p) => p.points),
    [50, 90, 55, 25],
  )
})

for (const count of [4, 5, 16]) {
  test(`Catena di disegni con ${count} giocatori: passaggi privati e voto finale`, () => {
    const room = drawingRoom('catena_disegni', count)
    const players = room.members
    const steps = count === 4 ? 3 : 5
    const late = 500000
    const initialId = room.view().question!.id
    assert.equal(room.deadline, 0)
    assert.equal(room.tick(late), false)
    for (let step = 0; step < steps; step++) {
      assert.equal(room.view().question!.index, step + 1)
      assert.equal(room.view().question!.drawing, undefined)
      assert.equal(room.view().question!.chainSteps, undefined)
      for (const [i, p] of players.entries()) {
        const q = room.view(p.id).question!
        const origin = (i - step + count) % count
        if (step === 0) {
          assert.equal(q.id, initialId)
          room.answer(p.id, initialId, `Frase ${i + 1}`, late + i)
        }
        else if (step % 2) {
          assert.equal(q.kind, 'chain_draw')
          assert.equal(
            q.prompt,
            step === 1 ? `Frase ${origin + 1}` : `Descrizione ${(i - 1 + count) % count}`,
          )
          answer(room, p.id, sketch)
        } else {
          assert.equal(q.kind, 'chain_write')
          assert.equal(q.drawing, sketch)
          answer(room, p.id, `Descrizione ${i}`)
        }
      }
    }

    for (const [index, player] of players.entries()) {
      const q = room.view().question!
      assert.equal(q.kind, 'chain_show')
      assert.deepEqual(
        q.chainSteps?.map(({ author }) => author),
        Array.from({ length: steps }, (_, step) => players[(index + step) % count].name),
      )
      assert.equal(q.chainSteps?.[0].author, player.name)
      assert.equal(room.view().phaseDurationMs, 120000)
      if (index % 2 !== 0) room.tick(room.deadline)
      else {
        for (const p of players.slice(0, -1)) answer(room, p.id, 'seen')
        assert.equal(room.view().question!.id, q.id)
        assert.equal(room.view().question!.received, players.length - 1)
        assert.throws(() => answer(room, players[0].id, 'seen'))
        answer(room, players.at(-1)!.id, 'seen')
      }
    }
    assert.equal(room.view().question!.kind, 'chain_vote')
    assert.throws(() => answer(room, players[0].id, players[0].id))
    for (const [i, p] of players.entries()) answer(room, p.id, players[i === 0 ? 1 : 0].id)
    assert.equal(room.phase, 'PHASE_REVEAL')
    assert.deepEqual(room.view().question!.result!.winners, [players[0].id])
    assert.equal(players[0].points, 150)
    room.tick(room.deadline)
    assert.equal(room.phase, 'ROUND_SCOREBOARD')
  })
}

test('La catena riparte dall’ultimo contributo valido e divide il premio in caso di parità', () => {
  const room = drawingRoom('catena_disegni')
  const players = room.members
  for (const [i, p] of players.entries()) answer(room, p.id, `Frase ${i}`)
  for (const p of players.slice(2)) answer(room, p.id, sketch)
  room.tick(room.deadline)
  for (const [i, p] of players.entries()) {
    const q = room.view(p.id).question!
    if (i === 1 || i === 2) {
      assert.equal(q.kind, 'chain_draw')
      assert.equal(q.prompt, `Frase ${(i + 2) % 4}`)
      answer(room, p.id, sketch)
    } else {
      assert.equal(q.drawing, sketch)
      answer(room, p.id, 'Una descrizione')
    }
  }
  assert.deepEqual(
    room.view().question!.chainSteps?.map(({ kind }) => kind),
    ['phrase', 'drawing'],
  )
  for (const p of players) room.tick(room.deadline)
  for (const [i, p] of players.entries()) answer(room, p.id, players[i === 0 || i === 3 ? 1 : 0].id)
  assert.deepEqual(
    players.map((p) => p.points),
    [75, 75, 0, 0],
  )
})

test('La prima frase attende una riconnessione o la scadenza della sessione', () => {
  const room = drawingRoom('catena_disegni')
  const [missing, ...others] = room.members
  room.disconnect(missing.id, 10000)
  for (const p of others) answer(room, p.id, 'Una frase')
  const expires = 10000 + room.cfg.match.timers.reconnectGraceSec * 1000
  room.tick(expires - 1)
  assert.equal(room.view().question!.chainInitial, true)
  room.tick(expires)
  assert.equal(room.view().question!.index, 2)
})
