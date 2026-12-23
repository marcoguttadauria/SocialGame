// One in-memory wake for motion. The runtime owns the persisted alarm for game deadlines.
export class ArenaWakeTimer {
  private at: number | null = null
  private timeout: ReturnType<typeof setTimeout> | undefined
  private readonly now: () => number
  private readonly wake: (now: number) => void

  constructor(now: () => number, wake: (now: number) => void) {
    this.now = now
    this.wake = wake
  }

  schedule(at: number | null) {
    if (at === this.at) return
    this.at = at
    clearTimeout(this.timeout)
    this.timeout = undefined
    if (at !== null) this.wait(at)
  }

  private wait(at: number) {
    this.timeout = setTimeout(
      () => {
        if (this.at !== at) return
        const now = this.now()
        if (now < at) {
          this.wait(at)
          return
        }
        this.at = null
        this.timeout = undefined
        this.wake(now)
      },
      Math.max(0, at - this.now()),
    )
  }
}
