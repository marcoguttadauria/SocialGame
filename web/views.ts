import { parliamentBoard } from './secret_hitler.ts'
import { caseBoard } from './deception.ts'
import { codeLanguagePicker } from './codenames.ts'
import { waveDial } from './wavelength.ts'
import { gameLogo } from './game-art.ts'
import { arcadePresentation } from './arcade/core/presentation.ts'
import type { MacStatus } from '../src/macos.ts'
import { gameDetails, gameGuide, phaseName, phaseRules } from './game-guide.ts'
import { avatar, icon } from './icons.ts'
import type { BunnyCardResult, BunnyTeam, QuestionView } from '../src/games/round.ts'
import type { Snapshot } from '../src/room.ts'
import type { Network } from '../src/network.ts'
import { deceptionPacks, deceptionRoles, codePacks, codeModes, playerLimitError, waveModes, waveLanguages, wavePacks, cardPacks, debateFields, maxTurnsPerRound, type CardPack, type GameSettings, type RoundSettings } from '../src/match-settings.ts'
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
  voice: '🎙️',
  booo: '👎',
  scoreggia: '💨',
  applauso_sarcastico: '👏',
  clown: '🤡',
}
const art = '<img class="mascot" src="/mascot.svg" alt="">'
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const signed = (n: number) => (n > 0 ? '+' + n : String(n))
function stats(s: State) {
  const { activity, duration } = gameGuide(s)
  return `<div class="stats"><span>${icon('question')} ${esc(activity)}</span>
    ${duration ? `<span>${icon('clock')} ${esc(duration)}</span>` : ''}</div>`
}

const tvButton = `<button class="tv-button" data-action="tv" aria-label="Trasmetti alla TV" title="Trasmetti alla TV">${icon('tv')} TV</button>`

export function header(
  host: boolean,
  muted: boolean,
  online: boolean,
  managing = false,
  inRound = false,
  paused = false,
  inLobby = false,
  pausable = managing,
  fullscreen?: boolean,
  tv = false,
) {
  const screenLabel = fullscreen ? 'Esci da schermo intero' : 'Schermo intero'
  return `<div class="brand"><svg viewBox="0 0 48 40" aria-hidden="true"><path fill="currentColor" d="M11 3h29q8 0 6 8l-4 17q-1 5-7 5H20L8 40l2-7H7q-8 0-6-8L5 9q1-6 6-6"/><path stroke="#18181a" stroke-width="4" stroke-linecap="round" d="M11 18h10m-4-5-2 10m15-3v.2m6-6v.2"/></svg>Zero<span>Chiacchiere</span></div>
  <div class="tools">
    <span role="status" class="status ${online ? '' : 'off'}"><i></i>${online ? (host ? 'Server online' : 'Online') : 'Riconnessione…'}</span>
    ${inRound || inLobby ? `<button class="${inLobby ? 'lobby-rules' : 'round-tool'}" data-action="rules">${icon('book')}Regole</button>` : ''}
    ${inRound && pausable ? `<button class="round-tool pause" data-action="${paused ? 'unpause' : 'pause'}">${icon(paused ? 'play' : 'pause')}${paused ? 'Riprendi' : 'Pausa'}</button>` : ''}
    ${managing ? `<button class="end-game" data-action="end-match" aria-label="Chiudi partita">${icon('close')} <span>Chiudi partita</span></button>` : ''}
    ${host && !tv ? tvButton : ''}
    ${host ? `<button data-action="sound" aria-pressed="${!muted}" aria-label="Audio di gioco" title="${muted ? 'Attiva audio' : 'Disattiva audio'}">${icon(muted ? 'muted' : 'sound')}</button>` : ''}
    ${fullscreen === undefined ? '' : `<button type="button" data-action="fullscreen" title="${screenLabel}" aria-label="${screenLabel}">${icon(fullscreen ? 'fullscreenExit' : 'fullscreen')}</button>`}
    ${host && !tv ? `<button data-action="settings" title="Impostazioni">${icon('settings')}</button>` : ''}
  </div>`
}

function banner(s: State) {
  return `<section class="banner"><div><div class="tag">${icon('bolt')} Round ${s.roundNumber} di ${s.roundTitles.length}${s.turnCount > 1 ? ` · ${s.turnCount} turni` : ''}</div>
    <h1>${esc(s.title)}</h1>${stats(s)}</div>${gameLogo(s.gameId)}</section>`
}

function removeButton(s: State, p: Player) {
  if (s.me === p.id || (s.phase !== 'LOBBY' && s.players.length < 2)) return ''
  return `<button class="remove-player" data-action="kick" data-value="${esc(p.id)}" aria-label="Rimuovi ${esc(p.name)}">${icon('close')}</button>`
}

export function pausePanel(s: State, manage: boolean, screen: boolean) {
  const absent = s.players.filter(p => !p.online)
  const waiting = s.screenMissing || absent.length > 0
  const names = [...(s.screenMissing ? ['schermo principale'] : []), ...absent.map(p => esc(p.name))]
  const qr = screen && absent.length && s.joinUrl
    ? `<details class="resume-qr"><summary>QR per rientrare</summary><img src="/qr.svg${esc(new URL(s.joinUrl).search)}" alt="QR per rientrare"><p>Apri il link nello stesso browser usato per entrare.</p></details>`
    : ''
  const controls = s.interrupted && manage
    ? `<div class="resume-actions"><button class="primary" data-action="unpause" ${waiting ? 'disabled' : ''}>${icon('play')} Riprendi</button>
       <button class="secondary" data-action="end-match">Nuova partita</button></div>` : ''
  const list = manage && s.players.length > 1
    ? `<details class="manage-players" ${absent.length ? 'open' : ''}><summary>Gestisci giocatori · ${s.active} / ${s.players.length} online</summary>
      <div>${[...absent, ...s.players.filter(p => p.online)].map(p =>
        `<div class="seat">${avatar(p)}<span>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}</span>${p.online ? '' : '<em>Offline</em>'}${removeButton(s, p)}</div>`
      ).join('')}</div></details>` : ''
  return `${s.interrupted ? `<p>${waiting ? 'In attesa di ' + names.join(', ') : 'Tutti collegati.'}</p>` : ''}${controls}${list}${qr}`
}

function roster(s: State, manage = s.isHost) {
  return `<div role="list" class="roster ${s.players.length > 9 ? 'crowded' : ''}">${s.players
    .map(
      (p) =>
        `<div role="listitem" class="person ${p.online ? '' : 'absent'}">${avatar(p)}<span>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}${p.id === s.hostId ? `<small>${icon('crown')} Host</small>` : ''}${p.online ? '' : '<small>Offline</small>'}</span>${manage ? removeButton(s, p) : ''}</div>`,
    )
    .join('')}</div>`
}

function roundPlan(s: State) {
  return `<details class="round-plan"><summary>${s.roundTitles.length} round in programma</summary>
    <ol>${s.roundTitles.map((title, i) => `<li>${s.roundIds ? gameLogo(s.roundIds[i]) : ''}${esc(title)}</li>`).join('')}</ol></details>`
}

function lobbyReady(s: State) {
  return s.active === s.players.length && s.active >= s.min && !s.roundIds?.some(id => playerLimitError(id, s.players.length, s.active, s.deceptionSeats))
}

