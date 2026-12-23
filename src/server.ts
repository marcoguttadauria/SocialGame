import { ArcadeIngress, parseArcadeInput } from './arcade/core/session.ts'
import type { ArcadeGame } from './arcade/core/round.ts'
import type { GameRandomness } from './config.ts'
import { createServer } from 'node:http'
import { listNetworks, inviteUrl } from './network.ts'
import { readFileSync } from 'node:fs'
import { WebSocket, WebSocketServer } from 'ws'
import QRCode from 'qrcode'
import { Room } from './room.ts'
import { loadConfig } from './config.ts'
import { macDriver, runMacAction, type MacDriver, type MacAction, type MacStatus } from './macos.ts'

type Client = { host: boolean; id?: string; alive: boolean }
function send(socket: WebSocket, data: object) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}

type TestRuntime = { game?: ArcadeGame; assetsDir?: string; now?: () => number; randomness?: GameRandomness }

export async function serve(port: number, configFile = 'config.json', driver: MacDriver = macDriver, test?: TestRuntime) {
  const room = new Room(loadConfig(configFile), test?.randomness, test?.game)
  const nowMs = test?.now ?? Date.now
  const arcadeIngress = new ArcadeIngress()
  let networks = listNetworks()
  let selected: string | undefined
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 65536 })
  const clients = new Map<WebSocket, Client>()
  let joinUrl = ''
  let mac: MacStatus | undefined
  let configuring = false
  const local = (address?: string, host?: string) =>
    address === '127.0.0.1' && (host === '127.0.0.1:' + localPort || host === 'localhost:' + localPort)

  const http = createServer(async (req, res) => {
    const isHost = local(req.socket.remoteAddress, req.headers.host)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; media-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    )
    const path = req.url?.split('?')[0] ?? ''
    if (path === '/host/status' && isHost) {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('SocialGame')
      return
    }
    if (path === '/' && isHost) {
      res.writeHead(302, { Location: '/host' }).end()
      return
    }
    if (path === '/host' && !isHost) {
      res.writeHead(302, { Location: '/play' }).end()
      return
    }
    if (path === '/qr.svg' && isHost) {
      const qr = await QRCode.toString(joinUrl, {
        type: 'svg',
        margin: 4,
        errorCorrectionLevel: 'M',
      })
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(qr)
      return
    }
    const file = ['/', '/play', '/host'].includes(path)
      ? 'web/index.html'
      : /^\/(app\.(css|js)|[\w-]+\.woff2)$/.test(path)
        ? (test?.assetsDir ?? 'dist') + path
        : /^\/(?:meme-[1-4]\.svg|mascot\.svg|game\.webmanifest)$/.test(path)
          ? 'web' + path
          : ''
    const types: Record<string, string> = {
      html: 'text/html',
      css: 'text/css',
      js: 'text/javascript',
      svg: 'image/svg+xml',
      webmanifest: 'application/manifest+json',
      woff2: 'font/woff2',
    }
    try {
      const body = readFileSync(file)
      res.writeHead(200, { 'Content-Type': types[file.split('.').pop()!] }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  })

  function state(ws: WebSocket, client: Client) {
    const invite = client.host ? { joinUrl, networks, selected, mac, configuring } : {}
    send(ws, { type: 'state', now: nowMs(), ...invite, ...room.view(client.id),
      ...(client.host && room.virtualTest ? { testViews: room.members.map((m) => room.view(m.id)) } : {}) })
  }
  function broadcast(screenOnly = false) {
    for (const [ws, client] of clients)
      if (!screenOnly || client.host) state(ws, client)
  }
  function broadcastArcade() {
    for (const [ws, client] of clients) {
      const frame = room.arcadeMessage(client.id, client.host)
      if (frame) send(ws, frame)
      else state(ws, client)
    }
  }
  function tick(now: number) {
    const sameRoster = room.members.every((member) => member.expired || member.offlineSince === null ||
      now < member.offlineSince + room.cfg.match.timers.reconnectGraceSec * 1000)
    const playing = room.phase === 'PHASE_PLAY' && room.round?.arcade
    if (!room.tick(now)) return
    if (playing && sameRoster) broadcastArcade()
    else broadcast()
  }
  function arcadeInput(ws: WebSocket, msg: Record<string, unknown>, id: string, now: number, virtual: boolean) {
    if (virtual && (!room.virtualTest || !room.members.some((member) => member.id === id))) return
    if (!arcadeIngress.allow(ws, id, now)) return
    const input = parseArcadeInput(msg)
    if (input && room.arcadeInput(id, input, now, virtual)) broadcastArcade()
  }
  function updateInvite() {
    networks = listNetworks()
    if (!networks.some((n) => n.ip === selected)) selected = undefined
    const shared = networks.find((n) => n.name === mac?.hotspot)?.ip
    joinUrl = inviteUrl(localPort, networks, selected ?? process.env.LAN_IP ?? shared)
  }
  async function configure(action: MacAction) {
    configuring = true
    const hosts = () => {
      for (const [ws, c] of clients) if (c.host) state(ws, c)
    }
    if (action !== 'inspect') hosts()
    try {
      mac = await runMacAction(driver, action)
      updateInvite()
    } catch (error) {
      const message =
        error instanceof Error && !('code' in error)
          ? error.message
          : 'Controllo non riuscito. Vai in Impostazioni di Sistema → Generali → Condivisione.'
      const current = await driver.inspect().catch(() => ({ profile: 'unavailable' as const }))
      mac = { ...current, message }
    } finally {
      configuring = false
      hosts()
    }
  }
  http.on('upgrade', (req, socket, head) => {
    const host = req.url === '/ws/host' && local(req.socket.remoteAddress, req.headers.host)
    const authorized = req.headers.origin === 'http://' + req.headers.host
    if ((!host && req.url !== '/ws/play') || !authorized) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
      return
    }
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const client: Client = { host, alive: true }
      clients.set(ws, client)
      ws.on('pong', () => {
        client.alive = true
      })
      ws.on('error', () => ws.terminate())
      ws.on('close', () => {
        clients.delete(ws)
        if (client.id) {
          room.disconnect(client.id, nowMs())
          broadcast()
        }
      })
      ws.on('message', (raw) => {
        if (ws.readyState !== WebSocket.OPEN) return
        const now = nowMs()
        tick(now)
        try {
          const msg = JSON.parse(raw.toString())
          let screenOnly = false
          if (msg.type === 'arcade_ping' && Number.isSafeInteger(msg.nonce)) {
            send(ws, { type: 'arcade_pong', nonce: msg.nonce, now })
            return
          }
          if (host) {
            switch (msg.type) {
              case 'test_start':
                if (typeof msg.game !== 'string') throw new Error('Minigioco non valido.')
                room.startTest(msg.game, now, msg.connected === true)
                break
              case 'test_advance':
                room.advanceTest(now)
                break
              case 'test_end':
                room.endTest()
                break
              case 'test_arcade_input':
                if (typeof msg.id === 'string') arcadeInput(ws, msg, msg.id, now, true)
                return
              case 'test_ready':
                if (!room.virtualTest || typeof msg.id !== 'string') throw new Error('Conferma non valida.')
                room.ready(msg.id, now)
                break
              case 'test_answer':
                if (!room.virtualTest || typeof msg.id !== 'string' || typeof msg.question !== 'string')
                  throw new Error('Risposta non valida.')
                screenOnly = room.answer(msg.id, msg.question, msg.choice, now, msg.draft === true) === 'screen'
                break
              case 'mac':
                if (
                  room.phase !== 'LOBBY' ||
                  !['inspect', 'prepare', 'settings', 'remove', 'stop'].includes(msg.action)
                )
                  throw new Error('Azione di rete non disponibile.')
                if (!configuring) void configure(msg.action)
                return
              case 'network':
                if (room.phase !== 'LOBBY' || (msg.ip !== '' && !networks.some((n) => n.ip === msg.ip)))
                  throw new Error('Rete non disponibile.')
                selected = msg.ip || undefined
                updateInvite()
                break
              case 'reset':
                if (room.phase !== 'LOBBY' || room.members.length)
                  throw new Error('Ripristino disponibile solo nella lobby vuota.')
                room.resetConfig(loadConfig(configFile, true))
                send(ws, { type: 'notice', message: 'Impostazioni ripristinate.' })
                break
              case 'pause':
              case 'unpause':
                room.setPause({ type: msg.type, matchNumber: msg.matchNumber }, now)
                break
              case 'end_match':
                room.endMatch(msg.matchNumber)
                break
              case 'replay':
                room.reopenWithoutHost()
                break
              default:
                throw new Error('Comando host sconosciuto.')
            }
          } else if (!client.id) {
            if (msg.type === 'resume' || msg.type === 'join') {
              const m = msg.type === 'resume' ? room.resume(msg.token, now) : room.join(msg.name)
              for (const [other, peer] of clients) {
                if (peer.id === m.id) {
                  peer.id = undefined
                  other.close(4001, 'Sessione aperta altrove')
                }
              }
              client.id = m.id
              send(ws, { type: 'identity', token: m.token, playerId: m.id })
            } else throw new Error('Entra nella lobby.')
          } else {
            switch (msg.type) {
              case 'start':
                if (configuring) throw new Error('Attendi il completamento della configurazione.')
                room.manage(client.id, { type: 'start' }, now)
                break
              case 'replay':
                room.manage(client.id, { type: 'replay' }, now)
                break
              case 'pause':
              case 'unpause':
              case 'end_match':
                room.manage(client.id, { type: msg.type, matchNumber: msg.matchNumber }, now)
                break
              case 'match_settings':
                room.manage(client.id, { type: 'match_settings', settings: msg.settings }, now)
                send(ws, { type: 'settings_saved' })
                break
              case 'photo':
                room.addPhoto(msg.photo)
                send(ws, { type: 'notice', message: 'Foto aggiunta!' })
                break
              case 'ready':
                room.ready(client.id, now)
                break
              case 'arcade_input':
                arcadeInput(ws, msg, client.id, now, false)
                return
              case 'answer': {
                const audience = room.answer(client.id, msg.question, msg.choice, now, msg.draft === true)
                if (audience === 'player') {
                  state(ws, client)
                  return
                }
                screenOnly = audience === 'screen'
                break
              }
              case 'leave':
                room.leave(client.id)
                client.id = undefined
                send(ws, { type: 'identity', token: null })
                break
              case 'react':
                if (room.react(client.id, msg.button, now)) {
                  for (const [other, peer] of clients)
                    if (peer.host) send(other, { type: 'reaction', button: msg.button })
                  state(ws, client)
                }
                return
              default:
                throw new Error('Comando non valido.')
            }
          }
          broadcast(screenOnly)
        } catch (error) {
          if (!host && !client.id) send(ws, { type: 'identity', token: null })
          send(ws, {
            type: 'notice',
            message:
              error instanceof Error && error.constructor === Error
                ? error.message
                : 'Richiesta non valida.',
          })
          state(ws, client)
        }
      })
      state(ws, client)
    })
  })

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(port, test ? '127.0.0.1' : '0.0.0.0', resolve)
  })
  const address = http.address()
  if (!address || typeof address === 'string') throw new Error('Porta non disponibile.')
  const localPort = address.port
  const hostUrl = 'http://127.0.0.1:' + localPort + '/host'
  joinUrl = test ? new URL('/play', hostUrl).href : inviteUrl(localPort, networks)
  const refresh = setInterval(() => {
    if (room.phase !== 'LOBBY') return
    const next = listNetworks()
    if (JSON.stringify(next) === JSON.stringify(networks)) return
    updateInvite()
    if (mac && !configuring) void configure('inspect')
    broadcast()
  }, 2000)
  const timer = setInterval(() => {
    tick(nowMs())
  }, 100)
  const heartbeat = setInterval(() => {
    for (const [ws, client] of clients) {
      if (!client.alive) ws.terminate()
      else {
        client.alive = false
        ws.ping()
      }
    }
  }, 10000)
  return {
    hostUrl,
    get joinUrl() {
      return joinUrl
    },
    close: () => {
      clearInterval(refresh)
      clearInterval(timer)
      clearInterval(heartbeat)
      for (const ws of clients.keys()) ws.terminate()
      sockets.close()
      http.close()
    },
  }
}
