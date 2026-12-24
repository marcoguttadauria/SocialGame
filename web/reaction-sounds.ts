import { voiceBuffer } from './voice.ts'
import { validVoice } from '../src/player-media.ts'
import { createBackgroundMusic } from './background-music.ts'

// Sintesi mono a frequenza fissa, indipendente dalla scheda audio del Mac.
const rate = 24000
const tau = 2 * Math.PI
const noise = () => Math.random() * 2 - 1

function mix(samples: Float32Array, start: number, duration: number, sample: (t: number) => number) {
  const offset = Math.round(start * rate)
  const length = Math.min(samples.length - offset, Math.round(duration * rate))
  for (let i = 0; i < length; i++) samples[offset + i] += sample(i / rate)
}

function boo() {
  const samples = new Float32Array(rate * 1.4)
  // Voci sfalsate, con le risonanze della «u» e un calo di tono verso la fine.
  for (let voice = 0; voice < 12; voice++) {
    const pitch = 110 + voice * 8 + noise() * 3
    const duration = 1.05 + noise() * 0.13
    let phase = 0
    mix(samples, Math.random() * 0.2, duration, (t) => {
      const progress = t / duration
      const vibrato = 0.018 * Math.sin(tau * (4 + voice * 0.12) * t)
      phase += (tau * pitch * (1.12 + vibrato - 0.29 * progress ** 2)) / rate
      const mouth = Math.sin(phase) + 1.1 * Math.sin(2 * phase) + 0.22 * Math.sin(5 * phase)
      const envelope = Math.min(1, t / 0.09, (duration - t) / 0.28)
      return envelope * (mouth + 0.04 * noise())
    })
  }
  return samples
}

function fart() {
  const samples = new Float32Array(rate * 0.78)
  let phase = 0
  let rumble = 0
  mix(samples, 0, 0.78, (t) => {
    // Impulsi irregolari sempre più distanziati, con un ultimo sbuffo.
    const pitch = 88 - 64 * t + 10 * Math.sin(42 * t) + 16 * noise()
    phase += (tau * pitch) / rate
    rumble += 0.26 * (noise() - rumble)
    const flutter = (0.5 + 0.5 * Math.cos(phase)) ** 4
    const buzz = Math.sin(3 * phase) + 0.5 * Math.sin(6 * phase) + 2.5 * rumble
    const puff = t < 0.55 ? (0.55 - t) / 0.15 : (t - 0.59) / 0.02
    return Math.max(0, Math.min(1, t / 0.01, puff, (0.78 - t) / 0.12)) * flutter * buzz
  })
  return samples
}

function slowClap() {
  const samples = new Float32Array(rate * 1.28)
  for (const start of [0, 0.46, 0.94]) {
    // Il contatto delle mani produce più colpi ravvicinati e una breve coda.
    let low = 0
    let high = 0
    mix(samples, start, 0.34, (t) => {
      const input = noise()
      low += 0.2 * (input - low)
      high += 0.73 * (input - high)
      const burst = t < 0.022 ? Math.exp(-360 * (t % 0.009)) : 0
      return (high - low) * (burst + 0.52 * Math.exp(-23 * t))
    })
  }
  return samples
}

function clownHorn() {
  const samples = new Float32Array(rate * 0.7)
  for (const [start, duration, pitch] of [
    [0, 0.18, 470],
    [0.24, 0.46, 350],
  ]) {
    let phase = 0
    mix(samples, start, duration, (t) => {
      const pressure = Math.min(1, t / 0.025, (duration - t) / 0.09)
      phase += (tau * pitch * (0.78 + 0.22 * pressure + 0.014 * Math.sin(55 * t))) / rate
      const reed = Math.sin(phase) + 0.55 * Math.sin(2 * phase) + 0.8 * Math.sin(3 * phase)
      return pressure * Math.tanh(1.7 * reed)
    })
  }
  return samples
}

// I colpi brevi richiedono più margine di picco dei suoni continui.
const effects = {
  booo: { render: boo, gain: 0.038 },
  scoreggia: { render: fart, gain: 0.23 },
  applauso_sarcastico: { render: slowClap, gain: 0.62 },
  clown: { render: clownHorn, gain: 0.12 },
}

export function createReactionAudio() {
  const context = new AudioContext()
  const buffers = new Map<string, AudioBuffer>()
  const playing = new Set<AudioBufferSourceNode>()
  // Più giocatori possono reagire nello stesso istante.
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.connect(context.destination)

  return {
    music: createBackgroundMusic(context),
    resume() {
      if (context.state !== 'running') void context.resume().catch(() => {})
    },
    stop() {
      for (const source of playing) source.stop()
    },
    play(key: string, samples?: string) {
      if (context.state !== 'running') return
      let buffer = buffers.get(key)
      if (key === 'voice' && validVoice(samples)) {
        buffer = voiceBuffer(context, samples)
      } else if (!buffer) {
        if (!Object.hasOwn(effects, key)) return
        const { render, gain } = effects[key as keyof typeof effects]
        const samples = render()
        buffer = context.createBuffer(1, samples.length, rate)
        const channel = buffer.getChannelData(0)
        for (let i = 0; i < samples.length; i++) channel[i] = samples[i] * gain
        buffers.set(key, buffer)
      }
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(limiter)
      playing.add(source)
      source.onended = () => playing.delete(source)
      source.start()
    },
  }
}
