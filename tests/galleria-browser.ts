import { chromium, type Page } from 'playwright'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { startMatch } from './helpers.ts'

async function line(page: Page, y: number, start = 0.25, end = 0.75) {
  const canvas = page.locator('#drawing')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  assert.ok(box)
  await page.mouse.move(box.x + box.width * start, box.y + box.height * y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * end, box.y + box.height * y)
  await page.mouse.up()
}

function pixel(page: Page, x: number, y: number) {
  return page.locator('#drawing').evaluate((canvas: HTMLCanvasElement, [px, py]) =>
    [...canvas.getContext('2d')!.getImageData(canvas.width * px, canvas.height * py, 1, 1).data],
  [x, y])
}

async function useDrawingTools(page: Page) {
  const canvas = page.locator('#drawing')
  const tool = page.getByRole('combobox', { name: 'Strumento', exact: true })
  const color = page.locator('#drawing-color')
  const undo = page.getByRole('button', { name: 'Annulla ultimo tratto' })
  const original = await canvas.boundingBox()
  await page.getByRole('button', { name: 'Ingrandisci tela' }).click()
  const enlarged = await canvas.boundingBox()
  assert.ok(original && enlarged && enlarged.width > original.width && enlarged.height > original.height)

  await tool.selectOption('marker')
  await color.fill('#e71939')
  await page.locator('#drawing-width').press('End')
  assert.equal(await page.locator('#drawing-width-value').textContent(), '70')
  await line(page, 0.25)
  assert.deepEqual(await pixel(page, 0.5, 0.25), [231, 25, 57, 255])
  assert.equal((await pixel(page, 0.5, 0.27))[3], 255)
  await tool.selectOption('eraser')
  await line(page, 0.25, 0.46, 0.54)
  assert.equal((await pixel(page, 0.5, 0.25))[3], 0)
  await undo.click()
  assert.deepEqual(await pixel(page, 0.5, 0.25), [231, 25, 57, 255])
  await undo.click()
  assert.ok(await undo.isDisabled())
  await page.getByRole('button', { name: 'Invia disegno' }).click()
  await page.getByText('Disegna qualcosa prima di inviare.').waitFor()

  await tool.selectOption('marker')
  assert.equal(await page.locator('#drawing-width').inputValue(), '70')
  await line(page, 0.25)
  await tool.selectOption('eraser')
  await line(page, 0.25, 0.46, 0.54)
  await tool.selectOption('highlighter')
  await color.fill('#1259ce')
  await line(page, 0.55)
  const alpha = (await pixel(page, 0.5, 0.55))[3]
  assert.ok(alpha > 0 && alpha < 255)
  await page.getByRole('button', { name: 'Riduci tela' }).click()
  assert.equal(await page.locator('.drawing-expanded').evaluate((dialog: HTMLDialogElement) => dialog.open), false)
  assert.equal((await pixel(page, 0.5, 0.25))[3], 0)
  assert.equal((await pixel(page, 0.5, 0.55))[3], alpha)
}

const browser = await chromium.launch()
try {
  for (const variant of ['duels', 'fake_titles']) {
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['galleria_orrori']
    cfg.games.galleria_orrori.variant = variant
    cfg.match.timers.roundIntroSec = 0.2
    cfg.match.timers.revealPerItemSec = 0.4
    cfg.games.galleria_orrori.drawTimeSec = 40
    cfg.games.galleria_orrori.voteTimeSec = 10
    cfg.games.galleria_orrori.fakeTitleWriteTimeSec = 10
    const file = join(mkdtempSync(join(tmpdir(), 'galleria-')), 'config.json')
    writeFileSync(file, JSON.stringify(cfg))
    const server = await serve(0, file)
    try {
      const host = await browser.newPage()
      await host.goto(server.hostUrl)
      await host.waitForSelector('.lobby')
      const phones = await Promise.all(
        ['Anna', 'Bea', 'Carlo', 'Dario'].map(async (name) => {
          const p = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
          await p.goto(new URL('/play', server.joinUrl).href)
          await p.fill('#name', name)
          await p.click('form .primary')
          await p.waitForSelector('.waiting')
          return p
        }),
      )
      await host.waitForSelector('.person:nth-child(4)')
      await startMatch(phones)
      for (const [index, p] of phones.entries()) {
        await p.waitForSelector('#drawing')
        if (index === 0) await useDrawingTools(p)
        else await line(p, 0.2)
        await p.click('[data-action=submit-drawing]')
      }
      if (variant === 'fake_titles') {
        await Promise.all(phones.map((p) => p.waitForSelector('#title-form')))
        for (const [i, p] of phones.entries()) {
          await p.fill('#reply', 'Titolo inventato ' + i)
          await p.click('#title-form .primary')
        }
      }
      const rounds = variant === 'duels' ? 1 : 4
      for (let i = 0; i < rounds; i++) {
        await host.waitForSelector('.option')
        assert.ok((await host.locator('.art-image').count()) > 0)
        if (variant === 'duels') {
          const stylesPreserved = await host.locator('.art-image').evaluateAll((canvases: HTMLCanvasElement[]) =>
            canvases.some((canvas) => {
              const ctx = canvas.getContext('2d')!
              const sample = (x: number, y: number) =>
                ctx.getImageData(canvas.width * x, canvas.height * y, 1, 1).data
              return sample(0.3, 0.25)[0] === 231 && sample(0.5, 0.25)[3] === 0 && sample(0.5, 0.55)[3] > 0
            }),
          )
          assert.ok(stylesPreserved)
        }
        for (const p of phones) {
          await p.waitForSelector('.option')
          const buttons = p.locator('.option:not(:disabled)')
          if (await buttons.count()) {
            await buttons.first().click()
            await p.click('[data-action=confirm-answer]')
          }
        }
        await host.waitForSelector('.winner')
        if (i < rounds - 1) await host.waitForSelector('.winner', { state: 'detached' })
      }
      await host.waitForSelector('.podium')
      for (const p of phones) await p.close()
      await host.close()
      console.log('OK', variant)
    } finally {
      server.close()
    }
  }
} finally {
  await browser.close()
}
