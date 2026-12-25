import { rememberCaseSelection } from './deception.ts'
import { syncCodeWords } from './codenames.ts'
import { editProfile } from './profile.ts'
import { voiceLibrary } from './voice.ts'
import {
  arcadePresentation,
  arcadeTestGames,
  registerArcadePresentation,
  type ArcadeMount,
} from './arcade/core/presentation.ts'
import { createArcadeSound } from './arcade/core/screen.ts'
import { presentation as panicoTotale } from './arcade/panico_totale/index.ts'
import type { ArcadeAction, ArcadeFrame } from '../src/arcade/core/session.ts'
import './arcade/core/style.css'
import { deceptionMax, parseDeceptionSettings, playerLimitError, tideMax, tideMin } from '../src/match-settings.ts'
import { mountWaveDial, syncWaveDial } from './wavelength.ts'
import { phaseName } from './game-guide.ts'
import { themeGame } from './game-art.ts'
import './style.css'
import {
  page,
  arcadeRound,
  endMatchDialog,
  pausePanel,
  rulesDialog,
  settings,
  header,
  emoji,
  liveDrawing,
  guessStatus,
  matchSettings,
  networkSetup,
  roundFields,
  gameRulesContent,
  roundTiming,
  roundOptions,
  triviaAvailability,
  draftOption,
  type State,
} from './views.ts'
import { tvControls } from './tv.ts'
import { syncNetwork, showCodes } from './wifi.ts'
import { createReactionAudio } from './reaction-sounds.ts'
import { mountDrawingEditor, paintDrawing, paintDrawingPreviews } from './drawing.ts'
import { appWindow, canEnterFullscreen, isFullscreen, keepScreenAwake, toggleFullscreen } from './screen.ts'

registerArcadePresentation('panico_totale', panicoTotale)

const tv = location.pathname === '/tv'
const host = tv || location.pathname === '/host'
// Some TV browsers predate Object.hasOwn.
if (!Object.hasOwn) Object.hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
const main = document.querySelector('main')!
const dialog = document.querySelector<HTMLDialogElement>('body > dialog')!
const voices = voiceLibrary(dialog, samples => send('react', { button: 'voice', samples }))
const toast = document.querySelector<HTMLElement>('#toast')!
const room = new URLSearchParams(location.search).get('room')
const roomQuery = room ? '?' + new URLSearchParams({ room }) : ''
const casting = tv ? undefined : tvControls(dialog, roomQuery, host)
const storageKey = 'socialgame.session' + roomQuery
let reconnectDelay = 1200
let retry = 0
let disconnected = false
let ended = false
let socket: WebSocket
let state: State
let offset = 0
let muted = !tv && localStorage.getItem('muted') === 'true'
let audio: ReturnType<typeof createReactionAudio> | undefined
let noticeTimer = 0
let savedSettingsTimer = 0
let joining = false
let testPlayer = 0
const questionForPlayer = (snapshot: State) =>
  host && snapshot.testViews ? snapshot.testViews[testPlayer]?.question : snapshot.question
const testGames: [string, string][] = [
  ['sputtanamento', 'Sputtanamento'],
  ['trivia', 'Trivia'],
  ['botta_risposta', 'Botta e risposta'],
  ['galleria_orrori', 'Galleria degli orrori'],
  ['indovina_parola', 'Indovina la parola'],
  ['catena_disegni', 'Catena di disegni'],
  ['fabbrica_meme', 'Fabbrica del meme'],
  ['obiezione', 'Obiezione!'],
  ['bunny_hops', 'Bunny Hops'],
  ['panico_totale', 'Panico totale'],
  ['alta_marea', 'Alta Marea'],
  ['secret_hitler', 'Secret Hitler'],
  ['deception', 'Deception'],
  ['codenames', 'Codenames'],
  ['wavelength', 'Wavelength'],
  ['preferiresti', 'Preferiresti'],
  ['infame', 'L’Infame tra Noi'],
  ['impostore', 'L’Impostore'],
  ['finale', 'La Ghigliottina'],
]

const arcadeMounts = new Map<HTMLElement, { key: string; stageId: string; mount: ArcadeMount }>()
const arcadeSound = createArcadeSound()
const arcadeSequences = new Map<string, number>()
let arcadeRoundId: string | undefined
const arcadeEffects = new Set<string>()
let arcadePing: { nonce: number; sent: number } | undefined
let arcadeLatency: { rtt: number; offset: number } | undefined
let nextArcadePing = 0

function disposeArcade() {
  for (const { mount } of arcadeMounts.values()) mount.dispose()
  arcadeMounts.clear()
  arcadeSound.stop()
}

function cancelArcade() {
  for (const { mount } of arcadeMounts.values()) mount.cancel?.()
  arcadeSound.stop()
}

function arcadeElapsed(frame: ArcadeFrame) {
  const now = state.pausedAt ?? Date.now() + (arcadeLatency?.offset ?? offset)
  return Math.max(frame.elapsedMs, Math.min(state.phaseDurationMs, now - (state.deadline - state.phaseDurationMs)))
}

function updateArcade() {
  const screenFrame = state.question?.arcade
  if (state.phase !== 'PHASE_PLAY' || !screenFrame || !state.arcade) {
    if (arcadeMounts.size) disposeArcade()
    return
  }
  const presentation = arcadePresentation(state.arcade.key)
  if (!presentation) return
  if (arcadeRoundId !== screenFrame.roundId) {
    arcadeRoundId = screenFrame.roundId
    arcadeSequences.clear()
    arcadeEffects.clear()
    arcadeSound.stop()
  }
  const personal = host ? state.testViews?.[testPlayer] : state
  const playing = state.pausedAt === null && socket.readyState === WebSocket.OPEN
  for (const root of main.querySelectorAll<HTMLElement>('[data-arcade]')) {
    const screen = root.dataset.arcade === 'screen'
    const frame = screen ? screenFrame : personal?.question?.arcade
    if (!frame) continue
    const key = frame.roundId + '/' + (screen ? 'screen' : personal?.me)
    let current = arcadeMounts.get(root)
    if (current?.key !== key) {
      current?.mount.dispose()
      if (!screen) arcadeSound.stop()
      root.textContent = ''
      const mount = screen ? presentation.mountScreen(root) :
        presentation.mountController(root, (action: ArcadeAction) => sendArcadeInput(action))
      current = { key, stageId: frame.stageId, mount }
      arcadeMounts.set(root, current)
    }
    if (!playing || current.stageId !== frame.stageId) current.mount.cancel?.()
    current.stageId = frame.stageId
    current.mount.update(frame, { players: state.players, active: playing, elapsedMs: () => arcadeElapsed(frame) })
  }
}

function sendArcadeInput(action: ArcadeAction) {
  const personal = host ? state.testViews?.[testPlayer] : state
  const frame = personal?.question?.arcade
  const id = personal?.me
  if (!frame?.personal?.enabled || !id || state.phase !== 'PHASE_PLAY' ||
      state.pausedAt !== null || dialog.open || socket.readyState !== WebSocket.OPEN) return
  const seq = Math.max(frame.personal.lastSeq, arcadeSequences.get(id) ?? 0) + 1
  arcadeSequences.set(id, seq)
  send(host ? 'test_arcade_input' : 'arcade_input', {
    ...(host ? { id } : {}), roundId: frame.roundId, stageId: frame.stageId, seq, action,
  })
}

