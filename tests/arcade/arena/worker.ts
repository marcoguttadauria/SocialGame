import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import type { ArcadeFrame } from '../../../src/arcade/core/session.ts'
import { connect } from '../core/wire.ts'
import { arenaGame, type arenaFixture } from './fixture.ts'

const directory = await mkdtemp(join(tmpdir(), 'arcade-arena-worker-'))
let worker: Miniflare | undefined
try {
  const bundle = await build({
    entryPoints: ['tests/arcade/arena/worker-entry.mjs'],
    write: false,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['cloudflare:workers'],
  })
  worker = new Miniflare({
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name: 'arena-worker',
          compatibilityDate: '2026-12-20',
          compatibilityFlags: ['nodejs_compat'],
          manifest: {
            mainModule: 'worker.mjs',
            modulesRoot: directory,
            modules: { 'worker.mjs': { type: 'esm', contents: bundle.outputFiles[0].text } },
          },
          exports: { Match: { type: 'durable-object', storage: 'sqlite' } },
        },
      },
    ],
  })
  const endpoint = await worker.ready
  assert.equal((await fetch(new URL('/initialize', endpoint))).status, 204)
  async function inspect() {
    return (await (await fetch(new URL('/inspect', endpoint))).json()) as {
      actions: string[]
      view: ArcadeFrame
    }
  }
  const screen = await connect(endpoint.href, 'host')
  try {
    await screen.state(
      (state) => state.phase === 'ROUND_INTRO',
      screen.send('test_start', { game: arenaGame.key }),
    )
    const active = await screen.state(
      (state) => state.phase === 'PHASE_PLAY',
      screen.send('test_advance'),
    )
    type Motion = ReturnType<ReturnType<typeof arenaFixture>['view']>['public']['motion']
    const motion = (frame: ArcadeFrame) => frame.public.motion as Motion
    const sampleTime = (frame: ArcadeFrame) => motion(frame).sampledMs
    assert.equal(sampleTime(active.question!.arcade!), 0)
    await screen.frame((frame) => sampleTime(frame) >= 300)
    await screen.state(
      (state) => state.pausedAt !== null,
      screen.send('pause', { matchNumber: active.matchNumber }),
    )
    const before = await inspect()
    const graphicTicks = before.actions.filter((action) => action === 'tick').length
    // A late alarm may process multiple samples in a single persisted tick.
    assert.ok(graphicTicks > 0)
    assert.ok(before.actions.every((action) => action !== 'test_arcade_input'))
    await worker.unsafeEvictDurableObject('arena-worker', 'Match', {
      name: 'arena-fixture',
      webSockets: 'hibernate',
    })
    assert.deepEqual(await inspect(), before)
    const resumed = await screen.state(
      (state) => state.pausedAt === null && state.phase === 'PHASE_PLAY',
      screen.send('unpause', { matchNumber: active.matchNumber }),
    )
    for (const [index, player] of resumed.testViews!.slice(0, 2).entries()) {
      const { roundId, stageId } = player.question!.arcade!
      const from = screen.send('test_arcade_input', {
        id: player.me,
        roundId,
        stageId,
        seq: 1,
        action: { type: 'move', x: index === 0 ? 100 : -100, y: 0 },
      })
      await screen.next(
        (message): message is Extract<typeof message, { type: 'arcade_frame' }> =>
          message.type === 'arcade_frame' && message.testFrames?.[player.me!].personal?.lastSeq === 1,
        from,
      )
    }
    await screen.frame((frame) => sampleTime(frame) >= sampleTime(before.view) + 200)
    await screen.state(
      (state) => state.pausedAt !== null,
      screen.send('pause', { matchNumber: active.matchNumber }),
    )
    const moved = await inspect()
    assert.notDeepEqual(motion(moved.view).state, motion(before.view).state)
    await worker.unsafeEvictDurableObject('arena-worker', 'Match', {
      name: 'arena-fixture',
      webSockets: 'hibernate',
    })
    assert.deepEqual(await inspect(), moved)
    console.log(
      'A workerd · viste ripristinate identiche prima e dopo due comandi. Caso minimo F0: %d tick SQL per soli aggiornamenti di vista.',
      graphicTicks,
    )
  } finally {
    screen.close()
  }
} finally {
  await worker?.dispose()
  await rm(directory, { recursive: true, force: true })
}
