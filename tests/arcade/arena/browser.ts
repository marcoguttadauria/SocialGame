import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const result = await build({
  entryPoints: ['tests/arcade/arena/browser-entry.ts'],
  bundle: true,
  write: false,
  outdir: 'dist',
  target: ['safari16', 'chrome110'],
})
const content = (extension: string) =>
  result.outputFiles.find((file) => file.path.endsWith(extension))!.text
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.setContent(
    '<meta name="viewport" content="width=device-width, initial-scale=1"><main></main>',
  )
  await page.addStyleTag({ content: content('.css') })
  await page.addScriptTag({ content: content('.js') })
  const pad = page.getByRole('button', { name: /joystick/ })
  const events = () => page.evaluate(() => window.arenaProbe.sent)
  const box = (await pad.boundingBox())!
  const y = box.y + box.height / 2
  assert.ok(box.width >= 48 && box.height >= 48)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width * 0.9, y }],
  })
  const first = (await events())[0]
  assert.ok(first.action.x >= 75)
  await page.clock.runFor(30)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: box.x + box.width * 0.1, y }],
  })
  await page.clock.runFor(20)
  assert.equal((await events()).length, 1)
  assert.equal(
    await pad
      .locator('span')
      .evaluate((node) => (node as HTMLElement).style.getPropertyValue('--arena-y')),
    '0',
  )
  assert.ok(
    Number(
      await pad
        .locator('span')
        .evaluate((node) => (node as HTMLElement).style.getPropertyValue('--arena-x')),
    ) < 0,
  )
  await page.clock.runFor(220)
  const held = await events()
  assert.ok(held.length >= 3)
  assert.ok(held[1].action.x <= -75)
  for (let i = 1; i < held.length; i++) {
    const gap = held[i].at - held[i - 1].at
    assert.ok(gap >= 100 && gap <= 200)
  }
  const releaseAt = await page.evaluate(() => performance.now())
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const released = await events()
  assert.deepEqual(released.at(-1)?.action, { type: 'move', x: 0, y: 0 })
  assert.equal(released.at(-1)?.at, releaseAt)
  assert.ok(released.at(-1)!.at - held.at(-1)!.at < 100)
  await page.clock.runFor(500)
  assert.deepEqual(await events(), released)

  await pad.focus()
  await page.keyboard.down('ArrowUp')
  assert.deepEqual((await events()).at(-1)?.action, { type: 'move', x: 0, y: -100 })
  await page.evaluate(() => window.arenaProbe.active(false))
  assert.ok(await pad.isDisabled())
  assert.deepEqual((await events()).at(-1)?.action, { type: 'move', x: 0, y: 0 })
  const paused = await events()
  await page.evaluate(() => window.arenaProbe.active(true))
  await page.clock.runFor(500)
  await page.keyboard.up('ArrowUp')
  assert.deepEqual(await events(), paused)

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width * 0.9, y }],
  })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  assert.deepEqual((await events()).at(-1)?.action, { type: 'move', x: 0, y: 0 })
  await page.clock.runFor(500)
  await pad.focus()
  await page.keyboard.down('ArrowLeft')
  assert.equal((await events()).at(-1)?.action.x, -100)
  await page.evaluate(() => window.arenaProbe.cancel())
  assert.deepEqual((await events()).at(-1)?.action, { type: 'move', x: 0, y: 0 })
  await page.keyboard.up('ArrowLeft')
  await page.clock.runFor(100)
  await page.keyboard.down('ArrowRight')
  assert.equal((await events()).at(-1)?.action.x, 100)
  await page.clock.resume()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForFunction(() => window.arenaProbe.sent.at(-1)?.action.x === 0)
  await page.keyboard.up('ArrowRight')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.evaluate(() => window.arenaProbe.dispose())
  const disposed = await events()
  await page.clock.runFor(500)
  assert.equal(await pad.count(), 0)
  assert.deepEqual(await events(), disposed)
  console.log('A Chromium · touch, tastiera, 10 Hz, zero al rilascio, pausa, pointercancel e rotazione.')
} finally {
  await browser.close()
}
