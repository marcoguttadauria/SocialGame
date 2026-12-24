import { profileSource } from '../../icons.ts'
import type { ArcadeMount } from '../core/presentation.ts'
import { arcadeScreenSize, drawArcadeAvatar } from '../core/screen.ts'
import { drawTrial, palette } from './art.ts'
import { clamp, clockText, commands, laneNames, readFrame, wires } from './model.ts'

export function mountScreen(root: HTMLElement): ArcadeMount {
  const canvas = document.createElement('canvas')
  canvas.className = 'panic-screen'
  canvas.width = arcadeScreenSize.width
  canvas.height = arcadeScreenSize.height
  canvas.setAttribute('role', 'img')
  const status = document.createElement('p')
  status.className = 'panic-hidden'
  status.setAttribute('role', 'status')
  root.append(canvas, status)
  const ctx = canvas.getContext('2d')!
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const portraits = new Map<string, HTMLImageElement>()
  let paint = () => {}
  let raf = 0

  function write(
    text: string,
    x: number,
    y: number,
    size: number,
    color = palette.cream,
    maxWidth = 1150,
  ) {
    ctx.fillStyle = color
    ctx.font = `900 ${size}px system-ui`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y, maxWidth)
  }

  function redraw() {
    cancelAnimationFrame(raf)
    paint()
  }
  reduced.addEventListener('change', redraw)

  return {
    update(frame, { players, active, elapsedMs }) {
      for (const { id, profile } of players) {
        if (!profile || portraits.has(id)) continue
        const image = new Image()
        portraits.set(id, image)
        image.onload = redraw
        image.src = profileSource(profile)
      }
      const scene = readFrame(frame)
      const trial = scene.phase === 'trial' && !!scene.kind
      const title =
        trial && scene.kind
          ? commands[scene.kind][0]
          : scene.phase === 'done'
            ? 'Ultimi esiti'
            : scene.phase === 'break'
              ? 'Esiti della prova'
              : 'Panico totale'
      const target =
        trial && scene.kind === 'disinnesca' ? wires(scene)[Number(scene.params.target)] : undefined
      const instruction = target
        ? `${target.symbol} · filo ${target.color}`
        : trial && scene.kind
          ? commands[scene.kind][1]
          : ''
      const warned = scene.warning ? ` · Uovo in arrivo: ${laneNames[scene.warning.lane]}` : ''
      canvas.setAttribute(
        'aria-label',
        scene.index ? `${title} · Prova ${scene.index} di ${scene.count}` : title,
      )

      const outcomes = players.flatMap(({ id, name }) =>
        scene.outcomes[id]
          ? [`${name}: ${scene.outcomes[id] === 'success' ? 'riuscita' : 'fallita'}`]
          : [],
      )
      const announcement = [title, instruction + warned, ...outcomes].filter(Boolean).join('. ')
      if (announcement !== status.textContent) status.textContent = announcement

      paint = () => {
        const now = elapsedMs()
        const local = Math.max(0, now - scene.start)
        const entering = scene.phase === 'break' && !reduced.matches && local < 160
        ctx.fillStyle = palette.ink
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        if (scene.index) write(`${scene.index} / ${scene.count}`, 111, 55, 33, palette.dim)
        if (trial) {
          write(clockText(scene.end - now), 1160, 55, 38)
          ctx.fillStyle = '#4c4165'
          ctx.fillRect(198, 50, 870, 10)
          ctx.fillStyle = palette.lime
          ctx.fillRect(198, 50, 870 * clamp((scene.end - now) / (scene.end - scene.start)), 10)
        }
        write(
          title.toLocaleUpperCase('it-IT'),
          640,
          scene.phase === 'intro' ? 350 : 134,
          83,
          palette.lime,
        )
        if (trial) {
          ctx.save()
          ctx.translate(408, 186)
          ctx.scale(0.464, 0.464)
          drawTrial(ctx, scene, local, { reduced: reduced.matches })
          ctx.restore()
          write(instruction, 640, 685, 31)
        } else if (outcomes.length) {
          ctx.save()
          if (entering) ctx.translate(0, 12 * (1 - local / 160))
          const columns = Math.min(players.length, players.length > 4 ? 8 : 4)
          const left = (1280 - columns * 145) / 2 + 72.5
          for (const [i, player] of players.entries()) {
            const result = scene.outcomes[player.id]
            const x = left + (i % columns) * 145
            const y = 282 + Math.floor(i / columns) * 190
            const success = result === 'success'
            drawArcadeAvatar(
              ctx,
              player.avatar,
              player.name,
              x,
              y,
              reduced.matches ? 'idle' : success ? 'win' : 'lose',
              portraits.get(player.id),
            )
            write(
              result ? (success ? '✓' : '×') : '·',
              x,
              y + 97,
              52,
              success ? palette.lime : palette.pink,
            )
          }
          ctx.restore()
        }
        if (active && ((trial && now < scene.end) || entering)) raf = requestAnimationFrame(paint)
      }
      redraw()
    },
    dispose() {
      cancelAnimationFrame(raf)
      reduced.removeEventListener('change', redraw)
      for (const image of portraits.values()) image.onload = null
      canvas.remove()
      status.remove()
    },
  }
}
