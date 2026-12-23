import type { GameRandomness } from '../../config.ts'

export type ArcadeParticipant = Readonly<{ id: string; name: string; avatar: number }>
export type ArcadeData = { readonly [key: string]: ArcadeValue }
type ArcadeValue = null | boolean | number | string | ArcadeData | readonly ArcadeValue[]

export type ArcadeAction = ArcadeData & { type: string }
export type ArcadeInput = { roundId: string; stageId: string; seq: number; action: ArcadeAction }
export type ArcadeEffect = { id: string; type: string; startMs: number; durationMs: number }
export type FinishReason = 'complete' | 'timeout' | 'skipped' | 'empty' | 'forfeit'

export interface ArcadeView {
  stageId: string
  public: ArcadeData
  personal?: { enabled: boolean; data: ArcadeData }
  effects?: readonly ArcadeEffect[]
}

export interface ArcadeFrame extends ArcadeView {
  roundId: string
  revision: number
  elapsedMs: number
  personal?: NonNullable<ArcadeView['personal']> & { lastSeq: number }
}

export interface ArcadeScore {
  totals: Readonly<Record<string, number>>
  deltas: Readonly<Record<string, number>>
  winners?: readonly string[]
}

export interface ArcadeSession {
  // For E, only scheduled wakes and accepted mutations may change views or draw randomness.
  // Between wakes this updates the cursor used to evaluate the next command.
  advanceTo(ms: number): void
  input(playerId: string, action: ArcadeAction): boolean
  presence(playerId: string, online: boolean): void
  suspend(): void
  nextWakeMs(): number | null
  view(playerId?: string): ArcadeView
  // Some accepted actions change the game without counting as participation.
  participated?(playerId: string): boolean
  complete(): boolean
  finish(reason: FinishReason): ArcadeScore
}

export interface ArcadeDefinition<Settings> {
  key: string
  title: string
  totalUnit: string
  totalUnitSingular?: string
  duration: number
  defaults: Settings
  validateSettings(settings: unknown): Settings
  create(
    players: readonly ArcadeParticipant[],
    settings: Settings,
    randomness: GameRandomness,
  ): ArcadeSession
}

export function parseArcadeInput(message: Record<string, unknown>): ArcadeInput | undefined {
  const { roundId, stageId, seq, action } = message
  if (
    typeof roundId !== 'string' ||
    roundId.length > 80 ||
    typeof stageId !== 'string' ||
    !stageId.length ||
    stageId.length > 80 ||
    typeof seq !== 'number' ||
    !Number.isSafeInteger(seq) ||
    seq < 1 ||
    !action ||
    typeof action !== 'object' ||
    Array.isArray(action) ||
    !('type' in action) ||
    typeof action.type !== 'string' ||
    !action.type
  )
    return
  if (new TextEncoder().encode(JSON.stringify(action)).byteLength > 512) return
  return { roundId, stageId, seq, action: action as ArcadeAction }
}

export function arcadeBudget(previous: { tokens: number; at: number } | undefined, now: number) {
  return previous ? Math.min(25, previous.tokens + Math.max(0, now - previous.at) * 0.02) : 25
}

// Transport throttling counts malformed attempts, before validation or event recording.
export class ArcadeIngress {
  private buckets = new WeakMap<object, Map<string, { tokens: number; at: number }>>()

  allow(socket: object, id: string, now: number) {
    let players = this.buckets.get(socket)
    if (!players) {
      players = new Map()
      this.buckets.set(socket, players)
    }
    const tokens = arcadeBudget(players.get(id), now)
    if (tokens < 1) return false
    players.set(id, { tokens: tokens - 1, at: now })
    return true
  }
}

export function placementPoints(totals: Readonly<Record<string, number>>) {
  const entries = Object.entries(totals)
  return Object.fromEntries(
    entries.map(([id, total]) => {
      const better = entries.filter(([, other]) => other > total).length
      return [
        id,
        entries.length === 1
          ? 150
          : Math.round((300 * (entries.length - 1 - better)) / (entries.length - 1)),
      ]
    }),
  )
}
