import { bunnyHops } from './games/bunny_hops.ts'
import { createFlash, flashPlan } from './flash.ts'
import { finale } from './games/finale.ts'
import { infame } from './games/infame.ts'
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
import { gameTimers, isGameId, parseMatchSettings, type GameId, type MatchSettings } from './match-settings.ts'

const games: Record<GameId, Game> = {
  sputtanamento,
  trivia,
  botta_risposta: bottaRisposta,
  galleria_orrori: galleria,
  indovina_parola: indovinaParola,
  catena_disegni: catenaDisegni,
  fabbrica_meme: fabbricaMeme,
  preferiresti,
  bunny_hops: bunnyHops,
  infame,
  finale,
}
type Phase = 'LOBBY' | 'ROUND_INTRO' | 'PHASE_PLAY' | 'PHASE_REVEAL' | 'ROUND_SCOREBOARD' | 'FLASH' | 'GAME_OVER'

type Member = Player & { token: string; reactionAt: number }
export type EndMatch = { type: 'end_match'; matchNumber: number }
export type PauseCommand = { type: 'pause' | 'unpause'; matchNumber: number }
export type HostCommand = PauseCommand | EndMatch | { type: 'start' | 'replay' } | { type: 'match_settings'; settings: unknown }

export class Room {
  cfg: Config
  members: Member[] = []
  phase: Phase = 'LOBBY'
  deadline = 0
  pausedAt: number | null = null
  private phaseDurationMs = 0
  private matchNumber = 0
  roundIndex = 0
  round?: Round
  deck: ReturnType<typeof createDeck>
  photoCount = 0
  testGame?: GameId
  readyPlayers = new Set<string>()
  private hostId?: string
  private settings?: MatchSettings
  private surprises?: ReturnType<typeof flashPlan>
  private flash?: ReturnType<typeof createFlash>
  private drafts = new Map<string, { choice: string; apply: () => void }>()

  constructor(cfg: Config, randomness: GameRandomness = liveRandomness) {
    this.cfg = cfg
    this.deck = createDeck(randomness)
  }

  get active() {
    return this.members.filter((m) => m.offlineSince === null)
  }
  private get gameId() {
    return this.testGame ?? this.roundOrder[this.roundIndex]
  }
  get game() {
    return games[this.gameId]
  }
  private get roundOrder() {
    return this.settings?.rounds.map((round) => round.game) ?? (this.cfg.match.roundOrder as GameId[])
  }
  private get maxRounds() {
    return Math.max(32, this.cfg.match.roundOrder.length)
  }
  private get revealSec() {
    return (!this.testGame ? this.settings?.revealSec : undefined) ?? this.cfg.match.timers.revealPerItemSec
  }
  private get transitionSec() {
    return this.testGame ? 0 : (this.settings?.transitionSec ?? this.cfg.match.timers.transitionSec)
  }
  private get roundConfig(): Config {
    const round = this.settings?.rounds[this.roundIndex]
    if (!round || this.testGame) return this.cfg
    return {
      ...this.cfg,
      games: {
        ...this.cfg.games,
        [round.game]: { ...this.cfg.games[round.game], ...round.seconds, ...round.trivia },
      },
    }
  }

  manage(id: string, command: HostCommand, now: number, withSurprises = true) {
    if (this.testGame || id !== this.hostId || !this.active.some((member) => member.id === id))
      throw new Error('Solo l’host può gestire la partita.')
    switch (command.type) {
      case 'pause':
      case 'unpause':
        return this.setPause(command, now)
      case 'start':
        return this.start(now, withSurprises)
      case 'end_match':
        return this.endMatch(command.matchNumber)
      case 'replay':
        return this.replay()
      case 'match_settings':
        if (this.phase !== 'LOBBY') throw new Error('Le impostazioni si possono cambiare solo in lobby.')
        this.settings = parseMatchSettings(command.settings, this.cfg, this.maxRounds)
    }
  }

