import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, type Page } from 'playwright'
import defaults from '../../../config.default.json' with { type: 'json' }
import { serve } from '../../../src/server.ts'
import { connect } from '../core/wire.ts'
import { commands, loadInteger, quantiles } from './q-scenario.ts'

declare global {
  interface Window {
    qG03?: { frames: number[]; visibleMs: number[]; stop(): void }
  }
}

async function probe(page: Page) {
  await page.evaluate(() => {
    const region = document.querySelector('.panic-phone, .arcade-screen')!
    const frames: number[] = []
    const visibleMs: number[] = []
    let frame = 0
    let gesture: number | undefined
    const feedback = region.querySelector('.panic-feedback')
    const observe = new MutationObserver(() => {
      if (gesture === undefined || !/traversate|Prova riuscita/.test(feedback?.textContent ?? '')) return
      const started = gesture
      gesture = undefined
      requestAnimationFrame(() => visibleMs.push(performance.now() - started))
    })
    if (feedback) observe.observe(feedback, { childList: true, subtree: true, characterData: true })
    const input = (event: Event) => {
      if ((event.target as Element).closest('.panic-actions button')) gesture = performance.now()
    }
    region.addEventListener('pointerdown', input)
    function sample(at: number) {
      frames.push(at)
      frame = requestAnimationFrame(sample)
    }
    frame = requestAnimationFrame(sample)
    window.qG03 = {
      frames,
      visibleMs,
      stop() {
        cancelAnimationFrame(frame)
        observe.disconnect()
        region.removeEventListener('pointerdown', input)
      },
    }
  })
}

async function play(config: string, browser: Awaited<ReturnType<typeof chromium.launch>>, rtt: number) {
  const half = rtt / 2
  const lan = await serve(0, config, undefined, {
    randomness: { uuid: randomUUID, integer: loadInteger, fraction: () => 0.25 },
  })
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 1280, height: 720 } }),
    browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }),
  ])
  const [big, small] = contexts
  const peers: Awaited<ReturnType<typeof connect>>[] = []
  try {
    const [screen, phone] = await Promise.all([big.newPage(), small.newPage()])
    const errors: string[] = []
    for (const page of [screen, phone]) page.on('pageerror', (error) => errors.push(error.message))
    await phone.routeWebSocket('**/ws/play', (route) => {
      const upstream = route.connectToServer()
      route.onMessage((data) => {
        if (JSON.parse(data.toString()).type === 'arcade_input')
          setTimeout(() => upstream.send(data), half)
        else upstream.send(data)
      })
      upstream.onMessage((data) => {
        if (JSON.parse(data.toString()).type === 'arcade_frame') setTimeout(() => route.send(data), half)
        else route.send(data)
      })
    })
    await screen.goto(lan.hostUrl)
    await phone.goto(lan.joinUrl)
    await phone.fill('#name', 'Controller UI')
    await phone.click('#join-form .primary')
    await phone.locator('.waiting').waitFor()

    const observer = await connect(lan.hostUrl, 'host')
    peers.push(observer)
    const bots = []
    for (let i = 0; i < 15; i++) {
      const bot = await connect(lan.hostUrl, 'play')
      peers.push(bot)
      await bot.identity(bot.send('join', { name: `Controller QA ${String(i + 1).padStart(2, '0')}` }))
      bots.push(bot)
    }
    await observer.state((s) => s.phase === 'LOBBY' && s.active === 16)
    const cdp = await Promise.all([big.newCDPSession(screen), small.newCDPSession(phone)])
    async function heap() {
      return Promise.all(
        cdp.map(async (session) => {
          await session.send('HeapProfiler.collectGarbage')
          return (await session.send('Runtime.getHeapUsage')).usedSize
        }),
      )
    }
    const before = await heap()
    await observer.state(
      (s) => s.phase === 'ROUND_INTRO',
      observer.send('test_start', { game: 'panico_totale', connected: true }),
    )
    for (const bot of bots) bot.send('ready')
    await phone.click('[data-action=ready]')
    const opening = await observer.state((s) => s.phase === 'PHASE_PLAY')
    const frame = opening.question!.arcade!
    assert.equal(frame.public.kind, 'lava')
    await screen.locator('.panic-screen').waitFor()
    await phone.getByRole('heading', { name: 'Lava' }).waitFor()
    await Promise.all([probe(screen), probe(phone)])
    const traffic = Promise.all(
      bots.map(async (bot, i) => {
        await Promise.all(
          commands('lava', 6000, i).map(async ([offset, action], index) => {
            await sleep(offset + half + i * 6)
            bot.send('arcade_input', {
              roundId: frame.roundId,
              stageId: frame.stageId,
              seq: index + 1,
              action,
            })
          }),
        )
      }),
    )
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    for (const [i, direction] of ['Destra →', '← Sinistra', 'Destra →', '← Sinistra'].entries()) {
      const control = phone.getByRole('button', { name: direction })
      assert.ok((await control.boundingBox())!.height >= 48)
      await control.tap()
      await phone
        .locator('.panic-feedback')
        .getByText(i === 3 ? 'Prova riuscita' : `${i + 1} / 4 traversate`)
        .waitFor()
    }
    await traffic
    await sleep(600)
    const [screenProbe, phoneProbe] = await Promise.all(
      [screen, phone].map((page) =>
        page.evaluate(() => {
          const result = window.qG03!
          result.stop()
          delete window.qG03
          return { frames: result.frames, visibleMs: result.visibleMs }
        }),
      ),
    )
    await observer.state((s) => s.phase === 'LOBBY', observer.send('test_end'))
    await screen.locator('.panic-screen').waitFor({ state: 'detached' })
    await phone.locator('.panic-phone').waitFor({ state: 'detached' })
    await sleep(400)
    const after = await heap()
    const stats = ({ frames }: typeof screenProbe) => ({
      fps: Number((((frames.length - 1) * 1000) / (frames.at(-1)! - frames[0])).toFixed(2)),
      gapMs: quantiles(frames.slice(1).map((at, i) => at - frames[i])),
    })
    assert.equal(phoneProbe.visibleMs.length, 4)
    assert.deepEqual(errors, [])
    console.log(
      JSON.stringify({
        rttMs: rtt,
        screen: stats(screenProbe),
        phone: stats(phoneProbe),
        swipeToVisibleMs: quantiles(phoneProbe.visibleMs),
        retainedHeapBytes: { before, after },
      }),
    )
  } finally {
    for (const peer of peers) peer.close()
    await Promise.all(contexts.map((context) => context.close()))
    lan.close()
  }
}

const directory = await mkdtemp(join(tmpdir(), 'g03-q-render-'))
const config = join(directory, 'config.json')
const browser = await chromium.launch()
try {
  await writeFile(config, JSON.stringify(defaults))
  for (const rtt of [30, 120, 250]) await play(config, browser, rtt)
} finally {
  await browser.close()
  await rm(directory, { recursive: true, force: true })
}
