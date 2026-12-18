import { type RefObject, useLayoutEffect, useState } from 'react'

/** Exact content-box size of an element in CSS px (the theme's `useSize` rounds to 4 px). */
export function useBoxSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [box, setBox] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const width = Math.floor(el.clientWidth)
      const height = Math.floor(el.clientHeight)
      setBox((b) => (b.width === width && b.height === height ? b : { width, height }))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return box
}

/** Largest whole zoom factor (>= 1, <= `max`) at which a `size` px square fits the box. */
export function fitScale(box: { width: number; height: number }, size: number, max = 24): number {
  return Math.max(1, Math.min(max, Math.floor(Math.min(box.width, box.height) / size)))
}
