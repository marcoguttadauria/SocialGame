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
  async function checkGuessLayout() {
    const fits = await screen.evaluate(() => {
      const root = document.documentElement
      const panel = document.querySelector('.question.panel')!
      const canvas = panel.querySelector('canvas')!
      const box = canvas.getBoundingClientRect()
      const sections = panel.querySelectorAll('.guess-canvas, .guess-status, .guess-players, .guess-attempts')
      return root.scrollHeight <= innerHeight && root.scrollWidth <= innerWidth &&
        panel.scrollHeight <= panel.clientHeight && panel.scrollWidth <= panel.clientWidth &&
        [...sections].every(el => el.scrollHeight <= el.clientHeight) &&
        box.width > 0 && Math.abs(box.height - box.width * canvas.height / canvas.width) < 1
    })
    assert.ok(fits, `Tela e testi fuori schermo a ${JSON.stringify(screen.viewportSize())}`)
  }
  await screen.addInitScript(() => {
    const setTargetAtTime = AudioParam.prototype.setTargetAtTime
    AudioParam.prototype.setTargetAtTime = function (target, time, constant) {
      document.documentElement.dataset.musicGain = String(target)
      return setTargetAtTime.call(this, target, time, constant)
    }
  })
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
  const sound = screen.getByRole('button', { name: 'Audio di gioco' })
  await sound.click()
  await captain.getByRole('button', { name: 'Impostazioni partita' }).click()
  await captain.selectOption('#round-count', '2')
  await captain.selectOption('#round-game-0', 'indovina_parola')
  await captain.selectOption('#round-game-1', 'catena_disegni')
  await captain.locator('#reveal-sec').fill('0.5')
  assert.equal(await captain.locator('#round-turns-1').inputValue(), '1')
  await captain.locator('#match-settings-form .primary').click()
  await captain.getByRole('button', { name: 'Inizia partita' }).click()
  await readyRound(phones)
  await screen.waitForFunction(() => Number(document.documentElement.dataset.musicGain) > 0)
  await sound.click()
  await screen.waitForFunction(() => document.documentElement.dataset.musicGain === '0')
  await sound.click()
  await screen.waitForFunction(() => Number(document.documentElement.dataset.musicGain) > 0)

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
      assert.equal(await artist.locator('.drawing-prompt').innerText(), word)
      assert.ok(await artist.locator('.drawing-prompt').isVisible())
      assert.equal(await screen.locator('main').getByText(word, { exact: true }).count(), 0, word)
      assert.equal(await screen.locator('.guess-players svg.avatar').count(), 3)
      assert.ok((await screen.locator('.guess-canvas canvas').boundingBox())!.width > 360)
      await artist.mouse.up()
      await artist.reload()
      await screen.locator('.resume-actions [data-action=unpause]').click()
      await waitForInk(artist, '#drawing', true)
      await artist.getByRole('button', { name: 'Svuota' }).click()
      await waitForInk(screen, '[data-live-drawing]', false)
      await draw(artist)
      await waitForInk(screen, '[data-live-drawing]', true)
      await guessers[0].locator('#reply').fill('parola sbagliata')
      await guessers[0].getByRole('button', { name: 'Prova' }).click()
      await guessers[0].getByText('Tentativo sbagliato. Riprova!').waitFor()
      await screen.locator('.guess-attempts').getByText('parola sbagliata').waitFor()
      for (const [width, height] of [[1024, 600], [1366, 768], [1280, 720]]) {
        await screen.setViewportSize({ width, height })
        await checkGuessLayout()
      }
    }
    for (const [index, guesser] of guessers.entries()) {
      await guesser.locator('#reply').fill(word)
      await guesser.getByRole('button', { name: 'Prova' }).click()
      if (turn === 0 && index === 0) {
        await screen.locator('.guess-players').getByText('Ha indovinato', { exact: true }).waitFor()
        assert.equal(await screen.locator('main').getByText(word, { exact: true }).count(), 0, word)
      }
    }
    await screen.getByRole('heading', { name: word, exact: true }).waitFor()
    if (turn === 0) await checkGuessLayout()
  }

  await readyRound(phones)
  await screen.getByRole('heading', { name: 'Scrivete una frase' }).waitFor()
  assert.equal(await screen.locator('[role=timer]').count(), 0)
  for (const [i, phone] of phones.entries()) {
    await phone.getByLabel('La tua frase').fill(`Una frase da disegnare ${i + 1}`)
    await phone.getByRole('button', { name: 'Invia', exact: true }).click()
  }
  for (const phone of phones) {
    await phone.locator('#drawing').waitFor()
    const prompt = phone.locator('.drawing-prompt')
    assert.ok(await prompt.isVisible(), 'Frase visibile dal primo disegno')
    const phrase = await prompt.innerText()
    assert.match(phrase, /^Una frase da disegnare [1-4]$/)
    if (phone === captain) {
      await phone.getByRole('button', { name: 'Ingrandisci tela' }).click()
      assert.ok(await prompt.isVisible())
      assert.equal(await prompt.innerText(), phrase)
      await phone.getByRole('button', { name: 'Riduci tela' }).click()
    }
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
  for (let chain = 0; chain < phones.length; chain++) {
    for (const phone of phones)
      await phone.getByRole('button', { name: 'Visualizzato', exact: true }).click()
  }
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
