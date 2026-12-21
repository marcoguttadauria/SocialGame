import { chromium } from 'playwright'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { startMatch } from './helpers.ts'
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['fabbrica_meme']
cfg.match.timers.roundIntroSec = 0.2
cfg.match.timers.revealPerItemSec = 0.4
const file = join(mkdtempSync(join(tmpdir(), 'socialgame-meme-')), 'config.json')
writeFileSync(file, JSON.stringify(cfg))
const server = await serve(0, file)
const browser = await chromium.launch()
try {
  const errors: string[] = []
  const host = await browser.newPage()
  host.on('pageerror', (e) => errors.push(e.message))
  await host.goto(server.hostUrl)
  const phones = await Promise.all(
    ['Anna', 'Bea', 'Carlo', 'Dario'].map(async (name) => {
      const p = await browser.newPage({ viewport: { width: 375, height: 812 } })
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto(server.joinUrl)
      await p.fill('#name', name)
      await p.click('form .primary')
      await p.waitForSelector('.waiting')
      return p
    }),
  )
  const png = Buffer.from(
    await phones[0].evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 20
      canvas.height = 20
      canvas.getContext('2d')!.fillRect(0, 0, 20, 20)
      return canvas.toDataURL('image/png').split(',')[1]
    }),
    'base64',
  )
  await phones[0].setInputFiles('#photo', { name: 'foto.png', mimeType: 'image/png', buffer: png })
  await phones[0].getByText('1 / 16 foto caricate').waitFor()
  await startMatch(phones)
  await Promise.all(phones.map((p) => p.waitForSelector('#meme-form')))
  assert.ok(await phones[0].locator('.meme-image').count())
  for (const [i, p] of phones.entries()) {
    await p.fill('#reply', 'Meme ' + i)
    await p.click('#meme-form .primary')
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
  await host.waitForSelector('.podium')
  assert.deepEqual(errors, [])
  console.log('OK · foto in lobby, didascalie, voto e podio')
} finally {
  await browser.close()
  server.close()
}
