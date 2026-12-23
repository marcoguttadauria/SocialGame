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

export interface QuestionView {
  id: string
  kind:
    | 'arcade'
    | 'bunny'
    | 'final_bet'
    | 'final_quiz'
    | 'infame'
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
  guessArtist?: boolean
  chainSteps?: ChainEntry[]
  captions?: Record<string, string>
  finalRole?: 'finalist' | 'spectator'
  maxBet?: number
  secretRole?: string
  roleInfo?: string
  roleRule?: string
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
    song: boolean
    canUndo: boolean
  }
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
  duration: number
  skipReveal?: boolean
  arcade?: ArcadeRound
  next(): boolean
  answer(id: string, choice: string, commit?: CommitChoice): void | 'screen'
  complete(keepNightTimer?: boolean): boolean
  reveal(): void
  view(id?: string): QuestionView
}

export interface Game {
  title: string
  create(cfg: Config, players: Player[], deck: Deck): Round
}