type ArcadeMessage = ArcadeFrame & { testFrames?: Record<string, ArcadeFrame> }

function receiveArcadeFrame(message: ArcadeMessage) {
  const question = state?.question
  if (state?.phase !== 'PHASE_PLAY' || !question?.arcade ||
      question.arcade.roundId !== message.roundId || message.revision <= question.arcade.revision) return
  const { testFrames, roundId, stageId, revision, elapsedMs, public: shared, personal, effects } = message
  question.arcade = { roundId, stageId, revision, elapsedMs, public: shared, personal, effects }
  for (const view of state.testViews ?? []) {
    const frame = view.me && testFrames?.[view.me]
    if (frame && view.question) view.question.arcade = frame
  }
  updateArcade()
}

function arcadeClock() {
  const frame = state.question?.arcade
  if (state.phase !== 'PHASE_PLAY' || !frame) return
  if (socket.readyState === WebSocket.OPEN && performance.now() >= nextArcadePing) {
    const sent = Date.now()
    const nonce = (arcadePing?.nonce ?? 0) + 1
    arcadePing = { nonce, sent }
    nextArcadePing = performance.now() + 2000
    send('arcade_ping', { nonce })
  }
  if (!host || state.pausedAt !== null || dialog.open) return
  const elapsed = arcadeElapsed(frame)
  for (const effect of frame.effects ?? []) {
    if (arcadeEffects.has(effect.id) || elapsed < effect.startMs) continue
    arcadeEffects.add(effect.id)
    if (!muted && elapsed < effect.startMs + effect.durationMs) arcadeSound.play()
  }
}

function fitFontSize(min: number, max: number, resize: (size: number) => void, fits: () => boolean) {
  if (fits()) return
  let low = min
  let high = Math.floor(max)
  while (high - low > 1) {
    const size = Math.floor((high + low) / 2)
    resize(size)
    if (fits()) low = size
    else high = size
  }
  resize(low)
}

function fitCardText(card: Element) {
  const title = card.querySelector<HTMLElement>('h1')!
  const artist = card.querySelector<HTMLElement>('.game-subtitle')
  const limit = Math.max(100, Math.min(196, window.innerHeight * 0.21))
  title.style.removeProperty('font-size')
  artist?.style.removeProperty('font-size')
  const max = parseFloat(getComputedStyle(title).fontSize)
  const artistMax = artist ? parseFloat(getComputedStyle(artist).fontSize) : 0
  function resize(size: number) {
    title.style.fontSize = size + 'px'
    if (artist) artist.style.fontSize = Math.max(16, (artistMax * size) / max) + 'px'
  }
  // Measure whole words first. Only break an overlong word once the minimum is reached.
  const fits = () =>
    title.scrollWidth <= title.clientWidth &&
    (!artist || artist.scrollWidth <= artist.clientWidth) &&
    title.offsetHeight + (artist?.offsetHeight ?? 0) <= limit
  card.classList.add('measuring')
  fitFontSize(20, max, resize, fits)
  card.classList.remove('measuring')
}
function fitCurrentCard() {
  const card = main.querySelector('.bunny-turn .game-card')
  if (card) fitCardText(card)
  for (const text of main.querySelectorAll<HTMLElement>('.code-tile span')) {
    text.style.removeProperty('font-size')
    text.style.overflowWrap = 'normal'
    fitFontSize(
      10,
      parseFloat(getComputedStyle(text).fontSize),
      (size) => { text.style.fontSize = size + 'px' },
      () => text.scrollWidth <= text.clientWidth,
    )
    text.style.removeProperty('overflow-wrap')
  }
  for (const text of main.querySelectorAll<HTMLElement>('.drawing-stage .chain-entries p')) {
    text.style.removeProperty('font-size')
    fitFontSize(
      8,
      parseFloat(getComputedStyle(text).fontSize),
      (size) => { text.style.fontSize = size + 'px' },
      () => text.scrollHeight <= text.clientHeight && text.scrollWidth <= text.clientWidth,
    )
  }
}
window.addEventListener('resize', fitCurrentCard)
document.fonts.addEventListener('loadingdone', fitCurrentCard)

function refreshLiveDrawing() {
  const preview = main.querySelector<HTMLCanvasElement>('canvas[data-live-drawing]')
  if (preview) paintDrawing(preview, state.question?.drawing)
}

function codeLanguageKey() {
  const device = state.testViews ? 'test.' + testPlayer : tv ? 'tv' : host ? 'screen' : 'player'
  return 'socialgame.codenames.language.' + device
}

function mountGameView(personalQuestion = state.question) {
  if (personalQuestion?.code) syncCodeWords(main, personalQuestion.code, codeLanguageKey())
  fitCurrentCard()
  paintDrawingPreviews(main)
  refreshLiveDrawing()
  const submit = (choice: string) => send('answer', { choice, question: personalQuestion!.id })
  if (personalQuestion?.wave) mountWaveDial(main, submit)
  mountDrawingEditor(
    main,
    submit,
    personalQuestion?.kind === 'guess_draw'
      ? { initial: personalQuestion.drawing, update: submit }
      : undefined,
  )
}

function renderTest() {
  const views = state.testViews!
  testPlayer = Math.min(testPlayer, views.length - 1)
  const personal = { ...state, ...views[testPlayer] }
  disposeArcade()
  main.innerHTML = `<section class="panel test-controls">
    <div class="row"><h2>Modalità test</h2><button class="text" data-action="test_end">Esci dal test</button></div>
    <div class="test-options"><label>Minigioco <select id="test-game">${[...testGames, ...arcadeTestGames]
      .map(
        ([id, name]) =>
          `<option value="${id}" ${id === 'alta_marea' && (state.min > tideMax) ? 'disabled' : ''} ${id === state.gameId ? 'selected' : ''}>${name}</option>`,
      )
      .join('')}</select></label>
    <button class="secondary" data-action="test-restart">Avvia gioco scelto</button>
    <button class="primary" data-action="test_advance" ${state.deadline || state.phase === 'ROUND_INTRO' || (['wavelength', 'codenames', 'deception', 'secret_hitler'].includes(state.gameId) && inRound()) ? '' : 'disabled'}>Avanza fase</button></div>
    <div class="test-players" role="group" aria-label="Controlla un giocatore">${views
      .map(
        (v, i) =>
          `<button aria-pressed="${i === testPlayer}" class="secondary" data-action="test-player" data-value="${i}">${v.players.find((p) => p.id === v.me)!.name}</button>`,
      )
      .join('')}</div>
    ${state.arcade ? '<output class="arcade-debug" aria-label="Ritardo di rete"></output>' : ''}
    </section>${state.arcade && state.question ? `<div class="arcade-test-screen">${arcadeRound(state, true)}</div>
      ${arcadeRound(personal, false)}` : page(personal, false)}`
  main.querySelector('.reactions')?.remove()
  if (
    personal.question?.kind === 'guess_draw' &&
    !personal.question.result &&
    !personal.question.guessArtist
  )
    main.insertAdjacentHTML('beforeend', liveDrawing())
  mountGameView(personal.question)
  updateArcade()
}

