import { chromium, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { startMatch } from './helpers.ts'

const config = join(mkdtempSync(join(tmpdir(), 'tide-')), 'config.json')
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['alta_marea']
cfg.match.timers.transitionSec = 0
cfg.match.timers.revealPerItemSec = 1
writeFileSync(config, JSON.stringify(cfg))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const host = await browser.newPage()
  await host.goto(server.hostUrl)
  const phones: Page[] = []
  async function joinPhone(name: string) {
    const phone = await browser.newPage({ viewport: { width: 360, height: 740 } })
    phone.setDefaultTimeout(5000)
    await phone.goto(server.joinUrl)
    await phone.fill('#name', name)
    await phone.click('form .primary')
    await phone.waitForSelector('.waiting')
    return phone
  }
  phones.push(await joinPhone('Anna'))
  const captain = phones[0]
  await captain.click('[data-action=match-settings]')
  const option = captain.locator('#round-game-0 option[value=alta_marea]')
  const save = captain.locator('.match-settings-actions .primary')
  assert.ok(await option.isDisabled())
  assert.ok(await save.isDisabled())
  phones.push(await joinPhone('Luca'))
  await captain.waitForSelector('#round-game-0 option[value=alta_marea]:enabled', { state: 'attached' })
  assert.ok(await option.isEnabled())
  for (const name of ['Dario', 'Sara', 'Mia', 'Leo', 'Vale', 'Gio']) phones.push(await joinPhone(name))
  assert.ok(await option.isEnabled())
  const ninth = await joinPhone('Extra')
  await captain.waitForSelector('#round-game-0 option[value=alta_marea]:disabled', { state: 'attached' })
  assert.ok(await save.isDisabled())
  assert.ok(await captain.locator('[data-action=start]').isDisabled())
  await captain.selectOption('#round-game-0', 'trivia')
  assert.ok(await save.isEnabled())
  await ninth.click('[data-action=leave]')
  await captain.waitForSelector('#round-game-0 option[value=alta_marea]:enabled', { state: 'attached' })
  await captain.selectOption('#round-game-0', 'alta_marea')
  await captain.selectOption('select[name=mode-0]', 'base')
  await save.click()
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  for (const extra of phones.splice(2)) await extra.click('[data-action=leave]')
  await captain.getByText('2 / 16', { exact: true }).waitFor()
  await startMatch(phones)
  async function play(phone: Page) {
    await phone.locator('.tide-hand button').first().click()
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await phone.click('[data-action=confirm-answer]')
  }
  for (const phone of phones) await play(phone)
  for (const phone of phones) await play(phone)
  await host.locator('.tide-table .caught').waitFor({ timeout: 3000 })
  assert.equal(await host.locator('.tide-hand').count(), 0)
  assert.ok(await host.getByText('Acque calme').count())
} finally {
  await browser.close()
  server.close()
}
