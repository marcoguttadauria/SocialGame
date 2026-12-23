import {
  ARENA_MOVE_INTERVAL_MS,
  ARENA_MOVE_RENEW_MS,
  arenaDirection,
  type ArenaMoveAction,
  type ArenaVector,
} from '../../../src/arcade/arena/move.ts'
import type { ArcadeMount } from '../core/presentation.ts'
import './joystick.css'

const arrows: ReadonlyMap<string, ArenaVector> = new Map([
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
])

export function mountArenaJoystick(
  root: HTMLElement,
  send: (action: ArenaMoveAction) => void,
  label = 'Muovi con il joystick o con le frecce',
): ArcadeMount {
  const surface = document.createElement('button')
  surface.type = 'button'
  surface.className = 'arena-joystick'
  surface.setAttribute('aria-label', label)
  surface.disabled = true
  const knob = document.createElement('span')
  knob.className = 'arena-joystick-knob'
  knob.setAttribute('aria-hidden', 'true')
  surface.append(knob)
  root.append(surface)

  const events = new AbortController()
  const { signal } = events
  const pressed = new Set<string>()
  let pointer: number | undefined
  let desired: ArenaMoveAction = { type: 'move', x: 0, y: 0 }
  let sent = desired
  let sentAt = -Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  let roundId: string | undefined
  let stageId: string | undefined

  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!desired.x && !desired.y) {
      if (sent.x || sent.y) {
        sent = desired
        send(sent)
      }
      return
    }
    const now = performance.now()
    const changed = desired.x !== sent.x || desired.y !== sent.y
    const wait = sentAt + (changed ? ARENA_MOVE_INTERVAL_MS : ARENA_MOVE_RENEW_MS) - now
    if (wait > 0) {
      timer = setTimeout(flush, wait)
      return
    }
    sent = desired
    sentAt = now
    timer = setTimeout(flush, ARENA_MOVE_RENEW_MS)
    send(sent)
  }

  function setDirection(x: number, y: number) {
    const direction = arenaDirection(x, y)
    knob.style.setProperty('--arena-x', String(direction.x))
    knob.style.setProperty('--arena-y', String(direction.y))
    desired = { type: 'move', x: Math.round(direction.x * 100), y: Math.round(direction.y * 100) }
    flush()
  }

  function cancel() {
    const active = pointer
    pointer = undefined
    pressed.clear()
    setDirection(0, 0)
    if (active !== undefined && surface.hasPointerCapture(active)) surface.releasePointerCapture(active)
  }

  function movePointer(event: PointerEvent) {
    const rect = surface.getBoundingClientRect()
    const radius = Math.min(rect.width, rect.height) / 2
    setDirection(
      (event.clientX - rect.left - rect.width / 2) / radius,
      (event.clientY - rect.top - rect.height / 2) / radius,
    )
  }

  function moveKeys() {
    let x = 0
    let y = 0
    for (const key of pressed) {
      const direction = arrows.get(key)!
      x += direction.x
      y += direction.y
    }
    setDirection(x, y)
  }

  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (surface.disabled || pointer !== undefined || event.button !== 0) return
      surface.focus({ preventScroll: true })
      pressed.clear()
      pointer = event.pointerId
      surface.setPointerCapture(pointer)
      movePointer(event)
    },
    { signal },
  )
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === pointer) movePointer(event)
    },
    { signal },
  )
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    surface.addEventListener(
      type,
      (event) => {
        if (event.pointerId === pointer) cancel()
      },
      { signal },
    )
  }
  surface.addEventListener(
    'keydown',
    (event) => {
      if (!arrows.has(event.key) || surface.disabled) return
      event.preventDefault()
      if (pointer !== undefined || event.repeat) return
      pressed.add(event.key)
      moveKeys()
    },
    { signal },
  )
  surface.addEventListener(
    'keyup',
    (event) => {
      if (!pressed.delete(event.key)) return
      event.preventDefault()
      moveKeys()
    },
    { signal },
  )
  surface.addEventListener('blur', cancel, { signal })
  window.addEventListener('blur', cancel, { signal })
  window.addEventListener('resize', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })

  return {
    update(frame, context) {
      const enabled = context.active && !!frame.personal?.enabled
      if (!enabled || roundId !== frame.roundId || stageId !== frame.stageId) cancel()
      roundId = frame.roundId
      stageId = frame.stageId
      surface.disabled = !enabled
    },
    cancel,
    dispose() {
      cancel()
      events.abort()
      surface.remove()
    },
  }
}
