import { type RefObject, useEffect } from 'react'

/** DOM-only: paint an RGBA buffer into a `size` x `size` canvas (crisp, one canvas pixel per sprite pixel). */
export function usePaintBuffer(
  ref: RefObject<HTMLCanvasElement | null>,
  data: Uint8ClampedArray | undefined,
  size: number,
): void {
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, size, size)
    if (!data || data.length !== size * size * 4) return
    const image = ctx.createImageData(size, size)
    image.data.set(data)
    ctx.putImageData(image, 0, 0)
  }, [ref, data, size])
}
