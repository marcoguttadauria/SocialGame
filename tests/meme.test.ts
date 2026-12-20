import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'
import { loadConfig, validate } from '../src/config.ts'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

for (const n of [4, 5, 6, 7, 9, 16])
  for (const mode of ['free_text', 'cards'])
    test(`Fabbrica del meme: ${n} giocatori, ${mode}`, () => {
      const cfg = structuredClone(defaults)
      cfg.match.roundOrder = ['fabbrica_meme']
      cfg.games.fabbrica_meme.mode = mode
      const room = new Room(cfg)
      for (let i = 0; i < n; i++) room.join('Giocatore ' + i)
      room.start(0)
      readyAll(room)
      const q = room.view().question!
      assert.equal(q.kind, 'meme_write')
      assert.equal(q.image, undefined)
      for (const [i, p] of room.members.entries()) {
        const personal = room.view(p.id).question!
        assert.ok(personal.image)
        assert.throws(() =>
          room.answer(p.id, q.id, mode === 'cards' ? 'carta inventata' : '   ', room.deadline - 1),
        )
        room.answer(
          p.id,
          q.id,
          mode === 'cards' ? personal.options[0].id : 'Didascalia ' + i,
          room.deadline - 1,
        )
      }
      room.tick(room.deadline)
      const groups = n <= 5 ? 1 : Math.ceil(n / 4)
      for (let i = 0; i < groups; i++) {
        const view = room.view().question!
        assert.equal(view.kind, 'meme_vote')
        assert.ok(view.image)
        assert.ok(view.options.length >= 3 && view.options.length <= 5)
        assert.deepEqual(view.authors, {})
        for (const p of room.members) {
          const personal = room.view(p.id).question!
          if (!personal.canAnswer) continue
          if (personal.ownOption && view.options.some((o) => o.id === personal.ownOption))
            assert.throws(() => room.answer(p.id, view.id, personal.ownOption!, room.deadline - 1))
          room.answer(
            p.id,
            view.id,
            view.options.find((o) => o.id !== personal.ownOption)!.id,
            room.deadline - 1,
          )
        }
        if (room.phase === 'PHASE_PLAY') room.tick(room.deadline)
        assert.ok(room.view().question!.result)
        assert.equal(Object.keys(room.view().question!.authors!).length, view.options.length)
        room.tick(room.deadline)
      }
      assert.equal(room.phase, 'ROUND_SCOREBOARD')
    })

test('AFK, punteggi e foto limitate alla lobby', () => {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['fabbrica_meme']
  const room = new Room(cfg)
  for (let i = 0; i < 4; i++) room.join('P' + i)
  assert.throws(() => room.addPhoto('data:image/svg+xml;base64,AAAA'))
  room.addPhoto('data:image/jpeg;base64,/9j/AAAA')
  assert.equal(room.photoCount, 1)
  room.start(0)
  assert.throws(() => room.addPhoto('data:image/jpeg;base64,/9j/AAAA'))
  readyAll(room)
  const q = room.view().question!
  for (const p of room.members.slice(0, 3)) room.answer(p.id, q.id, p.name, room.deadline - 1)
  room.tick(room.deadline)
  assert.equal(room.members[3].points, -100)
  room.tick(room.deadline)
  const vote = room.view().question!
  for (const p of room.members) {
    const mine = room.view(p.id).question!
    if (mine.canAnswer)
      room.answer(
        p.id,
        vote.id,
        vote.options.find((o) => o.id !== mine.ownOption)!.id,
        room.deadline - 1,
      )
  }
  assert.ok(room.view().question!.result!.winners.length)
})

test('migrazione della configurazione e validazione del gioco', () => {
  const old = structuredClone(defaults) as any
  delete old.games.fabbrica_meme
  delete old.meta.allowCustomLobbyPhotos
  old.match.roundOrder = ['sputtanamento', 'botta_risposta', 'galleria_orrori']
  const file = join(mkdtempSync(join(tmpdir(), 'meme-config-')), 'config.json')
  writeFileSync(file, JSON.stringify(old))
  assert.deepEqual(loadConfig(file).match.roundOrder, defaults.match.roundOrder)
  const invalid = structuredClone(defaults)
  invalid.games.fabbrica_meme.mode = 'other'
  assert.throws(() => validate(invalid))
})
