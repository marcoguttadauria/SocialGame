import { chromium } from 'playwright'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { startMatch } from './helpers.ts'
const browser = await chromium.launch()
try {
  for (const variant of ['duels', 'fake_titles']) {
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['galleria_orrori']
    cfg.games.galleria_orrori.variant = variant
    cfg.match.timers.roundIntroSec = 0.2
    cfg.match.timers.revealPerItemSec = 0.4
    cfg.games.galleria_orrori.drawTimeSec = 10
    cfg.games.galleria_orrori.voteTimeSec = 10
    cfg.games.galleria_orrori.fakeTitleWriteTimeSec = 10
    const file = join(mkdtempSync(join(tmpdir(), 'galleria-')), 'config.json')
    writeFileSync(file, JSON.stringify(cfg))
    const server = await serve(0, file)
    try {
      const host = await browser.newPage()
      await host.goto(server.hostUrl)
      await host.waitForSelector('.lobby')
      const phones = await Promise.all(
        ['Anna', 'Bea', 'Carlo', 'Dario'].map(async (name) => {
          const p = await browser.newPage({ viewport: { width: 375, height: 812 } })
          await p.goto(server.joinUrl)
          await p.fill('#name', name)
          await p.click('form .primary')
          await p.waitForSelector('.waiting')
          return p
        }),
      )
      await host.waitForSelector('.person:nth-child(4)')
      await startMatch(phones)
      for (const p of phones) {
        await p.waitForSelector('#drawing')
        const box = await p.locator('#drawing').boundingBox()
        assert.ok(box)
        await p.mouse.move(box.x + 40, box.y + 40)
        await p.mouse.down()
        await p.mouse.move(box.x + 90, box.y + 90)
        await p.mouse.up()
        await p.click('[data-action=submit-drawing]')
      }
      if (variant === 'fake_titles') {
        await Promise.all(phones.map((p) => p.waitForSelector('#title-form')))
        for (const [i, p] of phones.entries()) {
          await p.fill('#reply', 'Titolo inventato ' + i)
          await p.click('#title-form .primary')
        }
      }
      const rounds = variant === 'duels' ? 1 : 4
      for (let i = 0; i < rounds; i++) {
        await host.waitForSelector('.option')
        assert.ok((await host.locator('.art-image').count()) > 0)
        for (const p of phones) {
          await p.waitForSelector('.option')
          const buttons = p.locator('.option:not(:disabled)')
          if (await buttons.count()) await buttons.first().click()
        }
        await host.waitForSelector('.winner')
        if (i < rounds - 1) await host.waitForSelector('.winner', { state: 'detached' })
      }
      await host.waitForSelector('.podium')
      for (const p of phones) await p.close()
      await host.close()
      console.log('OK', variant)
    } finally {
      server.close()
    }
  }
} finally {
  await browser.close()
}
