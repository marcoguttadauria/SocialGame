import { chromium } from 'playwright'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { startMatch } from './helpers.ts'
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['botta_risposta']
cfg.match.timers.roundIntroSec = 0.2
cfg.match.timers.revealPerItemSec = 0.4
cfg.games.botta_risposta.writeTimeSec = 10
cfg.games.botta_risposta.voteTimeSec = 10
const file = join(mkdtempSync(join(tmpdir(), 'socialgame-botta-')), 'config.json')
writeFileSync(file, JSON.stringify(cfg))
const server = await serve(0, file)
const browser = await chromium.launch()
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
  for (let c = 0; c < 2; c++) {
    await Promise.all(phones.map((p) => p.waitForSelector('#reply')))
    for (const [i, p] of phones.entries()) {
      await p.fill('#reply', 'Risposta segreta ' + i)
      await p.click('#write-form .primary')
    }
    await host.waitForSelector('.option')
    assert.equal(await host.locator('.option').count(), 4)
    for (const p of phones) {
      await p.waitForSelector('.option')
      assert.equal(await p.locator('.self').isDisabled(), true)
      await p.locator('.option:not(:disabled)').first().click()
      await p.click('[data-action=confirm-answer]')
    }
    await host.waitForSelector('.winner')
    assert.match(
      await host
        .locator('.option')
        .allTextContents()
        .then((x) => x.join(' ')),
      /Anna|Bea|Carlo|Dario/,
    )
  }
  await host.waitForSelector('.podium')
  console.log('OK · scrittura privata, voto anonimo, autovoto e podio')
} finally {
  await browser.close()
  server.close()
}
