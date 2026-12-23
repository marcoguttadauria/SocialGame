import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'
import { createDeck, loadConfig, validate } from '../src/config.ts'

function lobby(n = 4) {
  const room = new Room(structuredClone(defaults))
  room.cfg.match.roundOrder = ['sputtanamento']
  for (let i = 0; i < n; i++) room.join('Amico ' + i)
  room.deck.quiz = () => ({ q: 'Due per due?', options: ['1', '2', '3', '4'], correctIndex: 3 })
  return room
}
function start(room: Room) {
  room.start(0)
  assert.equal(room.phase, 'ROUND_INTRO')
  readyAll(room)
}
function vote(room: Room, i: number, choice: string) {
  room.answer(room.members[i].id, room.view().question!.id, choice, room.deadline - 1)
}

test('solo ingressi distinti in lobby, fra 4 e 16 per partire', () => {
  const r = lobby(3)
  assert.throws(() => r.start(0))
  assert.throws(() => r.join(' amico  1 '))
  assert.throws(() => r.join('   '))
  assert.throws(() => r.join('<img>'))
  r.join('Èva')
  start(r)
  assert.throws(() => r.join('Tardi'))
  const full = lobby(16)
  assert.throws(() => full.join('Troppi'))
  start(full)
  assert.equal(full.view().question!.expected, 16)
})

test('scheda segreta, un voto per domanda, niente risposte scadute e penalità AFK', () => {
  const r = lobby()
  start(r)
  const { id, token } = r.members[0]
  const first = r.view().question!
  assert.ok(!JSON.stringify(r.view()).includes(token))
  assert.ok(!('correctIndex' in first))
  assert.throws(() => vote(r, 0, '10'))
  vote(r, 0, '3')
  assert.throws(() => vote(r, 0, '2'))
  assert.equal(r.view(id).question!.selected, '3')
  assert.equal(r.view().question!.selected, undefined)
  assert.equal(r.view().question!.result, undefined)
  assert.throws(() => r.answer(r.members[1].id, first.id, '3', r.deadline))
  r.tick(r.deadline)
  assert.deepEqual(
    r.members.map((m) => m.points),
    [200, -100, -100, -100],
  )
  r.tick(r.deadline)
  assert.throws(() => r.answer(id, first.id, r.members[1].id, r.deadline - 1))
  r.tick(r.deadline)
  assert.deepEqual(r.view().question!.result!.winners, [])
  assert.deepEqual(
    r.members.map((m) => m.points),
    [100, -200, -200, -200],
  )
})

test('tre quiz, tre sondaggi in parità, velocità e serie solo sui quiz, rivincita pulita', () => {
  const r = lobby()
  start(r)
  for (let round = 0; round < 3; round++) {
    assert.equal(r.view().question!.kind, 'quiz')
    for (const i of [1, 0, 2, 3]) vote(r, i, i === 2 ? '0' : '3')
    assert.equal(r.phase, 'PHASE_REVEAL')
    const result = r.view().question!.result!
    assert.equal(result.outcomes[r.members[1].id].fast, true)
    assert.equal(result.outcomes[r.members[0].id].streak, round === 2)
    r.tick(r.deadline)
    assert.equal(r.view().question!.kind, 'poll')
    const [a, b] = r.members.map((m) => m.id)
    assert.throws(() => vote(r, 0, a))
    ;[b, a, b, a].forEach((choice, i) => vote(r, i, choice))
    const poll = r.view().question!.result!
    assert.deepEqual(new Set(poll.winners), new Set([a, b]))
    assert.ok(Object.values(poll.outcomes).every((o) => o.delta === 120 && !o.fast))
    r.tick(r.deadline)
  }
  assert.equal(r.phase, 'ROUND_SCOREBOARD')
  assert.deepEqual(
    r.members.map((m) => m.points),
    [910, 1060, 360, 910],
  )
  r.tick(r.deadline)
  assert.equal(r.phase, 'GAME_OVER')
  r.replay()
  assert.equal(r.active.length, 4)
  assert.ok(r.members.every((m) => m.points === 0 && m.titles.length === 0))
})