document.body.className = host ? 'host' : 'phone'
document.title = tv ? 'ZeroChiacchiere · TV' : host ? 'ZeroChiacchiere · Host' : 'ZeroChiacchiere · Gioca'
const allowScreenSleep = keepScreenAwake()
function notice(message: string) {
  const name = main.querySelector<HTMLInputElement>('#name')
  if (name && (message.startsWith('Nome') || message.startsWith('Usa da'))) {
    main.querySelector('#name-error')!.textContent = message
    name.setAttribute('aria-invalid', 'true')
    name.focus()
    return
  }
  const settingsError = dialog.open && dialog.querySelector('.match-settings-error')
  if (settingsError) {
    settingsError.textContent = message
    return
  }
  toast.textContent = message
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    toast.textContent = ''
  }, 3800)
}
function canEndMatch() {
  return (
    state &&
    Number.isInteger(state.matchNumber) &&
    !state.testViews &&
    state.phase !== 'LOBBY' &&
    !tv && (host || state.isHost)
  )
}
function inRound() {
  return !!state && (host || !!state.me) && state.phase !== 'LOBBY' && state.phase !== 'GAME_OVER'
}

const interlude = document.createElement('section')
interlude.className = 'interlude'
interlude.hidden = true
interlude.setAttribute('role', 'status')
interlude.innerHTML = '<div><small></small><h2></h2><strong></strong></div>'
const pauseActions = document.createElement('div')
pauseActions.className = 'pause-actions'
interlude.firstElementChild!.append(pauseActions)
main.before(interlude)

function roundClock(now: number) {
  const paused = disconnected || state.pausedAt != null
  const countdown = state.phase === 'PHASE_PLAY' ? Math.ceil((state.deadline - state.phaseDurationMs - now) / 1000) : 0
  const blocked = inRound() && (paused || countdown > 0)
  if (main.inert !== blocked) {
    main.inert = blocked
    interlude.hidden = !blocked
    if (blocked) window.scrollTo(0, 0)
  }
  if (!blocked) return
  const label = disconnected ? 'Connessione persa' : state.interrupted ? 'Partita interrotta' : paused ? 'Partita in pausa' : 'Prossima fase'
  const detail = disconnected ? 'Riconnessione in corso…' : state.interrupted
    ? `Round ${state.roundNumber} · ${state.title}${canEndMatch() ? '' : ' · Attendi la ripresa'}`
    : paused ? (canEndMatch() ? 'Premi Riprendi per continuare' : 'Aspetta che l’host riprenda la partita') : String(countdown)
  const [context, title, info] = interlude.firstElementChild!.children
  const heading = phaseName(state)
  if (context.textContent !== label) context.textContent = label
  if (title.textContent !== heading) title.textContent = heading
  if (info.textContent !== detail) info.textContent = detail
  interlude.classList.toggle('paused', paused)
}

function updateRulesStatus() {
  const status = dialog.querySelector('.rules-status')
  if (!status) return
  const timing = state.pausedAt != null ? 'In pausa' : state.deadline ? 'Il tempo continua' : 'In attesa dei giocatori'
  status.textContent = phaseName(state) + ' · ' + timing
}

let previousHeader = ''
function updateHeader() {
  const bar = document.querySelector('header')!
  const html = header(
    host,
    muted || !audio,
    socket.readyState === WebSocket.OPEN,
    canEndMatch() && !state.interrupted,
    inRound(),
    state?.pausedAt != null,
    state?.phase === 'LOBBY',
    (canEndMatch() && !state.interrupted) || !!(state?.arcade && state?.testViews),
    appWindow && !canEnterFullscreen() ? undefined : isFullscreen(),
    tv,
  )
  if (previousHeader === html) return
  const focused = bar.querySelector<HTMLElement>('button:focus')?.dataset.action
  bar.innerHTML = html
  previousHeader = html
  casting?.refresh()
  if (focused)
    bar.querySelector<HTMLElement>(`[data-action="${focused}"]`)?.focus({ preventScroll: true })
}
document.addEventListener('fullscreenchange', updateHeader)
document.addEventListener('webkitfullscreenchange', updateHeader)
function clock() {
  if (!state || ended) return
  const now = state.pausedAt ?? Date.now() + offset
  roundClock(now)
  if (disconnected) return
  if (state.deadline) {
    const ms = Math.min(state.phaseDurationMs || Infinity, Math.max(0, state.deadline - now))
    if (state.flash?.kind === 'timer' && state.flash.stage === 'play') {
      const stopwatch = main.querySelector('[data-stopwatch]')
      const elapsed = state.phaseDurationMs - ms
      if (stopwatch) stopwatch.textContent = elapsed < 2000 ? (elapsed / 1000).toFixed(1).replace('.', ',') + ' s' : '?,? s'
    }
    const remaining = String(Math.ceil(ms / 1000))
    for (const timer of main.querySelectorAll('#seconds, [data-drawing-seconds], [data-arcade-seconds]')) {
      if (timer.textContent !== remaining) timer.textContent = remaining
    }
    const bar = main.querySelector<HTMLElement>('.time-track i')
    if (bar && !state.phaseDurationMs) bar.parentElement!.hidden = true
    if (bar && state.phaseDurationMs)
      bar.style.transform = `scaleX(${Math.min(1, ms / state.phaseDurationMs)})`
    main.classList.toggle('urgent', ms <= 5000 && state.phase === 'PHASE_PLAY')
  } else main.classList.remove('urgent')
  arcadeClock()
  const debug = main.querySelector('.arcade-debug')
  if (debug && arcadeLatency) {
    const text = `RTT ${arcadeLatency.rtt} ms · incertezza ±${Math.ceil(arcadeLatency.rtt / 2)} ms`
    if (debug.textContent !== text) debug.textContent = text
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action=react], [data-action=send-voice]'))
    button.disabled = state.reactionAt > now
}
setInterval(clock, 100)

function announce() {
  const target = document.querySelector('#announcement')!
  const q = state.question
  let message: string
  if (state.phase === 'LOBBY') message = `Lobby. ${state.active} giocatori connessi.`
  else if (state.phase === 'ROUND_INTRO')
    message = `${state.title}. ${state.readyCount} di ${state.active} pronti.`
  else if (state.flash) message = phaseName(state) + '. ' + (state.flash.result?.solution ?? state.flash.instructions)
  else if (q) {
    const title = main.querySelector('h1')?.textContent ?? state.title
    message = q.result
      ? `Risultati. ${title}`
      : q.selected && !q.canAnswer
        ? 'Invio confermato.'
        : `${phaseName(state)}. ${title}`
  } else message = state.phase === 'GAME_OVER' ? 'Partita conclusa.' : 'Round concluso.'
  if (target.textContent !== message) target.textContent = message
}

