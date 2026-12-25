import { chromium, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { startMatch } from './helpers.ts'

const dir = mkdtempSync(join(tmpdir(), 'parlamento-'))
console.log(dir)
const config = join(dir, 'config.json')
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['trivia']
writeFileSync(config, JSON.stringify(cfg))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const screen = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  screen.setDefaultTimeout(5000)
  await screen.goto(server.hostUrl)
  const phones: Page[] = []
  const names = ['Anna', 'Simone', 'Carlotta', 'Luca', 'Francesco']
  if (process.argv.includes('--ten')) names.push('Andrea', 'Paolo', 'Caterina', 'Eleonora', 'Francesca')
  for (const name of names) {
    const p = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true })
    p.setDefaultTimeout(5000)
    await p.goto(server.joinUrl)
    await p.fill('#name', name)
    await p.click('form .primary')
    await p.waitForSelector('.waiting')
    phones.push(p)
  }
  const captain = phones[0]
  await captain.click('[data-action=match-settings]')
  await captain.selectOption('#round-game-0', 'secret_hitler')
  await captain.click('.match-settings-actions .primary')
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  await startMatch(phones)
  await Promise.all(phones.map((p) => p.click('.sh-secret summary')))
  await captain.screenshot({ path: join(dir, 'ruolo.png'), fullPage: true })
  await Promise.all(phones.map((p) => p.click('[data-value=seen]')))
  const actor = (selector: string) =>
    Promise.any(
      phones.map(async (p) => {
        await p.waitForSelector(selector)
        return p
      }),
    )
  async function choose(p: Page, selector: string) {
    await p.locator(selector).first().click()
    await p.click('[data-action=confirm-answer]')
  }
  const president = await actor('.sh-choice')
  await choose(president, '.sh-choice')
  await Promise.all(phones.slice(0, -1).map((p) => choose(p, '[data-value=yes]')))
  await screen.getByText(names.length - 1 + ' / ' + names.length + ' voti').waitFor()
  assert.equal(await screen.locator('.sh-ballot,.sh-secret,.sh-choice').count(), 0)
  await choose(phones.at(-1)!, '[data-value=no]')
  await president.locator('.sh-secret summary').first().click()
  await president.locator('.sh-hand').waitFor()
  assert.equal(await president.locator('.sh-choice').count(), 3)
  await screen.waitForSelector('.sh-ballot')
  assert.equal(await screen.locator('.sh-yes').count(), names.length - 1)
  assert.equal(await screen.locator('.sh-no').count(), 1)
  await screen.screenshot({ path: join(dir, 'tavolo.png'), fullPage: true })
  await president.screenshot({ path: join(dir, 'leggi.png'), fullPage: true })
  await choose(president, '.sh-choice')
  await president.locator('.sh-hand').waitFor({ state: 'detached' })
  const chancellor = await actor('.sh-secret:has(.sh-hand) summary')
  assert.notEqual(chancellor, president)
  await chancellor.locator('.sh-secret summary').first().click()
  assert.equal(await chancellor.locator('.sh-choice').count(), 2)
  await choose(chancellor, '.sh-choice')
  await screen.waitForSelector('.sh-slot.passed')
  for (const p of [screen, ...phones]) {
    await p.waitForSelector('.sh-slot.passed')
    assert.equal(await p.locator('.sh-hand').count(), 0)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
} finally {
  await browser.close()
  server.close()
}
