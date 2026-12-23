import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

function setup(n = 4, cavia = false) {
  const cfg = structuredClone(defaults)
  cfg.match.roundOrder = ['preferiresti']
  cfg.games.preferiresti.questionsCount = 1
  cfg.games.preferiresti.caviaQuestionsRatio = cavia ? 1 : 0
  const room = new Room(cfg)
  for (let i = 0; i < n; i++) room.join('Amico ' + i)
  room.start(0)
  readyAll(room)
  return room
}
function vote(r: Room, i: number, value: string) {
  r.answer(r.members[i].id, r.view().question!.id, value, r.deadline - 1)
}

test('maggioranza, dissidente e all-in con bonus velocità', () => {
  const r = setup()
  vote(r, 0, 'a:allin')
  vote(r, 1, 'a')
  vote(r, 2, 'a')
  vote(r, 3, 'b:allin')
  assert.deepEqual(
    r.members.map((p) => p.points),
    [250, 100, 100, -100],
  )
  assert.equal(r.phase, 'PHASE_REVEAL')
})

test('arringa: due interventi temporizzati e rivoto senza difensori', () => {
  const r = setup()
  assert.equal(r.view().phaseDurationMs, 60000)
  vote(r, 0, 'a')
  vote(r, 1, 'a')
  vote(r, 2, 'b')
  vote(r, 3, 'b')
  assert.deepEqual(
    r.members.map((p) => p.points),
    [0, 0, 0, 0],
  )
  r.tick(r.deadline)
  assert.equal(r.view().question!.kind, 'prefer_speech')
  assert.ok(r.members.slice(0, 2).some((p) => p.id === r.view().question!.actorId))
  assert.throws(() => vote(r, 0, 'a'))
  r.tick(r.deadline)
  r.tick(r.deadline)
  assert.equal(r.view().question!.kind, 'prefer_speech')
  assert.ok(r.members.slice(2).some((p) => p.id === r.view().question!.actorId))
  r.tick(r.deadline)
  r.tick(r.deadline)
  assert.equal(r.view().phaseDurationMs, 60000)
  const voters = r.members
    .map((p, i) => (r.view(p.id).question!.canAnswer ? i : -1))
    .filter((i) => i >= 0)
  assert.equal(voters.length, 2)
  for (const i of voters) vote(r, i, 'a')
  assert.deepEqual(
    r.members.map((p) => p.points).sort((a, b) => a - b),
    [0, 150, 150, 300],
  )
})

test('cavia: scelta privata, indovini, scommessa e risposta assente', () => {
  const r = setup(4, true)
  assert.equal(r.view().phaseDurationMs, 60000)
  const detail = r.view().question!.detail!
  const target = r.members.findIndex((p) => detail.includes(p.name))
  const others = [0, 1, 2, 3].filter((i) => i !== target)
  assert.throws(() => vote(r, target, 'a:allin'))
  vote(r, target, 'a')
  vote(r, others[0], 'a:allin')
  vote(r, others[1], 'b:allin')
  r.tick(r.deadline)
  assert.equal(r.members[target].points, 250)
  assert.equal(r.members[others[0]].points, 350)
  assert.equal(r.members[others[1]].points, -150)
  assert.equal(r.members[others[2]].points, -100)
})

test('unanimità e cavia assente non producono vincite', () => {
  const r = setup()
  for (let i = 0; i < 4; i++) vote(r, i, 'a:allin')
  assert.deepEqual(
    r.members.map((p) => p.points),
    [0, 0, 0, 0],
  )
  const c = setup(4, true)
  const target = c.members.findIndex((p) => c.view().question!.detail!.includes(p.name))
  for (let i = 0; i < 4; i++) if (i !== target) vote(c, i, 'a:allin')
  c.tick(c.deadline)
  assert.equal(c.members[target].points, -100)
  assert.ok(c.members.filter((_, i) => i !== target).every((p) => p.points === 0))
})
