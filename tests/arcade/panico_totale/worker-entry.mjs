import worker, { Match as LiveMatch } from '../../../cloudflare/worker.ts'
import { game, integer } from './wire-fixture.ts'

export class Match extends LiveMatch {
  constructor(ctx, env) {
    super(ctx, env, {
      game: env.G03_PRIVATE === 'true' ? game : undefined,
      randomness: { uuid: () => crypto.randomUUID(), integer, fraction: () => 0.25 },
    })
  }
}

export default worker
