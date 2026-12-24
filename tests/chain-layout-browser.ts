import assert from 'node:assert/strict'
import { chromium, type WebSocketRoute } from 'playwright'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { serve } from '../src/server.ts'
import { readyAll } from './helpers.ts'

const server = await serve(0, 'config.default.json')
const browser = await chromium.launch()
try {
  const failures: string[] = []
  for (const count of [4, 5]) {
    const room = new Room({ ...defaults, match: { ...defaults.match, roundOrder: ['catena_disegni'] } })
    for (let i = 0; i < count; i++) room.join('Giocatore lungo' + i)
    room.start(0)
    readyAll(room)
    const steps = count === 4 ? 3 : 5
    const drawing = JSON.stringify({
      version: 1,
      strokes: [
        {
          tool: 'pencil',
          color: '#18181a',
          width: 10,
          points: [
            [10, 10],
            [990, 990],
          ],
        },
      ],
    })
    const phrase = 'Un gatto con gli stivali da pioggia cerca il suo ombrello in giardino. '
      .repeat(3)
      .slice(0, 180)
    for (let i = 0; i < steps; i++) {
      for (const p of room.members)
        room.answer(
          p.id,
          room.view().question!.id,
          i % 2 ? drawing : phrase,
          room.deadline ? room.deadline - 1 : 10000,
        )
    }

    const screen = await browser.newPage()
    let socket: WebSocketRoute
    await screen.routeWebSocket('**/ws/host', (ws) => {
      socket = ws
    })
    await screen.goto(server.hostUrl)
    await screen.waitForSelector('.status:not(.off)', { state: 'attached', timeout: 5000 })
    socket!.send(
      JSON.stringify({
        type: 'state',
        ...room.view(),
        now: room.deadline - room.view().phaseDurationMs,
      }),
    )
    await screen.locator('[data-chain-progress]').waitFor({ timeout: 5000 })
    assert.equal(await screen.locator('.chain-entries li').count(), steps)
    await screen.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [1280, 720],
      [1024, 600],
      [800, 600],
      [1366, 768],
      [1920, 1080],
      [390, 844],
    ]) {
      await screen.setViewportSize({ width, height })
      const result = await screen.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        const panel = document.querySelector('.question.panel')!
        const parts = [
          document.documentElement,
          panel,
          ...panel.querySelectorAll('.chain-entries, li, p'),
        ]
        const overflow = parts.map((el) =>
          Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight),
        )
        const sketches = [...panel.querySelectorAll('canvas')].map((canvas) => {
          const box = canvas.getBoundingClientRect()
          return box.width > 0 && Math.abs(box.height - (box.width * canvas.height) / canvas.width) < 1
        })
        return { overflow: Math.max(...overflow), sketches }
      })
      if (
        result.overflow > 1 ||
        result.sketches.length !== (steps - 1) / 2 ||
        !result.sketches.every(Boolean)
      )
        failures.push(`${steps} passaggi, ${width}×${height}: ${JSON.stringify(result)}`)
    }
    await screen.close()
  }
  assert.deepEqual(failures, [])
  console.log('Catene da tre e cinque passaggi visibili senza scorrere.')
} finally {
  await browser.close()
  server.close()
}
