import { SPRITE_ID_RE } from '@afterparty/sprites'
import { preloadSpritePack, setActiveSpritePack } from '@afterparty/theme'
import { useEffect } from 'react'
import { isRetryable, retryDelayMs } from './load-retry.ts'

/**
 * Loads the sprite pack named by the room state (`spritePack`, '' = none) and makes it the
 * active pack for StickFigure and the Phaser figure textures. The pack is activated only after
 * every frame image has been decoded, so Phaser scenes never see a half-loaded pack. Clears the
 * active pack when the id goes away and on unmount. Failures retry with a capped backoff (and
 * again when the tab becomes visible or the network returns) unless the pack is gone or invalid;
 * until it loads the stick figures stay.
 *
 * The API module (it validates with Zod) is imported lazily so the phone's entry chunk stays
 * small and only sessions that use a pack pay for it.
 */
export function useSessionSprites(packId: string | undefined): void {
  useEffect(() => {
    if (!packId || !SPRITE_ID_RE.test(packId)) {
      setActiveSpritePack(null)
      return
    }
    let cancelled = false
    let done = false
    let running = false
    let attempt = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    const clearTimer = () => {
      if (timer) clearTimeout(timer)
      timer = null
    }
    const load = () => {
      if (cancelled || done || running) return
      clearTimer()
      running = true
      import('./sprites-api.ts')
        .then(({ getSprite }) => getSprite(packId))
        .then(async (pack) => {
          await preloadSpritePack(pack)
          if (cancelled) return
          done = true
          setActiveSpritePack(pack)
        })
        .catch((e: unknown) => {
          if (cancelled || !isRetryable(e)) return
          timer = setTimeout(load, retryDelayMs(attempt++))
        })
        .finally(() => {
          running = false
        })
    }
    // A phone that comes back from the lock screen or a dead spot should not wait for the timer.
    const nudge = () => {
      if (document.visibilityState === 'hidden') return
      attempt = 0
      load()
    }
    document.addEventListener('visibilitychange', nudge)
    window.addEventListener('online', nudge)
    load()
    return () => {
      cancelled = true
      clearTimer()
      document.removeEventListener('visibilitychange', nudge)
      window.removeEventListener('online', nudge)
      setActiveSpritePack(null)
    }
  }, [packId])
}
