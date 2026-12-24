import { drawing } from '../drawing.ts'
import type { CommitChoice, Choice, Game, Outcome, QuestionView } from './round.ts'

function normalizedWord(value: string) {
  return value.trim().toLocaleLowerCase('it').normalize('NFD').replace(/\p{M}/gu, '')
}

export const indovinaParola: Game = {
  title: 'Indovina la parola',
  create(cfg, players, deck, legacyRules) {
    const rules = cfg.games.indovina_parola
    let turn = -1
    let id = ''
    let choices: Choice[] = []
    let word: string | undefined
    let sketch: string | undefined
    let stage: 'guess_choose' | 'guess_draw' = 'guess_choose'
    let result: QuestionView['result']
    const guessed = new Map<string, number>()
    const attempts: { playerId: string; correct: boolean; text: string }[] = []
    const failed = new Set<string>()
    const guessers = () => players.filter((p, index) => !p.expired && index !== turn)
    const normalize = (value: string) => {
      const word = normalizedWord(value)
      return legacyRules ? word : word.replace(/[’‘]/g, "'").replace(/\s+/g, ' ')
    }

    function next() {
      if (stage === 'guess_choose' && turn >= 0 && word) {
        stage = 'guess_draw'
      } else {
        do {
          turn++
        } while (players[turn]?.expired)
        if (!players[turn] || !guessers().length) return false
        stage = 'guess_choose'
        const words = new Set<string>()
        while (words.size < 3) words.add(deck.drawingWord(legacyRules))
        choices = [...words].map((label, index) => ({ id: String(index), label }))
        word = sketch = result = undefined
        guessed.clear()
        failed.clear()
        attempts.length = 0
      }
      id = deck.randomness.uuid()
      return true
    }

    function canAnswer(who?: string) {
      if (result || !who) return false
      const artist = players[turn]
      if (stage === 'guess_choose') return who === artist.id && !artist.expired && !word
      if (who === artist.id) return !artist.expired
      return !guessed.has(who) && guessers().some((p) => p.id === who)
    }

    function answer(who: string, value: string, commit: CommitChoice = (apply) => apply(), elapsedMs = 0) {
      if (!canAnswer(who)) throw new Error('Azione non disponibile.')
      if (stage === 'guess_choose') {
        const choice = choices.find((option) => option.id === value)
        if (!choice) throw new Error('Scegli una delle tre parole.')
        commit(() => {
          word = choice.label
        })
      } else if (who === players[turn].id) {
        sketch = value === '[]' ? undefined : drawing(value)
        return 'screen' as const
      } else {
        const text = value.trim()
        if (!text || value.length > 80) throw new Error('Scrivi una risposta da indovinare.')
        const correct = normalize(text) === normalize(word!)
        if (legacyRules && !correct) throw new Error('Tentativo sbagliato. Riprova!')
        attempts.push({ playerId: who, correct, text })
        if (correct) guessed.set(who, elapsedMs)
        else failed.add(who)
      }
    }

    function reveal() {
      if (stage === 'guess_choose') {
        if (players[turn].offlineSince === null) word ??= choices[0].label
        return
      }
      if (result) return
      const outcomes: Record<string, Outcome> = {}
      const winners = [...guessed.keys()]
      for (const p of players) {
        const elapsed = guessed.get(p.id)
        const delta =
          p.id === players[turn].id
            ? winners.length
              ? rules.artistPoints
              : 0
            : elapsed === undefined
              ? 0
              : legacyRules
                ? p.id === winners[0] ? rules.firstGuessPoints : rules.guessPoints
                : Math.round(rules.firstGuessPoints * Math.max(0, 1 - elapsed / (rules.guessTimeSec * 1000)))
        p.points += delta
        outcomes[p.id] = { delta, afk: false, fast: p.id === winners[0], streak: false }
      }
      result = { winners, outcomes, totals: {}, forfeit: false }
    }

    return {
      get duration() {
        return stage === 'guess_choose' ? rules.chooseTimeSec : rules.guessTimeSec
      },
      get skipReveal() {
        return stage === 'guess_choose'
      },
      next,
      answer,
      reveal,
      complete: () => players[turn].expired || (stage === 'guess_choose' ? !!word : guessers().every((p) => guessed.has(p.id))),
      view(who) {
        const artist = players[turn]
        const isArtist = who === artist.id
        const choosing = stage === 'guess_choose'
        const participants = players.filter((p) => p !== artist && (!p.expired || guessed.has(p.id)))
        return {
          id,
          kind: stage,
          prompt:
            result || (!choosing && isArtist)
              ? word!
              : choosing && isArtist
                ? 'Scegli una parola'
                : choosing
                  ? 'La parola è in preparazione'
                  : 'Indovina la parola',
          detail: isArtist ? undefined : `Disegna ${artist.name}.`,
          actorId: artist.id,
          guessArtist: isArtist,
          guessers: !who && !choosing ? participants.map((p) => ({ id: p.id, guessed: guessed.has(p.id) })) : undefined,
          guessAttempts: !who && !choosing ? attempts.map(({ playerId, correct, text }) => ({
            playerId,
            correct,
            text: !correct || result ? text : undefined,
          })) : undefined,
          guessFailed: !!who && failed.has(who) && !guessed.has(who),
          options: choosing && isArtist ? choices : [],
          drawing: !who || isArtist || result ? sketch : undefined,
          index: turn + 1,
          count: players.length,
          received: choosing ? Number(!!word) : guessed.size,
          expected: choosing ? 1 : participants.length,
          selected: who && guessed.has(who) ? 'corretta' : undefined,
          canAnswer: canAnswer(who),
          canRevise: choosing,
          noSelf: false,
          result,
        }
      },
    }
  },
}
