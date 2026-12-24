import { parseReaction, playerView } from '../src/player-media.ts'
import { ArcadeIngress, parseArcadeInput } from '../src/arcade/core/session.ts'
import type { ArcadeGame } from '../src/arcade/core/round.ts'
import { DurableObject } from 'cloudflare:workers'
import defaults from '../config.default.json' with { type: 'json' }
import type { GameRandomness } from '../src/config.ts'
import { Room } from '../src/room.ts'
import { MatchJournal, type Action, type MatchEvent } from '../src/match-journal.ts'
import type { Env } from './worker.ts'

type Client = { host: boolean; heartbeatUntil?: number; tv?: boolean; id?: string; joinUrl?: string }
export class Match extends DurableObject<Env> {
  private journal: MatchJournal
  private expires = 0
  private nextAlarm = 0
  private room: Room
  private arcadeIngress = new ArcadeIngress()

  constructor(ctx: DurableObjectState, env: Env, test?: { game?: ArcadeGame; randomness?: GameRandomness }) {
    super(ctx, env)
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS metadata (expires INTEGER NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)')
    this.expires =
      sql.exec<{ expires: number }>('SELECT expires FROM metadata').toArray()[0]?.expires ?? 0
    this.journal = new MatchJournal(structuredClone(defaults), (event, lobby) => {
      // Keep just the current match. On the podium only the final standings are needed.
      const finished = !this.room.testGame && (this.room.phase === 'GAME_OVER' ||
        (this.room.phase === 'LOBBY' && ['manage', 'replay', 'end_match', 'reopen_without_host', 'test_end'].includes(event.action.type)))
      if (lobby || finished) {
        sql.exec('DELETE FROM events')
        sql.exec('INSERT INTO events (payload) VALUES (?)', JSON.stringify({ checkpoint: lobby ?? this.room.checkpoint() }))
      }
      if (!finished) sql.exec('INSERT INTO events (payload) VALUES (?)', JSON.stringify(event))
    }, test)
    this.room = this.journal.room
    for (const { payload } of sql.exec<{ payload: string }>('SELECT payload FROM events ORDER BY id')) {
      const entry = JSON.parse(payload)
      if (entry.checkpoint) this.room.restoreCheckpoint(entry.checkpoint)
      else this.journal.replay(entry as MatchEvent)
    }
  }

  private run(action: Action, time: number) {
    return this.journal.run(action, time)
  }

  private async schedule() {
    let next = this.room.pausedAt === null && this.room.deadline ? Math.min(this.expires, this.room.deadline) : this.expires
    next = Math.min(next, this.room.arcadeWakeAt() ?? Infinity)
    for (const { offlineSince, expired } of this.room.members) {
      if (!this.room.interrupted && offlineSince !== null && !expired) {
        next = Math.min(next, offlineSince + this.room.cfg.match.timers.reconnectGraceSec * 1000)
      }
    }
    if (this.room.playing) {
      for (const ws of this.ctx.getWebSockets()) {
        const c = ws.deserializeAttachment() as Client
        if ((c.host || c.id) && c.heartbeatUntil) next = Math.min(next, c.heartbeatUntil)
      }
    }
    if (this.nextAlarm === next) return
    this.nextAlarm = next
    await this.ctx.storage.setAlarm(next)
  }

