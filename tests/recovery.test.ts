import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../src/server.ts'
import { connect } from './arcade/core/wire.ts'

async function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'recovery-'))
  const saveFile = join(dir, 'partita')
  let now = 100000
  const open = () => serve(0, 'config.default.json', undefined, { now: () => now, saveFile })
  let server = await open()
  t.after(() => {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const screen = await connect(server.hostUrl, 'host')
  const phones = []
  for (let i = 0; i < 4; i++) {
    const phone = await connect(server.hostUrl, 'play')
    phone.send('join', { name: 'Giocatore ' + i })
    await phone.identity()
    phones.push(phone)
  }
  phones[0].send('start')
  const intro = await screen.state((s) => s.phase === 'ROUND_INTRO')
  return {
    screen,
    phones,
    saveFile,
    matchNumber: intro.matchNumber,
    advance(ms: number) {
      now += ms
    },
    connectPhone: () => connect(server.hostUrl, 'play'),
    connectScreen: () => connect(server.hostUrl, 'host'),
    async restart() {
      server.close()
      now += 3600000
      server = await open()
      return connect(server.hostUrl, 'host')
    },
  }
}

test('la perdita di un telefono ferma la partita per tutti', async (t) => {
  const { phones, screen, advance, connectPhone, matchNumber } = await setup(t)
  phones[1].ws.terminate()
  const paused = await screen.state((s) => s.players.some((p) => !p.online))
  assert.notEqual(paused.pausedAt, null)
  advance(120000)
  const from = screen.send('unpause', { matchNumber })
  assert.equal((await screen.state(() => true, from)).pausedAt, paused.pausedAt)
  const returned = await connectPhone()
  returned.send('resume', { token: (await phones[1].identity()).token })
  await screen.state((s) => s.interrupted && s.active === 4)
  await screen.state((s) => s.pausedAt === null, screen.send('unpause', { matchNumber }))
})

test('riavvio del server, ripresa con la stessa domanda, bozza e tempo residuo', async (t) => {
  const { phones, screen, advance, restart, connectPhone, matchNumber } = await setup(t)
  for (const phone of phones) phone.send('ready')
  const play = await screen.state((s) => s.phase === 'PHASE_PLAY')
  advance(2300)
  phones[0].send('answer', { question: play.question!.id, choice: '1', draft: true })
  await phones[0].state((s) => s.question?.draft === '1')
  const restored = await restart()
  const initial = await restored.state(() => true)
  assert.equal(initial.phase, 'PHASE_PLAY')
  assert.equal(initial.active, 0)
  assert.equal(initial.question!.id, play.question!.id)
  assert.equal(initial.question!.draft, undefined)
  assert.equal(initial.deadline - initial.pausedAt!, play.phaseDurationMs - 2300)
  for (const phone of phones) {
    const peer = await connectPhone()
    peer.send('resume', { token: (await phone.identity()).token })
    const resumed = await peer.state((s) => !!s.me)
    assert.equal(resumed.question!.draft, phone === phones[0] ? '1' : undefined)
  }
  const resumed = await restored.state((s) => !s.interrupted, restored.send('unpause', { matchNumber }))
  assert.equal(resumed.deadline - resumed.now, play.phaseDurationMs - 2300)
  await restored.state((s) => s.phase === 'LOBBY', restored.send('end_match', { matchNumber }))
  assert.equal((await (await restart()).state(() => true)).phase, 'LOBBY')
})

test('solo lo schermo e l’host possono rimuovere. Il token è revocato e il ruolo passa', async (t) => {
  const { phones, screen, matchNumber, connectPhone, connectScreen } = await setup(t)
  const { playerId: target, token } = await phones[0].identity()
  screen.ws.terminate()
  const paused = await phones[0].state((s) => s.screenMissing)
  const denied = phones[0].send('unpause', { matchNumber })
  assert.equal((await phones[0].state(() => true, denied)).pausedAt, paused.pausedAt)
  const other = await connectScreen()
  await phones[1].state((s) => s.interrupted && !s.screenMissing)
  const invalid = phones[1].send('kick', { matchNumber, target })
  assert.equal((await phones[1].state(() => true, invalid)).players.length, 4)
  const removed = other.send('kick', { matchNumber, target })
  const next = await other.state(() => true, removed)
  assert.equal(next.players.length, 3)
  assert.equal(next.hostId, (await phones[1].identity()).playerId)
  const retry = await connectPhone()
  retry.send('resume', { token })
  assert.equal((await retry.identity()).token, null)
  await phones[1].state(
    (s) => s.isHost && s.pausedAt === null,
    phones[1].send('unpause', { matchNumber }),
  )
})

test('dopo una rimozione il quiz si chiude con le sole risposte dei rimasti', async (t) => {
  const { phones, screen, matchNumber, restart } = await setup(t)
  for (const phone of phones) phone.send('ready')
  const play = await screen.state((s) => s.phase === 'PHASE_PLAY')
  const question = play.question!.id
  for (const p of phones.slice(0, 3)) p.send('answer', { question, choice: '1' })
  await screen.state((s) => s.question?.received === 3)
  phones[3].close()
  await screen.state((s) => s.interrupted)
  const from = screen.send('kick', { matchNumber, target: (await phones[3].identity()).playerId })
  assert.equal((await screen.state(() => true, from)).question!.expected, 3)
  const reveal = await screen.state((s) => !s.interrupted, screen.send('unpause', { matchNumber }))
  assert.equal(reveal.phase, 'PHASE_REVEAL')
  const restored = await (await restart()).state(() => true)
  assert.deepEqual(
    restored.players.map((p) => p.points),
    reveal.players.map((p) => p.points),
  )
  assert.equal(restored.players.length, 3)
  assert.equal(restored.question!.result!.totals['1'], 3)
})

test('un arresto improvviso tra due scritture conserva l’ultimo evento completo', async (t) => {
  const { phones, screen, advance, saveFile } = await setup(t)
  for (const phone of phones) phone.send('ready')
  const play = await screen.state((s) => s.phase === 'PHASE_PLAY')
  advance(1200)
  phones[0].send('answer', { question: play.question!.id, choice: '2' })
  await screen.state((s) => s.question?.received === 1)
  // Reopen the bytes on disk without running any shutdown handlers on the original server.
  const snapshot = saveFile + '-crash'
  copyFileSync(saveFile, snapshot)
  appendFileSync(snapshot, '{"action":')
  const recovered = await serve(0, 'config.default.json', undefined, { saveFile: snapshot })
  try {
    const peer = await connect(recovered.hostUrl, 'host')
    const frozen = await peer.state(() => true)
    assert.equal(frozen.active, 0)
    assert.equal(frozen.question?.received, 1)
    assert.equal(frozen.deadline - frozen.pausedAt!, play.phaseDurationMs - 1200)
    const phone = await connect(recovered.hostUrl, 'play')
    phone.send('resume', { token: (await phones[0].identity()).token })
    assert.equal((await phone.state((s) => !!s.me)).question?.selected, '2')
  } finally {
    recovered.close()
  }
})

test('il podio cancella il salvataggio e una nuova partita non eredita dati dalla precedente', async (t) => {
  const { phones, screen, advance, restart, matchNumber } = await setup(t)
  for (const phone of phones) phone.send('ready')
  const original = await screen.state((s) => s.phase === 'PHASE_PLAY')
  await screen.state((s) => s.phase === 'LOBBY', screen.send('end_match', { matchNumber }))
  const host = phones[0]
  host.send('match_settings', {
    settings: {
      rounds: [{ game: 'sputtanamento', seconds: { answerTimeSec: 8 } }],
      revealSec: 1,
      transitionSec: 0,
    },
  })
  await screen.state((s) => s.phase === 'LOBBY' && s.roundIds.length === 1)
  host.send('start')
  await screen.state((s) => s.phase === 'ROUND_INTRO' && s.matchNumber !== matchNumber)
  for (const phone of phones) phone.send('ready')
  const next = await screen.state((s) => s.phase === 'PHASE_PLAY' && s.matchNumber !== matchNumber)
  assert.notEqual(next.question?.id, original.question?.id)
  const stale = screen.send('end_match', { matchNumber })
  assert.equal((await screen.state(() => true, stale)).phase, 'PHASE_PLAY')
  for (let i = 0; i < 13; i++) {
    const from = screen.messages.length
    advance(10000)
    await screen.barrier()
    await screen.state(() => true, from)
  }
  await screen.state((s) => s.phase === 'GAME_OVER')
  const after = await (await restart()).state(() => true)
  assert.equal(after.phase, 'LOBBY')
  assert.equal(after.players.length, 0)
})
