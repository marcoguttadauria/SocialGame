import worker, { Match as LiveMatch } from '../../../cloudflare/worker.ts'
import { game } from './fixture.ts'

export class Match extends LiveMatch {
  constructor(ctx, env) {
    super(ctx, env, {
      game,
      randomness: {
        uuid: () => crypto.randomUUID(),
        integer: (max) => max - 1,
        fraction: () => 0.25,
      },
    })
  }
}

export default worker