  private send(socket: WebSocket, data: object) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
  }

  private state(socket: WebSocket) {
    const { id, joinUrl, host, tv } = socket.deserializeAttachment() as Client
    this.send(socket, {
      type: 'state',
      now: Date.now(),
      cloud: true,
      joinUrl,
      networks: [],
      ...playerView(socket, this.room.view(id), !!(host || tv || id)),
      ...(host && this.room.virtualTest ? { testViews: this.room.members.map((m) => this.room.view(m.id)) } : {}),
    })
  }

  private broadcast(screenOnly = false) {
    for (const socket of this.ctx.getWebSockets()) {
      const { host, tv } = socket.deserializeAttachment() as Client
      if (!screenOnly || host || tv) this.state(socket)
    }
  }

  private broadcastArcade() {
    for (const socket of this.ctx.getWebSockets()) {
      const { id, host } = socket.deserializeAttachment() as Client
      const frame = this.room.arcadeMessage(id, host)
      if (frame) this.send(socket, frame)
      else this.state(socket)
    }
  }

  private arcadeInput(socket: WebSocket, type: 'arcade_input' | 'test_arcade_input', msg: Record<string, unknown>, id: string, now: number) {
    if (type === 'test_arcade_input' &&
        (!this.room.virtualTest || !this.room.members.some((member) => member.id === id))) return
    if (!this.arcadeIngress.allow(socket, id, now)) return
    const input = parseArcadeInput(msg)
    if (input && this.run({ type, id, input }, now)) this.broadcastArcade()
  }

  private tick(now: number) {
    const sameRoster = this.room.members.every((member) => member.expired || member.offlineSince === null ||
      now < member.offlineSince + this.room.cfg.match.timers.reconnectGraceSec * 1000)
    const playing = this.room.phase === 'PHASE_PLAY' && this.room.round?.arcade
    if (!this.run({ type: 'tick' }, now)) return
    if (playing && sameRoster) this.broadcastArcade()
    else this.broadcast()
  }

  async initialize(expires: number) {
    this.expires = expires
    this.ctx.storage.sql.exec('INSERT INTO metadata VALUES (?)', this.expires)
    await this.schedule()
  }

  async interrupted() {
    return this.expires > Date.now() && this.room.interrupted
  }

  private hasScreen() {
    return this.ctx.getWebSockets().some(ws =>
      ws.readyState === WebSocket.OPEN && (ws.deserializeAttachment() as Client).host)
  }

  async fetch(request: Request) {
    const url = new URL(request.url)
    const host = url.pathname === '/ws/host'
    const tv = url.pathname === '/ws/tv'
    const now = Date.now()
    if (!this.expires || now >= this.expires)
      return new Response('Partita non disponibile.', { status: 404 })
    if (this.ctx.getWebSockets().length >= 40)
      return new Response('Troppe connessioni.', { status: 429 })

    this.tick(now)
    await this.schedule()
    const { 0: client, 1: server } = new WebSocketPair()
    const joinUrl = host || tv ? new URL('/play' + url.search, url).href : undefined
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ host, tv, joinUrl } satisfies Client)
    if (host && this.room.screenMissing) {
      this.run({ type: 'screen_back' }, now)
      this.broadcast()
    } else this.state(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    if (socket.readyState !== WebSocket.OPEN) return
    if (typeof raw !== 'string' || new TextEncoder().encode(raw).byteLength > 65536) {
      socket.close(1009, 'Messaggio troppo grande')
      return
    }

    const now = Date.now()
    if (now >= this.expires) {
      await this.alarm()
      return
    }
    this.tick(now)
    const client = socket.deserializeAttachment() as Client
    try {
      const msg = JSON.parse(raw)
      let screenOnly = false
      if (msg.type === 'arcade_ping' && Number.isSafeInteger(msg.nonce)) {
        this.send(socket, { type: 'arcade_pong', nonce: msg.nonce, now })
        return
      }
      if (client.tv) return socket.close(1008, 'Schermo in sola lettura')
      if (msg.type === 'heartbeat') {
        socket.serializeAttachment({ ...client, heartbeatUntil: now + 10000 })
        this.send(socket, { type: 'heartbeat' })
        return
      }
      if (msg.type === 'kick' && (client.host || client.id)) {
        const command = { type: 'kick', target: msg.target, matchNumber: msg.matchNumber } as const
        this.run(client.id ? { type: 'manage', id: client.id, command } : command, now)
        for (const other of this.ctx.getWebSockets()) {
          const peer = other.deserializeAttachment() as Client
          if (peer.id !== command.target) continue
          other.serializeAttachment({ ...peer, id: undefined })
          this.send(other, { type: 'identity', token: null })
          this.send(other, { type: 'notice', message: 'Sei stato rimosso dalla partita.' })
        }
      } else if (client.host) {
        if (msg.type === 'test_start' && typeof msg.game === 'string')
          this.run({ type: 'test_start', game: msg.game, connected: msg.connected === true }, now)
        else if (msg.type === 'test_arcade_input' && typeof msg.id === 'string') {
          this.arcadeInput(socket, 'test_arcade_input', msg, msg.id, now)
          return
        }
        else if (msg.type === 'test_ready' && typeof msg.id === 'string')
          this.run({ type: 'test_ready', id: msg.id }, now)
        else if (msg.type === 'test_answer' && typeof msg.id === 'string' && typeof msg.question === 'string' && (typeof msg.choice === 'string' || msg.choice === null))
          screenOnly = this.run({ type: 'test_answer', id: msg.id, question: msg.question, choice: msg.choice, draft: msg.draft === true }, now) === 'screen'
        else if (msg.type === 'reset') {
          if (this.room.phase !== 'LOBBY' || this.room.members.length)
            throw new Error('Ripristino disponibile solo nella lobby vuota.')
          this.run({ type: 'reset' }, now)
          this.send(socket, { type: 'notice', message: 'Impostazioni ripristinate.' })
        } else if (msg.type === 'pause' || msg.type === 'unpause' || msg.type === 'end_match')
          this.run({ type: msg.type, matchNumber: msg.matchNumber }, now)
        else if (msg.type === 'replay')
          this.run({ type: 'reopen_without_host' }, now)
        else if (msg.type === 'test_advance' || msg.type === 'test_end')
          this.run({ type: msg.type } as Action, now)
        else throw new Error('Comando host sconosciuto.')
      } else if (!client.id) {
        const action =
          msg.type === 'join' && typeof msg.name === 'string'
            ? ({ type: 'join', name: msg.name } as const)
            : msg.type === 'resume' && typeof msg.token === 'string'
              ? ({ type: 'resume', token: msg.token } as const)
              : undefined
        if (!action) throw new Error('Entra nella lobby.')
        const member = this.run(action, now)
        if (!member || typeof member !== 'object') throw new Error('Sessione non disponibile.')
        for (const other of this.ctx.getWebSockets()) {
          const peer = other.deserializeAttachment() as Client
          if (peer.id !== member.id) continue
          other.serializeAttachment({ ...peer, id: undefined })
          other.close(4001, 'Sessione aperta altrove')
        }
        client.id = member.id
        socket.serializeAttachment(client)
        this.send(socket, { type: 'identity', token: member.token, playerId: member.id })
      } else {
        const { id } = client
        switch (msg.type) {
          case 'start':
          case 'replay':
            if (msg.type === 'start' && !this.hasScreen()) throw new Error('Collega lo schermo principale.')
            this.run({ type: 'manage', id, command: { type: msg.type } }, now)
            break
          case 'pause':
          case 'unpause':
          case 'end_match':
            this.run({ type: 'manage', id, command: { type: msg.type, matchNumber: msg.matchNumber } }, now)
            break
          case 'match_settings':
            this.run({ type: 'manage', id, command: { type: 'match_settings', settings: msg.settings } }, now)
            this.send(socket, { type: 'settings_saved' })
            break
          case 'ready':
            this.run({ type: 'ready', id }, now)
            break
          case 'arcade_input':
            this.arcadeInput(socket, 'arcade_input', msg, id, now)
            return
          case 'answer': {
            if (typeof msg.question !== 'string' || (typeof msg.choice !== 'string' && msg.choice !== null))
              throw new Error('Risposta non valida.')
            const audience = this.run({ type: 'answer', id, question: msg.question, choice: msg.choice, draft: msg.draft === true }, now)
            if (audience === 'player') {
              this.state(socket)
              return
            }
            screenOnly = audience === 'screen'
            break
          }
          case 'profile':
            this.run({ type: 'profile', id, profile: msg.profile }, now)
            break
          case 'photo':
            this.run({ type: 'photo', photo: msg.photo }, now)
            this.send(socket, { type: 'notice', message: 'Foto aggiunta!' })
            break
          case 'leave':
            this.run({ type: 'leave', id }, now)
            socket.serializeAttachment({ ...client, id: undefined })
            this.send(socket, { type: 'identity', token: null })
            break
          case 'react': {
            const reaction = parseReaction(msg)
            if (!this.run({ type: 'react', id, button: reaction.button }, now)) return
            for (const other of this.ctx.getWebSockets()) {
              const peer = other.deserializeAttachment() as Client
              if (peer.host || peer.tv)
                this.send(other, reaction)
            }
            this.state(socket)
            return
          }
          default:
            throw new Error('Comando non valido.')
        }
      }
      this.broadcast(screenOnly)
    } catch (error) {
      if (!client.host && !client.id) this.send(socket, { type: 'identity', token: null })
      this.send(socket, {
        type: 'notice',
        message:
          error instanceof Error && error.constructor === Error
            ? error.message
            : 'Richiesta non valida.',
      })
      this.state(socket)
    } finally {
      await this.schedule()
    }
  }

  private detach(socket: WebSocket, now: number) {
    const client = socket.deserializeAttachment() as Client
    if (!this.expires || (!client.id && !client.host)) return
    socket.serializeAttachment({ host: false })
    if (client.host && (this.hasScreen() || !this.room.playing)) return
    this.run(client.id ? { type: 'disconnect', id: client.id } : { type: 'screen_lost' }, now)
    this.broadcast()
  }

  async webSocketClose(socket: WebSocket) {
    if (!this.expires) return
    const now = Date.now()
    this.tick(now)
    this.detach(socket, now)
    await this.schedule()
  }

  async webSocketError(socket: WebSocket) {
    await this.webSocketClose(socket)
    socket.close(1011)
  }

  async alarm() {
    this.nextAlarm = 0
    const now = Date.now()
    if (!this.expires || now >= this.expires) {
      this.expires = 0
      for (const socket of this.ctx.getWebSockets()) socket.close(4002, 'Partita scaduta')
      await this.ctx.storage.deleteAll()
      this.room = new Room(defaults)
      return
    }
    if (this.room.playing) {
      for (const ws of this.ctx.getWebSockets()) {
        const c = ws.deserializeAttachment() as Client
        if ((c.host || c.id) && c.heartbeatUntil && c.heartbeatUntil <= now) {
          this.detach(ws, now)
          ws.close(4003, 'Connessione interrotta')
        }
      }
    }
    this.tick(now)
    await this.schedule()
  }
}
