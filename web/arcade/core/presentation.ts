import type { ArcadeAction, ArcadeFrame } from '../../../src/arcade/core/session.ts'
import type { Snapshot } from '../../../src/room.ts'

export interface ArcadeContext {
  players: Snapshot['players']
  active: boolean
  elapsedMs(): number
}

export interface ArcadeMount {
  update(frame: ArcadeFrame, context: ArcadeContext): void
  cancel?(): void
  dispose(): void
}

export interface ArcadePresentation {
  guide: { activity: string; duration?: string; instructions: string; scoring: string }
  art: { color: string; symbol: string }
  mountScreen(root: HTMLElement): ArcadeMount
  mountController(root: HTMLElement, send: (action: ArcadeAction) => void): ArcadeMount
}

const presentations = new Map<string, ArcadePresentation>()
export const arcadePresentation = (key: string) => presentations.get(key)
export const arcadeTestGames: [string, string][] = []

export function registerArcadePresentation(key: string, presentation: ArcadePresentation) {
  presentations.set(key, presentation)
}
