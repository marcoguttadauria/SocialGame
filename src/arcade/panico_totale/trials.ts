import { isCommand, readPoint, within, type Cue, type Outcome, type TrialFactory } from './trial.ts'
import { lava, sbuccia, tira } from './trails.ts'

const nonToccare: TrialFactory = () => ({
  start(online) {
    return {
      input: (action) => isCommand(action, 'down') && 'failure',
      evaluate: () => (online ? 'success' : 'failure'),
      disconnect: () => 'failure',
    }
  },
})

const schiaccia: TrialFactory = (duration) => ({
  parameters: { fromX: 200, toX: 800, y: 500, radius: 130 },
  start: () => ({
    input(action, ms) {
      const point = readPoint(action, 'tap')
      if (!point) return false
      return within(point, 200 + (600 * ms) / duration, 500, 130) ? 'success' : 'failure'
    },
  }),
})

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2
}

const disinnesca: TrialFactory = (_duration, randomness) => {
  const wires = [
    { color: 'rosso', symbol: 'cerchio' },
    { color: 'blu', symbol: 'triangolo' },
    { color: 'giallo', symbol: 'quadrato' },
  ]
  const target = randomness.integer(wires.length)
  return {
    parameters: { wires, target },
    start: () => ({
      input(action) {
        if (!isCommand(action, 'tap', 1) || !isIndex(action.target)) return false
        return action.target === target ? 'success' : 'failure'
      },
    }),
  }
}

const riempi: TrialFactory = (duration) => ({
  parameters: { minHoldMs: (duration * 45) / 100, maxHoldMs: (duration * 70) / 100 },
  start() {
    let heldSinceMs: number | null = null
    return {
      input(action, ms) {
        if (heldSinceMs === null) {
          if (!isCommand(action, 'down')) return false
          heldSinceMs = ms
          return true
        }
        if (isCommand(action, 'cancel')) {
          heldSinceMs = null
          return true
        }
        if (!isCommand(action, 'up')) return false
        const held = (ms - heldSinceMs) * 100
        return held >= duration * 45 && held <= duration * 70 ? 'success' : 'failure'
      },
      view: () => ({ heldSinceMs }),
      cancel() {
        heldSinceMs = null
      },
    }
  },
})

const acchiappa: TrialFactory = (duration, randomness) => {
  const eggs: Cue[] = [35, 60, 85].map((percent) => ({
    lane: randomness.integer(3),
    landsAtMs: (duration * percent) / 100,
  }))
  const warningMs = duration / 4
  return {
    parameters: { lanes: 3, goal: 2 },
    cues: [
      { atMs: eggs[0].landsAtMs - warningMs, warning: eggs[0] },
      { atMs: eggs[0].landsAtMs, landing: eggs[0], warning: eggs[1] },
      { atMs: eggs[1].landsAtMs, landing: eggs[1], warning: eggs[2] },
      { atMs: eggs[2].landsAtMs, landing: eggs[2] },
    ],
    start() {
      let lane: number | null = null
      let caught = 0
      let landed = 0
      return {
        input(action) {
          if (!isCommand(action, 'select', 1) || !isIndex(action.lane) || lane === action.lane)
            return false
          lane = action.lane
          return true
        },
        land(target): Outcome | undefined {
          landed++
          if (lane === target) caught++
          if (caught >= 2) return 'success'
          if (caught + eggs.length - landed < 2) return 'failure'
        },
        view: () => ({ lane, caught }),
        disconnect() {
          lane = null
          return undefined
        },
      }
    },
  }
}

const salta: TrialFactory = (duration) => ({
  parameters: { openMs: (duration * 40) / 100, closeMs: (duration * 70) / 100 },
  start: () => ({
    input(action, ms) {
      if (!isCommand(action, 'tap')) return false
      return ms * 100 >= duration * 40 && ms * 100 < duration * 70 ? 'success' : 'failure'
    },
  }),
})

const gonfia: TrialFactory = () => ({
  parameters: { minimum: 5, maximum: 7, intervalMs: 120 },
  start() {
    let taps = 0
    let lastTap = -Infinity
    return {
      input(action, ms) {
        if (!isCommand(action, 'tap') || ms - lastTap < 120) return false
        lastTap = ms
        return ++taps === 8 ? 'failure' : true
      },
      view: () => ({ taps }),
      evaluate: () => (taps >= 5 ? 'success' : 'failure'),
    }
  },
})

export const trials = {
  non_toccare: nonToccare,
  schiaccia,
  sbuccia,
  disinnesca,
  lava,
  riempi,
  acchiappa,
  tira,
  salta,
  gonfia,
}
