import { parseProfile, type Profile } from './player-media.ts'
import { arcadeGame, type ArcadeGame } from './arcade/core/round.ts'
import type { ArcadeInput, FinishReason } from './arcade/core/session.ts'
import { definition as panicoTotale } from './arcade/panico_totale/index.ts'
import { bunnyHops } from './games/bunny_hops.ts'
import { createFlash, flashPlan } from './flash.ts'
import { finale } from './games/finale.ts'
import { infame } from './games/infame.ts'
import { impostore } from './games/impostore.ts'
import { obiezione } from './games/obiezione.ts'
import { altaMarea } from './games/alta_marea.ts'
import { secretHitler } from './games/secret_hitler.ts'
import { deception } from './games/deception.ts'
import { codenames } from './games/codenames.ts'
import { wavelength } from './games/wavelength.ts'
import { preferiresti } from './games/preferiresti.ts'
import { createDeck, liveRandomness, type Config, type GameRandomness } from './config.ts'
import type { Game, Player, Round } from './games/round.ts'
import { fabbricaMeme } from './games/fabbrica_meme.ts'
import { galleria } from './games/galleria.ts'
import { indovinaParola } from './games/indovina_parola.ts'
import { catenaDisegni } from './games/catena_disegni.ts'
import { bottaRisposta } from './games/botta_risposta.ts'
import { sputtanamento } from './games/sputtanamento.ts'
import { trivia } from './games/trivia.ts'
import { triviaOptions, triviaQuestionCount } from './trivia-cards.ts'
import { deceptionMax, parseDeceptionSettings, parseCodeSettings, tideMin, waveMin, parseWaveSettings, playerLimitError, gameTimers, isGameId, parseImpostorePack, parseMatchSettings, type GameId, type RoundSettings, type MatchSettings } from './match-settings.ts'

const games = {
  sputtanamento,
  trivia,
  botta_risposta: bottaRisposta,
  galleria_orrori: galleria,
  indovina_parola: indovinaParola,
  catena_disegni: catenaDisegni,
  fabbrica_meme: fabbricaMeme,
  alta_marea: altaMarea,
  secret_hitler: secretHitler,
  deception,
  codenames,
  wavelength,
  preferiresti,
  obiezione,
  bunny_hops: bunnyHops,
  panico_totale: arcadeGame(panicoTotale),
  infame,
  impostore,
  finale,
} satisfies Record<GameId, Game>
type Phase = 'LOBBY' | 'ROUND_INTRO' | 'PHASE_PLAY' | 'PHASE_REVEAL' | 'ROUND_SCOREBOARD' | 'FLASH' | 'GAME_OVER'

type Member = Player & { token: string; reactionAt: number; profile?: Profile }
export type EndMatch = { type: 'end_match'; matchNumber: number }
export type PauseCommand = { type: 'pause' | 'unpause'; matchNumber: number }
export type Kick = { type: 'kick'; target: string; matchNumber: number }
export type HostCommand = Kick | PauseCommand | EndMatch | { type: 'start' | 'replay' } | { type: 'match_settings'; settings: unknown }

export class Room {
  cfg: Config
  members: Member[] = []
  phase: Phase = 'LOBBY'
  deadline = 0
  pausedAt: number | null = null
  interrupted = false
  screenMissing = false
  // Keep the seated players intact while frozen. Games may replace an offline actor on view().
  private missing = new Set<string>()
  private rosterChanged = false
  private phaseDurationMs = 0
  private matchNumber = 0
  roundIndex = 0
  private turnNumber = 1
  useLegacyRoundRules = false
  useLegacyImpostoreRules = false
  useLegacyWaveTimers = false
  round?: Round
  deck: ReturnType<typeof createDeck>
  private photos: string[] = []
  get photoCount() { return this.photos.length }
  testGame?: string
  virtualTest = false
  readyPlayers = new Set<string>()
  private readonly privateTestGame?: ArcadeGame
  private hostId?: string
  private settings?: MatchSettings
  private surprises?: ReturnType<typeof flashPlan>
  private flash?: ReturnType<typeof createFlash>
  private drafts = new Map<string, { choice: string; apply: () => void }>()

  constructor(cfg: Config, randomness: GameRandomness = liveRandomness, privateTestGame?: ArcadeGame) {
    this.cfg = cfg
    this.privateTestGame = privateTestGame
    this.deck = createDeck(randomness)
  }

