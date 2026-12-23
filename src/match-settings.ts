import type { Config } from './config.ts'
import { parseTriviaSelection, type TriviaSelection } from './trivia-cards.ts'

const timerLabels: { [K in keyof Config['games']]: Partial<Record<keyof Config['games'][K], string>> } =
  {
    sputtanamento: { answerTimeSec: 'Risposta' },
    trivia: { answerTimeSec: 'Risposta' },
    botta_risposta: { writeTimeSec: 'Scrittura', voteTimeSec: 'Voto' },
    galleria_orrori: {
      drawTimeSec: 'Disegno',
      fakeTitleWriteTimeSec: 'Titolo falso',
      voteTimeSec: 'Voto',
    },
    indovina_parola: { chooseTimeSec: 'Scelta della parola', guessTimeSec: 'Disegno e tentativi' },
    catena_disegni: {
      writeTimeSec: 'Descrizione del disegno',
      drawTimeSec: 'Disegno',
      showTimeSec: 'Presentazione di ogni catena',
      voteTimeSec: 'Voto',
    },
    fabbrica_meme: { writeTimeSec: 'Didascalia', voteTimeSec: 'Voto' },
    preferiresti: {
      standardVoteTimeSec: 'Scelta',
      caviaVoteTimeSec: 'Voto per la Cavia',
      debateSpeechPerPlayerSec: 'Arringa per giocatore',
      debateRevoteTimeSec: 'Voto dopo le arringhe',
    },
    obiezione: {
      assignTimeSec: 'Assegnazione dei ruoli',
      prepareTimeSec: 'Preparazione e aiuti',
      teamTimeSec: 'Tempo totale per squadra e carta',
      verdictTimeSec: 'Verdetto',
    },
    impostore: {
      clueTimeSec: 'Indizio per giocatore',
      discussionTimeSec: 'Discussione',
      voteTimeSec: 'Voto',
      guessTimeSec: 'Ultimo tentativo',
    },
    bunny_hops: { prepareTimeSec: 'Preparazione', turnTimeSec: 'Turno' },
    panico_totale: {},
    infame: {
      nightActionTimeSec: 'Azioni notturne',
      discussionTimeSec: 'Discussione',
      voteTimeSec: 'Voto',
      tiebreakerVoteTimeSec: 'Spareggio',
    },
    finale: { betTimeSec: 'Puntata', answerTimeSec: 'Risposta' },
  }

export type GameId = keyof typeof timerLabels
export const maxTurnsPerRound = 32
export const cardPacks = { bar: 'Da bar', uncensored: 'Senza filtri · 18+', mixed: 'Entrambi · 18+' }
export type CardPack = keyof typeof cardPacks
export type DebateLineup = Record<string, 'judge' | 'A' | 'B'>
export type DebateSettings = Pick<Config['games']['obiezione'], 'target' | 'exchanges' | 'helps'> & {
  pack: CardPack
  lineup: DebateLineup
}
export type RoundSettings = {
  game: GameId
  seconds: Record<string, number>
  turns?: number
  trivia?: TriviaSelection
  debate?: DebateSettings
  bunnyPlus?: boolean
  impostorePack?: CardPack
}
export type MatchSettings = { rounds: RoundSettings[]; revealSec: number; transitionSec?: number }
export type GameSettings = {
  id: GameId
  title: string
  timers: { key: string; label: string; seconds: number }[]
}

export function isGameId(value: unknown): value is GameId {
  return typeof value === 'string' && Object.hasOwn(timerLabels, value)
}

