import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { WebSocket } from 'ws'
import { serve } from '../src/server.ts'

const server = await serve(0, 'config.default.json')
const browser = await chromium.launch()
try {
  const errors: string[] = []
  const host = await browser.newPage()
  host.setDefaultTimeout(3000)
  host.on('pageerror', (e) => errors.push(e.message))
  await host.addInitScript(() => {
    const presentation: { defaultRequest: EventTarget | null } = { defaultRequest: null }
    Object.defineProperty(navigator, 'presentation', { value: presentation })
    Object.defineProperty(window, 'PresentationRequest', {
      value: class extends EventTarget {
        url: string
        constructor(url: string) {
          super()
          this.url = url
        }
        async start() {
          if (this !== presentation.defaultRequest)
            throw new Error('Richiesta diversa dal menu Trasmetti')
          if (document.body.dataset.receiver) {
            return new (class extends EventTarget {
              state = 'connected'
              terminate() {
                this.dispatchEvent(new Event('terminate'))
              }
            })()
          }
          document.body.dataset.receiver = this.url
          throw new DOMException('Nessuna TV', 'NotFoundError')
        }
      },
    })
  })
  await host.goto(server.hostUrl)
  await host.waitForSelector('.lobby')
  await host.getByRole('button', { name: 'Trasmetti alla TV' }).click()
  await host.getByRole('button', { name: 'Scegli schermo' }).click()
  await host.getByText(/Nessuno schermo/).waitFor()
  assert.equal(await host.getAttribute('body', 'data-receiver'), new URL('/tv', server.hostUrl).href)
  await host.getByRole('button', { name: 'Scegli schermo' }).click()
  await host.getByText('Schermo collegato.').waitFor()
  await host.getByRole('button', { name: 'Interrompi trasmissione' }).click()
  await host.getByText('Trasmissione terminata.').waitFor()
  const address = new URL('/tv', server.joinUrl)
  if (address.hostname !== '127.0.0.1')
    assert.equal(await host.locator('[data-tv-address]').textContent(), address.href)
  await host.click('[data-action=close]')

  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  tv.setDefaultTimeout(4000)
  tv.on('pageerror', (e) => errors.push(e.message))
  await tv.addInitScript(() => {
    Object.defineProperty(Object, 'hasOwn', { value: undefined })
    Object.defineProperty(String.prototype, 'replaceAll', { value: undefined })
    Object.defineProperty(Element.prototype, 'replaceChildren', { value: undefined })
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage non disponibile')
      },
    })
  })
  await tv.goto(address.href)
  await tv.waitForSelector('.lobby')
  if (address.hostname !== '127.0.0.1')
    await tv.waitForFunction(() => document.querySelector<HTMLImageElement>('.qr')!.naturalWidth > 0)
  assert.equal(
    await tv
      .locator(
        '[data-action=network], [data-action=settings], [data-action=test_start], [data-action=tv], #name',
      )
      .count(),
    0,
  )
  const client = new WebSocket(address.origin.replace('http:', 'ws:') + '/ws/tv', {
    origin: address.origin,
  })
  const [initial] = await once(client, 'message')
  const view = JSON.parse(String(initial))
  assert.equal(view.joinUrl, server.joinUrl)
  assert.ok(!view.mac && !view.networks && !view.testViews)
  client.send(JSON.stringify({ type: 'join', name: 'Intruso' }))
  assert.equal((await once(client, 'close'))[0], 1008)
  await host.click('[data-action=test_start]')
  await tv.waitForSelector('.intro, .question')
  assert.equal(
    await tv.locator('[data-action=pause], [data-action=end-match], [data-action=test_advance]').count(),
    0,
  )
  await tv.reload()
  await tv.waitForSelector('.intro, .question')
  assert.deepEqual(errors, [])
  console.log('OK · Trasmetti, fallback e schermo TV sincronizzato in sola lettura')
} finally {
  await browser.close()
  server.close()
}
