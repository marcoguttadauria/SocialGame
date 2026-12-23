import type { ArcadeAction } from '../../../src/arcade/core/session.ts'

const draws: Record<number, number> = { 10: 4, 9: 2, 8: 7, 7: 5, 6: 3, 5: 3, 4: 1, 3: 1, 2: 1 }
export const loadInteger = (max: number) => draws[max] ?? 0
export const loadOrder = [
  'lava',
  'sbuccia',
  'gonfia',
  'tira',
  'riempi',
  'acchiappa',
  'schiaccia',
  'disinnesca',
  'salta',
  'non_toccare',
]

type Command = [ms: number, action: ArcadeAction]
const point = (type: 'down' | 'move' | 'tap', x: number, y: number) => ({ type, x, y })

export function commands(kind: string, duration: number, index: number): Command[] {
  switch (kind) {
    case 'lava':
      return [
        [0, point('down', 250, 500)],
        ...[450, 650, 750, 550, 350, 250, 450, 650, 750, 550, 350, 250].map((x, i): Command => [
          (i + 1) * 125,
          point('move', x, 500),
        ]),
      ]
    case 'sbuccia':
      return [0, 410, 820].flatMap((ms): Command[] => [
        [ms, point('down', 500, 300)],
        [ms + 125, point('move', 500, 480)],
        [ms + 250, point('move', 500, 660)],
        [ms + 275, { type: 'up' }],
      ])
    case 'gonfia':
      return Array.from({ length: 7 }, (_, i) => [i * 160, { type: 'tap' }])
    case 'tira':
      return [
        [0, point('down', 500, 300)],
        [125, point('move', 500, 480)],
        [250, point('move', 500, 660)],
        [375, point('move', 500, 840)],
      ]
    case 'riempi':
      return [
        [0, { type: 'down' }],
        [duration * 0.52, { type: 'up' }],
      ]
    case 'acchiappa':
      return [[duration * 0.14, { type: 'select', lane: 1 }]]
    case 'schiaccia':
      return [[duration / 2, point('tap', 500, 500)]]
    case 'disinnesca':
      return [[0, { type: 'tap', target: 1 }]]
    case 'salta':
      return [[duration / 2, { type: 'tap' }]]
    case 'non_toccare':
      return index === 15 ? [[0, { type: 'down' }]] : []
  }
  throw new Error(`Prova sconosciuta ${kind}`)
}

export function quantiles(samples: number[]) {
  assertSamples(samples)
  const sorted = samples.toSorted((a, b) => a - b)
  const percentile = (fraction: number) =>
    Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2))
  return { n: sorted.length, p50: percentile(0.5), p95: percentile(0.95) }
}

function assertSamples(samples: number[]) {
  if (!samples.length) throw new Error('Campione vuoto')
}
