import { bunnyHops } from './games/bunny_hops.ts'
import { finale } from './games/finale.ts'
import { infame } from './games/infame.ts'
import { preferiresti } from './games/preferiresti.ts'
import { createDeck, liveRandomness, type Config, type GameRandomness } from './config.ts'
import type { Game, Player, Round } from './games/round.ts'
import { fabbricaMeme } from './games/fabbrica_meme.ts'
import { galleria } from './games/galleria.ts'
import { bottaRisposta } from './games/botta_risposta.ts'
import { sputtanamento } from './games/sputtanamento.ts'

const games: Record<string, Game> = {
  sputtanamento,
  bunny_hops: bunnyHops,
  finale,
  infame,
  preferiresti,
  botta_risposta: bottaRisposta,
  galleria_orrori: galleria,
  fabbrica_meme: fabbricaMeme,
}
type Phase = 'LOBBY' | 'ROUND_INTRO' | 'PHASE_PLAY' | 'PHASE_REVEAL' | 'ROUND_SCOREBOARD' | 'GAME_OVER'

type Member = Player & { token: string; reactionAt: number }
export class Room {
  cfg: Config
  members: Member[] = []
  phase: Phase = 'LOBBY'
  deadline = 0
  roundIndex = 0
  round?: Round
  deck: ReturnType<typeof createDeck>
  photoCount = 0
  testGame?: string
  readyPlayers = new Set<string>()

  constructor(cfg: Config, randomness: GameRandomness = liveRandomness) {
    this.cfg = cfg
    this.deck = createDeck(randomness)
  }

  get active() {
    return this.members.filter((m) => m.offlineSince === null)
  }
  get game() {
    return games[this.testGame ?? this.cfg.match.roundOrder[this.roundIndex]]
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
    return member
  }

  resume(token: string, now: number) {
    this.tick(now)
    const member = this.members.find((m) => !m.expired && m.token === token)
    if (!member) throw new Error('Sessione scaduta. Rientra dalla lobby.')
    member.offlineSince = null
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
    this.phase = phase
    this.deadline = seconds ? now + seconds * 1000 : 0
  }

  start(now: number) {
    if (this.phase !== 'LOBBY') throw new Error('Partita già in corso.')
    if (this.active.length < this.cfg.match.minPlayers) throw new Error('Giocatori insufficienti.')
    this.intro(now)
  }

  startTest(game: string, now: number) {
    if (!Object.hasOwn(games, game)) throw new Error('Minigioco non valido.')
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
    this.round = undefined
    this.roundIndex = 0
    this.enter('LOBBY', 0)
  }

  private intro(now: number) {
    this.round = this.game.create(this.cfg, this.active, this.deck)
    this.readyPlayers.clear()
    this.enter('ROUND_INTRO', now)
  }

  private beginRound(now: number) {
    if (this.round!.next()) this.enter('PHASE_PLAY', now, this.round!.duration)
    else this.enter('ROUND_SCOREBOARD', now, this.cfg.match.timers.revealPerItemSec)
  }

  private startIfReady(now: number) {
    if (this.phase === 'ROUND_INTRO' && this.active.length > 0 &&
        this.active.every((member) => this.readyPlayers.has(member.id))) this.beginRound(now)
  }

  ready(id: string, now: number) {
    if (this.phase !== 'ROUND_INTRO' || !this.active.some((member) => member.id === id))
      throw new Error('Conferma non disponibile.')
    this.readyPlayers.add(id)
    this.startIfReady(now)
  }

  private reveal(now: number) {
    this.round!.reveal()
    this.enter('PHASE_REVEAL', now, this.cfg.match.timers.revealPerItemSec)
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
    if (changed && this.phase === 'LOBBY') this.members = this.members.filter((m) => !m.expired)
    if (!this.deadline || now < this.deadline) return changed
    switch (this.phase) {
      case 'PHASE_REVEAL':
        if (this.round!.next()) this.enter('PHASE_PLAY', now, this.round!.duration)
        else this.enter('ROUND_SCOREBOARD', now, this.cfg.match.timers.revealPerItemSec)
        break
      case 'PHASE_PLAY':
        this.reveal(now)
        break
      case 'ROUND_SCOREBOARD':
        if (
          !this.testGame && this.roundIndex + 1 < this.cfg.match.roundOrder.length &&
          this.active.length >= this.cfg.match.minPlayers
        ) {
          this.roundIndex++
          this.intro(now)
        } else this.enter('GAME_OVER', now)
        break
    }
    return true
  }

  answer(id: string, questionId: string, choice: string, now: number) {
    if (
      this.phase !== 'PHASE_PLAY' ||
      now >= this.deadline ||
      this.round!.view().id !== questionId ||
      !this.active.some((m) => m.id === id)
    )
      throw new Error('Votazione chiusa.')
    this.round!.answer(id, choice)
    if (this.round!.complete()) this.reveal(now)
  }

  react(id: string, button: string, now: number) {
    const crowd = this.cfg.crowdReactions
    const m = this.active.find((p) => p.id === id)
    if (
      !m ||
      !crowd.enabled ||
      !crowd.buttons.includes(button) ||
      now < m.reactionAt ||
      (this.phase === 'PHASE_PLAY' && this.round!.view(id).canAnswer)
    )
      return false
    m.reactionAt = now + crowd.cooldownSec * 1000
    return true
  }

  replay() {
    if (this.phase !== 'GAME_OVER') throw new Error('Partita non terminata.')
    this.members = this.members.filter((m) => !m.expired)
    for (const m of this.members) {
      m.points = 0
      m.titles = []
    }
    this.roundIndex = 0
    this.round = undefined
    this.enter('LOBBY', 0)
  }

  view(id?: string) {
    const { match, crowdReactions, games } = this.cfg
    const me = this.members.find((m) => m.id === id)
    return {
      phase: this.phase,
      ready: this.phase === 'ROUND_INTRO' && !!id && this.readyPlayers.has(id),
      readyCount: this.phase === 'ROUND_INTRO' ? this.active.filter((m) => this.readyPlayers.has(m.id)).length : 0,
      deadline: this.deadline,
      title: this.game.title,
      min: match.minPlayers,
      max: match.maxPlayers,
      active: this.active.length,
      timers: match.timers,
      rules: games.sputtanamento,
      duelRules: games.botta_risposta,
      galleryRules: games.galleria_orrori,
      memeRules: games.fabbrica_meme,
      preferRules: games.preferiresti,
      infameRules: games.infame,
      finaleRules: games.finale,
      bunnyRules: games.bunny_hops,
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
      question:
        this.phase === 'PHASE_PLAY' || this.phase === 'PHASE_REVEAL' ? this.round!.view(id) : undefined,
    }
  }
}

export type Snapshot = ReturnType<Room['view']>
