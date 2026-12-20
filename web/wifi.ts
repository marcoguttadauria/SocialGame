import QRCode from 'qrcode'
import type { State } from './views.ts'
import type { MacAction } from '../src/macos.ts'

function showMacSetup(dialog: HTMLDialogElement, s: State) {
  const status = dialog.querySelector<HTMLElement>('#mac-status')!
  const actions = dialog.querySelector<HTMLElement>('#mac-actions')!
  actions.replaceChildren()
  function button(action: MacAction, title: string, style = 'secondary') {
    const element = document.createElement('button')
    element.className = style
    element.dataset.action = 'mac'
    element.dataset.value = action
    element.textContent = title
    actions.append(element)
  }
  const mac = s.mac
  if (s.configuring || !mac) {
    status.textContent = s.configuring
      ? 'Operazione in corso. Controlla se macOS richiede la tua autorizzazione.'
      : 'Controllo della rete…'
    return
  }
  const { profile, hotspot, message } = mac
  const address = s.networks.find((n) => n.name === hotspot)?.ip
  if (address || mac.sharingOurs) {
    status.textContent = address
      ? 'Hotspot Wi-Fi rilevato su ' + address + '. Controlla che il telefono veda la rete.'
      : 'Condivisione Internet di ZeroChiacchiere attiva.'
    if (mac.sharingOurs && profile === 'ready') button('stop', 'Disattiva rete', 'primary')
    button('settings', 'Apri Condivisione')
  } else if (profile === 'missing' || profile === 'disabled') {
    status.textContent =
      'Anche senza router o cavo, puoi preparare una rete virtuale sul Mac. Autorizza la modifica in macOS, poi attiva la condivisione via Wi-Fi.'
    button(
      'prepare',
      profile === 'disabled' ? 'Riattiva SocialGame LAN' : 'Crea rete offline',
      'primary',
    )
    button('settings', 'Usa una connessione esistente', 'text')
  } else if (profile === 'ready' || profile === 'existing') {
    status.textContent =
      'SocialGame LAN è configurata. In Condivisione Internet scegli SocialGame LAN → Wi-Fi e attiva la condivisione. In attesa dell’hotspot…'
    button('settings', 'Apri Condivisione', 'primary')
    if (profile === 'ready') button('remove', 'Rimuovi rete virtuale', 'text')
  } else {
    status.textContent =
      profile === 'conflict'
        ? 'Rilevata una configurazione di rete in conflitto. Le impostazioni esistenti sono state conservate.'
        : 'Configurazione automatica non disponibile. Puoi usare una rete locale esistente.'
    if (profile === 'conflict') button('settings', 'Apri Condivisione')
  }
  if (message) {
    const note = document.createElement('strong')
    note.textContent = message
    status.prepend(note)
  }
  button('inspect', 'Verifica rete', 'text')
}

export function syncNetwork(dialog: HTMLDialogElement, s: State) {
  const select = dialog.querySelector<HTMLSelectElement>('#network-ip')!
  const url = new URL(s.joinUrl)
  showMacSetup(dialog, s)
  select.replaceChildren(
    new Option(
      'Automatico · ' +
        (s.selected ? s.networks[0]?.ip : s.networks.length ? url.hostname : 'In attesa della rete'),
      '',
    ),
  )
  for (const n of s.networks) select.add(new Option(n.name + ' · ' + n.ip, n.ip))
  select.value = s.selected ?? ''
  const qr = dialog.querySelector('img')!
  qr.hidden = !s.networks.length
  const path = '/qr.svg?ip=' + url.hostname
  if (qr.getAttribute('src') !== path) qr.src = path
  dialog.querySelector('#game-address')!.textContent = qr.hidden ? 'In attesa della rete' : url.host
}

// Il contenuto Wi-Fi resta nel browser dell'host. Nessuna richiesta HTTP né WebSocket.
export async function showCodes(dialog: HTMLDialogElement) {
  const form = dialog.querySelector<HTMLFormElement>('#wifi-form')!
  const ssid = form.querySelector<HTMLInputElement>('#ssid')!.value
  const key = form.querySelector<HTMLInputElement>('#wifi-key')!
  const escape = (text: string) => text.replace(/([\\;,:"])/g, '\\$1')
  const payload = 'WIFI:T:WPA;S:' + escape(ssid) + ';P:' + escape(key.value) + ';;'
  const canvas = dialog.querySelector('canvas')!
  await QRCode.toCanvas(canvas, payload, { width: 640, margin: 4 })
  key.value = ''
  canvas.removeAttribute('style')
  dialog.querySelector('#wifi-name')!.textContent = ssid
  form.hidden = true
  dialog.querySelector<HTMLElement>('#codes')!.hidden = false
  dialog.classList.add('show-codes')
}
