import { ArcadeIngress, parseArcadeInput, type ArcadeInput } from '../src/arcade/core/session.ts'
import type { ArcadeGame } from '../src/arcade/core/round.ts'
import { DurableObject } from 'cloudflare:workers'
import defaults from '../config.default.json' with { type: 'json' }
import { liveRandomness, type GameRandomness } from '../src/config.ts'
import { Room, type EndMatch, type PauseCommand, type HostCommand } from '../src/room.ts'
import type { Env } from './worker.ts'

type Client = { host: boolean; id?: string; joinUrl?: string }
type Action =
  | PauseCommand
  | EndMatch
  | { type: 'join'; name: string }
  | { type: 'resume'; token: string }
  | { type: 'ready' | 'test_ready'; id: string }
  | { type: 'answer' | 'test_answer'; id: string; question: string; choice: string | null; draft?: boolean }
  | { type: 'photo'; photo: string }
  | { type: 'react'; id: string; button: string }
  | { type: 'leave' | 'disconnect'; id: string }
  | { type: 'tick' | 'start' | 'replay' | 'reset' | 'reopen_without_host' }
  | { type: 'manage'; id: string; command: HostCommand }
  | { type: 'test_start'; game: string; connected?: boolean }
  | { type: 'arcade_input' | 'test_arcade_input'; id: string; input: ArcadeInput }
  | { type: 'test_advance' | 'test_end' }

const eventVersion = 6
type Event = { action: Action; time: number; draws: (string | number)[]; version?: 1 | 2 | 3 | 4 | 5 | typeof eventVersion }

export class Match extends DurableObject<Env> {
  private eventDraws: Event['draws'] = []
  private readDraw = 0
  private restoring = false
  private expires = 0
  private nextAlarm = 0
  private room: Room
  private arcadeIngress = new ArcadeIngress()

  constructor(ctx: DurableObjectState, env: Env, test?: { game?: ArcadeGame; randomness?: GameRandomness }) {
    super(ctx, env)
    const source = test?.randomness ?? liveRandomness
    const randomness: GameRandomness = {
      uuid: () => this.draw(source.uuid),
      integer: (max) => this.draw(() => source.integer(max)),
      fraction: () => this.draw(source.fraction),
    }
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS metadata (expires INTEGER NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)')
    this.expires =
      sql.exec<{ expires: number }>('SELECT expires FROM metadata').toArray()[0]?.expires ?? 0
    this.room = new Room(structuredClone(defaults), randomness, test?.game)
    this.restoring = true
    try {
      // The game rounds use closures. Replay their inputs and original draws after hibernation.
      for (const { payload } of sql.exec<{ payload: string }>(
        'SELECT payload FROM events ORDER BY id',
      )) {
        const { action, time, draws, version } = JSON.parse(payload) as Event
        this.eventDraws = draws
        this.readDraw = 0
        // Earlier event logs only ended Infame's night at the deadline.
        // Preserve deadlines when replaying matches started before phase countdowns.
        this.room.cfg.match.timers.transitionSec = (version ?? 0) >= 2 ? defaults.match.timers.transitionSec : 0
        // Old matches have no recorded draws for the surprise schedule.
        this.apply(action, time, version ?? 0)
      }
    } finally {
      this.room.cfg.match.timers.transitionSec = defaults.match.timers.transitionSec
      this.restoring = false
    }
  }

  private draw<T extends string | number>(generate: () => T): T {
    if (this.restoring) return this.eventDraws[this.readDraw++] as T
    const draw = generate()
    this.eventDraws.push(draw)
    return draw
  }

  private apply(action: Action, now: number, version: number = eventVersion) {
    const keepNightTimer = version === 0
    const withSurprises = version >= 3
    // Keep the rules used when a replayed match or test started, even after newer events arrive.
    const startsMatch = action.type === 'start' || action.type === 'test_start' ||
      (action.type === 'manage' && action.command.type === 'start')
    if (!startsMatch) return this.applyAction(action, now, keepNightTimer, withSurprises)
    const previous = this.room.useLegacyRoundRules
    const previousImpostore = this.room.useLegacyImpostoreRules
    const previousWaveTimers = this.room.useLegacyWaveTimers
    this.room.useLegacyRoundRules = version < 4
    this.room.useLegacyImpostoreRules = version < 5
    this.room.useLegacyWaveTimers = version < 6
    try {
      return this.applyAction(action, now, keepNightTimer, withSurprises)
    } catch (error) {
      this.room.useLegacyRoundRules = previous
      this.room.useLegacyImpostoreRules = previousImpostore
      this.room.useLegacyWaveTimers = previousWaveTimers
      throw error
    }
  }

