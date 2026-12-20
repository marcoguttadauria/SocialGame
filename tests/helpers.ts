import type { Room } from '../src/room.ts'

export function readyAll(room: Room, now = 10000) {
  for (const player of room.active) room.ready(player.id, now)
}
