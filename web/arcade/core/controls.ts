// Complete pointer gestures on release. Keyboard and assistive activation use native clicks.
export function arcadeButton(button: HTMLButtonElement, activate: () => void) {
  const events = new AbortController()
  const { signal } = events
  let pointer: number | undefined
  function cancel() {
    const active = pointer
    pointer = undefined
    if (active !== undefined && button.hasPointerCapture(active)) button.releasePointerCapture(active)
  }
  button.addEventListener(
    'pointerdown',
    (event) => {
      if (pointer !== undefined || event.button !== 0 || button.disabled) return
      pointer = event.pointerId
      button.setPointerCapture(pointer)
    },
    { signal },
  )
  button.addEventListener(
    'pointerup',
    (event) => {
      if (pointer !== event.pointerId) return
      cancel()
      const hit = document.elementFromPoint(event.clientX, event.clientY)
      if (!button.disabled && button.contains(hit)) activate()
    },
    { signal },
  )
  button.addEventListener(
    'click',
    (event) => {
      if (!button.disabled && event.detail === 0) activate()
    },
    { signal },
  )
  button.addEventListener('pointercancel', cancel, { signal })
  button.addEventListener('lostpointercapture', cancel, { signal })
  button.addEventListener('blur', cancel, { signal })
  window.addEventListener('blur', cancel, { signal })
  window.addEventListener('resize', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  return {
    cancel,
    dispose() {
      cancel()
      events.abort()
    },
  }
}
