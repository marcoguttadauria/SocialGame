import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import defaults from '../../../config.default.json' with { type: 'json' }
import { loadConfig } from '../../../src/config.ts'
import { gameTimers, parseMatchSettings } from '../../../src/match-settings.ts'
import { Room } from '../../../src/room.ts'

test('I · la configurazione precedente aggiunge le regole G03 e conserva l’ordine e i tempi personalizzati', () => {
  const directory = mkdtempSync(join(tmpdir(), 'g03-config-'))
  const path = join(directory, 'config.json')
  try {
    const { panico_totale: _newGame, ...games } = structuredClone(defaults.games)
    games.bunny_hops.turnTimeSec = 41
    const roundOrder = ['trivia', 'bunny_hops']
    const legacy = { ...defaults, match: { ...defaults.match, roundOrder }, games }
    const content = JSON.stringify(legacy)
    writeFileSync(path, content)
    const migrated = loadConfig(path)
    assert.deepEqual(migrated.games.panico_totale, { rulesVersion: 1 })
    assert.deepEqual(migrated.match.roundOrder, roundOrder)
    assert.equal(migrated.games.bunny_hops.turnTimeSec, 41)
    assert.equal(readFileSync(path, 'utf8'), content)
    for (const panico_totale of [
      null,
      { rulesVersion: 0 },
      { rulesVersion: '1' },
      { rulesVersion: 1, duration: 12 },
    ]) {
      writeFileSync(path, JSON.stringify({ ...legacy, games: { ...games, panico_totale } }))
      assert.throws(() => loadConfig(path), /Versione delle regole di Panico totale non valida/)
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('I · Panico totale è selezionabile e ripetibile con durata fissa, fuori dall’ordine predefinito', () => {
  assert.deepEqual(defaults.match.roundOrder, [
    'sputtanamento',
    'botta_risposta',
    'galleria_orrori',
    'fabbrica_meme',
    'preferiresti',
    'bunny_hops',
    'infame',
    'finale',
  ])
  assert.deepEqual(gameTimers(defaults, 'panico_totale'), [])
  const room = new Room(structuredClone(defaults))
  const host = room.join('Host')
  const game = room.view(host.id).lobbySettings!.catalog.find((game) => game.id === 'panico_totale')
  assert.deepEqual(game, { id: 'panico_totale', title: 'Panico totale', timers: [] })
  const rounds = [
    { game: 'panico_totale', seconds: {} },
    { game: 'panico_totale', seconds: {} },
  ]
  assert.deepEqual(parseMatchSettings({ rounds, revealSec: 1 }, defaults, 4).rounds, rounds)
})
