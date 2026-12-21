import { chromium, type Page } from 'playwright'
import { serve } from '../src/server.ts'
import defaults from '../config.default.json' with { type: 'json' }
import deck from '../deck.json' with { type: 'json' }
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { readyRound, startMatch } from './helpers.ts'

const cfg = structuredClone(defaults)
cfg.match.roundOrder = ['sputtanamento', 'finale']
cfg.match.timers.roundIntroSec = 0.5
cfg.match.timers.revealPerItemSec = 1.5
cfg.games.sputtanamento.questionsCount = 2
cfg.games.sputtanamento.mixRatioQuizVsPoll = 1
cfg.games.sputtanamento.answerTimeSec = 20
cfg.games.finale.betTimeSec = 40
cfg.games.finale.answerTimeSec = 30
const folder = mkdtempSync(join(tmpdir(), 'socialgame-finale-'))
const file = join(folder, 'config.json')
writeFileSync(file, JSON.stringify(cfg))
const server = await serve(0, file)
const browser = await chromium.launch()
const errors: string[] = []
function track(page: Page) {
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
}
function correctIndex(prompt: string) {
  const card = deck.sputtanamento_quiz.find((c) => c.q === prompt)
  assert.ok(card, `Quiz non trovato nel mazzo: ${prompt}`)
  return card.correctIndex
}
try {
  const host = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  track(host)
  await host.goto(server.hostUrl)
  await host.waitForSelector('.lobby')
  const names = ['Anna', 'Bea', 'Carlo', 'Dario', 'Eva', 'Fabio', 'Gina']
  const phones: Page[] = []
  for (const name of names) {
    const phone = await browser.newPage({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    })
    track(phone)
    await phone.goto(server.joinUrl)
    await phone.fill('#name', name)
    await phone.click('form .primary')
    await phone.waitForSelector('.waiting')
    phones.push(phone)
  }
  await host.waitForSelector('.person:nth-child(7)')
  await startMatch(phones)
  for (let question = 1; question <= 2; question++) {
    await host.getByText(`Quiz · ${question} / 2`).waitFor()
    const prompt = (await host.locator('.question h1').textContent())!.trim()
    const correct = correctIndex(prompt)
    for (const [i, phone] of phones.entries()) {
      await phone
        .locator(`.option[data-value="${question === 1 || i < 3 ? correct : (correct + 1) % 4}"]`)
        .click()
      await phone.click('[data-action=confirm-answer]')
    }
    await host.waitForSelector('.option.winner')
  }
  await readyRound(phones)
  await host.waitForSelector('text=Finale · puntate')
  await Promise.all(phones.map((p) => p.waitForSelector('#final-bet-form')))
  for (let i = 0; i < 3; i++) {
    assert.equal(await phones[i].locator('#final-target').count(), 0)
    assert.ok(Number(await phones[i].getAttribute('#final-amount', 'max')) >= 50)
    await phones[i].fill('#final-amount', '50')
    await phones[i].click('#final-bet-form button')
    await phones[i].getByText('Puntata inviata!').waitFor()
  }
  for (let i = 3; i < 7; i++) {
    assert.equal(await phones[i].locator('#final-target option').count(), 3)
    assert.ok(Number(await phones[i].getAttribute('#final-amount', 'max')) >= 50)
    await phones[i].fill('#final-amount', '50')
    await phones[i].selectOption('#final-target', { label: 'Anna' })
    await phones[i].selectOption('#final-sabotage', { label: 'Anna' })
    if (i === 3) await phones[i].screenshot({ path: join(folder, 'puntata-sabotaggio.png') })
    await phones[i].click('#final-bet-form button')
  }
  await host.getByText('Quiz · 2 / 2').waitFor()
  const prompt = (await host.locator('.question h1').textContent())!.trim()
  const correct = correctIndex(prompt)
  await phones[0].getByText(/Sei stato sabotato/).waitFor()
  assert.equal(await phones[1].getByText(/Sei stato sabotato/).count(), 0)
  assert.equal(await phones[3].locator('.option:enabled').count(), 0)
  await phones[0].screenshot({ path: join(folder, 'finalista-sabotato.png') })
  await phones[0].locator(`.option[data-value="${correct}"]`).click()
  await phones[0].click('[data-action=confirm-answer]')
  await phones[1].locator(`.option[data-value="${(correct + 1) % 4}"]`).click()
  await phones[1].click('[data-action=confirm-answer]')
  await phones[2].locator(`.option[data-value="${correct}"]`).click()
  await phones[2].click('[data-action=confirm-answer]')
  await host.waitForSelector('.option.winner')
  await phones[0].getByText('+200 punti', { exact: false }).waitFor()
  await phones[1].getByText('-50 punti', { exact: false }).waitFor()
  await phones[2].getByText('+350 punti', { exact: false }).waitFor()
  await phones[3].getByText('+50 punti', { exact: false }).waitFor()
  await host.waitForSelector('.podium')
  const ranking = await host.locator('.score').allTextContents()
  assert.equal(ranking.length, 7)
  assert.match(ranking[0], /Carlo/)
  await host.screenshot({ path: join(folder, 'podio.png') })
  await phones[0].click('[data-action=replay]')
  await host.waitForSelector('.person:nth-child(7)')
  assert.deepEqual(errors, [])
  console.log(
    'OK · partita completa, finalisti, puntate, sabotaggi, risposte, punteggi, podio e rivincita',
  )
  console.log('Schermate:', folder)
} finally {
  await browser.close()
  server.close()
}
