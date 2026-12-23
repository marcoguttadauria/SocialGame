import { gameLogo } from './game-art.ts'
import { arcadePresentation } from './arcade/core/presentation.ts'
import type { MacStatus } from '../src/macos.ts'
import { gameGuide, phaseName, phaseRules } from './game-guide.ts'
import { avatar, icon } from './icons.ts'
import type { BunnyTeam, QuestionView } from '../src/games/round.ts'
import type { Snapshot } from '../src/room.ts'
import type { Network } from '../src/network.ts'
import type { GameSettings, RoundSettings } from '../src/match-settings.ts'
import { drawingColor, drawingLimits, drawingSize, drawingTools } from '../src/drawing.ts'

export type State = Snapshot & {
  cloud?: boolean
  mac?: MacStatus
  configuring?: boolean
  now: number
  joinUrl: string
  networks: Network[]
  selected?: string
  testViews?: Snapshot[]
}
type Player = State['players'][number]
export const emoji: Record<string, string> = {
  booo: '👎',
  scoreggia: '💨',
  applauso_sarcastico: '👏',
  clown: '🤡',
}
const art = '<img class="mascot" src="/mascot.svg" alt="">'
const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const signed = (n: number) => (n > 0 ? '+' + n : String(n))
function stats(s: State) {
  const { activity, duration } = gameGuide(s)
  return `<div class="stats"><span>${icon('question')} ${esc(activity)}</span>
    ${duration ? `<span>${icon('clock')} ${esc(duration)}</span>` : ''}</div>`
}

export function header(host: boolean, muted: boolean, online: boolean, managing = false, inRound = false, paused = false, inLobby = false, pausable = managing) {
  return `<div class="brand"><svg viewBox="0 0 48 40" aria-hidden="true"><path fill="currentColor" d="M11 3h29q8 0 6 8l-4 17q-1 5-7 5H20L8 40l2-7H7q-8 0-6-8L5 9q1-6 6-6"/><path stroke="#18181a" stroke-width="4" stroke-linecap="round" d="M11 18h10m-4-5-2 10m15-3v.2m6-6v.2"/></svg>Zero<span>Chiacchiere</span></div>
  <div class="tools">
    <span role="status" class="status ${online ? '' : 'off'}"><i></i>${online ? (host ? 'Server online' : 'Online') : 'Riconnessione…'}</span>
    ${inRound || inLobby ? `<button class="${inLobby ? 'lobby-rules' : 'round-tool'}" data-action="rules">${icon('book')}Regole</button>` : ''}
    ${inRound && pausable ? `<button class="round-tool pause" data-action="${paused ? 'unpause' : 'pause'}">${icon(paused ? 'play' : 'pause')}${paused ? 'Riprendi' : 'Pausa'}</button>` : ''}
    ${managing ? `<button class="end-game" data-action="end-match" aria-label="Chiudi partita">${icon('close')} <span>Chiudi partita</span></button>` : ''}
    ${
      host
        ? `<button data-action="sound" aria-pressed="${!muted}" title="${muted ? 'Attiva audio' : 'Disattiva audio'}">${icon(muted ? 'muted' : 'sound')}</button>
      <button data-action="fullscreen" title="Schermo intero">${icon('fullscreen')}</button>
      <button data-action="settings" title="Impostazioni">${icon('settings')}</button>`
        : ''
    }
  </div>`
}

function banner(s: State) {
  return `<section class="banner"><div><div class="tag">${icon('bolt')} Round ${s.roundNumber} di ${s.roundTitles.length}</div>
    <h1>${esc(s.title)}</h1>${stats(s)}</div>${gameLogo(s.gameId)}</section>`
}

function roster(s: State) {
  return `<div role="list" class="roster ${s.players.length > 9 ? 'crowded' : ''}">${s.players
    .map(
      (p) =>
        `<div role="listitem" class="person ${p.online ? '' : 'absent'}">${avatar(p.avatar)}<span>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}${p.id === s.hostId ? `<small>${icon('crown')} Host</small>` : ''}${p.online ? '' : '<small>Offline</small>'}</span></div>`,
    )
    .join('')}</div>`
}

function roundPlan(s: State) {
  return `<details class="round-plan"><summary>${s.roundTitles.length} round in programma</summary>
    <ol>${s.roundTitles.map((title, i) => `<li>${s.roundIds ? gameLogo(s.roundIds[i]) : ''}${esc(title)}</li>`).join('')}</ol></details>`
}

function lobbyStatus(s: State) {
  const missing = s.min - s.active
  if (missing > 0) return missing === 1 ? 'Manca un giocatore per iniziare.' : `Mancano ${missing} giocatori per iniziare.`
  if (s.isHost) return 'Puoi iniziare la partita.'
  const host = s.players.find((player) => player.id === s.hostId)
  return host?.online
    ? `${esc(host.name)} può avviare la partita dal telefono.`
    : 'In attesa che l’host si riconnetta.'
}

function lobby(s: State) {
  const url = new URL(s.joinUrl)
  const canInvite = s.cloud || s.networks.length > 0
  const qrQuery = s.cloud ? url.search : '?ip=' + url.hostname
  return `<div class="lobby">
    <section class="invite">
      <h2>Entra in partita</h2>
      ${canInvite ? '<p>Inquadra il QR con il telefono</p>' : ''}
      ${canInvite ? `<img class="qr" src="/qr.svg${esc(qrQuery)}" alt="QR per entrare nella lobby">` : `<div class="offline-invite">${icon('wifi')}<strong>Gioca senza Internet</strong><p>Apri Rete del Mac per configurare il Wi-Fi della partita.</p></div>`}
      <div class="wifi">${icon('wifi')} ${s.cloud ? 'Puoi usare anche la rete mobile' : url.hostname === '127.0.0.1' ? 'In attesa di una rete locale' : 'Usa lo stesso Wi-Fi del Mac'}</div>
      <button class="copy" ${canInvite ? '' : 'disabled hidden'} data-action="copy" title="Copia indirizzo">${s.cloud ? 'Copia link di invito' : esc(url.host + (url.pathname === '/' ? '' : url.pathname))}${icon('copy')}</button>
      ${s.cloud ? '' : `<button class="network-link" data-action="network">Rete del Mac ${icon('arrow')}</button>`}
    </section>
    ${banner(s)}
    <section class="players panel">
      <div class="row"><h2>${icon('people')} Giocatori</h2><b class="count">${s.active} <em>/ ${s.max}</em></b></div>
      ${s.players.length ? roster(s) : `<div class="empty"><div>${[0, 1, 2, 3].map((i) => avatar(i, true)).join('')}</div>In attesa dei giocatori…</div>`}
      <div class="bottom"><span class="lobby-status ${s.active >= s.min ? 'ready' : ''}">${icon(s.active >= s.min ? 'check' : 'people')} ${lobbyStatus(s)}</span>${roundPlan(s)}</div>
      ${s.players.length === 0 ? `<div class="test-invite"><p>Giochi da solo?</p><button class="secondary" data-action="test_start" data-value="sputtanamento">Apri modalità test</button></div>` : ''}
    </section>
  </div>`
}