function lobbyStatus(s: State) {
  if (s.active !== s.players.length) return 'Attendi chi è offline o rimuovilo dalla lobby.'
  for (const game of s.roundIds ?? []) {
    const error = playerLimitError(game, s.players.length, s.active, s.deceptionSeats)
    if (error) return error
  }
  const missing = s.min - s.active
  if (missing > 0) return missing === 1 ? 'Manca un giocatore per iniziare.' : `Mancano ${missing} giocatori per iniziare.`
  if (s.isHost) return 'Puoi iniziare la partita.'
  const host = s.players.find((player) => player.id === s.hostId)
  return host?.online
    ? `${esc(host.name)} può avviare la partita dal telefono.`
    : 'In attesa che l’host si riconnetta.'
}

function lobby(s: State, tv: boolean) {
  const url = new URL(s.joinUrl)
  const canInvite = s.cloud || (tv ? url.hostname !== '127.0.0.1' : s.networks.length > 0)
  const qrQuery = s.cloud ? url.search : '?ip=' + url.hostname
  return `<div class="lobby">
    <section class="invite">
      <h2>Entra in partita</h2>
      ${canInvite ? '<p>Inquadra il QR con il telefono</p>' : ''}
      ${canInvite ? `<img class="qr" src="${tv ? '/tv' : ''}/qr.svg${esc(qrQuery)}" alt="QR per entrare nella lobby">` : `<div class="offline-invite">${icon('wifi')}<strong>Gioca senza Internet</strong><p>Apri Rete del Mac per configurare il Wi-Fi della partita.</p></div>`}
      <div class="wifi">${icon('wifi')} ${s.cloud ? 'Puoi usare anche la rete mobile' : url.hostname === '127.0.0.1' ? 'In attesa di una rete locale' : 'Usa lo stesso Wi-Fi del Mac'}</div>
      ${tv ? (s.cloud ? '' : `<strong>${esc(url.host)}</strong>`) : `<button class="copy" ${canInvite ? '' : 'disabled hidden'} data-action="copy" title="Copia indirizzo">${s.cloud ? 'Copia link di invito' : esc(url.host + (url.pathname === '/' ? '' : url.pathname))}${icon('copy')}</button>`}
      ${s.cloud || tv ? '' : `<button class="network-link" data-action="network">Rete del Mac ${icon('arrow')}</button>`}
    </section>
    ${banner(s)}
    <section class="players panel">
      <div class="row"><h2>${icon('people')} Giocatori</h2><b class="count">${s.active} <em>/ ${s.max}</em></b></div>
      ${s.players.length ? roster(s, !tv) : `<div class="empty"><div>${[0, 1, 2, 3].map((i) => avatar(i, true)).join('')}</div>In attesa dei giocatori…</div>`}
      <div class="bottom"><span class="lobby-status ${lobbyReady(s) ? 'ready' : ''}">${icon(lobbyReady(s) ? 'check' : 'people')} ${lobbyStatus(s)}</span>${roundPlan(s)}</div>
      ${!tv && s.players.length === 0 ? `<div class="test-invite"><p>Giochi da solo?</p><button class="secondary" data-action="test_start" data-value="sputtanamento">Apri modalità test</button></div>` : ''}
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

// Lo stesso regolamento accompagna la scelta e lo svolgimento del round.
export function gameRulesContent(s: State) {
  const guide = gameGuide(s)
  const phases = phaseRules(s)
  return `<p>${esc(guide.instructions)}</p>
    ${s.gameId === 'panico_totale' && guide.duration ? `<p>Fino a ${esc(guide.duration)}</p>` : ''}
    ${gameDetails(s).map(rule => `<p>${esc(rule)}</p>`).join('')}
    ${Object.entries(phases).filter(([key]) => key !== 'fakeTitleWriteTimeSec' || s.galleryRules.variant === 'fake_titles')
      .map(([, rule]) => `<p>${esc(rule)}</p>`).join('')}
    <p><strong>Punteggio · </strong>${esc(guide.scoring)}</p>
    ${s.gameId === 'secret_hitler' ? '<p><small>Adattamento digitale italiano di <a href="https://www.secrethitler.com/" target="_blank" rel="noopener">Secret Hitler</a> di Mike Boxleiter, Tommy Maranges, Max Temkin e Mac Schubert. Carte adattate e punteggio aggiunto. <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a></small></p>' : ''}`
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
    <p>In lobby tocca «Personalizza profilo» per scegliere espressione e colore${s.allowPhotos ? ' o caricare una foto' : ''}.</p>
    ${s.reactions.length ? '<p>Quando puoi reagire, tocca il microfono per registrare o importare un vocale. Riascoltalo sul telefono, salvalo e premi «Invia» per farlo sentire a tutti.</p>' : ''}
    <h3>Giocare</h3>
    <p>Segui le istruzioni sullo schermo comune e gioca dal telefono. Nelle fasi a scelta puoi cambiare risposta fino alla conferma. Se è previsto un timer, allo scadere vale l’ultima scelta valida.</p>
    <h3>Punteggi</h3>
    <p>Tra i round possono comparire sfide lampo a sorpresa. Valgono fino a 100 punti extra, senza penalità.</p>
    <p>I punti si sommano da un round all’altro. La classifica compare tra i round e il podio a fine partita. Durante ogni round puoi aprire «Regole» per consultare le istruzioni del minigioco.</p>
    <h3>Rientrare in partita</h3>
    <p>In lobby hai ${s.timers.reconnectGraceSec} secondi per rientrare dallo stesso browser. Durante la partita, se manca un telefono o lo schermo principale, il gioco si ferma fino alla ripresa. L’host può rimuovere chi lascia dalla pausa.</p>
    <h3>Minigiochi</h3>
    ${([
      ['sputtanamento', 'Sputtanamento'],
      ['trivia', 'Trivia'],
      ['botta_risposta', 'Botta e risposta'],
      ['galleria_orrori', 'Galleria degli orrori'],
      ['indovina_parola', 'Indovina la parola'],
      ['catena_disegni', 'Catena di disegni'],
      ['fabbrica_meme', 'Fabbrica del meme'],
      ['alta_marea', 'Alta Marea'],
      ['secret_hitler', 'Secret Hitler'],
      ['deception', 'Deception'],
      ['codenames', 'Codenames'],
      ['wavelength', 'Wavelength'],
      ['preferiresti', 'Preferiresti'],
      ['obiezione', 'Obiezione!'],
      ['bunny_hops', 'Bunny Hops'],
      ['panico_totale', 'Panico totale'],
      ['infame', 'L’Infame tra Noi'],
      ['impostore', 'L’Impostore'],
      ['finale', 'La Ghigliottina'],
    ] as const).filter(([gameId]) => (gameId !== 'trivia' || s.triviaRules) && (gameId !== 'obiezione' || s.debateRules) &&
      (gameId !== 'impostore' || s.impostoreRules)).map(([gameId, title]) => {
      const game = { ...s, gameId }
      return `<details><summary>${esc(title)}</summary>${gameRulesContent(game)}</details>`
    }).join('')}`

  return `${heading}
    <h3>${esc(s.title)}</h3><p class="rules-status"></p>
    ${gameRulesContent(s)}
    ${s.gameTimers?.length ? `<h3>Tempi impostati</h3>${s.gameTimers.map(t => `<p>${esc(t.label)} · <b>${t.seconds} s</b></p>`).join('')}` : ''}`
}

export function endMatchDialog(s: State) {
  return `<div class="row"><h2 id="dialog-title">${s.interrupted ? 'Iniziare una nuova partita?' : 'Chiudere la partita?'}</h2></div>
    <p>I punteggi saranno azzerati${s.photoCount ? ' e le foto usciranno dal mazzo' : ''}.</p>
    <p>${s.interrupted ? 'Il salvataggio sarà eliminato. Solo i giocatori online resteranno in lobby.' : 'Giocatori, impostazioni e QR restano gli stessi. Potrai subito iniziare una nuova partita.'}</p>
    <button class="secondary" data-action="close" autofocus>Annulla</button>
    <button class="secondary danger" data-action="confirm-end" data-value="${s.matchNumber}">Chiudi e torna in lobby</button>`
}

