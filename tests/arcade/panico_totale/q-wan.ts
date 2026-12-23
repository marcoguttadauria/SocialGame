import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from '../core/wire.ts'
import { quantiles } from './q-scenario.ts'

type Resume = {
  samePlayer: boolean
  sameRound: boolean
  before: number
  after: number
  fromCloseMs: number | null
  fromOfflineMs: number | null
  requestMs: number
  source: string
}
type Report = {
  rtt: number[]
  ack: number[]
  sent: number
  resumes: Resume[]
  onlineEvents: number
  offlineEvents: number
}
const base = new URL(process.argv[2])
const folder = process.argv[3]
assert.ok(
  base.protocol === 'https:' &&
    /^socialgame-q-wan-[a-f0-9]{6}\.[\w-]+\.workers\.dev$/.test(base.hostname),
)
const { HOST_PASSWORD: password } = JSON.parse(await readFile(`${folder}/qa-secret.json`, 'utf8'))
const peers: Awaited<ReturnType<typeof connect>>[] = []
let latest: Report | undefined
let score: number | undefined
let disconnected = false
let returned = false

async function until<T>(read: () => T | undefined, timeoutMs: number, message: string): Promise<T> {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const value = read()
    if (value !== undefined) return value
    await sleep(200)
  }
  throw new Error(message)
}

try {
  const response = await fetch(new URL('/host', base), {
    method: 'POST',
    headers: { Origin: base.origin },
    body: new URLSearchParams({ password }),
    redirect: 'manual',
  })
  assert.equal(response.status, 303)
  const endpoint = new URL(response.headers.get('Location')!, base)
  const asset = await fetch(new URL('/app.js', base))
  assert.equal(asset.status, 200)
  assert.ok((await asset.text()).includes('q_wan_report'))
  const cookie = response.headers.get('Set-Cookie')!.split(';')[0]
  const screen = await connect(endpoint.href, 'host', cookie)
  peers.push(screen)
  const bots = []
  for (let i = 1; i <= 3; i++) {
    const bot = await connect(endpoint.href, 'play')
    peers.push(bot)
    await bot.identity(bot.send('join', { name: `Banco ${i}` }))
    bots.push(bot)
  }
  screen.ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString())
    if (message.type === 'q_wan_report') latest = message.data
  })
  const invite = new URL(endpoint)
  invite.pathname = '/play'
  invite.searchParams.set('q-wan', '1')
  console.log(`Invito Pixel · ${invite.href}`)

  const state = () => {
    const last = screen.messages.findLast((event) => event.type === 'state')
    return last?.type === 'state' ? last : undefined
  }
  await until(
    () => (state()?.active === 4 ? true : undefined),
    360000,
    'Pixel non entrato entro sei minuti.',
  )
  const android = state()!.players.find((p) => !p.name.startsWith('Banco '))!
  screen.ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString())
    if (message.type !== 'state') return
    const phone = message.players.find((p: { id: string }) => p.id === android.id)
    if (phone?.online === false) disconnected = true
    if (phone?.online && disconnected) returned = true
  })
  await screen.state(
    (s) => s.phase === 'ROUND_INTRO',
    screen.send('test_start', { game: 'panico_totale', connected: true }),
  )
  for (const bot of bots) bot.send('ready')
  console.log('Pixel entrato. Attendo la conferma dal telefono.')
  const started = await until(
    () => (state()?.phase === 'PHASE_PLAY' ? state() : undefined),
    240000,
    'Conferma dal telefono non ricevuta.',
  )
  console.log('Round 5G avviato.')
  await until(
    () => (latest?.ack.length ? true : undefined),
    25000,
    'Nessuna conferma di un gesto dal Pixel.',
  )
  const pause = screen.send('pause', { matchNumber: started.matchNumber })
  await screen.state((s) => s.pausedAt !== null, pause)
  console.log('Round in pausa. Attendo interruzione e rientro del Pixel.')
  const restored = await until(
    () =>
      latest?.resumes.find((r) => r.samePlayer && r.sameRound && r.before > 0 && r.before === r.after),
    150000,
    'Nessuna riconnessione confermata entro la finestra del banco.',
  )
  console.log(`Rientro verificato · ${JSON.stringify(restored)}`)
  const unpause = screen.send('unpause', { matchNumber: started.matchNumber })
  await screen.state((s) => s.pausedAt === null && s.phase === 'PHASE_PLAY', unpause)
  const reveal = await until(
    () => (state()?.phase === 'PHASE_REVEAL' ? state() : undefined),
    65000,
    'Round non arrivato in rivelazione.',
  )
  score = reveal.players.find(({ id }) => id === android.id)?.points
  await sleep(3000)
  await screen.state((s) => s.phase === 'LOBBY', screen.send('test_end'))
} finally {
  for (const peer of peers) peer.close()
  if (latest) {
    const summary = {
      score,
      disconnected,
      returned,
      submitted: latest.sent,
      rttMs: latest.rtt.length ? quantiles(latest.rtt) : null,
      confirmationMs: latest.ack.length ? quantiles(latest.ack) : null,
      resumes: latest.resumes,
      offlineEvents: latest.offlineEvents,
      onlineEvents: latest.onlineEvents,
    }
    await writeFile(`${folder}/wan-result.json`, JSON.stringify(summary, null, 2) + '\n')
    console.log(JSON.stringify(summary))
  }
}
