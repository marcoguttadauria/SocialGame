import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import defaults from '../../../config.default.json' with { type: 'json' }
import { serve } from '../../../src/server.ts'
import { game } from './fixture.ts'
import { connect, runWireRound } from './wire.ts'

const password = 'ef'.repeat(24)
const directory = await mkdtemp(join(tmpdir(), 'arcade-f0-runtimes-'))
const config = join(directory, 'config.json')
await writeFile(config, JSON.stringify(defaults))
const lan = await serve(0, config, undefined, { game })
const workerFile = join(directory, 'worker.mjs')
let localWorker: Miniflare | undefined
try {
  await build({
    entryPoints: ['tests/arcade/core/worker-entry.mjs'],
    outfile: workerFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['cloudflare:workers'],
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
  })
  const worker = (localWorker = new Miniflare({
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name: 'arcade-worker',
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
  const route = await worker.ready
  async function createRoom() {
    const response = await fetch(new URL('/host', route), {
      method: 'POST',
      redirect: 'manual',
      headers: { Origin: route.origin },
      body: new URLSearchParams({ password }),
    })
    assert.equal(response.status, 303)
    const url = new URL(response.headers.get('Location')!, route)
    const cookie = response.headers.get('Set-Cookie')!.split(';')[0]
    const name = url.searchParams.get('room')!.split('.')[0]
    const evict = () =>
      worker.unsafeEvictDurableObject('arcade-worker', 'Match', { name, webSockets: 'hibernate' })
    return { endpoint: url.href, cookie, evict }
  }

  const [uninterrupted, interrupted] = await Promise.all([createRoom(), createRoom()])
  const withoutEviction = { ...uninterrupted, evict: undefined }
  const results = await Promise.allSettled([
    runWireRound({ endpoint: lan.hostUrl }),
    runWireRound(withoutEviction),
    runWireRound(interrupted),
  ])
  for (const result of results) if (result.status === 'rejected') throw result.reason
  const [local, control, restored] = results.map((result) => {
    assert.equal(result.status, 'fulfilled')
    return result.value
  })
  assert.deepEqual(restored, control)
  assert.deepEqual(restored, { code: 99, nextCode: 89, points: [100, 0, 0, 0] })
  assert.deepEqual(local.points, restored.points)
  console.log(
    'F0 WebSocket · LAN e Worker, pausa, rientro, allarmi e accredito. Ripristino confrontato con Worker continuo.',
  )

  const virtual = await createRoom()
  const virtualScreen = await connect(virtual.endpoint, 'host', virtual.cookie)
  const spectator = await connect(virtual.endpoint, 'play')
  try {
    const intro = virtualScreen.send('test_start', { game: game.key })
    await virtualScreen.state((s) => s.phase === 'ROUND_INTRO', intro)
    const advance = virtualScreen.send('test_advance')
    const fixture = await virtualScreen.state((s) => s.phase === 'PHASE_PLAY', advance)
    const testPlayer = fixture.testViews![1]
    const frame = testPlayer.question!.arcade!
    const packet = {
      id: testPlayer.me!,
      roundId: frame.roundId,
      stageId: frame.stageId,
      seq: 1,
      action: { type: 'mark', code: frame.personal!.data.code },
    }
    const spectatorView = await spectator.state((s) => s.phase === 'PHASE_PLAY')
    assert.equal(spectatorView.testViews, undefined)
    assert.equal(spectatorView.question!.arcade!.personal, undefined)
    spectator.send('test_arcade_input', packet)
    await spectator.barrier()
    const play = virtualScreen.send('test_arcade_input', packet)
    await virtualScreen.next(
      (m): m is Extract<typeof m, { type: 'arcade_frame' }> =>
        m.type === 'arcade_frame' && m.testFrames?.[packet.id].personal?.lastSeq === 1,
      play,
    )
    await spectator.frame((f) => f.revision > frame.revision)
    assert.ok(spectator.messages.every((m) => !('testFrames' in m)))
    await virtualScreen.state((s) => s.phase === 'LOBBY', virtualScreen.send('test_end'))
    console.log('F0 Worker · test_arcade_input riservato allo schermo e viste virtuali isolate.')
  } finally {
    spectator.close()
    virtualScreen.close()
  }

  const legacy = await createRoom()
  const screen = await connect(legacy.endpoint, 'host', legacy.cookie)
  const phones: Awaited<ReturnType<typeof connect>>[] = []
  try {
    for (const name of ['Anna', 'Bea', 'Carlo', 'Dino']) {
      const phone = await connect(legacy.endpoint, 'play')
      phones.push(phone)
      await phone.identity(phone.send('join', { name }))
    }
    phones[0].send('start')
    await screen.state((s) => s.phase === 'ROUND_INTRO')
    for (const phone of phones) phone.send('ready')
    const started = await screen.state((s) => s.phase === 'PHASE_PLAY')
    assert.equal(started.question?.arcade, undefined)
    await legacy.evict()
    const resumedScreen = await connect(legacy.endpoint, 'host', legacy.cookie)
    try {
      const restored = await resumedScreen.state((s) => s.phase === 'PHASE_PLAY')
      assert.deepEqual(restored.question, started.question)
      assert.deepEqual(restored.players, started.players)
      assert.equal(restored.deadline, started.deadline)
    } finally {
      resumedScreen.close()
    }
    console.log('F0 ripristino · registro v3 di una partita senza arcade verificato in workerd.')
  } finally {
    screen.close()
    for (const phone of phones) phone.close()
  }
} finally {
  lan.close()
  await localWorker?.dispose()
  await rm(directory, { recursive: true, force: true })
}
