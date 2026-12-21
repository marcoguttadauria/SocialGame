import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { readyRound } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'socialgame-drawing-'))
const config = join(folder, 'config.json')
const cfg = structuredClone(defaults)
cfg.match.timers.transitionSec = 0.25
writeFileSync(config, JSON.stringify(cfg))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const errors: string[] = []
  async function page(mobile = false) {
    const p = await browser.newPage(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true } : {})
    p.setDefaultTimeout(5000)
    p.on('pageerror', (error) => errors.push(error.message))
    return p
  }
  async function draw(phone: Page, release = true) {
    const canvas = phone.locator('#drawing')
    await canvas.waitFor()
    await canvas.scrollIntoViewIfNeeded()
    const box = (await canvas.boundingBox())!
    await phone.mouse.move(box.x + 30, box.y + 35)
    await phone.mouse.down()
    await phone.mouse.move(box.x + 130, box.y + 110, { steps: 5 })
    if (release) await phone.mouse.up()
  }
  function waitForInk(surface: Page, selector: string, ink: boolean) {
    return surface.waitForFunction(({ selector, ink }) => {
      const canvas = document.querySelector<HTMLCanvasElement>(selector)
      const ctx = canvas?.getContext('2d')
      return !!ctx && ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
        .some((value, i) => i % 4 === 3 && value > 0) === ink
    }, { selector, ink })
  }

  const screen = await page()
  await screen.goto(server.hostUrl)
  async function joinPhone(name: string) {
    const phone = await page(true)
    await phone.goto(new URL('/play', server.hostUrl).href)
    await phone.locator('#name').fill(name)
    await phone.getByRole('button', { name: 'Entra nella lobby' }).click()
    await phone.locator('.waiting').waitFor()
    return phone
  }
  const captain = await joinPhone('Ada')
  const phones = [captain, ...await Promise.all(['Bea', 'Gio', 'Luca'].map(joinPhone))]
  await captain.getByRole('button', { name: 'Impostazioni partita' }).click()
  await captain.selectOption('#round-count', '2')
  await captain.selectOption('#round-game-0', 'indovina_parola')
  await captain.selectOption('#round-game-1', 'catena_disegni')
  await captain.locator('#reveal-sec').fill('0.5')
  await captain.locator('.round-settings summary').nth(1).click()
  await captain.locator('[name=time-1-showTimeSec]').fill('1')
  await captain.locator('#match-settings-form .primary').click()
  await captain.getByRole('button', { name: 'Inizia partita' }).click()
  await readyRound(phones)

  // The actual turn order follows the order in which the sockets joined.
  const remaining = new Set(phones)
  for (let turn = 0; turn < phones.length; turn++) {
    const artist = await Promise.any([...remaining].map(async (phone) => {
      await phone.getByText('Scegli una parola', { exact: true }).waitFor()
      return phone
    }))
    remaining.delete(artist)
    const choice = artist.locator('.option').first()
    const word = (await choice.textContent())!.trim()
    await choice.click()
    await artist.click('[data-action=confirm-answer]')
    await draw(artist, turn !== 0)
    await waitForInk(screen, '[data-live-drawing]', true)
    const guessers = phones.filter((phone) => phone !== artist)
    if (turn === 0) {
      assert.ok(!(await screen.locator('main').textContent())!.includes(word))
      await artist.mouse.up()
      await artist.reload()
      await waitForInk(artist, '#drawing', true)
      await artist.getByRole('button', { name: 'Svuota' }).click()
      await waitForInk(screen, '[data-live-drawing]', false)
      await draw(artist)
      await waitForInk(screen, '[data-live-drawing]', true)
      await guessers[0].locator('#reply').fill('parola sbagliata')
      await guessers[0].getByRole('button', { name: 'Prova' }).click()
      await guessers[0].getByText('Tentativo sbagliato. Riprova!').waitFor()
    }
    for (const guesser of guessers) {
      await guesser.locator('#reply').fill(word)
      await guesser.getByRole('button', { name: 'Prova' }).click()
    }
    await screen.getByRole('heading', { name: word, exact: true }).waitFor()
  }

  await readyRound(phones)
  for (const [i, phone] of phones.entries()) {
    await phone.getByLabel('La tua frase').fill(`Una frase da disegnare ${i + 1}`)
    await phone.getByRole('button', { name: 'Invia', exact: true }).click()
  }
  for (const phone of phones) {
    await draw(phone)
    await phone.getByRole('button', { name: 'Invia disegno' }).click()
  }
  for (const phone of phones) {
    await waitForInk(phone, '.game-card .art-image', true)
    await phone.getByLabel('La tua descrizione').fill('Una descrizione')
    await phone.getByRole('button', { name: 'Invia', exact: true }).click()
  }
  await screen.locator('.chain-entries').waitFor()
  assert.equal(await screen.locator('.chain-entries li').count(), 3)
  for (const phone of phones) {
    await phone.getByRole('heading', { name: 'Quale catena ti ha fatto più ridere?' }).waitFor({ timeout: 8000 })
    assert.ok(await phone.getByRole('button', { name: '(la tua)' }).isDisabled())
    await phone.locator('.option:not(:disabled)').first().click()
    await phone.click('[data-action=confirm-answer]')
  }
  await screen.locator('.winner').waitFor()
  await screen.getByRole('heading', { name: 'Podio finale' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Indovina la parola e Catena di disegni completate da quattro controller e uno schermo comune.')
} finally {
  await browser.close()
  server.close()
  rmSync(folder, { recursive: true, force: true })
}
