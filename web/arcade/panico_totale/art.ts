import type { ArcadeData } from '../../../src/arcade/core/session.ts'
import { clamp, wireColors, wireSymbols, wires, type Scene } from './model.ts'

export const palette = {
  ink: '#19152b',
  panel: '#272040',
  cream: '#fff8e6',
  dim: '#c4b8da',
  lime: '#d9ff72',
  pink: '#ff8baf',
  blue: '#8cddff',
  orange: '#ffb36b',
}

type Point = { x: number; y: number }
type ArtOptions = { reduced: boolean; data?: ArcadeData; touch?: Point; heldMs?: number }

function box(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0,
) {
  ctx.fillStyle = color
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius)
  else ctx.rect(x, y, w, h)
  ctx.fill()
}

function oval(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, rx: number, ry = rx) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function line(ctx: CanvasRenderingContext2D, color: string, width: number, points: readonly Point[]) {
  ctx.beginPath()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.moveTo(points[0].x, points[0].y)
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y)
  ctx.stroke()
}

function segment(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  x: number,
  y: number,
  toX: number,
  toY: number,
) {
  line(ctx, color, width, [
    { x, y },
    { x: toX, y: toY },
  ])
}

function caption(
  ctx: CanvasRenderingContext2D,
  text: string,
  y: number,
  color = palette.cream,
  x = 500,
) {
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '800 56px system-ui'
  ctx.fillText(text, x, y)
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  line(ctx, color, 17, [
    { x: -27, y: -27 },
    { x: 0, y: 0 },
    { x: -27, y: 27 },
  ])
  ctx.restore()
}