function effect(key: string, samples?: string) {
  const item = document.createElement('span')
  item.textContent = emoji[key]
  item.style.left = 8 + Math.random() * 76 + '%'
  document.querySelector('#effects')!.append(item)
  setTimeout(() => item.remove(), 2200)
  if (!muted) audio?.play(key, samples)
}
function send(type: string, extra = {}) {
  if (socket.readyState !== WebSocket.OPEN) return notice('Attendi la riconnessione.')
  if (host && state?.testViews && type === 'ready') {
    type = 'test_ready'
    extra = { id: state.testViews[testPlayer].me }
  }
  if (host && state?.testViews && type === 'answer') {
    type = 'test_answer'
    extra = { ...extra, id: state.testViews[testPlayer].me }
  }
  socket.send(JSON.stringify({ type, ...extra }))
}
function retryWhenOnline() {
  if (!ended && socket.readyState === WebSocket.CLOSED) {
    clearTimeout(retry)
    connect()
  }
}
window.addEventListener('online', retryWhenOnline)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) retryWhenOnline()
})

function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  socket = new WebSocket(protocol + '//' + location.host + (tv ? '/ws/tv' : host ? '/ws/host' : '/ws/play') + roomQuery)
  updateHeader()
  let lastMessage = Date.now()
  let heartbeat = 0
  socket.onopen = () => {
    if (room && !tv) {
      lastMessage = Date.now()
      send('heartbeat')
      heartbeat = window.setInterval(() => {
        if (socket.readyState !== WebSocket.OPEN) return
        if (Date.now() - lastMessage > 12000) socket.close()
        else send('heartbeat')
      }, 3000)
    }
    reconnectDelay = 1200
    updateHeader()
    const token = !host && localStorage.getItem(storageKey)
    joining = !host && !!token
    if (joining) send('resume', { token })
  }
  socket.onclose = (e) => {
    clearInterval(heartbeat)
    disconnected = true
    if (dialog.open && dialog.classList.contains('media-editor')) dialog.close()
    pauseActions.textContent = ''
    syncMusic()
    updateHeader()
    cancelArcade()
    arcadeSequences.clear()
    arcadePing = undefined
    arcadeLatency = undefined
    nextArcadePing = 0
    if (state) updateArcade()
    if (e.code === 4001 || e.code === 4002) {
      ended = true
      main.inert = false
      interlude.hidden = true
      allowScreenSleep()
      if (dialog.open) dialog.close()
      disposeArcade()
      document.querySelector('header .tools')?.remove()
    }
    if (e.code === 4001) {
      main.textContent = 'Hai aperto la partita in un’altra scheda.'
      return
    }
    if (e.code === 4002) {
      voices.sync()
      main.textContent = 'Partita scaduta.'
      if (!host) localStorage.removeItem(storageKey)
      return
    }
    retry = window.setTimeout(connect, reconnectDelay)
    if (room) reconnectDelay = Math.min(reconnectDelay * 2, 30000)
  }
  socket.onmessage = (event) => {
    lastMessage = Date.now()
    const msg = JSON.parse(event.data)
    if (msg.type === 'identity') {
      joining = false
      if (msg.token) {
        localStorage.setItem(storageKey, msg.token)
        localStorage.setItem('playerId', msg.playerId)
      } else {
        localStorage.removeItem(storageKey)
        localStorage.removeItem('playerId')
      }
    }
    if (msg.type === 'notice') notice(msg.message)
    if (msg.type === 'settings_saved') {
      if (dialog.open && dialog.classList.contains('match-settings')) dialog.close()
      clearTimeout(savedSettingsTimer)
      savedSettingsTimer = window.setTimeout(() => {
        savedSettingsTimer = 0
        main.querySelector('.match-lobby')?.classList.remove('saved')
      }, 2400)
      document.querySelector('#announcement')!.textContent = 'Impostazioni salvate.'
    }
    if (msg.type === 'reaction') effect(msg.button, msg.samples)
    if (msg.type === 'arcade_frame' && !joining) receiveArcadeFrame(msg)
    if (msg.type === 'arcade_pong' && msg.nonce === arcadePing?.nonce && arcadePing) {
      const received = Date.now()
      arcadeLatency = { rtt: received - arcadePing.sent, offset: msg.now - (received + arcadePing.sent) / 2 }
    }
    if (msg.type !== 'state' || joining) return
    const currentFrame = state?.question?.arcade
    const incomingFrame = msg.question?.arcade as ArcadeFrame | undefined
    if (currentFrame && incomingFrame?.roundId === currentFrame.roundId &&
        incomingFrame.revision < currentFrame.revision) return
    const removed = state?.players.length > msg.players.length &&
      (msg.question?.canRevise || msg.question?.kind === 'final_bet')
    const resetScroll = removed || state?.me !== msg.me || state?.phase !== msg.phase || state?.question?.id !== msg.question?.id ||
      state?.flash?.stage !== msg.flash?.stage
    const keepArcade = !resetScroll && msg.phase === 'PHASE_PLAY' && !!msg.question?.arcade &&
      arcadeMounts.size > 0 && !!msg.testViews === !!state?.testViews && msg.me === state?.me
    const previousPhase = state?.phase
    const openDetails =
      !resetScroll && main.querySelector('details[open].game-rules, details[open].round-plan')
    const focused = !resetScroll && main.querySelector<HTMLElement>(':focus')
    const focusAction = focused && focused.dataset.action
    if (resetScroll) {
      clearTimeout(savedSettingsTimer)
      savedSettingsTimer = 0
      if (!state?.me || msg.me) toast.textContent = ''
      document.querySelector('#effects')!.textContent = ''
    }
    // Un altro voto non deve sostituire i pulsanti sotto il dito del giocatore.
    const keepChoices =
      msg.question?.kind !== 'deception' && msg.question?.kind !== 'bunny' && msg.question?.kind !== 'debate' &&
      !host &&
      !resetScroll &&
      state?.question?.canAnswer &&
      msg.question?.canAnswer
    const keepSequence = !resetScroll && msg.flash?.kind === 'sequence' && msg.flash.canAnswer &&
      state?.flash?.id === msg.flash.id && main.querySelector('[data-sequence]') &&
      main.querySelector('[data-action=flash]:enabled')
    const previousQuestion = state && questionForPlayer(state)
    const nextQuestion = questionForPlayer(msg)
    const keepDraftChoices =
      !resetScroll &&
      !!nextQuestion?.canRevise &&
      nextQuestion.canAnswer &&
      previousQuestion?.canAnswer &&
      nextQuestion.id === previousQuestion.id
    const keepLiveDrawing =
      host &&
      !msg.testViews &&
      !resetScroll &&
      msg.question?.kind === 'guess_draw' &&
      !msg.question.result &&
      main.querySelector('[data-live-drawing]')
    const guessStatusChanged = keepLiveDrawing && (
      msg.question.guessAttempts?.length !== state.question?.guessAttempts?.length ||
      msg.question.received !== state.question?.received ||
      msg.question.expected !== state.question?.expected
    )
    // A Mac server started before a rebuild can still serve the new static bundle.
    msg.gameId ??= testGames.find(([, title]) => title === msg.title)?.[0] ?? 'sputtanamento'
    const newRound = state?.gameId !== msg.gameId || state?.roundNumber !== msg.roundNumber ||
      state?.turnNumber !== msg.turnNumber
    const restoreCase = !newRound && state?.me === msg.me && previousQuestion?.deception &&
      nextQuestion?.deception && state.matchNumber === msg.matchNumber && state.pausedAt === null &&
      msg.pausedAt === null ? rememberCaseSelection(main) : undefined
    themeGame(main, msg.gameId)
    for (const player of msg.players as State['players']) {
      if (player.profile === '') player.profile = state?.players.find(p => p.id === player.id)?.profile
    }
    state = msg
    if (!host) voices.sync(state.me)
    disconnected = false
    const qrOpen = pauseActions.querySelector('.resume-qr[open]')
    pauseActions.innerHTML = inRound() && state.pausedAt !== null
      ? pausePanel(state, canEndMatch(), host && !tv) : ''
    if (qrOpen) pauseActions.querySelector('.resume-qr')?.setAttribute('open', '')
    syncMusic()
    updateHeader()
    offset = state.now - Date.now()
    const keepForm =
      !host &&
      !state.me &&
      state.phase === 'LOBBY' &&
      state.players.length < state.max &&
      main.querySelector('#join-form')
    if (keepArcade) {
      updateArcade()
    } else if (!resetScroll && nextQuestion?.wave?.stage === 'dial' && previousQuestion?.id === nextQuestion.id) {
      syncWaveDial(main, nextQuestion.wave.dial!)
    } else if (keepDraftChoices) {
      const selected = draftOption(nextQuestion)
      const joker = main.querySelector<HTMLSelectElement>('#tide-joker')
      if (joker) joker.value = selected?.startsWith('J') ? selected : ''
      for (const option of main.querySelectorAll<HTMLButtonElement>('[data-action=select-answer]')) {
        const pressed = option.dataset.value === selected
        option.classList.toggle('selected', pressed)
        option.setAttribute('aria-pressed', String(pressed))
      }
      const confirm = main.querySelector<HTMLButtonElement>('[data-action=confirm-answer]')
      if (confirm) {
        confirm.disabled = selected === undefined
        if (nextQuestion.parliament && selected !== undefined)
          confirm.textContent = 'Conferma · ' + nextQuestion.options.find(option => option.id === selected)!.label
        if (nextQuestion.code && selected !== undefined)
          confirm.textContent = 'Conferma · ' + main.querySelector('.code-tile[aria-pressed=true] span')!.textContent!.toUpperCase()
      }
    } else if (host && state.testViews) {
      const keepDrawing =
        !resetScroll &&
        state.testViews[testPlayer]?.question?.canAnswer &&
        main.querySelector('.drawing-editor')
      if (keepLiveDrawing) refreshLiveDrawing()
      else if (!keepDrawing) renderTest()
    } else if (keepLiveDrawing) {
      refreshLiveDrawing()
      const status = main.querySelector('.guess-status')
      if (guessStatusChanged && status) status.innerHTML = guessStatus(state)
    } else if (!keepForm && !keepChoices && !keepSequence) {
      disposeArcade()
      main.innerHTML = page(state, host, tv)
      if (!host) voices.shortcuts()
      updateArcade()
      if (savedSettingsTimer) main.querySelector('.match-lobby')?.classList.add('saved')
      mountGameView()
    }
    if (nextQuestion?.parliament) {
      const count = main.querySelector('[data-sh-count]')
      if (count) count.textContent = String(nextQuestion.received)
    }
    const guessFeedback = main.querySelector('.guess-feedback')
    if (guessFeedback) {
      const feedback = nextQuestion?.guessFailed ? 'Tentativo sbagliato. Riprova!' : ''
      if (guessFeedback.textContent !== feedback) guessFeedback.textContent = feedback
    }
    // A vote or ready update also rebuilds the view. Only animate real transitions.
    if ((newRound || resetScroll) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.querySelector('.banner .game-logo, .question .game-logo, .scores .game-logo')?.animate?.(
        [{ scale: '0.65', rotate: '-16deg' }, { scale: '1.09', rotate: '6deg' }, { scale: '1', rotate: '0deg' }],
        { duration: 420, easing: 'ease-out' },
      )
      if (newRound || previousPhase !== state.phase)
        main.querySelector('.game-card, .question.panel h1, .intro > .panel')?.animate?.(
          [{ transform: 'translateY(6px)', opacity: 0.7 }, { transform: 'none', opacity: 1 }],
          { duration: 220, easing: 'ease-out' },
        )
    }
    if (openDetails)
      main.querySelector('details.game-rules, details.round-plan')?.setAttribute('open', '')
    if (focusAction && focused && !focused.isConnected) {
      const match = [...main.querySelectorAll<HTMLElement>('[data-action]')].find(
        (item) => item.dataset.action === focusAction && item.dataset.value === focused.dataset.value,
      )
      match?.focus({ preventScroll: true })
    }
    if (previousPhase && previousPhase !== 'LOBBY' && state.phase === 'LOBBY' && state.me)
      notice(
        previousPhase === 'GAME_OVER' ? 'Di nuovo in lobby!' : 'Partita chiusa. Sei di nuovo in lobby.',
      )
    if (!keepLiveDrawing && !keepChoices && !savedSettingsTimer) announce()
    const keptSelection = restoreCase?.()
    if (resetScroll && !keptSelection) window.scrollTo(0, 0)
    if (dialog.open && dialog.classList.contains('tv-help')) casting?.updateAddress(state.joinUrl)
    if (dialog.open && !dialog.classList.contains('screen-help')) {
      if (dialog.classList.contains('media-editor')) {
        if (resetScroll || state.pausedAt !== null || !state.me ||
            (dialog.classList.contains('voices') && !main.querySelector('.reactions'))) dialog.close()
      } else if (dialog.classList.contains('rules-dialog')) {
        const rulesEnded = previousPhase === 'LOBBY' ? state.phase !== 'LOBBY' : !inRound() || newRound
        if (rulesEnded || (state.flash && previousPhase !== 'FLASH')) dialog.close()
        else updateRulesStatus()
      } else if (dialog.classList.contains('end-match')) {
        if (
          !canEndMatch() ||
          dialog.querySelector<HTMLElement>('[data-action=confirm-end]')?.dataset.value !==
            String(state.matchNumber)
        )
          dialog.close()
      } else if (dialog.classList.contains('match-settings')) {
        if (!state.lobbySettings) dialog.close()
        else syncRoundSettings()
      } else if (!dialog.classList.contains('network')) dialog.innerHTML = settings(state)
      else if (state.phase !== 'LOBBY') dialog.close()
      else syncNetwork(dialog, state)
    }
    clock()
  }
}
dialog.addEventListener('close', () => {
  if (dialog.open) return
  dialog.textContent = ''
  dialog.className = ''
})
window.addEventListener('focus', () => {
  if (
    host &&
    dialog.open &&
    dialog.classList.contains('network') &&
    !state.configuring &&
    socket.readyState === WebSocket.OPEN
  )
    send('mac', { action: 'inspect' })
})
main.addEventListener('input', (event) => {
  const field = event.target as HTMLInputElement
  if (field.id !== 'name') return
  main.querySelector('#name-length')!.textContent = `${field.value.length} / 16`
  main.querySelector('#name-error')!.textContent = ''
  field.removeAttribute('aria-invalid')
})
dialog.addEventListener('input', (event) => {
  const field = event.target as HTMLInputElement
  if (field.type === 'number') {
    const needsPositive = field.id !== 'transition-sec'
    field.setCustomValidity(needsPositive && field.valueAsNumber <= 0 ? 'Inserisci un tempo positivo.' : '')
  }
})
dialog.addEventListener(
  'invalid',
  (event) => {
    const section = (event.target as Element).closest('details')
    if (section) section.open = true
  },
  true,
)
function triviaSelection(data: FormData, index: number) {
  return {
    decks: data.getAll(`trivia-decks-${index}`).map(String),
    categories: data.getAll(`trivia-categories-${index}`).map(String),
  }
}

