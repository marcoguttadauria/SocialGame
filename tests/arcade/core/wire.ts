import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import type { ArcadeFrame } from '../../../src/arcade/core/session.ts'
import type { State } from '../../../web/views.ts'

type Message =
  | (State & { type: 'state' })
  | (ArcadeFrame & { type: 'arcade_frame'; testFrames?: Record<string, ArcadeFrame> })
  | { type: 'identity'; token: string; playerId: string }
  | { type: 'notice'; message: string }
  | { type: 'arcade_pong'; nonce: number; now: number }

export async function connect(endpoint: string, side: 'host' | 'play', cookie?: string) {
  const url = new URL(endpoint)
  const origin = url.origin
  url.pathname = '/ws/' + side
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(url, { origin, headers: cookie ? { Cookie: cookie } : {} })
  const messages: Message[] = []
  ws.on('message', (raw) => messages.push(JSON.parse(raw.toString())))
  await once(ws, 'open')

  async function next<T extends Message>(
    predicate: (message: Message) => message is T,
    from = 0,
  ): Promise<T> {
    const end = Date.now() + 10000
    while (Date.now() < end) {
      const match = messages.slice(from).find(predicate)
      if (match) return match
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert.fail(
      'Messaggio atteso. Ricevuti: ' +
        messages
          .slice(from)
          .map((m) => (m.type === 'state' ? m.phase : m.type === 'notice' ? m.message : m.type))
          .join(', '),
    )
  }

  return {
    ws,
    messages,
    next,
    send(type: string, data = {}) {
      const from = messages.length
      ws.send(JSON.stringify({ type, ...data }))
      return from
    },
    state(when: (state: State) => boolean, from?: number) {
      return next((m): m is State & { type: 'state' } => m.type === 'state' && when(m), from)
    },
    frame(when: (frame: ArcadeFrame) => boolean, from?: number) {
      return next(
        (m): m is ArcadeFrame & { type: 'arcade_frame' } => m.type === 'arcade_frame' && when(m),
        from,
      )
    },
    identity(from?: number) {
      return next((m): m is Extract<Message, { type: 'identity' }> => m.type === 'identity', from)
    },
    async barrier() {
      const nonce = Math.floor(Math.random() * 1_000_000_000)
      const from = this.send('arcade_ping', { nonce })
      await next(
        (m): m is Extract<Message, { type: 'arcade_pong' }> =>
          m.type === 'arcade_pong' && m.nonce === nonce,
        from,
      )
    },
    close() {
      ws.close()
    },
  }
}

type Peer = Awaited<ReturnType<typeof connect>>
type FixtureRoom = { endpoint: string; cookie?: string; evict?: () => Promise<void> }

export async function runWireRound({ endpoint, cookie, evict }: FixtureRoom) {
  const peers: Peer[] = []
  async function open(side: 'host' | 'play') {
    const peer = await connect(endpoint, side, side === 'host' ? cookie : undefined)
    peers.push(peer)
    return peer
  }

  try {
    const screen = await open('host')
    const phones: Peer[] = []
    const identities: Extract<Message, { type: 'identity' }>[] = []
    for (let i = 0; i < 4; i++) {
      const phone = await open('play')
      const from = phone.send('join', { name: 'Telefono ' + i })
      identities.push(await phone.identity(from))
      phones.push(phone)
    }
    const intro = screen.send('test_start', { game: 'arcade_f0', connected: true })
    await screen.state((s) => s.phase === 'ROUND_INTRO', intro)
    for (const phone of phones) phone.send('ready')
    const [first, second] = phones
    const [initial, own, other] = await Promise.all([
      screen.state((s) => s.phase === 'PHASE_PLAY'),
      first.state((s) => s.phase === 'PHASE_PLAY'),
      second.state((s) => s.phase === 'PHASE_PLAY'),
    ])
    const frame = own.question!.arcade!
    assert.equal(initial.question!.arcade!.personal, undefined)
    assert.equal(initial.testViews, undefined)
    const code = frame.personal!.data.code
    assert.notEqual(code, other.question!.arcade!.personal!.data.code)
    const packet = { roundId: frame.roundId, stageId: frame.stageId }
    const from = first.send('arcade_input', {
      ...packet,
      id: identities[1].playerId,
      seq: 1,
      action: { type: 'mark', code },
    })
    const marked = await first.frame((f) => f.personal?.lastSeq === 1, from)
    assert.equal(marked.personal!.data.marked, true)
    const publicFrame = await screen.frame((f) => f.revision === marked.revision)
    assert.equal(publicFrame.personal, undefined)
    assert.ok(!('testFrames' in publicFrame))
    const otherFrame = await second.frame((f) => f.revision === marked.revision)
    assert.equal(otherFrame.personal!.lastSeq, 0)
    assert.equal(otherFrame.personal!.data.marked, false)
    await evict?.()

    first.send('arcade_input', { ...packet, seq: 1, action: { type: 'lock' } })
    const pauseAt = screen.send('pause', { matchNumber: initial.matchNumber })
    const paused = await screen.state((s) => s.pausedAt !== null, pauseAt)
    assert.equal(paused.question!.arcade!.stageId, '1')
    const personalPause = await first.state((s) => s.pausedAt !== null)
    assert.equal(personalPause.question!.arcade!.personal!.lastSeq, 1)
    first.send('arcade_input', { ...packet, seq: 2, action: { type: 'lock' } })
    await first.barrier()
    await evict?.()

    const unpause = screen.send('unpause', { matchNumber: initial.matchNumber })
    await screen.state((s) => s.pausedAt === null && s.phase === 'PHASE_PLAY', unpause)
    const lock = first.send('arcade_input', { ...packet, seq: 2, action: { type: 'lock' } })
    await first.frame((f) => f.personal?.lastSeq === 2, lock)
    const stage = await first.frame((f) => f.stageId === '2', lock)

    // A real socket drops and rejoins after a score is earned.
    const disconnected = screen.messages.length
    first.close()
    await screen.state(
      (s) => s.players.some((p) => p.id === identities[0].playerId && !p.online),
      disconnected,
    )
    const returning = await open('play')
    const resuming = returning.send('resume', { token: identities[0].token })
    const resumed = await returning.state((s) => s.me === identities[0].playerId, resuming)
    const resumedFrame = resumed.question!.arcade!
    assert.equal(resumedFrame.roundId, frame.roundId)
    assert.equal(resumedFrame.stageId, '2')
    assert.equal(resumedFrame.personal!.lastSeq, 2)
    assert.equal(resumedFrame.personal!.data.code, stage.personal!.data.code)

    await evict?.()
    const anotherScreen = await open('host')
    const afterWake = await anotherScreen.state((s) => s.question?.arcade?.stageId === '2')
    assert.equal(stage.elapsedMs, 2200)
    assert.equal(afterWake.question!.arcade!.revision, resumedFrame.revision)
    assert.equal(afterWake.question!.arcade!.elapsedMs, resumedFrame.elapsedMs)
    const after = returning.send('arcade_input', { ...packet, seq: 3, action: { type: 'lock' } })
    await returning.barrier()
    assert.ok(
      returning.messages
        .slice(after)
        .every((m) => m.type !== 'arcade_frame' || m.personal?.lastSeq === 2),
    )
    const final = await screen.state((s) => s.phase === 'PHASE_REVEAL')
    const scores = final.question!.result!
    assert.deepEqual(scores.winners, [identities[0].playerId])
    assert.equal(scores.totals[identities[0].playerId], 1)
    assert.equal(scores.outcomes[identities[0].playerId].delta, 100)
    assert.deepEqual(
      final.players.map((p) => p.points),
      [100, 0, 0, 0],
    )
    await evict?.()
    const restored = await open('host')
    const restoredScores = await restored.state((s) => s.phase === 'PHASE_REVEAL')
    assert.deepEqual(restoredScores.question!.result, scores)
    assert.deepEqual(restoredScores.players, final.players)
    return { code, nextCode: stage.personal!.data.code, points: final.players.map((p) => p.points) }
  } finally {
    for (const peer of peers) peer.close()
  }
}