export function gameTimers(cfg: Config, game: GameId): GameSettings['timers'] {
  const rules: Record<string, unknown> = cfg.games[game]
  return Object.entries(timerLabels[game])
    .filter(
      ([key]) => key !== 'fakeTitleWriteTimeSec' || cfg.games.galleria_orrori.variant === 'fake_titles',
    )
    .map(([key, label]) => ({ key, label, seconds: rules[key] as number }))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function isDuration(value: unknown): value is number {
  return typeof value === 'number' && value > 0 && value * 1000 <= Number.MAX_SAFE_INTEGER
}

export function parseImpostorePack(value: unknown): CardPack {
  if (typeof value !== 'string' || !Object.hasOwn(cardPacks, value))
    throw new Error('Mazzo di L’Impostore non valido.')
  return value as CardPack
}

export const debateFields = {
  target: { label: 'Carte per vincere', min: 1, max: 10 },
  exchanges: { label: 'Interventi per squadra e carta', min: 1, max: 3 },
  helps: { label: 'Aiuti per squadra (0 per disattivarli)', min: 0, max: 5 },
}

export function parseDebateSettings(input: unknown, players: string[] = []): DebateSettings {
  if (!isRecord(input)) throw new Error('Impostazioni di Obiezione! non valide.')
  const { pack } = input
  if (pack !== 'bar' && pack !== 'uncensored' && pack !== 'mixed') throw new Error('Mazzo di Obiezione! non valido.')
  const fields = input
  function value(key: keyof typeof debateFields) {
    const { label, min, max } = debateFields[key]
    const n = fields[key]
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max)
      throw new Error(`${label} · scegli da ${min} a ${max}.`)
    return n
  }
  const lineup: DebateLineup = {}
  if (input.lineup !== undefined) {
    if (!isRecord(input.lineup)) throw new Error('Squadre non valide.')
    for (const [id, role] of Object.entries(input.lineup)) {
      if (!players.includes(id) || (role !== 'judge' && role !== 'A' && role !== 'B'))
        throw new Error('Controlla i partecipanti di Obiezione! e riapri le impostazioni.')
      lineup[id] = role
    }
    const roles = Object.values(lineup)
    if (roles.filter((r) => r === 'judge').length > 1) throw new Error('Scegli un solo giudice.')
    const available = Math.max(3, players.length) - roles.length
    if (available < 3 - new Set(roles).size)
      throw new Error('Lascia spazio per un giudice e almeno un giocatore per squadra.')
  }
  return { pack, target: value('target'), exchanges: value('exchanges'), helps: value('helps'), lineup }
}

export function parseMatchSettings(input: unknown, cfg: Config, maxRounds: number, players: string[] = []): MatchSettings {
  if (
    !isRecord(input) ||
    !Array.isArray(input.rounds) ||
    input.rounds.length < 1 ||
    input.rounds.length > maxRounds
  )
    throw new Error(`Scegli da 1 a ${maxRounds} round.`)
  if (!isDuration(input.revealSec))
    throw new Error('Inserisci un tempo positivo per risultati e classifiche.')
  const { transitionSec } = input
  if (transitionSec !== undefined && transitionSec !== 0 && !isDuration(transitionSec))
    throw new Error('Inserisci un tempo pari o superiore a zero per il conto alla rovescia.')
  const rounds = input.rounds.map((round: unknown): RoundSettings => {
    if (!isRecord(round) || !isGameId(round.game) || !isRecord(round.seconds))
      throw new Error('Minigioco non valido.')
    if (round.game === 'bunny_hops' && round.bunnyPlus !== undefined && typeof round.bunnyPlus !== 'boolean')
      throw new Error('Opzione zerochiacchiere+ non valida.')
    const turns = round.turns === undefined ? 1 : round.turns
    if (typeof turns !== 'number' || !Number.isInteger(turns) || turns < 1 || turns > maxTurnsPerRound)
      throw new Error(`Scegli da 1 a ${maxTurnsPerRound} turni per round.`)
    const seconds: Record<string, number> = {}
    for (const { key } of gameTimers(cfg, round.game)) {
      const duration = round.seconds[key]
      if (!isDuration(duration)) throw new Error('Inserisci tempi positivi per tutte le fasi dei round.')
      seconds[key] = duration
    }
    return {
      game: round.game,
      seconds,
      ...(round.turns === undefined ? {} : { turns }),
      ...(round.game === 'bunny_hops' && round.bunnyPlus === true ? { bunnyPlus: true } : {}),
      ...(round.game === 'obiezione'
        ? { debate: parseDebateSettings(round.debate === undefined ? cfg.games.obiezione : round.debate, players) }
        : {}),
      ...(round.game === 'trivia' ? { trivia: parseTriviaSelection(round.trivia) } : {}),
      ...(round.game === 'impostore'
        ? { impostorePack: parseImpostorePack(round.impostorePack === undefined ? cfg.games.impostore.pack : round.impostorePack) }
        : {}),
    }
  })
  return { rounds, revealSec: input.revealSec, transitionSec }
}