function readDeceptionSettings(data: FormData, index: number) {
  return parseDeceptionSettings({
    pack: data.get(`dec-pack-${index}`),
    cards: Number(data.get(`dec-cards-${index}`)),
    roles: data.get(`dec-roles-${index}`),
    events: data.has(`dec-events-${index}`),
    technician: data.has(`dec-technician-${index}`),
    insider: data.has(`dec-insider-${index}`),
    guard: data.has(`dec-guard-${index}`),
  })
}

function syncRoundSettings() {
  const form = dialog.querySelector<HTMLFormElement>('#match-settings-form')
  if (!form) return
  const manualResults = [...form.querySelectorAll<HTMLSelectElement>('select[name=game]')].every(select => ['wavelength', 'codenames', 'deception', 'secret_hitler'].includes(select.value))
  for (const field of form.querySelectorAll<HTMLInputElement>('#reveal-sec, #transition-sec')) {
    field.hidden = field.disabled = manualResults
    form.querySelector<HTMLLabelElement>(`label[for="${field.id}"]`)!.hidden = manualResults
  }
  let error = ''
  for (const option of form.querySelectorAll<HTMLOptionElement>('select[name=game] option')) {
    if (option.value === 'alta_marea') option.textContent = `Alta Marea (${tideMin}–${tideMax} giocatori)`
    else if (option.value === 'secret_hitler') option.textContent = 'Secret Hitler (5–10 giocatori)'
    else if (option.value === 'deception') option.textContent = 'Deception (4–14 giocatori)'
    else if (option.value === 'codenames') option.textContent = `Codenames (2–${state.max} giocatori)`
    else if (option.value === 'wavelength') option.textContent = `Wavelength (2–${state.max} giocatori)`
    else continue
    const limit = playerLimitError(option.value, state.players.length, state.active)
    option.disabled = !!limit
    if (option.selected && limit) error = limit
  }
  for (const round of form.querySelectorAll<HTMLElement>('.round-settings')) {
    const index = Number(round.dataset.round)
    const guard = round.querySelector<HTMLInputElement>(`[name=dec-guard-${index}]`)
    if (!guard) continue
    guard.disabled = round.querySelector<HTMLSelectElement>(`[name=dec-roles-${index}]`)!.value !== 'both'
    if (guard.disabled) guard.checked = false
    const limit = deceptionMax(readDeceptionSettings(new FormData(form), index))
    error ||= playerLimitError('deception', state.players.length, state.active, limit)
  }
  form.querySelector<HTMLButtonElement>('.match-settings-actions .primary')!.disabled = !!error
  const warning = form.querySelector<HTMLElement>('.match-settings-error')!
  if (error || warning.dataset.limit) {
    warning.textContent = error
    warning.dataset.limit = error ? 'true' : ''
  }
}

