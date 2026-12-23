import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import type { ArcadeAction, ArcadeFrame } from '../../../src/arcade/core/session.ts'
import { definition } from '../../../src/arcade/panico_totale/index.ts'
import { connect } from '../core/wire.ts'

type Peer = Awaited<ReturnType<typeof connect>>
export type WireRoom = { endpoint: string; cookie?: string; evict?: () => Promise<void> }

function send(peer: Peer, { roundId, stageId }: ArcadeFrame, seq: number, action: ArcadeAction) {
  return peer.send('arcade_input', { roundId, stageId, seq, action })
}

async function ignored(peer: Peer, frame: ArcadeFrame, seq: number, action: ArcadeAction) {
  const from = send(peer, frame, seq, action)
  await peer.barrier()
  assert.ok(
    peer.messages.slice(from).every((m) => m.type !== 'arcade_frame' || m.personal?.lastSeq !== seq),
  )
}

export async function playWire({ endpoint, cookie, evict }: WireRoom) {
  const peers: Peer[] = []
  async function open(side: 'host' | 'play') {
    const peer = await connect(endpoint, side, side === 'host' ? cookie : undefined)
    peers.push(peer)
    return peer
  }
  const screen = await open('host')
  async function checkpoint() {
    if (!evict) return
    async function snapshot() {
      const peer = await open('host')
      const { phase, pausedAt, question, players } = await peer.state(() => true)
      peer.close()
      return { phase, pausedAt, question, players }
    }
    const before = await snapshot()
    await evict()
    assert.deepEqual(await snapshot(), before)
    await screen.barrier()
  }
  try {
    let first = await open('play')
    const second = await open('play')
    const third = await open('play')
    const fourth = await open('play')
    const phones = [first, second, third, fourth]
    const identities = []
    for (const [i, phone] of phones.entries())
      identities.push(await phone.identity(phone.send('join', { name: `G03 ${i}` })))

    const intro = screen.send('test_start', { game: definition.key, connected: true })
    await screen.state((s) => s.phase === 'ROUND_INTRO', intro)
    for (const phone of phones) phone.send('ready')
    const initial = await screen.state((s) => s.phase === 'PHASE_PLAY')
    const opening = initial.question!.arcade!
    assert.equal(opening.public.kind, 'riempi')
    assert.equal(opening.personal, undefined)

    await first.frame((f) => f.personal?.lastSeq === 1, send(first, opening, 1, { type: 'down' }))
    await checkpoint()
    const pauseAt = screen.send('pause', { matchNumber: initial.matchNumber })
    const paused = await screen.state((s) => s.pausedAt !== null, pauseAt)
    assert.equal(paused.question!.arcade!.stageId, opening.stageId)
    const personalPause = await first.state((s) => s.pausedAt !== null)
    assert.equal(personalPause.question!.arcade!.personal?.data.heldSinceMs, null)
    await ignored(first, opening, 2, { type: 'up' })
    await checkpoint()
    const from = screen.send('unpause', { matchNumber: initial.matchNumber })
    await screen.state((s) => s.phase === 'PHASE_PLAY' && s.pausedAt === null, from)
    await first.frame((f) => f.personal?.lastSeq === 2, send(first, opening, 2, { type: 'down' }))

    const { playerId, token } = identities[0]
    const disconnected = screen.messages.length
    first.close()
    await screen.state((s) => s.players.some((p) => p.id === playerId && !p.online), disconnected)
    first = await open('play')
    phones[0] = first
    const returned = await first.state((s) => s.me === playerId, first.send('resume', { token }))
    const returnedFrame = returned.question!.arcade!
    assert.equal(returnedFrame.roundId, opening.roundId)
    assert.equal(returnedFrame.personal?.lastSeq, 2)
    assert.equal(returnedFrame.personal?.data.heldSinceMs, null)
    await ignored(first, returnedFrame, 3, { type: 'up' })
    await first.frame((f) => f.personal?.lastSeq === 3, send(first, opening, 3, { type: 'down' }))
    await sleep(3050)
    const released = await first.frame(
      (f) => f.personal?.lastSeq === 4,
      send(first, opening, 4, { type: 'up' }),
    )
    assert.equal(released.personal?.data.outcome, 'success')

    const catching = await first.frame((f) => f.public.kind === 'acchiappa' && !!f.public.warning)
    assert.deepEqual(catching.public.warning, { lane: 2, landsAtMs: 2100 })
    const other = await second.frame((f) => f.revision === catching.revision)
    assert.equal(other.personal?.data.lane, null)
    const choice = await first.frame(
      (f) => f.personal?.lastSeq === 5,
      send(first, catching, 5, { type: 'select', lane: 2 }),
    )
    assert.equal(choice.personal?.data.lane, 2)
    const observed = await screen.frame((f) => f.revision === choice.revision)
    assert.equal(observed.personal, undefined)
    assert.equal(observed.public.outcomes, undefined)
    await checkpoint()
    const egg = await first.frame((f) => f.public.kind === 'acchiappa' && f.personal?.data.caught === 1)
    assert.deepEqual(egg.public.landing, { lane: 2, landsAtMs: 2100 })
    await checkpoint()

    const idle = await fourth.frame((f) => f.public.kind === 'non_toccare' && f.public.phase === 'trial')
    await ignored(first, catching, 6, { type: 'down' })
    const tapped = await fourth.frame(
      (f) => f.personal?.lastSeq === 1,
      send(fourth, idle, 1, { type: 'down' }),
    )
    assert.equal(tapped.personal?.data.outcome, 'failure')
    await screen.frame((f) => f.public.phase === 'break' && f.public.index === 3)
    const final = await screen.state((s) => s.phase === 'PHASE_REVEAL', screen.send('test_advance'))
    const result = final.question!.result!
    const totals = identities.map(({ playerId: id }) => result.totals[id])
    const scores = identities.map(({ playerId: id }) => result.outcomes[id])
    const points = final.players.map((p) => p.points)
    assert.deepEqual(totals, [3, 0, 0, 0])
    assert.deepEqual(points, [90, 0, 0, 0])
    assert.deepEqual(
      scores.map(({ delta, afk }) => [delta, afk]),
      [
        [90, false],
        [0, true],
        [0, true],
        [0, true],
      ],
    )
    assert.deepEqual(result.winners, [playerId])
    await checkpoint()

    await screen.state((s) => s.phase === 'LOBBY', screen.send('test_end'))
    const restart = screen.send('test_start', { game: definition.key, connected: true })
    await screen.state((s) => s.phase === 'ROUND_INTRO', restart)
    const firstAt = first.messages.length
    for (const phone of phones) phone.send('ready')
    const next = await first.state((s) => s.phase === 'PHASE_PLAY', firstAt)
    const nextFrame = next.question!.arcade!
    assert.notEqual(nextFrame.roundId, opening.roundId)
    assert.equal(nextFrame.personal?.lastSeq, 0)
    await ignored(first, opening, 6, { type: 'down' })
    await first.frame((f) => f.personal?.lastSeq === 1, send(first, nextFrame, 1, { type: 'down' }))
    await checkpoint()
    const skipped = await screen.state((s) => s.phase === 'PHASE_REVEAL', screen.send('test_advance'))
    assert.deepEqual(
      skipped.players.map((p) => p.points),
      [0, 0, 0, 0],
    )
    await screen.state((s) => s.phase === 'LOBBY', screen.send('test_end'))
    return { totals, points, scores, nextKind: nextFrame.public.kind, landing: egg.public.landing }
  } finally {
    for (const peer of peers) peer.close()
  }
}
