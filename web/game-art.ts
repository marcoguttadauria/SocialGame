import { arcadePresentation } from './arcade/core/presentation.ts'
import type { GameId } from '../src/match-settings.ts'

type GameArt = {
  color: string
  motif: string
  logo: string
}

// Each game supplies a sticker (96 × 96) and a repeating line drawing (40 × 40).
const art: Partial<Record<GameId, GameArt>> = {
  sputtanamento: {
    color: '#caff42',
    motif: 'M20 5 9 23h10l-2 12 13-19H19Z',
    logo: `<path fill="currentColor" d="M25 51h18l8 29-16 3Z"/>
      <path d="M17 35 40 31 66 10l10 53-32-8-23 5Q8 51 17 35Z"/>
      <path fill="currentColor" d="m17 35 19-4 5 24-20 5Q8 51 17 35Z"/>
      <path d="m78 26 7-7m-4 18 9-2m-7 12 7 3M47 36l10-7"/>`,
  },
  trivia: {
    color: '#79e9c2',
    motif: 'M15 13a5 5 0 1 1 8 4c-3 2-3 3-3 6m0 5v1',
    logo: `<rect x="14" y="12" width="57" height="66" rx="8" fill="currentColor" transform="rotate(-12 42 45)"/>
      <rect x="28" y="17" width="55" height="66" rx="8"/>
      <path fill="none" d="M46 39a10 10 0 1 1 15 9q-5 3-5 9m0 9v1"/>`,
  },
  botta_risposta: {
    color: '#ff91b9',
    motif: 'M6 9h27v17H19l-8 7v-7H6Z',
    logo: `<path fill="currentColor" d="M34 38h51v32H74l4 14-21-14H34Z"/>
      <path d="M10 15h55v37H39L18 66l4-14H10Z"/>
      <path d="m39 24-10 11h13l-8 9M57 61h14"/>`,
  },
  galleria_orrori: {
    color: '#ba9bff',
    motif: 'M4 20Q20 0 36 20Q20 40 4 20ZM25 20a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    logo: `<path fill="currentColor" d="M11 12h74v67H11Z"/><path fill="#191920" d="M21 22h54v47H21Z"/>
      <path d="M29 70V48a19 19 0 0 1 38 0v30q-5 10-12 0l-6-6-7 8-7-8-6 5Z"/>
      <path d="M42 46v5m13-5v5m-11 12q5-6 9 0M11 12l10 10m64-10L75 22"/>`,
  },
  indovina_parola: {
    color: '#66e4ff',
    motif: 'M9 29 28 10l4 4-19 19-7 1ZM24 14l4 4',
    logo: `<path fill="currentColor" d="M12 80l4-20 46-46q6-6 12 0l6 6q6 6 0 12L33 77Z"/>
      <path d="m16 60 17 17-21 3Zm36-36 17 17 8-8-17-17Z"/>
      <path fill="none" d="M62 58c0-14 23-13 22 0 0 8-11 7-11 14m0 9v1M14 28h16m-8-8v16"/>`,
  },
  catena_disegni: {
    color: '#66efbc',
    motif: 'M0 20h8m24 0h8M15 13h10a7 7 0 0 1 0 14H15a7 7 0 0 1 0-14Z',
    logo: `<g transform="rotate(42 48 48)">
      <rect x="30" y="3" width="36" height="51" rx="18"/>
      <rect x="42" y="15" width="12" height="27" rx="6" fill="#191920"/>
      <rect x="30" y="42" width="36" height="51" rx="18" fill="currentColor"/>
      <rect x="42" y="54" width="12" height="27" rx="6" fill="#191920"/>
      <path d="M42 35v2q0 6 6 6h1v11h-1q-18 0-18-17v-2" stroke-width="4"/></g>
      <path d="M17 19l9 9m3-17 3 8M69 68l9 9m-15-1 3 9"/>`,
  },
  fabbrica_meme: {
    color: '#ffb655',
    motif: 'M8 8h8v8H8Zm16 16h8v8h-8Z',
    logo: `<path fill="currentColor" d="M10 81V34l22 12V30l22 13V27l13 8 2-23h13l4 69Z"/>
      <path fill="#191920" d="M21 49h22v11H26Zm32 0h22l-5 11H53Zm-10 2h10"/>
      <path d="M36 68h24q-12 15-24 0Z"/>`,
  },
  secret_hitler: {
    color: '#ffc37d',
    motif: 'M6 17h28v17H6zM12 12l9-8 9 10M13 22h14',
    logo: `<path fill="currentColor" d="M12 45h72v38H12z"/><path d="M12 45l12-16h48l12 16z"/>
      <path fill="#8ad2fa" d="M24 24 55 6l16 27-9 5H32Z"/><path d="m40 23 7 4 5-12M24 38h48M36 63h24" fill="none"/>`,
  },
  deception: {
    color: '#ffac81',
    motif: 'M26 16a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM23 23l11 11',
    logo: `<path fill="currentColor" d="M47 58 57 48 86 77 76 87Z"/>
      <circle cx="37" cy="37" r="29"/><circle fill="currentColor" cx="37" cy="37" r="21"/>
      <path d="M37 24v15m0 9v1" fill="none"/>`,
  },
  codenames: {
    color: '#ffc466',
    motif: 'M6 20Q20 4 34 20Q20 36 6 20ZM16 20a4 4 0 1 1 8 0a4 4 0 1 1-8 0',
    logo: `<path fill="currentColor" d="M21 43 31 12 48 18 65 12 75 43Z"/>
      <path d="M8 43H88L76 51H20Z"/><path fill="#ff655e" d="M14 56H44Q44 82 24 74Q16 72 14 56Z"/>
      <path fill="#58bfff" d="M82 56H52Q52 82 72 74Q80 72 82 56Z"/><path d="M44 60H52M26 33H70"/>`,
  },
  wavelength: {
    color: '#83e1d6',
    motif: 'M4 28a16 16 0 0 1 32 0ZM20 28l7-12',
    logo: `<path d="M6 67a42 42 0 0 1 84 0Z" fill="currentColor"/>
      <path d="M15 67a33 33 0 0 1 66 0Z"/>
      <path d="m48 67 14-29 12 9Z" fill="#ffb928" stroke="none"/>
      <path d="M48 67 34 39" stroke="#ec3047" stroke-width="7"/>
      <circle cx="48" cy="67" r="12" fill="#ff5c51"/>`,
  },
  alta_marea: {
    color: '#47e3cf',
    motif: 'M2 14q9-9 18 0t18 0M2 25q9-9 18 0t18 0',
    logo: '<path fill="currentColor" d="M46 9v49H10ZM54 23l29 35H54Z"/><path d="M7 64h82L76 80H20Z"/>',
  },
  preferiresti: {
    color: '#8faeff',
    motif: 'M5 10h28m-6-6 6 6-6 6M35 30H7m6-6-6 6 6 6',
    logo: `<path d="M42 84V12h12v72Z"/>
      <path d="M8 18h61l17 13-17 13H8Z"/><path fill="currentColor" d="M88 51H27L10 64l17 13h61Z"/>
      <path d="M26 36l6-11 6 11m-9-3h6M61 58v12h6q7-3 0-6 6-4 0-6Zm0 6h6" stroke-width="3"/>`,
  },
  obiezione: {
    color: '#ffac74',
    motif: 'm8 13 6-7 14 12-6 7Zm10 9L8 34m14-2h12',
    logo: `<g transform="rotate(36 50 36)">
      <rect x="44" y="33" width="12" height="55" rx="5" fill="currentColor"/>
      <rect x="24" y="15" width="52" height="29" rx="5"/>
      <rect x="21" y="10" width="12" height="39" rx="4" fill="currentColor"/>
      <rect x="67" y="10" width="12" height="39" rx="4" fill="currentColor"/></g>
      <path d="M47 84v-5q0-5 5-5h28q5 0 5 5v5ZM79 28l7-6M84 40h6M10 41l8 3"/>`,
  },
  bunny_hops: {
    color: '#ff9ae7',
    motif: 'M20 28Q2 12 13 7q6-1 7 21 3-23 11-18 7 6-11 18Z',
    logo: `<path d="M33 42C3 9 25-11 44 38h9C54-7 85-3 66 42c27 15 16 44-17 44S5 57 33 42Z"/>
      <path stroke="currentColor" d="m28 19 8 13m28-15-4 15" stroke-width="6"/>
      <path d="M36 55v4m25-4v4M39 69q4 6 10 0 5 6 10 0m-12-4h4l-2 2Z"/>`,
  },
  infame: {
    color: '#ff837c',
    motif: 'M26 5a15 15 0 1 0 9 22A17 17 0 0 1 26 5Z',
    logo: `<path fill="#191920" d="M9 39 28 11l20 10 20-10 19 28-8 33-31 13-31-13Z"/>
      <path fill="currentColor" d="M8 32l40 12 40-12-7 29-21 8-12-9-12 9-21-8Z"/>
      <path d="m21 46 18 6q-15 11-18-6Zm54 0-18 6q15 11 18-6Z" stroke-width="3"/>`,
  },
  impostore: {
    color: '#b5c3ff',
    motif: 'M6 20q14-18 28 0-14 18-28 0Zm18 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    logo: `<rect x="14" y="12" width="48" height="65" rx="8" fill="currentColor" transform="rotate(-16 38 44)"/>
      <rect x="32" y="18" width="49" height="65" rx="8"/>
      <path fill="currentColor" d="M37 50q19-22 39 0-20 22-39 0Z"/>
      <circle cx="56.5" cy="50" r="6" fill="#191920"/>`,
  },
  finale: {
    color: '#ffdb54',
    motif: 'M20 3l4 13 13 4-13 4-4 13-4-13-13-4 13-4Z',
    logo: `<path fill="currentColor" d="M12 82V13h72v69H72V24H24v58Z"/>
      <path d="M24 25h48v17L24 63Z"/><path d="M49 32v2M9 83h78"/>
      <path fill="currentColor" d="m33 65 10 5 6-12 7 12 10-5-4 17H37Z"/>`,
  },
}

export function gameLogo(id: string) {
  const arcade = arcadePresentation(id)
  if (arcade) return `<span class="game-logo arcade-logo" aria-hidden="true">${arcade.art.symbol}</span>`
  const artwork = Object.hasOwn(art, id) ? art[id as GameId] : undefined
  if (!artwork) return ''
  const { color, logo } = artwork
  return `<svg class="game-logo" aria-hidden="true" viewBox="0 0 96 96" color="${color}" fill="#fffbed" stroke="#191920" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${logo}</svg>`
}

export function themeGame(main: HTMLElement, id: string) {
  if (main.dataset.game === id) return
  main.dataset.game = id
  const artwork = Object.hasOwn(art, id) ? art[id as GameId] : undefined
  if (!artwork) {
    main.style.setProperty('--game-color', arcadePresentation(id)?.art.color ?? '#d3ff63')
    main.style.removeProperty('--game-pattern')
    return
  }
  const { color, motif } = artwork
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><path fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" d="${motif}"/></svg>`
  main.style.setProperty('--game-color', color)
  main.style.setProperty('--game-pattern', `url("data:image/svg+xml,${encodeURIComponent(tile)}")`)
}
