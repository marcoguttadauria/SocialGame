import type { Env } from './worker.ts'
import { DurableObject } from 'cloudflare:workers'
import { randomInt } from 'node:crypto'

// A short-lived lookup for the signed player invite. Never store the host cookie here.
export class TvCodes extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, invite TEXT UNIQUE, expires INTEGER)',
    )
  }

  async issue(invite: string) {
    const { sql } = this.ctx.storage
    const expires = Date.now() + 5 * 60_000
    let code: string
    do {
      code = String(randomInt(10_000_000_000)).padStart(10, '0')
    } while (sql.exec('SELECT 1 FROM codes WHERE code = ?', code).toArray().length)
    sql.exec('INSERT OR REPLACE INTO codes VALUES (?, ?, ?)', code, invite, expires)
    await this.ctx.storage.setAlarm(expires)
    return code
  }

  redeem(code: string) {
    return this.ctx.storage.sql
      .exec<{ invite: string }>(
        'DELETE FROM codes WHERE code = ? AND expires > ? RETURNING invite',
        code,
        Date.now(),
      )
      .toArray()[0]?.invite
  }

  async alarm() {
    const { sql } = this.ctx.storage
    sql.exec('DELETE FROM codes WHERE expires <= ?', Date.now())
    const { next } = sql.exec<{ next: number | null }>('SELECT MIN(expires) AS next FROM codes').one()
    if (next !== null) await this.ctx.storage.setAlarm(next)
  }
}
