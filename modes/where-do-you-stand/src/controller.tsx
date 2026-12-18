import {
  type ControllerProps,
  colors,
  PhoneStatus,
  SketchBox,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StandPrivate, StandView } from './logic.ts'

const k = (key: string) => `mode.where-do-you-stand.${key}`

export default function StandController(props: ControllerProps<StandView, StandPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const p = priv && view && priv.index === view.index ? priv : null
  const [value, setValue] = useState(50)
  const index = view?.index ?? -1
  useEffect(() => {
    if (index >= 0) setValue(50)
  }, [index])
  // Send at most every 250 ms while dragging; the last value counts.
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const queue = (v: number) => {
    setValue(v)
    if (sendTimer.current) return
    sendTimer.current = setTimeout(() => {
      sendTimer.current = null
    }, 250)
    send('place', { value: v, lock: false })
  }
  if (!view) return null

  if (phase === 'place') {
    if (p?.locked) return <PhoneStatus kind="locked" title={t(k('locked'))} />
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
        <SketchBox seed="stmt" style={{ padding: 14, fontSize: 24 }}>
          {view.statement}
        </SketchBox>
        <label style={{ fontSize: 20 }}>
          {t(k('sliderLabel'))}
          <input
            type="range"
            min={0}
            max={100}
            value={value}
            onChange={(e) => queue(Number(e.target.value))}
            style={{ width: '100%', minHeight: 56, accentColor: colors.defaultAccent }}
            aria-valuetext={`${value} %`}
          />
        </label>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20 }}>
          <span>← {view.leftLabel}</span>
          <span>{view.rightLabel} →</span>
        </div>
        <SketchButton
          seed="lock"
          fill={colors.correct}
          onClick={() => {
            buzz()
            send('place', { value, lock: true })
          }}
          style={{ width: '100%' }}
        >
          {t(k('lock'))}
        </SketchButton>
      </div>
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
