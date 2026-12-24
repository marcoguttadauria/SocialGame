import { chromium, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import decks from '../codenames.json' with { type: 'json' }
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { readyRound, startMatch } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'codenames-'))
const config = join(folder, 'config.json')
const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['trivia']
writeFileSync(config, JSON.stringify(cfg))
const server = await serve(0, config)
const browser = await chromium.launch()
try {
  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await host.goto(server.hostUrl)
  const phones: Page[] = []
  async function add(name: string) {
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true })
    page.setDefaultTimeout(5000)
    await page.goto(server.joinUrl)
    await page.fill('#name', name)
    await page.click('form .primary')
    await page.waitForSelector('.waiting')
    phones.push(page)
    return page
  }
  async function find(selector: string) {
    return Promise.any(
      phones.map(async (p) => {
        await p.waitForSelector(selector)
        return p
      }),
    )
  }
  const captain = await add('Anna')
  await captain.click('[data-action=match-settings]')
  assert.ok(await captain.locator('#round-game-0 option[value=codenames]').isDisabled())
  await add('Luca')
  await captain.selectOption('#round-game-0', 'codenames')
  assert.equal(await captain.locator('[name=code-pack-0] option').count(), 13)
  assert.ok(await captain.locator('#reveal-sec').isHidden())
  await captain.selectOption('[name=code-pack-0]', 'original')
  await captain.selectOption('#round-count', '2')
  await captain.selectOption('#round-game-1', 'codenames')
  await captain.selectOption('[name=code-pack-1]', 'potter')
  await captain.click('.match-settings-actions .primary')
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  await add('Dario')
  await add('Sara')
  await startMatch(phones)
  await captain.click('[data-value=master]')
  await captain.waitForSelector('[data-value=master]', { state: 'hidden' })
  const other = await find('[data-value=master]')
  await other.click('[data-value=master]')
  const master = await find('#code-clue')
  const assassin = await master
    .locator('.code-tile')
    .evaluateAll((nodes) => nodes.findIndex((n) => n.classList.contains('code-assassin')))
  assert.ok(assassin >= 0)
  for (const p of [host, ...phones]) {
    await p.locator('.code-tile').first().waitFor()
    assert.equal(await p.locator('.code-tile').count(), 25)
    assert.equal(await p.locator('.code-assassin').count(), Number(p === captain || p === other))
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const names = async (p: Page) =>
    (await p.locator('.code-tile span').allTextContents()).map((w) => w.toUpperCase())
  const italian = await names(host)
  const cards = italian.map((word) => decks.original.find((c) => c.it === word)!)
  assert.equal(await master.locator('#code-language option').count(), 7)
  assert.deepEqual(await names(master), italian)
  await master.selectOption('#code-language', 'en')
  assert.deepEqual(
    await names(master),
    cards.map((c) => c.en),
  )
  assert.deepEqual(await names(host), italian)
  await master.screenshot({ path: join(folder, 'clue.png'), fullPage: true })
  await master.fill('#code-clue input', 'Magia')
  await master.selectOption('#code-clue select', '2')
  await master.selectOption('#code-language', 'fr')
  assert.equal(await master.inputValue('#code-clue input'), 'Magia')
  await master.click('#code-clue button')
  const agent = await find('.code-tile:enabled')
  await agent.locator('.code-tile').nth(assassin).click()
  await agent.locator('[data-action=confirm-answer]:enabled').waitFor()
  assert.equal(await agent.locator('.code-tile[aria-pressed=true]').count(), 1)
  assert.equal(await host.locator('.code-tile[aria-pressed=true]').count(), 0)
  for (const lang of ['es', 'de', 'ru', 'zh'] as const) {
    await agent.selectOption('#code-language', lang)
    assert.deepEqual(
      await names(agent),
      cards.map((c) => c[lang]),
    )
    assert.ok((await agent.textContent('[data-action=confirm-answer]'))!.includes(cards[assassin][lang]))
    assert.equal(await agent.locator('.code-tile[aria-pressed=true]').count(), 1)
    assert.equal(await agent.locator('.code-assassin').count(), 0)
  }
  assert.equal(await master.inputValue('#code-language'), 'fr')
  assert.deepEqual(await names(host), italian)
  await agent.screenshot({ path: join(folder, 'phone.png'), fullPage: true })
  await host.screenshot({ path: join(folder, 'host.png'), fullPage: true })
  await agent.click('[data-action=confirm-answer]')
  await host.locator('.code-assassin.uncovered').waitFor()
  await agent.locator('.code-assassin.uncovered').waitFor()
  assert.equal(await agent.inputValue('#code-language'), 'zh')
  assert.ok((await agent.textContent('.code-last'))!.includes(cards[assassin].zh))
  assert.ok((await host.textContent('.code-last'))!.includes(cards[assassin].it))
  await captain.click('[data-action=continue-result]')
  await captain.click('[data-action=continue-result]')
  await readyRound(phones)
  await agent.locator('#code-language').waitFor()
  assert.equal(await agent.locator('#code-language option').count(), 2)
  assert.equal(await agent.inputValue('#code-language'), 'it')
  await captain.click('[data-value=master]')
  await captain.waitForSelector('[data-value=master]', { state: 'hidden' })
  await (await find('[data-value=master]')).click('[data-value=master]')
  const second = await find('#code-clue')
  await second.selectOption('#code-language', 'en')
  assert.ok((await names(second)).every((word) => decks.potter.some((card) => card.en === word)))
  const target = await second
    .locator('.code-tile')
    .evaluateAll((nodes) => nodes.findIndex((n) => n.classList.contains('code-assassin')))
  await second.fill('#code-clue input', 'Arcobaleno')
  await second.click('#code-clue button')
  const lastAgent = await find('.code-tile:enabled')
  await lastAgent.locator('.code-tile').nth(target).click()
  await lastAgent.click('[data-action=confirm-answer]')
  await captain.click('[data-action=continue-result]')
  await captain.click('[data-action=continue-result]')
  await captain.waitForSelector('[data-action=replay]')
  console.log('Codenames · schermate in', folder)
} finally {
  await browser.close()
  server.close()
}
