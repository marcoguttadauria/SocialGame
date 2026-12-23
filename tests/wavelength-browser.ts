import { chromium, type Page } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import defaults from '../config.default.json' with { type: 'json' }
import { serve } from '../src/server.ts'
import { startMatch } from './helpers.ts'

const folder = mkdtempSync(join(tmpdir(), 'wave-'))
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
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, hasTouch: true })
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
  const option = captain.locator('#round-game-0 option[value=wavelength]')
  assert.ok(await option.isDisabled())
  await add('Luca')
  await captain.selectOption('#round-game-0', 'wavelength')
  await captain.selectOption('[name=wave-pack-0]', 'advanced')
  await captain.click('.match-settings-actions .primary')
  await captain.waitForSelector('#match-settings-form', { state: 'hidden' })
  await captain.locator('[data-action=start]:enabled').waitFor()
  await add('Dario')
  await add('Sara')
  await startMatch(phones)
  const psychic = await find('.wave-face')
  assert.equal(await psychic.locator('.wave-face').count(), 2)
  await psychic.locator('.wave-face').last().click()
  await psychic.locator('.wave-dial text').first().waitFor()
  for (const p of [host, ...phones]) {
    assert.equal(await p.locator('.wave-dial text').count(), p === psychic ? 5 : 0)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await psychic
    .locator('.wave-open')
    .evaluate((el) => Promise.all(el.getAnimations().map((anim) => anim.finished)))
  await psychic.screenshot({ path: join(folder, 'clue.png'), fullPage: true })
  await psychic.click('[data-value=clue]')
  const guesser = await find('[data-value=lock]')
  const slider = guesser.getByRole('slider')
  const box = (await slider.boundingBox())!
  await guesser.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height * 0.5)
  await host.waitForFunction(() =>
    document.querySelector('.wave-needle')?.getAttribute('transform')?.startsWith('rotate(-'),
  )
  await guesser.screenshot({ path: join(folder, 'phone.png'), fullPage: true })
  await guesser.click('[data-wave-step="1"]')
  await guesser.click('[data-value=lock]')
  const opponent = await find('.wave-sides')
  assert.ok(opponent !== psychic && opponent !== guesser)
  await opponent.click('[data-value=left]')
  await host.locator('.wave-dial text').first().waitFor({ state: 'attached' })
  await host
    .locator('.wave-open')
    .evaluate((el) => Promise.all(el.getAnimations().map((anim) => anim.finished)))
  await host.screenshot({ path: join(folder, 'host.png'), fullPage: true })
  assert.equal(await host.locator('.wave-dial text').count(), 5)
  console.log('Wavelength · schermate in', folder)
} finally {
  await browser.close()
  server.close()
}
