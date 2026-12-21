import { chromium, type WebSocketRoute } from 'playwright'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import cards from '../bunny-decks.json' with { type: 'json' }
import { Room, type Snapshot } from '../src/room.ts'
import { serve } from '../src/server.ts'
import { readyAll } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'zc-layout-'))
const config = join(folder, 'config.json')
writeFileSync(config, JSON.stringify(defaults))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  console.log('Schermate:', folder)
  const phone = await browser.newPage({ isMobile: true, hasTouch: true })
  const errors: string[] = []
  phone.on('pageerror', (error) => errors.push(error.message))
  phone.setDefaultTimeout(5000)
  let socket: WebSocketRoute
  await phone.routeWebSocket('**/ws/play', (ws) => {
    socket = ws
  })
  await phone.goto(server.joinUrl)
  await phone.waitForSelector('.status:not(.off)')
  function show(view: Snapshot) {
    socket.send(
      JSON.stringify({
        type: 'state',
        ...view,
        now: view.deadline ? view.deadline - view.phaseDurationMs : Date.now(),
      }),
    )
  }
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['bunny_hops']
  const room = new Room(cfg)
  const host = room.join('Alessandra')
  for (let i = 1; i < 16; i++) room.join('Giocatore lungo' + i.toString(16))
  show(room.view(host.id))
  await phone.waitForSelector('.waiting')
  await phone.evaluate(() => document.fonts.ready)
  for (const width of [320, 375, 430]) {
    await phone.setViewportSize({ width, height: 640 })
    assert.ok(
      await phone
        .locator('[data-action=start]')
        .evaluate((b) => b.getBoundingClientRect().bottom < innerHeight),
    )
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }

  room.start(Date.now())
  readyAll(room, Date.now())
  const states: Snapshot[] = []
  for (let i = 0; i < 6; i++) {
    room.tick(room.deadline)
    const player = room.members.find((p) => room.view(p.id).question!.canAnswer)!
    const view = room.view(player.id)
    // The phone with host controls has the least vertical space.
    view.isHost = true
    if (i % 2 === 0) states.push(view)
    room.tick(room.deadline)
    room.tick(room.deadline)
  }
  for (const [width, height] of [
    [375, 667],
    [390, 844],
  ]) {
    await phone.setViewportSize({ width, height })
    const failures: string[] = []
    for (const view of states) {
      const bunny = view.question!.bunny!
      const deck = bunny.song ? cards.suoni : bunny.category === 'Mimo' ? cards.mimo : cards.descrizione
      for (const card of deck) {
        bunny.card = card
        show(view)
        await phone
          .waitForFunction(
            (title) => document.querySelector('.game-card h1')?.textContent === title,
            bunny.song ? card.split(' — ')[0] : card,
          )
          .catch(async (error) => {
            console.log('Carta attesa', card, await phone.locator('main').textContent())
            throw error
          })
        const fits = await phone.evaluate(() => {
          const undo = document.querySelector('.bunny-undo')!
          return (
            undo.getBoundingClientRect().bottom <= innerHeight &&
            document.documentElement.scrollWidth <= innerWidth
          )
        })
        if (!fits) failures.push(card)
      }
      await phone.screenshot({ path: join(folder, width + '-' + bunny.category + '.png') })
    }
    console.log(width, height, 'Carte fuori schermo:', failures.length)
    assert.deepEqual(failures.slice(0, 3), [])
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.close()
}
