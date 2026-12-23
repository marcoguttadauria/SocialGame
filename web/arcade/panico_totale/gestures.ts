import type { ArcadeAction } from '../../../src/arcade/core/session.ts'
import { clamp, type Kind } from './model.ts'

type Point = { x: number; y: number }
type Drag = {
  type: 'drag' | 'assist'
  pointer?: number
  position: Point
  target: Point
  sampledAt: number
}
type Gesture =
  Drag | { type: 'tap'; pointer: number } | { type: 'hold'; pointer?: number; started: number }

// Small allowance for variation in the transit of consecutive samples.
const sampleMs = 110
const maxStep = 180

export function bindGestures(
  pad: HTMLElement,
  send: (action: ArcadeAction) => void,
  input: () => { kind?: Kind; enabled: boolean; elapsed: number },
) {
  const events = new AbortController()
  const { signal } = events
  let gesture: Gesture | undefined
  let timer = 0

  function clear() {
    window.clearTimeout(timer)
    const pointer = gesture?.pointer
    gesture = undefined
    if (pointer !== undefined && pad.hasPointerCapture(pointer)) pad.releasePointerCapture(pointer)
  }

  function finish(type: 'up' | 'cancel') {
    const sendsEnd = gesture && gesture.type !== 'tap'
    clear()
    if (sendsEnd) send({ type })
  }

  function pointAt(event: PointerEvent): Point {
    const rect = pad.getBoundingClientRect()
    return {
      x: Math.round(clamp((event.clientX - rect.left) / rect.width) * 1000),
      y: Math.round(clamp((event.clientY - rect.top) / rect.height) * 1000),
    }
  }

  function sample() {
    window.clearTimeout(timer)
    if (gesture?.type !== 'drag' && gesture?.type !== 'assist') return
    const { target, position, sampledAt } = gesture
    const dx = target.x - position.x
    const dy = target.y - position.y
    const distance = Math.hypot(dx, dy)
    if (distance === 0) {
      if (gesture.type === 'assist') finish('up')
      return
    }
    const now = performance.now()
    const wait = sampledAt + sampleMs - now
    if (wait > 0) {
      timer = window.setTimeout(sample, wait)
      return
    }
    const portion = Math.min(1, maxStep / distance)
    gesture.position = {
      x: Math.round(position.x + dx * portion),
      y: Math.round(position.y + dy * portion),
    }
    gesture.sampledAt = now
    const done = distance <= maxStep
    send({ type: 'move', ...gesture.position })
    if (!done) timer = window.setTimeout(sample, sampleMs)
    else if (gesture.type === 'assist') finish('up')
  }

  function startDrag(position: Point, type: Drag['type'], target: Point, pointer?: number) {
    gesture = { type, position, target, pointer, sampledAt: performance.now() }
    send({ type: 'down', ...position })
    if (type === 'assist') sample()
  }

  function startHold(started: number, pointer?: number) {
    gesture = { type: 'hold', started, pointer }
    send({ type: 'down' })
  }

  pad.addEventListener(
    'pointerdown',
    (event) => {
      const { kind, enabled, elapsed } = input()
      if (!enabled || gesture || !event.isPrimary || event.button !== 0) return
      const pointer = event.pointerId
      if (kind === 'schiaccia') gesture = { type: 'tap', pointer }
      else if (kind === 'riempi') startHold(elapsed, pointer)
      else if (kind === 'sbuccia' || kind === 'lava' || kind === 'tira') {
        const point = pointAt(event)
        startDrag(point, 'drag', point, pointer)
      } else if (kind === 'non_toccare') {
        send({ type: 'down' })
        return
      } else return
      pad.focus({ preventScroll: true })
      pad.setPointerCapture(pointer)
    },
    { signal },
  )

  pad.addEventListener(
    'pointermove',
    (event) => {
      if (gesture?.type !== 'drag' || gesture.pointer !== event.pointerId) return
      gesture.target = pointAt(event)
      sample()
    },
    { signal },
  )

  pad.addEventListener(
    'pointerup',
    (event) => {
      if (!gesture || gesture.pointer !== event.pointerId) return
      if (gesture.type === 'tap') {
        const rect = pad.getBoundingClientRect()
        clear()
        if (
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
        )
          send({ type: 'tap', ...pointAt(event) })
        return
      }
      if (gesture.type === 'drag') {
        gesture.target = pointAt(event)
        sample()
      }
      finish('up')
    },
    { signal },
  )

  function cancel() {
    finish('cancel')
  }

  for (const type of ['pointercancel', 'lostpointercapture'] as const) {
    pad.addEventListener(
      type,
      (event) => {
        if (gesture?.pointer === event.pointerId) cancel()
      },
      { signal },
    )
  }
  pad.addEventListener(
    'blur',
    () => {
      if (gesture?.pointer !== undefined) cancel()
    },
    { signal },
  )

  return {
    cancel,
    clear,
    get holding() {
      return gesture?.type === 'hold'
    },
    get heldSince() {
      return gesture?.type === 'hold' ? gesture.started : undefined
    },
    get touch() {
      return gesture?.type === 'drag' || gesture?.type === 'assist' ? gesture.position : undefined
    },
    hold() {
      const { enabled, elapsed } = input()
      if (!enabled) return
      if (!gesture) startHold(elapsed)
      else if (gesture.type === 'hold' && gesture.pointer === undefined) finish('up')
    },
    assist(direction: 'left' | 'right' | 'down') {
      const { enabled, kind } = input()
      if (!enabled || gesture) return
      if (kind === 'lava') {
        const [from, to] = direction === 'left' ? [820, 180] : [180, 820]
        startDrag({ x: from, y: 500 }, 'assist', { x: to, y: 500 })
      } else {
        startDrag({ x: 500, y: 300 }, 'assist', { x: 500, y: kind === 'tira' ? 840 : 720 })
      }
    },
    dispose() {
      clear()
      events.abort()
    },
  }
}
