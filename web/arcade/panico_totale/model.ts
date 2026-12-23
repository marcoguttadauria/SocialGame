import type { ArcadeData, ArcadeFrame } from '../../../src/arcade/core/session.ts'

export const commands = {
  schiaccia: ['Schiaccia', 'Tocca la mosca mentre attraversa lo schermo.'],
  sbuccia: ['Sbuccia', 'Trascina verso il basso, poi lascia. Stacca tre strisce.'],
  disinnesca: ['Disinnesca', 'Tocca il filo indicato da colore e simbolo.'],
  non_toccare: ['Non toccare', 'Tieni le dita lontane dal pulsante fino allo stacco.'],
  lava: ['Lava', 'Attraversa quattro volte la fascia, alternando destra e sinistra.'],
  riempi: ['Riempi', 'Tieni premuto e lascia quando il livello è nella fascia.'],
  acchiappa: ['Acchiappa', 'Sposta il cestino nella corsia annunciata. Prendi due uova.'],
  tira: ['Tira', 'Afferra il pelo al cerchio e trascinalo fino alla linea.'],
  salta: ['Salta', 'Tocca una volta, quando la finestra diventa verde.'],
  gonfia: ['Gonfia', 'Tocca da cinque a sette volte, distanziando i tocchi. All’ottavo scoppia!'],
} as const

export type Kind = keyof typeof commands
type Wire = { color: 'rosso' | 'blu' | 'giallo'; symbol: 'cerchio' | 'triangolo' | 'quadrato' }
export const wireColors = { rosso: '#ff8b87', blu: '#9addff', giallo: '#ffe278' }
export const wireSymbols = { cerchio: '●', triangolo: '▲', quadrato: '■' }

export function readFrame(frame: ArcadeFrame) {
  const view = frame.public
  const kind =
    typeof view.kind === 'string' && Object.hasOwn(commands, view.kind) ? (view.kind as Kind) : undefined
  return {
    kind,
    phase: view.phase,
    index: Number(view.index) || 0,
    count: Number(view.count) || 10,
    start: Number(view.startMs) || 0,
    end: Number(view.endMs) || 0,
    params: (view.parameters ?? {}) as ArcadeData,
    warning: view.warning as { lane: number; landsAtMs: number } | null | undefined,
    landing: view.landing as { lane: number; landsAtMs: number } | null | undefined,
    outcomes: (view.outcomes ?? {}) as Readonly<Record<string, 'success' | 'failure'>>,
  }
}

export type Scene = ReturnType<typeof readFrame>

export function wires(scene: Scene) {
  return (scene.params.wires ?? []) as readonly Wire[]
}

export const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n))
export const clockText = (ms: number) => `${Math.ceil(Math.max(0, ms) / 1000)} s`
export const laneNames = ['Sinistra', 'Centro', 'Destra']
