import defaults from '../../../config.default.json' with { type: 'json' }
import { Room } from '../../../src/room.ts'
import type { ArcadeAction } from '../../../src/arcade/core/session.ts'
import type { GameRandomness } from '../../../src/config.ts'
import { game } from './fixture.ts'

export function fixedRandomness(draws: readonly number[] = [11, 22, 33, 44, 55, 66, 77, 88]) {
  let index = 0
  let id = 0
  return {
    uuid: () => 'fixture-' + ++id,
    integer: (max) => {
      if (draws[index] === undefined) throw new Error('Sorteggio inatteso.')
      return draws[index++] % max
    },
    fraction: () => 0.25,
  } satisfies GameRandomness
}

export function arcadeHarness(virtual = false, randomness = fixedRandomness()) {
  const room = new Room(structuredClone(defaults), randomness, game)
  let now = 10000
  const views: ReturnType<typeof capture>[] = []
  function capture() {
    return { screen: room.view(), phones: room.members.map(({ id }) => room.view(id)) }
  }
  function record<T>(result: T): T {
    views.push(JSON.parse(JSON.stringify(capture())))
    return result
  }
  if (!virtual) for (let i = 1; i <= 4; i++) room.join(`Telefono ${i}`)
  room.startTest(game.key, now, !virtual)
  record(undefined)
  return {
    room,
    capture,
    views,
    time: () => now,
    at(ms: number, tick = true) {
      now = 10000 + ms
      if (tick) return record(room.tick(now))
    },
    ready() {
      for (const p of room.active) record(room.ready(p.id, now))
    },
    input(index: number, seq: number, action: ArcadeAction, ids = {}) {
      room.tick(now)
      const player = room.members[index]
      const frame = room.view(player.id).question!.arcade!
      return record(
        room.arcadeInput(
          player.id,
          { roundId: frame.roundId, stageId: frame.stageId, seq, action, ...ids },
          now,
          virtual,
        ),
      )
    },
    pause(type: 'pause' | 'unpause') {
      record(room.setPause({ type, matchNumber: room.view().matchNumber }, now))
    },
  }
}
