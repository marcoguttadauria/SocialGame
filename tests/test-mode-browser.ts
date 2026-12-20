import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'

const config = join(mkdtempSync(join(tmpdir(), 'socialgame-test-')), 'config.json')
writeFileSync(config, JSON.stringify(defaults))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(server.hostUrl)
  await page.getByText('Apri modalità test').click()
  await page.getByText('Modalità test', { exact: true }).waitFor()
  await page.getByText('Avanza fase').click()
  await page.locator('.question button[data-action=answer]').first().waitFor()
  for (let i = 0; i < 4; i++) {
    await page.locator(`[data-action=test-player][data-value="${i}"]`).click()
    await page.locator('.question button[data-action=answer]:not([disabled])').first().click()
    await page.waitForTimeout(100)
  }
  await page.locator('.question .winner').first().waitFor()
  for (const id of defaults.match.roundOrder) {
    await page.selectOption('#test-game', id)
    await page.getByText('Avvia gioco scelto').click()
    await page.getByText('Avanza fase').click()
    await page.locator('.game-card h1').waitFor()
  }
  await page.selectOption('#test-game', 'bunny_hops')
  await page.getByText('Avvia gioco scelto').click()
  await page.getByText('Avanza fase').click()
  await page.getByText('Avanza fase').click()
  await page.getByText('Avanza fase').click()
  const correct = page.getByRole('button', { name: 'Indovinata', exact: true })
  for (const player of await page.locator('[data-action=test-player]').all()) {
    await player.click()
    if (await correct.count()) break
  }
  const undo = page.getByRole('button', { name: 'Annulla ultima' })
  const pass = page.getByRole('button', { name: 'Passa', exact: true })
  await correct.waitFor()
  assert.ok(await undo.isDisabled())
  for (const button of [correct, pass, undo]) assert.equal(await button.locator('svg').count(), 1)
  await page.locator('.game-rules summary').click()
  const firstCard = await page.locator('.game-card h1').textContent()
  await pass.click()
  await page.waitForFunction((previous) => document.querySelector('.game-card h1')?.textContent !== previous, firstCard)
  await page.locator('.game-rules[open]').waitFor()
  await correct.click()
  await page.getByText('1 indovinata', { exact: true }).waitFor()
  assert.ok(await undo.isEnabled())
  await undo.click()
  await page.getByText('0 indovinate', { exact: true }).waitFor()
  assert.ok(await undo.isDisabled())
  await page.getByText('Esci dal test').click()
  await page.getByText('Apri modalità test').waitFor()
  assert.deepEqual(errors, [])
  console.log('Modalità test: otto minigiochi e controlli di Bunny Hops verificati.')
} finally {
  await browser.close()
  server.close()
}
