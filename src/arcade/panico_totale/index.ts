import type { ArcadeDefinition, ArcadeScore } from '../core/session.ts'
import type { Attempt, Outcome, Trial, TrialFactory } from './trial.ts'
import { trials } from './trials.ts'

const durations = [6000, 6000, 6000, 5000, 5000, 5000, 4000, 4000, 4000, 3000]
const breakMs = 600
type Kind = keyof typeof trials
type Settings = { rulesVersion: 1 }

type PlayerState = {
  online: boolean
  active: boolean
  successes: number
  attempt?: Attempt
  outcome?: Outcome
}

type Running = {
  phase: 'trial'
  index: number
  kind: Kind
  startMs: number
  endMs: number
  rule: Trial
  cuesShown: number
}

type Closed = {
  phase: 'break' | 'done'
  index: number
  kind: Kind
  startMs: number
  endMs: number
  outcomes: Readonly<Record<string, Outcome>>
}

export const definition: ArcadeDefinition<Settings> = {
  key: 'panico_totale',
  title: 'Panico totale',
  totalUnit: 'successi',
  totalUnitSingular: 'successo',
  duration: 54,
  defaults: { rulesVersion: 1 },
  validateSettings(settings) {
    if (
      !settings ||
      typeof settings !== 'object' ||
      !('rulesVersion' in settings) ||
      settings.rulesVersion !== 1 ||
      Object.keys(settings).length !== 1
    )
      throw new Error('Versione delle regole di Panico totale non valida.')
    return { rulesVersion: 1 }
  },
  create(players, _settings, randomness) {
    const remaining = Object.keys(trials) as Kind[]
    const order: Kind[] = []
    while (remaining.length > 1) order.push(remaining.splice(randomness.integer(remaining.length), 1)[0])
    order.push(remaining[0])

    const people = new Map(
      players.map(({ id }) => [id, { online: true, active: false, successes: 0 } as PlayerState]),
    )
    let elapsedMs = 0
    let stage: Running | Closed | undefined
    let score: ArcadeScore | undefined

    function start(index: number, startMs: number) {
      const kind = order[index]
      const duration = durations[index]
      const factory: TrialFactory = trials[kind]
      const rule = factory(duration, randomness)
      for (const person of people.values()) {
        person.attempt = rule.start(person.online)
        person.outcome = undefined
      }
      stage = { phase: 'trial', index, kind, startMs, endMs: startMs + duration, rule, cuesShown: 0 }
    }

    function lock(person: PlayerState, outcome: Outcome) {
      person.outcome = outcome
      person.attempt = undefined
    }

    function close(running: Running) {
      const outcomes = Object.fromEntries(
        [...people].map(([id, person]) => {
          const outcome = person.outcome ?? person.attempt?.evaluate?.() ?? 'failure'
          if (outcome === 'success') person.successes++
          lock(person, outcome)
          return [id, outcome]
        }),
      )
      const phase = running.index === order.length - 1 ? 'done' : 'break'
      stage = {
        phase,
        index: running.index,
        kind: running.kind,
        startMs: running.endMs,
        endMs: running.endMs + (phase === 'break' ? breakMs : 0),
        outcomes,
      }
    }

    function nextWakeMs() {
      if (score || stage?.phase === 'done') return null
      if (!stage) return 0
      const cue = stage.phase === 'trial' ? stage.rule.cues?.[stage.cuesShown] : undefined
      return cue ? stage.startMs + cue.atMs : stage.endMs
    }

    return {
      advanceTo(ms) {
        if (score || ms < elapsedMs) return
        elapsedMs = ms
        for (let wake = nextWakeMs(); wake !== null && wake <= ms; wake = nextWakeMs()) {
          if (!stage) start(0, wake)
          else if (stage.phase === 'break') start(stage.index + 1, wake)
          else if (stage.phase === 'trial') {
            if (wake === stage.endMs) close(stage)
            else {
              const { landing } = stage.rule.cues![stage.cuesShown++]
              if (!landing) continue
              for (const person of people.values()) {
                const outcome = person.attempt?.land?.(landing.lane)
                if (outcome) lock(person, outcome)
              }
            }
          }
        }
      },
      input(id, action) {
        const person = people.get(id)
        if (score || stage?.phase !== 'trial' || !person?.online || !person.attempt) return false
        const outcome = person.attempt.input(action, elapsedMs - stage.startMs)
        if (!outcome) return false
        if (stage.kind !== 'non_toccare') person.active = true
        if (outcome !== true) lock(person, outcome)
        return true
      },
      presence(id, online) {
        const person = people.get(id)
        if (score || !person || person.online === online) return
        person.online = online
        if (!online) {
          person.attempt?.cancel?.()
          const outcome = person.attempt?.disconnect?.()
          if (outcome) lock(person, outcome)
        }
      },
      suspend() {
        for (const person of people.values()) person.attempt?.cancel?.()
      },
      nextWakeMs,
      view(id) {
        const person = id === undefined ? undefined : people.get(id)
        const cue = stage?.phase === 'trial' ? stage.rule.cues?.[stage.cuesShown - 1] : undefined
        const signalMs =
          stage && (stage.phase === 'trial' ? stage.startMs + (cue?.atMs ?? 0) : stage.startMs)
        const signalType = stage?.phase === 'trial' ? (cue ? 'egg' : 'command') : 'closed'
        const publicView = !stage
          ? ({ phase: 'intro', count: durations.length } as const)
          : {
              phase: stage.phase,
              index: stage.index + 1,
              count: durations.length,
              kind: stage.kind,
              startMs: stage.startMs,
              endMs: stage.endMs,
              ...(stage.phase === 'trial'
                ? {
                    parameters: stage.rule.parameters ?? {},
                    warning: cue?.warning ? { ...cue.warning } : null,
                    landing: cue?.landing ? { ...cue.landing } : null,
                  }
                : { outcomes: { ...stage.outcomes } }),
            }
        return {
          stageId: stage ? `${stage.phase}-${stage.index + 1}` : 'intro',
          public: publicView,
          effects:
            stage && signalMs !== undefined
              ? [
                  {
                    id: `${stage.index}:${signalType}:${signalMs}`,
                    type: signalType,
                    startMs: signalMs,
                    durationMs: 350,
                  },
                ]
              : undefined,
          personal: person
            ? {
                enabled: !score && stage?.phase === 'trial' && person.online && !!person.attempt,
                data: { outcome: person.outcome ?? null, ...person.attempt?.view?.() },
              }
            : undefined,
        }
      },
      participated: (id) => people.get(id)?.active ?? false,
      complete: () => stage?.phase === 'done',
      finish(reason) {
        if (score) return score
        const totals = Object.fromEntries(
          [...people].map(([id, person]) => [
            id,
            reason !== 'forfeit' && person.active ? person.successes : 0,
          ]),
        )
        const deltas = Object.fromEntries(
          Object.entries(totals).map(([id, successes]) => [id, successes * 30]),
        )
        score = { totals, deltas }
        return score
      },
    }
  },
}
