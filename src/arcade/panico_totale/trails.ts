import {
  isCommand,
  readPoint,
  within,
  type Attempt,
  type Outcome,
  type Point,
  type TrialFactory,
} from './trial.ts'

const sampleMs = 100
const maxDistance = 200
const clamp = (value: number) => Math.min(1000, Math.max(0, value))

type Trail = {
  begin?(point: Point): boolean | void
  sample(point: Point, raw: Point): Outcome | undefined | void
  release?(): Outcome | undefined
  cancel?(): void
  view?: Attempt['view']
}

function track(trail: Trail): Attempt {
  let gesture: { raw: Point; effective: Point; sampledAt: number } | undefined

  function cancel() {
    gesture = undefined
    trail.cancel?.()
  }

  return {
    input(action, ms) {
      if (!gesture) {
        const point = readPoint(action, 'down')
        if (!point || trail.begin?.(point) === false) return false
        gesture = { raw: point, effective: point, sampledAt: ms }
        return true
      }
      if (isCommand(action, 'cancel')) {
        cancel()
        return true
      }
      if (isCommand(action, 'up')) {
        const outcome = trail.release?.()
        cancel()
        return outcome ?? true
      }
      const point = readPoint(action, 'move')
      if (!point || ms - gesture.sampledAt < sampleMs) return false

      const dx = point.x - gesture.raw.x
      const dy = point.y - gesture.raw.y
      const scale = Math.min(1, maxDistance / Math.hypot(dx, dy))
      const effective = {
        x: clamp(gesture.effective.x + dx * scale),
        y: clamp(gesture.effective.y + dy * scale),
      }
      gesture = { raw: point, effective, sampledAt: ms }
      return trail.sample(effective, point) ?? true
    },
    view: () => ({ dragging: !!gesture, ...trail.view?.() }),
    cancel,
  }
}

export const sbuccia: TrialFactory = () => ({
  parameters: { goal: 3, minDistance: 350 },
  start() {
    let strips = 0
    let originY = 0
    let reached = false
    return track({
      begin(point) {
        originY = point.y
      },
      sample(point) {
        reached ||= point.y - originY >= 350
      },
      release() {
        if (reached && ++strips === 3) return 'success'
      },
      cancel() {
        reached = false
      },
      view: () => ({ strips }),
    })
  },
})

type Side = 'left' | 'right'

function sideAt(point: Point): Side | undefined {
  if (point.x <= 250) return 'left'
  if (point.x >= 750) return 'right'
}

function inBand(point: Point) {
  return point.y >= 300 && point.y <= 700
}

export const lava: TrialFactory = () => ({
  parameters: { goal: 4, leftX: 250, rightX: 750, topY: 300, bottomY: 700 },
  start() {
    let crossings = 0
    let requiredStart: Side | undefined
    let from: Side | undefined

    function sample(point: Point, raw: Point) {
      if (!inBand(point) || !inBand(raw)) {
        from = undefined
        return
      }
      const side = sideAt(point)
      if (!side) return
      if (!from) {
        if (!requiredStart || requiredStart === side) from = side
      } else if (side !== from) {
        requiredStart = from = side
        if (++crossings === 4) return 'success'
      }
    }

    return track({
      begin(point) {
        sample(point, point)
      },
      sample,
      cancel() {
        from = undefined
      },
      view: () => ({ crossings }),
    })
  },
})

export const tira: TrialFactory = () => ({
  parameters: { x: 500, y: 300, radius: 120, targetY: 800 },
  start: () =>
    track({
      begin: (point) => within(point, 500, 300, 120),
      sample: (point) => (point.y >= 800 ? 'success' : undefined),
    }),
})
