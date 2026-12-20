export const drawingSize = { width: 600, height: 750 }
export const drawingLimits = { strokes: 150, points: 3000, size: 48000, minWidth: 2, maxWidth: 70 }

export const drawingTools = {
  pencil: { label: 'Matita', width: 6, opacity: 0.78 },
  marker: { label: 'Pennarello', width: 16, opacity: 1 },
  highlighter: { label: 'Evidenziatore', width: 40, opacity: 0.32 },
  eraser: { label: 'Gomma', width: 36, opacity: 1 },
}

export const drawingColor = '#18181a'
export type DrawingTool = keyof typeof drawingTools
export type DrawingPoint = [number, number]
export type DrawingStroke = {
  tool: DrawingTool
  color: string
  width: number
  points: DrawingPoint[]
}

export type Drawing = DrawingPoint[][] | { version: 1; strokes: DrawingStroke[] }

function isDrawingTool(value: unknown): value is DrawingTool {
  return typeof value === 'string' && Object.hasOwn(drawingTools, value)
}

export function drawing(value: string): string {
  if (typeof value !== 'string' || value.length > drawingLimits.size)
    throw new Error('Disegno troppo grande.')
  let data: unknown
  try {
    data = JSON.parse(value)
  } catch {
    throw new Error('Disegno non valido.')
  }
  const legacy = Array.isArray(data)
  let strokes: unknown = data
  if (!legacy) {
    if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 || !('strokes' in data))
      throw new Error('Disegno non valido.')
    strokes = data.strokes
  }
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > drawingLimits.strokes)
    throw new Error('Disegna qualcosa prima di inviare.')

  let count = 0
  function readPoints(points: unknown): DrawingPoint[] {
    if (!Array.isArray(points) || !points.length) throw new Error('Disegno non valido.')
    return points.map((point) => {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !point.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000) ||
        ++count > drawingLimits.points
      )
        throw new Error('Disegno non valido.')
      return [point[0], point[1]]
    })
  }

  if (legacy) return JSON.stringify(strokes.map(readPoints))
  const safe = strokes.map((line): DrawingStroke => {
    if (!line || typeof line !== 'object') throw new Error('Disegno non valido.')
    const { tool, color, width, points } = line as Partial<DrawingStroke>
    if (
      !isDrawingTool(tool) ||
      typeof color !== 'string' ||
      !/^#[\da-f]{6}$/i.test(color) ||
      typeof width !== 'number' ||
      !Number.isInteger(width) ||
      width < drawingLimits.minWidth ||
      width > drawingLimits.maxWidth
    )
      throw new Error('Disegno non valido.')
    return { tool, color: color.toLowerCase(), width, points: readPoints(points) }
  })
  if (safe.every(({ tool }) => tool === 'eraser')) throw new Error('Disegna qualcosa prima di inviare.')
  return JSON.stringify({ version: 1, strokes: safe } satisfies Drawing)
}
