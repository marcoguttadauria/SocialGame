import assert from 'node:assert/strict'
import defaults from '../../../config.default.json' with { type: 'json' }
import { Room } from '../../../src/room.ts'
import type { ArcadeInput } from '../../../src/arcade/core/session.ts'
import { fixedRandomness } from '../core/harness.ts'
import { arenaGame, fixtureDuration } from './fixture.ts'

const start = 10_000
const duration = fixtureDuration * 1000
const controllerCount = 16
const repetitions = 3

function distribution(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b)
  const percentile = (fraction: number) =>
    Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(3))
  return { p50: percentile(0.5), p95: percentile(0.95) }
}

function createRoom() {
  const room = new Room(structuredClone(defaults), fixedRandomness(), arenaGame)
  const roster = Array.from({ length: controllerCount }, (_, i) => room.join(`Telefono ${i + 1}`))
  room.startTest(arenaGame.key, start, true)
  for (const { id } of roster) room.ready(id, start)
  assert.equal(room.phase, 'PHASE_PLAY')
  return { room, roster }
}

type Event = { ms: number } & (
  | { kind: 'sample' | 'offline' | 'online' }
  | { kind: 'move'; index: number; gesture: number; seq: number }
)

for (const rttMs of [30, 120, 250]) {
  const visual = []
  const confirmation = []
  const processing = []
  const restore = []
  let bytes = 0
  let graphicTicks = 0
  let motionSamples = 0
  for (let round = 0; round < repetitions; round++) {
    let { room, roster } = createRoom()
    const journal: Event[] = []
    const timeline: Event[] = [
      { ms: 750, kind: 'offline' },
      { ms: 1150, kind: 'online' },
    ]
    for (let ms = 100; ms < duration; ms += 100) timeline.push({ ms, kind: 'sample' })
    for (let seq = 1; seq <= 16; seq++) {
      for (let index = 0; index < controllerCount; index++) {
        const gesture = (seq - 1) * 100 + index * 5 + round
        const ms = gesture + rttMs / 2
        if (index === 0 && gesture >= 750 - rttMs / 2 && gesture < 1150) continue
        timeline.push({ kind: 'move', ms, index, gesture, seq })
      }
    }

    function apply(event: Event) {
      const now = start + event.ms
      room.tick(now)
      const first = roster[0]
      if (event.kind === 'offline') return room.disconnect(first.id, now)
      if (event.kind === 'online') return room.resume(first.token, now)
      if (event.kind !== 'move') return
      const { id } = roster[event.index]
      const { roundId, stageId } = room.view(id).question!.arcade!
      const input: ArcadeInput = {
        roundId,
        stageId,
        seq: event.seq,
        action: { type: 'move', x: event.index % 2 ? -100 : 100, y: 0 },
      }
      assert.equal(room.arcadeInput(id, input, now), true)
      const ack = room.arcadeMessage(id, false)!
      assert.equal(ack.personal?.lastSeq, event.seq)
    }

    function countFrames() {
      for (const id of [undefined, ...room.active.map(({ id }) => id)])
        bytes += Buffer.byteLength(JSON.stringify(room.arcadeMessage(id, !id)))
    }

    for (const event of timeline.sort((a, b) => a.ms - b.ms)) {
      const started = performance.now()
      apply(event)
      const cpuMs = performance.now() - started
      processing.push(cpuMs)
      journal.push(event)
      if (event.kind === 'move') {
        confirmation.push(event.ms + cpuMs + rttMs / 2 - event.gesture)
        const nextSample = (Math.floor(event.ms / 100) + 1) * 100
        const onScreen = Math.max(nextSample + rttMs / 2, nextSample + 100)
        visual.push(Math.ceil((onScreen * 60) / 1000) * (1000 / 60) - event.gesture)
        countFrames()
      }
      if (event.kind === 'sample') {
        motionSamples++
        graphicTicks++
        countFrames()
      }
      if (event.kind === 'sample' && event.ms === 1000) {
        const checkpoint = room.view()
        const began = performance.now()
        ;({ room, roster } = createRoom())
        for (const past of journal) apply(past)
        restore.push(performance.now() - began)
        assert.deepEqual(room.view(), checkpoint)
      }
    }
    room.tick(start + duration)
    assert.equal(room.phase, 'PHASE_REVEAL')
  }
  console.log(
    JSON.stringify({
      rttMs,
      controllers: controllerCount,
      rounds: repetitions,
      commands: confirmation.length,
      confirmationMs: distribution(confirmation),
      sampleShownAt60HzMs: distribution(visual),
      roomEventCpuMs: distribution(processing),
      restoreRoomMs: distribution(restore),
      f0FrameJsonBytesPerSecond: Math.round(bytes / ((repetitions * duration) / 1000)),
      f0MotionSamples: motionSamples,
      f0GraphicTickEvents: graphicTicks,
    }),
  )
}
