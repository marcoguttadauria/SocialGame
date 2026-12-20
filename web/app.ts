import './style.css'
import { page, settings, header, emoji, liveDrawing, matchSettings, networkSetup, roundFields, roundTimers, type State } from './views.ts'
import { syncNetwork, showCodes } from './wifi.ts'
import { mountDrawingEditor, paintDrawing, paintDrawingPreviews } from './drawing.ts'

const host = location.pathname === '/host'
const main = document.querySelector('main')!
const dialog = document.querySelector('dialog')!
const toast = document.querySelector<HTMLElement>('#toast')!
const room = new URLSearchParams(location.search).get('room')
const roomQuery = room ? '?' + new URLSearchParams({ room }) : ''
const storageKey = 'socialgame.session' + roomQuery
let reconnectDelay = 1200
let socket: WebSocket
let state: State
let offset = 0
let muted = localStorage.getItem('muted') === 'true'
let audio: AudioContext | undefined
let noticeTimer = 0
let joining = false
let testPlayer = 0
const testGames: [string, string][] = [
  ['sputtanamento', 'Sputtanamento'], ['botta_risposta', 'Botta e risposta'],
  ['galleria_orrori', 'Galleria degli orrori'], ['indovina_parola', 'Indovina la parola'],
  ['catena_disegni', 'Catena di disegni'], ['fabbrica_meme', 'Fabbrica del meme'],
  ['bunny_hops', 'Bunny Hops'], ['preferiresti', 'Preferiresti'], ['infame', 'L’Infame tra Noi'], ['finale', 'La Ghigliottina'],
]

function refreshLiveDrawing() {
  const preview = main.querySelector<HTMLCanvasElement>('canvas[data-live-drawing]')
  if (preview) paintDrawing(preview, state.question?.drawing)
}

function mountGameView(personalQuestion = state.question) {
  paintDrawingPreviews(main)
  refreshLiveDrawing()
  const submit = (choice: string) => send('answer', { choice, question: personalQuestion!.id })
  mountDrawingEditor(main, submit, personalQuestion?.kind === 'guess_draw'
    ? { initial: personalQuestion.drawing, update: submit }
    : undefined)
}

function renderTest() {
  const views = state.testViews!
  testPlayer = Math.min(testPlayer, views.length - 1)
  const personal = { ...state, ...views[testPlayer] }
  main.innerHTML = `<section class="panel"><h2>Modalità test</h2><p>Controlla ogni giocatore da questa schermata. Le risposte e i ruoli sono visibili solo all’host.</p><label>Minigioco <select id="test-game">${testGames.map(([id, name]) => `<option value="${id}" ${name === state.title ? 'selected' : ''}>${name}</option>`).join('')}</select></label> <button class="secondary" data-action="test-restart">Avvia gioco scelto</button> <button class="secondary" data-action="test_advance" ${state.deadline || state.phase === 'ROUND_INTRO' ? '' : 'disabled'}>Avanza fase</button> <button class="secondary" data-action="test_end">Esci dal test</button><p>Giocatore: ${views.map((v, i) => `<button class="${i === testPlayer ? 'primary' : 'secondary'}" data-action="test-player" data-value="${i}">${v.players.find((p) => p.id === v.me)!.name}</button>`).join(' ')}</p></section>${page(personal, false)}`
  main.querySelector('.reactions')?.remove()
  if (personal.question?.kind === 'guess_draw' && !personal.question.result && !personal.question.guessArtist)
    main.insertAdjacentHTML('beforeend', liveDrawing())
  mountGameView(personal.question)
}