dialog.addEventListener('change', (event) => {
  const field = event.target as HTMLSelectElement | HTMLInputElement
  if (field.id === 'network-ip') send('network', { ip: field.value })
  const lobby = state.lobbySettings
  if (!lobby) return
  const { catalog, defaults } = lobby
  if (field.id === 'round-count') {
    const list = dialog.querySelector('#round-settings-list')!
    const count = Number(field.value)
    while (list.childElementCount > count) list.lastElementChild!.remove()
    for (let index = list.childElementCount; index < count; index++) {
      const round = defaults.rounds[index] ?? defaults.rounds[0]
      list.insertAdjacentHTML('beforeend', roundFields(state, round, index))
    }
  }
  if (field.id === 'round-count') syncRoundSettings()
  const round = field.closest<HTMLElement>('.round-settings')
  if (!round) return
  const index = Number(round.dataset.round)
  if (field.name === 'game') {
    const game = catalog.find(({ id }) => id === field.value)!
    round.querySelector('.round-game-rules-content')!.innerHTML = gameRulesContent({ ...state, gameId: game.id, title: game.title, arcade: undefined })
    round.querySelector('.round-timing')!.innerHTML = roundTiming(state, game, index)
    round.querySelector('.round-options')!.innerHTML = roundOptions(state, index, { game: game.id })
  }
  if (field.name === 'game' || field.name.startsWith('dec-')) syncRoundSettings()
  if (field instanceof HTMLInputElement && field.name === `wave-timed-${index}`) {
    const times = round.querySelector<HTMLFieldSetElement>('.wave-times')!
    times.disabled = times.hidden = !field.checked
  }
  if (field.name.startsWith('trivia-')) {
    const selection = triviaSelection(new FormData(field.form!), index)
    round.querySelector('.trivia-availability')!.textContent = triviaAvailability(lobby, selection)
  }
})
dialog.addEventListener('submit', (event) => {
  event.preventDefault()
  const form = event.target as HTMLFormElement
  if (form.id === 'wifi-form') {
    void showCodes(dialog)
    return
  }
  if (form.id !== 'match-settings-form' || !state.lobbySettings) return
  const data = new FormData(form)
  const rounds = data.getAll('game').map((id, index) => {
    const game = state.lobbySettings!.catalog.find((game) => game.id === id)!
    return {
      game: game.id,
      turns: Number(data.get(`turns-${index}`)),
      seconds: Object.fromEntries(
        game.timers.map(({ key, seconds }) => [key, Number(data.get(`time-${index}-${key}`) ?? seconds)]),
      ),
      ...(game.id === 'bunny_hops' ? { bunnyPlus: data.has(`bunny-plus-${index}`) } : {}),
      ...(game.id === 'deception' ? { deception: readDeceptionSettings(data, index) } : {}),
      ...(game.id === 'codenames' ? { code: {
        mode: data.get(`code-mode-${index}`),
        pack: data.get(`code-pack-${index}`),
      } } : {}),
      ...(game.id === 'wavelength' ? { wave: {
        timed: data.has(`wave-timed-${index}`),
        mode: data.get(`wave-mode-${index}`),
        language: data.get(`wave-language-${index}`),
        pack: data.get(`wave-pack-${index}`),
      } } : {}),
      ...(game.id === 'alta_marea' ? { tideMode: data.get(`mode-${index}`) } : {}),
      ...(game.id === 'obiezione' ? { debate: {
        pack: data.get(`pack-${index}`),
        target: Number(data.get(`target-${index}`)),
        exchanges: Number(data.get(`exchanges-${index}`)),
        helps: Number(data.get(`helps-${index}`)),
        lineup: Object.fromEntries(state.players.map(({ id }) =>
          [id, data.get(`role-${index}-${id}`)]).filter(([, role]) => role && role !== 'auto')),
      } } : {}),
      ...(game.id === 'trivia' ? { trivia: triviaSelection(data, index) } : {}),
      ...(game.id === 'impostore' ? { impostorePack: data.get(`pack-${index}`) } : {}),
    }
  })
  form.querySelector('.match-settings-error')!.textContent = ''
  send('match_settings', {
    settings: {
      rounds,
      revealSec: Number(data.get('revealSec') ?? state.lobbySettings.current.revealSec),
      transitionSec: Number(data.get('transitionSec') ?? state.lobbySettings.current.transitionSec),
    },
  })
})
main.addEventListener('change', async (event) => {
  const control = event.target as HTMLInputElement | HTMLSelectElement
  if (control.id === 'code-language') {
    syncCodeWords(main, questionForPlayer(state)!.code!, codeLanguageKey(), true)
    fitCurrentCard()
    return
  }
  if (control.id === 'tide-joker') return selectAnswer(control.value)
  if (control instanceof HTMLInputElement && control.id === 'prefer-allin') {
    if (control.dataset.choice) selectAnswer(control.dataset.choice)
    return
  }
  if (control instanceof HTMLSelectElement && control.form?.id === 'infame-form') {
    const form = control.form
    const target = form.querySelector<HTMLSelectElement>('#infame-target')!
    const second = form.querySelector<HTMLSelectElement>('#infame-second')
    if (second) {
      for (const option of target.options)
        option.disabled = !option.value || option.value === second.value
      for (const option of second.options)
        option.disabled = !option.value || option.value === target.value
    }
    const valid = target.value !== '' && (!second || second.value !== '')
    form.querySelector('button')!.disabled = !valid
    if (valid) selectAnswer(second ? `${target.value},${second.value}` : target.value)
    return
  }
  const input = event.target as HTMLInputElement
  if (input.id !== 'photo' || !input.files?.[0]) return
  const file = input.files[0]
  const { matchNumber, me } = state
  input.value = ''
  if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
    notice('Scegli una foto di massimo 10 MB.')
    return
  }
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    let quality = 0.75,
      photo = canvas.toDataURL('image/jpeg', quality)
    while (photo.length > 45000 && quality > 0.15) {
      quality -= 0.1
      photo = canvas.toDataURL('image/jpeg', quality)
    }
    if (photo.length > 45000) throw new Error()
    if (state.phase === 'LOBBY' && state.me === me && state.matchNumber === matchNumber)
      send('photo', { photo })
  } catch {
    notice('Impossibile elaborare questa foto.')
  }
})
main.addEventListener('submit', (event) => {
  event.preventDefault()
  const caseForm = event.target as HTMLFormElement
  if (caseForm.dataset.case) {
    const choice = [caseForm.dataset.case, ...new FormData(caseForm).values()].join(':')
    send('answer', { choice, question: questionForPlayer(state)!.id })
    return
  }
  if ((event.target as HTMLFormElement).id === 'code-clue') {
    const data = new FormData(event.target as HTMLFormElement)
    send('answer', { choice: data.get('number') + ':' + String(data.get('word')).trim(), question: questionForPlayer(state)!.id })
    return
  }
  if (['guess-form', 'chain-form', 'impostore-guess-form'].includes((event.target as HTMLFormElement).id)) {
    const reply = (event.target as HTMLFormElement).querySelector<HTMLInputElement>('#reply')!
    send('answer', { choice: reply.value, question: questionForPlayer(state)!.id })
    if ((event.target as HTMLFormElement).id === 'guess-form') reply.select()
    return
  }
  if ((event.target as HTMLFormElement).id === 'final-bet-form') {
    const data = new FormData(event.target as HTMLFormElement)
    const bet: { amount: number; target?: string; sabotage?: string } = {
      amount: Number(data.get('amount')),
    }
    if (data.has('target')) {
      bet.target = String(data.get('target'))
      bet.sabotage = String(data.get('sabotage'))
    }
    send('answer', { choice: JSON.stringify(bet), question: state.question!.id })
    return
  }
  if ((event.target as HTMLFormElement).id === 'infame-form') {
    const data = new FormData(event.target as HTMLFormElement)
    const target = String(data.get('target'))
    const second = data.get('target2')
    if (second === target) {
      notice('Scegli due persone diverse.')
      return
    }
    send('answer', { choice: second ? `${target},${second}` : target, question: questionForPlayer(state)!.id })
    return
  }
  if (['write-form', 'title-form', 'meme-form'].includes((event.target as HTMLFormElement).id)) {
    const text = document.querySelector<HTMLInputElement>('#reply')!.value
    send('answer', { choice: text, question: state.question!.id })
    return
  }
  const data = new FormData(event.target as HTMLFormElement)
  send('join', { name: data.get('name') })
})
function enableAudio() {
  if (!window.AudioContext) return
  audio ??= createReactionAudio()
  audio.resume()
  syncMusic()
  updateHeader()
}
function syncMusic() {
  const question = state?.question
  audio?.music(
    !muted && inRound() && state.pausedAt === null && socket.readyState === WebSocket.OPEN &&
    question?.kind !== 'prefer_speech' && question?.debate?.stage !== 'speech' &&
    question?.impostore?.stage !== 'clue' && question?.impostore?.stage !== 'discussion' &&
    question?.impostore?.stage !== 'extra_clue' &&
    !(question?.bunny?.song && question.bunny.stage === 'play'),
  )
}
function selectAnswer(choice: string) {
  const wager = main.querySelector<HTMLInputElement>('#prefer-allin')
  if (wager) wager.dataset.choice = choice
  send('answer', {
    choice: wager?.checked ? choice + ':allin' : choice,
    question: questionForPlayer(state)!.id,
    draft: true,
  })
}
function flashTap(button: HTMLButtonElement) {
  const flash = state.flash
  if (!flash?.canAnswer || socket.readyState !== WebSocket.OPEN) return
  let choice = button.dataset.value!
  if (flash.kind === 'sequence') {
    const output = main.querySelector<HTMLOutputElement>('[data-sequence]')!
    choice = output.dataset.sequence! + choice
    output.dataset.sequence = choice
    output.value = [...choice.padEnd(3, '_')].map((n) => flash.options![Number(n)] ?? '_').join(' ')
    if (choice.length < 3) return
  }
  for (const control of main.querySelectorAll<HTMLButtonElement>('[data-action=flash]')) control.disabled = true
  send('answer', { choice, question: flash.id })
}

