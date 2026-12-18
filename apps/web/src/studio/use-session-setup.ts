import { useApplyTheme } from '@afterparty/theme'
import { useState } from 'react'
import { useSpriteChoice } from './SpritePackSelect.tsx'
import { DEFAULT_FLAGS, type SessionFlags, type TimeScale } from './session-body.ts'
import { useThemeChoice } from './ThemeSelect.tsx'

/** All the settings of the "Start a game" page; previews the chosen theme (T7.17). */
export function useSessionSetup() {
  const [kind, setKind] = useState<'auto' | 'manual'>('auto')
  const [duration, setDuration] = useState(12)
  const [rounds, setRounds] = useState<string[]>([])
  const [timeScale, setTimeScale] = useState<TimeScale>(1)
  const [flags, setFlags] = useState<SessionFlags>(DEFAULT_FLAGS)
  const [slideText, setSlideText] = useState('')
  const spriteChoice = useSpriteChoice()
  const themeChoice = useThemeChoice()
  useApplyTheme(themeChoice.value)
  const setFlag = (key: keyof SessionFlags, on: boolean) => setFlags((f) => ({ ...f, [key]: on }))
  return {
    kind,
    setKind,
    duration,
    setDuration,
    rounds,
    setRounds,
    timeScale,
    setTimeScale,
    flags,
    setFlag,
    slideText,
    setSlideText,
    spriteChoice,
    themeChoice,
  }
}

export type SessionSetup = ReturnType<typeof useSessionSetup>