  // Only lobby and podium have no live round closures to reconstruct.
  checkpoint() {
    if (this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') throw new Error('Partita in corso.')
    return {
      phase: this.phase, members: this.members, hostId: this.hostId, settings: this.settings,
      matchNumber: this.matchNumber, roundIndex: this.roundIndex, turnNumber: this.turnNumber,
      piles: this.deck.piles, deceptionSolver: this.deck.deceptionSolver,
      photos: this.phase === 'LOBBY' ? this.photos : [],
    }
  }

  restoreCheckpoint(saved: ReturnType<Room['checkpoint']>) {
    this.phase = saved.phase
    this.members = saved.members
    this.hostId = saved.hostId
    this.settings = saved.settings
    this.matchNumber = saved.matchNumber
    this.roundIndex = saved.roundIndex
    this.turnNumber = saved.turnNumber
    this.photos = saved.photos
    this.deck = createDeck(this.deck.randomness, saved.piles)
    this.deck.deceptionSolver = saved.deceptionSolver
    for (const photo of this.photos) this.deck.addPhoto(photo)
  }

  get active() {
    return this.members.filter((m) => m.offlineSince === null && !this.missing.has(m.id))
  }
  private get gameId() {
    return this.testGame ?? this.roundOrder[this.roundIndex]
  }
  get game() {
    if (this.privateTestGame && this.testGame === this.privateTestGame.key) return this.privateTestGame
    return games[this.gameId as GameId]
  }
  private get roundOrder() {
    return this.settings?.rounds.map((round) => round.game) ?? (this.cfg.match.roundOrder as GameId[])
  }
  private get minPlayers() {
    if (this.roundOrder.includes('secret_hitler')) return Math.max(5, this.cfg.match.minPlayers)
    if (this.cfg.match.minPlayers !== 4) return this.cfg.match.minPlayers
    return Math.max(...this.roundOrder.map(game => game === 'codenames' ? 2 : game === 'alta_marea' ? tideMin :
      game === 'wavelength' ? waveMin : game === 'obiezione' ? 3 : 4))
  }
  private get maxRounds() {
    return Math.max(32, this.cfg.match.roundOrder.length)
  }
  private get manualResults() {
    return this.gameId === 'secret_hitler' || this.gameId === 'deception' || this.gameId === 'codenames' || (this.gameId === 'wavelength' && !this.useLegacyWaveTimers)
  }
  private get revealSec() {
    if (this.manualResults) return 0
    return (!this.testGame ? this.settings?.revealSec : undefined) ?? this.cfg.match.timers.revealPerItemSec
  }
  private get resultConfirmation() {
    if (!this.manualResults || this.deadline ||
        (this.phase !== 'PHASE_REVEAL' && this.phase !== 'ROUND_SCOREBOARD')) return
    const q = this.round!.view()
    const scoreboard = this.phase === 'ROUND_SCOREBOARD'
    const online = this.active
    const player = (!scoreboard && online.find(p => p.id === q.actorId)) ||
      online.find(p => p.id === this.hostId) || online[0]
    if (!player) return
    return {
      id: this.phase + ':' + q.id,
      actorId: player.id,
      label: scoreboard ? 'Continua' : q.wave && !q.wave.finished ? 'Prossima mano' :
        this.turnNumber < this.turnCount ? 'Prossimo turno' : 'Mostra classifica',
    }
  }
  private get transitionSec() {
    return this.testGame ? 0 : (this.settings?.transitionSec ?? this.cfg.match.timers.transitionSec)
  }
  private get turnCount() {
    return (this.testGame ? undefined : this.settings?.rounds[this.roundIndex]?.turns) ?? 1
  }
  private get roundConfig(): Config {
    const round = this.settings?.rounds[this.roundIndex]
    const games = this.useLegacyRoundRules
      ? {
          ...this.cfg.games,
          catena_disegni: { ...this.cfg.games.catena_disegni, showTimeSec: 12 },
          preferiresti: {
            ...this.cfg.games.preferiresti,
            standardVoteTimeSec: 12,
            caviaVoteTimeSec: 10,
            debateRevoteTimeSec: 10,
          },
        }
      : this.cfg.games
    if (!round || this.testGame) return games === this.cfg.games ? this.cfg : { ...this.cfg, games }
    return {
      ...this.cfg,
      games: {
        ...games,
        [round.game]: {
          ...games[round.game],
          ...round.seconds,
          ...(round.game === 'bunny_hops' ? { bunnyPlus: round.bunnyPlus === true } : {}),
          ...(round.tideMode ? { mode: round.tideMode } : {}),
          ...round.deception,
          ...round.code,
          ...round.wave,
          ...round.trivia,
          ...round.debate,
          ...(round.impostorePack ? { pack: round.impostorePack } : {}),
        },
      },
    }
  }

  manage(id: string, command: HostCommand, now: number, withSurprises = true) {
    if (this.virtualTest || id !== this.hostId || !this.active.some((member) => member.id === id))
      throw new Error('Solo l’host può gestire la partita.')
    switch (command.type) {
      case 'pause':
      case 'unpause':
        return this.setPause(command, now)
      case 'kick':
        if (command.target === id) throw new Error('Non puoi rimuovere te stesso.')
        return this.kick(command)
      case 'start':
        return this.start(now, withSurprises)
      case 'end_match':
        return this.endMatch(command.matchNumber)
      case 'replay':
        return this.replay()
      case 'match_settings':
        if (this.phase !== 'LOBBY') throw new Error('Le impostazioni si possono cambiare solo in lobby.')
        const settings = parseMatchSettings(command.settings, this.cfg, this.maxRounds, this.members.map((p) => p.id))
        this.checkPlayerLimits(settings.rounds.map(round => round.game), settings)
        this.settings = settings
    }
  }

  setPause(command: PauseCommand, now: number) {
    if ((this.virtualTest && !this.round?.arcade) || this.phase === 'LOBBY' || this.phase === 'GAME_OVER' ||
        command.matchNumber !== this.matchNumber) throw new Error('Pausa non disponibile.')
    if (this.phase === 'PHASE_PLAY' && this.round?.arcade) this.tick(now)
    const arcade = this.phase === 'PHASE_PLAY' ? this.round?.arcade : undefined
    if (command.type === 'pause' && this.pausedAt === null) {
      arcade?.advanceTo(this.arcadeElapsed(now), true)
      arcade?.pause(true)
      this.pausedAt = now
    } else if (command.type === 'unpause' && this.pausedAt !== null) {
      if (this.interrupted && (this.screenMissing || this.active.length !== this.members.length))
        throw new Error('Attendi lo schermo e tutti i giocatori oppure rimuovi chi ha lasciato.')
      this.interrupted = false
      arcade?.pause(false)
      if (this.deadline) this.deadline += now - this.pausedAt
      this.pausedAt = null
      const changed = this.rosterChanged
      this.rosterChanged = false
      if (changed && this.members.length < 2) {
        this.flash = undefined
        this.enter('GAME_OVER', now)
        return
      }
      if (changed && this.phase === 'PHASE_PLAY' && this.round?.complete()) {
        if (arcade) this.finishArcade('complete', now)
        else this.reveal(now)
        return
      }
      this.startIfReady(now)
      this.completeAfterExpiry(now)
    }
  }

  resetConfig(cfg: Config) {
    if (this.phase !== 'LOBBY') throw new Error('Ripristino disponibile solo in lobby.')
    this.cfg = cfg
    this.settings = undefined
  }

  join(input: string) {
    if (this.testGame) throw new Error('Partita in modalità test.')
    if (this.phase !== 'LOBBY') throw new Error('Partita in corso. Aspetta la prossima lobby.')
    if (this.members.length >= this.cfg.match.maxPlayers) throw new Error('La stanza è piena.')
    const name = input.normalize().trim().replace(/\s+/gu, ' ')
    if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._’-]{0,15}$/u.test(name))
      throw new Error('Usa da 1 a 16 lettere o numeri.')
    if (this.members.some((m) => m.name.toLowerCase() === name.toLowerCase()))
      throw new Error('Nome già preso. Scegline un altro.')
    const avatar = Array.from({ length: this.cfg.match.maxPlayers }, (_, i) => i).find(
      (i) => !this.members.some((m) => m.avatar === i),
    )!
    const member: Member = {
      name,
      avatar,
      id: this.deck.randomness.uuid(),
      token: this.deck.randomness.uuid(),
      points: 0,
      titles: [],
      offlineSince: null,
      reactionAt: 0,
      expired: false,
    }
    this.members.push(member)
    this.hostId ??= member.id
    return member
  }

  resume(token: string, now: number) {
    this.tick(now)
    const member = this.members.find((m) => !m.expired && m.token === token)
    if (!member) throw new Error('Sessione scaduta. Rientra dalla lobby.')
    if (member.offlineSince !== null && !this.interrupted) this.arcadePresence(member.id, true, now)
    member.offlineSince = null
    this.missing.delete(member.id)
    this.hostId ??= member.id
    return member
  }

  get playing() {
    return !this.testGame && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER'
  }

  // A transport failure reserves the seat. Only an explicit removal retires it.
  connectionLost(now: number, id?: string) {
    if (!this.playing) {
      if (id) this.disconnect(id, now)
      return
    }
    const member = id ? this.active.find(p => p.id === id) : undefined
    if (id && !member) return
    if (this.pausedAt === null) this.setPause({ type: 'pause', matchNumber: this.matchNumber }, now)
    this.interrupted = true
    if (member) this.missing.add(member.id)
    else this.screenMissing = true
  }

  kick(command: Kick) {
    const member = this.members.find(p => p.id === command.target)
    if (!member || this.testGame || command.matchNumber !== this.matchNumber ||
        (this.phase !== 'LOBBY' && (this.pausedAt === null || this.members.length < 2)))
      throw new Error('Rimozione non disponibile.')
    if (this.playing) this.rosterChanged = true
    if (this.phase === 'PHASE_PLAY') {
      this.round?.remove?.(member.id)
      for (const [id, draft] of this.drafts)
        if (draft.choice.split(',').includes(member.id)) this.drafts.delete(id)
    }
    this.missing.delete(member.id)
    member.expired = true
    member.removed = true
    member.offlineSince = this.pausedAt ?? 0
    this.round?.arcade?.presence(member.id, false)
    this.readyPlayers.delete(member.id)
    this.drafts.delete(member.id)
    this.members = this.members.filter(p => p !== member)
    if (member.id === this.hostId) this.hostId = this.active[0]?.id
  }

  disconnect(id: string, now: number) {
    const member = this.members.find((p) => p.id === id)
    if (member && member.offlineSince === null) {
      if (this.round?.arcade) this.tick(now)
      member.offlineSince = now
      this.arcadePresence(id, false, now)
      if (this.phase === 'PHASE_PLAY' && this.round?.arcade?.onlineCount() === 0)
        this.finishArcade('empty', now)
      else this.startIfReady(now)
    }
  }

  leave(id: string) {
    if (this.phase !== 'LOBBY') throw new Error('La partita è già iniziata.')
    this.members = this.members.filter((m) => m.id !== id)
    if (id === this.hostId) this.hostId = this.active[0]?.id
  }

  setProfile(id: string, value: unknown) {
    const member = this.active.find(p => p.id === id)
    if (!member || this.phase !== 'LOBBY' || this.testGame)
      throw new Error('Puoi modificare il profilo solo nella lobby.')
    const profile = parseProfile(value)
    if (typeof profile === 'string' && !this.cfg.meta.allowCustomLobbyPhotos)
      throw new Error('Caricamento foto disattivato.')
    member.profile = profile ?? undefined
  }

  addPhoto(photo: unknown) {
    if (this.phase !== 'LOBBY' || !this.cfg.meta.allowCustomLobbyPhotos)
      throw new Error('Caricamento non disponibile.')
    if (this.photoCount >= 16) throw new Error('Massimo 16 foto per partita.')
    if (
      typeof photo !== 'string' ||
      photo.length > 45000 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo)
    )
      throw new Error('Foto non valida.')
    this.deck.addPhoto(photo)
    this.photos.push(photo)
  }

  private enter(phase: Phase, now: number, seconds?: number) {
    this.drafts.clear()
    this.pausedAt = null
    this.phase = phase
    this.phaseDurationMs = (seconds ?? 0) * 1000
    this.deadline = seconds ? now + this.phaseDurationMs : 0
  }

  private deceptionSeats(settings?: MatchSettings) {
    const fallback = parseDeceptionSettings(this.cfg.games.deception)
    if (!settings) return deceptionMax(fallback)
    return settings.rounds.some(round => round.game === 'deception' && deceptionMax(round.deception ?? fallback) === 12) ? 12 : 14
  }

  private checkPlayerLimits(order: string[], settings = this.settings) {
    const seats = this.deceptionSeats(settings)
    for (const game of order) {
      const error = playerLimitError(game, this.members.length, this.active.length, seats)
      if (error) throw new Error(error)
    }
  }

  start(now: number, withSurprises = true) {
    if (this.phase !== 'LOBBY') throw new Error('Partita già in corso.')
    if (this.active.length < this.minPlayers) throw new Error('Giocatori insufficienti.')
    this.checkPlayerLimits(this.roundOrder)
    this.matchNumber++
    if (withSurprises) this.surprises = flashPlan(this.roundOrder.length, this.deck.randomness)
    this.intro(now)
  }

  startTest(game: string, now: number, connected = false) {
    const selected = this.privateTestGame?.key === game
      ? this.privateTestGame
      : isGameId(game) ? games[game] : undefined
    const arcade = !!selected && 'key' in selected
    if (!selected || (connected && !arcade)) throw new Error('Minigioco non valido.')
    if (connected) {
      if (this.phase !== 'LOBBY' || this.active.length < this.cfg.match.minPlayers)
        throw new Error('Giocatori insufficienti o partita già in corso.')
    } else {
      if (!this.virtualTest && (this.phase !== 'LOBBY' || this.members.length))
        throw new Error('La modalità test richiede una lobby vuota.')
      const count = Math.max(game === 'secret_hitler' ? 5 : 4, this.cfg.match.minPlayers)
      const error = playerLimitError(game, count, count, this.deceptionSeats())
      if (error) throw new Error(error)
      if (count > this.cfg.match.maxPlayers) throw new Error('Troppi giocatori per questa stanza.')
      if (this.virtualTest && this.members.length !== count) this.endTest()
      if (!this.virtualTest) {
        for (let i = 1; i <= count; i++) this.join(`Test ${i}`)
      }
    }
    this.virtualTest = !connected
    this.testGame = game
    if (arcade) this.matchNumber++
    this.roundIndex = 0
    for (const member of this.members) { member.points = 0; member.titles = [] }
    this.intro(now)
  }

  advanceTest(now: number) {
    if (!this.testGame) throw new Error('Avanzamento non disponibile.')
    if (this.phase === 'ROUND_INTRO') {
      this.beginRound(now)
      return
    }
    if (!this.deadline && this.manualResults && this.pausedAt === null) {
      if (this.phase === 'PHASE_PLAY') return this.reveal(now)
      if (this.phase === 'PHASE_REVEAL') return this.beginRound(now)
      if (this.phase === 'ROUND_SCOREBOARD') return this.nextRound(now)
    }
    if (!this.deadline) throw new Error('Avanzamento non disponibile.')
    if (this.phase === 'PHASE_PLAY' && this.round?.arcade) {
      this.tickArcade(now)
      if (this.phase === 'PHASE_PLAY') this.finishArcade('skipped', now)
      return
    }
    this.deadline = now
    this.tick(now)
  }

  endTest() {
    if (!this.testGame) throw new Error('Modalità test non attiva.')
    if (!this.virtualTest) return this.returnToLobby()
    this.testGame = undefined
    this.virtualTest = false
    this.members = []
    this.hostId = undefined
    this.round = undefined
    this.roundIndex = 0
    this.enter('LOBBY', 0)
  }

  private intro(now: number) {
    this.turnNumber = 1
    this.createTurn()
    this.readyPlayers.clear()
    this.enter('ROUND_INTRO', now)
  }

  private createTurn() {
    const legacyRules = this.gameId === 'wavelength' ? this.useLegacyWaveTimers :
      this.gameId === 'impostore' ? this.useLegacyImpostoreRules : this.useLegacyRoundRules
    this.round = this.game.create(this.roundConfig, this.active, this.deck, legacyRules)
  }

  private beginRound(now: number) {
    const delay = this.phase === 'ROUND_INTRO' || this.gameId === 'alta_marea' || this.gameId === 'wavelength' || this.gameId === 'codenames' || this.gameId === 'deception' || this.gameId === 'secret_hitler' ? 0 : this.transitionSec * 1000
    if (!this.round!.next()) {
      if (this.turnNumber >= this.turnCount || this.active.length < this.minPlayers) {
        this.enter('ROUND_SCOREBOARD', now, this.revealSec)
        return
      }
      this.turnNumber++
      this.createTurn()
      this.beginRound(now)
      return
    }
    this.enter('PHASE_PLAY', now + delay, this.round!.duration)
    if (this.manualResults) this.completeAfterExpiry(now)
    const arcade = this.round!.arcade
    if (arcade && arcade.onlineCount() < this.cfg.match.minPlayers) this.finishArcade('forfeit', now)
    else if (arcade) this.tickArcade(now)
  }

  private completeAfterExpiry(now: number) {
    if (this.pausedAt !== null || this.phase !== 'PHASE_PLAY' || !this.round?.completeOnExpiry ||
        (this.deadline && now < this.deadline - this.phaseDurationMs) || !this.round.complete())
      return false
    this.reveal(now)
    return true
  }

  private startIfReady(now: number) {
    if (this.pausedAt === null && this.phase === 'ROUND_INTRO' && (this.active.length > 0 || !!this.round?.arcade) &&
        this.active.every((member) => this.readyPlayers.has(member.id))) this.beginRound(now)
  }

  ready(id: string, now: number) {
    if (this.pausedAt !== null || this.phase !== 'ROUND_INTRO' || !this.active.some((member) => member.id === id))
      throw new Error('Conferma non disponibile.')
    this.readyPlayers.add(id)
    this.startIfReady(now)
  }

  private reveal(now: number) {
    // At the deadline, score drafts after all explicit submissions.
    for (const { apply } of this.drafts.values()) apply()
    this.drafts.clear()
    this.round!.reveal()
    if (this.round!.skipReveal) this.beginRound(now)
    else this.enter('PHASE_REVEAL', now, this.revealSec)
  }

  private nextRound(now: number) {
    if (this.testGame || this.roundIndex + 1 >= this.roundOrder.length ||
        this.active.length < this.minPlayers) {
      this.enter('GAME_OVER', now)
      return
    }
    const surprise = this.surprises?.get(this.roundIndex)
    if (surprise) {
      this.surprises!.delete(this.roundIndex)
      this.flash = createFlash(surprise, this.active, this.deck.randomness)
      this.enter('FLASH', now, this.flash.seconds)
      return
    }
    this.roundIndex++
    this.intro(now)
  }

  private arcadeElapsed(now: number) {
    const start = this.deadline - this.phaseDurationMs
    return Math.max(0, Math.min(this.phaseDurationMs, (this.pausedAt ?? now) - start))
  }

  arcadeWakeAt() {
    if (this.phase !== 'PHASE_PLAY' || this.pausedAt !== null) return null
    const wake = this.round?.arcade?.nextWakeMs()
    return wake == null ? null : this.deadline - this.phaseDurationMs + wake
  }

  private finishArcade(reason: FinishReason, now: number) {
    this.round!.arcade!.advanceTo(this.arcadeElapsed(now), true)
    this.round!.arcade!.finish(reason)
    this.reveal(now)
  }

  private tickArcade(now: number) {
    if (this.pausedAt !== null) return false
    const round = this.round!
    const arcade = round.arcade!
    let changed = false
    let wake = this.arcadeWakeAt()
    while (wake !== null && wake <= now && wake <= this.deadline) {
      arcade.advanceTo(this.arcadeElapsed(wake), true)
      if (round.complete()) {
        this.finishArcade('complete', wake)
        return true
      }
      changed = true
      wake = this.arcadeWakeAt()
    }
    if (now >= this.deadline) {
      this.finishArcade('timeout', this.deadline)
      return true
    }
    return changed
  }

  private arcadePresence(id: string, online: boolean, now: number) {
    const arcade = this.round?.arcade
    if (!arcade) return
    if (this.phase === 'PHASE_PLAY') arcade.advanceTo(this.arcadeElapsed(now), true)
    arcade.presence(id, online)
    if (this.phase === 'PHASE_PLAY' && this.round!.complete() && arcade.onlineCount())
      this.finishArcade('complete', now)
  }

  arcadeInput(id: string, input: ArcadeInput, now: number, virtual = false) {
    const arcade = this.round?.arcade
    if (!arcade || this.virtualTest !== virtual || this.phase !== 'PHASE_PLAY' || this.pausedAt !== null ||
        now < this.deadline - this.phaseDurationMs ||
        !this.active.some((member) => member.id === id)) return false
    this.tickArcade(now)
    if (this.phase !== 'PHASE_PLAY') return false
    if (!arcade.input(id, input, now, this.arcadeElapsed(now))) return false
    if (this.round!.complete()) this.finishArcade('complete', now)
    return true
  }

  arcadeMessage(id: string | undefined, screen: boolean) {
    const arcade = this.round?.arcade
    if (this.phase !== 'PHASE_PLAY' || !arcade) return
    return {
      type: 'arcade_frame',
      ...arcade.frame(id),
      ...(screen && this.virtualTest ? {
        testFrames: Object.fromEntries(this.members.map(({ id }) => [id, arcade.frame(id)])),
      } : {}),
    }
  }

  tick(now: number) {
    if (this.interrupted) return false
    let changed = false
    for (const m of this.members) {
      if (
        !m.expired &&
        m.offlineSince !== null &&
        now - m.offlineSince >= this.cfg.match.timers.reconnectGraceSec * 1000
      ) {
        m.expired = true
        changed = true
      }
    }
    if (changed) {
      if (this.phase === 'LOBBY') this.members = this.members.filter((m) => !m.expired)
      if (!this.members.some((m) => m.id === this.hostId && !m.expired)) this.hostId = this.active[0]?.id
    }
    if (this.phase === 'PHASE_PLAY' && this.round?.arcade) return this.tickArcade(now) || changed
    if (changed && this.completeAfterExpiry(now)) return true
    if (this.pausedAt !== null || !this.deadline || now < this.deadline) return changed
    switch (this.phase) {
      case 'PHASE_REVEAL':
        this.beginRound(now)
        break
      case 'PHASE_PLAY':
        this.reveal(now)
        break
      case 'ROUND_SCOREBOARD':
        this.nextRound(now)
        break
      case 'FLASH':
        if (this.flash!.next()) this.enter('FLASH', now, this.flash!.seconds)
        else {
          this.flash = undefined
          this.nextRound(now)
        }
        break
    }
    return true
  }

  answer(
    id: string,
    questionId: string,
    choice: string | null,
    now: number,
    draft = false,
    keepNightTimer = false,
  ) {
    const confirmation = this.resultConfirmation
    if (confirmation) {
      if (this.pausedAt !== null || draft || choice !== 'continue' ||
          questionId !== confirmation.id || confirmation.actorId !== id)
        throw new Error('Conferma non disponibile.')
      if (this.phase === 'PHASE_REVEAL') return this.beginRound(now)
      return this.nextRound(now)
    }
    const started = this.deadline - this.phaseDurationMs
    if (
      this.pausedAt !== null ||
      (this.phase === 'PHASE_PLAY' && !!this.round?.arcade) ||
      (this.phase !== 'PHASE_PLAY' && this.phase !== 'FLASH') ||
      (this.deadline !== 0 && (now < started || now >= this.deadline)) ||
      !this.active.some((m) => m.id === id) ||
      (this.flash?.id ?? this.round!.view(id).id) !== questionId
    )
      throw new Error('Votazione chiusa.')
    if (this.flash) {
      if (draft || typeof choice !== 'string') throw new Error('Tentativo non valido.')
      const elapsed = now - (this.deadline - this.phaseDurationMs)
      if (!this.flash.answer(id, choice, elapsed)) return 'player'
      this.enter('FLASH', now, this.flash.seconds)
      return
    }
    if (draft || choice === null) {
      const question = this.round!.view(id)
      if (!question.canRevise || !question.canAnswer) throw new Error('Scelta non valida.')
    }
    if (draft) {
      if (typeof choice !== 'string') throw new Error('Scelta non valida.')
      const value = choice
      this.round!.answer(id, value, (apply) => {
        if (this.drafts.get(id)?.choice === value) return
        this.drafts.delete(id)
        this.drafts.set(id, { choice: value, apply })
      })
      return 'player'
    }
    let audience: ReturnType<Round['answer']> = undefined
    if (choice === null) {
      const pending = this.drafts.get(id)
      if (!pending) throw new Error('Seleziona prima una risposta.')
      pending.apply()
    } else {
      if (typeof choice !== 'string') throw new Error('Risposta non valida.')
      audience = this.round!.answer(id, choice, undefined, this.deadline ? now - started : 0)
    }
    this.drafts.delete(id)
    if (this.round!.complete(keepNightTimer)) this.reveal(now)
    else return audience
  }

  private get silentPlay() {
    return this.phase === 'PHASE_PLAY' && (this.gameId === 'deception' || this.gameId === 'secret_hitler')
  }

  react(id: string, button: string, now: number) {
    const crowd = this.cfg.crowdReactions
    const m = this.active.find((p) => p.id === id)
    if (
      !m ||
      this.pausedAt !== null ||
      this.silentPlay ||
      !crowd.enabled ||
      this.phase === 'FLASH' ||
      !crowd.buttons.length ||
      (button !== 'voice' && !crowd.buttons.includes(button)) ||
      now < m.reactionAt ||
      (this.phase === 'PHASE_PLAY' && this.round!.view(id).canAnswer)
    )
      return false
    m.reactionAt = now + crowd.cooldownSec * 1000
    return true
  }

  replay() {
    if (this.phase !== 'GAME_OVER' || this.testGame) throw new Error('Partita non terminata.')
    this.returnToLobby()
  }

  endMatch(matchNumber: number) {
    if (this.virtualTest || this.phase === 'LOBBY' || matchNumber !== this.matchNumber)
      throw new Error('La partita non è più attiva.')
    this.returnToLobby()
  }

  private returnToLobby() {
    if (this.interrupted) {
      this.members = this.active
      if (!this.members.some(m => m.id === this.hostId)) this.hostId = this.members[0]?.id
    }
    this.missing.clear()
    this.rosterChanged = false
    this.interrupted = this.screenMissing = false
    this.testGame = undefined
    this.virtualTest = false
    this.surprises = undefined
    this.flash = undefined
    this.readyPlayers.clear()
    this.deck.clearPhotos()
    this.photos = []
    this.members = this.members.filter((m) => !m.expired)
    for (const m of this.members) {
      m.points = 0
      m.titles = []
      m.reactionAt = 0
    }
    this.roundIndex = 0
    this.round = undefined
    this.enter('LOBBY', 0)
  }

  reopenWithoutHost() {
    if (this.hostId) throw new Error('Solo l’host può tornare in lobby.')
    this.replay()
  }

  view(id?: string) {
    const { match, crowdReactions, games: rules } = this.roundConfig
    const me = this.members.find((m) => m.id === id)
    const hostId = this.virtualTest ? undefined : this.hostId
    const isHost = !!me && me.id === hostId && me.offlineSince === null && !this.missing.has(me.id)
    const lobbySettings = this.phase === 'LOBBY' && isHost ? this.lobbySettings() : undefined
    const question =
      this.phase === 'PHASE_PLAY' || this.phase === 'PHASE_REVEAL' ? this.round!.view(id) : undefined
    if (question && id) question.draft = this.drafts.get(id)?.choice
    return {
      phase: this.phase,
      flash: this.flash?.view(id),
      pausedAt: this.pausedAt,
      interrupted: this.interrupted,
      screenMissing: this.screenMissing,
      resultConfirmation: this.resultConfirmation,
      gameTimers: isGameId(this.gameId) && (this.gameId !== 'wavelength' || rules.wavelength.timed || this.useLegacyWaveTimers)
        ? gameTimers(this.roundConfig, this.gameId, this.useLegacyWaveTimers) : [],
      arcade: this.round?.arcade?.info,
      matchNumber: this.matchNumber,
      ready: this.phase === 'ROUND_INTRO' && !!id && this.readyPlayers.has(id),
      readyCount: this.phase === 'ROUND_INTRO' ? this.active.filter((m) => this.readyPlayers.has(m.id)).length : 0,
      deadline: this.deadline,
      phaseDurationMs: this.phaseDurationMs,
      gameId: this.gameId,
      title: this.game.title,
      min: this.minPlayers,
      max: match.maxPlayers,
      active: this.active.length,
      hostId,
      isHost,
      lobbySettings,
      roundIds: this.testGame ? [this.gameId] : [...this.roundOrder],
      roundTitles: this.testGame ? [this.game.title] : this.roundOrder.map((game) => games[game].title),
      roundNumber: this.roundIndex + 1,
      turnNumber: this.turnNumber,
      turnCount: this.turnCount,
      timers: { ...match.timers, revealPerItemSec: this.revealSec, transitionSec: this.transitionSec },
      rules: rules.sputtanamento,
      triviaRules: {
        questionsCount: triviaQuestionCount,
        answerTimeSec: rules.trivia.answerTimeSec,
        correctPoints: rules.trivia.correctPoints,
      },
      duelRules: rules.botta_risposta,
      galleryRules: rules.galleria_orrori,
      drawingGuessRules: rules.indovina_parola,
      drawingChainRules: rules.catena_disegni,
      memeRules: rules.fabbrica_meme,
      preferRules: rules.preferiresti,
      debateRules: rules.obiezione,
      infameRules: rules.infame,
      impostoreRules: rules.impostore,
      finaleRules: rules.finale,
      bunnyRules: rules.bunny_hops,
      deceptionRules: parseDeceptionSettings(rules.deception),
      deceptionSeats: this.deceptionSeats(this.settings),
      codeRules: parseCodeSettings(rules.codenames),
      waveRules: rules.wavelength,
      allowPhotos: this.cfg.meta.allowCustomLobbyPhotos,
      photoCount: this.photoCount,
      scoring: this.cfg.globalScoring,
      reactions: crowdReactions.enabled && !this.silentPlay ? crowdReactions.buttons : [],
      reactionAt: me?.reactionAt ?? 0,
      players: this.members.map(({ id, name, avatar, profile, points, titles, offlineSince }) => ({
        id,
        name,
        avatar,
        profile,
        points,
        titles,
        online: offlineSince === null && !this.missing.has(id),
      })),
      me: me?.id,
      question,
    }
  }

  private lobbySettings() {
    const { decks, categories } = this.cfg.games.trivia
    const triviaDefaults = { decks, categories }
    const impostoreDefaultPack = parseImpostorePack(this.cfg.games.impostore.pack)
    const catalog = Object.keys(games).filter(isGameId).map((id) => ({
      id,
      title: games[id].title,
      timers: gameTimers(this.cfg, id),
    }))
    const defaults: MatchSettings = {
      rounds: this.cfg.match.roundOrder.filter(isGameId).map((game) => ({
        game,
        turns: 1,
        seconds: Object.fromEntries(gameTimers(this.cfg, game).map(({ key, seconds }) => [key, seconds])),
        ...(game === 'alta_marea' ? { tideMode: this.cfg.games.alta_marea.mode as RoundSettings['tideMode'] } : {}),
        ...(game === 'deception' ? { deception: parseDeceptionSettings(this.cfg.games.deception) } : {}),
        ...(game === 'codenames' ? { code: parseCodeSettings(this.cfg.games.codenames) } : {}),
        ...(game === 'wavelength' ? { wave: parseWaveSettings(this.cfg.games.wavelength) } : {}),
        ...(game === 'trivia' ? { trivia: triviaDefaults } : {}),
        ...(game === 'impostore' ? { impostorePack: impostoreDefaultPack } : {}),
      })),
      revealSec: this.cfg.match.timers.revealPerItemSec,
      transitionSec: this.cfg.match.timers.transitionSec,
    }
    const current = { ...(this.settings ?? defaults), transitionSec: this.transitionSec }
    return { current, defaults, catalog, maxRounds: this.maxRounds, triviaOptions, triviaDefaults, impostoreDefaultPack, debateDefaults: this.cfg.games.obiezione }
  }
}

export type Snapshot = ReturnType<Room['view']>
