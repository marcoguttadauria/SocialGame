import defaults from '../../../config.default.json' with { type: 'json' }
import { arcadeGame } from '../../../src/arcade/core/round.ts'
import type { ArcadeAction } from '../../../src/arcade/core/session.ts'
import { definition } from '../../../src/arcade/panico_totale/index.ts'
import { Room } from '../../../src/room.ts'
import { fixedRandomness } from '../core/harness.ts'

export const startedAt = 10000

export function startRoom(draws: number[]) {
  const randomness = fixedRandomness([...draws, ...Array(15).fill(0)])
  const room = new Room(structuredClone(defaults), randomness, arcadeGame(definition))
  room.startTest(definition.key, startedAt)
  for (const { id } of room.members) room.ready(id, startedAt)
  return room
}

export function send(
  room: Room,
  id: string,
  ms: number,
  seq: number,
  action: ArcadeAction,
  stageId?: string,
) {
  const now = startedAt + ms
  room.tick(now)
  const frame = room.view(id).question!.arcade!
  return room.arcadeInput(
    id,
    { roundId: frame.roundId, stageId: stageId ?? frame.stageId, seq, action },
    now,
    true,
  )
}

export function captureViews() {
  const room = startRoom([6])
  const id = room.members[0].id
  send(room, id, 600, 1, { type: 'select', lane: 0 })
  return {
    screen: room.view().question!.arcade!,
    phone: room.view(id).question!.arcade!,
  }
}
