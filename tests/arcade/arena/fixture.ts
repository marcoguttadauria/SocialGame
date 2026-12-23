import { arcadeGame } from '../../../src/arcade/core/round.ts'
import type {
  ArcadeDefinition,
  ArcadeParticipant,
  ArcadeScore,
} from '../../../src/arcade/core/session.ts'
import {
  advanceArenaDiscs,
  ArenaClock,
  ArenaMoves,
  ArenaSnapshots,
  ARENA_SNAPSHOT_MS,
} from '../../../src/arcade/arena/index.ts'

export const fixtureDuration = 2

export function arenaFixture(players: readonly ArcadeParticipant[]) {
  const clock = new ArenaClock()
  const moves = new ArenaMoves()
  const online = new Set(players.map(({ id }) => id))
  const discs = players.map(({ id }, index) => ({
    id,
    radius: 10,
    x: index * 40,
    y: 0,
    vx: 0,
    vy: 0,
  }))
  const impacts: { at: number; between: string[] }[] = []
  const snapshots = new ArenaSnapshots<ReturnType<typeof poses>>()
  let score: ArcadeScore | undefined

  function poses() {
    return discs.map(({ id, x, y }) => ({ id, x, y }))
  }
  snapshots.capture(0, poses)

  return {
    advanceTo(ms: number) {
      if (score) return
      clock.advanceTo(Math.min(ms, fixtureDuration * 1000), (at, seconds) => {
        for (const disc of discs) {
          const direction = moves.atStep(disc.id, at)
          disc.vx += direction.x * 2000 * seconds
          disc.vy += direction.y * 2000 * seconds
        }
        advanceArenaDiscs(discs, seconds, {
          restitution: 1,
          maxSpeed: 200,
          onImpact(a, b) {
            impacts.push({ at, between: [a.id, b.id] })
          },
        })
        snapshots.capture(at, poses)
      })
    },
    input(id: string, action: Parameters<ArenaMoves['accept']>[1]) {
      return !score && online.has(id) && moves.accept(id, action, clock.elapsedMs)
    },
    presence(id: string, present: boolean) {
      if (present) online.add(id)
      else online.delete(id)
      moves.clear(id)
    },
    suspend() {
      moves.clear()
    },
    nextWakeMs() {
      return score ? null : snapshots.current!.sampledMs + ARENA_SNAPSHOT_MS
    },
    view(id?: string) {
      return {
        stageId: 'arena',
        public: { motion: snapshots.current! },
        personal: id ? { enabled: online.has(id), data: {} } : undefined,
      }
    },
    complete: () => clock.steppedMs === fixtureDuration * 1000,
    finish() {
      if (score) return score
      const totals = Object.fromEntries(
        discs.map(({ id }) => [id, impacts.filter(({ between }) => between.includes(id)).length]),
      )
      return (score = { totals, deltas: totals })
    },
    inspect() {
      return structuredClone({ steppedMs: clock.steppedMs, impacts, discs })
    },
  }
}

const definition = {
  key: 'arcade_arena_fixture',
  title: 'Prova arena',
  totalUnit: 'urti',
  duration: fixtureDuration,
  defaults: null,
  validateSettings: () => null,
  create: arenaFixture,
} satisfies ArcadeDefinition<null>

export const arenaGame = arcadeGame(definition)
