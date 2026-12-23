import { parseWaveSettings, waveMin, waveTeamsMin } from '../match-settings.ts'
import type { Game, Player, QuestionView } from './round.ts'

type Stage = 'card' | 'clue' | 'dial' | 'side' | 'reveal'
type Side = 'left' | 'right'
export interface WaveView {
  stage: Stage
  teams: { label: string; members: string[]; score: number; gain: number }[]
  active: number
  mine?: number
  faces?: string[][]
  spectrum?: string[]
  target?: number
  dial?: number
  side?: Side
  remaining?: number
  tiebreak: boolean
  finished: boolean
}

// Angles run clockwise from the left edge. A boundary belongs to the higher wedge.
export function waveScore(distance: number) {
  return distance <= 4 ? 4 : distance <= 12 ? 3 : distance <= 20 ? 2 : 0
}

const ratings = [
  'Avete inserito la spina?',
  'Provate a spegnere e riaccendere',
  'Soffiate sotto il dispositivo',
  'Niente male!',
  'Ci siete quasi!',
  'Avete vinto!',
  'Sulla stessa lunghezza d’onda!',
  'Menti galattiche!',
  '🤯 🤯 🤯',
]

export const wavelength: Game = {
  title: 'Wavelength',
  create(cfg, players, deck, legacyTimers = false) {
    if (players.length < waveMin) throw new Error('Wavelength richiede almeno 2 giocatori.')
    const rules = cfg.games.wavelength
    const { mode, language, pack, timed } = parseWaveSettings(rules)
    const coop = mode === 'coop' || players.length < waveTeamsMin
    const draw = deck.wavelength[pack]
    const shuffled = [...players]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = deck.randomness.integer(i + 1)
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }
    const teams = (coop ? ['Insieme'] : ['Corallo', 'Azzurri']).map((label, i) => ({
      label,
      members: shuffled.filter((_, n) => coop || n % 2 === i),
      score: i,
      gain: 0,
      cursor: 0,
    }))
    let active = 0
    let hand = 0
    let remaining = 7
    let extraTurns = 0
    let idleHands = 0
    let repeat = false
    let finished = false
    let stage: Stage = 'card'
    let nextStage: Stage = 'card'
    let questionId = ''
    let psychic: Player
    let faces: string[][]
    let face = 0
    let target: number
    let dial = 90
    let moved = false
    let side: Side | undefined
    let confirmed = false
    let summary = ''
    let detail = ''
    let result: QuestionView['result']

    function deal() {
      if (hand && !coop && !repeat) active = 1 - active
      repeat = false
      hand++
      for (const team of teams) team.gain = 0
      const team = teams[active]
      do {
        psychic = team.members[team.cursor++ % team.members.length]
      } while (psychic.expired && team.members.some((p) => !p.expired))
      faces = [draw()[language], draw()[language]]
      face = 0
      dial = 90
      moved = false
      side = undefined
      result = undefined
      detail = ''
    }
    const tooFew = () => teams.some((t) => t.members.filter((p) => !p.expired).length < waveMin)
    function canPlay(id?: string) {
      if (!id || confirmed || stage === 'reveal') return false
      if (stage === 'card' || stage === 'clue') return id === psychic.id && !psychic.expired
      const team = teams[stage === 'dial' ? active : 1 - active]
      return team.members.some((p) => p.id === id && !p.expired && p !== psychic)
    }

    function finish(winners: Player[], message: string, forfeit = false) {
      finished = true
      summary = message
      result!.forfeit = forfeit
      result!.winners = winners.map((p) => p.id)
      for (const player of players) {
        const delta = winners.includes(player) && !player.expired ? 300 : 0
        player.points += delta
        result!.outcomes[player.id] = { delta, fast: false, afk: false, streak: false }
      }
    }

    function score() {
      const team = teams[active]
      const other = teams[1 - active]
      const points = moved ? waveScore(Math.abs(target - dial)) : 0
      idleHands = moved ? 0 : idleHands + 1
      team.gain = coop && points === 4 ? 3 : points
      team.score += team.gain
      summary = !moved
        ? 'Nessuna posizione scelta'
        : points === 4
          ? 'Centro!'
          : points
            ? 'Bersaglio colpito!'
            : 'Fuori bersaglio'
      if (coop) {
        if (points === 4) detail = 'Una carta bonus!'
        else remaining--
        if (!remaining) {
          const rating = ratings[Math.min(8, Math.floor(Math.max(0, team.score - 1) / 3))]
          finish(team.score >= 16 ? players : [], rating)
          detail = team.score >= 16 ? '+300 punti a tutti' : 'Servivano 16 punti per vincere.'
        }
        return
      }
      if (moved && points !== 4 && side === (target < dial ? 'left' : 'right')) {
        other.gain = 1
        other.score++
      }
      if (idleHands >= 2) {
        finish([], 'Partita interrotta per inattività', true)
        return
      }
      if (extraTurns && --extraTurns > 0) {
        detail = 'Spareggio · resta una mano'
        return
      }
      if (Math.max(team.score, other.score) >= 10) {
        if (team.score === other.score) {
          extraTurns = 2
          detail = 'Parità! Spareggio di una mano a testa.'
        } else {
          const winner = team.score > other.score ? team : other
          finish(winner.members, 'Vittoria · ' + winner.label)
          detail = '+300 punti a ogni vincitore'
        }
      } else if (points === 4 && team.score < other.score) {
        repeat = true
        detail = 'Recupero! Gioca ancora la squadra ' + team.label + '.'
      }
    }

    function prompt(id?: string) {
      switch (stage) {
        case 'card':
          return id === psychic.id ? 'Scegli una faccia' : psychic.name + ' sceglie la carta'
        case 'clue':
          return id === psychic.id ? 'Dai un indizio a voce' : 'Ascoltate ' + psychic.name
        case 'dial':
          return coop ? 'Dove si trova il centro?' : teams[active].label + ' al quadrante'
        case 'side':
          return teams[1 - active].label + ' · Sinistra o destra?'
        case 'reveal':
          return summary
      }
    }

    return {
      get duration() {
        if (!legacyTimers && (!timed || stage === 'card' || stage === 'clue')) return undefined
        return stage === 'card'
          ? rules.cardTimeSec
          : stage === 'clue'
            ? rules.clueTimeSec
            : stage === 'dial'
              ? rules.dialTimeSec
              : rules.sideTimeSec
      },
      get skipReveal() {
        return stage !== 'reveal'
      },
      completeOnExpiry: true,
      next() {
        if (finished || (!legacyTimers && hand && tooFew())) return false
        stage = nextStage
        confirmed = false
        questionId = deck.randomness.uuid()
        if (stage === 'card') deal()
        // Allow a partly visible centre at either end of the semicircle.
        if (stage === 'clue') target = deck.randomness.integer(187) - 3
        return true
      },
      answer(id, value, commit = (apply) => apply()) {
        if (!canPlay(id)) throw new Error('Non è il tuo turno.')
        if (stage === 'card' && (value === '0' || value === '1')) {
          return commit(() => {
            face = Number(value)
            confirmed = true
          })
        } else if (stage === 'dial' && /^move:\d{1,3}$/.test(value) && Number(value.slice(5)) <= 180) {
          dial = Number(value.slice(5))
          moved = true
          return
        } else if (stage === 'dial' && value === 'lock') moved = true
        else if (stage === 'side' && (value === 'left' || value === 'right')) {
          return commit(() => {
            if (confirmed) return
            side = value
            confirmed = true
          })
        } else if (stage !== 'clue' || value !== 'clue') throw new Error('Scelta non valida.')
        confirmed = true
      },
      complete() {
        return confirmed || tooFew() || (psychic.expired && (stage === 'card' || stage === 'clue'))
      },
      reveal() {
        if (stage === 'reveal') return
        if (!tooFew()) {
          if (!legacyTimers && psychic.expired && (stage === 'card' || stage === 'clue')) {
            repeat = true
            nextStage = 'card'
            return
          }
          if (stage === 'card') {
            nextStage = 'clue'
            return
          }
          if (stage === 'clue' && !psychic.expired) {
            nextStage = 'dial'
            return
          }
          if (stage === 'dial' && !coop && moved) {
            nextStage = 'side'
            return
          }
        }
        result = { winners: [], totals: {}, outcomes: {}, forfeit: false }
        if (tooFew()) finish([], 'Giocatori insufficienti', true)
        else score()
        stage = 'reveal'
        nextStage = 'card'
      },
      view(id) {
        const mine = teams.findIndex((t) => t.members.some((p) => p.id === id))
        const enabled = canPlay(id)
        return {
          kind: 'wavelength',
          id: questionId,
          actorId: psychic.id,
          prompt: prompt(id),
          detail,
          index: hand,
          count: 1,
          options: [],
          noSelf: false,
          canAnswer: enabled,
          canRevise: !legacyTimers && enabled && (stage === 'card' || stage === 'side'),
          received: 0,
          expected: 1,
          result,
          wave: {
            stage,
            active,
            mine: mine < 0 ? undefined : mine,
            teams: teams.map(({ label, members, score, gain }) => ({
              label,
              members: members.map((p) => p.name),
              score,
              gain,
            })),
            remaining: coop ? remaining : undefined,
            tiebreak: extraTurns > 0,
            finished,
            faces: stage === 'card' && enabled ? faces : undefined,
            spectrum: stage === 'card' ? undefined : faces[face],
            target:
              (stage === 'clue' && enabled) || (stage === 'reveal' && !result?.forfeit)
                ? target
                : undefined,
            dial:
              stage === 'dial' || stage === 'side' || (stage === 'reveal' && moved) ? dial : undefined,
            side,
          },
        }
      },
    }
  },
}
