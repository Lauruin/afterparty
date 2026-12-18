import { useEffect, useRef } from 'react'

/**
 * Read a mode's on-screen text aloud once, when it first appears or changes (T7.11).
 * `speak` is `HostProps.speak`; pass what the host screen shows, e.g. `view?.question?.prompt`.
 */
export function useReadAloud(speak: (text: string) => void, text: string | null | undefined): void {
  const last = useRef('')
  const speakRef = useRef(speak)
  speakRef.current = speak
  useEffect(() => {
    const next = text?.trim() ?? ''
    if (next === last.current) return
    last.current = next
    if (next) speakRef.current(next)
  }, [text])
}