document.body.className = host ? 'host' : 'phone'
document.title = host ? 'ZeroChiacchiere · Host' : 'ZeroChiacchiere · Gioca'
function notice(message: string) {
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
function updateHeader() {
  document.querySelector('header')!.innerHTML = header(host, muted, socket.readyState === WebSocket.OPEN)
}
function clock() {
  if (!state) return
  const now = Date.now() + offset
  const remaining = String(Math.max(0, Math.ceil((state.deadline - now) / 1000)))
  for (const timer of main.querySelectorAll('#seconds, [data-drawing-seconds]'))
    if (timer.textContent !== remaining) timer.textContent = remaining
  document.querySelectorAll<HTMLButtonElement>('.reactions button').forEach((button) => {
    button.disabled = state.reactionAt > now
  })
}
setInterval(clock, 100)

function effect(key: string) {
  const item = document.createElement('span')
  item.textContent = emoji[key]
  item.style.left = 8 + Math.random() * 76 + '%'
  document.querySelector('#effects')!.append(item)
  setTimeout(() => item.remove(), 2200)
  if (muted || !audio) return
  const sounds: Record<string, number[]> = {
    booo: [260, 195, 146, 110],
    scoreggia: [99, 88, 102, 72, 48],
    applauso_sarcastico: [560, 840, 1120],
    clown: [390, 260, 390, 185],
  }
  const context = audio
  sounds[key].forEach((hz, i) => {
    const tone = context.createOscillator()
    const gain = context.createGain()
    const start = context.currentTime + i * 0.105
    tone.type = key === 'scoreggia' ? 'sawtooth' : 'triangle'
    tone.frequency.setValueAtTime(hz, start)
    tone.frequency.exponentialRampToValueAtTime(hz * 0.8, start + 0.16)
    gain.gain.setValueAtTime(0.14, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24)
    tone.connect(gain).connect(context.destination)
    tone.start(start)
    tone.stop(start + 0.25)
  })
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
function connect() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  socket = new WebSocket(protocol + '//' + location.host + (host ? '/ws/host' : '/ws/play') + roomQuery)
  updateHeader()
  socket.onopen = () => {
    reconnectDelay = 1200
    updateHeader()
    const token = localStorage.getItem(storageKey)
    joining = !host && !!token
    if (joining) send('resume', { token })
  }
  socket.onclose = (e) => {
    updateHeader()
    if (e.code === 4001) {
      main.textContent = 'Hai aperto la partita in un’altra scheda.'
      return
    }
    if (e.code === 4002) {
      main.textContent = 'Partita scaduta.'
      localStorage.removeItem(storageKey)
      return
    }
    setTimeout(connect, reconnectDelay)
    if (room) reconnectDelay = Math.min(reconnectDelay * 2, 30000)
  }
  socket.onmessage = (event) => {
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
      notice('Impostazioni salvate.')
    }
    if (msg.type === 'reaction') effect(msg.button)
    if (msg.type !== 'state' || joining) return
    const resetScroll = state?.phase !== msg.phase || state?.question?.id !== msg.question?.id
    const rulesWereOpen = !resetScroll && main.querySelector('.game-rules[open]')
    // Un altro voto non deve sostituire i pulsanti sotto il dito del giocatore.
    const keepChoices = msg.question?.kind !== 'bunny' && !host && !resetScroll && state?.question?.canAnswer && msg.question?.canAnswer
    const keepLiveDrawing = host && !resetScroll && msg.question?.kind === 'guess_draw' &&
      !msg.question.result && msg.question.received === state.question?.received &&
      msg.question.expected === state.question?.expected && main.querySelector('[data-live-drawing]')
    state = msg
    offset = state.now - Date.now()
    const keepForm =
      !host &&
      !state.me &&
      state.phase === 'LOBBY' &&
      state.players.length < state.max &&
      main.querySelector('form')
    if (host && state.testViews) {
      const keepDrawing = !resetScroll && state.testViews[testPlayer]?.question?.canAnswer && main.querySelector('.drawing-editor')
      if (keepLiveDrawing) refreshLiveDrawing()
      else if (!keepDrawing) renderTest()
    } else if (keepLiveDrawing) {
      refreshLiveDrawing()
    } else if (!keepForm && !keepChoices) {
      main.innerHTML = page(state, host)
      mountGameView()
    }
    if (rulesWereOpen) main.querySelector<HTMLDetailsElement>('details.game-rules')?.setAttribute('open', '')
    if (resetScroll) window.scrollTo(0, 0)
    if (dialog.open) {
      if (dialog.classList.contains('match-settings')) {
        if (!state.lobbySettings) dialog.close()
      } else if (!dialog.classList.contains('network')) dialog.innerHTML = settings(state)
      else if (state.phase !== 'LOBBY') dialog.close()
      else syncNetwork(dialog, state)
    }
    clock()
  }
}
dialog.addEventListener('close', () => {
  dialog.replaceChildren()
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
dialog.addEventListener('change', (event) => {
  const field = event.target as HTMLSelectElement
  if (field.id === 'network-ip') send('network', { ip: field.value })
  if (!state.lobbySettings) return
  const { catalog, defaults } = state.lobbySettings
  if (field.id === 'round-count') {
    const list = dialog.querySelector('#round-settings-list')!
    const count = Number(field.value)
    while (list.childElementCount > count) list.lastElementChild!.remove()
    for (let index = list.childElementCount; index < count; index++) {
      const round = defaults.rounds[index] ?? defaults.rounds[0]
      list.insertAdjacentHTML('beforeend', roundFields(catalog, round, index))
    }
  }
  if (field.name === 'game') {
    const round = field.closest<HTMLElement>('.round-settings')!
    const game = catalog.find(({ id }) => id === field.value)!
    round.querySelector('.round-timers')!.innerHTML = roundTimers(game, Number(round.dataset.round))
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
      seconds: Object.fromEntries(game.timers.map(({ key }) => [key, Number(data.get(`time-${index}-${key}`))])),
    }
  })
  form.querySelector('.match-settings-error')!.textContent = ''
  send('match_settings', { settings: { rounds, revealSec: Number(data.get('revealSec')) } })
})
main.addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement
  if (input.id !== 'photo' || !input.files?.[0]) return
  const file = input.files[0]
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
    send('photo', { photo })
  } catch {
    notice('Impossibile elaborare questa foto.')
  }
  input.value = ''
})
main.addEventListener('submit', (event) => {
  event.preventDefault()
  if (['guess-form', 'chain-form'].includes((event.target as HTMLFormElement).id)) {
    const reply = (event.target as HTMLFormElement).querySelector<HTMLInputElement>('#reply')!
    send('answer', { choice: reply.value, question: state.question!.id })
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
    send('answer', { choice: second ? `${target},${second}` : target, question: state.question!.id })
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
document.addEventListener('click', async (event) => {
  if (host && !muted) {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  }
  const button = (event.target as Element).closest('button')
  if (!button || button.disabled) return
  const { action, value } = button.dataset
  switch (action) {
    case 'test_start':
      send('test_start', { game: value })
      break
    case 'test-restart':
      send('test_start', { game: document.querySelector<HTMLSelectElement>('#test-game')!.value })
      break
    case 'test-player':
      testPlayer = Number(value)
      renderTest()
      break
    case 'test_advance':
    case 'test_end':
      send(action)
      break
    case 'panic':
      send('answer', { choice: '__panic__', question: state.question!.id })
      break
    case 'answer':
      send(action, {
        choice:
          value +
          (state.question!.kind === 'prefer_vote' &&
          (document.querySelector('#prefer-allin') as HTMLInputElement | null)?.checked
            ? ':allin'
            : ''),
        question: state.question!.id,
      })
      break
    case 'ready':
      send('ready')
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
      muted = !muted
      if (!muted) {
        audio ??= new AudioContext()
        void audio.resume()
      }
      localStorage.setItem('muted', String(muted))
      updateHeader()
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
        dialog.showModal()
      }
      break
    case 'match-defaults':
      dialog.innerHTML = matchSettings(state, true)
      dialog.querySelector<HTMLSelectElement>('#round-count')!.focus()
      break
    case 'close':
      dialog.close()
      break
    case 'reset':
      if (confirm(state.cloud ? 'Ripristinare i valori iniziali?' : 'Sovrascrivere config.json e ripristinare i valori iniziali?')) {
        send('reset')
        dialog.close()
      }
      break
    case 'fullscreen':
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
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