test('la scelta resta privata e modificabile fino alla scadenza, anche dopo il rientro', () => {
  const room = lobby()
  start(room)
  const [a, b, c, d] = room.members
  const { id } = room.view().question!
  const deadline = room.deadline
  for (const [member, choice] of [[a, '0'], [b, '3'], [c, '3'], [d, '3']] as const)
    room.answer(member.id, id, choice, deadline - 100, true)
  assert.equal(room.phase, 'PHASE_PLAY')
  assert.equal(room.view().question!.received, 0)
  assert.equal(room.view().question!.draft, undefined)
  assert.equal(room.view(a.id).question!.canAnswer, true)

  room.disconnect(a.id, deadline - 50)
  room.resume(a.token, deadline - 40)
  assert.equal(room.view(a.id).question!.draft, '0')
  room.answer(b.id, id, null, deadline - 30)
  assert.equal(room.view().question!.received, 1)
  assert.equal(room.view(b.id).question!.canAnswer, false)
  assert.throws(() => room.answer(b.id, id, '2', deadline - 20, true))
  assert.throws(() => room.answer(a.id, id, '4', deadline - 2, true))
  assert.equal(room.view(a.id).question!.draft, '0')
  room.answer(a.id, id, '3', deadline - 1, true)
  assert.throws(() => room.answer(a.id, id, '0', deadline, true))

  room.tick(deadline)
  assert.equal(room.view().question!.result!.totals['3'], 4)
  assert.equal(room.view().question!.result!.outcomes[b.id].fast, true)
  assert.equal(room.view(a.id).question!.selected, '3')
  room.tick(room.deadline)
  assert.equal(room.view(a.id).question!.draft, undefined)
  assert.throws(() => room.answer(a.id, room.view().question!.id, null, room.deadline - 1))
})

test('autovoto bloccato fino a sei e consentito da sette, contano i voti validi', () => {
  for (const n of [6, 7, 16]) {
    const r = lobby(n)
    r.cfg.games.sputtanamento.mixRatioQuizVsPoll = 0
    start(r)
    const me = r.members[0].id
    if (n === 6) assert.throws(() => vote(r, 0, me))
    else vote(r, 0, me)
    vote(r, 1, me)
    vote(r, 2, me)
    vote(r, 3, r.members[2].id)
    r.tick(r.deadline)
    const poll = r.view().question!.result!
    assert.deepEqual(poll.winners, [me])
    assert.equal(r.members[3].points, 0)
    assert.equal(r.members[4].points, -100)
  }
})

test('sotto quattro il round prosegue e il rientro attraversa il cambio di domanda', () => {
  const r = lobby()
  start(r)
  const { id, token } = r.members[0]
  vote(r, 0, '3')
  r.disconnect(id, 15000)
  r.tick(r.deadline)
  r.tick(r.deadline)
  assert.equal(r.active.length, 3)
  assert.ok(!r.view().question!.options.some((o) => o.id === id))
  const player = r.resume(token, 36000)
  assert.equal(player.id, id)
  assert.equal(player.points, 200)
  vote(r, 0, r.members[1].id)
  r.disconnect(id, 37000)
  r.resume(token, 38000)
  assert.throws(() => vote(r, 0, r.members[2].id))
})

test('il posto in lobby scade a 90 secondi e il token non può essere riutilizzato', () => {
  const r = lobby()
  const { id, token } = r.members[0]
  r.disconnect(id, 0)
  assert.throws(() => r.start(0))
  r.resume(token, 89999)
  r.disconnect(id, 90000)
  assert.throws(() => r.resume(token, 180000))
  assert.equal(r.members.length, 3)
  assert.notEqual(r.join('Amico 0').id, id)
})

test('il numero minimo è ricontrollato prima del prossimo round', () => {
  const r = lobby()
  r.cfg.games.sputtanamento.questionsCount = 1
  r.cfg.match.roundOrder.push('sputtanamento')
  start(r)
  r.disconnect(r.members[0].id, 11000)
  for (let i = 0; i < 3; i++) r.tick(r.deadline)
  assert.equal(r.phase, 'GAME_OVER')
})

test('reazioni disponibili in attesa, cooldown individuale', () => {
  const r = lobby()
  const [a, b] = r.members.map((m) => m.id)
  assert.ok(r.react(a, 'clown', 0))
  assert.ok(!r.react(a, 'booo', 2999))
  assert.ok(r.react(b, 'booo', 2999))
  assert.ok(r.react(a, 'booo', 3000))
  start(r)
  assert.ok(!r.react(a, 'booo', 11000))
  vote(r, 0, '2')
  assert.ok(r.react(a, 'booo', 12000))
})

