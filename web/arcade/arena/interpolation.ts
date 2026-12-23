import { ARENA_SNAPSHOT_MS, type ArenaSnapshot } from '../../../src/arcade/arena/clock.ts'

export type ArenaPose = Readonly<{ id: string; x: number; y: number }>
export type ArenaPoses = ArenaSnapshot<readonly ArenaPose[]>

export class ArenaInterpolation {
  private samples: ArenaPoses[] = []
  private roundId: string | undefined
  private stageId: string | undefined

  push(roundId: string, stageId: string, sample: ArenaPoses) {
    if (this.roundId !== roundId || this.stageId !== stageId) {
      this.samples = []
      this.roundId = roundId
      this.stageId = stageId
    }
    const newest = this.samples.at(-1)
    if (newest && sample.sampledMs <= newest.sampledMs) return
    this.samples.push(sample)
    if (this.samples.length > 4) this.samples.shift()
  }

  positions(elapsedMs: number, reducedMotion = false): readonly ArenaPose[] {
    const newest = this.samples.at(-1)
    if (!newest) return []
    if (reducedMotion) return newest.state
    const target = elapsedMs - ARENA_SNAPSHOT_MS
    const afterIndex = this.samples.findIndex(({ sampledMs }) => sampledMs > target)
    if (afterIndex === -1) return newest.state
    const after = this.samples[afterIndex]
    if (afterIndex === 0) return after.state
    const before = this.samples[afterIndex - 1]
    const fraction = (target - before.sampledMs) / (after.sampledMs - before.sampledMs)
    const destinations = new Map(after.state.map((pose) => [pose.id, pose]))
    return before.state.map((pose) => {
      const end = destinations.get(pose.id)
      if (!end) return pose
      return {
        id: pose.id,
        x: pose.x + (end.x - pose.x) * fraction,
        y: pose.y + (end.y - pose.y) * fraction,
      }
    })
  }
}
