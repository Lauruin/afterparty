import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  labelBacking,
  type PlayerSnap,
  SketchBox,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { WrongView } from './logic.ts'

const k = (key: string) => `mode.confidently-wrong.${key}`

function names(ids: readonly string[], players: readonly PlayerSnap[]): string {
  return ids.map((id) => players.find((p) => p.id === id)?.name ?? '?').join(', ')
}

export default function ConfidentlyWrongHost(props: HostProps<WrongView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.prompt)
  const lastPhase = useRef('')
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'write' || phase === 'vote') sound('whoosh')
    if (phase === 'truth') sound('reveal')
  }, [phase, sound])
  if (!view) return null
  const connected = players.filter((p) => p.connected).length
  const reveal = phase === 'truth' ? view.reveal : null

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
        <span style={{ fontSize: 32 }}>
          {phase === 'write'
            ? t(k('written'), { count: view.written, total: connected })
            : phase === 'vote'
              ? t(k('voted'), { count: view.voted, total: connected })
              : null}
        </span>
        {phase !== 'truth' ? (
          <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
        ) : (
          <span />
        )}
      </div>
      <h1
        style={{
          fontSize: phase === 'write' ? 68 : 46,
          lineHeight: 1.2,
          textAlign: 'center',
          margin: phase === 'write' ? 'auto 0 0' : 0,
        }}
      >
        {view.prompt}
      </h1>
      {phase === 'write' ? (
        <p style={{ fontSize: 40, textAlign: 'center', margin: '0 0 auto' }}>{t(k('writeHint'))}</p>
      ) : null}
      {phase === 'vote' && view.ballot ? (
        <>
          <p style={{ fontSize: 32, textAlign: 'center', margin: 0 }}>{t(k('voteHint'))}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            {view.ballot.map((b, i) => (
              <SketchBox
                key={b.id}
                seed={`cw${i}`}
                shadow
                tilt={i % 2 === 0 ? -0.6 : 0.6}
                style={{ padding: '14px 22px' }}
              >
                {/* SketchBox wraps its children, so the flex row lives inside. */}
                <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <b style={{ fontSize: 42, color: accent, minWidth: 36 }}>{i + 1}</b>
                  <span style={{ fontSize: 32, lineHeight: 1.2 }}>{b.text}</span>
                </div>
              </SketchBox>
            ))}
          </div>
        </>
      ) : null}
      {reveal ? (
        <div style={{ display: 'flex', gap: 28, flex: 1, minHeight: 0 }}>
          <div style={{ flex: 3, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {reveal.ballot.slice(0, 4).map((b, i) => (
              <SketchBox
                key={b.id}
                seed={`cwr${i}`}
                fill={b.winner ? colors.highlight : undefined}
                fillStyle="hachure"
                strokeWidth={b.winner ? 4 : undefined}
                style={{ padding: '10px 18px' }}
              >
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <span
                    style={{
                      fontSize: 30,
                      flex: 1,
                      background: b.winner ? labelBacking : undefined,
                      padding: b.winner ? '0 6px' : undefined,
                    }}
                  >
                    {b.winner ? `🏆 ` : ''}
                    {b.text}
                  </span>
                  <b style={{ fontSize: 28 }}>{t(k('votes'), { count: b.votes.length })}</b>
                </div>
                <div style={{ fontSize: 24, color: colors.muted }}>
                  {b.authors.length > 0
                    ? t(k('by'), { names: names(b.authors, players) })
                    : t(k('aiIdea'))}
                </div>
              </SketchBox>
            ))}
          </div>
          <div style={{ flex: 2 }}>
            <ExplanationNote
              title={t(k('boringTruth'))}
              text={reveal.truth}
              slideUrl={slideUrl(reveal.slide)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
