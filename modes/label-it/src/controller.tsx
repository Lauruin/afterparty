import {
  type ControllerProps,
  colors,
  focusBox,
  PhoneStatus,
  SketchButton,
  type SlideOverlay,
  SlideThumb,
} from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LabelPrivate, LabelView } from './logic.ts'

const k = (key: string) => `mode.label-it.${key}`

export default function LabelController(props: ControllerProps<LabelView, LabelPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, slideUrl, buzz } = props
  const [chip, setChip] = useState<number | null>(null)
  if (!view) return null
  const p = priv && priv.index === view.index ? priv : null
  const overlays: SlideOverlay[] = view.slots.map((s, i) => ({
    key: `s${i}`,
    bbox: s.bbox,
    kind: 'slot',
    label: String(i + 1),
  }))
  const union = focusBox(view.slots.map((s) => s.bbox))
  const thumb = (
    <SlideThumb
      src={slideUrl(view.slide, 'small')}
      aspect={view.aspect}
      overlays={overlays}
      focus={union && union[2] * union[3] < 0.4 ? union : null}
      closeLabel={t(k('close'))}
    />
  )
  if (phase === 'study') {
    return (
      <>
        {thumb}
        <PhoneStatus kind="wait" title={t(k('lookUp'))} />
      </>
    )
  }
  if (phase === 'assign') {
    if (p?.submitted) return <PhoneStatus kind="locked" title={t(k('submittedMe'))} />
    const slots = p?.slots ?? view.slots.map(() => null)
    const slotOf = (c: number) => slots.indexOf(c)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {thumb}
        <div style={{ fontSize: 20 }}>{t(k('pickChip'))}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {view.chips.map((text, i) => {
            const at = slotOf(i)
            return (
              <SketchButton
                // biome-ignore lint/suspicious/noArrayIndexKey: chips are fixed for the item
                key={i}
                seed={`c${i}`}
                fill={chip === i ? colors.selected : at >= 0 ? colors.shadow : undefined}
                onClick={() => setChip(chip === i ? null : i)}
                aria-pressed={chip === i}
                style={{ fontSize: 18, padding: '6px 10px' }}
              >
                {at >= 0 ? `${at + 1}: ` : ''}
                {text}
              </SketchButton>
            )
          })}
        </div>
        <div style={{ fontSize: 20 }}>{t(k('pickSlot'))}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {slots.map((c, i) => (
            <SketchButton
              // biome-ignore lint/suspicious/noArrayIndexKey: slot numbers are stable
              key={i}
              seed={`n${i}`}
              disabled={chip === null && c === null}
              onClick={() => {
                buzz(20)
                send('assign', { slot: i, chip: chip ?? null })
                setChip(null)
              }}
              style={{ fontSize: 22, minHeight: 56 }}
            >
              <b>{i + 1}</b>
              {c !== null ? <div style={{ fontSize: 14 }}>{view.chips[c]}</div> : null}
            </SketchButton>
          ))}
        </div>
        <SketchButton
          seed="submit"
          size="big"
          fill={colors.correct}
          fillStyle="solid"
          onClick={() => send('submit', {})}
        >
          <span style={{ color: colors.card }}>{t(k('submit'))}</span>
        </SketchButton>
      </div>
    )
  }
  if (phase === 'reveal' && p?.result) {
    const r = p.result
    const right = r.correctSlots.filter(Boolean).length
    return (
      <PhoneStatus
        kind={r.fraction >= 1 ? 'correct' : r.fraction > 0 ? 'locked' : 'wrong'}
        title={
          r.fraction >= 1
            ? t(k('allRight'))
            : t(k('result'), { right, total: r.correctSlots.length })
        }
        detail={t(k('points'), { points: r.points })}
      />
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
