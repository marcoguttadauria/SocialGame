import {
  appendFileSync,
  existsSync,
  readFileSync,
  renameSync,
  truncateSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { validate, type Config, type GameRandomness } from './config.ts'
import type { ArcadeGame } from './arcade/core/round.ts'
import { MatchJournal, type Checkpoint, type MatchEvent } from './match-journal.ts'

type Start = { cfg: Config; lobby: Checkpoint; event: MatchEvent }

export function localMatch(
  cfg: Config,
  file?: string,
  options?: { game?: ArcadeGame; randomness?: GameRandomness },
) {
  let saved = false
  let writable = true
  let warning: string | undefined
  function write(operation: () => void) {
    try {
      operation()
    } catch {
      writable = false
      warning = 'Salvataggio non disponibile. La partita continua solo in memoria.'
      console.warn(warning)
    }
  }
  let lastTime = 0

  function record(event: MatchEvent, lobby?: Checkpoint) {
    if (!file) return
    if (!journal.room.playing) {
      if (saved) write(() => unlinkSync(file))
      saved = false
      return
    }
    if (lobby) {
      const start: Start = { cfg: journal.room.cfg, lobby, event }
      writable = true
      warning = undefined
      write(() => {
        writeFileSync(file + '.tmp', JSON.stringify(start) + '\n', { mode: 0o600, flush: true })
        renameSync(file + '.tmp', file)
        saved = true
      })
    } else if (writable && saved) {
      write(() => appendFileSync(file, JSON.stringify(event) + '\n'))
    }
    lastTime = event.time
  }

  let journal = new MatchJournal(cfg, record, options)
  function recover(file: string) {
    const data = readFileSync(file, 'utf8')
    // A crash mid-write can leave one uncommitted line. Never append to it.
    const committed = data.slice(0, data.lastIndexOf('\n') + 1)
    const [header, ...lines] = committed.trimEnd().split('\n')
    const { cfg: original, lobby, event } = JSON.parse(header) as Start
    // Older local saves predate these games.
    original.games.secret_hitler ??= cfg.games.secret_hitler
    original.games.deception ??= cfg.games.deception
    original.games.codenames ??= cfg.games.codenames
    journal = new MatchJournal(validate(original), record, options)
    journal.room.restoreCheckpoint(lobby)
    journal.replay(event)
    lastTime = event.time
    for (const line of lines) {
      const entry: MatchEvent | number = JSON.parse(line)
      if (typeof entry !== 'number') journal.replay(entry)
      lastTime = typeof entry === 'number' ? entry : entry.time
    }
    if (!journal.room.playing) throw new Error('Partita non recuperabile.')
    if (committed !== data) truncateSync(file, Buffer.byteLength(committed))
    saved = true
    journal.run({ type: 'restart' }, lastTime)
  }

  if (file && existsSync(file)) {
    try {
      recover(file)
    } catch {
      // Do not overwrite an unreadable save until the host starts a new match.
      journal = new MatchJournal(cfg, record, options)
      saved = false
      warning = 'Salvataggio illeggibile. Avviando una nuova partita lo sostituirai.'
      console.warn(warning)
    }
  }

  function heartbeat(now: number) {
    if (
      file &&
      writable &&
      saved &&
      journal.room.deadline &&
      journal.room.pausedAt === null &&
      now - lastTime >= 500
    ) {
      write(() => appendFileSync(file, now + '\n'))
      lastTime = now
    }
  }
  return { room: journal.room, run: journal.run.bind(journal), heartbeat, warning: () => warning }
}
