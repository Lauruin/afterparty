import {
  Countdown,
  colors,
  ExplanationNote,
  fitFocus,
  focusBox,
  type HostProps,
  type SlideOverlay,
  SlideView,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { SpotView } from './logic.ts'

const k = (key: string) => `mode.spot-the-mistake.${key}`

/** The marks use one "marker correction" style, so the altered block does not stand out. */
export function spotOverlays(view: SpotView): SlideOverlay[] {
  const reveal = view.reveal
  return view.marks.map((m, i) => ({
    key: `m${i}`,
    bbox: m.bbox,
    kind: 'marker',
    label: m.letter,
    text: reveal && reveal.target === i ? reveal.original : m.text,
    fontSize: m.fontSize,
    state: reveal ? (reveal.target === i ? 'correct' : 'normal') : 'normal',
  }))
}

export default function SpotHost(props: HostProps<SpotView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, slideUrl, sound, accent, players } = props
  const last = useRef('')
  useEffect(() => {
    if (last.current === phase) return
    last.current = phase
    if (phase === 'reveal') sound('reveal')
    if (phase === 'look') sound('whoosh')
  }, [phase, sound])
  if (!view) return null
  const reveal = view.reveal
  const overlays = spotOverlays(view)
  if (reveal) {
    const target = view.marks[reveal.target]
    if (target) overlays.push({ key: 'circle', bbox: target.bbox, kind: 'circle', state: 'wrong' })
  }
  const union = focusBox(
    view.marks.map((m) => m.bbox),
    0.2,
  )
  const zoom = fitFocus(union && union[2] * union[3] < 0.35 ? union : null, view.aspect, 1.6)
  const f = zoom ?? [0, 0, 1, 1]
  const width = Math.min(reveal ? 1100 : 1760, (reveal ? 760 : 840) * view.aspect * (f[2] / f[3]))
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '36px 80px',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 32 }}>
        <span style={{ color: accent }}>
          {t(k('taskOf'), { n: view.index + 1, total: view.total })}
        </span>
        <span>
          {phase === 'look'
            ? t(k('picked'), {
                count: view.picked,
                total: players.filter((p) => p.connected).length,
              })
            : t(k('question'))}
        </span>
        <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
      </div>
      <div style={{ display: 'flex', gap: 32, alignItems: 'flex-start', justifyContent: 'center' }}>
        <div style={{ width, flex: 'none' }}>
          <SlideView
            src={slideUrl(view.slide)}
            aspect={view.aspect}
            overlays={overlays}
            focus={zoom}
          />
        </div>
        {reveal ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ fontSize: 40 }}>
              {view.marks.map((m, i) => (
                <div
                  key={m.letter}
                  style={{ color: i === reveal.target ? colors.correct : undefined }}
                >
                  {m.letter}: {reveal.counts[i] ?? 0} {i === reveal.target ? '✓' : ''}
                </div>
              ))}
            </div>
            <ExplanationNote text={reveal.explanation} />
          </div>
        ) : null}
      </div>
      {phase === 'look' ? (
        <h1 style={{ fontSize: 48, textAlign: 'center' }}>{t(k('question'))}</h1>
      ) : null}
    </div>
  )
}
