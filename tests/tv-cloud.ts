import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { Miniflare } from 'miniflare'
import { chromium } from 'playwright'

// Exercise the package produced by "npm run cloudflare -- check" without deploying it.
const directory = resolve('.cloudflare/output/v1/workers/default')
const config = JSON.parse(await readFile(resolve(directory, 'worker.config.json'), 'utf8'))
const password = randomBytes(24).toString('hex')
const worker = new Miniflare({
  telemetry: { enabled: false },
  workers: [
    {
      config: {
        ...config,
        assets: { ...config.assets, directory: resolve(directory, 'assets'), hasUserWorker: true },
        env: { ...config.env, HOST_PASSWORD: { type: 'text', value: password } },
        manifest: {
          mainModule: 'index.js',
          modulesRoot: resolve(directory, 'bundle'),
          modules: {
            'index.js': {
              type: 'esm',
              contents: await readFile(resolve(directory, 'bundle/index.js'), 'utf8'),
            },
          },
        },
      },
    },
  ],
})
const browser = await chromium.launch()
try {
  const { origin } = await worker.ready
  const host = await (await browser.newContext()).newPage()
  const tv = await browser.newPage()
  const errors: string[] = []
  for (const page of [host, tv]) {
    page.setDefaultTimeout(5000)
    page.on('pageerror', (e) => errors.push(e.message))
  }
  await host.goto(origin)
  await host.fill('#password', password)
  await host.click('.primary')
  await host.waitForSelector('.lobby')
  await host.click('[data-action=tv]')
  await host.click('[data-action=tv-code]')
  await host
    .locator('output')
    .filter({ hasText: /^\d{5} \d{5}$/ })
    .waitFor()
  const code = await host.locator('output').innerText()
  const room = new URL(host.url()).search
  const denied = await fetch(origin + '/tv/code' + room, { method: 'POST', headers: { Origin: origin } })
  assert.equal(denied.status, 403)
  await tv.goto(origin + '/tv')
  await tv.fill('#code', code)
  await tv.click('.primary')
  await tv.waitForSelector('.lobby')
  assert.equal(new URL(tv.url()).search, room)
  await tv.waitForFunction(() => document.querySelector<HTMLImageElement>('.qr')!.naturalWidth > 0)
  assert.equal((await tv.context().cookies()).length, 0)
  const reused = await fetch(origin + '/tv', {
    method: 'POST',
    headers: { Origin: origin },
    body: new URLSearchParams({ code }),
    redirect: 'manual',
  })
  assert.equal(reused.status, 400)
  await host.click('[data-action=close]')
  await host.click('[data-action=test_start]')
  await tv.waitForSelector('.intro, .question')
  assert.equal(await tv.locator('.test-controls').count(), 0)
  await host.click('[data-action=test_end]')
  const phones = []
  for (const name of ['Anna', 'Bea', 'Carlo', 'Dino']) {
    const phone = await browser.newPage({ viewport: { width: 375, height: 812 } })
    phone.setDefaultTimeout(5000)
    phone.on('pageerror', e => errors.push(e.message))
    await phone.goto(origin + '/play' + room)
    await phone.fill('#name', name)
    await phone.click('#join-form .primary')
    await phone.waitForSelector('.waiting')
    phones.push(phone)
  }
  await phones[0].click('.profile-link')
  const portrait = await phones[0].locator('.portrait').screenshot()
  await phones[0].setInputFiles('#portrait-file', { name: 'profilo.png', mimeType: 'image/png', buffer: portrait })
  await phones[0].waitForSelector('.portrait img')
  await phones[0].click('#save-profile')
  await tv.waitForSelector('.person img.avatar')
  await phones[0].click('[data-action=start]')
  for (const phone of phones) await phone.click('[data-action=ready]')
  await host.waitForSelector('.question')
  await phones[1].locator('.option').first().click()
  await phones[1].waitForSelector('.option[aria-pressed=true]')
  const context = host.context()
  const restored = await context.newPage()
  restored.setDefaultTimeout(5000)
  await host.close()
  await phones[0].getByText(/In attesa di schermo principale/).waitFor()
  await worker.unsafeEvictDurableObject(config.name, 'Match', {
    name: new URLSearchParams(room).get('room')!.split('.')[0], webSockets: 'hibernate',
  })
  await restored.goto(origin)
  await restored.getByText('Tutti collegati.').waitFor()
  assert.equal(new URL(restored.url()).search, room)
  await restored.click('[data-action=unpause]')
  await phones[1].waitForSelector('.option[aria-pressed=true]')
  await phones[3].close()
  await restored.getByText('In attesa di Dino').waitFor()
  restored.once('dialog', popup => popup.accept())
  await restored.getByRole('button', { name: 'Rimuovi Dino' }).click()
  await restored.click('[data-action=end-match]')
  await restored.click('[data-action=confirm-end]')
  await restored.waitForSelector('.lobby .person img.avatar')
  await restored.goto(origin)
  await restored.waitForSelector('#password')
  assert.deepEqual(errors, [])
  console.log('OK · TV online, codice monouso, QR e partita senza credenziali host')
} finally {
  await browser.close()
  await worker.dispose()
}
