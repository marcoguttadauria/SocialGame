import { faceCount, portraitLimit, portraitSize, type Profile } from '../src/player-media.ts'
import { avatar, hues, icon } from './icons.ts'

async function portrait(file: File) {
  if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024)
    throw new Error('Scegli una foto di massimo 10 MB.')
  const bitmap = await createImageBitmap(file)
  const size = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = portraitSize
  canvas
    .getContext('2d')!
    .drawImage(
      bitmap,
      (bitmap.width - size) / 2,
      (bitmap.height - size) / 2,
      size,
      size,
      0,
      0,
      portraitSize,
      portraitSize,
    )
  bitmap.close()
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const data = canvas.toDataURL('image/jpeg', quality)
    if (data.length <= portraitLimit) return data
  }
  throw new Error()
}

export function editProfile(
  dialog: HTMLDialogElement,
  player: { avatar: number; profile?: Profile },
  allowPhotos: boolean,
  save: (profile: Profile | null) => void,
) {
  const colors = ['Lime', 'Viola', 'Arancio', 'Azzurro', 'Rosa', 'Giallo']
  const expressions = ['Sorriso', 'Risata', 'Occhiali', 'Stupore']
  const defaults = { face: player.avatar % faceCount, color: player.avatar % hues.length }
  let choice = player.profile ?? null
  let look = choice && typeof choice !== 'string' ? choice : defaults
  dialog.className = 'media-editor'
  dialog.innerHTML = `<div class="row"><h2 id="dialog-title">Il tuo profilo</h2>
      <button data-action="close" aria-label="Chiudi">${icon('close')}</button></div>
    <div class="portrait"></div>
    ${
      allowPhotos
        ? `<button class="secondary" id="choose-photo">${icon('camera')} Carica foto profilo</button>
      <input hidden type="file" id="portrait-file" accept="image/*">`
        : ''
    }
    <h3>Espressione</h3>
    <div class="face-options">${expressions.map((label, i) => `<button aria-label="${label}" data-face="${i}"></button>`).join('')}</div>
    <h3>Colore</h3>
    <div class="color-options">${hues.map((hue, i) => `<button aria-label="${colors[i]}" data-color="${i}" style="background:${hue}">${icon('check')}</button>`).join('')}</div>
    <button class="text" id="reset-profile">Ripristina avatar iniziale</button>
    <small>Il profilo sarà visibile a tutti nella stanza.</small>
    <div role="alert"></div>
    <button class="primary" id="save-profile">Salva profilo</button>`
  const preview = dialog.querySelector('.portrait')!
  const alert = dialog.querySelector('[role=alert]')!
  const confirm = dialog.querySelector<HTMLButtonElement>('#save-profile')!
  const faces = dialog.querySelectorAll<HTMLButtonElement>('[data-face]')
  const palette = dialog.querySelectorAll<HTMLButtonElement>('[data-color]')
  let revision = 0
  function update(profile: Profile | null) {
    revision++
    choice = profile
    if (profile && typeof profile !== 'string') look = profile
    confirm.disabled = false
    alert.textContent = ''
    preview.innerHTML = avatar({ avatar: player.avatar, profile: choice ?? undefined })
    faces.forEach((button, face) => {
      button.innerHTML = avatar({ avatar: player.avatar, profile: { ...look, face } })
      button.setAttribute('aria-pressed', String(typeof choice !== 'string' && face === look.face))
    })
    palette.forEach((button, color) => {
      button.setAttribute('aria-pressed', String(typeof choice !== 'string' && color === look.color))
    })
  }
  faces.forEach((button, face) => (button.onclick = () => update({ ...look, face })))
  palette.forEach((button, color) => (button.onclick = () => update({ ...look, color })))
  dialog.querySelector<HTMLButtonElement>('#reset-profile')!.onclick = () => {
    look = defaults
    update(null)
  }
  if (allowPhotos) {
    const input = dialog.querySelector<HTMLInputElement>('#portrait-file')!
    dialog.querySelector<HTMLButtonElement>('#choose-photo')!.onclick = () => input.click()
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      input.value = ''
      const current = ++revision
      confirm.disabled = true
      try {
        const data = await portrait(file)
        if (revision === current && preview.isConnected) update(data)
      } catch {
        if (revision !== current) return
        confirm.disabled = false
        alert.textContent = 'Scegli una foto valida fino a 10 MB.'
      }
    }
  }
  confirm.onclick = () => {
    save(choice)
    dialog.close()
  }
  update(choice)
  dialog.showModal()
}
