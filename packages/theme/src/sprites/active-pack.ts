import type { SpritePack } from '@afterparty/sprites'
import { useSyncExternalStore } from 'react'

/**
 * The sprite pack selected for the running session (or null). Set by the web app once the pack
 * is fetched; read by StickFigure (DOM) and ensureFigureTexture (Phaser).
 */
let active: SpritePack | null = null
const listeners = new Set<() => void>()

export function setActiveSpritePack(pack: SpritePack | null): void {
  if (active === pack) return
  active = pack
  for (const fn of [...listeners]) fn()
}

export function getActiveSpritePack(): SpritePack | null {
  return active
}

/** Calls `fn` on every change; returns the unsubscribe function. */
export function subscribeSpritePack(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useActiveSpritePack(): SpritePack | null {
  return useSyncExternalStore(subscribeSpritePack, getActiveSpritePack, getActiveSpritePack)
}
