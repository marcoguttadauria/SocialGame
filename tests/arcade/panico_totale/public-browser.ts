import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Browser, BrowserContext, Page } from 'playwright'
import defaults from '../../../config.default.json' with { type: 'json' }
import type { GameId } from '../../../src/match-settings.ts'
import { serve } from '../../../src/server.ts'
import { readyRound, startMatch } from '../../helpers.ts'
import { connect } from '../core/wire.ts'

export async function playPublicPanicoTotale(browser: Browser) {
  const dir = await mkdtemp(join(tmpdir(), 'g03-public-browser-'))
  let server: Awaited<ReturnType<typeof serve>> | undefined
  let observer: Awaited<ReturnType<typeof connect>> | undefined
  const contexts: BrowserContext[] = []
  try {
    const config = join(dir, 'config.json')
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['trivia']
    await writeFile(config, JSON.stringify(cfg))
    let now = Date.now()
    server = await serve(0, config, undefined, {
      now: () => now,
      randomness: { uuid: randomUUID, integer: (max) => (max === 10 ? 3 : 0), fraction: () => 0.25 },
    })
    const errors: string[] = []
    const saved: { rounds: { game: GameId; seconds: object }[] }[] = []
    async function open(path: string, phone = false, captain = false) {
      const context = await browser.newContext(
        phone
          ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
          : { viewport: { width: 1280, height: 720 } },
      )
      contexts.push(context)
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      page.on('pageerror', (error) => errors.push(error.message))
      if (captain)
        page.on('websocket', (socket) =>
          socket.on('framesent', ({ payload }) => {
            const packet = JSON.parse(String(payload))
            if (packet.type === 'match_settings') saved.push(packet.settings)
          }),
        )
      await page.goto(new URL(path, server!.hostUrl).href)
      return page
    }
    const screen = await open('/host')
    await screen.getByText('Apri modalità test').click()
    await screen.selectOption('#test-game', 'panico_totale')
    await screen.getByText('Avvia gioco scelto').click()
    await screen.getByText('Avanza fase').click()
    const virtual = screen.locator('.panic-phone')
    for (const player of await screen.locator('[data-action=test-player]').all()) {
      await player.click()
      await virtual.getByRole('button', { name: 'cerchio rosso' }).click()
      await virtual.getByRole('status').getByText('Prova riuscita').waitFor()
    }
    await screen.getByText('Esci dal test').click()
    await screen.getByText('Apri modalità test').waitFor()

    const phonePages: Page[] = []
    for (const name of ['Anna', 'Beppe', 'Carla', 'Dario']) {
      const phone = await open('/play', true, name === 'Anna')
      await phone.fill('#name', name)
      await phone.click('#join-form .primary')
      await phone.waitForSelector('.waiting')
      phonePages.push(phone)
    }
    const [captain] = phonePages
    const monitor = (observer = await connect(server.hostUrl, 'host'))
    await monitor.state((s) => s.phase === 'LOBBY' && s.active === 4)

    await captain.getByRole('button', { name: 'Regole', exact: true }).click()
    const summary = captain
      .getByRole('dialog')
      .locator('summary')
      .filter({ hasText: /^Panico totale$/ })
    await summary.click()
    await captain.getByRole('dialog').getByText('Fino a 54 s').waitFor()
    await captain.keyboard.press('Escape')

    async function setOrder(order: GameId[]) {
      await captain.click('[data-action=match-settings]')
      await captain.selectOption('#round-count', String(order.length))
      for (const [i, id] of order.entries()) await captain.selectOption(`#round-game-${i}`, id)
      await captain.fill('#reveal-sec', '0.1')
      await captain.fill('#transition-sec', '0')
      assert.deepEqual(
        await captain
          .locator('#match-settings-form :invalid')
          .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).name)),
        [],
      )
      await captain.getByRole('button', { name: 'Salva impostazioni' }).click()
      try {
        await captain.getByRole('dialog').waitFor({ state: 'hidden' })
      } catch (error) {
        const reason = await captain.locator('.match-settings-error').textContent()
        throw new Error(`Salvataggio ${order.join(' → ')}: ${reason || JSON.stringify(saved.at(-1))}`, {
          cause: error,
        })
      }
      assert.deepEqual(
        saved.at(-1)?.rounds.map(({ game }) => game),
        order,
      )
      for (const round of saved.at(-1)!.rounds.filter(({ game }) => game === 'panico_totale'))
        assert.deepEqual(round.seconds, {})
    }

    async function play(order: GameId[]) {
      await setOrder(order)
      const mark = monitor.messages.length
      await startMatch(phonePages)
      let state = await monitor.state((s) => s.phase === 'PHASE_PLAY', mark)
      const started: GameId[] = []
      const roundIds = new Set<string>()
      const questionKinds = new Set<string>()
      for (let steps = 0; state.phase !== 'GAME_OVER'; steps++) {
        assert.ok(steps < 50, 'La partita deve raggiungere il podio')
        const from = monitor.messages.length
        if (state.phase === 'ROUND_INTRO') {
          await readyRound(phonePages)
          state = await monitor.state((s) => s.phase === 'PHASE_PLAY', from)
          continue
        }
        if (state.phase === 'PHASE_PLAY') {
          if (started.length < state.roundNumber) started.push(state.gameId as GameId)
          questionKinds.add(state.question!.kind)
        }
        assert.ok(state.deadline > 0)
        if (state.phase === 'PHASE_PLAY' && state.gameId === 'panico_totale') {
          const roundId = state.question!.arcade!.roundId
          assert.ok(!roundIds.has(roundId))
          roundIds.add(roundId)
          const points = state.players.find((p) => p.name === 'Anna')!.points
          await screen.getByRole('img', { name: 'Disinnesca · Prova 1 di 10' }).waitFor()
          await captain.locator('.panic-phone').getByRole('button', { name: 'cerchio rosso' }).click()
          await captain.locator('.panic-phone').getByRole('status').getByText('Prova riuscita').waitFor()
          now = state.deadline - state.phaseDurationMs + 53400
          await monitor.barrier()
          state = await monitor.state((s) => s.phase === 'PHASE_REVEAL', from)
          assert.equal(state.players.find((p) => p.name === 'Anna')!.points, points + 60)
          await screen.locator('.arcade-results').getByText('2 successi · +60 pt').waitFor()
          continue
        }
        now = state.deadline
        await monitor.barrier()
        state = await monitor.state(() => true, from)
      }
      assert.deepEqual(started, order)
      assert.equal(roundIds.size, order.filter((id) => id === 'panico_totale').length)
      await screen.locator('.podium').waitFor()
      await captain.click('[data-action=replay]')
      const lobby = await monitor.state(
        (s) => s.phase === 'LOBBY',
        monitor.messages.findLastIndex((m) => m.type === 'state' && m.phase === 'GAME_OVER'),
      )
      assert.deepEqual(
        lobby.players.map(({ points }) => points),
        [0, 0, 0, 0],
      )
      return questionKinds
    }
    const kinds = await play(['trivia', 'panico_totale', 'panico_totale', 'finale'])
    assert.deepEqual([...kinds], ['quiz', 'arcade', 'final_bet', 'final_quiz'])
    assert.deepEqual([...(await play(['panico_totale']))], ['arcade'])
    assert.deepEqual(errors, [])
    console.log(
      'I Chromium · quattro virtuali, Trivia → Panico totale ×2 → La Ghigliottina, nuova partita senza finale e ritorno in lobby.',
    )
  } finally {
    observer?.close()
    for (const context of contexts) await context.close()
    server?.close()
    await rm(dir, { recursive: true, force: true })
  }
}
