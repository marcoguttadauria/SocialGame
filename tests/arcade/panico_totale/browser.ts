import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium, type Browser } from 'playwright'
import defaults from '../../../config.default.json' with { type: 'json' }
import { definition } from '../../../src/arcade/panico_totale/index.ts'
import { serve } from '../../../src/server.ts'
import { fixedRandomness } from '../core/harness.ts'
import { send, startedAt, startRoom } from './harness.ts'

const target = ['safari16', 'chrome110']

function renderViews(draw: number, ms = 0, roundId = `browser-${draw}`) {
  const room = startRoom([draw])
  room.tick(startedAt + ms)
  const phone = room.view(room.members[0].id).question!.arcade!
  const screen = room.view().question!.arcade!
  return { phone: { ...phone, roundId, elapsedMs: ms }, screen: { ...screen, roundId, elapsedMs: ms } }
}

async function controllerChecks(browser: Browser) {
  const bundle = await build({
    entryPoints: ['tests/arcade/panico_totale/browser-entry.ts'],
    outdir: 'dist',
    bundle: true,
    write: false,
    target,
  })
  const content = (ext: string) => bundle.outputFiles.find((file) => file.path.endsWith(ext))!.text
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1000))
  await page.setContent(
    '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}.arcade-screen{position:absolute;left:0;top:660px;width:100%}</style><main><div class="arcade-screen"></div><div class="arcade-controller"></div></main>',
  )
  await page.addStyleTag({ content: content('.css') })
  await page.addScriptTag({ content: content('.js') })
  const pad = page.locator('.panic-pad')
  const artwork = pad.locator('canvas')
  const screen = page.locator('.panic-screen')
  const phone = page.locator('.panic-phone')
  const input = () => page.evaluate(() => window.panicProbe.entries)
  const actions = async () => (await input()).map(({ action }) => action)
  const reset = () => page.evaluate(() => void (window.panicProbe.entries.length = 0))
  const show = (views: ReturnType<typeof renderViews>, active = true) =>
    page.evaluate(({ json, active }) => window.panicProbe.show(JSON.parse(json), active), {
      json: JSON.stringify(views),
      active,
    })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  const cdp = await page.context().newCDPSession(page)
  async function touch(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 500, y = 500) {
    const rect = (await pad.boundingBox())!
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd' || type === 'touchCancel'
          ? []
          : [{ x: rect.x + (rect.width * x) / 1000, y: rect.y + (rect.height * y) / 1000 }],
    })
  }

  // The saved fixture is the first frame mounted by the test entry point.
  await screen
    .getAttribute('aria-label')
    .then((label) => assert.equal(label, 'Acchiappa · Prova 1 di 10'))
  assert.equal(
    await phone.getByRole('button', { name: 'Sinistra' }).getAttribute('aria-pressed'),
    'true',
  )
  assert.match((await phone.getByRole('status').textContent())!, /Uovo in arrivo: Sinistra/)
  assert.ok(await fits())
  assert.ok((await phone.getByRole('button', { name: 'Centro' }).boundingBox())!.height >= 48)
  await phone.getByRole('button', { name: 'Centro' }).press('Space')
  assert.deepEqual(await actions(), [{ type: 'select', lane: 1 }])

  await show(renderViews(3))
  await phone.getByRole('button', { name: 'cerchio rosso' }).press('Enter')
  assert.deepEqual((await actions()).at(-1), { type: 'tap', target: 0 })
  await show(renderViews(8, 2400))
  assert.equal(await phone.getByRole('status').textContent(), 'Salta ora')
  await phone.getByRole('button', { name: 'Salta' }).press('Enter')
  assert.deepEqual((await actions()).at(-1), { type: 'tap' })
  await show(renderViews(9))
  await phone.getByRole('button', { name: 'Gonfia' }).press('Enter')
  assert.deepEqual((await actions()).at(-1), { type: 'tap' })

  await reset()
  await show(renderViews(1, 2000))
  await touch('touchStart', 400, 500)
  await touch('touchCancel')
  assert.deepEqual(await actions(), [])
  await touch('touchStart', 400, 500)
  await touch('touchEnd')
  const tap = (await actions())[0]
  assert.equal(tap.type, 'tap')
  assert.ok(Math.abs(Number(tap.x) - 400) <= 5 && Math.abs(Number(tap.y) - 500) <= 5)

  await reset()
  await show(renderViews(2))
  await touch('touchStart', 500, 300)
  await touch('touchMove', 500, 800)
  await page.clock.runFor(345)
  await touch('touchCancel')
  let samples = await input()
  assert.deepEqual(
    samples.map(({ action }) => action.type),
    ['down', 'move', 'move', 'move', 'cancel'],
  )
  for (let i = 1; i < samples.length - 1; i++) {
    assert.ok(samples[i].at - samples[i - 1].at >= 100)
    assert.ok(Number(samples[i].action.y) - Number(samples[i - 1].action.y) <= 200)
  }
  const cancelled = startRoom([2])
  const [player] = cancelled.members
  for (const [i, { action, at }] of samples.entries())
    assert.equal(send(cancelled, player.id, at - samples[0].at, i + 1, action), true)
  assert.equal(cancelled.view(player.id).question!.arcade!.personal?.data.strips, 0)
  await touch('touchStart', 500, 300)
  await touch('touchMove', 500, 800)
  await page.clock.runFor(345)
  await touch('touchEnd')
  for (const [i, { action, at }] of (await input()).entries()) {
    if (i < samples.length) continue
    assert.equal(send(cancelled, player.id, at - samples[0].at, i + 1, action), true)
  }
  assert.equal(cancelled.view(player.id).question!.arcade!.personal?.data.strips, 1)

  await reset()
  await show(renderViews(4))
  for (const direction of ['Destra →', '← Sinistra', 'Destra →', '← Sinistra']) {
    await phone.getByRole('button', { name: direction }).press('Enter')
    await page.clock.runFor(480)
  }
  samples = await input()
  assert.equal(samples.length, 24)
  const waived = startRoom([4])
  for (const [i, { action, at }] of samples.entries()) {
    const accepted = send(waived, waived.members[0].id, at - samples[0].at, i + 1, action)
    assert.equal(accepted, i < samples.length - 1)
  }
  assert.equal(waived.view(waived.members[0].id).question!.arcade!.personal?.data.outcome, 'success')

  await reset()
  await show(renderViews(7))
  await phone.getByRole('button', { name: /Tira verso/ }).press('Enter')
  await page.clock.runFor(350)
  assert.deepEqual(
    (await actions()).map(({ type }) => type),
    ['down', 'move', 'move', 'move', 'up'],
  )
  await show(renderViews(5))
  await reset()
  await phone.getByRole('button', { name: 'Inizia tenuta' }).press('Enter')
  await page.clock.runFor(3000)
  assert.equal(await phone.getByRole('status').textContent(), 'Lascia ora')
  await phone.getByRole('button', { name: 'Rilascia' }).press('Enter')
  assert.deepEqual(await actions(), [{ type: 'down' }, { type: 'up' }])

  // A held touch crossing a stage boundary cannot turn into a new pointerdown.
  await reset()
  await touch('touchStart')
  await show(renderViews(5, 6600))
  await touch('touchMove', 515, 520)
  await touch('touchEnd')
  assert.deepEqual(await actions(), [{ type: 'down' }])
  await touch('touchStart')
  await touch('touchEnd')
  assert.deepEqual(await actions(), [{ type: 'down' }, { type: 'down' }])

  await reset()
  await show(renderViews(5, 0, 'cancel-hold'))
  await touch('touchStart')
  await page.evaluate(() => window.panicProbe.cancel())
  await touch('touchEnd')
  assert.deepEqual(await actions(), [{ type: 'down' }, { type: 'cancel' }])

  await reset()
  const paused = renderViews(5, 0, 'pause-hold')
  await show(paused)
  await touch('touchStart')
  await show(paused, false)
  await show(paused)
  await touch('touchEnd')
  assert.deepEqual(await actions(), [{ type: 'down' }])

  await reset()
  await show(renderViews(2, 0, 'rotation'))
  await touch('touchStart', 500, 300)
  await touch('touchMove', 500, 750)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.clock.runFor(250)
  assert.deepEqual(await actions(), [{ type: 'down', x: 500, y: 300 }, { type: 'cancel' }])
  await touch('touchEnd')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await fits())

  await show(renderViews(0, 0, 'motion'))
  const artworkImage = () => artwork.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  const animated = await artworkImage()
  await page.clock.runFor(200)
  assert.notEqual(await artworkImage(), animated)
  await show(renderViews(0, 6000, 'motion'))
  assert.equal(
    await phone
      .getByRole('heading', { name: 'Pausa tra le prove' })
      .evaluate((node) => getComputedStyle(node).animationName),
    'panic-break-in',
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches))
  assert.equal(
    await phone
      .getByRole('heading', { name: 'Pausa tra le prove' })
      .evaluate((node) => getComputedStyle(node).animationName),
    'none',
  )
  await show(renderViews(0, 0, 'reduced-motion'))
  await page.clock.runFor(100)
  const still = await artworkImage()
  await page.clock.runFor(200)
  assert.equal(await artworkImage(), still)
  await show(renderViews(1, 0, 'essential-motion'))
  const track = await artworkImage()
  await page.clock.runFor(400)
  assert.notEqual(await artworkImage(), track)

  await reset()
  await show(renderViews(7, 0, 'dispose'))
  await phone.getByRole('button', { name: /Tira verso/ }).press('Enter')
  await page.evaluate(() => window.panicProbe.dispose())
  await page.clock.runFor(800)
  assert.deepEqual(await actions(), [{ type: 'down', x: 500, y: 300 }])
  assert.equal(await phone.count(), 0)
  assert.deepEqual(errors, [])
  await page.close()
}

