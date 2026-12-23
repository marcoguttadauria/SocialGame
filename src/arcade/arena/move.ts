export const ARENA_MOVE_INTERVAL_MS = 100
export const ARENA_MOVE_RENEW_MS = 150
export const ARENA_MOVE_TIMEOUT_MS = 350
export const ARENA_MOVE_DEAD_ZONE = 0.12

export type ArenaVector = Readonly<{ x: number; y: number }>
export type ArenaMoveAction = Readonly<{ type: 'move'; x: number; y: number }>
export const ARENA_ZERO: ArenaVector = Object.freeze({ x: 0, y: 0 })

export function arenaDirection(x: number, y: number): ArenaVector {
  const length = Math.hypot(x, y)
  if (length < ARENA_MOVE_DEAD_ZONE) return ARENA_ZERO
  const scale = Math.max(1, length)
  return { x: x / scale, y: y / scale }
}

export class ArenaMoves {
  private held = new Map<string, { direction: ArenaVector; at: number }>()

  // The caller validates participation and advances the clock through at before accepting.
  accept(id: string, action: { type: string; x?: unknown; y?: unknown }, at: number) {
    const { x, y } = action
    if (
      action.type !== 'move' ||
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      Math.abs(x) > 100 ||
      Math.abs(y) > 100
    )
      return false
    const direction = arenaDirection(x / 100, y / 100)
    if (direction === ARENA_ZERO) this.clear(id)
    else this.held.set(id, { direction, at })
    return true
  }

  atStep(id: string, stepMs: number): ArenaVector {
    const move = this.held.get(id)
    if (move && move.at < stepMs && stepMs < move.at + ARENA_MOVE_TIMEOUT_MS) return move.direction
    return ARENA_ZERO
  }

  clear(id?: string) {
    if (id === undefined) this.held.clear()
    else this.held.delete(id)
  }
}
