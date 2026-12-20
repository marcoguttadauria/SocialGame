import { drawingColor, drawingLimits, drawingTools } from '../src/drawing.ts'
import type { Drawing, DrawingPoint, DrawingStroke, DrawingTool } from '../src/drawing.ts'

function paintStroke(ctx: CanvasRenderingContext2D, stroke: DrawingStroke) {
  const scaleX = ctx.canvas.width / 1000
  const scaleY = ctx.canvas.height / 1000
  const width = stroke.width * scaleX
  const first = stroke.points[0]
  ctx.save()
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  ctx.globalAlpha = drawingTools[stroke.tool].opacity
  ctx.strokeStyle = ctx.fillStyle = stroke.color
  ctx.lineWidth = width
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  if (stroke.points.length === 1) {
    ctx.arc(first[0] * scaleX, first[1] * scaleY, width / 2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.moveTo(first[0] * scaleX, first[1] * scaleY)
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i][0] * scaleX, stroke.points[i][1] * scaleY)
    }
    ctx.stroke()
  }
  ctx.restore()
}

export function paintDrawingPreviews(root: ParentNode) {
  for (const canvas of root.querySelectorAll<HTMLCanvasElement>('canvas[data-drawing]')) {
    const drawing = JSON.parse(canvas.dataset.drawing!) as Drawing
    const ctx = canvas.getContext('2d')!
    if (Array.isArray(drawing)) {
      canvas.height = canvas.width
      for (const points of drawing) paintStroke(ctx, { tool: 'marker', color: drawingColor, width: 12, points })
    } else {
      for (const stroke of drawing.strokes) paintStroke(ctx, stroke)
    }
    delete canvas.dataset.drawing
  }
}

