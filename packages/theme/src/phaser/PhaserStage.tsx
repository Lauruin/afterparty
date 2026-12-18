import Phaser from 'phaser'
import { useEffect, useRef } from 'react'

/**
 * Mounts a Phaser 4 game for a mode's host view (T2.1, `hostRenderer: 'phaser'`).
 * The scene is created once; feed it data through a Bus (see `createBus`), not through props.
 * The canvas is transparent so DOM text (prompts, options) can sit on top or below.
 */
export function PhaserStage({
  scene,
  width = 1920,
  height = 1080,
  style,
}: {
  /** Called once on mount. */
  scene: () => Phaser.Scene
  width?: number
  height?: number
  style?: React.CSSProperties
}) {
  const parent = useRef<HTMLDivElement>(null)
  const sceneFactory = useRef(scene)
  useEffect(() => {
    const el = parent.current
    if (!el) return
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: el,
      width,
      height,
      transparent: true,
      banner: false,
      antialias: true,
      // The host stage is already scaled with a CSS transform (apps/web Stage), so the canvas
      // keeps its 1920×1080 CSS size; Phaser's own FIT scaling would shrink it twice.
      scale: { mode: Phaser.Scale.NONE },
      canvasStyle: 'width: 100%; height: 100%; display: block;',
      scene: sceneFactory.current(),
    })
    return () => game.destroy(true)
  }, [width, height])
  return <div ref={parent} style={{ position: 'absolute', inset: 0, ...style }} />
}
