import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import defaults from '../config.default.json' with { type: 'json' }
import cards from '../obiezione.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { readyRound } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'obiezione-'))
const config = join(folder, 'config.json')
writeFileSync(config, JSON.stringify(defaults))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const errors: string[] = []
  async function open(phone = false) {
    const p = await browser.newPage(
      phone ? { viewport: { width: 375, height: 812 }, isMobile: true } : {},
    )
    p.setDefaultTimeout(5000)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(phone ? new URL('/play', server.hostUrl).href : server.hostUrl)
    return p
  }
  const screen = await open()
  async function joinPhone(name: string) {
    const p = await open(true)
    await p.fill('#name', name)
    await p.click('#join-form .primary')
    await p.waitForSelector('.waiting')
    return p
  }
  const judge = await joinPhone('Ada')
  const a = await joinPhone('Bea')
  const b = await joinPhone('Ciro')
  await judge.locator('.person').nth(2).waitFor()
  await judge.click('[data-action=match-settings]')
  await judge.selectOption('#round-count', '1')
  await judge.selectOption('#round-game-0', 'obiezione')
  await judge.fill('#transition-sec', '0')
  await judge.fill('#reveal-sec', '1')
  await judge.selectOption('[name=pack-0]', 'uncensored')
  await judge.fill('[name=target-0]', '1')
  await judge.fill('[name=exchanges-0]', '1')
  await judge.fill('[name=helps-0]', '2')
  await judge.getByText('Giudice e squadre', { exact: true }).click()
  for (const [label, role] of [
    ['Ada', 'judge'],
    ['Bea', 'A'],
    ['Ciro', 'B'],
  ])
    await judge.getByLabel(label, { exact: true }).selectOption(role)
  await judge.click('#match-settings-form .primary')
  await judge.click('[data-action=match-settings]')
  assert.equal(await judge.inputValue('[name=pack-0]'), 'uncensored')
  assert.equal(await judge.getByLabel('Ada', { exact: true }).inputValue(), 'judge')
  await judge.click('[data-action=close]')
  await judge.click('[data-action=start]')
  await readyRound([judge, a, b])
  await judge.getByRole('button', { name: 'Attacca B · Difende A' }).click()
  await a.getByRole('button', { name: /Chiedi aiuto/ }).click()
  const claim = await screen.locator('.question h1').innerText()
  const card = cards.uncensored.find((c) => c.claim === claim)
  assert.ok(card, claim)
  await a.getByText(card.defense, { exact: false }).waitFor()
  await b.getByText('Aiuto alla squadra A').waitFor()
  for (const p of [screen, b, judge]) assert.equal(await p.locator('.debate-hints').count(), 0)
  await judge.getByText('Via al dibattito').click()
  await b.getByText('Tocca a voi!').waitFor()
  await screen.getByText('Parla la squadra B').waitFor()
  for (const p of [screen, a, judge]) {
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  }
  assert.equal(await a.locator('.game-badge').innerText(), 'Squadra A · Difesa')
  await judge.getByText('Chiudi intervento').click()
  await a.getByText('Tocca a voi!').waitFor()
  await judge.getByText('Chiudi intervento').click()
  await judge.getByRole('button', { name: 'Squadra B · Attacco' }).click()
  await judge.getByRole('button', { name: 'Assegna la carta' }).click()
  await screen.getByText('La squadra B vince il turno!').waitFor()
  await screen.getByText('Podio finale').waitFor()
  assert.deepEqual(errors, [])
  console.log('Obiezione! completato con tre controller e uno schermo comune.')
} finally {
  await browser.close()
  server.close()
  rmSync(folder, { recursive: true, force: true })
}
