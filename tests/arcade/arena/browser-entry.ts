import type { ArcadeFrame } from '../../../src/arcade/core/session.ts'
import type { ArenaMoveAction } from '../../../src/arcade/arena/move.ts'
import { mountArenaJoystick } from '../../../web/arcade/arena/joystick.ts'

declare global {
  interface Window {
    arenaProbe: {
      sent: { action: ArenaMoveAction; at: number }[]
      active(active: boolean): void
      cancel(): void
      dispose(): void
    }
  }
}

const sent: Window['arenaProbe']['sent'] = []
const joystick = mountArenaJoystick(document.querySelector('main')!, (action) =>
  sent.push({ action, at: performance.now() }),
)
const frame: ArcadeFrame = {
  roundId: 'arena',
  stageId: '1',
  revision: 1,
  elapsedMs: 0,
  public: {},
  personal: { data: {}, enabled: true, lastSeq: 0 },
}
window.arenaProbe = {
  sent,
  active: (active) => joystick.update(frame, { active, elapsedMs: () => 0, players: [] }),
  cancel: () => joystick.cancel?.(),
  dispose: () => joystick.dispose(),
}
window.arenaProbe.active(true)
