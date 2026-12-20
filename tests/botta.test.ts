import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

for (const n of [4, 7, 16])
  test(`Botta e risposta con ${n} giocatori`, () => {
    const cfg = structuredClone(defaults)
    cfg.match.roundOrder = ['botta_risposta']
    const room = new Room(cfg)
    for (let i = 0; i < n; i++) room.join('Giocatore ' + i)
    room.start(0)
    readyAll(room)
    const cycles = n <= 6 ? 2 : 1
    for (let c = 0; c < cycles; c++) {
      assert.equal(room.view().question!.kind, 'write')
      const q = room.view().question!
      for (const [i, p] of room.members.entries())
        room.answer(p.id, q.id, i === 0 ? '__panic__' : 'Risposta ' + i, room.deadline - 1)
      assert.equal(room.phase, 'PHASE_REVEAL')
      assert.equal(room.view().question!.options.length, 0)
      room.tick(room.deadline)
      const groups = n <= 5 ? 1 : Math.floor(n / 2)
      for (let g = 0; g < groups; g++) {
        const view = room.view().question!
        assert.equal(view.kind, 'duel')
        assert.ok(!view.authors || !Object.keys(view.authors).length)
        for (const p of room.members) {
          const personal = room.view(p.id).question!
          if (!personal.canAnswer) continue
          const own = personal.ownOption
          if (view.options.some((o) => o.id === own))
            assert.throws(() => room.answer(p.id, view.id, own!, room.deadline - 1))
          const choice = view.options.find((o) => o.id !== own)!
          room.answer(p.id, view.id, choice.id, room.deadline - 1)
        }
        if (room.view().phase === 'PHASE_PLAY') room.tick(room.deadline)
        assert.ok(room.view().question!.result)
        room.tick(room.deadline)
      }
    }
    assert.equal(room.phase, 'ROUND_SCOREBOARD')
    room.tick(room.deadline)
    assert.equal(room.phase, 'GAME_OVER')
  })
