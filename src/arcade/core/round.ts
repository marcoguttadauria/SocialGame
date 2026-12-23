import type { Deck } from '../../config.ts'
import type { Game, Player, QuestionView, Round } from '../../games/round.ts'
import {
  arcadeBudget,
  type ArcadeDefinition,
  type ArcadeFrame,
  type ArcadeInput,
  type ArcadeSession,
  type FinishReason,
} from './session.ts'

export type ArcadeGame = Game & { key: string }
export interface ArcadeRound {
  frame(playerId?: string): ArcadeFrame
  nextWakeMs(): number | null
  advanceTo(ms: number, publish?: boolean): void
  input(id: string, input: ArcadeInput, wallMs: number, elapsedMs: number): boolean
  presence(id: string, online: boolean): void
  pause(paused: boolean): void
  onlineCount(): number
  finish(reason: FinishReason): void
  info: { key: string; duration: number; totalUnit: string; totalUnitSingular?: string }
}

export function arcadeGame<Settings>(
  definition: ArcadeDefinition<Settings>,
  settings: unknown = definition.defaults,
): ArcadeGame {
  const validated = definition.validateSettings(settings)
  return {
    key: definition.key,
    title: definition.title,
    create: (_cfg, players, deck) => createRound(definition, validated, players, deck),
  }
}

function createRound<Settings>(
  definition: ArcadeDefinition<Settings>,
  settings: Settings,
  players: Player[],
  deck: Deck,
): Round {
  const { key, title, duration, totalUnit } = definition
  const participants = players.map(({ id, name, avatar }) => ({ id, name, avatar }))
  const roundId = deck.randomness.uuid()
  const session: ArcadeSession = definition.create(participants, settings, deck.randomness)
  const online = new Set(players.map(({ id }) => id))
  const accepted = new Map<string, { seq: number; tokens: number; at: number }>()
  let started = false
  let paused = false
  let elapsedMs = 0
  let revision = 0
  let settled: QuestionView['result']
  let revealed = false
  const participated = (id: string) => session.participated?.(id) ?? accepted.has(id)

  const frame = (id?: string): ArcadeFrame => {
    const viewer = id && online.has(id) ? id : undefined
    const view = session.view(viewer)
    return {
      roundId,
      stageId: view.stageId,
      revision,
      elapsedMs,
      public: view.public,
      effects: view.effects?.filter((effect) => elapsedMs < effect.startMs + effect.durationMs),
      personal: viewer
        ? {
            data: view.personal?.data ?? {},
            enabled: !!view.personal?.enabled && started && !paused && !settled,
            lastSeq: accepted.get(viewer)?.seq ?? 0,
          }
        : undefined,
    }
  }

  return {
    duration,
    arcade: {
      info: { key, duration, totalUnit, totalUnitSingular: definition.totalUnitSingular },
      frame,
      nextWakeMs: () => session.nextWakeMs(),
      advanceTo(ms, publish = false) {
        if (settled) return
        session.advanceTo(ms)
        if (publish) {
          elapsedMs = ms
          revision++
        }
      },
      input(id, input, wallMs, ms) {
        const previous = accepted.get(id)
        if (
          paused ||
          settled ||
          !online.has(id) ||
          input.roundId !== roundId ||
          input.seq <= (previous?.seq ?? 0) ||
          input.stageId !== session.view().stageId
        )
          return false
        const tokens = arcadeBudget(previous, wallMs)
        if (tokens < 1) return false
        session.advanceTo(ms)
        if (!session.view(id).personal?.enabled || !session.input(id, input.action)) return false
        accepted.set(id, { seq: input.seq, tokens: tokens - 1, at: wallMs })
        elapsedMs = ms
        revision++
        return true
      },
      presence(id, present) {
        if (settled || !participants.some((player) => player.id === id) || present === online.has(id))
          return
        if (present) online.add(id)
        else online.delete(id)
        session.presence(id, present)
        revision++
      },
      pause(value) {
        paused = value
        if (value) session.suspend()
        revision++
      },
      onlineCount: () => online.size,
      finish(reason) {
        if (settled) return
        const { totals, deltas, winners } = session.finish(reason)
        const forfeit = reason === 'forfeit'
        const raw = Object.fromEntries(players.map(({ id }) => [id, forfeit ? 0 : (totals[id] ?? 0)]))
        const outcomes = Object.fromEntries(
          players.map(({ id }) => {
            const afk = !participated(id)
            const value = deltas[id]
            const delta = !forfeit && !afk && Number.isFinite(value) ? Math.round(value) : 0
            return [id, { delta, afk, fast: false, streak: false }]
          }),
        )
        const max = Math.max(0, ...Object.values(outcomes).map(({ delta }) => delta))
        settled = {
          totals: raw,
          outcomes,
          forfeit,
          winners: !max
            ? []
            : players
                .filter(
                  ({ id }) =>
                    !outcomes[id].afk && (winners ? winners.includes(id) : outcomes[id].delta === max),
                )
                .map(({ id }) => id),
        }
        revision++
      },
    },
    next() {
      if (started) return false
      started = true
      return true
    },
    answer() {
      throw new Error('Votazione chiusa.')
    },
    complete: () => session.complete(),
    reveal() {
      if (revealed || !settled) return
      revealed = true
      for (const player of players) player.points += settled.outcomes[player.id].delta
    },
    view(id) {
      return {
        id: roundId,
        kind: 'arcade',
        prompt: title,
        options: [],
        index: 1,
        count: 1,
        received: players.filter(({ id: playerId }) => participated(playerId)).length,
        expected: players.length,
        canAnswer: false,
        noSelf: false,
        arcade: frame(id),
        result: revealed ? settled : undefined,
      }
    },
  }
}