export function settings(s: State) {
  return `<div class="row"><h2 id="dialog-title">Impostazioni</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <h3>${esc(s.title)}</h3>
    ${stats(s)}
    <p>Giocatori <b>${s.min} – ${s.max}</b></p>
    <p>Rientro in lobby <b>${s.timers.reconnectGraceSec} s</b></p>
    <p>Risultati e classifiche <b>${s.timers.revealPerItemSec ? s.timers.revealPerItemSec + ' s' : 'Su conferma'}</b></p>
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

export function roundTiming(s: State, game: GameSettings, index: number, round?: RoundSettings) {
  const fields = roundTimers(game, index, round?.seconds)
  if (game.id === 'secret_hitler') return '<small>5–10 giocatori · Ruoli segreti e votazioni senza timer. Ogni turno è una partita completa.</small>'
  if (game.id === 'codenames') return '<small>Ognuno sceglie la lingua delle carte sul proprio dispositivo. Il mazzo base offre 7 lingue, gli altri italiano e inglese. Senza timer.</small>'
  if (game.id !== 'wavelength')
    return `<details><summary>Tempi delle fasi</summary><div class="round-timers">${fields}</div></details>`
  const timed = round?.wave?.timed ?? s.waveRules.timed
  return `<fieldset class="trivia-filters"><label>
      <input type="checkbox" name="wave-timed-${index}" ${timed ? 'checked' : ''}> Attiva timer per le squadre
    </label></fieldset>
    <small>Solo per quadrante e pronostico. Il Sensitivo decide senza limiti di tempo. Risultati e classifica restano visibili fino alla conferma.</small>
    <fieldset class="wave-times" ${timed ? '' : 'hidden disabled'}><div class="round-timers">${fields}</div></fieldset>`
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

function packSelect(index: number, selected: CardPack) {
  return `<label>Mazzo<select name="pack-${index}">${Object.entries(cardPacks).map(([id, label]) =>
    `<option value="${id}" ${selected === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
}

export function roundOptions(s: State, index: number, round: Pick<RoundSettings, 'game' | 'trivia' | 'debate' | 'impostorePack' | 'bunnyPlus' | 'tideMode' | 'deception' | 'code' | 'wave'>) {
  const settings = s.lobbySettings!
  if (round.game === 'deception') {
    const rules = round.deception ?? s.deceptionRules
    return `<label>Mazzo<select name="dec-pack-${index}">${Object.entries(deceptionPacks).map(([id,label]) =>
      `<option value="${id}" ${rules.pack === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label>Difficoltà<select name="dec-cards-${index}">${['Facile', 'Standard', 'Difficile'].map((label, i) =>
      `<option value="${3+i}" ${rules.cards === 3+i ? 'selected' : ''}>${label} · ${3+i} strumenti e ${3+i} indizi</option>`).join('')}</select></label>
      <label>Ruoli da 6 giocatori<select name="dec-roles-${index}">${Object.entries(deceptionRoles).map(([id,label]) =>
        `<option value="${id}" ${rules.roles === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <fieldset class="trivia-filters">
        <legend>Ruoli di Undercover Allies</legend>
        <label><input type="checkbox" name="dec-guard-${index}" ${rules.guard ? 'checked' : ''} ${rules.roles === 'both' ? '' : 'disabled'}> Guardia del corpo · con testimone</label>
        <label><input type="checkbox" name="dec-technician-${index}" ${rules.technician ? 'checked' : ''}> Tecnico di laboratorio · da 7</label>
        <label><input type="checkbox" name="dec-insider-${index}" ${rules.insider ? 'checked' : ''}> Infiltrato · da 8</label>
      </fieldset>
      <small>I ruoli selezionati entrano in gioco se siete abbastanza. Con un ruolo aggiuntivo o un mazzo esteso potete giocare fino a 14.</small>
      <fieldset class="trivia-filters"><label><input type="checkbox" name="dec-events-${index}" ${rules.events ? 'checked' : ''}> Tessere evento dal secondo giro</label></fieldset>`
  }
  if (round.game === 'codenames') {
    const code = round.code ?? s.codeRules
    const select = (name: 'mode' | 'pack', label: string, values: Record<string,string>) =>
      `<label>${label}<select name="code-${name}-${index}">${Object.entries(values).map(([id,title]) =>
        `<option value="${id}" ${code[name] === id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`
    return select('mode','Modalità',codeModes) + select('pack','Mazzo di parole',codePacks)
  }
  if (round.game === 'wavelength') {
    const wave = round.wave ?? s.waveRules
    const select = (name: 'mode' | 'pack' | 'language', label: string, values: Record<string,string>) =>
      `<label>${label}<select name="wave-${name}-${index}">${Object.entries(values).map(([id,title]) =>
        `<option value="${id}" ${wave[name] === id ? 'selected' : ''}>${title}</option>`).join('')}</select></label>`
    return select('mode','Modalità',waveModes) + select('language','Lingua delle carte',waveLanguages) +
      select('pack','Mazzo',wavePacks)
  }
  if (round.game === 'bunny_hops') return `<fieldset class="trivia-filters">
    <legend>Mazzo ufficiale incluso</legend>
    <label><input type="checkbox" name="bunny-plus-${index}" ${round.bunnyPlus ? 'checked' : ''}> Aggiungi zerochiacchiere+ (18+)</label>
  </fieldset>`
  if (round.game === 'alta_marea') return `<label>Mazzo missioni<select name="mode-${index}">${Object.entries({
    base: 'Prima partita · 5 carte senza missioni', standard: 'Missioni normali', expert: 'Tutte le 36 missioni'
  }).map(([id,label])=>`<option value="${id}" ${(round.tideMode ?? 'expert') === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
  if (round.game === 'trivia') return roundTrivia(settings, index, round.trivia)
  if (round.game === 'impostore') return packSelect(index, round.impostorePack ?? settings.impostoreDefaultPack)
  if (round.game !== 'obiezione') return ''
  const selection = round.debate ?? settings.debateDefaults
  return `<details class="debate-settings" open><summary>Carte e interventi</summary>
    ${packSelect(index, selection.pack as CardPack)}
    ${Object.entries(debateFields).map(([key, { label, min, max }]) =>
      `<label class="time-field">${label}<input type="number" inputmode="numeric" name="${key}-${index}" min="${min}" max="${max}" step="1" value="${selection[key as keyof typeof debateFields]}" required></label>`
    ).join('')}
    <small>Ogni turno riparte da zero. Il tempo per squadra viene diviso fra gli interventi.</small>
  </details>
  <details class="debate-settings"><summary>Giudice e squadre</summary>
    <small>Lascia su Auto per sorteggiare il giudice e bilanciare le squadre a ogni turno.</small>
    ${s.players.map((p) => `<label class="time-field">${esc(p.name)}
      <select aria-label="${esc(p.name)}" name="role-${index}-${esc(p.id)}">
        ${Object.entries({ auto: 'Auto', judge: 'Giudice', A: 'Squadra A', B: 'Squadra B' }).map(([id, label]) =>
          `<option value="${id}" ${round.debate?.lineup[p.id] === id ? 'selected' : ''}>${label}</option>`).join('')}
      </select></label>`).join('')}
  </details>`
}

export function roundFields(s: State, round: RoundSettings, index: number) {
  const settings = s.lobbySettings!
  const { catalog } = settings
  const game = catalog.find(({ id }) => id === round.game)!
  return `<fieldset class="round-settings" data-round="${index}">
    <legend>Round ${index + 1}</legend>
    <label for="round-game-${index}">Minigioco</label>
    <select name="game" id="round-game-${index}">${catalog.map(({ id, title }) =>
      `<option value="${id}" ${id === game.id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>
    <details class="round-game-rules"><summary>Regolamento del minigioco</summary>
      <div class="round-game-rules-content">${gameRulesContent({ ...s, gameId: game.id, title: game.title, arcade: undefined })}</div>
      <small>I punteggi e le regole indicati riflettono la configurazione corrente; i tempi e le opzioni del round si impostano qui sotto.</small>
    </details>
    <label class="time-field" for="round-turns-${index}">Turni per round
      <input type="number" id="round-turns-${index}" name="turns-${index}" min="1" max="${maxTurnsPerRound}" step="1" inputmode="numeric" value="${round.turns ?? 1}" required>
    </label>
    <div class="round-timing">${roundTiming(s, game, index, round)}</div>
    <div class="round-options">${roundOptions(s, index, round)}</div>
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
      <div id="round-settings-list">${rounds.map((round, index) => roundFields(s, round, index)).join('')}</div>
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
    .join('')}
    <button data-action="voices" aria-label="Reazioni vocali">${icon('mic')}</button>
    <div class="voice-shortcuts"></div></div>`
}
const timer = `<span class="timer" role="timer" aria-label="Tempo rimanente">${icon('clock')} <b><span id="seconds"></span> s</b></span>`
const timeTrack = '<div class="time-track" aria-hidden="true"><i></i></div>'
const bunnyTeamLabel = (team: BunnyTeam) => `<span class="game-badge bunny-team-label">Squadra ${team}</span>`
const turnLabel = (s: State) => s.turnCount > 1 ? `Turno ${s.turnNumber} di ${s.turnCount}` : ''
const roundContext = (s: State) =>
  `<span class="round-context">${gameLogo(s.gameId)}${esc(s.title)} <small>Round ${s.roundNumber}/${s.roundTitles.length}${turnLabel(s) ? ' · ' + turnLabel(s) : ''}</small></span>`

function playerQuestion(
  game: State,
  heading: string,
  actions: string,
  {
    phase = [phaseLabel(game), turnLabel(game)].filter(Boolean).join(' · '),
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
    <div class="game-header"><div class="row"><strong class="game-name">${gameLogo(game.gameId)}${esc(game.title)}</strong>${game.question?.code ? codeLanguagePicker(game.codeRules.pack) : ''}${game.deadline ? timer : ''}</div>
      ${game.deadline ? timeTrack : ''}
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

function drawingEditor({ prompt, kind }: QuestionView) {
  const live = kind === 'guess_draw'
  const pinPrompt = live || kind === 'chain_draw'
  const width = drawingTools.pencil.width
  const tools = Object.entries(drawingTools).map(([id, tool]) => `<option value="${id}">${tool.label}</option>`).join('')
  return `<div class="drawing-editor${pinPrompt ? ' drawing-editor-pinned' : ''}">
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
  return `<button type="button" class="primary" data-action="confirm-answer" ${q.draft === undefined ? 'disabled' : ''}>${label}</button>${q.wave || q.code || q.parliament ? '' : `<p class="note">${draftHint}</p>`}`
}

function phaseLabel(s: State) {
  const q = s.question!
  if (q.tide) return q.category + ' · ' + phaseName(s)
  const count = q.count > 1 && q.kind !== 'chain_vote' ? ` · ${q.index} / ${q.count}` : ''
  return phaseName(s) + count
}

export function arcadeRound(s: State, screen: boolean) {
  const result = s.question?.result
  const players = result ? s.players.filter((p) => Object.hasOwn(result.outcomes, p.id) && (screen || s.me === p.id)) : []
  return `<section class="panel arcade-round">
    <div class="row"><h1>${esc(s.title)}</h1>${turnLabel(s) ? `<span class="tag">${turnLabel(s)}</span>` : ''}<span class="tag"><span data-arcade-seconds></span> s</span></div>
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

function screenActor(player: Player | undefined, action: string) {
  if (!player) return `<p class="screen-action">${esc(action)}</p>`
  return `<div class="screen-actor">${avatar(player)}<div><strong>${esc(player.name)}</strong><p>${esc(action)}</p></div></div>`
}

export function guessStatus(s: State) {
  const q = s.question!
  const players = new Map(s.players.map((p) => [p.id, p]))
  const guesses = [...(q.guessers ?? [])].sort((a, b) => Number(b.guessed) - Number(a.guessed))
  const attempts = q.guessAttempts ?? []
  return `<h2>${q.received} / ${q.expected} hanno indovinato</h2>
    <ul class="guess-players">${guesses.map(({ id, guessed }) => {
      const p = players.get(id)
      if (!p) return ''
      const delta = q.result?.outcomes[id]?.delta
      return `<li>${avatar(p)}<span><strong>${esc(p.name)}</strong>
        <small>${guessed ? 'Ha indovinato' : q.result ? 'Non ha indovinato' : 'Deve ancora indovinare'}${delta === undefined ? '' : ` · ${signed(delta)} pt`}</small></span></li>`
    }).join('')}</ul>
    <h3>Tentativi${attempts.length ? ` · ${attempts.length}` : ''}</h3>
    ${attempts.length ? `<ol class="guess-attempts" tabindex="0">${[...attempts].reverse().map(({ playerId, correct, text }) =>
      `<li><strong>${esc(players.get(playerId)?.name ?? 'Giocatore rimosso')}</strong> <span class="${correct ? 'correct' : ''}">${esc(text ?? 'Ha indovinato')}${correct && text ? ' ✓' : ''}</span></li>`,
    ).join('')}</ol>` : '<p class="note">In attesa del primo tentativo.</p>'}`
}

function resultControl(s: State) {
  const step = s.resultConfirmation
  if (!step) return ''
  if (step.actorId === s.me)
    return `<button class="primary" data-action="continue-result">${esc(step.label)} ${icon('arrow')}</button>`
  const player = s.players.find(p => p.id === step.actorId)
  return `<div class="note">In attesa della conferma di ${esc(player?.name ?? 'chi conduce')}.</div>`
}

function question(s: State, host: boolean) {
  const q = s.question!
  const result = q.result
  const actor = s.players.find((p) => p.id === q.actorId)
  const fitDrawing = q.kind === 'guess_draw' || q.kind === 'chain_show'
  const memeImage = q.image
    ? `<img class="meme-image" src="${esc(q.image)}" alt="Immagine per il meme">`
    : ''
  const render = (
    actions: string,
    options: Parameters<typeof playerQuestion>[3] = {},
    hostContext = options.media ?? '',
    heading = q.prompt,
  ) => host
    ? `<div class="question panel${fitDrawing ? ' drawing-stage' : ''}"><div class="row"><span class="tag">${esc(phaseLabel(s))}</span>${q.code ? codeLanguagePicker(s.codeRules.pack) : ''}${roundContext(s)}${s.deadline ? timer : ''}</div>${s.deadline ? timeTrack : ''}<h1>${esc(heading)}</h1>${hostContext}${actions}</div>`
    : playerQuestion(s, q.prompt, actions, options)

  if (q.parliament) {
    const board = parliamentBoard(q, esc, optionAction, confirmChoice)
    return render(board + resultControl(s))
  }
  if (q.deception) {
    const board = caseBoard(q, s.me, esc, s.players)
    return render(board + resultControl(s))
  }
  if (q.code) {
    const c = q.code
    const colors = { red: 'Rossi', blue: 'Blu', civilian: 'Civile', assassin: 'Assassino' }
    const marks = { red: '▲', blue: '●', civilian: '◇', assassin: '✕' }
    const role = c.mine ? colors[c.mine] + (c.master ? ' · Capo spia' : c.stage === 'roles' ? '' : ' · Agente') : 'Agente doppio'
    const teams = `<div class="code-teams">${c.teams.map(t => `<div class="code-${t.color} ${t.color === (c.winner ?? c.active) ? 'active' : ''}">
      <strong>${marks[t.color]} ${colors[t.color]} <b>${t.remaining}</b></strong>
      ${c.stage === 'roles' || host ? `<span>${t.members.map(name => (name === t.master ? '★ ' : '') + esc(name)).join(' · ') || 'Avversario virtuale'}</span>` : ''}
      </div>`).join('')}</div>`
    const grid = `<div class="code-grid">${c.cards.map(({identity, revealed}, i) => {
      const enabled = q.canRevise && !revealed && (c.stage === 'guess' || identity === (c.stage === 'enemy' ? 'blue' : c.active))
      const marker = identity ? `<small>${marks[identity]}${revealed ? ' ✓' : ''}</small>` : ''
      return `<button type="button" class="code-tile${identity ? ' code-' + identity : ''}${revealed ? ' uncovered' : ''}${i === c.last ? ' latest' : ''}"
        data-status="${identity ? ', ' + colors[identity] : ''}${revealed ? ', scoperta' : ''}"
        ${enabled ? optionAction(q, String(i)) : 'disabled'}>${marker}<span></span></button>`
    }).join('')}</div>`
    const info = c.stage === 'roles' ? 'Concordate chi darà gli indizi per la squadra.' :
      c.stage === 'result' ? '' : c.stage === 'enemy' ? 'Il capo spia simula gli avversari' :
      c.stage === 'bonus' ? 'Il capo spia può coprire un suo agente' :
      c.stage === 'guess' ? `${colors[c.active]} · Tentativi ${c.guesses} / ${c.limit ?? '∞'}` : 'Turno dei ' + colors[c.active]
    const last = c.last === undefined ? '' : '<span class="code-last"></span>'
    const board = teams + `<div class="code-info" aria-live="polite">${esc(info)}${info && q.detail ? ' · ' : ''}${last}${esc(q.detail ?? '')}</div>` + (c.stage === 'roles' ? '' : grid)
    const past = c.stage === 'guess' ? c.clues.slice(0, -1) : c.clues
    const history = past.length ? `<div class="code-history">${[...past].reverse().map(clue =>
      `<span class="code-${clue.team}">${marks[clue.team]} ${esc(clue.word)} · ${clue.number}</span>`).join('')}</div>` : ''
    const extra = c.shared ? `<div class="code-info">Agente doppio · ${esc(c.shared)}</div>` : ''
    if (host) return render(resultControl(s) + extra + history, {}, board)
    let actions = ''
    if (q.canAnswer && c.stage === 'roles') {
      actions = '<button class="primary" data-action="answer" data-value="master">Diventa capo spia</button>'
    } else if (q.canAnswer && c.stage === 'clue') {
      actions = `<form id="code-clue"><input name="word" placeholder="Una parola" aria-label="Indizio" maxlength="32" required autocomplete="off">
        <select name="number" aria-label="Numero di parole">${['1','2','3','4','5','6','7','8','9','0','∞'].map(n => `<option>${n}</option>`).join('')}</select>
        <button class="primary">Invia indizio</button></form>`
    } else if (q.canRevise) {
      actions = confirmChoice(q, 'Seleziona una carta')
      if (c.stage === 'bonus') actions += '<button class="secondary" data-action="answer" data-value="skip">Rinuncia al bonus</button>'
      if (c.stage === 'guess' && c.guesses) actions += '<button class="secondary" data-action="answer" data-value="pass">Passa il turno</button>'
    } else if (c.canInvalidate) {
      actions = '<details><summary>Indizio non valido?</summary><button class="secondary" data-action="answer" data-value="invalid">Annulla indizio e perdi il turno</button></details>'
    }
    const legend = c.master && c.stage !== 'roles' && !q.result ? '<div class="code-info">Chiave privata · ▲ Rossi · ● Blu · ◇ Civile · ✕ Assassino</div>' : ''
    return render(actions + resultControl(s) + legend + extra + history, { badge: role, media: board })
  }
  if (q.wave) {
    const w = q.wave
    const { stage, teams, mine, active, remaining } = w
    const coop = remaining !== undefined
    const psychic = q.actorId === s.me
    const title = coop ? 'Cooperativa' : mine === undefined ? 'Spettatore' : teams[mine].label
    const pair = (words: string[]) => `<span class="wave-pair"><span>⟵<b>${esc(words[0])}</b></span><span>⟶<b>${esc(words[1])}</b></span></span>`
    const media = waveDial(w, stage === 'dial' && q.canAnswer) + (w.spectrum ? pair(w.spectrum) : '')
    const board = `<div class="wave-board">${teams.map((team, i) =>
      `<div class="${i === active ? 'wave-active' : ''}"><strong>${team.label} · ${team.score}${team.gain ? ' (+' + team.gain + ')' : ''}</strong>
      ${coop ? `<span>Carte rimaste · ${remaining}</span>` : `<span>${team.members.map(esc).join(' · ')}</span>`}</div>`
    ).join('')}</div>`
    const info = [
      w.side ? 'Pronostico ' + teams[1 - active].label + (w.side === 'left' ? ' · Sinistra' : ' · Destra') : '',
      q.detail,
    ].filter(Boolean).join(' · ')
    const note = info ? `<div class="wave-note">${esc(info)}</div>` : ''
    if (host) return render(note + board + resultControl(s), {}, media)
    let actions = ''
    let instruction = ''
    if (w.faces) {
      actions = w.faces.map((words, i) =>
        `<button class="wave-face" ${optionAction(q, String(i))}>${pair(words)}</button>`).join('') + confirmChoice(q, 'Conferma carta')
      instruction = 'Scegli una coppia. Dopo la conferma vedrai il bersaglio segreto.'
    } else if (stage === 'clue' && q.canAnswer) {
      actions = '<button class="primary" data-action="answer" data-value="clue">Ho dato l’indizio</button>'
      instruction = 'Tieni nascosto il telefono. Una sola idea, senza numeri né sinonimi. Poi fai silenzio.'
    } else if (stage === 'dial' && q.canAnswer) {
      instruction = 'Trascina la lancetta o tocca il quadrante. Conferma quando siete d’accordo.'
      actions = `<div class="wave-adjust">
        <button class="secondary" data-wave-step="-1" aria-label="Sposta a sinistra">←</button>
        <button class="primary" data-action="answer" data-value="lock">Conferma</button>
        <button class="secondary" data-wave-step="1" aria-label="Sposta a destra">→</button></div>`
    } else if (stage === 'side' && q.canAnswer) {
      instruction = 'Da che parte della lancetta si trova il centro? Scegliete insieme.'
      actions = `<div class="wave-sides"><button class="secondary" ${optionAction(q, 'left')}>← Sinistra</button>
        <button class="secondary" ${optionAction(q, 'right')}>Destra →</button></div>` + confirmChoice(q, 'Conferma pronostico')
    } else if (stage === 'dial' || stage === 'side') {
      instruction = psychic ? 'Resta in silenzio e non dare suggerimenti.' :
        stage === 'dial' ? 'Quando la lancetta si ferma, scegliete sinistra o destra.' : 'Attendete la scelta degli avversari.'
    }
    return render(actions + note + resultControl(s) + board, {
      badge: psychic && stage !== 'reveal' ? title + ' · Sensitivo' : title,
      media: w.faces ? '' : media, instruction,
    })
  }
  if (q.tide) {
    const { mission, hand, table, stage, finished } = q.tide
    const total = table.reduce((sum, p) => sum + (p.bid ?? 0), 0)
    const banner = `<div class="tide-mission${mission.expert ? ' expert' : ''}">
      <b>${mission.size}</b><div><strong>${esc(mission.name)}${mission.expert ? ' · Esperta' : ''}</strong>
      <div>${esc(mission.rule)}</div></div></div>`
    const info = stage === 'bid' ? `Puntate · ${total} in totale. La somma finale deve essere diversa da ${q.count}.`
      : stage === 'preview' ? 'Le carte verranno coperte allo scadere del tempo.'
      : q.expected > 1 && !result ? `${q.received} / ${q.expected} scelte confermate` : ''
    const scores = `<div class="tide-table">
      <small>M = mazziere · Carta · Prese / Puntata · Onde</small>
      ${table.map(p => `<div class="${p.won ? 'caught' : ''}">
        <strong>${p.dealer ? 'Ⓜ ' : ''}${esc(p.name)}${p.linked ? ' → '+esc(p.linked) : ''}
        ${p.hand ? `<small>${p.hand.join(' · ')}</small>` : ''}</strong>
        <span>${p.card ?? '–'}</span><b>${p.taken} / ${p.bid ?? '–'}</b>
        <b>≈ ${p.penalty}${p.change === undefined ? '' : ` (${p.change>0?'+':''}${p.change})`}</b></div>`).join('')}</div>`
    if (host) return render(banner + `<p>${info}</p>` + scores)
    const cards = hand.length && (!q.canAnswer || !['play','pass','swap'].includes(stage) || mission.effect === 'extreme')
      ? `<div class="tide-hand">${hand.map(card => `<b>${card}</b>`).join('')}</div>` : ''
    const joker = q.options.filter(o => o.id.startsWith('J'))
    const buttons = q.options.filter(o => !o.id.startsWith('J'))
    const actions = q.canAnswer
      ? `<div class="tide-hand">${buttons.map(o =>
          `<button ${optionAction(q, o.id)}>${esc(o.label)}</button>`).join('')}</div>
          ${joker.length ? `<label class="tide-joker">Jolly<select id="tide-joker">
          <option value="" disabled ${!q.draft?.startsWith('J') ? 'selected' : ''}>Scegli da 0 a 56</option>
          ${joker.map(o=>`<option value="${o.id}" ${q.draft===o.id?'selected':''}>${o.label}</option>`).join('')}</select></label>` : ''}
          ${confirmChoice(q, stage === 'bid' ? 'Conferma puntata' : stage === 'play' ? 'Gioca la carta' : 'Conferma')}`
      : !result && q.selected ? '<p class="sent">Scelta confermata</p>' : ''
    return render(actions + scores, {
      media: banner + cards, caption: finished ? 'Fine partita' : info,
    })
  }

  if (q.kind === 'impostore' && q.impostore) {
    const round = q.impostore
    const category = q.category ?? ''
    const count = round.count === 1 ? '1 impostore' : `${round.count} impostori`
    if (result) {
      const names = s.players.filter((p) => round.revealedRoles?.includes(p.id)).map((p) => esc(p.name))
      const suspects = s.players.filter((p) => result.totals[p.id] > 0)
        .sort((a, b) => result.totals[b.id] - result.totals[a.id])
      const personal = s.me && result.outcomes[s.me]
      const solution = `<p>Parola segreta · <strong>${esc(round.word ?? '')}</strong></p>
        <p>${round.count === 1 ? 'Impostore' : 'Impostori'} · <strong>${names.join(', ')}</strong></p>
        ${round.guess ? `<p>Tentativo · ${esc(round.guess)}</p>` : ''}
        <p>${esc(q.detail ?? '')}</p>
        ${personal ? `<p class="note">${signed(personal.delta)} punti</p>` : ''}`
      const tally = host && suspects.length
        ? `<div class="options ${suspects.length > 8 ? 'many' : ''}">${suspects.map((p) => {
          const n = result.totals[p.id]
          return `<div class="option"><span>${esc(p.name)}</span><small>${n} ${n === 1 ? 'voto' : 'voti'}</small></div>`
        }).join('')}</div>` : ''
      return render(solution + tally)
    }

    let action = ''
    let instruction = ''
    let context = ''
    if (round.stage === 'clue' || round.stage === 'extra_clue') {
      const extra = round.stage === 'extra_clue'
      context = screenActor(actor, extra ? 'Dà una parola come indizio supplementare' : 'Dà un indizio ad alta voce')
      instruction = q.canAnswer
        ? extra ? 'Di’ una sola parola come indizio supplementare.' : 'Di’ un indizio breve ad alta voce.'
        : `Ascolta l’indizio di ${actor?.name ?? 'chi è di turno'}.`
      if (q.canAnswer) action = '<button class="primary" data-action="answer" data-value="clue">Ho dato l’indizio</button>'
    } else if (round.stage === 'discussion') {
      instruction = 'Confrontate gli indizi e spiegate chi sospettate.'
    } else if (round.stage === 'vote' || round.stage === 'runoff') {
      const runoff = round.stage === 'runoff'
      if (q.canAnswer) {
        action = `<div class="options ${q.options.length > 8 ? 'many' : ''}">${q.options.map((o) =>
          `<button class="option ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`
        ).join('')}</div>${confirmChoice(q, 'Invia voto')}`
      } else if (q.selected) action = '<p class="note sent">Voto inviato.</p>'
      if (runoff && round.finalists?.includes(s.me ?? '')) instruction = 'Sei al ballottaggio. Votano gli altri giocatori.'
      else if (q.canAnswer) instruction = runoff ? 'Vota tra i sospettati a pari merito.' : 'Indica chi sospetti.'
      const names = runoff ? s.players.filter((p) => round.finalists?.includes(p.id)).map((p) => esc(p.name)) : []
      context = `${runoff ? `<p class="screen-action">${names.join(' · ')}</p><p>Votano i giocatori fuori dal ballottaggio.</p>`
        : '<p class="screen-action">Votate in segreto sui telefoni.</p>'}
        <p class="note">${q.received} / ${q.expected} voti ricevuti</p>`
    } else {
      context = screenActor(actor, 'Ha un solo tentativo per salvare gli impostori')
      instruction = q.canAnswer ? 'Indovina la parola o la frase segreta. Hai un solo tentativo.' : `Aspetta il tentativo di ${actor?.name ?? 'chi è stato accusato'}.`
      if (q.canAnswer)
        action = '<form id="impostore-guess-form"><label for="reply">Il tuo tentativo</label><input id="reply" maxlength="120" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="primary">Invia tentativo</button></form>'
    }
    if (host) return render('', {}, `<p class="screen-action">${esc(category)} · ${count}</p>${context || `<p>${esc(instruction)}</p>`}`)
    const heading = round.word ?? (q.secretRole ? 'Sei un impostore' : q.prompt)
    return playerQuestion(s, heading, action, {
      caption: round.word ? 'La tua parola segreta' : '',
      subtitle: `${category} · ${count}`,
      instruction,
    })
  }

  if (q.kind === 'guess_choose' || q.kind === 'guess_draw') {
    if (q.kind === 'guess_choose') {
      const options = q.canAnswer ? `<div class="options">${q.options.map((o) =>
        `<button class="option ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`,
      ).join('')}</div>` : ''
      return render(options + confirmChoice(q, 'Conferma parola'), { subtitle: q.detail },
        screenActor(actor, 'Sceglie cosa disegnare'), 'Scelta del disegno')
    }
    if (host) {
      const sketch = result ? (q.drawing ? renderDrawing(q.drawing) : '') : liveDrawing()
      return render(`<div class="guess-screen">
        <div class="guess-canvas">${sketch}${result ? '' : screenActor(actor, 'Disegna in diretta')}</div>
        <aside class="guess-status">${guessStatus(s)}</aside>
      </div>`)
    }
    if (result) {
      const first = s.players.find((p) => p.id === result.winners[0])
      const points = s.me ? result.outcomes[s.me]?.delta : undefined
      return render(`<div class="note">${first ? `${esc(first.name)} ha indovinato per primo.` : 'Nessuno ha indovinato.'}${points === undefined ? '' : ` · ${signed(points)} punti`}</div>`, {
        caption: 'La parola era',
        media: q.drawing ? renderDrawing(q.drawing) : '',
      })
    }
    if (q.guessArtist && q.canAnswer)
      return playerQuestion(s, 'Disegna la parola', drawingEditor(q), {
        instruction: 'Il disegno appare in diretta sullo schermo comune. Niente lettere o numeri.',
      })
    const controls = q.canAnswer
      ? `<form id="guess-form"><label for="reply">Il tuo tentativo</label><input id="reply" name="reply" maxlength="80" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="primary">Prova</button><p class="guess-feedback" role="status">${q.guessFailed ? 'Tentativo sbagliato. Riprova!' : ''}</p></form>`
      : `<div class="note">${q.selected ? 'Hai indovinato! Aspetta gli altri.' : 'Aspetta il prossimo turno.'}</div>`
    return render(controls, { subtitle: q.detail, instruction: q.canAnswer ? 'Guarda il disegno sullo schermo comune.' : '' })
  }
  if (q.kind === 'chain_write' || q.kind === 'chain_draw') {
    if (host) return render(`<div class="note">${q.received} / ${q.expected} contributi ricevuti${q.chainInitial ? ' · Si prosegue quando tutti hanno inviato' : ''}</div>`)
    const media = q.drawing ? renderDrawing(q.drawing) : ''
    if (!q.canAnswer) return render(`<div class="note">${q.selected ? 'Contributo inviato.' : 'Aspetta il prossimo passaggio.'}</div>`, {}, '')
    if (q.kind === 'chain_draw') return playerQuestion(s, 'Disegna la frase', drawingEditor(q))
    return render(`<form id="chain-form"><label for="reply">${q.drawing ? 'La tua descrizione' : 'La tua frase'}</label><input id="reply" name="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia</button></form>`, { media })
  }
  if (q.kind === 'chain_show') {
    const entries = q.chainSteps!.map(({ author, kind, value }) =>
      `<li><strong>${kind === 'phrase' ? 'Frase iniziale' : kind === 'drawing' ? 'Disegno' : 'Descrizione'}</strong><small>${esc(author)}</small>${kind === 'drawing' ? renderDrawing(value) : `<p>${esc(value)}</p>`}</li>`,
    ).join('')
    const progress = host ? `<p class="note" data-chain-progress>${q.received} / ${q.expected} hanno visualizzato</p>`
      : q.canAnswer ? '<button class="primary" data-action="answer" data-value="seen">Visualizzato</button>'
        : '<p class="note sent">Visualizzato · Aspetta gli altri.</p>'
    return render(`<ol class="chain-entries">${entries}</ol>${progress}`)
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
  if (q.kind === 'debate' && q.debate) {
    const d = q.debate
    const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? '—'
    const team = d.teams.find((t) => s.me && t.members.includes(s.me))
    const judge = s.me === d.judge
    const role = (id: string) => !d.attacking ? '' : d.attacking === id ? 'Attacco' : 'Difesa'
    const winner = result?.winners[0]
    const points = s.me && result?.outcomes[s.me]
    function debateStatus() {
      if (result) {
        if (result.forfeit) return 'Turno interrotto per assenze'
        if (!winner) return d.finished ? 'Turno chiuso senza verdetto' : 'Nessun verdetto · Carta scartata'
        const prize = points ? ' · ' + signed(points.delta) + ' pt' : ''
        return `La squadra ${winner} vince ${d.finished ? 'il turno' : 'la carta'}!${prize}`
      }
      switch (d.stage) {
        case 'assign':
          return judge ? 'Leggi la tesi. Chi attacca?' : `${name(d.judge)} assegna i ruoli`
        case 'prepare':
          return d.helpTeam ? `Aiuto alla squadra ${d.helpTeam}` : 'Preparate le argomentazioni'
        case 'speech':
          return d.speaking === team?.id ? 'Tocca a voi!' : `Parla la squadra ${d.speaking}`
        case 'verdict':
          return judge ? 'Chi ha convinto di più?' : `${name(d.judge)} decide chi vince`
      }
    }
    const status = debateStatus()
    const board = `<div class="debate-board">${d.teams.map((t) =>
      `<div data-team="${t.id}" class="${(result ? winner : d.speaking) === t.id ? 'active' : ''}">
        <strong>${role(t.id) ? t.id + ' · ' + role(t.id) : 'Squadra ' + t.id}</strong>
        <span>${t.cards}/${s.debateRules.target} ${s.debateRules.target === 1 ? 'carta' : 'carte'}${s.debateRules.helps ? ' · ' + t.helps + (t.helps === 1 ? ' aiuto' : ' aiuti') : ''}</span>
        ${host || d.stage === 'assign' || d.stage === 'prepare' ? `<small>${t.members.map((id) => esc(name(id))).join(' · ')}</small>` : ''}
      </div>`).join('')}</div>`
    const criterion = `Carta ${q.index} · ${d.criterion}`
    const referee = `Giudice · ${name(d.judge)}`
    if (host) return render(`<div class="debate-criterion"><b>${esc(criterion)}</b> · ${esc(d.rule)}</div>
      ${board}<div class="debate-status">${esc(status)}</div>
      <div class="note">${esc(referee)}</div>`)
    const hints = d.hints ? `<aside class="debate-hints"><strong>Aiuto riservato alla tua squadra</strong>
      <div><b>Attacco</b> · ${esc(d.hints.attack)}</div><div><b>Difesa</b> · ${esc(d.hints.defense)}</div></aside>` : ''
    const controls = q.options.length ? `<div class="options">${q.options.map((o) =>
      `<button class="${q.canRevise ? 'option' : 'primary'} ${q.draft === o.id ? 'selected' : ''}" ${optionAction(q, o.id)}>${esc(o.label)}</button>`
    ).join('')}</div>${confirmChoice(q, 'Assegna la carta')}` : ''
    return render(controls + hints + board + `<div class="note">${esc(referee)}</div>`, {
      badge: judge ? 'Sei il giudice' : team ? [`Squadra ${team.id}`, role(team.id)].filter(Boolean).join(' · ') : 'Spettatore',
      phase: d.stage === 'speech' && team && !result
        ? [`Intervento ${d.exchange}/${s.debateRules.exchanges}`, turnLabel(s)].filter(Boolean).join(' · ')
        : undefined,
      caption: criterion,
      subtitle: d.rule,
      status: `<div class="debate-status" role="status">${esc(status)}</div>`,
    })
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
    if (host) {
      const groups: [BunnyCardResult, string][] = [['correct', 'Indovinate'], ['pass', 'Passate'], ['wrong', 'Sbagliate']]
      const summary = groups.map(([status, title]) => {
        const cards = bunny.cards?.filter((card) => card.status === status) ?? []
        return `<section class="bunny-result" data-card-status="${status}">
          <h2>${title} <small>${cards.length}</small></h2>
          ${cards.length ? `<ul>${cards.map(({ label }) => `<li>${esc(label)}</li>`).join('')}</ul>` : '<p>Nessuna carta</p>'}
        </section>`
      }).join('')
      return `<section class="question panel bunny-host" data-bunny-team="${bunny.team}">
        <div class="row"><div class="game-phase">${bunnyTeamLabel(bunny.team)}<span>${phase}</span></div>${roundContext(s)}${timer}</div>${timeTrack}
        <h1>${stage} · ${esc(bunny.category)}</h1>
        ${bunny.stage === 'result' ? `<div class="bunny-results">${summary}</div>`
          : screenActor(actor, actor ? bunny.stage === 'prepare' ? 'Si prepara a suggerire' : 'Fa indovinare le carte alla squadra' : 'In attesa di chi suggerisce')}
        <p>${esc(q.detail ?? '')}</p>
        ${bunny.stage === 'result' ? '' : `<div class="game-tally">${tally}</div>`}
      </section>`
    }
    const [card, ...artist] = bunny.song ? (bunny.card ?? '').split(' — ') : [bunny.card]
    const canPlayCard = !!card
    const controls = q.canAnswer
      ? `<div class="bunny-actions">
        <button class="secondary" data-action="answer" data-value="pass" ${canPlayCard ? '' : 'disabled'}>${icon('skip')} Passa</button>
        <button class="primary" data-action="answer" data-value="correct" ${canPlayCard ? '' : 'disabled'}>${icon('check')} Indovinata</button>
        <button class="secondary bunny-wrong" data-action="answer" data-value="wrong" ${canPlayCard ? '' : 'disabled'}>${icon('close')} Sbagliata</button>
        <button class="bunny-undo" data-action="answer" data-value="undo" ${bunny.canUndo ? '' : 'disabled'}>${icon('undo')} Annulla ultima</button>
      </div>` : ''

    const title = q.canAnswer ? card || 'Mazzo esaurito' : stage
    const status = `<div class="game-tally">${tally}</div>`
    const subtitle = q.canAnswer ? artist.join(' — ') : suggester
    const teams = q.canAnswer
      ? ''
      : `<div class="note">${esc(bunny.stage === 'result' ? q.detail ?? '' : bunny.overview)}</div>`
    const bunnyTeam = bunny.yourTeam
    const playerPhase = [phase, turnLabel(s), bunnyTeam === bunny.team ? '' : `Tocca alla Squadra ${bunny.team}`]
      .filter(Boolean).join(' · ')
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
    }, `<p class="screen-action">${result ? 'Puntate chiuse' : 'Scegliete su chi puntare dal telefono'}</p><p>${esc(q.detail ?? '')}</p>`)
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
    }, q.detail ? `<p class="screen-action">${esc(q.detail)}</p>` : '')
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
      ? drawingEditor(q)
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
  if (host && q.kind === 'prefer_speech') {
    const side = q.stage === 'speechA' ? 0 : 1
    const letter = side === 0 ? 'A' : 'B'
    return render(`<blockquote class="speech-option">${esc(q.options[side].label)}</blockquote>`, {},
      screenActor(actor, result ? `Ha difeso l’opzione ${letter}` : `Difende l’opzione ${letter}`),
      result ? 'Arringa conclusa' : 'Arringa')
  }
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
      ${quiz || duel || prefer ? `<b>${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]}</b>` : avatar(s.players.find((p) => p.id === o.id) ?? 0)}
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
    `${q.kind === 'prefer_vote' && !result && actor ? screenActor(actor, 'Indovinate la sua scelta')
      : context ? `<p class="screen-action">${esc(context)}</p>` : ''}${media}`,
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
        const player = s.players.find((p) => p.id === id)
        if (!player) return ''
        return `<div class="flash-score ${id === s.me ? 'mine' : ''}">
          ${avatar(player)}<span>${esc(player.name)}</span><b>${esc(label)}</b>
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
    <div class="row"><h2>${icon('crown')} ${final ? 'Podio finale' : 'Classifica del round'}</h2>${s.deadline ? timer : ''}</div>
    ${final ? `<div class="podium">
      <div><span class="tag">${icon('crown')} ${winners.length === 1 ? 'Vince' : 'Primi a pari merito'}</span>
      <h1>${winners.map((p) => esc(p.name)).join(' · ')}</h1>
      <strong>${winners[0]?.points ?? 0} punti</strong></div>${art}</div>` : s.deadline ? timeTrack : ''}
    <div class="ranking">${sorted.map((p) => `<div class="score rank${rank(p)} ${p.id === s.me ? 'mine' : ''}">
      <b>${rank(p)}°</b> ${avatar(p)}<div>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}<small>${p.titles.map(esc).join(' · ')}</small></div>
      <strong>${p.points}</strong></div>`).join('')}</div>
    ${final ? canReplay ? `<button class="primary" data-action="replay">Torna in lobby ${icon('arrow')}</button>`
      : '<div class="note">L’host può tornare in lobby per una nuova partita.</div>'
      : `<div class="note">${next ? 'Prossimo round · ' + esc(next) : 'A seguire · Podio finale'}</div>${resultControl(s)}`}
  </section>`
}

export function page(s: State, host: boolean, tv = false) {
  if (host && s.phase === 'LOBBY') return lobby(s, tv)
  if (!host && !s.me) return join(s)
  const me = s.players.find((p) => p.id === s.me)
  let content = ''
  if (s.phase === 'LOBBY') {
    content = `<section class="panel waiting">
      <div class="welcome"><button data-action="profile" aria-label="Modifica avatar">${avatar(me!)}${icon('edit')}</button><div><h2>Ci sei, ${esc(me!.name)}!</h2>
        ${s.isHost ? `<strong>${icon('crown')} Sei l’host</strong>` : 'Guarda lo schermo comune'}
        <button data-action="profile" class="profile-link">Personalizza profilo</button></div></div>
      <div class="match-lobby">
        <p class="lobby-status ${lobbyReady(s) ? 'ready' : ''}">${icon(lobbyReady(s) ? 'check' : 'people')}${lobbyStatus(s)}</p>
        ${s.isHost ? `<button class="primary" data-action="start" ${!lobbyReady(s) ? 'disabled' : ''}>${icon('play')} Inizia partita</button>
          <button class="secondary" data-action="match-settings" aria-label="Impostazioni partita">
            <span>${icon('settings')} Impostazioni partita</span>
            <span class="saved-label">${icon('check')} Impostazioni salvate</span>
          </button>` : ''}
        ${s.isHost ? tvButton : ''}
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
  else content = scoreboard(s, host && !tv)
  const identity =
    me && s.phase !== 'LOBBY'
      ? `<div class="identity">${avatar(me)} ${esc(me.name)} <b>${me.points} pt</b></div>`
      : ''
  if (s.flash) return identity + content
  if (!host && s.question && s.phase !== 'ROUND_INTRO')
    return content + identity + reactions(s)
  return identity + content + (host ? '' : reactions(s))
}
