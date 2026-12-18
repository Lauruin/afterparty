import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  labelBacking,
  SketchBox,
  Tick,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { PairBadge } from './controller.tsx'
import type { MatchView } from './logic.ts'

const k = (key: string) => `mode.match-up.${key}`

export default function MatchUpHost(props: HostProps<MatchView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.prompt)
  const lastPhase = useRef('')
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'match') sound('whoosh')
    if (phase === 'reveal') sound('reveal')
  }, [phase, sound])
  if (!view) return null
  const reveal = phase === 'reveal' ? view.reveal : null
  const connected = players.filter((p) => p.connected).length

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
        {phase === 'match' ? (
          <span style={{ fontSize: 32 }}>
            {t(k('submitted'), { count: view.submitted, total: connected })}
          </span>
        ) : null}
        {phase === 'match' ? (
          <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
        ) : (
          <span />
        )}
      </div>
      <h1 style={{ fontSize: 52, margin: 0, textAlign: 'center' }}>{view.prompt}</h1>
      <div style={{ display: 'flex', gap: 32, flex: 1, minHeight: 0 }}>
        <div
          style={{
            flex: 3,
            display: 'grid',
            gridTemplateColumns: '1fr 1.4fr',
            gap: '14px 40px',
            alignContent: 'start',
          }}
        >
          {view.lefts.map((left, i) => {
            const r = reveal ? reveal.solution[i] : undefined
            const right = r !== undefined ? view.rights[r] : view.rights[i]
            return (
              <div key={left} style={{ display: 'contents' }}>
                <SketchBox seed={`hl${i}`} style={{ padding: '12px 18px', fontSize: 34 }}>
                  {reveal ? <PairBadge n={i} /> : null}
                  {left}
                </SketchBox>
                <SketchBox
                  seed={`hr${i}`}
                  fill={reveal ? colors.correct : undefined}
                  fillStyle="hachure"
                  style={{ padding: '12px 18px', fontSize: 30 }}
                >
                  {/* SketchBox wraps its children, so the flex row lives inside. */}
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <span
                      style={{
                        background: reveal ? labelBacking : undefined,
                        padding: reveal ? '0 6px' : undefined,
                      }}
                    >
                      {reveal ? <PairBadge n={i} /> : null}
                      {right}
                    </span>
                    {reveal ? (
                      <span
                        style={{
                          fontSize: 26,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          marginLeft: 'auto',
                          background: labelBacking,
                          padding: '0 6px',
                        }}
                      >
                        <Tick size={30} /> {reveal.correctCounts[i] ?? 0}
                      </span>
                    ) : null}
                  </div>
                </SketchBox>
              </div>
            )
          })}
        </div>
        {reveal ? (
          <div style={{ flex: 2 }}>
            <ExplanationNote text={reveal.explanation} slideUrl={slideUrl(reveal.slide)} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
