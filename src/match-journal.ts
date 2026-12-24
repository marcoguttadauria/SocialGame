import type { Profile } from './player-media.ts'
import type { ArcadeInput } from './arcade/core/session.ts'
import type { ArcadeGame } from './arcade/core/round.ts'
import { liveRandomness, type Config, type GameRandomness } from './config.ts'
import { Room, type EndMatch, type Kick, type PauseCommand, type HostCommand } from './room.ts'

export type Action =
  | Kick
  | { type: 'screen_lost' | 'screen_back' | 'restart' }
  | PauseCommand
  | EndMatch
  | { type: 'join'; name: string }
  | { type: 'resume'; token: string }
  | { type: 'ready' | 'test_ready'; id: string }
  | {
      type: 'answer' | 'test_answer'
      id: string
      question: string
      choice: string | null
      draft?: boolean
    }
  | { type: 'profile'; id: string; profile: Profile | null }
  | { type: 'photo'; photo: string }
  | { type: 'react'; id: string; button: string }
  | { type: 'leave' | 'disconnect'; id: string }
  | { type: 'tick' | 'start' | 'replay' | 'reset' | 'reopen_without_host' }
  | { type: 'manage'; id: string; command: HostCommand }
  | { type: 'test_start'; game: string; connected?: boolean }
  | { type: 'arcade_input' | 'test_arcade_input'; id: string; input: ArcadeInput }
  | { type: 'test_advance' | 'test_end' }

const eventVersion = 7
export type MatchEvent = {
  action: Action
  time: number
  draws: (string | number)[]
  version?: 1 | 2 | 3 | 4 | 5 | 6 | typeof eventVersion
}

export type Checkpoint = ReturnType<Room['checkpoint']>

// Rounds keep private state in closures. Replay accepted commands with the same clock and draws.
export class MatchJournal {
  readonly room: Room
  private eventDraws: MatchEvent['draws'] = []
  private readDraw = 0
  private restoring = false
  private record: (event: MatchEvent, lobby?: Checkpoint) => void
  private readonly defaults: Config

  constructor(
    cfg: Config,
    record: MatchJournal['record'],
    options?: {
      randomness?: GameRandomness
      game?: ArcadeGame
    },
  ) {
    this.record = record
    this.defaults = structuredClone(cfg)
    const source = options?.randomness ?? liveRandomness
    this.room = new Room(
      cfg,
      {
        uuid: () => this.draw(source.uuid),
        integer: (max) => this.draw(() => source.integer(max)),
        fraction: () => this.draw(source.fraction),
      },
      options?.game,
    )
  }

  replay({ action, time, draws, version }: MatchEvent) {
    const timers = this.room.cfg.match.timers
    const transition = timers.transitionSec
    this.restoring = true
    try {
      this.eventDraws = draws
      this.readDraw = 0
      if ((version ?? 0) < 2) timers.transitionSec = 0
      this.apply(action, time, version ?? 0)
    } finally {
      timers.transitionSec = transition
      this.restoring = false
    }
  }

  private draw<T extends string | number>(generate: () => T): T {
    if (this.restoring) {
      if (this.readDraw >= this.eventDraws.length) throw new Error('Dati della partita incompleti.')
      return this.eventDraws[this.readDraw++] as T
    }
    const draw = generate()
    this.eventDraws.push(draw)
    return draw
  }

  private apply(action: Action, now: number, version: number = eventVersion) {
    const keepNightTimer = version === 0
    const withSurprises = version >= 3
    // Keep the rules used when a replayed match or test started, even after newer events arrive.
    const startsMatch =
      action.type === 'start' ||
      action.type === 'test_start' ||
      (action.type === 'manage' && action.command.type === 'start')
    if (action.type === 'disconnect' && version >= 7) return this.room.connectionLost(now, action.id)
    if (!startsMatch) return this.applyAction(action, now, keepNightTimer, withSurprises)
    if (version >= 7 && this.room.phase === 'LOBBY' && action.type !== 'test_start') {
      if (this.room.active.length !== this.room.members.length)
        throw new Error('Attendi tutti i giocatori o rimuovi gli assenti.')
    }
    const previous = this.room.useLegacyRoundRules
    const previousImpostore = this.room.useLegacyImpostoreRules
    const previousWaveTimers = this.room.useLegacyWaveTimers
    this.room.useLegacyRoundRules = version < 4
    this.room.useLegacyImpostoreRules = version < 5
    this.room.useLegacyWaveTimers = version < 6
    try {
      return this.applyAction(action, now, keepNightTimer, withSurprises)
    } catch (error) {
      this.room.useLegacyRoundRules = previous
      this.room.useLegacyImpostoreRules = previousImpostore
      this.room.useLegacyWaveTimers = previousWaveTimers
      throw error
    }
  }

  private applyAction(action: Action, now: number, keepNightTimer: boolean, withSurprises: boolean) {
    switch (action.type) {
      case 'restart':
        this.room.connectionLost(now)
        for (const member of this.room.active) this.room.connectionLost(now, member.id)
        return
      case 'screen_lost':
        return this.room.connectionLost(now)
      case 'screen_back':
        this.room.screenMissing = false
        return
      case 'kick':
        return this.room.kick(action)
      case 'tick':
        return this.room.tick(now)
      case 'start':
        return this.room.start(now, withSurprises)
      case 'test_start':
        return this.room.startTest(action.game, now, action.connected)
      case 'test_advance':
        return this.room.advanceTest(now)
      case 'test_end':
        return this.room.endTest()
      case 'arcade_input':
      case 'test_arcade_input':
        return this.room.arcadeInput(action.id, action.input, now, action.type === 'test_arcade_input')
      case 'test_ready':
        if (!this.room.virtualTest) throw new Error('Modalità test non attiva.')
        return this.room.ready(action.id, now)
      case 'ready':
        return this.room.ready(action.id, now)
      case 'test_answer':
        if (!this.room.virtualTest) throw new Error('Modalità test non attiva.')
        return this.room.answer(
          action.id,
          action.question,
          action.choice,
          now,
          action.draft,
          keepNightTimer,
        )
      case 'pause':
      case 'unpause':
        return this.room.setPause(action, now)
      case 'end_match':
        return this.room.endMatch(action.matchNumber)
      case 'replay':
        return this.room.replay()
      case 'reopen_without_host':
        return this.room.reopenWithoutHost()
      case 'reset':
        return this.room.resetConfig(structuredClone(this.defaults))
      case 'manage':
        return this.room.manage(action.id, action.command, now, withSurprises)
      case 'join':
        return this.room.join(action.name)
      case 'resume':
        return this.room.resume(action.token, now)
      case 'answer':
        return this.room.answer(
          action.id,
          action.question,
          action.choice,
          now,
          action.draft,
          keepNightTimer,
        )
      case 'profile':
        return this.room.setProfile(action.id, action.profile)
      case 'photo':
        return this.room.addPhoto(action.photo)
      case 'react':
        return this.room.react(action.id, action.button, now)
      case 'leave':
        return this.room.leave(action.id)
      case 'disconnect':
        return this.room.disconnect(action.id, now)
    }
  }

  run(action: Action, time: number) {
    const starting =
      this.room.phase === 'LOBBY' &&
      (action.type === 'start' || (action.type === 'manage' && action.command.type === 'start'))
    const lobby = starting ? structuredClone(this.room.checkpoint()) : undefined
    this.eventDraws = []
    const result = this.apply(action, time)
    if (result !== false) {
      const event: MatchEvent = { action, time, draws: this.eventDraws, version: eventVersion }
      this.record(event, lobby)
    }
    return result
  }
}