test('mazzi senza ripetizioni e ripristino della configurazione su disco', () => {
  const deck = createDeck()
  assert.equal(new Set(Array.from({ length: 12 }, () => deck.quiz().q)).size, 12)
  assert.equal(new Set(Array.from({ length: 12 }, () => deck.poll())).size, 12)
  const file = join(mkdtempSync(join(tmpdir(), 'socialgame-')), 'config.json')
  const cfg = loadConfig(file)
  cfg.match.maxPlayers = 8
  writeFileSync(file, JSON.stringify(cfg))
  assert.equal(loadConfig(file).match.maxPlayers, 8)
  assert.deepEqual(loadConfig(file, true), defaults)
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), defaults)
  cfg.match.roundOrder = ['inesistente']
  assert.throws(() => validate(cfg))
})

test('la schermata delle regole aspetta tutti i giocatori e si azzera a ogni round', () => {
  const r = lobby()
  r.cfg.games.sputtanamento.questionsCount = 1
  r.cfg.match.roundOrder.push('sputtanamento')
  r.start(0)
  const [a, b, c, d] = r.members
  r.tick(60000)
  assert.equal(r.phase, 'ROUND_INTRO')
  r.ready(a.id, 60001)
  r.ready(a.id, 60002)
  r.ready(b.id, 60003)
  r.ready(c.id, 60004)
  assert.equal(r.view(a.id).ready, true)
  assert.equal(r.view(d.id).ready, false)
  assert.equal(r.view().readyCount, 3)
  assert.throws(() => r.ready('estraneo', 60005))
  r.ready(d.id, 60006)
  assert.equal(r.phase, 'PHASE_PLAY')
  assert.equal(r.deadline, 60006 + r.cfg.games.sputtanamento.answerTimeSec * 1000)
  assert.throws(() => r.ready(a.id, 60007))
  for (let i = 0; i < 3; i++) r.tick(r.deadline)
  assert.equal(r.phase, 'ROUND_INTRO')
  assert.equal(r.view(a.id).ready, false)
  assert.equal(r.view().readyCount, 0)
})

test('la disconnessione esclude il giocatore dal conteggio e la riconnessione conserva la conferma', () => {
  const r = lobby()
  r.start(0)
  const [a, b, c, d] = r.members
  r.ready(a.id, 1)
  r.disconnect(a.id, 2)
  r.resume(a.token, 3)
  assert.equal(r.view(a.id).ready, true)
  r.ready(b.id, 4)
  r.ready(c.id, 5)
  r.disconnect(d.id, 6)
  assert.equal(r.phase, 'PHASE_PLAY')
})

test('l’host configura i minigiochi e i tempi di ogni round prima di avviare la partita', () => {
  const room = lobby()
  room.cfg.games.sputtanamento.questionsCount = 1
  const [host, guest] = room.active
  const settings = { type: 'match_settings', settings: {
    rounds: [
      { game: 'sputtanamento', seconds: { answerTimeSec: 8 } },
      { game: 'finale', seconds: { betTimeSec: 6, answerTimeSec: 9 } },
      { game: 'sputtanamento', seconds: { answerTimeSec: 12 } },
    ],
    revealSec: 2,
  } } as const
  assert.throws(() => room.manage(guest.id, settings, 0), /Solo l’host/)
  assert.throws(() => room.manage(guest.id, { type: 'start' }, 0), /Solo l’host/)
  assert.throws(() => room.manage(host.id, { type: 'match_settings', settings: { rounds: [] } }, 0))
  room.manage(host.id, settings, 0)
  assert.throws(() => room.manage(host.id, {
    ...settings,
    settings: { ...settings.settings, rounds: [{ game: 'sputtanamento', seconds: { answerTimeSec: 0 } }] },
  }, 0))
  assert.deepEqual(room.view(guest.id).roundTitles, ['Sputtanamento', 'La Ghigliottina', 'Sputtanamento'])
  assert.equal(room.view(guest.id).lobbySettings, undefined)
  room.manage(host.id, { type: 'start' }, 0)
  assert.throws(() => room.manage(host.id, settings, 0), /solo in lobby/)
  readyAll(room)
  assert.equal(room.deadline, 18000)
  room.tick(18000)
  assert.equal(room.deadline, 20000)
  room.tick(20000)
  room.tick(22000)
  assert.equal(room.view().title, 'La Ghigliottina')
  readyAll(room, 23000)
  assert.equal(room.deadline, 29000)
  room.tick(29000)
  room.tick(31000)
  assert.equal(room.deadline, 43000)
  room.tick(43000)
  room.tick(45000)
  room.tick(47000)
  assert.equal(room.view().roundNumber, 3)
  readyAll(room, 48000)
  assert.equal(room.deadline, 60000)
  room.tick(60000)
  room.tick(62000)
  room.tick(64000)
  assert.equal(room.phase, 'GAME_OVER')
  room.manage(host.id, { type: 'replay' }, 65000)
  assert.equal(room.view(host.id).lobbySettings?.current.rounds.length, 3)
  assert.equal(room.cfg.games.sputtanamento.answerTimeSec, 20)
})

