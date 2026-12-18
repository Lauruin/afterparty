import { Howl } from 'howler'
import type { SoundName } from './mode-ui.ts'

/** Sound effects for the host screen (T2.5). Information never relies on sound. */
const urls: Record<SoundName, string> = {
  tick: new URL('../assets/sfx/tick.wav', import.meta.url).href,
  correct: new URL('../assets/sfx/correct.wav', import.meta.url).href,
  wrong: new URL('../assets/sfx/wrong.wav', import.meta.url).href,
  reveal: new URL('../assets/sfx/reveal.wav', import.meta.url).href,
  whoosh: new URL('../assets/sfx/whoosh.wav', import.meta.url).href,
  fall: new URL('../assets/sfx/fall.wav', import.meta.url).href,
  hit: new URL('../assets/sfx/hit.wav', import.meta.url).href,
  victory: new URL('../assets/sfx/victory.wav', import.meta.url).href,
  join: new URL('../assets/sfx/join.wav', import.meta.url).href,
}

const MUTE_KEY = 'afterparty.muted'
const cache = new Map<SoundName, Howl>()
let muted = readMuted()
const listeners = new Set<(muted: boolean) => void>()

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(value: boolean): void {
  muted = value
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    // ignore
  }
  for (const fn of listeners) fn(value)
}

export function onMuteChange(fn: (muted: boolean) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function playSound(name: SoundName, volume = 0.6): void {
  if (muted) return
  let h = cache.get(name)
  if (!h) {
    h = new Howl({ src: [urls[name]], volume })
    cache.set(name, h)
  }
  h.play()
}
