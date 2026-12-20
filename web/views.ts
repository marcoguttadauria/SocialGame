import type { MacStatus } from '../src/macos.ts'
import { avatar, icon } from './icons.ts'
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
const stats = (s: State) =>
  s.title === 'Indovina la parola'
    ? `<div class="stats"><span>${icon('question')} Disegno in diretta</span><span>${icon('clock')} ${s.drawingGuessRules.guessTimeSec} s per turno</span></div>`
    : s.title === 'Catena di disegni'
    ? `<div class="stats"><span>${icon('question')} Frasi, disegni e descrizioni</span></div>`
    : s.title === 'Bunny Hops'
    ? `<div class="stats"><span>${icon('question')} Mimo, descrizione e canzoni</span><span>${icon('clock')} ${s.bunnyRules.turnTimeSec} s per turno</span></div>`
    : s.title === 'La Ghigliottina'
    ? `<div class="stats"><span>${icon('question')} Quiz, puntate e sabotaggi</span></div>`
    : s.title === 'L’Infame tra Noi'
      ? `<div class="stats"><span>${icon('question')} Ruoli segreti e voto</span></div>`
      : s.title === 'Preferiresti'
        ? `<div class="stats"><span>${icon('question')} ${s.preferRules.questionsCount} dilemmi</span><span>${icon('clock')} ${s.preferRules.standardVoteTimeSec} s per scegliere</span></div>`
        : s.title === 'Fabbrica del meme'
          ? `<div class="stats"><span>${icon('question')} Didascalie e voto</span><span>${icon('clock')} ${s.memeRules.writeTimeSec} s per scrivere</span></div>`
          : s.title === 'Galleria degli orrori'
            ? `<div class="stats"><span>${icon('question')} Disegno e voto</span><span>${icon('clock')} ${s.galleryRules.drawTimeSec} s per disegnare</span></div>`
            : s.title === 'Botta e risposta'
              ? `<div class="stats"><span>${icon('question')} Scrittura e voto</span><span>${icon('clock')} ${s.duelRules.writeTimeSec} s per scrivere</span></div>`
              : `<div class="stats"><span>${icon('question')} ${s.rules.questionsCount} domande</span><span>${icon('clock')} ${s.rules.answerTimeSec} s a domanda</span></div>`

export function header(host: boolean, muted: boolean, online: boolean) {
  return `<div class="brand"><svg viewBox="0 0 48 40" aria-hidden="true"><path fill="currentColor" d="M11 3h29q8 0 6 8l-4 17q-1 5-7 5H20L8 40l2-7H7q-8 0-6-8L5 9q1-6 6-6"/><path stroke="#18181a" stroke-width="4" stroke-linecap="round" d="M11 18h10m-4-5-2 10m15-3v.2m6-6v.2"/></svg>Zero<span>Chiacchiere</span></div>
  <div class="tools">
    <span class="status ${online ? '' : 'off'}"><i></i>${online ? (host ? 'Server online' : 'Online') : 'Riconnessione…'}</span>
    ${
      host
        ? `<button data-action="sound" title="${muted ? 'Attiva audio' : 'Disattiva audio'}">${icon(muted ? 'muted' : 'sound')}</button>
      <button data-action="fullscreen" title="Schermo intero">${icon('fullscreen')}</button>
      <button data-action="settings" title="Impostazioni">${icon('settings')}</button>`
        : ''
    }
  </div>`
}

function banner(s: State) {
  return `<section class="banner"><div><div class="tag">${icon('bolt')} Minigioco</div>
    <h1>${s.title}</h1>${stats(s)}</div>${art}</section>`
}

function roster(s: State) {
  return `<div class="roster ${s.players.length > 9 ? 'crowded' : ''}">${s.players
    .map(
      (p) =>
        `<div class="person ${p.online ? '' : 'absent'}">${avatar(p.avatar)}<span>${esc(p.name)}${p.id === s.me ? ' (tu)' : ''}${p.id === s.hostId ? ' · Host' : ''}${p.online ? '' : ' · offline'}</span></div>`,
    )
    .join('')}</div>`
}

function roundPlan(s: State) {
  return `<details class="round-plan"><summary>${s.roundTitles.length} round in programma</summary>
    <ol>${s.roundTitles.map((title) => `<li>${esc(title)}</li>`).join('')}</ol></details>`
}

