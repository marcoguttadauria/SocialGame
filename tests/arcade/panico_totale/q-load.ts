import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import defaults from '../../../config.default.json' with { type: 'json' }
import type { ArcadeAction, ArcadeFrame } from '../../../src/arcade/core/session.ts'
import { serve } from '../../../src/server.ts'
import { connect } from '../core/wire.ts'
import { commands, loadInteger, loadOrder, quantiles } from './q-scenario.ts'

type Peer = Awaited<ReturnType<typeof connect>>
type Report = { rows: number; events: Record<string, number>; phase: string; frame?: ArcadeFrame }
type Target = {
  endpoint: string
  cookie?: string
  close?(): void
  report?(): Promise<Report>
  evict?(): Promise<void>
}

async function loadRound(runtime: string, target: Target, rtt: number) {
  const half = rtt / 2
  const peers: Peer[] = []
  const samples: number[] = []
  const phoneBytes = Array(16).fill(0) as number[]
  let screenBytes = 0
  let inputBytes = 0
  let measuring = false
  let sent = 0
  let restoreMs: number | undefined
  const controllers = []

  async function open(side: 'host' | 'play') {
    const peer = await connect(target.endpoint, side, side === 'host' ? target.cookie : undefined)
    peers.push(peer)
    return peer
  }

  function observe(peer: Peer, index: number, pending: Map<number, number>) {
    peer.ws.on('message', (message) => {
      if (!measuring) return
      const wire = message.toString()
      phoneBytes[index] += Buffer.byteLength(wire)
      const frame = JSON.parse(wire)
      if (frame.type !== 'arcade_frame') return
      const seq = frame.personal?.lastSeq
      const gesture = pending.get(seq)
      if (gesture === undefined) return
      pending.delete(seq)
      setTimeout(() => samples.push(performance.now() - gesture), half)
    })
  }

  try {
    const screen = await open('host')
    screen.ws.on('message', (message) => {
      if (!measuring) return
      screenBytes += Buffer.byteLength(message.toString())
      const frame = JSON.parse(message.toString())
      if (frame.type === 'arcade_frame') assert.equal(frame.personal, undefined)
    })
    for (let index = 0; index < 16; index++) {
      const peer = await open('play')
      const identity = await peer.identity(
        peer.send('join', { name: `Controller QA ${String(index + 1).padStart(2, '0')}` }),
      )
      const pending = new Map<number, number>()
      observe(peer, index, pending)
      controllers.push({ peer, identity, pending, sequence: 0 })
    }
    type Controller = (typeof controllers)[number]

    async function gesture(controller: Controller, frame: ArcadeFrame, action: ArcadeAction) {
      const at = performance.now()
      const seq = ++controller.sequence
      controller.pending.set(seq, at)
      await sleep(half)
      const payload = {
        type: 'arcade_input',
        roundId: frame.roundId,
        stageId: frame.stageId,
        seq,
        action,
      }
      const wire = JSON.stringify(payload)
      inputBytes += Buffer.byteLength(wire)
      sent++
      controller.peer.ws.send(wire)
    }

    const intro = screen.send('test_start', { game: 'panico_totale', connected: true })
    await screen.state((state) => state.phase === 'ROUND_INTRO', intro)
    const began = performance.now()
    measuring = true
    for (const { peer } of controllers) peer.send('ready')
    const initial = await screen.state((state) => state.phase === 'PHASE_PLAY')
    const opening = initial.question!.arcade!
    assert.equal(initial.players.length, 16)
    assert.equal(new Set(initial.players.map(({ name }) => name)).size, 16)

    for (const [index, kind] of loadOrder.entries()) {
      const frame =
        index === 0
          ? opening
          : await screen.frame((f) => f.public.phase === 'trial' && f.public.index === index + 1)
      assert.equal(frame.public.kind, kind)
      const duration = Number(frame.public.endMs) - Number(frame.public.startMs)
      await sleep(half)
      await Promise.all(
        controllers.map(async (controller, device) => {
          if (kind === 'riempi' && device === 0) {
            await gesture(controller, frame, { type: 'down' })
            await controller.peer.frame((f) => f.personal?.lastSeq === controller.sequence)
            await sleep(600)
            const mark = screen.messages.length
            controller.peer.close()
            await screen.state(
              (s) =>
                s.players.some((player) => player.id === controller.identity.playerId && !player.online),
              mark,
            )
            await sleep(450)
            controller.peer = await open('play')
            observe(controller.peer, device, controller.pending)
            const entered = await controller.peer.state(
              (s) => s.me === controller.identity.playerId,
              controller.peer.send('resume', { token: controller.identity.token }),
            )
            assert.equal(entered.question?.arcade?.personal?.lastSeq, controller.sequence)
            assert.equal(entered.question?.arcade?.personal?.data.heldSinceMs, null)
          }
          await Promise.all(
            commands(kind, duration, device).map(async ([offset, action]) => {
              await sleep(offset + device * 6)
              await gesture(controller, frame, action)
            }),
          )
        }),
      )

      if (index === 2 && target.evict && target.report) {
        await screen.frame((f) => f.public.phase === 'break' && f.public.index === 3)
        const before = await target.report()
        await target.evict()
        const start = performance.now()
        const after = await target.report()
        restoreMs = performance.now() - start
        assert.deepEqual(after, before)
      }
    }

    const final = await screen.state((state) => state.phase === 'PHASE_REVEAL')
    measuring = false
    const measuredSec = (performance.now() - began) / 1000
    assert.equal(final.question?.arcade?.elapsedMs, 53400)
    assert.deepEqual(
      final.players.map(({ points }) => points),
      [...Array(15).fill(300), 270],
    )
    await sleep(rtt)
    assert.equal(samples.length, sent)
    assert.equal(controllers.flatMap(({ pending }) => [...pending]).length, 0)
    const sql = await target.report?.()
    if (sql) assert.equal(sql.events.arcade_input, sent)
    await screen.state((state) => state.phase === 'LOBBY', screen.send('test_end'))
    console.log(
      JSON.stringify({
        runtime,
        rttMs: rtt,
        controllers: controllers.length,
        confirmationsMs: quantiles(samples),
        intervalsSec: Number(measuredSec.toFixed(2)),
        payloadBytesPerSecond: {
          screen: Math.round(screenBytes / measuredSec),
          meanPhone: Math.round(
            phoneBytes.reduce((a, b) => a + b, 0) / controllers.length / measuredSec,
          ),
          sumDown: Math.round((screenBytes + phoneBytes.reduce((a, b) => a + b, 0)) / measuredSec),
          inputsUp: Math.round(inputBytes / measuredSec),
        },
        sqlRows: sql?.rows,
        sqlEvents: sql?.events,
        restoreMs,
        points: [300, 270],
        reconnected: 1,
      }),
    )
  } finally {
    for (const peer of peers) peer.close()
    target.close?.()
  }
}