export function networkSetup() {
  return `<div class="row"><h2 id="dialog-title">Rete del Mac</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <div class="network-columns">
      <section id="mac-setup">
        <h3>1 · Prepara la rete</h3>
        <div id="mac-status" aria-live="polite"></div>
        <div id="mac-actions"></div>
        <details>
          <summary>Come attivo il Wi-Fi?</summary>
          <ol>
            <li>Tieni acceso il Wi-Fi del Mac, scollegato dalle altre reti.</li>
            <li>In <strong>Generali → Condivisione → Condivisione Internet</strong>, seleziona <strong>SocialGame LAN</strong> come sorgente e <strong>Wi-Fi</strong> come destinazione.</li>
            <li>Nelle opzioni Wi-Fi imposta nome e password, poi attiva la condivisione. A fine serata spegnila da qui.</li>
          </ol>
        </details>
      </section>
      <section class="network-invite">
        <h3>2 · Invita gli amici</h3>
        <label for="network-ip">Rete per il QR della partita</label>
        <select id="network-ip"></select>
        <form id="wifi-form" autocomplete="off">
          <label for="ssid">Nome della rete Wi-Fi</label>
          <input id="ssid" required maxlength="32" value="ZeroChiacchiere" spellcheck="false">
          <label for="wifi-key">Password della rete Wi-Fi</label>
          <input id="wifi-key" type="password" required minlength="8" maxlength="63" autocomplete="off">
          <small>Usa i dati scelti in macOS. La password resta nel browser e viene inclusa nel QR.</small>
          <button class="primary">Mostra i due QR ${icon('arrow')}</button>
        </form>
      </section>
    </div>
    <div id="codes" hidden>
      <div><h3>1 · Collegati al Wi-Fi</h3><canvas></canvas><b id="wifi-name"></b></div>
      <div><h3>2 · Entra in partita</h3><img alt="QR della partita"><b id="game-address"></b></div>
    </div>`
}

export function rulesDialog(s: State) {
  const inLobby = s.phase === 'LOBBY'
  const heading = `<div class="row"><h2 id="dialog-title">${inLobby ? 'Regole generali' : 'Regole'}</h2><button data-action="close" aria-label="Chiudi">${icon('close')}</button></div>`
  if (s.flash)
    return `${heading}<h3>${esc(s.flash.title)}</h3><p>${esc(s.flash.instructions)}</p><p>${esc(s.flash.scoring)}</p>
      <p>Un tentativo a testa. Nessuna penalità.</p>`
  if (inLobby)
    return `${heading}
    <h3>Entrare e iniziare</h3>
    <p>Entra dal telefono con il QR o il link di invito. L’host avvia la partita quando ci sono abbastanza giocatori. Prima di ogni round, tutti i giocatori connessi devono premere «Sono pronto».</p>
    <h3>Giocare</h3>
    <p>Segui le istruzioni sullo schermo comune e gioca dal telefono. Nelle fasi a scelta puoi cambiare risposta fino alla conferma o allo scadere del timer, quando vale l’ultima scelta valida.</p>
    <h3>Punteggi</h3>
    <p>Tra i round possono comparire sfide lampo a sorpresa. Valgono fino a 100 punti extra, senza penalità.</p>
    <p>I punti si sommano da un round all’altro. La classifica compare tra i round e il podio a fine partita. Durante ogni round puoi aprire «Regole» per consultare le istruzioni del minigioco.</p>
    <h3>Rientrare in partita</h3>
    <p>Se perdi la connessione, hai ${s.timers.reconnectGraceSec} secondi per rientrare dallo stesso browser. Il timer continua.</p>
    <h3>Minigiochi</h3>
    ${([
      ['sputtanamento', 'Sputtanamento'],
      ['trivia', 'Trivia'],
      ['botta_risposta', 'Botta e risposta'],
      ['galleria_orrori', 'Galleria degli orrori'],
      ['indovina_parola', 'Indovina la parola'],
      ['catena_disegni', 'Catena di disegni'],
      ['fabbrica_meme', 'Fabbrica del meme'],
      ['preferiresti', 'Preferiresti'],
      ['bunny_hops', 'Bunny Hops'],
      ['panico_totale', 'Panico totale'],
      ['infame', 'L’Infame tra Noi'],
      ['finale', 'La Ghigliottina'],
    ] as const).filter(([gameId]) => gameId !== 'trivia' || s.triviaRules).map(([gameId, title]) => {
      const game = { ...s, gameId }
      const guide = gameGuide(game)
      const phases = phaseRules(game)
      return `<details><summary>${esc(title)}</summary>
        <p>${esc(guide.instructions)}</p>
        ${gameId === 'panico_totale' && guide.duration ? `<p>Fino a ${esc(guide.duration)}</p>` : ''}
        ${Object.entries(phases).filter(([key]) => key !== 'fakeTitleWriteTimeSec' || s.galleryRules.variant === 'fake_titles').map(([, rule]) => `<p>${esc(rule)}</p>`).join('')}
        <p>Punteggio · ${esc(guide.scoring)}</p></details>`
    }).join('')}`

  const steps = phaseRules(s)
  const guide = gameGuide(s)
  return `${heading}
    <h3>${esc(s.title)}</h3><p class="rules-status"></p>
    <p>${esc(guide.instructions)}</p>
    <h3>Fasi e tempi</h3>
    ${s.arcade ? `<p>Fino a ${s.arcade.duration} s</p>` : ''}
    ${(s.gameTimers ?? []).map(t => `<details>
      <summary>${esc(t.label)} <b>${t.seconds} s</b></summary>
      <p>${esc(steps[t.key])}</p>
    </details>`).join('')}
    <h3>Punteggio</h3><p>${esc(guide.scoring)}</p>`
}

export function endMatchDialog(s: State) {
  return `<div class="row"><h2 id="dialog-title">Chiudere la partita?</h2></div>
    <p>Tutti torneranno nella lobby. I punteggi saranno azzerati${s.photoCount ? ' e le foto usciranno dal mazzo' : ''}.</p>
    <p>Giocatori, impostazioni e QR restano gli stessi. Potrai subito iniziare una nuova partita.</p>
    <button class="secondary" data-action="close" autofocus>Annulla</button>
    <button class="secondary danger" data-action="confirm-end" data-value="${s.matchNumber}">Chiudi e torna in lobby</button>`
}