test('Un round può ripetere il minigioco prima della classifica', () => {
  const room = lobby()
  room.cfg.games.sputtanamento.questionsCount = 1
  const [host] = room.active
  const configure = (turns: number) => room.manage(host.id, {
    type: 'match_settings',
    settings: {
      rounds: [
        { game: 'sputtanamento', turns, seconds: { answerTimeSec: 8 } },
        { game: 'panico_totale', turns: 2, seconds: {} },
      ],
      revealSec: 2,
    },
  }, 0)
  for (const invalid of [0, 1.5, 33]) assert.throws(() => configure(invalid), /turni per round/)
  configure(2)
  assert.equal(room.view(host.id).lobbySettings?.current.rounds[0].turns, 2)
  room.manage(host.id, { type: 'start' }, 1000, false)
  readyAll(room)
  const first = room.view()
  assert.equal(first.turnNumber, 1)
  assert.equal(first.turnCount, 2)
  room.tick(room.deadline)
  room.tick(room.deadline)
  const second = room.view()
  assert.equal(second.phase, 'PHASE_PLAY')
  assert.equal(second.roundNumber, 1)
  assert.equal(second.turnNumber, 2)
  assert.notEqual(second.question!.id, first.question!.id)
  room.tick(room.deadline)
  room.tick(room.deadline)
  assert.equal(room.phase, 'ROUND_SCOREBOARD')
  room.tick(room.deadline)
  readyAll(room, 50000)
  const arcade = room.view()
  assert.equal(arcade.roundNumber, 2)
  assert.equal(arcade.turnNumber, 1)
  room.tick(room.deadline)
  room.tick(room.deadline)
  const repeatedArcade = room.view()
  assert.equal(repeatedArcade.phase, 'PHASE_PLAY')
  assert.equal(repeatedArcade.turnNumber, 2)
  assert.notEqual(repeatedArcade.question!.id, arcade.question!.id)
})

test('l’host mantiene il ruolo al rientro e lo passa al primo giocatore connesso quando lascia o scade', () => {
  const room = lobby()
  const [first, second, third, fourth] = room.active
  assert.equal(room.view(first.id).isHost, true)
  room.disconnect(first.id, 0)
  assert.equal(room.view(second.id).isHost, false)
  room.resume(first.token, 1)
  assert.equal(room.view(first.id).isHost, true)
  room.disconnect(second.id, 2)
  room.leave(first.id)
  assert.equal(room.view(third.id).isHost, true)
  room.resume(second.token, 3)
  assert.equal(room.view(second.id).isHost, false)
  room.disconnect(second.id, 4)
  room.disconnect(third.id, 4)
  room.tick(90004)
  assert.equal(room.view(fourth.id).isHost, true)
})

