import { chromium, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { startMatch } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'deception-'))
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
  assert.ok(await captain.locator('#round-game-0 option[value=deception]').isDisabled())
  await add('Luca')
  await add('Sara')
  await add('Marco')
  await captain.selectOption('#round-game-0', 'deception')
  await captain.selectOption('[name=dec-cards-0]', '3')
  await captain.click('.match-settings-actions .primary')
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  await startMatch(phones)
  for (const p of phones) await p.click('.dec-secret summary')
  const killer = await find('form[data-case=crime]')
  const index = phones.indexOf(killer)
  const name = ['Anna', 'Luca', 'Sara', 'Marco'][index]
  const choose = async (page: Page, selector: string) => {
    const form = page.locator(selector)
    for (const field of ['tool', 'clue'])
      await form
        .locator('input[name=' + field + ']')
        .first()
        .check()
    await form.locator('button').click()
  }
  await choose(killer, 'form[data-case=crime]')
  const doctor = await find('[data-value="location:0"]')
  await doctor.click('[data-value="location:0"]')
  for (let i = 0; i < 6; i++) await doctor.click('[data-value="mark:' + i + ':0"]')
  await doctor.waitForSelector('[data-value=present]')
  for (const p of [host, ...phones]) {
    await p.locator('.dec-tile .dec-mark').nth(5).waitFor()
    assert.equal(await p.locator('.dec-hand').count(), 3)
    assert.equal(await p.locator('.dec-hand .dec-tool').count(), 9)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.equal(await host.locator('.dec-secret,.dec-solution').count(), 0)
  await host.screenshot({ path: join(folder, 'table.png'), fullPage: true })
  const agent = phones.find((p) => p !== killer && p !== doctor)!
  await agent.screenshot({ path: join(folder, 'phone.png'), fullPage: true })
  const selection = agent.locator('form[data-suspect="' + name + '"] input[name=tool]').first()
  await selection.check()
  await doctor.click('[data-value=present]')
  await agent.locator('.game-header .timer').waitFor()
  assert.ok(await selection.isChecked())
  await choose(agent, 'form[data-suspect="' + name + '"]')
  await host.waitForSelector('.dec-solution')
  assert.match(await host.locator('.dec-solution').innerText(), new RegExp(name))
  await captain.click('[data-action=continue-result]')
  await captain.click('[data-action=continue-result]')
  await captain.waitForSelector('[data-action=replay]')
  await captain.click('[data-action=replay]')
  for (let i = 4; i < 14; i++) await add('Agente ' + i)
  await captain.click('[data-action=match-settings]')
  assert.ok(await captain.locator('.match-settings-actions .primary').isDisabled())
  await captain.selectOption('[name=dec-pack-0]', 'all')
  await captain.selectOption('[name=dec-roles-0]', 'accomplice')
  assert.ok(await captain.locator('[name=dec-guard-0]').isDisabled())
  await captain.selectOption('[name=dec-roles-0]', 'both')
  for (const name of ['guard', 'technician', 'insider']) await captain.check('[name=dec-' + name + '-0]')
  await captain.selectOption('[name=dec-cards-0]', '5')
  await captain.click('.match-settings-actions .primary')
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  await startMatch(phones)
  await Promise.all(phones.map((p) => p.click('.dec-secret summary')))
  const murderer = await find('form[data-case=crime]')
  const murdererName = (await murderer.locator('form[data-case=crime]').getAttribute('data-suspect'))!
  await choose(murderer, 'form[data-case=crime]')
  const examiner = await find('[data-value="location:0"]')
  await examiner.click('[data-value="location:0"]')
  for (let i = 0; i < 6; i++) await examiner.click('[data-value="mark:' + i + ':1"]')
  await host.locator('.dec-mark').nth(5).waitFor()
  assert.equal(await host.locator('.dec-hand .dec-tool').count(), 65)
  await host.screenshot({ path: join(folder, 'large.png'), fullPage: true })
  assert.ok(
    await host.locator('.dec-hands').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
  )
  const witness = await find('.dec-secret:has-text("Hai visto")')
  assert.equal(await witness.locator('.dec-solution').count(), 0)
  const witnessName = (
    await witness.locator('.dec-hand > div:first-child strong').filter({ hasText: ' · Tu' }).innerText()
  ).split(' · ')[0]
  const guard = await find('.dec-protected')
  assert.ok((await guard.locator('.dec-protected').innerText()).includes(witnessName))
  assert.equal(await host.locator('.dec-protected').count(), 0)
  await examiner.click('[data-value=present]')
  for (let turn = 0; turn < 13; turn++) {
    const speaker = await find('[data-value=done]')
    await speaker.click('[data-value=done]')
    await speaker.locator('[data-value=done]').waitFor({ state: 'hidden' })
  }
  const tech = await find('form[data-case^="check:"]')
  const analysis = tech.locator('form[data-suspect="' + murdererName + '"]')
  await analysis.locator('input[value="tool:0"]').check()
  await analysis.locator('button').click()
  await tech.locator('.dec-analysis').waitFor()
  assert.match(await tech.locator('.dec-analysis').innerText(), /Fa parte della soluzione/)
  const spy = await find('form[data-case=revoke]')
  assert.equal(await spy.locator('.dec-analysis,.dec-solution').count(), 0)
  const revoke = spy.locator('form[data-case=revoke]')
  await revoke.locator('select').selectOption({ label: murdererName })
  await revoke.locator('button').click()
  await host.getByText(murdererName + ' ha perso il distintivo.').waitFor()
  assert.equal(await host.locator('.dec-analysis,.dec-secret,.dec-solution').count(), 0)
  await choose(witness, 'form[data-suspect="' + murdererName + '"]')
  const identify = murderer.locator('form[data-case=identify]')
  await identify.locator('select').selectOption({ label: witnessName })
  await identify.locator('button').click()
  await host.getByText('L’assassino è libero!', { exact: true }).waitFor()
  await host.locator('.dec-hand').filter({ hasText: 'Testimone' }).waitFor()
  console.log('Deception · schermate in', folder)
} finally {
  await browser.close()
  server.close()
}
