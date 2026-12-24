import type { Profile } from '../src/player-media.ts'
const paths = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v-2m-4 5h8"/>',
  camera: '<path d="M3 6h4l2-3h6l2 3h4q1 0 1 2v11q0 2-2 2H4q-2 0-2-2V8q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/>',
  edit: '<path d="m4 15 12-12 5 5-12 12-6 1zM14 5l5 5"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7"/>',
  tv: '<path d="M3 8V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-7M3 11a8 8 0 0 1 8 8m-8-4a4 4 0 0 1 4 4m-4 0h.1"/>',
  sound: '<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8m3-11q7 7 0 14"/>',
  muted: '<path d="M11 4 5 9H2v6h3l6 5zM16 9l6 6m0-6-6 6"/>',
  fullscreen: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  fullscreenExit: '<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
  settings:
    '<path d="M4 7h3m5 0h8M4 17h8m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  people:
    '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 6 0 0 1 14 0v1M16 4a4 4 0 0 1 0 8m2 3q4 1 4 6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4 16q-1 0-1-2V6q0-3 3-3h8q2 0 2 1"/>',
  wifi: '<path d="M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-3 8 0"/><circle cx="12" cy="20" r=".65"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v5l3 1M9 2h6m3 5 2-2"/>',
  question:
    '<path d="M4 3h16q2 0 2 2v11q0 2-2 2H9l-5 4v-4q-2 0-2-2V5q0-2 2-2Z"/><path d="M10 8c0-3 5-3 5 0 0 2-3 2-3 3m0 3v.1"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  skip: '<path fill="currentColor" d="M5 5v14l11-7z"/><path d="M20 5v14"/>',
  undo: '<path d="M3 9h12a5 5 0 0 1 0 10h-3M9 3 3 9l6 6"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  chevron: '<path d="m5 9 7 7 7-7"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  play: '<path fill="currentColor" d="M6 4v16l14-8Z"/>',
  bolt: '<path fill="currentColor" d="M14 2 4 14h7l-1 8 10-12h-7z"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18h4"/>',
  crown: '<path d="m2 6 5 5 5-8 5 8 5-5-3 12H5zM6 21h12"/>',
}
export function icon(name: keyof typeof paths) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
}

const faces = [
  '<circle cx="16" cy="19" r="2"/><circle cx="32" cy="19" r="2"/><path d="M14 28q10 14 20 0"/>',
  '<path d="M12 20q4-9 8 0m8 0q4-9 8 0M15 28h18q-8 16-18 0Z"/>',
  '<path d="M10 17h28m-27 0q5 14 11 0m4 0q5 14 11 0M20 31q7 5 12-2"/>',
  '<path d="m13 16 7 6-7 2m22-8-7 6 7 2"/><ellipse cx="24" cy="32" rx="4" ry="5"/>',
]
export const hues = ['#d0ff48', '#bba0ff', '#ff875f', '#7ae7ed', '#ff92c9', '#ffd35d']
function expression(face: number) {
  return `<g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${faces[face]}</g>`
}

export function profileSource(profile: Profile) {
  if (typeof profile === 'string') return profile
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48" color="#141416"><circle cx="24" cy="24" r="24" fill="${hues[profile.color]}"/>${expression(profile.face)}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

export function avatar(player: number | { avatar: number; profile?: Profile }, ghost = false) {
  const i = typeof player === 'number' ? player : player.avatar
  const profile = typeof player === 'number' ? undefined : player.profile
  if (typeof profile === 'string') return `<img class="avatar" alt="" src="${profile}">`
  const { face, color } = profile ?? { face: i % faces.length, color: i % hues.length }
  return `<svg viewBox="0 0 48 48" class="avatar ${ghost ? 'ghost' : ''}" style="--hue:${hues[color]}" aria-hidden="true">${expression(face)}</svg>`
}
