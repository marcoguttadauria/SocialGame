import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }

const folder = mkdtempSync(join(tmpdir(), 'socialgame-media-'))
const file = join(folder, 'config.json')
writeFileSync(file, JSON.stringify(defaults))
const browser = await chromium.launch()
const server = await serve(0, file, undefined, {})
try {
  const host = await browser.newPage()
  const tv = await browser.newPage()
  const phone = await browser.newPage({ viewport: { width: 360, height: 780 } })
  const other = await browser.newPage()
  const errors: string[] = []
  const reactions = new Set<typeof host>()
  for (const page of [phone, other, host, tv]) {
    page.setDefaultTimeout(6000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('websocket', (ws) =>
      ws.on('framereceived', ({ payload }) => {
        const msg = JSON.parse(String(payload))
        if (msg.samples) reactions.add(page)
      }),
    )
  }
  for (const page of [host, tv]) {
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.sampleRate === 12000) document.body.dataset.voice = 'playing'
        return start.apply(this, args)
      }
    })
    await page.goto(page === host ? server.hostUrl : new URL('/tv', server.hostUrl).href)
    await page.click('[data-action=sound]')
  }
  await phone.goto(server.joinUrl)
  await phone.fill('#name', 'Anna')
  await phone.click('form .primary')
  await phone.click('.profile-link')
  await phone.click('[data-face="2"]')
  await phone.click('[data-color="4"]')
  await phone.click('#save-profile')
  await host.waitForSelector('.person svg.avatar[style*="ff92c9"]')
  await phone.click('.profile-link')
  await phone.waitForSelector('[data-face="2"][aria-pressed=true]')
  const png = await phone.locator('.portrait').screenshot()
  await phone.setInputFiles('#portrait-file', { name: 'foto.png', mimeType: 'image/png', buffer: png })
  await phone.waitForSelector('.portrait img')
  await phone.screenshot({ path: join(folder, 'profile.png') })
  await phone.click('#save-profile')
  await host.waitForSelector('.person img.avatar')
  await other.goto(server.joinUrl)
  await other.fill('#name', 'Bea')
  await other.click('form .primary')
  for (const page of [host, tv, other, phone]) {
    await page.waitForFunction(
      () => document.querySelector<HTMLImageElement>('.person img.avatar')?.naturalWidth === 128,
    )
  }
  await phone.getByText('0 / 16 foto caricate').waitFor()
  await phone.click('[data-action=voices]')
  // A silent test stream goes through the browser's real MediaRecorder and decoder.
  await phone.evaluate(() => {
    const start = MediaRecorder.prototype.start
    MediaRecorder.prototype.start = function () {
      this.addEventListener('dataavailable', (event) => Object.assign(window, { testClip: event.data }))
      start.call(this)
    }
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext()
      await context.resume()
      const dest = context.createMediaStreamDestination()
      const silence = context.createBufferSource()
      silence.buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate)
      silence.connect(dest)
      silence.start()
      const stream = dest.stream
      Object.assign(window, { testStream: stream })
      return stream
    }
  })
  await phone.click('#record')
  await phone.getByText(/Ferma/).waitFor()
  await phone.waitForSelector('.voice-draft .secondary', { timeout: 8500 })
  assert.equal(
    await phone.evaluate(
      () => (window as Window & typeof globalThis & { testStream: MediaStream }).testStream.active,
    ),
    false,
  )
  await phone.click('.voice-draft .secondary')
  await phone.click('.voice-draft .primary')
  await phone.waitForSelector('.voice-row')
  assert.equal(reactions.size, 0)
  await phone.screenshot({ path: join(folder, 'voices.png') })
  const file = await phone.evaluate(async () => {
    const blob = (window as Window & typeof globalThis & { testClip: Blob }).testClip
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await phone.reload()
  await phone.waitForSelector('.welcome img.avatar')
  await phone.waitForSelector('.voice-shortcuts button')
  await phone.screenshot({ path: join(folder, 'lobby.png'), fullPage: true })
  await phone.click('.voice-shortcuts button')
  for (const screen of [host, tv]) await screen.waitForSelector('body[data-voice=playing]')
  assert.equal(reactions.size, 2)
  assert.ok(reactions.has(host) && reactions.has(tv))
  await phone.waitForSelector('[data-action=react]:disabled', { timeout: 1200 })
  await phone.click('[data-action=voices]')
  await phone.click('[data-remove="0"]')
  await phone.keyboard.press('Escape')
  await phone.waitForSelector('.voice-shortcuts button', { state: 'detached' })
  await phone.evaluate(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }))
  await phone.click('[data-action=voices]')
  assert.equal(await phone.locator('#record').count(), 0)
  await phone.setInputFiles('#voice-file', {
    name: 'audio.webm',
    mimeType: 'audio/webm',
    buffer: Buffer.from(file),
  })
  await phone.click('.voice-draft .primary')
  await phone.waitForSelector('.voice-row')
  await phone.keyboard.press('Escape')
  await phone.click('.profile-link')
  await phone.click('#reset-profile')
  await phone.click('#save-profile')
  await host.waitForSelector('.person:first-child svg.avatar')
  assert.deepEqual(errors, [])
  console.log('OK · avatar, foto, vocali, ripresa, host e TV', folder)
} finally {
  await browser.close()
  server.close()
}
