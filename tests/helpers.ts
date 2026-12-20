import type { Room } from '../src/room.ts'
import type { Page } from 'playwright'

export function readyAll(room: Room, now = 10000) {
  for (const player of room.active) room.ready(player.id, now)
}

export async function readyRound(phones: Page[]) {
  await Promise.all(phones.map((phone) => phone.click('[data-action=ready]')))
}

export async function startMatch(phones: Page[]) {
  for (const phone of phones) {
    const start = phone.locator('[data-action=start]')
    if (await start.count()) {
      await start.click()
      return readyRound(phones)
    }
  }
  throw new Error('Nessun giocatore host nella lobby.')
}