export function drawTrial(ctx: CanvasRenderingContext2D, scene: Scene, ms: number, options: ArtOptions) {
  const { lime, ink, panel, cream, dim, pink, blue, orange } = palette
  const { data = {}, touch, heldMs = 0, reduced } = options
  const progress = clamp(ms / Math.max(1, scene.end - scene.start))
  const won = data.outcome === 'success'
  const lost = data.outcome === 'failure'
  const p = (key: string) => Number(scene.params[key])
  const bob = reduced ? 0 : Math.sin(ms / 160) * 12
  box(ctx, panel, 0, 0, 1000, 1000, 82)
  for (let x = 100; x < 1000; x += 100)
    for (let y = 100; y < 1000; y += 100) oval(ctx, '#514466', x, y, 4)

  switch (scene.kind) {
    case 'schiaccia': {
      const y = p('y')
      const x = p('fromX') + (p('toX') - p('fromX')) * progress
      segment(ctx, '#5e5079', 12, 100, y, 900, y)
      oval(ctx, '#49355e', x, y, p('radius'))
      oval(ctx, won ? lime : cream, x, y, 66, won ? 24 : 62)
      if (!won) {
        oval(ctx, blue, x - 50, y - 54 + bob, 48, 30)
        oval(ctx, blue, x + 50, y - 54 + bob, 48, 30)
      }
      oval(ctx, ink, x - 21, y, 10)
      oval(ctx, ink, x + 21, y, 10)
      break
    }
    case 'sbuccia': {
      const strips = won ? 3 : Number(data.strips ?? 0)
      oval(ctx, '#9a4f5f', 500, 772, 310, 36)
      box(ctx, cream, 250, 225, 500, 475, 235)
      line(ctx, lime, 25, [
        { x: 500, y: 238 },
        { x: 510, y: 168 },
        { x: 570, y: 129 },
      ])
      for (let i = 0; i < 3; i++) {
        const x = 305 + i * 145
        box(
          ctx,
          i < strips ? '#ffd492' : orange,
          x,
          i < strips ? 755 - i * 22 : 325,
          105,
          i < strips ? 34 : 320,
          52,
        )
      }
      arrow(ctx, 500, 890 + bob, Math.PI / 2, cream)
      break
    }
    case 'disinnesca': {
      const target = p('target')
      box(ctx, ink, 130, 170, 740, 670, 90)
      for (const [i, wire] of wires(scene).entries()) {
        const x = 270 + i * 230
        const color = wireColors[wire.color]
        if (target === i) box(ctx, '#534861', x - 95, 205, 190, 590, 45)
        oval(ctx, color, x, 428, 28)
        line(ctx, color, 27, [
          { x, y: 428 },
          { x: x + 40, y: 540 },
          { x: x - 40, y: 636 },
          { x, y: won && i === target ? 600 : 732 },
        ])
        caption(ctx, wireSymbols[wire.symbol], 312, color, x)
      }
      break
    }
    case 'non_toccare': {
      oval(ctx, '#130f21', 500, 600, 320, 230)
      oval(ctx, '#a7456b', 500, 543 - bob, 295, 236)
      oval(ctx, lost ? '#aa647b' : pink, 500, 501 - bob, 295, 218)
      caption(ctx, '!', 501 - bob, ink)
      break
    }
    case 'lava': {
      const top = p('topY')
      const bottom = p('bottomY')
      box(ctx, '#663d62', 75, top, 850, bottom - top, 120)
      for (let i = 0; i < 6; i++) {
        const x = 140 + 123 * i
        box(ctx, cream, x, 340, 94, 133, 32)
        box(ctx, cream, x, 528, 94, 133, 32)
      }
      const cleaned = won ? 4 : Number(data.crossings ?? 0)
      for (let i = cleaned; i < 4; i++)
        oval(ctx, blue, 245 + i * 160, 494 + (i % 2 ? bob : -bob), 116, 77)
      arrow(ctx, p('leftX'), 786, Math.PI, cream)
      arrow(ctx, p('rightX'), 786, 0, cream)
      break
    }
    case 'riempi': {
      const duration = scene.end - scene.start
      const level = clamp((options.data ? heldMs : ms) / duration)
      const top = 740 - (550 * p('maxHoldMs')) / duration
      const bottom = 740 - (550 * p('minHoldMs')) / duration
      box(ctx, ink, 255, 144, 490, 663, 55)
      box(ctx, '#42355f', 285, 172, 430, 607, 42)
      if (level > 0) box(ctx, blue, 315, 740 - 550 * level, 370, 550 * level, 14)
      box(ctx, 'rgba(217,255,114,.25)', 302, top, 396, bottom - top, 12)
      segment(ctx, lime, 12, 278, top, 722, top)
      segment(ctx, lime, 12, 278, bottom, 722, bottom)
      break
    }
    case 'acchiappa': {
      for (let i = 0; i < 3; i++) {
        const x = 180 + i * 320
        const warned = scene.warning?.lane === i
        const hit = scene.landing?.lane === i && ms < scene.landing.landsAtMs + 180
        box(ctx, warned ? '#514565' : '#312749', x - 142, 106, 284, 787, 60)
        if (warned) {
          const fall = clamp(1 - (scene.warning!.landsAtMs - ms) / ((scene.end - scene.start) / 4))
          oval(ctx, cream, x, 200 + fall * 520, 67, 87)
        }
        const selected = data.lane === i
        box(
          ctx,
          selected ? lime : orange,
          x - 98,
          760 + (hit && !reduced ? 15 : 0),
          196,
          hit && !reduced ? 67 : 94,
          30,
        )
        caption(ctx, String(i + 1), 143, warned ? lime : dim, x)
      }
      break
    }
    case 'tira': {
      const x = p('x')
      const y = p('y')
      const target = p('targetY')
      oval(ctx, '#ffb197', x, y - 115, 245, 128)
      oval(ctx, '#ffb197', x, y + 30, 101, 80)
      oval(ctx, '#584769', x, y, p('radius') - 25)
      segment(ctx, lime, 15, 235, target, 765, target)
      line(ctx, cream, 25, [
        { x, y },
        { x: x + 20, y: y + 64 },
        touch ?? { x: x + 50, y: won ? target : y + 170 + bob },
      ])
      arrow(ctx, x, target + 84, Math.PI / 2, lime)
      break
    }
    case 'salta': {
      const open = p('openMs')
      const close = p('closeMs')
      const windowOpen = ms >= open && ms < close
      box(ctx, windowOpen ? '#3d5a39' : '#302a47', 89, 180, 822, 640, 66)
      segment(ctx, '#72688d', 19, 138, 711, 862, 711)
      const log = 840 - 640 * progress
      box(ctx, orange, log - 90, 630, 180, 88, 42)
      const foot = 662 - (won || windowOpen ? (reduced ? 118 : 105 + bob) : 0)
      oval(ctx, lime, 365, foot - 58, 135, 85)
      oval(ctx, lime, 317, foot - 133, 47)
      oval(ctx, lime, 408, foot - 133, 47)
      oval(ctx, ink, 325, foot - 138, 18)
      oval(ctx, ink, 416, foot - 138, 18)
      caption(ctx, windowOpen ? 'ORA!' : ms < open ? 'ASPETTA' : 'TEMPO', 288, windowOpen ? lime : dim)
      break
    }
    case 'gonfia': {
      const taps = Number(data.taps ?? 0)
      const radius = options.data ? 100 + 27 * taps : 126 + (reduced ? 0 : bob)
      if (lost) {
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4
          oval(ctx, pink, 500 + Math.cos(angle) * 210, 458 + Math.sin(angle) * 210, 26)
        }
      } else {
        oval(ctx, pink, 500, 445, radius, radius * 1.07)
        oval(ctx, '#ffe2e7', 500 - radius * 0.34, 400, radius * 0.12, radius * 0.24)
        segment(ctx, cream, 12, 500, 442 + radius * 1.07, 462, 865)
      }
      break
    }
  }
  if (touch) {
    oval(ctx, '#18132d', touch.x, touch.y, 26)
    oval(ctx, cream, touch.x, touch.y, 13)
  }
}
