import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'
import { drawing } from '../src/drawing.ts'

test('la tela vuota o non valida viene rifiutata', () => {
  for (const data of ['[]', '[[[1001,4]]]', '[[["2",3]]]', '[[[]]]', 'oops'])
    assert.throws(() => drawing(data))
  assert.equal(drawing('[[[1,2],[9,10]]]'), '[[[1,2],[9,10]]]')
})

test('il disegno conserva gli strumenti in ordine e verifica colore, spessore e coordinate', () => {
  const marker = { tool: 'marker', color: '#A128FF', width: 20, points: [[30, 40], [80, 90]] }
  const eraser = { tool: 'eraser', color: '#18181a', width: 36, points: [[40, 50]] }
  const encode = (strokes: unknown[]) => JSON.stringify({ version: 1, strokes })
  assert.equal(drawing(encode([marker, eraser])), encode([{ ...marker, color: '#a128ff' }, eraser]))
  for (const stroke of [
    { ...marker, tool: 'unknown' },
    { ...marker, color: 'red' },
    { ...marker, width: 71 },
    { ...marker, points: [[1, -1]] },
  ]) assert.throws(() => drawing(encode([stroke])))
  assert.throws(() => drawing(encode([eraser])))
})
for (const variant of ['duels', 'fake_titles'])
  for (const n of [4, 7, 16])
    test(`Galleria ${variant} con ${n} giocatori`, () => {
      const cfg = structuredClone(defaults)
      cfg.games.galleria_orrori.variant = variant
      cfg.match.roundOrder = ['galleria_orrori']
      const room = new Room(cfg)
      for (let i = 0; i < n; i++) room.join('Giocatore ' + i)
      room.start(0)
      readyAll(room)
      assert.equal(room.view().question!.kind, 'draw')
      const q = room.view().question!
      assert.throws(() => room.answer(room.members[0].id, q.id, '[]', room.deadline - 1))
      for (const p of room.members) room.answer(p.id, q.id, '[[[50,60],[200,300]]]', room.deadline - 1)
      room.tick(room.deadline)
      if (variant === 'fake_titles') {
        assert.equal(room.view().question!.kind, 'title_write')
        for (const [i, p] of room.members.entries()) {
          const v = room.view(p.id).question!
          assert.ok(v.drawing)
          room.answer(p.id, v.id, 'Titolo falso ' + i, room.deadline - 1)
        }
        room.tick(room.deadline)
      }
      const groups = variant === 'fake_titles' ? n : n <= 5 ? 1 : Math.floor(n / 2)
      for (let i = 0; i < groups; i++) {
        const v = room.view().question!
        assert.equal(v.kind, variant === 'fake_titles' ? 'title_vote' : 'art_vote')
        if (variant === 'duels') assert.deepEqual(v.authors, {})
        for (const p of room.members) {
          const pv = room.view(p.id).question!
          if (!pv.canAnswer) continue
          if (pv.ownOption && pv.options.some((o) => o.id === pv.ownOption))
            assert.throws(() => room.answer(p.id, v.id, pv.ownOption!, room.deadline - 1))
          const choice = pv.options.find((o) => o.id !== pv.ownOption)!
          room.answer(p.id, v.id, choice.id, room.deadline - 1)
        }
        if (room.view().phase === 'PHASE_PLAY') room.tick(room.deadline)
        assert.ok(room.view().question!.result)
        room.tick(room.deadline)
      }
      assert.equal(room.phase, 'ROUND_SCOREBOARD')
    })