export function settings(s: State) {
  return `<div class="row"><h2 id="dialog-title">Impostazioni</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <h3>${esc(s.title)}</h3>
    ${stats(s)}
    <p>Giocatori <b>${s.min} – ${s.max}</b></p>
    <p>Tempo per rientrare <b>${s.timers.reconnectGraceSec} s</b></p>
    <p>Risultati e classifiche <b>${s.timers.revealPerItemSec} s</b></p>
    ${s.gameId === 'sputtanamento' ? `<p>Risposta corretta <b>${signed(s.rules.quizCorrectPoints)}</b></p>
    <p>Bonus velocità <b>${signed(s.scoring.speedBonusPoints)}</b></p>
    <p>Voto per un eletto <b>${signed(s.rules.pollMajorityMatchPoints)}</b></p>` : ''}
    ${roundPlan(s)}
    <small>${s.cloud ? 'Il ripristino è disponibile nella lobby vuota.' : 'Il ripristino sovrascrive config.json con i valori iniziali ed è disponibile nella lobby vuota.'}</small>
    <button class="secondary" data-action="reset" ${s.phase !== 'LOBBY' || s.players.length ? 'disabled' : ''}>Ripristina impostazioni</button>`
}

export function roundTimers(game: GameSettings, index: number, durations?: RoundSettings['seconds']) {
  const fixedDuration = arcadePresentation(game.id)?.guide.duration
  if (!game.timers.length && fixedDuration) return `<p>Durata fissa · ${esc(fixedDuration)}</p>`
  return game.timers.map(({ key, label, seconds }) => `<label class="time-field">${esc(label)}
    <span><input type="number" name="time-${index}-${key}" value="${durations?.[key] ?? seconds}" inputmode="decimal" min="0" step="any" required> s</span>
  </label>`).join('')
}

type LobbySettings = NonNullable<Snapshot['lobbySettings']>

export function triviaAvailability(settings: LobbySettings, selection: LobbySettings['triviaDefaults']) {
  const { groups, questionCount } = settings.triviaOptions
  const count = groups.reduce((total, group) =>
    selection.decks.includes(group.deck) && selection.categories.includes(group.category)
      ? total + group.count : total, 0)
  return `${count} domande disponibili · minimo ${questionCount} per round`
}

export function roundTrivia(
  settings: LobbySettings,
  index: number,
  selection = settings.triviaDefaults,
) {
  const { decks, categories } = settings.triviaOptions
  return `<details class="trivia-settings" open><summary>Mazzi e categorie</summary>
    ${([
      ['decks', 'Mazzi', decks],
      ['categories', 'Categorie', categories],
    ] as const).map(([field, title, choices]) => `<fieldset class="trivia-filters">
      <legend>${title}</legend>
      ${choices.map(([id, label]) => `<label><input type="checkbox" name="trivia-${field}-${index}" value="${esc(id)}" ${selection[field].includes(id) ? 'checked' : ''}> ${esc(label)}</label>`).join('')}
    </fieldset>`).join('')}
    <output class="trivia-availability" aria-live="polite">${triviaAvailability(settings, selection)}</output>
  </details>`
}

