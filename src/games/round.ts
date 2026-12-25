import type { ArcadeRound } from '../arcade/core/round.ts'
import type { ArcadeFrame } from '../arcade/core/session.ts'
import type { Config, Deck } from '../config.ts'

export interface Player {
  id: string
  name: string
  avatar: number
  points: number
  titles: string[]
  offlineSince: number | null
  expired: boolean
  removed?: boolean
}

export interface Choice {
  id: string
  label: string
}
export interface Outcome {
  delta: number
  afk: boolean
  fast: boolean
  streak: boolean
}
export const bunnyTeams = ['A', 'B'] as const
export type BunnyTeam = typeof bunnyTeams[number]
export type BunnyCardResult = 'correct' | 'pass' | 'wrong'

export interface QuestionView {
  id: string
  kind:
    | 'alta_marea'
    | 'secret_hitler'
    | 'deception'
    | 'codenames'
    | 'wavelength'
    | 'arcade'
    | 'bunny'
    | 'debate'
    | 'final_bet'
    | 'final_quiz'
    | 'infame'
    | 'impostore'
    | 'prefer_vote'
    | 'prefer_speech'
    | 'quiz'
    | 'poll'
    | 'write'
    | 'duel'
    | 'draw'
    | 'guess_choose'
    | 'guess_draw'
    | 'chain_write'
    | 'chain_draw'
    | 'chain_show'
    | 'chain_vote'
    | 'art_vote'
    | 'title_write'
    | 'title_vote'
    | 'meme_write'
    | 'meme_vote'
  stage?: 'night' | 'discussion' | 'vote' | 'tiebreak' | 'speechA' | 'speechB' | 'revote' | 'cavia'
  prompt: string
  options: Choice[]
  index: number
  count: number
  received: number
  expected: number
  selected?: string
  draft?: string
  canRevise?: boolean
  canAnswer: boolean
  noSelf: boolean
  ownOption?: string
  authors?: Record<string, string>
  image?: string
  drawing?: string
  drawings?: Record<string, string>
  actorId?: string
  guessArtist?: boolean
  guessers?: { id: string; guessed: boolean }[]
  guessAttempts?: { playerId: string; correct: boolean; text?: string }[]
  guessFailed?: boolean
  chainInitial?: boolean
  chainSteps?: ChainEntry[]
  captions?: Record<string, string>
  finalRole?: 'finalist' | 'spectator'
  maxBet?: number
  secretRole?: string
  roleInfo?: string
  roleRule?: string
  impostore?: {
    stage: 'clue' | 'discussion' | 'vote' | 'extra_clue' | 'runoff' | 'guess'
    count: number
    clueRound?: { index: number; count: number }
    finalists?: string[]
    word?: string
    revealedRoles?: string[]
    guess?: string
  }
  debate?: {
    stage: 'assign' | 'prepare' | 'speech' | 'verdict'
    criterion: string
    rule: string
    judge: string
    teams: { id: 'A' | 'B'; members: string[]; cards: number; helps: number }[]
    attacking?: 'A' | 'B'
    speaking?: 'A' | 'B'
    exchange: number
    helpTeam?: 'A' | 'B'
    hints?: { attack: string; defense: string }
    finished: boolean
  }
  bunny?: {
    category: string
    stage: 'prepare' | 'play' | 'result'
    team: BunnyTeam
    yourTeam?: BunnyTeam
    suggester?: string
    overview: string
    instruction: string
    restriction: string
    card?: string
    cards?: { label: string; status: BunnyCardResult }[]
    song: boolean
    canUndo: boolean
  }
  tide?: import('./alta_marea.ts').TideView
  parliament?: import('./secret_hitler.ts').ParliamentView
  deception?: import('./deception.ts').DeceptionView
  code?: import('./codenames.ts').CodeView
  wave?: import('./wavelength.ts').WaveView
  arcade?: ArcadeFrame
  detail?: string
  category?: string
  allIn?: boolean
  result?: {
    winners: string[]
    totals: Record<string, number>
    outcomes: Record<string, Outcome>
    forfeit: boolean
  }
}

export type ChainEntry = {
  author: string
  kind: 'phrase' | 'drawing' | 'description'
  value: string
}

// Selection phases validate immediately and pass their state change to the room for confirmation.
export type CommitChoice = (apply: () => void) => void

export interface Round {
  duration: number | undefined
  skipReveal?: boolean
  completeOnExpiry?: boolean
  arcade?: ArcadeRound
  remove?(id: string): void
  next(): boolean
  answer(id: string, choice: string, commit?: CommitChoice, elapsedMs?: number): void | 'screen'
  complete(keepNightTimer?: boolean): boolean
  reveal(): void
  view(id?: string): QuestionView
}

export interface Game {
  title: string
  create(cfg: Config, players: Player[], deck: Deck, legacyRules?: boolean): Round
}