test('chiusura anticipata, nuova partita e protezione dai comandi in ritardo', () => {
  const room = lobby()
  const [host, guest] = room.active
  const settings = { rounds: [{ game: 'sputtanamento', seconds: { answerTimeSec: 8 } }], revealSec: 2 }
  room.manage(host.id, { type: 'match_settings', settings }, 0)
  room.addPhoto('data:image/jpeg;base64,/9j/AAAA')
  start(room)
  const stop = { type: 'end_match', matchNumber: room.view().matchNumber } as const
  assert.throws(() => room.manage(guest.id, stop, 10010), /Solo l’host/)
  const previous = room.view().question!.id
  for (let i = 0; i < 4; i++) vote(room, i, '3')
  assert.ok(host.points > 0)
  room.manage(host.id, stop, 18000)
  const lobbyView = room.view(host.id)
  assert.equal(lobbyView.phase, 'LOBBY')
  assert.equal(lobbyView.deadline, 0)
  assert.equal(lobbyView.question, undefined)
  assert.equal(lobbyView.photoCount, 0)
  assert.equal(lobbyView.active, 4)
  assert.equal(lobbyView.isHost, true)
  assert.deepEqual(lobbyView.lobbySettings?.current, { ...settings, transitionSec: 3 })
  assert.ok(lobbyView.players.every((p) => p.points === 0 && !p.titles.length))
  assert.throws(() => room.endMatch(stop.matchNumber))
  room.manage(host.id, { type: 'start' }, 19000)
  assert.equal(room.view().readyCount, 0)
  assert.throws(() => room.endMatch(stop.matchNumber))
  readyAll(room, 20000)
  assert.throws(() => room.answer(host.id, previous, '3', 20001))
  room.endMatch(room.view().matchNumber)
  assert.equal(room.view().phase, 'LOBBY')
  assert.equal(room.tick(30000), false)
})

test('solo l’host può sospendere il gioco e le bozze restano valide alla ripresa', () => {
  const room = lobby()
  start(room)
  const [host, guest] = room.active
  const { matchNumber, deadline, question } = room.view()
  const pause = { type: 'pause', matchNumber } as const
  assert.throws(() => room.manage(guest.id, pause, 11000), /Solo l’host/)
  assert.throws(() => room.setPause({ ...pause, matchNumber: 0 }, 11000))
  room.answer(guest.id, question!.id, '3', 11000, true)
  room.manage(host.id, pause, 12000)
  room.manage(host.id, pause, 13000)
  assert.throws(() => room.answer(guest.id, question!.id, null, 14000))
  assert.equal(room.tick(deadline + 10000), false)
  assert.equal(room.view(guest.id).pausedAt, 12000)
  room.setPause({ type: 'unpause', matchNumber }, deadline + 10000)
  assert.equal(room.deadline, deadline + 10000 + (deadline - 12000))
  room.answer(guest.id, question!.id, null, room.deadline - 1)
  assert.equal(room.view(guest.id).question!.selected, '3')
})

test('la pausa blocca la preparazione e il conto alla rovescia senza accorciare la domanda', () => {
  const room = lobby()
  room.start(0)
  const { matchNumber } = room.view()
  const host = room.active[0]
  room.setPause({ type: 'pause', matchNumber }, 0)
  assert.throws(() => room.ready(host.id, 100))
  room.setPause({ type: 'unpause', matchNumber }, 200)
  readyAll(room)
  room.tick(room.deadline)
  const transition = room.deadline
  room.tick(transition)
  room.setPause({ type: 'pause', matchNumber }, transition + 1000)
  room.setPause({ type: 'unpause', matchNumber }, transition + 6000)
  const next = room.view()
  assert.equal(next.deadline - next.phaseDurationMs, transition + 8000)
  assert.throws(() => room.answer(host.id, next.question!.id, room.active[1].id, transition + 7999))
  room.answer(host.id, next.question!.id, room.active[1].id, transition + 8000)
  room.setPause({ type: 'pause', matchNumber }, transition + 9000)
  room.endMatch(matchNumber)
  assert.equal(room.view().pausedAt, null)
})

test('il conto alla rovescia personalizzato vale per tutti e può essere disattivato', () => {
  for (const transitionSec of [0, 1.5, 6]) {
    const room = lobby()
    const [host, guest] = room.active
    const defaults = room.view(host.id).lobbySettings!.defaults
    const configure = (seconds: number) => room.manage(host.id, {
      type: 'match_settings',
      settings: { ...defaults, transitionSec: seconds },
    }, 0)
    configure(transitionSec)
    assert.throws(() => configure(-1), /conto alla rovescia/)
    assert.equal(room.view(host.id).lobbySettings!.defaults.transitionSec, 3)
    start(room)
    room.tick(room.deadline)
    const endOfReveal = room.deadline
    room.tick(endOfReveal)
    const view = room.view(guest.id)
    assert.equal(view.timers.transitionSec, transitionSec)
    assert.equal(view.deadline - view.phaseDurationMs, endOfReveal + transitionSec * 1000)
    room.endMatch(view.matchNumber)
    assert.equal(room.view(host.id).lobbySettings!.current.transitionSec, transitionSec)
  }
})