export function roundFields(settings: LobbySettings, round: RoundSettings, index: number) {
  const { catalog } = settings
  const game = catalog.find(({ id }) => id === round.game)!
  return `<fieldset class="round-settings" data-round="${index}">
    <legend>Round ${index + 1}</legend>
    <label for="round-game-${index}">Minigioco</label>
    <select name="game" id="round-game-${index}">${catalog.map(({ id, title }) =>
      `<option value="${id}" ${id === game.id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>
    <details><summary>Tempi delle fasi</summary><div class="round-timers">${roundTimers(game, index, round.seconds)}</div></details>
    <div class="round-options">${game.id === 'trivia' ? roundTrivia(settings, index, round.trivia) : ''}</div>
  </fieldset>`
}

export function matchSettings(s: State, reset = false) {
  const lobby = s.lobbySettings!
  const { current, defaults, maxRounds } = lobby
  const { rounds, revealSec, transitionSec } = reset ? defaults : current
  return `<div class="row"><h2 id="dialog-title">Impostazioni partita</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <form id="match-settings-form">
      <div class="match-settings-top">
        <label for="round-count">Numero di round</label>
        <select id="round-count">${Array.from({ length: maxRounds }, (_, i) =>
          `<option ${i + 1 === rounds.length ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
        <label for="reveal-sec">Risultati e classifiche (s)</label>
        <input id="reveal-sec" name="revealSec" type="number" value="${revealSec}" inputmode="decimal" min="0" step="any" required>
        <label for="transition-sec">Conto alla rovescia tra le fasi (s)<br><small>0 per disattivarlo</small></label>
        <input id="transition-sec" name="transitionSec" type="number" value="${transitionSec ?? 3}" inputmode="decimal" min="0" step="any" required>
      </div>
      <div id="round-settings-list">${rounds.map((round, index) => roundFields(lobby, round, index)).join('')}</div>
      <p class="match-settings-error" role="alert"></p>
      <div class="match-settings-actions">
        <button type="button" class="secondary" data-action="match-defaults">Valori iniziali</button>
        <button class="primary">Salva impostazioni</button>
      </div>
    </form>`
}

export function join(s: State) {
  const open = s.phase === 'LOBBY' && s.players.length < s.max
  return `<div class="join">${banner(s)}
    ${
      open
        ? `<form id="join-form" class="panel"><h2>Entra in partita</h2>
      <p>Usa il telefono per giocare. Segui i round sullo schermo comune.</p>
      <label for="name">Come ti chiami? <span id="name-length">0 / 16</span></label>
      <input id="name" name="name" maxlength="16" required autocomplete="nickname" placeholder="Il tuo nome" enterkeyhint="go" aria-describedby="name-error">
      <div id="name-error" role="alert"></div>
      <button class="primary">Entra nella lobby ${icon('arrow')}</button></form>`
        : `<div class="panel"><h2>${s.phase === 'LOBBY' ? 'Stanza piena' : 'Partita in corso'}</h2><p>${s.phase === 'LOBBY' ? 'Resta qui. Potrai entrare appena si libera un posto.' : 'Potrai entrare alla prossima partita. La pagina si aggiorna da sola.'}</p></div>`
    }
  </div>`
}

function reactions(s: State) {
  if (!s.reactions.length || s.question?.canAnswer) return ''
  return `<div class="reactions" role="group" aria-label="Reazioni sullo schermo comune">${s.reactions
    .map(
      (key) =>
        `<button data-action="react" data-value="${key}" aria-label="${key.replaceAll('_', ' ')}">${emoji[key]}</button>`,
    )
    .join('')}</div>`
}
const timer = `<span class="timer" role="timer" aria-label="Tempo rimanente">${icon('clock')} <b><span id="seconds"></span> s</b></span>`
const timeTrack = '<div class="time-track" aria-hidden="true"><i></i></div>'
const bunnyTeamLabel = (team: BunnyTeam) => `<span class="game-badge bunny-team-label">Squadra ${team}</span>`

function playerQuestion(
  game: State,
  heading: string,
  actions: string,
  {
    phase = phaseLabel(game),
    badge = '',
    caption = '',
    subtitle = '',
    media = '',
    instruction = '',
    restriction = '',
    status = '',
    bunny = false,
    bunnyTeam,
  }: {
    phase?: string
    badge?: string
    caption?: string
    subtitle?: string
    media?: string
    instruction?: string
    restriction?: string
    status?: string
    bunny?: boolean
    bunnyTeam?: BunnyTeam
  } = {},
) {
  const rules = instruction
    ? `${icon('book')}<span>${restriction ? '<strong>Regole</strong>' : ''}<span>${esc(instruction)}</span></span>`
    : ''
  return `<section class="question game-screen${bunny ? ' bunny-turn' : ''}"${bunnyTeam ? ` data-bunny-team="${bunnyTeam}"` : ''}>
    <div class="game-header"><div class="row"><strong class="game-name">${gameLogo(game.gameId)}${esc(game.title)}</strong>${timer}</div>
      ${timeTrack}
      ${phase ? `<div class="game-phase">${bunnyTeam ? bunnyTeamLabel(bunnyTeam) : ''}${badge ? `<span class="game-badge">${esc(badge)}</span>` : ''}<span>${esc(phase)}</span></div>` : ''}
    </div>
    <div class="game-card">
      ${caption ? `<div class="game-caption">${esc(caption)}</div>` : ''}
      <h1>${esc(heading)}</h1>
      ${subtitle ? `<p class="game-subtitle">${esc(subtitle)}</p>` : ''}
      ${media}
    </div>
    ${status}
    ${restriction
      ? `<details class="game-rules"><summary>${rules}${icon('chevron')}</summary><p>${esc(restriction)}</p></details>`
      : rules ? `<div class="game-rules">${rules}</div>` : ''}
    ${actions}
  </section>`
}

function renderDrawing(data: string) {
  return `<canvas class="art-image" width="${drawingSize.width}" height="${drawingSize.height}" data-drawing="${esc(data)}" role="img" aria-label="Disegno"></canvas>`
}

export function liveDrawing() {
  return `<canvas class="art-image live-drawing" width="${drawingSize.width}" height="${drawingSize.height}" data-live-drawing role="img" aria-label="Disegno in diretta"></canvas>`
}

function drawingEditor(prompt: string, live = false) {
  const width = drawingTools.pencil.width
  const tools = Object.entries(drawingTools).map(([id, tool]) => `<option value="${id}">${tool.label}</option>`).join('')
  return `<div class="drawing-editor">
    <div class="drawing-board">
      <div class="drawing-header">
        <button type="button" class="secondary" data-action="expand-drawing" aria-controls="drawing-expanded" aria-expanded="false">${icon('fullscreen')} <span>Ingrandisci tela</span></button>
        <span class="timer drawing-timer">${icon('clock')} <b><span data-drawing-seconds></span> s</b></span>
      </div>
      <p class="drawing-prompt">${esc(prompt)}</p>
      <div class="drawing-workspace">
        <canvas id="drawing" width="${drawingSize.width}" height="${drawingSize.height}" aria-label="Tela per disegnare"></canvas>
        <div class="drawing-controls">
          <div class="drawing-tools">
            <label for="drawing-tool">Strumento <select id="drawing-tool">${tools}</select></label>
            <label for="drawing-color">Colore <input id="drawing-color" type="color" value="${drawingColor}"></label>
            <label class="drawing-size" for="drawing-width">Spessore <output id="drawing-width-value" for="drawing-width">${width}</output><input id="drawing-width" type="range" min="${drawingLimits.minWidth}" max="${drawingLimits.maxWidth}" value="${width}"></label>
          </div>
          <div class="drawing-actions">
            <button type="button" data-action="undo-drawing" class="secondary" aria-label="Annulla ultimo tratto" disabled>${icon('undo')} Annulla</button>
            <button type="button" data-action="clear-drawing" class="secondary" disabled>Svuota</button>
            ${live ? '' : '<button type="button" data-action="submit-drawing" class="primary">Invia disegno</button>'}
          </div>
          <p class="drawing-message" role="status"></p>
        </div>
      </div>
    </div>
    <dialog id="drawing-expanded" class="drawing-expanded" aria-label="Tela ingrandita"></dialog>
  </div>`
}

export function draftOption(q: QuestionView) {
  return q.kind === 'prefer_vote' ? q.draft?.split(':')[0] : q.draft
}

function optionAction(q: QuestionView, id: string, disabled = false) {
  const revisable = q.canRevise && q.canAnswer
  return `data-action="${revisable ? 'select-answer' : 'answer'}" data-value="${esc(id)}" ${revisable ? `aria-pressed="${draftOption(q) === id}"` : ''} ${!q.canAnswer || disabled ? 'disabled' : ''}`
}

const draftHint = 'Puoi cambiare scelta fino allo scadere del tempo. Allo zero vale l’ultima selezione.'

function confirmChoice(q: QuestionView, label: string) {
  if (!q.canAnswer || !q.canRevise) return ''
  return `<button type="button" class="primary" data-action="confirm-answer" ${q.draft === undefined ? 'disabled' : ''}>${label}</button><p class="note">${draftHint}</p>`
}

function phaseLabel(s: State) {
  const q = s.question!
  const count = q.count > 1 && q.kind !== 'chain_vote' ? ` · ${q.index} / ${q.count}` : ''
  return phaseName(s) + count
}

export function arcadeRound(s: State, screen: boolean) {
  const result = s.question?.result
  const players = result ? s.players.filter((p) => Object.hasOwn(result.outcomes, p.id) && (screen || s.me === p.id)) : []
  return `<section class="panel arcade-round">
    <div class="row"><h1>${esc(s.title)}</h1><span class="tag"><span data-arcade-seconds></span> s</span></div>
    ${result ? `<h2>Risultati</h2>
      ${result.forfeit ? '<p>Round annullato per giocatori insufficienti.</p>' : ''}
      <ul class="arcade-results">${players.map((p) => {
        const total = result.totals[p.id]
        const unit = total === 1 ? s.arcade!.totalUnitSingular ?? s.arcade!.totalUnit : s.arcade!.totalUnit
        return `<li class="${result.winners.includes(p.id) ? 'winner' : ''}">
          <strong>${esc(p.name)}</strong><span>${total} ${esc(unit)} · ${signed(result.outcomes[p.id].delta)} pt</span>
        </li>`
      }).join('')}</ul>` : `<div data-arcade="${screen ? 'screen' : 'controller'}" class="${screen ? 'arcade-screen' : 'arcade-controller'}"></div>`}
  </section>`
}

function question(s: State, host: boolean) {
  const q = s.question!
  const result = q.result
  const memeImage = q.image
    ? `<img class="meme-image" src="${esc(q.image)}" alt="Immagine per il meme">`
    : ''
  const render = (
    actions: string,
    options: Parameters<typeof playerQuestion>[3] = {},
    hostContext = options.media ?? '',
  ) => host
    ? `<div class="question panel"><div class="row"><span class="tag">${esc(phaseLabel(s))}</span><span class="round-context">${gameLogo(s.gameId)}${esc(s.title)} <small>Round ${s.roundNumber}/${s.roundTitles.length}</small></span>${timer}</div>${timeTrack}<h1>${esc(q.prompt)}</h1>${hostContext}${actions}</div>`
    : playerQuestion(s, q.prompt, actions, options)

  if (q.kind === 'guess_choose' || q.kind === 'guess_draw') {
    const tally = `<div class="note">${q.received} / ${q.expected} hanno indovinato</div>`
    if (q.kind === 'guess_choose') {
      const options = q.canAnswer ? `<div class="options">${q.options.map((o) =>
        `<button class="option ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`,
      ).join('')}</div>` : ''
      return render(options + confirmChoice(q, 'Conferma parola'), { subtitle: q.detail }, q.detail ? `<p>${esc(q.detail)}</p>` : '')
    }
    if (result) {
      const first = s.players.find((p) => p.id === result.winners[0])
      const points = s.me ? result.outcomes[s.me]?.delta : undefined
      return render(`<div class="note">${first ? `${esc(first.name)} ha indovinato per primo.` : 'Nessuno ha indovinato.'}${points === undefined ? '' : ` · ${signed(points)} punti`}</div>`, {
        caption: 'La parola era',
        media: q.drawing ? renderDrawing(q.drawing) : '',
      })
    }
    if (host) return render(tally, {}, `<p>${esc(q.detail ?? '')}</p>${liveDrawing()}`)
    if (q.guessArtist && q.canAnswer)
      return playerQuestion(s, 'Disegna la parola', drawingEditor(q.prompt, true), {
        instruction: 'Il disegno appare in diretta sullo schermo comune. Niente lettere o numeri.',
      })
    const controls = q.canAnswer
      ? `<form id="guess-form"><label for="reply">Il tuo tentativo</label><input id="reply" name="reply" maxlength="80" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="primary">Prova</button></form>`
      : `<div class="note">${q.selected ? 'Hai indovinato! Aspetta gli altri.' : 'Aspetta il prossimo turno.'}</div>`
    return render(controls, { subtitle: q.detail, instruction: q.canAnswer ? 'Guarda il disegno sullo schermo comune.' : '' })
  }
  if (q.kind === 'chain_write' || q.kind === 'chain_draw') {
    if (host) return render(`<div class="note">${q.received} / ${q.expected} contributi ricevuti</div>`)
    const media = q.drawing ? renderDrawing(q.drawing) : ''
    if (!q.canAnswer) return render(`<div class="note">${q.selected ? 'Contributo inviato.' : 'Aspetta il prossimo passaggio.'}</div>`, {}, '')
    if (q.kind === 'chain_draw') return playerQuestion(s, 'Disegna la frase', drawingEditor(q.prompt))
    return render(`<form id="chain-form"><label for="reply">${q.drawing ? 'La tua descrizione' : 'La tua frase'}</label><input id="reply" name="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia</button></form>`, { media })
  }
  if (q.kind === 'chain_show') {
    const entries = q.chainSteps!.map(({ author, kind, value }) =>
      `<li><strong>${kind === 'phrase' ? 'Frase iniziale' : kind === 'drawing' ? 'Disegno' : 'Descrizione'}</strong><small>${esc(author)}</small>${kind === 'drawing' ? renderDrawing(value) : `<p>${esc(value)}</p>`}</li>`,
    ).join('')
    return render(`<ol class="chain-entries">${entries}</ol>`)
  }
  if (q.kind === 'chain_vote') {
    const options = q.options.map((o) => {
      const self = q.ownOption === o.id
      const winner = result?.winners.includes(o.id)
      const tag = host ? 'div' : 'button'
      const action = host ? '' : optionAction(q, o.id, self)
      return `<${tag} class="option ${winner ? 'winner' : ''} ${(q.selected ?? q.draft) === o.id ? 'selected' : ''}" ${action}><span>${esc(o.label)}${self ? ' (la tua)' : ''}</span>${result ? `<small>${result.totals[o.id]} voti</small>` : ''}</${tag}>`
    }).join('')
    const winners = s.players.filter((p) => result?.winners.includes(p.id))
    const points = s.me && result?.outcomes[s.me]
    const status = result
      ? winners.length ? `Vince: ${winners.map((p) => esc(p.name)).join(', ')}${points ? ` · ${signed(points.delta)} punti` : ''}` : 'Nessun voto ricevuto.'
      : host ? `${q.received} / ${q.expected} voti ricevuti`
      : q.selected ? 'Voto inviato.' : 'Scegli una catena diversa dalla tua.'
    return render(`<div class="options ${q.options.length > 8 ? 'many' : ''}">${options}</div>${host ? '' : confirmChoice(q, 'Invia voto')}<div class="note">${status}</div>`)
  }
  if (q.kind === 'bunny') {
    const personal = s.me && q.result?.outcomes[s.me]
    const outcome = personal ? `<div class="note">${signed(personal.delta)} punti</div>` : ''
    const bunny = q.bunny
    const phase = `Prova ${q.index} di ${q.count}`
    if (!bunny) return render(outcome, { subtitle: q.detail })
    const stage = bunny.stage === 'prepare' ? 'Preparazione' : bunny.stage === 'result' ? 'Turno concluso' : 'In gioco'
    const suggester = bunny.suggester && bunny.stage !== 'result' ? `Suggerisce ${bunny.suggester}` : ''
    const tally = `${q.received} ${q.received === 1 ? 'indovinata' : 'indovinate'}`
    if (host)
      return `<section class="question panel bunny-host" data-bunny-team="${bunny.team}">
        <div class="row"><div class="game-phase">${bunnyTeamLabel(bunny.team)}<span>${phase}</span></div><span class="round-context">${gameLogo(s.gameId)}${esc(s.title)}</span>${timer}</div>${timeTrack}
        <h1>${stage} · ${esc(bunny.category)}</h1>
        ${suggester ? `<p>${esc(suggester)}</p>` : ''}
        <p>${esc(q.detail ?? '')}</p>
        <div class="game-tally">${tally}</div>
      </section>`
    const [card, ...artist] = bunny.song ? (bunny.card ?? '').split(' — ') : [bunny.card]
    const canPlayCard = !!card
    const controls = q.canAnswer
      ? `<div class="bunny-actions">
        <button class="secondary" data-action="answer" data-value="pass" ${canPlayCard ? '' : 'disabled'}>${icon('skip')} Passa</button>
        <button class="primary" data-action="answer" data-value="correct" ${canPlayCard ? '' : 'disabled'}>${icon('check')} Indovinata</button>
        <button class="bunny-undo" data-action="answer" data-value="undo" ${bunny.canUndo ? '' : 'disabled'}>${icon('undo')} Annulla ultima</button>
      </div>` : ''

    const title = q.canAnswer ? card || 'Mazzo esaurito' : stage
    const status = `<div class="game-tally">${tally}</div>`
    const subtitle = q.canAnswer ? artist.join(' — ') : suggester
    const teams = q.canAnswer
      ? ''
      : `<div class="note">${esc(bunny.stage === 'result' ? q.detail ?? '' : bunny.overview)}</div>`
    const bunnyTeam = bunny.yourTeam
    const playerPhase = bunnyTeam === bunny.team ? phase : `${phase} · Turno della Squadra ${bunny.team}`
    return playerQuestion(s, title, controls + teams + outcome, {
      phase: playerPhase,
      badge: bunnyTeam ? bunny.category : `Spettatore · ${bunny.category}`,
      caption: q.canAnswer && card ? 'Carta da indovinare' : '',
      subtitle,
      instruction: bunny.stage === 'result' ? '' : bunny.instruction,
      restriction: bunny.stage === 'result' ? '' : bunny.restriction,
      status,
      bunny: q.canAnswer,
      bunnyTeam,
    })
  }
  if (q.kind === 'final_bet') {
    const options = q.options.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')
    const controls =
      !host && q.canAnswer
        ? `<form id="final-bet-form"><label for="final-amount">Puntata (massimo ${q.maxBet} punti)</label><input id="final-amount" name="amount" type="number" min="0" max="${q.maxBet}" step="1" value="0" required>${q.finalRole === 'spectator' ? `<label for="final-target">Punta sulla risposta corretta di</label><select id="final-target" name="target">${options}</select><label for="final-sabotage">Sabota (dimezza il premio base)</label><select id="final-sabotage" name="sabotage">${options}</select>` : ''}<button class="primary">Conferma puntata</button></form>`
        : `<div class="note">${host ? `${q.received} / ${q.expected} puntate ricevute` : q.selected ? 'Puntata inviata!' : 'In attesa degli altri.'}</div>`
    const instruction = q.finalRole === 'finalist'
      ? 'Rispondi correttamente per vincere la puntata, altrimenti la perdi.'
      : 'Vinci la puntata se il finalista che hai scelto risponde correttamente.'
    const secrecy = 'Le puntate restano segrete fino alla risposta.'
    return render(controls, {
      subtitle: `Finalisti · ${q.options.map((o) => o.label).join(', ')}`,
      instruction,
      restriction: q.finalRole === 'finalist' ? secrecy : `I sabotaggi sullo stesso finalista non si sommano. ${secrecy}`,
    }, `<p>${esc(q.detail ?? '')}</p><p>Una puntata indovina se il finalista risponde correttamente. I sabotaggi sullo stesso finalista non si sommano.</p>`)
  }
  if (q.kind === 'infame') {
    const special = q.secretRole === 'Guardone' || q.secretRole === 'Scambiaruoli'
    const [target, second] = q.draft?.split(',') ?? []
    const targetOptions = (selected?: string, excluded?: string) =>
      `<option value="" disabled ${selected ? '' : 'selected'}>Scegli una persona</option>${q.options.map((o) => `<option value="${esc(o.id)}" ${o.id === selected ? 'selected' : ''} ${o.id === excluded ? 'disabled' : ''}>${esc(o.label)}</option>`).join('')}`
    const controls =
      !host && q.canAnswer
        ? special
          ? `<form id="infame-form"><label for="infame-target">${q.secretRole === 'Scambiaruoli' ? 'Prima persona' : 'Scegli una persona'}</label><select id="infame-target" name="target" required>${targetOptions(target, second)}</select>${q.secretRole === 'Scambiaruoli' ? `<label for="infame-second">Seconda persona</label><select id="infame-second" name="target2" required>${targetOptions(second, target)}</select>` : ''}<button class="primary" ${target ? '' : 'disabled'}>Conferma</button><p class="note">${draftHint}</p></form>`
          : q.prompt.startsWith('Notte')
            ? `<button class="primary" data-action="answer" data-value="ready">Ho capito</button>`
            : `<div class="options">${q.options.map((o) => `<button class="option ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`).join('')}</div>${confirmChoice(q, 'Invia voto')}`
        : ''
    const personal = s.me && q.result?.outcomes[s.me]
    const outcome = personal ? `<div class="note">${signed(personal.delta)} punti${personal.afk ? ' · AFK' : ''}</div>`
      : q.selected && !result ? '<div class="note sent">Voto inviato</div>' : ''
    const count = host && q.expected ? `<div class="note">${q.received} / ${q.expected} voti ricevuti</div>` : ''
    if (!host && q.secretRole)
      return playerQuestion(s, q.secretRole, controls, {
        caption: 'Il tuo ruolo segreto',
        status: q.selected ? '<div class="note sent">Azione confermata. Aspetta il giorno.</div>' : '',
        subtitle: q.roleInfo,
        instruction: q.roleRule,
      })
    return render(controls + outcome + count, {
      instruction: result || q.selected ? '' : q.detail,
      status: result && q.detail ? `<div class="note">${esc(q.detail)}</div>` : '',
    }, q.detail ? `<p>${esc(q.detail)}</p>` : '')
  }
  if (q.kind === 'meme_write') {
    const cards = s.memeRules.mode === 'cards'
    const controls = !host && q.canAnswer
      ? cards
        ? `<div class="options">${q.options.map((o) => `<button class="option ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`).join('')}</div>${confirmChoice(q, 'Invia didascalia')}`
        : `<form id="meme-form"><label for="reply">La tua didascalia</label><input id="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia didascalia</button></form>`
      : `<div class="note">${host ? `${q.received} / ${q.expected} didascalie ricevute` : q.selected ? 'Didascalia inviata!' : 'In attesa degli altri.'}</div>`
    return host ? render(controls, { media: memeImage })
      : playerQuestion(s, memeImage ? 'La tua immagine' : 'Didascalie', controls, {
        media: memeImage,
        instruction: q.canAnswer ? cards ? 'Scegli una didascalia per questa immagine.' : q.prompt : '',
      })
  }
  if (q.kind === 'title_write') {
    const media = q.drawing ? renderDrawing(q.drawing) : ''
    const controls = !host && q.canAnswer
      ? `<form id="title-form"><label for="reply">Il tuo titolo</label><input id="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia titolo</button></form>`
      : `<div class="note">${host ? `${q.received} / ${q.expected} titoli ricevuti` : q.selected ? 'Titolo inviato!' : 'In attesa degli altri.'}</div>`
    return host ? render(controls, { media })
      : playerQuestion(s, 'Il disegno', controls, { media, instruction: q.canAnswer ? q.prompt : '' })
  }
  if (q.kind === 'draw')
    return render(!host && q.canAnswer
      ? drawingEditor(q.prompt)
      : `<div class="note">${host ? `${q.received} / ${q.expected} disegni ricevuti` : q.selected ? 'Disegno inviato! Aspetta gli altri.' : 'In attesa della prossima fase.'}</div>`, {
      caption: q.canAnswer ? 'Frase da disegnare' : '',
      instruction: q.canAnswer ? 'Disegna la frase nella tela qui sotto.' : '',
    })
  if (q.kind === 'write')
    return render(!host && q.canAnswer
      ? `<form id="write-form"><label for="reply">La tua risposta</label><input id="reply" maxlength="180" required autocomplete="off" placeholder="Scrivi qui…"><button class="primary">Invia risposta</button><button type="button" class="secondary" data-action="panic">Tasto panico · metà punti</button></form>`
      : `<div class="note">${host ? `${q.received} / ${q.expected} risposte ricevute` : q.selected ? 'Risposta inviata! Aspetta gli altri.' : 'In attesa della prossima sfida.'}</div>`, {
      instruction: q.canAnswer ? 'Scrivi una risposta alla frase.' : '',
    })
  const prefer = q.kind === 'prefer_vote' || q.kind === 'prefer_speech'
  const quiz = q.kind === 'quiz' || q.kind === 'final_quiz'
  const art = q.kind === 'art_vote'
  const titleVote = q.kind === 'title_vote'
  const duel = q.kind === 'duel' || art || titleVote || q.kind === 'meme_vote'
  const personal = s.me && result ? result.outcomes[s.me] : undefined
  const winners = q.options.filter((o) => result?.winners.includes(o.id))
  const options = q.options
    .map((o, i) => {
      const winner = result?.winners.includes(o.id)
      const selected = (q.selected ?? draftOption(q)) === o.id
      const self = duel ? q.ownOption === o.id : s.me === o.id && q.noSelf
      const count = result?.totals[o.id]
      const tag = host ? 'div' : 'button'
      const attrs = host ? '' : optionAction(q, o.id, self)
      return `<${tag} class="option ${winner ? 'winner' : ''} ${selected ? 'selected' : ''} ${self ? 'self' : ''}" ${attrs}>
      ${quiz || duel || prefer ? `<b>${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]}</b>` : avatar(s.players.find((p) => p.id === o.id)!.avatar)}
      <span>${art ? renderDrawing(q.drawings![o.id]) : ''}${esc(o.label)}${result && q.authors?.[o.id] ? ` · ${esc(q.authors[o.id])}` : self ? ' (tu)' : ''}</span>${winner || (q.selected === o.id && !result) ? icon('check') : ''}${selected && result ? '<small class="your-choice">Scelta tua</small>' : ''}
      ${count !== undefined ? `<small>${count} ${count === 1 ? 'voto' : 'voti'}</small>` : ''}
    </${tag}>`
    })
    .join('')
  let note = ''
  if (result) {
    note = winners.length
      ? (prefer
          ? 'Scelta vincente · '
          : quiz
            ? 'Risposta corretta · '
            : duel
              ? 'Vince · '
              : 'Eletti · ') + winners.map((o) => esc(o.label)).join(', ')
      : prefer
        ? 'Nessuna scelta vincente in questa fase'
        : 'Nessun voto valido'
    if (result.forfeit && winners.length) note += ' · Penitenza per chi vince!'
    if (personal)
      note = `<strong>${signed(personal.delta)} punti${personal.fast ? ' ⚡' : ''}${personal.streak ? ' 🔥' : ''}</strong> · ${note}`
    if (host) {
      const flags = s.players
        .map((p) => {
          const outcome = result.outcomes[p.id]
          const flag = outcome?.afk ? 'AFK' : (outcome?.fast ? '⚡' : '') + (outcome?.streak ? '🔥' : '')
          return flag ? esc(p.name) + ' ' + flag : ''
        })
        .filter(Boolean)
      if (flags.length) note += '<br>' + flags.join(' · ')
    }
  } else if (host) note = `${q.received} / ${q.expected} risposte ricevute`
  else if (q.selected) note = `${icon('check')} ${quiz ? 'Risposta inviata' : 'Voto inviato'} · ${q.received} / ${q.expected}`
  else if (!q.canAnswer) note = q.finalRole === 'spectator' ? 'Ora rispondono i finalisti. Segui la tua puntata sullo schermo.' : 'In attesa della prossima fase.'
  else
    note = prefer
      ? 'Scegli un’opzione.'
      : duel
        ? titleVote
          ? 'Scegli il titolo originale.'
          : 'Vota la risposta migliore. Non puoi votare la tua.'
        : quiz
          ? 'Scegli una risposta'
          : q.noSelf
            ? 'Vota un amico. Non puoi votarti.'
            : 'Vota un nome'
  const media = titleVote && q.drawing ? renderDrawing(q.drawing) : q.kind === 'meme_vote' ? memeImage : ''
  const detail = (prefer || q.kind === 'final_quiz') && q.detail ? q.detail : ''
  const context = detail || q.category
  const explanation = q.category && result && q.detail ? `<p class="note">${esc(q.detail)}</p>` : ''
  const wager = prefer && !host && q.canAnswer && q.allIn
    ? `<label class="game-wager"><input id="prefer-allin" type="checkbox" data-choice="${esc(draftOption(q) ?? '')}" ${q.draft?.endsWith(':allin') ? 'checked' : ''}> ALL-IN · vincita ×${s.preferRules.allInMultiplier}, rischi il premio base</label>` : ''
  const showNote = host || (q.kind !== 'prefer_speech' && !q.canAnswer) || result
  const instruction = q.canAnswer ? prefer ? detail : q.kind === 'final_quiz' ? `${note}. ${detail}`.trim() : note : ''
  const status = !host && q.kind === 'prefer_speech' && detail ? `<div class="note">${esc(detail)}</div>` : ''
  return render(
    `${wager}<div class="options ${quiz ? 'quiz' : 'poll'} ${q.options.length > 8 ? 'many' : ''}">${options}</div>
    ${host ? '' : confirmChoice(q, quiz || titleVote ? 'Invia risposta' : 'Invia voto')}
    ${showNote ? `<div class="note ${q.selected && !result && !host ? 'sent' : ''}">${note}</div>` : ''}${explanation}`,
    { media, instruction, status, badge: q.category },
    `${context ? `<p>${esc(context)}</p>` : ''}${media}`,
  )
}

function flashView(s: State, host: boolean) {
  const flash = s.flash!
  const { kind, stage, result, watch, options, signal } = flash
  const hideClock = stage === 'play' && (kind === 'timer' || kind === 'signal')
  const callout = (label: string) => `<strong class="flash-call">${esc(label)}</strong>`
  const statement = (label: string) => `<p>${esc(label)}</p>`
  function content() {
    if (result) {
      const scores = [...result.scores].sort((a, b) => b.bonus - a.bonus)
      const rows = scores.map(({ id, label, bonus }) => {
        const player = s.players.find((p) => p.id === id)!
        return `<div class="flash-score ${id === s.me ? 'mine' : ''}">
          ${avatar(player.avatar)}<span>${esc(player.name)}</span><b>${esc(label)}</b>
          <strong>${signed(bonus)}</strong></div>`
      })
      return `<h2>${esc(result.solution)}</h2><div class="flash-scores">${rows.join('')}</div>`
    }
    if (stage === 'intro') return statement(flash.instructions) + `<small>${esc(flash.scoring)}</small>`
    if (stage === 'watch') {
      if (!watch) return callout('Occhi sullo schermo comune!')
      return `<div class="flash-grid ${kind}">${watch.map((item) => `<span>${esc(item)}</span>`).join('')}</div>`
    }
    if (flash.submitted) return callout(kind === 'solo' ? 'Ti sei buttato!' : 'Fatto!')
    if (!host && !flash.canAnswer) return statement('Attendi i risultati.')
    if (kind === 'timer') {
      return `<strong class="flash-call" data-stopwatch></strong>` +
        (host ? statement('Ferma il tempo a 10 secondi') : '<button class="primary flash-tap" data-action="flash" data-value="tap">STOP</button>')
    }
    if (kind === 'signal') {
      if (host) return callout(signal!)
      return `<button class="primary flash-tap" data-action="flash" data-value="${esc(signal!)}">${esc(signal!)}</button>`
    }
    if (kind === 'solo') return host ? callout('Chi si butta?') :
      '<button class="primary flash-tap" data-action="flash" data-value="tap">MI BUTTO</button>'
    const prompt = kind === 'intruder' ? 'Qual è l’icona nuova?' :
      kind === 'ducks' ? 'Quante paperelle hai visto?' : 'Ripeti la sequenza'
    if (host) return callout(prompt)
    const buttons = options!.map((option, i) =>
      `<button class="secondary" data-action="flash" data-value="${kind === 'sequence' ? i : esc(option)}">${esc(option)}</button>`,
    )
    const sequence = kind === 'sequence' ? '<output data-sequence="">_ _ _</output>' : ''
    return statement(prompt) + sequence + `<div class="flash-grid ${kind}">${buttons.join('')}</div>`
  }
  return `<section class="panel flash ${stage}">
    <div class="row"><span class="tag">${icon('bolt')} Sfida lampo</span>${hideClock ? '' : timer}</div>
    ${hideClock ? '' : timeTrack}
    <h1>${esc(flash.title)}</h1>${content()}</section>`
}

function scoreboard(s: State, sharedScreen: boolean) {
  const final = s.phase === 'GAME_OVER'
  const sorted = [...s.players].sort((a, b) => b.points - a.points)
  const rank = (p: Player) => sorted.findIndex((m) => m.points === p.points) + 1
  const winners = sorted.filter((p) => rank(p) === 1)
  const next = s.active >= s.min && s.roundTitles[s.roundNumber]
  const canReplay = s.isHost || (sharedScreen && !s.hostId)
  return `<section class="scores panel">
    ${final ? '' : `<div class="game-name">${gameLogo(s.gameId)}${esc(s.title)}</div>`}
    <div class="row"><h2>${icon('crown')} ${final ? 'Podio finale' : 'Classifica del round'}</h2>${final ? '' : timer}</div>
    ${final ? `<div class="podium">
      <div><span class="tag">${icon('crown')} ${winners.length === 1 ? 'Vince' : 'Primi a pari merito'}</span>
      <h1>${winners.map((p) => esc(p.name)).join(' · ')}</h1>
      <strong>${winners[0]?.points ?? 0} punti</strong></div>${art}</div>` : timeTrack}
    <div class="ranking">${sorted.map((p) => `<div class="score rank${rank(p)} ${p.id === s.me ? 'mine' : ''}">
      <b>${rank(p)}°</b> ${avatar(p.avatar)}<div>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}<small>${p.titles.map(esc).join(' · ')}</small></div>
      <strong>${p.points}</strong></div>`).join('')}</div>
    ${final ? canReplay ? `<button class="primary" data-action="replay">Torna in lobby ${icon('arrow')}</button>`
      : '<div class="note">L’host può tornare in lobby per una nuova partita.</div>'
      : `<div class="note">${next ? 'Prossimo round · ' + esc(next) : 'A seguire · Podio finale'}</div>`}
  </section>`
}