  private applyAction(action: Action, now: number, keepNightTimer: boolean, withSurprises: boolean) {
    switch (action.type) {
      case 'tick':
        return this.room.tick(now)
      case 'start':
        return this.room.start(now, withSurprises)
      case 'test_start':
        return this.room.startTest(action.game, now, action.connected)
      case 'test_advance':
        return this.room.advanceTest(now)
      case 'test_end':
        return this.room.endTest()
      case 'arcade_input':
      case 'test_arcade_input':
        return this.room.arcadeInput(action.id, action.input, now, action.type === 'test_arcade_input')
      case 'test_ready':
        if (!this.room.virtualTest) throw new Error('Modalità test non attiva.')
        return this.room.ready(action.id, now)
      case 'ready':
        return this.room.ready(action.id, now)
      case 'test_answer':
        if (!this.room.virtualTest) throw new Error('Modalità test non attiva.')
        return this.room.answer(action.id, action.question, action.choice, now, action.draft, keepNightTimer)
      case 'pause':
      case 'unpause':
        return this.room.setPause(action, now)
      case 'end_match':
        return this.room.endMatch(action.matchNumber)
      case 'replay':
        return this.room.replay()
      case 'reopen_without_host':
        return this.room.reopenWithoutHost()
      case 'reset':
        return this.room.resetConfig(structuredClone(defaults))
      case 'manage':
        return this.room.manage(action.id, action.command, now, withSurprises)
      case 'join':
        return this.room.join(action.name)
      case 'resume':
        return this.room.resume(action.token, now)
      case 'answer':
        return this.room.answer(action.id, action.question, action.choice, now, action.draft, keepNightTimer)
      case 'photo':
        return this.room.addPhoto(action.photo)
      case 'react':
        return this.room.react(action.id, action.button, now)
      case 'leave':
        return this.room.leave(action.id)
      case 'disconnect':
        return this.room.disconnect(action.id, now)
    }
  }

  private run(action: Action, time: number) {
    this.eventDraws = []
    const result = this.apply(action, time)
    if (result !== false) {
      const event: Event = { action, time, draws: this.eventDraws, version: eventVersion }
      this.ctx.storage.sql.exec('INSERT INTO events (payload) VALUES (?)', JSON.stringify(event))
    }
    return result
  }

  private async schedule() {
    let next = this.room.pausedAt === null && this.room.deadline ? Math.min(this.expires, this.room.deadline) : this.expires
    next = Math.min(next, this.room.arcadeWakeAt() ?? Infinity)
    for (const { offlineSince, expired } of this.room.members) {
      if (offlineSince !== null && !expired) {
        next = Math.min(next, offlineSince + this.room.cfg.match.timers.reconnectGraceSec * 1000)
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
    const { id, joinUrl, host } = socket.deserializeAttachment() as Client
    this.send(socket, {
      type: 'state',
      now: Date.now(),
      cloud: true,
      joinUrl,
      networks: [],
      ...this.room.view(id),
      ...(host && this.room.virtualTest ? { testViews: this.room.members.map((m) => this.room.view(m.id)) } : {}),
    })
  }

  private broadcast(screenOnly = false) {
    for (const socket of this.ctx.getWebSockets())
      if (!screenOnly || (socket.deserializeAttachment() as Client).host) this.state(socket)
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

  async fetch(request: Request) {
    const url = new URL(request.url)
    const host = url.pathname === '/ws/host'
    const now = Date.now()
    if (!this.expires || now >= this.expires)
      return new Response('Partita non disponibile.', { status: 404 })
    if (this.ctx.getWebSockets().length >= 40)
      return new Response('Troppe connessioni.', { status: 429 })

    this.tick(now)
    await this.schedule()
    const { 0: client, 1: server } = new WebSocketPair()
    const joinUrl = host ? new URL('/play' + url.search, url).href : undefined
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ host, joinUrl } satisfies Client)
    this.state(server)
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
      if (client.host) {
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
          case 'photo':
            this.run({ type: 'photo', photo: msg.photo }, now)
            this.send(socket, { type: 'notice', message: 'Foto aggiunta!' })
            break
          case 'leave':
            this.run({ type: 'leave', id }, now)
            socket.serializeAttachment({ ...client, id: undefined })
            this.send(socket, { type: 'identity', token: null })
            break
          case 'react':
            if (
              typeof msg.button !== 'string' ||
              !this.run({ type: 'react', id, button: msg.button }, now)
            )
              return
            for (const other of this.ctx.getWebSockets()) {
              if ((other.deserializeAttachment() as Client).host)
                this.send(other, { type: 'reaction', button: msg.button })
            }
            this.state(socket)
            return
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

  async webSocketClose(socket: WebSocket) {
    const client = socket.deserializeAttachment() as Client
    if (!client.id || !this.expires) return
    socket.serializeAttachment({ ...client, id: undefined })
    const now = Date.now()
    this.tick(now)
    this.run({ type: 'disconnect', id: client.id }, now)
    this.broadcast()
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
    this.tick(now)
    await this.schedule()
  }
}
