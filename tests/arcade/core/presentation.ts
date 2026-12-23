import { arcadeButton } from '../../../web/arcade/core/controls.ts'
import type { ArcadePresentation } from '../../../web/arcade/core/presentation.ts'
import { arcadeScreenSize, drawArcadeAvatar } from '../../../web/arcade/core/screen.ts'

export const presentation: ArcadePresentation = {
  guide: {
    activity: 'Due manche',
    instructions: 'Segna il codice sul telefono e conferma entro la fine della manche.',
    scoring: 'Ogni conferma vale 100 punti quando si chiude la manche.',
  },
  art: { color: '#b5e8ff', symbol: '◈' },
  mountScreen(root) {
    const canvas = document.createElement('canvas')
    canvas.width = arcadeScreenSize.width
    canvas.height = arcadeScreenSize.height
    canvas.setAttribute('role', 'img')
    const status = document.createElement('p')
    status.setAttribute('role', 'status')
    root.append(canvas, status)
    const ctx = canvas.getContext('2d')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let raf = 0
    let timer = 0
    return {
      update(frame, { players, active, elapsedMs }) {
        cancelAnimationFrame(raf)
        clearTimeout(timer)
        const stage = Number(frame.public.stage)
        const start = Number(frame.public.startMs)
        const end = Number(frame.public.endMs)
        const label = `Manche ${stage} di 2`
        canvas.setAttribute('aria-label', label)
        function paint() {
          ctx.fillStyle = '#17171d'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          ctx.fillStyle = '#fffbed'
          ctx.font = 'bold 78px system-ui'
          ctx.textAlign = 'center'
          ctx.fillText(label, 640, 210)
          ctx.fillStyle = '#3a3b49'
          ctx.fillRect(160, 280, 960, 24)
          ctx.fillStyle = '#b5e8ff'
          const elapsed = elapsedMs()
          const effect = frame.effects?.some(
            ({ startMs, durationMs }) => elapsed >= startMs && elapsed < startMs + durationMs,
          )
          const statusText = effect ? label + ' · Manche precedente chiusa' : label
          if (status.textContent !== statusText) status.textContent = statusText
          const progress = Math.max(0, Math.min(1, (elapsed - start) / (end - start)))
          ctx.fillRect(160, 280, 960 * (1 - progress), 24)
          for (const [i, player] of players.entries()) {
            const row = Math.floor(i / 8)
            drawArcadeAvatar(
              ctx,
              player.avatar,
              player.name,
              150 + (i % 8) * 140,
              405 + 135 * row,
              player.online ? 'idle' : 'lose',
            )
          }
          if (active && (progress < 1 || effect)) {
            if (reduced.matches) timer = window.setTimeout(paint, 200)
            else raf = requestAnimationFrame(paint)
          }
        }
        paint()
      },
      dispose() {
        cancelAnimationFrame(raf)
        clearTimeout(timer)
      },
    }
  },
  mountController(root, send) {
    const code = document.createElement('p')
    const ack = document.createElement('p')
    ack.setAttribute('role', 'status')
    const mark = document.createElement('button')
    mark.className = 'primary'
    mark.textContent = 'Segna codice'
    const lock = document.createElement('button')
    lock.className = 'secondary'
    lock.textContent = 'Conferma codice'
    root.append(code, mark, lock, ack)
    let target: number
    const markControl = arcadeButton(mark, () => send({ type: 'mark', code: target }))
    const lockControl = arcadeButton(lock, () => send({ type: 'lock' }))
    return {
      update(frame, context) {
        const data = frame.personal?.data
        target = Number(data?.code)
        code.textContent = data ? `Codice personale ${target}` : 'Spettatore'
        const enabled = context.active && frame.personal?.enabled
        mark.disabled = !enabled || !!data?.marked
        lock.disabled = !enabled || !data?.marked
        ack.textContent = frame.personal ? `Ultima azione accettata: ${frame.personal.lastSeq}` : ''
      },
      cancel() {
        markControl.cancel()
        lockControl.cancel()
      },
      dispose() {
        markControl.dispose()
        lockControl.dispose()
      },
    }
  },
}
