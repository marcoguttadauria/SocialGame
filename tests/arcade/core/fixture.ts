import { arcadeGame } from '../../../src/arcade/core/round.ts'
import type { ArcadeDefinition, ArcadeEffect, ArcadeScore } from '../../../src/arcade/core/session.ts'

type Settings = { windowMs: number }
export const definition: ArcadeDefinition<Settings> = {
  key: 'arcade_f0',
  title: 'Prova arcade',
  totalUnit: 'conferme',
  defaults: { windowMs: 2200 },
  duration: 8,
  validateSettings(settings) {
    if (
      !settings ||
      typeof settings !== 'object' ||
      !('windowMs' in settings) ||
      typeof settings.windowMs !== 'number' ||
      !Number.isInteger(settings.windowMs) ||
      settings.windowMs < 100 ||
      settings.windowMs > 3900
    )
      throw new Error('Finestra di prova non valida.')
    return { windowMs: settings.windowMs }
  },
  create(players, { windowMs }, randomness) {
    const people = new Map(
      players.map(({ id, avatar }) => [
        id,
        {
          avatar,
          online: true,
          code: randomness.integer(100 + avatar),
          marked: false,
          locked: false,
          total: 0,
        },
      ]),
    )
    let stage = 1
    let wake = windowMs
    let effect: ArcadeEffect | undefined
    let result: ArcadeScore | undefined

    return {
      advanceTo(ms) {
        while (!result && stage <= 2 && wake <= ms) {
          for (const person of people.values()) {
            if (person.locked) person.total++
            person.marked = person.locked = false
            if (stage === 1) person.code = randomness.integer(90 + person.avatar)
          }
          effect = { id: `chiusura-${stage}`, type: 'closed', startMs: wake, durationMs: 600 }
          stage++
          wake += windowMs
        }
      },
      input(id, action) {
        const person = people.get(id)
        if (!person?.online || person.locked || result || stage > 2) return false
        if (
          action.type === 'mark' &&
          Object.keys(action).length === 2 &&
          action.code === person.code &&
          !person.marked
        ) {
          person.marked = true
          return true
        }
        if (action.type === 'lock' && Object.keys(action).length === 1 && person.marked) {
          person.locked = true
          return true
        }
        return false
      },
      presence(id, online) {
        const person = people.get(id)
        if (!person) return
        person.online = online
        if (!online) person.marked = person.locked = false
      },
      suspend() {},
      nextWakeMs: () => (!result && stage <= 2 ? wake : null),
      view(id) {
        const person = id === undefined ? undefined : people.get(id)
        return {
          stageId: String(stage),
          public: { stage, startMs: wake - windowMs, endMs: wake },
          personal: person
            ? {
                enabled: person.online && !person.locked && !result && stage <= 2,
                data: { code: person.code, marked: person.marked, locked: person.locked },
              }
            : undefined,
          effects: effect ? [effect] : [],
        }
      },
      complete: () => stage > 2,
      finish() {
        if (result) return result
        const totals = Object.fromEntries([...people].map(([id, person]) => [id, person.total]))
        result = {
          totals,
          deltas: Object.fromEntries(Object.entries(totals).map(([id, total]) => [id, total * 100])),
        }
        return result
      },
    }
  },
}

export const game = arcadeGame(definition)