const directory = await mkdtemp(join(tmpdir(), 'g03-q-load-'))
const config = join(directory, 'config.json')
let worker: Miniflare | undefined
try {
  await writeFile(config, JSON.stringify(defaults))
  const workerFile = join(directory, 'worker.mjs')
  await build({
    entryPoints: ['tests/arcade/panico_totale/q-worker.mjs'],
    outfile: workerFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['cloudflare:workers'],
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
  })
  const password = 'ef'.repeat(24)
  const localWorker = (worker = new Miniflare({
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name: 'g03-q',
          compatibilityDate: '2026-12-20',
          compatibilityFlags: ['nodejs_compat'],
          manifest: {
            mainModule: 'worker.mjs',
            modulesRoot: directory,
            modules: {
              'worker.mjs': { type: 'esm', contents: await readFile(workerFile, 'utf8') },
            },
          },
          exports: { Match: { type: 'durable-object', storage: 'sqlite' } },
          env: { HOST_PASSWORD: { type: 'text', value: password } },
        },
      },
    ],
  }))
  const route = await localWorker.ready
  async function newRoom() {
    const res = await fetch(new URL('/host', route), {
      method: 'POST',
      redirect: 'manual',
      headers: { Origin: route.origin },
      body: new URLSearchParams({ password }),
    })
    assert.equal(res.status, 303)
    const endpoint = new URL(res.headers.get('Location')!, route)
    const cookie = res.headers.get('Set-Cookie')!.split(';')[0]
    const name = endpoint.searchParams.get('room')!.split('.')[0]
    const reportUrl = new URL('/q-report', route)
    reportUrl.searchParams.set('room', name)
    return {
      endpoint: endpoint.href,
      cookie,
      async report(): Promise<Report> {
        const response = await fetch(reportUrl)
        assert.equal(response.status, 200)
        return (await response.json()) as Report
      },
      evict: () =>
        localWorker.unsafeEvictDurableObject('g03-q', 'Match', { name, webSockets: 'hibernate' }),
    }
  }

  for (const rtt of [30, 120, 250]) {
    const remote = await newRoom()
    const lan = await serve(0, config, undefined, {
      randomness: { uuid: randomUUID, integer: loadInteger, fraction: () => 0.25 },
    })
    const results = await Promise.allSettled([
      loadRound('LAN', { endpoint: lan.hostUrl, close: lan.close }, rtt),
      loadRound('Worker', remote, rtt),
    ])
    const errors = results.flatMap((result) => (result.status === 'rejected' ? [result.reason] : []))
    if (errors.length) throw new AggregateError(errors, `Carico G03 con RTT ${rtt} ms`)
  }
} finally {
  await worker?.dispose()
  await rm(directory, { recursive: true, force: true })
}
