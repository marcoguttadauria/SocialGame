import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import defaults from '../../../config.default.json' with { type: 'json' }
import { serve } from '../../../src/server.ts'
import { game, integer } from './wire-fixture.ts'
import { playWire } from './wire.ts'

const password = 'ef'.repeat(24)
const privateGame = process.argv.includes('--private')
const dir = await mkdtemp(join(tmpdir(), 'arcade-g03-runtimes-'))
let lan: Awaited<ReturnType<typeof serve>> | undefined
let worker: Miniflare | undefined
try {
  const config = join(dir, 'config.json')
  await writeFile(config, JSON.stringify(defaults))
  lan = await serve(0, config, undefined, {
    game: privateGame ? game : undefined,
    randomness: { uuid: randomUUID, integer, fraction: () => 0.25 },
  })
  const workerFile = join(dir, 'worker.mjs')
  await build({
    entryPoints: ['tests/arcade/panico_totale/worker-entry.mjs'],
    outfile: workerFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['cloudflare:workers'],
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
  })
  const localWorker = (worker = new Miniflare({
    telemetry: { enabled: false },
    workers: [
      {
        config: {
          name: 'g03',
          compatibilityDate: '2026-12-20',
          compatibilityFlags: ['nodejs_compat'],
          manifest: {
            mainModule: 'worker.mjs',
            modulesRoot: dir,
            modules: {
              'worker.mjs': { type: 'esm', contents: await readFile(workerFile, 'utf8') },
            },
          },
          exports: { Match: { type: 'durable-object', storage: 'sqlite' } },
          env: {
            HOST_PASSWORD: { type: 'text', value: password },
            G03_PRIVATE: { type: 'text', value: String(privateGame) },
          },
        },
      },
    ],
  }))
  const route = await localWorker.ready
  async function createRoom(hibernate: boolean) {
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
    return {
      endpoint: url.href,
      cookie,
      evict: hibernate
        ? () => localWorker.unsafeEvictDurableObject('g03', 'Match', { name, webSockets: 'hibernate' })
        : undefined,
    }
  }
  const [uninterrupted, interrupted] = await Promise.all([createRoom(false), createRoom(true)])
  const results = await Promise.allSettled([
    playWire({ endpoint: lan.hostUrl }),
    playWire(uninterrupted),
    playWire(interrupted),
  ])
  const [local, control, restored] = results.map((result) => {
    if (result.status === 'rejected') throw result.reason
    return result.value
  })
  assert.deepEqual(restored, control)
  assert.deepEqual(local, restored)
  console.log(
    'G03 · LAN e Worker: punteggi 90–0–0–0, rientro, pausa, ripetizione, scadenze e confronto del replay SQLite.',
  )
} finally {
  lan?.close()
  await worker?.dispose()
  await rm(dir, { recursive: true, force: true })
}
