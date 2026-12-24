import { chromium, type Page } from 'playwright'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../src/server.ts'
import type { MacStatus } from '../src/macos.ts'
import { WebSocket } from 'ws'
import { once } from 'node:events'
import defaults from '../config.default.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readyRound } from './helpers.ts'
import { triviaCards, triviaQuestionCount } from '../src/trivia-cards.ts'
import { playPublicPanicoTotale } from './arcade/panico_totale/public-browser.ts'

const folder = mkdtempSync(join(tmpdir(), 'socialgame-'))
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['sputtanamento']
cfg.match.timers.roundIntroSec = 0.4
cfg.match.timers.revealPerItemSec = 1
cfg.games.sputtanamento.answerTimeSec = 10
const file = join(folder, 'config.json')
writeFileSync(file, JSON.stringify(cfg))
let mac: MacStatus = { profile: 'missing' }
const actions: string[] = []
const server = await serve(0, file, {
  inspect: async () => mac,
  prepare: async () => {
    actions.push('prepare')
    mac = { profile: 'ready' }
  },
  settings: async () => {
    actions.push('settings')
  },
  stop: async () => {},
  remove: async () => {
    actions.push('remove')
    mac = { profile: 'missing' }
  },
})
const browser = await chromium.launch()
async function checkFullscreen(page: Page) {
  await page.getByRole('button', { name: 'Schermo intero', exact: true }).click()
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement)
  await page.getByRole('button', { name: 'Esci da schermo intero' }).click()
  await page.waitForFunction(() => !document.fullscreenElement)
}
try {
  const errors: string[] = []
  const host = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const outbound: string[] = []
  host.on('request', (req) => outbound.push(req.url(), req.postData() ?? ''))
  host.on('websocket', (ws) => ws.on('framesent', (frame) => outbound.push(String(frame.payload))))
  host.on('pageerror', (e) => errors.push(e.message))
  host.setDefaultTimeout(5000)
  await host.goto(server.hostUrl)
  await host.waitForSelector('.lobby')
  await checkFullscreen(host)
  await host.evaluate(() => document.fonts.ready)
  console.log('Schermate:', folder)
  await host.screenshot({ path: join(folder, 'lobby.png') })
  assert.equal(await host.locator('[data-action=start]').count(), 0)
  await host.getByRole('button', { name: 'Regole', exact: true }).click()
  await host.getByRole('dialog', { name: 'Regole generali' }).getByText(/Sono pronto/).waitFor()
  await host.getByRole('button', { name: 'Chiudi', exact: true }).click()
  await host.click('[data-action=network]')
  await host.waitForSelector('#wifi-form')
  await host.waitForSelector('[data-value=prepare]')
  await host.screenshot({ path: join(folder, 'network.png') })
  const origin = new URL(server.hostUrl).origin
  const phoneSocket = new WebSocket(origin.replace('http:', 'ws:') + '/ws/play', { origin })
  const [initial] = await once(phoneSocket, 'message')
  assert.ok(!('mac' in JSON.parse(initial.toString())))
  phoneSocket.send(JSON.stringify({ type: 'mac', action: 'prepare' }))
  const [reply] = await once(phoneSocket, 'message')
  assert.equal(JSON.parse(reply.toString()).type, 'identity')
  phoneSocket.close()
  assert.deepEqual(actions, [])
  await host.click('[data-value=prepare]')
  await host.waitForSelector('[data-value=remove]')
  assert.deepEqual(actions, ['prepare', 'settings'])
  host.once('dialog', (popup) => popup.accept())
  await host.click('[data-value=remove]')
  await host.waitForSelector('[data-value=prepare]')
  assert.deepEqual(actions, ['prepare', 'settings', 'remove'])
  const testPassword = 'Test-only-123'
  await host.selectOption('#network-ip', { index: 1 })
  await host.fill('#wifi-key', testPassword)
  await host.click('#wifi-form .primary')
  await host.waitForSelector('#codes canvas')
  assert.equal(await host.inputValue('#wifi-key'), '')
  assert.equal(await host.textContent('#game-address'), new URL(server.joinUrl).host)
  await host.screenshot({ path: join(folder, 'codes.png') })
  await host.click('[data-action=close]')
  await host.waitForSelector('#codes', { state: 'detached' })
  assert.ok(!outbound.join('').includes(testPassword))
  async function joinPhone(name: string) {
    const phone = await browser.newPage({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    })
    phone.on('pageerror', (e) => errors.push(e.message))
    phone.setDefaultTimeout(5000)
    await phone.goto(server.joinUrl)
    if (name === 'Gio') {
      await phone.getByRole('button', { name: 'Regole', exact: true }).click()
      await phone.getByRole('dialog', { name: 'Regole generali' }).getByText(/stesso browser/).waitFor()
      await phone.keyboard.press('Escape')
    }
    await phone.fill('#name', name)
    if (name === 'Gio') await phone.screenshot({ path: join(folder, 'phone.png') })
    await phone.click('form .primary')
    await phone.waitForSelector('.waiting')
    return phone
  }
  const captain = await joinPhone('Gio')
  await checkFullscreen(captain)
  assert.equal(await captain.locator('[data-action=start]').isDisabled(), true)
  await captain.click('[data-action=match-settings]')
  assert.equal(await captain.inputValue('#transition-sec'), '3')
  await captain.fill('#transition-sec', '2')
  await captain.selectOption('#round-count', '2')
  await captain.selectOption('#round-game-1', 'trivia')
  const trivia = captain.locator('.trivia-settings')
  for (const option of await trivia.getByRole('checkbox').all()) await option.uncheck()
  await trivia.getByRole('checkbox', { name: 'Difficile', exact: true }).check()
  await trivia.getByText(`0 domande disponibili · minimo ${triviaQuestionCount} per round`, { exact: true }).waitFor()
  await captain.click('#match-settings-form .primary')
  await captain.locator('.match-settings-error').getByText(/scegli almeno un mazzo e una categoria/).waitFor()
  await trivia.getByRole('checkbox', { name: 'Storia', exact: true }).check()
  const historyCount = triviaCards({ decks: ['difficile'], categories: ['storia'] }).length
  await trivia.getByText(`${historyCount} domande disponibili · minimo ${triviaQuestionCount} per round`, { exact: true }).waitFor()
  await trivia.getByRole('checkbox', { name: 'Medio', exact: true }).check()
  await trivia.getByRole('checkbox', { name: 'Musica', exact: true }).check()
  await captain.click('#match-settings-form .primary')
  await captain.locator('dialog[open]').waitFor({ state: 'hidden' })
  await captain.click('[data-action=match-settings]')
  assert.ok(await trivia.getByRole('checkbox', { name: 'Medio', exact: true }).isChecked())
  assert.ok(await trivia.getByRole('checkbox', { name: 'Musica', exact: true }).isChecked())
  assert.ok(!(await trivia.getByRole('checkbox', { name: 'Facile', exact: true }).isChecked()))
  await captain.selectOption('#round-game-1', 'botta_risposta')
  const selectedRules = captain.locator('.round-settings').nth(1).locator('.round-game-rules')
  await selectedRules.locator('summary').click()
  await selectedRules.getByText(/Completa la frase sul telefono/).waitFor()
  await captain.locator('.round-settings').nth(1).getByText('Tempi delle fasi').click()
  await captain.locator('input[name=time-1-writeTimeSec]').fill('43')
  const others = await Promise.all(['Ali', 'Luca', 'Bea'].map(joinPhone))
  const phones = [captain, ...others]
  assert.equal(await captain.inputValue('input[name=time-1-writeTimeSec]'), '43')
  await captain.screenshot({ path: join(folder, 'impostazioni.png') })
  await captain.click('#match-settings-form .primary')
  await host.getByText('2 round in programma').waitFor()
  await others[0].getByText('2 round in programma').waitFor()
  assert.equal(await others[0].locator('[data-action=match-settings]').count(), 0)
  await captain.click('[data-action=match-settings]')
  assert.equal(await captain.inputValue('#transition-sec'), '2')
  await captain.selectOption('#round-count', '1')
  await captain.locator('.round-settings').getByText('Tempi delle fasi').click()
  await captain.locator('input[name=time-0-answerTimeSec]').fill('14')
  await captain.click('#match-settings-form .primary')
  await host.getByText('14 s a domanda').waitFor()
  await host.waitForSelector('.person:nth-child(4)')
  await host.screenshot({ path: join(folder, 'ready.png') })
  await captain.waitForSelector('.match-lobby.saved', { state: 'detached' })
  await captain.screenshot({ path: join(folder, 'waiting.png') })
  await phones[0].click('.reactions button')
  await host.waitForSelector('#effects span')
  await others[0].getByRole('button', { name: 'Regole', exact: true }).click()
  await captain.click('[data-action=start]')
  await others[0].locator('dialog[open]').waitFor({ state: 'hidden' })
  await captain.waitForSelector('.intro')
  await captain.screenshot({ path: join(folder, 'intro.png') })
  await readyRound(phones)
  for (let i = 1; i <= 6; i++) {
    await host.getByText(new RegExp('· ' + i + ' / 6')).waitFor()
    if (i === 1) {
      await host.screenshot({ path: join(folder, 'quiz.png') })
      await captain.screenshot({ path: join(folder, 'answer.png') })
      const options = captain.locator('[data-action=select-answer]')
      const submit = captain.locator('[data-action=confirm-answer]')
      assert.ok(await submit.isDisabled())
      await options.nth(0).click()
      await captain.waitForSelector('.option[data-value="0"][aria-pressed=true]:enabled')
      await options.nth(1).click()
      await captain.waitForSelector('.option[data-value="1"][aria-pressed=true]:enabled')
      assert.equal(await options.nth(0).getAttribute('aria-pressed'), 'false')
      await host.getByText('0 / 4 risposte ricevute').waitFor()
      await captain.click('[data-action=pause]')
      await others[0].waitForSelector('.interlude.paused')
      assert.equal(await others[0].locator('[data-action=unpause]').count(), 0)
      await others[0].click('[data-action=rules]')
      await others[0].locator('.rules-dialog').getByText('14 s', { exact: true }).waitFor()
      await captain.reload()
      await captain.waitForSelector('.interlude.paused')
      await host.click('[data-action=unpause]')
      await others[0].locator('.rules-status').getByText(/Il tempo continua/).waitFor()
      await others[0].click('[data-action=close]')
      await captain.waitForSelector('.option[data-value="1"][aria-pressed=true]:enabled')
      await submit.click()
      await captain.waitForSelector('.option[data-value="1"].selected:disabled')
      await captain.screenshot({ path: join(folder, 'sent.png') })
    }
    const names = ['Ali', 'Gio', 'Ali', 'Gio']
    await Promise.all(
      phones.map(async (phone, k) => {
        if (i === 1 && k === 0) return
        if (i % 2 === 0) {
          assert.equal(await phone.locator('.self').isDisabled(), true)
          await phone.getByRole('button', { name: names[k], exact: true }).click()
        } else await phone.click('.option')
        await phone.click('[data-action=confirm-answer]')
      }),
    )
    await host.waitForSelector('.winner')
    if (i % 2 === 0) assert.equal(await host.locator('.winner').count(), 2)
    if (i === 1) {
      await host.locator('.interlude').getByText('Sondaggio', { exact: true }).waitFor()
      await captain.locator('main[inert]').waitFor({ state: 'attached' })
    }
  }
  await host.waitForSelector('.ranking')
  await host.waitForSelector('.podium')
  await host.screenshot({ path: join(folder, 'podium.png') })
  await captain.click('[data-action=replay]')
  await host.waitForSelector('.person:nth-child(4)')
  assert.equal(await captain.locator('[data-action=start]').isEnabled(), true)
  // Closing a live match must preserve the lobby and never require new QR scans.
  await captain.click('[data-action=start]')
  await captain.waitForSelector('.intro')
  assert.equal(await others[0].locator('[data-action=end-match]').count(), 0)
  await captain.click('[data-action=end-match]')
  await captain.getByRole('button', { name: 'Annulla', exact: true }).click()
  await readyRound(phones)
  await captain.waitForSelector('.option')
  await captain.click('[data-action=end-match]')
  await others[0].locator('.option').first().click()
  await others[0].click('[data-action=confirm-answer]')
  await host.getByText('1 / 4 risposte ricevute').waitFor()
  await captain.screenshot({ path: join(folder, 'chiudi.png') })
  await captain.getByRole('button', { name: 'Chiudi e torna in lobby' }).click()
  await Promise.all(phones.map((p) => p.waitForSelector('.waiting')))
  await host.getByText('14 s a domanda').waitFor()
  await captain.click('[data-action=start]')
  await host.waitForSelector('.intro')
  await host.click('[data-action=end-match]')
  await host.click('[data-action=confirm-end]')
  await captain.waitForSelector('.waiting')
  assert.equal(await captain.locator('[data-action=start]').isEnabled(), true)
  await captain.click('[data-action=start]')
  await host.waitForSelector('.intro')
  await host.reload()
  await host.getByText('Partita interrotta').waitFor()
  await host.click('[data-action=unpause]')
  await captain.waitForSelector('.intro')
  const lost = others.pop()!
  await lost.close()
  await host.getByText('In attesa di Bea').waitFor()
  assert.ok(await captain.locator('[data-action=unpause]').isDisabled())
  assert.equal(await others[0].locator('[data-action=kick]').count(), 0)
  captain.once('dialog', popup => popup.accept())
  await captain.getByRole('button', { name: 'Rimuovi Bea' }).click()
  await host.getByText('Tutti collegati.').waitFor()
  await host.getByRole('button', { name: 'Nuova partita' }).click()
  await host.click('[data-action=confirm-end]')
  await captain.waitForSelector('.waiting')
  assert.equal(await captain.locator('.person').count(), 3)
  await captain.click('[data-action=leave]')
  await captain.waitForSelector('#name')
  await captain.fill('#name', 'Ali')
  await captain.click('#join-form .primary')
  await captain.getByText('Nome già preso. Scegline un altro.').waitFor()
  assert.equal(await captain.inputValue('#name'), 'Ali')
  assert.ok(await Promise.any(others.map(async (phone) => {
    const start = phone.locator('[data-action=start]')
    await start.waitFor({ timeout: 1000 })
    return start.isDisabled()
  })))
  await Promise.all(others.map((phone) => phone.click('[data-action=leave]')))
  await host.waitForSelector('.lobby .empty')
  host.on('dialog', (popup) => popup.accept())
  await host.click('[data-action=settings]')
  await host.click('[data-action=reset]')
  await host.getByText('20 s a domanda').waitFor()
  assert.deepEqual(errors, [])
  console.log('OK · lobby, reazione, 6 domande, rientro, parità, podio, rivincita, reset e uscita')
  await playPublicPanicoTotale(browser)
} finally {
  await browser.close()
  server.close()
}