export function mountDrawingEditor(root: ParentNode, submit: (value: string) => void) {
  const editor = root.querySelector<HTMLElement>('.drawing-editor')
  if (!editor || editor.dataset.mounted) return
  editor.dataset.mounted = 'true'

  const board = editor.querySelector<HTMLElement>('.drawing-board')!
  const canvas = editor.querySelector<HTMLCanvasElement>('#drawing')!
  const dialog = editor.querySelector<HTMLDialogElement>('.drawing-expanded')!
  const zoom = editor.querySelector<HTMLButtonElement>('[data-action="expand-drawing"]')!
  const tool = editor.querySelector<HTMLSelectElement>('#drawing-tool')!
  const color = editor.querySelector<HTMLInputElement>('#drawing-color')!
  const width = editor.querySelector<HTMLInputElement>('#drawing-width')!
  const size = editor.querySelector<HTMLOutputElement>('#drawing-width-value')!
  const undo = editor.querySelector<HTMLButtonElement>('[data-action="undo-drawing"]')!
  const clear = editor.querySelector<HTMLButtonElement>('[data-action="clear-drawing"]')!
  const message = editor.querySelector<HTMLElement>('.drawing-message')!
  const ctx = canvas.getContext('2d')!
  const saved = document.createElement('canvas')
  saved.width = canvas.width
  saved.height = canvas.height
  const savedCtx = saved.getContext('2d', { willReadFrequently: true })!
  const strokes: DrawingStroke[] = []
  let current: DrawingStroke | undefined
  let pointer: number | undefined
  let pointCount = 0
  let frame = 0

  function paintEditor() {
    cancelAnimationFrame(frame)
    frame = 0
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(saved, 0, 0)
    if (current?.points.length) paintStroke(ctx, current)
  }

  function updateButtons() {
    undo.disabled = clear.disabled = strokes.length === 0
  }

  function addPoint(event: PointerEvent) {
    if (!current || pointCount >= drawingLimits.points) return
    const rect = canvas.getBoundingClientRect()
    const clamp = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 1000)
    const point: DrawingPoint = [
      clamp((event.clientX - rect.x) / rect.width),
      clamp((event.clientY - rect.y) / rect.height),
    ]
    const previous = current.points.at(-1)
    if (previous?.[0] === point[0] && previous[1] === point[1]) return
    current.points.push(point)
    pointCount++
    if (!frame) frame = requestAnimationFrame(paintEditor)
  }

  function finishStroke() {
    if (!current || pointer === undefined) return
    const activePointer = pointer
    pointer = undefined
    if (canvas.hasPointerCapture(activePointer)) canvas.releasePointerCapture(activePointer)
    strokes.push(current)
    paintStroke(savedCtx, current)
    current = undefined
    paintEditor()
    updateButtons()
  }

  function undoStroke() {
    finishStroke()
    const stroke = strokes.pop()
    if (!stroke) return
    pointCount -= stroke.points.length
    savedCtx.clearRect(0, 0, saved.width, saved.height)
    for (const line of strokes) paintStroke(savedCtx, line)
    paintEditor()
    updateButtons()
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer !== undefined) return
    if (strokes.length >= drawingLimits.strokes || pointCount >= drawingLimits.points) {
      message.textContent = 'Hai raggiunto il limite. Annulla un tratto per continuare.'
      return
    }
    const activeTool = tool.value as DrawingTool
    if (activeTool === 'eraser' && !strokes.length) return
    event.preventDefault()
    message.textContent = ''
    pointer = event.pointerId
    canvas.setPointerCapture(pointer)
    current = { tool: activeTool, color: color.value, width: width.valueAsNumber, points: [] }
    addPoint(event)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (pointer === event.pointerId) addPoint(event)
  })
  canvas.addEventListener('pointerup', (event) => {
    if (pointer !== event.pointerId) return
    addPoint(event)
    finishStroke()
  })
  canvas.addEventListener('pointercancel', (event) => {
    if (pointer === event.pointerId) finishStroke()
  })
  canvas.addEventListener('lostpointercapture', (event) => {
    if (pointer === event.pointerId) finishStroke()
  })

  const widths: Record<DrawingTool, number> = {
    pencil: drawingTools.pencil.width,
    marker: drawingTools.marker.width,
    highlighter: drawingTools.highlighter.width,
    eraser: drawingTools.eraser.width,
  }
  tool.addEventListener('change', () => {
    width.value = String(widths[tool.value as DrawingTool])
    size.value = width.value
    color.disabled = tool.value === 'eraser'
  })
  width.addEventListener('input', () => {
    widths[tool.value as DrawingTool] = width.valueAsNumber
    size.value = width.value
  })

  const zoomLabel = zoom.querySelector('span')!
  dialog.addEventListener('close', () => {
    editor.insertBefore(board, dialog)
    zoom.setAttribute('aria-expanded', 'false')
    zoomLabel.textContent = 'Ingrandisci tela'
    zoom.focus({ preventScroll: true })
  })
  editor.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button')
    if (!button || button.disabled) return
    switch (button.dataset.action) {
      case 'expand-drawing':
        finishStroke()
        if (dialog.open) dialog.close()
        else {
          dialog.append(board)
          zoom.setAttribute('aria-expanded', 'true')
          zoomLabel.textContent = 'Riduci tela'
          dialog.showModal()
        }
        break
      case 'undo-drawing':
        undoStroke()
        message.textContent = ''
        break
      case 'clear-drawing':
        finishStroke()
        strokes.length = 0
        pointCount = 0
        savedCtx.clearRect(0, 0, saved.width, saved.height)
        paintEditor()
        updateButtons()
        message.textContent = ''
        break
      case 'submit-drawing': {
        finishStroke()
        const pixels = savedCtx.getImageData(0, 0, saved.width, saved.height).data
        if (!pixels.some((value, i) => i % 4 === 3 && value > 0)) {
          message.textContent = 'Disegna qualcosa prima di inviare.'
          return
        }
        if (dialog.open) dialog.close()
        submit(JSON.stringify({ version: 1, strokes } satisfies Drawing))
        break
      }
    }
  })
}
