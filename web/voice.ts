import { validVoice, voiceRate, voiceSeconds } from '../src/player-media.ts'
import { icon } from './icons.ts'

const limit = 3

// Decode on the sender so a phone and the TV do not need to support the same recording codec.
async function encodeVoice(blob: Blob) {
  if (!blob.size || blob.size > 5 * 1024 * 1024) throw new Error()
  const context = new OfflineAudioContext(1, 1, voiceRate)
  const buffer = await context.decodeAudioData(await blob.arrayBuffer())
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
  const length = Math.min(buffer.length, voiceRate * voiceSeconds)
  let bytes = ''
  for (let i = 0; i < length; i++) {
    let value = 0
    for (const channel of channels) value += channel[i]
    bytes += String.fromCharCode(
      Math.round(128 + 127 * Math.max(-1, Math.min(1, value / channels.length))),
    )
  }
  const samples = btoa(bytes)
  if (!validVoice(samples)) throw new Error()
  return samples
}

export function voiceBuffer(context: AudioContext, samples: string) {
  const bytes = atob(samples)
  const buffer = context.createBuffer(1, bytes.length, voiceRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < bytes.length; i++) data[i] = (bytes.charCodeAt(i) - 128) / 128
  return buffer
}

const duration = (samples: string) =>
  (atob(samples).length / voiceRate).toFixed(1).replace('.', ',') + ' s'