// For timed taps use first contact, including when a decoy changes before release.
main.addEventListener('pointerdown', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button.flash-tap')
  if (button && !button.disabled && event.button === 0) flashTap(button)
})

document.addEventListener('click', async (event) => {
  const button = (event.target as Element).closest('button')
  if (host && state?.arcade && !muted && button?.dataset.action !== 'sound') arcadeSound.unlock()
  if (host && !muted && button?.dataset.action !== 'sound') {
    if (audio) audio.resume()
    else enableAudio()
  }
  if (!button || button.disabled) return
  const { action, value } = button.dataset
  switch (action) {
    case 'flash':
      if (!button.classList.contains('flash-tap') || event.detail === 0) flashTap(button)
      break
    case 'pause':
    case 'unpause':
      send(action, { matchNumber: state.matchNumber })
      break
    case 'rules':
      cancelArcade()
      dialog.className = 'rules-dialog'
      dialog.innerHTML = rulesDialog(state)
      updateRulesStatus()
      dialog.showModal()
      break
    case 'test_start':
      send('test_start', { game: value })
      break
    case 'test-restart':
      send('test_start', { game: document.querySelector<HTMLSelectElement>('#test-game')!.value })
      break
    case 'test-player':
      if (testPlayer === Number(value)) break
      testPlayer = Number(value)
      if (state.phase === 'PHASE_PLAY' && state.arcade) {
        for (const player of main.querySelectorAll<HTMLElement>('[data-action=test-player]'))
          player.setAttribute('aria-pressed', String(Number(player.dataset.value) === testPlayer))
        updateArcade()
      } else renderTest()
      break
    case 'test_advance':
    case 'test_end':
      send(action)
      break
    case 'panic':
      send('answer', { choice: '__panic__', question: state.question!.id })
      break
    case 'select-answer':
      selectAnswer(value!)
      break
    case 'continue-result':
      if (state.resultConfirmation)
        send('answer', { choice: 'continue', question: state.resultConfirmation.id })
      break
    case 'confirm-answer':
      send('answer', { choice: null, question: questionForPlayer(state)!.id })
      break
    case 'answer':
      if (socket.readyState === WebSocket.OPEN && button.closest('.bunny-actions')) {
        for (const control of main.querySelectorAll<HTMLButtonElement>('.bunny-actions button'))
          control.disabled = true
      }
      const actionQuestion = questionForPlayer(state)!
      send(action, {
        choice:
          value +
          (actionQuestion.kind === 'prefer_vote' &&
          (document.querySelector('#prefer-allin') as HTMLInputElement | null)?.checked
            ? ':allin'
            : ''),
        question: actionQuestion.id,
      })
      break
    case 'ready':
      send('ready')
      break
    case 'profile': {
      const me = state.players.find(p => p.id === state.me)
      if (me && state.phase === 'LOBBY') editProfile(dialog, me, state.allowPhotos, profile => send('profile', { profile }))
      break
    }
    case 'voices':
      voices.open()
      clock()
      break
    case 'send-voice':
      if (state.reactionAt <= Date.now() + offset) voices.send(Number(value))
      break
    case 'react':
      send(action, { button: value })
      break
    case 'replay':
    case 'start':
    case 'leave':
      send(action)
      break
    case 'sound':
      muted = !!audio && !muted
      if (muted) {
        audio?.stop()
        arcadeSound.stop()
        syncMusic()
        updateHeader()
      } else {
        enableAudio()
        if (state?.arcade) arcadeSound.unlock()
      }
      if (!tv) localStorage.setItem('muted', String(muted))
      break
    case 'network':
      dialog.className = 'network'
      dialog.innerHTML = networkSetup()
      syncNetwork(dialog, state)
      dialog.showModal()
      send('mac', { action: 'inspect' })
      break
    case 'mac':
      if (
        value === 'stop' &&
        !confirm('Disattivare la rete ZeroChiacchiere? I telefoni collegati verranno disconnessi.')
      )
        break
      if (
        value === 'remove' &&
        !confirm(
          'Rimuovere il servizio SocialGame LAN creato dall’app? Se macOS ne impedisce la rimozione verrà disattivato.',
        )
      )
        break
      send('mac', { action: value })
      break
    case 'kick': {
      const player = state.players.find(p => p.id === value)
      const consequence = state.phase === 'LOBBY' ? 'Potrà rientrare dalla lobby.' :
        state.players.length === 2 ? 'Alla ripresa si passerà al podio.' : 'Non potrà recuperare il posto in questa partita.'
      if (player && confirm(`Rimuovere ${player.name}? ${consequence}`))
        send('kick', { matchNumber: state.matchNumber, target: player.id })
      break
    }
    case 'end-match':
      if (canEndMatch()) {
        dialog.className = 'end-match'
        dialog.innerHTML = endMatchDialog(state)
        dialog.showModal()
      }
      break
    case 'confirm-end':
      if (canEndMatch() && state.matchNumber === Number(value))
        send('end_match', { matchNumber: Number(value) })
      dialog.close()
      break
    case 'settings':
      if (state) {
        dialog.innerHTML = settings(state)
        dialog.showModal()
      }
      break
    case 'match-settings':
      if (state.lobbySettings) {
        dialog.className = 'match-settings'
        dialog.innerHTML = matchSettings(state)
        syncRoundSettings()
        dialog.showModal()
      }
      break
    case 'match-defaults':
      dialog.innerHTML = matchSettings(state, true)
      syncRoundSettings()
      dialog.querySelector<HTMLSelectElement>('#round-count')!.focus()
      break
    case 'close':
      dialog.close()
      break
    case 'reset':
      if (
        confirm(
          state.cloud
            ? 'Ripristinare i valori iniziali?'
            : 'Sovrascrivere config.json e ripristinare i valori iniziali?',
        )
      ) {
        send('reset')
        dialog.close()
      }
      break
    case 'tv':
      casting?.open(state?.joinUrl)
      break
    case 'present':
      await casting?.present(button)
      break
    case 'tv-code':
      await casting?.code(button)
      break
    case 'fullscreen':
      try {
        if (await toggleFullscreen()) break
      } catch {
        // Offer the browser's alternative if fullscreen is blocked.
      }
      dialog.className = 'screen-help'
      dialog.innerHTML = `<h2 id="dialog-title">Schermo intero</h2>
        <p>${matchMedia('(pointer: coarse)').matches
          ? 'Nel menu del browser o in Condividi scegli Aggiungi alla schermata Home e attiva Apri come app web, se compare. Poi apri il gioco dall’icona sulla Home.'
          : 'Usa il comando Schermo intero nel menu del browser, se disponibile.'}</p>
        <button class="secondary" data-action="close">Chiudi</button>`
      dialog.showModal()
      break
    case 'copy':
      try {
        await navigator.clipboard.writeText(state.joinUrl)
        notice('Indirizzo copiato!')
      } catch {
        notice(state.joinUrl)
      }
  }
})
connect()