function lobbyStatus(s: State) {
  if (s.active < s.min) return `Minimo <strong>${s.min} giocatori</strong> per iniziare.`
  if (s.isHost) return 'Tutti i round sono pronti.'
  const host = s.players.find((player) => player.id === s.hostId)
  return host?.online
    ? `In attesa che ${esc(host.name)} avvii la partita.`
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
      <div class="wifi">${icon('wifi')} ${s.cloud ? 'Apri l’invito su qualsiasi connessione Internet' : url.hostname === '127.0.0.1' ? 'In attesa di una rete locale' : 'Collegati alla rete del Mac'}</div>
      <button class="copy" ${canInvite ? '' : 'disabled hidden'} data-action="copy" title="Copia indirizzo">${url.host}${url.pathname === '/' ? '' : url.pathname}${icon('copy')}</button>
      ${s.cloud ? '' : `<button class="network-link" data-action="network">Rete del Mac ${icon('arrow')}</button>`}
    </section>
    ${banner(s)}
    <section class="players panel">
      <div class="row"><h2>${icon('people')} Giocatori</h2><b class="count">${s.active} <em>/ ${s.max}</em></b></div>
      ${s.players.length ? roster(s) : `<div class="empty"><div>${[0, 1, 2, 3].map((i) => avatar(i, true)).join('')}</div>In attesa dei giocatori…</div>`}
      <div class="bottom"><span>${lobbyStatus(s)}</span>${roundPlan(s)}</div>
      ${s.players.length === 0 ? `<div class="note"><p>Vuoi provare i giochi da solo?</p><button class="secondary" data-action="test_start" data-value="sputtanamento">Apri modalità test</button></div>` : ''}
    </section>
  </div>`
}

export function networkSetup() {
  return `<div class="row"><h2>Rete del Mac</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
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

export function settings(s: State) {
  return `<div class="row"><h2>Impostazioni</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <h3>${s.title}</h3>
    <p>Giocatori <b>${s.min} – ${s.max}</b></p>
    <p>Domande <b>${s.rules.questionsCount}</b></p>
    <p>Tempo per domanda <b>${s.rules.answerTimeSec} s</b></p>
    <p>Tempo per rientrare <b>${s.timers.reconnectGraceSec} s</b></p>
    <p>Risposta corretta <b>${signed(s.rules.quizCorrectPoints)}</b></p>
    <p>Bonus velocità <b>${signed(s.scoring.speedBonusPoints)}</b></p>
    <p>Voto per un eletto <b>${signed(s.rules.pollMajorityMatchPoints)}</b></p>
    <p>Nessuna risposta <b>${signed(s.scoring.afkPenaltyPoints)}</b></p>
    <small>${s.cloud ? 'Il ripristino è disponibile nella lobby vuota.' : 'Il ripristino sovrascrive config.json con i valori iniziali ed è disponibile nella lobby vuota.'}</small>
    <button class="secondary" data-action="reset" ${s.phase !== 'LOBBY' || s.players.length ? 'disabled' : ''}>Ripristina impostazioni</button>`
}

export function roundTimers(game: GameSettings, index: number, durations?: RoundSettings['seconds']) {
  return game.timers.map(({ key, label, seconds }) => `<label class="time-field">${esc(label)}
    <span><input type="number" name="time-${index}-${key}" value="${durations?.[key] ?? seconds}" min="0" step="any" required> s</span>
  </label>`).join('')
}

export function roundFields(catalog: GameSettings[], round: RoundSettings, index: number) {
  const game = catalog.find(({ id }) => id === round.game)!
  return `<fieldset class="round-settings" data-round="${index}">
    <legend>Round ${index + 1}</legend>
    <label for="round-game-${index}">Minigioco</label>
    <select name="game" id="round-game-${index}">${catalog.map(({ id, title }) =>
      `<option value="${id}" ${id === game.id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select>
    <details><summary>Tempi delle fasi</summary><div class="round-timers">${roundTimers(game, index, round.seconds)}</div></details>
  </fieldset>`
}

export function matchSettings(s: State, reset = false) {
  const { current, defaults, catalog, maxRounds } = s.lobbySettings!
  const { rounds, revealSec } = reset ? defaults : current
  return `<div class="row"><h2>Impostazioni partita</h2><button data-action="close" title="Chiudi">${icon('close')}</button></div>
    <form id="match-settings-form">
      <div class="match-settings-top">
        <label for="round-count">Numero di round</label>
        <select id="round-count">${Array.from({ length: maxRounds }, (_, i) =>
          `<option ${i + 1 === rounds.length ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
        <label for="reveal-sec">Risultati e classifiche (s)</label>
        <input id="reveal-sec" name="revealSec" type="number" value="${revealSec}" min="0" step="any" required>
      </div>
      <div id="round-settings-list">${rounds.map((round, index) => roundFields(catalog, round, index)).join('')}</div>
      <p class="match-settings-error" role="alert"></p>
      <div class="match-settings-actions">
        <button type="button" class="secondary" data-action="match-defaults">Usa i valori iniziali</button>
        <button class="primary">Salva impostazioni</button>
      </div>
    </form>`
}

export function join(s: State) {
  const open = s.phase === 'LOBBY' && s.players.length < s.max
  return `<div class="join">${banner(s)}
    ${
      open
        ? `<form class="panel"><h2>Entra in partita</h2>
      <label for="name">Come ti chiami?</label>
      <input id="name" name="name" maxlength="16" required autocomplete="nickname" placeholder="Il tuo nome">
      <button class="primary">Entra nella lobby ${icon('arrow')}</button></form>`
        : `<div class="panel"><h2>${s.phase === 'LOBBY' ? 'Stanza piena' : 'Partita in corso'}</h2><p>Aspetta che si liberi un posto nella lobby.</p></div>`
    }
  </div>`
}

function reactions(s: State) {
  if (!s.reactions.length || s.question?.canAnswer) return ''
  return `<div class="reactions">${s.reactions
    .map(
      (key) =>
        `<button data-action="react" data-value="${key}" aria-label="${key.replaceAll('_', ' ')}">${emoji[key]}</button>`,
    )
    .join('')}</div>`
}
const timer = '<span class="timer">' + icon('clock') + ' <b id="seconds"></b></span>'
const playerTimer = `<span class="timer">${icon('clock')} <b><span id="seconds"></span> s</b></span>`

function playerQuestion(
  game: string,
  phase: string,
  heading: string,
  actions: string,
  {
    badge = '',
    caption = '',
    subtitle = '',
    media = '',
    instruction = '',
    restriction = '',
    status = '',
    bunny = false,
  } = {},
) {
  const rules = instruction
    ? `${icon('book')}<span><strong>Regole</strong><span>${esc(instruction)}</span></span>`
    : ''
  return `<section class="question game-screen${bunny ? ' bunny-turn' : ''}">
    <div class="game-header"><div class="row"><strong class="game-name">${esc(game)}</strong>${playerTimer}</div>
      ${phase ? `<div class="game-phase">${badge ? `<span class="game-badge">${esc(badge)}</span>` : ''}<span>${esc(phase)}</span></div>` : ''}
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

function question(s: State, host: boolean) {
  const q = s.question!
  const result = q.result
  const memeImage = q.image
    ? `<img class="meme-image" src="${esc(q.image)}" alt="Immagine per il meme">`
    : ''
  const render = (
    phase: string,
    actions: string,
    options: Parameters<typeof playerQuestion>[4] = {},
    hostContext = options.media ?? '',
  ) => host
    ? `<div class="question panel"><div class="row"><span class="tag">${phase}</span>${timer}</div><h1>${esc(q.prompt)}</h1>${hostContext}${actions}</div>`
    : playerQuestion(s.title, phase, q.prompt, actions, options)

  if (q.kind === 'guess_choose' || q.kind === 'guess_draw') {
    const phase = `Turno ${q.index} di ${q.count}`
    const tally = `<div class="note">${q.received} / ${q.expected} hanno indovinato</div>`
    if (q.kind === 'guess_choose') {
      const options = q.canAnswer ? `<div class="options">${q.options.map((o) =>
        `<button class="option" data-action="answer" data-value="${o.id}">${esc(o.label)}</button>`,
      ).join('')}</div>` : ''
      return render(phase, options, { subtitle: q.detail }, q.detail ? `<p>${esc(q.detail)}</p>` : '')
    }
    if (result) {
      const first = s.players.find((p) => p.id === result.winners[0])
      const points = s.me ? result.outcomes[s.me]?.delta : undefined
      return render(phase, `<div class="note">${first ? `${esc(first.name)} ha indovinato per primo.` : 'Nessuno ha indovinato.'}${points === undefined ? '' : ` · ${signed(points)} punti`}</div>`, {
        caption: 'La parola era',
        media: q.drawing ? renderDrawing(q.drawing) : '',
      })
    }
    if (host) return render(phase, tally, {}, `<p>${esc(q.detail ?? '')}</p>${liveDrawing()}`)
    if (q.guessArtist && q.canAnswer)
      return playerQuestion(s.title, phase, 'Disegna la parola', drawingEditor(q.prompt, true), {
        instruction: 'Il disegno appare in diretta sullo schermo comune. Niente lettere o numeri.',
      })
    const controls = q.canAnswer
      ? `<form id="guess-form"><label for="reply">Il tuo tentativo</label><input id="reply" name="reply" maxlength="80" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="primary">Prova</button></form>`
      : `<div class="note">${q.selected ? 'Hai indovinato! Aspetta gli altri.' : 'Aspetta il prossimo turno.'}</div>`
    return render(phase, controls, { subtitle: q.detail, instruction: q.canAnswer ? 'Guarda il disegno sullo schermo comune.' : '' })
  }
  if (q.kind === 'chain_write' || q.kind === 'chain_draw') {
    const phase = `Passaggio ${q.index} di ${q.count}`
    if (host) return render(phase, `<div class="note">${q.received} / ${q.expected} contributi ricevuti</div>`)
    const media = q.drawing ? renderDrawing(q.drawing) : ''
    if (!q.canAnswer) return render(phase, `<div class="note">${q.selected ? 'Contributo inviato.' : 'Aspetta il prossimo passaggio.'}</div>`, {}, '')
    if (q.kind === 'chain_draw') return playerQuestion(s.title, phase, 'Disegna la frase', drawingEditor(q.prompt))
    return render(phase, `<form id="chain-form"><label for="reply">${q.drawing ? 'La tua descrizione' : 'La tua frase'}</label><input id="reply" name="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia</button></form>`, { media })
  }
  if (q.kind === 'chain_show') {
    const entries = q.chainSteps!.map(({ author, kind, value }) =>
      `<li><strong>${kind === 'phrase' ? 'Frase iniziale' : kind === 'drawing' ? 'Disegno' : 'Descrizione'}</strong><small>${esc(author)}</small>${kind === 'drawing' ? renderDrawing(value) : `<p>${esc(value)}</p>`}</li>`,
    ).join('')
    return render(`Catena ${q.index} di ${q.count}`, `<ol class="chain-entries">${entries}</ol>`)
  }
  if (q.kind === 'chain_vote') {
    const options = q.options.map((o) => {
      const self = q.ownOption === o.id
      const winner = result?.winners.includes(o.id)
      const tag = host ? 'div' : 'button'
      const action = host ? '' : `data-action="answer" data-value="${esc(o.id)}" ${self || !q.canAnswer ? 'disabled' : ''}`
      return `<${tag} class="option ${winner ? 'winner' : ''} ${q.selected === o.id ? 'selected' : ''}" ${action}><span>${esc(o.label)}${self ? ' (la tua)' : ''}</span>${result ? `<small>${result.totals[o.id]} voti</small>` : ''}</${tag}>`
    }).join('')
    const winners = s.players.filter((p) => result?.winners.includes(p.id))
    const points = s.me && result?.outcomes[s.me]
    const status = result
      ? winners.length ? `Vince: ${winners.map((p) => esc(p.name)).join(', ')}${points ? ` · ${signed(points.delta)} punti` : ''}` : 'Nessun voto ricevuto.'
      : host ? `${q.received} / ${q.expected} voti ricevuti`
      : q.selected ? 'Voto inviato.' : 'Scegli una catena diversa dalla tua.'
    return render('Voto', `<div class="options ${q.options.length > 8 ? 'many' : ''}">${options}</div><div class="note">${status}</div>`)
  }
  if (q.kind === 'bunny') {
    const personal = s.me && q.result?.outcomes[s.me]
    const outcome = personal ? `<div class="note">${signed(personal.delta)} punti</div>` : ''
    const bunny = q.bunny
    if (host)
      return render(`Prova ${q.index} / ${q.count}`, outcome, {}, `<p>${esc(q.detail ?? '')}</p><p>Parole indovinate nel turno: <strong>${q.received}</strong></p>`)
    const [card, ...artist] = bunny?.song ? (bunny.card ?? '').split(' — ') : [bunny?.card]
    const canPlayCard = !bunny || !!card
    const controls = q.canAnswer
      ? `<div class="bunny-actions">
        <button class="secondary" data-action="answer" data-value="pass" ${canPlayCard ? '' : 'disabled'}>${icon('skip')} Passa</button>
        <button class="primary" data-action="answer" data-value="correct" ${canPlayCard ? '' : 'disabled'}>${icon('check')} Indovinata</button>
        <button class="bunny-undo" data-action="answer" data-value="undo" ${!bunny || bunny.canUndo ? '' : 'disabled'}>${icon('undo')} Annulla ultima</button>
      </div>` : ''
    if (!bunny) return render(`Prova ${q.index} di ${q.count}`, controls + outcome, { subtitle: q.detail })

    const title = q.canAnswer
      ? card || 'Mazzo esaurito'
      : bunny.stage === 'prepare' ? 'Preparazione' : bunny.stage === 'result' ? 'Turno concluso' : 'In gioco'
    const status = `<div class="game-tally">${q.received} ${q.received === 1 ? 'indovinata' : 'indovinate'}</div>`
    const subtitle = q.canAnswer
      ? artist.join(' — ')
      : bunny.suggester && bunny.stage !== 'result' ? `Suggerisce ${bunny.suggester}` : ''
    const teams = q.canAnswer
      ? ''
      : `<div class="note">${esc(bunny.stage === 'result' ? q.detail ?? '' : bunny.overview)}</div>`
    return playerQuestion(s.title, `Prova ${q.index} di ${q.count} · Squadra ${bunny.team}`, title, controls + teams + outcome, {
      badge: bunny.category,
      caption: q.canAnswer && card ? 'Carta da indovinare' : '',
      subtitle,
      instruction: bunny.stage === 'result' ? '' : bunny.instruction,
      restriction: bunny.stage === 'result' ? '' : bunny.restriction,
      status,
      bunny: q.canAnswer,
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
    return render(host ? 'Finale · puntate' : 'Puntate', controls, {
      subtitle: `Finalisti · ${q.options.map((o) => o.label).join(', ')}`,
      instruction,
      restriction: q.finalRole === 'finalist' ? secrecy : `I sabotaggi sullo stesso finalista non si sommano. ${secrecy}`,
    }, `<p>${esc(q.detail ?? '')}</p><p>Una puntata indovina se il finalista risponde correttamente. I sabotaggi sullo stesso finalista non si sommano.</p>`)
  }
  if (q.kind === 'infame') {
    const special = q.secretRole === 'Guardone' || q.secretRole === 'Scambiaruoli'
    const controls =
      !host && q.canAnswer
        ? special
          ? `<form id="infame-form"><label for="infame-target">Scegli ${q.secretRole === 'Scambiaruoli' ? 'due persone' : 'una persona'}</label><select id="infame-target" name="target" required>${q.options.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')}</select>${q.secretRole === 'Scambiaruoli' ? `<select name="target2" required>${q.options.map((o) => `<option value="${o.id}">${esc(o.label)}</option>`).join('')}</select>` : ''}<button class="primary">Conferma</button></form>`
          : q.prompt.startsWith('Notte')
            ? `<button class="primary" data-action="answer" data-value="ready">Ho capito</button>`
            : `<div class="options">${q.options.map((o) => `<button class="option" data-action="answer" data-value="${o.id}">${esc(o.label)}</button>`).join('')}</div>`
        : ''
    const personal = s.me && q.result?.outcomes[s.me]
    const outcome = personal ? `<div class="note">${signed(personal.delta)} punti${personal.afk ? ' · AFK' : ''}</div>` : ''
    const count = host && q.expected ? `<div class="note">${q.received} / ${q.expected} voti ricevuti</div>` : ''
    if (!host && q.secretRole)
      return playerQuestion(s.title, 'Notte', q.secretRole, controls, {
        caption: 'Il tuo ruolo segreto',
        subtitle: q.roleInfo,
        instruction: q.roleRule,
      })
    return render(host ? 'L’Infame tra Noi' : '', controls + outcome + count, {
      instruction: result ? '' : q.detail,
      status: result && q.detail ? `<div class="note">${esc(q.detail)}</div>` : '',
    }, q.detail ? `<p>${esc(q.detail)}</p>` : '')
  }
  if (q.kind === 'meme_write') {
    const cards = s.memeRules.mode === 'cards'
    const controls = !host && q.canAnswer
      ? cards
        ? `<div class="options">${q.options.map((o) => `<button class="option" data-action="answer" data-value="${o.id}">${esc(o.label)}</button>`).join('')}</div>`
        : `<form id="meme-form"><label for="reply">La tua didascalia</label><input id="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia didascalia</button></form>`
      : `<div class="note">${host ? `${q.received} / ${q.expected} didascalie ricevute` : q.selected ? 'Didascalia inviata!' : 'In attesa degli altri.'}</div>`
    return host ? render('Fabbrica del meme', controls, { media: memeImage })
      : playerQuestion(s.title, 'Didascalia', memeImage ? 'La tua immagine' : 'Didascalie', controls, {
        media: memeImage,
        instruction: q.canAnswer ? cards ? 'Scegli una didascalia per questa immagine.' : q.prompt : '',
      })
  }
  if (q.kind === 'title_write') {
    const media = q.drawing ? renderDrawing(q.drawing) : ''
    const controls = !host && q.canAnswer
      ? `<form id="title-form"><label for="reply">Il tuo titolo</label><input id="reply" maxlength="180" required autocomplete="off"><button class="primary">Invia titolo</button></form>`
      : `<div class="note">${host ? `${q.received} / ${q.expected} titoli ricevuti` : q.selected ? 'Titolo inviato!' : 'In attesa degli altri.'}</div>`
    return host ? render('Titolo falso', controls, { media })
      : playerQuestion(s.title, 'Titolo falso', 'Il disegno', controls, { media, instruction: q.canAnswer ? q.prompt : '' })
  }
  if (q.kind === 'draw')
    return render('Disegno', !host && q.canAnswer
      ? drawingEditor(q.prompt)
      : `<div class="note">${host ? `${q.received} / ${q.expected} disegni ricevuti` : q.selected ? 'Disegno inviato! Aspetta gli altri.' : 'In attesa della prossima fase.'}</div>`, {
      caption: q.canAnswer ? 'Frase da disegnare' : '',
      instruction: q.canAnswer ? 'Disegna la frase nella tela qui sotto.' : '',
    })
  if (q.kind === 'write')
    return render(`Scrittura · ${q.index} / ${q.count}`, !host && q.canAnswer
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
      const selected = q.selected === o.id
      const self = duel ? q.ownOption === o.id : s.me === o.id && q.noSelf
      const count = result?.totals[o.id]
      const tag = host ? 'div' : 'button'
      const attrs = host
        ? ''
        : `data-action="answer" data-value="${o.id}" ${!q.canAnswer || self ? 'disabled' : ''}`
      return `<${tag} class="option ${winner ? 'winner' : ''} ${selected ? 'selected' : ''} ${self ? 'self' : ''}" ${attrs}>
      ${quiz || duel || prefer ? `<b>${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]}</b>` : avatar(s.players.find((p) => p.id === o.id)!.avatar)}
      <span>${art ? renderDrawing(q.drawings![o.id]) : ''}${esc(o.label)}${result && q.authors?.[o.id] ? ` · ${esc(q.authors[o.id])}` : self ? ' (tu)' : ''}</span>${winner || (selected && !result) ? icon('check') : ''}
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
  else if (q.selected) note = 'Risposta inviata! Aspetta gli altri.'
  else if (!q.canAnswer) note = 'Rientrerai alla prossima domanda.'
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
  const wager = prefer && !host && q.canAnswer && q.allIn
    ? `<label class="game-wager"><input id="prefer-allin" type="checkbox"> ALL-IN · vincita ×${s.preferRules.allInMultiplier}, rischi il premio base</label>` : ''
  const showNote = host || (q.kind !== 'prefer_speech' && !q.canAnswer) || result
  const instruction = q.canAnswer ? prefer ? detail : q.kind === 'final_quiz' ? `${note}. ${detail}`.trim() : note : ''
  const status = !host && q.kind === 'prefer_speech' && detail ? `<div class="note">${esc(detail)}</div>` : ''
  return render(
    `${prefer ? (host ? 'Preferiresti' : q.kind === 'prefer_speech' ? 'Arringa' : 'Dilemma') : quiz ? 'Quiz' : duel ? host ? 'Sfida' : 'Votazione' : 'Sondaggio'} · ${q.index} / ${q.count}`,
    `${wager}<div class="options ${quiz ? 'quiz' : 'poll'} ${q.options.length > 8 ? 'many' : ''}">${options}</div>
    ${showNote ? `<div class="note">${note}</div>` : ''}`,
    { media, instruction, status },
    `${detail ? `<p>${esc(detail)}</p>` : ''}${media}`,
  )
}

function scoreboard(s: State, sharedScreen: boolean) {
  const final = s.phase === 'GAME_OVER'
  const sorted = [...s.players].sort((a, b) => b.points - a.points)
  const rank = (p: Player) => sorted.findIndex((m) => m.points === p.points) + 1
  const top = sorted.filter((p) => rank(p) <= 3)
  return `<section class="scores panel">
    <div class="row"><h2>${icon('crown')} ${final ? 'Podio finale' : 'Classifica del round'}</h2>${final ? '' : timer}</div>
    ${final ? `<div class="podium">${top.map((p) => `<div class="place rank${rank(p)}">${avatar(p.avatar)}<span>${rank(p)}° ${esc(p.name)}</span><b>${p.points} pt</b></div>`).join('')}</div>` : ''}
    <div class="ranking">${sorted
      .map(
        (p) => `<div class="score ${p.id === s.me ? 'mine' : ''}">
      <b>${rank(p)}°</b> ${avatar(p.avatar)}<div>${esc(p.name)}<small>${p.titles.join(' · ')}</small></div>
      <strong>${p.points}</strong></div>`,
      )
      .join('')}</div>
    ${final && (s.isHost || (sharedScreen && !s.hostId)) ? `<button class="primary" data-action="replay">Torna in lobby ${icon('arrow')}</button>` : ''}
  </section>`
}

function drawingIntro(s: State) {
  if (s.title === 'Indovina la parola') {
    const rules = s.drawingGuessRules
    return `<p>A turno, scegli una parola e disegnala sul telefono senza lettere né numeri. Il gruppo vede il disegno in diretta e ha ${rules.guessTimeSec} secondi per indovinare.</p><p>Il primo a indovinare guadagna ${rules.firstGuessPoints} punti, gli altri ${rules.guessPoints}. Chi disegna guadagna ${rules.artistPoints} punti se qualcuno indovina.</p>`
  }
  if (s.title === 'Catena di disegni') {
    const rules = s.drawingChainRules
    return `<p>Scrivi una frase, poi disegna o descrivi ciò che ricevi. Ogni catena ha ${s.active >= 5 ? 'due disegni e due descrizioni' : 'un disegno e una descrizione'} dopo la frase iniziale.</p><p>Alla fine vedrete tutte le catene e voterete la più divertente. Chi ha scritto la frase iniziale della catena vincente guadagna ${rules.winPoints} punti, divisi in caso di parità.</p>`
  }
}

export function page(s: State, host: boolean) {
  if (host && s.phase === 'LOBBY') return lobby(s)
  if (!host && !s.me) return join(s)
  const me = s.players.find((p) => p.id === s.me)
  let content = ''
  if (s.phase === 'LOBBY') {
    content = `<section class="panel waiting">${avatar(me!.avatar)}<h2>Ci sei, ${esc(me!.name)}!</h2>
      ${s.isHost ? '<p>Sei l’host della partita.</p>' : ''}
      <div class="row">Giocatori <b>${s.active} / ${s.max}</b></div>
      ${roster(s)}
      <div class="match-lobby">${roundPlan(s)}<p>${lobbyStatus(s)}</p>
      ${s.isHost ? `<button class="secondary" data-action="match-settings">Impostazioni partita</button>
        <button class="primary" data-action="start" ${s.active < s.min ? 'disabled' : ''}>Inizia partita ${icon('arrow')}</button>` : ''}</div>
      ${s.allowPhotos ? `<label class="photo-upload">Aggiungi una foto per i meme <input id="photo" type="file" accept="image/*"></label><small>${s.photoCount} / 16 foto caricate</small>` : ''}<button class="text" data-action="leave">Esci dalla lobby</button></section>`
  } else if (s.phase === 'ROUND_INTRO') {
    content = `<section class="intro">${banner(s)}<div class="panel">
      <div class="row"><h2>Come si gioca</h2><span>Round ${s.roundNumber} / ${s.roundTitles.length}</span></div>
      ${drawingIntro(s) ?? (s.title === 'Bunny Hops' ? `<p>Due squadre, tre prove: mimo, descrizione e canzoni. Un suggeritore diverso per prova fa indovinare la squadra. Le parole possono essere volgari.</p><p>Ogni prova: 3 punti squadra alla vincitrice, 1 ciascuna in caso di parità con risposte. Premi individuali: ${s.bunnyRules.winPoints} vittoria, ${s.bunnyRules.losePoints} sconfitta con almeno una risposta, ${s.bunnyRules.tiePoints} parità con risposte.</p><p>Niente lettere o indizi sulla forma delle parole. Mimo: solo gesti, senza suoni o oggetti. Descrizione: niente soluzione, parti o derivati, gesti e suoni. Canzoni: canticchia senza parole, gesti o registrazioni. Si può passare; il gruppo può annullare l'ultima risposta contestata.</p>` : s.title === 'La Ghigliottina' ? `<p>I finalisti puntano e rispondono a un quiz. Gli altri puntano su un finalista e ne sabotano uno.</p><p>Risposta corretta: ${s.finaleRules.correctPoints * s.finaleRules.pointMultiplier} punti, dimezzati se sabotati, più la puntata. Una risposta errata fa perdere la puntata.</p>` : s.title === 'L’Infame tra Noi' ? `<p>Scopri il tuo ruolo segreto, discutete e votate chi giustiziare.</p><p>Vittoria: innocenti ${s.infameRules.innocentWinPoints} punti, infami ${s.infameRules.infameWinPoints}, scemo ${s.infameRules.scemoWinPoints}.</p>` : s.title === 'Preferiresti' ? `<p>Scegli tra due opzioni. Nella Cavia prova a indovinare la sua scelta; se il gruppo si spacca, si passa alle arringhe.</p><p>Maggioranza: ${s.preferRules.majorityPoints} punti; minoranza coraggiosa: ${s.preferRules.braveMinorityPoints}; scelta della Cavia indovinata: ${s.preferRules.caviaGuesserPoints}. Le arringhe assegnano ${s.preferRules.debateWinnerPoints} punti al difensore vincente e ${s.preferRules.debateWinningSidePoints} alla sua squadra.</p>` : s.title === 'Fabbrica del meme' ? `<p>Scrivi una didascalia per l’immagine, poi vota il meme migliore.</p><p>Primo posto: ${s.memeRules.winGroupPoints} punti; secondo posto: ${s.memeRules.secondPlacePoints}, divisi in caso di parità.</p>` : s.title === 'Galleria degli orrori' ? (s.galleryRules.variant === 'duels' ? `<p>Disegna la frase segreta sul telefono. Poi vota il disegno migliore.</p><p>Vittoria: ${s.galleryRules.winDuelPoints} punti, divisi in caso di parità.</p>` : `<p>Disegna, inventa titoli e cerca di riconoscere quello vero.</p><p>Titolo vero indovinato: ${s.galleryRules.guessRealTitlePoints} punti; ogni giocatore ingannato: ${s.galleryRules.trickVoterPoints}.</p>`) : s.title === 'Botta e risposta' ? `<p>Scrivi una risposta alla frase sul tuo telefono. Poi vota la risposta migliore.</p><p>Vittoria: ${s.duelRules.winDuelPoints} punti. Il tasto panico suggerisce una risposta con moltiplicatore ×${s.duelRules.panicCardPointMultiplier}.</p>` : `<p>Nei quiz scegli la risposta giusta: ${s.rules.quizCorrectPoints} punti, più ${s.scoring.speedBonusPoints} al più veloce. Nei sondaggi vota chi pensi che sceglierà il gruppo: ${s.rules.pollMajorityMatchPoints} punti se indovini.</p>`)}
      <p><strong>${s.readyCount} / ${s.active} pronti</strong></p>
      ${host ? '<p>La partita inizia quando tutti sono pronti.</p>' : s.ready ? '<p>Sei pronto! Aspetta gli altri giocatori.</p>' : '<button class="primary" data-action="ready">Sono pronto</button>'}</div></section>`
  } else if (s.question) content = question(s, host)
  else content = scoreboard(s, host)
  const identity =
    me && s.phase !== 'LOBBY'
      ? `<div class="identity">${avatar(me.avatar)} ${esc(me.name)} <b>${me.points} pt</b></div>`
      : ''
  if (!host && s.question && s.phase !== 'ROUND_INTRO')
    return content + identity + reactions(s)
  return identity + content + (host ? '' : reactions(s))
}
