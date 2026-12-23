import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import defaults from '../../../config.default.json' with { type: 'json' }
import { serve } from '../../../src/server.ts'
import { game } from './fixture.ts'
import { fixedRandomness } from './harness.ts'

const directory = await mkdtemp(join(tmpdir(), 'arcade-f0-browser-'))
const config = join(directory, 'config.json')
await writeFile(config, JSON.stringify(defaults))
await build({
  entryPoints: ['tests/arcade/core/browser-entry.ts'],
  outdir: directory,
  entryNames: 'app',
  bundle: true,
  target: ['safari16', 'chrome110'],
  loader: { '.woff2': 'file', '.mp4': 'dataurl' },
})
const started = Date.now()
let now = started
const server = await serve(0, config, undefined, {
  game,
  assetsDir: directory,
  now: () => now,
  randomness: fixedRandomness(Array(24).fill(17)),
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(5000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(server.hostUrl)
  await page.getByText('Apri modalità test').click()
  await page.selectOption('#test-game', game.key)
  await page.getByText('Avvia gioco scelto').click()
  await page.getByText('Avanza fase').click()
  const controller = page.locator('.arcade-controller')
  const screen = page.locator('.arcade-screen')
  const mark = controller.getByRole('button', { name: 'Segna codice' })
  const lock = controller.getByRole('button', { name: 'Conferma codice' })
  const player = page.locator('[data-action=test-player]')
  const debug = page.getByLabel('Ritardo di rete')
  await screen.getByRole('img', { name: 'Manche 1 di 2' }).waitFor()
  await debug.getByText(/incertezza/).waitFor()
  await mark.evaluate((node) => node.setAttribute('data-node-probe', 'stesso'))
  await page.locator('.test-controls').evaluate((node) => node.setAttribute('data-node-probe', 'stesso'))
  await screen.locator('canvas').evaluate((node) => node.setAttribute('data-node-probe', 'stesso'))

  // A virtual player switch during capture cancels the gesture and disposes that controller.
  const box = await mark.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await player.nth(1).evaluate((node: HTMLElement) => node.click())
  await page.mouse.up()
  assert.equal(await mark.getAttribute('data-node-probe'), null)
  await controller.getByText('Ultima azione accettata: 0').waitFor()
  await player.nth(0).click()
  await controller.getByText('Ultima azione accettata: 0').waitFor()

  await mark.evaluate((node) => node.setAttribute('data-node-probe', 'stesso'))
  now = started + 100
  await mark.click()
  await controller.getByText('Ultima azione accettata: 1').waitFor()
  assert.equal(await mark.getAttribute('data-node-probe'), 'stesso')
  assert.equal(await page.locator('.test-controls').getAttribute('data-node-probe'), 'stesso')
  assert.equal(await screen.locator('canvas').getAttribute('data-node-probe'), 'stesso')
  assert.equal(await lock.isEnabled(), true)

  await page.getByRole('button', { name: 'Pausa', exact: true }).click()
  await page.getByText('Partita in pausa', { exact: true }).waitFor()
  now = started + 9000
  await page.getByRole('button', { name: 'Riprendi', exact: true }).click()
  await lock.focus()
  await page.keyboard.press('Enter')
  await controller.getByText('Ultima azione accettata: 2').waitFor()
  now = started + 11100
  await screen.getByRole('img', { name: 'Manche 2 di 2' }).waitFor()
  assert.equal(await mark.getAttribute('data-node-probe'), 'stesso')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  assert.ok((await mark.boundingBox())!.height >= 48)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.getByRole('button', { name: 'Regole', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByText(/Ogni conferma vale 100 punti/)
    .waitFor()
  await page.keyboard.press('Escape')

  now = started + 13500
  await page.locator('.arcade-test-screen .arcade-results').getByText('1 conferme · +100 pt').waitFor()
  assert.equal(await screen.count(), 0)
  await page.getByText('Avvia gioco scelto').click()
  await page.getByText('Avanza fase').click()
  await controller.getByText('Ultima azione accettata: 0').waitFor()
  await page.getByText('Avanza fase').click()
  await page
    .locator('.arcade-test-screen .arcade-results')
    .getByText('0 conferme · 0 pt')
    .first()
    .waitFor()
  await page.getByText('Esci dal test').click()
  await page.getByText('Apri modalità test').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'F0 Chromium · pausa, tastiera, cattura annullata, nodi stabili, 320×568 e 390×844, ripetizione e lobby.',
  )
} finally {
  await browser.close()
  server.close()
  await rm(directory, { recursive: true, force: true })
}
