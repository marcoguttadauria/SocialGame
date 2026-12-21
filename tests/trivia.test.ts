import { test } from 'node:test'
import assert from 'node:assert/strict'
import defaults from '../config.default.json' with { type: 'json' }
import saved from '../docs/trivia-domande-bozza.json' with { type: 'json' }
import { Room } from '../src/room.ts'
import { readyAll } from './helpers.ts'

test('ogni combinazione Trivia contiene cinquanta carte valide', () => {
  const decks = ['facile', 'medio', 'difficile', 'divertenti']
  const categories = ['storia', 'geografia', 'scienza-natura', 'sport-giochi', 'cinema-serie-tv', 'musica']
  assert.equal(new Set(saved.carte.map((card) => card.id)).size, saved.carte.length)
  for (const deck of decks) {
    for (const category of categories) {
      const cards = saved.carte.filter((card) => card.deck === deck && card.category === category)
      assert.equal(cards.length, 50, `${deck} / ${category}`)
      for (const card of cards) {
        assert.ok(card.q && card.explanation && card.source)
        assert.equal(new Set(card.options).size, 4, card.id)
        assert.ok(card.correctIndex >= 0 && card.correctIndex < card.options.length, card.id)
      }
    }
  }
})

test('Trivia rispetta i filtri di ogni round e rivela solo dopo la risposta', () => {
  const room = new Room(structuredClone(defaults))
  const [host, second, third, fourth] = ['Ada', 'Bruno', 'Carla', 'Dario'].map((name) => room.join(name))
  const selections = [
    { decks: ['difficile'], categories: ['musica'] },
    { decks: ['facile', 'medio'], categories: ['storia', 'geografia'] },
  ]
  const settings = {
    rounds: selections.map((trivia) => ({ game: 'trivia', trivia, seconds: { answerTimeSec: 8 } })),
    revealSec: 1,
    transitionSec: 0,
  }
  room.manage(host.id, { type: 'match_settings', settings }, 1)
  assert.deepEqual(room.view(host.id).lobbySettings?.current.rounds, settings.rounds)
  room.manage(host.id, { type: 'start' }, 1)

  let roundStart = 2
  for (const selection of selections) {
    readyAll(room, roundStart)
    const seen = new Set<string>()
    for (let index = 1; index <= 10; index++) {
      const question = room.view().question!
      const card = saved.carte.find(({ q }) => q === question.prompt)!
      const correct = question.options.find(({ label }) => label === card.options[card.correctIndex])!
      const wrong = question.options.find(({ id }) => id !== correct.id)!
      assert.equal(question.index, index)
      assert.equal(question.count, 10)
      assert.equal(question.options.length, 4)
      assert.ok(selection.decks.includes(card.deck) && selection.categories.includes(card.category))
      assert.ok(!seen.has(card.id))
      seen.add(card.id)
      assert.equal(question.result, undefined)
      assert.equal(room.view(host.id).question!.detail, undefined)

      const now = room.deadline - 1
      room.answer(host.id, question.id, correct.id, now)
      room.answer(second.id, question.id, wrong.id, now)
      room.answer(third.id, question.id, correct.id, now, true)
      assert.equal(room.view().question!.draft, undefined)
      room.tick(room.deadline)

      const reveal = room.view().question!
      assert.equal(reveal.detail, card.explanation)
      assert.deepEqual(reveal.result?.winners, [correct.id])
      assert.equal(reveal.result?.outcomes[host.id].delta, 200)
      assert.equal(reveal.result?.outcomes[second.id].delta, 0)
      assert.equal(reveal.result?.outcomes[third.id].delta, 150)
      assert.equal(reveal.result?.outcomes[fourth.id].delta, -100)
      room.tick(room.deadline)
    }
    assert.equal(room.phase, 'ROUND_SCOREBOARD')
    roundStart = room.deadline
    room.tick(roundStart)
  }
  assert.equal(room.phase, 'GAME_OVER')
})

test('Trivia rifiuta filtri vuoti, sconosciuti o con meno di dieci domande', () => {
  const room = new Room(structuredClone(defaults))
  const host = room.join('Ada')
  for (const trivia of [
    { decks: [], categories: ['musica'] },
    { decks: ['sconosciuto'], categories: ['musica'] },
    { decks: ['difficile'], categories: [] },
    { decks: ['difficile'], categories: ['storia', 'sconosciuta'] },
  ]) {
    const settings = {
      rounds: [{ game: 'trivia', trivia, seconds: { answerTimeSec: 8 } }],
      revealSec: 1,
    }
    assert.throws(() => room.manage(host.id, { type: 'match_settings', settings }, 1), /Per Trivia/)
  }
})
