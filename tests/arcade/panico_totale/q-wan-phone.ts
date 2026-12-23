import type { ArcadeFrame } from '../../../src/arcade/core/session.ts'

type Resume = {
  samePlayer: boolean
  sameRound: boolean
  before: number
  after: number
  fromCloseMs: number | null
  fromOfflineMs: number | null
  requestMs: number
  source: 'offline' | 'button' | 'socket'
}
type Probe = {
  rtt: number[]
  ack: number[]
  sent: number
  resumes: Resume[]
  onlineEvents: number
  offlineEvents: number
}

if (location.pathname === '/play' && new URLSearchParams(location.search).has('q-wan')) {
  const NativeSocket = window.WebSocket
  const data: Probe = { rtt: [], ack: [], sent: 0, resumes: [], onlineEvents: 0, offlineEvents: 0 }
  const pings = new Map<number, number>()
  const commands = new Map<string, number>()
  let player = ''
  let lastRound = ''
  let lastSeq = 0
  let active: WebSocket | undefined
  let closedAt: number | undefined
  let offlineAt: number | undefined
  let cause: Resume['source'] = 'socket'
  let resumeAt: number | undefined

  const control = document.createElement('button')
  control.type = 'button'
  control.textContent = 'Ricollega per il test'
  control.className = 'secondary'
  control.style.cssText =
    'position:fixed;right:8px;bottom:8px;z-index:10;min-height:48px;padding:8px 12px'
  control.hidden = true
  control.addEventListener('click', () => {
    cause = 'button'
    active?.close()
  })
  document.body.append(control)

  function report() {
    if (player && active?.readyState === NativeSocket.OPEN)
      NativeSocket.prototype.send.call(active, JSON.stringify({ type: 'q_wan_report', data }))
  }

  window.addEventListener('offline', () => {
    data.offlineEvents++
    offlineAt ??= performance.now()
    cause = 'offline'
    if (active?.readyState === NativeSocket.OPEN) active.close()
  })
  window.addEventListener('online', () => {
    data.onlineEvents++
  })
  window.setInterval(report, 2200)
  const elapsed = (now: number, since?: number) => (since === undefined ? null : Math.round(now - since))

  class MeasuredSocket extends NativeSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols)
      active = this
      this.addEventListener('close', () => {
        closedAt ??= performance.now()
        pings.clear()
        commands.clear()
      })
      this.addEventListener('message', (event) => {
        const now = performance.now()
        const msg = JSON.parse(event.data)
        if (msg.type === 'arcade_pong') {
          const at = pings.get(msg.nonce)
          if (at !== undefined && data.rtt.length < 100) data.rtt.push(now - at)
          pings.delete(msg.nonce)
          return
        }
        const frame: ArcadeFrame | undefined = msg.type === 'arcade_frame' ? msg : msg.question?.arcade
        if (resumeAt !== undefined && msg.type === 'state' && msg.me) {
          data.resumes.push({
            samePlayer: player === msg.me,
            sameRound: !!lastRound && lastRound === frame?.roundId,
            before: lastSeq,
            after: frame?.personal?.lastSeq ?? 0,
            fromCloseMs: elapsed(now, closedAt),
            fromOfflineMs: elapsed(now, offlineAt),
            requestMs: Math.round(now - resumeAt),
            source: cause,
          })
          resumeAt = closedAt = offlineAt = undefined
          cause = 'socket'
        }
        if (msg.type === 'state') {
          player = msg.me ?? player
          control.hidden = !player || msg.pausedAt === null
        }
        if (frame?.personal) {
          lastRound = frame.roundId
          lastSeq = frame.personal.lastSeq
          const key = `${lastRound}/${lastSeq}`
          const at = commands.get(key)
          if (at !== undefined && data.ack.length < 200) data.ack.push(now - at)
          commands.delete(key)
        }
        if (msg.type === 'state') report()
      })
    }

    override send(value: Parameters<WebSocket['send']>[0]) {
      if (typeof value === 'string') {
        const msg = JSON.parse(value)
        const now = performance.now()
        if (msg.type === 'arcade_ping') pings.set(msg.nonce, now)
        if (msg.type === 'arcade_input') {
          data.sent++
          commands.set(`${msg.roundId}/${msg.seq}`, now)
          if (commands.size > 200) commands.delete(commands.keys().next().value!)
        }
        if (msg.type === 'resume' && player) resumeAt = now
      }
      super.send(value)
    }
  }

  window.WebSocket = MeasuredSocket
}