export function page(s: State, host: boolean) {
  if (host && s.phase === 'LOBBY') return lobby(s)
  if (!host && !s.me) return join(s)
  const me = s.players.find((p) => p.id === s.me)
  let content = ''
  if (s.phase === 'LOBBY') {
    content = `<section class="panel waiting">
      <div class="welcome">${avatar(me!.avatar)}<div><h2>Ci sei, ${esc(me!.name)}!</h2>
        ${s.isHost ? `<strong>${icon('crown')} Sei l’host</strong>` : 'Guarda lo schermo comune'}</div></div>
      <div class="match-lobby">
        <p class="lobby-status ${s.active >= s.min ? 'ready' : ''}">${icon(s.active >= s.min ? 'check' : 'people')}${lobbyStatus(s)}</p>
        ${s.isHost ? `<button class="primary" data-action="start" ${s.active < s.min ? 'disabled' : ''}>${icon('play')} Inizia partita</button>
          <button class="secondary" data-action="match-settings" aria-label="Impostazioni partita">
            <span>${icon('settings')} Impostazioni partita</span>
            <span class="saved-label">${icon('check')} Impostazioni salvate</span>
          </button>` : ''}
        ${roundPlan(s)}
      </div>
      <div class="row"><strong>Giocatori</strong> <b>${s.active} / ${s.max}</b></div>
      ${roster(s)}
      ${s.allowPhotos ? `<label class="photo-upload">Aggiungi foto per i meme<input id="photo" type="file" accept="image/*" ${s.photoCount >= 16 ? 'disabled' : ''}></label><small>${s.photoCount} / 16 foto caricate</small>` : ''}
      <button class="text" data-action="leave">Esci dalla lobby</button></section>`
  } else if (s.phase === 'ROUND_INTRO') {
    const guide = gameGuide(s)
    content = `<section class="intro">${banner(s)}<div class="panel">
      <div class="row"><h2>Come si gioca</h2></div>
      <p>${esc(guide.instructions)}</p><p>${esc(guide.scoring)}</p>
      <div class="ready-progress"><progress value="${s.readyCount}" max="${Math.max(1, s.active)}" aria-label="Giocatori pronti"></progress><strong>${s.readyCount} / ${s.active} pronti</strong></div>
      ${host ? '<p>Il round inizia quando tutti premono “Sono pronto” sul telefono.</p>' : s.ready ? '<p>Sei pronto! Aspetta gli altri giocatori.</p>' : `<button class="primary" data-action="ready">${icon('check')} Sono pronto</button>`}</div></section>`
  } else if (s.flash) content = flashView(s, host)
  else if (s.question?.kind === 'arcade') content = arcadeRound(s, host)
  else if (s.question) content = question(s, host)
  else content = scoreboard(s, host)
  const identity =
    me && s.phase !== 'LOBBY'
      ? `<div class="identity">${avatar(me.avatar)} ${esc(me.name)} <b>${me.points} pt</b></div>`
      : ''
  if (s.flash) return identity + content
  if (!host && s.question && s.phase !== 'ROUND_INTRO')
    return content + identity + reactions(s)
  return identity + content + (host ? '' : reactions(s))
}
