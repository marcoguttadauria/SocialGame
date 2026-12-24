import type { Snapshot } from './room.ts'

export const faceCount = 4
export const colorCount = 6
export const portraitSize = 128
export const portraitLimit = 12000
export type Profile = { face: number; color: number } | string

// Only accept the small square JPEGs produced by the profile editor.
function validPortrait(photo: string) {
  if (
    photo.length > portraitLimit ||
    (photo.length - 'data:image/jpeg;base64,'.length) % 4 !== 0 ||
    !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(photo)
  )
    return false
  const data = atob(photo.slice('data:image/jpeg;base64,'.length))
  if (!data.endsWith('\xff\xd9')) return false
  const word = (offset: number) => data.charCodeAt(offset) * 256 + data.charCodeAt(offset + 1)
  for (let i = 2; i + 9 < data.length && data.charCodeAt(i) === 255;) {
    const marker = data.charCodeAt(i + 1)
    const length = word(i + 2)
    if (length < 2 || i + 2 + length > data.length) return false
    if (marker === 0xc0 || marker === 0xc2)
      return word(i + 5) === portraitSize && word(i + 7) === portraitSize
    if (marker === 0xda) return false
    i += 2 + length
  }
  return false
}

export function parseProfile(value: unknown): Profile | null {
  if (value === null) return null
  if (typeof value === 'string' && validPortrait(value)) return value
  if (
    value &&
    typeof value === 'object' &&
    Object.keys(value).length === 2 &&
    'face' in value &&
    'color' in value
  ) {
    const { face, color } = value
    if (
      typeof face === 'number' &&
      Number.isInteger(face) &&
      face >= 0 &&
      face < faceCount &&
      typeof color === 'number' &&
      Number.isInteger(color) &&
      color >= 0 &&
      color < colorCount
    )
      return { face, color }
  }
  throw new Error('Avatar non valido.')
}

// Omit unchanged JPEG bytes from frequent game updates. New connections get a full copy.
const portraits = new WeakMap<object, Map<string, string>>()
export function playerView(socket: object, view: Snapshot, joined: boolean) {
  const previous = portraits.get(socket)
  const current = new Map<string, string>()
  for (const player of view.players) {
    if (typeof player.profile !== 'string') continue
    if (!joined) player.profile = undefined
    else {
      current.set(player.id, player.profile)
      if (previous?.get(player.id) === player.profile) player.profile = ''
    }
  }
  portraits.set(socket, current)
  return view
}

// Mono unsigned 8-bit PCM. Four seconds fit in a single 64 KiB JSON message.
export const voiceRate = 12000
export const voiceSeconds = 4
export function validVoice(samples: unknown): samples is string {
  return (
    typeof samples === 'string' &&
    samples.length >= 1600 &&
    samples.length <= (voiceRate * voiceSeconds * 4) / 3 &&
    samples.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(samples)
  )
}

export function parseReaction({ button, samples }: { button?: unknown; samples?: unknown }) {
  if (typeof button !== 'string') throw new Error('Reazione non valida.')
  if (button !== 'voice') return { type: 'reaction', button }
  if (!validVoice(samples)) throw new Error('Registrazione non valida.')
  return { type: 'reaction', button, samples }
}
