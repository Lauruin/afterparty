import {
  Countdown,
  colors,
  ExplanationNote,
  fitFocus,
  focusBox,
  type HostProps,
  SketchBox,
  type SlideOverlay,
  SlideView,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { LabelView } from './logic.ts'

const k = (key: string) => `mode.label-it.${key}`

export default function LabelHost(props: HostProps<LabelView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, slideUrl, sound, accent, players } = props
  const last = useRef('')
  useEffect(() => {
    if (last.current === phase) return
    last.current = phase
    if (phase === 'reveal') sound('reveal')
    if (phase === 'assign') sound('whoosh')
  }, [phase, sound])
  if (!view) return null
  const boxes = view.slots.map((s) => s.bbox)
  const union = focusBox(boxes)
  const zoom = fitFocus(union && union[2] * union[3] < 0.4 ? union : null, view.aspect, 1240 / 820)
  const reveal = view.reveal
  const overlays: SlideOverlay[] = view.slots.map((s, i) =>
    reveal
      ? {
          key: `s${i}`,
          bbox: s.bbox,
          kind: 'text',
          text: view.chips[reveal.solution[i] ?? -1] ?? '',
          label: String(i + 1),
          state: 'correct',
          fontSize: s.fontSize,
        }
      : { key: `s${i}`, bbox: s.bbox, kind: 'slot', label: String(i + 1) },
  )
  const f = zoom ?? [0, 0, 1, 1]
  const maxW = 1240
  const maxH = 820
  const width = Math.min(maxW, maxH * view.aspect * (f[2] / f[3]))
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '36px 60px',
        gap: 20,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 32 }}>
        <span style={{ color: accent }}>
          {t(k('taskOf'), { n: view.index + 1, total: view.total })}
        </span>
        {phase === 'study' ? <span>{t(k('study'))}</span> : null}
        {phase === 'assign' ? (
          <span>
            {t(k('submitted'), {
              count: view.submitted,
              total: players.filter((p) => p.connected).length,
            })}
          </span>
        ) : null}
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      <div style={{ display: 'flex', gap: 32, flex: 1, alignItems: 'flex-start' }}>
        <div style={{ width, flex: 'none' }}>
          <SlideView
            src={slideUrl(view.slide)}
            aspect={view.aspect}
            overlays={overlays}
            focus={zoom}
          />
          {reveal ? (
            <div
              style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 12, fontSize: 28 }}
            >
              {view.slots.map((_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: slot numbers are stable
                <span key={i}>
                  {i + 1}: {t(k('correctPerSlot'), { count: reveal.correctPerSlot[i] ?? 0 })}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {reveal ? (
            <ExplanationNote text={reveal.explanation} />
          ) : (
            view.chips.map((chip, i) => (
              <SketchBox
                // biome-ignore lint/suspicious/noArrayIndexKey: chips are fixed for the item
                key={i}
                seed={`chip${i}`}
                shadow
                style={{ padding: '10px 18px', fontSize: 34, background: colors.card }}
              >
                {chip}
              </SketchBox>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
