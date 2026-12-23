export const ARENA_STEP_MS = 50
export const ARENA_SNAPSHOT_MS = 100

export class ArenaClock {
  private stepped = 0
  private elapsed = 0

  get elapsedMs() {
    return this.elapsed
  }

  get steppedMs() {
    return this.stepped
  }

  get nextStepMs() {
    return this.stepped + ARENA_STEP_MS
  }

  // Call with active game time before applying a command or resolving a deadline.
  // A step can return false when it ends the game, leaving the clock at that step.
  advanceTo(ms: number, step: (at: number, seconds: number) => boolean | void) {
    if (!Number.isFinite(ms)) throw new RangeError('Tempo arena non finito.')
    if (ms < this.elapsed) return
    while (this.nextStepMs <= ms) {
      this.stepped = this.nextStepMs
      this.elapsed = this.stepped
      if (step(this.stepped, ARENA_STEP_MS / 1000) === false) return
    }
    this.elapsed = ms
  }
}

export type ArenaSnapshot<T> = Readonly<{ sampledMs: number; state: T }>

export class ArenaSnapshots<T> {
  private snapshot: ArenaSnapshot<T> | undefined

  get current() {
    return this.snapshot
  }

  // Sample completed steps only. The callback must return a copy of the public state.
  capture(steppedMs: number, copy: () => T) {
    if (!this.snapshot || steppedMs - this.snapshot.sampledMs >= ARENA_SNAPSHOT_MS)
      this.snapshot = { sampledMs: steppedMs, state: copy() }
    return this.snapshot
  }
}
