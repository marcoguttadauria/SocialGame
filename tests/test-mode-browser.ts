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
  await page.locator('.question button[data-action=select-answer]').first().waitFor()
  for (let i = 0; i < 4; i++) {
    await page.locator(`[data-action=test-player][data-value="${i}"]`).click()
    await page.locator('.question button[data-action=select-answer]:not([disabled])').first().click()
    await page.click('[data-action=confirm-answer]')
    if (i < 3) await page.getByText('Risposta inviata', { exact: false }).waitFor()
  }
  await page.locator('.question .winner').first().waitFor()
  const logos = new Set<string>()
  for (const id of Object.keys(defaults.games)) {
    await page.selectOption('#test-game', id)
    await page.getByText('Avvia gioco scelto').click()
    const game = page.locator(`main[data-game="${id}"]`)
    const logo = await game.locator('.banner .game-logo').innerHTML()
    assert.ok(!logos.has(logo), `Logo duplicato per ${id}`)
    logos.add(logo)
    await page.getByText('Avanza fase').click()
    if (id === 'panico_totale') {
      await game.locator('.panic-screen').waitFor()
      await game.locator('.panic-phone h2').waitFor()
    } else {
      await game.locator('.game-card h1').waitFor()
      assert.equal(await game.locator('.game-name .game-logo').innerHTML(), logo)
    }
    await page.click('[data-action=rules]')
    const rules = page.getByRole('dialog')
    await rules.getByText('Punteggio ·', { exact: true }).waitFor()
    if (id === 'panico_totale') await rules.getByText('Fino a 54 s').waitFor()
    else if (id === 'wavelength' || id === 'codenames') {
      assert.equal(await rules.getByRole('heading', { name: 'Tempi impostati' }).count(), 0)
      assert.ok(await page.locator('[data-action=test_advance]').isEnabled())
    } else await rules.getByRole('heading', { name: 'Tempi impostati' }).waitFor()
    if (id === 'impostore') await rules.getByText(/da 15 a 16 quattro/).waitFor()
    await page.click('[data-action=close]')
  }
  await page.selectOption('#test-game', 'bunny_hops')
  await page.getByText('Avvia gioco scelto').click()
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
  console.log('Modalità test: tutti i minigiochi e i controlli di Bunny Hops verificati.')
} finally {
  await browser.close()
  server.close()
}
