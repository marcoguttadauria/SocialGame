import type { ArcadeAction, ArcadeFrame } from '../../../src/arcade/core/session.ts'
import { presentation } from '../../../web/arcade/panico_totale/index.ts'
import views from './views.json' with { type: 'json' }

type Views = { screen: ArcadeFrame; phone: ArcadeFrame }
type Entry = { action: ArcadeAction; at: number }

declare global {
  interface Window {
    panicProbe: {
      entries: Entry[]
      show(views: Views, active?: boolean): void
      cancel(): void
      dispose(): void
    }
    panicOscillators?: number
  }
}

const entries: Entry[] = []
const screen = presentation.mountScreen(document.querySelector('.arcade-screen')!)
const phone = presentation.mountController(document.querySelector('.arcade-controller')!, (action) => {
  entries.push({ action, at: performance.now() })
})

window.panicProbe = {
  entries,
  show(next, active = true) {
    const started = performance.now()
    const context = {
      players: [],
      active,
      elapsedMs: () => next.screen.elapsedMs + (active ? performance.now() - started : 0),
    }
    screen.update(next.screen, context)
    phone.update(next.phone, context)
  },
  cancel: () => phone.cancel?.(),
  dispose() {
    screen.dispose()
    phone.dispose()
  },
}
window.panicProbe.show(views)
