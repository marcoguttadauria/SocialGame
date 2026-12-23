import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket, WebSocketServer } from 'ws'
import defaults from '../../../config.default.json' with { type: 'json' }
import { listNetworks } from '../../../src/network.ts'
import { serve } from '../../../src/server.ts'
import { connect } from '../core/wire.ts'

const network = listNetworks().find(({ name }) => name === 'en0') ?? listNetworks()[0]
assert.ok(network, 'Serve un indirizzo IPv4 LAN.')
const dir = await mkdtemp(join(tmpdir(), 'g03-q-android-'))
const config = join(dir, 'config.json')
await writeFile(config, JSON.stringify(defaults))
const lan = await serve(0, config, undefined, {
  randomness: { uuid: randomUUID, integer: (max) => (max === 10 ? 5 : 0), fraction: () => 0.25 },
})
const local = new URL(lan.hostUrl)
const peers: Awaited<ReturnType<typeof connect>>[] = []
const websocket = new WebSocketServer({ noServer: true, maxPayload: 65536 })
const rttMs: number[] = []
const processingMs: number[] = []
const commands = new Map<string, number>()
let browser: string | undefined
let connections = 0
let accepted = 0
let sent = 0
const proxy = createServer((incoming, outgoing) => {
  if (
    incoming.method !== 'GET' ||
    !/^\/(play|app\.(js|css)|mascot\.svg|game\.webmanifest|[\w-]+\.woff2)?$/.test(incoming.url ?? '')
  ) {
    outgoing.writeHead(404).end()
    return
  }
  if (incoming.url === '/play' || incoming.url === '/') {
    const agent = incoming.headers['user-agent'] ?? ''
    const version = agent.match(/(?:Chrome|Firefox|EdgA)\/\d+/)?.[0]
    if (agent.includes('Android')) browser = version ?? 'Android, browser non identificato'
  }
  const forward = request(
    { hostname: local.hostname, port: local.port, path: incoming.url },
    (upstream) => {
      outgoing.writeHead(upstream.statusCode!, upstream.headers)
      upstream.pipe(outgoing)
    },
  )
  forward.on('error', () => outgoing.writeHead(502).end())
  forward.end()
})

proxy.on('upgrade', (req, stream, head) => {
  const origin = `http://${req.headers.host}`
  if (req.url !== '/ws/play' || req.headers.origin !== origin || websocket.clients.size) {
    stream.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    return
  }
  websocket.handleUpgrade(req, stream, head, (client) => {
    connections++
    const upstream = new WebSocket(`ws://${local.host}/ws/play`, { origin: local.origin })
    const queue: Buffer[] = []
    const awaiting = new Map<number, number>()
    let ping = 0
    const timer = setInterval(() => {
      if (client.readyState !== WebSocket.OPEN) return
      ping = performance.now()
      client.ping()
    }, 500)
    client.on('pong', () => {
      if (ping) rttMs.push(performance.now() - ping)
    })
    client.on('message', (message) => {
      const body = Buffer.from(message as Buffer)
      let packet
      try {
        packet = JSON.parse(body.toString())
      } catch {
        client.close(1007)
        return
      }
      if (
        packet?.type === 'arcade_input' &&
        typeof packet.seq === 'number' &&
        typeof packet.action?.type === 'string'
      ) {
        sent++
        commands.set(packet.action.type, (commands.get(packet.action.type) ?? 0) + 1)
        awaiting.set(packet.seq, performance.now())
      }
      if (upstream.readyState === WebSocket.OPEN) upstream.send(body, { binary: false })
      else if (upstream.readyState === WebSocket.CONNECTING && queue.length < 32) queue.push(body)
    })
    upstream.on('open', () => {
      for (const body of queue) upstream.send(body, { binary: false })
    })
    upstream.on('message', (message) => {
      const wire = message.toString()
      const packet = JSON.parse(wire)
      if (packet.type === 'arcade_frame') {
        const seq = packet.personal?.lastSeq
        const from = awaiting.get(seq)
        if (from !== undefined) {
          processingMs.push(performance.now() - from)
          awaiting.delete(seq)
          accepted++
        }
      }
      if (client.readyState === WebSocket.OPEN) client.send(wire)
    })
    client.on('close', () => {
      clearInterval(timer)
      upstream.close()
    })
    client.on('error', () => client.terminate())
    upstream.on('close', () => client.close())
    upstream.on('error', () => upstream.terminate())
  })
})

try {
  const screen = await connect(lan.hostUrl, 'host')
  peers.push(screen)
  const bots = []
  for (let i = 1; i <= 3; i++) {
    const peer = await connect(lan.hostUrl, 'play')
    peers.push(peer)
    await peer.identity(peer.send('join', { name: `Banco ${i}` }))
    bots.push(peer)
  }
  await new Promise<void>((resolve, reject) => {
    proxy.once('error', reject)
    proxy.listen(0, network.ip, resolve)
  })
  const { port } = proxy.address() as { port: number }
  console.log(`Android · http://${network.ip}:${port}/play`)
  let joined = false
  for (let i = 0; i < 720; i++) {
    const state = screen.messages.findLast((event) => event.type === 'state')
    if (state?.type === 'state' && state.active === 4) {
      joined = true
      break
    }
    await sleep(500)
  }
  assert.ok(joined, 'Android non entrato entro sei minuti.')
  console.log('Android entrato. Attendo la conferma di inizio.')
  await screen.state(
    (state) => state.phase === 'ROUND_INTRO',
    screen.send('test_start', { game: 'panico_totale', connected: true }),
  )
  for (const peer of bots) peer.send('ready')
  let playing = false
  for (let i = 0; i < 360; i++) {
    const state = screen.messages.findLast((event) => event.type === 'state')
    if (state?.type === 'state' && state.phase === 'PHASE_PLAY') {
      playing = true
      break
    }
    await sleep(500)
  }
  assert.ok(playing, 'Conferma dal telefono non ricevuta entro tre minuti.')
  console.log('Round Android avviato.')
  await sleep(53600)
  const reveal = await screen.state((state) => state.phase === 'PHASE_REVEAL')
  const phone = reveal.players.find(({ name }) => !name.startsWith('Banco '))!
  const quantiles = (values: number[]) => {
    const sorted = values.toSorted((a, b) => a - b)
    return {
      n: sorted.length,
      p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    }
  }
  console.log(
    JSON.stringify({
      browser,
      connections,
      sent,
      accepted,
      commands: Object.fromEntries(commands),
      points: phone.points,
      rttMs: quantiles(rttMs),
      proxyAckMs: quantiles(processingMs),
    }),
  )
  await sleep(5000)
} finally {
  for (const peer of peers) peer.close()
  for (const client of websocket.clients) client.terminate()
  websocket.close()
  proxy.close()
  lan.close()
  await rm(dir, { recursive: true, force: true })
}
