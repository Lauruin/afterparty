import {
  Countdown,
  colors,
  type HostProps,
  SketchBox,
  TapedSlide,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { StandView } from './logic.ts'

const k = (key: string) => `mode.where-do-you-stand.${key}`

/** Doodled histogram: one hachured bar per bucket, the average as a marker line. */
function Histogram({
  buckets,
  average,
  accent,
}: {
  buckets: number[]
  average: number | null
  accent: string
}) {
  const { t } = useTranslation()
  const max = Math.max(1, ...buckets)
  const H = 360
  return (
    <div style={{ position: 'relative', height: H + 60 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: H }}>
        {buckets.map((n, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed buckets
            key={i}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
            }}
          >
            {n > 0 ? <div style={{ textAlign: 'center', fontSize: 28 }}>{n}</div> : null}
            {n > 0 ? (
              <SketchBox
                seed={`bar${i}`}
                fill={accent}
                fillStyle="hachure"
                style={{ height: Math.max(12, (n / max) * (H - 40)) }}
              />
            ) : (
              <div style={{ height: 4, borderBottom: `3px solid ${colors.ink}` }} />
            )}
          </div>
        ))}
      </div>
      {average !== null ? (
        <div
          style={{
            position: 'absolute',
            left: `${average}%`,
            top: 0,
            height: H,
            borderLeft: `4px dashed ${colors.ink}`,
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: -40,
              left: 8,
              fontSize: 26,
              whiteSpace: 'nowrap',
              background: colors.paper,
            }}
          >
            ▼ {t(k('average'))}
          </span>
        </div>
      ) : null}
    </div>
  )
}

export default function StandHost(props: HostProps<StandView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.statement)
  const lastPhase = useRef('')
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'place') sound('whoosh')
    if (phase === 'show') sound('reveal')
  }, [phase, sound])
  if (!view) return null
  const connected = players.filter((p) => p.connected).length
  const show = phase === 'show' ? view.show : null

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '48px 80px',
        gap: 24,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 32, color: accent }}>
          {t(k('itemOf'), { n: view.index + 1, total: view.total })}
        </span>
        {phase === 'place' ? (
          <span style={{ fontSize: 32 }}>
            {t(k('placed'), { count: view.placed, total: connected })}
          </span>
        ) : null}
        {phase === 'place' ? (
          <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
        ) : (
          <span />
        )}
      </div>
      <h1 style={{ fontSize: phase === 'place' ? 68 : 50, margin: 0, textAlign: 'center' }}>
        “{view.statement}”
      </h1>
      {phase === 'place' ? (
        <p style={{ fontSize: 40, textAlign: 'center', margin: 'auto 0' }}>{t(k('placeHint'))}</p>
      ) : null}
      {show ? (
        <div style={{ display: 'flex', gap: 40, flex: 1 }}>
          <div style={{ flex: 3, paddingTop: 48 }}>
            {show.average === null ? (
              <p style={{ fontSize: 36 }}>{t(k('nobody'))}</p>
            ) : (
              <Histogram buckets={show.buckets} average={show.average} accent={accent} />
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 34 }}>
              <span>← {view.leftLabel}</span>
              <span>{view.rightLabel} →</span>
            </div>
          </div>
          <div style={{ flex: 2, display: 'flex', flexDirection: 'column', gap: 20 }}>
            <SketchBox seed="talk" fill={colors.note} fillStyle="solid" style={{ padding: 24 }}>
              <div style={{ fontSize: 30 }}>{t(k('talk'))}</div>
              <div style={{ fontSize: 40, lineHeight: 1.2 }}>{show.discussionPrompt}</div>
            </SketchBox>
            <TapedSlide src={slideUrl(show.slide)} width="100%" />
            <div style={{ fontSize: 24, color: colors.muted }}>{t(k('next'))}</div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