export function voiceLibrary(dialog: HTMLDialogElement, send: (samples: string) => void) {
  let key = ''
  let clips: string[] = []
  function sync(id?: string) {
    const next = id ? 'socialgame.voices.' + id : ''
    if (key === next) return
    clips = []
    const old = key
    key = next
    try {
      if (old) sessionStorage.removeItem(old)
      const saved = key && JSON.parse(sessionStorage.getItem(key) ?? '[]')
      if (Array.isArray(saved)) clips = saved.filter(validVoice).slice(0, limit)
    } catch {
      /* Private browsing may restrict storage. */
    }
  }

  function shortcuts() {
    const row = document.querySelector('.voice-shortcuts')
    if (!row) return
    row.innerHTML = clips
      .map(
        (_, i) =>
          `<button data-action="send-voice" data-value="${i}" aria-label="Invia vocale ${i + 1}">${icon('mic')} Invia ${i + 1}</button>`,
      )
      .join('')
  }

  function open() {
    const canRecord = !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder
    dialog.className = 'media-editor voices'
    dialog.innerHTML = `<div class="row"><h2 id="dialog-title">Reazioni vocali</h2>
      <button data-action="close" aria-label="Chiudi">${icon('close')}</button></div>
      <small>Puoi salvare ${limit} vocali in questa scheda. Premi Invia per farli sentire sullo schermo comune.</small>
      <div class="voice-list"></div>
      <div class="capture">
        ${
          canRecord
            ? `<button class="primary" id="record">${icon('mic')} Registra</button>`
            : '<small>Il microfono richiede HTTPS e un browser compatibile. Puoi importare una registrazione dal telefono.</small>'
        }
        <button class="secondary" id="import-voice">Importa audio</button>
        <input hidden type="file" id="voice-file" accept="audio/*,.m4a,.wav,.mp3,.ogg,.webm">
        <small>Durata massima ${voiceSeconds} s. Per i file fino a 5 MB usiamo i primi ${voiceSeconds} secondi.</small>
      </div>
      <div role="status"></div>
      <div role="alert"></div>
      <div class="voice-draft"></div>`
    const list = dialog.querySelector<HTMLElement>('.voice-list')!
    const capture = dialog.querySelector<HTMLElement>('.capture')!
    const draft = dialog.querySelector<HTMLElement>('.voice-draft')!
    const status = dialog.querySelector('[role=status]')!
    const alert = dialog.querySelector('[role=alert]')!
    const input = dialog.querySelector<HTMLInputElement>('#voice-file')!
    const pick = dialog.querySelector<HTMLButtonElement>('#import-voice')!
    const record = dialog.querySelector<HTMLButtonElement>('#record')
    let context: AudioContext | undefined
    let preview: AudioBufferSourceNode | undefined
    let recorder: MediaRecorder | undefined
    let timer = 0
    const active = () => dialog.open && list.isConnected

    function stop() {
      clearInterval(timer)
      if (recorder?.state === 'recording') recorder.stop()
      recorder?.stream.getTracks().forEach((track) => track.stop())
      recorder = undefined
    }
    function stopIfHidden() {
      if (document.hidden && recorder) stop()
    }
    function cleanup() {
      stop()
      preview?.stop()
      void context?.close()
      document.removeEventListener('visibilitychange', stopIfHidden)
      window.removeEventListener('pagehide', cleanup)
    }
    document.addEventListener('visibilitychange', stopIfHidden)
    dialog.addEventListener('close', cleanup, { once: true })
    window.addEventListener('pagehide', cleanup)

    function play(samples: string) {
      preview?.stop()
      context ??= new AudioContext()
      void context.resume()
      preview = context.createBufferSource()
      preview.buffer = voiceBuffer(context, samples)
      preview.connect(context.destination)
      preview.start()
    }
    function save() {
      try {
        sessionStorage.setItem(key, JSON.stringify(clips))
      } catch {
        alert.textContent = 'Se ricarichi la pagina perderai le registrazioni.'
      }
      shortcuts()
      render()
    }
    function render() {
      draft.textContent = ''
      list.hidden = false
      list.innerHTML = clips
        .map(
          (samples, i) => `<div class="voice-row">
        <button data-play="${i}" aria-label="Ascolta vocale ${i + 1}">${icon('play')} ${i + 1} · ${duration(samples)}</button>
        <button data-action="send-voice" data-value="${i}">Invia</button>
        <button data-remove="${i}" aria-label="Elimina vocale ${i + 1}">${icon('trash')}</button>
      </div>`,
        )
        .join('')
      capture.hidden = clips.length >= limit
      if (record) {
        record.innerHTML = icon('mic') + ' Registra'
        record.disabled = false
      }
      pick.disabled = false
      status.textContent = ''
    }
    list.onclick = (event) => {
      const button = (event.target as Element).closest('button')
      if (!button) return
      if (button.dataset.play) play(clips[Number(button.dataset.play)])
      if (button.dataset.remove) {
        preview?.stop()
        clips.splice(Number(button.dataset.remove), 1)
        save()
      }
    }
    async function prepare(blob: Blob) {
      preview?.stop()
      list.hidden = capture.hidden = true
      status.textContent = 'Preparazione…'
      alert.textContent = ''
      try {
        const samples = await encodeVoice(blob)
        if (!active()) return
        status.textContent = ''
        draft.innerHTML = `<button class="secondary">${icon('play')} Riascolta · ${duration(samples)}</button>
          <button class="primary">Salva vocale</button><button class="text">Scarta</button>`
        draft.querySelector<HTMLButtonElement>('.secondary')!.onclick = () => play(samples)
        draft.querySelector<HTMLButtonElement>('.primary')!.onclick = () => {
          preview?.stop()
          clips.push(samples)
          save()
        }
        draft.querySelector<HTMLButtonElement>('.text')!.onclick = () => {
          preview?.stop()
          render()
        }
      } catch {
        render()
        alert.textContent = 'Audio troppo breve, troppo grande o illeggibile. Riprova con un altro file.'
      }
    }
    pick.onclick = () => input.click()
    input.onchange = () => {
      const file = input.files?.[0]
      input.value = ''
      if (file) void prepare(file)
    }
    if (record)
      record.onclick = async () => {
        if (recorder) {
          record.disabled = true
          stop()
          return
        }
        preview?.stop()
        list.hidden = true
        alert.textContent = ''
        record.disabled = pick.disabled = true
        status.textContent = 'Consenti l’accesso al microfono…'
        let stream: MediaStream | undefined
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true })
          if (!active() || document.hidden) {
            render()
            stream.getTracks().forEach((track) => track.stop())
            return
          }
          const chunks: Blob[] = []
          const mic = new MediaRecorder(stream)
          recorder = mic
          mic.ondataavailable = (event) => chunks.push(event.data)
          mic.onstop = () => {
            stop()
            if (active()) void prepare(new Blob(chunks, { type: mic.mimeType }))
          }
          mic.onerror = () => {
            mic.onstop = null
            stop()
            render()
            alert.textContent = 'Registrazione interrotta. Riprova.'
          }
          mic.start()
          record.disabled = false
          record.textContent = '■ Ferma'
          const end = Date.now() + voiceSeconds * 1000
          status.textContent = 'Registrazione in corso…'
          timer = window.setInterval(() => {
            const remaining = end - Date.now()
            if (remaining <= 0) {
              record.disabled = true
              stop()
            } else status.textContent = 'Registrazione · ' + Math.ceil(remaining / 1000) + ' s'
          }, 100)
        } catch {
          stream?.getTracks().forEach((track) => track.stop())
          stop()
          render()
          alert.textContent = 'Microfono non disponibile. Controlla i permessi o importa un file audio.'
        }
      }
    render()
    dialog.showModal()
  }
  return {
    sync,
    shortcuts,
    open,
    send(index: number) {
      if (!clips[index]) return
      send(clips[index])
      if (dialog.open) dialog.close()
    },
  }
}
