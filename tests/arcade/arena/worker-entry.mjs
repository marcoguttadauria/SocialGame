import { Match as LiveMatch } from '../../../cloudflare/match.ts'
import { arenaGame } from './fixture.ts'

export class Match extends LiveMatch {
  constructor(ctx, env) {
    super(ctx, env, { game: arenaGame })
  }

  inspect() {
    const events = this.ctx.storage.sql.exec('SELECT payload FROM events ORDER BY id').toArray()
    return {
      actions: events.map(({ payload }) => JSON.parse(payload).action.type),
      view: this.room.view().question?.arcade,
    }
  }
}

export default {
  async fetch(request, _env, ctx) {
    const match = ctx.exports.Match.getByName('arena-fixture')
    switch (new URL(request.url).pathname) {
      case '/initialize':
        await match.initialize(Date.now() + 60_000)
        return new Response(null, { status: 204 })
      case '/inspect':
        return Response.json(await match.inspect())
      default:
        return match.fetch(request)
    }
  },
}
