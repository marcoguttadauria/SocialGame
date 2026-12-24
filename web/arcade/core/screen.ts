const colors = ['#d3ff63', '#86daff', '#e5b3ff', '#ffbc80', '#ff87ad', '#97f7c7']
const symbols = ['●', '▲', '■', '◆', '✚', '✦', '✿', '★']
export type ArcadePose = 'idle' | 'push' | 'impact' | 'win' | 'lose'

export function drawArcadeAvatar(
  ctx: CanvasRenderingContext2D,
  avatar: number,
  name: string,
  x: number,
  y: number,
  pose: ArcadePose = 'idle',
  portrait?: HTMLImageElement,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = colors[avatar % colors.length]
  ctx.beginPath()
  ctx.arc(0, pose === 'win' ? -7 : 0, pose === 'impact' ? 21 : 25, 0, Math.PI * 2)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#17171d'
  ctx.font = 'bold 23px system-ui'
  if (portrait?.naturalWidth) {
    ctx.save()
    ctx.clip()
    ctx.drawImage(portrait, -25, pose === 'win' ? -32 : -25, 50, 50)
    ctx.restore()
  } else ctx.fillText(symbols[avatar % symbols.length], pose === 'push' ? 6 : 0, pose === 'win' ? -7 : 0)
  ctx.fillStyle = pose === 'lose' ? '#bcbcc8' : '#fffbed'
  ctx.font = 'bold 19px system-ui'
  ctx.fillText(name, 0, 48, 130)
  ctx.restore()
}

export const arcadeScreenSize = { width: 1280, height: 720 }

export function createArcadeSound() {
  let audio: AudioContext | undefined
  const playing = new Set<OscillatorNode>()
  return {
    unlock() {
      if (!window.AudioContext) return
      audio ??= new AudioContext()
      void audio.resume().catch(() => {})
    },
    play() {
      if (!audio || audio.state !== 'running') return
      const time = audio.currentTime
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      tone.frequency.setValueAtTime(660, time)
      tone.frequency.setValueAtTime(880, time + 0.06)
      gain.gain.setValueAtTime(0.055, time)
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15)
      tone.connect(gain).connect(audio.destination)
      playing.add(tone)
      tone.onended = () => {
        playing.delete(tone)
        tone.disconnect()
        gain.disconnect()
      }
      tone.start(time)
      tone.stop(time + 0.16)
    },
    stop() {
      for (const tone of playing) tone.stop()
      playing.clear()
    },
  }
}
