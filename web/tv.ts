import { icon } from './icons.ts'

// The Presentation API isn't exposed by all browsers or included in lib.dom.
interface Connection extends EventTarget {
  state: string
  terminate(): void
}
interface Request extends EventTarget {
  start(): Promise<Connection>
}
const browser = window as Window & { PresentationRequest?: new (url: string) => Request }
const { presentation } = navigator as Navigator & { presentation?: { defaultRequest: Request | null } }

export function tvControls(dialog: HTMLDialogElement, roomQuery: string, host: boolean) {
  let request: Request | undefined
  let connection: Connection | undefined
  const url = '/tv' + roomQuery
  const status = (message: string) => {
    const target = dialog.querySelector('[data-tv-status]')
    if (target) target.textContent = message
  }
  function refresh() {
    const button = dialog.querySelector<HTMLButtonElement>('[data-action=present]')
    if (button) {
      button.disabled = false
      button.textContent = connection ? 'Interrompi trasmissione' : 'Scegli schermo'
    }
    document.querySelector('[data-action=tv]')?.setAttribute('aria-pressed', String(!!connection))
  }
  function track(next: Connection) {
    if (next === connection) return
    connection = next
    refresh()
    const disconnected = () => {
      if (connection !== next) return
      connection = undefined
      refresh()
      status('Trasmissione terminata.')
    }
    next.addEventListener('close', disconnected)
    next.addEventListener('terminate', disconnected)
    next.addEventListener('connect', () => {
      if (next === connection) status('Schermo collegato.')
    })
    status(next.state === 'connected' ? 'Schermo collegato.' : 'Collegamento in corso…')
  }

  if (browser.PresentationRequest && presentation) {
    try {
      const receiver = new browser.PresentationRequest(new URL(url, location.href).href)
      receiver.addEventListener('connectionavailable', (event) => {
        track((event as Event & { connection: Connection }).connection)
      })
      // Use the public board even when the user chooses Cast in the browser menu.
      presentation.defaultRequest = receiver
      request = receiver
    } catch {
      // Some embedded browsers expose the API but disallow presentations.
    }
  }

  async function present(button: HTMLButtonElement) {
    if (!request) return
    if (connection) {
      connection.terminate()
      return
    }
    button.disabled = true
    status('Seleziona la TV nel browser.')
    try {
      track(await request.start())
    } catch (error) {
      status(
        error instanceof DOMException && error.name === 'NotFoundError'
          ? 'Nessuno schermo trovato. Prova il browser della TV.'
          : 'Trasmissione non avviata. Puoi riprovare o usare le alternative qui sotto.',
      )
    } finally {
      refresh()
    }
  }

  async function code(button: HTMLButtonElement) {
    const output = dialog.querySelector('output')!
    button.disabled = true
    output.textContent = 'Generazione in corso…'
    try {
      const response = await fetch('/tv/code' + roomQuery, { method: 'POST' })
      if (!response.ok) throw new Error()
      const pin = await response.text()
      output.textContent = pin.slice(0, 5) + ' ' + pin.slice(5)
      button.textContent = 'Genera un altro codice'
    } catch {
      output.textContent = 'Codice non disponibile. Riprova dallo schermo comune.'
    } finally {
      button.disabled = false
    }
  }

  function updateAddress(joinUrl?: string) {
    const address = dialog.querySelector('[data-tv-address]')
    if (!address) return
    const base = roomQuery || !joinUrl ? location.href : joinUrl
    const tv = new URL('/tv', base)
    address.textContent =
      !roomQuery && ['127.0.0.1', 'localhost'].includes(tv.hostname)
        ? 'Collega il Mac alla rete della TV e controlla Rete del Mac.'
        : tv.href
  }

  function open(joinUrl?: string) {
    dialog.className = 'screen-help tv-help'
    dialog.innerHTML = `<div class="row"><h2 id="dialog-title">${icon('tv')} Trasmetti alla TV</h2>
      <button data-action="close" title="Chiudi">${icon('close')}</button></div>
      <p>La TV mostra lo schermo comune. Ogni giocatore usa il proprio telefono.</p>
      ${request ? '<button class="primary" data-action="present"></button><p role="status" data-tv-status></p>' : ''}
      ${
        host
          ? `<details ${request ? '' : 'open'}><summary>Trasmetti da Chrome</summary>
        <p>Collega il computer e la TV con Google Cast allo stesso Wi-Fi. In Chrome scegli ⋮ → Trasmetti, salva e condividi → Trasmetti → Sorgenti → Trasmetti scheda. Seleziona la TV e chiudi questa finestra.</p>
        <p>Se la TV non compare, su Mac controlla Impostazioni di Sistema → Privacy e sicurezza → Rete locale → Google Chrome.</p>
        </details>`
          : '<p>Per duplicare la scheda, usa il computer con la lobby aperta. Sul telefono potrebbero comparire risposte segrete.</p>'
      }
      <h3>Dal browser della TV</h3>
      ${
        roomQuery && !host
          ? '<p>Premi TV sullo schermo comune e genera un codice da inserire sulla TV.</p>'
          : `<p>${roomQuery ? 'Apri questo indirizzo e inserisci il codice monouso entro 5 minuti.' : 'Con la TV sullo stesso Wi-Fi del Mac, apri questo indirizzo.'}</p>
        <strong data-tv-address></strong>
        ${roomQuery ? '<output aria-live="polite"></output><button class="secondary" data-action="tv-code">Genera codice TV</button>' : ''}`
      }
      ${host ? '<details><summary>AirPlay o cavo HDMI</summary><p>Su Mac apri Centro di Controllo → Duplica schermo e scegli una TV AirPlay sulla stessa rete. Puoi anche collegare il computer alla TV con un cavo HDMI.</p></details>' : ''}`
    updateAddress(joinUrl)
    refresh()
    if (connection) status('Trasmissione attiva.')
    dialog.showModal()
  }
  return { open, present, code, updateAddress, refresh }
}