  setPause(command: PauseCommand, now: number) {
    if (this.testGame || this.phase === 'LOBBY' || this.phase === 'GAME_OVER' ||
        command.matchNumber !== this.matchNumber) throw new Error('Pausa non disponibile.')
    if (command.type === 'pause') {
      this.pausedAt ??= now
    } else if (this.pausedAt !== null) {
      if (this.deadline) this.deadline += now - this.pausedAt
      this.pausedAt = null
      this.startIfReady(now)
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
    member.offlineSince = null
    this.hostId ??= member.id
    return member
  }

  disconnect(id: string, now: number) {
    const member = this.members.find((p) => p.id === id)
    if (member && member.offlineSince === null) {
      member.offlineSince = now
      this.startIfReady(now)
    }
  }

  leave(id: string) {
    if (this.phase !== 'LOBBY') throw new Error('La partita è già iniziata.')
    this.members = this.members.filter((m) => m.id !== id)
    if (id === this.hostId) this.hostId = this.active[0]?.id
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
    this.photoCount++
  }

  private enter(phase: Phase, now: number, seconds?: number) {
    this.drafts.clear()
    this.pausedAt = null
    this.phase = phase
    this.phaseDurationMs = (seconds ?? 0) * 1000
    this.deadline = seconds ? now + this.phaseDurationMs : 0
  }

  start(now: number, withSurprises = true) {
    if (this.phase !== 'LOBBY') throw new Error('Partita già in corso.')
    if (this.active.length < this.cfg.match.minPlayers) throw new Error('Giocatori insufficienti.')
    this.matchNumber++
    if (withSurprises) this.surprises = flashPlan(this.roundOrder.length, this.deck.randomness)
    this.intro(now)
  }

  startTest(game: string, now: number) {
    if (!isGameId(game)) throw new Error('Minigioco non valido.')
    if (!this.testGame && (this.phase !== 'LOBBY' || this.members.length))
      throw new Error('La modalità test richiede una lobby vuota.')
    if (!this.testGame) {
      for (let i = 1; i <= Math.max(4, this.cfg.match.minPlayers); i++) this.join(`Test ${i}`)
    }
    this.testGame = game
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
    if (!this.deadline) throw new Error('Avanzamento non disponibile.')
    this.deadline = now
    this.tick(now)
  }

  endTest() {
    if (!this.testGame) throw new Error('Modalità test non attiva.')
    this.testGame = undefined
    this.members = []
    this.hostId = undefined
    this.round = undefined
    this.roundIndex = 0
    this.enter('LOBBY', 0)
  }

  private intro(now: number) {
    this.round = this.game.create(this.roundConfig, this.active, this.deck)
    this.readyPlayers.clear()
    this.enter('ROUND_INTRO', now)
  }

  private beginRound(now: number) {
    const delay = this.phase === 'ROUND_INTRO' ? 0 : this.transitionSec * 1000
    if (this.round!.next()) this.enter('PHASE_PLAY', now + delay, this.round!.duration)
    else this.enter('ROUND_SCOREBOARD', now, this.revealSec)
  }

  private startIfReady(now: number) {
    if (this.pausedAt === null && this.phase === 'ROUND_INTRO' && this.active.length > 0 &&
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
        this.active.length < this.cfg.match.minPlayers) {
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

  tick(now: number) {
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
    if (
      this.pausedAt !== null ||
      (this.phase !== 'PHASE_PLAY' && this.phase !== 'FLASH') ||
      now < this.deadline - this.phaseDurationMs ||
      now >= this.deadline ||
      (this.flash?.id ?? this.round!.view().id) !== questionId ||
      !this.active.some((m) => m.id === id)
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
      audience = this.round!.answer(id, choice)
    }
    this.drafts.delete(id)
    if (this.round!.complete(keepNightTimer)) this.reveal(now)
    else return audience
  }

  react(id: string, button: string, now: number) {
    const crowd = this.cfg.crowdReactions
    const m = this.active.find((p) => p.id === id)
    if (
      !m ||
      this.pausedAt !== null ||
      !crowd.enabled ||
      this.phase === 'FLASH' ||
      !crowd.buttons.includes(button) ||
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
    if (this.testGame || this.phase === 'LOBBY' || matchNumber !== this.matchNumber)
      throw new Error('La partita non è più attiva.')
    this.returnToLobby()
  }

  private returnToLobby() {
    this.surprises = undefined
    this.flash = undefined
    this.readyPlayers.clear()
    this.deck.clearPhotos()
    this.photoCount = 0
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
    const hostId = this.testGame ? undefined : this.hostId
    const isHost = !!me && me.id === hostId && me.offlineSince === null
    const lobbySettings = this.phase === 'LOBBY' && isHost ? this.lobbySettings() : undefined
    const question =
      this.phase === 'PHASE_PLAY' || this.phase === 'PHASE_REVEAL' ? this.round!.view(id) : undefined
    if (question && id) question.draft = this.drafts.get(id)?.choice
    return {
      phase: this.phase,
      flash: this.flash?.view(id),
      pausedAt: this.pausedAt,
      gameTimers: gameTimers(this.roundConfig, this.gameId),
      matchNumber: this.matchNumber,
      ready: this.phase === 'ROUND_INTRO' && !!id && this.readyPlayers.has(id),
      readyCount: this.phase === 'ROUND_INTRO' ? this.active.filter((m) => this.readyPlayers.has(m.id)).length : 0,
      deadline: this.deadline,
      phaseDurationMs: this.phaseDurationMs,
      gameId: this.gameId,
      title: this.game.title,
      min: match.minPlayers,
      max: match.maxPlayers,
      active: this.active.length,
      hostId,
      isHost,
      lobbySettings,
      roundIds: this.testGame ? [this.gameId] : [...this.roundOrder],
      roundTitles: this.testGame ? [this.game.title] : this.roundOrder.map((game) => games[game].title),
      roundNumber: this.roundIndex + 1,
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
      infameRules: rules.infame,
      finaleRules: rules.finale,
      bunnyRules: rules.bunny_hops,
      allowPhotos: this.cfg.meta.allowCustomLobbyPhotos,
      photoCount: this.photoCount,
      scoring: this.cfg.globalScoring,
      reactions: crowdReactions.enabled ? crowdReactions.buttons : [],
      reactionAt: me?.reactionAt ?? 0,
      players: this.members.map(({ id, name, avatar, points, titles, offlineSince }) => ({
        id,
        name,
        avatar,
        points,
        titles,
        online: offlineSince === null,
      })),
      me: me?.id,
      question,
    }
  }

  private lobbySettings() {
    const { decks, categories } = this.cfg.games.trivia
    const triviaDefaults = { decks, categories }
    const catalog = Object.keys(games).filter(isGameId).map((id) => ({
      id,
      title: games[id].title,
      timers: gameTimers(this.cfg, id),
    }))
    const defaults: MatchSettings = {
      rounds: this.cfg.match.roundOrder.filter(isGameId).map((game) => ({
        game,
        seconds: Object.fromEntries(gameTimers(this.cfg, game).map(({ key, seconds }) => [key, seconds])),
        ...(game === 'trivia' ? { trivia: triviaDefaults } : {}),
      })),
      revealSec: this.cfg.match.timers.revealPerItemSec,
      transitionSec: this.cfg.match.timers.transitionSec,
    }
    const current = { ...(this.settings ?? defaults), transitionSec: this.transitionSec }
    return { current, defaults, catalog, maxRounds: this.maxRounds, triviaOptions, triviaDefaults }
  }
}

export type Snapshot = ReturnType<Room['view']>
