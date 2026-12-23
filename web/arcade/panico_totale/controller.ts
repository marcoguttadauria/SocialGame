import type { ArcadeAction, ArcadeFrame } from '../../../src/arcade/core/session.ts'
import { arcadeButton } from '../core/controls.ts'
import type { ArcadeContext, ArcadeMount } from '../core/presentation.ts'
import { drawTrial } from './art.ts'
import { bindGestures } from './gestures.ts'
import {
  clamp,
  clockText,
  commands,
  laneNames,
  readFrame,
  wireColors,
  wireSymbols,
  wires,
} from './model.ts'

export function mountController(root: HTMLElement, send: (action: ArcadeAction) => void): ArcadeMount {
  const phone = document.createElement('section')
  phone.className = 'panic-phone'
  phone.innerHTML = `
    <div class="panic-timer" aria-hidden="true"><span></span><i></i><span></span></div>
    <h2 aria-live="polite"></h2>
    <p class="panic-instruction"></p>
    <div class="panic-pad" tabindex="-1"><canvas width="360" height="360" aria-hidden="true"></canvas></div>
    <div class="panic-actions"></div>
    <p class="panic-feedback" role="status"></p>`
  root.append(phone)
  const title = phone.querySelector('h2')!
  const instruction = phone.querySelector<HTMLElement>('.panic-instruction')!
  const [counter, clock] = phone.querySelectorAll('.panic-timer span')
  const meter = phone.querySelector<HTMLElement>('.panic-timer i')!
  const pad = phone.querySelector<HTMLElement>('.panic-pad')!
  const canvas = pad.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const actions = phone.querySelector<HTMLElement>('.panic-actions')!
  const feedback = phone.querySelector<HTMLElement>('.panic-feedback')!
  const events = new AbortController()
  const { signal } = events
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let buttons: { element: HTMLButtonElement; control: ReturnType<typeof arcadeButton> }[] = []
  let toggle: HTMLButtonElement | undefined
  let padButton: HTMLButtonElement | undefined
  let frame: ArcadeFrame | undefined
  let context: ArcadeContext | undefined
  let scene: ReturnType<typeof readFrame> | undefined
  let enabled = false
  let raf = 0

  const elapsed = () => Math.max(0, (context?.elapsedMs() ?? 0) - (scene?.start ?? 0))
  const gestures = bindGestures(pad, send, () => ({ kind: scene?.kind, enabled, elapsed: elapsed() }))

  function button(label: string, onActivate: () => void) {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = label
    actions.append(element)
    buttons.push({ element, control: arcadeButton(element, onActivate) })
    return element
  }

  function clearButtons() {
    for (const { control } of buttons) control.dispose()
    buttons = []
    toggle = undefined
    padButton?.remove()
    padButton = undefined
    actions.replaceChildren()
  }

  function buildControls() {
    clearButtons()
    const kind = scene?.phase === 'trial' ? scene.kind : undefined
    if (!kind || !scene) return
    switch (kind) {
      case 'schiaccia':
        button('Colpisci al centro', () => send({ type: 'tap', x: 500, y: 500 }))
        break
      case 'sbuccia':
        button('↓ Sbuccia verso il basso', () => gestures.assist('down'))
        break
      case 'disinnesca':
        for (const [target, wire] of wires(scene).entries()) {
          const item = button(`${wireSymbols[wire.symbol]} ${wire.color}`, () =>
            send({ type: 'tap', target }),
          )
          item.style.setProperty('--panic-button-ink', wireColors[wire.color])
          item.setAttribute('aria-label', `${wire.symbol} ${wire.color}`)
        }
        break
      case 'non_toccare':
        padButton = document.createElement('button')
        padButton.className = 'panic-trap'
        padButton.type = 'button'
        padButton.setAttribute('aria-label', 'Pulsante da non toccare')
        padButton.addEventListener(
          'click',
          (event) => {
            if (enabled && event.detail === 0) send({ type: 'down' })
          },
          { signal },
        )
        pad.append(padButton)
        break
      case 'lava':
        button('← Sinistra', () => gestures.assist('left'))
        button('Destra →', () => gestures.assist('right'))
        break
      case 'riempi':
        toggle = button('Inizia tenuta', () => {
          gestures.hold()
          redraw()
        })
        break
      case 'acchiappa':
        for (const [lane, name] of laneNames.entries())
          button(name, () => send({ type: 'select', lane })).setAttribute('aria-pressed', 'false')
        break
      case 'tira':
        button('↓ Tira verso il basso', () => gestures.assist('down'))
        break
      case 'salta':
      case 'gonfia':
        button(commands[kind][0], () => send({ type: 'tap' }))
        break
    }
  }

  function paint() {
    if (!scene || !frame || !context || scene.phase !== 'trial') return
    const local = elapsed()
    const duration = scene.end - scene.start
    const data = frame.personal?.data
    const heldSince = data?.heldSinceMs
    const held = gestures.holding
      ? local - (typeof heldSince === 'number' ? heldSince : (gestures.heldSince ?? local))
      : 0
    clock.textContent = clockText(duration - local)
    meter.style.setProperty('--panic-remaining', `${100 * (1 - clamp(local / duration))}%`)

    ctx.save()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.scale(canvas.width / 1000, canvas.height / 1000)
    drawTrial(ctx, scene, local, { reduced: reduced.matches, data, touch: gestures.touch, heldMs: held })
    ctx.restore()

    let message = ''
    if (data?.outcome === 'success') message = 'Prova riuscita'
    else if (data?.outcome === 'failure') message = 'Prova fallita'
    else if (!context.active) message = 'In pausa'
    else if (scene.kind === 'riempi' && gestures.holding) {
      message =
        held < Number(scene.params.minHoldMs)
          ? 'Continua a riempire'
          : held <= Number(scene.params.maxHoldMs)
            ? 'Lascia ora'
            : 'Fascia superata'
    } else if (scene.kind === 'salta') {
      message =
        local < Number(scene.params.openMs)
          ? 'Aspetta'
          : local < Number(scene.params.closeMs)
            ? 'Salta ora'
            : 'Finestra chiusa'
    } else if (scene.kind === 'acchiappa') {
      message = `${Number(data?.caught ?? 0)} / 2 uova${scene.warning ? ` · Uovo in arrivo: ${laneNames[scene.warning.lane]}` : ''}`
    } else if (scene.kind === 'gonfia') message = `${Number(data?.taps ?? 0)} tocchi · Obiettivo 5–7`
    else if (scene.kind === 'sbuccia') message = `${Number(data?.strips ?? 0)} / 3 strisce`
    else if (scene.kind === 'lava') message = `${Number(data?.crossings ?? 0)} / 4 traversate`
    if (feedback.textContent !== message) feedback.textContent = message
    if (toggle) {
      const label = gestures.holding ? 'Rilascia' : 'Inizia tenuta'
      if (toggle.textContent !== label) toggle.textContent = label
    }
    if (context.active && local < duration) raf = requestAnimationFrame(paint)
  }

  function redraw() {
    cancelAnimationFrame(raf)
    paint()
  }

  function cancel() {
    gestures.cancel()
    for (const { control } of buttons) control.cancel()
    redraw()
  }

  window.addEventListener('blur', cancel, { signal })
  window.addEventListener('resize', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
  phone.addEventListener(
    'focusout',
    (event) => {
      if (!(event.relatedTarget instanceof Node) || !phone.contains(event.relatedTarget)) cancel()
    },
    { signal },
  )
  reduced.addEventListener('change', redraw, { signal })

  return {
    update(next, nextContext) {
      const changed = frame?.stageId !== next.stageId || frame?.roundId !== next.roundId
      if (changed || !nextContext.active || !next.personal?.enabled) gestures.clear()
      frame = next
      context = nextContext
      scene = readFrame(next)
      const trial = scene.phase === 'trial' && !!scene.kind
      enabled = trial && context.active && !!next.personal?.enabled
      if (changed) {
        phone.dataset.phase = String(scene.phase)
        pad.hidden = !trial
        pad.dataset.gesture = trial ? scene.kind! : ''
        title.textContent = trial
          ? commands[scene.kind!][0]
          : scene.phase === 'break'
            ? 'Pausa tra le prove'
            : scene.phase === 'done'
              ? 'Round concluso'
              : 'Pronti?'
        counter.textContent = scene.index ? `${scene.index} / ${scene.count}` : ''
        const wire = scene.kind === 'disinnesca' ? wires(scene)[Number(scene.params.target)] : undefined
        instruction.textContent = !trial
          ? ''
          : wire
            ? `Tocca il filo ${wire.color} con il ${wire.symbol}.`
            : commands[scene.kind!][1]
        buildControls()
        // A newly mounted virtual controller can inherit an unfinished gesture from an earlier mount.
        if (
          enabled &&
          (next.personal?.data.dragging === true || typeof next.personal?.data.heldSinceMs === 'number')
        )
          send({ type: 'cancel' })
      }
      for (const [i, { element }] of buttons.entries()) {
        element.disabled = !enabled
        if (scene.kind === 'acchiappa')
          element.setAttribute('aria-pressed', String(next.personal?.data.lane === i))
      }
      if (padButton) padButton.disabled = !enabled
      phone.dataset.outcome = String(next.personal?.data.outcome ?? '')
      if (!trial) {
        clock.textContent = ''
        meter.style.removeProperty('--panic-remaining')
        const outcome = next.personal?.data.outcome
        feedback.textContent =
          outcome === 'success' ? 'Prova riuscita' : outcome === 'failure' ? 'Prova fallita' : ''
      }
      redraw()
    },
    cancel,
    dispose() {
      cancelAnimationFrame(raf)
      events.abort()
      gestures.dispose()
      clearButtons()
      phone.remove()
    },
  }
}
