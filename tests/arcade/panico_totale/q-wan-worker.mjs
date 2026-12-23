import worker, { Match as LiveMatch } from '../../../cloudflare/worker.ts'

export class Match extends LiveMatch {
  async webSocketMessage(socket, raw) {
    if (typeof raw === 'string' && raw.startsWith('{"type":"q_wan_report",') && raw.length < 8192) {
      const { id } = socket.deserializeAttachment() ?? {}
      if (typeof id !== 'string') return
      for (const host of this.ctx.getWebSockets()) {
        if (host.readyState === WebSocket.OPEN && host.deserializeAttachment()?.host === true)
          host.send(raw)
      }
      return
    }
    return super.webSocketMessage(socket, raw)
  }
}

export default worker
