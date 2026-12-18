import { type ReactNode, useEffect, useState } from 'react'

export const STAGE_W = 1920
export const STAGE_H = 1080

/**
 * The host screen is laid out on a fixed 1920×1080 stage and scaled to fit the window, so the
 * projector rules (font sizes at 1080p) hold at any resolution, e.g. 1280×720.
 */
export function Stage({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const update = () =>
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: STAGE_W,
          height: STAGE_H,
          flex: 'none',
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
          position: 'relative',
        }}
      >
        {children}
      </div>
    </div>
  )
}
