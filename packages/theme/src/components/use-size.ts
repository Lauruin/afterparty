import { type RefObject, useLayoutEffect, useState } from 'react'

/** Element size in CSS px, rounded to 4 px so rough shapes are not regenerated on every pixel. */
export function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const w = Math.round(el.offsetWidth / 4) * 4
      const h = Math.round(el.offsetHeight / 4) * 4
      setSize((s) => (s.width === w && s.height === h ? s : { width: w, height: h }))
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}