async function appChecks(browser: Browser) {
  const dir = await mkdtemp(join(tmpdir(), 'arcade-g03-browser-'))
  let server: Awaited<ReturnType<typeof serve>> | undefined
  try {
    const config = join(dir, 'config.json')
    await writeFile(config, JSON.stringify(defaults))
    await build({
      entryPoints: ['web/app.ts'],
      outdir: dir,
      entryNames: 'app',
      bundle: true,
      target,
      loader: { '.woff2': 'file', '.mp4': 'dataurl' },
    })
    let now = Date.now()
    server = await serve(0, config, undefined, {
      assetsDir: dir,
      now: () => now,
      randomness: fixedRandomness([6, ...Array(24).fill(0)]),
    })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(5000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      window.panicOscillators = 0
      localStorage.setItem('muted', 'false')
      const createOscillator = AudioContext.prototype.createOscillator
      AudioContext.prototype.createOscillator = function () {
        window.panicOscillators!++
        return createOscillator.call(this)
      }
    })
    await page.goto(server.hostUrl)
    await page.getByText('Apri modalità test').click()
    await page.selectOption('#test-game', definition.key)
    await page.getByText('Avvia gioco scelto').click()
    await page.getByText('Avanza fase').click()
    const screen = page.locator('.panic-screen')
    const phone = page.locator('.panic-phone')
    await page.getByRole('img', { name: 'Acchiappa · Prova 1 di 10' }).waitFor()
    assert.deepEqual(
      await screen.evaluate((node: HTMLCanvasElement) => [node.width, node.height]),
      [1280, 720],
    )
    await page.waitForFunction(() => window.panicOscillators === 1)
    await page.getByRole('button', { name: 'Regole', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByText(/Ogni prova riuscita vale 30 punti/)
      .waitFor()
    await page.keyboard.press('Escape')
    const left = phone.getByRole('button', { name: 'Sinistra' })
    await left.evaluate((node) => node.setAttribute('data-same-node', 'true'))
    await screen.evaluate((node) => node.setAttribute('data-same-node', 'true'))
    now += 600
    await phone.getByText(/Uovo in arrivo/).waitFor()
    await page.waitForFunction(() => window.panicOscillators === 2)
    await left.click()
    await page.waitForFunction(
      () => document.querySelector('.panic-actions button')?.getAttribute('aria-pressed') === 'true',
    )
    assert.equal(await left.getAttribute('data-same-node'), 'true')
    assert.equal(await screen.getAttribute('data-same-node'), 'true')
    await page.locator('button[data-action="sound"]').click()
    now += 1500
    await phone.getByText(/1 \/ 2 uova/).waitFor()
    // Let the shared 100 ms audio clock inspect the new cue while muted.
    await page.waitForTimeout(220)
    assert.equal(await page.evaluate(() => window.panicOscillators), 2)
    assert.equal(await screen.getAttribute('data-same-node'), 'true')
    assert.equal(
      await page
        .locator('.arcade-screen > [role="status"]')
        .textContent()
        .then((text) => text?.includes('Test 1:')),
      false,
    )
    now += 3900
    await page.getByRole('img', { name: 'Esiti della prova · Prova 1 di 10' }).waitFor()
    assert.match(
      (await page.locator('.arcade-screen > [role="status"]').textContent())!,
      /Test 1: riuscita/,
    )
    await page.getByText('Esci dal test').click()
    await page.getByText('Apri modalità test').waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  } finally {
    server?.close()
    await rm(dir, { recursive: true, force: true })
  }
}

const browser = await chromium.launch()
try {
  await controllerChecks(browser)
  console.log('G03 Chromium · touch, tastiera, campioni, annullamento, rotazione e movimento ridotto.')
  await appChecks(browser)
  console.log('G03 Chromium e LAN · viste F0, audio con mute, guida, stacco e nodi stabili.')
} finally {
  await browser.close()
}
