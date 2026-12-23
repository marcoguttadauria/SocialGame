import worker, { Match as LiveMatch } from '../../../cloudflare/worker.ts'
import { loadInteger } from './q-scenario.ts'

export class Match extends LiveMatch {
  constructor(ctx, env) {
    super(ctx, env, {
      randomness: { uuid: () => crypto.randomUUID(), integer: loadInteger, fraction: () => 0.25 },
    })
  }

  report() {
    const records = this.ctx.storage.sql.exec('SELECT payload FROM events').toArray()
    const events = {}
    for (const { payload } of records) {
      const { action } = JSON.parse(payload)
      events[action.type] = (events[action.type] ?? 0) + 1
    }
    const { phase, question } = this.room.view()
    return { events, rows: records.length, phase, frame: question?.arcade }
  }
}

export default {
  fetch(req, env, ctx) {
    const url = new URL(req.url)
    if (url.pathname === '/q-report' && url.searchParams.has('room'))
      return ctx.exports.Match.getByName(url.searchParams.get('room'))
        .report()
        .then((data) => Response.json(data))
    return worker.fetch(req, env, ctx)
  },
}
