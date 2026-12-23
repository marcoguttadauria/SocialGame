// Original instrumental for ZeroChiacchiere, available under CC0 1.0.
// Every voice is synthesized without samples.
const chords = [
  [45, 57, 60, 64, 67], // Am7
  [41, 57, 60, 64, 65], // Fmaj7
  [48, 55, 59, 62, 64], // Cmaj9
  [43, 55, 57, 62, 65], // G9sus4
]
const motifs = [
  [[0.5, 76], [2, 72], [3, 74]],
  [[1, 72], [2.5, 69]],
  [[0.5, 71], [1.5, 74], [3, 76]],
  [[1, 74], [2.5, 69]],
]
const beat = 60 / 82
const rate = 22050
const tau = 2 * Math.PI

function renderTrack(context: AudioContext) {
  const bars = 16
  const track = context.createBuffer(2, Math.round(bars * 4 * beat * rate), rate)
  const left = track.getChannelData(0)
  const right = track.getChannelData(1)

  function note(midi: number, at: number, length: number, level: number, attack: number, pan: number) {
    let position = Math.round(at * beat * rate) % track.length
    const frequency = tau * 440 * 2 ** ((midi - 69) / 12)
    const leftGain = level * Math.sqrt((1 - pan) / 2)
    const rightGain = level * Math.sqrt((1 + pan) / 2)
    for (let frame = 0; frame < Math.round(length * rate); frame++) {
      const t = frame / rate
      const envelope = Math.min(1, t / attack, (length - t) / 0.3) * Math.exp(-1.7 * t / length)
      const phase = t * frequency
      const tone = envelope * (Math.sin(phase) + 0.18 * Math.sin(2 * phase) + 0.04 * Math.sin(3 * phase))
      left[position] += tone * leftGain
      right[position] += tone * rightGain
      if (++position === track.length) position = 0
    }
  }

  for (let bar = 0; bar < bars; bar++) {
    const [bass, ...chord] = chords[bar % chords.length]
    const start = 4 * bar
    note(bass, start, 2.1, 0.12, 0.05, 0)
    note(bass + 12, start + 2.75, 0.85, 0.045, 0.04, 0)
    for (const [voice, pitch] of chord.entries())
      note(pitch, start + voice * 0.035, 3.25, 0.055, 0.24, (voice - 1.5) * 0.28)
    for (const [at, pitch] of motifs[(bar + Math.floor(bar / 4)) % motifs.length]) {
      note(pitch, start + at, 1.1, 0.047, 0.025, -0.23)
      note(pitch, start + at + 0.62, 0.85, 0.014, 0.025, 0.42)
    }
  }
  return track
}

export function createBackgroundMusic(context: AudioContext) {
  const gain = context.createGain()
  gain.gain.value = 0
  gain.connect(context.destination)
  let playing = false
  let source: AudioBufferSourceNode | undefined

  return (play: boolean) => {
    if (play === playing) return
    playing = play
    if (play && !source) {
      source = context.createBufferSource()
      source.buffer = renderTrack(context)
      source.loop = true
      source.connect(gain)
      source.start()
    }
    gain.gain.setTargetAtTime(play ? 0.32 : 0, context.currentTime, play ? 0.16 : 0.025)
  }
}
