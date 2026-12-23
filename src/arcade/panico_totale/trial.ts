import type { ArcadeAction, ArcadeData } from '../core/session.ts'
import type { GameRandomness } from '../../config.ts'

export type Outcome = 'success' | 'failure'

export interface Attempt {
  input(action: ArcadeAction, ms: number): boolean | Outcome
  view?(): ArcadeData
  evaluate?(): Outcome
  cancel?(): void
  disconnect?(): Outcome | undefined
  land?(lane: number): Outcome | undefined
}

export interface Cue {
  lane: number
  landsAtMs: number
}

export interface Trial {
  parameters?: ArcadeData
  cues?: readonly { atMs: number; warning?: Cue; landing?: Cue }[]
  start(online: boolean): Attempt
}

export type TrialFactory = (durationMs: number, randomness: GameRandomness) => Trial

export function isCommand(action: ArcadeAction, type: string, fields = 0) {
  return action.type === type && Object.keys(action).length === fields + 1
}

export type Point = { x: number; y: number }

export function readPoint(action: ArcadeAction, type: string): Point | undefined {
  const { x, y } = action
  if (
    isCommand(action, type, 2) &&
    typeof x === 'number' &&
    Number.isFinite(x) &&
    x >= 0 &&
    x <= 1000 &&
    typeof y === 'number' &&
    Number.isFinite(y) &&
    y >= 0 &&
    y <= 1000
  )
    return { x, y }
}

export function within(point: Point, x: number, y: number, radius: number) {
  return Math.hypot(point.x - x, point.y - y) <= radius
}
