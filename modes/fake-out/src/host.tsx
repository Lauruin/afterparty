import {
  Countdown,
  colors,
  ExplanationNote,
  type HostProps,
  labelBacking,
  type PlayerSnap,
  SketchBox,
  Tick,
  useReadAloud,
} from '@afterparty/theme'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { FakeView } from './logic.ts'

const k = (key: string) => `mode.fake-out.${key}`

/** The prompt with its "____" drawn as a blank (or filled with `fill` at reveal). */
export function BlankPrompt({ prompt, fill }: { prompt: string; fill?: string | undefined }) {
  const [before, ...rest] = prompt.split('____')
  return (
    <>
      {before}
      <span
        style={{
          display: 'inline-block',
          minWidth: fill ? undefined : '4em',
          borderBottom: '4px solid currentColor',
          padding: '0 8px',
          color: fill ? colors.correct : undefined,
        }}
      >
        {fill ?? ' '}
      </span>
      {rest.join('____')}
    </>
  )
}

function names(ids: readonly string[], players: readonly PlayerSnap[]): string {
  return ids.map((id) => players.find((p) => p.id === id)?.name ?? '?').join(', ')
}

export default function FakeOutHost(props: HostProps<FakeView>) {
  const { t } = useTranslation()
  const { view, phase, phaseEndsAt, serverNow, players, slideUrl, sound, accent } = props
  useReadAloud(props.speak, view?.prompt)
  const lastPhase = useRef('')
  useEffect(() => {
    if (lastPhase.current === phase) return
    lastPhase.current = phase
    if (phase === 'write' || phase === 'choose') sound('whoosh')
    if (phase === 'reveal') sound('reveal')
  }, [phase, sound])
  if (!view) return null
  const connected = players.filter((p) => p.connected).length
  const reveal = phase === 'reveal' ? view.reveal : null
  const truthText = reveal?.options.find((o) => o.id === reveal.truthId)?.text

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '48px 80px',
        gap: 28,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 32, color: accent }}>
          {t(k('factOf'), { n: view.index + 1, total: view.total })}
        </span>
        <span style={{ fontSize: 32 }}>
          {phase === 'write'
            ? t(k('written'), { count: view.written, total: connected })
            : phase === 'choose'
              ? t(k('chosen'), { count: view.chosen, total: connected })
              : null}
        </span>
        {phase !== 'reveal' ? (
          <Countdown endsAt={phaseEndsAt} serverNow={serverNow} size="small" />
        ) : (
          <span />
        )}
      </div>
      <h1
        style={{
          fontSize: phase === 'write' ? 64 : 48,
          lineHeight: 1.2,
          textAlign: 'center',
          margin: phase === 'write' ? 'auto 0 0' : 0,
        }}
      >
        <BlankPrompt prompt={view.prompt} fill={truthText} />
      </h1>
      {phase === 'write' ? (
        <p style={{ fontSize: 40, textAlign: 'center', margin: '0 0 auto' }}>{t(k('writeHint'))}</p>
      ) : null}
      {phase === 'choose' && view.options ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: view.options.length > 6 ? '1fr 1fr 1fr' : '1fr 1fr',
            gap: 20,
          }}
        >
          {view.options.map((o, i) => (
            <SketchBox key={o.id} seed={`fo${i}`} shadow style={{ padding: '16px 24px' }}>
              {/* SketchBox wraps its children, so the flex row lives inside. */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <b style={{ fontSize: 44, color: accent, minWidth: 40 }}>{i + 1}</b>
                <span style={{ fontSize: 36, lineHeight: 1.15 }}>{o.text}</span>
              </div>
            </SketchBox>
          ))}
        </div>
      ) : null}
      {reveal ? (
        <div style={{ display: 'flex', gap: 28, flex: 1, minHeight: 0 }}>
          <div
            style={{
              flex: 3,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 14,
              alignContent: 'start',
            }}
          >
            {reveal.options.map((o, i) => {
              const isTruth = o.kind === 'truth'
              const who =
                o.kind === 'lie'
                  ? t(k('lieBy'), { names: names(o.authors, players) })
                  : o.kind === 'decoy'
                    ? o.assigned.length > 0
                      ? t(k('aiFor'), { names: names(o.assigned, players) })
                      : t(k('aiDecoy'))
                    : t(k('theTruth'))
              return (
                <SketchBox
                  key={o.id}
                  seed={`fr${i}`}
                  fill={isTruth ? colors.correct : undefined}
                  fillStyle="hachure"
                  strokeWidth={isTruth ? 4 : undefined}
                  style={{ padding: '12px 18px' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      style={{
                        fontSize: 32,
                        flex: 1,
                        background: isTruth ? labelBacking : undefined,
                        padding: isTruth ? '0 6px' : undefined,
                      }}
                    >
                      {o.text}
                    </span>
                    {isTruth ? <Tick size={44} /> : null}
                    <b style={{ fontSize: 32 }}>{o.pickedBy.length}</b>
                  </div>
                  <div
                    style={{
                      fontSize: 24,
                      color: colors.muted,
                      // Readable on the hatched truth card.
                      background: isTruth ? labelBacking : undefined,
                      padding: isTruth ? '0 6px' : undefined,
                      marginTop: isTruth ? 4 : undefined,
                      width: 'fit-content',
                    }}
                  >
                    {who}
                    {o.pickedBy.length > 0 && !isTruth
                      ? ` · ${t(k('fooled'), { names: names(o.pickedBy, players) })}`
                      : ''}
                  </div>
                </SketchBox>
              )
            })}
          </div>
          <div style={{ flex: 2 }}>
            <ExplanationNote text={reveal.explanation} slideUrl={slideUrl(reveal.slide)} />
          </div>
        </div>
      ) : null}
    </div>
  )
}
