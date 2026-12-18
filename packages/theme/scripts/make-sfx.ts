/**
 * Generates the theme's sound effects as small mono WAV files (own work, no third-party audio).
 * Run: pnpm --filter @afterparty/theme make-sfx
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const RATE = 22050
type Synth = (t: number, dur: number) => number

function wav(samples: Float32Array): Buffer {
  const data = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] ?? 0))
    data.writeInt16LE(Math.round(v * 32767), i * 2)
  }
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

let seed = 7
const noise = () => {
  seed = (seed * 16807) % 2147483647
  return (seed / 2147483647) * 2 - 1
}

function render(dur: number, fn: Synth, gain = 0.6): Float32Array {
  const n = Math.round(dur * RATE)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    const fadeIn = Math.min(1, t / 0.005)
    const fadeOut = Math.min(1, (dur - t) / 0.03)
    out[i] = fn(t, dur) * gain * fadeIn * fadeOut
  }
  return out
}

const sine = (f: number, t: number) => Math.sin(2 * Math.PI * f * t)
const tri = (f: number, t: number) => (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * f * t))
const env = (t: number, d: number) => Math.exp(-t / d)

const notes =
  (freqs: number[], step: number, decay: number): Synth =>
  (t) => {
    let v = 0
    freqs.forEach((f, i) => {
      const s = t - i * step
      if (s >= 0) v += tri(f, s) * env(s, decay)
    })
    return v / 1.5
  }

const sounds: Record<string, [number, Synth]> = {
  tick: [0.06, (t) => noise() * env(t, 0.008) + sine(1800, t) * env(t, 0.01)],
  correct: [0.45, notes([660, 880], 0.11, 0.12)],
  wrong: [0.4, (t) => (tri(150, t) + tri(155, t)) * 0.5 * env(t, 0.2)],
  reveal: [0.7, notes([523, 659, 784], 0.08, 0.25)],
  whoosh: [0.45, (t, d) => noise() * Math.sin((Math.PI * t) / d) * 0.7],
  fall: [0.8, (t) => tri(700 * Math.exp(-t * 2.2), t) * env(t, 0.5)],
  hit: [0.25, (t) => (sine(90 * Math.exp(-t * 6), t) + noise() * env(t, 0.02)) * env(t, 0.1)],
  victory: [1.2, notes([523, 659, 784, 1047], 0.13, 0.35)],
  join: [0.18, (t) => sine(500 + 900 * t * 5, t) * env(t, 0.06)],
}

const dir = join(import.meta.dirname, '..', 'assets', 'sfx')
for (const [name, [dur, fn]] of Object.entries(sounds)) {
  const file = join(dir, `${name}.wav`)
  writeFileSync(file, wav(render(dur, fn)))
  console.log(`wrote ${file}`)
}
